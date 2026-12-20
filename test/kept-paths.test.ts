import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  KEPT_PATH_DATA,
  KEPT_PATHS,
  keptPath,
  pathBounds,
} from "../src/renderer/canvas/draw.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";

/** A kit whose paths name their data, and which notes each parse and each delete. */
function pathKit() {
  const parsed: string[] = [];
  const freed: string[] = [];
  const kit = {
    Path: {
      MakeFromSVGString: (d: string) => {
        parsed.push(d);
        return d === "broken"
          ? null
          : {
              d,
              computeTightBounds: () => new Float32Array([0, 0, d.length, 1]),
              delete: () => freed.push(d),
            };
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

  it("lets paths go once their data grows too long, however few they are", () => {
    const { kit, freed } = pathKit();
    // Paths of more than half the data kept, named by their first letters.
    const long = (name: string) =>
      `M${name}${"0".repeat(KEPT_PATH_DATA * 0.6)}`;
    keptPath(kit, long("a"));
    keptPath(kit, long("b"));
    keptPath(kit, "M2 2");
    keptPath(kit, long("c"));
    const names = () => freed.map((d) => d.slice(0, 2));
    // Each long one lets the one drawn longest ago go, until the data fits again.
    assert.deepEqual(names(), ["Ma", "Mb"]);
    // The last one stays, however long it is.
    const longest = long("d").repeat(2);
    keptPath(kit, longest);
    const kept = keptPath(kit, longest) as unknown as { d: string };
    assert.equal(kept.d.length, longest.length);
    assert.deepEqual(names(), ["Ma", "Mb", "M2", "Mc"]);
  });

  it("measures a path that it keeps without parsing it again, and keeps it", () => {
    const { kit, parsed, freed } = pathKit();
    keptPath(kit, "M0 0 L10 10");
    assert.deepEqual(pathBounds(kit, "M0 0 L10 10"), [0, 0, 11, 1]);
    assert.deepEqual(parsed, ["M0 0 L10 10"]);
    assert.deepEqual(freed, []);
    // A path measured first is kept for its drawing, which parses it no more.
    assert.deepEqual(pathBounds(kit, "M5 5"), [0, 0, 4, 1]);
    assert.equal(keptPath(kit, "M5 5"), keptPath(kit, "M5 5"));
    assert.deepEqual(parsed, ["M0 0 L10 10", "M5 5"]);
    assert.deepEqual(freed, []);
    // Data that doesn't parse measures as nothing, once.
    assert.equal(pathBounds(kit, "broken"), null);
    assert.equal(pathBounds(kit, "broken"), null);
    assert.deepEqual(parsed, ["M0 0 L10 10", "M5 5", "broken"]);
  });
});
