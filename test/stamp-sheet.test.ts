import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readStampSheet, stampSheetHtml } from "../src/renderer/stamp-sheet.ts";

describe("the sheet of a stamp", () => {
  it("asks for the margin and the notch, and names the rubber, in the language", () => {
    const html = stampSheetHtml("Stempelgummi", "de");
    assert.match(
      html,
      /<span>Rand<\/span><span class="with-unit"><input name="margin" value="3"/,
    );
    assert.match(
      html,
      /<span>Kerbe für oben<\/span><input type="checkbox" role="switch" name="handle" checked>/,
    );
    assert.match(html, /Stempelgummi/);
    assert.match(
      html,
      /<button type="submit" class="default">Stempel erstellen<\/button>/,
    );
    assert.match(
      stampSheetHtml("Stamp rubber"),
      /takes the material Stamp rubber/,
    );
  });

  it("starts from the values of the last stamp", () => {
    const html = stampSheetHtml("Stempelgummi", "de", {
      margin: 2.5,
      handle: false,
    });
    assert.match(html, /name="margin" value="2,5"/);
    assert.match(html, /name="handle">/);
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
