/**
 * Pictures made another size and encoded off the page: a worker of its own makes the
 * pixels of a picture at 500 pixels per inch by Lanczos and encodes them, a JPEG where
 * every pixel is opaque and a PNG where not, so that the window keeps answering for
 * the seconds that a large picture takes. Workers of the same kind decode the pictures
 * of the canvas at the size that it shows them, which took the page most of a second
 * for each picture of 500 PPI whole. They write the canvases of the page as files as
 * well (canvas-file.ts). The worker gives its memory back a while after the last
 * picture.
 */

import { base64Bytes } from "../shared/base64.ts";
import type { Resize } from "../shared/document/ppi.ts";
import { lanczosResized, unsharp } from "../shared/document/sharp-upscale.ts";
import type { Pixels } from "../shared/png.ts";

/** A message to the worker: pixels to make another size or to encode, a picture to decode, or one to write as a file. */
export type ResizeMessage =
  | {
      readonly type: "resize";
      readonly id: number;
      readonly pixels: Pixels;
      readonly width: number;
      readonly height: number;
      readonly sharpen: boolean;
    }
  | { readonly type: "encode"; readonly id: number; readonly pixels: Pixels }
  | {
      readonly type: "decode";
      readonly id: number;
      /** The picture as a data URL. */
      readonly src: string;
      /** The pixels that it comes at, which the browser makes smaller in high quality. */
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly type: "write";
      readonly id: number;
      /** The picture, which moves to the worker. */
      readonly bitmap: ImageBitmap;
      /** The type of the file, such as image/jpeg, and its quality from 0 to 1. */
      readonly file: string;
      readonly quality: number;
    };

/** A picture encoded: its bytes and their type. */
export interface Encoded {
  readonly bytes: Uint8Array;
  readonly type: "image/jpeg" | "image/png";
}

/** The worker's answer: the pixels, made another size or decoded, the picture encoded or written, or why there is none. */
export type ResizeReply =
  | { readonly id: number; readonly pixels: Pixels }
  | { readonly id: number; readonly encoded: Encoded }
  | { readonly id: number; readonly written: Uint8Array }
  | { readonly id: number; readonly error: string };

/** How the worker encodes pixels, by the canvas of the worker. */
export type Encode = (pixels: Pixels) => Promise<Encoded>;

/**
 * How the worker decodes a picture, by the browser: its bytes of a type into its
 * pixels at a size, made smaller in high quality where it has more.
 */
export type Decode = (
  bytes: Uint8Array,
  type: string,
  width: number,
  height: number,
) => Promise<Pixels>;

/** How the worker writes a picture as the bytes of a file of a type, by a canvas of the worker. */
export type Write = (
  bitmap: ImageBitmap,
  file: string,
  quality: number,
) => Promise<Uint8Array>;

/** The type and the bytes of a picture as a data URL in base64. */
function bytesOfSrc(src: string): { type: string; bytes: Uint8Array } {
  const comma = src.indexOf(",");
  const type = /^data:([^;,]+)/.exec(src)?.[1];
  if (comma < 0 || !type) {
    throw new Error("The picture is no data URL");
  }
  return { type, bytes: base64Bytes(src.slice(comma + 1)) };
}

/** The worker's answer to a message: Lanczos, a little sharper where asked, the encoding, the decoding or the file. */
export async function answerResize(
  message: ResizeMessage,
  encode: Encode,
  decode?: Decode,
  write?: Write,
): Promise<ResizeReply> {
  try {
    if (message.type === "write") {
      if (!write) {
        throw new Error("This worker writes no files");
      }
      return {
        id: message.id,
        written: await write(message.bitmap, message.file, message.quality),
      };
    }
    if (message.type === "encode") {
      return { id: message.id, encoded: await encode(message.pixels) };
    }
    if (message.type === "decode") {
      if (!decode) {
        throw new Error("This worker decodes no pictures");
      }
      const { type, bytes } = bytesOfSrc(message.src);
      return {
        id: message.id,
        pixels: await decode(bytes, type, message.width, message.height),
      };
    }
    const made = lanczosResized(message.pixels, message.width, message.height);
    return { id: message.id, pixels: message.sharpen ? unsharp(made) : made };
  } catch (error) {
    return {
      id: message.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the page needs of a worker: posting to it, and hearing its answers and its failure. */
export interface ResizeWorker {
  postMessage(message: ResizeMessage, transfer?: Transferable[]): void;
  onmessage: ((event: { readonly data: ResizeReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** How long the worker stays after the last picture, in ms. */
export const RESIZE_IDLE = 30_000;

/** What the page asks of the worker. */
export interface Resizer {
  readonly resize: Resize;
  /** The pixels encoded, or null where the worker failed. */
  encode(pixels: Pixels): Promise<Encoded | null>;
  /** The pixels of a picture of a data URL at a size, or null where the worker failed. */
  decode(src: string, width: number, height: number): Promise<Pixels | null>;
  /** A picture as the bytes of a file of a type, or null where the worker failed. */
  write(
    bitmap: ImageBitmap,
    file: string,
    quality: number,
  ): Promise<Uint8Array | null>;
}

/**
 * The pictures of the page, made another size and encoded by a worker that it starts at
 * the first one and ends a while after the last; their pixels move to the worker, so
 * that the page no longer has them. Where the worker fails, the pictures that wait get
 * none, and the next starts a new one; one that never starts, or a picture that can't
 * move to it, gives none either.
 */
export function resizeRunner(
  start: () => ResizeWorker,
  idle = RESIZE_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): Resizer {
  let worker: ResizeWorker | null = null;
  let next = 1;
  let timer: unknown = null;
  const waiting = new Map<number, (reply: ResizeReply | null) => void>();
  const end = () => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    worker?.terminate();
    worker = null;
    for (const [id, done] of waiting) {
      waiting.delete(id);
      done(null);
    }
  };
  /** Gives a picture its answer; the worker ends a while after the last. */
  const answer = (id: number, reply: ResizeReply | null) => {
    const done = waiting.get(id);
    waiting.delete(id);
    done?.(reply);
    if (waiting.size === 0 && timer === null) {
      timer = wait(() => {
        timer = null;
        end();
      }, idle);
    }
  };
  const ready = (): ResizeWorker => {
    if (worker) {
      return worker;
    }
    const started = start();
    started.onmessage = ({ data }) => answer(data.id, data);
    started.onerror = () => end();
    worker = started;
    return started;
  };
  const ask = (
    message: ResizeMessage extends infer Each
      ? Each extends ResizeMessage
        ? Omit<Each, "id">
        : never
      : never,
  ): Promise<ResizeReply | null> => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    let running: ResizeWorker;
    try {
      running = ready();
    } catch {
      return Promise.resolve(null);
    }
    const id = next;
    next += 1;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      try {
        // The pixels and the picture move to the worker, not copied.
        running.postMessage(
          { ...message, id } as ResizeMessage,
          "pixels" in message
            ? [message.pixels.rgba.buffer as ArrayBuffer]
            : "bitmap" in message
              ? [message.bitmap]
              : [],
        );
      } catch {
        // Pixels that moved elsewhere already: the worker goes on with the others.
        answer(id, null);
      }
    });
  };
  return {
    async resize(pixels, width, height, sharpen) {
      const reply = await ask({
        type: "resize",
        pixels,
        width,
        height,
        sharpen,
      });
      if (reply && "pixels" in reply) {
        return reply.pixels;
      }
      throw new Error("The worker that makes pictures another size failed");
    },
    async encode(pixels) {
      const reply = await ask({ type: "encode", pixels });
      return reply && "encoded" in reply ? reply.encoded : null;
    },
    async decode(src, width, height) {
      const reply = await ask({ type: "decode", src, width, height });
      return reply && "pixels" in reply ? reply.pixels : null;
    },
    async write(bitmap, file, quality) {
      const reply = await ask({ type: "write", bitmap, file, quality });
      return reply && "written" in reply ? reply.written : null;
    },
  };
}
