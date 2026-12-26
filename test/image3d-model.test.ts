import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { DepthModelError, type Fetched } from "../src/main/depth-model.ts";
import {
  ISNET,
  ISNET_WORDS,
  IsnetModel,
  isnetSpec,
  type LargeFiles,
  LINES,
  LINES_MEGABYTES,
  LINES_WORDS,
  LinesModel,
  largeDisk,
  linesSpec,
  SAM,
  SAM_MEGABYTES,
  SAM_WORDS,
  SamModel,
  samSpec,
  TEXT,
  TEXT_MEGABYTES,
  TEXT_WORDS,
  TextModel,
  TRIPOSR,
  TRIPOSR_PARTS,
  TRIPOSR_WORDS,
  TriposrModel,
  type TriposrSpec,
  textSpec,
  triposrSpec,
} from "../src/main/image3d-model.ts";
import { tempFolder } from "./temp.ts";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

/** The three files of a tiny model, by their names. */
const FILES = {
  "triplane_q8.onnx": Uint8Array.of(1, 2, 3),
  "triplane_q8.onnx.data": Uint8Array.from(
    { length: 5000 },
    (_, at) => at % 251,
  ),
  "decoder.onnx": Uint8Array.of(9, 8),
};

/** The spec of that model, served from a test's host. */
function spec(): TriposrSpec {
  return triposrSpec({
    PROMPTLINE_IMAGE3D_MODEL_URL: "http://models.test/",
    PROMPTLINE_IMAGE3D_MODEL_SHA256: Object.values(FILES).map(sha).join(","),
  });
}

/** A body that comes in pieces of a size, or breaks after the first. */
function body(
  bytes: Uint8Array,
  piece = 1000,
  broken = false,
): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (broken && at > 0) {
        controller.error(new Error("the connection broke"));
        return;
      }
      if (at >= bytes.length) {
        controller.close();
        return;
      }
      controller.enqueue(bytes.slice(at, at + piece));
      at += piece;
    },
  });
}

/** A server of the files, which keeps what was asked, with its length where `length`. */
function server(
  asked: string[],
  serve: (url: string) => Fetched | Promise<Fetched> = (url) => {
    const bytes = FILES[url.split("/").pop() as keyof typeof FILES];
    return {
      ok: true,
      status: 200,
      headers: {
        get: (name) =>
          name === "content-length" ? String(bytes.length) : null,
      },
      body: body(bytes),
    };
  },
): (url: string) => Promise<Fetched> {
  return async (url) => {
    asked.push(url);
    return serve(url);
  };
}

/** Files in memory, which keep what was written. */
function memory(): LargeFiles & {
  kept: Map<string, Uint8Array>;
  aborted: string[];
} {
  const kept = new Map<string, Uint8Array>();
  const aborted: string[] = [];
  return {
    kept,
    aborted,
    sha256: async (file) => {
      const bytes = kept.get(file);
      return bytes ? sha(bytes) : null;
    },
    size: (file) => kept.get(file)?.length ?? null,
    begin: (file) => {
      const pieces: Uint8Array[] = [];
      return {
        add: (chunk) => {
          pieces.push(chunk);
        },
        end: () => {
          kept.set(file, Buffer.concat(pieces));
        },
        abort: () => {
          aborted.push(file);
        },
      };
    },
  };
}

describe("TripoSR's files", () => {
  it("are pinned with their checksums, or those that the environment names", () => {
    assert.deepEqual(TRIPOSR_PARTS, ["graph", "data", "decoder"]);
    assert.equal(TRIPOSR.parts.data.file, "triplane_q8.onnx.data");
    assert.ok(
      Object.values(TRIPOSR.parts).every(
        (part) => /^[0-9a-f]{64}$/.test(part.sha256) && part.bytes > 0,
      ),
    );
    assert.ok(
      TRIPOSR.parts.graph.url.includes(
        "/resolve/6f63d20348a169e9a2f04bdd8c520816dd3200e0/",
      ),
    );
    const own = spec();
    assert.equal(own.parts.decoder.url, "http://models.test/decoder.onnx");
    assert.equal(own.parts.graph.bytes, 0);
    assert.equal(
      own.folder,
      `triposr-${sha(FILES["triplane_q8.onnx"]).slice(0, 12)}`,
    );
    // TripoSR itself, where the app names no other.
    assert.equal(
      new TriposrModel("/models", server([])).addresses().data,
      `app://bundle/models/${TRIPOSR.folder}/triplane_q8.onnx.data`,
    );
    for (const env of [
      {},
      { PROMPTLINE_IMAGE3D_MODEL_URL: "http://models.test" },
      {
        PROMPTLINE_IMAGE3D_MODEL_URL: "http://models.test",
        PROMPTLINE_IMAGE3D_MODEL_SHA256: "a,b,c",
      },
      {
        PROMPTLINE_IMAGE3D_MODEL_URL: "http://models.test",
        PROMPTLINE_IMAGE3D_MODEL_SHA256: `${"a".repeat(64)},${"b".repeat(64)}`,
      },
    ]) {
      assert.equal(triposrSpec(env), TRIPOSR);
    }
  });

  it("download once, each written as it comes, and are served once checked", async () => {
    const asked: string[] = [];
    const files = memory();
    const heard: [number, number][] = [];
    const model = new TriposrModel(
      "/models",
      server(asked),
      () => spec(),
      files,
    );
    assert.equal(model.served(`${spec().folder}/decoder.onnx`), null);
    const [first, second] = await Promise.all([
      model.files((received, total) => heard.push([received, total])),
      model.files(),
    ]);
    assert.deepEqual(first, second);
    assert.equal(asked.length, 3);
    const folder = spec().folder;
    assert.equal(
      first.data,
      path.join("/models", folder, "triplane_q8.onnx.data"),
    );
    assert.deepEqual(
      files.kept.get(first.data),
      Buffer.from(FILES["triplane_q8.onnx.data"]),
    );
    // How far it came, all three counted, up to all of them.
    const all = 3 + 5000 + 2;
    assert.deepEqual(heard.at(-1), [all, all]);
    assert.ok(heard.every(([received, total]) => received <= total));
    assert.ok(heard.some(([received]) => received > 3 && received < 5003));
    // Served now, the others never.
    assert.equal(model.served(`${folder}/triplane_q8.onnx.data`), first.data);
    assert.equal(model.served(`${folder}/../secret`), null);
    assert.equal(model.served("other/decoder.onnx"), null);
    assert.deepEqual(model.addresses(), {
      graph: `app://bundle/models/${folder}/triplane_q8.onnx`,
      data: `app://bundle/models/${folder}/triplane_q8.onnx.data`,
      decoder: `app://bundle/models/${folder}/decoder.onnx`,
    });
    // Asked again, nothing downloads.
    await model.files();
    assert.equal(asked.length, 3);
    // A new run of the app checks the files that are there, and downloads none.
    const again = new TriposrModel(
      "/models",
      server(asked),
      () => spec(),
      files,
    );
    await again.files();
    assert.equal(asked.length, 3);
    assert.equal(again.served(`${folder}/decoder.onnx`), first.decoder);
  });

  it("download only the file that isn't the one, without a length the bar learns", async () => {
    const asked: string[] = [];
    const files = memory();
    const folder = spec().folder;
    for (const [name, bytes] of Object.entries(FILES)) {
      files.kept.set(path.join("/models", folder, name), bytes);
    }
    files.kept.set(
      path.join("/models", folder, "triplane_q8.onnx.data"),
      Uint8Array.of(0),
    );
    const heard: [number, number][] = [];
    const model = new TriposrModel(
      "/models",
      server(asked, (url) => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: body(FILES[url.split("/").pop() as keyof typeof FILES], 2000),
      })),
      () => spec(),
      files,
    );
    await model.files((received, total) => heard.push([received, total]));
    assert.deepEqual(asked, ["http://models.test/triplane_q8.onnx.data"]);
    assert.deepEqual(heard.at(-1), [5000, 5000]);
    assert.ok(heard.every(([received, total]) => received <= total));
  });

  it("learn the size of a file from its answer where the spec doesn't give it", async () => {
    const files = memory();
    const heard: [number, number][] = [];
    const model = new TriposrModel("/models", server([]), () => spec(), files);
    await model.files((received, total) => heard.push([received, total]));
    // The first piece of the weights is told against the sizes that came so far.
    assert.ok(
      heard.some(([received, total]) => received === 1003 && total === 5003),
    );
  });

  it("say why they didn't download, and keep nothing that broke", async () => {
    const broken = async (
      serve: (url: string) => Fetched | Promise<Fetched>,
    ) => {
      const files = memory();
      const model = new TriposrModel(
        "/models",
        server([], serve),
        () => spec(),
        files,
      );
      try {
        await model.files();
      } catch (error) {
        assert.ok(error instanceof DepthModelError);
        return { error: error as DepthModelError, files };
      }
      return assert.fail("no failure");
    };
    const offline = await broken(() => {
      throw new Error("getaddrinfo ENOTFOUND");
    });
    assert.equal(offline.error.reason, "offline");
    assert.equal(
      offline.error.message,
      TRIPOSR_WORDS.offline("getaddrinfo ENOTFOUND"),
    );
    const missing = await broken(() => ({
      ok: false,
      status: 404,
      headers: { get: () => null },
      body: null,
    }));
    assert.match(missing.error.message, /\(HTTP 404\)/);
    const cut = await broken((url) => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      body: body(FILES[url.split("/").pop() as keyof typeof FILES], 1, true),
    }));
    assert.match(cut.error.message, /the connection broke/);
    assert.equal(cut.files.aborted.length, 1);
    const other = await broken(() => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      body: body(Uint8Array.of(7, 7, 7)),
    }));
    assert.equal(other.error.reason, "mismatch");
    assert.equal(other.error.message, TRIPOSR_WORDS.mismatch);
    assert.equal(other.files.kept.size, 0);
    assert.equal(other.files.aborted.length, 1);
    // A full disk is no broken connection.
    const files = memory();
    const full = new TriposrModel("/models", server([]), () => spec(), {
      ...files,
      begin: (file) => ({
        ...files.begin(file),
        add: () => {
          throw Object.assign(new Error("ENOSPC: no space left on device"), {
            code: "ENOSPC",
          });
        },
      }),
    });
    await assert.rejects(
      full.files(),
      /couldn't be written to the disk \(ENOSPC: no space left on device\)/,
    );
    assert.equal(files.aborted.length, 1);
  });
});

describe("ISNet's file", () => {
  /** A tiny model in its place, served from a test's host. */
  const weights = Uint8Array.from({ length: 3000 }, (_, at) => at % 13);
  const own = () =>
    isnetSpec({
      PROMPTLINE_CUTOUT_MODEL_URL: "http://models.test/isnet/tiny.onnx",
      PROMPTLINE_CUTOUT_MODEL_SHA256: sha(weights).toUpperCase(),
    });

  it("is pinned with its checksum, or the one that the environment names", () => {
    assert.match(ISNET.parts.model.sha256, /^[0-9a-f]{64}$/);
    assert.equal(ISNET.parts.model.bytes, 178_648_008);
    assert.equal(
      ISNET.parts.model.url,
      "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
    );
    assert.deepEqual(own(), {
      folder: `isnet-${sha(weights).slice(0, 12)}`,
      parts: {
        model: {
          url: "http://models.test/isnet/tiny.onnx",
          sha256: sha(weights),
          bytes: 0,
          file: "isnet-general-use.onnx",
        },
      },
    });
    for (const env of [
      {},
      { PROMPTLINE_CUTOUT_MODEL_URL: "http://models.test/isnet.onnx" },
      {
        PROMPTLINE_CUTOUT_MODEL_URL: "http://models.test/isnet.onnx",
        PROMPTLINE_CUTOUT_MODEL_SHA256: "abc",
      },
      { PROMPTLINE_CUTOUT_MODEL_SHA256: "a".repeat(64) },
    ]) {
      assert.equal(isnetSpec(env), ISNET);
    }
    // ISNet itself, where the app names no other.
    assert.deepEqual(new IsnetModel("/models", server([])).addresses(), {
      model: `app://bundle/models/${ISNET.folder}/isnet-general-use.onnx`,
    });
  });

  it("downloads once, is served once checked, and says why not in its own words", async () => {
    const asked: string[] = [];
    const files = memory();
    const model = new IsnetModel(
      "/models",
      server(asked, () => ({
        ok: true,
        status: 200,
        headers: { get: () => String(weights.length) },
        body: body(weights),
      })),
      own,
      files,
    );
    const heard: [number, number][] = [];
    const paths = await model.files((received, total) =>
      heard.push([received, total]),
    );
    const folder = own().folder;
    assert.deepEqual(paths, {
      model: path.join("/models", folder, "isnet-general-use.onnx"),
    });
    assert.deepEqual(asked, ["http://models.test/isnet/tiny.onnx"]);
    assert.deepEqual(heard.at(-1), [3000, 3000]);
    assert.equal(model.served(`${folder}/isnet-general-use.onnx`), paths.model);
    await model.files();
    assert.equal(asked.length, 1);
    const offline = new IsnetModel(
      "/models",
      server([], () => {
        throw new Error("getaddrinfo ENOTFOUND");
      }),
      own,
      memory(),
    );
    await assert.rejects(offline.files(), {
      message: ISNET_WORDS.offline("getaddrinfo ENOTFOUND"),
    });
    const other = new IsnetModel(
      "/models",
      server([], () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: body(Uint8Array.of(1)),
      })),
      own,
      memory(),
    );
    await assert.rejects(other.files(), { message: ISNET_WORDS.mismatch });
  });
});

describe("the file of the model of line drawings", () => {
  const weights = Uint8Array.from({ length: 2000 }, (_, at) => at % 11);
  const own = () =>
    linesSpec({
      PROMPTLINE_LINES_MODEL_URL: "http://models.test/lines/tiny.onnx",
      PROMPTLINE_LINES_MODEL_SHA256: sha(weights).toUpperCase(),
    });

  it("is pinned with its checksum, or the one that the environment names", () => {
    assert.equal(
      LINES.parts.model.sha256,
      "ad2afcd1c5df459e2ff8e23dee888fc68b8b7b22dd3752f9e36f94acd19622a4",
    );
    assert.equal(LINES.parts.model.bytes, 17_185_981);
    assert.equal(LINES_MEGABYTES, 17);
    assert.match(
      LINES.parts.model.url,
      /^https:\/\/huggingface\.co\/ipsilondev\/informative-drawings-onnx\/resolve\/[0-9a-f]{40}\/contour_fp32\.onnx$/,
    );
    assert.deepEqual(own(), {
      folder: `lines-${sha(weights).slice(0, 12)}`,
      parts: {
        model: {
          url: "http://models.test/lines/tiny.onnx",
          sha256: sha(weights),
          bytes: 0,
          file: "contour_fp32.onnx",
        },
      },
    });
    for (const env of [
      {},
      { PROMPTLINE_LINES_MODEL_URL: "http://models.test/lines.onnx" },
      {
        PROMPTLINE_LINES_MODEL_URL: "http://models.test/lines.onnx",
        PROMPTLINE_LINES_MODEL_SHA256: "abc",
      },
    ]) {
      assert.equal(linesSpec(env), LINES);
    }
    assert.deepEqual(new LinesModel("/models", server([])).addresses(), {
      model: `app://bundle/models/${LINES.folder}/contour_fp32.onnx`,
    });
  });

  it("downloads once, and says why not in its own words", async () => {
    const asked: string[] = [];
    const model = new LinesModel(
      "/models",
      server(asked, () => ({
        ok: true,
        status: 200,
        headers: { get: () => String(weights.length) },
        body: body(weights),
      })),
      own,
      memory(),
    );
    const paths = await model.files();
    assert.deepEqual(paths, {
      model: path.join("/models", own().folder, "contour_fp32.onnx"),
    });
    await model.files();
    assert.deepEqual(asked, ["http://models.test/lines/tiny.onnx"]);
    const offline = new LinesModel(
      "/models",
      server([], () => {
        throw new Error("getaddrinfo ENOTFOUND");
      }),
      own,
      memory(),
    );
    await assert.rejects(offline.files(), {
      message: LINES_WORDS.offline("getaddrinfo ENOTFOUND"),
    });
    const other = new LinesModel(
      "/models",
      server([], () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: body(Uint8Array.of(1)),
      })),
      own,
      memory(),
    );
    await assert.rejects(other.files(), { message: LINES_WORDS.mismatch });
  });
});

describe("whether a model is here", () => {
  it("is told at a glance by the sizes of its files, without reading them", () => {
    const files = memory();
    const model = new IsnetModel("/models", server([]), () => ISNET, files);
    const file = path.join("/models", ISNET.folder, ISNET.parts.model.file);
    assert.equal(model.here(), false);
    files.kept.set(file, new Uint8Array(5));
    assert.equal(model.here(), false);
    files.size = () => ISNET.parts.model.bytes;
    assert.equal(model.here(), true);
    // One that a test names doesn't say how large it is.
    const own = new TriposrModel("/models", server([]), spec, memory());
    assert.equal(own.here(), false);
    const kept = memory();
    for (const { file } of Object.values(spec().parts)) {
      kept.kept.set(
        path.join("/models", spec().folder, file),
        Uint8Array.of(1),
      );
    }
    assert.equal(
      new TriposrModel("/models", server([]), spec, kept).here(),
      true,
    );
  });
});

describe("TripoSR's files on the disk", () => {
  it("are written beside their place, put there whole, and checked as they stream", async () => {
    const folder = tempFolder("promptline-triposr-");
    const file = path.join(folder, "deep", "weights.data");
    assert.equal(await largeDisk.sha256(file), null);
    assert.equal(largeDisk.size(file), null);
    const sink = largeDisk.begin(file);
    sink.add(Uint8Array.of(1, 2));
    sink.add(Uint8Array.of(3));
    assert.deepEqual([...readFileSync(`${file}.part`)], [1, 2, 3]);
    sink.end();
    assert.deepEqual([...readFileSync(file)], [1, 2, 3]);
    assert.equal(largeDisk.size(file), 3);
    assert.equal(await largeDisk.sha256(file), sha(Uint8Array.of(1, 2, 3)));
    const thrown = largeDisk.begin(path.join(folder, "gone.data"));
    thrown.add(Uint8Array.of(1));
    thrown.abort();
    assert.throws(() => readFileSync(path.join(folder, "gone.data.part")));
  });
});

describe("the files of SAM", () => {
  const encoder = Uint8Array.from({ length: 3000 }, (_, at) => at % 13);
  const decoder = Uint8Array.of(4, 5, 6);
  const own = () =>
    samSpec({
      PROMPTLINE_SAM_MODEL_URL: "http://models.test/sam/",
      PROMPTLINE_SAM_MODEL_SHA256: `${sha(encoder).toUpperCase()},${sha(decoder)}`,
    });

  it("are pinned with their checksums, or the ones that the environment names", () => {
    assert.equal(
      SAM.parts.encoder.sha256,
      "9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0",
    );
    assert.equal(
      SAM.parts.decoder.sha256,
      "f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb",
    );
    assert.equal(SAM_MEGABYTES, 40);
    for (const part of [SAM.parts.encoder, SAM.parts.decoder]) {
      assert.match(
        part.url,
        /^https:\/\/huggingface\.co\/Xenova\/slimsam-77-uniform\/resolve\/[0-9a-f]{40}\/onnx\/[a-z_]+\.onnx$/,
      );
      assert.ok(part.url.endsWith(`/${part.file}`));
    }
    assert.deepEqual(own(), {
      folder: `sam-${sha(encoder).slice(0, 12)}`,
      parts: {
        encoder: {
          url: "http://models.test/sam/vision_encoder.onnx",
          sha256: sha(encoder),
          bytes: 0,
          file: "vision_encoder.onnx",
        },
        decoder: {
          url: "http://models.test/sam/prompt_encoder_mask_decoder.onnx",
          sha256: sha(decoder),
          bytes: 0,
          file: "prompt_encoder_mask_decoder.onnx",
        },
      },
    });
    for (const env of [
      {},
      { PROMPTLINE_SAM_MODEL_URL: "http://models.test/sam" },
      {
        PROMPTLINE_SAM_MODEL_URL: "http://models.test/sam",
        PROMPTLINE_SAM_MODEL_SHA256: sha(encoder),
      },
      {
        PROMPTLINE_SAM_MODEL_URL: "http://models.test/sam",
        PROMPTLINE_SAM_MODEL_SHA256: `${sha(encoder)},abc`,
      },
    ]) {
      assert.equal(samSpec(env), SAM);
    }
    assert.deepEqual(new SamModel("/models", server([])).addresses(), {
      encoder: `app://bundle/models/${SAM.folder}/vision_encoder.onnx`,
      decoder: `app://bundle/models/${SAM.folder}/prompt_encoder_mask_decoder.onnx`,
    });
  });

  it("download once, and say why not in their own words", async () => {
    const asked: string[] = [];
    const bytes: Record<string, Uint8Array> = {
      "http://models.test/sam/vision_encoder.onnx": encoder,
      "http://models.test/sam/prompt_encoder_mask_decoder.onnx": decoder,
    };
    const model = new SamModel(
      "/models",
      server(asked, (url) => ({
        ok: true,
        status: 200,
        headers: { get: () => String(bytes[url]?.length) },
        body: body(bytes[url] as Uint8Array),
      })),
      own,
      memory(),
    );
    assert.deepEqual(await model.files(), {
      encoder: path.join("/models", own().folder, "vision_encoder.onnx"),
      decoder: path.join(
        "/models",
        own().folder,
        "prompt_encoder_mask_decoder.onnx",
      ),
    });
    await model.files();
    assert.deepEqual(asked.sort(), Object.keys(bytes).sort());
    const offline = new SamModel(
      "/models",
      server([], () => {
        throw new Error("getaddrinfo ENOTFOUND");
      }),
      own,
      memory(),
    );
    await assert.rejects(offline.files(), {
      message: SAM_WORDS.offline("getaddrinfo ENOTFOUND"),
    });
    const other = new SamModel(
      "/models",
      server([], () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: body(Uint8Array.of(1)),
      })),
      own,
      memory(),
    );
    await assert.rejects(other.files(), { message: SAM_WORDS.mismatch });
  });
});

describe("the language data of Tesseract", () => {
  const german = Uint8Array.from({ length: 2000 }, (_, at) => at % 7);
  const english = Uint8Array.of(1, 2, 3);
  const own = () =>
    textSpec({
      PROMPTLINE_TEXT_MODEL_URL: "http://models.test/tesseract/",
      PROMPTLINE_TEXT_MODEL_SHA256: `${sha(german).toUpperCase()},${sha(english)}`,
    });

  it("are pinned with their checksums, or the ones that the environment names", () => {
    assert.equal(
      TEXT.parts.deu.sha256,
      "306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b",
    );
    assert.equal(
      TEXT.parts.eng.sha256,
      "45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91",
    );
    assert.equal(TEXT_MEGABYTES, 4);
    for (const [language, part] of Object.entries(TEXT.parts)) {
      assert.equal(
        part.url,
        `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${language}@1.0.0/4.0.0_best_int/${language}.traineddata.gz`,
      );
      assert.ok(part.url.endsWith(`/${part.file}`));
    }
    assert.deepEqual(own(), {
      folder: `tesseract-${sha(german).slice(0, 12)}`,
      parts: {
        deu: {
          url: "http://models.test/tesseract/deu.traineddata.gz",
          sha256: sha(german),
          bytes: 0,
          file: "deu.traineddata.gz",
        },
        eng: {
          url: "http://models.test/tesseract/eng.traineddata.gz",
          sha256: sha(english),
          bytes: 0,
          file: "eng.traineddata.gz",
        },
      },
    });
    for (const env of [
      {},
      { PROMPTLINE_TEXT_MODEL_URL: "http://models.test/tesseract" },
      {
        PROMPTLINE_TEXT_MODEL_URL: "http://models.test/tesseract",
        PROMPTLINE_TEXT_MODEL_SHA256: sha(german),
      },
      {
        PROMPTLINE_TEXT_MODEL_URL: "http://models.test/tesseract",
        PROMPTLINE_TEXT_MODEL_SHA256: `${sha(german)},abc`,
      },
    ]) {
      assert.equal(textSpec(env), TEXT);
    }
    assert.deepEqual(new TextModel("/models", server([])).addresses(), {
      deu: `app://bundle/models/${TEXT.folder}/deu.traineddata.gz`,
      eng: `app://bundle/models/${TEXT.folder}/eng.traineddata.gz`,
    });
  });

  it("download once, and say why not in their own words", async () => {
    const asked: string[] = [];
    const bytes: Record<string, Uint8Array> = {
      "http://models.test/tesseract/deu.traineddata.gz": german,
      "http://models.test/tesseract/eng.traineddata.gz": english,
    };
    const model = new TextModel(
      "/models",
      server(asked, (url) => ({
        ok: true,
        status: 200,
        headers: { get: () => String(bytes[url]?.length) },
        body: body(bytes[url] as Uint8Array),
      })),
      own,
      memory(),
    );
    assert.deepEqual(await model.files(), {
      deu: path.join("/models", own().folder, "deu.traineddata.gz"),
      eng: path.join("/models", own().folder, "eng.traineddata.gz"),
    });
    await model.files();
    assert.deepEqual(asked.sort(), Object.keys(bytes).sort());
    const offline = new TextModel(
      "/models",
      server([], () => {
        throw new Error("getaddrinfo ENOTFOUND");
      }),
      own,
      memory(),
    );
    await assert.rejects(offline.files(), {
      message: TEXT_WORDS.offline("getaddrinfo ENOTFOUND"),
    });
    assert.match(TEXT_WORDS.offline("x"), /cdn\.jsdelivr\.net \(x\)/);
    const other = new TextModel(
      "/models",
      server([], () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: body(Uint8Array.of(1)),
      })),
      own,
      memory(),
    );
    await assert.rejects(other.files(), { message: TEXT_WORDS.mismatch });
  });
});
