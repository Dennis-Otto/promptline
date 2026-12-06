/**
 * The scans of the C1 on the artboard, prepared from what xTool Studio does and not yet
 * tested on a C1 (0231). The C1 keeps, among its calibration, an affine matrix from the
 * mat in mm to the pixels of its raw scan at 600 dpi; its inverse places the raw scan on
 * the mat in mm as it is, without a new picture. Where the matrix maps the other way, the
 * test on a C1 shows it at once: the scan then lies far off the mat.
 */

/** The rows of an affine matrix: x' = a x + b y + c, y' = d x + e y + f. */
export type Affine = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
];

/** A mat of 12 inches, which a scan made straight covers, in mm. */
export const C1_MAT = { width: 304.8, height: 304.8 } as const;

/** The inverse of an affine matrix, or null for one that flattens the plane. */
export function inverted(matrix: Affine): Affine | null {
  const [[a, b, c], [d, e, f]] = matrix;
  const determinant = a * e - b * d;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    return null;
  }
  return [
    [e / determinant, -b / determinant, (b * f - c * e) / determinant],
    [-d / determinant, a / determinant, (c * d - a * f) / determinant],
  ];
}

/** The matrix of the calibration of the C1 at a resolution, where it has one. */
export function c1Affine(calibration: unknown, dpi = "600"): Affine | null {
  const entry =
    typeof calibration === "object" && calibration !== null
      ? (calibration as Record<string, unknown>)[dpi]
      : undefined;
  const rows =
    typeof entry === "object" && entry !== null
      ? (entry as Record<string, unknown>).affine_matrix
      : undefined;
  if (!Array.isArray(rows) || rows.length < 2) {
    return null;
  }
  const row = (at: number) => {
    const values = rows[at];
    return Array.isArray(values) &&
      values.length >= 3 &&
      values.slice(0, 3).every((value) => Number.isFinite(value))
      ? ([values[0], values[1], values[2]] as [number, number, number])
      : null;
  };
  const first = row(0);
  const second = row(1);
  return first && second ? [first, second] : null;
}

/**
 * The transform of SVG, `matrix(a b c d e f)`, that draws the raw scan of the C1 on the
 * mat in mm, from the matrix of its calibration; null where that can't be.
 */
export function scanTransform(
  affine: Affine,
): readonly [number, number, number, number, number, number] | null {
  const back = inverted(affine);
  if (!back) {
    return null;
  }
  const [[a, b, c], [d, e, f]] = back;
  return [a, d, b, e, c, f];
}
