/**
 * The drawing of a page of a PDF, from the list of operators into which pdf.js reads
 * it, in mm on the page, its top left corner at 0, 0, y down: each path that it fills
 * or strokes with its colours and the width of its line; the text of each font whose
 * glyphs the PDF holds as outlines, a path for each run; each picture with its pixels
 * and where it lies; and what the drawing can't take, such as text of a font that the
 * PDF names but doesn't hold, which it gives with its place and size so that the user or
 * the agent can set it again. A clip cuts what it hides: a convex one exactly, any other
 * by the points of what it clips; a picture by its pixels. Content that the PDF hides,
 * such as a layer turned off, stays out, and so do the shapes that a soft mask is made
 * of, such as the shades of a drop shadow, which the page never shows itself. As plain functions over the operators, so that
 * the tests run them without pdf.js; the codes of the operators are pdf.js's, which a
 * test holds to them.
 */
import type { Matrix } from "./model.ts";
import {
  apply,
  type Box,
  boxesMeet,
  boxOfSubpaths,
  clipPixels,
  clipToConvex,
  convexPolygon,
  flatten,
  insideRegion,
  invert,
  multiply,
  type Point,
  type Region,
  type Segment,
  type Subpath,
  within,
} from "./path-clip.ts";

/** The codes of the operators of pdf.js that the drawing reads, as its OPS names them. */
export const PDF_OPS = {
  dependency: 1,
  setLineWidth: 2,
  setDash: 6,
  setGState: 9,
  save: 10,
  restore: 11,
  transform: 12,
  stroke: 20,
  closeStroke: 21,
  fill: 22,
  eoFill: 23,
  fillStroke: 24,
  eoFillStroke: 25,
  closeFillStroke: 26,
  closeEOFillStroke: 27,
  endPath: 28,
  clip: 29,
  eoClip: 30,
  beginText: 31,
  setCharSpacing: 33,
  setWordSpacing: 34,
  setHScale: 35,
  setLeading: 36,
  setFont: 37,
  setTextRenderingMode: 38,
  setTextRise: 39,
  moveText: 40,
  setLeadingMoveText: 41,
  setTextMatrix: 42,
  nextLine: 43,
  showText: 44,
  setStrokeColorN: 53,
  setFillColorN: 55,
  setStrokeRGBColor: 58,
  setFillRGBColor: 59,
  shadingFill: 62,
  beginMarkedContent: 69,
  beginMarkedContentProps: 70,
  endMarkedContent: 71,
  paintFormXObjectBegin: 74,
  paintFormXObjectEnd: 75,
  beginGroup: 76,
  endGroup: 77,
  paintImageMaskXObject: 83,
  paintImageMaskXObjectGroup: 84,
  paintImageXObject: 85,
  paintInlineImageXObject: 86,
  paintInlineImageXObjectGroup: 87,
  paintImageXObjectRepeat: 88,
  paintImageMaskXObjectRepeat: 89,
  paintSolidColorImageMask: 90,
  constructPath: 91,
  setStrokeTransparent: 92,
  setFillTransparent: 93,
  rawFillPath: 94,
} as const;

/** The codes of the steps of a path of pdf.js, as its DrawOPS names them. */
export const PDF_DRAW = {
  moveTo: 0,
  lineTo: 1,
  curveTo: 2,
  quadraticCurveTo: 3,
  closePath: 4,
} as const;

/** The kinds of pixels of a picture of pdf.js, as its ImageKind names them. */
export const PDF_IMAGE = { gray1: 1, rgb: 2, rgba: 3 } as const;

/** The largest picture that comes in, in pixels: 40 megapixels, 160 MB as RGBA. */
export const MAX_PICTURE_PIXELS = 40_000_000;

/** A list of operators of pdf.js: the code of each and its arguments. */
export interface PdfOperators {
  readonly fnArray: readonly number[];
  readonly argsArray: readonly unknown[];
}

/** A font as pdf.js gives it, as far as the drawing reads it. */
export interface PdfFont {
  /** Whether the PDF names the font but doesn't hold it, so that its glyphs have no outlines. */
  readonly missingFile?: boolean;
  readonly fontMatrix?: readonly number[];
  readonly vertical?: boolean;
  readonly isType3Font?: boolean;
  /** The operators of each glyph of a font of Type 3. */
  readonly charProcOperatorList?: ReadonlyMap<unknown, PdfOperators>;
}

/** A glyph of a run of text, as pdf.js gives it. */
export interface PdfGlyph {
  readonly fontChar: string;
  readonly unicode: string;
  readonly width: number;
  readonly isSpace?: boolean;
  readonly isInFont?: boolean;
  readonly accent?: {
    readonly fontChar: string;
    readonly offset: { readonly x: number; readonly y: number };
  } | null;
  readonly operatorListId?: unknown;
}

/** The pixels of a picture as pdf.js gives them. */
export interface PdfImage {
  readonly width: number;
  readonly height: number;
  readonly kind?: number;
  readonly data?: ArrayLike<number> | string | null;
}

/** Where the drawing looks up what the operators name: fonts, the outlines of glyphs, pictures and hidden content. */
export interface PdfSource {
  font(id: string): PdfFont | undefined;
  /** The steps of the outline of a glyph in the units of its font, by DrawOPS; none for a glyph without one. */
  glyph(font: string, character: string): ArrayLike<number> | undefined;
  image(id: string): PdfImage | undefined;
  /** Whether content marked as optional, such as a layer of the PDF, shows. */
  visible(properties: unknown): boolean;
}

/** A path that the page fills, strokes or both, in mm on the page. */
export interface DrawnShape {
  readonly kind: "shape";
  /** The text of the glyphs where it is a run of text, else null. */
  readonly text: string | null;
  readonly subpaths: readonly Subpath[];
  readonly fill: string | null;
  readonly stroke: string | null;
  /** The width of its line in mm, 0 for the thinnest that the device draws. */
  readonly strokeWidth: number;
  readonly evenOdd: boolean;
  /** Whether the PDF draws its line in dashes, as the folds of a plan; its outline is the whole line. */
  readonly dashed?: true;
}

/** A picture of the page: its pixels in RGBA, and the matrix from its pixels, rows down, to mm on the page. */
export interface DrawnPicture {
  readonly kind: "picture";
  readonly pixels: Uint8Array;
  /** Whether the pixels are a PNG of them already, which the thread of the work made (pdf-read.ts). */
  readonly png?: true;
  readonly columns: number;
  readonly rows: number;
  readonly matrix: Matrix;
}

/** Text of a font that the PDF doesn't hold: where its line starts in mm and how large it is. */
export interface LooseText {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** What the drawing can't take as it is, once each. */
export type PdfLeftOut =
  | "gradient"
  | "pattern"
  | "dash"
  | "mask"
  | "vertical-text"
  | "large-picture"
  | "unreadable-picture";

export interface PageDrawing {
  /** The paths and pictures, in the order in which the page paints them. */
  readonly drawn: readonly (DrawnShape | DrawnPicture)[];
  readonly loose: readonly LooseText[];
  readonly leftOut: readonly PdfLeftOut[];
  /** How many paths and pictures a clip hid whole. */
  readonly hidden: number;
  /** How many paths reach beyond a clip that isn't convex, and came in whole. */
  readonly partly: number;
}

interface Clip {
  readonly subpaths: readonly Subpath[];
  readonly evenOdd: boolean;
  /** The box of the clip; null for an empty one, which hides all. */
  readonly box: Box | null;
  readonly convex: readonly Point[] | null;
  readonly region: Region;
}

interface State {
  ctm: Matrix;
  lineWidth: number;
  fill: string | null;
  stroke: string | null;
  fillPattern: boolean;
  strokePattern: boolean;
  fillAlpha: number;
  strokeAlpha: number;
  dashed: boolean;
  /** Whether a soft mask lets only a part of what is painted show. */
  masked: boolean;
  clips: readonly Clip[];
  font: string | null;
  fontSize: number;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  leading: number;
  rise: number;
  render: number;
  textMatrix: Matrix;
  x: number;
  y: number;
  lineX: number;
  lineY: number;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** The scale of the lengths of a matrix, as a line drawn through it grows. */
function scaleOf(m: Matrix): number {
  return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
}

/** The parts of a path of steps of DrawOPS, each point taken through a matrix. */
export function subpathsOf(steps: ArrayLike<number>, m: Matrix): Subpath[] {
  const out: Subpath[] = [];
  let start: Point | null = null;
  let segments: Segment[] = [];
  let last: Point = [0, 0];
  let origin: Point = [0, 0];
  const flush = (closed: boolean) => {
    if (start !== null && segments.length > 0) {
      out.push({ start, segments, closed });
    }
    start = null;
    segments = [];
  };
  const at = (index: number): Point =>
    apply(m, [steps[index] as number, steps[index + 1] as number]);
  const begin = () => {
    if (start === null) {
      start = last;
      origin = last;
    }
  };
  for (let index = 0; index < steps.length; ) {
    switch (steps[index]) {
      case PDF_DRAW.moveTo:
        flush(false);
        last = at(index + 1);
        start = last;
        origin = last;
        index += 3;
        break;
      case PDF_DRAW.lineTo:
        begin();
        last = at(index + 1);
        segments.push({ kind: "L", to: last });
        index += 3;
        break;
      case PDF_DRAW.curveTo: {
        begin();
        const [c1, c2] = [at(index + 1), at(index + 3)];
        last = at(index + 5);
        segments.push({ kind: "C", c1, c2, to: last });
        index += 7;
        break;
      }
      case PDF_DRAW.quadraticCurveTo: {
        begin();
        const from = last;
        const control = at(index + 1);
        last = at(index + 3);
        const third = (a: Point, b: Point): Point => [
          a[0] + ((b[0] - a[0]) * 2) / 3,
          a[1] + ((b[1] - a[1]) * 2) / 3,
        ];
        segments.push({
          kind: "C",
          c1: third(from, control),
          c2: third(last, control),
          to: last,
        });
        index += 5;
        break;
      }
      case PDF_DRAW.closePath:
        flush(true);
        last = origin;
        index += 1;
        break;
      default:
        // A step that pdf.js doesn't make: what came before it stays.
        index = steps.length;
    }
  }
  flush(false);
  return out;
}

/**
 * The pixels in RGBA of rows of bits, eight pixels a byte from its highest bit on, each row
 * from a byte of its own: the colour of a bit of 1 and that of a bit of 0. Each pixel is
 * written as one number, as a scan of a page at 600 dpi has 35 million of them.
 */
function bitPixels(
  data: ArrayLike<number>,
  width: number,
  height: number,
  one: readonly number[],
  zero: readonly number[],
): Uint8Array {
  const [on, off] = new Uint32Array(
    Uint8Array.from([...one, ...zero]).buffer,
  ) as unknown as readonly [number, number];
  const out = new Uint32Array(width * height);
  const stride = Math.ceil(width / 8);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const bit =
        ((data[y * stride + (x >> 3)] as number) >> (7 - (x & 7))) & 1;
      out[y * width + x] = bit ? on : off;
    }
  }
  return new Uint8Array(out.buffer);
}

/** The pixels of a picture of pdf.js in RGBA; null where it has none that can be read. */
function rgbaOf(image: PdfImage): Uint8Array | null {
  const { width, height, kind, data } = image;
  if (!data || typeof data === "string") {
    return null;
  }
  if (kind === PDF_IMAGE.gray1) {
    // A bit of 1 is white, as pdf.js paints it.
    return bitPixels(data, width, height, [255, 255, 255, 255], [0, 0, 0, 255]);
  }
  const out = new Uint8Array(width * height * 4);
  if (kind === PDF_IMAGE.rgba) {
    for (let at = 0; at < out.length; at += 1) {
      out[at] = data[at] as number;
    }
    return out;
  }
  if (kind === PDF_IMAGE.rgb) {
    for (let at = 0; at < width * height; at += 1) {
      out[at * 4] = data[at * 3] as number;
      out[at * 4 + 1] = data[at * 3 + 1] as number;
      out[at * 4 + 2] = data[at * 3 + 2] as number;
      out[at * 4 + 3] = 255;
    }
    return out;
  }
  return null;
}

/** A mask of one bit a pixel as pixels of a colour: a bit of 0 paints, as pdf.js decodes it. */
function maskPixels(image: PdfImage, color: string): Uint8Array | null {
  const { width, height, data } = image;
  if (!data || typeof data === "string") {
    return null;
  }
  const rgb = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  );
  return bitPixels(data, width, height, [...rgb, 0], [...rgb, 255]);
}

/** The colour of a paint that shows, null for none: black for a pattern, which is noted. */
function colorOf(
  color: string | null,
  pattern: boolean,
  alpha: number,
  leftOut: Set<PdfLeftOut>,
): string | null {
  if (alpha <= 0) {
    return null;
  }
  if (pattern) {
    leftOut.add("pattern");
    return "#000000";
  }
  return color;
}

/**
 * The drawing of a page from its operators, in mm through `page`, the matrix from the
 * space of the PDF to mm on the page with y down, as the viewport of pdf.js makes it.
 */
export function drawPage(
  operators: PdfOperators,
  page: Matrix,
  source: PdfSource,
): PageDrawing {
  const drawn: (DrawnShape | DrawnPicture)[] = [];
  const loose: LooseText[] = [];
  const leftOut = new Set<PdfLeftOut>();
  let hidden = 0;
  let partly = 0;
  let state: State = {
    ctm: page,
    lineWidth: 1,
    fill: "#000000",
    stroke: "#000000",
    fillPattern: false,
    strokePattern: false,
    fillAlpha: 1,
    strokeAlpha: 1,
    dashed: false,
    masked: false,
    clips: [],
    font: null,
    fontSize: 0,
    charSpacing: 0,
    wordSpacing: 0,
    hScale: 1,
    leading: 0,
    rise: 0,
    render: 0,
    textMatrix: IDENTITY,
    x: 0,
    y: 0,
    lineX: 0,
    lineY: 0,
  };
  const stack: State[] = [];
  const marked: boolean[] = [];
  // The transparency groups that the operators stand in, and whether each makes a mask.
  const groups: boolean[] = [];
  let pendingClip: "nonzero" | "evenodd" | null = null;
  const shows = () => marked.every(Boolean) && !groups.includes(true);
  const save = () => stack.push({ ...state });
  const restore = () => {
    state = stack.pop() ?? state;
  };
  const transform = (m: Matrix) => {
    state.ctm = multiply(state.ctm, m);
  };
  const addClip = (subpaths: readonly Subpath[], evenOdd: boolean) => {
    state.clips = [
      ...state.clips,
      {
        subpaths,
        evenOdd,
        box: boxOfSubpaths(subpaths),
        convex: convexPolygon(subpaths),
        region: { polygons: subpaths.map(flatten), evenOdd },
      },
    ];
  };
  const clipBox = (box: readonly number[], m: Matrix = state.ctm) => {
    const [x0, y0, x1, y1] = box as [number, number, number, number];
    addClip(
      subpathsOf([0, x0, y0, 1, x1, y0, 1, x1, y1, 1, x0, y1, 4], m),
      false,
    );
  };

  /** Adds a shape where its clips leave any of it, cut to them. */
  const add = (shape: DrawnShape) => {
    let subpaths = shape.subpaths;
    let whole = true;
    for (const clip of state.clips) {
      const box = boxOfSubpaths(subpaths) as Box;
      if (!clip.box || !boxesMeet(box, clip.box)) {
        hidden += 1;
        return;
      }
      if (clip.convex) {
        subpaths = clipToConvex(subpaths, clip.convex, shape.fill !== null);
        if (subpaths.length === 0) {
          hidden += 1;
          return;
        }
        continue;
      }
      const lies = within(
        subpaths,
        clip.region,
        shape.fill !== null,
        shape.evenOdd,
      );
      if (lies === "none") {
        hidden += 1;
        return;
      }
      whole &&= lies === "all";
    }
    if (!whole) {
      partly += 1;
    }
    if (state.masked) {
      leftOut.add("mask");
    }
    drawn.push({ ...shape, subpaths });
  };

  /** Paints a path in mm by the paint of the state. */
  const paint = (
    subpaths: readonly Subpath[],
    fills: boolean,
    strokes: boolean,
    evenOdd: boolean,
    text: string | null = null,
    lineScale = scaleOf(state.ctm),
  ) => {
    const fill = fills
      ? colorOf(state.fill, state.fillPattern, state.fillAlpha, leftOut)
      : null;
    const stroke = strokes
      ? colorOf(state.stroke, state.strokePattern, state.strokeAlpha, leftOut)
      : null;
    if ((fill === null && stroke === null) || subpaths.length === 0) {
      return;
    }
    const dashed = stroke !== null && state.dashed;
    if (dashed) {
      leftOut.add("dash");
    }
    add({
      kind: "shape",
      text,
      subpaths,
      fill,
      stroke,
      strokeWidth: stroke === null ? 0 : state.lineWidth * lineScale,
      evenOdd,
      ...(dashed ? { dashed } : {}),
    });
  };

  /**
   * Adds a picture of pixels in RGBA, which `read` gives, at the unit square of the
   * matrix, its top row at 1; a picture larger than MAX_PICTURE_PIXELS stays out
   * before its pixels are made.
   */
  const picture = (
    read: () => Uint8Array | null,
    columns: number,
    rows: number,
    m: Matrix,
  ) => {
    if (columns * rows > MAX_PICTURE_PIXELS) {
      leftOut.add("large-picture");
      return;
    }
    const pixels = read();
    if (!pixels) {
      leftOut.add("unreadable-picture");
      return;
    }
    const matrix = multiply(m, [1 / columns, 0, 0, -1 / rows, 0, 1]);
    const corners = [
      [0, 0],
      [columns, 0],
      [columns, rows],
      [0, rows],
    ].map((corner) => apply(matrix, corner as unknown as Point));
    const toPixels = invert(matrix);
    if (!toPixels) {
      return;
    }
    const box = boxOfSubpaths([
      {
        start: corners[0] as Point,
        segments: corners.slice(1).map((to) => ({ kind: "L", to })),
        closed: true,
      },
    ]) as Box;
    for (const clip of state.clips) {
      if (!clip.box || !boxesMeet(box, clip.box)) {
        hidden += 1;
        return;
      }
      // A convex clip round the whole picture leaves its pixels as they are.
      if (
        clip.convex &&
        corners.every((corner) =>
          insideRegion(corner, [clip.convex as Point[]], false),
        )
      ) {
        continue;
      }
      const kept = clipPixels(pixels, columns, rows, {
        polygons: clip.region.polygons.map((polygon) =>
          polygon.map((point) => apply(toPixels, point)),
        ),
        evenOdd: clip.evenOdd,
      });
      if (kept === 0) {
        hidden += 1;
        return;
      }
    }
    if (state.masked) {
      leftOut.add("mask");
    }
    drawn.push({ kind: "picture", pixels, columns, rows, matrix });
  };

  const image = (data: PdfImage, m: Matrix) =>
    picture(() => rgbaOf(data), data.width, data.height, m);

  const mask = (data: PdfImage, m: Matrix) => {
    const read = typeof data.data === "string" ? source.image(data.data) : data;
    const color = colorOf(
      state.fill,
      state.fillPattern,
      state.fillAlpha,
      leftOut,
    );
    if (color === null) {
      return;
    }
    picture(
      () => (read ? maskPixels(read, color) : null),
      data.width,
      data.height,
      m,
    );
  };

  /** The text of a run, written out. */
  const textOf = (glyphs: readonly (PdfGlyph | number)[]) =>
    glyphs
      .filter((glyph): glyph is PdfGlyph => typeof glyph !== "number")
      .map((glyph) => glyph.unicode)
      .join("");

  const showText = (glyphs: readonly (PdfGlyph | number)[]) => {
    const fontId = state.font;
    const font = fontId === null ? undefined : source.font(fontId);
    if (fontId === null || !font || state.fontSize === 0) {
      return;
    }
    if (font.vertical) {
      leftOut.add("vertical-text");
      return;
    }
    const size = Math.abs(state.fontSize);
    const direction = Math.sign(state.fontSize);
    const fontMatrix = (font.fontMatrix ?? [
      0.001, 0, 0, 0.001, 0, 0,
    ]) as Matrix;
    const base = multiply(multiply(state.ctm, state.textMatrix), [
      1,
      0,
      0,
      1,
      state.x,
      state.y + state.rise,
    ]);
    const mode = state.render & 3;
    const visible = shows() && mode !== 3;
    let x = 0;
    if (font.isType3Font) {
      // Each glyph runs its own operators, at its place in the run.
      const scaled = multiply(base, [
        state.hScale * direction,
        0,
        0,
        direction,
        0,
        0,
      ]);
      for (const glyph of glyphs) {
        if (typeof glyph === "number") {
          x -= (glyph * size) / 1000;
          continue;
        }
        const list = font.charProcOperatorList?.get(glyph.operatorListId);
        if (list && visible) {
          save();
          state.ctm = multiply(
            multiply(scaled, [size, 0, 0, size, x, 0]),
            fontMatrix,
          );
          run(list);
          restore();
        }
        x +=
          glyph.width * fontMatrix[0] * size +
          ((glyph.isSpace ? state.wordSpacing : 0) + state.charSpacing) *
            direction;
      }
      state.x += x * state.hScale * direction;
      return;
    }
    const text = textOf(glyphs);
    if (font.missingFile && visible && text.trim() !== "") {
      const [left, top] = apply(base, [0, 0]);
      loose.push({
        text,
        x: left,
        y: top,
        size: size * Math.hypot(base[2], base[3]),
      });
    }
    const subpaths: Subpath[] = [];
    const outline = (character: string, dx: number, dy: number) => {
      const steps = source.glyph(fontId, character);
      if (steps) {
        subpaths.push(
          ...subpathsOf(
            steps,
            multiply(base, [
              state.hScale * direction * size,
              0,
              0,
              direction * size,
              state.hScale * direction * dx,
              direction * dy,
            ]),
          ),
        );
      }
    };
    for (const glyph of glyphs) {
      if (typeof glyph === "number") {
        x -= (glyph * size) / 1000;
        continue;
      }
      if (visible && !font.missingFile && (glyph.isInFont ?? true)) {
        outline(glyph.fontChar, x, 0);
        if (glyph.accent) {
          outline(
            glyph.accent.fontChar,
            x + size * glyph.accent.offset.x,
            size * glyph.accent.offset.y,
          );
        }
      }
      x +=
        glyph.width * fontMatrix[0] * size +
        ((glyph.isSpace ? state.wordSpacing : 0) + state.charSpacing) *
          direction;
    }
    state.x += x * state.hScale * direction;
    // A line of text drawn as an outline is as thick as its own space makes it.
    paint(
      subpaths,
      mode === 0 || mode === 2,
      mode === 1 || mode === 2,
      false,
      text,
      scaleOf(base),
    );
  };

  const run = ({ fnArray, argsArray }: PdfOperators) => {
    for (let at = 0; at < fnArray.length; at += 1) {
      const args = (argsArray[at] ?? []) as unknown[];
      switch (fnArray[at]) {
        case PDF_OPS.save:
          save();
          break;
        case PDF_OPS.restore:
          restore();
          break;
        case PDF_OPS.transform:
          transform(args as unknown as Matrix);
          break;
        case PDF_OPS.setLineWidth:
          state.lineWidth = args[0] as number;
          break;
        case PDF_OPS.setDash:
          state.dashed = (args[0] as number[]).some((each) => each > 0);
          break;
        case PDF_OPS.setGState:
          for (const [key, value] of args[0] as [string, unknown][]) {
            if (key === "LW") {
              state.lineWidth = value as number;
            } else if (key === "CA") {
              state.strokeAlpha = value as number;
            } else if (key === "ca") {
              state.fillAlpha = value as number;
            } else if (key === "D") {
              state.dashed = (value as [number[]])[0].some((each) => each > 0);
            } else if (key === "SMask") {
              state.masked = value === true;
            } else if (key === "Font") {
              [state.font, state.fontSize] = value as [string, number];
            }
          }
          break;
        case PDF_OPS.setStrokeRGBColor:
          state.stroke = args[0] as string;
          state.strokePattern = false;
          break;
        case PDF_OPS.setFillRGBColor:
          state.fill = args[0] as string;
          state.fillPattern = false;
          break;
        case PDF_OPS.setStrokeTransparent:
          state.stroke = null;
          state.strokePattern = false;
          break;
        case PDF_OPS.setFillTransparent:
          state.fill = null;
          state.fillPattern = false;
          break;
        case PDF_OPS.setStrokeColorN:
          state.strokePattern = true;
          break;
        case PDF_OPS.setFillColorN:
          state.fillPattern = true;
          break;
        case PDF_OPS.clip:
          pendingClip = "nonzero";
          break;
        case PDF_OPS.eoClip:
          pendingClip = "evenodd";
          break;
        case PDF_OPS.constructPath: {
          const [op, [steps]] = args as [number, [ArrayLike<number> | null]];
          const subpaths = steps ? subpathsOf(steps, state.ctm) : [];
          if (shows()) {
            switch (op) {
              case PDF_OPS.stroke:
              case PDF_OPS.closeStroke:
                paint(subpaths, false, true, false);
                break;
              case PDF_OPS.fill:
              case PDF_OPS.rawFillPath:
                paint(subpaths, true, false, false);
                break;
              case PDF_OPS.eoFill:
                paint(subpaths, true, false, true);
                break;
              case PDF_OPS.fillStroke:
              case PDF_OPS.closeFillStroke:
                paint(subpaths, true, true, false);
                break;
              case PDF_OPS.eoFillStroke:
              case PDF_OPS.closeEOFillStroke:
                paint(subpaths, true, true, true);
                break;
            }
          }
          if (pendingClip !== null) {
            addClip(subpaths, pendingClip === "evenodd");
            pendingClip = null;
          }
          break;
        }
        case PDF_OPS.paintFormXObjectBegin:
          save();
          if (args[0]) {
            transform(args[0] as Matrix);
          }
          if (args[1]) {
            clipBox(args[1] as number[]);
          }
          break;
        case PDF_OPS.paintFormXObjectEnd:
          restore();
          break;
        case PDF_OPS.endGroup:
          groups.pop();
          restore();
          break;
        case PDF_OPS.beginGroup: {
          const group = args[0] as {
            matrix?: Matrix | null;
            bbox?: number[] | null;
            smask?: unknown;
          };
          save();
          groups.push(Boolean(group.smask));
          // Its box lies in the space of its matrix, which the form that it holds then
          // moves by itself: moved here too, what it draws would lie twice as far off,
          // mostly out of its own box, and be gone. Rounded as pdf.js rounds the matrix
          // of the form, so that an outline along the box keeps its sides.
          if (group.bbox) {
            clipBox(
              group.bbox,
              group.matrix
                ? multiply(
                    state.ctm,
                    group.matrix.map(Math.fround) as unknown as Matrix,
                  )
                : state.ctm,
            );
          }
          break;
        }
        case PDF_OPS.beginMarkedContent:
          marked.push(true);
          break;
        case PDF_OPS.beginMarkedContentProps:
          marked.push(args[0] !== "OC" || source.visible(args[1]));
          break;
        case PDF_OPS.endMarkedContent:
          marked.pop();
          break;
        case PDF_OPS.beginText:
          state.textMatrix = IDENTITY;
          state.x = state.lineX = 0;
          state.y = state.lineY = 0;
          break;
        case PDF_OPS.setCharSpacing:
          state.charSpacing = args[0] as number;
          break;
        case PDF_OPS.setWordSpacing:
          state.wordSpacing = args[0] as number;
          break;
        case PDF_OPS.setHScale:
          state.hScale = (args[0] as number) / 100;
          break;
        case PDF_OPS.setLeading:
          state.leading = -(args[0] as number);
          break;
        case PDF_OPS.setFont:
          [state.font, state.fontSize] = args as [string, number];
          break;
        case PDF_OPS.setTextRenderingMode:
          state.render = args[0] as number;
          break;
        case PDF_OPS.setTextRise:
          state.rise = args[0] as number;
          break;
        case PDF_OPS.setLeadingMoveText:
          state.leading = args[1] as number;
          state.x = state.lineX += args[0] as number;
          state.y = state.lineY += args[1] as number;
          break;
        case PDF_OPS.moveText:
          state.x = state.lineX += args[0] as number;
          state.y = state.lineY += args[1] as number;
          break;
        case PDF_OPS.setTextMatrix:
          state.textMatrix = Array.from(
            args[0] as ArrayLike<number>,
          ) as unknown as Matrix;
          state.x = state.lineX = 0;
          state.y = state.lineY = 0;
          break;
        case PDF_OPS.nextLine:
          state.x = state.lineX;
          state.y = state.lineY += state.leading;
          break;
        case PDF_OPS.showText:
          showText(args[0] as (PdfGlyph | number)[]);
          break;
        case PDF_OPS.shadingFill:
          if (shows()) {
            leftOut.add("gradient");
          }
          break;
        case PDF_OPS.paintImageXObject:
        case PDF_OPS.paintInlineImageXObject: {
          if (!shows()) {
            break;
          }
          const data =
            typeof args[0] === "string"
              ? source.image(args[0])
              : (args[0] as PdfImage);
          if (data) {
            image(data, state.ctm);
          } else {
            leftOut.add("unreadable-picture");
          }
          break;
        }
        case PDF_OPS.paintImageXObjectRepeat: {
          const [id, scaleX, scaleY, positions] = args as [
            string,
            number,
            number,
            number[],
          ];
          const data = source.image(id);
          if (!shows()) {
            break;
          }
          if (!data) {
            leftOut.add("unreadable-picture");
            break;
          }
          for (let p = 0; p + 1 < positions.length; p += 2) {
            image(
              data,
              multiply(state.ctm, [
                scaleX,
                0,
                0,
                scaleY,
                positions[p] as number,
                positions[p + 1] as number,
              ]),
            );
          }
          break;
        }
        case PDF_OPS.paintInlineImageXObjectGroup: {
          const [data, map] = args as [
            PdfImage,
            {
              transform: Matrix;
              x: number;
              y: number;
              w: number;
              h: number;
            }[],
          ];
          if (!shows()) {
            break;
          }
          const all = rgbaOf(data);
          for (const entry of map) {
            const part = () => {
              if (!all) {
                return null;
              }
              const cut = new Uint8Array(entry.w * entry.h * 4);
              for (let row = 0; row < entry.h; row += 1) {
                const from = ((entry.y + row) * data.width + entry.x) * 4;
                cut.set(
                  all.subarray(from, from + entry.w * 4),
                  row * entry.w * 4,
                );
              }
              return cut;
            };
            picture(
              part,
              entry.w,
              entry.h,
              multiply(state.ctm, entry.transform),
            );
          }
          break;
        }
        case PDF_OPS.paintImageMaskXObject:
          if (shows()) {
            mask(args[0] as PdfImage, state.ctm);
          }
          break;
        case PDF_OPS.paintImageMaskXObjectGroup:
          if (!shows()) {
            break;
          }
          for (const each of args[0] as (PdfImage & { transform: Matrix })[]) {
            mask(each, multiply(state.ctm, each.transform));
          }
          break;
        case PDF_OPS.paintImageMaskXObjectRepeat: {
          const [data, scaleX, skewX, skewY, scaleY, positions] = args as [
            PdfImage,
            number,
            number,
            number,
            number,
            number[],
          ];
          if (!shows()) {
            break;
          }
          for (let p = 0; p + 1 < positions.length; p += 2) {
            mask(
              data,
              multiply(state.ctm, [
                scaleX,
                skewX,
                skewY,
                scaleY,
                positions[p] as number,
                positions[p + 1] as number,
              ]),
            );
          }
          break;
        }
        case PDF_OPS.paintSolidColorImageMask:
          if (shows()) {
            paint(
              subpathsOf([0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 4], state.ctm),
              true,
              false,
              false,
            );
          }
          break;
      }
    }
  };
  run(operators);
  return {
    drawn,
    loose,
    leftOut: [...leftOut],
    hidden,
    partly,
  };
}
