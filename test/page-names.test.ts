// What a screen reader needs of the page of the window: what its controls name is there,
// and why a sheet refuses its values is said, not only shown.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const RENDERER = path.join(import.meta.dirname, "..", "src", "renderer");
const page = readFileSync(path.join(RENDERER, "index.html"), "utf8");
const ids = new Set(
  [...page.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1] as string),
);

describe("the page of the window for a screen reader", () => {
  it("gives each tab of the sidebar its panel, and every list and hint that a control names", () => {
    const tabs = [
      ...page.matchAll(/data-panel="([a-z]+)"\s+aria-controls="([^"]+)"/g),
    ].map((match) => [match[1], match[2]]);
    assert.deepEqual(
      tabs,
      ["chat", "layers", "inspector", "history", "features"].map((panel) => [
        panel,
        `panel-${panel}`,
      ]),
    );
    const named = [
      ...page.matchAll(/\baria-(?:controls|describedby)="([^"]+)"/g),
    ].map((match) => match[1] as string);
    assert.ok(named.includes("canvas-help"));
    // The alert writes its own words when it opens.
    assert.deepEqual(
      named.filter((id) => !ids.has(id)),
      ["alert-detail"],
    );
  });

  it("has every sheet say why it refuses its values", () => {
    const sheets = readdirSync(RENDERER).filter((file) =>
      file.endsWith("-sheet.ts"),
    );
    const silent = sheets.filter((file) =>
      readFileSync(path.join(RENDERER, file), "utf8").includes(
        '<p class="refusal" hidden>',
      ),
    );
    assert.deepEqual(silent, []);
  });
});
