// The entry of the page, which only the renderer runs: the E2E test covers it. It loads
// CanvasKit from canvaskit.wasm beside it, draws the document of the app onto a WebGL
// surface of the canvas, and draws it again at the new size when the window changes.
import CanvasKitInit from "canvaskit";
import type { Document } from "../shared/document/model.ts";
import { drawDocument } from "./canvas/draw.ts";
import { surfaces } from "./canvas/surface.ts";
import { fit } from "./canvas/view.ts";
import { showFailure } from "./failure.ts";
import { type AppApi, mount } from "./page.ts";

declare global {
  interface Window {
    app: AppApi;
  }
}

// A failure as the page starts shows in the window, and marks it for the E2E test.
addEventListener("error", (event) =>
  showFailure(document, event.error ?? event.message),
);
addEventListener("unhandledrejection", (event) =>
  showFailure(document, event.reason),
);

const kit = await CanvasKitInit({ locateFile: (file) => `./${file}` });
const drawing = surfaces(kit);
const canvas = document.querySelector<HTMLCanvasElement>("#canvas");
let current: Document | undefined;

function paint(shown: Document) {
  current = shown;
  if (!canvas) {
    throw new Error("The page lacks the canvas #canvas.");
  }
  const ratio = window.devicePixelRatio;
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  // WebGL where the system has it, else in software, as surface.ts decides.
  const surface = drawing.make(canvas);
  canvas.dataset.renderer = drawing.renderer;
  const drawn = drawDocument(
    kit,
    surface.getCanvas(),
    shown,
    fit(shown.artboard, canvas.width, canvas.height),
  );
  surface.flush();
  surface.delete();
  return drawn;
}

await mount(document, window.app, paint);
new ResizeObserver(() => {
  if (current) {
    paint(current);
  }
}).observe(canvas as HTMLCanvasElement);
