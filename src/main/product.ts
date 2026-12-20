/**
 * The product pictures and animations of render_product, which the page of the window
 * draws with three.js, as it draws the pictures of render_3d (stills.ts): the main
 * process plans them (src/shared/solid/product.ts), the page draws each frame one after
 * another and says after each that it is still at work, and sends the pixels of each
 * frame of a GIF as it is drawn, which the thread of the long work makes into the GIF.
 * A picture or a video the page makes itself, as a JPEG, a PNG, a WebM or an MP4.
 */
import type * as Electron from "electron";
import { pictureSize } from "../shared/document/image.ts";
import {
  formatKind,
  PRODUCT_TYPES,
  type ProductFormat,
  type ProductRequest,
} from "../shared/solid/product.ts";
import { askPage, LATE, TOO_LONG, type Unavailable } from "./page.ts";
import type { Work } from "./work/jobs.ts";

/** A product picture or an animation as a file, a JPEG of its first frame for the agent to look at, and how many frames it has. */
export interface ProductFile {
  readonly bytes: Uint8Array;
  readonly type: string;
  readonly preview: Uint8Array;
  readonly frames: number;
}

/** Draws a product picture or an animation of the model; why not where the window can't. */
export type AskProduct = (
  request: Omit<ProductRequest, "ticket">,
) => Promise<ProductFile | Unavailable>;

/** How long the page has for the first frame, and for each after it, in milliseconds. */
export const PRODUCT_TIMEOUT = 60_000;

/** How long the page has for all the frames of one request at most, in milliseconds. */
export const PRODUCT_LONGEST = 600_000;

/** Whether bytes are a file of a format, by how it starts. */
export function isFormat(bytes: unknown, format: ProductFormat): boolean {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
    return false;
  }
  if (format === "jpeg" || format === "png") {
    return pictureSize(bytes)?.type === format;
  }
  const text = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (format === "gif") {
    return text(0, 6) === "GIF89a";
  }
  // A WebM starts with the header of EBML, an MP4 with its box of the kind of file.
  return format === "webm"
    ? bytes[0] === 0x1a &&
        bytes[1] === 0x45 &&
        bytes[2] === 0xdf &&
        bytes[3] === 0xa3
    : text(4, 8) === "ftyp";
}

/**
 * Asks the page of the window to draw a product picture or an animation: a GIF from
 * the pixels of its frames, made by `work` in the thread of the long work.
 */
export function pageProduct(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  work: Pick<Work, "run">,
  timeout: number = PRODUCT_TIMEOUT,
  longest: number = PRODUCT_LONGEST,
): AskProduct {
  let tickets = 0;
  /** The frames of each GIF that the page draws, by its ticket, as they come. */
  const frames = new Map<number, Uint8Array[]>();
  ipc.on(
    "model-product-frame",
    (
      event: Electron.IpcMainEvent,
      ticket: unknown,
      at: unknown,
      pixels: unknown,
    ) => {
      const kept = frames.get(ticket as number);
      if (
        kept &&
        event.sender === window()?.webContents &&
        typeof at === "number" &&
        pixels instanceof Uint8Array
      ) {
        kept[at] = pixels;
      }
    },
  );
  const ask = askPage<
    ProductRequest,
    { readonly bytes: Uint8Array | null; readonly preview: Uint8Array }
  >(
    ipc,
    window,
    "model-product",
    (answer) => {
      // The page says why where it drew nothing, such as without WebGL.
      if (typeof answer === "string") {
        return { unavailable: answer };
      }
      const raw = answer as { bytes?: unknown; preview?: unknown } | null;
      return raw &&
        isFormat(raw.preview, "jpeg") &&
        (raw.bytes === null || raw.bytes instanceof Uint8Array)
        ? { bytes: raw.bytes, preview: raw.preview as Uint8Array }
        : { unavailable: "the window drew no product picture" };
    },
    timeout,
    longest,
  );
  return async (request) => {
    tickets += 1;
    const ticket = tickets;
    const { format, width, height, plan } = request;
    frames.set(ticket, []);
    // A video is drawn and encoded frame after frame in one go, which a hidden window
    // would slow down.
    const steady = formatKind(format) === "video" ? window() : null;
    steady?.webContents.setBackgroundThrottling(false);
    try {
      const answer = await ask({ ...request, ticket });
      if ("unavailable" in answer) {
        return {
          unavailable:
            answer.unavailable === LATE
              ? `the window drew no frame within ${timeout / 1000} s: ask for fewer pixels`
              : answer.unavailable === TOO_LONG
                ? `the window was still drawing after ${longest / 1000} s: ask for fewer frames or fewer pixels`
                : answer.unavailable,
        };
      }
      let bytes = answer.bytes;
      if (format === "gif") {
        const drawn = frames.get(ticket) as Uint8Array[];
        const whole = drawn.filter(
          (pixels) => pixels.length === width * height * 4,
        );
        if (whole.length !== plan.frames.length) {
          return {
            unavailable: `the window sent ${whole.length} of the ${plan.frames.length} frames of the GIF`,
          };
        }
        frames.delete(ticket);
        bytes = await work.run("gif", {
          frames: whole.map((pixels) => ({ pixels, time: plan.delay })),
          width,
          height,
        });
      }
      return isFormat(bytes, format)
        ? {
            bytes: bytes as Uint8Array,
            type: PRODUCT_TYPES[format],
            preview: answer.preview,
            frames: plan.frames.length,
          }
        : { unavailable: `the window made no ${format.toUpperCase()}` };
    } finally {
      frames.delete(ticket);
      if (steady && !steady.isDestroyed()) {
        steady.webContents.setBackgroundThrottling(true);
      }
    }
  };
}
