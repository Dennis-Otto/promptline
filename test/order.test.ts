import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  orderFileText,
  orderOf,
  orderPreview,
  orderSummaryHtml,
  unreadFont,
} from "../src/renderer/order-sheet.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  drawnNames,
  newFamily,
  withDrafts,
} from "../src/shared/document/drawn-names.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import { outlineBox } from "../src/shared/document/lettering-edit.ts";
import {
  type Document,
  type DrawObject,
  MAX_PLATES,
  type Path,
  PLATE_SPACE,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  orderPlan,
  orderRows,
  type Plate,
} from "../src/shared/document/order.ts";
import { MAX_SERIES } from "../src/shared/document/series.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import {
  MARKED,
  SIGN,
  STAKE_NAME,
  signDocument,
  stake,
} from "./lettering-fixtures.ts";

const RATES = { hourlyRate: 60, setupCost: 5, materialPrice: 25, margin: 20 };

/** A path as wide as half the size of the font for each letter; none for no words. */
const outline = (object: TextObject, words: string) =>
  words
    ? `M0 0 L${words.length * object.fontSize * 0.5} 0 L${words.length * object.fontSize * 0.5} ${object.fontSize} L0 ${object.fontSize} Z`
    : null;

/** A tag 40 × 10 mm with {Name} in its middle, on an artboard of a size. */
function tagOn(width: number, height: number, tag = true): Document {
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  return applyAll(welcome, [
    { type: "set-artboard", artboard: { width, height } },
    {
      type: "add-object",
      layer,
      index: 0,
      object: {
        id: "tag",
        kind: "rect",
        name: "Tag",
        transform: [1, 0, 0, 1, 300, 300],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 40,
        height: 10,
        cornerRadius: 0,
      } as DrawObject,
    } as Operation,
    {
      type: "update-object",
      id: "title",
      patch: tag
        ? { text: "{Name}", fontSize: 4, centres: { id: "tag" } }
        : { text: "{Name}", fontSize: 4 },
    },
    { type: "set-bed", bed: { shown: false, kept: false, zone: [] } },
  ] as Operation[]).document;
}

const names = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ Name: `Name ${at + 1}` }));

describe("the rows of an order", () => {
  it("take a column of the quantity, quoted cells, and a number for each row", () => {
    assert.deepEqual(
      orderRows('Name;Anzahl\n"Müller; Anna";2\nBen;\n"Carla ""C""";0\n', [
        "Name",
      ]),
      [{ Name: "Müller; Anna" }, { Name: "Müller; Anna" }, { Name: "Ben" }],
    );
    // Each row twice; a quoted cell may hold a line, and Windows ends its lines so.
    assert.equal(orderRows("Name;Menge\nAnna;x3\nBen;× 2", ["Name"]).length, 5);
    assert.deepEqual(orderRows('Name,Qty\r\n"A\nB",1\r\n', ["Name"], 2), [
      { Name: "A\nB" },
      { Name: "A\nB" },
    ]);
    // A table of placeholders without a quantity, split by tabs.
    assert.deepEqual(
      orderRows("Name\tCity\nAnna\tBerlin\nBen", ["Name", "City"]),
      [
        { Name: "Anna", City: "Berlin" },
        { Name: "Ben", City: "" },
      ],
    );
    // A quote inside a cell stays; a row without its quantity is one.
    assert.deepEqual(orderRows('Name;Menge\nx"y;1\nShort', ["Name"]), [
      { Name: 'x"y' },
      { Name: "Short" },
    ]);
  });

  it("keep commas in a table of one column, and read the lines of any system", () => {
    // A header without a separator is a table of one column, whose cells keep commas.
    assert.deepEqual(
      orderRows("Name\nMüller, Anna\nHappy Birthday, Ben!", ["Name"]),
      [{ Name: "Müller, Anna" }, { Name: "Happy Birthday, Ben!" }],
    );
    // The lines of old Macs, and the mark of a BOM before the header.
    assert.deepEqual(orderRows("\uFEFFName;Anzahl\rAnna;2\rBen;1", ["Name"]), [
      { Name: "Anna" },
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
  });

  it("are lines of the first placeholder where no column is named, else the design alone", () => {
    assert.deepEqual(orderRows("Anna\n\nBen, Jr.", ["Name"]), [
      { Name: "Anna" },
      { Name: "Ben, Jr." },
    ]);
    assert.deepEqual(orderRows("Foo,Bar\nx,y", []), [
      { Name: "Foo,Bar" },
      { Name: "x,y" },
    ]);
    assert.deepEqual(orderRows("  \n", ["Name"], 3), [{}, {}, {}]);
    assert.deepEqual(orderRows("", [], 0), []);
    // One past the most that a series makes says that there are too many.
    assert.equal(
      orderRows("Name;Stück\nAnna;9999\nBen;9999", ["Name"]).length,
      MAX_SERIES + 1,
    );
  });
});

describe("an order on its plates", () => {
  it("nests the copies on the artboard, those left over on the next plate, each whole", () => {
    const document = tagOn(100, 50);
    const order = orderPlan(
      document,
      ["tag", "title"],
      names(12),
      outline,
      RATES,
    );
    // Two tags side by side, four rows of them: eight on a plate.
    assert.deepEqual(
      order.plates.map((plate) => plate.copies),
      [8, 4],
    );
    assert.equal(order.copies, 12);
    assert.equal(order.left, 0);
    assert.equal(order.label, "Prepare an order of 12 on 2 plates");
    for (const plate of order.plates) {
      const objects = Object.values(plate.document.objects);
      assert.equal(objects.length, plate.copies * 2);
      assert.equal(plate.document.bed, undefined);
      for (const object of objects) {
        const box = boxOf(object);
        assert.ok(box);
        assert.ok(
          box.x >= -1e-6 &&
            box.y >= -1e-6 &&
            box.x + box.width <= 100 + 1e-6 &&
            box.y + box.height <= 50 + 1e-6,
          `${object.id} lies on the plate`,
        );
      }
      // Each name in the middle of its tag.
      for (const text of objects.filter(
        (object): object is TextObject => object.kind === "text",
      )) {
        const tag = plate.document.objects[
          text.centres?.id as string
        ] as DrawObject;
        const [one, two] = [boxOf(text), boxOf(tag)];
        assert.ok(one && two);
        assert.ok(
          Math.abs(one.x + one.width / 2 - (two.x + two.width / 2)) < 1e-3,
        );
      }
      // A plate is a project as a file holds it.
      assert.equal(
        Object.keys(
          documentFrom(JSON.parse(JSON.stringify(plate.document))).objects,
        ).length,
        plate.copies * 2,
      );
    }
    // On the canvas, the second plate lies right of the artboard.
    const shown = applyAll(document, order.operations).document;
    const [first, second] = order.plates as [Plate, Plate];
    for (const id of Object.keys(second.document.objects)) {
      const box = boxOf(shown.objects[id] as DrawObject);
      assert.ok(box && box.x >= 100 + PLATE_SPACE - 1e-6, `${id} lies right`);
    }
    for (const id of Object.keys(first.document.objects)) {
      const box = boxOf(shown.objects[id] as DrawObject);
      assert.ok(box && box.x + box.width <= 100 + 1e-6, `${id} lies on it`);
    }
    // The time and the price: the setup once, the markup on all.
    assert.ok(order.seconds > 0);
    assert.equal(order.seconds, first.seconds + second.seconds);
    const cost = order.plates.reduce((all, plate) => all + plate.cost, 0);
    assert.ok(cost > 0);
    assert.ok(Math.abs((order.total as number) - (5 + cost) * 1.2) < 1e-9);
    assert.ok(
      Math.abs((order.each as number) - (order.total as number) / 12) < 1e-9,
    );
    // Turned, they may take fewer plates, never more.
    const turned = orderPlan(
      document,
      ["tag", "title"],
      names(12),
      outline,
      RATES,
      2,
      true,
    );
    assert.ok(turned.plates.length <= 2);
    // One copy on one plate.
    assert.equal(
      orderPlan(document, ["tag", "title"], names(1), outline, RATES).label,
      "Prepare an order of 1 on 1 plate",
    );
  });

  it("leaves what no plate takes, and has no price where nothing is lasered", () => {
    // One tag on each plate: past the most plates, one is left.
    const narrow = tagOn(45, 12);
    const many = orderPlan(
      narrow,
      ["tag", "title"],
      names(MAX_PLATES + 1),
      outline,
      RATES,
    );
    assert.equal(many.plates.length, MAX_PLATES);
    assert.equal(many.left, 1);
    // A name longer than the artboard stays behind; the short one goes on the plate.
    const loose = tagOn(30, 30, false);
    const long = orderPlan(
      loose,
      ["title"],
      [{ Name: "Al" }, { Name: "Maximiliane Mustermann" }],
      outline,
      RATES,
    );
    assert.equal(long.copies, 1);
    assert.equal(long.left, 1);
    // A design larger than the artboard, or one that draws nothing, makes no plate.
    assert.throws(
      () => orderPlan(tagOn(30, 30), ["tag"], names(2), outline, RATES),
      /larger than the artboard/,
    );
    // A text without an outline yet, as one whose font is still loading.
    const { d: _d, ...bare } = loose.objects.title as TextObject;
    const blank: Document = {
      ...loose,
      objects: { ...loose.objects, title: bare as TextObject },
    };
    assert.throws(
      () => orderPlan(blank, ["title"], [{ Name: "" }], outline, RATES),
      /larger than the artboard/,
    );
    // Without a process, nothing is lasered, and there is no price.
    const none = applyAll(
      tagOn(100, 50),
      tagOn(100, 50).layers.map((layer) => ({
        type: "update-layer",
        id: layer.id,
        patch: { process: "none" },
      })) as Operation[],
    ).document;
    const free = orderPlan(none, ["tag", "title"], names(2), outline, RATES);
    assert.equal(free.total, null);
    assert.equal(free.each, null);
  });
});

describe("the sheet that prepares an order", () => {
  const form = { rows: "", each: 1, gap: 2, turn: false };

  it("makes the order of the rows, or says why it makes none", () => {
    const document = tagOn(100, 50);
    const made = orderOf(
      document,
      ["tag", "title"],
      { ...form, rows: "Name;Anzahl\nAnna;3\nBen;2" },
      outline,
      RATES,
    );
    assert.ok(typeof made !== "string");
    assert.equal(made.copies, 5);
    // A field left empty counts as its default.
    const defaults = orderOf(
      document,
      ["tag", "title"],
      { rows: "Anna", each: Number.NaN, gap: Number.NaN, turn: false },
      outline,
      RATES,
    );
    assert.ok(typeof defaults !== "string");
    assert.equal(defaults.copies, 1);
    assert.equal(
      orderOf(document, [], form, outline, RATES, "de"),
      "Es gibt nichts zu fertigen: Zeichne oder wähle ein Design und bestelle mindestens ein Stück.",
    );
    assert.equal(
      orderOf(document, ["tag"], { ...form, each: 0 }, outline, RATES),
      "There is nothing to make: draw or select a design, and order at least one.",
    );
    assert.equal(
      orderOf(document, ["tag"], { ...form, each: 501 }, outline, RATES),
      "A list makes at most 500 copies at once.",
    );
    assert.equal(
      orderOf(tagOn(30.5, 30), ["tag"], form, outline, RATES, "de"),
      "Das Design ist größer als eine Platte von 30,5 × 30 mm.",
    );
  });

  it("takes the names that are drawn into the design, and says which aren't drawn yet", () => {
    const document = signDocument();
    const family = withDrafts(
      newFamily("one", { d: SIGN, lettering: MARKED }),
      "Anna",
      [{ d: SIGN.replaceAll("55", "54"), pieces: 1 }],
    );
    const drawn = drawnNames(family, {
      id: "sign",
      d: SIGN,
      lettering: MARKED,
    });
    const order = (rows: string, locale: "de" | "en" = "en") =>
      orderOf(
        document,
        ["sign"],
        { ...form, rows },
        outline,
        RATES,
        locale,
        drawn,
      );
    const made = order("Name;Anzahl\nAnna;2\nMuster;1");
    assert.ok(typeof made !== "string");
    assert.deepEqual(
      made.plates.flatMap((plate) =>
        Object.values(plate.document.objects).map((object) => object.name),
      ),
      ["Anna", "Anna", "Muster"],
    );
    assert.match(order("Anna\nBen") as string, /Ben/);
    assert.doesNotMatch(order("Anna\nBen") as string, /Anna/);
    const many = "Ben\nClara\nEmil\nFrida\nGreta\nHanna\nIda";
    assert.match(order(many, "de") as string, /Greta, .*2/);
    assert.doesNotMatch(order(many, "de") as string, /Hanna/);
  });

  it("makes the names of a piece as large as those of its design", () => {
    const family = [
      { text: "Ben", width: 40 },
      { text: "Annabelle", width: 90 },
    ].reduce(
      (all, { text, width }) =>
        withDrafts(all, text, [{ d: stake(width), pieces: 1 }]),
      newFamily("one", { d: stake(100), lettering: STAKE_NAME }),
    );
    // What is drawn is the piece of the short name, with the whole width as its room.
    const ben = {
      d: stake(40),
      lettering: { ...STAKE_NAME, text: "Ben" },
    };
    const document = applyAll(signDocument(), [
      { type: "update-object", id: "sign", patch: ben },
    ]).document;
    const made = orderOf(
      document,
      ["sign"],
      { ...form, rows: "Annabelle" },
      outline,
      RATES,
      "en",
      drawnNames(family, { id: "sign", ...ben }),
    );
    assert.ok(typeof made !== "string");
    const [piece] = Object.values(made.plates[0]?.document.objects ?? {});
    assert.equal(outlineBox((piece as Path).d)?.width, 90);
  });

  it("refuses a font it can't read, leaves faults to the report, and reads files of Excel", () => {
    const document = tagOn(100, 50);
    const font = (document.objects.title as TextObject).fontFamily;
    assert.equal(
      unreadFont(document, ["tag", "title"], () => true),
      null,
    );
    assert.equal(
      unreadFont(document, ["gone", "tag", "title"], () => false),
      font,
    );
    // A text without a placeholder needs no font of its own.
    const plain = applyAll(document, [
      { type: "update-object", id: "title", patch: { text: "Hi" } },
    ]).document;
    assert.equal(
      unreadFont(plain, ["title"], () => false),
      null,
    );
    // A fault in the making is no refusal of the size: it goes to the report of problems.
    assert.throws(
      () =>
        orderOf(
          document,
          ["tag", "title"],
          { ...form, rows: "Anna" },
          () => {
            throw new Error("broken outline");
          },
          RATES,
        ),
      /broken outline/,
    );
    // A CSV of Excel in Germany is Windows-1252; one of UTF-8 stays as it is.
    assert.equal(
      orderFileText(new Uint8Array([0x53, 0x74, 0xfc, 0x63, 0x6b])),
      "Stück",
    );
    assert.equal(orderFileText(new TextEncoder().encode("Stück")), "Stück");
  });

  it("shows the plates alone on the canvas, side by side, as the files hold them", () => {
    const document = tagOn(100, 50);
    const order = orderPlan(
      document,
      ["tag", "title"],
      names(10),
      outline,
      RATES,
    );
    const shown = applyAll(document, orderPreview(document, order)).document;
    assert.equal(Object.keys(shown.objects).length, 20);
    for (const id of Object.keys(document.objects)) {
      if (id !== "tag" && id !== "title") {
        assert.equal(shown.objects[id], undefined, `${id} is gone`);
      }
    }
  });

  it("says what the plates hold, the time of the laser and the price", () => {
    const document = tagOn(100, 50);
    const order = orderPlan(
      document,
      ["tag", "title"],
      names(12),
      outline,
      RATES,
    );
    const html = orderSummaryHtml(order, document, "de");
    assert.ok(html.includes("<dt>Stück</dt><dd>12</dd>"));
    assert.ok(html.includes("<dt>Platten</dt><dd>2 (100 × 50 mm)</dd>"));
    assert.ok(html.includes("<dt>Laserzeit</dt>"));
    assert.ok(html.includes(" je Stück)</dd>"));
    assert.ok(html.includes("<li>Platte 1: 8 Stk., "));
    assert.ok(html.includes("<li>Platte 2: 4 Stk., "));
    assert.ok(!html.includes("order-left"));
    // What no plate takes, and an order without a price.
    const left = orderSummaryHtml(
      { ...order, left: 3, total: null, each: null },
      document,
    );
    assert.ok(
      left.includes(
        "3 don&#39;t fit on a plate of 100 × 50 mm and are left out",
      ) ||
        left.includes("3 don't fit on a plate of 100 × 50 mm and are left out"),
    );
    assert.ok(left.includes("<dd>none: no layer is lasered</dd>"));
    // Why it makes none, escaped.
    assert.equal(
      orderSummaryHtml("<b>no</b>", document),
      '<p class="order-refused" role="alert">&lt;b&gt;no&lt;/b&gt;</p>',
    );
  });
});
