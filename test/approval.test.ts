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
import { approvalFacts, sizeText } from "../src/shared/product/approval.ts";
import { type GoodsInput, goodsOf } from "../src/shared/product/goods.ts";
import {
  crystal,
  drawing,
  mug,
  nightLight,
  print,
  shape,
  sign,
  square,
  tumbler,
  words,
} from "./goods-fixtures.ts";
import { assembledBox, boxDocument } from "./solidcraft-fakes.ts";

const facts = (
  document: Document,
  locale: Locale = "de",
  input: GoodsInput = {},
) =>
  approvalFacts(
    document,
    goodsOf(document, input, MATERIALS).goods,
    MATERIALS,
    locale,
  );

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
    assert.deepEqual(facts(two, "en", { kind: "flat" }).open, ["Name"]);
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
