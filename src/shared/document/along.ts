/**
 * A text along a curve: its letters stand on another path, rectangle or ellipse, as
 * the bend of a text would make them, but along any shape, and the text follows the
 * curve whenever it changes, in the same step (decision 0040, relations between
 * objects). Its outline is on the artboard itself, with no transform of its own.
 * Plain functions, which take the font from their caller: the window has it, and so
 * has the history in the main process, for the fonts that it knows.
 */
import { boxOf } from "./check.ts";
import { polylines } from "./dxf.ts";
import { objectIndex } from "./lineage.ts";
import type {
  Along,
  ArcFrom,
  Document,
  DrawObject,
  Id,
  Text as TextObject,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import {
  LINE_HEIGHT,
  laidLines,
  movedPath,
  type OutlineFont,
  type TextLayout,
  textOutline,
} from "./text.ts";

/** A curve on the artboard as a line of points, the length to each, and its whole length. */
interface Curve {
  readonly points: readonly Point[];
  readonly lengths: readonly number[];
  readonly total: number;
  readonly closed: boolean;
}

/** The transform of a text along a curve, whose outline is on the artboard already. */
export const IDENTITY = [1, 0, 0, 1, 0, 0] as const;

/**
 * The curve that a text runs along, on the artboard: the longest outline of the other
 * object; null where it is gone or has no length.
 */
export function curveOf(document: Document, along: Along): Curve | null {
  const object = document.objects[along.id];
  const line = object ? mostOf(object, lengthOf) : null;
  if (!(object && line && line.points.length >= 2)) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  const all = line.points.map(
    ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
  );
  // A point on the one before it makes no way: each side has a length.
  const placed = all.filter(
    (point, at) =>
      at === 0 ||
      point[0] !== (all[at - 1] as Point)[0] ||
      point[1] !== (all[at - 1] as Point)[1],
  );
  const points = line.closed ? [...placed, placed[0] as Point] : placed;
  const lengths = [0];
  for (let at = 1; at < points.length; at += 1) {
    const [x0, y0] = points[at - 1] as Point;
    const [x1, y1] = points[at] as Point;
    lengths.push((lengths[at - 1] as number) + Math.hypot(x1 - x0, y1 - y0));
  }
  const total = lengths.at(-1) as number;
  return total > 0 ? { points, lengths, total, closed: line.closed } : null;
}

/**
 * The point at a length along a curve and the angle of its way there, in radians;
 * round a closed curve, and on in a straight line beyond the ends of an open one.
 */
function placeAt(curve: Curve, length: number): { at: Point; angle: number } {
  const s = curve.closed
    ? ((length % curve.total) + curve.total) % curve.total
    : length;
  let segment = 0;
  while (
    segment < curve.points.length - 2 &&
    (curve.lengths[segment + 1] as number) < s
  ) {
    segment += 1;
  }
  const [x0, y0] = curve.points[segment] as Point;
  const [x1, y1] = curve.points[segment + 1] as Point;
  const long =
    (curve.lengths[segment + 1] as number) - (curve.lengths[segment] as number);
  const t = (s - (curve.lengths[segment] as number)) / long;
  return {
    at: [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t],
    angle: Math.atan2(y1 - y0, x1 - x0),
  };
}

/**
 * The outline of a text along a curve, on the artboard: the middle of its widest line
 * at the share `at` of the curve, each letter standing on it, `offset` mm above it,
 * and each further line a line height further below; flipped, it reads the other way
 * along the curve at the same place, as along the bottom of a circle from the left.
 * Null for a text without a glyph that draws.
 */
export function alongOutline(
  font: OutlineFont,
  text: string,
  fontSize: number,
  layout: TextLayout,
  curve: Curve,
  along: Along,
): string | null {
  const scale = fontSize / font.unitsPerEm;
  const lines = laidLines(font, text, scale, layout.letterSpacing ?? 0);
  const widest = Math.max(...lines.map((line) => line.width));
  const lineHeight = layout.lineHeight ?? LINE_HEIGHT;
  const middle = (along.at ?? 0.5) * curve.total;
  const way = along.flip ? -1 : 1;
  const parts: string[] = [];
  lines.forEach(({ glyphs, width }, row) => {
    const shift =
      layout.align === "center"
        ? (widest - width) / 2
        : layout.align === "right"
          ? widest - width
          : 0;
    const lift = (along.offset ?? 0) - row * fontSize * lineHeight;
    for (const { glyph, x } of glyphs) {
      const advance = (glyph.advanceWidth as number) * scale;
      const { at, angle } = placeAt(
        curve,
        middle + way * (shift + x + advance / 2 - widest / 2),
      );
      const turned = along.flip ? angle + Math.PI : angle;
      const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
      const data = glyph.getPath(-advance / 2, 0, fontSize).toPathData(3);
      if (data) {
        parts.push(
          movedPath(data, (gx, gy) => [
            gx * cos - gy * sin + at[0] + sin * lift,
            gx * sin + gy * cos + at[1] - cos * lift,
          ]),
        );
      }
    }
  });
  return parts.length > 0 ? parts.join(" ") : null;
}

/** The layout of a text as its outline takes it, straight: without the radius of an arc. */
export function straightLayout(text: TextObject): TextLayout {
  return {
    ...(text.letterSpacing === undefined
      ? {}
      : { letterSpacing: text.letterSpacing }),
    ...(text.lineHeight === undefined ? {} : { lineHeight: text.lineHeight }),
    ...(text.align === undefined ? {} : { align: text.align }),
  };
}

const placedOnArtboard = (object: DrawObject) =>
  object.transform.every((value, at) => value === IDENTITY[at]);

/**
 * The radius of the bend of an object on the artboard, in mm: that of a circle, the
 * middle one of an ellipse, and of a path the circle through its start, its middle and
 * its end; null for others, a straight path, or one that is gone.
 */
export function radiusOf(document: Document, id: Id): number | null {
  const object = document.objects[id];
  if (!object || object.kind === "rect") {
    return null;
  }
  const [a, b, c, d] = object.transform;
  if (object.kind === "ellipse") {
    return (
      ((object.radiusX + object.radiusY) / 2) *
      Math.sqrt(Math.abs(a * d - b * c))
    );
  }
  // A path bends only where it has curves: a star or a polygon has no radius. Of
  // several outlines, the one with the most points bends the most, as a curve has one
  // each quarter of a mm and a straight side none.
  const line =
    object.kind === "path" && /[CcSsQqTtAa]/.test(object.d)
      ? mostOf(object, ({ points }) => points.length)
      : null;
  if (!line || line.points.length < 3) {
    return null;
  }
  const count = line.points.length;
  const at = line.closed
    ? [0, Math.floor(count / 3), Math.floor((2 * count) / 3)]
    : [0, Math.floor(count / 2), count - 1];
  const [p, q, r] = at.map((each) => {
    const [x, y] = line.points[each] as Point;
    return [a * x + c * y, b * x + d * y] as const;
  }) as [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
  const cross = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  if (Math.abs(cross) < 1e-9) {
    return null;
  }
  const side = (u: readonly number[], v: readonly number[]) =>
    Math.hypot(
      (u[0] as number) - (v[0] as number),
      (u[1] as number) - (v[1] as number),
    );
  return (side(p, q) * side(q, r) * side(r, p)) / (2 * Math.abs(cross));
}

/**
 * The arc of a text that takes the radius of another object: its radius with the
 * distance added, below 0 where the text bends down, to a hundredth; null where the
 * other has no radius, or the distance leaves none.
 */
export function takenArc(document: Document, arcFrom: ArcFrom): number | null {
  const radius = radiusOf(document, arcFrom.id);
  const taken =
    radius === null
      ? 0
      : Math.round((radius + (arcFrom.offset ?? 0)) * 100) / 100;
  return taken > 0 ? (arcFrom.down ? -taken : taken) : null;
}

/** An outline of an object, in its own coordinates. */
interface Outline {
  readonly points: Point[];
  readonly closed: boolean;
}

/** The outline of an object that measures the most, the first of several alike; null without any. */
function mostOf(
  object: DrawObject,
  measure: (line: Outline) => number,
): Outline | null {
  let best: Outline | null = null;
  let most = Number.NEGATIVE_INFINITY;
  for (const line of polylines(object) ?? []) {
    const size = measure(line);
    if (size > most) {
      best = line;
      most = size;
    }
  }
  return best;
}

/** How long an outline is, with the side that closes it. */
function lengthOf({ points, closed }: Outline): number {
  let length = 0;
  for (let at = closed ? 0 : 1; at < points.length; at += 1) {
    const [x0, y0] = points.at(at - 1) as Point;
    const [x1, y1] = points[at] as Point;
    length += Math.hypot(x1 - x0, y1 - y0);
  }
  return length;
}

/**
 * The changes that put every text along a curve onto its curve as it is now, and
 * bend every text that takes the radius of another by it, in the font that `fontOf`
 * gives for its family; none for one that is there, whose other object is gone, or
 * whose font isn't known.
 */
export function alongOperations(
  document: Document,
  fontOf: (family: string) => OutlineFont | null,
): Operation[] {
  // Each step asks, and most objects are no text along a curve: only those are looked at.
  const operations: Operation[] = [];
  for (const id of curvedTexts(document.objects)) {
    const object = document.objects[id] as TextObject;
    if (object.along) {
      operations.push(...onCurve(document, object, object.along, fontOf));
    } else {
      operations.push(
        ...byRadius(document, object, object.arcFrom as ArcFrom, fontOf),
      );
    }
  }
  return operations;
}

/** The ids of the texts along a curve or round a radius. */
const curvedTexts = objectIndex(
  (object) => object.kind === "text" && Boolean(object.along || object.arcFrom),
);

/** The change that puts a text along a curve onto it as it is now, if any. */
function onCurve(
  document: Document,
  object: TextObject,
  along: Along,
  fontOf: (family: string) => OutlineFont | null,
): Operation[] {
  const curve = curveOf(document, along);
  const font = curve ? fontOf(object.fontFamily) : null;
  const d =
    curve && font
      ? alongOutline(
          font,
          object.text,
          object.fontSize,
          straightLayout(object),
          curve,
          along,
        )
      : null;
  return d && (d !== object.d || !placedOnArtboard(object))
    ? [
        {
          type: "update-object",
          id: object.id,
          patch: { d, transform: [...IDENTITY] },
        },
      ]
    : [];
}

/** The change that bends a text by the radius of another as it is now, if any. */
function byRadius(
  document: Document,
  object: TextObject,
  arcFrom: ArcFrom,
  fontOf: (family: string) => OutlineFont | null,
): Operation[] {
  const arc = takenArc(document, arcFrom);
  const font =
    arc !== null && arc !== object.arc ? fontOf(object.fontFamily) : null;
  const d =
    arc !== null && font
      ? textOutline(font, object.text, object.fontSize, {
          ...straightLayout(object),
          arc,
        })
      : null;
  return d ? [{ type: "update-object", id: object.id, patch: { arc, d } }] : [];
}

/**
 * The step that puts a text along a curve, or changes where and how it runs along
 * it, its outline made in the font given; why not for one that is no text, a curve
 * that is the text itself, gone or without length, or a text without a glyph.
 */
export function alongEdit(
  document: Document,
  id: Id,
  along: Along,
  font: OutlineFont,
): { label: string; operations: Operation[] } | string {
  const object = document.objects[id];
  if (object?.kind !== "text") {
    return "Select one text to run along a curve.";
  }
  const curve = along.id === id ? null : curveOf(document, along);
  if (!curve) {
    return "That is no other path, rectangle or ellipse with a length.";
  }
  const d = alongOutline(
    font,
    object.text,
    object.fontSize,
    straightLayout(object),
    curve,
    along,
  );
  return d
    ? {
        label: "Run a text along a curve",
        operations: [
          {
            type: "update-object",
            id,
            patch: { along, arcFrom: undefined, d, transform: [...IDENTITY] },
          },
        ],
      }
    : "The text has no letter that draws, such as only spaces.";
}

/** The length along a curve nearest to a point on the artboard. */
function nearestLength(curve: Curve, point: Point): number {
  let best = { length: 0, distance: Number.POSITIVE_INFINITY };
  for (let at = 0; at < curve.points.length - 1; at += 1) {
    const [x0, y0] = curve.points[at] as Point;
    const [x1, y1] = curve.points[at + 1] as Point;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const squared = dx * dx + dy * dy;
    const t = Math.min(
      1,
      Math.max(0, ((point[0] - x0) * dx + (point[1] - y0) * dy) / squared),
    );
    const distance = Math.hypot(
      point[0] - (x0 + dx * t),
      point[1] - (y0 + dy * t),
    );
    if (distance < best.distance) {
      best = {
        length: (curve.lengths[at] as number) + t * Math.sqrt(squared),
        distance,
      };
    }
  }
  return best.length;
}

/**
 * The share of its curve nearest to a point on the artboard, to a thousandth, for the
 * middle of a text that runs along it; null where the curve is gone or has no length.
 */
export function shareAt(
  document: Document,
  along: Along,
  point: Point,
): number | null {
  const curve = curveOf(document, along);
  return curve
    ? Math.round((nearestLength(curve, point) / curve.total) * 1000) / 1000
    : null;
}

/** The share of a curve, from 0 to 1, nearest to the middle of the box of a text; null for one without a box. */
function middleShare(curve: Curve, text: DrawObject): number | null {
  const box = boxOf(text);
  return (
    box &&
    nearestLength(curve, [box.x + box.width / 2, box.y + box.height / 2]) /
      curve.total
  );
}

/**
 * The changes of where texts along a curve run that a step makes when it moves them:
 * each text along a curve that the step moves, without saying where it runs, goes as far
 * along its curve as the place nearest to its middle went, so that a drag slides it
 * along the curve. The middle of a bent text lies off its place on the curve, so its
 * place alone would move the text on by a little with every drag; and one moved
 * together with its curve stays where it is on it.
 */
export function alongSlides(
  document: Document,
  operations: readonly Operation[],
): Operation[] {
  const moved = new Set<Id>();
  const placed = new Set<Id>();
  for (const operation of operations) {
    if (operation.type === "update-object" && "transform" in operation.patch) {
      moved.add(operation.id);
      if ("along" in operation.patch) {
        placed.add(operation.id);
      }
    }
  }
  return [...moved].flatMap((id): Operation[] => {
    const object = document.objects[id];
    const along = object?.kind === "text" ? object.along : undefined;
    if (!(object && along) || placed.has(id) || moved.has(along.id)) {
      return [];
    }
    const curve = curveOf(document, along);
    const here = curve && middleShare(curve, object);
    // Its outline lay on the artboard itself, without a transform, before the step.
    const before =
      curve &&
      middleShare(curve, { ...object, transform: IDENTITY } as DrawObject);
    if (here === null || before === null) {
      return [];
    }
    const was = along.at ?? 0.5;
    const share = was + here - before;
    // Round a closed curve; an open one ends.
    const on = curve?.closed
      ? share - Math.floor(share)
      : Math.min(1, Math.max(0, share));
    const at = Math.round(on * 1000) / 1000;
    // A move of no more than the rounding of the share leaves it where it is.
    return Math.abs(at - was) < 0.002
      ? []
      : [{ type: "update-object", id, patch: { along: { ...along, at } } }];
  });
}
