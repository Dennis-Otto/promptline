import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  columnHints,
  designTexts,
  type FontOf,
  fittedText,
  NAME_COLUMN,
  nameOf,
  nameTable,
  type PersonalRequest,
  personalCopies,
  personalLabel,
  personalLine,
  personalPlan,
  personalRequest,
  personalTextIds,
  planProblems,
  SHRUNK,
  shapesAround,
  textColumns,
  wholeDesign,
  wordsFor,
} from "../src/shared/document/personalize.ts";
import { MAX_SERIES } from "../src/shared/document/series.ts";
import { singleLineFont } from "../src/shared/document/single-line.ts";
import { cellsOf } from "../src/shared/document/table.ts";
import {
  capShare,
  FONT_FAMILY,
  textOutline,
  textWidth,
} from "../src/shared/document/text.ts";

const font = mainFont();
const fontOf: FontOf = (family) =>
  family === FONT_FAMILY ? font : singleLineFont(family);
const FILLED = { fill: "#000000", stroke: null, strokeWidth: 0 };
const LINE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A text in Inter at a place, with its outline. */
function words(
  id: Id,
  text: string,
  more: Partial<TextObject> = {},
): TextObject {
  const size = more.fontSize ?? 10;
  const d = textOutline(font, text, size);
  return {
    id,
    name: id,
    kind: "text",
    transform: [1, 0, 0, 1, 46, 54],
    style: FILLED,
    process: null,
    text,
    fontFamily: FONT_FAMILY,
    fontSize: size,
    ...(d ? { d } : {}),
    ...more,
  };
}

/** A circle around a centre. */
function circle(id: Id, x: number, y: number, radius: number): DrawObject {
  return {
    id,
    name: id === "ball" ? "Kugel" : id,
    kind: "ellipse",
    transform: [1, 0, 0, 1, x, y],
    style: LINE,
    process: null,
    radiusX: radius,
    radiusY: radius,
  };
}

/** A drawing of objects on its first layer, each in the group of `group` where given. */
function drawing(
  objects: readonly DrawObject[],
  groups: Readonly<Record<Id, string>> = {},
): Document {
  return applyAll(createDocument({ width: 400, height: 300 }), [
    ...Object.entries(groups).map(
      ([id, name]): Operation => ({ type: "add-group", group: { id, name } }),
    ),
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

/** A bauble: a ball, an eye and a name in a group, and a line beside it. */
function bauble(name: Partial<TextObject> = {}): Document {
  return drawing(
    [
      { ...circle("ball", 60, 60, 30), group: "g" },
      { ...circle("eye", 60, 26, 3), group: "g" },
      { ...words("name", "Anna", name), group: "g" },
      {
        id: "hanger",
        name: "Hanger",
        kind: "path",
        d: "M 0 0 L 10 0",
        transform: [1, 0, 0, 1, 150, 150],
        style: LINE,
        process: null,
      },
    ],
    { g: "Muster" },
  );
}

/** The middle of the ink of a text in the drawing, in mm. */
function inkMiddle(object: TextObject): [number, number] {
  const box = boxOf({ ...object, kind: "path", d: object.d ?? "" } as never);
  assert.ok(box);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

const request = (
  document: Document,
  rows: readonly Record<string, string>[],
  more: Partial<PersonalRequest> = {},
): PersonalRequest =>
  personalRequest(document, {
    design: ["ball", "eye", "name"],
    rows,
    ...more,
  });

describe("a series of names", () => {
  it("reads the cells of a line, a cell in quotes holding the separator", () => {
    assert.deepEqual(cellsOf('"Müller, Anna", Köln', ","), [
      "Müller, Anna",
      "Köln",
    ]);
    assert.deepEqual(cellsOf('"Er sagt ""Hi""";x', ";"), ['Er sagt "Hi"', "x"]);
    assert.deepEqual(cellsOf('ab"c,d', ","), ['ab"c', "d"]);
    assert.deepEqual(cellsOf("", ","), [""]);
  });

  it("reads names, one per line, or a table whose first line names its columns", () => {
    // A list fills the first hint, else Name; empty lines are left out.
    assert.deepEqual(nameTable(" Anna \n\nBen\r\n", ["Vorname"]), {
      columns: ["Vorname"],
      rows: [{ Vorname: "Anna" }, { Vorname: "Ben" }],
    });
    assert.deepEqual(nameTable("Anna").rows, [{ [NAME_COLUMN]: "Anna" }]);
    assert.deepEqual(nameTable(""), { columns: ["Name"], rows: [] });
    // Tabs and semicolons make a table; an empty header names its column by its place.
    assert.deepEqual(nameTable("Name\t\tOrt\nAnna\t24.12.\tKöln\nBen"), {
      columns: ["Name", "Column 2", "Ort"],
      rows: [
        { Name: "Anna", "Column 2": "24.12.", Ort: "Köln" },
        { Name: "Ben", "Column 2": "", Ort: "" },
      ],
    });
    // An empty first cell copied from a spreadsheet stays empty: the date is no name.
    assert.deepEqual(
      nameTable("Name\tDatum\n\t24.12.2026\nAnna\t1.1.2027\t").rows,
      [
        { Name: "", Datum: "24.12.2026" },
        { Name: "Anna", Datum: "1.1.2027" },
      ],
    );
    assert.deepEqual(nameTable("\uFEFF\tName\n1\tAnna"), {
      columns: ["Column 1", "Name"],
      rows: [{ "Column 1": "1", Name: "Anna" }],
    });
    // A list set in by a tab is a list.
    assert.deepEqual(nameTable("\tAnna\n\tBen").rows, [
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
    assert.deepEqual(nameTable("Name;Ort\nAnna;Köln").rows, [
      { Name: "Anna", Ort: "Köln" },
    ]);
    // Commas make a table only where the first line names a column that the design knows.
    assert.deepEqual(nameTable("name,Datum\nAnna,24.12.").rows, [
      { name: "Anna", Datum: "24.12." },
    ]);
    assert.deepEqual(nameTable("Datum,Ort\n1,2", ["Datum"]).columns, [
      "Datum",
      "Ort",
    ]);
    assert.deepEqual(nameTable("Müller, Anna\nBen").rows, [
      { Name: "Müller, Anna" },
      { Name: "Ben" },
    ]);
    // A first line of one word is a header only where it is Name or one of `lone`.
    assert.deepEqual(nameTable("Name\nAnna\nBen").rows, [
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
    assert.deepEqual(nameTable("Anna\nBen", ["Anna"]).rows, [
      { Anna: "Anna" },
      { Anna: "Ben" },
    ]);
    assert.deepEqual(
      nameTable("Vorname\nAnna", ["Vorname"], ["Vorname"]).rows,
      [{ Vorname: "Anna" }],
    );
  });

  it("takes the groups of a design whole, and its texts and their words as hints", () => {
    const document = bauble();
    assert.deepEqual(wholeDesign(document, ["name"]), ["ball", "eye", "name"]);
    assert.deepEqual(wholeDesign(document, ["hanger", "gone"]), ["hanger"]);
    const signed = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: words("date", "{Datum}"),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 5,
        object: words("lines", "Frohe\nWeihnachten"),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 6,
        object: words("blank", " "),
      },
    ]).document;
    const design = ["ball", "name", "date", "lines", "blank"];
    assert.deepEqual(
      designTexts(signed, design).map((each) => each.id),
      ["name", "date", "lines", "blank"],
    );
    assert.deepEqual(columnHints(signed, design), ["Datum", "Anna", "{Datum}"]);
  });

  it("gives each text the column that its words name, and the names the first left", () => {
    const document = drawing([
      words("name", "Anna"),
      words("date", "Datum"),
      words("place", "{Ort}"),
    ]);
    const design = ["name", "date", "place"];
    assert.deepEqual(
      textColumns(document, design, "name", ["Datum", "Name", "Ort"]),
      { date: "Datum", name: "Name" },
    );
    // A text whose placeholders take their columns keeps them by their names.
    assert.deepEqual(textColumns(document, design, "place", ["Ort"]), {});
    // Where every column is taken, the names take the first; with none, nothing.
    assert.deepEqual(textColumns(document, design, "name", ["Datum"]), {
      date: "Datum",
      name: "Datum",
    });
    assert.deepEqual(textColumns(document, design, "name", []), {});
    // The words of a text for a row: its placeholders, else its column, else as they are.
    const place = document.objects.place as TextObject;
    const name = document.objects.name as TextObject;
    assert.equal(wordsFor(place, { Ort: "Köln" }, "Name"), "Köln");
    assert.equal(wordsFor(name, { Name: "Ben" }, "Name"), "Ben");
    assert.equal(wordsFor(name, { Name: "Ben" }, "Fehlt"), "");
    assert.equal(wordsFor(name, { Name: "Ben" }, undefined), "Anna");
    assert.deepEqual(
      personalTextIds(document, {
        design,
        texts: { name: "Name" },
        rows: [{ Name: "Ben", Ort: "Köln" }],
      }),
      ["name", "place"],
    );
  });

  it("finds the closed shapes around a text, the smallest first", () => {
    const document = applyAll(bauble(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: circle("plate", 60, 60, 80),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 5,
        object: circle("far", 300, 200, 10),
      },
    ]).document;
    const design = ["plate", "ball", "eye", "name", "hanger", "far"];
    assert.deepEqual(shapesAround(document, design, "name"), ["ball", "plate"]);
    assert.deepEqual(shapesAround(document, design, "gone"), []);
  });

  it("names each copy by the column of its text, its placeholders, or its row", () => {
    const document = drawing([words("name", "{Vorname} {Name}")]);
    const asked = { text: "name", texts: {} };
    assert.equal(
      nameOf(document, asked, { Vorname: "Anna", Name: "Muster" }, 0),
      "Anna Muster",
    );
    assert.equal(nameOf(document, asked, { Ort: "Köln" }, 2), "Köln");
    assert.equal(nameOf(document, asked, { Ort: "" }, 2), "3");
    assert.equal(
      nameOf(document, { text: "name", texts: { name: "Ort" } }, {}, 0),
      "1",
    );
  });

  it("checks what is asked, and fills in what it leaves out", () => {
    const document = bauble();
    const made = request(document, [{ Name: "Ben" }]);
    assert.deepEqual(made, {
      design: ["ball", "eye", "name"],
      text: "name",
      texts: { name: "Name" },
      rows: [{ Name: "Ben" }],
      fit: { kind: "box" },
    });
    const refused = (
      ask: Parameters<typeof personalRequest>[1],
      shown = document,
    ) => assert.throws(() => personalRequest(shown, ask), DocumentError);
    refused({ design: ["hanger"], rows: [{ Name: "Ben" }] });
    refused({ design: ["name"], rows: [] });
    refused({
      design: ["name"],
      rows: Array.from({ length: MAX_SERIES + 1 }, (_, at) => ({
        Name: `${at}`,
      })),
    });
    // With several texts, the one whose words name a column, else the call names one.
    const two = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: { ...words("date", "Datum"), group: "g" },
      },
    ]).document;
    assert.equal(
      personalRequest(two, { design: ["name"], rows: [{ Datum: "24.12." }] })
        .text,
      "date",
    );
    assert.throws(
      () => personalRequest(two, { design: ["name"], rows: [{ Name: "Ben" }] }),
      /2 texts: name the one that takes the names, name \(name\), date \(date\)/,
    );
    assert.throws(
      () =>
        personalRequest(document, {
          design: ["name"],
          text: "ball",
          rows: [{ Name: "Ben" }],
        }),
      /Kugel is no text of the design/,
    );
    assert.throws(
      () =>
        personalRequest(document, {
          design: ["name"],
          text: "gone",
          rows: [{ Name: "Ben" }],
        }),
      /gone is no text of the design/,
    );
    // The columns that the call gives, those of texts of the design that the rows have.
    assert.deepEqual(
      personalRequest(two, {
        design: ["name"],
        text: "name",
        texts: { name: "Name", date: "Fehlt", ball: "Name" },
        rows: [{ Name: "Ben" }],
      }).texts,
      { name: "Name" },
    );
    assert.throws(
      () =>
        personalRequest(two, {
          design: ["name"],
          text: "name",
          texts: { date: "Datum" },
          rows: [{ Datum: "1" }],
        }),
      /The text name takes no column of the names: Datum/,
    );
    assert.throws(
      () => request(document, [{ Name: "Ben" }, { Name: " " }]),
      /Line 2 has no name in the column Name/,
    );
    assert.throws(
      () => request(document, [{ Name: "Ben" }, { Ort: "Köln" }]),
      /Line 2 has no name in the column Name/,
    );
    assert.throws(
      () =>
        request(document, [{ Name: "Ben" }], {
          fit: { kind: "shape", shape: "hanger" },
        }),
      /Hanger is no closed shape/,
    );
    assert.throws(
      () =>
        request(document, [{ Name: "Ben" }], {
          fit: { kind: "shape", shape: "gone" },
        }),
      /gone is no closed shape/,
    );
    assert.throws(
      () =>
        request(document, [{ Name: "Ben" }], {
          fit: { kind: "box", width: 0 },
        }),
      /above 0/,
    );
    assert.deepEqual(
      request(document, [{ Name: "Ben" }], { fit: { kind: "box", width: 40 } })
        .fit,
      { kind: "box", width: 40 },
    );
    // A text whose placeholders take the names needs no column of its own.
    const placed = bauble({ text: "{Name}" });
    const filled = request(placed, [{ Name: "Ben" }], { texts: {} });
    assert.deepEqual(filled.texts, {});
  });

  it("fits a longer name into the width of the words, in their middle, in their font", () => {
    const document = bauble();
    const name = document.objects.name as TextObject;
    const asked = request(document, [{ Name: "Ben" }]);
    const short = fittedText(document, name, "Ben", asked, font);
    assert.equal(short.scale, 1);
    assert.equal(short.patch.fontSize, 10);
    const long = fittedText(document, name, "Maximiliane-Sophie", asked, font);
    assert.ok(long.scale < SHRUNK && long.scale > 0.1, `${long.scale}`);
    const after = { ...name, ...long.patch } as TextObject;
    const [before, now] = [inkMiddle(name), inkMiddle(after)];
    assert.ok(Math.abs(before[0] - now[0]) < 0.05, `${before} ${now}`);
    // The middle of the capitals stays where it was.
    const capMiddle = (object: TextObject) =>
      object.transform[5] +
      (font.ascender * object.fontSize) / font.unitsPerEm -
      (capShare(font) * object.fontSize) / 2;
    assert.ok(Math.abs(capMiddle(name) - capMiddle(after)) < 0.01);
    const wide = boxOf({ ...after, kind: "path", d: after.d } as never);
    const was = boxOf({ ...name, kind: "path", d: name.d } as never);
    assert.ok(wide && was && wide.width <= was.width + 1e-3);
    assert.deepEqual(long.missing, []);
    assert.equal(long.fits, true);
  });

  it("fits names into a width of its own, or keeps their size", () => {
    const document = bauble();
    const name = document.objects.name as TextObject;
    const into = (fit: PersonalRequest["fit"]) =>
      fittedText(
        document,
        name,
        "Maximiliane",
        request(document, [{ Name: "Ben" }], { fit }),
        font,
      );
    const wide = into({ kind: "box", width: 50 });
    const made = boxOf({ ...name, ...wide.patch, kind: "path" } as never);
    assert.ok(
      made && made.width <= 50 + 1e-6 && made.width > 48,
      `${made?.width}`,
    );
    assert.equal(into({ kind: "none" }).scale, 1);
    // So small a room that no size fits takes the smallest.
    assert.equal(into({ kind: "box", width: 0.001 }).patch.fontSize, 0.01);
  });

  it("shrinks a name of lines until its widest line fits, whichever it is", () => {
    // Letters far apart make the line of narrow letters the widest when small, and that
    // of wide letters when large, so that one guess of the size is not enough.
    const document = bauble({ fontSize: 20, letterSpacing: 2 });
    const name = document.objects.name as TextObject;
    const fitted = fittedText(
      document,
      name,
      "iiiiiiiiii\nWWWW",
      request(document, [{ Name: "Ben" }], { fit: { kind: "box", width: 30 } }),
      font,
    );
    const made = boxOf({ ...name, ...fitted.patch, kind: "path" } as never);
    assert.ok(made && made.width <= 30 + 1e-6, `${made?.width}`);
    assert.ok((fitted.patch.fontSize as number) < 6);
  });

  it("fits a name into a shape of the design, no larger than the design had it", () => {
    const document = bauble();
    const name = document.objects.name as TextObject;
    const asked = request(document, [{ Name: "Ben" }], {
      fit: { kind: "shape", shape: "ball" },
    });
    const short = fittedText(document, name, "Jo", asked, font);
    assert.equal(short.patch.fontSize, 10);
    const long = fittedText(document, name, "Maximiliane-Sophie", asked, font);
    assert.ok(long.scale < 1 && long.scale > 0.4, `${long.scale}`);
    assert.equal(long.fits, true);
    // One that doesn't fit at the margin takes the width of the words instead.
    const tight = request(document, [{ Name: "Ben" }], {
      fit: { kind: "shape", shape: "ball", margin: 30 },
    });
    const missed = fittedText(document, name, "Maximiliane", tight, font);
    assert.equal(missed.fits, false);
    // Another text of the design takes the width of its own words.
    const other = { ...name, id: "other" };
    assert.equal(fittedText(document, other, "Jo", asked, font).fits, true);
  });

  it("keeps a bent text on its circle and one along a curve on its curve", () => {
    const bent = bauble({ arc: 25 });
    const arced = bent.objects.name as TextObject;
    const asked = request(bent, [{ Name: "Ben" }]);
    const made = fittedText(bent, arced, "Maximiliane", asked, font);
    assert.ok(made.scale < 1);
    // The centre of its circle stays where it was.
    const centre = (object: TextObject, text: string) => [
      object.transform[4] + textWidth(font, text, object.fontSize) / 2,
      object.transform[5] +
        25 +
        (font.ascender * object.fontSize) / font.unitsPerEm,
    ];
    const after = { ...arced, ...made.patch } as TextObject;
    const [x0, y0] = centre(arced, "Anna") as [number, number];
    const [x1, y1] = centre(after, "Maximiliane") as [number, number];
    assert.ok(Math.abs(x0 - x1) < 0.01 && Math.abs(y0 - y1) < 0.01);
    const along = applyAll(bauble({ along: { id: "hanger" } }), [
      {
        type: "update-object",
        id: "hanger",
        patch: { d: "M 0 0 L 200 0" },
      },
    ]).document;
    const curved = along.objects.name as TextObject;
    const onCurve = fittedText(
      along,
      curved,
      "Ben",
      request(along, [{ Name: "Ben" }]),
      font,
    );
    assert.deepEqual(onCurve.patch.transform, [1, 0, 0, 1, 0, 0]);
    assert.ok(onCurve.patch.d);
    // Words that draw nothing leave the curve without an outline.
    assert.equal(
      fittedText(along, curved, "", request(along, [{ Name: "Ben" }]), font)
        .patch.d,
      undefined,
    );
    // A curve that is gone leaves the text straight.
    const lost = applyAll(along, [
      { type: "remove-object", id: "hanger" },
    ]).document;
    const straight = fittedText(
      lost,
      lost.objects.name as TextObject,
      "Ben",
      request(lost, [{ Name: "Ben" }]),
      font,
    );
    assert.notDeepEqual(straight.patch.transform, [1, 0, 0, 1, 0, 0]);
  });

  it("says what becomes of each name, and the characters that its font lacks", () => {
    const document = applyAll(bauble(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: {
          ...words("date", "Datum", { transform: [1, 0, 0, 1, 46, 70] }),
          group: "g",
        },
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 5,
        object: {
          ...words("blank", " ", { fontFamily: "Hershey Sans" }),
          group: "g",
        },
      },
    ]).document;
    const asked = personalRequest(document, {
      design: ["name"],
      text: "name",
      texts: { name: "Name", date: "Datum", blank: "Extra" },
      rows: [
        { Name: "Anna", Datum: "", Extra: "x" },
        { Name: "Łukasz", Datum: "24.12.", Extra: "ő→" },
        { Name: "Maximiliane-Sophie", Datum: "Datum", Extra: " " },
      ],
    });
    const plan = personalPlan(document, asked, fontOf);
    assert.deepEqual(
      plan.map((line) => [line.name, line.missing, line.fits]),
      [
        ["Anna", [], true],
        // Inter has no Ł, and the font of single strokes makes an ő, but no arrow.
        ["Łukasz", ["Ł", "→"], true],
        ["Maximiliane-Sophie", [], true],
      ],
    );
    assert.equal(plan[0]?.scale, 1);
    assert.ok((plan[2]?.scale ?? 1) < SHRUNK);
    // The texts of a line that changes, those whose words stay as they were left be.
    const first = personalLine(
      document,
      asked,
      asked.rows[0] as never,
      0,
      fontOf,
    );
    assert.deepEqual([...first.patches.keys()], ["date", "blank"]);
    assert.equal(first.patches.get("date")?.text, "");
    assert.throws(
      () => personalPlan(document, asked, () => null),
      /The font Inter of date can't be read here/,
    );
    assert.deepEqual(planProblems(plan), {
      names: 3,
      shrunk: [
        {
          name: "Maximiliane-Sophie",
          percent: Math.round((plan[2]?.scale ?? 0) * 100),
        },
      ],
      missing: [{ name: "Łukasz", characters: "Ł→" }],
      unfitted: [],
    });
    assert.deepEqual(
      planProblems([{ name: "A", scale: 1, missing: [], fits: false }])
        .unfitted,
      ["A"],
    );
  });

  it("makes a copy for each name, the design taking the first in its own group", () => {
    const document = applyAll(bauble(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: {
          ...words("greeting", "Frohe Weihnachten", {
            transform: [1, 0, 0, 1, 40, 70],
            fontSize: 4,
          }),
          group: "g",
        },
      },
    ]).document;
    const asked = personalRequest(document, {
      design: ["name"],
      text: "name",
      rows: [
        { Name: "Ben" },
        { Name: "Carla" },
        { Name: "Maximiliane-Sophie" },
      ],
    });
    const steps = personalCopies(document, asked, fontOf);
    const told: number[] = [];
    let operations: Operation[] = [];
    let next = steps.next();
    while (!next.done) {
      told.push(next.value.made);
      assert.equal(next.value.of, 3);
      operations = [...operations, ...next.value.operations];
      next = steps.next();
    }
    assert.deepEqual(told, [1, 2, 3]);
    const made = next.value;
    assert.deepEqual(made.operations, operations);
    assert.deepEqual(
      made.lines.map((line) => line.name),
      ["Ben", "Carla", "Maximiliane-Sophie"],
    );
    assert.equal(made.copies.length, 3);
    const shown = applyAll(document, made.operations).document;
    // The group of the design takes the first name; a group of its own each other.
    assert.equal(shown.groups?.g?.name, "Ben");
    assert.deepEqual(
      Object.values(shown.groups ?? {}).map((group) => group.name),
      ["Ben", "Carla", "Maximiliane-Sophie"],
    );
    const texts = Object.values(shown.objects).filter(
      (object): object is TextObject => object.kind === "text",
    );
    assert.deepEqual(
      texts.map((text) => text.text),
      [
        "Ben",
        "Frohe Weihnachten",
        "Carla",
        "Frohe Weihnachten",
        "Maximiliane-Sophie",
        "Frohe Weihnachten",
      ],
    );
    assert.ok((texts[4]?.fontSize ?? 10) < 10);
    assert.equal(personalLabel(1), "Make a series of 1 name");
    assert.equal(personalLabel(3), "Make a series of 3 names");
  });
});
