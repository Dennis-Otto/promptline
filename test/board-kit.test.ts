import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import { meshBox } from "../src/shared/crystal/mesh.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type DocumentError,
} from "../src/shared/document/model.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
import {
  type DescribedBoard,
  MOST_BOARDS,
  meshOfBoards,
} from "../src/shared/flat/boards.ts";
import { bodiesOf } from "../src/shared/flat/bodies.ts";

/** A birdhouse as the chat describes it, 120 × 120 mm and 184 mm high, of the sheet. */
const HOUSE: readonly DescribedBoard[] = [
  { name: "Boden", seen: "top", rect: [0, 0, 120, 120], at: [15] },
  {
    name: "Front",
    seen: "front",
    path: "M 0 0 L 120 0 L 120 124 L 60 184 L 0 124 Z",
    holes: [
      [60, 110, 32],
      [60, 82, 6],
    ],
    at: [0],
  },
  {
    name: "Rückwand",
    seen: "front",
    path: "M 0 0 L 120 0 L 120 124 L 60 184 L 0 124 Z",
    at: [117],
  },
  { name: "Seite", seen: "side", rect: [0, 0, 120, 124], at: [0, 117] },
  {
    name: "Dach links",
    corners: [
      [60, -14, 184],
      [60, 134, 184],
      [-14, 134, 110],
      [-14, -14, 110],
    ],
  },
  {
    name: "Dach rechts",
    corners: [
      [60, -14, 184],
      [134, -14, 110],
      [134, 134, 110],
      [60, 134, 184],
    ],
  },
];

/** The volume of a closed body by its triangles, positive where its faces look out. */
function volumeOf(positions: ArrayLike<number>): number {
  let sum = 0;
  for (let at = 0; at < positions.length; at += 9) {
    const [a, b, c, d, e, f, g, h, i] = Array.from(
      { length: 9 },
      (_, each) => positions[at + each] as number,
    ) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    sum += a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  }
  return sum / 6;
}

describe("the model of described boards", () => {
  it("has a closed body for each board, its faces outward, as thick as the sheet from where it lies", () => {
    for (const [board, box, volume] of [
      [
        { name: "Top", seen: "top", rect: [10, 20, 60, 50], at: [5] },
        { min: [10, 20, 5], max: [60, 50, 8] },
        50 * 30 * 3,
      ],
      [
        { name: "Front", seen: "front", rect: [10, 20, 60, 50], at: [5] },
        { min: [10, 5, 20], max: [60, 8, 50] },
        50 * 30 * 3,
      ],
      [
        { name: "Side", seen: "side", rect: [10, 20, 60, 50], at: [5] },
        { min: [5, 10, 20], max: [8, 60, 50] },
        50 * 30 * 3,
      ],
      [
        // Drawn the other way round, with an opening, and of another sheet.
        {
          name: "Frame",
          seen: "front",
          path: "M 0 0 L 0 40 L 40 40 L 40 0 Z M 10 10 L 30 10 L 30 30 L 10 30 Z",
          at: [0],
          thickness: 5,
        },
        { min: [0, 0, 0], max: [40, 5, 40] },
        (1600 - 400) * 5,
      ],
      [
        // Upright by its corners: thick to the back.
        {
          name: "Wall",
          corners: [
            [0, 0, 0],
            [40, 0, 0],
            [40, 0, 20],
            [0, 0, 20],
          ],
        },
        { min: [0, 0, 0], max: [40, 3, 20] },
        40 * 20 * 3,
      ],
      [
        // Upright from front to back: thick to the right, its first corner given twice.
        {
          name: "Gusset",
          corners: [
            [0, 0, 0],
            [0, 0, 0],
            [0, 40, 0],
            [0, 0, 20],
          ],
        },
        { min: [0, 0, 0], max: [3, 40, 20] },
        (40 * 20 * 3) / 2,
      ],
    ] as const satisfies readonly (readonly [
      DescribedBoard,
      unknown,
      number,
    ])[]) {
      const mesh = meshOfBoards([board], 3);
      assert.deepEqual(meshBox(mesh), box, board.name);
      assert.ok(
        Math.abs(volumeOf(mesh.positions) - volume) < volume * 1e-4,
        board.name,
      );
      const bodies = bodiesOf(mesh);
      assert.equal(bodies.length, 1);
      assert.equal(bodies[0]?.open, 0);
    }
    const roof = meshOfBoards([HOUSE[4] as DescribedBoard], 3);
    assert.ok(volumeOf(roof.positions) > 0);
    assert.ok(meshBox(roof).max[2] > 184);
  });

  it("names a board for each place", () => {
    const mesh = meshOfBoards(HOUSE, 3);
    assert.deepEqual(
      mesh.objects?.map(({ name }) => name),
      [
        "Boden",
        "Front",
        "Rückwand",
        "Seite",
        "Seite",
        "Dach links",
        "Dach rechts",
      ],
    );
  });

  it("says which board is none, and why", () => {
    const base = { name: "Regal", seen: "top", at: [0] } as const;
    for (const [board, why] of [
      [{ name: "Regal" }, /Regal needs how it is seen/],
      [{ ...base, at: undefined }, /Regal needs how it is seen/],
      [base, /Regal takes either rect or path/],
      [
        { ...base, rect: [0, 0, 9, 9], path: "M 0 0" },
        /Regal takes either rect or path/,
      ],
      [{ ...base, rect: [0, 0, 100, 0] }, /outline of Regal holds nothing/],
      [{ ...base, path: "M 0 0" }, /outline of Regal holds nothing/],
      [
        { ...base, rect: [0, 0, 50, 50], holes: [[45, 25, 20]] },
        /A hole of Regal reaches beyond/,
      ],
      [
        {
          ...base,
          path: "M 0 0 H 20 V 20 H 0 Z M 40 0 H 60 V 20 H 40 Z",
        },
        /A hole of Regal reaches beyond its outline, or the path has two/,
      ],
      [
        {
          ...base,
          corners: [
            [0, 0, 0],
            [9, 0, 0],
            [9, 9, 0],
          ],
        },
        /Regal takes corners alone/,
      ],
      [
        {
          name: "Regal",
          corners: [
            [0, 0, 0],
            [9, 0, 0],
            [18, 0, 0],
          ],
        },
        /corners of Regal hold nothing/,
      ],
      [
        {
          name: "Regal",
          corners: [
            [0, 0, 0],
            [90, 0, 0],
            [90, 90, 0],
            [0, 90, 8],
          ],
        },
        /corners of Regal don't lie in one plane: one lies \d+\.\d mm off/,
      ],
    ] as const satisfies readonly (readonly [DescribedBoard, RegExp])[]) {
      assert.throws(
        () => meshOfBoards([board], 3),
        (error: DocumentError) => why.test(error.message),
        JSON.stringify(board),
      );
    }
    const many = Array.from({ length: MOST_BOARDS + 1 }, (_, at) => at * 10);
    assert.throws(
      () => meshOfBoards([{ ...base, rect: [0, 0, 9, 9], at: many }], 3),
      /200 boards at most/,
    );
  });
});

describe("make_board_kit, the tool of the chat", () => {
  interface Answer {
    readonly name: string;
    readonly size: readonly number[];
    readonly sheet: number;
    readonly parts: readonly {
      readonly id: string;
      readonly name: string;
      readonly width: number;
      readonly height: number;
      readonly thickness: number;
    }[];
    readonly placed: number;
    readonly fit?: readonly string[];
    readonly notes: readonly string[];
  }

  const spaceOf = () => {
    const space: Workspace = {
      history: new History(createDocument({ width: 615, height: 320 })),
      client: "Test agent",
      changed: () => {},
      nesting: new Nesting(() => inProcessThread(25, 0)),
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool);
      return tool.run(space, args as never) as Promise<Answer>;
    };
    return { space, call };
  };

  it("makes a birdhouse with its joints, on the plate and together in 3D, in one step", async () => {
    const { space, call } = spaceOf();
    const made = await call("make_board_kit", {
      name: "Vogelhaus",
      boards: HOUSE,
    });
    assert.equal(made.name, "Vogelhaus");
    assert.equal(made.sheet, 3);
    assert.deepEqual(
      made.parts.map(
        ({ name, width, height }) =>
          `${name}: ${Math.round(width)} × ${Math.round(height)}`,
      ),
      [
        "Boden: 120 × 120",
        "Front: 120 × 184",
        "Rückwand: 120 × 184",
        "Seite 1: 120 × 124",
        "Seite 2: 120 × 124",
        "Dach links: 105 × 148",
        "Dach rechts: 105 × 148",
      ],
    );
    assert.equal(made.placed, 7);
    assert.deepEqual(made.notes, [
      "4 edges where two boards take the same place got fingers.",
      "4 edges of a board that end on another got tabs, and the other board slots.",
    ]);
    assert.ok(!("fit" in made));
    assert.equal(space.history.steps.length, 1);
    assert.equal(space.history.steps[0]?.label, "Build Vogelhaus from boards");
  });

  it("takes the place of the piece as it was, in the same step, with what was carved and how it moved", async () => {
    const { space, call } = spaceOf();
    const box = (height: number): DescribedBoard[] => [
      { name: "Boden", seen: "top", rect: [0, 0, 80, 60], at: [0] },
      { name: "Wand", seen: "front", rect: [0, 0, 80, height], at: [0, 57] },
      { name: "Fuß", seen: "top", rect: [200, 0, 220, 20], at: [0] },
    ];
    const first = await call("make_board_kit", {
      name: "Kiste",
      boards: box(30),
    });
    assert.deepEqual(first.fit, ["Fuß: it touches no other part."]);
    const ids = first.parts.map(({ id }) => id);
    const [bottom, wall, back, foot] = ids as [string, string, string, string];
    // An engraving that lies with the bottom, a hinge of a wall, one between others, and a part left out.
    const { history } = space;
    const cut = history.document.layers.find(
      ({ process }) => process === "cut",
    );
    history.commit({
      label: "Engrave the bottom",
      author: { kind: "user" },
      operations: [
        { type: "add-group", group: { id: "group-9", name: "Boden" } },
        { type: "update-object", id: bottom, patch: { group: "group-9" } },
        {
          type: "add-object",
          layer: cut?.id as string,
          index: 0,
          object: {
            ...(history.document.objects[bottom] as object),
            id: "mark",
            name: "Gravur",
            group: "group-9",
          } as never,
        },
        {
          type: "set-assembly",
          assembly: {
            parts: history.document.assembly?.parts ?? {},
            left: { [wall]: "A spare", other: "Not of the piece" },
            joints: {
              Lid: {
                kind: "hinge",
                part: wall,
                base: null,
                from: [0, 0, 0],
                to: [1, 0, 0],
                min: 0,
                max: 90,
              },
              Drawer: {
                kind: "slide",
                part: foot,
                base: back,
                from: [0, 0, 0],
                to: [1, 0, 0],
                min: 0,
                max: 90,
              },
              Shelf: {
                kind: "slide",
                part: foot,
                base: null,
                from: [0, 0, 0],
                to: [1, 0, 0],
                min: 0,
                max: 90,
              },
            },
          },
        },
      ],
    });
    const second = await call("make_board_kit", {
      name: "Kiste",
      boards: box(50).slice(0, 2),
      replaces: [bottom, "Wand 1", back],
    });
    // The foot is still there, and touches nothing.
    assert.equal(second.fit?.length, 1);
    const { document } = history;
    const names = Object.values(document.objects).map(({ name }) => name);
    assert.deepEqual(names.sort(), ["Boden", "Fuß", "Wand 1", "Wand 2"]);
    assert.deepEqual(document.groups ?? {}, {});
    assert.deepEqual(document.assembly?.left, { other: "Not of the piece" });
    assert.deepEqual(Object.keys(document.assembly?.joints ?? {}), ["Shelf"]);
    assert.equal(Object.keys(document.assembly?.parts ?? {}).length, 4);
    assert.equal(history.steps.length, 3);
    history.undo();
    assert.equal(Object.keys(history.document.objects).length, 5);
  });

  it("takes an earlier piece that nobody put together in 3D away as well", async () => {
    const { space, call } = spaceOf();
    const boards = [
      { name: "Brett", seen: "top", rect: [0, 0, 40, 30], at: [0] },
    ];
    const before = await call("make_board_kit", { name: "Brett", boards });
    // One that only stands there, without joints or parts left out.
    const first = await call("make_board_kit", {
      name: "Brett",
      boards,
      replaces: [before.parts[0]?.id],
    });
    assert.equal(Object.keys(space.history.document.objects).length, 1);
    space.history.commit({
      label: "Take it apart",
      author: { kind: "user" },
      operations: [{ type: "set-assembly", assembly: null }],
    });
    await call("make_board_kit", {
      name: "Brett",
      boards,
      sheet: 5,
      replaces: [first.parts[0]?.id],
    });
    assert.equal(Object.keys(space.history.document.objects).length, 1);
    assert.equal(space.history.document.assembly?.thickness, 5);
  });

  it("stands a board of another sheet in 3D with its own thickness, its slots as wide as what goes through", async () => {
    const { space, call } = spaceOf();
    const made = await call("make_board_kit", {
      name: "Kasten",
      boards: [
        {
          name: "Boden",
          seen: "top",
          rect: [-10, -10, 110, 80],
          at: [0],
          thickness: 5,
        },
        { name: "Wand", seen: "front", rect: [0, 0, 100, 45], at: [0, 67] },
        { name: "Seite", seen: "side", rect: [0, 0, 70, 45], at: [0, 97] },
      ],
    });
    assert.equal(made.placed, 5);
    const { document } = space.history;
    const [bottom, ...walls] = made.parts.map(
      ({ id }) => document.assembly?.parts[id],
    );
    assert.equal(bottom?.thickness, 5);
    assert.deepEqual(
      walls.map((wall) => wall?.thickness),
      [undefined, undefined, undefined, undefined],
    );
    assert.equal(document.assembly?.thickness, 3);
    // Every slot of the bottom is as wide as a wall is thick, and the tabs go through all of it.
    const floor = document.objects[made.parts[0]?.id as string];
    assert.ok(floor?.kind === "path");
    const [, ...slots] = outlinesOfData(floor.d).loops as Point[][];
    assert.ok(slots.length >= 8);
    for (const slot of slots) {
      const spans = [0, 1].map((axis) => {
        const along = slot.map((point) => point[axis] as number);
        return Math.max(...along) - Math.min(...along);
      });
      assert.ok(Math.abs(Math.min(...spans) - 3) < 0.02, spans.join());
    }
    // They go together, as the check of a build finds.
    assert.ok(!("fit" in made));
  });

  it("crosses dividers of an organizer with half a slot each, though they stand on its floor", async () => {
    const { call, space } = spaceOf();
    const made = await call("make_board_kit", {
      name: "Kasten",
      boards: [
        { name: "Boden", seen: "top", rect: [0, 0, 200, 120], at: [0] },
        { name: "Wand", seen: "front", rect: [0, 0, 200, 80], at: [0, 117] },
        { name: "Seite", seen: "side", rect: [0, 0, 120, 80], at: [0, 197] },
        {
          name: "Trennwand",
          seen: "side",
          rect: [0, 0, 120, 70],
          at: [60, 130],
        },
        { name: "Steg", seen: "front", rect: [0, 0, 200, 60], at: [60] },
      ],
    });
    assert.ok(
      made.notes.includes("2 pairs of boards that cross got half a slot each."),
      made.notes.join(),
    );
    // The slot of a divider opens downward and ends halfway up, so that it slides over the other.
    const divider = made.parts.find(({ name }) => name === "Trennwand 1");
    const drawn = space.history.document.objects[divider?.id as string];
    assert.ok(drawn?.kind === "path");
    const [outline] = outlinesOfData(drawn.d).loops as [Point[]];
    const middle = outline.filter(([x]) => Math.abs(x - 58.5) < 3);
    const deepest = Math.min(...middle.map(([, y]) => y));
    assert.ok(deepest > 35 && deepest < 45, `${deepest} mm from its top`);
  });

  it("leaves no tip where the top of a wall slopes at a joint", async () => {
    const { call, space } = spaceOf();
    const made = await call("make_board_kit", {
      name: "Kasten",
      sheet: 4,
      boards: [
        { name: "Rückwand", seen: "front", rect: [0, 0, 128, 181], at: [124] },
        {
          name: "Seite",
          seen: "side",
          path: "M 0 0 H 128 V 181 L 0 197 Z",
          at: [0],
        },
      ],
    });
    const side = space.history.document.objects[made.parts[1]?.id as string];
    assert.ok(side?.kind === "path");
    // The top falls to 181.5 mm at the back wall of 181 mm: half a millimetre of 4 mm that would break off.
    const [outline] = outlinesOfData(side.d).loops as [Point[]];
    const top = Math.min(...outline.map(([, y]) => y));
    const back = outline.filter(([x]) => x < 0.5 || x > 127.5);
    const highest = [0, 128].map((edge) =>
      Math.min(
        ...back.filter(([x]) => Math.abs(x - edge) < 1).map(([, y]) => y - top),
      ),
    );
    // One edge reaches the top, the other begins below the back wall's.
    assert.ok(Math.min(...highest) < 0.01);
    assert.ok(Math.max(...highest) > 25, highest.join());
  });

  it("says which board is wrong, and changes nothing", async () => {
    const { space, call } = spaceOf();
    await assert.rejects(
      call("make_board_kit", { name: "Regal", boards: [{ name: "Fach" }] }),
      /Fach needs how it is seen/,
    );
    await assert.rejects(
      call("make_board_kit", {
        name: "Regal",
        boards: HOUSE,
        replaces: ["path-77"],
      }),
      /path-77/,
    );
    assert.equal(space.history.steps.length, 0);
  });
});
