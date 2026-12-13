/**
 * A sketch by hand for the chat, as docs/mcp.md describes it: the user draws with a
 * pen, lines, rectangles and ellipses on a pad, over a faint picture of the drawing as
 * the canvas shows it or on blank paper, and the sketch goes with the next message as
 * a picture. With a background, the message says which part of the artboard the
 * picture shows, so that the agent finds the place in mm of what the user drew. Plain
 * functions and values, so that the window, the phone and the tests share them.
 */
import { MAX_PLATES } from "./document/model.ts";

/** What draws on the pad: the pen by hand, a straight line, a rectangle, an ellipse, or the eraser. */
export type SketchTool = "pen" | "line" | "rect" | "ellipse" | "eraser";

/** The tools of the pad, in the order of its bar. */
export const SKETCH_TOOLS: readonly SketchTool[] = [
  "pen",
  "line",
  "rect",
  "ellipse",
  "eraser",
];

/** The widths of a stroke, in pixels of the picture: thin, medium and thick. */
export const SKETCH_WIDTHS = [2, 4, 8] as const;

/** How much wider the eraser takes away than the pen draws. */
export const ERASER_SCALE = 4;

/** The colours of the pen, as the system names them: black, red, blue and green. */
export const SKETCH_COLORS = {
  black: "#1d1d1f",
  red: "#ff3b30",
  blue: "#007aff",
  green: "#34c759",
} as const;

/** The name of a colour of the pen. */
export type SketchColor = keyof typeof SKETCH_COLORS;

/** How strongly the picture of the drawing shows behind the sketch, from 0 to 1. */
export const BACKGROUND_ALPHA = 0.6;

/** A point of the pad, in pixels of the picture from its top left. */
export interface SketchPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * A stroke of the pad: the points of the pen or of the eraser as they came, or the two
 * corners of a line, a rectangle or the box of an ellipse.
 */
export interface Stroke {
  readonly tool: SketchTool;
  readonly color: string;
  readonly width: number;
  readonly points: readonly SketchPoint[];
}

/** The strokes of the pad, and those that it had before each change, which undo brings back. */
export interface Sketch {
  readonly strokes: readonly Stroke[];
  readonly before: readonly (readonly Stroke[])[];
}

/** A pad with nothing on it. */
export const EMPTY_SKETCH: Sketch = { strokes: [], before: [] };

/** The pad with one more stroke, which undo takes away again. */
export function withStroke(sketch: Sketch, stroke: Stroke): Sketch {
  return stroke.points.length === 0
    ? sketch
    : {
        strokes: [...sketch.strokes, stroke],
        before: [...sketch.before, sketch.strokes],
      };
}

/** The pad as it was before its last change; as it is where it has none. */
export function undone(sketch: Sketch): Sketch {
  const last = sketch.before.at(-1);
  return last ? { strokes: last, before: sketch.before.slice(0, -1) } : sketch;
}

/** The pad cleared, which undo brings back; as it is where it is empty. */
export function cleared(sketch: Sketch): Sketch {
  return sketch.strokes.length === 0
    ? sketch
    : { strokes: [], before: [...sketch.before, sketch.strokes] };
}

/** The least distance in pixels between two points of the pen, so that a still hand adds none. */
const LEAST_STEP = 0.75;

/**
 * The stroke as the pointer moves on: the pen and the eraser take each point that lies
 * far enough from the last, a line, a rectangle and an ellipse their first point and
 * the point now.
 */
export function extended(stroke: Stroke, point: SketchPoint): Stroke {
  const first = stroke.points[0] ?? point;
  if (stroke.tool !== "pen" && stroke.tool !== "eraser") {
    return { ...stroke, points: [first, point] };
  }
  const last = stroke.points.at(-1) ?? first;
  return stroke.points.length > 0 &&
    Math.hypot(point.x - last.x, point.y - last.y) < LEAST_STEP
    ? stroke
    : { ...stroke, points: [...stroke.points, point] };
}

/** The few calls of a 2D context of a canvas that a sketch draws with. */
export interface SketchContext {
  globalCompositeOperation: string;
  strokeStyle: string | object;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void;
  stroke(): void;
}

/**
 * Draws a stroke: the eraser takes away what lies under it, so that the strokes lie on
 * a layer of their own over the background; a pen of one point is a dot.
 */
export function drawStroke(context: SketchContext, stroke: Stroke): void {
  const [first, ...rest] = stroke.points;
  if (!first) {
    return;
  }
  const eraser = stroke.tool === "eraser";
  context.globalCompositeOperation = eraser ? "destination-out" : "source-over";
  context.strokeStyle = eraser ? "#000000" : stroke.color;
  context.lineWidth = eraser ? stroke.width * ERASER_SCALE : stroke.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  const end = rest.at(-1) ?? first;
  if (stroke.tool === "rect") {
    context.rect(
      Math.min(first.x, end.x),
      Math.min(first.y, end.y),
      Math.abs(end.x - first.x),
      Math.abs(end.y - first.y),
    );
  } else if (stroke.tool === "ellipse") {
    context.ellipse(
      (first.x + end.x) / 2,
      (first.y + end.y) / 2,
      Math.abs(end.x - first.x) / 2,
      Math.abs(end.y - first.y) / 2,
      0,
      0,
      Math.PI * 2,
    );
  } else {
    context.moveTo(first.x, first.y);
    if (rest.length === 0) {
      context.lineTo(first.x, first.y);
    }
    for (const point of rest) {
      context.lineTo(point.x, point.y);
    }
  }
  context.stroke();
  context.globalCompositeOperation = "source-over";
}

/** Draws the strokes of a pad, the oldest first. */
export function drawSketch(
  context: SketchContext,
  strokes: readonly Stroke[],
): void {
  for (const stroke of strokes) {
    drawStroke(context, stroke);
  }
}

/** A part of the artboard in mm: its top left corner and its size. */
export interface SketchFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * What goes with the picture of a sketch: the part of the artboard that its background
 * shows, whose corners are those of the picture; null for a sketch on blank paper. A
 * sketch on a plate that the user chose says which, counted from 0, and its frame is
 * that plate, in mm of the canvas, where the plates lie in their rows.
 */
export interface SketchNote {
  readonly frame: SketchFrame | null;
  readonly plate?: number;
}

/** The view of the canvas, as src/renderer/canvas/view.ts has it: pixels a mm, and where the origin lies. */
export interface SketchView {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** The part of the artboard that a box of the canvas in pixels shows in a view of it. */
export function shownFrame(
  view: SketchView,
  box: {
    readonly left: number;
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
  },
): SketchFrame {
  return {
    x: (box.left - view.offsetX) / view.scale,
    y: (box.top - view.offsetY) / view.scale,
    width: Math.max(1, box.right - box.left) / view.scale,
    height: Math.max(1, box.bottom - box.top) / view.scale,
  };
}

/** The size in pixels of a pad as wide and high as a frame, as large as it fits in the most. */
export function padSize(
  frame: Pick<SketchFrame, "width" | "height">,
  most: { readonly width: number; readonly height: number },
): { width: number; height: number } {
  const scale = Math.min(most.width / frame.width, most.height / frame.height);
  return {
    width: Math.max(1, Math.round(frame.width * scale)),
    height: Math.max(1, Math.round(frame.height * scale)),
  };
}

/** The view that draws a frame of the artboard onto a pad of a width in pixels. */
export function padView(frame: SketchFrame, width: number): SketchView {
  const scale = width / frame.width;
  return { scale, offsetX: -frame.x * scale, offsetY: -frame.y * scale };
}

/** The most mm that a side of a frame takes, so that no number of a page grows without end. */
const MOST_MM = 100_000;

/** A number that a frame takes: finite and at most MOST_MM from 0. */
const fits = (value: unknown, least: number): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= least &&
  value <= MOST_MM;

/** The note of a sketch that the page or the phone sent; null where it is none. */
export function sketchNoteOf(raw: unknown): SketchNote | null {
  const note = raw as { frame?: unknown; plate?: unknown } | null | undefined;
  if (typeof note !== "object" || note === null) {
    return null;
  }
  if (note.frame === null) {
    return { frame: null };
  }
  const frame = note.frame as Record<string, unknown> | undefined;
  const plate = note.plate;
  return frame &&
    fits(frame.x, -MOST_MM) &&
    fits(frame.y, -MOST_MM) &&
    fits(frame.width, Number.MIN_VALUE) &&
    fits(frame.height, Number.MIN_VALUE) &&
    (plate === undefined ||
      (Number.isInteger(plate) &&
        (plate as number) >= 0 &&
        (plate as number) < MAX_PLATES))
    ? {
        frame: {
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height,
        },
        ...(plate === undefined ? {} : { plate: plate as number }),
      }
    : null;
}

/** The width and the height of a PNG, from its header; null for bytes that are no PNG. */
export function pngSize(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((byte, at) => bytes[at] !== byte)) {
    return null;
  }
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: data.getUint32(16), height: data.getUint32(20) };
}

/** A sketch that goes with a message: the path of its picture, its note and its size in pixels. */
export interface SentSketch {
  readonly path: string;
  readonly note: SketchNote;
  readonly size: { readonly width: number; readonly height: number } | null;
}

/** A length in mm as the agent reads it: at most one place after the point. */
const mm = (value: number) => `${Math.round(value * 10) / 10}`;

/** Where the sketch lies on the artboard, as the agent reads it. */
function placeOf(sketch: SentSketch): string {
  const frame = sketch.note.frame;
  if (!frame) {
    return `- ${sketch.path}: on blank paper, so an idea alone, with no place and no size on the drawing.`;
  }
  const pixel = sketch.size
    ? ` One pixel of it is ${Number((frame.width / sketch.size.width).toPrecision(3))} mm.`
    : "";
  const what =
    sketch.note.plate === undefined
      ? "the drawing as the canvas showed it"
      : `plate ${sketch.note.plate + 1} of the drawing, all of it`;
  return `- ${sketch.path}: over a faint picture of ${what}, which shows where the strokes lie and is no part of the sketch. Its left edge lies at x = ${mm(frame.x)} mm and its right edge at x = ${mm(frame.x + frame.width)} mm, its top at y = ${mm(frame.y)} mm and its bottom at y = ${mm(frame.y + frame.height)} mm of the ${sketch.note.plate === undefined ? "artboard" : "canvas, where the plates lie side by side"}.${pixel}`;
}

/**
 * The prompt with the sketches that the user drew for it: rough, made by hand, to be
 * understood in the context of the drawing and of the message and drawn cleanly, not
 * traced; as it is without.
 */
export function withSketches(
  prompt: string,
  sketches: readonly SentSketch[],
): string {
  if (sketches.length === 0) {
    return prompt;
  }
  const these = sketches.length === 1 ? "this sketch" : "these sketches";
  return `${prompt}\n\nThe user drew ${these} by hand in the chat, roughly, with a mouse or a finger:\n${sketches.map(placeOf).join("\n")}\nTake from a sketch what the user means, in the context of the drawing and of the message, and draw that cleanly with the tools of Promptline: straight lines, true circles, even curves and round sizes where they are meant. Don't trace its strokes one to one, and don't place the sketch on the drawing unless the user asks. Where it has the drawing behind it, place what it shows where it lies; where it has none, choose the place and the size.`.trimStart();
}
