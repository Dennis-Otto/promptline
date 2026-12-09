/**
 * Barcodes as their bars: Code 128, for any text of plain letters, digits and signs,
 * and EAN-13, the number of an article in a shop. Each is a row of modules, dark for
 * a bar and light for a space, from its first bar to its last, without the quiet zones
 * beside it. Plain functions, for the window and the chat alike.
 */

/**
 * The widths of the bars and spaces of each symbol of Code 128, by its value, in
 * modules: bar, space, bar, space, bar, space; 103 to 105 start the code in the sets
 * A, B and C, and 106, with a seventh width, stops it.
 */
export const CODE128_PATTERNS: readonly string[] = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 " +
  "221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
  "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 " +
  "212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
  "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 " +
  "231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
  "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 " +
  "112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 " +
  "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
  "114131 311141 411131 211412 211214 211232 2331112"
).split(" ");

/** The values that switch to the set C and to the set B, start the sets B and C, and stop. */
const TO_C = 99;
const TO_B = 100;
const START_B = 104;
const START_C = 105;
const STOP = 106;

/** The longest text that a Code 128 takes here, so that a typo makes no code of a metre. */
export const MAX_CODE128_TEXT = 80;

/** Whether a character is one of plain ASCII that the set B of Code 128 has: a space to a tilde. */
function inSetB(character: string): boolean {
  const code = character.charCodeAt(0);
  return code >= 32 && code <= 126;
}

const isDigit = (character: string | undefined) =>
  character !== undefined && character >= "0" && character <= "9";

/**
 * The values of the symbols of a text in Code 128, from the start to the check, the
 * stop left out: the set C for runs of digits, two in each symbol, and the set B for
 * the rest, switched wherever that makes the code shortest. Null for an empty text,
 * one too long, or one with a character outside plain ASCII, such as an umlaut.
 */
export function code128Values(text: string): number[] | null {
  const characters = [...text];
  const count = characters.length;
  if (
    count === 0 ||
    count > MAX_CODE128_TEXT ||
    !characters.every((character) => inSetB(character))
  ) {
    return null;
  }
  // The fewest symbols for the rest of the text from each place, in B and in C.
  const inB = new Array<number>(count + 1).fill(0);
  const inC = new Array<number>(count + 1).fill(0);
  for (let at = count - 1; at >= 0; at -= 1) {
    const stayB = 1 + (inB[at + 1] as number);
    const pair = isDigit(characters[at]) && isDigit(characters[at + 1]);
    const stayC = pair ? 1 + (inC[at + 2] as number) : Infinity;
    inB[at] = Math.min(stayB, 1 + stayC);
    inC[at] = Math.min(stayC, 1 + stayB);
  }
  let set: "B" | "C" = (inC[0] as number) < (inB[0] as number) ? "C" : "B";
  const values = [set === "C" ? START_C : START_B];
  for (let at = 0; at < count; ) {
    const pair = isDigit(characters[at]) && isDigit(characters[at + 1]);
    const stayC = pair ? 1 + (inC[at + 2] as number) : Infinity;
    const stayB = 1 + (inB[at + 1] as number);
    const wanted =
      set === "C"
        ? stayC <= 1 + stayB
          ? "C"
          : "B"
        : stayB <= 1 + stayC
          ? "B"
          : "C";
    if (wanted !== set) {
      values.push(wanted === "C" ? TO_C : TO_B);
      set = wanted;
    }
    if (set === "C") {
      values.push(Number(`${characters[at]}${characters[at + 1]}`));
      at += 2;
    } else {
      values.push((characters[at] as string).charCodeAt(0) - 32);
      at += 1;
    }
  }
  const check =
    values.reduce((sum, value, at) => sum + value * Math.max(at, 1), 0) % 103;
  return [...values, check];
}

/** The modules of widths of bars and spaces, a bar first. */
function modulesOf(widths: string): boolean[] {
  return [...widths].flatMap((width, at) =>
    new Array<boolean>(Number(width)).fill(at % 2 === 0),
  );
}

/** The modules of a text in Code 128, from the first bar to the last; null where it takes none. */
export function code128Modules(text: string): boolean[] | null {
  const values = code128Values(text);
  return values
    ? [...values, STOP].flatMap((value) =>
        modulesOf(CODE128_PATTERNS[value] as string),
      )
    : null;
}

/** The patterns of the digits of EAN-13 on the left, with odd parity, as bars of seven modules. */
const EAN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];

/** The digits on the right are those on the left the other way: bars for spaces. */
const EAN_R = EAN_L.map((bits) =>
  [...bits].map((bit) => (bit === "1" ? "0" : "1")).join(""),
);

/** The digits on the left with even parity are those on the right, backwards. */
const EAN_G = EAN_R.map((bits) => [...bits].reverse().join(""));

/** Which digits on the left take the even parity, by the first digit, which no bars show. */
const EAN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

/** The check digit of the first twelve digits of an EAN-13. */
export function eanCheckDigit(digits: string): number {
  const sum = [...digits.slice(0, 12)].reduce(
    (total, digit, at) => total + Number(digit) * (at % 2 === 0 ? 1 : 3),
    0,
  );
  return (10 - (sum % 10)) % 10;
}

/**
 * The thirteen digits of an EAN-13 from twelve, which get their check digit, or from
 * thirteen, whose last must be it; spaces and dashes between them go. Why not where
 * it isn't one: "digits" for anything but 12 or 13 digits, "check" for a wrong check
 * digit, with the right one.
 */
export function eanDigits(
  text: string,
):
  | { readonly digits: string }
  | { readonly why: "digits" }
  | { readonly why: "check"; readonly check: number } {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d{12,13}$/.test(digits)) {
    return { why: "digits" };
  }
  const check = eanCheckDigit(digits);
  if (digits.length === 13 && Number(digits[12]) !== check) {
    return { why: "check", check };
  }
  return { digits: `${digits.slice(0, 12)}${check}` };
}

/** The modules of the thirteen digits of an EAN-13, its 95 from the first guard to the last. */
export function ean13Modules(digits: string): boolean[] {
  const parity = EAN_PARITY[Number(digits[0])] as string;
  const left = [...digits.slice(1, 7)].map((digit, at) =>
    parity[at] === "L"
      ? (EAN_L[Number(digit)] as string)
      : (EAN_G[Number(digit)] as string),
  );
  const right = [...digits.slice(7)].map(
    (digit) => EAN_R[Number(digit)] as string,
  );
  return [...`101${left.join("")}01010${right.join("")}101`].map(
    (bit) => bit === "1",
  );
}

/** The modules of the guards of an EAN-13, which reach below the others where its digits stand beneath. */
export function eanGuard(module: number): boolean {
  return module < 3 || (module >= 45 && module < 50) || module >= 92;
}
