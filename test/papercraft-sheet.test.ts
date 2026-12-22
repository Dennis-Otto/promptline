import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nestLookText } from "../src/renderer/page.ts";
import {
  PAPER_SHEET_START,
  type PaperMadeShown,
  papercraftSheetHtml,
  paperMadeLines,
  paperSheetAsk,
  paperSheetState,
} from "../src/renderer/papercraft-sheet.ts";
import { createDocument } from "../src/shared/document/model.ts";

const START = PAPER_SHEET_START;

describe("the sheet of papercraft", () => {
  it("starts with a low-poly ball as large as the C1's mat takes it", () => {
    const html = papercraftSheetHtml(START);
    assert.match(html, /<option value="ball" selected>Ball<\/option>/);
    assert.match(html, /name="diameter" value="80"/);
    assert.match(html, /name="sides" value="12"/);
    assert.match(html, /<option value="mat" selected>C1 mat<\/option>/);
    assert.match(html, /name="fit" checked/);
    assert.doesNotMatch(html, /name="size"/);
    assert.doesNotMatch(html, /name="color"/);
    assert.match(html, /data-papercraft="cancel"/);
    assert.deepEqual(paperSheetAsk(START), {
      source: {
        kind: "shape",
        shape: { kind: "ball", diameter: 80, sides: 12, rings: 6 },
      },
      machine: "c1",
      sheet: "mat",
      folds: "score",
      print: "none",
      color: "#74c0fc",
      tabs: true,
      numbers: true,
      fit: true,
      name: "Ball",
      names: {
        piece: "piece",
        outline: "outline",
        mountain: "mountain folds",
        valley: "valley folds",
        numbers: "numbers",
        print: "print",
        cutLayer: "Cut",
        scoreLayer: "Score",
        numberLayer: "Numbers",
        printLayer: "Print",
        lineLayer: "Lines",
        step: "Add papercraft of {name}",
      },
    });
    // In German, the paper and its step are German, and a shape keeps its own name.
    const german = paperSheetAsk({ ...START, shape: "box" }, "de") as {
      name: string;
      names: { outline: string; step: string };
    };
    assert.equal(german.name, "Quader");
    assert.equal(german.names.outline, "Umriss");
    assert.equal(german.names.step, "Papercraft von {name} hinzufügen");
    assert.equal(
      "name" in (paperSheetAsk({ ...START, source: "file" }) as object),
      false,
    );
  });

  it("shows the fields of each model, in the language", () => {
    const de = papercraftSheetHtml({ ...START, shape: "box" }, "de");
    assert.match(de, /Breite/);
    assert.match(de, /name="width" value="60"/);
    const file = papercraftSheetHtml({ ...START, source: "file" });
    assert.match(file, /No file chosen/);
    assert.match(file, /data-papercraft="file"/);
    assert.match(
      papercraftSheetHtml({ ...START, source: "file", file: "<a>.stl" }),
      /&lt;a&gt;\.stl/,
    );
    assert.match(
      papercraftSheetHtml({ ...START, source: "solidcraft" }),
      /name="body"/,
    );
    assert.match(
      papercraftSheetHtml({ ...START, source: "design" }),
      /name="part"/,
    );
    const sized = papercraftSheetHtml({
      ...START,
      fit: false,
      print: "colors",
      numbers: { diameter: "70,5" },
    });
    assert.match(sized, /name="size"/);
    assert.match(sized, /type="color" name="color"/);
    assert.match(sized, /name="diameter" value="70,5"/);
    // The X1 prints nothing, the O1 perforates nothing, and only the C1 has the mat.
    const x1 = papercraftSheetHtml({ ...START, machine: "x1", sheet: "a4" });
    assert.doesNotMatch(x1, /value="mat"/);
    assert.doesNotMatch(x1, /value="colors"/);
    assert.match(x1, /value="perforate"/);
    assert.doesNotMatch(
      papercraftSheetHtml({ ...START, machine: "o1", sheet: "a4" }),
      /value="perforate"/,
    );
  });

  it("follows the fields as typed, a machine with its own sheet", () => {
    const x1 = paperSheetState(START, {
      machine: "x1",
      sheet: "mat",
      print: "colors",
      folds: "perforate",
      fit: "false",
      size: "120",
      tabs: "false",
      marks: "false",
      color: "#ff0000",
      faces: "200",
      body: "B",
      part: "P",
    });
    assert.equal(x1.sheet, "a4");
    assert.equal(x1.print, "none");
    assert.equal(x1.folds, "perforate");
    assert.equal(x1.fit, false);
    assert.equal(x1.size, "120");
    assert.equal(x1.tabs, false);
    assert.equal(x1.marks, false);
    assert.equal(x1.color, "#ff0000");
    assert.equal(x1.body, "B");
    assert.equal(x1.part, "P");
    const o1 = paperSheetState(x1, {
      machine: "o1",
      folds: "perforate",
      print: "picture",
    });
    assert.equal(o1.folds, "score");
    assert.equal(o1.print, "picture");
    assert.equal(o1.sheet, "a4");
    // The same machine keeps the sheet chosen; the mat without the C1 becomes A4.
    assert.equal(paperSheetState(o1, { sheet: "a3" }).sheet, "a3");
    assert.equal(paperSheetState({ ...o1, sheet: "mat" }, {}).sheet, "a4");
    assert.equal(
      paperSheetState(o1, { color: "red", machine: "x9" }).color,
      "#ff0000",
    );
    // Numbers of the shape stay as typed, and go with another shape.
    const typed = paperSheetState(START, {
      shape: "ball",
      diameter: "90",
      sides: "x",
    });
    assert.deepEqual(typed.numbers, { diameter: "90", sides: "x" });
    assert.deepEqual(
      paperSheetState(typed, { shape: "box", source: "design" }).numbers,
      {},
    );
    assert.equal(paperSheetState(typed, { source: "file" }).source, "file");
  });

  it("asks the main process for each model, or says what is wrong", () => {
    const shape = (numbers: Record<string, string>) =>
      paperSheetAsk({ ...START, shape: "cone", numbers });
    assert.deepEqual(
      (shape({ diameter: "50", top: "0", sides: "12" }) as { source: unknown })
        .source,
      {
        kind: "shape",
        shape: { kind: "cone", diameter: 50, top: 0, height: 70, sides: 12 },
      },
    );
    // What the shape doesn't take, the sheet says before it closes.
    for (const sides of ["4.5", "2", "65", ""]) {
      assert.equal(shape({ sides }), "Sides is a number from 3 to 64.");
    }
    assert.equal(shape({ top: "-1" }), "Top is a number from 0 to 2000.");
    for (const height of ["0", "-1", "3000", "high"]) {
      assert.equal(
        shape({ height }),
        "Height is a number above 0, at most 2000.",
      );
    }
    assert.equal(
      paperSheetAsk({ ...START, numbers: { rings: "1" } }, "de"),
      "Ringe ist eine Zahl von 2 bis 32.",
    );
    assert.deepEqual(
      (paperSheetAsk({ ...START, source: "file" }) as { source: unknown })
        .source,
      { kind: "file" },
    );
    assert.deepEqual(
      (
        paperSheetAsk({ ...START, source: "solidcraft", body: " B " }) as {
          source: unknown;
        }
      ).source,
      { kind: "solidcraft", body: "B" },
    );
    assert.deepEqual(
      (paperSheetAsk({ ...START, source: "solidcraft" }) as { source: unknown })
        .source,
      { kind: "solidcraft" },
    );
    assert.deepEqual(
      (
        paperSheetAsk({ ...START, source: "design", part: "Lid" }) as {
          source: unknown;
        }
      ).source,
      { kind: "design", part: "Lid" },
    );
    assert.deepEqual(
      (paperSheetAsk({ ...START, source: "design" }) as { source: unknown })
        .source,
      { kind: "design" },
    );
    const sized = paperSheetAsk({
      ...START,
      fit: false,
      size: "120,5",
      faces: "200",
    });
    assert.equal((sized as { size: number }).size, 120.5);
    assert.equal((sized as { faces: number }).faces, 200);
    assert.equal(
      (paperSheetAsk({ ...START, fit: false, size: " " }) as { size?: number })
        .size,
      undefined,
    );
    assert.equal(
      paperSheetAsk({ ...START, fit: false, size: "2" }, "de"),
      "Größe ist eine Zahl von 5 bis 3000.",
    );
    assert.equal(
      paperSheetAsk({ ...START, fit: false, size: "x" }),
      "Size is a number from 5 to 3000.",
    );
    assert.equal(
      paperSheetAsk({ ...START, faces: "2" }),
      "Faces at most is a number from 4 to 3000.",
    );
    assert.equal(
      paperSheetAsk({ ...START, faces: "20.5" }),
      "Faces at most is a number from 4 to 3000.",
    );
    assert.equal(
      paperSheetAsk({ ...START, faces: "many" }),
      "Faces at most is a number from 4 to 3000.",
    );
  });

  it("says what it made, and what the user should know", () => {
    const made: PaperMadeShown = {
      name: "Ball",
      sheets: 2,
      plate: 0,
      stopped: false,
      pictureLost: false,
      report: {
        pieces: 3,
        seams: 40,
        triangles: 1280,
        simplified: null,
        open: 0,
        crowded: 0,
      },
    };
    assert.deepEqual(paperMadeLines(made), [
      "Ball: 3 pieces with 40 glued edges on 2 sheets.",
    ]);
    const all = paperMadeLines(
      {
        ...made,
        stopped: true,
        pictureLost: true,
        report: { ...made.report, simplified: 300, open: 4, crowded: 2 },
      },
      "de",
    );
    assert.equal(all.length, 6);
    // One of each in the singular, and paper after the sheets that the drawing fills.
    assert.deepEqual(
      paperMadeLines(
        {
          ...made,
          sheets: 1,
          plate: 2,
          report: { ...made.report, pieces: 1, seams: 1 },
        },
        "de",
      ),
      [
        "Ball: 1 Teil mit 1 Klebekante auf 1 Bogen.",
        "Es liegt ab Bogen 3, nach den Bögen, die die Zeichnung schon füllt.",
      ],
    );
    assert.equal(
      all[1],
      "Das Modell wurde von 1280 auf 300 Dreiecke vereinfacht.",
    );
  });

  it("shows the pieces as they are laid", () => {
    assert.deepEqual(
      nestLookText(
        { kind: "unfolding", document: createDocument(), laid: 2, of: 5 },
        "de",
      ),
      { title: "Auffalten", detail: "2 von 5 Teilen gelegt" },
    );
  });
});
