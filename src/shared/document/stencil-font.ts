/**
 * Letters and digits cut out of a sheet as a stencil, for the numbers and the colours
 * of the windows of an iron-on template: baking paper takes no ink, so they are holes.
 * Each letter is made of the segments of a display, each a short slot of its own whose
 * ends keep clear of the others, so that no island of the sheet falls out with them,
 * as the inside of an O would.
 */
import type { Point } from "./path-data.ts";

/** The points of a letter's cell that segments run between: top, middle, bottom. */
type Joint = "TL" | "TC" | "TR" | "ML" | "MC" | "MR" | "BL" | "BC" | "BR";

/** The segments of the display, each between two joints. */
const SEGMENTS = {
  a: ["TL", "TR"],
  b: ["TR", "MR"],
  c: ["MR", "BR"],
  d: ["BL", "BR"],
  e: ["ML", "BL"],
  f: ["TL", "ML"],
  g: ["ML", "MR"],
  g1: ["ML", "MC"],
  g2: ["MC", "MR"],
  h: ["TL", "MC"],
  i: ["TC", "MC"],
  j: ["TR", "MC"],
  k: ["BL", "MC"],
  l: ["MC", "BC"],
  m: ["BR", "MC"],
  v1: ["ML", "BC"],
  v2: ["MR", "BC"],
} as const satisfies Record<string, readonly [Joint, Joint]>;

type Segment = keyof typeof SEGMENTS;

/** The segments of each letter and digit that the stencil cuts. */
const GLYPHS: Readonly<Record<string, readonly Segment[]>> = {
  "0": ["a", "b", "c", "d", "e", "f"],
  "1": ["b", "c"],
  "2": ["a", "b", "g", "e", "d"],
  "3": ["a", "b", "g", "c", "d"],
  "4": ["f", "g", "b", "c"],
  "5": ["a", "f", "g", "c", "d"],
  "6": ["a", "f", "g", "e", "c", "d"],
  "7": ["a", "b", "c"],
  "8": ["a", "b", "c", "d", "e", "f", "g"],
  "9": ["a", "b", "c", "d", "f", "g"],
  A: ["a", "b", "c", "e", "f", "g"],
  B: ["a", "b", "c", "d", "g2", "i", "l"],
  C: ["a", "d", "e", "f"],
  D: ["a", "b", "c", "d", "i", "l"],
  E: ["a", "d", "e", "f", "g"],
  F: ["a", "e", "f", "g"],
  G: ["a", "c", "d", "e", "f", "g2"],
  H: ["b", "c", "e", "f", "g"],
  I: ["a", "d", "i", "l"],
  J: ["b", "c", "d", "e"],
  K: ["e", "f", "j", "m"],
  L: ["d", "e", "f"],
  M: ["b", "c", "e", "f", "h", "j"],
  N: ["b", "c", "e", "f", "h", "m"],
  O: ["a", "b", "c", "d", "e", "f"],
  P: ["a", "b", "e", "f", "g"],
  Q: ["a", "b", "c", "d", "e", "f", "m"],
  R: ["a", "b", "e", "f", "g", "m"],
  S: ["a", "f", "g", "c", "d"],
  T: ["a", "i", "l"],
  U: ["b", "c", "d", "e", "f"],
  V: ["f", "b", "v1", "v2"],
  W: ["b", "c", "e", "f", "k", "m"],
  X: ["h", "j", "k", "m"],
  Y: ["h", "j", "l"],
  Z: ["a", "d", "j", "k"],
  "-": ["g"],
};

/** The letters that take two dots above them, by the letter below the dots. */
const UMLAUTS: Readonly<Record<string, string>> = { Ä: "A", Ö: "O", Ü: "U" };

/** The width of a slot, and how far the ends of its segments keep from a shared joint, in mm. */
export const STENCIL_SLOT = 0.8;
const GAP = STENCIL_SLOT + 0.3;

/** The width of a letter as a share of its height, and of the space after it. */
const WIDTH = 0.7;
const SPACE = 0.45;

/** Whether the stencil cuts a letter: the digits, A to Z, Ä, Ö, Ü, the dash and a space. */
export function stencilKnows(letter: string): boolean {
  return letter === " " || letter in GLYPHS || letter in UMLAUTS;
}

/** The width of a text in the stencil at a height, in mm. */
export function stencilWidth(text: string, height: number): number {
  const letters = [...text];
  return letters.length === 0
    ? 0
    : letters.length * WIDTH * height + (letters.length - 1) * SPACE * height;
}

/** A slot from one point to another, its ends round, as a closed outline. */
function slot(from: Point, to: Point, width: number): Point[] {
  const r = width / 2;
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const half = (centre: Point, start: number): Point[] =>
    Array.from({ length: 7 }, (_, step) => {
      const at = start + (Math.PI * step) / 6;
      return [centre[0] + r * Math.cos(at), centre[1] + r * Math.sin(at)];
    });
  return [...half(to, angle - Math.PI / 2), ...half(from, angle + Math.PI / 2)];
}

/**
 * The slots that cut a text into a sheet as a stencil, its top left corner at x, y,
 * its capitals of the height given: each a closed outline, in mm. Small letters are
 * cut as capitals, and a letter that the stencil doesn't know as a space.
 */
export function stencilOutlines(
  text: string,
  x: number,
  y: number,
  height: number,
): Point[][] {
  const width = WIDTH * height;
  const outlines: Point[][] = [];
  [...text.toUpperCase()].forEach((letter, at) => {
    const left = x + at * (width + SPACE * height);
    const joints: Record<Joint, Point> = {
      TL: [left, y],
      TC: [left + width / 2, y],
      TR: [left + width, y],
      ML: [left, y + height / 2],
      MC: [left + width / 2, y + height / 2],
      MR: [left + width, y + height / 2],
      BL: [left, y + height],
      BC: [left + width / 2, y + height],
      BR: [left + width, y + height],
    };
    const base = UMLAUTS[letter];
    const segments = GLYPHS[base ?? letter] ?? [];
    // A joint that two segments share keeps their ends apart; the middle further.
    const shared = new Map<Joint, number>();
    for (const segment of segments) {
      for (const joint of SEGMENTS[segment]) {
        shared.set(joint, (shared.get(joint) ?? 0) + 1);
      }
    }
    // Each joint asked for is one of a segment's, so it is counted.
    const keep = (joint: Joint) =>
      (shared.get(joint) as number) < 2 ? 0 : joint === "MC" ? GAP * 1.5 : GAP;
    for (const segment of segments) {
      const [start, end] = SEGMENTS[segment];
      const from = joints[start];
      const to = joints[end];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const ux = (to[0] - from[0]) / length;
      const uy = (to[1] - from[1]) / length;
      const near = keep(start);
      const far = Math.max(near, length - keep(end));
      outlines.push(
        slot(
          [from[0] + ux * near, from[1] + uy * near],
          [from[0] + ux * far, from[1] + uy * far],
          STENCIL_SLOT,
        ),
      );
    }
    if (base) {
      for (const share of [0.3, 0.7]) {
        const dot: Point = [left + width * share, y - GAP - STENCIL_SLOT];
        outlines.push(slot(dot, dot, STENCIL_SLOT));
      }
    }
  });
  return outlines;
}
