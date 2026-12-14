import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  DepthModel,
  DepthModelError,
  type Fetched,
} from "../src/main/depth-model.ts";
import type { AskGeometry } from "../src/main/geometry.ts";
import {
  UPSCALE_MODEL,
  UPSCALE_MODEL_CARD,
  UPSCALE_WORDS,
  upscaleModelSpec,
} from "../src/main/upscale-model.ts";
import {
  type UpscaleHost,
  upscalePicture,
} from "../src/main/upscale-pictures.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
  type Process,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";

/** The header of a PNG of a size, which is all that the sharpness of a picture reads. */
function pngHeader(width: number, height: number): string {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const bytes = [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...u32(13),
    ..."IHDR".split("").map((character) => character.charCodeAt(0)),
    ...u32(width),
    ...u32(height),
    8,
    6,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ];
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

/** A picture of so many pixels over so many mm, engraved unless another process is given. */
function picture(
  id: string,
  size: number,
  mm: number,
  process: Process | null = null,
): Picture {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process,
    width: mm,
    height: mm,
    src: pngHeader(size, size),
  };
}

/** A drawing of a coarse picture, a sharp one, one that is cut, and a rectangle. */
function drawing(): Document {
  const objects: DrawObject[] = [
    // 10 pixels over 100 mm: far too coarse, four times larger.
    picture("image-coarse", 10, 100),
    // 1000 pixels over 10 mm: sharp enough.
    picture("image-sharp", 1000, 10),
    // Cut, it isn't engraved: no sharpness of its own.
    picture("image-cut", 10, 100, "cut"),
    {
      id: "rect-1",
      kind: "rect",
      name: "rect-1",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: null,
      width: 10,
      height: 10,
      cornerRadius: 0,
    },
  ];
  const document = createDocument();
  return {
    ...document,
    layers: [
      {
        ...(document.layers[0] as Document["layers"][number]),
        process: "engrave-raster",
        objects: objects.map((object) => object.id),
      },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
  };
}

/** The window, which makes the picture larger as asked and answers with its step, or as given. */
function window(
  answer: Awaited<ReturnType<AskGeometry>> = {
    label: "Make the picture sharp",
    operations: [],
  },
) {
  const asked: GeometryRequest[] = [];
  const geometry: AskGeometry = async (request) => {
    asked.push(request);
    return answer;
  };
  return { asked, geometry };
}

/** The app, with the window, the model and the bar as given. */
function app(extra: Partial<UpscaleHost> = {}) {
  const looks: (DepthLook | null)[] = [];
  const commits: [string, Operation[]][] = [];
  const shown = window();
  const host: UpscaleHost = {
    history: { document: drawing() },
    geometry: shown.geometry,
    showDepth: (look) => looks.push(look),
    ...extra,
  };
  const commit = (label: string, operations: Operation[]) =>
    commits.push([label, operations]);
  return { host, looks, commits, asked: shown.asked, commit };
}

describe("a picture made larger and sharp", () => {
  it("downloads the model at the first one, shows how far it came, and makes the coarse picture as much larger as it needs", async () => {
    const { host, looks, commits, asked, commit } = app({
      upscaleModel: {
        bytes: async (progress) => {
          progress(1, 2);
          progress(2, 2);
          return new Uint8Array(2);
        },
      },
    });
    assert.deepEqual(
      await upscalePicture(host, { id: "image-coarse" }, commit),
      { id: "image-coarse", factor: 4, method: "model" },
    );
    assert.deepEqual(asked, [
      { kind: "upscale", ids: ["image-coarse"], factor: 4, method: "model" },
    ]);
    assert.deepEqual(commits, [["Make the picture sharp", []]]);
    assert.deepEqual(looks, [
      { kind: "upscale-download", received: 1, total: 2 },
      { kind: "upscale-download", received: 2, total: 2 },
      { kind: "upscaled", id: "image-coarse", factor: 4, method: "model" },
    ]);
  });

  it("takes the factor asked, and twice where the picture is sharp already or isn't engraved", async () => {
    const { host, asked, commit } = app();
    assert.deepEqual(
      await upscalePicture(host, { id: "image-sharp", factor: 3 }, commit),
      { id: "image-sharp", factor: 3, method: "local" },
    );
    assert.deepEqual(
      await upscalePicture(host, { id: "image-sharp" }, commit),
      { id: "image-sharp", factor: 2, method: "local" },
    );
    assert.deepEqual(await upscalePicture(host, { id: "image-cut" }, commit), {
      id: "image-cut",
      factor: 2,
      method: "local",
    });
    assert.deepEqual(
      asked.map((request) => "factor" in request && request.factor),
      [3, 2, 2],
    );
  });

  it("makes it larger by Lanczos where the model didn't come, and says why", async () => {
    const offline = new DepthModel(
      "models",
      async (): Promise<Fetched> => {
        throw new Error("getaddrinfo ENOTFOUND");
      },
      () => UPSCALE_MODEL,
      { read: () => null, write: () => {}, remove: () => {} },
      UPSCALE_WORDS,
    );
    const { host, looks, asked, commit } = app({ upscaleModel: offline });
    const made = await upscalePicture(host, { id: "image-coarse" }, commit);
    assert.deepEqual(made, {
      id: "image-coarse",
      factor: 4,
      method: "local",
      why: UPSCALE_WORDS.offline("getaddrinfo ENOTFOUND"),
    });
    assert.match(
      made.why ?? "",
      /Real-ESRGAN, didn't download from huggingface\.co \(getaddrinfo ENOTFOUND\), so the picture was made larger here without it, by Lanczos/,
    );
    assert.equal(asked[0]?.kind === "upscale" && asked[0].method, "local");
    assert.deepEqual(looks.at(-1), {
      kind: "upscaled",
      id: "image-coarse",
      factor: 4,
      method: "local",
    });
    // A model that isn't the one is said so too.
    const wrong = new DepthModel(
      "models",
      async (): Promise<Fetched> => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array([6, 6, 6]));
            controller.close();
          },
        }),
      }),
      () => ({ ...UPSCALE_MODEL, bytes: 0 }),
      { read: () => null, write: () => {}, remove: () => {} },
      UPSCALE_WORDS,
    );
    const mismatch = await upscalePicture(
      { ...host, upscaleModel: wrong },
      { id: "image-sharp" },
      commit,
    );
    assert.equal(mismatch.why, UPSCALE_WORDS.mismatch);
    assert.match(mismatch.why ?? "", /its SHA-256 differs.*by Lanczos/);
  });

  it("stops at an error of the model that isn't about its download", async () => {
    const { host, asked, commits, commit } = app({
      upscaleModel: {
        bytes: async () => {
          throw new Error("The disk is full.");
        },
      },
    });
    await assert.rejects(
      upscalePicture(host, { id: "image-coarse" }, commit),
      /The disk is full\./,
    );
    assert.deepEqual(asked, []);
    assert.deepEqual(commits, []);
  });

  it("says why where the window made it no larger, and shows that it failed", async () => {
    const { host, looks, commits, commit } = app({
      geometry: window(null).geometry,
    });
    await assert.rejects(
      upscalePicture(host, { id: "image-coarse" }, commit),
      (error: unknown) =>
        error instanceof DocumentError &&
        error.message ===
          "The window made the picture no larger, as it couldn't read the picture.",
    );
    assert.deepEqual(looks, [{ kind: "failed", reason: "window" }]);
    const late = app({
      geometry: window({ unavailable: "the window didn't answer in time" })
        .geometry,
    });
    await assert.rejects(
      upscalePicture(late.host, { id: "image-coarse" }, late.commit),
      /^DocumentError: The window made the picture no larger: the window didn't answer in time\.$/,
    );
    assert.deepEqual(late.looks, [{ kind: "failed", reason: "window" }]);
    assert.deepEqual(commits, []);
  });

  it("makes the step without a bar to show it in, and fails the same", async () => {
    const commits: string[] = [];
    const host: UpscaleHost = {
      history: { document: drawing() },
      geometry: window().geometry,
      upscaleModel: {
        bytes: async (progress) => {
          progress(2, 2);
          return new Uint8Array(2);
        },
      },
    };
    assert.deepEqual(
      await upscalePicture(host, { id: "image-sharp" }, (label) =>
        commits.push(label),
      ),
      { id: "image-sharp", factor: 2, method: "model" },
    );
    assert.deepEqual(commits, ["Make the picture sharp"]);
    await assert.rejects(
      upscalePicture(
        { ...host, geometry: window(null).geometry },
        { id: "image-sharp" },
        () => {},
      ),
      DocumentError,
    );
  });

  it("takes only a picture of the drawing, and needs the window", async () => {
    const { host, commit } = app();
    for (const id of ["rect-1", "image-9"]) {
      await assert.rejects(
        upscalePicture(host, { id }, commit),
        (error: unknown) =>
          error instanceof DocumentError &&
          error.message ===
            `${id} is no picture of the drawing: name a picture by its id.`,
      );
    }
    await assert.rejects(
      upscalePicture(
        { ...host, geometry: undefined },
        { id: "image-coarse" },
        commit,
      ),
      /This takes the window of Promptline, which makes the picture larger\./,
    );
  });
});

describe("the model that makes pictures sharp", () => {
  it("is Real-ESRGAN, pinned to a revision and its checksum, or the one that the environment names", () => {
    assert.ok(UPSCALE_MODEL.url.startsWith(UPSCALE_MODEL_CARD));
    assert.match(
      UPSCALE_MODEL.url,
      /\/resolve\/[0-9a-f]{40}\/onnx\/realesr-general-x4v3\.onnx$/,
    );
    assert.match(UPSCALE_MODEL.sha256, /^[0-9a-f]{64}$/);
    assert.equal(UPSCALE_MODEL.bytes, 2_452_487);
    const sha = createHash("sha256").update("tiny").digest("hex");
    assert.deepEqual(
      upscaleModelSpec({
        PROMPTLINE_UPSCALE_MODEL_URL: "http://127.0.0.1:1/tiny.onnx",
        PROMPTLINE_UPSCALE_MODEL_SHA256: sha.toUpperCase(),
      }),
      {
        url: "http://127.0.0.1:1/tiny.onnx",
        sha256: sha,
        bytes: 0,
        file: `upscale-model-${sha.slice(0, 12)}.onnx`,
      },
    );
    assert.equal(upscaleModelSpec({}), UPSCALE_MODEL);
    assert.equal(
      upscaleModelSpec({
        PROMPTLINE_UPSCALE_MODEL_URL: "http://127.0.0.1:1/tiny.onnx",
        PROMPTLINE_UPSCALE_MODEL_SHA256: "abc",
      }),
      UPSCALE_MODEL,
    );
    assert.equal(
      upscaleModelSpec({ PROMPTLINE_UPSCALE_MODEL_SHA256: sha }),
      UPSCALE_MODEL,
    );
    assert.ok(new DepthModelError("offline", "x") instanceof Error);
  });
});
