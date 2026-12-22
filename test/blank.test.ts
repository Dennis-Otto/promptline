/**
 * findBlanks on synthetic scans of the O1's board: shapes of lines, arcs and free
 * curves, holes, pieces that touch, the bare board, the user's click, and the stages
 * that it tells as it goes.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type BlankStage, findBlanks } from "../src/shared/camera/blank.ts";
import { boardColour } from "../src/shared/camera/board.ts";
import {
  arch,
  blob,
  circle,
  type MaterialKind,
  outlineError,
  renderScene,
  roundedRect,
  SCALE,
  type Shape,
} from "./blank-scenes.ts";

/** The blanks found on a scene of some shapes of a material, and the scene's photo. */
function found(
  shapes: readonly Shape[],
  material: MaterialKind,
  options: { point?: readonly [number, number]; size?: number } = {},
) {
  const size = options.size ?? 76;
  const photo = renderScene({
    width: size,
    height: size,
    blanks: shapes.map((shape) => ({ shape, material })),
    seed: 5,
  });
  const stages: BlankStage[] = [];
  let time = 0;
  const result = findBlanks(photo, SCALE, {
    board: boardColour(photo, SCALE),
    point: options.point,
    progress: (stage) => stages.push(stage),
    now: () => {
      time += 1;
      return time;
    },
  });
  return { ...result, stages };
}

/** Each blank's parts, by the first letter of their kinds. */
const kinds = (blank: {
  readonly parts: readonly (readonly { kind: string }[])[];
}) => blank.parts.map((loop) => loop.map((part) => part.kind[0]).join(""));

describe("findBlanks", () => {
  it("follows a rounded rectangle of clear acrylic with a hole in it", () => {
    const shape = {
      outline: roundedRect(14, 20, 48, 34, 5),
      holes: [circle(26, 37, 3.5)],
    };
    const { blanks, stages, times } = found([shape], "clear");
    assert.equal(blanks.length, 1);
    const blank = blanks[0];
    assert.ok(blank);
    assert.equal(blank.loops.length, 2);
    const error = outlineError([shape.outline, ...shape.holes], blank.loops);
    assert.ok(error.rms <= 0.1, `rms ${error.rms}`);
    assert.ok(error.max <= 0.3, `max ${error.max}`);
    // The hole is a whole circle.
    assert.equal(kinds(blank)[1], "a");
    assert.ok(blank.sure);
    assert.ok(
      Math.abs(
        blank.area - (48 * 34 - (4 - Math.PI) * 25 - Math.PI * 3.5 ** 2),
      ) < 5,
    );
    assert.deepEqual(
      stages.map((stage) => stage.stage),
      ["rough", "rim", "fitted"],
    );
    assert.deepEqual(times, { rough: 1, rim: 1, fit: 1, total: 3 });
  });

  it("sees the board through a hole in red card, whose rim is no step of grey", () => {
    const shape = {
      outline: roundedRect(14, 20, 48, 34, 5),
      holes: [circle(38, 37, 6)],
    };
    const { blanks } = found([shape], "red-card");
    const blank = blanks[0];
    assert.ok(blank);
    assert.equal(blank.loops.length, 2);
    const error = outlineError([shape.outline, ...shape.holes], blank.loops);
    assert.ok(error.rms <= 0.1, `rms ${error.rms}`);
  });

  it("fits a disc of glass as one circle", () => {
    const shape = { outline: circle(38, 38, 22), holes: [] };
    const { blanks } = found([shape], "glass");
    const blank = blanks[0];
    assert.ok(blank);
    assert.deepEqual(kinds(blank), ["a"]);
    const part = blank.parts[0]?.[0];
    assert.ok(part?.kind === "arc");
    assert.ok(Math.abs(part.radius - 22) < 0.15);
    assert.match(blank.d, /^M[^M]+A[^M]+A[^M]+Z$/);
  });

  it("follows a free form of mirror acrylic", () => {
    const shape = {
      outline: blob(38, 38, 19, [
        [3, 2.4, 0.4],
        [5, 1.2, 1.1],
        [2, 1.5, 2],
      ]),
      holes: [],
    };
    const { blanks } = found([shape], "mirror");
    const blank = blanks[0];
    assert.ok(blank);
    const error = outlineError([shape.outline], blank.loops);
    assert.ok(error.rms <= 0.25, `rms ${error.rms}`);
    assert.ok(error.max <= 1.5, `max ${error.max}`);
  });

  it("tells pieces of wood apart that a thin gap parts", () => {
    const shapes = [
      { outline: roundedRect(8, 16, 28, 40, 0), holes: [] },
      { outline: roundedRect(36.4, 16, 30, 40, 0), holes: [] },
    ];
    const { blanks } = found(shapes, "wood");
    assert.equal(blanks.length, 2);
  });

  it("keeps a blank as long as the board apart from the board's print beyond it", () => {
    // All along its left edge the columns lie in its shadow, no stripe of the scanner,
    // which would reach up to the letters that the board has printed above it.
    const shape = { outline: roundedRect(15, 15, 85, 90, 3), holes: [] };
    const photo = renderScene({
      width: 115,
      height: 115,
      blanks: [{ shape, material: "wood" }],
      seed: 3,
      quality: 0,
      stripes: 1,
      noise: 1,
    });
    const { blanks } = findBlanks(photo, SCALE, {
      board: boardColour(photo, SCALE),
    });
    assert.equal(blanks.length, 1);
    const [blank] = blanks as [(typeof blanks)[number]];
    const { x, y, width, height } = blank.box;
    assert.deepEqual(
      [x, y, width, height].map((mm) => Math.round(mm * 10) / 10),
      [15, 15, 85, 90],
    );
    assert.deepEqual(kinds(blank), ["lalalala"]);
    assert.equal(blank.sure, true);
  });

  it("finds nothing on the bare board", () => {
    const { blanks, stages } = found([], "wood", { size: 50 });
    assert.deepEqual(blanks, []);
    assert.equal(stages.length, 2);
  });

  it("finds a blank on a scan that shows nothing round it, by the board's colour given", () => {
    // A margin of 14 mm without picture all round: no ring of the board to measure.
    const shape = {
      outline: arch(20, 20, 22, 22, { width: 14, height: 4 }),
      holes: [],
    };
    const photo = renderScene({
      width: 62,
      height: 62,
      blanks: [{ shape, material: "wood" }],
      seed: 3,
    });
    const data = new Uint8ClampedArray(photo.data);
    for (let y = 0; y < photo.height; y += 1) {
      for (let x = 0; x < photo.width; x += 1) {
        const margin = Math.min(
          x,
          y,
          photo.width - 1 - x,
          photo.height - 1 - y,
        );
        if (margin < 14 * SCALE) {
          data.set([0, 0, 0, 0], (y * photo.width + x) * 4);
        }
      }
    }
    const { blanks } = findBlanks({ ...photo, data }, SCALE, {
      board: [84, 84, 84],
    });
    assert.equal(blanks.length, 1);
    const error = outlineError([shape.outline], blanks[0]?.loops ?? []);
    assert.ok(error.rms <= 0.05, `${error.rms}`);
  });

  it("finds by a click a clear blank whose rim shows faintly, which the whole search misses", () => {
    // The clear blank's rim at a third of its contrast over the same board.
    const shape = { outline: roundedRect(14, 20, 48, 34, 5), holes: [] };
    const scene = { width: 76, height: 76, seed: 5 };
    const photo = renderScene({
      ...scene,
      blanks: [{ shape, material: "clear" }],
    });
    const bare = renderScene({ ...scene, blanks: [] });
    const data = Uint8ClampedArray.from(
      photo.data,
      (value, at) =>
        (bare.data[at] as number) + 0.35 * (value - (bare.data[at] as number)),
    );
    const faint = { ...photo, data };
    const board = [84, 84, 84] as const;
    assert.deepEqual(findBlanks(faint, SCALE, { board }).blanks, []);
    const { blanks } = findBlanks(faint, SCALE, { board, point: [40, 30] });
    assert.equal(blanks.length, 1);
    const { box, loops } = blanks[0] as (typeof blanks)[number];
    assert.ok(Math.abs(box.x - 14) < 0.2 && Math.abs(box.width - 48) < 0.3);
    const { rms } = outlineError([shape.outline], loops);
    assert.ok(rms < 0.3, `${rms}`);
  });

  it("leaves out a patch that shows no rim anywhere", () => {
    // A light disc that fades into the board over 16 mm, with no edge to follow.
    const [width, height] = [600, 600];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const r = Math.hypot(x - 300, y - 300) / 10;
        const value = 84 + 70 * Math.min(1, Math.max(0, (22 - r) / 16));
        data.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
    const stages: string[] = [];
    const { blanks } = findBlanks({ data, width, height }, SCALE, {
      board: [84, 84, 84],
      progress: (stage) => stages.push(stage.stage),
    });
    assert.deepEqual(blanks, []);
    assert.deepEqual(stages, ["rough", "rim", "fitted"]);
  });

  it("tells three coasters in a row apart, of slate or clear acrylic, that cover most of the board", () => {
    // Each row takes in more of the coasters than of the board, whose greys lie near it,
    // their rims have gaps, and they lie on most of the ring where the board is measured.
    for (const material of ["slate", "clear"] as const) {
      const shapes = [26, 71, 116].map((x) => ({
        outline: circle(x, 34, 20),
        holes: [],
      }));
      const photo = renderScene({
        width: 142,
        height: 60,
        blanks: shapes.map((shape) => ({ shape, material })),
        seed: 3,
      });
      const { blanks } = findBlanks(photo, SCALE, {
        board: boardColour(photo, SCALE),
      });
      assert.equal(blanks.length, 3, material);
      for (const { loops, box } of blanks) {
        const shape = shapes.find(
          ({ outline }) =>
            Math.abs(Math.min(...outline.map(([x]) => x)) - box.x) < 1,
        );
        assert.ok(shape, `${material} at ${box.x}`);
        const { rms, max } = outlineError([shape.outline], loops);
        assert.ok(rms < 0.1 && max < 0.6, `${material}: ${rms}, ${max}`);
      }
    }
  });

  it("knows the bare board where coasters lie nearly out to its edges", () => {
    // They cover more than half of the ring where the board is measured. The first lies
    // on the board's own print, which its outline takes in.
    const outlines = [26, 71, 116].map((x) => circle(x, 26, 20));
    const photo = renderScene({
      width: 142,
      height: 52,
      blanks: outlines.map((outline) => ({
        shape: { outline, holes: [] },
        material: "slate",
      })),
      seed: 3,
    });
    const { blanks } = findBlanks(photo, SCALE, {
      board: boardColour(photo, SCALE),
    });
    const byLeft = [...blanks].sort((one, two) => one.box.x - two.box.x);
    assert.equal(byLeft.length, 3);
    for (const at of [1, 2]) {
      const { max } = outlineError(
        [outlines[at] as (typeof outlines)[number]],
        (byLeft[at] as (typeof blanks)[number]).loops,
      );
      assert.ok(max < 0.6, `${at}: ${max}`);
    }
  });

  it("finds a coloured card as grey as the board, and its hole, by its colour alone", () => {
    // Neither has an edge of grey: 84 on average, as the board.
    const [width, height] = [600, 500];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const card =
          x >= 150 &&
          x < 450 &&
          y >= 150 &&
          y < 350 &&
          Math.hypot(x - 220, y - 250) >= 30;
        data.set(
          card ? [150, 60, 42, 255] : [84, 84, 84, 255],
          (y * width + x) * 4,
        );
      }
    }
    const { blanks } = findBlanks({ data, width, height }, SCALE, {
      board: [84, 84, 84],
    });
    assert.equal(blanks.length, 1);
    const [{ box, loops }] = blanks as [(typeof blanks)[number]];
    assert.deepEqual(
      [box.x, box.y, box.width, box.height].map((mm) => Math.round(mm * 5) / 5),
      [15, 15, 30, 20],
    );
    assert.equal(loops.length, 2);
  });

  it("keeps the hole of a ring whose material shows its rim in part, or is all edges", () => {
    // The light leaves half of a hole's rim in clear acrylic faint; glass shows the board,
    // and the hole's rim closes only by wider gaps; brushed metal is all edges.
    for (const [material, radius] of [
      ["clear", 3],
      ["clear", 7],
      ["clear", 12],
      ["glass", 7],
      ["mirror", 12],
      ["metal", 7],
    ] as const) {
      const shape = {
        outline: circle(38, 38, 20),
        holes: [circle(38, 38, radius)],
      };
      const { blanks } = found([shape], material);
      assert.equal(blanks.length, 1);
      const [blank] = blanks as [(typeof blanks)[number]];
      assert.equal(blank.loops.length, 2, `${material} ${radius}`);
      const { max } = outlineError(
        [shape.outline, ...shape.holes],
        blank.loops,
      );
      assert.ok(max < 0.4, `${material} ${radius}: ${max}`);
    }
  });

  it("rounds each corner of a sheet, however straight a circle fits its sides", () => {
    // Each came out with a corner as sharp as if it weren't rounded, 0.8 mm off or more.
    for (const [material, [x, y, width, height], [across, down], seed] of [
      ["clear", [15, 15, 60, 50], [90, 90], 1],
      ["red-card", [15.37, 16.46, 49, 27], [80, 75], 16],
      ["glass", [16.11, 16.46, 33, 25], [80, 75], 58],
    ] as const) {
      const shape = { outline: roundedRect(x, y, width, height, 3), holes: [] };
      const photo = renderScene({
        width: across,
        height: down,
        blanks: [{ shape, material }],
        seed,
      });
      const { blanks } = findBlanks(photo, SCALE, {
        board: boardColour(photo, SCALE),
      });
      const [blank] = blanks as [(typeof blanks)[number]];
      const { max } = outlineError([shape.outline], blank.loops);
      assert.ok(max < 0.4, `${material}: ${max}`);
      assert.equal(blank.sure, true);
    }
  });

  it("finds only the blank that the user clicked on", () => {
    const shapes = [
      { outline: roundedRect(8, 16, 24, 30, 3), holes: [] },
      { outline: roundedRect(42, 16, 24, 30, 3), holes: [] },
    ];
    const clicked = found(shapes, "clear", { point: [54, 31] });
    assert.equal(clicked.blanks.length, 1);
    assert.ok((clicked.blanks[0]?.box.x ?? 0) > 40);
    const beside = found(shapes, "clear", { point: [38, 60] });
    assert.deepEqual(beside.blanks, []);
    // A click right on the rim finds the blank too; one off the scan, none.
    const onRim = found(shapes, "clear", { point: [42, 31] });
    assert.equal(onRim.blanks.length, 1);
    assert.ok(Math.abs((onRim.blanks[0]?.box.x ?? 0) - 42) < 0.1);
    assert.deepEqual(found(shapes, "clear", { point: [-5, 10] }).blanks, []);
  });
});
