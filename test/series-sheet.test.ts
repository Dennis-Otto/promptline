import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chosenTexts,
  columnsHtml,
  columnTexts,
  fitHtml,
  PLAN_LINES,
  planHtml,
  sheetAsk,
  sheetFit,
  sheetTable,
  textLabel,
  widthHint,
} from "../src/renderer/series-sheet.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { MAX_SERIES } from "../src/shared/document/series.ts";

const STYLE = { fill: "#000000", stroke: null, strokeWidth: 0 };

/** A text with a box of 20 × 5 mm. */
function words(id: Id, text: string, x = 46): DrawObject {
  return {
    id,
    name: id,
    kind: "text",
    transform: [1, 0, 0, 1, x, 54],
    style: STYLE,
    process: null,
    text,
    fontFamily: "Inter",
    fontSize: 5,
    d: "M 0 0 L 20.04 0 L 20.04 5 L 0 5 Z",
  };
}

/** A bauble with a name, a date, a greeting and a placeholder, and a ball around them. */
function bauble(): Document {
  const objects: DrawObject[] = [
    {
      id: "ball",
      name: "Kugel",
      kind: "ellipse",
      transform: [1, 0, 0, 1, 60, 60],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      radiusX: 30,
      radiusY: 30,
    },
    words("name", "Anna"),
    words("date", "Datum"),
    words("greeting", "Frohe Weihnachten aus dem ganzen Haus\nMuster"),
    words("place", "{Ort}"),
    { ...words("blank", ""), name: "Leer" },
  ];
  return applyAll(
    createDocument({ width: 300, height: 200 }),
    objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ).document;
}

const DESIGN = ["ball", "name", "date", "greeting", "place", "blank"];

describe("the sheet of a series of names", () => {
  it("reads the names as a table, a lone first line a column only where the design names it", () => {
    const document = bauble();
    assert.deepEqual(sheetTable(document, DESIGN, "Anna\nBen"), {
      columns: ["Ort"],
      rows: [{ Ort: "Anna" }, { Ort: "Ben" }],
    });
    assert.deepEqual(sheetTable(document, DESIGN, "Ort\nKöln").rows, [
      { Ort: "Köln" },
    ]);
    assert.deepEqual(sheetTable(document, DESIGN, "Name,Datum\nBen,1").rows, [
      { Name: "Ben", Datum: "1" },
    ]);
  });

  it("shows a text by its words in quotes, shortened, else by its name", () => {
    const document = bauble();
    assert.equal(textLabel(document, "name", "de"), "„Anna“");
    assert.equal(textLabel(document, "name"), "“Anna”");
    assert.equal(
      textLabel(document, "greeting"),
      "“Frohe Weihnachten aus dem g…”",
    );
    assert.equal(textLabel(document, "blank"), "Leer");
    assert.equal(textLabel(document, "ball"), "Kugel");
    assert.equal(textLabel(document, "gone"), "gone");
  });

  it("gives each column the text that names it, and the names the first text left", () => {
    const document = bauble();
    assert.deepEqual(columnTexts(document, DESIGN, ["Name", "Datum", "Ort"]), {
      Name: "name",
      Datum: "date",
      Ort: "place",
    });
    assert.deepEqual(columnTexts(document, DESIGN, ["Vorname", "datum"]), {
      Vorname: "name",
      datum: "date",
    });
    assert.deepEqual(columnTexts(document, ["ball"], ["Name"]), {
      Name: null,
    });
    assert.deepEqual(columnTexts(document, DESIGN, []), {});
    // Each text once, the first column first: it takes the names.
    assert.deepEqual(
      chosenTexts(["Name", "Datum", "Ort"], {
        Name: null,
        Datum: "date",
        Ort: "date",
      }),
      { text: "date", texts: { date: "Datum" } },
    );
    assert.equal(chosenTexts(["Name"], { Name: null }), null);
    assert.equal(chosenTexts(["Name"], {}), null);
  });

  it("offers the texts for a list, and a text or none for each column of a table", () => {
    const document = bauble();
    const list = columnsHtml(
      document,
      DESIGN,
      ["Name"],
      { Name: "name" },
      "de",
    );
    assert.match(
      list,
      /^<label class="series-option"><span>Namen in<\/span><select name="column" data-column="Name"><option value="name" selected>„Anna“<\/option><option value="date">„Datum“<\/option>/,
    );
    assert.doesNotMatch(list, /– keiner –/);
    const table = columnsHtml(document, DESIGN, ["Name", "Datum"], {
      Name: "name",
      Datum: null,
    });
    assert.match(
      table,
      /<span>Column “Datum”<\/span><select name="column" data-column="Datum"><option value="">— none —<\/option><option value="name">/,
    );
  });

  it("offers to fit into the width of the text, a shape around it, or at its size", () => {
    const document = bauble();
    const options = fitHtml(document, DESIGN, "name", "shape:ball", "de");
    assert.equal(
      options,
      '<option value="box">In die Textbreite</option><option value="shape:ball" selected>In „Kugel“</option><option value="none">Größe behalten</option>',
    );
    assert.match(
      fitHtml(document, DESIGN, null, "shape:gone"),
      /value="box" selected/,
    );
    assert.deepEqual(sheetFit("none", "12"), { kind: "none" });
    assert.deepEqual(sheetFit("shape:ball", ""), {
      kind: "shape",
      shape: "ball",
    });
    assert.deepEqual(sheetFit("box", " "), { kind: "box" });
    assert.deepEqual(sheetFit("box", "40,5"), { kind: "box", width: 40.5 });
    assert.equal(sheetFit("box", "0"), null);
    assert.equal(sheetFit("box", "breit"), null);
    assert.equal(widthHint(document, "name", "de"), "20");
    assert.equal(widthHint(bauble(), "ball", "de"), "60");
    assert.equal(widthHint(document, null), "");
    assert.equal(widthHint(document, "gone"), "");
  });

  it("asks only for a series it can make, and else says why in the words of the window", () => {
    const table = {
      columns: ["Name", "Datum"],
      rows: [
        { Name: "Ben", Datum: "1" },
        { Name: "Carla", Datum: "" },
      ],
    };
    const chosen = { Name: "name", Datum: "date" };
    assert.deepEqual(sheetAsk(DESIGN, table, chosen, { kind: "box" }, "nest"), {
      design: DESIGN,
      text: "name",
      texts: { name: "Name", date: "Datum" },
      rows: table.rows,
      fit: { kind: "box" },
      layout: "nest",
    });
    const why = (ask: Parameters<typeof sheetAsk>) =>
      sheetAsk(...ask) as string;
    assert.equal(
      why([
        DESIGN,
        { columns: ["Name"], rows: [] },
        chosen,
        { kind: "box" },
        "nest",
        "de",
      ]),
      "Namen einfügen, einer pro Zeile.",
    );
    assert.equal(
      why([
        DESIGN,
        {
          columns: ["Name"],
          rows: Array.from({ length: MAX_SERIES + 1 }, () => ({ Name: "A" })),
        },
        chosen,
        { kind: "box" },
        "nest",
        "de",
      ]),
      `Höchstens ${MAX_SERIES} Namen auf einmal`,
    );
    assert.equal(
      why([DESIGN, table, { Name: null }, { kind: "box" }, "rows"]),
      "Choose the text that takes the names.",
    );
    assert.equal(
      why([DESIGN, table, { Datum: "date" }, { kind: "box" }, "rows", "de"]),
      "Zeile 2 hat nichts in der Spalte „Datum“.",
    );
    assert.equal(
      why([
        DESIGN,
        { columns: ["Name"], rows: [{ Datum: "1" }] },
        { Name: "name" },
        null,
        "rows",
      ]),
      "Row 1 has nothing in the column “Name”.",
    );
    assert.equal(
      why([DESIGN, table, chosen, null, "pieces"]),
      "The width is a number of mm above 0.",
    );
  });

  it("says what becomes of the names, those that need a look listed", () => {
    assert.equal(
      planHtml(
        [
          { name: "Ben", scale: 1, missing: [], fits: true },
          { name: "Carla", scale: 0.8, missing: [], fits: true },
        ],
        "de",
      ),
      '<p class="series-summary">2 Namen, keiner stark verkleinert</p>',
    );
    const many = Array.from({ length: PLAN_LINES + 2 }, (_, at) => ({
      name: `Probe ${at + 1}`,
      scale: 0.5,
      missing: at === 0 ? ["Ł", "ő"] : [],
      fits: at !== 1,
    }));
    const html = planHtml(
      [{ name: "<Ben>", scale: 1, missing: ["Ł"], fits: true }, ...many],
      "de",
    );
    assert.match(
      html,
      /^<p class="series-summary warn">11 Namen · 10 stark verkleinert · 2 mit fehlenden Zeichen · 1 passen nicht in die Form<\/p><ul class="series-looks"><li><span class="series-name">&lt;Ben&gt;<\/span><span class="series-what">fehlt: Ł<\/span><\/li><li><span class="series-name">Probe 1<\/span><span class="series-what">50 % · fehlt: Ł ő<\/span><\/li><li><span class="series-name">Probe 2<\/span><span class="series-what">50 % · nicht in der Form<\/span><\/li>/,
    );
    assert.equal(html.match(/<li>/g)?.length, PLAN_LINES);
    assert.match(html, /<li class="series-more">und 3 weitere<\/li><\/ul>$/);
    assert.match(
      planHtml([{ name: "Jo", scale: 0.5, missing: [], fits: true }]),
      /1 names · 1 shrink a lot<\/p>.*50%/,
    );
  });
});
