import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { historyHtml, STEPS_SHOWN } from "../src/renderer/history-panel.ts";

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
      /data-step="1" data-heights title="Zurück oder vor zu „Höhe messen“ und auf der Zeichenfläche zeigen, wo der rote Punkt gemessen hat"/,
    );
    // A photo with its height shows it too, a photo alone not.
    assert.match(
      html,
      /data-step="3" data-heights title="Zurück oder vor zu „Bett fotografieren und Höhe messen“/,
    );
    assert.equal(html.split("data-heights").length - 1, 2);
  });

  it("shows the steps around the current one of a long history, and the others where asked", () => {
    const steps = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        label: `Move ${at}`,
        agent: null,
      }));
    const long = {
      done: steps(2_000),
      undone: steps(450),
      checkpoints: [
        { name: "Early", position: 3 },
        { name: "Late", position: 1_990 },
      ],
    };
    const positions = (html: string) =>
      [...html.matchAll(/data-step="(\d+)"/g)].map((m) => Number(m[1]));
    const html = historyHtml(long, "de");
    const shown = positions(html);
    assert.equal(shown.length, 2 * STEPS_SHOWN + 1);
    assert.equal(shown[0], 2_000 + STEPS_SHOWN);
    assert.equal(shown.at(-2), 2_000 - STEPS_SHOWN + 1);
    assert.equal(shown.at(-1), 0);
    assert.match(html, /data-more-steps>250 weitere Schritte zeigen</);
    assert.match(html, /data-more-steps>1\D?800 weitere Schritte zeigen</);
    // A checkpoint among the steps left out can still be brought back.
    assert.match(html, /data-checkpoint="Early"/);
    assert.match(html, /data-checkpoint="Late"/);
    const whole = historyHtml(long, "de", Number.POSITIVE_INFINITY);
    assert.equal(positions(whole).length, 2_451);
    assert.equal(whole.includes("data-more-steps"), false);
    assert.equal(
      historyHtml({ done: steps(STEPS_SHOWN), undone: [] }).includes(
        "data-more-steps",
      ),
      false,
    );
  });

  it("marks the start as current when no step is done, in English by default", () => {
    const html = historyHtml({ done: [], undone: [] });
    assert.match(
      html,
      /^<li class="step" aria-current="step"><button type="button" data-step="0" title="Go back or forward to “Opened”">/,
    );
  });
});
