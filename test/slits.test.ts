import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkDocument } from "../src/shared/document/check.ts";
import type { Line } from "../src/shared/document/fabrication.ts";
import {
  createDocument,
  type Document,
  type Layer,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { leftOpen } from "../src/shared/document/slits.ts";
import {
  cleanMesh,
  facesOf,
  orientMesh,
} from "../src/shared/papercraft/mesh.ts";
import { NET_DEFAULTS, netOf } from "../src/shared/papercraft/net.ts";
import {
  type PaperOptions,
  paperEdit,
  sheetArtboard,
} from "../src/shared/papercraft/paper.ts";
import { shapeMesh } from "../src/shared/papercraft/shapes.ts";
import { unfold } from "../src/shared/papercraft/unfold.ts";
import { design, layer, path } from "./solid-geometry-fixtures.ts";

const open = (...points: Point[]): Line => ({
  id: points.map((point) => point.join(" ")).join(","),
  points,
  closed: false,
});
const SQUARE: Line = {
  id: "square",
  points: [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ],
  closed: true,
};
const HOLE: Line = {
  id: "hole",
  points: [
    [60, 60],
    [90, 60],
    [90, 90],
    [60, 90],
  ],
  closed: true,
};

describe("the slits of a part", () => {
  it("are straight lines in its material, alone or going on from its corner", () => {
    for (const lines of [
      // From the edge into the part, across it, and between its edges.
      [open([0, 0], [30, 30])],
      [open([50, 0], [50, 20])],
      [open([20, 50], [40, 50])],
      // Two in turn from a corner, and the dashes of a fold.
      [open([0, 0], [30, 30]), open([30, 30], [30, 50])],
      [open([10, 50], [15, 50]), open([20, 50], [25, 50])],
    ]) {
      assert.deepEqual(leftOpen(lines, [SQUARE, HOLE]), []);
    }
  });

  it("are no lines that bend, lie outside or in a hole, go round a place, or have no part", () => {
    for (const lines of [
      [open([20, 20], [40, 20], [40, 40])],
      [open([120, 20], [140, 20])],
      [open([70, 70], [80, 70])],
      // A lone point, as a pen left it.
      [open([20, 20])],
      // The sides of a hole that never got joined, and one that lacks a side.
      [
        open([20, 20], [40, 20]),
        open([40, 40], [40, 20]),
        open([40, 40], [20, 20]),
      ],
      [open([20, 20], [40, 20]), open([40, 20], [40, 40])],
    ]) {
      assert.deepEqual(
        new Set(leftOpen(lines, [SQUARE, HOLE])),
        new Set(lines),
      );
    }
    const slit = open([20, 50], [40, 50]);
    assert.deepEqual(leftOpen([slit], []), [slit]);
    assert.deepEqual(leftOpen([], [SQUARE]), []);
  });
});

describe("the check of cuts left open", () => {
  const found = (document: Document) =>
    checkDocument(document)
      .filter((finding) => finding.kind === "open-cut")
      .flatMap((finding) => finding.places);
  const cut = (...ds: string[]) =>
    design([
      [
        layer("cut", "cut"),
        ds.map((d, at) => path(`p${at}`, d, { name: `P ${at}` })),
      ],
    ]);

  it("leaves out the slits of a part, of its own path or of its group", () => {
    const square = "M10 10H110V110H10Z";
    assert.deepEqual(found(cut(`${square}M10 10L40 40`)), []);
    // A line of no group may be one that was meant to close, or to be scored.
    assert.equal(found(cut(square, "M30 50H60")).length, 1);
    const grouped = applyAll(cut(square, "M30 50H60"), [
      { type: "add-group", group: { id: "g", name: "Part" } },
      { type: "update-object", id: "p0", patch: { group: "g" } },
      { type: "update-object", id: "p1", patch: { group: "g" } },
    ]).document;
    assert.deepEqual(found(grouped), []);
  });

  it("names an object once, where its first line that stays open ends", () => {
    assert.deepEqual(
      found(
        cut(
          "M10 10H110V110H10ZM10 10L40 40M50 60L70 60L70 80M60 20L80 20L80 30",
        ),
      ),
      [{ key: "open-cut:p0", ids: ["p0"], x: 70, y: 80 }],
    );
  });

  it("finds nothing in the paper that Promptline makes for the C1", () => {
    const solid = facesOf(
      orientMesh(
        cleanMesh(
          shapeMesh({ kind: "box", width: 40, depth: 30, height: 20 }),
          1e-6,
        ),
      ),
      1e-6,
    );
    const room = { width: 280, height: 280 };
    const net = netOf(solid, unfold(solid), NET_DEFAULTS);
    for (const folds of ["score", "perforate"] as const) {
      for (const print of ["colors", "none"] as const) {
        const options: PaperOptions = {
          machine: "c1",
          sheet: "mat",
          folds,
          print,
          color: "#74c0fc",
        };
        const sheet = createDocument(sheetArtboard("c1", "mat"));
        const { operations } = paperEdit(sheet, solid, net, {
          ...options,
          title: "Box",
          at: [10, 10],
          room,
        });
        const { document } = applyAll(sheet, operations);
        assert.deepEqual(checkDocument(document), [], `${folds} ${print}`);
        // The outline has slits between its tabs, which are what this is about.
        const outline = Object.values(document.objects).find(
          (object) => object.name === "Box outline",
        ) as { d: string };
        assert.ok(outline.d.lastIndexOf("M") > outline.d.indexOf("Z"));
        assert.ok(
          document.layers.some((each: Layer) => each.process === "cut"),
        );
      }
    }
  });
});
