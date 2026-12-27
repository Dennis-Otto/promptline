/**
 * What the sheet of a picture round a cup takes, in one module that the page loads the
 * first time it opens (later.ts): its form, the view of the cup, and the words on how
 * the ends join.
 */

export { joinText } from "../shared/wrap/look.ts";
export { cupLook, paintedCup } from "./cup-view.ts";
export {
  withCup,
  wrapFront,
  wrapHeard,
  wrapShape,
  wrapSheetAsk,
  wrapSheetHtml,
  wrapSheetStart,
  wrapSheetState,
  wrapTurned,
} from "./wrap-sheet.ts";
