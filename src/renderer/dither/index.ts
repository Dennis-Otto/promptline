/**
 * The worker that engraves the dots of a picture off the page, as canvas/ditherer.ts
 * asks it to: esbuild bundles it apart from the page, as dist/renderer/dither.js.
 */
import { answer, type Job } from "../canvas/ditherer.ts";

const scope = globalThis as unknown as {
  onmessage: ((event: { readonly data: Job }) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};
scope.onmessage = ({ data }) => {
  const reply = answer(data);
  // The pixels move to the page, not copied.
  scope.postMessage(reply, [reply.pixels.buffer as ArrayBuffer]);
};
