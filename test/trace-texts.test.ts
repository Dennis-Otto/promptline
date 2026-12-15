/**
 * What the window says of blanks traced and found: the sheet's lines, the look of the
 * search over the canvas, and the mark of a traced outline that a project keeps.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boardScannedText, tracedText } from "../src/renderer/laser-sheet.ts";
import { nestLookText } from "../src/renderer/page.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

describe("the window's words for traced blanks", () => {
  it("say the shape and how far the rim lies, and where it wasn't sure", () => {
    const blank = { lines: 7, arcs: 6, curves: 0, rms: 0.04, max: 0.2 };
    assert.equal(
      tracedText({ blanks: [{ ...blank, sure: true }] }),
      "Blank traced: 7 line(s), 6 arc(s) and 0 curve(s); its rim lies 0.04 mm from the outline on average, 0.2 mm at most.",
    );
    assert.equal(
      tracedText({ blanks: [{ ...blank, sure: false }] }, "de"),
      "Rohling erfasst: 7 Linie(n), 6 Bogen/Bögen und 0 Kurve(n); seine Kante liegt im Mittel 0,04 mm von der Kontur, höchstens 0,2 mm. Die Kante war nicht überall zu sehen: Prüf die Kontur auf dem Scan.",
    );
  });

  it("count the blanks of a scan that the search wasn't sure of", () => {
    const scanned = {
      width: 330,
      height: 122,
      pieces: [{ box: { x: 0, y: 0, width: 10, height: 10 }, area: 100 }],
      area: 100,
      board: "o1-small",
    };
    assert.match(
      boardScannedText({ ...scanned, unsure: 1 } as never),
      /Found 1 piece\(s\) of material: 1 cm² to print on\. 1 of them not sure: Trace blank/,
    );
    assert.doesNotMatch(
      boardScannedText({ ...scanned, unsure: 0 } as never),
      /not sure/,
    );
  });

  it("follow the search on the canvas stage by stage", () => {
    const look = (stage: "rough" | "rim" | "fitted") =>
      ({
        kind: "trace",
        document: welcomeDocument(),
        stage,
        done: 1,
        of: 2,
      }) as NestLook;
    assert.deepEqual(nestLookText(look("rim"), "en"), {
      title: "Finding the blanks",
      detail: "Following the rims: 1 of 2",
    });
    assert.equal(nestLookText(look("rough"), "de").detail, "Grob gefunden: 2");
    assert.equal(nestLookText(look("fitted"), "en").detail, "Shapes fitted: 2");
  });

  it("keep whether an outline was traced, true or false", () => {
    assert.throws(
      () =>
        applyAll(welcomeDocument(), [
          {
            type: "add-object",
            layer: "layer-1",
            index: 0,
            object: {
              id: "outline",
              kind: "path",
              name: "Blank 1",
              transform: [1, 0, 0, 1, 0, 0],
              style: { fill: null, stroke: "#30a46c", strokeWidth: 0.2 },
              process: null,
              helper: true,
              traced: "yes" as never,
              d: "M0 0 L10 0 L10 10 Z",
            },
          },
        ]),
      /Whether the object outline was traced from a scan is true or false/,
    );
  });
});
