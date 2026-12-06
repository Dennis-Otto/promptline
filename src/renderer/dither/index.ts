/**
 * The worker that engraves the dots of a picture off the page, as canvas/ditherer.ts
 * asks it to: esbuild bundles it apart from the page, as dist/renderer/dither.js.
 */
import { answer, type Job } from "../canvas/ditherer.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: Job; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};
scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  const reply = answer(event.data);
  // The pixels move to the page, not copied.
  scope.postMessage(reply, [reply.pixels.buffer as ArrayBuffer]);
};
