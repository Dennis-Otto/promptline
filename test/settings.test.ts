import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { readSettings, writeSettings } from "../src/main/settings.ts";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  GRID_CHOICES,
  THEMES,
} from "../src/shared/settings.ts";

const check = (changes: unknown) => checkSettings(DEFAULT_SETTINGS, changes);

describe("the checks of the settings", () => {
  it("take each value of the right kind, lengths and ports also as text", () => {
    const { settings, refused } = check({
      theme: "light",
      language: "de",
      gridShown: false,
      gridSpacing: "0.5",
      snapping: false,
      nudge: "0,25",
      bigNudge: 12.345,
      copyOffset: 0,
      claudeCommand: "  /opt/claude/bin/claude  ",
      mcpPort: "50000",
      checkForUpdates: false,
    });
    assert.deepEqual(refused, []);
    assert.deepEqual(settings, {
      theme: "light",
      language: "de",
      gridShown: false,
      gridSpacing: "0.5",
      snapping: false,
      nudge: 0.25,
      bigNudge: 12.35,
      copyOffset: 0,
      claudeCommand: "/opt/claude/bin/claude",
      mcpPort: 50000,
      checkForUpdates: false,
    });
    assert.deepEqual([...THEMES], ["system", "light", "dark"]);
    assert.ok(GRID_CHOICES.includes("auto"));
  });

  it("refuse a value that doesn't fit, say what it takes, and keep the rest", () => {
    const { settings, refused } = check({
      theme: "blue",
      language: "fr",
      gridShown: "yes",
      gridSpacing: "3",
      nudge: 0,
      bigNudge: "far",
      copyOffset: 2000,
      claudeCommand: 'claude" & calc',
      mcpPort: 80.5,
      checkForUpdates: 1,
      snapping: true,
    });
    assert.deepEqual(settings, DEFAULT_SETTINGS);
    assert.deepEqual(refused, [
      "theme",
      "language",
      "gridShown",
      "gridSpacing",
      "nudge",
      "bigNudge",
      "copyOffset",
      "claudeCommand",
      "mcpPort",
      "checkForUpdates",
    ]);
    for (const command of ["", "   ", "a\nb", "x".repeat(501), 7]) {
      assert.equal(check({ claudeCommand: command }).refused.length, 1);
    }
    assert.equal(check({ nudge: Number.NaN }).refused.length, 1);
  });

  it("ignore names they don't know, and anything that is no object", () => {
    assert.deepEqual(check({ fontSize: 30 }), {
      settings: DEFAULT_SETTINGS,
      refused: [],
    });
    assert.deepEqual(check(null).settings, DEFAULT_SETTINGS);
    assert.deepEqual(check("theme=dark").settings, DEFAULT_SETTINGS);
  });
});

describe("the file of the settings", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "promptline-settings-"));

  it("gives the defaults when it is missing or broken, and back what was written", () => {
    assert.deepEqual(
      readSettings(path.join(folder, "none.json")),
      DEFAULT_SETTINGS,
    );
    const broken = path.join(folder, "broken.json");
    writeFileSync(broken, "{ not json");
    assert.deepEqual(readSettings(broken), DEFAULT_SETTINGS);
    const file = path.join(folder, "settings.json");
    const settings = { ...DEFAULT_SETTINGS, theme: "dark" as const, nudge: 2 };
    writeSettings(file, settings);
    assert.deepEqual(readSettings(file), settings);
  });
});
