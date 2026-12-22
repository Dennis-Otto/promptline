/**
 * The test cross, which aligns the camera with the laser: crosses that the laser
 * scores where the document puts them, then looks for in a photo of the bed. Each
 * cross is found near where it should be as the point whose two lines are darker than
 * the square around them; how far the crosses found lie from where they belong gives
 * the camera's offset, and how far they spread from the point below the camera, the
 * true height of the surface, as a photo made straight for another height spreads its
 * points from there. Plain functions on pixels, so that the tests run them.
 */
import {
  DEFAULT_STYLE,
  type Document,
  type Id,
  newId,
} from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import type { Point, Rgba } from "./lens.ts";

/** Where the crosses lie on the bed of the X1, in mm: near its corners, and in its middle. */
export const CROSSES: readonly Point[] = [
  [60, 50],
  [555, 50],
  [307.5, 160],
  [60, 270],
  [555, 270],
];
/** Half the length of a cross's line, in mm. */
export const ARM = 8;
/** How far from where it belongs a cross is looked for, in mm. */
export const REACH = 20;
/** How much darker than around them a cross's lines are, at least, in grey from 0 to 255. */
const CONTRAST = 12;

/** The path data of crosses, each a line across and one down. */
export function crossPath(
  points: readonly Point[] = CROSSES,
  arm: number = ARM,
): string {
  const at = (value: number) => Math.round(value * 1000) / 1000;
  return points
    .map(
      ([x, y]) =>
        `M${at(x - arm)} ${at(y)} L${at(x + arm)} ${at(y)} M${at(x)} ${at(y - arm)} L${at(x)} ${at(y + arm)}`,
    )
    .join(" ");
}

/**
 * Where a cross appears near a point, on a straight photo whose corner lies at a
 * place in mm, at a scale in pixels per mm; null where none stands out.
 */
export function crossNear(
  photo: Rgba,
  scale: number,
  corner: Point,
  expected: Point,
  reach: number = REACH,
): Point | null {
  const { width, height, data } = photo;
  const arm = Math.max(2, Math.round(ARM * scale));
  const [cx, cy] = [
    (expected[0] - corner[0]) * scale,
    (expected[1] - corner[1]) * scale,
  ];
  const span = Math.round(reach * scale);
  // The part of the photo that the search and the arms reach.
  const left = Math.max(0, Math.floor(cx - span - arm));
  const top = Math.max(0, Math.floor(cy - span - arm));
  const right = Math.min(width, Math.ceil(cx + span + arm + 1));
  const bottom = Math.min(height, Math.ceil(cy + span + arm + 1));
  const [w, h] = [right - left, bottom - top];
  if (w <= 2 * arm || h <= 2 * arm) {
    return null;
  }
  // Sums of the grey along rows, along columns, and over areas.
  const rows = new Float64Array(h * (w + 1));
  const columns = new Float64Array((h + 1) * w);
  const areas = new Float64Array((h + 1) * (w + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      const at = ((top + y) * width + left + x) * 4;
      const grey =
        ((data[at] as number) +
          (data[at + 1] as number) +
          (data[at + 2] as number)) /
        3;
      row += grey;
      rows[y * (w + 1) + x + 1] = row;
      columns[(y + 1) * w + x] = (columns[y * w + x] as number) + grey;
      areas[(y + 1) * (w + 1) + x + 1] =
        (areas[y * (w + 1) + x + 1] as number) + row;
    }
  }
  let best: { x: number; y: number; score: number } | null = null;
  const fromX = Math.max(arm, Math.round(cx - span) - left);
  const toX = Math.min(w - arm - 1, Math.round(cx + span) - left);
  const fromY = Math.max(arm, Math.round(cy - span) - top);
  const toY = Math.min(h - arm - 1, Math.round(cy + span) - top);
  const length = 2 * arm + 1;
  for (let y = fromY; y <= toY; y += 1) {
    for (let x = fromX; x <= toX; x += 1) {
      const across =
        (rows[y * (w + 1) + x + arm + 1] as number) -
        (rows[y * (w + 1) + x - arm] as number);
      const down =
        (columns[(y + arm + 1) * w + x] as number) -
        (columns[(y - arm) * w + x] as number);
      const area =
        (areas[(y + arm + 1) * (w + 1) + x + arm + 1] as number) -
        (areas[(y - arm) * (w + 1) + x + arm + 1] as number) -
        (areas[(y + arm + 1) * (w + 1) + x - arm] as number) +
        (areas[(y - arm) * (w + 1) + x - arm] as number);
      const lines = (across + down) / (2 * length);
      const around =
        (area - across - down) / (length * length - 2 * length + 1);
      const score = around - lines;
      if (!best || score > best.score) {
        best = { x, y, score };
      }
    }
  }
  return best && best.score >= CONTRAST
    ? [
        corner[0] + (left + best.x + 0.5) / scale,
        corner[1] + (top + best.y + 0.5) / scale,
      ]
    : null;
}

/** How the crosses found lie to where they belong: spread from a point by a scale, and shifted. */
export interface Fit {
  readonly scale: number;
  readonly shift: Point;
}

/**
 * The fit of found − centre = scale · (expected − centre) + shift by least squares;
 * with one cross, or crosses all in one place, the shift alone.
 */
export function fitted(
  expected: readonly Point[],
  found: readonly Point[],
  centre: Point,
): Fit {
  const count = Math.min(expected.length, found.length);
  if (count === 0) {
    return { scale: 1, shift: [0, 0] };
  }
  const ex = expected
    .slice(0, count)
    .map(([x, y]): Point => [x - centre[0], y - centre[1]]);
  const fx = found
    .slice(0, count)
    .map(([x, y]): Point => [x - centre[0], y - centre[1]]);
  const mean = (points: Point[]): Point => [
    points.reduce((sum, [x]) => sum + x, 0) / count,
    points.reduce((sum, [, y]) => sum + y, 0) / count,
  ];
  const [emx, emy] = mean(ex);
  const [fmx, fmy] = mean(fx);
  let [cross, square] = [0, 0];
  ex.forEach(([x, y], at) => {
    const [px, py] = fx[at] as Point;
    cross += (px - fmx) * (x - emx) + (py - fmy) * (y - emy);
    square += (x - emx) ** 2 + (y - emy) ** 2;
  });
  const scale = square > 1e-9 ? cross / square : 1;
  return { scale, shift: [fmx - scale * emx, fmy - scale * emy] };
}

/** How far a cross may lie from where the others put it, in mm, to agree with them: card bends a little. */
export const AGREE = 3;

/** The fit of the crosses that agree, how many they are, and how far one of them lies from it at most, in mm. */
export interface Agreed {
  readonly fit: Fit;
  readonly count: number;
  readonly off: number;
}

/**
 * The fit of the crosses that agree with each other within AGREE, the most of them, and
 * of as many those that agree best: beside a small piece of card, crossNear takes lines of
 * the honeycomb for a cross up to REACH off, which one fit of all would follow. Null where
 * no more than half of them agree, as nothing then says which are right.
 */
export function agreeing(
  expected: readonly Point[],
  found: readonly Point[],
  centre: Point,
): Agreed | null {
  const all = Math.min(expected.length, found.length);
  let best: Agreed | null = null;
  // Each choice of the crosses, a bit for each; they are five at most.
  for (let chosen = 1; chosen < 2 ** all; chosen += 1) {
    const of = (points: readonly Point[]) =>
      points.filter((_, at) => at < all && chosen & (1 << at));
    const [from, to] = [of(expected), of(found)];
    const count = from.length;
    if (count * 2 <= all || count < (best?.count ?? 0)) {
      continue;
    }
    const fit = fitted(from, to, centre);
    const off = Math.max(
      ...from.map(([x, y], at) => {
        const [fx, fy] = to[at] as Point;
        return Math.hypot(
          fx - centre[0] - fit.scale * (x - centre[0]) - fit.shift[0],
          fy - centre[1] - fit.scale * (y - centre[1]) - fit.shift[1],
        );
      }),
    );
    if (
      off <= AGREE &&
      (best === null || count > best.count || off < best.off)
    ) {
      best = { fit, count, off };
    }
  }
  return best;
}

/**
 * The step that adds the test cross: a layer of its own that scores the crosses
 * lightly, at their places on the bed, which xTool Studio keeps when it scores them.
 */
export function testCrossEdit(document: Document): {
  label: string;
  operations: Operation[];
  id: Id;
} {
  const layer = newId(document, "layer");
  const withLayer: Document = {
    ...document,
    layers: [
      ...document.layers,
      {
        id: layer,
        name: "",
        visible: true,
        locked: false,
        process: "none",
        objects: [],
      },
    ],
  };
  const id = newId(withLayer, "cross");
  return {
    label: "Add the test cross",
    id,
    operations: [
      {
        type: "add-layer",
        layer: {
          id: layer,
          name: "Test cross",
          visible: true,
          locked: false,
          process: "score",
          laser: { power: 15, speed: 200, passes: 1 },
          objects: [],
        },
        index: document.layers.length,
      },
      {
        type: "add-object",
        layer,
        index: 0,
        object: {
          id,
          name: "Test cross",
          kind: "path",
          d: crossPath(),
          transform: [1, 0, 0, 1, 0, 0],
          style: { ...DEFAULT_STYLE, fill: null, stroke: "#0000ff" },
          process: null,
        },
      },
    ],
  };
}
