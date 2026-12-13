/**
 * The pointers that Promptline draws itself rather than take those of the system: on
 * some systems the crosshair is white, and the white paper of a sketch or the light
 * canvas hides it. Each is a small SVG of dark lines with a white halo, which shows on
 * light and dark alike, with its hot spot in its middle and the pointer of the system
 * after it, which a page shows where it can't show the picture. The pad of a sketch
 * shows what its tool draws: the pen a dot of its colour and width, the eraser a ring
 * as large as what it takes away. Plain strings, so that the tests run them without a
 * page; style.css holds the crosshair and the I-beam as well, which a test keeps the same.
 */
import { ERASER_SCALE, type SketchTool } from "../shared/sketch.ts";

/** The dark of the lines: the black of the text of the system. */
const INK = "#1d1d1f";
/** The halo around them, which shows them on the dark. */
const HALO = "#ffffff";
/** The largest pointer in pixels that Chromium shows; a larger one it leaves out. */
const LARGEST = 127;
/** The smallest dot of the pen in pixels, so that a thin pen on a small pad still shows. */
const LEAST_DOT = 2;

/** A length of the SVG, to two places at most. */
const length = (value: number) => Math.round(value * 100) / 100;

/** An odd number of pixels at least as large as a length, so that a pixel lies in its middle. */
function oddAbove(value: number): number {
  const whole = Math.ceil(value);
  return whole % 2 === 1 ? whole : whole + 1;
}

/** An SVG as a URL of CSS, with the few characters escaped that a URL of data can't hold. */
function dataUrl(svg: string): string {
  return `url("data:image/svg+xml,${svg.replace(/[<>#%"]/g, (character) => encodeURIComponent(character))}")`;
}

/**
 * A value of the property cursor of CSS: an SVG of a size, whose hot spot lies in the
 * pixel of its middle, and the pointer of the system for where it can't show.
 */
function pointer(
  body: string,
  width: number,
  height: number,
  fallback: string,
): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${body}</svg>`;
  return `${dataUrl(svg)} ${Math.floor(width / 2)} ${Math.floor(height / 2)}, ${fallback}`;
}

/** Lines drawn twice: wide and white below, thin and dark above. */
function haloed(path: string): string {
  return (
    `<path d='${path}' fill='none' stroke='${HALO}' stroke-width='3' stroke-linecap='round'/>` +
    `<path d='${path}' fill='none' stroke='${INK}' stroke-width='1'/>`
  );
}

/** A ring about the middle of a square of a size, drawn twice as the lines are. */
function ring(middle: number, radius: number): string {
  const at = `cx='${length(middle)}' cy='${length(middle)}' r='${length(radius)}' fill='none'`;
  return (
    `<circle ${at} stroke='${HALO}' stroke-width='3'/>` +
    `<circle ${at} stroke='${INK}' stroke-width='1'/>`
  );
}

/**
 * The crosshair of the tools that draw a shape or a path, measure or frame: four short
 * lines with a small gap in the middle, where the hot spot lies.
 */
export function crosshairCursor(): string {
  return pointer(
    haloed("M12.5 2v7.5M12.5 15.5v7.5M2 12.5h7.5M15.5 12.5h7.5"),
    25,
    25,
    "crosshair",
  );
}

/** The I-beam of the text tool, which writes where it is clicked. */
export function textCursor(): string {
  return pointer(haloed("M4.5 3.5h6M4.5 21.5h6M7.5 3.5v18"), 15, 25, "text");
}

/**
 * The pointer of the pad of a sketch: for its tool, the colour and the width of its
 * pen in pixels of the picture, and how many pixels of the page a pixel of the picture
 * takes. The pen shows a dot of its colour and width in a white ring and a dark one,
 * which show it on any paper; the eraser a ring as large as what it takes away; the
 * text the I-beam of the canvas; a line, a rectangle, an ellipse and a dimension the
 * crosshair.
 */
export function sketchCursor(
  tool: SketchTool,
  color: string,
  width: number,
  scale: number,
): string {
  if (tool === "pen") {
    const radius = Math.min(
      (LARGEST - 6) / 2,
      Math.max(LEAST_DOT, width * scale) / 2,
    );
    const size = oddAbove(2 * radius + 6);
    const at = `cx='${length(size / 2)}' cy='${length(size / 2)}'`;
    return pointer(
      `<circle ${at} r='${length(radius + 2)}' fill='none' stroke='${INK}' stroke-width='1'/>` +
        `<circle ${at} r='${length(radius + 0.75)}' fill='none' stroke='${HALO}' stroke-width='1.5'/>` +
        `<circle ${at} r='${length(radius)}' fill='${color}'/>`,
      size,
      size,
      "crosshair",
    );
  }
  if (tool === "eraser") {
    const radius = Math.min(
      (LARGEST - 4) / 2,
      Math.max(LEAST_DOT, width * ERASER_SCALE * scale) / 2,
    );
    const size = oddAbove(2 * radius + 4);
    return pointer(ring(size / 2, radius), size, size, "crosshair");
  }
  return tool === "text" ? textCursor() : crosshairCursor();
}
