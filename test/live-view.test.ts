/**
 * The live video in the window: where its layer lies under the canvas and how the view
 * moves it, the frame that the drawing leaves clear, the bar and the sheet's picture
 * in both languages, and the player of the worker with a fake decoder, which keeps only
 * the newest picture and starts again at the next IDR.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  affineOf,
  LIVE_SCALE,
  layerSize,
  NO_STATS,
  PICTURE,
  pictureFit,
} from "../src/renderer/live-frame.ts";
import {
  type Decoder,
  FRAME_TIME,
  type Frame,
  HELD,
  LivePlayer,
  meshOf,
  PHONE_STILL,
  type PlayerReport,
  phoneStillBox,
  TELL_GAP,
  targetsOf,
} from "../src/renderer/live-player.ts";
import {
  cameraToggleHtml,
  fpsText,
  LIVE_THICKNESS,
  layerTransform,
  liveBarHtml,
  liveHole,
  livePanelHtml,
  liveText,
  liveThickness,
  liveTroubled,
} from "../src/renderer/live-view.ts";
import type { BedCamera } from "../src/shared/document/bed.ts";
import type { LivePlace, LiveStatus, LiveUnit } from "../src/shared/live.ts";
import { IDR, nal, PPS, SLICE, SPS, unitOf } from "./x1-fakes.ts";

const PLACE: LivePlace = {
  camera: "far",
  x: -10,
  y: 20,
  width: 400,
  height: 200,
  columns: 2,
  rows: 1,
  points: [0, 0, 200, 0, 400, 0, 0, 200, 200, 200, 400, 200],
  uv: [0.1, 0.1, 0.5, 0.1, 0.9, 0.1, 0.1, 0.9, 0.5, 0.9, 0.9, 0.9],
};
const LIVE: LiveStatus = { state: "live", camera: "far", place: PLACE };
const STATS = { ...NO_STATS, fps: 19, frames: 40, camera: "far" as const };

describe("the layer of the live video under the canvas", () => {
  it("has the size of its frame at its pixels per mm", () => {
    assert.deepEqual(layerSize(PLACE), { width: 1000, height: 500 });
    assert.deepEqual(
      layerSize({ ...PLACE, camera: "near", width: 150, height: 130 }),
      { width: 150 * LIVE_SCALE.near, height: 130 * LIVE_SCALE.near },
    );
    assert.deepEqual(layerSize({ ...PLACE, width: 0, height: 0 }), {
      width: 1,
      height: 1,
    });
  });

  it("moves and zooms with the view by its transform alone", () => {
    // The view in the canvas's own pixels, two to a pixel of the page.
    const view = { scale: 5, offsetX: 100, offsetY: 40 };
    assert.equal(layerTransform(PLACE, view, 2), "matrix(1, 0, 0, 1, 25, 70)");
  });

  it("leaves the frame clear only where the canvas shows a picture of its camera", () => {
    const frame = { x: -10, y: 20, width: 400, height: 200 };
    assert.deepEqual(liveHole(true, LIVE, "far"), frame);
    assert.deepEqual(
      liveHole(true, { ...LIVE, state: "paused" }, "far"),
      frame,
    );
    assert.equal(liveHole(false, LIVE, "far"), null);
    assert.equal(liveHole(true, LIVE, null), null);
    assert.equal(liveHole(true, LIVE, "near"), null);
    assert.equal(liveHole(true, { ...LIVE, state: "starting" }, "far"), null);
    assert.equal(liveHole(true, { state: "off", camera: null }, "far"), null);
  });

  it("maps three points onto three others, for a picture without WebGL", () => {
    const [a, b, c, d, e, f] = affineOf(
      [
        [0, 0],
        [10, 0],
        [0, 10],
      ],
      [
        [5, 5],
        [5, 25],
        [-15, 5],
      ],
    );
    // Turned a quarter, twice as large, moved by 5, 5.
    assert.deepEqual(
      [a, b, c, d, e, f].map((each) => Math.round(each * 1000) / 1000 + 0),
      [0, 2, -2, 0, 5, 5],
    );
  });

  it("fits a picture into the sheet's 16:9, the close camera's turned", () => {
    assert.deepEqual(pictureFit(1920, 1080, false), {
      x: 0,
      y: 0,
      width: 640,
      height: 360,
    });
    assert.deepEqual(pictureFit(640, 480, true), {
      x: 185,
      y: 0,
      width: 270,
      height: 360,
    });
    assert.deepEqual(pictureFit(100, 100, false, { width: 50, height: 20 }), {
      x: 15,
      y: 0,
      width: 20,
      height: 20,
    });
    assert.deepEqual(PICTURE, { width: 640, height: 360 });
  });

  it("takes the thickness typed in the sheet, else the material's", () => {
    assert.equal(liveThickness("4,5", 3), 4.5);
    assert.equal(liveThickness(" ", 6), 6);
    assert.equal(liveThickness("viel", 6), 6);
    assert.equal(liveThickness("70", undefined), LIVE_THICKNESS);
    assert.equal(liveThickness(undefined, undefined), LIVE_THICKNESS);
  });
});

describe("what the live video says", () => {
  it("says how it stands, in both languages", () => {
    const says = (state: LiveStatus["state"], locale: "en" | "de" = "en") =>
      liveText({ state, camera: "far" }, STATS, locale);
    assert.equal(says("live"), "19 fps");
    assert.equal(says("live", "de"), "19 Bilder/s");
    assert.equal(says("starting"), "Starting the live video …");
    assert.equal(says("paused", "de"), "Pausiert für ein Foto");
    assert.equal(
      says("elsewhere", "de"),
      "Der X1 zeigt sein Livebild gerade woanders, zum Beispiel in Home Assistant oder xTool Studio.",
    );
    assert.equal(
      says("unavailable", "de"),
      "Livebild nicht verfügbar – Das Livebild erscheint, sobald der xTool X1 eingeschaltet und verbunden ist.",
    );
    assert.equal(says("off"), "Live video off");
    assert.match(liveText(LIVE, STATS, "en", true), /can't decode/);
    assert.equal(fpsText(STATS, "de"), "19 Bilder/s");
    assert.equal(fpsText(STATS), "19 fps");
    assert.equal(liveTroubled({ state: "elsewhere", camera: "far" }), true);
    assert.equal(liveTroubled({ state: "unavailable", camera: "far" }), true);
    assert.equal(liveTroubled(LIVE), false);
  });

  it("shows one camera at a time, the one chosen pressed", () => {
    const html = cameraToggleHtml("near", "de", "data-live");
    assert.match(html, /aria-label="Kamera"/);
    assert.match(
      html,
      /data-live="camera:far" class="live-camera" aria-pressed="false"><svg class="lucide live-icon" .*<span>Übersicht<\/span>/,
    );
    assert.match(
      html,
      /data-live="camera:near" class="live-camera" aria-pressed="true">.*<span>Nah<\/span>/,
    );
  });

  it("marks the bar live, or says why there is no picture with a button that tries again", () => {
    const live = liveBarHtml(LIVE, STATS, "far");
    assert.match(
      live,
      /^<span class="live-mark on"><svg[\s\S]*?<\/svg><b>LIVE<\/b><\/span>/,
    );
    assert.match(live, /<span class="live-text" role="status">19 fps<\/span>/);
    assert.doesNotMatch(live, /data-live="again"/);
    assert.match(live, /data-live="stop" title="Stop the live video"/);
    const elsewhere = liveBarHtml(
      { state: "elsewhere", camera: "near" },
      NO_STATS,
      "near",
      "de",
    );
    // Not live, the icon alone: LIVE would say what isn't.
    assert.match(
      elsewhere,
      /^<span class="live-mark"><svg[\s\S]*?<\/svg><\/span>/,
    );
    assert.match(elsewhere, /data-live="again">.*Erneut versuchen/);
    assert.match(elsewhere, /woanders/);
    // A computer that can't decode the video can't try again either.
    const unsupported = liveBarHtml(
      { state: "unavailable", camera: "far" },
      NO_STATS,
      "far",
      "en",
      true,
    );
    assert.doesNotMatch(unsupported, /data-live="again"/);
    assert.match(unsupported, /can&#39;t decode/);
    assert.doesNotMatch(
      liveBarHtml(LIVE, STATS, "far", "en", true),
      /live-mark on/,
    );
  });

  it("shows the sheet's picture with the other camera's still under it", () => {
    const sheet = {
      status: LIVE,
      stats: STATS,
      camera: "far" as const,
      stills: { far: null, near: "data:image/jpeg;base64,AAAA" },
      unsupported: false,
    };
    const html = livePanelHtml(sheet, "de");
    assert.match(html, /^<div class="laser-live">/);
    assert.match(
      html,
      /<div class="live-picture showing"><div class="live-slot"><\/div>/,
    );
    assert.match(
      html,
      /<span class="live-badge">.*<b>LIVE<\/b><span class="live-fps"><\/span>/,
    );
    assert.match(
      html,
      /data-laser="camera:near" title="Nah"><img src="data:image\/jpeg;base64,AAAA" alt=""><span>Nah · Standbild · tippen für Livebild<\/span>/,
    );
    assert.doesNotMatch(html, /live-again/);
    // Without a picture yet, a line says why, never an empty black box; without a still, the icon.
    const waiting = livePanelHtml(
      {
        ...sheet,
        camera: "near",
        status: { state: "unavailable", camera: "near" },
      },
      "en",
    );
    assert.match(waiting, /<div class="live-picture">/);
    assert.match(
      waiting,
      /<p class="live-note" role="status">Live video not available/,
    );
    assert.match(waiting, /data-laser="live-again">Try again/);
    assert.match(
      waiting,
      /data-laser="camera:far" title="Overview"><span class="live-still-icon">/,
    );
    // The picture of another camera, or none yet, isn't shown as this one's.
    assert.match(
      livePanelHtml({ ...sheet, stats: { ...STATS, camera: "near" } }),
      /<div class="live-picture">/,
    );
    assert.match(
      livePanelHtml({ ...sheet, stats: { ...STATS, frames: 0 } }),
      /<div class="live-picture">/,
    );
    assert.doesNotMatch(
      livePanelHtml({
        ...sheet,
        status: { state: "elsewhere", camera: "far" },
        unsupported: true,
      }),
      /live-again/,
    );
  });
});

/** A decoded picture of the fake decoder. */
interface FakeFrame extends Frame {
  closed: boolean;
}

/** A player with a fake decoder that the test steers, and what it did. */
function player(supported = true) {
  const decoders: (Decoder & {
    configured: string[];
    chunks: { type: string; timestamp: number }[];
    output: (frame: FakeFrame) => void;
    fail: (error: unknown) => void;
    queue: number;
    reset(): void;
  })[] = [];
  const shown: [number, BedCamera][] = [];
  const reports: PlayerReport[] = [];
  const scheduled: (() => void)[] = [];
  const asked: string[] = [];
  let resolveSupport: ((ok: boolean) => void)[] = [];
  const clock = { now: 0 };
  // Whether the next drawing fails, as where the canvas is gone.
  const canvas = { fails: false };
  const deps = {
    decoder: (
      output: (frame: FakeFrame) => void,
      fail: (error: unknown) => void,
    ) => {
      const decoder = {
        state: "unconfigured",
        queue: 0,
        get decodeQueueSize() {
          return this.queue;
        },
        configured: [] as string[],
        chunks: [] as { type: string; timestamp: number }[],
        output,
        fail,
        configure(config: { codec: string }) {
          this.state = "configured";
          this.configured.push(config.codec);
        },
        decode(chunk: unknown) {
          this.chunks.push(chunk as { type: string; timestamp: number });
        },
        reset() {
          this.state = "unconfigured";
        },
        close() {
          this.state = "closed";
        },
      };
      decoders.push(decoder);
      return decoder;
    },
    chunk: (init: { type: string; timestamp: number }) => init,
    supported: (codec: string) => {
      asked.push(codec);
      return new Promise<boolean>((resolve) => resolveSupport.push(resolve));
    },
    schedule: (run: () => void) => scheduled.push(run),
    show: (frame: FakeFrame, camera: BedCamera) => {
      if (canvas.fails) {
        throw new Error("The canvas is gone.");
      }
      shown.push([frame.timestamp, camera]);
    },
    now: () => clock.now,
    tell: (report: PlayerReport) => reports.push(report),
  };
  const live = new LivePlayer<FakeFrame>(deps);
  const frame = (timestamp: number): FakeFrame => ({
    timestamp,
    // As a VideoFrame, which has no size once it is closed.
    get displayWidth() {
      return this.closed ? 0 : 1280;
    },
    get displayHeight() {
      return this.closed ? 0 : 720;
    },
    closed: false,
    close() {
      this.closed = true;
    },
  });
  return {
    live,
    decoders,
    shown,
    reports,
    scheduled,
    asked,
    clock,
    canvas,
    frame,
    /** Answers the question of the codec, as isConfigSupported does. */
    async answer(ok = supported) {
      const waiting = resolveSupport;
      resolveSupport = [];
      for (const resolve of waiting) {
        resolve(ok);
      }
      await Promise.resolve();
      await Promise.resolve();
    },
    /** Draws at the next frame of the screen. */
    draw() {
      const runs = scheduled.splice(0);
      for (const run of runs) {
        run();
      }
    },
  };
}

const unit = (
  n: number,
  key: boolean,
  camera: BedCamera = "far",
  bytes = key ? unitOf(SPS, PPS, IDR) : unitOf(SLICE),
): LiveUnit => ({ n, camera, key, unit: bytes });

describe("the player of the worker", () => {
  it("checks the codec once, decodes from the IDR on, and draws the newest picture", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    test.live.unit(unit(2, false));
    assert.deepEqual(test.asked, ["avc1.42001f"]);
    assert.equal(test.decoders.length, 0);
    await test.answer();
    const [decoder] = test.decoders;
    assert.ok(decoder);
    assert.deepEqual(decoder.configured, ["avc1.42001f"]);
    assert.deepEqual(
      decoder.chunks.map(({ type, timestamp }) => [type, timestamp]),
      [
        ["key", FRAME_TIME],
        ["delta", 2 * FRAME_TIME],
      ],
    );
    // The next IDR of the same codec asks nothing more.
    test.live.unit(unit(3, true));
    assert.equal(decoder.chunks.length, 3);
    // Two pictures before the screen draws: only the newer shows, the other is freed.
    const first = test.frame(FRAME_TIME);
    decoder.output(first);
    decoder.output(test.frame(2 * FRAME_TIME));
    assert.equal(first.closed, true);
    assert.equal(test.scheduled.length, 1);
    test.clock.now = 100;
    test.draw();
    assert.deepEqual(test.shown, [[2 * FRAME_TIME, "far"]]);
    assert.deepEqual(test.live.stats(), {
      fps: 1,
      frames: 1,
      dropped: 1,
      camera: "far",
      width: 1280,
      height: 720,
    });
    // The first picture is told at once; the next ones a few times a second.
    assert.equal(test.reports.at(-1)?.stats.frames, 1);
    decoder.output(test.frame(3 * FRAME_TIME));
    test.draw();
    assert.equal(test.reports.at(-1)?.stats.frames, 1);
    test.clock.now = 100 + TELL_GAP;
    test.live.tick();
    assert.equal(test.reports.at(-1)?.stats.frames, 2);
    // Nothing new: nothing told.
    const told = test.reports.length;
    test.live.tick();
    assert.equal(test.reports.length, told);
    // A picture that no unit of this video made, as after a reset, goes unseen.
    const stray = test.frame(99 * FRAME_TIME);
    decoder.output(stray);
    assert.equal(stray.closed, true);
    assert.equal(test.shown.length, 2);
  });

  it("skips to the next IDR after a gap, a decoder behind, or a failure", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    await test.answer();
    const [decoder] = test.decoders;
    assert.ok(decoder);
    test.live.unit(unit(3, false));
    assert.equal(decoder.chunks.length, 1);
    decoder.queue = 5;
    test.live.unit(unit(4, false));
    assert.equal(decoder.chunks.length, 1);
    decoder.queue = 0;
    test.live.unit(unit(5, true));
    assert.equal(decoder.chunks.length, 2);
    // A broken unit: the decoder fails, and a new one starts at the next IDR, whose
    // codec it checks again.
    decoder.fail(new Error("broken"));
    test.live.unit(unit(6, false));
    test.live.unit(unit(7, true));
    assert.deepEqual(test.asked, ["avc1.42001f", "avc1.42001f"]);
    await test.answer();
    assert.equal(test.decoders.length, 2);
    assert.equal(test.live.stats().dropped, 3);
  });

  it("holds units while it checks a codec, as many as it may", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    for (let n = 2; n <= HELD + 5; n += 1) {
      test.live.unit(unit(n, false));
    }
    await test.answer();
    assert.equal(test.decoders[0]?.chunks.length, HELD);
    assert.equal(test.live.stats().dropped, 5);
  });

  it("says once that this computer can't decode the video", async () => {
    const test = player(false);
    test.live.unit(unit(1, true));
    test.live.unit(unit(2, false));
    await test.answer();
    assert.equal(test.reports.at(-1)?.unsupported, true);
    assert.equal(test.decoders.length, 0);
    // The same codec again asks nothing; its units are skipped.
    test.live.unit(unit(3, true));
    test.live.unit(unit(4, false));
    assert.deepEqual(test.asked, ["avc1.42001f"]);
    assert.equal(test.live.stats().dropped, 4);
  });

  it("takes another camera from its IDR on, with its own codec", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    await test.answer();
    const near = unitOf(nal(0x67, 0x4d, 0x00, 0x28), PPS, IDR);
    test.live.unit(unit(2, true, "near", near));
    assert.deepEqual(test.asked, ["avc1.42001f", "avc1.4d0028"]);
    await test.answer();
    const [decoder] = test.decoders;
    assert.deepEqual(decoder?.configured, ["avc1.42001f", "avc1.4d0028"]);
    decoder?.output(test.frame(2 * FRAME_TIME));
    test.draw();
    assert.deepEqual(test.shown, [[2 * FRAME_TIME, "near"]]);
  });

  it("forgets the video when it stops, the check of a codec too", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    // Stopped while it checks: the answer comes too late to count.
    test.live.reset();
    await test.answer();
    assert.equal(test.decoders.length, 0);
    test.live.unit(unit(2, true));
    await test.answer();
    const [decoder] = test.decoders;
    decoder?.output(test.frame(2 * FRAME_TIME));
    // A stop before the screen draws drops the picture that waits.
    test.live.reset();
    test.draw();
    assert.deepEqual(test.shown, []);
    assert.equal(decoder?.state, "unconfigured");
    assert.deepEqual(test.reports.at(-1)?.stats, NO_STATS);
    // A closed decoder is not reset, and a new one comes at the next video.
    test.live.close();
    assert.equal(decoder?.state, "closed");
    test.live.reset();
    test.live.unit(unit(3, true));
    await test.answer();
    assert.equal(test.decoders.length, 2);
  });

  it("frees a picture whose drawing fails", async () => {
    const test = player();
    test.live.unit(unit(1, true));
    await test.answer();
    const picture = test.frame(FRAME_TIME);
    test.decoders[0]?.output(picture);
    test.canvas.fails = true;
    assert.throws(() => test.draw(), /The canvas is gone/);
    assert.equal(picture.closed, true);
    assert.equal(test.live.stats().frames, 0);
  });
});

describe("the mesh of the picture on the bed", () => {
  it("has two triangles to a cell, its corners in the clip's coordinates", () => {
    const mesh = meshOf(PLACE);
    assert.deepEqual(
      [...mesh.positions],
      [-1, 1, 0, 1, 1, 1, -1, -1, 0, -1, 1, -1],
    );
    assert.deepEqual([...mesh.indices], [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]);
    assert.equal(mesh.uv.length, 12);
    assert.ok(Math.abs((mesh.uv[2] as number) - 0.5) < 1e-6);
    assert.deepEqual([mesh.width, mesh.height], [1000, 500]);
  });

  it("goes where something shows its camera", () => {
    assert.deepEqual(targetsOf("far", { bed: true, picture: "far" }, PLACE), {
      bed: true,
      picture: true,
    });
    assert.deepEqual(targetsOf("near", { bed: true, picture: null }, PLACE), {
      bed: false,
      picture: false,
    });
    assert.deepEqual(targetsOf("far", { bed: true, picture: null }, null), {
      bed: false,
      picture: false,
    });
  });
});

describe("the still pictures for a phone", () => {
  it("lie for the overview camera and stand for the close camera, turned as it is mounted", () => {
    assert.deepEqual(phoneStillBox("far"), { width: 640, height: 360 });
    assert.deepEqual(phoneStillBox("near"), { width: 360, height: 640 });
    assert.equal(1000 / PHONE_STILL.every, 10);
  });
});
