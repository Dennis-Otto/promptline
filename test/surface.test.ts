import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Surface } from "../src/renderer/canvas/kit.ts";
import { type SurfaceKit, surfaces } from "../src/renderer/canvas/surface.ts";

const canvas = {} as HTMLCanvasElement;
const surface = (name: string) => ({ name }) as unknown as Surface;

/** A fake of CanvasKit whose WebGL answers as the test says, and which counts its tries. */
function fakeKit(webgl: "works" | "null" | "throws", software = true) {
  const tries = { webgl: 0, software: 0 };
  const kit: SurfaceKit = {
    MakeWebGLCanvasSurface: () => {
      tries.webgl += 1;
      if (webgl === "throws") {
        throw new Error("failed to create webgl context: err 0");
      }
      return webgl === "works" ? surface("webgl") : null;
    },
    MakeSWCanvasSurface: () => {
      tries.software += 1;
      return software ? surface("software") : null;
    },
  };
  return { kit, tries };
}

describe("the surfaces of the canvas", () => {
  it("draw with WebGL where the system has it", () => {
    const { kit, tries } = fakeKit("works");
    const made = surfaces(kit);
    assert.deepEqual(made.make(canvas), surface("webgl"));
    assert.deepEqual(made.make(canvas), surface("webgl"));
    assert.equal(made.renderer, "webgl");
    assert.deepEqual(tries, { webgl: 2, software: 0 });
  });

  it("draw in software once WebGL fails or throws, and don't try WebGL again", () => {
    for (const webgl of ["null", "throws"] as const) {
      const { kit, tries } = fakeKit(webgl);
      const made = surfaces(kit);
      assert.deepEqual(made.make(canvas), surface("software"));
      assert.deepEqual(made.make(canvas), surface("software"));
      assert.equal(made.renderer, "software");
      assert.deepEqual(tries, { webgl: 1, software: 2 });
    }
  });

  it("say so when neither works", () => {
    const made = surfaces(fakeKit("null", false).kit);
    assert.throws(() => made.make(canvas), /neither a WebGL nor a software/);
  });
});
