/**
 * Small parts that fall through the bed: a part cut free that fits into a cell of the
 * honeycomb, or between two slats, lies below the bed afterwards, or stands up in it, where
 * the head runs into it. How wide a cell is the user measures on their own bed: no number
 * here knows it. Only a part whose longest way across is less than the cell falls, since a
 * strip lies across the walls; what is cut out of a part, such as the disc of a hole, is
 * waste, which may fall. Two tabs hold a part in its sheet until it is broken out. Plain
 * functions, so that the check, its fix and the tests take the same.
 */
import { type SolidPart, solidParts } from "../solid/parts.ts";
import { polylines } from "./dxf.ts";
import type { Document, DrawObject, Id } from "./model.ts";
import { layerHolding, plateArtboard } from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { hullOf } from "./region.ts";
import type { Tabs } from "./tabs.ts";

/** The tabs that hold a small part: two, across from each other, each as wide as the inspector starts them. */
export const HOLDING_TABS: Tabs = { count: 2, width: 1 };

/** The machines that cut on no honeycomb: the C1 on its mat, the O1, which only prints, and the X1 round a cup or in a crystal. */
const NO_BED: ReadonlySet<string> = new Set([
  "c1",
  "o1",
  "o1-small",
  "x1-rotary",
  "x1-crystal",
]);

/** The longest way across a part, in mm. */
function longest(part: SolidPart): number {
  const hull = hullOf(part.outline as Point[]);
  let most = 0;
  hull.forEach(([x, y], at) => {
    for (const [ox, oy] of hull.slice(at + 1)) {
      most = Math.max(most, Math.hypot(ox - x, oy - y));
    }
  });
  return most;
}

/** The object that a part is cut by, its outline. */
const cutBy = (part: SolidPart): Id =>
  (part.sources[0] as { readonly object: Id }).object;

/** The parts to cut that fall through a cell so many mm wide, those held by tabs left out. */
export function fallingParts(document: Document, cell: number): SolidPart[] {
  const beds = new Map<number, boolean>();
  const onBed = (plate: number) => {
    const known = beds.get(plate);
    const on =
      known ?? !NO_BED.has(plateArtboard(document, plate).machine ?? "");
    beds.set(plate, on);
    return on;
  };
  return solidParts(document).filter(
    (part) =>
      // Its box first: a part longer than the cell either way is no small one.
      Math.max(part.box.width, part.box.height) < cell &&
      onBed(part.plate) &&
      !document.objects[cutBy(part)]?.tabs &&
      longest(part) < cell,
  );
}

/** Whether the outline of a shape has room for the tabs that hold it. */
function hasRoom(object: DrawObject): boolean {
  // What a part is cut by has outlines.
  const outlines = polylines(object) as NonNullable<
    ReturnType<typeof polylines>
  >;
  return outlines.some(({ points, closed }) => {
    let length = 0;
    points.forEach(([x, y], at) => {
      const [nx, ny] = points[(at + 1) % points.length] as Point;
      length += Math.hypot(nx - x, ny - y);
    });
    return closed && length / HOLDING_TABS.count > 2 * HOLDING_TABS.width;
  });
}

/**
 * The step that holds the small parts with tabs: each rectangle, ellipse or path all of
 * whose parts fall, as the tabs are of the whole object; null where none may take them,
 * as a locked one, or the letters of a text.
 */
export function holdEdit(
  document: Document,
  cell: number,
): { label: string; operations: Operation[] } | null {
  const falling = new Set(fallingParts(document, cell).map((part) => part.id));
  const stays = new Set(
    solidParts(document)
      .filter((part) => !falling.has(part.id))
      .map(cutBy),
  );
  const held = [...new Set(fallingParts(document, cell).map(cutBy))].filter(
    (id) => {
      const object = document.objects[id] as DrawObject;
      return (
        ["rect", "ellipse", "path"].includes(object.kind) &&
        !stays.has(id) &&
        !object.locked &&
        !layerHolding(document, id).locked &&
        hasRoom(object)
      );
    },
  );
  return held.length === 0
    ? null
    : {
        label: `Hold ${held.length} small part(s) with tabs`,
        operations: held.map((id) => ({
          type: "update-object",
          id,
          patch: { tabs: HOLDING_TABS },
        })),
      };
}
