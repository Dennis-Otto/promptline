/**
 * The reader of path data of the canvas against CanvasKit's own, loaded into Node: for
 * path data of every command, written in every way that SVG allows, both make the very
 * same path, float for float, and draw the very same pixels; where the reader can't
 * say, CanvasKit reads the data as before, also data that isn't a path.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { CanvasKit, Path } from "../src/renderer/canvas/kit.ts";
import {
  CLOSE,
  CUBIC,
  LINE,
  MOVE,
  pathCommands,
  QUAD,
  readingFast,
} from "../src/renderer/canvas/path-commands.ts";

/** What CanvasKit's paths have beyond what the window uses. */
interface Full {
  toCmds(): Float32Array;
  getFillType(): { value: number };
}

const require = createRequire(import.meta.url);
const init = require("canvaskit-wasm") as (options: {
  locateFile(file: string): string;
}) => Promise<CanvasKit>;
const kit = await init({
  locateFile: (file: string) => require.resolve(`canvaskit-wasm/bin/${file}`),
});
// CanvasKit's own reader, before the fast one takes its place.
const ownReader = kit.Path.MakeFromSVGString.bind(kit.Path);
const fast = readingFast(kit);

/** The floats of commands, bit for bit, so that -0 and 0 differ. */
const bits = (commands: Float32Array) =>
  Array.from(new Uint32Array(Float32Array.from(commands).buffer));

/** What CanvasKit's own reader makes of path data: its commands, or null. */
function own(d: string): number[] | null {
  const path = ownReader(d) as (Path & Full) | null;
  if (!path) {
    return null;
  }
  const commands = bits(path.toCmds());
  path.delete();
  return commands;
}

/**
 * Asserts that the fast kit makes the very path of CanvasKit's own reader, and that the
 * reader reads the data itself where asked; tells whether it did.
 */
function same(d: string, read: boolean | null = true): boolean {
  const path = fast.Path.MakeFromSVGString(d) as (Path & Full) | null;
  const expected = own(d);
  assert.deepEqual(
    path && bits(path.toCmds()),
    expected,
    `the path of ${JSON.stringify(d.slice(0, 120))}`,
  );
  if (path) {
    assert.equal(path.getFillType().value, 0);
  }
  path?.delete();
  const itself = pathCommands(d) !== null;
  if (read !== null) {
    assert.equal(itself, read, `read ${JSON.stringify(d)}`);
  }
  return itself;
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

/** A number written in one of the ways of SVG, some of many digits, some with an exponent. */
function written(next: () => number): string {
  const value = (next() - 0.5) * 10 ** Math.floor(next() * 6);
  switch (Math.floor(next() * 9)) {
    case 0:
      return String(Math.round(value));
    case 1:
      return value.toFixed(1);
    case 2:
      return value.toFixed(3);
    case 3:
      // As many digits as a double has, more than the reader works out itself.
      return String(value);
    case 4:
      return value.toExponential(Math.floor(next() * 8));
    case 5:
      // Without the 0 before the point, and a point without decimals.
      return next() < 0.5
        ? value.toFixed(2).replace(/^(-?)0\./, "$1.")
        : `${Math.round(value)}.`;
    case 6:
      return `+${Math.abs(value).toFixed(2)}`;
    case 7:
      // Tiny and huge numbers, beyond the powers of ten that a double holds exactly.
      return `${(next() * 9).toFixed(4)}e${next() < 0.5 ? "-" : ""}${Math.floor(next() * 50)}`;
    default:
      return `${"0".repeat(Math.floor(next() * 4))}${Math.abs(value).toFixed(4)}`;
  }
}

/** Between numbers: spaces, commas, or nothing where a sign or a point parts them. */
function between(next: () => number, after: string): string {
  const way = Math.floor(next() * 6);
  if (way === 0 && /^[-+.]/.test(after)) {
    return "";
  }
  return [" ", ",", " , ", "\n", "\t ", ",,"][way] as string;
}

/** Path data of random commands of a seed, absolute and relative, in many spellings. */
function randomData(seed: number, commands: string): string {
  const next = random(seed);
  const count = 1 + Math.floor(next() * 40);
  const parts: string[] = [];
  const takes: Record<string, number> = {
    M: 2,
    L: 2,
    H: 1,
    V: 1,
    C: 6,
    S: 4,
    Q: 4,
    T: 2,
    A: 7,
    Z: 0,
  };
  for (let at = 0; at < count; at += 1) {
    const letter = commands[Math.floor(next() * commands.length)] as string;
    const command = next() < 0.5 ? letter.toLowerCase() : letter;
    // A command may be written once for several of its sets of numbers.
    const sets = letter === "Z" ? 1 : 1 + Math.floor(next() * 3);
    let text = command;
    for (let set = 0; set < sets; set += 1) {
      for (let number = 0; number < (takes[letter] as number); number += 1) {
        // An arc turns by up to a round, and its two flags are 0 or 1.
        const value =
          letter !== "A" || number < 2 || number > 4
            ? written(next)
            : number === 2
              ? (next() * 720 - 360).toFixed(1)
              : String(Math.round(next()));
        text +=
          set === 0 && number === 0
            ? next() < 0.5
              ? ""
              : " "
            : between(next, value);
        text += value;
      }
    }
    parts.push(text);
  }
  return parts.join(next() < 0.5 ? " " : "");
}

describe("the reader of path data of the canvas", () => {
  it("makes the path of CanvasKit's reader of every command, absolute and relative", () => {
    for (const d of [
      "M10 20 L30 40 Z",
      "m10 20 l5 5 h10 v-4 H3 V7 z",
      "M0 0 C10 0 20 10 20 20 S30 40 40 40 s10 10 20 0",
      "M0 0 Q10 0 10 10 T20 20 t10 10 q5 5 10 0",
      "M0 0 S10 10 20 20 T30 30",
      "M0 0 Q5 5 10 0 S20 20 30 0 C1 1 2 2 3 3 T4 4",
      "M1 1 L2 2 Z L5 5 m1 1 l2 2 z m3 3 z",
      "M1 2 3 4 5 6",
      "m1 2 3 4 5 6 z",
      "L5 5 L6 6",
      "M1,2L3,4",
      "M1-2-3.5.5.5.5",
      "M  1 , 2 ,, 3 4",
      "M1 2 L3 4 Z,",
      "M1 2 L3 4,5 6",
      "M1e2 2E-1 L3e+1 .5e1",
      "M0.000123 -0 L-0.0 +0",
      "M1.0000000596046448 0",
      "M1e40 1e-50 L1e-40 3.4028235677973366e38",
      "M123456789012345678 0.1234567890123456789",
      "",
      "   ",
      "M 1 2",
      "M1 2 M3 4 M5 6",
      "M1 2 Z Z Z",
    ]) {
      same(d);
    }
  });

  it("reads 2000 paths of random commands and spellings as CanvasKit does", () => {
    // Some of them aren't paths for CanvasKit either, such as numbers after a close.
    const read = (commands: string) => {
      let count = 0;
      for (let seed = 1; seed <= 2000; seed += 1) {
        count += same(randomData(seed, commands), null) ? 1 : 0;
      }
      return count;
    };
    const plain = read("MLHVCSQTZ");
    assert.ok(plain > 1000, `read ${plain} of 2000`);
    // With arcs among them, whose sizes go beyond the floats in some.
    const arcs = read("MLHVCSQTAZ");
    assert.ok(arcs > 800, `read ${arcs} of 2000 with arcs`);
  });

  it("makes the arcs of CanvasKit's reader, float for float", () => {
    for (const d of [
      "M0 0 A5 5 0 0 1 10 0",
      "M0 0 a5 5 0 1 0 10 0 L1 1",
      // The flags right before what follows them, and more arcs after one letter.
      "M10 10 a5,5 0 0110 0 5 5 0 10-3.5 2",
      "M10 10 A5 5 0 01 20 10A5 5 30 1,1 10 10 Z",
      // After a close, from where the part began, also in data that starts without a move.
      "M1 2 L9 9 Z A5 5 0 0 1 7 8",
      "L9 9 L3 1 Z A5 5 0 0 1 7 8 Z a5 5 0 0 1 3 3",
      // No radius, or nowhere to go: a line.
      "M1 2 A0 5 0 0 1 3 4 L5 6",
      "M1 2 A5 0 0 0 1 3 4 T9 9",
      "M1 2 A5 5 0 0 1 1 2 S1 2 3 4",
      // Radii that don't reach, and ones below 0.
      "M0 0 A1 2 20 0 1 30 40",
      "M0 0 A-30 -20 45 1 1 10 10",
      // Turned by quarters and more than a round, and so little that it is none.
      "M0 0 A30 20 90 0 1 10 10 A30 20 -720.5 1 0 40 10",
      "M0 0 A30 20 0.0001 0 1 10 10",
      // So little of a circle that it is a line, and as good as straight up.
      "M0 0 A100000000 100000000 0 0 1 1 0",
      "M2 46 A9 9 0 0 0 11 37 M8 21 A9 9 0 0 0 -1 12",
      "M0 0 A10 10 0 0 1 10 10 A10 10 0 0 1 0 20",
      // Numbers beyond the floats, and at their end.
      "M0 0 A1e18 1e18 0 0 1 1e18 1e18",
      "M0 0 A1e-9 1e-9 0 0 1 1e-9 0",
      // So flat that its conic is a quadratic curve; whole numbers that a float just
      // holds; and one that ends on -0.
      "M-0.02329 0.002339 A3865 1203 -165.4 0 0 0.00478 0.003986",
      "M-2214000 -0.0391 A92200 44250 -56.9 0 0 -14900000 -2240000",
      "M1965 0.00004412 A0.1013 -0.000002538 180 1 1 0.0000000207 36130000",
    ]) {
      same(d);
    }
    // Rounded corners and half circles in hundredths of a mm, as parts have them, whole
    // numbers, and arcs of every kind.
    const next = random(3);
    const tidy = (most: number) => Number((next() * most).toFixed(2));
    const flag = () => (next() < 0.5 ? 0 : 1);
    for (let at = 0; at < 3000; at += 1) {
      const [x, y, r] = [tidy(200), tidy(200), tidy(9) + 0.01];
      const [a, b] = [next() < 0.5 ? r : -r, next() < 0.5 ? r : -r];
      const whole = Math.ceil(r);
      same(`M${x} ${y} a${r} ${r} 0 0 ${flag()} ${a} ${b}`);
      same(`M${x} ${y} a${r} ${r} 0 ${flag()} ${flag()} ${2 * a} 0`);
      same(
        `M${Math.round(x)} ${Math.round(y)} a${whole} ${whole} 0 ${flag()} ${flag()} ${whole} ${-whole}`,
      );
      same(
        `M${x} ${y} A${tidy(60)} ${tidy(60)} ${tidy(720) - 360} ${flag()} ${flag()} ${tidy(200)} ${tidy(200)}`,
      );
    }
  });

  it("leaves what isn't a path to CanvasKit's reader", () => {
    for (const d of [
      // Arcs whose sizes go beyond the floats on the way.
      "M2.577e-15 4e-10 A0.158e11 -1.64e14 263 0 1 -3.227e-12 -1.094e-10",
      "M295600 -259100000 A5.41e-10 -3.398e20 210.3 0 1 0.0302 -3868000000",
      // An arc turned round and round.
      "M0 0 A5 3 3601 0 1 10 0",
      "M0 0 A5 5 0 2 1 10 0",
      "M0 0 A5 5 0 1",
      "M0 0 A5 5 0 1 1 10",
      "M0 0 A5",
      "M0 0 ~1 2 3 4",
      "M0 0 X1 1",
      "5 5",
      "M1 2 Z 3 4",
      ", L1 2",
      "M1",
      "M1 2 L3",
      "M1 2 L3 4,",
      "M1 2 H",
      "M1 2 V",
      "M1 2 C1 2 3",
      "M1 2 S1 2",
      "M1 2 Q1",
      "M1 2 T1",
      "M1 2 L.",
      "M1 2 L-",
      "M1 2 L1e",
      "M1 2 L1e+",
      "M0x10 2",
      "M-inf 2",
      "M1 2 Lnan 3",
      "M1 2 L3 4 é",
      "M1 2\u0000L3 4",
    ]) {
      same(d, false);
    }
  });

  it("gives the commands of CanvasKit by their numbers", () => {
    assert.deepEqual(
      Array.from(
        pathCommands("M1 2 L3 4 Q5 6 7 8 C1 2 3 4 5 6 Z") as Float32Array,
      ),
      [
        MOVE,
        1,
        2,
        LINE,
        3,
        4,
        QUAD,
        5,
        6,
        7,
        8,
        CUBIC,
        1,
        2,
        3,
        4,
        5,
        6,
        CLOSE,
      ],
    );
    // A buffer that grows past its first size keeps every command.
    const long = `M0 0${" L1 1".repeat(1000)}`;
    assert.equal(pathCommands(long)?.length, 3 + 3000);
  });

  it("reads a traced picture's path data itself, never by CanvasKit's slower reader", () => {
    // Outlines as a trace of a photo writes them: lines and curves of a tenth of a mm,
    // 1.2 MB of path data in all. Read ten times faster than CanvasKit reads them; the
    // guard of the benchmark measures that, in the app, as a test with its coverage
    // runs the reader slower than the app does.
    const next = random(11);
    const outlines = Array.from({ length: 6 }, () => {
      let d = "";
      for (let part = 0; part < 1200; part += 1) {
        const at = () =>
          `${(next() * 300).toFixed(1)} ${(next() * 200).toFixed(1)}`;
        d += `M${at()}`;
        for (let step = 0; step < 14; step += 1) {
          d +=
            next() < 0.95
              ? ` L${at()}`
              : ` C${(next() * 300).toFixed(3)} ${(next() * 200).toFixed(3)} ${at()} ${at()}`;
        }
        d += " Z ";
      }
      return d;
    });
    assert.ok(outlines.join("").length > 1_000_000);
    const slow: string[] = [];
    const counted = readingFast({
      Path: {
        MakeFromSVGString: (d: string) => {
          slow.push(d);
          return ownReader(d);
        },
        MakeFromCmds: (commands: Float32Array) =>
          kit.Path.MakeFromCmds(commands),
      },
    });
    for (const d of outlines) {
      const path = counted.Path.MakeFromSVGString(d);
      const own = ownReader(d);
      assert.ok(path && own);
      assert.deepEqual(
        bits((path as unknown as Full).toCmds()),
        bits((own as unknown as Full).toCmds()),
      );
      path.delete();
      own.delete();
    }
    assert.deepEqual(slow, []);
    // Data that the reader can't say goes to CanvasKit's.
    assert.equal(
      counted.Path.MakeFromSVGString("M0 0 A1 1 0 2 1 2 2")?.delete(),
      undefined,
    );
    assert.equal(slow.length, 1);
  });

  it("draws the very pixels of CanvasKit's reader", () => {
    const pixels = (
      read: (d: string) => Path | null,
      data: readonly string[],
    ) => {
      const surface = kit.MakeSurface(160, 120);
      assert.ok(surface);
      const canvas = surface.getCanvas();
      const paint = new kit.Paint();
      paint.setAntiAlias(true);
      paint.setColor(kit.Color4f(0.1, 0.2, 0.3, 0.6));
      for (const d of data) {
        const path = read(d);
        if (path) {
          canvas.drawPath(path, paint);
          path.delete();
        }
      }
      paint.delete();
      const image = surface.makeImageSnapshot();
      const bytes = (
        image as unknown as {
          readPixels(x: number, y: number, info: object): Uint8Array;
        }
      ).readPixels(0, 0, {
        width: 160,
        height: 120,
        colorType: kit.ColorType.RGBA_8888,
        alphaType: kit.AlphaType.Unpremul,
        colorSpace: kit.ColorSpace.SRGB,
      });
      image.delete();
      surface.delete();
      return bytes;
    };
    const next = random(7);
    const data = Array.from({ length: 60 }, () => {
      let d = `M${(next() * 160).toFixed(2)} ${(next() * 120).toFixed(2)}`;
      for (let at = 0; at < 6; at += 1) {
        const p = () =>
          `${(next() * 160).toFixed(3)} ${(next() * 120).toFixed(3)}`;
        d += next() < 0.5 ? ` L${p()}` : ` C${p()} ${p()} ${p()}`;
      }
      return `${d} Z`;
    });
    const drawn = pixels(fast.Path.MakeFromSVGString, data);
    assert.ok(drawn.some((value) => value !== 0));
    assert.deepEqual(drawn, pixels(ownReader, data));
  });
});
