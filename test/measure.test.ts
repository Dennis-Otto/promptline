import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect } from "../src/renderer/inspector.ts";
import type { PathBounds } from "../src/renderer/tools/select.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  apart,
  boxOfIds,
  fitCircle,
  freeRectangle,
  LISTED_BOXES,
  measureReport,
  outlineBox,
  partsApart,
  ROUND,
  refit,
  roundOf,
  roundOfLoop,
} from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { outlinesOf, type Point } from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

/** A path of points, closed unless said. */
function pathOf(
  id: string,
  points: readonly Point[],
  closed = true,
  extra: Partial<DrawObject> = {},
): DrawObject {
  const [first, ...rest] = points.map(([x, y]) => `${x} ${y}`);
  return {
    id,
    name: id,
    kind: "path",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d: `M${first} ${rest.map((point) => `L${point}`).join(" ")}${closed ? " Z" : ""}`,
    ...extra,
  } as DrawObject;
}

/** A rectangle at a place. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/** The points of a circle, one each degree as given, from the angle given. */
function circlePoints(
  cx: number,
  cy: number,
  r: number,
  from = 0,
  to = 360,
  step = 2,
): Point[] {
  const points: Point[] = [];
  for (let angle = from; angle < to; angle += step) {
    const turn = (angle * Math.PI) / 180;
    points.push([cx + r * Math.cos(turn), cy + r * Math.sin(turn)]);
  }
  return points;
}

/**
 * A bauble of 80 mm with a hanger of 8 by 12 mm on top: a circle round (50, 60) open
 * at the top between x 46 and 54, where the hanger stands.
 */
function bauble(): Point[] {
  const top = 60 - Math.sqrt(40 * 40 - 4 * 4);
  const gap = (Math.asin(4 / 40) * 180) / Math.PI;
  // From the right of the hanger round by the bottom to its left, clockwise on the screen.
  const arc = circlePoints(50, 60, 40, -90 + gap, 270 - gap, 1);
  return [...arc, [46, top], [46, top - 12], [54, top - 12], [54, top]];
}

/** A drawing of 300 by 200 mm with objects on its one layer. */
function drawing(
  objects: readonly DrawObject[],
  more: Partial<Document> = {},
): Document {
  const document = { ...createDocument({ width: 300, height: 200 }), ...more };
  return applyAll(
    document,
    objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ).document;
}

/** A text whose outline the window hasn't made yet. */
const unshaped = {
  id: "words",
  name: "Words",
  kind: "text",
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
  text: "Probe",
  fontFamily: "Inter",
  fontSize: 10,
} as DrawObject;

/** The welcome document with its star and circle grouped as Shapes. */
function grouped(): Document {
  return applyAll(welcomeDocument(), [
    { type: "add-group", group: { id: "group-1", name: "Shapes" } },
    { type: "update-object", id: "star", patch: { group: "group-1" } },
    { type: "update-object", id: "circle", patch: { group: "group-1" } },
  ]).document;
}

/** Whether two numbers are within a tolerance of each other. */
function near(actual: number, expected: number, within: number) {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not within ${within} of ${expected}`,
  );
}

describe("the box of what is drawn", () => {
  it("goes by the outline of a curve, not by its handles", () => {
    const arch = {
      ...pathOf("arch", []),
      d: "M0 40 C0 0 40 0 40 40 Z",
      transform: [1, 0, 0, 1, 10, 10],
    } as DrawObject;
    const checked = boxOf(arch);
    const tight = outlineBox(arch);
    assert.ok(checked && tight);
    // The handles reach 10 mm above the arch, which the box of the check leaves out too.
    assert.equal(checked.y, 20);
    near(tight.y, 20, 0.05);
    near(tight.height, 30, 0.05);
    assert.deepEqual([tight.x, tight.width], [10, 40]);
  });

  it("measures a path that is moved, scaled or mirrored to the same numbers as point by point", () => {
    const curve = {
      ...pathOf("curve", []),
      d: "M0 40 C0 0 40 0 40 40 Q20 60 3.3 41.7 Z M50 5 L61.25 -7",
    } as DrawObject;
    for (const transform of [
      [1, 0, 0, 1, 0, 0],
      [1, 0, 0, 1, 10.1, -3.7],
      [2.5, 0, 0, 0.3, 7, 9],
      [-1, 0, 0, 1, 100, 0],
      [1, 0, 0, -1.75, 0, 33.3],
    ] as const) {
      const moved = { ...curve, transform } as DrawObject;
      const { loops, lines } = outlinesOf(moved);
      const points = [...loops, ...lines].flat();
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      assert.deepEqual(outlineBox(moved), {
        x,
        y,
        width: Math.max(...xs) - x,
        height: Math.max(...ys) - y,
      });
    }
    // A path of no line, moved or turned, has no box.
    const dot = { ...curve, d: "M0 0" } as DrawObject;
    assert.equal(outlineBox(dot), null);
    assert.equal(outlineBox({ ...dot, transform: [0, 1, -1, 0, 0, 0] }), null);
  });

  it("frames a picture by its corners as it is turned, and a text without its outline not at all", () => {
    const photo = {
      id: "photo",
      name: "Photo",
      kind: "image",
      transform: [0, 1, -1, 0, 50, 10],
      style: DEFAULT_STYLE,
      process: null,
      width: 20,
      height: 10,
      src: "data:image/png;base64,AAAA",
    } as DrawObject;
    assert.deepEqual(outlineBox(photo), {
      x: 40,
      y: 10,
      width: 10,
      height: 20,
    });
    assert.equal(outlineBox(unshaped), null);
    const document = drawing([photo, rect("box", 60, 50, 10, 10)]);
    assert.deepEqual(boxOfIds(document, ["photo", "box"]), {
      x: 40,
      y: 10,
      width: 30,
      height: 50,
    });
    assert.equal(boxOfIds(document, ["missing"]), null);
    assert.equal(boxOfIds(document, []), null);
  });
});

describe("the round part", () => {
  it("is the circle through points, and none for points on a line", () => {
    const circle = fitCircle([
      [0, 0],
      [2, 0],
      [1, 1],
    ]);
    assert.ok(circle);
    near(circle.cx, 1, 1e-9);
    near(circle.cy, 0, 1e-9);
    near(circle.r, 1, 1e-9);
    assert.equal(
      fitCircle([
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
      null,
    );
  });

  it("is fitted again to the points near the circle, and stays where those lie on a line", () => {
    const circle = { cx: 0, cy: 0, r: 10 };
    const line: Point[] = Array.from({ length: 10 }, (_, at) => [
      -0.1 + at * 0.02,
      10,
    ]);
    const far: Point[] = [
      [30, 30],
      [-30, 30],
      [30, -30],
      [-30, -30],
      [0, 40],
    ];
    assert.equal(refit([...line, ...far], circle), circle);
    const better = refit(circlePoints(5, 5, 20), { cx: 4, cy: 6, r: 18 });
    near(better.cx, 5, 1e-6);
    near(better.cy, 5, 1e-6);
    near(better.r, 20, 1e-6);
  });

  it("measures a bauble without its hanger, as the outer diameter", () => {
    const round = roundOfLoop(bauble());
    assert.ok(round);
    near(round.diameter, 80, 0.05);
    near(round.centre[0], 50, 0.05);
    near(round.centre[1], 60, 0.05);
    assert.ok(round.roundness > 0.8 && round.roundness < 1);
    // A circle alone is round all along.
    const plain = roundOfLoop(circlePoints(0, 0, 25));
    assert.ok(plain);
    near(plain.diameter, 50, 0.02);
    assert.equal(plain.roundness, 1);
  });

  it("tells a square, whose first point lies twice, from a round part, and has none on a line", () => {
    const square = roundOfLoop([
      [0, 0],
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    assert.ok(square);
    assert.ok(square.roundness < ROUND);
    assert.equal(
      roundOfLoop([
        [0, 0],
        [10, 0],
        [20, 0],
      ]),
      null,
    );
  });

  it("is that of the largest closed outline of the objects, and none without one", () => {
    const document = drawing([
      pathOf("small", circlePoints(20, 20, 5)),
      pathOf("large", circlePoints(100, 100, 30)),
      pathOf(
        "line",
        [
          [0, 0],
          [50, 50],
        ],
        false,
      ),
    ]);
    const round = roundOf(document, ["large", "small", "line"]);
    assert.ok(round);
    near(round.diameter, 60, 0.05);
    assert.equal(roundOf(document, ["line"]), null);
  });
});

describe("how far apart two parts are", () => {
  const document = drawing([
    rect("a", 10, 10, 20, 20),
    rect("b", 50, 10, 20, 20),
    rect("crossing", 20, 20, 20, 20),
    rect("inside", 15, 15, 5, 5),
    pathOf(
      "line",
      [
        [100, 100],
        [150, 100],
      ],
      false,
    ),
    unshaped,
  ]);

  it("goes outline to outline and middle to middle", () => {
    assert.deepEqual(apart(document, ["a"], ["b"]), {
      outline: 20,
      centres: 40,
      dx: 40,
      dy: 0,
      overlap: false,
    });
    const crossing = apart(document, ["a"], ["crossing"]);
    assert.equal(crossing?.outline, 0);
    assert.equal(crossing?.overlap, true);
  });

  it("overlaps where one lies inside the other, either way round", () => {
    const one = apart(document, ["inside"], ["a"]);
    const other = apart(document, ["a"], ["inside"]);
    assert.equal(one?.outline, 5);
    assert.equal(one?.overlap, true);
    assert.equal(other?.overlap, true);
  });

  it("takes open lines, and nothing for a part that draws nothing", () => {
    const line = apart(document, ["line"], ["b"]);
    near(line?.outline as number, Math.hypot(30, 70), 1e-9);
    assert.equal(line?.overlap, false);
    assert.equal(apart(document, ["b"], ["line"])?.overlap, false);
    assert.equal(apart(document, ["words"], ["a"]), null);
    assert.equal(apart(document, ["a"], ["missing"]), null);
  });

  it("overlaps where a part lies on a group, however many of its outlines are round it", () => {
    const plaque = drawing([
      rect("plaque", 0, 0, 100, 60),
      rect("frame", 5, 5, 90, 50),
      rect("on it", 45, 25, 10, 10),
      // A ring whose hole is as wide as the frame, and what lies in the hole.
      pathOf("ring", [[0, 0]], true, {
        d: "M200 0 h60 v60 h-60 Z M210 10 v40 h40 v-40 Z",
      }),
      rect("in the hole", 225, 25, 10, 10),
    ]);
    const group = ["plaque", "frame"];
    assert.equal(apart(plaque, group, ["on it"])?.overlap, true);
    assert.equal(apart(plaque, ["on it"], group)?.overlap, true);
    assert.equal(apart(plaque, group, ["on it"])?.outline, 20);
    const hole = apart(plaque, ["ring"], ["in the hole"]);
    assert.equal(hole?.overlap, false);
    assert.equal(hole?.outline, 15);
  });

  it("finds the least distance among many outlines, and between long ones", () => {
    // Circles of many points and of few, beside each other in rows, the nearest two in
    // the middle of both groups.
    const circles = (id: string, left: number, points: number, inner: number) =>
      Array.from({ length: 12 }, (_, at) => {
        const [x, y] = [left + (at % 3) * 20, Math.floor(at / 3) * 20];
        const r = at === inner ? 9 : 6;
        return pathOf(
          `${id}${at}`,
          Array.from({ length: points }, (_, n): [number, number] => [
            x + r * Math.cos((2 * Math.PI * n) / points),
            y + r * Math.sin((2 * Math.PI * n) / points),
          ]),
          true,
        );
      });
    for (const points of [8, 400]) {
      const document = drawing([
        ...circles("a", 0, points, 5),
        ...circles("b", 70, points, 3),
      ]);
      const ids = Object.keys(document.objects);
      const [one, other] = ["a", "b"].map((id) =>
        ids.filter((each) => each.startsWith(id)),
      ) as [string[], string[]];
      // Between the middles at 40, 20 and 70, 20, each of a radius of 9 mm.
      near(apart(document, one, other)?.outline as number, 12, 1e-9);
      near(apart(document, other, one)?.outline as number, 12, 1e-9);
      assert.equal(apart(document, one, other)?.overlap, false);
    }
  });

  it("goes by the teeth of two long outlines, and by the nearest of several shapes", () => {
    // Two zigzags one under the other, whose teeth reach far into each other.
    const zigzag = (id: string, y: number) =>
      pathOf(
        id,
        Array.from({ length: 200 }, (_, at): [number, number] => [
          at,
          y + (at % 2) * 20,
        ]),
        false,
      );
    const teeth = drawing([zigzag("lower", 105), zigzag("upper", 100)]);
    near(
      apart(teeth, ["lower"], ["upper"])?.outline as number,
      5 / Math.hypot(1, 20),
      1e-9,
    );
    // One to the right, and one across the corner that is farther.
    const boxes = drawing([
      rect("a", 0, 0, 10, 10),
      rect("right", 22, 0, 10, 10),
      rect("corner", 20, 20, 10, 10),
    ]);
    assert.equal(apart(boxes, ["a"], ["right", "corner"])?.outline, 12);
    // One between the shapes of the other part, and one that crosses the farther of them.
    const crossed = drawing([
      rect("between", 40, 0, 5, 5),
      rect("on it", 95, 0, 10, 10),
      rect("left", 0, 0, 10, 10),
      rect("far", 100, 0, 10, 10),
    ]);
    const both = apart(crossed, ["between", "on it"], ["left", "far"]);
    assert.equal(both?.outline, 0);
    assert.equal(both?.overlap, true);
  });

  it("measures two groups of thousands of shapes at once", () => {
    const shapes = (id: string, left: number) =>
      Array.from({ length: 3000 }, (_, at) =>
        pathOf(
          `${id}${at}`,
          circlePoints(
            left + (at % 60) * 5,
            Math.floor(at / 60) * 5,
            2,
            0,
            360,
            15,
          ),
        ),
      );
    const document = drawing([...shapes("a", 0), ...shapes("b", 310)]);
    const ids = Object.keys(document.objects);
    const spent = cpuClock();
    const between = apart(document, ids.slice(0, 3000), ids.slice(3000));
    near(between?.outline as number, 11, 1e-9);
    // Each outline of one part against every point of the other took half a minute.
    assert.ok(spent() < 2000);
  });

  it("is kept for a selection of two parts, as the inspector shows it", () => {
    const welcome = grouped();
    // The star and the circle are one group, and so one part.
    assert.equal(partsApart(welcome, ["star", "circle"]), null);
    const pair = partsApart(welcome, ["star", "circle", "frame"]);
    assert.equal(pair?.overlap, true);
    assert.equal(partsApart(welcome, ["star", "circle", "frame"]), pair);
    assert.equal(partsApart(document, ["a", "b"])?.outline, 20);
  });
});

describe("the largest empty rectangle", () => {
  it("is the whole plate where it is empty", () => {
    assert.deepEqual(freeRectangle(drawing([]), 0), {
      plate: 0,
      x: 0,
      y: 0,
      width: 300,
      height: 200,
      area: 60_000,
      share: 1,
    });
  });

  it("leaves out what is drawn and what lies inside it, to a cell", () => {
    const free = freeRectangle(drawing([rect("half", 0, 0, 150, 200)]), 0);
    assert.ok(free);
    near(free.x, 150, 0.75 * 2);
    near(free.x + free.width, 300, 1e-9);
    assert.equal(free.height, 200);
    // A rectangle on its own in the middle of the plate leaves the larger side.
    const middle = freeRectangle(
      drawing([rect("middle", 100, 50, 50, 100)]),
      0,
    );
    assert.ok(middle);
    near(middle.x, 150, 0.75 * 2);
    near(middle.width, 150, 0.75 * 2);
    assert.equal(
      freeRectangle(drawing([rect("all", 0, 0, 300, 200)]), 0),
      null,
    );
  });

  it("keeps on the first plate within the zone of the material, and helpers don't count", () => {
    const zone: Point[] = [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
    const free = freeRectangle(
      drawing([rect("guide", 0, 0, 300, 200, { helper: true })], {
        bed: { shown: false, kept: false, zone: [zone] },
      }),
      0,
    );
    assert.ok(free);
    near(free.width, 100, 0.75);
    near(free.height, 80, 0.75);
    assert.equal(free.share, (free.width * free.height) / 60_000);
  });

  it("finds it on a later plate, which no zone holds", () => {
    const free = freeRectangle(
      drawing([rect("there", 330, 0, 100, 200)], {
        plates: 2,
        bed: {
          shown: false,
          kept: false,
          zone: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
            ],
          ],
        },
      }),
      1,
    );
    assert.ok(free);
    assert.equal(free.plate, 1);
    // The second plate begins 330 mm across, the space beside a plate of 300 mm.
    near(free.x, 430, 0.75 * 2);
    near(free.x + free.width, 630, 1e-9);
  });

  it("is that of the plate's own machine, with its share of it", () => {
    const free = freeRectangle(
      drawing([rect("there", 365, 0, 330, 210)], {
        plates: 2,
        plateMachines: ["", "o1"],
      }),
      1,
    );
    // Below what covers the upper half of the O1's board of 330 × 420 mm.
    assert.equal(free?.x, 365);
    assert.equal(free?.width, 330);
    near(free?.height as number, 210, (2 * 420) / 400);
    near(free?.share as number, 0.5, 0.005);
  });
});

describe("the report of measure", () => {
  it("measures objects, groups and layers, together and apart, with their round parts", () => {
    const report = measureReport(grouped(), ["Shapes", "frame"], {
      diameter: true,
    }) as Record<string, unknown> & {
      parts: Record<string, unknown>[];
    };
    const [shapes, frame] = report.parts;
    assert.deepEqual(
      [shapes?.name, shapes?.id, shapes?.kind, shapes?.objects],
      ["Shapes", "group-1", "group", 2],
    );
    assert.equal(frame?.kind, undefined);
    assert.deepEqual(
      [frame?.x, frame?.y, frame?.width, frame?.height],
      [20, 20, 260, 160],
    );
    assert.equal(typeof frame?.diameter, "number");
    assert.ok((frame?.roundness as number) < ROUND);
    assert.deepEqual(report.together, {
      x: 20,
      y: 20,
      width: 260,
      height: 160,
    });
    // The shapes lie inside the frame, 20 mm off it at the nearest.
    assert.deepEqual(report.apart, {
      outline: 20,
      centres: 6.19,
      dx: 5,
      dy: 3.65,
      overlap: true,
    });
    assert.equal("free" in report, false);
    const layer = measureReport(grouped(), ["Cut"]).parts?.[0];
    assert.deepEqual([layer?.kind, layer?.objects], ["layer", 1]);
  });

  it("says what draws nothing, has no diameter without a closed outline, and finds the free rest", () => {
    const document = drawing([
      unshaped,
      { ...unshaped, id: "more", name: "More" } as DrawObject,
      pathOf(
        "line",
        [
          [0, 0],
          [50, 0],
        ],
        false,
      ),
    ]);
    const report = measureReport(document, ["words", "more"], {
      diameter: true,
    });
    assert.deepEqual(report, {
      parts: [
        { name: "Words", id: "words", drawn: false },
        { name: "More", id: "more", drawn: false },
      ],
    });
    assert.deepEqual(measureReport(document, ["line"], { diameter: true }), {
      parts: [
        {
          name: "line",
          id: "line",
          x: 0,
          y: 0,
          width: 50,
          height: 0,
          diameter: null,
        },
      ],
    });
    const free = measureReport(document, [], { free: 0 }).free;
    assert.equal(free?.plate, 1);
    assert.equal(
      free?.area,
      Math.round((free?.width ?? 0) * (free?.height ?? 0)),
    );
    assert.deepEqual(
      measureReport(drawing([rect("all", 0, 0, 300, 200)]), [], { free: 0 }),
      { free: null },
    );
  });
});

describe("the tools that measure", () => {
  function workspace(document: Document = grouped()) {
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("measure what they are asked, without a step, and refuse a call without anything to measure", () => {
    const { space, call } = workspace();
    const steps = space.history.steps.length;
    const measured = call("measure", {
      ids: ["circle"],
      diameter: true,
    }) as { parts: { diameter: number; roundness: number }[] };
    assert.equal(measured.parts[0]?.diameter, 80);
    assert.equal(measured.parts[0]?.roundness, 1);
    assert.equal(space.history.steps.length, steps);
    const free = call("measure", { free: 1 }) as {
      free: { plate: number };
    };
    assert.equal(free.free.plate, 1);
    assert.throws(() => call("measure"), /Name the objects/);
    assert.throws(() => call("measure", { ids: [] }), /Name the objects/);
    assert.throws(
      () => call("measure", { free: 2 }),
      /There is no plate 2: the drawing takes 1/,
    );
  });

  it("give the boxes of the first of many objects, how many more, and the box of all", () => {
    const count = LISTED_BOXES + 7;
    const ids = Array.from({ length: count }, (_, at) => `part-${at}`);
    const { call } = workspace(
      drawing(ids.map((id, at) => rect(id, at * 3, 10, 2, 2))),
    );
    const measured = call("measure", { ids }) as {
      parts: { id: string }[];
      more: number;
      together: { x: number; width: number };
    };
    assert.deepEqual(
      measured.parts.map((part) => part.id),
      ids.slice(0, LISTED_BOXES),
    );
    assert.equal(measured.more, 7);
    assert.equal(measured.together.width, (count - 1) * 3 + 2);
    // As many as an answer lists come whole.
    const whole = call("measure", { ids: ids.slice(0, LISTED_BOXES) });
    assert.equal("more" in whole, false);
  });

  it("give the box that dimension lines measure", () => {
    const { call } = workspace();
    const made = call("add_dimensions", { ids: ["frame"] });
    assert.deepEqual(
      [made.x, made.y, made.width, made.height],
      [20, 20, 260, 160],
    );
  });
});

describe("the inspector of two parts", () => {
  const bounds: PathBounds = () => [0, 0, 10, 10];

  it("shows how far apart they are, or that they overlap", () => {
    const document = drawing([
      rect("a", 10, 10, 20, 20),
      rect("b", 50, 10, 20, 20),
      rect("inside", 15, 15, 5, 5),
    ]);
    assert.equal(
      inspect(document, ["a", "b"], bounds).detail,
      "60 × 20 mm · 20 mm apart",
    );
    assert.equal(
      inspect(document, ["a", "b"], bounds, "de").detail,
      "60 × 20 mm · 20 mm Abstand",
    );
    assert.equal(
      inspect(document, ["a", "inside"], bounds).detail,
      "20 × 20 mm · overlapping",
    );
    assert.equal(
      inspect(document, ["a", "b", "inside"], bounds).detail,
      "60 × 20 mm",
    );
  });
});
