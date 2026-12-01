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
import type {
  Along,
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
  const lines = object ? polylines(object) : null;
  const line = (lines ?? []).reduce<{
    points: Point[];
    closed: boolean;
  } | null>(
    (best, each) =>
      !best || each.points.length > best.points.length ? each : best,
    null,
  );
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
 * The changes that put every text along a curve onto its curve as it is now, in the
 * font that `fontOf` gives for its family; none for one that is there, whose curve is
 * gone, or whose font isn't known.
 */
export function alongOperations(
  document: Document,
  fontOf: (family: string) => OutlineFont | null,
): Operation[] {
  return Object.values(document.objects).flatMap((object): Operation[] => {
    const along = object.kind === "text" ? object.along : undefined;
    const curve = along ? curveOf(document, along) : null;
    const font =
      object.kind === "text" && curve ? fontOf(object.fontFamily) : null;
    const d =
      object.kind === "text" && along && curve && font
        ? alongOutline(
            font,
            object.text,
            object.fontSize,
            straightLayout(object),
            curve,
            along,
          )
        : null;
    return d && (d !== (object as TextObject).d || !placedOnArtboard(object))
      ? [
          {
            type: "update-object",
            id: object.id,
            patch: { d, transform: [...IDENTITY] },
          },
        ]
      : [];
  });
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
            patch: { along, d, transform: [...IDENTITY] },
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

/**
 * The changes of where texts along a curve run that a step makes when it moves them:
 * each text along a curve that the step moves, without saying where it runs, takes
 * the place on its curve nearest to where its middle is now, so that a drag slides it
 * along the curve.
 */
export function alongSlides(
  document: Document,
  operations: readonly Operation[],
): Operation[] {
  const moved = new Set(
    operations.flatMap((operation) =>
      operation.type === "update-object" &&
      "transform" in operation.patch &&
      !("along" in operation.patch)
        ? [operation.id]
        : [],
    ),
  );
  return [...moved].flatMap((id): Operation[] => {
    const object = document.objects[id];
    const along = object?.kind === "text" ? object.along : undefined;
    const curve = along ? curveOf(document, along) : null;
    const box = curve ? boxOf(object as DrawObject) : null;
    if (!(along && curve && box)) {
      return [];
    }
    const at =
      Math.round(
        (nearestLength(curve, [box.x + box.width / 2, box.y + box.height / 2]) /
          curve.total) *
          1000,
      ) / 1000;
    // A move of no more than the rounding of the share leaves it where it is.
    return Math.abs(at - (along.at ?? 0.5)) < 0.002
      ? []
      : [{ type: "update-object", id, patch: { along: { ...along, at } } }];
  });
}
