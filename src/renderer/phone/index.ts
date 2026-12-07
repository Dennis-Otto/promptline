// The page of the phone, Promptline Lite, wired to the server of the app: pairing by
// the code in the address or by the six digits typed, the chat and the canvas as they
// come, a message with photos, the answers that the agent offers, and the fingers on
// the canvas. What decides is in view.ts.
import { type Locale, textOf } from "../../shared/i18n.ts";
import {
  type PhoneCanvas,
  type PhoneChat,
  type PhoneState,
  turnNote,
} from "../../shared/phone.ts";
import {
  canvasSvg,
  fitView,
  installHint,
  pairCodeOf,
  panView,
  phoneChatHtml,
  phoneRepliesHtml,
  photosHtml,
  pinchView,
  type Spot,
  shrunk,
  typedCode,
  type View,
  viewBoxOf,
  zoomView,
} from "./view.ts";

const $ = <T extends Element>(selector: string) =>
  document.querySelector(selector) as T;
const messages = $<HTMLOListElement>("#messages");
const composer = $<HTMLFormElement>("#composer");
const input = $<HTMLTextAreaElement>('#composer textarea[name="prompt"]');
const photoInput = $<HTMLInputElement>('#composer input[type="file"]');
const photoList = $<HTMLUListElement>("#photos");
const stopButton = $<HTMLButtonElement>("#composer .stop");
const working = $<HTMLElement>(".working");
const link = $<HTMLElement>(".link");
const drawing = $<SVGSVGElement>("#drawing");
const replies = $<HTMLElement>("#replies");
const pairSection = $<HTMLElement>("#pair");
const pairForm = $<HTMLFormElement>("#pair-form");
const pairInput = $<HTMLInputElement>('#pair-form input[name="code"]');
const pairWrong = $<HTMLElement>(".pair-wrong");
const install = $<HTMLElement>(".install");
const bell = $<HTMLButtonElement>(".bell");
/** Where the page keeps that the user closed the tip of the home screen. */
const INSTALL_CLOSED = "promptline-install-closed";
/** Where the page keeps that the user turned the sound off. */
const SOUND_OFF = "promptline-sound-off";
const TITLE = "Promptline Lite";

let locale: Locale = navigator.language.toLowerCase().startsWith("de")
  ? "de"
  : "en";
let text = textOf(locale);
let chat: PhoneChat | null = null;
let canvas: PhoneCanvas | null = null;
let view: View | null = null;
/** The photos for the next message, shrunk, as base64 of JPEG. */
let photos: { name: string; data: string }[] = [];

/** The texts of the page in the language of the app. */
function localize() {
  document.documentElement.lang = locale;
  for (const [selector, key] of [
    ['[data-tab="chat"]', "phone.chat"],
    ['[data-tab="canvas"]', "phone.canvas"],
    [".working-text", "chat.thinking"],
  ] as const) {
    $<HTMLElement>(selector).textContent = text(key);
  }
  for (const [selector, key] of [
    [".photo-button", "phone.photo"],
    ['#pair-form input[name="code"]', "phone.codeLabel"],
    [".install-close", "phone.installClose"],
    [".bell", "phone.sound"],
    ["#replies", "phone.replies"],
    [".send", "phone.send"],
    [".stop", "phone.stop"],
    ['[data-act="undo"]', "phone.undo"],
    ['[data-act="redo"]', "phone.redo"],
    ['[data-act="fit"]', "phone.fit"],
  ] as const) {
    $<HTMLElement>(selector).setAttribute("aria-label", text(key));
  }
  input.placeholder = text("phone.prompt");
  $<HTMLElement>(".pair-text").textContent = text("phone.pairHint");
  $<HTMLElement>(".pair-button").textContent = text("phone.pairButton");
  pairWrong.textContent = text("phone.pairWrong");
  showInstall();
}

// The tabs: the chat, or the canvas.
for (const tab of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  tab.addEventListener("click", () => {
    for (const each of document.querySelectorAll<HTMLButtonElement>(
      "[data-tab]",
    )) {
      const chosen = each === tab;
      each.setAttribute("aria-selected", String(chosen));
      $<HTMLElement>(`#${each.dataset.tab}`).hidden = !chosen;
    }
    if (tab.dataset.tab === "canvas") {
      view = null;
      showCanvas();
    }
  });
}

function showChat() {
  if (!chat) {
    return;
  }
  const atEnd =
    messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80;
  messages.innerHTML = phoneChatHtml(chat.entries, text);
  replies.innerHTML = phoneRepliesHtml(chat);
  working.hidden = !chat.working;
  stopButton.hidden = !chat.working;
  if (atEnd) {
    messages.scrollTop = messages.scrollHeight;
  }
}

function box() {
  const rect = drawing.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

function showCanvas() {
  if (!canvas || $<HTMLElement>("#canvas").hidden) {
    return;
  }
  drawing.innerHTML = canvasSvg(canvas);
  placeCanvas();
}

function placeCanvas() {
  const size = box();
  // A tab that is hidden has no size: its view waits until it shows.
  if (!canvas || size.width === 0 || size.height === 0) {
    return;
  }
  view ??= fitView(size, canvas);
  drawing.setAttribute("viewBox", viewBoxOf(view, size));
}

function take(part: Partial<PhoneState>) {
  if (part.locale && part.locale !== locale) {
    locale = part.locale;
    text = textOf(locale);
    localize();
  }
  if (part.chat) {
    const was = chat?.working === true;
    chat = part.chat;
    showChat();
    if (was && !chat.working) {
      signal();
    }
  }
  if (part.canvas) {
    const resized =
      !canvas ||
      canvas.width !== part.canvas.width ||
      canvas.height !== part.canvas.height;
    canvas = part.canvas;
    if (resized) {
      view = null;
    }
    showCanvas();
  }
}

/** Whether the page is paired: the chat and the canvas, or the pairing alone. */
function showPaired(paired: boolean) {
  document.body.dataset.paired = String(paired);
  pairSection.hidden = paired;
  showInstall();
}

/** The tip that puts the page on the home screen, where it helps and wasn't closed. */
function showInstall() {
  const hint =
    document.body.dataset.paired === "true"
      ? installHint({
          agent: navigator.userAgent,
          touch: navigator.maxTouchPoints > 1,
          standalone:
            matchMedia("(display-mode: standalone)").matches ||
            (navigator as { standalone?: boolean }).standalone === true,
          closed: localStorage.getItem(INSTALL_CLOSED) === "true",
        })
      : null;
  install.hidden = hint === null;
  if (hint) {
    $<HTMLElement>(".install-text").textContent = text(
      hint === "ios" ? "phone.installIos" : "phone.installAndroid",
    );
  }
}
$<HTMLButtonElement>(".install-close").addEventListener("click", () => {
  localStorage.setItem(INSTALL_CLOSED, "true");
  showInstall();
});

// The agent is done or asks: a sound and a buzz where the page is in front, else a
// dot in its title until it is again. The push of Home Assistant tells a phone whose
// page is closed or behind another app, as the app on the computer sends it.
let audio: AudioContext | null = null;
document.addEventListener("pointerdown", () => {
  // A browser lets a page sound only after a tap.
  audio ??= new AudioContext();
  void audio.resume();
});
function showBell() {
  bell.setAttribute(
    "aria-pressed",
    String(localStorage.getItem(SOUND_OFF) !== "true"),
  );
}
bell.addEventListener("click", () => {
  localStorage.setItem(
    SOUND_OFF,
    String(localStorage.getItem(SOUND_OFF) !== "true"),
  );
  showBell();
});
function beep() {
  if (!audio) {
    return;
  }
  const now = audio.currentTime;
  for (const [at, pitch] of [
    [0, 880],
    [0.16, 1320],
  ] as const) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, now + at);
    volume.gain.exponentialRampToValueAtTime(0.25, now + at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.14);
    tone.connect(volume).connect(audio.destination);
    tone.start(now + at);
    tone.stop(now + at + 0.15);
  }
}
function signal() {
  const note = turnNote(chat?.entries ?? [], text);
  if (document.hidden) {
    document.title = `● ${note.title}`;
    return;
  }
  if (localStorage.getItem(SOUND_OFF) !== "true") {
    beep();
    navigator.vibrate?.(note.kind === "done" ? 120 : [80, 60, 80]);
  }
}
/** Tells the app whether the page is in front, so that it sends a push only while it isn't. */
function seen() {
  void post("/api/seen", { visible: !document.hidden }).catch(() => undefined);
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    document.title = TITLE;
  }
  seen();
});

/** Listens to the app; a phone that isn't paired is asked to scan the QR code or type the code. */
function connect() {
  const events = new EventSource("/api/events");
  events.addEventListener("open", () => {
    link.dataset.state = "on";
    showPaired(true);
    seen();
  });
  events.addEventListener("message", (event) => {
    take(JSON.parse((event as MessageEvent<string>).data));
  });
  events.addEventListener("error", () => {
    link.dataset.state = "off";
    if (events.readyState === EventSource.CLOSED) {
      // The server said no: is the phone still paired?
      void fetch("/api/hello").then(
        (answer) => {
          if (answer.status === 401) {
            showPaired(false);
          } else {
            setTimeout(connect, 3000);
          }
        },
        () => setTimeout(connect, 3000),
      );
    }
  });
}

async function pair() {
  const code = pairCodeOf(location.hash);
  if (code) {
    history.replaceState(null, "", "/");
    await fetch("/api/pair", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => undefined);
  }
  connect();
}

async function post(path: string, body: unknown = null) {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === null ? null : JSON.stringify(body),
  });
}

// The six digits of the window, typed where the page has no cookie of the browser,
// as an app on the home screen of an iPhone.
pairForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const code = typedCode(pairInput.value);
  if (!code) {
    pairWrong.hidden = false;
    return;
  }
  void post("/api/pair", { code }).then(
    (answer) => {
      pairWrong.hidden = answer.ok;
      if (answer.ok) {
        pairInput.value = "";
        connect();
      }
    },
    () => {
      pairWrong.hidden = false;
    },
  );
});

// An answer that the agent offered goes as a message, as if it were typed.
replies.addEventListener("click", (event) => {
  const reply = (event.target as Element).closest<HTMLElement>("[data-reply]");
  if (reply?.textContent) {
    void post("/api/chat", { prompt: reply.textContent, files: [] });
  }
});

// A message, with the photos chosen; Enter sends it, as Shift+Enter makes a new line.
composer.addEventListener("submit", (event) => {
  event.preventDefault();
  const prompt = input.value.trim();
  if (!prompt && photos.length === 0) {
    return;
  }
  const files = photos;
  photos = [];
  photoList.innerHTML = "";
  input.value = "";
  input.style.height = "";
  void post("/api/chat", { prompt, files }).then((answer) => {
    if (!answer.ok) {
      input.value = prompt;
    }
  });
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    composer.requestSubmit();
  }
});
input.addEventListener("input", () => {
  input.style.height = "";
  input.style.height = `${input.scrollHeight}px`;
});
stopButton.addEventListener("click", () => void post("/api/stop"));

/** A photo of the phone, shrunk to at most 2048 pixels, as JPEG. */
async function shrink(file: File): Promise<{ name: string; data: string }> {
  const bitmap = await createImageBitmap(file);
  const size = shrunk(bitmap.width, bitmap.height);
  const paper = document.createElement("canvas");
  paper.width = size.width;
  paper.height = size.height;
  paper.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
  const url = paper.toDataURL("image/jpeg", 0.85);
  return {
    name: `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`,
    data: url.slice(url.indexOf(",") + 1),
  };
}
photoInput.addEventListener("change", async () => {
  const chosen = [...(photoInput.files ?? [])];
  photoInput.value = "";
  photos = [...photos, ...(await Promise.all(chosen.map(shrink)))].slice(0, 6);
  photoList.innerHTML = photosHtml(
    photos.map((photo) => photo.name),
    text,
  );
});
photoList.addEventListener("click", (event) => {
  const drop = (event.target as Element).closest<HTMLElement>("[data-drop]");
  if (drop) {
    photos = photos.filter((_, at) => at !== Number(drop.dataset.drop));
    photoList.innerHTML = photosHtml(
      photos.map((photo) => photo.name),
      text,
    );
  }
});

// The canvas: one finger moves it, two zoom it, a double tap fits it; the buttons
// undo and redo a step, and fit it.
const touching = new Map<number, Spot>();
let start: { view: View; spots: Map<number, Spot> } | null = null;
let lastTap = 0;
const spotOf = (event: MouseEvent): Spot => {
  const rect = drawing.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
};
drawing.addEventListener("pointerdown", (event) => {
  drawing.setPointerCapture(event.pointerId);
  touching.set(event.pointerId, spotOf(event));
  start = view ? { view, spots: new Map(touching) } : null;
  if (touching.size === 1) {
    const now = Date.now();
    if (now - lastTap < 300 && canvas) {
      view = fitView(box(), canvas);
      placeCanvas();
    }
    lastTap = now;
  }
});
drawing.addEventListener("pointermove", (event) => {
  if (!(touching.has(event.pointerId) && start)) {
    return;
  }
  touching.set(event.pointerId, spotOf(event));
  const ids = [...start.spots.keys()];
  if (ids.length === 1) {
    const id = ids[0] as number;
    view = panView(
      start.view,
      start.spots.get(id) as Spot,
      touching.get(id) as Spot,
    );
  } else {
    const [a, b] = ids as [number, number];
    view = pinchView(
      start.view,
      [start.spots.get(a) as Spot, start.spots.get(b) as Spot],
      [touching.get(a) as Spot, touching.get(b) as Spot],
    );
  }
  placeCanvas();
});
for (const name of ["pointerup", "pointercancel"] as const) {
  drawing.addEventListener(name, (event) => {
    touching.delete(event.pointerId);
    start = view ? { view, spots: new Map(touching) } : null;
  });
}
drawing.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    if (view) {
      view = zoomView(view, spotOf(event), Math.exp(-event.deltaY / 300));
      placeCanvas();
    }
  },
  { passive: false },
);
for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-act]",
)) {
  button.addEventListener("click", () => {
    const act = button.dataset.act;
    if (act === "fit") {
      view = null;
      placeCanvas();
    } else {
      void post(`/api/${act}`);
    }
  });
}
new ResizeObserver(() => placeCanvas()).observe(drawing);

localize();
showBell();
void pair();
