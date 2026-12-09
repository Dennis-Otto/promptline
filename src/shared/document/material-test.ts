/**
 * What the group of a material test keeps, so that the test is still known once it
 * is lasered: whether it is a grid of values or a kerf test, the material of the
 * user's library that it tests, and the kerf that each slot of a kerf test stands
 * for. A cell's values then become a preset of that material, and the slot that fits
 * its kerf.
 */
import {
  type DocumentMaterial,
  documentMaterialProblem,
  MAX_KERF,
} from "./model.ts";

/** A grid of values or a kerf test, and the material that it tests. */
export interface MaterialTest {
  readonly kind: "grid" | "kerf";
  /** The material of the user's library that it tests; none for a test of no material. */
  readonly material?: DocumentMaterial;
  /** The kerf in mm that each slot of a kerf test stands for, from the widest slot. */
  readonly kerfs?: readonly number[];
}

/** The most slots that a kerf test has. */
export const MAX_KERF_SLOTS = 20;

/** Why what a group keeps of a material test is wrong, or null where it is right. */
export function materialTestProblem(raw: unknown): string | null {
  const test = (raw ?? {}) as Record<string, unknown>;
  if (test.kind !== "grid" && test.kind !== "kerf") {
    return "it is a grid or a kerf test";
  }
  if (test.material !== undefined) {
    const wrong = documentMaterialProblem(test.material);
    if (wrong) {
      return `its material is wrong: ${wrong}`;
    }
  }
  const kerfs = test.kerfs;
  const right =
    test.kind === "grid"
      ? kerfs === undefined
      : Array.isArray(kerfs) &&
        kerfs.length >= 1 &&
        kerfs.length <= MAX_KERF_SLOTS &&
        kerfs.every(
          (kerf) => typeof kerf === "number" && kerf >= 0 && kerf <= MAX_KERF,
        );
  return right
    ? null
    : `a kerf test names the kerf of each of its 1 to ${MAX_KERF_SLOTS} slots, 0 to ${MAX_KERF} mm, and a grid none`;
}
