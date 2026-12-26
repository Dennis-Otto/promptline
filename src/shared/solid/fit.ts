/**
 * The fit of the assembled parts, from their outlines and where they lie, without
 * SolidCraft, as decision 0384 says: along each edge of each part, the slots that the
 * fingers of another part fill and the fingers that go into the slots of another. A slot
 * with nothing in it, a finger inside another part, a part below the floor or one that
 * touches nothing shows a part that lies wrong: turned, mirrored, the wrong way up or in
 * the wrong place, before the user sees it. Only a part whose outline runs mostly along
 * the sides of its box has slots: a wheel or a disc has none.
 *
 * And the fit of each hole through which another part passes, as a pin or an axle: a pin
 * larger than its hole doesn't go in or splits the part, and one that fills clearly less
 * of it than a fitting pin, as a square axle in the round hole of a disc, turns loose or
 * doesn't grip. A slot open at an edge is measured as a hole is: one narrower than the
 * part in it, as of a design drawn for a thinner sheet, takes that part only by force.
 *
 * Both take a press fit as a fit. Outlines that make up for the kerf widen the finger and
 * the pin and narrow the slot and the hole, so in the drawing they overlap by as much as
 * the kerf, and the material gives PIN_TOLERANCE besides.
 *
 * Each part is as thick as the material that these functions are given, or as its own
 * sheet, which its placement says. Plain functions, so that the check and the tests take
 * the same fit.
 */
import {
  type Frame,
  frameOf,
  type Joint,
  thickOf,
  type Vector,
  worldBox,
  worldPoint,
} from "../document/assembly.ts";
import { zoneTest } from "../document/bed.ts";
import type { Document, Id } from "../document/model.ts";
import type { Point } from "../document/path-data.ts";
import { KERF_WIDEST } from "../document/web.ts";
import { contentKey } from "../kept.ts";
import type { ChosenPart } from "./build.ts";
import { materialOf, openSlotsOf } from "./features.ts";
import {
  glueGroups,
  holeShape,
  movesTo,
  stillGroups,
  throughHole,
} from "./moves.ts";
import { nearBoxes } from "./near.ts";
import { placedBox, type SolidPart } from "./parts.ts";

/** How far apart the points along an edge lie, in mm. */
export const FIT_STEP = 1;

/** How long the slots or fingers of a part that don't fit must be together to count, in mm. */
export const FIT_LENGTH = 3;

/** How far a pin may reach beyond its hole into the material around it, in mm, as the material gives. */
export const PIN_TOLERANCE = 0.2;

/**
 * How far a finger may reach into the side of another part before it counts as inside
 * it, in mm. A press fit overlaps by the kerf that its outlines make up for, at most the
 * widest kerf of the materials, and the material gives PIN_TOLERANCE besides. That is
 * less than half a step of the edge.
 */
export const FIT_PRESS = PIN_TOLERANCE + KERF_WIDEST;

/** The share of a part's slots that may stay empty, as the ends of a slot round off. */
export const FIT_SHARE = 0.1;

/**
 * The share of a part's outline that runs along the sides of its box, from which on
 * its edges have fingers and slots: a round part, as a wheel or a disc, has none, and
 * the corners of its box, empty with material behind them, are no slots.
 */
export const SQUARE_SHARE = 0.8;

/** The share of an outline that runs along the sides of its box, across or down the plate. */
export function squareShare(outline: readonly Point[]): number {
  let all = 0;
  let square = 0;
  outline.forEach((point, at) => {
    const next = outline[(at + 1) % outline.length] as Point;
    const across = Math.abs(next[0] - point[0]);
    const down = Math.abs(next[1] - point[1]);
    const length = Math.hypot(across, down);
    all += length;
    square += Math.min(across, down) <= length / 100 ? length : 0;
  });
  return square / all;
}

/** How a part fits among the others. */
export interface PartFit {
  readonly name: string;
  /** How long its slots are, along its edges, in mm. */
  readonly slots: number;
  /** How much of them stays empty, in mm. */
  readonly empty: number;
  /** How long its fingers and edges inside other parts are, in mm. */
  readonly inside: number;
  /** How far it reaches below the floor, z = 0, in mm; 0 for none. */
  readonly below: number;
  /** Whether it touches another part. */
  readonly touches: boolean;
}

/** Whether a point of the plate is material of a part: inside its outline and in none of its holes. */
function material(chosen: ChosenPart, point: Point): boolean {
  return materialOf(chosen.part)(point);
}

/**
 * Whether a point of the world lies in the material of a placed part: deep enough in
 * it, and on its plate inside its outline and in none of its holes. In plain numbers,
 * its depth first, as the check asks it for hundreds of thousands of points.
 */
export function within(
  chosen: ChosenPart,
  frame: Frame,
  thickness: number,
  point: Vector,
): boolean {
  const thick = thickOf(chosen.placement, thickness);
  const { origin, x, down, normal } = frame;
  const dx = point[0] - origin[0];
  const dy = point[1] - origin[1];
  const dz = point[2] - origin[2];
  const depth = -(dx * normal[0] + dy * normal[1] + dz * normal[2]);
  return (
    depth > 0.01 &&
    depth < thick - 0.01 &&
    material(chosen, [
      dx * x[0] + dy * x[1] + dz * x[2] + chosen.part.box.x,
      dx * down[0] + dy * down[1] + dz * down[2] + chosen.part.box.y,
    ])
  );
}

/**
 * The points along the edges of a part's box, a step apart, each inset from its edge
 * by an amount, as the plate holds them.
 */
function edgePoints(chosen: ChosenPart, inset: number): Point[][] {
  const { x, y, width, height } = chosen.part.box;
  const along = (length: number) =>
    Array.from(
      { length: Math.max(1, Math.floor(length / FIT_STEP)) },
      (_, at) =>
        (at + 0.5) * (length / Math.max(1, Math.floor(length / FIT_STEP))),
    );
  return [
    along(width).map((step): Point => [x + step, y + inset]),
    along(width).map((step): Point => [x + step, y + height - inset]),
    along(height).map((step): Point => [x + inset, y + step]),
    along(height).map((step): Point => [x + width - inset, y + step]),
  ];
}

/**
 * The points along a part's outline, a step apart, each inset into its material by an
 * amount, where they lie farther than a margin from the edges of its box, whose fingers
 * edgePoints takes: a stem or a finger in the middle of an edge, as the stems of the
 * mirrors of a windscreen, that no edge of its box meets. Each with the direction of
 * its line.
 */
export function outlinePoints(
  chosen: ChosenPart,
  inset: number,
  margin: number,
): { readonly at: Point; readonly along: Point }[] {
  const { x, y, width, height } = chosen.part.box;
  const outline = chosen.part.outline;
  return outline.flatMap((start, index) => {
    const end = outline[(index + 1) % outline.length] as Point;
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const count = Math.floor(length / FIT_STEP);
    if (count === 0) {
      return [];
    }
    const along: Point = [
      (end[0] - start[0]) / length,
      (end[1] - start[1]) / length,
    ];
    return Array.from({ length: count }, (_, at) => {
      const share = (at + 0.5) / count;
      const on: Point = [
        start[0] + (end[0] - start[0]) * share,
        start[1] + (end[1] - start[1]) * share,
      ];
      // Into the material, on whichever side of the line it lies.
      const sides = [1, -1].map(
        (sign): Point => [
          on[0] - sign * along[1] * inset,
          on[1] + sign * along[0] * inset,
        ],
      );
      return sides.find((point) => material(chosen, point));
    }).flatMap((point) =>
      point &&
      point[0] - x > margin &&
      x + width - point[0] > margin &&
      point[1] - y > margin &&
      y + height - point[1] > margin
        ? [{ at: point, along }]
        : [],
    );
  });
}

/**
 * Which gaps along an edge are slots: a run of gaps with a straight wall on each side,
 * a finger, or open toward a corner. A rounded corner leaves gaps too, which the
 * material comes back to slowly, not at a wall: four builds of a base with rounded
 * corners were wrongly said to leave 8 mm of its slots empty.
 */
export function slotsOf(
  gap: readonly boolean[],
  solid: readonly boolean[],
  nearEdge: (at: number) => boolean,
): boolean[] {
  const slot = gap.map(() => false);
  const last = gap.length - 1;
  let start = 0;
  while (start <= last) {
    if (!gap[start]) {
      start += 1;
      continue;
    }
    let end = start;
    while (end < last && gap[end + 1]) {
      end += 1;
    }
    // Each side of the run: a wall where a finger stands beside it, straight up to the
    // very edge; open where no material comes before the end of the edge, as at a
    // corner; else material that comes back slowly, as round a rounded corner.
    const side = (from: number, step: number): "wall" | "open" | "slow" => {
      if (from + step >= 0 && from + step <= last) {
        if (solid[from + step] === true && nearEdge(from + step)) {
          return "wall";
        }
      }
      for (let at = from + step; at >= 0 && at <= last; at += step) {
        if (solid[at]) {
          return "slow";
        }
      }
      return "open";
    };
    if (side(start, -1) !== "slow" && side(end, 1) !== "slow") {
      for (let at = start; at <= end; at += 1) {
        slot[at] = true;
      }
    }
    start = end + 1;
  }
  return slot;
}

/**
 * How thick the parts of an assembly are, each thickness once: the slots of a part are
 * as deep as the part that goes into them is thick, not as the part itself.
 */
export function sheetsOf(
  placed: readonly ChosenPart[],
  thickness: number,
): number[] {
  return [
    ...new Set(placed.map((each) => thickOf(each.placement, thickness))),
  ].sort((a, b) => a - b);
}

/** A box in the world, in mm. */
type WorldBox = { readonly min: Vector; readonly max: Vector };

/** The most cells of the grid of boxesHolding that one box takes; a larger one is tested for every point. */
const WIDE_CELLS = 64;

/**
 * The boxes that hold a point of the world, by their places in the list, in order, from
 * a grid of them: a point in the material of a part lies in its box, so that the few
 * boxes round a point are all that need a closer look, not every part of a large
 * assembly. A hair round each box, far more than the rounding of the points of the
 * world, keeps a point on its side.
 */
export function boxesHolding(
  boxes: readonly WorldBox[],
): (point: Vector) => number[] {
  const hair = 1e-6;
  const sideOf = (box: WorldBox) =>
    Math.max(
      box.max[0] - box.min[0],
      box.max[1] - box.min[1],
      box.max[2] - box.min[2],
    );
  // Cells as large as the longest side of the middle box.
  const sides = boxes
    .map(sideOf)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const cell = Math.max(1, sides[Math.floor(sides.length / 2)] ?? 1);
  const cellOf = (value: number) => Math.floor(value / cell);
  const cells = new Map<string, number[]>();
  const wide: number[] = [];
  boxes.forEach(({ min, max }, at) => {
    const [i0, j0, k0] = [min[0], min[1], min[2]].map((value) =>
      cellOf(value - hair),
    ) as [number, number, number];
    const [i1, j1, k1] = [max[0], max[1], max[2]].map((value) =>
      cellOf(value + hair),
    ) as [number, number, number];
    // A box at no place, or over many cells, is tested for every point.
    if (!((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) <= WIDE_CELLS)) {
      wide.push(at);
      return;
    }
    for (let i = i0; i <= i1; i += 1) {
      for (let j = j0; j <= j1; j += 1) {
        for (let k = k0; k <= k1; k += 1) {
          const key = `${i},${j},${k}`;
          const list = cells.get(key);
          if (list) {
            list.push(at);
          } else {
            cells.set(key, [at]);
          }
        }
      }
    }
  });
  return ([x, y, z]) => {
    const near = cells.get(`${cellOf(x)},${cellOf(y)},${cellOf(z)}`) ?? [];
    return [...near, ...wide]
      .filter((at) => {
        const { min, max } = boxes[at] as WorldBox;
        return (
          x >= min[0] - hair &&
          x <= max[0] + hair &&
          y >= min[1] - hair &&
          y <= max[1] + hair &&
          z >= min[2] - hair &&
          z <= max[2] + hair
        );
      })
      .sort((a, b) => a - b);
  };
}

/**
 * How far round a part's box the parts lie whose material its fit looks at, in mm, by
 * the thickest of them: the points along its edges, half that thickness in from them,
 * which a part thinner than that has outside its box, those beside them past a press fit,
 * and the parts that it touches, with room to spare.
 */
function fitReach(thickness: number): number {
  return thickness / 2 + FIT_PRESS + 0.5;
}

/**
 * The fit of each part as last worked out, but its name, with the key of all that it
 * comes from: where it lies, how thick it is, and the parts near it, where they lie. A
 * part is the same object while its drawing stays as it is, so that a build again, after
 * an edit elsewhere, works out the fit only of the parts that moved and those round them.
 */
const keptPartFits = new WeakMap<
  SolidPart,
  { readonly key: string; readonly fit: Omit<PartFit, "name"> }
>();

/**
 * How the placed parts fit: each with its slots, the empty ones, the fingers inside
 * others; with `only`, the part at that place alone, among the others, as the search
 * of assemble_parts asks of each way that it tries.
 */
export function partFits(
  placed: readonly ChosenPart[],
  thickness: number,
  only?: number,
): PartFit[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const boxes = placed.map((each) =>
    worldBox(each.placement, each.part.box, thickness),
  );
  const holding = boxesHolding(boxes);
  const near = nearBoxes(boxes);
  const places: (string | undefined)[] = [];
  const placeOf = (at: number) => {
    places[at] ??= contentKey((placed[at] as ChosenPart).placement);
    return places[at];
  };
  const sheets = sheetsOf(placed, thickness);
  const reach = fitReach(Math.max(...sheets));
  const thicknesses = contentKey([thickness, sheets]);
  const indices = only === undefined ? placed.map((_, index) => index) : [only];
  return indices.map((index) => {
    const chosen = placed[index] as ChosenPart;
    const box = boxes[index] as { min: Vector; max: Vector };
    // The parts whose boxes reach near its box: the only ones that its fit looks at.
    const others = near
      .within(
        box.min.map((value) => value - reach),
        box.max.map((value) => value + reach),
      )
      .filter((at) => at !== index);
    const key = `${thicknesses}|${placeOf(index)}|${others
      .map(
        (at) => `${partNumber((placed[at] as ChosenPart).part)}:${placeOf(at)}`,
      )
      .join("|")}`;
    const known = keptPartFits.get(chosen.part);
    const fit =
      known?.key === key
        ? known.fit
        : fitAmong(
            chosen,
            index,
            placed,
            frames,
            boxes,
            holding,
            others,
            thickness,
            sheets,
          );
    keptPartFits.set(chosen.part, { key, fit });
    return { name: chosen.name, ...fit };
  });
}

/**
 * How a placed part fits among the parts near it, each by its place in the list. Its
 * edges are looked at once for each thickness that the assembly has, as deep as a part
 * of that thickness goes into them; a step of an edge counts once.
 */
function fitAmong(
  chosen: ChosenPart,
  index: number,
  placed: readonly ChosenPart[],
  frames: readonly Frame[],
  boxes: readonly WorldBox[],
  holding: (point: Vector) => number[],
  others: readonly number[],
  thickness: number,
  sheets: readonly number[],
): Omit<PartFit, "name"> {
  const frame = frames[index] as Frame;
  const box = boxes[index] as WorldBox;
  const own = thickOf(chosen.placement, thickness);
  // Whether another part's material holds a point: of those whose box holds it.
  const filled = (point: Point) => {
    const world = worldPoint(
      frame,
      [point[0] - chosen.part.box.x, point[1] - chosen.part.box.y],
      own / 2,
    );
    return holding(world).some(
      (at) =>
        at !== index &&
        within(placed[at] as ChosenPart, frames[at] as Frame, thickness, world),
    );
  };
  let slots = 0;
  let empty = 0;
  let inside = 0;
  const jointed = squareShare(chosen.part.outline) >= SQUARE_SHARE;
  // What each step along each edge is, by the thickness of the parts that may go in.
  const steps = sheets.map((thick) => {
    const deep = edgePoints(chosen, thick * 1.5);
    const near = edgePoints(chosen, thick * 0.15);
    return edgePoints(chosen, thick / 2).map((edge, side) => {
      const solid = edge.map((point) => material(chosen, point));
      // A gap: no material where the fingers of another part go in, but material
      // behind it, as a finger is as long as the other part is thick.
      const gap = edge.map(
        (_, at) =>
          jointed &&
          !solid[at] &&
          material(chosen, (deep[side] as Point[])[at] as Point),
      );
      const slot = slotsOf(gap, solid, (at) =>
        material(chosen, (near[side] as Point[])[at] as Point),
      );
      return edge.map((point, at): "empty" | "filled" | "inside" | null => {
        if (slot[at]) {
          return filled(point) ? "filled" : "empty";
        }
        return solid[at] &&
          filled(point) &&
          // Beside it along the edge too, past the overlap of a press fit.
          [-FIT_PRESS, FIT_PRESS].every((by) =>
            filled(
              side < 2 ? [point[0] + by, point[1]] : [point[0], point[1] + by],
            ),
          )
          ? "inside"
          : null;
      });
    });
  });
  (steps[0] as (typeof steps)[number]).forEach((edge, side) => {
    edge.forEach((_, at) => {
      const found = steps.map((sides) => (sides[side] as typeof edge)[at]);
      if (found.includes("inside")) {
        inside += FIT_STEP;
      } else if (found.includes("filled")) {
        slots += FIT_STEP;
      } else if (found.includes("empty")) {
        slots += FIT_STEP;
        empty += FIT_STEP;
      }
    });
  });
  // Along the outline away from the edges of its box and their fingers as well, past
  // a press fit.
  for (const { at, along } of outlinePoints(chosen, own / 2, own)) {
    if (
      filled(at) &&
      [-FIT_PRESS, FIT_PRESS].every((by) =>
        filled([at[0] + along[0] * by, at[1] + along[1] * by]),
      )
    ) {
      inside += FIT_STEP;
    }
  }
  const touches = others.some((at) => {
    const other = boxes[at] as WorldBox;
    return [0, 1, 2].every(
      (axis) =>
        (other.min[axis] as number) <= (box.max[axis] as number) + 0.2 &&
        (box.min[axis] as number) <= (other.max[axis] as number) + 0.2,
    );
  });
  return {
    slots,
    empty,
    inside,
    // Below the floor by its outline, where the box of a turned part says so at all.
    below:
      box.min[2] < 0
        ? Math.max(
            0,
            -placedBox(chosen.part, chosen.placement, thickness).min[2],
          )
        : 0,
    touches,
  };
}

/**
 * The names of the parts that the fingers and edges of a part lie inside, the one that
 * holds most of them first: its fit with each of those that it touches alone. All that
 * it touches, where only several together hold them.
 */
export function heldInside(
  placed: readonly ChosenPart[],
  index: number,
  thickness: number,
): string[] {
  const part = placed[index] as ChosenPart;
  const touched = placed
    .flatMap((other, at) => {
      const [fit] = at === index ? [] : partFits([part, other], thickness, 0);
      return fit?.touches ? [{ name: other.name, inside: fit.inside }] : [];
    })
    .sort((a, b) => b.inside - a.inside);
  const holding = touched.filter(({ inside }) => inside > 0);
  return (holding.length > 0 ? holding : touched).map(({ name }) => name);
}

/** Whether a part's fit shows that it lies wrong. */
export function fitsWrong(fit: PartFit): boolean {
  return (
    (fit.empty >= FIT_LENGTH && fit.empty > fit.slots * FIT_SHARE) ||
    fit.inside >= FIT_LENGTH ||
    fit.below > 0.2 ||
    !fit.touches
  );
}

/**
 * The share of a hole that the parts through it fill at least to fit it, as a round pin
 * in a round hole of its size does; a square axle in the round hole that it touches
 * with its corners fills 64 %.
 */
export const PIN_FILL = 0.85;

/**
 * The share of a hole that a part fills at least to be its pin: one that fills less only
 * passes through it, as a lever through a window.
 */
export const PIN_LEAST = 0.25;

/** How many points across the box of a hole the share that a pin fills takes, each way. */
const HOLE_GRID = 40;

/** How far apart the points along the edge of a hole lie where a pin may reach into the material, in mm. */
const EDGE_STEP = 0.1;

/**
 * The same of a slot open at an edge, whose walls are straight: a few points tell which
 * part is in it and how far that reaches, where a crate has hundreds of them.
 */
const SLOT_GRID = 8;
const SLOT_STEP = 2;

/** How far apart the points out from the edge of a hole lie that measure how far a pin reaches, in mm. */
const REACH_STEP = 0.05;

/** The place of a slot open at the edge of a part, which is in its outline and none of its holes. */
export const OPEN_SLOT = -1;

/** How a hole of a placed part fits the part that passes through it. */
export interface HoleFit {
  /** The part with the hole. */
  readonly part: ChosenPart;
  /** The hole, by its place among the holes of the part; OPEN_SLOT for a slot open at its edge. */
  readonly hole: number;
  /** The part through it that fills most of it. */
  readonly pin: ChosenPart;
  /** The share of the hole that the parts through it fill, from 0 to 1. */
  readonly filled: number;
  /** How far they reach into the material around the hole, in mm; 0 for not at all. */
  readonly reach: number;
  /** Whether the hole is a slot, along which a pin slides with room by design. */
  readonly slot: boolean;
  /** The middle of the hole on its plate, in mm on the artboard. */
  readonly at: Point;
}

/** The box of a closed line on the plate. */
function lineBox(points: readonly Point[]) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    left,
    top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
  };
}

/** The points along a closed line, a step apart, each with the way out of it, a unit vector. */
function edgeOut(
  points: readonly Point[],
  step: number,
): { at: Point; out: Point }[] {
  // The way out lies on the right of a line that turns from x towards y, on its left
  // the other way round.
  let twice = 0;
  points.forEach(([x, y], at) => {
    const [nx, ny] = points[(at + 1) % points.length] as Point;
    twice += x * ny - nx * y;
  });
  const turn = twice > 0 ? 1 : -1;
  return points.flatMap((from, at) => {
    const to = points[(at + 1) % points.length] as Point;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.ceil(length / step);
    const out: Point = [
      (turn * (to[1] - from[1])) / length,
      (-turn * (to[0] - from[0])) / length,
    ];
    return Array.from({ length: count }, (_, each) => ({
      at: [
        from[0] + ((to[0] - from[0]) * (each + 0.5)) / count,
        from[1] + ((to[1] - from[1]) * (each + 0.5)) / count,
      ] as Point,
      out,
    }));
  });
}

/**
 * How each hole of the placed parts fits the parts that pass through it, as a pin or an
 * axle: the points of its area halfway through its part that the other parts hold in
 * their material, and the points out from its edge, a twentieth of a mm apart, as far as
 * those parts reach into the material around it. A hole that no part fills a quarter of
 * has no pin. The slots open at the edges of the parts count as holes do.
 */
export function holeFits(
  placed: readonly ChosenPart[],
  thickness: number,
): HoleFit[] {
  const frames = placed.map((each) => frameOf(each.placement));
  const boxes = placed.map((each) =>
    worldBox(each.placement, each.part.box, thickness),
  );
  const meet = (one: number, two: number) =>
    [0, 1, 2].every(
      (axis) =>
        ((boxes[one] as { min: Vector }).min[axis] as number) <=
          ((boxes[two] as { max: Vector }).max[axis] as number) &&
        ((boxes[two] as { min: Vector }).min[axis] as number) <=
          ((boxes[one] as { max: Vector }).max[axis] as number),
    );
  // Where each part lies, as a key.
  const places = placed.map((each) => contentKey(each.placement));
  const sheets = sheetsOf(placed, thickness);
  const thicknesses = contentKey([thickness, sheets]);
  return placed.flatMap((base, index) => {
    const slots = openSlotsOf(base.part, sheets);
    if (base.part.holeLines.length + slots.length === 0) {
      return [];
    }
    const frame = frames[index] as Frame;
    const world = ([x, y]: Point): Vector =>
      worldPoint(
        frame,
        [x - base.part.box.x, y - base.part.box.y],
        thickOf(base.placement, thickness) / 2,
      );
    // Only a part whose box meets that of this one may pass through its holes.
    const others = placed.flatMap((other, at) =>
      at !== index && meet(index, at)
        ? [
            {
              other,
              frame: frames[at] as Frame,
              box: boxes[at] as WorldBox,
              place: places[at] as string,
            },
          ]
        : [],
    );
    // The same part, where it lay, as thick, among the same parts where they lay, has
    // the same fits as last time.
    const key = `${thicknesses}|${places[index]}|${others
      .map(({ other, place }) => `${partNumber(other.part)}:${place}`)
      .join("|")}`;
    const known = keptFits.get(base.part);
    const fits =
      known?.key === key
        ? known.fits
        : [
            ...base.part.holeLines.map((line, hole) => ({ line, hole })),
            ...slots.map((line) => ({ line, hole: OPEN_SLOT })),
          ].flatMap(({ line, hole }) =>
            fitsOfHole(base, line, hole, others, thickness, world),
          );
    keptFits.set(base.part, { key, fits });
    return fits.map(
      (fit): HoleFit => ({
        part: base,
        hole: fit.hole,
        pin: (others[fit.pin] as { other: ChosenPart }).other,
        filled: fit.filled,
        reach: fit.reach,
        slot: fit.slot,
        at: [...fit.at],
      }),
    );
  });
}

/**
 * The fit of a hole of a placed part among the parts near it, its pin by its place among
 * them, none where nothing passes; world puts a point of its plate halfway through it in
 * the world.
 */
function fitsOfHole(
  base: ChosenPart,
  hole: readonly Point[],
  number: number,
  others: readonly {
    readonly other: ChosenPart;
    readonly frame: Frame;
    readonly box: WorldBox;
  }[],
  thickness: number,
  world: (point: Point) => Vector,
): KeptFit[] {
  const [grid, step] =
    number === OPEN_SLOT ? [SLOT_GRID, SLOT_STEP] : [HOLE_GRID, EDGE_STEP];
  const box = lineBox(hole);
  const inHole = zoneTest([hole]);
  const samples = Array.from(
    { length: grid ** 2 },
    (_, at): Point => [
      box.left + (((at % grid) + 0.5) * box.width) / grid,
      box.top + ((Math.floor(at / grid) + 0.5) * box.height) / grid,
    ],
  ).filter(inHole);
  const points = samples.map(world);
  // Only a part whose box meets that of the points of the hole may fill it, a few
  // of the many round a large part: a point in its material lies in its box, and a
  // hair round the points keeps one that the rounding of the world moves.
  const hair = 1e-6;
  const spans = ([0, 1, 2] as const).map((axis) => {
    let [least, most] = [Infinity, -Infinity];
    for (const point of points) {
      least = Math.min(least, point[axis]);
      most = Math.max(most, point[axis]);
    }
    return [least - hair, most + hair] as const;
  });
  const near = others.filter(({ box }) =>
    spans.every(
      ([least, most], axis) =>
        least <= (box.max[axis] as number) && (box.min[axis] as number) <= most,
    ),
  );
  // How many of the points each other part holds, and how many any of them does.
  const held = near.map(() => 0);
  let filled = 0;
  for (const point of points) {
    let any = false;
    near.forEach((each, at) => {
      if (within(each.other, each.frame, thickness, point)) {
        held[at] = (held[at] as number) + 1;
        any = true;
      }
    });
    filled += any ? 1 : 0;
  }
  const most = Math.max(0, ...held);
  if (most === 0 || most < PIN_LEAST * samples.length) {
    return [];
  }
  const pins = near.filter((_, at) => (held[at] as number) > 0);
  // Out from each point of the edge, as far as a pin holds the material around it.
  const holds = (point: Point) =>
    pins.some((each) =>
      within(each.other, each.frame, thickness, world(point)),
    ) && material(base, point);
  // It ends at the edge of the part at the latest, where its material ends.
  let reach = 0;
  for (const { at, out } of edgeOut(hole, step)) {
    let length = REACH_STEP;
    while (holds([at[0] + out[0] * length, at[1] + out[1] * length])) {
      reach = Math.max(reach, length);
      length += REACH_STEP;
    }
  }
  return [
    {
      hole: number,
      pin: others.indexOf(near[held.indexOf(most)] as (typeof others)[0]),
      filled: filled / samples.length,
      reach: Math.round(reach * 100) / 100,
      slot: number === OPEN_SLOT || holeShape(hole)?.kind === "slot",
      at: [box.left + box.width / 2, box.top + box.height / 2],
    },
  ];
}

/** A fit of a hole as kept for its part: its pin by its place among the parts near it. */
type KeptFit = Omit<HoleFit, "part" | "pin"> & { readonly pin: number };

/**
 * The fits of the holes of each part as last worked out, with the key of all that they
 * come from: where it lies, how thick it is, and the parts near it, where they lie. A
 * part is the same object while its drawing stays as it is, also in the copy of a
 * document that a worker checks, so an edit elsewhere leaves its fits as they are.
 */
const keptFits = new WeakMap<
  SolidPart,
  { readonly key: string; readonly fits: readonly KeptFit[] }
>();

/** A number of each part, given once, by which the key of the fits of a part names a part near it. */
const partNumbers = new WeakMap<SolidPart, number>();

let numbered = 0;

function partNumber(part: SolidPart): number {
  let number = partNumbers.get(part);
  if (number === undefined) {
    number = numbered;
    numbered += 1;
    partNumbers.set(part, number);
  }
  return number;
}

/**
 * Whether a pin is larger than its hole: it reaches into the material around it further
 * than the material gives and than the kerf by which the outlines of a press fit
 * overlap, where they make up for one.
 */
export function pinTight(fit: HoleFit, kerf = 0): boolean {
  return fit.reach > PIN_TOLERANCE + kerf;
}

/**
 * Whether a pin is loose in its hole: it fills clearly less of it than a fitting pin, so
 * that it turns loose or doesn't grip. A slot leaves room for a pin to slide by design,
 * and a hole that turns on its pin by a hinge of the assembly turns by design.
 */
export function pinLoose(fit: HoleFit, turns = false): boolean {
  return !fit.slot && !turns && !pinTight(fit) && fit.filled < PIN_FILL;
}

/** The kerf in mm that the outlines of a part make up for themselves, as those of a box or a kit with its kerf. */
export function ownKerf(chosen: ChosenPart, document?: Document): number {
  const id = (chosen.part.sources[0] as { readonly object: Id }).object;
  const group = document?.groups?.[document.objects[id]?.group ?? ""];
  return group?.box?.kerf ?? group?.mechanism?.kerf ?? 0;
}

/** A hole of a placed part with its pin, and whether the pin is tight or loose in it. */
export interface PinFit {
  readonly fit: HoleFit;
  readonly tight: boolean;
  readonly loose: boolean;
}

/**
 * How each hole of the placed parts fits its pin. The check of the drawing and the check
 * of a build both tell it this way.
 *
 * - A hole and a pin whose outlines make up for a kerf of their own, as those of a box or
 *   a kit with its kerf, overlap by half of each kerf in the drawing.
 * - A hole that turns on its pin by a hinge of the assembly turns loose by design, such
 *   as the knuckles of a lid on the pin of its hinge, the discs of a lock on their axle, or
 *   an axle in both walls that hold it, by its one hinge on either.
 *
 * Of the slots by which two parts go into each other, crossed as the cards of a crate or
 * side by side as the teeth of a comb, only the tightest counts.
 *
 * Without a document, the parts make up for no kerf and nothing turns.
 */
export function pinFits(
  placed: readonly ChosenPart[],
  thickness: number,
  document?: Document,
): PinFit[] {
  const kerfOf = (chosen: ChosenPart) => ownKerf(chosen, document);
  const root = glueGroups(placed);
  const joints = Object.values(document?.assembly?.joints ?? {});
  const hinges = joints.filter((joint) => joint.kind === "hinge");
  const still = stillGroups(placed, joints, root);
  // A hinge turns its part, and what is glued on it, on its base, or on the world; on
  // another part that stands still to its base only where it runs through the hole.
  const turns = (fit: HoleFit, one: string, other: string) =>
    one !== other &&
    fit.hole !== OPEN_SLOT &&
    hinges.some(
      (joint) =>
        movesTo(joint, one, other, root, still) &&
        (joint.base === null ||
          root(joint.base) === other ||
          runsThrough(joint, fit, thickness)),
    );
  const fits = holeFits(placed, thickness);
  const tightest = new Map<string, HoleFit>();
  const pairOf = (fit: HoleFit) =>
    [fit.part.part.id, fit.pin.part.id].sort().join(" ");
  for (const fit of fits.filter((each) => each.hole === OPEN_SLOT)) {
    const before = tightest.get(pairOf(fit));
    if (!before || fit.reach > before.reach) {
      tightest.set(pairOf(fit), fit);
    }
  }
  const counted = fits.filter(
    (fit) => fit.hole !== OPEN_SLOT || tightest.get(pairOf(fit)) === fit,
  );
  return counted.map((fit) => {
    const tight = pinTight(fit, (kerfOf(fit.part) + kerfOf(fit.pin)) / 2);
    const [hole, pin] = [root(fit.part.part.id), root(fit.pin.part.id)];
    return {
      fit,
      tight,
      loose:
        !tight && pinLoose(fit, turns(fit, hole, pin) || turns(fit, pin, hole)),
    };
  });
}

/** Whether a hinge runs through a hole, along its axis and within its edge. */
function runsThrough(joint: Joint, fit: HoleFit, thickness: number): boolean {
  const { part, placement } = fit.part;
  const frame = frameOf(placement);
  const { width, height } = lineBox(part.holeLines[fit.hole] as Point[]);
  return throughHole(
    joint,
    worldPoint(
      frame,
      [fit.at[0] - part.box.x, fit.at[1] - part.box.y],
      thickOf(placement, thickness) / 2,
    ),
    frame.normal,
    Math.min(width, height) / 2,
  );
}
