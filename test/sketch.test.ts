import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  photoPlate,
  plateFrame,
  plateInView,
  sketchSvg,
} from "../src/renderer/phone/view.ts";
import { sketchIcon, sketchSheetHtml } from "../src/renderer/sketch-sheet.ts";
import { attachmentsOf } from "../src/shared/attachments.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  arrowLength,
  cleared,
  drawnLength,
  drawSketch,
  drawStroke,
  EMPTY_SKETCH,
  ERASER_SCALE,
  erasedBy,
  extended,
  isMark,
  MAX_MARK_TEXT,
  MAX_MARKS,
  padSize,
  padView,
  pngSize,
  roughMeasure,
  type SentSketch,
  type SketchContext,
  type Stroke,
  shownFrame,
  sketchFont,
  sketchMarks,
  sketchNoteOf,
  textBox,
  textSize,
  undone,
  withSketches,
  withStroke,
} from "../src/shared/sketch.ts";

const en = textOf("en");
const de = textOf("de");

/** A context that writes down what a sketch draws, as a canvas would draw it. */
function recorder() {
  const calls: string[] = [];
  const context: SketchContext = {
    globalCompositeOperation: "source-over",
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    lineCap: "butt",
    lineJoin: "miter",
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    translate: (x, y) => calls.push(`translate ${x} ${y}`),
    rotate: (angle) => calls.push(`rotate ${angle}`),
    fillText: (text, x, y) =>
      calls.push(
        `fill "${text}" ${x} ${y} ${context.fillStyle} ${context.font} ${context.textAlign} ${context.textBaseline}`,
      ),
    strokeText: (text, x, y) =>
      calls.push(
        `halo "${text}" ${x} ${y} ${context.strokeStyle} ${context.lineWidth}`,
      ),
    beginPath: () => calls.push("begin"),
    moveTo: (x, y) => calls.push(`move ${x} ${y}`),
    lineTo: (x, y) => calls.push(`line ${x} ${y}`),
    rect: (x, y, width, height) =>
      calls.push(`rect ${x} ${y} ${width} ${height}`),
    ellipse: (x, y, radiusX, radiusY, rotation, start, end) =>
      calls.push(
        `ellipse ${x} ${y} ${radiusX} ${radiusY} ${rotation} ${start} ${end}`,
      ),
    stroke: () =>
      calls.push(
        `stroke ${context.globalCompositeOperation} ${context.strokeStyle} ${context.lineWidth} ${context.lineCap} ${context.lineJoin}`,
      ),
  };
  return { context, calls };
}

const pen = (points: readonly [number, number][]): Stroke => ({
  tool: "pen",
  color: "#ff3b30",
  width: 4,
  points: points.map(([x, y]) => ({ x, y })),
});

describe("the strokes of a sketch", () => {
  it("adds a stroke, undoes it, clears the pad and undoes that too", () => {
    const one = withStroke(EMPTY_SKETCH, pen([[1, 2]]));
    const two = withStroke(one, pen([[3, 4]]));
    assert.equal(two.strokes.length, 2);
    // A stroke without points changes nothing.
    assert.equal(withStroke(two, pen([])), two);
    assert.deepEqual(undone(two).strokes, one.strokes);
    const empty = cleared(two);
    assert.deepEqual(empty.strokes, []);
    assert.deepEqual(undone(empty).strokes, two.strokes);
    // An empty pad clears to itself, and one with nothing before undoes to itself.
    assert.equal(cleared(EMPTY_SKETCH), EMPTY_SKETCH);
    assert.equal(undone(EMPTY_SKETCH), EMPTY_SKETCH);
  });

  it("grows the pen by each point far enough from the last, and a shape by its corner now", () => {
    let stroke = pen([]);
    stroke = extended(stroke, { x: 0, y: 0 });
    stroke = extended(stroke, { x: 0.5, y: 0 });
    stroke = extended(stroke, { x: 3, y: 4 });
    assert.deepEqual(stroke.points, [
      { x: 0, y: 0 },
      { x: 3, y: 4 },
    ]);
    let line: Stroke = { ...pen([]), tool: "line" };
    line = extended(line, { x: 1, y: 1 });
    line = extended(line, { x: 5, y: 5 });
    line = extended(line, { x: 9, y: 2 });
    assert.deepEqual(line.points, [
      { x: 1, y: 1 },
      { x: 9, y: 2 },
    ]);
    const eraser = extended({ ...pen([]), tool: "eraser" }, { x: 2, y: 2 });
    assert.deepEqual(eraser.points, [{ x: 2, y: 2 }]);
  });

  it("draws the pen, a dot, a line, a rectangle, an ellipse and the eraser", () => {
    const { context, calls } = recorder();
    drawSketch(context, [
      pen([
        [1, 2],
        [3, 4],
      ]),
      pen([[5, 6]]),
      {
        ...pen([[7, 8]]),
        tool: "line",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
      },
      {
        ...pen([]),
        tool: "rect",
        points: [
          { x: 10, y: 8 },
          { x: 2, y: 4 },
        ],
      },
      {
        ...pen([]),
        tool: "ellipse",
        points: [
          { x: 0, y: 0 },
          { x: 8, y: 4 },
        ],
      },
      {
        ...pen([
          [1, 1],
          [2, 2],
        ]),
        tool: "eraser",
      },
    ]);
    assert.deepEqual(calls, [
      "begin",
      "move 1 2",
      "line 3 4",
      "stroke source-over #ff3b30 4 round round",
      "begin",
      "move 5 6",
      "line 5 6",
      "stroke source-over #ff3b30 4 round round",
      "begin",
      "move 0 0",
      "line 10 0",
      "stroke source-over #ff3b30 4 round round",
      "begin",
      "rect 2 4 8 4",
      "stroke source-over #ff3b30 4 round round",
      "begin",
      `ellipse 4 2 4 2 0 0 ${Math.PI * 2}`,
      "stroke source-over #ff3b30 4 round round",
      "begin",
      "move 1 1",
      "line 2 2",
      `stroke destination-out #000000 ${4 * ERASER_SCALE} round round`,
    ]);
    // After the eraser, the next stroke draws again.
    assert.equal(context.globalCompositeOperation, "source-over");
    const empty = recorder();
    drawStroke(empty.context, pen([]));
    assert.deepEqual(empty.calls, []);
  });
});

const text = (words: string | undefined, x: number, y: number): Stroke => ({
  tool: "text",
  color: "#ff3b30",
  width: 4,
  points: [{ x, y }],
  ...(words === undefined ? {} : { text: words }),
});

const dimension = (
  value: string | undefined,
  points: readonly [number, number][],
): Stroke => ({
  tool: "dimension",
  color: "#1d1d1f",
  width: 2,
  points: points.map(([x, y]) => ({ x, y })),
  ...(value === undefined ? {} : { text: value }),
});

const eraser = (points: readonly [number, number][], width = 2): Stroke => ({
  tool: "eraser",
  color: "#1d1d1f",
  width,
  points: points.map(([x, y]) => ({ x, y })),
});

describe("texts and dimensions on a sketch", () => {
  it("sizes the letters by the width, in the font of the system, and guesses their width", () => {
    assert.deepEqual([2, 4, 8].map(textSize), [15, 20, 30]);
    assert.equal(
      sketchFont(20),
      '600 20px system-ui, -apple-system, "Segoe UI", sans-serif',
    );
    assert.equal(roughMeasure("abcde", 20), 60);
    assert.equal(arrowLength(2), 9);
    assert.equal(arrowLength(8), 24);
    assert.equal(isMark(text("a", 0, 0)), true);
    assert.equal(isMark(dimension("", [[0, 0]])), true);
    assert.equal(isMark(pen([[0, 0]])), false);
    assert.equal(MAX_MARK_TEXT, 80);
  });

  it("keeps a text where it begins, and a dimension from its first point to the pointer", () => {
    let written = text("Hole", 10, 20);
    written = extended(written, { x: 50, y: 60 });
    assert.deepEqual(written.points, [{ x: 10, y: 20 }]);
    assert.deepEqual(
      extended({ ...text("a", 0, 0), points: [] }, { x: 3, y: 4 }).points,
      [{ x: 3, y: 4 }],
    );
    let measured = dimension(undefined, [[1, 1]]);
    measured = extended(measured, { x: 5, y: 5 });
    measured = extended(measured, { x: 40, y: 1 });
    assert.deepEqual(measured.points, [
      { x: 1, y: 1 },
      { x: 40, y: 1 },
    ]);
  });

  it("writes a text with a white edge, and draws a dimension with its arrowheads and its value the right way up", () => {
    const { context, calls } = recorder();
    drawSketch(context, [text("Hole here", 10, 20), text(undefined, 5, 5)]);
    assert.deepEqual(calls, [
      'halo "Hole here" 10 20 #ffffff 4',
      `fill "Hole here" 10 20 #ff3b30 ${sketchFont(20)} left middle`,
      'halo "" 5 5 #ffffff 4',
      `fill "" 5 5 #ff3b30 ${sketchFont(20)} left middle`,
    ]);
    // A dimension to the right: the line, two arrowheads, then the value over it.
    const right = recorder();
    drawStroke(
      right.context,
      dimension("30 mm", [
        [0, 0],
        [100, 0],
      ]),
    );
    const head = arrowLength(2);
    const spread = Math.PI / 7;
    assert.deepEqual(right.calls.slice(0, 9), [
      "begin",
      "move 0 0",
      "line 100 0",
      `move ${head * Math.cos(-spread)} ${head * Math.sin(-spread)}`,
      "line 0 0",
      `line ${head * Math.cos(spread)} ${head * Math.sin(spread)}`,
      `move ${100 + head * Math.cos(Math.PI - spread)} ${head * Math.sin(Math.PI - spread)}`,
      "line 100 0",
      `line ${100 + head * Math.cos(Math.PI + spread)} ${head * Math.sin(Math.PI + spread)}`,
    ]);
    assert.deepEqual(right.calls.slice(9), [
      "stroke source-over #1d1d1f 2 round round",
      "save",
      "translate 50 0",
      "rotate 0",
      `halo "30 mm" 0 ${-(textSize(2) / 2 + 2)} #ffffff 3`,
      `fill "30 mm" 0 ${-(textSize(2) / 2 + 2)} #1d1d1f ${sketchFont(15)} center middle`,
      "restore",
    ]);
    // Drawn to the left or upwards, its value still reads from left to right.
    const left = recorder();
    drawStroke(
      left.context,
      dimension("5", [
        [100, 0],
        [0, 0],
      ]),
    );
    assert.ok(left.calls.includes("rotate 0"), left.calls.join("\n"));
    const up = recorder();
    drawStroke(
      up.context,
      dimension("5", [
        [0, 100],
        [0, 0],
      ]),
    );
    assert.ok(up.calls.includes(`rotate ${-Math.PI / 2 - Math.PI}`));
    const down = recorder();
    drawStroke(
      down.context,
      dimension("5", [
        [0, 0],
        [0, 100],
      ]),
    );
    assert.ok(down.calls.includes(`rotate ${Math.PI / 2}`));
    // Without a value, the arrows alone.
    const bare = recorder();
    drawStroke(
      bare.context,
      dimension(undefined, [
        [0, 0],
        [100, 0],
      ]),
    );
    assert.equal(bare.calls.at(-1), "stroke source-over #1d1d1f 2 round round");
  });

  it("measures the box of a text from where it begins, about its middle", () => {
    assert.deepEqual(textBox(text("abc", 10, 20)), {
      left: 10,
      top: 10,
      right: 46,
      bottom: 30,
    });
    assert.deepEqual(
      textBox({ ...text(undefined, 0, 0), points: [] }, () => 7),
      {
        left: 0,
        top: -10,
        right: 7,
        bottom: 10,
      },
    );
  });

  it("takes away with the eraser each text and dimension that it touches, whole, which undo brings back", () => {
    const words = text("Hole", 100, 100);
    const across = dimension("30 mm", [
      [0, 200],
      [200, 200],
    ]);
    const lone = dimension("8", [[300, 300]]);
    const ink = pen([
      [100, 100],
      [120, 100],
    ]);
    let sketch = EMPTY_SKETCH;
    for (const stroke of [words, across, lone, ink]) {
      sketch = withStroke(sketch, stroke);
    }
    // An eraser far from all of them takes none: the same strokes, and itself.
    const far = withStroke(sketch, eraser([[500, 500]]));
    assert.deepEqual(far.strokes.slice(0, 4), [words, across, lone, ink]);
    // Through the middle of the text: it goes, the ink under it stays as ink.
    const throughText = withStroke(sketch, eraser([[110, 104]]));
    assert.deepEqual(throughText.strokes.slice(0, 3), [across, lone, ink]);
    // A quick move from far left to far right of the dimension, its points far apart,
    // touches its line between them.
    const quick = eraser([
      [-50, 150],
      [250, 250],
    ]);
    assert.deepEqual(erasedBy(sketch.strokes, quick), [words, lone, ink]);
    // A dimension of one point is touched at that point.
    assert.deepEqual(erasedBy(sketch.strokes, eraser([[303, 300]])), [
      words,
      across,
      ink,
    ]);
    // A text measured by the page: wider than the guess.
    assert.deepEqual(
      erasedBy(sketch.strokes, eraser([[400, 100]]), () => 300),
      [across, lone, ink],
    );
    assert.deepEqual(undone(throughText).strokes, sketch.strokes);
    // Any other stroke, or none, takes nothing away.
    assert.equal(erasedBy(sketch.strokes, null), sketch.strokes);
    assert.equal(erasedBy(sketch.strokes, ink), sketch.strokes);
  });

  it("gives the texts and the dimensions in pixels, with the names of their colours", () => {
    assert.deepEqual(
      sketchMarks([
        text("Hole", 10.04, 20.06),
        text(undefined, 1, 1),
        { ...text("x", 0, 0), points: [] },
        dimension("30 mm", [
          [0, 0],
          [100.56, 0],
        ]),
        dimension(undefined, [
          [0, 0],
          [5, 5],
        ]),
        dimension("8", [[3, 3]]),
        {
          ...dimension("9", [
            [0, 0],
            [1, 1],
          ]),
          color: "#123456",
        },
        pen([[1, 1]]),
      ]),
      [
        { kind: "text", text: "Hole", at: { x: 10, y: 20.1 }, color: "red" },
        {
          kind: "dimension",
          value: "30 mm",
          from: { x: 0, y: 0 },
          to: { x: 100.6, y: 0 },
          color: "black",
        },
        {
          kind: "dimension",
          value: "",
          from: { x: 0, y: 0 },
          to: { x: 5, y: 5 },
          color: "black",
        },
        {
          kind: "dimension",
          value: "9",
          from: { x: 0, y: 0 },
          to: { x: 1, y: 1 },
          color: "black",
        },
      ],
    );
  });

  it("offers the length of a dimension in mm over the drawing, and none elsewhere", () => {
    const frame = { x: 0, y: 0, width: 200, height: 100 };
    const size = { width: 400, height: 200 };
    assert.equal(
      drawnLength({ x: 0, y: 0 }, { x: 61, y: 0 }, frame, size),
      "31 mm",
    );
    assert.equal(
      drawnLength({ x: 0, y: 0 }, { x: 0, y: 9 }, frame, size),
      "4.5 mm",
    );
    assert.equal(
      drawnLength({ x: 0, y: 0 }, { x: 0, y: 9 }, frame, size, "de"),
      "4,5 mm",
    );
    assert.equal(drawnLength({ x: 0, y: 0 }, { x: 61, y: 0 }, null, size), "");
  });
});

describe("where a sketch lies on the artboard", () => {
  it("finds the part of the artboard that the free part of the canvas shows", () => {
    // 2 pixels a mm, the origin 100 pixels right and 50 down.
    const view = { scale: 2, offsetX: 100, offsetY: 50 };
    assert.deepEqual(
      shownFrame(view, { left: 60, top: 40, right: 900, bottom: 650 }),
      { x: -20, y: -5, width: 420, height: 305 },
    );
    // A box of no size still shows a pixel.
    assert.deepEqual(
      shownFrame(view, { left: 100, top: 50, right: 100, bottom: 50 }),
      { x: 0, y: 0, width: 0.5, height: 0.5 },
    );
  });

  it("sizes the pad as the frame, as large as it fits, and draws the frame onto it", () => {
    assert.deepEqual(
      padSize({ width: 400, height: 200 }, { width: 800, height: 600 }),
      {
        width: 800,
        height: 400,
      },
    );
    assert.deepEqual(
      padSize({ width: 100, height: 300 }, { width: 800, height: 600 }),
      {
        width: 200,
        height: 600,
      },
    );
    assert.deepEqual(
      padSize({ width: 1, height: 100_000 }, { width: 800, height: 600 }),
      {
        width: 1,
        height: 600,
      },
    );
    assert.deepEqual(padView({ x: 10, y: -5, width: 200, height: 100 }, 800), {
      scale: 4,
      offsetX: -40,
      offsetY: 20,
    });
  });

  it("takes a note with a frame of numbers, or none for blank paper", () => {
    const frame = { x: -10, y: 2.5, width: 300, height: 200 };
    assert.deepEqual(sketchNoteOf({ frame }), { frame });
    assert.deepEqual(sketchNoteOf({ frame: { ...frame, extra: 1 } }), {
      frame,
    });
    assert.deepEqual(sketchNoteOf({ frame: null }), { frame: null });
    // A sketch on a plate that the user chose names it, counted from 0.
    assert.deepEqual(sketchNoteOf({ frame, plate: 2 }), { frame, plate: 2 });
    assert.deepEqual(sketchNoteOf({ frame: null, plate: 2 }), { frame: null });
    for (const wrong of [
      { frame, plate: -1 },
      { frame, plate: 1.5 },
      { frame, plate: 50 },
      { frame, plate: "2" },
      null,
      undefined,
      "frame",
      {},
      { frame: "x" },
      { frame: { ...frame, width: 0 } },
      { frame: { ...frame, height: -1 } },
      { frame: { ...frame, x: Number.NaN } },
      { frame: { ...frame, y: 1e9 } },
      { frame: { ...frame, width: "300" } },
    ]) {
      assert.equal(sketchNoteOf(wrong), null, JSON.stringify(wrong));
    }
  });

  it("reads the size of a PNG from its header", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 800);
    new DataView(png.buffer).setUint32(20, 400);
    assert.deepEqual(pngSize(png), { width: 800, height: 400 });
    assert.equal(pngSize(png.slice(0, 20)), null);
    assert.equal(pngSize(new Uint8Array(24)), null);
  });
});

describe("what the agent reads of a sketch", () => {
  it("says that a sketch is rough, where it lies in mm, and that it isn't traced", () => {
    assert.equal(withSketches("Draw it", []), "Draw it");
    const said = withSketches("Draw it", [
      {
        path: "/agents/1/Sketch.png",
        note: { frame: { x: -20, y: 10.04, width: 400, height: 200 } },
        size: { width: 800, height: 400 },
      },
      {
        path: "/agents/1/Sketch (2).png",
        note: { frame: null },
        size: null,
      },
    ]);
    assert.match(said, /^Draw it\n\nThe user drew these sketches by hand/);
    assert.match(
      said,
      /Sketch\.png: over a faint picture of the drawing .* left edge lies at x = -20 mm and its right edge at x = 380 mm, its top at y = 10 mm and its bottom at y = 210 mm of the artboard\. One pixel of it is 0\.5 mm\./,
    );
    assert.match(said, /Sketch \(2\)\.png: on blank paper, so an idea alone/);
    assert.match(said, /Don't trace its strokes one to one/);
    const one = withSketches("", [
      {
        path: "/a/Sketch.png",
        note: { frame: { x: 0, y: 0, width: 300, height: 300 } },
        size: null,
      },
    ]);
    assert.match(one, /^The user drew this sketch by hand/);
    assert.doesNotMatch(one, /One pixel/);
    // A sketch on a plate says which, and that its place is in mm of the canvas.
    const plate = withSketches("", [
      {
        path: "/a/Sketch.png",
        note: { frame: { x: 320, y: 0, width: 300, height: 200 }, plate: 1 },
        size: null,
      },
    ]);
    assert.match(
      plate,
      /Sketch\.png: over a faint picture of plate 2 of the drawing, all of it, .* left edge lies at x = 320 mm and its right edge at x = 620 mm, its top at y = 0 mm and its bottom at y = 200 mm of the canvas, where the plates lie side by side\./,
    );
  });

  it("takes a note of a picture of the chat that a sketch marks up, the photo of the bed, and the texts and dimensions", () => {
    const frame = { x: 0, y: 0, width: 300, height: 200 };
    const marks = [
      { kind: "text", text: "Hole", at: { x: 1, y: 2 }, color: "red" },
      {
        kind: "dimension",
        value: "",
        from: { x: 0, y: 0 },
        to: { x: 10, y: -5 },
        color: "green",
      },
    ];
    assert.deepEqual(
      sketchNoteOf({ frame: null, picture: { key: "a_b-1" }, marks }),
      { frame: null, picture: { key: "a_b-1" }, marks },
    );
    assert.deepEqual(
      sketchNoteOf({
        frame: null,
        picture: { path: "/c/view.gif", still: { at: 3, of: 12 } },
        marks: [{ ...marks[0], extra: 1 }],
      }),
      {
        frame: null,
        picture: { path: "/c/view.gif", still: { at: 3, of: 12 } },
        marks: [marks[0]],
      },
    );
    assert.deepEqual(
      sketchNoteOf({ frame, plate: 1, picture: { bed: true }, marks: [] }),
      { frame, plate: 1, picture: { bed: true } },
    );
    assert.deepEqual(sketchNoteOf({ frame: null, marks }), {
      frame: null,
      marks,
    });
    // The pad notes no more marks than a note may have, and its picture shows them all.
    const noted = sketchMarks(
      Array.from({ length: MAX_MARKS + 1 }, (_, at) => ({
        tool: "text",
        color: "#ff3b30",
        width: 2,
        points: [{ x: at, y: 0 }],
        text: `${at}`,
      })),
    );
    assert.equal(noted.length, MAX_MARKS);
    assert.deepEqual(sketchNoteOf({ frame: null, marks: noted })?.marks, noted);
    const many = Array.from({ length: MAX_MARKS + 1 }, () => marks[0]);
    for (const wrong of [
      // A picture of the chat has no place in mm, the photo of the bed always one.
      { frame, picture: { key: "k" } },
      { frame: null, picture: { bed: true } },
      { frame: null, picture: null },
      { frame: null, picture: "k" },
      { frame: null, picture: {} },
      { frame: null, picture: { key: "k", path: "/p" } },
      { frame: null, picture: { bed: false } },
      { frame: null, picture: { key: "a b" } },
      { frame: null, picture: { path: "" } },
      { frame: null, picture: { path: "a\nb" } },
      { frame: null, picture: { path: "p".repeat(1025) } },
      { frame: null, picture: { key: "k", still: { at: 0, of: 3 } } },
      { frame: null, picture: { key: "k", still: { at: 4, of: 3 } } },
      { frame: null, picture: { key: "k", still: { at: 1.5, of: 3 } } },
      { frame: null, picture: { key: "k", still: null } },
      { frame: null, marks: "x" },
      { frame: null, marks: many },
      { frame: null, marks: [null] },
      { frame: null, marks: [{ ...marks[0], color: "pink" }] },
      { frame: null, marks: [{ ...marks[0], color: "toString" }] },
      { frame: null, marks: [{ ...marks[0], color: 1 }] },
      { frame: null, marks: [{ ...marks[0], text: "" }] },
      { frame: null, marks: [{ ...marks[0], text: "x".repeat(81) }] },
      { frame: null, marks: [{ ...marks[0], text: "a\u0007" }] },
      { frame: null, marks: [{ ...marks[0], at: { x: 1e9, y: 0 } }] },
      { frame: null, marks: [{ ...marks[0], at: null }] },
      { frame: null, marks: [{ ...marks[1], value: 5 }] },
      { frame: null, marks: [{ ...marks[1], to: { x: Number.NaN, y: 0 } }] },
      { frame: null, marks: [{ ...marks[1], kind: "arrow" }] },
    ]) {
      assert.equal(sketchNoteOf(wrong), null, JSON.stringify(wrong));
    }
  });

  it("says which picture of the chat a sketch marks up, and the frame of an animation", () => {
    const at = (picture: SentSketch["picture"], note = {}) =>
      withSketches("", [
        {
          path: "/a/Sketch.png",
          note: { frame: null, picture: { key: "k1" }, ...note },
          size: { width: 400, height: 300 },
          ...(picture ? { picture } : {}),
        },
      ]);
    const generated = at({
      kind: "generated",
      key: "k1",
      path: "/c/picture-2.png",
      number: { at: 2, of: 4 },
    });
    assert.match(
      generated,
      /- \/a\/Sketch\.png: a mark-up of picture 2 of 4 that generate_pictures made, \/c\/picture-2\.png \(its key in the chat: k1\): drawn over that picture, whole and as wide and high as it\. Each stroke, text and dimension marks what to change there, such as "make this thicker here"\./,
    );
    assert.match(
      generated,
      /A mark-up of a picture of the chat asks for a change/,
    );
    assert.match(generated, /never trace the marks or place the sketch/);
    assert.doesNotMatch(generated, /A text or a dimension says/);
    assert.match(
      at({ kind: "generated", key: "k1", path: "/c/p.png" }),
      /a mark-up of a picture that generate_pictures made, \/c\/p\.png/,
    );
    assert.match(
      at(
        {
          kind: "view",
          key: "k1",
          path: "/c/view.gif",
          title: "From the front",
        },
        { picture: { key: "k1", still: { at: 3, of: 12 } } },
      ),
      /a mark-up of the view "From the front" of the 3D model, \/c\/view\.gif \(its key in the chat: k1\): drawn over that picture, whole and as wide and high as it, as frame 3 of the 12 of the animation showed\./,
    );
    assert.match(
      at({ kind: "view", key: "k1" }),
      /a mark-up of the view "" of the 3D model \(its key/,
    );
    assert.match(
      at({ kind: "chosen", key: "k1" }),
      /a mark-up of the picture that the user chose in the chat \(its key in the chat: k1\)/,
    );
    assert.match(
      at({ kind: "photo", key: "k1", name: "Lid.jpg", path: "/u/Lid.jpg" }),
      /a mark-up of the photo "Lid\.jpg" that the user sent, \/u\/Lid\.jpg \(its key/,
    );
    assert.match(
      at({ kind: "photo", key: "k1" }),
      /a mark-up of the photo "" that the user sent \(its key/,
    );
    assert.match(
      at({ kind: "unknown" }),
      /a mark-up of a picture of the chat: drawn over/,
    );
    // Where the chat named no picture, the note's own key or file stands in.
    assert.match(
      at(undefined),
      /a mark-up of a picture of the chat \(its key in the chat: k1\)/,
    );
    assert.match(
      at(undefined, { picture: { path: "/c/x.png" } }),
      /a mark-up of a picture of the chat, \/c\/x\.png: drawn/,
    );
  });

  it("places a sketch over the photo of the bed in mm, and lists texts and dimensions in mm or in pixels", () => {
    const frame = { x: 10, y: 20, width: 200, height: 100 };
    const marks = [
      { kind: "text", text: 'Cut "here"', at: { x: 40, y: 20 }, color: "red" },
      {
        kind: "dimension",
        value: "30 mm",
        from: { x: 0, y: 100 },
        to: { x: 120, y: 100 },
        color: "black",
      },
      {
        kind: "dimension",
        value: "",
        from: { x: 0, y: 0 },
        to: { x: 30, y: 40 },
        color: "blue",
      },
    ] as const;
    const bed = withSketches("Cut it", [
      {
        path: "/a/Sketch.png",
        note: { frame, picture: { bed: true }, marks },
        size: { width: 400, height: 200 },
      },
    ]);
    assert.match(
      bed,
      /- \/a\/Sketch\.png: over a faint picture of the photo of the bed under the drawing, as the canvas shows it, which shows where the strokes lie and is no part of the sketch\. Its left edge lies at x = 10 mm and its right edge at x = 210 mm, its top at y = 20 mm and its bottom at y = 120 mm of the artboard\. One pixel of it is 0\.5 mm\.\n {2}Written on it by the user, in mm of the drawing:\n {2}- text "Cut \\"here\\"" in red, beginning at x = 30 mm, y = 30 mm\n {2}- dimension "30 mm" in black, from x = 10 mm, y = 70 mm to x = 70 mm, y = 70 mm, 60 mm long as drawn\n {2}- dimension without a value in blue, from x = 10 mm, y = 20 mm to x = 25 mm, y = 40 mm, 25 mm long as drawn\n/,
    );
    assert.match(
      bed,
      /A text or a dimension says in words what the user means/,
    );
    assert.doesNotMatch(bed, /A mark-up of a picture/);
    // On a plate of several, in mm of the canvas.
    assert.match(
      withSketches("", [
        {
          path: "/a/S.png",
          note: { frame, plate: 1, picture: { bed: true } },
          size: null,
        },
      ]),
      /photo of the bed .* of the canvas, where the plates lie side by side\./,
    );
    // On blank paper or a picture, in pixels and in percent of the sketch.
    const blank = withSketches("", [
      {
        path: "/a/S.png",
        note: { frame: null, marks },
        size: { width: 400, height: 200 },
      },
    ]);
    assert.match(
      blank,
      /Written on it by the user, in pixels of the sketch from its top left:\n {2}- text "Cut \\"here\\"" in red, beginning at pixel 40, 20 \(10 % from the left, 10 % from the top\)\n {2}- dimension "30 mm" in black, from pixel 0, 100 \(0 % from the left, 50 % from the top\) to pixel 120, 100 \(30 % from the left, 50 % from the top\), 120 pixels long as drawn/,
    );
    assert.match(
      withSketches("", [
        { path: "/a/S.png", note: { frame, marks }, size: null },
      ]),
      /in pixels of the sketch from its top left:\n {2}- text "Cut \\"here\\"" in red, beginning at pixel 40, 20\n/,
    );
  });

  it("refuses a file with a note that is no note, and keeps one with a note", () => {
    const data = new Uint8Array(4);
    const good = [
      { name: "Sketch.png", data, sketch: { frame: null } },
      { name: "a.png", data },
    ];
    assert.equal(attachmentsOf(good, en), good);
    assert.equal(
      attachmentsOf([{ name: "Sketch.png", data, sketch: { frame: 1 } }], en),
      en("chat.noFile"),
    );
  });
});

describe("the pad of a sketch", () => {
  it("has its tools, widths, colours, undo and clear, the background and its buttons, in German", () => {
    const html = sketchSheetHtml(de, { drawing: true });
    for (const [tool, name] of [
      ["pen", "Stift"],
      ["line", "Linie"],
      ["rect", "Rechteck"],
      ["ellipse", "Ellipse"],
      ["text", "Text"],
      ["dimension", "Maß"],
      ["eraser", "Radierer"],
    ]) {
      assert.match(
        html,
        new RegExp(`data-sketch-tool="${tool}" title="${name}"`),
      );
    }
    assert.match(
      html,
      /data-sketch-tool="pen" title="Stift" aria-label="Stift" aria-pressed="true"/,
    );
    assert.match(
      html,
      /data-width="4" title="Mittel" aria-label="Mittel" aria-pressed="true"/,
    );
    assert.match(
      html,
      /data-color="black" title="Schwarz" aria-label="Schwarz" aria-pressed="true"/,
    );
    assert.match(html, /data-color="red" title="Rot"/);
    assert.match(html, /data-sketch="undo" title="Rückgängig"/);
    assert.match(html, /data-sketch="clear" title="Leeren"/);
    assert.match(html, /data-ground="drawing" aria-pressed="true">Zeichnung</);
    assert.match(html, /data-ground="blank" aria-pressed="false">Leer</);
    assert.match(html, /data-sketch="cancel">Abbrechen</);
    assert.match(html, /data-sketch="send" disabled>In den Chat</);
    assert.match(
      html,
      /<canvas class="sketch-back"><\/canvas><canvas class="sketch-ink"/,
    );
    // The field of a text or a value, hidden until a tap asks for one.
    assert.match(
      html,
      /<input type="text" class="sketch-type" maxlength="80" autocomplete="off" spellcheck="false" enterkeyhint="done" hidden data-hint-text="Text" data-hint-dimension="Wert, etwa 30 mm"><\/div>/,
    );
    // Over a picture of the chat, the background is named so.
    assert.match(
      sketchSheetHtml(de, { drawing: true, ground: "Bild" }),
      /data-ground="drawing" aria-pressed="true">Bild</,
    );
    // Without a drawing to show behind, the pad has blank paper alone.
    assert.doesNotMatch(sketchSheetHtml(en, { drawing: false }), /data-ground/);
    assert.match(sketchSheetHtml(en, { drawing: false }), />Add to Chat</);
    // Of a drawing of several plates, a choice of what shows behind: one is none.
    assert.doesNotMatch(html, /data-sketch-place/);
    const places = [
      { value: "view", label: "What the canvas shows" },
      { value: "0", label: "Plate 1" },
      { value: "1", label: 'Plate 2 · Oak "<1>"' },
    ];
    const several = sketchSheetHtml(en, { drawing: true, places, place: "1" });
    assert.match(
      several,
      /<select class="sketch-place" data-sketch-place aria-label="What shows behind the sketch" title="What shows behind the sketch"><option value="view">What the canvas shows<\/option><option value="0">Plate 1<\/option><option value="1" selected>Plate 2 · Oak &quot;&lt;1&gt;&quot;<\/option><\/select>/,
    );
    // The pictures of the chat under a heading of their own, after the drawing.
    const pictures = sketchSheetHtml(en, {
      drawing: true,
      places: [
        { value: "view", label: "What the canvas shows" },
        {
          value: "picture:0",
          label: "Picture 1",
          group: "Pictures of the chat",
        },
        { value: "bed", label: "Photo of the bed" },
        {
          value: "picture:1",
          label: "Picture 2",
          group: "Pictures of the chat",
        },
      ],
      place: "picture:1",
    });
    assert.match(
      pictures,
      /<option value="view">What the canvas shows<\/option><optgroup label="Pictures of the chat"><option value="picture:0">Picture 1<\/option><option value="picture:1" selected>Picture 2<\/option><\/optgroup><option value="bed">Photo of the bed<\/option><\/select>/,
    );
    assert.doesNotMatch(
      sketchSheetHtml(en, { drawing: true, places: places.slice(0, 1) }),
      /data-sketch-place/,
    );
    assert.doesNotMatch(
      sketchSheetHtml(en, { drawing: false, places }),
      /data-sketch-place/,
    );
  });

  it("draws the drawing of the phone as an SVG of its own behind the sketch", () => {
    const svg = sketchSvg(
      {
        width: 300,
        height: 200,
        svg: '<rect x="10" y="10" width="50" height="40" stroke="#000" fill="none"/>',
        photo: { key: "k", x: 0, y: 0, width: 300, height: 200 },
      },
      600,
      400,
    );
    assert.match(
      svg,
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="600" height="400" viewBox="0 0 300 200">/,
    );
    assert.match(svg, /<rect width="300" height="200" fill="#ffffff"\/>/);
    assert.match(svg, /<rect x="10" y="10" width="50" height="40"/);
    // The photo of the bed stays out, as an SVG drawn as a picture can't load it.
    assert.doesNotMatch(svg, /api\/photo/);
    // A plate of several: the part of the canvas where it lies, 30 mm beside the
    // first, a tenth of its width.
    const canvas = { width: 300, height: 200, plates: 4, svg: "", photo: null };
    const second = plateFrame(canvas, 1);
    assert.deepEqual(second, { x: 330, y: 0, width: 300, height: 200 });
    const plate = sketchSvg(canvas, 600, 400, second);
    assert.match(plate, /viewBox="330 0 300 200">/);
    assert.match(
      plate,
      /<rect x="330" y="0" width="300" height="200" fill="#ffffff"\/>/,
    );
    // The fourth, under the first, 40 mm below it.
    assert.deepEqual(plateFrame(canvas, 3), {
      x: 0,
      y: 240,
      width: 300,
      height: 200,
    });
  });

  it("finds the plate that the photo of the bed lies under on the phone", () => {
    const photo = { key: "k", x: 340, y: 10, width: 200, height: 100 };
    assert.equal(
      photoPlate({ width: 300, height: 200, plates: 3, svg: "", photo }),
      1,
    );
    assert.equal(
      photoPlate({ width: 300, height: 200, plates: 3, svg: "", photo: null }),
      0,
    );
    // A canvas of one plate, which gives no number of plates.
    assert.equal(photoPlate({ width: 300, height: 200, svg: "", photo }), 0);
  });

  it("takes first the plate that the middle of the phone's canvas shows", () => {
    const canvas = { width: 300, height: 200, plates: 3, svg: "", photo: null };
    const box = { width: 400, height: 800 };
    // The middle of the box at x = 200 px: at a scale of 1, x = 200 - view.x mm.
    assert.equal(plateInView({ scale: 1, x: 0, y: 0 }, box, canvas), 0);
    assert.equal(plateInView({ scale: 1, x: -150, y: 0 }, box, canvas), 1);
    assert.equal(plateInView({ scale: 2, x: -1000, y: 0 }, box, canvas), 1);
    assert.equal(plateInView({ scale: 1, x: -5000, y: 0 }, box, canvas), 2);
    assert.equal(plateInView({ scale: 1, x: 5000, y: 0 }, box, canvas), 0);
    assert.equal(
      plateInView({ scale: 1, x: -5000, y: 0 }, box, {
        width: 300,
        height: 200,
        svg: "",
        photo: null,
      }),
      0,
    );
  });

  it("puts in the icons of Lucide as SVG", () => {
    assert.equal(
      sketchIcon([["path", { d: "M1 2" }]]),
      '<svg class="lucide sketch-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 2"/></svg>',
    );
  });
});
