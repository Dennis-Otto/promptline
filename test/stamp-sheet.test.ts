import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readStampSheet,
  stampMaterial,
  stampRubber,
  stampSheetHtml,
} from "../src/renderer/stamp-sheet.ts";
import { MATERIALS, type Material } from "../src/shared/document/materials.ts";
import { STAMP_RUBBER } from "../src/shared/document/stamp.ts";

/** A rubber of the user's own, which the library has. */
const RED: Material = {
  ...STAMP_RUBBER,
  id: "own-red",
  name: { en: "Red rubber", de: "Roter Gummi" },
};

describe("the sheet of a stamp", () => {
  it("asks for the material, the margin and the notch, in the language", () => {
    const html = stampSheetHtml(MATERIALS, "de");
    assert.match(
      html,
      /<span>Rand<\/span><span class="with-unit"><input name="margin" value="3"/,
    );
    assert.match(
      html,
      /<span>Kerbe für oben<\/span><input type="checkbox" role="switch" name="handle" checked>/,
    );
    // The rubber that the stamp adds to the library is chosen, in the same picker as
    // everywhere, which offers every other material too.
    assert.match(
      html,
      /<span>Material<\/span><select name="material" data-picker data-chosen="own-stamp-rubber" data-extra="own-stamp-rubber"><optgroup label="Eigene Materialien"><option value="own-stamp-rubber" selected>Stempelgummi · 2,3 mm<\/option>/,
    );
    assert.match(html, /<option value="slate">Schiefer · 5 mm<\/option>/);
    assert.match(html, /Materialien bearbeiten …/);
    assert.match(
      html,
      /<button type="submit" class="default">Stempel erstellen<\/button>/,
    );
    assert.match(stampSheetHtml(MATERIALS), /takes the material chosen/);
    // A library with a rubber of its own chooses that one, and adds none.
    const own = stampSheetHtml([...MATERIALS, RED]);
    assert.match(own, /<option value="own-red" selected>Red rubber · 2.3 mm/);
    assert.doesNotMatch(own, /own-stamp-rubber/);
  });

  it("takes the material chosen, else the rubber", () => {
    assert.equal(stampRubber(MATERIALS), STAMP_RUBBER);
    assert.equal(stampRubber([RED]), RED);
    assert.equal(stampMaterial("slate", MATERIALS)?.id, "slate");
    assert.equal(stampMaterial(STAMP_RUBBER.id, MATERIALS), STAMP_RUBBER);
    assert.equal(stampMaterial(undefined, [RED]), RED);
  });

  it("starts from the values of the last stamp", () => {
    const html = stampSheetHtml(
      MATERIALS,
      "de",
      {
        margin: 2.5,
        handle: false,
      },
      "plywood-3",
    );
    assert.match(html, /name="margin" value="2,5"/);
    assert.match(html, /name="handle">/);
    assert.match(html, /<option value="plywood-3" selected>/);
  });

  it("reads them, or says what is wrong", () => {
    assert.deepEqual(readStampSheet({ margin: "2,5", handle: "on" }, "de"), {
      margin: 2.5,
      handle: true,
    });
    assert.deepEqual(readStampSheet({ margin: "4", handle: "" }), {
      margin: 4,
      handle: false,
    });
    assert.equal(
      readStampSheet({ margin: "0" }, "de"),
      "Der Rand ist über 0 und höchstens 50 mm.",
    );
    assert.equal(
      readStampSheet({}),
      "The margin is above 0 and at most 50 mm.",
    );
    assert.equal(
      readStampSheet({ margin: "51" }),
      "The margin is above 0 and at most 50 mm.",
    );
  });
});
