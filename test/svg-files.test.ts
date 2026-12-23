import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { MAX_PICTURE } from "../src/main/mcp/picture-help.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { Nesting, type NestThread } from "../src/main/nesting.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import { boxOfIds, roundOf } from "../src/shared/document/measure.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Bounds } from "../src/shared/document/region.ts";
import { shapeNestEdit } from "../src/shared/document/shape-nest.ts";
import {
  CLIMB_MISSES,
  FILL_TRIES,
  fillEdit,
  largestSize,
  SIZE_STEP,
  type SizeBy,
  type SvgFile,
  shapesBox,
  svgFilesEdit,
} from "../src/shared/document/svg-files.ts";
import {
  type ImportedShape,
  importSvg,
} from "../src/shared/document/svg-import.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100mm" height="100mm">${body}</svg>`;
/** A drawing of 40 by 20 mm in a file of 100 by 100 mm. */
const wide = svg('<rect x="20" y="30" width="40" height="20"/>');
/** A drawing of 20 by 20 mm. */
const round = svg('<circle cx="50" cy="50" r="10"/>');
/** A square of 8 mm in a file of 10 mm. */
const square =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10mm" height="10mm"><rect x="1" y="1" width="8" height="8"/></svg>';

const squares = (count: number): SvgFile[] =>
  Array.from({ length: count }, (_, n) => ({
    name: `Square ${n + 1}.svg`,
    markup: square,
  }));

const rounded = (box: {
  x: number;
  y: number;
  width: number;
  height: number;
}) => ({
  x: Math.round(box.x * 1000) / 1000,
  y: Math.round(box.y * 1000) / 1000,
  width: Math.round(box.width * 1000) / 1000,
  height: Math.round(box.height * 1000) / 1000,
});

/** The box of the objects of a group, in mm. */
function groupBox(document: Document, group: string) {
  const members = Object.values(document.objects).filter(
    (object) => object.group === group,
  );
  assert.ok(members.length > 0);
  const boxes = members.map(
    (object) => boxOf(object) as NonNullable<ReturnType<typeof boxOf>>,
  );
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return rounded({
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  });
}

const layer = (id: string, process: Layer["process"], locked = false) =>
  ({
    type: "add-layer",
    layer: { id, name: id, visible: true, locked, process, objects: [] },
    index: 0,
  }) as Operation;

const applied = (document: Document, operations: readonly Operation[]) =>
  applyAll(document, [...operations]).document;

describe("the drawings of SVG files that the chat places", () => {
  it("are as large as the size on their longer side, without the empty margin of their file", () => {
    assert.equal(shapesBox([]), null);
    // A shape without a size counts for nothing.
    const empty = {
      kind: "path",
      name: "Path",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 1 },
      d: "",
    } as ImportedShape;
    assert.equal(shapesBox([empty]), null);
    const both = importSvg(
      svg(
        '<rect x="20" y="30" width="40" height="20"/><circle cx="70" cy="70" r="10"/>',
      ),
    ).shapes;
    assert.deepEqual(
      rounded(
        shapesBox([empty, ...both]) as NonNullable<
          ReturnType<typeof shapesBox>
        >,
      ),
      {
        x: 20,
        y: 30,
        width: 60,
        height: 50,
      },
    );
    // A scale draws the shapes larger; the size stays that of the file.
    const twice = importSvg(wide, 2);
    assert.deepEqual(
      rounded(
        shapesBox(twice.shapes) as NonNullable<ReturnType<typeof shapesBox>>,
      ),
      {
        x: 40,
        y: 60,
        width: 80,
        height: 40,
      },
    );
    assert.deepEqual(twice.size, { width: 100, height: 100 });

    const document = createDocument({ width: 300, height: 200 });
    const made = svgFilesEdit(
      document,
      [
        { name: "Wide.svg", markup: wide },
        { name: "Round.SVG", markup: round },
      ],
      30,
      { x: 10, y: 20, gap: 5 },
    );
    assert.equal(made.label, "Place 2 SVG files");
    assert.deepEqual(made.skipped, []);
    const after = applied(document, made.operations);
    const [first, second] = made.groups as [string, string];
    assert.deepEqual(groupBox(after, first), {
      x: 10,
      y: 20,
      width: 30,
      height: 15,
    });
    assert.deepEqual(groupBox(after, second), {
      x: 45,
      y: 20,
      width: 30,
      height: 30,
    });
    // Each is a group named after its file, of objects named after it, for no process.
    assert.deepEqual(
      made.groups.map((group) => after.groups?.[group]?.name),
      ["Wide", "Round"],
    );
    assert.deepEqual(
      made.members.map((id) => after.objects[id]?.name),
      ["Wide Rectangle 1", "Round Circle 1"],
    );
    assert.ok(made.members.every((id) => after.objects[id]?.process === null));
  });

  it("lie in rows from the margin, a row lower where the artboard ends", () => {
    const document = createDocument({ width: 100, height: 100 });
    const one = svgFilesEdit(document, squares(1), 10);
    assert.equal(one.label, "Place Square 1.svg");
    assert.deepEqual(
      groupBox(applied(document, one.operations), one.groups[0] as string),
      { x: 3, y: 3, width: 10, height: 10 },
    );
    const made = svgFilesEdit(document, squares(3), 40, { x: 0, y: 0, gap: 5 });
    const after = applied(document, made.operations);
    assert.deepEqual(
      made.groups.map((group) => {
        const { x, y } = groupBox(after, group);
        return [x, y];
      }),
      [
        [0, 0],
        [45, 0],
        [0, 45],
      ],
    );
    // One wider than the artboard still starts its row.
    const huge = svgFilesEdit(document, squares(1), 150);
    assert.equal(
      groupBox(applied(document, huge.operations), huge.groups[0] as string).x,
      3,
    );
  });

  it("lie side by side on a plate further right, up to its own edge", () => {
    const document = applyAll(createDocument({ width: 100, height: 100 }), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const [left] = plateCornerOf(document, 1);
    const made = svgFilesEdit(document, squares(3), 40, {
      x: left,
      y: 0,
      gap: 5,
    });
    const after = applied(document, made.operations);
    assert.deepEqual(
      made.groups.map((group) => {
        const { x, y } = groupBox(after, group);
        return [x - left, y];
      }),
      [
        [0, 0],
        [45, 0],
        [0, 45],
      ],
    );
  });

  it("go onto a layer that cuts and shows, rather than one that the user hid", () => {
    const document = createDocument({ width: 100, height: 100 });
    const layer = document.layers[0] as (typeof document.layers)[number];
    const cut = (id: string, visible: boolean) => ({
      ...layer,
      id,
      name: id,
      process: "cut" as const,
      visible,
      objects: [],
    });
    const made = svgFilesEdit(
      { ...document, layers: [layer, cut("seen", true), cut("hid", false)] },
      squares(1),
      10,
    );
    assert.ok(
      made.operations.every(
        (operation) =>
          operation.type !== "add-object" || operation.layer === "seen",
      ),
    );
    assert.equal(
      made.operations.some((operation) => operation.type === "add-layer"),
      false,
    );
  });

  it("go onto the layer named, else the top layer that cuts, else a new one", () => {
    const plain = createDocument({ width: 100, height: 100 });
    const fresh = svgFilesEdit(plain, squares(1), 10);
    const added = fresh.operations[0] as Extract<
      Operation,
      { type: "add-layer" }
    >;
    assert.equal(added.type, "add-layer");
    assert.deepEqual(
      { ...added.layer, index: added.index },
      {
        id: "layer-2",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
        index: 1,
      },
    );
    const after = applied(plain, fresh.operations);
    assert.deepEqual(
      after.layers.find((each) => each.id === "layer-2")?.objects,
      fresh.members,
    );

    const layered = applied(plain, [
      layer("Lower", "cut"),
      layer("Upper", "cut"),
      layer("Locked", "cut", true),
    ]);
    // The layers lie in the order bottom first; the top unlocked one that cuts takes them.
    const top = [...layered.layers]
      .reverse()
      .find((each) => each.process === "cut" && !each.locked);
    const chosen = svgFilesEdit(layered, squares(1), 10);
    const object = chosen.operations[1] as Extract<
      Operation,
      { type: "add-object" }
    >;
    assert.equal(object.layer, top?.id);
    assert.equal(chosen.operations[0]?.type, "add-group");

    // By id or by name, after the objects that the layer has.
    const named = svgFilesEdit(layered, squares(1), 10, { layer: "layer-1" });
    const twice = applied(layered, named.operations);
    const again = svgFilesEdit(twice, squares(2), 10, { layer: "Lower" });
    const last = applied(twice, again.operations);
    assert.deepEqual(
      last.layers.find((each) => each.id === "Lower")?.objects,
      again.members,
    );
    const onto = applied(
      twice,
      svgFilesEdit(twice, squares(1), 10, { layer: "layer-1" }).operations,
    );
    assert.deepEqual(
      onto.layers.find((each) => each.id === "layer-1")?.objects.slice(0, 1),
      named.members,
    );
    assert.throws(
      () => svgFilesEdit(layered, squares(1), 10, { layer: "Nope" }),
      /The document has no layer Nope\./,
    );
    assert.throws(
      () => svgFilesEdit(layered, squares(1), 10, { layer: "Locked" }),
      /The layer Locked is locked\./,
    );
  });

  it("take names and ids that the document doesn't have yet", () => {
    const document = createDocument({ width: 300, height: 200 });
    const files = [{ name: "Wide.svg", markup: wide }];
    const first = svgFilesEdit(document, files, 20);
    const after = applied(document, first.operations);
    const second = svgFilesEdit(after, [...files, ...files], 20);
    const last = applied(after, second.operations);
    assert.deepEqual(
      second.groups.map((group) => last.groups?.[group]?.name),
      ["Wide 2", "Wide 3"],
    );
    assert.deepEqual(
      second.members.map((id) => last.objects[id]?.name),
      ["Wide 2 Rectangle 1", "Wide 3 Rectangle 1"],
    );
    assert.equal(new Set([...first.groups, ...second.groups]).size, 3);
    assert.equal(new Set([...first.members, ...second.members]).size, 3);
  });

  it("name what their files hold that Promptline leaves out, and refuse what draws nothing", () => {
    const document = createDocument({ width: 100, height: 100 });
    const worded = svg(
      '<text x="1" y="9">Hi</text><rect width="5" height="5"/>',
    );
    const made = svgFilesEdit(
      document,
      [
        { name: "A.svg", markup: worded },
        { name: "B.svg", markup: worded },
      ],
      10,
    );
    assert.deepEqual(made.skipped, ["text"]);
    assert.throws(
      () => svgFilesEdit(document, [], 10),
      /No SVG file to place\./,
    );
    for (const size of [0, -1, Number.NaN]) {
      assert.throws(
        () => svgFilesEdit(document, squares(1), size),
        /more than 0 mm/,
      );
    }
    assert.throws(
      () =>
        svgFilesEdit(document, [{ name: "Notes.svg", markup: "hello" }], 10),
      /Notes\.svg: The file has no <svg> element\./,
    );
    for (const body of ['<text x="1" y="9">Hi</text>', '<path d="M2 2"/>']) {
      assert.throws(
        () =>
          svgFilesEdit(
            document,
            [{ name: "Empty.svg", markup: svg(body) }],
            10,
          ),
        /Empty\.svg draws no shape that Promptline takes\./,
      );
    }
  });
});

/** A bauble of 80 mm round (50, 60) with a hanger of 8 by 12 mm on top, as a file of 200 by 200 mm. */
const bauble = (() => {
  const top = 60 - Math.sqrt(40 * 40 - 4 * 4);
  return svg(
    `<path d="M54 ${top} A40 40 0 1 1 46 ${top} L46 ${top - 12} L54 ${top - 12} Z"/>`,
  ).replace(
    'viewBox="0 0 100 100" width="100mm" height="100mm"',
    'viewBox="0 0 200 200" width="200mm" height="200mm"',
  );
})();
/** A line across of 50 mm, which has no height. */
const across = svg('<path d="M10 10 L60 10" stroke="#000"/>');

describe("the size of a drawing", () => {
  it("is its width, its height or the diameter of its round part where given", () => {
    const welcome = createDocument({ width: 300, height: 200 });
    const placed = (markup: string, size: number, by: SizeBy) => {
      const made = svgFilesEdit(
        welcome,
        [{ name: "Kugel.svg", markup }],
        size,
        {
          by,
        },
      );
      return applied(welcome, made.operations);
    };
    const members = (document: Document) => Object.keys(document.objects);
    const wider = placed(wide, 80, "width");
    assert.deepEqual(
      rounded(boxOfIds(wider, members(wider)) as Bounds).width,
      80,
    );
    const higher = placed(wide, 30, "height");
    const high = boxOfIds(higher, members(higher)) as Bounds;
    assert.deepEqual([rounded(high).width, rounded(high).height], [60, 30]);
    // The outer diameter of the bauble, without its hanger, which makes it taller.
    const ball = placed(bauble, 107, "diameter");
    const round = roundOf(ball, members(ball));
    assert.ok(
      round && Math.abs(round.diameter - 107) < 0.1,
      `${round?.diameter}`,
    );
    const box = boxOfIds(ball, members(ball)) as Bounds;
    assert.ok(Math.abs(box.width - 107) < 0.1 && box.height > 120);
    // The longer side by the outline, the hanger included.
    const longer = placed(bauble, 107, "longer");
    const outlined = boxOfIds(longer, members(longer)) as Bounds;
    assert.ok(Math.abs(outlined.height - 107) < 0.01, `${outlined.height}`);
  });

  it("refuses a diameter of a drawing without a round part, and a side that a line hasn't", () => {
    const welcome = createDocument({ width: 300, height: 200 });
    assert.throws(
      () =>
        svgFilesEdit(welcome, [{ name: "Brett.svg", markup: wide }], 50, {
          by: "diameter",
        }),
      /Brett\.svg draws no round part whose diameter could size it; give its width, its height or its longer side\./,
    );
    assert.throws(
      () =>
        svgFilesEdit(welcome, [{ name: "Strich.svg", markup: across }], 50, {
          by: "height",
        }),
      /Strich\.svg draws a line without height, which no size scales; give its other side\./,
    );
  });
});

describe("the largest size at which the drawings fit", () => {
  const board = createDocument({ width: 100, height: 100 });

  it("is found in steps of half a mm, showing each try and pausing after it", async () => {
    const looks: { size: number; fits: boolean; objects: number }[] = [];
    const size = await largestSize(board, squares(4), {}, async (look) => {
      looks.push({
        size: look.size,
        fits: look.fits,
        objects: Object.keys(look.document.objects).length,
      });
    });
    // Four squares fit two by two: 2 × 46 mm and the gap on 94 mm at most.
    assert.ok(size > 40 && size <= 46, `size ${size}`);
    assert.equal(size % SIZE_STEP, 0);
    assert.ok(looks.length > 1);
    // Each try lays the four drawings, which fit at the size found and not above it.
    assert.ok(looks.every((look) => look.objects === 4));
    assert.ok(looks.some((look) => look.size === size && look.fits));
    assert.ok(looks.some((look) => look.size > size && !look.fits));
    // A bed without material found is the artboard as well.
    assert.equal(
      await largestSize(
        { ...board, bed: { shown: false, kept: false } },
        squares(4),
      ),
      size,
    );
    // The nesting at the size found shows each way that it lays them.
    const laid: number[] = [];
    const made = fillEdit(board, squares(4), size, {}, (document) =>
      laid.push(Object.keys(document.objects).length),
    );
    assert.ok(laid.length > 1 && laid.every((count) => count === 4));
    assert.deepEqual(fillEdit(board, squares(4), size), made);
    assert.equal(made.size, size);
    assert.equal(made.groups.length, 4);
    const after = applied(board, made.operations);
    for (const group of made.groups) {
      const box = groupBox(after, group);
      assert.ok(box.x >= 3 && box.y >= 3, JSON.stringify(box));
      assert.ok(box.x + box.width <= 97 && box.y + box.height <= 97);
    }
  });

  it("is that of the material where the camera found it", async () => {
    const zoned: Document = {
      ...board,
      bed: {
        shown: false,
        kept: false,
        zone: [
          [
            [10, 10],
            [60, 10],
            [60, 60],
            [10, 60],
          ],
        ],
      },
    };
    const size = await largestSize(zoned, squares(1));
    assert.ok(size > 40 && size <= 50, `size ${size}`);
    const box = groupBox(
      applied(zoned, fillEdit(zoned, squares(1), size).operations),
      fillEdit(zoned, squares(1), size).groups[0] as string,
    );
    assert.ok(box.x >= 10 && box.x + box.width <= 60, JSON.stringify(box));
  });

  it("climbs past a size that doesn't fit to a larger one that does", async () => {
    const drawn = (body: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10mm" height="10mm">${body}</svg>`;
    const shapes = [
      drawn('<path d="M0 10 L5 0 L10 10 Z"/>'),
      drawn('<path d="M0 0 L10 0 L10 3 L3 3 L3 10 L0 10 Z"/>'),
      drawn('<rect width="10" height="7"/>'),
    ];
    const files = [0, 1, 2, 3, 4].map((n) => ({
      name: `Part ${n}.svg`,
      markup: shapes[n % 3] as string,
    }));
    const document = createDocument({ width: 100, height: 60 });
    const fits = (size: number) => {
      const placed = svgFilesEdit(document, files, size);
      const after = applied(document, placed.operations);
      return (
        shapeNestEdit(after, placed.members, boxOf, 2, false, null, 3, true)
          ?.left === 0
      );
    };
    const size = await largestSize(document, files);
    // Nesting fits some sizes above two that it doesn't fit.
    assert.ok(fits(size));
    assert.ok(!fits(size - SIZE_STEP), `size ${size}`);
    assert.ok(!fits(size - 2 * SIZE_STEP), `size ${size}`);
    // The search ends after some sizes in a row that don't fit.
    for (let more = 1; more <= CLIMB_MISSES; more += 1) {
      assert.ok(!fits(size + more * SIZE_STEP));
    }
  });

  it("is refused where not even the smallest fits", async () => {
    const strip = (width: number): Document => ({
      ...board,
      bed: {
        shown: false,
        kept: false,
        zone: [
          [
            [0, 0],
            [width, 0],
            [width, 5],
            [0, 5],
          ],
        ],
      },
    });
    await assert.rejects(
      largestSize(strip(0.8), squares(1)),
      /The drawing doesn't fit onto the material at any size\./,
    );
    await assert.rejects(
      largestSize(strip(0.4), squares(2)),
      /The 2 drawings don't all fit onto the material at any size\./,
    );
  });

  it("is tried a little smaller where the full nesting doesn't fit them all", () => {
    // Two of 46 mm and their gap are as wide as the artboard less its margins.
    const made = fillEdit(board, squares(4), 47, {
      layer: "layer-1",
      gap: 2,
      margin: 3,
      turn: false,
    });
    assert.ok(made.size < 47, `size ${made.size}`);
    assert.ok(made.size >= 47 - (FILL_TRIES - 1) * SIZE_STEP);
    assert.ok(
      made.operations.every(
        (operation) =>
          operation.type !== "add-object" || operation.layer === "layer-1",
      ),
    );
    assert.throws(
      () => fillEdit(board, squares(4), 60),
      /The 4 drawings don't all fit onto the material at 60 mm\./,
    );
    assert.throws(
      () => fillEdit(board, squares(1), 120),
      /The drawing doesn't fit onto the material at 120 mm\./,
    );
  });
});

function placing(files: Record<string, Uint8Array | string>, reader = true) {
  // The guard reads a file by its full path.
  const byPath = new Map(
    Object.entries(files).map(([file, body]) => [
      path.resolve(file),
      typeof body === "string" ? new TextEncoder().encode(body) : body,
    ]),
  );
  const attached = attachedFiles((file) => byPath.get(file) as Uint8Array);
  for (const file of Object.keys(files)) {
    attached.add(file);
  }
  const space: Workspace = {
    history: new History(createDocument({ width: 100, height: 100 })),
    client: "Claude Code",
    changed: () => {},
    attachment: reader ? attached.read : undefined,
  };
  const tool = TOOLS.find((each) => each.name === "import_svg");
  assert.ok(tool);
  const call = async (args: Record<string, unknown>, nesting?: Nesting) =>
    (await tool.run({ ...space, nesting }, args as never)) as {
      groups: string[];
      size: number;
      turned: number;
      skipped: string[];
    };
  return { space, call };
}

describe("the chat tool import_svg", () => {
  const paths = [
    "/chat/1/A.svg",
    "/chat/1/B.svg",
    "/chat/1/C.svg",
    "/chat/1/D.svg",
  ];

  it("makes the files one size, as large as fits, and nests them unless given a size", async () => {
    const { space, call } = placing(
      Object.fromEntries(paths.map((file) => [file, square])),
    );
    // The window sees each try of the search, then the nesting at the size found,
    // and that it ended.
    const looks: (NestLook | null)[] = [];
    const watched: Workspace = {
      ...placing(Object.fromEntries(paths.map((file) => [file, square]))).space,
      progress: (look) => looks.push(look),
      machines: () => MACHINES,
    };
    const tool = TOOLS.find((each) => each.name === "import_svg");
    const shown = (await tool?.run(watched, { files: paths } as never)) as {
      size: number;
    };
    assert.equal(looks.at(-1), null);
    assert.ok(looks.some((look) => look?.kind === "size"));
    assert.ok(
      looks.some(
        (look) => look?.kind === "placing" && look.size === shown.size,
      ),
    );
    const placed = await call({ files: paths });
    assert.equal(placed.size, shown.size);
    assert.equal(placed.groups.length, 4);
    assert.ok(placed.size > 40 && placed.size <= 46, `size ${placed.size}`);
    assert.equal(typeof placed.turned, "number");
    assert.deepEqual(placed.skipped, []);
    const document = space.history.document;
    assert.equal(space.history.steps.at(-1)?.label, "Place 4 SVG files");
    assert.deepEqual(
      placed.groups.map((group) => document.groups?.[group]?.name),
      ["A", "B", "C", "D"],
    );
    for (const group of placed.groups) {
      const box = groupBox(document, group);
      assert.equal(Math.max(box.width, box.height), placed.size);
    }
  });

  it("places them at a size from x, y where given one", async () => {
    const star = "C:\\chat\\1\\Star.svg";
    const { space, call } = placing({ [star]: square });
    const placed = await call({ files: [star], size: 20, x: 10, y: 15 });
    assert.deepEqual(
      { size: placed.size, turned: placed.turned },
      { size: 20, turned: 0 },
    );
    const document = space.history.document;
    assert.equal(document.groups?.[placed.groups[0] as string]?.name, "Star");
    assert.deepEqual(groupBox(document, placed.groups[0] as string), {
      x: 10,
      y: 15,
      width: 20,
      height: 20,
    });
    assert.equal(space.history.steps.at(-1)?.label, "Place Star.svg");
    const object = Object.values(document.objects)[0] as DrawObject;
    assert.equal(object.group, placed.groups[0]);
  });

  it("places them by a width, a height or the diameter of their round part, with the box of each", async () => {
    const ball = "/chat/1/Kugel.svg";
    const { call } = placing({ [ball]: bauble });
    const placed = (await call({
      files: [ball],
      diameter: 107,
      x: 10,
      y: 10,
    })) as unknown as {
      groups: string[];
      size: number;
      boxes: {
        group: string;
        x: number;
        y: number;
        width: number;
        height: number;
      }[];
    };
    assert.equal(placed.size, 107);
    const [box] = placed.boxes;
    assert.equal(box?.group, placed.groups[0]);
    assert.deepEqual([box?.x, box?.y], [10, 10]);
    assert.ok(Math.abs((box?.width as number) - 107) < 0.1, `${box?.width}`);
    assert.ok((box?.height as number) > 120);
    const wide = (await call({ files: [ball], width: 50 })) as unknown as {
      boxes: { width: number }[];
    };
    assert.equal(wide.boxes[0]?.width, 50);
    await assert.rejects(
      call({ files: [ball], size: 10, width: 20 }),
      /Give one of size, width, height and diameter\./,
    );
    await assert.rejects(
      call({ files: [ball], fill: true, height: 20 }),
      /Give a size or fill, not both\./,
    );
  });

  it("brings nothing in where the user ended the search for the size", async () => {
    const { space, call } = placing({ "/chat/1/A.svg": square });
    const nesting = new Nesting(() => {
      setImmediate(() => nesting.cancel());
      return {
        postMessage: () => {},
        on: () => {},
        terminate: () => {},
      } as unknown as NestThread;
    });
    const before = space.history.document;
    await assert.rejects(
      call({ files: ["/chat/1/A.svg"] }, nesting),
      /The search for the size ended before its result/,
    );
    assert.equal(space.history.document, before);
  });

  it("keeps the size that each file gives with own_size, in rows from x, y", async () => {
    // The parts of a project drawn to measure: a wall of 40 by 20 mm and a wheel of 20 mm.
    const files = { "/chat/3/Wand.svg": wide, "/chat/3/Rad.svg": round };
    const { space, call } = placing(files);
    const placed = (await call({
      files: Object.keys(files),
      own_size: true,
      x: 5,
      y: 5,
      gap: 4,
    })) as unknown as { groups: string[]; size: number | null; turned: number };
    assert.deepEqual(
      { size: placed.size, turned: placed.turned },
      { size: null, turned: 0 },
    );
    const document = space.history.document;
    assert.deepEqual(groupBox(document, placed.groups[0] as string), {
      x: 5,
      y: 5,
      width: 40,
      height: 20,
    });
    assert.deepEqual(groupBox(document, placed.groups[1] as string), {
      x: 49,
      y: 5,
      width: 20,
      height: 20,
    });
    // Fill false says the same; a size or fill beside it doesn't.
    const again = placing(files);
    assert.equal(
      (
        (await again.call({
          files: ["/chat/3/Rad.svg"],
          own_size: true,
          fill: false,
        })) as unknown as { size: number | null }
      ).size,
      null,
    );
    for (const beside of [{ size: 30 }, { fill: true }, { diameter: 10 }]) {
      await assert.rejects(
        again.call({ files: ["/chat/3/Rad.svg"], own_size: true, ...beside }),
        /Give own_size without a size or fill: each keeps the size of its file\./,
      );
    }
  });

  it("takes a size or fill, and only files of the chat of at most 20 MB", async () => {
    const { call } = placing({
      "/chat/1/A.svg": square,
      "/chat/1/huge.svg": new Uint8Array(MAX_PICTURE + 1),
    });
    await assert.rejects(
      call({ files: ["/chat/1/A.svg"], fill: true, size: 10 }),
      /Give a size or fill, not both\./,
    );
    await assert.rejects(
      call({ files: ["/chat/1/A.svg"], fill: false }),
      /Give a size, or fill\./,
    );
    await assert.rejects(
      call({ files: ["C:/Users/someone/secret.svg"], size: 10 }),
      /Only a file sent with a message of the chat/,
    );
    await assert.rejects(
      call({ files: ["/chat/1/huge.svg"], size: 10 }),
      /huge\.svg has 20 MB, more than 20 MB\./,
    );
    const outside = placing({ "/chat/1/A.svg": square }, false);
    await assert.rejects(
      outside.call({ files: ["/chat/1/A.svg"], size: 10 }),
      /This client can place no files/,
    );
  });

  it("places files on layers of what they say is done with them, DXF as well, at any size", () => {
    const lid = svg(
      '<rect width="50" height="30" fill="none" stroke="#f00"/><rect x="5" y="5" width="10" height="10"/>',
    );
    const dxf =
      "0 SECTION 2 ENTITIES 0 CIRCLE 8 Fold 10 5 20 5 40 5 0 LINE 8 Fold 10 0 20 5 11 10 21 5 0 CIRCLE 10 5 20 5 40 10 0 ENDSEC 0 EOF"
        .split(" ")
        .join("\n");
    const document = createDocument({ width: 300, height: 200 });
    const files = [
      { name: "Lid.svg", markup: lid },
      { name: "Disc.DXF", markup: dxf },
    ];
    const made = svgFilesEdit(document, files, 100, { asInFile: true });
    const after = applyAll(document, [...made.operations]).document;
    assert.deepEqual(
      made.layers.map(({ name, process, objects }) => [name, process, objects]),
      [
        ["Filled areas (Lid)", "engrave-vector", 1],
        ["Red lines (Lid)", "cut", 1],
        ["Fold (Disc)", "score", 2],
        ["Black lines (Disc)", "cut", 1],
      ],
    );
    assert.deepEqual(
      after.layers.slice(-4).map(({ id, objects }) => [id, objects.length]),
      made.layers.map(({ id, objects }) => [id, objects]),
    );
    // Each file is a group, which spans its layers, and both are as large as asked.
    assert.deepEqual(
      made.groups.map((group) => {
        const ids = Object.values(after.objects)
          .filter((each) => each.group === group)
          .map(({ id }) => id);
        const box = boxOfIds(after, ids);
        return [ids.length, box && rounded(box).width];
      }),
      [
        [2, 100],
        [3, 100],
      ],
    );
    assert.deepEqual(made.skipped, []);
  });

  it("fills the material with files on layers of their own through the chat, and says what each does", async () => {
    const history = new History(createDocument({ width: 100, height: 100 }));
    const tool = TOOLS.find((each) => each.name === "import_svg");
    const lid = svg(
      '<rect width="50" height="30" fill="none" stroke="#f00"/><path d="M5 5 h9" fill="none" stroke="#00f"/>',
    );
    const workspace = {
      history,
      attachment: () => Buffer.from(lid),
      changed: () => {},
    } as unknown as Workspace;
    const layers = [
      {
        id: "layer-2",
        name: "Blue lines (Lid)",
        process: "score",
        color: "#0000ff",
        objects: 1,
      },
      {
        id: "layer-3",
        name: "Red lines (Lid)",
        process: "cut",
        color: "#ff0000",
        objects: 1,
      },
    ];
    const run = async (more: object) =>
      (await tool?.run(workspace, {
        files: ["Lid.svg"],
        as_in_file: true,
        ...more,
      })) as { layers: unknown; size: number | null };
    assert.deepEqual((await run({ own_size: true })).layers, layers);
    history.undo();
    const filled = await run({});
    assert.deepEqual(filled.layers, layers);
    assert.ok((filled.size ?? 0) > 80);
    await assert.rejects(run({ layer: "layer-1" }), /Give layer or as_in_file/);
  });
});
