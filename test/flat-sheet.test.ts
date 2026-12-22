import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FLAT_SHEET_START,
  type FlatMadeShown,
  type FlatSheetState,
  flatMadeLines,
  flatRefusal,
  flatSheetAsk,
  flatSheetHtml,
  flatSheetState,
} from "../src/renderer/flat-sheet.ts";
import { KIT_NAMES } from "../src/shared/flat/edit.ts";
import { note } from "../src/shared/flat/notes.ts";

const WITH_FILE: FlatSheetState = { ...FLAT_SHEET_START, file: "Box.stl" };

/** The names of the fields that the sheet shows. */
const fieldsOf = (state: FlatSheetState) =>
  [...flatSheetHtml(state).matchAll(/ name="(\w+)"/g)].map(([, name]) => name);

describe("the sheet of a model in flat parts", () => {
  it("starts with a file to choose, and takes it apart as it comes", () => {
    const html = flatSheetHtml(FLAT_SHEET_START);
    assert.match(html, /No file chosen/);
    assert.match(html, /data-flat="file"/);
    assert.deepEqual(fieldsOf(FLAT_SHEET_START), [
      "source",
      "up",
      "fit",
      "sheet",
      "adapt",
      "way",
      "fingers",
      "across",
      "pins",
      "letters",
    ]);
    assert.equal(flatSheetAsk(FLAT_SHEET_START), "No file chosen");
    assert.deepEqual(flatSheetAsk(WITH_FILE), {
      source: { kind: "file" },
      way: "auto",
      names: KIT_NAMES,
      fingers: true,
    });
  });

  it("shows the fields of each choice, in the language", () => {
    assert.ok(
      fieldsOf({ ...WITH_FILE, source: "solidcraft" }).includes("body"),
    );
    assert.ok(fieldsOf({ ...WITH_FILE, fit: "size" }).includes("size"));
    const boards = fieldsOf({ ...WITH_FILE, way: "boards" });
    assert.ok(!boards.includes("across") && !boards.includes("pins"));
    const layers = fieldsOf({ ...WITH_FILE, way: "layers" });
    assert.ok(!layers.includes("fingers") && !layers.includes("adapt"));
    // A model as large as its boards need fits the sheet already.
    assert.ok(!fieldsOf({ ...WITH_FILE, fit: "sheet" }).includes("adapt"));
    const german = flatSheetHtml(
      { ...WITH_FILE, material: 3.2, fingers: false, adapt: false },
      "de",
    );
    assert.match(german, /Dicke des Materials/);
    assert.match(german, /Verbindungen ans Material anpassen/);
    assert.match(german, /placeholder="3,2"/);
    assert.match(german, /Box\.stl/);
    assert.doesNotMatch(german, / checked/);
  });

  it("follows the fields as typed", () => {
    assert.deepEqual(flatSheetState(WITH_FILE, {}), WITH_FILE);
    const next = flatSheetState(WITH_FILE, {
      source: "solidcraft",
      body: "Lid",
      fit: "size",
      size: "200",
      sheet: "4",
      way: "layers",
      across: "x",
      up: "y",
      fingers: "false",
      adapt: "false",
      pins: "3",
      letters: "none",
    });
    assert.deepEqual(next, {
      source: "solidcraft",
      file: "Box.stl",
      body: "Lid",
      fit: "size",
      size: "200",
      sheet: "4",
      material: null,
      way: "layers",
      across: "x",
      up: "y",
      fingers: false,
      adapt: false,
      pins: "3",
      letters: "none",
    });
    assert.equal(flatSheetState(next, { way: "other" }).way, "layers");
  });

  it("asks the main process for what is chosen, or says what is wrong", () => {
    const names = KIT_NAMES;
    assert.deepEqual(
      flatSheetAsk({
        ...WITH_FILE,
        fit: "sheet",
        sheet: "4",
        up: "y",
        across: "z",
        pins: "2.5",
        letters: "all",
        fingers: false,
      }),
      {
        source: { kind: "file" },
        way: "auto",
        names,
        up: "y",
        scale: true,
        fingers: false,
        across: "z",
        letters: true,
        sheet: 4,
        pins: 2.5,
      },
    );
    assert.deepEqual(
      flatSheetAsk({
        ...WITH_FILE,
        source: "solidcraft",
        body: " Lid ",
        way: "layers",
        fit: "size",
        size: "120",
        letters: "none",
      }),
      {
        source: { kind: "solidcraft", body: "Lid" },
        way: "layers",
        names,
        letters: false,
        size: 120,
      },
    );
    assert.deepEqual(
      flatSheetAsk({
        ...WITH_FILE,
        source: "solidcraft",
        way: "boards",
        across: "x",
        pins: "3",
      }),
      { source: { kind: "solidcraft" }, way: "boards", names, fingers: true },
    );
    assert.deepEqual(flatSheetAsk({ ...WITH_FILE, sheet: "4", adapt: false }), {
      source: { kind: "file" },
      way: "auto",
      names,
      keep: true,
      fingers: true,
      sheet: 4,
    });
    assert.equal(
      flatSheetAsk({ ...WITH_FILE, fit: "size" }),
      "Longest side is a number from 5 to 5000.",
    );
    assert.equal(
      flatSheetAsk({ ...WITH_FILE, sheet: "0,05" }, "de"),
      "Dicke des Materials ist eine Zahl von 0,1 bis 50.",
    );
    assert.equal(
      flatSheetAsk({ ...WITH_FILE, pins: "90" }),
      "Holes for pins is a number from 0.5 to 20.",
    );
  });

  it("says what it made, what to buy and what the user should know", () => {
    const made: FlatMadeShown = {
      name: "Shelf",
      parts: [{ id: "path-1" }, { id: "path-2" }],
      bodies: [
        { name: "Side", kind: "board", thickness: 3, size: [3, 60, 40] },
        { name: "Axle", kind: "rod", thickness: 6.1, size: [6.1, 6.1, 100] },
        { name: "Knob", kind: "left", thickness: 0, size: [9, 9, 9] },
      ],
      sheet: 3,
      plates: [
        { at: 0, sheet: 3 },
        { at: 1, sheet: 5 },
      ],
      placed: 1,
      notes: [note("flat.note.corners", { count: 1 })],
    };
    assert.deepEqual(flatMadeLines(made), [
      "Shelf: 2 parts on 2 plates, from a sheet of 3 mm.",
      "Axle is a rod, 6.1 mm across and 100 mm long: buy it, the laser doesn't cut it.",
      "Knob is no board and stays out.",
      "Plate 2 takes a sheet of 5 mm; its parts stay out of the 3D view.",
      "1 edge where two boards take the same place got fingers.",
    ]);
    assert.deepEqual(
      flatMadeLines(
        {
          ...made,
          parts: [{ id: "path-1" }],
          bodies: [],
          plates: [],
          notes: [],
        },
        "de",
      ),
      ["Shelf: 1 Teil auf 1 Platte, aus 3 mm dickem Material."],
    );
  });

  it("says why it made nothing, in the language where it knows the reason", () => {
    const answer = {
      refused: "In English",
      why: note("flat.why.cloud"),
    };
    assert.equal(
      flatRefusal(answer, "de"),
      "Das Modell bleibt ganz: Es ist eine Punktwolke ohne Flächen.",
    );
    assert.equal(
      flatRefusal({ refused: "The file is empty." }),
      "The model stays in one piece: The file is empty.",
    );
  });
});
