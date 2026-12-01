import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KEPT_PATHS, keptPath } from "../src/renderer/canvas/draw.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";

/** A kit whose paths name their data, and which notes each parse and each delete. */
function pathKit() {
  const parsed: string[] = [];
  const freed: string[] = [];
  const kit = {
    Path: {
      MakeFromSVGString: (d: string) => {
        parsed.push(d);
        return d === "broken" ? null : { d, delete: () => freed.push(d) };
      },
    },
  } as unknown as Kit;
  return { kit, parsed, freed };
}

describe("the paths that the canvas keeps", () => {
  it("parses each path once while it is drawn, even one that doesn't parse", () => {
    const { kit, parsed } = pathKit();
    const first = keptPath(kit, "M0 0 L10 10");
    assert.equal(keptPath(kit, "M0 0 L10 10"), first);
    assert.equal(keptPath(kit, "broken"), null);
    assert.equal(keptPath(kit, "broken"), null);
    assert.deepEqual(parsed, ["M0 0 L10 10", "broken"]);
    // Another kit parses for itself.
    const other = pathKit();
    keptPath(other.kit, "M0 0 L10 10");
    assert.deepEqual(other.parsed, ["M0 0 L10 10"]);
  });

  it("lets the path drawn longest ago go, and frees it", () => {
    const { kit, freed } = pathKit();
    keptPath(kit, "M0 0");
    keptPath(kit, "broken");
    for (let at = 1; at < KEPT_PATHS; at += 1) {
      keptPath(kit, `M${at} 0`);
    }
    assert.deepEqual(freed, ["M0 0"]);
    // The one that doesn't parse has nothing to free.
    keptPath(kit, `M${KEPT_PATHS} 0`);
    assert.deepEqual(freed, ["M0 0"]);
  });
});
