import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  brokenLines,
  closedShape,
  FIT_MARGIN,
  fitPair,
  fitTextEdit,
  fittableText,
} from "../src/shared/document/fit-text.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  boundsOf,
  centroidOf,
  gridOf,
  leastBox,
  liesInside,
  outlinesOf,
  outlinesOfData,
  type Point,
  SegmentGrid,
  segmentDistance,
  segmentsOf,
  toSegment,
} from "../src/shared/document/region.ts";
import {
  SINGLE_LINE_FAMILIES,
  singleLineFont,
} from "../src/shared/document/single-line.ts";
import { textOutline } from "../src/shared/document/text.ts";

const font = mainFont();
const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A square loop from a corner, of a side. */
function squareLoop(x: number, y: number, side: number): Point[] {
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
}

/** A text of words in Inter at 10, 10, with its outline where a letter draws. */
function words(id: string, text: string, more: object = {}): DrawObject {
  const d = textOutline(font, text, 5);
  return {
    id,
    name: id === "t" ? "Name" : id,
    kind: "text",
    text,
    fontFamily: "Inter",
    fontSize: 5,
    ...(d ? { d } : {}),
    transform: [1, 0, 0, 1, 10, 10],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    ...more,
  } as DrawObject;
}

/** A circle of a radius about a middle. */
function circle(id: string, radius: number, x: number, y: number): DrawObject {
  return {
    id,
    name: id === "c" ? "Plate" : id,
    kind: "ellipse",
    radiusX: radius,
    radiusY: radius,
    transform: [1, 0, 0, 1, x, y],
    style: STYLE,
    process: null,
  };
}

/** A path of data at a place. */
function path(id: string, d: string, x = 0, y = 0): DrawObject {
  return {
    id,
    name: id === "h" ? "Heart" : id,
    kind: "path",
    d,
    transform: [1, 0, 0, 1, x, y],
    style: STYLE,
    process: null,
  };
}

const HEART =
  "M 50 30 C 50 10 20 0 10 20 C 0 40 30 60 50 80 C 70 60 100 40 90 20 C 80 0 50 10 50 30 Z";

/** An artboard of 300 × 200 mm with objects on its one layer. */
function board(objects: readonly DrawObject[]): Document {
  const document = {
    ...createDocument(),
    artboard: { width: 300, height: 200 },
  };
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object,
      }),
    ),
  ).document;
}

/** The outlines of the fitted text on the artboard. */
function fitted(document: Document, operations: readonly Operation[]) {
  const after = applyAll(document, operations).document;
  return outlinesOf(after.objects.t as DrawObject);
}

describe("the outlines of areas", () => {
  it("takes the closed and open outlines of objects onto the artboard", () => {
    const square = outlinesOf({
      id: "s",
      name: "Square",
      kind: "rect",
      width: 10,
      height: 10,
      cornerRadius: 0,
      transform: [1, 0, 0, 1, 5, 5],
      style: STYLE,
      process: null,
    });
    assert.deepEqual(square, { loops: [squareLoop(5, 5, 10)], lines: [] });
    // A line that ends where it starts closes, as the letters of a font do; a short
    // one there and back, and a line that goes on, stay open.
    const drawn = outlinesOfData(
      "M 0 0 L 10 0 L 10 10 L 0 0 M 20 0 L 30 0 L 20 0 M 40 0 L 50 0",
      [1, 0, 0, 1, 1, 2],
    );
    assert.deepEqual(drawn.loops, [
      [
        [1, 2],
        [11, 2],
        [11, 12],
      ],
    ]);
    assert.equal(drawn.lines.length, 2);
    // A text without its outline has none.
    assert.deepEqual(outlinesOf(words("w", "Probe", { d: undefined })), {
      loops: [],
      lines: [],
    });
  });

  it("measures boxes and distances", () => {
    assert.equal(boundsOf([]), null);
    assert.deepEqual(boundsOf([squareLoop(1, 2, 3), [[-1, 9]]]), {
      x: -1,
      y: 2,
      width: 5,
      height: 7,
    });
    assert.equal(toSegment([3, 4], [0, 0], [0, 0]), 5);
    assert.equal(toSegment([5, 3], [0, 0], [10, 0]), 3);
    assert.equal(toSegment([-3, 4], [0, 0], [10, 0]), 5);
    // Segments that cross are at no distance; others at that of their nearest ends.
    assert.equal(segmentDistance([0, 0], [10, 10], [0, 10], [10, 0]), 0);
    assert.equal(segmentDistance([0, 0], [10, 0], [0, 2], [10, 2]), 2);
    assert.equal(segmentDistance([0, 0], [10, 0], [12, -5], [12, 5]), 2);
    assert.deepEqual(
      segmentsOf({
        loops: [
          [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
        ],
        lines: [
          [
            [5, 5],
            [6, 6],
          ],
        ],
      }),
      [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [1, 0],
          [0, 1],
        ],
        [
          [0, 1],
          [0, 0],
        ],
        [
          [5, 5],
          [6, 6],
        ],
      ],
    );
  });

  it("finds the segments near a segment by the cells of a grid", () => {
    const grid = gridOf({ loops: [squareLoop(0, 0, 100)], lines: [] });
    assert.equal(grid.segments.length, 4);
    // Near the left side only that side, and nothing in the middle.
    assert.equal(grid.near([1, 50], [1, 50], 2).size, 1);
    assert.equal(grid.distance([1, 50], [1, 60], 2), 1);
    assert.equal(
      grid.distance([50, 50], [50, 50], 2),
      Number.POSITIVE_INFINITY,
    );
    // A grid without loops, as of open lines alone, takes cells of a mm in size.
    const lines = gridOf({
      loops: [],
      lines: [
        [
          [0, 0],
          [0.5, 0],
        ],
      ],
    });
    assert.equal(lines.distance([0, 0.25], [0.5, 0.25], 1), 0.25);
    assert.equal(
      new SegmentGrid([], 0).distance([0, 0], [1, 1], 1),
      Number.POSITIVE_INFINITY,
    );
  });

  it("tells whether outlines lie inside an area at a margin", () => {
    const area = [squareLoop(0, 0, 100)];
    const inside = { loops: [squareLoop(10, 10, 20)], lines: [] };
    assert.equal(liesInside(area, inside, 2), true);
    assert.equal(liesInside(area, inside, 10), true);
    assert.equal(liesInside(area, inside, 10.5), false);
    assert.equal(liesInside(area, { loops: [], lines: [] }, 2), false);
    assert.equal(liesInside([], inside, 2), false);
    for (const [x, y] of [
      [1, 50],
      [50, 1],
      [79, 50],
      [50, 79],
    ] as const) {
      assert.equal(
        liesInside(area, { loops: [squareLoop(x, y, 20)], lines: [] }, 2),
        false,
      );
    }
    // A ring: nothing fits into its hole, nor round it.
    const ring = [squareLoop(0, 0, 100), squareLoop(40, 40, 20)];
    const grid = gridOf({ loops: ring, lines: [] });
    assert.equal(
      liesInside(ring, { loops: [squareLoop(45, 45, 10)], lines: [] }, 1, grid),
      false,
    );
    assert.equal(
      liesInside(ring, { loops: [squareLoop(20, 20, 60)], lines: [] }, 1, grid),
      false,
    );
    assert.equal(
      liesInside(ring, { loops: [squareLoop(10, 10, 20)], lines: [] }, 1, grid),
      true,
    );
    // A loop that starts inside a circle and reaches out of it, though its box doesn't.
    const round = outlinesOf(circle("c", 50, 50, 50)).loops;
    const out = {
      loops: [
        [
          [50, 10],
          [95, 10],
          [95, 50],
          [50, 50],
        ] as Point[],
      ],
      lines: [],
    };
    assert.equal(liesInside(round, out, 2), false);
    // An open line inside, at the margin and no nearer.
    assert.equal(
      liesInside(
        area,
        {
          loops: [],
          lines: [
            [
              [2, 50],
              [98, 50],
            ],
          ],
        },
        2,
      ),
      true,
    );
  });

  it("finds the middles of areas", () => {
    assert.deepEqual(centroidOf([squareLoop(0, 0, 10)]), [5, 5]);
    // A hole on the right moves the middle of the area to the left, whichever way it turns.
    const [x, y] = centroidOf([
      squareLoop(0, 0, 100),
      [...squareLoop(60, 40, 20)].reverse(),
    ]);
    assert.ok(x < 50 && Math.abs(y - 50) < 1e-9);
    assert.deepEqual(
      centroidOf([squareLoop(0, 0, 100), squareLoop(60, 40, 20)]).map(
        (each) => Math.round(each * 1000) / 1000,
      ),
      [x, y].map((each) => Math.round(each * 1000) / 1000),
    );
    // Points on a line enclose nothing: the middle of their box.
    assert.deepEqual(
      centroidOf([
        [
          [0, 0],
          [10, 0],
          [20, 0],
        ],
      ]),
      [10, 0],
    );
  });

  it("finds the rectangle of the least area round points", () => {
    const upright = leastBox(squareLoop(0, 0, 10).concat([[5, 5]]));
    assert.deepEqual(
      {
        ...upright,
        centre: upright.centre.map((each) => Math.round(each * 1e6) / 1e6),
      },
      { centre: [5, 5], width: 10, height: 10, angle: 0 },
    );
    // A rectangle of 40 × 20 turned by 30°.
    const turn = (Math.PI / 180) * 30;
    const corners = (
      [
        [-20, -10],
        [20, -10],
        [20, 10],
        [-20, 10],
      ] as Point[]
    ).map(
      ([x, y]): Point => [
        100 + x * Math.cos(turn) - y * Math.sin(turn),
        50 + x * Math.sin(turn) + y * Math.cos(turn),
      ],
    );
    const turned = leastBox(corners);
    assert.ok(Math.abs(turned.angle - 30) < 1e-6);
    assert.ok(Math.abs(turned.width - 40) < 1e-6);
    assert.ok(Math.abs(turned.height - 20) < 1e-6);
    assert.ok(Math.abs(turned.centre[0] - 100) < 1e-6);
    assert.ok(Math.abs(turned.centre[1] - 50) < 1e-6);
    // Upright as far as it goes: a tall one at 80° keeps -10°, its long side across.
    const steep = leastBox(
      corners.map(([x, y]): Point => {
        const more = (Math.PI / 180) * 50;
        const [dx, dy] = [x - 100, y - 50];
        return [
          100 + dx * Math.cos(more) - dy * Math.sin(more),
          50 + dx * Math.sin(more) + dy * Math.cos(more),
        ];
      }),
    );
    assert.ok(Math.abs(steep.angle + 10) < 1e-6);
    assert.ok(Math.abs(steep.width - 20) < 1e-6);
    // Points on one line: their box, upright.
    assert.deepEqual(
      leastBox([
        [0, 0],
        [10, 0],
        [5, 0],
      ]),
      { centre: [5, 0], width: 10, height: 0, angle: 0 },
    );
  });
});

describe("fitting a text into a shape", () => {
  it("takes only a text that keeps its shape and a closed shape", () => {
    assert.equal(fittableText(words("t", "Probe")), true);
    assert.equal(fittableText(undefined), false);
    assert.equal(fittableText(circle("c", 10, 0, 0)), false);
    assert.equal(
      fittableText(
        words("t", "Probe", { along: { id: "p", offset: 0, flip: false } }),
      ),
      false,
    );
    assert.equal(
      fittableText(words("t", "Probe", { arcFrom: { id: "c" } })),
      false,
    );
    assert.equal(closedShape(circle("c", 10, 0, 0)), true);
    assert.equal(closedShape(undefined), false);
    assert.equal(
      closedShape(words("t", "O", { d: "M 0 0 L 5 0 L 5 5 Z" })),
      false,
    );
    assert.equal(closedShape(path("p", "M 0 0 L 10 10")), false);
  });

  it("knows the pair of a selection", () => {
    const document = board([
      words("t", "Probe"),
      words("u", "Muster"),
      circle("c", 30, 100, 100),
      path("p", "M 0 0 L 10 10"),
    ]);
    assert.deepEqual(fitPair(document, ["c", "t"]), { text: "t", shape: "c" });
    assert.equal(fitPair(document, ["t", "u"]), null);
    assert.equal(fitPair(document, ["t", "p"]), null);
    assert.equal(fitPair(document, ["c", "p"]), null);
    assert.equal(fitPair(document, ["t", "c", "p"]), null);
    assert.equal(fitPair(document, ["t", "gone"]), null);
  });

  it("breaks words into even lines", () => {
    const all = ["Anna", "Maria", "Muster"];
    assert.equal(brokenLines(font, all, 1), "Anna Maria Muster");
    assert.equal(brokenLines(font, all, 2), "Anna Maria\nMuster");
    assert.equal(brokenLines(font, all, 3), "Anna\nMaria\nMuster");
    // Of two breaks as even, the first.
    assert.equal(brokenLines(font, ["Ab", "Ab"], 2), "Ab\nAb");
    // Below a long first line, the first break that no other line is wider with.
    assert.equal(
      brokenLines(font, ["Mississippidampfer", "Ab", "Ab", "Ab"], 3),
      "Mississippidampfer\nAb\nAb Ab",
    );
    // A long text without a look at each way to break it, of which it has thousands.
    const long = Array.from({ length: 90 }, (_, at) => `Wort${at % 13}`);
    let read = 0;
    const counting: typeof font = {
      ...font,
      unitsPerEm: font.unitsPerEm,
      charToGlyph: (character) => {
        read += 1;
        return font.charToGlyph(character);
      },
      getKerningValue: (one, two) => font.getKerningValue(one, two),
    };
    assert.deepEqual(
      brokenLines(counting, long, 3)
        .split("\n")
        .map((line) => line.split(" ").length),
      [30, 30, 30],
    );
    // Each way measured on its own read a million and a half letters.
    assert.ok(read < 60_000, `${read} letters`);
  });

  it("makes a text as large as it fits into a circle, in its middle", () => {
    const document = board([
      words("t", "Anna Maria Muster"),
      circle("c", 40, 150, 100),
    ]);
    const made = fitTextEdit(document, "t", "c", font);
    assert.ok(typeof made !== "string");
    assert.equal(made.label, "Fit Name into Plate");
    assert.equal(made.lines, 1);
    assert.equal(made.text, "Anna Maria Muster");
    const area = outlinesOf(circle("c", 40, 150, 100)).loops;
    const placed = fitted(document, made.operations);
    assert.equal(liesInside(area, placed, FIT_MARGIN), true);
    const box = boundsOf(placed.loops) as NonNullable<
      ReturnType<typeof boundsOf>
    >;
    assert.ok(Math.abs(box.x + box.width / 2 - 150) < 1e-3);
    assert.ok(Math.abs(box.y + box.height / 2 - 100) < 1e-3);
    // A hundredth of a mm larger, it would no longer fit.
    const larger = textOutline(font, made.text, made.fontSize + 0.01) as string;
    const outline = outlinesOfData(larger);
    const around = boundsOf(outline.loops) as NonNullable<
      ReturnType<typeof boundsOf>
    >;
    const moved = outlinesOfData(larger, [
      1,
      0,
      0,
      1,
      150 - around.x - around.width / 2,
      100 - around.y - around.height / 2,
    ]);
    assert.equal(liesInside(area, moved, FIT_MARGIN), false);
    // Its words break into lines where asked, larger and centred.
    const broken = fitTextEdit(document, "t", "c", font, { lines: true });
    assert.ok(typeof broken !== "string");
    assert.equal(broken.text, "Anna\nMaria\nMuster");
    assert.equal(broken.lines, 3);
    assert.ok(broken.fontSize > 1.5 * made.fontSize);
    assert.deepEqual(
      Object.keys((broken.operations[0] as { patch: object }).patch).sort(),
      ["align", "d", "fontSize", "text", "transform"],
    );
    assert.equal(
      liesInside(area, fitted(document, broken.operations), FIT_MARGIN),
      true,
    );
  });

  it("fits a heart by the outlines of the letters, in its middle across, and keeps the turn of the text", () => {
    const document = board([
      words("t", "Probe", { transform: [0.96, 0.28, -0.28, 0.96, 0, 0] }),
      path("h", HEART, 100, 50),
    ]);
    const made = fitTextEdit(document, "t", "h", font, { margin: 1 });
    assert.ok(typeof made !== "string");
    const patch = (
      made.operations[0] as unknown as {
        patch: { transform: number[] };
      }
    ).patch;
    assert.deepEqual(patch.transform.slice(0, 4), [0.96, 0.28, -0.28, 0.96]);
    assert.deepEqual(Object.keys(patch).sort(), ["d", "fontSize", "transform"]);
    const area = outlinesOf(path("h", HEART, 100, 50)).loops;
    const placed = fitted(document, made.operations);
    assert.equal(liesInside(area, placed, 1), true);
    const box = boundsOf(placed.loops) as NonNullable<
      ReturnType<typeof boundsOf>
    >;
    assert.ok(Math.abs(box.x + box.width / 2 - 150) < 1e-6);
    // Larger than its box alone would let it be: the corners of the box reach out.
    const corners = squareLoop(0, 0, 1).map(
      ([u, v]): Point => [box.x + u * box.width, box.y + v * box.height],
    );
    assert.equal(liesInside(area, { loops: [corners], lines: [] }, 1), false);
  });

  it("fits the single strokes of a font to engrave as lines", () => {
    const family = SINGLE_LINE_FAMILIES[0] as string;
    const strokes = singleLineFont(family) as NonNullable<
      ReturnType<typeof singleLineFont>
    >;
    const d = textOutline(strokes, "Probe", 5) as string;
    const document = board([
      words("t", "Probe", { fontFamily: family, d }),
      circle("c", 40, 150, 100),
    ]);
    const made = fitTextEdit(document, "t", "c", strokes);
    assert.ok(typeof made !== "string");
    const placed = fitted(document, made.operations);
    // The strokes stay lines, but for the ring of the o, which ends where it starts.
    assert.equal(placed.loops.length, 1);
    assert.ok(placed.lines.length > 3);
    assert.equal(
      liesInside(
        outlinesOf(circle("c", 40, 150, 100)).loops,
        placed,
        FIT_MARGIN,
      ),
      true,
    );
  });

  it("keeps the lines of a text where breaking them gains little", () => {
    const document = board([
      words("t", "Probe\nMuster", { align: "center" }),
      circle("c", 40, 150, 100),
    ]);
    const made = fitTextEdit(document, "t", "c", font, { lines: true });
    assert.ok(typeof made !== "string");
    assert.equal(made.text, "Probe\nMuster");
    assert.equal(made.lines, 2);
    // A single word has no lines to break into.
    const one = fitTextEdit(
      board([words("t", "Probe"), circle("c", 40, 150, 100)]),
      "t",
      "c",
      font,
      { lines: true },
    );
    assert.ok(typeof one !== "string");
    assert.equal(one.text, "Probe");
  });

  it("says why a text doesn't fit", () => {
    const document = board([
      words("t", "Probe"),
      words("s", "   "),
      words("b", "Probe", { arcFrom: { id: "c" } }),
      circle("c", 40, 150, 100),
      circle("tiny", 2, 20, 20),
      path("p", "M 0 0 L 10 10"),
    ]);
    assert.equal(fitTextEdit(document, "c", "c", font), "Plate is no text.");
    assert.equal(fitTextEdit(document, "gone", "c", font), "gone is no text.");
    assert.equal(
      fitTextEdit(document, "b", "c", font),
      "b follows a curve, so its letters can't be fitted.",
    );
    assert.equal(
      fitTextEdit(document, "t", "p", font),
      "p is no closed shape that a text fits into.",
    );
    assert.equal(
      fitTextEdit(document, "t", "gone", font),
      "gone is no closed shape that a text fits into.",
    );
    assert.equal(
      fitTextEdit(document, "t", "tiny", font),
      "Name doesn't fit into tiny at a margin of 2 mm.",
    );
    assert.equal(
      fitTextEdit(document, "s", "c", font),
      "s doesn't fit into Plate at a margin of 2 mm.",
    );
  });
});

describe("the inspector of a text and a shape", () => {
  it("offers to fit the text, with a box to break its words", () => {
    const document = board([words("t", "Probe"), circle("c", 40, 150, 100)]);
    const inspection = inspect(document, ["t", "c"], () => null, "de");
    const acts = (inspection.actions ?? []).map((each) => each.act);
    assert.deepEqual(acts.slice(-3), [
      "fit-text",
      "fit-text:lines",
      "outline-stroke",
    ]);
    const html = inspectorHtml(inspection, "de");
    assert.match(html, /data-act="fit-text"[^>]*>Text einpassen</);
    assert.match(html, /<input type="checkbox" data-act="fit-text:lines">/);
    assert.match(html, />Umbrechen</);
    // Two shapes have nothing to fit.
    const shapes = inspect(
      board([circle("c", 40, 150, 100), circle("d", 10, 20, 20)]),
      ["c", "d"],
      () => null,
    );
    assert.ok(!(shapes.actions ?? []).some((each) => each.act === "fit-text"));
  });
});

describe("the chat tool fit_text_in_shape", () => {
  const tool = TOOLS.find((each) => each.name === "fit_text_in_shape");

  it("fits a text by name into a shape as one step", () => {
    assert.ok(tool);
    const document = board([
      words("t", "Anna Maria Muster"),
      circle("c", 40, 150, 100),
    ]);
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const made = tool.run(space, {
      text: "Name",
      shape: "Plate",
      lines: true,
    } as never) as { fontSize: number; text: string; lines: number };
    assert.equal(made.text, "Anna\nMaria\nMuster");
    assert.equal(made.lines, 3);
    const after = space.history.document.objects.t as DrawObject & {
      fontSize: number;
    };
    assert.equal(after.fontSize, made.fontSize);
    space.history.undo();
    const before = space.history.document.objects.t as DrawObject & {
      text: string;
      fontSize: number;
    };
    assert.equal(before.text, "Anna Maria Muster");
    assert.equal(before.fontSize, 5);
  });

  it("refuses what is no text", () => {
    assert.ok(tool);
    const space: Workspace = {
      history: new History(board([circle("c", 40, 150, 100)])),
      client: "Test agent",
      changed: () => {},
    };
    assert.throws(
      () => tool.run(space, { text: "c", shape: "c", margin: 1 } as never),
      /Plate is no text/,
    );
  });
});
