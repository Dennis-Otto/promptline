/**
 * The sheets that the user opens rarely, and the tools that only they use, in one module
 * that the page loads the first time one of them opens (later.ts): the codes, the box,
 * the comparison of the looks of a picture, the series, the names of a list, the stamp, the inlay, the
 * material test and the kerf test, the folded boxes, the layered picture, the weeding,
 * the cake topper, the stickers, the puzzle and the split of a large part. One module, so that the page starts
 * with few files.
 */

export { boxEdit } from "../shared/document/box.ts";
export { codeDrawing, codeEdit } from "../shared/document/codes.ts";
export {
  COMPARE_MODES,
  compareArea,
  compareBase,
  previewOf,
  shrunkTo,
} from "../shared/document/compare.ts";
export { foldingEdit } from "../shared/document/folding.ts";
export { foldingWithTextEdit } from "../shared/document/folding-text.ts";
export { ironTemplateNamesOf } from "../shared/document/iron-guide.ts";
export { ironTemplateEdit } from "../shared/document/iron-template.ts";
export { kerfTestEdit } from "../shared/document/kerf-test.ts";
export {
  LAYERED_DEFAULTS,
  layeredEdit,
  stackedPreviewSvg,
} from "../shared/document/layered.ts";
export { PUZZLE_DEFAULTS, puzzleEdit } from "../shared/document/puzzle.ts";
export {
  printed,
  stickerOf,
  stickerSheetEdit,
} from "../shared/document/sticker-sheet.ts";
export { vinylEdit } from "../shared/document/vinyl.ts";
export { weedingEdit } from "../shared/document/weeding.ts";
export { boxSheetHtml, readBoxSheet } from "./box-sheet.ts";
export {
  codeParts,
  codePreviewSvg,
  codeRefusal,
  codeSheetHtml,
  codeValues,
  newCodeValues,
  readCodeSheet,
  switchedValues,
  textFieldOf,
} from "./code-sheet.ts";
export {
  compareSheetHtml,
  compareStatus,
  panned,
  tilePlace,
} from "./compare-sheet.ts";
export {
  foldingSheetHtml,
  foldingTextNamesOf,
  readFoldingSheet,
  readFoldingText,
} from "./folding-sheet.ts";
export {
  cornersText,
  fitText,
  inlayNamesOf,
  inlayRefusalText,
  inlaySheetHtml,
  inlaySummary,
  kerfField,
  readInlaySheet,
} from "./inlay-sheet.ts";
export {
  ironTemplateSheetHtml,
  readIronTemplateSheet,
} from "./iron-template-sheet.ts";
export {
  kerfTestSheetHtml,
  kerfTestSummary,
  readKerfTestSheet,
} from "./kerf-test-sheet.ts";
export { layeredSheetHtml, readLayeredSheet } from "./layered-sheet.ts";
export {
  LIST_DELAY,
  namesButtonsHtml,
  namesPlanHtml,
  namesRunHtml,
  namesSheetHtml,
  nameTileHtml,
} from "./names-sheet.ts";
export {
  chosenTexts,
  columnsHtml,
  columnTexts,
  fitHtml,
  PLAN_DELAY,
  planHtml,
  sheetAsk,
  sheetFit,
  sheetTable,
  widthHint,
} from "./series-sheet.ts";
export {
  heldWithin,
  readSplitSheet,
  seamMoved,
  seamPlace,
  splitNotes,
  splitPreviewSvg,
  splitSheetHtml,
  splitSummary,
} from "./split-sheet.ts";
export {
  readStampSheet,
  stampMaterial,
  stampRubber,
  stampSheetHtml,
} from "./stamp-sheet.ts";
export {
  readStickerSheet,
  rememberedSheet,
  STICKER_SHEET_KEY,
  stickerSheetHint,
  stickerSheetHtml,
  stickerSheetShown,
} from "./sticker-sheet.ts";
export {
  readTestGridSheet,
  testGridSheetHtml,
  testGridSummary,
} from "./test-grid-sheet.ts";
export { inlayEdit } from "./tools/inlay.ts";
export { kerfEdit } from "./tools/kerf.ts";
export { stampEdit } from "./tools/stamp.ts";
export { readTopperSheet, topperSheetHtml } from "./topper-sheet.ts";
export {
  readVinylSheet,
  vinylNamesOf,
  vinylSheetHtml,
} from "./vinyl-sheet.ts";
export { readWeedingSheet, weedingSheetHtml } from "./weeding-sheet.ts";
