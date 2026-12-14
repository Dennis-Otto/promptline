/**
 * The model taken apart, as an exploded view of a guide to assembling furniture shows
 * it: each part comes off the way that its joints let it go, the way that one takes it
 * off, and none stays where it was. A part comes off along one of the six directions
 * of the world where no other part that is still on lies in its way: the walls of a box
 * outward, its lid up, its bottom down, a divider inside it up once the walls are off,
 * a wing out of the slot in the body of a plane sideways. What comes off first goes
 * farthest, so that what comes off after it stays clear of it. Some part can always go:
 * the one that reaches farthest to a side has nothing in its way to that side.
 *
 * Parts that touch each other make up one thing, such as a box; things that stand
 * apart, such as two boxes side by side, come apart each round its own middle.
 *
 * The parts are their boxes in the world, in mm, where they lie assembled. The views of
 * SolidCraft and Promptline's own 3D view take the same ways (views.ts, model3d).
 *
 * Plain functions, so that both views and the tests take the parts apart alike.
 */
import type { Vector } from "../document/assembly.ts";
import type { WorldBox } from "./aim.ts";

/**
 * How far the part that comes off first goes, as a share of half the longest side of
 * the thing that it belongs to: each part after it a step less, the last one step.
 */
export const APART_REACH = 1.2;

/** How far boxes may touch or reach into each other, in mm, before one is in the way of the other. */
const TOUCH = 0.01;

/** How near boxes lie, in mm, that touch each other as parts of one thing. */
const NEAR = 0.1;

/** The six directions that a part comes off along, the way up first where it could go several ways. */
const WAYS: readonly { readonly axis: 0 | 1 | 2; readonly sign: 1 | -1 }[] = [
  { axis: 2, sign: 1 },
  { axis: 0, sign: 1 },
  { axis: 0, sign: -1 },
  { axis: 1, sign: -1 },
  { axis: 1, sign: 1 },
  { axis: 2, sign: -1 },
];

type Way = (typeof WAYS)[number];

/** Whether two boxes overlap seen along an axis: across both other axes, by more than a touch. */
function overlapAcross(one: WorldBox, other: WorldBox, axis: number): boolean {
  return [0, 1, 2]
    .filter((each) => each !== axis)
    .every(
      (each) =>
        Math.min(one.max[each] as number, other.max[each] as number) -
          Math.max(one.min[each] as number, other.min[each] as number) >
        TOUCH,
    );
}

/** Whether a box lies in the way of another that goes a way: across it, and reaching farther that way. */
function inWay(box: WorldBox, other: WorldBox, way: Way): boolean {
  const reaches =
    way.sign > 0
      ? (other.max[way.axis] as number) > (box.max[way.axis] as number) + TOUCH
      : (other.min[way.axis] as number) < (box.min[way.axis] as number) - TOUCH;
  return reaches && overlapAcross(box, other, way.axis);
}

/** Whether two boxes touch or reach into each other. */
function touch(one: WorldBox, other: WorldBox): boolean {
  return [0, 1, 2].every(
    (axis) =>
      (one.min[axis] as number) <= (other.max[axis] as number) + NEAR &&
      (other.min[axis] as number) <= (one.max[axis] as number) + NEAR,
  );
}

/** The box round some of the boxes. */
function around(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
): WorldBox {
  const each = ids.map((id) => boxes.get(id) as WorldBox);
  const side = (pick: (...values: number[]) => number, end: "min" | "max") =>
    [0, 1, 2].map((axis) =>
      pick(...each.map((box) => box[end][axis] as number)),
    ) as unknown as Vector;
  return { min: side(Math.min, "min"), max: side(Math.max, "max") };
}

/** The middle of a box. */
function middle(box: WorldBox): Vector {
  return [0, 1, 2].map(
    (axis) => ((box.min[axis] as number) + (box.max[axis] as number)) / 2,
  ) as unknown as Vector;
}

/** The things that the parts make up: the parts that touch each other, in turn. */
function thingsOf(boxes: ReadonlyMap<string, WorldBox>): string[][] {
  const left = new Set(boxes.keys());
  const things: string[][] = [];
  for (const first of boxes.keys()) {
    if (!left.has(first)) {
      continue;
    }
    left.delete(first);
    const thing = [first];
    for (let at = 0; at < thing.length; at += 1) {
      const box = boxes.get(thing[at] as string) as WorldBox;
      for (const other of [...left]) {
        if (touch(box, boxes.get(other) as WorldBox)) {
          left.delete(other);
          thing.push(other);
        }
      }
    }
    things.push(thing);
  }
  return things;
}

/** The ways that the parts of one thing come off, round by round: those that can go at once first. */
function roundsOf(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
  longest: number,
): { id: string; way: Way }[][] {
  const left = new Set(ids);
  const rounds: { id: string; way: Way }[][] = [];
  while (left.size > 0) {
    // Where a part goes when it could go several ways: away from the middle of what is
    // still assembled, the way up first where it lies in the middle.
    const centre = middle(around([...left], boxes));
    const score = (id: string, way: Way) =>
      way.sign *
        ((middle(boxes.get(id) as WorldBox)[way.axis] as number) -
          (centre[way.axis] as number)) -
      WAYS.indexOf(way) * longest * 1e-6;
    const best = (id: string, ways: readonly Way[]) =>
      ways.reduce((chosen, way) =>
        score(id, way) > score(id, chosen) ? way : chosen,
      );
    const blocked = (id: string, way: Way) =>
      [...left].some(
        (other) =>
          other !== id &&
          inWay(boxes.get(id) as WorldBox, boxes.get(other) as WorldBox, way),
      );
    const round = [...left].flatMap((id) => {
      const ways = WAYS.filter((way) => !blocked(id, way));
      return ways.length > 0 ? [{ id, way: best(id, ways) }] : [];
    });
    for (const { id } of round) {
      left.delete(id);
    }
    rounds.push(round);
  }
  return rounds;
}

/**
 * The way each part comes off and how far, by its id, in mm in the world: every part
 * moves, the first of its thing to come off as far as APART_REACH says, the others less
 * by the order in which they come off. None for no parts.
 */
export function apartMoves(
  boxes: ReadonlyMap<string, WorldBox>,
): Map<string, Vector> {
  const moves = new Map<string, Vector>();
  for (const thing of thingsOf(boxes)) {
    const whole = around(thing, boxes);
    const longest = Math.max(
      ...whole.max.map((value, axis) => value - (whole.min[axis] as number)),
    );
    const rounds = roundsOf(thing, boxes, longest);
    const reach = (APART_REACH * longest) / 2;
    for (const [at, round] of rounds.entries()) {
      const far = (reach * (rounds.length - at)) / rounds.length;
      for (const { id, way } of round) {
        const move = [0, 0, 0];
        move[way.axis] = way.sign * far;
        moves.set(id, move as unknown as Vector);
      }
    }
  }
  return moves;
}
