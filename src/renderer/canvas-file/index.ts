/**
 * The worker of the window that writes its canvases as files (canvas-file.ts): one for
 * the 3D pictures, the product pictures, the sketches and the marks, started at the
 * first of them and ended a while after the last.
 */
import { canvasFiles } from "../canvas-file.ts";
import { type ResizeWorker, resizeRunner } from "../resize-runner.ts";

export const canvasFile = canvasFiles(
  resizeRunner(() => new Worker("resize-worker.js") as unknown as ResizeWorker)
    .write,
  (canvas) => createImageBitmap(canvas),
);
