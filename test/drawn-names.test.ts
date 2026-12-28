import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  drawnFill,
  drawnNames,
  drawnPatch,
  familyFrom,
  inFamily,
  keptNamesFrom,
  type LetteredOutline,
  MAX_NAME_DRAFTS,
  type NameFamily,
  namesMissing,
  newFamily,
  outlineKey,
  outlineOfName,
  sameOutline,
  withDrafts,
  withName,
  withNextDraft,
} from "../src/shared/document/drawn-names.ts";
import {
  letteredPath,
  letteringPatch,
  outlineBox,
} from "../src/shared/document/lettering-edit.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { transformedPath } from "../src/shared/document/path-data.ts";
import {
  MARKED,
  SIGN,
  STAKE_NAME,
  signDocument,
  stake,
} from "./lettering-fixtures.ts";

type LetteredPath = Path & LetteredOutline;

/** The sign with a strip of another height as its name, so that each name has an outline of its own. */
const signWith = (y: number) => SIGN.replaceAll("55", `${y}`);
const ANNA = signWith(54);
const BEN = signWith(53);

const design = { d: SIGN, lettering: MARKED };
const family = (): NameFamily => newFamily("one", design);
const withAnna = () =>
  withDrafts(
    family(),
    "Anna",
    [
      { d: BEN, pieces: 2 },
      { d: ANNA, pieces: 1 },
    ],
    40,
  );

const larger = (d: string) => transformedPath(d, [2, 0, 0, 3, 40, 7]) as string;

describe("outlines", () => {
  it("are the same in any place and size", () => {
    assert.equal(sameOutline(SIGN, SIGN), true);
    assert.equal(sameOutline(SIGN, larger(SIGN)), true);
    assert.equal(sameOutline(SIGN, ANNA), false);
    assert.equal(sameOutline(SIGN, "M0 0 L10 0 L10 10 Z"), false);
    assert.equal(sameOutline(SIGN, "no path"), false);
    assert.equal(sameOutline("no path", SIGN), false);
  });

  it("have a word for their parts and points", () => {
    assert.equal(outlineKey(SIGN), "4:16");
    assert.equal(outlineKey(larger(SIGN)), "4:16");
    assert.equal(outlineKey("no path"), "0:0");
  });
});

describe("the names of a design", () => {
  it("start with the name that it has", () => {
    const { base, names, list } = family();
    assert.deepEqual(names, []);
    assert.deepEqual(list, { rows: "", each: 1, out: [] });
    assert.deepEqual(base.room, { x: 10, y: 52, width: 80, height: 12 });
    assert.deepEqual(outlineOfName(family(), "Muster"), { d: SIGN, pieces: 1 });
    assert.equal(outlineOfName(family(), "Anna"), null);
    assert.throws(
      () => newFamily("one", { d: "M0 0 L10 0", lettering: MARKED }),
      /no closed outline/,
    );
  });

  it("take the draft in the fewest pieces, and another where the user asks", () => {
    const drawn = withAnna();
    assert.equal(outlineOfName(drawn, "Anna")?.d, ANNA);
    assert.equal(drawn.names[0]?.seconds, 40);
    const next = withNextDraft(drawn, "Anna");
    assert.equal(outlineOfName(next, "Anna")?.d, BEN);
    assert.equal(outlineOfName(withNextDraft(next, "Anna"), "Anna")?.d, ANNA);
    // The first of two that are equally good.
    const [ben] = withDrafts(drawn, "Ben", [
      { d: BEN, pieces: 1 },
      { d: ANNA, pieces: 1 },
    ]).names.slice(1);
    assert.equal(ben?.chosen, 0);
    // A name that isn't there has no other draft.
    assert.deepEqual(withNextDraft(drawn, "Ben"), drawn);
  });

  it("keep the newest drafts of a name that is drawn again", () => {
    let drawn = withDrafts(withAnna(), "Ben", [{ d: BEN, pieces: 1 }]);
    for (let at = 0; at < MAX_NAME_DRAFTS; at += 1) {
      drawn = withDrafts(drawn, "Anna", [{ d: BEN, pieces: 1 }]);
    }
    const anna = drawn.names.find((name) => name.text === "Anna");
    assert.equal(anna?.drafts.length, MAX_NAME_DRAFTS);
    assert.equal(anna?.chosen, MAX_NAME_DRAFTS - 1);
    // How long it took stays, where the new drafts don't say it.
    assert.equal(anna?.seconds, 40);
    assert.deepEqual(
      drawn.names.map((name) => name.text),
      ["Anna", "Ben"],
    );
    assert.equal("seconds" in (drawn.names[1] as object), false);
  });

  it("belong to the design in any size, and to each piece made of it", () => {
    const drawn = withAnna();
    assert.equal(inFamily(drawn, design), true);
    assert.equal(inFamily(drawn, { d: larger(SIGN), lettering: MARKED }), true);
    const piece = { d: ANNA, lettering: { ...MARKED, text: "Anna" } };
    assert.equal(inFamily(drawn, piece), true);
    assert.equal(inFamily(family(), piece), false);
    // Another name in the same outline, or the same marked elsewhere, is another design.
    assert.equal(
      inFamily(drawn, { d: SIGN, lettering: { ...MARKED, text: "Ben" } }),
      false,
    );
    const area = { ...MARKED.area, y: 0.1 };
    assert.equal(
      inFamily(drawn, { d: SIGN, lettering: { ...MARKED, area } }),
      false,
    );
    assert.equal(
      inFamily(drawn, { d: ANNA, lettering: { text: "Anna", area } }),
      false,
    );
  });

  it("take a name that was drawn by itself, also into a piece of another size", () => {
    const one = withName(family(), design, {
      text: "Anna",
      drafts: [{ d: ANNA, pieces: 1 }],
      before: 1,
      seconds: 50,
    });
    assert.equal(outlineOfName(one, "Anna")?.d, ANNA);
    assert.equal(one.base.pieces, 1);
    const larges = withName(
      one,
      { d: larger(SIGN), lettering: MARKED },
      {
        text: "Ben",
        drafts: [{ d: larger(BEN), pieces: 2 }],
        before: 3,
        seconds: 50,
      },
    );
    const ben = outlineOfName(larges, "Ben");
    assert.equal(ben?.pieces, 2);
    assert.equal(sameOutline(ben?.d as string, BEN), true);
    assert.match(ben?.d as string, /^M 0 0 L 100 0 /);
    // What was found first of the design stays.
    assert.equal(larges.base.pieces, 1);
    const none = withName(
      one,
      { d: "no path", lettering: MARKED },
      { text: "Emil", drafts: [{ d: ANNA, pieces: 1 }], before: 1, seconds: 1 },
    );
    assert.equal(none, one);
  });
});

describe("a design whose name is its edge", () => {
  const cake: NameFamily = [
    { text: "Ben", width: 40 },
    { text: "Annabelle", width: 100 },
  ].reduce(
    (family, { text, width }) =>
      withDrafts(family, text, [{ d: stake(width), pieces: 1 }]),
    newFamily("cake", { d: stake(100), lettering: STAKE_NAME }),
  );
  /** The drawing with the piece of a name, made from the piece that it is of now. */
  const madeOf = (document: Document, text: string): Document =>
    applyAll(document, [
      {
        type: "update-object",
        id: "sign",
        patch: drawnPatch(
          document,
          drawnNames(cake, letteredPath(document, "sign") as LetteredPath),
          { Name: text },
        ),
      },
    ]).document;
  const start = applyAll(signDocument(), [
    {
      type: "update-object",
      id: "sign",
      patch: { d: stake(100), lettering: STAKE_NAME },
    },
  ]).document;
  const boxOf = (document: Document) =>
    outlineBox((letteredPath(document, "sign") as LetteredPath).d);

  it("gives pieces of the same size, also from the piece of a shorter name", () => {
    const ben = madeOf(start, "Ben");
    assert.deepEqual(boxOf(ben), { x: 30, y: 0, width: 40, height: 60 });
    // The piece belongs to the family, and its names come out as large as from the design.
    for (const from of [ben, madeOf(ben, "Annabelle"), madeOf(ben, "Ben")]) {
      assert.deepEqual(boxOf(madeOf(from, "Ben")), boxOf(ben));
      assert.deepEqual(boxOf(madeOf(from, "Annabelle")), boxOf(start));
      assert.deepEqual(boxOf(madeOf(from, "Muster")), boxOf(start));
    }
  });

  it("keeps a name that was drawn into such a piece in its size", () => {
    const ben = letteredPath(madeOf(start, "Ben"), "sign") as LetteredPath;
    const drawn = {
      text: "Clara",
      drafts: [{ d: stake(60), pieces: 1 }],
      before: 1,
      seconds: 9,
    };
    const clara = outlineOfName(withName(cake, ben, drawn), "Clara");
    assert.deepEqual(outlineBox(clara?.d as string), {
      x: 20,
      y: 0,
      width: 60,
      height: 60,
    });
    // An outline that is none of the design leaves its names as they are.
    const other = { ...ben, lettering: { ...ben.lettering, text: "Emil" } };
    assert.equal(withName(cake, other, drawn), cake);
    assert.deepEqual(
      drawnNames(cake, { ...other, id: "sign" }).now,
      drawnNames(cake, { ...cake.base, id: "sign", lettering: STAKE_NAME }).now,
    );
  });
});

describe("the names in a file", () => {
  it("come back as they were", () => {
    const drawn = {
      ...withName(withAnna(), design, {
        text: "Ben",
        drafts: [{ d: BEN, pieces: 1 }],
        before: 2,
        seconds: 9,
      }),
      list: { rows: "Anna\nBen", each: 2, out: ["Ben"] },
    };
    assert.deepEqual(
      familyFrom("one", JSON.parse(JSON.stringify(drawn))),
      drawn,
    );
    assert.deepEqual(familyFrom("one", family()), family());
    const laid = { rows: "Anna", each: 1, out: ["Ben"], laid: true };
    assert.deepEqual(keptNamesFrom(laid), laid);
  });

  it("are found with their accents written either way", () => {
    const [one, two] = ["Zo\u00eb", "Zoe\u0308"];
    const zoe = { d: SIGN, lettering: { ...MARKED, text: two } };
    // The design of an older drawing, and a name of an older file.
    const drawn = newFamily("one", zoe);
    assert.equal(drawn.base.text, one);
    assert.equal(inFamily(drawn, zoe), true);
    assert.ok(outlineOfName(drawn, one));
    const file = {
      base: { ...drawn.base, text: two },
      names: [{ text: "Chloe\u0301", drafts: [{ d: ANNA, pieces: 1 }] }],
    };
    const read = familyFrom("one", file);
    assert.equal(read?.base.text, one);
    assert.equal(outlineOfName(read as NameFamily, "Chlo\u00e9")?.d, ANNA);
  });

  it("go without what isn't right", () => {
    const { base } = family();
    for (const raw of [
      null,
      { base: { ...base, d: 3 } },
      { base: { ...base, d: "M0 0" } },
      { base: { ...base, text: "" } },
      { base: { ...base, room: {} } },
    ]) {
      assert.equal(familyFrom("one", raw), null);
    }
    const read = familyFrom("one", {
      base: { ...base, pieces: "two" },
      names: [
        null,
        { text: 3, drafts: [{ d: ANNA, pieces: 1 }] },
        { text: " Anna", drafts: [{ d: ANNA, pieces: 1 }] },
        { text: "", drafts: [{ d: ANNA, pieces: 1 }] },
        { text: "x".repeat(61), drafts: [{ d: ANNA, pieces: 1 }] },
        { text: "Ben", drafts: "none" },
        {
          text: "Anna",
          drafts: [
            { d: 1 },
            { d: "M", pieces: 1 },
            { d: ANNA, pieces: 1.5 },
            { d: ANNA, pieces: 0 },
          ],
          chosen: 7,
          seconds: -1,
        },
        { text: "Clara", drafts: [{ d: BEN, pieces: 1 }], chosen: "a" },
      ],
      list: 7,
    });
    assert.deepEqual(read, {
      ...family(),
      names: [
        { text: "Anna", drafts: [{ d: ANNA, pieces: 1 }], chosen: 0 },
        { text: "Clara", drafts: [{ d: BEN, pieces: 1 }], chosen: 0 },
      ],
    });
    assert.deepEqual(familyFrom("one", { base }), family());
    assert.deepEqual(
      keptNamesFrom({ rows: "Anna", each: 900.4, out: [1, "Anna"] }),
      {
        rows: "Anna",
        each: 500,
        out: ["Anna"],
      },
    );
    assert.deepEqual(keptNamesFrom({ each: Number.NaN, out: "Anna" }), {
      rows: "",
      each: 1,
      out: [],
    });
  });
});

describe("a series with the drawn names", () => {
  const document = signDocument();
  const sign = letteredPath(document, "sign") as LetteredPath;

  it("has the outlines of the names that are drawn", () => {
    const all = drawnNames(withAnna(), sign);
    assert.deepEqual(all.outlines, [
      { text: "Muster", d: SIGN },
      { text: "Anna", d: ANNA },
    ]);
    const some = drawnNames(withAnna(), sign, ["Anna", "Ben"]);
    assert.deepEqual(some.outlines, [{ text: "Anna", d: ANNA }]);
    assert.deepEqual(
      namesMissing(some, [
        { Name: "Anna" },
        { Name: "Ben" },
        { Name: " Ben" },
        { Datum: "24.12." },
      ]),
      ["Ben"],
    );
  });

  it("lays the outline of a name over the design as large as it is now", () => {
    const wide: Document = applyAll(document, [
      {
        type: "update-object",
        id: "sign",
        patch: { d: larger(SIGN) },
      },
    ]).document;
    const drawn = drawnNames(withAnna(), sign);
    const patch = drawnPatch(wide, drawn, { Name: "Anna" }) as {
      d: string;
      name: string;
      lettering: { text: string };
    };
    assert.equal(sameOutline(patch.d, ANNA), true);
    assert.match(patch.d, /^M 40 7 L 240 7 /);
    assert.equal(patch.name, "Schild Anna");
    assert.equal(patch.lettering.text, "Anna");
    assert.throws(
      () => drawnPatch(document, drawn, { Name: "Ben" }),
      /“Ben” isn't drawn into the design yet/,
    );
    // A design whose outline is none any more takes no name.
    assert.equal(
      letteringPatch(
        { d: "no path", name: "", lettering: MARKED },
        { text: "Anna", area: drawn.room },
        ANNA,
      ),
      null,
    );
    assert.throws(
      () => drawnPatch(document, { ...drawn, id: "gone" }, { Name: "Anna" }),
      /isn't drawn/,
    );
  });

  it("changes the outline alone, and names each piece after its name", () => {
    const fill = drawnFill(document, drawnNames(withAnna(), sign));
    assert.equal(
      (fill.change(sign, { Name: "Anna" }) as { d: string }).d,
      ANNA,
    );
    assert.equal(fill.change(sign, { Datum: "24.12." }), null);
    assert.equal(fill.change({ ...sign, id: "other" }, { Name: "Anna" }), null);
    assert.equal(fill.name({ Name: " Anna " }, 0), "Anna");
    assert.equal(fill.name({ Datum: "24.12." }, 1), "24.12.");
  });
});
