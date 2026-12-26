/**
 * How a depth map comes along, which the main process tells the window as it goes and
 * the window shows above the canvas, as it shows a nesting: the download of the model
 * the first time, then the estimate or the picture model at work, then the map, or why
 * there is none.
 */
import type { DepthMethod } from "./document/model.ts";

/**
 * Why no depth map came: no model to download, a model that isn't the one, no picture
 * model, nothing from the window, or whatever else broke it off, such as a full disk.
 */
export type DepthFailure =
  | "offline"
  | "mismatch"
  | "picture-off"
  | "picture"
  | "gone"
  | "window"
  | "broke";

/**
 * Why nothing was written of what the user said: the system or the user keeps the
 * microphone from Promptline, there is none, another program holds it, or whatever else
 * broke it off, such as a model that didn't download.
 */
export type SpeechFailure = "denied" | "missing" | "busy" | "broke";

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
  /**
   * TripoSR, which makes models of 3D of pictures, or ISNet, which cuts the subject out
   * of a photo for it, downloads: how many bytes came of how many.
   */
  | {
      readonly kind: "model3d-download";
      readonly model: "triposr" | "isnet" | "lines" | "sam" | "text" | "speech";
      readonly received: number;
      readonly total: number;
    }
  /**
   * The window's worker makes a model of 3D of a picture: it starts, ISNet cuts its
   * subject out, TripoSR sees the picture, or the surface is sampled, a share of it
   * done; on the GPU or not.
   */
  | {
      readonly kind: "model3d";
      readonly stage: "starting" | "loading" | "cutting" | "seeing" | "shaping";
      readonly share: number;
      readonly gpu: boolean;
    }
  /** ISNet cuts the subject of a picture out, as remove_background asks; on the GPU or not. */
  | { readonly kind: "cutout"; readonly gpu: boolean }
  /** The subject is cut out, its background gone. */
  | { readonly kind: "cutout-done" }
  /** No subject was cut out, and why, in the words that the agent reads. */
  | { readonly kind: "cutout-failed"; readonly why: string }
  /** SAM cuts out the object at a point of a picture; on the GPU or not. */
  | { readonly kind: "segment"; readonly gpu: boolean }
  /** The object is cut out. */
  | { readonly kind: "segment-done" }
  /** No object was cut out, and why, in the words that the agent reads. */
  | { readonly kind: "segment-failed"; readonly why: string }
  /** Tesseract reads the text of a picture. */
  | { readonly kind: "text" }
  /** The text is read: how many lines of it. */
  | { readonly kind: "text-done"; readonly lines: number }
  /** No text was read, and why, in the words that the agent reads. */
  | { readonly kind: "text-failed"; readonly why: string }
  /** Whisper is there: the user can dictate. */
  | { readonly kind: "speech-ready" }
  /** Nobody spoke, as far as Whisper heard. */
  | { readonly kind: "speech-nothing" }
  /** Nothing was written of what the user said, and why, in the words of the system or of the model. */
  | {
      readonly kind: "speech-failed";
      readonly reason: SpeechFailure;
      readonly why: string;
    }
  /** The model of line drawings draws a picture as lines; on the GPU or not. */
  | { readonly kind: "lines"; readonly gpu: boolean }
  /** The picture is drawn as lines. */
  | { readonly kind: "lines-done" }
  /** No lines were drawn, and why, in the words that the agent reads. */
  | { readonly kind: "lines-failed"; readonly why: string }
  /** fal.ai makes the model of a picture, since when, in ms since 1970. */
  | { readonly kind: "model3d-online"; readonly started: number }
  /** The model of the picture is there, made here or online. */
  | { readonly kind: "model3d-done"; readonly method: "local" | "online" }
  /** No model of the picture came, and why, in the words that the agent reads. */
  | { readonly kind: "model3d-failed"; readonly why: string }
  /** The tab stays, as a device brings a photo or a scan for its project. */
  | { readonly kind: "tab-kept" }
  /** The window closes once a device has brought its head home. */
  | { readonly kind: "closing" }
  /** No depth map came, and why; `why` in the words of the picture model where it said. */
  | {
      readonly kind: "failed";
      readonly reason: DepthFailure;
      readonly why?: string;
    };
