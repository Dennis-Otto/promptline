import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { polylines } from "../src/shared/document/dxf.ts";
import type { DrawObject, Matrix } from "../src/shared/document/model.ts";
import { tabbedPolylines } from "../src/shared/document/tabs.ts";
import { xsOutline } from "../src/shared/document/xs-path.ts";

const shape = (own: object, transform: Matrix = [1, 0, 0, 1, 0, 0]) =>
  ({
    id: "shape",
    name: "Shape",
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    transform,
    ...own,
  }) as DrawObject;

/** The points of path data where it lies on the artboard, as DXF draws it in short lines. */
const pointsAt = (d: string, x: number, y: number) =>
  (polylines(shape({ kind: "path", d })) ?? []).map(({ points }) =>
    points.map(([px, py]) => [px + x, py + y] as const),
  );

describe("the outline of an object for xTool Studio", () => {
  it("has a circle as eight curves on it, to a thousandth of a mm, not as thousands of lines", () => {
    const made = xsOutline(
      shape(
        { kind: "ellipse", radiusX: 145.75, radiusY: 145.75 },
        [1, 0, 0, 1, 200, 160],
      ),
    );
    assert.ok(made);
    assert.ok(made.d.length < 500, `${made.d.length} characters`);
    assert.equal(made.d.match(/C/g)?.length, 8);
    assert.match(made.d, /^M291\.5 145\.75 C.* Z$/);
    assert.deepEqual([made.closed, made.parts], [true, 1]);
    const { x, y, width, height } = made.box;
    for (const [is, should] of [
      [x, 54.25],
      [y, 14.25],
      [width, 291.5],
      [height, 291.5],
    ] as const) {
      assert.ok(Math.abs(is - should) < 1e-9, `${is} for ${should}`);
    }
    for (const [px, py] of pointsAt(made.d, x, y).flat()) {
      assert.ok(Math.abs(Math.hypot(px - 200, py - 160) - 145.75) < 0.001);
    }
  });

  it("has round corners as curves, and joins those that leave no line between them", () => {
    const rect = { kind: "rect", width: 40, height: 20, cornerRadius: 5 };
    const round = xsOutline(shape(rect));
    assert.deepEqual(round?.box, { x: 0, y: 0, width: 40, height: 20 });
    assert.equal(round?.d.match(/C/g)?.length, 8);
    assert.equal(round?.d.match(/L/g)?.length, 3);
    assert.match(round?.d as string, /^M0 5 C.* Z$/);
    // A slot: its short sides are all arc, its long ones lines.
    const slot = xsOutline(shape({ ...rect, cornerRadius: 30 }));
    assert.equal(slot?.d.match(/L/g)?.length, 2);
    assert.equal(
      xsOutline(shape({ ...rect, cornerRadius: 0 }))?.d,
      "M0 0 L40 0 L40 20 L0 20 Z",
    );
  });

  it("keeps the curves of a path where they lie, turned and larger, from the corner of its true box", () => {
    // An arch from 0 to 30 whose top, a third of the way below its handles, sets the box,
    // an open wave and a drop that one curve closes on its only point.
    const d =
      "M0 0 C0 -20 30 -20 30 0 Z M0 10 Q10 0 20 10 T40 10 M50 0 C70 20 30 20 50 0 Z";
    const plain = xsOutline(shape({ kind: "path", d }));
    assert.ok(plain);
    assert.equal(plain.box.y, -15);
    assert.ok(plain.box.x === 0 && plain.box.width > 55);
    assert.deepEqual([plain.closed, plain.parts], [false, 3]);
    assert.match(plain.d, /^M0 15 C0 -5 30 -5 30 15 Z M0 25 C/);
    const turned = xsOutline(shape({ kind: "path", d }, [0, 2, -2, 0, 90, 5]));
    assert.ok(turned);
    const from = pointsAt(plain.d, plain.box.x, plain.box.y).flat();
    const to = pointsAt(turned.d, turned.box.x, turned.box.y).flat();
    assert.equal(turned.d.length > 0 && from.length > 0, true);
    // Each point of the one lies on the other, turned by a quarter and twice as large.
    for (const [x, y] of from) {
      const near = Math.min(
        ...to.map(([tx, ty]) =>
          Math.hypot(tx - (90 - 2 * y), ty - (5 + 2 * x)),
        ),
      );
      assert.ok(near < 0.2, `${x}, ${y} lies ${near} mm off`);
    }
  });

  it("has the gaps of holding tabs, and the curves of a shape too small for them", () => {
    const circle = { kind: "ellipse", radiusX: 10, radiusY: 10 };
    const tabbed = xsOutline(
      shape({ ...circle, tabs: { count: 4, width: 2 } }),
    );
    assert.deepEqual([tabbed?.closed, tabbed?.parts], [false, 4]);
    // Two curves in each of the four, about the point of the circle between its gaps.
    assert.equal(tabbed?.d.match(/C/g)?.length, 8);
    assert.doesNotMatch(tabbed?.d as string, /[LZ]/);
    const small = xsOutline(
      shape({ ...circle, tabs: { count: 4, width: 40 } }),
    );
    assert.equal(small?.d.match(/C/g)?.length, 8);
  });

  it("leaves the gaps where the canvas shows them, round any shape, a hole and an open line as they are", () => {
    const tabs = { count: 3, width: 2 };
    const arch = "M0 0 C0 -20 30 -20 30 0 L30 25 L0 25 Z";
    const drop = "M0 0 C40 40 -40 40 0 0 Z";
    for (const own of [
      { kind: "ellipse", radiusX: 30, radiusY: 12 },
      { kind: "rect", width: 40, height: 20, cornerRadius: 0 },
      { kind: "rect", width: 40, height: 20, cornerRadius: 5 },
      { kind: "rect", width: 40, height: 20, cornerRadius: 30 },
      { kind: "path", d: arch },
      { kind: "path", d: drop },
      {
        kind: "path",
        d: `${arch} M10 5 L12 5 L12 7 Z M40 0 C50 10 60 -10 70 0`,
      },
    ]) {
      const object = shape({ ...own, tabs });
      const made = xsOutline(object);
      assert.ok(made);
      const shown = (tabbedPolylines(object, tabs) ?? []).map(
        ({ points }) => points,
      );
      const { x, y } = made.box;
      const cut = pointsAt(made.d, x, y);
      assert.equal(cut.length, shown.length, JSON.stringify(own));
      shown.forEach((points, part) => {
        for (const end of [0, -1]) {
          const [is, should] = [cut[part]?.at(end), points.at(end)];
          assert.ok(is && should);
          const off = Math.hypot(is[0] - should[0], is[1] - should[1]);
          assert.ok(off < 0.1, `${JSON.stringify(own)}: ${off} mm off`);
        }
      });
    }
  });

  it("is short with tabs too, however large the circle is", () => {
    const made = xsOutline(
      shape({
        kind: "ellipse",
        radiusX: 145.75,
        radiusY: 145.75,
        tabs: { count: 8, width: 1 },
      }),
    );
    assert.ok((made?.d.length ?? 0) > 0 && (made?.d.length ?? 0) < 1200);
    for (const [px, py] of pointsAt(
      made?.d as string,
      made?.box.x as number,
      made?.box.y as number,
    ).flat()) {
      assert.ok(Math.abs(Math.hypot(px, py) - 145.75) < 0.001);
    }
  });

  it("is none for a picture, a text without its outline, a point alone and data that is no path", () => {
    for (const own of [
      { kind: "image", width: 10, height: 10 },
      { kind: "image", width: 10, height: 10, tabs: { count: 2, width: 1 } },
      { kind: "text", text: "A" },
      { kind: "path", d: "M5 5" },
      { kind: "path", d: "M5 5 L5 5 Z" },
      { kind: "path", d: "no path" },
    ]) {
      assert.equal(xsOutline(shape(own)), null);
    }
  });
});
