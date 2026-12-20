/**
 * The worker that checks a design for the machine off the page, as checker.ts asks it
 * to: esbuild bundles it apart from the page, as dist/renderer/check.js.
 */
import { answerCheck, type CheckJob } from "../checker.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: CheckJob; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown): void;
};
scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too. One test
  // of both, so that CodeQL sees the data of a job come only from the page.
  if ([scope.origin, ""].includes(event.origin)) {
    scope.postMessage(answerCheck(event.data));
  }
};
