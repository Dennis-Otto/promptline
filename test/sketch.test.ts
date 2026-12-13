import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  plateFrame,
  plateInView,
  sketchSvg,
} from "../src/renderer/phone/view.ts";
import { sketchIcon, sketchSheetHtml } from "../src/renderer/sketch-sheet.ts";
import { attachmentsOf } from "../src/shared/attachments.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  cleared,
  drawSketch,
  drawStroke,
  EMPTY_SKETCH,
  ERASER_SCALE,
  extended,
  padSize,
  padView,
  pngSize,
  type SketchContext,
  type Stroke,
  shownFrame,
  sketchNoteOf,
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
    lineWidth: 0,
    lineCap: "butt",
    lineJoin: "miter",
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
      /<select class="sketch-place" data-sketch-place aria-label="Which part of the drawing shows behind the sketch" title="Which part of the drawing shows behind the sketch"><option value="view">What the canvas shows<\/option><option value="0">Plate 1<\/option><option value="1" selected>Plate 2 · Oak &quot;&lt;1&gt;&quot;<\/option><\/select>/,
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
