/** The sheet or the offcut of the stock that a drawing keeps: in its file, for its price and its quote, and in the words of a window and an agent. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_INK_PRICES } from "../src/shared/document/device-cost.ts";
import type { DocumentBlank } from "../src/shared/document/document-blank.ts";
import {
  type DocumentStock,
  documentStockProblem,
  stockArea,
  stockCalled,
  stockOn,
  stockPrice,
  stockSeen,
  stockSquareMetre,
} from "../src/shared/document/document-stock.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { DEFAULT_RATES, priceOf } from "../src/shared/document/price.ts";
import { quoteJob } from "../src/shared/document/quote.ts";
import { drawing, ELL, part, words } from "./stock-scenes.ts";

const sheet = (more: object = {}): DocumentStock => ({
  id: "sheet",
  kind: "sheet",
  name: "Pappel 3 mm",
  width: 600,
  height: 300,
  material: "poplar-3",
  price: 4.5,
  ...more,
});

const rest = (more: object = {}) =>
  sheet({
    id: "rest",
    kind: "offcut",
    width: 200,
    height: 150,
    outline: [ELL],
    ...more,
  });

describe("the stock of a document", () => {
  it("is set and taken away in steps that go back, and refused where it is wrong", () => {
    const plain = drawing();
    const set = apply(plain, { type: "set-stock", stock: sheet() });
    assert.deepEqual(set.document.stock, sheet());
    assert.deepEqual(set.inverse, { type: "set-stock", stock: null });
    const back = apply(set.document, { type: "set-stock", stock: null });
    assert.equal("stock" in back.document, false);
    assert.deepEqual(back.inverse, { type: "set-stock", stock: sheet() });
    assert.throws(
      () => apply(plain, { type: "set-stock", stock: sheet({ name: " " }) }),
      new DocumentError(
        "The sheet of the stock is wrong: its name has 1 to 80 characters.",
      ),
    );
  });

  it("is in the file of the drawing, and goes alone where it is wrong there", () => {
    const from = (stock: unknown) =>
      documentFrom({ format: "promptline", ...drawing(), stock }).stock;
    assert.deepEqual(from(rest()), rest());
    assert.equal(from({ ...rest(), kind: "box" }), undefined);
  });

  it("says what is wrong of each of its details", () => {
    assert.equal(documentStockProblem(sheet()), null);
    assert.equal(documentStockProblem(rest()), null);
    for (const [more, said] of [
      [{ id: "a b" }, /^its id/],
      [{ id: 7 }, /^its id/],
      [{ kind: "blank" }, /^its kind is sheet or offcut$/],
      [{ name: 7 }, /^its name/],
      [{ name: "x".repeat(81) }, /^its name/],
      [{ width: 0 }, /^its width and height/],
      [{ height: "wide" }, /^its width and height/],
      [{ material: 7 }, /^its material/],
      [{ price: -1 }, /^its price/],
      [{ outline: [[[0, 0]]] }, /^its outline is wrong/],
    ] as const) {
      assert.match(documentStockProblem(sheet(more)) ?? "", said);
    }
    assert.match(documentStockProblem(null) ?? "", /^its id/);
  });

  it("counts while the drawing is of its material and for no blank", () => {
    assert.equal(stockOn(drawing()), null);
    const on = drawing([], { stock: sheet() });
    assert.equal(stockOn(on)?.id, "sheet");
    const { material: _, ...none } = on;
    assert.equal(stockOn(none)?.id, "sheet");
    assert.equal(
      stockOn({ ...on, material: { id: "acrylic-3", name: "Acryl" } }),
      null,
    );
    const unnamed = sheet({ material: undefined });
    assert.equal(
      stockOn({
        ...on,
        stock: unnamed,
        material: { id: "acrylic-3", name: "Acryl" },
      }),
      unnamed,
    );
    const blank = {
      id: "slate",
      name: "Schiefer",
      kind: "flat",
      width: 600,
      height: 300,
    } as DocumentBlank;
    assert.equal(stockOn({ ...on, blank }), null);
  });

  it("goes by its material in the language of the window, or by its own name", () => {
    const named = sheet({ name: "Poplar plywood 3 mm" });
    assert.equal(stockCalled(named, "de"), "Pappelsperrholz 3 mm");
    assert.equal(stockCalled(named, "en"), "Poplar plywood 3 mm");
    assert.equal(stockCalled(sheet(), "de"), "Pappel 3 mm");
    assert.equal(
      stockCalled(sheet({ material: "own-oak", name: "Eiche" }), "en"),
      "Eiche",
    );
  });

  it("is told to an agent without its points", () => {
    assert.equal(stockSeen(drawing()), null);
    assert.deepEqual(stockSeen(drawing([], { stock: sheet() })), sheet());
    const { outline: _, ...plain } = rest();
    assert.deepEqual(stockSeen(drawing([], { stock: rest() })), {
      ...plain,
      outlined: true,
    });
  });
});

describe("what a sheet or an offcut costs", () => {
  it("is by its area, the holes of an offcut left out", () => {
    assert.equal(stockArea(sheet()), 180_000);
    assert.equal(stockArea(rest()), 19_200);
    assert.equal(stockSquareMetre(drawing([], { stock: sheet() })), 25);
    assert.equal(
      stockSquareMetre(drawing([], { stock: sheet({ price: undefined }) })),
      null,
    );
    assert.equal(stockSquareMetre(drawing()), null);
    assert.deepEqual(stockPrice(drawing([], { stock: sheet() })), {
      per: "sheet",
      amount: 4.5,
      width: 600,
      height: 300,
    });
    const offcut = stockPrice(drawing([], { stock: rest({ price: 0.48 }) }));
    assert.equal(offcut?.per, "m2");
    assert.equal(Math.round(offcut?.amount as number), 25);
    assert.equal(stockPrice(drawing()), null);
  });

  it("makes the material of the inspector's price and of the quote", () => {
    const parts = [part("a", 10, 10, 100, 100)];
    const price = (stock?: DocumentStock) =>
      priceOf(drawing(parts, stock ? { stock } : {}), DEFAULT_RATES, 1)
        ?.material as number;
    const usual = price();
    assert.ok(
      Math.abs(price(sheet()) - (usual / DEFAULT_RATES.materialPrice) * 25) <
        1e-9,
    );
    assert.equal(price(sheet({ price: undefined })), usual);
    const quoted = (stock?: DocumentStock) =>
      quoteJob(
        drawing(parts, stock ? { stock } : {}),
        words.library,
        DEFAULT_INK_PRICES,
      ).material?.price;
    assert.deepEqual(
      quoted(sheet()),
      stockPrice(drawing([], { stock: sheet() })),
    );
    assert.equal(quoted(), null);
  });
});
