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
});
