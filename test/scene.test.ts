import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Canvas, Kit, Surface } from "../src/renderer/canvas/kit.ts";
import {
  drawScene,
  PANELS_BUDGET,
  PANELS_GAP,
  panelsDue,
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
  });
});
