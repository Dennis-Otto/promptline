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
      uiScale: "125",
      hourlyRate: 45,
      setupCost: "7,5",
      materialPrice: 30,
      margin: 25,
      colorInkPrice: "21,5",
      whiteInkPrice: 36,
      flexibleWhiteInkPrice: 37,
      varnishInkPrice: 24,
      machineRate: "30,5",
      labourRate: 22,
      jobMinutes: "15",
      quoteMargin: 40,
      vatRate: 0,
      currency: " chf ",
      workshopName: "  Werkstatt   Muster ",
      workshopLogo: "data:image/png;base64,iVBORw0KGgo=",
      deviceOffsets: { "o1>x1": { x: 0.25, y: -0.5 } },
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
      pictureModel: "nano-banana-3",
      pictureBudget: "12,5",
      pictureStyle: "woodcut",
      pictureClear: true,
      chatEffort: "low",
      webAccess: false,
      selfCheck: false,
      limitResume: false,
      limitSwitch: true,
      startMachine: "own-1",
      welcomed: true,
      cutModule: "55@co2",
      scoreModule: "5@uv",
      engraveModule: "20@blue",
      bedCell: "8,5",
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
      uiScale: 125,
      hourlyRate: 45,
      setupCost: 7.5,
      materialPrice: 30,
      margin: 25,
      colorInkPrice: 21.5,
      whiteInkPrice: 36,
      flexibleWhiteInkPrice: 37,
      varnishInkPrice: 24,
      machineRate: 30.5,
      labourRate: 22,
      jobMinutes: 15,
      quoteMargin: 40,
      vatRate: 0,
      currency: "CHF",
      workshopName: "Werkstatt Muster",
      workshopLogo: "data:image/png;base64,iVBORw0KGgo=",
      deviceOffsets: { "o1>x1": { x: 0.25, y: -0.5 } },
      chatAgent: "codex",
      codexModel: "gpt-6.2-sol",
      pictureModel: "nano-banana-3",
      pictureBudget: 12.5,
      pictureStyle: "woodcut",
      pictureClear: true,
      chatEffort: "low",
      webAccess: false,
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
      bedCell: 8.5,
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
      uiScale: 130,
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
      "uiScale",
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

  it("start the figures of a quote empty, take them back to empty, and refuse what doesn't fit", () => {
    // No figure of the business pretends to be the user's: each is empty until given.
    assert.deepEqual(
      [
        DEFAULT_SETTINGS.machineRate,
        DEFAULT_SETTINGS.labourRate,
        DEFAULT_SETTINGS.jobMinutes,
        DEFAULT_SETTINGS.quoteMargin,
        DEFAULT_SETTINGS.vatRate,
        DEFAULT_SETTINGS.currency,
      ],
      [null, null, null, null, null, "EUR"],
    );
    const given = check({
      machineRate: 40,
      labourRate: 25,
      jobMinutes: 20,
      quoteMargin: 30,
      vatRate: 19,
    }).settings;
    // A field left empty, or null from an agent, empties it again.
    const emptied = checkSettings(given, {
      machineRate: "",
      labourRate: "  ",
      jobMinutes: null,
      quoteMargin: "",
      vatRate: null,
    });
    assert.deepEqual(emptied, { settings: DEFAULT_SETTINGS, refused: [] });
    // A setting that may not be empty refuses it.
    assert.deepEqual(check({ hourlyRate: null }).refused, ["hourlyRate"]);
    assert.deepEqual(check({ currency: "" }).refused, ["currency"]);
    for (const [key, value] of [
      ["machineRate", -1],
      ["labourRate", 10_001],
      ["jobMinutes", 2.5],
      ["jobMinutes", 1441],
      ["quoteMargin", "much"],
      ["vatRate", 101],
      ["currency", "EURO"],
      ["currency", "€"],
      ["currency", 978],
      ["workshopName", 7],
      ["workshopName", "x".repeat(201)],
      ["workshopLogo", "https://example.com/logo.png"],
      ["workshopLogo", "data:image/svg+xml;base64,AAAA"],
      ["workshopLogo", `data:image/png;base64,${"A".repeat(550_000)}`],
      ["workshopLogo", null],
    ] as const) {
      assert.deepEqual(
        check({ [key]: value }).refused,
        [key],
        `${key} ${value}`,
      );
    }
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
    // Names that every object has are none of the settings.
    assert.deepEqual(
      check(JSON.parse('{"__proto__": 1, "toString": "a", "constructor": {}}')),
      { settings: DEFAULT_SETTINGS, refused: [] },
    );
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

describe("an amount in the settings that is emptied", () => {
  it("is refused rather than taken for 0, which leaves it out of every quote", () => {
    for (const materialPrice of ["", "  ", null]) {
      const { settings, refused } = checkSettings(DEFAULT_SETTINGS, {
        materialPrice,
      });
      assert.deepEqual(refused, ["materialPrice"]);
      assert.equal(settings.materialPrice, DEFAULT_SETTINGS.materialPrice);
    }
    assert.equal(
      checkSettings(DEFAULT_SETTINGS, { materialPrice: "0" }).settings
        .materialPrice,
      0,
    );
  });
});

describe("the port of the tools of the agents", () => {
  it("is none that browsers and fetch open nothing at, as the chat itself calls it by one", () => {
    const { settings, refused } = checkSettings(DEFAULT_SETTINGS, {
      mcpPort: "6667",
    });
    assert.deepEqual(refused, ["mcpPort"]);
    assert.equal(settings.mcpPort, DEFAULT_SETTINGS.mcpPort);
    assert.deepEqual(
      checkSettings(DEFAULT_SETTINGS, { mcpPort: "6670" }).refused,
      [],
    );
  });
});
