import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { followPoint } from "../src/shared/document/follow.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  type Draft,
  parsePath,
  toPathData,
} from "../src/shared/document/path-data.ts";
import {
  pointsAlong,
  SMOOTH_TOLERANCE,
  smoothEdit,
  smoothPart,
  smoothTolerance,
  staircaseOf,
  staircaseSteps,
} from "../src/shared/document/smooth-path.ts";
import { cpuTime } from "./cpu-time.ts";

type Point = [number, number];

/** The parts of path data, which must be a path. */
const parts = (d: string): Draft[] => {
  const made = parsePath(d);
  assert.ok(made);
  return made;
};

/** The one part of path data. */
const part = (d: string): Draft => parts(d)[0] as Draft;

/** Points as path data, closed where asked. */
const pathOf = (points: readonly Point[], closed: boolean) =>
  `M${points.map(([x, y]) => `${x} ${y}`).join(" L")}${closed ? " Z" : ""}`;

/**
 * The edges of the pixels of a circle round a centre, as a trace of a picture of few
 * pixels draws it: a line along the edges of the pixels a size apart, with steps.
 */
function pixelCircle(cx: number, cy: number, r: number, size = 1): string {
  const points: Point[] = [];
  for (let at = 0; at < 1440; at += 1) {
    const angle = (at / 1440) * 2 * Math.PI;
    const point: Point = [
      size * Math.round((cx + r * Math.cos(angle)) / size),
      size * Math.round((cy + r * Math.sin(angle)) / size),
    ];
    const last = points.at(-1);
    if (last && last[0] === point[0] && last[1] === point[1]) {
      continue;
    }
    if (last && last[0] !== point[0] && last[1] !== point[1]) {
      points.push([point[0], last[1]]);
    }
    points.push(point);
  }
  const [first, last] = [points[0] as Point, points.at(-1) as Point];
  if (first[0] === last[0] && first[1] === last[1]) {
    points.pop();
  }
  return pathOf(points, true);
}

/** How far the points of a part lie off a circle at most. */
function offCircle(made: Draft, cx: number, cy: number, r: number): number {
  return Math.max(
    ...pointsAlong(made, 0.05).map(([x, y]) =>
      Math.abs(Math.hypot(x - cx, y - cy) - r),
    ),
  );
}

/** A ring of 60 sharp spikes between radius 9 and 10: a pattern, not pixels. */
const SPIKES = pathOf(
  Array.from({ length: 60 }, (_, at): Point => {
    const angle = (at / 60) * 2 * Math.PI;
    const r = at % 2 ? 10 : 9;
    return [50 + r * Math.cos(angle), 50 + r * Math.sin(angle)];
  }),
  true,
);

/** A battlement of 20 teeth of 1 mm along the top of a block: a pattern too. */
const BATTLEMENT = `${pathOf(
  Array.from({ length: 20 }, (_, at): Point[] => [
    [at, 0],
    [at, 1],
    [at + 0.5, 1],
    [at + 0.5, 0],
  ]).flat(),
  false,
)} L20 0 L20 5 L0 5 Z`;

/** A zigzag of teeth 0.7 mm high, slanted: a pattern as well. */
const ZIGZAG = pathOf(
  Array.from({ length: 41 }, (_, at): Point => [at * 0.7, at % 2 ? 0.7 : 0]),
  false,
);

/** A slight wobble of a line, as a trace of a picture made larger turns its steps. */
const WOBBLE = pathOf(
  Array.from(
    { length: 81 },
    (_, at): Point => [at * 0.1, 0.1 * Math.sin((at * 0.1 * Math.PI) / 1)],
  ),
  false,
);

/** A circle of radius 10 round 50, 50 in four curves. */
const CIRCLE =
  "M60 50 C60 55.5228 55.5228 60 50 60 C44.4772 60 40 55.5228 40 50 C40 44.4772 44.4772 40 50 40 C55.5228 40 60 44.4772 60 50 Z";

describe("the points along a path", () => {
  it("puts points a step apart along lines and curves, a closed part without its first again", () => {
    const rounded = (points: readonly (readonly number[])[]) =>
      points.map((point) =>
        point.map((value) => Math.round(value * 1e9) / 1e9),
      );
    assert.deepEqual(rounded(pointsAlong(part("M0 0 L10 0"), 2)), [
      [0, 0],
      [2, 0],
      [4, 0],
      [6, 0],
      [8, 0],
      [10, 0],
    ]);
    assert.deepEqual(pointsAlong(part("M0 0 L4 0 L4 4 L0 4 Z"), 4), [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ]);
    const curve = pointsAlong(part("M0 0 C0 10 10 10 10 0"), 1);
    assert.ok(curve.length > 20);
    assert.deepEqual(curve.at(-1), [10, 0]);
  });
});

describe("the steps of stairs in a path", () => {
  it("counts the steps of pixels, and finds how long they are", () => {
    const stairs = staircaseOf(parts(pixelCircle(50, 50, 10)), 1.5);
    assert.ok(stairs.steps >= 20);
    assert.equal(stairs.size, 1);
    assert.ok(staircaseSteps(pixelCircle(50, 50, 10), 1.5) >= 20);
    // Open stairs too.
    assert.deepEqual(
      staircaseOf(
        parts("M0 0 L1 0 L1 1 L2 1 L2 2 L3 2 L3 3 L4 3 L4 4 L5 4 L5 5"),
        1.5,
      ),
      { steps: 8, size: 1 },
    );
    // A slight wobble is a step as well.
    const wobble = staircaseOf(parts(WOBBLE), 2).size;
    assert.ok(wobble !== null && Math.abs(wobble - 1) < 0.05);
  });

  it("finds none on a circle, nor in data that isn't a path, and steps longer than asked are none", () => {
    assert.deepEqual(staircaseOf(parts(CIRCLE), 1.5), {
      steps: 0,
      size: null,
    });
    assert.equal(staircaseSteps("nonsense", 1), 0);
    assert.equal(staircaseOf(parts(pixelCircle(50, 50, 10, 3)), 1).steps, 0);
  });

  it("counts teeth and battlements as steps, but finds no pixels in them", () => {
    for (const pattern of [SPIKES, BATTLEMENT, ZIGZAG]) {
      const found = staircaseOf(parts(pattern), 2);
      assert.ok(found.steps > 10, pattern);
      assert.equal(found.size, null, pattern);
    }
  });
});

describe("a path made smooth", () => {
  it("makes a circle of the steps of its pixels, round within a tenth of its pixels", () => {
    const stairs = part(pixelCircle(50, 50, 10));
    const made = smoothPart(stairs, 0.75);
    assert.ok(made);
    assert.ok(made.closed);
    assert.ok(made.anchors.length <= 8);
    assert.ok(offCircle(made, 50, 50, 10) < 0.1);
    assert.equal(staircaseOf([made], 1.5).steps, 0);
  });

  it("keeps the corners of a square, and makes open stairs one line", () => {
    const square = smoothPart(part("M0 0 L20 0 L20 20 L0 20 Z"), 0.1);
    assert.ok(square);
    assert.equal(toPathData([square]), "M 0 0 L 20 0 L 20 20 L 0 20 Z");
    const line = smoothPart(
      part("M0 0 L1 0 L1 1 L2 1 L2 2 L3 2 L3 3 L4 3 L4 4 L5 4 L5 5"),
      0.75,
    );
    assert.ok(line);
    assert.equal(line.closed, false);
    assert.deepEqual(line.anchors.at(-1)?.at, [5, 5]);
    assert.ok(line.anchors.length <= 3);
    // A corner right after the start stays, and the start too.
    const hook = smoothPart(part("M0 0 L0.1 0 L0.1 10 L10 10 Z"), 0.75);
    assert.ok(hook);
    assert.deepEqual(hook.anchors[0]?.at, [0, 0]);
    assert.deepEqual(hook.anchors.at(-1)?.at, [10, 10]);
  });

  it("keeps a part too small for the tolerance, and one that the smooth line would stray from", () => {
    assert.equal(smoothPart(part("M0 0 L0.2 0 L0.2 0.2 Z"), 0.1), null);
    // Teeth 1 mm high and a quarter of a mm apart: smoothed, they would go.
    const teeth = pathOf(
      Array.from({ length: 41 }, (_, at): Point => [at * 0.25, at % 2 ? 1 : 0]),
      false,
    );
    assert.equal(smoothPart(part(teeth), 0.3), null);
  });

  it("finds the tolerance from the steps of the pixels, and keeps patterns at a tenth of a mm", () => {
    assert.equal(smoothTolerance(parts(pixelCircle(50, 50, 10))), 0.75);
    // Steps of 1.8 mm: at most 1 mm.
    assert.equal(smoothTolerance(parts(pixelCircle(50, 50, 18, 1.8))), 1);
    for (const shape of [CIRCLE, SPIKES, BATTLEMENT, ZIGZAG]) {
      assert.equal(smoothTolerance(parts(shape)), SMOOTH_TOLERANCE);
    }
  });
});

/** A path of its id and its data, with more where given. */
const path = (
  id: string,
  d: string,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    d,
    ...more,
  }) as DrawObject;

/** A document of objects on its first layer, with a group named "Muster". */
function drawn(...objects: DrawObject[]): Document {
  return applyAll(createDocument({ width: 300, height: 300 }), [
    { type: "add-group", group: { id: "g1", name: "Muster" } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

describe("smoothing paths in a document", () => {
  it("smooths each path in its place on the artboard, in one step, and keeps what stays", () => {
    const document = drawn(
      path("stairs", pixelCircle(0, 0, 10), {
        transform: [1, 0, 0, 1, 50, 50],
        group: "g1",
      }),
      path("square", "M100 100 L120 100 L120 120 L100 120 Z"),
      path("dot", "M5 5 L5.2 5 L5.2 5.2 Z"),
    );
    const made = smoothEdit(document, ["stairs", "square", "dot", "layer-1"]);
    assert.ok(made);
    assert.equal(made.label, "Smooth 3 path(s)");
    assert.equal(stepLabel(made.label, "de"), "3 Pfad(e) glätten");
    assert.equal(made.tolerance, 0.75);
    assert.equal(made.done.smoothed, 2);
    assert.equal(made.done.kept, 1);
    assert.ok(made.done.points.after < made.done.points.before);
    assert.ok(made.done.steps.before >= 20);
    assert.equal(made.done.steps.after, 0);
    // Only the stairs change: the square is the same, the dot too small.
    assert.equal(made.operations.length, 1);
    const [update] = made.operations as [Operation & { type: "update-object" }];
    assert.equal(update.id, "stairs");
    assert.deepEqual(update.patch.transform, [1, 0, 0, 1, 0, 0]);
    const smooth = parts(update.patch.d as string)[0] as Draft;
    assert.ok(offCircle(smooth, 50, 50, 10) < 0.1);
  });

  it("keeps a hole that follows an edge in its place, on the edge that is one line then", () => {
    // Stairs of 1 mm up a slope, whose sides are each a step, and a hole on one of them.
    const steps = Array.from(
      { length: 30 },
      (_, at) => `L${at + 1} ${at} L${at + 1} ${at + 1}`,
    );
    const document = drawn(path("slope", `M0 0 ${steps.join(" ")} L0 30 Z`), {
      ...path("hole", ""),
      kind: "ellipse",
      radiusX: 1,
      radiusY: 1,
      transform: [1, 0, 0, 1, 15, 14.5],
      follows: { id: "slope", side: 29, at: 0.5 },
    } as DrawObject);
    const made = smoothEdit(document, ["slope"], 1);
    const after = applyAll(document, made?.operations ?? []).document;
    const place = followPoint(
      after,
      after.objects.hole?.follows as NonNullable<DrawObject["follows"]>,
    ) as Point;
    const before = followPoint(document, {
      id: "slope",
      side: 29,
      at: 0.5,
    }) as Point;
    assert.ok(
      Math.hypot(place[0] - before[0], place[1] - before[1]) < 1,
      `${place} for ${before}`,
    );
  });

  it("takes a tolerance where given, and has nothing to smooth without a path", () => {
    const document = drawn(path("stairs", pixelCircle(50, 50, 10)));
    assert.equal(smoothEdit(document, ["stairs"], 0.3)?.tolerance, 0.3);
    assert.equal(smoothEdit(document, ["layer-1", "gone"]), null);
  });
});

describe("smoothing paths from the menu and the chat", () => {
  it("offers the command on a selection with paths, in German too", () => {
    const state = {
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
      paths: true,
    };
    const ids = contextMenu(state).flatMap((item) =>
      "separator" in item ? [] : [item.id],
    );
    assert.ok(ids.includes("smooth-paths"));
    assert.ok(
      contextMenu(state, "de").some(
        (item) => !("separator" in item) && item.label === "Pfade glätten",
      ),
    );
  });

  it("smooths the paths of a group in one step, and says what it did", async () => {
    const space: Workspace = {
      history: new History(
        drawn(
          path("stairs", pixelCircle(50, 50, 10), { group: "g1" }),
          path("dot", "M5 5 L5.2 5 L5.2 5.2 Z", { group: "g1" }),
          {
            id: "photo",
            kind: "image",
            name: "Photo",
            transform: [1, 0, 0, 1, 0, 0],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 10,
            height: 10,
            src: "data:image/png;base64,AAAA",
          } as DrawObject,
        ),
      ),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "smooth_path");
    assert.ok(tool);
    const call = (input: object) =>
      tool.run(space, input as never) as Promise<Record<string, unknown>>;
    const done = await call({ ids: ["Muster"] });
    assert.equal(done.changed, true);
    assert.equal(done.tolerance, 0.75);
    assert.equal(done.smoothed, 1);
    assert.equal(done.kept, 1);
    assert.deepEqual(
      (done.steps as { after: number }).after,
      0,
      "no steps are left",
    );
    assert.equal(space.history.steps.at(-1)?.label, "Smooth 2 path(s)");
    // The dot alone stays as it is: no step.
    assert.equal((await call({ ids: ["dot"], tolerance: 0.1 })).changed, false);
    assert.equal(space.history.steps.length, 1);
    await assert.rejects(call({ ids: ["photo"] }), /only paths are smoothed/);
  });
});

describe("many paths made smooth", () => {
  it("take a moment, as each line is compared with the one beside it", () => {
    const outline = pixelCircle(0, 0, 2, 0.2);
    const objects = Object.fromEntries(
      Array.from({ length: 400 }, (_, at): [string, DrawObject] => [
        `path-${at + 1}`,
        {
          id: `path-${at + 1}`,
          kind: "path",
          name: `Path ${at + 1}`,
          d: outline,
          transform: [1, 0, 0, 1, (at % 20) * 6, Math.floor(at / 20) * 6],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      ]),
    );
    const document: Document = { ...createDocument(), objects };
    let made: ReturnType<typeof smoothEdit> = null;
    const took = cpuTime(() => {
      made = smoothEdit(document, Object.keys(objects));
    });
    // Before, each point went through a grid of all the lines near it: 7 seconds.
    assert.ok(took < 3_500, `${took} ms`);
    const { done } = made as unknown as NonNullable<
      ReturnType<typeof smoothEdit>
    >;
    assert.equal(done.smoothed, 400);
    assert.equal(done.steps.after, 0);
  });
});
