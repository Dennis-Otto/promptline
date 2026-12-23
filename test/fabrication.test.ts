import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Point } from "../src/shared/document/bed.ts";
import {
  crosses,
  crossings,
  doubleLines,
  finerThan,
  type Line,
  meetings,
  narrowSpots,
  SAME,
  sharedLength,
  webSpots,
} from "../src/shared/document/fabrication.ts";
import { cpuClock } from "./cpu-time.ts";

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

  it("finds the same in a drawing hundreds of metres wide, whose cells are too many for small keys", () => {
    // 400 m apart either way, the cells between are more than a map keys as small
    // integers from the first: the same places, keyed as large numbers.
    const far = 400_000;
    const pairs = (x: number, y: number, tag: string): Line[] => [
      square(`${tag}a`, x, y, 10),
      square(`${tag}b`, x + 10, y, 10),
      square(`${tag}c`, x + 5, y + 25, 10),
      square(`${tag}d`, x + 10, y + 30, 10),
      box(`${tag}web`, x + 40, y, 30, 0.05),
    ];
    const near = [
      ...pairs(0, 0, "n"),
      ...pairs(0, 0, "o").map((line) => ({
        ...line,
        points: line.points.map(([x, y]): Point => [x + 1000, y + 1000]),
      })),
    ];
    const wide = [...pairs(0, 0, "n"), ...pairs(far, far, "o")];
    for (const lines of [near, wide]) {
      assert.deepEqual(doubleLines(lines), [
        ["na", "nb"],
        ["oa", "ob"],
      ]);
      assert.deepEqual(crossings(lines), [
        ["nc", "nd"],
        ["oc", "od"],
      ]);
      assert.deepEqual(finerThan(lines, 0.1), ["nweb", "oweb"]);
    }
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

  it("finds an outline finer as a whole, too short to be far along itself", () => {
    // A speck, a slit and a small ring beside each other, at a kerf of 0.2 mm.
    const ring = (id: string, x: number, across: number): Line => ({
      id,
      closed: true,
      points: Array.from({ length: 24 }, (_, at): Point => {
        const angle = (at / 24) * 2 * Math.PI;
        return [
          x + (across / 2) * Math.cos(angle),
          (across / 2) * Math.sin(angle),
        ];
      }),
    });
    const lines = [
      box("speck", 0, 0, 0.1, 0.1),
      box("slit", 5, 0, 0.1, 0.6),
      ring("dot", 10, 0.15),
      // As wide as the kerf and wider, a dot without a size, and a part with a speck.
      box("hole", 15, 0, 0.2, 0.2),
      ring("wide", 20, 0.3),
      box("point", 25, 0, 0, 0),
      box("part", 30, 0, 10, 10),
      box("part", 35, 5, 0.1, 0.1),
    ];
    assert.deepEqual(finerThan(lines, 0.2), ["speck", "slit", "dot", "part"]);
    const [speck] = narrowSpots(lines, 0.2);
    assert.deepEqual(speck, { id: "speck", other: "speck", at: [0.05, 0.05] });
    // An open line is no outline that is cut out.
    assert.deepEqual(
      finerThan([{ ...box("open", 0, 0, 0.1, 0.1), closed: false }], 0.2),
      [],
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

describe("lines aslant across a large design", () => {
  /** Lines turned by an angle about 0, 0, then moved. */
  const turned = (lines: readonly Line[], degrees: number): Line[] => {
    const angle = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return lines.map((line) => ({
      ...line,
      points: line.points.map(
        ([x, y]): Point => [300 + cos * x - sin * y, 20 + sin * x + cos * y],
      ),
    }));
  };
  // Slats of 700 mm: two that share a side, two with a gap finer than the kerf, one
  // with a slot near its edge, one that a short bar crosses, and one far from all others
  // with a slot of another object.
  const slats: Line[] = [
    box("a", 0, 0, 700, 4),
    box("b", 0, 4, 700, 4),
    box("c", 0, 30, 700, 4),
    box("d", 0, 34.06, 700, 4),
    box("e", 0, 60, 700, 20),
    box("e", 100, 60.8, 500, 5),
    box("f", 0, 100, 700, 4),
    box("g", 340, 95, 3, 14),
    box("h", 0, 200, 700, 20),
    box("i", 100, 200.6, 500, 5),
  ];
  const found = (lines: readonly Line[]) => ({
    double: doubleLines(lines),
    narrow: narrowSpots(lines, 0.1).map(({ id, other }) => [id, other]),
    webs: webSpots(lines, 1.5).map(({ ids, width }) => [
      ...ids,
      Math.round(width * 1000) / 1000,
    ]),
    crossing: crossings(lines),
    near: meetings(
      lines.map((line) => ({ ...line, part: line.id, crossable: false })),
      1,
    ).approaches.map(({ ids, distance }) => [
      ...ids,
      Math.round(distance * 1000) / 1000,
    ]),
  });

  it("are found as those along the axes are", () => {
    const straight = found(slats);
    assert.deepEqual(straight.double, [["a", "b"]]);
    assert.deepEqual(straight.narrow, [
      ["c", "d"],
      ["d", "c"],
    ]);
    assert.deepEqual(straight.webs, [
      ["e", "e", 0.8],
      ["h", "i", 0.6],
    ]);
    assert.deepEqual(straight.crossing, [["f", "g"]]);
    assert.deepEqual(straight.near, [
      ["a", "b", 0],
      ["c", "d", 0.06],
      ["f", "g", 0],
      ["h", "i", 0.6],
    ]);
    for (const degrees of [28.6, 45, 118]) {
      const aslant = found(turned(slats, degrees));
      const sorted = { ...aslant, near: aslant.near.sort() };
      assert.deepEqual(sorted, straight, `turned by ${degrees}°`);
    }
  });

  it("take no more cells than they pass, so that a plan of a house is searched too", () => {
    // Its box covers 100 million cells of a mm, more than a map holds.
    const plan: Line[] = ["one", "two"].map((id, at) => ({
      id,
      points: [
        [0, 1000 * at],
        [12_000, 5000 + 1000 * at],
        [100, 9000 + 1000 * at],
      ],
      closed: true,
    }));
    assert.deepEqual(narrowSpots(plan, 0.1), []);
    assert.deepEqual(webSpots(plan, 1.5), []);
    assert.deepEqual(crossings(plan), [["one", "two"]]);
    assert.deepEqual(doubleLines(plan), []);
    // Two that cross, whose boxes meet first in a corner that neither passes.
    const falling: Line[] = [
      {
        id: "a",
        points: [
          [0, 100],
          [100, 0],
          [101, 0],
        ],
        closed: true,
      },
      {
        id: "b",
        points: [
          [0, 90],
          [100, 8],
          [101, 8],
        ],
        closed: true,
      },
    ];
    assert.deepEqual(crossings(falling), [["a", "b"]]);
  });
});

describe("fine paths, whose lines are less than a thousandth of a mm long", () => {
  /** A ring of 1.4 mm of so many points, its middle at x, y. */
  const ring = (id: string, x: number, y: number, count = 8000): Line => ({
    id,
    closed: true,
    points: Array.from({ length: count }, (_, at): Point => {
      const angle = (at / count) * 2 * Math.PI;
      return [x + 0.7 * Math.cos(angle), y + 0.7 * Math.sin(angle)];
    }),
  });
  const met = (lines: readonly Line[]) =>
    meetings(
      lines.map((line) => ({ ...line, part: line.id, crossable: true })),
      1,
    );

  it("are searched by the runs of their lines, not each line against all in its cell", () => {
    // Beside each other 0.6 mm apart, two that cross, and one on another.
    const lines = [
      ...Array.from({ length: 7 }, (_, at) => ring(`r${at}`, 2 * at, 0)),
      ring("r7", 14, 0, 1000),
      ring("over", 0.5, 0),
      ring("twice", 14, 0, 1000),
    ];
    const spent = cpuClock();
    const { crossings: crossed, approaches } = met(lines);
    assert.deepEqual(
      crossed.map(({ ids }) => ids),
      [["over", "r0"]],
    );
    assert.deepEqual(
      approaches
        .map(({ ids, distance }) => [...ids, Math.round(distance * 100) / 100])
        .sort(),
      [
        ["over", "r1", 0.1],
        ["r0", "r1", 0.6],
        ["r1", "r2", 0.6],
        ["r2", "r3", 0.6],
        ["r3", "r4", 0.6],
        ["r4", "r5", 0.6],
        ["r5", "r6", 0.6],
        ["r6", "r7", 0.6],
        ["r6", "twice", 0.6],
        ["r7", "twice", 0],
      ],
    );
    assert.deepEqual(doubleLines(lines), [["r7", "twice"]]);
    assert.deepEqual(finerThan(lines, 0.3), ["r0", "r1", "over"]);
    // It took a quarter of a minute while every two lines in a cell of 5 mm were held together.
    assert.ok(spent() < 10_000);
  });

  it("name the first of several places as near, as coarse ones do", () => {
    // Two combs whose teeth end 0.5 mm apart at each of ten places.
    const comb = (id: string, y: number, way: number, parts: number): Line => ({
      id,
      closed: true,
      points: [
        ...Array.from({ length: 10 }, (_, at): Point[] => [
          [at * 4, y],
          [at * 4 + 1, y],
          // The end of a tooth in as many lines as the parts say.
          ...Array.from(
            { length: parts + 1 },
            (_, part): Point => [at * 4 + 1 + part / parts, y + 2 * way],
          ),
          [at * 4 + 2, y],
        ]).flat(),
        [40, y],
        [40, y - 4 * way],
        [0, y - 4 * way],
      ],
    });
    for (const parts of [1, 200]) {
      const [nearest, ...others] = met([
        comb("a", 0, 1, parts),
        comb("b", 4.5, -1, parts),
      ]).approaches;
      assert.deepEqual(others, []);
      assert.equal(nearest?.distance, 0.5);
      assert.ok((nearest?.at[0] ?? 9) <= 2, `${nearest?.at}`);
      assert.equal(nearest?.at[1], 2.25);
    }
  });
});
