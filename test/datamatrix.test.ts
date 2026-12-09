import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  correctionOf,
  dataMatrixCodewords,
  dataMatrixModules,
  MAX_DATAMATRIX_CODEWORDS,
  placement,
  symbolCodewords,
} from "../src/shared/document/datamatrix.ts";

/** The codewords of the text AIMAIM in a symbol of 14 modules, padded and corrected, as the tests of ZXing have them. */
const AIMAIM = [
  66, 74, 78, 66, 74, 78, 129, 56, 35, 102, 192, 96, 226, 100, 156, 1, 107, 221,
];

/** Those codewords laid into the 12 by 12 modules of its data, as ZXing lays them. */
const AIMAIM_PLACED = [
  "011100001111",
  "001010101000",
  "010001010100",
  "001010100010",
  "000111000100",
  "011000010100",
  "000100001101",
  "011000010000",
  "001100001101",
  "100010010111",
  "011101011010",
  "001011001010",
];

const bits = (rows: readonly (readonly boolean[])[]) =>
  rows.map((row) => row.map((dark) => (dark ? "1" : "0")).join(""));

describe("DataMatrix", () => {
  it("encodes a text in ASCII, two digits to a codeword, an umlaut shifted", () => {
    assert.deepEqual(dataMatrixCodewords("AIMAIM"), [66, 74, 78, 66, 74, 78]);
    assert.deepEqual(dataMatrixCodewords("1234a5"), [142, 164, 98, 54]);
    assert.deepEqual(dataMatrixCodewords("Ä"), [235, 69]);
    assert.equal(dataMatrixCodewords("5 €"), null);
  });

  it("corrects its data with Reed–Solomon, as the tests of ZXing have it", () => {
    assert.deepEqual(correctionOf(AIMAIM.slice(0, 8), 10), AIMAIM.slice(8));
    assert.deepEqual(correctionOf([142, 164, 186], 5), [114, 25, 5, 88, 102]);
  });

  it("lays its codewords into the square as ZXing does", () => {
    assert.deepEqual(bits(placement(AIMAIM, 12)), AIMAIM_PLACED);
  });

  it("fills every module of each size, but the corner that no codeword reaches", () => {
    for (const side of [
      8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 44, 48, 56, 64, 72, 80,
      88, 96, 108, 120,
    ]) {
      const full = placement(
        new Array<number>(Math.floor((side * side) / 8)).fill(255),
        side,
      );
      const empty = full.flat().filter((dark) => !dark).length;
      assert.ok(empty === 0 || empty === 2, `${side}: ${empty}`);
    }
  });

  it("interleaves the corrections of its blocks", () => {
    const data = Array.from({ length: 10 }, (_, at) => at + 1);
    const all = symbolCodewords(data, 8, 2);
    assert.deepEqual(all.slice(0, 10), data);
    const even = correctionOf([1, 3, 5, 7, 9], 4);
    const odd = correctionOf([2, 4, 6, 8, 10], 4);
    assert.deepEqual(
      all.slice(10),
      even.flatMap((codeword, at) => [codeword, odd[at]]),
    );
  });

  it("sits in its finder: solid on the left and the bottom, dotted on the top and the right", () => {
    const modules = dataMatrixModules("AIMAIM");
    assert.ok(modules);
    assert.equal(modules.length, 14);
    const rows = bits(modules);
    assert.equal(rows[0], "10101010101010");
    assert.equal(rows[13], "11111111111111");
    assert.deepEqual(rows.map((row) => row[13]).join(""), "01010101010101");
    assert.deepEqual(
      rows.slice(1, 13).map((row) => row.slice(1, 13)),
      AIMAIM_PLACED,
    );
  });

  it("takes the smallest square that holds it, of several regions where it is large", () => {
    assert.equal(dataMatrixModules("1")?.length, 10);
    assert.equal(dataMatrixModules("x".repeat(44))?.length, 26);
    const large = dataMatrixModules("x".repeat(50)) as boolean[][];
    assert.equal(large.length, 32);
    // Two regions of 14 across and down, each in its own finder.
    for (const x of [0, 16]) {
      assert.ok(large.every((row) => row[x]));
    }
    for (const y of [15, 31]) {
      assert.ok(large[y]?.every(Boolean));
    }
    assert.equal(bits(large)[16]?.slice(0, 16), "1010101010101010");
    const most = dataMatrixModules("1".repeat(2 * MAX_DATAMATRIX_CODEWORDS));
    assert.equal(most?.length, 132);
  });

  it("refuses an empty text, one beyond Latin-1, and one too long for the largest square", () => {
    assert.equal(dataMatrixModules(""), null);
    assert.equal(dataMatrixModules("€"), null);
    assert.equal(
      dataMatrixModules("1".repeat(2 * MAX_DATAMATRIX_CODEWORDS + 2)),
      null,
    );
  });
});
