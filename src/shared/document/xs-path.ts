/**
 * The outline of an object as a path of xTool Studio: its curves as curves, which xTool
 * Studio reads as SVG writes them and its own examples hold. In short lines, as DXF needs
 * them, a circle of 29 cm took 65,000 characters and the lettering in it 334,000, which
 * xTool Studio loads, draws and hands to the machine line by line.
 */
import type { DrawObject, Matrix } from "./model.ts";
import { type Anchor, type Draft, type Point, parsePath } from "./path-data.ts";
import { type Bounds, boundsOf } from "./region.ts";
import { gapped } from "./tab-curves.ts";

/** How far a curve goes round at most for an arc, in degrees: an eighth of a circle, which it follows to a hundredth of a µm for each cm of its radius. */
const ROUND = 45;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** An arc of an ellipse in curves, from an angle over so many degrees, the first point without the handle to it and the last without the one from it. */
function arc(
  [cx, cy]: Point,
  [rx, ry]: Point,
  from: number,
  degrees: number,
): Anchor[] {
  const count = degrees / ROUND;
  const reach = (4 / 3) * Math.tan((ROUND * Math.PI) / 180 / 4);
  return Array.from({ length: count + 1 }, (_, step): Anchor => {
    const angle = ((from + step * ROUND) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at: Point = [cx + rx * cos, cy + ry * sin];
    const handle = (way: number): Point => [
      at[0] - way * reach * rx * sin,
      at[1] + way * reach * ry * cos,
    ];
    return {
      at,
      ...(step > 0 ? { in: handle(-1) } : {}),
      ...(step < count ? { out: handle(1) } : {}),
    };
  });
}

/** The outline of an object in its own coordinates, without the gaps of its holding tabs; null without one. */
function wholeOf(object: DrawObject): Draft[] | null {
  if (object.kind === "ellipse") {
    const round = arc([0, 0], [object.radiusX, object.radiusY], 0, 360);
    // The last point is the first again, with the handle to it.
    const last = round.pop() as Anchor;
    return [
      { closed: true, anchors: [{ ...last, ...round[0] }, ...round.slice(1)] },
    ];
  }
  if (object.kind === "rect") {
    const { width: w, height: h } = object;
    const r = Math.max(0, Math.min(object.cornerRadius, w / 2, h / 2));
    const corners: [number, number, number][] = [
      [r, r, 180],
      [w - r, r, 270],
      [w - r, h - r, 0],
      [r, h - r, 90],
    ];
    if (object.tabs && r > 0) {
      // The gaps count from the end of the top side, where the canvas starts round corners.
      corners.push(...corners.splice(0, 1));
    }
    return [
      {
        closed: true,
        anchors: corners.flatMap(([x, y, from]) =>
          r > 0 ? arc([x, y], [r, r], from, 90) : [{ at: [x, y] as Point }],
        ),
      },
    ];
  }
  const d = object.kind === "image" ? undefined : object.d;
  return d ? parsePath(d) : null;
}

/** The outline of an object in its own coordinates, with the gaps of its holding tabs; null without one. */
function draftsOf(object: DrawObject): Draft[] | null {
  const { tabs } = object;
  const drafts = wholeOf(object);
  return drafts && tabs
    ? drafts.flatMap((draft) => gapped(draft, tabs))
    : drafts;
}

/** A curve or a line from one point to the next: its handles, those of a line none. */
interface Way {
  readonly from: Point;
  readonly handles: readonly [Point, Point] | null;
  readonly to: Point;
}

/** The ways of a part, the one that closes it last, without lines of no length. */
function waysOf({ anchors, closed }: Draft): Way[] {
  return anchors.slice(closed ? 0 : 1).flatMap((_, index): Way[] => {
    const from = anchors[index] as Anchor;
    const to = anchors[(index + 1) % anchors.length] as Anchor;
    if (from.out || to.in) {
      const handles = [from.out ?? from.at, to.in ?? to.at] as const;
      return [{ from: from.at, handles, to: to.at }];
    }
    return Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]) < 1e-6
      ? []
      : [{ from: from.at, handles: null, to: to.at }];
  });
}

/** Where a curve of one coordinate turns back between its ends: the zeros of its slope. */
function turns(a: number, b: number, c: number, d: number): number[] {
  const [first, middle, last] = [b - a, c - b, d - c];
  // The slope: first (1 - t)² + 2 middle (1 - t) t + last t².
  const square = first - 2 * middle + last;
  const linear = 2 * (middle - first);
  if (Math.abs(square) < 1e-12) {
    return linear === 0 ? [] : [-first / linear];
  }
  const root = Math.sqrt(linear * linear - 4 * square * first);
  return [(-linear + root) / (2 * square), (-linear - root) / (2 * square)];
}

/** The points that a way reaches farthest in any direction: its ends, and where a curve turns back. */
function farthest({ from, handles, to }: Way): Point[] {
  if (!handles) {
    return [from, to];
  }
  const [one, two] = handles;
  const at = (t: number, side: 0 | 1) => {
    const u = 1 - t;
    return (
      u * u * u * from[side] +
      3 * u * u * t * one[side] +
      3 * u * t * t * two[side] +
      t * t * t * to[side]
    );
  };
  return [
    from,
    to,
    ...([0, 1] as const)
      .flatMap((side) => turns(from[side], one[side], two[side], to[side]))
      .filter((t) => t > 0 && t < 1)
      .map((t): Point => [at(t, 0), at(t, 1)]),
  ];
}

/** An outline as xTool Studio takes it, where it lies on the artboard. */
export interface XsOutline {
  /** Its box, in mm. */
  readonly box: Bounds;
  /** Its path data in mm, from the top left corner of its box. */
  readonly d: string;
  /** Whether all of its parts are closed. */
  readonly closed: boolean;
  /** How many parts it has. */
  readonly parts: number;
}

/** The outline of an object for xTool Studio; null for one without any, such as a picture. */
export function xsOutline(object: DrawObject): XsOutline | null {
  const [a, b, c, d, e, f]: Matrix = object.transform;
  const move = ([x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
  const parts = (draftsOf(object) ?? [])
    .map(
      ({ closed, anchors }): Draft => ({
        closed,
        anchors: anchors.map((anchor) => ({
          at: move(anchor.at),
          ...(anchor.in ? { in: move(anchor.in) } : {}),
          ...(anchor.out ? { out: move(anchor.out) } : {}),
        })),
      }),
    )
    .map((part) => ({ closed: part.closed, ways: waysOf(part) }))
    // A point alone is no line.
    .filter(({ ways }) => ways.length > 0);
  const box = boundsOf(parts.map(({ ways }) => ways.flatMap(farthest)));
  if (!box) {
    return null;
  }
  const pair = ([x, y]: Point) => `${tidy(x - box.x)} ${tidy(y - box.y)}`;
  return {
    box,
    d: parts
      .map(({ closed, ways }) => {
        const drawn = ways.map(({ handles, to }) =>
          handles
            ? `C${pair(handles[0])} ${pair(handles[1])} ${pair(to)}`
            : `L${pair(to)}`,
        );
        // Z draws the last line of a closed part by itself.
        const closing = closed && !(ways.at(-1) as Way).handles;
        return [
          `M${pair((ways[0] as Way).from)}`,
          ...(closing ? drawn.slice(0, -1) : drawn),
          ...(closed ? ["Z"] : []),
        ].join(" ");
      })
      .join(" "),
    closed: parts.every(({ closed }) => closed),
    parts: parts.length,
  };
}
