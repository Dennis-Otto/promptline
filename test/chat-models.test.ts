import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pictureStyleOptions,
  styleMenuHtml,
} from "../src/renderer/chat-models.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const PICTURE = "data:image/png;base64,iVBORw0KGgo=";

describe("the style of new pictures under the chat", () => {
  it("lists any style first and each style of the laser, the chosen one selected", () => {
    assert.equal(
      pictureStyleOptions(DEFAULT_SETTINGS, "de"),
      '<option value="" selected>Freier Stil</option>' +
        '<option value="line">Strichzeichnung</option>' +
        '<option value="woodcut">Holzschnitt</option>' +
        '<option value="stipple">Punktiert</option>' +
        '<option value="grey">Graustufen, kontrastreich</option>' +
        '<option value="relief">Relief</option>' +
        '<option value="photo">Foto zum Gravieren</option>',
    );
    const english = pictureStyleOptions({ pictureStyle: "woodcut" });
    assert.match(english, /^<option value="">Any style<\/option>/);
    assert.match(english, /<option value="woodcut" selected>Woodcut<\/option>/);
    assert.equal(english.match(/ selected/g)?.length, 1);
  });

  it("tells how the style of the project comes where the project has none", () => {
    assert.equal(
      styleMenuHtml(undefined),
      '<p class="style-menu-title">Style of the project</p>' +
        '<p class="style-menu-hint">No style yet: the first picture you choose becomes it.</p>',
    );
    assert.match(
      styleMenuHtml(undefined, "de"),
      /<p class="style-menu-hint">Noch kein Stil: Das erste Bild, das du wählst, wird es\.<\/p>$/,
    );
  });

  it("shows the picture of the style with its switch on and the button that removes it", () => {
    assert.equal(
      styleMenuHtml({ src: PICTURE, prompt: "a fox" }, "de"),
      '<p class="style-menu-title">Stil des Projekts</p>' +
        `<img class="style-menu-picture" src="${PICTURE}" alt="">` +
        '<p class="style-menu-hint">Neue Bilder übernehmen den Stil dieses Bildes, damit alle Seiten gleich aussehen</p>' +
        '<label class="style-menu-use"><input type="checkbox" data-style-use checked> Für neue Bilder nutzen</label>' +
        '<button type="button" class="style-menu-remove" data-style-remove>Entfernen</button>',
    );
  });

  it("shows the switch off where new pictures leave the style out", () => {
    const html = styleMenuHtml({ src: PICTURE, off: true });
    assert.match(
      html,
      /<input type="checkbox" data-style-use> Use for new pictures<\/label>/,
    );
    assert.doesNotMatch(html, /checked/);
    assert.match(html, />Remove<\/button>$/);
  });
});
