/**
 * Path data read as CanvasKit's own reader reads it (SkParsePath), but in JavaScript,
 * into the commands of CanvasKit: CanvasKit makes a path of commands six times faster
 * than of the text of its data, whose numbers its WebAssembly reads slowly. A traced
 * picture of 1.7 MB of path data took the canvas a quarter of a second to read; this
 * takes a twentieth. The path is the very one, as the same points come in the same
 * float numbers through the same calls (moveTo, lineTo, quadTo, conicTo, cubicTo, close),
 * so it draws the same pixels; the curves of an arc are worked out as CanvasKit works
 * them out (path-arcs.ts). Data that this doesn't read for sure, such as a flag of an
 * arc that is none, goes to CanvasKit's reader as before.
 */

import type { Kit, Path } from "./kit.ts";
import { type ArcCurves, arcTo } from "./path-arcs.ts";

/** The commands of CanvasKit's paths, as Path.MakeFromCmds takes them. */
export const MOVE = 0;
export const LINE = 1;
export const QUAD = 2;
export const CONIC = 3;
export const CUBIC = 4;
export const CLOSE = 5;

/** The letters of the commands, upper case, by their codes. */
const A = 65;
const M = 77;
const L = 76;
const H = 72;
const V = 86;
const C = 67;
const S = 83;
const Q = 81;
const T = 84;
const Z = 90;

/** The powers of ten that a double holds exactly, which a number of few digits is scaled by exactly once. */
const TENS = Array.from({ length: 23 }, (_, power) => 10 ** power);

/** The most digits of a number whose value the reader works out itself; more go to Number(). */
const DIGITS = 15;

const fround = Math.fround;

/** Whether a code is a space as SkParsePath has it: any control character or a space. */
const isSpace = (code: number) => code >= 1 && code <= 32;
/** Whether a code separates numbers: a space or a comma. */
const isSeparator = (code: number) => isSpace(code) || code === 44;
const isDigit = (code: number) => code >= 48 && code <= 57;

/** Reads path data from its start, a number or a command at a time. */
class Reader {
  at = 0;
  readonly data: string;
  constructor(data: string) {
    this.data = data;
  }

  /** The code at the reading point; NaN past the end. */
  code(): number {
    return this.data.charCodeAt(this.at);
  }

  skipSpaces(): void {
    while (isSpace(this.code())) {
      this.at += 1;
    }
  }

  skipSeparators(): void {
    while (isSeparator(this.code())) {
      this.at += 1;
    }
  }

  /**
   * The next number as a float, as SkParse::FindScalar reads it (strtod, then a float):
   * after spaces, a sign, digits with a point, and an exponent where one follows in
   * full. NaN where no number comes. The value is that of the decimal, rounded once to
   * a double, as strtod rounds it: by a power of ten that a double holds exactly where
   * the digits are few, else by Number().
   */
  number(): number {
    this.skipSpaces();
    const start = this.at;
    let code = this.code();
    let negative = false;
    if (code === 43 || code === 45) {
      negative = code === 45;
      this.at += 1;
      code = this.code();
    }
    let digits = 0;
    let significant = 0;
    let mantissa = 0;
    let decimals = 0;
    while (isDigit(code)) {
      digits += 1;
      if (significant > 0 || code !== 48) {
        significant += 1;
        mantissa = mantissa * 10 + (code - 48);
      }
      this.at += 1;
      code = this.code();
    }
    if (code === 46) {
      this.at += 1;
      code = this.code();
      while (isDigit(code)) {
        digits += 1;
        decimals += 1;
        if (significant > 0 || code !== 48) {
          significant += 1;
          mantissa = mantissa * 10 + (code - 48);
        }
        this.at += 1;
        code = this.code();
      }
    }
    if (digits === 0) {
      return Number.NaN;
    }
    let exponent = 0;
    if (code === 101 || code === 69) {
      // An exponent counts only with its digits, as strtod reads it.
      let at = this.at + 1;
      let next = this.data.charCodeAt(at);
      const sign = next === 45 ? -1 : 1;
      if (next === 43 || next === 45) {
        at += 1;
        next = this.data.charCodeAt(at);
      }
      if (isDigit(next)) {
        let value = 0;
        while (isDigit(next)) {
          value = Math.min(value * 10 + (next - 48), 100_000);
          at += 1;
          next = this.data.charCodeAt(at);
        }
        exponent = sign * value;
        this.at = at;
      }
    }
    const power = exponent - decimals;
    let value: number;
    if (significant <= DIGITS && power >= -22 && power <= 22) {
      value =
        power >= 0
          ? mantissa * (TENS[power] as number)
          : mantissa / (TENS[-power] as number);
      value = negative ? -value : value;
    } else {
      value = Number(this.data.slice(start, this.at));
    }
    return fround(value);
  }

  /** A flag of an arc, one digit of 0 or 1 that may stand right before what follows, and the separators after it; null for none. */
  flag(): boolean | null {
    const code = this.code();
    if (code !== 48 && code !== 49) {
      return null;
    }
    this.at += 1;
    this.skipSeparators();
    return code === 49;
  }
}

/** The commands of CanvasKit as they come, in a buffer that grows. */
class Commands {
  buffer = new Float32Array(4096);
  size = 0;

  push(value: number): void {
    if (this.size === this.buffer.length) {
      const grown = new Float32Array(this.buffer.length * 2);
      grown.set(this.buffer);
      this.buffer = grown;
    }
    this.buffer[this.size] = value;
    this.size += 1;
  }

  done(): Float32Array {
    return this.buffer.subarray(0, this.size);
  }
}

/** The one buffer of the reader, which each path begins anew: the thousands of paths of a drawing would each make their own. */
const commands = new Commands();

/**
 * Path data as the commands of CanvasKit, step by step as SkParsePath::FromSVGString
 * takes it, with its floats; null where this can't say for sure what CanvasKit makes of
 * it: data that isn't a path, or an arc beyond the floats. The next path takes their
 * place, so what keeps them takes a copy.
 */
export function pathCommands(d: string): Float32Array | null {
  const read = new Reader(d);
  const out = commands;
  out.size = 0;
  // The point the path is at, the start of its part, and the last handle, which S and T mirror.
  let [x, y, firstX, firstY, handleX, handleY] = [0, 0, 0, 0, 0, 0];
  // Where the last move went: where a part begins, though data that starts without a move
  // has its first point elsewhere.
  let moved: readonly [number, number] = [0, 0];
  let op = 0;
  let previous = 0;
  let relative = false;
  const points = new Float64Array(6);
  /** Reads pairs of numbers into points, each relative to the point the path is at where asked. */
  const pairs = (count: number): boolean => {
    for (let at = 0; at < 2 * count; at += 1) {
      const value = read.number();
      if (Number.isNaN(value)) {
        return false;
      }
      points[at] = value;
      if (at + 1 < 2 * count) {
        read.skipSeparators();
      }
    }
    if (relative) {
      for (let at = 0; at < 2 * count; at += 2) {
        points[at] = fround((points[at] as number) + x);
        points[at + 1] = fround((points[at + 1] as number) + y);
      }
    }
    return true;
  };
  /** Reads one number, relative to a coordinate where asked. */
  const one = (from: number): number => {
    const value = read.number();
    read.skipSeparators();
    return relative ? fround(value + from) : value;
  };
  /** The curves of an arc into the commands. */
  const curves: ArcCurves = {
    line(toX, toY) {
      out.push(LINE);
      out.push(toX);
      out.push(toY);
    },
    quad(toHandleX, toHandleY, toX, toY) {
      out.push(QUAD);
      out.push(toHandleX);
      out.push(toHandleY);
      out.push(toX);
      out.push(toY);
    },
    conic(toHandleX, toHandleY, toX, toY, weight) {
      out.push(CONIC);
      out.push(toHandleX);
      out.push(toHandleY);
      out.push(toX);
      out.push(toY);
      out.push(weight);
    },
  };
  for (;;) {
    read.skipSpaces();
    if (read.at >= d.length) {
      break;
    }
    const code = read.code();
    if (isDigit(code) || code === 45 || code === 43 || code === 46) {
      // More numbers: the command before goes on, but none follows a close.
      if (op === 0 || op === Z) {
        return null;
      }
    } else if (isSeparator(code)) {
      read.skipSeparators();
    } else {
      op = code;
      relative = code >= 97 && code <= 122;
      if (relative) {
        op = code - 32;
      }
      read.at += 1;
      read.skipSeparators();
    }
    switch (op) {
      case M:
        if (!pairs(1)) {
          return null;
        }
        out.push(MOVE);
        out.push(points[0] as number);
        out.push(points[1] as number);
        [x, y] = [points[0] as number, points[1] as number];
        moved = [x, y];
        // More pairs after a move are lines; a part starts here.
        previous = 0;
        op = L;
        break;
      case L:
        if (!pairs(1)) {
          return null;
        }
        out.push(LINE);
        out.push(points[0] as number);
        out.push(points[1] as number);
        [x, y] = [points[0] as number, points[1] as number];
        break;
      case H: {
        const to = one(x);
        if (Number.isNaN(to)) {
          return null;
        }
        out.push(LINE);
        out.push(to);
        out.push(y);
        x = to;
        break;
      }
      case V: {
        const to = one(y);
        if (Number.isNaN(to)) {
          return null;
        }
        out.push(LINE);
        out.push(x);
        out.push(to);
        y = to;
        break;
      }
      case C:
        if (!pairs(3)) {
          return null;
        }
        out.push(CUBIC);
        for (let at = 0; at < 6; at += 1) {
          out.push(points[at] as number);
        }
        [handleX, handleY] = [points[2] as number, points[3] as number];
        [x, y] = [points[4] as number, points[5] as number];
        break;
      case S: {
        if (!pairs(2)) {
          return null;
        }
        // The first handle mirrors the last of a curve before, else it is the point.
        const mirrors = previous === C || previous === S;
        const startX = mirrors ? fround(x - fround(handleX - x)) : x;
        const startY = mirrors ? fround(y - fround(handleY - y)) : y;
        out.push(CUBIC);
        out.push(startX);
        out.push(startY);
        for (let at = 0; at < 4; at += 1) {
          out.push(points[at] as number);
        }
        [handleX, handleY] = [points[0] as number, points[1] as number];
        [x, y] = [points[2] as number, points[3] as number];
        break;
      }
      case Q:
        if (!pairs(2)) {
          return null;
        }
        out.push(QUAD);
        for (let at = 0; at < 4; at += 1) {
          out.push(points[at] as number);
        }
        [handleX, handleY] = [points[0] as number, points[1] as number];
        [x, y] = [points[2] as number, points[3] as number];
        break;
      case T: {
        if (!pairs(1)) {
          return null;
        }
        const mirrors = previous === Q || previous === T;
        const controlX = mirrors ? fround(x - fround(handleX - x)) : x;
        const controlY = mirrors ? fround(y - fround(handleY - y)) : y;
        out.push(QUAD);
        out.push(controlX);
        out.push(controlY);
        out.push(points[0] as number);
        out.push(points[1] as number);
        [handleX, handleY] = [controlX, controlY];
        [x, y] = [points[0] as number, points[1] as number];
        break;
      }
      case A: {
        const radiusX = read.number();
        read.skipSeparators();
        const radiusY = read.number();
        read.skipSeparators();
        const degrees = read.number();
        read.skipSeparators();
        const large = read.flag();
        const clockwise = read.flag();
        if (
          Number.isNaN(radiusX + radiusY + degrees) ||
          large === null ||
          clockwise === null ||
          !pairs(1)
        ) {
          return null;
        }
        const end = [points[0] as number, points[1] as number] as const;
        if (
          !arcTo(
            // After a close, an arc goes on from where the part began.
            previous === Z ? moved : [x, y],
            [radiusX, radiusY],
            degrees,
            large,
            clockwise,
            end,
            curves,
          )
        ) {
          return null;
        }
        [x, y] = end;
        break;
      }
      case Z:
        out.push(CLOSE);
        [x, y] = [firstX, firstY];
        break;
      default:
        // What isn't a command.
        return null;
    }
    if (previous === 0) {
      [firstX, firstY] = [x, y];
    }
    previous = op;
  }
  return out.done();
}

/**
 * CanvasKit whose path data is read by pathCommands where it can, and by its own
 * reader where not; the path is the same either way. Made once for each CanvasKit.
 */
export function readingFast<
  K extends { Path: Pick<Kit["Path"], "MakeFromSVGString" | "MakeFromCmds"> },
>(kit: K): K {
  const paths = kit.Path;
  const slow = paths.MakeFromSVGString.bind(paths);
  paths.MakeFromSVGString = (d: string): Path | null => {
    const read = pathCommands(d);
    return read ? paths.MakeFromCmds(read) : slow(d);
  };
  return kit;
}
