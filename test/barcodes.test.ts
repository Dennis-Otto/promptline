import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CODE128_PATTERNS,
  code128Modules,
  code128Values,
  ean13Modules,
  eanCheckDigit,
  eanDigits,
  eanGuard,
  MAX_CODE128_TEXT,
} from "../src/shared/document/barcodes.ts";
import { runsOf } from "./code-raster.ts";

/**
 * What a scanner reads off the modules of a Code 128: the values of its symbols by
 * their widths, the check proven, and the text of the sets B and C between them.
 */
function readCode128(modules: readonly boolean[]): string {
  const runs = runsOf(modules);
  // The stop has a seventh width, a bar of two at the very end.
  assert.equal(runs.length % 6, 1);
  assert.equal(runs.slice(-7).join(""), CODE128_PATTERNS[106]);
  const values: number[] = [];
  for (let at = 0; at + 7 < runs.length; at += 6) {
    const value = CODE128_PATTERNS.indexOf(runs.slice(at, at + 6).join(""));
    assert.ok(value >= 0 && value < 106);
    values.push(value);
  }
  const symbols = values.slice(0, -1);
  const check = values.at(-1) as number;
  const sum = symbols.reduce(
    (total, value, at) => total + value * Math.max(at, 1),
    0,
  );
  assert.equal(sum % 103, check);
  let set = symbols[0] === 105 ? "C" : "B";
  let text = "";
  for (const value of symbols.slice(1)) {
    if (value === 99 || value === 100) {
      set = value === 99 ? "C" : "B";
    } else {
      text +=
        set === "C"
          ? String(value).padStart(2, "0")
          : String.fromCharCode(value + 32);
    }
  }
  return text;
}

describe("Code 128", () => {
  it("has 107 symbols of three bars and three spaces, eleven modules each, all different", () => {
    assert.equal(CODE128_PATTERNS.length, 107);
    const symbols = CODE128_PATTERNS.slice(0, 106);
    for (const widths of symbols) {
      assert.equal(widths.length, 6);
      const sum = [...widths].reduce(
        (total, width) => total + Number(width),
        0,
      );
      assert.equal(sum, 11, widths);
      // The bars of a symbol take an even number of modules, which a scanner checks.
      assert.equal(
        (Number(widths[0]) + Number(widths[2]) + Number(widths[4])) % 2,
        0,
      );
    }
    assert.equal(new Set(symbols).size, 106);
    assert.equal(CODE128_PATTERNS[0], "212222");
    assert.equal(CODE128_PATTERNS[104], "211214");
    assert.equal(CODE128_PATTERNS[105], "211232");
    assert.equal(CODE128_PATTERNS[106], "2331112");
  });

  it("checks the sum of its symbols, each weighted by its place", () => {
    assert.deepEqual(
      code128Values("Wikipedia"),
      [104, 55, 73, 75, 73, 80, 69, 68, 73, 65, 88],
    );
  });

  it("takes runs of digits two at a time in the set C, where that makes it shorter", () => {
    assert.deepEqual(
      code128Values("AB12345678"),
      [104, 33, 34, 99, 12, 34, 56, 78, 57],
    );
    assert.deepEqual(code128Values("123456")?.slice(0, 4), [105, 12, 34, 56]);
    // Two digits alone in the middle stay in the set B: a switch there and back costs more.
    assert.deepEqual(code128Values("A12B")?.slice(0, 5), [104, 33, 17, 18, 34]);
    // Digits first start in C, and letters after them switch to B.
    assert.deepEqual(
      code128Values("1234AB")?.slice(0, 6),
      [105, 12, 34, 100, 33, 34],
    );
    // An odd run of digits takes its first digit in B and the others in pairs in C.
    assert.deepEqual(
      code128Values("12345")?.slice(0, 5),
      [104, 17, 99, 23, 45],
    );
  });

  it("reads back as its text, from start to stop", () => {
    for (const text of [
      "Probe 42",
      "AB12345678",
      "123456",
      "12345",
      "1234AB",
      "Muster-0815/A",
      " ~",
      "x".repeat(MAX_CODE128_TEXT),
    ]) {
      const modules = code128Modules(text);
      assert.ok(modules);
      assert.equal(modules[0], true);
      assert.equal(modules.at(-1), true);
      assert.equal(readCode128(modules), text);
    }
  });

  it("refuses an empty text, one too long, and characters beyond plain ASCII", () => {
    for (const text of ["", "x".repeat(MAX_CODE128_TEXT + 1), "Grüße", "\t"]) {
      assert.equal(code128Values(text), null, text);
      assert.equal(code128Modules(text), null, text);
    }
  });
});

/** The digits of an EAN-13 read off its modules, its first digit from the parity of the left half. */
function readEan(modules: readonly boolean[]): string {
  const bits = modules.map((dark) => (dark ? "1" : "0")).join("");
  assert.equal(bits.length, 95);
  assert.equal(bits.slice(0, 3), "101");
  assert.equal(bits.slice(45, 50), "01010");
  assert.equal(bits.slice(92), "101");
  const odd = [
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
  const flip = (pattern: string) =>
    [...pattern].map((bit) => (bit === "1" ? "0" : "1")).join("");
  let parity = "";
  let digits = "";
  for (let at = 0; at < 12; at += 1) {
    const start = at < 6 ? 3 + 7 * at : 50 + 7 * (at - 6);
    const pattern = bits.slice(start, start + 7);
    if (at >= 6) {
      digits += odd.indexOf(flip(pattern));
      continue;
    }
    const plain = odd.indexOf(pattern);
    parity += plain === -1 ? "G" : "L";
    digits +=
      plain === -1 ? odd.indexOf(flip([...pattern].reverse().join(""))) : plain;
  }
  const first = [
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
  ].indexOf(parity);
  return `${first}${digits}`;
}

describe("EAN-13", () => {
  it("gets its check digit from the first twelve", () => {
    assert.equal(eanCheckDigit("400638133393"), 1);
    assert.equal(eanCheckDigit("590123412345"), 7);
    assert.equal(eanCheckDigit("000000000000"), 0);
  });

  it("takes twelve digits or thirteen with the right check, spaces and dashes between them", () => {
    assert.deepEqual(eanDigits("400638133393"), { digits: "4006381333931" });
    assert.deepEqual(eanDigits("4 006381-333931"), { digits: "4006381333931" });
    assert.deepEqual(eanDigits("4006381333932"), { why: "check", check: 1 });
    assert.deepEqual(eanDigits("40063813339"), { why: "digits" });
    assert.deepEqual(eanDigits("40063813339x"), { why: "digits" });
    assert.deepEqual(eanDigits("40063813339311"), { why: "digits" });
  });

  it("reads back as its digits, the first one by the parity of the left half", () => {
    for (const digits of [
      "4006381333931",
      "5901234123457",
      "0000000000000",
      "9780201379624",
    ]) {
      assert.equal(readEan(ean13Modules(digits)), digits);
    }
  });

  it("has its guards at the start, the middle and the end", () => {
    const guards = Array.from({ length: 95 }, (_, at) => at).filter(eanGuard);
    assert.deepEqual(guards, [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  });
});
