/**
 * How a depth map comes along, which the main process tells the window as it goes and
 * the window shows above the canvas, as it shows a nesting: the download of the model
 * the first time, then the estimate or the picture model at work, then the map, or why
 * there is none.
 */
import type { DepthMethod } from "./document/model.ts";

/** Why no depth map came: no model to download, a model that isn't the one, no picture model, or nothing from the window. */
export type DepthFailure =
  | "offline"
  | "mismatch"
  | "picture-off"
  | "picture"
  | "gone"
  | "window";

export type DepthLook =
  /** The model downloads: how many bytes came of how many. */
  | {
      readonly kind: "download";
      readonly received: number;
      readonly total: number;
    }
  /** The model estimates the depth here on the computer. */
  | { readonly kind: "estimating" }
  /** The picture model draws the depth map, since when, in ms since 1970. */
  | { readonly kind: "drawing"; readonly started: number }
  /** The depth map is there, made one way, which the window offers to make the other way. */
  | {
      readonly kind: "done";
      readonly id: string;
      readonly method: DepthMethod;
    }
  /** The model that makes pictures sharp downloads: how many bytes came of how many. */
  | {
      readonly kind: "upscale-download";
      readonly received: number;
      readonly total: number;
    }
  /** A picture is made larger: how many of its tiles are done of how many. */
  | {
      readonly kind: "upscaling";
      readonly done: number;
      readonly total: number;
    }
  /** The picture is larger, by the model or by Lanczos without it. */
  | {
      readonly kind: "upscaled";
      readonly id: string;
      readonly factor: number;
      readonly method: "model" | "local";
    }
  /**
   * A picture is brought to 500 pixels per inch of its size: by its name, and how many
   * of the tiles of the model are done of how many, none where Lanczos alone makes it.
   */
  | {
      readonly kind: "ppi";
      readonly name: string;
      readonly done: number;
      readonly total: number;
    }
  /** The picture has 500 pixels per inch, by the model or by Lanczos alone. */
  | {
      readonly kind: "ppi-done";
      readonly name: string;
      readonly method: "model" | "local";
    }
  /** No depth map came, and why; `why` in the words of the picture model where it said. */
  | {
      readonly kind: "failed";
      readonly reason: DepthFailure;
      readonly why?: string;
    };
