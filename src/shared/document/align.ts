/**
 * Align and distribute: objects lined up on an edge or a middle of the box around
 * them all, or spaced evenly between the outer two. A group moves as one, so that the
 * panels of a box stay together; a single one lines up on its plate, such as the
 * working area of a machine. A locked object stays where it is, and the others line up
 * on it. Plain functions, so that the window and the chat move the
 * same; each takes the boxes of the objects from its caller, as the window measures
 * curves with CanvasKit and the chat from their points.
 */
import {
  type Document,
  type DrawObject,
  type Id,
  plateArtboard,
  plateAt,
  plateCornerOf,
} from "./model.ts";
import type { Operation } from "./operations.ts";

export const ALIGNMENTS = [
  "left",
  "center",
  "right",
  "top",
  "middle",
  "bottom",
] as const;
export const DISTRIBUTIONS = ["horizontal", "vertical"] as const;
export type Alignment =
  (typeof ALIGNMENTS)[number] | (typeof DISTRIBUTIONS)[number];

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The box of an object on the artboard, or null for one without. */
export type BoxOf = (object: DrawObject) => Box | null;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

function union(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

/** Objects that move as one, with the box around them. */
interface Unit {
  readonly ids: Id[];
  readonly box: Box;
}

/** The objects as the units that move: each group as one, the others each alone. */
function unitsOf(document: Document, ids: readonly Id[], boxOf: BoxOf): Unit[] {
  const units = new Map<Id, Id[]>();
  for (const id of ids) {
    const key = document.objects[id]?.group ?? id;
    const unit = units.get(key);
    if (unit) {
      unit.push(id);
    } else {
      units.set(key, [id]);
    }
  }
  return [...units.values()].flatMap((members) => {
    const boxes = boxesOf(document, members, boxOf);
    return boxes.length > 0 ? [{ ids: members, box: union(boxes) }] : [];
  });
}

/** The boxes of objects, those without one left out. */
function boxesOf(document: Document, ids: readonly Id[], boxOf: BoxOf): Box[] {
  return ids.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [box] : [];
  });
}

/** The plate that a box lies on by its middle, as a box on the canvas. */
export function plateUnder(
  document: Document,
  { x, y, width, height }: Box,
): Box {
  const plate = plateAt(document, x + width / 2, y + height / 2);
  const [left, top] = plateCornerOf(document, plate);
  const artboard = plateArtboard(document, plate);
  return {
    x: left,
    y: top,
    width: artboard.width,
    height: artboard.height,
  };
}

/** How far a box moves to line up on an edge or a middle of another. */
function shift(box: Box, on: Box, how: Alignment): [number, number] {
  switch (how) {
    case "left":
      return [on.x - box.x, 0];
    case "center":
      return [on.x + on.width / 2 - (box.x + box.width / 2), 0];
    case "right":
      return [on.x + on.width - (box.x + box.width), 0];
    case "top":
      return [0, on.y - box.y];
    case "middle":
      return [0, on.y + on.height / 2 - (box.y + box.height / 2)];
    default:
      return [0, on.y + on.height - (box.y + box.height)];
  }
}

/**
 * The step that aligns or distributes the objects; null where nothing moves, as for
 * fewer than three to distribute. With a gap in mm, two or more are spaced by it, the
 * first staying where it is. Locked objects stay: the others line up on the box around
 * them, and are spaced without them.
 */
export function alignEdit(
  document: Document,
  ids: readonly Id[],
  how: Alignment,
  boxOf: BoxOf,
  exactGap?: number,
): { label: string; operations: Operation[] } | null {
  const there = ids.filter((id) => document.objects[id]);
  const locked = there.filter((id) => document.objects[id]?.locked);
  const units = unitsOf(
    document,
    there.filter((id) => !document.objects[id]?.locked),
    boxOf,
  );
  const moves: { ids: Id[]; by: [number, number] }[] = [];
  if (how === "horizontal" || how === "vertical") {
    if (units.length < (exactGap === undefined ? 3 : 2)) {
      return null;
    }
    // The outer two stay; the others go between them with equal gaps.
    const across = how === "horizontal";
    const start = (box: Box) => (across ? box.x : box.y);
    const size = (box: Box) => (across ? box.width : box.height);
    const sorted = [...units].sort(
      (one, two) =>
        start(one.box) +
        size(one.box) / 2 -
        (start(two.box) + size(two.box) / 2),
    );
    const first = sorted[0] as (typeof sorted)[number];
    const last = sorted.at(-1) as (typeof sorted)[number];
    const span = start(last.box) + size(last.box) - start(first.box);
    const gap =
      exactGap ??
      (span - sorted.reduce((sum, unit) => sum + size(unit.box), 0)) /
        (sorted.length - 1);
    let at = start(first.box);
    for (const unit of sorted) {
      const by = at - start(unit.box);
      moves.push({ ids: unit.ids, by: across ? [by, 0] : [0, by] });
      at += size(unit.box) + gap;
    }
  } else {
    if (units.length === 0) {
      return null;
    }
    // Several line up on the box around the locked ones among them, else around them
    // all; one alone on the plate that it lies on, where it stays.
    const [first, second] = units as [Unit, Unit?];
    const held = boxesOf(document, locked, boxOf);
    const on =
      held.length > 0
        ? union(held)
        : second
          ? union(units.map((unit) => unit.box))
          : plateUnder(document, first.box);
    for (const unit of units) {
      moves.push({ ids: unit.ids, by: shift(unit.box, on, how) });
    }
  }
  const operations: Operation[] = moves.flatMap(({ ids: members, by }) =>
    Math.abs(by[0]) < 1e-9 && Math.abs(by[1]) < 1e-9
      ? []
      : members.map((id): Operation => {
          const [a, b, c, d, e, f] = (document.objects[id] as DrawObject)
            .transform;
          return {
            type: "update-object",
            id,
            patch: {
              transform: [a, b, c, d, tidy(e + by[0]), tidy(f + by[1])],
            },
          };
        }),
  );
  if (operations.length === 0) {
    return null;
  }
  return {
    label:
      how === "horizontal" || how === "vertical"
        ? exactGap === undefined
          ? `Distribute ${how}ly`
          : `Space ${how}ly by ${exactGap} mm`
        : `Align ${how}`,
    operations,
  };
}
