// The X1's live video on the phone's page, wired to the server of the app: the Live
// tab, the camera for everyone, the video as this browser plays it (play.ts chooses),
// the live mark with its pictures a second, picture-in-picture, stop, and what the view
// says. The page tells the app every few seconds that it still watches, whether it is
// in front or in picture-in-picture, and whether it was touched. The app on the home
// screen of an iPhone, which has no picture-in-picture, opens the live video in Safari
// by a link that pairs it (safari.ts). Two fingers zoom the picture, one moves it, a
// double tap fits it (../../zoomable/index.ts), and the button in its corner shows it
// over the whole screen: by the browser's full screen, else over the page, as on an
// iPhone, whose Safari has none for a page. docs/phone.md
import type { BedCamera } from "../../../shared/document/bed.ts";
import type { Text } from "../../../shared/i18n.ts";
import type { PhoneLiveMode, PhoneLiveState } from "../../../shared/phone.ts";
import { type Size, zoomed, zoomText } from "../../live-zoom.ts";
import { zoomable } from "../../zoomable/index.ts";
import {
  askAgainAfter,
  BoxReader,
  boxType,
  chooseMode,
  codecOfInit,
  edgeJump,
  KEEP_BEHIND,
  liveNoteKey,
  MODE_KEY,
  type PipFeatures,
  pictureOfInit,
  picturesPerSecond,
  pipWay,
  playsAnew,
  standsStill,
  turnsItself,
} from "./play.ts";
import { SAFARI_WAIT, safariLink, safariOpened } from "./safari.ts";

/** What the live view takes of the page. */
export interface LiveHost {
  /** The texts in the language of the app now. */
  text(): Text;
  toast(message: string): void;
  post(
    path: string,
    body: unknown,
    signal?: AbortSignal | null,
  ): Promise<Response>;
}

/** The live view, as the page drives it. */
export interface PhoneLiveView {
  localize(): void;
  /** How the live video stands, as the app sent it; null where Promptline has none. */
  take(state: PhoneLiveState | null): void;
  /** Whether the Live tab is shown. */
  shown(on: boolean): void;
  /** Opens the Live tab and its video as soon as the app has the video, as after a link from the app. */
  open(): void;
}

/** What the app answers to a watch. */
interface Answer {
  readonly watcher: string | null;
  readonly ended: "idle" | "pip" | null;
}

/** WebKit's own picture-in-picture, as Safari has it. */
interface WebKitVideo extends HTMLVideoElement {
  webkitSetPresentationMode?: (mode: string) => void;
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  readonly webkitPresentationMode?: string;
}

/** How often the page tells the app that it still watches, in ms. */
const BEAT = 4000;

/** How long the page waits for an answer of the app about the video, in ms. */
const ASK_WITHIN = 8000;

/** How long before the page plays again after the video broke off, in ms. */
const AGAIN = 1500;

/** How long the HLS of an iPhone waits behind the camera, as the view says, in s. */
const HLS_BEHIND = 4;

export function phoneLiveView(host: LiveHost): PhoneLiveView {
  const $ = <T extends Element>(selector: string) =>
    document.querySelector(selector) as T;
  const tab = $<HTMLButtonElement>('[data-tab="live"]');
  const panel = $<HTMLElement>("#live");
  const stage = $<HTMLElement>(".live-stage");
  const video = $<WebKitVideo>(".live-video");
  const still = $<HTMLImageElement>(".live-still");
  const badge = $<HTMLElement>(".live-badge");
  const fpsText = $<HTMLElement>(".live-fps");
  const message = $<HTMLElement>(".live-message");
  const note = $<HTMLElement>(".live-note");
  const againButton = $<HTMLButtonElement>(".live-again");
  const startButton = $<HTMLButtonElement>(".live-start");
  const pipButton = $<HTMLButtonElement>(".live-pip");
  const stopButton = $<HTMLButtonElement>(".live-stop");
  const hint = $<HTMLElement>(".live-hint");
  const safari = $<HTMLElement>(".live-safari");
  const safariFallback = $<HTMLElement>(".live-safari-fallback");
  const safariAddress = $<HTMLInputElement>(".live-safari-address");
  const safariCopy = $<HTMLButtonElement>(".live-safari-copy");
  const safariTrust = $<HTMLElement>(".live-safari-trust");
  const cameraButtons = [
    ...document.querySelectorAll<HTMLButtonElement>("[data-live-camera]"),
  ];

  // Safari on the iPhone has none, and plays HLS instead.
  const MediaSourceOf = window.MediaSource as typeof MediaSource | undefined;
  let mode: PhoneLiveMode = chooseMode(
    {
      mse:
        MediaSourceOf?.isTypeSupported?.('video/mp4; codecs="avc1.42001f"') ===
        true,
      hls: video.canPlayType("application/vnd.apple.mpegurl") !== "",
      apple: typeof video.webkitSetPresentationMode === "function",
    },
    localStorage.getItem(MODE_KEY),
  );

  // The zoom of the picture, which stays as it is on entering and leaving full screen
  // and fits again for the other camera's.
  const levelButton = $<HTMLButtonElement>(".live-level");
  const fullButton = $<HTMLButtonElement>(".live-full");
  const language = () =>
    document.documentElement.lang === "de" ? ("de" as const) : ("en" as const);
  const zoom = zoomable(stage, $<HTMLElement>(".live-zoom"), {
    // The still's size, or the video's, standing where the page turns it.
    picture: (): Size =>
      mode === "jpeg"
        ? { width: still.naturalWidth, height: still.naturalHeight }
        : video.dataset.turn === "true"
          ? { width: video.videoHeight, height: video.videoWidth }
          : { width: video.videoWidth, height: video.videoHeight },
    changed: (now) => {
      levelButton.hidden = !zoomed(now);
      levelButton.textContent = zoomText(now, language());
    },
  });
  levelButton.addEventListener("click", () => zoom.fit());
  still.addEventListener("load", () => zoom.refresh());

  /** The stage over the page, where the browser has no full screen for it. */
  let overPage = false;
  const full = () => overPage || document.fullscreenElement === stage;
  const showFull = () => {
    const on = full();
    stage.classList.toggle("full", overPage);
    fullButton.setAttribute("aria-pressed", String(on));
    fullButton.setAttribute(
      "aria-label",
      host.text()(on ? "live.fullExit" : "live.full"),
    );
  };
  /** Shows the stage over the whole screen, or ends it. */
  const setFull = (on: boolean) => {
    if (on === full()) {
      return;
    }
    if (!on) {
      overPage = false;
      if (document.fullscreenElement === stage) {
        void document.exitFullscreen().catch(() => undefined);
      }
    } else if (
      typeof stage.requestFullscreen === "function" &&
      document.fullscreenEnabled
    ) {
      void stage.requestFullscreen().catch(() => {
        overPage = true;
        showFull();
      });
    } else {
      overPage = true;
    }
    showFull();
  };
  fullButton.addEventListener("click", () => setFull(!full()));
  document.addEventListener("fullscreenchange", showFull);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setFull(false);
    }
  });

  let state: PhoneLiveState | null = null;
  let tabShown = false;
  /** The user stopped the video, until they start it again. */
  let stopped = false;
  let watcher: string | null = null;
  let ended: Answer["ended"] = null;
  let pip = false;
  let touched = false;
  let failed = false;
  /** Whether pictures show, and when they did, for the pictures a second. */
  let playing = false;
  /** Whether the last picture stands still, as where the Wi-Fi broke off, and when the page began to play. */
  let stood = false;
  let since = 0;
  /** When the video last went on: a picture showed, or its time moved, and to where. */
  let movedAt = 0;
  let movedTo = 0;
  /** Whether the app left the last beat of the watch without an answer. */
  let unheard = false;
  /** The timer of the pictures per second shown, while the video plays. */
  let fpsTimer: number | undefined;
  let shownAt: number[] = [];
  /** The camera that this page asked for, so that only another's choice is told. */
  let asking: BedCamera | null = null;
  let camera: BedCamera | null = null;
  /** Whether the track of the pictures of each size turns them, as the init segments said. */
  const seen = new Map<string, boolean>();
  /** Plays the camera chosen, where HLS plays another: set while HLS plays. */
  let retune: (() => void) | null = null;
  /** The last ask of the chat that the page heard, so that each is done once. */
  let askedN: number | null = null;
  let detach: (() => void) | null = null;
  let beatTimer: number | undefined;
  let againTimer: number | undefined;
  /** A watch on its way, so that the page asks for one at a time. */
  let joining = false;
  /** The asks for a watch in a row that Promptline refused or didn't answer, and the wait before the next. */
  let refused = 0;
  let askTimer: number | undefined;
  /** The Live tab to open as soon as the app has the video. */
  let opening = false;
  /** When the app asked Safari to open the link, and when the page went behind since. */
  let safariAsked: number | null = null;
  let safariHidden: number | null = null;
  /** Safari opened the video, which the app then stops watching, until it is started again. */
  let handedOver = false;
  /** Promptline gave no link, so that the view says the address to open instead. */
  let safariFailed = false;

  const ask = async (body: Record<string, unknown>): Promise<Answer | null> => {
    try {
      const answer = await host.post(
        "/api/live",
        {
          mode,
          visible: !document.hidden,
          pip,
          ...body,
        },
        AbortSignal.timeout(ASK_WITHIN),
      );
      return answer.ok ? ((await answer.json()) as Answer) : null;
    } catch {
      return null;
    }
  };

  /** Whether the page watches now: not stopped, not ended, in front on the tab or in picture-in-picture. */
  const wants = () =>
    !stopped &&
    ended === null &&
    state?.paired === true &&
    (pip || (tabShown && !document.hidden));

  /**
   * Starts or ends the watch, as the page now wants. A Promptline that is closed or says
   * no is asked again only after a while, longer each time.
   */
  const sync = () => {
    if (wants() && !watcher && !joining && askTimer === undefined) {
      joining = true;
      void ask({
        on: true,
        touched: true,
        ...(asking ? { camera: asking } : {}),
      }).then((answer) => {
        joining = false;
        if (answer?.watcher || answer?.ended) {
          refused = 0;
        } else {
          refused += 1;
          askTimer = window.setTimeout(syncNow, askAgainAfter(refused));
        }
        took(answer);
        sync();
      });
    } else if (!wants() && watcher) {
      const key = watcher;
      leave();
      void ask({ on: false, watcher: key });
    }
    show();
  };

  /** The same without the wait, as the user asks for it or Promptline is there again. */
  const syncNow = () => {
    window.clearTimeout(askTimer);
    askTimer = undefined;
    sync();
  };

  /** What the app answered: the watch, or why it ended. */
  const took = (answer: Answer | null) => {
    if (!answer) {
      return;
    }
    if (answer.ended) {
      ended = answer.ended;
      leave();
      return;
    }
    if (answer.watcher && answer.watcher !== watcher) {
      leave();
      if (wants()) {
        watcher = answer.watcher;
        play(watcher);
        window.clearInterval(beatTimer);
        beatTimer = window.setInterval(beat, BEAT);
      } else {
        void ask({ on: false, watcher: answer.watcher });
      }
    }
  };

  /** Tells the app that the page still watches, and whether it was touched. */
  const beat = () => {
    if (!watcher) {
      return;
    }
    const wasTouched = touched;
    touched = false;
    const key = watcher;
    void ask({ on: true, watcher: key, touched: wasTouched }).then((answer) => {
      took(answer);
      if (watcher !== key) {
        return;
      }
      if (unheard !== (answer === null)) {
        unheard = answer === null;
        show();
      }
      if (
        answer &&
        playsAnew(state?.state, playing, stood, performance.now() - since)
      ) {
        window.clearTimeout(againTimer);
        detach?.();
        play(key);
      }
    });
  };

  /** Stops playing and forgets the watch. */
  const leave = () => {
    window.clearInterval(beatTimer);
    window.clearInterval(fpsTimer);
    fpsTimer = undefined;
    window.clearTimeout(againTimer);
    detach?.();
    detach = null;
    watcher = null;
    playing = false;
    stood = false;
    unheard = false;
    shownAt = [];
  };

  /** Plays again a moment after the video broke off, with the same watch. */
  const playAgain = (key: string) => {
    window.clearTimeout(againTimer);
    againTimer = window.setTimeout(() => {
      if (watcher === key) {
        detach?.();
        play(key);
      }
    }, AGAIN);
  };

  /** A way of playing failed for good: still pictures instead, or a note where those failed too. */
  const fail = () => {
    if (mode === "jpeg") {
      failed = true;
      leave();
      show();
      return;
    }
    mode = "jpeg";
    const key = watcher;
    leave();
    if (key) {
      void ask({ on: false, watcher: key }).then(sync);
    }
  };

  /**
   * The pictures per second under the video, and whether it goes on: a picture that stands
   * still is live no more. By the time of the video too, as not every browser tells each
   * picture; none tells them of a page behind another, whose video plays on in picture in
   * picture.
   */
  const follow = () => {
    if (document.hidden) {
      return;
    }
    const now = performance.now();
    if (mode !== "jpeg" && video.currentTime !== movedTo) {
      movedTo = video.currentTime;
      movedAt = now;
      if (stood) {
        shown();
      }
    }
    if (playing && standsStill(movedAt, now)) {
      playing = false;
      stood = true;
      shownAt = [];
      show();
    } else if (playing && !badge.hidden) {
      showFps();
    }
  };

  const shown = () => {
    if (!playing) {
      playing = true;
      stood = false;
      show();
      // While it plays: no timer wakes the phone while none plays.
      fpsTimer ??= window.setInterval(follow, 500);
    }
    movedAt = performance.now();
    shownAt.push(performance.now());
    // Two seconds at least of the quickest video, as the rate takes a whole one.
    if (shownAt.length > 240) {
      shownAt = shownAt.slice(-120);
    }
  };

  // The pictures that show, counted where the browser tells each.
  const countFrames = () => {
    if (!("requestVideoFrameCallback" in video)) {
      return;
    }
    const each = () => {
      shown();
      video.requestVideoFrameCallback(each);
    };
    video.requestVideoFrameCallback(each);
  };
  countFrames();
  video.addEventListener("playing", () => shown());

  /** The video by Media Source Extensions: one long answer of fragments, each appended as it comes. */
  const playMse = (key: string): (() => void) => {
    const stop = new AbortController();
    const source = new (MediaSourceOf as typeof MediaSource)();
    const address = URL.createObjectURL(source);
    video.src = address;
    let buffer: SourceBuffer | null = null;
    let type = "";
    const queue: Uint8Array[] = [];
    let head: Uint8Array | null = null;
    let moof: Uint8Array | null = null;
    const pump = () => {
      if (!buffer || buffer.updating || stop.signal.aborted) {
        return;
      }
      const held = buffer.buffered.length
        ? {
            start: buffer.buffered.start(0),
            end: buffer.buffered.end(buffer.buffered.length - 1),
          }
        : null;
      const jump = edgeJump(held, video.currentTime);
      if (jump !== null) {
        video.currentTime = jump;
      }
      if (held && video.currentTime - held.start > KEEP_BEHIND * 2) {
        buffer.remove(held.start, video.currentTime - KEEP_BEHIND);
        return;
      }
      const next = queue.shift();
      if (next) {
        try {
          buffer.appendBuffer(next as Uint8Array<ArrayBuffer>);
        } catch {
          fail();
        }
      }
      if (video.paused) {
        void video.play().catch(() => undefined);
      }
    };
    const typed = (init: Uint8Array) => {
      const codec = codecOfInit(init);
      const wanted = `video/mp4; codecs="${codec}"`;
      if (!codec || !MediaSourceOf?.isTypeSupported(wanted)) {
        fail();
        return;
      }
      if (!buffer && source.readyState === "open") {
        buffer = source.addSourceBuffer(wanted);
        buffer.addEventListener("updateend", pump);
        buffer.addEventListener("error", fail);
      } else if (buffer && wanted !== type) {
        buffer.changeType(wanted);
      }
      type = wanted;
    };
    const take = (box: Uint8Array) => {
      const kind = boxType(box);
      if (kind === "ftyp") {
        head = box;
      } else if (kind === "moov") {
        const init = new Uint8Array((head?.length ?? 0) + box.length);
        init.set(head ?? new Uint8Array(0));
        init.set(box, head?.length ?? 0);
        // A new video, as after the other camera: its pictures follow its init segment.
        const picture = pictureOfInit(box);
        if (picture) {
          seen.set(picture.size, picture.turned);
        }
        queue.length = 0;
        queue.push(init);
        if (source.readyState === "open") {
          typed(init);
        }
      } else if (kind === "moof") {
        moof = box;
      } else if (kind === "mdat" && moof) {
        const picture = new Uint8Array(moof.length + box.length);
        picture.set(moof);
        picture.set(box, moof.length);
        moof = null;
        queue.push(picture);
      }
      pump();
    };
    source.addEventListener("sourceopen", () => {
      const init = queue[0];
      if (init && boxType(init) === "ftyp") {
        typed(init);
      }
      pump();
    });
    const read = async () => {
      const answer = await fetch(`/api/live/stream?w=${key}`, {
        signal: stop.signal,
        cache: "no-store",
      });
      if (!answer.ok || !answer.body) {
        throw new Error(String(answer.status));
      }
      const reader = answer.body.getReader();
      const boxes = new BoxReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        for (const box of boxes.push(value)) {
          take(box);
        }
      }
    };
    void read()
      .catch(() => undefined)
      .finally(() => {
        // The answer ended: the app stopped, or the network broke off.
        if (!stop.signal.aborted) {
          playAgain(key);
        }
      });
    return () => {
      stop.abort();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(address);
    };
  };

  /**
   * The video as HLS, which the browser's own player plays, and keeps playing in
   * picture-in-picture: the newest video of the camera chosen, and anew from the
   * other camera's once it is chosen, since Safari on the iPhone keeps the size of the
   * pictures before a discontinuity and stretches the close camera's to the far one's.
   */
  const playHls = (key: string): (() => void) => {
    let over = false;
    let timer: number | undefined;
    /** The camera whose video plays, or is on its way. */
    let tuned: BedCamera | null = null;
    const load = async () => {
      const wanted = camera;
      tuned = wanted;
      const address = `/api/live/live.m3u8?w=${key}${wanted ? `&c=${wanted}` : ""}`;
      const answer = await fetch(address, { cache: "no-store" }).catch(
        () => null,
      );
      if (over || tuned !== wanted) {
        return;
      }
      if (answer?.ok) {
        // Over the pictures of the other camera, which show until then, and in
        // picture-in-picture too.
        video.src = address;
        void video.play().catch(() => undefined);
      } else {
        timer = window.setTimeout(load, 700);
      }
    };
    retune = () => {
      if (camera !== tuned) {
        window.clearTimeout(timer);
        void load();
      }
    };
    const broke = () => {
      if (!over) {
        playAgain(key);
      }
    };
    video.addEventListener("error", broke);
    video.addEventListener("ended", broke);
    void load();
    return () => {
      over = true;
      retune = null;
      window.clearTimeout(timer);
      video.removeEventListener("error", broke);
      video.removeEventListener("ended", broke);
      video.removeAttribute("src");
      video.load();
    };
  };

  /** Still pictures, about ten a second, as server-sent events. */
  const playJpeg = (key: string): (() => void) => {
    const events = new EventSource(`/api/live/frames?w=${key}`);
    events.addEventListener("message", (event) => {
      still.src = `data:image/jpeg;base64,${(event as MessageEvent<string>).data}`;
      shown();
    });
    events.addEventListener("error", () => {
      if (events.readyState === EventSource.CLOSED) {
        playAgain(key);
      }
    });
    return () => {
      events.close();
      still.removeAttribute("src");
    };
  };

  const play = (key: string) => {
    playing = false;
    stood = false;
    since = performance.now();
    shownAt = [];
    failed = false;
    stage.dataset.mode = mode;
    detach =
      mode === "mse"
        ? playMse(key)
        : mode === "hls"
          ? playHls(key)
          : playJpeg(key);
    show();
  };

  /** What the browser has of picture-in-picture. */
  const pipFeatures = (): PipFeatures => ({
    standard:
      typeof video.requestPictureInPicture === "function" &&
      document.pictureInPictureEnabled === true,
    webkit: typeof video.webkitSetPresentationMode === "function",
    webkitAllowed:
      video.webkitSupportsPresentationMode?.("picture-in-picture") === true,
    standalone:
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true,
  });

  /** Whether the video went into picture-in-picture or out of it. */
  const pipChanged = (on: boolean) => {
    if (on === pip) {
      return;
    }
    pip = on;
    touched = true;
    pipButton.setAttribute("aria-pressed", String(on));
    beat();
    sync();
  };
  video.addEventListener("enterpictureinpicture", () => pipChanged(true));
  video.addEventListener("leavepictureinpicture", () => pipChanged(false));
  video.addEventListener("webkitpresentationmodechanged", () =>
    pipChanged(video.webkitPresentationMode === "picture-in-picture"),
  );
  pipButton.addEventListener("click", () => {
    const way = pipWay(pipFeatures(), mode);
    if (way === "webkit") {
      video.webkitSetPresentationMode?.(pip ? "inline" : "picture-in-picture");
    } else if (way === "standard") {
      if (document.pictureInPictureElement) {
        void document.exitPictureInPicture();
      } else {
        void video
          .requestPictureInPicture()
          .catch(() => host.toast(host.text()("phone.liveNoPip")));
      }
    } else {
      host.toast(hintText());
    }
  });
  // Where the browser goes into picture-in-picture by itself as the page goes behind,
  // as Chrome may for a video that plays.
  try {
    navigator.mediaSession?.setActionHandler(
      "enterpictureinpicture" as MediaSessionAction,
      () => void video.requestPictureInPicture().catch(() => undefined),
    );
  } catch {
    // This browser knows no such action.
  }

  /** What the view says below the buttons: how this browser shows the video, and why it can't in picture-in-picture. */
  const hintText = () => {
    const text = host.text();
    if (mode === "jpeg") {
      return text("phone.liveFrames");
    }
    const way = pipWay(pipFeatures(), mode);
    if (way === "app") {
      return safariFailed
        ? text("phone.liveNoPipApp", { address: location.host })
        : "";
    }
    if (way === "none") {
      return text("phone.liveNoPip");
    }
    return mode === "hls"
      ? text("phone.liveBehind", { seconds: HLS_BEHIND })
      : "";
  };

  /** The close camera, where the browser left the matrix of its track aside: turned here. */
  const turn = () => {
    video.dataset.turn = String(
      turnsItself(
        seen,
        video.videoWidth,
        video.videoHeight,
        state?.camera === "near",
      ),
    );
    zoom.refresh();
  };
  video.addEventListener("loadedmetadata", turn);
  video.addEventListener("resize", turn);
  new ResizeObserver(() => {
    stage.style.setProperty("--stage-width", `${stage.clientWidth}px`);
    stage.style.setProperty("--stage-height", `${stage.clientHeight}px`);
  }).observe(stage);

  /** The view as it stands. */
  const show = () => {
    const text = host.text();
    const live = state;
    tab.hidden = !live?.paired && !watcher;
    for (const button of cameraButtons) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.liveCamera === (asking ?? live?.camera ?? "far")),
      );
    }
    const videoState = live?.paired ? live.state : "unavailable";
    let noteText: string | null = null;
    let again = false;
    let start = false;
    if (!live?.paired) {
      noteText = text("live.unavailable");
    } else if (failed) {
      noteText = text("phone.liveFailed");
    } else if (ended) {
      noteText = text(
        ended === "pip" ? "phone.livePipEnded" : "phone.liveIdle",
      );
      start = true;
    } else if (handedOver) {
      noteText = text("phone.liveSafariOpened");
      start = true;
    } else if (stopped) {
      noteText = text("live.off");
      start = true;
    } else if (watcher ? unheard && !playing : refused > 0) {
      noteText = text("phone.away");
      again = true;
    } else {
      const key = liveNoteKey(videoState, playing);
      noteText = key ? text(key) : null;
      again = videoState === "elsewhere" || videoState === "unavailable";
    }
    stage.dataset.state =
      noteText === null ? "live" : stopped || ended ? "off" : videoState;
    message.hidden = noteText === null;
    note.textContent = noteText ?? "";
    againButton.hidden = !again;
    startButton.hidden = !start;
    video.hidden = mode === "jpeg";
    still.hidden = mode !== "jpeg" || !playing;
    zoom.refresh();
    badge.hidden = noteText !== null;
    showFps();
    const way = pipWay(pipFeatures(), mode);
    // The app on the home screen offers Safari instead.
    pipButton.disabled = !watcher || way === "none" || way === "app";
    stopButton.disabled = !watcher;
    const hintLine = hintText();
    hint.hidden = hintLine === "";
    hint.textContent = hintLine;
    safari.hidden = way !== "app" || safariFailed || !live?.paired;
  };

  const showFps = () => {
    const fps = picturesPerSecond(shownAt, performance.now());
    fpsText.textContent = fps === null ? "" : host.text()("live.fps", { fps });
  };

  for (const button of cameraButtons) {
    button.addEventListener("click", () => {
      const chosen = button.dataset.liveCamera as BedCamera;
      if (chosen === (asking ?? state?.camera)) {
        return;
      }
      asking = chosen;
      show();
      if (watcher) {
        void ask({ on: true, watcher, camera: chosen, touched: true }).then(
          (answer) => {
            // Not taken: the button shows the camera that everyone still watches.
            asking = answer ? asking : null;
            took(answer);
            show();
          },
        );
      }
    });
  }
  againButton.addEventListener("click", () => {
    if (watcher) {
      void ask({ on: true, watcher, again: true, touched: true }).then(took);
    } else {
      syncNow();
    }
  });
  startButton.addEventListener("click", () => {
    stopped = false;
    ended = null;
    handedOver = false;
    syncNow();
  });
  // Safari, from the app on the home screen: a link that pairs it, opened in Safari.
  // Where the app went behind within a moment, Safari opened, and the app watches no
  // more; where it stays in front, the link is offered to copy into Safari.
  $<HTMLButtonElement>(".live-safari-open").addEventListener("click", () => {
    safariFallback.hidden = true;
    void host
      .post("/api/handover", null)
      .then(async (answer) => {
        if (!answer.ok) {
          throw new Error(`The app gave no link: ${answer.status}`);
        }
        const { path, secure } = (await answer.json()) as {
          path: string;
          secure?: number | null;
        };
        const { link, open } = safariLink(
          location.protocol,
          location.host,
          path,
          secure ?? null,
        );
        safariAddress.value = link;
        // Without Promptline's HTTPS port, the link to copy at once, and no warning
        // of Safari about its certificate to say.
        safariTrust.hidden = !open;
        if (!open) {
          safariFallback.hidden = false;
          return;
        }
        const asked = Date.now();
        safariAsked = asked;
        safariHidden = null;
        window.setTimeout(() => {
          if (safariAsked === asked && !safariOpened(asked, safariHidden)) {
            safariFallback.hidden = false;
          }
        }, SAFARI_WAIT);
        location.href = open;
      })
      .catch(() => {
        safariFailed = true;
        show();
      });
  });
  safariCopy.addEventListener("click", () => {
    const label = safariCopy.querySelector("span") as HTMLElement;
    const copied = () => {
      label.textContent = host.text()("phone.liveSafariCopied");
      window.setTimeout(() => {
        label.textContent = host.text()("phone.liveSafariCopy");
      }, 2000);
    };
    // Over plain HTTP the browser has no Clipboard API: the field, selected, is copied.
    const byField = () => {
      safariAddress.focus();
      safariAddress.setSelectionRange(0, safariAddress.value.length);
      if (document.execCommand("copy")) {
        copied();
      }
    };
    const clipboard = (navigator as { clipboard?: Clipboard }).clipboard;
    if (clipboard) {
      void clipboard.writeText(safariAddress.value).then(copied, byField);
    } else {
      byField();
    }
  });
  safariAddress.addEventListener("focus", () =>
    safariAddress.setSelectionRange(0, safariAddress.value.length),
  );
  stopButton.addEventListener("click", () => {
    stopped = true;
    if (pip) {
      if (document.pictureInPictureElement) {
        void document.exitPictureInPicture();
      }
      video.webkitSetPresentationMode?.("inline");
      pip = false;
    }
    sync();
  });
  // A touch of the page keeps the video from stopping as one left untouched.
  for (const name of ["pointerdown", "keydown"] as const) {
    document.addEventListener(name, () => {
      touched = true;
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && safariAsked !== null && safariHidden === null) {
      safariHidden = Date.now();
      if (safariOpened(safariAsked, safariHidden)) {
        // Safari opened the video: the app lets its watch go, and says so on return.
        handedOver = true;
        stopped = true;
        safariFallback.hidden = true;
      }
    }
    if (!document.hidden && watcher) {
      // Nothing was followed while the page was behind.
      movedAt = performance.now();
      beat();
    }
    syncNow();
  });
  window.addEventListener("online", syncNow);
  // A page that goes away watches no more, unless its video plays on in picture-in-picture.
  window.addEventListener("pagehide", () => {
    if (watcher && !pip) {
      void fetch("/api/live", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ on: false, watcher }),
        keepalive: true,
      }).catch(() => undefined);
    }
  });

  return {
    localize() {
      const text = host.text();
      $<HTMLElement>(".live-tab-text").textContent = text("phone.liveTab");
      tab.setAttribute("aria-label", text("phone.liveTitle"));
      panel.setAttribute("aria-label", text("phone.liveTitle"));
      $<HTMLElement>(".live-cameras").setAttribute(
        "aria-label",
        text("live.camera"),
      );
      for (const button of cameraButtons) {
        const name = button.querySelector("span") as HTMLElement;
        name.textContent = text(
          button.dataset.liveCamera === "near" ? "live.near" : "live.far",
        );
      }
      $<HTMLElement>(".live-badge b").textContent = text("live.mark");
      levelButton.setAttribute("aria-label", text("live.zoomFit"));
      levelButton.textContent = zoomText(zoom.zoom(), language());
      showFull();
      $<HTMLElement>(".live-again span").textContent = text("live.again");
      $<HTMLElement>(".live-start span").textContent = text("phone.liveStart");
      $<HTMLElement>(".live-pip span").textContent = text("phone.livePip");
      $<HTMLElement>(".live-stop span").textContent = text("phone.liveStop");
      $<HTMLElement>(".live-safari-why").textContent = text(
        "phone.liveSafariWhy",
      );
      $<HTMLElement>(".live-safari-open span").textContent =
        text("phone.liveSafari");
      $<HTMLElement>(".live-safari-paste").textContent = text(
        "phone.liveSafariPaste",
      );
      safariTrust.textContent = text("phone.liveSafariTrust");
      safariAddress.setAttribute("aria-label", text("phone.liveSafariLink"));
      $<HTMLElement>(".live-safari-copy span").textContent = text(
        "phone.liveSafariCopy",
      );
      show();
    },
    take(next) {
      const text = host.text();
      const was = camera;
      state = next;
      camera = next?.camera ?? null;
      retune?.();
      if (asking && camera === asking) {
        asking = null;
      } else if (
        was &&
        camera &&
        camera !== was &&
        !asking &&
        (watcher || tabShown)
      ) {
        // Another chose the other camera, in the window or on another phone.
        host.toast(
          text("phone.liveSwitched", {
            camera: text(camera === "near" ? "live.near" : "live.far"),
          }),
        );
      }
      // Opened by a link from the app: the Live tab, as soon as there is the video.
      if (opening && next?.paired) {
        opening = false;
        stopped = false;
        ended = null;
        tab.hidden = false;
        tab.click();
      }
      // The chat asks the phones to show the live view, or to stop it: each ask once.
      const asked = next?.asked;
      if (asked && askedN !== null && asked.n !== askedN) {
        if (asked.on) {
          stopped = false;
          ended = null;
          tab.hidden = false;
          tab.click();
        } else {
          stopped = true;
        }
      }
      askedN = asked?.n ?? askedN;
      syncNow();
      turn();
    },
    shown(on) {
      tabShown = on;
      // Another tab ends the full screen of the picture, which would cover it.
      if (!on) {
        setFull(false);
      }
      syncNow();
    },
    open() {
      opening = true;
    },
  };
}
