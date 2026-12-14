import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AskPicture } from "../src/main/geometry.ts";
import {
  KEPT_PHOTOS,
  NOTHING_SHOWN,
  PHOTO_MARGIN,
  PHOTO_QUALITY,
  type PhotoCodec,
  type PhotoImage,
  photoTrimmer,
  trimmedPictures,
} from "../src/main/picture-photo.ts";
import type { Bed, BedPhoto } from "../src/shared/document/bed.ts";
import {
  createDocument,
  type Document,
  plateCorner,
} from "../src/shared/document/model.ts";
import type { PictureView } from "../src/shared/geometry-request.ts";

/**
 * A picture of the fake codec: each pixel holds its own number, the column and the row
 * where it lay in the photo, so that a test sees which pixel of the photo lands where.
 */
interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly pixels: readonly (readonly [number, number])[];
}

/** The data URL of a picture of the fake codec, as JPEG or PNG. */
function urlOf(pixels: Pixels, type = "jpeg"): string {
  return `data:image/${type};base64,${Buffer.from(JSON.stringify(pixels)).toString("base64")}`;
}

/** The pixels of a data URL of the fake codec. */
function pixelsOf(url: string): Pixels {
  return JSON.parse(
    Buffer.from(url.slice(url.indexOf(",") + 1), "base64").toString(),
  ) as Pixels;
}

/** A photo of the fake codec of width × height pixels, each its column and row. */
function photoPixels(width: number, height: number): Pixels {
  return {
    width,
    height,
    pixels: Array.from({ length: width * height }, (_, at) => [
      at % width,
      Math.floor(at / width),
    ]),
  };
}

/**
 * A fake of nativeImage that cuts, makes smaller by the nearest pixel and encodes as
 * the JSON of its pixels; what it was asked, in order.
 */
function fakeCodec(): { codec: PhotoCodec; asked: string[] } {
  const asked: string[] = [];
  const image = (from: Pixels | null): PhotoImage => ({
    isEmpty: () => from === null,
    getSize: () => ({ width: from?.width ?? 0, height: from?.height ?? 0 }),
    crop: ({ x, y, width, height }) => {
      asked.push(`crop ${x},${y} ${width}×${height}`);
      const source = from as Pixels;
      return image({
        width,
        height,
        pixels: Array.from(
          { length: width * height },
          (_, at) =>
            source.pixels[
              (y + Math.floor(at / width)) * source.width + x + (at % width)
            ] as [number, number],
        ),
      });
    },
    resize: ({ width, height, quality }) => {
      asked.push(`resize ${width}×${height} ${quality}`);
      const source = from as Pixels;
      return image({
        width,
        height,
        pixels: Array.from({ length: width * height }, (_, at) => {
          const column = Math.floor(
            (((at % width) + 0.5) * source.width) / width,
          );
          const row = Math.floor(
            ((Math.floor(at / width) + 0.5) * source.height) / height,
          );
          return source.pixels[row * source.width + column] as [number, number];
        }),
      });
    },
    toJPEG: (quality) => {
      asked.push(`jpeg ${quality}`);
      return Buffer.from(JSON.stringify(from));
    },
    toPNG: () => {
      asked.push("png");
      return Buffer.from(JSON.stringify(from));
    },
  });
  return {
    asked,
    codec: {
      createFromDataURL: (url) => {
        asked.push("decode");
        try {
          return image(pixelsOf(url));
        } catch {
          return image(null);
        }
      },
    },
  };
}

/** The overview camera's photo, at 4 pixels per mm, over 100 × 50 mm from -10, -5 mm. */
const PHOTO: BedPhoto = {
  src: urlOf(photoPixels(400, 200)),
  x: -10,
  y: -5,
  width: 100,
  height: 50,
  taken: "2026-12-14T08:00:00.000Z",
  camera: "far",
  thickness: 3,
};

/** A document on an artboard of 80 × 40 mm with a bed, the photo unless another. */
function withBed(photo: BedPhoto | null = PHOTO, more: Partial<Bed> = {}) {
  return {
    ...createDocument({ width: 80, height: 40 }),
    bed: {
      shown: true,
      kept: false,
      zone: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
        ],
      ],
      ...(photo ? { photo } : {}),
      ...more,
    },
  } as Document;
}

const MATERIAL: PictureView = { bed: true };

/**
 * Each pixel of a part of the photo, at its middle in mm, lies over the pixel of the
 * photo that it came from: the part lies exactly where it lay.
 */
function liesWhereItLay(part: BedPhoto, photo: BedPhoto): void {
  const { width, height, pixels } = pixelsOf(part.src);
  const whole = pixelsOf(photo.src);
  pixels.forEach(([column, row], at) => {
    const x = part.x + (((at % width) + 0.5) * part.width) / width;
    const y = part.y + ((Math.floor(at / width) + 0.5) * part.height) / height;
    assert.deepEqual(
      [column, row],
      [
        Math.floor(((x - photo.x) * whole.width) / photo.width),
        Math.floor(((y - photo.y) * whole.height) / photo.height),
      ],
    );
  });
}

describe("the photo of the bed in a picture of the window", () => {
  it("sends no photo where the picture doesn't show the bed, the rest of the bed as it is", () => {
    const { codec, asked } = fakeCodec();
    const trim = photoTrimmer(codec);
    const document = withBed();
    for (const [look, view] of [
      [false, undefined],
      [false, {}],
      [false, { outline: true }],
      [false, { bed: false }],
      // Made of its material, the picture never shows the bed.
      [true, MATERIAL],
    ] as const) {
      const sent = trim(document, 96, look, view);
      assert.equal(sent.bed?.photo, undefined);
      assert.deepEqual(sent.bed?.zone, document.bed?.zone);
      assert.equal(sent.objects, document.objects);
    }
    assert.deepEqual(asked, []);
  });

  it("leaves a document without a photo as it is", () => {
    const trim = photoTrimmer(fakeCodec().codec);
    const bare = createDocument();
    assert.equal(trim(bare, 96, false, MATERIAL), bare);
    const unphotographed = withBed(null);
    assert.equal(trim(unphotographed, 96, false, MATERIAL), unphotographed);
  });

  it("cuts out the part that a region shows, made as fine as the picture, where it lay", () => {
    const { codec, asked } = fakeCodec();
    const region = { x: 20, y: 10, width: 30, height: 20 };
    // One pixel a mm, of a photo of four.
    const sent = trim1(codec, withBed(), 25.4, { ...MATERIAL, region });
    const part = sent.bed?.photo as BedPhoto;
    assert.ok(part.src.startsWith("data:image/jpeg;base64,"));
    // From 2 mm before the region, the margin of two pixels, less a pixel of the photo.
    assert.deepEqual(asked, [
      "decode",
      `crop ${(10 + 20 - PHOTO_MARGIN) * 4 - 1},${(5 + 10 - PHOTO_MARGIN) * 4 - 1} ${(30 + 2 * PHOTO_MARGIN) * 4 + 2}×${(20 + 2 * PHOTO_MARGIN) * 4 + 2}`,
      "resize 35×25 good",
      `jpeg ${PHOTO_QUALITY}`,
    ]);
    assert.ok(
      part.x <= region.x - PHOTO_MARGIN && part.y <= region.y - PHOTO_MARGIN,
    );
    assert.ok(
      part.x + part.width >= region.x + region.width + PHOTO_MARGIN &&
        part.y + part.height >= region.y + region.height + PHOTO_MARGIN,
    );
    liesWhereItLay(part, PHOTO);
    // What else the photo says stays.
    assert.equal(part.taken, PHOTO.taken);
    assert.equal(part.camera, "far");
    assert.deepEqual(sent.bed?.zone, withBed().bed?.zone);
  });

  it("keeps the photo's own pixels, as a PNG, where the picture shows it larger", () => {
    const { codec, asked } = fakeCodec();
    // Ten pixels a mm, of a photo of four, at the edge of the photo.
    const region = { x: -12, y: -7, width: 6, height: 4 };
    const part = trim1(codec, withBed(), 254, { ...MATERIAL, region }).bed
      ?.photo as BedPhoto;
    assert.ok(part.src.startsWith("data:image/png;base64,"));
    // From the photo's corner, as the region begins before it.
    assert.deepEqual(asked, ["decode", "crop 0,0 18×10", "png"]);
    assert.deepEqual(
      [part.x, part.y, part.width, part.height],
      [-10, -5, 4.5, 2.5],
    );
    liesWhereItLay(part, PHOTO);
  });

  it("cuts the part under the artboard where the picture shows it whole", () => {
    const { codec, asked } = fakeCodec();
    const part = trim1(codec, withBed(), 25.4, MATERIAL).bed?.photo as BedPhoto;
    assert.deepEqual(asked.slice(0, 3), [
      "decode",
      "crop 31,11 338×178",
      "resize 85×45 good",
    ]);
    liesWhereItLay(part, PHOTO);
  });

  it("sends the photo as it is where the picture shows all of it at its own density", () => {
    const { codec, asked } = fakeCodec();
    const document = withBed();
    const region = { x: -20, y: -10, width: 120, height: 70 };
    assert.equal(
      trim1(codec, document, 4 * 25.4, { ...MATERIAL, region }),
      document,
    );
    assert.deepEqual(asked, ["decode"]);
  });

  it("lays a photo of one pixel in its place where the region lies beside it", () => {
    const { codec, asked } = fakeCodec();
    const region = { x: 200, y: 0, width: 30, height: 30 };
    const part = trim1(codec, withBed(), 96, { ...MATERIAL, region }).bed
      ?.photo as BedPhoto;
    assert.deepEqual(part, { ...PHOTO, src: NOTHING_SHOWN });
    const above = { x: 0, y: -100, width: 30, height: 30 };
    assert.equal(
      trim1(codec, withBed(), 96, { ...MATERIAL, region: above }).bed?.photo
        ?.src,
      NOTHING_SHOWN,
    );
    assert.deepEqual(asked, []);
  });

  it("finds the photo under the plate that it belongs to", () => {
    const { codec } = fakeCodec();
    const document = { ...withBed(PHOTO, { plate: 1 }), plates: 2 };
    const [left, top] = plateCorner(document.artboard, 1);
    const region = { x: left + 20, y: top + 10, width: 30, height: 20 };
    const part = trim1(codec, document, 25.4, { ...MATERIAL, region }).bed
      ?.photo as BedPhoto;
    liesWhereItLay(part, PHOTO);
    // As on the first plate, from the photo's own corner.
    const first = trim1(codec, withBed(), 25.4, {
      ...MATERIAL,
      region: { x: 20, y: 10, width: 30, height: 20 },
    }).bed?.photo as BedPhoto;
    assert.deepEqual(
      [part.x, part.y, part.width, part.height],
      [first.x, first.y, first.width, first.height],
    );
  });

  it("decodes each photo once, keeping the last ones", () => {
    const { codec, asked } = fakeCodec();
    const trim = photoTrimmer(codec);
    const photos = Array.from({ length: KEPT_PHOTOS + 1 }, (_, at) => ({
      ...PHOTO,
      src: urlOf(photoPixels(400 + at, 200)),
    }));
    const look = (
      photo: BedPhoto,
      region: NonNullable<PictureView["region"]>,
    ) => trim(withBed(photo), 25.4, false, { ...MATERIAL, region });
    look(photos[0] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    look(photos[0] as BedPhoto, { x: 30, y: 10, width: 20, height: 20 });
    look(photos[1] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    look(photos[0] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    assert.equal(asked.filter((each) => each === "decode").length, 2);
    // A third pushes out the one decoded first.
    look(photos[2] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    look(photos[1] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    assert.equal(asked.filter((each) => each === "decode").length, 3);
    look(photos[0] as BedPhoto, { x: 0, y: 0, width: 10, height: 10 });
    assert.equal(asked.filter((each) => each === "decode").length, 4);
  });

  it("sends the photo whole where the codec can't read it, or where there is none", () => {
    const { codec, asked } = fakeCodec();
    const unreadable = withBed({
      ...PHOTO,
      src: "data:image/jpeg;base64,AAAA",
    });
    const trim = photoTrimmer(codec);
    assert.equal(trim(unreadable, 25.4, false, MATERIAL), unreadable);
    // Asked again, the codec isn't asked again.
    assert.equal(trim(unreadable, 25.4, false, MATERIAL), unreadable);
    assert.deepEqual(asked, ["decode"]);
    const document = withBed();
    assert.equal(photoTrimmer()(document, 25.4, false, MATERIAL), document);
    // Without a codec, a picture that doesn't show the photo still goes without it.
    assert.equal(
      photoTrimmer()(document, 25.4, false, undefined).bed?.photo,
      undefined,
    );
  });

  it("asks the window for pictures with the photo trimmed to each", async () => {
    const asked: [
      BedPhoto | undefined,
      number,
      boolean,
      PictureView | undefined,
    ][] = [];
    const ask: AskPicture = async (document, dpi, look, view) => {
      asked.push([document.bed?.photo, dpi, look as boolean, view]);
      return new Uint8Array([1]);
    };
    const picture = trimmedPictures(ask, photoTrimmer(fakeCodec().codec));
    const document = withBed();
    assert.deepEqual(await picture(document, 96), new Uint8Array([1]));
    await picture(document, 25.4, false, MATERIAL);
    await picture(document, 25.4, true, MATERIAL);
    assert.deepEqual(
      asked.map(([photo, ...rest]) => [photo === undefined, ...rest]),
      [
        [true, 96, false, undefined],
        [false, 25.4, false, MATERIAL],
        [true, 25.4, true, MATERIAL],
      ],
    );
    liesWhereItLay(asked[1]?.[0] as BedPhoto, PHOTO);
  });
});

/** The document as a trimmer of the codec sends it for a picture that isn't of the material's look. */
function trim1(
  codec: PhotoCodec,
  document: Document,
  dpi: number,
  view: PictureView,
): Document {
  return photoTrimmer(codec)(document, dpi, false, view);
}
