import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guideParts } from "../src/shared/assembly-guide.ts";
import type { Matrix } from "../src/shared/document/model.ts";
import { areCopies } from "../src/shared/solid/copies.ts";
import { letterSets } from "../src/shared/solid/part-letters.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";
import { design, layer, path } from "./solid-geometry-fixtures.ts";

const rect = (width: number, height: number, x = 0, y = 0) =>
  `M${x} ${y}h${width}v${height}h${-width}z`;

const round = (radius: number, x: number, y: number) =>
  `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0z`;

/** A gear of so many short lines, a little heavier on one side, so that it fits itself in one way only. */
const gear = (count: number) =>
  `M${Array.from({ length: count }, (_, at) => {
    const angle = (2 * Math.PI * at) / count;
    const out = 30 + 2 * Math.sin(20 * angle) + 3 * Math.cos(angle);
    return `${(40 + out * Math.cos(angle)).toFixed(3)} ${(40 + out * Math.sin(angle)).toFixed(3)}`;
  }).join("L")}Z`;

/** Where the second of two parts lies on the plates: turned by an angle, and turned over or not. */
const laid = (angle: number, over: boolean): Matrix => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [over ? -cos : cos, over ? -sin : sin, -sin, cos, 600, 400];
};

/** A drawing of two walls of the same name but their number, by their path data. */
function walls(one: string, other: string, transform: Matrix) {
  return design([
    [
      layer("cut", "cut"),
      [
        path("one", one, { name: "Wall 1" }),
        path("other", other, { name: "Wall 2", transform }),
      ],
    ],
  ]);
}

/** Pairs of parts as large as each other whose slots, notches or holes sit apart. */
const APART: readonly (readonly [string, string])[] = [
  [rect(200, 100) + rect(3, 20, 60, 40), rect(200, 100) + rect(3, 20, 75, 40)],
  [rect(200, 100) + rect(3, 20, 40, 40), rect(200, 100) + rect(3, 20, 50, 40)],
  [rect(300, 100) + rect(3, 40, 20, 30), rect(300, 100) + rect(3, 40, 25, 30)],
  ["M0 0H50V30H53V0H200V60H0Z", "M0 0H60V30H63V0H200V60H0Z"],
  [rect(200, 100) + round(2, 20, 20), rect(200, 100) + round(2, 30, 20)],
];

describe("the copies of a part", () => {
  it("are those that lie on each other, however turned or turned over", () => {
    for (const d of [...APART.flat(), gear(700), round(30, 30, 30)]) {
      for (const [angle, over] of [
        [0, false],
        [Math.PI / 2, false],
        [1.234, false],
        [Math.PI, true],
        [-2.5, true],
      ] as const) {
        const [one, other] = solidParts(walls(d, d, laid(angle, over))) as [
          SolidPart,
          SolidPart,
        ];
        assert.equal(areCopies(one, other, 0.003), true, `${angle} ${over}`);
        assert.equal(areCopies(other, one, 0.003), true);
        assert.equal(areCopies(one, one, 0.003), true);
      }
    }
  });

  it("are none whose slots, notches or holes sit apart, each with a letter of its own", () => {
    for (const [one, other] of APART) {
      for (const over of [false, true]) {
        const document = walls(one, other, laid(0.7, over));
        const [first, second] = solidParts(document) as [SolidPart, SolidPart];
        assert.equal(areCopies(first, second, 0.003), false, other);
        const placed = {
          ...document,
          assembly: {
            parts: {
              one: { at: [0, 0, 100], facing: "front", turn: 0 },
              other: { at: [0, 50, 100], facing: "front", turn: 0 },
            },
          } as const,
        };
        assert.deepEqual(
          letterSets(placed).map((set) => [set.letter, set.parts.length]),
          [
            ["A", 1],
            ["B", 1],
          ],
        );
      }
    }
  });

  it("are none of another size, with more holes or larger ones", () => {
    const plain = rect(100, 60) + round(5, 50, 30);
    for (const other of [
      rect(101, 60) + round(5, 50, 30),
      rect(100, 60),
      rect(100, 60) + round(5.4, 50, 30),
      // As much material and as large holes, but longer lines, or spread farther.
      `M0 0H100V60H51V55H49V60H0Z${round(5, 50, 28)}`,
      rect(120, 50) + round(5, 60, 25),
      rect(150, 40) + round(5, 75, 20),
    ]) {
      const [one, two] = solidParts(walls(plain, other, laid(0, false))) as [
        SolidPart,
        SolidPart,
      ];
      assert.equal(areCopies(one, two, 0.003), false, other);
    }
  });

  it("show once in a guide with how many there are, and walls with their slots apart both", () => {
    const [near, far] = APART[0] as readonly [string, string];
    const drawn = (other: string) => {
      const document = walls(near, other, laid(0, false));
      return guideParts(document, [
        { name: "Walls", ids: ["one", "other"] },
      ])[0];
    };
    assert.equal(drawn(near)?.count, 2);
    assert.equal(drawn(near)?.width, 200);
    assert.equal(drawn(far)?.count, 1);
    assert.ok((drawn(far)?.width ?? 0) > 400);
    // Two drawn by hand a mm apart are copies all the same.
    assert.equal(drawn(rect(200.8, 100) + rect(3, 20, 60.6, 40))?.count, 2);
  });
});
