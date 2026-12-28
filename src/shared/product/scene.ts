/**
 * What stands before the camera of a product picture, as the window draws it: plates
 * that the laser cut, put together or one that stands or hangs; a mug, a tumbler, a
 * bottle or a glass with the design round it; a crystal; a canvas or a thin panel; or
 * an acrylic that glows in its base. Each with what is drawn on it, from the bottom up,
 * as the faces of the 3D view take it. Plain data, which goes to the page by IPC.
 */
import type { Id } from "../document/model.ts";
import type { FaceLayer, SolidModel } from "../solid/model.ts";
import type { ProductLook } from "../solid/product.ts";
import type { Vessel } from "./vessel.ts";

/** What is drawn on a face of so many mm, from the bottom up, and which of its pictures a laser burnt in. */
export interface DrawnFace {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly FaceLayer[];
  readonly burnt: readonly Id[];
}

/** The plates of a model, as render_3d has them, or one that stands upright or hangs. */
export interface PlatesScene {
  readonly kind: "plates";
  /** Whether it is one plate that stands or hangs, rather than plates put together. */
  readonly alone: boolean;
  readonly model: SolidModel;
  readonly look: ProductLook;
}

/** A vessel with the design round it. */
export interface VesselScene {
  readonly kind: "vessel";
  readonly vessel: Vessel;
  readonly face: DrawnFace;
  /** Its colour: of the glaze or of the coat; of bare metal, or of the glass, where `bare`. */
  readonly colour: string;
  readonly bare: boolean;
  /** Whether a laser engraved the design, which else is printed in its colours, and the colour that it leaves. */
  readonly engraved: boolean;
  readonly engrave: string;
  /**
   * How far a second one behind it is turned, in degrees, so that its handle shows
   * where the first hides its own; null for one alone.
   */
  readonly second: number | null;
}

/** The base that lights a crystal or an acrylic from below, in mm, and the colour of its light. */
export interface LightBase {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly light: string;
  /** Whether its light is on. */
  readonly lit: boolean;
  /** The colour and the grain of its wood; no grain where it is painted. */
  readonly wood: string;
  readonly grain: string | null;
}

/** A block of crystal with the points inside it, on a base that lights it or without. */
export interface CrystalScene {
  readonly kind: "crystal";
  readonly block: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
    readonly shape: "block" | "heart";
  };
  /** Three numbers a point, in mm from the top left corner of the front. */
  readonly points: Float32Array;
  readonly base: LightBase | null;
}

/** A canvas on its frame, or a thin panel that hangs off the wall. */
export interface PanelScene {
  readonly kind: "panel";
  readonly face: DrawnFace;
  readonly made: "canvas" | "panel";
  readonly depth: number;
  /** The colour of its face where nothing is printed, and of its sides. */
  readonly sheet: string;
  readonly side: string;
}

/** An acrylic in its base: the plate as the laser cut it, how deep it sits in the slot, and the base. */
export interface NightLightScene {
  readonly kind: "night-light";
  /** The plate alone, upright, its bottom on z = 0. */
  readonly model: SolidModel;
  readonly look: ProductLook;
  readonly sunk: number;
  readonly base: LightBase;
}

export type ProductScene =
  PlatesScene | VesselScene | CrystalScene | PanelScene | NightLightScene;
