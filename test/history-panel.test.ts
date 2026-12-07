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

  it("lets the step of a measurement show its heights", () => {
    const html = historyHtml(
      {
        done: [
          { label: "Measure the height", agent: null },
          { label: "Draw a rectangle", agent: null },
          { label: "Photograph the bed and measure its height", agent: null },
          { label: "Photograph the bed", agent: null },
        ],
        undone: [],
      },
      "de",
    );
    assert.match(
      html,
      /data-step="1" data-heights title="Zurück oder vor zu „Höhe messen“ und auf der Arbeitsfläche zeigen, wo der rote Punkt gemessen hat"/,
    );
    // A photo with its height shows it too, a photo alone not.
    assert.match(
      html,
      /data-step="3" data-heights title="Zurück oder vor zu „Bett fotografieren und Höhe messen“/,
    );
    assert.equal(html.split("data-heights").length - 1, 2);
  });

  it("marks the start as current when no step is done, in English by default", () => {
    const html = historyHtml({ done: [], undone: [] });
    assert.match(
      html,
      /^<li class="step" aria-current="step"><button type="button" data-step="0" title="Go back or forward to “Opened”">/,
    );
  });
});
