import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Surface } from "../src/renderer/canvas/kit.ts";
import { type SurfaceKit, surfaces } from "../src/renderer/canvas/surface.ts";

/** A canvas of the page or of the test of WebGL, with a name to tell them apart. */
const canvas = (name: string) =>
  ({ name, width: 0, height: 0 }) as unknown as HTMLCanvasElement & {
    name: string;
  };

/**
 * A fake of CanvasKit whose WebGL works, works only on the test canvas, gives no
 * handle or throws; it counts what it makes and deletes.
 */
function fakeKit(
  webgl: "works" | "probe only" | "none" | "throws",
  software = true,
) {
  const counts = {
    contexts: 0,
    contextsDeleted: 0,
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
    GetWebGLContext: (target) => {
      if (webgl === "throws") {
        throw new Error("failed to create webgl context: err 0");
      }
      const name = (target as unknown as { name: string }).name;
      return webgl === "works" || (webgl === "probe only" && name === "probe")
        ? 1
        : 0;
    },
    MakeWebGLContext: () => {
      counts.contexts += 1;
      return {
        delete: () => {
          counts.contextsDeleted += 1;
        },
      };
    },
    MakeOnScreenGLSurface: (_context, width, height) => {
      counts.surfaces += 1;
      return surface("webgl", width, height);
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
    const page = canvas("page");
    const made = surfaces(kit, () => canvas("probe"));
    const first = made.surface(page, 800, 600);
    assert.equal(made.surface(page, 800, 600), first);
    assert.equal(made.surface(page, 800, 600), first);
    assert.deepEqual([page.width, page.height], [800, 600]);
    assert.equal(made.renderer, "webgl");
    // The test canvas made one context and gave it back; the page keeps its own.
    assert.deepEqual(counts, {
      contexts: 2,
      contextsDeleted: 1,
      surfaces: 1,
      surfacesDeleted: 0,
      software: 0,
    });
    // A new size makes a new surface, with the same context.
    const resized = made.surface(page, 1024, 768);
    assert.notEqual(resized, first);
    assert.deepEqual([page.width, page.height], [1024, 768]);
    assert.equal(counts.contexts, 2);
    assert.equal(counts.surfacesDeleted, 1);
  });

  it("makes the context anew once the system took it away, without deleting the lost one", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas("page");
    const made = surfaces(kit, () => canvas("probe"));
    made.surface(page, 800, 600);
    made.lost();
    made.surface(page, 800, 600);
    assert.equal(counts.contexts, 3);
    assert.equal(counts.surfacesDeleted, 0);
  });

  it("draws in software where the test canvas finds no WebGL, and never binds the page to WebGL", () => {
    for (const webgl of ["none", "throws"] as const) {
      const { kit, counts } = fakeKit(webgl);
      const made = surfaces(kit, () => canvas("probe"));
      const page = canvas("page");
      made.surface(page, 640, 480);
      made.surface(page, 640, 480);
      assert.equal(made.renderer, "software");
      assert.deepEqual([counts.contexts, counts.software], [0, 1]);
    }
  });

  it("says why when the page has no WebGL after all, or no software surface", () => {
    const pageOnly = surfaces(fakeKit("probe only").kit, () => canvas("probe"));
    assert.throws(
      () => pageOnly.surface(canvas("page"), 10, 10),
      /WebGL worked on a test canvas, but not on the canvas of the page/,
    );
    const none = surfaces(fakeKit("none", false).kit, () => canvas("probe"));
    assert.equal(none.renderer, "webgl");
    assert.throws(
      () => none.surface(canvas("page"), 10, 10),
      /no software surface/,
    );
  });
});
