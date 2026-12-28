import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import {
  type DrawnNames,
  drawnNames,
  newFamily,
  withDrafts,
} from "../src/shared/document/drawn-names.ts";
import {
  drawnRequest,
  namedDesign,
} from "../src/shared/document/drawn-series.ts";
import type {
  Document,
  DrawObject,
  Path,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { orderPlan } from "../src/shared/document/order.ts";
import {
  type PersonalResult,
  personalJob,
} from "../src/shared/document/personal-job.ts";
import { plateObjects } from "../src/shared/document/plates.ts";
import {
  FONT_FAMILY,
  type OutlineFont,
  textOutline,
} from "../src/shared/document/text.ts";
import { MARKED, SIGN, signDocument } from "./lettering-fixtures.ts";

const ANNA = SIGN.replaceAll("55", "54");
const RATES = { hourlyRate: 60, setupCost: 5, materialPrice: 25, margin: 20 };

/** The outline of a text in the font of the app, as the window and the main process give it. */
const outline = (text: { fontSize: number }, words: string) =>
  textOutline(mainFont() as OutlineFont, words, text.fontSize);

interface Extra {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly text?: string;
  readonly lettering?: typeof MARKED;
}

/** The sign with more objects, all in one group where asked. */
function signWith(extras: readonly Extra[], group?: string): Document {
  const document = signDocument();
  const add = extras.map(
    ({ id, at, text, lettering }, index): Operation => ({
      type: "add-object",
      layer: document.layers[0]?.id as string,
      index,
      object: {
        id,
        name: id,
        transform: [1, 0, 0, 1, ...at],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.2 },
        process: null,
        ...(text === undefined
          ? { kind: "path", d: SIGN, ...(lettering ? { lettering } : {}) }
          : {
              kind: "text",
              text,
              fontFamily: FONT_FAMILY,
              fontSize: 5,
              ...(text ? { d: outline({ fontSize: 5 }, text) } : {}),
            }),
      } as DrawObject,
    }),
  );
  return applyAll(document, [
    ...add,
    ...(group
      ? [
          { type: "add-group", group: { id: group, name: "Satz" } } as const,
          ...["sign", ...extras.map((each) => each.id)].map(
            (id): Operation => ({
              type: "update-object",
              id,
              patch: { group },
            }),
          ),
        ]
      : []),
  ]).document;
}

/** The names of the design with Anna drawn into it. */
const anna: DrawnNames = drawnNames(
  withDrafts(newFamily("one", { d: SIGN, lettering: MARKED }), "Anna", [
    { d: ANNA, pieces: 1 },
  ]),
  { id: "sign", d: SIGN, lettering: MARKED },
);

/** What the worker makes of a design and the rows of its names. */
function laid(
  document: Document,
  design: readonly string[],
  rows: readonly Record<string, string>[],
): { result: PersonalResult; made: Document } {
  const job = personalJob(
    {
      document,
      request: drawnRequest(document, design, rows, anna),
      fonts: { [FONT_FAMILY]: new Uint8Array() },
      layout: "nest",
      personal: true,
      gap: 2,
      budget: 200,
    },
    () => mainFont() as OutlineFont,
  );
  for (;;) {
    const { done, value } = job.next();
    if (done) {
      return {
        result: value,
        made: applyAll(document, value.operations).document,
      };
    }
  }
}

const paths = (document: Document) =>
  Object.values(document.objects).filter(
    (object): object is Path => object.kind === "path",
  );

describe("the design of a list of names", () => {
  it("is the outline alone, or its group", () => {
    assert.deepEqual(namedDesign(signDocument(), []).design, ["sign"]);
    assert.equal(namedDesign(signDocument(), ["sign"]).path.id, "sign");
    const grouped = signWith([{ id: "date", at: [30, 35], text: "1." }], "g");
    for (const ids of [[], ["date"]]) {
      assert.deepEqual(namedDesign(grouped, ids).design.sort(), [
        "date",
        "sign",
      ]);
    }
  });

  it("is all that lies on the outline where nothing is selected", () => {
    const document = signWith([
      { id: "date", at: [40, 60], text: "24.12." },
      { id: "beside", at: [180, 30] },
      { id: "empty", at: [40, 60], text: "" },
    ]);
    assert.deepEqual(namedDesign(document, []).design.sort(), ["date", "sign"]);
    assert.deepEqual(namedDesign(document, ["sign"]).design, ["sign"]);
  });

  it("needs one marked name", () => {
    assert.throws(
      () => namedDesign(signDocument(null), []),
      /holds no marked name/,
    );
    const two = signWith([{ id: "other", at: [150, 30], lettering: MARKED }]);
    assert.throws(() => namedDesign(two, []), /2 marked names.*Muster, Muster/);
    assert.equal(namedDesign(two, ["other"]).path.id, "other");
  });
});

describe("a series of drawn names", () => {
  it("makes each name a path of its own, named after it, on as many plates as they take", () => {
    const rows = [
      ...Array.from({ length: 5 }, () => ({ Name: "Anna" })),
      { Name: "Muster" },
    ];
    const { result, made } = laid(signDocument(), ["sign"], rows);
    const all = paths(made);
    assert.deepEqual(all.map((each) => each.name).sort(), [
      ...Array.from({ length: 5 }, () => "Anna"),
      "Muster",
    ]);
    assert.deepEqual(all.map((each) => each.lettering?.text).sort(), [
      ...Array.from({ length: 5 }, () => "Anna"),
      "Muster",
    ]);
    assert.equal(all.filter((each) => each.d === ANNA).length, 5);
    // One path is a piece by itself, without a group round it.
    assert.deepEqual(Object.keys(made.groups ?? {}), []);
    assert.equal(
      all.some((each) => each.group),
      false,
    );
    assert.equal(result.copies[0]?.id, "sign");
    assert.equal(result.copies[0]?.name, "Anna");
    assert.equal(result.left, 0);
    // Four signs of 100 × 80 mm fit onto 300 × 200 mm, the rest onto the next plate.
    assert.equal(result.plates, 2);
    assert.equal(
      plateObjects(made, 1).length + plateObjects(made, 0).length,
      6,
    );
  });

  it("fills the texts of a design by the same rows, each piece a group of its name", () => {
    const document = signWith([{ id: "date", at: [40, 60], text: "{Datum}" }]);
    const { design } = namedDesign(document, []);
    const { result, made } = laid(document, design, [
      { Name: "Anna", Datum: "24.12." },
      { Name: "Muster", Datum: "25.12." },
    ]);
    assert.deepEqual(
      result.copies.map((copy) => made.groups?.[copy.group as string]?.name),
      ["Anna", "Muster"],
    );
    for (const { group, name } of result.copies) {
      const own = Object.values(made.objects).filter(
        (object) => object.group === group,
      );
      const date = own.find((object) => object.kind === "text");
      const path = own.find((object) => object.kind === "path");
      assert.equal(path?.lettering?.text, name);
      assert.equal(date?.text, name === "Anna" ? "24.12." : "25.12.");
    }
  });

  it("keeps the group of a design that is one", () => {
    const document = signWith([{ id: "date", at: [40, 60], text: "1." }], "g");
    const { made } = laid(
      document,
      ["sign", "date"],
      [{ Name: "Anna" }, { Name: "Muster" }],
    );
    assert.deepEqual(
      Object.values(made.groups ?? {})
        .map((group) => group.name)
        .sort(),
      ["Anna", "Muster"],
    );
  });

  it("goes into an order, whose plates have the names of the rows", () => {
    const document = signDocument();
    const rows = [{ Name: "Anna" }, { Name: "Anna" }, { Name: "Muster" }];
    const order = orderPlan(
      document,
      ["sign"],
      rows,
      outline,
      RATES,
      2,
      false,
      anna,
    );
    assert.deepEqual(
      order.plates.flatMap((plate) =>
        paths(plate.document).map((path) => path.lettering?.text),
      ),
      ["Anna", "Anna", "Muster"],
    );
    assert.throws(
      () =>
        orderPlan(
          document,
          ["sign"],
          [{ Name: "Ben" }],
          outline,
          RATES,
          2,
          false,
          anna,
        ),
      /“Ben” isn't drawn into the design yet/,
    );
  });

  it("needs a name", () => {
    assert.throws(
      () => drawnRequest(signDocument(), ["sign"], [], anna),
      /at least one name/,
    );
  });
});
