/**
 * The worker that combines shapes off the page, as combiner.ts asks it to, with
 * CanvasKit of its own: esbuild bundles it apart from the page, as
 * dist/renderer/combine.js, and it loads the WebAssembly of CanvasKit from beside it,
 * as the page does.
 */
import CanvasKitInit from "canvaskit";
import { kitGeometry } from "../canvas/geometry.ts";
import { answerCombine, type CombineJob } from "../combiner.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: CombineJob; readonly origin: string }) => void)
    | null;
  postMessage(message: unknown): void;
};

// CanvasKit loads once, while the first job waits; a job that comes before it is
// there waits for it too.
const geometry = CanvasKitInit({ locateFile: (file) => `./${file}` }).then(
  kitGeometry,
);

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  void answerCombine(event.data, geometry).then((reply) =>
    scope.postMessage(reply),
  );
};
