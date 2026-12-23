import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dependencies,
  GlyphMatrix,
  isPdf,
  MAX_PDF_PAGES,
  noPdf,
  PDF_FILE,
  PDF_LOCKED,
  type PdfStores,
  readPdf,
  settled,
  sourceOf,
} from "../src/main/pdf-read.ts";
import { PDF_OPS } from "../src/shared/document/pdf-draw.ts";
import { pageObjects } from "../src/shared/document/pdf-import.ts";
import {
  bitmapGlyphPdf,
  clippedPdf,
  colouredPdf,
  curvePdf,
  groupPdf,
  layersPdf,
  lockedPdf,
  maskPdf,
  pagesPdf,
  picturePdf,
  planPdf,
  sizedPdf,
  textPdf,
  twoPagesPdf,
  type3Pdf,
} from "./pdf-fixtures.ts";

/** Stores of objects of pdf.js that give what they hold at once, and never what they lack. */
function stores(held: Record<string, unknown>): PdfStores {
  const store = {
    get: (id: string, callback?: (value: unknown) => void) => {
      if (callback && id in held) {
        callback(held[id]);
      }
      return held[id];
    },
    has: (id: string) => id in held,
  };
  return { objs: store, commonObjs: store };
}

const near = (actual: number | undefined, expected: number) =>
  assert.ok(
    Math.abs((actual ?? Number.NaN) - expected) < 1e-3,
    `${actual} ≉ ${expected}`,
  );

describe("which files are PDFs", () => {
  it("knows a PDF by its header and its file by its ending", () => {
    assert.equal(isPdf(sizedPdf()), true);
    assert.equal(
      isPdf(new TextEncoder().encode(`${" ".repeat(100)}%PDF-1.4`)),
      true,
    );
    assert.equal(isPdf(new TextEncoder().encode("%!PS-Adobe-3.0")), false);
    assert.equal(PDF_FILE.test("Box.AI"), true);
    assert.equal(PDF_FILE.test("Box.pdf"), true);
    assert.equal(PDF_FILE.test("Box.svg"), false);
    assert.match(noPdf("Box.ai"), /Create PDF Compatible File/);
    assert.equal(noPdf("Box.pdf"), "Box.pdf is no PDF.");
  });
});

describe("the objects that pdf.js reads", () => {
  it("come once pdf.js has them, else after a while as nothing", async () => {
    const held = stores({ a: 1 });
    assert.equal(await settled(held.objs, "a"), 1);
    assert.equal(await settled(held.objs, "b", 5), undefined);
  });

  it("are those that the operators depend on, from the store of their id", async () => {
    const page = {
      objs: stores({ img_1: { width: 1 } }).objs,
      commonObjs: stores({ g_f1: { missingFile: true } }).commonObjs,
    };
    const found = await dependencies(
      {
        fnArray: [PDF_OPS.dependency, PDF_OPS.save, PDF_OPS.dependency],
        argsArray: [["img_1", "g_f1"], null, ["img_1", "img_gone"]],
      },
      page,
      5,
    );
    assert.deepEqual(
      [...found],
      [
        ["img_1", { width: 1 }],
        ["g_f1", { missingFile: true }],
        ["img_gone", undefined],
      ],
    );
  });

  it("give the drawing its fonts, the outlines of their glyphs, its pictures and its layers", () => {
    const font = { fontMatrix: [0.001, 0, 0, 0.001, 0, 0] };
    const source = sourceOf(
      new Map<string, unknown>([
        ["g_f1", font],
        ["g_f2", "Error: bad font"],
        ["img_1", { width: 2, height: 1 }],
        ["img_2", null],
      ]),
      stores({ g_f1_path_A: { path: [0, 1, 1] } }),
      (properties) => properties === "on",
    );
    assert.equal(source.font("g_f1"), font);
    // A font that couldn't be read, or that never came, counts as one the PDF doesn't hold.
    assert.deepEqual(source.font("g_f2"), { missingFile: true });
    assert.deepEqual(source.font("g_f3"), { missingFile: true });
    assert.deepEqual(source.glyph("g_f1", "A"), [0, 1, 1]);
    assert.equal(source.glyph("g_f1", "B"), undefined);
    assert.deepEqual(source.image("img_1"), { width: 2, height: 1 });
    assert.equal(source.image("img_2"), undefined);
    assert.equal(source.visible("on"), true);
    assert.equal(source.visible("off"), false);
  });
});

describe("a PDF read with pdf.js", () => {
  it("reads a page true to size: 1 pt is 25.4/72 mm, y down from its top", async () => {
    const read = await readPdf(sizedPdf());
    assert.equal(read.count, 1);
    const [page] = read.pages;
    near(page?.width, 120);
    near(page?.height, 80);
    const [rect] = pageObjects(page as never).shapes;
    assert.equal(rect?.kind, "rect");
    assert.deepEqual(rect?.transform, [1, 0, 0, 1, 10, 10]);
    near((rect as { width: number }).width, 100);
    near((rect as { height: number }).height, 50);
    // 1 pt wide.
    near(rect?.style.strokeWidth, 0.3528);
  });

  it("reads paths of several colours, CMYK and grey among them", async () => {
    const [page] = (await readPdf(colouredPdf())).pages;
    const { shapes } = pageObjects(page as never);
    assert.deepEqual(
      shapes.map((each) => [each.kind, each.style.stroke ?? each.style.fill]),
      [
        ["rect", "#ff0000"],
        ["path", "#0000ff"],
        ["path", "#000000"],
        ["rect", "#00ab4f"],
      ],
    );
  });

  it("reads curves as curves", async () => {
    const [page] = (await readPdf(curvePdf())).pages;
    const [circle, wave] = pageObjects(page as never).shapes as readonly {
      d: string;
    }[];
    assert.equal((circle?.d.match(/C/g) ?? []).length, 4);
    assert.match(circle?.d ?? "", /^M50 30 C50 18\.95\d* 41\.04\d* 10 30 10/);
    assert.match(circle?.d ?? "", / Z$/);
    // v and y, which repeat a point of the curve as a control.
    assert.equal(wave?.d, "M5 55 C5 55 10 45 15 55 C20 45 25 55 25 55");
  });

  it("reads each page, or those asked for, and refuses a page it hasn't", async () => {
    const two = await readPdf(twoPagesPdf());
    assert.deepEqual(
      two.pages.map((page) => [page.number, Math.round(page.width)]),
      [
        [1, 100],
        [2, 50],
      ],
    );
    const second = await readPdf(twoPagesPdf(), [2]);
    assert.deepEqual(
      second.pages.map((page) => page.number),
      [2],
    );
    await assert.rejects(
      readPdf(twoPagesPdf(), [3]),
      /no page 3: it has 2 pages/,
    );
    await assert.rejects(
      readPdf(sizedPdf(), [1.5]),
      /no page 1.5: it has 1 page\./,
    );
  });

  it("reads the first 50 pages of a longer PDF", async () => {
    const many = pagesPdf(
      Array.from({ length: MAX_PDF_PAGES + 2 }, () => ({
        width: 10,
        height: 10,
        content: "0 0 m 1 1 l S",
      })),
    );
    const read = await readPdf(many);
    assert.equal(read.count, MAX_PDF_PAGES + 2);
    assert.equal(read.pages.length, MAX_PDF_PAGES);
  });

  it("draws the text of a font that the PDF holds, and notes that of one it only names", async () => {
    const [page] = (await readPdf(textPdf())).pages;
    const [text] = pageObjects(page as never).shapes;
    assert.equal(text?.name, "AA A");
    // Three boxes of the glyph A, 10 pt high: 7 pt of 1000 units.
    assert.equal(((text as { d: string }).d.match(/M/g) ?? []).length, 3);
    assert.equal(page?.drawing.loose.length, 1);
    const [loose] = page?.drawing.loose ?? [];
    assert.equal(loose?.text, "Hello");
    near(loose?.x, 10);
    near(loose?.y, 40);
    near(loose?.size, (12 * 25.4) / 72);
  });

  it("draws the glyphs of a font of Type 3 by their own operators", async () => {
    const [page] = (await readPdf(type3Pdf())).pages;
    const squares = pageObjects(page as never).shapes;
    assert.equal(squares.length, 2);
    assert.equal(squares[0]?.style.fill, "#00ff00");
    near((squares[0] as { width: number }).width, (10 * 25.4) / 72);
  });

  it("draws a glyph of Type 3 that is a bitmap as its outline, through a matrix of its own", async () => {
    const [page] = (await readPdf(bitmapGlyphPdf())).pages;
    const [glyph] = pageObjects(page as never).shapes as readonly {
      d: string;
    }[];
    // The top left and the bottom right pixel, each 10 pt / 2 = 1.7639 mm wide.
    assert.equal(
      glyph?.d,
      "M10 36.4722 L10 38.2361 L11.7639 38.2361 L11.7639 40 L13.5278 40 L13.5278 38.2361 L11.7639 38.2361 L11.7639 36.4722 L10 36.4722",
    );
    assert.equal(page?.drawing.loose.length, 0);
    const scaled = new GlyphMatrix().scaleSelf(2).translateSelf(1);
    assert.deepEqual(
      [scaled.a, scaled.b, scaled.c, scaled.d, scaled.e, scaled.f],
      [2, 0, 0, 2, 2, 0],
    );
    const both = new GlyphMatrix().scaleSelf(0.5, -0.25).translateSelf(0, -4);
    assert.deepEqual(
      [both.a, both.b, both.c, both.d, both.e, both.f],
      [0.5, 0, -0, -0.25, 0, 1],
    );
  });

  it("takes pictures, inline ones and masks, and clips them", async () => {
    const [page] = (await readPdf(picturePdf())).pages;
    const pictures = pageObjects(page as never).pictures;
    assert.deepEqual(
      pictures.map((each) => [
        Math.round(each.width),
        Math.round(each.height),
        each.transform.map((value) => Math.round(value)),
      ]),
      [
        [40, 20, [1, 0, 0, 1, 10, 10]],
        [10, 10, [1, 0, 0, 1, 60, 10]],
        [40, 5, [1, 0, 0, 1, 10, 60]],
        [30, 30, [1, 0, 0, 1, 60, 60]],
      ],
    );
  });

  it("clips paths, hides those that a clip hides, and moves forms", async () => {
    const [page] = (await readPdf(clippedPdf())).pages;
    assert.equal(page?.drawing.hidden, 1);
    assert.equal(page?.drawing.partly, 1);
    const shapes = pageObjects(page as never).shapes;
    assert.equal((shapes[0] as { d: string }).d, "M10 20 L30 20");
    assert.deepEqual(shapes[2]?.transform, [1, 0, 0, 1, 50, 80]);
  });

  it("moves a transparency group once, and keeps the outline along its box closed", async () => {
    const [page] = (await readPdf(groupPdf())).pages;
    const [square, line] = pageObjects(page as never).shapes;
    // Moved twice, all of it lay out of the group's own box, and none came in.
    assert.equal(page?.drawing.hidden, 0);
    assert.equal(square?.kind, "rect");
    assert.deepEqual(square?.transform, [1, 0, 0, 1, 50, 80]);
    assert.equal((line as { d: string }).d, "M50 75 L70 75");
  });

  it("leaves out what a soft mask is made of, and says that its transparency is gone", async () => {
    const [page] = (await readPdf(maskPdf())).pages;
    assert.deepEqual(
      pageObjects(page as never).shapes.map(({ style, transform }) => [
        style.fill ?? style.stroke,
        ...transform.slice(4),
      ]),
      [
        ["#000000", 10, 10],
        ["#ff0000", 70, 70],
      ],
    );
    assert.deepEqual(page?.drawing.leftOut, ["mask"]);
  });

  it("reads a plan turned, cropped and in units of its own, its folds apart from its cuts", async () => {
    const [page] = (await readPdf(planPdf())).pages;
    near(page?.width, 40);
    near(page?.height, 80);
    const { shapes, dashed } = pageObjects(page as never);
    const [outline, fold] = shapes;
    // The bottom left corner of the file is the top left one of the page as it shows.
    assert.deepEqual(outline?.transform, [1, 0, 0, 1, 0, 0]);
    near((outline as { width: number }).width, 10);
    near((outline as { height: number }).height, 20);
    assert.match(
      (fold as { d: string }).d,
      /^M0 10(?:\.0001)? L10(?:\.0001)? 10/,
    );
    assert.deepEqual(dashed, [false, true]);
    assert.deepEqual(page?.drawing.leftOut, ["dash"]);
  });

  it("leaves out what a hidden layer of the PDF holds", async () => {
    const [page] = (await readPdf(layersPdf())).pages;
    const shapes = pageObjects(page as never).shapes;
    assert.deepEqual(
      shapes.map((each) => each.style.stroke),
      ["#ff0000"],
    );
  });

  it("refuses what is no PDF, one locked by a password, and one it can't read", async () => {
    await assert.rejects(
      readPdf(new TextEncoder().encode("%!PS-Adobe-3.0")),
      /The file is no PDF/,
    );
    await assert.rejects(readPdf(lockedPdf()), (error: Error) => {
      assert.equal(error.message, PDF_LOCKED);
      return true;
    });
    await assert.rejects(
      readPdf(new TextEncoder().encode("%PDF-1.7\nnothing more")),
      /The PDF can't be read/,
    );
  });
});
