/**
 * A sketch by hand for the chat, as docs/mcp.md describes it: the user draws with a
 * pen, lines, rectangles and ellipses and writes texts and dimensions on a pad, over a
 * faint picture of the drawing as the canvas shows it, over a picture of the chat that
 * it marks up, or on blank paper, and the sketch goes with the next message as a
 * picture. Over the drawing, the message says which part of the artboard the picture
 * shows, so that the agent finds the place in mm of what the user drew; over a picture
 * of the chat, which picture it marks up; and the texts and the dimensions come as
 * lines of their own. Plain functions and values, so that the window, the phone and
 * the tests share them.
 */
import { MAX_PLATES } from "./document/model.ts";
import { formatNumber, type Locale } from "./i18n.ts";

/**
 * What draws on the pad: the pen by hand, a straight line, a rectangle, an ellipse, a
 * text where the user taps, a dimension, which is a line with an arrowhead at each end
 * and its value, or the eraser.
 */
export type SketchTool =
  "pen" | "line" | "rect" | "ellipse" | "text" | "dimension" | "eraser";

/** The tools of the pad, in the order of its bar. */
export const SKETCH_TOOLS: readonly SketchTool[] = [
  "pen",
  "line",
  "rect",
  "ellipse",
  "text",
  "dimension",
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
 * A stroke of the pad: the points of the pen or of the eraser as they came, the two
 * corners of a line, a rectangle or the box of an ellipse, the two ends of a dimension,
 * or the one point where a text begins.
 */
export interface Stroke {
  readonly tool: SketchTool;
  readonly color: string;
  readonly width: number;
  readonly points: readonly SketchPoint[];
  /** The words of a text, or the value of a dimension, such as "30 mm". */
  readonly text?: string;
}

/** The most characters of a text or of the value of a dimension. */
export const MAX_MARK_TEXT = 80;

/** The most texts and dimensions of one sketch that its note takes. */
export const MAX_MARKS = 60;

/** Whether a stroke is a text or a dimension, which the agent gets in words as well. */
export const isMark = (stroke: Stroke): boolean =>
  stroke.tool === "text" || stroke.tool === "dimension";

/** The height of the letters of a text or of a value, in pixels of the picture, by the width chosen. */
export function textSize(width: number): number {
  return Math.round(10 + width * 2.5);
}

/** The font of a text of the pad at a size in pixels: the sans serif of the system, bold. */
export function sketchFont(size: number): string {
  return `600 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
}

/** How wide a text is in pixels at a size: the page measures it, the tests guess. */
export type Measure = (text: string, size: number) => number;

/** A width of a text that is near enough where nothing measures it: six tenths of its size a character. */
export const roughMeasure: Measure = (text, size) => text.length * size * 0.6;

/** The strokes of the pad, and those that it had before each change, which undo brings back. */
export interface Sketch {
  readonly strokes: readonly Stroke[];
  readonly before: readonly (readonly Stroke[])[];
}

/** A pad with nothing on it. */
export const EMPTY_SKETCH: Sketch = { strokes: [], before: [] };

/**
 * The pad with one more stroke, which undo takes away again: the eraser takes away each
 * text and each dimension that it touches, whole, as they are words and not ink.
 */
export function withStroke(
  sketch: Sketch,
  stroke: Stroke,
  measure: Measure = roughMeasure,
): Sketch {
  return stroke.points.length === 0
    ? sketch
    : {
        strokes: [...erasedBy(sketch.strokes, stroke, measure), stroke],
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

/** The point of a segment nearest to a point. */
function nearestOn(
  point: SketchPoint,
  from: SketchPoint,
  to: SketchPoint,
): SketchPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const along =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point.x - from.x) * dx + (point.y - from.y) * dy) / length,
          ),
        );
  return { x: from.x + along * dx, y: from.y + along * dy };
}

/** The box of a text in pixels: from where it begins, as high as its letters, about its middle. */
export function textBox(
  stroke: Stroke,
  measure: Measure = roughMeasure,
): { left: number; top: number; right: number; bottom: number } {
  const at = stroke.points[0] ?? { x: 0, y: 0 };
  const size = textSize(stroke.width);
  return {
    left: at.x,
    top: at.y - size / 2,
    right: at.x + measure(stroke.text ?? "", size),
    bottom: at.y + size / 2,
  };
}

/** Whether a point lies within a reach of a text or of the line of a dimension. */
function touches(
  mark: Stroke,
  point: SketchPoint,
  reach: number,
  measure: Measure,
): boolean {
  if (mark.tool === "text") {
    const box = textBox(mark, measure);
    const x = Math.max(box.left, Math.min(box.right, point.x));
    const y = Math.max(box.top, Math.min(box.bottom, point.y));
    return Math.hypot(point.x - x, point.y - y) <= reach;
  }
  const from = mark.points[0] as SketchPoint;
  const near = nearestOn(point, from, mark.points[1] ?? from);
  return Math.hypot(point.x - near.x, point.y - near.y) <= reach + mark.width;
}

/**
 * The strokes without the texts and the dimensions that an eraser touches anywhere on
 * its way, as wide as it takes away; all of them, the same list, for any other stroke
 * and where it touches none.
 */
export function erasedBy(
  strokes: readonly Stroke[],
  eraser: Stroke | null,
  measure: Measure = roughMeasure,
): readonly Stroke[] {
  if (eraser?.tool !== "eraser") {
    return strokes;
  }
  const reach = (eraser.width * ERASER_SCALE) / 2;
  // The way of the eraser, with a point at least every half of its reach.
  const way: SketchPoint[] = [];
  let last: SketchPoint | undefined;
  for (const point of eraser.points) {
    if (last) {
      const from = last;
      const steps = Math.ceil(
        Math.hypot(point.x - from.x, point.y - from.y) / (reach / 2),
      );
      for (let step = 1; step < steps; step += 1) {
        way.push({
          x: from.x + ((point.x - from.x) * step) / steps,
          y: from.y + ((point.y - from.y) * step) / steps,
        });
      }
    }
    way.push(point);
    last = point;
  }
  const kept = strokes.filter(
    (stroke) =>
      !(
        isMark(stroke) &&
        way.some((point) => touches(stroke, point, reach, measure))
      ),
  );
  return kept.length === strokes.length ? strokes : kept;
}

/** The least distance in pixels between two points of the pen, so that a still hand adds none. */
const LEAST_STEP = 0.75;

/**
 * The stroke as the pointer moves on: the pen and the eraser take each point that lies
 * far enough from the last, a line, a rectangle, an ellipse and a dimension their first
 * point and the point now, and a text stays where it begins.
 */
export function extended(stroke: Stroke, point: SketchPoint): Stroke {
  const first = stroke.points[0] ?? point;
  if (stroke.tool === "text") {
    return { ...stroke, points: [first] };
  }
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
  fillStyle: string | object;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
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

/** The white around the letters of a text, which keeps them legible on any picture. */
const HALO = "#ffffff";

/** Writes words at a point, about their middle, in a colour with a white edge around them. */
function write(
  context: SketchContext,
  words: string,
  color: string,
  size: number,
  at: SketchPoint,
  align: "left" | "center",
): void {
  context.font = sketchFont(size);
  context.textAlign = align;
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.lineWidth = Math.max(2, size / 5);
  context.strokeStyle = HALO;
  context.strokeText(words, at.x, at.y);
  context.fillStyle = color;
  context.fillText(words, at.x, at.y);
}

/** The length of the arrowheads of a dimension of a width, in pixels. */
export const arrowLength = (width: number): number => Math.max(9, width * 3);

/**
 * Draws a dimension: its line with an arrowhead at each end, and its value over its
 * middle along the line, the right way up.
 */
function drawDimension(
  context: SketchContext,
  stroke: Stroke,
  from: SketchPoint,
  to: SketchPoint,
): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const head = arrowLength(stroke.width);
  const spread = Math.PI / 7;
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  for (const [tip, toward] of [
    [from, angle],
    [to, angle + Math.PI],
  ] as const) {
    context.moveTo(
      tip.x + head * Math.cos(toward - spread),
      tip.y + head * Math.sin(toward - spread),
    );
    context.lineTo(tip.x, tip.y);
    context.lineTo(
      tip.x + head * Math.cos(toward + spread),
      tip.y + head * Math.sin(toward + spread),
    );
  }
  context.stroke();
  if (!stroke.text) {
    return;
  }
  // The value reads from left to right, over the line.
  const upright =
    angle > Math.PI / 2 || angle <= -Math.PI / 2 ? angle - Math.PI : angle;
  const size = textSize(stroke.width);
  context.save();
  context.translate((from.x + to.x) / 2, (from.y + to.y) / 2);
  context.rotate(upright);
  write(
    context,
    stroke.text,
    stroke.color,
    size,
    { x: 0, y: -(size / 2 + stroke.width) },
    "center",
  );
  context.restore();
}

/**
 * Draws a stroke: the eraser takes away what lies under it, so that the strokes lie on
 * a layer of their own over the background; a pen of one point is a dot; a text and a
 * dimension write their words with a white edge, legible on any picture.
 */
export function drawStroke(context: SketchContext, stroke: Stroke): void {
  const [first, ...rest] = stroke.points;
  if (!first) {
    return;
  }
  context.globalCompositeOperation =
    stroke.tool === "eraser" ? "destination-out" : "source-over";
  if (stroke.tool === "text") {
    write(
      context,
      stroke.text ?? "",
      stroke.color,
      textSize(stroke.width),
      first,
      "left",
    );
    return;
  }
  const eraser = stroke.tool === "eraser";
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
  } else if (stroke.tool === "dimension") {
    drawDimension(context, stroke, first, end);
    return;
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
 * A text or a dimension of a sketch, as the agent reads it besides the picture: where
 * it lies in pixels of the picture, its words and its colour.
 */
export type SketchMark =
  | {
      readonly kind: "text";
      readonly text: string;
      readonly at: SketchPoint;
      readonly color: SketchColor;
    }
  | {
      readonly kind: "dimension";
      /** The value that the user typed, such as "30 mm"; "" for none. */
      readonly value: string;
      readonly from: SketchPoint;
      readonly to: SketchPoint;
      readonly color: SketchColor;
    };

/**
 * The picture under a sketch that marks one up: a picture of the chat, by its key on
 * the phone or by its file in the window, or the photo of the bed that the canvas
 * shows; of an animation, the frame that it showed, from 1, and how many it has.
 */
export type SketchPicture = (
  | { readonly key: string }
  | { readonly path: string }
  | { readonly bed: true }
) & { readonly still?: { readonly at: number; readonly of: number } };

/**
 * What goes with the picture of a sketch: the part of the artboard that its background
 * shows, whose corners are those of the picture; null for a sketch on blank paper or
 * over a picture of the chat. A sketch on a plate that the user chose says which,
 * counted from 0, and its frame is that plate, in mm of the canvas, where the plates
 * lie in their rows. A sketch over a picture says which, and its texts and dimensions
 * come in words, in pixels of the picture.
 */
export interface SketchNote {
  readonly frame: SketchFrame | null;
  readonly plate?: number;
  readonly picture?: SketchPicture;
  readonly marks?: readonly SketchMark[];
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

/**
 * The length of a dimension drawn over the drawing, in mm, as the field of its value
 * offers it, as the language writes it: whole mm from 10 mm, a tenth below; "" where
 * the pad has no place in mm, as on blank paper or over a picture of the chat.
 */
export function drawnLength(
  from: SketchPoint,
  to: SketchPoint,
  frame: SketchFrame | null,
  size: { readonly width: number; readonly height: number },
  locale: Locale = "en",
): string {
  if (!frame) {
    return "";
  }
  const length = Math.hypot(
    ((to.x - from.x) * frame.width) / size.width,
    ((to.y - from.y) * frame.height) / size.height,
  );
  return `${formatNumber(locale, length >= 10 ? Math.round(length) : Math.round(length * 10) / 10)} mm`;
}

/** The name of a colour of the pen by its value; black for one that the pen has not. */
function colorName(color: string): SketchColor {
  return (
    (Object.keys(SKETCH_COLORS) as SketchColor[]).find(
      (name) => SKETCH_COLORS[name] === color,
    ) ?? "black"
  );
}

/** A point rounded to a tenth of a pixel, as a note carries it. */
const rounded = (point: SketchPoint): SketchPoint => ({
  x: Math.round(point.x * 10) / 10,
  y: Math.round(point.y * 10) / 10,
});

/**
 * The texts and the dimensions of the strokes, the oldest first, as a note carries them:
 * MAX_MARKS at most, as a note of more is refused with its whole message. The picture
 * shows them all.
 */
export function sketchMarks(strokes: readonly Stroke[]): SketchMark[] {
  const marks = strokes.flatMap((stroke): SketchMark[] => {
    const [first, second] = stroke.points;
    if (stroke.tool === "text" && first && stroke.text) {
      return [
        {
          kind: "text",
          text: stroke.text,
          at: rounded(first),
          color: colorName(stroke.color),
        },
      ];
    }
    return stroke.tool === "dimension" && first && second
      ? [
          {
            kind: "dimension",
            value: stroke.text ?? "",
            from: rounded(first),
            to: rounded(second),
            color: colorName(stroke.color),
          },
        ]
      : [];
  });
  return marks.slice(0, MAX_MARKS);
}

/** The most mm that a side of a frame takes, so that no number of a page grows without end. */
const MOST_MM = 100_000;

/** The most pixels from the corner that a point of a mark lies at. */
const MOST_PIXELS = 100_000;

/** The longest path of a file of the chat that a note names. */
const MAX_PATH = 1024;

/** A number that a frame takes: finite and at most MOST_MM from 0. */
const fits = (value: unknown, least: number): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= least &&
  value <= MOST_MM;

/** Words of a page without the characters that control: at least `least` of them, at most MAX_MARK_TEXT. */
const words = (value: unknown, least: number): value is string =>
  typeof value === "string" &&
  value.length >= least &&
  value.length <= MAX_MARK_TEXT &&
  !/\p{Cc}/u.test(value);

/** A point of a mark that a page sent; null where it is none. */
function pointFrom(raw: unknown): SketchPoint | null {
  const point = raw as { x?: unknown; y?: unknown } | null | undefined;
  const near = (value: unknown): value is number =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= MOST_PIXELS;
  return point && near(point.x) && near(point.y)
    ? { x: point.x, y: point.y }
    : null;
}

/** A text or a dimension that a page sent; null where it is none. */
function markFrom(raw: unknown): SketchMark | null {
  const mark = (raw ?? {}) as Record<string, unknown>;
  const color = mark.color as SketchColor;
  if (typeof color !== "string" || !Object.hasOwn(SKETCH_COLORS, color)) {
    return null;
  }
  if (mark.kind === "text") {
    const at = pointFrom(mark.at);
    return at && words(mark.text, 1)
      ? { kind: "text", text: mark.text, at, color }
      : null;
  }
  const from = pointFrom(mark.from);
  const to = pointFrom(mark.to);
  return mark.kind === "dimension" && from && to && words(mark.value, 0)
    ? { kind: "dimension", value: mark.value, from, to, color }
    : null;
}

/** The texts and the dimensions that a page sent; null where one of them is none, or too many. */
function marksFrom(raw: unknown): SketchMark[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_MARKS) {
    return null;
  }
  const marks = raw.map(markFrom);
  return marks.every((mark): mark is SketchMark => mark !== null)
    ? marks
    : null;
}

/** The picture that a page names under a sketch; null where it names none rightly. */
function pictureFrom(raw: unknown): SketchPicture | null {
  const picture = raw as Record<string, unknown> | null | undefined;
  if (typeof picture !== "object" || picture === null) {
    return null;
  }
  const still = picture.still as { at?: unknown; of?: unknown } | undefined;
  const counted = (value: unknown): value is number =>
    Number.isInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= MOST_PIXELS;
  if (
    still !== undefined &&
    !(
      counted(still?.at) &&
      counted(still.of) &&
      (still.at as number) <= (still.of as number)
    )
  ) {
    return null;
  }
  const kept = still
    ? { still: { at: still.at as number, of: still.of as number } }
    : {};
  const { key, path, bed } = picture;
  const named = [key, path, bed].filter((each) => each !== undefined);
  if (named.length !== 1) {
    return null;
  }
  if (bed === true) {
    return { bed: true, ...kept };
  }
  if (typeof key === "string" && /^[\w-]{1,100}$/.test(key)) {
    return { key, ...kept };
  }
  return typeof path === "string" &&
    path.length > 0 &&
    path.length <= MAX_PATH &&
    !/\p{Cc}/u.test(path)
    ? { path, ...kept }
    : null;
}

/** The note of a sketch that the page or the phone sent; null where it is none. */
export function sketchNoteOf(raw: unknown): SketchNote | null {
  const note = raw as
    | { frame?: unknown; plate?: unknown; picture?: unknown; marks?: unknown }
    | null
    | undefined;
  if (typeof note !== "object" || note === null) {
    return null;
  }
  const marks = note.marks === undefined ? [] : marksFrom(note.marks);
  const picture =
    note.picture === undefined ? undefined : pictureFrom(note.picture);
  if (marks === null || picture === null) {
    return null;
  }
  const more = {
    ...(picture ? { picture } : {}),
    ...(marks.length > 0 ? { marks } : {}),
  };
  // A picture of the chat has no place in mm, and the photo of the bed always has one.
  const bed = picture !== undefined && "bed" in picture;
  if (note.frame === null) {
    return bed ? null : { frame: null, ...more };
  }
  const frame = note.frame as Record<string, unknown> | undefined;
  const plate = note.plate;
  return frame &&
    (picture === undefined || bed) &&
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
        ...more,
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

/**
 * A picture of the chat as the agent knows it: what made it, its file, which the tools
 * of the agent name it by, its key in the chat, and what tells it from the others.
 */
export interface NamedPicture {
  /**
   * A picture that generate_pictures made, a view of the 3D model, the picture that
   * the user chose in the chat, a photo that the user sent, or one that the chat no
   * longer knows.
   */
  readonly kind: "generated" | "view" | "chosen" | "photo" | "unknown";
  readonly key?: string;
  readonly path?: string;
  /** What a view of the 3D model shows, as its row in the chat says. */
  readonly title?: string;
  /** The name of a photo as the user sent it. */
  readonly name?: string;
  /** Its place in its slideshow, from 1, and how many pictures the slideshow has. */
  readonly number?: { readonly at: number; readonly of: number };
}

/**
 * A sketch that goes with a message: the path of its picture, its note and its size in
 * pixels, and the picture of the chat that it marks up, as the chat names it.
 */
export interface SentSketch {
  readonly path: string;
  readonly note: SketchNote;
  readonly size: { readonly width: number; readonly height: number } | null;
  readonly picture?: NamedPicture;
}

/** A length in mm as the agent reads it: at most one place after the point. */
const mm = (value: number) => `${Math.round(value * 10) / 10}`;

/** Where the edges of a sketch lie in mm, as the agent reads them. */
function edgesOf(frame: SketchFrame, plate: number | undefined): string {
  return `Its left edge lies at x = ${mm(frame.x)} mm and its right edge at x = ${mm(frame.x + frame.width)} mm, its top at y = ${mm(frame.y)} mm and its bottom at y = ${mm(frame.y + frame.height)} mm of the ${plate === undefined ? "artboard" : "canvas, where the plates lie side by side"}.`;
}

/** The picture of the chat that a sketch marks up, in the words of the agent. */
function pictureWords(picture: NamedPicture): string {
  const file = picture.path ? `, ${picture.path}` : "";
  const key = picture.key ? ` (its key in the chat: ${picture.key})` : "";
  switch (picture.kind) {
    case "generated":
      return `${picture.number ? `picture ${picture.number.at} of ${picture.number.of}` : "a picture"} that generate_pictures made${file}${key}`;
    case "view":
      return `the view ${JSON.stringify(picture.title ?? "")} of the 3D model${file}${key}`;
    case "chosen":
      return `the picture that the user chose in the chat${file}${key}`;
    case "photo":
      return `the photo ${JSON.stringify(picture.name ?? "")} that the user sent${file}${key}`;
    default:
      return `a picture of the chat${file}${key}`;
  }
}

/** Where the sketch lies on the artboard, or which picture it marks up, as the agent reads it. */
function placeOf(sketch: SentSketch): string {
  const { frame, plate, picture } = sketch.note;
  if (picture && !("bed" in picture)) {
    const named = sketch.picture ?? {
      kind: "unknown",
      ...("key" in picture ? { key: picture.key } : { path: picture.path }),
    };
    const still = picture.still
      ? `, as frame ${picture.still.at} of the ${picture.still.of} of the animation showed`
      : "";
    return `- ${sketch.path}: a mark-up of ${pictureWords(named)}: drawn over that picture, whole and as wide and high as it${still}. Each stroke, text and dimension marks what to change there, such as "make this thicker here".`;
  }
  if (!frame) {
    return `- ${sketch.path}: on blank paper, so an idea alone, with no place and no size on the drawing.`;
  }
  const pixel = sketch.size
    ? ` One pixel of it is ${Number((frame.width / sketch.size.width).toPrecision(3))} mm.`
    : "";
  const what = picture
    ? "the photo of the bed under the drawing, as the canvas shows it"
    : plate === undefined
      ? "the drawing as the canvas showed it"
      : `plate ${plate + 1} of the drawing, all of it`;
  return `- ${sketch.path}: over a faint picture of ${what}, which shows where the strokes lie and is no part of the sketch. ${edgesOf(frame, plate)}${pixel}`;
}

/** A share from 0 to 1 in whole percent. */
const percent = (share: number) => `${Math.round(share * 100)} %`;

/** The texts and the dimensions of a sketch, a line each, in mm where it lies on the drawing. */
function marksOf(sketch: SentSketch): string {
  const marks = sketch.note.marks ?? [];
  if (marks.length === 0) {
    return "";
  }
  const { frame } = sketch.note;
  const size = sketch.size;
  const scale =
    frame && size
      ? { x: frame.width / size.width, y: frame.height / size.height }
      : null;
  const place = (point: SketchPoint) => {
    if (frame && scale) {
      return `x = ${mm(frame.x + point.x * scale.x)} mm, y = ${mm(frame.y + point.y * scale.y)} mm`;
    }
    const pixel = `pixel ${Math.round(point.x)}, ${Math.round(point.y)}`;
    return size
      ? `${pixel} (${percent(point.x / size.width)} from the left, ${percent(point.y / size.height)} from the top)`
      : pixel;
  };
  const lines = marks.map((mark) => {
    if (mark.kind === "text") {
      return `  - text ${JSON.stringify(mark.text)} in ${mark.color}, beginning at ${place(mark.at)}`;
    }
    const across = mark.to.x - mark.from.x;
    const down = mark.to.y - mark.from.y;
    const drawn = scale
      ? `${mm(Math.hypot(across * scale.x, down * scale.y))} mm`
      : `${Math.round(Math.hypot(across, down))} pixels`;
    const value = mark.value
      ? `dimension ${JSON.stringify(mark.value)}`
      : "dimension without a value";
    return `  - ${value} in ${mark.color}, from ${place(mark.from)} to ${place(mark.to)}, ${drawn} long as drawn`;
  });
  return `\n  Written on it by the user, ${scale ? "in mm of the drawing" : "in pixels of the sketch from its top left"}:\n${lines.join("\n")}`;
}

/**
 * The prompt with the sketches that the user drew for it: rough, made by hand, to be
 * understood in the context of the drawing or of the picture that a sketch marks up
 * and of the message, and drawn cleanly, not traced; their texts and dimensions as
 * lines of their own; as it is without.
 */
export function withSketches(
  prompt: string,
  sketches: readonly SentSketch[],
): string {
  if (sketches.length === 0) {
    return prompt;
  }
  const these = sketches.length === 1 ? "this sketch" : "these sketches";
  const written = sketches.some(
    (sketch) => (sketch.note.marks?.length ?? 0) > 0,
  )
    ? " A text or a dimension says in words what the user means: the value of a dimension is the size between its ends, whatever its strokes measure, and a text names or asks for what it stands at."
    : "";
  const markedUp = sketches.some(
    (sketch) => sketch.note.picture && !("bed" in sketch.note.picture),
  )
    ? " A mark-up of a picture of the chat asks for a change of what that picture shows: understand each mark in the context of that picture, make the change where the picture comes from, such as the drawing, the 3D model or new pictures, and never trace the marks or place the sketch."
    : "";
  return `${prompt}\n\nThe user drew ${these} by hand in the chat, roughly, with a mouse or a finger:\n${sketches.map((sketch) => placeOf(sketch) + marksOf(sketch)).join("\n")}\nTake from a sketch what the user means, in the context of the drawing and of the message, and draw that cleanly with the tools of Promptline: straight lines, true circles, even curves and round sizes where they are meant. Don't trace its strokes one to one, and don't place the sketch on the drawing unless the user asks. Where it has the drawing behind it, place what it shows where it lies; where it has none, choose the place and the size.${written}${markedUp}`.trimStart();
}
