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
 * Each part looks only at the parts near it, from a grid of their boxes, not at all the
 * others: a design of 10,000 parts flat on their plates took 1.3 s, a puzzle of 10,000
 * pieces that touch 16 s, which the 3D view spent on the page each time it changed.
 *
 * Plain functions, so that both views and the tests take the parts apart alike.
 */
import type { Vector } from "../document/assembly.ts";
import type { WorldBox } from "./aim.ts";
import { nearBoxes } from "./near.ts";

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
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const id of ids) {
    const box = boxes.get(id) as WorldBox;
    for (const axis of [0, 1, 2]) {
      min[axis] = Math.min(min[axis] as number, box.min[axis] as number);
      max[axis] = Math.max(max[axis] as number, box.max[axis] as number);
    }
  }
  return { min: min as unknown as Vector, max: max as unknown as Vector };
}

/** The middle of a box. */
function middle(box: WorldBox): Vector {
  return [0, 1, 2].map(
    (axis) => ((box.min[axis] as number) + (box.max[axis] as number)) / 2,
  ) as unknown as Vector;
}

/**
 * The things that the parts make up: the parts that touch each other, in turn, each
 * thing in the order of the boxes, as each part finds the others that it touches.
 */
function thingsOf(boxes: ReadonlyMap<string, WorldBox>): string[][] {
  const ids = [...boxes.keys()];
  const list = ids.map((id) => boxes.get(id) as WorldBox);
  const near = nearBoxes(list);
  const left = new Uint8Array(ids.length).fill(1);
  const things: string[][] = [];
  for (let first = 0; first < ids.length; first += 1) {
    if (!left[first]) {
      continue;
    }
    left[first] = 0;
    const thing = [first];
    for (let at = 0; at < thing.length; at += 1) {
      const box = list[thing[at] as number] as WorldBox;
      // Those near enough to touch, a hair more than NEAR round the box.
      const found = near.within(
        box.min.map((value) => value - NEAR * 2),
        box.max.map((value) => value + NEAR * 2),
      );
      for (const other of found) {
        if (left[other] && touch(box, list[other] as WorldBox)) {
          left[other] = 0;
          thing.push(other);
        }
      }
    }
    things.push(thing.map((at) => ids[at] as string));
  }
  return things;
}

/** The ways that the parts of one thing come off, round by round: those that can go at once first. */
function roundsOf(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
  longest: number,
): { id: string; way: Way }[][] {
  const list = ids.map((id) => boxes.get(id) as WorldBox);
  const near = nearBoxes(list);
  const left = new Set(ids);
  const rounds: { id: string; way: Way }[][] = [];
  while (left.size > 0) {
    const still = [...left];
    // Where a part goes when it could go several ways: away from the middle of what is
    // still assembled, the way up first where it lies in the middle.
    const centre = middle(around(still, boxes));
    const score = (id: string, way: Way) =>
      way.sign *
        ((middle(boxes.get(id) as WorldBox)[way.axis] as number) -
          (centre[way.axis] as number)) -
      WAYS.indexOf(way) * longest * 1e-6;
    const best = (id: string, ways: readonly Way[]) =>
      ways.reduce((chosen, way) =>
        score(id, way) > score(id, chosen) ? way : chosen,
      );
    // What lies in a part's way lies across it and reaches farther that way: in the
    // cells from its far side on, across its own.
    const blocked = (id: string, way: Way) => {
      const box = boxes.get(id) as WorldBox;
      const min: number[] = [...box.min];
      const max: number[] = [...box.max];
      if (way.sign > 0) {
        min[way.axis] = box.max[way.axis] as number;
        max[way.axis] = Infinity;
      } else {
        min[way.axis] = -Infinity;
        max[way.axis] = box.min[way.axis] as number;
      }
      return near.some(min, max, (at) => {
        const other = ids[at] as string;
        return (
          other !== id &&
          left.has(other) &&
          inWay(box, list[at] as WorldBox, way)
        );
      });
    };
    const round = still.flatMap((id) => {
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
