/**
 * The worker that makes pictures another size by Lanczos and encodes them off the page,
 * as resize-runner.ts asks it to: the canvas of the worker encodes a JPEG where every
 * pixel is opaque, a PNG where not. It writes the canvases of the page as files, too.
 * esbuild bundles it apart from the page, as dist/renderer/resize-worker.js.
 */
import { decodePicture, encodePixels, writePicture } from "../codec/index.ts";
import { answerResize, type ResizeMessage } from "../resize-runner.ts";

const scope = globalThis as unknown as {
  readonly origin: string;
  onmessage:
    | ((event: {
        readonly data: ResizeMessage;
        readonly origin: string;
      }) => void)
    | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.onmessage = (event) => {
  // Only the page that started the worker reaches it: through the worker's own port,
  // without an origin, or from the page's origin, which is the worker's too.
  if (event.origin !== "" && event.origin !== scope.origin) {
    return;
  }
  void answerResize(event.data, encodePixels, decodePicture, writePicture).then(
    (reply) =>
      // The pixels and the bytes move to the page, not copied.
      scope.postMessage(
        reply,
        "pixels" in reply
          ? [reply.pixels.rgba.buffer as ArrayBuffer]
          : "encoded" in reply
            ? [reply.encoded.bytes.buffer as ArrayBuffer]
            : "written" in reply
              ? [reply.written.buffer as ArrayBuffer]
              : [],
      ),
  );
};
