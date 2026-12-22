import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  entryOf,
  nextPart,
  WINDOW_PARTS,
} from "../src/renderer/window-parts.ts";

describe("the parts of the window that F6 goes round", () => {
  it("are parts of the page, each once", () => {
    const page = readFileSync(
      new URL("../src/renderer/index.html", import.meta.url),
      "utf8",
    );
    for (const { part } of WINDOW_PARTS) {
      assert.equal(page.split(`id="${part.slice(1)}"`).length, 2, part);
    }
  });

  it("come one after the other, round and back, past those that don't show", () => {
    const shown = [true, true, false, true];
    assert.equal(nextPart(shown, 0, false), 1);
    assert.equal(nextPart(shown, 1, false), 3);
    assert.equal(nextPart(shown, 3, false), 0);
    assert.equal(nextPart(shown, 3, true), 1);
    assert.equal(nextPart(shown, 0, true), 3);
    // With the focus in none of them, the first or the last.
    assert.equal(nextPart(shown, -1, false), 0);
    assert.equal(nextPart(shown, -1, true), 3);
    assert.equal(nextPart([false, false, false, true], -1, false), 3);
    // Nowhere to go where no other shows.
    assert.equal(nextPart([true, false], 0, false), null);
    assert.equal(nextPart([false, false], -1, true), null);
  });

  it("take the focus where it was last, else where they begin, else at their first control", () => {
    const begins = (control: string) => control === "chosen";
    const controls = ["grip", "chosen", "other"];
    assert.equal(entryOf(controls, "other", begins), "other");
    assert.equal(entryOf(controls, "gone", begins), "chosen");
    assert.equal(entryOf(controls, undefined, begins), "chosen");
    assert.equal(entryOf(["grip"], undefined, begins), "grip");
    assert.equal(entryOf([], undefined, begins), undefined);
  });
});
