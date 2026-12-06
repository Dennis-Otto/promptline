/**
 * What a nesting of an agent tries while it searches, which the window shows on the
 * canvas and in the chat until the step comes: the drawing as that try lays it.
 */
import type { Document } from "./document/model.ts";

export type NestLook =
  /** A size of the drawings of SVG files, and whether nesting fits them all at it. */
  | {
      readonly kind: "size";
      readonly document: Document;
      readonly size: number;
      readonly fits: boolean;
    }
  /** The size found, at which the drawings are nested once more, closer. */
  | {
      readonly kind: "placing";
      readonly document: Document;
      readonly size: number;
    }
  /** A way of nesting the parts, the how-manyth that it tries. */
  | {
      readonly kind: "nesting";
      readonly document: Document;
      readonly tries: number;
    }
  /** The copies of a part that fit onto the free material, as many as laid so far. */
  | {
      readonly kind: "fitting";
      readonly document: Document;
      readonly count: number;
    };
