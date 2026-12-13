/**
 * Full screen and zoom of the live picture: the zoom about a point, the pan that never
 * leaves the frame, the wheel, the keys and a double tap, the factor and the middle that
 * stay as the frame changes its size, the fingers that pan and pinch, the picture of the
 * sheet drawn as large as the camera's while zoomed, and the buttons in its corner in
 * both languages.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_STATS,
  PICTURE,
  pictureBox,
  SHARP_MOST,
} from "../src/renderer/live-frame.ts";
import {
  livePanelHtml,
  livePictureNote,
  liveZoomToolsHtml,
} from "../src/renderer/live-view.ts";
import {
  clampZoom,
  containBox,
  FIT,
  type Frame,
  frameOf,
  keyZoom,
  panZoom,
  refit,
  sameShape,
  stepZoom,
  TAP,
  toggleZoom,
  wheelZoom,
  ZOOM,
  type Zoom,
  ZoomGesture,
  zoomAt,
  zoomed,
  zoomText,
  zoomTransform,
} from "../src/renderer/live-zoom.ts";
import type { LiveStatus } from "../src/shared/live.ts";

/** A frame of 400 × 300 with a picture of 16:9 in it: 400 × 225, from 37.5 down. */
const FRAME: Frame = frameOf(
  { width: 400, height: 300 },
  { width: 1600, height: 900 },
);

/** Numbers to a thousandth, so that the sums of floating point compare. */
const round = (zoom: Zoom | null) =>
  zoom && {
    scale: Math.round(zoom.scale * 1000) / 1000,
    x: Math.round(zoom.x * 1000) / 1000 + 0,
    y: Math.round(zoom.y * 1000) / 1000 + 0,
  };

/** Where a point of the frame lies in the picture's own pixels at its fit, under a zoom. */
const underneath = (zoom: Zoom, at: { x: number; y: number }) => ({
  x: Math.round(((at.x - zoom.x) / zoom.scale) * 1000) / 1000,
  y: Math.round(((at.y - zoom.y) / zoom.scale) * 1000) / 1000,
});

describe("the zoom of a live picture", () => {
  it("lays the picture as large as it fits, in the middle of its frame", () => {
    assert.deepEqual(FRAME.content, { x: 0, y: 37.5, width: 400, height: 225 });
    // A standing picture lies between two bars.
    assert.deepEqual(
      containBox(
        { width: 90, height: 160 },
        { x: 10, y: 0, width: 400, height: 320 },
      ),
      { x: 120, y: 0, width: 180, height: 320 },
    );
    // A picture without a size yet fills its box.
    const box = { x: 0, y: 0, width: 40, height: 30 };
    assert.equal(containBox({ width: 0, height: 0 }, box), box);
    assert.equal(containBox({ width: 10, height: 0 }, box), box);
  });

  it("says whether it is zoomed, and as what transform", () => {
    assert.equal(zoomed(FIT), false);
    assert.equal(zoomed({ scale: 1.0001, x: 0, y: 0 }), false);
    assert.equal(zoomed({ scale: 2, x: 0, y: 0 }), true);
    assert.equal(zoomTransform(FIT), "");
    assert.equal(
      zoomTransform({ scale: 2, x: -10, y: -75 }),
      "translate(-10px, -75px) scale(2)",
    );
    assert.equal(zoomText({ scale: 2.4567, x: 0, y: 0 }, "en"), "2.5×");
    assert.equal(zoomText({ scale: 2.4567, x: 0, y: 0 }, "de"), "2,5×");
    assert.equal(zoomText(FIT, "de"), "1×");
  });

  it("stays between its fit and 8×, and never shows the frame past the picture", () => {
    assert.deepEqual(clampZoom({ scale: 0.5, x: 30, y: 30 }, FRAME), FIT);
    assert.equal(clampZoom({ scale: 20, x: 0, y: 0 }, FRAME).scale, ZOOM.max);
    // Larger than the frame both ways: its edges stay outside the frame.
    assert.deepEqual(round(clampZoom({ scale: 2, x: 50, y: 0 }, FRAME)), {
      scale: 2,
      x: 0,
      y: -75,
    });
    assert.deepEqual(clampZoom({ scale: 2, x: -900, y: -900 }, FRAME), {
      scale: 2,
      x: -400,
      y: -225,
    });
    // Still lower than the frame: it stays in the middle of its height.
    assert.deepEqual(round(clampZoom({ scale: 1.2, x: -40, y: 90 }, FRAME)), {
      scale: 1.2,
      x: -40,
      y: -30,
    });
  });

  it("zooms about a point, which stays where it is", () => {
    const at = { x: 100, y: 150 };
    const zoom = zoomAt(FIT, 2, at, FRAME);
    assert.deepEqual(zoom, { scale: 2, x: -100, y: -150 });
    assert.deepEqual(underneath(zoom, at), underneath(FIT, at));
    // At most 8×, and never smaller than its fit.
    assert.equal(zoomAt(zoom, 100, at, FRAME).scale, 8);
    assert.deepEqual(zoomAt(zoom, 0.2, at, FRAME), FIT);
  });

  it("moves while zoomed, only as far as the picture reaches", () => {
    const zoom = { scale: 2, x: -100, y: -150 };
    assert.deepEqual(panZoom(zoom, { x: 30, y: -20 }, FRAME), {
      scale: 2,
      x: -70,
      y: -170,
    });
    assert.deepEqual(round(panZoom(zoom, { x: 500, y: 500 }, FRAME)), {
      scale: 2,
      x: 0,
      y: -75,
    });
    // At its fit it doesn't move at all.
    assert.deepEqual(panZoom(FIT, { x: 50, y: 50 }, FRAME), FIT);
  });

  it("zooms by the wheel about the pointer, more by a pinch of the trackpad", () => {
    const at = { x: 200, y: 150 };
    const notch = wheelZoom(
      FIT,
      { deltaY: -100, deltaMode: 0, ctrlKey: false },
      at,
      FRAME,
    );
    assert.equal(
      round(notch)?.scale,
      round({ ...FIT, scale: Math.exp(0.2) })?.scale,
    );
    assert.deepEqual(underneath(notch, at), underneath(FIT, at));
    // Back down by the same notch.
    assert.equal(
      round(
        wheelZoom(
          notch,
          { deltaY: 100, deltaMode: 0, ctrlKey: false },
          at,
          FRAME,
        ),
      )?.scale,
      1,
    );
    // A pinch of the trackpad comes as small turns with Ctrl.
    assert.equal(
      round(
        wheelZoom(FIT, { deltaY: -10, deltaMode: 0, ctrlKey: true }, at, FRAME),
      )?.scale,
      round({ ...FIT, scale: Math.exp(0.1) })?.scale,
    );
    // Lines are 16 pixels, a page the frame's height, and a turn counts 200 at most.
    assert.equal(
      round(
        wheelZoom(FIT, { deltaY: -3, deltaMode: 1, ctrlKey: false }, at, FRAME),
      )?.scale,
      round({ ...FIT, scale: Math.exp(0.096) })?.scale,
    );
    assert.equal(
      round(
        wheelZoom(FIT, { deltaY: -1, deltaMode: 2, ctrlKey: false }, at, FRAME),
      )?.scale,
      round({ ...FIT, scale: Math.exp(0.4) })?.scale,
    );
    assert.equal(
      round(
        wheelZoom(
          FIT,
          { deltaY: -5000, deltaMode: 0, ctrlKey: false },
          at,
          FRAME,
        ),
      )?.scale,
      round({ ...FIT, scale: Math.exp(0.4) })?.scale,
    );
  });

  it("toggles between its fit and 2.5× by a double click", () => {
    const at = { x: 300, y: 100 };
    const zoom = toggleZoom(FIT, at, FRAME);
    assert.equal(zoom.scale, ZOOM.double);
    assert.deepEqual(underneath(zoom, at), underneath(FIT, at));
    assert.equal(toggleZoom(zoom, at, FRAME), FIT);
  });

  it("steps by + and − about the middle, fits by 0, and moves by the arrows while zoomed", () => {
    const middle = { x: 200, y: 150 };
    const larger = stepZoom(FIT, 1, FRAME);
    assert.equal(larger.scale, ZOOM.step);
    assert.deepEqual(underneath(larger, middle), underneath(FIT, middle));
    assert.deepEqual(round(stepZoom(larger, -1, FRAME)), FIT);
    assert.deepEqual(keyZoom("+", FIT, FRAME), larger);
    assert.deepEqual(keyZoom("=", FIT, FRAME), larger);
    assert.deepEqual(keyZoom("-", larger, FRAME), stepZoom(larger, -1, FRAME));
    assert.deepEqual(keyZoom("_", larger, FRAME), stepZoom(larger, -1, FRAME));
    assert.equal(keyZoom("0", larger, FRAME), FIT);
    const zoom = { scale: 4, x: -600, y: -450 };
    assert.deepEqual(keyZoom("ArrowLeft", zoom, FRAME), { ...zoom, x: -560 });
    assert.deepEqual(keyZoom("ArrowRight", zoom, FRAME), { ...zoom, x: -640 });
    assert.deepEqual(keyZoom("ArrowUp", zoom, FRAME), { ...zoom, y: -420 });
    assert.deepEqual(keyZoom("ArrowDown", zoom, FRAME), { ...zoom, y: -480 });
    // At its fit the arrows do what they do elsewhere, as does any other key.
    assert.equal(keyZoom("ArrowLeft", FIT, FRAME), null);
    assert.equal(keyZoom("a", zoom, FRAME), null);
  });

  it("keeps its factor and its middle as the frame changes its size", () => {
    // Full screen: from 400 × 300 to 1600 × 1000, the picture 16:9 in both.
    const screen = frameOf(
      { width: 1600, height: 1000 },
      { width: 1600, height: 900 },
    );
    const zoom = { scale: 3, x: -500, y: -400 };
    const after = refit(zoom, FRAME, screen);
    assert.equal(after.scale, 3);
    // The same point of the picture, as a share of it, lies in the middle before and after.
    const share = (frame: Frame, at: Zoom) => {
      const point = underneath(at, {
        x: frame.size.width / 2,
        y: frame.size.height / 2,
      });
      return {
        x: Math.round(
          ((point.x - frame.content.x) / frame.content.width) * 1000,
        ),
        y: Math.round(
          ((point.y - frame.content.y) / frame.content.height) * 1000,
        ),
      };
    };
    assert.deepEqual(share(screen, after), share(FRAME, zoom));
    // And back, where it is kept within its frame.
    assert.deepEqual(
      round(refit(after, screen, FRAME)),
      round(clampZoom(zoom, FRAME)),
    );
    // At its fit, or from a frame that showed nothing, it fits.
    assert.equal(refit(FIT, FRAME, screen), FIT);
    assert.equal(
      refit(
        zoom,
        frameOf({ width: 0, height: 0 }, { width: 16, height: 9 }),
        screen,
      ),
      FIT,
    );
  });

  it("knows a picture of another shape, which fits again", () => {
    assert.equal(
      sameShape({ width: 1280, height: 720 }, { width: 1920, height: 1080 }),
      true,
    );
    assert.equal(
      sameShape({ width: 1280, height: 720 }, { width: 480, height: 640 }),
      false,
    );
    assert.equal(
      sameShape({ width: 0, height: 0 }, { width: 640, height: 480 }),
      false,
    );
    assert.equal(
      sameShape({ width: 0, height: 0 }, { width: 0, height: 0 }),
      true,
    );
  });
});

describe("the fingers and the mouse on a live picture", () => {
  it("move the zoomed picture with one finger or the mouse, only while it is down", () => {
    const gesture = new ZoomGesture();
    const zoom = { scale: 2, x: -100, y: -150 };
    assert.equal(gesture.active, false);
    assert.equal(gesture.move({ id: 1, x: 10, y: 10 }, zoom, FRAME), null);
    gesture.down({ id: 1, x: 100, y: 100 }, zoom, 0);
    assert.equal(gesture.active, true);
    const moved = gesture.move({ id: 1, x: 130, y: 80 }, zoom, FRAME);
    assert.deepEqual(moved, { scale: 2, x: -70, y: -170 });
    assert.deepEqual(
      gesture.move({ id: 1, x: 140, y: 80 }, moved as Zoom, FRAME),
      { scale: 2, x: -60, y: -170 },
    );
    assert.equal(gesture.up(1, zoom, 100), null);
    assert.equal(gesture.active, false);
    assert.equal(gesture.up(1, zoom, 100), null);
  });

  it("zoom with two fingers about their middle, which follows them", () => {
    const gesture = new ZoomGesture();
    gesture.down({ id: 1, x: 150, y: 150 }, FIT, 0);
    gesture.down({ id: 2, x: 250, y: 150 }, FIT, 10);
    // Half as far apart again, the picture half as large again, and three times.
    const spread = gesture.move({ id: 2, x: 300, y: 150 }, FIT, FRAME) as Zoom;
    assert.deepEqual(spread, { scale: 1.5, x: -75, y: -75 });
    const kept = gesture.move({ id: 1, x: 0, y: 150 }, spread, FRAME) as Zoom;
    assert.equal(kept.scale, 3);
    // What lay under the middle where they touched lies under their middle now.
    assert.deepEqual(underneath(kept, { x: 150, y: 150 }), { x: 200, y: 150 });
    const moved = gesture.move({ id: 2, x: 320, y: 150 }, kept, FRAME) as Zoom;
    assert.equal(moved.scale, 3.2);
    assert.deepEqual(underneath(moved, { x: 160, y: 150 }), { x: 200, y: 150 });
    // No further than 8×.
    assert.equal(
      gesture.move({ id: 2, x: 2000, y: 150 }, moved, FRAME)?.scale,
      ZOOM.max,
    );
    // A finger lifted: the other moves the picture on, without a jump, and no tap.
    assert.equal(gesture.up(1, moved, 100), null);
    const after = { scale: 4, x: -600, y: -450 };
    assert.deepEqual(gesture.move({ id: 2, x: 1990, y: 150 }, after, FRAME), {
      ...after,
      x: -610,
    });
    assert.equal(gesture.up(2, after, 200), null);
  });

  it("pinch on from where two fingers are as a third lifts, and know fingers at one spot", () => {
    const gesture = new ZoomGesture();
    gesture.down({ id: 1, x: 100, y: 100 }, FIT, 0);
    gesture.down({ id: 2, x: 100, y: 100 }, FIT, 0);
    // Apart by nothing, they don't zoom.
    assert.equal(gesture.move({ id: 2, x: 300, y: 100 }, FIT, FRAME)?.scale, 1);
    gesture.down({ id: 3, x: 0, y: 0 }, FIT, 0);
    assert.equal(gesture.up(3, FIT, 10), null);
    // Fingers 1 and 2, 200 apart, pinch on from there.
    assert.equal(gesture.move({ id: 2, x: 500, y: 100 }, FIT, FRAME)?.scale, 2);
  });

  it("toggle the zoom by a double tap or click, and only then", () => {
    const gesture = new ZoomGesture();
    const tap = (id: number, x: number, at: number, lift = at + 50) => {
      gesture.down({ id, x, y: 100 }, FIT, at);
      return gesture.up(id, FIT, lift);
    };
    assert.equal(tap(1, 100, 0), null);
    assert.deepEqual(tap(2, 110, 200), { x: 110, y: 100 });
    // A third tap starts anew.
    assert.equal(tap(3, 110, 300), null);
    // Too late after the last, or too far from it.
    assert.equal(tap(4, 110, 350 + TAP.gap), null);
    assert.equal(tap(5, 110 + TAP.near + 20, 900), null);
    // A press held long, a finger that moved, or one the browser took over: no tap,
    // and the next one doesn't make a double one with the one before.
    assert.equal(tap(6, 160, 1000, 1000 + TAP.long + 1), null);
    assert.equal(tap(7, 160, 1600), null);
    gesture.down({ id: 8, x: 160, y: 100 }, FIT, 1700);
    gesture.move({ id: 8, x: 160 + TAP.moves + 5, y: 100 }, FIT, FRAME);
    assert.equal(gesture.up(8, FIT, 1750), null);
    assert.equal(tap(9, 160, 1800), null);
    gesture.down({ id: 10, x: 160, y: 100 }, FIT, 1900);
    assert.equal(gesture.up(10, FIT, 1950, true), null);
    assert.equal(tap(11, 160, 2000), null);
    // A finger that moved only a little still taps.
    gesture.down({ id: 12, x: 160, y: 100 }, FIT, 2100);
    gesture.move({ id: 12, x: 163, y: 102 }, FIT, FRAME);
    assert.deepEqual(gesture.up(12, FIT, 2150), { x: 160, y: 100 });
  });
});

describe("the live picture of the sheet, zoomed or over the whole screen", () => {
  it("is drawn as large as the camera's own pictures, up to 1920 × 1080", () => {
    assert.equal(pictureBox(1920, 1080, false, false), PICTURE);
    assert.equal(pictureBox(0, 0, false, true), PICTURE);
    assert.equal(pictureBox(1920, 0, false, true), PICTURE);
    assert.deepEqual(pictureBox(1280, 720, false, true), {
      width: 1280,
      height: 720,
    });
    assert.deepEqual(pictureBox(3840, 2160, false, true), {
      width: PICTURE.width * SHARP_MOST,
      height: PICTURE.height * SHARP_MOST,
    });
    // Never smaller than in the sheet.
    assert.equal(pictureBox(320, 180, false, true).width, PICTURE.width);
    // The close camera's 640 × 480, turned a quarter, stands 640 high.
    assert.deepEqual(pictureBox(640, 480, true, true), {
      width: 1138,
      height: 640,
    });
  });

  it("says over itself what the sheet says, and has its buttons in both languages", () => {
    const status: LiveStatus = { state: "live", camera: "far" };
    const live = {
      status,
      stats: { ...NO_STATS, fps: 19, frames: 40, camera: "far" as const },
      camera: "far" as const,
      stills: { far: null, near: null },
      unsupported: false,
    };
    const note = livePictureNote(live, "de");
    assert.equal(note.showing, true);
    assert.match(
      note.html,
      /<span class="live-badge">.*<b>LIVE<\/b><span class="live-fps"><\/span>/,
    );
    assert.ok(livePanelHtml(live, "de").includes(note.html));
    const waiting = livePictureNote({
      ...live,
      status: { state: "elsewhere", camera: "far" },
    });
    assert.equal(waiting.showing, false);
    assert.match(
      waiting.html,
      /^<p class="live-note" role="status">The X1 is showing/,
    );

    const tools = liveZoomToolsHtml("en", false);
    assert.deepEqual(
      [...tools.matchAll(/data-zoom="(\w+)" title="([^"]+)"/g)].map((each) => [
        each[1],
        each[2],
      ]),
      [
        ["out", "Zoom out"],
        ["fit", "Fit the picture"],
        ["in", "Zoom in"],
        ["full", "Full screen"],
      ],
    );
    assert.equal(tools.match(/<button type="button"/g)?.length, 4);
    assert.match(tools, /<span class="live-level">1×<\/span>/);
    assert.match(tools, /aria-pressed="false"><svg class="lucide live-icon"/);
    const full = liveZoomToolsHtml("de", true, { scale: 2.5, x: 0, y: 0 });
    assert.match(
      full,
      /title="Vollbild beenden" aria-label="Vollbild beenden" aria-pressed="true">/,
    );
    assert.match(full, /<span class="live-level">2,5×<\/span>/);
    assert.match(full, /title="Vergrößern"/);
    assert.match(full, /title="Verkleinern"/);
    assert.match(full, /title="Bild einpassen"/);
  });
});
