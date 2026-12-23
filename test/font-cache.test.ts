import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FontCache } from "../src/renderer/font-cache.ts";

/** A cache whose fonts come as they are answered, and what was asked for. */
function reader() {
  const asked: [string, string | null][] = [];
  const answers: ((font: string | null) => void)[] = [];
  const fonts = new FontCache<string>((family, own) => {
    asked.push([family, own]);
    return new Promise((resolve) => answers.push(resolve));
  });
  return {
    fonts,
    asked,
    answer: (font: string | null) => answers.shift()?.(font),
  };
}

describe("the fonts of the page", () => {
  it("are read once each, however many ask meanwhile", async () => {
    const { fonts, asked, answer } = reader();
    const both = Promise.all([
      fonts.read("Arial", null),
      fonts.read("Arial", null),
    ]);
    assert.equal(fonts.has("Arial"), false);
    answer("the font");
    assert.deepEqual(await both, ["the font", "the font"]);
    assert.equal(await fonts.read("Arial", null), "the font");
    assert.equal(fonts.get("Arial"), "the font");
    assert.equal(fonts.has("Arial"), true);
    assert.deepEqual(asked, [["Arial", null]]);
  });

  it("ask once for one that there isn't, until it may have come", async () => {
    const { fonts, asked, answer } = reader();
    const missing = fonts.read("Mine", null);
    answer(null);
    assert.equal(await missing, null);
    // The inspector shows the text again and again.
    assert.equal(await fonts.read("Mine", null), null);
    assert.equal(asked.length, 1);
    // Another document keeps the font itself.
    const own = fonts.read("Mine", "data:font/ttf;base64,AAAA");
    answer(null);
    assert.equal(await own, null);
    assert.deepEqual(asked[1], ["Mine", "data:font/ttf;base64,AAAA"]);
    // The user installs it and comes back.
    fonts.forgetMissing();
    const found = fonts.read("Mine", null);
    answer("the font");
    assert.equal(await found, "the font");
  });

  it("take the font that a document keeps where another document without it asked first", async () => {
    const { fonts, asked, answer } = reader();
    const lacking = fonts.read("Mine", null);
    const keeping = fonts.read("Mine", "data:font/ttf;base64,AAAA");
    answer(null);
    assert.equal(await lacking, null);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(asked, [
      ["Mine", null],
      ["Mine", "data:font/ttf;base64,AAAA"],
    ]);
    answer("the font");
    assert.equal(await keeping, "the font");
    // One that the first brought serves the second, and one that failed doesn't stop it.
    const other = new FontCache<string>(async (family, own) => {
      if (own === null && family === "Broken") {
        throw new Error("The main process is gone.");
      }
      return own ?? "of the computer";
    });
    assert.deepEqual(
      await Promise.all([
        other.read("Arial", null),
        other.read("Arial", "own"),
      ]),
      ["of the computer", "of the computer"],
    );
    const failing = other.read("Broken", null);
    const kept = other.read("Broken", "own");
    await assert.rejects(failing, /main process is gone/);
    assert.equal(await kept, "own");
  });

  it("take one that comes another way, such as a file that the user loads", async () => {
    const { fonts, asked, answer } = reader();
    const missing = fonts.read("Mine", null);
    answer(null);
    await missing;
    fonts.set("Mine", "loaded");
    assert.equal(await fonts.read("Mine", null), "loaded");
    assert.equal(asked.length, 1);
  });

  it("are asked for again where reading one failed", async () => {
    let asked = 0;
    const fonts = new FontCache<string>(async () => {
      asked += 1;
      if (asked === 1) {
        throw new Error("The main process is gone.");
      }
      return "the font";
    });
    await assert.rejects(fonts.read("Arial", null));
    assert.equal(await fonts.read("Arial", null), "the font");
  });
});
