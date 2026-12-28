import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  controlValue,
  SETTINGS_GROUPS,
  settingsHtml,
} from "../src/renderer/settings-form.ts";
import {
  CHAT_SETTINGS,
  DEFAULT_SETTINGS,
  INSPECTOR_SETTINGS,
  KEY_SETTINGS,
  SETUP_SETTINGS,
  type Settings,
} from "../src/shared/settings.ts";

describe("the sheet of the settings", () => {
  it("has a control for every setting, in its group", () => {
    const keys = SETTINGS_GROUPS.flatMap((group) =>
      group.rows.map((row) => row.key),
    );
    // All but those that the chat chooses under its field, the inspector, the section of
    // the keys and the setup keep.
    assert.deepEqual(
      [...keys].sort(),
      Object.keys(DEFAULT_SETTINGS)
        .filter(
          (key) =>
            !CHAT_SETTINGS.includes(key as keyof Settings) &&
            !INSPECTOR_SETTINGS.includes(key as keyof Settings) &&
            !KEY_SETTINGS.includes(key as keyof Settings) &&
            !SETUP_SETTINGS.includes(key as keyof Settings),
        )
        .sort(),
    );
    assert.deepEqual(
      SETTINGS_GROUPS.map((group) => group.title),
      [
        "settings.general",
        "settings.canvas",
        "settings.tools",
        "settings.chat",
        "settings.laser",
        "settings.pricing",
        "settings.quote",
        "settings.workshop",
        "settings.other",
      ],
    );
  });

  it("shows each value of the settings in its control", () => {
    const html = settingsHtml({
      ...DEFAULT_SETTINGS,
      theme: "dark",
      gridShown: false,
      bedFoundShown: false,
      nudge: 0.5,
      claudeCommand: "C:\\Tools\\<claude>.cmd",
    });
    assert.match(html, /<option value="dark" selected>Dark<\/option>/);
    assert.match(html, /<option value="auto" selected>By the zoom<\/option>/);
    assert.match(
      html,
      /<input type="checkbox" role="switch" name="gridShown" id="setting-gridShown" aria-describedby="setting-gridShown-refusal">/,
    );
    assert.match(
      html,
      /<input type="checkbox" role="switch" name="snapping" id="setting-snapping" aria-describedby="setting-snapping-refusal" checked>/,
    );
    // The toggles of the photo of the bed and of what was found on it, as the status bar left them.
    assert.match(
      html,
      /<label for="setting-bedPhotoShown">Show the photo or scan<\/label>.*<input type="checkbox" role="switch" name="bedPhotoShown" id="setting-bedPhotoShown" aria-describedby="setting-bedPhotoShown-refusal" checked>/s,
    );
    assert.match(
      html,
      /<input type="checkbox" role="switch" name="bedFoundShown" id="setting-bedFoundShown" aria-describedby="setting-bedFoundShown-refusal">/,
    );
    assert.match(
      html,
      /name="nudge" id="setting-nudge" aria-describedby="setting-nudge-refusal" inputmode="decimal" value="0.5"><span class="unit">mm<\/span>/,
    );
    assert.match(
      html,
      /name="mcpPort" id="setting-mcpPort" aria-describedby="setting-mcpPort-hint setting-mcpPort-refusal" inputmode="numeric" value="47321"/,
    );
    assert.match(
      html,
      /name="sidebarWidth" id="setting-sidebarWidth" aria-describedby="setting-sidebarWidth-refusal" inputmode="numeric" value="320"><span class="unit">px<\/span>/,
    );
    assert.match(html, /value="C:\\Tools\\&lt;claude&gt;.cmd"/);
    assert.match(html, /<label for="setting-theme">Appearance<\/label>/);
    assert.match(
      html,
      /<p class="hint" id="setting-mcpPort-hint">On this computer only; a restart takes it up.<\/p>/,
    );
    assert.match(html, /<option value="x1" selected>xTool X1<\/option>/);
    assert.equal(
      html.match(
        /class="refusal" id="setting-\w+-refusal" role="alert" hidden/g,
      )?.length,
      40,
    );
  });

  it("shows the logo of the workshop with its buttons, and takes only a file for it", () => {
    const none = settingsHtml(DEFAULT_SETTINGS);
    assert.match(none, /<h3>Workshop<\/h3>/);
    assert.match(none, /name="workshopName"/);
    assert.match(none, /data-picture="choose">Choose a picture…<\/button>/);
    assert.doesNotMatch(none, /data-picture="remove"/);
    const logo = "data:image/png;base64,iVBORw0KGgo=";
    const some = settingsHtml({ ...DEFAULT_SETTINGS, workshopLogo: logo });
    assert.ok(some.includes(`<img src="${logo}"`));
    assert.match(some, /data-picture="remove"/);
    assert.match(some, /<input type="file"[^>]*accept="image\/[^>]*hidden>/);
  });

  it("shows the figures of a quote empty until given, money in the sign of the currency", () => {
    const empty = settingsHtml(DEFAULT_SETTINGS, "de");
    assert.match(empty, /<h3>Angebot<\/h3>/);
    assert.match(
      empty,
      /name="machineRate" id="setting-machineRate" aria-describedby="setting-machineRate-hint setting-machineRate-refusal" inputmode="decimal" placeholder="–" value=""><span class="unit">€\/h<\/span>/,
    );
    assert.match(
      empty,
      /name="jobMinutes" id="setting-jobMinutes" aria-describedby="setting-jobMinutes-hint setting-jobMinutes-refusal" inputmode="decimal" placeholder="–" value=""><span class="unit">min<\/span>/,
    );
    assert.match(
      empty,
      /name="currency" id="setting-currency"[^>]*value="EUR"/,
    );
    const given = settingsHtml(
      {
        ...DEFAULT_SETTINGS,
        labourRate: 22.5,
        vatRate: 0,
        currency: "CHF",
      },
      "de",
    );
    assert.match(
      given,
      /name="labourRate" id="setting-labourRate" aria-describedby="setting-labourRate-hint setting-labourRate-refusal" inputmode="decimal" placeholder="–" value="22,5"><span class="unit">CHF\/h<\/span>/,
    );
    assert.match(given, /name="vatRate" id="setting-vatRate"[^>]*value="0">/);
    // So are the rates of the estimate, which said € whatever was set.
    assert.match(given, /name="hourlyRate"[^>]*><span class="unit">CHF\/h</);
    assert.doesNotMatch(given, /€/);
  });

  it("reads a switch as on or off, and every other control as its text", () => {
    assert.equal(
      controlValue({ type: "checkbox", checked: true, value: "on" }),
      true,
    );
    assert.equal(
      controlValue({ type: "text", checked: false, value: "0,5" }),
      "0,5",
    );
    assert.equal(
      controlValue({ type: "select-one", checked: false, value: "dark" }),
      "dark",
    );
  });
});
