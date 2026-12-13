// The zoom of the viewer of the phone, as docs/phone.md describes it: two fingers
// spread a picture, a double tap takes it in close and back whole, one finger moves
// it while it is large, a wheel zooms, and unzoomed a swipe goes to the next one.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampZoom,
  containedBox,
  MOST_ZOOM,
  type Point,
  pinched,
  type Size,
  TAP_ZOOM,
  tapZoom,
  UNZOOMED,
  wheelZoom,
  type Zoom,
  ZoomGesture,
  zoomAround,
} from "../src/renderer/phone/zoom.ts";

/** Two numbers as good as equal, -0 and 0 alike. */
function near(actual: number, expected: number, what: string) {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${what}: ${actual}, not ${expected}`,
  );
}

function sameZoom(actual: Zoom, expected: Zoom) {
  near(actual.scale, expected.scale, "scale");
  near(actual.x, expected.x, "x");
  near(actual.y, expected.y, "y");
}

/** A phone of 400 by 600 CSS pixels, which shows a picture of 800 by 400 as 400 by 200 in its middle. */
const STAGE: Size = { width: 400, height: 600 };
const WIDE: Size = { width: 800, height: 400 };
const WIDE_BOX = { x: 0, y: 200, width: 400, height: 200 };

describe("the zoom of the viewer", () => {
  it("fits a picture into the stage as object-fit contain does", () => {
    assert.deepEqual(containedBox(WIDE, STAGE), WIDE_BOX);
    assert.deepEqual(containedBox({ width: 100, height: 300 }, STAGE), {
      x: 100,
      y: 0,
      width: 200,
      height: 600,
    });
    // A picture that still loads takes the whole stage.
    assert.deepEqual(containedBox({ width: 0, height: 0 }, STAGE), {
      x: 0,
      y: 0,
      width: 400,
      height: 600,
    });
  });

  it("holds a zoom to the stage: whole at the least, eight times at most, no edge free", () => {
    assert.equal(
      clampZoom({ scale: 1, x: 30, y: 9 }, WIDE_BOX, STAGE),
      UNZOOMED,
    );
    assert.equal(
      clampZoom({ scale: 0.4, x: 0, y: 0 }, WIDE_BOX, STAGE),
      UNZOOMED,
    );
    near(
      clampZoom({ scale: 20, x: 0, y: 0 }, WIDE_BOX, STAGE).scale,
      MOST_ZOOM,
      "the most",
    );
    // Twice as large, the picture is 800 wide on a stage of 400: its left edge never
    // comes inside, nor its right one; its 400 of height stays in the middle of 600.
    sameZoom(clampZoom({ scale: 2, x: 50, y: 0 }, WIDE_BOX, STAGE), {
      scale: 2,
      x: 0,
      y: -300,
    });
    sameZoom(clampZoom({ scale: 2, x: -900, y: 0 }, WIDE_BOX, STAGE), {
      scale: 2,
      x: -400,
      y: -300,
    });
    sameZoom(clampZoom({ scale: 2, x: -150, y: 0 }, WIDE_BOX, STAGE), {
      scale: 2,
      x: -150,
      y: -300,
    });
    // Four times, it is 800 high on 600 too, and moves up and down within it.
    sameZoom(clampZoom({ scale: 4, x: -600, y: -900 }, WIDE_BOX, STAGE), {
      scale: 4,
      x: -600,
      y: -900,
    });
    sameZoom(clampZoom({ scale: 4, x: -600, y: 0 }, WIDE_BOX, STAGE), {
      scale: 4,
      x: -600,
      y: -800,
    });
  });

  it("zooms about a point, which stays where it is", () => {
    const at: Point = { x: 100, y: 300 };
    const zoom = zoomAround(UNZOOMED, 2, at);
    sameZoom(zoom, { scale: 2, x: -100, y: -300 });
    // The point of the picture under the finger is still under it.
    near(zoom.x + zoom.scale * at.x, at.x, "under the finger");
    near(zoomAround(zoom, 100, at).scale, MOST_ZOOM, "the most");
    near(zoomAround(zoom, 0.1, at).scale, 1, "whole");
  });

  it("follows two fingers as they spread and move", () => {
    sameZoom(
      pinched(
        UNZOOMED,
        [
          { x: 100, y: 300 },
          { x: 200, y: 300 },
        ],
        [
          { x: 50, y: 300 },
          { x: 250, y: 300 },
        ],
      ),
      { scale: 2, x: -150, y: -300 },
    );
    // Both fingers moved along: the picture goes along with them.
    sameZoom(
      pinched(
        { scale: 2, x: -150, y: -300 },
        [
          { x: 100, y: 300 },
          { x: 200, y: 300 },
        ],
        [
          { x: 130, y: 320 },
          { x: 230, y: 320 },
        ],
      ),
      { scale: 2, x: -120, y: -280 },
    );
    // Two fingers that went down on one spot spread as from one pixel.
    near(
      pinched(
        UNZOOMED,
        [
          { x: 10, y: 10 },
          { x: 10, y: 10 },
        ],
        [
          { x: 10, y: 10 },
          { x: 14, y: 10 },
        ],
      ).scale,
      4,
      "from one spot",
    );
  });

  it("takes a picture in close on a double tap and back whole, and zooms by the wheel", () => {
    sameZoom(tapZoom(UNZOOMED, { x: 200, y: 300 }), {
      scale: TAP_ZOOM,
      x: 200 - TAP_ZOOM * 200,
      y: 300 - TAP_ZOOM * 300,
    });
    assert.equal(tapZoom({ scale: 3, x: -1, y: -2 }, { x: 0, y: 0 }), UNZOOMED);
    near(wheelZoom(UNZOOMED, -300, { x: 0, y: 0 }).scale, Math.E, "up");
    near(
      wheelZoom({ scale: Math.E, x: 0, y: 0 }, 300, { x: 0, y: 0 }).scale,
      1,
      "down",
    );
  });
});

/** A viewer as the page has it, with a clock that the test turns. */
function viewer(picture: Size = WIDE) {
  const shown: Zoom[] = [];
  const steps: number[] = [];
  const state = { time: 0, stage: STAGE, picture };
  const gesture = new ZoomGesture({
    stage: () => state.stage,
    picture: () => state.picture,
    show: (zoom) => shown.push(zoom),
    step: (direction) => steps.push(direction),
    now: () => state.time,
  });
  const tap = (at: Point, id = 1) => {
    gesture.down(id, at);
    gesture.up(id, at);
  };
  return { gesture, shown, steps, state, tap };
}

describe("the fingers on the viewer", () => {
  it("goes to the next picture or the one before by a swipe while whole", () => {
    const { gesture, shown, steps } = viewer();
    gesture.down(1, { x: 300, y: 300 });
    assert.equal(gesture.active, true);
    gesture.move(1, { x: 200, y: 310 });
    gesture.up(1, { x: 200, y: 310 });
    gesture.down(1, { x: 100, y: 300 });
    gesture.up(1, { x: 160, y: 300 });
    assert.deepEqual(steps, [1, -1]);
    // A move up and down is no swipe, nor a tap.
    gesture.down(1, { x: 200, y: 100 });
    gesture.move(1, { x: 150, y: 400 });
    gesture.up(1, { x: 150, y: 400 });
    assert.deepEqual(steps, [1, -1]);
    // Whole, a finger moves nothing.
    assert.deepEqual(shown, []);
    assert.equal(gesture.active, false);
  });

  it("takes the picture in close on a double tap, and back whole on the next", () => {
    const { gesture, shown, state, tap } = viewer();
    tap({ x: 100, y: 300 });
    state.time = 200;
    tap({ x: 105, y: 302 });
    near(gesture.zoom.scale, TAP_ZOOM, "close");
    assert.equal(shown.at(-1), gesture.zoom);
    state.time = 1000;
    tap({ x: 200, y: 300 });
    state.time = 1100;
    tap({ x: 200, y: 300 });
    assert.equal(gesture.zoom, UNZOOMED);
    // Two taps too far apart in time or on the screen are two taps.
    state.time = 2000;
    tap({ x: 100, y: 300 });
    state.time = 2400;
    tap({ x: 100, y: 300 });
    assert.equal(gesture.zoom, UNZOOMED);
    state.time = 2500;
    tap({ x: 300, y: 300 });
    assert.equal(gesture.zoom, UNZOOMED);
    // A finger that moves a little is still a tap.
    state.time = 2600;
    gesture.down(1, { x: 300, y: 300 });
    gesture.move(1, { x: 304, y: 303 });
    gesture.up(1, { x: 304, y: 303 });
    near(gesture.zoom.scale, TAP_ZOOM, "close again");
  });

  it("zooms with two fingers, moves the picture with one, and swipes no picture away", () => {
    const { gesture, steps } = viewer();
    gesture.down(1, { x: 100, y: 300 });
    gesture.down(2, { x: 200, y: 300 });
    // A third finger changes nothing, and moves nothing.
    gesture.down(3, { x: 300, y: 300 });
    gesture.move(3, { x: 390, y: 300 });
    gesture.move(2, { x: 300, y: 300 });
    sameZoom(gesture.zoom, { scale: 2, x: -100, y: -300 });
    // One finger up, the other moves the picture on.
    gesture.up(1, { x: 100, y: 300 });
    assert.equal(gesture.active, true);
    gesture.move(2, { x: 250, y: 300 });
    sameZoom(gesture.zoom, { scale: 2, x: -150, y: -300 });
    // As far as the edge, and no farther.
    gesture.move(2, { x: 900, y: 300 });
    sameZoom(gesture.zoom, { scale: 2, x: 0, y: -300 });
    gesture.up(2, { x: 900, y: 300 });
    assert.deepEqual(steps, []);
    near(gesture.zoom.scale, 2, "stays");
    // Large, one finger moves it, and a swipe is a move.
    gesture.down(1, { x: 300, y: 300 });
    gesture.move(1, { x: 100, y: 300 });
    gesture.up(1, { x: 100, y: 300 });
    sameZoom(gesture.zoom, { scale: 2, x: -200, y: -300 });
    assert.deepEqual(steps, []);
  });

  it("ends whole where two fingers left it nearly whole", () => {
    const { gesture } = viewer();
    gesture.down(1, { x: 100, y: 300 });
    gesture.down(2, { x: 200, y: 300 });
    gesture.move(2, { x: 202, y: 300 });
    near(gesture.zoom.scale, 1.02, "nearly whole");
    gesture.up(2, { x: 202, y: 300 });
    gesture.up(1, { x: 100, y: 300 });
    assert.equal(gesture.zoom, UNZOOMED);
  });

  it("forgets a finger that the system takes back, and one it never saw", () => {
    const { gesture, steps } = viewer();
    gesture.up(7, { x: 0, y: 0 });
    gesture.move(7, { x: 0, y: 0 });
    gesture.down(1, { x: 300, y: 300 });
    gesture.cancel(1);
    assert.equal(gesture.active, false);
    gesture.up(1, { x: 100, y: 300 });
    assert.deepEqual(steps, []);
  });

  it("zooms by the wheel, holds the zoom to a new size of the stage, and comes whole for a new picture", () => {
    const { gesture, shown, state } = viewer();
    gesture.wheel(-300 * Math.log(4), { x: 200, y: 300 });
    sameZoom(gesture.zoom, { scale: 4, x: -600, y: -900 });
    // The phone turned: the stage is wide now, and the picture held to it.
    state.stage = { width: 600, height: 400 };
    gesture.fit();
    near(gesture.zoom.scale, 4, "still");
    assert.ok(gesture.zoom.x <= 0 && gesture.zoom.y <= 0);
    gesture.down(1, { x: 10, y: 10 });
    gesture.reset();
    assert.equal(gesture.active, false);
    assert.equal(gesture.zoom, UNZOOMED);
    assert.equal(shown.at(-1), UNZOOMED);
  });
});
