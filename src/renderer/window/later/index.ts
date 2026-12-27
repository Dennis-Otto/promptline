/**
 * What the window loads only once it needs it: the sheets that the user opens rarely,
 * the generators, papercraft, the panel of the device tests, and the font reader.
 */

import { later } from "../../later.ts";

// What the page loads only once it needs it (later.ts): until then these names are
// empty. opentype.js, which reads fonts and is the largest of all, loads after the
// first drawing, as the page reads its own font.
export let opentype = {} as typeof import("opentype.js").default;

export const opentypeLoaded = later(
  () => import("opentype.js"),
  (module) => {
    opentype = module.default;
  },
);

// The sheets that the user opens rarely, which each wait for them as they open.
export let {
  codeParts,
  codePreviewSvg,
  codeRefusal,
  codeSheetHtml,
  codeValues,
  newCodeValues,
  readCodeSheet,
  switchedValues,
  textFieldOf,
  codeDrawing,
  codeEdit,
  boxSheetHtml,
  readBoxSheet,
  boxEdit,
  compareSheetHtml,
  compareStatus,
  panned,
  tilePlace,
  COMPARE_MODES,
  compareArea,
  compareBase,
  previewOf,
  shrunkTo,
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
  LIST_DELAY,
  namesButtonsHtml,
  namesPlanHtml,
  namesRunHtml,
  namesSheetHtml,
  nameTileHtml,
  readStampSheet,
  stampMaterial,
  stampRubber,
  stampSheetHtml,
  stampEdit,
  cornersText,
  fitText,
  inlayNamesOf,
  inlayRefusalText,
  inlaySheetHtml,
  inlaySummary,
  kerfField,
  readInlaySheet,
  inlayEdit,
  readTestGridSheet,
  testGridSheetHtml,
  testGridSummary,
  kerfTestSheetHtml,
  kerfTestSummary,
  readKerfTestSheet,
  kerfTestEdit,
  kerfEdit,
  foldingSheetHtml,
  readFoldingSheet,
  foldingWithTextEdit,
  readFoldingText,
  foldingTextNamesOf,
  heldWithin,
  readSplitSheet,
  seamMoved,
  seamPlace,
  splitNotes,
  splitPreviewSvg,
  splitSheetHtml,
  splitSummary,
  layeredSheetHtml,
  readLayeredSheet,
  LAYERED_DEFAULTS,
  layeredEdit,
  stackedPreviewSvg,
  readWeedingSheet,
  weedingSheetHtml,
  weedingEdit,
  readVinylSheet,
  vinylNamesOf,
  vinylSheetHtml,
  vinylEdit,
  ironTemplateEdit,
  ironTemplateNamesOf,
  ironTemplateSheetHtml,
  readIronTemplateSheet,
  readTopperSheet,
  topperSheetHtml,
  readStickerSheet,
  rememberedSheet,
  STICKER_SHEET_KEY,
  stickerSheetHint,
  stickerSheetHtml,
  stickerSheetShown,
  printed,
  stickerOf,
  stickerSheetEdit,
  PUZZLE_DEFAULTS,
  puzzleEdit,
} = {} as typeof import("../../rare-sheets.ts");

export const sheetsLoaded = later(
  () => import("../../rare-sheets.ts"),
  (sheets) => {
    ({
      codeParts,
      codePreviewSvg,
      codeRefusal,
      codeSheetHtml,
      codeValues,
      newCodeValues,
      readCodeSheet,
      switchedValues,
      textFieldOf,
      codeDrawing,
      codeEdit,
      boxSheetHtml,
      readBoxSheet,
      boxEdit,
      compareSheetHtml,
      compareStatus,
      panned,
      tilePlace,
      COMPARE_MODES,
      compareArea,
      compareBase,
      previewOf,
      shrunkTo,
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
      LIST_DELAY,
      namesButtonsHtml,
      namesPlanHtml,
      namesRunHtml,
      namesSheetHtml,
      nameTileHtml,
      readStampSheet,
      stampMaterial,
      stampRubber,
      stampSheetHtml,
      stampEdit,
      cornersText,
      fitText,
      inlayNamesOf,
      inlayRefusalText,
      inlaySheetHtml,
      inlaySummary,
      kerfField,
      readInlaySheet,
      inlayEdit,
      readTestGridSheet,
      testGridSheetHtml,
      testGridSummary,
      kerfTestSheetHtml,
      kerfTestSummary,
      readKerfTestSheet,
      kerfTestEdit,
      kerfEdit,
      foldingSheetHtml,
      readFoldingSheet,
      foldingWithTextEdit,
      readFoldingText,
      foldingTextNamesOf,
      heldWithin,
      readSplitSheet,
      seamMoved,
      seamPlace,
      splitNotes,
      splitPreviewSvg,
      splitSheetHtml,
      splitSummary,
      layeredSheetHtml,
      readLayeredSheet,
      LAYERED_DEFAULTS,
      layeredEdit,
      stackedPreviewSvg,
      readWeedingSheet,
      weedingSheetHtml,
      weedingEdit,
      readVinylSheet,
      vinylNamesOf,
      vinylSheetHtml,
      vinylEdit,
      ironTemplateEdit,
      ironTemplateNamesOf,
      ironTemplateSheetHtml,
      readIronTemplateSheet,
      readTopperSheet,
      topperSheetHtml,
      readStickerSheet,
      rememberedSheet,
      STICKER_SHEET_KEY,
      stickerSheetHint,
      stickerSheetHtml,
      stickerSheetShown,
      printed,
      stickerOf,
      stickerSheetEdit,
      PUZZLE_DEFAULTS,
      puzzleEdit,
    } = sheets);
  },
);

// The sheets of the hinges and locks, of stretching and of keeping slots, and the
// assembly in 3D, which wait for their module as they open.
export let generators = {} as typeof import("../../generator-sheets.ts");

export const generatorsLoaded = later(
  () => import("../../generator-sheets.ts"),
  (module) => {
    generators = module;
  },
);

// The sheet of papercraft, which waits for its module as it opens.
export let papercraft = {} as typeof import("../../papercraft-sheet.ts");

export const papercraftLoaded = later(
  () => import("../../papercraft-sheet.ts"),
  (module) => {
    papercraft = module;
  },
);

// The panel of the guided test of the devices with its tests, which waits for its module
// as it opens.
export let testPanel = {} as typeof import("../../device-test-panel.ts");

export const testPanelLoaded = later(
  () => import("../../device-test-panel.ts"),
  (module) => {
    testPanel = module;
  },
);

// The sheet of a model of 3D in flat parts, which waits for its module as it opens.
export let flat = {} as typeof import("../../flat-sheet.ts");

export const flatLoaded = later(
  () => import("../../flat-sheet.ts"),
  (module) => {
    flat = module;
  },
);

// The sheet of a picture round a cup, with the view of the cup, which waits for its
// module as it opens.
export let wrap = {} as typeof import("../../wrap-parts.ts");

export const wrapLoaded = later(
  () => import("../../wrap-parts.ts"),
  (module) => {
    wrap = module;
  },
);
