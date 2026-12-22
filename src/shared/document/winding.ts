/**
 * The way the parts of a path turn. The canvas, the SVG and xTool Studio's file fill a
 * path by the rule of the non-zero winding, which fills a part inside another as well
 * where both turn the same way; a drawing made for the rule of even and odd, as many
 * programs write it, means such a part as a hole. Turned so that each part inside an
 * odd number of others runs against its outline, a path fills by the winding just as
 * by even and odd: the holes stay open, and every inner outline stays a line of its
 * own. Plain functions on path data, for the window and the main process alike.
 */
import { IDENTITY } from "./model.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  pathData,
  toPathData,
} from "./path-data.ts";
import { aroundOf, outlinesOfData } from "./region.ts";

/** Twice the area of a loop, more than 0 where it turns clockwise on the screen. */
export function turningOf(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return twice;
}

/** A part run the other way round from the same first point, each handle on its other side. */
export function reversedPart(part: Draft): Draft {
  const [first, ...rest] = part.anchors as [Anchor, ...Anchor[]];
  const turn = (anchor: Anchor): Anchor => ({
    at: anchor.at,
    ...(anchor.out ? { in: anchor.out } : {}),
    ...(anchor.in ? { out: anchor.in } : {}),
  });
  return {
    closed: part.closed,
    anchors: (part.closed
      ? [first, ...rest.reverse()]
      : [...part.anchors].reverse()
    ).map(turn),
  };
}

/** The loop of a closed part as points, or null for one without an area. */
function loopOf(part: Draft): Point[] | null {
  if (!part.closed || part.anchors.length < 2) {
    return null;
  }
  const loop = outlinesOfData(pathData(part), IDENTITY, true).loops[0];
  return loop && loop.length > 2 && turningOf(loop) !== 0
    ? (loop as Point[])
    : null;
}

/**
 * The parts with each closed one turned as the rule of even and odd fills it: an
 * outline inside an even number of others clockwise on the screen, a hole inside an
 * odd number the other way; open parts and those without an area as they are. Also
 * how many parts it turned.
 */
export function evenOddParts(parts: readonly Draft[]): {
  parts: Draft[];
  turned: number;
} {
  const loops = parts.map(loopOf);
  // Around each loop, found by a grid: a traced drawing is one path of thousands of
  // parts, and asking each of them for every other held up the import for half a minute.
  const closed = loops.filter((loop) => loop !== null);
  const around = aroundOf(closed);
  let [turned, next] = [0, 0];
  const made = parts.map((part, index) => {
    const loop = loops[index];
    if (!loop) {
      return part;
    }
    const depth = (around[next] as readonly number[]).length;
    next += 1;
    if (turningOf(loop) > 0 === (depth % 2 === 0)) {
      return part;
    }
    turned += 1;
    return reversedPart(part);
  });
  return { parts: made, turned };
}

/** Path data turned as the rule of even and odd fills it; data that isn't a path as it is. */
export function evenOdd(d: string): string {
  const parts = parsePath(d);
  if (!parts) {
    return d;
  }
  const made = evenOddParts(parts);
  return made.turned === 0 ? d : toPathData(made.parts);
}
