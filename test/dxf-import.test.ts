import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { documentDxf } from "../src/shared/document/dxf.ts";
import { importDxf, splineCurves } from "../src/shared/document/dxf-import.ts";
import { boxOfObjects } from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { outlinesOf } from "../src/shared/document/region.ts";
import {
  type ImportedShape,
  MAX_ELEMENTS,
} from "../src/shared/document/svg-import.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A file of DXF from its sections, each as rows of codes and values apart by spaces. */
function dxf(sections: Record<string, readonly string[]>): string {
  const lines: string[] = [];
  for (const [name, rows] of Object.entries(sections)) {
    lines.push(
      "0",
      "SECTION",
      "2",
      name,
      ...rows.flatMap((row) => row.split(" ")),
      "0",
      "ENDSEC",
    );
  }
  lines.push("0", "EOF");
  return `${lines.join("\r\n")}\r\n`;
}

/** The box of what the shapes of an import draw, in mm to a hundredth: left, top, width and height. */
function boxOfShapes({ shapes }: { shapes: readonly ImportedShape[] }) {
  const box = boxOfObjects(
    shapes.map((shape) => ({ ...shape, id: "", process: null }) as DrawObject),
  );
  assert.ok(box);
  return [box.x, box.y, box.width, box.height].map(
    (value) => Math.round(value * 100) / 100 + 0,
  );
}

describe("the import of DXF", () => {
  it("reads back what the export writes, at the top left corner", () => {
    const written = documentDxf(welcomeDocument()).dxf;
    const imported = importDxf(written);
    const polylines = written.split("\n").filter((line) => line === "POLYLINE");
    assert.equal(imported.shapes.length, polylines.length);
    assert.deepEqual(imported.skipped, []);
    // The cut is red, as the export colours it.
    assert.ok(
      imported.shapes.some((shape) => shape.style.stroke === "#ff0000"),
    );
    assert.ok(imported.size && imported.size.width > 0);
  });

  it("reads lines, polylines, circles, arcs, ellipses and splines in the units of the file", () => {
    const text = dxf({
      HEADER: ["9 $INSUNITS 70 1"],
      TABLES: [
        "0 TABLE 2 LTYPE 0 LTYPE 2 CONTINUOUS 62 3 0 ENDTAB",
        "0 TABLE 2 LAYER 0 LAYER 2 Cut 62 -5 0 LAYER 2 Plain 0 ENDTAB",
      ],
      ENTITIES: [
        // A line of an inch on the layer Cut, blue, as the layer is.
        "0 LINE 8 Cut 10 0 20 0 11 1 21 0",
        // A closed polyline whose first segment bulges into a half circle, red.
        "0 LWPOLYLINE 62 1 90 2 70 1 10 0 20 1 42 1 10 1 20 1",
        // The same as an old polyline, and one with a single vertex.
        "0 POLYLINE 70 0 0 VERTEX 10 0 20 2 42 -0.5 0 VERTEX 10 1 20 2 0 SEQEND",
        "0 LWPOLYLINE 10 5 20 5",
        // A bulge of more than a half circle takes the large arc.
        "0 LWPOLYLINE 10 0 20 0 42 2 10 1 20 0",
        "0 VERTEX 0 SEQEND",
        "0 CIRCLE 10 2 20 0 40 0.5",
        "0 CIRCLE 10 2 20 0 40 0",
        "0 CIRCLE 10 2 20 0 40 abc",
        "0 ARC 10 0 20 0 40 1 50 0 51 90",
        "0 ARC 10 0 20 0 40 0 50 90 51 90",
        "0 ELLIPSE 10 3 20 0 11 0 21 1 40 0.5 41 0 42 6.283185307179586",
        "0 ELLIPSE 10 3 20 0 11 0 21 0 40 0.5",
        // A closed spline of degree 1, a value of it no number; one whose last
        // point lacks its y, which counts as 0; and one of fit points only.
        "0 SPLINE 70 9 71 1 40 0 40 0 40 1 40 1 10 0 20 0 10 1 20 x",
        "0 SPLINE 71 1 40 0 40 0 40 1 40 1 10 0 20 0 10 1",
        "0 SPLINE 71 3 11 0 21 0",
        "0 TEXT 1 Hello",
        "0 TEXT 1 Again",
      ],
    });
    const imported = importDxf(text);
    const byName = Object.fromEntries(
      imported.shapes.map((shape) => [shape.name, shape]),
    );
    const d = (name: string) => {
      const shape = byName[name];
      return shape?.kind === "path" ? shape.d : "";
    };
    assert.deepEqual(Object.keys(byName), [
      "Line 1",
      "Polyline 1",
      "Polyline 2",
      "Polyline 3",
      "Circle 1",
      "Arc 1",
      "Ellipse 1",
      "Spline 1",
      "Spline 2",
    ]);
    assert.deepEqual(imported.skipped, ["spline", "text"]);
    assert.equal(d("Line 1"), "M0 0 L25.4 0");
    assert.equal(byName["Line 1"]?.style.stroke, "#0000ff");
    assert.equal(byName["Polyline 1"]?.style.stroke, "#ff0000");
    assert.equal(
      d("Polyline 1"),
      "M0 -25.4 A12.7 12.7 0 0 0 25.4 -25.4 L0 -25.4 Z",
    );
    assert.match(d("Polyline 2"), / 0 0 1 25\.4 -50\.8$/);
    assert.match(d("Polyline 3"), / A15\.875 15\.875 0 1 0 25\.4 0$/);
    // A layer without a colour, and the layer 0 that the file lacks, are black.
    assert.equal(byName["Polyline 2"]?.style.stroke, "#000000");
    const circle = byName["Circle 1"];
    assert.equal(circle?.kind === "ellipse" && circle.radiusX, 12.7);
    assert.equal(d("Arc 1").split("A").length, 3);
    const ellipse = byName["Ellipse 1"];
    assert.equal(ellipse?.kind === "ellipse" && ellipse.radiusX, 25.4);
    assert.deepEqual(ellipse?.transform.slice(0, 4), [0, -1, 1, 0]);
    assert.match(d("Spline 1"), / Z$/);
    // The drawing reaches an eighth of an inch left of x = 0, where the large arc bulges,
    // and a quarter above the polyline at 2 inches: it moves right and down by those.
    assert.deepEqual(
      byName["Line 1"]?.transform.map((value) => Math.round(value * 100)),
      [100, 0, 0, 100, 318, 5715],
    );
    assert.ok(imported.size);
  });

  it("lays round shapes of polylines whole onto the artboard, by how far they bulge", () => {
    // A circle as two vertices with half circles between them, and a slot.
    const circle = importDxf(
      dxf({
        ENTITIES: ["0 LWPOLYLINE 90 2 70 1 10 0 20 20 42 1 10 40 20 20 42 1"],
      }),
    );
    assert.deepEqual(boxOfShapes(circle), [0, 0, 40, 40]);
    assert.deepEqual(circle.size, { width: 40, height: 40 });
    const slot = importDxf(
      dxf({
        ENTITIES: [
          "0 LWPOLYLINE 90 4 70 1 10 0 20 0 10 50 20 0 42 1 10 50 20 20 10 0 20 20 42 1",
        ],
      }),
    );
    assert.deepEqual(boxOfShapes(slot), [0, 0, 70, 20]);
    // A narrow ellipse lies at the corner by itself, not by the circle around it.
    const ellipse = importDxf(
      dxf({ ENTITIES: ["0 ELLIPSE 10 9 20 9 11 30 21 0 40 0.2"] }),
    );
    assert.deepEqual(boxOfShapes(ellipse), [0, 0, 60, 12]);
  });

  it("reads mirrored circles, arcs and polylines where they lie", () => {
    // Each entity once as it is and once as a program of CAD mirrors it: x counted the
    // other way, with a direction down out of the drawing.
    const both = (plain: string, mirrored: string) => {
      const [one, two] = [plain, `${mirrored} 210 0 220 0 230 -1`].map(
        (entity) => {
          const { shapes } = importDxf(
            dxf({
              ENTITIES: ["0 LINE 10 0 20 0 11 200 21 100", entity],
            }),
          );
          return boxOfShapes({ shapes: shapes.slice(1) });
        },
      );
      assert.deepEqual(one, two, plain);
    };
    both("0 CIRCLE 10 150 20 50 40 10", "0 CIRCLE 10 -150 20 50 40 10");
    // A quarter of a circle to the upper right, which its mirrored angles say from the left.
    both(
      "0 ARC 10 100 20 50 40 20 50 0 51 90",
      "0 ARC 10 -100 20 50 40 20 50 90 51 180",
    );
    both(
      "0 LWPOLYLINE 70 0 10 20 20 20 42 0.5 10 60 20 20",
      "0 LWPOLYLINE 70 0 10 -20 20 20 42 -0.5 10 -60 20 20",
    );
    both(
      "0 POLYLINE 70 0 0 VERTEX 10 20 20 20 42 0.5 0 VERTEX 10 60 20 20 0 SEQEND",
      "0 POLYLINE 70 0 210 0 220 0 230 -1 0 VERTEX 10 -20 20 20 42 -0.5 0 VERTEX 10 -60 20 20 0 SEQEND 5 1",
    );
  });

  it("takes the colour of the layer where an entity says to, and reads on to the end of the file", () => {
    const text = dxf({
      TABLES: ["0 TABLE 2 LAYER 0 LAYER 2 Cut 62 1 0 ENDTAB"],
      ENTITIES: ["", " 62 256", " 62 0", " 62 5"].map(
        (colour) => `0 LINE 8 Cut${colour} 10 0 20 0 11 9 21 9`,
      ),
    });
    for (const tail of ["", "\r\n\r\n", "\n\n\n"]) {
      assert.deepEqual(
        importDxf(text + tail).shapes.map((shape) => shape.style.stroke),
        ["#ff0000", "#ff0000", "#ff0000", "#0000ff"],
      );
    }
  });

  it("takes a colour of its own numbers from the layer, and a line of a block that no block holds as whole", () => {
    const { shapes } = importDxf(
      dxf({
        TABLES: ["0 TABLE 2 LAYER 0 LAYER 2 Cut 62 1 420 1193046 0 ENDTAB"],
        ENTITIES: ["0 LINE 8 Cut 6 BYBLOCK 10 0 20 0 11 9 21 9"],
      }),
    );
    assert.equal(shapes[0]?.style.stroke, "#123456");
    assert.equal(shapes.length, 1);
  });

  it("takes as many arcs and vertices as an import may have", () => {
    const arcs = importDxf(
      dxf({
        ENTITIES: Array.from(
          { length: 6000 },
          (_, at) => `0 ARC 10 ${at % 90} 20 5 40 2 50 0 51 90`,
        ),
      }),
    );
    assert.equal(arcs.shapes.length, 6000);
    const vertices = Array.from(
      { length: 130_000 },
      (_, at) => `10\n${at / 1000}\n20\n${at % 3}\n`,
    );
    const [before, after] = dxf({
      ENTITIES: ["0 LWPOLYLINE 70 0 999 here"],
    }).split("999\r\nhere\r\n");
    const long = importDxf(`${before}${vertices.join("")}${after}`);
    assert.deepEqual(long.size, { width: 129.999, height: 2 });
  });

  it("refuses what is no DXF, or too much of it", () => {
    assert.throws(() => importDxf("<svg>\n</svg>\n"), /no DXF/);
    const empty = importDxf(
      dxf({ HEADER: ["9 $INSUNITS 70 0"], ENTITIES: [] }),
    );
    assert.deepEqual(empty, {
      shapes: [],
      origins: [],
      maker: null,
      skipped: [],
      size: null,
    });
    // A section cut off at the end of the file holds nothing.
    assert.deepEqual(importDxf("0\nSECTION\n").shapes, []);
    const points = Array.from({ length: MAX_ELEMENTS + 1 }, () => "0 POINT");
    assert.throws(
      () => importDxf(dxf({ ENTITIES: points })),
      /more than 20000 entities/,
    );
  });

  it("takes splines apart into the curves that they are made of", () => {
    const plain = (curves: ReturnType<typeof splineCurves>) =>
      curves.map((curve) =>
        curve.map((point) =>
          point.map((value) => Math.round(value * 1e6) / 1e6),
        ),
      );
    // One stretch between its knots is the curve of Bézier itself.
    const quadratic: [number, number][] = [
      [0, 0],
      [1, 2],
      [2, 0],
    ];
    assert.deepEqual(
      plain(splineCurves(2, [0, 0, 0, 1, 1, 1], quadratic, [1, 1, 1])),
      [
        [
          [0, 0, 1],
          [1, 2, 1],
          [2, 0, 1],
        ],
      ],
    );
    // A knot halfway parts it in two that meet in the middle of the two controls there.
    assert.deepEqual(
      plain(
        splineCurves(
          2,
          [0, 0, 0, 1, 2, 2, 2],
          [
            [0, 0],
            [0, 4],
            [8, 4],
            [8, 0],
          ],
        ),
      ),
      [
        [
          [0, 0, 1],
          [0, 4, 1],
          [4, 4, 1],
        ],
        [
          [4, 4, 1],
          [8, 4, 1],
          [8, 0, 1],
        ],
      ],
    );
    // Knots at even steps to the end, as a closed spline has them: by hand, a stretch
    // starts at a sixth of its first control, two thirds of the next and a sixth of the third.
    const even = splineCurves(
      3,
      [0, 1, 2, 3, 4, 5, 6, 7],
      [
        [0, 0],
        [6, 0],
        [6, 6],
        [0, 6],
      ],
    );
    assert.deepEqual(plain(even), [
      [
        [5, 1, 1],
        [6, 2, 1],
        [6, 4, 1],
        [5, 5, 1],
      ],
    ]);
    // Numbers that make no spline: no degree, a wrong number of knots, knots all at one
    // place, a degree beyond any.
    const line: [number, number][] = [
      [0, 0],
      [1, 1],
    ];
    assert.deepEqual(splineCurves(0, [0, 1], [[0, 0]]), []);
    assert.deepEqual(splineCurves(1.5, [0, 0, 1, 1], line), []);
    assert.deepEqual(splineCurves(1, [0, 1], line), []);
    assert.deepEqual(splineCurves(1, [0, 0, 0, 0], line), []);
    const many = Array.from({ length: 31 }, (_, at): [number, number] => [
      at,
      0,
    ]);
    assert.deepEqual(
      splineCurves(
        30,
        Array.from({ length: 62 }, (_, at) => (at < 31 ? 0 : 1)),
        many,
      ),
      [],
    );
    // A weight of nothing counts as none given.
    assert.deepEqual(
      splineCurves(1, [0, 0, 1, 1], line, [0, 1]),
      splineCurves(1, [0, 0, 1, 1], line),
    );
  });

  it("draws splines as curves, true to their corners, and those with weights in fine lines", () => {
    const drawn = (rows: string) => {
      const [shape] = importDxf(dxf({ ENTITIES: [rows] })).shapes;
      assert.ok(shape?.kind === "path");
      return shape.d;
    };
    const controls = (points: readonly (readonly [number, number])[]) =>
      points.map(([x, y]) => `10 ${x} 20 ${y}`).join(" ");
    const knots = (values: readonly number[]) =>
      values.map((value) => `40 ${value}`).join(" ");
    assert.equal(
      drawn(
        `0 SPLINE 71 3 ${knots([0, 0, 0, 0, 1, 1, 1, 1])} ${controls([
          [0, 0],
          [0, 10],
          [20, 10],
          [20, 0],
        ])}`,
      ),
      "M0 0 C0 -10 20 -10 20 0",
    );
    // Of degree 2, as the curve of degree 3 that draws the same.
    assert.equal(
      drawn(
        `0 SPLINE 71 2 ${knots([0, 0, 0, 1, 1, 1])} ${controls([
          [0, 0],
          [3, 6],
          [6, 0],
        ])}`,
      ),
      "M0 0 C2 -4 4 -4 6 0",
    );
    // A corner between two knots that no even step of a sampling meets, and a gap,
    // where a knot comes twice in a spline of degree 1.
    assert.equal(
      drawn(
        `0 SPLINE 71 1 ${knots([0, 0, 0.123, 1, 1])} ${controls([
          [0, 0],
          [5, 5],
          [10, 0],
        ])}`,
      ),
      "M0 0 L5 -5 L10 0",
    );
    assert.equal(
      drawn(
        `0 SPLINE 71 1 ${knots([0, 0, 1, 1, 2, 2])} ${controls([
          [0, 0],
          [1, 1],
          [2, 0],
          [3, 1],
        ])}`,
      ),
      "M0 0 L1 -1 L2 0 L3 -1",
    );
    // A quarter of a circle of 100 mm by its weights: every point lies on the circle,
    // where 16 lines a stretch lay 0.12 mm inside it between them.
    const half = Math.SQRT1_2;
    const round = drawn(
      `0 SPLINE 71 2 ${knots([0, 0, 0, 1, 1, 1])} 41 1 41 ${half} 41 1 ${controls(
        [
          [100, 0],
          [100, 100],
          [0, 100],
        ],
      )}`,
    );
    const points = round
      .slice(1)
      .split(" L")
      .map((point) => point.split(" ").map(Number) as [number, number]);
    assert.equal(points.length, 257);
    for (const [at, [x, y]] of points.entries()) {
      assert.ok(Math.abs(Math.hypot(x, y) - 100) < 1e-3, `${x} ${y}`);
      const [nx, ny] = points[at + 1] ?? [x, y];
      const inside = 100 - Math.hypot((x + nx) / 2, (y + ny) / 2);
      assert.ok(inside < 0.002, `${inside} mm inside`);
    }
  });

  it("draws arcs of ellipses, turned and mirrored", () => {
    const placed = (rows: string) => {
      const { shapes, skipped } = importDxf(
        dxf({ ENTITIES: ["0 LINE 10 0 20 0 11 200 21 100", rows] }),
      );
      assert.deepEqual(skipped, []);
      return shapes[1] as ImportedShape;
    };
    const quarter = Math.PI / 2;
    // Of 40 × 20 mm about 100, 50, the quarter from its right to its top.
    const arc = placed(
      `0 ELLIPSE 10 100 20 50 11 40 21 0 40 0.5 41 0 42 ${quarter}`,
    );
    assert.deepEqual(boxOfShapes({ shapes: [arc] }), [100, 30, 40, 20]);
    assert.ok(
      arc.kind === "path" && arc.d.startsWith("M140 -50 A40 20 0 0 0 "),
    );
    assert.ok(arc.kind === "path" && arc.d.endsWith(" 100 -70"));
    // The same from its top on over its left to its right, three quarters round.
    assert.deepEqual(
      boxOfShapes({
        shapes: [
          placed(`0 ELLIPSE 10 100 20 50 11 40 21 0 40 0.5 41 ${quarter} 42 0`),
        ],
      }),
      [60, 30, 80, 40],
    );
    // Turned by a quarter, its first quarter goes from its top to its left.
    assert.deepEqual(
      boxOfShapes({
        shapes: [
          placed(`0 ELLIPSE 10 100 20 50 11 0 21 40 40 0.5 41 0 42 ${quarter}`),
        ],
      }),
      [80, 10, 20, 40],
    );
    // Mirrored, it goes the other way round, from its right to its bottom.
    assert.deepEqual(
      boxOfShapes({
        shapes: [
          placed(
            `0 ELLIPSE 10 100 20 50 11 40 21 0 230 -1 40 0.5 41 0 42 ${quarter}`,
          ),
        ],
      }),
      [100, 50, 40, 20],
    );
  });

  it("ends with angles, numbers and polylines that a broken file has", () => {
    const only = (rows: string) =>
      importDxf(dxf({ ENTITIES: [rows] })).shapes[0];
    // An angle so large that a turn more is the same number: it never ended.
    assert.ok(only("0 ARC 10 0 20 0 40 5 50 1e20 51 0"));
    assert.ok(only("0 ELLIPSE 10 0 20 0 11 5 21 0 40 0.5 41 1e20 42 0"));
    // A whole circle as an arc, however its end is rounded.
    for (const end of ["360", "360.0000001", "359.9999999"]) {
      const whole = importDxf(
        dxf({ ENTITIES: [`0 ARC 10 0 20 0 40 5 50 0 51 ${end}`] }),
      );
      assert.deepEqual(boxOfShapes(whole), [0, 0, 10, 10], end);
    }
    const line = only("0 LWPOLYLINE 10 x 20 0 42 y 10 5 20 5");
    assert.equal(line?.kind === "path" && line.d, "M0 0 L5 -5");
    // The control points of a polyline smoothed to a spline are no corners of it, and
    // a mesh is no outline.
    const smooth = only(
      "0 POLYLINE 70 4 0 VERTEX 10 0 20 0 70 8 0 VERTEX 10 5 20 9 70 16 0 VERTEX 10 9 20 1 70 8 0 SEQEND",
    );
    assert.equal(smooth?.kind === "path" && smooth.d, "M0 0 L9 -1");
    const mesh = importDxf(
      dxf({
        ENTITIES: [
          "0 POLYLINE 70 16 0 VERTEX 10 0 20 0 0 VERTEX 10 5 20 9 0 SEQEND",
        ],
      }),
    );
    assert.deepEqual([mesh.shapes.length, mesh.skipped], [0, ["mesh"]]);
  });

  it("reads back a large drawing of its own, whose polylines have more vertices than an import takes entities", () => {
    const circle: DrawObject = {
      id: "wheel",
      name: "Wheel",
      kind: "ellipse",
      radiusX: 1000,
      radiusY: 1000,
      transform: [1, 0, 0, 1, 1000, 1000],
      style: DEFAULT_STYLE,
      process: null,
    };
    const { dxf: written } = documentDxf(
      applyAll(createDocument(), [
        { type: "add-object", layer: "layer-1", index: 0, object: circle },
      ]).document,
    );
    assert.ok(written.split("\nVERTEX\n").length > MAX_ELEMENTS);
    const read = importDxf(written);
    assert.equal(read.shapes.length, 1);
    assert.deepEqual(read.size, { width: 2000, height: 2000 });
  });

  it("measures in the units of the file", () => {
    for (const [units, mm] of [
      [0, 1],
      [2, 304.8],
      [5, 10],
      [9, 0.0254],
      [10, 914.4],
      [13, 0.001],
      [14, 100],
    ] as const) {
      const read = importDxf(
        dxf({
          HEADER: [`9 $INSUNITS 70 ${units}`],
          ENTITIES: ["0 LINE 10 0 20 0 11 1000 21 0"],
        }),
      );
      assert.equal(read.size?.width, 1000 * mm, `${units}`);
    }
  });
});

describe("the blocks of a DXF", () => {
  /** The boxes of the shapes of a file, measured from a line of 200 × 100 mm at its corner. */
  const placed = (
    blocks: readonly string[],
    entities: readonly string[],
    more: Record<string, readonly string[]> = {},
  ) => {
    const read = importDxf(
      dxf({
        ...more,
        BLOCKS: blocks,
        ENTITIES: ["0 LINE 10 0 20 0 11 200 21 100", ...entities],
      }),
    );
    return {
      ...read,
      shapes: read.shapes.slice(1),
      boxes: read.shapes
        .slice(1)
        .map((shape) => boxOfShapes({ shapes: [shape] })),
    };
  };
  /** A block of a hole of 10 mm and a line from it to the right, about its base at 5, 5. */
  const HOLE = [
    "0 BLOCK 2 Hole 10 5 20 5 0 CIRCLE 10 5 20 5 40 5 0 LINE 10 10 20 5 11 20 21 5 0 ENDBLK",
  ];

  it("lie wherever the drawing inserts them", () => {
    const { boxes, skipped, shapes } = placed(HOLE, [
      "0 INSERT 2 Hole 10 50 20 60",
      // A quarter round, the line goes up; its name in capitals is the same to DXF.
      "0 INSERT 2 HOLE 10 100 20 50 50 90",
      // Twice as large, whose line stays as thin as any other.
      "0 INSERT 2 Hole 10 150 20 50 41 2 42 2",
      // Mirrored across, the line goes to the left.
      "0 INSERT 2 Hole 10 100 20 20 41 -1",
      // Mirrored by a direction down out of the drawing, whose x counts the other way.
      "0 INSERT 2 Hole 10 -100 20 20 210 0 220 0 230 -1",
    ]);
    assert.deepEqual(skipped, []);
    assert.deepEqual(boxes, [
      [45, 35, 10, 10],
      [55, 40, 10, 0],
      [95, 45, 10, 10],
      [100, 35, 0, 10],
      [140, 40, 20, 20],
      [160, 50, 20, 0],
      [95, 75, 10, 10],
      [85, 80, 10, 0],
      [95, 75, 10, 10],
      [85, 80, 10, 0],
    ]);
    // The size lies in the lengths of the shape, not in its transform.
    const large = shapes[4];
    assert.equal(large?.kind === "ellipse" && large.radiusX, 10);
    assert.deepEqual(large?.transform.slice(0, 4), [1, 0, 0, 1]);
    assert.deepEqual(
      shapes.slice(0, 4).map((shape) => shape.name),
      ["Circle 1", "Line 2", "Circle 2", "Line 3"],
    );
  });

  it("stretch by a scale of each way, as an oval of a hole", () => {
    const { boxes, shapes } = placed(HOLE, [
      "0 INSERT 2 Hole 10 100 20 50 41 4 42 1",
    ]);
    assert.deepEqual(boxes, [
      [80, 45, 40, 10],
      [120, 50, 40, 0],
    ]);
    const [oval] = shapes;
    assert.ok(oval);
    const [loop] = outlinesOf({
      ...oval,
      id: "o",
      process: null,
    } as DrawObject).loops;
    assert.ok(loop && loop.length > 100);
  });

  it("stand in rows and columns, and in each other, at the units of the file", () => {
    const { boxes } = placed(HOLE, [
      "0 INSERT 2 Hole 10 50 20 50 70 3 71 2 44 20 45 30",
    ]);
    assert.deepEqual(
      boxes.filter((_, at) => at % 2 === 0),
      [
        [45, 45, 10, 10],
        [65, 45, 10, 10],
        [85, 45, 10, 10],
        [45, 15, 10, 10],
        [65, 15, 10, 10],
        [85, 15, 10, 10],
      ],
    );
    // A plate of two holes, turned by a quarter as a whole and in cm.
    const inches = importDxf(
      dxf({
        HEADER: ["9 $INSUNITS 70 5"],
        BLOCKS: [
          ...HOLE,
          "0 BLOCK 2 Plate 10 0 20 0 0 INSERT 2 Hole 10 0 20 0 41 0.1 42 0.1 0 INSERT 2 Hole 10 4 20 0 41 0.1 42 0.1 0 ENDBLK",
        ],
        ENTITIES: ["0 INSERT 2 Plate 10 10 20 10 50 90"],
      }),
    );
    // Holes of 1 cm, 4 cm apart upward, each with its line of 1 cm up from its edge.
    assert.deepEqual(boxOfShapes(inches), [0, 0, 10, 60]);
    assert.equal(inches.shapes.length, 4);
  });

  it("take the layer and the colour of what inserts them where they say so", () => {
    const colours = (rows: string) =>
      placed(
        [
          "0 BLOCK 2 Marks 0 LINE 8 0 10 0 20 0 11 1 21 1 0 LINE 8 0 62 0 10 0 20 0 11 1 21 1 0 LINE 8 Cut 62 256 10 0 20 0 11 1 21 1 0 LINE 8 0 62 3 10 0 20 0 11 1 21 1 0 ENDBLK",
        ],
        [rows],
        {
          TABLES: [
            "0 TABLE 2 LAYER 0 LAYER 2 Cut 62 1 0 LAYER 2 Score 62 5 0 ENDTAB",
          ],
        },
      ).shapes.map((shape) => shape.style.stroke);
    // On the layer 0, the colour of the layer of the insert; by the block, that of the
    // insert; on a layer of its own, that of it; and one of its own.
    assert.deepEqual(colours("0 INSERT 8 Score 62 6 2 Marks 10 5 20 5"), [
      "#0000ff",
      "#ff00ff",
      "#ff0000",
      "#00ff00",
    ]);
    assert.deepEqual(colours("0 INSERT 8 Score 2 Marks 10 5 20 5"), [
      "#0000ff",
      "#0000ff",
      "#ff0000",
      "#00ff00",
    ]);
  });

  it("stay out where they are missing, of another file or hold themselves, and can't make millions", () => {
    const { shapes, skipped } = placed(
      [
        "0 BLOCK 2 Self 0 LINE 10 0 20 0 11 1 21 1 0 INSERT 2 Self 0 ENDBLK",
        "0 BLOCK 2 Other 70 4 0 ENDBLK",
        // One without an end or a name, as the file ends.
        "0 BLOCK 0 LINE 10 0 20 0 11 1 21 1",
      ],
      ["0 INSERT 2 Self", "0 INSERT 2 Gone", "0 INSERT 2 Other", "0 INSERT"],
    );
    assert.equal(shapes.length, 2);
    assert.deepEqual(skipped, ["insert"]);
    // Ten blocks, each ten times the one before: ten thousand million holes.
    const nested = Array.from(
      { length: 10 },
      (_, at) =>
        `0 BLOCK 2 B${at} ${`0 INSERT 2 B${at - 1} `.repeat(at > 0 ? 10 : 0)}0 ENDBLK`,
    );
    for (const rows of ["0 INSERT 2 B9", "0 INSERT 2 B0 70 1e9 71 1e9"]) {
      assert.throws(() => placed(nested, [rows]), /more than 20000 entities/);
    }
    // A scale of nothing, as only a broken file has it, counts as none.
    assert.deepEqual(
      placed(HOLE, ["0 INSERT 2 Hole 10 50 20 50 41 0 42 0"]).boxes[0],
      [45, 45, 10, 10],
    );
    // One so small that nothing of it is left gives a point, not numbers that are none.
    const [flat] = placed(HOLE, [
      "0 INSERT 2 Hole 10 50 20 50 41 1e-12 42 1e-12",
    ]).shapes;
    assert.deepEqual(flat?.transform, [0, 0, 0, 0, 50, 50]);
  });
});
