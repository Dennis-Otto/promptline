import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { documentDxf, OFF, polylines } from "../src/shared/document/dxf.ts";
import { importDxf } from "../src/shared/document/dxf-import.ts";
import { outlineBox } from "../src/shared/document/measure.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { type Point, parsePath } from "../src/shared/document/path-data.ts";
import { moved, SegmentGrid } from "../src/shared/document/region.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";

/** An object that is drawn small and lies on the artboard as its transform says. */
const shape = (
  fields: Record<string, unknown>,
  transform: Matrix = [1, 0, 0, 1, 0, 0],
) =>
  ({
    id: "shape-1",
    name: "Shape",
    transform,
    style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
    process: null,
    ...fields,
  }) as DrawObject;

/** A circle and a letter with a tight bend at a size, as path data. */
const K = 0.5522847498;
const circlePath = (r: number) =>
  `M${r} 0 C${r} ${r * K} ${r * K} ${r} 0 ${r} C${-r * K} ${r} ${-r} ${r * K} ${-r} 0 C${-r} ${-r * K} ${-r * K} ${-r} 0 ${-r} C${r * K} ${-r} ${r} ${-r * K} ${r} 0 Z`;
const hook = (r: number) =>
  `M0 0 C${2 * r} 0 ${2 * r} ${r * 0.02} 0 ${r * 0.02} Q${-r} ${r} ${r / 3} ${r}`;

/** Many points on the curves of path data, exactly, on the artboard. */
function exactly(d: string, transform: Matrix): Point[] {
  return (parsePath(d) ?? []).flatMap(({ anchors, closed }) =>
    anchors.flatMap((from, at): Point[] => {
      const to = anchors[(at + 1) % anchors.length];
      if (!to || (at === anchors.length - 1 && !closed)) {
        return [];
      }
      const curve = [from.at, from.out ?? from.at, to.in ?? to.at, to.at];
      return Array.from({ length: 400 }, (_, step) => {
        const [t, s] = [step / 400, 1 - step / 400];
        const shares = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
        const along = (axis: 0 | 1) =>
          curve.reduce(
            (sum, point, index) =>
              sum + point[axis] * (shares[index] as number),
            0,
          );
        return moved(transform, [along(0), along(1)]);
      });
    }),
  );
}

type Line = { readonly points: readonly Point[]; readonly closed: boolean };

/** The farthest that points lie from the lines, in mm; Infinity beyond half a mm. */
function farthest(points: readonly Point[], lines: readonly Line[]): number {
  const grid = new SegmentGrid(
    lines.flatMap(({ points: line, closed }) =>
      line.flatMap((from, at): [Point, Point][] =>
        at === line.length - 1 && !closed
          ? []
          : [[from, line[(at + 1) % line.length] as Point]],
      ),
    ),
    1,
  );
  return points.reduce(
    (most, point) => Math.max(most, grid.distance(point, point, 0.5)),
    0,
  );
}

/** The lines of an object on the artboard. */
const placed = (object: DrawObject): Line[] =>
  (polylines(object) ?? []).map((line) => ({
    ...line,
    points: line.points.map((point) => moved(object.transform, point)),
  }));

const count = (object: DrawObject) =>
  placed(object).reduce((sum, line) => sum + line.points.length, 0);

const drawing = (object: DrawObject): Document =>
  applyAll(createDocument({ width: 615, height: 320, machine: "x1" }), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    { type: "add-object", layer: "layer-1", index: 0, object },
  ]).document;

/** How a shape of a size may lie: by how much its own coordinates are smaller, turned and skewed too. */
const SCALES = [0.001, 0.05, 0.3, 1, 2.5, 20, 100, 5000];
const LEANS: readonly Matrix[] = [
  [1, 0, 0, 1, 0, 0],
  [0.8001, 0.6, -0.6, 0.8001, 0, 0],
  [-1, 0, 0.4, 0.2, 0, 0],
];

describe("the lines of curves", () => {
  it("lie within 0.02 mm of them on the artboard, whatever scale the transform has", () => {
    for (const scale of SCALES) {
      for (const [a, b, c, d] of LEANS) {
        const by: Matrix = [a * scale, b * scale, c * scale, d * scale, 90, 80];
        for (const size of [0.1, 0.29, 1, 60]) {
          const r = size / scale;
          for (const data of [circlePath(r), hook(r)]) {
            const object = shape({ kind: "path", d: data }, by);
            const off = farthest(exactly(data, by), placed(object));
            assert.ok(off <= OFF, `${off} mm at ${size} mm, scale ${scale}`);
          }
          const round = shape(
            { kind: "ellipse", radiusX: r, radiusY: r / 2 },
            by,
          );
          const rim = Array.from({ length: 720 }, (_, at): Point => {
            const angle = (at * Math.PI) / 360;
            return moved(by, [r * Math.cos(angle), (r / 2) * Math.sin(angle)]);
          });
          const off = farthest(rim, placed(round));
          assert.ok(off <= OFF, `${off} mm round at ${size} mm, ${scale}`);
        }
      }
    }
  });

  it("are as many as those of the same shape drawn at its size, or up to twice", () => {
    for (const scale of SCALES) {
      const by: Matrix = [scale, 0, 0, scale, 0, 0];
      for (const made of [
        (r: number) => ({ kind: "path", d: circlePath(r) }),
        (r: number) => ({ kind: "ellipse", radiusX: r, radiusY: r }),
        (r: number) => ({
          kind: "rect",
          width: 4 * r,
          height: 4 * r,
          cornerRadius: r,
        }),
      ]) {
        const drawn = count(shape(made(20)));
        const scaled = count(shape(made(20 / scale), by));
        assert.ok(
          scaled >= drawn * 0.98 && scaled <= drawn * 2.1,
          `${scaled} rather than ${drawn} at ${scale}`,
        );
      }
    }
    // A turn, whose matrix is rounded to four decimals, takes no more of them.
    const d = circlePath(20);
    assert.equal(
      count(shape({ kind: "path", d }, [0.8001, 0.6, -0.6, 0.8001, 0, 0])),
      count(shape({ kind: "path", d })),
    );
    // A dot smaller than a line may stray keeps its four.
    assert.equal(
      count(shape({ kind: "ellipse", radiusX: 0.01, radiusY: 0.01 })),
      4,
    );
    // A shape flattened to a line, or to nothing, still has its lines.
    assert.ok(count(shape({ kind: "path", d }, [0, 0, 0, 0, 0, 0])) >= 8);
  });

  it("reach xTool Studio and a DXF as fine, and come back in their place", () => {
    const by: Matrix = [40, 0, 0, 40, 100, 90];
    const object = shape({ kind: "path", d: circlePath(0.5) }, by);
    const rim = exactly(circlePath(0.5), by);
    const document = drawing(object);
    let ids = 0;
    const next = () => {
      ids += 1;
      return `id-${ids}`;
    };
    const { document: read } = readXs(documentXs(document, "O", 0, next).bytes);
    const [back] = Object.values(read.objects) as [DrawObject];
    assert.ok(farthest(rim, placed(back)) <= OFF + 0.001);
    const [drawn] = importDxf(documentDxf(document).dxf).shapes;
    assert.ok(drawn);
    const box = outlineBox({
      ...drawn,
      id: "back",
      process: null,
    } as DrawObject);
    assert.ok(box);
    assert.ok(
      Math.abs(box.width - 40) < 0.04 && Math.abs(box.height - 40) < 0.04,
    );
    // The outline is measured by the same lines, as finely.
    const own = outlineBox(object);
    assert.ok(
      own && Math.abs(own.x - 80) < 1e-6 && Math.abs(own.width - 40) < 1e-6,
    );
  });
});
