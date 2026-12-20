/**
 * The letters and numbers of path data, read code by code: the tokens that the pattern
 * /[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/g found, the very same ones with
 * the same values, without a string for each. A traced picture holds megabytes of path
 * data, and its box and its points took the pattern a tenth of a second and more.
 */

/** The kind of a token that is a number written plainly. */
export const NUMBER = 0;
/** The kind of a token that is a number written with an exponent, as 1e5. */
export const EXPONENT = 1;

/** The tokens of path data, in their order. */
export interface PathTokens {
  /** How many there are. */
  readonly count: number;
  /** Of each: NUMBER, EXPONENT, or else the code of its letter. */
  readonly kinds: Int32Array;
  /** Of each number: its value, NaN for one that isn't one; 0 for a letter. */
  readonly values: Float64Array;
}

/** How to read the tokens. */
export interface Reading {
  /** Whether an exponent is written with an E as well as an e, as the pattern with the flag i reads it. */
  readonly anyCase: boolean;
  /**
   * Whether the two flags of an arc stand apart from what follows them, as in a2 2 0
   * 00-2-2, which Lucide writes: a number in the place of a flag that begins with 0 or
   * 1 and goes on is that digit, and then the rest of it.
   */
  readonly arcFlags: boolean;
}

/** The powers of ten that a double holds exactly, which a number of few digits is scaled by exactly once. */
const TENS = Array.from({ length: 23 }, (_, power) => 10 ** power);

/** The most digits of a number whose value the reader works out itself; more go to Number(). */
const DIGITS = 15;

/** An exponent as large as this or larger goes to Number(), which reads it in full. */
const BIG = 100_000;

/** How many numbers each command takes, by the code of its letter in lower case. */
const ARGUMENTS = new Map<number, number>(
  [..."mlhvcsqtaz"].map((letter, at) => [
    letter.charCodeAt(0),
    [2, 2, 1, 1, 6, 4, 4, 2, 7, 0][at] as number,
  ]),
);

/** How many numbers a command takes, by the code of its letter in either case; -1 for a letter of none. */
export function argumentsOf(code: number): number {
  return ARGUMENTS.get(code | 32) ?? -1;
}

const isDigit = (code: number) => code >= 48 && code <= 57;
const isLetter = (code: number) =>
  (code >= 65 && code <= 90) || (code >= 97 && code <= 122);

/** The tokens as they come, in buffers that grow and stay for the next path data. */
class Tokens {
  kinds = new Int32Array(1024);
  values = new Float64Array(1024);
  count = 0;

  push(kind: number, value: number): void {
    if (this.count === this.kinds.length) {
      const kinds = new Int32Array(this.count * 2);
      kinds.set(this.kinds);
      this.kinds = kinds;
      const values = new Float64Array(this.count * 2);
      values.set(this.values);
      this.values = values;
    }
    this.kinds[this.count] = kind;
    this.values[this.count] = value;
    this.count += 1;
  }
}

/**
 * The buffers that the tokens are read into, for one path data after another: the box
 * of each of 10,000 paths of a traced picture took two buffers of its own each.
 */
const buffers = new Tokens();

/**
 * The tokens of path data, valid until the next are read: those who read them, read
 * them at once. A letter is a token alone; a number is a sign, digits with
 * a point or a point with digits, and an exponent where one follows with its digits;
 * whatever else stands between them is passed over, as the pattern passes over it.
 * The value of a number is that of Number() of its text: by a power of ten that a
 * double holds exactly where its digits are few, which rounds once as Number() does,
 * else by Number() itself.
 */
export function pathTokens(d: string, reading: Reading): PathTokens {
  // Data that isn't text fails, as the pattern failed on it, for those who catch it.
  if (typeof d !== "string") {
    throw new TypeError("Path data is text.");
  }
  const tokens = buffers;
  tokens.count = 0;
  const length = d.length;
  // For the flags of an arc: whether the last letter was an arc, and the numbers since.
  let arc = false;
  let since = 0;
  let at = 0;
  while (at < length) {
    const code = d.charCodeAt(at);
    if (isLetter(code)) {
      tokens.push(code, 0);
      arc = code === 97 || code === 65;
      since = 0;
      at += 1;
      continue;
    }
    // Where a number begins: after its sign, a digit, or a point with a digit after it.
    const signed = code === 43 || code === 45;
    const body = signed ? at + 1 : at;
    const first = d.charCodeAt(body);
    if (!isDigit(first) && !(first === 46 && isDigit(d.charCodeAt(body + 1)))) {
      at += 1;
      continue;
    }
    let next = body;
    let code2 = first;
    let significant = 0;
    let mantissa = 0;
    let decimals = 0;
    while (isDigit(code2)) {
      if (significant > 0 || code2 !== 48) {
        significant += 1;
        mantissa = mantissa * 10 + (code2 - 48);
      }
      next += 1;
      code2 = d.charCodeAt(next);
    }
    if (code2 === 46) {
      next += 1;
      code2 = d.charCodeAt(next);
      while (isDigit(code2)) {
        decimals += 1;
        if (significant > 0 || code2 !== 48) {
          significant += 1;
          mantissa = mantissa * 10 + (code2 - 48);
        }
        next += 1;
        code2 = d.charCodeAt(next);
      }
    }
    // An exponent counts only with its digits.
    let exponent = 0;
    let written = false;
    if (code2 === 101 || (code2 === 69 && reading.anyCase)) {
      let after = next + 1;
      let digit = d.charCodeAt(after);
      const sign = digit === 45 ? -1 : 1;
      if (digit === 43 || digit === 45) {
        after += 1;
        digit = d.charCodeAt(after);
      }
      if (isDigit(digit)) {
        let value = 0;
        while (isDigit(digit)) {
          value = Math.min(value * 10 + (digit - 48), BIG);
          after += 1;
          digit = d.charCodeAt(after);
        }
        exponent = sign * value;
        written = true;
        next = after;
      }
    }
    if (
      reading.arcFlags &&
      arc &&
      (since % 7 === 3 || since % 7 === 4) &&
      (first === 48 || first === 49) &&
      !signed &&
      next - at > 1
    ) {
      // A flag, and the rest of the number as its text goes on: rarely, so by Number().
      let from = at;
      while (
        (since % 7 === 3 || since % 7 === 4) &&
        next - from > 1 &&
        (d.charCodeAt(from) === 48 || d.charCodeAt(from) === 49)
      ) {
        tokens.push(NUMBER, d.charCodeAt(from) - 48);
        from += 1;
        since += 1;
      }
      tokens.push(NUMBER, Number(d.slice(from, next)));
    } else {
      const power = exponent - decimals;
      let value: number;
      if (
        significant <= DIGITS &&
        power >= -22 &&
        power <= 22 &&
        Math.abs(exponent) < BIG
      ) {
        value =
          power >= 0
            ? mantissa * (TENS[power] as number)
            : mantissa / (TENS[-power] as number);
        value = code === 45 ? -value : value;
      } else {
        value = Number(d.slice(at, next));
      }
      tokens.push(written ? EXPONENT : NUMBER, value);
    }
    since += 1;
    at = next;
  }
  return { count: tokens.count, kinds: tokens.kinds, values: tokens.values };
}
