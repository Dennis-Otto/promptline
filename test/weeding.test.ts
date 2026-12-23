import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  readWeedingSheet,
  weedingSheetHtml,
} from "../src/renderer/weeding-sheet.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Path,
  type Rect,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import {
  clearPieces,
  nearSide,
  objectLines,
  weedingCuts,
  weedingEdit,
  weedingProblem,
} from "../src/shared/document/weeding.ts";
import { germanRefusal } from "./refused.ts";

/** A closed square of a side from its top left corner. */
const square = (x: number, y: number, side = 10) => ({
  points: [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ] as Point[],
  closed: true,
});

/** A rectangle object on the artboard. */
const rect = (id: string, x: number, y: number, side = 10): Rect => ({
  id,
  kind: "rect",
  name: id,
  transform: [1, 0, 0, 1, x, y],
  style: DEFAULT_STYLE,
  process: null,
  width: side,
  height: side,
  cornerRadius: 0,
});

/** A document of an artboard of 200 mm with objects on the layer given, of the process given. */
function documentWith(
  objects: readonly DrawObject[],
  process: "cut" | "engrave-vector" = "cut",
  extraCut = false,
): Document {
  let document = createDocument({ width: 200, height: 200 });
  document = apply(document, {
    type: "update-layer",
    id: "layer-1",
    patch: { process },
  }).document;
  if (extraCut) {
    document = apply(document, {
      type: "add-layer",
      layer: {
        id: "cuts",
        name: "Cuts",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 1,
    }).document;
  }
  return applyAll(
    document,
    objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
  ).document;
}

describe("the frame and the lines that weed vinyl", () => {
  it("frame the design at the margin and run down between two parts side by side", () => {
    const cuts = weedingCuts([square(0, 0), square(30, 0)]);
    assert.deepEqual(cuts?.frame, { x: -3, y: -3, width: 46, height: 16 });
    // Halfway between them, from the frame to the frame; none across, as nothing lies below.
    assert.deepEqual(cuts?.lines, [
      [
        [20, -3],
        [20, 13],
      ],
    ]);
  });

  it("run across and down between the rows and columns of a grid, once each", () => {
    const grid = [square(0, 0), square(30, 0), square(0, 30), square(30, 30)];
    const both = weedingCuts(grid, { margin: 2, lines: "both" });
    assert.deepEqual(both?.lines, [
      [
        [-2, 20],
        [42, 20],
      ],
      [
        [20, -2],
        [20, 42],
      ],
    ]);
    assert.deepEqual(weedingCuts(grid, { margin: 2, lines: "across" })?.lines, [
      both?.lines[0],
    ]);
    assert.deepEqual(weedingCuts(grid, { margin: 2, lines: "down" })?.lines, [
      both?.lines[1],
    ]);
    // In a column of three, each line lies between a part and the nearest below it.
    const column = [square(0, 0), square(0, 30), square(0, 60)];
    assert.deepEqual(
      weedingCuts(column, { margin: 2, lines: "across" })?.lines.map(
        ([from]) => from[1],
      ),
      [20, 50],
    );
  });

  it("stop a margin before a part in their way, and leave out what is too short", () => {
    // Between the two on the left, a line across runs into the one on the right,
    // which reaches down beside the gap: it stops 3 mm before it.
    const cuts = weedingCuts(
      [square(0, 0), square(0, 30), square(30, 15, 10)],
      { margin: 3, lines: "across" },
    );
    assert.deepEqual(cuts?.lines, [
      [
        [-3, 20],
        [27, 20],
      ],
    ]);
    // Parts closer than twice the margin get no line between them.
    assert.deepEqual(
      weedingCuts([square(0, 0), square(0, 15)], { margin: 3, lines: "both" })
        ?.lines,
      [],
    );
  });

  it("take a ring for one part with its hole, and an open line for a part", () => {
    const ring = [square(0, 0, 20), square(5, 5, 10)];
    assert.deepEqual(weedingCuts(ring)?.lines, []);
    const line = {
      points: [[40, 0] as Point, [40, 20] as Point],
      closed: false,
    };
    assert.deepEqual(weedingCuts([...ring, line])?.lines, [
      [
        [30, -3],
        [30, 23],
      ],
    ]);
    assert.equal(weedingCuts([]), null);
    assert.equal(weedingCuts([{ points: [[0, 0]], closed: false }]), null);
  });

  it("ask few outlines of a large design for each other one, and take any number of points", () => {
    // Four hundred shapes side by side: each outline that is read counts.
    let read = 0;
    const shapes = Array.from({ length: 400 }, (_, at) => {
      const { points } = square((at % 20) * 30, Math.floor(at / 20) * 30);
      return {
        closed: true,
        get points() {
          read += 1;
          return points;
        },
      };
    });
    assert.equal(weedingCuts(shapes)?.lines.length, 38);
    // Each asked for each other one took 160,000 readings for the holes alone.
    assert.ok(read < 20_000, `${read} readings`);
    // Within a frame around all of them, over all the rows, each is a hole of it.
    const { points: around } = square(-20, -20, 640);
    assert.deepEqual(
      weedingCuts([...shapes, { points: around, closed: true }])?.lines,
      [],
    );
    // A design of open lines alone, each a part of its own.
    const [left, right] = [0, 30].map((x) => ({
      points: [
        [x, 0],
        [x, 20],
      ] as Point[],
      closed: false,
    }));
    assert.equal(weedingCuts([left as never, right as never])?.lines.length, 1);
    // Points beyond what a call takes as its arguments, as those of traced pictures.
    const round = Array.from(
      { length: 200_000 },
      (_, at): Point => [
        10 * Math.cos(at / 31_831),
        10 * Math.sin(at / 31_831),
      ],
    );
    assert.deepEqual(
      weedingCuts([{ points: round, closed: true }], {
        margin: 1,
        lines: "both",
      })?.frame,
      { x: -11, y: -11, width: 22, height: 22 },
    );
  });

  it("know where a line across comes near a side", () => {
    // Along a side across, beside it within the distance, and round its ends.
    assert.deepEqual(nearSide([0, 0], [10, 0], 1, 2), [
      -Math.sqrt(3),
      10 + Math.sqrt(3),
    ]);
    // A side down, which the line crosses.
    assert.deepEqual(nearSide([5, -10], [5, 10], 0, 2), [3, 7]);
    // A side of no length is its point.
    assert.deepEqual(nearSide([5, 5], [5, 5], 5, 1), [4, 6]);
    // Too far from all of it.
    assert.equal(nearSide([0, 0], [10, 0], 5, 2), null);
    assert.equal(nearSide([0, 0], [10, 10], 30, 2), null);
    // Near the sides alone, the line may run inside a part, which blocks it too; an
    // open line has no inside; pieces too short go.
    const part = {
      outline: square(10, 0).points,
      box: { x: 10, y: 0, width: 10, height: 10 },
    };
    const open = { outline: null, box: part.box };
    assert.deepEqual(clearPieces([square(10, 0)], [open], 5, [0, 30], 1, 1), [
      [0, 9],
      [11, 19],
      [21, 30],
    ]);
    assert.deepEqual(clearPieces([square(10, 0)], [part], 5, [0, 30], 1, 1), [
      [0, 9],
      [21, 30],
    ]);
    assert.deepEqual(clearPieces([square(10, 0)], [part], 5, [0, 40], 1, 10), [
      [21, 40],
    ]);
    // An open line blocks beside itself alone, not from its end back to its start.
    const hook: { points: Point[]; closed: boolean } = {
      points: [
        [10, 0],
        [10, 10],
        [20, 10],
      ],
      closed: false,
    };
    assert.deepEqual(clearPieces([hook], [], 5, [0, 30], 1, 1), [
      [0, 9],
      [11, 30],
    ]);
  });

  it("know the right numbers", () => {
    assert.equal(weedingProblem({ margin: 3, lines: "both" }), null);
    for (const wrong of [
      { margin: 0, lines: "both" },
      { margin: 60, lines: "both" },
      { margin: 3, lines: "diagonal" },
      null,
    ]) {
      assert.match(String(weedingProblem(wrong)), /margin is above 0/);
    }
  });
});

describe("weeding a design", () => {
  it("adds the frame and the lines as a group on the layer that cuts the design", () => {
    const document = documentWith([rect("a", 10, 10), rect("b", 40, 10)]);
    const made = weedingEdit(document, ["a", "b"]);
    assert.equal(made.label, "Weed 2 object(s) with 1 line(s)");
    assert.equal(
      stepLabel(made.label, "de"),
      "2 Objekt(e) entgittern, 1 Linie(n)",
    );
    const done = applyAll(document, made.operations).document;
    assert.deepEqual(done.layers[0]?.objects, ["a", "b", ...made.ids]);
    const [frame, lines] = made.ids.map((id) => done.objects[id]);
    assert.equal(frame?.kind, "rect");
    assert.deepEqual((frame as Rect).transform, [1, 0, 0, 1, 7, 7]);
    assert.equal((lines as Path).d, "M30 7 L30 23");
    assert.equal(lines?.style.stroke, "#e03131");
    assert.deepEqual(done.groups?.[made.group], {
      id: made.group,
      name: "Weeding",
      weeding: { margin: 3, lines: "both" },
    });
    // Its lines are open on purpose: the check doesn't call them a cut that isn't closed.
    assert.ok(
      !checkDocument(done).some((finding) => finding.kind === "open-cut"),
    );
  });

  it("takes another layer that cuts, or a new one, for a design that isn't cut", () => {
    const other = documentWith([rect("a", 10, 10)], "engrave-vector", true);
    const onOther = weedingEdit(other, ["a"], {
      margin: 2,
      lines: "across",
    });
    const done = applyAll(other, onOther.operations).document;
    assert.deepEqual(
      done.layers.find((layer) => layer.id === "cuts")?.objects,
      onOther.ids,
    );
    // A single part needs no line, only its frame.
    assert.equal(onOther.ids.length, 1);
    const none = documentWith([rect("a", 10, 10)], "engrave-vector");
    const fresh = weedingEdit(none, ["a"], undefined, {
      group: "Entgittern",
      frame: "Entgitterrahmen",
      lines: "Entgitterlinien",
      layer: "Schnitt",
    });
    const added = applyAll(none, fresh.operations).document;
    assert.equal(added.layers.at(-1)?.name, "Schnitt");
    assert.equal(added.layers.at(-1)?.process, "cut");
    assert.equal(
      added.objects[fresh.ids[0] as string]?.name,
      "Entgitterrahmen",
    );
  });

  it("takes a picture by its box and refuses what has no outline, or wrong numbers", () => {
    const picture: DrawObject = {
      id: "pic",
      kind: "image",
      name: "pic",
      transform: [1, 0, 0, 1, 5, 5],
      style: DEFAULT_STYLE,
      process: null,
      width: 20,
      height: 10,
      src: "data:image/png;base64,AAAA",
    };
    assert.deepEqual(
      objectLines(picture),
      [square(5, 5, 20)].map((each) => ({
        ...each,
        points: [
          [5, 5],
          [25, 5],
          [25, 15],
          [5, 15],
        ],
      })),
    );
    const text: DrawObject = {
      id: "t",
      kind: "text",
      name: "t",
      transform: [1, 0, 0, 1, 5, 5],
      style: DEFAULT_STYLE,
      process: null,
      text: "A",
      fontFamily: "Inter",
      fontSize: 10,
    };
    assert.deepEqual(objectLines(text), []);
    const document = documentWith([text]);
    assert.throws(() => weedingEdit(document, ["t"]), /has an outline to weed/);
    assert.equal(
      germanRefusal(() => weedingEdit(document, ["t"])),
      "Keines der Objekte hat einen Umriss zum Schneiden.",
    );
    assert.throws(
      () => weedingEdit(document, ["t"], { margin: -1, lines: "both" }),
      /The weeding is wrong/,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "add-group",
          group: {
            id: "g",
            name: "g",
            weeding: { margin: 3, lines: "round" as "both" },
          },
        }),
      /The weeding of the group g is wrong/,
    );
  });
});

describe("weeding in the window and the chat", () => {
  it("asks for the margin and the lines in a sheet, in German too", () => {
    const html = weedingSheetHtml("de");
    assert.match(html, /name="margin" value="3"/);
    assert.match(html, /<option value="both" selected>Beides/);
    assert.match(html, /Hinzufügen/);
    assert.deepEqual(readWeedingSheet({ margin: "2,5", lines: "down" }, "de"), {
      margin: 2.5,
      lines: "down",
    });
    assert.deepEqual(readWeedingSheet({ margin: "4", lines: "odd" }), {
      margin: 4,
      lines: "both",
    });
    assert.equal(
      readWeedingSheet({ margin: "0" }, "de"),
      "Der Abstand ist eine Zahl in mm über 0 und höchstens 50.",
    );
    assert.match(String(readWeedingSheet({})), /above 0 and at most 50/);
  });

  it("is a button of the inspector beside the contour", () => {
    const document = documentWith([rect("a", 10, 10), rect("b", 40, 10)]);
    const html = inspectorHtml(
      inspect(document, ["a", "b"], () => null, "de"),
      "de",
    );
    assert.match(html, /data-act="weeding"[^>]*>Entgittern …</);
  });

  it("weeds a design from the chat as one step", () => {
    const space: Workspace = {
      history: new History(
        documentWith([rect("a", 10, 10), rect("b", 40, 10)]),
      ),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_weeding");
    assert.ok(tool);
    const made = tool.run(space, { ids: ["a", "b"] } as never) as {
      group: string;
      frame: string;
      lines: string | null;
    };
    assert.deepEqual(made, {
      group: "group-1",
      frame: "rect-1",
      lines: "path-1",
    });
    assert.equal(space.history.steps.length, 1);
    const alone = tool.run(space, {
      ids: ["a"],
      margin: 1,
      lines: "across",
    } as never) as { lines: string | null };
    assert.equal(alone.lines, null);
    assert.deepEqual(space.history.document.groups?.["group-2"]?.weeding, {
      margin: 1,
      lines: "across",
    });
  });
});
