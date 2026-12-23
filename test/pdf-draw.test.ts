import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import type { Matrix } from "../src/shared/document/model.ts";
import type { Subpath } from "../src/shared/document/path-clip.ts";
import {
  type DrawnPicture,
  type DrawnShape,
  drawPage,
  MAX_PICTURE_PIXELS,
  PDF_DRAW,
  PDF_IMAGE,
  PDF_OPS,
  type PdfFont,
  type PdfGlyph,
  type PdfImage,
  type PdfSource,
  subpathsOf,
} from "../src/shared/document/pdf-draw.ts";

const O = PDF_OPS;
const D = PDF_DRAW;
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

type Op = readonly [number, unknown?];

/** The drawing of operators, through a matrix, with what the source gives. */
function draw(
  list: readonly Op[],
  source: Partial<PdfSource> = {},
  page: Matrix = IDENTITY,
) {
  return drawPage(
    {
      fnArray: list.map(([fn]) => fn),
      argsArray: list.map(([, args]) => args ?? null),
    },
    page,
    {
      font: () => undefined,
      glyph: () => undefined,
      image: () => undefined,
      visible: () => true,
      ...source,
    },
  );
}

/** A path painted by an operator, its steps in DrawOPS. */
const path = (paint: number, steps: readonly number[]): Op => [
  O.constructPath,
  [paint, [Float32Array.from(steps)], null],
];

/** The steps of a rectangle. */
const box = (x: number, y: number, w: number, h: number) => [
  D.moveTo,
  x,
  y,
  D.lineTo,
  x + w,
  y,
  D.lineTo,
  x + w,
  y + h,
  D.lineTo,
  x,
  y + h,
  D.closePath,
];

const shapes = (drawing: ReturnType<typeof draw>) =>
  drawing.drawn.filter((each): each is DrawnShape => each.kind === "shape");
const pictures = (drawing: ReturnType<typeof draw>) =>
  drawing.drawn.filter((each): each is DrawnPicture => each.kind === "picture");

const ends = (subpaths: readonly Subpath[]) =>
  subpaths.map((subpath) => [
    subpath.start,
    ...subpath.segments.map((segment) => segment.to),
  ]);

describe("the operators of pdf.js", () => {
  it("are the codes that pdf.js gives them", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    for (const [name, code] of Object.entries(PDF_OPS)) {
      assert.equal(pdfjs.OPS[name as keyof typeof pdfjs.OPS], code, name);
    }
    assert.equal(pdfjs.ImageKind.GRAYSCALE_1BPP, PDF_IMAGE.gray1);
    assert.equal(pdfjs.ImageKind.RGB_24BPP, PDF_IMAGE.rgb);
    assert.equal(pdfjs.ImageKind.RGBA_32BPP, PDF_IMAGE.rgba);
    // DrawOPS, which pdf.js doesn't export, as its code names them.
    const code = readFileSync(
      createRequire(import.meta.url).resolve("pdfjs-dist/legacy/build/pdf.mjs"),
      "utf8",
    );
    const found = /const DrawOPS = \{([^}]*)\}/.exec(code)?.[1] ?? "";
    for (const [name, value] of Object.entries(PDF_DRAW)) {
      assert.match(found, new RegExp(`${name}: ${value}\\b`), name);
    }
  });
});

describe("the parts of a path of pdf.js", () => {
  it("read lines, curves, quadratic curves and closes through a matrix", () => {
    const parts = subpathsOf(
      [
        D.moveTo,
        0,
        0,
        D.lineTo,
        10,
        0,
        D.curveTo,
        10,
        5,
        5,
        10,
        0,
        10,
        D.closePath,
        D.lineTo,
        3,
        3,
        D.moveTo,
        20,
        20,
        D.quadraticCurveTo,
        23,
        26,
        26,
        20,
      ],
      [2, 0, 0, 2, 1, 1],
    );
    assert.equal(parts.length, 3);
    assert.deepEqual(parts[0]?.start, [1, 1]);
    assert.equal(parts[0]?.closed, true);
    assert.deepEqual(parts[0]?.segments[1], {
      kind: "C",
      c1: [21, 11],
      c2: [11, 21],
      to: [1, 21],
    });
    // A line after a close starts where the closed part began.
    assert.deepEqual(ends([parts[1] as Subpath]), [
      [
        [1, 1],
        [7, 7],
      ],
    ]);
    // A quadratic curve as a cubic one, with its controls at two thirds.
    assert.deepEqual(parts[2]?.segments[0], {
      kind: "C",
      c1: [45, 49],
      c2: [49, 49],
      to: [53, 41],
    });
  });

  it("starts at the origin without a move, keeps none of a lone move, and stops at a step it doesn't know", () => {
    assert.deepEqual(ends(subpathsOf([D.lineTo, 5, 0], IDENTITY)), [
      [
        [0, 0],
        [5, 0],
      ],
    ]);
    assert.deepEqual(
      subpathsOf([D.moveTo, 1, 1, D.moveTo, 2, 2], IDENTITY),
      [],
    );
    assert.deepEqual(
      ends(subpathsOf([D.moveTo, 0, 0, D.lineTo, 1, 0, 9, 4, 4], IDENTITY)),
      [
        [
          [0, 0],
          [1, 0],
        ],
      ],
    );
  });
});

describe("the drawing of a page", () => {
  it("paints each kind of path with its colours, its line and its rule", () => {
    const drawing = draw([
      [O.setStrokeRGBColor, ["#ff0000"]],
      [O.setFillRGBColor, ["#00ff00"]],
      [O.setLineWidth, [2]],
      path(O.stroke, box(0, 0, 10, 10)),
      path(O.closeStroke, box(0, 0, 10, 10)),
      path(O.fill, box(0, 0, 10, 10)),
      path(O.rawFillPath, box(0, 0, 10, 10)),
      path(O.eoFill, box(0, 0, 10, 10)),
      path(O.fillStroke, box(0, 0, 10, 10)),
      path(O.closeFillStroke, box(0, 0, 10, 10)),
      path(O.eoFillStroke, box(0, 0, 10, 10)),
      path(O.closeEOFillStroke, box(0, 0, 10, 10)),
      path(O.endPath, box(0, 0, 10, 10)),
      [O.constructPath, [O.stroke, [null], null]],
    ]);
    assert.deepEqual(
      shapes(drawing).map((shape) => [
        shape.fill,
        shape.stroke,
        shape.strokeWidth,
        shape.evenOdd,
      ]),
      [
        [null, "#ff0000", 2, false],
        [null, "#ff0000", 2, false],
        ["#00ff00", null, 0, false],
        ["#00ff00", null, 0, false],
        ["#00ff00", null, 0, true],
        ["#00ff00", "#ff0000", 2, false],
        ["#00ff00", "#ff0000", 2, false],
        ["#00ff00", "#ff0000", 2, true],
        ["#00ff00", "#ff0000", 2, true],
      ],
    );
    assert.deepEqual(drawing.leftOut, []);
  });

  it("scales lines with the page, and keeps the state of save and restore", () => {
    const drawing = draw(
      [
        [O.save],
        [O.transform, [2, 0, 0, 2, 0, 0]],
        [O.setLineWidth, [1]],
        path(O.stroke, box(0, 0, 1, 1)),
        [O.restore],
        // A restore without a save keeps the state.
        [O.restore],
        path(O.stroke, box(0, 0, 1, 1)),
      ],
      {},
      [0.5, 0, 0, -0.5, 0, 100],
    );
    const [inner, outer] = shapes(drawing);
    assert.equal(inner?.strokeWidth, 1);
    assert.deepEqual(inner?.subpaths[0]?.start, [0, 100]);
    assert.deepEqual(inner?.subpaths[0]?.segments[0]?.to, [1, 100]);
    assert.equal(outer?.strokeWidth, 0.5);
  });

  it("leaves out what doesn't show, notes patterns and dashes, and paints nothing in transparent colours", () => {
    const drawing = draw([
      [O.setStrokeTransparent],
      [O.setFillTransparent],
      path(O.fillStroke, box(0, 0, 5, 5)),
      [O.setStrokeRGBColor, ["#112233"]],
      [O.setGState, [[["CA", 0]]]],
      path(O.stroke, box(0, 0, 5, 5)),
      [O.setGState, [[["CA", 1]]]],
      [O.setDash, [[3, 1], 0]],
      path(O.stroke, box(0, 0, 5, 5)),
      [O.setDash, [[], 0]],
      [O.setStrokeColorN, ["pattern"]],
      [O.setFillColorN, ["pattern"]],
      [O.setGState, [[["ca", 0.5]]]],
      path(O.fillStroke, box(0, 0, 5, 5)),
      [O.shadingFill, ["shading"]],
    ]);
    assert.deepEqual(
      shapes(drawing).map((shape) => [shape.fill, shape.stroke]),
      [
        [null, "#112233"],
        ["#000000", "#000000"],
      ],
    );
    assert.deepEqual([...drawing.leftOut].sort(), [
      "dash",
      "gradient",
      "pattern",
    ]);
  });

  it("reads the line width, the dashes and the font of a graphics state, and passes over the rest", () => {
    const drawing = draw(
      [
        [
          O.setGState,
          [
            [
              ["LW", 3],
              ["D", [[2, 2], 0]],
              ["BM", "Multiply"],
              ["Font", ["F1", 10]],
            ],
          ],
        ],
        path(O.stroke, box(0, 0, 5, 5)),
        [O.setGState, [[["D", [[0], 0]]]]],
        path(O.stroke, box(0, 0, 5, 5)),
        [O.beginText],
        [O.showText, [[{ fontChar: "a", unicode: "Hi", width: 500 }]]],
      ],
      { font: () => ({ missingFile: true }) },
    );
    assert.deepEqual(
      shapes(drawing).map((shape) => shape.strokeWidth),
      [3, 3],
    );
    assert.deepEqual(drawing.leftOut, ["dash"]);
    assert.equal(drawing.loose[0]?.text, "Hi");
    assert.equal(drawing.loose[0]?.size, 10);
  });

  it("leaves out what a hidden layer of the PDF holds, and what marks no layer shows", () => {
    const seen: unknown[] = [];
    const drawing = draw(
      [
        [O.beginMarkedContentProps, ["OC", { id: "hidden" }]],
        path(O.stroke, box(0, 0, 5, 5)),
        [O.shadingFill, ["shading"]],
        [O.beginMarkedContent, ["Span"]],
        path(O.stroke, box(0, 0, 5, 5)),
        [O.endMarkedContent],
        [O.endMarkedContent],
        [O.beginMarkedContentProps, ["Span", { id: "any" }]],
        [O.beginMarkedContentProps, ["OC", { id: "shown" }]],
        path(O.stroke, box(0, 0, 5, 5)),
        [O.endMarkedContent],
        [O.endMarkedContent],
        // An operator that the drawing doesn't read changes nothing.
        [O.dependency, ["img_1"]],
      ],
      {
        visible: (properties) => {
          seen.push(properties);
          return (properties as { id: string }).id === "shown";
        },
      },
    );
    assert.equal(shapes(drawing).length, 1);
    assert.deepEqual(seen, [{ id: "hidden" }, { id: "shown" }]);
    assert.deepEqual(drawing.leftOut, []);
  });

  it("clips by a convex clip exactly, and leaves out what lies beyond it", () => {
    const drawing = draw([
      [O.save],
      [O.clip],
      path(O.endPath, box(0, 0, 10, 10)),
      [O.setStrokeRGBColor, ["#ff0000"]],
      path(O.stroke, [D.moveTo, -5, 5, D.lineTo, 15, 5]),
      // Apart from the clip: its box misses it.
      path(O.stroke, box(20, 20, 5, 5)),
      // Its box meets the clip's, but none of it lies inside.
      path(O.stroke, [D.moveTo, 9, 12, D.lineTo, 12, 9]),
      [O.restore],
      path(O.stroke, box(20, 20, 5, 5)),
    ]);
    assert.deepEqual(
      shapes(drawing).map((shape) => ends(shape.subpaths)),
      [
        [
          [
            [0, 5],
            [10, 5],
          ],
        ],
        [
          [
            [20, 20],
            [25, 20],
            [25, 25],
            [20, 25],
          ],
        ],
      ],
    );
    assert.equal(drawing.hidden, 2);
    assert.equal(drawing.partly, 0);
  });

  it("draws a path of thousands of curves inside a clip, as a traced picture is", () => {
    const steps: number[] = [D.moveTo, 0, 0];
    for (let at = 0; at < 12_000; at += 1) {
      const [x, y] = [at % 90, Math.floor(at / 90) / 2];
      steps.push(D.curveTo, x, y, x + 1, y, x + 1, y);
    }
    const drawing = draw([
      [O.clip],
      path(O.endPath, box(0, 0, 100, 100)),
      path(O.fill, steps),
    ]);
    assert.equal(shapes(drawing)[0]?.subpaths[0]?.segments.length, 12_000);
  });

  it("keeps a path whole across a clip that isn't convex, counts it, and hides what an empty clip hides", () => {
    const ell = [
      D.moveTo,
      0,
      0,
      D.lineTo,
      20,
      0,
      D.lineTo,
      20,
      5,
      D.lineTo,
      5,
      5,
      D.lineTo,
      5,
      20,
      D.lineTo,
      0,
      20,
      D.closePath,
    ];
    const drawing = draw([
      [O.save],
      [O.eoClip],
      path(O.endPath, ell),
      // Across the clip: its ends lie outside it.
      path(O.stroke, [D.moveTo, -5, 2, D.lineTo, 25, 2]),
      // Inside it wholly.
      path(O.stroke, [D.moveTo, 1, 1, D.lineTo, 2, 2]),
      // In its box, but in the notch.
      path(O.stroke, [D.moveTo, 10, 10, D.lineTo, 15, 15]),
      // A fill round the whole clip shows it.
      path(O.fill, box(-10, -10, 40, 40)),
      [O.restore],
      [O.save],
      [O.clip],
      [O.constructPath, [O.endPath, [null], null]],
      path(O.stroke, box(0, 0, 5, 5)),
      [O.restore],
    ]);
    assert.equal(shapes(drawing).length, 3);
    assert.equal(drawing.partly, 2);
    assert.equal(drawing.hidden, 2);
  });

  it("clips to the box of a form and of a group, which only the form in it moves", () => {
    const drawing = draw([
      [
        O.paintFormXObjectBegin,
        [
          [1, 0, 0, 1, 100, 0],
          [0, 0, 10, 10],
        ],
      ],
      path(O.stroke, [D.moveTo, -5, 5, D.lineTo, 5, 5]),
      [O.paintFormXObjectEnd],
      [O.paintFormXObjectBegin, [null, null]],
      path(O.stroke, [D.moveTo, -5, 5, D.lineTo, 5, 5]),
      [O.paintFormXObjectEnd],
      // pdf.js names the matrix twice: with the group, for its box, and with its form.
      [O.beginGroup, [{ matrix: [1, 0, 0, 1, 0, 50], bbox: [0, 0, 10, 10] }]],
      [O.paintFormXObjectBegin, [[1, 0, 0, 1, 0, 50], null]],
      path(O.stroke, [D.moveTo, -5, 5, D.lineTo, 5, 5]),
      [O.paintFormXObjectEnd],
      [O.endGroup],
      [O.beginGroup, [{ matrix: null, bbox: null }]],
      path(O.stroke, [D.moveTo, -5, 5, D.lineTo, 5, 5]),
      [O.endGroup],
    ]);
    assert.deepEqual(
      shapes(drawing).map((shape) => ends(shape.subpaths)[0]),
      [
        [
          [100, 5],
          [105, 5],
        ],
        [
          [-5, 5],
          [5, 5],
        ],
        [
          [0, 55],
          [5, 55],
        ],
        [
          [-5, 5],
          [5, 5],
        ],
      ],
    );
  });
});

/** A font whose glyphs have outlines: each a square of its em. */
const square = [
  D.moveTo,
  0,
  0,
  D.lineTo,
  1,
  0,
  D.lineTo,
  1,
  1,
  D.lineTo,
  0,
  1,
  D.closePath,
];

const glyph = (character: string, more: Partial<PdfGlyph> = {}): PdfGlyph => ({
  fontChar: character,
  unicode: character,
  width: 1000,
  ...more,
});

describe("the soft masks of a page", () => {
  it("draw nothing themselves, and what they cover comes in whole, noted once", () => {
    const pixel: PdfImage = {
      width: 1,
      height: 1,
      kind: PDF_IMAGE.rgb,
      data: Uint8Array.from([1, 2, 3]),
    };
    const drawing = draw([
      [O.beginGroup, [{ smask: { subtype: "Luminosity" } }]],
      path(O.fill, box(0, 0, 5, 5)),
      // A group in the mask is of the mask too.
      [O.beginGroup, [{}]],
      path(O.fill, box(0, 0, 5, 5)),
      [O.shadingFill, ["shading"]],
      [O.endGroup],
      [O.endGroup],
      path(O.fill, box(0, 0, 1, 1)),
      [O.save],
      [O.setGState, [[["SMask", true]]]],
      path(O.fill, box(0, 0, 2, 2)),
      [O.paintInlineImageXObject, [pixel]],
      [O.restore],
      path(O.fill, box(0, 0, 3, 3)),
    ]);
    assert.deepEqual(
      shapes(drawing).map((shape) => ends(shape.subpaths)[0]?.[2]),
      [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
    );
    assert.equal(pictures(drawing).length, 1);
    assert.deepEqual(drawing.leftOut, ["mask"]);
    // Taken off again, nothing is noted.
    assert.deepEqual(
      draw([
        [O.setGState, [[["SMask", true]]]],
        [O.setGState, [[["SMask", false]]]],
        path(O.fill, box(0, 0, 2, 2)),
      ]).leftOut,
      [],
    );
  });
});

describe("the text of a page", () => {
  const source = (font: PdfFont): Partial<PdfSource> => ({
    font: (id) => (id === "F1" ? font : undefined),
    glyph: (_font, character) => (character === "x" ? undefined : square),
  });

  it("draws the glyphs of a font that the PDF holds as one outline, at their places", () => {
    const drawing = draw(
      [
        [O.beginText],
        [O.setFont, ["F1", 10]],
        [O.setCharSpacing, [1]],
        [O.setWordSpacing, [2]],
        [O.setHScale, [100]],
        [O.setTextRise, [0]],
        [O.setTextMatrix, [Float32Array.from([1, 0, 0, 1, 5, 5])]],
        [
          O.showText,
          [
            [
              glyph("a"),
              -500,
              glyph(" ", { isSpace: true }),
              glyph("b", {
                accent: { fontChar: "c", offset: { x: 0.1, y: 0.2 } },
              }),
              glyph("x"),
              glyph("d", { isInFont: false }),
            ],
          ],
        ],
      ],
      source({ fontMatrix: [0.001, 0, 0, 0.001, 0, 0] }),
    );
    const [text] = shapes(drawing);
    assert.equal(text?.text, "a bxd");
    assert.equal(text?.fill, "#000000");
    assert.equal(text?.stroke, null);
    const starts = text?.subpaths.map((subpath) => subpath.start);
    // a at 5; the space after 10 + 1 and a gap of 5; b after 10 + 1 + 2 more; its accent moved.
    assert.deepEqual(starts, [
      [5, 5],
      [21, 5],
      [34, 5],
      [35, 7],
    ]);
  });

  it("moves through lines, and strokes, fills or hides the text by its mode", () => {
    const run = (mode: number) =>
      shapes(
        draw(
          [
            [O.beginText],
            [O.setFont, ["F1", 10]],
            [O.setLeading, [12]],
            [O.setTextRenderingMode, [mode]],
            [O.moveText, [0, 100]],
            [O.nextLine],
            [O.setLeadingMoveText, [10, -20]],
            [O.showText, [[glyph("a")]]],
          ],
          source({}),
        ),
      );
    const [filled] = run(0);
    assert.deepEqual(filled?.subpaths[0]?.start, [10, 68]);
    assert.deepEqual([filled?.fill, filled?.stroke], ["#000000", null]);
    const [stroked] = run(1);
    assert.deepEqual([stroked?.fill, stroked?.stroke], [null, "#000000"]);
    // Its line as wide as the space of the text makes it, not the size of its font.
    assert.equal(stroked?.strokeWidth, 1);
    const [both] = run(2);
    assert.deepEqual([both?.fill, both?.stroke], ["#000000", "#000000"]);
    assert.deepEqual(run(3), []);
    // A mode that clips as well paints as its lower bits say.
    assert.equal(run(4)[0]?.fill, "#000000");
  });

  it("notes text of a font that the PDF doesn't hold, where it lies and how large", () => {
    const drawing = draw(
      [
        [O.beginText],
        [O.setFont, ["F1", -12]],
        [O.setTextMatrix, [[1, 0, 0, 1, 20, 30]]],
        [O.showText, [[glyph("H"), glyph("i")]]],
        [O.showText, [[glyph(" ", { isSpace: true })]]],
        [O.setTextRenderingMode, [3]],
        [O.showText, [[glyph("N")]]],
      ],
      source({ missingFile: true }),
      [1, 0, 0, -1, 0, 100],
    );
    assert.deepEqual(drawing.loose, [{ text: "Hi", x: 20, y: 70, size: 12 }]);
    assert.deepEqual(drawing.drawn, []);
  });

  it("leaves out text without a font, of size 0, or of a font it doesn't know, and notes vertical text", () => {
    const drawing = draw(
      [
        [O.beginText],
        [O.showText, [[glyph("a")]]],
        [O.setFont, ["F1", 0]],
        [O.showText, [[glyph("a")]]],
        [O.setFont, ["F2", 10]],
        [O.showText, [[glyph("a")]]],
        [O.setFont, ["F1", 10]],
        [O.showText, [[glyph("a")]]],
      ],
      source({ vertical: true }),
    );
    assert.deepEqual(drawing.drawn, []);
    assert.deepEqual(drawing.leftOut, ["vertical-text"]);
  });

  it("runs the glyphs of a font of Type 3, each at its place, as the font's own operators", () => {
    const procs = new Map([
      [
        "a",
        {
          fnArray: [O.constructPath],
          argsArray: [[O.fill, [Float32Array.from(box(0, 0, 1, 1))], null]],
        },
      ],
    ]);
    const type3: PdfFont = {
      isType3Font: true,
      fontMatrix: [1, 0, 0, 1, 0, 0],
      charProcOperatorList: procs,
    };
    const drawing = draw(
      [
        [O.beginText],
        [O.setFont, ["F1", 2]],
        [O.setCharSpacing, [1]],
        [O.setWordSpacing, [1]],
        [
          O.showText,
          [
            [
              glyph("a", { width: 3, operatorListId: "a" }),
              -1000,
              glyph(" ", { width: 1, isSpace: true, operatorListId: "none" }),
              glyph("a", { width: 3, operatorListId: "a" }),
            ],
          ],
        ],
        [O.setTextRenderingMode, [3]],
        [O.showText, [[glyph("a", { width: 3, operatorListId: "a" })]]],
      ],
      source(type3),
    );
    assert.deepEqual(
      shapes(drawing).map((shape) => [
        shape.subpaths[0]?.start,
        shape.subpaths[0]?.segments[1]?.to,
      ]),
      [
        [
          [0, 0],
          [2, 2],
        ],
        [
          [13, 0],
          [15, 2],
        ],
      ],
    );
    // Without operators of its glyphs it draws nothing, and moves on.
    assert.deepEqual(
      draw(
        [
          [O.beginText],
          [O.setFont, ["F1", 2]],
          [O.showText, [[glyph("a", { width: 3, operatorListId: "a" })]]],
        ],
        source({ isType3Font: true }),
      ).drawn,
      [],
    );
  });
});

/** A picture of pixels of pdf.js. */
const image = (
  more: { [key in keyof PdfImage]?: PdfImage[key] | undefined } = {},
): PdfImage =>
  ({
    width: 2,
    height: 1,
    kind: PDF_IMAGE.rgb,
    data: Uint8Array.from([255, 0, 0, 0, 0, 255]),
    ...more,
  }) as PdfImage;

describe("the pictures of a page", () => {
  it("takes pictures of RGB, RGBA and one bit, inline and by id, into the unit square", () => {
    const store: Record<string, PdfImage> = {
      rgb: image(),
      rgba: image({
        kind: PDF_IMAGE.rgba,
        data: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]),
      }),
      gray: image({
        width: 9,
        height: 1,
        kind: PDF_IMAGE.gray1,
        data: Uint8Array.from([0b10000000, 0b10000000]),
      }),
    };
    const drawing = draw(
      [
        [O.transform, [20, 0, 0, 10, 5, 5]],
        [O.paintImageXObject, ["rgb", 2, 1]],
        [O.paintImageXObject, ["rgba", 2, 1]],
        [O.paintImageXObject, ["gray", 9, 1]],
        [O.paintInlineImageXObject, [image()]],
      ],
      { image: (id) => store[id] },
    );
    const [rgb, rgba, gray, inline] = pictures(drawing);
    assert.deepEqual(
      Array.from(rgb?.pixels ?? []),
      [255, 0, 0, 255, 0, 0, 255, 255],
    );
    assert.deepEqual(rgb?.matrix, [10, 0, 0, -10, 5, 15]);
    assert.deepEqual(Array.from(rgba?.pixels ?? []), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(
      Array.from(gray?.pixels.subarray(0, 8) ?? []),
      [255, 255, 255, 255, 0, 0, 0, 255],
    );
    assert.deepEqual(
      Array.from(gray?.pixels.subarray(32) ?? []),
      [255, 255, 255, 255],
    );
    assert.equal(inline?.columns, 2);
  });

  it("notes pictures that it can't read or that are too large, and leaves out what doesn't show", () => {
    const drawing = draw(
      [
        [O.paintImageXObject, ["gone", 2, 1]],
        [O.paintInlineImageXObject, [image({ data: null })]],
        [O.paintInlineImageXObject, [image({ data: "img_9" })]],
        [O.paintInlineImageXObject, [image({ kind: 7 })]],
        [O.paintImageXObjectRepeat, ["gone", 1, 1, [0, 0]]],
        [
          O.paintInlineImageXObject,
          [image({ width: MAX_PICTURE_PIXELS, height: 2, data: null })],
        ],
        [O.beginMarkedContentProps, ["OC", {}]],
        [O.paintImageXObject, ["gone", 2, 1]],
        [O.paintImageXObjectRepeat, ["gone", 1, 1, [0, 0]]],
        [O.paintInlineImageXObjectGroup, [image(), []]],
        [O.paintImageMaskXObject, [image()]],
        [O.paintImageMaskXObjectGroup, [[]]],
        [O.paintImageMaskXObjectRepeat, [image(), 1, 0, 0, 1, [0, 0]]],
        [O.paintSolidColorImageMask],
        [O.endMarkedContent],
        // A picture squeezed flat draws nothing.
        [O.transform, [0, 0, 0, 0, 0, 0]],
        [O.paintInlineImageXObject, [image()]],
      ],
      { visible: () => false },
    );
    assert.deepEqual(drawing.drawn, []);
    assert.deepEqual([...drawing.leftOut].sort(), [
      "large-picture",
      "unreadable-picture",
    ]);
  });

  it("repeats a picture at its places, and cuts the parts of an inline group", () => {
    const drawing = draw(
      [
        [O.paintImageXObjectRepeat, ["rgb", 10, 10, [0, 0, 20, 0]]],
        [
          O.paintInlineImageXObjectGroup,
          [
            image({
              width: 2,
              height: 2,
              data: Uint8Array.from(Array(12).keys()),
            }),
            [{ transform: [5, 0, 0, 5, 0, 30], x: 1, y: 1, w: 1, h: 1 }],
          ],
        ],
        [
          O.paintInlineImageXObjectGroup,
          [
            image({ data: null }),
            [{ transform: IDENTITY, x: 0, y: 0, w: 1, h: 1 }],
          ],
        ],
      ],
      { image: (id) => (id === "rgb" ? image() : undefined) },
    );
    const [first, second, part] = pictures(drawing);
    assert.deepEqual(first?.matrix.slice(4), [0, 10]);
    assert.deepEqual(second?.matrix.slice(4), [20, 10]);
    assert.deepEqual(Array.from(part?.pixels ?? []), [9, 10, 11, 255]);
    assert.deepEqual(drawing.leftOut, ["unreadable-picture"]);
  });

  it("paints masks in the colour of the fill, by id too, and solid masks as filled squares", () => {
    const bits = image({
      width: 3,
      height: 1,
      kind: undefined,
      data: Uint8Array.from([0b01000000]),
    });
    const drawing = draw(
      [
        [O.setFillRGBColor, ["#ff8000"]],
        [O.paintImageMaskXObject, [bits]],
        [O.paintImageMaskXObject, [{ ...bits, data: "mask_1" }]],
        [O.paintImageMaskXObject, [{ ...bits, data: "gone" }]],
        [O.paintImageMaskXObject, [{ ...bits, data: null }]],
        [
          O.paintImageMaskXObjectGroup,
          [[{ ...bits, transform: [1, 0, 0, 1, 10, 0] }]],
        ],
        [O.paintImageMaskXObjectRepeat, [bits, 2, 0, 0, 2, [0, 0, 5, 5]]],
        [O.transform, [4, 0, 0, 4, 0, 0]],
        [O.paintSolidColorImageMask],
        [O.setGState, [[["ca", 0]]]],
        [O.paintImageMaskXObject, [bits]],
      ],
      { image: (id) => (id === "mask_1" ? bits : undefined) },
    );
    const [first] = pictures(drawing);
    assert.deepEqual(
      Array.from(first?.pixels ?? []),
      [255, 128, 0, 255, 255, 128, 0, 0, 255, 128, 0, 255],
    );
    assert.equal(pictures(drawing).length, 5);
    const [solid] = shapes(drawing);
    assert.equal(solid?.fill, "#ff8000");
    assert.deepEqual(ends(solid?.subpaths ?? [])[0]?.[2], [4, 4]);
    assert.deepEqual(drawing.leftOut, ["unreadable-picture"]);
  });

  it("clips pictures to their clips by the alpha of their pixels, and hides those beyond", () => {
    const wide = image({
      width: 4,
      height: 1,
      kind: PDF_IMAGE.rgba,
      data: Uint8Array.from(Array(16).fill(255)),
    });
    const placed = [O.transform, [40, 0, 0, 10, 0, 0]] as const;
    const clipped = (steps: readonly number[], evenOdd = false) =>
      draw([
        [O.save],
        [evenOdd ? O.eoClip : O.clip],
        path(O.endPath, steps),
        placed,
        [O.paintInlineImageXObject, [wide]],
        [O.restore],
      ]);
    const alphas = (drawing: ReturnType<typeof draw>) =>
      Array.from(pictures(drawing)[0]?.pixels ?? []).filter(
        (_, at) => at % 4 === 3,
      );
    // A clip round all of it leaves it as it is.
    assert.deepEqual(
      alphas(clipped(box(-1, -1, 50, 20))),
      [255, 255, 255, 255],
    );
    // A convex clip over half of it.
    assert.deepEqual(alphas(clipped(box(0, 0, 20, 10))), [255, 255, 0, 0]);
    // A clip that isn't convex: two squares, by even and odd.
    assert.deepEqual(
      alphas(clipped([...box(0, 0, 10, 10), ...box(30, 0, 10, 10)], true)),
      [255, 0, 0, 255],
    );
    // A clip whose box misses it, or that leaves none of its pixels.
    assert.equal(clipped(box(100, 100, 5, 5)).hidden, 1);
    assert.equal(
      clipped([D.moveTo, 0, 0, D.lineTo, 1, 0, D.lineTo, 0, 1, D.closePath])
        .hidden,
      1,
    );
    const empty = draw([
      [O.clip],
      [O.constructPath, [O.endPath, [null], null]],
      placed,
      [O.paintInlineImageXObject, [wide]],
    ]);
    assert.equal(empty.hidden, 1);
  });
});
