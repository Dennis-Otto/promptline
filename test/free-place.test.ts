import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  areaGrid,
  FreeGrid,
  outlinesOfObject,
  placeArea,
  plateGrid,
} from "../src/shared/document/free-place.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plates.ts";
import type { Bounds, Point } from "../src/shared/document/region.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import { cpuClock } from "./cpu-time.ts";

/** A rectangle at a place. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/** A path of points, closed unless said. */
function pathOf(
  id: string,
  points: readonly Point[],
  closed = true,
): DrawObject {
  const [first, ...rest] = points.map(([x, y]) => `${x} ${y}`);
  return {
    id,
    name: id,
    kind: "path",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d: `M${first} ${rest.map((point) => `L${point}`).join(" ")}${closed ? " Z" : ""}`,
  } as DrawObject;
}

/** A plate of 300 × 200 mm, a layer to cut below one to engrave, with objects on each. */
function drawing(
  cut: readonly DrawObject[],
  engrave: readonly DrawObject[] = [],
  more: Partial<Document> = {},
): Document {
  const document = { ...createDocument({ width: 300, height: 200 }), ...more };
  return applyAll(document, [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-layer",
      layer: {
        id: "engrave",
        name: "Engrave",
        visible: true,
        locked: false,
        process: "engrave-vector",
        objects: [],
      },
      index: 1,
    },
    ...cut.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
    ...engrave.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "engrave",
        index,
        object,
      }),
    ),
  ]).document;
}

const near = (value: number, wanted: number, within: number) =>
  assert.ok(
    Math.abs(value - wanted) <= within,
    `${value} is not within ${within} of ${wanted}`,
  );

describe("the free space of an area", () => {
  it("is the whole box while nothing is drawn, a cell to each mm here", () => {
    const grid = new FreeGrid({ x: 10, y: 20, width: 100, height: 50 }, 100);
    assert.equal(grid.cell, 1);
    assert.equal(grid.columns, 100);
    assert.equal(grid.rows, 50);
    assert.deepEqual(grid.largest(), { x: 10, y: 20, width: 100, height: 50 });
    // A point off the grid takes nothing.
    grid.mark(5, 5);
    grid.mark(200, 30);
    assert.deepEqual(grid.largest(), { x: 10, y: 20, width: 100, height: 50 });
  });

  it("centres a thing in the largest free rectangle, or puts it at a side or a corner by its margin", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 100, height: 50 }, 100);
    assert.deepEqual(grid.place(20, 10, "centre", 2), {
      x: 40,
      y: 20,
      width: 20,
      height: 10,
    });
    assert.deepEqual(grid.place(20, 10, "top-left", 2), {
      x: 2,
      y: 2,
      width: 20,
      height: 10,
    });
    // Its block of cells is a whole number of them: the thing sits at its margin
    // from the side named all the same.
    const corner = grid.place(10.5, 5.5, "bottom-right", 2) as {
      x: number;
      y: number;
    };
    near(corner.x + 10.5, 98, 1e-9);
    near(corner.y + 5.5, 48, 1e-9);
    const top = grid.place(20, 10, "top", 0) as { x: number; y: number };
    near(top.x, 40, 1e-9);
    assert.equal(top.y, 0);
    const left = grid.place(20, 10, "left", 1) as { x: number; y: number };
    assert.equal(left.x, 1);
    near(left.y, 20, 0.5);
    // The last row of cells reaches beyond an area whose height is no whole number of
    // them; what is placed doesn't, and what is a hair higher than the area fits nowhere.
    const sheet = new FreeGrid({ x: 0, y: 0, width: 330, height: 122 });
    assert.ok(sheet.rows * sheet.cell > 122.09);
    const low = sheet.place(100, 50, "bottom-right", 0) as {
      x: number;
      y: number;
    };
    near(low.x + 100, 330, 1e-9);
    near(low.y + 50, 122, 1e-9);
    assert.equal(sheet.place(100, 122.05, "bottom", 0), null);
    // Larger than the area: nowhere.
    assert.equal(grid.place(120, 10, "top-left", 0), null);
    assert.equal(grid.place(10, 60, "centre", 0), null);
  });

  it("finds a place beside what is drawn, and the nearest one that fits where the largest rectangle is too narrow", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 100, height: 100 }, 100);
    // A block takes all but a strip along the top and a column on the right.
    grid.markOutlines({
      loops: [
        [
          [0, 12],
          [60, 12],
          [60, 100],
          [0, 100],
        ],
      ],
      lines: [],
    });
    const largest = grid.largest() as { x: number; width: number };
    near(largest.x, 61, 1);
    near(largest.width, 39, 1);
    // A long line of words fits only into the strip, as near to the middle of the
    // largest free rectangle as it can.
    const line = grid.place(80, 6, "centre", 1) as { x: number; y: number };
    assert.ok(line.y >= 1 && line.y + 6 <= 11, `y ${line.y}`);
    near(line.x + 80, 99, 1);
    // Something that fits into the column goes into its middle.
    const small = grid.place(20, 20, "centre", 1) as { x: number; y: number };
    near(small.x + 10, largest.x + largest.width / 2, 1e-9);
    // Too long for either: nowhere.
    assert.equal(grid.place(99, 30, "centre", 0), null);
  });

  it("has no place where every cell is taken, and takes the cells of lines and of what closed outlines hold", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 10, height: 10 }, 10);
    grid.markLines({
      loops: [],
      lines: [
        [
          [0, 0.5],
          [10, 0.5],
        ],
      ],
    });
    const below = grid.largest() as { y: number; height: number };
    assert.equal(below.y, 1);
    assert.equal(below.height, 9);
    grid.keepWhere(() => false);
    assert.equal(grid.largest(), null);
    assert.equal(grid.place(1, 1, "centre", 0), null);
  });

  it("keeps only the inside of an outline, off its holes and its edge", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 100, height: 100 }, 100);
    grid.keepInside([
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      [
        [0, 30],
        [100, 30],
        [100, 70],
        [0, 70],
      ],
    ]);
    // The band in the middle is a hole: the free space is above or below it.
    const free = grid.largest() as { y: number; height: number };
    assert.ok(free.y + free.height <= 30 || free.y >= 70);
    assert.ok(free.height >= 27);
    // Nothing goes where the hole is.
    const middle = grid.place(20, 20, "centre", 0) as { y: number };
    assert.ok(middle.y + 20 <= 30 || middle.y >= 70);
  });

  it("takes the rows that an outline smaller than the grid doesn't reach", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 100, height: 100 }, 100);
    grid.keepInside([
      [
        [20, 40],
        [80, 40],
        [80, 60],
        [20, 60],
      ],
    ]);
    const free = grid.largest() as Bounds;
    assert.ok(free.y >= 40 && free.y + free.height <= 60, JSON.stringify(free));
    assert.ok(free.x >= 20 && free.x + free.width <= 80, JSON.stringify(free));
  });
});

describe("the free space of a plate and of a part", () => {
  it("leaves out an area kept free, such as a clamp, on a plate and on a part", () => {
    const clamp = rect("clamp", 100, 50, 100, 100, {
      helper: true,
      reserved: true,
    });
    const document = drawing([clamp], [rect("part", 80, 40, 200, 120)]);
    const off = ({ x, y, width, height }: Bounds) =>
      x + width <= 100.8 || x >= 199.2 || y + height <= 50.8 || y >= 149.2;
    const plate = plateGrid(drawing([clamp]), 0).place(40, 40, "centre", 0);
    assert.ok(plate && off(plate), JSON.stringify(plate));
    const area = {
      name: "part",
      plate: 0,
      loops: outlinesOfObject(document.objects.part as DrawObject).loops,
      own: ["part"],
    };
    const part = areaGrid(document, area).place(40, 40, "centre", 0);
    assert.ok(part && off(part), JSON.stringify(part));
  });

  it("asks a zone of the material of thousands of points at once", () => {
    // A slice of a branch, whose edge a photo of the bed gives point by point.
    const slice = Array.from({ length: 4000 }, (_, at): Point => {
      const angle = (at / 2000) * Math.PI;
      const radius = 80 + 2 * Math.sin(angle * 40);
      return [150 + radius * Math.cos(angle), 100 + radius * Math.sin(angle)];
    });
    const document = drawing([], [], {
      bed: { shown: false, kept: false, zone: [slice] },
    });
    const spent = cpuClock();
    const free = plateGrid(document, 0).largest();
    // It took 20 seconds while each cell was asked for each of the points.
    assert.ok(spent() < 5000);
    near(free?.width ?? 0, 111, 6);
    near(free?.height ?? 0, 111, 6);
  });

  it("is a plate's, without what lies on it, within the zone of the material, helpers left out", () => {
    const zone: Point[] = [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
    const document = drawing(
      [rect("guide", 0, 0, 300, 200, { helper: true })],
      [rect("logo", 0, 0, 40, 80)],
      { bed: { shown: false, kept: false, zone: [zone] } },
    );
    const free = plateGrid(document, 0).largest() as {
      x: number;
      width: number;
      height: number;
    };
    near(free.x, 40, 1.5);
    near(free.width, 60, 1.5);
    near(free.height, 80, 1.5);
    // A picture takes its frame.
    const pictured = applyAll(document, [
      {
        type: "add-object",
        layer: "engrave",
        index: 1,
        object: {
          id: "photo",
          name: "photo",
          kind: "image",
          transform: [1, 0, 0, 1, 40, 0],
          style: DEFAULT_STYLE,
          process: null,
          src: "data:image/png;base64,AAAA",
          width: 30,
          height: 80,
        } as DrawObject,
      },
    ]).document;
    const beside = plateGrid(pictured, 0).largest() as {
      x: number;
      width: number;
    };
    near(beside.x, 70, 1.5);
    near(beside.width, 30, 1.5);
    // A later plate: no zone there.
    const later = plateGrid(
      { ...document, plates: 2 } as Document,
      1,
    ).largest() as { width: number };
    near(later.width, 300, 1e-9);
  });

  it("is that of the plate's own machine, where it has one", () => {
    // The X1's area beside the O1's board of 330 × 420 mm and its small one of 122 mm.
    const document = {
      ...createDocument({ width: 615, height: 320, machine: "x1" }),
      plates: 3,
      plateMachines: ["", "o1", "o1-small"],
    } as Document;
    for (const [at, width, height] of [
      [0, 615, 320],
      [1, 330, 420],
      [2, 330, 122],
    ] as const) {
      const [left, top] = plateCornerOf(document, at);
      const grid = plateGrid(document, at);
      assert.deepEqual(grid.largest(), { x: left, y: top, width, height });
      const placed = grid.place(200, 100, "bottom-right", 5);
      assert.ok(placed);
      near(placed.x - left, width - 205, grid.cell);
      near(placed.y - top, height - 105, grid.cell);
    }
  });

  it("is a part's: inside its outline, off its holes and what is engraved on it", () => {
    const document = drawing(
      [
        rect("lid", 10, 10, 120, 60, { name: "Deckel" }),
        rect("slot", 20, 20, 10, 40),
      ],
      [rect("logo", 100, 15, 25, 25)],
    );
    const parts = solidParts(document);
    const area = placeArea(document, "deckel", parts, (id) =>
      plateOf(document, id),
    );
    assert.equal(area.name, "Deckel");
    assert.equal(area.plate, 0);
    assert.equal(area.loops.length, 2);
    assert.deepEqual([...area.own].sort(), ["lid", "slot"]);
    const grid = areaGrid(document, area);
    // Centred between the slot and the logo, clear of both and of the edge.
    const spot = grid.place(40, 10, "centre", 2) as {
      x: number;
      y: number;
    };
    assert.ok(spot.x >= 30 + 2 && spot.x + 40 <= 100 - 2, `x ${spot.x}`);
    assert.ok(spot.y >= 10 + 2 && spot.y + 10 <= 70 - 2, `y ${spot.y}`);
    // By the id of the part, and by the object of its outline.
    assert.equal(placeArea(document, "lid", parts, () => 0).name, "Deckel");
    // Top right: beside the logo, not on it.
    const corner = grid.place(20, 5, "top-right", 1) as {
      x: number;
      y: number;
    };
    assert.ok(corner.x + 20 <= 130 && (corner.x + 20 <= 100 || corner.y >= 40));
  });

  it("takes a group by its largest part, and a shape that isn't cut by its own outline", () => {
    const document = applyAll(
      drawing(
        [rect("small", 200, 10, 20, 20), rect("big", 10, 10, 120, 80)],
        [
          rect("frame", 150, 100, 100, 60, { name: "Rahmen" }),
          pathOf(
            "line",
            [
              [0, 190],
              [50, 190],
            ],
            false,
          ),
        ],
      ),
      [
        { type: "add-group", group: { id: "g", name: "Box" } },
        { type: "update-object", id: "small", patch: { group: "g" } },
        { type: "update-object", id: "big", patch: { group: "g" } },
      ],
    ).document;
    const parts = solidParts(document);
    const where = (id: string) => plateOf(document, id);
    const group = placeArea(document, "Box", parts, where);
    assert.equal(group.name, "Box");
    assert.deepEqual(group.own, ["big"]);
    const frame = placeArea(document, "Rahmen", parts, where);
    assert.equal(frame.name, "Rahmen");
    assert.equal(frame.loops.length, 1);
    assert.deepEqual(frame.own, ["frame"]);
    const inside = areaGrid(document, frame).largest() as {
      x: number;
      width: number;
    };
    near(inside.x, 150.25, 1e-9);
    near(inside.width, 99.5, 1e-9);
    // An engraved frame on a part: the part around it doesn't fill it.
    const onPart = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: rect("board", 140, 95, 120, 70),
      },
    ]).document;
    const framed = placeArea(onPart, "Rahmen", solidParts(onPart), where);
    assert.equal(framed.name, "Rahmen");
    const free = areaGrid(onPart, framed).largest() as { width: number };
    near(free.width, 99.5, 1e-9);
    assert.throws(
      () => placeArea(document, "line", parts, where),
      /line has no closed outline to place in/,
    );
    assert.throws(
      () => placeArea(document, "nothing", parts, where),
      /no object or group with the id or the name nothing/,
    );
  });

  it("keeps a shape's holes, which are other closed outlines of it", () => {
    const ring: DrawObject = {
      ...pathOf("ring", [
        [0, 0],
        [80, 0],
        [80, 80],
        [0, 80],
      ]),
      d: "M0 0 L80 0 L80 80 L0 80 Z M20 20 L20 60 L60 60 L60 20 Z",
    } as DrawObject;
    const pair: DrawObject = {
      ...pathOf("pair", [
        [0, 0],
        [1, 0],
        [1, 1],
      ]),
      d: "M100 0 L110 0 L110 10 L100 10 Z M120 0 L150 0 L150 30 L120 30 Z",
    } as DrawObject;
    const document = drawing([], [ring, pair]);
    const area = placeArea(document, "ring", solidParts(document), () => 0);
    assert.equal(area.loops.length, 2);
    // Of two outlines apart, the larger.
    const larger = placeArea(document, "pair", solidParts(document), () => 0);
    assert.deepEqual(larger.loops[0]?.[0], [120, 0]);
    const spot = areaGrid(document, area).place(10, 10, "centre", 1) as {
      x: number;
      y: number;
    };
    // Not into the hole in the middle.
    assert.ok(
      spot.x + 10 <= 20 || spot.x >= 60 || spot.y + 10 <= 20 || spot.y >= 60,
    );
  });
});
