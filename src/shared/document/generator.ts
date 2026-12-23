/**
 * Parametric shapes, as decision 0040 decides: a polygon of n corners, a star of n
 * points and a living hinge keep the numbers they come from, and their outline is
 * drawn from them again after each change. A polygon and a star are centred on the
 * origin of the path, their first corner straight up; a hinge fills its area from the
 * origin, as a jigsaw puzzle does. Plain functions, so that the window and the chat
 * draw the same.
 */

import { type PuzzleNumbers, puzzlePath, puzzleProblem } from "./puzzle.ts";

export type Generator =
  | {
      readonly type: "polygon";
      /** The number of corners, 3 or more. */
      readonly sides: number;
      /** The distance of the corners from the middle, in mm. */
      readonly radius: number;
    }
  | {
      readonly type: "star";
      /** The number of points, 3 or more. */
      readonly points: number;
      /** The distance of the points and of the inner corners from the middle, in mm. */
      readonly outer: number;
      readonly inner: number;
    }
  | {
      /**
       * A living hinge: rows of slits that make a panel bend, each column offset by
       * half a slit from the last, all in mm.
       */
      readonly type: "hinge";
      /** The area that the slits fill, from the origin. */
      readonly width: number;
      readonly height: number;
      /** How long a slit is, how much material stays between two, and how far the columns lie apart. */
      readonly slit: number;
      readonly bridge: number;
      readonly spacing: number;
    }
  | ({ readonly type: "puzzle" } & PuzzleNumbers)
  | Part;

/**
 * The parts of the workshop: a gear, a comb to find the kerf, two boards joined by
 * dovetails, the slot of a screw with its nut, a tag with a hole, a coaster, and a
 * slot with round ends.
 */
export type Part =
  | {
      /** A spur gear of involute teeth, centred, of a module in mm, with a bore. */
      readonly type: "gear";
      readonly teeth: number;
      readonly module: number;
      readonly bore: number;
    }
  | {
      /** A strip with slots each a step narrower than the material, to find the fit. */
      readonly type: "comb";
      readonly material: number;
      readonly slots: number;
      readonly slotStep: number;
      readonly slotDepth: number;
    }
  | {
      /** Two boards, one of tails and one of their sockets, side by side. */
      readonly type: "dovetail";
      readonly boardLength: number;
      readonly boardBreadth: number;
      readonly tails: number;
      readonly tailDepth: number;
      /** The angle of the sides of a tail, in degrees. */
      readonly tailAngle: number;
    }
  | {
      /** The slot of a screw into the edge of a board, with the cross slot of its nut. */
      readonly type: "tslot";
      readonly screw: number;
      readonly screwLength: number;
      readonly nut: number;
      readonly nutThickness: number;
      readonly nutAt: number;
    }
  | {
      /** A tag with round corners and a hole to hang it by. */
      readonly type: "tag";
      readonly tagLength: number;
      readonly tagBreadth: number;
      readonly tagCorner: number;
      readonly hole: number;
    }
  | {
      /** A round coaster, its edge in scallops, or plain for none. */
      readonly type: "coaster";
      readonly diameter: number;
      readonly scallops: number;
    }
  | {
      /**
       * A slot with round ends, centred, along x: as long overall as its length, as
       * wide as its width, which is at most the length; a circle where both are one.
       */
      readonly type: "slot";
      readonly slotLength: number;
      readonly slotWidth: number;
    };

/** The type of each part. */
export const PART_TYPES = [
  "gear",
  "comb",
  "dovetail",
  "tslot",
  "tag",
  "coaster",
  "slot",
] as const;

/** The numbers of each part: its lengths in mm, and its counts with their least and most. */
const PART_FIELDS: Record<
  Part["type"],
  {
    readonly lengths: readonly string[];
    readonly counts: readonly (readonly [string, number, number])[];
  }
> = {
  gear: { lengths: ["module"], counts: [["teeth", 6, 200]] },
  comb: {
    lengths: ["material", "slotStep", "slotDepth"],
    counts: [["slots", 2, 20]],
  },
  dovetail: {
    lengths: ["boardLength", "boardBreadth", "tailDepth"],
    counts: [["tails", 1, 20]],
  },
  tslot: {
    lengths: ["screw", "screwLength", "nut", "nutThickness", "nutAt"],
    counts: [],
  },
  tag: { lengths: ["tagLength", "tagBreadth"], counts: [] },
  coaster: { lengths: ["diameter"], counts: [["scallops", 0, 96]] },
  slot: { lengths: ["slotLength", "slotWidth"], counts: [] },
};

/** The default of each part, as the menu makes it. */
export const PART_DEFAULTS: Record<Part["type"], Part> = {
  gear: { type: "gear", teeth: 20, module: 2, bore: 5 },
  comb: { type: "comb", material: 3, slots: 6, slotStep: 0.05, slotDepth: 8 },
  dovetail: {
    type: "dovetail",
    boardLength: 80,
    boardBreadth: 40,
    tails: 3,
    tailDepth: 6,
    tailAngle: 10,
  },
  tslot: {
    type: "tslot",
    screw: 3,
    screwLength: 12,
    nut: 5.7,
    nutThickness: 2.6,
    nutAt: 5,
  },
  tag: { type: "tag", tagLength: 60, tagBreadth: 25, tagCorner: 4, hole: 5 },
  coaster: { type: "coaster", diameter: 95, scallops: 12 },
  slot: { type: "slot", slotLength: 20, slotWidth: 6 },
};

/**
 * The numbers of the shapes and the parts that a formula can set, which draw their
 * outline again; the size of a hinge is that of its box, as for any path.
 */
export const GENERATOR_KEYS = [
  "sides",
  "radius",
  "points",
  "outer",
  "inner",
  "slit",
  "bridge",
  "spacing",
  "teeth",
  "module",
  "bore",
  "material",
  "slots",
  "slotStep",
  "slotDepth",
  "boardLength",
  "boardBreadth",
  "tails",
  "tailDepth",
  "tailAngle",
  "screw",
  "screwLength",
  "nut",
  "nutThickness",
  "nutAt",
  "tagLength",
  "tagBreadth",
  "tagCorner",
  "hole",
  "diameter",
  "scallops",
  "slotLength",
  "slotWidth",
  "columns",
  "rows",
  "knob",
  "seed",
  "frame",
] as const;
export type GeneratorKey = (typeof GENERATOR_KEYS)[number];

/** The numbers that count, which a formula rounds to whole ones. */
const COUNTS: ReadonlySet<string> = new Set([
  "sides",
  "points",
  "columns",
  "rows",
  "seed",
  ...Object.values(PART_FIELDS).flatMap((fields) =>
    fields.counts.map(([key]) => key),
  ),
]);

/**
 * A shape or a part with some of its numbers set to values at once, a count rounded to a
 * whole one; null where it has no such number, or where the values make no shape. At
 * once, as one alone may make none, such as a wider screw before its wider nut.
 */
export function generatorWithAll(
  generator: Generator,
  values: readonly (readonly [GeneratorKey, number])[],
): Generator | null {
  if (!values.every(([key]) => key in generator)) {
    return null;
  }
  const next = {
    ...generator,
    ...Object.fromEntries(
      values.map(([key, value]) => [
        key,
        COUNTS.has(key) ? Math.round(value) : tidy(value),
      ]),
    ),
  } as Generator;
  return generatorProblem(next) ? null : next;
}

/** A shape or a part with one of its numbers set to a value, as generatorWithAll. */
export function generatorWith(
  generator: Generator,
  key: GeneratorKey,
  value: number,
): Generator | null {
  return generatorWithAll(generator, [[key, value]]);
}

/** Why a part makes no shape, or null for one that does. */
function partProblem(raw: Record<string, unknown>): string | null {
  const fields = PART_FIELDS[raw.type as Part["type"]];
  const positive = (value: unknown) =>
    typeof value === "number" && value > 0 && Number.isFinite(value);
  if (!fields.lengths.every((key) => positive(raw[key]))) {
    return "its lengths are more than 0 mm";
  }
  for (const [key, low, high] of fields.counts) {
    const count = raw[key];
    if (
      !Number.isInteger(count) ||
      (count as number) < low ||
      (count as number) > high
    ) {
      return `its ${key} are ${low} to ${high}`;
    }
  }
  const part = raw as unknown as Part;
  switch (part.type) {
    case "gear": {
      const root = (part.module * (part.teeth - 2.5)) / 2;
      return typeof part.bore === "number" &&
        part.bore >= 0 &&
        part.bore < root * 2 - 2 * part.module
        ? null
        : "its bore is 0 or more and leaves a rim of a module";
    }
    case "comb":
      return part.material - (part.slots - 1) * part.slotStep > 0
        ? null
        : "its narrowest slot is wider than 0 mm";
    case "dovetail": {
      const spread =
        part.tailDepth * Math.tan((part.tailAngle * Math.PI) / 180);
      const segment = part.boardLength / (2 * part.tails + 1);
      return part.tailAngle >= 0 && part.tailAngle <= 30 && spread * 2 < segment
        ? null
        : "its tails have an angle of 0 to 30 ° and room between them";
    }
    case "tslot":
      return part.nut > part.screw &&
        part.nutAt + part.nutThickness < part.screwLength
        ? null
        : "its nut is wider than the screw and lies within its length";
    case "tag":
      return typeof part.tagCorner === "number" &&
        part.tagCorner >= 0 &&
        part.tagCorner <= Math.min(part.tagLength, part.tagBreadth) / 2 &&
        typeof part.hole === "number" &&
        part.hole >= 0 &&
        part.hole < part.tagBreadth - 2
        ? null
        : "its corners fit it and its hole leaves 1 mm around";
    case "coaster":
      return null;
    case "slot":
      return part.slotWidth <= part.slotLength
        ? null
        : "its width is at most its length";
  }
}

/** The most slits a hinge takes, so that a typo can't make a million. */
export const MAX_SLITS = 20_000;

/** The columns of a hinge over its width, about its spacing apart, and the slits of each. */
function hingeColumns(
  width: number,
  height: number,
  spacing: number,
  period: number,
): { columns: number; rows: number } {
  return {
    columns: Math.max(2, Math.round(width / spacing) + 1),
    rows: Math.ceil(height / period) + 1,
  };
}

/** The most corners a shape takes, so that a typo can't make a million. */
export const MAX_CORNERS = 360;

/** Why a generator makes no shape, or null for one that does. */
export function generatorProblem(generator: unknown): string | null {
  const raw = (generator ?? {}) as Record<string, unknown>;
  if ((PART_TYPES as readonly unknown[]).includes(raw.type)) {
    return partProblem(raw);
  }
  if (raw.type === "puzzle") {
    return puzzleProblem(raw);
  }
  if (raw.type === "hinge") {
    const lengths = [raw.width, raw.height, raw.slit, raw.bridge, raw.spacing];
    if (
      !lengths.every(
        (length) =>
          typeof length === "number" && length > 0 && Number.isFinite(length),
      )
    ) {
      return "its lengths are more than 0 mm";
    }
    const [width, height, slit, bridge, spacing] = lengths as number[];
    if ((bridge as number) >= (slit as number)) {
      return "its bridges are shorter than its slits";
    }
    const { columns, rows } = hingeColumns(
      width as number,
      height as number,
      spacing as number,
      (slit as number) + (bridge as number),
    );
    if (columns * rows > MAX_SLITS) {
      return `it has at most ${MAX_SLITS} slits`;
    }
    return null;
  }
  const count = raw.type === "polygon" ? raw.sides : raw.points;
  if (raw.type !== "polygon" && raw.type !== "star") {
    return "its type is polygon or star";
  }
  if (
    !Number.isInteger(count) ||
    (count as number) < 3 ||
    (count as number) > MAX_CORNERS
  ) {
    return `it has 3 to ${MAX_CORNERS} corners`;
  }
  const lengths =
    raw.type === "polygon" ? [raw.radius] : [raw.outer, raw.inner];
  if (
    !lengths.every(
      (length) =>
        typeof length === "number" && length > 0 && Number.isFinite(length),
    )
  ) {
    return "its radii are more than 0 mm";
  }
  return null;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The outline of a generator as path data, centred on the origin, the first corner up. */
export function generatorPath(generator: Generator): string {
  if (generator.type === "hinge") {
    return hingePath(generator);
  }
  if (generator.type === "puzzle") {
    return puzzlePath(generator);
  }
  if (generator.type !== "polygon" && generator.type !== "star") {
    return partPath(generator);
  }
  const corners: [number, number][] = [];
  const count =
    generator.type === "polygon" ? generator.sides : generator.points * 2;
  for (let at = 0; at < count; at += 1) {
    const radius =
      generator.type === "polygon"
        ? generator.radius
        : at % 2 === 0
          ? generator.outer
          : generator.inner;
    const angle = -Math.PI / 2 + (at * 2 * Math.PI) / count;
    corners.push([
      tidy(radius * Math.cos(angle)),
      tidy(radius * Math.sin(angle)),
    ]);
  }
  const [first, ...rest] = corners.map(([x, y]) => `${x} ${y}`);
  return `M${first} L${rest.join(" L")} Z`;
}

/**
 * The slits of a hinge as path data: columns from the left to the right edge of its
 * area, each a row of slits from the top down, every other column half a period on,
 * all cut off at the top and the bottom of the area, so that its box is the area.
 */
function hingePath(generator: Extract<Generator, { type: "hinge" }>): string {
  const { width, height, slit, bridge, spacing } = generator;
  const period = slit + bridge;
  const { columns, rows } = hingeColumns(width, height, spacing, period);
  const step = width / (columns - 1);
  const lines: string[] = [];
  for (let column = 0; column < columns; column += 1) {
    const x = tidy(column * step);
    const shift = column % 2 === 0 ? 0 : -period / 2;
    for (let row = 0; row < rows; row += 1) {
      const top = Math.max(0, shift + row * period);
      const bottom = Math.min(height, shift + row * period + slit);
      if (bottom - top > 1e-6) {
        lines.push(`M${x} ${tidy(top)} L${x} ${tidy(bottom)}`);
      }
    }
  }
  return lines.join(" ");
}

/** A closed outline of points as path data. */
function ring(points: readonly (readonly [number, number])[]): string {
  const [first, ...rest] = points.map(([x, y]) => `${tidy(x)} ${tidy(y)}`);
  return `M${first} L${rest.join(" L")} Z`;
}

/** A circle of a radius about a point, as a ring of short lines. */
function circle(cx: number, cy: number, radius: number, steps = 64) {
  return ring(
    Array.from({ length: steps }, (_, at) => {
      const angle = (at * 2 * Math.PI) / steps;
      return [
        cx + radius * Math.cos(angle),
        cy + radius * Math.sin(angle),
      ] as const;
    }),
  );
}

/** The outline of a part as path data. */
function partPath(part: Part): string {
  switch (part.type) {
    case "gear":
      return gearPath(part);
    case "comb": {
      // Slots a step narrower each, open at the top, the strip around them.
      const pitch = part.material + 6;
      const width = part.slots * pitch + 6;
      const height = part.slotDepth + 10;
      const points: [number, number][] = [[0, 0]];
      for (let at = 0; at < part.slots; at += 1) {
        const slot = part.material - at * part.slotStep;
        const middle = 3 + pitch * (at + 0.5);
        points.push(
          [middle - slot / 2, 0],
          [middle - slot / 2, part.slotDepth],
          [middle + slot / 2, part.slotDepth],
          [middle + slot / 2, 0],
        );
      }
      points.push([width, 0], [width, height], [0, height]);
      return ring(points);
    }
    case "dovetail":
      return dovetailPath(part);
    case "tslot": {
      const screw = part.screw / 2;
      const nut = part.nut / 2;
      const [top, bottom] = [part.nutAt, part.nutAt + part.nutThickness];
      return ring([
        [-screw, 0],
        [-screw, top],
        [-nut, top],
        [-nut, bottom],
        [-screw, bottom],
        [-screw, part.screwLength],
        [screw, part.screwLength],
        [screw, bottom],
        [nut, bottom],
        [nut, top],
        [screw, top],
        [screw, 0],
      ]);
    }
    case "tag": {
      const { tagLength: length, tagBreadth: breadth, tagCorner: r } = part;
      // Each corner an arc of eight lines.
      const corners: [number, number][] = [];
      const arcs: [number, number, number][] = [
        [length - r, r, -Math.PI / 2],
        [length - r, breadth - r, 0],
        [r, breadth - r, Math.PI / 2],
        [r, r, Math.PI],
      ];
      for (const [cx, cy, start] of arcs) {
        for (let at = 0; at <= 8; at += 1) {
          const angle = start + (at * Math.PI) / 16;
          corners.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
        }
      }
      const outline = ring(corners);
      // The hole as far from the end as from the sides next to it, at the top of a tag
      // that stands upright, and with 1 mm around it there too, where the numbers of an
      // older drawing may give it less.
      const short = Math.min(length, breadth);
      const hole = Math.min(part.hole, short - 2);
      return hole > 0
        ? `${outline} ${circle(short / 2, short / 2, hole / 2, 32)}`
        : outline;
    }
    case "slot": {
      // Two half circles, joined by the straight sides, as true arcs for the laser.
      const r = part.slotWidth / 2;
      const [h, top, bottom] = [
        tidy(part.slotLength / 2 - r),
        tidy(-r),
        tidy(r),
      ];
      const arc = `A${tidy(r)} ${tidy(r)} 0 0 1`;
      return `M${-h + 0} ${top} L${h} ${top} ${arc} ${h} ${bottom} L${-h + 0} ${bottom} ${arc} ${-h + 0} ${top} Z`;
    }
    case "coaster": {
      const radius = part.diameter / 2;
      if (part.scallops === 0) {
        return circle(0, 0, radius, 180);
      }
      // Each scallop an arch out of the circle, a tenth of the radius at most.
      const steps = part.scallops * 16;
      const depth = Math.min(
        radius * 0.1,
        (Math.PI * radius) / part.scallops / 2,
      );
      return ring(
        Array.from({ length: steps }, (_, at) => {
          const angle = -Math.PI / 2 + (at * 2 * Math.PI) / steps;
          // In along the line between two scallops, out in the middle of each.
          const bump = Math.abs(
            Math.sin(((angle + Math.PI / 2) * part.scallops) / 2),
          );
          const r = radius - depth + depth * bump;
          return [r * Math.cos(angle), r * Math.sin(angle)] as const;
        }),
      );
    }
  }
}

/**
 * A spur gear of involute teeth, of a pressure angle of 20°: its first tooth straight
 * up, each flank drawn along the involute of its base circle from the root to the tip.
 */
function gearPath(gear: Extract<Part, { type: "gear" }>): string {
  const { teeth, module } = gear;
  const pressure = (20 * Math.PI) / 180;
  const pitch = (module * teeth) / 2;
  const base = pitch * Math.cos(pressure);
  const tip = pitch + module;
  const root = pitch - 1.25 * module;
  const involute = Math.tan(pressure) - pressure;
  // Half the angle of a tooth on the base circle.
  const half = Math.PI / (2 * teeth) + involute;
  const from = root > base ? Math.sqrt((root / base) ** 2 - 1) : 0;
  const to = Math.sqrt((tip / base) ** 2 - 1);
  const flank = Array.from({ length: 9 }, (_, at) => {
    const t = from + ((to - from) * at) / 8;
    return { radius: base * Math.sqrt(1 + t * t), angle: t - Math.atan(t) };
  });
  const polar = (radius: number, angle: number) =>
    [
      radius * Math.cos(angle - Math.PI / 2),
      radius * Math.sin(angle - Math.PI / 2),
    ] as const;
  const points: (readonly [number, number])[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const middle = (tooth * 2 * Math.PI) / teeth;
    // The root before it, then up the one flank, over the tip, down the other. Where the
    // root lies outside the base circle, from 42 teeth on, the flank begins on the root:
    // the angle of the tooth on the base circle would lie behind the middle of the gap,
    // in the tooth before.
    points.push(polar(root, middle - Math.PI / teeth));
    if (root < base) {
      points.push(polar(root, middle - half));
    }
    for (const point of flank) {
      points.push(polar(point.radius, middle - half + point.angle));
    }
    for (const point of [...flank].reverse()) {
      points.push(polar(point.radius, middle + half - point.angle));
    }
    if (root < base) {
      points.push(polar(root, middle + half));
    }
  }
  const outline = ring(points);
  return gear.bore > 0 ? `${outline} ${circle(0, 0, gear.bore / 2)}` : outline;
}

/**
 * Two boards joined by dovetails: the one of tails, which stand out of its top edge
 * wider at their ends, and beside it the one of sockets, cut into its bottom edge.
 */
function dovetailPath(part: Extract<Part, { type: "dovetail" }>): string {
  const { boardLength: length, boardBreadth: breadth, tails } = part;
  const depth = part.tailDepth;
  const spread = depth * Math.tan((part.tailAngle * Math.PI) / 180);
  const segment = length / (2 * tails + 1);
  const spans = Array.from({ length: tails }, (_, at) => [
    segment * (2 * at + 1),
    segment * (2 * at + 2),
  ]);
  const board: [number, number][] = [[0, depth]];
  for (const [a, b] of spans as [number, number][]) {
    board.push([a, depth], [a - spread, 0], [b + spread, 0], [b, depth]);
  }
  board.push([length, depth], [length, depth + breadth], [0, depth + breadth]);
  // The sockets, beside it: wide where the tails end, narrow at the edge.
  const left = length + 5;
  const sockets: [number, number][] = [
    [left, 0],
    [left + length, 0],
    [left + length, breadth + depth],
  ];
  for (const [a, b] of [...(spans as [number, number][])].reverse()) {
    sockets.push(
      [left + b, breadth + depth],
      [left + b + spread, breadth],
      [left + a - spread, breadth],
      [left + a, breadth + depth],
    );
  }
  sockets.push([left, breadth + depth]);
  return `${ring(board)} ${ring(sockets)}`;
}

/** A part or a shape scaled the same both ways: its lengths so much larger, its counts as they were. */
export function scaledGenerator(
  generator: Generator,
  scale: number,
): Generator {
  const tidyScaled = (value: number) => tidy(value * scale);
  switch (generator.type) {
    case "polygon":
      return { ...generator, radius: tidyScaled(generator.radius) };
    case "star":
      return {
        ...generator,
        outer: tidyScaled(generator.outer),
        inner: tidyScaled(generator.inner),
      };
    case "hinge":
    case "puzzle":
      return generator;
    default: {
      const fields = PART_FIELDS[generator.type];
      const extra =
        generator.type === "gear"
          ? ["bore"]
          : generator.type === "tag"
            ? ["tagCorner", "hole"]
            : [];
      return Object.fromEntries(
        Object.entries(generator).map(([key, value]) => [
          key,
          [...fields.lengths, ...extra].includes(key)
            ? tidyScaled(value as number)
            : value,
        ]),
      ) as Part;
    }
  }
}
