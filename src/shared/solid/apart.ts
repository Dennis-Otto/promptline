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
 * A part that passes through a hole of another, as an axle through a wheel or a tab
 * through a slot, holds them together along the axis of the hole: while both are on,
 * either comes off the other only along it, a wheel along its axle, and the other
 * doesn't stand in its way there (pegsOf of plates.ts finds them). Where that leaves no
 * part a way to go, the parts go as their boxes let them.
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

/**
 * How far two boxes may reach into each other along the axis across which they touch,
 * in mm, for a part to lie against the other, as the kerf or a press fit leaves them;
 * one whose plate stands in a slot of the other lies against nothing.
 */
const AGAINST = 1;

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

/**
 * A part that passes through a hole of another, by their ids, and the axis of the world
 * of the hole, along which either comes off the other.
 */
export interface Peg {
  /** The part with the hole. */
  readonly one: string;
  /** The part through it. */
  readonly other: string;
  readonly axis: 0 | 1 | 2;
}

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

/** The size of a box along an axis. */
function size(box: WorldBox, axis: number): number {
  return (box.max[axis] as number) - (box.min[axis] as number);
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

/** A part that holds another by a hole, from the side of the other: by its id, and the axis. */
interface Held {
  readonly by: string;
  readonly axis: 0 | 1 | 2;
}

/** The parts that hold each part by a hole, by its id, from pegs. */
function heldBy(pegs: readonly Peg[]): Map<string, Held[]> {
  const pegged = new Map<string, Held[]>();
  for (const { one, other, axis } of pegs) {
    pegged.set(one, [...(pegged.get(one) ?? []), { by: other, axis }]);
    pegged.set(other, [...(pegged.get(other) ?? []), { by: one, axis }]);
  }
  return pegged;
}

/** Whether another part really lies in the way of a part that goes a way, where its box does, as the caller knows their shapes. */
export type InWayToo = (id: string, other: string, way: Vector) => boolean;

/** How a part may go, from the way that holes leave it to the way through the fewest parts, as wayFinder takes them. */
const MODES = ["held", "yielding", "forced", "free", "least"] as const;

/** The unit vector of a way. */
function wayVector(way: Way): Vector {
  const vector = [0, 0, 0];
  vector[way.axis] = way.sign;
  return vector as unknown as Vector;
}

/**
 * The ways that parts can come off among some parts, of which those of `left` are still
 * on: for each part that can go, its way. Each goes along the axis of the holes that
 * hold it to parts still on, and not at all while holes along several axes hold it; by
 * `yielding`, past all of them along the axis that most of them share, as a model whose
 * parts hold each other more than they could; by `forced`, along that axis the way that
 * the parts that hold it let it, through any other in its way, as one put in after the
 * part that it goes under; `free`, as its box lets it, where the holes leave it no way;
 * by `least`, the way through the fewest parts, where nothing lets it go. Of the ways
 * that it could go, the one that `prefer` scores highest, else away from the middle of
 * what is still on, the way up first where it lies in the middle.
 */
function wayFinder(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
  longest: number,
  pegged: ReadonlyMap<string, readonly Held[]>,
  inWayToo: InWayToo | null = null,
  prefer: ((id: string, way: Way) => number) | null = null,
): (
  parts: readonly string[],
  left: ReadonlySet<string>,
  mode: (typeof MODES)[number],
) => { id: string; way: Way }[] {
  const list = ids.map((id) => boxes.get(id) as WorldBox);
  const near = nearBoxes(list);
  return (parts, left, mode) => {
    const centre = middle(around([...left], boxes));
    const score = (id: string, way: Way) =>
      way.sign *
        ((middle(boxes.get(id) as WorldBox)[way.axis] as number) -
          (centre[way.axis] as number)) -
      WAYS.indexOf(way) * longest * 1e-6;
    const ranked = (id: string, way: Way) => prefer?.(id, way) ?? 0;
    const best = (id: string, ways: readonly Way[]) =>
      ways.reduce((chosen, way) =>
        ranked(id, way) > ranked(id, chosen) ||
        (ranked(id, way) === ranked(id, chosen) &&
          score(id, way) > score(id, chosen))
          ? way
          : chosen,
      );
    // What lies in a part's way lies across it: by its box, where it reaches farther
    // that way, in the cells from the part's far side on; by its material, where the
    // caller knows the shapes, anywhere from the part's near side on, as an axle in the
    // slot of a clip. A part that holds it by a hole lets it go along the hole.
    const blockers = (id: string, way: Way, held: readonly Held[]) =>
      blockedBy(id, way, held, (min, max, test) =>
        near.within(min, max).filter(test),
      ).length;
    const blocked = (id: string, way: Way, held: readonly Held[]) =>
      blockedBy(id, way, held, (min, max, test) =>
        near.some(min, max, test) ? [0] : [],
      ).length > 0;
    const blockedBy = (
      id: string,
      way: Way,
      held: readonly Held[],
      look: (
        min: readonly number[],
        max: readonly number[],
        test: (at: number) => boolean,
      ) => readonly number[],
    ) => {
      const box = boxes.get(id) as WorldBox;
      const min: number[] = [...box.min];
      const max: number[] = [...box.max];
      const from = inWayToo === null ? box : { min: box.max, max: box.min };
      if (way.sign > 0) {
        min[way.axis] = from.max[way.axis] as number;
        max[way.axis] = Infinity;
      } else {
        min[way.axis] = -Infinity;
        max[way.axis] = from.min[way.axis] as number;
      }
      return look(min, max, (at) => {
        const other = ids[at] as string;
        const them = list[at] as WorldBox;
        return (
          other !== id &&
          left.has(other) &&
          !held.some((each) => each.by === other) &&
          (inWayToo === null
            ? inWay(box, them, way)
            : (them.max[way.axis] as number) > (min[way.axis] as number) &&
              (them.min[way.axis] as number) < (max[way.axis] as number) &&
              overlapAcross(box, them, way.axis) &&
              inWayToo(id, other, wayVector(way)))
        );
      });
    };
    // Whether a part that holds another by a hole lies in its way: its material, where
    // the caller knows the shapes, else its box.
    const holds = (id: string, other: string, way: Way) => {
      const box = boxes.get(id) as WorldBox;
      const them = boxes.get(other) as WorldBox;
      return inWayToo === null
        ? inWay(box, them, way)
        : overlapAcross(box, them, way.axis) &&
            inWayToo(id, other, wayVector(way));
    };
    return parts.flatMap((id) => {
      if (mode === "least") {
        const counts = new Map(WAYS.map((way) => [way, blockers(id, way, [])]));
        const fewest = Math.min(...counts.values());
        return [
          {
            id,
            way: best(
              id,
              WAYS.filter((way) => counts.get(way) === fewest),
            ),
          },
        ];
      }
      const held =
        mode === "free"
          ? []
          : (pegged.get(id) ?? []).filter((each) => left.has(each.by));
      const votes = new Map<number, number>();
      for (const each of held) {
        votes.set(each.axis, (votes.get(each.axis) ?? 0) + 1);
      }
      if (votes.size > 1 && mode === "held") {
        return [];
      }
      // The axis that most of the holes share, the first of those where several do.
      const axis =
        votes.size === 0
          ? null
          : [...votes.keys()].reduce((chosen, each) =>
              (votes.get(each) as number) > (votes.get(chosen) as number) ||
              ((votes.get(each) as number) === (votes.get(chosen) as number) &&
                each < chosen)
                ? each
                : chosen,
            );
      if (mode === "forced") {
        if (axis === null) {
          return [];
        }
        const ways = WAYS.filter(
          (way) =>
            way.axis === axis && !held.some((each) => holds(id, each.by, way)),
        );
        return ways.length > 0 ? [{ id, way: best(id, ways) }] : [];
      }
      const ways = WAYS.filter(
        (way) =>
          (axis === null || way.axis === axis) && !blocked(id, way, held),
      );
      return ways.length > 0 ? [{ id, way: best(id, ways) }] : [];
    });
  };
}

/** The ways that the parts of one thing come off, round by round: those that can go at once first. */
function roundsOf(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
  longest: number,
  pegged: ReadonlyMap<string, readonly Held[]>,
): { id: string; way: Way }[][] {
  const find = wayFinder(ids, boxes, longest, pegged);
  const left = new Set(ids);
  const rounds: { id: string; way: Way }[][] = [];
  while (left.size > 0) {
    const still = [...left];
    // The parts that go in a round: each along the holes that hold it to parts still
    // on, or as its box lets it where the holes leave no part a way.
    const held = find(still, left, "held");
    const round = held.length > 0 ? held : find(still, left, "free");
    for (const { id } of round) {
      left.delete(id);
    }
    rounds.push(round);
  }
  return rounds;
}

/** The longest side of the box round some boxes. */
function longestOf(
  ids: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
): number {
  const whole = around(ids, boxes);
  return Math.max(
    ...whole.max.map((value, axis) => value - (whole.min[axis] as number)),
  );
}

/**
 * The ways that a part comes off the parts that it lies against, by the area along
 * which their boxes touch it: off the face of a disc that lies on another, off the end
 * of a frame that butts against another. By the way, as WAYS lists them.
 */
function contactsOf(
  id: string,
  boxes: ReadonlyMap<string, WorldBox>,
  left: ReadonlySet<string>,
): number[] {
  const box = boxes.get(id) as WorldBox;
  const middleOf = middle(box);
  const areas = WAYS.map(() => 0);
  for (const other of left) {
    const them = boxes.get(other) as WorldBox;
    if (other === id || !touch(box, them)) {
      continue;
    }
    const overlaps = [0, 1, 2].map(
      (axis) =>
        Math.min(box.max[axis] as number, them.max[axis] as number) -
        Math.max(box.min[axis] as number, them.min[axis] as number),
    );
    // They touch across the axis along which they overlap least, with the area of the
    // others; where they overlap as little along two, across the part's own thinnest
    // side, its face. A part that reaches deeper into the other stands in a slot of it.
    const least = Math.min(...overlaps);
    if (least > AGAINST) {
      continue;
    }
    const axis = [0, 1, 2]
      .filter((each) => (overlaps[each] as number) <= least + 1e-6)
      .reduce((chosen, each) =>
        size(box, each) < size(box, chosen) ? each : chosen,
      );
    const area = overlaps
      .filter((_, each) => each !== axis)
      .reduce((product, each) => product * Math.max(each, 0), 1);
    const sign =
      (middleOf[axis] as number) >= (middle(them)[axis] as number) ? 1 : -1;
    const at = WAYS.findIndex((way) => way.axis === axis && way.sign === sign);
    areas[at] = (areas[at] as number) + area;
  }
  return areas;
}

/**
 * The way that each of some parts comes off first, while all the parts but these are
 * still on, a unit vector by its id, as the newest parts of a step of a guide come off
 * before all those placed before them: along the holes that hold it, as a wheel along
 * its axle, else as its box lets it; off the parts that it lies against where it can,
 * as a disc off the face of a wheel; where the holes along several axes hold it, along
 * the axis that most of them share; through the fewest parts where nothing lets it go,
 * as a part put in after those that close it in. `inWayToo` says whether a part whose
 * box lies in the way really does.
 */
export function firstWays(
  parts: readonly string[],
  boxes: ReadonlyMap<string, WorldBox>,
  pegs: readonly Peg[] = [],
  inWayToo: InWayToo | null = null,
): Map<string, Vector> {
  const ids = [...boxes.keys()];
  const going = new Set(parts);
  const lefts = new Map(
    parts.map((id) => [
      id,
      new Set(ids.filter((each) => each === id || !going.has(each))),
    ]),
  );
  const contacts = new Map(
    parts.map((id) => [
      id,
      contactsOf(id, boxes, lefts.get(id) as ReadonlySet<string>),
    ]),
  );
  const find = wayFinder(
    ids,
    boxes,
    longestOf(ids, boxes),
    heldBy(pegs),
    inWayToo,
    // Off what it lies against; where it lies against nothing more one way than another,
    // off its face, across the thinnest side of its box, and up rather than down, as
    // one puts a part on from above.
    (id, way) => {
      const box = boxes.get(id) as WorldBox;
      const thinnest = [0, 1, 2].reduce((chosen, each) =>
        size(box, each) < size(box, chosen) ? each : chosen,
      );
      return (
        ((contacts.get(id) as number[])[WAYS.indexOf(way)] as number) +
        (way.axis === thinnest ? 2e-9 : 0) +
        (way.axis === 2 && way.sign > 0 ? 1e-9 : 0)
      );
    },
  );
  const ways = new Map<string, Vector>();
  for (const id of parts) {
    const left = lefts.get(id) as ReadonlySet<string>;
    // The first of the modes that lets it go; least always does.
    for (const mode of MODES) {
      const [chosen] = find([id], left, mode);
      if (chosen) {
        ways.set(id, wayVector(chosen.way));
        break;
      }
    }
  }
  return ways;
}

/**
 * The way each part comes off and how far, by its id, in mm in the world: every part
 * moves, the first of its thing to come off as far as APART_REACH says, the others less
 * by the order in which they come off, each along the holes that hold it to others
 * where pegs name them. None for no parts.
 */
export function apartMoves(
  boxes: ReadonlyMap<string, WorldBox>,
  pegs: readonly Peg[] = [],
): Map<string, Vector> {
  const pegged = heldBy(pegs);
  const moves = new Map<string, Vector>();
  for (const thing of thingsOf(boxes)) {
    const longest = longestOf(thing, boxes);
    const rounds = roundsOf(thing, boxes, longest, pegged);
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
