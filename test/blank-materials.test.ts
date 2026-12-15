/**
 * How exactly findBlanks follows a blank's outline on synthetic scans of the O1's board,
 * for each class of material: the night light's arch of each, rendered as the O1's
 * scans show them (blank-scenes.ts), its outline measured against the true one in mm.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findBlanks } from "../src/shared/camera/blank.ts";
import { boardColour } from "../src/shared/camera/board.ts";
import {
  arch,
  type MaterialKind,
  outlineError,
  renderScene,
  SCALE,
  TOP_INSET,
} from "./blank-scenes.ts";

/**
 * The error of each class's outline that the test holds it to, in mm, as the root of
 * its mean square and the largest: 0.1 and 0.2 mm on opaque material and clear acrylic
 * as the aim, a little more where the material itself hides its edge, as brushed metal
 * with streaks along it, and leather and film with their soft edges.
 */
const LIMITS: Readonly<Record<MaterialKind, readonly [number, number]>> = {
  wood: [0.05, 0.1],
  "white-card": [0.05, 0.2],
  "red-card": [0.05, 0.2],
  "blue-card": [0.05, 0.25],
  "black-card": [0.05, 0.2],
  "grey-card": [0.1, 0.4],
  metal: [0.12, 0.45],
  mirror: [0.05, 0.2],
  frosted: [0.05, 0.1],
  clear: [0.05, 0.2],
  glass: [0.05, 0.2],
  film: [0.1, 0.4],
  leather: [0.1, 0.45],
  cork: [0.05, 0.25],
  slate: [0.05, 0.2],
  printed: [0.05, 0.2],
};

describe("findBlanks on each material", () => {
  for (const [material, [rms, max]] of Object.entries(LIMITS) as [
    MaterialKind,
    readonly [number, number],
  ][]) {
    it(`follows an arch of ${material} within ${rms} mm`, () => {
      const shape = {
        outline: arch(16, 14, 44, 50, { width: 26, height: 5 }),
        holes: [],
      };
      const photo = renderScene({
        width: 76,
        height: 78,
        blanks: [{ shape, material }],
        seed: 5,
      });
      const { blanks } = findBlanks(photo, SCALE, {
        board: boardColour(photo, SCALE),
      });
      assert.equal(blanks.length, 1);
      const blank = blanks[0];
      assert.ok(blank);
      const error = outlineError(
        [shape.outline],
        blank.loops,
        TOP_INSET[material],
      );
      assert.ok(error.rms <= rms, `rms ${error.rms.toFixed(3)} mm`);
      assert.ok(error.max <= max, `max ${error.max.toFixed(3)} mm`);
    });
  }
});
