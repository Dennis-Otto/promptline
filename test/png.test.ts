import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzlibSync } from "fflate";
import { pictureSize } from "../src/shared/document/image.ts";
import { dataUrlOf, pngOfPixels } from "../src/shared/document/png.ts";

/** The chunks of a PNG by their types, with their data. */
function chunks(png: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const found = new Map<string, Uint8Array>();
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    found.set(type, png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return found;
}

describe("pictures written as PNG", () => {
  it("writes opaque pixels as RGB and others as RGBA, row by row", () => {
    const opaque = pngOfPixels(
      Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]),
      2,
      1,
    );
    const size = pictureSize(opaque);
    assert.deepEqual([size?.type, size?.width, size?.height], ["png", 2, 1]);
    const rgb = chunks(opaque);
    assert.equal(rgb.get("IHDR")?.[9], 2);
    assert.deepEqual(
      Array.from(unzlibSync(rgb.get("IDAT") as Uint8Array)),
      [0, 255, 0, 0, 0, 0, 255],
    );
    const clear = chunks(
      pngOfPixels(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]), 1, 2),
    );
    assert.equal(clear.get("IHDR")?.[9], 6);
    assert.deepEqual(
      Array.from(unzlibSync(clear.get("IDAT") as Uint8Array)),
      [0, 1, 2, 3, 4, 0, 5, 6, 7, 8],
    );
    assert.ok(clear.has("IEND"));
  });

  it("writes bytes as a data URL in base64 of any length", () => {
    for (const length of [0, 1, 2, 3, 4, 5, 300]) {
      const bytes = Uint8Array.from({ length }, (_, at) => (at * 37) & 255);
      assert.equal(
        dataUrlOf(bytes, "image/png"),
        `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`,
      );
    }
  });
});
