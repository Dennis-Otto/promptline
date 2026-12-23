/**
 * The seam that a part is split along: a straight line up and down or across the part,
 * with tabs that reach from the piece before it into the one after it, so that the two
 * go together like the pieces of a jigsaw puzzle and lie flush. The tabs are knobs, whose
 * round neck neither tears plywood nor cracks acrylic, dovetails, or the fingers of a
 * comb; without any, the seam is straight, to be glued.
 *
 * The laser burns away half its kerf on each side of a line. So the edge of each piece
 * lies half a kerf beyond the seam: the seam grown, every line and arc of it moved by the
 * same distance, so that both edges come out on the seam and the tabs sit tight, as the
 * fingers of a box do. Plain functions, for the window, the chat and the tests alike.
 */
import type { Anchor, Point } from "./path-data.ts";

/** How two pieces join: round knobs, dovetails, the fingers of a comb, or a plain edge to glue. */
export const SEAM_JOINTS = [
  "puzzle",
  "dovetail",
  "fingers",
  "straight",
] as const;
export type SeamJoint = (typeof SEAM_JOINTS)[number];

/** A tab of a seam, which reaches from the piece before the seam into the one after it. */
export interface Tab {
  /** Where its middle lies along the seam, in mm. */
  readonly at: number;
  /** How far it reaches over the seam. */
  readonly size: number;
  /** Half the width of a finger; the other tabs take theirs from their size. */
  readonly half: number;
}

/** A line across a part: which way it runs, where, and its tabs in their order along it. */
export interface Seam {
  /** The direction that it cuts in two: "x" for a line up and down, "y" for one across. */
  readonly axis: "x" | "y";
  /** Where it lies in that direction, in mm. */
  readonly at: number;
  readonly joint: SeamJoint;
  readonly tabs: readonly Tab[];
}

/** The slope of a dovetail: 15°, steep enough to hold and blunt enough not to break off. */
const SLOPE = (15 * Math.PI) / 180;

/** Half the neck of a dovetail, by its size. */
const NECK = 0.5;

/**
 * A knob of the size 1: its head is a circle, and a small round on each side leads from
 * the seam into it, touching both, so that no corner is left where a crack could start,
 * and a seam moved by the kerf stays as smooth. The neck between the rounds is two thirds
 * of the head.
 */
const KNOB = (() => {
  const [round, side] = [0.45, 1.1];
  const up = round + Math.sqrt((1 + round) ** 2 - side ** 2);
  const head = 1 / (up + 1);
  return {
    head,
    round: round * head,
    side: side * head,
    up: up * head,
    turn: Math.atan2(up - round, side),
  };
})();

/** Half the width that a tab takes along the seam, by its size; a finger says its own. */
export function halfOf(joint: SeamJoint, size: number): number {
  return joint === "puzzle"
    ? KNOB.side * size
    : (NECK + Math.tan(SLOPE)) * size;
}

/** The size of a tab whose narrowest place, its neck, is as wide as given. */
export function sizeOfNeck(joint: SeamJoint, neck: number): number {
  return joint === "puzzle"
    ? neck / (2 * (KNOB.side - KNOB.round))
    : neck / (2 * NECK);
}

/** An arc round a middle from one angle to another, as points with handles, its start left out. */
function arc(
  [cx, cy]: Point,
  radius: number,
  from: number,
  to: number,
): Anchor[] {
  // Eighths of a circle: a curve lies within a hundredth of a µm of so short an arc.
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 4)));
  const step = (to - from) / count;
  const reach = (4 / 3) * Math.tan(step / 4) * radius;
  const at = (angle: number): Point => [
    cx + radius * Math.cos(angle),
    cy + radius * Math.sin(angle),
  ];
  const handle = (angle: number, by: number): Point => {
    const [x, y] = at(angle);
    return [x - Math.sin(angle) * by, y + Math.cos(angle) * by];
  };
  return Array.from({ length: count }, (_, index) => {
    const end = from + (index + 1) * step;
    return {
      at: at(end),
      in: handle(end, -reach),
      ...(index + 1 < count ? { out: handle(end, reach) } : {}),
    };
  });
}

/** Arcs one after the other, each point where two meet with the handles of both. */
function chained(start: Point, arcs: readonly (readonly number[])[]): Anchor[] {
  const anchors: Anchor[] = [{ at: start }];
  for (const [cx, cy, radius, from, to] of arcs as readonly [
    number,
    number,
    number,
    number,
    number,
  ][]) {
    // The handle out of the start of an arc is that into the end of the arc run back.
    const back = arc([cx, cy], radius, to, from).at(-1) as Anchor;
    const last = anchors.pop() as Anchor;
    anchors.push({ ...last, out: back.in as Point });
    anchors.push(...arc([cx, cy], radius, from, to));
  }
  return anchors;
}

/**
 * The outline of a tab, from the seam and back to it, its first and its last point on the
 * seam: along the seam first, over it second. `grown` moves every line and arc of it so
 * far outwards.
 */
export function tabOutline(joint: SeamJoint, tab: Tab, grown = 0): Anchor[] {
  const { at, size } = tab;
  if (joint === "puzzle") {
    const [side, round] = [KNOB.side * size, KNOB.round * size];
    const [up, head] = [KNOB.up * size, KNOB.head * size + grown];
    const { turn } = KNOB;
    return chained(
      [at - side, grown],
      [
        [at - side, round, round - grown, -Math.PI / 2, turn],
        [at, up, head, Math.PI + turn, -turn],
        [
          at + side,
          round,
          round - grown,
          Math.PI - turn,
          Math.PI + Math.PI / 2,
        ],
      ],
    );
  }
  const slope = joint === "dovetail" ? SLOPE : 0;
  const half = joint === "dovetail" ? NECK * size : tab.half;
  // Where the side of the tab, moved outwards by `grown`, passes a height over the seam.
  const reach = (over: number) =>
    half + (grown + over * Math.sin(slope)) / Math.cos(slope);
  const top = size + grown;
  return [
    { at: [at - reach(grown), grown] },
    { at: [at - reach(top), top] },
    { at: [at + reach(top), top] },
    { at: [at + reach(grown), grown] },
  ];
}

/** A point along the seam and over it, on the artboard. */
export function seamPoint(
  { axis, at }: Pick<Seam, "axis" | "at">,
  [along, over]: Point,
): Point {
  return axis === "x" ? [at + over, along] : [along, at + over];
}

/** A point of the artboard along a seam and over it. */
export function overSeam(
  { axis, at }: Pick<Seam, "axis" | "at">,
  [x, y]: Point,
): Point {
  return axis === "x" ? [y, x - at] : [x, y - at];
}

/** Points with handles, each put elsewhere. */
export function placedAnchors(
  anchors: readonly Anchor[],
  place: (point: Point) => Point,
): Anchor[] {
  return anchors.map((anchor) => ({
    at: place(anchor.at),
    ...(anchor.in ? { in: place(anchor.in) } : {}),
    ...(anchor.out ? { out: place(anchor.out) } : {}),
  }));
}

/**
 * The line of a seam from one place along it to another, along it and over it, with its
 * tabs, moved by `grown` towards the piece after it: by half a kerf for the edge of the
 * piece before it, and by as much back for that of the piece after it.
 */
export function seamLine(
  seam: Seam,
  [from, to]: readonly [number, number],
  grown = 0,
): Anchor[] {
  return [
    { at: [from, grown] },
    ...seam.tabs.flatMap((tab) => tabOutline(seam.joint, tab, grown)),
    { at: [to, grown] },
  ];
}
