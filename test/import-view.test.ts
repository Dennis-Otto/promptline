import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  importedLayers,
  importHtml,
  importSaid,
} from "../src/renderer/import-view.ts";
import { importEdit } from "../src/shared/document/import-plan.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { importSvg } from "../src/shared/document/svg-import.ts";

const LID =
  '<svg width="50mm" height="50mm" viewBox="0 0 50 50"><rect width="40" height="40" fill="none" stroke="#f00"/><rect x="5" y="5" width="9" height="9"/><rect x="5" y="5" width="9" height="9" fill="none"/></svg>';

/** A drawing for a machine with a file in it, and the file as the window hears of it. */
function withFile(name: string, machine = "x1", before?: Document) {
  const document =
    before ??
    startDocument(
      "en",
      MACHINES.find(({ id }) => id === machine),
    );
  const made = importEdit(document, importSvg(LID), name);
  return {
    document: applyAll(document, [...made.operations]).document,
    file: { file: name, layers: made.layers.map(({ id }) => id) },
  };
}

describe("the card of the files that came in", () => {
  it("lists the layers from the top with what is done there, and offers the materials", () => {
    const { document, file } = withFile("Lid & Co.svg");
    const html = importHtml(document, [file], "en");
    assert.match(html, /<h2 id="import-card-title">Lid &amp; Co\.svg is in/);
    assert.deepEqual(
      [...html.matchAll(/class="import-words">([^<]*)</g)].map(
        (each) => each[1],
      ),
      ["Red lines", "Filled areas", "Without a colour"],
    );
    assert.deepEqual(
      [...html.matchAll(/value="([\w-]+)" selected/g)].map((each) => each[1]),
      ["cut", "engrave-vector", "none"],
    );
    assert.match(html, /fill="#ff0000"/);
    assert.match(html, /fill="#000000"/);
    assert.match(html, /<svg class="import-swatch"[^>]*><\/svg>/);
    assert.match(html, /class="import-material">Choose a material</);
    assert.equal(
      importSaid(document, file, "de"),
      "„Lid & Co.svg“ ist in der Zeichnung Red lines (Lid & Co): Schneiden, 1 Objekt. Filled areas (Lid & Co): Gravieren, 1 Objekt. Without a colour (Lid & Co): Nichts, 1 Objekt. F6 führt zu der Liste, um das zu ändern.",
    );
  });

  it("says no word of a material where one is chosen, or where no laser works", () => {
    for (const machine of ["o1", "c1"]) {
      const { document, file } = withFile("Lid.svg", machine);
      assert.doesNotMatch(
        importHtml(document, [file], "en"),
        /import-material/,
      );
    }
    const { document, file } = withFile("Lid.svg");
    const chosen = applyAll(document, [
      { type: "set-material", material: { id: "birch-3", name: "Birch" } },
    ]).document;
    assert.doesNotMatch(importHtml(chosen, [file], "en"), /import-material/);
  });

  it("holds several files, keeps a name that the user gave, and is gone with its layers", () => {
    const one = withFile("One.svg");
    const two = withFile("Two.svg", "x1", one.document);
    const files = [one.file, two.file];
    const html = importHtml(two.document, files, "en");
    assert.match(html, />2 files are in the drawing</);
    assert.match(html, />Red lines \(Two\)</);
    const [cut] = importedLayers(one.document, [one.file]);
    const renamed = applyAll(one.document, [
      { type: "update-layer", id: cut?.id as string, patch: { name: "Rim" } },
    ]).document;
    assert.match(importHtml(renamed, [one.file], "en"), />Rim</);
    assert.equal(importHtml(startDocument(), files, "en"), "");
    // A layer whose shapes all went has no colour to show.
    const emptied = applyAll(one.document, [
      { type: "remove-object", id: cut?.objects[0] as string },
    ]).document;
    assert.match(
      importHtml(emptied, [one.file], "en"),
      /class="import-swatch"[^>]*><\/svg><button[^>]*><span class="import-words">Red lines<\/span>/,
    );
  });
});
