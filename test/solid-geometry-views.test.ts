import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changedBox,
  FIRST_TIME,
  fittedSize,
  LAST_TIME,
  LOOK_ANGLES,
  LOOKS,
  MAX_SECONDS,
  MIN_SECONDS,
  MOVE_RATE,
  MOVE_SECONDS,
  marginBox,
  ORBIT_FRAMES,
  ORBIT_RATE,
  ORBIT_SECONDS,
  PIXEL_CHANGE,
  STEP_SECONDS,
  unionBox,
  VIEW_ROOM,
  type ViewFrame,
  type ViewRequest,
  viewFrames,
} from "../src/shared/solid/views.ts";

/** A picture from the front right, the lid of a box closed. */
const PICTURE: ViewRequest = {
  look: "front-right",
  pose: { lid: 0 },
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
};

/** The times of frames, in ms, rounded to a hundredth. */
function times(frames: readonly ViewFrame[]): number[] {
  return frames.map((frame) => Math.round(frame.time * 100) / 100);
}

describe("the looks of the camera", () => {
  it("are the four corners from above, the four sides, the top and the bottom", () => {
    assert.deepEqual(Object.keys(LOOK_ANGLES), [...LOOKS]);
    assert.equal(LOOKS.length, 10);
  });

  it("look from the corners as SolidCraft's isometric view, its eye above", () => {
    // The pitch of a view along the diagonal of a cube.
    const iso = Math.atan(Math.SQRT1_2);
    assert.ok(
      Math.abs((LOOK_ANGLES["front-right"][1] as number) - iso) < 1e-12,
    );
    assert.deepEqual(LOOK_ANGLES["front-right"], [
      -Math.PI / 4,
      LOOK_ANGLES["front-left"][1],
    ]);
    assert.equal(LOOK_ANGLES["front-left"][0], Math.PI / 4);
    assert.equal(LOOK_ANGLES["back-right"][0], (-3 * Math.PI) / 4);
    assert.equal(LOOK_ANGLES["back-left"][0], (3 * Math.PI) / 4);
  });

  it("look along +y from the front, along +x from the left, down from the top", () => {
    assert.deepEqual(LOOK_ANGLES.front, [0, 0]);
    assert.deepEqual(LOOK_ANGLES.back, [Math.PI, 0]);
    assert.deepEqual(LOOK_ANGLES.left, [Math.PI / 2, 0]);
    assert.deepEqual(LOOK_ANGLES.right, [-Math.PI / 2, 0]);
    assert.deepEqual(LOOK_ANGLES.top, [0, Math.PI / 2]);
    assert.deepEqual(LOOK_ANGLES.bottom, [0, -Math.PI / 2]);
  });

  it("stand back a quarter more than SolidCraft's fit", () => {
    assert.equal(VIEW_ROOM, 1.25);
  });
});

describe("the frames of a view", () => {
  it("are one for a picture, which rests as the first frame does", () => {
    assert.deepEqual(viewFrames(PICTURE, 4), [
      { pose: { lid: 0 }, turn: 0, shown: null, time: FIRST_TIME },
    ]);
  });

  it("move each joint from where it stands, gently, 12 frames a second, and rest at the end", () => {
    const frames = viewFrames(
      { ...PICTURE, moves: [{ lid: 90, drawer: 20 }] },
      4,
    );
    const steps = MOVE_SECONDS * MOVE_RATE;
    assert.equal(frames.length, 1 + steps);
    // Every frame poses every joint that moves, the first as built.
    assert.deepEqual(frames[0]?.pose, { lid: 0, drawer: 0 });
    // Halfway in time is halfway in a move that starts and ends gently.
    assert.deepEqual(frames[steps / 2]?.pose, { lid: 45, drawer: 10 });
    // A move that eases in has gone less than its share of the way after the first step.
    assert.ok((frames[1]?.pose.lid as number) < 90 / steps);
    assert.ok((frames[1]?.pose.lid as number) > 0);
    assert.deepEqual(frames.at(-1)?.pose, { lid: 90, drawer: 20 });
    assert.deepEqual(times(frames), [
      FIRST_TIME,
      ...Array.from({ length: steps - 1 }, () => 83.33),
      LAST_TIME,
    ]);
    assert.equal(
      frames.every((frame) => frame.turn === 0 && frame.shown === null),
      true,
    );
  });

  it("keep four places of a pose, as a joint takes it", () => {
    const frames = viewFrames({ ...PICTURE, moves: [{ lid: 1 }] }, 1);
    for (const frame of frames) {
      const value = frame.pose.lid as number;
      assert.equal(Math.round(value * 1e4) / 1e4, value);
    }
    assert.equal(frames[1]?.pose.lid, 0.0051);
  });

  it("go from move to move, a joint that a move leaves where the last put it", () => {
    const frames = viewFrames(
      { ...PICTURE, moves: [{ lid: 90, drawer: 20 }, { lid: 0 }] },
      4,
    );
    assert.equal(frames.length, 1 + 2 * 24);
    assert.deepEqual(frames[24]?.pose, { lid: 90, drawer: 20 });
    assert.deepEqual(frames[36]?.pose, { lid: 45, drawer: 20 });
    assert.deepEqual(frames.at(-1)?.pose, { lid: 0, drawer: 20 });
  });

  it("take the seconds that the chat gives a move, at least two frames", () => {
    const slow = viewFrames(
      { ...PICTURE, moves: [{ lid: 90 }], seconds: 3 },
      1,
    );
    assert.equal(slow.length, 1 + 36);
    assert.ok(Math.abs((slow[1]?.time as number) - 3000 / 36) < 1e-9);
    const quick = viewFrames(
      { ...PICTURE, moves: [{ lid: 90 }], seconds: 0.1 },
      1,
    );
    assert.deepEqual(
      quick.map((frame) => [frame.pose.lid, frame.time]),
      [
        [0, FIRST_TIME],
        [45, 50],
        [90, LAST_TIME],
      ],
    );
  });

  it("go once round the model without a rest, 8 frames a second", () => {
    const frames = viewFrames({ ...PICTURE, orbit: true }, 4);
    const count = ORBIT_SECONDS * ORBIT_RATE;
    assert.equal(frames.length, count);
    assert.equal(frames[0]?.turn, 0);
    assert.ok(Math.abs((frames[16]?.turn as number) - Math.PI / 2) < 1e-12);
    assert.ok((frames.at(-1)?.turn as number) < 2 * Math.PI);
    // The last frame leads to the first, so no frame rests longer than another.
    assert.deepEqual(new Set(times(frames)), new Set([125]));
  });

  it("turn in 12 frames at least and 120 at most", () => {
    assert.deepEqual(ORBIT_FRAMES, [12, 120]);
    assert.equal(
      viewFrames({ ...PICTURE, orbit: true, seconds: MIN_SECONDS }, 1).length,
      12,
    );
    assert.equal(
      viewFrames({ ...PICTURE, orbit: true, seconds: MAX_SECONDS }, 1).length,
      120,
    );
    const short = viewFrames(
      { ...PICTURE, orbit: true, seconds: MIN_SECONDS },
      1,
    );
    assert.ok(Math.abs((short[0]?.time as number) - 500 / 12) < 1e-9);
  });

  it("rest at the first frame before a move, and turn round after it", () => {
    const frames = viewFrames(
      { ...PICTURE, moves: [{ lid: 90 }], orbit: true },
      4,
    );
    assert.equal(frames.length, 1 + 24 + 63);
    assert.equal(frames[0]?.time, FIRST_TIME);
    assert.equal(frames[24]?.turn, 0);
    assert.deepEqual(frames[25]?.pose, { lid: 90 });
    assert.ok((frames[25]?.turn as number) > 0);
    // The turn ends as it goes, without a rest.
    assert.equal(frames.at(-1)?.time, 125);
  });

  it("show the parts placed up to a step of a guide, as they move and turn", () => {
    const frames = viewFrames(
      { ...PICTURE, moves: [{ lid: 90 }], orbit: true, upTo: 2 },
      4,
    );
    assert.deepEqual(new Set(frames.map((frame) => frame.shown)), new Set([2]));
    assert.equal(viewFrames({ ...PICTURE, upTo: 3 }, 4)[0]?.shown, 3);
  });

  it("show the parts one after another for a guide, the last resting", () => {
    assert.deepEqual(
      viewFrames({ ...PICTURE, steps: true, pose: { lid: 10 } }, 3),
      [
        { pose: { lid: 10 }, turn: 0, shown: 1, time: STEP_SECONDS * 1000 },
        { pose: { lid: 10 }, turn: 0, shown: 2, time: STEP_SECONDS * 1000 },
        { pose: { lid: 10 }, turn: 0, shown: 3, time: LAST_TIME },
      ],
    );
    assert.deepEqual(
      times(viewFrames({ ...PICTURE, steps: true, seconds: 2 }, 2)),
      [2000, 2000],
    );
    assert.deepEqual(
      viewFrames({ ...PICTURE, steps: true, orbit: true }, 0),
      [],
    );
  });
});

/** A picture of a width and a height, of four bytes a pixel, all of one grey. */
function grey(width: number, height: number, value = 200): Uint8Array {
  return new Uint8Array(width * height * 4).fill(value);
}

/** The picture with a pixel's colour set. */
function painted(
  picture: Uint8Array,
  width: number,
  [x, y]: readonly [number, number],
  rgba: readonly number[],
): Uint8Array {
  const copy = picture.slice();
  copy.set(rgba, (y * width + x) * 4);
  return copy;
}

describe("the box of the model in the window", () => {
  const empty = grey(5, 4);

  it("is none where the pictures don't differ", () => {
    assert.equal(changedBox(empty, empty.slice(), 5, 4), null);
  });

  it("holds the pixels that changed by more than a little", () => {
    let shown = painted(empty, 5, [1, 0], [0, 0, 0, 255]);
    shown = painted(shown, 5, [3, 2], [255, 255, 255, 255]);
    assert.deepEqual(changedBox(shown, empty, 5, 4), {
      x: 1,
      y: 0,
      width: 3,
      height: 3,
    });
  });

  it("is the same as each pixel looked at gives, wherever the bytes lie in their buffer", () => {
    // A box as the pixels are looked at one after another, all of them.
    const plain = (shown: Uint8Array, width: number, height: number) => {
      const places = Array.from({ length: width * height }, (_, at) => at)
        .filter((at) => shown[at * 4] !== 200)
        .map((at) => [at % width, Math.floor(at / width)] as const);
      const xs = places.map(([x]) => x);
      const ys = places.map(([, y]) => y);
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      return {
        x,
        y,
        width: Math.max(...xs) - x + 1,
        height: Math.max(...ys) - y + 1,
      };
    };
    const [width, height] = [9, 7];
    // Two pixels of the model at every two places of the window.
    for (let first = 0; first < width * height; first += 1) {
      for (let second = first; second < width * height; second += 5) {
        const bytes = new Uint8Array(width * height * 4 + 1);
        const shown = bytes.subarray(1);
        shown.set(grey(width, height));
        shown.fill(0, first * 4, first * 4 + 4);
        shown.fill(0, second * 4, second * 4 + 4);
        assert.deepEqual(
          changedBox(shown, grey(width, height), width, height),
          plain(shown, width, height),
          `${first} and ${second}`,
        );
      }
    }
  });

  it("leaves out a change of 48 summed over the three colours, and the alpha", () => {
    assert.equal(PIXEL_CHANGE, 48);
    const faint = painted(empty, 5, [2, 2], [216, 216, 216, 0]);
    assert.equal(changedBox(faint, empty, 5, 4), null);
    // Each colour counts for itself: 30 up, none and 18 down are 48 as well.
    const other = painted(empty, 5, [2, 2], [230, 200, 182, 255]);
    assert.equal(changedBox(other, empty, 5, 4), null);
    const seen = painted(empty, 5, [2, 2], [217, 216, 216, 200]);
    assert.deepEqual(changedBox(seen, empty, 5, 4), {
      x: 2,
      y: 2,
      width: 1,
      height: 1,
    });
  });
});

describe("the box of two boxes", () => {
  const a = { x: 10, y: 20, width: 30, height: 40 };
  const b = { x: 25, y: 5, width: 30, height: 10 };

  it("holds both", () => {
    assert.deepEqual(unionBox(a, b), { x: 10, y: 5, width: 45, height: 55 });
    assert.deepEqual(unionBox(b, a), unionBox(a, b));
  });

  it("is the other where one is none, and none for two", () => {
    assert.equal(unionBox(a, null), a);
    assert.equal(unionBox(null, b), b);
    assert.equal(unionBox(null, null), null);
  });
});

describe("a box with a margin", () => {
  it("grows by a share of its longer side and 8 pixels", () => {
    assert.deepEqual(
      marginBox({ x: 100, y: 50, width: 200, height: 100 }, 1000, 500),
      {
        x: 84,
        y: 34,
        width: 232,
        height: 132,
      },
    );
    assert.deepEqual(
      marginBox({ x: 100, y: 50, width: 100, height: 200 }, 1000, 500, 0.1),
      {
        x: 72,
        y: 22,
        width: 156,
        height: 256,
      },
    );
  });

  it("stays within the picture", () => {
    assert.deepEqual(marginBox({ x: 5, y: 5, width: 50, height: 50 }, 60, 60), {
      x: 0,
      y: 0,
      width: 60,
      height: 60,
    });
  });
});

describe("the size of a picture fitted to a longest side", () => {
  it("shrinks a larger one and keeps its shape", () => {
    assert.deepEqual(fittedSize(2000, 1000, 1000), {
      width: 1000,
      height: 500,
    });
    assert.deepEqual(fittedSize(900, 1200, 800), { width: 600, height: 800 });
  });

  it("keeps a smaller one as it is", () => {
    assert.deepEqual(fittedSize(800, 600, 1000), { width: 800, height: 600 });
  });

  it("keeps a side of a pixel at least", () => {
    assert.deepEqual(fittedSize(5000, 1, 1000), { width: 1000, height: 1 });
  });
});

describe("the pace of the views", () => {
  it("takes 2 s a move, 8 s a turn and 1.2 s a part of a guide, from 0.5 to 30 s", () => {
    assert.deepEqual(
      [MOVE_SECONDS, ORBIT_SECONDS, STEP_SECONDS, MIN_SECONDS, MAX_SECONDS],
      [2, 8, 1.2, 0.5, 30],
    );
    assert.deepEqual([FIRST_TIME, LAST_TIME], [600, 1500]);
  });
});
