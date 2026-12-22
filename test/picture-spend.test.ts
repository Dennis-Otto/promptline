import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { PictureSpend } from "../src/main/picture-spend.ts";
import { tempFolder } from "./temp.ts";

function file(): string {
  return path.join(tempFolder("promptline-spend-"), "picture-spend.json");
}

describe("what the pictures of the user's own keys cost", () => {
  it("add up for the month and stay for the next start", () => {
    const where = file();
    let now = Date.UTC(2026, 11, 20);
    const spend = new PictureSpend(where, () => now);
    assert.equal(spend.month(), 0);
    spend.add(0.0336);
    spend.add(0.134);
    assert.ok(Math.abs(spend.month() - 0.1676) < 1e-12);
    assert.ok(
      Math.abs(new PictureSpend(where, () => now).month() - 0.1676) < 1e-12,
    );
    // The next month starts anew, and the one before stays in the file.
    now = Date.UTC(2027, 0, 2);
    assert.equal(spend.month(), 0);
    spend.add(1);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(where, "utf8"))), [
      "2027-01",
      "2026-12",
    ]);
  });

  it("count nothing for a cost that is none, nor keep a file without one", () => {
    const spend = new PictureSpend(null, () => Date.UTC(2026, 11, 1));
    spend.add(0);
    spend.add(-1);
    spend.add(Number.NaN);
    assert.equal(spend.month(), 0);
    spend.add(0.5);
    assert.equal(spend.month(), 0.5);
  });

  it("count while the app runs where the file can't be written, and stop no picture", () => {
    const gone = path.join(path.dirname(file()), "gone", "picture-spend.json");
    const spend = new PictureSpend(gone, () => Date.UTC(2026, 11, 1));
    spend.add(0.5);
    spend.add(0.25);
    assert.equal(spend.month(), 0.75);
  });

  it("keep the last twelve months", () => {
    const where = file();
    let month = 0;
    const spend = new PictureSpend(where, () => Date.UTC(2026, month, 15));
    for (month = 0; month < 14; month += 1) {
      spend.add(1);
    }
    const kept = Object.keys(JSON.parse(readFileSync(where, "utf8")));
    assert.equal(kept.length, 12);
    assert.equal(kept[0], "2027-02");
    assert.equal(kept.at(-1), "2026-03");
  });

  it("read nothing from a file that is missing, broken or of others", () => {
    const where = file();
    const now = () => Date.UTC(2026, 11, 20);
    assert.equal(new PictureSpend(where, now).month(), 0);
    writeFileSync(where, "{");
    assert.equal(new PictureSpend(where, now).month(), 0);
    writeFileSync(where, "null");
    assert.equal(new PictureSpend(where, now).month(), 0);
    writeFileSync(
      where,
      JSON.stringify({
        "2026-12": 2,
        "2026-11": -1,
        december: 3,
        "2026-10": "4",
      }),
    );
    assert.equal(new PictureSpend(where, now).month(), 2);
  });
});
