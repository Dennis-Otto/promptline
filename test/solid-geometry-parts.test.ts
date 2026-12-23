import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BackSide,
  frameOf,
  type Placement,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import { inZone } from "../src/shared/document/bed.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { pieceLoops, piecesOf } from "../src/shared/document/region.ts";
import { gradientElement } from "../src/shared/document/svg.ts";
import { fitProblems } from "../src/shared/solid/check.ts";
import { partFits } from "../src/shared/solid/fit.ts";
import {
  backArea,
  backPoint,
  faceMarks,
  faceObjects,
  frontArea,
  looseMarks,
  MARKING,
  type MarkRun,
  madeBy,
} from "../src/shared/solid/marks.ts";
import {
  materialThickness,
  partSvg,
  placedBox,
  type SolidPart,
  solidParts,
} from "../src/shared/solid/parts.ts";
import { cpuClock } from "./cpu-time.ts";
import {
  BASE_D,
  circle,
  design,
  GRADIENT,
  JPEG,
  layer,
  moved,
  PNG,
  partsById,
  path,
  picture,
  rect,
  text,
  WALL_D,
} from "./solid-geometry-fixtures.ts";

/**
 * A design of parts of each kind on two plates: the base with its slot and the wall with
 * its finger, a plate with a hole off its middle, a path of two squares, a frame thinner
 * than the finest grid, a triangle that ends where it starts, the letters of a text, a
 * part that an object of an engraving layer cuts itself, and a shelf on the second
 * plate. With what cuts no part: an open line, a line there and back, a path that
 * doesn't read, a text and a picture, a helper, a scored object and a hidden layer.
 */
const PARTS = design(
  [
    [
      layer("cut", "cut"),
      [
        path("base", BASE_D, { name: "Base" }),
        path("wall", WALL_D, { name: "Wall", transform: moved(60, 0) }),
        rect("plate", 120, 0, 40, 30),
        circle("axle", 130, 15, 5),
        path("pair", "M180 0 H190 V10 H180 Z M200 0 H210 V10 H200 Z", {
          name: "Pair",
        }),
        rect("frame", 0, 100, 50, 50),
        rect("window", 0.1, 100.1, 49.8, 49.8),
        path("line", "M100 100 L150 100"),
        path("zigzag", "M100 160 L110 170 L120 160"),
        path("tri", "M100 120 L120 120 L110 140 L100 120"),
        path("stub", "M200 100 L210 100 Z"),
        path("dot", "M250 50 Z"),
        path("broken", "M200 120 L"),
        text("word", "M220 100 H240 V110 H220 Z"),
        text("blank", undefined, { transform: moved(250, 100) }),
        picture("photo", PNG, moved(250, 120)),
        rect("guide", 0, 180, 10, 10, { helper: true }),
        rect("scored", 70, 5, 10, 2, { process: "score" }),
        rect("shelf", 330, 10, 60, 40),
      ],
    ],
    [
      layer("engrave", "engrave-vector"),
      [rect("cut-here", 260, 150, 20, 20, { process: "cut" })],
    ],
    [layer("hidden", "cut", false), [rect("ghost", 150, 150, 10, 10)]],
  ],
  2,
);

/** The area of the circle of radius 5 as the outline of the plate's hole has it. */
function holeArea(part: SolidPart): number {
  return 40 * 30 - part.area;
}

describe("the parts of a design", () => {
  const parts = solidParts(PARTS);
  const byId = Object.fromEntries(parts.map((part) => [part.id, part]));

  it("are the closed outlines that shown layers cut, plate by plate, in the order of the layers", () => {
    assert.deepEqual(
      parts.map((part) => [part.id, part.name, part.plate]),
      [
        ["base", "Base", 0],
        ["wall", "Wall", 0],
        ["plate", "plate", 0],
        ["pair:0", "Pair 1", 0],
        ["pair:1", "Pair 2", 0],
        ["frame", "frame", 0],
        ["tri", "tri", 0],
        ["word", "word", 0],
        ["cut-here", "cut-here", 0],
        ["shelf", "shelf", 1],
      ],
    );
  });

  it("keep their outline, its slot and its box, on the artboard", () => {
    const base = byId.base as SolidPart;
    assert.deepEqual(base.box, { x: 0, y: 0, width: 50, height: 50 });
    assert.deepEqual(base.outline, [
      [0, 0],
      [50, 0],
      [50, 50],
      [30, 50],
      [30, 47],
      [20, 47],
      [20, 50],
      [0, 50],
    ]);
    assert.equal(base.area, 2500 - 30);
    assert.equal(base.holes, 0);
    assert.deepEqual(base.holeLines, []);
    assert.deepEqual(base.elements, [
      '<path d="M 0 0 L 50 0 L 50 50 L 30 50 L 30 47 L 20 47 L 20 50 L 0 50 Z"/>',
    ]);
    assert.deepEqual(base.sources, [{ object: "base", index: 0 }]);
    const wall = byId.wall as SolidPart;
    assert.deepEqual(wall.box, { x: 60, y: 0, width: 50, height: 43 });
    assert.equal(wall.area, 2000 + 30);
    assert.equal(wall.elements[0]?.startsWith('<path d="M 60 0 L 110 0'), true);
  });

  it("balance at the middle of their material", () => {
    const base = byId.base as SolidPart;
    // The slot takes 30 mm² from the bottom of the base, so its middle rises.
    assert.deepEqual(base.centroid, [25, (2500 * 25 - 30 * 48.5) / 2470]);
    const plate = byId.plate as SolidPart;
    const hole = holeArea(plate);
    assert.ok(Math.abs(hole - Math.PI * 25) < 0.5);
    // The hole 10 mm left of the middle moves the middle to the right.
    const x = (1200 * 140 - hole * 130) / (1200 - hole);
    assert.ok(Math.abs((plate.centroid[0] as number) - x) < 1e-9);
    assert.ok(Math.abs((plate.centroid[1] as number) - 15) < 1e-9);
  });

  it("take the outlines right inside them as holes, from objects of their own", () => {
    const plate = byId.plate as SolidPart;
    assert.equal(plate.holes, 1);
    assert.equal(plate.holeLines.length, 1);
    assert.deepEqual(plate.sources, [
      { object: "plate", index: null },
      { object: "axle", index: null },
    ]);
    assert.match(plate.elements[0] as string, /^<rect id="plate"/);
    assert.match(plate.elements[1] as string, /^<ellipse id="axle"/);
    assert.equal(plate.box.width, 40);
  });

  it("number the parts of one path, and keep the place of each loop in its id", () => {
    const [first, second] = [byId["pair:0"], byId["pair:1"]] as SolidPart[];
    assert.deepEqual(first?.box, { x: 180, y: 0, width: 10, height: 10 });
    assert.deepEqual(second?.box, { x: 200, y: 0, width: 10, height: 10 });
    assert.deepEqual(second?.sources, [{ object: "pair", index: 1 }]);
    assert.equal(first?.area, 100);
  });

  it("find a point of their material, inside the outline and in no hole", () => {
    assert.deepEqual(byId.base?.inside, [25, 25]);
    assert.deepEqual(byId.plate?.inside, [140, 15]);
    assert.deepEqual(byId.shelf?.inside, [360, 30]);
  });

  it("find a point of a part thinner than the finest grid on its outline", () => {
    const frame = byId.frame as SolidPart;
    assert.equal(frame.holes, 1);
    assert.ok(Math.abs(frame.area - (2500 - 49.8 * 49.8)) < 1e-6);
    assert.deepEqual(frame.inside, frame.outline[0]);
    assert.deepEqual(frame.sources, [
      { object: "frame", index: null },
      { object: "window", index: null },
    ]);
  });

  it("close a path that ends where it starts, and take the letters of a text", () => {
    const tri = byId.tri as SolidPart;
    assert.deepEqual(tri.outline, [
      [100, 120],
      [120, 120],
      [110, 140],
    ]);
    assert.equal(tri.area, 200);
    assert.deepEqual(tri.elements, [
      '<path d="M 100 120 L 120 120 L 110 140 Z"/>',
    ]);
    const word = byId.word as SolidPart;
    assert.deepEqual(word.box, { x: 220, y: 100, width: 20, height: 10 });
    assert.deepEqual(word.sources, [{ object: "word", index: 0 }]);
  });

  it("write their elements for SolidCraft where they are asked for, once", () => {
    const wall = byId.tri as SolidPart;
    assert.equal(wall.elements, wall.elements);
    // A copy, as a thread gets one, has them as well.
    assert.deepEqual(structuredClone(wall).elements, wall.elements);
  });

  it("take an object that cuts on a layer of another process, and none of a hidden layer", () => {
    assert.deepEqual(byId["cut-here"]?.box, {
      x: 260,
      y: 150,
      width: 20,
      height: 20,
    });
    for (const id of [
      "ghost",
      "guide",
      "scored",
      "photo",
      "blank",
      "line",
      "zigzag",
      "stub",
      "dot",
      "broken",
    ]) {
      assert.equal(byId[id], undefined, id);
    }
  });

  it("follow a path moved by its matrix", () => {
    const document = design([
      [
        layer("cut", "cut"),
        [path("moved", "M0 0 H10 V10 H0 Z", { transform: [2, 0, 0, 2, 5, 5] })],
      ],
    ]);
    const [part] = solidParts(document);
    assert.deepEqual(part?.box, { x: 5, y: 5, width: 20, height: 20 });
    assert.equal(part?.area, 400);
  });

  it("leave out what a layer prints: a print to cut round is a sticker, a mark on a part", () => {
    // The plane of the O1: its wing is cut, its decals are printed, one of them on the
    // wing, and a print that an object of its own makes on the cut layer.
    const document = design([
      [
        layer("cut", "cut"),
        [
          rect("wing", 0, 0, 120, 30),
          rect("badge", 140, 0, 20, 20, { process: "print-and-cut" }),
        ],
      ],
      [
        layer("print", "print-and-cut"),
        [rect("decal", 10, 5, 20, 10), rect("sticker", 200, 0, 40, 40)],
      ],
    ]);
    assert.deepEqual(
      solidParts(document).map((part) => part.id),
      ["wing"],
    );
    const [wing] = solidParts(document) as [SolidPart];
    assert.deepEqual(faceObjects(document, frontArea(wing)), ["decal"]);
  });

  it("are worked out once for a document, and only for the plates that an edit changed", () => {
    // A document that no other came between, as the parts of each plate are kept.
    const start = apply(PARTS, {
      type: "update-object",
      id: "shelf",
      patch: { transform: moved(331, 10) },
    }).document;
    const first = solidParts(start);
    const again = solidParts(start);
    assert.notEqual(again, first);
    assert.deepEqual(again, first);
    again.pop();
    assert.equal(solidParts(start).length, first.length);
    const plates = (all: readonly SolidPart[]): [SolidPart[], SolidPart[]] => [
      all.filter((part) => part.plate === 0),
      all.filter((part) => part.plate === 1),
    ];
    const [front, back] = plates(first);
    // The shelf moved on the second plate: the parts of the first are the same.
    const shelf = apply(start, {
      type: "update-object",
      id: "shelf",
      patch: { transform: moved(332, 10) },
    }).document;
    const [front2, back2] = plates(solidParts(shelf));
    assert.ok(front2.every((part, at) => part === front[at]));
    assert.notEqual(back2[0], back[0]);
    assert.equal(back2[0]?.box.x, 332);
    // A part moved on the first: the same parts, but a new one for the part that moved.
    const plate = apply(shelf, {
      type: "update-object",
      id: "plate",
      patch: { transform: moved(121, 0) },
    }).document;
    const [front3, back3] = plates(solidParts(plate));
    assert.equal(back3[0], back2[0]);
    front3.forEach((part, at) => {
      if (part.id === "plate") {
        assert.notEqual(part, front2[at]);
      } else {
        assert.equal(part, front2[at]);
      }
    });
    assert.deepEqual(
      front3.map((part) => part.box.x),
      front2.map((part) => part.box.x + (part.id === "plate" ? 1 : 0)),
    );
    // One more cut on the first plate: one more part.
    const more = apply(plate, {
      type: "add-object",
      layer: plate.layers[0]?.id as string,
      index: 0,
      object: rect("extra", 200, 100, 5, 5),
    }).document;
    assert.equal(solidParts(more).length, first.length + 1);
  });

  it("are the very same parts for a copy of the document, as a worker gets it, but where it changed", () => {
    // Its picture on a layer that cuts gives no part, in the copy too.
    const first = solidParts(PARTS);
    const copy = structuredClone(PARTS);
    assert.notEqual(copy.objects.shelf, PARTS.objects.shelf);
    const again = solidParts(copy);
    assert.equal(again.length, first.length);
    for (const [at, part] of again.entries()) {
      assert.equal(part, first[at]);
    }
    // A copy whose shelf moved: a new part for the shelf, the same for the others.
    const shifted = structuredClone(
      apply(PARTS, {
        type: "update-object",
        id: "shelf",
        patch: {
          transform: moved(
            (PARTS.objects.shelf as DrawObject).transform[4] + 3,
            (PARTS.objects.shelf as DrawObject).transform[5],
          ),
        },
      }).document,
    );
    const after = solidParts(shifted);
    after.forEach((part, at) => {
      if (part.id === "shelf") {
        assert.notEqual(part, first[at]);
        assert.equal(part.box.x, (first[at] as SolidPart).box.x + 3);
      } else {
        assert.equal(part, first[at]);
      }
    });
  });

  it("take time to the number of parts of a plate, not its square", () => {
    // Parts in a grid on one plate, each with a slot and a hole: before, each outline
    // was tested against every other, and 1600 parts took seconds.
    // Each run takes ids of its own, so that no outline is one that the check keeps
    // by its content from a run before.
    const gridOf = (count: number, run: number) => {
      const side = Math.ceil(Math.sqrt(count));
      return {
        ...design([
          [
            layer("cut", "cut"),
            Array.from({ length: count }, (_, at) =>
              path(
                `p${run}-${at}`,
                "M0 0 H8 V8 H5 V6 H3 V8 H0 Z M2 2 H4 V4 H2 Z",
                {
                  transform: moved(
                    (at % side) * 10,
                    Math.floor(at / side) * 10,
                  ),
                },
              ),
            ),
          ],
        ]),
        artboard: { width: 1000, height: 1000 },
      };
    };
    // The quickest of two runs, each of drawings of its own, as the parts are kept
    // for a drawing and the outlines for an object and by its content. Four drawings of
    // a quarter against one of all, so that both take many steps of the clock.
    let found = 0;
    let runs = 0;
    const timeOf = (drawings: number, count: number) =>
      Math.min(
        ...[0, 1].map(() => {
          const each = Array.from({ length: drawings }, () => {
            runs += 1;
            return gridOf(count, runs);
          });
          const spent = cpuClock();
          for (const drawing of each) {
            found = solidParts(drawing).length;
          }
          return spent();
        }),
      );
    const quarters = timeOf(4, 400);
    const all = timeOf(1, 1600);
    assert.equal(found, 1600);
    assert.ok(
      all < quarters * 2 + 200,
      `The parts took ${Math.round(all)} ms for 1600 parts and ${Math.round(quarters)} ms for four times 400.`,
    );
    assert.ok(all < 10_000, `The parts took ${Math.round(all)} ms.`);
  });

  it("are none for a design without cuts", () => {
    assert.deepEqual(
      solidParts(
        design([[layer("engrave", "engrave-vector"), [rect("r", 0, 0, 5, 5)]]]),
      ),
      [],
    );
  });
});

describe("the SVG of a part", () => {
  const byId = partsById(PARTS);

  it("draws its outline filled, from the top left corner of its box", () => {
    assert.equal(
      partSvg(byId.wall as SolidPart),
      '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="43mm" viewBox="0 0 50 43"><g transform="translate(-60 0)"><g fill="#000000" fill-rule="evenodd" stroke="none"><path d="M 60 0 L 110 0 L 110 40 L 90 40 L 90 43 L 80 43 L 80 40 L 60 40 Z"/></g></g></svg>',
    );
    // One that lies away from the top of its plate too.
    assert.equal(
      partSvg(byId.tri as SolidPart),
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" viewBox="0 0 20 20"><g transform="translate(-100 -120)"><g fill="#000000" fill-rule="evenodd" stroke="none"><path d="M 100 120 L 120 120 L 110 140 Z"/></g></g></svg>',
    );
  });

  it("draws a run of many short lines as fewer, within a hundredth of a mm, unless that changes its area", () => {
    /** A circle flattened into 720 lines, as a curve that a design keeps as many points. */
    const flat = (x: number, y: number, radius: number) =>
      `M ${Array.from({ length: 720 }, (_, at) =>
        [
          x + radius * Math.cos((Math.PI * at) / 360),
          y + radius * Math.sin((Math.PI * at) / 360),
        ]
          .map((value) => value.toFixed(4))
          .join(" "),
      ).join(" L ")} Z`;
    const lines = (svg: string) => svg.split(" L ").length - 1;
    const parts = solidParts(
      design([
        [
          layer("cut", "cut"),
          [
            path("disc", flat(50, 50, 20)),
            // A ring whose square hole leaves little material: its fewer lines would
            // change its area by more than SolidCraft's check allows of a little.
            path("ring", flat(150, 50, 20)),
            rect("hole", 136, 36, 28, 28),
            // A washer: what its fewer lines take off outside, those of its hole give
            // back inside, so that little of its area changes.
            path("washer", flat(250, 50, 20)),
            path("bore", flat(250, 50, 15)),
          ],
        ],
      ]),
    );
    const disc = parts.find((each) => each.id === "disc") as SolidPart;
    const ring = parts.find((each) => each.id === "ring") as SolidPart;
    assert.ok(lines(partSvg(disc)) < 150, String(lines(partSvg(disc))));
    assert.equal(lines(partSvg(ring)), 719);
    const washer = parts.find((each) => each.id === "washer") as SolidPart;
    assert.equal(washer.holes, 1);
    assert.ok(lines(partSvg(washer)) < 300, String(lines(partSvg(washer))));
    // The part itself, its area and its outline, stays as the laser cuts it.
    assert.equal(disc.outline.length, 720);
  });

  it("leaves its holes open by the rule of even and odd", () => {
    const svg = partSvg(byId.plate as SolidPart);
    assert.match(svg, /translate\(-120 0\)/);
    assert.match(svg, /fill-rule="evenodd"/);
    assert.match(svg, /<rect id="plate"[^>]*\/><ellipse id="axle"/);
  });
});

describe("the thickness of the material", () => {
  const base = design([[layer("cut", "cut"), []]]);
  const named = (id: string, name: string): Document =>
    apply(base, { type: "set-material", material: { id, name } }).document;
  const library = [{ id: "plywood-3", thickness: 3.2 }];

  it("is unknown without a material", () => {
    assert.equal(materialThickness(base, library), null);
  });

  it("is as the user's library has the material", () => {
    assert.equal(
      materialThickness(named("plywood-3", "Birch plywood 3 mm"), library),
      3.2,
    );
  });

  it("is as the name says it, with a point or a comma", () => {
    assert.equal(
      materialThickness(named("poplar-6", "Poplar plywood 6 mm"), library),
      6,
    );
    assert.equal(
      materialThickness(named("acrylic", "Acrylic 2,5mm clear"), []),
      2.5,
    );
    assert.equal(materialThickness(named("mdf", "MDF 4.5 MM"), []), 4.5);
  });

  it("is not the size of the sheet that the name says beside it", () => {
    for (const [name, thickness] of [
      ["Sperrholz 600 x 400 mm, 3 mm", 3],
      ["Birke 300x200 mm 4 mm", 4],
      ["Poplar 600 × 400 × 3 mm", 3],
      ["Linde 600 mm x 400 mm x 4 mm", 4],
      ["MDF 2,5 mm x 300 mm x 300 mm", 2.5],
      ["Pappel 3mm (300 mm * 200 mm)", 3],
      ["Birch 300x200, 5 mm", 5],
      ["Plywood, glued 2 x 3 mm", 3],
      ["Acrylic 600 x 400 mm", null],
    ] as const) {
      assert.equal(materialThickness(named("own", name), []), thickness, name);
    }
  });

  it("is unknown where the name doesn't say it", () => {
    assert.equal(materialThickness(named("cork", "Cork"), library), null);
    assert.equal(materialThickness(named("felt", "Felt 3 mms"), library), null);
  });
});

describe("the pieces of loops", () => {
  const square = (x: number, y: number, size: number): Point[] => [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
  ];
  const loops = [
    square(0, 0, 100),
    square(10, 10, 80),
    square(20, 20, 10),
    square(200, 0, 10),
  ];

  it("are found by the places of their loops: outline, holes right inside, islands", () => {
    assert.deepEqual(pieceLoops(loops), [
      { outline: 0, holes: [1] },
      { outline: 2, holes: [] },
      { outline: 3, holes: [] },
    ]);
  });

  it("are the same loops as piecesOf takes", () => {
    assert.deepEqual(piecesOf(loops), [
      { outline: loops[0], holes: [loops[1]] },
      { outline: loops[2], holes: [] },
      { outline: loops[3], holes: [] },
    ]);
    assert.deepEqual(pieceLoops([]), []);
  });

  it("take the loop right around a loop as its parent, in any order of the list", () => {
    // The island first, then its hole, then the outline around both.
    const reversed = [loops[2], loops[1], loops[0]] as Point[][];
    assert.deepEqual(pieceLoops(reversed), [
      { outline: 0, holes: [] },
      { outline: 2, holes: [1] },
    ]);
  });

  /** The pieces as found by testing each loop against each, as they were found before. */
  function eachAgainstEach(all: readonly (readonly Point[])[]) {
    const around = all.map((loop, index) =>
      all.flatMap((other, at) =>
        at !== index && inZone([other], loop[0] as Point) ? [at] : [],
      ),
    );
    const parent = around.map((list) =>
      list.reduce(
        (best, at) =>
          best < 0 ||
          (around[at] as number[]).length > (around[best] as number[]).length
            ? at
            : best,
        -1,
      ),
    );
    return all.flatMap((_, index) =>
      (around[index] as number[]).length % 2 === 0
        ? [
            {
              outline: index,
              holes: all.flatMap((__, at) =>
                parent[at] === index ? [at] : [],
              ),
            },
          ]
        : [],
    );
  }

  it("are those of testing each loop against each, in a plate of many parts and holes", () => {
    // Parts in a grid, each with holes and islands in the holes, a frame round them
    // all, odd shapes across their edges, and loops that touch where they meet.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const many: Point[][] = [square(-5, -5, 410)];
    for (let row = 0; row < 8; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const [x, y] = [column * 50, row * 50];
        many.push(square(x, y, 40));
        many.push(square(x + 5, y + 5, 15));
        many.push(square(x + 8, y + 8, 5));
        many.push(square(x + 40, y + 10, 10));
        const corners = 3 + Math.floor(random() * 6);
        many.push(
          Array.from({ length: corners }, (_, at): Point => {
            const turn = (at / corners) * Math.PI * 2;
            const reach = 5 + random() * 30;
            return [
              x + 30 + Math.cos(turn) * reach,
              y + 30 + Math.sin(turn) * reach,
            ];
          }),
        );
      }
    }
    for (let left = many.length - 1; left > 0; left -= 1) {
      const other = Math.floor(random() * (left + 1));
      [many[left], many[other]] = [
        many[other] as Point[],
        many[left] as Point[],
      ];
    }
    assert.deepEqual(pieceLoops(many), eachAgainstEach(many));
    // A frame whose corner lies where no other loop is, round small loops far from it.
    const corner = [
      square(0, 0, 1000),
      ...Array.from({ length: 80 }, (_, at) =>
        square(900 + (at % 9) * 10, 900 + Math.floor(at / 9) * 10, 5),
      ),
    ];
    assert.deepEqual(pieceLoops(corner), eachAgainstEach(corner));
    assert.deepEqual(
      pieceLoops(many.slice(0, 1)),
      eachAgainstEach(many.slice(0, 1)),
    );
  });

  it("ask of each loop only those near it, four times the loops four times the points", () => {
    /** The points read to find the pieces of parts in a grid, each with a hole. */
    const readFor = (parts: number) => {
      let read = 0;
      const side = Math.ceil(Math.sqrt(parts));
      const watched = Array.from({ length: parts }, (_, at) => {
        const [x, y] = [(at % side) * 10, Math.floor(at / side) * 10];
        return [square(x, y, 8), square(x + 2, y + 2, 2)];
      })
        .flat()
        .map(
          (loop) =>
            new Proxy(loop, {
              get(target, key) {
                read += /^\d+$/.test(String(key)) ? 1 : 0;
                return Reflect.get(target, key);
              },
            }),
        );
      assert.equal(pieceLoops(watched).length, parts);
      return read;
    };
    const few = readFor(400);
    const many = readFor(1600);
    assert.ok(few >= 400 * 8, `${few}`);
    assert.ok(many <= few * 5, `${many} for 1600 parts, ${few} for 400`);
  });

  it("put a loop without points or whose first point lies at no place inside none", () => {
    const nowhere: Point[] = [
      [Number.NaN, 0],
      [10, 10],
      [0, 10],
    ];
    const endless: Point[] = [
      [Number.POSITIVE_INFINITY, 0],
      [5, 5],
      [0, 5],
    ];
    // As testing each against each: a loop at no place counts as each crossing says.
    const odd = [square(0, 0, 100), nowhere, endless, square(10, 10, 10)];
    assert.deepEqual(pieceLoops(odd), eachAgainstEach(odd));
    assert.deepEqual(pieceLoops([square(0, 0, 100), [], square(10, 10, 10)]), [
      { outline: 0, holes: [2] },
      { outline: 1, holes: [] },
    ]);
    assert.deepEqual(pieceLoops([[], nowhere]), [
      { outline: 0, holes: [] },
      { outline: 1, holes: [] },
    ]);
  });
});

describe("the gradient of an object as SVG", () => {
  it("runs through the object's own box, or is none", () => {
    const logo = rect("logo", 25, 10, 10, 10, {
      style: {
        fill: "#000000",
        stroke: null,
        strokeWidth: 0,
        gradient: GRADIENT,
      },
    });
    assert.equal(
      gradientElement(logo, "g1"),
      '<linearGradient id="g1" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="10" y2="5"><stop offset="0" stop-color="#000000"/><stop offset="1" stop-color="#ffffff"/></linearGradient>',
    );
    const round = rect("round", 0, 0, 6, 8, {
      style: {
        fill: "#000000",
        stroke: null,
        strokeWidth: 0,
        gradient: { ...GRADIENT, kind: "radial" },
      },
    });
    assert.match(
      String(gradientElement(round, "g2")),
      /^<radialGradient id="g2"[^>]* cx="3" cy="4" r="5">/,
    );
    assert.equal(gradientElement(rect("plain", 0, 0, 5, 5), "g3"), null);
  });
});

/**
 * A design with marks on the faces: the base and the wall to cut, a shelf on the second
 * plate, and marks of each process: texts, a rectangle with a gradient, pictures turned
 * and mirrored, a scored line, a sticker printed and cut, and marks that lie on no part.
 */
const MARKED = design(
  [
    [
      layer("cut", "cut"),
      [
        path("base", BASE_D, { name: "Base" }),
        path("wall", WALL_D, { name: "Wall", transform: moved(60, 0) }),
        rect("scored", 70, 5, 10, 2, { process: "score" }),
        rect("shelf", 340, 10, 60, 40),
      ],
    ],
    [
      layer("engrave", "engrave-vector"),
      [
        text("name", "M10 10 H20 V20 H10 Z"),
        rect("logo", 25, 10, 10, 10, {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: GRADIENT,
          },
        }),
        // Turned a quarter clockwise on the canvas, about its top left corner at 30, 25.
        picture("photo", PNG, [0, 1, -1, 0, 30, 25]),
        circle("spot", 40, 40, 2),
        // Mirrored, its top right corner at 100, 10.
        picture("mirror", JPEG, [-1, 0, 0, 1, 100, 10]),
        rect("stray", 100, 160, 5, 5),
        text("nameless", undefined, { transform: moved(100, 180) }),
        rect("helper", 5, 5, 2, 2, { helper: true }),
        rect("back-mark", 361, 60.5, 8, 1),
        rect("shelf-mark", 350, 20, 10, 10),
      ],
    ],
    [layer("score", "score"), [path("fold", "M65 20 L105 20")]],
    [layer("print", "print-and-cut"), [rect("sticker", 200, 50, 30, 20)]],
    [layer("hidden", "engrave-vector", false), [rect("secret", 5, 30, 5, 5)]],
  ],
  2,
);
const MARKED_PARTS = solidParts(MARKED);
const MARKED_BY_ID = Object.fromEntries(
  MARKED_PARTS.map((part) => [part.id, part]),
);
const BASE = MARKED_BY_ID.base as SolidPart;
const WALL = MARKED_BY_ID.wall as SolidPart;
/** The back of the base on the second plate, 10 mm from its left and 60 from its top. */
const BACK: BackSide = { plate: 1, at: [10, 60], flip: "sideways" };

/** The kinds and the ids of the runs of a face. */
function runsOf(runs: readonly MarkRun[]): [string, string[]][] {
  return runs.map((run) =>
    run.kind === "svg" ? ["svg", [...run.ids]] : ["picture", [run.picture.id]],
  );
}

describe("what makes a mark", () => {
  it("is engraving, scoring or printing, by the object's own process or its layer's", () => {
    assert.deepEqual(MARKING, [
      "engrave-vector",
      "engrave-raster",
      "score",
      "print-and-cut",
    ]);
    const plain = rect("r", 0, 0, 1, 1);
    assert.equal(madeBy(plain, "score", MARKING), true);
    assert.equal(madeBy(plain, "cut", MARKING), false);
    assert.equal(
      madeBy({ ...plain, process: "engrave-raster" }, "cut", MARKING),
      true,
    );
    assert.equal(
      madeBy({ ...plain, process: "none" }, "score", MARKING),
      false,
    );
    assert.equal(madeBy({ ...plain, helper: true }, "score", MARKING), false);
  });
});

describe("the faces of a part", () => {
  it("are the face that the laser worked on, as its plate shows it", () => {
    assert.deepEqual(frontArea(BASE), {
      plate: 0,
      box: BASE.box,
      outline: BASE.outline,
    });
  });

  it("turn a point over sideways or upside down for the back", () => {
    assert.deepEqual(backPoint(BASE, "sideways", [5, 48]), [45, 48]);
    assert.deepEqual(backPoint(BASE, "upside-down", [5, 48]), [5, 2]);
    assert.deepEqual(backPoint(WALL, "upside-down", [0, 0]), [0, 43]);
  });

  it("put the back on its plate, the outline turned over", () => {
    const back = backArea(MARKED, BASE, BACK);
    // The second plate starts 300 + 30 mm to the right of the first, the space a
    // tenth of its width.
    assert.deepEqual(back.box, { x: 340, y: 60, width: 50, height: 50 });
    assert.equal(back.plate, 1);
    assert.deepEqual(back.outline, [
      [390, 60],
      [340, 60],
      [340, 110],
      [360, 110],
      [360, 107],
      [370, 107],
      [370, 110],
      [390, 110],
    ]);
    const over = backArea(MARKED, BASE, { ...BACK, flip: "upside-down" });
    // Upside down, the slot is at the top of the back.
    assert.deepEqual(over.outline.slice(3, 7), [
      [370, 60],
      [370, 63],
      [360, 63],
      [360, 60],
    ]);
    // A part from the middle of its plate, turned over on another, lies there by its
    // corner on that one alone.
    const wall = backArea(MARKED, WALL, BACK);
    assert.deepEqual(wall.box, { x: 340, y: 60, width: 50, height: 43 });
    assert.deepEqual(wall.outline, [
      [390, 60],
      [340, 60],
      [340, 100],
      [360, 100],
      [360, 103],
      [370, 103],
      [370, 100],
      [390, 100],
    ]);
    const shelf = backArea(MARKED, MARKED_BY_ID.shelf as SolidPart, {
      plate: 0,
      at: [5, 7],
      flip: "upside-down",
    });
    assert.deepEqual(shelf.outline, [
      [5, 47],
      [65, 47],
      [65, 7],
      [5, 7],
    ]);
    // On a plate of the second row, the back lies as far down as that row.
    const below = backArea({ ...MARKED, plates: 4 }, BASE, {
      ...BACK,
      plate: 3,
    });
    assert.deepEqual(below.box, {
      x: 10,
      y: 60 + MARKED.artboard.height + 40,
      width: 50,
      height: 50,
    });
  });

  it("take the marks whose middle lies inside the outline, and not in a slot", () => {
    assert.deepEqual(faceObjects(MARKED, frontArea(BASE)), [
      "name",
      "logo",
      "photo",
      "spot",
    ]);
    assert.deepEqual(faceObjects(MARKED, frontArea(WALL)), [
      "scored",
      "mirror",
      "fold",
    ]);
    assert.deepEqual(faceObjects(MARKED, backArea(MARKED, BASE, BACK)), [
      "back-mark",
    ]);
    assert.deepEqual(
      faceObjects(
        MARKED,
        backArea(MARKED, BASE, { ...BACK, flip: "upside-down" }),
      ),
      [],
    );
    // A face without an outline holds nothing.
    assert.deepEqual(
      faceObjects(MARKED, {
        plate: 0,
        box: { x: 0, y: 0, width: 0, height: 0 },
        outline: [],
      }),
      [],
    );
  });

  it("take a mark across their edge by its middle, on whichever side that lies", () => {
    const document = design([
      [layer("cut", "cut"), [path("base", BASE_D)]],
      [
        layer("engrave", "engrave-vector"),
        [
          rect("mostly-on", 39, 20, 20, 2),
          rect("mostly-beside", 41, 25, 20, 2),
          rect("mostly-above", 5, 39, 2, 20),
          rect("mostly-below", 10, 41, 2, 20),
        ],
      ],
    ]);
    const base = partsById(document).base as SolidPart;
    assert.deepEqual(faceObjects(document, frontArea(base)), [
      "mostly-on",
      "mostly-above",
    ]);
  });

  it("take as many marks as testing each against the outline, by the box round it", () => {
    // Marks on every side of the base, on its edges and corners, and in its slot.
    const spots = Array.from({ length: 13 * 13 }, (_, at) =>
      rect(`spot-${at}`, (at % 13) * 5 - 6, Math.floor(at / 13) * 5 - 6, 2, 2),
    );
    const document = design([
      [layer("cut", "cut"), [path("base", BASE_D)]],
      [layer("engrave", "engrave-vector"), spots],
    ]);
    const base = partsById(document).base as SolidPart;
    const inside = spots.flatMap((spot) =>
      inZone(
        [base.outline],
        [(spot.transform[4] as number) + 1, (spot.transform[5] as number) + 1],
      )
        ? [spot.id]
        : [],
    );
    assert.deepEqual(faceObjects(document, frontArea(base)), inside);
    assert.ok(inside.length > 50 && inside.length < spots.length);
  });
});

describe("the marks of a face", () => {
  it("go from the bottom up: drawings as SVG between pictures, each picture alone", () => {
    const runs = faceMarks(MARKED, frontArea(BASE));
    assert.deepEqual(runsOf(runs), [
      ["svg", ["name", "logo"]],
      ["picture", ["photo"]],
      ["svg", ["spot"]],
    ]);
  });

  it("draw the drawings in the face's box, with the gradients they need", () => {
    const [first, , last] = faceMarks(MARKED, frontArea(BASE));
    assert.equal(first?.kind, "svg");
    assert.equal(
      first?.kind === "svg" && first.svg,
      '<svg xmlns="http://www.w3.org/2000/svg" width="50mm" height="50mm" viewBox="0 0 50 50"><defs><linearGradient id="gradient-1-1" gradientUnits="userSpaceOnUse" x1="0" y1="5" x2="10" y2="5"><stop offset="0" stop-color="#000000"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs><g transform="translate(0 0)"><path id="name" data-name="name" fill="none" stroke="#000000" stroke-width="0.1" d="M10 10 H20 V20 H10 Z"/><rect id="logo" data-name="logo" transform="translate(25 10)" fill="url(#gradient-1-1)" stroke="none" width="10" height="10"/></g></svg>',
    );
    assert.equal(last?.kind === "svg" && last.svg.includes("<defs>"), false);
    // The face of a part away from the corner of its plate, on the second one.
    const [shelf] = faceMarks(
      MARKED,
      frontArea(MARKED_BY_ID.shelf as SolidPart),
    );
    assert.equal(
      shelf?.kind === "svg" && shelf.svg.includes("translate(-340 -10)"),
      true,
    );
    assert.equal(
      last?.kind === "svg" && /<ellipse id="spot"/.test(last.svg),
      true,
    );
  });

  it("place a picture by its middle on the face, its size, its turn", () => {
    const [, photo] = faceMarks(MARKED, frontArea(BASE));
    assert.deepEqual(photo, {
      kind: "picture",
      picture: {
        id: "photo",
        name: "photo",
        src: PNG,
        type: "png",
        centre: [25, 35],
        width: 20,
        height: 10,
        turn: -90,
        mirrored: false,
      },
    });
  });

  it("keep a mirrored picture mirrored, and mark a scored object with its process", () => {
    const runs = faceMarks(MARKED, frontArea(WALL));
    assert.deepEqual(runsOf(runs), [
      ["svg", ["scored"]],
      ["picture", ["mirror"]],
      ["svg", ["fold"]],
    ]);
    const [scored, mirror] = runs;
    assert.equal(
      scored?.kind === "svg" && scored.svg.includes('data-process="score"'),
      true,
    );
    assert.equal(
      scored?.kind === "svg" && scored.svg.includes("translate(-60 0)"),
      true,
    );
    assert.deepEqual(mirror?.kind === "picture" && mirror.picture, {
      id: "mirror",
      name: "mirror",
      src: JPEG,
      type: "jpeg",
      centre: [30, 15],
      width: 20,
      height: 10,
      turn: 0,
      mirrored: true,
    });
  });

  it("leave a print of its own to its sheet: it is no part, and no mark gone astray", () => {
    assert.equal(MARKED_BY_ID.sticker, undefined);
    assert.ok(
      !looseMarks(MARKED, MARKED_PARTS, new Map()).some((each) =>
        each.ids.includes("sticker"),
      ),
    );
  });

  it("are none on a face without marks, and those of the back on the back", () => {
    const bare = design([[layer("cut", "cut"), [path("base", BASE_D)]]]);
    assert.deepEqual(
      faceMarks(bare, frontArea(partsById(bare).base as SolidPart)),
      [],
    );
    assert.deepEqual(runsOf(faceMarks(MARKED, backArea(MARKED, BASE, BACK))), [
      ["svg", ["back-mark"]],
    ]);
  });
});

/** The base with one picture of a source, placed by a matrix, as an older file may hold it. */
function withPicture(
  src: string,
  transform: DrawObject["transform"],
): Document {
  const document = design([
    [layer("cut", "cut"), [path("base", BASE_D)]],
    [layer("engrave", "engrave-vector"), []],
  ]);
  const object: DrawObject = {
    ...picture("pic", PNG, transform),
    src,
  } as DrawObject;
  return {
    ...document,
    objects: { ...document.objects, pic: object },
    layers: document.layers.map((each) =>
      each.id === "engrave" ? { ...each, objects: ["pic"] } : each,
    ),
  };
}

/** The picture on the base of a document of withPicture. */
function pictureOn(document: Document) {
  const [run] = faceMarks(
    document,
    frontArea(partsById(document).base as SolidPart),
  );
  assert.equal(run?.kind, "picture");
  return run?.kind === "picture" ? run.picture : null;
}

describe("the file of a picture on a face", () => {
  it("is PNG or JPEG by its data URL, and none that SolidCraft doesn't take", () => {
    assert.equal(pictureOn(withPicture(PNG, moved(5, 5)))?.type, "png");
    assert.equal(
      pictureOn(withPicture("data:image/jpg,abc", moved(5, 5)))?.type,
      "jpeg",
    );
    assert.equal(
      pictureOn(withPicture("DATA:IMAGE/JPEG;base64,abc", moved(5, 5)))?.type,
      "jpeg",
    );
    assert.equal(
      pictureOn(withPicture("data:image/webp;base64,UklG", moved(5, 5)))?.type,
      null,
    );
  });

  it("is sized by the scale of its matrix", () => {
    const scaled = pictureOn(withPicture(PNG, [2, 0, 0, 0.5, 5, 5]));
    assert.deepEqual(
      scaled && [scaled.width, scaled.height, scaled.centre, scaled.turn],
      [40, 5, [25, 7.5], 0],
    );
  });

  it("turns without the dust of sines, a full turn as none", () => {
    const angle = -2 * Math.PI;
    const full = pictureOn(
      withPicture(PNG, [
        Math.cos(angle),
        Math.sin(angle),
        -Math.sin(angle),
        Math.cos(angle),
        5,
        5,
      ]),
    );
    assert.equal(Object.is(full?.turn, 0), true);
    const eighth = Math.PI / 4;
    const turned = pictureOn(
      withPicture(PNG, [
        Math.cos(eighth),
        Math.sin(eighth),
        -Math.sin(eighth),
        Math.cos(eighth),
        20,
        10,
      ]),
    );
    assert.equal(turned?.turn, -45);
    assert.equal(turned?.width, 20);
    // Mirrored, then turned by 30° clockwise as the plate shows it.
    const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    const both = pictureOn(withPicture(PNG, [-cos, -sin, -sin, cos, 36, 26]));
    assert.deepEqual(
      both && [both.turn, both.mirrored, both.width, both.height],
      [-30, true, 20, 10],
    );
  });
});

describe("the marks that lie on no part", () => {
  it("are those of each plate that no face takes, a text without letters too", () => {
    assert.deepEqual(looseMarks(MARKED, MARKED_PARTS, new Map()), [
      { plate: 0, ids: ["stray", "nameless"] },
      { plate: 1, ids: ["back-mark"] },
    ]);
  });

  it("leave out those that the back of a placed part takes", () => {
    assert.deepEqual(
      looseMarks(MARKED, MARKED_PARTS, new Map([["base", BACK]])),
      [{ plate: 0, ids: ["stray", "nameless"] }],
    );
  });

  it("are none where every mark lies on a part", () => {
    const tidy = design([
      [layer("cut", "cut"), [path("base", BASE_D)]],
      [
        layer("engrave", "engrave-vector"),
        [text("name", "M10 10 H20 V20 H10 Z")],
      ],
    ]);
    assert.deepEqual(looseMarks(tidy, solidParts(tidy), new Map()), []);
  });
});

describe("the box of a part in the world", () => {
  it("is that of its outline however it turns, so that a wheel on the floor stays on it", () => {
    const wheel = solidParts(
      design([[layer("cut", "cut"), [circle("wheel", 200, 80, 30)]]]),
    )[0] as SolidPart;
    // A wheel of 60 mm standing with its middle 30 mm over the floor, turned about it.
    for (const turn of [0, 7.5, 45, 90]) {
      const at = worldPoint(
        frameOf({ at: [0, 0, 0], facing: "front", turn }),
        [30, 30],
      );
      const placement: Placement = {
        at: [30 - at[0], 0, 30 - at[2]],
        facing: "front",
        turn,
      };
      const { min, max } = placedBox(wheel, placement, 3);
      for (const [value, wanted] of [
        [min[0], 0],
        [min[1], 0],
        [min[2], 0],
        [max[0], 60],
        [max[1], 3],
        [max[2], 60],
      ] as const) {
        assert.ok(Math.abs(value - wanted) < 0.05, `${turn}°: ${value}`);
      }
      // Beside a part on the floor, it stands on it as well: nothing lies wrong.
      const placed = [wheel, wheel].map((part, index) => ({
        part,
        name: `Wheel ${index}`,
        placement: {
          ...placement,
          at: [
            placement.at[0] + index * 60,
            0,
            placement.at[2],
          ] as Placement["at"],
        },
      }));
      assert.deepEqual(
        partFits(placed, 3).map((fit) => fit.below < 0.05),
        [true, true],
      );
      assert.deepEqual(fitProblems(placed, 3, true), []);
    }
    // Sunk into the floor by 5 mm, it says so by as much.
    const sunk = {
      part: wheel,
      name: "Wheel",
      placement: { at: [0, 0, 25], facing: "front", turn: 45 } as Placement,
    };
    const below = partFits([sunk], 3)[0]?.below as number;
    assert.ok(Math.abs(below - 5) < 0.05, `${below}`);
  });
});
