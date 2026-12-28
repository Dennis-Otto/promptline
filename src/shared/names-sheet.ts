/**
 * A sheet that shows the names drawn into a design side by side, filled black on white,
 * for the agent of the chat to read their letters: a drawing of its own, which the window
 * draws as a picture and nothing keeps.
 */
import { outlineBox } from "./document/lettering-edit.ts";
import { createDocument, type Document, type Path } from "./document/model.ts";
import type { Bounds } from "./document/region.ts";

/** How many names a sheet shows at most, so that their letters stay large enough to read. */
export const NAMES_ON_SHEET = 12;

/** The width of a name on the sheet and the space around it, in mm, and the pixels of the longer side of a sheet. */
const CELL = 100;
const SPACE = 8;
const PIXELS = 1500;

/** The names in rows from the top left, each as large as fits into its place, and how sharp the sheet is drawn. */
export function namesSheet(
  names: readonly { readonly name: string; readonly d: string }[],
): { readonly document: Document; readonly dpi: number } {
  const boxes = names.map(({ d }) => outlineBox(d) as Bounds);
  // All of one design, whose places are as high as the highest of them asks.
  const high = CELL * Math.max(...boxes.map((box) => box.height / box.width));
  const height = Math.min(high, CELL * 2);
  const columns = Math.ceil(Math.sqrt((names.length * height) / CELL));
  const across = Math.min(names.length, columns);
  const rows = Math.ceil(names.length / across);
  const artboard = {
    width: across * (CELL + SPACE) + SPACE,
    height: rows * (height + SPACE) + SPACE,
  };
  const sheet = createDocument(artboard);
  const objects = names.map(({ name, d }, at): Path => {
    const box = boxes[at] as Bounds;
    const scale = Math.min(CELL / box.width, height / box.height);
    return {
      id: `name-${at + 1}`,
      kind: "path",
      name,
      transform: [
        scale,
        0,
        0,
        scale,
        SPACE + (at % across) * (CELL + SPACE) - box.x * scale,
        SPACE + Math.floor(at / across) * (height + SPACE) - box.y * scale,
      ],
      style: { fill: "#000000", stroke: null, strokeWidth: 0 },
      process: null,
      d,
    };
  });
  return {
    document: {
      ...sheet,
      layers: sheet.layers.map((layer) => ({
        ...layer,
        objects: objects.map((object) => object.id),
      })),
      objects: Object.fromEntries(objects.map((object) => [object.id, object])),
    },
    dpi: (PIXELS * 25.4) / Math.max(artboard.width, artboard.height),
  };
}
