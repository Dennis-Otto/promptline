/**
 * Relations between objects, a step of decision 0040 beyond the constraints of one
 * path: an object follows a point on a side of a path, such as a hole that stays at
 * the middle of a side of a panel, its centre where the side is at a share of its
 * length, from its point `side` to the next. After each step the history moves every
 * object that follows to where its side is now, in the same step, so that one undo
 * takes both back. Plain functions, for the window and the chat alike.
 */
import { boxOf } from "./check.ts";
import { nextPoint, pointsOf } from "./constraints.ts";
import { objectIndex } from "./lineage.ts";
import {
  type Centre,
  type Document,
  type DrawObject,
  type Follow,
  type Id,
  MAX_FOLLOW_OFFSET,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Point, parsePath } from "./path-data.ts";

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * A side of an object, in the coordinates of the object: the point at a share of its
 * way, the direction of the way there, and the share, the distance and the distance
 * across of the place on it nearest to a point.
 */
interface Way {
  readonly path: DrawObject;
  place(at: number): Point;
  along(at: number): Point;
  nearest(point: Point): {
    at: number;
    distance: number;
    offset: number | undefined;
  };
}

/** The side that an object follows; null where it is gone. */
function sideOf(document: Document, follow: Follow): Way | null {
  const path = document.objects[follow.id];
  return (
    (path ? waysOf(path) : []).find(({ side }) => side === follow.side)?.way ??
    null
  );
}

/** How far across a way a point is, to the right of it as the screen shows it, y down. */
function across(along: Point, from: Point, point: Point): number {
  const length = Math.hypot(along[0], along[1]) || 1;
  return (
    (along[0] * (point[1] - from[1]) - along[1] * (point[0] - from[0])) / length
  );
}

/** A straight side from one point to another. */
function line(path: DrawObject, a: Point, b: Point): Way {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const squared = dx * dx + dy * dy;
  return {
    path,
    place: (at) => [a[0] + dx * at, a[1] + dy * at],
    along: () => [dx, dy],
    nearest: (point) => {
      const at =
        squared === 0
          ? 0
          : Math.min(
              1,
              Math.max(
                0,
                ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / squared,
              ),
            );
      return {
        at,
        distance: Math.hypot(
          point[0] - (a[0] + dx * at),
          point[1] - (a[1] + dy * at),
        ),
        offset: squared === 0 ? undefined : across([dx, dy], a, point),
      };
    },
  };
}

/**
 * The way round an ellipse, clockwise on the screen from the point on the right of
 * its centre; its share is the share of the turn, so that copies spread along it sit
 * at even angles.
 */
function round(path: DrawObject, rx: number, ry: number): Way {
  const angle = (at: number) => 2 * Math.PI * at;
  const place = (at: number): Point => [
    rx * Math.cos(angle(at)),
    ry * Math.sin(angle(at)),
  ];
  const along = (at: number): Point => [
    -rx * Math.sin(angle(at)),
    ry * Math.cos(angle(at)),
  ];
  return {
    path,
    place,
    along,
    nearest: (point) => {
      const at = nearestOnEllipse(rx, ry, place, point);
      const on = place(at);
      return {
        at,
        distance: Math.hypot(point[0] - on[0], point[1] - on[1]),
        offset: across(along(at), on, point),
      };
    },
  };
}

/** How many places round an ellipse are tried before the best of them is made finer. */
const TRIES = 64;

/**
 * The share of the turn at which an ellipse comes nearest to a point: on a circle where
 * the point lies from the centre, on another ellipse where the line to the point stands
 * upright on it, so that a distance across it leads back to the point.
 */
function nearestOnEllipse(
  rx: number,
  ry: number,
  place: (at: number) => Point,
  point: Point,
): number {
  if (rx === ry) {
    const turn = Math.atan2(point[1], point[0]) / (2 * Math.PI);
    return turn < 0 ? turn + 1 : turn;
  }
  const away = (at: number) => {
    const [x, y] = place(at);
    return Math.hypot(point[0] - x, point[1] - y);
  };
  let best = 0;
  let least = away(0);
  const look = (at: number) => {
    const far = away(at);
    if (far < least) {
      best = at;
      least = far;
      return true;
    }
    return false;
  };
  for (let at = 1; at < TRIES; at += 1) {
    look(at / TRIES);
  }
  // Half a step either way, then half of that, down to less than a millionth of a turn.
  for (let step = 0.5 / TRIES; step > 1e-7; ) {
    if (!(look(best - step) || look(best + step))) {
      step /= 2;
    }
  }
  return best < 0 ? best + 1 : best;
}

/**
 * The sides of an object by their numbers: those of a path, the four of a rectangle
 * clockwise from its top, its rounded corners left out, and the one way round an
 * ellipse; none for others.
 */
function waysOf(object: DrawObject): { side: number; way: Way }[] {
  if (object.kind === "ellipse") {
    return [{ side: 0, way: round(object, object.radiusX, object.radiusY) }];
  }
  let points: Point[];
  let next: (side: number) => number | null;
  if (object.kind === "rect") {
    const { width, height } = object;
    points = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    next = (side) => (side + 1) % 4;
  } else {
    const parts = object.kind === "path" ? parsePath(object.d) : null;
    if (!parts) {
      return [];
    }
    points = pointsOf(parts);
    next = (side) => nextPoint(parts, side);
  }
  return points.flatMap((start, side) => {
    const to = next(side);
    return to === null
      ? []
      : [{ side, way: line(object, start, points[to] as Point) }];
  });
}

/** An angle in degrees from -180 up to 180. */
const normal = (degrees: number) =>
  ((((degrees + 180) % 360) + 360) % 360) - 180;

/** The way of a side on the artboard at a share of it, in degrees, as the screen shows it with y down. */
function sideAngle(side: Way, at: number): number {
  const [m0, m1, m2, m3] = side.path.transform;
  const [x, y] = side.along(at);
  return (Math.atan2(m1 * x + m3 * y, m0 * x + m2 * y) * 180) / Math.PI;
}

/** The angle of an object on the artboard, in degrees, from its transform. */
const angleOf = (transform: readonly number[]) =>
  (Math.atan2(transform[1] as number, transform[0] as number) * 180) / Math.PI;

/**
 * The angle between an object with a transform and the way of the side that it
 * follows, in degrees, rounded to a hundredth; null where the side is gone.
 */
export function turnOf(
  document: Document,
  follow: Follow,
  transform: readonly number[],
): number | null {
  const side = sideOf(document, follow);
  return side
    ? Math.round(
        normal(angleOf(transform) - sideAngle(side, follow.at)) * 100,
      ) /
        100 +
        0
    : null;
}

/** Where on the artboard an object that follows has its centre; null where its side is gone. */
export function followPoint(document: Document, follow: Follow): Point | null {
  const side = sideOf(document, follow);
  if (!side) {
    return null;
  }
  // Across the side by its distance, to the right of the way as the screen shows it,
  // y down: inside a path drawn clockwise, as a rectangle and an ellipse are.
  const { path } = side;
  const [px, py] = side.place(follow.at);
  const [tx, ty] = side.along(follow.at);
  const length = Math.hypot(tx, ty) || 1;
  const offset = follow.offset ?? 0;
  const [x, y] = [px - (ty / length) * offset, py + (tx / length) * offset];
  const [m0, m1, m2, m3, m4, m5] = path.transform;
  return [m0 * x + m2 * y + m4, m1 * x + m3 * y + m5];
}

/** The centre of the box of an object on the artboard; null for one without a box. */
function middleOf(object: DrawObject): Point | null {
  const box = boxOf(object);
  return box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
}

/**
 * Where on the artboard an object that keeps its centre on another has it: the centre
 * of the other, moved by its distance; null where the other is gone or has no box.
 */
export function centrePoint(document: Document, centre: Centre): Point | null {
  const other = document.objects[centre.id];
  const middle = other ? middleOf(other) : null;
  return middle
    ? [middle[0] + (centre.dx ?? 0), middle[1] + (centre.dy ?? 0)]
    : null;
}

/**
 * The moves that bring every object that follows a side to where the side is now,
 * and every one that keeps its centre on another to the centre of the other:
 * its box centred on the point; none for one that is there, or whose side is gone.
 */
export function followOperations(document: Document): Operation[] {
  // Each step asks, and most objects follow nothing: only those that follow are looked at.
  const operations: Operation[] = [];
  for (const id of followers(document.objects)) {
    if (!inRing(document, id)) {
      operations.push(
        ...followMove(document, document.objects[id] as DrawObject),
      );
    }
  }
  return operations;
}

/**
 * Whether an object follows itself through others, such as two that each keep their
 * centre on the other. None of them has a place to go to: each stays where it was put,
 * where they moved on together at every step, whatever it changed.
 */
function inRing(document: Document, id: Id): boolean {
  const seen = new Set<Id>();
  for (let at: Id | undefined = id; at !== undefined && !seen.has(at); ) {
    seen.add(at);
    const object: DrawObject | undefined = document.objects[at];
    at = object?.follows?.id ?? object?.centres?.id;
    if (at === id) {
      return true;
    }
  }
  return false;
}

/** The ids of the objects that follow a side or keep their centre on another. */
const followers = objectIndex((object) =>
  Boolean(object.follows || object.centres),
);

/** The move that brings an object that follows or keeps its centre to where it belongs, if any. */
function followMove(document: Document, object: DrawObject): Operation[] {
  const follows = object.follows;
  // Only an object that follows a side or keeps its centre on another comes here.
  const target = follows
    ? followPoint(document, follows)
    : centrePoint(document, object.centres as Centre);
  // One that turns with its side first takes the angle of the side and its own.
  const turned =
    follows && target
      ? turnedTransform(document, object, follows)
      : target && object.transform;
  const box = turned
    ? boxOf({ ...object, transform: turned } as DrawObject)
    : null;
  if (!(target && turned && box)) {
    return [];
  }
  const dx = target[0] - (box.x + box.width / 2);
  const dy = target[1] - (box.y + box.height / 2);
  const [a, b, c, d, e, f] = turned;
  const [x, y] = [tidy(e + dx), tidy(f + dy)];
  // There already, as near as the numbers of a place are kept: a third of a mm is never
  // reached to the last digit, and moving to the same number at each step would make
  // each object that follows a new one, whatever the step changed.
  if (
    turned === object.transform &&
    ((x === e && y === f) || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6))
  ) {
    return [];
  }
  return [
    {
      type: "update-object",
      id: object.id,
      patch: { transform: [a, b, c, d, x, y] },
    },
  ];
}

/**
 * Where on its own side an object that follows would be with its centre at a point on
 * the artboard: the share of the side nearest to the point, from 0 to 1, and how far
 * across the side the point is, positive inside a path drawn clockwise; null where
 * the side is gone or the transform of the path can't be turned back.
 */
export function slideFollow(
  document: Document,
  follow: Follow,
  point: Point,
): Follow | null {
  const side = sideOf(document, follow);
  const local = side ? toPath(side.path, point) : null;
  if (!(side && local)) {
    return null;
  }
  const nearest = side.nearest(local);
  if (nearest.offset === undefined) {
    return { ...follow, at: 0 };
  }
  const offset = Math.round(nearest.offset * 100) / 100 + 0;
  const { offset: _, ...rest } = follow;
  return {
    ...rest,
    at: Math.round(nearest.at * 1000) / 1000,
    ...(offset ? { offset } : {}),
  };
}

/**
 * The changes of what the objects follow that a step makes when it moves them: each
 * object that follows and that the step moves without saying what it follows slides
 * along its side to where its centre is now, so that a drag on the canvas or a move
 * by an agent takes it along the side instead of back to where it was.
 */
export function slideOperations(
  document: Document,
  operations: readonly Operation[],
): Operation[] {
  const moved = new Set(
    operations.flatMap((operation) =>
      operation.type === "update-object" &&
      "transform" in operation.patch &&
      !("follows" in operation.patch) &&
      !("centres" in operation.patch)
        ? [operation.id]
        : [],
    ),
  );
  return [...moved].flatMap((id): Operation[] => {
    const object = document.objects[id];
    const centres = object?.centres;
    if (centres) {
      return centreSlide(document, object as DrawObject, centres);
    }
    const follows = object?.follows;
    const box = follows ? boxOf(object as DrawObject) : null;
    if (!(follows && box)) {
      return [];
    }
    const placed = slideFollow(document, follows, [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    // One that turns with its side keeps the angle to it that the step gave it.
    const slid =
      placed && follows.turn !== undefined
        ? {
            ...placed,
            turn: turnOf(
              document,
              follows,
              (object as DrawObject).transform,
            ) as number,
          }
        : placed;
    return slid &&
      (slid.at !== follows.at ||
        slid.offset !== follows.offset ||
        slid.turn !== follows.turn)
      ? [{ type: "update-object", id, patch: { follows: slid } }]
      : [];
  });
}

/**
 * The distance from the centre of the other object that a step gave an object that
 * keeps its centre on it, where the step moved it; none where it stays, or the other
 * is gone.
 */
function centreSlide(
  document: Document,
  object: DrawObject,
  centres: Centre,
): Operation[] {
  const other = document.objects[centres.id];
  const there = other ? middleOf(other) : null;
  const here = middleOf(object);
  if (!(there && here)) {
    return [];
  }
  const round = (value: number) => Math.round(value * 100) / 100 + 0;
  const [dx, dy] = [round(here[0] - there[0]), round(here[1] - there[1])];
  return dx === (centres.dx ?? 0) && dy === (centres.dy ?? 0)
    ? []
    : [
        {
          type: "update-object",
          id: object.id,
          patch: {
            centres: {
              id: centres.id,
              ...(dx ? { dx } : {}),
              ...(dy ? { dy } : {}),
            },
          },
        },
      ];
}

/** A point on the artboard in the coordinates of a path; null where its transform can't be turned back. */
function toPath(path: DrawObject, point: Point): Point | null {
  const [a, b, c, d, e, f] = path.transform;
  const det = a * d - b * c;
  if (det === 0) {
    return null;
  }
  const [x, y] = [point[0] - e, point[1] - f];
  return [(d * x - c * y) / det, (a * y - b * x) / det];
}

/**
 * The transform of an object that follows, turned on the artboard to the angle of
 * its side and its own; the same transform for one that keeps its own angle, or that
 * has it.
 */
function turnedTransform(
  document: Document,
  object: DrawObject,
  follow: Follow,
): readonly [number, number, number, number, number, number] {
  const side = sideOf(document, follow) as NonNullable<
    ReturnType<typeof sideOf>
  >;
  const by =
    follow.turn === undefined
      ? 0
      : normal(
          sideAngle(side, follow.at) + follow.turn - angleOf(object.transform),
        );
  if (Math.abs(by) < 1e-6) {
    return object.transform;
  }
  const [cos, sin] = [
    Math.cos((by * Math.PI) / 180),
    Math.sin((by * Math.PI) / 180),
  ];
  const [a, b, c, d, e, f] = object.transform;
  return [
    cos * a - sin * b,
    sin * a + cos * b,
    cos * c - sin * d,
    sin * c + cos * d,
    e,
    f,
  ];
}

/**
 * The side of a path nearest to a point on the artboard, and the share of its length
 * where the point is nearest to it, from 0 to 1; null for a path without sides or
 * whose transform can't be turned back.
 */
export function nearestSide(
  path: DrawObject,
  point: Point,
): { side: number; at: number; distance: number } | null {
  const local = toPath(path, point);
  if (!local) {
    return null;
  }
  let best: { side: number; at: number; distance: number } | null = null;
  for (const { side, way } of waysOf(path)) {
    const { at, distance } = way.nearest(local);
    if (!best || distance < best.distance) {
      best = { side, at: Math.round(at * 1000) / 1000, distance };
    }
  }
  return best;
}

/**
 * The steps that keep the objects which follow a side of a path in their places once
 * the path has other points, as with its corners rounded: a side goes by the number of
 * its first point, and with four more points before it, a slot at the bottom edge of a
 * panel sat in its right one. Each follows the side now nearest to its place, at the same
 * distance across it; one whose side is further than `reach` in mm from all of them,
 * as it went, follows none any more and stays where it lies.
 */
export function followedAnew(
  document: Document,
  id: DrawObject["id"],
  changed: Pick<DrawObject & { kind: "path" }, "d" | "transform">,
  reach: number,
): Operation[] {
  const before = document.objects[id] as DrawObject;
  const path = { ...before, ...changed } as DrawObject;
  const ways = waysOf(path);
  // How many mm a unit of the path is, below 0 where it is mirrored: the distance across
  // a side is in its units, and to the right of its way.
  const scaleOf = ({ transform: [a, b, c, d] }: DrawObject) => {
    const area = a * d - b * c;
    return Math.sign(area) * Math.sqrt(Math.abs(area));
  };
  const scale = scaleOf(path);
  return followers(document.objects).flatMap((other): Operation[] => {
    const { follows } = document.objects[other] as DrawObject;
    if (follows?.id !== id) {
      return [];
    }
    const { offset = 0, ...on } = follows;
    const place = followPoint(document, on);
    const local = place && toPath(path, place);
    if (!local) {
      return [];
    }
    const across = tidy((offset * scaleOf(before)) / scale);
    let best: { side: number; at: number; distance: number } | null = null;
    for (const { side, way } of ways) {
      const near = way.nearest(local);
      if (!best || near.distance < best.distance) {
        best = { side, at: near.at, distance: near.distance };
      }
    }
    const kept =
      best && best.distance * Math.abs(scale) <= reach
        ? {
            ...on,
            side: best.side,
            at: Math.round(best.at * 1e6) / 1e6,
            ...(across === 0 ? {} : { offset: across }),
          }
        : undefined;
    return [{ type: "update-object", id: other, patch: { follows: kept } }];
  });
}

/**
 * What an object follows with one of its numbers typed anew: the share of the side in
 * percent, from 0 to 100, the distance across it in mm, at most MAX_FOLLOW_OFFSET either
 * way, where 0 keeps the centre on the side, or the angle to it in degrees, at most 360 either
 * way, where none keeps its own angle; null for a number out of its range or none.
 */
export function followWith(
  follow: Follow,
  field: "at" | "offset" | "turn",
  value: number | null,
): Follow | null {
  if (field === "turn" && value === null) {
    const { turn: _, ...free } = follow;
    return free;
  }
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  if (field === "turn") {
    return Math.abs(value) <= 360
      ? { ...follow, turn: Math.round(normal(value) * 100) / 100 + 0 }
      : null;
  }
  if (field === "at") {
    return value >= 0 && value <= 100
      ? { ...follow, at: Math.round(value * 10) / 1000 }
      : null;
  }
  const { offset: _, ...rest } = follow;
  const offset = Math.round(value * 100) / 100 + 0;
  return Math.abs(offset) <= MAX_FOLLOW_OFFSET
    ? { ...rest, ...(offset ? { offset } : {}) }
    : null;
}
