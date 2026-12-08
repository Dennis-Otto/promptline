import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boxOf } from "../src/shared/document/check.ts";
import type { DrawObject, Id } from "../src/shared/document/model.ts";
import {
  driveNest,
  lookOf,
  type NestProgress,
  type NestResult,
  nestJob,
  placedOf,
  throttled,
} from "../src/shared/document/nest-job.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { blocksNesting, nestParts } from "../src/shared/document/plates.ts";
import { shapeNestEdit } from "../src/shared/document/shape-nest.ts";
import {
  drawing,
  ell,
  frame,
  measure,
  rectangle,
  scenarios,
  tooClose,
} from "./nest-fixtures.ts";

/** A nesting of the parts of a drawing run to its end, with each way that it tried. */
function nestAll(
  document: ReturnType<typeof drawing>,
  ids: readonly Id[],
  turn: boolean,
): { result: NestResult | null; tried: NestProgress[] } {
  const tried: NestProgress[] = [];
  const result = driveNest(
    nestJob({ document, parts: nestParts(document, ids), turn }),
    (progress) => tried.push(progress),
    0,
  );
  return { result, tried };
}

/** The ids of a drawing's objects. */
const idsOf = (document: ReturnType<typeof drawing>) =>
  Object.keys(document.objects);

describe("the smarter nesting", () => {
  it("lays a rectangle drawn at 37° flat where it may turn by the degree", () => {
    const tilted = drawing(120, 70, [rectangle(100, 50, 37)]);
    // Askew, its box is too tall for the board.
    assert.equal(nestAll(tilted, ["p0"], false).result?.left, 1);
    const { result } = nestAll(tilted, ["p0"], true);
    assert.equal(result?.left, 0);
    const done = applyAll(tilted, result?.operations ?? []).document;
    const box = boxOf(done.objects.p0 as DrawObject);
    assert.ok(box && Math.abs(box.width - 100) < 0.05, JSON.stringify(box));
    assert.ok(box && Math.abs(box.height - 50) < 0.05, JSON.stringify(box));
    // Where it went, and how far it turned: from 37° to a quarter turn.
    const [part] = result?.placed ?? [];
    assert.equal(part?.id, "p0");
    assert.equal(part?.plate, 0);
    assert.ok([53, 143, 233, 323].includes(part?.degrees as number));
    assert.ok(Math.abs((part?.x as number) - (box?.x as number)) < 0.01);
    assert.ok(Math.abs((part?.y as number) - (box?.y as number)) < 0.01);
  });

  it("locks L shapes into each other, in much less than their boxes take", () => {
    const ells = drawing(
      300,
      200,
      Array.from({ length: 4 }, () => ell(40, 40, 10)),
    );
    for (const turn of [false, true]) {
      const { result } = nestAll(ells, idsOf(ells), turn);
      assert.equal(result?.left, 0);
      const done = applyAll(ells, result?.operations ?? []).document;
      const boxes = idsOf(ells).map(
        (id) =>
          boxOf(done.objects[id] as DrawObject) as NonNullable<
            ReturnType<typeof boxOf>
          >,
      );
      const width =
        Math.max(...boxes.map((box) => box.x + box.width)) -
        Math.min(...boxes.map((box) => box.x));
      const height =
        Math.max(...boxes.map((box) => box.y + box.height)) -
        Math.min(...boxes.map((box) => box.y));
      // Four boxes of 40 mm with the gap of 2 mm between them take 82 × 82 mm at least.
      assert.ok(width * height < 0.7 * 82 * 82, `${width} × ${height}`);
      // Turning lays them as tightly as the grain does, or tighter.
      assert.ok((result?.remnant ?? 0) >= 0.8, `${result?.remnant}`);
      assert.deepEqual(
        tooClose(
          done,
          idsOf(ells).map((id) => [id]),
          2,
        ),
        [],
      );
    }
  });

  it("leaves one large rest of the material, which the measure finds too", () => {
    const squares = drawing(
      300,
      200,
      Array.from({ length: 4 }, () => rectangle(40, 40)),
    );
    const { result } = nestAll(squares, idsOf(squares), false);
    const done = applyAll(squares, result?.operations ?? []).document;
    // The squares lie along one edge, and the rest beside them is one rectangle of
    // more than four fifths of the room.
    assert.ok((result?.remnant ?? 0) > 0.8, `${result?.remnant}`);
    const rest = result?.rest as NonNullable<NestResult["rest"]>;
    assert.ok(rest.width * rest.height > 0.8 * 294 * 194);
    // The free rectangle that the exact geometry finds is as large, give or take a cell.
    const measured = measure(
      done,
      idsOf(squares).map((id) => [id]),
      0,
      3,
    );
    assert.ok(Math.abs(measured.remnantShare - (result?.remnant ?? 0)) < 0.02);
  });

  it("lays parts into the holes of a frame, clear of its edges by the gap", () => {
    const parts = drawing(160, 160, [
      frame(150, 110),
      rectangle(40, 40),
      rectangle(40, 40),
    ]);
    const { result } = nestAll(parts, idsOf(parts), false);
    assert.equal(result?.left, 0);
    const done = applyAll(parts, result?.operations ?? []).document;
    const outer = boxOf(done.objects.p0 as DrawObject) as NonNullable<
      ReturnType<typeof boxOf>
    >;
    // Both squares lie within the frame, in its hole: the board has no room beside it.
    for (const id of ["p1", "p2"]) {
      const box = boxOf(done.objects[id] as DrawObject) as NonNullable<
        ReturnType<typeof boxOf>
      >;
      assert.ok(box.x > outer.x + 20 - 1e-6 && box.y > outer.y + 20 - 1e-6);
    }
    assert.deepEqual(
      tooClose(
        done,
        idsOf(parts).map((id) => [id]),
        2,
      ),
      [],
    );
  });

  it("keeps its gap and margin, and lays onto as many plates as it may", () => {
    const squares = drawing(
      100,
      100,
      Array.from({ length: 6 }, () => rectangle(40, 40)),
    );
    const ids = idsOf(squares);
    const told: NestProgress[] = [];
    const result = driveNest(
      nestJob({
        document: squares,
        parts: nestParts(squares, ids),
        gap: 5,
        margin: 2,
        limit: 2,
        budget: 60_000,
      }),
      (progress) => told.push(progress),
      0,
    );
    // Four on a plate of 100 mm, two on the second, none left out.
    assert.equal(result?.left, 0);
    assert.equal(result?.plates, 2);
    assert.deepEqual(
      result?.placed.map((part) => part.plate),
      [0, 0, 0, 0, 1, 1],
    );
    assert.ok(told.some((progress) => progress.plate === 1));
    const done = applyAll(squares, result?.operations ?? []).document;
    assert.deepEqual(
      tooClose(
        done,
        ids.map((id) => [id]),
        5 - 0.01,
      ),
      [],
    );
    for (const part of result?.placed ?? []) {
      assert.ok(part.x >= 2 - 1e-6 && part.y >= 2 - 1e-6);
    }
  });

  it("keeps to the material that the camera found, on the first plate", () => {
    const board = applyAll(drawing(200, 200, [rectangle(40, 40)]), [
      {
        type: "set-bed",
        bed: {
          shown: false,
          kept: false,
          zone: [
            [
              [100, 100],
              [190, 100],
              [190, 190],
              [100, 190],
            ],
          ],
        },
      },
    ] as Operation[]).document;
    const result = driveNest(
      nestJob({ document: board, parts: [["p0"]] }),
      () => {},
    );
    const [part] = result?.placed ?? [];
    assert.ok((part?.x as number) >= 100 && (part?.y as number) >= 100);
  });

  it("gives the same layout each time for the same parts", () => {
    const [mixed] = scenarios();
    const scenario = mixed as NonNullable<typeof mixed>;
    const once = nestAll(scenario.document, scenario.ids.slice(0, 6), true);
    const again = nestAll(scenario.document, scenario.ids.slice(0, 6), true);
    assert.deepEqual(once.result, again.result);
    assert.deepEqual(
      once.tried.map((progress) => [progress.tried, progress.best]),
      again.tried.map((progress) => [progress.tried, progress.best]),
    );
    // Each way that it tried, counted, of the ways that it planned, on the first plate.
    assert.ok(once.tried.length > 3);
    assert.ok(once.tried.every((progress) => progress.plate === 0));
    assert.ok(
      once.tried.every((progress) => progress.tried <= progress.planned),
    );
  });

  it("keeps the best so far where its time runs out, and has nothing without parts", () => {
    const [mixed] = scenarios();
    const scenario = mixed as NonNullable<typeof mixed>;
    let time = 0;
    const steps = nestJob(
      {
        document: scenario.document,
        parts: nestParts(scenario.document, scenario.ids.slice(0, 8)),
        turn: true,
        budget: 10,
      },
      () => {
        time += 6;
        return time;
      },
    );
    const told: NestProgress[] = [];
    const result = driveNest(steps, (progress) => told.push(progress), 0);
    assert.ok(result && result.left === 0);
    assert.ok(told.length < (told[0]?.planned ?? 0));
    assert.equal(
      driveNest(nestJob({ document: scenario.document, parts: [] }), () => {}),
      null,
    );
  });

  it("says where each part went, a group by its id, and only those that moved", () => {
    const before = drawing(200, 200, [
      rectangle(20, 10),
      rectangle(20, 10),
      rectangle(5, 5),
    ]);
    // The pair holds a text whose letters aren't drawn yet, which has no box.
    const grouped = applyAll(before, [
      { type: "add-group", group: { id: "pair", name: "Pair" } },
      { type: "update-object", id: "p0", patch: { group: "pair" } },
      { type: "update-object", id: "p1", patch: { group: "pair" } },
      {
        type: "add-object",
        layer: before.layers[0]?.id as string,
        index: 3,
        object: {
          id: "p3",
          kind: "text",
          name: "Words",
          group: "pair",
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          text: "Hi",
          fontFamily: "Inter",
          fontSize: 8,
        } as unknown as DrawObject,
      },
    ] as Operation[]).document;
    const after = applyAll(grouped, [
      { type: "set-plates", plates: 2 },
      {
        type: "update-object",
        id: "p0",
        patch: { transform: [0, 1, -1, 0, 30, 5] },
      },
      {
        type: "update-object",
        id: "p1",
        patch: { transform: [0, 1, -1, 0, 50, 5] },
      },
      {
        type: "update-object",
        id: "p2",
        patch: { transform: [1, 0, 0, 1, 330, 20] },
      },
    ] as Operation[]).document;
    const placed = placedOf(
      grouped,
      after,
      [["p0", "p1", "p3"], ["p2"], ["gone"]],
      new Set(["p0", "p1"]),
    );
    // The pair turned a quarter round, clockwise, and lies on the first plate.
    assert.deepEqual(placed, [
      { id: "pair", plate: 0, x: 20, y: 5, degrees: 90 },
    ]);
    // A part alone by its own id, on the second plate, from its left edge.
    const [alone] = placedOf(grouped, after, [["p2"]], new Set(["p2"]));
    assert.deepEqual(alone, { id: "p2", plate: 1, x: 110, y: 20, degrees: 0 });
  });

  it("shows the drawing as each way lays it, and tells a way only every so often", () => {
    const squares = drawing(300, 200, [rectangle(40, 40)]);
    const start = lookOf(squares, null);
    assert.deepEqual(start, { kind: "nesting", document: squares, tries: 0 });
    const look = lookOf(squares, {
      plate: 1,
      tried: 3,
      planned: 9,
      best: 0.5,
      operations: [
        {
          type: "update-object",
          id: "p0",
          patch: { transform: [1, 0, 0, 1, 5, 5] },
        },
      ],
    });
    assert.deepEqual(
      [look.tries, look.of, look.best, look.plate],
      [3, 9, 0.5, 1],
    );
    assert.deepEqual(look.document.objects.p0?.transform, [1, 0, 0, 1, 5, 5]);
    let now = 0;
    const told: number[] = [];
    const tell = throttled(
      (value: number) => told.push(value),
      100,
      () => now,
    );
    for (const at of [0, 50, 99, 100, 150, 260]) {
      now = at;
      tell(at);
    }
    assert.deepEqual(told, [0, 100, 260]);
  });
});

describe("what stays in the way of a nesting", () => {
  it("is what the laser makes on a layer that shows, and a helper on any layer", () => {
    const parts = drawing(200, 200, [
      rectangle(20, 20),
      rectangle(20, 20),
      rectangle(20, 20),
    ]);
    const layer = parts.layers[0]?.id as string;
    const document = applyAll(parts, [
      { type: "update-object", id: "p1", patch: { helper: true } },
      { type: "update-object", id: "p2", patch: { variant: "B" } },
      {
        type: "add-layer",
        index: 1,
        layer: {
          id: "hidden",
          name: "Hidden",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
    ] as Operation[]).document;
    assert.equal(blocksNesting(document, "p0"), true);
    assert.equal(blocksNesting(document, "p1"), true);
    // A draft B of a variant is a choice, not a part to make.
    assert.equal(blocksNesting(document, "p2"), false);
    assert.equal(blocksNesting(document, "gone"), false);
    // On a hidden layer, a part is not made, but a helper keeps its place free.
    const hidden = applyAll(document, [
      { type: "move-object", id: "p0", layer: "hidden", index: 0 },
      { type: "move-object", id: "p1", layer: "hidden", index: 1 },
    ] as Operation[]).document;
    assert.equal(blocksNesting(hidden, "p0"), false);
    assert.equal(blocksNesting(hidden, "p1"), true);
    assert.ok(layer);
  });

  it("lays no part on a helper that lies on the artboard, nor in its outline", () => {
    const parts = drawing(100, 100, [rectangle(60, 60), rectangle(30, 30)]);
    // A helper of 60 mm in the corner, which keeps that place of the material free.
    const document = applyAll(parts, [
      {
        type: "update-object",
        id: "p0",
        patch: { helper: true, transform: [1, 0, 0, 1, 3, 3] },
      },
    ] as Operation[]).document;
    const made = shapeNestEdit(
      document,
      ["p1"],
      boxOf,
      2,
      false,
      null,
      3,
      false,
      undefined,
      ["p0"],
    );
    const done = applyAll(document, made?.operations ?? []).document;
    const box = boxOf(done.objects.p1 as DrawObject) as NonNullable<
      ReturnType<typeof boxOf>
    >;
    assert.ok(box.x >= 65 - 1e-6 || box.y >= 65 - 1e-6, JSON.stringify(box));
  });
});
