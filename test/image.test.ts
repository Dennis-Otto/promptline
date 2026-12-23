import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { layerRows } from "../src/renderer/layers.ts";
import { boundsOf, hits } from "../src/renderer/tools/select.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { localBox } from "../src/shared/document/gradient.ts";
import {
  DEFAULT_DPI,
  dataUrlOf,
  needsWindow,
  pictureMm,
  pictureSize,
  startMm,
  turnedJpeg,
  upscaleEdit,
} from "../src/shared/document/image.ts";
import {
  checkObject,
  type Document,
  DocumentError,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

/** A PNG of a pixel, with its density in a pHYs chunk where given. */
function pngBytes(
  width: number,
  height: number,
  perMetre?: number,
): Uint8Array {
  const chunk = (type: string, data: number[]) => {
    const length = data.length;
    return [
      (length >>> 24) & 255,
      (length >>> 16) & 255,
      (length >>> 8) & 255,
      length & 255,
      ...type.split("").map((character) => character.charCodeAt(0)),
      ...data,
      0,
      0,
      0,
      0,
    ];
  };
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]),
    ...(perMetre === undefined
      ? []
      : chunk("pHYs", [...u32(perMetre), ...u32(perMetre), 1])),
    ...chunk("IDAT", [0]),
    ...chunk("IEND", []),
  ]);
}

/** A JPEG of the size, with a JFIF density where given. */
function jpegBytes(width: number, height: number, density?: [number, number]) {
  const jfif = density
    ? [
        0xff,
        0xe0,
        0,
        16,
        0x4a,
        0x46,
        0x49,
        0x46,
        0,
        1,
        1,
        density[0],
        0,
        density[1],
        0,
        density[1],
        0,
        0,
      ]
    : [];
  return new Uint8Array([
    0xff,
    0xd8,
    ...jfif,
    // A table of Huffman, which has no size, before the frame.
    0xff,
    0xc4,
    0,
    2,
    0xff,
    0xc0,
    0,
    11,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    3,
  ]);
}

const PIXEL = "data:image/png;base64,iVBORw0KGgo=";
const picture: Picture = {
  id: "photo",
  kind: "image",
  name: "Photo",
  transform: [1, 0, 0, 1, 10, 20],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 40,
  height: 30,
  src: PIXEL,
};
const withPicture = (document: Document = welcomeDocument()) =>
  applyAll(document, [
    { type: "add-object", layer: "engrave", index: 0, object: picture },
  ]).document;

describe("the size of a picture", () => {
  it("comes from the header of a PNG, at its density or at 96 dpi", () => {
    assert.deepEqual(pictureSize(pngBytes(300, 200)), {
      type: "png",
      width: 300,
      height: 200,
      dpi: [DEFAULT_DPI, DEFAULT_DPI],
    });
    // 11811 pixels per metre are 300 dpi: 300 pixels are an inch.
    const dense = pictureSize(pngBytes(300, 600, 11811));
    assert.equal(Math.round(dense?.dpi[0] ?? 0), 300);
    assert.deepEqual(pictureMm(dense ?? (null as never)), {
      width: 25.4,
      height: 50.8,
    });
    assert.equal(pictureSize(pngBytes(0, 10)), null);
  });

  it("comes from the frame of a JPEG, at its JFIF density in inches or centimetres", () => {
    assert.deepEqual(pictureSize(jpegBytes(640, 480)), {
      type: "jpeg",
      width: 640,
      height: 480,
      dpi: [96, 96],
    });
    assert.deepEqual(pictureSize(jpegBytes(10, 10, [1, 72]))?.dpi, [72, 72]);
    assert.deepEqual(
      pictureSize(jpegBytes(10, 10, [2, 100]))?.dpi.map(Math.round),
      [254, 254],
    );
    assert.equal(pictureSize(jpegBytes(0, 10)), null);
  });

  it("is unknown for anything else, and for a broken file", () => {
    assert.equal(pictureSize(new TextEncoder().encode("<svg/>")), null);
    assert.equal(pictureSize(new Uint8Array([0xff, 0xd8, 0x00])), null);
    assert.equal(pictureSize(new Uint8Array([0xff, 0xd8])), null);
    assert.equal(pictureSize(new Uint8Array([0xff, 0xd8, 0, 0, 0, 0])), null);
  });
});

describe("a JPEG that its Exif says to turn", () => {
  /** A JPEG whose Exif says an orientation after another field, written by MM or II. */
  const taken = (orientation: number, order: "MM" | "II", tag = 0x0112) => {
    const number = (value: number, size: number) => {
      const bytes = Array.from(
        { length: size },
        (_, at) => (value >> (8 * at)) & 255,
      );
      return order === "II" ? bytes : bytes.reverse();
    };
    const field = (id: number, value: number) => [
      ...number(id, 2),
      ...number(3, 2),
      ...number(1, 4),
      ...number(value, 2),
      0,
      0,
    ];
    const exif = [
      ...Buffer.from(`Exif\0\0${order}`, "latin1"),
      ...number(42, 2),
      ...number(8, 4),
      ...number(2, 2),
      ...field(0x0100, 640),
      ...field(tag, orientation),
    ];
    const [start, end, ...rest] = jpegBytes(640, 480, [1, 72]);
    return new Uint8Array([
      start as number,
      end as number,
      // An XMP packet goes by the same marker, and comes first here.
      ...[0xff, 0xe1, 0, 7, ...Buffer.from("http:")],
      ...[0xff, 0xe1, 0, exif.length + 2, ...exif],
      ...rest,
    ]);
  };

  it("is told whichever byte comes first, and goes through the window", () => {
    for (const order of ["MM", "II"] as const) {
      assert.equal(turnedJpeg(taken(6, order)), true, order);
      assert.equal(turnedJpeg(taken(3, order)), true, order);
      assert.equal(turnedJpeg(taken(1, order)), false, order);
      assert.equal(turnedJpeg(taken(9, order)), false, order);
      // Another field than the orientation.
      assert.equal(turnedJpeg(taken(6, order, 0x0110)), false, order);
      assert.equal(needsWindow(taken(8, order)), true, order);
    }
    // Its frame says the pixels as they are stored.
    assert.deepEqual(pictureSize(taken(6, "MM"))?.width, 640);
  });

  it("is no JPEG without Exif, nor another picture, nor a broken one", () => {
    assert.equal(needsWindow(jpegBytes(640, 480)), false);
    assert.equal(needsWindow(pngBytes(3, 2)), false);
    assert.equal(turnedJpeg(new Uint8Array()), false);
    const whole = taken(6, "II");
    for (let length = 0; length < 40; length += 1) {
      assert.equal(turnedJpeg(whole.slice(0, length)), false);
    }
    // After the start of its picture, nothing is a segment any more.
    assert.equal(
      turnedJpeg(
        new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, ...whole.slice(2)]),
      ),
      false,
    );
  });
});

describe("pictures in the document", () => {
  it("have a size and a data URL of PNG or JPEG", () => {
    const document = withPicture();
    assert.equal(document.objects.photo?.kind, "image");
    for (const broken of [
      { ...picture, width: 0 },
      { ...picture, src: "https://example.com/a.png" },
      { ...picture, src: "data:image/gif;base64,R0lG" },
    ]) {
      assert.throws(
        () =>
          applyAll(welcomeDocument(), [
            { type: "add-object", layer: "engrave", index: 0, object: broken },
          ]),
        DocumentError,
      );
    }
  });

  it("read the data URLs that a step leaves as they were not again", () => {
    // Its pixels, and those it is made from, each read once where they are the same.
    const made = { ...picture, original: PIXEL, unscaled: PIXEL };
    checkObject(made);
    // As a step that moves it checks it: what it was, checked before, isn't read again,
    // not even where it was never checked, as in this test.
    const unread = "data:image/png;base64,not read again";
    const before = { ...picture, src: unread, unscaled: unread };
    checkObject({ ...before, transform: [1, 0, 0, 1, 50, 20] }, before);
    // A data URL that the step changed is read, of a picture or of another object.
    assert.throws(
      () =>
        checkObject({ ...before, src: "data:image/gif;base64,R0lG" }, before),
      DocumentError,
    );
    assert.throws(
      () =>
        checkObject(
          before,
          welcomeDocument().objects[
            Object.keys(welcomeDocument().objects)[0] as string
          ],
        ),
      DocumentError,
    );
    // A step that moves a picture of megabytes reads none of them.
    const large = `data:image/jpeg;base64,${"A".repeat(4_000_000)}`;
    const placed = applyAll(welcomeDocument(), [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: { ...picture, src: large, original: large },
      },
    ]).document;
    const spent = cpuClock();
    for (let step = 0; step < 50; step += 1) {
      applyAll(placed, [
        {
          type: "update-object",
          id: "photo",
          patch: { transform: [1, 0, 0, 1, step, 0] },
        },
      ]);
    }
    assert.ok(spent() < 1000);
  });

  it("keep their bytes as a data URL in base64, of any length", () => {
    for (const length of [0, 1, 2, 3, 4, 5, 300]) {
      const bytes = Uint8Array.from({ length }, (_, at) => (at * 37) & 255);
      assert.equal(
        dataUrlOf(bytes, "image/png"),
        `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`,
      );
    }
  });

  it("are boxes from their corner for the selection, the check and the export", () => {
    const measure = () => null;
    assert.deepEqual(boundsOf(picture, measure), {
      x: 10,
      y: 20,
      width: 40,
      height: 30,
    });
    assert.equal(hits(picture, [30, 30], 0.5, measure), true);
    assert.equal(hits(picture, [5, 30], 0.5, measure), false);
    assert.deepEqual(boxOf(picture), { x: 10, y: 20, width: 40, height: 30 });
    assert.deepEqual(localBox(picture), [0, 0, 40, 30]);
    const { svg } = documentSvg(withPicture());
    assert.match(
      svg,
      /<image id="photo" data-name="Photo" transform="translate\(10 20\)" fill="none" stroke="none" width="40" height="30" preserveAspectRatio="none" href="data:image\/png;base64,iVBORw0KGgo="\/>/,
    );
  });

  it("scale in their size, and show place, size and angle, no colours", () => {
    const document = withPicture();
    const scaled = applyAll(
      document,
      transformEdit(
        document,
        ["photo"],
        [2, 0, 0, 1, 0, 0],
        "Scale",
        () => null,
      )?.operations ?? [],
    ).document;
    const photo = scaled.objects.photo as Picture;
    assert.deepEqual([photo.width, photo.height], [80, 30]);
    const inspection = inspect(document, ["photo"], () => null);
    assert.equal(inspection.detail, "Picture");
    assert.deepEqual(
      inspection.fields.map((each) => each.key),
      ["x", "y", "width", "height", "rotation"],
    );
    const wide = fieldEdit(document, ["photo"], "width", "50", () => null);
    assert.deepEqual(
      wide && typeof wide !== "string" ? wide.operations : null,
      [{ type: "update-object", id: "photo", patch: { width: 50 } }],
    );
    assert.match(layerRows(document), /data-object="photo"/);
  });
});

describe("a picture made larger and sharp", () => {
  const LARGER = "data:image/png;base64,TGFyZ2VyUGl4ZWxz";
  const ENGRAVED = "data:image/png;base64,RW5ncmF2ZWQ=";

  it("takes the larger pixels in its place, at its size in mm, as one step", () => {
    const document = withPicture();
    const step = upscaleEdit(document, "photo", LARGER, ENGRAVED);
    assert.deepEqual(step, {
      label: "Make Photo sharper",
      operations: [
        {
          type: "update-object",
          id: "photo",
          patch: { src: LARGER, original: undefined, raster: undefined },
        },
      ],
    });
    const sharp = applyAll(document, step?.operations ?? []).document.objects
      .photo as Picture;
    assert.equal(sharp.src, LARGER);
    assert.equal(sharp.original, undefined);
    assert.deepEqual([sharp.width, sharp.height], [40, 30]);
    assert.deepEqual(sharp.transform, picture.transform);
  });

  it("is engraved again where it was engraved, the larger pixels kept as it came", () => {
    const engraved = applyAll(welcomeDocument(), [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          ...picture,
          src: ENGRAVED,
          original: PIXEL,
          raster: { mode: "grey" },
        },
      },
    ]).document;
    const step = upscaleEdit(engraved, "photo", LARGER, ENGRAVED);
    assert.deepEqual(step?.operations, [
      {
        type: "update-object",
        id: "photo",
        patch: { src: ENGRAVED, original: LARGER, raster: { mode: "grey" } },
      },
    ]);
    const sharp = applyAll(engraved, step?.operations ?? []).document.objects
      .photo as Picture;
    assert.deepEqual(
      [sharp.src, sharp.original, sharp.raster],
      [ENGRAVED, LARGER, { mode: "grey" }],
    );
    // Where no engraving came of the larger pixels, they stand plain.
    assert.deepEqual(upscaleEdit(engraved, "photo", LARGER, null)?.operations, [
      {
        type: "update-object",
        id: "photo",
        patch: { src: LARGER, original: undefined, raster: undefined },
      },
    ]);
  });

  it("makes nothing of anything but a picture", () => {
    const document = withPicture();
    assert.equal(document.objects.frame?.kind, "rect");
    assert.equal(upscaleEdit(document, "frame", LARGER, null), null);
    assert.equal(upscaleEdit(document, "gone", LARGER, ENGRAVED), null);
  });

  it("comes in as large as it engraves sharply, and no larger than the artboard", () => {
    const bed = { width: 615, height: 320 };
    // A small photo of a screen's density: 1,600 pixels at 254 to the inch.
    assert.deepEqual(
      startMm({ type: "jpeg", width: 1600, height: 1200, dpi: [96, 96] }, bed),
      { width: 160, height: 120 },
    );
    // A photo of a phone, which would be 1.4 m wide by its 72 dpi.
    assert.deepEqual(
      startMm({ type: "jpeg", width: 8064, height: 6048, dpi: [72, 72] }, bed),
      { width: 426.67, height: 320 },
    );
    // A small one keeps its size, or as much of it as a hand holds: a logo of 400 pixels
    // would be 40 mm, one of 100 stays at its 26 mm.
    assert.deepEqual(
      startMm({ type: "png", width: 400, height: 200, dpi: [96, 96] }, bed),
      { width: 100, height: 50 },
    );
    assert.deepEqual(
      startMm({ type: "png", width: 100, height: 100, dpi: [96, 96] }, bed),
      { width: 26.46, height: 26.46 },
    );
    // A scan has the size of its sheet.
    assert.deepEqual(
      startMm({ type: "png", width: 1181, height: 591, dpi: [300, 300] }, bed),
      { width: 99.99, height: 50.04 },
    );
  });
});
