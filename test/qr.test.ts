import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gridOutline } from "../src/shared/document/module-outline.ts";
import { MAX_QR_TEXT, qrModules } from "../src/shared/document/qr.ts";
import { filledModules, outlinesOf, readQr } from "./code-raster.ts";

describe("the outlines of modules", () => {
  it("merge touching modules into one outline, clockwise on the screen", () => {
    assert.equal(
      gridOutline(
        [
          [true, true],
          [true, false],
        ],
        1,
      ),
      "M0 0 H2 V1 H1 V2 H0 Z",
    );
  });

  it("keep modules that touch at a corner alone apart, so that no outline crosses itself", () => {
    assert.equal(
      gridOutline(
        [
          [true, false],
          [false, true],
        ],
        1,
      ),
      "M0 0 H1 V1 H0 Z M1 1 H2 V2 H1 Z",
    );
  });

  it("draw the hole of a ring the other way round, so that it stays empty", () => {
    const ring = [
      [true, true, true],
      [true, false, true],
      [true, true, true],
    ];
    assert.equal(gridOutline(ring, 1), "M0 0 H3 V3 H0 Z M1 1 V2 H2 V1 Z");
    assert.deepEqual(filledModules(gridOutline(ring, 1), 3, 3, 1), ring);
  });

  it("scale by the size of a module and start where given", () => {
    assert.equal(
      gridOutline([[false, true]], 0.5, [-1, 2]),
      "M-0.5 2 H0 V2.5 H-0.5 Z",
    );
    assert.equal(gridOutline([[false]], 1), "");
    assert.equal(gridOutline([], 1), "");
  });
});

describe("QR codes", () => {
  it("read back as their text from their outlines, umlauts and emoji too, at each level", () => {
    for (const [text, level] of [
      ["https://example.com/Gruß", "M"],
      ["Hallo Ü€ 😀", "L"],
      ["PROMPTLINE 0123", "Q"],
      ["x", "H"],
    ] as const) {
      const modules = qrModules(text, level);
      assert.ok(modules);
      const d = gridOutline(modules, 25 / modules.length);
      const filled = filledModules(
        d,
        modules.length,
        modules.length,
        25 / modules.length,
      );
      assert.deepEqual(filled, modules);
      assert.equal(readQr(filled), text);
    }
  });

  it("take far fewer outlines than modules", () => {
    const modules = qrModules("https://example.com/Probe") as boolean[][];
    const dark = modules.flat().filter(Boolean).length;
    const outlines = outlinesOf(gridOutline(modules, 1)).length;
    assert.ok(outlines * 3 < dark, `${outlines} outlines of ${dark} modules`);
  });

  it("refuse an empty text, and one too long for the largest code", () => {
    assert.equal(qrModules(""), null);
    assert.equal(qrModules("x".repeat(MAX_QR_TEXT + 1)), null);
    // Within the limit of characters, but too much for the largest code at level H.
    assert.equal(qrModules("ü".repeat(MAX_QR_TEXT), "H"), null);
  });
});
