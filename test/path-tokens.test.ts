/**
 * The reader of the numbers and letters of path data against the patterns that read
 * them before: for path data of every command, written in every way and with all that
 * isn't path data between, the outline of check.ts and the parts of path-data.ts are
 * the very same as those that the patterns gave, number for number, also -0, and null
 * where they were null. The readers before are kept here as they were.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outlineOf } from "../src/shared/document/check.ts";
import {
  type Anchor,
  arcCurves,
  type Draft,
  type Point,
  parsePath,
} from "../src/shared/document/path-data.ts";
import {
  argumentsOf,
  EXPONENT,
  NUMBER,
  pathTokens,
} from "../src/shared/document/path-tokens.ts";

const ARGUMENTS: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

interface OldOutline {
  points: [number, number][];
  closed: boolean;
}

const near = (a: Point, b: Point) =>
  Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/** The outline of path data as check.ts read it with its pattern. */
function oldOutlineOf(d: string): OldOutline | null {
  const tokens =
    d.match(/[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/g) ?? [];
  const points: [number, number][] = [];
  let index = 0;
  let command = "";
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let parts = 0;
  let closedParts = 0;
  let open = false;
  while (index < tokens.length) {
    const token = tokens[index] as string;
    if (/[a-zA-Z]/.test(token)) {
      command = token;
      index += 1;
      if (!(command.toLowerCase() in ARGUMENTS)) {
        return null;
      }
      if (command.toLowerCase() === "z") {
        if (open) {
          closedParts += 1;
          open = false;
        }
        x = startX;
        y = startY;
        continue;
      }
    } else if (command === "" || command.toLowerCase() === "z") {
      return null;
    }
    const lower = command.toLowerCase();
    const relative = command !== command.toUpperCase();
    const count = ARGUMENTS[lower] as number;
    const values = tokens.slice(index, index + count).map(Number);
    if (values.length < count || values.some(Number.isNaN)) {
      return null;
    }
    index += count;
    const at = (px: number, py: number): [number, number] =>
      relative ? [x + px, y + py] : [px, py];
    let end: [number, number];
    switch (lower) {
      case "h":
        end = [relative ? x + (values[0] as number) : (values[0] as number), y];
        break;
      case "v":
        end = [x, relative ? y + (values[0] as number) : (values[0] as number)];
        break;
      case "a": {
        end = at(values[5] as number, values[6] as number);
        // The arc stays within its radii of both its ends.
        const radius = Math.max(
          Math.abs(values[0] as number),
          Math.abs(values[1] as number),
        );
        points.push(
          [Math.min(x, end[0]) - radius, Math.min(y, end[1]) - radius],
          [Math.max(x, end[0]) + radius, Math.max(y, end[1]) + radius],
        );
        break;
      }
      default:
        for (let pair = 0; pair + 2 < count; pair += 2) {
          points.push(at(values[pair] as number, values[pair + 1] as number));
        }
        end = at(values[count - 2] as number, values[count - 1] as number);
    }
    if (lower === "m") {
      // Each move starts a part, which a close ends.
      open = true;
      startX = end[0];
      startY = end[1];
      parts += 1;
      // More pairs after a move are lines.
      command = relative ? "l" : "L";
    }
    points.push(end);
    [x, y] = end;
  }
  return { points, closed: parts > 0 && closedParts >= parts };
}

/** The parts of path data as path-data.ts read them with its pattern. */
function oldTokensOf(d: string): string[] {
  const tokens: string[] = [];
  let arc = false;
  let count = 0;
  for (const each of d.match(
    /[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi,
  ) ?? []) {
    if (/^[a-zA-Z]$/.test(each)) {
      arc = each === "a" || each === "A";
      count = 0;
      tokens.push(each);
      continue;
    }
    let token = each;
    while (
      arc &&
      (count % 7 === 3 || count % 7 === 4) &&
      /^[01]./.test(token)
    ) {
      tokens.push(token.charAt(0));
      token = token.slice(1);
      count += 1;
    }
    tokens.push(token);
    count += 1;
  }
  return tokens;
}
function oldParsePath(d: string): Draft[] | null {
  const tokens = oldTokensOf(d);
  const parts: { anchors: Anchor[]; closed: boolean }[] = [];
  let part: { anchors: Anchor[]; closed: boolean } | null = null;
  let command = "";
  let index = 0;
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  // The last handle, which S and T mirror.
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;
  const take = (count: number): number[] | null => {
    const values = tokens.slice(index, index + count).map(Number);
    // Not as it was: a number too large to be a place is none.
    if (values.length < count || !values.every(Number.isFinite)) {
      return null;
    }
    index += count;
    return values;
  };
  const curveTo = (c1: Point, c2: Point, end: Point) => {
    const anchors = (part as { anchors: Anchor[] }).anchors;
    const previous = anchors.at(-1) as Anchor;
    anchors[anchors.length - 1] = { ...previous, out: c1 };
    anchors.push({ at: end, in: c2 });
    current = end;
  };
  const lineTo = (end: Point) => {
    (part as { anchors: Anchor[] }).anchors.push({ at: end });
    current = end;
  };
  while (index < tokens.length) {
    const token = tokens[index] as string;
    if (/^[a-zA-Z]$/.test(token)) {
      command = token;
      index += 1;
      if (!(command.toLowerCase() in ARGUMENTS)) {
        return null;
      }
    } else if (command === "" || command.toLowerCase() === "z") {
      return null;
    }
    const lower = command.toLowerCase();
    const relative = command !== command.toUpperCase();
    const abs = (x: number, y: number): Point =>
      relative ? [current[0] + x, current[1] + y] : [x, y];
    if (lower === "z") {
      if (part) {
        part.closed = true;
        current = start;
      }
      lastCubic = null;
      lastQuad = null;
      continue;
    }
    const values = take(ARGUMENTS[lower] as number);
    if (!values) {
      return null;
    }
    const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0, h = 0] = values;
    if (lower === "m") {
      const at = abs(a, b);
      part = { anchors: [{ at }], closed: false };
      parts.push(part);
      current = at;
      start = at;
      // More pairs after a move are lines.
      command = relative ? "l" : "L";
      lastCubic = null;
      lastQuad = null;
      continue;
    }
    if (!part) {
      return null;
    }
    // Not as it was: what is drawn after a part closed begins one of its own.
    if (part.closed) {
      part = { anchors: [{ at: start }], closed: false };
      parts.push(part);
    }
    switch (lower) {
      case "l":
        lineTo(abs(a, b));
        break;
      case "h":
        lineTo([relative ? current[0] + a : a, current[1]]);
        break;
      case "v":
        lineTo([current[0], relative ? current[1] + a : a]);
        break;
      case "c": {
        const c2 = abs(c, e);
        curveTo(abs(a, b), c2, abs(f, g));
        lastCubic = c2;
        lastQuad = null;
        continue;
      }
      case "s": {
        const c1: Point = lastCubic
          ? [2 * current[0] - lastCubic[0], 2 * current[1] - lastCubic[1]]
          : current;
        const c2 = abs(a, b);
        curveTo(c1, c2, abs(c, e));
        lastCubic = c2;
        lastQuad = null;
        continue;
      }
      case "q":
      case "t": {
        const control: Point =
          lower === "q"
            ? abs(a, b)
            : lastQuad
              ? [2 * current[0] - lastQuad[0], 2 * current[1] - lastQuad[1]]
              : current;
        const end = lower === "q" ? abs(c, e) : abs(a, b);
        const from = current;
        curveTo(
          [
            from[0] + (2 / 3) * (control[0] - from[0]),
            from[1] + (2 / 3) * (control[1] - from[1]),
          ],
          [
            end[0] + (2 / 3) * (control[0] - end[0]),
            end[1] + (2 / 3) * (control[1] - end[1]),
          ],
          end,
        );
        lastQuad = control;
        lastCubic = null;
        continue;
      }
      default: {
        // An arc: radii, turn, the two flags, and its end.
        const end = abs(g, h);
        for (const [c1, c2, to] of arcCurves(
          current,
          [a, b],
          c,
          e !== 0,
          f !== 0,
          end,
        )) {
          curveTo(c1, c2, to);
        }
      }
    }
    lastCubic = null;
    lastQuad = null;
  }
  // A closed part whose last point lies on its first: one point, with both handles.
  for (const each of parts) {
    const first = each.anchors[0] as Anchor;
    const last = each.anchors.at(-1) as Anchor;
    if (each.closed && each.anchors.length > 1 && near(first.at, last.at)) {
      each.anchors.pop();
      each.anchors[0] = { ...first, ...(last.in ? { in: last.in } : {}) };
    }
  }
  return parts;
}

/** Numbers of a seed, the same each run. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** One of a list, by a number of a seed. */
const pick = <T>(next: () => number, from: readonly T[]): T =>
  from[Math.floor(next() * from.length)] as T;

/** A number written in one of many ways, some odd: signs, points, exponents, many digits. */
function written(next: () => number): string {
  const value = (next() - 0.5) * 10 ** Math.floor(next() * 7 - 2);
  // Mostly as numbers are written, now and then oddly.
  switch (next() < 0.96 ? pick(next, [0, 1, 2, 15]) : Math.floor(next() * 15)) {
    case 0:
      return String(Math.round(value));
    case 1:
      return value.toFixed(Math.floor(next() * 4));
    case 2:
      return String(value);
    case 3:
      return value.toExponential(Math.floor(next() * 5));
    case 4:
      return value.toExponential(2).replace("e", "E");
    case 5:
      return `${pick(next, ["", "+", "-"])}.${Math.floor(next() * 1000)}`;
    case 6:
      return `${Math.floor(next() * 100)}.`;
    case 7:
      return pick(next, [
        "0",
        "1",
        "-0",
        "+0",
        "00",
        "01",
        "10",
        "11",
        "0.5",
        "1.5",
        "1e2",
        "0e1",
        "1.e3",
        "1E2",
        "-.0",
        "0.0",
      ]);
    case 8:
      return `${pick(next, ["", "-"])}${"9".repeat(1 + Math.floor(next() * 22))}`;
    case 9:
      return `${pick(next, ["", "-"])}0.${"0".repeat(Math.floor(next() * 30))}${Math.floor(next() * 1e6)}`;
    case 10:
      return `${Math.floor(next() * 10)}e${pick(next, ["", "+", "-"])}${Math.floor(next() * 400)}`;
    case 11:
      return `${Math.floor(next() * 10)}e${pick(next, ["", "+", "-", "x"])}`;
    case 12:
      return `1.${"5".repeat(Math.floor(next() * 20))}e-${Math.floor(next() * 40)}`;
    case 13:
      return `${Math.floor(next() * 10)}e1${"0".repeat(5 + Math.floor(next() * 3))}`;
    default:
      return (Math.round(value * 1000) / 1000).toString();
  }
}

/** What stands between the numbers: spaces, commas, nothing, or what isn't path data. */
function between(next: () => number): string {
  return next() < 0.97
    ? pick(next, [" ", ",", ", ", "\n", "\t", "  "])
    : pick(next, [
        " - ",
        "+",
        ".",
        "..",
        "_",
        "#",
        "\u00e9",
        "\u0663",
        "e",
        "E",
        "x",
      ]);
}

/** Path data of random commands of a seed, the most of them whole, some broken. */
function randomData(seed: number): string {
  const next = random(seed);
  const parts: string[] = [];
  const count = 1 + Math.floor(next() * 8);
  for (let at = 0; at < count; at += 1) {
    // Mostly a move first, now and then a letter of no command.
    const letter =
      at === 0 && next() < 0.8
        ? pick(next, ["M", "m"])
        : next() < 0.02
          ? pick(next, ["B", "e", "x"])
          : pick(next, [..."MLHVCSQTAZmlhvcsqtaz", "A", "a", "a"]);
    const numbers = argumentsOf(letter.charCodeAt(0));
    const repeats = numbers > 0 ? 1 + Math.floor(next() * 2.5) : 1;
    // Now and then a number more or less than the command takes.
    const take = Math.max(
      0,
      numbers * repeats + (next() < 0.03 ? pick(next, [-1, 1]) : 0),
    );
    const values: string[] = [];
    const flags: boolean[] = [];
    for (let each = 0; each < take; each += 1) {
      const flag =
        (letter === "a" || letter === "A") && each % 7 >= 3 && each % 7 <= 4;
      flags.push(flag);
      values.push(
        flag && next() < 0.7 ? pick(next, ["0", "1"]) : written(next),
      );
    }
    // A flag written together with what follows it, as Lucide writes it; else most
    // numbers apart, and now and then two glued, which reads as one.
    const glued = values
      .map((value, each) =>
        each === 0
          ? value
          : `${(flags[each - 1] && /^[01]$/.test(values[each - 1] as string) && next() < 0.6) || next() < 0.03 ? "" : between(next)}${value}`,
      )
      .join("");
    parts.push(`${letter}${next() < 0.5 ? " " : ""}${glued}`);
  }
  return parts.join(next() < 0.5 ? " " : "");
}

describe("the reader of path data", () => {
  it("gives the outline that the pattern gave, for random path data", () => {
    let read = 0;
    for (let seed = 1; seed <= 6000; seed += 1) {
      const d = randomData(seed);
      const outline = outlineOf(d);
      assert.deepStrictEqual(outline, oldOutlineOf(d), d);
      read += outline ? 1 : 0;
    }
    // Both whole data and broken data came.
    assert.ok(read > 900 && read < 5700, `${read}`);
  });

  it("begins a part of its own with what is drawn after one closed, where that one began", () => {
    const shape = (d: string) =>
      parsePath(d)?.map((part) => [
        part.closed,
        part.anchors.map(({ at }) => at.join(" ")).join(", "),
      ]);
    assert.deepEqual(shape("M10 10h10v10h-10z l5 5 v2"), [
      [true, "10 10, 20 10, 20 20, 10 20"],
      [false, "10 10, 15 15, 15 17"],
    ]);
    assert.deepEqual(shape("M0 0L4 0L4 4ZZ C1 1 2 2 3 3 Z m1 1 h2"), [
      [true, "0 0, 4 0, 4 4"],
      [true, "0 0, 3 3"],
      [false, "1 1, 3 1"],
    ]);
  });

  it("gives the parts that the pattern gave, for random path data", () => {
    let read = 0;
    for (let seed = 1; seed <= 6000; seed += 1) {
      const d = randomData(seed);
      const parts = parsePath(d);
      assert.deepStrictEqual(parts, oldParsePath(d), d);
      read += parts ? 1 : 0;
    }
    assert.ok(read > 900 && read < 5700, `${read}`);
  });

  it("reads what the patterns read, case by case", () => {
    const cases = [
      "",
      "M",
      "M 1",
      "1 2",
      "M1e5 2L3 4",
      "M1 2 1e5 3",
      "M1 2E5",
      "M1 2e",
      "M1 2e+",
      "M-.5-.5l.5.5z",
      "M0 0L1.2.3",
      "M0 0 Z 1 2",
      "M0 0 X 1 2",
      "M0 0 L 1 L 2",
      "M+-1 2",
      "M1 2 3 4 5 6",
      "M0 0a2 2 0 00-2-2",
      "M0 0a2 2 0 1110 10",
      "M0 0a2 2 0 0.5 1 1",
      "M0 0a2 2 0 1e5 1 1",
      "M0 0a2 2 0 1. 1 1 1",
      "M0 0a2 2 0 0E5 1 1 1",
      "M0 0a2 2 0 +1 1 1 1",
      "M0 0a2 2 0 11011 1 1",
      "M0 0A1 1 0 0 1 2 2 1 1 0 0 1 4 4",
      "M0 0 L 1e400 0",
      "M0 0 L -1e-400 0",
      `M0 0 L 0.${"0".repeat(100_004)}1e100005 1`,
      `M0 0 L 1e${"9".repeat(30)} 1`,
      "M0 0 L 123456789012345678 1.23456789012345678",
      "M0 0 L -0 -0.0e0",
    ];
    for (const d of cases) {
      assert.deepStrictEqual(outlineOf(d), oldOutlineOf(d), d);
      assert.deepStrictEqual(parsePath(d), oldParsePath(d), d);
    }
  });

  it("fails on data that isn't text, as the patterns did", () => {
    for (const d of [5, null, undefined, {}]) {
      assert.throws(() => oldOutlineOf(d as never), TypeError);
      assert.throws(() => outlineOf(d as never), TypeError);
      assert.throws(() => oldParsePath(d as never), TypeError);
      assert.throws(() => parsePath(d as never), TypeError);
    }
  });

  it("tells numbers, numbers with an exponent and letters apart", () => {
    const tokens = pathTokens("M1e2-3.5 x", {
      anyCase: false,
      arcFlags: false,
    });
    assert.deepStrictEqual(
      [...tokens.kinds.subarray(0, tokens.count)],
      [77, EXPONENT, NUMBER, 120],
    );
    assert.deepStrictEqual(
      [...tokens.values.subarray(0, tokens.count)],
      [0, 100, -3.5, 0],
    );
    assert.equal(argumentsOf(97), 7);
    assert.equal(argumentsOf(65), 7);
    assert.equal(argumentsOf(98), -1);
  });
});
