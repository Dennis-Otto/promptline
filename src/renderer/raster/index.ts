/**
 * The worker that draws the picture of the artboard for an export off the page, as
 * rasterer.ts asks it to, with CanvasKit of its own, the build that the page has:
 * esbuild bundles it apart from the page, as dist/renderer/raster.js, and it loads the
 * WebAssembly of CanvasKit from beside it, as the page does.
 */
import CanvasKitInit from "canvaskit";
import type { Kit } from "../canvas/kit.ts";
import { answerRaster, type RasterJob, rasterTransfer } from "../rasterer.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: RasterJob; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
};

// CanvasKit loads once, while the first picture waits for it.
const kit: Promise<Kit> = CanvasKitInit({ locateFile: (file) => `./${file}` });

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  void answerRaster(event.data, kit).then((reply) =>
    scope.postMessage(reply, rasterTransfer(reply)),
  );
};
