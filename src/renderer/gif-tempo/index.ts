/**
 * The tempo of the animations of the chat, as ../gif-player.ts plays them: a GIF of a
 * place on a page, once it loaded, plays on a canvas in the place of its picture, which
 * stays hidden for the page to read, with the bar of its tempo under it. The canvas
 * takes the classes of the picture, so it looks as the picture did, and takes clicks
 * and taps as it did. A view shown twice, in the chat and large, plays once on both,
 * at one tempo, which stays while the page is open, as does its place when the chat is
 * drawn anew. Where the system asks for less motion, an animation waits for Play. The
 * window and the page of the phone use it.
 */
import type { Locale, Text } from "../../shared/i18n.ts";
import {
  type Gif,
  GifPlayer,
  gifDataBytes,
  parseGif,
  playButton,
  tempoBarHtml,
  tempoLabel,
  tempoOf,
  tempoStep,
} from "../gif-player.ts";

/** The pictures of a part of a page that may be animations, and where their bars go. */
export interface GifTempoPlace {
  /** The pictures, by a selector of img elements. */
  readonly pictures: string;
  /** The view that a picture shows, under which its tempo stays; undefined for one to leave alone. */
  key(picture: HTMLImageElement): string | undefined;
  /** Puts the bar of a picture where it goes; after its canvas unless given. */
  bar?(bar: HTMLElement, canvas: HTMLCanvasElement): void;
}

/** The texts of the bars, in the language of the page as it is when a bar comes. */
export interface GifTempoTexts {
  text(): Text;
  locale(): Locale;
}

/** A GIF that plays for a view, on each canvas that shows it. */
interface Session {
  readonly key: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly player: GifPlayer;
  readonly mounts: Set<Mount>;
  readonly texts: GifTempoTexts;
  /** The frame of the page asked for, 0 for none. */
  frame: number;
}

/** A canvas in the place of a picture, with its bar. */
interface Mount {
  readonly session: Session;
  readonly picture: HTMLImageElement;
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly image: ImageData;
  readonly bar: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly slider: HTMLInputElement;
  readonly output: HTMLOutputElement;
  visible: boolean;
}

/** The GIFs read, by the address of their picture, the latest of them; null for no animation. */
const read = new Map<string, Gif | null | Promise<Gif | null>>();
const READ_MOST = 12;
/** The latest GIF of each view, by its key, the latest of them. */
const sessions = new Map<string, Session>();
const SESSIONS_MOST = 16;
/** The tempo of each view, by its key, while the page is open. */
const factors = new Map<string, number>();
const mounts = new WeakMap<HTMLImageElement, Mount>();
const byCanvas = new WeakMap<Element, Mount>();

/** A canvas plays only while it shows: one out of sight waits. */
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const mount = byCanvas.get(entry.target);
    if (mount) {
      mount.visible = entry.isIntersecting;
      if (mount.visible) {
        mount.context.putImageData(mount.image, 0, 0);
        wake(mount.session);
      }
    }
  }
});

/** Keeps the latest of a map, the oldest going first. */
function remember<T>(map: Map<string, T>, key: string, value: T, most: number) {
  map.delete(key);
  map.set(key, value);
  for (const [old, kept] of map) {
    if (map.size <= most) {
      break;
    }
    // A view still shown keeps its GIF, as does the one just kept.
    if (old !== key && !(kept as Session | null)?.mounts?.size) {
      map.delete(old);
    }
  }
}

/** The bytes of a GIF at an address of the phone's server; null for another picture. */
async function fetched(src: string): Promise<Uint8Array | null> {
  const answer = await fetch(src);
  if (!(answer.ok && /gif/i.test(answer.headers.get("content-type") ?? ""))) {
    void answer.body?.cancel();
    return null;
  }
  return new Uint8Array(await answer.arrayBuffer());
}

/** The GIF of a picture, read once for each address. */
function load(src: string): Promise<Gif | null> {
  const loading = (
    src.startsWith("data:") ? Promise.resolve(gifDataBytes(src)) : fetched(src)
  )
    .then((bytes) => (bytes ? parseGif(bytes) : null))
    .catch(() => null)
    .then((gif) => {
      remember(read, src, gif, READ_MOST);
      return gif;
    });
  remember(read, src, loading, READ_MOST);
  return loading;
}

/** Each canvas of a GIF that shows, drawn as it is now. */
function draw(session: Session) {
  for (const mount of session.mounts) {
    if (mount.visible) {
      mount.context.putImageData(mount.image, 0, 0);
    }
  }
}

/** The bars of a GIF as it plays now: Play or Pause, and its tempo. */
function refresh(session: Session) {
  const { player, texts } = session;
  const button = playButton(player.playing, texts.text());
  const label = tempoLabel(player.factor, texts.locale(), texts.text());
  const step = String(tempoStep(player.factor));
  for (const mount of session.mounts) {
    mount.button.innerHTML = button.icon;
    mount.button.setAttribute("aria-label", button.label);
    mount.button.title = button.label;
    if (mount.slider.value !== step) {
      mount.slider.value = step;
    }
    mount.slider.setAttribute("aria-valuetext", label);
    mount.output.textContent = label;
  }
}

/** The canvases gone from the page let go. */
function prune(session: Session) {
  for (const mount of session.mounts) {
    if (!mount.canvas.isConnected) {
      seen.unobserve(mount.canvas);
      session.mounts.delete(mount);
    }
  }
}

/** The next frame of the page asked for, while the GIF plays and a canvas of it shows. */
function wake(session: Session) {
  if (session.frame !== 0 || !session.player.playing) {
    return;
  }
  if ([...session.mounts].some((each) => each.visible)) {
    session.frame = requestAnimationFrame((now) => play(session, now));
  }
}

function play(session: Session, now: number) {
  session.frame = 0;
  prune(session);
  if (session.player.tick(now)) {
    draw(session);
  }
  if (!session.player.playing) {
    // It played as often as it says: the button plays it again.
    refresh(session);
  }
  wake(session);
}

/** A tempo for a view, on each canvas that shows it. */
function setTempo(session: Session, factor: number) {
  factors.set(session.key, factor);
  const now = performance.now();
  for (const each of new Set([session, sessions.get(session.key)])) {
    if (each) {
      each.player.setFactor(factor, now);
      refresh(each);
    }
  }
}

/** The keys that move the slider, which the sheet around it would take for its own. */
const SLIDER_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

/** A canvas in the place of a picture, which plays the GIF of a view, with its bar. */
function mount(
  picture: HTMLImageElement,
  session: Session,
  place: GifTempoPlace,
) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  prune(session);
  const { player, texts } = session;
  canvas.width = session.width;
  canvas.height = session.height;
  canvas.className = `${picture.className} gif-frame`.trim();
  for (const name of ["data-path", "tabindex"]) {
    const value = picture.getAttribute(name);
    if (value !== null) {
      canvas.setAttribute(name, value);
    }
  }
  if (picture.alt) {
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", picture.alt);
  } else {
    canvas.setAttribute("aria-hidden", "true");
  }
  const image = new ImageData(player.pixels, session.width, session.height);
  context.putImageData(image, 0, 0);
  const holder = document.createElement("template");
  holder.innerHTML = tempoBarHtml(
    player.factor,
    player.playing,
    texts.locale(),
    texts.text(),
  );
  const bar = holder.content.firstElementChild as HTMLElement;
  const focused = document.activeElement === picture;
  picture.after(canvas);
  picture.style.display = "none";
  if (focused) {
    canvas.focus();
  }
  if (place.bar) {
    place.bar(bar, canvas);
  } else {
    canvas.after(bar);
  }
  const shown: Mount = {
    session,
    picture,
    canvas,
    context,
    image,
    bar,
    button: bar.querySelector(".gif-play") as HTMLButtonElement,
    slider: bar.querySelector(".gif-speed") as HTMLInputElement,
    output: bar.querySelector(".gif-factor") as HTMLOutputElement,
    visible: false,
  };
  shown.button.addEventListener("click", () => {
    session.player.toggle(performance.now());
    draw(session);
    refresh(session);
    wake(session);
  });
  shown.slider.addEventListener("input", () =>
    setTempo(session, tempoOf(shown.slider.value)),
  );
  shown.slider.addEventListener("keydown", (event) => {
    if (SLIDER_KEYS.has(event.key)) {
      event.stopPropagation();
    }
  });
  mounts.set(picture, shown);
  byCanvas.set(canvas, shown);
  session.mounts.add(shown);
  seen.observe(canvas);
}

/** The picture back in its place, without the canvas and the bar. */
function unmount(shown: Mount) {
  seen.unobserve(shown.canvas);
  shown.session.mounts.delete(shown);
  mounts.delete(shown.picture);
  shown.canvas.remove();
  shown.bar.remove();
  shown.picture.style.removeProperty("display");
}

/**
 * A picture as it is now: a GIF of more than one frame plays on a canvas, once it is
 * read; one read before plays at once, as when the chat is drawn anew.
 */
function consider(
  picture: HTMLImageElement,
  place: GifTempoPlace,
  texts: GifTempoTexts,
  loaded: boolean,
) {
  const src = picture.getAttribute("src") ?? "";
  const was = mounts.get(picture);
  if (was?.session.src === src) {
    // Back on the page with its canvas, after its GIF let go of it: it plays on.
    const { session } = was;
    if (was.canvas.isConnected && !session.mounts.has(was)) {
      session.mounts.add(was);
      seen.observe(was.canvas);
      if (!sessions.has(session.key)) {
        remember(sessions, session.key, session, SESSIONS_MOST);
      }
      refresh(session);
    }
    return;
  }
  if (was) {
    unmount(was);
  }
  const key = src ? place.key(picture) : undefined;
  if (key === undefined) {
    return;
  }
  const known = read.get(src);
  if (known === undefined || known instanceof Promise) {
    // A picture is read once it loaded, as the page loads it.
    if (loaded) {
      void (known ?? load(src)).then(() => {
        if (picture.isConnected && picture.getAttribute("src") === src) {
          consider(picture, place, texts, false);
        }
      });
    }
    return;
  }
  if (!known || known.frames.length < 2) {
    return;
  }
  let session = sessions.get(key);
  if (session?.src !== src) {
    session = {
      key,
      src,
      width: known.width,
      height: known.height,
      player: new GifPlayer(known, performance.now(), {
        factor: factors.get(key) ?? 1,
        playing: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      }),
      mounts: new Set(),
      texts,
      frame: 0,
    };
  }
  // Those that play nowhere any more hold no canvas: a GIF out of sight or paused asks
  // for no frame, which would tell that its canvases are gone.
  for (const each of sessions.values()) {
    prune(each);
  }
  remember(sessions, key, session, SESSIONS_MOST);
  mount(picture, session, place);
}

/**
 * The animation that plays in the place of a picture as it shows now: its canvas, the
 * frame that it shows, from 1, and how many it has; null for a picture that plays none.
 */
export function shownStill(
  picture: HTMLImageElement,
): { canvas: HTMLCanvasElement; at: number; of: number } | null {
  const mount = mounts.get(picture);
  return mount?.canvas.isConnected
    ? {
        canvas: mount.canvas,
        at: mount.session.player.frame + 1,
        of: mount.session.player.frames,
      }
    : null;
}

/** Plays the GIFs of a place under a root of a page at the tempo of each, from now on. */
export function gifTempo(
  root: HTMLElement,
  place: GifTempoPlace,
  texts: GifTempoTexts,
): void {
  const pictureOf = (node: EventTarget | Node | null) =>
    node instanceof HTMLImageElement && node.matches(place.pictures)
      ? node
      : null;
  root.addEventListener(
    "load",
    (event) => {
      const picture = pictureOf(event.target);
      if (picture) {
        consider(picture, place, texts, true);
      }
    },
    true,
  );
  // A picture that comes or changes plays at once where its GIF was read: the chat
  // drawn anew goes on as it was, before the page shows it.
  new MutationObserver((records) => {
    for (const record of records) {
      const pictures =
        record.type === "attributes"
          ? [record.target]
          : [...record.addedNodes].flatMap((node) =>
              node instanceof Element
                ? [node, ...node.querySelectorAll(place.pictures)]
                : [],
            );
      for (const node of pictures) {
        const picture = pictureOf(node);
        if (picture) {
          consider(picture, place, texts, false);
        }
      }
    }
  }).observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["src"],
  });
  for (const picture of root.querySelectorAll<HTMLImageElement>(
    place.pictures,
  )) {
    if (picture.complete && picture.naturalWidth > 0) {
      consider(picture, place, texts, true);
    }
  }
}
