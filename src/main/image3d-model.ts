/**
 * TripoSR, which makes a closed model of 3D of a picture, free under the MIT License,
 * the image encoder within it, DINO, under the Apache License 2.0: Promptline downloads
 * its three files once, when the user makes the first model of a picture here on the
 * computer, never before, 485 MB into a folder of its own in the folder of models, and
 * keeps each only where its SHA-256 is the one written here. ISNet, which cuts the
 * subject out of a photo first, free under the Apache License 2.0, comes the same way,
 * 179 MB, at the first picture whose background isn't clear, and the language data of
 * Tesseract, 4 MB, at the first text read. A file is written as it
 * comes, never held whole. The window's worker reads them from app://bundle/models/,
 * which serves them alone, and only once this run of the app checked them.
 */
import { createHash } from "node:crypto";
import {
  closeSync,
  createReadStream,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  writeSync,
} from "node:fs";
import path from "node:path";
import {
  TEXT_LANGUAGES,
  type TextLanguage,
} from "../shared/document/text-read.ts";
import {
  DepthModelError,
  type DepthModelSpec,
  type Fetched,
  type ModelWords,
  piecesOf,
} from "./depth-model.ts";

/** The page of the export of TripoSR to ONNX, which names its licence, MIT, and the model it comes from. */
export const TRIPOSR_CARD = "https://huggingface.co/cgb/triposr-onnx-webgpu";

/** The revision of that repository that Promptline takes. */
const REVISION = "6f63d20348a169e9a2f04bdd8c520816dd3200e0";

/** The files of TripoSR: the graph that sees a picture, the weights of that graph, and the decoder of the density. */
export const TRIPOSR_PARTS = ["graph", "data", "decoder"] as const;
export type TriposrPart = (typeof TRIPOSR_PARTS)[number];

/** A model of large files: the folder of its files in the folder of models, and each file. */
export interface LargeSpec<Part extends string> {
  readonly folder: string;
  readonly parts: Readonly<Record<Part, DepthModelSpec>>;
}

/**
 * A model that the environment names in place of `model`, as the end-to-end tests do with
 * tiny models of their own, so that no test downloads a real one: an address and the
 * checksums of its files in their order with commas between, kept in a folder named after
 * the first of them; `model` itself without an address, or with a checksum too few or
 * wrong. `fileAt` gives the address of a file.
 */
export function namedSpec<Part extends string>(
  model: LargeSpec<Part>,
  name: string,
  address: string | undefined,
  checksums: string | undefined,
  fileAt: (address: string, file: string) => string,
): LargeSpec<Part> {
  const parts = partsOf(model);
  const sums = (checksums ?? "").toLowerCase().split(",");
  if (
    !address ||
    sums.length !== parts.length ||
    !sums.every((sum) => /^[0-9a-f]{64}$/.test(sum))
  ) {
    return model;
  }
  const own = parts.map((part, index) => {
    const { file } = model.parts[part];
    const url = fileAt(address, file);
    return [part, { url, sha256: sums[index], bytes: 0, file }];
  });
  return {
    folder: `${name}-${(sums[0] as string).slice(0, 12)}`,
    parts: Object.fromEntries(own) as Record<Part, DepthModelSpec>,
  };
}

/** The address of a file of a model, where the environment gives that of its folder. */
export const inFolder = (address: string, file: string) =>
  `${address.replace(/\/+$/, "")}/${file}`;

/** The address of the one file of a model, as the environment gives it. */
const asGiven = (address: string) => address;

/** TripoSR: the folder of its files in the folder of models, and each file. */
export type TriposrSpec = LargeSpec<TriposrPart>;

/**
 * TripoSR as ONNX, its weights quantized to 8 bits, 485 MB, which the GPU of a
 * computer runs in seconds through WebGPU: pinned to a revision, each file checked by
 * its SHA-256. The weights keep the name that the graph gives them.
 */
export const TRIPOSR: TriposrSpec = {
  folder: "triposr-6f63d203",
  parts: {
    graph: {
      url: `${TRIPOSR_CARD}/resolve/${REVISION}/triplane_q8.onnx`,
      sha256:
        "7721f5a45e79e02de8c6e909c21fb8e922fd0b594038a8fc1cfefa42c79ad6d5",
      bytes: 885_712,
      file: "triplane_q8.onnx",
    },
    data: {
      url: `${TRIPOSR_CARD}/resolve/${REVISION}/triplane_q8.onnx.data`,
      sha256:
        "50bf9b1c1218dc2c7fb6051d0d2cb7a48a1c5f75cc86e67a9d0e09a931298e35",
      bytes: 483_785_728,
      file: "triplane_q8.onnx.data",
    },
    decoder: {
      url: `${TRIPOSR_CARD}/resolve/${REVISION}/decoder.onnx`,
      sha256:
        "6ff43581f1d2b46aa61764c2729a8d33985b51cb6c8088cf36ffee3fd70355eb",
      bytes: 173_796,
      file: "decoder.onnx",
    },
  },
};

/**
 * The model that the environment names: PROMPTLINE_IMAGE3D_MODEL_URL, the address of a
 * folder with the three files under their names, and PROMPTLINE_IMAGE3D_MODEL_SHA256,
 * their checksums with commas between, as the end-to-end test does with a tiny model of
 * its own, so that no test downloads the real one; TripoSR otherwise.
 */
export function triposrSpec(env: NodeJS.ProcessEnv): TriposrSpec {
  return namedSpec(
    TRIPOSR,
    "triposr",
    env.PROMPTLINE_IMAGE3D_MODEL_URL,
    env.PROMPTLINE_IMAGE3D_MODEL_SHA256,
    inFolder,
  );
}

/** The words of TripoSR where it failed to download. */
export const TRIPOSR_WORDS: ModelWords = {
  offline: (why) =>
    `TripoSR, the model that makes models of 3D of pictures, didn't download from huggingface.co (${why}). Promptline downloads its 485 MB once, at the first model of a picture: check the connection to the internet and try again, or make the model with method online.`,
  mismatch:
    "A file of TripoSR that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later, or make the model with method online.",
};

/**
 * The release of rembg that holds ISNet as ONNX, with the weights of DIS, its authors'
 * model of objects of any kind, under the Apache License 2.0; rembg itself is free
 * under the MIT License.
 */
export const ISNET_CARD =
  "https://github.com/danielgatis/rembg/releases/tag/v0.0.0";

/** ISNet has one file, its graph with its weights. */
export type IsnetPart = "model";

/** ISNet: the folder of its file in the folder of models, and the file. */
export type IsnetSpec = LargeSpec<IsnetPart>;

/**
 * ISNet as ONNX, 179 MB, which tells the subject of a photo from what is round it, on
 * the GPU in a second and on the processor in a few: checked by its SHA-256, since a
 * release's file can change.
 */
export const ISNET: IsnetSpec = {
  folder: "isnet-60920e99",
  parts: {
    model: {
      url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
      sha256:
        "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
      bytes: 178_648_008,
      file: "isnet-general-use.onnx",
    },
  },
};

/** How large ISNet is, in MB, as the agent reads it. */
export const ISNET_MEGABYTES = Math.round(ISNET.parts.model.bytes / 1e6);

/**
 * The model that the environment names: PROMPTLINE_CUTOUT_MODEL_URL, the address of
 * its file, and PROMPTLINE_CUTOUT_MODEL_SHA256, its checksum, as the end-to-end test
 * does with a tiny model of its own; ISNet otherwise.
 */
export function isnetSpec(env: NodeJS.ProcessEnv): IsnetSpec {
  return namedSpec(
    ISNET,
    "isnet",
    env.PROMPTLINE_CUTOUT_MODEL_URL,
    env.PROMPTLINE_CUTOUT_MODEL_SHA256,
    asGiven,
  );
}

/** The words of ISNet where it failed to download. */
export const ISNET_WORDS: ModelWords = {
  offline: (why) =>
    `ISNet, the model that cuts the subject out of a photo, didn't download from github.com (${why}). Promptline downloads its 179 MB once, the first time it cuts a subject out: check the connection to the internet and try again, or give a picture with a clear background.`,
  mismatch:
    "The file of ISNet that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later, or give a picture with a clear background.",
};

/**
 * The ONNX export of the three styles of Informative Drawings, by Caroline Chan, Frédo
 * Durand and Phillip Isola, under the MIT License, whose card names the weights and the
 * export that it comes from.
 */
export const LINES_CARD =
  "https://huggingface.co/ipsilondev/informative-drawings-onnx";

/** The model of line drawings has one file, its graph with its weights. */
export type LinesPart = "model";

/** The model of line drawings: the folder of its file in the folder of models, and the file. */
export type LinesSpec = LargeSpec<LinesPart>;

/**
 * The contour style of Informative Drawings as ONNX, 17 MB in 32-bit floats, which
 * draws a picture as clean lines, on the GPU in a moment and on the processor in some
 * seconds: from a pinned revision, checked by its SHA-256.
 */
export const LINES: LinesSpec = {
  folder: "lines-ad2afcd1",
  parts: {
    model: {
      url: "https://huggingface.co/ipsilondev/informative-drawings-onnx/resolve/8b82fc0163faed5e4e2c002c51cfa9cdaddee1cc/contour_fp32.onnx",
      sha256:
        "ad2afcd1c5df459e2ff8e23dee888fc68b8b7b22dd3752f9e36f94acd19622a4",
      bytes: 17_185_981,
      file: "contour_fp32.onnx",
    },
  },
};

/** How large the model of line drawings is, in MB, as the agent reads it. */
export const LINES_MEGABYTES = Math.round(LINES.parts.model.bytes / 1e6);

/**
 * The model that the environment names: PROMPTLINE_LINES_MODEL_URL, the address of its
 * file, and PROMPTLINE_LINES_MODEL_SHA256, its checksum, as the end-to-end test does
 * with a tiny model of its own; Informative Drawings otherwise.
 */
export function linesSpec(env: NodeJS.ProcessEnv): LinesSpec {
  return namedSpec(
    LINES,
    "lines",
    env.PROMPTLINE_LINES_MODEL_URL,
    env.PROMPTLINE_LINES_MODEL_SHA256,
    asGiven,
  );
}

/** The words of the model of line drawings where it failed to download. */
export const LINES_WORDS: ModelWords = {
  offline: (why) =>
    `The model of line drawings didn't download from huggingface.co (${why}). Promptline downloads its 17 MB once, at the first line drawing: check the connection to the internet and try again.`,
  mismatch:
    "The file of the model of line drawings that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later.",
};

/**
 * SlimSAM, a Segment Anything of Meta made smaller by its authors, as ONNX in the
 * export of Transformers.js, under the Apache License 2.0.
 */
export const SAM_CARD = "https://huggingface.co/Xenova/slimsam-77-uniform";

/** The revision of SlimSAM that Promptline downloads, as its files can change. */
const SAM_REVISION = "5850ab45f587c112167512ffef949107115e26a0";

/** SAM's files: the encoder that sees the picture once, and the decoder of each point. */
export const SAM_PARTS = ["encoder", "decoder"] as const;
export type SamPart = (typeof SAM_PARTS)[number];

/** SlimSAM: the folder of its files in the folder of models, and each file. */
export type SamSpec = LargeSpec<SamPart>;

/**
 * SlimSAM as ONNX, 40 MB, which cuts out the object at a point of a picture, the
 * picture seen in a few seconds and each point in a moment: pinned to a revision, each
 * file checked by its SHA-256.
 */
export const SAM: SamSpec = {
  folder: "sam-9f843327",
  parts: {
    encoder: {
      url: `${SAM_CARD}/resolve/${SAM_REVISION}/onnx/vision_encoder.onnx`,
      sha256:
        "9f8433273a6750b587779baa0cf5508111001bf7e7acfcf585d370139fd366d0",
      bytes: 23_276_014,
      file: "vision_encoder.onnx",
    },
    decoder: {
      url: `${SAM_CARD}/resolve/${SAM_REVISION}/onnx/prompt_encoder_mask_decoder.onnx`,
      sha256:
        "f4514391764fbd56e08e119060d874ecd7d52994bfb1968af159e12d4943b5bb",
      bytes: 16_557_892,
      file: "prompt_encoder_mask_decoder.onnx",
    },
  },
};

/** How large SlimSAM is, in MB, as the agent reads it. */
export const SAM_MEGABYTES = Math.round(
  (SAM.parts.encoder.bytes + SAM.parts.decoder.bytes) / 1e6,
);

/**
 * The model that the environment names: PROMPTLINE_SAM_MODEL_URL, the address of a
 * folder with the two files under their names, and PROMPTLINE_SAM_MODEL_SHA256, their
 * checksums with a comma between, as the end-to-end test does with a tiny model of its
 * own; SlimSAM otherwise.
 */
export function samSpec(env: NodeJS.ProcessEnv): SamSpec {
  return namedSpec(
    SAM,
    "sam",
    env.PROMPTLINE_SAM_MODEL_URL,
    env.PROMPTLINE_SAM_MODEL_SHA256,
    inFolder,
  );
}

/** The words of SlimSAM where it failed to download. */
export const SAM_WORDS: ModelWords = {
  offline: (why) =>
    `SAM, the model that cuts out the object at a point of a picture, didn't download from huggingface.co (${why}). Promptline downloads its 40 MB once, at the first object cut out: check the connection to the internet and try again.`,
  mismatch:
    "A file of SAM that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later.",
};

/**
 * The language data of Tesseract for German and English, the models of its text
 * recognition by Google under the Apache License 2.0, as Tesseract.js packs them for a
 * browser, in their integer build of the best models, on npm, where a version never
 * changes.
 */
export const TEXT_CARD = "https://www.npmjs.com/package/@tesseract.js-data/eng";

/** The files of the language data: one for each language that Promptline reads. */
export const TEXT_PARTS = TEXT_LANGUAGES;
export type TextPart = TextLanguage;

/** The language data: the folder of its files in the folder of models, and each file. */
export type TextSpec = LargeSpec<TextPart>;

/** Where jsDelivr serves the language data of a language, from a pinned version of its package on npm. */
const textUrl = (language: TextLanguage) =>
  `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${language}@1.0.0/4.0.0_best_int/${language}.traineddata.gz`;

/**
 * The language data of German and English, 4.3 MB packed, which Tesseract reads text
 * with in a few seconds on the processor: from a pinned version, each file checked by
 * its SHA-256.
 */
export const TEXT: TextSpec = {
  folder: "tesseract-45b4cb34",
  parts: {
    deu: {
      url: textUrl("deu"),
      sha256:
        "306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b",
      bytes: 1_333_102,
      file: "deu.traineddata.gz",
    },
    eng: {
      url: textUrl("eng"),
      sha256:
        "45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91",
      bytes: 2_952_873,
      file: "eng.traineddata.gz",
    },
  },
};

/** How large the language data are, in MB, as the agent reads it. */
export const TEXT_MEGABYTES = Math.round(
  (TEXT.parts.deu.bytes + TEXT.parts.eng.bytes) / 1e6,
);

/**
 * The language data that the environment names: PROMPTLINE_TEXT_MODEL_URL, the address
 * of a folder with the files under their names, and PROMPTLINE_TEXT_MODEL_SHA256, their
 * checksums in the order of TEXT_LANGUAGES with a comma between, as a test does; those
 * of Tesseract.js otherwise.
 */
export function textSpec(env: NodeJS.ProcessEnv): TextSpec {
  return namedSpec(
    TEXT,
    "tesseract",
    env.PROMPTLINE_TEXT_MODEL_URL,
    env.PROMPTLINE_TEXT_MODEL_SHA256,
    inFolder,
  );
}

/** The words of the language data where they failed to download. */
export const TEXT_WORDS: ModelWords = {
  offline: (why) =>
    `The language data of Tesseract, which reads the text of a picture here on the computer, didn't download from cdn.jsdelivr.net (${why}). Promptline downloads its ${TEXT_MEGABYTES} MB once, at the first text read: check the connection to the internet and try again.`,
  mismatch:
    "A file of the language data of Tesseract that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later.",
};

/** A file that is written as it comes, beside its place first. */
export interface FileSink {
  add(chunk: Uint8Array): void;
  /** Puts the file in its place. */
  end(): void;
  /** Throws away what came. */
  abort(): void;
}

/** The files of a model too large to hold whole, which the tests stand in for. */
export interface LargeFiles {
  /** The SHA-256 of a file, read as it streams; null where there is none. */
  sha256(file: string): Promise<string | null>;
  /** How many bytes a file holds; null where there is none. */
  size(file: string): number | null;
  begin(file: string): FileSink;
}

/** Those files on the disk. */
export const largeDisk: LargeFiles = {
  sha256: (file) =>
    new Promise((resolve) => {
      const hash = createHash("sha256");
      createReadStream(file)
        .on("data", (chunk) => hash.update(chunk))
        .on("end", () => resolve(hash.digest("hex")))
        .on("error", () => resolve(null));
    }),
  size: (file) => statSync(file, { throwIfNoEntry: false })?.size ?? null,
  begin: (file) => {
    mkdirSync(path.dirname(file), { recursive: true });
    const part = `${file}.part`;
    const handle = openSync(part, "w");
    return {
      add: (chunk) => {
        writeSync(handle, chunk);
      },
      end: () => {
        closeSync(handle);
        renameSync(part, file);
      },
      abort: () => {
        closeSync(handle);
        rmSync(part, { force: true });
      },
    };
  },
};

/** The paths of a model's files, each checked. */
export type LargeFilesOf<Part extends string> = Readonly<Record<Part, string>>;

/** The paths of TripoSR's files, each checked. */
export type TriposrFiles = LargeFilesOf<TriposrPart>;

/** The errors of a disk that takes no more of a file. */
const ON_DISK = new Set([
  "EACCES",
  "EDQUOT",
  "EIO",
  "ENOSPC",
  "EPERM",
  "EROFS",
]);

/** A model of large files in the folder of models, downloaded once they are first asked for. */
export class LargeModel<Part extends string> {
  readonly #folder: string;
  readonly #fetch: (url: string) => Promise<Fetched>;
  readonly #spec: () => LargeSpec<Part>;
  readonly #words: ModelWords;
  readonly #files: LargeFiles;
  /** The files that this run of the app checked already. */
  readonly #checked = new Set<string>();
  /** The download that runs, which a second ask waits for too. */
  #loading: Promise<LargeFilesOf<Part>> | null = null;
  readonly #listeners = new Set<(received: number, total: number) => void>();

  /**
   * @param folder the folder of models in the data of the app.
   * @param fetch downloads a file, as net.fetch does.
   * @param spec the model, asked each time, so that a test can name another.
   * @param words what a failed download says.
   */
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => LargeSpec<Part>,
    words: ModelWords,
    files: LargeFiles = largeDisk,
  ) {
    this.#folder = folder;
    this.#fetch = fetch;
    this.#spec = spec;
    this.#words = words;
    this.#files = files;
  }

  /**
   * Whether every file is there by its size, so that nothing is left to download, as far
   * as a glance tells: files() checks what each holds.
   */
  here(): boolean {
    const spec = this.#spec();
    return partsOf(spec).every((part) => {
      const { file, bytes } = spec.parts[part];
      const size = this.#files.size(path.join(this.#folder, spec.folder, file));
      // A model that a test names doesn't say how large it is.
      return size !== null && (bytes === 0 || size === bytes);
    });
  }

  /**
   * The paths of the files: those that are the ones as they are, the others
   * downloaded, while `progress` hears how many bytes came of how many in all. A
   * DepthModelError says why not.
   */
  async files(
    progress: (received: number, total: number) => void = () => {},
  ): Promise<LargeFilesOf<Part>> {
    this.#listeners.add(progress);
    try {
      this.#loading ??= this.#load(this.#spec()).finally(() => {
        this.#loading = null;
      });
      return await this.#loading;
    } finally {
      this.#listeners.delete(progress);
    }
  }

  /**
   * The file of a path under the folder of models, as app://bundle/models/ names it,
   * where it is a file of this model that this run checked; null for any other.
   */
  served(relative: string): string | null {
    const spec = this.#spec();
    for (const part of partsOf(spec)) {
      const file = path.join(this.#folder, spec.folder, spec.parts[part].file);
      if (
        relative === `${spec.folder}/${spec.parts[part].file}` &&
        this.#checked.has(file)
      ) {
        return file;
      }
    }
    return null;
  }

  /** The address under app://bundle/models/ of each file. */
  addresses(): LargeFilesOf<Part> {
    const spec = this.#spec();
    return Object.fromEntries(
      partsOf(spec).map((part) => [
        part,
        `app://bundle/models/${spec.folder}/${spec.parts[part].file}`,
      ]),
    ) as Record<Part, string>;
  }

  async #load(spec: LargeSpec<Part>): Promise<LargeFilesOf<Part>> {
    const paths = Object.fromEntries(
      partsOf(spec).map((part) => [
        part,
        path.join(this.#folder, spec.folder, spec.parts[part].file),
      ]),
    ) as Record<Part, string>;
    const missing: Part[] = [];
    for (const part of partsOf(spec)) {
      if (this.#checked.has(paths[part])) {
        continue;
      }
      if ((await this.#files.sha256(paths[part])) === spec.parts[part].sha256) {
        this.#checked.add(paths[part]);
      } else {
        missing.push(part);
      }
    }
    // How many bytes the files to download hold, as far as known, and how many came of those done.
    const sizes = missing.map((part) => spec.parts[part].bytes);
    let before = 0;
    for (const [index, part] of missing.entries()) {
      const size = sizes[index] as number;
      const total = () =>
        sizes.reduce((sum, each) => sum + each, 0) || before + size;
      const came = await this.#download(
        spec.parts[part],
        paths[part],
        (received, length) => {
          if (size === 0 && length > 0) {
            sizes[index] = length;
          }
          this.#tell(before + received, Math.max(total(), before + received));
        },
      );
      this.#checked.add(paths[part]);
      sizes[index] = came;
      before += came;
    }
    if (missing.length > 0) {
      this.#tell(before, before);
    }
    return paths;
  }

  /** Downloads a file into its place, as it comes; how many bytes it held. */
  async #download(
    spec: DepthModelSpec,
    file: string,
    tell: (received: number, total: number) => void,
  ): Promise<number> {
    const offline = (why: string) =>
      new DepthModelError("offline", this.#words.offline(why));
    let response: Fetched;
    try {
      response = await this.#fetch(spec.url);
    } catch (error) {
      throw offline((error as Error).message);
    }
    if (!(response.ok && response.body)) {
      throw offline(`HTTP ${response.status}`);
    }
    const total = Number(response.headers.get("content-length")) || spec.bytes;
    const hash = createHash("sha256");
    const sink = this.#files.begin(file);
    let received = 0;
    let told = -1;
    try {
      for await (const value of piecesOf(response.body)) {
        sink.add(value);
        hash.update(value);
        received += value.length;
        // Each thousandth that came, not each piece, which would flood the window.
        const share = total > 0 ? Math.floor((received / total) * 1000) : 0;
        if (share !== told) {
          told = share;
          tell(received, total);
        }
      }
    } catch (error) {
      sink.abort();
      // A full disk isn't a broken connection.
      throw ON_DISK.has(String((error as NodeJS.ErrnoException).code))
        ? new Error(
            `The model couldn't be written to the disk (${(error as Error).message}): make room for it and try again.`,
          )
        : offline((error as Error).message);
    }
    if (hash.digest("hex") !== spec.sha256) {
      sink.abort();
      throw new DepthModelError("mismatch", this.#words.mismatch);
    }
    sink.end();
    return received;
  }

  #tell(received: number, total: number): void {
    for (const listener of this.#listeners) {
      listener(received, total);
    }
  }
}

/** The parts of a model, in the order of its spec. */
function partsOf<Part extends string>(spec: LargeSpec<Part>): Part[] {
  return Object.keys(spec.parts) as Part[];
}

/** TripoSR in the folder of models, its files downloaded once they are first asked for. */
export class TriposrModel extends LargeModel<TriposrPart> {
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => TriposrSpec = () => TRIPOSR,
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, TRIPOSR_WORDS, files);
  }
}

/** The model of line drawings in the folder of models, its file downloaded once it is first asked for. */
export class LinesModel extends LargeModel<LinesPart> {
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => LinesSpec = () => LINES,
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, LINES_WORDS, files);
  }
}

/** SlimSAM in the folder of models, its files downloaded once they are first asked for. */
export class SamModel extends LargeModel<SamPart> {
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => SamSpec = () => SAM,
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, SAM_WORDS, files);
  }
}

/** The language data of Tesseract in the folder of models, downloaded once they are first asked for. */
export class TextModel extends LargeModel<TextPart> {
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => TextSpec = () => TEXT,
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, TEXT_WORDS, files);
  }
}

/** ISNet in the folder of models, its file downloaded once it is first asked for. */
export class IsnetModel extends LargeModel<IsnetPart> {
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => IsnetSpec = () => ISNET,
    files: LargeFiles = largeDisk,
  ) {
    super(folder, fetch, spec, ISNET_WORDS, files);
  }
}
