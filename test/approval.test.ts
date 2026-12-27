import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  APPROVAL_STYLE,
  type Approval,
  approvalBody,
  approvalFileName,
  approvalPage,
  MOST_PICTURES,
} from "../src/shared/approval-page.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import type { Locale } from "../src/shared/i18n.ts";
import { paperDate, paperHeader } from "../src/shared/paper.ts";
import {
  type ApprovalFacts,
  approvalFacts,
  sizeText,
} from "../src/shared/product/approval.ts";
import { type GoodsInput, goodsOf } from "../src/shared/product/goods.ts";
import { eachGoods } from "../src/shared/product/pieces.ts";
import {
  crystal,
  drawing,
  mug,
  mugs,
  nightLight,
  print,
  shape,
  sign,
  square,
  tumbler,
  twoSided,
  words,
} from "./goods-fixtures.ts";
import { assembledBox, boxDocument } from "./solidcraft-fakes.ts";

const facts = (
  document: Document,
  locale: Locale = "de",
  input: GoodsInput = {},
) => {
  const found = goodsOf(document, input, MATERIALS);
  return approvalFacts(
    document,
    found.goods,
    MATERIALS,
    locale,
    eachGoods(document, input, MATERIALS, found),
  );
};

const textsOf = ({ texts }: ApprovalFacts) => texts.map(({ text }) => text);

describe("what a customer checks of a product", () => {
  it("spells out the texts, the names within outlines and the codes, line by line", () => {
    const code = (id: string, content: object, y: number) =>
      shape(id, square(10, y, 20), {
        code: { content },
      } as unknown as Partial<DrawObject>);
    const document = drawing(
      { width: 200, height: 300, machine: "x1" },
      [
        words("last", "2026", 20, 100),
        // The right one of a line, a little higher than the left.
        words("right", "Ben", 120, 39),
        words("left", "  Anna\n\n & ", 20, 40),
        words("again", "2026", 20, 140),
        shape("sign", square(20, 60, 100, 10), {
          lettering: { text: "Muster" },
        } as unknown as Partial<DrawObject>),
        shape("plain", square(20, 200, 5)),
        code("qr", { kind: "text", text: "https://example.com" }, 210),
        code(
          "wifi",
          { kind: "wifi", ssid: "Gast", password: "geheim", security: "WPA" },
          240,
        ),
        words("blank", "  ", 20, 280),
        // Its font hasn't drawn it yet.
        words("new", "Neu", 0, 0, { d: undefined } as Partial<DrawObject>),
        words("note", "not made", 20, 20, { process: "none" }),
        words("guide", "a helper", 20, 20, { helper: true }),
      ],
      { cut: [shape("plate", square(0, 0, 200, 300))] },
    );
    const { texts, open } = facts(document);
    assert.deepEqual(
      texts.map(({ text, times, code }) => [text, times, code]).slice(0, 6),
      [
        ["Neu", 1, false],
        ["Anna\n&", 1, false],
        ["Ben", 1, false],
        ["Muster", 1, false],
        ["2026", 2, false],
        ["https://example.com", 1, true],
      ],
    );
    assert.equal(texts.length, 7);
    assert.match(texts[6]?.text ?? "", /Gast/);
    assert.deepEqual(open, []);
  });

  it("lists the texts on the back of a sheet, which belongs to the piece", () => {
    for (const flip of ["sideways", "upside-down"] as const) {
      const both = facts(twoSided(flip), "en");
      assert.deepEqual(textsOf(both), ["Anna", "Ben"]);
      assert.deepEqual([both.pieces, both.pictured], [1, 1]);
      assert.deepEqual(both.size, ["10 × 6 cm, 3 mm thick"]);
      // What has no outline is as large as its plate, on both sides.
      assert.deepEqual(
        textsOf(facts(twoSided(flip), "en", { kind: "panel" })),
        ["Anna", "Ben"],
      );
    }
    assert.deepEqual(facts(twoSided("sideways", ["{Datum}"])).open, ["Datum"]);
  });

  it("lists the texts of all pieces where none was chosen, as the price is that of all", () => {
    const three = mugs("Anna", "Ben", "{Name}");
    const all = facts(three, "en");
    assert.deepEqual(textsOf(all), ["Anna", "Ben", "{Name}"]);
    assert.deepEqual(all.open, ["Name"]);
    assert.deepEqual([all.pieces, all.pictured], [3, 1]);
    // Their designs are as wide as their names; the size is that of the one in the picture.
    assert.deepEqual(all.size, [
      "Ø 82 mm, 10.1 cm high",
      "Design 24 × 10 mm (the piece in the picture)",
    ]);
    const second = facts(three, "en", { piece: 2 });
    assert.deepEqual(textsOf(second), ["Ben"]);
    assert.deepEqual([second.pieces, second.open], [1, []]);
    // Names that are cut out beside each other are all in the one picture.
    const cut = drawing({ width: 300, height: 100 }, [], {
      cut: ["Anna", "Ben"].map((text, at) =>
        shape(text, square(10 + at * 100, 10, 50 + at * 9), {
          lettering: { text },
        } as unknown as Partial<DrawObject>),
      ),
    });
    const beside = facts(cut, "en");
    assert.equal(beside.product, "Custom-made piece");
    assert.deepEqual([beside.pieces, beside.pictured], [2, 2]);
  });

  it("names the placeholders that no name has taken yet, of the piece shown alone", () => {
    const two = drawing(
      { width: 300, height: 100 },
      [words("a", "{Name}", 15, 40), words("b", "Ida", 115, 40)],
      {
        cut: [
          shape("one", square(10, 10, 60)),
          shape("two", square(100, 10, 60)),
        ],
      },
    );
    assert.deepEqual(facts(two, "en", { kind: "flat", piece: 1 }).open, [
      "Name",
    ]);
    const second = facts(two, "en", { kind: "flat", piece: 2 });
    assert.deepEqual(second.open, []);
    assert.deepEqual(
      second.texts.map(({ text }) => text),
      ["Ida"],
    );
    // All of them where the parts are one piece.
    assert.equal(facts(two).texts.length, 2);
  });

  it("gives the size as a customer reads it", () => {
    assert.equal(sizeText([82], "de"), "82 mm");
    assert.equal(sizeText([140, 95], "de"), "14 × 9,5 cm");
    assert.deepEqual(facts(mug()).size, [
      "Ø 82 mm, 10,1 cm hoch",
      "Motiv 24 × 10 mm",
    ]);
    assert.deepEqual(facts(tumbler(), "en").size, [
      "Ø 88 mm at the top, 70 mm at the bottom, 15.2 cm high",
      "Design 36 × 10 mm",
    ]);
    assert.deepEqual(facts(crystal(), "en").size, [
      "50 × 80 × 40 mm (width × height × depth)",
    ]);
    assert.deepEqual(facts(crystal(), "en", { stand: "black" }).size, [
      "50 × 80 × 40 mm (width × height × depth)",
      "Light base 60 × 50 × 22 mm",
    ]);
    assert.deepEqual(facts(print()).size, ["30 × 20 cm, 18 mm tief"]);
    assert.deepEqual(facts(print("Aluminium"), "en").size, [
      "30 × 20 cm, 3 mm thick",
    ]);
    assert.deepEqual(facts(sign(), "en").size, ["22 × 11 cm, 4 mm thick"]);
    assert.deepEqual(facts(nightLight(), "en").size, [
      "Plate 14 × 19 cm, 5 mm thick",
      "Light base 15.4 × 4.6 × 2.8 cm",
    ]);
    assert.match(facts(assembledBox(), "en").size.join(), /width × depth ×/);
    assert.match(facts(boxDocument(), "en").size.join(), /^\d parts$/);
    // Nothing on it yet has no size of its own.
    assert.equal(facts(mug([])).size.length, 1);
  });

  it("names the material, the colour and how it is made in plain words", () => {
    const of = (document: Document, input: GoodsInput = {}) => {
      const { product, material, colour, making } = facts(
        document,
        "en",
        input,
      );
      return [product, material, colour, making.join(" + ")];
    };
    assert.deepEqual(of(mug()), [
      "Mug",
      "Ceramic",
      "White",
      "Printed in colour",
    ]);
    assert.deepEqual(of(tumbler()), [
      "Tumbler",
      "Stainless steel",
      "Black",
      "Engraved by laser, the bright steel shows",
    ]);
    assert.deepEqual(of(tumbler("Weinglas")), [
      "Wine glass",
      "Weinglas",
      null,
      "Engraved by laser, frosted white",
    ]);
    assert.deepEqual(of(tumbler("Becher Edelstahl")), [
      "Mug",
      "Becher Edelstahl",
      null,
      "Engraved by laser, in the tone of the material",
    ]);
    assert.deepEqual(of(crystal()), [
      "Crystal",
      "Crystal glass (K9)",
      null,
      "Engraved by laser inside the crystal",
    ]);
    assert.deepEqual(of(print(null)), [
      "Wall panel",
      null,
      null,
      "Printed in colour",
    ]);
    assert.deepEqual(of(print(null), { kind: "canvas" }).slice(1, 2), [
      "Canvas on a wooden frame",
    ]);
    assert.deepEqual(of(nightLight()), [
      "Night light",
      "Acryl klar 5 mm",
      null,
      "Engraved by laser, glows in the light + Cut to shape by laser",
    ]);
    assert.deepEqual(of(sign(), { colour: "#aa0000" }), [
      "Custom-made piece",
      "Birke 4 mm",
      "Red",
      "Engraved by laser, in the tone of the material + Cut to shape by laser",
    ]);
    // The name of a material that Promptline knows, in the language of the page.
    const known = {
      ...sign(),
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    };
    assert.match(facts(known, "de").material ?? "", /Birke/);
    const made = (machine: string, process: "score" | "print-and-cut") =>
      facts(
        drawing(
          { width: 100, height: 100, machine },
          [shape("a", square(10, 10, 30))],
          { process, material: "Papier" },
        ),
        "en",
        { kind: "flat" },
      ).making.join(" + ");
    assert.equal(made("x1", "score"), "Fine lines by laser");
    assert.equal(
      made("c1", "print-and-cut"),
      "Printed in colour + Cut to shape by knife",
    );
    assert.equal(made("o1", "print-and-cut"), "Printed in colour");
    // A knife leaves no mark of a line that it doesn't cut.
    assert.equal(made("c1", "score"), "");
  });
});

const approval = (more: Partial<Approval> = {}): Approval => ({
  product: "Tasse",
  texts: [{ text: "Emma", times: 1, code: false }],
  open: [],
  size: ["Ø 82 mm, 10,1 cm hoch", "Motiv 6 × 6 cm"],
  material: "Keramik",
  colour: "Weiß",
  making: ["Farbig gedruckt"],
  title: "Tasse mit Namen",
  customer: "",
  quantity: 1,
  price: null,
  date: "27. Dezember 2026",
  due: "",
  note: "",
  workshop: { name: "", logo: "" },
  pictures: ["data:image/jpeg;base64,AAAA"],
  pieces: 1,
  pictured: 1,
  ...more,
});

const LOGO = "data:image/png;base64,iVBORw0KGgo=";

describe("the page that a customer approves", () => {
  it("shows the picture, the texts, what it is and a line to approve it", () => {
    const html = approvalBody(approval(), "de");
    for (const part of [
      "<h1>Vorschau zur Freigabe</h1>",
      "Tasse mit Namen",
      '<div class="pictures one"><div><img src="data:image/jpeg;base64,AAAA" alt=""></div></div>',
      '<ul class="texts large"><li>Emma</li></ul>',
      '<th scope="row">Größe</th><td><div>Ø 82 mm, 10,1 cm hoch</div><div>Motiv 6 × 6 cm</div></td>',
      "Freigegeben wie gezeigt",
      "Unterschrift",
      "können leicht davon abweichen",
    ]) {
      assert.ok(html.includes(part), part);
    }
    // Only what the user gave: no customer, no price, no day, no workshop, no note.
    for (const none of [
      "Für</b>",
      "Preis",
      "Fertig bis",
      'class="workshop"',
      'class="note"',
    ]) {
      assert.ok(!html.includes(none), none);
    }
    // The policy of the window takes no style within the page.
    assert.ok(!html.includes("style="));
  });

  it("shows what the user adds, letter by letter and safe", () => {
    const html = approvalBody(
      approval({
        texts: [
          { text: "Anna & <Ben>", times: 3, code: false },
          { text: "https://example.com", times: 1, code: true },
        ],
        customer: "Familie Muster",
        quantity: 1200,
        price: { cents: 3980, currency: "EUR", vat: 19 },
        due: "15. Januar 2027",
        note: "Bis Freitag\nprüfen",
        workshop: { name: "Werkstatt Winter", logo: LOGO },
        material: null,
        colour: null,
        making: [],
        pictures: Array.from({ length: 5 }, () => LOGO),
      }),
      "de",
    );
    for (const part of [
      "Anna &amp; &lt;Ben&gt;<small>3 ×</small>",
      "Code: https://example.com",
      "<b>Für</b>Familie Muster",
      "<div>1200</div>",
      "39,80",
      "<small>inkl. 19 % USt.</small>",
      "15. Januar 2027",
      '<p class="note">Bis Freitag\nprüfen</p>',
      `<img src="${LOGO}" alt="Werkstatt Winter">`,
      "<span>Werkstatt Winter</span>",
      '<div class="pictures three">',
    ]) {
      assert.ok(html.includes(part), part);
    }
    assert.equal(html.match(/<div><img/g)?.length, MOST_PICTURES);
    assert.ok(!html.includes("Material</th>") && !html.includes("Ausführung"));
    assert.match(
      approvalBody(
        approval({ price: { cents: 500, currency: "EUR", vat: null } }),
        "en",
      ),
      /<td><div>€5\.00<\/div><\/td>/,
    );
    assert.match(
      approvalBody(approval({ texts: [], pictures: [] }), "en"),
      /class="pictures none".*The design has no text\./,
    );
  });

  it("writes smaller the more names there are, and long lists onto a second page", () => {
    const names = (count: number) =>
      approvalBody(
        approval({
          texts: Array.from({ length: count }, (_, at) => ({
            text: `Name ${at + 1}`,
            times: 1,
            code: false,
          })),
        }),
        "de",
      );
    assert.match(names(4), /texts large/);
    assert.match(names(9), /texts middle/);
    assert.match(names(24), /texts small/);
    assert.equal(names(24).match(/class="sheet"/g)?.length, 1);
    const long = names(25);
    assert.equal(long.match(/class="sheet"/g)?.length, 2);
    assert.match(long, /25 Texte, auf der nächsten Seite\./);
    assert.match(long, /texts many/);
    assert.ok(long.includes("Tasse mit Namen · 2"));
    // A long line takes as many lines as it is long.
    const poem = { text: "a".repeat(42 * 4 + 1), times: 1, code: false };
    assert.match(
      approvalBody(approval({ texts: [poem] }), "de"),
      /texts middle/,
    );
  });

  it("says whose texts these are, where the drawing gives several pieces", () => {
    const says = (more: Partial<Approval>, locale: Locale = "en") =>
      /<p class="quiet">([^<]*)</.exec(
        approvalBody(approval(more), locale),
      )?.[1];
    const each = "It is made letter by letter as it stands here.";
    assert.equal(says({}), each);
    assert.equal(
      says({ pieces: 3 }),
      `These are the texts of all 3 pieces together. The picture shows one of them. ${each}`,
    );
    assert.equal(
      says({ pieces: 3, pictured: 3 }),
      `These are the texts of all 3 pieces together. ${each}`,
    );
    assert.match(says({ pieces: 3 }, "de") ?? "", /aller 3 Stücke zusammen/);
  });

  it("is a page of its own that runs nothing, with a name for its file", () => {
    const html = approvalPage(approval(), "de");
    assert.match(html, /^<!doctype html><html lang="de">/);
    assert.ok(html.includes("<title>Vorschau zur Freigabe – Tasse mit Namen"));
    assert.ok(html.includes(APPROVAL_STYLE));
    assert.ok(!html.includes("<script"));
    assert.equal(
      approvalFileName("Tasse: Emma/Ben ", "pdf", "de"),
      "Vorschau zur Freigabe Tasse- Emma-Ben.pdf",
    );
    assert.equal(
      approvalFileName(" ", "jpg", "en"),
      "Preview to approve Untitled.jpg",
    );
  });
});

/** What of a page is on its second sheet: "texts", "note", both or none. */
function secondOf(more: Partial<Approval>): string {
  const [, first = "", second = ""] = approvalBody(approval(more), "de").split(
    '<div class="sheet">',
  );
  // The line to sign is on the first sheet always, and the hint below it.
  assert.match(first, /Unterschrift.*können leicht davon abweichen/s);
  const there = (part: string) => second.includes(`class="${part}`);
  assert.equal(first.includes("auf der nächsten Seite"), second !== "");
  for (const part of ["note", "texts"]) {
    assert.ok(!(there(part) && first.includes(`class="${part}`)), part);
  }
  return [
    ...(there("texts") ? ["texts"] : []),
    ...(there("note") ? ["note"] : []),
  ].join(" and ");
}

describe("what of the page goes onto its second sheet", () => {
  const list = (count: number, name = "Annabelle") =>
    Array.from({ length: count }, (_, at) => ({
      text: `${name} ${at + 1}`,
      times: 1,
      code: false,
    }));
  const lines = (count: number) =>
    Array.from({ length: count }, (_, at) => `Punkt ${at + 1}`).join("\n");
  const full: Partial<Approval> = {
    customer: "Familie Muster",
    price: { cents: 4550, currency: "EUR", vat: 19 },
    due: "15. Januar 2027",
    workshop: { name: "Werkstatt Winter", logo: LOGO },
    making: ["Mit dem Laser graviert", "Mit dem Laser geschnitten"],
  };

  it("is nothing where the pictures keep their room", () => {
    assert.equal(secondOf({ ...full, texts: list(9) }), "");
    assert.equal(secondOf({ ...full, texts: list(24) }), "");
    assert.equal(
      secondOf({ ...full, texts: list(3), note: "Bis Freitag prüfen" }),
      "",
    );
    // Smaller letters keep the names beside the picture before a sheet of their own does.
    const nine = { ...full, texts: list(9), customer: "", note: "Bis Freitag" };
    assert.equal(secondOf(nine), "");
    assert.match(approvalBody(approval(nine), "de"), /texts small/);
    // A page of little beside its texts has room for a longer note.
    assert.equal(secondOf({ texts: list(3), note: lines(5) }), "");
  });

  it("is the note where that is what takes the room, and both where both do", () => {
    // As these were found: the line to sign lay below the edge of the page.
    assert.equal(
      secondOf({ ...full, texts: list(24), note: lines(10) }),
      "note",
    );
    assert.equal(
      secondOf({ ...full, texts: list(3), note: lines(14) }),
      "note",
    );
    assert.equal(
      secondOf({ ...full, texts: [], note: "Bitte prüfen. ".repeat(42) }),
      "note",
    );
    assert.equal(
      secondOf({ ...full, texts: list(40), note: lines(14) }),
      "texts and note",
    );
  });

  it("is the texts where they are many, long or beside a note", () => {
    assert.equal(secondOf({ ...full, texts: list(25) }), "texts");
    assert.equal(
      secondOf({ ...full, texts: list(24), note: "Bis Freitag prüfen" }),
      "texts",
    );
    const long = "Zur Hochzeit von Annabelle und Maximilian am 12. Mai";
    assert.equal(secondOf({ ...full, texts: list(12, long) }), "texts");
    // Capitals are wider than small letters, and Chinese ones wider still.
    const size = (text: string) =>
      /class="texts (\w+)/.exec(
        approvalBody(approval({ texts: list(4, text) }), "de"),
      )?.[1];
    assert.equal(size("herzlich willkommen, mia"), "large");
    assert.equal(size("HERZLICH WILLKOMMEN, MIA"), "middle");
    assert.equal(size("祝新婚快乐百年好合永结同心白头偕老"), "middle");
  });

  it("takes the way that leaves most to the pictures where none leaves enough", () => {
    const rows = Array.from(
      { length: 16 },
      (_, at) => `Teil ${at + 1}: 30 × 20 cm, 3 mm dick`,
    );
    // The rows are longer than the texts, so that those may stay.
    assert.equal(secondOf({ ...full, texts: list(3), size: rows }), "");
    assert.equal(
      secondOf({ ...full, texts: list(3), size: rows, note: lines(9) }),
      "note",
    );
  });

  it("never cuts the page off, whatever it says", () => {
    const sheet = /\.sheet \{([^}]*)\}/.exec(APPROVAL_STYLE)?.[1] ?? "";
    assert.match(sheet, /min-height: 297mm/);
    assert.doesNotMatch(sheet, /[^-]height: 297mm;.*overflow: hidden/);
    assert.ok(!sheet.includes("overflow"));
  });
});

describe("the papers of the workshop", () => {
  it("carry its name or its logo where the user gave one", () => {
    const top = (workshop?: { name: string; logo: string }) =>
      paperHeader({ title: "T", about: "", facts: [], workshop });
    assert.ok(!top().includes("workshop"));
    assert.ok(!top({ name: "", logo: "" }).includes("workshop"));
    assert.equal(top({ name: "W", logo: "" }).includes("<img"), false);
    assert.ok(top({ name: "", logo: LOGO }).includes(`src="${LOGO}" alt=""`));
    assert.ok(!top().includes('class="about"'));
    const day = new Date(2026, 11, 19);
    assert.equal(paperDate(day, "en"), "19 December 2026");
    assert.equal(paperDate(day, "de"), "19. Dezember 2026");
  });
});
