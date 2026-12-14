/**
 * The sheets of the hinges and locks, of a living hinge for a bend, of stretching a path
 * and of scaling that keeps the slots, and the assembly in 3D by the joints, in one
 * module that the page loads the first time one of them opens (later.ts).
 */

export { keepSlotsEdit } from "../shared/document/keep-slots.ts";
export { livingHingeEdit } from "../shared/document/living-hinge.ts";
export {
  mechanismEdit,
  mechanismRebuild,
} from "../shared/document/mechanism.ts";
export { stretchEdit } from "../shared/document/stretch.ts";
export {
  assembleParts,
  groupThickness,
  withAssembled,
} from "../shared/solid/assemble.ts";
export { materialThickness, solidParts } from "../shared/solid/parts.ts";
export {
  freeKitAt,
  livingSheetHtml,
  mechanismSheetHtml,
  readLivingSheet,
  readMechanismSheet,
} from "./mechanism-sheet.ts";
export { readSlotsSheet, slotsSheetHtml } from "./slots-sheet.ts";
export { readStretchSheet, stretchSheetHtml } from "./stretch-sheet.ts";
