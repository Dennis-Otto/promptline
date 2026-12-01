import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { historyHtml } from "../src/renderer/history-panel.ts";

describe("the list of the history", () => {
  it("shows the newest step at the top, those undone above it, and the start below", () => {
    const html = historyHtml(
      {
        done: [
          { label: "Draw a rectangle", agent: null },
          { label: "Add <two>", agent: "Claude Code" },
        ],
        undone: [
          { label: "Move", agent: null },
          { label: "Hide", agent: null },
        ],
      },
      "de",
    );
    const steps = [...html.matchAll(/data-step="(\d+)"/g)].map((m) => m[1]);
    assert.deepEqual(steps, ["4", "3", "2", "1", "0"]);
    assert.equal(html.split('class="step undone"').length - 1, 2);
    assert.match(
      html,
      /<li class="step" aria-current="step"><button type="button" data-step="2" title="Zurück oder vor zu „&lt;two&gt; hinzufügen“">.*<span class="who">Claude Code<\/span>/,
    );
    // The names of the steps in German.
    assert.match(html, /<span class="label">Rechteck zeichnen<\/span>/);
    assert.match(html, /data-step="1"[\s\S]*<span class="who">Du<\/span>/);
    assert.match(html, /data-step="0"[\s\S]*Geöffnet/);
  });

  it("marks the start as current when no step is done, in English by default", () => {
    const html = historyHtml({ done: [], undone: [] });
    assert.match(
      html,
      /^<li class="step" aria-current="step"><button type="button" data-step="0" title="Go back or forward to “Opened”">/,
    );
  });
});
