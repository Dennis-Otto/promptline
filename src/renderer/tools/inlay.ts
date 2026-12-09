/**
 * The cuts of an inlay, as CanvasKit offsets them: each shape rounded by the radius of
 * the beam where its corners are too sharp for its pocket and the inlay asks for it,
 * then half the kerf of the base inside for the pocket, and half the kerf of the insert
 * outside, less the fit, for the insert. The window and the chat make the same inlay
 * of them (inlay.ts).
 */
import {
  type Inlay,
  type InlayCut,
  type InlayMade,
  type InlayNames,
  type InlayRefusal,
  inlayCorners,
  inlayOperations,
  inlayRefusal,
  inlayShapes,
} from "../../shared/document/inlay.ts";
import type { Document, DrawObject, Id } from "../../shared/document/model.ts";
import type { Geometry } from "./boolean.ts";

/** An offset smaller than this, in mm, leaves an outline as it is. */
const LEAST_OFFSET = 1e-4;

/** The cuts of the shapes of an inlay, and the shapes of which nothing is left, as one too thin for its pocket. */
export function inlayCuts(
  document: Document,
  shapes: readonly Id[],
  inlay: Inlay,
  geometry: Geometry,
): { cuts: InlayCut[]; skipped: Id[] } {
  const radius = inlay.base.kerf / 2;
  const rounding = new Set(
    inlay.round && radius > 0
      ? inlayCorners(document, shapes, inlay).shapes
      : [],
  );
  const moved = (d: string | null, distance: number) =>
    d === null || Math.abs(distance) < LEAST_OFFSET
      ? d
      : geometry.offset(d, distance);
  const cuts: InlayCut[] = [];
  const skipped: Id[] = [];
  for (const id of shapes) {
    const outline = geometry.outline(document.objects[id] as DrawObject);
    // Rounded where it is too sharp: inside by the radius and out again, which leaves
    // the shape but rounds each tip by it.
    const shape = rounding.has(id)
      ? moved(moved(outline, -radius), radius)
      : outline;
    const pocket = moved(shape, -inlay.base.kerf / 2);
    const insert = moved(shape, inlay.insert.kerf / 2 - inlay.fit);
    if (pocket === null || insert === null) {
      skipped.push(id);
    } else {
      cuts.push({ id, pocket, insert });
    }
  }
  return { cuts, skipped };
}

/** What an inlay of objects makes, with the shapes of which nothing was left; or why it can't be made. */
export type InlayEdit =
  | (InlayMade & { readonly skipped: Id[] })
  | { readonly refused: InlayRefusal };

/** The step that makes an inlay of the shapes among objects, as the window and the chat ask it. */
export function inlayEdit(
  document: Document,
  ids: readonly Id[],
  inlay: Inlay,
  names: InlayNames,
  geometry: Geometry,
): InlayEdit {
  const shapes = inlayShapes(document, ids);
  const refused = inlayRefusal(document, shapes);
  if (refused) {
    return { refused };
  }
  const { cuts, skipped } = inlayCuts(document, shapes, inlay, geometry);
  return cuts.length === 0
    ? { refused: "thin" }
    : { ...inlayOperations(document, cuts, inlay, names), skipped };
}
