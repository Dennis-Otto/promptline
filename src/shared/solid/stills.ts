/**
 * The pictures of the 3D model that Promptline renders itself, without SolidCraft, as
 * the steps of an assembly guide show them: the parts placed so far, the new parts of
 * the step lifted out of their place along the way that they go in, with an arrow to
 * where they go, and the camera aimed at them from where they show best, as aim.ts aims
 * the views of SolidCraft. The window draws each plan with three.js, lit with shadows
 * on a floor, so that the depth of the piece shows (src/renderer/model3d/index.ts).
 *
 * Plain functions, so that the window and the tests plan alike.
 */
import type { Vector } from "../document/assembly.ts";
import {
  aimAt,
  type Closer,
  eyeOf,
  radiusOf,
  unionOf,
  type WorldBox,
} from "./aim.ts";
import { apartMoves, firstWays, type InWayToo, type Peg } from "./apart.ts";
import type { ModelPart, SolidModel } from "./model.ts";
import {
  freeDistance,
  inPlate,
  partBox,
  pegClear,
  pegsOf,
  plateHit,
  platePieces,
  SIGHT_START,
} from "./plates.ts";
import { LOOK_ANGLES, type Look, type Pose } from "./views.ts";

/** What a picture shows, as the chat asks it. */
export interface StillAsk {
  /** How many parts show, in the order that place_parts placed them; all where null. */
  readonly parts: number | null;
  /** The parts that the step adds, by their places from 1 in that order. */
  readonly focus: readonly number[];
  /** From where the camera looks; null where it aims at the focus from where it shows best. */
  readonly look: Look | null;
  /** Where the joints stand, by their names. */
  readonly pose: Pose;
  /** Whether the parts show apart, as an exploded view. */
  readonly apart: boolean;
  /** Whether the new parts show lifted out of their place, with an arrow to it. */
  readonly lift: boolean;
  /** Whether a new part that is small in the picture shows large as well, beside it. */
  readonly detail?: boolean;
  /**
   * Whether only the ways of the parts count, each of many alike ones its own, as in an
   * animation, which has a camera of its own and no arrows: the camera then looks at all
   * that shows, as looking for what hides the new parts took most of the time of a plan.
   */
  readonly each?: boolean;
}

/** A close look at a small new part, which shows in a circle beside the picture. */
export interface StillDetail {
  /** The middle of what it shows, and how far round it, in mm. */
  readonly target: Vector;
  readonly radius: number;
}

/** An arrow from where a new part comes to where it goes, in the world, in mm. */
export interface StillArrow {
  readonly from: Vector;
  readonly to: Vector;
  /** The radius of its shaft, in mm; its head is wider. */
  readonly thick: number;
}

/** What the window draws for a picture. */
export interface StillPlan {
  /** The parts that show, by their ids. */
  readonly shown: readonly string[];
  /** The new parts, which show in the colour of the step. */
  readonly focus: readonly string[];
  /** How far parts move from where they lie, by their ids, in mm: lifted or apart. */
  readonly moves: Readonly<Record<string, Vector>>;
  readonly arrows: readonly StillArrow[];
  /** The parts that hide the new ones, which show see-through. */
  readonly through: readonly string[];
  /**
   * The new parts that go in only through parts that the picture shows placed before
   * them, along their holes or as nothing else lets them, each with those parts, by
   * their ids in the order of the parts: such a part goes in before them, and the
   * picture would show it and its arrows through them.
   */
  readonly blocked: readonly {
    readonly part: string;
    readonly by: readonly string[];
  }[];
  /** The heading and the pitch of the camera, in radians, as aim.ts takes them. */
  readonly yaw: number;
  readonly pitch: number;
  /** The middle of what the picture shows, and how far round it, in mm. */
  readonly target: Vector;
  readonly radius: number;
  readonly pose: Pose;
  /** The height of the floor under all that shows, which takes the shadows, in mm. */
  readonly floor: number;
  /** The close look at a small new part, where the picture was asked for one; null without. */
  readonly detail: StillDetail | null;
  /** Whether the look asked for shows the parts of the picture nearly only by their edges. */
  readonly edgeOn: boolean;
}

/** The gap between a lifted part and its place, as a share of the size of what shows, and its least and most in mm. */
export const LIFT_SHARE = 0.18;
export const LEAST_LIFT = 10;
export const MOST_LIFT = 80;

/** Where an arrow starts and ends in the gap, as shares of it from the place. */
const ARROW_START = 0.85;
const ARROW_END = 0.12;

/** The radius of the shaft of an arrow, as a share of the size of what shows, and its least in mm. */
export const ARROW_SHARE = 0.005;
export const LEAST_ARROW = 0.4;

/**
 * How far a side of a part must face the camera, as the cosine to it, for an arrow
 * beside that side: a side that faces away hides its arrow behind the part.
 */
const SIDE_FACING = 0.3;

/** How many new parts a picture looks at with all the pieces of their faces; more each with fewer. */
const FEW_FOCUS = 4;

/**
 * How many parts of one shape a picture lifts at most: of more, as the 24 profiles of a
 * tyre, one shows how they go in, the others in their places, where the arrows of all
 * would lie in a tangle.
 */
export const MOST_ALIKE = 6;

/** The corners above that show the depth of a piece. */
const CORNERS = (
  ["front-right", "front-left", "back-right", "back-left"] as const
).map((look) => LOOK_ANGLES[look]);

/** How small a new part is, as a share of the size of what shows, for a close look at it. */
const SMALL_SHARE = 0.12;

/** How far round a small new part, with where it goes, a close look at it reaches, as a share of their size. */
const DETAIL_ROUND = 1.2;

/** The most that a close look shows, as a share of the size of what shows: of more, it shows hardly more than the picture. */
const DETAIL_SHARE = 0.35;

/** How far a small part is lifted where a close look shows it, and how thick its arrow is, as shares of its own size. */
const SMALL_LIFT = 2;
const SMALL_ARROW = 0.08;

/**
 * How much of their faces parts must turn toward the camera on average, as the cosine
 * to it, for a picture to show more than their edges.
 */
const LEAST_FACING = 0.15;

/**
 * The share of the room before the next part in its way, beyond what it clears, that a
 * lifted part takes at most, so that it shows apart from that part too.
 */
export const ROOM_SHARE = 0.75;

/** How far boxes must reach into each other, in mm, for a part to come clear of another. */
const CLEAR_TOUCH = 0.01;

/**
 * A part lifted out of its place: its box where it lies, the way that it goes, a unit
 * vector, and the axis along which it goes most, how far it goes before it is clear of
 * the parts that it goes into, and the gap beyond.
 */
interface Lifted {
  readonly id: string;
  /** The parts glued on it, which go with it. */
  readonly with: readonly string[];
  readonly box: WorldBox;
  readonly axis: number;
  readonly direction: Vector;
  readonly clear: number;
  readonly gap: number;
}

/**
 * The arrows of a lifted part, beside it, where the camera sees them: one beside each
 * side across the way that it goes that faces the camera, else beside the one that
 * faces it most; between the part and its place, an arrow would hide behind the part.
 */
function liftArrows(lifted: Lifted, eye: Vector, thick: number): StillArrow[] {
  const { box, axis, direction, clear, gap } = lifted;
  // From the middle of the part to the end of what it clears, where the gap begins.
  const half = [0, 1, 2].reduce(
    (sum, each) =>
      sum +
      (Math.abs(direction[each] as number) *
        ((box.max[each] as number) - (box.min[each] as number))) /
        2,
    0,
  );
  const start = clear - half;
  const across = [0, 1, 2].filter((each) => each !== axis);
  const facing = across.filter(
    (each) => Math.abs(eye[each] as number) >= SIDE_FACING,
  );
  const sides =
    facing.length > 0
      ? facing
      : [
          across.reduce((best, each) =>
            Math.abs(eye[each] as number) > Math.abs(eye[best] as number)
              ? each
              : best,
          ),
        ];
  return sides.map((side) => {
    const toward = (eye[side] as number) >= 0 ? 1 : -1;
    // Beside the side, by more than the head of the arrow is wide.
    const beside = middle(box).map((value, each) =>
      each === side
        ? (toward > 0 ? (box.max[side] as number) : (box.min[side] as number)) +
          toward * 3.5 * thick
        : value,
    ) as unknown as Vector;
    return {
      from: along(beside, direction, start + ARROW_START * gap),
      to: along(beside, direction, start + ARROW_END * gap),
      thick,
    };
  });
}

/**
 * The parts of the model in the order that one assembles them: those that place_parts
 * placed in its order, then the others as the model has them.
 */
export function stillOrder(
  model: SolidModel,
  placed: readonly string[],
): string[] {
  const ids = new Set(model.parts.map((part) => part.id));
  const first = placed.filter((id) => ids.has(id));
  const seen = new Set(first);
  return [
    ...first,
    ...model.parts.flatMap((part) => (seen.has(part.id) ? [] : [part.id])),
  ];
}

/** How near a normal of a plate lies to an axis of the world, as 1 less a part of this, to count as along it. */
const ALONG = 1 - 1e-6;

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** A box moved by a vector. */
function moved(box: WorldBox, by: Vector): WorldBox {
  return {
    min: box.min.map((value, axis) => value + (by[axis] as number)) as never,
    max: box.max.map((value, axis) => value + (by[axis] as number)) as never,
  };
}

/** The middle of a box. */
function middle(box: WorldBox): Vector {
  return box.min.map(
    (value, axis) => (value + (box.max[axis] as number)) / 2,
  ) as unknown as Vector;
}

/** A point along a direction from another, by a length. */
function along(from: Vector, direction: Vector, length: number): Vector {
  return from.map(
    (value, axis) => value + (direction[axis] as number) * length,
  ) as unknown as Vector;
}

/** How much of their faces parts turn toward the camera on average, by their size: 0 for plates seen by their edges alone. */
function facingOf(parts: readonly ModelPart[], eye: Vector): number {
  const area = (part: ModelPart) => part.width * part.height;
  const whole = parts.reduce((sum, part) => sum + area(part), 0);
  return whole === 0
    ? 1
    : parts.reduce(
        (sum, part) => sum + area(part) * Math.abs(dot(part.frame.normal, eye)),
        0,
      ) / whole;
}

/**
 * The close look at the new part nearest to the camera, with where it goes, where the
 * largest of the new parts is small beside all that shows; null else.
 */
function detailOf(
  parts: readonly { readonly own: WorldBox; readonly drawn: WorldBox }[],
  whole: number,
  eye: Vector,
): StillDetail | null {
  if (parts.some(({ own }) => radiusOf(own) > SMALL_SHARE * whole)) {
    return null;
  }
  const { own, drawn } = parts.reduce((best, each) =>
    dot(middle(each.own), eye) > dot(middle(best.own), eye) + 1e-9
      ? each
      : best,
  );
  const both = unionOf([own, drawn]);
  const radius = DETAIL_ROUND * radiusOf(both);
  return radius > DETAIL_SHARE * whole
    ? null
    : { target: middle(both), radius };
}

/**
 * The lifted parts that a picture shows in their places after all: of more than a few
 * of one shape, all but the one whose way comes most toward the camera and up.
 */
function resting(
  lifted: readonly Lifted[],
  partOf: (id: string) => ModelPart,
  eye: Vector,
): Set<string> {
  const alike = new Map<string, Lifted[]>();
  for (const each of lifted) {
    const { form } = partOf(each.id);
    alike.set(form, [...(alike.get(form) ?? []), each]);
  }
  const toward = ({ direction }: Lifted) => dot(direction, eye) + direction[2];
  return new Set(
    [...alike.values()].flatMap((group) => {
      const shows = group.reduce((best, each) =>
        toward(each) > toward(best) + 1e-9 ? each : best,
      );
      return group.length > MOST_ALIKE
        ? group.flatMap((each) =>
            each === shows ? [] : [each.id, ...each.with],
          )
        : [];
    }),
  );
}

/** The parts glued on a part, through each other, those that go with it, the part itself first. */
function withGlued(
  id: string,
  parts: readonly ModelPart[],
  goes: (part: string) => boolean,
): string[] {
  const found = [id];
  for (let at = 0; at < found.length; at += 1) {
    for (const part of parts) {
      if (part.on === found[at] && !found.includes(part.id) && goes(part.id)) {
        found.push(part.id);
      }
    }
  }
  return found;
}

/** The pegs of each model, between all its parts, found once: those of the parts that show are among them. */
const modelPegs = new WeakMap<SolidModel, readonly Peg[]>();

function pegsOfModel(model: SolidModel): readonly Peg[] {
  let pegs = modelPegs.get(model);
  if (!pegs) {
    pegs = pegsOf(model.parts, model.thickness);
    modelPegs.set(model, pegs);
  }
  return pegs;
}

/**
 * How far a part that comes off one way must go before it is clear of the parts it
 * goes into: those whose boxes it reaches into, its own size along the way at most,
 * and what passes through its holes, or through whose holes it passes, all the way.
 */
function clearOf(
  id: string,
  box: WorldBox,
  axis: number,
  sign: 1 | -1,
  others: ReadonlyMap<string, WorldBox>,
  pegs: readonly Peg[],
  parts: ReadonlyMap<string, ModelPart>,
  thickness: number,
): number {
  const size = (box.max[axis] as number) - (box.min[axis] as number);
  let clear = 0;
  for (const other of others.values()) {
    const into = [0, 1, 2].every(
      (each) =>
        Math.min(box.max[each] as number, other.max[each] as number) -
          Math.max(box.min[each] as number, other.min[each] as number) >
        CLEAR_TOUCH,
    );
    if (into) {
      const reach =
        sign > 0
          ? (other.max[axis] as number) - (box.min[axis] as number)
          : (box.max[axis] as number) - (other.min[axis] as number);
      clear = Math.max(clear, Math.min(size, reach));
    }
  }
  for (const peg of pegs) {
    const partner = peg.one === id ? peg.other : peg.one;
    if (
      peg.axis === axis &&
      (peg.one === id || peg.other === id) &&
      others.has(partner)
    ) {
      clear = Math.max(clear, pegClear(peg, parts, thickness, id, sign));
    }
  }
  return clear;
}

/**
 * The plan of a picture of the model: what shows, what moves and how, the arrows and the
 * camera. `order` is the order of the parts, as stillOrder gives it; the focus must lie
 * within the parts that show, as the tool checks before.
 */
export function stillPlan(
  model: SolidModel,
  order: readonly string[],
  ask: StillAsk,
): StillPlan {
  const shown = order.slice(0, ask.parts ?? order.length);
  const shownSet = new Set(shown);
  const byId = new Map(model.parts.map((part) => [part.id, part]));
  const rest = new Map(
    shown.map((id) => [
      id,
      partBox(byId.get(id) as ModelPart, model.thickness),
    ]),
  );
  const focus = [
    ...new Set(
      ask.focus.flatMap((place) => {
        const id = shown[place - 1];
        return id === undefined ? [] : [id];
      }),
    ),
  ];
  const all = unionOf([...rest.values()]);
  const focusSet = new Set(focus);
  const others = shown.filter((id) => !focusSet.has(id));
  const placeOf = new Map(order.map((id, at) => [id, at]));
  const moves: Record<string, Vector> = {};
  const lifted: Lifted[] = [];
  const blocked: { part: string; by: string[] }[] = [];
  const gap = Math.min(
    MOST_LIFT,
    Math.max(LEAST_LIFT, LIFT_SHARE * radiusOf(all) * 2),
  );
  // The parts that hold each other by a hole among those that show, as a wheel on its axle.
  const pegs = pegsOfModel(model).filter(
    (peg) => shownSet.has(peg.one) && shownSet.has(peg.other),
  );
  if (ask.apart) {
    for (const [id, move] of apartMoves(rest, pegs)) {
      moves[id] = move;
    }
  } else if (ask.lift && focus.length > 0 && others.length > 0) {
    // A part comes onto others: the first lies where it lies. The new parts come off
    // before all the others, the way that they go in backwards; one that nothing lets
    // go comes off as the model comes apart.
    const placed = new Map(shown.map((id, at) => [id, at]));
    const still = new Map(others.map((id) => [id, rest.get(id) as WorldBox]));
    const partOf = (id: string) => byId.get(id) as ModelPart;
    const none: Vector = [0, 0, 0];
    const clears = new Map<string, number>();
    const clearFor = (id: string, way: Vector) => {
      const axis = way.findIndex((value) => value !== 0);
      const key = `${id} ${way.join(" ")}`;
      let clear = clears.get(key);
      if (clear === undefined) {
        clear = clearOf(
          id,
          rest.get(id) as WorldBox,
          axis,
          way[axis] as 1 | -1,
          still,
          pegs,
          byId,
          model.thickness,
        );
        clears.set(key, clear);
      }
      return clear;
    };
    // A part whose box lies in the way lies in it only where its material meets that of
    // the new part before it has come clear and shows apart: the frame of a car with
    // large cut-outs lets a part through them.
    const inWayToo: InWayToo = (id, other, way) => {
      const reach = clearFor(id, way) + LEAST_LIFT / ROOM_SHARE;
      return (
        freeDistance(
          partOf(id),
          [{ part: partOf(other), move: none }],
          model.thickness,
          way,
          reach,
        ) < reach
      );
    };
    const first = firstWays(focus, rest, pegs, inWayToo);
    const centre = middle(all);
    for (const id of focus) {
      // A part glued on another new one goes with it, and its arrow says it.
      if (id in moves) {
        continue;
      }
      const box = rest.get(id) as WorldBox;
      const partners = new Set(
        pegs.flatMap((peg) =>
          peg.one === id ? [peg.other] : peg.other === id ? [peg.one] : [],
        ),
      );
      const blockers = others
        .filter((other) => !partners.has(other))
        .map((other) => ({ part: partOf(other), move: none }));
      // How far it can go a way, beyond what it clears, before another part.
      const roomOf = (direction: Vector, clear: number) =>
        freeDistance(
          partOf(id),
          blockers,
          model.thickness,
          direction,
          clear + gap / ROOM_SHARE,
        ) - clear;
      // A plate that lies at a slant, as a windscreen, where nothing holds it by a hole:
      // off its face outward, else along its slant from above, else off its other
      // face, the first way that has room; off its face outward through what it lies
      // against where none has.
      const { normal, x: across, down } = partOf(id).frame;
      const out =
        dot(
          normal,
          middle(box).map(
            (value, axis) => value - (centre[axis] as number),
          ) as unknown as Vector,
        ) >= 0
          ? 1
          : -1;
      const outward = normal.map((value) => out * value) as unknown as Vector;
      const slope = Math.abs(across[2]) >= Math.abs(down[2]) ? across : down;
      const slanted =
        partners.size === 0 && normal.every((value) => Math.abs(value) < ALONG)
          ? ([
              outward,
              slope.map((value) =>
                slope[2] < 0 ? -value : value,
              ) as unknown as Vector,
              outward.map((value) => -value) as unknown as Vector,
            ].find(
              (direction) => ROOM_SHARE * roomOf(direction, 0) >= LEAST_LIFT,
            ) ?? outward)
          : undefined;
      const direction = slanted ?? (first.get(id) as Vector);
      const axis = direction.reduce(
        (most, value, each) =>
          Math.abs(value) > Math.abs(direction[most] as number) ? each : most,
        0,
      );
      const clear = slanted ? 0 : clearFor(id, direction);
      // A part that goes in only through a part placed before it goes in before that
      // part: the parts in its way before it has come clear and shows apart.
      const reach = clear + LEAST_LIFT / ROOM_SHARE;
      const by = others.filter(
        (other) =>
          (placeOf.get(other) as number) < (placeOf.get(id) as number) &&
          !partners.has(other) &&
          freeDistance(
            partOf(id),
            [{ part: partOf(other), move: none }],
            model.thickness,
            direction,
            reach,
          ) < reach,
      );
      if (by.length > 0) {
        blocked.push({ part: id, by });
      }
      // As far as the gap, or less where another part lies beyond, so that it shows
      // apart from that part too; the parts that hold it by holes yield.
      const room = roomOf(direction, clear);
      // A small part that a close look shows, near its place, so that both fill it.
      const own =
        ask.detail && radiusOf(box) <= SMALL_SHARE * radiusOf(all)
          ? Math.min(gap, Math.max(LEAST_LIFT, SMALL_LIFT * radiusOf(box)))
          : gap;
      const space =
        ROOM_SHARE * room >= LEAST_LIFT
          ? Math.min(own, ROOM_SHARE * room)
          : own;
      const lift = along([0, 0, 0], direction, clear + space);
      // What is glued on it goes with it where it comes in this step or after it: a
      // part placed before it lies where it lies already.
      const goes = (each: string) =>
        shownSet.has(each) &&
        !(each in moves) &&
        (focusSet.has(each) ||
          (placed.get(each) as number) > (placed.get(id) as number));
      const going = withGlued(id, model.parts, goes);
      for (const each of going) {
        moves[each] = lift;
      }
      lifted.push({
        id,
        with: going.slice(1),
        box,
        axis,
        direction,
        clear,
        gap: space,
      });
    }
  }
  const drawn = new Map(
    [...rest].map(([id, box]) => [id, moved(box, moves[id] ?? [0, 0, 0])]),
  );
  // The floor under the parts where they lie and where they show, so that a part lifted
  // up casts its shadow where it goes.
  const floorOf = () =>
    Math.min(
      ...[...rest].map(
        ([id, box]) => box.min[2] + Math.min(0, moves[id]?.[2] ?? 0),
      ),
    );
  const given = ask.look ? LOOK_ANGLES[ask.look] : null;
  // Whether the look asked for shows the new parts, or those that they go onto, nearly
  // only by their edges, as walls from right above, so that nobody sees where they go.
  const edgeOn =
    given !== null &&
    [focus, others].some(
      (ids) =>
        facingOf(
          ids.map((id) => byId.get(id) as ModelPart),
          eyeOf(...given),
        ) < LEAST_FACING,
    );
  if (focus.length === 0 || ask.each) {
    const whole = unionOf([...drawn.values()]);
    const [yaw, pitch] = given ?? LOOK_ANGLES["front-right"];
    return {
      shown,
      focus,
      moves,
      arrows: [],
      through: [],
      blocked,
      yaw,
      pitch,
      target: middle(whole),
      radius: radiusOf(whole),
      pose: ask.pose,
      floor: floorOf(),
      detail: null,
      edgeOn,
    };
  }
  // A new part frames both where it comes from and where it goes. What hides it, its
  // faces where it shows against the plates of the others: their holes and cut-outs
  // hide nothing.
  const still: Vector = [0, 0, 0];
  const plate = (at: number) => {
    const id = others[at] as string;
    return { part: byId.get(id) as ModelPart, move: moves[id] ?? still };
  };
  // Fewer pieces of each of many new parts, as the 24 bars of a tyre, so that the
  // camera looks for as many lines of sight as for a few.
  const share = Math.min(1, FEW_FOCUS / focus.length);
  const closer = (): Closer => ({
    pieces: focus.flatMap((id) =>
      platePieces(
        byId.get(id) as ModelPart,
        model.thickness,
        moves[id] ?? still,
        share,
      ),
    ),
    hits: (at, from, toward) => {
      const { part, move } = plate(at);
      return plateHit(part, model.thickness, move, from, toward, SIGHT_START);
    },
    holds: (at, point) => {
      const { part, move } = plate(at);
      return inPlate(part, model.thickness, point, move);
    },
  });
  const aimed = (among: readonly (readonly [number, number])[] | null) =>
    aimAt(
      focus.map((id) => {
        const box = rest.get(id) as WorldBox;
        return unionOf([box, moved(box, moves[id] ?? still)]);
      }),
      others.map((id) => drawn.get(id) as WorldBox),
      given,
      closer(),
      among,
    );
  const partOfId = (id: string) => byId.get(id) as ModelPart;
  // Of many of one shape, one lifted, the others in their places, which another corner
  // may show better, as the tyre of a wheel from the side of that wheel: from a corner
  // all the same, as most of the profiles of a tyre face the front, which shows no wheel.
  let aim = aimed(null);
  let rests = resting(lifted, partOfId, eyeOf(aim.yaw, aim.pitch));
  if (rests.size > 0) {
    const lifts = { ...moves };
    const rested = () => {
      for (const [id, move] of Object.entries(lifts)) {
        if (rests.has(id)) {
          delete moves[id];
        } else {
          moves[id] = move;
        }
      }
    };
    rested();
    aim = aimed(CORNERS);
    rests = resting(lifted, partOfId, eyeOf(aim.yaw, aim.pitch));
    rested();
  }
  const eye = eyeOf(aim.yaw, aim.pitch);
  const thick = Math.max(LEAST_ARROW, ARROW_SHARE * radiusOf(all) * 2);
  const going = lifted.filter((each) => !rests.has(each.id));
  const arrows = going.flatMap((each) =>
    liftArrows(
      each,
      eye,
      ask.detail
        ? Math.max(
            LEAST_ARROW,
            Math.min(thick, SMALL_ARROW * radiusOf(each.box)),
          )
        : thick,
    ),
  );
  return {
    shown,
    focus,
    moves,
    arrows,
    through: aim.through.map((at) => others[at] as string),
    blocked,
    yaw: aim.yaw,
    pitch: aim.pitch,
    target: aim.target,
    radius: aim.radius,
    pose: ask.pose,
    floor: floorOf(),
    detail: ask.detail
      ? detailOf(
          (going.length > 0 ? going.map((each) => each.id) : focus).map(
            (id) => ({
              own: rest.get(id) as WorldBox,
              drawn: moved(rest.get(id) as WorldBox, moves[id] ?? still),
            }),
          ),
          radiusOf(all),
          eye,
        )
      : null,
    edgeOn,
  };
}
