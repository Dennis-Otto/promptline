/** The sheet that traces a picture in its colours: its rows, its preview and its swatches. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  colorsPreviewSvg,
  colorsSizeText,
  readVectorizeSheet,
  rowShows,
  swatchesHtml,
  vectorizeSheetHtml,
} from "../src/renderer/vectorize-sheet.ts";
import { createDocument, type Picture } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { colorTracedEdit } from "../src/shared/document/trace-colors.ts";

const FLAG = [
  { color: "#c92a2a", d: "M 0 0 L 4 0 L 4 4 Z" },
  { color: "#1864ab", d: "M 8 0 L 10 0 L 10 4 Z M 12 0 L 14 0 L 14 4 Z" },
];

describe("the sheet of a picture in colours", () => {
  it("shows the count of its colours, and not the rows of one drawing", () => {
    const html = vectorizeSheetHtml(null, "de", "colors");
    assert.match(
      html,
      /<option value="colors" selected>In Farben \(Vinyl, Ebenen\)</,
    );
    assert.match(
      html,
      /<div class="setting" data-row="colors"><span title="[^"]+">Farben</,
    );
    assert.match(
      html,
      /name="colors" min="2" max="16" step="1" value="6" aria-label="Farben"><output class="vector-value">6</,
    );
    assert.match(html, /<input type="checkbox" name="keepPicture" checked>/);
    assert.match(
      html,
      /<ul class="vector-swatches" aria-label="Die Farben der Zeichnungen" data-row="colors"><\/ul>/,
    );
    for (const name of ["prepare", "smoothness"]) {
      assert.match(
        html,
        new RegExp(`data-row="drawing" hidden>.*<select name="${name}"`),
      );
    }
    // One drawing has none of it, and leaves the picture out as before.
    const one = vectorizeSheetHtml();
    assert.match(one, /<div class="setting" data-row="colors" hidden>/);
    assert.match(one, /<input type="checkbox" name="keepPicture">/);
    assert.deepEqual(
      [
        rowShows(undefined, "colors"),
        rowShows("colors", "outline"),
        rowShows("drawing", "centerline"),
        rowShows("drawing", "colors"),
      ],
      [true, false, true, false],
    );
  });

  it("reads 2 to 16 colours and the specks, whatever the rows of one drawing say", () => {
    const read = (values: Record<string, string | boolean>) =>
      readVectorizeSheet({ mode: "colors", threshold: "300", ...values }, "de");
    assert.deepEqual(
      read({ colors: "4", speck: "0,5", keepPicture: true, svg: true }),
      {
        mode: "colors",
        colors: 4,
        speck: 0.5,
        keepPicture: true,
        svg: true,
      },
    );
    const count = (colors: string) =>
      (read({ colors }) as { colors: number }).colors;
    assert.deepEqual([count("1"), count("99"), count("")], [2, 16, 6]);
    assert.equal(read({ speck: "-1" }), "Krümel sind 0 bis 100 mm² groß.");
  });

  it("draws each area in its colour, names the colours and counts their shapes", () => {
    assert.equal(
      colorsPreviewSvg(FLAG, 20, 10),
      '<svg class="vector-drawing" aria-hidden="true" viewBox="0 0 20 10" preserveAspectRatio="none">' +
        `<path class="colors" fill="#c92a2a" d="${FLAG[0]?.d}"></path><path class="colors" fill="#1864ab" d="${FLAG[1]?.d}"></path></svg>`,
    );
    assert.match(
      swatchesHtml(FLAG),
      /^<li><svg class="vector-swatch" viewBox="0 0 1 1" aria-hidden="true"><rect width="1" height="1" fill="#c92a2a"><\/rect><\/svg>#c92a2a<\/li><li>/,
    );
    assert.equal(
      colorsSizeText(FLAG),
      "2 colours besides the paper. 3 shapes, 9 points.",
    );
    assert.equal(
      colorsSizeText(FLAG.slice(0, 1), "de"),
      "1 Farbe außer dem Papier. 1 Formen, 3 Punkte.",
    );
  });

  it("lays the drawings above the picture, or in its place", () => {
    const start = createDocument({ width: 100, height: 100 });
    const layer = start.layers[0]?.id as string;
    const photo: Picture = {
      id: "photo",
      kind: "image",
      name: "Flag",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 20,
      height: 10,
      src: "data:image/png;base64,AAAA",
    };
    const document = applyAll(start, [
      { type: "add-object", layer, index: 0, object: photo },
    ]).document;
    const objects = (keep: boolean) => {
      const made = colorTracedEdit(
        document,
        "photo",
        FLAG,
        "Flag traced",
        keep,
      );
      assert.ok(made);
      return applyAll(document, made.operations).document.layers[0]?.objects;
    };
    assert.deepEqual(objects(true), ["photo", "path-1", "path-2"]);
    assert.deepEqual(objects(false), ["path-1", "path-2"]);
  });
});
