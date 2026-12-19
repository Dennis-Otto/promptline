/**
 * A thread that draws the pictures of an export as the worker of the window does,
 * src/renderer/raster/index.ts, with CanvasKit of its own, loaded into Node: the tests
 * of rasterer.ts compare what it draws with what the page draws, byte for byte.
 */
import { createRequire } from "node:module";
import { parentPort } from "node:worker_threads";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import {
  answerRaster,
  type RasterJob,
  rasterTransfer,
} from "../src/renderer/rasterer.ts";

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<Kit>;
const kit = init({
  locateFile: (file) => require.resolve(`canvaskit-wasm/bin/${file}`),
});

parentPort?.on("message", (job: RasterJob) => {
  void answerRaster(job, kit).then((reply) =>
    parentPort?.postMessage(reply, rasterTransfer(reply)),
  );
});
