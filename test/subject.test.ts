import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Remade } from "../src/renderer/picture-work.ts";
import {
  type BackgroundWork,
  clearedBy,
  NOTHING_FOUND,
} from "../src/renderer/subject.ts";
import type { DepthLook } from "../src/shared/depth-look.ts";

const PLAIN: Remade = { src: "data:image/png;base64,plain", engraved: null };
const CUT: Remade = { src: "data:image/png;base64,cut", engraved: null };

/** The window's work, each part as given, and what it did and showed. */
function work(
  plain: Remade | null,
  mask: Float32Array | string,
  subject: Remade | null,
  kept: Remade | "clear" | null = null,
): { work: BackgroundWork; did: string[]; shown: DepthLook[] } {
  const did: string[] = [];
  const shown: DepthLook[] = [];
  return {
    did,
    shown,
    work: {
      kept: async () => {
        did.push("kept");
        return kept;
      },
      plain: async () => {
        did.push("plain");
        return plain;
      },
      mask: async () => {
        did.push("mask");
        return mask;
      },
      subject: async (given) => {
        did.push(`subject ${given.length}`);
        return subject;
      },
      shown: (look) => shown.push(look),
    },
  };
}

describe("a background removed in the window", () => {
  it("clears a plain one at once, and has ISNet cut the subject of any other out", async () => {
    const quick = work(PLAIN, Float32Array.of(1), CUT);
    assert.deepEqual(await clearedBy("auto", quick.work), {
      made: PLAIN,
      by: "plain",
    });
    assert.deepEqual(quick.did, ["kept", "plain"]);
    assert.deepEqual(quick.shown, []);
    const photo = work(null, Float32Array.of(1, 1), CUT);
    assert.deepEqual(await clearedBy("auto", photo.work), {
      made: CUT,
      by: "subject",
    });
    assert.deepEqual(photo.did, ["kept", "plain", "mask", "subject 2"]);
    assert.deepEqual(photo.shown, [{ kind: "cutout-done" }]);
  });

  it("does only what the method says", async () => {
    const plain = work(null, Float32Array.of(1), CUT);
    assert.equal(await clearedBy("plain", plain.work), null);
    assert.deepEqual(plain.did, ["plain"]);
    const cleared = work(PLAIN, Float32Array.of(1), CUT);
    assert.deepEqual(await clearedBy("plain", cleared.work), {
      made: PLAIN,
      by: "plain",
    });
    const subject = work(PLAIN, Float32Array.of(1), CUT);
    assert.deepEqual(await clearedBy("subject", subject.work), {
      made: CUT,
      by: "subject",
    });
    assert.deepEqual(subject.did, ["kept", "mask", "subject 1"]);
  });

  it("keeps a background that SAM or ISNet cleared already, and makes its silhouette of its own pixels", async () => {
    const clear = work(PLAIN, Float32Array.of(1), CUT, "clear");
    for (const method of ["auto", "subject"] as const) {
      assert.deepEqual(await clearedBy(method, clear.work), { kept: true });
    }
    assert.deepEqual(clear.did, ["kept", "kept"]);
    assert.deepEqual(clear.shown, []);
    const SILHOUETTE: Remade = {
      src: "data:image/png;base64,silhouette",
      engraved: null,
    };
    const silhouette = work(null, Float32Array.of(1), CUT, SILHOUETTE);
    assert.deepEqual(await clearedBy("subject", silhouette.work), {
      made: SILHOUETTE,
      by: "kept",
    });
    assert.deepEqual(silhouette.did, ["kept"]);
    // Plain asks only for the colour of the edge.
    const plain = work(null, Float32Array.of(1), CUT, "clear");
    assert.equal(await clearedBy("plain", plain.work), null);
    assert.deepEqual(plain.did, ["plain"]);
  });

  it("says why, here and above the canvas, where ISNet didn't come or found nothing", async () => {
    const missing = work(null, "ISNet didn't come: offline", CUT);
    assert.deepEqual(await clearedBy("auto", missing.work), {
      why: "ISNet didn't come: offline",
    });
    assert.deepEqual(missing.did, ["kept", "plain", "mask"]);
    assert.deepEqual(missing.shown, [
      { kind: "cutout-failed", why: "ISNet didn't come: offline" },
    ]);
    const nothing = work(null, Float32Array.of(0), null);
    assert.deepEqual(await clearedBy("subject", nothing.work), {
      why: NOTHING_FOUND,
    });
    assert.deepEqual(nothing.shown, [
      { kind: "cutout-failed", why: NOTHING_FOUND },
    ]);
  });
});
