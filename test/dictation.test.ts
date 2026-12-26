import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DICTATION_MOST,
  Dictation,
  type DictationLook,
  type Gpu,
  levelOf,
  microphoneFailure,
  namesOf,
  type Recorder,
  SPEECH_IDLE,
  type SpeechPart,
  type SpeechPort,
  SpeechWriter,
  spacedIn,
  speechKindHere,
} from "../src/renderer/dictation.ts";
import type { SpeechMessage } from "../src/renderer/speech.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import type { Document } from "../src/shared/document/model.ts";
import type { SpeechKind } from "../src/shared/speech/kinds.ts";
import { SPEECH_RATE } from "../src/shared/speech/mel.ts";
import { soundOf } from "./speech.ts";

/** A graphics card with or without numbers of 16 bits, and so many bytes at once. */
const gpuOf = (halves: boolean, bytes = 2 ** 31, fallback?: boolean): Gpu => ({
  requestAdapter: async () => ({
    features: { has: (name) => halves && name === "shader-f16" },
    limits: { maxStorageBufferBindingSize: bytes },
    ...(fallback === undefined
      ? {}
      : { info: { isFallbackAdapter: fallback } }),
  }),
});

describe("which Whisper runs here", () => {
  it("is the larger one on a graphics card that takes it, the smaller one otherwise", async () => {
    assert.equal(await speechKindHere(gpuOf(true)), "turbo");
    assert.equal(await speechKindHere(gpuOf(true, 2 ** 31, false)), "turbo");
    assert.equal(await speechKindHere(gpuOf(false)), "small");
    assert.equal(await speechKindHere(gpuOf(true, 2 ** 27)), "small");
    assert.equal(await speechKindHere(gpuOf(true, 2 ** 31, true)), "small");
    assert.equal(await speechKindHere(undefined), "small");
    assert.equal(
      await speechKindHere({ requestAdapter: async () => null }),
      "small",
    );
    assert.equal(
      await speechKindHere({
        requestAdapter: async () => {
          throw new Error("lost");
        },
      }),
      "small",
    );
  });
});

describe("the names that the user may say", () => {
  const drawing = (...texts: string[]) =>
    ({
      objects: Object.fromEntries([
        ["box", { kind: "path" }],
        ...texts.map((text, at) => [`t${at}`, { kind: "text", text }]),
      ]),
    }) as unknown as Document;

  it("are the texts of the drawing, each once, up to a line", () => {
    assert.equal(namesOf(undefined), "");
    assert.equal(namesOf(drawing()), "");
    assert.equal(
      namesOf(drawing("Familie\nMuster", " ", "Muster", "2026")),
      "Familie Muster, 2026.",
    );
    assert.equal(namesOf(drawing("x".repeat(200), "Probe")), "Probe.");
  });
});

describe("what was said in the field", () => {
  it("stands apart from the words beside it", () => {
    assert.equal(spacedIn("", 0, 0, "Hallo."), "Hallo.");
    assert.equal(spacedIn("Bitte", 5, 5, "Hallo."), " Hallo.");
    assert.equal(spacedIn("Bitte danach", 6, 6, "Hallo."), "Hallo. ");
    assert.equal(spacedIn("Bitte\n", 6, 6, "Hallo."), "Hallo.");
    assert.equal(spacedIn("(), so", 1, 1, "Hallo"), "Hallo");
    assert.equal(spacedIn("Nimm das hier", 5, 8, "dies"), "dies");
  });
});

describe("a microphone that doesn't come", () => {
  it("is refused, missing, taken, or fails otherwise", () => {
    const named = (name: string) => Object.assign(new Error("no"), { name });
    for (const [name, reason] of [
      ["NotAllowedError", "denied"],
      ["SecurityError", "denied"],
      ["NotFoundError", "missing"],
      ["OverconstrainedError", "missing"],
      ["NotReadableError", "busy"],
      ["AbortError", "busy"],
      ["TypeError", "broke"],
    ] as const) {
      assert.equal(microphoneFailure(named(name)), reason);
    }
    assert.equal(microphoneFailure(null), "broke");
  });
});

describe("the level", () => {
  it("goes from a whisper to a loud voice", () => {
    assert.equal(levelOf(new Float32Array(100)), 0);
    assert.equal(levelOf(new Float32Array(100).fill(0.9)), 1);
    const middle = levelOf(new Float32Array(100).fill(0.02));
    assert.ok(middle > 0.4 && middle < 0.6);
  });
});

const settled = () => new Promise(setImmediate);

const FILES = { encoder: "app://e", decoder: "app://d", vocabulary: "app://v" };
const PART: SpeechPart = {
  sound: new Float32Array(1),
  language: "de",
  names: "",
  first: true,
};

/** What a worker made up does with a message: a text, a failure, or it stops. */
type Answer = (
  message: SpeechMessage,
  kind: SpeechKind | null,
) => { text: string } | { why: string } | { stops: string | undefined } | null;

/** A writer over workers made up, and what it did with them. */
function writerOf(
  answer: Answer,
  {
    kind = "turbo" as SpeechKind,
    offer = (_kind: SpeechKind): unknown => "here",
    files = async (_kind: SpeechKind): Promise<unknown> => FILES,
  } = {},
) {
  const workers: { kind: SpeechKind | null; ended: boolean }[] = [];
  const timers = new Map<number, () => void>();
  const waits: number[] = [];
  const offers: SpeechKind[] = [];
  let next = 1;
  const writer = new SpeechWriter({
    worker: () => {
      const own = { kind: null as SpeechKind | null, ended: false };
      workers.push(own);
      const port: SpeechPort = {
        onmessage: null,
        onerror: null,
        terminate: () => {
          own.ended = true;
        },
        postMessage: (message) => {
          if (message.type === "speech-load") {
            own.kind = message.kind;
          }
          const answered = answer(message, own.kind);
          queueMicrotask(() => {
            if (!answered) {
              return;
            }
            if ("stops" in answered) {
              port.onerror?.(
                answered.stops === undefined ? {} : { message: answered.stops },
              );
              return;
            }
            const id = message.type === "speech" ? { id: message.id } : {};
            port.onmessage?.({
              data:
                "why" in answered
                  ? { type: "speech-failed", ...id, why: answered.why }
                  : message.type === "speech"
                    ? {
                        type: "speech-text",
                        id: message.id,
                        text: answered.text,
                      }
                    : { type: "speech-ready", gpu: true },
            });
          });
        },
      };
      return port;
    },
    kind: async () => kind,
    offer: async (asked) => {
      offers.push(asked);
      return offer(asked);
    },
    files,
    wait: (run, ms) => {
      waits.push(ms);
      timers.set(next, run);
      return next++;
    },
    forget: (timer) => {
      timers.delete(timer as number);
    },
  });
  const rest = () => {
    const [[at, run]] = [...timers] as [[number, () => void]];
    timers.delete(at);
    run();
  };
  return { writer, workers, timers, waits, offers, rest };
}

describe("the writer", () => {
  it("loads Whisper once, writes with it, and gives its memory back once it rests", async () => {
    const { writer, workers, timers, waits, offers, rest } = writerOf(
      (message) => ({ text: message.type === "speech" ? "Hallo" : "" }),
    );
    assert.equal(await writer.offer(), "here");
    writer.prepare();
    assert.equal(await writer.write(PART), "Hallo");
    assert.equal(await writer.write({ ...PART, first: false }), "Hallo");
    assert.deepEqual(workers, [{ kind: "turbo", ended: false }]);
    assert.deepEqual(offers, ["turbo"]);
    assert.equal(timers.size, 1);
    assert.ok(waits.every((ms) => ms === SPEECH_IDLE));
    rest();
    assert.equal(workers[0]?.ended, true);
    assert.equal(await writer.write(PART), "Hallo");
    assert.equal(workers.length, 2);
  });

  it("doesn't rest while it loads or writes", async () => {
    let come: (files: unknown) => void = () => {};
    const { writer, workers, timers, rest } = writerOf(() => null, {
      files: () =>
        new Promise((resolve) => {
          come = resolve;
        }),
    });
    writer.prepare();
    await new Promise(setImmediate);
    rest();
    assert.equal(timers.size, 1);
    come(FILES);
    await new Promise(setImmediate);
    // The worker loads, and says nothing yet.
    rest();
    assert.equal(timers.size, 1);
    assert.deepEqual(workers, [{ kind: "turbo", ended: false }]);
  });

  it("starts a worker that stopped anew, once", async () => {
    let stopped = false;
    const { writer, workers } = writerOf((message) => {
      if (message.type === "speech" && !stopped) {
        stopped = true;
        return { stops: "out of memory" };
      }
      return { text: "Hallo" };
    });
    assert.equal(await writer.write(PART), "Hallo");
    assert.deepEqual(workers, [
      { kind: "turbo", ended: true },
      { kind: "turbo", ended: false },
    ]);
  });

  it("takes the smaller Whisper where the larger one fails again, and stays with it", async () => {
    const { writer, workers, offers } = writerOf((_message, kind) =>
      kind === "turbo" ? { why: "lost the device" } : { text: "Hallo" },
    );
    assert.equal(await writer.write(PART), "Hallo");
    assert.deepEqual(
      workers.map((each) => each.kind),
      ["turbo", "turbo", "small"],
    );
    assert.deepEqual(offers, ["small"]);
    assert.equal(await writer.write(PART), "Hallo");
    assert.equal(workers.length, 3);
  });

  it("does so where a part fails as well, and writes the parts that wait with it", async () => {
    const { writer, workers } = writerOf((message, kind) =>
      message.type === "speech" && kind === "turbo"
        ? { why: "no memory" }
        : { text: "Hallo" },
    );
    assert.deepEqual(
      await Promise.all([
        writer.write(PART),
        writer.write({ ...PART, first: false }),
      ]),
      ["Hallo", "Hallo"],
    );
    assert.deepEqual(workers, [
      { kind: "turbo", ended: true },
      { kind: "turbo", ended: true },
      { kind: "small", ended: false },
    ]);
  });

  it("leaves out a part that nobody wants once its turn comes", async () => {
    let wanted = true;
    const { writer, workers } = writerOf((message) => {
      wanted = message.type !== "speech";
      return { text: "Hallo" };
    });
    assert.deepEqual(
      await Promise.all([
        writer.write(PART, () => wanted),
        writer.write(PART, () => wanted),
      ]),
      ["Hallo", ""],
    );
    assert.equal(workers.length, 1);
  });

  it("tries again at the end of the dictation where Whisper didn't load at its start", async () => {
    let tries = 0;
    const { writer } = writerOf(() => ({ text: "Hallo" }), {
      files: async () => {
        tries += 1;
        return tries === 1 ? { why: "offline" } : FILES;
      },
    });
    writer.prepare();
    await settled();
    assert.equal(await writer.write(PART), "Hallo");
  });

  it("says what the larger one said where the user wants no other, or why the other doesn't come", async () => {
    for (const [offered, why] of [
      ["declined", /lost the device/],
      [{ why: "no space" }, /no space/],
    ] as const) {
      const { writer } = writerOf(() => ({ why: "lost the device" }), {
        offer: () => offered,
      });
      await assert.rejects(writer.write(PART), why);
    }
  });

  it("says why the smaller one failed twice, or stopped without a word", async () => {
    const { writer, workers } = writerOf(() => ({ stops: undefined }), {
      kind: "small",
    });
    await assert.rejects(writer.write(PART), /stopped: it said not why/);
    assert.equal(workers.length, 2);
  });

  it("asks once where the files don't come, and says why", async () => {
    for (const [sent, why] of [
      [{ why: "offline" }, /^Error: offline$/],
      [null, /didn't say why/],
    ] as const) {
      let asked = 0;
      const { writer, workers } = writerOf(() => null, {
        files: async () => {
          asked += 1;
          return sent;
        },
      });
      await assert.rejects(writer.write(PART), why);
      assert.equal(asked, 1);
      assert.equal(workers.length, 0);
    }
  });

  it("rests by the clock of the window", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let ended = false;
    const writer = new SpeechWriter({
      worker: () => {
        const port: SpeechPort = {
          onmessage: null,
          onerror: null,
          terminate: () => {
            ended = true;
          },
          postMessage: (message) =>
            queueMicrotask(() =>
              port.onmessage?.({
                data:
                  message.type === "speech"
                    ? { type: "speech-text", id: message.id, text: "Hallo" }
                    : { type: "speech-ready", gpu: false },
              }),
            ),
        };
        return port;
      },
      kind: async () => "small",
      offer: async () => "here",
      files: async () => FILES,
    });
    assert.equal(await writer.write(PART), "Hallo");
    t.mock.timers.tick(SPEECH_IDLE - 1);
    assert.equal(ended, false);
    t.mock.timers.tick(1);
    assert.equal(ended, true);
  });
});

/** A dictation over a microphone and a writer made up. */
function dictationOf({
  offer = async (): Promise<unknown> => "here",
  write = async (part: SpeechPart) =>
    `${Math.round(part.sound.length / SPEECH_RATE)} s`,
  record = null as (() => Promise<Recorder>) | null,
} = {}) {
  const looks: DictationLook[] = [];
  const said: DepthLook[] = [];
  const inserted: string[] = [];
  const written: SpeechPart[] = [];
  const stops: boolean[] = [];
  let prepared = 0;
  let speak: (samples: Float32Array) => void = () => {};
  let unplug: () => void = () => {};
  const dictation = new Dictation({
    writer: {
      offer,
      prepare: () => {
        prepared += 1;
      },
      write: async (part, wanted) => {
        assert.equal(wanted?.(), true);
        written.push(part);
        return write(part);
      },
    },
    record: async (heard, ended) => {
      speak = heard;
      unplug = ended;
      return record
        ? record()
        : {
            stop: async (now) => {
              stops.push(now);
            },
          };
    },
    language: () => "de",
    names: () => "Muster.",
    shown: (look) => looks.push(look),
    said: (look) => said.push(look),
    insert: (text) => inserted.push(text),
  });
  /** Speaks a sound as the microphone gives it, in pieces. */
  const says = (sound: Float32Array) => {
    for (let at = 0; at < sound.length; at += 4096) {
      speak(sound.slice(at, at + 4096));
    }
  };
  return {
    dictation,
    looks,
    said,
    inserted,
    written,
    stops,
    says,
    unplug: () => unplug(),
    prepared: () => prepared,
  };
}

describe("a dictation", () => {
  it("listens, shows how loud and how long, and puts the text into the field at the end", async () => {
    const run = dictationOf();
    assert.equal(run.dictation.running, false);
    await run.dictation.toggle();
    assert.equal(run.dictation.running, true);
    assert.equal(run.prepared(), 1);
    run.says(soundOf([0.5, 0], [2, 0.2], [0.5, 0]));
    const last = run.looks.at(-1);
    assert.ok(last?.state === "listening");
    assert.equal(Math.round(last.seconds), 3);
    assert.ok(run.looks.some((each) => "level" in each && each.level > 0.5));
    await run.dictation.toggle();
    assert.deepEqual(run.inserted, ["3 s"]);
    assert.deepEqual(run.stops, [false]);
    assert.equal(run.written[0]?.names, "Muster.");
    assert.equal(run.written[0]?.first, true);
    assert.deepEqual(
      run.looks.map((each) => each.state).filter((s) => s !== "listening"),
      ["starting", "writing", "idle"],
    );
    assert.deepEqual(run.said, []);
    assert.equal(run.dictation.running, false);
    // The microphone may still give a piece after the end, which goes nowhere.
    run.says(soundOf([1, 0.2]));
    assert.equal(run.looks.at(-1)?.state, "idle");
  });

  it("writes a long one part by part while the user speaks, and nothing twice", async () => {
    const run = dictationOf();
    await run.dictation.toggle();
    const sentence = soundOf([7, 0.2], [0.6, 0]);
    for (let at = 0; at < 10; at += 1) {
      run.says(sentence);
    }
    assert.ok(run.written.length >= 2);
    await run.dictation.finish();
    const sum = run.written.reduce((all, { sound }) => all + sound.length, 0);
    assert.equal(sum, 10 * sentence.length);
    assert.ok(
      run.written.every(({ sound }) => sound.length <= 29 * SPEECH_RATE),
    );
    assert.deepEqual(
      run.written.map(({ first }) => first),
      run.written.map((_, at) => at === 0),
    );
    assert.equal(run.inserted.length, 1);
    assert.equal(run.inserted[0]?.split(" s").length, run.written.length + 1);
  });

  it("asks Whisper for nothing where nobody spoke, and says so", async () => {
    const run = dictationOf();
    await run.dictation.toggle();
    run.says(new Float32Array(40 * SPEECH_RATE));
    await run.dictation.finish();
    assert.deepEqual(run.written, []);
    assert.deepEqual(run.inserted, []);
    assert.deepEqual(run.said, [{ kind: "speech-nothing" }]);
  });

  it("keeps what it wrote where a part failed, and says why", async () => {
    let parts = 0;
    const run = dictationOf({
      write: async () => {
        parts += 1;
        if (parts === 2) {
          throw new Error("no memory");
        }
        return "Hallo";
      },
    });
    await run.dictation.toggle();
    for (let at = 0; at < 6; at += 1) {
      run.says(soundOf([7, 0.2], [0.6, 0]));
    }
    await run.dictation.finish();
    assert.deepEqual(run.inserted, ["Hallo"]);
    assert.deepEqual(run.said, [
      { kind: "speech-failed", reason: "broke", why: "no memory" },
    ]);
  });

  it("goes away without a trace where the user discards it, at any moment", async () => {
    const listening = dictationOf();
    await listening.dictation.toggle();
    listening.says(soundOf([2, 0.2]));
    listening.dictation.discard();
    assert.deepEqual(listening.stops, [true]);
    assert.equal(listening.dictation.running, false);
    // Discarded, nothing is left to discard or to end.
    listening.dictation.discard();
    await listening.dictation.finish();
    assert.deepEqual(listening.inserted, []);

    // While Whisper is offered.
    let offered: (answer: unknown) => void = () => {};
    const offering = dictationOf({
      offer: () =>
        new Promise((resolve) => {
          offered = resolve;
        }),
    });
    const started = offering.dictation.toggle();
    // A second click while it starts changes nothing.
    await offering.dictation.toggle();
    offering.dictation.discard();
    offered("here");
    await started;
    assert.deepEqual(offering.looks.at(-1), { state: "idle" });
    assert.equal(offering.prepared(), 0);

    // While the microphone is asked for, which comes, or doesn't, after that.
    for (const comes of [true, false]) {
      let microphone: (recorder: Recorder) => void = () => {};
      let refuse: (error: Error) => void = () => {};
      const stops: boolean[] = [];
      const asking = dictationOf({
        record: () =>
          new Promise((resolve, reject) => {
            microphone = resolve;
            refuse = reject;
          }),
      });
      const asked = asking.dictation.toggle();
      await settled();
      asking.dictation.discard();
      if (comes) {
        microphone({
          stop: async (now) => {
            stops.push(now);
          },
        });
      } else {
        refuse(new Error("late"));
      }
      await asked;
      assert.deepEqual(stops, comes ? [true] : []);
      assert.deepEqual(asking.said, []);
    }

    // While the last word is on its way, and while it is written.
    let ends: () => void = () => {};
    const ending = dictationOf({
      record: async () => ({
        stop: (now) =>
          now
            ? Promise.resolve()
            : new Promise((resolve) => {
                ends = resolve;
              }),
      }),
    });
    await ending.dictation.toggle();
    ending.says(soundOf([2, 0.2]));
    const finished = ending.dictation.finish();
    ending.says(soundOf([1, 0.2]));
    assert.equal(ending.looks.at(-1)?.state, "writing");
    ending.dictation.discard();
    ends();
    await finished;
    assert.deepEqual(ending.written, []);

    let wrote: (text: string) => void = () => {};
    const writing = dictationOf({
      write: () =>
        new Promise((resolve) => {
          wrote = resolve;
        }),
    });
    await writing.dictation.toggle();
    writing.says(soundOf([2, 0.2]));
    const done = writing.dictation.finish();
    await settled();
    writing.dictation.discard();
    wrote("Hallo");
    await done;
    assert.deepEqual(writing.inserted, []);
  });

  it("doesn't listen where Whisper came just now, was declined, or doesn't come", async () => {
    for (const [offer, said] of [
      [async () => "fetched", []],
      [async () => "declined", []],
      [
        async () => ({ why: "offline" }),
        [{ kind: "speech-failed", reason: "broke", why: "offline" }],
      ],
      [
        async () => {
          throw new Error("no answer");
        },
        [{ kind: "speech-failed", reason: "broke", why: "no answer" }],
      ],
    ] as const) {
      const run = dictationOf({ offer });
      await run.dictation.toggle();
      assert.deepEqual(run.said, said);
      assert.deepEqual(
        run.looks.map(({ state }) => state),
        ["starting", "idle"],
      );
      assert.equal(run.dictation.running, false);
    }
  });

  it("says why there is no microphone", async () => {
    const run = dictationOf({
      record: async () => {
        throw Object.assign(new Error("Permission denied"), {
          name: "NotAllowedError",
        });
      },
    });
    await run.dictation.toggle();
    assert.deepEqual(run.said, [
      { kind: "speech-failed", reason: "denied", why: "Permission denied" },
    ]);
    assert.equal(run.dictation.running, false);
  });

  it("ends by itself after ten minutes, and where the microphone goes", async () => {
    const long = dictationOf({ write: async () => "" });
    await long.dictation.toggle();
    const minute = new Float32Array(60 * SPEECH_RATE);
    for (let at = 0; at < DICTATION_MOST / 60; at += 1) {
      long.says(minute);
    }
    await settled();
    assert.deepEqual(long.stops, [false]);
    assert.equal(long.dictation.running, false);

    const unplugged = dictationOf();
    await unplugged.dictation.toggle();
    unplugged.says(soundOf([2, 0.2]));
    unplugged.unplug();
    await settled();
    assert.deepEqual(unplugged.inserted, ["2 s"]);
  });
});
