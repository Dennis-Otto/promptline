/**
 * The microphone of the chat: the button beside Send starts it and ends it, a strip in
 * the field shows how loud the user is and for how long they speak, and the text goes
 * where the caret is, never on to the agent by itself.
 */
import { SPEECH_RATE } from "../../../shared/speech/mel.ts";
import {
  Dictation,
  type DictationLook,
  type Gpu,
  namesOf,
  type Recorder,
  type SpeechPort,
  SpeechWriter,
  spacedIn,
  speechKindHere,
} from "../../dictation.ts";
import { locale, text } from "../../language.ts";
import { showDepthLook } from "../depth/index.ts";
import { announcer, composer, input } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";
import { current } from "../state/index.ts";

const button = composer.querySelector(".dictate") as HTMLButtonElement;
const strip = composer.querySelector(".dictation") as HTMLElement;
const levels = strip.querySelector(".dictation-level") as HTMLElement;
const time = strip.querySelector(".dictation-time") as HTMLElement;
const hint = strip.querySelector(".dictation-hint") as HTMLElement;

/** The bars of the level, the newest at the right, and how loud each is. */
const BARS = 10;
const bars = Array.from({ length: BARS }, () => {
  const bar = document.createElement("span");
  bar.className = "dictation-bar";
  levels.append(bar);
  return bar;
});
let loud: number[] = Array(BARS).fill(0);

/** How long the microphone still hears after the end, in ms, as the last word is on its way. */
const LAST_WORD = 250;

/** The microphone of the system, asked for now, whose samples go to `heard` alone. */
async function record(
  heard: (samples: Float32Array) => void,
  ended: () => void,
): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const context = new AudioContext({ sampleRate: SPEECH_RATE });
  const close = () => {
    for (const track of stream.getTracks()) {
      track.stop();
    }
    void context.close();
  };
  try {
    await context.audioWorklet.addModule("hearing-worklet.js");
    const hearing = new AudioWorkletNode(context, "hearing", {
      numberOfOutputs: 0,
    });
    hearing.port.onmessage = (event: MessageEvent<Float32Array>) =>
      heard(event.data);
    context.createMediaStreamSource(stream).connect(hearing);
    // Unplugged, or taken away by the system.
    stream.getAudioTracks()[0]?.addEventListener("ended", ended);
  } catch (error) {
    close();
    throw error;
  }
  return {
    stop: async (now) => {
      if (!now) {
        await new Promise((resolve) => setTimeout(resolve, LAST_WORD));
      }
      close();
    },
  };
}

/** What the look said last, so that a screen reader hears each state once. */
let state: DictationLook["state"] = "idle";

function show(look: DictationLook): void {
  if (look.state !== state) {
    state = look.state;
    strip.hidden = state === "idle";
    strip.dataset.state = state;
    button.setAttribute("aria-pressed", String(state === "listening"));
    button.toggleAttribute("aria-busy", state === "writing");
    const label = text(state === "listening" ? "speech.end" : "chat.dictate");
    button.title = label;
    button.setAttribute("aria-label", label);
    hint.textContent =
      state === "idle"
        ? ""
        : text(state === "listening" ? "speech.keys" : `speech.${state}`);
    if (state !== "idle") {
      announcer.say(text(`speech.${state}`));
    }
    loud = loud.fill(0);
    time.textContent = "";
  }
  if (look.state === "listening") {
    loud = [...loud.slice(1), look.level];
    const seconds = Math.floor(look.seconds);
    time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
  bars.forEach((bar, at) => {
    bar.style.setProperty("--level", String(loud[at] ?? 0));
  });
}

/** Puts what was said into the field, where the caret is, as if typed, so that Ctrl+Z takes it back. */
function insert(said: string): void {
  input.focus();
  const { value, selectionStart, selectionEnd } = input;
  document.execCommand(
    "insertText",
    false,
    spacedIn(value, selectionStart, selectionEnd, said),
  );
}

const dictation = new Dictation({
  writer: new SpeechWriter({
    worker: () => new Worker("image3d-worker.js") as unknown as SpeechPort,
    kind: () => speechKindHere((navigator as { readonly gpu?: Gpu }).gpu),
    offer: (kind) => window.app.speechOffer(kind),
    files: (kind) => window.app.speechModel(kind),
  }),
  record,
  language: () => locale,
  names: () => namesOf(current),
  shown: show,
  said: showDepthLook,
  insert,
});

/**
 * Starts a dictation into the message of the chat, or ends the one that listens. It never
 * listens unseen: not behind a sheet, and a hidden sidebar shows first.
 */
export function dictate(): void {
  if (!dictation.running) {
    if (document.querySelector("dialog:modal")) {
      return;
    }
    if (document.body.classList.contains("sidebar-hidden")) {
      document.querySelector<HTMLElement>('[data-command="sidebar"]')?.click();
    }
  }
  showPanel("chat");
  input.focus();
  void dictation.toggle();
}

export function wireDictation(): void {
  button.addEventListener("click", dictate);
  (strip.querySelector(".dictation-discard") as HTMLElement).addEventListener(
    "click",
    () => {
      dictation.discard();
      input.focus();
    },
  );
  // Before the field and the window take them: Enter ends the dictation rather than send
  // the message, and Escape throws it away.
  document.addEventListener(
    "keydown",
    (event) => {
      const target = event.target as Element;
      if (
        !dictation.running ||
        event.isComposing ||
        target.closest("dialog, [popover]") ||
        !(event.key === "Escape" || (event.key === "Enter" && !event.shiftKey))
      ) {
        return;
      }
      if (event.key === "Enter" && target !== input) {
        // A button that has the focus does what it says.
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") {
        dictation.discard();
      } else {
        void dictation.finish();
      }
    },
    true,
  );
}
