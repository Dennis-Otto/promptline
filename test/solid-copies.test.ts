import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guideParts } from "../src/shared/assembly-guide.ts";
import {
  type Mechanism,
  mechanismAssembly,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { multiply } from "../src/shared/document/transform.ts";
import { areCopies } from "../src/shared/solid/copies.ts";
import { letterSets } from "../src/shared/solid/part-letters.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";
import {
  design,
  JPEG,
  layer,
  moved,
  PNG,
  path,
  picture,
  text,
} from "./solid-geometry-fixtures.ts";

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
        const document = walls(d, d, laid(angle, over));
        const [one, other] = solidParts(document) as [SolidPart, SolidPart];
        const alike = (a: SolidPart, b: SolidPart) =>
          areCopies(document, a, b, 0.003);
        assert.equal(alike(one, other), true, `${angle} ${over}`);
        assert.equal(alike(other, one), true);
        assert.equal(alike(one, one), true);
      }
    }
  });

  it("are none whose slots, notches or holes sit apart, each with a letter of its own", () => {
    for (const [one, other] of APART) {
      for (const over of [false, true]) {
        const document = walls(one, other, laid(0.7, over));
        const [first, second] = solidParts(document) as [SolidPart, SolidPart];
        assert.equal(areCopies(document, first, second, 0.003), false, other);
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
      const document = walls(plain, other, laid(0, false));
      const [one, two] = solidParts(document) as [SolidPart, SolidPart];
      assert.equal(areCopies(document, one, two, 0.003), false, other);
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

/** A number lock of a code, placed as assemble_parts puts it together. */
function lock(code: string, diameter = 30): Document {
  const kit: Mechanism = { kind: "number-lock", thickness: 3, code, diameter };
  const document = createDocument();
  const layer = (document.layers[0] as { id: string }).id;
  const edit = mechanismEdit(document, kit, { x: 0, y: 0, layer });
  const drawn = applyAll(document, edit.operations).document;
  const boxes = new Map(solidParts(drawn).map(({ id, box }) => [id, box]));
  const { parts, joints } = mechanismAssembly(
    kit,
    edit.parts,
    edit.parts.map((id) => boxes.get(id) as { width: number; height: number }),
    3,
  );
  return { ...drawn, assembly: { parts, joints } };
}

/** The letters of a placed design: each with its name and how many parts it has. */
const lettered = (document: Document, name = /./) =>
  letterSets(document)
    .filter((set) => name.test(set.name))
    .map((set) => [set.letter, set.name, set.parts.length]);

describe("the discs of a number lock", () => {
  it("have a letter for each digit, which their names say, and share it for the same", () => {
    assert.deepEqual(lettered(lock("2711")), [
      ["A", "Lock 1 disc 1 for digit 2", 1],
      ["B", "Lock 1 disc 2 for digit 7", 1],
      ["C", "Lock 1 disc for digit 1", 2],
      ["D", "Lock 1 washer", 5],
      ["E", "Lock 1 side", 2],
      ["F", "Lock 1 axle", 1],
      ["G", "Lock 1 bar", 1],
    ]);
  });

  it("are told apart whatever two digits, on small discs and large ones, also by the guide", () => {
    for (const diameter of [30, 60, 300]) {
      for (const code of ["012345", "6789", "0519", "2738", "4606"]) {
        const document = lock(code, diameter);
        assert.equal(
          lettered(document, /disc/).length,
          new Set(code).size,
          `${code} on ${diameter} mm`,
        );
        const discs = solidParts(document).slice(0, code.length);
        discs.forEach((one, at) => {
          for (const other of discs.slice(at + 1)) {
            assert.equal(
              areCopies(document, one, other, 0.01),
              one.name.at(-1) === other.name.at(-1),
              `${one.name} and ${other.name} of ${diameter} mm`,
            );
          }
        });
      }
    }
    // The guide shows two discs of one digit once, and those of different digits both.
    const document = lock("2711");
    const [two, seven, one, other] = solidParts(document).map(({ id }) => id);
    const count = (...ids: (string | undefined)[]) =>
      guideParts(document, [{ name: "Discs", ids: ids as string[] }])[0]?.count;
    assert.equal(count(one, other), 2);
    assert.equal(count(two, seven), 1);
  });
});

describe("copies with marks", () => {
  /** Two round plates side by side, each with marks, the second turned with its marks by an angle. */
  const plates = (
    marks: (at: Matrix, id: string) => DrawObject[],
    others: (at: Matrix, id: string) => DrawObject[],
    angle = 0,
  ) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const turned: Matrix = [cos, sin, -sin, cos, 200, 50];
    const outline = round(30, 0, 0);
    const document = design([
      [
        layer("cut", "cut"),
        [
          path("one", outline, { transform: moved(50, 50) }),
          path("other", outline, { transform: turned }),
        ],
      ],
      [
        layer("score", "score"),
        [...marks(moved(50, 50), "a"), ...others(turned, "b")],
      ],
    ]);
    const [one, other] = solidParts(document) as [SolidPart, SolidPart];
    return areCopies(document, one, other, 0.003);
  };
  const line =
    (...ds: string[]) =>
    (transform: Matrix, id: string) =>
      ds.map((d, at) => path(`${id}${at}`, d, { transform }));
  const none = () => [];
  const photo =
    (src: string, own: Matrix = moved(2, 3)) =>
    (transform: Matrix, id: string) => [
      picture(id, src, multiply(transform, own)),
    ];

  it("are those whose marks lie on each other at one turn of both", () => {
    const star = "M-10 0L10 0M5 -5L12 3";
    for (const angle of [0, 1.234, Math.PI, -2.5]) {
      assert.equal(plates(none, none, angle), true);
      assert.equal(plates(line(star), line(star), angle), true, `${angle}`);
      // The same lines drawn from their other ends, and in another order.
      assert.equal(
        plates(line(star), line("M12 3L5 -5M10 0L-10 0"), angle),
        true,
      );
      assert.equal(
        plates(
          line("M-10 0L10 0", "M5 -5L12 3"),
          line("M5 -5L12 3", "M-10 0L10 0"),
          angle,
        ),
        true,
      );
      assert.equal(plates(photo(PNG), photo(PNG), angle), true);
    }
  });

  it("are none with other marks, more of them, or marks on another side or of another process", () => {
    const star = "M-10 0L10 0M5 -5L12 3";
    assert.equal(plates(line(star), none), false);
    assert.equal(plates(line(star), line(star, "M0 5L1 5")), false);
    assert.equal(plates(line(star), line("M-10 0L10 0M5 -5L12 5")), false);
    // Mirrored, as seen through the plate: the lines don't come onto its front.
    assert.equal(plates(line(star), line("M10 0L-10 0M-5 -5L-12 3")), false);
    assert.equal(plates(photo(PNG), photo(JPEG)), false);
    // The same picture at the same place, but standing on its head.
    assert.equal(plates(photo(PNG), photo(PNG, [-1, 0, 0, -1, 22, 13])), false);
    const engraved = (at: Matrix, id: string) =>
      line(star)(at, id).map((mark) => ({
        ...mark,
        process: "engrave-vector" as const,
      }));
    assert.equal(plates(line(star), engraved), false);
  });

  it("have the letters of label_parts where each hides them best", () => {
    const letter =
      (d: string) =>
      (transform: Matrix, id: string): DrawObject[] => [
        text(id, d, { name: "Part letter A", text: "A", transform }),
      ];
    assert.equal(plates(letter("M0 0L3 3"), letter("M9 0L9 8")), true);
  });

  it("have the same marks on the back that place_parts gave them", () => {
    const square = rect(60, 40);
    const drawn = (first: string, second: string) => {
      const document = design([
        [
          layer("cut", "cut"),
          [
            path("one", square),
            path("other", square, { transform: moved(100, 0) }),
          ],
        ],
        [
          layer("score", "score"),
          [path("a", first), path("b", second, { transform: moved(100, 0) })],
        ],
      ]);
      const back = (x: number) =>
        ({ plate: 0, at: [x, 100], flip: "sideways" }) as const;
      return {
        ...document,
        assembly: {
          parts: {
            one: { at: [0, 0, 0], facing: "up", turn: 0, back: back(0) },
            other: { at: [80, 0, 0], facing: "up", turn: 0, back: back(100) },
          },
        },
      } as Document;
    };
    // The backs lie below the fronts, each with a line of its own there.
    assert.equal(lettered(drawn("M5 105L25 110", "M5 105L25 110")).length, 1);
    assert.equal(lettered(drawn("M5 105L25 110", "M5 125L25 130")).length, 2);
  });
});

describe("the name of copies", () => {
  it("leaves out the numbers that tell them apart, wherever they stand, and nothing else", () => {
    const named = (one: string, other: string) => {
      const document = walls(rect(50, 30), rect(50, 30), laid(0, false));
      const objects = {
        ...document.objects,
        one: { ...document.objects.one, name: one } as DrawObject,
        other: { ...document.objects.other, name: other } as DrawObject,
      };
      const [set] = letterSets({
        ...document,
        objects,
        assembly: {
          parts: {
            one: { at: [0, 0, 100], facing: "front", turn: 0 },
            other: { at: [0, 50, 100], facing: "front", turn: 0 },
          },
        },
      });
      return set?.name;
    };
    assert.equal(named("Wall 1", "Wall 2"), "Wall");
    assert.equal(named("Wall", "Wall 2"), "Wall");
    assert.equal(named("Spoke 1 left", "Spoke 2 left"), "Spoke left");
    assert.equal(named("Left wall", "Right wall"), "Left wall");
    assert.equal(named("Wall of oak", "Wall"), "Wall of oak");
    assert.equal(named("1", "2"), "1");
  });
});
