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
import { type Vector, worldPoint } from "../document/assembly.ts";
import { aimAt, eyeOf, radiusOf, unionOf, type WorldBox } from "./aim.ts";
import { apartMoves } from "./apart.ts";
import type { ModelPart, SolidModel } from "./model.ts";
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
  /** The heading and the pitch of the camera, in radians, as aim.ts takes them. */
  readonly yaw: number;
  readonly pitch: number;
  /** The middle of what the picture shows, and how far round it, in mm. */
  readonly target: Vector;
  readonly radius: number;
  readonly pose: Pose;
  /** The height of the floor under all that shows, which takes the shadows, in mm. */
  readonly floor: number;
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

/** A part lifted out of its place: its box where it lies, along which axis and which way. */
interface Lifted {
  readonly box: WorldBox;
  readonly axis: number;
  readonly direction: Vector;
}

/**
 * The arrows of a lifted part, beside it, where the camera sees them: one beside each
 * side across the way that it goes that faces the camera, else beside the one that
 * faces it most; between the part and its place, an arrow would hide behind the part.
 */
function liftArrows(
  lifted: Lifted,
  eye: Vector,
  gap: number,
  thick: number,
): StillArrow[] {
  const { box, axis, direction } = lifted;
  const half = ((box.max[axis] as number) - (box.min[axis] as number)) / 2;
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
      from: along(beside, direction, half + ARROW_START * gap),
      to: along(beside, direction, half + ARROW_END * gap),
      thick,
    };
  });
}

/** The box of a part in the world where it lies, as thick as the material. */
export function partBox(part: ModelPart, thickness: number): WorldBox {
  const corners = [0, thickness].flatMap((depth) =>
    (
      [
        [0, 0],
        [part.width, 0],
        [0, part.height],
        [part.width, part.height],
      ] as const
    ).map((point) => worldPoint(part.frame, [point[0], point[1]], depth)),
  );
  const side = (pick: (...values: number[]) => number) =>
    [0, 1, 2].map((axis) =>
      pick(...corners.map((corner) => corner[axis] as number)),
    ) as unknown as Vector;
  return { min: side(Math.min), max: side(Math.max) };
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

/** The parts glued on a part, through each other, the part itself first. */
function withGlued(id: string, parts: readonly ModelPart[]): string[] {
  const found = [id];
  for (let at = 0; at < found.length; at += 1) {
    for (const part of parts) {
      if (part.on === found[at] && !found.includes(part.id)) {
        found.push(part.id);
      }
    }
  }
  return found;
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
  const moves: Record<string, Vector> = {};
  const lifted: Lifted[] = [];
  const gap = Math.min(
    MOST_LIFT,
    Math.max(LEAST_LIFT, LIFT_SHARE * radiusOf(all) * 2),
  );
  if (ask.apart) {
    for (const [id, move] of apartMoves(rest)) {
      moves[id] = move;
    }
  } else if (ask.lift && focus.length > 0 && others.length > 0) {
    // A part comes onto others: the first lies where it lies.
    const ways = apartMoves(rest);
    for (const id of focus) {
      // A part glued on another new one goes with it, and its arrow says it.
      if (id in moves) {
        continue;
      }
      const box = rest.get(id) as WorldBox;
      // The way that it comes off, which apartMoves gives each part, is the way in backwards.
      const way = ways.get(id) as Vector;
      const axis = way.findIndex((value) => value !== 0);
      const direction = way.map(Math.sign) as unknown as Vector;
      const size = (box.max[axis] as number) - (box.min[axis] as number);
      const lift = along([0, 0, 0], direction, size + gap);
      for (const each of withGlued(id, model.parts)) {
        if (shownSet.has(each) && !(each in moves)) {
          moves[each] = lift;
        }
      }
      lifted.push({ box, axis, direction });
    }
  }
  const drawn = new Map(
    [...rest].map(([id, box]) => [id, moved(box, moves[id] ?? [0, 0, 0])]),
  );
  // The floor under the parts where they lie and where they show, so that a part lifted
  // up casts its shadow where it goes.
  const floor = Math.min(
    ...[...rest.values(), ...drawn.values()].map((box) => box.min[2] as number),
  );
  const given = ask.look ? LOOK_ANGLES[ask.look] : null;
  if (focus.length === 0) {
    const whole = unionOf([...drawn.values()]);
    const [yaw, pitch] = given ?? LOOK_ANGLES["front-right"];
    return {
      shown,
      focus,
      moves,
      arrows: [],
      through: [],
      yaw,
      pitch,
      target: middle(whole),
      radius: radiusOf(whole),
      pose: ask.pose,
      floor,
    };
  }
  // A new part frames both where it comes from and where it goes.
  const aim = aimAt(
    focus.map((id) =>
      unionOf([rest.get(id) as WorldBox, drawn.get(id) as WorldBox]),
    ),
    others.map((id) => drawn.get(id) as WorldBox),
    given,
  );
  const eye = eyeOf(aim.yaw, aim.pitch);
  const thick = Math.max(LEAST_ARROW, ARROW_SHARE * radiusOf(all) * 2);
  const arrows = lifted.flatMap((each) => liftArrows(each, eye, gap, thick));
  return {
    shown,
    focus,
    moves,
    arrows,
    through: aim.through.map((at) => others[at] as string),
    yaw: aim.yaw,
    pitch: aim.pitch,
    target: aim.target,
    radius: aim.radius,
    pose: ask.pose,
    floor,
  };
}
