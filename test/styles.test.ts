// The styles of the window and of the phone, as text: what holds for every rule of them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const RENDERER = path.join(import.meta.dirname, "..", "src", "renderer");
const read = (...file: string[]) =>
  readFileSync(path.join(RENDERER, ...file), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
const STYLES = {
  window: read("style.css"),
  phone: read("phone", "phone.css"),
};

/** The body of the rule of a selector alone; "" for none. */
function bodyOf(css: string, selector: string): string {
  const rules = css.matchAll(/([^{}]+)\{([^{}]*)\}/g);
  for (const [, selectors, body] of rules) {
    if ((selectors as string).trim() === selector) {
      return (body as string).trim();
    }
  }
  return "";
}

describe("the styles of the window and of the phone", () => {
  it("hide what is hidden, whatever display another rule gives it", () => {
    for (const [name, css] of Object.entries(STYLES)) {
      assert.equal(bodyOf(css, "[hidden]"), "display: none !important;", name);
    }
  });

  it("give the buttons at the bottom of every sheet of the window their look", () => {
    // By the class that they all have, not by a list of sheets that a new one is missing in.
    assert.match(
      bodyOf(STYLES.window, ".sheet .sheet-buttons"),
      /display: flex/,
    );
    assert.match(
      bodyOf(STYLES.window, ".sheet .sheet-buttons button.primary"),
      /background: var\(--accent\)/,
    );
    const page = readFileSync(path.join(RENDERER, "index.html"), "utf8");
    const sheets = page
      .split("<dialog")
      .filter((each) => each.includes("sheet-buttons"));
    assert.ok(sheets.length > 5);
    for (const sheet of sheets) {
      assert.match(sheet, /^[^>]*class="glass sheet"/, sheet.slice(0, 60));
    }
  });
});
