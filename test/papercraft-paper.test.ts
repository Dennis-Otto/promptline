import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  cleanMesh,
  facesOf,
  type Mesh,
  orientMesh,
  type Solid,
} from "../src/shared/papercraft/mesh.ts";
import {
  MOST_UNASKED,
  scaledSolid,
  unfoldModel,
} from "../src/shared/papercraft/model.ts";
import {
  NET_DEFAULTS,
  type NetPiece,
  netOf,
} from "../src/shared/papercraft/net.ts";
import {
  DEFAULT_SHEETS,
  dashes,
  faceColor,
  labelLines,
  laidOut,
  PAPER_COLORS,
  PAPER_NAMES,
  type PaperOptions,
  paperEdit,
  paperProblem,
  piecePicture,
  shaded,
  sheetArtboard,
} from "../src/shared/papercraft/paper.ts";
import { fits, type Point } from "../src/shared/papercraft/plane.ts";
import { shapeMesh } from "../src/shared/papercraft/shapes.ts";
import { unfold } from "../src/shared/papercraft/unfold.ts";
import type { Pixels } from "../src/shared/png.ts";

function solidOf(mesh: Mesh): Solid {
  return facesOf(orientMesh(cleanMesh(mesh, 1e-6)), 1e-6);
}

const OPTIONS: PaperOptions = {
  machine: "c1",
  sheet: "mat",
  folds: "score",
  print: "none",
  color: "#74c0fc",
};

/** A box whose six sides each show a quarter of a picture of four colours. */
function texturedBox(): Mesh {
  const box = shapeMesh({ kind: "box", width: 20, depth: 20, height: 20 });
  return {
    ...box,
    textures: ["box.png"],
    triangles: box.triangles.map((triangle, at) => ({
      ...triangle,
      texture: 0,
      // Places past the picture's edge wrap round.
      uv:
        at % 2 === 0
          ? ([
              [0, 0],
              [1.5, 0],
              [1.5, 1],
            ] as const)
          : ([
              [0, 0],
              [1.5, 1],
              [-0.25, 1],
            ] as const),
    })),
  };
}

/** A picture of 2 × 2 pixels, red, green, blue and white. */
const PICTURE: Pixels = {
  width: 2,
  height: 2,
  rgba: new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
  ]),
};

function objectsOf(document: Document): DrawObject[] {
  return document.layers.flatMap((layer) =>
    layer.objects.map((id) => document.objects[id] as DrawObject),
  );
}

describe("the options of the paper", () => {
  it("refuses what a machine can't make", () => {
    assert.equal(paperProblem(OPTIONS), null);
    assert.match(
      paperProblem({ ...OPTIONS, machine: "x1" }) as string,
      /mat is the C1/,
    );
    assert.match(
      paperProblem({
        ...OPTIONS,
        machine: "x1",
        sheet: "a4",
        print: "colors",
      }) as string,
      /doesn't print/,
    );
    assert.match(
      paperProblem({
        ...OPTIONS,
        machine: "o1",
        sheet: "a4",
        folds: "perforate",
      }) as string,
      /perforate/,
    );
    assert.match(
      paperProblem({ ...OPTIONS, color: "blue" }) as string,
      /#rrggbb/,
    );
    assert.deepEqual(DEFAULT_SHEETS, { c1: "mat", x1: "a4", o1: "a4" });
  });

  it("makes the sheets upright, across on the X1", () => {
    assert.deepEqual(sheetArtboard("c1", "mat"), {
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    assert.deepEqual(sheetArtboard("o1", "a4"), {
      width: 210,
      height: 297,
      machine: "o1",
    });
    assert.deepEqual(sheetArtboard("o1", "letter"), {
      width: 215.9,
      height: 279.4,
      machine: "o1",
    });
    assert.deepEqual(sheetArtboard("x1", "a3"), {
      width: 420,
      height: 297,
      machine: "x1",
    });
  });
});

describe("the lines of the paper", () => {
  it("cuts a fold in dashes, both ends alike, without crumbs", () => {
    const cuts = dashes([0, 0], [10, 0], [3, 1.5]);
    assert.ok(cuts.length >= 2);
    assert.ok(cuts.every(([a, b]) => b[0] - a[0] > 0.2));
    const first = cuts[0] as [Point, Point];
    const last = cuts[cuts.length - 1] as [Point, Point];
    assert.ok(Math.abs(first[0][0] - (10 - last[1][0])) < 1e-9);
    assert.equal(dashes([0, 0], [0.1, 0], [3, 1.5]).length, 0);
  });

  it("writes a number in strokes of the single line font", () => {
    const lines = labelLines({
      text: "17",
      at: [10, 10],
      up: [0, 1],
      height: 3,
    });
    assert.ok(lines.length >= 2);
    const ys = lines.flat().map(([, y]) => y);
    assert.ok(Math.max(...ys) - Math.min(...ys) <= 3.01);
  });

  it("shades a colour and colours the faces by where they face", () => {
    assert.equal(shaded("#808080", 0), "#808080");
    assert.equal(shaded("#000000", 1), "#ffffff");
    assert.equal(shaded("#ffffff", -1), "#000000");
    const box = solidOf(shapeMesh({ kind: "box" }));
    const colours = new Set(
      box.faces.map((_, at) => faceColor(box, at, "#74c0fc")),
    );
    assert.ok(colours.size >= 3);
    const red = solidOf({
      ...shapeMesh({ kind: "box" }),
      triangles: shapeMesh({ kind: "box" }).triangles.map((triangle) => ({
        ...triangle,
        color: "#ff0000",
      })),
    });
    assert.equal(faceColor(red, 0, "#74c0fc"), "#ff0000");
  });
});

describe("a piece laid onto a sheet", () => {
  it("turns a piece to fit, else leaves it as it is", () => {
    const piece = {
      outline: [
        [
          [0, 0],
          [100, 100],
          [95, 105],
          [-5, 5],
        ],
      ],
    } as unknown as NetPiece;
    const turned = laidOut(piece, { width: 150, height: 20 });
    assert.ok(turned.width <= 150 && turned.height <= 20);
    const kept = laidOut(piece, { width: 10, height: 10 });
    assert.ok(Math.abs(kept.width - 105) < 1e-9);
    assert.deepEqual(kept.map([-5, 5]), [0, 100]);
  });
});

describe("the picture of a piece", () => {
  it("prints the model's picture onto its faces, as far as they reach", () => {
    const solid = solidOf(texturedBox());
    const unfolded = unfold(solid);
    const net = netOf(solid, unfolded, NET_DEFAULTS);
    const piece = net.pieces[0] as NetPiece;
    const laid = laidOut(piece, { width: 300, height: 300 });
    const picture = piecePicture(solid, piece, laid, [PICTURE]);
    assert.ok(picture);
    assert.ok(Math.abs(picture.width - laid.width) < 0.2);
    const colours = new Set<string>();
    for (let at = 0; at < picture.pixels.rgba.length; at += 4) {
      colours.add(picture.pixels.rgba.slice(at, at + 4).join(","));
    }
    // The four colours, and the paper where no face is.
    assert.ok(colours.has("255,0,0,255"));
    assert.ok(colours.has("0,0,255,255"));
    assert.ok(colours.has("0,0,0,0"));
    // No picture to show: none; the picture no file gave: none.
    assert.equal(piecePicture(solid, piece, laid, [null]), null);
    const plain = solidOf(shapeMesh({ kind: "box" }));
    const plainNet = netOf(plain, unfold(plain), NET_DEFAULTS);
    assert.equal(
      piecePicture(plain, plainNet.pieces[0] as NetPiece, laid, [PICTURE]),
      null,
    );
  });

  it("keeps a picture of a large piece within its most pixels, and skips a triangle without area", () => {
    const solid = solidOf(texturedBox());
    const net = netOf(solid, unfold(solid), NET_DEFAULTS);
    const piece = net.pieces[0] as NetPiece;
    const laid = { ...laidOut(piece, { width: 300, height: 300 }) };
    const huge = piecePicture(
      solid,
      piece,
      { ...laid, width: 1000, height: 500 },
      [PICTURE],
    );
    assert.equal(huge?.pixels.width, 4096);
    // Every point laid onto one: no triangle has area.
    const flat = piecePicture(
      solid,
      piece,
      { map: () => [1, 1], width: 10, height: 10 },
      [PICTURE],
    );
    assert.ok(flat);
    assert.ok(flat.pixels.rgba.every((value) => value === 0));
  });
});

describe("the paper as objects of the drawing", () => {
  const solid = solidOf(
    shapeMesh({ kind: "box", width: 30, depth: 30, height: 30 }),
  );
  const net = netOf(solid, unfold(solid), NET_DEFAULTS);
  const room = { width: 290, height: 290 };

  it("cuts, scores and numbers each piece on the C1, in colours of its own", () => {
    const document = createDocument({
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    const edit = paperEdit(document, solid, net, {
      ...OPTIONS,
      title: "Box",
      at: [5, 5],
      room,
    });
    const made = applyAll(document, edit.operations).document;
    const processes = made.layers.map((layer) => layer.process);
    assert.deepEqual(processes, ["none", "cut", "score", "engrave-vector"]);
    assert.equal(edit.groups.length, 1);
    assert.equal(made.groups?.[edit.groups[0] as string]?.name, "Box");
    const objects = objectsOf(made);
    assert.ok(objects.some((object) => object.name === "Box outline"));
    assert.ok(
      objects.some(
        (object) =>
          object.name === "Box mountain folds" &&
          object.style.stroke === PAPER_COLORS.mountain,
      ),
    );
    assert.ok(objects.some((object) => object.name === "Box numbers"));
    assert.equal(edit.parts[0]?.length, objects.length);
    // The C1 embosses the folds (DQ_PRESS_LINE) and prints the numbers in ink.
    assert.deepEqual(
      made.layers.map((layer) => layer.c1?.tool),
      [undefined, undefined, "emboss-line", "print"],
    );
    // A layer of the pen or of the foil draws no folds and no numbers: the paper takes
    // a layer of its own, and one that embosses and one of ink where the drawing has them.
    const penned = applyAll(document, [
      {
        type: "add-layer",
        layer: {
          id: "pen",
          name: "Pen",
          visible: true,
          locked: false,
          process: "score",
          c1: { tool: "pen-line" },
          objects: [],
        },
        index: 0,
      },
      {
        type: "add-layer",
        layer: {
          id: "foil",
          name: "Foil",
          visible: true,
          locked: false,
          process: "engrave-vector",
          c1: { tool: "foil-fill" },
          objects: [],
        },
        index: 1,
      },
    ]).document;
    const beside = applyAll(
      penned,
      paperEdit(penned, solid, net, {
        ...OPTIONS,
        title: "Box",
        at: [5, 5],
        room,
      }).operations,
    ).document;
    assert.equal(beside.layers.length, made.layers.length + 2);
    const layerOf = (shown: typeof made, name: string) =>
      shown.layers.find((layer) =>
        layer.objects.some((id) => shown.objects[id]?.name === `Box ${name}`),
      );
    assert.equal(layerOf(beside, "mountain folds")?.c1?.tool, "emboss-line");
    assert.equal(layerOf(beside, "numbers")?.c1?.tool, "print");
    const again = applyAll(
      made,
      paperEdit(made, solid, net, {
        ...OPTIONS,
        title: "Box 2",
        at: [5, 5],
        room,
      }).operations,
    ).document;
    assert.equal(again.layers.length, made.layers.length);
  });

  it("prints the faces in colours or as the picture, under all else", () => {
    const document = createDocument({
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    const seen: number[] = [];
    const edit = paperEdit(
      document,
      solid,
      net,
      { ...OPTIONS, print: "colors", title: "Box", at: [0, 0], room },
      (laid, drawing) => {
        seen.push(laid);
        assert.ok(drawing.layers.length >= 4);
      },
    );
    assert.deepEqual(seen, [1]);
    const made = applyAll(document, edit.operations).document;
    assert.equal(made.layers[0]?.process, "print-and-cut");
    const prints = objectsOf(made).filter((object) =>
      object.name.startsWith("Box print"),
    );
    assert.ok(prints.length >= 3);
    assert.ok(
      prints.every((object) => object.kind === "path" && object.style.fill),
    );
    // The picture of a textured model, as an image.
    const textured = solidOf(texturedBox());
    const texturedNet = netOf(textured, unfold(textured), NET_DEFAULTS);
    const pictured = applyAll(
      document,
      paperEdit(document, textured, texturedNet, {
        ...OPTIONS,
        print: "picture",
        title: "Box",
        at: [0, 0],
        room,
        pictures: [PICTURE],
      }).operations,
    ).document;
    assert.ok(objectsOf(pictured).some((object) => object.kind === "image"));
    // A picture asked of a model without one: colours.
    const fallback = applyAll(
      document,
      paperEdit(document, solid, net, {
        ...OPTIONS,
        print: "picture",
        title: "Box",
        at: [0, 0],
        room,
      }).operations,
    ).document;
    assert.ok(objectsOf(fallback).every((object) => object.kind === "path"));
  });

  it("prints the faces without a picture in their colours, below the picture of the others", () => {
    const document = createDocument({
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    const box = texturedBox();
    // The first two sides are painted, the others show the picture.
    const mixed = solidOf({
      ...box,
      triangles: box.triangles.map((triangle, at) =>
        at < 4 ? { corners: triangle.corners, color: "#ff8800" } : triangle,
      ),
    });
    const made = applyAll(
      document,
      paperEdit(document, mixed, netOf(mixed, unfold(mixed), NET_DEFAULTS), {
        ...OPTIONS,
        print: "picture",
        title: "Box",
        at: [0, 0],
        room,
        pictures: [PICTURE],
      }).operations,
    ).document;
    const prints = objectsOf(made).filter((object) =>
      object.name.startsWith("Box print"),
    );
    assert.deepEqual(
      prints.map((object) => [object.kind, object.style.fill]),
      [
        ["path", "#ff8800"],
        ["image", null],
      ],
    );
    assert.equal(
      (prints[0] as { d: string }).d.split("M").length - 1,
      2,
      "the two painted sides alone",
    );
  });

  it("perforates on the X1 into the cut layer, and draws all as lines on the O1", () => {
    const x1 = createDocument({ width: 297, height: 210, machine: "x1" });
    const perforated = applyAll(
      x1,
      paperEdit(x1, solid, net, {
        ...OPTIONS,
        machine: "x1",
        sheet: "a4",
        folds: "perforate",
        title: "Box",
        at: [0, 0],
        room,
      }).operations,
    ).document;
    assert.deepEqual(
      perforated.layers.map((layer) => layer.process),
      ["none", "cut", "engrave-vector"],
    );
    // No tool of the C1 on the X1, also where it engraves the folds lightly.
    const scored = applyAll(
      x1,
      paperEdit(x1, solid, net, {
        ...OPTIONS,
        machine: "x1",
        sheet: "a4",
        title: "Box",
        at: [0, 0],
        room,
      }).operations,
    ).document;
    assert.deepEqual(
      scored.layers.map((layer) => layer.process),
      ["none", "cut", "score", "engrave-vector"],
    );
    assert.ok(
      [...perforated.layers, ...scored.layers].every(
        (layer) => layer.c1 === undefined,
      ),
    );
    const folds = objectsOf(perforated).find(
      (object) => object.name === "Box mountain folds",
    );
    assert.ok(folds?.kind === "path" && folds.d.split("M").length > 10);
    const o1 = createDocument({ width: 210, height: 297, machine: "o1" });
    const lines = applyAll(
      o1,
      paperEdit(o1, solid, net, {
        ...OPTIONS,
        machine: "o1",
        sheet: "a4",
        print: "colors",
        title: "Box",
        at: [0, 0],
        room,
      }).operations,
    ).document;
    assert.deepEqual(
      lines.layers.map((layer) => layer.process),
      ["print-and-cut", "none", "engrave-vector"],
    );
    const outline = objectsOf(lines).find(
      (object) => object.name === "Box outline",
    );
    assert.equal(outline?.style.strokeWidth, 0.2);
  });

  it("names the pieces of a net of several, and uses the layers that the drawing has", () => {
    const big = solidOf(
      shapeMesh({ kind: "box", width: 60, depth: 60, height: 60 }),
    );
    const pieces = netOf(
      big,
      unfold(big, { room: { width: 130, height: 130 } }),
      NET_DEFAULTS,
    );
    assert.ok(pieces.pieces.length > 1);
    const first = createDocument({
      width: 304.8,
      height: 304.8,
      machine: "c1",
    });
    const once = applyAll(
      first,
      paperEdit(first, solid, net, {
        ...OPTIONS,
        title: "Box",
        at: [0, 0],
        room,
      }).operations,
    ).document;
    const edit = paperEdit(once, big, pieces, {
      ...OPTIONS,
      title: "Cube",
      at: [0, 0],
      room: { width: 130, height: 130 },
      names: { ...PAPER_NAMES, piece: "Teil" },
    });
    const made = applyAll(once, edit.operations).document;
    assert.equal(made.layers.length, once.layers.length);
    assert.ok(
      objectsOf(made).some((object) => object.name === "Cube Teil 2 outline"),
    );
    assert.equal(edit.groups.length, pieces.pieces.length);
  });
});

describe("a model unfolded as the work thread does", () => {
  it("unfolds a shape as it is, its report told", () => {
    const made = unfoldModel({
      mesh: shapeMesh({ kind: "box", width: 40, depth: 30, height: 20 }),
      room: { width: 290, height: 290 },
      tabs: true,
      numbers: true,
    });
    assert.deepEqual(made.report, {
      triangles: 12,
      simplified: null,
      faces: 6,
      pieces: 1,
      seams: 7,
      open: 0,
      crowded: 0,
      size: [40, 30, 20],
    });
  });

  it("scales a model to a size, or to the sheet", () => {
    const sized = unfoldModel({
      mesh: shapeMesh({ kind: "box" }),
      size: 100,
      room: { width: 290, height: 290 },
      tabs: false,
      numbers: false,
    });
    assert.equal(Math.max(...sized.report.size), 100);
    const fitted = unfoldModel({
      mesh: shapeMesh({ kind: "ball", sides: 8, rings: 4 }),
      fit: true,
      room: { width: 290, height: 290 },
      tabs: true,
      numbers: true,
    });
    assert.equal(fitted.report.pieces, 1);
    const points = fitted.net.pieces[0]?.faces.flatMap(
      (face) => face.points,
    ) as Point[];
    assert.ok(fits(points, 278, 278));
    assert.ok(Math.max(...fitted.report.size) > 80);
    assert.equal(
      scaledSolid(fitted.solid, 2).faces[0]?.area,
      4 * (fitted.solid.faces[0]?.area as number),
    );
  });

  it("simplifies a detailed model, to the faces asked or by itself", () => {
    const fine = shapeMesh({ kind: "icosphere", detail: 3 });
    assert.ok(fine.triangles.length > MOST_UNASKED);
    const unasked = unfoldModel({
      mesh: fine,
      room: { width: 290, height: 290 },
      tabs: true,
      numbers: true,
    });
    assert.ok((unasked.report.simplified as number) <= 300);
    assert.equal(unasked.report.triangles, 1280);
    const asked = unfoldModel({
      mesh: shapeMesh({ kind: "icosphere", detail: 2 }),
      faces: 100,
      room: { width: 290, height: 290 },
      tabs: true,
      numbers: true,
    });
    assert.ok((asked.report.simplified as number) <= 100);
  });

  it("makes the model as long as asked by its own faces, not by a point that none has", () => {
    const ball = shapeMesh({ kind: "icosphere", detail: 3 });
    const { report } = unfoldModel({
      mesh: { ...ball, positions: [...ball.positions, [900, 0, 0]] },
      size: 120,
      faces: 60,
      room: { width: 290, height: 290 },
      tabs: true,
      numbers: true,
    });
    assert.equal(Math.max(...report.size), 120);
  });

  it("refuses a model of too few faces, or a face larger than the sheet", () => {
    assert.throws(
      () =>
        unfoldModel({
          mesh: {
            positions: [
              [0, 0, 0],
              [1, 0, 0],
              [0, 1, 0],
            ],
            triangles: [{ corners: [0, 1, 2] }],
          },
          room: { width: 290, height: 290 },
          tabs: true,
          numbers: true,
        }),
      /too few faces/,
    );
    assert.throws(
      () =>
        unfoldModel({
          mesh: shapeMesh({ kind: "box" }),
          size: 1000,
          room: { width: 290, height: 290 },
          tabs: true,
          numbers: true,
        }),
      /doesn't fit/,
    );
  });
});
