import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fieldEdit, pointHtml } from "../src/renderer/inspector.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import type { Draft } from "../src/renderer/tools/pen.ts";
import {
  arcCurves,
  convertEdit,
  dragPoint,
  insertPoint,
  parsePath,
  pointAt,
  pointsEdit,
  removePoint,
  shapePath,
  toggleSmooth,
  toLocal,
  toPathData,
  toWorld,
} from "../src/renderer/tools/points.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
const square: Draft[] = [
  {
    closed: true,
    anchors: [
      { at: [0, 0] },
      { at: [10, 0] },
      { at: [10, 10] },
      { at: [0, 10] },
    ],
  },
];
const round = (value: number) => Math.round(value * 1000) / 1000 + 0;

describe("the points of path data", () => {
  it("reads lines, curves and closes, absolute and relative, and writes them back", () => {
    const parts = parsePath(
      "M0 0 L10 0 l0 10 H0 v-5 Z m20 0 c1 1 2 2 3 3 s4 4 5 5",
    );
    assert.deepEqual(parts, [
      {
        closed: true,
        anchors: [
          { at: [0, 0] },
          { at: [10, 0] },
          { at: [10, 10] },
          { at: [0, 10] },
          { at: [0, 5] },
        ],
      },
      {
        closed: false,
        anchors: [
          { at: [20, 0], out: [21, 1] },
          { at: [23, 3], in: [22, 2], out: [24, 4] },
          { at: [28, 8], in: [27, 7] },
        ],
      },
    ]);
    assert.equal(
      toPathData(parts ?? []),
      "M 0 0 L 10 0 L 10 10 L 0 10 L 0 5 Z M 20 0 C 21 1 22 2 23 3 C 24 4 27 7 28 8",
    );
    // More pairs after a move are lines.
    assert.deepEqual(parsePath("m1 1 2 2")?.[0]?.anchors, [
      { at: [1, 1] },
      { at: [3, 3] },
    ]);
  });

  it("makes quadratic curves cubic ones of the same shape", () => {
    const [part] = parsePath("M0 0 Q3 3 6 0 T12 0") ?? [];
    assert.deepEqual(
      part?.anchors.map((anchor) => anchor.at),
      [
        [0, 0],
        [6, 0],
        [12, 0],
      ],
    );
    assert.deepEqual(part?.anchors[0]?.out, [2, 2]);
    assert.deepEqual(part?.anchors[1]?.in, [4, 2]);
    // T mirrors the control point of the curve before it.
    assert.deepEqual(part?.anchors[1]?.out, [8, -2]);
    const lone = parsePath("M0 0 T6 0")?.[0]?.anchors[0]?.out;
    assert.deepEqual(lone, [0, 0]);
    const plain = parsePath("M0 0 S2 2 4 0")?.[0]?.anchors[0]?.out;
    assert.deepEqual(plain, [0, 0]);
  });

  it("makes arcs cubic curves, a quarter turn each, through their ends", () => {
    const [part] = parsePath("M10 0 A10 10 0 0 1 -10 0") ?? [];
    assert.equal(part?.anchors.length, 3);
    assert.deepEqual(part?.anchors.at(-1)?.at, [-10, 0]);
    assert.deepEqual(part?.anchors[1]?.at.map(round), [0, 10]);
    // The other way round, and too small radii, which grow to reach.
    const back = parsePath("M10 0 A10 10 0 0 0 -10 0")?.[0]?.anchors[1]?.at.map(
      round,
    );
    assert.deepEqual(back, [0, -10]);
    const small = arcCurves([0, 0], [1, 1], 0, false, true, [10, 0]);
    assert.deepEqual(small.at(-1)?.[2], [10, 0]);
    const large = arcCurves([0, 0], [10, 10], 30, true, false, [10, 0]);
    assert.ok(large.length >= 3);
    assert.deepEqual(arcCurves([0, 0], [0, 5], 0, false, false, [4, 0]), [
      [
        [0, 0],
        [4, 0],
        [4, 0],
      ],
    ]);
    // A closed curve whose end lies on its start keeps one point there.
    const circle = parsePath("M10 0 A10 10 0 1 1 -10 0 A10 10 0 1 1 10 0 Z");
    assert.equal(circle?.[0]?.anchors.length, 4);
    assert.ok(circle?.[0]?.anchors[0]?.in);
    // The flags of an arc may stand together, and the end may follow them, as Lucide
    // writes them.
    const packed = parsePath("M4 2 a2 2 0 00-2 2 A2 2 0 01.5 6 l1 1")?.[0];
    assert.deepEqual(
      packed?.anchors.map((anchor) => anchor.at.map(round).join(" ")),
      ["4 2", "2 4", "0.5 6", "1.5 7"],
    );
  });

  it("refuses data that isn't a path", () => {
    for (const broken of ["L1 1", "M1", "M0 0 X1 1", "1 1", "M0 0 Z 1 1"]) {
      assert.equal(parsePath(broken), null, broken);
    }
    assert.deepEqual(parsePath(""), []);
  });
});

describe("rectangles and ellipses as paths", () => {
  it("draws their outlines as points, corners round where they are", () => {
    const frame = welcome.objects.frame as DrawObject;
    const rounded = parsePath(shapePath(frame) ?? "")?.[0];
    assert.equal(rounded?.anchors.length, 8);
    assert.equal(rounded?.closed, true);
    const sharp = shapePath({ ...frame, cornerRadius: 0 } as DrawObject);
    assert.equal(sharp, "M 0 0 L 260 0 L 260 160 L 0 160 Z");
    const circle = parsePath(
      shapePath(welcome.objects.circle as DrawObject) ?? "",
    );
    assert.deepEqual(
      circle?.[0]?.anchors.map((anchor) => anchor.at),
      [
        [40, 0],
        [0, 40],
        [-40, 0],
        [0, -40],
      ],
    );
    assert.equal(shapePath(welcome.objects.star as DrawObject), null);
  });

  it("becomes a path in its place, with its id, name, style and transform", () => {
    const edit = convertEdit(welcome, "circle");
    assert.equal(edit?.label, "Convert Circle to a path");
    const converted = applyAll(welcome, edit?.operations ?? []).document;
    const circle = converted.objects.circle;
    assert.equal(circle?.kind, "path");
    assert.deepEqual(circle?.transform, welcome.objects.circle?.transform);
    assert.deepEqual(circle?.style, welcome.objects.circle?.style);
    assert.deepEqual(converted.layers, welcome.layers);
    assert.equal(convertEdit(welcome, "star"), null);
    assert.equal(convertEdit(welcome, "nope"), null);
  });
});

describe("editing the points", () => {
  it("finds a point, or a handle of the selected one first", () => {
    const parts = toggleSmooth(square, { part: 0, index: 1, what: "at" });
    assert.deepEqual(pointAt(parts, [10.2, 0.1], 0.5, null), {
      part: 0,
      index: 1,
      what: "at",
    });
    const handle = parts[0]?.anchors[1]?.out as [number, number];
    assert.deepEqual(
      pointAt(parts, handle, 0.5, { part: 0, index: 1, what: "at" }),
      { part: 0, index: 1, what: "out" },
    );
    assert.equal(pointAt(parts, [5, 5], 0.5, null), null);
  });

  it("drags a point with its handles, and a handle mirrored unless free", () => {
    const parts = toggleSmooth(square, { part: 0, index: 1, what: "at" });
    const anchor = parts[0]?.anchors[1];
    assert.ok(anchor?.in && anchor.out);
    const moved = dragPoint(
      parts,
      { part: 0, index: 1, what: "at" },
      [12, 2],
      false,
    );
    assert.deepEqual(moved[0]?.anchors[1]?.at, [12, 2]);
    assert.deepEqual(moved[0]?.anchors[1]?.in, [
      anchor.in[0] + 2,
      anchor.in[1] + 2,
    ]);
    const mirrored = dragPoint(
      parts,
      { part: 0, index: 1, what: "out" },
      [10, 5],
      false,
    );
    const inLength = Math.hypot(anchor.in[0] - 10, anchor.in[1]);
    assert.deepEqual(mirrored[0]?.anchors[1]?.out, [10, 5]);
    assert.deepEqual(mirrored[0]?.anchors[1]?.in?.map(round), [
      10,
      round(-inLength),
    ]);
    const free = dragPoint(
      parts,
      { part: 0, index: 1, what: "in" },
      [8, 0],
      true,
    );
    assert.deepEqual(free[0]?.anchors[1]?.out, anchor.out);
    // A corner moves alone; a handle without another stays alone.
    assert.deepEqual(
      dragPoint(square, { part: 0, index: 0, what: "at" }, [1, 1], false)[0]
        ?.anchors[0],
      { at: [1, 1] },
    );
    const single: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0], out: [1, 0] }, { at: [5, 0] }] },
    ];
    assert.deepEqual(
      dragPoint(single, { part: 0, index: 0, what: "out" }, [2, 2], false)[0]
        ?.anchors[0],
      { at: [0, 0], out: [2, 2] },
    );
    // A handle on its point mirrors along nothing, and keeps the other's length.
    assert.ok(
      dragPoint(parts, { part: 0, index: 1, what: "out" }, [10, 0], false)[0]
        ?.anchors[1]?.in,
    );
  });

  it("makes a corner a curve along its neighbours, and a curve a corner", () => {
    const smooth = toggleSmooth(square, { part: 0, index: 1, what: "at" });
    const anchor = smooth[0]?.anchors[1];
    assert.deepEqual(anchor?.in?.map(round), [7.643, -2.357]);
    assert.deepEqual(anchor?.out?.map(round), [12.357, 2.357]);
    assert.deepEqual(
      toggleSmooth(smooth, { part: 0, index: 1, what: "at" }),
      square,
    );
    // At the end of an open part, the point itself stands for the missing neighbour.
    const open: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0] }, { at: [3, 4] }] },
    ];
    const end = toggleSmooth(open, { part: 0, index: 1, what: "at" })[0]
      ?.anchors[1];
    assert.ok(end?.in && end.out);
    const same: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0] }, { at: [0, 0] }] },
    ];
    assert.ok(
      toggleSmooth(same, { part: 0, index: 0, what: "at" })[0]?.anchors[0]?.out,
    );
  });

  it("removes a point while two stay, and adds one where a segment is near", () => {
    assert.equal(
      removePoint(square, { part: 0, index: 0, what: "at" })?.[0]?.anchors
        .length,
      3,
    );
    const line: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0] }, { at: [10, 0] }] },
    ];
    assert.equal(removePoint(line, { part: 0, index: 0, what: "at" }), null);
    const added = insertPoint(square, [5, 0.1], 0.5);
    assert.deepEqual(added?.ref, { part: 0, index: 1, what: "at" });
    assert.deepEqual(added?.parts[0]?.anchors[1]?.at, [5, 0]);
    // On the closing segment, and on a curve, which keeps its shape.
    assert.equal(insertPoint(square, [0, 5], 0.5)?.ref.index, 4);
    const curved = toggleSmooth(square, { part: 0, index: 1, what: "at" });
    const split = insertPoint(curved, [10.9, 1.5], 1);
    assert.ok(split?.parts[0]?.anchors[2]?.in && split.parts[0].anchors[2].out);
    assert.equal(insertPoint(square, [5, 5], 0.5), null);
  });

  it("adds the point where a side was clicked, all along a side of any length", () => {
    const plate: Draft[] = [
      {
        closed: true,
        anchors: [
          { at: [0, 0] },
          { at: [300, 0] },
          { at: [300, 20] },
          { at: [0, 20] },
        ],
      },
    ];
    for (let x = 1; x < 300; x += 7.3) {
      const added = insertPoint(plate, [x, 0.2], 0.3);
      const [px = Number.NaN, py] = added?.parts[0]?.anchors[1]?.at ?? [];
      assert.ok(Math.abs(px - x) < 1e-9, `${x} became ${px}`);
      assert.equal(py, 0);
    }
    // Beyond an end, the point stays on the side, beside the end; and a side of no
    // length takes it at its place.
    const line: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0] }, { at: [300, 0] }] },
    ];
    const [end = Number.NaN] =
      insertPoint(line, [300.1, -0.1], 1)?.parts[0]?.anchors[1]?.at ?? [];
    assert.ok(end > 299 && end < 300);
    const flat: Draft[] = [
      { closed: false, anchors: [{ at: [5, 5] }, { at: [5, 5] }] },
    ];
    assert.deepEqual(insertPoint(flat, [5, 5.1], 1)?.parts[0]?.anchors[1], {
      at: [5, 5],
    });
    // On a curve too, nearer than the places that it is first sought at.
    const round: Draft[] = [
      {
        closed: false,
        anchors: [
          { at: [-300, 0], out: [-300, 165.7] },
          { at: [0, 300], in: [-165.7, 300] },
        ],
      },
    ];
    for (const degrees of [100.7, 121.3, 145, 178.9]) {
      const angle = (degrees * Math.PI) / 180;
      const place = [300 * Math.cos(angle), 300 * Math.sin(angle)] as const;
      const [x = 0, y = 0] =
        insertPoint(round, place, 0.2)?.parts[0]?.anchors[1]?.at ?? [];
      assert.ok(Math.hypot(x - place[0], y - place[1]) < 0.1, `${degrees}`);
    }
    // A curve with a handle at one end alone, at its middle.
    for (const [from, to] of [
      [{ at: [0, 0], out: [0, 4] }, { at: [8, 0] }],
      [{ at: [0, 0] }, { at: [8, 0], in: [8, 4] }],
    ] as const) {
      const bent = insertPoint(
        [{ closed: false, anchors: [from, to] }],
        [4, 1.5],
        0.5,
      );
      assert.ok(bent?.parts[0]?.anchors[1]?.in);
    }
  });

  it("gives the path its points in one step, and nothing where they stay", () => {
    const converted = applyAll(
      welcome,
      convertEdit(welcome, "frame")?.operations ?? [],
    ).document;
    const parts = parsePath((converted.objects.frame as { d: string }).d) ?? [];
    const moved = dragPoint(
      parts,
      { part: 0, index: 0, what: "at" },
      [0, 0],
      false,
    );
    const edit = pointsEdit(converted, "frame", moved, "Move a point");
    assert.equal(edit?.label, "Move a point");
    assert.equal(pointsEdit(converted, "frame", parts, "x"), null);
    assert.equal(pointsEdit(welcome, "circle", parts, "x"), null);
    assert.equal(pointsEdit(converted, "frame", [], "x"), null);
  });

  it("works on paths of several parts, open ones, and lines closed by hand", () => {
    const parts = parsePath("M0 0 h5 V5 M10 10 L20 10 L10 10 Z") ?? [];
    assert.deepEqual(
      parts[0]?.anchors.map((anchor) => anchor.at),
      [
        [0, 0],
        [5, 0],
        [5, 5],
      ],
    );
    // The line back to the start closes the part on its first point.
    assert.deepEqual(parts[1]?.anchors, [{ at: [10, 10] }, { at: [20, 10] }]);
    const second = { part: 1, index: 1, what: "at" } as const;
    assert.deepEqual(dragPoint(parts, second, [21, 10], false)[0], parts[0]);
    assert.deepEqual(
      removePoint(parts, { part: 0, index: 2, what: "at" })?.[1],
      parts[1],
    );
    // An open part has no segment back to its start.
    assert.equal(insertPoint(parts, [0, 2.5], 0.5), null);
    const added = insertPoint(parts, [15, 10], 0.5);
    assert.deepEqual(added?.ref, { part: 1, index: 1, what: "at" });
    assert.deepEqual(added?.parts[0], parts[0]);
    // A curve with a handle at its end only.
    const ended: Draft[] = [
      { closed: false, anchors: [{ at: [0, 0] }, { at: [10, 0], in: [8, 4] }] },
    ];
    assert.ok(insertPoint(ended, [5, 1.5], 1));
    // A selection that is gone has no handles to find.
    assert.equal(
      pointAt(square, [0, 0], 0.5, { part: 3, index: 0, what: "at" })?.index,
      0,
    );
  });

  it("maps points between the artboard and a transform", () => {
    assert.deepEqual(toWorld([0, 1, -1, 0, 10, 0], [1, 0]), [10, 1]);
    assert.deepEqual(toLocal([0, 1, -1, 0, 10, 0], [10, 1]), [1, 0]);
    assert.equal(toLocal([0, 0, 0, 0, 0, 0], [1, 1]), null);
  });

  it("shows the place of the selected point in the inspector, which the page sets", () => {
    const html = pointHtml([12.345, 6], "Star", "de");
    assert.match(
      html,
      /<header class="inspect-head point"><strong>Punkt<\/strong><span>Star<\/span>/,
    );
    assert.match(html, /<input name="pointX" value="12,35"/);
    assert.match(html, /<input name="pointY" value="6"/);
    assert.equal(
      fieldEdit(welcome, ["star"], "pointX", "3", () => [0, 0, 1, 1]),
      null,
    );
  });

  it("offers Edit Points in the context menu for one shape", () => {
    const labels = contextMenu({
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
      editable: true,
    }).map((item) => ("separator" in item ? "—" : item.label));
    assert.ok(labels.includes("Edit Points"));
  });
});
