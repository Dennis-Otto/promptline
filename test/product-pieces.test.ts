/** How many pieces a drawing gives, how often it is made for a quantity, and the back of a sheet. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MATERIALS } from "../src/shared/document/materials.ts";
import {
  type Document,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  type GoodsInput,
  goodsOf,
  type Plate,
} from "../src/shared/product/goods.ts";
import {
  drawingsFor,
  eachGoods,
  fromBack,
  piecesOf,
  quotedText,
  sheetBack,
} from "../src/shared/product/pieces.ts";
import {
  drawing,
  mug,
  mugs,
  print,
  shape,
  sign,
  square,
  twoSided,
} from "./goods-fixtures.ts";
import { assembledBox, boxDocument } from "./solidcraft-fakes.ts";

/** Three mugs, each with a name. */
const THREE = mugs("Anna", "Ben", "Mia");

const pieces = (document: Document, input: GoodsInput = {}) =>
  piecesOf(document, goodsOf(document, input, MATERIALS));

const times = (
  document: Document,
  quantity: number,
  input: GoodsInput = {},
  chosen = input.piece !== undefined,
) =>
  drawingsFor(document, goodsOf(document, input, MATERIALS), chosen, quantity)
    .times;

/** So many squares of 60 mm in a row, as their sizes say. */
const squares = (...sizes: readonly number[]) =>
  drawing({ width: 400, height: 100 }, [], {
    cut: sizes.map((size, at) =>
      shape(`part-${at}`, square(10 + at * 80, 10, size)),
    ),
  });

/** Outlines that hold a name each. */
const named = (...names: readonly string[]) =>
  drawing({ width: 900, height: 100 }, [], {
    cut: names.map((text, at) =>
      shape(`name-${at}`, square(10 + at * 80, 10, 20 + at * 10), {
        lettering: { text },
      } as unknown as Partial<DrawObject>),
    ),
  });

const sheetOf = (document: Document): Plate => {
  const { goods } = goodsOf(document, { kind: "flat" }, MATERIALS);
  assert.ok(goods.kind === "flat");
  return goods.sheet;
};

describe("how many pieces a drawing gives", () => {
  it("is one for what is put together, and one a plate for what is no sheet", () => {
    assert.equal(pieces(assembledBox()), 1);
    assert.equal(pieces(mug()), 1);
    assert.equal(pieces(sign()), 1);
    assert.equal(pieces(THREE), 3);
  });

  it("isn't clear for parts beside each other, even for two that are alike", () => {
    assert.equal(pieces(boxDocument()), null);
    // The two feet of a stand are one product.
    assert.equal(pieces(squares(60, 60)), null);
    // Three flat sheets are three, as the user says, unless they differ.
    assert.equal(pieces(squares(60, 60, 60), { kind: "flat" }), 3);
    assert.equal(pieces(squares(60, 50), { kind: "flat" }), null);
  });

  it("is one for each name of a list, but not for a name that is there twice", () => {
    assert.equal(pieces(named("Anna", "Ben", "Mia")), 3);
    // The two layers of one name.
    assert.equal(pieces(named("Anna", "Anna")), null);
    const mixed = named("Anna", "Ben");
    assert.equal(
      pieces({
        ...mixed,
        objects: {
          ...mixed.objects,
          "name-1": shape("name-1", square(200, 10, 40)),
        },
      }),
      null,
    );
  });

  it("isn't clear for a series, whose copies may have no outline", () => {
    assert.equal(
      pieces({ ...print(), series: {} } as unknown as Document),
      null,
    );
  });

  it("gives each of them, or the one that the user chose", () => {
    const all = (input: GoodsInput) =>
      eachGoods(THREE, input, MATERIALS, goodsOf(THREE, input, MATERIALS)).map(
        (goods) => "plate" in goods && goods.plate,
      );
    assert.deepEqual(all({}), [0, 1, 2]);
    assert.deepEqual(all({ piece: 2 }), [1]);
  });
});

describe("how often a drawing is made for a quantity", () => {
  it("is as often as it takes, rounded up", () => {
    assert.equal(times(mug(), 7), 7);
    assert.equal(times(THREE, 3), 1);
    assert.equal(times(THREE, 7), 3);
    // The whole drawing once, whatever it gives.
    assert.equal(times(THREE, 1), 1);
    assert.equal(times(boxDocument(), 1), 1);
  });

  it("isn't known where the quantity may mean something else", () => {
    // Two of the three, or two sets of them.
    assert.equal(times(THREE, 2), null);
    assert.equal(times(boxDocument(), 4), null);
    // The quote is for all three, and the page for the second alone.
    assert.equal(times(THREE, 3, { piece: 2 }), null);
    assert.equal(times(mug(), 3, { piece: 1 }), 3);
  });

  it("says what the price is for", () => {
    const said = (times: number | null, pieces: number | null) =>
      quotedText({ times, pieces }, textOf("en"));
    assert.match(said(2, 3), /made 2 times, which gives 6 pieces/);
    assert.match(said(1, 3), /made 1 time, which gives 3 pieces/);
    assert.match(said(1, null), /the whole drawing, made once/);
    assert.match(said(null, 3), /shows no price/);
  });
});

describe("the back of a sheet", () => {
  it("lies on the next plate, turned over side to side", () => {
    const document = twoSided("sideways");
    const front = sheetOf(document);
    const back = sheetBack(document, front);
    assert.ok(back);
    assert.equal(back.plate, 1);
    const left = plateLeft(document, 1);
    assert.deepEqual(back.box, { x: left + 80, y: 10, width: 100, height: 60 });
    // The board counts once, not as a piece more for its back.
    assert.equal(goodsOf(document, { kind: "canvas" }).count, 1);
    const seen = fromBack(document, {
      kind: "flat" as const,
      sheet: front,
      colour: null,
    });
    assert.deepEqual(seen.sheet, back);
  });

  it("lies the other way round upside-down, and its holes with it", () => {
    const document = twoSided("upside-down");
    const front = {
      ...sheetOf(document),
      holes: [
        [
          [30, 20],
          [40, 20],
          [40, 30],
        ],
      ],
    } as unknown as Plate;
    const back = sheetBack(document, front);
    assert.ok(back);
    assert.equal(back.box.y, 30);
    assert.deepEqual(
      back.holes[0]?.map(([, y]) => y),
      [70, 80, 80],
    );
  });

  it("is none for a sheet of one side, for an empty back and for what is no sheet", () => {
    const one = sign();
    assert.equal(sheetBack(one, sheetOf(one)), null);
    const empty = twoSided("sideways", []);
    assert.equal(sheetBack(empty, sheetOf(empty)), null);
    const goods = {
      kind: "flat" as const,
      sheet: sheetOf(empty),
      colour: null,
    };
    assert.equal(fromBack(empty, goods), goods);
    const cup = goodsOf(mug()).goods;
    assert.equal(fromBack(mug(), cup), cup);
  });
});
