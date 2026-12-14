import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (file: string) =>
  readFileSync(new URL(`../src/renderer/${file}`, import.meta.url), "utf8");

describe("the toggles of the status bar", () => {
  it("stay hidden where the page hides them, though every button has a display", () => {
    const html = read("index.html");
    const style = read("style.css");
    const bar = html.slice(
      html.indexOf('id="statusbar"'),
      html.indexOf('id="live-bar"'),
    );
    // The toggles that start hidden: the photo and the detection, and the live video.
    const hidden = [
      ...bar.matchAll(/<button\b[^>]*?id="(toggle-[a-z]+)"[^>]*?\bhidden\b/g),
    ].map((match) => match[1]);
    assert.deepEqual(hidden, ["toggle-photo", "toggle-found", "toggle-live"]);
    // A button shows as a grid, which beats the hidden of the browser alone.
    assert.match(style, /\nbutton \{\n {2}display: inline-grid;/);
    assert.match(style, /\n#statusbar \[hidden\] \{\n {2}display: none;\n\}/);
  });
});
