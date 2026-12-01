import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pictureOutline } from "../src/renderer/canvas/engrave.ts";
import type { Kit } from "../src/renderer/canvas/kit.ts";
import { inspect } from "../src/renderer/inspector.ts";
import { DEFAULT_STYLE, type Picture } from "../src/shared/document/model.ts";
import {
  loopsOf,
  maskOf,
  simplified,
  traceOutline,
  turning,
} from "../src/shared/document/trace.ts";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** Pixels in RGBA from rows of characters: # opaque black, . clear. */
function pixels(rows: readonly string[]): {
  rgba: Uint8Array;
  width: number;
  height: number;
} {
  const width = (rows[0] as string).length;
  const height = rows.length;
  const rgba = new Uint8Array(width * height * 4);
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      rgba.set(
        cell === "#" ? [0, 0, 0, 255] : [0, 0, 0, 0],
        (y * width + x) * 4,
      );
    });
  });
  return { rgba, width, height };
}

describe("the outline of what a picture shows", () => {
  it("takes what isn't clear, or without clear pixels what isn't white", () => {
    const { rgba, width, height } = pixels(["#."]);
    assert.deepEqual([...maskOf(rgba, width, height)], [1, 0]);
    const opaque = new Uint8Array([255, 255, 255, 255, 10, 10, 10, 255]);
    assert.deepEqual([...maskOf(opaque, 2, 1)], [0, 1]);
  });

  it("walks around each shape, outer loops one way and holes the other", () => {
    const one = pixels(["#"]);
    const [square] = loopsOf(maskOf(one.rgba, 1, 1), 1, 1);
    assert.deepEqual(square, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    assert.ok(turning(square ?? []) > 0);
    const ring = pixels(["###", "#.#", "###"]);
    const loops = loopsOf(maskOf(ring.rgba, 3, 3), 3, 3);
    assert.equal(loops.length, 2);
    assert.deepEqual(
      loops.map((loop) => Math.sign(turning(loop))).sort(),
      [-1, 1],
    );
    // Two pixels that touch at a corner make two loops.
    const corner = pixels(["#.", ".#"]);
    assert.equal(loopsOf(maskOf(corner.rgba, 2, 2), 2, 2).length, 2);
  });

  it("makes the steps of the pixels straight", () => {
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [2, 1],
          [2, 2],
        ],
        0.8,
      ),
      [
        [0, 0],
        [2, 2],
      ],
    );
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [5, 5],
          [10, 0],
        ],
        1,
      ),
      [
        [0, 0],
        [5, 5],
        [10, 0],
      ],
    );
    assert.deepEqual(
      simplified(
        [
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        1,
      ),
      [
        [0, 0],
        [0, 0],
      ],
    );
  });

  it("gives the outer outlines in mm where the picture lies, without its holes", () => {
    const ring = pixels(["####", "#..#", "#..#", "####"]);
    // Four pixels over 8 mm, moved by 10 and 20 mm.
    assert.equal(
      traceOutline(ring.rgba, 4, 4, 8, 8, [1, 0, 0, 1, 10, 20]),
      "M10 20 L18 20 L18 28 L10 28 Z",
    );
    const empty = pixels(["..", ".."]);
    assert.equal(traceOutline(empty.rgba, 2, 2, 2, 2), null);
  });
});

describe("the sticker contour of a picture", () => {
  function fakeKit(readable = true) {
    const calls: string[] = [];
    class Paint {
      setAntiAlias() {}
      delete() {}
    }
    const kit = {
      Paint,
      parseColorString: (color: string) => color,
      Color4f: (r: number, g: number, b: number, a: number) =>
        `rgba(${r},${g},${b},${a})`,
      XYWHRect: (x: number, y: number, w: number, h: number) => [x, y, w, h],
      ColorType: { RGBA_8888: "rgba" },
      AlphaType: { Unpremul: "unpremul" },
      ColorSpace: { SRGB: "srgb" },
      MakeImageFromEncoded: () =>
        readable ? { width: () => 1, height: () => 1, delete: () => {} } : null,
      MakeSurface: (width: number, height: number) => {
        calls.push(`surface ${width} ${height}`);
        return {
          getCanvas: () => ({
            clear: (color: string) => calls.push(`clear ${color}`),
            drawImageRect: () => {},
          }),
          // All of it shows, as an opaque picture would.
          makeImageSnapshot: () => ({
            readPixels: () => new Uint8Array(width * height * 4).fill(255),
            delete: () => {},
          }),
          delete: () => {},
        };
      },
    } as unknown as Kit;
    return { kit, calls };
  }
  const picture: Picture = {
    id: "photo",
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 5, 5],
    style: DEFAULT_STYLE,
    process: null,
    width: 2,
    height: 1,
    src: PIXEL,
  };

  it("traces the picture at 5 dots per mm on nothing, where it lies", () => {
    const fake = fakeKit();
    // Opaque white throughout: without a clear pixel, white shows nothing.
    assert.equal(pictureOutline(fake.kit, picture), null);
    assert.deepEqual(fake.calls, ["surface 10 5", "clear rgba(0,0,0,0)"]);
    assert.equal(pictureOutline(fakeKit(false).kit, picture), null);
    // A large one is traced at fewer dots.
    const large = fakeKit();
    pictureOutline(large.kit, { ...picture, width: 1000, height: 1000 });
    assert.deepEqual(large.calls[0], "surface 2000 2000");
  });

  it("has a contour in the inspector, as shapes do", () => {
    const document = {
      version: 1,
      units: "mm",
      artboard: { width: 100, height: 100 },
      layers: [
        {
          id: "l",
          name: "L",
          visible: true,
          locked: false,
          process: "none",
          objects: ["photo"],
        },
      ],
      objects: { photo: picture },
    } as never;
    assert.equal(
      inspect(document, ["photo"], () => [0, 0, 1, 1] as const).contour,
      "2",
    );
  });
});
