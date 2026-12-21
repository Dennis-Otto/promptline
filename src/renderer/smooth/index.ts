/**
 * The worker that makes paths smooth off the page, as smoother.ts asks it to: esbuild
 * bundles it apart from the page, as dist/renderer/smooth.js.
 */
import { answerSmooth, type SmoothJob } from "../smoother.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: SmoothJob; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown): void;
};
scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  scope.postMessage(answerSmooth(event.data));
};
