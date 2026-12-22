/**
 * The files that the window takes where they are dropped onto it, or copied in a file
 * manager and pasted: a project opens in a tab, a drawing or a picture comes into the
 * document, and a model of 3D waits in the sheet that takes it apart.
 */
import { modelFormatOf } from "../shared/crystal/mesh.ts";

/** Those that open in a tab, as Open does. */
export const OPENED_FILE = /\.(promptline|xc?s)$/i;

/** Those that come into the document, as Import does. */
export const IMPORTED_FILE = /\.(svg|dxf|pdf|ai|png|jpe?g|webp)$/i;

/** Whether the window takes a file, by its name. */
export function takesDropped(file: string): boolean {
  return (
    OPENED_FILE.test(file) ||
    IMPORTED_FILE.test(file) ||
    modelFormatOf(file) !== null
  );
}
