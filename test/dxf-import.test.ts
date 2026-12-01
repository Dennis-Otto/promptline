import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { documentDxf } from "../src/shared/document/dxf.ts";
import { importDxf, splinePoints } from "../src/shared/document/dxf-import.ts";
import { MAX_ELEMENTS } from "../src/shared/document/svg-import.ts";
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
        "0 ELLIPSE 10 3 20 0 11 1 21 0 40 0.5 41 0 42 1",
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
    assert.deepEqual(imported.skipped, ["elliptical arc", "spline", "text"]);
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
    // The drawing starts at x = 0 and reaches up to the polyline at 2 inches: it
    // moves down by those.
    assert.deepEqual(byName["Line 1"]?.transform, [1, 0, 0, 1, 0, 50.8]);
    assert.ok(imported.size);
  });

  it("refuses what is no DXF, or too much of it", () => {
    assert.throws(() => importDxf("<svg>\n</svg>\n"), /no DXF/);
    const empty = importDxf(
      dxf({ HEADER: ["9 $INSUNITS 70 0"], ENTITIES: [] }),
    );
    assert.deepEqual(empty, { shapes: [], skipped: [], size: null });
    // A section cut off at the end of the file holds nothing.
    assert.deepEqual(importDxf("0\nSECTION\n").shapes, []);
    const points = Array.from({ length: MAX_ELEMENTS + 1 }, () => "0 POINT");
    assert.throws(
      () => importDxf(dxf({ ENTITIES: points })),
      /more than 20000 entities/,
    );
  });

  it("samples splines by their degree, knots and weights", () => {
    // A quadratic one is a Bézier curve: its middle halfway to the middle control.
    const curve = splinePoints(
      2,
      [0, 0, 0, 1, 1, 1],
      [
        [0, 0],
        [1, 2],
        [2, 0],
      ],
      [1, 1, 1],
    );
    assert.equal(curve.length, 17);
    assert.deepEqual(curve[8], [1, 1]);
    assert.deepEqual(curve.at(-1), [2, 0]);
    assert.deepEqual(splinePoints(0, [0, 1], [[0, 0]]), []);
    const line: [number, number][] = [
      [0, 0],
      [1, 1],
    ];
    assert.deepEqual(splinePoints(1, [0, 1], line), []);
    // Knots all equal make a point, not a division by zero.
    assert.deepEqual(splinePoints(1, [0, 0, 0, 0], line)[16], [0, 0]);
    // Equal knots inside, as a spline with a corner has them.
    const corner = splinePoints(
      1,
      [0, 0, 1, 1, 2, 2],
      [
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 1],
      ],
    );
    assert.deepEqual(corner[0], [0, 0]);
    assert.deepEqual(corner.at(-1), [3, 1]);
  });
});
