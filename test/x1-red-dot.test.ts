/**
 * The red dot of the X1 measuring the height of the material: at points, and with the
 * overview camera's photo in one go. The fixtures are in x1-bench.ts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import {
  BED_Z,
  CONFIG,
  COORDINATE,
  DOT_ZERO_Z,
  FORCE_FILE,
  LID,
  MEASURE,
  MEASURE_CLEAR,
  MEASURE_EVENT,
  MEASURE_MODE,
  MEASURE_TIMEOUT,
  MOVE,
  MOVE_TIMEOUT,
  measurePoint,
} from "../src/main/x1/laser.ts";
import { FORCE } from "../src/main/x1/measure.ts";
import type { Piece } from "../src/shared/camera/material.ts";
import { MAX_HEIGHTS, type Point } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";
import {
  asked,
  bench,
  HONEYCOMB,
  PRECISE,
  plain,
  problem,
  ROUGH,
  straightAt,
} from "./x1-bench.ts";
import { type Json, settle } from "./x1-fakes.ts";

describe("a measurement of the height by the red dot", () => {
  it("measures 3 mm plywood at a point as xTool Studio does: the reference precisely, the point roughly, the bed raised, the point precisely, and home", async () => {
    const { x1, laser, state, moves, measured, writes, kept } = bench();
    // 3 mm on the honeycomb, whose top lies 56 mm above the dot's zero.
    assert.deepEqual(await laser.measureHeights([[150, 100]]), [59]);
    // The bed down first, the block, the point, home, the bed up, the point, home, and
    // the bed down again for the camera.
    assert.deepEqual(moves, [
      { v: 0 },
      { x: 43.3, y: 0.8 },
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 87 },
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 0 },
    ]);
    assert.deepEqual(measured, [30, 120.845, 33.845]);
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    assert.deepEqual(
      x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action),
      ["on", "off"],
    );
    // The block precisely, the first look at the point roughly, then the point precisely.
    assert.deepEqual(asked(x1), [PRECISE, ROUGH, PRECISE]);
    // The height counts from the dot's zero, as xTool Studio shows it: the record of
    // the X1 keeps its honeycomb where it was.
    assert.deepEqual(writes, []);
    assert.equal(kept()?.bedZ, BED_Z);
    // Beside the material, the height of the honeycomb itself.
    assert.deepEqual(await bench().laser.measureHeights([[300, 100]]), [56]);
  });

  it("gives the height as xTool Studio shows it, also where the honeycomb lies lower or is out, and never moves the bed of the record", async () => {
    // The X1 on which xTool Studio showed 49.31 mm for 3 mm plywood.
    const studio = bench({ honeycomb: 46.31 });
    assert.deepEqual(await studio.laser.measureHeights([[150, 100]]), [49.31]);
    assert.deepEqual(studio.measured, [30, 130.535, 33.845]);
    assert.deepEqual(studio.writes, []);
    // Without the honeycomb the plywood lies lower, and its height says so.
    const bare = bench({ honeycomb: 20 });
    assert.deepEqual(await bare.laser.measureHeights([[150, 100]]), [23]);
    assert.deepEqual(await bare.laser.measureHeights([[150, 100]]), [23]);
    assert.deepEqual(bare.writes, []);
    assert.equal(bare.kept()?.bedZ, BED_Z);
  });

  it("measures several points in one go, the bed down beneath the head at home after a point that raised it", async () => {
    // 3 mm plywood, a block of 84 mm close to the dot, and the bare honeycomb.
    const { x1, laser, moves, measured, state } = bench({
      material: ([x]) => (x > 250 && x < 350 ? 84 : x > 100 && x < 200 ? 3 : 0),
    });
    assert.deepEqual(
      await laser.measureHeights([
        [150, 100],
        [300, 100],
        [400, 200],
      ]),
      [59, 140, 56],
    );
    assert.deepEqual(moves, [
      { v: 0 },
      { x: 43.3, y: 0.8 },
      // The plywood far below the dot: the bed rises beneath the head at home.
      { x: 226.6, y: 150.3 },
      { x: 0, y: 0 },
      { v: 87 },
      { x: 226.6, y: 150.3 },
      // The head home first, then the bed down, before the next point.
      { x: 0, y: 0 },
      { v: 0 },
      // The block close to the dot: measured where it is, the bed down.
      { x: 376.6, y: 150.3 },
      // The honeycomb: the bed rises again.
      { x: 476.6, y: 250.3 },
      { x: 0, y: 0 },
      { v: 90 },
      { x: 476.6, y: 250.3 },
      { x: 0, y: 0 },
      { v: 0 },
    ]);
    assert.deepEqual(
      measured,
      [30, 120.845, 33.845, 39.845, 39.845, 123.845, 33.845],
    );
    assert.deepEqual(asked(x1), [
      PRECISE,
      ROUGH,
      PRECISE,
      ROUGH,
      PRECISE,
      ROUGH,
      PRECISE,
    ]);
    // Measure mode once for all of them, and the bed down at the end.
    assert.equal(
      x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action)
        .join(),
      "on,off",
    );
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    // A point that needs no lift before one that does: nothing goes down between them.
    const rising = bench({
      material: ([x]) => (x > 250 && x < 350 ? 84 : 0),
    });
    assert.deepEqual(
      await rising.laser.measureHeights([
        [300, 100],
        [400, 200],
      ]),
      [140, 56],
    );
    assert.deepEqual(rising.moves.slice(2, 4), [
      { x: 376.6, y: 150.3 },
      { x: 476.6, y: 250.3 },
    ]);
    // Nine points at most in one go.
    const nine = bench({ thick: 84, v: 0 });
    assert.deepEqual(
      await nine.laser.measureHeights(
        Array.from({ length: MAX_HEIGHTS }, (): Point => [150, 100]),
      ),
      Array.from({ length: MAX_HEIGHTS }, () => 140),
    );
  });

  it("measures thick material close to the dot straight away, and where the X1 keeps its own offset", async () => {
    const thick = bench({ thick: 84, v: 0 });
    assert.deepEqual(await thick.laser.measureHeights([[150, 100]]), [140]);
    // The bed already down; no lift, as the rough distance lies within the range.
    assert.equal(
      thick.moves.some((move) => move.v !== undefined),
      false,
    );
    assert.deepEqual(thick.measured, [30, 39.845, 39.845]);
    assert.deepEqual(asked(thick.x1), [PRECISE, ROUGH, PRECISE]);
    const own = bench({
      offset: { laserDotCo2OffsetX: 70, laserDotCo2OffsetY: 45 },
    });
    assert.deepEqual(await own.laser.measureHeights([[150, 100]]), [59]);
    assert.deepEqual(own.moves[2], { x: 220, y: 145 });
    // The constants of the X1's file count where it keeps them.
    const filed = bench({ floor: 170 - (150 + FORCE.c - FORCE.a) + HONEYCOMB });
    filed.x1.files.set(
      FORCE_FILE,
      new TextEncoder().encode(
        JSON.stringify({ CO2: { a: 2.347, b: 149, c: 1.192, delta: 1 } }),
      ),
    );
    assert.deepEqual(await filed.laser.measureHeights([[150, 100]]), [59]);
  });

  it("takes xTool Studio's copy of the constants, and its own where neither is readable", async () => {
    const studio = bench({
      floor: 170 - (150 + FORCE.c - FORCE.a) + HONEYCOMB,
    });
    studio.studio.set(
      FORCE_FILE,
      JSON.stringify({ CO2: { a: 2.347, b: 150, c: 1.192 } }),
    );
    assert.deepEqual(await studio.laser.measureHeights([[150, 100]]), [59]);
    const broken = bench();
    broken.studio.set(FORCE_FILE, "{ not json");
    assert.deepEqual(await broken.laser.measureHeights([[150, 100]]), [59]);
    const refused = bench();
    refused.x1.answers.set(CONFIG, { code: 5 });
    assert.deepEqual(await refused.laser.measureHeights([[150, 100]]), [59]);
  });

  it("refuses no point, more than nine, a point beyond the dot's reach, a bed that can't rise so far, and a height that can't be", async () => {
    const { x1, laser } = bench();
    for (const points of [
      [],
      Array.from({ length: MAX_HEIGHTS + 1 }, (): Point => [150, 100]),
    ]) {
      await assert.rejects(
        laser.measureHeights(points),
        (error: unknown) =>
          problem("refused")(error) &&
          /measures 1 to 9 points at a time/.test((error as Error).message),
      );
    }
    // One point beyond its reach refuses them all.
    await assert.rejects(
      laser.measureHeights([
        [150, 100],
        [600, 100],
      ]),
      problem("out-of-reach"),
    );
    assert.equal(x1.requests.length, 0);
    assert.equal(laser.status().busy, false);
    // The bed lies so low that it would have to rise beyond its travel.
    const low = bench({ floor: 10, thick: 0 });
    await assert.rejects(low.laser.measureHeights([[300, 100]]), /can't rise/);
    assert.equal(
      low.moves.some((move) => (move.v ?? 0) > 0),
      false,
    );
    assert.deepEqual(low.moves.at(-1), { x: 0, y: 0 });
    // A bed lower than its constants say gives a height below zero, which can't be.
    const strange = bench({ thick: -10, floor: 25 });
    await assert.rejects(
      strange.laser.measureHeights([[150, 100]]),
      /can't be/,
    );
    // The bed it raised goes down all the same, beneath the head at home.
    assert.deepEqual(strange.moves.slice(-2), [{ x: 0, y: 0 }, { v: 0 }]);
    // The bed went down after the first point, and a gap at the second lies too deep
    // for it to rise so far: it stays down, and the head goes home.
    const gap = bench({
      material: ([x]) => (x > 100 && x < 200 ? 3 : -70),
    });
    await assert.rejects(
      gap.laser.measureHeights([
        [150, 100],
        [300, 100],
      ]),
      /can't rise/,
    );
    assert.deepEqual(gap.moves.slice(6), [
      { x: 0, y: 0 },
      { v: 0 },
      { x: 376.6, y: 150.3 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
    assert.equal(gap.state.v, 0);
    // Nor does anything move while the lid is open.
    const open = bench();
    open.x1.answers.set(LID, { code: 0, data: { lidStatus: 1 } });
    await assert.rejects(
      open.laser.measureHeights([[150, 100]]),
      problem("lid-open"),
    );
    assert.deepEqual(open.moves, []);
  });

  it("says why the X1 didn't move or measure, and still ends measure mode and goes home", async () => {
    const stuck = bench();
    stuck.x1.answers.set(MOVE, { code: 7, message: "blocked" });
    await assert.rejects(
      stuck.laser.measureHeights([[150, 100]]),
      /refused POST \/v1\/project\/control\/absolute-move: 7 blocked/,
    );
    const lid = bench();
    lid.x1.answers.set(MEASURE, () => {
      lid.x1.push({
        data: [{ name: MEASURE_EVENT, info: { code: 1, message: "lid open" } }],
      });
      return { code: 0 };
    });
    await assert.rejects(
      lid.laser.measureHeights([[150, 100]]),
      /couldn't measure: lid open/,
    );
    assert.deepEqual(lid.state.x, 0);
    assert.equal(
      lid.x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action)
        .join(),
      "on,off",
    );
    for (const info of [{ code: 4 }, { distance: -1 }, "text"]) {
      const odd = bench();
      odd.x1.answers.set(MEASURE, () => {
        odd.x1.push({ data: [{ name: MEASURE_EVENT, info }] });
        return { code: 0 };
      });
      await assert.rejects(
        odd.laser.measureHeights([[150, 100]]),
        /couldn't measure: 4|no distance/,
      );
    }
    // The dot refuses to measure; its result, which never comes, goes quiet in time.
    const busy = bench();
    busy.x1.answers.set(MEASURE, { code: 3, message: "busy" });
    await assert.rejects(
      busy.laser.measureHeights([[150, 100]]),
      /refused POST \/v1\/project\/control\/laserdot-measure: 3 busy/,
    );
    busy.clock.fire(MEASURE_TIMEOUT);
    await settle();
    // Where the head won't go home after all, the height still counts.
    const away = bench({ thick: 84, v: 0, home: false });
    assert.deepEqual(await away.laser.measureHeights([[150, 100]]), [140]);
    assert.deepEqual(away.moves.at(-1), { x: 0, y: 0 });
    const nowhere = bench();
    nowhere.x1.answers.set(COORDINATE, { code: 0, data: { x: 1 } });
    await assert.rejects(
      nowhere.laser.measureHeights([[150, 100]]),
      /where its bed is/,
    );
  });

  it("measures the material where the design lies on it, else at the middle of the largest piece, else deepest inside it", () => {
    const square = (x: number, y: number, size: number): Piece => ({
      loops: [
        [
          [x, y],
          [x + size, y],
          [x + size, y + size],
          [x, y + size],
        ],
      ],
      area: size * size,
      box: { x, y, width: size, height: size },
      grey: 200,
    });
    // A board of 200 mm, its photo's corner 10 mm right and 20 mm down of the zero.
    const board = square(0, 0, 200);
    const corner: Point = [10, 20];
    // The middle of the design, on the board: there.
    assert.deepEqual(measurePoint([board], corner, [60, 70]), [60, 70]);
    // A design beside the board, or too near its edge: the middle of the board.
    assert.deepEqual(measurePoint([board], corner, [300, 70]), [110, 120]);
    assert.deepEqual(
      measurePoint([board], corner, [10 + MEASURE_CLEAR - 1, 70]),
      [110, 120],
    );
    assert.deepEqual(measurePoint([board], corner), [110, 120]);
    // A design on a second, smaller piece counts too.
    const coaster = square(250, 0, 40);
    assert.deepEqual(
      measurePoint([board, coaster], corner, [280, 40]),
      [280, 40],
    );
    // A frame whose middle is a hole: the point deepest inside the frame.
    const frame: Piece = {
      ...board,
      loops: [...board.loops, square(20, 20, 160).loops[0] as Point[]],
    };
    const deepest = measurePoint([frame], [0, 0]) as Point;
    assert.ok(deepest[0] < 20 || deepest[1] < 20 || deepest[0] > 180);
    // Where the dot reaches nothing of it, and without a piece, nowhere.
    assert.equal(measurePoint([square(0, 0, 10)], [-200, -200]), null);
    assert.equal(measurePoint([], corner, [60, 70]), null);
    // A loop of one point only, which no edge goes along.
    const dot: Piece = {
      ...board,
      loops: [
        ...board.loops,
        [
          [50, 50],
          [50, 50],
        ],
      ],
    };
    assert.deepEqual(measurePoint([dot], corner, [100, 100]), [100, 100]);
  });

  it("takes the photo and measures the height of the largest piece on it in one go, once the user lets it", async () => {
    // Material of 3 mm wherever the dot points, which the photo shows as one sheet.
    const { x1, laser, moves, state, encoded, setNow } = bench({
      on: () => true,
    });
    const questions: number[] = [];
    const capture = await laser.captureMeasured(5, async () => {
      questions.push(moves.length);
      // The user answers a minute after the photo was taken.
      setNow("2026-12-05T12:01:00.000Z");
      return true;
    });
    // The user is asked before the head moves, at the middle of the piece.
    assert.deepEqual(questions, [0]);
    assert.deepEqual(capture.measured, {
      result: "measured",
      at: [307.5, 160],
      height: 59,
    });
    assert.deepEqual(asked(x1), [PRECISE, ROUGH, PRECISE]);
    // The same photo, made straight again at the height measured, less the 2 mm that the
    // bed stood raised when it was taken: one shot, which keeps the time it was taken
    // and the thickness given.
    assert.deepEqual(
      [capture.photo.thickness, capture.photo.camera, capture.photo.taken],
      [5, "far", "2026-12-05T12:00:00.000Z"],
    );
    assert.equal(capture.pieces.length, 1);
    assert.equal(
      x1.requests.filter(
        (request) => request.url === "/v1/platform/camera/snap",
      ).length,
      1,
    );
    assert.equal(encoded.length, 2);
    assert.deepEqual(encoded[0], straightAt(BED_Z - 5 - 2));
    assert.deepEqual(encoded[1], straightAt(DOT_ZERO_Z - 59 - 2));
    // The head home and the bed down at the end, as after any measurement.
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 0]);
    assert.equal(laser.status().busy, false);
    // The X1 keeps that photo, which a later height makes straight once more.
    assert.equal(
      (await laser.straightAgain("2026-12-05T12:00:00.000Z", 49.31))?.photo
        .taken,
      "2026-12-05T12:00:00.000Z",
    );
    // Declined: the photo stays, straight for the thickness given, and nothing moves.
    const no = bench({ on: () => true });
    const declined = await no.laser.captureMeasured(5, async () => false);
    assert.deepEqual(declined.measured, {
      result: "declined",
      at: [307.5, 160],
    });
    assert.deepEqual([declined.photo.thickness, no.moves.length], [5, 0]);
    assert.deepEqual(no.encoded, [straightAt(BED_Z - 5 - 2)]);
    // With a height measured before, the photo lies at it until the dot measures anew.
    const before = bench({ on: () => true });
    const kept = await before.laser.captureMeasured(
      5,
      async () => false,
      49.31,
    );
    assert.deepEqual(
      [kept.measured.result, kept.photo.thickness],
      ["declined", 5],
    );
    assert.deepEqual(before.encoded, [straightAt(DOT_ZERO_Z - 49.31 - 2)]);
    const anew = await before.laser.captureMeasured(5, async () => true, 49.31);
    assert.deepEqual(anew.measured, {
      result: "measured",
      at: [307.5, 160],
      height: 59,
    });
    assert.deepEqual(before.encoded.slice(1), [
      straightAt(DOT_ZERO_Z - 49.31 - 2),
      straightAt(DOT_ZERO_Z - 59 - 2),
    ]);
    // No piece on the photo: nobody is asked, nothing moves.
    const dark = bench();
    dark.photos.set(1, plain(400, 200, 5));
    let darkAsked = false;
    const none = await dark.laser.captureMeasured(5, async () => {
      darkAsked = true;
      return true;
    });
    assert.deepEqual(
      [none.measured, none.photo.thickness, darkAsked, dark.moves.length],
      [{ result: "no-piece" }, 5, false, 0],
    );
    // The dot fails: the photo stays, the answer says why, and the head goes home.
    const lid = bench();
    lid.x1.answers.set(MEASURE, () => {
      lid.x1.push({
        data: [{ name: MEASURE_EVENT, info: { code: 1, message: "lid open" } }],
      });
      return { code: 0 };
    });
    const failed = await lid.laser.captureMeasured(5, async () => true);
    assert.deepEqual(failed.measured, {
      result: "failed",
      at: [307.5, 160],
      problem: "refused",
      message: "The laser couldn't measure: lid open.",
    });
    assert.equal(failed.photo.thickness, 5);
    assert.deepEqual([lid.state.x, lid.state.y], [0, 0]);
    // What isn't the X1's own problem is no answer, but an error.
    const odd = bench();
    odd.x1.answers.set(MEASURE, () => {
      throw new Error("odd");
    });
    await assert.rejects(
      odd.laser.captureMeasured(5, async () => true),
      /^Error: odd$/,
    );
    assert.equal(odd.laser.status().busy, false);
  });

  it("lets capture_bed take a second photo of the same material on the same bed at the height measured with the first, asking nothing and moving no head", async () => {
    // Material of 3 mm wherever the dot points, which the photo shows as one sheet.
    const { x1, clock, laser, moves, encoded } = bench({ on: () => true });
    const asked: unknown[] = [];
    const space: Workspace = {
      history: new History(createDocument({ width: 615, height: 320 })),
      client: "Test agent",
      changed: () => {},
      laser,
      confirmMove: async (move) => {
        asked.push(move);
        return true;
      },
    };
    const tool = TOOLS.find((each) => each.name === "capture_bed");
    assert.ok(tool);
    /** What a photo of capture_bed cost: questions, head moves, requests to the X1 and time. */
    const cost = async (args: Record<string, unknown>) => {
      const before = [asked.length, moves.length, x1.requests.length];
      const [time, photos] = [clock.time, encoded.length];
      const { text } = (await tool.run(space, args as never)) as ToolImage;
      return {
        text,
        asked: asked.length - (before[0] as number),
        moves: moves.length - (before[1] as number),
        requests: x1.requests.length - (before[2] as number),
        ms: clock.time - time,
        photos: encoded.slice(photos),
      };
    };
    const first = await cost({ thickness: 3 });
    assert.match(first.text, /The red dot measured a height of 59 mm/);
    const second = await cost({ thickness: 3 });
    assert.match(
      second.text,
      /The red dot measured nothing: the height of 59 mm that it measured before still holds/,
    );
    // Asked to measure, the second photo costs what each cost before.
    const anew = await cost({ thickness: 3, measure: true });
    assert.match(anew.text, /The red dot measured a height of 59 mm/);
    // The photo kept at the height lies at it: one straight photo, at 59 mm.
    assert.deepEqual(second.photos, [straightAt(DOT_ZERO_Z - 59)]);
    const { text: _second, photos: _photos, ...kept } = second;
    const { text: _anew, photos: _anewPhotos, ...measured } = anew;
    assert.deepEqual(kept, { asked: 0, moves: 0, requests: 11, ms: 2000 });
    assert.deepEqual(measured, {
      asked: 1,
      moves: 7,
      // The lid is asked for before each move.
      requests: 35,
      ms: 2000,
    });
    // The fake X1 moves and measures at once, so its clock sees only the photo's
    // wait for the light: what the user's answer, the head and the bed take on an
    // X1, two minutes and more in a chat, it doesn't see.
  });

  it("lays a photo of the overview camera where the bed stands raised at the height of the material there", async () => {
    // The link dropped while the bed stood raised, or xTool Studio left it so.
    const { laser, encoded } = bench({ on: () => true, v: 87 });
    await laser.capture("far", 3);
    await laser.capture("far", 3, 59);
    assert.deepEqual(encoded, [
      straightAt(BED_Z - 3 - 87),
      straightAt(DOT_ZERO_Z - 59 - 87),
    ]);
    // Its live picture lies as its photo does.
    const live = await laser.openLive("far", 3);
    live.link.close();
    const down = bench({ v: 0 });
    const flat = await down.laser.openLive("far", 3 + 87);
    flat.link.close();
    assert.deepEqual(live.place, flat.place);
    // Where the X1 doesn't say how high its bed stands, it counts as down.
    for (const answer of [{ code: 5 }, { code: 0, data: { v: "high" } }]) {
      const silent = bench({ v: 87 });
      silent.x1.answers.set(COORDINATE, answer);
      await silent.laser.capture("far", 3);
      assert.deepEqual(silent.encoded, [straightAt(BED_Z - 3)]);
    }
  });

  it("says that the bed may stand raised where the link drops before it went down, and moves nothing by itself later", async () => {
    const { x1, laser, state, moves } = bench();
    const moved = x1.answers.get(MOVE) as (request: Json) => Json;
    x1.answers.set(MOVE, (request) => {
      const answer = moved(request);
      const { coor } = request.data as { coor: { v?: number } };
      if (coor.v) {
        // The bed rises, and the network goes before the X1 says so.
        x1.sockets[x1.opened.lastIndexOf("instruction")]?.drop("Gone.");
      }
      return answer;
    });
    await assert.rejects(
      laser.measureHeights([[150, 100]]),
      (error: unknown) =>
        problem("bed-raised")(error) &&
        (error as Error).message ===
          "Gone. The bed of the X1 may still stand raised: a new measurement lowers it first.",
    );
    assert.equal(state.v, 87);
    assert.deepEqual(moves.at(-1), { v: 87 });
    // A photo meanwhile asks how high the bed stands, and moves nothing either.
    const count = moves.length;
    await laser.capture("far", 3);
    assert.equal(moves.length, count);
    // The next measurement, which the user starts, lowers it first.
    x1.answers.set(MOVE, moved);
    assert.deepEqual(await laser.measureHeights([[150, 100]]), [59]);
    assert.deepEqual(moves[count], { v: 0 });
    assert.equal(state.v, 0);
  });

  it("moves nothing any more once the user opens the lid in the middle of it, not even home", async () => {
    /** A bench whose lid the user opens as it has moved so often. */
    const opened = (after: number) => {
      const made = bench();
      made.x1.answers.set(LID, () => ({
        code: 0,
        data: { lidStatus: made.moves.length >= after ? 1 : 0 },
      }));
      return made;
    };
    // While the dot measures the block of the reference.
    const early = opened(2);
    await assert.rejects(
      early.laser.measureHeights([[150, 100]]),
      problem("lid-open"),
    );
    assert.deepEqual(early.moves, [{ v: 0 }, { x: 43.3, y: 0.8 }]);
    // Measure mode goes off all the same, which moves nothing.
    assert.equal(
      early.x1.requests
        .filter((request) => request.url === MEASURE_MODE)
        .map((request) => (request.data as { action: string }).action)
        .join(),
      "on,off",
    );
    assert.equal(early.laser.status().busy, false);
    // With the bed raised beneath the head at home: it stays up, and the error says so.
    const raised = opened(5);
    await assert.rejects(
      raised.laser.measureHeights([[150, 100]]),
      (error: unknown) =>
        problem("bed-raised")(error) &&
        /^The lid of the laser is open\. The bed of the X1 may still stand raised/.test(
          (error as Error).message,
        ),
    );
    assert.deepEqual(raised.moves.at(-1), { v: 87 });
    assert.equal(raised.state.v, 87);
    // Before the bed rises, it stays down, and nothing is said of it.
    const down = opened(4);
    await assert.rejects(
      down.laser.measureHeights([[150, 100]]),
      problem("lid-open"),
    );
    assert.equal(down.state.v, 0);
  });

  it("says that the bed may stand raised where it doesn't go down after a measurement that went well", async () => {
    const { x1, laser, state } = bench({ v: 0 });
    const moved = x1.answers.get(MOVE) as (request: Json) => Json;
    x1.answers.set(MOVE, (request) =>
      (request.data as { coor: { v?: number } }).coor.v === 0
        ? { code: 7, message: "blocked" }
        : moved(request),
    );
    await assert.rejects(
      laser.measureHeights([[150, 100]]),
      (error: unknown) =>
        problem("bed-raised")(error) &&
        /^The red dot measured, but the bed of the X1 may still stand raised/.test(
          (error as Error).message,
        ),
    );
    assert.deepEqual([state.x, state.y, state.v], [0, 0, 87]);
    // The next measurement, which the user starts, lowers it first.
    x1.answers.set(MOVE, moved);
    assert.deepEqual(await laser.measureHeights([[150, 100]]), [59]);
    assert.equal(state.v, 0);
  });

  it("waits for the X1 only so long", async () => {
    const { x1, clock, laser, moves } = bench();
    // The X1 takes the change of mode, but never says that its mode changed.
    x1.answers.set(MEASURE_MODE, { code: 0 });
    const modes = () =>
      x1.requests.filter((request) => request.url === MEASURE_MODE).length;
    const until = async (done: () => boolean) => {
      while (!done()) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    const measured = laser.measureHeights([[150, 100]]);
    await until(() => modes() === 1);
    clock.fire(MOVE_TIMEOUT);
    // Measure mode goes off all the same, and the head home.
    await until(() => modes() === 2);
    clock.fire(MOVE_TIMEOUT);
    await assert.rejects(measured, /no result in time/);
    assert.deepEqual(moves.at(-1), { x: 0, y: 0 });
  });
});
