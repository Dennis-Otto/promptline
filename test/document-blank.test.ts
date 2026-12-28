/**
 * The blank that a drawing is for: what the document keeps of it, how long it counts, what
 * a project file of it takes back, and what the check finds beyond where it takes print.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blankItems } from "../src/shared/document/blank-check.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { DEFAULT_INK_PRICES } from "../src/shared/document/device-cost.ts";
import {
  blankOn,
  blankPlates,
  blankSeen,
  type DocumentBlank,
  documentBlankProblem,
  onShape,
  turnedBlank,
} from "../src/shared/document/document-blank.ts";
import { documentFrom } from "../src/shared/document/file.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  FORMAT_VERSION,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { DEFAULT_RATES, priceOf } from "../src/shared/document/price.ts";
import { quoteJob } from "../src/shared/document/quote.ts";
import { materialThickness } from "../src/shared/solid/parts.ts";

/** A slate of 100 mm across with a rim of 10 mm that takes no print. */
const slate = (more: Partial<DocumentBlank> = {}): DocumentBlank => ({
  id: "slate",
  name: "Schiefer Probe",
  kind: "flat",
  width: 100,
  height: 60,
  area: [
    [
      [10, 10],
      [90, 10],
      [90, 50],
      [10, 50],
    ],
  ],
  ...more,
});

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    width,
    height,
    cornerRadius: 0,
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    ...more,
  }) as DrawObject;

/** A drawing on a slate with some objects on one layer that engraves. */
const drawing = (
  objects: readonly DrawObject[] = [],
  blank: DocumentBlank | null = slate(),
  more: Partial<Document> = {},
): Document => ({
  version: FORMAT_VERSION,
  units: "mm",
  artboard: { width: 100, height: 60, machine: "x1" },
  layers: [
    {
      id: "layer",
      name: "Gravur",
      visible: true,
      locked: false,
      process: "engrave-raster",
      objects: objects.map(({ id }) => id),
    },
  ],
  objects: Object.fromEntries(objects.map((each) => [each.id, each])),
  ...(blank ? { blank } : {}),
  ...more,
});

describe("the blank of a document", () => {
  it("is set and taken away as an operation with its inverse", () => {
    const plain = drawing([], null);
    const set = apply(plain, { type: "set-blank", blank: slate() });
    assert.equal(set.document.blank?.name, "Schiefer Probe");
    assert.deepEqual(set.inverse, { type: "set-blank", blank: null });
    const back = apply(set.document, set.inverse);
    assert.deepEqual(back.document, plain);
    assert.deepEqual(back.inverse, { type: "set-blank", blank: slate() });
    assert.throws(
      () => apply(plain, { type: "set-blank", blank: slate({ name: "" }) }),
      new DocumentError("The blank is wrong: its name has 1 to 80 characters."),
    );
  });

  it("comes back from a project file, and a wrong one only goes", () => {
    const kept = documentFrom({
      format: "promptline",
      ...drawing([rect("a", 20, 20, 10, 10)]),
    });
    assert.deepEqual(kept.blank, slate());
    const wrong = documentFrom({
      format: "promptline",
      ...drawing([rect("a", 20, 20, 10, 10)]),
      blank: { ...slate(), width: "wide" },
    });
    assert.equal(wrong.blank, undefined);
    assert.equal(wrong.objects.a?.name, "a");
  });

  it("says what is wrong with it", () => {
    const problem = (more: object) =>
      documentBlankProblem({ ...slate(), ...more });
    assert.equal(problem({}), null);
    assert.equal(
      problem({ thickness: 5, price: 2, outline: slate().area }),
      null,
    );
    assert.match(documentBlankProblem(null) as string, /^its id is/);
    assert.match(problem({ id: "a b" }) as string, /^its id is/);
    assert.match(problem({ name: 3 }) as string, /^its name has/);
    assert.match(problem({ name: "x".repeat(81) }) as string, /^its name has/);
    assert.match(problem({ kind: "sheet" }) as string, /^its kind is cup/);
    assert.match(problem({ height: 0 }) as string, /^its width and height/);
    assert.match(problem({ thickness: 0 }) as string, /^its thickness is/);
    assert.match(problem({ price: -1 }) as string, /^its price is/);
    assert.equal(
      problem({ outline: [] }),
      "its outline is wrong: it has a loop or more",
    );
    assert.match(problem({ area: [[[0, 0]]] }) as string, /^its area is wrong/);
  });

  it("counts only while the artboard has its size", () => {
    assert.equal(blankOn(drawing())?.id, "slate");
    assert.equal(blankOn(drawing([], null)), null);
    const larger = drawing([], slate(), {
      artboard: { width: 120, height: 60 },
    });
    assert.equal(blankOn(larger), null);
    assert.deepEqual(blankPlates(larger), []);
    assert.equal(blankSeen(larger), null);
  });

  it("is each plate of its size, a back being no other one", () => {
    const three = drawing([], slate(), {
      plates: 3,
      plateBacks: [{ plate: 1, flip: "sideways", align: "jig" }],
    });
    assert.deepEqual(blankPlates(three), [0, 2]);
  });

  it("shows an agent where it takes print as a box", () => {
    assert.deepEqual(blankSeen(drawing()), {
      id: "slate",
      name: "Schiefer Probe",
      kind: "flat",
      width: 100,
      height: 60,
      area: { x: 10, y: 10, width: 80, height: 40 },
    });
    const { area: _, ...whole } = slate({ outline: slate().area });
    assert.deepEqual(blankSeen(drawing([], whole))?.area, {
      x: 0,
      y: 0,
      width: 100,
      height: 60,
    });
    assert.equal(
      (blankSeen(drawing([], whole)) as { outlined?: boolean }).outlined,
      true,
    );
  });

  it("turns a quarter with the artboard, but for a cup", () => {
    const turned = turnedBlank(slate({ outline: slate().area }));
    assert.deepEqual([turned?.width, turned?.height], [60, 100]);
    // The left top corner of where it takes print lies at the right top now.
    assert.deepEqual(turned?.area?.[0]?.[0], [50, 10]);
    assert.deepEqual(turned?.outline?.[0]?.[2], [10, 90]);
    const { area: _, ...plain } = slate();
    assert.deepEqual(turnedBlank(plain), { ...plain, width: 60, height: 100 });
    assert.equal(turnedBlank(slate({ kind: "cup" })), null);
  });

  it("knows what lies on its outline, its edge and its holes included", () => {
    const on = onShape([
      ...(slate().area as []),
      [
        [40, 20],
        [60, 20],
        [60, 40],
        [40, 40],
      ],
    ]);
    assert.equal(on([20, 20]), true);
    assert.equal(on([10, 30]), true);
    assert.equal(on([9.95, 30]), true);
    assert.equal(on([9.8, 30]), false);
    assert.equal(on([50, 30]), false);
    assert.equal(on([40, 30]), true);
  });

  it("gives how thick the material is, before the library", () => {
    const material = { id: "slate-7", name: "Slate 7 mm" };
    const library = [{ id: "slate-7", thickness: 7 }];
    assert.equal(
      materialThickness(drawing([], slate(), { material }), library),
      7,
    );
    assert.equal(
      materialThickness(
        drawing([], slate({ thickness: 5 }), { material }),
        library,
      ),
      5,
    );
  });

  it("is what a quote reckons with, by the piece, once it has a price", () => {
    const job = (blank: DocumentBlank) =>
      quoteJob(
        drawing([rect("a", 20, 20, 10, 10)], blank, {
          material: { id: "slate-7", name: "Slate" },
        }),
        [],
        DEFAULT_INK_PRICES,
      );
    assert.deepEqual(job(slate({ price: 2.5 })).material, {
      id: "slate",
      name: { en: "Schiefer Probe", de: "Schiefer Probe" },
      price: { per: "piece", amount: 2.5 },
    });
    assert.equal(job(slate()).material?.id, "slate-7");
  });

  it("is what the price of the inspector counts on each plate, in place of the area", () => {
    const two = { plates: 2 };
    const [left] = plateCornerOf(drawing([], slate(), two), 1);
    const objects = [
      rect("a", 20, 20, 10, 10),
      rect("b", (left as number) + 20, 20, 10, 10),
    ];
    const price = (blank: DocumentBlank) =>
      priceOf(drawing(objects, blank, two), DEFAULT_RATES, 3)?.material;
    assert.equal(price(slate({ price: 2.5 })), 5);
    assert.equal(price(slate()), (200 / 1e6) * DEFAULT_RATES.materialPrice);
  });
});

describe("what the check finds on a blank", () => {
  const found = (
    objects: readonly DrawObject[],
    blank = slate(),
    more: Partial<Document> = {},
  ) => blankItems(drawing(objects, blank, more)).map(({ id }) => id);

  it("is what reaches beyond where it takes print, with the place", () => {
    const document = drawing([
      rect("inside", 20, 20, 20, 10),
      rect("beyond", 80, 20, 15, 10),
    ]);
    const [item, ...more] = blankItems(document);
    assert.equal(more.length, 0);
    assert.equal(item?.id, "beyond");
    assert.ok((item?.at[0] as number) > 90);
    const finding = checkDocument(document).find(
      ({ kind }) => kind === "blank-area",
    );
    assert.deepEqual(finding?.ids, ["beyond"]);
    assert.equal(finding?.severity, "warning");
  });

  it("leaves out what no machine makes, what is hidden and what lies beside the artboard", () => {
    const beyond = rect("beyond", 80, 20, 15, 10);
    assert.deepEqual(found([{ ...beyond, process: "none" }]), []);
    const document = drawing([beyond]);
    assert.deepEqual(
      blankItems({
        ...document,
        layers: document.layers.map((layer) => ({ ...layer, visible: false })),
      }),
      [],
    );
    assert.deepEqual(found([rect("beside", 80, 20, 30, 10)]), []);
    assert.deepEqual(found([rect("before", -5, 20, 30, 10)]), []);
    assert.deepEqual(
      found([{ ...beyond, kind: "path", d: "" } as unknown as DrawObject]),
      [],
    );
    const { area: _, ...whole } = slate();
    assert.deepEqual(found([beyond], whole), []);
  });

  it("looks at every plate of its size", () => {
    const document = drawing([], slate(), { plates: 2 });
    const [left, top] = plateCornerOf(document, 1);
    const objects = [
      rect("first", 20, 20, 10, 10),
      rect("second", left + 2, top + 20, 10, 10),
    ];
    const items = blankItems(drawing(objects, slate(), { plates: 2 }));
    assert.deepEqual(
      items.map(({ id }) => id),
      ["second"],
    );
    assert.ok((items[0]?.at[0] as number) >= left);
    // A plate of a machine of its own is no blank.
    const own: Partial<Document> = { plates: 2, plateMachines: ["", "c1"] };
    const [across, down] = plateCornerOf(drawing([], slate(), own), 1);
    assert.deepEqual(
      found([rect("cut", across + 2, down + 20, 10, 10)], slate(), own),
      [],
    );
  });

  it("takes a picture over the whole of a round one as a print without a margin", () => {
    const round = Array.from({ length: 72 }, (_, at) => [
      50 + 50 * Math.cos((at / 72) * 2 * Math.PI),
      30 + 30 * Math.sin((at / 72) * 2 * Math.PI),
    ]) as [number, number][];
    const { area: _, ...bare } = slate({ outline: [round] });
    const picture = {
      ...rect("picture", 0, 0, 100, 60),
      kind: "image",
      src: "data:image/png;base64,AAAA",
      pixelWidth: 100,
      pixelHeight: 60,
    } as unknown as DrawObject;
    assert.deepEqual(found([picture], bare), []);
    assert.deepEqual(found([picture], slate({ outline: [round] })), [
      "picture",
    ]);
    assert.deepEqual(found([rect("a", 0, 0, 100, 60)], bare), ["a"]);
    assert.deepEqual(
      found([{ ...picture, width: 60 } as unknown as DrawObject], bare),
      ["picture"],
    );
  });
});
