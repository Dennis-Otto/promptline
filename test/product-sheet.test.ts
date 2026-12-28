import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { z } from "zod";
import { APPROVAL_INPUT } from "../src/main/mcp/approval-tools.ts";
import { PRODUCT_INPUT } from "../src/main/mcp/product-pictures.ts";
import {
  type ApprovalFields,
  approvalAsked,
  ChosenDrawing,
  fieldsFor,
  goodsAsked,
  isPriceWrong,
  type ProductFields,
  previewAsked,
  productAsked,
  productOptions,
  type Shown,
} from "../src/renderer/product-sheet.ts";
import { textOf } from "../src/shared/i18n.ts";
import { typedCents } from "../src/shared/orders/for-job.ts";

const text = textOf("en");

const fields = (more: Partial<ProductFields> = {}): ProductFields => ({
  kind: "",
  piece: "",
  body: "",
  colour: "",
  stand: "",
  light: "",
  side: "",
  background: "",
  shape: "square",
  motion: "still",
  turn: "",
  ...more,
});

const shown = (kind: Shown["kind"], more: Partial<Shown> = {}): Shown => ({
  kind,
  count: 1,
  backgrounds: ["white", "grey", "transparent", "dark"],
  ...more,
});

/** What the tool takes of an ask or of a part of it, which refuses what its input doesn't hold. */
const taken = (asked: unknown) =>
  z.strictObject(PRODUCT_INPUT).partial().parse(asked);

describe("the sheet of the product picture", () => {
  it("shows the fields that count for what the design is made into", () => {
    const of = (
      kind: Shown["kind"],
      more: Partial<ProductFields> = {},
      count = 1,
    ) => [...fieldsFor(kind, count, fields(more))].join();
    assert.equal(of("mug"), "body,colour");
    assert.equal(of("mug", { body: "glass" }), "body");
    assert.equal(of("glass"), "body");
    assert.equal(of("wine-glass"), "body");
    assert.equal(of("glass", { body: "steel" }), "body,colour");
    assert.equal(of("flat", {}, 3), "piece,colour,side");
    assert.equal(of("piece"), "");
    // Plates that nothing puts together may be mirrored as a flat sheet is.
    assert.equal([...fieldsFor("piece", 1, fields(), true)].join(), "side");
    assert.equal(of("canvas"), "");
    assert.equal(of("crystal"), "stand");
    assert.equal(of("crystal", { stand: "none" }), "stand");
    assert.equal(of("crystal", { stand: "wood" }), "stand,light");
    assert.equal(of("night-light"), "stand,light,side");
  });

  it("offers what the drawing says first, and only the backgrounds that fit", () => {
    const before = productOptions(fields(), null, text);
    assert.match(before.kind, /^<option value="" selected>Automatic<\/option>/);
    assert.match(before.background, /value="wall"/);
    const mug = productOptions(fields(), shown("mug"), text);
    assert.match(
      mug.kind,
      /^<option value="" selected>Automatic \(Mug\)<\/option>/,
    );
    assert.match(mug.kind, /<option value="wine-glass">Wine glass<\/option>/);
    assert.doesNotMatch(mug.background, /value="wall"/);
    assert.match(mug.colour, /<option value="navy|<option value="blue">Blue/);
    assert.doesNotMatch(mug.motion, /assembly/);
    assert.match(mug.stand, /value="none"/);
    // Chosen by the user, the automatic says no more what it would be.
    const chosen = productOptions(
      fields({ kind: "tumbler", body: "steel" }),
      shown("tumbler"),
      text,
    );
    assert.match(chosen.kind, /^<option value="">Automatic<\/option>/);
    assert.match(chosen.kind, /value="tumbler" selected/);
    assert.match(chosen.body, /value="steel" selected/);
    const night = productOptions(fields(), shown("night-light"), text);
    assert.doesNotMatch(night.stand, /value="none"/);
    assert.match(night.light, /value="off">/);
    assert.match(night.side, /value="behind">Mirrored/);
    const piece = productOptions(fields(), shown("piece", { count: 2 }), text);
    assert.match(piece.motion, /value="assembly:video"/);
    assert.equal(
      piece.piece,
      '<option value="" selected>All, the first in the picture</option><option value="1">1</option><option value="2">2</option>',
    );
    assert.match(
      productOptions(fields({ piece: "2" }), shown("flat", { count: 2 }), text)
        .piece,
      /value="2" selected/,
    );
  });

  it("asks for what the user chose, and leaves the rest to the drawing", () => {
    assert.deepEqual(goodsAsked(fields(), shown("mug")), {});
    // Before the first preview nothing counts but the kind.
    assert.deepEqual(
      goodsAsked(fields({ kind: "mug", colour: "black" }), null),
      { made_into: "mug" },
    );
    const lamp = goodsAsked(
      fields({
        kind: "night-light",
        piece: "2",
        // Of another kind that was shown before.
        body: "glass",
        colour: "red",
        stand: "black",
        light: "blue",
        side: "behind",
        background: "dark",
        turn: "-30",
      }),
      shown("night-light", { count: 3 }),
    );
    assert.deepEqual(lamp, {
      made_into: "night-light",
      piece: 2,
      stand: "black",
      light: "blue",
      from_behind: true,
      background: "dark",
      turn: -30,
    });
    taken(lamp);
    // Which one is asked for only where the user chose it: the page is for all else.
    assert.deepEqual(goodsAsked(fields(), shown("flat", { count: 3 })), {});
    assert.deepEqual(
      goodsAsked(fields({ side: "behind" }), shown("piece", { lying: true })),
      { from_behind: true },
    );
    assert.deepEqual(
      goodsAsked(fields({ side: "behind" }), shown("piece")),
      {},
    );
    assert.deepEqual(
      goodsAsked(fields({ light: "off" }), shown("night-light")),
      { lit: false },
    );
    assert.deepEqual(
      taken(
        goodsAsked(fields({ body: "steel", colour: "blue" }), shown("mug")),
      ),
      { body: "steel", color: "blue" },
    );
  });

  it("asks for a picture, a GIF or a video of the format that the window records", () => {
    const asked = (motion: string, mp4 = true) =>
      productAsked(fields({ motion }), shown("mug"), "Mug", mp4);
    assert.deepEqual(asked("still"), {
      title: "Mug",
      motion: "still",
      shape: "square",
    });
    assert.deepEqual(taken(asked("turntable:gif")), {
      title: "Mug",
      motion: "turntable",
      format: "gif",
      shape: "square",
    });
    assert.equal(asked("assembly:video").format, "mp4");
    assert.equal(asked("turntable:video", false).format, "webm");
    assert.deepEqual(
      taken(
        previewAsked(
          fields({ motion: "turntable:video", shape: "story" }),
          shown("mug"),
        ),
      ),
      { title: "Preview", motion: "still", shape: "story" },
    );
  });
});

describe("the sheet of the page to approve", () => {
  const typed = (more: Partial<ApprovalFields> = {}): ApprovalFields => ({
    title: "",
    language: "de",
    customer: "",
    quantity: "1",
    texts: "",
    price: "",
    own: "",
    due: "",
    note: "",
    ...more,
  });
  const asks = (more: Partial<ApprovalFields> = {}, product = {}) => {
    const asked = approvalAsked(typed(more), product);
    z.strictObject(APPROVAL_INPUT).parse(asked);
    return asked;
  };

  it("asks only for what the user typed", () => {
    assert.deepEqual(asks(), { language: "de", quantity: 1 });
    assert.deepEqual(
      asks(
        {
          title: " Tasse ",
          customer: " Familie Muster ",
          quantity: "12",
          texts: " Emma \r\n\r\nFür immer\n",
          price: "own",
          own: "39,80",
          due: "2027-01-15",
          note: " Bis Freitag ",
        },
        { made_into: "mug", color: "black" },
      ),
      {
        made_into: "mug",
        color: "black",
        title: "Tasse",
        language: "de",
        customer: "Familie Muster",
        quantity: 12,
        texts: ["Emma", "Für immer"],
        price: 39.8,
        due: "2027-01-15",
        note: "Bis Freitag",
      },
    );
    assert.equal(asks({ price: "quote" }).price, "quote");
  });

  it("reads a price as German and English write it", () => {
    for (const [own, price] of [
      ["49,90", 49.9],
      ["49.9", 49.9],
      ["1.200", 1200],
      ["1,200", 1200],
      ["1 200", 1200],
      ["1.234,50 €", 1234.5],
      ["1,234.50", 1234.5],
      ["\u20ac\u00a01\u202f234,50", 1234.5],
      // As an order of a price fills it in.
      [typedCents(123_450, "de"), 1234.5],
      [typedCents(123_450, "en"), 1234.5],
    ] as const) {
      assert.equal(asks({ price: "own", own }).price, price, own);
      assert.equal(isPriceWrong({ price: "own", own }), false, own);
    }
  });

  it("refuses a price that can't be read, rather than leaving it out", () => {
    for (const own of ["abc", "-3", "1.2345", "ca. 50", "€", "12,3456"]) {
      assert.equal(isPriceWrong({ price: "own", own }), true, own);
      assert.equal(asks({ price: "own", own }).price, undefined);
      // It counts only where the page shows it.
      assert.equal(isPriceWrong({ price: "quote", own }), false);
    }
    // Nothing is typed yet.
    assert.equal(isPriceWrong({ price: "own", own: " " }), false);
    assert.equal(asks({ price: "own", own: "" }).price, undefined);
  });

  it("takes one piece at least", () => {
    assert.equal(asks({ quantity: "" }).quantity, 1);
    assert.equal(asks({ quantity: "0" }).quantity, 1);
    assert.equal(asks({ quantity: "2.6" }).quantity, 3);
  });
});

describe("the drawing that the fields are for", () => {
  const drawn = { objects: { name: {} } };
  const blank = { objects: {} };

  it("is that of its tab, however the tabs are named", () => {
    const drawings = new ChosenDrawing();
    const first = drawings.of(1, drawn);
    // The same drawing, changed and saved under a name meanwhile.
    assert.equal(drawings.of(1, { objects: { name: {}, more: {} } }), first);
    const second = drawings.of(2, drawn);
    assert.notEqual(second, first);
    assert.notEqual(drawings.of(1, drawn), second);
  });

  it("is another once a file is opened in a tab as it began", () => {
    const drawings = new ChosenDrawing();
    const before = drawings.of(1, blank);
    const opened = drawings.of(1, drawn);
    assert.notEqual(opened, before);
    assert.equal(drawings.of(1, drawn), opened);
    // Before any document came.
    assert.notEqual(drawings.of(undefined, undefined), opened);
  });
});
