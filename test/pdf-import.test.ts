import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { readPdf } from "../src/main/pdf-read.ts";
import {
  createDocument,
  type Document,
  MAX_PLATES,
  type Matrix,
  plateCorner,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point, Subpath } from "../src/shared/document/path-clip.ts";
import type {
  DrawnPicture,
  DrawnShape,
  PageDrawing,
} from "../src/shared/document/pdf-draw.ts";
import {
  colorKey,
  drawingBox,
  MAX_PDF_OBJECTS,
  notesOf,
  PDF_LEFT_OUT,
  type PdfPage,
  pageList,
  pageObjects,
  pathData,
  pdfImportEdit,
  placedPage,
} from "../src/shared/document/pdf-import.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { colouredPdf, sizedPdf, twoPagesPdf } from "./pdf-fixtures.ts";

const line = (...points: Point[]): Subpath => ({
  start: points[0] as Point,
  segments: points.slice(1).map((to) => ({ kind: "L" as const, to })),
  closed: false,
});
const closed = (...points: Point[]): Subpath => ({
  ...line(...points),
  closed: true,
});

const shape = (more: Partial<DrawnShape> = {}): DrawnShape => ({
  kind: "shape",
  text: null,
  subpaths: [closed([0, 0], [10, 0], [10, 5], [0, 5])],
  fill: null,
  stroke: "#FF0000",
  strokeWidth: 0.5,
  evenOdd: false,
  ...more,
});

const picture = (matrix: Matrix): DrawnPicture => ({
  kind: "picture",
  pixels: Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]),
  columns: 2,
  rows: 1,
  matrix,
});

const drawing = (
  drawn: PageDrawing["drawn"],
  more: Partial<PageDrawing> = {},
): PageDrawing => ({
  drawn,
  loose: [],
  leftOut: [],
  hidden: 0,
  partly: 0,
  ...more,
});

const page = (
  number: number,
  drawn: PageDrawing["drawn"],
  more: Partial<PageDrawing> = {},
): PdfPage => ({
  number,
  width: 100,
  height: 50,
  drawing: drawing(drawn, more),
});

/** The objects of the document on a layer, by its id. */
const on = (document: Document, layer: string) =>
  (document.layers.find((each) => each.id === layer)?.objects ?? []).map(
    (id) => document.objects[id],
  );

describe("the objects of a page of a PDF", () => {
  it("make a rectangle of an upright one, else a path, in mm with the style of the PDF", () => {
    const { shapes } = pageObjects(
      page(1, [
        shape(),
        // Drawn down first, with its corner again at its end.
        shape({
          subpaths: [closed([0, 0], [0, 5], [10, 5], [10, 0], [0, 0])],
          stroke: null,
          fill: "#00FF00",
          strokeWidth: 0,
        }),
        shape({ subpaths: [closed([0, 0], [5, 5], [10, 0], [5, -5])] }),
        shape({ subpaths: [closed([0, 0], [10, 0], [10, 0], [0, 0])] }),
        shape({ subpaths: [closed([0, 0], [10, 0], [10, 5])] }),
        shape({ subpaths: [line([0, 0], [10, 0], [10, 5], [0, 5])] }),
        shape({
          subpaths: [
            closed([0, 0], [10, 0], [10, 5], [0, 5]),
            closed([2, 2], [3, 2], [3, 3], [2, 3]),
          ],
          fill: "#000000",
          evenOdd: true,
        }),
        shape({
          subpaths: [
            {
              start: [0, 0],
              segments: [{ kind: "C", c1: [0, 1], c2: [1, 1], to: [1, 0] }],
              closed: true,
            },
          ],
          strokeWidth: 0,
        }),
        shape({ text: "  A long line of text that goes on and on and on  " }),
        shape({ text: " " }),
        shape({ text: "Hi" }),
      ]),
    );
    assert.deepEqual(shapes[0], {
      kind: "rect",
      name: "Rectangle 1",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#ff0000", strokeWidth: 0.5 },
      width: 10,
      height: 5,
      cornerRadius: 0,
    });
    assert.deepEqual(shapes[1]?.style, {
      fill: "#00ff00",
      stroke: null,
      strokeWidth: 0,
    });
    assert.equal(shapes[1]?.kind, "rect");
    assert.deepEqual(
      shapes.slice(2, 6).map((each) => each.kind),
      ["path", "path", "path", "path"],
    );
    assert.equal((shapes[5] as { d: string }).d, "M0 0 L10 0 L10 5 L0 5");
    // An even-odd fill comes with its hole turning the other way.
    assert.equal(
      (shapes[6] as { d: string }).d,
      "M 0 0 L 10 0 L 10 5 L 0 5 Z M 2 2 L 2 3 L 3 3 L 3 2 Z",
    );
    // The thinnest line of the PDF as the thinnest of the canvas.
    assert.equal(shapes[7]?.style.strokeWidth, 0.1);
    assert.equal((shapes[7] as { d: string }).d, "M0 0 C0 1 1 1 1 0 Z");
    assert.deepEqual(
      shapes.slice(8).map((each) => [each.kind, each.name]),
      [
        ["path", "A long line of text that goes on and on…"],
        ["path", "Text"],
        ["path", "Hi"],
      ],
    );
    assert.equal(pathData([]), "");
  });

  it("make a PNG of a picture, its size in mm and its turn in its matrix", () => {
    const { pictures } = pageObjects(
      page(1, [picture([20, 0, 0, -10, 5, 15]), picture([0, 3, -4, 0, 50, 0])]),
    );
    assert.equal(pictures[0]?.name, "Picture 1");
    assert.deepEqual(
      [pictures[0]?.width, pictures[0]?.height, pictures[0]?.transform],
      [40, 10, [1, 0, 0, -1, 5, 15]],
    );
    assert.match(String(pictures[0]?.src), /^data:image\/png;base64,iVBOR/);
    assert.deepEqual(
      [pictures[1]?.width, pictures[1]?.height, pictures[1]?.transform],
      [6, 4, [0, 1, -1, 0, 50, 0]],
    );
  });

  it("refuse a page of more objects than an import takes", () => {
    assert.throws(
      () =>
        pageObjects(
          page(
            3,
            Array.from({ length: MAX_PDF_OBJECTS + 1 }, () => shape()),
          ),
        ),
      /Page 3 has 20001 paths and pictures/,
    );
    // One of far more says so too, rather than that a call took too many arguments.
    const many = page(
      1,
      Array.from({ length: 70_000 }, () => shape()),
    );
    assert.throws(
      () => pdfImportEdit(createDocument(), [many], "Plan", 0),
      /Page 1 has 70000 paths and pictures/,
    );
  });

  it("sort by the colour of the line, else of the fill", () => {
    assert.equal(
      colorKey({ fill: "#00FF00", stroke: "#FF0000", strokeWidth: 1 }),
      "#ff0000",
    );
    assert.equal(
      colorKey({ fill: "#00FF00", stroke: null, strokeWidth: 0 }),
      "#00ff00",
    );
  });
});

describe("the box and the place of what a page draws", () => {
  it("boxes its paths and its pictures, and nothing of an empty page", () => {
    assert.deepEqual(
      drawingBox(drawing([shape(), picture([20, 0, 0, -10, 30, 40])])),
      { x: 0, y: 0, width: 70, height: 40 },
    );
    assert.equal(drawingBox(drawing([])), null);
  });

  it("moves and scales its paths, their lines and its pictures through a matrix", () => {
    const curved = shape({
      subpaths: [
        {
          start: [0, 0],
          segments: [
            { kind: "C", c1: [0, 1], c2: [1, 1], to: [1, 0] },
            { kind: "L", to: [2, 0] },
          ],
          closed: false,
        },
      ],
    });
    const placed = placedPage(
      page(1, [curved, picture([1, 0, 0, 1, 0, 0])]),
      [2, 0, 0, 2, 10, 20],
    );
    const [moved, pictured] = placed.drawing.drawn as [
      DrawnShape,
      DrawnPicture,
    ];
    assert.deepEqual(moved.subpaths[0], {
      start: [10, 20],
      closed: false,
      segments: [
        { kind: "C", c1: [10, 22], c2: [12, 22], to: [12, 20] },
        { kind: "L", to: [14, 20] },
      ],
    });
    assert.equal(moved.strokeWidth, 1);
    assert.deepEqual(pictured.matrix, [2, 0, 0, 2, 10, 20]);
  });
});

describe("what an import notes", () => {
  it("gathers what the pages left out, their loose text and their clips", () => {
    const notes = notesOf([
      page(1, [], {
        leftOut: ["dash", "pattern"],
        loose: [{ text: "Hi", x: 1, y: 2, size: 3 }],
        hidden: 1,
        partly: 2,
      }),
      page(2, [], { leftOut: ["dash"], hidden: 3 }),
    ]);
    assert.deepEqual(notes, {
      leftOut: ["dash", "pattern"],
      loose: [{ text: "Hi", x: 1, y: 2, size: 3, page: 1 }],
      hidden: 4,
      partly: 2,
    });
    assert.equal(
      PDF_LEFT_OUT.dash,
      "dashed lines, drawn solid, on a layer of their own where the call names none: mostly folds to score, not cuts",
    );
  });

  it("lists pages short, runs of three or more as ranges", () => {
    assert.equal(pageList([]), "");
    assert.equal(pageList([2]), "2");
    assert.equal(pageList([2, 3]), "2, 3");
    assert.equal(pageList([1, 3, 4, 5, 9]), "1, 3–5, 9");
  });
});

describe("the import of the pages of a PDF", () => {
  const document = () => createDocument({ width: 300, height: 200 });

  it("puts one page onto the plate shown, a layer for its colour and one for its pictures", () => {
    const start = applyAll(document(), [
      { type: "set-plates", plates: 3 },
    ]).document;
    const edit = pdfImportEdit(
      start,
      [page(1, [shape(), picture([20, 0, 0, -10, 5, 15])])],
      "Sign",
      7,
      { pictures: "Bilder", dashed: "gestrichelt" },
    );
    assert.equal(edit.label, "Import Sign");
    assert.deepEqual(
      edit.layers.map(({ name, color, objects }) => [name, color, objects]),
      [
        ["Sign", "#ff0000", 1],
        ["Sign Bilder", null, 1],
      ],
    );
    // The plate shown, as far as the drawing has plates.
    const [dx, dy] = plateCorner(start.artboard, 2);
    assert.deepEqual(edit.plates, [
      {
        page: 1,
        plate: 2,
        scale: 1,
        box: { x: dx, y: dy, width: 45, height: 15 },
      },
    ]);
    const after = applyAll(start, edit.operations).document;
    const [rect] = on(after, edit.layers[0]?.id as string);
    assert.deepEqual(rect?.transform, [1, 0, 0, 1, dx, dy]);
    const pictures = after.layers.at(-1);
    assert.equal(pictures?.process, "engrave-raster");
    assert.equal(after.layers.at(-2)?.process, "none");
    assert.ok(!edit.operations.some((each) => each.type === "set-plates"));
  });

  it("puts each further page onto a new plate, a layer for each colour, named by the colour", () => {
    const edit = pdfImportEdit(
      document(),
      [page(1, [shape()]), page(2, [shape({ stroke: null, fill: "#0000FF" })])],
      "Box",
      0,
    );
    assert.deepEqual(edit.operations[0], { type: "set-plates", plates: 2 });
    assert.deepEqual(
      edit.layers.map((each) => each.name),
      ["Box #ff0000", "Box #0000ff"],
    );
    assert.deepEqual(
      edit.plates.map((each) => [each.page, each.plate]),
      [
        [1, 0],
        [2, 1],
      ],
    );
    const after = applyAll(document(), edit.operations).document;
    const [second] = on(after, edit.layers[1]?.id as string);
    assert.deepEqual(second?.transform.slice(4), [
      ...plateCorner(after.artboard, 1),
    ]);
  });

  it("puts the lines that the PDF draws in dashes onto a layer of their own, for each colour", () => {
    const dashed = true as const;
    const names = { pictures: "Bilder", dashed: "gestrichelt" };
    const one = pdfImportEdit(
      document(),
      [page(1, [shape(), shape({ dashed }), shape()])],
      "Plan",
      0,
      names,
    );
    assert.deepEqual(one.layers, [
      { id: "layer-2", name: "Plan", color: "#ff0000", objects: 2 },
      { id: "layer-3", name: "Plan gestrichelt", color: "#ff0000", objects: 1 },
    ]);
    const after = applyAll(document(), one.operations).document;
    const [fold] = on(after, "layer-3");
    assert.equal(fold && "dashed" in fold, false);
    const two = pdfImportEdit(
      document(),
      [page(1, [shape({ dashed })]), page(2, [shape({ stroke: "#0000FF" })])],
      "Plan",
      0,
    );
    assert.deepEqual(
      two.layers.map((layer) => layer.name),
      ["Plan #ff0000 dashed", "Plan #0000ff"],
    );
    // All onto one layer where the agent names it.
    const given = pdfImportEdit(
      document(),
      [page(1, [shape(), shape({ dashed })])],
      "Plan",
      0,
      undefined,
      { layer: "layer-1" },
    );
    assert.deepEqual(
      given.layers.map((layer) => layer.objects),
      [2],
    );
  });

  it("leaves out the pages that no plate takes: past the most plates, or beside variants", () => {
    const full = applyAll(document(), [
      { type: "set-plates", plates: MAX_PLATES - 1 },
    ]).document;
    const pages = [1, 2, 3].map((number) => page(number, [shape()]));
    const edit = pdfImportEdit(full, pages, "Box", 0);
    assert.deepEqual(edit.pagesLeft, [3]);
    assert.deepEqual(edit.operations[0], {
      type: "set-plates",
      plates: MAX_PLATES,
    });
    const variants = applyAll(document(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "rect-1",
          kind: "rect",
          name: "A",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 1,
          height: 1,
          cornerRadius: 0,
          variant: "A",
        },
      },
    ]).document;
    const beside = pdfImportEdit(variants, pages, "Box", 0);
    assert.deepEqual(beside.pagesLeft, [2, 3]);
    assert.ok(!beside.operations.some((each) => each.type === "set-plates"));
    // The new ids miss those that the drawing has.
    assert.ok(
      beside.operations.some(
        (each) => each.type === "add-object" && each.object.id === "rect-2",
      ),
    );
  });

  it("puts all onto a layer that the agent names, after what it holds", () => {
    const start = applyAll(document(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "rect-1",
          kind: "rect",
          name: "Old",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 1,
          height: 1,
          cornerRadius: 0,
        },
      },
    ]).document;
    const edit = pdfImportEdit(
      start,
      [page(1, [shape(), shape({ stroke: "#0000FF" }), picture(IDENTITY_PX)])],
      "Box",
      0,
      undefined,
      { layer: "layer-1" },
    );
    assert.deepEqual(edit.layers, [
      { id: "layer-1", name: "Layer 1", color: null, objects: 3 },
    ]);
    const after = applyAll(start, edit.operations).document;
    assert.equal(after.layers.length, 1);
    assert.equal(on(after, "layer-1")[0]?.name, "Old");
    assert.equal(on(after, "layer-1").length, 4);
    assert.throws(
      () =>
        pdfImportEdit(start, [page(1, [shape()])], "Box", 0, undefined, {
          layer: "gone",
        }),
      /no layer gone/,
    );
  });

  it("sizes what each page draws by its longer side, its width or its height, and places it", () => {
    const pages = [
      page(1, [
        shape({ subpaths: [closed([10, 10], [30, 10], [30, 20], [10, 20])] }),
      ]),
      page(2, []),
    ];
    const sized = (placing: Parameters<typeof pdfImportEdit>[5]) =>
      pdfImportEdit(document(), pages, "Box", 0, undefined, placing).plates[0];
    assert.deepEqual(sized({ size: { by: "longer", mm: 40 } }), {
      page: 1,
      plate: 0,
      scale: 2,
      box: { x: 10, y: 10, width: 40, height: 20 },
    });
    assert.equal(sized({ size: { by: "width", mm: 10 } })?.scale, 0.5);
    assert.equal(sized({ size: { by: "height", mm: 30 } })?.scale, 3);
    assert.deepEqual(sized({ x: 0 })?.box, {
      x: 0,
      y: 10,
      width: 20,
      height: 10,
    });
    assert.deepEqual(sized({ y: 5 })?.box, {
      x: 10,
      y: 5,
      width: 20,
      height: 10,
    });
    // A page that draws nothing stays as it is.
    assert.deepEqual(
      pdfImportEdit(document(), pages, "Box", 0, undefined, { x: 0 }).plates[1],
      { page: 2, plate: 1, scale: 1, box: null },
    );
    assert.throws(
      () =>
        pdfImportEdit(
          document(),
          [page(4, [shape({ subpaths: [line([0, 0], [10, 0])] })])],
          "Box",
          0,
          undefined,
          { size: { by: "height", mm: 10 } },
        ),
      /Page 4 draws nothing with a height/,
    );
  });

  it("refuses pages that draw nothing", () => {
    assert.throws(
      () => pdfImportEdit(document(), [page(1, [])], "Box", 0),
      /no shapes that Promptline can draw/,
    );
  });
});

const IDENTITY_PX: Matrix = [10, 0, 0, -10, 0, 10];

describe("a PDF imported and exported for xTool Studio", () => {
  it("keeps its size in mm and a layer for each of its colours", async () => {
    const read = await readPdf(sizedPdf());
    const start = createDocument({ width: 300, height: 200 });
    const edit = pdfImportEdit(start, read.pages, "Sized", 0);
    const cut = edit.layers[0]?.id as string;
    const document = applyAll(start, [
      ...edit.operations,
      { type: "update-layer", id: cut, patch: { process: "cut" } },
    ]).document;
    let n = 0;
    const files = Object.fromEntries(
      Object.entries(
        unzipSync(documentXs(document, "Sized", 1, () => `id-${++n}`).bytes),
      ).map(([name, data]) => [name, data]),
    );
    const canvas = Object.keys(files).find((name) =>
      /^canvases\/[^/]+\/displays-0\.json$/.test(name),
    ) as string;
    const { displays } = JSON.parse(strFromU8(files[canvas] as Uint8Array)) as {
      displays: {
        name: string;
        x: number;
        y: number;
        dPath: string;
        layerColor: string;
        customData: { processingType?: string };
      }[];
    };
    const [rect] = displays;
    assert.equal(rect?.layerColor, "#ff0000");
    assert.deepEqual([rect?.x, rect?.y], [10, 10]);
    const numbers = (rect?.dPath.match(/-?[\d.]+/g) ?? []).map(Number);
    const xs = numbers.filter((_, at) => at % 2 === 0);
    const ys = numbers.filter((_, at) => at % 2 === 1);
    assert.deepEqual(
      [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)],
      [100, 50],
    );
    assert.equal(rect?.customData.processingType, "VECTOR_CUTTING");
    const layers = JSON.parse(
      strFromU8(
        files[
          Object.keys(files).find((name) =>
            /^canvases\/[^/]+\.json$/.test(name),
          ) as string
        ] as Uint8Array,
      ),
    ) as { layerData: Record<string, unknown> };
    assert.deepEqual(Object.keys(layers.layerData), ["#ff0000"]);
  });

  it("keeps the layers of the colours of a page of four colours, and two pages on two plates", async () => {
    const coloured = await readPdf(colouredPdf());
    const edit = pdfImportEdit(
      createDocument({ width: 300, height: 200 }),
      coloured.pages,
      "Colours",
      0,
    );
    assert.deepEqual(
      edit.layers.map((each) => [each.color, each.objects]),
      [
        ["#ff0000", 1],
        ["#0000ff", 1],
        ["#000000", 1],
        ["#00ab4f", 1],
      ],
    );
    const two = await readPdf(twoPagesPdf());
    assert.deepEqual(
      pdfImportEdit(createDocument(), two.pages, "Two", 0).plates.map(
        (each) => [each.page, each.plate, each.box?.width, each.box?.height],
      ),
      [
        [1, 0, 80, 30],
        [2, 1, 20, 20],
      ],
    );
  });
});
