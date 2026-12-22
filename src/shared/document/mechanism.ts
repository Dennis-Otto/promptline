/**
 * Hinges and locks for the laser, as their decision record decides: a pin hinge for a
 * lid, a sliding latch and a number lock, each a kit of parts cut from one sheet, drawn
 * from a few numbers and kept by their group, so that the window and the chat make the
 * same and a change of a number draws the kit again. Every part keeps at least `minWeb`
 * of material round a hole and beside a slot, so that no web breaks; numbers that leave
 * less are refused with the least value that works. A part that turns or slides has the
 * clearance as play; the fit of each pin, axle, bolt and bar in its hole says how it
 * moves. The kits know where their parts lie in 3D and how they move, as joints of the
 * assembly, so that SolidCraft and the 3D view build them and move them.
 *
 * The living hinge by its bend radius gives the numbers of the slits of the "hinge"
 * generator: how long the bend is, and slits and bridges that the material keeps.
 *
 * Plain functions, so that the window, the chat and the tests take the same kits.
 */
import type { MessageKey } from "../i18n.ts";
import {
  type Facing,
  frameOf,
  type Joint,
  type Placement,
  type Vector,
  worldBox,
} from "./assembly.ts";
import { widened } from "./box.ts";
import { type Drawn, drawnMembers, type Member } from "./drawn-order.ts";
import { type Generator, generatorProblem } from "./generator.ts";
import {
  type Document,
  type DrawObject,
  type Group,
  type Id,
  type Layer,
  type Matrix,
  newId,
  type Style,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { singleLineFont } from "./single-line.ts";
import { capShare, movedPath, type OutlineFont } from "./text.ts";
import { KERF_WIDEST, webWidth } from "./web.ts";

export const MECHANISM_KINDS = ["pin-hinge", "latch", "number-lock"] as const;
export type MechanismKind = (typeof MECHANISM_KINDS)[number];

/** The least and the most thickness of the material that a kit works in, in mm. */
export const KIT_THICKNESS = [0.5, 20] as const;

/** What each kit takes: the thickness of its material, the kerf of the laser and the play of what moves, in mm. */
interface Common {
  readonly thickness: number;
  /** The width of the cut, which the outlines make up for: half of it outward, holes and slots narrower. */
  readonly kerf?: number | undefined;
  /** The play of a part that turns or slides, 0.2 mm unless given. */
  readonly clearance?: number | undefined;
}

/**
 * A hinge for a lid: knuckles on the lid and on the back of the box in turn, all one
 * shape, a tab round at its end about the hole of the pin, and the pin through them.
 */
export interface PinHinge extends Common {
  readonly kind: "pin-hinge";
  /** How many knuckles, 2 to 15: the 1st, 3rd, … on the lid, the others on the box. */
  readonly knuckles: number;
  /** The radius of the round end of a knuckle in mm; the least that keeps the web round the hole unless given. */
  readonly radius?: number | undefined;
  /** The diameter of a round pin that is bought, as a dowel or a rod, in mm; a square pin cut from the sheet unless given. */
  readonly pin?: number | undefined;
  /** How far the lid opens, in degrees; 110 unless given. */
  readonly opening?: number | undefined;
}

/** A sliding latch: a bolt in a track on the box that slides into a keeper on the lid. */
export interface Latch extends Common {
  readonly kind: "latch";
  /** How wide and how long the bolt is, and how far it slides into the keeper, in mm. */
  readonly width: number;
  readonly length: number;
  readonly travel: number;
}

/** A number lock: a disc with the digits 0 to 9 for each digit of its code on an axle, and a bar that drops into their notches at the code. */
export interface NumberLock extends Common {
  readonly kind: "number-lock";
  /** The code, 1 to 6 digits, one disc each. */
  readonly code: string;
  /** The diameter of the discs in mm. */
  readonly diameter: number;
}

export type Mechanism = PinHinge | Latch | NumberLock;

/** The kits of 3 mm material that the window offers first. */
export const MECHANISM_DEFAULTS: {
  readonly "pin-hinge": PinHinge;
  readonly latch: Latch;
  readonly "number-lock": NumberLock;
} = {
  "pin-hinge": { kind: "pin-hinge", thickness: 3, knuckles: 3, opening: 110 },
  latch: { kind: "latch", thickness: 3, width: 10, length: 50, travel: 12 },
  "number-lock": {
    kind: "number-lock",
    thickness: 3,
    code: "123",
    diameter: 30,
  },
};

/** The play of what turns or slides, in mm, unless a kit says another. */
export const CLEARANCE = 0.2;

/** The play between knuckles, and between the discs and washers of a lock, along their axle, in mm. */
export const STACK_GAP = 0.1;

/** The least height of the digits on a disc that the laser scores readably, in mm. */
export const LEAST_DIGIT = 2;

const round1 = (value: number) => Math.round(value * 10) / 10 + 0;
const ceil1 = (value: number) => Math.ceil(value * 10 - 1e-6) / 10 + 0;
const ceil2 = (value: number) => Math.ceil(value * 100 - 1e-6) / 100 + 0;
const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
const tidy6 = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
/** A length as the messages say it. */
const mm = (value: number) => String(Math.round(value * 100) / 100 + 0);

/**
 * The thinnest material that the kits leave round a hole or beside a slot, in mm. It is
 * the web that the check of the drawing asks for (webWidth), with the widest kerf of the
 * materials, so that the check finds no web of a kit thin, whatever material cuts it.
 */
export function minWeb(thickness: number): number {
  return webWidth(thickness, KERF_WIDEST);
}

/** The thinnest material between the columns of slits of a living hinge, in mm, which bends rather than breaks. */
export function flexWeb(thickness: number): number {
  return round1(Math.max(1, 0.4 * thickness));
}

/** The numbers of a pin hinge that its parts and its fit come from. */
function hingeNumbers(m: PinHinge) {
  const t = m.thickness;
  const clearance = m.clearance ?? CLEARANCE;
  const web = minWeb(t);
  // What turns in the holes of the lid's knuckles: the diagonal of a square pin, so
  // that it turns, or the diameter of a round one.
  const turning = m.pin === undefined ? t * Math.SQRT2 : m.pin;
  const hole = ceil2(turning + clearance);
  const least = ceil1(hole / 2 + web);
  const radius = m.radius ?? least;
  const stack = m.knuckles * t + (m.knuckles - 1) * STACK_GAP;
  return {
    t,
    clearance,
    web,
    turning,
    hole,
    least,
    radius,
    // The straight part of a knuckle: on the lid, and below it on the back wall.
    foot: round1(2 * radius + t),
    stack,
  };
}

/** The numbers of a latch that its parts and its fit come from. */
function latchNumbers(m: Latch) {
  const t = m.thickness;
  const clearance = m.clearance ?? CLEARANCE;
  const web = minWeb(t);
  const rail = Math.max(web, t);
  const knob = round1(Math.max(t, m.width / 2));
  return {
    t,
    clearance,
    web,
    rail,
    knob,
    grip: round1(knob + 2 * t),
    height: m.width + clearance + 2 * rail,
    base: rail + m.length,
    keeper: m.travel + clearance + rail,
    // Where the slot of the knob begins in the cover, its middle over that of the bolt.
    slot: rail + (m.length - knob - m.travel) / 2,
    leastWidth: round1(Math.max(t, 2 * web)),
    leastLength: ceil1(knob + m.travel + 2 * web),
  };
}

/** How high the digits of a lock's discs are, of a diameter. */
function digitHeight(m: NumberLock, diameter: number): number {
  const t = m.thickness;
  const clearance = m.clearance ?? CLEARANCE;
  const washer = ceil1((t * Math.SQRT2) / 2 + minWeb(t));
  const notch = round1(Math.max(2, t)) + clearance;
  const inner = washer + 0.5;
  const outer = diameter / 2 - notch - 0.5;
  return (
    Math.floor(
      Math.min(5, 0.6 * (outer - inner), 0.55 * ((inner + outer) / 2)) * 10,
    ) / 10
  );
}

/** The numbers of a number lock that its parts and its fit come from. */
function lockNumbers(m: NumberLock) {
  const t = m.thickness;
  const clearance = m.clearance ?? CLEARANCE;
  const web = minWeb(t);
  const radius = m.diameter / 2;
  const washer = ceil1((t * Math.SQRT2) / 2 + web);
  const drop = round1(Math.max(2, t));
  const notch = drop + clearance;
  const inner = washer + 0.5;
  const outer = radius - notch - 0.5;
  const bar = round1(Math.max(2 * t, 4));
  const count = m.code.length;
  // The discs hang 1 mm above the floor, between the side plates that stand on it.
  const axle = radius + 1;
  const rim = axle + radius;
  return {
    t,
    clearance,
    web,
    radius,
    hole: ceil2(t * Math.SQRT2 + clearance),
    washer,
    drop,
    notch,
    digits: { radius: (inner + outer) / 2, height: digitHeight(m, m.diameter) },
    bar,
    count,
    axle,
    rim,
    side: {
      width: round1(m.diameter + 2 * t),
      height: rim + bar + Math.max(web, t),
    },
    stack: (2 * count + 3) * t + (2 * count + 2) * STACK_GAP,
  };
}

const finite = (value: unknown, low: number, high: number) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= low &&
  value <= high;
const above = (value: unknown, high: number) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value > 0 &&
  value <= high;
const optional = (value: unknown, check: (value: unknown) => boolean) =>
  value === undefined || check(value);

/**
 * Why numbers make no kit: in a sentence for the chat, and as a text of the window with
 * the numbers in it, for the user's language.
 */
export interface KitRefusal {
  readonly says: string;
  readonly key: MessageKey;
  readonly values?: Readonly<Record<string, number>>;
}

/** Why the numbers of a pin hinge make no kit, or null. */
function hingeProblem(m: PinHinge): KitRefusal | null {
  if (!(Number.isInteger(m.knuckles) && m.knuckles >= 2 && m.knuckles <= 15)) {
    return {
      says: "A pin hinge has 2 to 15 knuckles.",
      key: "mechanism.refused.knuckles",
    };
  }
  if (!optional(m.radius, (value) => above(value, 100))) {
    return {
      says: "The knuckles of a pin hinge are round with a radius of more than 0 and up to 100 mm.",
      key: "mechanism.refused.radius",
    };
  }
  if (!optional(m.pin, (value) => above(value, 50))) {
    return {
      says: "A bought pin is more than 0 and up to 50 mm thick.",
      key: "mechanism.refused.pin",
    };
  }
  if (!optional(m.opening, (value) => above(value, 180))) {
    return {
      says: "A lid opens by more than 0 and up to 180 degrees.",
      key: "mechanism.refused.opening",
    };
  }
  const { hole, least, radius, web, t } = hingeNumbers(m);
  if (radius < least) {
    return {
      says: `The knuckles leave ${mm(Math.max(0, radius - hole / 2))} mm round the pin hole, less than the ${mm(web)} mm that ${mm(t)} mm material keeps whole: a radius of ${mm(least)} mm at least.`,
      key: "mechanism.refused.thinKnuckles",
      values: { thickness: t, least },
    };
  }
  return null;
}

/** Why the numbers of a latch make no kit, or null. */
function latchProblem(m: Latch): KitRefusal | null {
  if (!(above(m.width, 100) && above(m.length, 500) && above(m.travel, 200))) {
    return {
      says: "A latch takes the width and the length of its bolt, up to 100 and 500 mm, and how far it slides, up to 200 mm.",
      key: "mechanism.refused.latch",
    };
  }
  const { leastWidth, leastLength, web, t } = latchNumbers(m);
  if (m.width < leastWidth) {
    return {
      says: `The bolt of ${mm(m.width)} mm is narrower than the ${mm(leastWidth)} mm that ${mm(t)} mm material keeps whole: a width of ${mm(leastWidth)} mm at least.`,
      key: "mechanism.refused.narrowBolt",
      values: { thickness: t, least: leastWidth },
    };
  }
  if (m.travel < t) {
    return {
      says: `The bolt slides ${mm(m.travel)} mm into the keeper, less than the material is thick: a travel of ${mm(t)} mm at least.`,
      key: "mechanism.refused.shortTravel",
      values: { least: t },
    };
  }
  if (m.length < leastLength) {
    return {
      says: `The bolt of ${mm(m.length)} mm leaves less than the ${mm(web)} mm that ${mm(t)} mm material keeps whole at the ends of the slot of its knob: a length of ${mm(leastLength)} mm at least.`,
      key: "mechanism.refused.shortBolt",
      values: { thickness: t, least: leastLength },
    };
  }
  return null;
}

/** Why the numbers of a number lock make no kit, or null. */
function lockProblem(m: NumberLock): KitRefusal | null {
  if (!(typeof m.code === "string" && /^\d{1,6}$/.test(m.code))) {
    return {
      says: "The code of a number lock is 1 to 6 digits.",
      key: "mechanism.refusedCode",
    };
  }
  if (!above(m.diameter, 300)) {
    return {
      says: "The discs of a number lock are more than 0 and up to 300 mm across.",
      key: "mechanism.refused.diameter",
    };
  }
  const height = digitHeight(m, m.diameter);
  if (height < LEAST_DIGIT) {
    let least = Math.ceil(m.diameter);
    while (digitHeight(m, least) < LEAST_DIGIT) {
      least += 1;
    }
    return {
      says: `The discs of ${mm(m.diameter)} mm leave ${mm(Math.max(0, height))} mm for their digits, less than the ${LEAST_DIGIT} mm that the laser scores readably: a diameter of ${least} mm at least.`,
      key: "mechanism.refused.smallDiscs",
      values: { least },
    };
  }
  return null;
}

/**
 * Why numbers make no mechanism, in a sentence: a wrong shape, or a web thinner than the
 * material keeps, with the least value that works; null for a kit that works.
 */
export function mechanismProblem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null) {
    return "A mechanism takes its kind and the thickness of its material in mm.";
  }
  const m = raw as Mechanism;
  if (!MECHANISM_KINDS.includes(m.kind)) {
    return "A mechanism is a pin-hinge, a latch or a number-lock.";
  }
  return numbersProblem(m)?.says ?? null;
}

/** Why the numbers of a mechanism of a kind make no kit, or null. */
function numbersProblem(m: Mechanism): KitRefusal | null {
  if (!finite(m.thickness, ...KIT_THICKNESS)) {
    return {
      says: "The material of a mechanism is 0.5 to 20 mm thick.",
      key: "mechanism.refused.thickness",
      values: { least: KIT_THICKNESS[0], most: KIT_THICKNESS[1] },
    };
  }
  if (!optional(m.kerf, (value) => finite(value, 0, 1))) {
    return { says: "The kerf is 0 to 1 mm.", key: "mechanism.refused.kerf" };
  }
  if (!optional(m.clearance, (value) => finite(value, 0, 0.5))) {
    return {
      says: "The clearance of what turns or slides is 0 to 0.5 mm.",
      key: "mechanism.refused.clearance",
      values: { most: 0.5 },
    };
  }
  return m.kind === "pin-hinge"
    ? hingeProblem(m)
    : m.kind === "latch"
      ? latchProblem(m)
      : lockProblem(m);
}

/**
 * Why numbers make no mechanism that moves, as the window and the chat refuse them
 * alike: a web thinner than the material keeps, a kerf as wide as a hole, or a part that
 * turns or slides with too little play to move; null for a kit that works.
 */
export function kitRefusal(m: Mechanism): KitRefusal | null {
  const problem = numbersProblem(m);
  if (problem) {
    return problem;
  }
  // The holes are drawn narrower by the kerf: one as wide as the kerf would be turned
  // inside out. The narrowest are the square ones that take the material's thickness.
  const narrowest = Math.min(
    m.thickness,
    (m.kind === "pin-hinge" ? m.pin : undefined) ?? m.thickness,
  );
  if ((m.kerf ?? 0) >= narrowest) {
    return {
      says: `The kerf of ${mm(m.kerf as number)} mm is as wide as the holes of ${mm(narrowest)} mm: give the width of the cut, such as 0.15 mm.`,
      key: "mechanism.refused.wideKerf",
      values: { most: narrowest },
    };
  }
  const tight = mechanismFits(m).filter((fit) => fit.verdict === "tight");
  return tight.length > 0
    ? {
        says: `${tight.map((fit) => `${fit.between}: ${fit.says}`).join(" ")} Give it more play.`,
        key: "mechanism.refused.tight",
        values: { least: LEAST_PLAY },
      }
    : null;
}

/** The refusal of a mechanism in sentences for the chat; null for a kit that works. */
export function mechanismRefusal(m: Mechanism): string | null {
  return kitRefusal(m)?.says ?? null;
}

/** The numbers of a mechanism as its group keeps them: those of its kind, without those not given. */
export function keptMechanism(m: Mechanism): Mechanism {
  const keys: Record<MechanismKind, readonly string[]> = {
    "pin-hinge": ["knuckles", "radius", "pin", "opening"],
    latch: ["width", "length", "travel"],
    "number-lock": ["code", "diameter"],
  };
  const raw = m as unknown as Record<string, unknown>;
  return Object.fromEntries(
    ["kind", "thickness", "kerf", "clearance", ...keys[m.kind]].flatMap(
      (key) => (raw[key] === undefined ? [] : [[key, raw[key]]]),
    ),
  ) as unknown as Mechanism;
}

/**
 * The numbers that a kit of a kind starts with for a thickness of material: those of
 * MECHANISM_DEFAULTS, made larger where the material needs more, so that they work.
 */
export function mechanismDefaults(
  kind: MechanismKind,
  thickness: number,
): Mechanism {
  const t = thickness;
  if (kind === "pin-hinge") {
    return { ...MECHANISM_DEFAULTS["pin-hinge"], thickness: t };
  }
  if (kind === "latch") {
    const width = Math.max(10, round1(Math.max(t, 2 * minWeb(t))));
    const travel = Math.max(12, t);
    const knob = round1(Math.max(t, width / 2));
    return {
      kind,
      thickness: t,
      width,
      length: Math.max(50, ceil1(knob + travel + 2 * minWeb(t))),
      travel,
    };
  }
  const lock: NumberLock = {
    ...MECHANISM_DEFAULTS["number-lock"],
    thickness: t,
  };
  let diameter = lock.diameter;
  while (digitHeight(lock, diameter) < LEAST_DIGIT) {
    diameter += 1;
  }
  return { ...lock, diameter };
}

/** A part of a kit: its outline with its holes as path data from the top left corner of its box, at 0, 0. */
export interface KitPart {
  /** What it is in the kit, as "lid-knuckle", "pin", "bolt" or "disc". */
  readonly role: string;
  /** Its name, as "knuckle 1" or "disc 2 for digit 7". */
  readonly name: string;
  readonly d: string;
  /** The size of its box in mm, the outline widened by half the kerf. */
  readonly width: number;
  readonly height: number;
  /** What is scored on it, in the same frame: the digits of a disc. */
  readonly marks?: string;
  /** The point that it turns about or lies by, from the top left corner of its box: the middle of its hole, or its corner. */
  readonly pivot: Point;
}

/** A step along a closed outline: a line to a point, or an arc of a radius to it, clockwise on the screen and at most a quarter. */
interface Step {
  readonly to: Point;
  readonly radius?: number;
}

/** The steps of an arc about a middle from one angle to a greater one, at each quarter on the way, so that its ends bound it. */
function arcSteps(
  centre: Point,
  radius: number,
  from: number,
  to: number,
): Step[] {
  const quarter = Math.PI / 2;
  const angles: number[] = [];
  for (
    let at = Math.floor(from / quarter + 1e-9) + 1;
    at * quarter < to - 1e-9;
    at += 1
  ) {
    angles.push(at * quarter);
  }
  angles.push(to);
  return angles.map((angle) => ({
    to: [
      centre[0] + radius * Math.cos(angle),
      centre[1] + radius * Math.sin(angle),
    ],
    radius,
  }));
}

/** A circle as four quarters. */
function circleSteps(centre: Point, radius: number): Step[] {
  return [
    { to: [centre[0] + radius, centre[1]] },
    ...arcSteps(centre, radius, 0, 2 * Math.PI),
  ];
}

/** A closed outline of points. */
function polygonSteps(points: readonly Point[]): Step[] {
  return points.map((to) => ({ to }));
}

/** A rectangle by its corners, clockwise on the screen, moved outward by a distance (inward below 0). */
function rectangle(
  left: number,
  top: number,
  right: number,
  bottom: number,
  grow: number,
): Step[] {
  return polygonSteps([
    [left - grow, top - grow],
    [right + grow, top - grow],
    [right + grow, bottom + grow],
    [left - grow, bottom + grow],
  ]);
}

/** Path data of closed outlines, each moved by a shift. */
function stepsPath(
  outlines: readonly (readonly Step[])[],
  [dx, dy]: Point,
): string {
  const at = ([x, y]: Point) => `${tidy(x + dx)} ${tidy(y + dy)}`;
  return outlines
    .map((steps) => {
      const [first, ...rest] = steps as [Step, ...Step[]];
      return `M${at(first.to)} ${rest
        .map((step) =>
          step.radius === undefined
            ? `L${at(step.to)}`
            : `A${tidy(step.radius)} ${tidy(step.radius)} 0 0 1 ${at(step.to)}`,
        )
        .join(" ")} Z`;
    })
    .join(" ");
}

/** A part of a kit from its outline, its holes, its pivot and its marks, in its own frame, moved so that its box starts at 0, 0. */
function kitPart(
  role: string,
  name: string,
  outline: readonly Step[],
  holes: readonly (readonly Step[])[],
  pivot: Point,
  marks?: (shift: Point) => string,
): KitPart {
  const xs = outline.map((step) => step.to[0]);
  const ys = outline.map((step) => step.to[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const shift: Point = [-left, -top];
  return {
    role,
    name,
    d: stepsPath([outline, ...holes], shift),
    width: tidy(Math.max(...xs) - left),
    height: tidy(Math.max(...ys) - top),
    ...(marks ? { marks: marks(shift) } : {}),
    pivot: [tidy6(pivot[0] - left), tidy6(pivot[1] - top)],
  };
}

/**
 * A knuckle: a tab 2 radii wide, its straight part as long as given, round at its end
 * about its hole, which is round, or a square that the pin of the sheet holds in.
 */
function knuckle(
  role: string,
  name: string,
  straight: number,
  radius: number,
  hole: { readonly round: number } | { readonly square: number },
  grow: number,
): KitPart {
  const centre: Point = [straight, radius];
  const outer = radius + grow;
  return kitPart(
    role,
    name,
    [
      { to: [-grow, -grow] },
      { to: [straight, -grow] },
      ...arcSteps(centre, outer, -Math.PI / 2, Math.PI / 2),
      { to: [-grow, 2 * radius + grow] },
    ],
    [
      "round" in hole
        ? circleSteps(centre, hole.round / 2 - grow)
        : rectangle(
            straight - hole.square / 2,
            radius - hole.square / 2,
            straight + hole.square / 2,
            radius + hole.square / 2,
            -grow,
          ),
    ],
    centre,
  );
}

/** The parts of a pin hinge: the knuckles in turn on the lid and the box, then a square pin of the sheet. */
function hingeParts(m: PinHinge): KitPart[] {
  const { t, hole, radius, foot, stack } = hingeNumbers(m);
  const grow = (m.kerf ?? 0) / 2;
  const straight = foot + radius;
  const knuckles = Array.from({ length: m.knuckles }, (_, at) =>
    knuckle(
      at % 2 === 0 ? "lid-knuckle" : "body-knuckle",
      `knuckle ${at + 1}`,
      straight,
      radius,
      at % 2 === 0
        ? { round: hole }
        : m.pin === undefined
          ? { square: t }
          : { round: m.pin },
      grow,
    ),
  );
  if (m.pin !== undefined) {
    return knuckles;
  }
  const length = stack + 2;
  return [
    ...knuckles,
    kitPart(
      "pin",
      "pin",
      rectangle(0, 0, length, t, grow),
      [],
      [length / 2, t / 2],
    ),
  ];
}

/** The parts of a latch: the base, the bolt, the cover, the knob, the grip and the keeper. */
function latchParts(m: Latch): KitPart[] {
  const { clearance, rail, knob, grip, height, base, keeper, slot } =
    latchNumbers(m);
  const grow = (m.kerf ?? 0) / 2;
  const channel = rail + m.width + clearance;
  const corner: Point = [0, 0];
  const plain = (role: string, width: number, high: number) =>
    kitPart(role, role, rectangle(0, 0, width, high, grow), [], corner);
  return [
    kitPart(
      "base",
      "base",
      polygonSteps(
        widened(
          [
            [0, 0],
            [base, 0],
            [base, rail],
            [rail, rail],
            [rail, channel],
            [base, channel],
            [base, height],
            [0, height],
          ],
          grow,
        ),
      ),
      [],
      corner,
    ),
    plain("bolt", m.length, m.width),
    kitPart(
      "cover",
      "cover",
      rectangle(0, 0, base, height, grow),
      [
        rectangle(
          slot,
          (height - knob - clearance) / 2,
          slot + knob + m.travel,
          (height + knob + clearance) / 2,
          -grow,
        ),
      ],
      corner,
    ),
    plain("knob", knob, knob),
    plain("grip", grip, grip),
    kitPart(
      "keeper",
      "keeper",
      polygonSteps(
        widened(
          [
            [0, 0],
            [keeper, 0],
            [keeper, height],
            [0, height],
            [0, channel],
            [m.travel + clearance, channel],
            [m.travel + clearance, rail],
            [0, rail],
          ],
          grow,
        ),
      ),
      [],
      corner,
    ),
  ];
}

/** The digits 0 to 9 round a middle, upright outward, 0 straight up and on clockwise, as single strokes. */
function digitMarks(
  centre: Point,
  radius: number,
  height: number,
  shift: Point,
): string {
  const font = singleLineFont("Hershey Sans") as OutlineFont;
  const size = height / capShare(font);
  return Array.from({ length: 10 }, (_, digit) => {
    const glyph = font.charToGlyph(String(digit));
    const half = ((glyph.advanceWidth as number) * size) / font.unitsPerEm / 2;
    const angle = (digit * Math.PI) / 5;
    const out: Point = [Math.sin(angle), -Math.cos(angle)];
    const along: Point = [Math.cos(angle), Math.sin(angle)];
    return movedPath(glyph.getPath(0, 0, size).toPathData(3), (x, y) => {
      const right = x - half;
      const up = radius - y - height / 2;
      return [
        centre[0] + right * along[0] + up * out[0] + shift[0],
        centre[1] + right * along[1] + up * out[1] + shift[1],
      ];
    });
  }).join(" ");
}

/**
 * A disc of a lock: round with a notch at the angle of its digit of the code, clockwise
 * from straight up, a round hole that the square axle turns in, and its digits.
 */
function disc(m: NumberLock, digit: number, name: string): KitPart {
  const { t, clearance, radius, hole, notch, digits } = lockNumbers(m);
  const grow = (m.kerf ?? 0) / 2;
  const centre: Point = [radius, radius];
  const angle = (digit * Math.PI) / 5;
  const out: Point = [Math.sin(angle), -Math.cos(angle)];
  const along: Point = [Math.cos(angle), Math.sin(angle)];
  const outer = radius + grow;
  const half = (t + 2 * clearance) / 2 - grow;
  const reach = Math.sqrt(outer * outer - half * half);
  const bottom = radius - notch + grow;
  const at = (distance: number, side: number): Point => [
    centre[0] + distance * out[0] + side * along[0],
    centre[1] + distance * out[1] + side * along[1],
  ];
  const start = at(reach, half);
  const end = at(reach, -half);
  const from = Math.atan2(start[1] - centre[1], start[0] - centre[0]);
  let to = Math.atan2(end[1] - centre[1], end[0] - centre[0]);
  while (to < from) {
    to += 2 * Math.PI;
  }
  return kitPart(
    "disc",
    name,
    [
      { to: start },
      ...arcSteps(centre, outer, from, to),
      { to: at(bottom, -half) },
      { to: at(bottom, half) },
    ],
    [circleSteps(centre, hole / 2 - grow)],
    centre,
    (shift) => digitMarks(centre, digits.radius, digits.height, shift),
  );
}

/** The parts of a number lock: the discs, the washers, the two side plates, the axle and the bar. */
function lockParts(m: NumberLock): KitPart[] {
  const { t, clearance, washer, drop, bar, count, axle, rim, side, stack } =
    lockNumbers(m);
  const grow = (m.kerf ?? 0) / 2;
  const square = (centre: Point) =>
    rectangle(
      centre[0] - t / 2,
      centre[1] - t / 2,
      centre[0] + t / 2,
      centre[1] + t / 2,
      -grow,
    );
  const hub: Point = [side.width / 2, side.height - axle];
  const plate = (name: string) =>
    kitPart(
      "side",
      name,
      rectangle(0, 0, side.width, side.height, grow),
      [
        square(hub),
        rectangle(
          (side.width - t - clearance) / 2,
          side.height - rim - bar,
          (side.width + t + clearance) / 2,
          side.height - rim + drop,
          -grow,
        ),
      ],
      hub,
    );
  return [
    // Each named by its place and its digit, as only so the user tells the discs apart.
    ...[...m.code].map((digit, at) =>
      disc(m, Number(digit), `disc ${at + 1} for digit ${digit}`),
    ),
    ...Array.from({ length: count + 1 }, (_, at) =>
      kitPart(
        "washer",
        `washer ${at + 1}`,
        circleSteps([washer, washer], washer + grow),
        [square([washer, washer])],
        [washer, washer],
      ),
    ),
    plate("side 1"),
    plate("side 2"),
    kitPart(
      "axle",
      "axle",
      rectangle(0, 0, stack, t, grow),
      [],
      [stack / 2, t / 2],
    ),
    kitPart(
      "bar",
      "bar",
      rectangle(0, 0, stack, bar, grow),
      [],
      [stack / 2, bar / 2],
    ),
  ];
}

/**
 * The parts of a mechanism in the order of its kit, each with its outline and holes
 * from the top left corner of its box; throws a RangeError for numbers that make none.
 */
export function mechanismParts(m: Mechanism): KitPart[] {
  const problem = mechanismProblem(m);
  if (problem) {
    throw new RangeError(problem);
  }
  return m.kind === "pin-hinge"
    ? hingeParts(m)
    : m.kind === "latch"
      ? latchParts(m)
      : lockParts(m);
}

/** How a part sits in the hole of another: turns, slides or holds, with how much play, and whether it is right. */
export interface Fit {
  readonly between: string;
  readonly kind: "turns" | "slides" | "holds";
  /** The play in mm: the hole less what sits in it; 0 for a fit that holds tight. */
  readonly play: number;
  readonly verdict: "ok" | "tight" | "loose";
  readonly says: string;
}

/** The least and the most play of a part that turns or slides, in mm; one that holds sits in a hole of its own size. */
const LEAST_PLAY = 0.1;
const MOST_PLAY = 0.5;

/** A fit, and what it says: how the part sits, as a sentence that the play ends. */
function fit(
  between: string,
  kind: Fit["kind"],
  gap: number,
  sits: string,
): Fit {
  const play = Math.round(gap * 100) / 100 + 0;
  const verdict: Fit["verdict"] =
    kind === "holds"
      ? "ok"
      : play < LEAST_PLAY
        ? "tight"
        : play > MOST_PLAY
          ? "loose"
          : "ok";
  const advice = {
    ok: "",
    tight: ` That is tight: ${LEAST_PLAY} mm of play at least lets it move.`,
    loose: ` That is loose: ${MOST_PLAY} mm of play at most keeps it true.`,
  }[verdict];
  return {
    between,
    kind,
    play,
    verdict,
    says: `${sits} with ${mm(play)} mm of play.${advice}`,
  };
}

/** How each pin, axle, bolt, knob and bar of a mechanism fits in its hole; throws a RangeError for numbers that make none. */
export function mechanismFits(m: Mechanism): Fit[] {
  const problem = mechanismProblem(m);
  if (problem) {
    throw new RangeError(problem);
  }
  if (m.kind === "pin-hinge") {
    const { hole, turning } = hingeNumbers(m);
    return [
      fit(
        "pin in the lid's knuckles",
        "turns",
        hole - turning,
        "The pin turns in the lid's knuckles",
      ),
      fit(
        "pin in the box's knuckles",
        "holds",
        0,
        "The pin holds in the box's knuckles",
      ),
    ];
  }
  if (m.kind === "latch") {
    const { clearance } = latchNumbers(m);
    return [
      fit(
        "bolt in the track of the base",
        "slides",
        clearance,
        "The bolt slides in the track of the base",
      ),
      fit(
        "knob in the slot of the cover",
        "slides",
        clearance,
        "The knob slides in the slot of the cover",
      ),
      fit(
        "bolt in the notch of the keeper",
        "slides",
        clearance,
        "The bolt slides into the notch of the keeper",
      ),
    ];
  }
  const { t, hole, clearance } = lockNumbers(m);
  return [
    fit(
      "discs on the axle",
      "turns",
      hole - t * Math.SQRT2,
      "The discs turn on the axle",
    ),
    fit("washers on the axle", "holds", 0, "The washers hold on the axle"),
    fit(
      "side plates on the axle",
      "holds",
      0,
      "The side plates hold on the axle",
    ),
    fit(
      "bar in the slots of the side plates",
      "slides",
      clearance,
      "The bar slides in the slots of the side plates",
    ),
    fit(
      "bar in the notches of the discs",
      "slides",
      2 * clearance,
      "The bar drops into the notches of the discs",
    ),
  ];
}

/** The space between the parts of a row, and how wide a row is at most, in mm. */
const GAP = 5;
const ROW = 200;

const CUT_STYLE: Style = { fill: null, stroke: "#e03131", strokeWidth: 0.1 };
const SCORE_STYLE: Style = { fill: null, stroke: "#1c7ed6", strokeWidth: 0.1 };

/** Where each part of a kit lies, in rows from a corner, each at most ROW wide unless one part is wider. */
function laidOut(kit: readonly KitPart[], x: number, y: number): Point[] {
  let left = x;
  let top = y;
  let row = 0;
  return kit.map((part) => {
    if (left > x && left + part.width > x + ROW) {
      left = x;
      top += row + GAP;
      row = 0;
    }
    const at: Point = [tidy(left), tidy(top)];
    left += part.width + GAP;
    row = Math.max(row, part.height);
    return at;
  });
}

/** The paths of a kit, each part's outline to cut and then its marks to score, with their names. */
function pathsOf(
  kit: readonly KitPart[],
  title: string,
  corners: readonly Point[],
): {
  name: string;
  d: string;
  transform: Matrix;
  process: "cut" | "score";
  style: Style;
}[] {
  return kit.flatMap((part, at) => {
    const [x, y] = corners[at] as Point;
    const transform: Matrix = [1, 0, 0, 1, x, y];
    const cut = {
      name: `${title} ${part.name}`,
      d: part.d,
      transform,
      process: "cut" as const,
      style: CUT_STYLE,
    };
    return part.marks
      ? [
          cut,
          {
            name: `${title} ${part.name} marks`,
            d: part.marks,
            transform,
            process: "score" as const,
            style: SCORE_STYLE,
          },
        ]
      : [cut];
  });
}

/** The word that the groups of a kind are named by. */
const TITLES: Record<MechanismKind, string> = {
  "pin-hinge": "Hinge",
  latch: "Latch",
  "number-lock": "Lock",
};

/**
 * The step that adds the parts of a mechanism in rows from a corner on a layer, each
 * outline to cut and the marks of a disc to score right after it, as a group under a
 * name that no other group has (Hinge 1, Latch 1, Lock 1, …) that keeps its numbers;
 * `parts` are the outlines in the order of the kit. Throws a RangeError for numbers
 * that make no kit.
 */
export function mechanismEdit(
  document: Document,
  m: Mechanism,
  place: {
    readonly x: number;
    readonly y: number;
    readonly layer: Id;
    readonly name?: string;
  },
): { label: string; operations: Operation[]; group: Id; parts: Id[] } {
  const kit = mechanismParts(m);
  const word = TITLES[m.kind];
  let number = 1;
  while (
    Object.values(document.groups ?? {}).some(
      (group) => group.name === `${word} ${number}`,
    )
  ) {
    number += 1;
  }
  const title = place.name ?? `${word} ${number}`;
  const group = newId(document, "group");
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  const kept: Group = {
    id: group,
    name: title,
    mechanism: keptMechanism(m),
  };
  run({ type: "add-group", group: kept });
  const parts: Id[] = [];
  for (const path of pathsOf(kit, title, laidOut(kit, place.x, place.y))) {
    const id = newId(running, "path");
    const target = running.layers.find((each) => each.id === place.layer);
    run({
      type: "add-object",
      layer: place.layer,
      index: target?.objects.length ?? 0,
      object: { id, kind: "path", group, ...path },
    });
    if (path.process === "cut") {
      parts.push(id);
    }
  }
  return { label: `Add ${title}`, operations, group, parts };
}

/** The paths that the numbers of a kit draw, each part's outline and then its marks. */
export function kitPaths(m: Mechanism): Drawn[] {
  return mechanismParts(m).flatMap(({ name, d, marks }) =>
    marks
      ? [
          { name, d },
          { name: `${name} marks`, d: marks },
        ]
      : [{ name, d }],
  );
}

/** The paths of the kit of a group, in the order in which its numbers draw them. */
export function kitMembers(document: Document, group: Id): Member[] {
  const kit = document.groups?.[group]?.mechanism;
  return drawnMembers(document, group, kit ? kitPaths(kit) : []);
}

/**
 * The step that draws the parts of a mechanism again from new numbers, kept by its
 * group: its paths in the order of the kit from where the first one is, paths added for
 * more parts and taken away for fewer. Throws a RangeError for a group without a
 * mechanism or without paths, and for numbers that make no kit.
 */
export function mechanismRebuild(
  document: Document,
  group: Id,
  m: Mechanism,
): { label: string; operations: Operation[] } {
  const kept = document.groups?.[group];
  const members = kitMembers(document, group);
  const first = members[0];
  if (!(kept?.mechanism && first)) {
    throw new RangeError("The group holds no mechanism with its parts.");
  }
  const kit = mechanismParts(m);
  const start = (document.objects[first.id] as DrawObject).transform;
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  run({
    type: "update-group",
    id: group,
    patch: { mechanism: keptMechanism(m) },
  });
  const paths = pathsOf(kit, kept.name, laidOut(kit, start[4], start[5]));
  // New parts come right after the last part of the kit, so that the kit keeps the
  // order of its parts, which the assembly reads.
  let previous = (members.at(-1) as { id: Id }).id;
  paths.forEach((path, at) => {
    const member = members[at];
    if (member) {
      run({ type: "update-object", id: member.id, patch: path });
    } else {
      const target = running.layers.find(
        (each) => each.id === first.layer,
      ) as Layer;
      const id = newId(running, "path");
      run({
        type: "add-object",
        layer: first.layer,
        index: target.objects.indexOf(previous) + 1,
        object: { id, kind: "path", group, ...path },
      });
      previous = id;
    }
  });
  for (const member of members.slice(paths.length)) {
    run({ type: "remove-object", id: member.id });
  }
  return { label: `Change ${kept.name}`, operations };
}

/** The group of a mechanism whose every part and mark, and nothing else, the selection holds. */
export function selectedMechanism(
  document: Document,
  selection: readonly Id[],
): Id | null {
  const groups = new Set(
    selection.map((id) => document.objects[id]?.group ?? null),
  );
  const [group] = [...groups];
  if (groups.size !== 1 || !group || !document.groups?.[group]?.mechanism) {
    return null;
  }
  const members = Object.values(document.objects).filter(
    (object) => object.group === group,
  );
  return members.length === selection.length ? group : null;
}

/**
 * A box that a kit goes on, as its outside in mm: its width along x, its depth along y
 * from its front at y = 0, the height of the top of its lid and of its walls, and the
 * ids of its lid, back and front, which the kit's parts are glued on.
 */
export interface BoxContext {
  readonly width: number;
  readonly depth: number;
  readonly top: number;
  readonly walls: number;
  readonly lid: string;
  readonly back: string;
  readonly front: string;
}

/** Where a part lies: its pivot at a point of the world on its laser side, facing a way, turned. */
function placed(
  part: KitPart,
  facing: Facing,
  turn: number,
  point: Vector,
  on?: string,
): Placement {
  const frame = frameOf({ at: [0, 0, 0], facing, turn });
  const [px, py] = part.pivot;
  const at = [0, 1, 2].map((axis) =>
    tidy6(
      (point[axis] as number) -
        px * (frame.x[axis] as number) -
        py * (frame.down[axis] as number),
    ),
  ) as unknown as Vector;
  return on === undefined ? { at, facing, turn } : { at, facing, turn, on };
}

/** Where the parts of a kit lie and how they move. */
interface Laid {
  readonly parts: readonly Placement[];
  readonly joints: Record<string, Joint>;
}

/**
 * A pin hinge along x, about the line at y = depth + radius, z = top + radius, outside
 * the top edge of the back: the lid's knuckles stand on the lid, the box's on the back
 * wall, below the lid, and the lid turns up about the pin.
 */
function hingeLaid(
  m: PinHinge,
  kit: readonly KitPart[],
  ids: readonly string[],
  box?: BoxContext,
): Laid {
  const { t, radius, foot, stack } = hingeNumbers(m);
  const grow = (m.kerf ?? 0) / 2;
  if (box && stack + 2 > box.width) {
    throw new RangeError(
      `The hinge is ${mm(stack + 2)} mm long, longer than the box is wide (${mm(box.width)} mm).`,
    );
  }
  if (box && box.top - foot - grow < 0) {
    throw new RangeError(
      `The knuckles reach ${mm(foot)} mm down the back, more than the box is high (${mm(box.top)} mm).`,
    );
  }
  const width = box?.width ?? 0;
  const y = (box?.depth ?? 0) + radius;
  const z = (box?.top ?? 0) + radius;
  const start = width / 2 - stack / 2;
  const parts = kit.map((part, at) => {
    if (part.role === "pin") {
      return placed(part, "up", 0, [width / 2, y, z + t / 2], ids[1]);
    }
    const lid = at % 2 === 0;
    const on = box ? (lid ? box.lid : box.back) : ids[at % 2];
    return placed(
      part,
      "right",
      lid ? 0 : 90,
      [start + at * (t + STACK_GAP) + t, y, z],
      at < 2 && !box ? undefined : on,
    );
  });
  return {
    parts,
    joints: {
      Lid: {
        kind: "hinge",
        part: box ? box.lid : (ids[0] as string),
        base: null,
        from: [tidy6(start + stack + 1), tidy6(y), tidy6(z)],
        to: [tidy6(start - 1), tidy6(y), tidy6(z)],
        min: 0,
        max: m.opening ?? 110,
      },
    },
  };
}

/**
 * A latch on a wall at y = 0, in front of it: the base and the bolt against it, the
 * cover and the knob on them, the grip on top. Its bolt slides along x into the keeper,
 * or, on a box, up from the front wall into the keeper on the lid; it rests shut, in
 * the keeper, and opens by sliding back.
 */
function latchLaid(
  m: Latch,
  kit: readonly KitPart[],
  ids: readonly string[],
  box?: BoxContext,
): Laid {
  const { t, clearance, rail, knob, grip, height, base, slot } =
    latchNumbers(m);
  if (box && base > box.walls) {
    throw new RangeError(
      `The base of the latch is ${mm(base)} mm long, longer than the front wall is high (${mm(box.walls)} mm).`,
    );
  }
  if (box && height > box.width) {
    throw new RangeError(
      `The latch is ${mm(height)} mm wide, wider than the box (${mm(box.width)} mm).`,
    );
  }
  const turn = box ? 90 : 0;
  const frame = frameOf({ at: [0, 0, 0], facing: "front", turn });
  const origin: Point = box
    ? [box.width / 2 - height / 2, box.walls - base]
    : [0, height];
  // Where a point of the latch lies, by how far along the slide and across it, on a layer from the wall.
  const world = (along: number, across: number, layer: number): Vector => {
    const point = (axis: 0 | 2, start: number) =>
      start + along * frame.x[axis] + across * frame.down[axis];
    return [point(0, origin[0]), -layer * t, point(2, origin[1])];
  };
  const spots: Record<string, readonly [number, number, number]> = {
    base: [0, 0, 1],
    bolt: [rail + m.travel, rail + clearance / 2, 1],
    cover: [0, 0, 2],
    knob: [slot + m.travel, (height - knob) / 2, 2],
    grip: [slot + m.travel + knob / 2 - grip / 2, (height - grip) / 2, 3],
    keeper: [base, 0, 1],
  };
  const ons: Record<string, string | undefined> = {
    base: box?.front,
    cover: ids[0],
    knob: ids[1],
    grip: ids[3],
    keeper: box?.lid,
  };
  const parts = kit.map((part) => {
    const [along, across, layer] = spots[part.role] as [number, number, number];
    return placed(
      part,
      "front",
      turn,
      world(along, across, layer),
      ons[part.role],
    );
  });
  const middle = world(base / 2, height / 2, 0.5);
  return {
    parts,
    joints: {
      Latch: {
        kind: "slide",
        part: ids[1] as string,
        base: null,
        from: middle.map(tidy6) as unknown as Vector,
        to: middle.map((value, axis) =>
          tidy6(value + 10 * (frame.x[axis] as number)),
        ) as unknown as Vector,
        min: -m.travel,
        max: 0,
      },
    },
  };
}

/**
 * A number lock with its axle along x: the side plates facing out at each end, the
 * washers and discs in turn between them, the bar on the rims of the discs in the
 * slots of the side plates. It rests with 0 of each disc straight up, under the bar,
 * and the bar up on the rims; on a box it stands on the lid.
 */
function lockLaid(
  m: NumberLock,
  kit: readonly KitPart[],
  ids: readonly string[],
  box?: BoxContext,
): Laid {
  const { t, drop, bar, count, axle, rim, side, stack } = lockNumbers(m);
  if (box && (stack > box.width || side.width > box.depth)) {
    throw new RangeError(
      `The lock takes ${mm(stack)} × ${mm(side.width)} mm, more than the lid of ${mm(box.width)} × ${mm(box.depth)} mm.`,
    );
  }
  const [ox, oy, oz] = box
    ? [box.width / 2 - stack / 2, box.depth / 2 - side.width / 2, box.top]
    : [0, 0, 0];
  const y = oy + side.width / 2;
  const z = oz + axle;
  const slot = (at: number) => ox + at * (t + STACK_GAP);
  // The side plates, the axle and the bar follow the discs and the washers.
  const side1 = 2 * count + 1;
  const parts = kit.map((part, at) => {
    if (part.role === "disc") {
      return placed(part, "right", 0, [slot(2 * at + 2) + t, y, z]);
    }
    if (part.role === "washer") {
      const washer = at - count;
      return placed(
        part,
        "right",
        0,
        [slot(2 * washer + 1) + t, y, z],
        ids[side1],
      );
    }
    if (part.role === "side") {
      return at === side1
        ? placed(part, "left", 0, [ox, y, z], box?.lid)
        : placed(part, "right", 0, [ox + stack, y, z], ids[side1 + 2]);
    }
    return part.role === "axle"
      ? placed(part, "up", 0, [ox + stack / 2, y, z + t / 2], ids[side1])
      : placed(part, "front", 0, [
          ox + stack / 2,
          y - t / 2,
          oz + rim + bar / 2,
        ]);
  });
  // The discs and the bar move on the side plate that stands on the lid, so that they go
  // up with the lid.
  const base = ids[side1] as string;
  const joints: Record<string, Joint> = {};
  ids.slice(0, count).forEach((id, at) => {
    joints[`Disc ${at + 1}`] = {
      kind: "hinge",
      part: id,
      base,
      from: [tidy6(ox), tidy6(y), tidy6(z)],
      to: [tidy6(ox + stack), tidy6(y), tidy6(z)],
      min: -180,
      max: 180,
    };
  });
  const top = oz + rim + bar / 2;
  joints.Bar = {
    kind: "slide",
    part: ids[side1 + 3] as string,
    base,
    from: [tidy6(ox + stack / 2), tidy6(y), tidy6(top)],
    to: [tidy6(ox + stack / 2), tidy6(y), tidy6(top - 10)],
    min: 0,
    max: drop,
  };
  return { parts, joints };
}

function shifted(point: Vector, by: Vector): Vector {
  return [
    tidy6(point[0] + by[0]),
    tidy6(point[1] + by[1]),
    tidy6(point[2] + by[2]),
  ];
}

/**
 * Where the parts of a mechanism lie in 3D and how they move, by the ids of its parts in
 * the order of its kit, with their boxes as solidParts gives them: on a box, its hinge on
 * the back and its lid, its latch on the front and the lid, its lock on the lid; else on
 * its own, standing on the floor from x = 0 and y = 0, a latch in front of a wall at
 * y = 0. The joints move what moves: the lid on its hinge, the bolt of a latch, each disc
 * and the bar of a lock. Throws a RangeError for numbers that make no kit, ids that
 * aren't those of its parts, or a box that it doesn't fit on.
 */
export function mechanismAssembly(
  m: Mechanism,
  ids: readonly string[],
  sizes: readonly { readonly width: number; readonly height: number }[],
  thickness: number,
  box?: BoxContext,
): {
  parts: Record<string, Placement>;
  joints: Record<string, Joint>;
  size: { min: Vector; max: Vector };
} {
  const kit = mechanismParts(m);
  if (ids.length !== kit.length || sizes.length !== kit.length) {
    throw new RangeError(
      `The ${TITLES[m.kind].toLowerCase()} has ${kit.length} parts, in the order of its kit: ${kit.map((part) => part.name).join(", ")}.`,
    );
  }
  const laid =
    m.kind === "pin-hinge"
      ? hingeLaid(m, kit, ids, box)
      : m.kind === "latch"
        ? latchLaid(m, kit, ids, box)
        : lockLaid(m, kit, ids, box);
  const boxes = laid.parts.map((placement, at) =>
    worldBox(
      placement,
      sizes[at] as { width: number; height: number },
      thickness,
    ),
  );
  const bound = (pick: (...values: number[]) => number, end: "min" | "max") =>
    [0, 1, 2].map((axis) =>
      pick(...boxes.map((each) => each[end][axis] as number)),
    ) as unknown as Vector;
  const [min, max] = [bound(Math.min, "min"), bound(Math.max, "max")];
  const by: Vector = box
    ? [0, 0, 0]
    : [-min[0], m.kind === "latch" ? 0 : -min[1], -min[2]];
  return {
    parts: Object.fromEntries(
      laid.parts.map((placement, at) => [
        ids[at] as string,
        { ...placement, at: shifted(placement.at, by) },
      ]),
    ),
    joints: Object.fromEntries(
      Object.entries(laid.joints).map(([name, joint]) => [
        name,
        { ...joint, from: shifted(joint.from, by), to: shifted(joint.to, by) },
      ]),
    ),
    size: { min: shifted(min, by), max: shifted(max, by) },
  };
}

/** The numbers of a living hinge by its bend: the material, the inside radius and angle of the bend, and how wide the part is across it. */
export interface LivingNumbers {
  readonly thickness: number;
  /** The radius of the inside of the bend, and how far it bends, in degrees. */
  readonly radius: number;
  readonly angle: number;
  /** How wide the part is along the line of the bend, in mm. */
  readonly across: number;
  /** How far apart the columns of slits lie, and how long the bridges between two slits are, in mm; the least that the material keeps unless given. */
  readonly spacing?: number | undefined;
  readonly bridge?: number | undefined;
}

/** The slits of a living hinge, and where they lie. */
export interface LivingHinge {
  /** The numbers of the "hinge" generator, whose path fills width × height from its origin. */
  readonly generator: Extract<Generator, { type: "hinge" }>;
  /** How long the bend is along the part, the width of the slits: the length of the middle of the material round the bend. */
  readonly flex: number;
}

/** How long a slit of a living hinge is at most, in mm. */
const LONGEST_SLIT = 20;

/** The kerf that a living hinge reckons with where nothing says another, in mm: that of 3 mm plywood. */
const LIVING_KERF = 0.15;

/**
 * The inside radius from which on the slits of a living hinge leave room for its bend, in
 * mm. Each strip between two columns turns against the next by the angle that the bend
 * takes over the spacing, spacing / (radius + thickness / 2), and on the inside of the
 * bend their edges come nearer by the thickness times that angle, for which a slit has
 * the width of its cut. A tighter bend closes the slits, and the material strains.
 */
export function freeRadius(
  thickness: number,
  spacing = flexWeb(thickness),
  kerf = LIVING_KERF,
): number {
  return Math.max(
    thickness,
    Math.ceil((thickness * spacing) / (kerf || LIVING_KERF) - thickness / 2),
  );
}

/** How long a bend is along the part, in mm: the middle of the material round it. */
export function livingLength({
  thickness,
  radius,
  angle,
}: Pick<LivingNumbers, "thickness" | "radius" | "angle">): number {
  return tidy(((radius + thickness / 2) * angle * Math.PI) / 180);
}

function livingNumbers(numbers: LivingNumbers) {
  const t = numbers.thickness;
  const spacing = numbers.spacing ?? flexWeb(t);
  const bridge = numbers.bridge ?? minWeb(t);
  const flex = livingLength(numbers);
  return {
    t,
    spacing,
    bridge,
    least: ceil1(5 * bridge),
    flex,
    // The generator rounds the number of its columns, which could bring them nearer to
    // each other than the spacing: as many as keep it, spread over the bend.
    step: Math.max(spacing, flex / Math.floor(flex / spacing + 1e-9)),
  };
}

/** Why the numbers of a living hinge make none, in a sentence with the least value that works; null for a hinge that works. */
export function livingHingeProblem(raw: unknown): string | null {
  const numbers = (raw ?? {}) as LivingNumbers;
  if (
    !(
      finite(numbers.thickness, ...KIT_THICKNESS) &&
      above(numbers.radius, 1000) &&
      above(numbers.angle, 360) &&
      above(numbers.across, 2000) &&
      optional(numbers.spacing, (value) => above(value, 100)) &&
      optional(numbers.bridge, (value) => above(value, 100))
    )
  ) {
    return "A living hinge takes the thickness of its material, 0.5 to 20 mm, the radius of its bend in mm, its angle up to 360 degrees and how wide the part is across it in mm.";
  }
  const { t, spacing, bridge, least, flex } = livingNumbers(numbers);
  if (numbers.radius < t) {
    return `A bend of ${mm(numbers.radius)} mm radius is tighter than ${mm(t)} mm material bends: a radius of ${mm(t)} mm at least.`;
  }
  if (spacing < flexWeb(t)) {
    return `The columns of slits lie ${mm(spacing)} mm apart, less than the ${mm(flexWeb(t))} mm that ${mm(t)} mm material keeps whole: a spacing of ${mm(flexWeb(t))} mm at least.`;
  }
  if (bridge < minWeb(t)) {
    return `The bridges of ${mm(bridge)} mm are thinner than the ${mm(minWeb(t))} mm that ${mm(t)} mm material keeps whole: bridges of ${mm(minWeb(t))} mm at least.`;
  }
  if (numbers.across < least) {
    return `The part is ${mm(numbers.across)} mm across the bend, less than the ${mm(least)} mm that two slits in a column and their bridge take: ${mm(least)} mm across at least.`;
  }
  if (flex < spacing) {
    return `The bend is ${mm(flex)} mm long, less than the ${mm(spacing)} mm between two columns of slits: bend it further, or round a larger radius.`;
  }
  const problem = generatorProblem(livingSlits(numbers).generator);
  return problem
    ? `The slits of the living hinge are wrong: ${problem}.`
    : null;
}

function livingSlits(numbers: LivingNumbers): LivingHinge {
  const { bridge, flex, step } = livingNumbers(numbers);
  const height = tidy(numbers.across);
  // At least two slits in each column, none longer than LONGEST_SLIT.
  const slits = Math.max(
    2,
    Math.ceil((height + bridge) / (LONGEST_SLIT + bridge)),
  );
  return {
    generator: {
      type: "hinge",
      width: flex,
      height,
      slit: tidy((height - (slits - 1) * bridge) / slits),
      bridge,
      spacing: tidy(step),
    },
    flex,
  };
}

/**
 * The slits of a living hinge that bends a part by an angle round a radius: as wide as
 * the middle of the material is long round the bend, (radius + thickness / 2) · angle,
 * and as high as the part across it, in columns at least the spacing apart with at least
 * two slits each. The first and the last slit of each column run out over the edges of
 * the part: a strip left whole along an edge would have to bend as solid material, which
 * breaks. Throws a RangeError for numbers that make none.
 */
export function livingHinge(numbers: LivingNumbers): LivingHinge {
  const problem = livingHingeProblem(numbers);
  if (problem) {
    throw new RangeError(problem);
  }
  return livingSlits(numbers);
}
