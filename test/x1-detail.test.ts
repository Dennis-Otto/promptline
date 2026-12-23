/**
 * The detail photos and the photos of the alignment marks that the X1's close camera takes
 * once the red dot measured the height. The fixtures are in x1-bench.ts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import {
  BED_Z,
  DOT_ZERO_Z,
  type Laser,
  LID,
  MARK_SCALE,
  MARK_WINDOW,
  type MarkShot,
  MOSAIC_LIGHT_WAIT,
  MOSAIC_SETTLE,
  MOVE,
  SCALES,
  SECONDS_PER_MARK,
  type Vision,
  workVision,
} from "../src/main/x1/laser.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Point } from "../src/shared/document/bed.ts";
import {
  AREA,
  bench,
  markOn,
  nearBench,
  PAIRED,
  passing,
  problem,
  service,
} from "./x1-bench.ts";
import type { Json } from "./x1-fakes.ts";

describe("a measurement of the height by the red dot", () => {
  it("takes a detail photo once the user lets the head move: a grid of photos of the close camera, the light on for all, and home", async () => {
    const { x1, clock, laser, moves } = bench();
    const plans: unknown[] = [];
    const steps: unknown[][] = [];
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(
        AREA,
        3,
        async (plan) => {
          plans.push(plan);
          return true;
        },
        (done, of, so) =>
          steps.push(
            so
              ? [
                  done,
                  of,
                  so.src.slice(0, 22),
                  so.x,
                  so.y,
                  so.width,
                  so.height,
                  so.camera,
                  so.thickness,
                ]
              : [done, of],
          ),
      ),
    );
    assert.deepEqual(plans, [
      {
        area: AREA,
        stops: [
          [215, 160],
          [285, 160],
        ],
        scale: 8,
        seconds: 17,
      },
    ]);
    assert.deepEqual(moves, [
      { x: 215, y: 160 },
      { x: 285, y: 160 },
      { x: 0, y: 0 },
    ]);
    // After each photo, the detail photo so far, small, as a PNG that is clear where
    // no photo lies yet.
    assert.deepEqual(steps, [
      [0, 2],
      [1, 2, "data:image/png;base64,", 100, 50, 200, 100, "near", 3],
      [2, 2, "data:image/png;base64,", 100, 50, 200, 100, "near", 3],
    ]);
    // The head came to rest before each photo.
    assert.equal(clock.waits.filter((ms) => ms === MOSAIC_SETTLE).length, 2);
    assert.equal(made.result, "taken");
    const { capture, stops } = made as Extract<
      typeof made,
      { result: "taken" }
    >;
    assert.equal(stops, 2);
    assert.deepEqual(
      [
        capture.photo.camera,
        capture.photo.x,
        capture.photo.y,
        capture.photo.width,
        capture.photo.height,
        capture.photo.thickness,
      ],
      ["near", 100, 50, 200, 100, 3],
    );
    assert.match(capture.photo.src, /^data:image\/jpeg;base64,/);
    // The fill light of the close camera on before the first photo, and back after the last.
    assert.deepEqual(x1.puts[0], ["near", 200]);
    assert.deepEqual(x1.puts.at(-1), ["near", 0]);
    assert.equal(laser.status().busy, false);
  });

  it("lays, matches and joins its photos in the thread of the work as it does here", async () => {
    const asked: string[] = [];
    const work: Work = {
      run: async (job, input, progress) => {
        asked.push(job);
        return inlineWork.run(job, input, progress);
      },
    };
    const take = async (vision: Vision | null) => {
      const { clock, laser, encoded, previews } = bench({ vision });
      const made = await passing(
        clock,
        MOSAIC_LIGHT_WAIT,
        laser.captureMosaic(AREA, 3, async () => true),
      );
      return { made, encoded, previews };
    };
    // The camera's own vision here, and the same functions in the thread.
    const there = await take(workVision(work));
    const here = await take(null);
    assert.deepEqual(there, here);
    // Each photo laid, how they lie against each other, the detail photo joined, and
    // the material found on it.
    assert.deepEqual(asked, [
      "laid",
      "laid",
      "mosaicFit",
      "mosaicImage",
      "onBed",
    ]);
  });

  it("moves nothing where the user declines, the area lies beyond the bed, or the lid is open", async () => {
    const { x1, laser, moves } = bench();
    assert.deepEqual(
      await laser.captureMosaic(null, 3, async (plan) => {
        // The whole bed, at a scale that keeps the photo within its pixels.
        assert.deepEqual(
          [plan.stops.length, plan.scale, plan.seconds],
          [18, 6.37, 129],
        );
        return false;
      }),
      { result: "declined" },
    );
    await assert.rejects(
      laser.captureMosaic(
        { x: 700, y: 0, width: 10, height: 10 },
        3,
        async () => true,
      ),
      problem("out-of-reach"),
    );
    x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      laser.captureMosaic(AREA, 3, async () => true),
      problem("lid-open"),
    );
    assert.deepEqual(moves, []);
    await assert.rejects(
      service().laser.captureMosaic(AREA, 3, async () => true),
      problem("pairing"),
    );
  });

  it("ends after the photo of the moment when cancelled, and the head goes home also when a photo fails", async () => {
    const cancelled = bench();
    const made = await passing(
      cancelled.clock,
      MOSAIC_LIGHT_WAIT,
      cancelled.laser.captureMosaic(
        AREA,
        3,
        async () => true,
        (done) => {
          if (done === 1) {
            cancelled.laser.cancelMosaic();
          }
        },
      ),
    );
    assert.deepEqual(made, { result: "cancelled", done: 1, of: 2 });
    assert.deepEqual(cancelled.moves, [
      { x: 215, y: 160 },
      { x: 0, y: 0 },
    ]);
    assert.deepEqual(cancelled.x1.puts.at(-1), ["near", 0]);
    // The next one starts afresh.
    const again = await passing(
      cancelled.clock,
      MOSAIC_LIGHT_WAIT,
      cancelled.laser.captureMosaic(AREA, 3, async () => true),
    );
    assert.equal(again.result, "taken");
    // The camera fails at the second photo; the light of the laser can't be read.
    const failing = bench();
    let snaps = 0;
    failing.x1.answers.set("/v1/platform/camera/snap", () => {
      snaps += 1;
      return snaps === 2
        ? { code: 5, message: "camera busy" }
        : { code: 0, data: { filename: "near.jpg" } };
    });
    failing.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: {},
    });
    await assert.rejects(
      failing.laser.captureMosaic(AREA, 3, async () => true),
      /camera busy/,
    );
    assert.deepEqual(failing.moves, [
      { x: 215, y: 160 },
      { x: 285, y: 160 },
      { x: 0, y: 0 },
    ]);
    assert.equal(failing.laser.status().busy, false);
  });

  it("stops where the user opens the lid meanwhile: the head stays where it is, and the light goes back", async () => {
    /** A bench whose lid the user opens once the head stopped for the first photo. */
    const opened = () => {
      const made = bench();
      made.x1.answers.set(LID, () => ({
        code: 0,
        data: { lidStatus: made.moves.length > 0 ? 1 : 0 },
      }));
      return made;
    };
    const mosaic = opened();
    await assert.rejects(
      mosaic.laser.captureMosaic(AREA, 3, async () => true),
      problem("lid-open"),
    );
    assert.deepEqual(mosaic.moves, [{ x: 215, y: 160 }]);
    assert.deepEqual(mosaic.x1.puts.at(-1), ["near", 0]);
    assert.equal(mosaic.laser.status().busy, false);
    const marks = opened();
    await assert.rejects(
      marks.laser.captureMarks(
        [
          [150, 100],
          [250, 100],
        ],
        3,
        async () => true,
      ),
      problem("lid-open"),
    );
    assert.equal(marks.moves.length, 1);
    assert.deepEqual(marks.x1.puts.at(-1), ["near", 0]);
  });

  it("leaves the detail photo clear where a photo's frame misses it, as where the head can't stop for it", async () => {
    // A camera 400 mm right of the head: the head stops at the left edge of the bed,
    // and the frame lies far right of the area.
    const { clock, laser, encoded } = bench({
      record: { ...PAIRED, near: [400, 0] },
    });
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(AREA, 3, async () => true),
    );
    assert.equal(made.result, "taken");
    const image = encoded.at(-1) as Rgba;
    assert.ok(image.data.every((value) => value === 0));
  });

  it("lays a detail photo where what lies on the material lies, such as an engraving", async () => {
    // A mark on 6 mm plywood on the honeycomb, the bed down, where two photos overlap.
    const mark: Point = [210, 100];
    const { clock, laser, encoded } = nearBench(mark, DOT_ZERO_Z - BED_Z + 6);
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMosaic(
        { x: 150, y: 70, width: 150, height: 60 },
        6,
        async () => true,
      ),
    );
    const { capture, stops } = made as Extract<
      typeof made,
      { result: "taken" }
    >;
    assert.equal(stops, 2);
    const [x, y] = markOn(encoded.at(-1) as Rgba, SCALES.near, [
      capture.photo.x,
      capture.photo.y,
    ]);
    // Before, each photo was made straight at the board that the camera was calibrated
    // on, some 90 mm above the material with the bed down, so that it showed the bed at
    // 57 % of its size; its pixels were read as if the photo weren't turned, and it lay
    // 95 mm left of and 80 mm above the head across the bed: the mark wasn't on the
    // detail photo at all, and the photo of the next test put its mark 52.7 mm off.
    assert.ok(
      Math.hypot(x - mark[0], y - mark[1]) < 0.3,
      `The mark lies at ${x}, ${y}.`,
    );
  });

  it("photographs each alignment mark close once the user lets the head move, the light on for all, and home", async () => {
    // A mark of a print on 3 mm card on the honeycomb, the bed down.
    const mark: Point = [210, 100];
    const { x1, clock, laser, moves } = nearBench(mark, DOT_ZERO_Z - BED_Z + 3);
    const asked: unknown[] = [];
    const steps: string[] = [];
    const made = await passing(
      clock,
      MOSAIC_LIGHT_WAIT,
      laser.captureMarks(
        [mark, [215, 105]],
        3,
        async (move) => {
          asked.push(move);
          return true;
        },
        (done, of) => steps.push(`${done}/${of}`),
      ),
    );
    assert.deepEqual(asked, [
      { kind: "marks", stops: 2, seconds: 2 * SECONDS_PER_MARK + 3 },
    ]);
    assert.deepEqual(steps, ["0/2", "1/2", "2/2"]);
    assert.equal(made.result, "taken");
    const { shots } = made as Extract<typeof made, { result: "taken" }>;
    const shot = shots[0] as MarkShot;
    assert.deepEqual(shot.at, mark);
    assert.equal(shot.scale, MARK_SCALE);
    assert.equal(shot.image.width, MARK_WINDOW * MARK_SCALE);
    assert.deepEqual(shot.corner, [
      mark[0] - MARK_WINDOW / 2,
      mark[1] - MARK_WINDOW / 2,
    ]);
    // The mark lies in the middle of its photo, where the camera looked straight down.
    const [x, y] = markOn(shot.image, MARK_SCALE, shot.corner);
    assert.ok(
      Math.hypot(x - mark[0], y - mark[1]) < 0.2,
      `The mark lies at ${x}, ${y}.`,
    );
    // Two stops, then home; each after the head came to rest; the light back after.
    assert.equal(moves.length, 3);
    assert.deepEqual(moves.at(-1), { x: 0, y: 0 });
    assert.equal(clock.waits.filter((ms) => ms === MOSAIC_SETTLE).length, 2);
    assert.deepEqual(x1.puts[0], ["near", 200]);
    assert.deepEqual(x1.puts.at(-1), ["near", 0]);
    assert.equal(laser.status().busy, false);
  });

  it("moves nothing for the marks where the user declines or the lid is open, gives none a camera can't see, and goes home when a photo fails", async () => {
    const { x1, laser, moves } = bench();
    assert.deepEqual(
      await laser.captureMarks([[150, 100]], 3, async () => false),
      { result: "declined" },
    );
    x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      laser.captureMarks([[150, 100]], 3, async () => true),
      problem("lid-open"),
    );
    assert.deepEqual(moves, []);
    // A camera far right of the head, left of it, below or above it: the head stops at
    // the edge of the bed, and the frame misses the point; the light of the laser can't
    // be read.
    for (const near of [
      [400, 0],
      [-700, 0],
      [0, 400],
      [0, -500],
    ] as Point[]) {
      const far = bench({ record: { ...PAIRED, near } });
      far.x1.answers.set("/v1/project/peripheral/fill-light", {
        code: 0,
        data: {},
      });
      const missed = await far.laser.captureMarks(
        [[150, 100]],
        3,
        async () => true,
        undefined,
        2.5,
      );
      assert.deepEqual(missed, { result: "taken", shots: [null] }, `${near}`);
    }
    // The camera fails: the head goes home all the same.
    const failing = bench();
    failing.x1.answers.set("/v1/platform/camera/snap", {
      code: 5,
      message: "camera busy",
    });
    failing.x1.answers.set("/v1/project/peripheral/fill-light", {
      code: 0,
      data: {},
    });
    await assert.rejects(
      failing.laser.captureMarks([[150, 100]], 3, async () => true),
      /camera busy/,
    );
    assert.deepEqual(failing.moves.at(-1), { x: 0, y: 0 });
    assert.equal(failing.laser.status().busy, false);
  });

  it("fails where the link to the laser drops between its photos, asks nothing more of it, and works again after", async () => {
    const take = {
      mosaic: (laser: Laser) =>
        laser.captureMosaic(AREA, 3, async () => true) as Promise<unknown>,
      marks: (laser: Laser) =>
        laser.captureMarks(
          [
            [150, 100],
            [250, 100],
          ],
          3,
          async () => true,
        ),
    };
    for (const run of Object.values(take)) {
      const { x1, laser, moves } = bench();
      const moved = x1.answers.get(MOVE) as (request: Json) => Json;
      x1.answers.set(MOVE, (request) => {
        const answer = moved(request);
        if (moves.length === 2) {
          x1.sockets[x1.opened.lastIndexOf("instruction")]?.drop("Gone.");
        }
        return answer;
      });
      await assert.rejects(run(laser), problem("closed"));
      // The second stop was the last thing that it heard: neither home nor the light.
      assert.equal(moves.length, 2);
      assert.equal(x1.requests.at(-1)?.url, MOVE);
      assert.equal(laser.status().busy, false);
      x1.answers.set(MOVE, moved);
      assert.equal(((await run(laser)) as { result: string }).result, "taken");
      assert.deepEqual(moves.at(-1), { x: 0, y: 0 });
    }
  });
});
