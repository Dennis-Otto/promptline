import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Surface } from "../src/renderer/canvas/kit.ts";
import { type SurfaceKit, surfaces } from "../src/renderer/canvas/surface.ts";

type Named = HTMLCanvasElement & { name: string };
const canvas = (name = "page") =>
  ({ name, width: 0, height: 0 }) as unknown as Named;

/**
 * A fake of CanvasKit whose WebGL works, works on the CPU alone, as Chromium plays it
 * without a GPU, gives no handle, throws, or gives a handle whose context or surface
 * fails; it records what it makes, and on which canvas.
 */
type Webgl =
  "works" | "on the CPU" | "none" | "throws" | "no context" | "no surface";

function fakeKit(first: Webgl, software = true) {
  let webgl = first;
  const counts = { contexts: 0, surfaces: 0, surfacesDeleted: 0 };
  const drawnOn: string[] = [];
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
    GetWebGLContext: (_canvas, options) => {
      if (webgl === "throws") {
        throw new Error("failed to create webgl context: err 0");
      }
      // Chromium refuses a context without a GPU only where the page asks it to.
      const refused =
        webgl === "on the CPU" && options?.failIfMajorPerformanceCaveat;
      return webgl === "none" || refused ? 0 : 1;
    },
    MakeWebGLContext: () => {
      counts.contexts += 1;
      return webgl === "no context" ? null : { delete: () => {} };
    },
    MakeOnScreenGLSurface: (_context, width, height) => {
      counts.surfaces += 1;
      return webgl === "no surface" ? null : surface("webgl", width, height);
    },
    MakeSWCanvasSurface: (target) => {
      drawnOn.push((target as Named).name);
      return software ? surface("software") : null;
    },
    ColorSpace: { SRGB: "srgb" },
  };
  // WebGL as it works from now on, as for the CanvasKit made anew.
  const becomes = (next: Webgl) => {
    webgl = next;
  };
  return { kit, counts, drawnOn, becomes };
}

describe("the surface of the canvas", () => {
  it("draws with one context of WebGL and one surface, until the size changes", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas();
    const made = surfaces(kit, () => canvas("layer"));
    const first = made.surface(page, 800, 600);
    assert.equal(made.surface(page, 800, 600), first);
    assert.equal(made.surface(page, 800, 600), first);
    assert.deepEqual([page.width, page.height], [800, 600]);
    assert.equal(made.renderer, "webgl");
    assert.deepEqual(counts, { contexts: 1, surfaces: 1, surfacesDeleted: 0 });
    // A new size makes a new surface, with the same context.
    const resized = made.surface(page, 1024, 768);
    assert.notEqual(resized, first);
    assert.deepEqual([page.width, page.height], [1024, 768]);
    assert.deepEqual([counts.contexts, counts.surfacesDeleted], [1, 1]);
  });

  it("makes a new context and surface of the new CanvasKit, freeing nothing of the one before", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas();
    const made = surfaces(kit, () => canvas("layer"));
    const first = made.surface(page, 800, 600);
    made.renewed();
    const again = made.surface(page, 800, 600);
    assert.notEqual(again, first);
    assert.equal(made.renderer, "webgl");
    assert.deepEqual(counts, { contexts: 2, surfaces: 2, surfacesDeleted: 0 });
  });

  it("draws in software on a layer where the new CanvasKit can't draw with the context of WebGL", () => {
    for (const fails of ["no context", "no surface"] as const) {
      const { kit, drawnOn, becomes } = fakeKit("works");
      const page = canvas();
      const layer = canvas("layer");
      const made = surfaces(kit, () => layer);
      made.surface(page, 800, 600);
      becomes(fails);
      made.renewed();
      made.surface(page, 800, 600);
      assert.equal(made.renderer, "software");
      assert.deepEqual(drawnOn, ["layer"]);
      assert.deepEqual([layer.width, layer.height], [800, 600]);
      // A new size draws on the layer still.
      made.surface(page, 1024, 768);
      assert.deepEqual(drawnOn, ["layer", "layer"]);
    }
    // Where software fails as well, it says so.
    const { kit, becomes } = fakeKit("works", false);
    const made = surfaces(kit, () => canvas("layer"));
    made.surface(canvas(), 800, 600);
    becomes("no surface");
    made.renewed();
    assert.throws(
      () => made.surface(canvas(), 800, 600),
      /no software surface/,
    );
  });

  it("draws on in software on a layer once the system took WebGL away, at the size of the canvas", () => {
    const { kit, counts, drawnOn } = fakeKit("works");
    const page = canvas();
    const layer = canvas("layer");
    let layers = 0;
    const made = surfaces(kit, () => {
      layers += 1;
      return layer;
    });
    made.surface(page, 800, 600);
    made.lost();
    assert.equal(made.renderer, "software");
    made.surface(page, 800, 600);
    made.surface(page, 1024, 768);
    made.lost();
    assert.deepEqual(drawnOn, ["layer", "layer"]);
    assert.deepEqual([layer.width, layer.height], [1024, 768]);
    assert.deepEqual([page.width, page.height], [1024, 768]);
    // One layer, no new context, and nothing of the lost context deleted.
    assert.deepEqual(
      [layers, counts.contexts, counts.surfacesDeleted],
      [1, 1, 1],
    );
  });

  it("draws in software on the canvas itself where the system gives it no WebGL, or only one on the CPU", () => {
    for (const webgl of ["none", "throws", "on the CPU"] as const) {
      const { kit, counts, drawnOn } = fakeKit(webgl);
      const made = surfaces(kit, () => canvas("layer"));
      made.surface(canvas(), 640, 480);
      made.surface(canvas(), 320, 240);
      assert.equal(made.renderer, "software");
      assert.deepEqual(drawnOn, ["page", "page"]);
      assert.equal(counts.contexts, 0);
    }
  });

  it("draws in software on a layer where WebGL failed after it bound the canvas", () => {
    for (const webgl of ["none", "throws"] as const) {
      const { kit, drawnOn } = fakeKit(webgl);
      const layer = canvas("layer");
      const bound = Object.assign(canvas(), {
        getContext: (kind: string) => (kind === "2d" ? null : {}),
      });
      const made = surfaces(kit, () => layer);
      made.surface(bound, 640, 480);
      assert.equal(made.renderer, "software");
      assert.deepEqual(drawnOn, ["layer"]);
      assert.deepEqual([layer.width, layer.height], [640, 480]);
    }
    // A canvas that takes a context of 2D draws on itself.
    const { kit, drawnOn } = fakeKit("none");
    const free = Object.assign(canvas(), { getContext: () => ({}) });
    surfaces(kit, () => canvas("layer")).surface(free, 640, 480);
    assert.deepEqual(drawnOn, ["page"]);
  });

  it("draws in software on a layer where WebGL fails half-way, as where the system took it away a moment ago", () => {
    for (const webgl of ["no context", "no surface"] as const) {
      const { kit, drawnOn } = fakeKit(webgl);
      const layer = canvas("layer");
      let layers = 0;
      const made = surfaces(kit, () => {
        layers += 1;
        return layer;
      });
      made.surface(canvas(), 640, 480);
      assert.equal(made.renderer, "software");
      assert.deepEqual([layer.width, layer.height], [640, 480]);
      // The page hears of the loss after the drawing: it draws on on the same layer.
      made.lost();
      made.surface(canvas(), 320, 240);
      assert.deepEqual([drawnOn, layers], [["layer", "layer"], 1]);
    }
    // While the window changes its size, the context is gone at once.
    const { kit, drawnOn, becomes } = fakeKit("works");
    const made = surfaces(kit, () => canvas("layer"));
    made.surface(canvas(), 800, 600);
    becomes("no surface");
    made.surface(canvas(), 1024, 768);
    assert.equal(made.renderer, "software");
    assert.deepEqual(drawnOn, ["layer"]);
  });

  it("gives a canvas without any room a pixel, as CanvasKit makes no surface of none", () => {
    const { kit, counts } = fakeKit("works");
    const page = canvas();
    const made = surfaces(kit, () => canvas("layer"));
    const none = made.surface(page, 0, 0);
    assert.deepEqual([page.width, page.height], [1, 1]);
    assert.equal(made.surface(page, 0, 0), none);
    assert.equal(counts.surfaces, 1);
  });

  it("says why where there is no software surface", () => {
    assert.throws(
      () =>
        surfaces(fakeKit("none", false).kit, () => canvas("layer")).surface(
          canvas(),
          10,
          10,
        ),
      /no software surface/,
    );
  });
});
