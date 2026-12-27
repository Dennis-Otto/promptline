/**
 * The sheet of the user's blanks: the tiles with their pictures, the fields of the form by
 * the kind of a blank, and what the form reads back or refuses in the words of the window.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blankPicture } from "../src/renderer/blank-picture.ts";
import {
  type BlankDraft,
  type BlankFields,
  type BlankFormOffer,
  blankDraftOf,
  blankFields,
  blankFormHtml,
  blankKindHtml,
  blankListHtml,
  blankPreview,
  blankTilesHtml,
  readBlankForm,
  SEARCH_FROM,
} from "../src/renderer/blank-sheet.ts";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const TRIANGLE = [
  [
    [10, 10],
    [90, 10],
    [50, 50],
  ],
];

const record = (more: object = {}): BlankRecord =>
  blankFrom({
    id: "slate",
    name: "Schiefer Probe",
    kind: "flat",
    width: 100,
    height: 60,
    ...more,
  }) as BlankRecord;

const glass = (more: object = {}) =>
  record({
    id: "glass",
    name: 'Glas "350"',
    kind: "cup",
    height: 95,
    cup: { top: 64, bottom: 80 },
    ...more,
  });

const crystal = (more: object = {}) =>
  record({
    id: "crystal",
    name: "Kristall Probe",
    kind: "crystal",
    width: 50,
    height: 80,
    crystal: { depth: 50, ...more },
  });

const offer: BlankFormOffer = {
  library: MATERIALS,
  machines: [],
  currency: "€",
  selected: true,
};

describe("the picture of a blank", () => {
  it("is its photo where it has one", () => {
    assert.equal(
      blankPicture(record({ photo: PNG })),
      `<img class="blank-picture" src="${PNG}" alt="">`,
    );
  });

  it("shows a cup with its handle and between which heights it takes print", () => {
    const plain = blankPicture(glass());
    assert.match(plain, /class="blank-body" d="M-32 0L32 0L40 95L-40 95Z"/);
    assert.doesNotMatch(plain, /blank-area|blank-edge/);
    const mug = blankPicture(
      glass({
        cup: { top: 80, bottom: 80, handle: 60 },
        margins: { top: 10, bottom: 20 },
      }),
    );
    assert.match(mug, /class="blank-area" d="M-40 10L40 10L40 75L-40 75Z"/);
    assert.match(mug, /class="blank-edge"/);
  });

  it("shows a block with its depth, and a heart as one", () => {
    assert.match(blankPicture(crystal()), /class="blank-edge"/);
    const heart = blankPicture(crystal({ shape: "heart" }));
    assert.match(heart, /class="blank-body" d="M25 80C/);
    assert.doesNotMatch(heart, /blank-edge/);
  });

  it("shows what lies flat by its outline, and a light in its base", () => {
    assert.match(
      blankPicture(record()),
      /class="blank-body" d="M0 0L100 0L100 60L0 60Z"/,
    );
    const shaped = blankPicture(record({ outline: TRIANGLE, area: TRIANGLE }));
    assert.match(shaped, /class="blank-body" d="M10 10L90 10L50 50Z"/);
    assert.match(shaped, /class="blank-area" d="M10 10L90 10L50 50Z"/);
    assert.doesNotMatch(shaped, /blank-base/);
    assert.match(blankPicture(record({ kind: "light" })), /blank-base/);
  });
});

describe("the tiles of the blanks", () => {
  it("take one with a click and say its size, that of the drawing marked", () => {
    const html = blankTilesHtml([record(), glass()], "", "de", "glass");
    assert.ok(html.indexOf("Glas") < html.indexOf("Schiefer"));
    assert.match(
      html,
      /data-blank="glass"[^>]*aria-label="[^"]*Glas &quot;350&quot;[^"]*Ø 64\/80 × 95 mm[^"]*" aria-current="true"/,
    );
    assert.equal(html.match(/blank-tile chosen/g)?.length, 1);
    for (const act of ["edit", "copy", "delete"]) {
      assert.ok(html.includes(`data-blank-${act}="slate"`), act);
    }
  });

  it("say when there are none, or none of the words typed", () => {
    assert.match(blankTilesHtml([], "", "de", null), /fertig zum Veredeln/);
    assert.match(
      blankTilesHtml([record()], "becher", "en", null),
      /^<p class="blank-note">/,
    );
  });

  it("offer the search once there are many", () => {
    assert.match(blankListHtml(SEARCH_FROM - 1, "de"), /Rohling[^>]*" hidden>/);
    assert.doesNotMatch(
      blankListHtml(SEARCH_FROM, "en"),
      /aria-label="[^"]*" hidden/,
    );
  });
});

describe("the form of a blank", () => {
  it("asks for the measures of its kind", () => {
    const names = (html: string) =>
      [...html.matchAll(/ name="([^"]+)"/g)].map(([, name]) => name);
    const kind = (draft: BlankDraft, more: Partial<BlankFormOffer> = {}) =>
      blankKindHtml(draft, "de", { ...offer, ...more });
    assert.deepEqual(names(kind({ kind: "cup" })), [
      "cup-top",
      "cup-bottom",
      "height",
      "cup-handle",
      "margin-top",
      "margin-bottom",
      "machine",
      "machine",
    ]);
    const block = kind({ kind: "crystal" });
    assert.deepEqual(names(block), [
      "width",
      "height",
      "depth",
      "crystal-shape",
    ]);
    assert.match(block, /data-blank-usual/);
    assert.match(block, / · Herz</);
    assert.match(kind(crystal({ shape: "heart" })), /value="heart" selected/);
    const flat = kind(record({ width: 100.5, corner: 4 }));
    assert.ok(names(flat).includes("thickness"));
    assert.match(flat, /name="width" value="100,5"/);
    assert.match(flat, /name="corner" value="4"/);
    assert.match(
      kind(record({ margins: { top: 7 } })),
      /name="margin-top" value="7"/,
    );
    assert.match(
      blankKindHtml(record({ width: 100.5 }), "en", offer),
      /name="width" value="100.5"/,
    );
  });

  it("takes the outline and the area of what is selected", () => {
    const html = blankKindHtml(
      record({ outline: TRIANGLE, area: TRIANGLE }),
      "de",
      offer,
    );
    assert.match(html, /data-blank-act="drop-outline"/);
    assert.match(html, /data-blank-act="drop-area"/);
    assert.doesNotMatch(html, /name="corner"|name="margin-top"/);
    assert.doesNotMatch(html, / disabled/);
    const without = blankKindHtml(record(), "de", {
      ...offer,
      selected: false,
    });
    assert.equal(without.match(/ disabled>/g)?.length, 2);
    assert.doesNotMatch(without, /drop-/);
  });

  it("offers the machines of its kind, the user's own for what lies flat", () => {
    const own = {
      ...offer,
      machines: [
        {
          id: "own-press",
          name: "Eigene Presse",
          kind: "laser",
          width: 300,
          height: 200,
          processes: [],
        },
      ] as unknown as BlankFormOffer["machines"],
    };
    assert.match(
      blankKindHtml({ kind: "flat" }, "de", own),
      /value="own-press"> Eigene Presse/,
    );
    assert.doesNotMatch(blankKindHtml(glass(), "de", own), /own-press/);
    assert.match(
      blankKindHtml(record({ machines: ["x1"] }), "de", own),
      /value="x1" checked/,
    );
    assert.doesNotMatch(
      blankKindHtml(record({ machines: ["x1"] }), "de", own),
      /value="o1" checked/,
    );
  });

  it("folds where to buy it away until something is known of it", () => {
    const bare = blankFormHtml({ kind: "flat" }, "de", offer);
    assert.match(bare, /<details class="blank-more">/);
    assert.match(bare, /data-blank-act="photo-away" hidden/);
    const known = blankFormHtml(
      record({
        supplier: "Muster",
        photo: PNG,
        price: 1.5,
        material: { id: "gone", name: "Schiefer" },
      }),
      "de",
      offer,
    );
    assert.match(known, /<details class="blank-more" open>/);
    assert.match(known, /name="price" value="1,5"/);
    assert.match(known, /Schiefer/);
    assert.doesNotMatch(known, /data-blank-act="photo-away" hidden/);
    assert.match(known, /<option value="flat" selected>/);
  });
});

describe("what the form of a blank says", () => {
  const fields = (
    values: Record<string, string>,
    machines: readonly string[] = ["x1"],
  ): BlankFields =>
    blankFields([
      ...Object.entries({ kind: "flat", name: "Probe", ...values }),
      ...machines.map((id): [string, string] => ["machine", id]),
    ]);
  const read = (
    values: Record<string, string>,
    more: {
      machines?: readonly string[];
      before?: BlankDraft;
      others?: readonly BlankRecord[];
    } = {},
  ) =>
    readBlankForm(
      fields(values, more.machines),
      more.before ?? { kind: (values.kind ?? "flat") as BlankRecord["kind"] },
      more.others ?? [],
      MATERIALS,
      "de",
    );

  it("is a blank with its material named by the library", () => {
    const [birch] = MATERIALS;
    assert.ok(birch);
    assert.deepEqual(
      read({
        width: "100",
        height: " 60,5 ",
        thickness: "5",
        corner: "3",
        "margin-top": "4",
        material: birch.id,
        price: "1,50",
        supplier: "Muster",
        article: "S-1",
        link: "https://shop.example/s-1",
        note: "Zwei Zeilen",
      }),
      {
        id: "new",
        name: "Probe",
        kind: "flat",
        width: 100,
        height: 60.5,
        thickness: 5,
        corner: 3,
        margins: { top: 4, right: 0, bottom: 0, left: 0 },
        machines: ["x1"],
        material: { id: birch.id, name: birch.name.de },
        price: 1.5,
        supplier: "Muster",
        article: "S-1",
        link: "https://shop.example/s-1",
        note: "Zwei Zeilen",
      },
    );
  });

  it("keeps the material of a blank that the library lacks", () => {
    const before = record({ material: { id: "gone", name: "Schiefer" } });
    const again = read(
      { width: "100", height: "60", material: "gone" },
      { before },
    ) as BlankRecord;
    assert.equal(again.id, "slate");
    assert.deepEqual(again.material, { id: "gone", name: "Schiefer" });
    // One that is not even known keeps its id for a name.
    assert.deepEqual(
      (read({ width: "9", height: "9", material: "new-one" }) as BlankRecord)
        .material,
      { id: "new-one", name: "new-one" },
    );
  });

  it("is refused in plain words", () => {
    const size = { width: "100", height: "60" };
    assert.match(read({ ...size, name: " " }) as string, /einen Namen/);
    assert.match(
      read(
        { ...size, name: "schiefer probe" },
        { others: [record()] },
      ) as string,
      /heißt schon Schiefer Probe/,
    );
    assert.ok(
      typeof read(
        { ...size, name: "schiefer probe" },
        { others: [record()], before: record() },
      ) === "object",
    );
    assert.match(read({ width: "100" }) as string, /Breite und Höhe/);
    assert.match(
      read({ kind: "cup", height: "90" }) as string,
      /beide Durchmesser/,
    );
    assert.match(
      read({
        kind: "crystal",
        width: "50",
        height: "5000",
        depth: "50",
      }) as string,
      /Breite, Höhe und Tiefe/,
    );
    assert.match(
      read({ ...size, "margin-top": "30", "margin-bottom": "30" }) as string,
      /Ränder/,
    );
    assert.match(read(size, { machines: [] }) as string, /Maschine/);
    assert.match(read({ ...size, price: "-3" }) as string, /Preis/);
    assert.match(
      read({ ...size, link: "http://shop.example" }) as string,
      /https:/,
    );
  });

  it("takes one diameter for both, and keeps how a cup is held", () => {
    const cup = (values: Record<string, string>, before?: BlankDraft) =>
      (
        read(
          { kind: "cup", height: "90", ...values },
          { machines: ["o1-rotary"], ...(before ? { before } : {}) },
        ) as BlankRecord
      ).cup;
    assert.deepEqual(cup({ "cup-top": "80" }), {
      top: 80,
      bottom: 80,
      handle: 0,
    });
    assert.equal(cup({ "cup-bottom": "70", "cup-handle": "60" })?.top, 70);
    const held = glass({ cup: { top: 80, bottom: 80, grip: "outside" } });
    assert.equal(
      cup({ "cup-top": "80", "cup-bottom": "80" }, held)?.grip,
      held.cup?.grip,
    );
  });

  it("goes on with what a change of its kind leaves", () => {
    const before = record({
      outline: TRIANGLE,
      area: TRIANGLE,
      machines: ["x1", "o1"],
      photo: PNG,
    });
    // As a light, it lies flat all the same.
    const light = blankDraftOf(
      fields({ kind: "light", width: "100", height: "60" }),
      before,
    );
    assert.deepEqual(light.area, before.area);
    assert.deepEqual(light.outline, before.outline);
    assert.equal(light.machines, undefined);
    const cup = blankDraftOf(fields({ kind: "cup" }), before);
    assert.deepEqual(
      blankDraftOf(fields({}, ["o1"]), { kind: "flat" }).machines,
      ["o1"],
    );
    assert.equal(cup.area, undefined);
    assert.equal(cup.outline, undefined);
    assert.equal(cup.cup, undefined);
    assert.equal(cup.photo, PNG);
    // The machine it is usually made on stays the first.
    assert.deepEqual(
      blankDraftOf(fields({}, ["o1", "x1", "c1"]), before).machines,
      ["x1", "o1", "c1"],
    );
    const block = blankDraftOf(
      fields({ kind: "crystal", depth: "50", "crystal-shape": "heart" }, []),
      crystal(),
    );
    assert.equal(block.crystal?.shape, "heart");
    assert.equal(block.machines, undefined);
    // Without a name yet, its small drawing shows all the same.
    assert.equal(
      blankPreview({ kind: "flat", width: 9, height: 9 })?.name,
      "-",
    );
    assert.equal(blankPreview({ ...record() })?.name, "Schiefer Probe");
    assert.equal(blankPreview({ kind: "flat" }), null);
    assert.equal(
      blankDraftOf({ values: { kind: "flat" }, machines: [] }, { kind: "flat" })
        .name,
      "",
    );
  });
});
