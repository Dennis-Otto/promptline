/**
 * The worker that makes the meshes of the parts of the 3D view off the page, as
 * mesher.ts asks it to: esbuild bundles it apart from the page, as dist/renderer/mesher.js
 * for the window and dist/renderer/phone/mesher.js for the phone. It hands the arrays of
 * each mesh back without copying them.
 */
import {
  type MeshAnswer,
  type MeshMessage,
  MeshQueue,
  meshBuffers,
} from "../model3d/mesher.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: { readonly data: MeshMessage; readonly origin: string }) => void)
    | null;
  postMessage(message: MeshAnswer, transfer: ArrayBuffer[]): void;
};
const queue = new MeshQueue(
  (answer) => scope.postMessage(answer, meshBuffers(answer.meshes)),
  (run) => setTimeout(run, 0),
);
scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  queue.take(event.data);
};
