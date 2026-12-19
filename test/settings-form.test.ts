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
  SETUP_SETTINGS,
  type Settings,
} from "../src/shared/settings.ts";

describe("the sheet of the settings", () => {
  it("has a control for every setting, in its group", () => {
    const keys = SETTINGS_GROUPS.flatMap((group) =>
      group.rows.map((row) => row.key),
    );
    // All but those that the chat chooses under its field, the inspector and the setup keep.
    assert.deepEqual(
      [...keys].sort(),
      Object.keys(DEFAULT_SETTINGS)
        .filter(
          (key) =>
            !CHAT_SETTINGS.includes(key as keyof Settings) &&
            !INSPECTOR_SETTINGS.includes(key as keyof Settings) &&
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
      /<input type="checkbox" role="switch" name="gridShown" id="setting-gridShown">/,
    );
    assert.match(
      html,
      /<input type="checkbox" role="switch" name="snapping" id="setting-snapping" checked>/,
    );
    // The toggles of the photo of the bed and of what was found on it, as the status bar left them.
    assert.match(
      html,
      /<label for="setting-bedPhotoShown">Show the photo or scan<\/label>.*<input type="checkbox" role="switch" name="bedPhotoShown" id="setting-bedPhotoShown" checked>/s,
    );
    assert.match(
      html,
      /<input type="checkbox" role="switch" name="bedFoundShown" id="setting-bedFoundShown">/,
    );
    assert.match(
      html,
      /name="nudge" id="setting-nudge" inputmode="decimal" value="0.5"><span class="unit">mm<\/span>/,
    );
    assert.match(
      html,
      /name="mcpPort" id="setting-mcpPort" inputmode="numeric" value="47321"/,
    );
    assert.match(
      html,
      /name="sidebarWidth" id="setting-sidebarWidth" inputmode="numeric" value="320"><span class="unit">px<\/span>/,
    );
    assert.match(html, /value="C:\\Tools\\&lt;claude&gt;.cmd"/);
    assert.match(html, /<label for="setting-theme">Appearance<\/label>/);
    assert.match(
      html,
      /<p class="hint">On this computer only; a restart takes it up.<\/p>/,
    );
    assert.match(html, /<option value="x1" selected>xTool X1<\/option>/);
    assert.equal(html.match(/class="refusal" hidden/g)?.length, 29);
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
