import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Surface } from "../src/renderer/canvas/kit.ts";
import { type SurfaceKit, surfaces } from "../src/renderer/canvas/surface.ts";

const canvas = () => ({ width: 0, height: 0 }) as unknown as HTMLCanvasElement;

/**
 * A fake of CanvasKit whose WebGL works, gives no handle, throws, or gives a handle
 * whose context or surface fails; it counts what it makes and deletes.
 */
function fakeKit(
  webgl: "works" | "none" | "throws" | "no context" | "no surface",
  software = true,
) {
  const counts = {
    contexts: 0,
    surfaces: 0,
    surfacesDeleted: 0,
    software: 0,
  };
  const surface = (kind: string, width = 0, height = 0) =>
    ({
      kind,
      width,
      height,
      delete: () => {
        counts.surfacesDeleted += 1;
      },
    }) as unknown as Surface;
  const kit: SurfaceKit = {
    GetWebGLContext: () => {
      if (webgl === "throws") {
        throw new Error("failed to create webgl context: err 0");
      }
      return webgl === "none" ? 0 : 1;
    },
    MakeWebGLContext: () => {
      counts.contexts += 1;
      return webgl === "no context" ? null : { delete: () => {} };
    },
    MakeOnScreenGLSurface: (_context, width, height) => {
      counts.surfaces += 1;
      return webgl === "no surface" ? null : surface("webgl", width, height);
    },
    MakeSWCanvasSurface: () => {
      counts.software += 1;
      return software ? surface("software") : null;
    },
    ColorSpace: { SRGB: "srgb" },
  };
  return { kit, counts };
}

describe("the surface of the canvas", () => {
  it("draws with one context of WebGL and one surface, until the size changes", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas();
    const made = surfaces(kit);
    const first = made.surface(page, 800, 600);
    assert.equal(made.surface(page, 800, 600), first);
    assert.equal(made.surface(page, 800, 600), first);
    assert.deepEqual([page.width, page.height], [800, 600]);
    assert.equal(made.renderer, "webgl");
    assert.deepEqual(counts, {
      contexts: 1,
      surfaces: 1,
      surfacesDeleted: 0,
      software: 0,
    });
    // A new size makes a new surface, with the same context.
    const resized = made.surface(page, 1024, 768);
    assert.notEqual(resized, first);
    assert.deepEqual([page.width, page.height], [1024, 768]);
    assert.deepEqual([counts.contexts, counts.surfacesDeleted], [1, 1]);
  });

  it("waits while the system has the context away, and makes it anew once it is back", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas();
    const made = surfaces(kit);
    made.surface(page, 800, 600);
    made.lost();
    // A context made on a lost one fails, so the canvas doesn't draw meanwhile.
    assert.equal(made.surface(page, 800, 600), null);
    assert.equal(made.surface(page, 1024, 768), null);
    assert.equal(counts.contexts, 1);
    made.restored();
    assert.ok(made.surface(page, 800, 600));
    assert.deepEqual([counts.contexts, counts.surfacesDeleted], [2, 0]);
  });

  it("draws in software where the system gives the canvas no WebGL, and stays there", () => {
    for (const webgl of ["none", "throws"] as const) {
      const { kit, counts } = fakeKit(webgl);
      const made = surfaces(kit);
      const page = canvas();
      made.surface(page, 640, 480);
      made.surface(page, 320, 240);
      assert.equal(made.renderer, "software");
      assert.deepEqual([counts.contexts, counts.software], [0, 2]);
    }
  });

  it("says why when WebGL fails half-way, or there is no software surface", () => {
    for (const webgl of ["no context", "no surface"] as const) {
      assert.throws(
        () => surfaces(fakeKit(webgl).kit).surface(canvas(), 10, 10),
        /context of WebGL, but CanvasKit could make no surface/,
      );
    }
    assert.throws(
      () => surfaces(fakeKit("none", false).kit).surface(canvas(), 10, 10),
      /no software surface/,
    );
  });
});
