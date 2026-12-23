// The materials that no laser may burn, by their names (unsafe-material.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { unsafeForLaser } from "../src/shared/document/unsafe-material.ts";

describe("a material that no laser may burn", () => {
  it("is known by its name, in English and in German, within a longer word too", () => {
    for (const name of [
      "PVC",
      "Hart-PVC 3 mm",
      "PVC-Folie",
      "uPVC sheet",
      "Forex 5 mm",
      "Vinyl",
      "Klebevinyl weiß",
      "Vinylfolie, matt",
      "Polyvinylchlorid",
      "ABS 2 mm",
      "PTFE",
      "Teflonfolie",
      "Polycarbonate 3 mm",
      "Polycarbonat klar",
      "Makrolon",
      "GFK-Platte",
      "Glasfaserplatte",
      "Fiberglass",
      "carbon fibre 1 mm",
      "Carbon-Fiber sheet",
      "FR4",
    ]) {
      assert.equal(unsafeForLaser(name), true, name);
    }
  });

  it("is none that only sounds like one, or says that it holds none", () => {
    for (const name of [
      "Birch plywood 3 mm",
      "Acrylglas gegossen 3 mm",
      "Carbon black acrylic",
      "Kunstleder",
      "Absolute black slate",
      "Papier, PVC-frei",
      "PVC free film",
      "Folie ohne PVC",
      "Vinylfrei",
      "Polyvinylalkohol",
      "",
    ]) {
      assert.equal(unsafeForLaser(name), false, name);
    }
    for (const { name } of MATERIALS) {
      assert.equal(unsafeForLaser(name.en) || unsafeForLaser(name.de), false);
    }
  });
});
