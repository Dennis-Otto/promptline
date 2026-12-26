/**
 * What a picture that goes all the way round a cup is asked for: which shape of picture
 * the model makes first, how much of the way round it takes, how wide the bridge is that
 * the model paints between its two ends, and the words for both, from the real way round
 * the cup and the height of the print. Plain functions, for the main process, the window
 * and the tests.
 */
import { PICTURE_SHAPES, type PictureShape } from "../document/clip.ts";
import type { Cup } from "../document/model.ts";

/**
 * Who joins the ends: here on the computer where that is good enough, else the picture
 * model, or always the one of them.
 */
export const WRAP_JOINS = ["auto", "here", "model"] as const;
export type WrapJoin = (typeof WRAP_JOINS)[number];

/** How the print ends at its top and its bottom: straight, or in a flowing outline on a clear ground. */
export const WRAP_EDGES = ["full", "flowing"] as const;
export type WrapEdge = (typeof WRAP_EDGES)[number];

/** What is being done for a picture round a cup, which the sheet of the window says. */
export const WRAP_STAGES = [
  "draw",
  "join",
  "bridge",
  "again",
  "finish",
] as const;
export type WrapStage = (typeof WRAP_STAGES)[number];

/** How the ends of a picture that was made to go round join, as the window, the chat and the agent tell it. */
export interface WrapReport {
  /** Whether somebody who looks for the join sees it. */
  readonly visible: boolean;
  /**
   * How far the join stands out against the rest of the picture, by its tone and by its
   * lines: as any other place of the picture at 1, and visible above 1.25 (seam.ts).
   */
  readonly tone: number;
  readonly line: number;
  /** Who joined the ends: nobody, as they ran on already, this computer, or the picture model. */
  readonly by: "own" | "here" | "model";
  /** The share of the picture's height that shows, 0 to 1: what a wide way round takes away at its top and its bottom. */
  readonly shown: number;
}

/** The way round a cup at its widest end, in mm, the handle's share of it included. */
export function wayRound(cup: Cup): number {
  return Math.PI * Math.max(cup.top, cup.bottom);
}

/** How many times wider than high a picture of the whole way round is. */
export function wrapRatio(cup: Cup, height: number): number {
  return wayRound(cup) / height;
}

/** How much of the bridge's picture lies on each side of it, so that the model sees what it joins, as a share of its width. */
export const BRIDGE_SIDE = 1 / 6;

/** The least width of a bridge, as a share of the width of the picture: less, and the scene has to change too fast. */
export const LEAST_BRIDGE = 1 / 4;

/**
 * The shape of picture to ask for first, by how many times wider than high the way round
 * is: the widest that the way round is at least as wide as, so that the bridge takes as
 * little as it can of what the model made.
 */
export function wrapShape(ratio: number): PictureShape {
  return ratio < 1 ? "portrait" : ratio < 1.5 ? "square" : "landscape";
}

/**
 * Whether the picture model can paint a bridge for a way round so many times the height
 * of the print: not round a pen, where the bridge with what lies beside it would be wider
 * than the whole way round.
 */
export function bridges(ratio: number): boolean {
  return ratio >= 0.45;
}

/** How a picture of a size becomes one round a cup by a bridge, in its own pixels. */
export interface BridgePlan {
  /** The shape of the picture that the model paints the bridge in. */
  readonly shape: PictureShape;
  /** How wide that picture is, as high as the picture itself. */
  readonly canvas: number;
  /** The columns of the picture that stay, from its middle. */
  readonly kept: number;
  /** The columns that the model paints between its ends. */
  readonly bridge: number;
  /** The columns of the picture beside the bridge that the model sees, left and right. */
  readonly side: number;
}

/** The most columns that the model paints in a picture so wide: BRIDGE_SIDE of it stays left and right. */
function widestBridge(canvas: number): number {
  return canvas - 2 * Math.round(canvas * BRIDGE_SIDE);
}

/**
 * The bridge between the ends of a picture: as wide as the way round needs beyond the
 * picture, never narrower than LEAST_BRIDGE, for which the picture gives up some of its
 * sides, and as wide at most as one more picture makes. It is painted in landscape,
 * which shows the model the most of both sides, or in portrait round a glass that is
 * higher than it is round, and for a high picture whose bridge fits there, as that comes
 * out sharper.
 */
export function bridgePlan(
  width: number,
  height: number,
  ratio: number,
): BridgePlan {
  const whole = Math.round(height * ratio);
  const upright = Math.round(height * PICTURE_SHAPES.portrait);
  const shape =
    ratio < 1 || (width < height && whole - width <= widestBridge(upright))
      ? "portrait"
      : "landscape";
  const canvas =
    shape === "portrait"
      ? upright
      : Math.round(height * PICTURE_SHAPES.landscape);
  const wanted = Math.min(
    widestBridge(canvas),
    Math.max(Math.round(canvas * LEAST_BRIDGE), whole - width),
  );
  const side = Math.floor((canvas - wanted) / 2);
  const bridge = canvas - 2 * side;
  // Never less than what lies beside the bridge.
  const kept = Math.min(width, Math.max(side, whole - bridge));
  return { shape, canvas, kept, bridge, side };
}

/** What the picture model is told of the first picture, after the user's wish. */
export function wrapWords(rows: number, edge: WrapEdge): string {
  const lost = Math.round((1 - rows) * 50);
  return [
    "This picture is printed all the way round a cup, so that its right edge meets its left edge: make it a stretch of one endless panorama, filled over its whole width, not a poster with a beginning and an end.",
    "The main motif lies in the middle half. Towards the left and the right edge the scene goes on with its quiet parts, such as sky, hills, leaves, water or texture, and no object is cut off there. Any horizon or ground line is level and lies at the same height at the left and the right edge, with the same light and the same colours at both.",
    edge === "flowing"
      ? "At the top and at the bottom the picture ends in a flowing, organic outline of its own shapes, never in a straight edge, on a plain pure white background above and below it."
      : "It fills the whole picture up to every edge.",
    ...(lost > 0
      ? [
          `The top ${lost} % and the bottom ${lost} % are cut away later: keep everything that matters out of them.`,
        ]
      : []),
    "No frame, no border, no vignette, no darker or lighter corners, no signature.",
  ].join(" ");
}

/** What the picture model is told of the bridge, after which the user's wish names the scene. */
export function bridgeWords(wish: string): string {
  return `The left and the right end of one picture that goes all the way round a cup meet in this region. Paint it so that the scene runs on without a break from the part left of the region into the part right of it, as if it had always been one wide picture: every line, horizon, wave, branch and cloud that reaches the region from the left or the right goes on in it, with the same light, colours, sharpness, brush work, grain and size of details as beside it. Only quiet parts of the same scene, no second main motif, nothing mirrored or repeated, and no line, band, blur, fog or edge that shows where the region begins or ends. The scene: ${wish}`;
}
