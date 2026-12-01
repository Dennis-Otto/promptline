/**
 * Geometry that the chat asks for and that only the window can do, as CanvasKit runs
 * in its page: shapes combined, and contours at a distance. The main process sends
 * the document with the request, and the page answers with the step to commit.
 */
import type { Document } from "./document/model.ts";
import type { Operation } from "./document/operations.ts";

export type GeometryRequest =
  | {
      readonly kind: "combine";
      readonly ids: readonly string[];
      readonly op: "union" | "subtract" | "intersect" | "exclude";
    }
  | {
      readonly kind: "contour";
      readonly ids: readonly string[];
      /** In mm: outside where positive, inside where negative. */
      readonly distance: number;
    };

/** A request on its way to the page, with the document and the number its answer comes back with. */
export interface AskedGeometry {
  readonly id: number;
  readonly request: GeometryRequest;
  readonly document: Document;
}

/** A picture of the artboard that the export asks for, at a density in dots per inch. */
export interface AskedPicture {
  readonly id: number;
  readonly document: Document;
  readonly dpi: number;
}

/** The step that the page computed, or null where nothing would change. */
export type GeometryAnswer = {
  readonly label: string;
  readonly operations: readonly Operation[];
} | null;
