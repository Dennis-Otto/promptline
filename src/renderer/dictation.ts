/**
 * The dictation of the chat, the side of the page: the user speaks, a worker writes it
 * down here on the computer with Whisper (speech.ts), and the text goes into the field of
 * the message, where the user reads it before they send it; nothing is ever sent by
 * itself. What was recorded stays in the memory of the window and goes with the
 * dictation: it reaches no file, no main process and no network. A long dictation is
 * written part by part as it goes, cut in the pauses between the words. Plain functions,
 * so that the tests run them without a microphone and without the models.
 */
import type { DepthLook, SpeechFailure } from "../shared/depth-look.ts";
import type { Document } from "../shared/document/model.ts";
import {
  SPEECH_PARTS,
  type SpeechFiles,
  type SpeechKind,
} from "../shared/speech/kinds.ts";
import { SPEECH_RATE } from "../shared/speech/mel.ts";
import {
  cutOf,
  loudness,
  PART_MOST,
  spokenOf,
} from "../shared/speech/sound.ts";
import type { SpeechLanguage } from "../shared/speech/words.ts";
import type { SpeechMessage, SpeechReply } from "./speech.ts";

/** The graphics card, as far as WebGPU tells it. */
export interface Gpu {
  requestAdapter(): Promise<{
    readonly features: { has(name: string): boolean };
    readonly limits: { readonly maxStorageBufferBindingSize: number };
    readonly info?: { readonly isFallbackAdapter?: boolean };
  } | null>;
}

/** The bytes that a graphics card takes at once at least, for the largest weights of Whisper. */
const LARGEST_WEIGHTS = 2 ** 28;

/**
 * The Whisper that this computer runs: the larger one where its graphics card takes
 * numbers of 16 bits and weights as large, the smaller one on the processor otherwise.
 */
export async function speechKindHere(
  gpu: Gpu | undefined,
): Promise<SpeechKind> {
  const adapter = await gpu?.requestAdapter().catch(() => null);
  return adapter?.features.has("shader-f16") &&
    adapter.limits.maxStorageBufferBindingSize >= LARGEST_WEIGHTS &&
    adapter.info?.isFallbackAdapter !== true
    ? "turbo"
    : "small";
}

/** The most characters of the names that Whisper may expect. */
const MOST_NAMES = 120;

/** What the texts of a drawing say, such as the name on a sign, so that Whisper writes a name as the drawing does. */
export function namesOf(document: Document | undefined): string {
  let names = "";
  for (const object of Object.values(document?.objects ?? {})) {
    const said =
      object.kind === "text" ? object.text.replace(/\s+/g, " ").trim() : "";
    if (
      said !== "" &&
      !names.includes(said) &&
      names.length + said.length + 2 <= MOST_NAMES
    ) {
      names += names === "" ? said : `, ${said}`;
    }
  }
  return names === "" ? "" : `${names}.`;
}

/** A text as it goes between two places of a field, with a space on either side where a word would touch it. */
export function spacedIn(
  value: string,
  start: number,
  end: number,
  said: string,
): string {
  const before = /[^\s([{„“"'‚‘/]$/.test(value.slice(0, start)) ? " " : "";
  const after = /^[^\s)\]}.,;:!?“”"'‘’/]/.test(value.slice(end)) ? " " : "";
  return `${before}${said}${after}`;
}

/** Why the system gives no microphone, by the name of its error. */
export function microphoneFailure(error: unknown): SpeechFailure {
  switch ((error as { readonly name?: string } | null)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "missing";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "broke";
  }
}

/** The worker as the page holds it. */
export interface SpeechPort {
  postMessage(message: SpeechMessage): void;
  onmessage: ((event: { readonly data: SpeechReply }) => void) | null;
  /** A worker that stopped, as by an error that it didn't catch or too little memory. */
  onerror: ((event: { readonly message?: string }) => void) | null;
  terminate(): void;
}

/** What the page gives for writing: its worker, and what the main process says of a Whisper and of its files. */
export interface WriterPage {
  readonly worker: () => SpeechPort;
  readonly kind: () => Promise<SpeechKind>;
  readonly offer: (kind: SpeechKind) => Promise<unknown>;
  readonly files: (kind: SpeechKind) => Promise<unknown>;
  readonly wait?: (run: () => void, ms: number) => unknown;
  readonly forget?: (timer: unknown) => void;
}

/** How long the worker keeps Whisper after the last dictation, in ms, before it gives its memory back. */
export const SPEECH_IDLE = 120_000;

/** Why Whisper isn't there at all, which another try doesn't change. */
class NoWhisper extends Error {}

/** Why something of the main process didn't come, in its words. */
function whyOf(sent: unknown): string {
  const { why } = (sent ?? {}) as { readonly why?: unknown };
  return typeof why === "string" ? why : "the main process didn't say why";
}

/** The files of a Whisper as the main process sent them; a NoWhisper says why they didn't come. */
function filesOf(sent: unknown): SpeechFiles {
  const files = (sent ?? {}) as Record<string, unknown>;
  if (SPEECH_PARTS.every((part) => typeof files[part] === "string")) {
    return files as SpeechFiles;
  }
  throw new NoWhisper(whyOf(sent));
}

/** A part of a dictation, as the page has it written. */
export type SpeechPart = Omit<
  Extract<SpeechMessage, { type: "speech" }>,
  "type" | "id"
>;

/**
 * Writes down what someone says, in a worker that it starts at the first part and ends a
 * while after the last. A worker that fails is started anew once; where the larger
 * Whisper fails again, as on a graphics card with too little memory, the smaller one
 * takes over for as long as the window is open.
 */
export class SpeechWriter {
  readonly #page: WriterPage;
  #kind: SpeechKind | null = null;
  #worker: SpeechPort | null = null;
  #ready: Promise<void> | null = null;
  #failures = 0;
  #next = 1;
  #queue: Promise<unknown> = Promise.resolve();
  /** Who waits for the worker: the load by 0, a part by its id. */
  readonly #waiting = new Map<
    number,
    { done: (text: string) => void; failed: (error: Error) => void }
  >();
  #timer: unknown = null;

  constructor(page: WriterPage) {
    this.#page = page;
  }

  /** What the main process says of the Whisper of this computer: "here", "fetched", "declined", or why not. */
  async offer(): Promise<unknown> {
    this.#kind ??= await this.#page.kind();
    return this.#page.offer(this.#kind);
  }

  /** Loads Whisper, so that it is ready by the end of what the user says. */
  prepare(): void {
    void this.#load().catch(() => {});
  }

  /**
   * The text of a part, written after those before it; an error says why there is none.
   * One that nobody wants any more once its turn comes, as the user threw the dictation
   * away, is left out.
   */
  write(part: SpeechPart, wanted: () => boolean = () => true): Promise<string> {
    const written = this.#queue.then(() => (wanted() ? this.#text(part) : ""));
    this.#queue = written.catch(() => {});
    return written;
  }

  async #text(part: SpeechPart): Promise<string> {
    for (;;) {
      try {
        await this.#load();
        const text = await this.#ask(this.#next++, (id) => ({
          type: "speech",
          id,
          ...part,
        }));
        this.#failures = 0;
        return text;
      } catch (error) {
        this.#end(error as Error);
        if (error instanceof NoWhisper) {
          throw error;
        }
        this.#failures += 1;
        if (this.#failures % 2 === 0) {
          if (this.#kind !== "turbo") {
            throw error;
          }
          this.#kind = "small";
          const offered = await this.offer();
          if (offered !== "here" && offered !== "fetched") {
            // The user wants no other: what the larger one said stays the reason.
            throw offered === "declined" ? error : new Error(whyOf(offered));
          }
        }
      } finally {
        this.#rest();
      }
    }
  }

  #load(): Promise<void> {
    this.#ready ??= (async () => {
      this.#kind ??= await this.#page.kind();
      const kind = this.#kind;
      const files = filesOf(await this.#page.files(kind));
      const worker = this.#page.worker();
      this.#worker = worker;
      worker.onmessage = ({ data }) => {
        const { id = 0 } = data as { readonly id?: number };
        const waits = this.#waiting.get(id);
        this.#waiting.delete(id);
        if (data.type === "speech-failed") {
          waits?.failed(new Error(data.why));
        } else {
          waits?.done(data.type === "speech-text" ? data.text : "");
        }
      };
      worker.onerror = ({ message }) =>
        this.#end(
          new Error(
            `the worker of Whisper stopped: ${message || "it said not why"}`,
          ),
        );
      await this.#ask(0, () => ({ type: "speech-load", kind, files }));
    })().catch((error: Error) => {
      this.#end(error);
      throw error;
    });
    this.#rest();
    return this.#ready;
  }

  #ask(id: number, message: (id: number) => SpeechMessage): Promise<string> {
    return new Promise((done, failed) => {
      this.#waiting.set(id, { done, failed });
      (this.#worker as SpeechPort).postMessage(message(id));
    });
  }

  /** Ends the worker; whoever waits for it hears why. */
  #end(error: Error): void {
    this.#worker?.terminate();
    this.#worker = null;
    this.#ready = null;
    const waiting = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const { failed } of waiting) {
      failed(error);
    }
  }

  /** Ends the worker a while from now, unless someone waits for it then. */
  #rest(): void {
    const {
      wait = setTimeout,
      forget = clearTimeout as (timer: unknown) => void,
    } = this.#page;
    forget(this.#timer);
    this.#timer = wait(() => {
      if (this.#waiting.size > 0 || (this.#ready && !this.#worker)) {
        // At work, or its files are still on their way.
        this.#rest();
        return;
      }
      this.#end(new Error("Whisper rests"));
    }, SPEECH_IDLE);
  }
}

/** A microphone that records. */
export interface Recorder {
  /** Stops it: after the last word came through, or at once. */
  stop(now: boolean): Promise<void>;
}

/** How the dictation stands, as the field of the message shows it. */
export type DictationLook =
  | { readonly state: "idle" }
  /** The microphone or Whisper is asked for. */
  | { readonly state: "starting" }
  | {
      readonly state: "listening";
      /** How loud the user is, from 0 to 1. */
      readonly level: number;
      readonly seconds: number;
    }
  /** The user is done, and the text comes. */
  | { readonly state: "writing" };

/** What the dictation needs of the page. */
export interface DictationPage {
  readonly writer: Pick<SpeechWriter, "offer" | "prepare" | "write">;
  /** Starts the microphone, which gives what it hears at SPEECH_RATE, and says where it ends by itself. */
  readonly record: (
    heard: (samples: Float32Array) => void,
    ended: () => void,
  ) => Promise<Recorder>;
  /** The language of the window, and the names that the user may say. */
  readonly language: () => SpeechLanguage;
  readonly names: () => string;
  readonly shown: (look: DictationLook) => void;
  /** What the bar above the canvas says: that nobody spoke, or why nothing was written. */
  readonly said: (look: DepthLook) => void;
  /** Puts the text into the field of the message, where the caret is. */
  readonly insert: (text: string) => void;
}

/** The most seconds of a dictation, after which it ends as by a click. */
export const DICTATION_MOST = 600;

/** The loudness of a whisper and of a loud voice, in decibels, the ends of the level. */
const QUIET = -55;
const LOUD = -12;

/** How loud samples are, from 0 for a whisper to 1 for a loud voice. */
export function levelOf(samples: Float32Array): number {
  return Math.max(0, Math.min(1, (loudness(samples) - QUIET) / (LOUD - QUIET)));
}

/** What of a recording isn't written yet. */
class Unwritten {
  #pieces: Float32Array[] = [];
  length = 0;

  add(piece: Float32Array): void {
    this.#pieces.push(piece);
    this.length += piece.length;
  }

  /** The next part to write: what lies before a pause where there is more than a part, or else all of it. */
  next(): Float32Array {
    const sound = new Float32Array(this.length);
    let at = 0;
    for (const piece of this.#pieces) {
      sound.set(piece, at);
      at += piece.length;
    }
    const cut = cutOf(sound) ?? sound.length;
    const rest = sound.slice(cut);
    this.#pieces = [rest];
    this.length = rest.length;
    return sound.slice(0, cut);
  }
}

/** One dictation, from the click that starts it to the text. */
interface Run {
  recorder: Recorder | null;
  /** The user threw it away, or it ended. */
  gone: boolean;
  readonly unwritten: Unwritten;
  /** How many samples came in all. */
  heard: number;
  readonly parts: Promise<
    { readonly text: string } | { readonly why: string }
  >[];
  finishing: boolean;
}

/** The dictation of the window: one at a time. */
export class Dictation {
  readonly #page: DictationPage;
  #run: Run | null = null;

  constructor(page: DictationPage) {
    this.#page = page;
  }

  /** Whether one runs, whose keys Enter and Escape are. */
  get running(): boolean {
    return this.#run !== null;
  }

  /** Starts one, or ends the one that listens. */
  async toggle(): Promise<void> {
    await (this.#run ? this.finish() : this.#start());
  }

  /** Throws away what was said. */
  discard(): void {
    const run = this.#run;
    if (run) {
      this.#over(run);
      void run.recorder?.stop(true);
    }
  }

  /** Ends the one that listens: its text goes into the field. */
  async finish(): Promise<void> {
    const run = this.#run;
    if (!run?.recorder || run.finishing) {
      return;
    }
    run.finishing = true;
    this.#page.shown({ state: "writing" });
    await run.recorder.stop(false);
    if (run.gone) {
      return;
    }
    this.#write(run, true);
    const parts = await Promise.all(run.parts);
    if (run.gone) {
      return;
    }
    this.#over(run);
    const text = parts
      .flatMap((part) =>
        "text" in part && part.text !== "" ? [part.text] : [],
      )
      .join(" ");
    if (text !== "") {
      this.#page.insert(text);
    }
    const failed = parts.find((part) => "why" in part);
    if (failed) {
      this.#failed("broke", failed.why);
    } else if (text === "") {
      this.#page.said({ kind: "speech-nothing" });
    }
  }

  async #start(): Promise<void> {
    const run: Run = {
      recorder: null,
      gone: false,
      unwritten: new Unwritten(),
      heard: 0,
      parts: [],
      finishing: false,
    };
    this.#run = run;
    this.#page.shown({ state: "starting" });
    const { writer } = this.#page;
    const offered = await writer
      .offer()
      .catch((error: Error) => ({ why: error.message }));
    if (run.gone) {
      return;
    }
    if (offered !== "here") {
      // Whisper came just now, as the bar says: the user starts again once they want to,
      // as nobody expects to be heard minutes after a click.
      this.#over(run);
      if (offered !== "fetched" && offered !== "declined") {
        this.#failed("broke", whyOf(offered));
      }
      return;
    }
    let recorder: Recorder;
    try {
      recorder = await this.#page.record(
        (samples) => this.#hear(run, samples),
        () => void this.finish(),
      );
    } catch (error) {
      if (!run.gone) {
        this.#over(run);
        this.#failed(microphoneFailure(error), (error as Error).message);
      }
      return;
    }
    if (run.gone) {
      void recorder.stop(true);
      return;
    }
    run.recorder = recorder;
    this.#page.shown({ state: "listening", level: 0, seconds: 0 });
    // Whisper loads while the user speaks.
    writer.prepare();
  }

  #hear(run: Run, samples: Float32Array): void {
    if (run.gone) {
      return;
    }
    run.unwritten.add(samples);
    run.heard += samples.length;
    const seconds = run.heard / SPEECH_RATE;
    if (run.finishing) {
      return;
    }
    this.#page.shown({ state: "listening", level: levelOf(samples), seconds });
    this.#write(run, false);
    if (seconds >= DICTATION_MOST) {
      void this.finish();
    }
  }

  /** Has the next parts written where they are long enough, or all that is left at the end. */
  #write(run: Run, all: boolean): void {
    while (
      all
        ? run.unwritten.length > 0
        : run.unwritten.length > PART_MOST * SPEECH_RATE
    ) {
      const sound = run.unwritten.next();
      if (!spokenOf(sound)) {
        // Nobody spoke: nothing to load Whisper for, nor to wait.
        continue;
      }
      const first = run.parts.length === 0;
      run.parts.push(
        this.#page.writer
          .write(
            {
              sound,
              language: this.#page.language(),
              names: this.#page.names(),
              first,
            },
            () => !run.gone,
          )
          .then(
            (text) => ({ text }),
            (error: Error) => ({ why: error.message }),
          ),
      );
    }
  }

  #over(run: Run): void {
    run.gone = true;
    this.#run = null;
    this.#page.shown({ state: "idle" });
  }

  #failed(reason: SpeechFailure, why: string): void {
    this.#page.said({ kind: "speech-failed", reason, why });
  }
}
