/**
 * The sheets of the hinges and locks, of a living hinge for a bend, of stretching a path
 * and of scaling that keeps the slots, in one module that the page loads the first time
 * one of them opens (later.ts).
 */

export { livingHingeEdit } from "../shared/document/living-hinge.ts";
export { boxOfIds } from "../shared/document/measure.ts";
export {
  mechanismEdit,
  mechanismRebuild,
} from "../shared/document/mechanism.ts";
export {
  bringSlotsEdit,
  slotWidthOf,
} from "../shared/document/slots-to-board.ts";
export { stretchEdit } from "../shared/document/stretch.ts";
export { groupThickness } from "../shared/solid/assemble.ts";
export { materialThickness } from "../shared/solid/parts.ts";
export {
  freeKitAt,
  livingSheetHtml,
  mechanismSheetHtml,
  readLivingSheet,
  readMechanismSheet,
} from "./mechanism-sheet.ts";
export { readSlotsSheet, slotsSheetHtml } from "./slots-sheet.ts";
export { readStretchSheet, stretchSheetHtml } from "./stretch-sheet.ts";
