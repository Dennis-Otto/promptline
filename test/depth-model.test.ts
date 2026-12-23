import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  DEPTH_MODEL,
  DEPTH_MODEL_CARD,
  DEPTH_WORDS,
  DepthModel,
  DepthModelError,
  type DepthModelSpec,
  depthModelSpec,
  diskFiles,
  type Fetched,
  type ModelFiles,
  type ModelWords,
  piecesOf,
  STALL,
} from "../src/main/depth-model.ts";
import { tempFolder } from "./temp.ts";

/** The bytes of a made-up model, in pieces as a download brings them. */
const PIECES = [
  new Uint8Array([1, 2, 3, 4]),
  new Uint8Array([5, 6]),
  new Uint8Array([7]),
];
const WHOLE = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
const SHA = createHash("sha256").update(WHOLE).digest("hex");
const SPEC: DepthModelSpec = {
  url: "https://example.com/model.onnx",
  sha256: SHA,
  bytes: 7,
  file: "sample.onnx",
};

/** The files of a folder of models in memory. */
function memoryFiles(kept: Record<string, Uint8Array> = {}) {
  const files: ModelFiles & {
    kept: Record<string, Uint8Array>;
    read: ModelFiles["read"];
  } = {
    kept,
    read: (file) => kept[file] ?? null,
    write: (file, bytes) => {
      kept[file] = bytes;
    },
    remove: (file) => {
      delete kept[file];
    },
  };
  return files;
}

/** An answer that brings its body in pieces, of a length where given, failing where told. */
function answer(
  pieces: readonly Uint8Array[],
  length: string | null = "7",
  failAt = -1,
): Fetched {
  let at = 0;
  return {
    ok: true,
    status: 200,
    headers: { get: (name) => (name === "content-length" ? length : null) },
    body: new ReadableStream<Uint8Array>({
      pull(controller) {
        if (at === failAt) {
          controller.error(new Error("connection reset"));
          return;
        }
        const piece = pieces[at];
        at += 1;
        if (piece) {
          controller.enqueue(piece);
        } else {
          controller.close();
        }
      },
    }),
  };
}

const FILE = path.join("models", "sample.onnx");

describe("the model of depth maps", () => {
  it("is Depth Anything V2 Small, quantized, pinned to a revision and its checksum", () => {
    assert.match(
      DEPTH_MODEL.url,
      /^https:\/\/huggingface\.co\/onnx-community\/depth-anything-v2-small\/resolve\/[0-9a-f]{40}\/onnx\/model_quantized\.onnx$/,
    );
    assert.ok(DEPTH_MODEL.url.startsWith(DEPTH_MODEL_CARD));
    assert.match(DEPTH_MODEL.sha256, /^[0-9a-f]{64}$/);
    assert.equal(DEPTH_MODEL.bytes, 27_258_801);
  });

  it("takes a model of the environment, as the end-to-end test does, and the real one else", () => {
    assert.deepEqual(
      depthModelSpec({
        PROMPTLINE_DEPTH_MODEL_URL: "http://127.0.0.1:1/tiny.onnx",
        PROMPTLINE_DEPTH_MODEL_SHA256: SHA.toUpperCase(),
      }),
      {
        url: "http://127.0.0.1:1/tiny.onnx",
        sha256: SHA,
        bytes: 0,
        file: `depth-model-${SHA.slice(0, 12)}.onnx`,
      },
    );
    assert.equal(depthModelSpec({}), DEPTH_MODEL);
    assert.equal(
      depthModelSpec({
        PROMPTLINE_DEPTH_MODEL_URL: "http://127.0.0.1:1/tiny.onnx",
        PROMPTLINE_DEPTH_MODEL_SHA256: "abc",
      }),
      DEPTH_MODEL,
    );
    assert.equal(
      depthModelSpec({ PROMPTLINE_DEPTH_MODEL_SHA256: SHA }),
      DEPTH_MODEL,
    );
  });

  it("downloads once, tells how far it came, and keeps the file", async () => {
    const files = memoryFiles();
    const fetched: string[] = [];
    const model = new DepthModel(
      "models",
      async (url) => {
        fetched.push(url);
        return answer(PIECES);
      },
      () => SPEC,
      files,
    );
    const told: number[][] = [];
    const bytes = await model.bytes((received, total) =>
      told.push([received, total]),
    );
    assert.deepEqual(bytes, WHOLE);
    assert.deepEqual(told, [
      [4, 7],
      [6, 7],
      [7, 7],
      [7, 7],
    ]);
    assert.deepEqual(files.kept[FILE], WHOLE);
    // The second time from the file, which this run checked already.
    assert.deepEqual(await model.bytes(), WHOLE);
    assert.deepEqual(fetched, [SPEC.url]);
    // Another run checks the file it finds, and keeps it.
    const later = new DepthModel(
      "models",
      async () => answer([]),
      () => SPEC,
      files,
    );
    assert.deepEqual(await later.bytes(), WHOLE);
  });

  it("downloads again where the file broke, and shares one download between two calls", async () => {
    const files = memoryFiles({ [FILE]: new Uint8Array([9]) });
    let fetches = 0;
    const model = new DepthModel(
      "models",
      async () => {
        fetches += 1;
        return answer(PIECES, null);
      },
      () => ({ ...SPEC, bytes: 0 }),
      files,
    );
    const first: number[][] = [];
    const second: number[][] = [];
    const both = await Promise.all([
      model.bytes((received, total) => first.push([received, total])),
      model.bytes((received, total) => second.push([received, total])),
    ]);
    assert.equal(fetches, 1);
    assert.deepEqual(both, [WHOLE, WHOLE]);
    // Without a length, the window hears of the start and the end.
    assert.deepEqual(first, [
      [4, 0],
      [7, 7],
    ]);
    assert.deepEqual(second, first);
    assert.deepEqual(files.kept[FILE], WHOLE);
  });

  it("says plainly why there is no model: no connection, or a file that isn't the model", async () => {
    const files = memoryFiles();
    const fails = async (
      fetch: () => Promise<Fetched>,
      reason: string,
      why: RegExp,
    ) => {
      const model = new DepthModel("models", fetch, () => SPEC, files);
      await assert.rejects(
        model.bytes(),
        (error: unknown) =>
          error instanceof DepthModelError &&
          error.reason === reason &&
          why.test(error.message),
      );
    };
    await fails(
      async () => {
        throw new Error("getaddrinfo ENOTFOUND");
      },
      "offline",
      /didn't download from huggingface\.co \(getaddrinfo ENOTFOUND\)\. .*check the connection/,
    );
    await fails(
      async () => ({ ...answer([]), ok: false, status: 404 }),
      "offline",
      /HTTP 404/,
    );
    await fails(
      async () => ({ ...answer([]), body: null }),
      "offline",
      /HTTP 200/,
    );
    await fails(
      async () => answer(PIECES, "7", 1),
      "offline",
      /connection reset/,
    );
    await fails(
      async () => answer([new Uint8Array([6, 6, 6])]),
      "mismatch",
      /its SHA-256 differs, so it wasn't kept.*picture model/,
    );
    assert.deepEqual(files.kept, {});
    assert.equal(new DepthModelError("offline", "x").name, "DepthModelError");
  });

  it("gives up a download that stands still, so that the next ask starts anew", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let cancelled = 0;
    let stands = true;
    const files = memoryFiles();
    const model = new DepthModel(
      "models",
      async () =>
        stands
          ? {
              ...answer([]),
              body: new ReadableStream<Uint8Array>({
                start: (controller) =>
                  controller.enqueue(PIECES[0] as Uint8Array),
                cancel: () => {
                  cancelled += 1;
                },
              }),
            }
          : answer(PIECES),
      () => SPEC,
      files,
    );
    /** Lets what waits go on, past the piece that came. */
    const settle = async () => {
      for (let turn = 0; turn < 10; turn += 1) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    const told: number[] = [];
    const failed: DepthModelError[] = [];
    const asking = model
      .bytes((received) => told.push(received))
      .catch((error: DepthModelError) => failed.push(error));
    await settle();
    assert.deepEqual(told, [4]);
    t.mock.timers.tick(STALL - 1);
    await settle();
    assert.equal(failed.length, 0);
    t.mock.timers.tick(1);
    await asking;
    assert.equal(failed[0]?.reason, "offline");
    assert.match(String(failed[0]?.message), /\(nothing came for 60 s\)/);
    assert.equal(cancelled, 1);
    stands = false;
    assert.deepEqual(await model.bytes(), WHOLE);
    // A whole one ends by itself, and leaves no timer behind.
    const whole: number[] = [];
    for await (const piece of piecesOf(
      answer(PIECES).body as ReadableStream<Uint8Array>,
    )) {
      whole.push(...piece);
    }
    assert.deepEqual(whole, [...WHOLE]);
  });

  it("says why in the words of the model that it downloads, such as that which makes pictures sharp", async () => {
    const words: ModelWords = {
      offline: (why) => `The sharp model is offline (${why}).`,
      mismatch: "The sharp model isn't the one.",
    };
    const fails = async (fetch: () => Promise<Fetched>, message: string) => {
      const model = new DepthModel(
        "models",
        fetch,
        () => SPEC,
        memoryFiles(),
        words,
      );
      await assert.rejects(model.bytes(), (error: unknown) => {
        assert.ok(error instanceof DepthModelError);
        assert.equal(error.message, message);
        return true;
      });
    };
    await fails(async () => {
      throw new Error("getaddrinfo ENOTFOUND");
    }, "The sharp model is offline (getaddrinfo ENOTFOUND).");
    await fails(
      async () => ({ ...answer([]), ok: false, status: 404 }),
      "The sharp model is offline (HTTP 404).",
    );
    await fails(
      async () => answer(PIECES, "7", 1),
      "The sharp model is offline (connection reset).",
    );
    await fails(
      async () => answer([new Uint8Array([6, 6, 6])]),
      "The sharp model isn't the one.",
    );
    // Without words of its own, it speaks of depth maps.
    assert.match(DEPTH_WORDS.offline("x"), /model of depth maps.*\(x\)/);
    assert.match(DEPTH_WORDS.mismatch, /model of depth maps/);
  });

  it("asks for the real model and keeps it on the disk unless told otherwise", async () => {
    const folder = tempFolder("promptline-models-");
    try {
      const asked: string[] = [];
      const model = new DepthModel(folder, async (url) => {
        asked.push(url);
        return { ...answer([]), ok: false, status: 503 };
      });
      await assert.rejects(model.bytes(), DepthModelError);
      assert.deepEqual(asked, [DEPTH_MODEL.url]);
      // The files on the disk: written beside first, then in their place.
      const file = path.join(folder, "deep", "sample.onnx");
      assert.equal(diskFiles.read(file), null);
      diskFiles.write(file, WHOLE);
      assert.deepEqual(new Uint8Array(readFileSync(file)), WHOLE);
      assert.equal(existsSync(`${file}.part`), false);
      assert.deepEqual(
        new Uint8Array(diskFiles.read(file) as Uint8Array),
        WHOLE,
      );
      diskFiles.remove(file);
      diskFiles.remove(file);
      assert.equal(existsSync(file), false);
      // A file that can't take its place leaves nothing beside it.
      mkdirSync(path.join(file, "held"), { recursive: true });
      assert.throws(() => diskFiles.write(file, WHOLE));
      assert.equal(existsSync(`${file}.part`), false);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
