import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Point } from "../src/shared/document/bed.ts";
import {
  crosses,
  crossings,
  doubleLines,
  finerThan,
  type Line,
  SAME,
  sharedLength,
} from "../src/shared/document/fabrication.ts";

const square = (id: string, x: number, y: number, size: number): Line => ({
  id,
  points: [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
  ],
  closed: true,
});
const box = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
): Line => ({
  id,
  points: [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ],
  closed: true,
});

describe("how lines of a design meet", () => {
  it("measures how long two segments run along each other", () => {
    const along: [Point, Point] = [
      [0, 0],
      [10, 0],
    ];
    assert.equal(
      sharedLength(along, [
        [4, 0],
        [12, 0],
      ]),
      6,
    );
    assert.equal(
      sharedLength(along, [
        [8, SAME / 2],
        [2, 0],
      ]),
      6,
      "either way round, within the precision",
    );
    assert.equal(
      sharedLength(along, [
        [11, 0],
        [12, 0],
      ]),
      0,
      "in line, but apart",
    );
    assert.equal(
      sharedLength(along, [
        [0, 1],
        [10, 1],
      ]),
      0,
      "side by side",
    );
    assert.equal(
      sharedLength(along, [
        [5, 0],
        [5, 3],
      ]),
      0,
      "across",
    );
  });

  it("tells segments that cross from those that only touch", () => {
    assert.equal(
      crosses(
        [
          [0, 0],
          [10, 10],
        ],
        [
          [0, 10],
          [10, 0],
        ],
      ),
      true,
    );
    assert.equal(
      crosses(
        [
          [0, 0],
          [10, 0],
        ],
        [
          [5, 0],
          [5, 5],
        ],
      ),
      false,
      "one ends on the other",
    );
    assert.equal(
      crosses(
        [
          [0, 0],
          [10, 0],
        ],
        [
          [0, 1],
          [10, 1],
        ],
      ),
      false,
    );
  });

  it("finds objects that share a line, but not corners that touch or lines of one object", () => {
    assert.deepEqual(
      doubleLines([square("b", 10, 0, 10), square("a", 0, 0, 10)]),
      [["a", "b"]],
    );
    assert.deepEqual(
      doubleLines([square("a", 0, 0, 10), square("b", 10, 10, 10)]),
      [],
    );
    assert.deepEqual(
      doubleLines([
        square("a", 0, 0, 10),
        {
          id: "a",
          points: [
            [0, 0],
            [10, 0],
          ],
          closed: false,
        },
      ]),
      [],
    );
    assert.deepEqual(
      doubleLines([
        square("a", 0, 0, 10),
        {
          id: "b",
          points: [
            [10, 2],
            [10, 2.3],
          ],
          closed: false,
        },
      ]),
      [],
      "shorter than SHARED",
    );
    assert.deepEqual(
      doubleLines([
        {
          id: "a",
          points: [
            [0, 0],
            [0, 0],
            [6, 0],
          ],
          closed: false,
        },
        {
          id: "b",
          points: [
            [1, 0],
            [30, 0],
          ],
          closed: false,
        },
      ]),
      [["a", "b"]],
      "a longer line along a shorter, and a point twice",
    );
  });

  it("finds the closed outlines of different objects that cross", () => {
    assert.deepEqual(
      crossings([
        square("b", 5, 5, 10),
        square("a", 0, 0, 10),
        square("c", 40, 40, 5),
      ]),
      [["a", "b"]],
    );
    assert.deepEqual(
      crossings([
        square("a", 0, 0, 10),
        {
          id: "b",
          points: [
            [-5, 5],
            [15, 5],
          ],
          closed: false,
        },
        {
          id: "a",
          points: [
            [5, -5],
            [5, 15],
          ],
          closed: true,
        },
      ]),
      [],
      "open lines, and an object's own parts, don't count",
    );
  });
});

describe("details finer than the kerf", () => {
  it("finds a web thinner than the width, and a gap between two parts", () => {
    assert.deepEqual(finerThan([box("web", 0, 0, 30, 0.05)], 0.1), ["web"]);
    assert.deepEqual(finerThan([box("wide", 0, 0, 30, 2)], 0.1), []);
    assert.deepEqual(
      finerThan(
        [
          box("a", 0, 0, 20, 10),
          box("b", 20.05, 0, 20, 10),
          box("c", 50, 0, 5, 5),
        ],
        0.1,
      ),
      ["a", "b"],
    );
  });

  it("leaves lines that touch, meet or run along each other, and wide corners", () => {
    assert.deepEqual(
      finerThan([box("a", 0, 0, 20, 10), box("b", 20, 0, 20, 10)], 0.5),
      [],
      "a shared side",
    );
    assert.deepEqual(
      finerThan(
        [
          box("a", 0, 0, 20, 10),
          // A tee: b's side ends on a's top.
          box("b", 5, 10, 10, 10),
        ],
        0.5,
      ),
      [],
    );
    assert.deepEqual(
      finerThan(
        [
          {
            id: "star",
            points: [
              [0, 0],
              [10, 0],
              [10, 10],
              [5, 12],
              [0, 10],
            ],
            closed: true,
          },
        ],
        0.5,
      ),
      [],
    );
    assert.deepEqual(
      finerThan(
        [
          {
            id: "open",
            points: [
              [0, 0],
              [30, 0],
              [30, 0.05],
              [0, 0.05],
            ],
            closed: false,
          },
        ],
        0.1,
      ),
      [],
      "only what is cut out",
    );
  });

  it("finds a spike sharper than the kerf takes", () => {
    assert.deepEqual(
      finerThan(
        [
          {
            id: "spike",
            points: [
              [0, 0],
              [20, 0],
              [20, 10],
              [10.04, 10],
              [10.02, 40],
              [10, 10],
              [0, 10],
            ],
            closed: true,
          },
        ],
        0.1,
      ),
      ["spike"],
    );
  });
});
