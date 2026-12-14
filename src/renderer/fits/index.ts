/**
 * The worker that counts how many more of a part fit off the page, as fitter.ts asks
 * it to: esbuild bundles it apart from the page, as dist/renderer/fits.js.
 */
import { answerFit, type FitJob } from "../fitter.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: FitJob; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown): void;
};
scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  answerFit(event.data, (answer) => scope.postMessage(answer));
};
