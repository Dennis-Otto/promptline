/**
 * The page of the window: the canvas, which draws the document of the app, and the
 * panel of the chat beside it.
 */
import type { Document } from "../shared/document/model.ts";

/** The calls that the preload script gives the page as window.app. */
export interface AppApi {
  document(): Promise<Document>;
}

/** What draws a document onto the canvas, as index.ts sets it up with CanvasKit. */
export type Painter = (document: Document) => {
  objects: number;
  skipped: number;
};

/**
 * Draws the document of the app, and marks the canvas with what it drew, which the
 * end-to-end test reads.
 */
export async function mount(
  root: Pick<Document_, "querySelector">,
  api: AppApi,
  painter: Painter,
): Promise<void> {
  const canvas = root.querySelector<HTMLCanvasElement>("#canvas");
  if (!canvas) {
    throw new Error("The page lacks the canvas #canvas.");
  }
  const drawn = painter(await api.document());
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
}

/** The DOM's Document, which the name of the document of Promptline hides here. */
type Document_ = globalThis.Document;
