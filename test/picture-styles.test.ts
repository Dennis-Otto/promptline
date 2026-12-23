import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLEAR_WORDS,
  isPictureStyle,
  PICTURE_STYLES,
  REFERENCE_WORDS,
  SHAPE_PIXELS,
  STYLE_MATERIALS,
  shapeFor,
  shapeWords,
  styleMaterialOf,
  styleWords,
} from "../src/shared/picture-styles.ts";

describe("the style of pictures for the laser", () => {
  it("offers six styles in the order of the choice, and knows which values are one", () => {
    assert.deepEqual(PICTURE_STYLES, [
      "line",
      "woodcut",
      "stipple",
      "grey",
      "relief",
      "photo",
    ]);
    for (const style of PICTURE_STYLES) {
      assert.equal(isPictureStyle(style), true, style);
    }
    for (const other of ["sketch", "Line", "", 3, null, undefined]) {
      assert.equal(isPictureStyle(other), false, String(other));
    }
  });

  it("tells the picture model what each style is, in words of its own", () => {
    const words = PICTURE_STYLES.map((style) => styleWords(style));
    for (const each of words) {
      assert.match(each, /^Style: /);
    }
    assert.equal(new Set(words).size, PICTURE_STYLES.length);
    assert.match(styleWords("line"), /clean line drawing/);
    assert.match(styleWords("woodcut"), /woodcut print/);
    assert.match(styleWords("stipple"), /black dots of one size/);
    assert.match(styleWords("grey"), /high-contrast greyscale/);
    assert.match(styleWords("relief"), /bas-relief.*plain black background/);
    assert.match(styleWords("photo"), /photo prepared for laser engraving/);
  });

  it("adds how the material shows an engraving and what the module does well, in that order", () => {
    const line = styleWords("line");
    assert.equal(styleWords("line", null, null), line);
    const wood = styleWords("line", "wood");
    assert.ok(wood.startsWith(`${line} It is engraved into wood`));
    assert.match(wood, /0\.3 mm/);
    assert.match(styleWords("grey", "acrylic"), /frosted and light/);
    assert.match(styleWords("grey", "slate"), /light grey on dark stone/);
    assert.match(styleWords("grey", "leather"), /darkens and softens/);
    const both = styleWords("stipple", "wood", "diode");
    assert.match(
      both,
      /^Style: stippling.* It is engraved into wood.* A diode laser makes it, which renders clear black and white better than subtle greys\.$/,
    );
    assert.match(
      styleWords("grey", null, "co2"),
      /^Style: a high-contrast greyscale.* A CO2 laser makes it, which renders greys and fine detail well\.$/,
    );
    assert.match(
      styleWords("photo", "wood", "print"),
      /printed in colour on the xTool O1: rich colours are fine/,
    );
  });

  it("knows the material of a drawing by its name or id, in English and German", () => {
    assert.deepEqual(STYLE_MATERIALS, ["wood", "acrylic", "slate", "leather"]);
    const named: Record<string, string | null> = {
      "Basswood plywood 3 mm": "wood",
      "Sperrholz Birke": "wood",
      MDF: "wood",
      "Buche 5 mm": "wood",
      "Poplar 3 mm": "wood",
      "walnut-veneer": "wood",
      "Eiche massiv": "wood",
      Bambus: "wood",
      "Acrylic, black": "acrylic",
      Plexiglas: "acrylic",
      "pmma-3": "acrylic",
      "Schiefer-Untersetzer": "slate",
      "Granite coaster": "slate",
      Marmor: "slate",
      "Leder braun": "leather",
      "Weiches Leder": "leather",
      "leather-2mm": "leather",
      Cardboard: null,
      "": null,
    };
    for (const [name, material] of Object.entries(named)) {
      assert.equal(styleMaterialOf(name), material, name);
    }
    assert.equal(styleMaterialOf(undefined), null);
  });
});

describe("the shape of pictures that fits a place", () => {
  it("chooses landscape where clearly wider, portrait where clearly higher, square between", () => {
    assert.equal(shapeFor(300, 100), "landscape");
    assert.equal(shapeFor(140, 100), "landscape");
    assert.equal(shapeFor(120, 100), "square");
    assert.equal(shapeFor(100, 100), "square");
    assert.equal(shapeFor(100, 120), "square");
    assert.equal(shapeFor(100, 140), "portrait");
    assert.equal(shapeFor(50, 400), "portrait");
  });

  it("tells the picture model the pixels of each shape", () => {
    assert.deepEqual(SHAPE_PIXELS, {
      square: { width: 1024, height: 1024 },
      landscape: { width: 1536, height: 1024 },
      portrait: { width: 1024, height: 1536 },
    });
    assert.equal(
      shapeWords("square"),
      "Make each picture square, 1024×1024 pixels.",
    );
    assert.equal(
      shapeWords("landscape"),
      "Make each picture in landscape format, 1536×1024 pixels (3:2).",
    );
    assert.equal(
      shapeWords("portrait"),
      "Make each picture in portrait format, 1024×1536 pixels (2:3).",
    );
  });

  it("asks for a clear background, and for the style of the project's reference alone", () => {
    assert.match(CLEAR_WORDS, /^Make the background fully transparent/);
    assert.match(CLEAR_WORDS, /alpha channel/);
    assert.match(
      REFERENCE_WORDS,
      /last attached picture is the style reference/,
    );
    assert.match(REFERENCE_WORDS, /take nothing of its content/);
  });
});
