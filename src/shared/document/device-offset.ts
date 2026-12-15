/**
 * The offset between two devices, measured once: where the X1 or the C1 makes a line
 * that the O1 printed at the same place, as the user lays the print into it. The O1
 * prints a test of two scales, in X and in Y, each of numbered groups, and three
 * crosses; the second device makes a line beside each printed one, each group at an
 * offset of its own, and three crosses on the printed ones. The group whose two lines
 * run on as one line says the offset, as xTool Studio's calibration of the C1 asks for
 * "the number of the line group with the greatest overlap". Promptline keeps it for the
 * pair of devices and moves the jobs of the second device by it. A test made with an
 * offset kept already measures what is left of it, so a second test makes it finer.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import { isO1 } from "./machines.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  type Process,
} from "./model.ts";

/** The pairs of devices whose offset Promptline keeps: the O1 then the X1, the O1 then the C1. */
export const OFFSET_PAIRS = ["o1>x1", "o1>c1"] as const;
export type OffsetPair = (typeof OFFSET_PAIRS)[number];

/** An offset in mm, which the jobs of the second device of a pair move by. */
export interface Offset {
  readonly x: number;
  readonly y: number;
}

/** The offsets kept, by their pair; none for a pair not measured. */
export type Offsets = Readonly<Partial<Record<OffsetPair, Offset>>>;

/** The largest offset that Promptline keeps, in mm either way, beyond which the print lies elsewhere. */
export const MAX_OFFSET = 20;

/**
 * The offset of each group of a scale, in mm, from the first to the last: in tenths of
 * a mm near nothing, coarser further out, so that one test reads a small offset
 * finely and a larger one at all.
 */
export const GROUP_OFFSETS: readonly number[] = [
  -2, -1.75, -1.5, -1.25, -1, -0.9, -0.8, -0.7, -0.6, -0.5, -0.4, -0.3, -0.2,
  -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5, 1.75, 2,
];

/** How many groups a scale has; the group in the middle has no offset. */
export const GROUPS = GROUP_OFFSETS.length;

/** The distance between the groups of a scale, in mm: more than twice the largest offset, so that no line meets the next group's. */
const PITCH = 4.5;

/** How long each line of a group is, in mm, on either side of the line where they meet. */
const LINE = 8;

/** How wide a printed line is, in mm. */
const PRINTED = 0.3;

/** Where the scale in X starts and where its lines meet, and where the scale in Y starts and its lines meet, in mm. */
const X_START = 30;
const X_MEET = 34;
const Y_START = 50;
const Y_MEET = 26;

/** The crosses, in mm: their middles and how long each arm is. */
const CROSSES: readonly (readonly [number, number])[] = [
  [80, 80],
  [160, 80],
  [80, 170],
];
const ARM = 6;

/** Whether a value is an offset that Promptline keeps. */
function isOffset(value: unknown): value is Offset {
  const raw = (value ?? {}) as Record<string, unknown>;
  return (
    typeof value === "object" &&
    value !== null &&
    [raw.x, raw.y].every(
      (each) =>
        typeof each === "number" &&
        Number.isFinite(each) &&
        Math.abs(each) <= MAX_OFFSET,
    )
  );
}

/** The offsets as the settings keep them: those that are right, by their pairs; null where the value isn't a map of them. */
export function offsetsOf(raw: unknown): Offsets | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const entries = Object.entries(raw as Record<string, unknown>);
  if (
    entries.some(
      ([pair, offset]) =>
        !(OFFSET_PAIRS as readonly string[]).includes(pair) ||
        !isOffset(offset),
    )
  ) {
    return null;
  }
  return Object.fromEntries(
    entries.map(([pair, offset]) => [
      pair,
      { x: (offset as Offset).x, y: (offset as Offset).y },
    ]),
  ) as Offsets;
}

/** The pair of a device that printed and one that makes the next job of the same material; null for no pair kept. */
export function pairOf(
  first: string | undefined,
  second: string | undefined,
): OffsetPair | null {
  if (!isO1(first) || first === "o1-rotary") {
    return null;
  }
  return second === "x1" ? "o1>x1" : second === "c1" ? "o1>c1" : null;
}

/** The pair of devices in words, such as "O1 → X1". */
export function pairName(pair: OffsetPair): string {
  return pair === "o1>x1" ? "O1 → X1" : "O1 → C1";
}

/** The device that a pair names second, which makes the lines of its test. */
export function secondOf(pair: OffsetPair): "x1" | "c1" {
  return pair === "o1>x1" ? "x1" : "c1";
}

/** The offset kept for a pair; none where it wasn't measured. */
export function offsetFor(
  offsets: Offsets,
  pair: OffsetPair | null,
): Offset | null {
  return pair ? (offsets[pair] ?? null) : null;
}

/** A number of mm to a hundredth, without -0. */
const tidy = (value: number) => Math.round(value * 100) / 100 + 0;

/** A rectangle as path data, filled where it prints. */
function box(x: number, y: number, width: number, height: number): string {
  return `M${tidy(x)} ${tidy(y)}h${tidy(width)}v${tidy(height)}h${tidy(-width)}Z`;
}

/** A line as path data, which the second device follows. */
function line(x1: number, y1: number, x2: number, y2: number): string {
  return `M${tidy(x1)} ${tidy(y1)}L${tidy(x2)} ${tidy(y2)}`;
}

/**
 * The segments of each digit, as a display of seven segments shows them: a, b, c, d,
 * e, f, g, from the top clockwise and the middle last.
 */
const SEGMENTS: readonly string[] = [
  "abcdef",
  "bc",
  "abdeg",
  "abcdg",
  "bcfg",
  "acdfg",
  "acdefg",
  "abc",
  "abcdefg",
  "abcdfg",
];

/** How wide and how high a digit is, and how thick its segments are, in mm. */
const DIGIT_WIDTH = 1.4;
const DIGIT_HEIGHT = 2.4;
const STROKE = 0.35;

/** A number in digits of seven segments, filled, with its top left corner at x, y, as path data. */
export function digitsPath(number: number, x: number, y: number): string {
  const half = DIGIT_HEIGHT / 2;
  const parts: string[] = [];
  [...String(number)].forEach((char, place) => {
    const left = x + place * (DIGIT_WIDTH + 0.6);
    const right = left + DIGIT_WIDTH - STROKE;
    const segments: Record<string, string> = {
      a: box(left, y, DIGIT_WIDTH, STROKE),
      b: box(right, y, STROKE, half),
      c: box(right, y + half, STROKE, half),
      d: box(left, y + DIGIT_HEIGHT - STROKE, DIGIT_WIDTH, STROKE),
      e: box(left, y + half, STROKE, half),
      f: box(left, y, STROKE, half),
      g: box(left, y + half - STROKE / 2, DIGIT_WIDTH, STROKE),
    };
    for (const segment of SEGMENTS[Number(char)] as string) {
      parts.push(segments[segment] as string);
    }
  });
  return parts.join("");
}

/** Where the group of a number, counted from 1, lies along its scale, in mm. */
function groupAt(start: number, group: number): number {
  return start + (group - 1) * PITCH;
}

/** An object of the test: a path in mm, filled where it prints, a line where it cuts. */
function testPath(
  id: string,
  name: string,
  d: string,
  printed: boolean,
): DrawObject {
  return {
    id,
    kind: "path",
    name,
    transform: [1, 0, 0, 1, 0, 0],
    style: printed
      ? { fill: "#000000", stroke: null, strokeWidth: 0 }
      : { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    d,
  };
}

/** A document of one layer of a process on the working area of a machine, with its objects. */
function testDocument(
  machine: {
    readonly width: number;
    readonly height: number;
    readonly id: string;
  },
  layer: Omit<Layer, "objects" | "visible" | "locked">,
  objects: readonly DrawObject[],
): Document {
  const empty = createDocument({
    width: machine.width,
    height: machine.height,
    machine: machine.id,
  });
  return {
    ...empty,
    layers: [
      {
        ...layer,
        visible: true,
        locked: false,
        objects: objects.map((object) => object.id),
      },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
  };
}

/**
 * What the O1 prints of the test, on its large board: the lines of both scales, the
 * number of each group beside its line, and the three crosses, filled in black.
 */
export function offsetPrintDocument(name: string): Document {
  const xLines: string[] = [];
  const yLines: string[] = [];
  const numbers: string[] = [];
  for (let group = 1; group <= GROUPS; group += 1) {
    const x = groupAt(X_START, group);
    xLines.push(box(x - PRINTED / 2, X_MEET - LINE, PRINTED, LINE));
    numbers.push(digitsPath(group, x - 1, X_MEET - LINE - DIGIT_HEIGHT - 1.5));
    const y = groupAt(Y_START, group);
    yLines.push(box(Y_MEET - LINE, y - PRINTED / 2, LINE, PRINTED));
    numbers.push(digitsPath(group, Y_MEET - LINE - 5, y - DIGIT_HEIGHT / 2));
  }
  const crosses = CROSSES.map(
    ([x, y]) =>
      box(x - ARM, y - PRINTED / 2, ARM * 2, PRINTED) +
      box(x - PRINTED / 2, y - ARM, PRINTED, ARM * 2),
  );
  return testDocument(
    { id: "o1", width: 330, height: 420 },
    { id: "offset-print", name, process: "engrave-vector" },
    [
      testPath("offset-x", "X", xLines.join(""), true),
      testPath("offset-y", "Y", yLines.join(""), true),
      testPath("offset-numbers", "1–29", numbers.join(""), true),
      testPath("offset-crosses", "+", crosses.join(""), true),
    ],
  );
}

/**
 * What the second device makes of the test: beside each printed line, a line of its
 * group's offset, and a cross on each printed cross, all moved by the offset kept
 * already, so that the test measures what is left of it. The X1 scores them, the C1
 * cuts them into the paper's top layer.
 */
export function offsetCutDocument(
  pair: OffsetPair,
  kept: Offset | null,
  name: string,
): Document {
  const by = kept ?? { x: 0, y: 0 };
  const xLines: string[] = [];
  const yLines: string[] = [];
  GROUP_OFFSETS.forEach((offset, index) => {
    const x = groupAt(X_START, index + 1) + offset + by.x;
    xLines.push(line(x, X_MEET + by.y, x, X_MEET + LINE + by.y));
    const y = groupAt(Y_START, index + 1) + offset + by.y;
    yLines.push(line(Y_MEET + by.x, y, Y_MEET + LINE + by.x, y));
  });
  const crosses = CROSSES.map(
    ([x, y]) =>
      line(x - ARM + by.x, y + by.y, x + ARM + by.x, y + by.y) +
      line(x + by.x, y - ARM + by.y, x + by.x, y + ARM + by.y),
  );
  const second = secondOf(pair);
  const process: Process = second === "x1" ? "score" : "cut";
  return testDocument(
    second === "x1"
      ? { id: "x1", width: 615, height: 320 }
      : { id: "c1", width: 304.8, height: 304.8 },
    {
      id: "offset-cut",
      name,
      process,
      ...(second === "c1" ? { cutMode: "kiss" as const } : {}),
    },
    [
      testPath("offset-x", "X", xLines.join(""), false),
      testPath("offset-y", "Y", yLines.join(""), false),
      testPath("offset-crosses", "+", crosses.join(""), false),
    ],
  );
}

/** What the reading of a test gives: the offset to keep, and whether a group at an end matched, so that it may be larger still. */
export interface OffsetReading {
  readonly offset: Offset;
  readonly edge: boolean;
}

/**
 * The offset that the groups read on a test say, each counted from 1, with the offset
 * that the test was made with: the line of the second device landed where its group's
 * offset and the kept one put it, less the offset that is still there, so the offset
 * left is the group's, which the kept one takes on. Null for a number of no group.
 */
export function offsetReading(
  groupX: number,
  groupY: number,
  kept: Offset | null,
): OffsetReading | null {
  const right = (group: number) =>
    Number.isInteger(group) && group >= 1 && group <= GROUPS;
  if (!right(groupX) || !right(groupY)) {
    return null;
  }
  const by = kept ?? { x: 0, y: 0 };
  const clamp = (value: number) =>
    Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, tidy(value)));
  return {
    offset: {
      x: clamp(by.x + (GROUP_OFFSETS[groupX - 1] as number)),
      y: clamp(by.y + (GROUP_OFFSETS[groupY - 1] as number)),
    },
    edge: [groupX, groupY].some((group) => group === 1 || group === GROUPS),
  };
}

/** The offsets with one kept or taken away. */
export function offsetsWith(
  offsets: Offsets,
  pair: OffsetPair,
  offset: Offset | null,
): Offsets {
  const { [pair]: _gone, ...rest } = offsets;
  return offset ? { ...rest, [pair]: offset } : rest;
}
