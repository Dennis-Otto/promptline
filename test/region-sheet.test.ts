import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Brush, Lasso, Trash, Undo2 } from "lucide";
import {
  REGION_TOOLS,
  REGION_WIDTHS,
  regionSheetHtml,
} from "../src/renderer/region-sheet.ts";
import { sketchIcon } from "../src/renderer/sketch-sheet.ts";
import { textOf } from "../src/shared/i18n.ts";

const en = textOf("en");
const de = textOf("de");

describe("the sheet that changes only one spot of a picture", () => {
  it("offers the brush, the lasso and the eraser, the brush pressed", () => {
    assert.deepEqual(REGION_TOOLS, ["brush", "lasso", "eraser"]);
    const html = regionSheetHtml(de);
    assert.match(
      html,
      /^<div class="sketch-bar" role="toolbar" aria-label="Werkzeuge zum Markieren">/,
    );
    assert.ok(
      html.includes(
        `<button type="button" class="sketch-button" data-region-tool="brush" title="Pinsel" aria-label="Pinsel" aria-pressed="true">${sketchIcon(Brush)}</button>`,
      ),
    );
    assert.ok(
      html.includes(
        `data-region-tool="lasso" title="Lasso" aria-label="Lasso" aria-pressed="false">${sketchIcon(Lasso)}</button>`,
      ),
    );
    assert.match(
      html,
      /data-region-tool="eraser" title="Radierer" aria-label="Radierer" aria-pressed="false">/,
    );
  });

  it("offers three widths, thin to thick, the middle one pressed", () => {
    assert.deepEqual(REGION_WIDTHS, [0.025, 0.06, 0.12]);
    const html = regionSheetHtml(en);
    assert.ok(
      html.includes(
        '<button type="button" class="sketch-button" data-region-width="0.025" title="Thin" aria-label="Thin" aria-pressed="false"><span class="sketch-dot sketch-dot-1"></span></button>' +
          '<button type="button" class="sketch-button" data-region-width="0.06" title="Medium" aria-label="Medium" aria-pressed="true"><span class="sketch-dot sketch-dot-2"></span></button>' +
          '<button type="button" class="sketch-button" data-region-width="0.12" title="Thick" aria-label="Thick" aria-pressed="false"><span class="sketch-dot sketch-dot-3"></span></button>',
      ),
    );
  });

  it("undoes and clears the marks with buttons that are never pressed", () => {
    const html = regionSheetHtml(en);
    assert.ok(
      html.includes(
        `<button type="button" class="sketch-button" data-region="undo" title="Undo" aria-label="Undo">${sketchIcon(Undo2)}</button>` +
          `<button type="button" class="sketch-button" data-region="clear" title="Clear" aria-label="Clear">${sketchIcon(Trash)}</button>`,
      ),
    );
  });

  it("shows the picture under the marks, asks what changes and waits with Change until then", () => {
    const html = regionSheetHtml(de);
    assert.match(
      html,
      /<p class="region-hint">Markiere die Stelle mit dem Pinsel oder dem Lasso\. Alles außerhalb bleibt genau so\.<\/p>/,
    );
    assert.match(
      html,
      /<canvas class="sketch-back region-back"><\/canvas><canvas class="sketch-ink region-ink" aria-label="Das Bild: markiere, was sich ändert"><\/canvas>/,
    );
    assert.match(
      html,
      /<textarea class="region-prompt" rows="2" maxlength="2000" aria-label="Was soll sich dort ändern\?" placeholder="Was soll sich dort ändern\?"><\/textarea>/,
    );
    assert.match(html, /<p class="region-problem" role="alert" hidden><\/p>/);
    assert.match(
      html,
      /<button type="button" class="sketch-action" data-region="cancel">Abbrechen<\/button><button type="submit" class="sketch-action default" data-region="send" disabled>Ändern<\/button><\/div><\/div>$/,
    );
  });
});
