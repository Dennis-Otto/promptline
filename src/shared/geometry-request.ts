import type { SamPart } from "./crystal/segment.ts";
/**
 * Geometry that the chat asks for and that only the window can do, as CanvasKit runs
 * in its page: shapes combined, contours at a distance (around what a picture shows),
 * and a picture engraved in raster. The main process sends
 * the document with the request, and the page answers with the step to commit.
 */
import type { BackgroundMethod } from "./document/background.ts";
import type { CarriedDocument } from "./document/carried.ts";
import type { Raster } from "./document/dither.ts";
import type { ExactFound } from "./document/exact.ts";
import type { IconNode, IconPlace } from "./document/icons.ts";
import type { TracedWhat } from "./document/ink.ts";
import type { Inlay } from "./document/inlay.ts";
import type { LayeredMode } from "./document/layered.ts";
import type { Topper, TopperText } from "./document/letters.ts";
import type { Material } from "./document/materials.ts";
import type { DepthMethod } from "./document/model.ts";
import type { Operation } from "./document/operations.ts";
import type { Point } from "./document/path-data.ts";
import type { Stamp } from "./document/stamp.ts";
import type {
  Smoothness,
  VectorizeMode,
  VectorWork,
} from "./document/vectorize.ts";

export type GeometryRequest =
  | {
      /**
       * The pictures of a sticker printed and cut, their edge pixels carried outward
       * so that the print reaches beyond the cut (bleed.ts).
       */
      readonly kind: "bleed";
      readonly ids: readonly string[];
      /** How far beyond what each shows, in mm. */
      readonly reach: number;
    }
  | {
      readonly kind: "combine";
      readonly ids: readonly string[];
      readonly op: "union" | "subtract" | "intersect" | "exclude";
    }
  | {
      readonly kind: "contour";
      readonly ids: readonly string[];
      /** In mm: outside where positive, inside where negative. */
      readonly distance: number;
      /**
       * Whether the holes are cut too, such as the inside of an "a": true takes those
       * of a picture's outline too, false fills a shape's first; unless given, a
       * picture's contour goes around it alone and a shape's keeps its holes.
       */
      readonly holes?: boolean | undefined;
      /** The contours to cut stickers along: one round the shapes of each, as of a group. */
      readonly stickers?: true;
    }
  | {
      readonly kind: "engrave";
      /** The one picture. */
      readonly ids: readonly string[];
      /** How to engrave it; null puts it back as it came. */
      readonly raster: Raster | null;
    }
  | {
      /** The one picture, traced into a drawing of its dark shapes above it. */
      readonly kind: "trace";
      readonly ids: readonly string[];
      /** The grey from 0 to 255 under which a pixel is dark; null as the picture says itself. */
      readonly threshold: number | null;
      /** The area in mm² below which a shape or a hole is a speck and goes; 0 unless given. */
      readonly speck?: number;
      /** In place of the dark shapes: the picture in at most this many colours, each a drawing. */
      readonly colors?: number;
    }
  | {
      /** The one picture, made into a drawing for the laser on a layer that lasers it as it is. */
      readonly kind: "vectorize";
      readonly ids: readonly string[];
      readonly mode: VectorizeMode;
      /** What of the picture is traced, as it looks unless given, and what its outlines are for. */
      readonly what?: TracedWhat | undefined;
      readonly work?: VectorWork | undefined;
      /** Whether round and straight edges come out exact; those of a whole shape unless given. */
      readonly exact?: boolean | undefined;
      /** The grey from 0 to 255 under which a pixel is dark; null as the picture says itself. */
      readonly threshold: number | null;
      /** How smooth the curves are; a whole shape strongly and what is dark medium where null. */
      readonly smoothness: Smoothness | null;
      /** The area in mm² below which a shape or a hole is a speck and goes; 0 unless given. */
      readonly speck?: number;
      /** Whether the picture stays; else the drawing takes its place. */
      readonly keepPicture: boolean;
    }
  | {
      /** The one picture, made into sheets of plywood to cut and stack, side by side below it. */
      readonly kind: "layered";
      readonly ids: readonly string[];
      readonly count: number;
      readonly mode: LayeredMode;
      /** The width of the frame of each sheet, in mm. */
      readonly frame: number;
    }
  | {
      /** The one picture, cut to a part of it in its own mm. */
      readonly kind: "crop";
      readonly ids: readonly string[];
      readonly area: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
      };
    }
  | {
      /** The one picture with its plain background made clear, made larger first where asked. */
      readonly kind: "background";
      readonly ids: readonly string[];
      /** How far a colour may lie from that of the background, as a share of the whole range. */
      readonly tolerance: number;
      /** How many times larger the picture is made first, 1 to 4. */
      readonly upscale: number;
      /** The plain colour of its edge, the subject that ISNet cuts out, or the one that fits. */
      readonly method: BackgroundMethod;
      /** Whether the subject becomes one solid black silhouette on white, as for vectorize_picture. */
      readonly silhouette?: boolean;
    }
  | {
      /** The object at a point of the one picture cut out, here by SAM, the rest made clear. */
      readonly kind: "object";
      readonly ids: readonly string[];
      /** The point, as shares of the picture's width and height from its top left corner. */
      readonly point: readonly [number, number];
      readonly part: SamPart;
    }
  | {
      /** The one picture drawn again as clean lines, here by the model of line drawings. */
      readonly kind: "lines";
      readonly ids: readonly string[];
    }
  | {
      /**
       * The one picture cut to the closed outlines of a part or a shape, in mm on the
       * artboard, filled even-odd: clear outside them, engraved again where it was
       * engraved.
       */
      readonly kind: "clip";
      readonly ids: readonly string[];
      readonly loops: readonly (readonly Point[])[];
      /** The part or the shape, by its id, and its name, which the step names. */
      readonly part: string;
      readonly name: string;
    }
  | {
      /**
       * The depth map of the one picture, right above it, or in the place of the depth
       * map that `replace` names: estimated here on the computer, or made from the
       * picture that the picture model drew where `drawn` gives it.
       */
      readonly kind: "depth";
      readonly ids: readonly string[];
      readonly method: DepthMethod;
      /** Whether near is black and far white. */
      readonly invert: boolean;
      /** The depth map of the picture model, as a data URL, near white. */
      readonly drawn?: string;
      readonly replace?: string;
    }
  | {
      /**
       * The one picture made `factor` times larger and sharp, its size in mm as it is:
       * by the model of the worker, or by Lanczos where `method` is local.
       */
      readonly kind: "upscale";
      readonly ids: readonly string[];
      readonly factor: number;
      readonly method: "model" | "local";
    }
  | {
      /**
       * The one picture made again from the picture it came as, at these pixels, 500
       * per inch of its size: by the model of the worker and Lanczos, or by Lanczos
       * alone where `method` is local; engraved again where it is engraved.
       */
      readonly kind: "ppi";
      readonly ids: readonly string[];
      readonly width: number;
      readonly height: number;
      readonly method: "model" | "local";
    }
  | {
      /** The strokes of the shapes as the areas that they cover. */
      readonly kind: "stroke";
      readonly ids: readonly string[];
    }
  | {
      /** The cuts of the layers with a kerf, made up for in a copy for the export: those of the objects named, or all where none is. */
      readonly kind: "kerf";
      readonly ids: readonly string[];
    }
  | {
      /** The islands in the letters of texts and paths held by bridges of a width in mm, as a stencil. */
      readonly kind: "stencil";
      readonly ids: readonly string[];
      readonly width?: number | undefined;
    }
  | {
      /** The letters of the one text or path welded into one piece. */
      readonly kind: "weld";
      readonly ids: readonly string[];
      readonly bar?: boolean | undefined;
      readonly width?: number | undefined;
    }
  | {
      /** A cake topper of letters that the main process laid out: a new one where given, or that of a group anew. */
      readonly kind: "topper";
      readonly ids: readonly string[];
      readonly topper: Topper;
      readonly text: TopperText;
      readonly place:
        | { readonly x: number; readonly y: number; readonly layer: string }
        | { readonly group: string };
    }
  | {
      /** The shapes made into a rubber stamp, and the drawing into its rubber where given. */
      readonly kind: "stamp";
      readonly ids: readonly string[];
      readonly stamp: Stamp;
      readonly material: Material | null;
    }
  | {
      /** An icon of the library, put into the drawing as the area that its lines cover. */
      readonly kind: "icon";
      /** None: the icon is new. */
      readonly ids: readonly string[];
      readonly icon: {
        readonly name: string;
        readonly nodes: readonly IconNode[];
      };
      readonly place: IconPlace;
    }
  | {
      /** The shapes cut as the pockets of an inlay out of the base, and as the inserts that fill them. */
      readonly kind: "inlay";
      readonly ids: readonly string[];
      readonly inlay: Inlay;
    };

/**
 * A request on its way to the page, with the document, whole or as a patch on the last
 * one that the page got, and the number its answer comes back with.
 */
export type AskedGeometry = CarriedDocument & {
  readonly id: number;
  readonly request: GeometryRequest;
};

/** A picture of the artboard that the export asks for, at a density in dots per inch. */
export type AskedPicture = CarriedDocument & {
  readonly id: number;
  readonly dpi: number;
  /** Whether the picture shows the drawing as it looks made in its material. */
  readonly look?: boolean;
  /** What part of the artboard the picture shows, and how, beyond the drawing as it is. */
  readonly view?: PictureView;
};

/** A part of the artboard and how a picture shows it, for the agent to look closely. */
export interface PictureView {
  /** The part of the artboard in mm that the picture shows, in place of the whole. */
  readonly region?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /**
   * Whether each shape shows as the hairline of its outline in the colour of its
   * process, as the laser follows it, without fills: holes and white lines show.
   */
  readonly outline?: boolean;
  /** Whether the photo of the bed lies under the drawing, where the document has one. */
  readonly bed?: boolean;
  /**
   * Whether the pictures of the drawing may come at the size that the picture shows
   * them, as for a preview that the agent looks at, rather than whole, as an export
   * takes them.
   */
  readonly shrunk?: boolean;
}

/** The step that the page computed, or null where nothing would change. */
export type GeometryAnswer = {
  readonly label: string;
  readonly operations: readonly Operation[];
  /** Of a picture made into a drawing, what of it was traced. */
  readonly traced?: Traced;
} | null;

/** What was traced of a picture, and the round and straight edges that were made exact. */
export interface Traced {
  readonly what: TracedWhat;
  readonly exact?: ExactFound | undefined;
}
