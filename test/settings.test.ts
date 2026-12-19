import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { readSettings, writeSettings } from "../src/main/settings.ts";
import { CANVAS_ROOM, sidebarWidth } from "../src/renderer/page.ts";
import {
  BED_VIEW_SETTINGS,
  bedViewOf,
  checkSettings,
  DEFAULT_SETTINGS,
  GRID_CHOICES,
  SIDEBAR_LIMITS,
  THEMES,
} from "../src/shared/settings.ts";
import { tempFolder } from "./temp.ts";

const check = (changes: unknown) => checkSettings(DEFAULT_SETTINGS, changes);

describe("the checks of the settings", () => {
  it("take each value of the right kind, lengths and ports also as text", () => {
    const { settings, refused } = check({
      theme: "light",
      language: "de",
      gridShown: false,
      gridSpacing: "0.5",
      snapping: false,
      bedPhotoShown: false,
      bedFoundShown: true,
      nudge: "0,25",
      bigNudge: 12.345,
      copyOffset: 0,
      claudeCommand: "  /opt/claude/bin/claude  ",
      claudeModel: "sonnet",
      mcpPort: "50000",
      checkForUpdates: false,
      sidebarWidth: "480",
      hourlyRate: 45,
      setupCost: "7,5",
      materialPrice: 30,
      margin: 25,
      colorInkPrice: "21,5",
      whiteInkPrice: 36,
      flexibleWhiteInkPrice: 37,
      varnishInkPrice: 24,
      deviceOffsets: { "o1>x1": { x: 0.25, y: -0.5 } },
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
      pictureModel: "off",
      pictureStyle: "woodcut",
      pictureClear: true,
      chatEffort: "low",
      selfCheck: false,
      limitResume: false,
      limitSwitch: true,
      startMachine: "own-1",
      welcomed: true,
      cutModule: "55@co2",
      scoreModule: "5@uv",
      engraveModule: "20@blue",
      machines: [
        {
          id: "own-1",
          name: "  Shop laser ",
          width: 400,
          height: 300,
          finest: 0.15,
          linesPerMm: 12,
        },
      ],
    });
    assert.deepEqual(refused, []);
    assert.deepEqual(settings, {
      theme: "light",
      language: "de",
      gridShown: false,
      gridSpacing: "0.5",
      snapping: false,
      bedPhotoShown: false,
      bedFoundShown: true,
      nudge: 0.25,
      bigNudge: 12.35,
      copyOffset: 0,
      claudeCommand: "/opt/claude/bin/claude",
      claudeModel: "sonnet",
      mcpPort: 50000,
      checkForUpdates: false,
      sidebarWidth: 480,
      hourlyRate: 45,
      setupCost: 7.5,
      materialPrice: 30,
      margin: 25,
      colorInkPrice: 21.5,
      whiteInkPrice: 36,
      flexibleWhiteInkPrice: 37,
      varnishInkPrice: 24,
      deviceOffsets: { "o1>x1": { x: 0.25, y: -0.5 } },
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
      pictureModel: "off",
      pictureStyle: "woodcut",
      pictureClear: true,
      chatEffort: "low",
      selfCheck: false,
      limitResume: false,
      limitSwitch: true,
      machines: [
        {
          id: "own-1",
          name: "Shop laser",
          width: 400,
          height: 300,
          finest: 0.15,
          linesPerMm: 12,
          processes: [
            "cut",
            "score",
            "engrave-vector",
            "engrave-raster",
            "print-and-cut",
          ],
        },
      ],
      startMachine: "own-1",
      welcomed: true,
      cutModule: "55@co2",
      scoreModule: "5@uv",
      engraveModule: "20@blue",
    });
    // What the canvas shows of the bed, and the setting of each part of it.
    assert.deepEqual(bedViewOf(settings), { photo: false, found: true });
    assert.equal(settings[BED_VIEW_SETTINGS.photo], false);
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
      claudeModel: "gpt",
      mcpPort: 80.5,
      checkForUpdates: 1,
      sidebarWidth: 100,
      snapping: true,
      chatEffort: "max",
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
      "claudeModel",
      "mcpPort",
      "checkForUpdates",
      "sidebarWidth",
      "chatEffort",
    ]);
    for (const width of [2000, 400.5, "wide", null]) {
      assert.equal(check({ sidebarWidth: width }).refused.length, 1);
    }
    for (const command of ["", "   ", "a\nb", "x".repeat(501), 7]) {
      assert.equal(check({ claudeCommand: command }).refused.length, 1);
    }
    assert.equal(check({ nudge: Number.NaN }).refused.length, 1);
  });

  it("take any style of new pictures or one of the list, a clear background or not, and refuse the rest", () => {
    assert.deepEqual(
      [DEFAULT_SETTINGS.pictureStyle, DEFAULT_SETTINGS.pictureClear],
      ["", false],
    );
    const styled = checkSettings(
      { ...DEFAULT_SETTINGS, pictureStyle: "relief", pictureClear: true },
      { pictureStyle: "", pictureClear: false },
    );
    assert.deepEqual(styled, { settings: DEFAULT_SETTINGS, refused: [] });
    assert.equal(
      check({ pictureStyle: "stipple" }).settings.pictureStyle,
      "stipple",
    );
    for (const style of ["neon", "Woodcut", " line", null, 3]) {
      const { settings, refused } = check({ pictureStyle: style });
      assert.deepEqual(refused, ["pictureStyle"], String(style));
      assert.equal(settings.pictureStyle, "");
    }
    for (const clear of ["yes", 1, null]) {
      const { settings, refused } = check({ pictureClear: clear });
      assert.deepEqual(refused, ["pictureClear"], String(clear));
      assert.equal(settings.pictureClear, false);
    }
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
  const folder = tempFolder("promptline-settings-");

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

describe("the width of the sidebar", () => {
  it("follows the drag of its left edge, within what its panels and the canvas take", () => {
    // 1200 wide, its right edge 8 from the window's: a drag to 700 makes it 492 wide.
    assert.equal(sidebarWidth(700, 1200, 8), 492);
    assert.equal(sidebarWidth(1150, 1200, 8), SIDEBAR_LIMITS[0]);
    assert.equal(sidebarWidth(10, 1200, 8), 1200 - CANVAS_ROOM);
    assert.equal(sidebarWidth(0, 5000, 8), SIDEBAR_LIMITS[1]);
    // A window narrower than both keeps the sidebar as narrow as it goes.
    assert.equal(sidebarWidth(0, 500, 8), SIDEBAR_LIMITS[0]);
  });
});
