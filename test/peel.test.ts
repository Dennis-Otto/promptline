import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  DEFAULT_TAB,
  KISS_STYLE,
  kissLayerBelow,
  linesData,
  near,
  outerLoops,
  PEEL_NAMES,
  peelable,
  peelEdit,
  peelLines,
  peelProblem,
  SHARP,
  tabAt,
  tabbed,
  tabSpots,
  throughLayerOf,
} from "../src/shared/document/peel.ts";
import { running } from "../src/shared/document/running.ts";
import { inside, objectLines } from "../src/shared/document/weeding.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { cpuTime } from "./cpu-time.ts";

/** A closed square of a side from its top left corner, drawn as the screen turns clockwise. */
const square = (x: number, y: number, side = 20): Point[] => [
  [x, y],
  [x + side, y],
  [x + side, y + side],
  [x, y + side],
];

/** A star of five points around a centre, the first point straight up. */
const star = (cx: number, cy: number): Point[] =>
  Array.from({ length: 10 }, (_, at) => {
    const angle = -Math.PI / 2 + (at * Math.PI) / 5;
    const radius = at % 2 ? 8 : 20;
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  });

/** A circle of 72 points around a centre. */
const circle = (cx: number, cy: number, radius = 15): Point[] =>
  Array.from({ length: 72 }, (_, at) => [
    cx + radius * Math.cos((at * Math.PI) / 36),
    cy + radius * Math.sin((at * Math.PI) / 36),
  ]);

/** The distance of a point from the nearest side of a closed outline. */
function fromOutline(point: Point, loop: readonly Point[]): number {
  return Math.min(
    ...loop.map((a, at) => {
      const b = loop[(at + 1) % loop.length] as Point;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const share = Math.max(
        0,
        Math.min(
          1,
          ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) /
            (dx * dx + dy * dy),
        ),
      );
      return Math.hypot(
        point[0] - a[0] - share * dx,
        point[1] - a[1] - share * dy,
      );
    }),
  );
}

/** The doubled area of a closed outline, its sign by the way it turns. */
const area = (loop: readonly Point[]) =>
  Math.abs(
    loop.reduce((sum, [x, y], at) => {
      const [nx, ny] = loop[(at + 1) % loop.length] as Point;
      return sum + x * ny - nx * y;
    }, 0),
  ) / 2;

/** A path object of closed outlines, on the artboard. */
const shape = (id: string, loop: readonly Point[], group?: string): Path => ({
  id,
  kind: "path",
  name: id,
  transform: [1, 0, 0, 1, 0, 0],
  style: DEFAULT_STYLE,
  process: null,
  ...(group ? { group } : {}),
  d: linesData([{ points: loop, closed: true }]),
});

/** A layer of a process, with a cut mode where given. */
const layer = (
  id: string,
  process: Layer["process"],
  cutMode?: Layer["cutMode"],
): Layer => ({
  id,
  name: id,
  visible: true,
  locked: false,
  process,
  ...(cutMode ? { cutMode } : {}),
  objects: [],
});

/** The artboard of the C1 with layers, bottom first, objects on them, and groups. */
function onC1(
  layers: readonly Layer[],
  objects: readonly [string, DrawObject][],
  groups: readonly string[] = [],
): Document {
  const counts = new Map<string, number>();
  return applyAll(
    {
      ...createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
      layers: [...layers],
    },
    [
      ...groups.map((id) => ({
        type: "add-group" as const,
        group: { id, name: id },
      })),
      ...objects.map(([on, object]) => {
        const index = counts.get(on) ?? 0;
        counts.set(on, index + 1);
        return { type: "add-object" as const, layer: on, index, object };
      }),
    ],
  ).document;
}

describe("peel tabs", () => {
  it("go to a square's corner farthest to the lower right, straight out", () => {
    const [first] = tabSpots(square(0, 0));
    assert.equal(first?.at, 2);
    assert.equal(first?.angle, 90);
    assert.ok(
      first?.out.every((value) => Math.abs(value - Math.SQRT1_2) < 1e-9),
    );
    // The same, drawn the other way round.
    const turned = [...square(0, 0)].reverse();
    assert.deepEqual(turned[tabSpots(turned)[0]?.at as number], [20, 20]);
    const made = tabbed(square(0, 0));
    assert.ok(made);
    // The kiss line runs from side to side of the tab, 5 mm apart, round the corner.
    const half = 2.5 * Math.SQRT2;
    assert.deepEqual(
      made.kiss.map(([x, y]) => [
        Math.round(x * 100) / 100,
        Math.round(y * 100) / 100,
      ]),
      [
        [Math.round((20 - half) * 100) / 100, 20],
        [20, 20],
        [20, Math.round((20 - half) * 100) / 100],
      ].reverse(),
    );
    // The tab reaches 3 mm beyond the corner.
    const reach = Math.max(...made.tab.map(([x, y]) => (x + y) / Math.SQRT2));
    assert.ok(Math.abs(reach - 40 / Math.SQRT2 - DEFAULT_TAB.depth) < 1e-9);
  });

  it("go to a star's sharpest point farthest to the lower right", () => {
    const loop = star(30, 30);
    const spots = tabSpots(loop);
    // Its five points are its sharp corners; the hollows between them are no corners.
    assert.equal(spots.filter((spot) => spot.angle < SHARP).length, 5);
    assert.equal(spots[0]?.at, 4);
    const made = tabbed(loop);
    assert.ok(made);
    assert.ok(
      made.kiss.some(([x, y]) => x === loop[4]?.[0] && y === loop[4]?.[1]),
    );
  });

  it("go to a circle's point farthest to the lower right, as it has no corner", () => {
    const loop = circle(50, 50);
    const [first] = tabSpots(loop);
    assert.equal(first?.at, 9);
    assert.equal(first?.angle, 180);
    const made = tabbed(loop);
    assert.ok(made);
    const reach = Math.max(
      ...made.tab.map(([x, y]) => (x - 50 + (y - 50)) / Math.SQRT2),
    );
    assert.ok(Math.abs(reach - 15 - DEFAULT_TAB.depth) < 0.05);
  });

  it("stay outside the sticker, whose whole the outline cut through holds", () => {
    for (const loop of [square(0, 0), star(30, 30), circle(50, 50)]) {
      const made = tabbed(loop);
      assert.ok(made);
      // Every point of the tab but its two ends lies outside the sticker.
      for (const point of made.tab.slice(1, -1)) {
        assert.equal(inside(loop, point), false);
      }
      assert.ok(area(made.through) > area(loop));
      for (const point of loop) {
        assert.ok(
          inside(made.through, point) ||
            fromOutline(point, made.through) < 1e-9,
        );
      }
    }
  });

  it("have a kiss line that lies on the contour across the base of the tab", () => {
    for (const loop of [square(0, 0), star(30, 30), circle(50, 50)]) {
      const made = tabbed(loop);
      assert.ok(made);
      for (const point of made.kiss) {
        assert.ok(fromOutline(point, loop) < 1e-9);
      }
      // Its ends are where the tab meets the contour, 5 mm apart across the tab.
      assert.deepEqual(made.kiss[0], made.tab.at(-1));
      assert.deepEqual(made.kiss.at(-1), made.tab[0]);
      const [one, two] = [made.kiss[0] as Point, made.kiss.at(-1) as Point];
      assert.ok(Math.hypot(one[0] - two[0], one[1] - two[1]) <= 5 + 1e-9);
    }
  });

  it("keep clear of another sticker by 1 mm, or take the next corner", () => {
    const loop = square(0, 0);
    const close = { points: square(22.5, 22.5, 3), closed: true };
    const made = tabbed(loop, DEFAULT_TAB, [close]);
    assert.ok(made);
    // The next corner of the same sharpness, the top right one.
    assert.ok(made.kiss.some(([x, y]) => x === 20 && y === 0));
    const far = { points: square(30, 30, 3), closed: true };
    assert.ok(
      tabbed(loop, DEFAULT_TAB, [far])?.kiss.some(
        ([x, y]) => x === 20 && y === 20,
      ),
    );
  });

  it("count a blunt point of two corners close together as one", () => {
    const blunt: Point[] = [
      [0, -10],
      [30, -0.1],
      [30, 0.1],
      [0, 10],
    ];
    const corners = tabSpots(blunt)
      .filter((spot) => spot.angle < SHARP)
      .map((spot) => spot.at);
    assert.ok(corners.includes(1));
    assert.ok(!corners.includes(2));
  });

  it("don't fit an outline narrower than a tab, or too short to measure", () => {
    assert.equal(tabbed(square(0, 0, 2)), null);
    assert.deepEqual(tabSpots(square(0, 0, 0.3)), []);
  });

  it("aren't made where the tab would point back in, cross the outline, or meet it on one side", () => {
    const loop = square(0, 0);
    // Pointing into the square, its side reaches beyond the tab.
    assert.equal(
      tabAt(loop, { at: 2, out: [-Math.SQRT1_2, -Math.SQRT1_2], angle: 90 }),
      null,
    );
    // Straight to the right from the corner, both sides of the square lie on one side.
    assert.equal(tabAt(loop, { at: 2, out: [1, 0], angle: 90 }), null);
    // A slot 2 mm wide: a tab at the inner corner of its lower arm reaches across it.
    const slot: Point[] = [
      [0, 0],
      [30, 0],
      [30, 10],
      [10, 10],
      [10, 12],
      [30, 12],
      [30, 30],
      [0, 30],
    ];
    const spot = tabSpots(slot).find((each) => each.at === 2);
    assert.ok(spot);
    assert.equal(tabAt(slot, spot), null);
  });

  it("measure how near two outlines come, a point of one counted too", () => {
    const point = {
      points: [[25, 10] as Point, [25, 10] as Point],
      closed: false,
    };
    const loop = { points: square(0, 0), closed: true };
    assert.equal(near(point, loop, 4), false);
    assert.equal(near(point, loop, 6), true);
    // Crossing outlines are near at any distance.
    const across = {
      points: [[-5, 10] as Point, [25, 10] as Point],
      closed: false,
    };
    assert.equal(near(across, loop, 0), true);
    // One beside, over or under it is near by the space between them alone, which their
    // boxes tell; one in the notch of another is near by its lines alone.
    for (const [x, y] of [
      [22, 0],
      [-22, 0],
      [0, 22],
      [0, -22],
    ] as const) {
      const other = { points: square(x, y), closed: true };
      assert.equal(near(other, loop, 2), false, `${x}, ${y}`);
      assert.equal(near(other, loop, 2.1), true, `${x}, ${y}`);
    }
    const notch = { points: square(8, 8, 4), closed: true };
    assert.equal(near(notch, loop, 7), false);
    assert.equal(near(notch, loop, 9), true);
    assert.equal(near({ points: [], closed: true }, loop, 100), false);
  });

  it("go on each outer outline of a shape, its holes and open lines kept", () => {
    const hole = { points: square(5, 5, 10), closed: true };
    const outer = { points: square(0, 0), closed: true };
    const open = { points: [[2, 2] as Point, [4, 4] as Point], closed: false };
    const beside = { points: square(23, 0), closed: true };
    assert.deepEqual(outerLoops([outer, hole, open, beside]), [outer, beside]);
    const peeled = peelLines([outer, hole, open, beside]);
    assert.equal(peeled.tabs, 2);
    assert.deepEqual(peeled.through.slice(1, 3), [hole, open]);
    assert.equal(peeled.kiss.length, 2);
    // Each keeps 1 mm from the other square and the other's tab: the first goes to
    // its lower left corner, as its right ones lie too near the other square.
    const first = peeled.through[0] as { points: Point[]; closed: boolean };
    const second = peeled.through[3] as { points: Point[]; closed: boolean };
    assert.ok(first.points.some(([x, y]) => x < 0 && y > 20));
    assert.equal(near(first, beside, 1), false);
    assert.equal(near(second, first, 1), false);
    assert.equal(
      linesData([outer, open]),
      "M0 0 L20 0 L20 20 L0 20 Z M2 2 L4 4",
    );
  });

  it("take sizes within their bounds", () => {
    assert.equal(peelProblem({ kind: "tab", tab: DEFAULT_TAB }), null);
    assert.match(
      peelProblem({ kind: "tab", tab: { width: 1, depth: 3 } }) as string,
      /2 to 20 mm wide/,
    );
    assert.match(
      peelProblem({ kind: "tab", tab: { width: 5, depth: 30 } }) as string,
      /1 to 10 mm deep/,
    );
    assert.equal(peelProblem({ kind: "border", border: 1.5 }), null);
    assert.match(
      peelProblem({ kind: "border", border: 0 }) as string,
      /at most 10 mm/,
    );
  });
});

describe("the layers of the kiss cuts and the cuts through", () => {
  it("set the layer that cuts the shapes to cut through, with a new one for the kiss cuts below it", () => {
    const document = onC1(
      [layer("print", "print-and-cut"), layer("cut", "cut")],
      [["cut", shape("Probe", square(10, 10))]],
    );
    const steps = running(document);
    const through = throughLayerOf(steps, PEEL_NAMES, "cut");
    const kiss = kissLayerBelow(steps, PEEL_NAMES, through);
    const layers = steps.document().layers;
    assert.equal(through, "cut");
    assert.deepEqual(
      layers.map((each) => [each.id, each.cutMode]),
      [
        ["print", undefined],
        [kiss, "kiss"],
        ["cut", "through"],
      ],
    );
    assert.equal(layers[1]?.name, "Kiss cut");
  });

  it("take those there are, and move the kiss cuts below the cuts through", () => {
    const document = onC1(
      [layer("through", "cut", "through"), layer("kiss", "cut", "kiss")],
      [],
    );
    const steps = running(document);
    const through = throughLayerOf(steps, PEEL_NAMES, null);
    assert.equal(through, "through");
    assert.equal(kissLayerBelow(steps, PEEL_NAMES, through), "kiss");
    assert.deepEqual(
      steps.document().layers.map((each) => each.id),
      ["kiss", "through"],
    );
    assert.deepEqual(steps.operations, [
      { type: "move-layer", id: "kiss", index: 0 },
    ]);
    // Below already, nothing moves.
    const again = running(steps.document());
    kissLayerBelow(again, PEEL_NAMES, through);
    assert.deepEqual(again.operations, []);
  });

  it("take the first plain layer that cuts, or add one on top", () => {
    const plain = running(
      onC1([layer("kiss", "cut", "kiss"), layer("other", "cut")], []),
    );
    assert.equal(throughLayerOf(plain, PEEL_NAMES, "kiss"), "other");
    const none = running(onC1([layer("engrave", "engrave-vector")], []));
    const added = throughLayerOf(none, PEEL_NAMES);
    assert.deepEqual(
      none.document().layers.map((each) => [each.id, each.name, each.cutMode]),
      [
        ["engrave", "engrave", undefined],
        [added, "Die cut", "through"],
      ],
    );
  });
});

describe("the step that adds peel tabs", () => {
  it("puts each shape's outline with its tab and its kiss line in its place, one step that undoes", () => {
    const document = onC1(
      [layer("cut", "cut")],
      [
        ["cut", shape("Probe", square(10, 10), "Muster")],
        ["cut", shape("Sample A", square(100, 10))],
      ],
      ["Muster"],
    );
    const grouped = document;
    const history = new History(grouped);
    const made = peelEdit(grouped, ["Probe", "Sample A"], {
      kind: "tab",
      tab: DEFAULT_TAB,
    });
    assert.equal(made.label, "Add peel tabs to 2 shape(s)");
    assert.deepEqual(made.without, []);
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    const after = history.document;
    assert.equal(after.objects.Probe, undefined);
    const [kiss, through] = after.layers;
    assert.equal(kiss?.cutMode, "kiss");
    assert.equal(through?.cutMode, "through");
    assert.equal(kiss?.objects.length, 2);
    assert.equal(through?.objects.length, 2);
    const outline = after.objects[through?.objects[0] as string] as Path;
    assert.equal(outline.name, "Probe");
    assert.equal(outline.group, "Muster");
    const line = after.objects[kiss?.objects[0] as string] as Path;
    assert.equal(line.name, "Probe kiss cut");
    assert.deepEqual(line.style, KISS_STYLE);
    assert.deepEqual(
      made.ids.sort(),
      [...(kiss?.objects ?? []), ...(through?.objects ?? [])].sort(),
    );
    // The kiss lines are open where they must be, which the check leaves alone on
    // the layer that kiss cuts, and finds on one that cuts through.
    const openCut = (shown: Document) =>
      checkDocument(shown).filter((finding) => finding.kind === "open-cut");
    assert.deepEqual(openCut(after), []);
    assert.deepEqual(
      openCut({
        ...after,
        layers: after.layers.map((each) => ({ ...each, cutMode: "through" })),
      })[0]?.ids,
      kiss?.objects,
    );
    history.undo();
    assert.deepEqual(
      JSON.parse(JSON.stringify(history.document)),
      JSON.parse(JSON.stringify(grouped)),
    );
    assert.equal(
      stepLabel(made.label, "de"),
      "Abziehlaschen an 2 Form(en) anbringen",
    );
  });

  it("leaves a shape where no tab fits, and says so", () => {
    const document = onC1(
      [layer("cut", "cut"), layer("engrave", "engrave-vector")],
      [
        ["cut", shape("Probe", square(10, 10))],
        ["cut", shape("Sample A", square(100, 10, 2))],
        // Something to cut that isn't chosen keeps the tab away; a helper doesn't.
        ["cut", { ...shape("Muster", square(32.5, 32.5, 3)) }],
        ["cut", { ...shape("Hilfe", square(10, 32)), helper: true }],
        ["engrave", shape("Gravur", square(31, 31, 3))],
      ],
    );
    const made = peelEdit(document, ["Probe", "Sample A"], {
      kind: "tab",
      tab: DEFAULT_TAB,
    });
    assert.deepEqual(made.without, ["Sample A"]);
    const after = applyAll(document, made.operations).document;
    const kiss = after.objects[
      after.layers.find((each) => each.cutMode === "kiss")?.objects[0] as string
    ] as Path;
    // The corner at the lower right is too near to Muster: the top right one takes it.
    assert.match(kiss.d, /L30 10/);
    assert.throws(
      () => peelEdit(document, ["Sample A"], { kind: "tab", tab: DEFAULT_TAB }),
      /No peel tab fits/,
    );
  });

  it("keeps each tab clear of the stickers around it and their tabs, and of nothing farther", () => {
    // Rows of stickers whose gaps hold a tab here and there.
    const sheet = (count: number, across: number) =>
      onC1(
        [layer("cut", "cut")],
        Array.from({ length: count }, (_, at) => {
          const [column, row] = [at % across, Math.floor(at / across)];
          return [
            "cut",
            shape(
              `Sticker ${at}`,
              square(
                10 * column + ((at * 7) % 5),
                11 * row + ((at * 3) % 4),
                8,
              ),
            ),
          ];
        }),
      );
    const small = sheet(64, 8);
    const ids = small.layers[0]?.objects as string[];
    const made = peelEdit(small, ids, { kind: "tab", tab: DEFAULT_TAB });
    // Each looked at against all the others, one after the other.
    const lines = new Map(
      ids.map((id) => [id, objectLines(small.objects[id] as DrawObject)]),
    );
    const wanted: string[] = [];
    for (const id of ids) {
      const others = ids.flatMap((other) =>
        other === id ? [] : (lines.get(other) ?? []),
      );
      const peeled = peelLines(lines.get(id) ?? [], DEFAULT_TAB, others);
      if (peeled.tabs > 0) {
        lines.set(id, peeled.through);
        wanted.push(linesData(peeled.through));
      }
    }
    assert.ok(made.without.length > 0 && wanted.length > 0);
    assert.deepEqual(
      made.operations.flatMap((operation) =>
        operation.type === "add-object" &&
        !operation.object.name.endsWith("kiss cut")
          ? [(operation.object as Path).d]
          : [],
      ),
      wanted,
    );
    // A sheet of 2,000 took the window 10 s, and takes some 0.3 s.
    const large = sheet(2000, 50);
    const took = cpuTime(() => {
      peelEdit(large, large.layers[0]?.objects as string[], {
        kind: "tab",
        tab: DEFAULT_TAB,
      });
    });
    assert.ok(took < 4000, `It took ${took} ms.`);
  });

  it("refuses pictures, helpers and numbers out of bounds", () => {
    const document = onC1(
      [layer("cut", "cut")],
      [
        [
          "cut",
          {
            id: "Bild",
            kind: "image",
            name: "Bild",
            transform: [1, 0, 0, 1, 0, 0],
            style: DEFAULT_STYLE,
            process: null,
            width: 10,
            height: 10,
            src: "data:image/png;base64,AAAA",
          },
        ],
      ],
    );
    assert.deepEqual(peelable(document, ["Bild"]), []);
    assert.throws(
      () => peelEdit(document, ["Bild"], { kind: "tab", tab: DEFAULT_TAB }),
      /None of the objects is a closed shape/,
    );
    assert.throws(
      () => peelEdit(document, ["Bild"], { kind: "border", border: 0 }),
      /The peel help is wrong/,
    );
  });

  it("takes only the shapes that cut where some do, so that a print stays", () => {
    const document = onC1(
      [layer("print", "print-and-cut"), layer("cut", "cut")],
      [
        ["print", shape("Muster", square(12, 12, 6))],
        ["cut", shape("Probe", square(10, 10))],
      ],
    );
    assert.deepEqual(peelable(document, ["Muster", "Probe"]), ["Probe"]);
    assert.deepEqual(peelable(document, ["Muster"]), ["Muster"]);
  });

  it("with a border, kiss cuts the shape and cuts its outline at the distance through", () => {
    const document = onC1(
      [layer("engrave", "engrave-vector")],
      [
        ["engrave", shape("Probe", square(10, 10))],
        ["engrave", shape("Sample A", square(100, 10))],
      ],
    );
    const border = "M8.5 8.5 L31.5 8.5 L31.5 31.5 L8.5 31.5 Z";
    const made = peelEdit(
      document,
      ["Probe", "Sample A"],
      { kind: "border", border: 1.5 },
      PEEL_NAMES,
      new Map([["Probe", border]]),
    );
    assert.equal(made.label, "Add a peel border to 1 shape(s)");
    assert.deepEqual(made.without, ["Sample A"]);
    const after = applyAll(document, made.operations).document;
    const [, kiss, through] = after.layers;
    assert.deepEqual(kiss?.objects, ["Probe"]);
    assert.deepEqual(after.objects.Probe?.style, KISS_STYLE);
    const cut = after.objects[through?.objects[0] as string] as Path;
    assert.equal(cut.d, border);
    assert.equal(cut.name, "Probe peel border");
    assert.equal(stepLabel(made.label, "de"), "Abziehrand um 1 Form(en) legen");
    assert.throws(
      () => peelEdit(document, ["Sample A"], { kind: "border", border: 1.5 }),
      /can't be computed/,
    );
  });

  it("is in the context menu of closed shapes on the C1", () => {
    const items = contextMenu(
      {
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
        peelable: true,
      },
      "de",
    );
    assert.ok(
      items.some(
        (item) =>
          "id" in item &&
          item.id === "peel-tabs" &&
          item.label === "Abziehlasche hinzufügen",
      ),
    );
    assert.ok(
      !contextMenu({
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
      }).some((item) => "id" in item && item.id === "peel-tabs"),
    );
  });

  it("go to xTool Studio kiss cut first, as half cuts, and the outlines as full cuts", () => {
    const document = onC1(
      [layer("cut", "cut")],
      [["cut", shape("Probe", square(10, 10))]],
    );
    const made = peelEdit(document, ["Probe"], {
      kind: "tab",
      tab: DEFAULT_TAB,
    });
    const after = applyAll(document, made.operations).document;
    let counter = 0;
    const files = unzipSync(
      documentXs(after, "Probe", 1000, () => {
        counter += 1;
        return `id-${counter}`;
      }).bytes,
    );
    const read = (name: string) =>
      JSON.parse(strFromU8(files[name] as Uint8Array)) as Record<
        string,
        unknown
      >;
    const project = read("project.json") as { activeCanvasId: string };
    const canvas = read(`canvases/${project.activeCanvasId}.json`) as {
      layerData: Record<string, { order: number }>;
    };
    // The orange of the kiss cuts is the first layer in xTool Studio, the red second.
    assert.deepEqual(
      Object.entries(canvas.layerData).map(([color, { order }]) => [
        color,
        order,
      ]),
      [
        [KISS_STYLE.stroke, 1],
        ["#e03131", 2],
      ],
    );
    const profiles = Object.values(
      (
        read("profiles.json") as {
          profiles: Record<
            string,
            { processingType: string; values: { cutMode?: string } }
          >;
        }
      ).profiles,
    );
    assert.deepEqual(
      profiles.map((each) => [each.processingType, each.values.cutMode]),
      [
        ["DQ_FINE_CUT", "halfCut"],
        ["DQ_FINE_CUT", "fullCut"],
      ],
    );
  });
});

describe("the tool that adds peel tabs", () => {
  it("adds tabs or a border from the chat, the border from the window", async () => {
    const document = onC1(
      [layer("cut", "cut")],
      [
        ["cut", shape("Probe", square(10, 10))],
        ["cut", shape("Sample A", square(100, 10))],
        ["cut", shape("Leer", square(200, 10))],
        ["cut", shape("Muster", square(150, 80))],
      ],
    );
    const asked: unknown[] = [];
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      geometry: async (request) => {
        asked.push(request);
        return request.ids[0] === "Leer"
          ? null
          : {
              label: "Offset",
              operations: [
                { type: "set-guides", guides: [] } as never,
                {
                  type: "add-object",
                  layer: "cut",
                  index: 0,
                  object: shape("around", square(98.5, 8.5, 23)),
                },
              ],
            };
      },
    };
    const tool = TOOLS.find((each) => each.name === "add_peel_tabs");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as Promise<Record<string, unknown>>;
    const tabs = await call({ ids: ["Probe"], width: 6, depth: 4 });
    assert.deepEqual(tabs.without, []);
    assert.equal((tabs.ids as string[]).length, 2);
    assert.equal(space.history.steps.length, 1);
    assert.deepEqual(asked, []);
    const plain = await call({ ids: ["Muster"] });
    assert.deepEqual(plain.without, []);
    assert.equal(space.history.steps.length, 2);
    const border = await call({ ids: ["Sample A", "Leer"], kind: "border" });
    assert.deepEqual(border.without, ["Leer"]);
    assert.deepEqual(asked, [
      { kind: "contour", ids: ["Sample A"], distance: 1.5 },
      { kind: "contour", ids: ["Leer"], distance: 1.5 },
    ]);
    assert.equal(space.history.steps.length, 3);
    await assert.rejects(
      () =>
        tool.run(
          { ...space, geometry: async () => ({ unavailable: "no page" }) },
          { ids: ["Leer"], kind: "border", border: 2 } as never,
        ) as Promise<unknown>,
      /The geometry can't be computed: no page/,
    );
    await assert.rejects(
      () =>
        tool.run({ ...space, geometry: undefined }, {
          ids: ["Leer"],
          kind: "border",
        } as never) as Promise<unknown>,
      /takes the window/,
    );
  });
});
