/**
 * The points of a crystal as a PLY, the point cloud that xTool Studio's *Inner
 * engraving* imports as a *3D point cloud model*: x, y and z of each point in mm, in
 * text, as Studio's own examples are, or in binary for other software. The block lies
 * with its front face up, as the laser shines in through it: x runs to the right of
 * the front, y up it and z from the back face towards the front, so that the points
 * come out upright with "Keep size". Plain functions, for the thread of the work.
 */

/** How a PLY writes its numbers: as text, or as binary floats of 4 bytes, little-endian. */
export const PLY_FORMATS = ["ascii", "binary"] as const;

export type PlyFormat = (typeof PLY_FORMATS)[number];

/** The block that the points lie in, in mm, which the PLY names in a comment. */
export interface PlyBlock {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

const encoder = new TextEncoder();

/** The header of a PLY of `count` points. */
function header(count: number, format: PlyFormat, block: PlyBlock): string {
  return [
    "ply",
    format === "ascii" ? "format ascii 1.0" : "format binary_little_endian 1.0",
    "comment Promptline: points inside a crystal, in mm",
    `comment block ${block.width} x ${block.height} x ${block.depth} mm, front face up`,
    `element vertex ${count}`,
    "property float x",
    "property float y",
    "property float z",
    "end_header",
    "",
  ].join("\n");
}

/** Writes a number of mm with three decimals into bytes from `at`; the next free byte. */
function writeMm(bytes: Uint8Array, at: number, value: number): number {
  let thousandths = Math.round(value * 1000);
  let to = at;
  if (thousandths < 0) {
    bytes[to] = 45; // -
    to += 1;
    thousandths = -thousandths;
  }
  const whole = Math.floor(thousandths / 1000);
  const rest = thousandths - whole * 1000;
  const digits = String(whole);
  for (let index = 0; index < digits.length; index += 1) {
    bytes[to] = digits.charCodeAt(index);
    to += 1;
  }
  bytes[to] = 46; // .
  bytes[to + 1] = 48 + Math.floor(rest / 100);
  bytes[to + 2] = 48 + (Math.floor(rest / 10) % 10);
  bytes[to + 3] = 48 + (rest % 10);
  return to + 4;
}

/**
 * The PLY of points in mm of the block, from its left, its top and its front face, as
 * crystalPoints makes them: turned so that the block lies front face up.
 */
export function plyOf(
  points: Float32Array,
  count: number,
  block: PlyBlock,
  format: PlyFormat = "ascii",
): Uint8Array {
  const head = encoder.encode(header(count, format, block));
  if (format === "binary") {
    const bytes = new Uint8Array(head.length + count * 12);
    bytes.set(head);
    const view = new DataView(bytes.buffer, head.length);
    for (let at = 0; at < count; at += 1) {
      view.setFloat32(at * 12, points[at * 3] as number, true);
      view.setFloat32(
        at * 12 + 4,
        block.height - (points[at * 3 + 1] as number),
        true,
      );
      view.setFloat32(
        at * 12 + 8,
        block.depth - (points[at * 3 + 2] as number),
        true,
      );
    }
    return bytes;
  }
  // Each number at most 4 digits, a point and 3 decimals, and a sign.
  const bytes = new Uint8Array(head.length + count * 3 * 10);
  bytes.set(head);
  let to = head.length;
  for (let at = 0; at < count; at += 1) {
    to = writeMm(bytes, to, points[at * 3] as number);
    bytes[to] = 32;
    to = writeMm(bytes, to + 1, block.height - (points[at * 3 + 1] as number));
    bytes[to] = 32;
    to = writeMm(bytes, to + 1, block.depth - (points[at * 3 + 2] as number));
    bytes[to] = 10;
    to += 1;
  }
  return bytes.slice(0, to);
}
