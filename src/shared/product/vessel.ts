/**
 * The mug, the tumbler, the bottle or the glass that a design round a cup goes onto, as
 * its product picture shows it. The drawing knows only the part of it that the machine
 * works on, a cylinder or a cone as long as the design; the rest is the rim above it,
 * the foot below it, a handle where the design leaves room for one, the shoulder and the
 * cap of a bottle, or the bowl, the stem and the foot of a wine glass, in the
 * proportions of those that shops sell, or as high as the user says.
 *
 * Plain values and functions: from sizes to profiles, without a document.
 */
import {
  type Corner,
  curve,
  type Faced,
  profile,
  type Turned,
} from "./shapes.ts";

/** What a design round a cup goes onto. */
export const VESSELS = [
  "mug",
  "tumbler",
  "bottle",
  "glass",
  "wine-glass",
] as const;
export type VesselKind = (typeof VESSELS)[number];

/** What it is made of. */
export const BODIES = ["ceramic", "steel", "glass"] as const;
export type Body = (typeof BODIES)[number];

/** A vessel by its sizes, in mm, and its handle in degrees round it. */
export interface Vessel {
  readonly kind: VesselKind;
  readonly body: Body;
  /** Its diameters where the design begins at the top and where it ends at the bottom. */
  readonly top: number;
  readonly bottom: number;
  /** How long the design is along it. */
  readonly length: number;
  /** The degrees round it that its handle takes, 0 without one. */
  readonly handle: number;
  /** How high it is from its foot to its rim or its cap; as such a vessel is where null. */
  readonly height: number | null;
}

/** A vessel that turns round its axis, piece by piece from its foot up, and what each is made of. */
export interface VesselShape {
  /** How high it is, and how wide at its widest, its handle left out, in mm. */
  readonly height: number;
  readonly radius: number;
  /** What the design lies on: how high its bottom and its top are, and how wide it is there. */
  readonly design: readonly [bottom: Turned, top: Turned];
  readonly pieces: readonly VesselPiece[];
  readonly handle: VesselHandle | null;
}

/**
 * A piece of a vessel: the outside in its own colour or of glass, its inside, or bare
 * metal, as the rim of a tumbler and the cap of a bottle.
 */
export interface VesselPiece {
  readonly part: "outside" | "inside" | "metal";
  readonly profile: readonly Faced[];
}

/** The handle: its middle line from the top down, and half its width along the wall and across it. */
export interface VesselHandle {
  readonly path: readonly Turned[];
  readonly wide: number;
  readonly thick: number;
}

/** The share of the length of the design that a vessel is higher, at its rim and at its foot, unless its height is given. */
const MARGINS: Readonly<Record<VesselKind, readonly [number, number]>> = {
  mug: [0.045, 0.055],
  tumbler: [0.1, 0.07],
  bottle: [0.05, 0.06],
  glass: [0.09, 0.1],
  "wine-glass": [0.12, 0],
};

/** The stem of a wine glass and its foot, as shares of its widest diameter. */
const STEM = { long: 0.95, thin: 0.05, foot: 0.43, bowl: 0.42 } as const;

/** The shoulder, the neck and the cap of a bottle, as shares of its diameter. */
const NECK = { shoulder: 0.3, wide: 0.29, cap: 0.46, capWide: 0.33 } as const;

const between = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** How thick the wall of a vessel is, in mm. */
export function wallOf({ body, kind }: Pick<Vessel, "body" | "kind">): number {
  return kind === "wine-glass"
    ? 1.2
    : body === "glass"
      ? 2.4
      : body === "steel"
        ? 3
        : 4;
}

/** The room above the design and below it, in mm, by the height where it is given. */
function margins(
  vessel: Vessel,
  more: number,
): readonly [above: number, below: number] {
  const { length, height, kind } = vessel;
  const [rim, foot] = MARGINS[kind];
  const usual = [length * rim, length * foot] as const;
  if (height === null) {
    return usual;
  }
  const room = Math.max(0, height - more - length);
  const share = rim + foot > 0 ? rim / (rim + foot) : 1;
  return [room * share, room * (1 - share)];
}

/** A vessel from its sizes: its pieces, where the design lies on it, and its handle. */
export function vesselShape(vessel: Vessel): VesselShape {
  return vessel.kind === "wine-glass"
    ? stemmed(vessel)
    : vessel.kind === "bottle"
      ? bottled(vessel)
      : open(vessel);
}

/** How wide a cone is at a height, from the ends of the design on it, no narrower than a third of its narrow end. */
function coneOf(vessel: Vessel, foot: number): (height: number) => number {
  const { top, bottom, length } = vessel;
  const slope = (top - bottom) / 2 / length;
  const least = Math.min(top, bottom) / 6;
  return (height) => Math.max(least, bottom / 2 + (height - foot) * slope);
}

/** A mug, a tumbler or a glass, open at its top. */
function open(vessel: Vessel): VesselShape {
  const [above, below] = margins(vessel, 0);
  const { body, length } = vessel;
  const height = below + length + above;
  const wide = coneOf(vessel, below);
  const wall = wallOf(vessel);
  const [rt, rb] = [wide(height), wide(0)];
  // A heavy bottom of glass; one of ceramics and steel as thick as it needs.
  const base = body === "glass" ? between(height * 0.09, 5, 14) : wall * 1.5;
  const inside: VesselPiece = {
    part: "inside",
    profile: profile([
      { at: [rt - wall, height - wall / 2] },
      { at: [wide(base) - wall, base], round: between(rb * 0.25, 2, 12) },
      { at: [0, base] },
    ]),
  };
  if (body === "steel") {
    // The coat between a rim and a foot of bare metal, as tumblers have them.
    const rim = between(above * 0.7, 2.5, 9);
    const foot = between(below * 0.6, 1.5, 5);
    return {
      height,
      radius: Math.max(rt, rb),
      design: [
        [wide(below), below],
        [wide(below + length), below + length],
      ],
      pieces: [
        {
          part: "metal",
          profile: profile([
            { at: [0, 1] },
            { at: [rb - 5, 1] },
            { at: [rb - 4, 0], round: 0.8 },
            { at: [wide(0) - 0.8, 0], round: 1.2 },
            { at: [wide(foot) - 0.8, foot] },
          ]),
        },
        {
          part: "outside",
          profile: profile([
            { at: [wide(foot) - 0.8, foot] },
            { at: [wide(foot), foot], round: 0.6 },
            { at: [wide(height - rim), height - rim], round: 0.6 },
            { at: [wide(height - rim) - 0.7, height - rim] },
          ]),
        },
        {
          part: "metal",
          profile: profile([
            { at: [wide(height - rim) - 0.7, height - rim] },
            { at: [rt - 0.7, height], round: 0.7 },
            { at: [rt - wall, height], round: 0.7 },
            { at: [rt - wall, height - wall] },
          ]),
        },
        { ...inside, part: "metal" },
      ],
      handle: handleOf(vessel, wide, height),
    };
  }
  return {
    height,
    radius: Math.max(rt, rb),
    design: [
      [wide(below), below],
      [wide(below + length), below + length],
    ],
    pieces: [
      {
        part: "outside",
        profile: profile([
          { at: [0, body === "glass" ? 0.8 : 2] },
          { at: [rb - 8, body === "glass" ? 0.8 : 2] },
          { at: [rb - 6.5, 0], round: 1 },
          { at: [rb - 0.2, 0], round: body === "glass" ? 2.2 : 3.2 },
          { at: [rt, height], round: wall * 0.48 },
          { at: [rt - wall, height], round: wall * 0.48 },
          { at: [rt - wall, height - wall / 2] },
        ]),
      },
      inside,
    ],
    handle: handleOf(vessel, wide, height),
  };
}

/** The handle of a mug, opposite to the middle of its design; null where the design leaves no room for one. */
function handleOf(
  { handle, body, length }: Vessel,
  wide: (height: number) => number,
  height: number,
): VesselHandle | null {
  if (handle <= 0) {
    return null;
  }
  const [high, low] = [height * 0.82, height * 0.2];
  const [up, down] = [wide(high), wide(low)];
  const reach = between(length * 0.42, 14, 46);
  const wall = wallOf({ body, kind: "mug" });
  const start: Turned = [up - wall * 0.6, high];
  // An ear: out of the wall nearly level, round, and back into it lower down.
  return {
    path: [
      start,
      ...curve(
        start,
        [up + reach * 1.42, high + height * 0.06],
        [down + reach * 1.24, low - height * 0.02],
        [down - wall * 0.6, low],
        48,
      ),
    ],
    // No wider than the room that the design leaves it.
    wide: Math.min(
      between(length * 0.075, 4, 8),
      (up * handle * Math.PI) / 180 / 3,
    ),
    thick: between(length * 0.05, 3, 5.4),
  };
}

/** A bottle: its body, its shoulder and its neck, and its cap of metal. */
function bottled(vessel: Vessel): VesselShape {
  const across = Math.max(vessel.top, vessel.bottom);
  const [shoulder, cap] = [across * NECK.shoulder, across * NECK.cap];
  const lip = across * 0.05;
  const [above, below] = margins(vessel, shoulder + lip + cap);
  const { length } = vessel;
  const wide = coneOf(vessel, below);
  const body = below + length + above;
  const neck = across * NECK.wide;
  const hat = across * NECK.capWide;
  const rb = wide(0);
  const height = body + shoulder + lip + cap;
  const from: Turned = [wide(body), body];
  const to: Turned = [neck, body + shoulder];
  return {
    height,
    radius: across / 2,
    design: [
      [wide(below), below],
      [wide(below + length), below + length],
    ],
    pieces: [
      {
        part: "outside",
        profile: profile([
          { at: [0, 1.5] },
          { at: [rb - 7, 1.5] },
          { at: [rb - 5.5, 0], round: 1 },
          { at: [rb, 0], round: 4 },
          { at: from },
          ...curve(
            from,
            [from[0], body + shoulder * 0.62],
            [neck, body + shoulder * 0.45],
            to,
          ).map((at): Corner => ({ at })),
          { at: [neck, body + shoulder + lip] },
        ]),
      },
      {
        part: "metal",
        profile: profile([
          { at: [neck, body + shoulder + lip] },
          { at: [hat, body + shoulder + lip], round: 0.8 },
          { at: [hat, height], round: 2.6 },
          { at: [0, height] },
        ]),
      },
    ],
    handle: null,
  };
}

/** A glass on a stem: the bowl, whose cone carries the design, the stem and the foot. */
function stemmed(vessel: Vessel): VesselShape {
  const across = Math.max(vessel.top, vessel.bottom);
  const { length } = vessel;
  const wall = wallOf(vessel);
  const bowl = vessel.bottom * STEM.bowl;
  const [above] = margins({ ...vessel, height: null }, 0);
  // The stem takes the rest of a height that is given.
  const stem =
    vessel.height === null
      ? across * STEM.long
      : Math.max(across * 0.3, vessel.height - bowl - length - above);
  const below = stem + bowl;
  const height = below + length + above;
  const thin = between(across * STEM.thin, 3, 5);
  const foot = across * STEM.foot;
  const wide = coneOf(vessel, below);
  const rt = wide(height);
  const rb = wide(below);
  // The bowl goes on as the cone comes, round below it into the stem.
  const slope = (vessel.top - vessel.bottom) / 2 / length;
  const start: Turned = [thin, stem - across * 0.05];
  const under = curve(
    start,
    [thin * 1.1, stem + bowl * 0.05],
    [rb - slope * bowl * 0.75, stem + bowl * 0.12],
    [rb, below],
  );
  const inner = curve(
    [rb - wall, below],
    [rb - wall - slope * bowl * 0.75, stem + bowl * 0.17],
    [thin * 3.4, stem + bowl * 0.1],
    [0, stem + bowl * 0.1],
  );
  return {
    height,
    radius: Math.max(rt, rb, foot),
    design: [
      [rb, below],
      [wide(below + length), below + length],
    ],
    pieces: [
      {
        part: "outside",
        profile: profile([
          { at: [0, 0.6] },
          { at: [foot - 3, 0.6] },
          { at: [foot, 0], round: 0.8 },
          { at: [foot, 1.6], round: 0.7 },
          ...curve(
            [foot - 1, 1.7],
            [foot * 0.55, 3.2],
            [thin * 1.15, 3.6],
            [thin, across * 0.2],
          ).map((at): Corner => ({ at })),
          { at: start },
          ...under.map((at): Corner => ({ at })),
          { at: [rt, height], round: wall * 0.48 },
          { at: [rt - wall, height], round: wall * 0.48 },
          { at: [rt - wall, height - wall] },
        ]),
      },
      {
        part: "inside",
        profile: profile([
          { at: [rt - wall, height - wall] },
          { at: [rb - wall, below] },
          ...inner.map((at): Corner => ({ at })),
        ]),
      },
    ],
    handle: null,
  };
}

/** A mark of the design by its columns: how far its left and its right lie round the vessel, and how much of it there is. */
export interface MarkSpan {
  /** From 0 at the left edge of the design to 1 at its right. */
  readonly from: number;
  readonly to: number;
  /** How much it counts, such as its area. */
  readonly weight: number;
}

/** How far round the camera looks for the best side, in degrees. */
const STEP = 5;

/** The cosine of the angle from which on a mark is too narrow at the edge of a vessel to read. */
const READ = 0.42;

/**
 * From where a vessel shows best, in degrees round it to the right of the middle of its
 * design: where most of what is drawn on it faces the camera and its handle stands to
 * the side, as one photographs a mug; straight at the middle where nothing says better.
 */
export function bestTurn(marks: readonly MarkSpan[], handle: number): number {
  const around = 360 - handle;
  const total = marks.reduce((sum, mark) => sum + mark.weight, 0);
  const rad = Math.PI / 180;
  const seen = (turn: number) => {
    let sum = 0;
    for (const { from, to, weight } of marks) {
      for (let part = 0; part < 8; part += 1) {
        const at = from + ((to - from) * (part + 0.5)) / 8;
        const angle = ((at - 0.5) * around - turn) * rad;
        const facing = Math.cos(angle);
        // What bends away round the edge counts against the side that shows it so.
        sum += (weight / 8) * (facing > READ ? facing : facing - READ);
      }
    }
    const drawn = total > 0 ? sum / total : 0;
    // The handle, opposite to the middle, shows once it stands out beside the wall: a mug
    // without it looks like a pot. More of it is no better.
    const out = Math.abs(Math.sin((180 - turn) * rad));
    const grip =
      handle > 0 ? 0.12 * Math.min(1, Math.max(0, (out - 0.5) / 0.14)) : 0;
    // With its handle to the right, as one holds it, where both sides show as much.
    const right = turn > 0 && handle > 0 ? 0.03 : 0;
    return drawn + grip + right;
  };
  let best = 0;
  let most = seen(0) + 0.002;
  for (let turn = STEP; turn < 180; turn += STEP) {
    for (const side of [turn, -turn]) {
      const value = seen(side);
      if (value > most + 1e-9) {
        best = side;
        most = value;
      }
    }
  }
  return best;
}

/** The most pictures of further sides of a vessel, and the least share of its design that one is worth. */
const MORE_SIDES = 2;
const WORTH = 0.1;

/**
 * From where else a vessel is looked at, in degrees, so that all that is drawn on it is
 * seen once: the side that shows most of what the pictures so far hide, until they hide
 * next to nothing.
 */
export function moreTurns(
  marks: readonly MarkSpan[],
  handle: number,
  first: number,
): number[] {
  const around = 360 - handle;
  const total = marks.reduce((sum, mark) => sum + mark.weight, 0);
  const facing = (at: number, turn: number) =>
    Math.cos((((at - 0.5) * around - turn) * Math.PI) / 180);
  const spots = marks.flatMap(({ from, to, weight }) =>
    Array.from({ length: 24 }, (_, part) => ({
      at: from + ((to - from) * (part + 0.5)) / 24,
      weight: weight / 24,
    })),
  );
  const hidden = (turn: number, of: typeof spots) =>
    of.filter(({ at }) => facing(at, turn) <= READ);
  const turns: number[] = [];
  let left = hidden(first, spots);
  while (
    turns.length < MORE_SIDES &&
    left.reduce((sum, { weight }) => sum + weight, 0) > total * WORTH
  ) {
    let best = 0;
    let most = -1;
    for (let turn = -180 + STEP; turn <= 180; turn += STEP) {
      const shown = left.reduce(
        (sum, { at, weight }) => sum + weight * Math.max(0, facing(at, turn)),
        0,
      );
      if (shown > most + 1e-9) {
        best = turn;
        most = shown;
      }
    }
    turns.push(best);
    left = hidden(best, left);
  }
  return turns;
}
