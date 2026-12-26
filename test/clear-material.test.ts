import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mayBeClear } from "../src/shared/document/clear-material.ts";

describe("a material that may be clear", () => {
  it("is acrylic or glass by its name, in English and German", () => {
    for (const name of [
      "Cast acrylic 3 mm",
      "Acrylglas gegossen 3 mm",
      "Plexiglas",
      "PMMA 5",
      "Trinkglas",
      "K9 crystal",
      "PETG clear",
      "PET klar 1 mm",
      "Folie, transparent",
    ]) {
      assert.equal(mayBeClear(name), true, name);
    }
  });

  it("is neither wood nor fibre in resin, nor a word that only holds one of them", () => {
    for (const name of [
      "Poplar plywood 3 mm",
      "Glasfaserplatte",
      "Glass fibre sheet",
      "Nuclear grey card",
      "",
      undefined,
    ]) {
      assert.equal(mayBeClear(name), false, `${name}`);
    }
  });
});
