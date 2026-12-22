/**
 * Where the camera of a step of an assembly guide looks, as decision 0384 says: at the
 * parts that the step adds, from where they show best, as a guide to assembling
 * furniture shows each step. The parts are their boxes in the world, as SolidCraft
 * measures them in the pose of the view; a ray from each piece of a face of the new
 * parts toward the camera finds the parts in front of it. Where walls hide the new
 * parts from every side, such as a lock inside a box, the camera looks through those
 * walls, which the view shows see-through, as a look inside. The camera comes close to
 * the new parts, with what lies round them, and the new parts get an outline in the
 * picture, so that a step says at a glance what it adds.
 *
 * Plain functions, so that the views and the tests aim alike.
 */
import type { Vector } from "../document/assembly.ts";
import { ISO_PITCH, PIXEL_CHANGE } from "./views.ts";

/** A box in the world, in mm, as SolidCraft measures a body. */
export interface WorldBox {
  readonly min: Vector;
  readonly max: Vector;
}

/** Where the camera of a view looks: its heading and pitch, at what, how far round it, and what shows see-through. */
export interface Aim {
  /** The heading and the pitch of the camera, in radians, as SolidCraft takes them. */
  readonly yaw: number;
  readonly pitch: number;
  /** The middle of what the view shows, in mm. */
  readonly target: Vector;
  /** How far round the target the view shows, in mm: half the diagonal of what it frames. */
  readonly radius: number;
  /** The other parts that hide the new ones, by their place in the list of others, shown see-through. */
  readonly through: readonly number[];
}

/** The headings that the camera takes: every eighth of a turn, from the front first. */
const HEADINGS = [0, -1, 1, -2, 2, -3, 3, 4].map(
  (step) => (step * Math.PI) / 4,
);

/** The pitches that it takes: from a little below, level, as the isometric view, and high; and from straight above. */
const PITCHES = [-Math.PI / 6, Math.PI / 18, ISO_PITCH, Math.PI / 3];

/**
 * How square to the camera a face must stand to count whole: a face seen at a slant
 * shows as well as one seen square on, as a guide wants it, so that the camera looks at
 * the corner of a lid rather than straight down on it.
 */
export const FULL_FACING = 0.5;

/** How much a piece of a face counts where it shows only through a part, against where it shows plainly. */
export const THROUGH_SHARE = 0.5;

/** The share of the new parts that others may hide before the view shows them see-through. */
export const HIDDEN_SHARE = 0.15;

/** The share that a part must hide alone to show see-through. */
export const HIDING_SHARE = 0.05;

/** How much the view shows round the new parts: a share of their own size, and at least a share of the whole. */
export const ROUND_SHARE = 0.6;
export const WHOLE_SHARE = 0.15;

/** How far into a box a ray must go to count as hidden by it, in mm, as parts touch each other. */
const TOUCH = 0.5;

/** How far before a face another part lies against it, in mm, so that the face never shows. */
const AGAINST = 1;

/** The pieces of each face along each side. */
const PIECES = 4;

/**
 * The direction from what the camera looks at toward the camera, for a heading and a
 * pitch: a heading of 0 looks along +y, from the front; a pitch above 0 from above.
 */
export function eyeOf(yaw: number, pitch: number): Vector {
  return [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
    Math.sin(pitch),
  ];
}

/** Whether a ray from a point along a direction runs through a box, the box shrunk by where parts touch. */
export function rayHits(from: Vector, toward: Vector, box: WorldBox): boolean {
  let near = 0;
  let far = Number.POSITIVE_INFINITY;
  for (const axis of [0, 1, 2] as const) {
    const low = box.min[axis] + TOUCH;
    const high = box.max[axis] - TOUCH;
    const start = from[axis];
    const step = toward[axis];
    if (Math.abs(step) < 1e-9) {
      if (start <= low || start >= high) {
        return false;
      }
      continue;
    }
    const one = (low - start) / step;
    const two = (high - start) / step;
    near = Math.max(near, Math.min(one, two));
    far = Math.min(far, Math.max(one, two));
  }
  return far > near && far > 1e-6;
}

/** A piece of a face of a part: its middle, the normal of its face, and its area. */
export interface Piece {
  readonly at: Vector;
  readonly normal: Vector;
  readonly area: number;
}

/** The pieces of the six faces of a box, each face cut into a grid. */
function pieces(box: WorldBox): Piece[] {
  const size = [0, 1, 2].map(
    (axis) => (box.max[axis] as number) - (box.min[axis] as number),
  );
  const all: Piece[] = [];
  for (const axis of [0, 1, 2]) {
    const [one, two] = [0, 1, 2].filter((other) => other !== axis) as [
      number,
      number,
    ];
    const area =
      ((size[one] as number) * (size[two] as number)) / (PIECES * PIECES);
    for (const side of [-1, 1]) {
      const normal = [0, 0, 0];
      normal[axis] = side;
      for (let a = 0; a < PIECES; a += 1) {
        for (let b = 0; b < PIECES; b += 1) {
          const at = [0, 0, 0];
          at[axis] = (side < 0 ? box.min[axis] : box.max[axis]) as number;
          at[one] =
            (box.min[one] as number) +
            ((a + 0.5) * (size[one] as number)) / PIECES;
          at[two] =
            (box.min[two] as number) +
            ((b + 0.5) * (size[two] as number)) / PIECES;
          all.push({
            at: at as unknown as Vector,
            normal: normal as unknown as Vector,
            area,
          });
        }
      }
    }
  }
  return all;
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** The box round boxes. */
export function unionOf(boxes: readonly WorldBox[]): WorldBox {
  const pick = (
    side: "min" | "max",
    axis: 0 | 1 | 2,
    choose: (...values: number[]) => number,
  ) => choose(...boxes.map((box) => box[side][axis]));
  return {
    min: [
      pick("min", 0, Math.min),
      pick("min", 1, Math.min),
      pick("min", 2, Math.min),
    ],
    max: [
      pick("max", 0, Math.max),
      pick("max", 1, Math.max),
      pick("max", 2, Math.max),
    ],
  };
}

/** Half the diagonal of a box. */
export function radiusOf(box: WorldBox): number {
  return (
    Math.hypot(
      box.max[0] - box.min[0],
      box.max[1] - box.min[1],
      box.max[2] - box.min[2],
    ) / 2
  );
}

/**
 * How a direction suits a guide, beside what it shows: from a corner above, as the
 * isometric view, best; straight above or from below least; the front a little before
 * the back.
 */
function liking(yaw: number, pitch: number): number {
  const byPitch =
    pitch === ISO_PITCH
      ? 1.3
      : pitch === Math.PI / 2
        ? 0.8
        : pitch < 0
          ? 0.75
          : pitch > ISO_PITCH
            ? 1.1
            : 0.95;
  const corner = Math.abs(Math.sin(2 * yaw)) > 0.5 ? 0.1 : 0;
  return byPitch + corner + 0.05 * Math.cos(yaw);
}

/** Whether a point lies within a box. */
function within(point: Vector, box: WorldBox): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (point[axis] as number) > (box.min[axis] as number) &&
      (point[axis] as number) < (box.max[axis] as number),
  );
}

/**
 * The parts more closely than their boxes, where the caller knows their shapes, as the
 * plates of Promptline's own pictures (plates.ts): the pieces of the faces of the new
 * parts, and whether a line of sight passes through another part, by its place among
 * the others, or a point lies in it. Holes, cut-outs and the air round a shape hide
 * nothing.
 */
export interface Closer {
  readonly pieces: readonly Piece[];
  hits(other: number, from: Vector, toward: Vector): boolean;
  holds(other: number, point: Vector): boolean;
}

/**
 * Whether another part lies against a piece of a face, as a lock against the wall that
 * holds it: such a piece shows from nowhere, not even through the part.
 */
function covered(
  piece: Piece,
  others: readonly WorldBox[],
  closer: Closer | null,
): boolean {
  const before: Vector = [
    piece.at[0] + piece.normal[0] * AGAINST,
    piece.at[1] + piece.normal[1] * AGAINST,
    piece.at[2] + piece.normal[2] * AGAINST,
  ];
  return others.some(
    (box, at) =>
      within(before, box) && (closer === null || closer.holds(at, before)),
  );
}

/** How many cells a box of the grid of a direction takes at most; a larger one is looked at for every piece. */
const SIGHT_CELLS = 64;

/**
 * The other parts that a line toward the eye may meet from a point, by their places: the
 * boxes seen along the eye, each as the rectangle round its corners on a plane across
 * it, in a grid of cells, so that a piece looks only at the few boxes in front of or
 * behind it, not at all of them. Any box that the line meets is among them.
 */
function sightGrid(
  others: readonly WorldBox[],
  eye: Vector,
): (point: Vector) => readonly number[] {
  // Two directions across the eye.
  const helper: Vector = Math.abs(eye[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cross = (a: Vector, b: Vector): Vector => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const u = cross(eye, helper);
  const v = cross(eye, u);
  const rectangles = others.map((box) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let bits = 0; bits < 8; bits += 1) {
      const corner: Vector = [
        bits & 1 ? box.max[0] : box.min[0],
        bits & 2 ? box.max[1] : box.min[1],
        bits & 4 ? box.max[2] : box.min[2],
      ];
      xs.push(dot(corner, u));
      ys.push(dot(corner, v));
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  });
  const sides = rectangles
    .map(([x0, y0, x1, y1]) =>
      Math.max(
        (x1 as number) - (x0 as number),
        (y1 as number) - (y0 as number),
      ),
    )
    .sort((a, b) => a - b);
  const cell = Math.max(1, sides[Math.floor(sides.length / 2)] ?? 1);
  const cells = new Map<string, number[]>();
  const wide: number[] = [];
  rectangles.forEach(([x0, y0, x1, y1], at) => {
    const [i0, j0, i1, j1] = [x0, y0, x1, y1].map((value) =>
      Math.floor((value as number) / cell),
    ) as [number, number, number, number];
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > SIGHT_CELLS) {
      wide.push(at);
      return;
    }
    for (let i = i0; i <= i1; i += 1) {
      for (let j = j0; j <= j1; j += 1) {
        const key = `${i} ${j}`;
        const list = cells.get(key);
        if (list) {
          list.push(at);
        } else {
          cells.set(key, [at]);
        }
      }
    }
  });
  return (point) => {
    const key = `${Math.floor(dot(point, u) / cell)} ${Math.floor(dot(point, v) / cell)}`;
    return [...wide, ...(cells.get(key) ?? [])];
  };
}

/** How the new parts show from a direction: plainly, at all, and which other parts hide how much. */
function seen(
  all: readonly Piece[],
  others: readonly WorldBox[],
  eye: Vector,
  closer: Closer | null,
): { plain: number; open: number; hiding: Map<number, number> } {
  let plain = 0;
  let open = 0;
  const hiding = new Map<number, number>();
  const near = sightGrid(others, eye);
  for (const piece of all) {
    const facing = dot(piece.normal, eye);
    if (facing <= 0.05) {
      continue;
    }
    const weight = piece.area * Math.min(1, facing / FULL_FACING);
    open += weight;
    let hidden = false;
    for (const at of near(piece.at)) {
      if (
        rayHits(piece.at, eye, others[at] as WorldBox) &&
        (closer === null || closer.hits(at, piece.at, eye))
      ) {
        hidden = true;
        hiding.set(at, (hiding.get(at) ?? 0) + weight);
      }
    }
    if (!hidden) {
      plain += weight;
    }
  }
  return { plain, open, hiding };
}

/**
 * Where the camera looks at new parts among others: from the heading and the pitch
 * where they show best, plainly or through others, or from the one given; the parts
 * that hide much of them see-through; at them with what lies round them, within all
 * that shows. The parts are their boxes, or closer where the caller knows their shapes;
 * `among` holds the headings and pitches to choose from, all of them without it.
 */
export function aimAt(
  focus: readonly WorldBox[],
  others: readonly WorldBox[],
  given: readonly [yaw: number, pitch: number] | null = null,
  closer: Closer | null = null,
  among: readonly (readonly [yaw: number, pitch: number])[] | null = null,
): Aim {
  const whole = closer?.pieces ?? focus.flatMap(pieces);
  const bare = whole.filter((piece) => !covered(piece, others, closer));
  // A part that others cover on every side, as a filler in a frame between two plates,
  // shows through them.
  const all = bare.length > 0 ? bare : whole;
  const directions: readonly (readonly [number, number])[] = given
    ? [given]
    : (among ?? [
        ...PITCHES.flatMap((pitch) =>
          HEADINGS.map((yaw) => [yaw, pitch] as const),
        ),
        [0, Math.PI / 2],
      ]);
  let best: {
    yaw: number;
    pitch: number;
    score: number;
    sight: ReturnType<typeof seen>;
  } | null = null;
  for (const [yaw, pitch] of directions) {
    const sight = seen(all, others, eyeOf(yaw, pitch), closer);
    const score =
      (sight.plain + THROUGH_SHARE * (sight.open - sight.plain)) *
      liking(yaw, pitch);
    if (!best || score > best.score + 1e-9) {
      best = { yaw, pitch, score, sight };
    }
  }
  const { yaw, pitch, sight } = best as NonNullable<typeof best>;
  const hidden = sight.open - sight.plain;
  const through =
    hidden > HIDDEN_SHARE * sight.open
      ? [...sight.hiding.entries()]
          .filter(([, weight]) => weight > HIDING_SHARE * sight.open)
          .map(([at]) => at)
          .sort((a, b) => a - b)
      : [];
  // What the view frames: the new parts with what lies round them, within all that shows.
  const everything = unionOf([...focus, ...others]);
  const own = unionOf(focus);
  const room = Math.max(
    ROUND_SHARE * radiusOf(own) * 2,
    WHOLE_SHARE * radiusOf(everything) * 2,
  );
  const framed: WorldBox = {
    min: [0, 1, 2].map((axis) =>
      Math.max(
        everything.min[axis] as number,
        (own.min[axis] as number) - room,
      ),
    ) as unknown as Vector,
    max: [0, 1, 2].map((axis) =>
      Math.min(
        everything.max[axis] as number,
        (own.max[axis] as number) + room,
      ),
    ) as unknown as Vector,
  };
  return {
    yaw,
    pitch,
    target: [0, 1, 2].map(
      (axis) =>
        ((framed.min[axis] as number) + (framed.max[axis] as number)) / 2,
    ) as unknown as Vector,
    radius: radiusOf(framed),
    through,
  };
}

/** The colour of the outline of the new parts, blue, green and red, as Promptline's accent. */
export const OUTLINE_BGR = [255, 132, 10] as const;

/** How wide the outline is, in pixels. */
export const OUTLINE_PIXELS = 3;

/** A mask grown by a number of pixels each way, as a square. */
function grown(
  mask: Uint8Array,
  width: number,
  height: number,
  by: number,
): Uint8Array {
  const across = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (
        let at = Math.max(0, x - by);
        at <= Math.min(width - 1, x + by);
        at += 1
      ) {
        if (mask[y * width + at]) {
          across[y * width + x] = 1;
          break;
        }
      }
    }
  }
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (
        let at = Math.max(0, y - by);
        at <= Math.min(height - 1, y + by);
        at += 1
      ) {
        if (across[at * width + x]) {
          out[y * width + x] = 1;
          break;
        }
      }
    }
  }
  return out;
}

/** A mask with its holes filled: what the edge of the picture can't reach round it. */
function filled(mask: Uint8Array, width: number, height: number): Uint8Array {
  const outside = new Uint8Array(mask.length);
  const queue: number[] = [];
  const reach = (at: number) => {
    if (!mask[at] && !outside[at]) {
      outside[at] = 1;
      queue.push(at);
    }
  };
  for (let x = 0; x < width; x += 1) {
    reach(x);
    reach((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    reach(y * width);
    reach(y * width + width - 1);
  }
  while (queue.length > 0) {
    const at = queue.pop() as number;
    const x = at % width;
    if (x > 0) reach(at - 1);
    if (x < width - 1) reach(at + 1);
    if (at >= width) reach(at - width);
    if (at < (height - 1) * width) reach(at + width);
  }
  return outside.map((value) => 1 - value);
}

/**
 * A picture with an outline round the new parts: where a picture of them alone differs
 * from one of nothing, without specks of a pixel and with its holes filled, the pixels
 * just outside that drawn in the colour of the outline, so that only the edge of the
 * parts shows it. The pictures are pixels of four bytes, blue, green, red and alpha,
 * all of a size.
 */
export function outlined(
  picture: Uint8Array,
  alone: Uint8Array,
  nothing: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let at = 0; at < mask.length; at += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      if (
        Math.abs(
          (alone[at * 4 + channel] as number) -
            (nothing[at * 4 + channel] as number),
        ) > PIXEL_CHANGE
      ) {
        mask[at] = 1;
        break;
      }
    }
  }
  // Without specks: what a pixel's grid of nine holds whole, grown back.
  const inner = grown(
    mask.map((value) => 1 - value),
    width,
    height,
    1,
  ).map((value) => 1 - value);
  const kept = filled(grown(inner, width, height, 1), width, height);
  const ring = grown(kept, width, height, OUTLINE_PIXELS);
  const out = new Uint8Array(picture);
  for (let at = 0; at < mask.length; at += 1) {
    if (ring[at] && !kept[at]) {
      out.set([...OUTLINE_BGR, 255], at * 4);
    }
  }
  return out;
}
