/**
 * Pictures made another size and encoded off the page: a worker of its own makes the
 * pixels of a picture at 500 pixels per inch by Lanczos and encodes them, a JPEG where
 * every pixel is opaque and a PNG where not, so that the window keeps answering for
 * the seconds that a large picture takes. The same worker decodes a large picture for
 * the canvas, whole and as a small copy, which took the page more than half a second
 * for one of 300 × 300 mm at 500 PPI. The worker gives its memory back a while after
 * the last picture.
 */

import type { Resize } from "../shared/document/ppi.ts";
import { lanczosResized, unsharp } from "../shared/document/sharp-upscale.ts";
import type { Pixels } from "../shared/png.ts";
import type { LargePixels } from "./canvas/picture-cache.ts";

/** A message to the worker: pixels to make another size, or to encode. */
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
      /** The longer side of its small copy, in pixels. */
      readonly small: number;
    };

/** A picture encoded: its bytes and their type. */
export interface Encoded {
  readonly bytes: Uint8Array;
  readonly type: "image/jpeg" | "image/png";
}

/** The worker's answer: the pixels, the picture encoded or decoded, or why there is none. */
export type ResizeReply =
  | { readonly id: number; readonly pixels: Pixels }
  | { readonly id: number; readonly encoded: Encoded }
  | { readonly id: number; readonly decoded: LargePixels }
  | { readonly id: number; readonly error: string };

/** How the worker encodes pixels, by the canvas of the worker. */
export type Encode = (pixels: Pixels) => Promise<Encoded>;

/**
 * How the worker decodes a picture, by the browser: its bytes of a type into its
 * pixels, whole and as a copy whose longer side is `side` pixels at most (smallSize).
 */
export type Decode = (
  bytes: Uint8Array,
  type: string,
  side: number,
) => Promise<LargePixels>;

/** The size of the small copy of a picture, its longer side at most `side` pixels. */
export function smallSize(
  width: number,
  height: number,
  side: number,
): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The type and the bytes of a picture as a data URL in base64. */
function bytesOfSrc(src: string): { type: string; bytes: Uint8Array } {
  const comma = src.indexOf(",");
  const type = /^data:([^;,]+)/.exec(src)?.[1];
  if (comma < 0 || !type) {
    throw new Error("The picture is no data URL");
  }
  return {
    type,
    bytes: Uint8Array.from(atob(src.slice(comma + 1)), (character) =>
      character.charCodeAt(0),
    ),
  };
}

/** The worker's answer to a message: Lanczos, a little sharper where asked, or the encoding. */
export async function answerResize(
  message: ResizeMessage,
  encode: Encode,
  decode?: Decode,
): Promise<ResizeReply> {
  try {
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
        decoded: await decode(bytes, type, message.small),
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
  /**
   * The pixels of a picture of a data URL, whole and as a copy whose longer side is
   * `side` pixels at most, or null where the worker failed.
   */
  decode(src: string, side: number): Promise<LargePixels | null>;
}

/**
 * The pictures of the page, made another size and encoded by a worker that it starts at
 * the first one and ends a while after the last; their pixels move to the worker, so
 * that the page no longer has them. Where the worker fails, the pictures that wait get
 * none, and the next starts a new one.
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
  const ready = (): ResizeWorker => {
    if (worker) {
      return worker;
    }
    const started = start();
    started.onmessage = ({ data }) => {
      const done = waiting.get(data.id);
      waiting.delete(data.id);
      done?.(data);
      if (waiting.size === 0 && timer === null) {
        timer = wait(() => {
          timer = null;
          end();
        }, idle);
      }
    };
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
    const running = ready();
    const id = next;
    next += 1;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      // The pixels move to the worker, not copied.
      running.postMessage(
        { ...message, id } as ResizeMessage,
        "pixels" in message ? [message.pixels.rgba.buffer as ArrayBuffer] : [],
      );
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
    async decode(src, side) {
      const reply = await ask({ type: "decode", src, small: side });
      return reply && "decoded" in reply ? reply.decoded : null;
    },
  };
}
