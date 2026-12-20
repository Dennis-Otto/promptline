/**
 * TripoSR, which makes a closed model of 3D of a picture, free under the MIT License,
 * the image encoder within it, DINO, under the Apache License 2.0: Promptline downloads
 * its three files once, when the user makes the first model of a picture here on the
 * computer, never before, 485 MB into a folder of its own in the folder of models, and
 * keeps each only where its SHA-256 is the one written here. A file is written as it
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
  writeSync,
} from "node:fs";
import path from "node:path";
import {
  DepthModelError,
  type DepthModelSpec,
  type Fetched,
  type ModelWords,
} from "./depth-model.ts";

/** The page of the export of TripoSR to ONNX, which names its licence, MIT, and the model it comes from. */
export const TRIPOSR_CARD = "https://huggingface.co/cgb/triposr-onnx-webgpu";

/** The revision of that repository that Promptline takes. */
const REVISION = "6f63d20348a169e9a2f04bdd8c520816dd3200e0";

/** The files of TripoSR: the graph that sees a picture, the weights of that graph, and the decoder of the density. */
export const TRIPOSR_PARTS = ["graph", "data", "decoder"] as const;
export type TriposrPart = (typeof TRIPOSR_PARTS)[number];

/** TripoSR: the folder of its files in the folder of models, and each file. */
export interface TriposrSpec {
  readonly folder: string;
  readonly parts: Readonly<Record<TriposrPart, DepthModelSpec>>;
}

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
  const url = env.PROMPTLINE_IMAGE3D_MODEL_URL?.replace(/\/+$/, "");
  const sums = (env.PROMPTLINE_IMAGE3D_MODEL_SHA256 ?? "")
    .toLowerCase()
    .split(",");
  if (
    !url ||
    sums.length !== TRIPOSR_PARTS.length ||
    !sums.every((sum) => /^[0-9a-f]{64}$/.test(sum))
  ) {
    return TRIPOSR;
  }
  const parts = Object.fromEntries(
    TRIPOSR_PARTS.map((part, index) => {
      const file = TRIPOSR.parts[part].file;
      return [
        part,
        { url: `${url}/${file}`, sha256: sums[index], bytes: 0, file },
      ];
    }),
  ) as Record<TriposrPart, DepthModelSpec>;
  return { folder: `triposr-${(sums[0] as string).slice(0, 12)}`, parts };
}

/** The words of TripoSR where it failed to download. */
export const TRIPOSR_WORDS: ModelWords = {
  offline: (why) =>
    `TripoSR, the model that makes models of 3D of pictures, didn't download from huggingface.co (${why}). Promptline downloads its 485 MB once, at the first model of a picture: check the connection to the internet and try again, or make the model with method online.`,
  mismatch:
    "A file of TripoSR that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later, or make the model with method online.",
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

/** The paths of TripoSR's files, each checked. */
export type TriposrFiles = Readonly<Record<TriposrPart, string>>;

/** TripoSR in the folder of models, its files downloaded once they are first asked for. */
export class TriposrModel {
  readonly #folder: string;
  readonly #fetch: (url: string) => Promise<Fetched>;
  readonly #spec: () => TriposrSpec;
  readonly #files: LargeFiles;
  /** The files that this run of the app checked already. */
  readonly #checked = new Set<string>();
  /** The download that runs, which a second ask waits for too. */
  #loading: Promise<TriposrFiles> | null = null;
  readonly #listeners = new Set<(received: number, total: number) => void>();

  /**
   * @param folder the folder of models in the data of the app.
   * @param fetch downloads a file, as net.fetch does.
   * @param spec the model, asked each time, so that a test can name another.
   */
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => TriposrSpec = () => TRIPOSR,
    files: LargeFiles = largeDisk,
  ) {
    this.#folder = folder;
    this.#fetch = fetch;
    this.#spec = spec;
    this.#files = files;
  }

  /**
   * The paths of the files: those that are the ones as they are, the others
   * downloaded, while `progress` hears how many bytes came of how many in all. A
   * DepthModelError says why not.
   */
  async files(
    progress: (received: number, total: number) => void = () => {},
  ): Promise<TriposrFiles> {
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
   * where it is a file of TripoSR that this run checked; null for any other.
   */
  served(relative: string): string | null {
    const spec = this.#spec();
    for (const part of TRIPOSR_PARTS) {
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
  addresses(): Readonly<Record<TriposrPart, string>> {
    const spec = this.#spec();
    return Object.fromEntries(
      TRIPOSR_PARTS.map((part) => [
        part,
        `app://bundle/models/${spec.folder}/${spec.parts[part].file}`,
      ]),
    ) as Record<TriposrPart, string>;
  }

  async #load(spec: TriposrSpec): Promise<TriposrFiles> {
    const paths = Object.fromEntries(
      TRIPOSR_PARTS.map((part) => [
        part,
        path.join(this.#folder, spec.folder, spec.parts[part].file),
      ]),
    ) as Record<TriposrPart, string>;
    const missing: TriposrPart[] = [];
    for (const part of TRIPOSR_PARTS) {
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
      new DepthModelError("offline", TRIPOSR_WORDS.offline(why));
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
    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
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
      throw offline((error as Error).message);
    }
    if (hash.digest("hex") !== spec.sha256) {
      sink.abort();
      throw new DepthModelError("mismatch", TRIPOSR_WORDS.mismatch);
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
