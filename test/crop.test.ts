import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { croppedPicture } from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { inspect } from "../src/renderer/inspector.ts";
import {
  backgroundEdit,
  cropArea,
  cropEdit,
  objectEdit,
} from "../src/shared/document/image.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
/** A picture of 20 × 10 mm at 5 and 7 mm on the artboard. */
const picture: Picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 5, 7],
  style: DEFAULT_STYLE,
  process: null,
  width: 20,
  height: 10,
  src: PIXEL,
};
const withPicture = (object: Picture = picture): Document =>
  apply(createDocument(), {
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object,
  }).document;

describe("a picture cut out", () => {
  it("stays where it was as its clear rim goes, turned too", () => {
    const turned = { ...picture, transform: [0, 1, -1, 0, 30, 0] } as Picture;
    const area = { x: 2, y: 3, width: 6, height: 4 };
    const CUT = "data:image/png;base64,Q1VU";
    for (const [edit, label] of [
      [backgroundEdit, "Remove the background of Photo"],
      [objectEdit, "Cut out an object of Photo"],
    ] as const) {
      const made = edit(withPicture(turned), "photo", CUT, null, area);
      assert.equal(made?.label, label);
      const after = applyAll(withPicture(turned), made?.operations ?? [])
        .document.objects.photo as Picture;
      assert.deepEqual([after.width, after.height, after.src], [6, 4, CUT]);
      // The corner of the area in the picture, where the picture has it on the artboard.
      assert.deepEqual(after.transform, [0, 1, -1, 0, 27, 2]);
    }
  });
});

describe("cropping a picture", () => {
  it("frames a part in the picture's own mm, kept within it", () => {
    assert.deepEqual(cropArea(picture, [10, 9], [7, 12]), {
      x: 2,
      y: 2,
      width: 3,
      height: 3,
    });
    // A drag beyond the picture keeps to it, and a turned picture is undone first.
    assert.deepEqual(cropArea(picture, [0, 0], [100, 100]), {
      x: 0,
      y: 0,
      width: 20,
      height: 10,
    });
    const turned = { ...picture, transform: [0, 1, -1, 0, 30, 0] } as Picture;
    assert.deepEqual(cropArea(turned, [30, 0], [25, 10]), {
      x: 0,
      y: 0,
      width: 10,
      height: 5,
    });
    // Too little left, or no inverse.
    assert.equal(cropArea(picture, [10, 9], [10.2, 12]), null);
    assert.equal(
      cropArea({ ...picture, transform: [0, 0, 0, 0, 0, 0] }, [0, 0], [1, 1]),
      null,
    );
  });

  it("keeps the part in its place as one step, engraved again where it was engraved", () => {
    const area = { x: 2, y: 3, width: 4, height: 5 };
    const edit = cropEdit(withPicture(), "photo", area, PIXEL, null);
    assert.equal(edit?.label, "Crop Photo");
    const after = applyAll(withPicture(), edit?.operations ?? []).document
      .objects.photo as Picture;
    assert.deepEqual(
      [after.width, after.height, after.transform[4], after.transform[5]],
      [4, 5, 7, 10],
    );
    assert.equal(after.raster, undefined);
    const engraved = withPicture({
      ...picture,
      raster: { mode: "atkinson" },
      original: PIXEL,
    });
    const again = applyAll(
      engraved,
      cropEdit(engraved, "photo", area, PIXEL, "data:image/png;base64,AQID")
        ?.operations ?? [],
    ).document.objects.photo as Picture;
    assert.equal(again.src, "data:image/png;base64,AQID");
    assert.equal(again.original, PIXEL);
    assert.deepEqual(again.raster, { mode: "atkinson" });
    assert.equal(cropEdit(engraved, "gone", area, PIXEL, null), null);
  });

  it("cuts the part out at the pixels of the picture", () => {
    const calls: string[] = [];
    const fake = (decodes: boolean, surfaces: boolean, encodes = true) =>
      ({
        Paint: class {
          setAntiAlias() {}
          delete() {}
        },
        XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
        MakeImageFromEncoded: () =>
          decodes
            ? { width: () => 200, height: () => 100, delete: () => {} }
            : null,
        MakeSurface: (width: number, height: number) => {
          calls.push(`surface ${width} ${height}`);
          return surfaces
            ? {
                getCanvas: () => ({
                  drawImageRect: (_image: unknown, from: number[]) =>
                    calls.push(`from ${from.join(",")}`),
                }),
                makeImageSnapshot: () => ({
                  encodeToBytes: () =>
                    encodes ? new Uint8Array([1, 2, 3]) : null,
                  delete: () => {},
                }),
                delete: () => {},
              }
            : null;
        },
      }) as unknown as Kit;
    const area = { x: 2, y: 3, width: 4, height: 5 };
    assert.equal(
      croppedPicture(fake(true, true), picture, area),
      "data:image/png;base64,AQID",
    );
    // Ten pixels a mm across and down.
    assert.deepEqual(calls, ["surface 40 50", "from 20,30,40,50"]);
    assert.equal(croppedPicture(fake(false, true), picture, area), null);
    assert.equal(croppedPicture(fake(true, false), picture, area), null);
    assert.equal(croppedPicture(fake(true, true, false), picture, area), null);
  });

  it("is a button of the inspector of a picture", () => {
    const bounds = () => [0, 0, 1, 1] as const;
    const inspection = inspect(withPicture(), ["photo"], bounds, "de");
    assert.ok(
      inspection.actions?.some(
        (action) => action.act === "crop" && action.label === "Zuschneiden",
      ),
    );
  });
});
