import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Canvas, Kit, Surface } from "../src/renderer/canvas/kit.ts";
import {
  drawScene,
  PANELS_BUDGET,
  PANELS_GAP,
  PANELS_MOST,
  panelsDue,
  panelsWait,
  REST,
  Scenes,
  SLOW_DRAWING,
  sameView,
  shiftOf,
} from "../src/renderer/canvas/scene.ts";
import { toDocument } from "../src/renderer/canvas/view.ts";

/** A fake surface whose pictures say which they are and whether they were let go. */
function fakeSurface() {
  const pictures: { taken: number; deleted: boolean }[] = [];
  const surface = {
    makeImageSnapshot: () => {
      const picture = {
        taken: pictures.length,
        deleted: false,
        width: () => 400,
        height: () => 300,
        delete() {
          picture.deleted = true;
        },
      };
      pictures.push(picture);
      return picture;
    },
  } as unknown as Surface;
  return { surface, pictures };
}

/** A fake kit and canvas that record how a picture is drawn. */
function fakeKit(options: boolean) {
  const calls: string[] = [];
  const kit = {
    Paint: class {
      setAntiAlias() {}
      delete() {
        calls.push("paint.delete");
      }
    },
    parseColorString: (color: string) => color,
    XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
    ...(options
      ? {
          FilterMode: { Linear: "linear", Nearest: "nearest" },
          MipmapMode: { Linear: "mip-linear", None: "mip-none" },
        }
      : {}),
  } as unknown as Kit;
  const canvas = {
    clear: (color: string) => calls.push(`clear ${color}`),
    drawImageRect: (_image: unknown, from: number[], to: number[]) =>
      calls.push(`image ${from.join(",")} to ${to.join(",")}`),
    ...(options
      ? {
          drawImageRectOptions: (
            _image: unknown,
            from: number[],
            to: number[],
            filter: string,
            mipmap: string,
          ) =>
            calls.push(
              `image ${from.join(",")} to ${to.join(",")} ${filter} ${mipmap}`,
            ),
        }
      : {}),
  } as unknown as Canvas;
  return { kit, canvas, calls };
}

const VIEW = { scale: 2, offsetX: 10, offsetY: 20 };
const DRAWN = { objects: 3000, skipped: 0 };

describe("the picture of a slow drawing", () => {
  it("moves what one view drew to where another view shows it", () => {
    const zoomed = { scale: 6, offsetX: -50, offsetY: 4 };
    const [factor, , , , left, top] = shiftOf(VIEW, zoomed);
    // A point of the artboard lands where the new view shows it.
    const [x, y] = toDocument(VIEW, 110, 220);
    assert.deepEqual(
      [110 * factor + left, 220 * factor + top],
      [x * zoomed.scale + zoomed.offsetX, y * zoomed.scale + zoomed.offsetY],
    );
    assert.deepEqual(shiftOf(VIEW, VIEW), [1, 0, 0, 1, 0, 0]);
  });

  it("tells views apart by their place and size", () => {
    assert.equal(sameView(VIEW, { ...VIEW }), true);
    assert.equal(sameView(VIEW, { ...VIEW, scale: 3 }), false);
    assert.equal(sameView(VIEW, { ...VIEW, offsetX: 11 }), false);
    assert.equal(sameView(VIEW, { ...VIEW, offsetY: 21 }), false);
  });

  it("keeps a picture of a slow drawing only, and lets the old one go", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    const shows = ["document", "colours"];
    scenes.drew(surface, VIEW, DRAWN, shows, SLOW_DRAWING);
    assert.equal(pictures.length, 0);
    assert.equal(scenes.slow(), false);
    assert.equal(scenes.usable(surface, shows), null);
    scenes.drew(surface, VIEW, DRAWN, shows, SLOW_DRAWING + 1);
    assert.equal(scenes.slow(), true);
    const scene = scenes.usable(surface, [...shows]);
    assert.equal(scene?.image, pictures[0]);
    assert.deepEqual(scene?.drawn, DRAWN);
    // A newer drawing lets the picture go, and a quick one keeps none.
    scenes.drew(surface, VIEW, DRAWN, shows, 1);
    assert.equal(pictures[0]?.deleted, true);
    assert.equal(scenes.usable(surface, shows), null);
  });

  it("gives its picture only for what it shows, on its surface, and in its view where asked", () => {
    const scenes = new Scenes();
    const { surface } = fakeSurface();
    const other = fakeSurface().surface;
    const shows = ["document", "colours"];
    scenes.drew(surface, VIEW, DRAWN, shows, 50);
    assert.notEqual(scenes.usable(surface, shows), null);
    assert.equal(scenes.usable(other, shows), null);
    assert.equal(scenes.usable(surface, ["another", "colours"]), null);
    assert.equal(scenes.usable(surface, ["document"]), null);
    // As it was, only in the same view; scaled, in any.
    assert.notEqual(scenes.usable(surface, shows, { ...VIEW }), null);
    assert.equal(scenes.usable(surface, shows, { ...VIEW, scale: 4 }), null);
  });

  it("gives the picture of the last drawing on a surface, and lets it go alone", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    assert.equal(scenes.latest(surface), null);
    scenes.forgetLatest();
    scenes.drew(surface, VIEW, DRAWN, ["first"], 50, 1);
    scenes.drew(surface, VIEW, DRAWN, ["second"], 50, 2);
    scenes.drewUnder(surface, VIEW, DRAWN, ["under"]);
    assert.equal(scenes.latest(surface)?.image, pictures[1]);
    assert.equal(scenes.latest(fakeSurface().surface), null);
    scenes.forgetLatest();
    assert.deepEqual(
      pictures.map(({ deleted }) => deleted),
      [false, true, true],
    );
    assert.equal(scenes.latest(surface), null);
    // That of the tab before stays.
    assert.equal(scenes.usable(surface, ["first"])?.image, pictures[0]);
  });

  it("keeps the picture under a drag, until a drawing of the whole canvas", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    const rest = ["document", "view", "p1 p2"];
    assert.equal(scenes.under(surface, rest), null);
    const under = scenes.drewUnder(surface, VIEW, DRAWN, rest);
    assert.equal(scenes.under(surface, [...rest]), under);
    assert.equal(scenes.under(surface, ["document", "view", "p1"]), null);
    assert.equal(scenes.under(fakeSurface().surface, rest), null);
    // A drag of others takes a new picture and lets the old one go.
    const next = scenes.drewUnder(surface, VIEW, DRAWN, ["document", "p3"]);
    assert.equal(pictures[0]?.deleted, true);
    assert.equal(next.image, pictures[1]);
    scenes.drew(surface, VIEW, DRAWN, rest, 50);
    assert.equal(pictures[1]?.deleted, true);
    assert.equal(scenes.under(surface, ["document", "p3"]), null);
  });

  it("gives the picture before a step for the same view, and keeps the one drawn over it", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    const shows = ["document", "colours"];
    const stepped = ["stepped", "colours"];
    assert.equal(scenes.before(surface, stepped, VIEW), null);
    scenes.drew(surface, VIEW, DRAWN, shows, 50);
    const before = scenes.before(surface, stepped, { ...VIEW });
    assert.equal(before?.image, pictures[0]);
    // Not for the same document, another look, another view or another surface.
    assert.equal(scenes.before(surface, shows, VIEW), null);
    assert.equal(scenes.before(surface, ["stepped", "dark"], VIEW), null);
    assert.equal(scenes.before(surface, stepped, { ...VIEW, scale: 3 }), null);
    assert.equal(scenes.before(fakeSurface().surface, stepped, VIEW), null);
    // Drawn anew over it: the new picture stands for the step, as slow, the old goes,
    // and so does the picture under a drag.
    scenes.drewUnder(surface, VIEW, DRAWN, ["document", "p1"]);
    scenes.redrew(surface, stepped);
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [true, true, false],
    );
    assert.equal(scenes.usable(surface, stepped)?.image, pictures[2]);
    assert.deepEqual(scenes.usable(surface, stepped)?.drawn, DRAWN);
    assert.equal(scenes.under(surface, ["document", "p1"]), null);
    assert.equal(scenes.slow(), true);
    // A step that adds an object counts it.
    const more = { objects: DRAWN.objects + 1, skipped: DRAWN.skipped };
    scenes.redrew(surface, ["again", "colours"], more);
    assert.equal(pictures[2]?.deleted, true);
    assert.deepEqual(scenes.usable(surface, ["again", "colours"])?.drawn, more);
  });

  it("gives the picture of the drawing as a drag begins, where it shows the same", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    const shows = ["document", "colours"];
    assert.equal(scenes.shown(surface, shows, VIEW), null);
    scenes.drew(surface, VIEW, DRAWN, shows, 50);
    assert.equal(scenes.shown(surface, shows, { ...VIEW })?.image, pictures[0]);
    // Not of another document or look, in another view or on another surface.
    assert.equal(scenes.shown(surface, ["moved", "colours"], VIEW), null);
    assert.equal(scenes.shown(surface, ["document", "dark"], VIEW), null);
    assert.equal(scenes.shown(surface, shows, { ...VIEW, scale: 3 }), null);
    assert.equal(scenes.shown(fakeSurface().surface, shows, VIEW), null);
    // It stays the picture of the drawing; the picture under the drag comes beside it.
    scenes.drewUnder(surface, VIEW, DRAWN, ["document", "p1"]);
    assert.equal(scenes.shown(surface, shows, VIEW)?.image, pictures[0]);
    assert.equal(pictures[0]?.deleted, false);
  });

  it("keeps the picture of another tab while the tab shown draws documents of its own", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    scenes.drew(surface, VIEW, DRAWN, ["A", "colours"], 50, 1);
    // The project of tab 2 opens in parts: each part lets the one before go, not A.
    scenes.drew(surface, VIEW, DRAWN, ["B1", "colours"], 50, 2);
    scenes.drew(surface, VIEW, DRAWN, ["B2", "colours"], 50, 2);
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [false, true, false],
    );
    assert.equal(
      scenes.usable(surface, ["A", "colours"], VIEW)?.image,
      pictures[0],
    );
    assert.equal(scenes.usable(surface, ["B2", "colours"])?.image, pictures[2]);
  });

  it("lets the picture of another tab go and keeps the one shown, as pictures came", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    scenes.drew(surface, VIEW, DRAWN, ["A", "colours"], 50, 1);
    scenes.drew(surface, VIEW, DRAWN, ["B", "colours"], 50, 2);
    scenes.forgetOther();
    scenes.forgetOther();
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [true, false],
    );
    assert.equal(scenes.usable(surface, ["A", "colours"]), null);
    assert.equal(
      scenes.shown(surface, ["B", "colours"], VIEW)?.image,
      pictures[1],
    );
  });

  it("keeps the picture of another document, for a tab chosen again", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    scenes.drew(surface, VIEW, DRAWN, ["A", "colours"], 50);
    scenes.drew(surface, VIEW, DRAWN, ["B", "colours"], 50);
    assert.equal(pictures[0]?.deleted, false);
    assert.equal(
      scenes.usable(surface, ["B", "colours"]),
      scenes.usable(surface, ["B", "colours"]),
    );
    // A again: its picture, which takes the place of the one of B, and back; the
    // picture under a drag of B goes.
    const under = scenes.drewUnder(surface, VIEW, DRAWN, ["B", "p1"]);
    assert.equal(
      scenes.usable(surface, ["A", "colours"], VIEW)?.image,
      pictures[0],
    );
    assert.equal(scenes.slow(), true);
    assert.equal(scenes.under(surface, ["B", "p1"]), null);
    assert.equal(
      (under.image as unknown as { deleted: boolean }).deleted,
      true,
    );
    assert.equal(scenes.usable(surface, ["B", "colours"])?.image, pictures[1]);
    assert.equal(scenes.usable(surface, ["A", "colours"])?.image, pictures[0]);
    // Not in another view, nor of a third document.
    assert.equal(
      scenes.usable(surface, ["B", "colours"], { ...VIEW, scale: 5 }),
      null,
    );
    assert.equal(scenes.usable(surface, ["C", "colours"]), null);
    // A drawing of a third keeps the one before it, A, and lets B go; drawn again,
    // the third keeps A still.
    scenes.drew(surface, VIEW, DRAWN, ["C", "colours"], 50);
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [false, true, true, false],
    );
    scenes.drew(surface, VIEW, DRAWN, ["C", "colours"], 50);
    assert.equal(pictures[3]?.deleted, true);
    assert.equal(scenes.usable(surface, ["A", "colours"])?.image, pictures[0]);
    scenes.forget();
    assert.equal(
      pictures.every((picture) => picture.deleted),
      true,
    );
    scenes.drew(surface, VIEW, DRAWN, ["A", "colours"], 50);
    scenes.drew(surface, VIEW, DRAWN, ["B", "colours"], 50);
    scenes.drop();
    assert.equal(scenes.usable(surface, ["A", "colours"]), null);
  });

  it("lets every picture go when the surface goes", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    scenes.drew(surface, VIEW, DRAWN, [], 50);
    scenes.drewUnder(surface, VIEW, DRAWN, []);
    scenes.forget();
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [true, true],
    );
    assert.equal(scenes.usable(surface, []), null);
    assert.equal(scenes.under(surface, []), null);
    scenes.forget();
  });

  it("drops every picture without freeing it, as after CanvasKit was made anew", () => {
    const scenes = new Scenes();
    const { surface, pictures } = fakeSurface();
    scenes.drew(surface, VIEW, DRAWN, [], 50);
    scenes.drewUnder(surface, VIEW, DRAWN, []);
    scenes.drop();
    assert.deepEqual(
      pictures.map((picture) => picture.deleted),
      [false, false],
    );
    assert.equal(scenes.usable(surface, []), null);
    assert.equal(scenes.under(surface, []), null);
  });

  it("draws the picture scaled and moved, smoothly where CanvasKit can", () => {
    const { surface } = fakeSurface();
    const scenes = new Scenes();
    scenes.drew(surface, VIEW, DRAWN, [], 50);
    const scene = scenes.usable(surface, []);
    assert.ok(scene);
    const zoomed = { scale: 4, offsetX: 0, offsetY: 0 };
    const smooth = fakeKit(true);
    drawScene(smooth.kit, smooth.canvas, scene, zoomed, "#f1f3f5");
    assert.deepEqual(smooth.calls, [
      "clear #f1f3f5",
      "image 0,0,400,300 to -20,-40,800,600 linear mip-none",
      "paint.delete",
    ]);
    const plain = fakeKit(false);
    drawScene(plain.kit, plain.canvas, scene, VIEW, "#000000");
    assert.deepEqual(plain.calls, [
      "clear #000000",
      "image 0,0,400,300 to 0,0,400,300",
      "paint.delete",
    ]);
  });

  it("copies the picture in software where the view shows it as it was, else draws it", () => {
    const { surface } = fakeSurface();
    const scenes = new Scenes();
    scenes.drew(surface, VIEW, DRAWN, [], 50);
    const scene = scenes.usable(surface, []);
    assert.ok(scene);
    const zoomed = { ...VIEW, scale: 4 };
    const draw = (
      pixels: Uint8Array | null,
      view = VIEW,
      software = true,
      takes: boolean | null = true,
    ) => {
      const fake = fakeKit(false);
      Object.assign(fake.kit, {
        ColorType: { RGBA_8888: "rgba" },
        AlphaType: { Unpremul: "apart" },
        ColorSpace: { SRGB: "srgb" },
      });
      if (takes !== null) {
        Object.assign(fake.canvas, {
          writePixels: (bytes: Uint8Array, ...rest: unknown[]) => {
            fake.calls.push(`pixels ${bytes.length} ${rest.join(",")}`);
            return takes;
          },
        });
      }
      Object.assign(scene.image, { readPixels: () => pixels });
      drawScene(fake.kit, fake.canvas, scene, view, "#f1f3f5", null, software);
      return fake.calls;
    };
    const copied = "pixels 8 400,300,0,0,apart,rgba,srgb";
    assert.deepEqual(draw(new Uint8Array(8)), [copied]);
    const drawn = [
      "clear #f1f3f5",
      "image 0,0,400,300 to 0,0,400,300",
      "paint.delete",
    ];
    // With a graphics card, and where the pixels can't be read or put.
    assert.deepEqual(draw(new Uint8Array(8), VIEW, false), drawn);
    assert.deepEqual(draw(null), drawn);
    assert.deepEqual(draw(new Uint8Array(8), VIEW, true, false), [
      copied,
      ...drawn,
    ]);
    assert.deepEqual(draw(new Uint8Array(8), VIEW, true, null), drawn);
    // Scaled, it is drawn.
    assert.equal(draw(new Uint8Array(8), zoomed)[0], "clear #f1f3f5");
  });

  it("leaves the frame of the live video clear under the picture", () => {
    const { surface } = fakeSurface();
    const scenes = new Scenes();
    scenes.drew(surface, VIEW, DRAWN, [], 50);
    const scene = scenes.usable(surface, []);
    assert.ok(scene);
    const fake = fakeKit(false);
    const calls = fake.calls;
    Object.assign(fake.kit, {
      ClipOp: { Intersect: "intersect" },
      Color4f: (...parts: number[]) => parts.join(","),
    });
    Object.assign(fake.canvas, {
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      clipRect: (rect: number[], op: string) =>
        calls.push(`clip ${rect.join(",")} ${op}`),
    });
    drawScene(fake.kit, fake.canvas, scene, VIEW, "#f1f3f5", {
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    });
    assert.deepEqual(calls, [
      "clear #f1f3f5",
      "save",
      "clip 10,20,200,100 intersect",
      "clear 0,0,0,0",
      "restore",
      "image 0,0,400,300 to 0,0,400,300",
      "paint.delete",
    ]);
  });

  it("lets the panels follow each frame of a drag where they are quick, else now and then", () => {
    assert.equal(panelsDue(1000, 990, PANELS_BUDGET), true);
    assert.equal(panelsDue(1000, 990, PANELS_BUDGET + 1), false);
    assert.equal(panelsDue(1000, 1000 - PANELS_GAP, 80), true);
    assert.ok(REST > PANELS_GAP);
    // Those that take longer than the most follow once the drag ends, and look again
    // after a gap meanwhile.
    assert.equal(panelsDue(1000, 0, PANELS_MOST), true);
    assert.equal(panelsDue(1000, 0, PANELS_MOST + 1), false);
    assert.equal(panelsWait(1000, 960, 80), PANELS_GAP - 40);
    assert.equal(panelsWait(1000, 0, 80), 0);
    assert.equal(panelsWait(1000, 990, PANELS_MOST + 1), PANELS_GAP);
  });
});
