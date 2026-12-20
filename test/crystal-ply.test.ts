import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PLY_FORMATS, plyOf } from "../src/shared/crystal/ply.ts";

const block = { width: 20, height: 30, depth: 10 };

/** The lines of the header of a PLY, and the bytes after it. */
function split(bytes: Uint8Array): { header: string[]; body: Uint8Array } {
  const text = new TextDecoder("latin1").decode(bytes);
  const end = text.indexOf("end_header\n") + "end_header\n".length;
  return {
    header: text.slice(0, end).trim().split("\n"),
    body: bytes.subarray(end),
  };
}

describe("the PLY of the points of a crystal", () => {
  it("writes them as text by default, its header counting them and naming the block", () => {
    const points = new Float32Array([1.5, 2.25, 3, 4, 5, 6]);
    const { header, body } = split(plyOf(points, 2, block));
    assert.deepEqual(header, [
      "ply",
      "format ascii 1.0",
      "comment Promptline: points inside a crystal, in mm",
      "comment block 20 x 30 x 10 mm, front face up",
      "element vertex 2",
      "property float x",
      "property float y",
      "property float z",
      "end_header",
    ]);
    // Turned front face up: y runs up the front and z from the back face to the front.
    assert.equal(
      new TextDecoder().decode(body),
      "1.500 27.750 7.000\n4.000 25.000 4.000\n",
    );
  });

  it("writes only as many points as it counts, with three decimals and a sign below 0", () => {
    // A point beyond the bottom and the back of the block, and one past a thousand mm.
    const points = new Float32Array([
      0.0004, 30.5, 10.25, 1234.5678, 0, 0, 9, 9, 9,
    ]);
    const { header, body } = split(plyOf(points, 2, block, "ascii"));
    assert.equal(header[4], "element vertex 2");
    assert.equal(
      new TextDecoder().decode(body),
      "0.000 -0.500 -0.250\n1234.568 30.000 10.000\n",
    );
  });

  it("writes binary floats of 4 bytes, little-endian, for other software", () => {
    const points = new Float32Array([1.5, 2.25, 3, 4, 5, 6]);
    const bytes = plyOf(points, 2, block, "binary");
    const { header, body } = split(bytes);
    assert.equal(header[1], "format binary_little_endian 1.0");
    assert.equal(header[4], "element vertex 2");
    assert.equal(body.length, 2 * 12);
    const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
    const read = Array.from({ length: 6 }, (_, at) =>
      view.getFloat32(at * 4, true),
    );
    assert.deepEqual(read, [1.5, 27.75, 7, 4, 25, 4]);
  });

  it("writes a PLY of no points with its header alone", () => {
    for (const format of PLY_FORMATS) {
      const { header, body } = split(
        plyOf(new Float32Array(0), 0, block, format),
      );
      assert.equal(header[4], "element vertex 0");
      assert.equal(body.length, 0);
    }
  });
});
