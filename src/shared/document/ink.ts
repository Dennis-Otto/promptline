/**
 * What of a picture a drawing for the laser is made of, as ink from 0 to 255 for each
 * pixel: how dark it is, as of line art, or how much of the shape it holds, as of a sign
 * of wood on nothing or on plain paper, whose light wood is as much of it as its dark
 * edges. The ink of a shape comes from how clear a pixel is, or how far its colour lies
 * from that of the paper, so that neither a soft halo around it nor its grain is traced.
 * Plain functions on pixels in RGBA, for the window and the tests.
 */
import { hasClearBackground } from "../png.ts";
import { backgroundOf } from "./background.ts";
import { darkThreshold, greyAt } from "./trace.ts";

/** What of a picture is traced: what is dark, or the whole shape on its background; auto as the picture looks. */
export const TRACED_WHATS = ["auto", "dark", "shape"] as const;
export type TracedWhat = (typeof TRACED_WHATS)[number];

/** The ink of the pixels of a picture, the level above which one counts, and what it shows. */
export interface Ink {
  readonly ink: Uint8Array;
  readonly level: number;
  readonly what: Exclude<TracedWhat, "auto">;
  /** The grey under which a pixel counts as dark, where dark is what counts. */
  readonly threshold: number | null;
}

/** How far a colour may lie from the paper's and still be paper, of 255. */
const PAPER = 30;

/** The level of the ink of a shape: half of it. */
const HALF = 127;

/** The share of a shape that one tone covers at least for it to be a plain body, and how near a colour lies to it, of 255. */
const BODY_SHARE = 0.7;
const BODY_NEAR = 70;

/** The grey from which a body counts as paper itself, as of a sticker filled with white. */
const LIGHT_BODY = 235;

/**
 * How much of a shape may be dark within it, away from its edges, for its body to be
 * what counts: a face or letters drawn in a body are what the picture is about.
 */
const DRAWN_WITHIN = 0.02;

/** How far from its edge a pixel lies within a shape, as a share of the longer side of the picture. */
const WITHIN_SHARE = 0.012;

/** A picture in RGBA on nothing. */
interface Pixels {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** A picture laid on white, as paper. */
export function onWhite({ rgba }: Pixels): Uint8Array {
  const laid = new Uint8Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    const alpha = (rgba[at + 3] as number) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      laid[at + channel] = Math.round(
        255 + ((rgba[at + channel] as number) - 255) * alpha,
      );
    }
    laid[at + 3] = 255;
  }
  return laid;
}

/** The ink of what is dark, below a grey from 1 to 254, else that of darkThreshold. */
export function darkInk(
  paper: Uint8Array,
  width: number,
  height: number,
  below?: number | null,
): Ink {
  const threshold = below ?? darkThreshold(paper, width, height);
  const ink = new Uint8Array(width * height);
  for (let at = 0; at < ink.length; at += 1) {
    ink[at] = 255 - Math.round(greyAt(paper, at));
  }
  return { ink, level: 255 - threshold, what: "dark", threshold };
}

/** The most that a pixel's red, green and blue differ from a colour. */
const farFrom = (
  rgba: Uint8Array,
  at: number,
  colour: readonly [number, number, number],
) =>
  Math.max(
    Math.abs((rgba[at * 4] as number) - colour[0]),
    Math.abs((rgba[at * 4 + 1] as number) - colour[1]),
    Math.abs((rgba[at * 4 + 2] as number) - colour[2]),
  );

/** The value below which half of the counts lie, of counts of the values from 0 to 255. */
function middleOf(counts: Uint32Array): number {
  const half = counts.reduce((sum, count) => sum + count, 0) / 2;
  let sum = 0;
  return counts.findIndex((count) => {
    sum += count;
    return sum >= half;
  });
}

/**
 * The ink of the whole shape of a picture: its alpha where its background is clear, else
 * how far each colour lies from a plain paper's, half of how far the shape's does being
 * its edge. Null where the picture has neither a clear background nor a plain one, or
 * shows nothing.
 */
export function shapeInk(pixels: Pixels): Ink | null {
  const { rgba, width, height } = pixels;
  const ink = new Uint8Array(width * height);
  const made = (): Ink => ({
    ink,
    level: HALF,
    what: "shape",
    threshold: null,
  });
  if (hasClearBackground(pixels)) {
    for (let at = 0; at < ink.length; at += 1) {
      ink[at] = rgba[at * 4 + 3] as number;
    }
    return ink.some((each) => each > HALF) ? made() : null;
  }
  const paper = onWhite(pixels);
  const colour = backgroundOf(paper, width, height, PAPER / 255);
  if (!colour) {
    return null;
  }
  const counts = new Uint32Array(256);
  for (let at = 0; at < ink.length; at += 1) {
    const far = farFrom(paper, at, colour);
    ink[at] = far;
    if (far > PAPER) {
      counts[far] = (counts[far] as number) + 1;
    }
  }
  const typical = middleOf(counts);
  if (typical <= 0) {
    return null;
  }
  for (let at = 0; at < ink.length; at += 1) {
    ink[at] = Math.min(255, Math.round(((ink[at] as number) * 255) / typical));
  }
  return made();
}

/**
 * Whether the pixels of a mask lie farther from its edge than a number of pixels, by the
 * distance across, down and at a slant of a chamfer.
 */
function farWithin(
  inside: Uint8Array,
  width: number,
  height: number,
  far: number,
): Uint8Array {
  const away = new Float32Array(inside.length);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 0
      : (away[y * width + x] as number);
  const pass = (x: number, y: number, way: 1 | -1) => {
    const own = y * width + x;
    const reached = Math.min(
      at(x - way, y) + 1,
      at(x, y - way) + 1,
      at(x - way, y - way) + Math.SQRT2,
      at(x + way, y - way) + Math.SQRT2,
    );
    away[own] = inside[own]
      ? way === 1
        ? reached
        : Math.min(away[own] as number, reached)
      : 0;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      pass(x, y, 1);
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      pass(x, y, -1);
    }
  }
  return Uint8Array.from(away, (each) => (each > far ? 1 : 0));
}

/**
 * Whether a shape is a plain body, such as a sign of wood, a silhouette or a letter of
 * one colour: most of it has one tone, which is no white, and hardly anything dark is
 * drawn within it, away from its edges.
 */
function isPlainBody(shape: Ink, dark: Ink, paper: Uint8Array, width: number) {
  const { ink } = shape;
  const inside = Uint8Array.from(ink, (each) => (each > HALF ? 1 : 0));
  const [red, green, blue] = [0, 1, 2].map((channel) => {
    const counts = new Uint32Array(256);
    for (let at = 0; at < inside.length; at += 1) {
      if (inside[at]) {
        const value = paper[at * 4 + channel] as number;
        counts[value] = (counts[value] as number) + 1;
      }
    }
    return middleOf(counts);
  }) as [number, number, number];
  if (0.299 * red + 0.587 * green + 0.114 * blue >= LIGHT_BODY) {
    return false;
  }
  const height = inside.length / width;
  const deep = farWithin(
    inside,
    width,
    height,
    Math.max(2, WITHIN_SHARE * Math.max(width, height)),
  );
  let [all, near, drawn] = [0, 0, 0];
  for (let at = 0; at < inside.length; at += 1) {
    if (inside[at]) {
      const own = farFrom(paper, at, [red, green, blue]) <= BODY_NEAR;
      all += 1;
      near += own ? 1 : 0;
      drawn +=
        deep[at] && !own && (dark.ink[at] as number) > dark.level ? 1 : 0;
    }
  }
  return near >= BODY_SHARE * all && drawn <= DRAWN_WITHIN * all;
}

/**
 * The ink of a picture that a drawing is made of: what is dark, or the whole shape, as
 * asked, or as the picture looks; a threshold asks for what is dark. A shape asked for
 * where the background is neither clear nor plain is what is dark.
 */
export function inkOf(
  pixels: Pixels,
  what: TracedWhat = "auto",
  threshold: number | null = null,
): Ink {
  const { width, height } = pixels;
  const paper = onWhite(pixels);
  const dark = darkInk(paper, width, height, threshold);
  if (what === "dark" || (what === "auto" && threshold !== null)) {
    return dark;
  }
  const shape = shapeInk(pixels);
  return shape && (what === "shape" || isPlainBody(shape, dark, paper, width))
    ? shape
    : dark;
}
