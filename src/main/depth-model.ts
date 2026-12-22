/**
 * The model of depth maps, Depth Anything V2 Small, free under the Apache License 2.0:
 * Promptline downloads it once, when the user makes the first depth map, never before,
 * into the folder of models in the data of the app, and keeps it only where its
 * SHA-256 is the one written here. It tells how far the download came, so that the
 * window shows it, and says plainly why it failed: no connection, or a file that
 * isn't the model.
 */
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

/** A model to download: from where, its checksum, its size in bytes where known, and its file. */
export interface DepthModelSpec {
  readonly url: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly file: string;
}

/** The page of the model, which names its licence, Apache-2.0. */
export const DEPTH_MODEL_CARD =
  "https://huggingface.co/onnx-community/depth-anything-v2-small";

/**
 * Depth Anything V2 Small as ONNX, quantized to 8 bits, 27 MB: the size that a download
 * and the WebAssembly of the window handle well, at nearly the quality of the full
 * model of 99 MB. Pinned to a revision of its repository, and checked by its SHA-256.
 */
export const DEPTH_MODEL: DepthModelSpec = {
  url: `${DEPTH_MODEL_CARD}/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx`,
  sha256: "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
  bytes: 27_258_801,
  file: "depth-anything-v2-small-q8.onnx",
};

/**
 * The model that the environment names in PROMPTLINE_DEPTH_MODEL_URL and
 * PROMPTLINE_DEPTH_MODEL_SHA256, as the end-to-end test does with a tiny one of its
 * own, so that no test downloads the real one; Depth Anything otherwise.
 */
export function depthModelSpec(env: NodeJS.ProcessEnv): DepthModelSpec {
  const url = env.PROMPTLINE_DEPTH_MODEL_URL;
  const sha256 = env.PROMPTLINE_DEPTH_MODEL_SHA256?.toLowerCase();
  return url && sha256 && /^[0-9a-f]{64}$/.test(sha256)
    ? { url, sha256, bytes: 0, file: `depth-model-${sha256.slice(0, 12)}.onnx` }
    : DEPTH_MODEL;
}

/** Why the model isn't there: no connection to download it, or a file that isn't the model. */
export class DepthModelError extends Error {
  override name = "DepthModelError";
  readonly reason: "offline" | "mismatch";
  constructor(reason: "offline" | "mismatch", message: string) {
    super(message);
    this.reason = reason;
  }
}

/** The answer to a download, as fetch gives it. */
export interface Fetched {
  readonly ok: boolean;
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array> | null;
}

/** How long a download may bring nothing before it counts as broken off, in ms. */
export const STALL = 60_000;

/**
 * The pieces of a download as they come. One that brings nothing for `stall` ms breaks
 * off: it never ended by itself, and each later ask for the model waited for it.
 */
export async function* piecesOf(
  body: ReadableStream<Uint8Array>,
  stall: number = STALL,
): AsyncGenerator<Uint8Array> {
  const reader = body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    for (;;) {
      const { done, value } = await Promise.race([
        reader.read(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error(`nothing came for ${stall / 1000} s`)),
            stall,
          );
        }),
      ]);
      clearTimeout(timer);
      if (done) {
        return;
      }
      yield value;
    }
  } finally {
    clearTimeout(timer);
    // What is still on its way is for nobody; the end of a whole one changes nothing.
    reader.cancel().catch(() => undefined);
  }
}

/** The files of the folder of models, which the tests stand in for. */
export interface ModelFiles {
  /** The bytes of a file; null where there is none. */
  read(file: string): Uint8Array | null;
  /** Writes a file whole: beside it first, then in its place. */
  write(file: string, bytes: Uint8Array): void;
  remove(file: string): void;
}

/** The files of the folder of models on the disk. */
export const diskFiles: ModelFiles = {
  read: (file) => {
    try {
      return readFileSync(file);
    } catch {
      return null;
    }
  },
  write: (file, bytes) => {
    mkdirSync(path.dirname(file), { recursive: true });
    const part = `${file}.part`;
    try {
      writeFileSync(part, bytes);
      renameSync(part, file);
    } finally {
      // Gone already, unless the disk was full or the file is held.
      rmSync(part, { force: true });
    }
  },
  remove: (file) => rmSync(file, { force: true }),
};

/** The SHA-256 of bytes, in hexadecimal. */
function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** What a model says where it failed to download: why it is offline, and that it isn't the one. */
export interface ModelWords {
  readonly offline: (why: string) => string;
  readonly mismatch: string;
}

/** The words of the model of depth maps. */
export const DEPTH_WORDS: ModelWords = {
  offline: (why) =>
    `The model of depth maps, Depth Anything V2 Small, didn't download from huggingface.co (${why}). Promptline downloads it once, at the first depth map: check the connection to the internet and try again, or make the depth map with the picture model.`,
  mismatch:
    "The model of depth maps that downloaded isn't the one Promptline expects: its SHA-256 differs, so it wasn't kept. Try again later, or make the depth map with the picture model.",
};

/** A model in the folder of models, such as that of depth maps, downloaded once it is first asked for. */
export class DepthModel {
  readonly #folder: string;
  readonly #fetch: (url: string) => Promise<Fetched>;
  readonly #spec: () => DepthModelSpec;
  readonly #files: ModelFiles;
  readonly #words: ModelWords;
  /** The file whose checksum this run of the app checked already. */
  #checked: string | null = null;
  /** The download that runs, which a second ask waits for too. */
  #loading: Promise<Uint8Array> | null = null;
  readonly #listeners = new Set<(received: number, total: number) => void>();

  /**
   * @param folder the folder of models in the data of the app.
   * @param fetch downloads a file, as net.fetch does.
   * @param spec the model, asked each time, so that a test can name another.
   */
  constructor(
    folder: string,
    fetch: (url: string) => Promise<Fetched>,
    spec: () => DepthModelSpec = () => DEPTH_MODEL,
    files: ModelFiles = diskFiles,
    words: ModelWords = DEPTH_WORDS,
  ) {
    this.#folder = folder;
    this.#fetch = fetch;
    this.#spec = spec;
    this.#files = files;
    this.#words = words;
  }

  /**
   * The bytes of the model: from its file where it is the one, else downloaded, while
   * `progress` hears how many bytes came of how many. A DepthModelError says why not.
   */
  async bytes(
    progress: (received: number, total: number) => void = () => {},
  ): Promise<Uint8Array> {
    const spec = this.#spec();
    const file = path.join(this.#folder, spec.file);
    const kept = this.#files.read(file);
    if (kept && (this.#checked === file || sha256Of(kept) === spec.sha256)) {
      this.#checked = file;
      return kept;
    }
    if (kept) {
      // A file that broke or isn't the model goes, and the model comes again.
      this.#files.remove(file);
    }
    this.#listeners.add(progress);
    try {
      this.#loading ??= this.#download(spec, file).finally(() => {
        this.#loading = null;
      });
      return await this.#loading;
    } finally {
      this.#listeners.delete(progress);
    }
  }

  async #download(spec: DepthModelSpec, file: string): Promise<Uint8Array> {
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
    const total =
      Number(response.headers.get("content-length")) || spec.bytes || 0;
    const hash = createHash("sha256");
    const chunks: Uint8Array[] = [];
    let received = 0;
    let told = -1;
    try {
      for await (const value of piecesOf(response.body)) {
        chunks.push(value);
        hash.update(value);
        received += value.length;
        // Each hundredth that came, not each piece, which would flood the window.
        const share = total > 0 ? Math.floor((received / total) * 100) : 0;
        if (share !== told) {
          told = share;
          this.#tell(received, total);
        }
      }
    } catch (error) {
      throw offline((error as Error).message);
    }
    this.#tell(received, Math.max(total, received));
    if (hash.digest("hex") !== spec.sha256) {
      throw new DepthModelError("mismatch", this.#words.mismatch);
    }
    const bytes = new Uint8Array(received);
    let at = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, at);
      at += chunk.length;
    }
    this.#files.write(file, bytes);
    this.#checked = file;
    return bytes;
  }

  #tell(received: number, total: number): void {
    for (const listener of this.#listeners) {
      listener(received, total);
    }
  }
}
