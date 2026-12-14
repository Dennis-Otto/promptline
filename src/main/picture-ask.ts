/**
 * What generate_pictures asks the picture model, from what the agent gave and what
 * the user chose: the words of the prompt with those of the frame of a part, of the
 * style for the material and the module, and of the style reference of the project;
 * the shape of picture that fits the part or the place; and a clear background.
 */
import { type Framed, framePrompt } from "../shared/document/clip.ts";
import { isO1 } from "../shared/document/machines.ts";
import type { LaserModule } from "../shared/document/materials.ts";
import type { Document } from "../shared/document/model.ts";
import {
  type PictureShape,
  type PictureStyle,
  REFERENCE_WORDS,
  type StyleModule,
  shapeFor,
  styleMaterialOf,
  styleWords,
} from "../shared/picture-styles.ts";

/** What the user chose for new pictures, which the agent's call may change. */
export interface PictureDefaults {
  /** The style of the list, "" for none. */
  readonly style: PictureStyle | "";
  /** Whether the motif stands alone on a clear background. */
  readonly clear: boolean;
  /** The module of the X1 that engraves. */
  readonly module: LaserModule;
}

/** What new pictures take where the user chose nothing: no style, a background, and the CO2 laser. */
export const NO_PICTURE_DEFAULTS: PictureDefaults = {
  style: "",
  clear: false,
  module: "55@co2",
};

/** What the agent gave beside its prompt. */
export interface PictureAsked {
  readonly prompt: string;
  readonly format?: PictureShape | undefined;
  readonly transparent?: boolean | undefined;
  /** A style of the list, or none to leave the user's out. */
  readonly style?: PictureStyle | "none" | undefined;
  /** False to leave the style reference of the project out. */
  readonly styleReference?: boolean | undefined;
  /** Where the first picture goes, whose proportions it takes. */
  readonly place?:
    | { readonly width: number; readonly height?: number | undefined }
    | undefined;
  /** The frame over a part, where the request starts from a picture of a part. */
  readonly framed?: Framed | undefined;
  /** The size of the one picture of the drawing that the request starts from, whose proportions it keeps. */
  readonly source?:
    | { readonly width: number; readonly height: number }
    | undefined;
}

/** What the picture model is asked, and what of it the answer tells the agent. */
export interface PictureAsk {
  readonly prompt: string;
  readonly shape?: PictureShape;
  readonly clear: boolean;
  readonly style?: PictureStyle;
  /** The style reference of the project, as a data URL, where it goes with the request. */
  readonly reference?: string;
}

/** What makes a picture, for the words of its style: the ink of the O1, a diode laser or a CO2 laser. */
export function styleModuleOf(
  document: Document,
  module: LaserModule,
): StyleModule | null {
  if (isO1(document.artboard.machine)) {
    return "print";
  }
  return module === "55@co2" ? "co2" : module === "20@blue" ? "diode" : null;
}

/** What a request for pictures asks the picture model, by what the agent gave and the user chose. */
export function pictureAsk(
  document: Document,
  asked: PictureAsked,
  defaults: PictureDefaults,
): PictureAsk {
  const style =
    asked.style === "none" ? null : (asked.style ?? (defaults.style || null));
  // The frame of a part decides; then what the agent asked; then the place or the
  // picture that the request starts from, by its proportions.
  const shape =
    asked.framed?.shape ??
    asked.format ??
    (asked.place?.height
      ? shapeFor(asked.place.width, asked.place.height)
      : asked.source
        ? shapeFor(asked.source.width, asked.source.height)
        : undefined);
  const reference =
    asked.styleReference !== false &&
    document.styleReference &&
    !document.styleReference.off
      ? document.styleReference.src
      : null;
  const words = [
    asked.prompt,
    ...(asked.framed ? [framePrompt(asked.framed.shape)] : []),
    ...(style
      ? [
          styleWords(
            style,
            styleMaterialOf(document.material?.name),
            styleModuleOf(document, defaults.module),
          ),
        ]
      : []),
    ...(reference ? [REFERENCE_WORDS] : []),
  ];
  return {
    prompt: words.join("\n\n"),
    ...(shape ? { shape } : {}),
    clear: asked.transparent ?? defaults.clear,
    ...(style ? { style } : {}),
    ...(reference ? { reference } : {}),
  };
}
