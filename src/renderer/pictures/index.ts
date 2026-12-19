/**
 * The worker of the work on pictures, as picture-work.ts asks it to: CanvasKit of its
 * own draws, reads and encodes the pictures as the page did, the browser decodes and
 * encodes them as the worker that makes pictures another size does, and workers of
 * tiles of its own run Real-ESRGAN, several tiles at once (tile-pool.ts). esbuild
 * bundles it apart from the page, as dist/renderer/picture-worker.js; it loads the
 * WebAssembly of CanvasKit from beside it, as the page does.
 */
import CanvasKitInit from "canvaskit";
import { dataUrlBytes } from "../../shared/base64.ts";
import {
  lanczosResized,
  unsharp,
} from "../../shared/document/sharp-upscale.ts";
import type { Kit } from "../canvas/kit.ts";
import { decodePicture, encodePixels } from "../codec/index.ts";
import {
  answerPicture,
  type PictureMessage,
  type PictureReply,
  picturesMoved,
} from "../picture-work.ts";
import { type TileWorker, tileLanes, tilePool } from "../tile-pool.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  readonly location: { readonly href: string };
  onmessage:
    | ((event: {
        readonly data: PictureMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
  readonly navigator: { readonly hardwareConcurrency?: number };
};

// CanvasKit loads once, while the first piece of work waits.
const kit = CanvasKitInit({
  locateFile: (file) => `./${file}`,
}) as Promise<Kit>;

// The model on a few tiles at once, each in a worker of its own beside this one.
const tiles = tilePool(
  () => new Worker("tile-worker.js") as unknown as TileWorker,
  tileLanes(scope.navigator.hardwareConcurrency ?? 2),
);

/** The type of a data URL, and its pixels decoded by the browser; null where it can't. */
async function decode(src: string, width: number, height: number) {
  const type = /^data:([^;,]+)/.exec(src)?.[1];
  try {
    return type
      ? await decodePicture(dataUrlBytes(src), type, width, height)
      : null;
  } catch {
    return null;
  }
}

const post = (reply: PictureReply) =>
  scope.postMessage(reply, picturesMoved(reply));

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  const message = event.data;
  if (message.type === "model") {
    tiles.model(message.bytes);
    return;
  }
  void kit
    .then(
      (loaded) =>
        answerPicture(
          message,
          {
            kit: loaded,
            decode,
            resize: (pixels, width, height, sharpen) => {
              const made = lanczosResized(pixels, width, height);
              return Promise.resolve(sharpen ? unsharp(made) : made);
            },
            encode: (pixels) => encodePixels(pixels).catch(() => null),
            run: tiles.run,
            lanes: tiles.lanes,
          },
          post,
        ),
      (error: unknown) => ({
        id: message.id,
        error: `CanvasKit didn't load: ${String(error)}`,
      }),
    )
    .then(post);
};
