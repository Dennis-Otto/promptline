/**
 * The tools that an agent changes a document with, as
 * docs/decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md decides:
 * each call is one step of the history, with the agent as its author, and every length
 * is in millimetres. server.ts serves them over MCP; here they are plain functions.
 */

import { z } from "zod";
import {
  changesText,
  chaptersOf,
  editedSteps,
  GUIDE_LIMITS,
  type GuidePart,
  type GuideRefusal,
  type GuideSource,
  type GuideStepEdit,
  type GuideStepSource,
  type GuideStepView,
  guideChanges,
  guideDesign,
  guideFileName,
  guideOverflow,
  guideParts,
  guidePictureNames,
  guidePlates,
  guideRefusals,
  heldSteps,
  holdNote,
  keptChapters,
  partLettersOf,
} from "../../shared/assembly-guide.ts";
import { blanksOnBed } from "../../shared/camera/blank-bed.ts";
import { boardColour, type O1Board } from "../../shared/camera/board.ts";
import { testCrossEdit } from "../../shared/camera/cross.ts";
import type { FoundPiece, OnBed } from "../../shared/camera/found.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import {
  CUT_MARGIN,
  MAX_CUT_MARGIN,
  PHOTO_CUT_NAMES,
  type PrintKinds,
  SCAN_CUT_NAMES,
  scanCutEdit,
} from "../../shared/camera/scan-cut.ts";
import { SAM_PARTS } from "../../shared/crystal/segment.ts";
import type { ScanDevice, ScanProgress } from "../../shared/device-scan.ts";
import {
  acknowledgeEdit,
  namesWhatIsThere,
  restoreEdit,
} from "../../shared/document/acknowledge.ts";
import {
  ALIGNMENTS,
  alignEdit,
  DISTRIBUTIONS,
} from "../../shared/document/align.ts";
import {
  type MarkGroup,
  markGroups,
  marksEdit,
  marksOn,
  removeMarksEdit,
} from "../../shared/document/align-marks.ts";
import {
  alongEdit,
  straightLayout,
  takenArc,
} from "../../shared/document/along.ts";
import {
  BACKGROUND_LIMITS,
  BACKGROUND_METHODS,
  BACKGROUND_TOLERANCE,
} from "../../shared/document/background.ts";
import {
  BED_CAMERAS,
  BED_SHOWN,
  type Bed,
  type BedCamera,
  type BedPhoto,
  type Point as BedPoint,
  type BedShape,
  type BedView,
  bedChange,
  bedFound,
  bedOnPlate,
  MAX_HEIGHTS,
  MEASURE_LABEL,
  meanHeight,
  movedLoops,
  PHOTO_MEASURE_LABEL,
  photographedBed,
  photoRemoval,
  SAME_BED_MM,
  unsurePieces,
  zoneArea,
} from "../../shared/document/bed.ts";
import {
  freeHolders,
  keepHoldersFreeEdit,
  pieceOutlinesEdit,
} from "../../shared/document/bed-shapes.ts";
import {
  handDrawnOnScan,
  handDrawnRefusal,
} from "../../shared/document/blank-trace.ts";
import {
  bleeds,
  DEFAULT_BLEED,
  MAX_BLEED,
  stickerGap,
} from "../../shared/document/bleed.ts";
import { boxEdit, boxRebuild } from "../../shared/document/box.ts";
import { breakApartEdit } from "../../shared/document/break.ts";
import {
  cutsVinyl,
  FOILS,
  IRON_ON_MATERIALS,
  PENS,
} from "../../shared/document/c1-tools.ts";
import {
  boxOf,
  checkReport,
  checkThickness,
  FINDINGS,
  leanDocument,
} from "../../shared/document/check.ts";
import {
  type ClipShape,
  type Framed,
  frameArea,
  objectsShape,
  PICTURE_SHAPES,
  partShape,
  placeOnPart,
  referenceFrame,
} from "../../shared/document/clip.ts";
import {
  CODE_TYPES,
  CONTACT_FIELDS,
  type Code,
  type CodeContent,
  type CodeType,
  codeProblem,
  DEFAULT_QUIET,
  DEFAULT_SIZE,
  MAX_CODE_TEXT,
  MAX_CONTACT_FIELD,
  MAX_QUIET,
  MAX_SSID,
  MAX_WIFI_PASSWORD,
  QR_LEVELS,
  SQUARE_CODES,
  WIFI_SECURITIES,
} from "../../shared/document/code-spec.ts";
import {
  codeDrawing,
  codeEdit,
  refusalText,
} from "../../shared/document/codes.ts";
import {
  COMPARE_MODES,
  COMPARE_VIEWS,
  PREVIEW_SIZE,
  PREVIEW_SIZES,
} from "../../shared/document/compare.ts";
import {
  CONSTRAINT_KINDS,
  constrainEdit,
  pairs,
  pathConstraints,
  pathFreedom,
  relates,
  unconstrainEdit,
} from "../../shared/document/constraints.ts";
import {
  type Arrangement,
  arrangeEdit,
  COPY_OFFSET,
  copiesEdit,
  copyOf,
  layerCopyEdit,
  type Sameness,
  selectAll,
  selectSame,
} from "../../shared/document/copies.ts";
import type { InkPrices } from "../../shared/document/device-cost.ts";
// A project made on several devices: its steps and the offset between them.
import {
  GROUPS,
  OFFSET_PAIRS,
  type OffsetPair,
  type Offsets,
  offsetFor,
  offsetReading,
  offsetsWith,
  pairName,
} from "../../shared/document/device-offset.ts";
import {
  DIMENSION_LAYERS,
  dimensionEdit,
} from "../../shared/document/dimension.ts";
import {
  engravingRaster,
  RASTER_MODES,
  type Raster,
  unadjusted,
} from "../../shared/document/dither.ts";
import { withoutPixels } from "../../shared/document/dxf.ts";
import { featureTree } from "../../shared/document/features.ts";
import {
  FIT_MARGIN,
  fitTextEdit,
  MAX_FIT_LINES,
} from "../../shared/document/fit-text.ts";
import { type Fits, fitsAt } from "../../shared/document/fits.ts";
import {
  CARD_FOLDS,
  FOLDING_DEFAULTS,
  FOLDING_KINDS,
  type Folding,
  foldingRebuild,
  keptFolding,
  MAX_FOLDING,
} from "../../shared/document/folding.ts";
import {
  FOLDING_TEXT_DEFAULTS,
  FOLDING_TEXT_TOOLS,
  foldingWithTextEdit,
} from "../../shared/document/folding-text.ts";
import { centrePoint, followPoint } from "../../shared/document/follow.ts";
import {
  areaGrid,
  type FreeGrid,
  placeArea,
  plateGrid,
} from "../../shared/document/free-place.ts";
import {
  type Generator,
  generatorPath,
  generatorProblem,
  MAX_CORNERS,
  PART_DEFAULTS,
  PART_TYPES,
} from "../../shared/document/generator.ts";
import type { Gradient } from "../../shared/document/gradient.ts";
import { groupOperations } from "../../shared/document/group.ts";
import type {
  Author,
  History,
  Transaction,
} from "../../shared/document/history.ts";
import {
  ICON_SIZE,
  type Icon,
  searchIcons,
} from "../../shared/document/icons.ts";
import {
  isWebp,
  type PictureSize,
  pictureMm,
  pictureSize,
  pointOnPicture,
  withinPicture,
} from "../../shared/document/image.ts";
import {
  INLAY_DEFAULTS,
  type Inlay,
  type InlayRefusal,
  inlayCorners,
  inlayRefusal,
  inlayShapes,
  inlaySide,
  MAX_FIT,
} from "../../shared/document/inlay.ts";
import {
  ironGuideHtml,
  ironGuideSteps,
  ironTemplateNamesOf,
} from "../../shared/document/iron-guide.ts";
import {
  DEFAULT_CLEARANCE,
  DEFAULT_IRON_TEMPLATE,
  defaultGarmentSize,
  garmentSizes,
  IRON_GARMENTS,
  IRON_PLACEMENTS,
  type IronTemplate,
  ironTemplateEdit,
  MAX_CLEARANCE,
  MIN_CLEARANCE,
  MIN_DISTANCE,
  TEMPLATE_MATERIALS,
  templateMachine,
} from "../../shared/document/iron-template.ts";
import { JIG_CLEARANCE, JIG_WEB } from "../../shared/document/jig.ts";
import { MAX_POCKETS } from "../../shared/document/jig-shape.ts";
import { cutOrderEdit } from "../../shared/document/job.ts";
import { joinEdit } from "../../shared/document/join.ts";
import {
  kerfOfMaterial,
  kerfPlan,
  kerfTestHint,
} from "../../shared/document/kerf-apply.ts";
import {
  kerfTestEdit,
  materialKerfTest,
} from "../../shared/document/kerf-test.ts";
import {
  agentLayers,
  deleteLayerEdit,
  emptiedLayers,
  mergeLayerEdit,
} from "../../shared/document/layer-removal.ts";
import {
  LAYERED_DEFAULTS,
  LAYERED_LIMITS,
  LAYERED_MODES,
} from "../../shared/document/layered.ts";
import {
  MAX_PIECES,
  MAX_TOPPER_TEXT,
  piecesOf,
  TOPPER_DEFAULTS,
  type Topper,
  type TopperText,
  topperProblem,
  topperText,
} from "../../shared/document/letters.ts";
import {
  BEND_LINES,
  livingHingeEdit,
} from "../../shared/document/living-hinge.ts";
import {
  allMachines,
  isLaserMachine,
  isO1,
  MACHINE_RANGES,
  MACHINES,
  MAX_OWN_MACHINES,
  type Machine,
  machineOf,
  newOwnMachine,
} from "../../shared/document/machines.ts";
import {
  builtIn,
  chosenMaterial,
  MATERIAL_PROCESSES,
  MAX_MATERIAL_NAME,
  MAX_MATERIAL_PRICE,
  MAX_PRESET_NAME,
  MAX_SHEET_SIDE,
  MAX_THICKNESS,
  type MaterialProcess,
  matchingPreset,
  materialLabel,
  materialPriceFrom,
  modulesEdit,
  ownPresetNamed,
  type ProcessPreset,
  presetEdit,
  presetNamed,
  presetsOf,
  renamedPreset,
  startOfMaterial,
  valuesOfProcess,
  withoutPreset,
  withoutSample,
  withPreset,
} from "../../shared/document/material-library.ts";
import {
  BEAMS,
  chooseMaterialEdit,
  DEFAULT_MODULES,
  LASER_MODULES,
  type Laser,
  MATERIALS,
  type Material,
  type MaterialPrice,
  MODULE_KINDS,
  MODULE_NAMES,
  materialKerf,
  materialOf,
  moduleOf,
  type ProcessModules,
  withMaterialKerf,
} from "../../shared/document/materials.ts";
import {
  boxOfIds,
  boxReport,
  LISTED_BOXES,
  measureReport,
} from "../../shared/document/measure.ts";
import {
  CLEARANCE,
  freeRadius,
  keptMechanism,
  MECHANISM_DEFAULTS,
  MECHANISM_KINDS,
  type Mechanism,
  mechanismDefaults,
  mechanismEdit,
  mechanismFits,
  mechanismRebuild,
  mechanismRefusal,
  minWeb,
} from "../../shared/document/mechanism.ts";
import {
  backAt,
  bedPlate,
  C1_MATS,
  CUT_MODES,
  canvasBed,
  DEFAULT_STYLE,
  DEPTH_METHODS,
  type Document,
  DocumentError,
  type DrawObject,
  type Generated,
  type Group,
  isReserved,
  type Layer,
  MAX_BLANK_MARGIN,
  MAX_CENTRE_DISTANCE,
  MAX_CHECK_MARKS,
  MAX_FOLLOW_OFFSET,
  MAX_GUIDES,
  MAX_KERF,
  MAX_PLATE_NAME,
  MAX_PLATES,
  newId,
  noSuchLayer,
  ownPlateMachine,
  type Path,
  type Picture,
  PLATE_MACHINES,
  type PlateBack,
  PROCESSES,
  type Process,
  plateArtboard,
  plateAt,
  plateLeft,
  plateNameOf,
  plateTop,
  SIDE_ALIGNS,
  SIDE_FLIPS,
  STEP_CUTTERS,
  type Style,
  type StyleReference,
  type Text as TextObject,
  topOpenLayer,
  withOnly,
  withoutHelpers,
} from "../../shared/document/model.ts";
import type { NestAsk, NestResult } from "../../shared/document/nest-job.ts";
import {
  apply,
  applyAll,
  type ObjectPatch,
  type Operation,
} from "../../shared/document/operations.ts";
import {
  FORMULA_KEYS,
  type FormulaKey,
  formulaEdit,
  parameterEdit,
  renameParameterEdit,
  valuesOf,
} from "../../shared/document/parametric.ts";
import { type Draft, parsePath } from "../../shared/document/path-data.ts";
import {
  notesOf,
  PDF_LEFT_OUT,
  pdfImportEdit,
} from "../../shared/document/pdf-import.ts";
import {
  DEFAULT_BORDER,
  DEFAULT_TAB,
  MAX_BORDER,
  PEEL_NAMES,
  PEELS,
  type PeelHelp,
  peelable,
  peelEdit,
  TAB_DEPTHS,
  TAB_WIDTHS,
} from "../../shared/document/peel.ts";
import {
  columnHints,
  NAME_COLUMN,
  nameTable,
  type PersonalFit,
  personalRequest,
  planProblems,
  SHRUNK,
  shapesAround,
} from "../../shared/document/personalize.ts";
import {
  materialDesign,
  onMaterialEdit,
  pieceOf,
  piecesSeriesEdit,
} from "../../shared/document/pieces.ts";
import { backEdit, oneSideEdit } from "../../shared/document/plate-sides.ts";
import {
  addPlateEdit,
  artboardOperations,
  looseParts,
  namePlateEdit,
  nestParts,
  type PlateSummary,
  plateDocument,
  plateMachineEdit,
  plateMiddle,
  plateObjects,
  plateOf,
  plateSummaries,
  platesOf,
  removePlateEdit,
  withWhatLiesOn,
} from "../../shared/document/plates.ts";
import { asItCame, keepAtPpiEdit } from "../../shared/document/ppi.ts";
import {
  DEFAULT_RATES,
  inkPrices,
  MAX_QUANTITY,
  type Rates,
} from "../../shared/document/price.ts";
import {
  DEFAULT_REGISTRATION,
  plateSheet,
  REGISTRATION_LAYERS,
  registrationEdit,
  stickerEdit,
} from "../../shared/document/print-cut.ts";
import {
  PUZZLE_DEFAULTS,
  PUZZLE_LIMITS,
  puzzleEdit,
} from "../../shared/document/puzzle.ts";
import {
  type GuideTime,
  MAX_ASSEMBLY_MINUTES,
  newestGuideTime,
  type Quote,
  type QuoteRates,
  type QuoteTotals,
  quoteOf,
} from "../../shared/document/quote.ts";
import {
  emptiedGroups,
  memberIds,
  membersOf,
  namedOf,
} from "../../shared/document/refs.ts";
import {
  type Bounds,
  boundsOf,
  leastBox,
  outlinesOf,
  outlinesOfData,
} from "../../shared/document/region.ts";
import { type Repeat, repeatEdit } from "../../shared/document/repeat.ts";
import { roundEdit } from "../../shared/document/round.ts";
import {
  ANCHORS,
  type Anchor,
  placeEdit,
  reshapeEdit,
  reshapeReport,
} from "../../shared/document/scale.ts";
import {
  filled,
  MAX_SERIES,
  placeholders,
  type SeriesRow,
  seriesEdit,
  seriesRows,
} from "../../shared/document/series.ts";
import {
  SHEET_MACHINES,
  sharedSheet,
  sheetMarksAfter,
} from "../../shared/document/shared-sheet.ts";
import { srcPixels } from "../../shared/document/sharpness.ts";
import {
  axisOf,
  backOf,
  blankOf,
  DEFAULT_BLANK_MARGIN,
  turnedFront,
} from "../../shared/document/sides.ts";
import {
  isSingleLine,
  paintFor,
  SINGLE_LINE_FAMILIES,
  SINGLE_LINE_STROKE,
  singleLineFont,
} from "../../shared/document/single-line.ts";
import { bringSlotsEdit } from "../../shared/document/slots-to-board.ts";
import { SMOOTH_LIMITS } from "../../shared/document/smooth-path.ts";
import { sharedSolver } from "../../shared/document/solver.ts";
import { MAX_ALONG, spreadEdit } from "../../shared/document/spread.ts";
import {
  DEFAULT_STAMP,
  MAX_STAMP_MARGIN,
  rubberIn,
  STAMP_RUBBER,
} from "../../shared/document/stamp.ts";
import {
  cutterEdit,
  type DeviceStep,
  deviceName,
  matEdit,
  nextStep,
  onSeveralDevices,
  projectSteps,
  stepStateEdit,
  stepTitle,
  waitingFor,
} from "../../shared/document/steps.ts";
import {
  DEFAULT_STICKER_SHEET,
  MAX_GAP,
  printed,
  SHEET_SIDES,
  SHEET_SIZES,
  STICKER_SHEET_NAMES,
  stickerOf,
  stickerSheetEdit,
} from "../../shared/document/sticker-sheet.ts";
import { stretchEdit } from "../../shared/document/stretch.ts";
import {
  fillHolesEdit,
  missedParts,
  partAreas,
  removeSubpathsEdit,
} from "../../shared/document/subpaths.ts";
import { documentSvg } from "../../shared/document/svg.ts";
import type { SvgFile } from "../../shared/document/svg-files.ts";
import { SVG_PART, svgReading } from "../../shared/document/svg-read.ts";
import { orderFileText } from "../../shared/document/table.ts";
import {
  insertTemplateEdit,
  MAX_TEMPLATE_NAME,
  type Template,
  templateFields,
  templateOf,
} from "../../shared/document/templates.ts";
import {
  MAX_TEST_SIDE,
  materialGrid,
  TEST_PROCESSES,
  type TestCell,
  testCellOf,
  testGridEdit,
} from "../../shared/document/test-grid.ts";
import {
  FONT_FAMILY,
  layoutOf,
  type OutlineFont,
  sizeForCaps,
  TEXT_ALIGNS,
  type TextLayout,
  textOutline,
} from "../../shared/document/text.ts";
import {
  canvasBoxOf,
  placedLine,
  type ReadText,
  SURE_ENOUGH,
  textOfLines,
} from "../../shared/document/text-read.ts";
import {
  MAX_SPECK,
  MIN_HOLE_AREA,
  simplified,
} from "../../shared/document/trace.ts";
import {
  MAX_TRACE_COLORS,
  MIN_TRACE_COLORS,
} from "../../shared/document/trace-colors.ts";
import { turnPicture, turnStepText } from "../../shared/document/turn-step.ts";
import { MOST_UPSCALE } from "../../shared/document/upscale.ts";
import {
  pickVariantEdit,
  putInVariantEdit,
  startVariantsEdit,
  VARIANTS,
  variantsOf,
} from "../../shared/document/variants.ts";
import {
  drawnSize,
  MANY_SHAPES,
  VECTORIZE_MODES,
} from "../../shared/document/vectorize.ts";
import {
  DEFAULT_VINYL,
  MAX_VINYL_MARGIN,
  VINYL_ALIGNS,
  VINYL_WEEDING,
  type Vinyl,
  vinylEdit,
} from "../../shared/document/vinyl.ts";
import {
  DEFAULT_WEEDING,
  MAX_WEEDING_MARGIN,
  WEEDING_LINES,
  weedingEdit,
} from "../../shared/document/weeding.ts";
import { whyNothing } from "../../shared/document/why-nothing.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import { XTOOL_PROJECT } from "../../shared/document/xcs-import.ts";
import { xsImportEdit } from "../../shared/document/xs-import.ts";
import { VIEWS } from "../../shared/flat/boards.ts";
import { KIT_NAMES, kitObjects } from "../../shared/flat/edit.ts";
import { KIT_WAYS, UPS } from "../../shared/flat/kit.ts";
import { noteText } from "../../shared/flat/notes.ts";
import {
  drawnView,
  type GuideUpdate,
  guideOrder,
  keptView,
  partsNow,
  stepNow,
  type ToldStep,
  updateLeaves,
  viewAgain,
} from "../../shared/guide-update.ts";
import { type Locale, textOf } from "../../shared/i18n.ts";
import {
  MAX_PROGRESS_ITEM,
  MAX_PROGRESS_ITEMS,
  type Progress,
} from "../../shared/limit-stop.ts";
import type { LiveState, LiveStatus } from "../../shared/live.ts";
import { mosaicLook, type NestLook } from "../../shared/nest-look.ts";
import {
  MAX_FACES,
  MAX_SIZE,
  MIN_FACES,
  MIN_SIZE,
} from "../../shared/papercraft/model.ts";
import {
  FOLD_LINES,
  PAPER_MACHINES,
  PAPER_SHEETS,
  PRINTS,
} from "../../shared/papercraft/paper.ts";
import {
  MAX_DETAIL,
  MAX_RINGS,
  MAX_SHAPE,
  MAX_SIDES,
  SHAPE_KINDS,
} from "../../shared/papercraft/shapes.ts";
import { canvasPictureKey } from "../../shared/phone.ts";
import { estimateOf } from "../../shared/picture-models.ts";
import { PICTURE_STYLES, shapeFor } from "../../shared/picture-styles.ts";
import { decodePng } from "../../shared/png.ts";
import {
  needText,
  quoteDate,
  quoteFileName,
  quotePage,
} from "../../shared/quote-page.ts";
import { boxRegion, regionBox, regionOf } from "../../shared/region-edit.ts";
import {
  DEFAULT_SETTINGS,
  GRID_CHOICES,
  MAX_BED_CELL,
} from "../../shared/settings.ts";
import { traceLook } from "../../shared/trace-look.ts";
import {
  type NoView,
  type WindowAsk,
  type WindowView,
  ZOOMS,
} from "../../shared/window-view.ts";
import { type DepthHost, makeDepthMap } from "../depth-maps.ts";
import type { OffsetPart } from "../device-steps.ts";
import {
  FLAT_LIMITS,
  type FlatAsk,
  type FlatSource,
  makeFlat,
} from "../flat.ts";
import {
  guidePage,
  guidePictureName,
  type KeptGuide,
  type ReadGuide,
} from "../guide-pdf.ts";
import type { Image3dMethod } from "../image3d.ts";
import {
  ISNET_MEGABYTES,
  LINES_MEGABYTES,
  SAM_MEGABYTES,
  TEXT_MEGABYTES,
} from "../image3d-model.ts";
import { inlayShown } from "../inlay.ts";
import {
  fillShown,
  inProcessThread,
  Nesting,
  nestShown,
  personalShown,
} from "../nesting.ts";
import { makePaper, type PaperSource } from "../papercraft.ts";
import { besideFile, type PaperParts } from "../papercraft-ipc.ts";
import { isPdf, MAX_PDF_PAGES, noPdf, PDF_FILE, readPdf } from "../pdf-read.ts";
import { personalFonts, planOf } from "../personalize.ts";
import {
  NO_PICTURE_DEFAULTS,
  type PictureDefaults,
  pictureAsk,
} from "../picture-ask.ts";
import type { JobRun, Made, PictureJobs } from "../picture-jobs.ts";
import { PPI_EXPORT_WAIT, type PpiKeeper } from "../picture-ppi.ts";
import type { PictureOptions } from "../pictures.ts";
import type { PictureDecoder } from "../print-passes.ts";
import { REGION_PROBLEMS } from "../region-job.ts";
import { freeZoneOf, loopsOf } from "../scan-work.ts";
import { styleReferenceOf, styleReferenceState } from "../style-reference.ts";
import type { TemplateLibrary } from "../templates.ts";
import { type UpscaleHost, upscalePicture } from "../upscale-pictures.ts";
import { inlineWork, type Work } from "../work/jobs.ts";
import { stillAsked, stillAsRead, whyEnded } from "./asked.ts";
import { atommTools } from "./atomm-tools.ts";
import { c1Input, c1LayerPatch, IRON_ON_NOTE, ironOnNote } from "./c1-input.ts";
import { CRYSTAL_TOOLS } from "./crystal-tools.ts";
import {
  DEVICE_TEST_TOOLS,
  type DeviceTestReader,
} from "./device-test-tools.ts";
import { HISTORY_TOOLS } from "./history-tools.ts";
import { PASS_TOOLS, refusedWhite } from "./pass-tools.ts";
import {
  ANSWER_CHARS,
  DETAIL_PAGE,
  LISTED_IDS,
  LISTED_SELECTED,
  LONGEST_DATA,
  listedIds,
  MAX_PAGE,
  objectBox,
  PAGE,
  picturePpi,
  readChanges,
  readDocument,
  SUMMARY_OBJECTS,
  selectedObjects,
  versionOf,
} from "./reading.ts";
import {
  KEPT_ITEMS,
  MAX_ANSWERS,
  MAX_CALLS,
  MAX_RESULT,
  REFUSED,
  REFUSED_WITH,
  recording,
  runTools,
} from "./run-tools.ts";
import { SOLID_WORDS, solidInput } from "./solid-input.ts";
import { WEB_TOOLS, type WebHost } from "./web-tools.ts";

/** The layout of a text, which add_text and update_object take. */
const textLayout = {
  letterSpacing: z
    .number()
    .optional()
    .describe("The space added between the letters of a text, in mm"),
  lineHeight: z
    .number()
    .positive()
    .optional()
    .describe(
      "The distance of the lines as a share of the size, 1.2 unless given",
    ),
  align: z
    .enum(TEXT_ALIGNS)
    .optional()
    .describe("Which side the lines of a text line up on"),
  arc: z
    .number()
    .optional()
    .describe(
      "The radius in mm of a circle that the text runs along, its middle at the top; below 0 along the bottom; 0 for a straight text",
    ),
};

import {
  type Area,
  type MosaicPlan,
  mosaicArea,
} from "../../shared/camera/mosaic.ts";
import type { MaterialGuess } from "../../shared/camera/recognise.ts";
import { MAX_VIEW_TITLE } from "../../shared/chat-log.ts";
import {
  type BackSide,
  FACINGS,
  FLIPS,
  frameOf,
  gluedRoot,
  JOINT_KINDS,
  type Joint,
  MAX_ASSEMBLY_PARTS,
  MAX_ASSEMBLY_THICKNESS,
  MAX_JOINT_NAME,
  MAX_JOINTS,
  MAX_LEFT_REASON,
  MIN_TILT_AXIS,
  type Placement,
  thickOf,
  tiltedPoint,
  unitAxis,
  worldBox,
  worldPoint,
} from "../../shared/document/assembly.ts";
import {
  bedAway,
  CUP_ENDS,
  CUP_GRIPS,
  cupArtboard,
  cupProblem,
  movedCup,
  narrower,
  ROTARIES,
  ROTARY,
  X1_ROTARY,
} from "../../shared/document/cup.ts";
import type { GeometryRequest } from "../../shared/geometry-request.ts";
import { groupThickness, withAssembled } from "../../shared/solid/assemble.ts";
import { buildParts, type ChosenPart } from "../../shared/solid/build.ts";
import {
  type BuildProblem,
  culprits,
  fitProblems,
  hiddenByAgent,
  problemText,
  unplacedParts,
} from "../../shared/solid/check.ts";
import { contactOf } from "../../shared/solid/contact.ts";
import {
  markProblems,
  markProblemText,
} from "../../shared/solid/mark-check.ts";
import {
  modelReport,
  SHOWN_THICKNESS,
  type SolidModel,
  solidModel,
} from "../../shared/solid/model.ts";
import { moveProblems } from "../../shared/solid/moves.ts";
import {
  guideLettering,
  LEAST_MARGIN,
  LETTER_FONT,
  LETTER_LAYER,
  LETTER_SIZE,
  type LetterMismatch,
  type LetterPlace,
} from "../../shared/solid/part-letters.ts";
import {
  materialThickness,
  type SolidPart,
  solidParts,
} from "../../shared/solid/parts.ts";
import {
  formatKind,
  MAX_FRAMES as MAX_PRODUCT_FRAMES,
  MAX_SECONDS as MAX_PRODUCT_SECONDS,
  MIN_FRAMES as MIN_PRODUCT_FRAMES,
  MIN_PRODUCT_PIXELS,
  MIN_SECONDS as MIN_PRODUCT_SECONDS,
  MOST_PIXELS,
  PRODUCT_BACKGROUNDS,
  PRODUCT_FORMATS,
  PRODUCT_MOTIONS,
  PRODUCT_SHAPES,
  productAsk,
  productDocument,
  productFileName,
  productLook,
  productPlan,
  productSize,
  SHOWN_PIXELS,
  TURN_FRAMES,
  TURN_SECONDS,
  VIDEO_FPS,
} from "../../shared/solid/product.ts";
import {
  ownThicknesses,
  plateSheets,
  type SheetAsked,
} from "../../shared/solid/sheets.ts";
import {
  newParts,
  orderGaps,
  type StepView,
  stepLetters,
  unheldParts,
} from "../../shared/solid/step-checks.ts";
import {
  type StillPlan,
  stillOrder,
  stillPlan,
} from "../../shared/solid/stills.ts";
import { takeOver } from "../../shared/solid/take-over.ts";
import {
  LOOKS,
  type Look,
  MAX_SECONDS,
  MIN_SECONDS,
  MOVE_SECONDS,
  ORBIT_SECONDS,
  type Pose,
  STEP_SECONDS,
} from "../../shared/solid/views.ts";
import {
  alignToMarks,
  cutterOf,
  type MarksAligned,
} from "../align-to-marks.ts";
import type { AtommHost } from "../atomm-project.ts";
import { type BlankSearcher, traceBlanks } from "../blank-trace.ts";
import type { MatScan } from "../c1/cutter.ts";
import { AGENT_PIXELS } from "../chat-pictures.ts";
import { keptFont, mainFont, parsedOnce } from "../font.ts";
import type { AskCompare, AskGeometry, AskPicture } from "../geometry.ts";
import type { MaterialStore } from "../material-store.ts";
import { boardCutEdit, boardScanOperations } from "../o1/ipc.ts";
import { type BlankLook, type BoardScan, blanksHere } from "../o1/printer.ts";
import {
  fillJig,
  makeJig,
  placeOnBlanks,
  printOntoCutParts,
  type SeriesDeps,
} from "../o1/series.ts";
import { LATE } from "../page.ts";
import { isX1Photo } from "../photo-cut.ts";
import type { AskProduct } from "../product.ts";
import type { MarksPlacedNote } from "../project.ts";
import type { ReadBack } from "../solidcraft/back.ts";
import {
  type BuildResult,
  buildSummary,
  buildThickness,
  type JointAt,
  type SolidcraftWork,
  type ViewAsk,
  viewPoses,
} from "../solidcraft/build.ts";
import type { CapturedView } from "../solidcraft/views.ts";
import type { AskStills } from "../stills.ts";
import { DEFAULT_THICKNESS } from "../x1/ipc.ts";
import type {
  Alignment,
  Capture,
  HeadMove,
  LaserStatus,
  MarkShots,
  MeasuredCapture,
  MosaicResult,
} from "../x1/laser.ts";
import type { LiveRequest } from "../x1/live-ipc.ts";
import {
  jobKey,
  notBusy,
  solidcraftJob,
  waitForSolidcraft,
} from "./solid-jobs.ts";

/** The solver of constraints, loaded once at the first constraint that the chat sets. */
const solverOf = sharedSolver;

/** The document that the tools work on, and who calls them. */

export interface Workspace {
  readonly history: History;
  /** Aborted once whoever asked for the call is gone, as after Stop (asked.ts). */
  readonly signal?: AbortSignal | undefined;
  /** The drawing that the history held as the call began, the only one that it changes (asked.ts). */
  readonly drawing?: object | undefined;
  /**
   * While run_tools runs: the layers of the agent that its calls left empty, which go
   * only at its end, as a later call of it may still put objects on them.
   */
  readonly emptied?: Set<string> | undefined;
  /**
   * Saves objects as an SVG file where the user chooses, as the menu File exports the
   * selection; whether it was saved. Without it, the client saves no file.
   */
  readonly saveSvg?:
    | ((ids?: readonly string[]) => Promise<boolean>)
    | undefined;
  /**
   * Opens a plate of the drawing, counted from 0, in xTool Studio, as the menu File
   * does, or those objects of it alone: the tab of xTool Studio that shows it, and the
   * tab of the state before where this state went into a new tab; null where nothing
   * opened. Without it, the client opens nothing.
   */
  readonly openInXtool?:
    | ((
        plate: number,
        ids?: readonly string[],
        print?: number,
      ) => Promise<{
        readonly tab: string;
        readonly earlier?: string;
        readonly tabs?: readonly string[];
        /** The alignment marks that a plate of the O1 got for the X1 or the C1, else why not. */
        readonly marks?: MarksPlacedNote;
      } | null>)
    | undefined;
  /**
   * Reads the pixels of a picture by its data URL, for the masks of the print passes of
   * the O1: a JPEG too, by Electron's codec, in the app; a PNG alone without it.
   */
  readonly decodePicture?: PictureDecoder | undefined;
  /**
   * The plate, counted from 0, that the window shows, which a new photo of the bed lies
   * under. Without it, the first.
   */
  readonly shownPlate?: (() => number) | undefined;
  /**
   * Shows a plate, counted from 0, as the user's click on it does: the window glides
   * to it and marks it, and so does the phone. Without it, the client shows none.
   */
  readonly showPlate?: ((at: number) => void) | undefined;
  /**
   * The view of the window, which does what a click of the user would of what the
   * agent asks, such as a selection, a zoom or the grid, and answers how the view
   * stands then, or why it can't. Without it, the client sees no window.
   */
  readonly view?:
    | ((ask: WindowAsk) => Promise<WindowView | NoView>)
    | undefined;
  /**
   * Saves the project as the menu File does, in its file, or in one that the user
   * chooses in the dialog where it has none or `as` asks for a new one: whether it
   * saved, and its file then. Without it, the client saves no project.
   */
  readonly saveProject?:
    | ((as: boolean) => Promise<{ saved: boolean; file: string | null }>)
    | undefined;
  /**
   * Keeps the user's own machines in the settings, as the inspector of the artboard
   * does, and gives them as they are then. Without it, the client keeps none.
   */
  readonly keepMachines?:
    | ((machines: readonly Machine[]) => readonly Machine[])
    | undefined;
  /**
   * Saves a file for xTool Studio for each plate, in a folder that the user chooses;
   * how many, or null where the user cancelled. Without it, the client saves none.
   */
  readonly saveXtool?: (() => Promise<number | null>) | undefined;
  /**
   * Makes the page of an assembly guide into a PDF, which the chat offers to download
   * under its name, and keeps what it is made of beside it, where `kept` gives that;
   * its file. Without it, the client makes none.
   */
  readonly offerGuide?:
    | ((html: string, name: string, kept?: KeptGuide) => Promise<string>)
    | undefined;
  /**
   * The guides of the chat that keep what they are made of, the oldest first, and one
   * of them read by its file; null where it is gone. Without it, no guide is edited.
   */
  readonly guides?:
    | {
        list(): readonly {
          readonly file: string;
          readonly name: string;
        }[];
        read(file: string): ReadGuide | null;
      }
    | undefined;
  /**
   * Keeps a file that the agent exported, which the chat offers to download under its
   * name; its file. Without it, the client offers none.
   */
  readonly offerFile?:
    | ((bytes: Uint8Array, name: string) => Promise<string>)
    | undefined;
  /**
   * Puts the 3D model in the chat to turn, with what it shows: an entry whose button
   * opens Promptline's own 3D view, in the window and on the phone. Without it, the
   * client shows none.
   */
  readonly offerModel?: ((title: string) => void) | undefined;
  /**
   * Opens the window's view of the crystal in 3D from a view, which follows every
   * change. Without it, the client shows none.
   */
  readonly showCrystal?: ((view: string) => void) | undefined;
  /**
   * Puts where the user's task stands into the chat, which keeps it for the agent that
   * goes on after a limit of the plan. Without it, the client keeps none.
   */
  readonly noteProgress?: ((progress: Progress) => void) | undefined;
  /** The rates of the settings that a price is reckoned by; the defaults without it. */
  readonly rates?: (() => Rates) | undefined;
  /**
   * The figures of the business that a quote reckons with, as the settings keep them,
   * and the prices of the inks of the O1; none given and those of xTool Studio without it.
   */
  readonly quoteRates?: (() => QuoteRates & InkPrices) | undefined;
  /**
   * Prints the page of a quote as a PDF, which the chat offers to download under its
   * name; its file. Without it, the client makes none.
   */
  readonly offerQuote?:
    | ((html: string, name: string) => Promise<string>)
    | undefined;
  /**
   * SolidCraft, which builds the design in 3D in its window, part by part, as the user
   * watches. Without it, the client builds nothing.
   */
  readonly solidcraft?:
    | {
        build(document: Document): Promise<BuildResult>;
        /** A view of the model, shown in the chat with what it shows; a new build where the design changed. */
        view(
          document: Document,
          ask: ViewAsk,
          title: string,
        ): Promise<{
          readonly view: CapturedView;
          readonly built: BuildResult | null;
          /** The file of the view in the chat, and a JPEG of its first frame. */
          readonly file: string;
          readonly still: string;
        }>;
        /** The design as SolidCraft has it now, against the plates. */
        readBack(document: Document): Promise<ReadBack>;
        /** What SolidCraft does now, what the user started in the window too; null while it does nothing. */
        busy?(): SolidcraftWork | null;
        /** Done once SolidCraft has done all that it was asked so far. */
        idle?(): Promise<void>;
        /** How long a call waits for its job of SolidCraft, in ms; 5 minutes without it. */
        readonly budget?: number | undefined;
      }
    | undefined;
  /** The user's own machines, which an artboard may name; none without it. */
  readonly machines?: (() => readonly Machine[]) | undefined;
  /** How wide a cell of the user's bed is, in mm, as the settings keep it; null or none until the user measured it. */
  readonly bedCell?: (() => number | null) | undefined;
  /**
   * The modules of the X1 for each kind of work, as the settings choose them, and their
   * change, which returns them as they are then; the CO2 for all without it.
   */
  readonly modules?:
    | {
        readonly get: () => ProcessModules;
        readonly set: (changes: Partial<ProcessModules>) => ProcessModules;
      }
    | undefined;
  /**
   * What the canvas shows of the bed, as the toggles of the status bar choose it for
   * every drawing, and its change, which returns it as it is then; all shown without it.
   */
  readonly bedView?:
    | {
        readonly get: () => BedView;
        readonly set: (changes: Partial<BedView>) => BedView;
      }
    | undefined;
  /** The name of the client of the agent, which the history keeps with each step. */
  readonly client: string;
  /** Called after each step, so that the window draws the document again. */
  changed(document: Document): void;
  /**
   * Resolves once the window has had a moment to draw the newest step, so that
   * run_tools shows each of its changes as it happens rather than only the last;
   * without it, the next change follows at once.
   */
  readonly drawn?: (() => Promise<void>) | undefined;
  /** The geometry of the window, which combines shapes and draws contours. */
  readonly geometry?: AskGeometry | undefined;
  /** The fonts of this computer, for texts in another font than Inter. */
  readonly fonts?: FontSource | undefined;
  /** A picture of the artboard as the window draws it, for the agent to look at. */
  readonly picture?: AskPicture | undefined;
  /** A smaller JPEG for a PNG of a preview, where one is; none in the tests. */
  readonly compact?:
    | ((png: Uint8Array) => { image: Uint8Array; type: "image/jpeg" } | null)
    | undefined;
  /**
   * A picture engraved in each raster method by the window, which shows them in its
   * sheet Compare as they come, for the agent to look at too.
   */
  readonly compare?: AskCompare | undefined;
  /**
   * The bytes of a file that was sent with a message of the chat, by its path; a
   * DocumentError for any other file. Without it, the client can place no picture.
   */
  readonly attachment?: ((file: string) => Uint8Array) | undefined;
  /**
   * Atomm, xTool's community of projects, which read_atomm and import_atomm read for a
   * link that the user gives, with the user's own sign-in there in a window of the app;
   * without it, the client reads none.
   */
  readonly atomm?: AtommHost | undefined;
  /**
   * The web, whose pages read_web_page reads for the agent of the chat; without it, the
   * client reads none.
   */
  readonly web?: WebHost | undefined;
  /**
   * Whether the user wrote these words in a message of the chat, for an ask out of the
   * ordinary that an agent gives in the user's words; without it, the client takes none.
   */
  readonly said?: ((words: string) => boolean) | undefined;
  /** What a picture of the chat was generated from; undefined for one that the user sent. */
  readonly origin?: ((file: string) => Generated | undefined) | undefined;
  /**
   * Whether the user chose a picture of the chat with "Use This One": false for one
   * that a slideshow shows and the user didn't choose, null for one that none shows.
   * Without it, every picture counts as chosen, as for the app's own placing.
   */
  readonly chosen?: ((file: string) => boolean | null) | undefined;
  /**
   * Keeps a picture that a tool shows the agent, such as one of render_preview, as a
   * file of the chat, whose path the tools of pictures then take: its path. Without it,
   * the pictures of tools stay pictures that the agent sees only.
   */
  readonly keep?: ((bytes: Uint8Array, type: string) => string) | undefined;
  /**
   * Draws 3D pictures of the model in the window, lit with shadows, as render_3d and
   * the views of a guide ask for them, without SolidCraft; without it, the client draws
   * none.
   */
  readonly stills?: AskStills | undefined;
  /**
   * Draws a product picture or an animation of the model in the window, in the colour
   * of its material and the light of a studio, as render_product asks for it; without
   * it, the client draws none.
   */
  readonly product?: AskProduct | undefined;
  /**
   * A picture made small for the agent to see, a JPEG at most AGENT_PIXELS on its
   * longer side; null for one that can't be read. Without it, the tools show none.
   */
  readonly preview?: ((bytes: Uint8Array) => Uint8Array | null) | undefined;
  /**
   * New pictures from Codex: what they show, how many, and the pictures, as data URLs,
   * that they start from, with the frame over its part where one is a picture of a
   * part; their files, which the chat shows to choose from, or why there are none.
   * Without it, the client generates no picture.
   */
  readonly generate?:
    | ((
        prompt: string,
        count: number,
        from: readonly string[],
        framed?: Framed,
        options?: PictureOptions,
      ) => Promise<Made>)
    | undefined;
  /**
   * What the user chose under the chat for new pictures: a style, a clear background,
   * and the module that engraves; none chosen without it.
   */
  readonly pictureDefaults?: (() => PictureDefaults) | undefined;
  /**
   * A picture made small as the style reference of the project, a JPEG of at most
   * STYLE_PIXELS on its longer side; null for one that can't be read. Without it, the
   * client keeps no style reference.
   */
  readonly styleSmall?: ((bytes: Uint8Array) => Uint8Array | null) | undefined;
  /** The user's X1, for photos of its bed; without it, the client takes none. */
  readonly laser?: BedLaser | undefined;
  /**
   * Asks the user in a window of the app's own, which no page answers, whether the X1
   * may move its head, as the window asks before a measurement (0231); without it, the
   * head never moves.
   */
  readonly confirmMove?: ((move: HeadMove) => Promise<boolean>) | undefined;
  /** Shows the windows each step of a scan that the agent started on the O1 or the C1. */
  readonly scanProgress?:
    | ((device: ScanDevice, progress: ScanProgress | null) => void)
    | undefined;
  /** The user's C1, for the scans of its mat; without it, the client fetches none. */
  readonly cutter?: BedCutter | undefined;
  /** The user's O1, for the scans of its board; without it, the client fetches none. */
  readonly printer?: BedPrinter | undefined;
  /**
   * The pictures that are made in the background, so that generate_pictures answers
   * at once; without them, it waits for its pictures.
   */
  readonly pictureJobs?: PictureJobs | undefined;
  /**
   * Shows the window what a nesting tries while it searches, the drawing as each try
   * lays it; null when it ends. Without it, the search shows nothing.
   */
  readonly progress?: ((look: NestLook | null) => void) | undefined;
  /**
   * The nestings of the app, in a worker beside the main process, so that the app
   * stays responsive while nest_objects and import_svg with fill search; Escape in the
   * window and each step of the drawing end the one that runs. Without it, the tools
   * nest in their own process, a slice at a time.
   */
  readonly nesting?: Nesting | undefined;
  /**
   * What papercraft takes from the app: the bodies of SolidCraft and the pictures that
   * only Electron reads; without it, unfold_model unfolds no body of SolidCraft and
   * reads only PNG pictures.
   */
  readonly papercraft?: PaperParts | undefined;
  /** The icons of the library, read once they are first asked for; without them, the client finds none. */
  readonly icons?: (() => Promise<readonly Icon[]>) | undefined;
  /** The user's library of templates; without it, the client keeps and finds none. */
  readonly templates?:
    | Pick<TemplateLibrary, "list" | "find" | "save" | "rename" | "remove">
    | undefined;
  /** Who does the long work, such as a check, off the main process; the main process itself without it. */
  readonly work?: Work | undefined;
  /**
   * The user's library of materials; without it, the client knows Promptline's alone
   * and changes none.
   */
  readonly materials?: MaterialLibrary | undefined;
  /**
   * The model of depth maps, which make_depth_map downloads at its first call; without
   * it, the client makes depth maps with the picture model alone.
   */
  readonly depthModel?: DepthHost["depthModel"];
  /**
   * Models of 3D of pictures, which add_3d_model makes: here on the computer by the
   * window, or online by fal.ai with the user's own key; a GLB, or a DocumentError
   * that says why not. Without it, the client makes none.
   */
  readonly image3d?:
    | ((src: string, method: Image3dMethod) => Promise<Uint8Array>)
    | undefined;
  /**
   * The text of a picture, a data URL, which read_text reads: here on the computer by
   * Tesseract in the window, which downloads its language data at the first; a
   * DocumentError that says why not. Without it, the client reads none.
   */
  readonly readText?: ((src: string) => Promise<ReadText>) | undefined;
  /** The picture model that the user chose, off where none; without it, any. */
  readonly pictureModel?: DepthHost["pictureModel"];
  /** Shows the window how a depth map comes along; without it, nothing shows. */
  readonly showDepth?: DepthHost["showDepth"];
  /**
   * The model that makes pictures sharp, which upscale_picture downloads at its first
   * call; without it, pictures are made larger by Lanczos.
   */
  readonly upscaleModel?: UpscaleHost["upscaleModel"];
  /**
   * The keeper of the pictures at 500 pixels per inch of their size, which an export
   * waits for and the tools that describe pictures ask; without it, none are made.
   */
  readonly ppi?: PpiKeeper | undefined;
  /**
   * Switches the live video of the X1 on the canvas of the window on or off, and on the
   * pages of the phones where asked, and gives how it stands once that settled, with how
   * many phones have their page open; without it, the client shows none.
   */
  readonly liveView?:
    | ((
        request: LiveRequest,
      ) => Promise<LiveStatus & { readonly phones?: number }>)
    | undefined;
  /**
   * Opens one step of a project made on several devices in xTool Studio, alone on its
   * device and moved by the offset kept, and marks it opened: what xTool Studio opened,
   * or null where the user cancelled; without it, the client opens nothing.
   * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
   */
  readonly openStep?:
    | ((key: string) => Promise<{
        readonly tab: string;
        readonly earlier?: string;
        readonly marks?: MarksPlacedNote;
      } | null>)
    | undefined;
  /** The offsets between devices that the settings keep, and keeping them; without it, none. */
  readonly deviceOffsets?:
    | {
        readonly get: () => Offsets;
        readonly set: (offsets: Offsets) => void;
      }
    | undefined;
  /** What the user found in the guided test of their devices; none without the window. */
  readonly deviceTests?: DeviceTestReader | undefined;
  /**
   * Writes a part of the offset test of a pair of devices as a file of xTool Studio and
   * opens it there; without it, the client opens nothing.
   */
  readonly openOffsetTest?:
    | ((
        pair: OffsetPair,
        part: OffsetPart,
      ) => Promise<{ readonly file: string } | { readonly refused: string }>)
    | undefined;
}

/** What the tools take of the user's library of materials. */
export type MaterialLibrary = Pick<
  MaterialStore,
  | "list"
  | "find"
  | "save"
  | "add"
  | "remove"
  | "restore"
  | "sampleFromBed"
  | "sampleFromFile"
>;

/**
 * What cut_scan cuts on unless told: the photo of the X1 under the drawing where there
 * is one, the O1's scan where the drawing is the O1's board or a scan of it lies under
 * it, else the C1's last scan, as before there were others.
 */
function cutSource(document: Document): "c1" | "o1" | "photo" {
  const camera = document.bed?.photo?.camera;
  if (isX1Photo(camera)) {
    return "photo";
  }
  return camera === "board" || isO1(document.artboard.machine) ? "o1" : "c1";
}

/**
 * A step in words, as the agent reads it, such as "step 1, the O1 prints": a step that
 * waits, or shares its plate with another device, is always on a device of xTool.
 */
function stepWords(each: DeviceStep): string {
  return `step ${each.at + 1}, the ${deviceName(each.device)} ${each.role}s`;
}

/** The step of the drawing that the agent names by its number, counted from 1; a DocumentError where it has none. */
function stepNumbered(
  document: Document,
  number: number | undefined,
): DeviceStep {
  const all = projectSteps(document);
  const chosen = number === undefined ? undefined : all[number - 1];
  if (!chosen) {
    throw new DocumentError(
      all.length === 0
        ? "The drawing has no step: nothing on it is made by a device."
        : `Give a step from 1 to ${all.length}, as list_steps numbers them.`,
    );
  }
  return chosen;
}

/**
 * Refuses a step whose material goes through steps before it that aren't done, unless
 * the user said in so many words that it goes all the same, which anyway quotes.
 */
function waitedFor(
  workspace: Workspace,
  all: readonly DeviceStep[],
  chosen: DeviceStep,
  anyway: string | undefined,
): void {
  const before = waitingFor(all, chosen);
  if (before.length === 0) {
    return;
  }
  if (anyway !== undefined && workspace.said?.(anyway)) {
    return;
  }
  throw new DocumentError(
    anyway === undefined
      ? `Step ${chosen.at + 1} takes the material after ${before.map(stepWords).join(" and ")}, which isn't done yet. Make that first: the user ticks it done in the bar of the steps once the device made it, or tells you, and set_step sets it. Only where the user says in so many words that step ${chosen.at + 1} goes first all the same, give those words as anyway.`
      : `The user didn't write "${anyway}" in the chat. Step ${chosen.at + 1} waits for ${before.map(stepWords).join(" and ")}, which isn't done yet.`,
  );
}

/** The steps as set_step returns them after a change. */
function stepsNow(document: Document): {
  readonly next: number | null;
  readonly steps: readonly {
    readonly step: number;
    readonly device: string | null;
    readonly does: string;
    readonly state: string;
  }[];
  readonly mat: string;
} {
  const all = projectSteps(document);
  const next = nextStep(all);
  return {
    next: next ? next.at + 1 : null,
    steps: all.map((each) => ({
      step: each.at + 1,
      device: deviceName(each.device) || null,
      does: each.role,
      state: each.state,
    })),
    mat: document.workflow?.mat ?? "adhesive-12",
  };
}

/** The plate that the window shows, counted from 0, which a new photo of the bed lies under. */
function shownPlate(workspace: Workspace): number {
  return Math.min(
    workspace.shownPlate?.() ?? 0,
    platesOf(workspace.history.document) - 1,
  );
}

/** What open_in_xtool and open_step_in_xtool did about the alignment marks, as the agent reads it. */
function marksPlacedText(marks: MarksPlacedNote): string {
  return marks.result === "no-room"
    ? `No alignment marks: they don't fit on the plate beside the design, which has lines cut after the print. Move the design ${marks.by} mm further in and open it again, or cut around the print with cut_scan after printing.`
    : `${marks.again ? "The alignment marks moved with the design" : "Alignment marks were added"} (add_alignment_marks), as the plate's lines are cut after the print by the X1 or the C1: the O1 prints them beside the design and leaves the cut lines out. Tell the user so. After printing, align_to_marks lays the cut lines onto the print where it lies in the X1 or the C1, before their step opens.`;
}

/** Why align_to_marks moved nothing, as the agent reads it. */
export function marksRefusal(
  outcome: Exclude<MarksAligned, { result: "aligned" }>,
  plate: number,
): string {
  const device =
    "device" in outcome ? (outcome.device === "x1" ? "X1" : "C1") : "";
  switch (outcome.result) {
    case "no-marks":
      return "The drawing has no alignment marks, so nothing moved: cut_scan cuts around what is printed instead. Marks come with open_in_xtool on the O1's plate, or add_alignment_marks, before the O1 prints.";
    case "not-cutter":
      return `Plate ${plate + 1} is for the ${outcome.machine ?? "machine of its artboard"}, not the O1, the X1 or the C1: show_plate the plate whose print the X1 or the C1 cuts, or name it, or set_plate_machine.`;
    case "no-device":
      return `The ${device} isn't paired, and no photo or scan of it lies under plate ${plate + 1}: the user pairs it in the window first.`;
    case "no-photo":
      return `No photo or scan of the ${device} lies under plate ${plate + 1}${device === "X1" ? ": take one with capture_bed" : ": fetch one with fetch_c1_scan"}, or leave under out.`;
    case "missing":
      return `Only ${outcome.found} of the 3 marks were found on the ${device === "X1" ? "photo" : "scan"}, where ${outcome.candidates} place(s) looked like a mark: ask the user to check that all three lie on the material, uncovered and well lit, then try again. Nothing moved.`;
    case "several":
      return `The marks of ${outcome.groups.length} designs were found (groups ${outcome.groups.join(", ")}): name one with group. Nothing moved.`;
    case "scale":
      return `The marks lie ${Math.round(Math.abs(outcome.scale - 1) * 1000) / 10} % farther apart or closer than drawn, more than 1 %: the print, the thickness or the material doesn't match. Nothing moved.`;
    case "residual":
      return `The marks don't lie as drawn: ${outcome.error} mm off, more than ${outcome.limit} mm. Nothing moved.`;
  }
}

/**
 * The plate, counted from 0, that the agent names: by its number, counted from 1, or
 * by its name, as the user or name_plate gave it, case aside. A DocumentError that
 * lists the plates where the drawing has none of that number or name, or several of
 * that name.
 */
export function plateNamed(document: Document, plate: number | string): number {
  const plates = platesOf(document);
  const names = Array.from({ length: plates }, (_, at) =>
    plateNameOf(document, at),
  );
  const given = typeof plate === "number" ? String(plate) : plate.trim();
  let at = /^\d+$/.test(given) ? Number(given) - 1 : -1;
  if (typeof plate === "string") {
    // By its name first, as a plate may be named 200 after the size of its sheet.
    const key = given.toLocaleLowerCase();
    const found = names.flatMap((name, index) =>
      name.toLocaleLowerCase() === key ? [index] : [],
    );
    if (found.length > 1) {
      throw new DocumentError(
        `${found.length} plates are named ${given}: plates ${found.map((index) => index + 1).join(", ")}. Name one by its number.`,
      );
    }
    at = found[0] ?? at;
  }
  if (at >= 0 && at < plates) {
    return at;
  }
  const list = names
    .map((name, index) => (name ? `${index + 1} (${name})` : `${index + 1}`))
    .join(", ");
  const variants =
    variantsOf(document).length > 0
      ? " The drafts of the variants beside the artboard are no plates: pick_variant keeps one."
      : "";
  throw new DocumentError(
    `There is no plate ${/^\d+$/.test(given) ? given : `named ${given}`}: the drawing takes ${plates}, ${list}.${variants}`,
  );
}

/**
 * Shows a plate, counted from 0, as the user's click on it in the bar of the plates
 * does: the photo of the bed moves under it, as the material for it lies in the laser,
 * and the window glides to it and marks it, which the phone follows.
 */
function showPlateIn(workspace: Workspace, at: number): void {
  const document = workspace.history.document;
  if (document.bed && bedPlate(document) !== at) {
    step(workspace, `Move the bed photo to plate ${at + 1}`, [
      { type: "set-bed", bed: bedOnPlate(document.bed, at) },
    ]);
  }
  workspace.showPlate?.(at);
}

/**
 * What the series on the O1's board take from the workspace of an agent: the drawing,
 * the plate shown, the newest scan of the board, the step, the look and the plate
 * that the window then shows.
 */
function seriesDeps(workspace: Workspace): SeriesDeps {
  const { printer } = workspace;
  return {
    document: () => workspace.history.document,
    shown: () => shownPlate(workspace),
    lastScan: printer ? () => printer.lastScan(scanLook(workspace)) : undefined,
    commit: (label, operations) => {
      step(workspace, label, operations);
    },
    show: workspace.progress,
    showPlate: workspace.showPlate,
  };
}

/** Shows the blanks of a scan as they are found, over the drawing, where the window shows progress. */
function scanLook(workspace: Workspace): BlankLook | undefined {
  const { progress } = workspace;
  return (
    progress &&
    ((photo, stage) =>
      progress(
        traceLook(
          workspace.history.document,
          photo,
          stage,
          shownPlate(workspace),
        ),
      ))
  );
}

/**
 * How many ids of its objects a plate lists among the others: the thousands of L made
 * list_plates 119 KB, more than an agent takes; list_plates with the plate lists all.
 */
export const LISTED_PLATE_OBJECTS = 200;

/**
 * A plate as list_plates gives it: counted from 1, with its name where it has one, x
 * and y of its top left corner on the canvas in mm, the ids of its objects and how
 * long the laser runs it, in seconds.
 */
function plateEntry(document: Document, plate: PlateSummary, all = false) {
  const artboard = plateArtboard(document, plate.at);
  const objects = plateObjects(document, plate.at);
  const cut = !all && objects.length > LISTED_PLATE_OBJECTS;
  const back = backOf(document, plate.at) ?? backAt(document, plate.at);
  const blank = back ? blankOf(document, back) : null;
  const sheet = plateSheets(document, solidParts(document)).get(plate.at);
  return {
    plate: plate.at + 1,
    ...(plate.name ? { name: plate.name } : {}),
    x: plateLeft(document, plate.at),
    y: plateTop(document, plate.at),
    width: artboard.width,
    height: artboard.height,
    ...(plate.machine ? { machine: plate.machine } : {}),
    ...(ownPlateMachine(document, plate.at) ? { own: true } : {}),
    ...(plate.side && back
      ? {
          side: plate.side,
          flip: back.flip,
          align: back.align,
          ...(blank ? { blank } : {}),
        }
      : {}),
    objects: cut ? objects.slice(0, LISTED_PLATE_OBJECTS) : objects,
    ...(cut
      ? {
          objectCount: objects.length,
          more: `the first ${LISTED_PLATE_OBJECTS} of ${objects.length} objects: list_plates with plate ${plate.at + 1} lists all`,
        }
      : {}),
    ...(sheet === undefined ? {} : { sheet }),
    seconds: Math.round(plate.seconds),
  };
}

/**
 * A plate as a tool that changes the plates answers it: how many objects it holds, not
 * their ids, which list_plates gives; the ids of hundreds made each switch of the plate
 * 2 kB of an answer.
 */
function plateBrief(document: Document, plate: PlateSummary) {
  const { objects, ...entry } = plateEntry(document, plate, true);
  return { ...entry, objectCount: objects.length };
}

/**
 * A plate of two sides as set_plate_back gives it back: the front and the back plate,
 * counted from 1, where each lies, how the blank turns over and is found, the blank in
 * mm from the corner of the front's plate, the line that it turns over about, and the
 * front's parts as they lie on the back's plate turned over, by their boxes on the canvas.
 */
function backEntry(document: Document, front: number) {
  const back = backOf(document, front) as PlateBack;
  const blank = blankOf(document, back);
  const turned = turnedFront(document, back.plate);
  return {
    front: front + 1,
    back: back.plate + 1,
    flip: back.flip,
    align: back.align,
    blank,
    ...(back.blank ? {} : { margin: back.margin ?? DEFAULT_BLANK_MARGIN }),
    axis: blank ? axisOf(blank, back.flip) : null,
    backCorner: {
      x: plateLeft(document, back.plate),
      y: plateTop(document, back.plate),
    },
    turnedParts: (turned?.outlines ?? []).map((points) => {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        x,
        y,
        width: Math.round((Math.max(...xs) - x) * 100) / 100,
        height: Math.round((Math.max(...ys) - y) * 100) / 100,
      };
    }),
  };
}

/** The materials of the workspace: those of the user's library, else Promptline's. */
function libraryOf(workspace: Workspace): readonly Material[] {
  return workspace.materials?.list() ?? MATERIALS;
}

/** The user's library of materials to change; a DocumentError where the client has none. */
function changingLibrary(workspace: Workspace): MaterialLibrary {
  if (!workspace.materials) {
    throw new DocumentError(
      "This client has no library of materials: only Promptline keeps one.",
    );
  }
  return workspace.materials;
}

/**
 * A material of the library by its id, or by its name in English or German, as the agent
 * may give it; a DocumentError that names the materials there are where it has none, so
 * that the agent takes one of them at its next call rather than guessing again.
 */
function materialById(workspace: Workspace, id: string): Material {
  const library = libraryOf(workspace);
  const wanted = id.trim().toLowerCase();
  const material =
    materialOf(id, library) ??
    library.find(
      (each) =>
        each.name.en.toLowerCase() === wanted ||
        each.name.de.toLowerCase() === wanted,
    );
  if (!material) {
    // One of Promptline's that the library hides, as it was deleted from it.
    const hidden = MATERIALS.find(
      (each) =>
        each.id === wanted ||
        each.name.en.toLowerCase() === wanted ||
        each.name.de.toLowerCase() === wanted,
    );
    const alike = hidden
      ? library.filter((each) => each.thickness === hidden.thickness)
      : [];
    throw new DocumentError(
      [
        `The library has no material ${id}.`,
        ...(hidden
          ? [
              `It is Promptline's ${hidden.id} (${hidden.name.en}), deleted from the user's library: tell the user so, and use restore_materials only where the user agrees, as it also takes back the user's changes to Promptline's materials.`,
              ...(alike.length > 0
                ? [
                    `As thick, ${hidden.thickness} mm: ${alike.map((each) => `${each.id} (${each.name.en})`).join(", ")}.`,
                  ]
                : []),
            ]
          : []),
        `Its materials: ${library
          .map((each) => `${each.id} (${each.name.en})`)
          .join(", ")}.`,
      ].join(" "),
    );
  }
  return material;
}

/**
 * The material that a call names, else the one of the document; a DocumentError where
 * there is none, or the library lacks it.
 */
function materialFor(workspace: Workspace, id: string | undefined): Material {
  if (id) {
    return materialById(workspace, id);
  }
  const chosen = chosenMaterial(
    workspace.history.document,
    libraryOf(workspace),
  );
  if (!chosen) {
    throw new DocumentError(
      "The drawing has no material yet: name one, or set it with set_material first.",
    );
  }
  if (!chosen.material) {
    throw new DocumentError(
      `The material of the drawing, ${chosen.name}, isn't in the user's library on this computer.`,
    );
  }
  return chosen.material;
}

/**
 * The material that a test is of: the one that a call names, else the drawing's where
 * the library has it, else none, for a test of no material.
 */
function testMaterial(
  workspace: Workspace,
  id: string | undefined,
): Material | null {
  return id
    ? materialById(workspace, id)
    : (chosenMaterial(workspace.history.document, libraryOf(workspace))
        ?.material ?? null);
}

/** The language of the user's words on what a tool makes, such as the labels of a test. */
const language = z.enum(["en", "de"]).optional();

/** A range of values that a test tries: from one to another in so many steps. */
const testRange = (low: number, high: number, what: string) =>
  z
    .object({
      from: z.number().min(low).max(high),
      to: z.number().min(low).max(high),
      steps: z.number().int().min(1).max(MAX_TEST_SIDE),
    })
    .describe(
      `${what}: from one value to another, ${low} to ${high}, in 1 to ${MAX_TEST_SIDE} steps`,
    );

/**
 * A layer of the document by its id or its name, as the panel of the layers shows it, case
 * aside: a later call of run_tools names a layer that an earlier one
 * made, whose id it can't know yet. A DocumentError where it has none, or several, such as
 * a new Gravur beside the Gravur of a new document: the call names one by its id.
 */
function layerNamed(document: Document, ref: string): Layer {
  const { layers } = document;
  const byId = layers.find((each) => each.id === ref);
  if (byId) {
    return byId;
  }
  const key = ref.trim().toLowerCase();
  const [layer, ...more] = layers.filter(
    (each) => each.name.trim().toLowerCase() === key,
  );
  if (!layer) {
    throw noSuchLayer(document, ref);
  }
  if (more.length > 0) {
    throw new DocumentError(
      `${more.length + 1} layers have the name ${ref}: ${[layer, ...more].map((each) => `${each.id} (${each.process})`).join(", ")}; name one by its id.`,
    );
  }
  return layer;
}

/** A new layer of a process, with what the drawing's material says for it, as set_material sets it. */
function newLayer(
  workspace: Workspace,
  id: string,
  name: string,
  process: Process,
): Layer {
  return {
    id,
    name,
    visible: true,
    locked: false,
    process,
    objects: [],
    ...valuesOfProcess(
      workspace.history.document,
      null,
      process,
      modulesHere(workspace),
      libraryOf(workspace),
    ),
  };
}

/** The modules of the X1 for each kind of work, as the settings choose them. */
function modulesIn(workspace: Workspace): ProcessModules {
  return workspace.modules?.get() ?? DEFAULT_MODULES;
}

/** The modules that run the layers of the drawing where they name none, as those of the settings work on it. */
function modulesHere(workspace: Workspace): ProcessModules {
  return modulesOn(workspace.history.document.artboard, modulesIn(workspace));
}

/** A material as the agent hears of it: its values, its presets and how many example photos it has. */
function materialEntry(material: Material) {
  return {
    id: material.id,
    name: material.name,
    // As every picker of the window names it, with its thickness where the name lacks it.
    label: {
      en: materialLabel(material, "en"),
      de: materialLabel(material, "de"),
    },
    own: !builtIn(material.id),
    thickness: material.thickness,
    ...(material.kerf ? { kerf: material.kerf } : {}),
    // Whether a kerf test or the user told the kerf; else it is an estimate.
    ...(material.kerfMeasured ? { kerfMeasured: true } : {}),
    // The kerf that the user measured for a module, in place of the other there.
    ...(material.kerfs ? { kerfs: material.kerfs } : {}),
    processes: Object.fromEntries(
      MATERIAL_PROCESSES.flatMap((process) => {
        // The standard values, then every preset of the user's, whichever module it is for.
        const presets: ProcessPreset[] = [
          ...presetsOf(material, process).filter(({ name }) => name === null),
          ...(material.presets?.[process] ?? []),
        ];
        return presets.length === 0
          ? []
          : [
              [
                process,
                presets.map(({ id, name, laser, module, kerf }) => ({
                  preset: name ?? "standard",
                  id,
                  ...laser,
                  ...(module ? { module } : {}),
                  ...(kerf ? { kerf } : {}),
                })),
              ],
            ];
      }),
    ),
    // The standard values for the other modules than the CO2, where it has them.
    ...(material.modules ? { modules: material.modules } : {}),
    samples: material.samples?.length ?? 0,
    // What the user pays for it, which quote_price reckons with; null for none given.
    price: material.price ?? null,
  };
}

/** The price of a material as a call gives it: by the sheet of a size, the m² or the piece; null takes it away. */
const priceInput = z
  .union([
    z.object({
      per: z.literal("sheet"),
      amount: z
        .number()
        .min(0.01)
        .max(MAX_MATERIAL_PRICE)
        .describe("What a sheet costs, in the currency of the quote"),
      width: z
        .number()
        .min(1)
        .max(MAX_SHEET_SIDE)
        .describe("The width of the sheet in mm"),
      height: z
        .number()
        .min(1)
        .max(MAX_SHEET_SIDE)
        .describe("The height of the sheet in mm"),
    }),
    z.object({
      per: z.enum(["m2", "piece"]),
      amount: z
        .number()
        .min(0.01)
        .max(MAX_MATERIAL_PRICE)
        .describe("What a m² or a piece costs, in the currency of the quote"),
    }),
    z.null(),
  ])
  .describe(
    "What the user pays for the material, which quote_price reckons with: per sheet with its width and height in mm, per m², or per piece for a blank bought one at a time, such as a slate coaster or a tumbler; null takes the price away",
  );

/** The time of the newest assembly guide of the chat that names one, in minutes, with the guide and its words. */
function guideTime(workspace: Workspace): GuideTime | null {
  const guides = workspace.guides;
  return guides
    ? newestGuideTime(
        guides.list().map((guide) => ({
          name: guide.name,
          time: guides.read(guide.file)?.source.time,
        })),
      )
    : null;
}

/** An amount in cents in the currency, as quote_price gives it; null for one not known. */
const inCurrency = (cents: number | null) =>
  cents === null ? null : cents / 100;

/** The totals of a quote in the currency, as quote_price gives them. */
function totalsEntry(totals: QuoteTotals | null) {
  return (
    totals && {
      count: totals.count,
      costs: totals.costs / 100,
      margin: totals.margin / 100,
      net: totals.net / 100,
      vat: totals.vat / 100,
      total: totals.gross / 100,
      each: totals.each / 100,
    }
  );
}

/**
 * A quote as quote_price gives it: each amount in the currency, the plates counted
 * from 1, where the minutes of assembly came from, and what it needs in words.
 */
function quoteEntry(
  quote: Quote,
  given: number | undefined,
  guide: GuideTime | null,
) {
  return {
    currency: quote.currency,
    count: quote.count,
    material: quote.material && {
      id: quote.material.id,
      name: quote.material.name.en,
      price: quote.material.price,
    },
    plates: quote.plates.map((plate) => ({
      plate: plate.plate + 1,
      ...(plate.name ? { name: plate.name } : {}),
      // The rectangle of material with its waste, and how much of the material it takes.
      width: Math.round(plate.width * 10) / 10,
      height: Math.round(plate.height * 10) / 10,
      material: plate.use && {
        per: plate.use.per,
        amount: Math.round(plate.use.amount * 1000) / 1000,
        cost: inCurrency(plate.use.cost),
      },
      ...(plate.sheets
        ? {
            sheets: plate.sheets,
            note: `Its parts are ${plate.sheets.join(" and ")} mm thick, while the quote reckons them at the price of the drawing's material: tell the user.`,
          }
        : {}),
      machines: plate.machines.map((machine) => ({
        device: machine.device,
        seconds: Math.round(machine.seconds),
        cost: inCurrency(machine.cost),
        ...(machine.ink > 0 ? { ink: machine.ink / 100 } : {}),
      })),
    })),
    seconds: Math.round(quote.seconds),
    piece: {
      material: inCurrency(quote.piece.material),
      machines: inCurrency(quote.piece.machines),
      ink: quote.piece.ink / 100,
      assemblyMinutes: quote.piece.assemblyMinutes,
      assembly: inCurrency(quote.piece.assembly),
      total: inCurrency(quote.piece.total),
    },
    // Where the minutes of assembly came from: the call, a guide of the chat, or nowhere.
    assemblyFrom:
      given !== undefined
        ? "given"
        : guide
          ? { guide: guide.guide, time: guide.time }
          : "none",
    setup: {
      minutes: quote.setup.minutes,
      cost: inCurrency(quote.setup.cost),
    },
    margin: quote.margin,
    vat: quote.vat,
    one: totalsEntry(quote.one),
    all: totalsEntry(quote.all),
    needs: quote.needs.map((need) => needText(need, quote, "en")),
  };
}

/** The values of the laser of a process, as a call gives them. */
const laserInput = z.object({
  power: z.number().min(1).max(100).describe("The power in %"),
  speed: z.number().min(0.1).max(1000).describe("The speed in mm/s"),
  passes: z.number().int().min(1).max(50),
  lines: z
    .number()
    .int()
    .min(1)
    .max(800)
    .optional()
    .describe(
      "Lines per cm of an engraving on the X1, xTool Studio's density: of an area on every module, and of a picture on the CO2 or on the diode shining straight down",
    ),
  dpi: z
    .number()
    .int()
    .min(1)
    .max(1270)
    .optional()
    .describe(
      "Dots per inch of a picture on the X1's diode, fiber, UV or MOPA, where the galvo swings",
    ),
  dot: z
    .number()
    .int()
    .min(40)
    .max(3000)
    .optional()
    .describe(
      "How long the laser rests on each dot of such a picture, in µs, instead of a speed",
    ),
  beam: z
    .enum(BEAMS)
    .optional()
    .describe(
      "How the X1's galvo guides a module other than the CO2 where it engraves: swing for small patterns, vertical (straight down) for large areas; a picture on the diode shining vertical goes by speed and lines like an area",
    ),
});

/** The standard values of the processes of a material, as a call gives them; null takes a process away. */
const processValues = z
  .object(
    Object.fromEntries(
      MATERIAL_PROCESSES.map((each) => [
        each,
        laserInput.nullable().optional(),
      ]),
    ) as Record<
      MaterialProcess,
      z.ZodOptional<z.ZodNullable<typeof laserInput>>
    >,
  )
  .describe(
    "The standard values of each process: cut, score, engrave-vector and engrave-raster, each power, speed and passes; null takes a process away",
  );

/** The standard values of a material with those of a call in their place, null taking a process away. */
function patchedLaser(
  laser: Material["laser"],
  given: Partial<Record<MaterialProcess, Laser | null | undefined>> = {},
): Material["laser"] {
  const next: Partial<Record<Process, Laser>> = { ...laser };
  for (const process of MATERIAL_PROCESSES) {
    const value = given[process];
    if (value === null) {
      delete next[process];
    } else if (value) {
      next[process] = value;
    }
  }
  return next;
}

/** The library of templates of the workspace; a DocumentError where there is none. */
function templatesOf(
  workspace: Workspace,
): Pick<TemplateLibrary, "list" | "find" | "save" | "rename" | "remove"> {
  if (!workspace.templates) {
    throw new DocumentError(
      "This client has no library of templates: only Promptline keeps one.",
    );
  }
  return workspace.templates;
}

/** A template of the library by its name, in any case; a DocumentError that names those there are. */
function templateNamed(
  library: Pick<TemplateLibrary, "list" | "find">,
  name: string,
): Template {
  const template = library.find(name);
  if (!template) {
    const names = library.list().map((each) => each.name);
    throw new DocumentError(
      names.length === 0
        ? "The library has no templates yet; save_template keeps one."
        : `The library has no template ${name}; it has ${names.join(", ")}.`,
    );
  }
  return template;
}

/** The icons of the workspace; a DocumentError where there are none. */
async function iconsOf(workspace: Workspace): Promise<readonly Icon[]> {
  const icons = (await workspace.icons?.()) ?? [];
  if (icons.length === 0) {
    throw new DocumentError(
      "This takes the window of Promptline, which brings the icons.",
    );
  }
  return icons;
}

/** What live_view says of each state of the live video. */
const LIVE_SAYS: Record<LiveState, string> = {
  off: "The live view is off.",
  starting:
    "The live video is starting on the canvas; the user sees it in a moment.",
  live: "The live video runs on the canvas, for the user to watch.",
  paused:
    "The live video pauses while the X1 takes a photo or measures, and goes on afterwards.",
  elsewhere:
    "The X1 shows its live video elsewhere now, such as in Home Assistant or xTool Studio: the user closes it there and tries again in the window.",
  unavailable:
    "The live video isn't available: the X1 is off, not connected or not paired.",
};

/** The X1 of the workspace, paired; a DocumentError says what is missing. */
function pairedLaser(workspace: Workspace): BedLaser {
  if (!workspace.laser) {
    throw new DocumentError(
      "This takes the window of Promptline, which links to the X1.",
    );
  }
  if (!workspace.laser.status().paired) {
    throw new DocumentError(
      "No X1 is paired yet: the user pairs it in the window, by the button X1 of the toolbar.",
    );
  }
  return workspace.laser;
}

/**
 * The X1 of the workspace for a picture or a measurement of its bed; a DocumentError says
 * what is missing, also where the artboard is the surface of a cup, under which nothing of
 * the flat bed lies.
 */
function bedLaser(workspace: Workspace): BedLaser {
  if (workspace.history.document.artboard.machine === X1_ROTARY) {
    throw new DocumentError(
      "The artboard is the surface of a cup unrolled, so no photo and no height of the flat bed fits under it: xTool Studio measures the cup on the RA3 itself. set_artboard with the machine x1 makes it the bed.",
    );
  }
  return pairedLaser(workspace);
}

/**
 * What a photo of the bed found, in sentences for the agent: the material piece by
 * piece, its zone, what holds it down, and its look.
 */
function foundText(capture: Capture): string {
  return `${
    capture.pieces.length === 0
      ? "No material found: the bed is bare, or the material is clear; ask the user where it lies."
      : `Material found, ${capture.pieces.length} piece(s) in the order that a reader goes, which read_bed and outline_pieces number from 1: ${JSON.stringify(capture.pieces)}. The zone where objects belong: ${Math.round(zoneArea(capture.zone))} mm² in ${capture.zone.length} outline(s).`
  }${unsureText(capture.pieces, capture.holders ?? [])}${holdersText(capture.holders ?? [])} ${suggestionText(capture.material)}`;
}

/** What of a photo the user should look at before anything is cut there, in sentences for the agent; none where it is sure of all. */
function unsureText(
  pieces: readonly FoundPiece[],
  holders: readonly FoundPiece[],
): string {
  const numbers = (found: readonly FoundPiece[]) =>
    found
      .flatMap(({ sure }, at) => (sure === false ? [at + 1] : []))
      .join(", ");
  const [edges, gleams] = [numbers(pieces), numbers(holders)];
  return (
    (edges
      ? ` The photo isn't sure of piece ${edges} (sure false, edge the share of its edge that shows clearly): a shadow across a board, or a dark sheet over the dark bed, looks like an edge there, and two pieces beside each other may be one. The canvas draws those stretches dashed: ask the user whether the material really ends there before you place parts near them, or have the lamp or the lid moved and take the photo again.`
      : "") +
    (gleams
      ? ` Holder ${gleams} may be only a gleam of light on a shiny sheet: ask the user.`
      : "")
  );
}

/** What holds the material down on a photo, in a sentence for the agent; none without holders. */
function holdersText(holders: readonly unknown[]): string {
  return holders.length === 0
    ? ""
    : ` Holders found, such as clamps, weights or magnets, which are no material: ${JSON.stringify(holders)}. reserve_area with holders: true keeps them free, so that the check and nest_objects keep parts off them; do so before nesting.`;
}

/** What the photo suggests of the material of its largest piece, in a sentence for the agent. */
function suggestionText(guess: MaterialGuess | null | undefined): string {
  if (!guess) {
    return "Its material looks like none that Promptline tells apart by colour.";
  }
  const { hue, chroma, lightness, texture } = guess.surface;
  const like = guess.name
    ? `the user's material ${guess.name.en}, by its example photos`
    : guess.kind;
  return `The largest piece looks like ${like} (material ${guess.material}, certainty ${guess.certainty}; hue ${hue}°, chroma ${chroma}, lightness ${lightness}, texture ${texture}): a guess from its colour, which the user confirms before set_material.`;
}

/** What became of the measurement of a photo with its thickness, in a sentence for the agent. */
function measuredText(measured: MeasuredCapture["measured"]): string {
  switch (measured.result) {
    case "measured":
      return `The red dot measured a height of ${measured.height} mm at ${measured.at[0]}, ${measured.at[1]} mm on the material, counted from its zero as xTool Studio shows it, and the photo lies at that height now.`;
    case "no-piece":
      return "Nothing was measured: no piece of material lies where the red dot reaches.";
    case "declined":
      return "Nothing was measured: the user didn't let the head move.";
    case "failed":
      return `Nothing was measured: ${measured.message}`;
  }
}

/**
 * Why the heights that the red dot measured for a bed may not hold for a new photo of
 * the overview camera, in words for the agent; null where they still hold: measured
 * with a photo of the same material, by the document's material and the thickness
 * asked for, a thickness asked for now only where one is, and on the same bed, its
 * pieces as many and each where it lay (bedChange).
 */
function heightsChange(
  bed: Bed | undefined,
  material: string | null,
  thickness: number | null,
  pieces: Capture["pieces"],
): string | null {
  const on = bed?.measuredOn;
  if (!on || on.height !== meanHeight(bed?.heights)) {
    return "nothing says which material and bed it was measured on";
  }
  if (on.material !== material) {
    return `the document's material is ${material ?? "none"} now, ${on.material ?? "none"} when it was measured`;
  }
  if (thickness !== null && thickness !== on.thickness) {
    return `the thickness given is ${thickness} mm now, ${on.thickness === null ? "none" : `${on.thickness} mm`} when it was measured`;
  }
  return bedChange(
    on.pieces,
    pieces.map(({ box }) => box),
  );
}

/**
 * The thickness that a call names, itself or by a material of the library; undefined
 * where it names neither, and a DocumentError for a material that the library lacks.
 */
function thicknessGiven(
  workspace: Workspace,
  thickness: number | undefined,
  material: string | undefined,
): number | undefined {
  return (
    thickness ??
    (material ? materialById(workspace, material).thickness : undefined)
  );
}

/** The thickness of the drawing's material, which a photo of it lies at; undefined for none. */
function drawingThickness(workspace: Workspace): number | undefined {
  return chosenMaterial(workspace.history.document, libraryOf(workspace))
    ?.material?.thickness;
}

/** The thickness that a call can't do without; a DocumentError where nothing names it. */
function neededThickness(thickness: number | undefined): number {
  if (thickness === undefined) {
    throw new DocumentError(
      "Give the thickness of the material in mm, or a material preset that has one.",
    );
  }
  return thickness;
}

/**
 * Waits for the pictures that are being brought to 500 pixels per inch, as an export
 * does; null where none is, so that a tool that only reads answers at once.
 */
function settledPictures(workspace: Workspace): Promise<boolean> | null {
  return workspace.ppi?.busy() ? workspace.ppi.settled(PPI_EXPORT_WAIT) : null;
}

/**
 * The longest SVG that export_svg gives as text, about 20,000 tokens of path data: an
 * agent takes no more from a tool, and the SVG of L is 3.9 MB without its pictures.
 */
export const SVG_ANSWER_CHARS = 50_000;

/** The SVG of the drawing or of the objects named, or the user's save of it. */
function exportSvg(
  workspace: Workspace,
  {
    ids: refs,
    save,
  }: { ids?: string[] | undefined; save?: boolean | undefined },
) {
  const document = workspace.history.document;
  const ids = refs ? idsOf(document, refs) : undefined;
  const hidden = (ids ?? []).filter(
    (id) => !layerHolding(document, id).visible,
  );
  if (hidden.length > 0) {
    throw new DocumentError(
      `${namesOf(document, hidden)} lie(s) on a hidden layer, which the export leaves out: show the layer first with update_layer and visible true, or leave them out.`,
    );
  }
  if (save) {
    if (!workspace.saveSvg) {
      throw new DocumentError(
        "This client saves no file: the user exports it with File > Export.",
      );
    }
    // The SVG at once where it only reads, a promise where the user saves it.
    return workspace.saveSvg(ids).then((saved) => ({ saved }));
  }
  // Each picture by a key in place of its data, which no agent can take: 39 MB of base64
  // at L. File > Export, save and export_file write the pictures whole.
  const pictures = new Map<string, { ids: string[]; src: string }>();
  const { svg, skipped } = documentSvg(
    withoutHelpers(ids ? withOnly(document, ids) : document),
    (picture) => {
      const key = `picture:${canvasPictureKey(picture.src)}`;
      const named = pictures.get(key) ?? { ids: [], src: picture.src };
      named.ids.push(picture.id);
      pictures.set(key, named);
      return key;
    },
  );
  const long = svg.length > SVG_ANSWER_CHARS;
  return {
    // Longer than an agent takes: how long, and the ways to what it asked for.
    ...(long
      ? {
          chars: svg.length,
          tooLong: `The SVG has ${svg.length} characters, more than you can read at once: export_svg with ids of fewer objects gives theirs, get_document reads the drawing, and export_file with svg makes the file for the user.`,
        }
      : { svg }),
    skipped,
    ...(pictures.size > 0
      ? {
          pictures: [...pictures].map(([key, { ids: shown, src }]) => {
            const pixels = srcPixels(src, pictureSize);
            return {
              key,
              ids: shown,
              type: src.slice(src.indexOf("/") + 1, src.indexOf(";")),
              ...(pixels ? { pixels: [pixels.width, pixels.height] } : {}),
              kb: Math.round((src.length - src.indexOf(",") - 1) / 1365.33),
            };
          }),
        }
      : {}),
  };
}

/** The bytes of a picture's data URL. */
const dataBytes = (src: string) =>
  Buffer.from(src.slice(src.indexOf(",") + 1), "base64");

/** How many steps of the pixels a drawing traced from a picture may keep before the chat hears of them. */
const STAIRS_WARNING = 3;

/**
 * A warning where the drawings traced from a picture still have the steps of its
 * pixels, as short bends back and forth of up to one and a half of its pixels, with
 * what helps; none where they are smooth.
 */
async function stairsWarning(
  workspace: Workspace,
  picture: DrawObject & { kind: "image" },
  ids: readonly string[],
): Promise<string | undefined> {
  const own = pictureSize(dataBytes(picture.original ?? picture.src));
  // A pixel of the picture in mm; a picture that can't be read, as fine as a drawing.
  const pixel = own
    ? Math.max(picture.width / own.width, picture.height / own.height)
    : 0.1;
  const document = workspace.history.document;
  const drawings = ids.flatMap((id) => {
    const drawing = document.objects[id];
    return drawing?.kind === "path" ? [drawing] : [];
  });
  // In the thread of the work: for a photo traced in colours, half a second.
  const steps = await (workspace.work ?? inlineWork).run("stairs", {
    drawings,
    longest: 1.5 * pixel,
  });
  const shapes = drawings.reduce((sum, { d }) => sum + drawnSize(d).shapes, 0);
  const warnings = [
    ...(steps >= STAIRS_WARNING
      ? [
          `The drawing still has ${steps} steps of the pixels of ${picture.name}, a pixel being ${Math.round(pixel * 100) / 100} mm: smooth_path on it smooths them, or a picture with more pixels traces finer.`,
        ]
      : []),
    ...(shapes > MANY_SHAPES
      ? [
          `The drawing has ${shapes} shapes, which the machine makes one after the other, as of a photo or a grainy scan: undo it and leave the small ones out with specks, such as 0.5 mm², have the picture prepared as line-art or silhouette, or engrave the picture itself with engrave_picture.`,
        ]
      : []),
  ];
  return warnings.length > 0 ? warnings.join(" ") : undefined;
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** An outline of the bed as a short view: its number from 1, box and area in mm, and outline to 0.5 mm. */
function shapeSummary(shape: BedShape, index: number) {
  const outline = shape[0] as BedPoint[];
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    number: index + 1,
    box: {
      x: tenth(left),
      y: tenth(top),
      width: tenth(Math.max(...xs) - left),
      height: tenth(Math.max(...ys) - top),
    },
    area: Math.round(zoneArea(shape)),
    holes: shape.length - 1,
    outline: simplified([...outline, outline[0] as BedPoint], 0.5)
      .slice(0, -1)
      .map(([x, y]) => [tenth(x), tenth(y)]),
  };
}

/**
 * The bed of a document as a short view: its photo, whether the canvas shows it and
 * what was found on it, as the toggles of the status bar, and whether the project
 * keeps it, its zone, the pieces of material found on the photo, and the holders,
 * each whether an area kept free covers it.
 */
function bedSummary(
  workspace: Workspace,
  document: Document = workspace.history.document,
) {
  // In mm on the canvas, as the objects are, under the plate that the photo lies under.
  const bed = canvasBed(document);
  const photo = bed?.photo;
  const open = freeHolders(document);
  const view = workspace.bedView?.get() ?? BED_SHOWN;
  return {
    photo: photo
      ? {
          camera: photo.camera,
          taken: photo.taken,
          thickness: photo.thickness,
          x: photo.x,
          y: photo.y,
          width: photo.width,
          height: photo.height,
        }
      : null,
    // What the canvas shows, as the toggles of the status bar: only what there is.
    shown: photo !== undefined && view.photo,
    found: bedFound(bed) && view.found,
    kept: bed?.kept ?? false,
    plate: bedPlate(document) + 1,
    // Straight within half a mm, as the pieces: the steps of the pixels of a zone found
    // on a photo made its outlines 56 kB of an answer.
    zone: bed?.zone
      ? {
          area: Math.round(zoneArea(bed.zone)),
          outlines: bed.zone.map((loop) =>
            simplified([...loop, loop[0] as BedPoint], 0.5)
              .slice(0, -1)
              .map(([x, y]) => [tenth(x), tenth(y)]),
          ),
        }
      : null,
    // Each piece also with the angle that it lies at, which place_on_material turns by.
    pieces: (bed?.pieces ?? []).map((piece, index) => ({
      ...shapeSummary(piece, index),
      // Only where the photo guesses a stretch of its edge, as capture_bed said.
      ...(bed && unsurePieces(bed).has(index) ? { sure: false } : {}),
      angle: tenth(leastBox(piece[0] as BedPoint[]).angle),
    })),
    holders: (bed?.holders ?? []).map((holder, index) => ({
      ...shapeSummary(holder, index),
      keptFree: !open.includes(index + 1),
    })),
  };
}

/**
 * The bed in short, as set_bed_photo answers: the photo, what the canvas shows, whether
 * the project keeps it and its plate, and how much was found, without the outlines,
 * which read_bed gives; with them, the answer of a toggle took 55 kB.
 */
function bedBrief(workspace: Workspace) {
  const { photo, shown, found, kept, plate, zone, pieces, holders } =
    bedSummary(workspace);
  return {
    photo,
    shown,
    found,
    kept,
    plate,
    zone: zone ? { area: zone.area, outlines: zone.outlines.length } : null,
    pieces: pieces.length,
    holders: holders.length,
    keptFree: holders.filter((holder) => holder.keptFree).length,
    outlines:
      "read_bed gives the outlines of the zone, the pieces and the holders",
  };
}

/**
 * Refuses a job for xTool Studio while a holder that the photo of the bed found, such as
 * a clamp, is not kept free, or a part lies on an area kept free or nearer to it than the
 * gap: the user had to point at parts on the clamps and at the edge of the board time and
 * again, as the agent never kept the holders free.
 */
async function noPartsOnHolders(workspace: Workspace): Promise<void> {
  const document = workspace.history.document;
  const open = freeHolders(document);
  if (open.length > 0) {
    throw new DocumentError(
      `The photo of the bed found holders that hold the material down, such as clamps, which no area keeps free: ${open.map((number) => `holder ${number}`).join(", ")}. Keep them free with reserve_area and holders: true first, then check_document names each part on one or nearer to it than the gap; move those, as nest_objects does, which lays no part there. Where the user says that a holder is gone, keep it free all the same or make its area a plain helper with update_object and reserved: false.`,
    );
  }
  // Without an area kept free, no part lies on one: the whole check, seconds for a
  // large drawing, has nothing to find.
  if (!Object.values(document.objects).some(isReserved)) {
    return;
  }
  const check = await (workspace.work ?? inlineWork).run("check", {
    document: leanDocument(document),
    machines: workspace.machines?.() ?? [],
    gap: undefined,
    accepted: false,
  });
  const on = check.findings.filter((finding) => finding.kind === "reserved");
  if (on.length > 0) {
    // The parts, not the areas that they lie on.
    const names = on
      .flatMap((finding) => finding.ids)
      .map((id) => document.objects[id] as DrawObject)
      .filter((object) => object.helper !== true)
      .map((object) => object.name);
    throw new DocumentError(
      `Parts lie on an area kept free, such as a clamp, or nearer to it than ${check.gap} mm: ${[...new Set(names)].join(", ")}. Move them off first, as nest_objects does, and check_document again; where the user says it is right so, acknowledge_findings lets it stand.`,
    );
  }
}

/** Why vinyl never goes under a laser, and what to do instead. */
const NO_VINYL =
  "it is PVC, which gives off chlorine. Move it to a plate of the C1, or make its plate one (set_plate_machine with machine c1), and tell the user why.";

/**
 * Refuses a job of a laser that would cut vinyl, which the check calls an error that
 * nobody lets stand: these objects, on a machine by its id.
 */
function noVinylOnLaser(
  document: Document,
  ids: readonly string[],
  machine: string | undefined,
): void {
  const vinyl = isLaserMachine(machine)
    ? ids.filter((id) => {
        const layer = layerHolding(document, id);
        const object = document.objects[id] as DrawObject;
        return (
          layer.visible &&
          cutsVinyl(layer) &&
          object.helper !== true &&
          (object.process ?? layer.process) !== "none"
        );
      })
    : [];
  if (vinyl.length > 0) {
    throw new DocumentError(
      `A laser would cut the vinyl ${namesOf(document, vinyl)}, so nothing was opened: ${NO_VINYL}`,
    );
  }
}

/**
 * Refuses a build or a view of the model while layers that the agent hid itself hold
 * what the laser makes: the agent hid the engraved pictures for clearer views, and the
 * user got pictures of the model without them.
 */
function noLayersHiddenForViews(workspace: Workspace): void {
  const hidden = hiddenByAgent(
    workspace.history.document,
    workspace.history.steps,
  );
  if (hidden.length > 0) {
    throw new DocumentError(
      `You hid the layers ${hidden.map((layer) => `${layer.name} (${layer.id})`).join(", ")} yourself, so the model and its pictures would lack what they engrave, as the laser's job would: the user wants the engravings and pictures on the 3D model, in its views and in a guide. Show them again with update_layer first; never hide a layer for the model or its views. Only where the user asked in so many words for views without the engravings, give show_3d their words in bare: the view leaves them out, and the design stays as it is.`,
    );
  }
}

/** Refuses a step that a thread worked out from a design that the user changed meanwhile. */
function sameDesign(
  workspace: Workspace,
  document: Document,
  meanwhile: string,
): void {
  if (workspace.history.document !== document) {
    throw new DocumentError(
      `The design changed while ${meanwhile}, so nothing changed: call it again.`,
    );
  }
}

/** What a model lacks of the whole piece: the parts that lie nowhere yet, and those that should move and don't. */
function modelGaps(workspace: Workspace): {
  readonly missing: readonly BuildProblem[];
  readonly moving: readonly BuildProblem[];
} {
  const document = workspace.history.document;
  const parts = solidParts(document);
  const thickness = buildThickness(document, libraryOf(workspace));
  return {
    missing: unplacedParts(document, parts),
    moving:
      document.assembly && thickness !== null
        ? moveProblems(
            buildParts(parts, document.assembly, thickness),
            thickness,
            document.assembly.joints ?? {},
          )
        : [],
  };
}

/**
 * Refuses a view of the model or a guide of it while parts that the laser cuts are
 * neither placed nor left out with why, once any part is placed, or while parts that
 * move have no joint that moves them all the way: the agent went on showing the model
 * and making its guide without the hook glued in the lid, the spacer of a panel and the
 * grips of a lock, past the check that named them, and with a hinge for the lid alone,
 * while the wheels of the lock and its slide stood still.
 */
function noModelGaps(workspace: Workspace, what: string): void {
  const { missing, moving } = modelGaps(workspace);
  if (missing.length + moving.length > 0) {
    throw new DocumentError(
      [
        `${what} waits until the model is the whole piece and moves as it does:`,
        ...[...missing, ...moving].map((problem) =>
          problemText(problem, textOf("en")),
        ),
        ...(missing.length > 0
          ? [
              "Place each part with place_parts, a part glued on another with on, such as a hook in a lid, a spacer behind a panel or the grip of a slide; leave out with leave_out and why only what doesn't belong in the finished piece, such as a test cut or a spare.",
            ]
          : []),
        ...(moving.length > 0
          ? [
              "The user wants everything that moves to move in 3D, all the way: give each part that moves a joint with set_joints, a hinge along the axis of its round hole, all round for a wheel or a disc, and a slide along its slot as far as it goes; glue with on what holds fast, such as a wheel and a lock disc on their axle.",
            ]
          : []),
      ].join(" "),
    );
  }
}

/**
 * The problems of the check that mean a model lacks what the user makes: parts left out,
 * and the back of a part not given. A layer that the user hid stays out of the laser's
 * job, and the model rightly without it; one that the agent hid takes no view at all.
 */
const LACKING: ReadonlySet<BuildProblem["kind"]> = new Set([
  "parts-missing",
  "loose-back",
]);

/** The problems of the build behind each view of show_3d, by its still. */
const viewChecks = new Map<string, readonly BuildProblem[]>();

/**
 * The problems of the last build of each SolidCraft, which a view without a new build
 * shows, and the document that it built.
 */
const lastChecks = new WeakMap<
  object,
  { readonly document: Document; readonly problems: readonly BuildProblem[] }
>();

/** The problems of a check as texts in English, which the agent reads. */
function englishProblems(problems: readonly BuildProblem[]): string[] {
  return problems.map((problem) => problemText(problem, textOf("en")));
}

/**
 * What build_in_solidcraft answers once SolidCraft built the design: how many parts, the
 * file, the refused parts and the problems of the check, with the picture of the model.
 */
async function builtAnswer(
  solid: NonNullable<Workspace["solidcraft"]>,
  document: Document,
): Promise<unknown> {
  const built = await solid.build(document);
  lastChecks.set(solid, { document, problems: built.problems });
  const text = JSON.stringify({
    parts: built.parts,
    rebuilt: built.rebuilt,
    kept: built.kept,
    incremental: built.incremental,
    summary: buildSummary(built, textOf("en")),
    thickness: built.thickness,
    assembled: built.assembled,
    file: built.file,
    refused: built.refused,
    problems: englishProblems(built.problems),
  });
  return built.picture
    ? { image: built.picture, type: "image/jpeg", text }
    : JSON.parse(text);
}

/** The problems of a check that mean the model lacks what the user makes, as texts. */
function lackingTexts(problems: readonly BuildProblem[]): string[] {
  return problems
    .filter((problem) => LACKING.has(problem.kind))
    .map((problem) => problemText(problem, textOf("en")));
}

const MEND_LACKING =
  "place_parts places each missing part, on the part that it is glued on, or leaves out with why what doesn't belong in the finished piece, such as a test cut or a spare; update_layer shows a hidden layer again; place_parts gives a part the back that the check names.";

/**
 * Refuses a view of the model that the last build showed lacking what the user makes,
 * while the design is still the one built: the agent took nine pictures of a model
 * whose back lacked its picture, which the guide then refused one by one.
 */
function noKnownLack(solidcraft: object, document: Document): void {
  const last = lastChecks.get(solidcraft);
  const lacking =
    last?.document === document ? lackingTexts(last.problems) : [];
  if (lacking.length > 0) {
    throw new DocumentError(
      `The last build of this design lacks what the user makes, as its check says: ${lacking.join(" ")} A view of it can't go into a guide, and the user wants the model whole. Mend it first: ${MEND_LACKING} Then build again, or take the view, which builds anew.`,
    );
  }
}

/**
 * Refuses a guide whose 3D pictures show a model that lacks what the user makes, as the
 * check of their build says: parts that the laser cuts but the model leaves out, such
 * as a hook glued in the lid, hidden layers, or the picture on a lid's outside.
 */
function noLackingViews(pictures: readonly (string | undefined)[]): void {
  const stale = [
    ...new Set(
      pictures.filter(
        (picture): picture is string =>
          picture !== undefined &&
          lackingTexts(viewChecks.get(picture) ?? []).length > 0,
      ),
    ),
  ];
  const lacking = [
    ...new Set(
      stale.flatMap((picture) =>
        lackingTexts(viewChecks.get(picture) as readonly BuildProblem[]),
      ),
    ),
  ];
  if (lacking.length > 0) {
    throw new DocumentError(
      `The 3D pictures of the guide show a model that lacks what the user makes, as the check of its build says: ${lacking.join(" ")} Mend it first: ${MEND_LACKING} Then take these pictures anew with show_3d: ${stale.join(", ")}.`,
    );
  }
}

/**
 * Why a WebP of the chat is no picture to work with: the window makes each one that
 * comes in a PNG or a JPEG, and this one it couldn't read.
 */
const UNREAD_WEBP =
  "This WebP stayed a WebP: the window of Promptline makes each WebP that comes in a PNG or a JPEG, but couldn't read this one, as it was closed or busy, or the WebP is broken or has more than 40 megapixels. Ask the user to send it again, or as a PNG or a JPEG.";

/**
 * Puts a picture of the chat in place of a picture of the drawing, as replace_picture
 * does, for the tools that make the new one themselves, such as sticker_from_picture.
 */
async function replacePicture(
  workspace: Workspace,
  id: string,
  file: string,
): Promise<{ id: string; width: number; height: number; engraved?: string }> {
  const document = workspace.history.document;
  const picture = document.objects[objectId(document, id)] as DrawObject;
  if (picture.kind !== "image") {
    throw new DocumentError(
      `${picture.name} is no picture; only a picture is replaced.`,
    );
  }
  if (picture.clip) {
    throw new DocumentError(
      `${picture.name} is cut to the outline of ${picture.clip}: put the new picture on with put_picture_on_part, part ${picture.clip}, which lays it over the part and cuts it to the outline again.`,
    );
  }
  const next = chatPicture(workspace, file);
  const natural = pictureMm(pictureSize(next.bytes) as PictureSize);
  const height = (picture.width * natural.height) / natural.width;
  // The new picture as it came: the engraving of the old one would stay otherwise.
  const replace: Extract<Operation, { type: "update-object" }> = {
    type: "update-object",
    id: picture.id,
    patch: {
      src: next.url,
      height,
      original: undefined,
      raster: undefined,
    },
  };
  const engraving = picture.raster
    ? await engravedAnew(workspace, document, replace, picture.raster)
    : [];
  stillAsRead(workspace, document, [picture.id]);
  step(workspace, `Replace the picture of ${picture.name}`, [
    replace,
    ...engraving,
  ]);
  return {
    id: picture.id,
    width: picture.width,
    height,
    ...(picture.raster ? { engraved: picture.raster.mode } : {}),
  };
}

/** The input of a tool of pictures for the user's words that name a picture not chosen. */
const saidPicture = z
  .string()
  .min(4)
  .max(300)
  .optional()
  .describe(
    'Only where the user named this picture in the chat without choosing it with Use This One, or told you to choose, such as "take the second one" or "nimm das beste": the words of that ask, as the user wrote them. Never on your own',
  );

/** The input of a tool that takes several pictures of the chat, for the user's words that name those not chosen. */
const saidPictures = z
  .string()
  .min(4)
  .max(300)
  .optional()
  .describe(
    'Only where the user named these pictures in the chat without choosing them with Use This One, or told you to choose, such as "take the second one for the cover": the words of that ask, as the user wrote them. Never on your own',
  );

/**
 * Refuses a picture that a slideshow of the chat shows and the user didn't choose with
 * "Use This One", unless the user named it, in words that the chat has: the user
 * chooses of new pictures, not the agent (K4). Every tool that puts a picture of the
 * chat on the drawing, in a guide or into the style of the project asks it.
 */
function noUnchosenPicture(
  workspace: Workspace,
  file: string,
  said: string | undefined,
): void {
  noUnchosenPictures(workspace, [file], said);
}

/** As noUnchosenPicture, for each of several pictures, all of them named at once. */
function noUnchosenPictures(
  workspace: Workspace,
  files: readonly (string | undefined)[],
  said: string | undefined,
): void {
  const unchosen = [
    ...new Set(
      files.filter(
        (file): file is string =>
          file !== undefined && workspace.chosen?.(file) === false,
      ),
    ),
  ];
  if (unchosen.length === 0) {
    return;
  }
  if (said !== undefined && workspace.said?.(said)) {
    return;
  }
  const one = unchosen.length === 1;
  const these = one
    ? "this picture"
    : `these pictures (${unchosen.join(", ")})`;
  throw new DocumentError(
    said === undefined
      ? `The user hasn't chosen ${these}: the slideshow of the chat shows the new pictures, and the user takes one with Use This One, which comes to you as the next message with its file. End the turn and wait for that choice. Only where the user named ${one ? "this picture" : "them"} or told you to choose, give those words of the chat as said.`
      : `The user didn't write "${said}" in the chat. Give the user's own words that name ${these}, or end the turn and wait for the choice with Use This One.`,
  );
}

/** A picture of the chat as a data URL, read by the attachments of the workspace. */
function chatPicture(
  workspace: Workspace,
  file: string,
): {
  bytes: Uint8Array;
  type: "png" | "jpeg";
  url: string;
} {
  if (!workspace.attachment) {
    throw new DocumentError(
      "This client can place no pictures: only the chat of Promptline sends them.",
    );
  }
  const bytes = workspace.attachment(file);
  if (bytes.length > MAX_PICTURE) {
    throw new DocumentError(
      `The picture has ${Math.round(bytes.length / 1024 / 1024)} MB, more than 20 MB.`,
    );
  }
  const size = pictureSize(bytes);
  if (!size) {
    throw new DocumentError(
      isPdf(bytes)
        ? "Only a PNG, a JPEG or a WebP can be placed as a picture: place a PDF as vectors with import_pdf."
        : isWebp(bytes)
          ? UNREAD_WEBP
          : "Only a PNG, a JPEG or a WebP can be placed.",
    );
  }
  return {
    bytes,
    type: size.type,
    url: `data:image/${size.type};base64,${Buffer.from(bytes).toString("base64")}`,
  };
}

/** What the tools say for a refusal of the steps of a guide. */
function guideRefusalText(refusal: GuideRefusal): string {
  switch (refusal.kind) {
    case "letters":
      return `The steps name parts that the guide hasn't: ${refusal.letters.join(", ")}; its parts are ${refusal.known.join(", ") || "none"}.`;
    case "bare":
      return `Step ${refusal.steps.join(", ")} has no picture, and the user wants one or more in every step: give it a view, the 3D picture of the parts so far that the guide draws, with the new parts of the step as focus, or a photo or a generated picture of the chat.`;
    case "borrowed":
      return `Step ${refusal.steps.join(", ")} shows only pictures that other steps show too, and the user wants a picture of each step itself: give it a view of the model as it stands at the step, with the new parts of the step as focus, or a photo of the chat that shows the step; two steps with the same view show the same picture.`;
  }
}

/**
 * Why the parts of a guide don't match the letters that label_parts scored on them: each
 * part with its letter and the guide's, and what mends it.
 */
function letterMismatchText(
  mismatches: readonly LetterMismatch[],
  asked: boolean,
): string {
  const each = mismatches
    .map(
      ({ part, engraved, guide }) =>
        `${part.name} (${part.id}) carries ${engraved}, ${guide === null ? "which no part of the guide names" : `the guide gives it ${guide}`}`,
    )
    .join("; ");
  return `The letters scored on the parts aren't those of the guide: ${each}. ${
    asked
      ? "Give the parts in the order of their letters, or score the guide's letters with label_parts, these parts as its guide."
      : "Score them anew with label_parts, which takes the letters in the order of place_parts, or give the parts as their letters have them."
  }`;
}

/**
 * A picture of the chat for a guide by its path, kept in `pictures` under its name,
 * which is by what it shows; its name.
 */
function guidePictureIn(
  workspace: Workspace,
  file: string,
  pictures: Map<string, Uint8Array>,
): string {
  const picture = chatPicture(workspace, file);
  const name = guidePictureName(picture.bytes, picture.type);
  pictures.set(name, picture.bytes);
  return name;
}

/** A text of a guide changed: as it was where none is given, gone where it is empty. */
function cleared(
  was: string | undefined,
  given: string | undefined,
): string | undefined {
  return given === undefined ? was : given || undefined;
}

/**
 * The pictures that a guide shows, by their names: the new ones of the chat, and the
 * others from the guide that it was made from; a DocumentError where those are gone.
 */
function keptPictures(
  source: GuideSource,
  fresh: ReadonlyMap<string, Uint8Array>,
  from: ReadGuide,
): Map<string, Uint8Array> {
  return new Map(
    guidePictureNames(source).map((name) => {
      const bytes = fresh.get(name) ?? from.picture(name);
      if (!bytes) {
        throw new DocumentError(
          "The pictures of the guide are gone with its files, as after Promptline started again: give each step pictures of the chat anew, or make the guide anew with make_assembly_guide.",
        );
      }
      return [name, bytes] as const;
    }),
  );
}

/** The name and the bytes of a file that the user sent with a message of the chat, of 20 MB at most. */
function chatFile(
  workspace: Workspace,
  file: string,
): { name: string; bytes: Uint8Array } {
  if (!workspace.attachment) {
    throw new DocumentError(
      "This client can place no files: only the chat of Promptline sends them.",
    );
  }
  const name = file.split(/[\\/]/).pop() as string;
  const bytes = workspace.attachment(file);
  if (bytes.length > MAX_PICTURE) {
    throw new DocumentError(
      `${name} has ${Math.round(bytes.length / 1024 / 1024)} MB, more than 20 MB.`,
    );
  }
  return { name, bytes };
}

/** The markup of an SVG file that the user sent with a message of the chat; a PDF goes to import_pdf. */
function chatSvg(workspace: Workspace, file: string): SvgFile {
  const { name, bytes } = chatFile(workspace, file);
  if (PDF_FILE.test(name)) {
    throw new DocumentError(
      `${name} is a PDF: place it with import_pdf, which reads its paths as vectors, true to size.`,
    );
  }
  return { name, markup: Buffer.from(bytes).toString("utf8") };
}

/** The nestings of the workspace, or of the tool alone, which shows each way that it tries. */
function nestingOf(workspace: Workspace): Nesting {
  return workspace.nesting ?? new Nesting(() => inProcessThread(25, 0));
}

/** A number to a hundredth, as an answer says it. */
const hundredth = (value: number) => Math.round(value * 100) / 100;

/** Why make_inlay makes no inlay, as the chat says it. */
const INLAY_REFUSED: Record<InlayRefusal, string> = {
  shapes:
    "None of the objects is a shape that an inlay is made of: a rectangle, an ellipse, a path closed all round or a text of a font with outlines, not one that is a pocket or an insert already.",
  variants:
    "The drawing has variants, whose drafts lie where the plate of the inserts would: pick one with pick_variant first.",
  plates:
    "The drawing takes the most plates already, so the inserts have none.",
  thin: "Nothing is left of the shapes once their kerf is made up for: they are too thin for a pocket.",
};

/** The largest picture that an agent places, as the import takes it. */
export const MAX_PICTURE = 20 * 1024 * 1024;

/** A result of a tool that is a picture, which the server gives the agent as an image. */
export interface ToolImage {
  readonly image: Uint8Array;
  readonly text: string;
  /** Its type, a PNG unless it says. */
  readonly type?: "image/png" | "image/jpeg";
  /** More pictures after it, such as the others of a job of generate_pictures. */
  readonly more?: readonly {
    readonly image: Uint8Array;
    readonly type?: "image/png" | "image/jpeg";
  }[];
  /**
   * The files of the chat that the pictures are, where they are some already, such as
   * new ones of generate_pictures; else the server keeps them as files of the chat.
   */
  readonly files?: readonly string[];
}

/** The user's X1, as the tools use it: its photos of the bed, and the test cross. */
export interface BedLaser {
  status(): LaserStatus;
  capture(
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<Capture>;
  /**
   * A photo with the height of its material, measured once `ask` lets the head move:
   * at the point aimed at, in mm on the plate, where it lies well on the material.
   * `ask` sees the photo first, straight at the height given.
   */
  captureMeasured(
    thickness: number,
    ask: (first: Capture) => Promise<boolean>,
    height?: number,
    aim?: BedPoint | null,
  ): Promise<MeasuredCapture>;
  /** The heights that the red dot measures at points of the bed, in mm. */
  measureHeights(points: readonly BedPoint[]): Promise<number[]>;
  /** The overview camera's last photo, taken at a time, made straight again at a height. */
  straightAgain(taken: string, height: number): Promise<Capture | null>;
  /**
   * A detail photo of an area by the close camera, once `ask` lets the head move, made
   * straight at a height that the red dot measured, else for the thickness.
   */
  captureMosaic(
    area: Area | null,
    thickness: number,
    ask: (plan: MosaicPlan) => Promise<boolean>,
    progress?: (done: number, of: number, so?: BedPhoto) => void,
    height?: number,
  ): Promise<MosaicResult>;
  alignCamera(thickness: number): Promise<Alignment>;
  /**
   * Close photos of the alignment marks of a print at points of the bed, once `ask`
   * lets the head move; without it, align_to_marks counts the overview photo alone.
   */
  captureMarks?(
    points: readonly BedPoint[],
    thickness: number,
    ask: (move: HeadMove) => Promise<boolean>,
    progress?: (done: number, of: number) => void,
    height?: number,
  ): Promise<MarkShots>;
}

/** The user's C1, as the tools use it: its last scan of the mat. */
export interface BedCutter {
  status(): LaserStatus;
  lastScan(): Promise<MatScan>;
  /** A new scan of the mat once `confirm` agreed, else null; its steps go to `progress`. */
  scan(
    confirm: () => Promise<boolean>,
    progress: (progress: ScanProgress) => void,
  ): Promise<MatScan | null>;
  /** The pixels of a picture that a data URL holds, such as the scan under the drawing. */
  picture(src: string): Rgba | null;
}

/** The O1 as the tools reach it: its status, and the last scan of its board that xTool Studio keeps. */
export interface BedPrinter {
  status(): LaserStatus;
  /** The newest scan of the board, its blanks shown to `look` as they are found. */
  lastScan(look?: BlankLook): Promise<BoardScan>;
  /** A new scan of the board once `confirm` agreed for it, else null; its steps go to `progress`. */
  scanBoard(
    confirm: (board: O1Board) => Promise<boolean>,
    progress: (progress: ScanProgress) => void,
    look?: BlankLook,
  ): Promise<BoardScan | null>;
  /** The blanks on a scan found exactly, in the thread of the work, each stage as it is done. */
  blanks?: BlankSearcher | undefined;
  /** The pixels of a picture that a data URL holds, such as the scan under the drawing. */
  picture?: ((src: string) => Rgba | null) | undefined;
}

export { AGENT_PIXELS };

/**
 * What `count` pictures of the picture model chosen now will cost, in US dollars, as
 * the answer of generate_pictures says it; nothing where the plan of the user pays or
 * the provider prices no picture.
 */
function estimated(workspace: Workspace, count: number): { estimate?: number } {
  const model = workspace.pictureModel?.();
  const estimate = model ? estimateOf(model, count) : undefined;
  return estimate === undefined ? {} : { estimate };
}

/**
 * Pictures of the chat, small, after the answer of a tool, so that the agent sees them
 * without reading their files, which may lie outside its folder; the answer alone
 * where the client makes no previews or none of the files can be read.
 */
function previewed(
  workspace: Workspace,
  files: readonly string[],
  said: object,
): ToolImage | object {
  const { attachment, preview } = workspace;
  const images =
    attachment && preview
      ? files.flatMap((file) => {
          try {
            const small = preview(attachment(file));
            return small ? [{ image: small, type: "image/jpeg" as const }] : [];
          } catch {
            return [];
          }
        })
      : [];
  const [first, ...more] = images;
  return first
    ? {
        ...first,
        ...(more.length > 0 ? { more } : {}),
        files,
        text: JSON.stringify(said),
      }
    : said;
}

/** Whether a result of a tool is a picture. */
export function isToolImage(result: unknown): result is ToolImage {
  return (
    typeof result === "object" &&
    result !== null &&
    (result as { image?: unknown }).image instanceof Uint8Array
  );
}

/** The most holes of a part whose boxes list_parts gives. */
const LISTED_HOLES = 24;

/**
 * How many parts list_parts lists at a time: a drawing of thousands of parts, 1.3 MB of
 * them at L, was more than an agent takes from a tool; offset lists the next ones.
 */
export const LISTED_PARTS = 150;

/** Up to how many placed parts place_parts gives all of them back, rather than those of the call. */
export const LISTED_PLACED = 30;

/** A value of the world in mm to a thousandth, as the boxes of list_parts give them. */
const thousandth = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * A placement of place_parts as list_parts gives it: its corner and that of its back to
 * a thousandth, where sums of the agent's had left the likes of -28.729999999999997.
 */
function placementEntry(placement: Placement): Placement {
  return {
    ...placement,
    at: placement.at.map(thousandth) as unknown as Placement["at"],
    ...(placement.back
      ? {
          back: {
            ...placement.back,
            at: placement.back.at.map(thousandth) as unknown as BackSide["at"],
          },
        }
      : {}),
  };
}

/**
 * The parts of a document as list_parts lists them, of one plate where it names one,
 * and the thickness that a build takes: each part with its id, its name where it isn't
 * the id, its plate, its box on the plate, its area, its holes with their boxes where it
 * has any, where place_parts placed it and why it left it out, where it did.
 */
function partEntries(
  workspace: Workspace,
  document: Document,
  plate: number | undefined,
) {
  const thickness = buildThickness(document, libraryOf(workspace));
  const placed = document.assembly?.parts ?? {};
  const left = document.assembly?.left ?? {};
  const round = (value: number) => Math.round(value * 100) / 100;
  const parts = solidParts(document)
    .filter((part) => plate === undefined || part.plate === plate - 1)
    .map((part) => {
      const placement = placed[part.id];
      // Each hole's box on the plate, and its middle in the world, half through the
      // material, where a hinge's axis goes through it.
      const holeBoxes = part.holeLines.slice(0, LISTED_HOLES).map((line) => {
        const xs = line.map((point) => point[0]);
        const ys = line.map((point) => point[1]);
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        const [width, height] = [Math.max(...xs) - x, Math.max(...ys) - y];
        return {
          x: round(x - plateLeft(document, part.plate)),
          y: round(y - plateTop(document, part.plate)),
          width: round(width),
          height: round(height),
          ...(placement
            ? {
                middle: worldPoint(
                  frameOf(placement),
                  [x + width / 2 - part.box.x, y + height / 2 - part.box.y],
                  thickOf(placement, thickness ?? 0) / 2,
                ).map(round),
              }
            : {}),
        };
      });
      return {
        id: part.id,
        ...(part.name === part.id ? {} : { name: part.name }),
        plate: part.plate + 1,
        x: round(part.box.x - plateLeft(document, part.plate)),
        y: round(part.box.y - plateTop(document, part.plate)),
        width: round(part.box.width),
        height: round(part.box.height),
        area: Math.round(part.area),
        holes: part.holes,
        ...(holeBoxes.length > 0 ? { holeBoxes } : {}),
        ...(placement
          ? {
              placed: {
                ...placementEntry(placement),
                box: worldBox(placement, part.box, thickness ?? 0),
              },
            }
          : {}),
        ...(left[part.id] === undefined ? {} : { left: left[part.id] }),
      };
    });
  return { thickness, parts };
}

/** Where a joint stands in a view of show_3d. */
const jointAt = z.object({
  joint: z.string().describe("The name of a joint of set_joints"),
  at: z
    .union([z.number(), z.enum(["min", "max"])])
    .describe("Degrees or mm, or min or max: as far as it goes either way"),
});

/** The most pictures of one call of render_3d, as many as the steps of a long guide. */
export const MAX_STILLS = 40;

/** The width of a picture of render_3d in pixels, its least and its most. */
export const STILL_PIXELS = 1600;
export const MIN_STILL_PIXELS = 480;
export const MAX_STILL_PIXELS = 2400;

/** A view of nothing but a pose, whose joints viewPoses reads by their names. */
const NO_VIEW: ViewAsk = {
  look: null,
  pose: {},
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
};

/** The model without the marks on its faces, for pictures that the user asked for without them. */
export function bareModel(model: SolidModel): SolidModel {
  return {
    ...model,
    parts: model.parts.map((part) => ({ ...part, front: null, back: null })),
  };
}

/**
 * The input of a 3D picture of the model, as render_3d takes each picture and a step of
 * a guide its view, with `parts` as the tool says what it is unless given.
 */
function stillShape(parts: string) {
  return z.object({
    parts: z
      .number()
      .int()
      .min(1)
      .max(MAX_ASSEMBLY_PARTS)
      .optional()
      .describe(parts),
    focus: z
      .array(z.number().int().min(1).max(MAX_ASSEMBLY_PARTS))
      .max(MAX_ASSEMBLY_PARTS)
      .optional()
      .describe(
        "The parts that the step adds, by their places from 1 in the order of place_parts, such as [3] or [5, 6], within parts",
      ),
    look: z
      .enum(LOOKS)
      .optional()
      .describe(
        "From where the camera looks; where it shows the focus best unless given, front-right without focus",
      ),
    pose: z
      .array(jointAt)
      .max(MAX_JOINTS)
      .optional()
      .describe("Where joints stand; 0 for the others"),
    apart: z
      .boolean()
      .optional()
      .describe("Whether the parts show apart, as an exploded view"),
    lift: z
      .boolean()
      .optional()
      .describe(
        "Whether the new parts show lifted out of their place with an arrow to it; true unless given",
      ),
  });
}

/** A 3D picture of the model, as render_3d and the view of a step of a guide ask for it. */
type StillInput = z.infer<ReturnType<typeof stillShape>>;

/** How often count_fits counts again where the drawing changes while it counts. */
const FIT_TRIES = 3;

/** The input of the words of the user that ask for 3D pictures without the marks on the parts. */
const bareWords = z
  .string()
  .min(8)
  .max(300)
  .optional()
  .describe(
    "Only where the user asked in so many words for pictures without the engravings and pictures on the parts: the words of that ask, as the user wrote them in the chat",
  );

/** 3D pictures planned, ready to draw: the model as they show it, the plan of each, and where they go. */
interface PlannedStills {
  readonly model: SolidModel;
  readonly plans: readonly StillPlan[];
  readonly stills: AskStills;
  readonly keep: (bytes: Uint8Array, type: string) => string;
}

/**
 * Runs a check of a tool that names every reason at once: the reason of a DocumentError
 * goes into `reasons`, and any other error stops the tool, as a disk that is gone.
 */
function checked(reasons: string[], test: () => void): void {
  try {
    test();
  } catch (error) {
    if (!(error instanceof DocumentError)) {
      throw error;
    }
    reasons.push(error.message);
  }
}

/**
 * The refusal of a tool for its reasons, each once: the reason alone, or all of them
 * numbered after `lead`, such as "The guide waits".
 */
function refusedFor(reasons: readonly string[], lead: string): DocumentError {
  const each = [...new Set(reasons)];
  return new DocumentError(
    each.length === 1
      ? (each[0] as string)
      : `${lead} for ${each.length} things, which all need mending before you call it again: ${each.map((reason, at) => `(${at + 1}) ${reason}`).join(" ")}`,
  );
}

/**
 * The model for 3D pictures by the checks of render_3d and render_product, each reason
 * at once: the window that draws them (`drawn`), the parts of the model, no layer that
 * the agent hid, the model whole and moving as the piece does (`what` says whose wait
 * that is), and `bare` only by the user's words; null without parts.
 */
function modelForPictures(
  workspace: Workspace,
  drawn: boolean,
  bare: string | undefined,
  what: string,
  document: Document = workspace.history.document,
  ordered: (order: readonly string[]) => readonly string[] = () => [],
): {
  readonly reasons: string[];
  readonly model: SolidModel | null;
  readonly order: readonly string[];
} {
  const reasons: string[] = [];
  if (!drawn) {
    reasons.push(
      "This client draws no 3D pictures: the window of Promptline does.",
    );
  }
  const model = solidModel(document, libraryOf(workspace));
  if (model.parts.length === 0) {
    reasons.push(
      "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
    );
    return { reasons, model: null, order: [] };
  }
  const order = stillOrder(
    model,
    Object.keys(workspace.history.document.assembly?.parts ?? {}),
  );
  reasons.push(...ordered(order));
  checked(reasons, () => noLayersHiddenForViews(workspace));
  checked(reasons, () => noModelGaps(workspace, what));
  if (bare !== undefined && !workspace.said?.(bare)) {
    reasons.push(
      `The user didn't write "${bare}" in the chat. Pictures show the engravings and pictures, as the user makes the piece, unless the user asks in so many words for pictures without them: leave them in.`,
    );
  }
  return { reasons, model, order };
}

/**
 * Plans 3D pictures of the model by the checks of render_3d, which a guide asks for the
 * views of its steps as well: the window that draws them, the parts of the model, each
 * focus within the parts shown, no layer that the agent hid, the model whole and moving
 * as the piece does (`what` says whose wait that is), and `bare` only by the user's
 * words. Each reason at once, the plans only without one; each picture with its label
 * for a refusal, such as "picture 2" or "step 3".
 */
function plannedStills(
  workspace: Workspace,
  pictures: readonly { readonly label: string; readonly still: StillInput }[],
  bare: string | undefined,
  what: string,
  // For the steps of a guide: with a close look at small new parts, and, `turn`, from
  // where they show best in place of a look that shows the parts by their edges alone;
  // with `settle`, a new part that nothing lets in shows in place rather than refuse, and
  // `follow` has the piece grow in another order than that of place_parts.
  guide: {
    readonly turn: boolean;
    readonly settle?: boolean;
    readonly follow?: readonly string[];
  } | null = null,
): {
  readonly reasons: string[];
  /** The pictures, counted from 0, that show from another side than the look asked for. */
  readonly turned: readonly number[];
  readonly planned: PlannedStills | null;
  /** The model and the order of its parts, which a guide checks its steps by; null without parts. */
  readonly model: SolidModel | null;
  readonly order: readonly string[];
} {
  const { stills, keep } = workspace;
  const document = workspace.history.document;
  // The engravings and scores burnt into the wood, as the piece shows them once it is
  // made, never in the colours of their layers, as render_product shows it.
  const {
    reasons,
    model,
    order: placed,
  } = modelForPictures(
    workspace,
    Boolean(stills && keep),
    bare,
    what,
    productDocument(document),
    (order) => {
      const beyond = pictures.flatMap(({ label, still }) =>
        (still.focus ?? [])
          .filter(
            (place) =>
              place > Math.min(still.parts ?? order.length, order.length),
          )
          .map((place) => `${label} names part ${place}`),
      );
      return beyond.length > 0
        ? [
            `The focus lies beyond the parts shown: ${beyond.join(", ")}, which it doesn't show. Give parts at least as many as the last part of focus; the model has ${order.length}.`,
          ]
        : [];
    },
  );
  const order = guide?.follow ?? placed;
  if (!model) {
    return { reasons, turned: [], planned: null, model, order };
  }
  let plans: StillPlan[] = [];
  const turned: number[] = [];
  checked(reasons, () => {
    const planOf = (still: StillInput, look: Look | null) =>
      stillPlan(model, order, {
        parts: still.parts ?? null,
        focus: still.focus ?? [],
        look,
        pose: viewPoses(document, {
          ...NO_VIEW,
          pose: Object.fromEntries(
            (still.pose ?? []).map((each) => [each.joint, each.at]),
          ),
        }).pose,
        apart: still.apart ?? false,
        lift: still.lift ?? true,
        detail: guide !== null,
      });
    plans = pictures.map(({ still }, at) => {
      const plan = planOf(still, still.look ?? null);
      const turns = guide?.turn === true && plan.edgeOn;
      if (turns) {
        turned.push(at);
      }
      const look = turns ? null : (still.look ?? null);
      return guide?.settle && plan.blocked.length > 0
        ? planOf({ ...still, lift: false }, look)
        : turns
          ? planOf(still, look)
          : plan;
    });
  });
  reasons.push(...blockedReasons(model, order, pictures, plans));
  return {
    reasons,
    turned,
    model,
    order,
    planned:
      stills && keep && reasons.length === 0
        ? {
            model: bare === undefined ? model : bareModel(model),
            plans,
            stills,
            keep,
          }
        : null,
  };
}

/**
 * Why pictures would lift a new part out through parts placed before it, as it goes in
 * only through them: each with the part, its place and those in its way, and how to put
 * it in before them, or to show it in place.
 */
function blockedReasons(
  model: SolidModel,
  order: readonly string[],
  pictures: readonly { readonly label: string }[],
  plans: readonly StillPlan[],
): string[] {
  const names = new Map(model.parts.map((part) => [part.id, part.name]));
  const places = new Map(order.map((id, at) => [id, at + 1]));
  const named = (id: string) => `${names.get(id)} (part ${places.get(id)})`;
  return plans.flatMap((plan, at) => {
    const label = (pictures[at] as { label: string }).label;
    // Before the first of them, as the plan lists them in their order, which puts it
    // before all of them and moves no other part.
    return plan.blocked.map(
      ({ part, by: [first, ...more] }) =>
        `${label.charAt(0).toUpperCase()}${label.slice(1)} would lift ${named(part)} out through ${[first as string, ...more].map(named).join(", ")}, placed before it, as nothing else lets it in: put it in before ${named(first as string)}, as place_parts with order ${JSON.stringify([part, first])} does, and give the views the new places, or show it in place with lift false.`,
    );
  });
}

/**
 * Draws the pictures planned in the window, each kept as a file of the chat, and what
 * each shows for the agent: its file, how many parts, the new ones and those that show
 * see-through by their names; a refusal that says why where the window drew none.
 */
async function drawnStills(
  planned: PlannedStills,
  width: number,
): Promise<{
  readonly pictures: readonly Uint8Array[];
  readonly sheet: Uint8Array;
  readonly files: readonly string[];
  readonly shown: readonly {
    readonly file: string;
    readonly parts: number;
    readonly new?: readonly string[];
    readonly seeThrough?: readonly string[];
  }[];
}> {
  const drawn = await planned.stills({
    model: planned.model,
    plans: planned.plans,
    width,
    height: Math.round((width * 3) / 4),
  });
  if ("unavailable" in drawn) {
    throw new DocumentError(
      `The 3D pictures weren't drawn: ${drawn.unavailable}.`,
    );
  }
  const names = new Map(
    planned.model.parts.map((part) => [part.id, part.name]),
  );
  const named = (ids: readonly string[]) =>
    ids.map((id) => names.get(id) as string);
  const files = drawn.pictures.map((bytes) =>
    planned.keep(bytes, "image/jpeg"),
  );
  return {
    pictures: drawn.pictures,
    sheet: drawn.sheet,
    files,
    shown: planned.plans.map((plan, at) => ({
      file: files[at] as string,
      parts: plan.shown.length,
      ...(plan.focus.length > 0 ? { new: named(plan.focus) } : {}),
      ...(plan.through.length > 0 ? { seeThrough: named(plan.through) } : {}),
    })),
  };
}

/** The pictures that drawnStills drew, kept, and what each shows. */
type DrawnStills = Awaited<ReturnType<typeof drawnStills>>;

/**
 * The answer of a guide whose steps have views: what it made, with the sheet of their
 * pictures for the agent to look at, each with whose it is, such as its step.
 */
function viewsSheet(
  made: Readonly<Record<string, unknown>>,
  drawn: DrawnStills,
  whose: readonly Readonly<Record<string, number | boolean | string>>[],
): ToolImage {
  const count = drawn.files.length;
  return {
    image: drawn.sheet,
    type: "image/jpeg",
    files: drawn.files,
    text: JSON.stringify({
      ...made,
      pictures: drawn.shown.map((shown, at) => ({ ...whose[at], ...shown })),
      note: `The sheet shows the ${count === 1 ? "picture of the view" : `${count} pictures of the views`} small, numbered in their order; each is in the guide, and its file a picture of the chat as well.`,
    }),
  };
}

/**
 * The view of a step of a guide as a picture of render_3d: unless it gives parts, the
 * parts placed up to the last part of its focus, in the order of place_parts, which is
 * the parts so far; all without focus.
 */
function guideStill(view: StillInput): StillInput {
  const last = Math.max(0, ...(view.focus ?? []));
  return { ...view, parts: view.parts ?? (last > 0 ? last : undefined) };
}

/** The name of the picture of a view of a guide before it is drawn: the same view, the same name. */
function viewName(view: StillInput): string {
  return `view:${JSON.stringify(view)}`;
}

/** The steps, counted from 1, with more pictures than a step of a guide has room for; a reason, or none. */
function crowdedSteps(
  steps: readonly { readonly pictures: readonly string[] }[],
): string[] {
  const crowded = steps.flatMap((step, at) =>
    step.pictures.length > GUIDE_LIMITS.pictures ? [at + 1] : [],
  );
  return crowded.length > 0
    ? [
        `Step ${crowded.join(", ")} has more than ${GUIDE_LIMITS.pictures} pictures with the picture of its view, which comes first: give it ${GUIDE_LIMITS.pictures - 1} pictures at most beside its view.`,
      ]
    : [];
}

/** Places in the order, counted from 1, as a short list, such as 22–25, 30. */
function placesText(places: readonly number[]): string {
  const sorted = [...new Set(places)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const place of sorted) {
    const last = runs.at(-1);
    if (last && place === last[1] + 1) {
      last[1] = place;
    } else {
      runs.push([place, place]);
    }
  }
  return runs
    .map(([first, end]) => (first === end ? `${first}` : `${first}–${end}`))
    .join(", ");
}

/**
 * Parts of the model by the parts of the guide that they are, each with its letter and
 * its places in the order, such as "Außenringe J (parts 26–29)"; parts of no part of
 * the guide by their own names.
 */
function guidePartsText(
  ids: readonly string[],
  order: readonly string[],
  model: SolidModel,
  letterOf: ReadonlyMap<string, string>,
  parts: readonly GuidePart[],
): string {
  const placeOf = new Map(order.map((id, at) => [id, at + 1]));
  const names = new Map<string, string>([
    ...model.parts.map((part): [string, string] => [part.id, part.name]),
    ...parts.map((part): [string, string] => [
      part.letter,
      `${part.name} ${part.letter}`,
    ]),
  ]);
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const key = letterOf.get(id) ?? id;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups]
    .map(([key, each]) => {
      const places = placesText(each.map((id) => placeOf.get(id) as number));
      return `${names.get(key)} (part${each.length === 1 ? "" : "s"} ${places})`;
    })
    .join(", ");
}

/** A step of a guide as its view tells it: its parts where it names none, how many of each it puts on, and what to hold. */
type ViewedStep = ToldStep;

/** The steps each in its chapter: that which it begins, else that of the step before it. */
function filledChapters(
  steps: readonly { readonly chapter?: string | undefined }[],
): { readonly chapter?: string }[] {
  let now: string | undefined;
  return steps.map(({ chapter }) => {
    now = chapter ?? now;
    return now === undefined ? {} : { chapter: now };
  });
}

/** The finished piece as a picture of a guide, for its cover: all its parts in their places. */
const PIECE_VIEW = { label: "the cover", still: {} } as const;

/**
 * The picture of the finished piece for the cover of a guide whose steps have no
 * views; undefined where no part is placed, the model isn't whole, or the window draws
 * none, as nobody asked for it.
 */
async function pieceDrawn(
  workspace: Workspace,
): Promise<Uint8Array | undefined> {
  const placed = workspace.history.document.assembly?.parts ?? {};
  if (Object.keys(placed).length === 0) {
    return undefined;
  }
  const { planned } = plannedStills(
    workspace,
    [PIECE_VIEW],
    undefined,
    "The guide",
  );
  try {
    return planned
      ? (await drawnStills(planned, STILL_PIXELS)).pictures[0]
      : undefined;
  } catch {
    return undefined;
  }
}

/** A guide brought to the design of now: what it is made of, its pictures, and what the update did. */
interface UpdatedGuide extends GuideUpdate {
  readonly source: GuideSource;
  readonly pictures: ReadonlyMap<string, Uint8Array>;
  readonly drawn: DrawnStills | null;
  /** Whose picture each of `drawn` is: its step counted from 1, the cover or a chapter. */
  readonly whose: readonly Readonly<
    Record<string, number | boolean | string>
  >[];
}

/**
 * A guide brought to the design of now, its words, tips and pictures of the chat as they
 * are: the list of its parts under their letters, its map of the plates, and the 3D
 * picture of each step, of the chapters and of the finished piece drawn anew, by the parts
 * that each showed, with how many each step puts on and what to hold. A DocumentError
 * where the window draws none or the model isn't whole, by the checks of
 * make_assembly_guide; what an update can't mend it tells: steps whose parts are gone, and
 * parts that are new.
 */
export async function updatedGuide(
  workspace: Workspace,
  read: ReadGuide,
): Promise<UpdatedGuide> {
  const { document } = workspace.history;
  const old = read.source;
  const parts = partsNow(document, old.parts);
  const letters = new Set(parts.map((part) => part.letter));
  const letterOf = partLettersOf(document, parts);
  const order = guideOrder(
    old.steps,
    stillOrder(
      solidModel(productDocument(document), libraryOf(workspace)),
      Object.keys(document.assembly?.parts ?? {}),
    ),
  );
  const joints = new Set(Object.keys(document.assembly?.joints ?? {}));
  const views = old.steps.flatMap((step, at) => {
    const view = drawnView(step);
    const still = view && viewAgain(view, order, joints);
    return still ? [{ at, label: `step ${at + 1}`, still }] : [];
  });
  const stillAt = new Map(views.map(({ at, still }) => [at, still]));
  // The piece as the last view of each chapter leaves it.
  const chapters = chaptersOf(old.steps).flatMap(({ title, from, to }) => {
    const last = views.findLast(({ at }) => at >= from && at <= to);
    return last && old.chapters?.some((each) => each.title === title)
      ? [
          {
            label: `the chapter ${title}`,
            title,
            still: { parts: last.still.parts },
          },
        ]
      : [];
  });
  const cover = old.piece === undefined ? [] : [PIECE_VIEW];
  const wanted = [...views, ...cover, ...chapters];
  const pictures = new Map<string, Uint8Array>();
  let drawn: DrawnStills | null = null;
  let told: readonly ViewedStep[] = [];
  if (wanted.length > 0) {
    const stills = plannedStills(workspace, wanted, undefined, "The guide", {
      turn: true,
      settle: true,
      follow: order,
    });
    if (!(stills.planned && stills.model)) {
      throw refusedFor(stills.reasons, "The guide waits");
    }
    told = viewedSteps(
      stills.model,
      stills.order,
      old.steps.map((_step, at) => ({ view: stillAt.get(at) })),
      parts,
      letterOf,
      old.language,
      "Step",
    ).steps;
    drawn = await drawnStills(stills.planned, STILL_PIXELS);
  }
  const names = (drawn?.pictures ?? []).map((bytes) => {
    const name = guidePictureName(bytes, "jpeg");
    pictures.set(name, bytes);
    return name;
  });
  const nameAt = new Map(
    views.map(({ at }, index) => [at, names[index] as string]),
  );
  const chapterNames = new Map(
    chapters.map(({ title }, at) => [
      title,
      names[views.length + cover.length + at] as string,
    ]),
  );
  // The step that turns a blank over shows its plate as it is now.
  const turns = new Map(
    (document.plateBacks ?? []).flatMap((back) => {
      const bytes = turnPicture(document, back);
      if (!bytes) {
        return [];
      }
      const name = guidePictureName(bytes, "png");
      pictures.set(name, bytes);
      return [[turnStepText(back, old.language).text, name] as const];
    }),
  );
  const steps = old.steps.map((step, at) => {
    const still = stillAt.get(at);
    const name = nameAt.get(at);
    const now = stepNow(
      step,
      letters,
      still && name !== undefined
        ? {
            view: keptView(still, order, name),
            told: told[at] as ViewedStep,
          }
        : null,
    );
    const turn = turns.get(step.text);
    return turn === undefined ? now : { ...now, pictures: [turn] };
  });
  const source: GuideSource = {
    ...old,
    ...(old.piece === undefined
      ? {}
      : { piece: names[views.length] as string }),
    design: guideDesign(document, parts),
    parts,
    plates: guidePlates(document, parts),
    ...(old.chapters
      ? {
          chapters: old.chapters.map(({ title, picture }) => ({
            title,
            picture: chapterNames.get(title) ?? picture,
          })),
        }
      : {}),
    steps,
  };
  return {
    source,
    pictures: keptPictures(source, pictures, read),
    drawn,
    whose: [
      ...views.map(({ at }) => ({ step: at + 1 })),
      ...cover.map(() => ({ cover: true })),
      ...chapters.map(({ title }) => ({ chapter: title })),
    ],
    ...updateLeaves(old, new Set(stillAt.keys()), letters),
    added: guideChanges(document, old).flatMap(({ letter, name }) =>
      letter === undefined ? [name] : [],
    ),
  };
}

/** What the agent hears of an update of a guide, each only where there is some. */
function updateText({ gone, kept, added }: GuideUpdate): string[] {
  return [
    ...(gone.length > 0
      ? [
          `The parts of step ${gone.join(", ")} are gone from the design, so ${gone.length === 1 ? "it keeps its" : "they keep their"} old picture: remove ${gone.length === 1 ? "it" : "them"}, or change the words, parts and view.`,
        ]
      : []),
    ...(kept.length > 0
      ? [
          `Step ${kept.join(", ")} keeps the picture of before, as the guide was made before Promptline kept what each shows: give each a view with its new parts as focus.`,
        ]
      : []),
    ...(added.length > 0
      ? [
          `New in the piece, without a letter and a step: ${added.join(", ")}. A guide has them once make_assembly_guide makes it anew.`,
        ]
      : []),
  ];
}

/** How many parts the first step of a guide that counts them puts on; undefined where none counts. */
function firstPieces(steps: readonly GuideStepSource[]): number | undefined {
  const counts = steps.find((step) => step.counts)?.counts;
  return counts && Object.values(counts).reduce((sum, count) => sum + count, 0);
}

/**
 * What the views of the steps of a guide tell of them, by the parts that each shows
 * new: the letters of its new parts where a step names none, how many of each it puts
 * on, and what to hold where a new part holds only once a part of a later step is on,
 * in the guide's language; and why the guide can't be made so: a step that names its
 * parts but not all that it puts on, and a part that nothing holds, also once all the
 * parts are on. A step without a view, or a view without a focus, tells nothing.
 */
function viewedSteps(
  model: SolidModel,
  order: readonly string[],
  steps: readonly {
    readonly parts?: readonly string[] | undefined;
    readonly view?: StillInput | undefined;
  }[],
  parts: readonly GuidePart[],
  letterOf: ReadonlyMap<string, string>,
  language: "en" | "de",
  label: string,
  // How many parts the first step of the guide puts on, which lie where one lays them;
  // those of the first of these views unless told.
  first?: number,
): {
  readonly reasons: string[];
  readonly steps: ViewedStep[];
  readonly views: (StepView | null)[];
} {
  const contact = contactOf(model);
  const named = (ids: readonly string[]) =>
    guidePartsText(ids, order, model, letterOf, parts);
  const reasons: string[] = [];
  const views = steps.map((step): StepView | null => {
    const still = step.view && guideStill(step.view);
    return still?.focus && still.focus.length > 0 && !still.apart
      ? {
          focus: still.focus,
          // As guideStill shows them: the parts up to the last of its focus, unless told.
          shown: still.parts as number,
          lifted: still.lift !== false,
        }
      : null;
  });
  // The parts that the pictures before a step show: one that shows its focus in place
  // looks again at those of them, as to check the bottom from the front.
  const before = new Set<string>();
  const laid =
    first ?? views.find((view) => view !== null)?.shown ?? order.length;
  const told = steps.map((step, at): ViewedStep => {
    const view = views[at];
    if (!view) {
      return {};
    }
    const ids = newParts(order, view).filter(
      (id) => view.lifted || !before.has(id),
    );
    for (const id of order.slice(0, view.shown)) {
      before.add(id);
    }
    if (ids.length === 0) {
      return {};
    }
    const letters = stepLetters(ids, letterOf);
    const unnamed = ids.filter(
      (id) =>
        step.parts !== undefined &&
        letterOf.has(id) &&
        !step.parts.includes(letterOf.get(id) as string),
    );
    if (unnamed.length > 0) {
      reasons.push(
        `${label} ${at + 1} puts on ${named(unnamed)} new, which its parts don't name: name them, or leave its parts out, and the guide takes them from its view.`,
      );
    }
    // The new parts that hold only once a later part is on, by the letter of that part.
    const holders = new Map<string, string[]>();
    // Of a view that looks again, only the parts that its step puts on.
    const groupsOf = unheldParts(order, view, laid, contact)
      .map(({ ids: found, by }) => ({
        loose: found.filter((id) => ids.includes(id)),
        by,
      }))
      .filter(({ loose }) => loose.length > 0);
    for (const { loose, by } of groupsOf) {
      const holder = by === null ? undefined : letterOf.get(by);
      if (by === null) {
        reasons.push(
          `${label} ${at + 1} puts on ${named(loose)}, which nothing holds, also once all the parts are on: place it where it touches what holds it, with place_parts.`,
        );
      } else if (holder !== undefined) {
        holders.set(holder, [
          ...(holders.get(holder) ?? []),
          ...loose.filter((id) => letterOf.has(id)),
        ]);
      }
    }
    const groups = [...holders]
      .filter(([, loose]) => loose.length > 0)
      .map(([by, loose]) => ({
        letters: [...new Set(loose.map((id) => letterOf.get(id) as string))],
        pieces: loose.length,
        by,
      }));
    return {
      ...(step.parts === undefined
        ? { parts: letters.map((each) => each.letter) }
        : {}),
      ...(letters.length > 0
        ? {
            counts: Object.fromEntries(
              letters.map((each) => [each.letter, each.count]),
            ),
          }
        : {}),
      ...(groups.length > 0
        ? { hold: holdNote(groups, textOf(language), language) }
        : {}),
    };
  });
  return { reasons, steps: told, views };
}

/**
 * Why the steps of a guide don't build the whole piece in the order of its pictures:
 * parts of the model that no part of the guide takes, parts that no step puts on,
 * where every step that names parts has a view that puts them on, and parts that a
 * picture shows in place before the step that puts them on.
 */
function guideGaps(
  model: SolidModel,
  order: readonly string[],
  views: readonly (StepView | null)[],
  steps: readonly {
    readonly parts: readonly string[];
    readonly viewed: boolean;
  }[],
  parts: readonly GuidePart[],
  letterOf: ReadonlyMap<string, string>,
): string[] {
  const named = (ids: readonly string[]) =>
    guidePartsText(ids, order, model, letterOf, parts);
  const { unput, again } = orderGaps(order, views);
  const allViewed =
    views.some((view) => view !== null) &&
    steps.every((step) => step.viewed || step.parts.length === 0);
  const unlettered = order.filter((id) => !letterOf.has(id));
  return [
    ...(unlettered.length > 0
      ? [
          `The parts of the guide leave out ${named(unlettered)}, which the model has: add each to a part of parts, or leave it out of the build with leave_out of place_parts, with why.`,
        ]
      : []),
    ...(allViewed && unput.length > 0
      ? [
          `No step puts on ${named(unput)}: give each a step whose view has it in focus, or add it to the focus of the step that puts it on, as the pictures show the parts in place up to the last of a focus; a copy of the piece that the guide shows once, as a plate cuts several, leave out with leave_out of place_parts.`,
        ]
      : []),
    ...again.map(
      ({ step, ids, before }) =>
        `Step ${step + 1} puts on ${named(ids)}, which the picture of step ${before + 1} shows in place already: put each part on in one step, the first that shows it, by the order of place_parts.`,
    ),
  ];
}

/**
 * The parts of a guide that no step takes, where its steps name parts at all, as a
 * reason; none else.
 */
function untakenParts(
  steps: readonly (readonly string[])[],
  parts: readonly GuidePart[],
): string[] {
  const taken = new Set(steps.flat());
  const untaken = parts.filter((part) => !taken.has(part.letter));
  return taken.size > 0 && untaken.length > 0
    ? [
        `No step takes ${untaken.map((part) => `${part.name} ${part.letter}`).join(", ")}: give each part a step that takes it, or leave it out of parts.`,
      ]
    : [];
}

/** Whether the model is the whole piece and moves as it does, as noModelGaps asks. */
function modelWhole(workspace: Workspace): boolean {
  try {
    noModelGaps(workspace, "The guide");
    return true;
  } catch {
    return false;
  }
}

/**
 * What the fit of the placed parts shows, as the check of a build would find it, without
 * one: nothing where nothing says how thick the material is.
 */
function wrongFits(
  document: Document,
  thickness: number | null,
): ReturnType<typeof culprits> {
  const { assembly } = document;
  const known = thickness ?? 0;
  return culprits(
    fitProblems(
      buildParts(solidParts(document), assembly, known),
      known,
      Object.keys(assembly?.parts ?? {}).length > 0 && thickness !== null,
      document,
    ),
  );
}

/**
 * Throws while parts of the model lie wrong, as the fit finds them without a build: a
 * finger or a stem inside another part, a part below the floor or touching none. The
 * pictures of a guide would show them so, and the piece wouldn't go together. Only for
 * a model that is whole, each of its parts placed, of the thickness of `model`.
 */
function noWrongFit(
  workspace: Workspace,
  model: SolidModel,
  what: string,
): void {
  const wrong = wrongFits(workspace.history.document, model.thickness).filter(
    (problem) =>
      problem.kind === "fit-inside" ||
      problem.kind === "below-floor" ||
      problem.kind === "floating",
  );
  if (wrong.length > 0) {
    throw new DocumentError(
      [
        `${what} waits while parts lie wrong, as its pictures would show them and the piece wouldn't go together:`,
        ...wrong.map((problem) => problemText(problem, textOf("en"))),
        "Place them right with place_parts, whose fit says the same without a build.",
      ].join(" "),
    );
  }
}

/** The input of render_product, which the command of the 3D view takes as well. */
const PRODUCT_INPUT = {
  title: z
    .string()
    .min(1)
    .max(MAX_VIEW_TITLE)
    .describe(
      "What the picture shows, in the user's language, such as the name of the piece; the file takes it as its name",
    ),
  motion: z
    .enum(PRODUCT_MOTIONS)
    .optional()
    .describe(
      "still: a picture, unless given; turntable: the camera goes once round the piece, as it turns on a turntable; assembly: the parts come in one after another, in the order of place_parts, each the way that it goes in, until the piece stands whole",
    ),
  format: z
    .enum(PRODUCT_FORMATS)
    .optional()
    .describe(
      `jpeg or png for a picture, gif, webm or mp4 for an animation (a video at ${VIDEO_FPS} frames a second, mp4 for Instagram); a JPEG unless given, a PNG on a clear background, a GIF for an animation`,
    ),
  background: z
    .enum(PRODUCT_BACKGROUNDS)
    .optional()
    .describe(
      "white (unless given), grey: light grey with a soft gradient, or transparent: clear, for a PNG alone, with the soft shadow kept",
    ),
  shape: z
    .enum(PRODUCT_SHAPES)
    .optional()
    .describe(
      "square (1:1, unless given), portrait (4:5, the tallest post of Instagram), landscape (3:2) or story (9:16, for a story or a reel)",
    ),
  pixels: z
    .number()
    .int()
    .min(MIN_PRODUCT_PIXELS)
    .max(MOST_PIXELS.picture)
    .optional()
    .describe(
      `The pixels of the longer side: a picture ${SHOWN_PIXELS.picture} unless given, ${MOST_PIXELS.picture} at most; a GIF ${SHOWN_PIXELS.gif}, ${MOST_PIXELS.gif} at most; a video ${SHOWN_PIXELS.video}, ${MOST_PIXELS.video} at most`,
    ),
  look: z
    .enum(LOOKS)
    .optional()
    .describe(
      "From where the camera looks, as show_3d; unless given, or turn and tilt, from the front right and a little above, as a product is photographed",
    ),
  turn: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe(
      "Degrees round the piece from the front, positive to the right, such as 35 for the front right; for a view of your own instead of look",
    ),
  tilt: z
    .number()
    .min(-30)
    .max(90)
    .optional()
    .describe(
      "Degrees from above the floor, 0 level with it, 90 straight from above; 22 unless given",
    ),
  parts: z
    .number()
    .int()
    .min(1)
    .max(MAX_ASSEMBLY_PARTS)
    .optional()
    .describe(
      "How many parts show, in the order of place_parts; all unless given",
    ),
  pose: z
    .array(jointAt)
    .max(MAX_JOINTS)
    .optional()
    .describe("Where joints stand, such as a lid open; 0 for the others"),
  apart: z
    .boolean()
    .optional()
    .describe("Whether the parts show apart, as an exploded view"),
  frames: z
    .number()
    .int()
    .min(MIN_PRODUCT_FRAMES)
    .max(MAX_PRODUCT_FRAMES)
    .optional()
    .describe(
      `The frames of a GIF: ${TURN_FRAMES} for a turn unless given, about 12 a second for an assembly; more is smoother and larger`,
    ),
  seconds: z
    .number()
    .min(MIN_PRODUCT_SECONDS)
    .max(MAX_PRODUCT_SECONDS)
    .optional()
    .describe(
      `How long an animation takes: ${TURN_SECONDS} for a turn unless given, an assembly about 0.6 for each part and a moment at its end`,
    ),
  bare: bareWords,
};

/** What render_product takes. */
type ProductArgs = z.infer<z.ZodObject<typeof PRODUCT_INPUT>>;

/**
 * A product picture or an animation of the model, by the checks of render_3d: drawn
 * in the window, offered in the chat on a card to download and kept as a file of the
 * chat, with a small JPEG of it for the agent to look at.
 */
async function madeProduct(
  workspace: Workspace,
  args: ProductArgs,
): Promise<ToolImage> {
  const { product, offerFile } = workspace;
  const document = workspace.history.document;
  const { reasons, model, order } = modelForPictures(
    workspace,
    Boolean(product && offerFile),
    args.bare,
    "A product picture",
    productDocument(document),
  );
  let pose: Pose = {};
  checked(reasons, () => {
    pose = viewPoses(document, {
      ...NO_VIEW,
      pose: Object.fromEntries(
        (args.pose ?? []).map((each) => [each.joint, each.at]),
      ),
    }).pose;
  });
  const { ask, reasons: refused } = productAsk(args, pose);
  reasons.push(...refused);
  if (
    ask?.motion === "assembly" &&
    model &&
    Math.min(ask.parts ?? order.length, order.length) < 2
  ) {
    reasons.push(
      "An assembly takes 2 parts at least, and the model shows 1: place the parts with place_parts, or take a picture or a turntable.",
    );
  }
  if (reasons.length > 0 || !model || !ask || !product || !offerFile) {
    throw refusedFor(reasons, "The product picture waits");
  }
  const plan = productPlan(model, order, ask);
  const { width, height } = productSize(ask.shape, ask.format, ask.pixels);
  const started = Date.now();
  const made = await product({
    model: args.bare === undefined ? model : bareModel(model),
    plan,
    look: productLook(document),
    background: ask.background,
    format: ask.format,
    width,
    height,
  });
  if ("unavailable" in made) {
    throw new DocumentError(
      `The product picture wasn't drawn: ${made.unavailable}.`,
    );
  }
  const took = Date.now() - started;
  const name = productFileName(args.title, ask.format);
  const file = await offerFile(made.bytes, name);
  const moving = formatKind(ask.format) !== "picture";
  return {
    image: made.preview,
    type: "image/jpeg",
    files: [file],
    text: JSON.stringify({
      title: args.title,
      file,
      name,
      format: ask.format,
      width,
      height,
      background: ask.background,
      ...(moving
        ? {
            frames: made.frames,
            seconds: Math.round((made.frames * plan.delay) / 100) / 10,
          }
        : {}),
      bytes: made.bytes.length,
      ms: took,
      note: `The chat shows the ${moving ? "animation" : "picture"} on a card with Download, which saves it where the user chooses: tell the user that it is there. The picture here is a small ${moving ? "frame of it" : "copy of it"} for you to look at; the file is a file of the chat as well.`,
    }),
  };
}

/**
 * A product picture that the command of the 3D view asks for, with its options, which
 * render_product checks as it checks the agent's: its file and its name for the window,
 * or why not, a model that isn't whole yet in the words of the window rather than with
 * the tools of an agent.
 */
export async function productFromWindow(
  workspace: Workspace,
  asked: unknown,
  locale: Locale = "en",
): Promise<
  { readonly file: string; readonly name: string } | { readonly error: string }
> {
  const parsed = z.object(PRODUCT_INPUT).safeParse(asked);
  if (!parsed.success) {
    return {
      error: "The window asked for a product picture that it can't make.",
    };
  }
  try {
    const made = await madeProduct(workspace, parsed.data);
    const { file, name } = JSON.parse(made.text) as {
      file: string;
      name: string;
    };
    return { file, name };
  } catch (error) {
    if (!(error instanceof DocumentError)) {
      throw error;
    }
    const text = textOf(locale);
    const { missing, moving } = modelGaps(workspace);
    const gaps = [...missing, ...moving];
    return {
      error:
        solidParts(workspace.history.document).length === 0
          ? text("model3d.empty")
          : gaps.length > 0
            ? text("model3d.productGaps", {
                gaps: gaps.map((gap) => problemText(gap, text)).join(" "),
              })
            : error.message,
    };
  }
}

/** The most pixels on the longer side of a preview, as the agent looks at it. */
export const PREVIEW_PIXELS = 768;

/** The most pixels on the longer side of a preview that the agent may ask for. */
export const MAX_PREVIEW_PIXELS = 1600;

/** The highest density of a preview, 100 pixels per mm, which shows a tenth of a mm. */
export const MAX_PREVIEW_DPI = 2540;

/** How a preview shows the drawing. */
export const PREVIEW_MODES = [
  "drawing",
  "outline",
  "material",
  "as-lasered",
] as const;

/**
 * The box of what a document draws on the artboard, with a margin of a twentieth of its
 * longer side and at least 2 mm, or null where it draws nothing.
 */
export function contentBox(
  document: Document,
): { x: number; y: number; width: number; height: number } | null {
  const boxes = Object.values(document.objects).flatMap((object) => {
    const box = boxOf(object);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return null;
  }
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  const margin = Math.max(2, Math.max(right - left, bottom - top) / 20);
  return {
    x: left - margin,
    y: top - margin,
    width: right - left + 2 * margin,
    height: bottom - top + 2 * margin,
  };
}

/** Where the fonts of this computer come from: their families, and the bytes of one. */
export interface FontSource {
  families(): Promise<readonly { family: string; style: string }[]>;
  bytes(family: string): Promise<Uint8Array | null>;
}

const fontFamily = z
  .string()
  .min(1)
  .optional()
  .describe(
    "The font of a text: Inter or a single-line font, which Promptline brings, a font of the document or one of this computer, as list_fonts names them",
  );

export interface Tool<Shape extends z.ZodRawShape = z.ZodRawShape> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly input: Shape;
  /** Whether the tool only reads. */
  readonly readOnly: boolean;
  run(workspace: Workspace, args: z.infer<z.ZodObject<Shape>>): unknown;
}

function tool<Shape extends z.ZodRawShape>(definition: Tool<Shape>): Tool {
  return definition as unknown as Tool;
}

const mm = (what: string) => z.number().describe(`${what}, in mm`);

/** What a threshold of grey says to the tools that trace a picture. */
const DARK_BELOW =
  "The grey from 0 (black) to 255 (white) under which a pixel is dark; halfway between the ink and the paper of the picture itself unless given";

/** The specks that the tools that trace a picture leave out. */
const SPECKS = z
  .number()
  .min(0)
  .max(MAX_SPECK)
  .optional()
  .describe(
    "An area in mm² below which a shape or a hole is a speck and stays out, such as 0.5 for the grain of a scan or a photo; only those of fewer than four pixels unless given",
  );

/** The parts cut from other sheets than the material, as place_parts and assemble_parts take them. */
const sheetsInput = z
  .array(
    z.object({
      thickness: mm("How thick they are; null for as thick as the material")
        .positive()
        .max(MAX_ASSEMBLY_THICKNESS)
        .nullable(),
      parts: z
        .array(z.string())
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe("Their ids, as list_parts gives them"),
      plate: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "Instead of ids, the plate that they are cut from, counted from 1: all of its parts",
        ),
    }),
  )
  .max(MAX_PLATES)
  .optional()
  .describe(
    "Parts of another thickness than the material, each sheet with its parts or its plate, such as a base of 5 mm under walls of 3 mm, or a front of 2 mm acrylic. A slot takes the part that is as thick as the slot is wide, so name the sheets before parts are put together. A part keeps its thickness however it is placed again, and one placed later from a plate of such parts takes theirs",
  );

/**
 * The sheets that a tool names, for the parts that it takes: a DocumentError where one
 * names no part of them, by its ids or its plate.
 */
function sheetsAsked(
  sheets: z.infer<typeof sheetsInput>,
  parts: readonly SolidPart[],
  what: string,
): SheetAsked[] {
  const ids = new Set(parts.map((part) => part.id));
  return (sheets ?? []).map(({ thickness, parts: named, plate }) => {
    const unknown = (named ?? []).filter((id) => !ids.has(id));
    if (unknown.length > 0) {
      throw new DocumentError(
        `The sheets name parts that aren't ${what}: ${unknown.join(", ")}. list_parts gives the ids of the parts.`,
      );
    }
    if (
      !named?.length &&
      !parts.some((part) => plate !== undefined && part.plate === plate - 1)
    ) {
      throw new DocumentError(
        plate === undefined
          ? "Each sheet names its parts by their ids, or their plate."
          : `No part of plate ${plate} is ${what}.`,
      );
    }
    return {
      thickness,
      parts: named,
      plate: plate === undefined ? undefined : plate - 1,
    };
  });
}

/** How far the print of a sticker reaches beyond its cut. */
const bleedInput = mm(
  "How far the print reaches beyond the cut, so that no white rim shows: 1 unless given, 0 for none",
)
  .min(0)
  .max(MAX_BLEED)
  .optional();

/** The numbers of a cake topper besides its name and its font, each optional. */
const topperInput = {
  height: mm("How high the capitals are").positive().optional(),
  stakes: z
    .union([z.literal(1), z.literal(2)])
    .optional()
    .describe("One stake in the middle, or two"),
  stakeLength: mm("How far the stakes reach below the letters, to their tips")
    .positive()
    .optional(),
  stakeWidth: mm("The width of a stake").positive().optional(),
  point: mm("How long the point at the end of a stake is")
    .nonnegative()
    .optional(),
  bar: z
    .boolean()
    .optional()
    .describe("Whether a bar runs along the line under the letters"),
};

/** A plate that a call names: by its number, counted from 1, or by its name. */
const plateInput = z.union([
  z.number().int().min(1),
  z
    .string()
    .min(1)
    .max(MAX_PLATE_NAME * 2),
]);

/** The margin that a text placed in free space keeps unless the call gives one, in mm. */
export const PLACE_MARGIN = 2;

/**
 * Where a thing of a box, as drawn from its origin, goes in free space: into a part, a
 * closed shape or a group (in), else into a plate, the one given or the one shown, at
 * the anchor and with the margin. Its origin and what it went into, or a DocumentError
 * that says how large the free space is where it fits nowhere.
 */
function freePlace(
  workspace: Workspace,
  box: Bounds,
  where: {
    readonly in?: string | undefined;
    readonly plate?: number | string | undefined;
    readonly anchor?: Anchor | undefined;
    readonly margin?: number | undefined;
  },
): { x: number; y: number; into: string; plate: number; free: Bounds } {
  const document = workspace.history.document;
  let grid: FreeGrid;
  let into: string;
  let plate: number;
  if (where.in !== undefined) {
    const area = placeArea(document, where.in, solidParts(document), (id) =>
      plateOf(document, id),
    );
    if (
      where.plate !== undefined &&
      plateNamed(document, where.plate) !== area.plate
    ) {
      throw new DocumentError(
        `${area.name} lies on plate ${area.plate + 1}: leave plate out, as in names the plate.`,
      );
    }
    grid = areaGrid(document, area);
    into = area.name;
    plate = area.plate;
  } else {
    plate =
      where.plate === undefined
        ? shownPlate(workspace)
        : plateNamed(document, where.plate);
    grid = plateGrid(document, plate);
    into = `plate ${plate + 1}`;
  }
  const anchor = where.anchor ?? "centre";
  const margin = where.margin ?? PLACE_MARGIN;
  const free = grid.largest();
  const spot = free && grid.place(box.width, box.height, anchor, margin);
  if (!spot) {
    throw new DocumentError(
      `It is ${tenth(box.width)} × ${tenth(box.height)} mm and keeps a margin of ${margin} mm, so it fits nowhere free in ${into}${
        free
          ? `, whose largest free area is ${tenth(free.width)} × ${tenth(free.height)} mm at ${tenth(free.x)}, ${tenth(free.y)}`
          : ", where nothing is free"
      }. Make it smaller, give a smaller margin, or another place.`,
    );
  }
  return {
    x: spot.x - box.x,
    y: spot.y - box.y,
    into,
    plate,
    free: boxReport(free as Bounds),
  };
}

/** How far a new thing lies from the edges of its plate unless a call gives its place, in mm. */
const NEW_INSET = 10;

/**
 * Where a new thing goes: the place that a call gives on the canvas, else this far from
 * the top left corner of the plate that the window shows, which tools take unless told.
 */
function newPlace(
  workspace: Workspace,
  { x, y }: { x?: number | undefined; y?: number | undefined },
  inset = NEW_INSET,
): { x: number; y: number } {
  const { document } = workspace.history;
  const at = shownPlate(workspace);
  return {
    x: x ?? plateLeft(document, at) + inset,
    y: y ?? plateTop(document, at) + inset,
  };
}

/** What the place of a new thing says of the one that it takes unless given. */
const unlessGiven = (inset = NEW_INSET) =>
  `on the canvas; ${inset} from that of the plate shown unless given`;

/** The height of the capitals of a text, which sets its size of font in its font. */
const capHeight = mm(
  "How high the capitals of a text are, as letters 12 mm high on a sign mean: sets the size of the font that gives it in the font, in place of fontSize",
)
  .positive()
  .optional();
const color = z
  .string()
  .regex(/^#[0-9a-f]{6}$/)
  .nullable()
  .describe("A colour as #rrggbb, or null for none");
const process = z
  .enum(PROCESSES)
  .describe(
    "What the machine does: cut, score, engrave-vector, engrave-raster, print-and-cut or none",
  );

/**
 * The short view of a document without its layers and groups: what an answer of
 * get_document with since compares, to give only the values that changed.
 */
export function summaryBase(document: Document, shown: number) {
  const plates = platesOf(document);
  return {
    units: document.units,
    artboard: document.artboard,
    plates,
    ...(plates > 1 ? { shownPlate: shown + 1 } : {}),
    parameters: parameterList(document),
    guides: document.guides ?? [],
  };
}

/**
 * A short view of the document: the artboard, how many plates it takes and, where
 * several, the plate that the window shows (shown, counted from 0), and each layer
 * with its objects, each with its plate where there are several.
 */
export function summary(document: Document, shown: number) {
  const { parameters, guides, ...head } = summaryBase(document, shown);
  const { plates } = head;
  return {
    ...head,
    layers: [...document.layers].reverse().map((layer) => ({
      id: layer.id,
      name: layer.name,
      process: layer.process,
      visible: layer.visible,
      locked: layer.locked,
      objects: layer.objects.map((id) => {
        const object = document.objects[id] as DrawObject;
        const group = object.group
          ? document.groups?.[object.group]
          : undefined;
        return {
          id,
          kind: object.kind,
          name: object.name,
          ...(group ? { group: group.name } : {}),
          ...(plates > 1 ? { plate: plateOf(document, id) + 1 } : {}),
        };
      }),
    })),
    groups: Object.values(document.groups ?? {}).map((group) => ({
      id: group.id,
      name: group.name,
    })),
    parameters,
    guides,
  };
}

/** The parameters with their expressions and values, or why they have none. */
function parameterList(document: Document) {
  let values: Map<string, number> | null = null;
  try {
    values = valuesOf(document);
  } catch {
    values = null;
  }
  return Object.values(document.parameters ?? {}).map((parameter) => ({
    ...parameter,
    value: values?.get(parameter.name) ?? null,
  }));
}

/**
 * The outline of each shape at a distance, as the window computes it, by its id: path
 * data on the artboard. Throws a DocumentError without the window.
 */
async function outlinesAround(
  workspace: Workspace,
  ids: readonly string[],
  distance: number,
): Promise<Map<string, string>> {
  if (!workspace.geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which computes the geometry.",
    );
  }
  const outlines = new Map<string, string>();
  for (const id of ids) {
    const answer = await workspace.geometry(
      { kind: "contour", ids: [id], distance },
      workspace.history.document,
    );
    if (answer && "unavailable" in answer) {
      throw new DocumentError(
        `The geometry can't be computed: ${answer.unavailable}.`,
      );
    }
    const d = (answer?.operations ?? []).flatMap((operation) =>
      operation.type === "add-object" ? [(operation.object as Path).d] : [],
    )[0];
    if (d) {
      outlines.set(id, d);
    }
  }
  return outlines;
}

/**
 * The id of an object that a call names by its id or by its name, which is an alias, or
 * by a group that holds that one object alone: a DocumentError where none or more than
 * one has it, which lists what there is, or where the group holds several.
 */
export function objectId(document: Document, ref: string): string {
  const named = namedOf(document, ref);
  if (named.ids.length !== 1) {
    throw new DocumentError(
      `${named.name} is a group of ${named.ids.length} objects, and this takes one: name one of ${named.ids.join(", ")}.`,
    );
  }
  return named.ids[0] as string;
}

/** The objects that a call names, as idsOf, none where what it names holds none. */
function idsNamed(document: Document, refs: readonly string[]): string[] {
  return memberIds(document, refs, { layers: true });
}

/**
 * The objects that a call names by their ids or names, each once: a group stands for
 * all its objects, and a layer, by its id or its name, for all of its objects, as the
 * agent names one where it means them all. A DocumentError where it names only layers or
 * groups that hold nothing, as no objects named are all of them for some tools.
 */
function idsOf(document: Document, refs: readonly string[]): string[] {
  const ids = idsNamed(document, refs);
  if (ids.length === 0 && refs.length > 0) {
    const names = refs.map(
      (ref) => namedOf(document, ref, { layers: true }).name,
    );
    throw new DocumentError(
      `${names.join(", ")} ${names.length === 1 ? "has" : "have"} no objects.`,
    );
  }
  return ids;
}

/**
 * The group that a call names by its id or its name, where no object has it: undefined
 * for none, and a DocumentError where several have the name, as an import may bring them.
 */
function groupNamed(document: Document, ref: string): Group | undefined {
  return document.objects[ref] === undefined
    ? oneGroup(ref, Object.values(document.groups ?? {}))
    : undefined;
}

/** The one of the groups by its id, else by its name; undefined for none, and a DocumentError for several of the name. */
function oneGroup<Of extends Group>(
  ref: string,
  groups: readonly Of[],
): Of | undefined {
  const byId = groups.find((each) => each.id === ref);
  if (byId) {
    return byId;
  }
  const named = groups.filter((each) => each.name === ref);
  if (named.length > 1) {
    throw new DocumentError(
      `${named.length} groups are named ${ref}: ${named.map((each) => each.id).join(", ")}; name one by its id.`,
    );
  }
  return named[0];
}

/** The groups that keep the numbers they are drawn from: what each is, and the tool that makes one. */
const MADE_GROUPS = {
  box: ["box", "add_finger_box"],
  topper: ["cake topper", "add_cake_topper"],
  mechanism: ["hinge, latch or lock", "add_mechanism"],
  folding: ["folding box, card or envelope", "add_folding"],
} as const;

/** A group with its numbers of a kind. */
type MadeGroup<Kind extends keyof typeof MADE_GROUPS> = Group &
  Required<Pick<Group, Kind>>;

/**
 * The group with numbers of a kind, such as a box, that a call names by its id or its
 * name: a DocumentError where none is one, or several of them have the name.
 */
function madeGroup<Kind extends keyof typeof MADE_GROUPS>(
  document: Document,
  ref: string,
  kind: Kind,
): MadeGroup<Kind> {
  const group = oneGroup(
    ref,
    Object.values(document.groups ?? {}).filter(
      (each): each is MadeGroup<Kind> => each[kind] !== undefined,
    ),
  );
  if (!group) {
    const [what, maker] = MADE_GROUPS[kind];
    throw new DocumentError(
      `The document has no ${what} ${ref}; ${maker} makes one.`,
    );
  }
  return group;
}

/** How a list of ids describes itself, for the tools that take groups. */
const GROUPED =
  "Ids or names of objects, or of groups or layers, which stand for all their objects";

/** What a contour does with the holes of a shape or a picture, as its tools say it. */
const HOLES = `Holes, such as the inside of an "a": with holes true, the contour goes around them too, inside each at the distance, for a picture around what is clear or white inside what it shows; with holes false, it follows the outer outline alone, a shape's holes filled first; unless given, a picture's goes around it alone and a shape's keeps its holes. Outside, a hole narrower than twice the distance closes. Specks of a picture under ${MIN_HOLE_AREA} mm², shapes and holes, are left out where more of it is larger, and so are those that a hole with holes true leaves after the distance.`;

/** The input of the tools of contours that says what becomes of the holes. */
const holesInput = z
  .boolean()
  .optional()
  .describe(
    "Whether the contour goes around the holes too, such as the inside of an \"a\", of pictures and shapes alike; false for the outer outline alone. Unless given, a picture's contour goes around it alone and a shape's keeps its holes",
  );

/**
 * What the assembled piece covers or shows the wrong way of the marks of a design, in
 * words, as check_document finds it: on the parts where place_parts placed them, or
 * those given, as thick as the check takes the material; none while no part is placed.
 */
function assembledMarks(
  document: Document,
  chosen?: readonly ChosenPart[],
): string[] {
  const thickness = checkThickness(document);
  // The marks and the parts are objects of the document, by their ids.
  const named = (id: string) =>
    `${(document.objects[id] as DrawObject).name} (${id})`;
  return markProblems(
    document,
    chosen ?? buildParts(solidParts(document), document.assembly, thickness),
    thickness,
  ).map((problem) => markProblemText(problem, named));
}

/** The marks of the assembled piece for the answer of a tool: none where all show. */
function markAnswer(
  document: Document,
  chosen?: readonly ChosenPart[],
): { marks?: string[] } {
  const marks = assembledMarks(document, chosen);
  return marks.length > 0 ? { marks } : {};
}

/** Whether a key names a kind of finding, and what of the document it is about. */
function knownKey(document: Document, key: string): boolean {
  const colon = key.indexOf(":");
  return (
    colon > 0 &&
    (FINDINGS as readonly string[]).includes(key.slice(0, colon)) &&
    namesWhatIsThere(document, key)
  );
}

/**
 * The ids that findings about objects or groups, named by their ids or names, may name:
 * those of the objects and their groups, and those of the groups and their objects.
 */
function partsAbout(document: Document, refs: readonly string[]): Set<string> {
  const about = new Set<string>();
  for (const id of idsOf(document, refs)) {
    const { group } = document.objects[id] as DrawObject;
    about.add(id);
    if (group) {
      about.add(group);
    }
  }
  return about;
}

/** Refuses a name that another object or group has, as names are aliases. */
function checkFreeName(document: Document, name: string, id: string): void {
  const taken =
    Object.values(document.objects).some(
      (object) => object.id !== id && object.name === name,
    ) ||
    Object.values(document.groups ?? {}).some(
      (group) => group.id !== id && group.name === name,
    );
  if (taken) {
    throw new DocumentError(
      `The name ${name} belongs to another object or group; names are aliases, one each.`,
    );
  }
}

/** The most names that personalize_picture takes at once. */
export const MAX_NAMES = 30;

/** What the picture model is asked for each name of personalize_picture. */
export function designPrompt(name: string, more?: string): string {
  return `The same design as this picture, in its style, its line weights and its layout, but with the words "${name}" in place of its own words, written the way the picture writes them.${more ? ` ${more}` : ""} Black shapes on white, crisp and clean, for a laser.`;
}

/**
 * The parts that a model or described boards come apart into, laid onto plates and put
 * together in 3D as one step, and what became of them, as make_flat_parts and
 * make_board_kit answer.
 */
async function flatParts(workspace: Workspace, ask: FlatAsk) {
  const made = await makeFlat(
    {
      history: workspace.history,
      commit: (label, operations) => {
        step(workspace, label, operations);
      },
      read: workspace.attachment,
      solidcraft: workspace.papercraft?.solidcraft,
      thickness: () =>
        materialThickness(workspace.history.document, libraryOf(workspace)),
      work: workspace.work ?? inlineWork,
      nesting: nestingOf(workspace),
      show: (look) => workspace.progress?.(look),
    },
    ask,
  );
  if (!made) {
    throw new DocumentError(
      "The drawing changed while the model came apart, so nothing was added: ask again.",
    );
  }
  const [first] = made.plates;
  if (first && first.at > 0) {
    showPlateIn(workspace, first.at);
  }
  const { notes, plates, size, ...rest } = made;
  return {
    ...rest,
    size: size.map(hundredth),
    parts: made.parts.map((part) => ({
      ...part,
      width: hundredth(part.width),
      height: hundredth(part.height),
      thickness: hundredth(part.thickness),
    })),
    bodies: made.bodies.map((each) => ({
      ...each,
      thickness: hundredth(each.thickness),
      size: each.size.map(hundredth),
    })),
    plates: plates.map(({ at, sheet }) => ({
      plate: at + 1,
      sheet: hundredth(sheet),
    })),
    notes: notes.map((each) => noteText(each)),
  };
}

/**
 * The picture that personalize_picture starts from, as a data URL: a picture of the
 * drawing as it is, other objects or a group as the window draws them, or a picture
 * of the chat.
 */
async function templatePicture(
  workspace: Workspace,
  ref: string,
): Promise<string> {
  const document = workspace.history.document;
  let parts: string[];
  try {
    parts = idsOf(document, [ref]);
  } catch {
    return chatPicture(workspace, ref).url;
  }
  const only = document.objects[parts[0] as string] as DrawObject;
  if (parts.length === 1 && only.kind === "image") {
    return asItCame(only);
  }
  if (!workspace.picture) {
    throw new DocumentError(
      "This takes the window of Promptline, which draws the template as a picture.",
    );
  }
  const shown = withOnly(document, parts);
  const region = contentBox(shown) ?? { x: 0, y: 0, ...shown.artboard };
  const picture = await workspace.picture(
    shown,
    (PREVIEW_PIXELS * 25.4) / Math.max(region.width, region.height),
    false,
    // Its pictures at the size that it shows them, not whole, as an export takes them.
    { region, shrunk: true },
  );
  if (!(picture instanceof Uint8Array)) {
    throw new DocumentError(
      `The window drew no picture of the template: ${whyNoPicture(picture.unavailable)}.`,
    );
  }
  return `data:image/png;base64,${Buffer.from(picture).toString("base64")}`;
}

/** The most pixels on the longer side of a picture of a part that new pictures start from. */
export const REFERENCE_PIXELS = 1024;

/**
 * The shape that a call names: a part of list_parts by its id or its name, else the
 * closed outlines of objects, a group or a layer by their ids or names; null where it
 * names none of them. A DocumentError where it names something without a closed
 * outline, such as a picture or an open line.
 */
function shapeNamed(document: Document, ref: string): ClipShape | null {
  const part = partShape(document, ref);
  if (part) {
    return part;
  }
  let ids: string[];
  try {
    ids = idsOf(document, [ref]);
  } catch {
    return null;
  }
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  const only = objects.length === 1 ? (objects[0] as DrawObject) : null;
  const shape = objectsShape(
    objects,
    only ? only.id : ref,
    only ? only.name : ref,
  );
  if (!shape) {
    throw new DocumentError(
      `${ref} has no closed outline that a picture could be cut to: name a part of list_parts, or a closed shape such as a rectangle, an ellipse or a closed path.`,
    );
  }
  return shape;
}

/**
 * What the photo or the scan under the drawing shows, found again from its pixels: on a
 * scan of the O1's board, its blanks exactly; else as foundAgain finds it, in the thread
 * of the work, as material with many prints takes a second and more. Null where its
 * pixels can't be read.
 */
async function foundOnBed(
  workspace: Workspace,
  photo: BedPhoto,
  pixels: (src: string) => Rgba | null,
): Promise<OnBed | null> {
  const image = pixels(photo.src);
  if (!image) {
    return null;
  }
  if (photo.camera !== "board") {
    const { width, height } = MACHINES[0] as Machine;
    return (workspace.work ?? inlineWork).run("foundAgain", {
      photo: { ...photo, src: "" },
      image,
      reach: { width, height },
    });
  }
  const scale = image.width / photo.width;
  const { printer } = workspace;
  const found = await (printer?.blanks?.bind(printer) ?? blanksHere)({
    photo: image,
    scale,
    board: boardColour(image, scale),
  });
  return blanksOnBed(found, photo, [photo.x, photo.y]);
}

/**
 * Sets the zone to the free sheet on the scan of the C1 under the drawing, less a margin
 * in mm, found in the thread of the work, as one step.
 */
async function freeOnScan(workspace: Workspace, margin: number) {
  const { cutter, history } = workspace;
  const { bed: before } = history.document;
  const free = cutter
    ? await freeZoneOf(
        workspace.work ?? inlineWork,
        before,
        (src) => cutter.picture(src),
        margin,
      )
    : null;
  // The bed as it is by now, while the scan looked at still lies there.
  const { bed } = history.document;
  if (!(free && bed && bed.photo === before?.photo)) {
    throw new DocumentError(
      "The drawing has no scan of the C1 under it: fetch_c1_scan fetches the last one.",
    );
  }
  if (free.length === 0) {
    throw new DocumentError(
      "No free sheet of the colour of the sheet is left on the scan, the margin taken off.",
    );
  }
  step(workspace, "Find the free material", [
    { type: "set-bed", bed: { ...bed, zone: free } },
  ]);
  return bedSummary(workspace);
}

/**
 * The material, its pieces and its holders found again on the photo or the scan under
 * the drawing, as one step; the bed after it.
 */
async function materialFoundAgain(
  workspace: Workspace,
): Promise<ReturnType<typeof bedSummary>> {
  const photo = workspace.history.document.bed?.photo;
  // The codec of the window reads the photo, which the C1's link shares.
  const cutter = workspace.cutter;
  const again =
    photo && cutter
      ? await foundOnBed(workspace, photo, (src) => cutter.picture(src))
      : null;
  if (!again) {
    throw new DocumentError(
      "The drawing has no photo of the bed under it that Promptline reads: capture_bed takes one.",
    );
  }
  // The bed as it is by now, while the photo looked at still lies there.
  const { bed: now } = workspace.history.document;
  if (!(now && now.photo === photo)) {
    throw new DocumentError(
      "The photo under the drawing changed while its material was looked for: try again.",
    );
  }
  const {
    zone: _zone,
    pieces: _pieces,
    holders: _holders,
    unsure: _unsure,
    ...bed
  } = now;
  step(workspace, "Find the material on the photo", [
    {
      type: "set-bed",
      bed: {
        ...bed,
        ...(again.zone.length > 0 ? { zone: again.zone } : {}),
        ...(again.outlines.pieces.length > 0
          ? { pieces: again.outlines.pieces }
          : {}),
        ...(again.outlines.holders.length > 0
          ? { holders: again.outlines.holders }
          : {}),
        ...(again.outlines.unsure ? { unsure: again.outlines.unsure } : {}),
      },
    },
  ]);
  return bedSummary(workspace);
}

/** Refuses an outline drawn by hand on the scan under the drawing, which trace_blank traces exactly instead. */
function noHandDrawnOutline(document: Document, ids: readonly string[]): void {
  const drawn = ids.find((id) => handDrawnOnScan(document, id));
  if (drawn) {
    throw handDrawnRefusal(document.objects[drawn]?.name || drawn);
  }
}

/** The objects of the drawing that lie on a shape, within its box, and those that draw it. */
function onShape(document: Document, shape: ClipShape): string[] {
  const { x, y, width, height } = shape.box;
  const near = 0.5;
  const on = Object.values(document.objects).flatMap((object) => {
    const box = boxOf(object);
    return box &&
      box.x >= x - near &&
      box.y >= y - near &&
      box.x + box.width <= x + width + near &&
      box.y + box.height <= y + height + near
      ? [object.id]
      : [];
  });
  return [...new Set([...shape.objects, ...on])];
}

/**
 * A picture of a part, or of a shape, and what lies on it, as the window draws it, for
 * the picture model to start from: framed with a margin in a shape of picture that the
 * model makes, so that the new picture lies exactly over the part again.
 */
async function partPicture(
  workspace: Workspace,
  shape: ClipShape,
): Promise<{ bytes: Uint8Array; framed: Framed }> {
  if (!workspace.picture) {
    throw new DocumentError(
      "This takes the window of Promptline, which draws the part as a picture.",
    );
  }
  const document = workspace.history.document;
  const framed = referenceFrame(shape.part, shape.box);
  const region = frameArea(shape.box, framed.frame);
  const bytes = await workspace.picture(
    withOnly(document, onShape(document, shape)),
    Math.min(
      MAX_PREVIEW_DPI,
      (REFERENCE_PIXELS * 25.4) / Math.max(region.width, region.height),
    ),
    false,
    // Its pictures at the size that it shows them, not whole, as an export takes them.
    { region, shrunk: true },
  );
  if (!(bytes instanceof Uint8Array)) {
    throw new DocumentError(
      `The window drew no picture of ${shape.name}: ${bytes.unavailable}.`,
    );
  }
  return { bytes, framed };
}

/** A picture of the drawing by its id or its name; undefined where none has it. */
function drawingPicture(document: Document, ref: string): Picture | undefined {
  const object = Object.hasOwn(document.objects, ref)
    ? document.objects[ref]
    : Object.values(document.objects).find((each) => each.name === ref);
  return object?.kind === "image" ? object : undefined;
}

/**
 * Why the window drew no picture, for the agent: one that took too long was busy, as
 * with a 3D view or other pictures, and the agent offered the user a button "the window
 * is free again" instead of asking again itself.
 */
export function whyNoPicture(unavailable: string): string {
  return unavailable === LATE
    ? "the window is busy, as with a 3D view, a large photo of the bed or other pictures asked at the same time. Ask again yourself in a moment, one picture at a time; never ask the user to free the window or to say when it is"
    : unavailable;
}

/** A light grey square that holds the place of a picture that is still being made. */
export const PLACEHOLDER_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mN4+vQVVsQwtCQAl3WtASNxmg0AAAAASUVORK5CYII=";

/**
 * The first of a name, the name with 2, with 3 … that no object has, nor a group that
 * holds any: one that holds nothing, as an older file may have it, takes no name.
 */
function firstFreeName(document: Document, base: string): string {
  const taken = new Set<string>();
  for (const object of Object.values(document.objects)) {
    taken.add(object.name);
    const group = object.group && document.groups?.[object.group];
    if (group) {
      taken.add(group.name);
    }
  }
  let number = 1;
  while (taken.has(number === 1 ? base : `${base} ${number}`)) {
    number += 1;
  }
  return number === 1 ? base : `${base} ${number}`;
}

/** The first of Picture, Picture 2, Picture 3 … that no object or group has. */
const freePictureName = (document: Document) =>
  firstFreeName(document, "Picture");

/**
 * The operations that put a picture onto the artboard: onto the layer given, or onto
 * a new layer for raster engraving named after it; with the id it gets.
 */
function pictureOperations(
  workspace: Workspace,
  document: Document,
  picture: {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly src: string;
    readonly generated?: Generated | undefined;
    readonly layer?: string | undefined;
  },
): { id: string; layer: string; operations: Operation[] } {
  const id = newId(document, "image");
  const layer = picture.layer
    ? targetLayer(document, picture.layer)
    : newId(document, "layer");
  const operations: Operation[] = [
    ...(picture.layer
      ? []
      : [
          {
            type: "add-layer" as const,
            layer: newLayer(workspace, layer, picture.name, "engrave-raster"),
            index: document.layers.length,
          },
        ]),
    {
      type: "add-object",
      layer,
      index:
        document.layers.find((each) => each.id === layer)?.objects.length ?? 0,
      object: {
        id,
        kind: "image",
        name: picture.name,
        transform: [1, 0, 0, 1, picture.x, picture.y],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: picture.width,
        height: picture.height,
        src: picture.src,
        // A generated picture keeps 500 pixels per inch of its size, made from this.
        ...(picture.generated
          ? { generated: picture.generated, unscaled: picture.src }
          : {}),
      },
    },
  ];
  return { id, layer, operations };
}

/**
 * Puts the first picture that a job made in place of the placeholder that held its
 * place, as wide as it was and as high as the picture's proportions ask; where the job
 * made none, the placeholder goes, with its layer where nothing else lies on it. A
 * placeholder that the user took back or changed is left as it is, and so is one of
 * another drawing, which may have the same id.
 */
export function fillPlaceholder(
  workspace: Workspace,
  id: string,
  made: Made,
): void {
  const document = workspace.history.document;
  const holder = document.objects[id];
  if (
    whyEnded(workspace) !== null ||
    holder?.kind !== "image" ||
    holder.src !== PLACEHOLDER_URL
  ) {
    return;
  }
  // The layer of the placeholder, and its place there.
  const layer = document.layers.find((each) =>
    each.objects.includes(id),
  ) as (typeof document.layers)[number];
  const file = "files" in made ? made.files[0] : undefined;
  if (!file) {
    step(workspace, `Remove ${holder.name}`, [
      { type: "remove-object", id },
      ...(layer.objects.length === 1
        ? [{ type: "remove-layer" as const, id: layer.id }]
        : []),
    ]);
    return;
  }
  const picture = chatPicture(workspace, file);
  const natural = pictureMm(pictureSize(picture.bytes) as PictureSize);
  // A generated picture keeps its prompt and its provider, which only a new object takes.
  const generated = workspace.origin?.(file);
  step(workspace, `Place ${holder.name}`, [
    { type: "remove-object", id },
    {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(id),
      object: {
        ...holder,
        src: picture.url,
        height: (holder.width * natural.height) / natural.width,
        ...(generated ? { generated, unscaled: picture.url } : {}),
      },
    },
  ]);
}

/** Commits one step of the agent, tells the window, and returns the document after it. */
function step(
  workspace: Workspace,
  label: string,
  operations: Operation[],
): Document {
  stillAsked(workspace);
  const transaction: Transaction = {
    label,
    author: { kind: "agent", client: workspace.client },
    operations,
  };
  // White on the O1 is a print of its own on a picture, never a shape filled white.
  const white = refusedWhite(workspace.history.document, operations);
  if (white) {
    throw new DocumentError(white);
  }
  const emptied = emptiedByStep(workspace.history, transaction);
  for (const id of emptied) {
    workspace.emptied?.add(id);
  }
  const document = workspace.history.commit({
    ...transaction,
    operations: [
      ...operations,
      ...(workspace.emptied
        ? []
        : emptied.map((id): Operation => ({ type: "remove-layer", id }))),
    ],
  });
  workspace.changed(document);
  return document;
}

/**
 * The layers that an agent made, in this step or before, and that the step leaves
 * empty, as a layer of a picture that was vectorized: they go with the step, which
 * undo brings back with them. Only a step that takes objects away or moves them can.
 */
function emptiedByStep(history: History, transaction: Transaction): string[] {
  const { operations } = transaction;
  if (
    !operations.some(
      (operation) =>
        operation.type === "remove-object" || operation.type === "move-object",
    )
  ) {
    return [];
  }
  const made = agentLayers([...history.steps, transaction]);
  if (made.size === 0) {
    return [];
  }
  const before = history.document;
  // A step that doesn't apply changes nothing here: the commit says why.
  let after: Document;
  try {
    after = applyAll(before, operations).document;
  } catch {
    return [];
  }
  return emptiedLayers(before, after, made);
}

/**
 * What the thread of the work makes of the drawing, which takes seconds for thousands of
 * paths: made again where the drawing changed meanwhile, as its step would take that
 * change back, and refused where it changed each time.
 */
async function madeFor<T>(
  workspace: Workspace,
  make: (document: Document) => Promise<T>,
  tries = 3,
): Promise<T> {
  for (let tried = 0; tried < tries; tried += 1) {
    const { document } = workspace.history;
    const made = await make(document);
    if (workspace.history.document === document) {
      return made;
    }
  }
  throw new DocumentError(
    "The drawing changed while this was worked out, so nothing was done: call it again.",
  );
}

/**
 * Commits a step that puts in a file of the user's, with the findings of the check that
 * its shapes bring as they come marked as in the template: the chat gives the agent
 * none of them back, and the check panel says where they came from.
 */
async function sourceStep<
  Edit extends { label: string; operations: readonly Operation[] },
>(
  workspace: Workspace,
  make: (document: Document) => Edit,
  tries?: number,
): Promise<Edit> {
  const { made, marks } = await madeFor(
    workspace,
    async (document) => {
      const made = make(document);
      const marks = await (workspace.work ?? inlineWork).run("source", {
        document: leanDocument(document),
        operations: made.operations,
        machines: workspace.machines?.() ?? [],
      });
      return { made, marks };
    },
    tries,
  );
  step(workspace, made.label, [...made.operations, ...marks]);
  return made;
}

/** The numbers of a hinge, a latch or a number lock that add_mechanism and update_mechanism take besides its kind and thickness. */
const mechanismInput = {
  kerf: mm(
    "The width of the cut of the laser, which the outlines make up for; leave it out where the layer to cut has a kerf, which the export makes up for",
  )
    .nonnegative()
    .max(1)
    .optional(),
  clearance: mm(`The play of what turns or slides; ${CLEARANCE} unless given`)
    .nonnegative()
    .max(0.5)
    .optional(),
  knuckles: z
    .number()
    .int()
    .min(2)
    .max(15)
    .optional()
    .describe("A pin hinge: how many knuckles, the 1st, 3rd, … on the lid"),
  radius: mm(
    "A pin hinge: the radius of the round end of a knuckle; the least that keeps the web round the pin unless given",
  )
    .positive()
    .optional(),
  pin: mm(
    "A pin hinge: the diameter of a round pin that is bought, as a dowel; a square pin cut from the sheet unless given",
  )
    .positive()
    .optional(),
  opening: z
    .number()
    .positive()
    .max(180)
    .optional()
    .describe("A pin hinge: how far the lid opens, in degrees"),
  width: mm("A latch: the width of the bolt").positive().optional(),
  length: mm("A latch: the length of the bolt").positive().optional(),
  travel: mm("A latch: how far the bolt slides into the keeper")
    .positive()
    .optional(),
  code: z
    .string()
    .regex(/^\d{1,6}$/)
    .optional()
    .describe("A number lock: its code, 1 to 6 digits, one disc each"),
  diameter: mm("A number lock: the diameter of the discs")
    .positive()
    .optional(),
};

/** Numbers that make a mechanism that moves, or a refusal with the least value that works. */
function checkedMechanism(m: Mechanism): Mechanism {
  const refusal = mechanismRefusal(m);
  if (refusal) {
    throw new DocumentError(refusal);
  }
  return keptMechanism(m);
}

/** What add_mechanism and update_mechanism answer: the parts, the marks, how each fits, and the least web. */
function mechanismAnswer(document: Document, group: string, m: Mechanism) {
  const members = document.layers.flatMap((layer) =>
    layer.objects.filter((id) => document.objects[id]?.group === group),
  );
  const marked = (id: string) =>
    (document.objects[id] as DrawObject).process === "score";
  return {
    group,
    parts: members.filter((id) => !marked(id)),
    marks: members.filter(marked),
    fits: mechanismFits(m),
    web: minWeb(m.thickness),
  };
}

/** The numbers of a scale that keeps the slots, as scale_keeping_slots and transform_objects take them. */
const keepSlotsInput = {
  scale: z
    .number()
    .positive()
    .optional()
    .describe("The factor of the size, such as 0.5 for half as large"),
  width: mm("The width of the box of what they draw after it")
    .positive()
    .optional(),
  height: mm("The height of the box of what they draw after it")
    .positive()
    .optional(),
  thickness: mm(
    "The thickness of the material that the slots take; that of the drawing's material unless given",
  )
    .positive()
    .optional(),
  fit: mm(
    "How much wider than the material every slot becomes; each slot keeps its own width unless given",
  ).optional(),
  from: mm(
    "How wide the slots are now, for a kit drawn for another thickness: every slot and tab of that width comes to the thickness, and no size is needed",
  )
    .positive()
    .optional(),
  about: z
    .enum(ANCHORS)
    .optional()
    .describe(
      "The point of the box that stays where it is, centre unless given",
    ),
  each: z
    .boolean()
    .optional()
    .describe(
      "Whether each object or group changes on its own, about its own box; false unless given",
    ),
};

/** The step of a scale that keeps the slots, and its answer. */
function keepSlotsStep(
  workspace: Workspace,
  ids: readonly string[],
  wanted: KeepSlotsWanted,
) {
  const document = workspace.history.document;
  const { thickness, ...reshape } = wanted;
  const t = thickness ?? buildThickness(document, libraryOf(workspace));
  if (t === null) {
    throw new DocumentError(
      "The drawing has no material that says the thickness that the slots take: give the thickness.",
    );
  }
  const done = bringSlotsEdit(document, idsOf(document, ids), {
    ...reshape,
    thickness: t,
  });
  return {
    ...reshapeReport(step(workspace, done.label, [...done.operations]), done),
    thickness: t,
    slots: done.slots,
    tabs: done.tabs,
    ...(done.numbers.length > 0
      ? {
          stayed: done.numbers,
          note: "These draw their slots from their own thickness: change it with update_box or update_mechanism.",
        }
      : {}),
  };
}

/** What a scale that keeps the slots takes, besides the objects. */
interface KeepSlotsWanted {
  readonly scale?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly diameter?: number | undefined;
  readonly thickness?: number | undefined;
  readonly fit?: number | undefined;
  readonly from?: number | undefined;
  readonly about?: (typeof ANCHORS)[number] | undefined;
  readonly each?: boolean | undefined;
}

/** The layer that a call names, else the top one that is neither locked nor hidden, where a new object goes. */
function targetLayer(document: Document, ref: string | undefined): string {
  if (ref) {
    return layerNamed(document, ref).id;
  }
  const open = topOpenLayer(document);
  if (!open) {
    throw new DocumentError(
      "Every layer is locked; name a layer, or unlock one first.",
    );
  }
  return open.id;
}

const gradient = z
  .object({
    kind: z.enum(["linear", "radial"]),
    angle: z
      .number()
      .optional()
      .describe(
        "The direction of a linear gradient in degrees: 0 left to right, 90 top to bottom, 45 from the top left to the bottom right",
      ),
    stops: z
      .array(
        z.object({
          offset: z
            .number()
            .min(0)
            .max(1)
            .describe("0 at the start, 1 at the end"),
          color: z.string().regex(/^#[0-9a-f]{6}$/),
        }),
      )
      .min(2)
      .max(16),
  })
  .nullable()
  .describe(
    "A gradient that fills the shape instead of its fill colour, over its box: linear at an angle, or radial from its middle, through 2 to 16 colour stops; null takes it away",
  );

const shapeStyle = {
  fill: color.optional(),
  stroke: color.optional(),
  strokeWidth: mm("The width of the stroke").nonnegative().optional(),
  gradient: gradient.optional(),
};

/** A gradient as the tools take it, with the angle that a radial one doesn't need. */
function gradientOf(
  value: z.infer<typeof gradient> | undefined,
): Gradient | null | undefined {
  return value ? { ...value, angle: value.angle ?? 0 } : value;
}

/** The style of a new object: that of its kind, with the fill or the gradient and the stroke that the call gives. */
function painted(
  base: Style,
  {
    fill,
    stroke,
    strokeWidth,
    gradient: shade,
  }: {
    readonly fill?: string | null | undefined;
    readonly stroke?: string | null | undefined;
    readonly strokeWidth?: number | undefined;
    readonly gradient?: z.infer<typeof gradient> | undefined;
  },
): Style {
  return {
    fill: shade
      ? (shade.stops[0]?.color as string)
      : fill === undefined
        ? base.fill
        : fill,
    stroke: stroke === undefined ? base.stroke : stroke,
    strokeWidth: strokeWidth ?? base.strokeWidth,
    ...(shade ? { gradient: gradientOf(shade) as Gradient } : {}),
  };
}

/** The layer of each object, by the list of the layers of a document, which no step changes in place. */
const holders = new WeakMap<Document["layers"], Map<string, Layer>>();

/**
 * The layer that holds an object, which every object has, from one pass over the layers
 * for all of them: a search for each of 5,000 objects took stack_objects two seconds.
 */
function layerHolding(document: Document, id: string): Layer {
  const known = holders.get(document.layers);
  const holding =
    known ??
    new Map(
      document.layers.flatMap((layer) =>
        layer.objects.map((each) => [each, layer] as const),
      ),
    );
  if (!known) {
    holders.set(document.layers, holding);
  }
  return holding.get(id) as Layer;
}

/**
 * The view of the window as asked: what it does of the ask, as a click of the user
 * would, and how it stands then; a DocumentError says why the agent sees none.
 */
async function askView(
  workspace: Workspace,
  ask: WindowAsk,
): Promise<WindowView> {
  if (!workspace.view) {
    throw new DocumentError(
      "This client sees no window of Promptline whose view it could read or change.",
    );
  }
  const view = await workspace.view(ask);
  if ("unavailable" in view) {
    throw new DocumentError(
      `The view of the window can't be read: ${view.unavailable}.`,
    );
  }
  return view;
}

/**
 * The view as the agent learns it: the selection (selectedObjects), the plate shown from
 * 1, and the rest as the window answered.
 */
function viewReport(workspace: Workspace, view: WindowView) {
  const document = workspace.history.document;
  return {
    ...selectedObjects(document, view.selection),
    plate: shownPlate(workspace) + 1,
    plates: platesOf(document),
    zoom: view.zoom,
    visible: view.visible,
    grid: view.grid,
    spacing: view.spacing,
    snap: view.snap,
    outline: view.outline,
    look: view.look,
    live: view.live,
    tool: view.tool,
    panel: view.panel,
  };
}

/**
 * Why a click can't select each of the objects: its layer hidden or locked, or it
 * locked itself; empty where the window can select them all.
 */
function unselectable(document: Document, ids: readonly string[]): string[] {
  const open = new Set(selectAll(document));
  return ids
    .filter((id) => !open.has(id))
    .map((id) => {
      const object = document.objects[id] as DrawObject;
      const layer = layerHolding(document, id);
      return !layer.visible
        ? `${object.name} lies on the hidden layer ${layer.name}`
        : layer.locked
          ? `${object.name} lies on the locked layer ${layer.name}`
          : `${object.name} is locked`;
    });
}

/** The density of a PNG that export_file makes, as File > Export draws it. */
const EXPORT_DPI = 300;

/** The numbers of each parametric shape of add_shape, which update_shape changes. */
const SHAPE_NUMBERS = {
  polygon: ["sides", "radius"],
  star: ["points", "outer", "inner"],
  hinge: ["slit", "bridge", "spacing"],
} as const;

/** The names of objects for a message, the first few and how many more. */
function namesOf(document: Document, ids: readonly string[]): string {
  const names = ids
    .slice(0, 5)
    .map((id) => (document.objects[id] as DrawObject).name);
  return ids.length > 5
    ? `${names.join(", ")} and ${ids.length - 5} more`
    : names.join(", ");
}

/**
 * Refuses a call that would change, move or take away locked objects: the canvas leaves
 * them alone too, such as the outline of the material that the user locked.
 */
function noLocked(document: Document, ids: readonly string[]): void {
  const locked = ids.filter((id) => document.objects[id]?.locked === true);
  if (locked.length > 0) {
    throw new DocumentError(
      `${namesOf(document, locked)} ${locked.length === 1 ? "is" : "are"} locked, so nothing changed: leave what is locked out, or unlock it first with update_object and locked false where the user wants it changed.`,
    );
  }
}

export const TOOLS: readonly Tool[] = [
  tool({
    name: "get_document",
    title: "Read the document",
    description: `The open document, kept short: no answer is longer than about ${ANSWER_CHARS} characters unless one object alone is. Below ${SUMMARY_OBJECTS} objects: the artboard, how many plates it takes and, of several, the plate that the window shows (shownPlate, which show_plate changes), the layers from the top with the id, kind and name of each object, the groups, the parameters and the guides. From ${SUMMARY_OBJECTS} objects, where that would be longer, or with summary true, a summary instead: each layer and each group with how many objects of which kinds it holds and its box on the artboard in mm, and the first objects outside groups on each layer. To see objects, name a layer, a group or ids, or ask for detail: get_document lists them a page at a time (offset, limit; next says where the next page starts, and a page stops early where it would be longer, which cut says), each with its layer, group and box, with detail every property in mm, with fields only those named, such as transform or style of many objects at once. A picture never comes with its pixels, only its type and its size in bytes and pixels: render_preview shows it; its ppi says its pixels per inch at its size now, whether it keeps 500 (kept), as a generated one does, and making while Promptline brings it there. Path data over ${LONGEST_DATA} characters is left out unless fields names d. summary false gives the whole document at once, with detail every property of every object, however long. Read only what the next step needs. Each answer carries the version of the drawing that it read: to read again what you read before, give that version as since, and the answer holds only what changed after it, by you or by the user in the window. Of a layer, a group, ids or a page, that is the objects of it that were added or changed, a page at a time as without since, and the ids of those that went (removed). Of the whole drawing, it is the values of the short view that changed, such as the artboard or the plates, the layers and groups added or changed (removedLayers, removedGroups, layerOrder where the order changed), the objects added or changed, each with its layer, group, plate and box, the ids of those that went, and in also the names of other fields that changed, such as assembly (list_parts reads it), bed (read_bed) or check; unchanged where nothing did. A version that is too old or unknown gives the whole answer, with sinceUnknown. Never read the whole drawing again in a turn: read it once, then with since.`,
    input: {
      detail: z
        .boolean()
        .optional()
        .describe(
          "Every property of the objects listed, all of them unless layer, group or ids name some, a page at a time",
        ),
      summary: z
        .boolean()
        .optional()
        .describe(
          `true for the summary of the layers and groups, the default from ${SUMMARY_OBJECTS} objects or where the document is long; false for every object at once, however many and however long`,
        ),
      layer: z
        .string()
        .optional()
        .describe("Lists the objects of this layer, by its id or name"),
      group: z
        .string()
        .optional()
        .describe("Lists the objects of this group, by its id or name"),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe("Lists these objects, by ids or names, or those of groups"),
      offset: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe("Where the page of objects starts, from 0"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(MAX_PAGE)
        .optional()
        .describe(
          `How many objects a page lists: ${PAGE} unless given, ${DETAIL_PAGE} with detail`,
        ),
      fields: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these properties of each object listed, such as transform, style, d, width, process; also layer, group, plate and box (on the artboard, in mm)",
        ),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of get_document, list_parts or read_bed gave: only what changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { since, ...request }) => {
      const document = workspace.history.document;
      const shown = shownPlate(workspace);
      const { before, said } = versionOf(document, since);
      return {
        ...said,
        ...(before
          ? readChanges(
              before,
              document,
              request,
              (each) => summaryBase(each, shown),
              idsNamed,
            )
          : readDocument(
              document,
              request,
              (each) => summary(each, shown),
              idsNamed,
            )),
      };
    },
  }),
  tool({
    name: "get_feature_tree",
    title: "Read the feature tree",
    description:
      "How the parametric design is built, as the Features panel shows it: the parameters, each with the other parameters it reads and the objects whose formulas read it; then each object that something parametric makes or keeps (a parametric shape or part, formulas, constraints, a side it follows, a centre it keeps, the curve or circle of a text, points pinned on another object, a panel of a box), after the objects it depends on, with its type, the fields with formulas, the parameters they read, how many constraints, the objects it depends on and how (follows, centres, along, radius, pin), and its depth. A plain drawing isn't in it. Read it before changing a design that others depend on.",
    input: {},
    readOnly: true,
    run: (workspace) => featureTree(workspace.history.document),
  }),
  tool({
    name: "check_document",
    title: "Check the design for the machine",
    description:
      "What xTool Studio would get wrong, each finding with its places: every object or pair that it names, with x, y in mm where it is and a key. Errors: objects beyond the artboard or beyond the working area of the machine that the artboard names, processes that the machine doesn't offer, vinyl on a plate that a laser cuts (vinyl-laser: it is PVC, which gives off chlorine, so never let it stand), a material of the drawing that no laser may burn, such as PVC or ABS (unsafe-material), a layer of the CO2 module round a cup on the rollers of the X1 (rotary-co2), parts on an area kept free (reserve_area) or nearer to it than the gap. Warnings: parts off the material or over a hole or a burn in it, parts of different layers or groups that overlap, parts to cut nearer to each other than the gap (gap, in mm, 1 unless given), open paths to cut, objects that lie on each other or share a line, or a path with a line twice, which would be cut or engraved twice, parts to cut whose outlines cross, also within one object as the letters of a script do, details or gaps narrower than the kerf of the layer or the finest detail of the machine (size, in mm), webs of material between the cuts of a part narrower than holds, as between a hole and the edge of its part or between two holes (thin-web, size: the least web in mm, 80 % of the thickness of the material, at least 1.5 mm, plus the kerf; the thickness of the assembly, else of the material, else 3 mm), texts and small closed marks burnt mostly onto one part that reach over its edge, into a slot of a finger joint or over a hole (mark-on-cut, with the mark and the part or the hole; not patterns, areas with a bleed, pictures, prints, or a mark that lies across several parts or in a group with its cut), holes of the parts that place_parts placed that don't fit the part through them, as a pin or an axle: larger than the hole (pin-tight, size: how far in mm it reaches into the material around the hole, more than 0.2 and the kerf by which the outlines of a box or a kit of add_mechanism overlap as a press fit) or loose in it (pin-loose, size: how much of the hole it fills, in %, under 85, as a square axle in a round hole; a slot to slide in is left out, and so is a hole that turns on its pin by a hinge of the assembly, as the knuckles of a lid or the discs of a lock), each with the hole and the part through it, at the middle of the hole, slots wider than the board that stands in them and gaps in an edge wider than their finger by more than 0.5 mm (slot-loose, size: by how much, with slots, how wide the slots are and how thick the board is, which scale_keeping_slots takes as from and thickness), the engravings, texts and pictures of the parts that place_parts placed as Promptline's own 3D model of the assembled piece shows them, each with the mark and its part, at the middle of the mark: one that another part covers once the piece is assembled (mark-covered, size: how much of it in %, with the part that covers it too), marks on the side of a part that faces into the piece while its other side shows (mark-facing-in), texts and pictures on a wall that stand on their heads or lie on their sides (mark-upside-down, mark-sideways), and those on a lying face that read from a side where the parts round them hide them, or across the texts of the other lying faces (mark-unreadable, mark-across), the size of each how far to turn the mark, in degrees clockwise as transform_objects rotate turns; marks to glue or to place parts by and patterns that fill their face don't count, parts to cut smaller than 0.5 mm, parts that fall through the cells of the user's bed (falls-through, size: how wide a cell is), once the settings or bed_cell say how wide those are: hold such a part with tabs, as update_object gives them, text that stays out of the export, pictures with too few pixels for their size and process (coarse, size in dpi), which bring_picture_to_500_ppi keeps at 500 pixels per inch, or upscale_picture makes sharp; a generated picture is measured against 500, and one that keeps 500 never counts as coarse, and what the laser makes otherwise than the canvas shows it: a line to engrave drawn 1 mm wide or wider, which it engraves as thin as its beam (wide-line; outline_stroke turns it into an area), a white or light area to engrave, which burns like any dark one (light-area), a picture to be cut or scored, of which no machine makes anything (picture-line). Round a cup on the X1's rotary attachment also: an end of the cup that it doesn't hold (rotary-size, size: how many mm it is across), and on its rollers a cup that tapers (rotary-taper) and lines (rotary-line), both of which belong into its chuck. Notes: layers without a process, hidden ones. A part is a group, or an object to cut that is in none. A finding with source: true came as it is with a file or a template that the user put in. Look at a place with render_preview and a region around it; fix what is a slip with the other tools and check again; let what is meant so stand with acknowledge_findings. Also the length in mm of the paths that the machine follows, by process, and how long the job takes in seconds by the laser of each layer, of each process and of the moves between the objects. Where the drawing's material is cut, nobody measured its kerf yet for the laser module that cuts it and parts of the design fit by it, such as a box, a kit of add_mechanism or a press fit, kerfTest offers a kerf test before the first large cut: a hint, not a finding, with the parts and what to say.",
    input: {
      gap: mm(
        "The least gap between parts and from areas kept free, 1 unless given",
      )
        .min(0)
        .max(50)
        .optional(),
      accepted: z
        .boolean()
        .optional()
        .describe(
          "Whether to list the findings that the user or an agent let stand as well, apart from the others; else only their count",
        ),
      bed_cell: mm(
        "How wide a cell of the honeycomb is, or the space between two slats, through which a small part falls; as the user measured it, never guessed; that of the settings unless given",
      )
        .min(1)
        .max(MAX_BED_CELL)
        .optional(),
    },
    readOnly: true,
    // Off the main process: in a large design the check takes long.
    run: (workspace, { gap, accepted, bed_cell }) => {
      const document = workspace.history.document;
      // The offer of a kerf test, from the user's library, which the work doesn't have.
      const kerfTest = kerfTestHint(
        document,
        libraryOf(workspace),
        modulesHere(workspace),
      );
      return then(
        (workspace.work ?? inlineWork).run("check", {
          document: leanDocument(document),
          machines: workspace.machines?.() ?? [],
          gap,
          accepted,
          cell: bed_cell ?? workspace.bedCell?.(),
        }),
        (report) => (kerfTest ? { ...report, kerfTest } : report),
      );
    },
  }),
  tool({
    name: "acknowledge_findings",
    title: "Let findings of the check stand",
    description:
      "Lets findings of check_document stand that are meant so, such as a test shape that reaches beyond the artboard on purpose or what the user's own file had: the check lists them no more and the chat doesn't give them back. Names them by their keys, as check_document and the message of the check give them, or by a kind and the objects, groups or names that they are about; with restore: true, shows them again, or every one let stand without keys, kind or ids. One step, which an undo takes back. Returns the keys.",
    input: {
      keys: z
        .array(z.string().min(1).max(400))
        .max(MAX_CHECK_MARKS)
        .optional()
        .describe("The keys of the places, such as overlap:path-1+path-2"),
      kind: z
        .enum(FINDINGS)
        .optional()
        .describe(
          "The kind of the findings, where the call names them by kind",
        ),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "The ids or names of the objects or groups whose findings these are",
        ),
      gap: mm("The gap that check_document was called with, 1 unless given")
        .min(0)
        .max(50)
        .optional(),
      restore: z
        .boolean()
        .optional()
        .describe("Whether to show findings that were let stand again"),
    },
    readOnly: false,
    run: (workspace, { keys, kind, ids, gap, restore }) => {
      const document = workspace.history.document;
      for (const key of keys ?? []) {
        if (!knownKey(document, key)) {
          throw new DocumentError(
            `${key} is no key of a finding of this document; check_document gives them.`,
          );
        }
      }
      const about = ids === undefined ? null : partsAbout(document, ids);
      const machines = workspace.machines?.() ?? [];
      // Off the main process, as check_document: in a large design it takes a second.
      const checked = workspace.work
        ? workspace.work.run("findings", {
            document: leanDocument(document),
            machines,
            gap,
            cell: workspace.bedCell?.(),
          })
        : checkReport(document, machines, {
            gap,
            cell: workspace.bedCell?.(),
          });
      return then(checked, (report) => {
        const chosen =
          kind === undefined && about === null
            ? [...(keys ?? [])]
            : [
                ...(keys ?? []),
                ...(restore ? report.accepted : report.findings)
                  .filter(
                    (finding) => kind === undefined || finding.kind === kind,
                  )
                  .flatMap((finding) => finding.places)
                  .filter(
                    (place) =>
                      about === null || place.ids.some((id) => about.has(id)),
                  )
                  .map((place) => place.key),
              ];
        if (restore) {
          const edit = restoreEdit(
            workspace.history.document,
            keys === undefined && kind === undefined && ids === undefined
              ? undefined
              : chosen,
            report.accepted,
          );
          if (edit) {
            step(workspace, edit.label, edit.operations);
          }
          return { restored: edit !== null, ...listedIds("keys", chosen) };
        }
        if (chosen.length === 0) {
          throw new DocumentError(
            "No finding of the check has these keys, this kind or these objects; check_document lists them.",
          );
        }
        if (chosen.some((key) => key.startsWith("vinyl-laser:"))) {
          throw new DocumentError(
            `Vinyl on a plate that a laser cuts never stands: ${NO_VINYL}`,
          );
        }
        const edit = acknowledgeEdit(
          workspace.history.document,
          chosen,
          report.findings,
        );
        if (edit) {
          step(workspace, edit.label, edit.operations);
        }
        return { accepted: chosen.length, ...listedIds("keys", chosen) };
      });
    },
  }),
  tool({
    name: "reserve_area",
    title: "Keep an area free",
    description:
      "Keeps an area of the material free, such as where a clamp holds it, a hole or a flaw of the board, or the place of a part still to come: a rectangle at x, y (its top left corner) of width and height, the objects of ids, which become such areas, or the holders that the photo of the bed found, such as clamps, weights or magnets: one rectangle each, turned with it and 2 mm larger on every side, named Holder and its number. An area kept free is a helper: it shows on the canvas in purple and is never lasered, but the check reports any part on it or nearer than the gap, and nest_objects lays no part there. update_object with reserved: false makes it a plain helper again. Returns the ids.",
    input: {
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "The ids or names of objects or groups to keep free instead of a rectangle",
        ),
      holders: z
        .union([z.literal(true), z.array(z.number().int().min(1)).min(1)])
        .optional()
        .describe(
          "The holders that the photo of the bed found, instead of a rectangle: true for every one that no area covers yet, or their numbers from 1 as read_bed lists them",
        ),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { x, y, width, height, ids, holders, name, layer }) => {
      const document = workspace.history.document;
      if (holders !== undefined) {
        const edit = keepHoldersFreeEdit(
          document,
          holders === true ? undefined : holders,
          layer,
        );
        if (edit.ids.length === 0) {
          return {
            ids: [],
            note: "An area kept free covers every holder already.",
          };
        }
        step(workspace, edit.label, edit.operations);
        return { ids: edit.ids };
      }
      if (ids) {
        const parts = idsOf(document, ids);
        // A locked outline would become a helper, which the machine leaves out.
        noLocked(document, parts);
        step(
          workspace,
          parts.length === 1 ? "Keep an area free" : "Keep areas free",
          parts.map((id) => ({
            type: "update-object" as const,
            id,
            patch: { helper: true, reserved: true },
          })),
        );
        return listedIds("ids", parts);
      }
      if (
        x === undefined ||
        y === undefined ||
        width === undefined ||
        height === undefined
      ) {
        throw new DocumentError(
          "An area to keep free needs x, y, width and height, or the ids of objects.",
        );
      }
      const id = newId(document, "reserved");
      if (name !== undefined) {
        checkFreeName(document, name, id);
      }
      const target = targetLayer(document, layer);
      step(workspace, "Keep an area free", [
        {
          type: "add-object",
          layer: target,
          index: (document.layers.find((each) => each.id === target) as Layer)
            .objects.length,
          object: {
            id,
            name: name ?? id,
            kind: "rect",
            transform: [1, 0, 0, 1, x, y],
            width,
            height,
            cornerRadius: 0,
            style: DEFAULT_STYLE,
            process: null,
            helper: true,
            reserved: true,
          },
        },
      ]);
      return { ids: [id] };
    },
  }),
  tool({
    name: "outline_pieces",
    title: "Outline the pieces as paths",
    description:
      "Draws the outlines of pieces of material that the photo of the bed found as paths, as one step: the edge of each piece with its holes, curved where it goes on smoothly and with corners where it turns, on a layer, the top one that is neither locked nor hidden unless given, named Outline of piece and its number. To cut the shape of a piece again, to engrave along its edge, or to lay a design within it. The pieces by their numbers from 1 as read_bed lists them, else every one. Returns the ids.",
    input: {
      pieces: z
        .array(z.number().int().min(1))
        .min(1)
        .optional()
        .describe(
          "The numbers of the pieces, from 1 as read_bed lists them; every piece without them",
        ),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { pieces, layer }) => {
      const document = workspace.history.document;
      const edit = pieceOutlinesEdit(
        document,
        pieces,
        layer === undefined ? undefined : targetLayer(document, layer),
      );
      step(workspace, edit.label, edit.operations);
      return { ids: edit.ids };
    },
  }),
  tool({
    name: "place_on_material",
    title: "Place on the material",
    description:
      "Lays the design onto the material that the photo of the bed found, as Place on Material of the sheet of the devices does, as one step that undo takes back: in the middle of the piece, at its own size, never larger or smaller; turned as the piece lies, or a quarter more, where it then lies wholly on it at a margin from its edges, else upright in its middle. Name objects, groups or layers, else the design of the plate that the window shows: every object drawn on a visible layer that isn't locked, without helpers or the drafts of variants. Name a piece by its number as read_bed lists them, else the largest. Take the photo first with capture_bed, which finds the pieces; read_bed gives each with its box and the angle it lies at. Put each part of a job on its piece with a call each. It refuses where the photo found no material, objects that a click can't select (on a hidden or locked layer, or locked), and a design that draws nothing. Returns whether it fits wholly on the piece, the piece (its box in mm on the canvas and its angle) and the box of the design after; where it doesn't fit, make the design smaller or take a larger piece. Opening it in xTool Studio is open_in_xtool's.",
    input: {
      ids: z.array(z.string()).min(1).optional().describe(GROUPED),
      piece: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The piece by its number as read_bed lists them; the largest unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { ids: refs, piece }) => {
      const document = workspace.history.document;
      const ids = refs
        ? idsOf(document, refs)
        : materialDesign(document, [], shownPlate(workspace));
      if (ids.length === 0) {
        throw new DocumentError(
          "The plate that the window shows has nothing to lay onto the material: name the objects, or show the plate that holds them with show_plate.",
        );
      }
      const blocked = unselectable(document, ids);
      if (blocked.length > 0) {
        throw new DocumentError(
          `${blocked.join("; ")}: the window doesn't move them onto the material either. Unlock or show them with update_layer or update_object first, or leave them out.`,
        );
      }
      const found = canvasBed(document)?.pieces ?? [];
      const shape = piece === undefined ? undefined : found[piece - 1];
      if (piece !== undefined && !shape) {
        throw new DocumentError(
          found.length === 0
            ? "The photo of the bed found no pieces to choose from: capture_bed finds them, or leave out piece to take the material found."
            : `There is no piece ${piece}: read_bed lists ${found.length}.`,
        );
      }
      const laid = onMaterialEdit(
        document,
        ids,
        undefined,
        shape && pieceOf(shape),
      );
      step(workspace, laid.label, laid.operations);
      const { bounds, box } = laid.piece;
      return {
        fits: laid.fits,
        piece: {
          box: boxReport(bounds),
          angle: tenth(box.angle),
        },
        ...boxAfter(workspace.history.document, ids),
      };
    },
  }),
  tool({
    name: "order_cuts",
    title: "Order the cuts",
    description:
      "Puts the objects of each layer that cuts in the order the laser cuts best: the holes and inner parts of a part before the part, which would fall and move once cut free, and from each to the nearest next, which keeps the moves short. Returns whether the order changed, and the time of the job after it.",
    input: {},
    readOnly: false,
    run: async (workspace) => {
      const edit = cutOrderEdit(workspace.history.document);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      return {
        changed: edit !== null,
        time: await (workspace.work ?? inlineWork).run("time", {
          document: leanDocument(workspace.history.document),
          machines: workspace.machines?.() ?? [],
        }),
      };
    },
  }),
  tool({
    name: "set_guides",
    title: "Set the guides of the rulers",
    description:
      "Sets the guides across the artboard, all of them at once, as the rulers place them: x for a vertical line at x mm, y for a horizontal one at y mm; moves and new shapes snap to them. An empty list takes them away. get_document lists those there are.",
    input: {
      guides: z
        .array(
          z.object({
            axis: z.enum(["x", "y"]),
            at: z.number().describe("The place in mm"),
          }),
        )
        .max(MAX_GUIDES),
    },
    readOnly: false,
    run: (workspace, { guides }) => {
      step(
        workspace,
        guides.length === 0 ? "Clear the guides" : "Set the guides",
        [{ type: "set-guides", guides }],
      );
      return { guides: guides.length };
    },
  }),
  tool({
    name: "export_svg",
    title: "Read or save the SVG for xTool Studio",
    description:
      'The SVG that the menu File exports for xTool Studio: in mm, the artboard as the page, each visible layer as a group with its name and process, without the objects that only help to draw. Lists the objects that it leaves out, such as text before the text tool. Each picture comes by its key, href="picture:…", not its data, and pictures lists each key with its objects, type, pixels and size in KB; the file that File > Export, save or export_file writes holds the pictures whole. An SVG of more than 50,000 characters comes as its length and tooLong instead, which says how to read less of it. With ids, only those objects, as Export Selection of the context menu. With save, the user chooses where to save it in the dialog of File > Export, which the call waits for: an SVG, or a DXF or a PNG by the name of the file; it returns whether it was saved instead of the SVG. It refuses objects on a hidden layer, which the export leaves out.',
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these objects, groups or layers, by ids or names, as Export Selection",
        ),
      save: z
        .boolean()
        .optional()
        .describe(
          "Whether the user saves it in the dialog of File > Export, as SVG, DXF or PNG",
        ),
    },
    readOnly: true,
    run: (workspace, input) => {
      // The SVG at once, unless a picture is being brought to 500 pixels per inch.
      const waiting = settledPictures(workspace);
      return waiting
        ? waiting.then((): ReturnType<typeof exportSvg> | Promise<unknown> =>
            exportSvg(workspace, input),
          )
        : exportSvg(workspace, input);
    },
  }),
  tool({
    name: "export_file",
    title: "Export a file for the user",
    description:
      "Makes a file of the drawing for the user to download from the chat, as File > Export writes it, without its dialog: an SVG or a DXF in mm, or a PNG at 300 dpi, the density of raster engraving, as the window draws it. With ids, only those objects, groups or layers, a PNG cut to their box, such as two pictures that the user asks for as PNG; else the whole artboard, and of a drawing of several plates the plate that the window shows (show_plate), alone on the artboard, as each plate is a job of its own. The chat shows the file on a card with Download, which saves it where the user chooses: tell the user that it is there, and never that a file can't be had. Objects on a hidden layer are refused, as the export leaves them out. Returns the file, its name and size in bytes, and what an SVG or a DXF leaves out, such as text before the text tool.",
    input: {
      format: z
        .enum(["svg", "dxf", "png"])
        .describe(
          "svg or dxf for the lines in mm, png for a picture at 300 dpi",
        ),
      ids: z.array(z.string()).min(1).optional().describe(GROUPED),
      name: z
        .string()
        .min(1)
        .max(80)
        .optional()
        .describe(
          "The name of the file without its extension, Promptline unless given",
        ),
    },
    readOnly: true,
    run: async (workspace, { format, ids: refs, name }) => {
      const offer = workspace.offerFile;
      if (!offer) {
        throw new DocumentError(
          "This client offers no files: only the chat of Promptline does. export_svg gives the SVG as text.",
        );
      }
      await settledPictures(workspace);
      const document = workspace.history.document;
      const ids = refs && idsOf(document, refs);
      const hidden = (ids ?? []).filter(
        (id) => !layerHolding(document, id).visible,
      );
      if (hidden.length > 0) {
        throw new DocumentError(
          `${namesOf(document, hidden)} lie(s) on a hidden layer, which the export leaves out: show the layer first with update_layer and visible true, or leave them out.`,
        );
      }
      // Of several plates the one that the window shows, alone, as open_in_xtool takes
      // it: the artboard is the first plate's, and would give that one whichever shows.
      const chosen = withoutHelpers(
        ids
          ? withOnly(document, ids)
          : platesOf(document) > 1
            ? plateDocument(document, shownPlate(workspace))
            : document,
      );
      let bytes: Uint8Array;
      let skipped: readonly string[] = [];
      if (format === "png") {
        const box = ids && boxOfIds(document, ids);
        if (ids && !box) {
          throw new DocumentError(
            `${namesOf(document, ids)} draw(s) nothing to export as a picture.`,
          );
        }
        if (!workspace.picture) {
          throw new DocumentError(
            "A PNG takes the window of Promptline, which draws it: export svg or dxf here.",
          );
        }
        const drawn = await workspace.picture(
          chosen,
          EXPORT_DPI,
          false,
          box ? { region: box } : undefined,
        );
        if (!(drawn instanceof Uint8Array)) {
          throw new DocumentError(
            `The window didn't draw the picture: ${drawn.unavailable}.`,
          );
        }
        bytes = drawn;
      } else {
        // A DXF in the thread of the work, without the pixels of the pictures, which it leaves out.
        const made =
          format === "dxf"
            ? (({ dxf, skipped }) => ({ text: dxf, skipped }))(
                await (workspace.work ?? inlineWork).run(
                  "dxf",
                  withoutPixels(chosen),
                ),
              )
            : (({ svg, skipped }) => ({ text: svg, skipped }))(
                documentSvg(chosen),
              );
        bytes = new TextEncoder().encode(made.text);
        skipped = made.skipped;
      }
      const named = `${(name ?? "Promptline").replace(/[\\/:*?"<>|\p{Cc}]+/gu, "_")}.${format}`;
      const file = await offer(bytes, named);
      return {
        file,
        name: named,
        size: bytes.length,
        ...(skipped.length > 0 ? { skipped } : {}),
      };
    },
  }),
  tool({
    name: "add_shape",
    title: "Add a shape",
    description:
      "Adds a rectangle (from its top left corner at x, y), an ellipse (around its centre at x, y), a path (SVG path data in mm, moved by x, y), or a parametric polygon (sides, radius) or star (points, outer, inner), centred at x, y, or a living hinge (slits of slit, bridge and spacing that fill width by height from the top left corner at x, y), which keeps its numbers, to a layer, by default the top one that is neither locked nor hidden. Returns its id, its layer and the box of what it draws: x, y, width and height in mm; and its name where another object or group had the one given, which then takes a number, as names are aliases, one each.",
    input: {
      kind: z.enum(["rect", "ellipse", "path", "polygon", "star", "hinge"]),
      slit: mm("How long a slit of a hinge is").positive().optional(),
      bridge: mm("How much material stays between two slits of a hinge")
        .positive()
        .optional(),
      spacing: mm("How far the columns of slits of a hinge lie apart")
        .positive()
        .optional(),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The corners of a polygon"),
      points: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The points of a star"),
      radius: mm("The radius of the corners of a polygon")
        .positive()
        .optional(),
      outer: mm("The radius of the points of a star").positive().optional(),
      inner: mm("The radius of the inner corners of a star")
        .positive()
        .optional(),
      x: mm("The horizontal position"),
      y: mm("The vertical position"),
      width: mm("The width of a rectangle").positive().optional(),
      height: mm("The height of a rectangle").positive().optional(),
      cornerRadius: mm("The corner radius of a rectangle")
        .nonnegative()
        .optional(),
      radiusX: mm("The horizontal radius of an ellipse").positive().optional(),
      radiusY: mm("The vertical radius of an ellipse").positive().optional(),
      d: z.string().optional().describe("The SVG path data of a path, in mm"),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const document = workspace.history.document;
      const id = newId(document, args.kind);
      // Ten holes that a call names Hole become Hole, Hole 2 and on: a later call by a
      // name that two had was refused.
      const name = args.name ? firstFreeName(document, args.name) : id;
      const common = {
        id,
        name,
        transform: [1, 0, 0, 1, args.x, args.y] as const,
        style: painted(DEFAULT_STYLE, args),
        process: null,
      };
      const missing = (what: string) =>
        new DocumentError(`A ${args.kind} needs ${what}.`);
      // Its numbers are checked first: the outline of millions of slits took seconds.
      const drawnFrom = (generator: Generator): DrawObject => {
        const problem = generatorProblem(generator);
        if (problem) {
          throw new DocumentError(
            `The ${generator.type} is wrong: ${problem}.`,
          );
        }
        return {
          ...common,
          kind: "path",
          d: generatorPath(generator),
          generator,
        };
      };
      let object: DrawObject;
      if (args.kind === "rect") {
        if (args.width === undefined || args.height === undefined) {
          throw missing("width and height");
        }
        object = {
          ...common,
          kind: "rect",
          width: args.width,
          height: args.height,
          cornerRadius: args.cornerRadius ?? 0,
        };
      } else if (args.kind === "ellipse") {
        if (args.radiusX === undefined || args.radiusY === undefined) {
          throw missing("radiusX and radiusY");
        }
        object = {
          ...common,
          kind: "ellipse",
          radiusX: args.radiusX,
          radiusY: args.radiusY,
        };
      } else if (args.kind === "hinge") {
        // A living hinge fills its area from x, y with columns of slits, to cut.
        object = drawnFrom({
          type: "hinge",
          width: args.width ?? 50,
          height: args.height ?? 40,
          slit: args.slit ?? 15,
          bridge: args.bridge ?? 3,
          spacing: args.spacing ?? 2,
        });
      } else if (args.kind === "polygon" || args.kind === "star") {
        // A parametric shape keeps the numbers it is drawn from, centred on x, y.
        object = drawnFrom(
          args.kind === "polygon"
            ? {
                type: "polygon",
                sides: args.sides ?? 6,
                radius: args.radius ?? 20,
              }
            : {
                type: "star",
                points: args.points ?? 5,
                outer: args.outer ?? 20,
                inner: args.inner ?? 8,
              },
        );
      } else {
        if (args.d === undefined) {
          throw missing("its path data d");
        }
        object = { ...common, kind: "path", d: args.d };
      }
      const layer = targetLayer(document, args.layer);
      const index = layerNamed(document, layer).objects.length;
      const after = step(workspace, `Add ${object.name}`, [
        { type: "add-object", object, layer, index },
      ]);
      return {
        id,
        layer,
        ...(args.name && name !== args.name ? { name } : {}),
        ...boxAfter(after, [id]),
      };
    },
  }),
  tool({
    name: "update_object",
    title: "Change an object",
    description:
      "Changes the place, the size, the turn, the path, the style (fill, stroke, gradient), the name or the process of an object, which the call names by its id or its name. left and top place the box of what it draws; x and y move the origin of its transform instead, which is the top left corner of a rectangle or a picture, the middle of an ellipse and the origin of the points of a path or a text. width and height size the box of what it draws, for every kind: a rectangle changes that side alone, any other object given one alone keeps its proportions, and a path, an ellipse or a text is scaled from the top left corner of its box; transform_objects scales by a factor or a diameter, mirrors and turns. rotation turns any object to an angle about the middle of its box. A name is an alias that no other object or group has. A process of null takes that of its layer. With ids, or an id of a group or a layer, the change goes to all their objects as one step: left, top, width and height to the box of them all, which scales as one; the style, the process, whether locked or a helper and the tabs to each, the corner radius to each rectangle and the radii to each ellipse, which the answer names as skipped for the others; a name renames a group; a locked object keeps all but its lock, unless the call unlocks it: named alone, the change is refused, and among several, the answer names it. Returns what changed and the box after it.",
    input: {
      id: z
        .string()
        .optional()
        .describe(
          "The id or the name of the object; of a group or a layer, all its objects change",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Ids or names of objects, groups or layers, all of whose objects change as one step, in place of id",
        ),
      x: mm(
        "Where the origin of its transform goes across: the left edge of a rectangle or a picture, the middle of an ellipse, the origin of a path or a text",
      ).optional(),
      y: mm("Where the origin of its transform goes down, as x").optional(),
      left: mm(
        "Where the left edge of the box of what it draws goes",
      ).optional(),
      top: mm("Where the top edge of the box of what it draws goes").optional(),
      width: mm(
        "The width of the box of what it draws; a rectangle's own width",
      )
        .positive()
        .optional(),
      height: mm(
        "The height of the box of what it draws; a rectangle's own height",
      )
        .positive()
        .optional(),
      rotation: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe(
          "The angle in degrees, clockwise on the screen, that the object turns to about the middle of its box; 0 is upright",
        ),
      cornerRadius: mm("The corner radius of a rectangle")
        .nonnegative()
        .optional(),
      radiusX: mm("The horizontal radius of an ellipse").positive().optional(),
      radiusY: mm("The vertical radius of an ellipse").positive().optional(),
      d: z.string().optional(),
      name: z.string().optional(),
      text: z.string().optional().describe("The words of a text"),
      formulas: z
        .partialRecord(z.enum(FORMULA_KEYS), z.string().nullable())
        .optional()
        .describe(
          'Formulas of fields, which the object keeps and computes again when a parameter changes: x, y (the box), width, height, cornerRadius, strokeWidth, and the numbers of a parametric shape or part (sides, radius, points, outer, inner, slotLength, slotWidth, teeth, module, diameter and the others of add_part; a count is rounded), which draw its outline again, such as {"width": "length - 2*thickness"} or {"slotLength": "travel + 6"}; null takes a formula away',
        ),
      fontSize: mm("The size of the font of a text").positive().optional(),
      capHeight,
      fontFamily,
      ...textLayout,
      locked: z
        .boolean()
        .optional()
        .describe(
          "Whether the canvas leaves the object alone, as a material outline",
        ),
      helper: z
        .boolean()
        .optional()
        .describe(
          "Whether the object only helps to draw, such as a line to measure from: it stays in the project, but no export, length of the cuts or check takes it",
        ),
      reserved: z
        .boolean()
        .optional()
        .describe(
          "Whether the object keeps an area of the material free, such as a clamp, a hole of the board or a place for a later part: it becomes a helper that is never lasered, and the check and the nesting treat what it covers as taken; false makes it a plain helper",
        ),
      tabs: z
        .object({
          count: z.number().int().min(1).max(100),
          width: mm("How wide each gap is").positive(),
        })
        .nullable()
        .optional()
        .describe(
          "Holding tabs: gaps in the cut of the closed outlines of a shape that keep it in the material, spread evenly; an outline too short for its gaps, such as a small hole, stays whole; null takes them away",
        ),
      process: process.nullable().optional(),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const document = workspace.history.document;
      if ((args.id === undefined) === (args.ids === undefined)) {
        throw new DocumentError("Give id for one object, or ids for several.");
      }
      const named =
        args.id === undefined
          ? null
          : namedOf(document, args.id, { layers: true });
      // Several objects, a group or a layer change as one step.
      if (named === null || named.kind !== "object") {
        return updateMany(workspace, args.ids ?? [args.id as string], args);
      }
      const {
        x,
        y,
        left,
        top,
        rotation,
        fill,
        stroke,
        strokeWidth,
        gradient: shade,
        capHeight: caps,
        reserved,
        id: _id,
        ids: _ids,
        ...rest
      } = args;
      const object = document.objects[named.id] as DrawObject;
      // A locked object keeps all but its lock, unless the call unlocks it.
      const changes = Object.keys(definedOf(args)).some(
        (key) => key !== "id" && key !== "locked",
      );
      if (changes && args.locked !== false) {
        noLocked(document, [object.id]);
      }
      // An area kept free is a helper; an object that is no helper keeps nothing free.
      if (reserved === true) {
        if (rest.helper === false) {
          throw new DocumentError(
            "An area kept free is a helper: it can't be reserved and no helper at once.",
          );
        }
        rest.helper = true;
      }
      // A path, an ellipse or a text is scaled by the box of what it draws.
      const scaled =
        object.kind === "rect" || object.kind === "image"
          ? null
          : { width: rest.width, height: rest.height };
      if (scaled) {
        rest.width = undefined;
        rest.height = undefined;
      }
      if (caps !== undefined && object.kind !== "text") {
        throw new DocumentError(
          `${object.name} is no text: only a text has capitals.`,
        );
      }
      // A picture given one side keeps its proportions.
      if (
        object.kind === "image" &&
        (rest.width === undefined) !== (rest.height === undefined)
      ) {
        const ratio = object.height / object.width;
        if (rest.width === undefined) {
          rest.width = (rest.height as number) / ratio;
        } else {
          rest.height = rest.width * ratio;
        }
      }
      if (rest.name !== undefined) {
        checkFreeName(document, rest.name, object.id);
      }
      const patch: Record<string, unknown> = Object.fromEntries(
        Object.entries(rest).filter(([, value]) => value !== undefined),
      );
      // Tabs of null are none.
      if (rest.tabs === null) {
        patch.tabs = undefined;
      }
      // Drawn anew, a parametric shape or a code is a plain path from then on, as one whose
      // points the user moved, and the constraints of its old points no longer hold.
      if (rest.d !== undefined && object.kind === "path") {
        for (const key of ["generator", "code", "constraints"] as const) {
          if (object[key] !== undefined) {
            patch[key] = undefined;
          }
        }
      }
      if (reserved === true) {
        patch.reserved = true;
      } else if (
        object.reserved !== undefined &&
        (reserved === false || rest.helper === false)
      ) {
        patch.reserved = undefined;
      }
      // The rest of the change, once a text has its outline.
      const finish = () => {
        if (x !== undefined || y !== undefined) {
          const [a, b, c, d, e, f] = object.transform;
          patch.transform = [a, b, c, d, x ?? e, y ?? f];
        }
        if (rotation !== undefined) {
          // Turned by the difference about the middle of its box, as it is then, with its
          // new words or outline too.
          const placed = { ...object, ...patch } as DrawObject;
          const [a, b, c, d, e, f] = placed.transform;
          const turn =
            ((rotation - (Math.atan2(b, a) * 180) / Math.PI) * Math.PI) / 180;
          const box = boxOf(placed);
          if (box) {
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            const [me, mf] = [
              cx - cos * cx + sin * cy,
              cy - sin * cx - cos * cy,
            ];
            patch.transform = [
              cos * a - sin * b,
              sin * a + cos * b,
              cos * c - sin * d,
              sin * c + cos * d,
              cos * e - sin * f + me,
              sin * e + cos * f + mf,
            ].map((value) => Math.round(value * 1e9) / 1e9 + 0);
          }
        }
        // From the paint that a new font asks for, as single lines take no fill.
        const drawn = (patch.style as Style | undefined) ?? object.style;
        const style = restyled(drawn, {
          fill,
          stroke,
          strokeWidth,
          shade,
        });
        if (style) {
          patch.style = style;
        }
        const { formulas, ...plain } = patch as Record<string, unknown> & {
          formulas?: Record<FormulaKey, string | null>;
        };
        let running = document;
        const operations: Operation[] = [];
        const run = (operation: Operation) => {
          running = apply(running, operation).document;
          operations.push(operation);
        };
        if (Object.keys(plain).length > 0) {
          run({
            type: "update-object",
            id: object.id,
            patch: plain as ObjectPatch,
          });
        }
        const changed = Object.keys(patch);
        if (scaled && (scaled.width ?? scaled.height) !== undefined) {
          reshapeEdit(running, [object.id], {
            ...scaled,
            about: "top-left",
          }).operations.forEach(run);
          changed.push(
            ...(["width", "height"] as const).filter(
              (key) => scaled[key] !== undefined,
            ),
          );
        }
        if (left !== undefined || top !== undefined) {
          placeEdit(running, [object.id], left, top).forEach(run);
          changed.push(
            ...(left === undefined ? [] : ["left"]),
            ...(top === undefined ? [] : ["top"]),
          );
        }
        for (const [key, formula] of Object.entries(formulas ?? {})) {
          const edit = formulaEdit(
            running,
            [object.id],
            key as FormulaKey,
            formula,
          );
          if (typeof edit === "string") {
            throw new DocumentError(edit);
          }
          edit.operations.forEach(run);
        }
        const after = step(workspace, `Change ${object.name}`, operations);
        const box = boxOfIds(after, [object.id]);
        return {
          id: object.id,
          changed,
          ...(box ? { box: boxReport(box) } : {}),
        };
      };
      // Other words, size, layout or font give a text its outline anew, in its font.
      if (
        object.kind === "text" &&
        (rest.text !== undefined ||
          rest.fontSize !== undefined ||
          caps !== undefined ||
          rest.letterSpacing !== undefined ||
          rest.lineHeight !== undefined ||
          rest.align !== undefined ||
          rest.arc !== undefined ||
          rest.fontFamily !== undefined)
      ) {
        const text = object;
        return then(
          fontFor(workspace, document, rest.fontFamily ?? text.fontFamily),
          (font) => {
            if (caps !== undefined) {
              patch.fontSize = sizeForCaps(font, caps);
            }
            // Into a single-line font or out of one, the text is stroked or filled.
            const paint =
              rest.fontFamily === undefined
                ? null
                : paintFor(text.style, text.fontFamily, rest.fontFamily);
            if (paint) {
              patch.style = paint;
            }
            patch.d = outlineOf(
              font,
              rest.text ?? text.text,
              (patch.fontSize as number | undefined) ?? text.fontSize,
              { ...layoutOf(text), ...layoutOf(rest) },
            );
            return finish();
          },
        );
      }
      return finish();
    },
  }),
  tool({
    name: "transform_objects",
    title: "Scale, mirror or turn objects",
    description: `Scales, mirrors or turns objects, groups or the objects of layers, any kind, as one step, about the middle of the box of what they draw unless said. The size: by a factor (scale), or to a width or a height of that box (one alone keeps the proportions, both stretch), or to the diameter of their round part (the circle that fits their largest outline, such as the outer diameter of a bauble without its hanger, as measure finds it). mirror flips them side to side (horizontal), upside down (vertical) or both; rotate turns them by degrees, clockwise on the screen. about keeps a corner or an edge of the box where it is, point a place on the artboard; with each, each object or group changes on its own about its own box, such as several baubles each to 80 mm. A locked object stays as it is. Returns the box of each after it, in mm, and its factors; of more than ${LISTED_BOXES}, those of the first, how many more, and the box of them all (together).`,
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe(
          "Ids or names of objects, of groups or of layers, which stand for all their objects",
        ),
      scale: z
        .number()
        .positive()
        .optional()
        .describe("The factor of the size, such as 2 for twice as large"),
      width: mm("The width of the box of what they draw after it")
        .positive()
        .optional(),
      height: mm("The height of the box of what they draw after it")
        .positive()
        .optional(),
      diameter: mm("The diameter of their round part after it")
        .positive()
        .optional(),
      about: z
        .enum(ANCHORS)
        .optional()
        .describe(
          "The point of the box that stays where it is, centre unless given",
        ),
      point: z
        .object({ x: mm("Across"), y: mm("Down") })
        .optional()
        .describe("A place on the artboard that stays where it is, for all"),
      mirror: z
        .enum(["horizontal", "vertical", "both"])
        .optional()
        .describe("Side to side (horizontal), upside down (vertical) or both"),
      rotate: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe("The degrees to turn by, clockwise on the screen"),
      each: z
        .boolean()
        .optional()
        .describe(
          "Whether each object or group changes on its own, about its own box; false unless given",
        ),
      keep_slots: z
        .boolean()
        .optional()
        .describe(
          "Whether the slots and tabs keep the thickness of the material as the rest scales, as scale_keeping_slots does; with a scale, a width or a height alone",
        ),
      thickness: mm(
        "With keep_slots: the thickness of the material that the slots take; that of the drawing's material unless given",
      )
        .positive()
        .optional(),
      fit: mm(
        "With keep_slots: how much wider than the material every slot becomes",
      ).optional(),
    },
    readOnly: false,
    run: (
      workspace,
      { ids, point, keep_slots, thickness, fit, ...reshape },
    ) => {
      const document = workspace.history.document;
      if (keep_slots) {
        if (
          point !== undefined ||
          reshape.mirror !== undefined ||
          reshape.rotate !== undefined
        ) {
          throw new DocumentError(
            "keep_slots goes with a size alone: mirror, turn or move about a point in a step of its own.",
          );
        }
        return keepSlotsStep(workspace, ids, { ...reshape, thickness, fit });
      }
      const done = reshapeEdit(document, idsOf(document, ids), {
        ...reshape,
        point: point && [point.x, point.y],
      });
      return reshapeReport(
        step(workspace, done.label, [...done.operations]),
        done,
      );
    },
  }),
  tool({
    name: "scale_keeping_slots",
    title: "Scale keeping the slots as wide as the material",
    description:
      "Scales objects, as a plane of slotted plates to half its size, while the slots and tabs of their paths keep the thickness of the material: a slot stays as wide as the material and a tab stands out as far, about its middle line or its base, while everything else scales. With fit, every slot becomes the thickness and the fit wide and every tab stands out by the thickness, as for a new material. For a kit drawn for another thickness, from says how wide its slots are now: every slot of that width, within 0.2 mm, becomes as wide as the material, and every tab stands out by it, without a size, nothing else changing; a slot drawn as a rectangle of its own in a part too, but not a box or a kit of add_mechanism (stayed), which update_box and update_mechanism change. The size: a factor (scale), or a width or a height of the box of what they draw, which keep the proportions; one way only, as slots don't keep both ways. A slot is a pair of straight edges facing each other across about the thickness, the notch of an outline or a hole; a tab a protrusion whose two sides are about as long as the material is thick. A slot drawn as an object of its own just scales. transform_objects with keep_slots does the same. One step that undo takes back. Returns the box of each after it, its factors, and how many slots and tabs kept their width.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe(
          "Ids or names of objects, of groups or of layers, which stand for all their objects",
        ),
      ...keepSlotsInput,
    },
    readOnly: false,
    run: (workspace, { ids, ...wanted }) =>
      keepSlotsStep(workspace, ids, wanted),
  }),
  tool({
    name: "remove_objects",
    title: "Remove objects",
    description:
      "Removes the objects with the ids or names, and groups with all their objects, as one step that undo takes back. Locked ones are refused.",
    input: { ids: z.array(z.string()).min(1).describe(GROUPED) },
    readOnly: false,
    run: (workspace, { ids }) => {
      const document = workspace.history.document;
      const named = ids.map((ref) => namedOf(document, ref, { layers: true }));
      const found = [...new Set(named.flatMap((each) => each.ids))];
      noLocked(document, found);
      // A group that holds nothing then goes as well, and one named that held nothing.
      const hollow = named.flatMap((each) =>
        each.kind === "group" && each.ids.length === 0 ? [each.id] : [],
      );
      step(workspace, `Remove ${found.length} object(s)`, [
        ...found.map((id): Operation => ({ type: "remove-object", id })),
        ...[...new Set([...emptiedGroups(document, found), ...hollow])].map(
          (id): Operation => ({ type: "remove-group", id }),
        ),
      ]);
      return listedIds("removed", found);
    },
  }),
  tool({
    name: "list_materials",
    title: "List the materials",
    description:
      "The materials of the user's library, which set_material takes: Promptline's, as the user edited them, and the user's own (own: true), each with its id, its name in English and German, its label as every material picker of the window shows it (the name, with the thickness after it where the name lacks it), its thickness and kerf in mm, kerfMeasured where a kerf test or the user told the kerf, which is an estimate without it, kerfs with the kerf measured for a laser module, which counts there in place of kerf, and for each process (cut, score, engrave-vector, engrave-raster) its presets, first the standard values, then the user's own such as Dark, each with power in %, speed in mm/s and passes, for the CO2 of 55 W or the module that a preset names, which alone runs it; under modules the standard values for another module, such as 20@blue, where it has them; and how many example photos the recognition of a photo of the bed compares with. Also the material of the drawing, and whether the library has it.",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const library = libraryOf(workspace);
      const document = workspace.history.document;
      const chosen = chosenMaterial(document, library);
      const own = chosen?.material;
      return {
        materials: library.map(materialEntry),
        drawing: chosen
          ? {
              id: chosen.id,
              name: chosen.name,
              inLibrary: !!own,
              // The preset that each layer's values are, or null for values of its own.
              layers: own
                ? document.layers.map((layer) => {
                    const preset = matchingPreset(
                      own,
                      layer,
                      moduleOf(layer, modulesHere(workspace)),
                    );
                    return {
                      id: layer.id,
                      process: layer.process,
                      preset: preset ? (preset.name ?? "standard") : null,
                    };
                  })
                : [],
            }
          : null,
      };
    },
  }),
  tool({
    name: "set_material",
    title: "Set the material",
    description: `Sets the material of the drawing, of the user's library as list_materials lists it, and what the laser does on each layer for it, by the process of the layer: the standard power, speed and passes for the module of the X1 that runs the layer (set_laser_modules chooses them: the CO2 of 55 W unless the user chose another; the diode of 20 W has values where Promptline knows them), and on each layer to cut the kerf of the material on that module, which every export makes up for, so that joints such as the fingers of a box fit; the export to xTool Studio gives them its objects. Promptline's materials: ${MATERIALS.map((each) => `${each.id} (${each.name.en})`).join(", ")}; the user's own begin with own-. They are starting values: a test grid of the material tells the best, and apply_preset takes a preset of the user's. The cells of a material test and the layers of an inlay keep theirs, and the comb of a kerf test takes no kerf. Where no layer has a process that the material has values for, it sets the material alone, as the window's pickers do, so that the drawing still names it. Returns the layers set, none in that case.`,
    input: {
      material: z
        .string()
        .describe("The id of a material, as list_materials names it"),
    },
    readOnly: false,
    run: (workspace, { material }) => {
      const made = chooseMaterialEdit(
        workspace.history.document,
        materialById(workspace, material),
        "en",
        modulesHere(workspace),
      );
      step(workspace, made.label, made.operations);
      return { layers: made.layers };
    },
  }),
  tool({
    name: "add_material",
    title: "Add a material",
    description:
      "Adds a material of the user's own to the library, which holds for every project: its name, its thickness, its kerf where it is cut, and the standard values of its processes; from takes those of another material first, which the values given then change. Returns its id, such as own-oak-4-mm.",
    input: {
      name: z.string().min(1).max(MAX_MATERIAL_NAME),
      thickness: mm("The thickness").positive().max(MAX_THICKNESS),
      kerf: mm("The width that a cut burns away, 0 for none")
        .min(0)
        .max(2)
        .optional(),
      laser: processValues.optional(),
      from: z
        .string()
        .optional()
        .describe("The id of a material whose values it starts from"),
      price: priceInput.optional(),
    },
    readOnly: false,
    run: (workspace, { name, thickness, kerf, laser, from, price }) => {
      const library = changingLibrary(workspace);
      const base = from ? startOfMaterial(materialById(workspace, from)) : null;
      const values = patchedLaser(base?.laser ?? {}, laser);
      if (Object.keys(values).length === 0) {
        throw new DocumentError(
          "A new material needs the values of one process at least, or a material to start from.",
        );
      }
      const given = kerf ?? base?.kerf;
      const made = library.add(name, {
        thickness,
        laser: values,
        ...(given ? { kerf: given } : {}),
      });
      if (price) {
        library.save({
          ...made,
          price: materialPriceFrom(price) as MaterialPrice,
        });
      }
      return { id: made.id, name: made.name.en };
    },
  }),
  tool({
    name: "update_material",
    title: "Change a material",
    description:
      "Changes a material of the library: its name, its thickness, its kerf, the standard values of its processes, null taking a process away, or its price, which quote_price reckons with: per sheet of a size, per m² or per piece, null taking it away. A kerf given counts as measured, as the slot of make_kerf_test that fits tells it or the user names it, so give one only from them, and with module for the laser module that cut the test, as each burns away another width: it is kept for that module alone (kerfs), and null takes it away again; without module it counts for every module that has none of its own (kerfMeasured). Where the drawing is of the material, the answer says what apply_kerf would bring to it. A material of Promptline's keeps the user's change, until restore_materials brings it back as it came.",
    input: {
      id: z.string(),
      name: z.string().min(1).max(MAX_MATERIAL_NAME).optional(),
      thickness: mm("The thickness").positive().max(MAX_THICKNESS).optional(),
      kerf: mm(
        "The width that a cut burns away, 0 for none; null with module takes the kerf of that module away",
      )
        .min(0)
        .max(2)
        .nullable()
        .optional(),
      module: z
        .enum(LASER_MODULES)
        .optional()
        .describe(
          "The laser module whose kerf it is, as make_kerf_test returns it",
        ),
      laser: processValues.optional(),
      price: priceInput.optional(),
    },
    readOnly: false,
    run: (workspace, { id, name, thickness, kerf, module, laser, price }) => {
      if (module !== undefined && kerf === undefined) {
        throw new DocumentError(
          "module says whose kerf it is: give the kerf with it.",
        );
      }
      const library = changingLibrary(workspace);
      const before = materialById(workspace, id);
      const { price: had, ...material } =
        kerf === undefined ? before : withMaterialKerf(before, kerf, module);
      const priced = price === undefined ? had : materialPriceFrom(price);
      library.save({
        ...material,
        ...(name === undefined ? {} : { name: { en: name, de: name } }),
        ...(thickness === undefined ? {} : { thickness }),
        laser: patchedLaser(material.laser, laser),
        ...(priced ? { price: priced } : {}),
      });
      // What of the drawing of this material would take the new kerf.
      const document = workspace.history.document;
      const plan =
        kerf !== undefined &&
        chosenMaterial(document, libraryOf(workspace))?.id === material.id
          ? kerfPlan(document, kerfOfMaterial(material, modulesHere(workspace)))
          : null;
      return {
        id,
        // The price in the answer only where the call changed it.
        ...(price === undefined ? {} : { price: priced ?? null }),
        ...(plan && plan.changes.length > 0
          ? {
              design: {
                changes: plan.changes,
                hint: `The drawing is of this material: apply_kerf brings what changes lists to ${plan.kerfs.join(" and ")} mm in one step; offer it to the user, or do it where they asked for it.`,
              },
            }
          : {}),
      };
    },
  }),
  tool({
    name: "remove_material",
    title: "Delete a material",
    description:
      "Deletes a material from the user's library: one of the user's own goes for good, with its presets and example photos; one of Promptline's is hidden until restore_materials. A drawing that names it keeps its values and its name.",
    input: { id: z.string() },
    readOnly: false,
    run: (workspace, { id: ref }) => {
      const library = changingLibrary(workspace);
      const { id } = materialById(workspace, ref);
      library.remove(id);
      return { removed: id };
    },
  }),
  tool({
    name: "restore_materials",
    title: "Restore Promptline's materials",
    description:
      "Brings Promptline's materials back as they came: those deleted, and those changed, presets and example photos of them included. The user's own materials stay.",
    input: {},
    readOnly: false,
    run: (workspace) => {
      changingLibrary(workspace).restore();
      return { materials: libraryOf(workspace).length };
    },
  }),
  tool({
    name: "save_preset",
    title: "Save a layer's values as a preset",
    description:
      "Keeps what the laser does on a layer, or on a cell of a material test, its power, speed and passes, for an engraving its lines, dots and beam too, and for a cut its kerf, as a preset of the process under a name, such as Dark, for the module of the X1 that runs the layer, in place of a preset of the same name for that module: of the material named, else the one that the cell's test tests, else the drawing's. The layers panel then offers it for every layer of that process on that module.",
    input: {
      layer: z
        .string()
        .optional()
        .describe("The id or the name of the layer, where no cell is named"),
      cell: z
        .string()
        .optional()
        .describe(
          "The id of a cell of a material test, as make_material_test returns them",
        ),
      name: z.string().min(1).max(MAX_PRESET_NAME),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the test's or the drawing's"),
    },
    readOnly: false,
    run: (workspace, { layer: ref, cell, name, material: id }) => {
      const library = changingLibrary(workspace);
      const document = workspace.history.document;
      const found = cell ? testCellOf(document, cell) : null;
      if (cell && !found) {
        throw new DocumentError(
          `${cell} is no cell of a material test: name a square or a circle of a grid that make_material_test made.`,
        );
      }
      if (!(found || ref)) {
        throw new DocumentError(
          "Name the layer whose values to keep, or the cell of a material test.",
        );
      }
      const material = materialFor(workspace, id ?? found?.material?.id);
      const layer = found ? found.layer : layerNamed(document, ref as string);
      if (!(MATERIAL_PROCESSES as readonly Process[]).includes(layer.process)) {
        throw new DocumentError(
          `The layer ${layer.name} has no process of the laser; a preset is of cut, score, engrave-vector or engrave-raster.`,
        );
      }
      if (!layer.laser) {
        throw new DocumentError(
          `The layer ${layer.name} has no values of the laser to keep: set them first.`,
        );
      }
      const module = moduleOf(layer, modulesHere(workspace));
      const made = withPreset(
        material,
        layer.process,
        name,
        layer.laser,
        layer.kerf,
        module,
      );
      library.save(made.material);
      return {
        material: material.id,
        process: layer.process,
        module,
        preset: { id: made.preset.id, name: made.preset.name },
      };
    },
  }),
  tool({
    name: "apply_preset",
    title: "Apply a preset to layers",
    description:
      "Sets layers to a preset of their process, by its name, such as Dark, or standard for the material's own values, of the drawing's material unless another is named, and only one for the module that runs the layer: all that the laser does on them, in place of their values, and for a cut the kerf where the preset has one; as one step.",
    input: {
      layers: z
        .array(z.string())
        .min(1)
        .describe("The ids or the names of the layers"),
      preset: z.string().min(1),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the drawing's"),
    },
    readOnly: false,
    run: (workspace, { layers, preset: name, material: id }) => {
      const material = materialFor(workspace, id);
      const document = workspace.history.document;
      const operations = layers.flatMap((ref) => {
        const layer = layerNamed(document, ref);
        const module = moduleOf(layer, modulesHere(workspace));
        const preset = presetNamed(material, layer.process, name, module);
        const other = ownPresetNamed(material, layer.process, name)?.module;
        if (!preset && other) {
          throw new DocumentError(
            `The preset ${name} of ${material.name.en} is for the ${MODULE_NAMES[other]}, and the ${MODULE_NAMES[module]} runs ${layer.name}, which its power doesn't suit: make_material_test finds the values for it.`,
          );
        }
        if (!preset) {
          throw new DocumentError(
            `${material.name.en} has no preset ${name} for ${layer.process}, the process of ${layer.name}: list_materials names its presets.`,
          );
        }
        return presetEdit(
          document,
          layer.id,
          material,
          preset.id,
          modulesHere(workspace),
        ).operations;
      });
      step(
        workspace,
        `Apply the preset ${name} of ${material.name.en}`,
        operations,
      );
      return { layers: operations.length };
    },
  }),
  tool({
    name: "rename_preset",
    title: "Rename a preset",
    description:
      "Gives a preset of the user's another name, which no other preset of its process has, or with remove deletes it; of the drawing's material unless another is named.",
    input: {
      process: z.enum(MATERIAL_PROCESSES),
      preset: z.string().min(1).describe("Its name or id"),
      name: z
        .string()
        .min(1)
        .max(MAX_PRESET_NAME)
        .optional()
        .describe("The new name"),
      remove: z.boolean().optional().describe("Deletes the preset"),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the drawing's"),
    },
    readOnly: false,
    run: (
      workspace,
      { process: chosen, preset: ref, name, remove, material: id },
    ) => {
      const library = changingLibrary(workspace);
      const material = materialFor(workspace, id);
      const preset = ownPresetNamed(material, chosen, ref);
      if (!preset) {
        throw new DocumentError(
          `${material.name.en} has no preset ${ref} of the user's for ${chosen}.`,
        );
      }
      if (remove) {
        library.save(withoutPreset(material, chosen, preset.id));
        return { removed: preset.name };
      }
      if (name === undefined) {
        throw new DocumentError("Give the new name, or remove: true.");
      }
      library.save(renamedPreset(material, chosen, preset.id, name));
      return { renamed: preset.name, name };
    },
  }),
  tool({
    name: "add_material_sample",
    title: "Keep an example photo of a material",
    description:
      "Keeps an example photo of a material of the library, which the recognition of a photo of the bed compares with from then on, so that it suggests the user's own material: from the photo of the bed under the drawing, the rectangle given in mm on the artboard, else the zone where material was found, else the whole photo; or from a picture file that the user sent with a message of the chat, its middle. A photo of the bed under the fill light is the better example. Returns how many the material has. With remove, it deletes the example photo of that number instead, counted from 1 in the order that the library shows them, the oldest first, as its button in the library does; list_materials says how many a material has.",
    input: {
      material: z.string().describe("The id of the material"),
      file: z
        .string()
        .optional()
        .describe("The path of a PNG, JPEG or WebP sent with the chat"),
      x: mm("The left edge of the part of the bed photo").optional(),
      y: mm("The top edge").optional(),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      remove: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The number of an example photo to delete, from 1, the oldest first",
        ),
    },
    readOnly: false,
    run: (workspace, { material, file, x, y, width, height, remove }) => {
      const library = changingLibrary(workspace);
      if (remove !== undefined) {
        if ([file, x, y, width, height].some((each) => each !== undefined)) {
          throw new DocumentError(
            "remove deletes an example photo: name no file or part of the bed with it.",
          );
        }
        const kept = materialById(workspace, material);
        const samples = kept.samples ?? [];
        const sample = samples[remove - 1];
        if (!sample) {
          throw new DocumentError(
            samples.length === 0
              ? `${material} has no example photo to delete.`
              : `${material} has ${samples.length} example photo(s): remove takes a number from 1 to ${samples.length}.`,
          );
        }
        const left = library.save(withoutSample(kept, sample.id));
        return { material: kept.id, samples: left.samples?.length ?? 0 };
      }
      const { id } = materialById(workspace, material);
      let made: Material;
      if (file) {
        if (!workspace.attachment) {
          throw new DocumentError(
            "This client has no files of the chat: only Promptline's chat sends them.",
          );
        }
        made = library.sampleFromFile(id, workspace.attachment(file));
      } else {
        const marked =
          x !== undefined &&
          y !== undefined &&
          width !== undefined &&
          height !== undefined
            ? { x, y, width, height }
            : null;
        if (
          !marked &&
          [x, y, width, height].some((each) => each !== undefined)
        ) {
          throw new DocumentError(
            "Give the part of the bed photo by x, y, width and height together, or none of them.",
          );
        }
        made = library.sampleFromBed(
          id,
          canvasBed(workspace.history.document),
          marked,
        );
      }
      // The material has the example photo just kept, at least.
      return {
        material: id,
        samples: (made.samples as readonly unknown[]).length,
      };
    },
  }),
  tool({
    name: "list_templates",
    title: "List my templates",
    description:
      "The user's own templates of the library of Promptline, by their names, each with its fields: the placeholders of its texts, such as Name for {Name}, and its parameters that are numbers, with their values. insert_template puts one into the drawing.",
    input: {},
    readOnly: true,
    run: (workspace) => ({
      templates: templatesOf(workspace)
        .list()
        .map((template) => {
          const fields = templateFields(template.document);
          return {
            name: template.name,
            objects: Object.keys(template.document.objects).length,
            texts: fields.texts,
            parameters: fields.parameters,
          };
        }),
    }),
  }),
  tool({
    name: "insert_template",
    title: "Insert one of my templates",
    description:
      'Puts a template of the user\'s library into the drawing as one step, such as "take my template Door sign with the name Probe": its texts say the values given where they say {Name} or another field, its parameters take the numbers given, and the rest stays as the template has it. Its objects go onto the open layers that make them alike (the same process, kiss or die cut, tool and material ironed on), or onto new ones, as a group named after it (or in its own groups), with their left edge at x and their top edge at y where given, else where they were. A parameter that the drawing has already comes in under a name with a number, such as width_2. Returns the ids of the objects.',
    input: {
      name: z.string().min(1).describe("The name of the template"),
      values: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe(
          "The values of its fields by their names: words for the placeholders of the texts, numbers or formulas for the parameters",
        ),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
    },
    readOnly: false,
    run: async (workspace, { name, values, x, y }) => {
      const template = templateNamed(templatesOf(workspace), name);
      const document = workspace.history.document;
      const given = Object.fromEntries(
        Object.entries(values ?? {}).map(([key, value]) => [
          key,
          String(value),
        ]),
      );
      // The fonts of the texts that say other words, for their outlines.
      const kept = {
        ...document,
        fonts: { ...template.document.fonts, ...document.fonts },
      };
      const fonts = new Map<string, OutlineFont>();
      for (const object of Object.values(template.document.objects)) {
        if (
          object.kind === "text" &&
          filled(object.text, given) !== object.text &&
          !fonts.has(object.fontFamily)
        ) {
          fonts.set(
            object.fontFamily,
            await fontFor(workspace, kept, object.fontFamily),
          );
        }
      }
      const made = insertTemplateEdit(
        document,
        template,
        given,
        (object, words) =>
          textOutline(
            fonts.get(object.fontFamily) as OutlineFont,
            words,
            object.fontSize,
            straightLayout(object),
          ),
        { x, y },
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return listedIds("ids", made.ids);
    },
  }),
  tool({
    name: "save_template",
    title: "Save a template",
    description:
      "Keeps objects, named by ids or names, or the whole drawing, as a template of the user's library under a name, in place of one of the same name; texts that say {Name} or another placeholder and the parameters of their formulas become its fields. Returns its name and its fields.",
    input: {
      name: z.string().min(1).max(MAX_TEMPLATE_NAME),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects or their groups, else all of them",
        ),
    },
    readOnly: false,
    run: (workspace, { name, ids }) => {
      const document = workspace.history.document;
      const saved = templatesOf(workspace).save(
        name,
        templateOf(document, idsOf(document, ids ?? [])),
      );
      return { name: saved.name, ...templateFields(saved.document) };
    },
  }),
  tool({
    name: "rename_template",
    title: "Rename a template",
    description:
      "Gives a template of the user's library another name, which no other has, or with remove deletes it for good, which undo doesn't bring back: only where the user asked for it. What was put into drawings from it stays as it is.",
    input: {
      template: z.string().min(1).describe("Its name"),
      name: z
        .string()
        .min(1)
        .max(MAX_TEMPLATE_NAME)
        .optional()
        .describe("The new name"),
      remove: z.boolean().optional().describe("Deletes the template"),
    },
    readOnly: false,
    run: (workspace, { template: ref, name, remove }) => {
      const library = templatesOf(workspace);
      const template = templateNamed(library, ref);
      if (remove) {
        library.remove(template.id);
        return { removed: template.name };
      }
      if (name === undefined) {
        throw new DocumentError("Give the new name, or remove: true.");
      }
      return {
        renamed: template.name,
        name: library.rename(template.id, name).name,
      };
    },
  }),
  tool({
    name: "start_variants",
    title: "Start variants side by side",
    description:
      "Starts two or three variants of a design side by side, for the user to choose from, as one step: the objects named, else all of them, become variant A where they are on the artboard, and a copy of them each other variant beside it to the right, its place as far further as the artboard is wide and 20 mm more, its objects named with its letter, such as Frame B. Change each variant with the other tools, by the ids returned; put_in_variant moves objects drawn on the artboard into one. In a drawing without objects, the variants start empty. The user picks one with a click on the canvas, or pick_variant keeps the one they name. Returns the variants, each with the x where its place begins and the ids of its objects.",
    input: {
      count: z.number().int().min(2).max(3).describe("How many variants"),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects of the design or their groups, else all objects",
        ),
    },
    readOnly: false,
    run: (workspace, { count, ids }) => {
      const document = workspace.history.document;
      const made = startVariantsEdit(
        document,
        idsOf(document, ids ?? []),
        count as 2 | 3,
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      return {
        variants: made.variants.map((variant) => ({
          ...variant,
          ...listedIds("ids", variant.ids),
        })),
      };
    },
  }),
  tool({
    name: "put_in_variant",
    title: "Put objects into a variant",
    description:
      "Puts objects into a variant as one step, each moved across by as far as the place of the variant lies from where it is: objects drawn on the artboard into the place of B or C beside it, or from one variant into another. Returns their ids.",
    input: {
      variant: z.enum(VARIANTS),
      ids: z.array(z.string()).min(1).describe(GROUPED),
    },
    readOnly: false,
    run: (workspace, { variant, ids }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const made = putInVariantEdit(document, found, variant);
      step(workspace, made.label, made.operations);
      return listedIds("ids", found);
    },
  }),
  tool({
    name: "pick_variant",
    title: "Take a variant",
    description:
      'Keeps the variant that the user chose, such as "take B", as one step that undo takes back: its objects move onto the artboard and lose their letter, and the objects of the other variants go. Returns the ids kept.',
    input: { variant: z.enum(VARIANTS) },
    readOnly: false,
    run: (workspace, { variant }) => {
      const made = pickVariantEdit(workspace.history.document, variant);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return listedIds("kept", made.ids);
    },
  }),
  tool({
    name: "make_series",
    title: "Make a series of a design",
    description:
      "Makes a series of a design, such as a name plate for each name of a list or each order of a table: the design (the objects named, else all of them) takes the first line, a copy takes each other, and the texts of each say the values of its line where they say {Name} or the name of another column. Lines are one value each, or a table whose first line names the columns, split by tabs, semicolons or commas; file takes them from a file of the chat, such as a CSV of orders. All copies are nested on the artboard, each a group of its own; with onPieces, each line goes onto a piece of its own that the camera of the X1 found on the bed instead, in the order that a reader goes, rows from the top and each from the left: in the middle of the piece, turned with it, made smaller where the piece is smaller, never larger. Returns how many there are, and how many didn't fit; on pieces also the names of the lines that found no piece, how many pieces stay empty, and how many copies were made smaller.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe("Ids or names of the objects of the design, or of its group"),
      lines: z.string().optional().describe("The names, or a table of orders"),
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of the chat with the lines, such as a CSV",
        ),
      onPieces: z
        .boolean()
        .optional()
        .describe(
          "Whether each line goes onto a piece of its own that the camera of the X1 found on the bed, rather than nested on the artboard; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, lines, file, onPieces }) => {
      const document = workspace.history.document;
      const design = idsOf(document, ids ?? Object.keys(document.objects));
      if (file !== undefined && !workspace.attachment) {
        throw new DocumentError("Only the chat of Promptline sends files.");
      }
      const input =
        file === undefined
          ? (lines ?? "")
          : orderFileText(
              (workspace.attachment as (file: string) => Uint8Array)(file),
            );
      const rows = seriesRows(input, placeholders(document, design));
      // The fonts of the texts, for their outlines with the new words.
      const fonts = new Map<string, Awaited<ReturnType<typeof fontFor>>>();
      for (const id of design) {
        const object = document.objects[id];
        if (object?.kind === "text" && !fonts.has(object.fontFamily)) {
          fonts.set(
            object.fontFamily,
            await fontFor(workspace, document, object.fontFamily),
          );
        }
      }
      const words = (object: TextObject, words: string) =>
        outlineOf(
          fonts.get(object.fontFamily) as Awaited<ReturnType<typeof fontFor>>,
          words,
          object.fontSize,
          straightLayout(object),
        );
      if (onPieces) {
        const laid = piecesSeriesEdit(document, design, rows, words);
        step(workspace, laid.label, laid.operations);
        return {
          copies: laid.placed,
          left: laid.unplaced.length,
          unplaced: laid.unplaced,
          empty: laid.empty,
          smaller: laid.smaller,
        };
      }
      const made = seriesEdit(document, design, rows, words);
      step(workspace, made.label, made.operations);
      return { copies: rows.length, left: made.left };
    },
  }),
  tool({
    name: "personalize_design",
    title: "Personalise a design for a list of names",
    description: `Makes the same design once for each name of a list, such as a Christmas bauble with another name on each: use it, rather than copies and booleans by hand, wherever the name is a text of the design. The template (a group, or the objects of the design) takes the first name, a copy each other, each a group named after its name. The name takes the place of the words of the text named by text (the only text of the design, or the one whose words are the name of a column, unless given), in their font and in the middle of where they were: as large as they were, smaller where it is longer, so that it never runs over their width (fit box; width gives a wider room in mm), or over a closed shape of the design (fit shape, in its middle; the smallest shape around the text unless shape names one); fit none keeps their size whatever the length. A text along a curve or bent by a radius stays on it. rows fill several texts, a column each: a text whose words are the name of a column, or that says {Column}, takes it by itself, and columns gives the others; file reads the names, or a table with a first line of columns, from a file of the chat, such as a CSV. The copies are nested by their shapes onto the plates beside the app, which shows each copy and each way as it comes; all of it is one step that undo takes back. With nest false they go in rows at once; with plates false onto the first plate only; with onPieces onto the pieces that the camera of the X1 found on the bed. With preview, nothing changes: it only says what would become of the names. Returns how many names; those that kept less than ${SHRUNK * 100} % of the size, in percent; those with characters that the font lacks, which would draw as empty boxes (tell the user, or take another font); those that didn't fit into their shape and took the width of the words instead; and, once made, each copy with its group, how many no plate took, and how many plates the drawing takes.`,
    input: {
      template: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects of the design, or of its group"),
      text: z
        .string()
        .optional()
        .describe("Id or name of the text of the design that takes the names"),
      names: z
        .array(z.string().min(1))
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe("The names, a copy for each"),
      rows: z
        .array(z.record(z.string(), z.string()))
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe(
          'Rows of a table, a copy for each, each with the value of each column, such as {"Name": "Anna", "Datum": "24.12."}',
        ),
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of the chat with the names, one per line, or a table, such as a CSV",
        ),
      columns: z
        .record(z.string(), z.string())
        .optional()
        .describe(
          "The column of the rows that each text takes, by the id or the name of the text",
        ),
      fit: z
        .enum(["box", "shape", "none"])
        .optional()
        .describe(
          "Into the width of the words (box, unless given), into a closed shape (shape), or at their size (none)",
        ),
      width: mm(
        "The width that the names fit into, that of the words of the text unless given",
      )
        .positive()
        .optional(),
      shape: z
        .string()
        .optional()
        .describe(
          "Id or name of the closed shape that the names fit into with fit shape",
        ),
      margin: mm("The space from the edge of the shape, 2 unless given")
        .nonnegative()
        .optional(),
      nest: z
        .boolean()
        .optional()
        .describe(
          "Whether the copies are nested by their shapes, true unless given; false lays them in rows at once",
        ),
      plates: z
        .boolean()
        .optional()
        .describe(
          "Whether what doesn't fit goes onto further plates, true unless given",
        ),
      onPieces: z
        .boolean()
        .optional()
        .describe(
          "Whether each name goes onto a piece of its own that the camera of the X1 found on the bed, false unless given",
        ),
      preview: z
        .boolean()
        .optional()
        .describe(
          "Whether only to say what would become of the names, false unless given",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        template,
        text,
        names,
        rows,
        file,
        columns,
        fit,
        width,
        shape,
        margin,
        nest,
        plates,
        onPieces,
        preview,
      },
    ) => {
      const document = workspace.history.document;
      const design = idsOf(document, template);
      const objectOf = (ref: string) =>
        namedOf(document, ref, { groups: false }).id;
      const main = text === undefined ? undefined : objectOf(text);
      if (file !== undefined && !workspace.attachment) {
        throw new DocumentError("Only the chat of Promptline sends files.");
      }
      // A plain list fills the first placeholder of the text, else the column Name.
      const column =
        placeholders(document, main ? [main] : design)[0] ?? NAME_COLUMN;
      const table: readonly SeriesRow[] =
        file !== undefined
          ? nameTable(
              orderFileText(
                (workspace.attachment as (file: string) => Uint8Array)(file),
              ),
              columnHints(document, design),
              [NAME_COLUMN, ...placeholders(document, design)],
            ).rows
          : (rows ?? (names ?? []).map((name) => ({ [column]: name })));
      const ask = {
        design,
        text: main,
        rows: table,
        texts: columns
          ? Object.fromEntries(
              Object.entries(columns).map(([ref, each]) => [
                objectOf(ref),
                each,
              ]),
            )
          : undefined,
        fit: (fit === "none"
          ? { kind: "none" }
          : { kind: "box", width }) as PersonalFit,
      };
      let request = personalRequest(document, ask);
      if (fit === "shape") {
        const around =
          shape === undefined
            ? shapesAround(document, request.design, request.text)[0]
            : objectOf(shape);
        if (around === undefined) {
          throw new DocumentError(
            `${document.objects[request.text]?.name} lies in no closed shape of the design: name one with shape, or fit the names into the width of its words.`,
          );
        }
        request = personalRequest(document, {
          ...ask,
          text: request.text,
          fit: { kind: "shape", shape: around, margin },
        });
      }
      const system = workspace.fonts
        ? (family: string) => (workspace.fonts as FontSource).bytes(family)
        : undefined;
      if (preview) {
        return planProblems(
          await planOf(workspace.work ?? inlineWork, document, request, system),
        );
      }
      const outcome = await personalShown(
        nestingOf(workspace),
        workspace.history,
        {
          request,
          fonts: await personalFonts(document, request, system),
          layout: onPieces ? "pieces" : nest === false ? "rows" : "nest",
          limit: plates === false ? 1 : undefined,
        },
        (look) => workspace.progress?.(look),
        (made) => step(workspace, made.label, made.operations),
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The series ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing changed; make it again if the user still wants it.",
        );
      }
      const made = outcome.result;
      return {
        ...planProblems(made.lines),
        copies: made.copies,
        left: made.left,
        plates: made.plates,
        ...(made.unplaced
          ? {
              unplaced: made.unplaced,
              empty: made.empty,
              smaller: made.smaller,
            }
          : {}),
      };
    },
  }),
  tool({
    name: "add_registration_marks",
    title: "Add registration marks",
    description:
      "Adds registration marks for print and cut: filled circles at the corners of a plate, the one shown unless given, on a layer to print, which the camera of the C1, or of a laser after a printer, finds to lay the cut onto the print. Three leave the corner at the bottom right free, so that the camera knows which way the sheet lies. Returns their group.",
    input: {
      count: z.union([z.literal(3), z.literal(4)]).optional(),
      size: mm("The diameter of a mark, 5 unless given").positive().optional(),
      margin: mm("The distance of a mark from the edges, 5 unless given")
        .min(0)
        .optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { count, size, margin, plate }) => {
      const document = workspace.history.document;
      const made = registrationEdit(
        document,
        {
          count: count ?? DEFAULT_REGISTRATION.count,
          size: size ?? DEFAULT_REGISTRATION.size,
          margin: margin ?? DEFAULT_REGISTRATION.margin,
        },
        undefined,
        plateSheet(
          document,
          plate === undefined
            ? shownPlate(workspace)
            : plateNamed(document, plate),
        ),
      );
      step(workspace, made.label, made.operations);
      return { group: made.group };
    },
  }),
  tool({
    name: "make_sticker",
    title: "Make stickers",
    description: `Makes stickers of objects, named by ids or names, such as pictures freed of their background (remove_background frees a photo here on the computer): they are printed (print-and-cut), and a contour at a distance outside them, a picture's traced from what it shows, is cut on the first layer that cuts or a new one: one round each object, but one round all shapes of a group, and of those so near each other that their contours would meet, where a sticker of several shapes has no holes unless holes is true. ${HOLES} The print bleeds: a picture's edge pixels are carried outward to reach the bleed beyond the cut (1 mm unless given, 0 for none, which keeps a white rim of paper as wide as the distance), so that no white rim shows where the cut runs a little off; shapes printed by the C1 take xTool Studio's bleed. Add registration marks where a printer prints them before the laser cuts. Returns the ids of the cut contours and of the pictures that bleed.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      distance: mm("How far outside the cut runs, 2 unless given")
        .positive()
        .optional(),
      holes: holesInput,
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (workspace, { ids, distance, holes, bleed }) => {
      const document = workspace.history.document;
      const own = idsOf(document, ids);
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which computes the geometry.",
        );
      }
      const answer = await workspace.geometry(
        {
          kind: "contour",
          stickers: true,
          ids: own,
          distance: distance ?? 2,
          ...(holes === undefined ? {} : { holes }),
        },
        document,
      );
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The geometry can't be computed: ${answer.unavailable}.`,
        );
      }
      const made = stickerEdit(document, own, answer);
      if (!made) {
        throw new DocumentError("None of them has an outline to cut around.");
      }
      // The pictures bleed beyond the cut, in the same step.
      const bled = await bleedOf(
        workspace,
        document,
        own,
        distance ?? 2,
        bleed ?? DEFAULT_BLEED,
      );
      stillAsRead(workspace, document, own);
      step(workspace, made.label, [...bled, ...made.operations]);
      return {
        contours: made.operations.flatMap((operation) =>
          operation.type === "add-object" ? [operation.object.id] : [],
        ),
        ...(bled.length > 0
          ? { bled: bled.map((operation) => (operation as { id: string }).id) }
          : {}),
      };
    },
  }),
  tool({
    name: "add_weeding",
    title: "Add weeding lines and a frame",
    description:
      "Weeds a design of vinyl, named by ids or names: a frame around it at the margin, and lines through the empty space between its parts, across, down or both, halfway between two parts that lie one above the other or side by side, which run from the frame to the frame but stop the margin before any part, so that the waste around the design peels off in pieces. The frame and the lines come as a group on the layer that cuts the design, else the first layer that cuts, else a new one. Returns the group, the frame and the lines.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      margin: mm(
        "How far the frame and the lines keep from the parts, 3 unless given",
      )
        .positive()
        .max(MAX_WEEDING_MARGIN)
        .optional(),
      lines: z
        .enum(WEEDING_LINES)
        .optional()
        .describe(
          "Which way the lines run: across (horizontal), down (vertical) or both, both unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, margin, lines }) => {
      const document = workspace.history.document;
      const made = weedingEdit(document, idsOf(document, ids), {
        margin: margin ?? DEFAULT_WEEDING.margin,
        lines: lines ?? DEFAULT_WEEDING.lines,
      });
      step(workspace, made.label, made.operations);
      const [frame, path] = made.ids;
      return { group: made.group, frame, lines: path ?? null };
    },
  }),
  tool({
    name: "make_vinyl",
    title: "Cut a design in vinyl",
    description:
      "Cuts a design, named by ids or names, in vinyl on the C1: its shapes split by their colour (the fill, else the stroke) into a layer each that kiss-cuts the vinyl and leaves its carrier whole, each on a plate of its own, so that each colour is a job of its own for its own sheet of vinyl: the first colour where the design lies, each other on a new plate after the last, as far from the plate's corner. align marks (the default) gives each colour the same three registration marks outside the design, crosses at its corners, frame the same frame around it, none neither; each colour gets weeding lines (both unless given, or across, down, none) with the same frame. iron: true is heat transfer vinyl (iron-on): its layers go to xTool Studio mirrored, as it is cut from its back, and the answer has a note on the material for the user. A picture is refused: make it into shapes of its colours first (vectorize_picture). The laser of the X1 never cuts vinyl, which is PVC and gives off chlorine, and the O1 cuts nothing: a design on one of their plates is refused, whatever the artboard. The new plates are made on the machine of the design's plate. One step. Returns each colour with its layer, its plate counted from 1 and its ids, and the note.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      align: z
        .enum(VINYL_ALIGNS)
        .optional()
        .describe(
          "How the colours find each other: marks, the same registration marks, the default; frame, the same frame; none",
        ),
      weeding: z
        .enum(VINYL_WEEDING)
        .optional()
        .describe("The weeding lines of each colour: both unless given"),
      margin: mm(
        "How far the marks, the frame and the weeding keep from the design, 3 unless given",
      )
        .positive()
        .max(MAX_VINYL_MARGIN)
        .optional(),
      iron: z
        .boolean()
        .optional()
        .describe(
          "Whether it is heat transfer vinyl (iron-on), which goes to the C1 mirrored",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, ...given }) => {
      const document = workspace.history.document;
      const vinyl = {
        ...DEFAULT_VINYL,
        ...Object.fromEntries(
          Object.entries(given).filter(([, value]) => value !== undefined),
        ),
      } as Vinyl;
      const made = vinylEdit(document, idsOf(document, ids), vinyl);
      step(workspace, made.label, made.operations);
      return {
        colors: made.colors.map((color) => ({
          ...color,
          plate: color.plate + 1,
        })),
        ...(vinyl.iron ? { note: IRON_ON_NOTE } : {}),
      };
    },
  }),
  tool({
    name: "add_iron_on_template",
    title: "Make an iron-on template",
    description:
      "Makes templates that lay the pieces of heat transfer vinyl or transfer paper of the design onto a garment exactly where they go: each piece's own cut outline is a puzzle piece, and each template has a window for it, that outline as it lies on the garment with the clearance around (0.4 mm unless given, 0.3 to 0.5), which only that piece drops into. The windows of vinyl and of transfer paper are the outline as drawn, as the C1 cuts mirrored what is laid face down. A piece that carries print and would fit its window another way round, a circle or a square, gets a small notch in the margin of its cut outside the print, which its window matches; one without that margin is refused. The template finds its place without measuring: on a T-shirt its curved edge follows the collar and its notches meet the crease of the shirt folded in half; on a bag or a pillow its edge lies along the top edge; on a cap its edge follows the brim. One template for each layer that cuts a material ironed on, in the order of ironing, the lowest layer first, each on a plate of its own after the last, each window's number and the template's colour cut out as a stencil beside it. material baking-paper (the default) is cut on the C1 and stays on as it is ironed, under a second sheet; card on the C1, or plywood or acrylic of 3 mm on the X1, are for a series and lifted off after each piece is tacked. Refused where no layer is ironed on (make_vinyl with iron, or update_layer ironOn), the design is too wide for the garment, it comes over the collar, or a template is larger than its machine cuts. With guide (true unless false), the chat also gets a guide of one page as a PDF in the language given, each step with a picture: tell the user that it is there. Returns the machine that cuts the templates, each template with its plate counted from 1, its colour, its windows, the pieces that took a notch, how many windows found no room for their number, and whether it lies turned on its plate, notes on the materials, and the guide's file where it was made.",
    input: {
      garment: z
        .enum(IRON_GARMENTS)
        .optional()
        .describe(
          "What the design goes on: tshirt-kids (the default), tshirt-adult, tote, pillow, cap",
        ),
      size: z
        .string()
        .optional()
        .describe(
          `The size of the garment: tshirt-kids ${garmentSizes("tshirt-kids").join(", ")} (122-128 unless given); tshirt-adult ${garmentSizes("tshirt-adult").join(", ")} (M); tote ${garmentSizes("tote").join(", ")}; pillow ${garmentSizes("pillow").join(", ")}; cap ${garmentSizes("cap").join(", ")}`,
        ),
      placement: z
        .enum(IRON_PLACEMENTS)
        .optional()
        .describe(
          "Where on a T-shirt: chest, the middle of the chest (the default), left-chest, or back; a bag, a pillow and a cap take the middle",
        ),
      material: z
        .enum(TEMPLATE_MATERIALS)
        .optional()
        .describe(
          "What the template is of: baking-paper (the default, C1, stays on while ironing), card (C1), plywood or acrylic of 3 mm (X1)",
        ),
      distance: mm(
        "How far the design starts below the collar's lowest point, below the top edge of a bag or a pillow, or above the brim of a cap; the size's unless given, a pillow's design centred",
      )
        .min(MIN_DISTANCE)
        .max(400)
        .optional(),
      width: mm(
        "The width of the garment flat, which the design must fit; the size's unless given",
      )
        .min(100)
        .max(1000)
        .optional(),
      clearance: mm("The room between a piece and its window, 0.4 unless given")
        .min(MIN_CLEARANCE)
        .max(MAX_CLEARANCE)
        .optional(),
      guide: z
        .boolean()
        .optional()
        .describe(
          "Whether the chat also gets the guide as a PDF: true unless false",
        ),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe(
          "The language of the guide and of the names of the templates, the user's; en unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const garment = input.garment ?? DEFAULT_IRON_TEMPLATE.garment;
      const template: IronTemplate = {
        garment,
        size: input.size ?? defaultGarmentSize(garment),
        placement: input.placement ?? DEFAULT_IRON_TEMPLATE.placement,
        material: input.material ?? DEFAULT_IRON_TEMPLATE.material,
        clearance: input.clearance ?? DEFAULT_CLEARANCE,
        ...(input.distance === undefined ? {} : { distance: input.distance }),
        ...(input.width === undefined ? {} : { width: input.width }),
      };
      const language = input.language ?? "en";
      const names = ironTemplateNamesOf(language);
      const made = ironTemplateEdit(
        document,
        template,
        names,
        libraryOf(workspace),
        modulesHere(workspace),
      );
      step(workspace, made.label, made.operations);
      const materials = [
        ...new Set(made.plan.sheets.map((sheet) => sheet.layer.material)),
      ];
      let guide: string | undefined;
      if (input.guide !== false && workspace.offerGuide) {
        const text = textOf(language);
        const title = `${text("ironTemplate.title")}: ${text(`ironTemplate.garment.${garment}`)}`;
        const steps = ironGuideSteps(
          made.plan,
          template,
          names.colors,
          language,
        );
        guide = await workspace.offerGuide(
          ironGuideHtml(title, steps, language),
          guideFileName(title),
        );
      }
      return {
        machine: templateMachine(template.material),
        templates: made.templates.map((each) => ({
          plate: each.plate + 1,
          order: each.order,
          color: names.colors[each.name],
          layer: each.layer,
          windows: each.windows,
          notched: each.notched,
          unnumbered: each.unnumbered,
          turned: each.turned,
        })),
        notes: materials.map(ironOnNote),
        ...(guide ? { guide } : {}),
      };
    },
  }),
  tool({
    name: "add_sticker_sheet",
    title: "Fill a sticker sheet",
    description:
      "Fills a sheet at the top left of the artboard with copies of a sticker, named by ids or names: its print and its closed contour that cuts, the smallest one around the print where none is named. As many as fit within the edges at the gap, in rows shifted against each other and turned a quarter where that fits more; the sticker gives way to its copies, each a group. cut through cuts each sticker out through its backing, a loose piece, with a peel tab, a peel border or none; cut kiss kiss cuts them on the sheet and cuts its border through around them. The kiss cuts go on a layer below the cuts through, so that the C1 runs them first. Registration marks at the corners of the sheet where the sticker is printed. A picture of the sticker that doesn't bleed yet bleeds first (bleed, 1 mm beyond its cut unless given, 0 for none). Returns how many stickers, whether they turned, and the ids added.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      size: z
        .enum(SHEET_SIZES)
        .optional()
        .describe(
          "a4 (210 × 297 mm), a5 (148 × 210 mm), c1 (the mat of the C1, 304.8 mm square) or custom with width and height; a4 unless given",
        ),
      width: mm("The width of a custom sheet")
        .min(SHEET_SIDES[0])
        .max(SHEET_SIDES[1])
        .optional(),
      height: mm("The height of a custom sheet")
        .min(SHEET_SIDES[0])
        .max(SHEET_SIDES[1])
        .optional(),
      gap: mm("The space between the cuts of two stickers, 3 unless given")
        .positive()
        .max(MAX_GAP)
        .optional(),
      cut: z
        .enum(CUT_MODES)
        .optional()
        .describe(
          "through: each sticker cut out through its backing, through unless given; kiss: kiss cut on the sheet, whose border is cut through",
        ),
      peel: z
        .enum(PEELS)
        .optional()
        .describe(
          "How a sticker cut through peels: tab, a small round tab with a kiss cut across its base, tab unless given; border, cut through at a distance around it and kiss cut on its contour; or none",
        ),
      border: mm("The distance of a peel border, 1.5 unless given")
        .positive()
        .max(MAX_BORDER)
        .optional(),
      marks: z
        .boolean()
        .optional()
        .describe(
          "Registration marks at the corners of the sheet; where the sticker is printed unless given",
        ),
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const own = idsOf(document, input.ids);
      if (
        input.size === "custom" &&
        (input.width === undefined || input.height === undefined)
      ) {
        throw new DocumentError(
          "A sheet of its own takes a width and a height.",
        );
      }
      const sticker = stickerOf(document, own);
      const sheet = {
        ...DEFAULT_STICKER_SHEET,
        ...Object.fromEntries(
          Object.entries(input).filter(
            ([key, value]) =>
              key !== "ids" && key !== "bleed" && value !== undefined,
          ),
        ),
        marks: input.marks ?? printed(document, sticker),
      };
      const borders =
        sheet.cut === "through" && sheet.peel === "border"
          ? await outlinesAround(workspace, sticker.contours, sheet.border)
          : new Map<string, string>();
      // The pictures of the sticker bleed beyond its cut first, where they don't yet,
      // so that each copy bleeds.
      const bled = await bleedOf(
        workspace,
        document,
        sticker.objects,
        stickerGap(document, sticker),
        input.bleed ?? DEFAULT_BLEED,
      );
      stillAsRead(workspace, document, [
        ...own,
        ...sticker.objects,
        ...sticker.contours,
      ]);
      const made = stickerSheetEdit(
        applyAll(document, bled).document,
        own,
        sheet,
        STICKER_SHEET_NAMES,
        borders,
      );
      step(workspace, made.label, [...bled, ...made.operations]);
      return {
        stickers: made.count,
        turned: made.turned,
        ...listedIds("ids", made.ids),
      };
    },
  }),
  tool({
    name: "add_peel_tabs",
    title: "Add peel tabs",
    description:
      "Helps closed shapes, named by ids or names, peel as die-cut stickers that the C1 cuts through their backing. kind tab: the outline cut through gets a small round tab at its sharpest corner under 120°, else at its point farthest to the lower right, and a kiss cut across the tab's base closes the shape's own contour; a tab keeps 1 mm from the other outlines that cut, or takes the next spot; a shape where none fits stays. kind border: the shape becomes the kiss cut, and its outline at the distance is cut through. The kiss cuts go on a layer below the cuts through, so that the C1 runs them first. One step. Returns the ids added or moved, and the names of the shapes without a tab.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      kind: z
        .enum(["tab", "border"])
        .optional()
        .describe("A peel tab or a peel border, tab unless given"),
      width: mm("The width of a tab across its base, 5 unless given")
        .min(TAB_WIDTHS[0])
        .max(TAB_WIDTHS[1])
        .optional(),
      depth: mm("How far a tab reaches out, 3 unless given")
        .min(TAB_DEPTHS[0])
        .max(TAB_DEPTHS[1])
        .optional(),
      border: mm("The distance of a peel border, 1.5 unless given")
        .positive()
        .max(MAX_BORDER)
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, kind, width, depth, border }) => {
      const document = workspace.history.document;
      const own = idsOf(document, ids);
      const help: PeelHelp =
        kind === "border"
          ? { kind, border: border ?? DEFAULT_BORDER }
          : {
              kind: "tab",
              tab: {
                width: width ?? DEFAULT_TAB.width,
                depth: depth ?? DEFAULT_TAB.depth,
              },
            };
      const borders =
        help.kind === "border"
          ? await outlinesAround(
              workspace,
              peelable(document, own),
              help.border,
            )
          : new Map<string, string>();
      stillAsRead(workspace, document, own);
      const made = peelEdit(document, own, help, PEEL_NAMES, borders);
      step(workspace, made.label, made.operations);
      return { ids: made.ids, without: made.without };
    },
  }),
  tool({
    name: "estimate_price",
    title: "Estimate the price of the job",
    description:
      "Reckons what the design costs to make, by the rates of the settings of Promptline unless given: the material of the box around the parts of each plate, a back made of its front's (its price per m²), the time of the laser at the rate of an hour of the machine, the setup of the order once, and the markup in percent on all of it. Where the O1 prints or the C1 cuts any of it, the time is that of each step on its device, the O1's by the sweeps of its head and the C1's by its blade, and the ink of the O1 counts too, from the area that its colour and white cover, by the bottle as xTool Studio prices it. Returns each part of it, the time and cost of each device, the price per piece and the total for the quantity, all in the currency of the settings, which it names.",
    input: {
      quantity: z.number().int().min(1).max(MAX_QUANTITY).optional(),
      hourlyRate: z
        .number()
        .min(0)
        .optional()
        .describe("The price of an hour of the machine"),
      setupCost: z
        .number()
        .min(0)
        .optional()
        .describe("The price of the setup of an order"),
      materialPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a m² of material"),
      margin: z.number().min(0).optional().describe("The markup in percent"),
      colorInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a bottle of colour ink of the O1, of 125 ml"),
      whiteInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe(
          "The price of a bottle of rigid white ink of the O1, of 290 ml",
        ),
      flexibleWhiteInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe(
          "The price of a bottle of flexible white ink of the O1, of 290 ml",
        ),
      varnishInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a bottle of varnish of the O1, of 125 ml"),
    },
    readOnly: true,
    run: async (workspace, { quantity, ...given }) => {
      const base = workspace.rates?.() ?? DEFAULT_RATES;
      const ink = inkPrices(base);
      const rates: Rates = {
        hourlyRate: given.hourlyRate ?? base.hourlyRate,
        setupCost: given.setupCost ?? base.setupCost,
        materialPrice: given.materialPrice ?? base.materialPrice,
        margin: given.margin ?? base.margin,
        colorInkPrice: given.colorInkPrice ?? ink.colorInkPrice,
        whiteInkPrice: given.whiteInkPrice ?? ink.whiteInkPrice,
        flexibleWhiteInkPrice:
          given.flexibleWhiteInkPrice ?? ink.flexibleWhiteInkPrice,
        varnishInkPrice: given.varnishInkPrice ?? ink.varnishInkPrice,
      };
      // Off the main process: the time of the job of a large design takes long.
      const price = await (workspace.work ?? inlineWork).run("price", {
        document: leanDocument(workspace.history.document),
        rates,
        quantity: quantity ?? 1,
      });
      if (!price) {
        throw new DocumentError(
          "The design has no part that the machine makes.",
        );
      }
      const cents = (value: number) => Math.round(value * 100) / 100;
      return {
        quantity: price.quantity,
        currency: (workspace.quoteRates?.() ?? DEFAULT_SETTINGS).currency,
        rates,
        areaMm2: Math.round(price.area),
        seconds: Math.round(price.seconds),
        materialEach: cents(price.material),
        laserEach: cents(price.laser),
        inkEach: cents(price.ink),
        // The time and cost of each device, where the O1 or the C1 makes any of it.
        ...(price.devices
          ? {
              devices: price.devices.map((each) => ({
                device: deviceName(each.device) || each.device,
                seconds: Math.round(each.seconds),
                costEach: cents(each.cost),
              })),
            }
          : {}),
        setup: cents(price.setup),
        each: cents(price.each),
        total: cents(price.total),
      };
    },
  }),
  tool({
    name: "quote_price",
    title: "Quote the price of the job",
    description:
      "A quote of the design, for what to charge the user's customer, by the figures of the business in the settings of Promptline (under Quote: the machine rate and the labour rate per hour, the extra minutes once per order for setting up, sanding and packing, the margin and the VAT in percent, the currency) and the price of the drawing's material in the library (per sheet of a size, per m² or per piece, which update_material sets). Per plate: the material that its parts take, the rectangle around them with 5 mm all round, by the sheet its share of a sheet (never more than one where they fit on one), by the m² that area, by the piece one for each blank traced or scanned on it, else one, a plate of two sides once, with the time of both; and each machine that makes something on it, its time at the machine rate, and the ink of the O1. Per piece: the assembly at the labour rate, its minutes as given, else from the time of the newest assembly guide of the chat, else none. Then the totals of one piece and of the count, the extra minutes once: costs, margin, net, VAT and the total with it, and per piece; every amount in the currency, each line rounded to a cent. A figure that the settings or the library lack is never made up: needs says what the quote still needs, and its totals are null until then; ask the user for those figures, and set the price of a material with update_material, not the settings, which only the user sets. With pdf, the chat also gets the quote as a sober PDF to download, in the language given: tell the user that it is there. Returns the quote.",
    input: {
      count: z
        .number()
        .int()
        .min(1)
        .max(MAX_QUANTITY)
        .optional()
        .describe("How many pieces the order has, 1 unless given"),
      assemblyMinutes: z
        .number()
        .min(0)
        .max(MAX_ASSEMBLY_MINUTES)
        .optional()
        .describe(
          "The minutes of assembly and finishing of a piece, 0 for none; else the time of the newest assembly guide of the chat",
        ),
      pdf: z
        .boolean()
        .optional()
        .describe("Whether the chat also gets the quote as a PDF"),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe("The language of the PDF, English unless given"),
      design: z
        .string()
        .min(1)
        .max(100)
        .optional()
        .describe("The name of the design on the PDF, such as Clock kit"),
    },
    readOnly: true,
    run: async (
      workspace,
      { count, assemblyMinutes, pdf, language, design },
    ) => {
      const rates = workspace.quoteRates?.() ?? DEFAULT_SETTINGS;
      // Off the main process: the time of the job of a large design takes long.
      const job = await (workspace.work ?? inlineWork).run("quoteJob", {
        document: leanDocument(workspace.history.document),
        library: [...libraryOf(workspace)],
        inks: inkPrices(rates),
      });
      const guide = assemblyMinutes === undefined ? guideTime(workspace) : null;
      const quote = quoteOf(job, rates, {
        count: count ?? 1,
        assemblyMinutes: assemblyMinutes ?? guide?.minutes ?? null,
      });
      if (!pdf) {
        return quoteEntry(quote, assemblyMinutes, guide);
      }
      if (!workspace.offerQuote) {
        throw new DocumentError(
          "This client offers no PDF: only the chat of Promptline does. Give the quote in the chat instead.",
        );
      }
      const locale = language ?? "en";
      const name = design ?? textOf(locale)("window.untitled");
      const file = await workspace.offerQuote(
        quotePage(
          quote,
          { design: name, date: quoteDate(new Date(), locale) },
          locale,
        ),
        quoteFileName(name, locale),
      );
      return { ...quoteEntry(quote, assemblyMinutes, guide), pdf: file };
    },
  }),
  tool({
    name: "update_shape",
    title: "Change the numbers of a shape",
    description:
      "Changes the numbers of a parametric polygon, star or living hinge that add_shape made, as its fields in the inspector do, and draws its outline again from them, as one step: sides and radius of a polygon; points, outer and inner of a star; slit, bridge and spacing of a hinge. It refuses numbers that the shape doesn't have and numbers that it can't be drawn from, an object that is no such shape (update_object changes those, add_part and add_puzzle the parts) and one that is locked or lies on a locked layer. Returns its numbers and the box of what it draws after.",
    input: {
      id: z.string().describe("The id or name of the shape"),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The corners of a polygon"),
      radius: mm("The radius of the corners of a polygon")
        .positive()
        .optional(),
      points: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The points of a star"),
      outer: mm("The radius of the points of a star").positive().optional(),
      inner: mm("The radius of the inner corners of a star")
        .positive()
        .optional(),
      slit: mm("How long a slit of a hinge is").positive().optional(),
      bridge: mm("How much material stays between two slits of a hinge")
        .positive()
        .optional(),
      spacing: mm("How far the columns of slits of a hinge lie apart")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, ...asked }) => {
      const document = workspace.history.document;
      const object = document.objects[objectId(document, id)] as DrawObject;
      const generator = object.kind === "path" ? object.generator : undefined;
      const names =
        generator &&
        SHAPE_NUMBERS[generator.type as keyof typeof SHAPE_NUMBERS];
      if (!(generator && names)) {
        throw new DocumentError(
          `${object.name} is no polygon, star or hinge of numbers: update_object changes it, add_part and add_puzzle change a part.`,
        );
      }
      if (object.locked === true || layerHolding(document, object.id).locked) {
        throw new DocumentError(
          `${object.name} is locked or lies on a locked layer: unlock it first.`,
        );
      }
      const numbers = definedOf(asked);
      const given = Object.keys(numbers);
      const foreign = given.filter(
        (name) => !(names as readonly string[]).includes(name),
      );
      if (given.length === 0 || foreign.length > 0) {
        throw new DocumentError(
          `${given.length === 0 ? "Name the numbers to change" : `A ${generator.type} has no ${foreign.join(", ")}`}: those of a ${generator.type} are ${names.join(", ")}.`,
        );
      }
      const next = { ...generator, ...numbers } as Generator;
      const problem = generatorProblem(next);
      if (problem) {
        throw new DocumentError(`The ${generator.type} is wrong: ${problem}.`);
      }
      const after = step(workspace, `Change the ${generator.type}`, [
        {
          type: "update-object",
          id: object.id,
          patch: { generator: next, d: generatorPath(next) },
        },
      ]);
      return {
        id: object.id,
        type: generator.type,
        numbers: Object.fromEntries(
          names.map((name) => [name, (next as Record<string, unknown>)[name]]),
        ),
        ...boxAfter(after, [object.id]),
      };
    },
  }),
  tool({
    name: "add_part",
    title: "Add or change a part of the workshop",
    description:
      "Adds a parametric part to cut, which keeps its numbers and which the inspector changes, or with id changes the numbers of one there is. The parts and their numbers (lengths in mm), each with its default: gear (teeth 20, module 2, bore 5; involute teeth, centred at x, y), comb (material 3, slots 6, slotStep 0.05, slotDepth 8; a kerf test: each slot a step narrower than the material, the one that holds tight tells the kerf), dovetail (boardLength 80, boardBreadth 40, tails 3, tailDepth 6, tailAngle 10 degrees; two boards side by side, tails and sockets), tslot (screw 3, screwLength 12, nut 5.7, nutThickness 2.6, nutAt 5; the slot of a screw and its nut, open at the top at x, y, to subtract from the edge of a board), tag (tagLength 60, tagBreadth 25, tagCorner 4, hole 5), coaster (diameter 95, scallops 12, 0 for a plain circle; centred), slot (slotLength 20, slotWidth 6; round ends, centred, along x; the width at most the length). A number that the part doesn't have is refused, and so is an id of anything but such a part. Returns its id, its numbers and the box of what it draws.",
    input: {
      type: z.enum(PART_TYPES),
      numbers: z
        .record(z.string(), z.number())
        .optional()
        .describe("The numbers that differ from the defaults, by name"),
      id: z
        .string()
        .optional()
        .describe("The id or name of a part whose numbers change"),
      x: mm(`Where it goes across, ${unlessGiven(50)}`).optional(),
      y: mm(`Where it goes down, ${unlessGiven(50)}`).optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { type, numbers, id, x, y, layer }) => {
      const document = workspace.history.document;
      const before = id
        ? (document.objects[objectId(document, id)] as DrawObject)
        : undefined;
      const now = before?.kind === "path" ? before.generator : undefined;
      if (
        before &&
        !(PART_TYPES as readonly (string | undefined)[]).includes(now?.type)
      ) {
        throw new DocumentError(
          `${before.name} is no part of numbers, so add_part would draw over it: leave id out for a new part. update_shape changes a polygon, a star or a hinge, add_puzzle a puzzle, update_object anything else.`,
        );
      }
      if (before && (x ?? y ?? layer) !== undefined) {
        throw new DocumentError(
          "With id, add_part changes the numbers of the part alone: update_object moves it, and move_objects brings it onto another layer.",
        );
      }
      const known = Object.keys(PART_DEFAULTS[type]).filter(
        (key) => key !== "type",
      );
      const foreign = Object.keys(numbers ?? {}).filter(
        (key) => !known.includes(key),
      );
      if (foreign.length > 0) {
        throw new DocumentError(
          `A ${type} has no ${foreign.join(", ")}: its numbers are ${known.join(", ")}.`,
        );
      }
      const start = now?.type === type ? now : PART_DEFAULTS[type];
      const generator = { ...start, ...numbers, type } as Generator;
      const problem = generatorProblem(generator);
      if (problem) {
        throw new DocumentError(`The ${type} is wrong: ${problem}.`);
      }
      const answer = (after: Document, made: string) => ({
        id: made,
        numbers: Object.fromEntries(
          Object.entries(generator).filter(([key]) => key !== "type"),
        ),
        ...boxAfter(after, [made]),
      });
      if (before) {
        noLocked(document, [before.id]);
        const after = step(workspace, `Change the ${type}`, [
          {
            type: "update-object",
            id: before.id,
            patch: { generator, d: generatorPath(generator) },
          },
        ]);
        return answer(after, before.id);
      }
      const made = newId(document, "path");
      const place = newPlace(workspace, { x, y }, 50);
      const target = targetLayer(document, layer);
      const after = step(workspace, `Add a ${type}`, [
        {
          type: "add-object",
          layer: target,
          index: (
            document.layers.find((each) => each.id === target) as {
              objects: readonly string[];
            }
          ).objects.length,
          object: {
            id: made,
            kind: "path",
            name: made,
            transform: [1, 0, 0, 1, place.x, place.y],
            style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
            process: "cut",
            d: generatorPath(generator),
            generator,
          },
        },
      ]);
      return answer(after, made);
    },
  }),
  tool({
    name: "add_puzzle",
    title: "Add or change a jigsaw puzzle",
    description:
      "Adds a jigsaw puzzle to cut, which keeps its numbers and which the inspector changes, or with id changes the numbers of one there is. Over a picture, its pieces cover the picture, turned with it, and a frame lies around it; else it fills the area x, y, width, height, its frame inside. Each line between two pieces has a knob into the one or the other, as the seed decides: another seed, other knobs. Its lines go onto the top layer that cuts, or a new one named Cut; a picture stays on its layer to engrave. Returns its id and the number of pieces.",
    input: {
      id: z
        .string()
        .optional()
        .describe("The id or name of a puzzle whose numbers change"),
      picture: z
        .string()
        .optional()
        .describe("The id or name of a picture that the pieces cover"),
      x: mm("Where the area starts across").optional(),
      y: mm("Where the area starts down").optional(),
      width: mm("How wide the area is, the frame inside it")
        .positive()
        .optional(),
      height: mm("How high the area is, the frame inside it")
        .positive()
        .optional(),
      columns: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.pieces[0])
        .max(PUZZLE_LIMITS.pieces[1])
        .optional()
        .describe(`The pieces across, ${PUZZLE_DEFAULTS.columns} unless given`),
      rows: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.pieces[0])
        .max(PUZZLE_LIMITS.pieces[1])
        .optional()
        .describe(`The pieces down, ${PUZZLE_DEFAULTS.rows} unless given`),
      knob: z
        .number()
        .min(PUZZLE_LIMITS.knob[0])
        .max(PUZZLE_LIMITS.knob[1])
        .optional()
        .describe(
          `The size of the knobs (the tabs of the pieces): how far one reaches into the next piece, in % of the shorter side of a piece, ${PUZZLE_DEFAULTS.knob} unless given`,
        ),
      seed: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.seed[0])
        .max(PUZZLE_LIMITS.seed[1])
        .optional()
        .describe("The number that the knobs are drawn by, 1 unless given"),
      frame: mm("How wide the frame around the pieces is, 0 for none")
        .min(0)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, picture, x, y, width, height, ...numbers }) => {
      const document = workspace.history.document;
      const given = Object.fromEntries(
        Object.entries(numbers).filter(([, value]) => value !== undefined),
      );
      if (id) {
        const before = document.objects[objectId(document, id)];
        if (before?.kind !== "path" || before.generator?.type !== "puzzle") {
          throw new DocumentError(`${id} is no jigsaw puzzle.`);
        }
        noLocked(document, [before.id]);
        const generator = {
          ...before.generator,
          ...given,
          ...(width === undefined ? {} : { width }),
          ...(height === undefined ? {} : { height }),
        } as Generator;
        const problem = generatorProblem(generator);
        if (problem) {
          throw new DocumentError(`The puzzle is wrong: ${problem}.`);
        }
        step(workspace, "Change the jigsaw puzzle", [
          {
            type: "update-object",
            id: before.id,
            patch: { generator, d: generatorPath(generator) },
          },
        ]);
        const { columns, rows } = generator as {
          columns: number;
          rows: number;
        };
        return { id: before.id, pieces: columns * rows };
      }
      if (!picture && (width === undefined || height === undefined)) {
        throw new DocumentError(
          "Give the picture that the puzzle covers, or the width and the height of its area.",
        );
      }
      const chosen = { ...PUZZLE_DEFAULTS, ...given };
      const made = puzzleEdit(
        document,
        picture
          ? { picture: objectId(document, picture) }
          : {
              x: x ?? 0,
              y: y ?? 0,
              width: width as number,
              height: height as number,
            },
        chosen,
        "Cut",
      );
      step(workspace, made.label, made.operations);
      return { id: made.id, pieces: chosen.columns * chosen.rows };
    },
  }),
  tool({
    name: "add_dimensions",
    title: "Add dimension lines",
    description:
      "Adds dimension lines to objects, as in a workshop drawing for the user to see: their width above them and their height to their left, each with its length in mm, as helpers on a layer of their own that no export takes, grouped. To read a size yourself, measure does it without adding anything. Returns the group of the dimension lines and the box that they measure: x, y, width and height in mm.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects, or of their groups"),
      offset: z
        .number()
        .min(2)
        .max(50)
        .optional()
        .describe("How far from the objects in mm, 6 unless said"),
    },
    readOnly: false,
    run: (workspace, { ids, offset }) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const document = workspace.history.document;
          const made = dimensionEdit(
            document,
            idsOf(document, ids),
            (words, size) => outlineOf(font, words, size, {}),
            (mm) => `${Math.round(mm * 10) / 10} mm`,
            DIMENSION_LAYERS[0],
            offset,
          );
          step(workspace, made.label, made.operations);
          // The numbers that the lines show, for the agent to read.
          return {
            group: made.group,
            x: hundredth(made.box.x),
            y: hundredth(made.box.y),
            width: hundredth(made.box.width),
            height: hundredth(made.box.height),
          };
        },
      ),
  }),
  tool({
    name: "measure",
    title: "Measure objects",
    description: `Measures what is drawn, without adding anything to the drawing. For each object, group or layer named: its box on the artboard in mm (x of its left edge, y of its top edge, width, height), by its outline, not by the handles of its curves. With diameter, also the diameter of its round part: the circle that fits its largest closed outline best, such as the outer diameter of a bauble without its hanger, with its middle and how round it is (1 for a circle; below 0.6 it isn't round). Of more than ${LISTED_BOXES} named at once, the first, and how many more (more): name the others in a call of their own. Several also as one box (together); two also how far apart they are (apart): outline to outline, which is the gap that nesting keeps and 0 where they cross, middle to middle, and whether they overlap. With free, the largest empty upright rectangle of a plate, clear of every object and on the first plate within the material zone, to about a 400th of the plate: whether the rest of the material grew.`,
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of objects, groups or layers, each measured on its own",
        ),
      diameter: z
        .boolean()
        .optional()
        .describe(
          "Whether to also fit the diameter of the round part of each, false unless given",
        ),
      free: plateInput
        .optional()
        .describe(
          "A plate, by its number counted from 1 or its name, whose largest empty rectangle to find",
        ),
    },
    readOnly: true,
    run: (workspace, { ids, diameter, free }) => {
      const document = workspace.history.document;
      if (!ids?.length && free === undefined) {
        throw new DocumentError(
          "Name the objects, groups or layers to measure, or the plate whose free rectangle to find.",
        );
      }
      return measureReport(document, ids ?? [], {
        diameter,
        free: free === undefined ? undefined : plateNamed(document, free),
      });
    },
  }),
  tool({
    name: "make_material_test",
    title: "Make a material test",
    description:
      "Lays out a material test as one step, as xTool Studio's material test array does: a cell of each power with each speed, each on a layer of its own whose laser has those values, so that the export to xTool Studio and the SVG keep them; the powers down the side and the speeds along the top as engraved labels, under the material's name. An engraving fills squares, a score draws them, a cut cuts circles. Unless given, the ranges go from half to one and a half times the standard values of the material, the drawing's unless named, in 5 steps each; without a material, wide ranges. Promptline never lasers it: the user does in xTool Studio and names the best cell, whose values save_preset keeps by its cell id. Without x and y, it lies in the largest free area of the plate that the window shows, else on a new plate. Returns the group, its plate, counted from 1, and each cell with its id, power, speed and passes.",
    input: {
      process: z
        .enum(TEST_PROCESSES)
        .describe("What the cells test: engrave-vector, score or cut"),
      material: z
        .string()
        .optional()
        .describe(
          "The id of a material of the library, as list_materials names it, else the drawing's",
        ),
      power: testRange(1, 100, "The power in %").optional(),
      speed: testRange(0.1, 1000, "The speed in mm/s").optional(),
      passes: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .describe(
          "How often the laser runs over each cell, as the material's standard unless given",
        ),
      cell: mm("The side of a cell, 10 unless given")
        .min(2)
        .max(100)
        .optional(),
      gap: mm("The space between the cells, 4 unless given")
        .min(0)
        .max(50)
        .optional(),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      title: z
        .string()
        .max(60)
        .optional()
        .describe("A title over the grid, the material's name unless given"),
      language: language.describe(
        "The language of the user, for the labels and their decimal mark; en unless given",
      ),
    },
    readOnly: false,
    run: (
      workspace,
      { process: chosen, material: id, language: locale = "en", ...rest },
    ) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const text = textOf(locale);
          const made = testGridEdit(
            workspace.history.document,
            materialGrid({
              ...rest,
              process: chosen,
              material: testMaterial(workspace, id),
              locale,
              powerLabel: text("grid.axisPower"),
              speedLabel: text("grid.axisSpeed"),
              decimal: locale === "de" ? "," : ".",
            }),
            (words, size) => outlineOf(font, words, size, {}),
            shownPlate(workspace),
          );
          step(workspace, made.label, made.operations);
          const document = workspace.history.document;
          return {
            group: made.group,
            plate: made.plate + 1,
            cells: made.cells.map((id) => {
              const { laser } = testCellOf(document, id) as TestCell;
              return { id, ...laser };
            }),
          };
        },
      ),
  }),
  tool({
    name: "make_kerf_test",
    title: "Make a kerf test",
    description:
      "Lays out a kerf test as one step: a comb with a row of slots open at its top and a tab to push into them, cut on a layer of their own without a kerf, with the material's values to cut. Each slot is narrower than the tab by twice the kerf that its engraved number says, 0.05 to 0.35 mm a step of 0.05 mm apart unless given: the narrowest slot that the cut tab still goes into, tight, tells the kerf of the material on the laser module that cut it, which update_material then keeps with that number and that module, and apply_kerf brings the design to. Of the drawing's material unless named, cut by the module of the settings unless another is given; where Promptline knows no power and speed of the material for it, needs says so, and never make them up. Promptline never lasers it: the user cuts it in xTool Studio. Without x and y, it lies in the largest free area of the plate that the window shows, else on a new plate. Returns the group, its plate, counted from 1, the comb, the tab, the kerfs of the slots and the module.",
    input: {
      material: z
        .string()
        .optional()
        .describe(
          "The id of a material of the library to cut, as list_materials names it, else the drawing's",
        ),
      module: z
        .enum(LASER_MODULES)
        .optional()
        .describe(
          "The laser module of the X1 that cuts the test, whose kerf it tells, else the one of the settings",
        ),
      from: mm("The kerf of the widest slot").min(0).max(2).optional(),
      to: mm("The kerf of the narrowest slot").min(0).max(2).optional(),
      step: mm("The step from one slot's kerf to the next")
        .positive()
        .max(1)
        .optional(),
      tab: mm("The width of the tab, 6 unless given")
        .positive()
        .max(50)
        .optional(),
      depth: mm("How deep the slots go, 10 unless given")
        .min(3)
        .max(50)
        .optional(),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      language: language.describe(
        "The language of the user, for the words on the comb and the decimal mark; en unless given",
      ),
    },
    readOnly: false,
    run: (workspace, { material: id, language: locale = "en", ...rest }) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const modules = modulesHere(workspace);
          const material = testMaterial(workspace, id);
          const test = materialKerfTest({
            ...rest,
            modules,
            material,
            locale,
            unit: textOf(locale)("kerf.unit"),
            decimal: locale === "de" ? "," : ".",
          });
          if (typeof test === "string") {
            throw new DocumentError(test);
          }
          const made = kerfTestEdit(
            workspace.history.document,
            test,
            (words, size) => outlineOf(font, words, size, {}),
            shownPlate(workspace),
          );
          step(workspace, made.label, made.operations);
          return {
            group: made.group,
            plate: made.plate + 1,
            comb: made.comb,
            tab: made.tab,
            kerfs: test.kerfs,
            module: test.module ?? modules.cut,
            ...(test.material ? { material: test.material.id } : {}),
            ...(material && !test.laser
              ? {
                  needs: `${material.name.en} has no power and speed to cut on this module: have the user set them on the layer of the test, as a test grid to cut of make_material_test shows them, before they cut it.`,
                }
              : {}),
          };
        },
      ),
  }),
  tool({
    name: "apply_kerf",
    title: "Bring the design to the kerf",
    description:
      "Brings the design to the kerf of its material, as once a kerf test told it, so that its joints fit: each box of add_finger_box and each kit of add_mechanism that makes up for a kerf of its own is drawn again from its numbers with it, each panel and part where it lies, nested or turned; each layer to cut with a kerf, which the export makes up for, takes it, and so does a parameter named kerf or Fuge that is a number, with every field that follows it. The holes and pins of a press fit take it with their groups. Kerf tests, inlays and groups without a kerf of their own stay as they are, and so do a box or a kit whose paths were changed since its numbers drew them, and a kit whose numbers don't take the kerf, each with why. The kerf is that of the drawing's material in the user's library unless given, for each part and layer the one of the laser module that cuts it, as update_material keeps it from the slot of make_kerf_test that fits. One step that undo takes back. Returns the kerf (kerfs where the modules have several), each change with its kerf before (from) and after (to), and what stayed (left).",
    input: {
      kerf: mm(
        "The kerf, 0 for none; that of the drawing's material unless given",
      )
        .min(0)
        .max(MAX_KERF)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { kerf }) => {
      const document = workspace.history.document;
      const material = chosenMaterial(document, libraryOf(workspace));
      const own = material?.material;
      // A kerf that the material doesn't know is no kerf of 0 mm, unless it was measured so.
      if (
        kerf === undefined &&
        !(own && (own.kerf || own.kerfMeasured || own.kerfs))
      ) {
        throw new DocumentError(
          "The drawing has no material of the library with a kerf: give the kerf, or have the user cut a kerf test of make_kerf_test and keep the slot that fits with update_material.",
        );
      }
      const modules = modulesHere(workspace);
      const plan = kerfPlan(
        document,
        kerf ?? kerfOfMaterial(own as Material, modules),
      );
      if (plan.operations.length > 0) {
        step(workspace, plan.label, plan.operations);
      }
      // Where nothing changes, the kerf of the module that cuts, which the design has.
      const [first, ...others] = plan.kerfs;
      return {
        kerf: first ?? materialKerf(own as Material, modules.cut) ?? 0,
        ...(others.length > 0 ? { kerfs: plan.kerfs } : {}),
        ...(material ? { material: material.id } : {}),
        changed: plan.changes,
        left: plan.left,
      };
    },
  }),
  tool({
    name: "add_layer",
    title: "Add a layer",
    description:
      "Adds a layer on top, with a name and what the machine does with its objects, and with the power, speed, passes and kerf that the drawing's material has for that, as set_material sets them; or with from, a copy of a layer with its objects and its settings right above it, open, as Duplicate of the menu of a layer does, under the name given, else the name of the layer and copy. Returns its id, the laser and the kerf that it took from the material, and the ids of the copied objects, of many the first and how many more; get_document with the layer lists all.",
    input: {
      name: z.string().min(1).optional(),
      process: process.optional(),
      from: z
        .string()
        .optional()
        .describe(
          "A layer, by id or name, to copy with its objects and settings",
        ),
    },
    readOnly: false,
    run: (workspace, { name, process: chosen, from }) => {
      const document = workspace.history.document;
      if (from !== undefined) {
        const source = layerNamed(document, from);
        const made = layerCopyEdit(
          document,
          source.id,
          (of) => name ?? `${of} copy`,
        ) as NonNullable<ReturnType<typeof layerCopyEdit>>;
        const operations = chosen
          ? [
              ...made.edit.operations,
              {
                type: "update-layer",
                id: made.layer,
                patch: {
                  process: chosen,
                  ...valuesOfProcess(
                    document,
                    source,
                    chosen,
                    modulesHere(workspace),
                    libraryOf(workspace),
                  ),
                },
              } as Operation,
            ]
          : made.edit.operations;
        const after = step(workspace, made.edit.label, operations);
        const layer = after.layers.find(
          (each) => each.id === made.layer,
        ) as Layer;
        return {
          id: made.layer,
          name: layer.name,
          ...listedIds("objects", layer.objects),
        };
      }
      if (name === undefined || chosen === undefined) {
        throw new DocumentError(
          "Give the name and the process of the new layer, or from, a layer to copy.",
        );
      }
      const id = newId(document, "layer");
      const layer = newLayer(workspace, id, name, chosen);
      step(workspace, `Add the layer ${name}`, [
        { type: "add-layer", layer, index: document.layers.length },
      ]);
      return { id, ...definedOf({ laser: layer.laser, kerf: layer.kerf }) };
    },
  }),
  tool({
    name: "update_layer",
    title: "Change a layer",
    description:
      "Changes the name, the process, with which the values of the laser become those of the drawing's material for it, whether a layer shows or is locked; the laser values that xTool Studio gets for its objects, all of its settings: power, speed and passes, lines per cm, and for a picture on the X1's diode, fiber, UV or MOPA its dpi and its dot duration in µs (xTool Studio's Punktdauer), and the beam of the galvo; the module of the X1 that runs it; its kerf: the width in mm that the laser burns away where it cuts, which every export makes up for by moving each outline cut half of it outwards and each hole in one half of it inwards, 0 taking the kerf away; how deep the knife of the C1 cuts it; or, on the artboard of the C1, the tool that runs it with its values, as xTool Studio has them: a layer that cuts takes a knife (fine-cut, the fine-point blade, the default; deep-cut; knife, the cutting blade; rotary, the rotary blade for fabric and felt; ultrasonic, the ultrasonic cutter; ultrasonic-chop and ultrasonic-punch, which xTool Studio 1.11 doesn't offer yet), one that scores a tool that follows lines (emboss-line, the default, embossing or cold foil; foil-line, the hot foil pen; pen-line, the pen), one that engraves shapes the ink (print, the default) or a tool that fills closed shapes (emboss-fill, foil-fill, pen-fill), and one that prints the ink; and the material ironed onto fabric that a layer is cut or printed in (ironOn), heat transfer vinyl or transfer paper, put on both the print and the cut of paper. A tool that fills is refused for open paths, and a tool that follows lines for text of an outline font, which it draws twice round each letter: give the text a single-line font, or take the tool that fills. Never tell the user to type a value into xTool Studio that a layer here takes.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      name: z.string().min(1).optional(),
      process: process.optional(),
      visible: z.boolean().optional(),
      locked: z.boolean().optional(),
      laser: laserInput
        .nullable()
        .optional()
        .describe(
          "What the laser does on the layer, which the export to xTool Studio gives its objects; null takes it away",
        ),
      kerf: mm("The width that a cut burns away, 0 for none")
        .min(0)
        .max(2)
        .optional(),
      cutMode: z
        .enum(CUT_MODES)
        .nullable()
        .optional()
        .describe(
          "How deep the knife of the C1 cuts on a layer that cuts: kiss, through a sticker only, its backing left whole (xTool Studio's half cut), or through, both (its full cut); null leaves it to the material",
        ),
      module: z
        .enum(LASER_MODULES)
        .nullable()
        .optional()
        .describe(
          "The module of the X1 that runs the layer, of its own: 55@co2, 20@blue (the diode), 30@red (fiber), 5@uv or 60@red (MOPA); null runs it as the settings say for its process. It keeps its laser values; set_laser_modules sets the module of each process with the material's values",
        ),
      c1: c1Input
        .nullable()
        .optional()
        .describe(
          "The tool of the C1 that runs the layer on its artboard, and its values: those given change, the others keep the layer's for the same tool, else xTool Studio's; null puts back the first tool of the process with xTool Studio's values",
        ),
      ironOn: z
        .enum(IRON_ON_MATERIALS)
        .nullable()
        .optional()
        .describe(
          "The material ironed onto fabric that the layer is cut or printed in: vinyl, heat transfer vinyl, only cut; light-paper, transfer paper for light fabric, and dark-paper, for dark fabric, printed and cut. vinyl and light-paper go to the C1 mirrored, as they are laid face down; null for none",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      { id: ref, kerf, laser, cutMode, module, c1, ironOn, ...rest },
    ) => {
      const document = workspace.history.document;
      const layer = layerNamed(document, ref);
      const { id } = layer;
      const tools = c1LayerPatch(document, layer, {
        process: rest.process,
        c1,
        ironOn,
      });
      // Another process takes the material's values for it, never those of the one before.
      const values = rest.process
        ? valuesOfProcess(
            document,
            {
              ...layer,
              module:
                module === undefined ? layer.module : (module ?? undefined),
            },
            rest.process,
            modulesHere(workspace),
            libraryOf(workspace),
          )
        : {};
      const patch = {
        ...(module === undefined ? {} : { module: module ?? undefined }),
        ...Object.fromEntries(
          Object.entries(rest).filter(([, value]) => value !== undefined),
        ),
        ...values,
        ...(kerf === undefined ? {} : { kerf: kerf > 0 ? kerf : undefined }),
        ...(laser === undefined ? {} : { laser: laser ?? undefined }),
        ...(cutMode === undefined ? {} : { cutMode: cutMode ?? undefined }),
        ...tools,
      };
      step(workspace, `Change the layer ${id}`, [
        { type: "update-layer", id, patch },
      ]);
      return {
        id,
        changed: Object.keys(patch),
        // The values that came or went with the process, where the call gives none.
        ...("laser" in values && laser === undefined
          ? {
              laser: values.laser ?? null,
              laserFrom: values.laser
                ? `the drawing's material, for ${rest.process}`
                : `none: the values before were for ${layer.process}, and the drawing has no material with values for ${rest.process}. Give laser, or set_material.`,
            }
          : {}),
        ...(ironOn ? { note: ironOnNote(ironOn) } : {}),
      };
    },
  }),
  tool({
    name: "move_layer",
    title: "Move a layer",
    description:
      "Moves a layer to a place in the order of the layers, counted from the top as get_document lists them: 0 is the top layer, whose objects cover those below. Cut and score lines show above everything whatever the order.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      position: z
        .number()
        .int()
        .nonnegative()
        .describe("The place from the top: 0 for the top layer"),
    },
    readOnly: false,
    run: (workspace, { id: ref, position }) => {
      const document = workspace.history.document;
      const layer = layerNamed(document, ref);
      const { id } = layer;
      const count = document.layers.length;
      const index = Math.max(0, count - 1 - Math.min(position, count - 1));
      step(workspace, `Move the layer ${layer.name}`, [
        { type: "move-layer", id, index },
      ]);
      return { id, position: count - 1 - index };
    },
  }),
  tool({
    name: "remove_layer",
    title: "Remove a layer",
    description:
      "Removes a layer, named by its id or its name. An empty one simply goes. One that holds objects needs to say what happens to them: objects delete deletes them with it, unless one of them is locked; objects move moves them, in their order, onto the top of the layer to (its id or name), the layer below it unless given (above it for the bottom layer), each object without a process of its own keeping that of its old layer. A document keeps one layer at least. One step, which undo takes back. Layers that an agent made and its tools leave empty go by themselves.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      objects: z
        .enum(["delete", "move"])
        .optional()
        .describe(
          "What happens to its objects: deleted with it, or moved onto another layer",
        ),
      to: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer that takes its objects, with objects move",
        ),
    },
    readOnly: false,
    run: (workspace, { id: ref, objects, to }) => {
      const document = workspace.history.document;
      const { id } = layerNamed(document, ref);
      const index = document.layers.findIndex((layer) => layer.id === id);
      const layer = document.layers[index] as Document["layers"][number];
      if (document.layers.length === 1) {
        throw new DocumentError(
          `${layer.name} is the only layer, which a document keeps: add another first, or remove its objects.`,
        );
      }
      const count = layer.objects.length;
      const how = to === undefined ? objects : "move";
      if (count > 0 && how === undefined) {
        throw new DocumentError(
          `${layer.name} holds ${count} object(s): say whether they go with it (objects delete) or onto another layer (objects move, to).`,
        );
      }
      if (count === 0 || how === "delete") {
        noLocked(document, layer.objects);
        const edit = deleteLayerEdit(document, id) as {
          label: string;
          operations: Operation[];
        };
        step(workspace, edit.label, edit.operations);
        return { removed: id, deleted: count };
      }
      const into =
        to === undefined
          ? (
              document.layers[
                index > 0 ? index - 1 : index + 1
              ] as Document["layers"][number]
            ).id
          : layerNamed(document, to).id;
      const edit = mergeLayerEdit(document, id, into);
      if (!edit) {
        throw new DocumentError(
          "The layer that takes the objects is the layer that goes: name another.",
        );
      }
      step(workspace, edit.label, edit.operations);
      return { removed: id, moved: count, to: into };
    },
  }),
  tool({
    name: "align_objects",
    title: "Align or distribute objects",
    description:
      "Lines objects up on the left, centre or right, or the top, middle or bottom of the box around them all, or spaces three or more evenly between the outer two (horizontal, vertical); with a gap, two or more go side by side or one under another that far apart, the first staying. A group moves as one; a single object lines up on the plate that it lies on. A locked object stays where it is, and the others line up on it. Returns the ids that moved, those that stayed as they are locked, and the box of them all after it, in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      how: z.enum([...ALIGNMENTS, ...DISTRIBUTIONS]),
      gap: mm(
        "For horizontal or vertical: the space between the objects, instead of spreading them between the outer two",
      )
        .nonnegative()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { ids, how, gap }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const made = alignEdit(document, found, how, boxOf, gap);
      const held = found.filter((id) => document.objects[id]?.locked);
      const locked = held.length > 0 ? { locked: held } : {};
      if (!made) {
        return { moved: [], ...locked };
      }
      const after = step(workspace, made.label, made.operations);
      return {
        // Each of its operations moves one object.
        moved: made.operations.map(
          (operation) => (operation as { id: string }).id,
        ),
        ...locked,
        ...boxAfter(after, found),
      };
    },
  }),
  tool({
    name: "repeat_objects",
    title: "Repeat objects",
    description:
      "Copies objects in a grid of columns and rows with a gap between the copies, or as a count around a circle whose centre lies the radius below their middle, the copies turned with it. The objects count as the first; a group is copied as a group of its own. Returns the ids of the copies and the box of the objects and all the copies in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      columns: z.number().int().min(1).optional(),
      rows: z.number().int().min(1).optional(),
      gap: mm("The space between the copies of a grid").optional(),
      count: z
        .number()
        .int()
        .min(2)
        .optional()
        .describe("How many around a circle, the objects included"),
      radius: mm("The radius of the circle").positive().optional(),
    },
    readOnly: false,
    run: (workspace, { ids, columns, rows, gap, count, radius }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const repeat: Repeat =
        count === undefined
          ? {
              kind: "grid",
              columns: columns ?? 1,
              rows: rows ?? 1,
              gap: gap ?? 5,
            }
          : { kind: "circle", count, radius: radius ?? 30 };
      const made = repeatEdit(document, found, repeat, boxOf);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      const after = step(workspace, made.label, made.operations);
      return {
        ...listedIds("copies", made.ids),
        ...boxAfter(after, [...found, ...made.ids]),
      };
    },
  }),
  tool({
    name: "nest_objects",
    title: "Nest objects onto the plates",
    description:
      "Nests objects onto the artboard, the material of the laser, by their real shapes, not their boxes, with the gap between them: the points of a star reach into the gaps of the next, an L lies into the next L, and small parts lie in the holes that the laser cuts out of a large one, so that as little material as possible is lost between the parts. Of the layouts that leave out the fewest parts on the fewest plates, it keeps the one whose largest free rectangle, the rest for the next job, is the largest. It tries a fixed set of orders, widths and rows, so the same parts give the same layout. A part may lie half round, which keeps the grain of wood; with turn, at any whole degree, so that a rectangle drawn askew lies flat. Name a group by its id or name to move it as one, as a sign with its holes and text; objects named one by one move with their group, unless all are of one group; the panels of a box are always nested each on its own and stay in their group, so the box keeps its numbers: don't ungroup it. What lies on a part goes with it, in a group or not: the text engraved on a tag, a hole drawn inside a panel, the print inside the outline of a sticker; shapes that lie inside each other to be spread, move apart first. A locked object stays where it is, and the answer names it. The parts keep at least a margin from the edges of the artboard, and their gap from what lies there already and isn't nested, helpers included, which keep a place of the material free. What doesn't fit goes onto the next plate, a sheet of the size of the artboard beside it to the right, and on, with as many new plates as it takes, each a job of its own for the laser: each plate takes as much of the parts by their area as it can, from all of them still to lay, whichever plate they lay on before, so that the large parts fill the first plates and the small ones that they leave fill the gaps of the next, and plates at the end that the nesting emptied go; a plate of two sides (set_plate_back) takes no part and keeps those that it has, as its back is engraved onto them there; with plates false, it stays where it is, and the plate takes as many parts as fit. With plate, it nests onto that plate, and with plates true onto the plates after it, while the plates before it stay as they are, such as to lay one plate anew without touching the others. With sheet, the machines that one sheet goes into, such as o1 and x1, the parts lie within the sheet that all of them take, from the top left corner of each plate, and open corner marks show it: the O1's large board and the X1 share 330 × 320 mm, its small board 330 × 122, with the C1 304.8 × 304.8, so that the O1 prints and the X1 or the C1 cuts the same layout on one sheet, laid into the corner that each counts from; a plate opens in xTool Studio for each machine, which leaves out what it doesn't do. Where the bed has a material zone, from capture_bed or set_material_zone, the parts on the first plate go only inside it, on the material, clear of its edges, holes and burns, and the margin doesn't count there. The search runs beside the app, which stays responsive and shows each layout as it tries it; the user may end it with Escape, and then nothing moves. Returns the ids that moved, how many parts no plate took (left), how many stay on a plate of two sides (kept), how many turned, how many plates the drawing takes, where each part went (the id of its group or object, its plate counted from 1, x and y of the corner of its box on that plate, in mm, and the degrees it turned clockwise), of more than 200 parts the first (moreParts says how many more; list_plates has them by plate), and the largest free rectangle of the last plate (its plate, x, y, width and height in mm, and its share of the room for parts in percent).",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of objects, or of groups to move as one"),
      gap: mm(
        "The space between the parts, 2 mm unless given; at least twice the kerf of their layers to cut, as each cut burns that much away beside its part, and the answer says where it took more",
      )
        .nonnegative()
        .optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a part may turn by the degree rather than only half round, false unless given",
        ),
      plates: z
        .boolean()
        .optional()
        .describe(
          "Whether what doesn't fit goes onto further plates, true unless given; false keeps to the first, or to plate",
        ),
      plate: plateInput
        .optional()
        .describe(
          "The plate to nest onto, by its number counted from 1 or its name, the plates before it left as they are; the first unless given",
        ),
      sheet: z
        .array(z.enum(SHEET_MACHINES))
        .min(1)
        .max(4)
        .optional()
        .describe(
          "The machines that one sheet goes into, such as o1 and x1: the parts lie within the sheet that all of them take, from each plate's top left corner, and corner marks show it",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      { ids, gap, margin, turn, plates, plate, sheet },
    ) => {
      const document = workspace.history.document;
      const from =
        plate === undefined ? undefined : plateNamed(document, plate);
      const named = idsOf(document, ids);
      // A locked object, such as the outline of the material, stays where it is, and the
      // parts keep off it as off all that isn't nested.
      const locked = named.filter((id) => document.objects[id]?.locked);
      const found = named.filter((id) => !locked.includes(id));
      if (found.length === 0) {
        noLocked(document, locked);
      }
      if (found.every((id) => !boxOf(document.objects[id] as DrawObject))) {
        throw new DocumentError("None of the objects has a size to nest.");
      }
      const whole = new Set(
        ids.flatMap((ref) => {
          const group = groupNamed(document, ref);
          return group ? [group.id] : [];
        }),
      );
      const { parts, kept } = looseParts(
        document,
        withWhatLiesOn(document, nestParts(document, found, whole), margin),
      );
      if (parts.length === 0) {
        throw new DocumentError(
          "All of them lie on a plate of two sides, which keeps its parts where they are, as its back is engraved onto them there: move them by hand with what is drawn on the back, or make the plate one of one side first.",
        );
      }
      const shared = sheet ? sharedSheet(sheet) : undefined;
      const ask: NestAsk = {
        parts,
        gap,
        margin,
        turn,
        limit: plates === false ? (from ?? 0) + 1 : undefined,
        from,
        ...(shared ? { sheet: shared } : {}),
      };
      const commit = (made: NestResult) => {
        if (made.operations.length > 0) {
          step(workspace, made.label, [
            ...made.operations,
            ...(shared
              ? sheetMarksAfter(
                  document,
                  made.operations,
                  shared,
                  made.placed.map((part) => part.plate),
                )
              : []),
          ]);
        }
      };
      const outcome = await nestShown(
        nestingOf(workspace),
        workspace.history,
        ask,
        (look) => workspace.progress?.(look),
        commit,
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The nesting ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing moved; nest again if the user still wants it.",
        );
      }
      // There are parts to nest, as each id names an object.
      const made = outcome.result as NestResult;
      const after = workspace.history.document;
      const rest = made.rest;
      const restPlate = rest
        ? plateAt(after, rest.x + rest.width / 2, rest.y + rest.height / 2)
        : 0;
      return {
        ...listedIds("moved", [
          ...new Set(
            made.operations.flatMap((operation) =>
              operation.type === "update-object" ? [operation.id] : [],
            ),
          ),
        ]),
        left: made.left,
        // More than asked where the kerf needs it.
        ...(gap !== undefined && made.gap > gap
          ? {
              gap: made.gap,
              note: `The parts lie ${made.gap} mm apart, not ${gap}: each cut burns ${made.gap / 2} mm away beside its part.`,
            }
          : {}),
        ...(kept > 0 ? { kept } : {}),
        ...(locked.length > 0 ? { locked } : {}),
        turned: made.turned,
        plates: platesOf(after),
        parts: made.placed
          .slice(0, LISTED_IDS)
          .map((part) => ({ ...part, plate: part.plate + 1 })),
        ...(made.placed.length > LISTED_IDS
          ? { moreParts: made.placed.length - LISTED_IDS }
          : {}),
        ...(shared
          ? {
              sheet: {
                width: shared.width,
                height: shared.height,
                machines: shared.machines,
              },
            }
          : {}),
        remnant: rest
          ? {
              plate: restPlate + 1,
              x: Math.round((rest.x - plateLeft(after, restPlate)) * 100) / 100,
              y: Math.round((rest.y - plateTop(after, restPlate)) * 100) / 100,
              width: rest.width,
              height: rest.height,
              percent: Math.round((made.remnant as number) * 1000) / 10,
            }
          : null,
      };
    },
  }),
  tool({
    name: "list_plates",
    title: "List the plates",
    description:
      "Lists the plates of the drawing: sheets in rows of three on the canvas, the first the artboard itself, the second and third to its right, the fourth under the first, and so on, a space between them, each a job of its own for the laser and a file of its own for xTool Studio, each as large as the working area of its machine: the artboard's, or its own (set_plate_machine). An object lies on the plate under the middle of its box. Returns the plate that the window shows (shown), where the user looks and the tools work unless told otherwise, which show_plate changes; and each plate, counted from 1, with its name where the user or name_plate gave it one, x and y of its top left corner on the canvas in mm, where a place on that plate lies (x + 20 is 20 mm from its left edge), its width and height in mm, its machine (own true where it has one of its own), for a plate of two sides (set_plate_back) its side (front or back), how its blank turns over (flip), how it is found (align) and the blank in mm from the corner of the front's plate, the ids of its objects (the first 200 of a plate of more, with objectCount; with plate, that plate alone with all) and how long the laser runs it, in seconds.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "Only this plate, by its number counted from 1 or its name, with the ids of all its objects",
        ),
    },
    readOnly: true,
    run: (workspace, { plate }) => {
      const document = workspace.history.document;
      const plates = plateSummaries(document);
      const only =
        plate === undefined ? undefined : plateNamed(document, plate);
      return {
        shown: shownPlate(workspace) + 1,
        plates: plates
          .filter((each) => only === undefined || each.at === only)
          .map((each) => plateEntry(document, each, plate !== undefined)),
      };
    },
  }),
  tool({
    name: "show_plate",
    title: "Show a plate",
    description:
      "Shows a plate of the drawing, as the user's click on it in the bar of the plates does, so that the user watches where you work: the window glides to it and marks it, the phone too, and the photo of the bed moves under it, as the material for it lies in the laser. It becomes the plate that the tools take where they name none: capture_bed and the scans lay their photo under it, open_in_xtool opens it, render_preview shows it and add_icon puts its icon into its middle. Name the plate by its number, counted from 1, or by its name, as the user or name_plate gave it. Show a plate when the user asks for one, and on your own before you work on a plate other than the one shown, such as before you put parts on it, look at it, photograph its material or open it in xTool Studio; list_plates and get_document say which plate shows. A plate that the drawing doesn't take is refused with the plates that it does; add_plate adds one, and the drafts of variants are no plates. Returns the plate, with its name where it has one, x and y of its top left corner on the canvas in mm, how many objects it holds (objectCount; list_plates with the plate lists their ids) and how long the laser runs it, and how many plates the drawing takes.",
    input: {
      plate: plateInput.describe(
        "The plate: its number, counted from 1, or its name",
      ),
    },
    readOnly: false,
    run: (workspace, { plate }) => {
      if (!workspace.showPlate) {
        throw new DocumentError(
          "This client shows no plate: only the window of Promptline does.",
        );
      }
      const at = plateNamed(workspace.history.document, plate);
      showPlateIn(workspace, at);
      const document = workspace.history.document;
      return {
        ...plateBrief(document, plateSummaries(document)[at] as PlateSummary),
        plates: platesOf(document),
      };
    },
  }),
  tool({
    name: "set_laser_modules",
    title: "Choose the laser modules",
    description:
      "Chooses the module of the X1 that cuts, that scores and that engraves (areas and pictures), as a setting that holds for every project, as the user's settings sheet does: 55@co2 (CO2 of 55 W, which xTool Studio takes unless told), 20@blue (the diode of 20 W), 30@red (fiber of 30 W), 5@uv (UV of 5 W) or 60@red (MOPA of 60 W). The drawing takes it at once as one step: each layer of those processes runs on it, a module of a layer's own given up, with the values of the drawing's material for it where Promptline knows them (for the diode, those of xTool's own project of the X1 for plywood of 3 mm). Layers whose material has no values for the module keep theirs: kept names them, and you tell the user to check them in xTool Studio or with a test grid, or set them with update_layer. unsuited names the layers whose module xTool Studio recommends nothing for on the drawing's material, such as the fiber or the MOPA on plywood, or the diode on acrylic: tell the user, and offer the CO2 or another module. The files for xTool Studio name the module of each object; open_in_xtool opens the drawing in it again. Without any module, returns the modules as they are.",
    input: {
      cut: z.enum(LASER_MODULES).optional().describe("The module that cuts"),
      score: z
        .enum(LASER_MODULES)
        .optional()
        .describe("The module that scores"),
      engrave: z
        .enum(LASER_MODULES)
        .optional()
        .describe("The module that engraves areas and pictures"),
    },
    readOnly: false,
    run: (workspace, given) => {
      const changes = Object.fromEntries(
        Object.entries(given).filter(([, module]) => module !== undefined),
      ) as Partial<ProcessModules>;
      const kinds = MODULE_KINDS.filter((kind) => changes[kind] !== undefined);
      if (kinds.length === 0) {
        return {
          modules: modulesIn(workspace),
          layers: [],
          kept: [],
          unsuited: [],
        };
      }
      if (!workspace.modules) {
        throw new DocumentError(
          "The settings of the modules aren't available here.",
        );
      }
      const modules = workspace.modules.set(changes);
      const document = workspace.history.document;
      const made = modulesEdit(
        document,
        kinds,
        modulesOn(document.artboard, modules),
        libraryOf(workspace),
      );
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      const named = (id: string) => {
        const layer = document.layers.find((each) => each.id === id) as Layer;
        return { id, name: layer.name, process: layer.process };
      };
      return {
        modules,
        layers: made.layers.map(named),
        kept: made.kept.map(named),
        unsuited: made.unsuited.map(named),
      };
    },
  }),
  tool({
    name: "name_plate",
    title: "Name a plate",
    description: `Gives a plate, counted from 1, a name of its own besides its number, so that the user tells the plates apart, such as the material or the person it is for: the window shows it in the bar of the plates and over the plate as Plate 2 · Oak, the phone over the plate, and the files for xTool Studio carry it. Name a plate when the user asks, or when the plates differ in what they are for and the user would mix them up; an empty name takes the name away. At most ${MAX_PLATE_NAME} characters on one line. The name stays with its plate as nesting fills and empties the plates, and goes with a plate that is removed. Returns the names of all the plates, "" for a plate without one.`,
    input: {
      plate: plateInput.describe(
        "The plate, by its number counted from 1 or the name that it has",
      ),
      name: z
        .string()
        .max(MAX_PLATE_NAME * 2)
        .describe(
          `The name, at most ${MAX_PLATE_NAME} characters; "" takes it away`,
        ),
    },
    readOnly: false,
    run: (workspace, { plate, name }) => {
      const document = workspace.history.document;
      const plates = platesOf(document);
      const edit = namePlateEdit(document, plateNamed(document, plate), name);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const after = workspace.history.document;
      return {
        names: Array.from({ length: plates }, (_, at) =>
          plateNameOf(after, at),
        ),
      };
    },
  }),
  tool({
    name: "add_plate",
    title: "Add a plate",
    description:
      "Adds an empty plate after the last one, in its row of three or at the start of the next row (list_plates gives where each lies), for parts that don't fit onto the others; nest_objects adds the plates that it fills by itself. Not while the drawing has variants, whose drafts lie where the plates would. Returns how many plates the drawing takes.",
    input: {},
    readOnly: false,
    run: (workspace) => {
      const edit = addPlateEdit(workspace.history.document);
      if (!edit) {
        throw new DocumentError(
          "No plate can be added: the drawing takes the most plates already, or has variants, whose drafts lie where a plate would.",
        );
      }
      step(workspace, edit.label, edit.operations);
      return { plates: platesOf(workspace.history.document) };
    },
  }),
  tool({
    name: "remove_plate",
    title: "Remove an empty plate",
    description:
      "Removes an empty plate, counted from 1; the plates after it move one place to the left with what lies on them. A plate that holds objects stays: move or delete them first. Returns how many plates the drawing takes.",
    input: {
      plate: plateInput.describe(
        "The plate, by its number counted from 1 or its name",
      ),
    },
    readOnly: false,
    run: (workspace, { plate }) => {
      const { document } = workspace.history;
      const at = plateNamed(document, plate);
      const edit = removePlateEdit(document, at);
      if (!edit) {
        throw new DocumentError(
          `Plate ${at + 1} can't be removed: only an empty plate of a drawing of several goes.`,
        );
      }
      step(workspace, edit.label, edit.operations);
      return { plates: platesOf(workspace.history.document) };
    },
  }),
  tool({
    name: "set_plate_machine",
    title: "Make a plate on another machine",
    description:
      "Makes a plate after the first on a machine of its own, as each plate is a job of its own: x1 (the X1, 615 × 320 mm), c1 (the C1, 304.8 × 304.8 mm), o1 (the O1, 330 × 420 mm) or o1-small (the O1 on its small board, 330 × 122 mm); \"\" makes it on the artboard's machine again, which set_artboard chooses and which every plate without one of its own follows, the first plate always. So one project holds the parts that the X1 cuts and the prints of the O1 together, such as a box of wood and its printed lid. The plate takes the working area of its machine: the check, the processes that it offers, the nesting, the file for xTool Studio and open_in_xtool go by it, and the window shows it so. Where a machine makes the places of the plates larger or smaller, every plate moves with what lies on it, as one step; the photo of the bed under the plate goes where it came from another device. A back is made on its front's machine, which you choose instead; the O1 engraves no plate of two sides. Use it when the user wants parts of one project on another machine, rather than a second project. Returns the plates, each with its machine, its size and how many objects it holds (objectCount; list_plates lists their ids).",
    input: {
      plate: plateInput.describe(
        "The plate: its number, counted from 1, or its name",
      ),
      machine: z
        .enum(["", ...PLATE_MACHINES])
        .describe(
          'The machine: x1, c1, o1 or o1-small; "" for the artboard\'s',
        ),
    },
    readOnly: false,
    run: (workspace, { plate, machine }) => {
      const at = plateNamed(workspace.history.document, plate);
      const edit = plateMachineEdit(workspace.history.document, at, machine);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const document = workspace.history.document;
      return {
        changed: edit !== null,
        plates: plateSummaries(document).map((each) =>
          plateBrief(document, each),
        ),
      };
    },
  }),
  tool({
    name: "set_plate_back",
    title: "Engrave a plate on both sides",
    description: `Engraves a plate on both sides, as two jobs, such as a puzzle box with pictures on both faces of its parts: the plate holds the front, and a new plate right after it the back, made on the same machine, which you then draw the back onto with the usual tools. The window shows on the back's plate the front turned over, its blank, the line that it turns over about and the outlines of its parts, as the back lies in the laser once turned, so put each engraving of the back onto the outline of its part there; turnedParts gives their boxes on the canvas. The front's job engraves and scores the front and finds the blank: with align jig it cuts the blank out of the sheet last, and the sheet, which stays where it lies, holds the blank turned over in its hole; with frame it scores four corners round the blank onto what it lies on. The back's job engraves the back and cuts the front's parts out, turned over, as they can only come out once both sides are done; never draw them again on the back. The blank is the box of what the front makes with a margin round it (5 mm unless given), or the one given, in mm from the corner of the front's plate. flip sideways turns it about its upright middle line (left becomes right), upside-down about its level one. The file for xTool Studio and open_in_xtool give the two jobs as two plates in their order, and make_assembly_guide puts a step to turn the blank over at its start. The check warns of engravings of the back off the blank. Called again for a plate of two sides, it changes how it turns over, how it is found or its blank; remove makes it a plate of one side again, its back's plate going where it is empty. Refused on the O1, which turns nothing over, on the C1 with a jig, whose blade cuts no blank to hold, for a plate that is a back itself, and while the drawing has variants. Returns the front and the back plate, the blank, the axis, the corner of the back's plate and the front's parts there turned over.`,
    input: {
      plate: plateInput.describe(
        "The plate of the front: its number, counted from 1, or its name",
      ),
      flip: z
        .enum(SIDE_FLIPS)
        .optional()
        .describe(
          "How the blank turns over: sideways (about its upright middle line, which the user does unless told) or upside-down",
        ),
      align: z
        .enum(SIDE_ALIGNS)
        .optional()
        .describe(
          "How the back's job finds the blank: jig (the front's job cuts the blank out last and the sheet holds it, unless given, but on the C1) or frame (it scores four corners round it, the C1's)",
        ),
      margin: z
        .number()
        .min(0)
        .max(MAX_BLANK_MARGIN)
        .optional()
        .describe(
          "The margin round what the front makes, in mm, 5 unless given",
        ),
      blank: z
        .object({
          x: z.number().min(0),
          y: z.number().min(0),
          width: z.number().positive(),
          height: z.number().positive(),
        })
        .nullable()
        .optional()
        .describe(
          "The blank in mm from the corner of the front's plate, such as a board of its own size; null for the box of what the front makes again",
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Makes the plate one of one side again; its back's plate goes where it is empty",
        ),
    },
    readOnly: false,
    run: (workspace, { plate, remove, ...wish }) => {
      const document = workspace.history.document;
      const at = plateNamed(document, plate);
      if (remove) {
        const edit = oneSideEdit(document, at);
        if (!edit) {
          throw new DocumentError(
            backAt(document, at)
              ? `Plate ${at + 1} is the back of plate ${at}: give the front, plate ${at}.`
              : `Plate ${at + 1} has one side already.`,
          );
        }
        step(workspace, edit.label, edit.operations);
        return { plates: platesOf(workspace.history.document) };
      }
      const edit = backEdit(document, at, wish);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const after = workspace.history.document;
      if (blankOf(after, backOf(after, at) as PlateBack) === null) {
        return {
          ...backEntry(after, at),
          note: "The front makes nothing yet, so the blank follows once it does: draw the front, or give the blank.",
        };
      }
      return backEntry(after, at);
    },
  }),
  tool({
    name: "open_in_xtool",
    title: "Open a plate in xTool Studio",
    description:
      'Opens the drawing in xTool Studio, where the user starts the laser: a drawing of several plates one plate at a time, the plate that the window shows unless another is named, as each plate is a job of its own, and the window then shows the plate opened, as show_plate does; for the next plate, open it after the user lasered this one. With ids, only those objects open, such as one part of a job, named after the first of them; they lie on one plate, and objects on a hidden layer are refused. The file for xTool Studio goes beside the project, named as it is; a project without a file asks the user first where to save it, and opens nothing where they cancel. The same design opened again opens its file again, as xTool Studio or the user left it, never a copy each time, and xTool Studio shows its tab. xTool Studio only brings the tab of a file that it has open to the front, as it was, and never reads that file again, so a changed design goes into a new file, its name with the next number after it, such as "Box (2)", which opens in a new tab; the files before stay, as their tabs may still show them. Then tell the user, once, that the new state is in the new tab and that they may close the tab of the state before: note says which. On a plate of the O1 whose print has lines cut after it by the X1 or the C1 (a layer that cuts or scores, or the contour of a sticker), it first adds the three alignment marks of add_alignment_marks as one step, which the O1 prints and align_to_marks finds after; marks says so. Promptline sends no job to the machine itself. It opens nothing while a holder that the photo of the bed found, such as a clamp, is not kept free (reserve_area with holders: true), while a part lies on an area kept free or nearer to it than the gap, or where a laser would cut vinyl. Returns whether xTool Studio opened it, which plate, the tab of xTool Studio that shows it, and a note where it is a new tab beside the one of the state before.',
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these objects, groups or layers of one plate, such as a part of a job, which opens on the plate that they lie on",
        ),
      print: z
        .number()
        .int()
        .min(1)
        .max(8)
        .optional()
        .describe(
          'On a plate of the O1 whose pictures have print passes (list_print_passes): only this print, counted from 1, each a project of its own on the same place, named as "Box – Print 2 (White)", its inks set so that the user changes nothing in xTool Studio; without it every print opens, each in a tab of its own, in the order they print. On a plate that several devices make, each print is a step of its own, which open_step_in_xtool opens',
        ),
    },
    readOnly: false,
    run: async (workspace, { plate, ids: refs, print }) => {
      const open = workspace.openInXtool;
      if (!open) {
        throw new DocumentError(
          "This client opens nothing in xTool Studio: only the window of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const plates = platesOf(document);
      const ids = refs && idsOf(document, refs);
      const hidden = (ids ?? []).filter(
        (id) => !layerHolding(document, id).visible,
      );
      if (hidden.length > 0) {
        throw new DocumentError(
          `${namesOf(document, hidden)} lie(s) on a hidden layer, which xTool Studio doesn't get: show the layer first with update_layer and visible true, or leave them out.`,
        );
      }
      const lying = [
        ...new Set((ids ?? []).map((id) => plateOf(document, id))),
      ];
      const named =
        plate === undefined ? undefined : plateNamed(document, plate);
      if (
        lying.length > 1 ||
        (named !== undefined && ids && lying[0] !== named)
      ) {
        throw new DocumentError(
          `The objects lie on plate(s) ${lying.map((at) => at + 1).join(", ")}: each plate is a job of its own, so open the objects of one plate at a time, and name no other plate with them.`,
        );
      }
      const at = lying[0] ?? named ?? shownPlate(workspace);
      // A plate that several devices make opens step by step, each on its device.
      const made = projectSteps(document).filter((each) => each.plate === at);
      if (!ids && new Set(made.map((each) => each.device)).size > 1) {
        throw new DocumentError(
          `Plate ${at + 1} is made on several devices: ${made.map(stepWords).join(", then ")}. Open each step on its own with open_step_in_xtool, the first first; list_steps names them.`,
        );
      }
      noVinylOnLaser(
        document,
        ids ?? plateObjects(document, at),
        machineOf(plateArtboard(document, at), workspace.machines?.())?.id,
      );
      await noPartsOnHolders(workspace);
      showPlateIn(workspace, at);
      const went = await open(
        at,
        ids,
        print === undefined ? undefined : print - 1,
      );
      return {
        opened: went !== null,
        plate: at + 1,
        plates,
        ...(ids ? { objects: ids.length } : {}),
        ...(print ? { print } : {}),
        ...(went ? { tab: went.tab } : {}),
        ...(went?.tabs ? { tabs: went.tabs } : {}),
        ...(went?.earlier
          ? {
              note: `xTool Studio only brings the tab of a file that it has open to the front, as it was, so this state went into a new file, which opened in a new tab, "${went.tab}". Tell the user once that the new state is in the tab "${went.tab}", and that they may close the tab "${went.earlier}" with the state before, where it is still open.`,
            }
          : {}),
        ...(went?.marks ? { marks: marksPlacedText(went.marks) } : {}),
      };
    },
  }),
  // A project made on several devices, step by step
  // (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
  tool({
    name: "list_steps",
    title: "List the steps of a project on several devices",
    description:
      "Lists the steps of the drawing in the order that the user makes them, as the bar of the steps in the window shows them: plate by plate, on each plate first what the O1 prints, then what the X1 or the C1 cuts of the same material. Each layer goes to its device by its process: on a plate of the O1, what it engraves or prints and cuts the O1 prints, and what it cuts or scores the plate's cutter cuts, the X1 unless set_step names the C1; on a plate of the X1 or the C1, what it prints and cuts the O1 prints first. Each step is one job of xTool Studio on one device, which open_step_in_xtool opens, with its state: open, opened (in xTool Studio) or done, which the user ticks once the device made it, or set_step sets. Returns whether the drawing takes several devices, the step that comes next, each step (its number, its title as the bar shows it, plate, device, what it does, how many objects, its state, the step whose material it takes after, and of a print how high its ink stands in mm), the mat of the C1, and the offset kept for each pair of devices (measure_device_offset).",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const document = workspace.history.document;
      const all = projectSteps(document);
      const offsets = workspace.deviceOffsets?.get() ?? {};
      const next = nextStep(all);
      return {
        severalDevices: onSeveralDevices(all),
        next: next ? next.at + 1 : null,
        steps: all.map((each) => ({
          step: each.at + 1,
          plate: each.plate + 1,
          device: deviceName(each.device) || null,
          machine: each.device || null,
          does: each.role,
          objects: each.ids.length,
          state: each.state,
          ...(each.after === undefined ? {} : { after: each.after + 1 }),
          // Its name as the bar of the steps shows it, with its pass and its plate.
          title: stepTitle(textOf("en"), each, document),
          ...(each.height === undefined ? {} : { printHeight: each.height }),
        })),
        mat: document.workflow?.mat ?? "adhesive-12",
        offsets: OFFSET_PAIRS.map((pair) => ({
          pair,
          devices: pairName(pair),
          offset: offsetFor(offsets, pair),
        })),
      };
    },
  }),
  tool({
    name: "set_step",
    title: "Set a step of a project on several devices",
    description:
      "Sets what the bar of the steps sets in the window, all of a call as one step of the history, or nothing where any of it is refused: how far the user got with a step (state open, opened or done), the device that cuts what the O1 printed on the step's plate (cutter x1 or c1; only on a plate of the O1), and the mat of the C1 that it cuts on (mat adhesive-12, which holds material up to 3 mm, or electrostatic, up to 2 mm; no step needed). A step goes opened or done only after the steps before it on the same material are done, as the O1 prints before the X1 cuts the print out; where the user said in so many words that it is done all the same, give those words, quoted, as anyway. Returns the steps after it, as list_steps does.",
    input: {
      step: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("The step, counted from 1, as list_steps numbers it"),
      state: z.enum(["open", "opened", "done"]).optional(),
      cutter: z
        .enum(STEP_CUTTERS)
        .optional()
        .describe(
          "The device that cuts what the O1 printed on the step's plate",
        ),
      mat: z.enum(C1_MATS).optional().describe("The mat of the C1"),
      anyway: z
        .string()
        .optional()
        .describe(
          "The user's own words that a step is opened or done before the steps before it, quoted",
        ),
    },
    readOnly: false,
    run: (workspace, { step: number, state, cutter, mat, anyway }) => {
      if (state === undefined && cutter === undefined && mat === undefined) {
        throw new DocumentError(
          "Give a state, a cutter or a mat: set_step changes nothing else.",
        );
      }
      // Each change on the drawing after those before it, and none of them made where one
      // is refused.
      let document = workspace.history.document;
      const edits: Exclude<ReturnType<typeof matEdit>, null>[] = [];
      const make = (edit: ReturnType<typeof matEdit>) => {
        if (edit) {
          document = applyAll(document, edit.operations).document;
          edits.push(edit);
        }
      };
      if (mat !== undefined) {
        make(matEdit(document, mat));
      }
      if (state !== undefined || cutter !== undefined) {
        const chosen = stepNumbered(document, number);
        if (cutter !== undefined) {
          const machine = plateArtboard(document, chosen.plate).machine;
          if (!isO1(machine) || machine === "o1-rotary") {
            throw new DocumentError(
              `Plate ${chosen.plate + 1} is no plate of the O1 on its board, so the plate's own machine makes what it holds: a cutter goes only with a print of the O1. set_plate_machine makes it a plate of the O1.`,
            );
          }
          make(cutterEdit(document, chosen.plate, cutter));
        }
        if (state !== undefined) {
          // The same step after a new cutter, which names it anew in its place.
          const all = projectSteps(document);
          const now = all[chosen.at] as DeviceStep;
          if (state !== "open") {
            waitedFor(workspace, all, now, anyway);
          }
          make(stepStateEdit(document, now, state));
        }
      }
      // Named after the last, as how far the user got says the most.
      const last = edits.at(-1);
      if (last) {
        step(
          workspace,
          last.label,
          edits.flatMap((edit) => edit.operations),
        );
      }
      return stepsNow(workspace.history.document);
    },
  }),
  tool({
    name: "open_step_in_xtool",
    title: "Open a step in xTool Studio",
    description:
      "Opens one step of a project made on several devices in xTool Studio, as its button on the bar of the steps does: only the objects of that step, on the working area of its device, such as the print of the O1 alone, then the cut of the X1 alone, which the offset kept for the pair of devices moves (measure_device_offset), so that the cut lands on the print. It marks the step opened. It refuses a step whose material goes through a step before it that isn't done, as the X1 cuts out what the O1 printed only once it is printed: the user ticks the step before done in the window, or says so and set_step sets it; where the user said in so many words that it opens all the same, give those words, quoted, as anyway. The file goes beside the project, named after the plate and the step; Promptline starts no job, the user starts it in xTool Studio. Returns whether it opened, the step, its device, the tab of xTool Studio that shows it and a note where it is a new tab beside the one of the state before.",
    input: {
      step: z
        .number()
        .int()
        .min(1)
        .describe("The step, counted from 1, as list_steps numbers it"),
      anyway: z
        .string()
        .optional()
        .describe(
          "The user's own words that the step opens before the steps before it, quoted",
        ),
    },
    readOnly: false,
    run: async (workspace, { step: number, anyway }) => {
      const open = workspace.openStep;
      if (!open) {
        throw new DocumentError(
          "This client opens nothing in xTool Studio: only the window of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const chosen = stepNumbered(document, number);
      if (!chosen.device) {
        throw new DocumentError(
          `Plate ${chosen.plate + 1} names no machine, so step ${number} goes to no device: set_plate_machine names one.`,
        );
      }
      waitedFor(workspace, projectSteps(document), chosen, anyway);
      noVinylOnLaser(document, chosen.ids, chosen.device);
      await noPartsOnHolders(workspace);
      showPlateIn(workspace, chosen.plate);
      const went = await open(chosen.key);
      return {
        opened: went !== null,
        step: number,
        device: deviceName(chosen.device) || chosen.device,
        ...(went ? { tab: went.tab } : {}),
        ...(went?.earlier
          ? {
              note: `This state of the step went into a new file, which opened in a new tab of xTool Studio, "${went.tab}". Tell the user once that it is in the tab "${went.tab}", and that they may close the tab "${went.earlier}" with the state before.`,
            }
          : {}),
        ...(went?.marks ? { marks: marksPlacedText(went.marks) } : {}),
      };
    },
  }),
  tool({
    name: "measure_device_offset",
    title: "Measure the offset between two devices",
    description:
      'Measures once where the X1 or the C1 cuts a print of the O1, as the sheet Offset between Devices does, and keeps it for the pair (o1>x1 or o1>c1), so that the jobs of the second device after a print move by it. The test has three parts, one call each: open "print" opens in xTool Studio what the O1 prints on paper or card on its large board, two scales of 29 numbered line groups, in X and in Y, and three crosses; open "cut" opens what the second device makes once the user laid the print into it as they lay their prints, a line beside each printed one, each group at an offset of its own, and a cross on each printed cross, moved by the offset kept already; then the user tells the numbers of the line groups with the greatest overlap, in X and in Y, which groupX and groupY take, each an integer between 1 and 29, and the offset kept becomes what they say. A group at the end means the offset may be larger still: make the test again, which starts from the offset kept and makes it finer. forget forgets the pair\'s offset. Without any of them, it says the offset kept. Promptline starts no job and contacts no device. Returns the pair, the offset kept in mm and what was opened or read.',
    input: {
      pair: z.enum(OFFSET_PAIRS),
      open: z
        .enum(["print", "cut"])
        .optional()
        .describe("The part of the test to open in xTool Studio"),
      groupX: z.number().int().min(1).max(GROUPS).optional(),
      groupY: z.number().int().min(1).max(GROUPS).optional(),
      forget: z.boolean().optional(),
    },
    readOnly: false,
    run: async (workspace, { pair, open, groupX, groupY, forget }) => {
      const offsets = workspace.deviceOffsets;
      if (!offsets) {
        throw new DocumentError(
          "This client keeps no offset between devices: only the window of Promptline does.",
        );
      }
      const asked = [
        open !== undefined,
        groupX !== undefined || groupY !== undefined,
        forget === true,
      ].filter(Boolean).length;
      if (asked > 1) {
        throw new DocumentError(
          "Open a part of the test, read its groups, or forget the offset, one at a time.",
        );
      }
      if (open) {
        if (!workspace.openOffsetTest) {
          throw new DocumentError(
            "This client opens nothing in xTool Studio: only the window of Promptline does.",
          );
        }
        const went = await workspace.openOffsetTest(pair, open);
        if ("refused" in went) {
          throw new DocumentError(
            `xTool Studio didn't open the test: ${went.refused}`,
          );
        }
        return {
          pair,
          offset: offsetFor(offsets.get(), pair),
          opened: open,
          file: went.file,
        };
      }
      if (forget) {
        offsets.set(offsetsWith(offsets.get(), pair, null));
        return { pair, offset: null, forgotten: true };
      }
      if (groupX !== undefined || groupY !== undefined) {
        if (groupX === undefined || groupY === undefined) {
          throw new DocumentError(
            "Give the group of greatest overlap in X and in Y both, as the user read them off the test.",
          );
        }
        const reading = offsetReading(
          groupX,
          groupY,
          offsetFor(offsets.get(), pair),
        ) as NonNullable<ReturnType<typeof offsetReading>>;
        offsets.set(offsetsWith(offsets.get(), pair, reading.offset));
        return {
          pair,
          offset: reading.offset,
          ...(reading.edge
            ? {
                note: "A group at the end matched, so the offset may be larger still: make the test again, which starts from the offset kept.",
              }
            : {}),
        };
      }
      return { pair, offset: offsetFor(offsets.get(), pair) };
    },
  }),
  tool({
    name: "make_assembly_guide",
    title: "Make an assembly guide",
    description:
      "Makes an assembly guide of the design as a PDF, detailed and easy to follow, which the chat offers the user to download and to open: a cover with the title, a picture (one of the chat, else the finished piece in 3D, which the guide draws itself where the parts are placed, so give none for that), how long it takes, how hard it is and how many parts and steps; a page of what the user needs, the tools and material to tick off and the parts, each with a letter, its outline, its count and its size in mm; a map of the plates as the laser cuts them, each part with its letter, to find it; then the numbered steps, each with its words, the parts that it takes by their letters with their outlines and how many of each it puts on, the parts that lie there from before faint, one or more pictures, which every step has, and a tip or a caution. The 3D pictures of the steps come in this same call: give each step that puts parts together a view, and the guide draws the views of all its steps at once in the window of Promptline, in seconds, as render_3d draws them: lit with soft shadows, the parts placed so far, the new parts of the step in a muted blue, lifted out of their place with arrows to where they go, the camera aimed at them. Place the parts with place_parts in the order that one assembles them, and give a view only focus, the parts that the step adds by their places in that order, such as [3] or [5, 6]: it shows the parts placed up to them. Of many new parts of one shape, as the profiles of a tyre, the picture lifts one, and a small new part shows large in a circle beside it, so put alike parts into one step. A guide of more than some twelve steps gets chapters, the assemblies of the piece, such as Undercarriage, Wheels, Cabin: give each step that begins one its chapter, and the cover shows them with the piece as each leaves it. Give a view parts, how many show, only where its step shows other parts than those, such as one that adds none or closes a part placed before the last; apart lays the parts out, pose stands the joints of set_joints. A view's picture comes first among the step's pictures; pictures adds pictures of the chat after it, such as a photo or a generated picture, and a step without a view needs one or more of them, such as the still of show_3d. Take the pictures of a guide this way, not with render_3d first. A step with a view takes the parts that it puts on from its view, and counts them, so leave its parts out or name them all, the parts that it puts on with those that it only names. The guide thinks along and checks the steps by their views before it draws: each part of the model in a part of the guide, each part put on by one step, the first whose picture shows it, each letter taken by a step, no part inside another, below the floor or touching none, as the fit of place_parts finds them, and each part held by the parts below it once the piece is whole; a step whose new parts hold only once a later part is on, as the outer ring of a wheel with its tyre, says on its own what to hold until then, by the letter of that part. Of the new pictures of a slideshow, only those that the user chose with Use This One go in, unless the user named them in the chat, whose words said then gives. Without parts, each group of the design is a part, else each object on a layer that is cut; where label_parts scored the letters onto the parts, the parts are those of the letters, in their order, each with its copies, given parts must give each part the letter that it carries, and the list of the parts says that the letters are scored on them. Write the steps short and plain, one action each, in the user's language, naming the parts by their letters, such as \"Glue side wall B into the slots of base A.\", and give the language. The chat shows the PDF with a button to download it, so tell the user that it is there. It refuses 3D pictures of a model whose check says that it lacks parts that the laser cuts, such as a hook glued in a lid, or the back of a part: place them, each on the part that it is glued on, or leave out with why what doesn't belong in the finished piece, such as a test cut, and take the pictures anew. Its views refuse as render_3d does: while layers that you hid yourself stay hidden, until the parts that the laser cuts are placed and those that move have their joints, without the engravings only by the user's words in bare, and where a step would lift a new part out through parts placed before it, as it goes in only through them, such as a windscreen after the bonnet that leaves it no room: put it in before them with the order of place_parts that the refusal gives, so that the steps go in the order that one can build them, or show it in place with lift false. A guide it refuses names every reason at once, each picture to take anew among them. A drawing with plates of two sides (set_plate_back) gets at its start a step for each that turns the blank over between its two jobs, with its picture, which Promptline writes in the guide's language: don't write it yourself. Returns its file, how many steps turn a blank over (turns), the steps that say what to hold (holds), those whose look would have shown the parts by their edges alone, which the guide shows from another side (turned; edit_assembly_guide keeps a look that the user asks for), and where steps have views a sheet of their pictures, numbered, to look at, with for each its step as the guide counts it, its file of the chat, and the parts that it shows new and see-through.",
    input: {
      title: z
        .string()
        .min(1)
        .max(120)
        .describe("The title, such as Box with a lid"),
      subtitle: z.string().max(200).optional(),
      intro: z
        .string()
        .max(2000)
        .optional()
        .describe("What it is and what it is for, a short paragraph"),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe("The language of the headings, the user's; en unless given"),
      time: z
        .string()
        .max(40)
        .optional()
        .describe("How long it takes, such as 30 min"),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tools: z
        .array(z.string().min(1).max(120))
        .max(30)
        .optional()
        .describe(
          "The tools and material besides the parts, such as wood glue or sandpaper 240",
        ),
      picture: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat for the cover, such as a photo of the finished piece; without it, the guide draws the finished piece in 3D itself where its parts are placed, else the parts as they lie on the plates",
        ),
      parts: z
        .array(
          z.object({
            name: z.string().min(1).max(80),
            ids: z.array(z.string()).min(1).describe(GROUPED),
            count: z.number().int().min(1).max(999).optional(),
          }),
        )
        .max(GUIDE_LIMITS.parts)
        .optional()
        .describe(
          "The parts in the order of their letters A, B, C…, copies as one part, but parts that look alike and go to places of their own each as one, as the discs of a number lock for different digits; those of the letters that label_parts scored on the parts, else each group of the design, else each object cut, unless given",
        ),
      steps: z
        .array(
          z.object({
            text: z.string().min(1).max(1500),
            parts: z
              .array(z.string())
              .max(26)
              .optional()
              .describe(
                "The letters of the parts that the step takes; with a view, those that it puts on come from its view unless given, and given they name them all",
              ),
            view: stillShape(
              "How many parts show, in the order of place_parts; unless given, the parts placed up to the last part of focus, all without focus",
            )
              .optional()
              .describe(
                "The 3D picture of the step, which the guide draws in this call and puts first among its pictures: focus the parts that the step adds, as a picture of render_3d",
              ),
            pictures: z
              .array(z.string().min(1))
              .min(1)
              .max(GUIDE_LIMITS.pictures)
              .optional()
              .describe(
                `The paths of pictures of the chat that show the step, after the picture of its view: one or more where the step has no view, one at least of its own that no other step shows, such as a photo, a generated picture or the still of show_3d; ${GUIDE_LIMITS.pictures - 1} at most beside a view`,
              ),
            tip: z.string().max(500).optional(),
            warning: z.string().max(500).optional(),
            chapter: z
              .string()
              .min(1)
              .max(GUIDE_LIMITS.chapter)
              .optional()
              .describe(
                "The chapter that the step begins, such as Undercarriage, in the language of the guide; the steps after it belong to it until one begins another",
              ),
          }),
        )
        .min(1)
        .max(60),
      finish: z
        .string()
        .max(1000)
        .optional()
        .describe("What to do when it is done, such as how to care for it"),
      said: saidPictures,
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, args) => {
      if (!workspace.offerGuide) {
        throw new DocumentError(
          "This client makes no PDF: only the chat of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const thickness =
        buildThickness(document, libraryOf(workspace)) ??
        checkThickness(document);
      // The parts by the letters that label_parts scored on them, where it did.
      const lettering = guideLettering(document, thickness, args.parts);
      const parts = guideParts(document, lettering.parts, thickness);
      // Each reason at once: the agent tried seven times, mending one reason a time.
      const reasons: string[] = [];
      if (lettering.mismatches.length > 0) {
        reasons.push(
          letterMismatchText(lettering.mismatches, args.parts !== undefined),
        );
      }
      const check = (test: () => void) => checked(reasons, test);
      const empty = (args.parts ?? []).filter(
        (part) => !boxOfIds(document, idsNamed(document, part.ids)),
      );
      if (empty.length > 0) {
        reasons.push(
          `These parts draw nothing: ${empty.map((part) => part.name).join(", ")}.`,
        );
      }
      const letters = parts.map((part) => part.letter);
      // The views of the steps, drawn in one call once nothing refuses the guide: each
      // picture first among those of its step, by a name of its view until it is drawn.
      const views = args.steps.flatMap((step, at) =>
        step.view === undefined
          ? []
          : [{ at, label: `step ${at + 1}`, still: guideStill(step.view) }],
      );
      // Each chapter with the piece as the last view of its steps leaves it.
      const inChapters = filledChapters(args.steps);
      const chapters = chaptersOf(inChapters);
      const ends = (chapters.length > 1 ? chapters : []).flatMap(
        ({ title, from, to }) => {
          const last = views.findLast(
            (view) =>
              view.at >= from &&
              view.at <= to &&
              view.still.parts !== undefined,
          );
          return last
            ? [
                {
                  label: `the chapter ${title}`,
                  title,
                  still: { parts: last.still.parts },
                },
              ]
            : [];
        },
      );
      const viewed = new Map(views.map((view) => [view.at, view]));
      const own = (at: number) => {
        const view = viewed.get(at);
        return view ? [viewName(view.still)] : [];
      };
      const paths = args.steps.map((step, at) => ({
        parts: step.parts ?? [],
        pictures: [...own(at), ...(step.pictures ?? [])],
      }));
      // The letters and the steps without a picture by the paths given; the pictures
      // borrowed from other steps once they are read, by what they show.
      for (const refusal of guideRefusals(paths, letters)) {
        if (refusal.kind !== "borrowed") {
          reasons.push(guideRefusalText(refusal));
        }
      }
      reasons.push(...crowdedSteps(paths));
      const language = args.language ?? "en";
      let planned: PlannedStills | null = null;
      // The steps whose look would show the parts by their edges alone.
      let turned: { step: number; look: Look }[] = [];
      // What the views tell of their steps: the parts of each where it names none, how
      // many it puts on, what to hold, and whether the steps build the whole piece.
      let told: ViewedStep[] = args.steps.map(() => ({}));
      // The steps by their views only where the views show the whole piece, each its
      // focus among the parts that it shows, as the other reasons say otherwise.
      let viewsChecked = views.length === 0;
      let order: readonly string[] = [];
      if (views.length > 0) {
        const stills = plannedStills(
          workspace,
          [...views, ...(args.picture ? [] : [PIECE_VIEW]), ...ends],
          args.bare,
          "The guide",
          { turn: true },
        );
        turned = stills.turned.map((at) => {
          const view = views[at] as (typeof views)[number];
          return { step: view.at + 1, look: view.still.look as Look };
        });
        reasons.push(...stills.reasons);
        planned = stills.planned;
        order = stills.order;
        viewsChecked =
          stills.model !== null &&
          modelWhole(workspace) &&
          // guideStill shows the parts up to the last of a focus, unless told.
          views.every(({ still }) =>
            (still.focus ?? []).every(
              (place) => place <= Math.min(still.parts as number, order.length),
            ),
          );
        if (stills.model && viewsChecked) {
          const letterOf = partLettersOf(document, parts);
          const viewed = viewedSteps(
            stills.model,
            stills.order,
            args.steps,
            parts,
            letterOf,
            language,
            "Step",
          );
          told = viewed.steps;
          reasons.push(
            ...viewed.reasons,
            ...guideGaps(
              stills.model,
              stills.order,
              viewed.views,
              args.steps.map((step, at) => ({
                parts: step.parts ?? [],
                viewed: viewed.views[at] !== null,
              })),
              parts,
              letterOf,
            ),
          );
          check(() =>
            noWrongFit(workspace, stills.model as SolidModel, "The guide"),
          );
        }
      }
      const stepParts = args.steps.map(
        (step, at) => (told[at] as ViewedStep).parts ?? step.parts ?? [],
      );
      if (viewsChecked) {
        reasons.push(...untakenParts(stepParts, parts));
      }
      reasons.push(
        ...guideOverflow(
          parts.length,
          stepParts,
          (document.plateBacks ?? []).length,
        ),
      );
      check(() => noModelGaps(workspace, "The guide"));
      const given = [
        args.picture,
        ...args.steps.flatMap((step) => step.pictures ?? []),
      ];
      check(() => noLackingViews(given));
      check(() => noUnchosenPictures(workspace, given, args.said));
      // A picture by what it shows, so that the same one under two names counts once.
      const pictures = new Map<string, Uint8Array>();
      const named = (file: string) => guidePictureIn(workspace, file, pictures);
      let steps: GuideStepSource[] = [];
      check(() => {
        steps = args.steps.map((step, at) => {
          const { counts, hold } = told[at] as ViewedStep;
          const { chapter } = inChapters[at] as { chapter?: string };
          return {
            text: step.text,
            ...(chapter === undefined ? {} : { chapter }),
            parts: stepParts[at] as readonly string[],
            ...(counts === undefined ? {} : { counts }),
            pictures: [...own(at), ...(step.pictures ?? []).map(named)],
            ...(step.tip === undefined ? {} : { tip: step.tip }),
            ...(step.warning === undefined ? {} : { warning: step.warning }),
            ...(hold === undefined ? {} : { hold }),
          };
        });
      });
      // A step without a picture has its reason above.
      for (const refusal of guideRefusals(steps, letters)) {
        if (refusal.kind === "borrowed") {
          reasons.push(guideRefusalText(refusal));
        }
      }
      if (reasons.length > 0) {
        throw refusedFor(reasons, "The guide waits");
      }
      const drawn = planned && (await drawnStills(planned, STILL_PIXELS));
      // The finished piece for the cover, drawn with the views, or alone where the steps
      // have none and its parts are placed; the guide goes without it where it can't be.
      const pieceBytes = args.picture
        ? undefined
        : drawn
          ? drawn.pictures[views.length]
          : await pieceDrawn(workspace);
      let piece: string | null = null;
      if (pieceBytes) {
        piece = guidePictureName(pieceBytes, "jpeg");
        pictures.set(piece, pieceBytes);
      }
      const chapterPictures = ends.map(({ title }, at) => {
        const bytes = drawn?.pictures[
          views.length + (args.picture ? 0 : 1) + at
        ] as Uint8Array;
        const name = guidePictureName(bytes, "jpeg");
        pictures.set(name, bytes);
        return { title, picture: name };
      });
      if (drawn) {
        const drawnAt = new Map(
          views.map((view, index) => {
            const bytes = drawn.pictures[index] as Uint8Array;
            const name = guidePictureName(bytes, "jpeg");
            pictures.set(name, bytes);
            return [view.at, { name, still: view.still }];
          }),
        );
        steps = steps.map((step, at) => {
          const shows = drawnAt.get(at);
          return shows === undefined
            ? step
            : {
                ...step,
                pictures: [shows.name, ...step.pictures.slice(1)],
                view: keptView(shows.still, order, shows.name),
              };
        });
      }
      // Each plate of two sides first turns its blank over, between its two jobs.
      const turns = (document.plateBacks ?? []).flatMap(
        (back): GuideStepSource[] => {
          const bytes = turnPicture(document, back);
          if (!bytes) {
            return [];
          }
          const name = guidePictureName(bytes, "png");
          pictures.set(name, bytes);
          return [
            { ...turnStepText(back, language), parts: [], pictures: [name] },
          ];
        },
      );
      const source: GuideSource = {
        title: args.title,
        subtitle: args.subtitle,
        intro: args.intro,
        language,
        time: args.time,
        difficulty: args.difficulty,
        ...(lettering.lettered ? { lettered: true } : {}),
        tools: args.tools ?? [],
        cover: args.picture ? named(args.picture) : null,
        ...(piece === null ? {} : { piece }),
        design: guideDesign(document, parts),
        parts,
        plates: guidePlates(document, parts),
        ...(chapterPictures.length > 0 ? { chapters: chapterPictures } : {}),
        steps: [...turns, ...steps],
        finish: args.finish,
      };
      const kept = { source, pictures };
      const file = await workspace.offerGuide(
        guidePage(kept),
        guideFileName(args.title),
        kept,
      );
      // The steps that say what to hold, which the agent may tell the user of.
      const holds = steps.flatMap((step, at) =>
        step.hold ? [{ step: turns.length + at + 1, hold: step.hold }] : [],
      );
      const made = {
        file,
        parts: parts.length,
        steps: turns.length + args.steps.length,
        ...(turns.length > 0 ? { turns: turns.length } : {}),
        ...(holds.length > 0 ? { holds } : {}),
        ...(turned.length > 0
          ? {
              turned: turned.map(({ step, look }) => ({
                step: turns.length + step,
                look,
              })),
            }
          : {}),
      };
      return drawn
        ? viewsSheet(made, drawn, [
            ...views.map((view) => ({ step: turns.length + view.at + 1 })),
            ...(args.picture ? [] : [{ cover: true }]),
            ...ends.map(({ title }) => ({ chapter: title })),
          ])
        : made;
    },
  }),
  tool({
    name: "edit_assembly_guide",
    title: "Edit an assembly guide",
    description:
      'Changes an assembly guide of the chat without making it anew, made by make_assembly_guide or edited by the user in the window: its texts, language, time, difficulty, tools, cover and its steps, one change after another: change a step\'s words, parts, view, pictures, tip or caution (an empty tip or caution takes it away), move it, add one after another (after 0 for the first), or remove one. The steps count from 1 as the guide stands when each change comes. With update, the guide first comes to the design of now: its parts under the same letters, its map of the plates, its counts and its 3D pictures are drawn anew, its words, tips and pictures of the chat stay; do that where outdated says that the design changed, and correct in the same call the words that name old sizes. A view draws the 3D picture of its step anew, as make_assembly_guide does, in place of the step\'s first picture; pictures given follow it in place of all the others. It counts the parts that its step puts on, says what to hold, and waits while parts lie inside each other, below the floor or touching none. The rules of make_assembly_guide hold: each step has a picture that no other step shows, and names only parts of the guide; of the new pictures of a slideshow only those that the user chose go in, unless said gives the words that name them. Use it whenever the user asks to change a guide, such as "make step 3 clearer" or "swap steps 4 and 5". It makes a new version of the PDF, the older ones folded under it in the chat, and for the phone. Returns its file, the file it changed, how many steps it has, in outdated where the design changed since, in updated what an update left for you to mend, such as steps whose parts are gone, and a sheet of the pictures drawn, numbered, with for each its change, its file of the chat and the parts that it shows new and see-through.',
    input: {
      guide: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The guide by its file, as make_assembly_guide returned it, or by its name, such as Box.pdf; the newest guide of the chat unless given",
        ),
      update: z
        .boolean()
        .optional()
        .describe(
          "Whether the guide is brought to the design of now first: its parts, its map of the plates and its 3D pictures, its words staying",
        ),
      title: z.string().min(1).max(GUIDE_LIMITS.title).optional(),
      subtitle: z
        .string()
        .max(GUIDE_LIMITS.subtitle)
        .optional()
        .describe("Empty takes it away"),
      intro: z
        .string()
        .max(GUIDE_LIMITS.intro)
        .optional()
        .describe("Empty takes it away"),
      language: z.enum(["en", "de"]).optional(),
      time: z
        .string()
        .max(GUIDE_LIMITS.time)
        .optional()
        .describe("Empty takes it away"),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tools: z
        .array(z.string().min(1).max(GUIDE_LIMITS.tool))
        .max(GUIDE_LIMITS.tools)
        .optional()
        .describe("All tools and material besides the parts"),
      picture: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat for the cover; empty for the finished piece in 3D, or the parts on their plates where the guide has none",
        ),
      finish: z
        .string()
        .max(GUIDE_LIMITS.finish)
        .optional()
        .describe("Empty takes it away"),
      steps: z
        .array(
          z.object({
            op: z
              .enum(["change", "move", "add", "remove"])
              .describe("What the change does to the steps"),
            step: z
              .number()
              .int()
              .min(1)
              .optional()
              .describe("The step to change, move or remove, counted from 1"),
            to: z
              .number()
              .int()
              .min(1)
              .optional()
              .describe("Where move puts the step, counted from 1"),
            after: z
              .number()
              .int()
              .min(0)
              .optional()
              .describe(
                "The step after which add puts the new one; 0 for the first",
              ),
            text: z.string().min(1).max(GUIDE_LIMITS.text).optional(),
            parts: z
              .array(z.string())
              .max(GUIDE_LIMITS.stepParts)
              .optional()
              .describe("All letters of the parts that the step takes"),
            view: stillShape(
              "How many parts show, in the order of place_parts; unless given, the parts placed up to the last part of focus, all without focus",
            )
              .optional()
              .describe(
                "The 3D picture of the step, which the guide draws anew in this call: in place of the step's first picture, or first before pictures where given",
              ),
            pictures: z
              .array(z.string().min(1))
              .min(1)
              .max(GUIDE_LIMITS.pictures)
              .optional()
              .describe(
                "All pictures of the step, or all after the picture of its view, the paths of pictures of the chat, one at least of its own that no other step shows",
              ),
            tip: z
              .string()
              .max(GUIDE_LIMITS.note)
              .optional()
              .describe("Empty takes it away"),
            warning: z
              .string()
              .max(GUIDE_LIMITS.note)
              .optional()
              .describe("The caution; empty takes it away"),
            chapter: z
              .string()
              .max(GUIDE_LIMITS.chapter)
              .optional()
              .describe(
                "The chapter that the step begins, with the steps after it that were in the same one as it; empty takes it away",
              ),
          }),
        )
        .max(GUIDE_LIMITS.steps * 2)
        .optional()
        .describe("The changes of the steps, one after another"),
      said: saidPictures,
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, args) => {
      if (!(workspace.offerGuide && workspace.guides)) {
        throw new DocumentError(
          "This client edits no guide: only the chat of Promptline does.",
        );
      }
      const changes = Object.entries(args).filter(
        ([key, value]) =>
          key !== "guide" &&
          key !== "said" &&
          key !== "bare" &&
          value !== undefined,
      );
      if (changes.length === 0) {
        throw new DocumentError(
          "Nothing to change: give the title, another field or the changes of the steps.",
        );
      }
      const guides = workspace.guides.list();
      const chosen =
        args.guide === undefined
          ? guides.at(-1)
          : (guides.findLast((guide) => guide.file === args.guide) ??
            guides.findLast(
              (guide) =>
                guide.name === args.guide ||
                guide.name === guideFileName(args.guide as string),
            ));
      if (!chosen) {
        throw new DocumentError(
          guides.length === 0
            ? "The chat has no guide to edit: make one with make_assembly_guide."
            : `The chat has no guide ${args.guide}; its guides are ${[...new Set(guides.map((guide) => guide.name))].join(", ")}.`,
        );
      }
      const before = workspace.guides.read(chosen.file);
      if (!before) {
        throw new DocumentError(
          `The guide ${chosen.name} is gone with its files, as after Promptline started again: make it anew with make_assembly_guide.`,
        );
      }
      const update = args.update ? await updatedGuide(workspace, before) : null;
      // The other changes come after the update, on the steps as it leaves them.
      const read: ReadGuide = update
        ? {
            source: update.source,
            picture: (name) => update.pictures.get(name) as Uint8Array,
          }
        : before;
      const old = read.source;
      const asked = args.steps ?? [];
      const given = [
        args.picture || undefined,
        ...asked.flatMap((edit) => edit.pictures ?? []),
      ];
      noLackingViews(given);
      noUnchosenPictures(workspace, given, args.said);
      const pictures = new Map<string, Uint8Array>();
      const named = (file: string) => guidePictureIn(workspace, file, pictures);
      // The views of the changes, drawn in one call before the steps change, so that a
      // step that shows only what another shows is found by the picture itself.
      const views = asked.flatMap((edit, at) =>
        edit.view === undefined
          ? []
          : [{ at, label: `change ${at + 1}`, still: guideStill(edit.view) }],
      );
      let drawn: DrawnStills | null = null;
      const drawnAt = new Map<number, GuideStepView>();
      // What the views tell of their steps: how many of each part they put on, and what
      // to hold, by the letters of the parts as the guide took them.
      let told: ViewedStep[] = [];
      if (views.length > 0) {
        // From the look that the edit asks for, as the user wants that picture.
        const stills = plannedStills(workspace, views, args.bare, "The guide", {
          turn: false,
        });
        const reasons = [...stills.reasons];
        if (stills.model && modelWhole(workspace)) {
          const viewed = viewedSteps(
            stills.model,
            stills.order,
            asked,
            old.parts,
            partLettersOf(workspace.history.document, old.parts),
            args.language ?? old.language,
            "Change",
            firstPieces(old.steps),
          );
          reasons.push(...viewed.reasons);
          told = viewed.steps;
          const { model } = stills;
          checked(reasons, () => noWrongFit(workspace, model, "The guide"));
        }
        const { planned } = stills;
        if (!planned || reasons.length > 0) {
          throw refusedFor(reasons, "The views wait");
        }
        drawn = await drawnStills(planned, STILL_PIXELS);
        for (const [index, view] of views.entries()) {
          const bytes = drawn.pictures[index] as Uint8Array;
          const name = guidePictureName(bytes, "jpeg");
          pictures.set(name, bytes);
          drawnAt.set(view.at, keptView(view.still, stills.order, name));
        }
      }
      const edits: GuideStepEdit[] = asked.map((edit, at) => {
        const { counts, hold } = told[at] ?? {};
        return {
          ...edit,
          view: drawnAt.get(at),
          pictures: edit.pictures?.map(named),
          ...(counts === undefined ? {} : { counts }),
          ...(hold === undefined ? {} : { hold }),
        };
      });
      const steps = heldSteps(
        editedSteps(old.steps, edits),
        old.language,
        args.language,
      );
      if (steps.length === 0 || steps.length > GUIDE_LIMITS.steps) {
        throw new DocumentError(
          `A guide has 1 to ${GUIDE_LIMITS.steps} steps; the changes leave ${steps.length}.`,
        );
      }
      const refusals = [
        ...guideRefusals(
          steps,
          old.parts.map((part) => part.letter),
        ).map(guideRefusalText),
        ...crowdedSteps(steps),
        ...guideOverflow(
          0,
          steps.map((step) => step.parts),
          0,
        ),
      ];
      if (refusals.length > 0) {
        throw new DocumentError(refusals.join(" "));
      }
      const cover =
        args.picture === undefined
          ? old.cover
          : args.picture === ""
            ? null
            : named(args.picture);
      const source: GuideSource = {
        ...old,
        title: args.title ?? old.title,
        subtitle: cleared(old.subtitle, args.subtitle),
        intro: cleared(old.intro, args.intro),
        language: args.language ?? old.language,
        time: cleared(old.time, args.time),
        difficulty: args.difficulty ?? old.difficulty,
        tools: args.tools ?? old.tools,
        cover,
        ...(old.chapters
          ? { chapters: keptChapters(old.chapters, old.steps, steps) }
          : {}),
        steps,
        finish: cleared(old.finish, args.finish),
      };
      const kept = { source, pictures: keptPictures(source, pictures, read) };
      const file = await workspace.offerGuide(
        guidePage(kept),
        guideFileName(source.title),
        kept,
      );
      const outdated = changesText(
        guideChanges(workspace.history.document, old),
      );
      const made = {
        file,
        from: chosen.file,
        steps: steps.length,
        ...(outdated && !update ? { outdated } : {}),
        ...(update ? { updated: updateText(update) } : {}),
      };
      if (!drawn && update?.drawn) {
        return viewsSheet(made, update.drawn, update.whose);
      }
      return drawn
        ? viewsSheet(
            made,
            drawn,
            views.map((view) => ({ change: view.at + 1 })),
          )
        : made;
    },
  }),
  tool({
    name: "list_parts",
    title: "List the parts to build in 3D",
    description: `Lists the parts that the laser cuts out of the design, as build_in_solidcraft builds them in 3D: each closed outline that a shown layer cuts, plate by plate, with the closed outlines right inside it as its holes, whether they are parts of one path or objects of their own. Each part with its id, its name where it isn't its id, its plate counted from 1, whose name plateNames gives by its number where it has one (a name such as 'Lid inside' or 'Deckel außen (gewendet)' says which face of a part a plate holds, and that a plate holds the back of a part turned over), its box on that plate in mm (x and y of its top left corner from the plate's, its width and height), its area in mm², how many holes it has with the box of each on the plate in holeBoxes (the first ${LISTED_HOLES}) and, once placed, its middle in the world, half through the material, where the axis of a hinge goes, and where place_parts put it, if it did: its corner, which way its laser side faces, its turn and its box in the world; or why it left it out. Also the thickness of the material that a build takes: as place_parts gave it, else the material of the drawing; null without either. An id stays while the design changes elsewhere. Look at a part with render_preview and zoom on the id of its object, the part of the id before a colon. Lists ${LISTED_PARTS} parts at a time: where there are more, total and more say so, and offset lists the next. Each answer carries the version of the drawing that it read: with that version as since, list_parts lists only the parts whose entry changed after it, by you or by the user, and the ids of those that went (removed), the same call otherwise; a version too old or unknown lists them all, with sinceUnknown. Read the parts once, then with since.`,
    input: {
      plate: plateInput
        .optional()
        .describe(
          "Only the parts of this plate, by its number counted from 1 or its name",
        ),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
          `How many parts to pass over, for those after the first ${LISTED_PARTS}`,
        ),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of list_parts, get_document or read_bed gave: only the parts that changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { plate: chosen, offset = 0, since }) => {
      const document = workspace.history.document;
      const plate =
        chosen === undefined ? undefined : plateNamed(document, chosen) + 1;
      const { before, said } = versionOf(document, since);
      const { thickness, parts } = partEntries(workspace, document, plate);
      let listed = parts;
      let removed: string[] = [];
      // Since a version: the parts whose entry is another now, and those that went.
      if (before) {
        const was = new Map(
          partEntries(workspace, before, plate).parts.map((part) => [
            part.id,
            JSON.stringify(part),
          ]),
        );
        listed = parts.filter(
          (part) => was.get(part.id) !== JSON.stringify(part),
        );
        const now = new Set(parts.map((part) => part.id));
        removed = [...was.keys()].filter((id) => !now.has(id));
      }
      const count = listed.length;
      const after = count - offset - LISTED_PARTS;
      const page = listed.slice(offset, offset + LISTED_PARTS);
      const named = [...new Set(page.map((part) => part.plate))].flatMap(
        (number) => {
          const name = document.plateNames?.[number - 1];
          return name ? [[String(number), name] as const] : [];
        },
      );
      return {
        ...said,
        thickness,
        ...(count > LISTED_PARTS || offset > 0 ? { total: count, offset } : {}),
        ...(after > 0
          ? {
              more: `${after} more part(s): list_parts with offset ${offset + LISTED_PARTS}, or with a plate`,
            }
          : {}),
        ...(named.length > 0 ? { plateNames: Object.fromEntries(named) } : {}),
        parts: page,
        ...(removed.length > 0 ? { removed } : {}),
      };
    },
  }),
  tool({
    name: "place_parts",
    title: "Place parts in 3D",
    description: `Places parts of list_parts in the world, so that build_in_solidcraft builds the design assembled: exactly as the laser cuts them, never other parts; agree with the user how they go together, and which move. The world is in mm: x to the right, y to the back, z up; the floor is z = 0. A part lies by its laser side, the face that the laser worked on, which shows its engraving: facing says which way that side faces, and its material lies behind it, as thick as the material, or as sheets says of parts cut from another. at is where the top left corner of the part's box, as its plate shows it, lies on the laser side. Without turn, the plate's right and down go: up, to +x and -y (the plate seen from above, its top edge at the back); down, to +x and +y (laser side underneath); front (towards -y), to +x and -z (upright, read from the front); back (+y), to -x and -z; right (+x), to +y and -z; left (-x), to -y and -z. turn turns it about the way that it faces, anticlockwise as one looks at its laser side: a front turned by 90 stands on its left edge. A part that lies at an angle, as a windscreen leaning on its pillars, a sloping roof or a tread in a groove of a wheel, takes tilt besides: it turns after its facing and turn about a line, by degrees, anticlockwise as one looks from the tip of the line's axis back along it, as a hinge of set_joints turns. The line goes through the corner at, which stays, or through a point given as through, such as a point of the edge that the part leans on: at then is where the corner lies before the tilt, as if the part stood straight. So a windscreen facing front, standing on its bottom edge along x, leans back by 30° with tilt { axis: [1, 0, 0], degrees: -30, through: a point of that edge }; never fake an angle with a joint. So for a box of 400 × 280 × 200 mm outside, of 6 mm wood, its laser sides out: the bottom faces down at [0, 0, 0] (its top edge at the front); the front faces front at [0, 0, 200]; the back faces back at [400, 280, 200]; the left faces left at [0, 280, 200]; the right faces right at [400, 0, 200]; a lid faces up at [0, 280, 206] on top. Which face is the laser side matters: its engravings show there. Read the names of the plates: a plate named inside, such as "Deckel innen", holds the face that faces into the box, so a lid of it faces down, its laser side inside, and its engravings show when it opens. Where another plate holds the part turned over to engrave its back, as "Deckel außen (gewendet)", give it as back: the plate, where the top left corner of the part's box lies on it turned over, and how it was turned over; its engravings then show on the back. Fingers and slots meet where the outlines say: read their sizes with list_parts and render_preview; build_in_solidcraft checks the model against the plates. Place every part that the laser cuts for the build, the small ones too: axles, pins, knobs, blocks and a hook glued on, where they are glued or put on, as engraved marks on the plates often show. The parts of a plate named as a test, a sample, a spare or a jig stay out by themselves; leave_out leaves out others that don't belong to the build, each with why, as build_in_solidcraft names each part that misses otherwise. Until a part is placed, the build lays all of them flat as on their plates. Give on for a part glued or fixed on another, such as a hook glued on a lid, a knob or pins on a latch, or a wheel fixed on its axle, so that it moves with it as the joints of set_joints move that part; a part glued on another has no joint of its own. The parts are in the order that one puts them in, as they were placed first, which the 3D pictures and the views of a guide count; order puts parts placed already in another, such as a windscreen before the bonnet that leaves it no room to go in, without placing them again. The joints of set_joints stay while their parts stay placed. One step of the history. Returns each placed part with its box in the world, min and max, a tilted one with its corner after the tilt and the normal of its laser side, where more than ${LISTED_PLACED} are placed those of this call alone, each with its place in the order, and how many in all (total), the parts left out with why, marks: what the assembled piece now covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do, none where all show; and fit: what the fit of the placed parts shows, as the check of a build finds it, such as a finger or a stem inside another part, slots that stay empty or a part that touches none, each in words: place such a part again where its fingers go into the slots that they are for, as a windscreen with its stems in the notches of the side walls and its top edge flush with the roof, before you go on; none where all fit.`,
    input: {
      parts: z
        .array(
          z.object({
            id: z.string().describe("The id of a part, as list_parts gives it"),
            at: z
              .tuple([z.number(), z.number(), z.number()])
              .describe(
                "Where the top left corner of the part's box lies on its laser side, x, y and z in mm",
              ),
            facing: z
              .enum(FACINGS)
              .describe("Which way the laser side of the part faces"),
            turn: z
              .number()
              .min(-360)
              .max(360)
              .optional()
              .describe(
                "How far it turns about the way that it faces, in degrees, anticlockwise as one looks at its laser side; 0 unless given",
              ),
            tilt: z
              .object({
                axis: z
                  .tuple([z.number(), z.number(), z.number()])
                  .describe(
                    "The direction of the line that it turns about, x, y and z, as from `from` to `to` of a hinge; not all 0",
                  ),
                degrees: z
                  .number()
                  .min(-360)
                  .max(360)
                  .describe(
                    "How far it turns, anticlockwise as one looks from the tip of the axis back along it",
                  ),
                through: z
                  .tuple([z.number(), z.number(), z.number()])
                  .optional()
                  .describe(
                    "A point of the line in mm, such as one of the edge that it leans on; at is then where the corner lies before the tilt. Unless given, the line goes through the corner at, which stays",
                  ),
              })
              .optional()
              .describe(
                "How it turns besides about a line, to lie at an angle; none for a part that faces one of the six ways",
              ),
            back: z
              .object({
                plate: z
                  .number()
                  .int()
                  .min(1)
                  .describe("The plate that holds the back, counted from 1"),
                x: mm(
                  "Where the left edge of the part's box lies on that plate, turned over, from the plate's left edge",
                ),
                y: mm(
                  "Where the top edge of the part's box lies on that plate, turned over, from the plate's top edge",
                ),
                flip: z
                  .enum(FLIPS)
                  .optional()
                  .describe(
                    "How it was turned over: sideways, its left and right swapped (the default), or upside-down, its top and bottom swapped",
                  ),
              })
              .optional()
              .describe(
                "Where the engravings of its back are drawn: another plate, which holds the part turned over",
              ),
            on: z
              .string()
              .optional()
              .describe(
                "The id of the part that it is glued or fixed on, so that it moves with it, as a hook glued on a lid turns with the lid, or a knob on a latch slides with it",
              ),
          }),
        )
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "The parts to place, each where it lies; one placed already moves",
        ),
      leave_out: z
        .array(
          z.object({
            id: z.string().describe("The id of a part, as list_parts gives it"),
            why: z
              .string()
              .min(1)
              .max(MAX_LEFT_REASON)
              .describe(
                "Why it doesn't belong to the build, such as a spare or a jig, in the user's language",
              ),
          }),
        )
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "Parts that stay out of the build on purpose; one placed leaves its place",
        ),
      remove: z
        .array(z.string())
        .optional()
        .describe(
          "The ids of parts that leave the assembly, placed or left out, as undecided",
        ),
      clear: z
        .boolean()
        .optional()
        .describe(
          "Whether all placed parts, the parts left out and the joints leave the assembly first",
        ),
      order: z
        .array(z.string())
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "Placed parts by their ids in the order that one puts them in: from the place of the first of them now on, they come in this order, and the others after them in theirs",
        ),
      sheets: sheetsInput,
      thickness: mm(
        "The thickness of the material, where the material of the drawing doesn't say it, or another; that of every part without a sheet of its own",
      )
        .positive()
        .max(MAX_ASSEMBLY_THICKNESS)
        .optional(),
    },
    readOnly: false,
    run: (
      workspace,
      {
        parts = [],
        leave_out = [],
        remove = [],
        clear,
        order = [],
        sheets,
        thickness,
      },
    ) => {
      const document = workspace.history.document;
      const known = new Map(
        solidParts(document).map((part) => [part.id, part]),
      );
      // A part placed before that the design no longer cuts, as one joined into another,
      // may still be named to remove: it leaves as the others do.
      const before = new Set([
        ...Object.keys(document.assembly?.parts ?? {}),
        ...Object.keys(document.assembly?.left ?? {}),
      ]);
      const unknown = [
        ...parts.flatMap((part) =>
          part.on === undefined ? [part.id] : [part.id, part.on],
        ),
        ...leave_out.map((part) => part.id),
        ...remove.filter((id) => !before.has(id)),
      ].filter((id) => !known.has(id));
      if (unknown.length > 0) {
        throw new DocumentError(
          `No part has the id ${unknown.join(", ")}: list_parts gives the ids of the parts.`,
        );
      }
      // The places of the parts that the design still cuts: one deleted, or joined into
      // another, leaves the assembly with its joints.
      const kept: Record<string, Placement> = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.parts ?? {})).filter(
          ([id]) => known.has(id),
        ),
      );
      // The parts left out that the design still cuts.
      const left: Record<string, string> = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.left ?? {})).filter(
          ([id]) => known.has(id),
        ),
      );
      for (const id of remove) {
        delete kept[id];
        delete left[id];
      }
      for (const part of leave_out) {
        delete kept[part.id];
        left[part.id] = part.why;
      }
      const flat = parts.filter(
        (part) =>
          part.tilt !== undefined &&
          Math.hypot(...part.tilt.axis) < MIN_TILT_AXIS,
      );
      if (flat.length > 0) {
        throw new DocumentError(
          `The tilt of ${flat.map((part) => part.id).join(", ")} has no axis: give the direction of the line that the part turns about, not all 0.`,
        );
      }
      for (const part of parts) {
        delete left[part.id];
        const tilt = part.tilt?.degrees
          ? {
              axis: unitAxis(part.tilt.axis),
              degrees: part.tilt.degrees,
            }
          : null;
        kept[part.id] = {
          at:
            tilt && part.tilt?.through
              ? tiltedPoint(part.at, part.tilt.through, tilt)
              : part.at,
          facing: part.facing,
          turn: part.turn ?? 0,
          ...(tilt ? { tilt } : {}),
          ...(part.back
            ? {
                back: {
                  plate: part.back.plate - 1,
                  at: [part.back.x, part.back.y],
                  flip: part.back.flip ?? "sideways",
                },
              }
            : {}),
          ...(part.on === undefined ? {} : { on: part.on }),
        };
      }
      // How thick each is where that isn't the material: as asked, as it was, or as the
      // parts of its plate.
      const all = [...known.values()];
      const own = ownThicknesses(
        document,
        all,
        thickness ?? buildThickness(document, libraryOf(workspace)),
        sheetsAsked(
          sheets,
          all.filter((part) => kept[part.id]),
          "placed",
        ),
      );
      let thicker = 0;
      for (const [id, placement] of Object.entries(kept)) {
        const thick = own.get(id);
        thicker += placement.thickness === thick ? 0 : 1;
        const { thickness: _, ...place } = placement;
        kept[id] = thick === undefined ? place : { ...place, thickness: thick };
      }
      // A part glued on another stays glued on it while both stay placed, never round in a ring.
      for (const [id, placement] of Object.entries(kept)) {
        if (placement.on !== undefined && !kept[placement.on]) {
          const { on: _, ...free } = placement;
          kept[id] = free;
        }
      }
      const ring = Object.keys(kept).filter(
        (id) => gluedRoot(kept, id) === null,
      );
      if (ring.length > 0) {
        throw new DocumentError(
          `The parts ${ring.join(", ")} are glued on each other round in a ring: glue each on a part that it moves with, and one of them on none.`,
        );
      }
      const moved = new Set(
        Object.values(clear ? {} : (document.assembly?.joints ?? {})).map(
          (joint) => joint.part,
        ),
      );
      const both = parts
        .filter((part) => part.on !== undefined && moved.has(part.id))
        .map((part) => part.id);
      if (both.length > 0) {
        throw new DocumentError(
          `The parts ${both.join(", ")} move by joints of their own: a part is glued on another or moves by a joint, not both; set_joints takes the joint away.`,
        );
      }
      // The parts named in order from the place of the first of them on, in that order.
      const unplaced = order.filter((id) => !kept[id]);
      if (unplaced.length > 0) {
        throw new DocumentError(
          `The order names parts that aren't placed: ${unplaced.join(", ")}. It takes the ids of placed parts, as placed gives them.`,
        );
      }
      const named = new Set(order);
      const ids = Object.keys(kept);
      const from = Math.min(ids.length, ...order.map((id) => ids.indexOf(id)));
      const placements = Object.fromEntries(
        [
          ...ids.slice(0, from),
          ...named,
          ...ids.slice(from).filter((id) => !named.has(id)),
        ].map((id) => [id, kept[id] as Placement]),
      );
      const keptThickness = thickness ?? document.assembly?.thickness;
      // The joints whose parts stay placed, as a part placed anew keeps its joint.
      const joints = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.joints ?? {})).filter(
          ([, joint]) =>
            kept[joint.part] && (joint.base === null || kept[joint.base]),
        ),
      );
      const assembly =
        Object.keys(kept).length > 0 ||
        Object.keys(left).length > 0 ||
        keptThickness !== undefined
          ? {
              parts: placements,
              ...(keptThickness === undefined
                ? {}
                : { thickness: keptThickness }),
              ...(Object.keys(joints).length > 0 ? { joints } : {}),
              ...(Object.keys(left).length > 0 ? { left } : {}),
            }
          : null;
      const after = step(
        workspace,
        parts.length > 0
          ? `Place ${parts.length} part${parts.length === 1 ? "" : "s"} in 3D`
          : leave_out.length > 0
            ? `Leave ${leave_out.length} part${leave_out.length === 1 ? "" : "s"} out of 3D`
            : order.length > 0
              ? "Change the order of the parts in 3D"
              : sheets && thicker > 0
                ? `Set the thickness of ${thicker} part${thicker === 1 ? "" : "s"} in 3D`
                : "Change the parts in 3D",
        [{ type: "set-assembly", assembly }],
      );
      const thick = buildThickness(after, libraryOf(workspace));
      const marked = markAnswer(after);
      // The fit of what is placed, as the check of a build would find it, without one,
      // in material whose thickness is known.
      const fit = wrongFits(after, thick).map((problem) =>
        problemText(problem, textOf("en")),
      );
      // Of a kit of many parts, those of this call: the whole list came with each of ten
      // calls for a hundred parts, 86 kB of the agent's context.
      const inOrder = Object.keys(after.assembly?.parts ?? {});
      const many = inOrder.length > LISTED_PLACED;
      const given = new Set(parts.map((part) => part.id));
      const listed = Object.entries(after.assembly?.parts ?? {}).filter(
        ([id]) => !many || given.has(id),
      );
      return {
        thickness: thick,
        ...(many ? { total: inOrder.length } : {}),
        placed: listed.map(([id, placement]) => ({
          id,
          ...(many ? { place: inOrder.indexOf(id) + 1 } : {}),
          name: (known.get(id) as SolidPart).name,
          box: worldBox(
            placement,
            (known.get(id) as SolidPart).box,
            thick ?? 0,
          ),
          ...(placement.thickness === undefined
            ? {}
            : { thickness: placement.thickness }),
          ...(placement.tilt
            ? {
                at: placement.at,
                normal: frameOf(placement).normal.map(
                  (value) => Math.round(value * 1000) / 1000 + 0,
                ),
              }
            : {}),
        })),
        left: Object.entries(after.assembly?.left ?? {}).map(([id, why]) => ({
          id,
          name: (known.get(id) as SolidPart).name,
          why,
        })),
        ...marked,
        ...(fit.length > 0 ? { fit } : {}),
      };
    },
  }),
  tool({
    name: "label_parts",
    title: "Score the letters of the parts",
    description: `Scores the letter of each part onto it where the assembled piece hides it, so that a kit of many parts goes together by its assembly guide: each part that place_parts placed takes A to Z, then AA, AB and so on, in the order that place_parts placed them, copies with the same marks, however turned, the same letter, as make_assembly_guide counts them; with guide, the letters of the parts of a guide, given as make_assembly_guide takes them. Each letter is a text in the single-line font ${LETTER_FONT}, its capitals ${LETTER_SIZE.least} to ${LETTER_SIZE.most} mm high by the size of its part unless size gives them, on the layer ${LETTER_LAYER}, a new one that scores, at low power, unless layer names another. It goes on a face that the 3D model shows hidden once assembled, as it looks into the piece or lies under another part, at a place with room for it, clear of holes, slots, fingers and other marks by margin (the thickness of the material, 1.5 to 3 mm, unless given): the laser side first, else the back where place_parts gave one, which the job of the back engraves anyway; upright on a wall, read from the front on a lying face; smaller where its part has no room, down to ${LETTER_SIZE.smallest} mm and a margin of ${LEAST_MARGIN} mm. A part with no hidden place takes its letter ${LETTER_SIZE.shown} mm high at the edge where it shows least, and shows names it with why, and what engraving it on the back takes where that looks into the piece: a back that place_parts gives it, on a plate of two sides of set_plate_back, whose second job engraves it. The check of the marks leaves the letters alone, and make_assembly_guide then takes the parts by them and says so in its list. parts letters only those, the others keeping theirs; a part lettered again loses its old letter; remove takes the letters of the parts away, all of them without parts. One step. Returns the layer, each part with its letter, its face, its plate counted from 1, the height of the letter, its box on the canvas and how it hides; the parts that show their letter, with why; those without room; and those that the parts of guide don't name.`,
    input: {
      guide: z
        .array(
          z.object({
            name: z.string().min(1).max(80),
            ids: z.array(z.string()).min(1).describe(GROUPED),
            count: z.number().int().min(1).max(999).optional(),
          }),
        )
        .max(GUIDE_LIMITS.parts)
        .optional()
        .describe(
          "The parts of an assembly guide in the order of their letters, as make_assembly_guide takes them, whose letters the placed parts of their objects take; in the order of place_parts unless given",
        ),
      parts: z
        .array(z.string())
        .optional()
        .describe(
          "The ids of the placed parts to letter, or whose letters go, as list_parts gives them; all unless given",
        ),
      size: mm(
        "How high the capitals of each letter are; by the size of its part unless given",
      )
        .min(1)
        .max(10)
        .optional(),
      margin: mm(
        "How far each letter keeps from the edge, from holes and from other marks; the thickness of the material, 1.5 to 3, unless given",
      )
        .min(0)
        .max(20)
        .optional(),
      layer: z
        .string()
        .min(1)
        .optional()
        .describe(
          `The layer of the letters, by its id or its name; ${LETTER_LAYER} unless given, a new one that scores where none has the name`,
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Whether the letters of the parts go instead, all of them without parts",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const document = workspace.history.document;
      const thickness =
        buildThickness(document, libraryOf(workspace)) ??
        checkThickness(document);
      const edit = await (workspace.work ?? inlineWork).run("letters", {
        document: withoutPixels(document),
        thickness,
        request: args,
      });
      sameDesign(workspace, document, "the places of the letters were found");
      const named = (part: SolidPart) => `${part.name} (${part.id})`;
      const roomless = edit.places.filter((place) => !place.spot);
      if (edit.operations.length === 0) {
        throw new DocumentError(
          [
            ...(edit.unlettered.length > 0
              ? [
                  `The parts of guide name none of these placed parts: ${edit.unlettered.map(named).join(", ")}.`,
                ]
              : []),
            ...(roomless.length > 0
              ? [
                  `These parts have no room for a letter ${LETTER_SIZE.smallest} mm high with a margin of ${LEAST_MARGIN} mm: ${roomless.map((place) => named(place.part)).join(", ")}.`,
                ]
              : []),
          ].join(" "),
        );
      }
      const lettered = edit.places.filter((place) => place.spot);
      step(
        workspace,
        args.remove
          ? `Take away ${edit.removed} part letter${edit.removed === 1 ? "" : "s"}`
          : `Score the letters of ${lettered.length} part${lettered.length === 1 ? "" : "s"}`,
        edit.operations,
      );
      if (args.remove) {
        return { removed: edit.removed };
      }
      const spotOf = (place: LetterPlace) =>
        place.spot as NonNullable<LetterPlace["spot"]>;
      const shows = lettered.filter(
        (place) => spotOf(place).hiding.kind === "shows",
      );
      return {
        layer: edit.layer,
        letters: lettered.map((place) => {
          const spot = spotOf(place);
          return {
            id: place.part.id,
            name: place.part.name,
            letter: place.letter,
            face: spot.face === "laser" ? "laser side" : "back",
            plate: spot.plate + 1,
            size: spot.size,
            box: boxReport(spot.box),
            hides:
              spot.hiding.kind === "inside"
                ? "faces into the piece"
                : spot.hiding.kind === "covered"
                  ? `under ${named(spot.hiding.by)}`
                  : "shows",
          };
        }),
        ...(edit.removed > 0 ? { replaced: edit.removed } : {}),
        ...(shows.length > 0
          ? {
              shows: shows.map((place) => {
                const spot = spotOf(place);
                const plate = place.part.plate + 1;
                const back = place.hiddenBack
                  ? place.hiddenBack.twoSided
                    ? ` Its back looks into the piece, which the job of the back of plate ${plate} engraves: give the part its back with place_parts, where list_plates shows it turned over, and letter it again.`
                    : ` Its back looks into the piece, but the laser reaches it only in a second job: set_plate_back makes plate ${plate} one of two sides, place_parts gives the part its back there, and lettered again it goes on the back.`
                  : "";
                return `${named(place.part)} has no face that the assembled piece hides with room for its letter, so ${place.letter} is ${spot.size} mm high at an edge of its ${spot.face === "laser" ? "laser side" : "back"}, where it shows least.${back}`;
              }),
            }
          : {}),
        ...(roomless.length > 0
          ? { noRoom: roomless.map((place) => named(place.part)) }
          : {}),
        ...(edit.unlettered.length > 0
          ? { unlettered: edit.unlettered.map(named) }
          : {}),
        ...((workspace.guides?.list().length ?? 0) > 0
          ? {
              guide:
                "The chat has a guide made before the letters: make it anew with make_assembly_guide, which takes the parts by their letters and says that they are scored on them.",
            }
          : {}),
      };
    },
  }),
  tool({
    name: "build_in_solidcraft",
    title: "Build the design in SolidCraft",
    description:
      "Builds the design in 3D in SolidCraft, the open CAD app, in its window as the user watches, part by part: each part that place_parts placed, where it lies, or while none is placed every part flat as on its plates. Each part is as thick as the material, its outline as the laser cuts it (a run of many short lines as fewer, within 0.01 mm), coloured as wood, with what is engraved, scored or printed on its faces as pictures, exactly as the plates show them, turned with the part: on its laser side, and on its back where place_parts gave one. Each build is a design in a tab of its own, which replaces the tab of the last build where the user didn't change it, saved beside the project as a file .sc, or in a folder of Promptline's own while the project has no file. A build again of the same design, while SolidCraft still has the tab of the last build open as that build left it and the material is as thick, builds again only the parts that changed since (their outline, where they lie or what is on their faces), the parts that went taken away and the others kept as built, then makes the joints and the check of the whole again; wherever it isn't sure of the tab, it builds all of it anew in a new tab. Hidden layers stay out of the model as out of the laser's job: never hide layers for the model or its views, which show the engravings and pictures as the laser makes them. Then Promptline checks the model against the plates by what SolidCraft made: each part that the laser cuts in the model, unless its plate or its name says a test, a sample, a spare or a jig, or place_parts left it out; no hidden layer with objects on the plates; each part there, as large and where it was placed, not mirrored; each picture there, on its face, where it lies on the plate, not turned or stretched; no engraving that lies on no part, as the back of a part that place_parts didn't give, where the check names the part whose back the plate's name says and where that back lies; no engraved side facing in where its plate is named outside, or out where named inside, nor the other way than those of the other parts; texts and pictures on the walls upright, not on their heads or sides; fingers in their slots, no part below the floor or touching none; no two parts running into each other; each joint of set_joints made, and moving as far as it should before its part runs into another. Mend each problem with place_parts and build again until there are none, before you show the model to the user; say any that you can't mend. Starts SolidCraft where it doesn't run; where it isn't installed, say so to the user. A build that takes longer than five minutes, as one of a hundred parts and more can, answers running with how far it came, such as how many parts SolidCraft built, while SolidCraft goes on with it: tell the user how far it is, and wait_for_solidcraft waits for its answer. While SolidCraft is busy with something else, the call fails at once and says what runs. Returns how many parts it built, how many of them anew (rebuilt) and how many it kept as the last build made them (kept), whether it changed the last build in place (incremental), that in words (summary), the file, the parts that SolidCraft refused with its words, the problems of the check, and a picture of SolidCraft's window.",
    input: {},
    readOnly: true,
    run: async (workspace) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      noLayersHiddenForViews(workspace);
      const document = workspace.history.document;
      const solid = workspace.solidcraft;
      return solidcraftJob(solid, "build_in_solidcraft", jobKey(document), () =>
        builtAnswer(solid, document),
      );
    },
  }),
  tool({
    name: "set_joints",
    title: "Set the joints in 3D",
    description: `Sets how placed parts move, as hinges and slides, each by its name, so that build_in_solidcraft makes them, checks how far each moves before its part runs into another, and show_3d moves them: everything that moves in the piece moves in 3D, all the way. Each part that sits in a round hole or a slot of another without glue moves, as the check finds: a view and a guide wait until it has a joint, a hinge along the axis of its hole, all round for a round part such as a wheel, a hub or a lock disc, and a slide along its slot as far as it goes; glue with on what holds fast, such as a wheel and a lock disc on their axle, so that they turn as one. A joint moves its part from where place_parts placed it, which is 0, on another placed part, its base, or on the world without one. A hinge turns about the line from \`from\` to \`to\`, points of the world in mm as place_parts gives them, anticlockwise as one looks from \`to\` toward \`from\`, by degrees: a lid hinged at its back along x opens upward with positive angles where \`from\` lies at its right end (the larger x) and \`to\` at its left; through the middles of the holes of its hinge, as list_parts gives them in the world. A slide moves along the line toward \`to\`, by mm. \`min\` and \`max\` say how far it may move each way, 0 between them, such as 0 and 110 for a lid that opens by 110°. One step of the history. Returns the joints.`,
    input: {
      joints: z
        .array(
          z.object({
            name: z
              .string()
              .min(1)
              .max(MAX_JOINT_NAME)
              .describe("The name of the joint, such as Lid or Latch"),
            kind: z
              .enum(JOINT_KINDS)
              .describe("hinge turns, slide moves along"),
            part: z.string().describe("The id of the part that moves"),
            base: z
              .string()
              .optional()
              .describe(
                "The id of the part that it moves on; the world unless given",
              ),
            from: z
              .tuple([z.number(), z.number(), z.number()])
              .describe("A point of its axis, x, y and z in mm"),
            to: z
              .tuple([z.number(), z.number(), z.number()])
              .describe("Another point of its axis, x, y and z in mm"),
            min: z
              .number()
              .max(0)
              .describe("How far it may move the other way, at most 0"),
            max: z.number().min(0).describe("How far it may move, at least 0"),
          }),
        )
        .max(MAX_JOINTS)
        .optional()
        .describe("The joints to set; one of the same name changes"),
      remove: z
        .array(z.string())
        .optional()
        .describe("The names of joints that go"),
      clear: z.boolean().optional().describe("Whether all joints go first"),
    },
    readOnly: false,
    run: (workspace, { joints = [], remove = [], clear }) => {
      const document = workspace.history.document;
      const assembly = document.assembly;
      const placed = assembly?.parts ?? {};
      if (!assembly || Object.keys(placed).length === 0) {
        throw new DocumentError(
          "No part is placed yet: place_parts places them, then joints move them.",
        );
      }
      const unplaced = joints
        .flatMap((joint) => [joint.part, ...(joint.base ? [joint.base] : [])])
        .filter((id) => !placed[id]);
      if (unplaced.length > 0) {
        throw new DocumentError(
          `No placed part has the id ${[...new Set(unplaced)].join(", ")}: list_parts gives the ids, place_parts places the parts.`,
        );
      }
      const glued = joints
        .map((joint) => joint.part)
        .filter((id) => placed[id]?.on !== undefined);
      if (glued.length > 0) {
        throw new DocumentError(
          `The parts ${[...new Set(glued)].join(", ")} are glued on others and move with them: a joint moves the part that they are glued on, or place_parts frees them without on.`,
        );
      }
      // A joint that can't move is glue: the agent held a hook and a block on the lid
      // with hinges of 0°, which the check of the joints then took for parts stuck.
      const still = joints
        .filter((joint) => joint.min === 0 && joint.max === 0)
        .map((joint) => joint.name);
      if (still.length > 0) {
        throw new DocumentError(
          `The joints ${still.join(", ")} don't move, as min and max are both 0: a part that holds fast on another is glued on it, with on of place_parts, so that it moves with that part; a joint moves its part as far as it goes.`,
        );
      }
      const kept: Record<string, Joint> = clear
        ? {}
        : { ...(assembly.joints ?? {}) };
      for (const name of remove) {
        delete kept[name];
      }
      for (const { name, base, ...joint } of joints) {
        kept[name] = { ...joint, base: base ?? null };
      }
      const { joints: _old, ...rest } = assembly;
      const after = step(workspace, "Set the joints in 3D", [
        {
          type: "set-assembly",
          assembly: {
            ...rest,
            ...(Object.keys(kept).length > 0 ? { joints: kept } : {}),
          },
        },
      ]);
      return { joints: after.assembly?.joints ?? {} };
    },
  }),
  tool({
    name: "assemble_parts",
    title: "Assemble the parts in 3D",
    description:
      "Puts the parts of list_parts together in 3D by themselves, from their joints, in one call instead of placing each with place_parts: a box of add_finger_box by its numbers, its lid on top; a hinge, latch or number lock of add_mechanism on its box with its joints, so that the lid opens, the bolt slides and the discs turn (on says which box a kit goes on, or none); and the other parts by their slots: a tab into a mortise of its length, a finger into a gap of an edge, two open slots crossed into each other at any angle, as the treads round a wheel, tilted where they stand between the axes, and a part through a mortise as long as it is wide, as the wing of a plane through its fuselage, also of plates drawn in another app, with the ribs of a press fit or a little off square. A part goes on where most of its slots and tabs meet at once, copies of a part alike, and comes off again with the parts on it where its slots stay empty. Each box, kit on its own and set of joined parts lies beside the others on the floor. A part that nothing joins lies flat beside them and is named, as are parts whose fit shows them wrong: place those with place_parts, and say which to the user. The parts of a test and those that place_parts left out stay out. It replaces the places and joints of the parts before, as one step that undo takes back; the user's 3D view shows the parts move into place live, and in the window and on the phone it offers the 3D view as offer_3d_view does. With solidcraft, it also builds the design in SolidCraft as build_in_solidcraft does, for a user who works there; a build that takes longer than five minutes gives solidcraft as running, and wait_for_solidcraft waits for it. Returns what went how, the parts left flat, the parts that lie wrong, the joints, the parts that move without a joint, the model as offer_3d_view returns it, and marks: what the assembled piece covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do; none where all show.",
    input: {
      on: z
        .array(
          z.object({
            kit: z
              .string()
              .describe(
                "The id or the unique name of a group of add_mechanism",
              ),
            box: z
              .string()
              .nullable()
              .describe(
                "The id or the unique name of a box of add_finger_box, or null for none: the kit on its own",
              ),
          }),
        )
        .optional()
        .describe(
          "Which box each kit goes on; unless given, a hinge goes on the first box whose lid is hinged, a latch or a lock on the first box with a lid",
        ),
      sheets: sheetsInput,
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .optional()
        .describe(
          "What the model shows, in the user's language, for the 3D view",
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe(
          "Whether to build it in SolidCraft as well; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { on = [], sheets, title, solidcraft }) => {
      // What SolidCraft needs, before the parts are assembled as a step.
      const solid = solidcraft ? workspace.solidcraft : null;
      if (solidcraft) {
        if (!solid) {
          throw new DocumentError(
            "This takes the window of Promptline, which starts SolidCraft.",
          );
        }
        noLayersHiddenForViews(workspace);
        notBusy(solid);
      }
      const document = workspace.history.document;
      const mounts = Object.fromEntries(
        on.map((each) => [
          madeGroup(document, each.kit, "mechanism").id,
          each.box === null ? null : madeGroup(document, each.box, "box").id,
        ]),
      );
      const parts = solidParts(document);
      if (parts.length === 0) {
        throw new DocumentError(
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
        );
      }
      const said = buildThickness(document, libraryOf(workspace));
      const thickness = said ?? groupThickness(document) ?? SHOWN_THICKNESS;
      const done = await (workspace.work ?? inlineWork).run("assemble", {
        document: withoutPixels(document),
        thickness,
        on: mounts,
        sheets: sheetsAsked(sheets, parts, "cut out"),
      });
      sameDesign(workspace, document, "its parts were put together");
      const after = step(workspace, "Assemble the parts in 3D", [
        {
          type: "set-assembly",
          assembly: withAssembled(
            document.assembly,
            done,
            said === null ? thickness : undefined,
          ),
        },
      ]);
      const chosen = buildParts(parts, after.assembly, thickness);
      const moves = moveProblems(
        chosen,
        thickness,
        after.assembly?.joints ?? {},
      );
      const model = solidModel(after, libraryOf(workspace));
      workspace.offerModel?.(title ?? "The parts assembled");
      const answer = {
        thickness,
        groups: done.groups,
        loose: done.loose,
        tests: done.tests,
        wrong: done.wrong,
        joints: Object.keys(after.assembly?.joints ?? {}),
        moves: englishProblems(moves),
        model: modelReport(model),
        ...markAnswer(after, chosen),
      };
      if (!solid) {
        return answer;
      }
      return {
        ...answer,
        solidcraft: await solidcraftJob(
          solid,
          "assemble_parts",
          jobKey(after),
          async () => {
            const built = await solid.build(after);
            lastChecks.set(solid, {
              document: after,
              problems: built.problems,
            });
            return {
              parts: built.parts,
              summary: buildSummary(built, textOf("en")),
              file: built.file,
              refused: built.refused,
              problems: built.problems.map((problem) =>
                problemText(problem, textOf("en")),
              ),
            };
          },
        ),
      };
    },
  }),
  tool({
    name: "read_from_solidcraft",
    title: "Read the changes back from SolidCraft",
    description:
      "Reads the design back from SolidCraft as the user changed it there: each part that build_in_solidcraft built, from the face of its laser side, against its outline on its plate (same; changed, with how far it lies off and its area, holes and box before and after; gone, where SolidCraft has no body of its name; unread), and each body that the user made there, with its size and how thick it is. Use it when the user says they changed something in SolidCraft, such as a size, a hole or a new part. Where SolidCraft takes longer than five minutes, it answers running, and wait_for_solidcraft waits for its answer; while SolidCraft is busy with something else, it fails at once and says what runs. Without apply it changes nothing: tell the user what changed and ask before you take it over. With apply it takes the changes into the plates in one step of the history, which undo takes back: the outline and holes of each changed part in place of its old ones where they lie on its plate, its engravings as they are, its placement and joints following; each new part as thick as the material on a new plate. A part whose path holds other parts too stays as it is, and so does a new part of another thickness: say so. Returns the parts, the new ones, and with apply what it replaced, added and kept.",
    input: {
      apply: z
        .boolean()
        .optional()
        .describe("Whether to take the changes into the plates"),
    },
    readOnly: false,
    run: async (workspace, { apply: taking }) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      const document = workspace.history.document;
      const solid = workspace.solidcraft;
      return solidcraftJob(
        solid,
        "read_from_solidcraft",
        jobKey(document, taking ?? false),
        async () => {
          const read = await solid.readBack(document);
          const parts = read.parts.map(({ loops: _loops, ...part }) => part);
          const added = read.added.map(({ loops: _loops, ...part }) => part);
          if (!taking) {
            return { parts, added, thickness: read.thickness };
          }
          // What the user changed in Promptline while SolidCraft read goes first.
          if (workspace.history.document !== document) {
            throw new DocumentError(
              "The design changed while SolidCraft read it back: call read_from_solidcraft again.",
            );
          }
          const taken = takeOver(
            document,
            read.parts,
            read.added,
            read.thickness,
            "SolidCraft",
          );
          if (taken.operations.length > 0) {
            step(
              workspace,
              "Take over the changes from SolidCraft",
              taken.operations as Operation[],
            );
          }
          return {
            parts,
            added,
            replaced: taken.replaced,
            made: taken.added,
            kept: taken.kept,
            ...(taken.plate === null ? {} : { plate: taken.plate + 1 }),
          };
        },
      );
    },
  }),
  tool({
    name: "show_3d",
    title: "Show the model in 3D in the chat",
    description: `Shows the user the model in 3D in the chat, in the window and on the phone: a picture, or an animation as a GIF, of SolidCraft's window, the model cut out of it, with each engraving on its face. Use it whenever the user asks how the design looks in 3D, such as "how does it look assembled" (no more), "how does it look with the lid opened as far as it goes" (pose Lid at max), "show me animated how the lock opens and then the lid" (moves: first Lock to max, then Lid to max), "turn it once round" (orbit), "slower" (the same again with more seconds), "show it exploded" (apart) or "show me how to put it together" (steps: the parts come one after another, as place_parts placed them). It shows the design as it is: where it changed since the last build, it builds it anew first, which takes a while, and gives the problems of that build's check; mend those before you show more. A view that takes longer than five minutes, as one whose build is of a hundred parts and more, answers running with how far it came: tell the user, and wait_for_solidcraft waits for it; while SolidCraft is busy with something else, it fails at once and says what runs. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a view, and a view refuses while layers that you hid yourself stay hidden. Only where the user asks in so many words for views without them, give their words in bare, which leaves them out of the view alone; never on your own, such as for a clearer view. The joints are those of set_joints, by their names; min and max are as far as each goes. The title says what it shows, in the user's language, over the picture. For the pictures of an assembly guide, the views of its steps are quicker: make_assembly_guide draws them all in its own call in Promptline itself, without a build. Where the user asks for pictures of SolidCraft, show each step with parts (all placed up to that step: 2 for the first two placed, and so on) and focus (the parts that the step adds), without a look: the camera then aims at the new parts from where they show best, comes close to them with what lies round them, looks inside through the walls that hide them, such as at a lock inside the box, shown see-through, and outlines them in blue; give make_assembly_guide each still as the picture of its step. Place the parts with place_parts in the order that one assembles them, so that each step adds the next. It takes no view of a design whose last build lacks what the user makes, a part or the back of one, and a view whose build finds that says so in guide. Returns a picture of the first frame, how many frames the view has, its file, a JPEG of its first frame (still), which make_assembly_guide takes as a picture, and the build where it made one, with how many parts it built anew and how many it kept as the last build made them.`,
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the view shows, in the user's language"),
      look: z
        .enum(LOOKS)
        .optional()
        .describe("From where the camera looks; front-right unless given"),
      pose: z
        .array(jointAt)
        .max(MAX_JOINTS)
        .optional()
        .describe("Where joints stand, as the view starts; 0 for the others"),
      moves: z
        .array(z.array(jointAt).min(1).max(MAX_JOINTS))
        .max(12)
        .optional()
        .describe(
          "Where joints move, one move after another, as an animation; each moves its joints together",
        ),
      orbit: z
        .boolean()
        .optional()
        .describe(
          "Whether the camera goes once round the model, as an animation",
        ),
      apart: z
        .boolean()
        .optional()
        .describe("Whether the parts show apart, as an exploded view"),
      steps: z
        .boolean()
        .optional()
        .describe(
          "Whether the parts come one after another, as an animation that guides the assembly",
        ),
      parts: z
        .number()
        .int()
        .min(1)
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "How many parts show, in the order that place_parts placed them, such as the parts of the first steps of an assembly guide; all unless given",
        ),
      focus: z
        .array(z.number().int().min(1).max(MAX_ASSEMBLY_PARTS))
        .min(1)
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "The parts that a step of an assembly guide adds, by their places from 1 in the order that place_parts placed them, such as [3] or [5, 6], within parts: the camera aims at them from where they show best, unless look is given, comes close to them with what lies round them, shows the parts that hide them see-through, as a look inside the box at a lock, and outlines them in blue in a picture",
        ),
      seconds: z
        .number()
        .min(MIN_SECONDS)
        .max(MAX_SECONDS)
        .optional()
        .describe(
          `How long each move, the turn round the model or each part of steps takes, in seconds: ${MOVE_SECONDS}, ${ORBIT_SECONDS} and ${STEP_SECONDS} unless given; more is slower. The user can also set the tempo of an animation from 0.25× to 4× with the slider under it in the chat, in the window and on the phone, without asking you; where they ask for one slower or faster, show it again with more or fewer, and mention the slider`,
        ),
      bare: z
        .string()
        .min(8)
        .max(300)
        .optional()
        .describe(
          "Only where the user asked in so many words for views without the engravings and pictures on the parts: the words of that ask, as the user wrote them in the chat. The view leaves them out, and the design stays as it is; without it, every view shows them, as the user makes the piece. Never on your own, such as for a clearer view",
        ),
    },
    readOnly: true,
    run: async (
      workspace,
      {
        title,
        look,
        pose,
        moves,
        orbit,
        apart,
        steps,
        seconds,
        parts,
        focus,
        bare,
      },
    ) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      const beyond = (focus ?? []).filter((place) => place > (parts ?? place));
      if (beyond.length > 0) {
        throw new DocumentError(
          `focus names part ${beyond.join(", ")}, which the view doesn't show: parts shows the first ${parts}. Give parts at least as many as the last part of focus.`,
        );
      }
      noLayersHiddenForViews(workspace);
      noModelGaps(workspace, "A view");
      noKnownLack(workspace.solidcraft, workspace.history.document);
      if (bare !== undefined && !workspace.said?.(bare)) {
        throw new DocumentError(
          `The user didn't write "${bare}" in the chat. Views show the engravings and pictures, as the user makes the piece, unless the user asks in so many words for views without them: leave them in, and the design as it is.`,
        );
      }
      const byName = (list: readonly { joint: string; at: JointAt }[]) =>
        Object.fromEntries(list.map((each) => [each.joint, each.at]));
      const viewed = workspace.history.document;
      const solid = workspace.solidcraft;
      const asked = {
        title,
        look,
        pose,
        moves,
        orbit,
        apart,
        steps,
        seconds,
        parts,
        focus,
        bare,
      };
      return solidcraftJob(
        solid,
        "show_3d",
        jobKey(viewed, asked),
        async () => {
          const shown = await solid.view(
            viewed,
            {
              look: look ?? (focus ? null : "front-right"),
              pose: byName(pose ?? []),
              moves: (moves ?? []).map(byName),
              orbit: orbit ?? false,
              apart: apart ?? false,
              steps: steps ?? false,
              seconds: seconds ?? null,
              upTo: parts ?? null,
              focus: focus ?? [],
              pictures: bare === undefined,
            },
            title,
          );
          if (shown.built) {
            lastChecks.set(solid, {
              document: viewed,
              problems: shown.built.problems,
            });
          }
          // The agent gives a picture of a view by its file or by its still.
          const checked = lastChecks.get(solid)?.problems ?? [];
          viewChecks.set(shown.file, checked);
          viewChecks.set(shown.still, checked);
          const lacking = lackingTexts(checked);
          return {
            image: shown.view.still,
            type: "image/jpeg",
            files: [shown.still],
            text: JSON.stringify({
              shown: shown.view.kind,
              frames: shown.view.frames,
              file: shown.file,
              still: shown.still,
              ...(shown.built
                ? {
                    built: {
                      summary: buildSummary(shown.built, textOf("en")),
                      parts: shown.built.parts,
                      rebuilt: shown.built.rebuilt,
                      kept: shown.built.kept,
                      refused: shown.built.refused,
                      problems: shown.built.problems.map((problem) =>
                        problemText(problem, textOf("en")),
                      ),
                    },
                  }
                : {}),
              ...(lacking.length > 0
                ? {
                    guide: `This view can't go into a guide, as the model lacks what the user makes: ${lacking.join(" ")} Mend it first: ${MEND_LACKING}`,
                  }
                : {}),
            }),
          };
        },
      );
    },
  }),
  tool({
    name: "wait_for_solidcraft",
    title: "Wait for SolidCraft",
    description:
      "Waits for what SolidCraft does for the chat, for at most five minutes: a call of build_in_solidcraft, show_3d, read_from_solidcraft or assemble_parts with solidcraft that answered running, as SolidCraft went on with it. Returns the answer of that call once SolidCraft is done, as the call would have given it, or that it still runs and how far it came, such as how many parts it built: then tell the user how far it is and wait again. Also waits for a build that the user started in Promptline's window.",
    input: {},
    readOnly: true,
    run: async (workspace) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      return waitForSolidcraft(workspace.solidcraft);
    },
  }),
  tool({
    name: "render_3d",
    title: "Render 3D pictures of the model",
    description: `Renders 3D pictures of the model in Promptline itself, without SolidCraft, in well under a second: the parts of list_parts where place_parts placed them, each as thick as the material, with what is engraved, scored or printed on its faces, on a white floor, lit from above with soft shadows so that the depth of the piece shows, their edges drawn in a fine line. It is for single pictures and previews, such as a step or the piece apart to show the user, or a view to look at before a guide takes it: the pictures of an assembly guide come with the guide itself, as make_assembly_guide draws the view of each step in the same call, by the same fields, so never take them here one by one or all first. Each picture with parts (how many show, in the order of place_parts: 2 for the first two placed, and so on; all unless given) and focus (the parts that a step adds), without a look, is as clear as a guide to assembling furniture: the new parts show in a muted blue, lifted out of their place along the way that they go in, with slim arrows to where they go, in the sober style of a technical manual; the camera aims at them from where they show best and comes close to them with what lies round them, and the parts that hide them show see-through. Place the parts with place_parts in the order that one assembles them, so that each step adds the next: it refuses to lift a new part out through parts placed before it, as it goes in only through them, and names the order of place_parts that puts it in before them, or show it in place with lift false. Other pictures: apart for an exploded view, pose for the joints of set_joints, look for a camera of its own. Never draw such pictures yourself with shapes and render_preview: this tool and the views of a guide draw them. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a picture, and it refuses while layers that you hid yourself stay hidden; only where the user asks in so many words for pictures without them, give their words in bare. The window of Promptline draws them, so it takes it open. Returns a sheet of all the pictures, numbered, to look at, and for each its file, which make_assembly_guide and the tools of pictures take, with the parts that it shows new and those that it shows see-through.`,
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the pictures show, in the user's language"),
      pictures: z
        .array(
          stillShape(
            "How many parts show, in the order that place_parts placed them; all unless given",
          ),
        )
        .min(1)
        .max(MAX_STILLS),
      pixels: z
        .number()
        .int()
        .min(MIN_STILL_PIXELS)
        .max(MAX_STILL_PIXELS)
        .optional()
        .describe(
          `The width of each picture in pixels, its height three quarters of it; ${STILL_PIXELS} unless given`,
        ),
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, { title, pictures, pixels, bare }) => {
      const { reasons, planned } = plannedStills(
        workspace,
        pictures.map((still, at) => ({ label: `picture ${at + 1}`, still })),
        bare,
        "A picture",
      );
      if (!planned) {
        throw refusedFor(reasons, "The pictures wait");
      }
      const width = pixels ?? STILL_PIXELS;
      const drawn = await drawnStills(planned, width);
      return {
        image: drawn.sheet,
        type: "image/jpeg",
        files: drawn.files,
        text: JSON.stringify({
          title,
          pictures: drawn.shown,
          note: `The sheet shows the ${drawn.files.length === 1 ? "picture" : `${drawn.files.length} pictures`} small, numbered; each file is the picture at ${width} pixels, which make_assembly_guide and the tools of pictures take.`,
        }),
      };
    },
  }),
  tool({
    name: "render_product",
    title: "Render product pictures and animations",
    description: `Renders product pictures and animations of the model in Promptline itself, without SolidCraft, for the user's shop and Instagram before the first cut, as a maker photographs what they sell: the piece in the colour and grain of its material (one of the user's own by its name, else birch plywood), its engravings and scores burnt in, light on slate, its prints in their colours, its cut edges dark, in the soft light of a studio with a soft shadow and a gentle contact shadow where it stands; on white, on light grey with a soft gradient, or clear (a PNG); no arrows, no edges drawn, no colours of a guide. Use it when the user asks for product photos, pictures for a shop, a post or a story, a picture on white, a turntable, a spinning or rotating view, or an animation of the piece coming together; render_3d and the views of a guide make the sober pictures of steps instead. A picture (jpeg or png) takes a moment, up to ${MOST_PIXELS.picture} pixels; a turntable or an assembly as a GIF (or a webm or mp4 video, as Instagram takes it) takes a few seconds to a minute, its frames drawn one after another while the chat shows how far it is. An assembly brings the parts in, one after another, in the order of place_parts, each the way that it goes in; place the parts in the order that one assembles them. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a picture, and it refuses while layers that you hid yourself stay hidden; only where the user asks in so many words for pictures without them, give their words in bare. It waits, as render_3d does, until the parts that the laser cuts are placed and those that move have their joints. The window of Promptline draws it, so it takes it open. The chat shows the file on a card with Download, as a guide: tell the user that it is there. Returns a small picture of it to look at (of an assembly its end), its file of the chat, its name, format, size in pixels, the frames and seconds of an animation, its bytes and how long it took.`,
    input: PRODUCT_INPUT,
    readOnly: true,
    run: (workspace, args) => madeProduct(workspace, args),
  }),
  tool({
    name: "offer_3d_view",
    title: "Offer the 3D model to turn",
    description:
      "Puts the design as a 3D model in the chat for the user to turn themselves, in the window and on the phone: an entry with a button that opens Promptline's own 3D view, which needs no SolidCraft. The model is the parts of list_parts where place_parts placed them, or all of them flat as on their plates while none is placed, each as thick as the material, its holes through it, with what is engraved, scored or printed on its faces as the plates show it, on its laser side and on its back where place_parts gave one. The user turns it with a drag or one finger, zooms with the wheel or two fingers, moves it with a right drag or two fingers, pulls the parts apart with a slider, moves each joint of set_joints with a slider of its own, and Reset View brings the view back; while it stays open, it follows the design as it changes. Offer it once the parts are placed or built, after you changed how they go together, and whenever the user asks to look at the model themselves, to turn it or to take it apart; show_3d makes pictures and animations of SolidCraft instead. The title says what it shows, in the user's language. Returns what the user sees: how many parts, whether they are assembled or lie flat, the size of the model in mm along x, y and z, the thickness and whether the material says it, each face with marks and which way it faces, the joints with how far each moves and the parts that it moves, and marks: what the assembled piece covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do; none where all show or the parts lie flat.",
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the model shows, in the user's language"),
    },
    readOnly: true,
    run: (workspace, { title }) => {
      if (!workspace.offerModel) {
        throw new DocumentError(
          "This client shows no 3D view: the window of Promptline and its phone do.",
        );
      }
      const model = solidModel(
        workspace.history.document,
        libraryOf(workspace),
      );
      if (model.parts.length === 0) {
        throw new DocumentError(
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
        );
      }
      workspace.offerModel(title);
      return {
        offered: title,
        ...modelReport(model),
        ...markAnswer(workspace.history.document),
      };
    },
  }),
  tool({
    name: "save_xtool_files",
    title: "Save the files for xTool Studio",
    description:
      "Saves the drawing for xTool Studio, a file for each plate that holds something, in a folder that the user chooses in a dialog, and shows it. Returns how many files were saved, or that the user cancelled.",
    input: {},
    readOnly: true,
    run: async (workspace) => {
      if (!workspace.saveXtool) {
        throw new DocumentError(
          "This client saves no files for xTool Studio: only the window of Promptline does.",
        );
      }
      const saved = await workspace.saveXtool();
      return saved === null ? { cancelled: true } : { saved };
    },
  }),
  tool({
    name: "count_fits",
    title: "Count how many more fit",
    description:
      "Counts how many more copies of a part fit onto the free material, by their real shapes as nest_objects lays parts, with its gap: on the plate that the part lies on, the material zone of the bed where capture_bed or set_material_zone found one there, else its artboard less its margin. Everything that lies there already, the part itself among it, keeps its room. The part is the objects named, as one, or a group by its id or name; a copy may lie as the part lies or half round, which keeps the grain of wood, or with turn in any step of 15°. The count stops at 200. With place, the copies go there as one step, each a copy of the part, a group of its own for a group. The window shows the copies as they are laid. Returns how many fit, whether the count stopped at its most, and with place the ids of the copies.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects of the part, or of its group"),
      gap: mm("The space between the copies and what lies there")
        .nonnegative()
        .optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a copy may turn by the degree rather than only half round, false unless given",
        ),
      place: z
        .boolean()
        .optional()
        .describe(
          "Whether to place the copies that fit, as one step; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, gap, margin, turn, place }) => {
      const show = workspace.progress;
      let made: Fits;
      try {
        // In a thread, as a count takes seconds in a large drawing, while the window
        // answers: again where the user changed the drawing meanwhile.
        for (let tried = 1; ; tried += 1) {
          const { document } = workspace.history;
          const found = idsOf(document, ids);
          const laid = await (workspace.work ?? inlineWork).run(
            "fits",
            {
              document: leanDocument(document),
              ids: found,
              options: { gap, margin, turn },
            },
            (matrices) => {
              if (
                matrices.length > 0 &&
                workspace.history.document === document
              ) {
                const { operations, count } = fitsAt(
                  document,
                  found,
                  matrices,
                  false,
                );
                show?.({
                  kind: "fitting",
                  document: applyAll(document, operations).document,
                  count,
                });
              }
            },
          );
          if (!laid) {
            throw new DocumentError("None of the objects has a size to count.");
          }
          if (workspace.history.document === document) {
            made = fitsAt(document, found, laid.matrices, laid.capped);
            break;
          }
          if (tried === FIT_TRIES) {
            throw new DocumentError(
              "The drawing changed each time while this was counted, so nothing was done: call it again.",
            );
          }
        }
        if (place && made.count > 0) {
          step(workspace, made.label, made.operations);
        }
      } finally {
        show?.(null);
      }
      return {
        count: made.count,
        capped: made.capped,
        ...(place ? { copies: made.ids } : {}),
      };
    },
  }),
  tool({
    name: "fit_text_in_shape",
    title: "Fit a text into a shape",
    description: `Fits a text into a closed shape, such as a name onto a heart, a coaster or a plate: gives it the largest size of font at which the outlines of its letters, not just their box, lie wholly inside the shape at the margin, and puts it in the middle of the shape, as it turns. With lines, its words may also break into up to ${MAX_FIT_LINES} lines, as even as they go and centred, where that makes them larger. One step that undo takes back. Returns the size of the font, the words as they now break, and how many lines they take.`,
    input: {
      text: z.string().describe("Id or name of the text"),
      shape: z
        .string()
        .describe("Id or name of the closed shape that the text fits into"),
      margin: mm(
        `The space between the letters and the edge of the shape, ${FIT_MARGIN} mm unless given`,
      )
        .nonnegative()
        .optional(),
      lines: z
        .boolean()
        .optional()
        .describe(
          `Whether the words may break into up to ${MAX_FIT_LINES} lines where that makes them larger; false unless given`,
        ),
    },
    readOnly: false,
    run: (workspace, { text, shape, margin, lines }) => {
      const document = workspace.history.document;
      const textId = objectId(document, text);
      const shapeId = objectId(document, shape);
      const object = document.objects[textId] as DrawObject;
      const family = object.kind === "text" ? object.fontFamily : FONT_FAMILY;
      return then(fontFor(workspace, document, family), (font) => {
        const made = fitTextEdit(document, textId, shapeId, font, {
          margin,
          lines,
        });
        if (typeof made === "string") {
          throw new DocumentError(made);
        }
        step(workspace, made.label, made.operations);
        return {
          fontSize: made.fontSize,
          text: made.text,
          lines: made.lines,
        };
      });
    },
  }),
  tool({
    name: "add_stencil_bridges",
    title: "Add bridges to lettering",
    description:
      "Holds the islands in the letters of texts and paths, such as the middle of an O, an A or an 8, by bridges across their stroke, as a stencil needs them so that nothing falls out when the laser cuts it: one bridge for each island, the shortest that keeps it held, away from thin spots, as wide as given or about an eighth of the height of the capitals. A text becomes a path of its letters. One step that undo takes back. Returns the ids of the objects that got bridges.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the texts and paths, or of their groups"),
      width: mm("The width of the bridges").positive().optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, width }) => {
      const made = await geometryStep(
        workspace,
        { kind: "stencil", ids, width },
        "None of the letters has an island inside it to hold.",
      );
      return { changed: made.added };
    },
  }),
  tool({
    name: "weld_letters",
    title: "Join the letters",
    description:
      "Welds the letters of a text or a path into one piece, as a name cut out of wood holds together: letters that touch are united, the others joined to their neighbour by a connector just above the line they stand on, the dot of an i to its stem; with bar, a bar along that line joins them as well. The connectors are as wide as given or about an eighth of the height of the capitals. A text becomes a path of its letters. One step that undo takes back. Returns its id and how many pieces it is of now, 1 where all hold together.",
    input: {
      id: z.string().describe("Id or name of the text or path"),
      bar: z
        .boolean()
        .optional()
        .describe("Whether a bar runs along the line; false unless given"),
      width: mm("The width of the connectors and the bar")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { id, bar, width }) => {
      const document = workspace.history.document;
      const found = objectId(document, id);
      const object = document.objects[found] as DrawObject;
      if (object.kind !== "text" && object.kind !== "path") {
        throw new DocumentError(`${object.name} is no text or path to weld.`);
      }
      await geometryStep(
        workspace,
        { kind: "weld", ids: [found], bar, width },
        `The letters of ${object.name} can't be welded: none of them draws, or they are more than ${MAX_PIECES} pieces.`,
      );
      const welded = workspace.history.document.objects[found] as DrawObject;
      return { id: found, pieces: piecesOf(outlinesOf(welded).loops).length };
    },
  }),
  tool({
    name: "add_cake_topper",
    title: "Add a cake topper",
    description: `Adds a cake topper to cut: a name in a font (Inter unless given; list_fonts names the others), its capitals as high as given, its letters welded into one piece, standing on one stake in the middle or on two, each reaching below the letters as far as given and ending in a point, with a bar along the line of the letters unless bar is false. It comes as a group that keeps these numbers, with one path to cut, its top left corner at x, y, on the top open layer unless a layer is given; update_cake_topper changes the numbers. Unless given: capitals ${TOPPER_DEFAULTS.height} mm high, ${TOPPER_DEFAULTS.stakes} stakes ${TOPPER_DEFAULTS.stakeLength} mm long and ${TOPPER_DEFAULTS.stakeWidth} mm wide with points of ${TOPPER_DEFAULTS.point} mm. One step that undo takes back. Returns the ids of the group and the path.`,
    input: {
      text: z
        .string()
        .min(1)
        .max(MAX_TOPPER_TEXT)
        .describe("The name, on one line"),
      fontFamily,
      ...topperInput,
      x: mm(`The left edge, ${unlessGiven()}`).optional(),
      y: mm(`The top edge, ${unlessGiven()}`).optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { x, y, layer, ...wanted }) => {
      const document = workspace.history.document;
      const topper = checkedTopper({
        ...TOPPER_DEFAULTS,
        fontFamily: FONT_FAMILY,
        ...definedOf(wanted),
      });
      const place = {
        ...newPlace(workspace, { x, y }),
        layer: targetLayer(document, layer),
      };
      return then(fontFor(workspace, document, topper.fontFamily), (font) =>
        topperStep(workspace, topper, topperText(font, topper), place),
      );
    },
  }),
  tool({
    name: "update_cake_topper",
    title: "Change a cake topper",
    description:
      "Changes the numbers of a cake topper that add_cake_topper made: those given, while the others stay. Its path is drawn again from them where it stands. One step that undo takes back. Returns the ids of the group and the path.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      text: z
        .string()
        .min(1)
        .max(MAX_TOPPER_TEXT)
        .optional()
        .describe("The name, on one line"),
      fontFamily,
      ...topperInput,
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "topper");
      const topper = checkedTopper({ ...group.topper, ...definedOf(changes) });
      return then(fontFor(workspace, document, topper.fontFamily), (font) =>
        topperStep(workspace, topper, topperText(font, topper), {
          group: group.id,
        }),
      );
    },
  }),
  tool({
    name: "stretch_path",
    title: "Stretch or shorten a path at a cut",
    description:
      "Makes a path longer or shorter at a cut, as the rods of a cake topper: everything beyond the cut moves by the length, and only the straight lines that cross the cut grow or shrink, so letters, points and curves keep their shape. Use it instead of drawing a path anew to change its length: for any path, a topper of add_cake_topper as well as an imported one. The cut runs across the path at a place on the artboard (at, in mm: down for a stretch down, across for one across); left out, it lies in the middle of the longest band that only straight lines cross, as the stakes of a topper are. Refuses a cut that a curve crosses, a shortening by as much as the band is long, and a locked path. A topper of add_cake_topper keeps its numbers, its stakes longer or shorter, where the cut lies in its stakes; elsewhere it becomes a plain path. A parametric shape becomes a plain path. One step that undo takes back. Returns the cut, the band and the length before and after.",
    input: {
      id: z
        .string()
        .describe(
          "The id or the name of the path, or of a group of one path such as a cake topper",
        ),
      by: mm("How much longer: more than 0 lengthens, less than 0 shortens"),
      direction: z
        .enum(["down", "across"])
        .optional()
        .describe("Which way it stretches: down unless across"),
      at: mm(
        "Where the cut lies on the artboard: down for a stretch down, across for one across",
      ).optional(),
    },
    readOnly: false,
    run: (workspace, { id: wanted, by, direction, at }) => {
      const document = workspace.history.document;
      const found = idsOf(document, [wanted]);
      if (found.length !== 1) {
        throw new DocumentError(
          `${wanted} names ${found.length} objects: stretch_path takes one path.`,
        );
      }
      const done = stretchEdit(document, found[0] as string, {
        axis: direction === "across" ? "x" : "y",
        by,
        ...(at === undefined ? {} : { at }),
      });
      const after = step(workspace, done.label, done.operations);
      const object = after.objects[found[0] as string] as DrawObject;
      const topper = object.group
        ? after.groups?.[object.group]?.topper
        : undefined;
      return {
        id: found[0],
        at: done.at,
        band: done.band,
        length: done.size,
        ...(object.group && document.groups?.[object.group]?.topper
          ? { topper: topper ? { stakeLength: topper.stakeLength } : null }
          : {}),
      };
    },
  }),
  tool({
    name: "capture_bed",
    title: "Photograph the bed of the X1",
    description:
      "Takes a photo of the bed of the user's xTool X1, by its overview camera (far) or by the close camera beside the laser head (near); makes it straight onto the artboard in mm at the heights that the red dot measured for the document (measure_height), else for material of the thickness given; finds the material on it piece by piece, two coasters as two, never the frame of the bed, and the zone where objects belong, 3 mm clear of its edges, holes and burns; finds the holders apart, such as clamps, weights or magnets at the edge of a piece or on it, which are no material; and puts all under the drawing as one step, which nest_objects then fills. With the overview camera it also measures the height of the material with the red dot, unless measure is false: at the middle of the design on the plate shown where that lies on the material, else at the middle of the largest piece. A height that it measured before still holds, and nothing is measured, while the material is the same, the document's and the thickness asked for, and the bed too: the photo, taken first at that height, shows as many pieces as the photo that it was measured with, each where it lay within 2 mm; measure true measures all the same. The answer says which, and why. All under the plate that the window shows (show_plate chooses it), whose material it is, where the drawing has several (set_bed_photo lays it under another). Returns the photo, the pieces of material found in the order that a reader goes (box in mm, area in mm², grey from 0 dark to 255 light, holes, sure false where a shadow may look like its edge), the holders the same way, the zone, and what the largest piece looks like it is made of: a material preset with its certainty from 0 to 1, guessed from its colour and texture. Only a suggestion: look at the photo yourself, and ask the user before set_material takes it. Clear acrylic shows the honeycomb through it and isn't found: then ask the user where it lies and set it with set_material_zone. The user pairs the X1 in the window first.",
    input: {
      camera: z
        .enum(BED_CAMERAS)
        .optional()
        .describe("far, the overview camera in the lid, unless near"),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "The thickness of the material on the honeycomb, in mm: 3 for 3 mm plywood. It counts where the red dot measured no height for the document; one other than that asked for when the height was measured has the red dot measure again",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset, as list_materials names it, whose thickness counts where none is given",
        ),
      measure: z
        .boolean()
        .optional()
        .describe(
          "With the overview camera: true measures the height with the red dot at the middle of the design on the plate shown where it lies on the material, else at the middle of the largest piece, else at the point deepest inside it, once the user lets the head move in a window of Promptline, and makes the same photo straight at it, without a second shot; the height stays with the document as measure_height keeps it. Unless given, the same, but a height that the red dot measured with a photo before still holds while the material and the bed are the same, and then nothing is measured. false measures nothing. The height measured before, else the thickness given, else that of the drawing's material, else 3 mm, counts where nothing is measured",
        ),
    },
    readOnly: false,
    run: async (workspace, { camera, thickness, material, measure }) => {
      const laser = bedLaser(workspace);
      if (measure && camera === "near") {
        throw new DocumentError(
          "The height is measured with a photo of the overview camera, far, only.",
        );
      }
      // The heights measured for the document, which the photos lie at.
      const document = workspace.history.document;
      const before = document.bed?.heights;
      const height = meanHeight(before) ?? undefined;
      const given = thicknessGiven(workspace, thickness, material);
      const assumed = given ?? drawingThickness(workspace);
      const materialId = document.material?.id ?? null;
      // Whether the height measured before still holds for the photo, taken first at
      // it, and else why it is measured again, which the answer says.
      const seen: { held: boolean; change: string | null } = {
        held: false,
        change: null,
      };
      // The overview photo measures the height unless told not to, at the middle of
      // the design on the plate shown, where the laser works; unless asked to, not
      // where the height measured before holds for the same material on the same bed.
      // With the height measured, the one measured before, else the thickness given or
      // that of the drawing's material, else 3 mm, counts only where nothing is measured.
      const measured =
        (measure ?? camera !== "near")
          ? await laser.captureMeasured(
              assumed ?? DEFAULT_THICKNESS,
              (first) => {
                if (height !== undefined) {
                  seen.change = measure
                    ? "measure is true"
                    : heightsChange(
                        document.bed,
                        materialId,
                        given ?? null,
                        first.pieces,
                      );
                  seen.held = seen.change === null;
                }
                return seen.held
                  ? Promise.resolve(false)
                  : (workspace.confirmMove?.({ kind: "measure" }) ??
                      Promise.resolve(false));
              },
              height,
              plateMiddle(document, shownPlate(workspace)),
            )
          : null;
      const capture =
        measured ??
        (await laser.capture(
          camera ?? "far",
          // With a height measured, the thickness only names the material.
          height === undefined
            ? neededThickness(assumed)
            : (assumed ?? DEFAULT_THICKNESS),
          height,
        ));
      const now =
        measured?.measured.result === "measured" ? measured.measured : null;
      const heights = now
        ? [{ x: now.at[0], y: now.at[1], height: now.height }]
        : before;
      const bed = photographedBed(
        document.bed,
        capture.photo,
        capture.zone,
        heights,
        capture.outlines,
        shownPlate(workspace),
      );
      const lies = meanHeight(heights);
      step(workspace, now ? PHOTO_MEASURE_LABEL : "Photograph the bed", [
        {
          type: "set-bed",
          // A height measured with the photo keeps what it was measured on, so that
          // the next photo of the same material on the same bed lies at it as it is.
          bed: now
            ? {
                ...bed,
                measuredOn: {
                  height: lies as number,
                  material: materialId,
                  thickness: given ?? null,
                  pieces: capture.pieces.map(({ box }) => box),
                },
              }
            : bed,
        },
      ]);
      const { photo } = capture;
      const straight =
        lies !== null
          ? `lying at the height of ${lies} mm that the red dot measured`
          : `made straight for material of ${photo.thickness} mm`;
      const said = !measured
        ? ""
        : seen.held
          ? ` The red dot measured nothing: the height of ${height} mm that it measured before still holds, as the material and the thickness asked for are those that it was measured with, and the ${capture.pieces.length} piece(s) on the photo lie where they lay then, within ${SAME_BED_MM} mm; measure true measures anew.`
          : `${
              seen.change
                ? ` The red dot was to measure again, not keeping the height of ${height} mm measured before, as ${seen.change}.`
                : ""
            } ${measuredText(measured.measured)}`;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The bed by the ${photo.camera} camera, ${photo.width} × ${photo.height} mm from ${photo.x}, ${photo.y}, ${straight}. ${foundText(capture)}${said}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "capture_detail_photo",
    title: "Take a detail photo with the close camera",
    description:
      "Moves the laser head of the user's X1 in a grid over an area of the bed and joins the photos of its close camera, 130 × 150 mm each at 8 px/mm, into one sharp detail photo, each made straight at the top of the material: at the heights that the red dot measured for the document (measure_height, capture_bed), else for material of the thickness given, so that what lies on it, such as an engraving, lies where it is. Where the photos overlap, it matches them and corrects how high the material lies and where the head stopped, so that their seams meet within some 0.2 mm; finds the material on it and the zone where objects belong, and puts both under the drawing as one step, as capture_bed does. The area: x, y, width and height in mm on the canvas, on the plate whose material it is, which the photo then lies under; without them, the largest piece of the zone of the last photo, else the whole bed, which comes at about 6 px/mm, under the plate that the window shows (show_plate chooses it). A window of Promptline asks the user first, with how many stops and about how long: some 7 s a stop, 1 to 2 minutes for the whole bed. The window shows each photo where it lands, as the bed's photo under the drawing; Escape there ends it after the photo of the moment. The head goes home at the end. Returns the photo and what it found, or that the user didn't let the head move. The user pairs the X1 in the window first.",
    input: {
      x: mm("The left edge of the area").optional(),
      y: mm("The top edge of the area").optional(),
      width: mm("The width of the area").positive().optional(),
      height: mm("The height of the area").positive().optional(),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "The thickness of the material on the honeycomb, in mm; that of the drawing's material unless given",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset, as list_materials names it, whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: async (workspace, { x, y, width, height, thickness, material }) => {
      const laser = bedLaser(workspace);
      const given = [x, y, width, height];
      if (given.some((value) => value !== undefined)) {
        if (!given.every((value) => value !== undefined)) {
          throw new DocumentError(
            "Give the area by x, y, width and height together, or none of them.",
          );
        }
      }
      // The area in mm on the canvas lies on a plate, whose artboard the laser takes.
      const document = workspace.history.document;
      const plate =
        x === undefined
          ? shownPlate(workspace)
          : plateAt(
              document,
              x + (width as number) / 2,
              (y as number) + (height as number) / 2,
            );
      const area =
        x === undefined
          ? mosaicArea(null, document.bed?.zone)
          : ({
              x: x - plateLeft(document, plate),
              y: (y as number) - plateTop(document, plate),
              width,
              height,
            } as Area);
      // The photos lie at the heights measured for the document, as capture_bed's.
      const measured = meanHeight(document.bed?.heights);
      // The canvas shows each photo where it lands, until the detail photo lies under
      // the drawing.
      const show = workspace.progress;
      let looked = false;
      let made: MosaicResult;
      try {
        made = await laser.captureMosaic(
          area,
          neededThickness(
            thicknessGiven(workspace, thickness, material) ??
              drawingThickness(workspace),
          ),
          (plan) =>
            workspace.confirmMove?.({
              kind: "mosaic",
              stops: plan.stops.length,
              seconds: plan.seconds,
            } satisfies HeadMove) ?? Promise.resolve(false),
          (done, of, so) => {
            if (so && show) {
              looked = true;
              show(mosaicLook(workspace.history.document, so, plate, done, of));
            }
          },
          measured ?? undefined,
        );
        if (made.result === "taken") {
          const { capture } = made;
          step(workspace, "Take a detail photo", [
            {
              type: "set-bed",
              bed: photographedBed(
                workspace.history.document.bed,
                capture.photo,
                capture.zone,
                workspace.history.document.bed?.heights,
                capture.outlines,
                plate,
              ),
            },
          ]);
        }
      } finally {
        if (looked) {
          show?.(null);
        }
      }
      if (made.result !== "taken") {
        return {
          taken: false,
          why:
            made.result === "declined"
              ? "The user didn't let the head move: no detail photo."
              : `The user cancelled it after ${made.done} of ${made.of} photos; the head went home, and the bed photo stays as it was.`,
        };
      }
      const { capture } = made;
      const { photo } = capture;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `A detail photo by the close camera from ${made.stops} photos, ${photo.width} × ${photo.height} mm from ${photo.x}, ${photo.y}, ${
          measured === null
            ? `made straight for material of ${photo.thickness} mm`
            : `lying at the height of ${measured} mm that the red dot measured`
        }. ${foundText(capture)}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "fetch_c1_scan",
    title: "Fetch the scan of the C1",
    description:
      "Fetches the last scan that the user's xTool C1 keeps of its mat, made straight onto the artboard in mm by the calibration of the C1, and puts it under the drawing as one step, so that designs can be placed on the material that lies on the mat. With start, the C1 first scans the mat loaded in it, as the window's Start scan does: it pulls the mat through its scanner, so start only where the user asked for a new scan; a window of Promptline asks the user first, and the C1 must be idle with a mat loaded. Without start, the last scan, made at the C1, in xTool Studio or by start. Finds the material on the mat and the zone where objects belong, 3 mm clear of its edges, which nest_objects then fills. Returns the scan, the pieces of material found (box in mm, area in mm², grey from 0 dark to 255 light, holes) and the zone, or that the user didn't let the C1 scan. Material of the mat's own colour isn't found: then ask the user where it lies and set it with set_material_zone. For the rest of a sheet used before, set_material_zone with scan then finds what of it is still free. The user pairs the C1 in the window first.",
    input: {
      start: z
        .boolean()
        .optional()
        .describe(
          "Scan the loaded mat anew first, only where the user asked for a new scan",
        ),
    },
    readOnly: false,
    run: async (workspace, { start }) => {
      if (!workspace.cutter) {
        throw new DocumentError(
          "This takes the window of Promptline, which links to the C1.",
        );
      }
      if (!workspace.cutter.status().paired) {
        throw new DocumentError(
          "No C1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar.",
        );
      }
      const { cutter } = workspace;
      const scan = start
        ? await cutter
            .scan(
              () =>
                workspace.confirmMove?.({ kind: "c1-scan" }) ??
                Promise.resolve(false),
              (progress) => workspace.scanProgress?.("c1", progress),
            )
            .finally(() => workspace.scanProgress?.("c1", null))
        : await cutter.lastScan();
      if (!scan) {
        return {
          scanned: false,
          why: "The user didn't let the C1 scan: the scan under the drawing stays as it was.",
        };
      }
      const { photo, zone, pieces, outlines } = scan;
      step(
        workspace,
        start ? "Scan the mat of the C1" : "Fetch the scan of the C1",
        [
          {
            type: "set-bed",
            bed: photographedBed(
              workspace.history.document.bed,
              photo,
              zone,
              undefined,
              outlines,
              shownPlate(workspace),
            ),
          },
        ],
      );
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The mat of the C1, ${photo.width} × ${photo.height} mm from 0, 0, ${start ? "scanned just now" : "scanned before"} ${photo.taken}. ${
          pieces.length === 0
            ? "No material found: the mat is bare, or the material has its colour; ask the user where it lies."
            : `Material found: ${JSON.stringify(pieces)}. The zone where objects belong: ${Math.round(zoneArea(zone))} mm² in ${zone.length} outline(s).`
        }`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "fetch_o1_scan",
    title: "Fetch the scan of the O1's board",
    description:
      "Fetches the last scan of the board of the user's xTool O1, the board seen from above, and puts it under the drawing as one step, the artboard the board that it is of (o1 the large one, o1-small the small one), so that prints can be placed on the material that lies on it. With start, the O1 first scans the board that lies in it, as the window's Start scan does: it goes home, measures how high the board stands and runs its scanner over it, 1 to 2 minutes, so start only where the user asked for a new scan; a window of Promptline asks the user first, and the O1 must be paired, idle, its lid closed, with its large or small board in it. Without start, the newest of the scans that xTool Studio keeps and the scans that start made; nothing moves. Nothing is ever printed: the user prints in xTool Studio. Finds each blank on the board exactly along its rim at the scan's full resolution, whatever its material, clear acrylic and glass by their rims too, its outline fitted by lines, arcs and smooth curves, and the zone where objects belong, 3 mm clear of their edges, which nest_objects then fills; the canvas shows the outlines growing exact. Returns the scan, the pieces of material found (box in mm, area in mm², grey from 0 dark to 255 light, holes, and its outline: how far the rim lies from it in mm, rms and max, its lines, arcs and curves, and whether the search was sure of it), how long the search took, and the zone, or that the user didn't let the O1 scan. Where a blank is missing or not sure, trace_blank with a point on it follows its rim.",
    input: {
      start: z
        .boolean()
        .optional()
        .describe(
          "Scan the board in the O1 anew first, only where the user asked for a new scan",
        ),
    },
    readOnly: false,
    run: async (workspace, { start }) => {
      if (!workspace.printer) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads xTool Studio's scans of the O1.",
        );
      }
      const { printer } = workspace;
      if (start && !printer.status().paired) {
        throw new DocumentError(
          "No O1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar.",
        );
      }
      const look = scanLook(workspace);
      const scan = await (start
        ? printer
            .scanBoard(
              (board) =>
                workspace.confirmMove?.({ kind: "o1-scan", board }) ??
                Promise.resolve(false),
              (progress) => workspace.scanProgress?.("o1", progress),
              look,
            )
            .finally(() => workspace.scanProgress?.("o1", null))
        : printer.lastScan(look)
      ).finally(() => {
        if (look) {
          workspace.progress?.(null);
        }
      });
      if (!scan) {
        return {
          scanned: false,
          why: "The user didn't let the O1 scan its board: the scan under the drawing stays as it was.",
        };
      }
      step(
        workspace,
        start ? "Scan the O1's board" : "Fetch the scan of the O1's board",
        boardScanOperations(
          workspace.history.document,
          scan,
          shownPlate(workspace),
        ),
      );
      const { photo, zone, pieces, board } = scan;
      // Each piece with how exactly its outline follows its rim.
      const found = pieces.map((piece, at) => {
        const outline = scan.blanks?.[at];
        return outline ? { ...piece, outline } : piece;
      });
      const unsure = (scan.blanks ?? []).filter((blank) => !blank.sure).length;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The ${board === "o1" ? "large" : "small"} board of the O1 (machine ${board}), ${photo.width} × ${photo.height} mm from 0, 0, scanned at ${photo.taken}. ${
          pieces.length === 0
            ? "No material found: the board is bare, or the search missed it; ask the user where it lies, then trace_blank with a point on it."
            : `Material found: ${JSON.stringify(found)}. The zone where objects belong: ${Math.round(zoneArea(zone))} mm² in ${zone.length} outline(s).${unsure > 0 ? ` ${unsure} piece(s) not sure: trace_blank with a point on each follows its rim.` : ""}`
        }${scan.time === undefined ? "" : ` The blanks took ${scan.time} ms to find.`}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "trace_blank",
    title: "Trace a blank on the scan",
    description:
      "Traces the exact outline of a blank on the scan under the drawing, the O1's board (fetch_o1_scan) or the C1's mat (fetch_c1_scan), as the window's Trace blank and a click on it do: its rim followed across at the scan's full resolution to a fraction of a pixel, whatever its material, clear acrylic and glass too, and its shape fitted by lines, arcs where it is round, corners where they meet, and smooth curves where it is free; of a thick blank its top face. With x and y, a point in mm on the canvas on the blank or within 1.5 mm of its rim, it finds that blank by its rim closed round the point, also one that fetch_o1_scan missed or wasn't sure of; without them, every blank on the scan. Adds each outline as a helper path marked traced, which put_picture_on_part and the series take as the blank, and makes it a piece of the bed in place of what was found there, as one step; the canvas shows it growing exact. An outline drawn by hand on a scan is refused there: trace the blank instead. Returns each blank's id, box and area, how far its rim lies from the outline in mm (rms and max), its lines, arcs and curves, whether it was sure, whether it was found by its rim as clear material is, and how long it took in ms.",
    input: {
      x: mm("Across, of a point on the blank on the canvas").optional(),
      y: mm("Down, of a point on the blank on the canvas").optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id of the layer that takes the outlines; the top one that is neither locked nor hidden unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { x, y, layer }) => {
      if ((x === undefined) !== (y === undefined)) {
        throw new DocumentError(
          "A point on the blank takes both x and y; leave both out for every blank on the scan.",
        );
      }
      const { printer, cutter } = workspace;
      const pixels =
        printer?.picture?.bind(printer) ?? cutter?.picture.bind(cutter);
      if (!pixels) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads the scans.",
        );
      }
      return traceBlanks(
        {
          document: () => workspace.history.document,
          pixels,
          search: printer?.blanks?.bind(printer) ?? blanksHere,
          commit: (label, operations) => {
            step(workspace, label, operations);
          },
          show: workspace.progress,
          layer,
        },
        x === undefined || y === undefined ? undefined : [x, y],
      );
    },
  }),
  // The series on the O1's board: a design onto loose blanks, the prints onto the parts
  // that the X1 cut, and a jig for a series, made and filled.
  tool({
    name: "place_on_blanks",
    title: "Place a design onto loose blanks",
    description:
      "Puts a design onto each blank that the scan of the O1's board under the drawing found, such as keychains, coasters or tags laid loose on the board, as one step: xTool Studio's batch fill. Where the design lies on one blank already, as the user placed and sized it there, every blank of the same outline takes it the same way, turned and moved as that blank lies, its holes and corners where they are; every other blank takes it in its middle, turned as the blank lies and made smaller where it doesn't fit, never larger, and the blanks of its outline after it alike. A design on the plate of the scan goes onto the first blank itself; one on another plate stays, and every blank takes a copy, each copy of several objects a group. For the next round of a series, once the user printed, laid new blanks and scanned them, call it again: the drawing keeps which objects are the design and which its prints, so without ids, or with the design or any of its prints, it takes the design, takes the prints of the round before away (removed) and lays it onto the new blanks as it lay on the one before; prints that somebody changed since stay (stayed) and print again unless they are deleted. The canvas shows the blanks outlined and each copy gliding onto its blank. With fetch, the newest scan of the board, from xTool Studio or Promptline, is put under the plate made on that board first, a new plate where none is, the artboard staying; without it, the scan must lie under the drawing already (fetch_o1_scan). Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate counted from 1, how many blanks, the blank that the design lay on (from, counted from 1), how many copies were made smaller, and the ids on each blank.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design; the drawn objects of the plate shown, else of the first plate with any, unless given`,
        ),
      margin: mm(
        "How far the design keeps from the edges of each blank, 2 unless given",
      )
        .nonnegative()
        .optional(),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, margin, fetch }) => {
      const placed = await placeOnBlanks(seriesDeps(workspace), {
        ids: ids ? idsOf(workspace.history.document, ids) : undefined,
        margin,
        fetch,
      });
      return { ...placed, plate: placed.plate + 1 };
    },
  }),
  tool({
    name: "print_onto_cut_parts",
    title: "Print onto the parts that the X1 cut",
    description:
      "Cut first, then print: the X1 cut the parts of a design, the user laid them loose on the O1's board and scanned it. Tells each outline that the scan under the drawing found by its shape as the part of the design that it is, wherever it lies and however it lies turned, also turned over and touching another part, and lays that part's print exactly onto it, as one step: no marks, no burnt printed edges. The parts are the closed shapes that the X1 cuts (process cut) on the design's plate, the first plate other than the scan's that cuts unless plate says; a part's print is each object of the O1's processes (engrave or print-and-cut) whose middle lies on it, the smallest part it lies on. A part turned over takes no print unless mirrored is true, as its back lies up: tell the user to turn it over and scan again. The canvas shows the outlines found, blue those that took a print, orange the others, and each print gliding onto its part. Refuses without a scan of the O1's board under the drawing: fetch_o1_scan puts the newest under it (start: true scans anew), or pass fetch. Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate of the scan counted from 1, how many parts the design has and how many took their print, the parts not found (missing), turned over (turned) and touching another, counted from 1 in the order that a reader goes, how many outlines found are no part (strangers, such as an offcut), and the ids of each print by its part. Called again for the next parts of the same plate, once they are scanned, it takes the prints of the round before away (removed), but those that somebody changed since (stayed).",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate of the design that the X1 cut, by its number from 1 or its name",
        ),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design's cut lines and prints; all of its plate unless given`,
        ),
      mirrored: z
        .boolean()
        .optional()
        .describe(
          "Whether a part turned over takes its print mirrored, onto its back; false unless given",
        ),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { plate, ids, mirrored, fetch }) => {
      const document = workspace.history.document;
      const printed = await printOntoCutParts(seriesDeps(workspace), {
        plate: plate === undefined ? undefined : plateNamed(document, plate),
        ids: ids ? idsOf(document, ids) : undefined,
        mirrored,
        fetch,
      });
      return { ...printed, plate: printed.plate + 1 };
    },
  }),
  tool({
    name: "make_jig",
    title: "Make a jig for a series",
    description: `Makes a jig for a series of blanks, as one step: a sheet that the X1 cuts from plywood or acrylic with a pocket for each blank, its outline and a clearance round it (${JIG_CLEARANCE} mm unless given), a notch at the top of each to lift the blank out, ${JIG_WEB} mm between the pockets, the jig's bottom right corner cut off so that it lies only one way round, and an L-shaped corner stop (stop, true unless false), which lies in the top left corner of the O1's board with the jig against it. As many pockets as fit a sheet that both the X1 and the board take (count fewer), the blank turned where more fit. On a plate of the X1, the one shown where it is empty and made on the X1, else a new one; one group that keeps the jig, so that fill_jig fills it, and save_template keeps it for later. The blank is the largest closed outline of the objects given (ids), else the blank of the scan of the O1's board numbered piece (1 unless given), with fetch the newest scan put under the drawing first. Untried on a real O1. Returns the group, the plate counted from 1, the pockets, the jig's size in mm, where its corner lies on the board against the stop and the clearance.`,
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(`${GROUPED}: the outline of a blank`),
      piece: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The blank of the scan of the O1's board by its number from 1, in the order that a reader goes, where no ids are given",
        ),
      count: z
        .number()
        .int()
        .min(1)
        .max(MAX_POCKETS)
        .optional()
        .describe("How many pockets at most; as many as fit unless given"),
      clearance: mm("The room round each blank in its pocket")
        .nonnegative()
        .max(5)
        .optional(),
      board: z
        .enum(["o1", "o1-small"])
        .optional()
        .describe(
          "The board of the O1 that the jig lies on: o1 the large one unless given, or that of the scan",
        ),
      stop: z
        .boolean()
        .optional()
        .describe("Whether the corner stop is cut with it; true unless given"),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first, for its blank",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, ...options }) => {
      const document = workspace.history.document;
      const outline = ids ? idsOf(document, ids) : undefined;
      noHandDrawnOutline(document, outline ?? []);
      const made = await makeJig(seriesDeps(workspace), {
        ...options,
        ids: outline,
      });
      return { ...made, plate: made.plate + 1 };
    },
  }),
  tool({
    name: "fill_jig",
    title: "Print into a jig",
    description:
      "Puts a design into every pocket of a jig on the O1's board, as one step, so that the O1 prints them all in one job: on the plate made on the jig's board, the one shown where it is, else a new one; the jig's outline and blanks there as helpers, which nothing prints, where the scan of the board under the drawing finds the jig (by scan) or where its corner stop puts it (by stop), the scan first where it finds it unless by says; the design in the middle of the blank in each pocket, turned as the blank lies and made smaller where it doesn't fit, never larger. A design on that plate goes into the first pocket itself, one elsewhere stays. Called again for the next blanks in the jig, with the design, one of its prints or without ids, it takes the design and takes the prints of the round before away (removed), but those that somebody changed since (stayed). The canvas shows the jig outlined and each copy gliding into its pocket. The jig is that of make_jig or one that insert_template brought back, the newest unless jig names it. Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate counted from 1, how the jig was placed (by), the pockets, how many copies were made smaller, and the ids in each pocket.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design; the drawn objects of the plate shown, else of the first plate with any, unless given`,
        ),
      jig: z
        .string()
        .optional()
        .describe(
          "The group of the jig by its id or name; the newest unless given",
        ),
      by: z
        .enum(["stop", "scan"])
        .optional()
        .describe(
          "Where the jig lies: against its corner stop, or where the scan finds it; the scan where it finds it unless given",
        ),
      margin: mm(
        "How far the design keeps from the edges of each blank, 2 unless given",
      )
        .nonnegative()
        .optional(),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first, to find the jig on it",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, jig, ...options }) => {
      const document = workspace.history.document;
      const group = jig === undefined ? undefined : groupNamed(document, jig);
      if (jig !== undefined && !group) {
        throw new DocumentError(
          `No group is named ${jig}: make_jig makes a jig, and without jig the newest is filled.`,
        );
      }
      const filled = await fillJig(seriesDeps(workspace), {
        ...options,
        ids: ids ? idsOf(document, ids) : undefined,
        group: group?.id,
      });
      return { ...filled, plate: filled.plate + 1 };
    },
  }),
  tool({
    name: "read_bed",
    title: "Read the bed",
    description:
      "What the document knows of the bed of the X1 or the mat of the C1: its photo (camera far, near, scan or board, time, thickness, place), whether the canvas shows it (shown) and what was found on it (found), as the toggles Photo/Scan and Material detection of the status bar, and whether the project keeps it, the zone where objects belong, its outlines in mm; every piece of material that the photo found, numbered from 1 in the order that a reader goes, with its box, area, holes and outline in mm; and every holder that holds one down, such as a clamp, numbered the same way, and whether an area kept free covers it (keptFree); the outlines straight within half a mm. With photo, the photo itself too. Also whether an X1 and a C1 are paired. Each answer carries the version of the drawing that it read: with that version as since, it gives the toggles and the pairs and of the rest only what changed after it, unchanged where nothing did; a version too old or unknown gives all, with sinceUnknown.",
    input: {
      photo: z.boolean().optional().describe("Also the photo, to look at"),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of read_bed, get_document or list_parts gave: only what changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { photo, since }) => {
      const document = workspace.history.document;
      const { before, said } = versionOf(document, since);
      const bed = document.bed;
      const found = bedSummary(workspace, document);
      const status = {
        shown: found.shown,
        found: found.found,
        paired: workspace.laser?.status().paired ?? false,
        c1Paired: workspace.cutter?.status().paired ?? false,
        o1Paired: workspace.printer?.status().paired ?? false,
      };
      let summary: Record<string, unknown> = { ...said, ...found, ...status };
      // Since a version: the toggles and the pairs, which are no part of the drawing,
      // and of the rest only what changed.
      if (before) {
        const was = bedSummary(workspace, before) as Record<string, unknown>;
        const changed = Object.entries(found).filter(
          ([key, value]) => JSON.stringify(value) !== JSON.stringify(was[key]),
        );
        summary = {
          ...said,
          ...status,
          ...Object.fromEntries(changed),
          ...(changed.length === 0
            ? { unchanged: "The bed is as it was at that version." }
            : {}),
        };
      }
      if (photo && bed?.photo) {
        const { src } = bed.photo;
        return {
          image: dataBytes(src),
          type: src.startsWith("data:image/png") ? "image/png" : "image/jpeg",
          text: JSON.stringify(summary),
        } satisfies ToolImage;
      }
      return summary;
    },
  }),
  tool({
    name: "set_material_zone",
    title: "Set where the material lies",
    description:
      "Sets the zone on the bed where objects belong, as one step: rectangles of material, each less a margin (3 mm unless given), and outlines in mm on the canvas that are the zone themselves, holes inside the outlines that hold them, all on one plate, which the zone and the photo of the bed then lie under; or clears it. For material that the photo didn't find, such as clear acrylic, as the user says where it lies, or to correct the zone found. With find, the material is found again on the photo under the drawing as capture_bed finds it, piece by piece and with the holders. With scan, the zone is what of a sheet used before is still free on the scan of the C1 under the drawing: the sheet less the margin from its edges, from the holes of earlier cuts and from anything printed or cut on it, so that the rest of a sheet is used. nest_objects then places parts inside it.",
    input: {
      rectangles: z
        .array(
          z.object({
            x: mm("Its left edge"),
            y: mm("Its top edge"),
            width: mm("Its width").positive(),
            height: mm("Its height").positive(),
          }),
        )
        .max(50)
        .optional()
        .describe("Sheets of material, each less the margin"),
      outlines: z
        .array(
          z
            .array(z.tuple([z.number(), z.number()]))
            .min(3)
            .max(5000),
        )
        .max(100)
        .optional()
        .describe(
          "Closed outlines of points [x, y] in mm that are the zone, holes inside those that hold them",
        ),
      margin: z
        .number()
        .min(0)
        .max(50)
        .optional()
        .describe(
          "The margin kept from each rectangle's edges in mm, 3 unless given",
        ),
      clear: z.boolean().optional().describe("Takes the zone away"),
      scan: z
        .boolean()
        .optional()
        .describe(
          "Finds the free sheet on the scan of the C1 under the drawing, less the margin",
        ),
      find: z
        .boolean()
        .optional()
        .describe(
          "Finds the material, its pieces and its holders again on the photo of the bed under the drawing, such as one that set_bed_photo kept from an older project",
        ),
    },
    readOnly: false,
    run: (workspace, { rectangles, outlines, margin, clear, scan, find }) => {
      const { zone: _zone, ...rest } = workspace.history.document.bed ?? {
        shown: true,
        kept: false,
      };
      if (find) {
        return materialFoundAgain(workspace);
      }
      if (clear) {
        step(workspace, "Clear the material zone", [
          { type: "set-bed", bed: rest },
        ]);
        return bedSummary(workspace);
      }
      const by = margin ?? 3;
      if (scan) {
        return freeOnScan(workspace, by);
      }
      const fits = ({ width, height }: { width: number; height: number }) =>
        width > 2 * by && height > 2 * by;
      // Nothing is left of one as narrow as twice the margin, which the answer says.
      const narrow = (rectangles ?? []).flatMap((each, at) =>
        fits(each) ? [] : [at + 1],
      );
      const zone: BedPoint[][] = [
        ...(rectangles ?? [])
          .filter(fits)
          .map(({ x, y, width, height }): BedPoint[] => [
            [x + by, y + by],
            [x + width - by, y + by],
            [x + width - by, y + height - by],
            [x + by, y + height - by],
          ]),
        ...(outlines ?? []),
      ];
      if (zone.length === 0) {
        throw new DocumentError(
          "Give rectangles wider and taller than twice the margin, or outlines, or clear, find or scan.",
        );
      }
      // In mm on the canvas: the zone goes under the plate of its first point, with
      // the photo, in mm on that plate's artboard.
      const document = workspace.history.document;
      const [first] = zone[0] as BedPoint[];
      const plate = plateAt(
        document,
        (first as BedPoint)[0],
        (first as BedPoint)[1],
      );
      step(workspace, "Set the material zone", [
        {
          type: "set-bed",
          bed: bedOnPlate(
            {
              ...rest,
              zone: movedLoops(
                zone,
                -plateLeft(document, plate),
                -plateTop(document, plate),
              ),
            },
            plate,
          ),
        },
      ]);
      return {
        ...bedSummary(workspace),
        ...(narrow.length > 0
          ? {
              leftOut: `Rectangle ${narrow.join(", ")}: nothing of it is left within the margin of ${by} mm.`,
            }
          : {}),
      };
    },
  }),
  tool({
    name: "cut_scan",
    title: "Cut around the print on a scan or photo",
    description:
      "Cuts out what is printed in one step: finds what is printed on the material, clearly darker or more colourful than it, and draws a cut line around each shape at a margin (1.5 mm unless given) on the first layer that cuts, as a group. from says on what: c1 fetches the last scan of the user's xTool C1 and puts it under the drawing; o1 fetches the last scan of the O1's board, the newest of xTool Studio's and those that fetch_o1_scan with start made, and puts it under the drawing, the artboard that board, as fetch_o1_scan does; photo takes the photo or scan already under the drawing, such as the photo of the X1's bed by capture_bed or a detail photo by capture_detail_photo, which the camera's calibration lays in mm on the bed. Unless given: photo where a photo of the X1 lies under the drawing, o1 where the drawing is the O1's board or a scan of it lies under it, else c1. fetch false is from photo. Specks under 4 mm² are left out, shapes closer than twice the margin share one line, and holes inside a shape stay uncut; on a photo of the X1, print at the edge of the material is cut around too, while a hole that shows the honeycomb, a holder lighter than the material and a clamp that reaches over its edge are no print. The photo can't tell white print from a white magnet, nor black print from a burn of an earlier job: light true cuts around print lighter than the material too, magnets on it as well, so the user takes them off first; burns true leaves black and brown marks darker than a light material uncut, black print as well. Ask the user which where the material may have either. The scan or photo lies in mm where it was taken, so the lines lie on the print while the material stays there. Starts no new scan or photo: where the user asks for a new scan, fetch_c1_scan or fetch_o1_scan with start scans first, else the user scans at the C1 or in xTool Studio; the agent takes the photo of the X1 first. The O1 cuts nothing: a laser or the C1 cuts the lines. Returns the group and the ids of the lines.",
    input: {
      margin: z
        .number()
        .min(0)
        .max(MAX_CUT_MARGIN)
        .optional()
        .describe(
          "The margin in mm between the print and its cut line, 1.5 unless given",
        ),
      from: z
        .enum(["c1", "o1", "photo"])
        .optional()
        .describe(
          "c1 or o1 fetch that device's last scan; photo takes the photo or scan under the drawing",
        ),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "false uses the photo or scan under the drawing instead of fetching the last scan, as from photo",
        ),
      light: z
        .boolean()
        .optional()
        .describe(
          "On the X1's photo, whether print lighter than the material, such as white ink, is cut around too, a magnet on it as well; false unless given",
        ),
      burns: z
        .boolean()
        .optional()
        .describe(
          "Whether black and brown marks darker than a light material are burns of an earlier job, left uncut with black print; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { margin, from, fetch, light, burns }) => {
      const cutter = workspace.cutter;
      if (!cutter) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads the scans and photos.",
        );
      }
      const document = workspace.history.document;
      const under = document.bed?.photo;
      const source = fetch === false ? "photo" : (from ?? cutSource(document));
      const space = margin ?? CUT_MARGIN;
      // Found in the thread of the work: a second and more for a sheet over a board.
      const printOn = (on: BedPhoto, kinds: PrintKinds = {}) =>
        loopsOf(
          workspace.work ?? inlineWork,
          on,
          (src) => cutter.picture(src),
          space,
          kinds,
        );
      // The lines lie on the print where the scan or photo lies: under the plate of
      // the one under the drawing, or that shown for one fetched now.
      const plate =
        source === "photo" ? bedPlate(document) : shownPlate(workspace);
      let photo: BedPhoto;
      let edit: ReturnType<typeof scanCutEdit>;
      if (source === "o1") {
        const printer = workspace.printer;
        if (!printer) {
          throw new DocumentError(
            "This takes the window of Promptline, which reads xTool Studio's scans of the O1.",
          );
        }
        const scan = await printer.lastScan();
        photo = scan.photo;
        const loops = await printOn(photo);
        edit = boardCutEdit(
          workspace.history.document,
          scan,
          plate,
          loops,
          SCAN_CUT_NAMES,
        );
      } else {
        let fetched: MatScan | null = null;
        if (source === "photo") {
          if (!under) {
            throw new DocumentError(
              "The drawing has no photo or scan under it: capture_bed or capture_detail_photo takes a photo of the X1's bed; from c1 or o1 fetches the last scan of that device.",
            );
          }
          photo = under;
        } else {
          if (!cutter.status().paired) {
            throw new DocumentError(
              "No C1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar. On a photo of the X1, give from photo; on the O1's scan, from o1.",
            );
          }
          fetched = await cutter.lastScan();
          photo = fetched.photo;
        }
        const loops = await printOn(photo, {
          light: light === true,
          burns: burns === true,
        });
        // The drawing as it is by now, which the user may have changed meanwhile.
        const now = workspace.history.document;
        edit = scanCutEdit(
          now,
          movedLoops(loops, plateLeft(now, plate), plateTop(now, plate)),
          isX1Photo(photo.camera) ? PHOTO_CUT_NAMES : SCAN_CUT_NAMES,
          fetched
            ? [
                {
                  type: "set-bed",
                  bed: photographedBed(
                    now.bed,
                    fetched.photo,
                    fetched.zone,
                    undefined,
                    fetched.outlines,
                    plate,
                  ),
                },
              ]
            : [],
        );
      }
      if (edit.operations.length > 0) {
        step(workspace, edit.label, edit.operations);
      }
      const kind = isX1Photo(photo.camera) ? "photo" : "scan";
      const o1 =
        source === "o1"
          ? " The O1 cuts nothing: a laser or the C1 cuts the lines, the material laid there as it lay on the board."
          : "";
      return edit.group
        ? {
            group: edit.group,
            lines: edit.ids,
            ...(o1 ? { note: o1.trim() } : {}),
          }
        : {
            group: null,
            lines: [],
            note: `Nothing on the ${kind} is printed clearly darker or more colourful than its material, in shapes of 4 mm² or more. The ${kind} lies under the drawing: look at it with read_bed.`,
          };
    },
  }),
  tool({
    name: "add_alignment_marks",
    title: "Add or remove alignment marks",
    description:
      "Adds the three alignment marks of xTool Studio's multi-device mode beside a design that the O1 prints and the X1 or the C1 cuts after it: bullseyes of 10 mm, one above the middle and two below the left and right edges, 1 mm from the bounds of the print and its cut lines, on a layer of their own that prints, in a group that knows the design they frame. The O1's job prints them with the design and leaves the cut lines out; the X1's or the C1's job leaves the marks and the print out and cuts only the lines, after align_to_marks laid them onto the print. open_in_xtool on a plate of the O1 adds them itself where the plate has lines cut after the print (a layer that cuts or scores, or a sticker's contour); this is for doing it by hand, or remove true takes them away. Marks there already stay where they belong, else they go and new ones take their place. Refused where the plate has nothing that the O1 prints, or no lines cut after it, or the marks wouldn't fit on the plate. Returns the group and the centres of the marks in mm.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number from 1 or its name, the one that the window shows unless given",
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Take the alignment marks away: of the plate named, else all of them",
        ),
    },
    readOnly: false,
    run: (workspace, { plate, remove }) => {
      const document = workspace.history.document;
      const at =
        plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, plate);
      if (remove) {
        const groups =
          plate === undefined
            ? undefined
            : markGroups(document)
                .filter((marks) => marks.plate === at)
                .map((marks) => marks.id);
        const removed = removeMarksEdit(document, groups);
        if (!removed) {
          throw new DocumentError(
            `The drawing has no alignment marks${plate === undefined ? "" : ` on plate ${at + 1}`} to remove.`,
          );
        }
        step(workspace, removed.label, removed.operations);
        return { removed: removed.removed };
      }
      const placed = marksEdit(document, at);
      if (placed.result === "nothing") {
        throw new DocumentError(
          `Plate ${at + 1} has no design for alignment marks: they need objects that the O1 prints (engrave or print-and-cut) and lines that are cut after it (a layer that cuts or scores, such as make_sticker's contour), on layers that show.`,
        );
      }
      if (placed.result === "no-room") {
        throw new DocumentError(
          `The marks don't fit on plate ${at + 1} beside the design, 11 mm above and below it: move the design ${placed.by} mm further in, or cut around the print with cut_scan instead.`,
        );
      }
      if (placed.result === "placed") {
        step(workspace, placed.label, placed.operations);
      }
      const marks = marksOn(workspace.history.document, at) as MarkGroup;
      const machine = cutterOf(workspace.history.document, at);
      return {
        group: marks.id,
        marks: marks.centres,
        frames: marks.frames.length,
        ...(placed.result === "kept"
          ? { note: "The marks lay where they belong already." }
          : placed.again
            ? { note: "The marks before went, as the design changed." }
            : {}),
        ...(isO1(machine ?? undefined)
          ? {}
          : {
              hint: `Plate ${at + 1} is not the O1's: the O1 prints the marks only where its plate or artboard is for the O1.`,
            }),
      };
    },
  }),
  tool({
    name: "align_to_marks",
    title: "Align the cut to the marks on the print",
    description:
      "Lays the original cut lines of a design onto its print of the O1, as xTool Studio's multi-device mode does: finds the three alignment marks that the O1 printed beside it (add_alignment_marks, or open_in_xtool on the O1's plate) where the print lies, on the plate shown or named, the X1's or the C1's, or the O1's whose print its cutter cuts (the X1 unless set_step names the C1), and turns and moves the marks and the design they frame onto it, as one step, which the window shows as it goes. On the X1: takes a photo of the bed by the overview camera (or with under true, the photo under the drawing), finds the marks on it, then, unless near is false, photographs each mark with the close camera, once the user lets the head move in a window of Promptline, for a precision of a few tenths of a mm; where the user doesn't, the overview photo alone counts, which the answer says. On the C1: fetches the last scan of its mat (or with under true, the scan under the drawing) and finds the marks on it; start a new scan first with fetch_c1_scan start true where the user asks. Never cuts wrong in silence: refused, and nothing moves, where the drawing has no marks (then cut_scan cuts around the print instead), a mark isn't found, the marks lie farther apart or closer than drawn by more than about 1 %, or they don't lie as drawn. Where the steps of the project move the cut by the offset kept between the O1 and the device (measure_device_offset), the design lies short of the print by it, which the answer's offset says, so that the step's job lands on the print. Returns the turn in degrees, the shift of the design's middle in mm, the largest error of a mark in mm after the fit, and how the marks were found. Then open the cut with open_step_in_xtool, or the X1's or the C1's plate with open_in_xtool: its job cuts only the lines.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate of the X1 or the C1, or of the O1 whose print they cut, by its number from 1 or its name, the one that the window shows unless given",
        ),
      group: z
        .string()
        .optional()
        .describe(
          "The group of the marks, where the drawing has several designs with marks; else the design whose marks the photo shows",
        ),
      near: z
        .boolean()
        .optional()
        .describe(
          "X1 only: false finds the marks on the overview photo alone, without moving the head",
        ),
      under: z
        .boolean()
        .optional()
        .describe(
          "Take the photo or scan already under the drawing, never a new one",
        ),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "X1 only: the thickness of the material in mm, which its photos lie at where the red dot measured no height; the document's material, else 3 mm, unless given",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "X1 only: a material preset, as list_materials names it, whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      { plate, group, near, under, thickness, material },
    ) => {
      const document = workspace.history.document;
      const at =
        plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, plate);
      if (plate !== undefined) {
        showPlateIn(workspace, at);
      }
      const outcome = await alignToMarks(
        {
          history: workspace.history,
          commit: (label, operations) => step(workspace, label, operations),
          picture: (src) => workspace.cutter?.picture(src) ?? null,
          plate: at,
          laser: workspace.laser,
          cutter: workspace.cutter,
          confirm: (move) =>
            workspace.confirmMove?.(move) ?? Promise.resolve(false),
          look: (look) => workspace.progress?.(look),
          offsets: () => workspace.deviceOffsets?.get() ?? {},
        },
        {
          group,
          near,
          under,
          thickness:
            thicknessGiven(workspace, thickness, material) ??
            drawingThickness(workspace) ??
            DEFAULT_THICKNESS,
        },
      );
      if (outcome.result !== "aligned") {
        throw new DocumentError(marksRefusal(outcome, at));
      }
      return {
        ...outcome,
        note: [
          `The marks and the ${outcome.moved - 6} object(s) that they frame lie on the print now.`,
          outcome.declined
            ? "The user didn't let the head move, so the overview photo alone counted: ask them to check the lines on the photo (read_bed) before cutting."
            : outcome.precision === "far"
              ? "The overview photo alone counted: check the lines on the photo (read_bed) before cutting."
              : "",
          outcome.offset
            ? `The design lies ${outcome.offset[0]} mm across and ${outcome.offset[1]} mm down short of the print on the canvas, the offset kept between the O1 and the ${outcome.device.toUpperCase()}, which the step of the ${outcome.device.toUpperCase()} adds back: tell the user so, should they wonder.`
            : "",
          "Leave the material where it lies, then open the cut in xTool Studio: open_step_in_xtool its step where the project goes step by step (list_steps), else open_in_xtool the plate.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    },
  }),
  tool({
    name: "set_bed_photo",
    title: "Show, hide, keep or remove the photo or scan",
    description:
      "The photo of the bed by the X1's camera, or the scan of the C1 or the O1, under the drawing. shown and found show or hide the photo or scan and the material detection (the material found on it, where to laser or print, and its holders), as the user's toggles Photo/Scan and Material detection of the status bar do: for every drawing and the phone, as no step. Hidden is only not drawn: the check, nesting into the zone, the files for xTool Studio and a job stay as they are, and a new photo or scan shows itself again. kept says whether the project keeps the photo when it is saved; plate lays it, with the zone, pieces, holders and heights that go with it, under another plate, whose material it is: the check of what lies off the material, nesting into the zone and the file for xTool Studio then go by that plate. remove takes the photo or scan off its plate with all that was found on it, the zone, the pieces and the holders, as one step that undo brings back, the heights that the red dot measured kept; give remove alone. Returns the bed in short: the photo, shown and found as the canvas shows them now, kept, the plate, the area of the zone, and how many pieces and holders were found and how many of these are kept free; read_bed gives their outlines.",
    input: {
      shown: z
        .boolean()
        .optional()
        .describe(
          "Shows or hides the photo or scan, as the toggle Photo/Scan of the status bar",
        ),
      found: z
        .boolean()
        .optional()
        .describe(
          "Shows or hides the material detection, as the toggle Material detection of the status bar",
        ),
      kept: z
        .boolean()
        .optional()
        .describe("Whether the project keeps the photo when it is saved"),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Takes the photo or scan away with all that was found on it, as one step; alone",
        ),
      plate: plateInput
        .optional()
        .describe(
          "The plate that the photo goes under, by its number counted from 1 or its name",
        ),
    },
    readOnly: false,
    run: (workspace, { shown, found, kept, remove, plate }) => {
      const document = workspace.history.document;
      const bed = document.bed;
      if (remove) {
        if ([shown, found, kept, plate].some((each) => each !== undefined)) {
          throw new DocumentError(
            "remove takes the photo or scan away with all that was found on it, so nothing is left to show, keep or lay under a plate: give remove alone.",
          );
        }
        const removal = photoRemoval(bed);
        if (!removal) {
          throw new DocumentError(
            "The drawing has no photo or scan under it, and nothing found on one, to remove.",
          );
        }
        step(workspace, removal.label, [{ type: "set-bed", bed: removal.bed }]);
        return bedBrief(workspace);
      }
      // The toggles of the status bar, which show only what the drawing has.
      if (shown !== undefined && !bed?.photo) {
        throw new DocumentError(
          "The drawing has no photo or scan under it to show or hide: capture_bed, fetch_c1_scan or fetch_o1_scan takes one.",
        );
      }
      if (found !== undefined && !bedFound(bed)) {
        throw new DocumentError(
          "Nothing was found on the bed to show or hide: set_material_zone with find finds the material on the photo or scan.",
        );
      }
      if (kept !== undefined || plate !== undefined) {
        if (!bed) {
          throw new DocumentError("The document has no photo of the bed yet.");
        }
        step(workspace, "Change the bed photo", [
          {
            type: "set-bed",
            bed: bedOnPlate(
              { ...bed, kept: kept ?? bed.kept },
              plate === undefined
                ? bedPlate(document)
                : plateNamed(document, plate),
            ),
          },
        ]);
      }
      if (shown !== undefined || found !== undefined) {
        if (!workspace.bedView) {
          throw new DocumentError(
            "The toggles of the status bar aren't available here.",
          );
        }
        workspace.bedView.set({
          ...(shown === undefined ? {} : { photo: shown }),
          ...(found === undefined ? {} : { found }),
        });
      }
      return bedBrief(workspace);
    },
  }),
  tool({
    name: "add_test_cross",
    title: "Add the test cross",
    description:
      "Adds the test cross that aligns the X1's camera with its laser: five crosses on a layer of their own, which scores them lightly. The user scores it in xTool Studio on card or wood that lies under all five, without moving the design; then align_camera finds the crosses on a photo. Returns the id of the crosses.",
    input: {},
    readOnly: false,
    run: (workspace) => {
      const made = testCrossEdit(workspace.history.document);
      step(workspace, made.label, made.operations);
      return { id: made.id };
    },
  }),
  tool({
    name: "measure_height",
    title: "Measure the height with the red dot",
    description:
      "Measures the height of the material on the bed of the user's X1 with its red dot, at 1 to 9 points of the artboard in mm, as xTool Studio does: once the user lets the head move in a window of Promptline, the head goes to each point, measures roughly, raises the bed where the material lies low and measures precisely, then goes home and lowers the bed. A height counts from the red dot's zero, as xTool Studio shows it: 49.3 for 3 mm plywood on the honeycomb of an X1 as it came, not the thickness. The heights become one step of the history: the canvas marks each point with its height, and the overview camera's photos lie at their mean, the last one made straight again where the X1 still has it. Several points on warped material show how far it bends. Returns the heights and their mean, or that the user didn't let the head move. The user pairs the X1 in the window first. With forget, it forgets the heights measured for the document instead, as the button of the sheet of the devices does, without the X1: the next photos lie for the thickness of the material again.",
    input: {
      points: z
        .array(z.tuple([z.number(), z.number()]))
        .min(1)
        .max(MAX_HEIGHTS)
        .optional()
        .describe(
          "The points to measure at, [x, y] in mm on the canvas, all on one plate, inside the material and away from its edges; the photo of the bed goes under that plate",
        ),
      forget: z
        .boolean()
        .optional()
        .describe("Forgets the heights measured for the document instead"),
    },
    readOnly: false,
    run: async (workspace, { points, forget }) => {
      if (forget === true) {
        const bed = workspace.history.document.bed;
        if (points) {
          throw new DocumentError(
            "forget forgets the heights measured: name no points with it.",
          );
        }
        if (!bed?.heights) {
          throw new DocumentError(
            "No height is measured for the document: there is nothing to forget.",
          );
        }
        const { heights, ...rest } = bed;
        step(workspace, "Forget the measured height", [
          { type: "set-bed", bed: rest },
        ]);
        return { forgotten: heights.length };
      }
      if (!points) {
        throw new DocumentError(
          "Name the points to measure at, or forget the heights measured.",
        );
      }
      const laser = bedLaser(workspace);
      const allowed =
        (await workspace.confirmMove?.({ kind: "measure" })) ?? false;
      if (!allowed) {
        return {
          measured: false,
          why: "The user didn't let the head move: nothing was measured.",
        };
      }
      // The points in mm on the canvas lie on the plate under the first, whose
      // artboard the laser takes; the bed goes under that plate.
      const document = workspace.history.document;
      const [firstX, firstY] = points[0] as BedPoint;
      const plate = plateAt(document, firstX, firstY);
      const [left, top] = [
        plateLeft(document, plate),
        plateTop(document, plate),
      ];
      const onPlate = points.map(([x, y]): BedPoint => [x - left, y - top]);
      const values = await laser.measureHeights(onPlate);
      const heights = onPlate.map(([x, y], index) => ({
        x,
        y,
        height: values[index] as number,
      }));
      const height = meanHeight(heights) as number;
      const bed = workspace.history.document.bed;
      const photo = bed?.photo;
      const again =
        photo?.camera === "far"
          ? await laser.straightAgain(photo.taken, height)
          : null;
      step(workspace, MEASURE_LABEL, [
        {
          type: "set-bed",
          bed: again
            ? photographedBed(
                bed,
                again.photo,
                again.zone,
                heights,
                again.outlines,
                plate,
              )
            : bedOnPlate({ shown: true, kept: false, ...bed, heights }, plate),
        },
      ]);
      return {
        measured: true,
        heights,
        height,
        spread:
          Math.round((Math.max(...values) - Math.min(...values)) * 100) / 100,
        photo: again
          ? "The overview camera's last photo lies at the mean height now."
          : "The next photo by the overview camera lies at the mean height.",
      };
    },
  }),
  tool({
    name: "align_camera",
    title: "Align the camera with the laser",
    description:
      "Finds the test cross, once scored, on a photo by the X1's overview camera, and aligns the camera with the laser by it: its offset, and with two crosses or more the height of the bed. The thickness is that of the card or wood the cross was scored on. Crosses that don't lie to each other as the test cross has them don't count, such as lines of the honeycomb beside a small card. Returns how many it found of how many, how far they still lie from where they belong at most (off, in mm, with two or more), and the new alignment.",
    input: {
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe("The thickness of the card or wood with the cross, in mm"),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: (workspace, { thickness, material }) =>
      pairedLaser(workspace).alignCamera(
        neededThickness(thicknessGiven(workspace, thickness, material)),
      ),
  }),
  tool({
    name: "live_view",
    title: "Show the X1's live video",
    description:
      "Switches the live video of the user's xTool X1 on or off on the canvas of the window, for the user to watch: the overview camera's video (far) lies straight under the drawing where its photo would lie, so that the user lays parts onto the material in real time; the close camera's (near) beside the laser head. One camera at a time, as the X1 sends one, and the same for everyone who watches. With phone, the paired phones whose page of Promptline Lite is open show it too, in their Live tab, where the user can keep it in picture-in-picture over the home screen while the laser works. You can't watch the video yourself: take a photo with capture_bed to see the bed. The video pauses for each photo or measurement, and stops by itself when the window is hidden or nobody touches it for 10 minutes. Another client of the X1, such as Home Assistant or xTool Studio, may show its video already; then the answer says so, and the user tries again in the window. Returns how the live view stands: live, starting, paused, elsewhere, unavailable or off; with phone, how many phones have their page open.",
    input: {
      on: z
        .boolean()
        .describe("true shows the live video on the canvas, false stops it"),
      camera: z
        .enum(BED_CAMERAS)
        .optional()
        .describe("far, the overview camera in the lid, unless near"),
      phone: z
        .boolean()
        .optional()
        .describe(
          "true does the same on the open pages of the paired phones, such as for the user to watch the laser from another room",
        ),
    },
    readOnly: true,
    run: async (workspace, { on, camera, phone }) => {
      if (on) {
        pairedLaser(workspace);
      }
      if (!workspace.liveView) {
        throw new DocumentError(
          "This takes the window of Promptline, which shows the live video.",
        );
      }
      const status = await workspace.liveView({
        camera: camera ?? "far",
        on,
        ...(phone ? { phone } : {}),
      });
      return {
        state: status.state,
        camera: status.camera,
        says: LIVE_SAYS[status.state],
        ...(status.detail ? { detail: status.detail } : {}),
        ...(status.phones === undefined ? {} : { phones: status.phones }),
      };
    },
  }),
  tool({
    name: "move_objects",
    title: "Move objects to a layer",
    description:
      "Moves objects onto a layer, above its other objects, in the order of the ids; the objects keep their place on the artboard and take the process of that layer unless they have their own.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      layer: z
        .string()
        .describe("The id or the name of the layer to move them to"),
    },
    readOnly: false,
    run: (workspace, { ids: refs, layer: ref }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const layer = layerNamed(document, ref).id;
      noLocked(document, ids);
      const there = new Set(
        document.layers.find((each) => each.id === layer)?.objects,
      );
      // How many the layer holds as each lands on its top: one of its own only goes up.
      let count = there.size;
      const operations = ids.map((id): Operation => {
        const index = there.has(id) ? count - 1 : count;
        count = index + 1;
        return { type: "move-object", id, layer, index };
      });
      step(workspace, `Move ${ids.length} object(s) to ${layer}`, operations);
      return { ...listedIds("moved", ids), layer };
    },
  }),
  tool({
    name: "group_objects",
    title: "Group objects",
    description:
      "Groups objects, named by ids or names, under a name that no other object or group has: each keeps its layer and so its process, as the outline to cut and the text to engrave of a sign do, and the canvas, moving and nesting take them as one. Returns the id of the group, its members and its box in mm.",
    input: {
      ids: z.array(z.string()).min(2).describe(GROUPED),
      name: z.string().min(1),
    },
    readOnly: false,
    run: (workspace, { ids: refs, name }) => {
      const document = workspace.history.document;
      const ids = new Set(idsOf(document, refs));
      checkFreeName(document, name, "");
      const order = document.layers.flatMap((layer) =>
        layer.objects.filter((id) => ids.has(id)),
      );
      const id = newId(document, "group");
      const after = step(
        workspace,
        `Group ${order.length} objects as ${name}`,
        groupOperations(document, order, { id, name }),
      );
      return {
        id,
        ...listedIds("members", order),
        ...boxAfter(after, order),
      };
    },
  }),
  tool({
    name: "ungroup",
    title: "Ungroup",
    description:
      "Takes a group apart, named by its id or its name: its objects stay where they are.",
    input: { group: z.string() },
    readOnly: false,
    run: (workspace, { group: ref }) => {
      const document = workspace.history.document;
      const group = groupNamed(document, ref);
      if (!group) {
        throw new DocumentError(
          `The document has no group ${ref}; get_document lists its groups.`,
        );
      }
      const members = Object.values(document.objects).filter(
        (object) => object.group === group.id,
      );
      step(workspace, `Ungroup ${group.name}`, [
        ...members.map(
          (object): Operation => ({
            type: "update-object",
            id: object.id,
            patch: { group: null },
          }),
        ),
        { type: "remove-group", id: group.id },
      ]);
      return listedIds(
        "ungrouped",
        members.map((object) => object.id),
      );
    },
  }),
  tool({
    name: "add_code",
    title: "Add a QR code or a barcode",
    description: `Adds a code as one filled black path that a laser engraves, its dark modules merged into few closed outlines, from the top left corner of its first module at x, y: a QR code (type qr, unless given) of a text or a web address, of a Wi-Fi network that a phone joins (wifi), or of a contact card (contact); a DataMatrix of a text; a Code 128 of a text of plain ASCII; or an EAN-13 of 12 digits, which gets its check digit, or 13. A QR code or a DataMatrix is a square of size mm (${DEFAULT_SIZE.qr.width} and ${DEFAULT_SIZE.datamatrix.width} unless given); a barcode is width mm from its first bar to its last and its bars height mm high, with its text under them unless label is false. The level of a QR code says how much may be lost and still read: L 7 %, M 15 % (unless given), Q 25 %, H 30 %. quiet is the margin around it that must stay free, in modules (${CODE_TYPES.map((type) => `${type} ${DEFAULT_QUIET[type]}`).join(", ")} unless given); invert engraves the light modules and the quiet zone instead, for slate or anodised aluminium, which the laser makes lighter. The path keeps the code, so that the user opens it again by a double click; with id, the call changes that code instead, and what it leaves out stays. One step. Returns its id, its modules across and its box.`,
    input: {
      type: z.enum(CODE_TYPES).optional().describe("qr unless given"),
      text: z
        .string()
        .min(1)
        .max(MAX_CODE_TEXT)
        .optional()
        .describe(
          "What the code says: a text or a web address; the digits of an EAN-13",
        ),
      wifi: z
        .object({
          ssid: z.string().min(1).max(MAX_SSID).describe("The network's name"),
          password: z.string().max(MAX_WIFI_PASSWORD).optional(),
          security: z
            .enum(WIFI_SECURITIES)
            .optional()
            .describe("WPA (WPA2 and WPA3 too) with a password, else nopass"),
          hidden: z.boolean().optional(),
        })
        .optional()
        .describe("A Wi-Fi network that a phone joins by the QR code"),
      contact: z
        .object({
          name: z.string().min(1).max(MAX_CONTACT_FIELD),
          ...(Object.fromEntries(
            CONTACT_FIELDS.map((field) => [
              field,
              z.string().max(MAX_CONTACT_FIELD).optional(),
            ]),
          ) as Record<
            (typeof CONTACT_FIELDS)[number],
            z.ZodOptional<z.ZodString>
          >),
        })
        .optional()
        .describe(
          "A contact card (vCard) that a phone saves by the QR code: the name, and optionally its organization, phone, email, url and address",
        ),
      x: mm("The horizontal position of a new code").optional(),
      y: mm("The vertical position of a new code").optional(),
      size: mm("The width and the height of a QR code or a DataMatrix")
        .positive()
        .optional(),
      width: mm("The width of a barcode, from its first bar to its last")
        .positive()
        .optional(),
      height: mm("The height of the bars of a barcode").positive().optional(),
      level: z.enum(QR_LEVELS).optional(),
      quiet: z.number().int().min(0).max(MAX_QUIET).optional(),
      label: z.boolean().optional(),
      invert: z.boolean().optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      id: z
        .string()
        .optional()
        .describe("The id or the name of a code to change instead"),
    },
    readOnly: false,
    run: (workspace, input) => {
      const document = workspace.history.document;
      const changed = input.id ? objectId(document, input.id) : undefined;
      const before = changed ? document.objects[changed] : undefined;
      if (changed && !(before?.kind === "path" && before.code)) {
        throw new DocumentError(
          `${before?.name} is no code: add_code without an id makes one.`,
        );
      }
      const code = codeFrom(
        input,
        before?.kind === "path" ? before.code : undefined,
      );
      const drawing = codeDrawing(code, mainFont());
      if ("why" in drawing) {
        throw new DocumentError(refusalText(drawing.why, drawing.check));
      }
      let made: ReturnType<typeof codeEdit>;
      if (changed) {
        made = codeEdit(document, code, drawing, { id: changed });
      } else {
        if (input.x === undefined || input.y === undefined) {
          throw new DocumentError("A new code needs its place, x and y.");
        }
        const id = newId(document, "path");
        if (input.name !== undefined) {
          checkFreeName(document, input.name, id);
        }
        made = codeEdit(document, code, drawing, {
          layer: targetLayer(document, input.layer),
          x: input.x,
          y: input.y,
          name: input.name ?? CODE_NAMES[code.type],
        });
      }
      const after = step(workspace, made.label, made.operations);
      const id = made.ids[0] as string;
      return {
        id,
        modules: drawing.modules,
        box: objectBox(after.objects[id] as DrawObject),
      };
    },
  }),
  tool({
    name: "make_stamp",
    title: "Make a stamp",
    description: `Makes a rubber stamp of a design, named by ids or names: its fills and strokes, united and mirrored across so that the stamp prints them the right way round, stand raised; everything around them inside a frame margin mm away (${DEFAULT_STAMP.margin} unless given) is engraved away, on the top layer that engraves vectors, and the frame is cut, on the top layer that cuts, with a small notch in the middle of its top edge that shows which way up it goes onto its handle, unless handle is false. The design gives way to the stamp, a group, and the drawing takes the rubber of the library as its material, with its values on those layers; a library without one gets ${STAMP_RUBBER.name.en} (${STAMP_RUBBER.name.de}). Pictures and helpers raise nothing and stay. One step. Returns the ids of the group, of the engraving and of the outline, and the name of the material.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      margin: mm("How far the frame lies from the design")
        .positive()
        .max(MAX_STAMP_MARGIN)
        .optional(),
      handle: z
        .boolean()
        .optional()
        .describe(
          "Whether the frame has the notch of the handle, true unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, margin, handle }) => {
      const there = rubberIn(libraryOf(workspace));
      const material = there ?? STAMP_RUBBER;
      const { added } = await geometryStep(
        workspace,
        {
          kind: "stamp",
          ids,
          stamp: {
            margin: margin ?? DEFAULT_STAMP.margin,
            handle: handle ?? DEFAULT_STAMP.handle,
          },
          material,
        },
        "None of these has anything that a stamp raises: a shape with a fill or a stroke, or a text.",
      );
      const engraving = workspace.history.document.objects[
        added[0] as string
      ] as DrawObject;
      return {
        group: engraving.group,
        ids: added,
        material: material.name.en,
        ...(there || !workspace.materials
          ? {}
          : { library: keptRubber(workspace.materials) }),
      };
    },
  }),
  tool({
    name: "constrain_side",
    title: "Constrain a side of a path",
    description:
      "Pins the point `from` of a path where it is (kind pin, which needs no side), or on a point of another object (pin with `on`, which it then follows wherever that object goes; `offset` keeps it beside it); keeps it on another point of the path (coincident), at a distance in mm from it (distance, with `length`) or mirrored to it about the side that starts at the point `axis` (symmetric), the point `other` moving; keeps the curves that meet at it tangent (tangent: a point with a handle between two sides); or keeps a side of a path, from its point `from` to the next, horizontal, vertical, of a length in mm, or parallel, perpendicular, at an angle in degrees (its size; the way it turns stays as the side lies) or equal in length to the side that starts at the point `other`, and moves the other points to keep this and the constraints that the path has already, the point `from` staying; later moves of the points keep them too. Points count from 0 over all the parts of the path, in the order of its data, which get_document with detail gives. A side keeps one direction (horizontal, vertical, parallel, perpendicular, angle) and one size (length, equal): a new one takes the place of the old one of its sort.",
    input: {
      id: z.string().describe("The id or the name of a path"),
      from: z.number().int().nonnegative(),
      kind: z.enum(CONSTRAINT_KINDS),
      length: mm(
        "For the kind length: the length of the side; for distance: how far the points are apart",
      )
        .positive()
        .optional(),
      other: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "For parallel, perpendicular, equal and angle: the point that starts the other side; for coincident, distance and symmetric: the other point",
        ),
      axis: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "For the kind symmetric: the point that starts the side that both points are mirrored about",
        ),
      on: z
        .object({
          id: z.string().describe("The id or the name of the other object"),
          point: z
            .number()
            .int()
            .nonnegative()
            .describe(
              "Its point: of a path as its points count; of a rectangle or a picture its corners from the top left clockwise; 0, the middle, of an ellipse",
            ),
        })
        .optional()
        .describe(
          "For the kind pin: the point of another object that holds it",
        ),
      offset: z
        .tuple([z.number(), z.number()])
        .optional()
        .describe(
          "For a pin on another object: how far right and down of its point the point stays, in mm",
        ),
      angle: z
        .number()
        .positive()
        .max(180)
        .optional()
        .describe("For the kind angle: the angle to the other side in degrees"),
    },
    readOnly: false,
    run: async (
      workspace,
      { id, from, kind, length, other, angle, axis, on, offset },
    ) => {
      if ((kind === "length" || kind === "distance") && length === undefined) {
        throw new DocumentError(`The kind ${kind} needs its length.`);
      }
      if (pairs(kind) && other === undefined) {
        throw new DocumentError(`A point ${kind} to another needs the other.`);
      }
      if (kind === "symmetric" && axis === undefined) {
        throw new DocumentError(
          "Symmetric points need the side of their axis.",
        );
      }
      if ((on || offset) && kind !== "pin") {
        throw new DocumentError("Only a pin stays on another object.");
      }
      if (kind === "angle" && angle === undefined) {
        throw new DocumentError("A side at an angle needs its angle.");
      }
      if (relates(kind) && other === undefined) {
        throw new DocumentError(`A side ${kind} to another needs the other.`);
      }
      const document = workspace.history.document;
      const path = objectId(document, id);
      const made = constrainEdit(
        document,
        path,
        {
          kind,
          from,
          ...(kind === "length" || kind === "distance" ? { length } : {}),
          ...(relates(kind) || pairs(kind) ? { other } : {}),
          ...(kind === "angle" ? { angle } : {}),
          ...(kind === "symmetric" ? { axis } : {}),
          ...(on
            ? { on: { id: objectId(document, on.id), point: on.point } }
            : {}),
          ...(on && offset ? { offset } : {}),
        } as never,
        await solverOf(),
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      // The step sets the constraints that the path keeps now.
      const set = (
        made.operations[0] as unknown as { patch: { constraints: unknown[] } }
      ).patch.constraints;
      // How much of the path its constraints leave free now, beside its place.
      // The step kept the path, whose data the document checked.
      const kept = workspace.history.document.objects[path] as Path;
      return {
        id: path,
        constraints: set.length,
        freedom: pathFreedom(
          parsePath(kept.d) as Draft[],
          pathConstraints(kept),
          await solverOf(),
        ),
      };
    },
  }),
  tool({
    name: "unconstrain_side",
    title: "Free a side of a path",
    description:
      "Takes the constraints of a kind, or all of them, off the side of a path that starts at its point `from`; the points stay where they are and move freely from then on. Returns how many constraints the path keeps.",
    input: {
      id: z.string().describe("The id or the name of a path"),
      from: z.number().int().nonnegative(),
      kind: z.enum(CONSTRAINT_KINDS).optional(),
    },
    readOnly: false,
    run: (workspace, { id, from, kind }) => {
      const document = workspace.history.document;
      const path = objectId(document, id);
      const made = unconstrainEdit(document, path, from, kind);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return {
        id: path,
        constraints:
          (
            made.operations[0] as unknown as {
              patch: { constraints?: unknown[] };
            }
          ).patch.constraints?.length ?? 0,
      };
    },
  }),
  tool({
    name: "render_preview",
    title: "Look at the canvas",
    description:
      "A picture of the artboard as the window draws it, at most `pixels` (768 unless given) on its longer side: the whole artboard, or of a drawing of several plates the whole plate that the window shows (show_plate), or a region of it in mm at that full size, such as 30 mm around a place that check_document names, or with zoom the box of the objects or groups of ids, which it shows alone. Look at details with a region or zoom, never by changing the artboard. Modes: drawing, as the canvas shows it; outline, each shape as the hairline of its outline in the colour of its process (cut red, score blue, engrave black, a picture grey, no process light grey), without fills, so that holes, openings of letters and white lines show as the laser follows them; material, over the photo of the bed; as-lasered, as it looks burnt into its material. A fill never makes a hole closed or open for the laser: look with outline. Ask for small pictures, and for detail only where it matters: a picture costs tokens by its pixels, about 800 at 768 and 1,500 from about 1,100 on, the most that a model takes, whatever the JPEG; a region of a few hundred pixels shows a detail for less. Returns the picture and what it shows.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects to show alone, or of their groups or layers",
        ),
      zoom: z
        .boolean()
        .optional()
        .describe(
          "Whether the picture shows only the box of what it shows, at its full size",
        ),
      region: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm("The height").positive(),
        })
        .optional()
        .describe("The part of the artboard to show, in mm"),
      mode: z
        .enum(PREVIEW_MODES)
        .optional()
        .describe("How the picture shows the drawing, drawing unless given"),
      pixels: z
        .number()
        .int()
        .min(128)
        .max(MAX_PREVIEW_PIXELS)
        .optional()
        .describe("The pixels of the longer side, 768 unless given"),
    },
    readOnly: true,
    run: async (workspace, { ids, zoom, region, mode, pixels }) => {
      if (!workspace.picture) {
        throw new DocumentError(
          "This takes the window of Promptline, which draws the canvas.",
        );
      }
      const document = workspace.history.document;
      const shown = ids ? withOnly(document, idsOf(document, ids)) : document;
      // Of several plates, the plate that the window shows, where the user looks, as
      // large as the working area of its machine.
      const plate = shownPlate(workspace);
      const { width, height } = plateArtboard(document, plate);
      const area =
        region ??
        (zoom
          ? contentBox(shown)
          : plate > 0
            ? {
                x: plateLeft(document, plate),
                y: plateTop(document, plate),
                width,
                height,
              }
            : null);
      const side = area
        ? Math.max(area.width, area.height)
        : Math.max(width, height);
      // The density that fits the longer side into the pixels of the picture.
      const dpi = Math.min(
        MAX_PREVIEW_DPI,
        ((pixels ?? PREVIEW_PIXELS) * 25.4) / side,
      );
      const bed = mode === "material";
      const picture = await workspace.picture(
        shown,
        dpi,
        mode === "as-lasered",
        {
          ...(area ? { region: area } : {}),
          ...(mode === "outline" ? { outline: true } : {}),
          ...(bed ? { bed } : {}),
          // A preview: its pictures at the size that it shows them, decoded off the
          // page, not whole, as an export takes them.
          shrunk: true,
        },
      );
      if (!(picture instanceof Uint8Array)) {
        throw new DocumentError(
          `The window drew no picture: ${whyNoPicture(picture.unavailable)}.`,
        );
      }
      const round = (value: number) => Math.round(value * 10) / 10;
      const what =
        area && !region && !zoom
          ? `Plate ${plate + 1} of ${width} × ${height} mm`
          : area
            ? `The region from ${round(area.x)}, ${round(area.y)} mm of ${round(area.width)} × ${round(area.height)} mm`
            : `The artboard of ${width} × ${height} mm`;
      const how =
        mode && mode !== "drawing"
          ? `, as ${mode}${bed && !document.bed?.photo ? " without a photo of the bed, which capture_bed takes" : ""}`
          : "";
      // As a smaller JPEG where one is, but as lasered, whose dots show as they are,
      // and as outlines, whose hairlines would lose their colour in a JPEG.
      const small =
        mode === "as-lasered" || mode === "outline"
          ? null
          : (workspace.compact?.(picture) ?? null);
      return {
        image: small?.image ?? picture,
        ...(small ? { type: small.type } : {}),
        text: `${what} at ${Math.round(dpi)} dpi, ${round(dpi / 25.4)} pixels per mm${ids ? `, only ${ids.join(", ")}` : ""}${how}.`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "spread_along_side",
    title: "Spread copies of an object along its side",
    description:
      "Spreads an object that follows a side (see follow_side) and copies of it evenly along that side, `count` in all, each at the middle of its share of the side, such as a row of holes along the edge of a panel; each copy follows the side as the object does, so that the row keeps its spacing when the side changes. Returns the ids of all of them, the object first.",
    input: {
      id: z
        .string()
        .describe("The id or the name of an object that follows a side"),
      count: z
        .number()
        .int()
        .min(2)
        .max(MAX_ALONG)
        .describe("How many along the side, the object included"),
    },
    readOnly: false,
    run: (workspace, { id, count }) => {
      const made = spreadEdit(
        workspace.history.document,
        objectId(workspace.history.document, id),
        count,
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return { ids: made.ids };
    },
  }),
  tool({
    name: "centre_on",
    title: "Keep an object on the centre of another",
    description:
      "Keeps the centre of an object on the centre of the box of another object, `dx` mm to the right and `dy` mm down from it (0 unless given), so that it moves with the other whenever that moves or changes its size, such as a text in the middle of a plaque or a hole in the middle of a panel; moving the object afterwards keeps its new distance. It takes the place of a side that the object follows. Without `on` it lets the object go. Returns where the centre is now, in mm.",
    input: {
      id: z.string().describe("The id or the name of the object that keeps"),
      on: z
        .string()
        .optional()
        .describe(
          "The id or the name of the other object; leave it out to let go",
        ),
      dx: mm("How far right of the other centre")
        .min(-MAX_CENTRE_DISTANCE)
        .max(MAX_CENTRE_DISTANCE)
        .optional(),
      dy: mm("How far below the other centre")
        .min(-MAX_CENTRE_DISTANCE)
        .max(MAX_CENTRE_DISTANCE)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, on, dx, dy }) => {
      const document = workspace.history.document;
      const object = objectId(document, id);
      if (on === undefined) {
        step(workspace, "Let an object go of a centre", [
          { type: "update-object", id: object, patch: { centres: undefined } },
        ]);
        return { id: object, at: null };
      }
      const centres = {
        id: objectId(document, on),
        ...(dx ? { dx } : {}),
        ...(dy ? { dy } : {}),
      };
      if (centres.id === object || !centrePoint(document, centres)) {
        throw new DocumentError("That is no other object with a centre.");
      }
      step(workspace, "Keep an object on the centre of another", [
        {
          type: "update-object",
          id: object,
          patch: { centres, follows: undefined },
        },
      ]);
      return {
        id: object,
        at: centrePoint(workspace.history.document, centres),
      };
    },
  }),
  tool({
    name: "text_radius_from",
    title: "Bend a text by the radius of another object",
    description:
      "Bends a text where it stands by the radius of another object, which it follows whenever that changes, in the same step: a circle by its radius, an ellipse by its middle radius, a path by the circle through its start, its middle and its end, such as a text whose arc matches the edge of a round coaster. `offset` mm more than that radius (as for a text outside the circle), and `down` to bend along the bottom of the circle. It takes the place of a curve that the text runs along. Without `from` the text keeps the radius it has, on its own. Returns the arc of the text, its radius in mm, below 0 for down.",
    input: {
      id: z.string().describe("The id or the name of the text"),
      from: z
        .string()
        .optional()
        .describe(
          "The id or the name of the circle, ellipse or path; leave it out to keep the radius",
        ),
      offset: mm("How much more the radius of the text is")
        .min(-1000)
        .max(1000)
        .optional(),
      down: z.boolean().optional(),
    },
    readOnly: false,
    run: (workspace, { id, from, offset, down }) => {
      const document = workspace.history.document;
      const text = objectId(document, id);
      const object = document.objects[text];
      if (object?.kind !== "text") {
        throw new DocumentError("That is no text.");
      }
      if (from === undefined) {
        step(workspace, "Keep the radius of a text as it is", [
          { type: "update-object", id: text, patch: { arcFrom: undefined } },
        ]);
        return { id: text, arc: object.arc ?? 0 };
      }
      const arcFrom = {
        id: objectId(document, from),
        ...(offset ? { offset } : {}),
        ...(down ? { down } : {}),
      };
      const arc = arcFrom.id === text ? null : takenArc(document, arcFrom);
      if (arc === null) {
        throw new DocumentError(
          "That is no other circle, ellipse or curved path whose radius, with the distance, is more than 0 mm.",
        );
      }
      // The history bends the text by it in the same step, in the font it knows.
      return then(fontFor(workspace, document, object.fontFamily), (font) => {
        const d = outlineOf(font, object.text, object.fontSize, {
          ...straightLayout(object),
          arc,
        });
        const box = object.along ? boxOf(object) : null;
        step(workspace, "Bend a text by the radius of another object", [
          {
            type: "update-object",
            id: text,
            patch: {
              arcFrom,
              along: undefined,
              arc,
              d,
              ...(box ? { transform: [1, 0, 0, 1, box.x, box.y] } : {}),
            },
          },
        ]);
        return { id: text, arc };
      });
    },
  }),
  tool({
    name: "text_along",
    title: "Run a text along a curve",
    description:
      "Runs a text along another path, rectangle or ellipse: its letters stand on it, the middle of the text at a share `at` of its length (0.5 unless given), `offset` mm above it, and with `flip` the other way round, as along the bottom of a circle so that it reads from the left. The text follows the curve whenever that changes, in the same step, and a move of the text slides it along. An ellipse runs clockwise from its right, a rectangle clockwise from its top left corner. Without `curve` the text goes back to a line of its own. Returns the box of the text, in mm.",
    input: {
      id: z.string().describe("The id or the name of the text"),
      curve: z
        .string()
        .optional()
        .describe(
          "The id or the name of the path, rectangle or ellipse; leave it out to let go",
        ),
      at: z.number().min(0).max(1).optional(),
      offset: mm("How far above the curve the letters stand")
        .min(-1000)
        .max(1000)
        .optional(),
      flip: z.boolean().optional(),
    },
    readOnly: false,
    run: (workspace, { id, curve, at, offset, flip }) => {
      const document = workspace.history.document;
      const text = objectId(document, id);
      const object = document.objects[text];
      if (object?.kind !== "text") {
        throw new DocumentError("That is no text.");
      }
      if (curve === undefined) {
        // Straight again, where it stands now, as a text of its own.
        return then(fontFor(workspace, document, object.fontFamily), (font) => {
          // A text along a curve has its outline, and so a box.
          const box = boxOf(object) as { x: number; y: number };
          const d = outlineOf(
            font,
            object.text,
            object.fontSize,
            straightLayout(object),
          );
          step(workspace, "Let a text go of its curve", [
            {
              type: "update-object",
              id: text,
              patch: {
                along: undefined,
                arc: undefined,
                d,
                transform: [1, 0, 0, 1, box.x, box.y],
              },
            },
          ]);
          return {
            id: text,
            box: boxOf(workspace.history.document.objects[text] as DrawObject),
          };
        });
      }
      const along = {
        id: objectId(document, curve),
        ...(at === undefined ? {} : { at }),
        ...(offset ? { offset } : {}),
        ...(flip ? { flip } : {}),
      };
      return then(fontFor(workspace, document, object.fontFamily), (font) => {
        const made = alongEdit(document, text, along, font);
        if (typeof made === "string") {
          throw new DocumentError(made);
        }
        step(workspace, made.label, made.operations);
        return {
          id: text,
          box: boxOf(workspace.history.document.objects[text] as DrawObject),
        };
      });
    },
  }),
  tool({
    name: "follow_side",
    title: "Keep an object on a side of a path",
    description:
      "Keeps the centre of an object on a point of a side of a path, a rectangle or an ellipse, the side from its point `side` to the next (a rectangle's sides count clockwise from its top: 0 top, 1 right, 2 bottom, 3 left; an ellipse has one, 0, its way round clockwise from its right, where `at` is the share of the turn), at a share `at` of its length (0.5, the middle, unless given) and `offset` mm across it (to the right of the way from the point where it starts, as the screen shows it: inside a path drawn clockwise, as rectangles and boxes are), so that it moves with the side whenever the path changes, such as a hole that stays at the middle of a side of a panel; with `turn` it also turns with the side, at that angle to it, such as a slot that stays across the edge; moving the object afterwards slides it along its side to the nearest place, at the distance across where it was put, and turning it keeps its new angle to the side; without `path` it lets the object go. Points count from 0 over all the parts of the path, as for constrain_side. Returns where the centre is now, in mm.",
    input: {
      id: z.string().describe("The id or the name of the object that follows"),
      path: z
        .string()
        .optional()
        .describe(
          "The id or the name of the path, rectangle or ellipse; leave it out to let go",
        ),
      side: z.number().int().nonnegative().optional(),
      at: z.number().min(0).max(1).optional(),
      offset: mm(
        "How far from the side across it, inside a path drawn clockwise where positive",
      )
        .min(-MAX_FOLLOW_OFFSET)
        .max(MAX_FOLLOW_OFFSET)
        .optional(),
      turn: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe(
          "The angle in degrees between the object and the way of the side, which it keeps when the side turns; 0 lays its width along the side. Leave it out to keep its own angle",
        ),
    },
    readOnly: false,
    run: (workspace, { id, path, side, at, offset, turn }) => {
      const document = workspace.history.document;
      const object = objectId(document, id);
      if (path === undefined) {
        step(workspace, "Let an object go of its side", [
          { type: "update-object", id: object, patch: { follows: undefined } },
        ]);
        return { id: object, at: null };
      }
      const follows = {
        id: objectId(document, path),
        side: side ?? 0,
        at: at ?? 0.5,
        ...(offset ? { offset } : {}),
        ...(turn === undefined ? {} : { turn }),
      };
      if (follows.id === object || !followPoint(document, follows)) {
        throw new DocumentError("That point starts no side of another path.");
      }
      // The history moves the object onto the side in the same step.
      step(workspace, "Keep an object on a side", [
        {
          type: "update-object",
          id: object,
          patch: { follows, centres: undefined },
        },
      ]);
      return {
        id: object,
        at: followPoint(workspace.history.document, follows),
      };
    },
  }),
  tool({
    name: "join_paths",
    title: "Join paths",
    description:
      "Joins the paths named by ids or names whose ends meet, either way round, into one path, and closes a path whose end meets its start, such as the single lines and arcs of a DXF drawing, so that the laser cuts one outline and a fill or a contour takes it. Ends within the tolerance count as one point. Returns the id of the path.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      tolerance: mm(
        "How near two ends lie that they count as one, 0.05 unless given",
      )
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { ids, tolerance }) => {
      const document = workspace.history.document;
      const made = joinEdit(document, idsOf(document, ids), tolerance);
      if (!made) {
        throw new DocumentError(
          "Nothing would change: no ends of these paths meet, or none is a path.",
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { id: made.id };
    },
  }),
  tool({
    name: "smooth_path",
    title: "Smooth paths",
    description:
      "Makes paths smooth for the laser, named by ids or names or by their groups, such as a trace of a picture of few pixels: the steps of the pixels and jagged lines of few points become smooth curves, true arcs and circles within a tolerance in mm, while real corners stay corners. A part whose smooth line would stray farther than the tolerance anywhere, or that is smaller than four tolerances, stays as it is, so that no pattern is lost, and no part goes. Without a tolerance, it takes three quarters of the length of the steps it finds, at most 1 mm, else 0.1 mm. One step. Returns the tolerance, how many parts it made smooth and kept as they were, the points before and after, and the steps of stairs before and after, 0 when none is left.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of paths or of their groups"),
      tolerance: mm(
        "How far the smooth line may stray from the path at most; from its steps unless given",
      )
        .min(SMOOTH_LIMITS[0])
        .max(SMOOTH_LIMITS[1])
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, tolerance }) => {
      const made = await madeFor(workspace, (document) => {
        const named = idsOf(document, ids);
        return (workspace.work ?? inlineWork).run("smooth", {
          document: leanDocument(withOnly(document, named)),
          ids: named,
          tolerance,
        });
      });
      if (!made) {
        throw new DocumentError(
          `None of ${ids.join(", ")} is a path; only paths are smoothed.`,
        );
      }
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      return {
        changed: made.operations.length > 0,
        tolerance: made.tolerance,
        ...made.done,
      };
    },
  }),
  tool({
    name: "normalize_paths",
    title: "Clean up paths",
    description:
      "Cleans up paths for the laser, such as those of an imported SVG or DXF, named by ids or names or by their groups, else all paths of the drawing: turns the parts of each path so that a part inside another is a hole, as the rule of even and odd fills it (for a drawing that shows black where it has holes); joins open parts whose ends meet; and takes away lines that lie on other lines of the same process, which the laser would cut twice, an engraved or printed area only where another is the same: a part that others cover along its whole length, such as an outline drawn twice or a short line on a long one, and the stretches of an open line that run along another. Lines that only cross or touch stay. A path left without a line goes. With check, it changes nothing and says what it would do. Returns how many parts it turned and joined, how many duplicate lines and overlapping stretches it took away, the ids of the paths that went, and left: how many lines still lie on others after it, which is 0 when it is done (with check, how many lie on others now).",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of paths or of their groups; all paths unless given",
        ),
      tolerance: mm(
        "How near two lines lie that they count as one, 0.05 unless given",
      )
        .positive()
        .max(5)
        .optional(),
      check: z
        .boolean()
        .optional()
        .describe("Whether it only says what it would do, false unless given"),
    },
    readOnly: false,
    run: async (workspace, { ids, tolerance, check }) => {
      const work = workspace.work ?? inlineWork;
      const asked = (document: Document) => ({
        document: leanDocument(document),
        ids: ids && idsOf(document, ids),
        tolerance,
      });
      if (check) {
        const found = await work.run(
          "pathTrouble",
          asked(workspace.history.document),
        );
        return {
          changed: false,
          ...found,
          left: found.duplicates + found.overlaps,
        };
      }
      const { made, named } = await madeFor(workspace, async (document) => {
        const ask = asked(document);
        return { made: await work.run("normalize", ask), named: ask.ids };
      });
      if (!made) {
        return {
          changed: false,
          turned: 0,
          joined: 0,
          duplicates: 0,
          overlaps: 0,
          removed: [],
          left: 0,
        };
      }
      step(workspace, made.label, made.operations);
      // Looked at again right after, so that the chat knows no line lies on another.
      const after = workspace.history.document;
      const left = await work.run("pathTrouble", {
        document: leanDocument(after),
        ids: named?.filter((id) => after.objects[id]),
        tolerance,
      });
      return {
        changed: true,
        ...made.done,
        removed: made.removed,
        left: left.duplicates + left.overlaps,
      };
    },
  }),
  tool({
    name: "round_corners",
    title: "Round corners",
    description:
      "Rounds the sharp corners of the paths named by ids or names, where two straight sides meet, by a radius in mm, as arcs; a radius that the sides can't hold shrinks to fit, and corners at curves and the ends of open paths stay. A polygon or a star becomes a plain path. Returns the ids that changed.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      radius: mm("The radius of the corners").positive(),
    },
    readOnly: false,
    run: (workspace, { ids, radius }) => {
      const document = workspace.history.document;
      const made = roundEdit(document, idsOf(document, ids), radius);
      if (!made) {
        throw new DocumentError(
          "Nothing would change: none of these is a path with a sharp corner.",
        );
      }
      step(workspace, made.label, made.operations);
      return {
        changed: made.operations.map(
          (operation) => (operation as { id: string }).id,
        ),
      };
    },
  }),
  tool({
    name: "break_apart",
    title: "Break apart",
    description:
      "Breaks each path or text named by ids or names that has several parts (subpaths, as a compound path has them) into one path for each part, in its place, such as the letters of a text or the pieces of a traced picture; a part inside another, as the hole of an O, stays with it, unless holes is true, which makes each hole a path of its own too. Returns the ids of the pieces.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      holes: z
        .boolean()
        .optional()
        .describe(
          "Whether each hole becomes a path of its own too, rather than staying with the part around it",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, holes }) => {
      const document = workspace.history.document;
      const made = breakApartEdit(document, idsOf(document, ids), holes);
      if (!made) {
        throw new DocumentError(
          `Nothing would change: none of these has several parts${holes ? "" : " beside each other; with holes true, each hole becomes a path of its own"}.`,
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return listedIds("ids", made.ids);
    },
  }),
  tool({
    name: "fill_holes",
    title: "Fill holes",
    description:
      "Fills the holes of paths and texts named by ids or names, or by a group: takes away the parts that lie inside another part, such as the inside of an outlined star, the opening of a ring or the counter of an O, so that the shape is solid there; what lies inside a hole goes with it. All holes, or only the hole around each point of at, or those smaller than an area in mm² (below). A text becomes a path. Returns the ids of the paths and how many holes were filled.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      at: z
        .array(z.object({ x: mm("Across"), y: mm("Down") }))
        .min(1)
        .optional()
        .describe(
          "Points on the artboard in mm: fills the smallest hole around each",
        ),
      below: z
        .number()
        .positive()
        .optional()
        .describe(
          "An area in mm² on the artboard: fills the holes that enclose less",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, at, below }) => {
      const document = workspace.history.document;
      const parts = idsOf(document, ids);
      const pick = { at: at?.map(({ x, y }) => [x, y] as const), below };
      const made = fillHolesEdit(document, parts, pick);
      if (!made) {
        throw new DocumentError(
          missedParts(partAreas(document, parts, true), true, pick),
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { ids: made.ids, filled: made.parts };
    },
  }),
  tool({
    name: "remove_subpaths",
    title: "Remove parts of paths",
    description:
      "Removes parts (subpaths) of paths and texts named by ids or names, or by a group: the part at each point of at (the smallest closed part around it, else an open line within 1 mm), and the closed parts smaller than an area in mm² (below), holes or not, such as the specks that a traced picture leaves; what lies inside a part goes with it. A path of which nothing is left goes; a text becomes a path. Returns the ids of the paths left and how many parts went.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      at: z
        .array(z.object({ x: mm("Across"), y: mm("Down") }))
        .min(1)
        .optional()
        .describe("Points on the artboard in mm: removes the part at each"),
      below: z
        .number()
        .positive()
        .optional()
        .describe(
          "An area in mm² on the artboard: removes the closed parts that enclose less",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, at, below }) => {
      if (at === undefined && below === undefined) {
        throw new DocumentError(
          "Say which parts go: points (at), an area (below), or both.",
        );
      }
      const document = workspace.history.document;
      const parts = idsOf(document, ids);
      const pick = { at: at?.map(({ x, y }) => [x, y] as const), below };
      const made = removeSubpathsEdit(document, parts, pick);
      if (!made) {
        throw new DocumentError(
          missedParts(partAreas(document, parts), false, pick),
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { ids: made.ids, removed: made.parts };
    },
  }),
  tool({
    name: "combine_shapes",
    title: "Combine shapes",
    description:
      "Combines two shapes or more, named by ids or names, into one path: union, subtract (the shapes above from the bottom one), intersect or exclude. The path is the bottom shape changed: it keeps its id, name, group, place, layer, style and process, so that what named it before still finds it; a group that only the other shapes were in goes with them. Many detailed shapes, such as the outline of a plane, take the window up to minutes, which the user watches on the canvas: give them all in one call and wait for its answer. Returns its id and its box in mm.",
    input: {
      ids: z.array(z.string()).min(2).describe(GROUPED),
      op: z.enum(["union", "subtract", "intersect", "exclude"]),
    },
    readOnly: false,
    run: (workspace, { ids, op }) =>
      geometryStep(workspace, { kind: "combine", ids, op }),
  }),
  tool({
    name: "add_contour",
    title: "Add a contour at a distance",
    description: `Adds the contour at a distance around each shape, named by ids or names, right above it, without a fill, with round corners: outside for a positive distance, such as the cut line around a sticker, inside for a negative one. A picture's contour follows what it shows. ${HOLES} Returns the ids of the contours and the box of them all in mm, and with holes true how many holes the contours have.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      distance: z
        .number()
        .describe(
          "The distance in mm: outside where positive, inside where negative",
        ),
      holes: holesInput,
    },
    readOnly: false,
    run: async (workspace, { ids, distance, holes }) => {
      const made = await geometryStep(workspace, {
        kind: "contour",
        ids,
        distance,
        ...(holes === undefined ? {} : { holes }),
      });
      return holes === true
        ? {
            ...made,
            holes: partAreas(workspace.history.document, made.added, true)
              .length,
          }
        : made;
    },
  }),
  tool({
    name: "trace_picture",
    title: "Trace a picture",
    description:
      "Traces a picture (PNG or JPEG), named by its id or name, into a drawing of its dark shapes: the pixels below a threshold of grey become filled paths with their holes, right above the picture, at 10 dots per mm, specks left out, to cut or engrave as vectors. With colors, it traces the picture in at most that many colours instead, one filled path of each colour but the paper, white or as a photo shows it, for a color cutter or for engraving each colour as its own layer; the soft edges between two colours belong to them, not to a colour of their own. Returns the id of the drawing, and the ids of all for colours.",
    input: {
      id: z.string(),
      threshold: z.number().min(0).max(255).optional().describe(DARK_BELOW),
      specks: SPECKS,
      colors: z
        .number()
        .int()
        .min(MIN_TRACE_COLORS)
        .max(MAX_TRACE_COLORS)
        .optional()
        .describe(
          "Trace in at most this many colours instead of the dark shapes",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, threshold, specks, colors }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is traced.`,
        );
      }
      const { added } = await geometryStep(
        workspace,
        {
          kind: "trace",
          ids: [picture.id],
          threshold: threshold ?? null,
          ...(specks === undefined ? {} : { speck: specks }),
          ...(colors ? { colors } : {}),
        },
        colors
          ? `Nothing in ${picture.name} shows but white paper to trace.`
          : `Nothing in ${picture.name} is dark enough to trace; try a higher threshold.`,
      );
      const warning = await stairsWarning(workspace, picture, added);
      return {
        ...(colors ? { id: added[0], ids: added } : { id: added[0] }),
        ...(warning ? { warning } : {}),
      };
    },
  }),
  tool({
    name: "make_layered_picture",
    title: "Make a layered picture",
    description:
      "Makes a picture, named by its id or name, into a layered picture (Schichtbild): sheets of plywood to cut and stack, the lowest a full plate, each higher one cutting away more of what is dark, so that the dark parts lie deep and the light ones stand high. Each sheet is one outline to cut in a common frame, grouped with its number, engraved small in a corner of the frame; the sheets lie side by side below the picture, in rows across the artboard, and the picture stays. The layers come from even steps of brightness (levels) or from the picture's own tones (tones), as trace_picture finds colours. Needs the window. Returns the ids of the sheets' groups, from the bottom up.",
    input: {
      id: z.string(),
      layers: z
        .number()
        .int()
        .min(LAYERED_LIMITS.count[0])
        .max(LAYERED_LIMITS.count[1])
        .optional()
        .describe(`How many sheets, ${LAYERED_DEFAULTS.count} unless given`),
      mode: z
        .enum(LAYERED_MODES)
        .optional()
        .describe(
          "levels: even steps of brightness, unless given; tones: the picture's own tones",
        ),
      frame: mm("How wide the frame around the picture is on each sheet")
        .min(LAYERED_LIMITS.frame[0])
        .max(LAYERED_LIMITS.frame[1])
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { id, layers, mode, frame }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture makes layers.`,
        );
      }
      const { added } = await geometryStep(
        workspace,
        {
          kind: "layered",
          ids: [picture.id],
          count: layers ?? LAYERED_DEFAULTS.count,
          mode: mode ?? LAYERED_DEFAULTS.mode,
          frame: frame ?? LAYERED_DEFAULTS.frame,
        },
        `${picture.name} has one tone only, which makes no layers.`,
      );
      // Each sheet is a group of its outline and its number.
      const after = workspace.history.document;
      return {
        ids: [
          ...new Set(
            added.map((each) => (after.objects[each] as DrawObject).group),
          ),
        ],
      };
    },
  }),
  tool({
    name: "make_inlay",
    title: "Make an inlay",
    description:
      "Makes an inlay (Intarsie) of shapes, named by their ids or names or by groups: each shape becomes a pocket cut out of the base plate where it lay, and an insert of a second material that fills it. The kerf of each material, from the library unless given, is made up for in the outlines themselves: each pocket is cut half the base's kerf inside its shape, each insert half the insert's kerf outside, so that both come out at the size of the shape; the export doesn't make up for it again. fit makes each insert smaller on each side for a loose fit, or larger for a tight one. A laser can't cut a pocket's corner sharper than its beam: where a shape has a tip that its pocket would round off (deeper than 0.05 mm), round, true unless given, rounds that shape by the radius of the beam first, the pocket and the insert alike. Each pocket and its insert are a group, and with two shapes or more, numbers, true unless given, engraves a small number beside each pocket and on its insert. The pockets cut on a layer Base plate with the base's values, the inserts on a layer Insert with the insert's values, on a new plate after the last, as they are of the other material; the numbers on layers that engrave. The shapes go. With nest, true unless given, the inserts nest onto their plate, beside the app, which shows each layout as it tries it; Escape ends the nesting and keeps the inlay. All of it is one step that undo takes back. Not while the drawing has variants. Needs the window. Returns the groups of the pockets and of the inserts, numbered alike, the plate of the inserts counted from 1, how many plates the drawing takes, the kerfs and the fit in mm, the sharp corners (how many, the deepest in mm, and whether they were rounded), the shapes of which nothing was left, and the nesting (how many inserts no plate took), or stopped where Escape ended it.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      insert: z
        .string()
        .describe(
          "The id of the material of the inserts, as list_materials names it",
        ),
      base: z
        .string()
        .optional()
        .describe(
          "The id of the material of the base plate; the drawing's material unless given",
        ),
      baseKerf: mm("The kerf of the base plate, in place of its material's")
        .min(0)
        .max(MAX_KERF)
        .optional(),
      insertKerf: mm("The kerf of the inserts, in place of their material's")
        .min(0)
        .max(MAX_KERF)
        .optional(),
      fit: mm(
        "How much smaller each insert is on each side: loose above 0, tight below; 0 unless given",
      )
        .min(-MAX_FIT)
        .max(MAX_FIT)
        .optional(),
      round: z
        .boolean()
        .optional()
        .describe(
          "Whether shapes with corners too sharp for their pockets are rounded by the radius of the beam; true unless given",
        ),
      numbers: z
        .boolean()
        .optional()
        .describe(
          "Whether each pocket and its insert get an engraved number; true unless given",
        ),
      nest: z
        .boolean()
        .optional()
        .describe(
          "Whether the inserts nest onto their plate; true unless given, false leaves them where their shapes lay",
        ),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const shapes = inlayShapes(document, idsOf(document, input.ids));
      const refused = inlayRefusal(document, shapes);
      if (refused) {
        throw new DocumentError(INLAY_REFUSED[refused]);
      }
      const base = materialFor(workspace, input.base);
      const insert = materialById(workspace, input.insert);
      for (const material of [base, insert]) {
        if (!material.laser.cut) {
          throw new DocumentError(
            `${material.name.en} isn't cut by the laser, so it makes no inlay: list_materials names those that are.`,
          );
        }
      }
      const inlay: Inlay = {
        base: inlaySide(base, "en", input.baseKerf, modulesHere(workspace)),
        insert: inlaySide(
          insert,
          "en",
          input.insertKerf,
          modulesHere(workspace),
        ),
        fit: input.fit ?? INLAY_DEFAULTS.fit,
        round: input.round ?? INLAY_DEFAULTS.round,
        numbers: input.numbers ?? INLAY_DEFAULTS.numbers,
      };
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which computes the geometry.",
        );
      }
      const answer = await workspace.geometry(
        { kind: "inlay", ids: shapes, inlay },
        document,
      );
      stillAsRead(workspace, document, shapes);
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The geometry can't be computed: ${answer.unavailable}.`,
        );
      }
      if (!answer) {
        throw new DocumentError(INLAY_REFUSED.thin);
      }
      const outcome = await inlayShown(
        nestingOf(workspace),
        workspace.history,
        answer,
        (look) => workspace.progress?.(look),
        (label, operations) => step(workspace, label, operations),
        input.nest ?? true,
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The inlay ended before its result, as the drawing changed meanwhile, so nothing changed; make it again if the user still wants it.",
        );
      }
      const groups = answer.operations.flatMap((operation) =>
        operation.type === "add-group" && operation.group.inlay
          ? [{ id: operation.group.id, part: operation.group.inlay.part }]
          : [],
      );
      const gone = new Set(
        answer.operations.flatMap((operation) =>
          operation.type === "remove-object" ? [operation.id] : [],
        ),
      );
      const corners = inlayCorners(document, shapes, inlay);
      const { nested } = outcome;
      return {
        pockets: groups
          .filter((each) => each.part === "pocket")
          .map((each) => each.id),
        inserts: groups
          .filter((each) => each.part === "insert")
          .map((each) => each.id),
        plate: platesOf(document) + 1,
        plates: platesOf(workspace.history.document),
        kerf: { base: inlay.base.kerf, insert: inlay.insert.kerf },
        fit: inlay.fit,
        corners: {
          count: corners.count,
          deepest: corners.deepest,
          rounded: inlay.round && corners.count > 0,
        },
        skipped: shapes.filter((id) => !gone.has(id)),
        nested:
          nested === "stopped" || nested === null
            ? nested
            : { left: nested.left },
      };
    },
  }),
  tool({
    name: "crop_picture",
    title: "Crop a picture",
    description:
      "Cuts a picture, named by its id or name, to a part of it: x, y from its top left corner, and the width and the height of the part, all in mm of the picture as get_document gives its size; the part stays where it was on the artboard. An engraved picture is engraved again from the part. Returns the id.",
    input: {
      id: z.string(),
      x: mm("From the left edge of the picture").nonnegative(),
      y: mm("From the top edge of the picture").nonnegative(),
      width: mm("The width of the part").positive(),
      height: mm("The height of the part").positive(),
    },
    readOnly: false,
    run: async (workspace, { id, ...area }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is cropped.`,
        );
      }
      const part = withinPicture(picture, area);
      if (!part) {
        throw new DocumentError(
          `The part leaves less than 0.5 mm of ${picture.name}, which is ${picture.width} × ${picture.height} mm.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "crop", ids: [picture.id], area: part },
        `${picture.name} couldn't be cropped.`,
      );
      return { id: picture.id };
    },
  }),
  tool({
    name: "remove_background",
    title: "Remove a background",
    description: `Makes the background of a picture, named by its id or name, clear, here on the computer, without the picture model, its quota or an upload. method auto, the default, clears a plain background at once and has ISNet cut the subject of any other out, as of a photo; plain clears only the colour of its edge; subject has ISNet cut the subject out whatever the background, such as a product on a white table with its shadow, or a person before a wall. A picture whose background is clear already, as cut_out_object or ISNet left it, keeps it whatever the method: nothing is cut out again, and no step is made. A plain background is the colour that most of its edge shares, white, near-uniform or any other, and everything of that colour within a tolerance that the edge reaches, from the edges inwards, so that the inside of a letter of that colour stays; the pixels along the line between them partly clear, so that the edge stays smooth. ISNet downloads once (${ISNET_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then takes a second on the graphics card or some on the processor, and keeps the edge of the subject soft. upscale makes a picture of few pixels up to four times larger first, smoothly. An engraved picture is engraved again. One step. Only where ISNet can't come, or the user asks for it, generate_pictures frees the subject with the picture model. Returns the id.`,
    input: {
      id: z.string(),
      tolerance: z
        .number()
        .min(BACKGROUND_LIMITS[0])
        .max(BACKGROUND_LIMITS[1])
        .optional()
        .describe(
          `How far a colour may lie from that of the background, as a share of the whole range; ${BACKGROUND_TOLERANCE} unless given`,
        ),
      upscale: z
        .number()
        .int()
        .min(1)
        .max(MOST_UPSCALE)
        .optional()
        .describe(
          "How many times larger the picture is made first; 1 unless given",
        ),
      method: z
        .enum(BACKGROUND_METHODS)
        .optional()
        .describe(
          "auto (the default): a plain background cleared, the subject of any other cut out by ISNet; plain: only the colour of the edge; subject: ISNet cuts the subject out",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, tolerance, upscale, method }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture has a background to remove.`,
        );
      }
      await geometryStep(
        workspace,
        {
          kind: "background",
          ids: [picture.id],
          tolerance: tolerance ?? BACKGROUND_TOLERANCE,
          upscale: upscale ?? 1,
          method: method ?? "auto",
        },
        method === "plain"
          ? `${picture.name} has no plain background to remove: its edge shows no one colour, or it is clear already; method subject has ISNet cut its subject out.`
          : `${picture.name} couldn't be read, so nothing of it was cut out.`,
      );
      return { id: picture.id };
    },
  }),
  tool({
    name: "cut_out_object",
    title: "Cut out the object at a point",
    description: `Cuts out the object at a point of a picture, named by its id or name, here on the computer, without the picture model, its quota or an upload: SAM (Segment Anything, as SlimSAM) finds the object at the point and makes the rest of the picture clear, so that one of several things on a photo stays, such as one cup of a table, one person of a group, or one flower of a bunch, where remove_background would keep them all. x and y are the point in mm on the artboard, as get_document gives positions: on the middle of the object, not its edge. part takes the whole object (the default), a part of it, or a detail, as SAM sees three sizes of what lies there. SAM downloads once (${SAM_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then sees the picture in a few seconds. An engraved picture is engraved again. One step; the user's right click on a selected picture offers the same, Cut Out the Object Here. Returns the id.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      x: mm("The point across, on the artboard"),
      y: mm("The point down, on the artboard"),
      part: z
        .enum(SAM_PARTS)
        .optional()
        .describe(
          "whole (the default), part or detail of what lies at the point",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, x, y, part }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only an object of a picture is cut out.`,
        );
      }
      const point = pointOnPicture(picture, [x, y]);
      if (!point) {
        throw new DocumentError(
          `The point ${x}, ${y} mm lies outside ${picture.name}: give a point on the object, within the picture.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "object", ids: [picture.id], point, part: part ?? "whole" },
        `${picture.name} couldn't be read, so nothing of it was cut out.`,
      );
      return { id: picture.id };
    },
  }),
  tool({
    name: "draw_as_lines",
    title: "Draw a picture as lines",
    description: `Draws a picture, named by its id or name, again as clean black lines on white, in its place, here on the computer, without the picture model, its quota or an upload: the contours and the main lines of what it shows, as an artist draws them, by Informative Drawings, a model of line drawings, as for engraving a photo as a drawing, a colouring page, or before vectorize_picture with mode centerline. Its model downloads once (${LINES_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then takes a moment on the graphics card or some seconds on the processor. A picture with its background cleared first, as by remove_background, gives lines of its subject alone. An engraved picture is engraved again. One step. Only where the model can't come, or the user asks for a drawing in another style, generate_pictures draws it with the picture model. Returns the id.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
    },
    readOnly: false,
    run: async (workspace, { id }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is drawn as lines.`,
        );
      }
      await geometryStep(
        workspace,
        { kind: "lines", ids: [picture.id] },
        `${picture.name} couldn't be read, so it wasn't drawn as lines.`,
      );
      return { id: picture.id };
    },
  }),
  tool({
    name: "read_text",
    title: "Read the text of a picture",
    description: `Reads the text of a picture, named by its id or name, here on the computer by Tesseract, without the picture model, its quota or an upload: each line, in German or English, with how sure Tesseract is of it from 0 to 100 and its box in mm on the canvas, such as of a photo of a sign, a scanned label or a sketch with words. Read a text so rather than by looking at the picture: it costs nothing and gives where each line lies. Its language data download once (${TEXT_MEGABYTES} MB) at its first use, as the bar above the canvas shows, then it takes a few seconds. place writes each line that it is sure of (${SURE_ENOUGH} or more) as a text in its place, its letters as large as fill the line's box, on the picture's layer right above it, in a font (Inter unless given), as one step; the picture stays, so that the texts can be checked against it, and hidden or removed after. Printed letters read well, handwriting and letters along a curve badly. Returns the text, its lines, and with place the ids of the texts written.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      place: z
        .boolean()
        .optional()
        .describe(
          "Whether each line that Tesseract is sure of is written as a text in its place; false unless given",
        ),
      fontFamily,
    },
    readOnly: false,
    run: (workspace, args) => readPictureText(workspace, args),
  }),
  tool({
    name: "make_depth_map",
    title: "Make a depth map",
    description:
      'Makes a depth map of a picture, named by its id or name, for relief engraving in greys: a new picture in grey of how near each point is, near white and far black, so that the laser burns the far parts deepest; as large as the picture and in its place, right above it, engraved in grey and selected; the picture stays, no longer engraved. One step. method local, the default, estimates it here on the computer with Depth Anything V2 Small, which downloads once (27 MB) at the first depth map, then takes seconds. method picture-model has the picture model draw it instead, the one that generate_pictures uses ("über Claude" or "über Codex" means this): only where the user asks for it or is unhappy with the local one; it runs in the background for a minute or two and answers with a job at once (wait_for_pictures waits for it), then the depth map follows. Named a depth map, the call makes it again from its picture, in its place, such as with the picture model after a local one. invert makes near black and far white. Contrast, gamma and the lines per mm come from engrave_picture afterwards. Returns the id of the depth map, or the job.',
    input: {
      id: z.string(),
      method: z
        .enum(DEPTH_METHODS)
        .optional()
        .describe(
          "local here on the computer, the default; picture-model with the picture model of the chat, where the user asks for it",
        ),
      invert: z
        .boolean()
        .optional()
        .describe(
          "Near black and far white; false unless given, or as the depth map named was",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, method, invert }) => {
      try {
        return await makeDepthMap(
          workspace,
          { id: objectId(workspace.history.document, id), method, invert },
          (label, operations) => step(workspace, label, operations),
        );
      } catch (error) {
        // Stopped by the user, who needs no word on why there is no depth map.
        if (whyEnded(workspace)) {
          workspace.showDepth?.(null);
        }
        throw error;
      }
    },
  }),
  tool({
    name: "upscale_picture",
    title: "Make a picture larger and sharp",
    description:
      "Makes a picture of the drawing, named by its id or name, larger and sharp, for a part that is larger than its pixels allow, as check_document or the inspector says of a picture that is too coarse: here on the computer with Real-ESRGAN, which downloads once (2.5 MB) at the first call and then takes about four minutes for a picture of 1024 × 1024, tile by tile, as the bar above the canvas shows; where it can't download, by Lanczos, which makes up no detail. The picture keeps its size in mm and is engraved again where it was engraved. One step. factor 2 to 4; as much as its size needs unless given. A picture that keeps 500 pixels per inch, as a generated one does, is refused: it is sharp already; bring_picture_to_500_ppi keeps a photo so, which suits engraving better than a factor. Returns the id, the factor and the method, model or local, with why where it is local.",
    input: {
      id: z.string(),
      factor: z
        .number()
        .int()
        .min(2)
        .max(4)
        .optional()
        .describe(
          "How many times larger; as much as its size needs unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { id, factor }) =>
      upscalePicture(
        workspace,
        { id: objectId(workspace.history.document, id), factor },
        (label, operations) => {
          step(workspace, label, operations);
        },
      ),
  }),
  tool({
    name: "bring_picture_to_500_ppi",
    title: "Bring a picture to 500 PPI",
    description:
      "Keeps a picture of the drawing, named by its id or name, at 500 pixels per inch of its size from now on, as a generated picture is from the start, so that the same engraving settings give the same result at every size: its pixels as they are now, before an engraving, become what it is made from, and Promptline makes it again from them whenever its size changes. For a photo or a scan that the user placed, which keeps its own pixels otherwise, as the inspector's Bring to 500 PPI does; only where the user asks. In the background, as the bar above the canvas shows: Lanczos makes it 500 PPI in a moment, and where it grew, Real-ESRGAN makes it sharp after; an export waits for the first. One step, none for a picture that keeps 500 PPI already. Returns the id, its pixels per inch now, whether it keeps 500, and its state: making while it is being brought to 500 PPI, sharpening while the model makes it sharp.",
    input: { id: z.string() },
    readOnly: false,
    run: (workspace, { id }) => {
      const document = workspace.history.document;
      const found = objectId(document, id);
      const edit = keepAtPpiEdit(document, found);
      if (!edit && document.objects[found]?.kind !== "image") {
        throw new DocumentError(
          `${(document.objects[found] as DrawObject).name} is no picture: name a picture of the drawing by its id or name.`,
        );
      }
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const picture = workspace.history.document.objects[found] as Picture;
      const state = workspace.ppi?.state(found) ?? null;
      return {
        id: found,
        ppi: picturePpi(picture).now,
        kept: true,
        ...(state ? { state } : {}),
      };
    },
  }),
  tool({
    name: "generate_pictures",
    title: "Generate pictures",
    description:
      "Makes new pictures with the picture model that the user chose under the chat: the image generation of Codex, which the user's ChatGPT subscription runs, the OpenAI API, Nano Banana 3 or Nano Banana Pro of Google, or these through OpenRouter with GPT Image 2.6, whose pictures cost the user's own money by a key or a sign-in of their own, as the answer's estimate in US dollars says where the provider prices a picture; the chat shows what each job costs, and refuses a job once the user's monthly budget of pictures is reached. Up to 4 different ones of what the prompt describes, or new ones from pictures given, such as one with its background removed, in another style (a cartoon, a line drawing) or prepared for engraving. from names pictures of the drawing by their ids or names, or pictures of the chat by their paths: those that the user sent, that generate_pictures made, and those that your tools showed you, such as render_preview and show_3d, which they keep as files of the chat and name. from may also name one part of list_parts, or a closed shape or group, by its id or name, for a picture made for that part, such as a realistic texture of metal or wood on the side of a plane: Promptline draws the part and what lies on it as the picture to start from, framed with a margin, and the new pictures then lie exactly over the part with put_picture_on_part, which cuts them to its outline; never place such a picture with add_picture. It takes a minute or two, in the background: it answers at once with a job, so that the turn may end and the chat goes on; the chat shows how long it runs, then the pictures as a slideshow, where the user chooses one with Use This One, which comes to you as the user's next message, with the file. A motif of others, such as a character of a game or a film or a logo, the user decides on: say in one sentence that it suits private use only, then make it as asked; the picture model may refuse it by its own rules, which the job then says. Of several, never choose one yourself unless the user told you to. Placed on the drawing, a generated picture keeps exactly 500 pixels per inch of its size, so that the same engraving settings give the same result at every size: Promptline brings it there in the background, by Lanczos in a moment and, where it grew, sharp by Real-ESRGAN after, and again from the picture as it came whenever its size changes; never upscale it. To see them in this turn, call wait_for_pictures with the job; place one with add_picture, or put it in place of a picture of the drawing with replace_picture, only where the user asked so or chose it. Given place, where the user asked for the picture on the drawing, a placeholder holds that place until the first picture takes it, as wide and in its proportions. The drafts are made side by side and each shows in the slideshow as soon as it is there; cancel_pictures stops a job. format asks for square, landscape (1536×1024) or portrait (1024×1536); without it, the pictures take the proportions of place with its height, of the part, or of the one picture of the drawing that they start from, else square. transparent asks for the motif alone on a clear background, for stickers, prints of the O1 and engravings without a background; Promptline checks that it really is clear and removes a plain background itself where not. style takes a style of the list for the laser, whose words Promptline adds, worded for the material and the module: line (a line drawing), woodcut, stipple, grey (high-contrast greyscale), relief (for depth engraving) or photo (prepared for engraving); none leaves out the one that the user chose under the chat, which applies otherwise, as does the user's choice of transparent. The style reference of the project, the first picture that the user chose, goes with every request as a reference of its style, so that all sides of a piece look alike, unless style_reference is false or the user turned it off. Returns the job, the id of the placeholder, what the request asked: its shape, whether clear, its style and whether the style reference went with it, and what the pictures will cost in US dollars, where the picture model is paid by a key and its provider prices a picture.",
    input: {
      prompt: z
        .string()
        .min(1)
        .describe("What the pictures show, or what changes in those given"),
      count: z.number().int().min(1).max(4).optional(),
      from: z
        .array(z.string())
        .max(4)
        .optional()
        .describe(
          "Ids or names of pictures of the drawing, paths of pictures of the chat, or the id or name of one part or closed shape, that the new ones start from",
        ),
      place: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm(
            "The height that the picture will take, whose proportions with the width choose the format of the picture: landscape, portrait or square; as high as wide unless given",
          )
            .positive()
            .optional(),
        })
        .optional()
        .describe(
          "Where the first picture goes on the drawing when it is ready: its top left corner, its width, and the height that it will take, which its placeholder holds meanwhile",
        ),
      format: z
        .enum(["square", "landscape", "portrait"])
        .optional()
        .describe(
          "The format of the pictures: square 1024×1024, landscape 1536×1024 or portrait 1024×1536",
        ),
      transparent: z
        .boolean()
        .optional()
        .describe(
          "The motif alone on a clear background; as the user chose under the chat unless given",
        ),
      style: z
        .enum([...PICTURE_STYLES, "none"])
        .optional()
        .describe(
          "A style for the laser: line, woodcut, stipple, grey, relief or photo; none for no style; as the user chose under the chat unless given",
        ),
      style_reference: z
        .boolean()
        .optional()
        .describe(
          "False to leave the style reference of the project out; it goes with the request otherwise",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        prompt,
        count,
        from,
        place,
        format,
        transparent,
        style,
        style_reference,
      },
    ) => {
      if (!workspace.generate) {
        throw new DocumentError(
          "This client generates no pictures: only the chat of Promptline does, with the picture model that the user chose under it.",
        );
      }
      const document = workspace.history.document;
      // Pictures of the drawing and of the chat as they are, and a part drawn as a
      // picture, framed, which the new pictures lie over again.
      const sources: string[] = [];
      let framed: Framed | undefined;
      let reference: string | undefined;
      for (const each of from ?? []) {
        const picture = drawingPicture(document, each);
        const shape = picture ? null : shapeNamed(document, each);
        if (picture) {
          sources.push(asItCame(picture));
        } else if (shape) {
          if (framed) {
            throw new DocumentError(
              "Give one part at a time: each new picture is laid onto the part that it was drawn from.",
            );
          }
          if (place) {
            throw new DocumentError(
              "A picture of a part goes onto the part with put_picture_on_part once the user chose it, cut to its outline: leave place out.",
            );
          }
          const drawn = await partPicture(workspace, shape);
          framed = drawn.framed;
          sources.push(
            `data:image/png;base64,${Buffer.from(drawn.bytes).toString("base64")}`,
          );
          reference = workspace.keep?.(drawn.bytes, "image/png");
        } else {
          sources.push(chatPicture(workspace, each).url);
        }
      }
      const generate = workspace.generate;
      // The one picture of the drawing that the request starts from gives its proportions.
      const pictures = (from ?? []).flatMap((each) => {
        const picture = drawingPicture(document, each);
        return picture ? [picture] : [];
      });
      const ask = pictureAsk(
        document,
        {
          prompt,
          format,
          transparent,
          style,
          styleReference: style_reference,
          place,
          framed,
          source:
            pictures.length === 1 && sources.length === 1
              ? (pictures[0] as Picture)
              : undefined,
        },
        workspace.pictureDefaults?.() ?? NO_PICTURE_DEFAULTS,
      );
      if (ask.reference) {
        sources.push(ask.reference);
      }
      const options = {
        ...(ask.shape ? { shape: ask.shape } : {}),
        ...(ask.clear ? { clear: true } : {}),
        ...(ask.style ? { style: ask.style } : {}),
      };
      const make = (run?: JobRun) =>
        generate(ask.prompt, count ?? 1, sources, framed, { ...options, run });
      // A placeholder holds the place of the first picture until it is there, in the
      // proportions of the format asked.
      let placeholder: string | undefined;
      if (place) {
        const document = workspace.history.document;
        const held = pictureOperations(workspace, document, {
          name: freePictureName(document),
          ...place,
          height:
            place.height ??
            place.width / (ask.shape ? PICTURE_SHAPES[ask.shape] : 1),
          src: PLACEHOLDER_URL,
        });
        step(workspace, "Hold the place of a picture", held.operations);
        placeholder = held.id;
      }
      const fill = (made: Made) => {
        if (placeholder) {
          fillPlaceholder(workspace, placeholder, made);
        }
      };
      const held = {
        ...(placeholder ? { placeholder } : {}),
        ...(framed ? { part: framed.frame.part } : {}),
        ...(reference ? { reference } : {}),
        shape: ask.shape ?? "square",
        transparent: ask.clear,
        ...(ask.style ? { style: ask.style } : {}),
        styleReference: Boolean(ask.reference),
        ...estimated(workspace, count ?? 1),
      };
      if (workspace.pictureJobs) {
        return {
          job: workspace.pictureJobs.start(count ?? 1, make, {
            // The first picture takes the place of the placeholder at once.
            first: (files) => fill({ files: [...files] }),
            ready: fill,
          }),
          ...held,
        };
      }
      // Without the jobs of the app, the tool waits for its pictures.
      const made = await make();
      fill(made);
      if ("why" in made) {
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, {
        files: made.files,
        ...(made.missing ? { missing: made.missing } : {}),
        ...held,
      });
    },
  }),
  tool({
    name: "wait_for_pictures",
    title: "Wait for pictures",
    description:
      "Waits until the pictures of a job of generate_pictures are made, for at most five minutes, where they are needed in this turn, such as to place one. Returns the paths of the new pictures and the pictures themselves, small, in the same order, or that the job still runs; missing says how many of those asked for didn't come, and why, such as one that the picture model refused. The user chooses among several in the slideshow of the chat.",
    input: {
      job: z.string().describe("The job that generate_pictures answered with"),
    },
    readOnly: true,
    run: async (workspace, { job }) => {
      if (!workspace.pictureJobs) {
        throw new DocumentError(
          "This client makes no pictures in the background: generate_pictures answers with them.",
        );
      }
      const made = await workspace.pictureJobs.wait(job);
      if (made === undefined) {
        throw new DocumentError(`There is no job ${job} of generate_pictures.`);
      }
      if (made === null) {
        return { job, running: true };
      }
      if ("why" in made) {
        if (made.cancelled) {
          return { job, cancelled: true, files: [] };
        }
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, {
        files: made.files,
        ...(made.missing ? { missing: made.missing } : {}),
        ...(made.cancelled ? { cancelled: true } : {}),
      });
    },
  }),
  tool({
    name: "cancel_pictures",
    title: "Cancel pictures",
    description:
      "Cancels a job of generate_pictures, personalize_picture or make_depth_map that still runs, where the user asks to stop it or the request was wrong: its runs of Codex end and its requests to the API stop at once. The pictures that came already stay in the chat; the placeholder of a job that brought none goes. The chat says that it was cancelled. Returns whether the job still ran.",
    input: {
      job: z.string().describe("The job, as generate_pictures answered it"),
    },
    readOnly: false,
    run: (workspace, { job }) => {
      if (!workspace.pictureJobs) {
        throw new DocumentError(
          "This client makes no pictures in the background, so there is no job to cancel.",
        );
      }
      return { job, cancelled: workspace.pictureJobs.cancel(job) };
    },
  }),
  tool({
    name: "change_picture_region",
    title: "Change one spot of a picture",
    description:
      "Remakes one spot of a picture and keeps the rest exactly, pixel for pixel, as the user does with Change only this under a chosen picture: for a change of a detail, such as other eyes, a word on a sign or an object taken away, rather than generate_pictures, which makes the whole picture anew. Name the spot as a box in shares of the picture's width and height from its top left, from 0 to 1, round for an ellipse in it; or mask, a picture of the chat as large as the picture or of its proportions whose opaque or bright pixels mark the spot. prompt says what changes there, not the whole picture. Runs in the background as a job, as generate_pictures does, and the chat shows the new pictures to choose from; wait_for_pictures gives their paths. Only a PNG can change, as pictures of the picture model are.",
    input: {
      picture: z
        .string()
        .describe(
          "The path of a picture of the chat, or the id or name of a picture of the drawing",
        ),
      region: z
        .object({
          x: z
            .number()
            .min(0)
            .max(1)
            .describe("The left edge, as a share of the width"),
          y: z
            .number()
            .min(0)
            .max(1)
            .describe("The top edge, as a share of the height"),
          width: z.number().positive().max(1).describe("The width, as a share"),
          height: z
            .number()
            .positive()
            .max(1)
            .describe("The height, as a share"),
          round: z
            .boolean()
            .optional()
            .describe("The ellipse in the box rather than the box"),
        })
        .optional()
        .describe("The spot that changes, as a box"),
      mask: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat that marks the spot, instead of region",
        ),
      prompt: z.string().min(1).max(2000).describe("What changes in the spot"),
      count: z
        .number()
        .int()
        .min(1)
        .max(4)
        .optional()
        .describe("How many drafts to choose from; 1 unless asked"),
    },
    readOnly: false,
    run: async (workspace, { picture, region, mask, prompt, count }) => {
      const generate = workspace.generate;
      if (!generate) {
        throw new DocumentError(
          "This client makes no pictures: only the chat of Promptline does.",
        );
      }
      if ((region === undefined) === (mask === undefined)) {
        throw new DocumentError(
          "Name the spot that changes: region as a box, or mask as a picture of the chat; one of them.",
        );
      }
      const drawn = drawingPicture(workspace.history.document, picture);
      const bytes = drawn
        ? new Uint8Array(dataBytes(drawn.original ?? drawn.src))
        : chatPicture(workspace, picture).bytes;
      const original = decodePng(bytes);
      if (!original) {
        throw new DocumentError(REGION_PROBLEMS.png);
      }
      let weight: Float32Array;
      if (region) {
        weight = boxRegion(
          original.width,
          original.height,
          region,
          region.round === true,
        );
      } else {
        const marks = decodePng(chatPicture(workspace, mask as string).bytes);
        if (!marks) {
          throw new DocumentError(REGION_PROBLEMS.mask);
        }
        weight = regionOf(marks, original.width, original.height);
      }
      if (!regionBox(weight, original.width)) {
        throw new DocumentError(REGION_PROBLEMS.empty);
      }
      const drafts = count ?? 1;
      const make = (run?: JobRun) =>
        generate(prompt, drafts, [], undefined, {
          shape: shapeFor(original.width, original.height),
          region: { original, region: weight },
          run,
        });
      if (workspace.pictureJobs) {
        return { job: workspace.pictureJobs.start(drafts, make) };
      }
      const made = await make();
      if ("why" in made) {
        throw new DocumentError(
          `The picture model made no picture: ${made.why}`,
        );
      }
      return previewed(workspace, made.files, { files: made.files });
    },
  }),
  tool({
    name: "set_style_reference",
    title: "Set the style of the project",
    description:
      "The style reference of the project: the picture whose style every later generate_pictures takes, so that all sides of a piece look alike. The first picture that the user chooses of a slideshow becomes it by itself, and the user sees it under the chat, where they turn it off or remove it. picture makes another the reference: a picture of the drawing by its id or name, or a picture of the chat by its path, only where the user asks for it; of the new pictures of a slideshow, one that the user didn't choose with Use This One only with said, the user's words that name it, else the call is refused. use false turns it off for new pictures and true on again; remove takes it away, so that the next picture chosen becomes it. Without any, it changes nothing and says what there is. One step. Returns whether there is one, whether it is on, and its prompt.",
    input: {
      picture: z
        .string()
        .optional()
        .describe(
          "The id or name of a picture of the drawing, or the path of a picture of the chat",
        ),
      use: z
        .boolean()
        .optional()
        .describe("Whether new pictures take it; on unless turned off"),
      remove: z.boolean().optional().describe("Takes the style reference away"),
      said: saidPicture,
    },
    readOnly: false,
    run: (workspace, { picture, use, remove, said }) => {
      const document = workspace.history.document;
      if (remove) {
        if (picture !== undefined || use !== undefined) {
          throw new DocumentError(
            "remove takes the style reference away: give it alone.",
          );
        }
        if (document.styleReference) {
          step(workspace, "Remove the style of the project", [
            { type: "set-style-reference", reference: null },
          ]);
        }
        return styleReferenceState(workspace.history.document);
      }
      let reference = document.styleReference ?? null;
      if (picture !== undefined) {
        const shrink = workspace.styleSmall;
        if (!shrink) {
          throw new DocumentError(
            "This client keeps no style reference: only the chat of Promptline does.",
          );
        }
        const drawn = drawingPicture(document, picture);
        const bytes = drawn
          ? new Uint8Array(
              Buffer.from(
                (drawn.original ?? drawn.src).slice(
                  (drawn.original ?? drawn.src).indexOf(",") + 1,
                ),
                "base64",
              ),
            )
          : chatPicture(workspace, picture).bytes;
        if (!drawn) {
          noUnchosenPicture(workspace, picture, said);
        }
        reference = styleReferenceOf(
          bytes,
          shrink,
          drawn?.generated?.prompt ?? workspace.origin?.(picture)?.prompt,
        );
        if (!reference) {
          throw new DocumentError(
            "Only a PNG, a JPEG or a WebP can be the style reference.",
          );
        }
      }
      if (!reference) {
        if (use !== undefined) {
          throw new DocumentError(
            "The project has no style reference yet: the first picture that the user chooses becomes it, or give picture.",
          );
        }
        return styleReferenceState(document);
      }
      const { off: _off, ...on } = reference;
      const wanted: StyleReference =
        use === false ? { ...on, off: true } : use === true ? on : reference;
      if (JSON.stringify(wanted) !== JSON.stringify(document.styleReference)) {
        step(
          workspace,
          picture !== undefined
            ? "Keep the style of the project"
            : use === false
              ? "Turn the style of the project off"
              : "Turn the style of the project on",
          [{ type: "set-style-reference", reference: wanted }],
        );
      }
      return styleReferenceState(workspace.history.document);
    },
  }),
  tool({
    name: "show_pictures",
    title: "Show pictures of the chat",
    description: `Shows you pictures of the chat by their paths, small, at most ${AGENT_PIXELS} pixels on their longer side: new ones that generate_pictures made, the one that the user chose of a slideshow, and pictures that the user sent, such as a sketch drawn in the chat. Use it to look at them rather than reading their files, which may lie outside your folder, or placing them on the drawing. Returns the pictures in the order of the paths.`,
    input: {
      files: z
        .array(z.string())
        .min(1)
        .max(8)
        .describe("The paths of the pictures, as the chat named them"),
    },
    readOnly: true,
    run: (workspace, { files }) => {
      if (!workspace.attachment || !workspace.preview) {
        throw new DocumentError(
          "This client shows no pictures of the chat: only the chat of Promptline has them.",
        );
      }
      const attachment = workspace.attachment;
      for (const file of files) {
        attachment(file);
      }
      const shown = previewed(workspace, files, { files });
      if (!isToolImage(shown) || (shown.more?.length ?? 0) + 1 < files.length) {
        throw new DocumentError(
          files.some((file) => isWebp(attachment(file)))
            ? UNREAD_WEBP
            : "Only a PNG, a JPEG or a WebP can be shown.",
        );
      }
      return shown;
    },
  }),
  tool({
    name: "personalize_picture",
    title: "Make a design anew for other names",
    description:
      "Makes the same design with other names or words, for a design that is organic or traced, such as a drawn or generated picture with a name in it, which combine_shapes can't rebuild cleanly: the picture model draws the template anew for each name, in its style and layout, count pictures each (2 unless given). The template is a picture, an object or a group of the drawing by its id or name, which Promptline draws as a picture first, or a picture of the chat by its path. Unless all, it makes only the first name, as a sample for the user to judge before the rest; with all, every name. Each name is a job of the background, as generate_pictures makes them, which the chat shows as a slideshow in the order of the names, where the user chooses one each. Then vectorize each choice, bring it to the size of the template, put it on a layer that cuts, and nest them. Returns the jobs by name, and the names not yet made.",
    input: {
      template: z
        .string()
        .min(1)
        .describe(
          "The id or the name of a picture, an object or a group, or the path of a picture of the chat",
        ),
      names: z
        .array(z.string().min(1).max(80))
        .min(1)
        .max(MAX_NAMES)
        .describe("The names or words, one design each"),
      prompt: z
        .string()
        .max(1000)
        .optional()
        .describe(
          "What else the new designs keep or change, such as the font or the paw prints",
        ),
      count: z.number().int().min(1).max(4).optional(),
      all: z
        .boolean()
        .optional()
        .describe(
          "Whether to make every name now, after the user liked the sample; else the first alone",
        ),
    },
    readOnly: false,
    run: async (workspace, { template, names, prompt, count, all }) => {
      const generate = workspace.generate;
      if (!generate) {
        throw new DocumentError(
          "This client generates no pictures: only the chat of Promptline does, with the picture model that the user chose under it.",
        );
      }
      const source = await templatePicture(workspace, template);
      const chosen = all ? names : names.slice(0, 1);
      const made: { name: string; job?: string; files?: string[] }[] = [];
      for (const name of chosen) {
        const make = (run?: JobRun) =>
          generate(
            designPrompt(name, prompt),
            count ?? 2,
            [source],
            undefined,
            {
              run,
            },
          );
        if (workspace.pictureJobs) {
          made.push({
            name,
            job: workspace.pictureJobs.start(count ?? 2, make),
          });
        } else {
          // Without the jobs of the app, the tool waits for the pictures of each.
          const pictures = await make();
          if ("why" in pictures) {
            throw new DocumentError(
              `The picture model made no picture: ${pictures.why}`,
            );
          }
          made.push({ name, files: pictures.files });
        }
      }
      return { made, left: names.slice(chosen.length) };
    },
  }),
  tool({
    name: "vectorize_picture",
    title: "Vectorize a picture for the laser",
    description: `Makes a picture (PNG or JPEG), by its id or name, into a drawing for the laser: with mode outline, the dark shapes as smooth Bézier curves with their holes, filled, on the first layer that engraves vectors (a new one where there is none), to engrave or, on a layer that cuts, to cut; with mode centerline, the middle lines of its dark strokes as single lines on a layer that scores, its dots, as of an ä, as small circles, for line art. With prepare, the picture is first made clean black on white, in place of the picture, which suits photos: silhouette, one solid black silhouette of its subject, by ISNet; line-art, a clean black line drawing, by the model of line drawings: both here on the computer in seconds, by the picture model only where they can't come. The picture goes unless keepPicture. With width, height or diameter, the drawing takes that size from its top left corner, by its outline, the diameter that of its round part, such as the outer diameter of a bauble without its hanger; else that of the picture. With saveSvg, the user chooses where the drawing is saved as an SVG file too. Returns the id of the drawing, and its box in mm where it took a size.`,
    input: {
      id: z.string().describe("The id or the name of the picture"),
      mode: z
        .enum(VECTORIZE_MODES)
        .optional()
        .describe("outline (the default) or centerline"),
      prepare: z
        .enum(["none", "line-art", "silhouette"])
        .optional()
        .describe(
          "How the picture is prepared first, none unless given: silhouette by ISNet, line-art by the model of line drawings, both here on the computer",
        ),
      threshold: z
        .number()
        .int()
        .min(1)
        .max(254)
        .optional()
        .describe(DARK_BELOW),
      specks: SPECKS,
      smoothness: z
        .enum(["fine", "medium", "strong"])
        .optional()
        .describe(
          "How smooth the curves are; finer keeps more detail, medium unless given",
        ),
      keepPicture: z
        .boolean()
        .optional()
        .describe("Whether the picture stays, false unless given"),
      width: mm("The width of the drawing").positive().optional(),
      height: mm("The height of the drawing").positive().optional(),
      diameter: mm("The diameter of the round part of the drawing")
        .positive()
        .optional(),
      saveSvg: z
        .boolean()
        .optional()
        .describe("Whether the user saves the drawing as an SVG file too"),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        id,
        mode,
        prepare,
        threshold,
        specks,
        smoothness,
        keepPicture,
        saveSvg,
        width,
        height,
        diameter,
      },
    ) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is vectorized.`,
        );
      }
      const sized = width ?? height ?? diameter;
      if (diameter !== undefined && (width ?? height) !== undefined) {
        throw new DocumentError(
          "Give a width or a height (or both), or a diameter.",
        );
      }
      // A silhouette here on the computer by ISNet, a line drawing by the model of line
      // drawings; by the picture model where they can't come, and why not where no
      // picture model is there either. Nothing to prepare is prepared already.
      const local =
        prepare === "silhouette"
          ? await cutHere(workspace, picture, true)
          : prepare === "line-art"
            ? await drawHere(workspace, picture)
            : true;
      if (local !== true) {
        if (!workspace.generate) {
          throw new DocumentError(local);
        }
        const made = await workspace.generate(
          prepare === "silhouette"
            ? "Turn the main subject of this picture into one solid pure black silhouette on a plain pure white background: no inner detail, no grey, no shadow, nothing else around it."
            : "Turn this picture into clean black line art on a plain pure white background, as for a laser: bold even strokes, closed outlines, no shading, no grey, no hatching, no background, its subject and proportions unchanged.",
          1,
          [asItCame(picture)],
        );
        if ("why" in made || !made.files[0]) {
          throw new DocumentError(
            `The picture model prepared no picture: ${"why" in made ? made.why : "none came"}`,
          );
        }
        await replacePicture(workspace, picture.id, made.files[0]);
      }
      const { added } = await geometryStep(
        workspace,
        {
          kind: "vectorize",
          ids: [picture.id],
          mode: mode ?? "outline",
          threshold: threshold ?? null,
          ...(specks === undefined ? {} : { speck: specks }),
          smoothness: smoothness ?? "medium",
          keepPicture: keepPicture ?? false,
        },
        `Nothing in ${picture.name} is dark enough to vectorize; try a higher threshold.`,
        // The size asked for, in the same step, from the top left corner.
        sized === undefined
          ? undefined
          : (after, made) =>
              reshapeEdit(after, made, {
                width,
                height,
                diameter,
                about: "top-left",
              }).operations,
      );
      const drawing = added[0] as string;
      const saved =
        saveSvg && workspace.saveSvg
          ? await workspace.saveSvg([drawing])
          : undefined;
      const box =
        sized === undefined
          ? null
          : boxOfIds(workspace.history.document, [drawing]);
      const warning = await stairsWarning(workspace, picture, added);
      return {
        id: drawing,
        ...(warning ? { warning } : {}),
        ...(prepare && prepare !== "none"
          ? {
              prepared: prepare,
              preparedBy:
                local !== true
                  ? "picture model"
                  : prepare === "silhouette"
                    ? "ISNet"
                    : "model of line drawings",
            }
          : {}),
        ...(box ? { box: boxReport(box) } : {}),
        ...(saved === undefined ? {} : { svgSaved: saved }),
      };
    },
  }),
  tool({
    name: "replace_picture",
    title: "Replace a picture",
    description:
      "Puts a picture of the chat, such as one that generate_pictures made, in place of a picture of the drawing, by its id or name: as wide as it was and as high as the new one's proportions ask, at the same place; where the old one was engraved in raster, the new one is engraved anew in the same mode and with the same adjustments, never with the dots of the old picture. The step shows before and after in the chat like any other. Of the new pictures of a slideshow, only the one that the user chose with Use This One goes in, unless the user named one in the chat, whose words said then gives; else the call is refused. Returns the size in mm, and engraved with the mode where it is engraved.",
    input: {
      id: z.string().describe("The id or the name of the picture to replace"),
      file: z
        .string()
        .min(1)
        .describe("The path of the new picture, as the chat names it"),
      said: saidPicture,
    },
    readOnly: false,
    run: async (workspace, { id, file, said }) => {
      noUnchosenPicture(workspace, file, said);
      return replacePicture(workspace, id, file);
    },
  }),
  tool({
    name: "sticker_from_picture",
    title: "Make a sticker of a picture",
    description:
      'Makes a sticker of a picture of the drawing in one step, for "make a sticker of this photo": with style photo, the default, ISNet cuts its subject out here on the computer, in seconds, without the picture model (which frees it onto white only where ISNet can\'t come); with style cartoon, the picture model redraws its subject as a cartoon on white, which takes a minute or two, and the result takes the place of the picture; then it is printed, its contour at the distance is cut (with holes, around its holes too, as make_sticker does), its print bleeds beyond the cut (bleed, 1 mm unless given), and registration marks come to the corners unless there are some or marks is false. Where neither can, the picture stays as it is and gets its contour. Returns whether the background went and by what (ISNet or the picture model), the contours and the marks.',
    input: {
      id: z.string().describe("The id or the name of the picture"),
      style: z
        .enum(["photo", "cartoon"])
        .optional()
        .describe("The subject as it is, or as a cartoon with clear outlines"),
      distance: mm("How far outside the cut runs, 2 unless given")
        .positive()
        .optional(),
      marks: z
        .boolean()
        .optional()
        .describe("Whether registration marks are added, true unless given"),
      holes: holesInput,
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (outer, { id, style, distance, marks, holes, bleed }) => {
      // The picture cut out, the sticker and its marks, each a step of its tool, are one.
      const made: Transaction[] = [];
      const { history } = outer;
      const workspace = { ...outer, history: recording(history, made) };
      const document = history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; a sticker is made of a picture.`,
        );
      }
      const toolOf = (name: string) =>
        TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number];
      // The subject alone, which the contour then follows: cut out here by ISNet, or
      // on plain white by the picture model, as a cartoon always.
      let freed: boolean | string =
        style === "cartoon" ? false : await cutHere(workspace, picture, false);
      const by = freed === true ? "ISNet" : "picture model";
      if (freed !== true && workspace.generate) {
        const drawn = await workspace.generate(
          style === "cartoon"
            ? "Turn the main subject of this picture into a clean cartoon with clear dark outlines and flat colours, on a plain pure white background, nothing else around it, no shadow."
            : "Cut out the main subject of this picture and put it on a plain pure white background, nothing else around it, no shadow, its look unchanged.",
          1,
          [asItCame(picture)],
        );
        if ("files" in drawn && drawn.files[0]) {
          await replacePicture(workspace, picture.id, drawn.files[0]);
          freed = true;
        } else if ("why" in drawn) {
          freed = drawn.why;
        }
      }
      const cut = (await toolOf("make_sticker").run(workspace, {
        ids: [picture.id],
        ...(distance === undefined ? {} : { distance }),
        ...(holes === undefined ? {} : { holes }),
        ...(bleed === undefined ? {} : { bleed }),
      } as never)) as { contours: string[] };
      // Registration marks, where there are none yet.
      const marked = workspace.history.document.layers.some(
        (layer) =>
          REGISTRATION_LAYERS.includes(layer.name) && layer.objects.length > 0,
      );
      if (marks !== false && !marked) {
        // On the plate of the sticker, whichever the window shows.
        toolOf("add_registration_marks").run(workspace, {
          plate: plateOf(workspace.history.document, picture.id) + 1,
        } as never);
      }
      history.merge(made, `Make a sticker of ${picture.name}`);
      workspace.changed(history.document);
      return {
        background: freed === true ? "removed" : "kept",
        ...(freed === true ? { by } : {}),
        ...(typeof freed === "string" ? { why: freed } : {}),
        contours: cut.contours,
        marks: marks !== false,
      };
    },
  }),
  tool({
    name: "put_picture_on_part",
    title: "Put a picture on a part",
    description:
      "Lays a picture onto a part and cuts it to the part's outline, in one step: it covers the part edge to edge, and nothing of it reaches the parts beside it, clear outside the outline and in its holes, in the window, on the phone and in the files for xTool Studio. The picture is a picture of the chat by its path, such as one that generate_pictures drew from a picture of the part, or a picture of the drawing by its id or name. The part is a part of list_parts by its id or name, or any closed shape by its id or name, such as a rectangle, an ellipse, a closed path or a group of them. A picture that generate_pictures drew from a picture of this part lies exactly where the part was in it; any other covers the part and a margin round it, in its own proportions, in the middle. With keep_place, a picture of the drawing stays where it is and is only cut. Of the new pictures of a slideshow, only the one that the user chose with Use This One goes on, unless the user named one in the chat, whose words said then gives; else the call is refused. Unless engrave is false, Promptline engraves it in dots, optimized as engrave_picture with optimize does, which xTool Studio takes as they are, so that the laser burns nothing outside the outline; an engraved picture keeps its engraving. Leave engrave false for a print of the O1, which prints nothing where the picture is clear. A picture that generate_pictures made keeps 500 pixels per inch of its size on the part. Returns the id of the picture, its layer, the part, whether it lay over the frame that it was drawn in, its place and size in mm and how it is engraved.",
    input: {
      picture: z
        .string()
        .min(1)
        .describe(
          "The path of a picture of the chat, or the id or the name of a picture of the drawing",
        ),
      part: z
        .string()
        .min(1)
        .describe(
          "The id or the name of a part of list_parts, or of a closed shape or a group",
        ),
      keep_place: z
        .boolean()
        .optional()
        .describe(
          "Whether a picture of the drawing stays where it is and is only cut, false unless given",
        ),
      engrave: z
        .boolean()
        .optional()
        .describe(
          "Whether Promptline engraves it in dots, true unless given; false for a print",
        ),
      name: z
        .string()
        .optional()
        .describe("The name of a new picture of the chat on the drawing"),
      said: saidPicture,
    },
    readOnly: false,
    run: async (
      workspace,
      { picture, part, keep_place, engrave, name, said },
    ) => {
      const document = workspace.history.document;
      const shape = shapeNamed(document, part);
      if (!shape) {
        throw new DocumentError(
          `There is no part or shape ${part}: list_parts names the parts by their ids.`,
        );
      }
      noHandDrawnOutline(document, shape.objects);
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which cuts the picture.",
        );
      }
      const drawn = drawingPicture(document, picture);
      if (keep_place && !drawn) {
        throw new DocumentError(
          "keep_place keeps a picture of the drawing where it is; a picture of the chat has no place yet.",
        );
      }
      const operations: Operation[] = [];
      let id: string;
      let generated: Generated | undefined;
      let ratio: number;
      let pictureName: string;
      if (drawn) {
        id = drawn.id;
        generated = drawn.generated;
        ratio = drawn.width / drawn.height;
        pictureName = drawn.name;
      } else {
        const chat = chatPicture(workspace, picture);
        noUnchosenPicture(workspace, picture, said);
        const natural = pictureMm(pictureSize(chat.bytes) as PictureSize);
        generated = workspace.origin?.(picture);
        ratio = natural.width / natural.height;
        pictureName = name ?? freePictureName(document);
        checkFreeName(document, pictureName, "");
        const placed = pictureOperations(workspace, document, {
          name: pictureName,
          x: 0,
          y: 0,
          width: natural.width,
          height: natural.height,
          src: chat.url,
          generated,
        });
        id = placed.id;
        operations.push(...placed.operations);
      }
      const place = keep_place
        ? null
        : placeOnPart(shape, ratio, generated?.frame);
      if (place) {
        operations.push({
          type: "update-object",
          id,
          patch: {
            transform: [1, 0, 0, 1, place.x, place.y],
            width: place.width,
            height: place.height,
          },
        });
      }
      // Engraved by Promptline unless it is or the call says not, so that the cut
      // engraving goes to xTool Studio dot by dot.
      const raster =
        drawn?.raster ?? (engrave === false ? undefined : engravingRaster());
      if (raster && !drawn?.raster) {
        operations.push({ type: "update-object", id, patch: { raster } });
      }
      const asked = applyAll(document, operations).document;
      const answer = await workspace.geometry(
        {
          kind: "clip",
          ids: [id],
          loops: shape.loops,
          part: shape.part,
          name: shape.name,
        },
        asked,
      );
      stillAsRead(workspace, document, [id, ...shape.objects]);
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The picture can't be cut: ${answer.unavailable}.`,
        );
      }
      if (!answer) {
        throw new DocumentError(
          `Nothing of ${pictureName} lies on ${shape.name}, so nothing of it would be left: leave keep_place out to lay it over the part.`,
        );
      }
      const after = step(
        workspace,
        place ? `Put ${pictureName} on ${shape.name}` : answer.label,
        [...operations, ...answer.operations],
      );
      const made = after.objects[id] as Picture;
      const [, , , , x, y] = made.transform;
      return {
        id,
        layer: (after.layers.find((each) => each.objects.includes(id)) as Layer)
          .id,
        part: shape.part,
        framed: place?.framed ?? false,
        x,
        y,
        width: made.width,
        height: made.height,
        engraved: made.raster?.mode ?? "none",
      };
    },
  }),
  tool({
    name: "add_picture",
    title: "Place a picture",
    description:
      "Places a picture (PNG, JPEG or WebP, which comes as a PNG or a JPEG) that the user sent with a message of the chat, by the path that the message names, with its top left corner at x, y. Given a width or a height alone, the other follows its proportions; given neither, it has the size of its density. It comes onto a new layer for raster engraving, named after it, or onto the layer given. Only the pictures of the chat can be placed, and of the new pictures of a slideshow only the one that the user chose with Use This One, unless the user named one in the chat, whose words said then gives; else the call is refused. A picture that generate_pictures made keeps 500 pixels per inch of its size, brought there in the background and again whenever its size changes, from the picture as it came; one that the user sent keeps its own pixels. Returns its id, its layer and its size in mm.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the picture, as the message of the chat names it",
        ),
      x: mm("The left edge"),
      y: mm("The top edge"),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      said: saidPicture,
    },
    readOnly: false,
    run: (workspace, args) => {
      if (!workspace.attachment) {
        throw new DocumentError(
          "This client can place no pictures: only the chat of Promptline sends them.",
        );
      }
      const picture = chatPicture(workspace, args.file);
      const size = pictureSize(picture.bytes) as PictureSize;
      // A generated picture keeps its prompt and its provider.
      const generated = workspace.origin?.(args.file);
      if (generated?.frame) {
        throw new DocumentError(
          `This picture was drawn from a picture of the part ${generated.frame.part}, to lie on it: put it on with put_picture_on_part, which lays it exactly over the part and cuts it to its outline, so that nothing of it reaches the parts beside it.`,
        );
      }
      noUnchosenPicture(workspace, args.file, args.said);
      const document = workspace.history.document;
      const own = (args.file.split(/[\\/]/).pop() as string).replace(
        /\.(png|jpe?g|webp)$/i,
        "",
      );
      const name = args.name ?? own;
      checkFreeName(document, name, "");
      // The size of its density, or the one given, in its proportions.
      const natural = pictureMm(size);
      const width =
        args.width ??
        (args.height === undefined
          ? natural.width
          : (args.height * natural.width) / natural.height);
      const height = args.height ?? (width * natural.height) / natural.width;
      const { id, layer, operations } = pictureOperations(workspace, document, {
        name,
        x: args.x,
        y: args.y,
        width,
        height,
        src: picture.url,
        generated,
        layer: args.layer,
      });
      step(workspace, `Place ${name}`, operations);
      return { id, layer, width, height };
    },
  }),
  tool({
    name: "import_svg",
    title: "Place SVG and DXF files",
    description:
      "Places the drawings of SVG and DXF files that the user sent with a message of the chat, by the paths that the message names; read_svg shows what a file holds, to build on it or improve it, and this tool places it rather than you writing its paths out again. Each becomes a group named after its file, which moves and nests as one, of the shapes that it draws: paths, lines, rectangles and circles, with their strokes and fills; text and pictures in a file are left out and named. With own_size, each keeps the size that its file gives, in mm from its width, height and viewBox, such as the parts of a box drawn to measure, and they lie in rows from x, y. Else all take one size: the longer side of what each draws by its outline, without the empty margin of its file, or with width, height or diameter instead, that side or the diameter of its round part, such as the outer diameter of a bauble without its hanger. With fill, the longer side is the largest at which they all fit onto the material, or the artboard less its margin, and they are nested there as nest_objects does, which takes some seconds; with a size instead, they lie in rows from x, y. They go onto the layer given, else the top layer that cuts, else a new one, as outlines. With as_in_file, each kind of shape goes onto a new layer that does what the file says of it, as Import of the window: by the names of its layers, its colours (red is cut, blue scored), its dashes (folds) and its filled areas (engraved); take that for a file that isn't all one outline to cut, and tell the user what `layers` says that each does, so that he can correct it with update_layer. Returns the ids of the groups, the new layers with their process, the size, how many turned while nested, what was left out, and the box of each drawing in mm.",
    input: {
      files: z
        .array(z.string().min(1))
        .min(1)
        .max(50)
        .describe(
          "The paths of the SVG or DXF files, as the message of the chat names them",
        ),
      as_in_file: z
        .boolean()
        .optional()
        .describe(
          "Whether each kind of shape goes onto a new layer that cuts, scores or engraves it as the file says, in place of layer; false unless given",
        ),
      fill: z
        .boolean()
        .optional()
        .describe(
          "Whether they take the largest size at which all fit onto the material, nested; true unless a size is given",
        ),
      size: mm("The longer side of each drawing").positive().optional(),
      width: mm("The width of each drawing, in place of size")
        .positive()
        .optional(),
      height: mm("The height of each drawing, in place of size")
        .positive()
        .optional(),
      diameter: mm(
        "The diameter of the round part of each drawing, in place of size",
      )
        .positive()
        .optional(),
      x: mm("The left edge of the first, without fill").optional(),
      y: mm("The top edge of the first, without fill").optional(),
      layer: z.string().optional().describe("The id or name of the layer"),
      gap: mm("The space between the drawings").nonnegative().optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a drawing may turn by the degree while it is nested rather than only half round, false unless given",
        ),
      own_size: z
        .boolean()
        .optional()
        .describe(
          "Whether each keeps the size that its file gives, in rows from x, y, without a size or fill; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const sizes = (["size", "width", "height", "diameter"] as const).filter(
        (key) => args[key] !== undefined,
      );
      if (sizes.length > 1) {
        throw new DocumentError(
          "Give one of size, width, height and diameter.",
        );
      }
      const by = sizes[0];
      const own = args.own_size === true;
      if (own && (by !== undefined || args.fill === true)) {
        throw new DocumentError(
          "Give own_size without a size or fill: each keeps the size of its file.",
        );
      }
      if (args.as_in_file && args.layer !== undefined) {
        throw new DocumentError(
          "Give layer or as_in_file: with as_in_file, the shapes go onto new layers.",
        );
      }
      const fill = args.fill ?? (by === undefined && !own);
      if (!own && fill === (by !== undefined)) {
        throw new DocumentError(
          fill ? "Give a size or fill, not both." : "Give a size, or fill.",
        );
      }
      const files = args.files.map((file) => chatSvg(workspace, file));
      const options = {
        layer: args.layer,
        asInFile: args.as_in_file,
        gap: args.gap,
        margin: args.margin,
        turn: args.turn,
      };
      if (!fill) {
        const size = own
          ? null
          : (args[by as (typeof sizes)[number]] as number);
        const made = await madeFor(workspace, (document) =>
          (workspace.work ?? inlineWork).run("svgFiles", {
            document: leanDocument(document),
            files,
            size,
            options: {
              layer: args.layer,
              asInFile: args.as_in_file,
              x: args.x,
              y: args.y,
              gap: args.gap,
              by: by === "size" ? "longer" : by,
            },
            machines: workspace.machines?.() ?? [],
          }),
        );
        const after = step(workspace, made.label, made.operations);
        return {
          groups: made.groups,
          ...(args.as_in_file ? { layers: made.layers } : {}),
          size,
          turned: 0,
          skipped: made.skipped,
          boxes: drawnBoxes(after, made.groups),
        };
      }
      // The search runs beside the app, which shows each size that it tries; the step
      // comes before the window shows the drawing again.
      const outcome = await fillShown(
        nestingOf(workspace),
        workspace.history,
        files,
        options,
        (look) => workspace.progress?.(look),
        // Found for the drawing as it was, so not made again for another.
        async (filled) => {
          await sourceStep(workspace, () => filled, 1);
        },
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The search for the size ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing came in; import again if the user still wants it.",
        );
      }
      const made = outcome.result;
      return {
        groups: made.groups,
        ...(args.as_in_file ? { layers: made.layers } : {}),
        size: made.size,
        turned: made.turned,
        skipped: made.skipped,
        boxes: drawnBoxes(workspace.history.document, made.groups),
      };
    },
  }),
  tool({
    name: "import_pdf",
    title: "Place a PDF",
    description:
      "Places the drawing of a PDF, or of an Illustrator file .ai with its PDF inside, that the user sent with a message of the chat, by the path that the message names, as vectors rather than a picture: its paths, lines, curves and rectangles with their colours and the widths of their lines, clipped where the PDF clips them, its text as outlines where the PDF holds its font, and its pictures where they lie. Don't read the file yourself and don't draw its paths again: this tool reads it. Each page comes true to size, 1 pt being 25.4/72 mm, unless a size is given: the first onto the plate that the window shows, each further page onto a new plate of its own, where it lies as on the page, or with x, y from the top left corner of its plate. The paths go onto a new layer for each colour, named after the file and the colour, as xTool Studio tells its layers by colour, and those that the PDF draws in dashes, mostly folds, onto one of their own, as solid lines; such a layer does nothing until it gets a process with update_layer. The pictures go onto a new layer that engraves them; with layer, all of it goes onto that one. Returns how many pages the PDF has, each page placed with its plate, its scale and the box of what it draws on the canvas in mm, the layers with their colours and how many objects each took, how many paths and pictures came in, the text without outlines, which stayed out as the PDF doesn't hold its font and which you tell the user, and what else it changed or left out.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the PDF or the .ai, as the message of the chat names it",
        ),
      pages: z
        .array(z.number().int().min(1))
        .min(1)
        .max(MAX_PDF_PAGES)
        .optional()
        .describe(
          "The pages to place, counted from 1; all of them, up to 50, unless given",
        ),
      own_size: z
        .boolean()
        .optional()
        .describe(
          "Whether each page keeps the size that the PDF gives; true unless a size is given",
        ),
      size: mm("The longer side of what each page draws").positive().optional(),
      width: mm("The width of what each page draws, in place of size")
        .positive()
        .optional(),
      height: mm("The height of what each page draws, in place of size")
        .positive()
        .optional(),
      x: mm(
        "The left edge of what each page draws, from the left edge of its plate; where the page puts it unless given",
      ).optional(),
      y: mm(
        "The top edge of what each page draws, from the top edge of its plate; where the page puts it unless given",
      ).optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or name of the layer for all of it; else a new layer for each colour",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const sizes = (["size", "width", "height"] as const).filter(
        (key) => args[key] !== undefined,
      );
      if (sizes.length > 1) {
        throw new DocumentError("Give one of size, width and height.");
      }
      const by = sizes[0];
      if (args.own_size === true && by !== undefined) {
        throw new DocumentError(
          "Give own_size without a size: each page keeps the size of the PDF.",
        );
      }
      const { name, bytes } = chatFile(workspace, args.file);
      if (!PDF_FILE.test(name) || !isPdf(bytes)) {
        throw new DocumentError(noPdf(name));
      }
      const layer =
        args.layer === undefined
          ? undefined
          : layerNamed(workspace.history.document, args.layer);
      if (layer?.locked) {
        throw new DocumentError(`The layer ${layer.name} is locked.`);
      }
      let read: Awaited<ReturnType<typeof readPdf>>;
      let edit: ReturnType<typeof pdfImportEdit>;
      try {
        read = await readPdf(bytes, args.pages, workspace.work ?? inlineWork);
        edit = await sourceStep(workspace, (document) =>
          pdfImportEdit(
            document,
            read.pages,
            name.replace(PDF_FILE, ""),
            shownPlate(workspace),
            undefined,
            {
              ...(by
                ? {
                    size: {
                      by: by === "size" ? "longer" : by,
                      mm: args[by] as number,
                    },
                  }
                : {}),
              x: args.x,
              y: args.y,
              layer: layer?.id,
            },
          ),
        );
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      const notes = notesOf(read.pages);
      const placed = new Set(edit.plates.map((each) => each.page));
      const objects = edit.operations.filter(
        (operation) => operation.type === "add-object",
      );
      return {
        pages: read.count,
        placed: edit.plates.map((each) => ({
          page: each.page,
          plate: each.plate + 1,
          scale: each.scale,
          box: each.box,
        })),
        layers: edit.layers,
        paths: objects.filter((operation) => operation.object.kind !== "image")
          .length,
        pictures: objects.filter(
          (operation) => operation.object.kind === "image",
        ).length,
        textWithoutOutlines: notes.loose
          .filter((text) => placed.has(text.page))
          .map((text) => ({
            page: text.page,
            text: text.text,
            x: Math.round(text.x * 100) / 100,
            y: Math.round(text.y * 100) / 100,
            size: Math.round(text.size * 100) / 100,
          })),
        changed: notes.leftOut.map((kind) => PDF_LEFT_OUT[kind]),
        beyondClips: notes.partly,
        pagesLeft: [
          ...edit.pagesLeft,
          ...(args.pages
            ? []
            : Array.from(
                { length: read.count - read.pages.length },
                (_, at) => read.pages.length + at + 1,
              )),
        ],
      };
    },
  }),
  tool({
    name: "read_svg",
    title: "Read an SVG file",
    description: `Reads an SVG file that the user sent with a message of the chat, by the path that the message names, to build on it, change or improve it: its size in mm from its width, height and viewBox, the box of what it draws at that size, how many of each element it has, the colours of the strokes and fills of its shapes with how many shapes each, its groups and layers by name, its texts, what import_svg leaves out, and its markup, all of it in parts of at most ${SVG_PART} characters from \`from\`, with \`next\` for the next part or null at its end, as the Read tool cuts long lines of path data. Place the drawing with import_svg, with own_size to keep its size, rather than writing its paths out again, then change the shapes with the tools.`,
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the SVG file, as the message of the chat names it",
        ),
      from: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "The character that the part of the markup starts at, the next of the answer before; 0 unless given",
        ),
    },
    readOnly: true,
    run: (workspace, args) => {
      const { name, markup } = chatSvg(workspace, args.file);
      try {
        return svgReading(name, markup, args.from);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
    },
  }),
  tool({
    name: "import_xs",
    title: "Import an xTool Studio project",
    description:
      "Imports a project of xTool Studio, a file .xs, or of the older xTool Creative Space, a file .xcs, that the user sent with a message of the chat, by the path that the message names; don't read it yourself, as this tool reads it. Its objects come in where xTool Studio draws them, in mm: paths, lines, rectangles, circles, pictures and texts by the outlines of their letters, on a layer for each process with the power, speed and passes of the project, for the C1 with its kiss or die cut and its tool, in their groups, each component of xTool Studio as a group of its parts. Every canvas of the project (a tab of xTool Studio) that holds objects comes onto a plate of its own, in the order of the tabs, named as the canvas is (list_plates, name_plate); never draw a canvas again by hand. Into a document without objects, its layers, its plates and the working area of its machine take the place of the old ones; else its layers go on top, named after the file, its first canvas onto the first plate and each further one onto a new plate after the last, as far as the plates go and none while the drawing has variants. Returns the ids of the new layers, how many objects came in, the plates that the canvases came onto (plate, counted from 1, the name of its canvas and how many objects), and what was left out, such as a text without outlines, a component whose parts the file doesn't hold, a model of a canvas in 3D (a type that ends in _3D), inks of the O1 other than colour on white (INK, RAISED INK), whose objects come in as a plain print, or a canvas that no plate took (CANVAS), which you tell the user.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the file .xs or .xcs, as the message of the chat names it",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      if (!workspace.attachment) {
        throw new DocumentError(
          "This client can import no files: only the chat of Promptline sends them.",
        );
      }
      const name = args.file.split(/[\\/]/).pop() as string;
      if (!XTOOL_PROJECT.test(name)) {
        throw new DocumentError(
          `${name} is no project of xTool Studio or xTool Creative Space, whose file ends in .xs or .xcs.`,
        );
      }
      const read = await (workspace.work ?? inlineWork).run("readXtool", {
        name,
        bytes: workspace.attachment(args.file),
      });
      const objects = Object.keys(read.document.objects).length;
      if (objects === 0) {
        throw new DocumentError(
          `${name} has no objects that Promptline reads${read.skipped.length > 0 ? `; it left out ${read.skipped.join(", ")}` : ""}.`,
        );
      }
      const edit = await sourceStep(workspace, (document) =>
        xsImportEdit(document, read.document, name.replace(XTOOL_PROJECT, "")),
      );
      return {
        layers: edit.layers,
        objects: edit.plates.reduce((sum, plate) => sum + plate.objects, 0),
        plates: edit.plates,
        skipped: [...read.skipped, ...edit.left],
      };
    },
  }),
  tool({
    name: "engrave_picture",
    title: "Engrave a picture in raster",
    description:
      "Prepares a picture (PNG or JPEG), named by its id or name, for raster engraving: in grey, or in dots of black and white by error diffusion (floyd-steinberg; atkinson, which keeps light parts light; jarvis and stucki, calmer in even greys), by an ordered pattern, in round dots of a halftone whose spacing cell (0.2 to 5 mm, 0.6 unless given) sets, or at a threshold, at linesPerMm lines per mm (1 to 50), else those of the machine of the artboard (list_machines), else 10. The adjustments stay on the picture, which keeps itself as it came: the numbers given change those it has, a new mode keeps them, reset takes brightness, contrast, gamma and sharpen back to neutral first. optimize sets what suits most pictures for a laser at once — the dots of Floyd and Steinberg, the greys stretched to their whole range, sharpened, a little harder and lighter in the middle, swapped for a dark material — which the numbers given then change: levels stretches the greys, sharpen (0 to 3) brings out edges and details, contrast and brightness (-100 to 100), gamma (0.1 to 10, above 1 lighter middle greys), invert for a dark material. What is clear in the picture, as the background of a cut-out, stays unburnt with all of them. compare_engraving shows the methods side by side first. The picture then shows what the laser burns, and the SVG takes it so. none puts the picture back as it came. For the cut line around a sticker, add_contour traces what the picture shows. Returns the raster it has now.",
    input: {
      id: z.string(),
      mode: z.enum([...RASTER_MODES, "none"]).optional(),
      optimize: z
        .enum(["light", "dark"])
        .optional()
        .describe("Sets what suits a laser on a light or a dark material"),
      reset: z
        .boolean()
        .optional()
        .describe(
          "Takes brightness, contrast, gamma and sharpen back to neutral before the numbers given",
        ),
      levels: z.boolean().optional(),
      sharpen: z.number().min(0).max(3).optional(),
      contrast: z.number().min(-100).max(100).optional(),
      brightness: z.number().min(-100).max(100).optional(),
      gamma: z.number().min(0.1).max(10).optional(),
      invert: z.boolean().optional(),
      threshold: z
        .number()
        .min(0)
        .max(255)
        .optional()
        .describe(
          "For the mode threshold: the grey from 0 (black) to 255 (white) under which a dot is black",
        ),
      cell: z
        .number()
        .min(0.2)
        .max(5)
        .optional()
        .describe(
          "For the mode halftone: how far apart its round dots are, in mm",
        ),
      linesPerMm: z
        .number()
        .min(1)
        .max(50)
        .optional()
        .describe(
          "The lines per mm, as the machine engraves them; those of the machine of the artboard otherwise",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, mode, optimize, reset, ...numbers }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is engraved in raster.`,
        );
      }
      // What it has, which optimize sets anew at the lines it had, and reset takes back.
      const before = picture.raster;
      const kept: Partial<Raster> = optimize
        ? {
            ...engravingRaster(optimize),
            ...(before?.linesPerMm ? { linesPerMm: before.linesPerMm } : {}),
          }
        : (before ?? {});
      const raster: Raster | null =
        mode === "none"
          ? null
          : {
              ...(reset && kept.mode ? unadjusted(kept as Raster) : kept),
              ...Object.fromEntries(
                Object.entries(numbers).filter(
                  ([, value]) => value !== undefined,
                ),
              ),
              mode: mode ?? kept.mode ?? "floyd-steinberg",
            };
      await geometryStep(
        workspace,
        { kind: "engrave", ids: [picture.id], raster },
        `Nothing would change: ${picture.name} shows its picture as it came already.`,
      );
      return {
        id: picture.id,
        mode: raster?.mode ?? "none",
        ...(raster ? { raster } : {}),
      };
    },
  }),
  tool({
    name: "compare_engraving",
    title: "Compare the raster methods",
    description:
      "Shows how a picture, named by its id or name, engraves in each raster method, as small previews side by side in the colours of the drawing's material: grey, floyd-steinberg, jarvis, stucki, atkinson, threshold, halftone and ordered, or the modes given, at the lines per mm it is engraved at, with the adjustments it has, else those that optimize sets. view whole (the default) shows all of it as it looks from a step back; detail its middle at the real dots, one pixel each. size is the longer side of each preview in pixels, 64 to 512, 256 unless given. The window shows them in its sheet Compare as they come, where the user picks one with a click: show them and let the user pick unless they told you to choose; engrave_picture with that mode applies it and keeps the adjustments. Changes nothing.",
    input: {
      id: z.string(),
      modes: z
        .array(z.enum(RASTER_MODES))
        .min(1)
        .max(RASTER_MODES.length)
        .optional(),
      view: z.enum(COMPARE_VIEWS).optional(),
      size: z
        .number()
        .int()
        .min(PREVIEW_SIZES[0])
        .max(PREVIEW_SIZES[1])
        .optional(),
    },
    readOnly: true,
    run: async (workspace, { id, modes, view, size }) => {
      await settledPictures(workspace);
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is engraved in raster.`,
        );
      }
      if (!workspace.compare) {
        throw new DocumentError(
          "This takes the window of Promptline, which engraves the picture.",
        );
      }
      const asked = [...new Set(modes ?? COMPARE_MODES)];
      const answer = await workspace.compare(
        {
          id: picture.id,
          modes: asked,
          view: view ?? "whole",
          size: size ?? PREVIEW_SIZE,
        },
        document,
      );
      if ("unavailable" in answer) {
        throw new DocumentError(
          `The methods can't be compared: ${answer.unavailable}.`,
        );
      }
      const [first, ...rest] = answer.previews;
      if (!first) {
        throw new DocumentError(
          "The methods can't be compared: the window stopped before the first, as another comparison began.",
        );
      }
      const mm = (value: number) => Math.round(value * 10) / 10;
      const { mode: _mode, ...adjustments } = answer.raster;
      return {
        image: first.png,
        more: rest.map((each) => ({ image: each.png })),
        text:
          `${picture.name} engraved at ${answer.lines} lines per mm, ${view === "detail" ? "its middle at the real dots" : "whole"}, in this order: ${answer.previews.map((each, at) => `${at + 1} ${each.mode}`).join(", ")}; ${Object.keys(adjustments).length > 0 ? `with ${JSON.stringify(adjustments)}` : "as it came"}` +
          (answer.whole
            ? "."
            : `, of its middle ${mm(answer.area.width)} × ${mm(answer.area.height)} mm, as it is large.`) +
          " The window shows them in its sheet Compare, where the user picks one; engrave_picture with that mode applies it.",
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "outline_stroke",
    title: "Outline the stroke",
    description:
      "Turns the stroke of each shape, named by ids or names, into the area that it covers: a filled path in the colour of the stroke, without one, in the place of the shape, as a laser cuts or engraves a line of a width. Returns the ids of the new paths and the box of them all in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
    },
    readOnly: false,
    run: (workspace, { ids }) =>
      geometryStep(workspace, { kind: "stroke", ids }),
  }),
  tool({
    name: "search_icons",
    title: "Search the icons",
    description:
      "Finds icons of the library of Promptline, the free icons of Lucide, by words in English or German, such as heart, Herz, tree or arrow down; without words, the popular ones. Returns their names, the best first, with the words they are found by; add_icon puts one into the drawing.",
    input: {
      query: z
        .string()
        .describe("Words, such as heart or Herz; empty for the popular ones"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe("How many at most, 20 unless given"),
    },
    readOnly: true,
    run: async (workspace, { query, limit }) => ({
      icons: searchIcons(await iconsOf(workspace), query, limit ?? 20).map(
        ({ name, tags }) => ({ name, tags }),
      ),
    }),
  }),
  tool({
    name: "add_icon",
    title: "Add an icon",
    description:
      "Puts an icon of the library into the drawing, icon by its name from search_icons or by a word, such as heart or Herz, which takes the icon that fits best: as the area that its lines cover, a filled black path to cut or engrave, size mm wide and high (30 unless given), on a plate, the one that the window shows unless plate names another by its number or name: its top left corner at x, y from the top left corner of that plate, as list_parts gives the boxes of parts, else in the middle of the plate; on the layer given or the top one that is neither locked nor hidden, named name, else as the icon. Returns its id, the name of the icon, its plate and its box in mm on the canvas, as get_document gives boxes.",
    input: {
      icon: z
        .string()
        .min(1)
        .optional()
        .describe("The name of the icon from search_icons, or a word"),
      name: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The name of the new object, such as Herz innen; without icon, the icon to take",
        ),
      x: mm("How far right of the plate's left edge").optional(),
      y: mm("How far below the plate's top edge").optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
      size: mm("The width and the height").positive().max(1000).optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: async (workspace, args) => {
      // Before icon came, name was the icon; it is the name of the object with one.
      const asked = args.icon ?? args.name;
      if (!asked) {
        throw new DocumentError(
          "Give icon, the name of the icon from search_icons or a word.",
        );
      }
      const icons = await iconsOf(workspace);
      const wanted = asked.trim().toLowerCase();
      const icon =
        icons.find((each) => each.name === wanted) ??
        searchIcons(icons, wanted, 1)[0];
      if (!icon) {
        throw new DocumentError(
          `No icon fits "${asked}"; search_icons finds them by other words.`,
        );
      }
      const document = workspace.history.document;
      const layer = targetLayer(document, args.layer);
      const size = args.size ?? ICON_SIZE;
      // Its place on the plate, as the parts of list_parts have theirs.
      const plate =
        args.plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, args.plate);
      const board = plateArtboard(document, plate);
      const { added, ...box } = await geometryStep(workspace, {
        kind: "icon",
        ids: [],
        icon: { name: icon.name, nodes: icon.nodes },
        place: {
          x: plateLeft(document, plate) + (args.x ?? (board.width - size) / 2),
          y: plateTop(document, plate) + (args.y ?? (board.height - size) / 2),
          size,
          layer,
          ...(args.icon && args.name ? { name: args.name } : {}),
        },
      });
      return { id: added[0], icon: icon.name, plate: plate + 1, ...box };
    },
  }),
  tool({
    name: "list_fonts",
    title: "List the fonts",
    description:
      'Names the fonts that a text can take: Inter, which Promptline brings, its single-line fonts, whose letters are single strokes that the laser engraves as lines on a layer that scores (fast, and fine on metal, glass or small letters), those that the document keeps, which go with its file, and those of this computer, each style by its name, such as "Arial" and "Arial Bold". It answers at once: the names of the fonts of this computer are kept between the starts of Promptline, and each call reads only the font files that came or changed since, so a font installed a moment ago is listed too.',
    input: {},
    readOnly: true,
    run: async (workspace) => ({
      promptline: [FONT_FAMILY],
      singleLine: SINGLE_LINE_FAMILIES,
      document: Object.keys(workspace.history.document.fonts ?? {}),
      computer: ((await workspace.fonts?.families()) ?? []).map(
        (each) => each.family,
      ),
    }),
  }),
  tool({
    name: "add_text",
    title: "Write a text",
    description:
      'Writes a text from its top left corner at x, y (on the canvas, or from the top left corner of plate where plate is given), or into free space: in names a part of list_parts, a closed shape or a group by its id or name, such as the lid, else the plate given or the one shown, and the text goes into the free space there, clear of the edge, of holes and of what lies there by margin (2 mm unless given): with anchor centre (the default) in the middle of the largest free area, as "centred in the free space of the lid" asks, or as near to a side or a corner as the free space lets, such as top-left for "top left with a margin of 5 mm"; where it fits nowhere, the call is refused with the size of the largest free area. In a font (Inter unless given; list_fonts names the others) and a size of font in mm (10 unless given), or as high as its capitals are to be: for letters 12 mm high give capHeight 12, which sets the size of the font that gives that in the font; filled black unless a fill is given. In a single-line font (list_fonts names them), as to engrave letters as lines, the text is a black stroke of 0.2 mm without fill, on a layer that scores unless a layer is given, a new one where there is none. The text goes out as its outline, as a path, which xTool Studio takes. Returns its id, its layer and the box of its letters: x, y, width and height in mm on the canvas; placed in free space, also what it went into, its plate and the largest free area there.',
    input: {
      text: z.string().min(1).describe("The words; a new line starts a line"),
      x: mm(
        "The horizontal position: on the canvas, or from the left edge of plate",
      ).optional(),
      y: mm(
        "The vertical position: on the canvas, or from the top edge of plate",
      ).optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name: x and y count from its top left corner; without x and y, the text goes into its free space",
        ),
      in: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A part of list_parts, a closed shape or a group, by its id or name, such as the lid: the text goes into its free space",
        ),
      anchor: z
        .enum(ANCHORS)
        .optional()
        .describe(
          "Where in the free space: centre (the default), in the middle of its largest free area, or a side or a corner, as near to it as the free space lets",
        ),
      margin: mm(
        "How far the text keeps from the edge, from holes and from what lies there, 2 unless given",
      )
        .nonnegative()
        .max(100)
        .optional(),
      fontSize: mm("The size of the font").positive().optional(),
      capHeight,
      fontFamily,
      ...textLayout,
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const family = args.fontFamily ?? FONT_FAMILY;
      return then(
        fontFor(workspace, workspace.history.document, family),
        (font) => {
          const document = workspace.history.document;
          const id = newId(document, "text");
          const layout = layoutOf(args);
          const single = isSingleLine(family);
          const fontSize =
            args.capHeight === undefined
              ? (args.fontSize ?? 10)
              : sizeForCaps(font, args.capHeight);
          if (args.name !== undefined) {
            checkFreeName(document, args.name, id);
          }
          const given = args.x !== undefined || args.y !== undefined;
          const free =
            args.in !== undefined ||
            args.anchor !== undefined ||
            args.margin !== undefined ||
            (args.plate !== undefined && !given);
          if (free && given) {
            throw new DocumentError(
              "Give x and y, or a place in free space with in, plate, anchor or margin, not both.",
            );
          }
          if (!free && (args.x === undefined || args.y === undefined)) {
            throw new DocumentError(
              "Give x and y, or in, plate or anchor, which put the text into free space.",
            );
          }
          const d = outlineOf(font, args.text, fontSize, layout);
          // Where it goes: at x, y, from the plate's corner where one is named, or into
          // free space by the box of its letters.
          let at: [number, number];
          let placed: Omit<ReturnType<typeof freePlace>, "x" | "y"> | null =
            null;
          if (free) {
            // Some letter draws, or outlineOf refused the text.
            const { loops, lines } = outlinesOfData(d);
            const letters = boundsOf([...loops, ...lines]) as Bounds;
            const { x, y, ...where } = freePlace(workspace, letters, args);
            at = [x, y];
            placed = where;
          } else {
            const plate =
              args.plate === undefined
                ? null
                : plateNamed(document, args.plate);
            at = [
              (args.x as number) +
                (plate === null ? 0 : plateLeft(document, plate)),
              (args.y as number) +
                (plate === null ? 0 : plateTop(document, plate)),
            ];
          }
          const object: DrawObject = {
            id,
            kind: "text",
            name: args.name ?? id,
            transform: [1, 0, 0, 1, at[0], at[1]],
            style: single
              ? {
                  fill: null,
                  stroke: args.stroke ?? args.fill ?? "#000000",
                  strokeWidth:
                    args.strokeWidth && args.strokeWidth > 0
                      ? args.strokeWidth
                      : SINGLE_LINE_STROKE,
                }
              : painted(
                  { fill: "#000000", stroke: null, strokeWidth: 0 },
                  args,
                ),
            process: null,
            text: args.text,
            fontFamily: family,
            fontSize,
            ...layout,
            d,
          };
          // A text of single strokes goes on a layer that scores, a new one where
          // there is none open.
          const scoring =
            single && !args.layer
              ? document.layers.find(
                  (each) =>
                    each.process === "score" && each.visible && !each.locked,
                )
              : undefined;
          const layer =
            single && !args.layer
              ? (scoring?.id ?? newId(document, "layer"))
              : targetLayer(document, args.layer);
          const index =
            document.layers.find((each) => each.id === layer)?.objects.length ??
            0;
          const after = step(workspace, `Write ${object.name}`, [
            ...(single && !args.layer && !scoring
              ? [
                  {
                    type: "add-layer" as const,
                    layer: newLayer(workspace, layer, "Score", "score"),
                    index: document.layers.length,
                  },
                ]
              : []),
            { type: "add-object", object, layer, index },
          ]);
          return {
            id,
            layer,
            ...(args.capHeight === undefined ? {} : { fontSize }),
            ...boxAfter(after, [id]),
            ...(placed
              ? {
                  placed: {
                    in: placed.into,
                    plate: placed.plate + 1,
                    free: placed.free,
                  },
                }
              : {}),
          };
        },
      );
    },
  }),
  tool({
    name: "set_parameter",
    title: "Set a parameter",
    description:
      'Sets a named parameter of the document to a number or a formula of other parameters, such as 4 or thickness*2 + kerf, or takes it away with null. A formula has + - * / ^, brackets, pi, sqrt, abs, round, floor, ceil, sin, cos and tan (in degrees), and min and max, whose values a semicolon parts, as a comma writes a decimal number: max(10; width/2). Every field of an object whose formula names it is computed again in the same step, as decision 0040 decides: a request such as "make it for 4 mm plywood" changes one parameter. With rename, it gets another name, in every formula that has it as well, in place of a new parameter and the old one taken away. A loop among the parameters is refused with its chain, and a value that a field or a shape can\'t take, such as a width of 0, with the object that it names.',
    input: {
      name: z
        .string()
        .describe("Letters, digits and underscores, a letter first"),
      expression: z
        .string()
        .nullable()
        .optional()
        .describe(
          "A number or a formula, or null; with rename, only to change it",
        ),
      description: z.string().optional(),
      rename: z
        .string()
        .optional()
        .describe("Its new name, which every formula that has it takes over"),
    },
    readOnly: false,
    run: (workspace, { name, expression, description, rename }) => {
      if (expression === undefined && rename === undefined) {
        throw new DocumentError("Give the expression, or rename.");
      }
      let { document } = workspace.history;
      const operations: Operation[] = [];
      let label = "";
      const take = (edit: ReturnType<typeof parameterEdit>) => {
        if (typeof edit === "string") {
          throw new DocumentError(edit);
        }
        if (edit) {
          operations.push(...edit.operations);
          document = applyAll(document, edit.operations).document;
          label ||= edit.label;
        }
        return edit ? edit.operations.length - 1 : 0;
      };
      if (
        rename !== undefined &&
        !Object.hasOwn(document.parameters ?? {}, name)
      ) {
        throw new DocumentError(`The document has no parameter ${name}.`);
      }
      let changed = 0;
      if (rename !== undefined) {
        // The new name and the old one are one parameter, which doesn't count as a change.
        changed += Math.max(
          0,
          take(renameParameterEdit(document, name, rename)) - 1,
        );
      }
      if (expression !== undefined) {
        changed += take(
          parameterEdit(document, rename ?? name, expression, description),
        );
      }
      if (operations.length > 0) {
        step(workspace, label, operations);
      }
      return {
        parameters: parameterList(workspace.history.document),
        changed,
      };
    },
  }),
  tool({
    name: "add_finger_box",
    title: "Add a box with finger joints",
    description:
      "Adds the panels of a box with finger joints for the laser, as closed outlines to cut in a row from x, y: the bottom, the front, the back, the left and the right wall, and a lid where wanted: glued on by its fingers, or with hinged a plain lid that lies on the walls, flat along their top, for a hinge of add_mechanism. Sizes are inside unless outer is true; the fingers are about three times the thickness wide unless given, never narrower than the thickness, and walls lower than three thicknesses outside meet edge to edge at the corners, without fingers there; the outlines grow by half the kerf so that the joints sit tight; leave kerf out where the layer to cut has a kerf, as set_material sets it, which the export makes up for then. The panels come as a group under the name, on the top open layer, with the process cut. Returns the ids.",
    input: {
      width: mm("The width"),
      depth: mm("The depth"),
      height: mm("The height"),
      thickness: mm("The thickness of the material").positive(),
      finger: mm("About how wide a finger is").positive().optional(),
      kerf: mm("The width of the cut of the laser").nonnegative().optional(),
      lid: z.boolean().optional(),
      hinged: z
        .boolean()
        .optional()
        .describe(
          "Whether the lid lies on top without fingers, for a hinge; a lid with it",
        ),
      outer: z.boolean().optional().describe("Whether the sizes are outside"),
      x: mm(`The left edge of the row of panels, ${unlessGiven()}`).optional(),
      y: mm(`The top edge of the row of panels, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { x, y, name, layer: chosen, ...given }) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      // A hinged lid is a lid.
      const size = given.hinged ? { ...given, lid: true } : given;
      let made: ReturnType<typeof boxEdit>;
      try {
        made = boxEdit(document, size, {
          ...newPlace(workspace, { x, y }),
          layer: targetLayer(document, chosen),
          ...(name === undefined ? {} : { name }),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return { group: made.group, panels: made.panels };
    },
  }),
  tool({
    name: "update_box",
    title: "Change a box with finger joints",
    description:
      "Changes the numbers of a box that add_finger_box made: those given, while the others stay. Its panels are drawn again from them in a row from where the first one is, a lid added or taken away. Returns the ids of the panels.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      width: mm("The width").optional(),
      depth: mm("The depth").optional(),
      height: mm("The height").optional(),
      thickness: mm("The thickness of the material").positive().optional(),
      finger: mm("About how wide a finger is").positive().optional(),
      kerf: mm("The width of the cut of the laser").nonnegative().optional(),
      lid: z.boolean().optional(),
      hinged: z
        .boolean()
        .optional()
        .describe(
          "Whether the lid lies on top without fingers, for a hinge; a lid with it",
        ),
      outer: z.boolean().optional().describe("Whether the sizes are outside"),
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "box");
      const given = Object.fromEntries(
        Object.entries(changes).filter(([, value]) => value !== undefined),
      );
      let made: ReturnType<typeof boxRebuild>;
      try {
        made = boxRebuild(document, group.id, {
          ...group.box,
          ...given,
          ...(given.hinged === true ? { lid: true } : {}),
          ...(given.lid === false ? { hinged: false } : {}),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      const after = workspace.history.document;
      return {
        group: group.id,
        panels: after.layers.flatMap((layer) =>
          layer.objects.filter((id) => after.objects[id]?.group === group.id),
        ),
      };
    },
  }),
  tool({
    name: "add_mechanism",
    title: "Add a hinge, a latch or a number lock",
    description: `Adds a kit of parts to cut that moves, drawn from a few numbers and sized by the thickness of the material, with play for what turns or slides and a kerf where given: a pin-hinge for a lid (knuckles on the lid and on the back of a box in turn, all one shape, and a square pin cut from the sheet, or the hole for a round pin that is bought), a latch (a bolt in a track on the front of a box that slides up into a keeper on its lid, with a knob and a grip), or a number-lock (a disc with the digits 0 to 9 scored on it for each digit of its code on a square axle between two side plates, washers between them, and a bar that drops into their notches when the code is set). Use it instead of drawing hinges, latches or locks from shapes: every part keeps at least the web that its material keeps round a hole and beside a slot, and numbers that leave less are refused with the least value that works; a fit that would not move is refused too. The parts come in rows as a group that keeps the numbers, the digits as a score path, on the top open layer unless a layer is given; update_mechanism changes the numbers, assemble_parts puts the kit on its box in 3D with its joints. A pin hinge goes on a box whose lid lies on top (add_finger_box with hinged). Numbers left out take those of the kind for the thickness: ${MECHANISM_DEFAULTS["pin-hinge"].knuckles} knuckles opening ${MECHANISM_DEFAULTS["pin-hinge"].opening}°; a bolt ${MECHANISM_DEFAULTS.latch.width} × ${MECHANISM_DEFAULTS.latch.length} mm sliding ${MECHANISM_DEFAULTS.latch.travel} mm; the code ${MECHANISM_DEFAULTS["number-lock"].code} on discs of ${MECHANISM_DEFAULTS["number-lock"].diameter} mm; a play of ${CLEARANCE} mm. One step that undo takes back. Returns the ids, how each pin, axle, bolt and bar fits in its hole, and the least web of the material.`,
    input: {
      kind: z.enum(MECHANISM_KINDS),
      thickness: mm("The thickness of the material").positive().max(20),
      ...mechanismInput,
      x: mm(`The left edge of the rows of parts, ${unlessGiven()}`).optional(),
      y: mm(`The top edge of the rows of parts, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { kind, thickness, x, y, name, layer, ...given }) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      const m = checkedMechanism({
        ...mechanismDefaults(kind, thickness),
        ...definedOf(given),
      } as Mechanism);
      let made: ReturnType<typeof mechanismEdit>;
      try {
        made = mechanismEdit(document, m, {
          ...newPlace(workspace, { x, y }),
          layer: targetLayer(document, layer),
          ...(name === undefined ? {} : { name }),
        });
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return mechanismAnswer(workspace.history.document, made.group, m);
    },
  }),
  tool({
    name: "update_mechanism",
    title: "Change a hinge, a latch or a number lock",
    description:
      "Changes the numbers of a hinge, a latch or a number lock that add_mechanism made: those given, while the others stay; its kind stays. Its parts are drawn again from them in rows from where the first one is, parts added or taken away. Refuses numbers that leave a web thinner than the material keeps, or a fit that would not move, with the least value that works. One step that undo takes back. Returns the ids, the fits and the least web.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      thickness: mm("The thickness of the material").positive().optional(),
      ...mechanismInput,
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "mechanism");
      const m = checkedMechanism({
        ...group.mechanism,
        ...definedOf(changes),
      } as Mechanism);
      let made: ReturnType<typeof mechanismRebuild>;
      try {
        made = mechanismRebuild(document, group.id, m);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return mechanismAnswer(workspace.history.document, group.id, m);
    },
  }),
  tool({
    name: "add_living_hinge",
    title: "Cut a living hinge into a part by its bend",
    description:
      "Cuts the slits of a living hinge into a part where it bends, from how it bends: the inside radius of the bend and its angle, for the thickness of the material. The slits reach as far along the part as the middle of the material runs round the bend, (radius + thickness / 2) × angle, across the whole part where it bends and out over both of its edges, in columns at least as far apart and with bridges at least as long as the material keeps whole. The line of the bend runs down the part (the part bends side to side) unless across; it lies in the middle of the part unless at gives where, in mm on the artboard. Refuses a bend tighter than the material bends, slits that run over the edge of the part, and webs thinner than the material keeps, with the least value that works. The slits come as a path of the hinge generator on the layer of the part, in its group, after it; update_shape changes their numbers. One step that undo takes back. Returns the id, the numbers of the slits, and freeRadius, the inside radius in mm from which on the slits leave room for the bend: below it, tell the user to try the bend on a scrap first.",
    input: {
      id: z.string().describe("The id or the name of the part"),
      radius: mm("The inside radius of the bend").positive(),
      angle: z
        .number()
        .positive()
        .max(360)
        .describe("How far it bends, in degrees"),
      thickness: mm(
        "The thickness of the material; that of the drawing's material unless given",
      )
        .positive()
        .optional(),
      line: z
        .enum(BEND_LINES)
        .optional()
        .describe(
          "Which way the line of the bend runs on the part: down unless across",
        ),
      at: mm(
        "Where the middle of the bend lies on the artboard: across for a line down, down for a line across",
      ).optional(),
      spacing: mm("How far apart the columns of slits lie")
        .positive()
        .optional(),
      bridge: mm("How long the bridges between two slits are")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id: wanted, thickness, ...bend }) => {
      const document = workspace.history.document;
      const [id] = idsOf(document, [wanted]);
      const t = thickness ?? buildThickness(document, libraryOf(workspace));
      if (t === null) {
        throw new DocumentError(
          "The drawing has no material that says its thickness: give the thickness.",
        );
      }
      const made = livingHingeEdit(document, id as string, {
        thickness: t,
        ...bend,
      });
      step(workspace, made.label, made.operations);
      return {
        id: made.id,
        slits: made.hinge.generator,
        length: made.hinge.flex,
        freeRadius: freeRadius(
          t,
          made.hinge.generator.spacing,
          layerHolding(document, id as string).kerf,
        ),
      };
    },
  }),
  tool({
    name: "add_folding",
    title: "Add a folding box, card or envelope",
    description:
      "Adds a thing of paper or board that folds, as one closed outline to cut and the lines to fold along, with its top left corner at x, y: a box (kind box) with a tuck at each end, by its length, width and height inside, the thickness of the board and the width of the glue flap; a greeting card (kind card) folded once, by its size folded and whether it folds at its side or at its top; or an envelope (kind envelope) for a card of the width and height given, with 3 mm of room on each side. With text, the C1 draws words in one line of a single-line font, centred on the front once folded: a name on the right half of a card that folds at its side, the lower half of one that folds at its top, in gold foil with its hot foil pen; an address on the panel of an envelope whose flaps fold behind it, with its pen; each on a layer that scores with that tool, a new one where there is none, while the folds go on a layer that embosses. Numbers left out take those of a small carton of 0.4 mm board, 60 × 40 × 100 mm with a glue flap of 12 mm, or of a card of A6, 105 × 148 mm, or 148 × 105 mm for its envelope, which opens at the top and fits onto A4 so; numbers that the kind doesn't take are left out. The outline goes on the first layer that cuts and the folds on the first layer that scores, each a new layer where there is none: the C1 presses the folds with its scoring tool, the X1 engraves them lightly. The two come as a group that keeps the numbers, which update_folding changes. Returns the ids.",
    input: {
      kind: z.enum(FOLDING_KINDS),
      length: mm("The length of a box inside")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      width: mm(
        "The width of a box inside, of a card folded, or of the card that goes into an envelope",
      )
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      height: mm("The height, as the width")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      thickness: mm("The thickness of the board of a box")
        .nonnegative()
        .optional(),
      glue: mm("How wide the glue flap of a box is").positive().optional(),
      fold: z.enum(CARD_FOLDS).optional().describe("Where a card folds"),
      x: mm(`The left edge, ${unlessGiven()}`).optional(),
      y: mm(`The top edge, ${unlessGiven()}`).optional(),
      name: z.string().optional(),
      text: z
        .string()
        .min(1)
        .optional()
        .describe(
          "Words that the C1 draws in one line on the front of a card, such as a name, or on an envelope, such as an address; a new line starts a line",
        ),
      font: z
        .string()
        .optional()
        .describe(
          `The single-line font of the words: ${SINGLE_LINE_FAMILIES.join(", ")}; Hershey Script on a card, EMS Readability on an envelope unless given. A font of outlines is refused, as the pen or the foil would draw each letter twice`,
        ),
      tool: z
        .enum(FOLDING_TEXT_TOOLS)
        .optional()
        .describe(
          "The tool of the C1 that draws the words: foil-line, the hot foil pen, on a card, pen-line, the pen, on an envelope unless given, or emboss-line",
        ),
      foil: z
        .enum(FOILS)
        .optional()
        .describe("The foil of the hot foil pen, gold unless given"),
      pen: z
        .enum(PENS)
        .optional()
        .describe("The colour of the pen, black unless given"),
      capHeight: mm(
        "How high the capitals of the words are, 8 on a card and 4 on an envelope unless given; smaller where they don't fit the front",
      )
        .positive()
        .max(100)
        .optional(),
    },
    readOnly: false,
    run: (
      workspace,
      { kind, x, y, name, text, font, tool, foil, pen, capHeight, ...given },
    ) => {
      const document = workspace.history.document;
      if (name !== undefined) {
        checkFreeName(document, name, "");
      }
      const folding = keptFolding({
        ...FOLDING_DEFAULTS[kind],
        ...Object.fromEntries(
          Object.entries(given).filter(([, value]) => value !== undefined),
        ),
      } as Folding);
      if (text !== undefined && kind === "box") {
        throw new DocumentError(
          "Words go on a card or an envelope, not on a box: write on a box with add_text.",
        );
      }
      const words =
        text === undefined || kind === "box"
          ? null
          : {
              ...FOLDING_TEXT_DEFAULTS[kind],
              text,
              ...(font === undefined ? {} : { font }),
              ...(tool === undefined ? {} : { tool }),
              ...(foil === undefined ? {} : { foil }),
              ...(pen === undefined ? {} : { pen }),
              ...(capHeight === undefined ? {} : { capHeight }),
            };
      let made: ReturnType<typeof foldingWithTextEdit>;
      try {
        made = foldingWithTextEdit(
          document,
          folding,
          {
            ...newPlace(workspace, { x, y }),
            ...(name === undefined ? {} : { name }),
          },
          words,
        );
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return {
        group: made.group,
        outline: made.ids[0],
        folds: made.ids[1],
        ...(made.text ? { text: made.text } : {}),
      };
    },
  }),
  tool({
    name: "update_folding",
    title: "Change a folding box, card or envelope",
    description:
      "Changes the numbers of a folding box, card or envelope that add_folding made: those given, while the others stay. Its outline and its folds are drawn again where they are. Returns the ids.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      length: mm("The length of a box inside")
        .positive()
        .max(MAX_FOLDING)
        .optional(),
      width: mm("The width").positive().max(MAX_FOLDING).optional(),
      height: mm("The height").positive().max(MAX_FOLDING).optional(),
      thickness: mm("The thickness of the board of a box")
        .nonnegative()
        .optional(),
      glue: mm("How wide the glue flap of a box is").positive().optional(),
      fold: z.enum(CARD_FOLDS).optional().describe("Where a card folds"),
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "folding");
      const folding = keptFolding({
        ...group.folding,
        ...Object.fromEntries(
          Object.entries(changes).filter(([, value]) => value !== undefined),
        ),
      } as Folding);
      let made: ReturnType<typeof foldingRebuild>;
      try {
        made = foldingRebuild(document, group.id, folding);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      step(workspace, made.label, made.operations);
      return { group: group.id, folding };
    },
  }),
  // Papercraft: a 3D model unfolded into the paper of a net (papercraft.ts).
  tool({
    name: "unfold_model",
    title: "Unfold a 3D model into papercraft",
    description:
      "Unfolds a 3D model into papercraft: its faces laid flat into pieces without overlap, as large and as few as fit the sheet, with a glue tab on one side of each cut edge, mountain and valley folds told apart, and the same small number on both sides of each cut edge. The model is one of: a shape (box, prism, pyramid, cylinder, cone, icosphere or ball, low-poly by its sides, rings or detail; numbers left out take a small one), a file of STL, OBJ, PLY, 3MF, AMF or GLB sent with a message of the chat (file; an OBJ's MTL and pictures sent with it give colours and pictures), a picture of the drawing (picture: the model of 3D that it holds, as add_3d_model made, else one of its subject that TripoSR makes here first, in some seconds on the graphics card or minutes on the processor, so that a photo of a figure or an animal becomes papercraft; a photo on a busy background loses it to ISNet first), the body that SolidCraft has open (solidcraft, body names one where it has several), or the drawing's own 3D view (design: the hull round its parts put together, or one part as a plate). A detailed model is simplified to `faces` triangles, 300 unless given. The size is the model's longest side in mm (size), as large as the sheet takes it (fit), else as the model is. The paper goes onto sheets of the machine: the C1 (machine c1) cuts the outline, presses the folds with its scoring tool and prints the numbers, on its 12-inch mat (sheet mat) or A4 or A3; the X1 (x1) cuts, engraves the folds lightly, or perforates them (folds perforate), and engraves the numbers, on A4 or A3; the O1 (o1) prints everything to cut out by hand. print colors prints each face in its colour, the model's or `color` shaded; print picture prints an OBJ's picture on its faces, on the C1 or the O1. Each piece is a group; the window shows each piece as it is laid and each way that the nesting tries. Returns the groups, the sheets it takes, and what to tell the user.",
    input: {
      shape: z
        .enum(SHAPE_KINDS)
        .optional()
        .describe("A simple shape to unfold"),
      width: mm("A box's width").positive().max(MAX_SHAPE).optional(),
      depth: mm("A box's depth").positive().max(MAX_SHAPE).optional(),
      height: mm("The height of a shape").positive().max(MAX_SHAPE).optional(),
      diameter: mm(
        "The diameter round the base of a prism, pyramid, cylinder or cone, or of a ball",
      )
        .positive()
        .max(MAX_SHAPE)
        .optional(),
      top: mm("The diameter round the top of a cone, 0 for a point")
        .nonnegative()
        .max(MAX_SHAPE)
        .optional(),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_SIDES)
        .optional()
        .describe(
          "How many sides a prism, pyramid, cylinder or cone has, or a ball round its middle",
        ),
      rings: z
        .number()
        .int()
        .min(2)
        .max(MAX_RINGS)
        .optional()
        .describe("How many rings a ball has from pole to pole"),
      detail: z
        .number()
        .int()
        .min(0)
        .max(MAX_DETAIL)
        .optional()
        .describe(
          "How often an icosphere's triangles are split, 0 for 20 faces",
        ),
      file: z
        .string()
        .optional()
        .describe(
          "A file of STL, OBJ, PLY, 3MF, AMF or GLB sent with a message of the chat, by its path",
        ),
      picture: z
        .string()
        .optional()
        .describe(
          "A picture of the drawing by its id or name: its model of 3D, or one of its subject made here by TripoSR first",
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe("Unfold the body that SolidCraft has open"),
      body: z
        .string()
        .optional()
        .describe("The body of SolidCraft by its name"),
      design: z
        .boolean()
        .optional()
        .describe("Unfold the drawing's own 3D view"),
      part: z
        .string()
        .optional()
        .describe("One part of the 3D view by its id or name"),
      machine: z.enum(PAPER_MACHINES).optional().describe("c1 unless given"),
      sheet: z
        .enum(PAPER_SHEETS)
        .optional()
        .describe("The C1's mat, else A4, unless given"),
      folds: z.enum(FOLD_LINES).optional().describe("score unless given"),
      print: z.enum(PRINTS).optional().describe("none unless given"),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional()
        .describe("The colour of faces that the model gives none, as #rrggbb"),
      tabs: z.boolean().optional().describe("Glue tabs, true unless given"),
      numbers: z
        .boolean()
        .optional()
        .describe("Numbers of the edges, true unless given"),
      size: mm("The model's longest side")
        .min(MIN_SIZE)
        .max(MAX_SIZE)
        .optional(),
      fit: z.boolean().optional().describe("As large as the sheet takes it"),
      faces: z
        .number()
        .int()
        .min(MIN_FACES)
        .max(MAX_FACES)
        .optional()
        .describe("The most triangles that a detailed model keeps"),
      name: z.string().min(1).max(200).optional(),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const {
        shape,
        file,
        picture,
        solidcraft,
        body,
        design,
        part,
        width,
        depth,
        height,
        diameter,
        top,
        sides,
        rings,
        detail,
        ...ask
      } = input;
      const numbers = {
        width,
        depth,
        height,
        diameter,
        top,
        sides,
        rings,
        detail,
      };
      const sources: PaperSource[] = [
        ...(shape
          ? [
              {
                kind: "shape" as const,
                shape: {
                  kind: shape,
                  ...Object.fromEntries(
                    Object.entries(numbers).filter(
                      ([, value]) => value !== undefined,
                    ),
                  ),
                },
              },
            ]
          : []),
        ...(file === undefined ? [] : [{ kind: "file" as const, file }]),
        ...(picture === undefined
          ? []
          : [
              {
                kind: "picture" as const,
                id: objectId(workspace.history.document, picture),
              },
            ]),
        ...(solidcraft ? [{ kind: "solidcraft" as const, body }] : []),
        ...(design ? [{ kind: "design" as const, part }] : []),
      ];
      if (sources.length !== 1) {
        throw new DocumentError(
          "Give one model to unfold: a shape, a file, a picture, solidcraft or design.",
        );
      }
      // The body of SolidCraft would wait behind what SolidCraft does.
      if (solidcraft) {
        notBusy(workspace.solidcraft);
      }
      const attachment = workspace.attachment;
      const made = await makePaper(
        {
          history: workspace.history,
          commit: (label, operations) => {
            step(workspace, label, operations);
          },
          file: attachment && {
            read: attachment,
            beside: (of, name) => besideFile(attachment, of, name),
          },
          solidcraft: workspace.papercraft?.solidcraft,
          image3d:
            workspace.image3d &&
            ((src) =>
              (workspace.image3d as NonNullable<Workspace["image3d"]>)(
                src,
                "local",
              )),
          model: () =>
            solidModel(workspace.history.document, libraryOf(workspace)),
          pixels: workspace.papercraft?.pixels,
          work: workspace.work ?? inlineWork,
          nesting: nestingOf(workspace),
          show: (look) => workspace.progress?.(look),
        },
        { ...ask, source: sources[0] as PaperSource },
      );
      if (!made) {
        throw new DocumentError(
          "The drawing changed while the model unfolded, so nothing was added: ask again.",
        );
      }
      // Where the paper lies after the sheets that the drawing fills, the user watches it there.
      if (made.plate > 0) {
        showPlateIn(workspace, made.plate);
      }
      return made;
    },
  }),
  tool({
    name: "make_flat_parts",
    title: "Take a 3D model apart into flat parts",
    description:
      "Takes a model of 3D apart into flat parts for the laser, lays them onto plates and puts them together in the 3D view, in one step: a file of STL, 3MF, OBJ, AMF, PLY or GLB sent with a message of the chat (file; a STEP is exported as one of them first), the model that an object of the drawing holds (picture, as add_3d_model made it), a round body that you describe as shapes (solid), or the body that SolidCraft has open (solidcraft; body names one of several). Each board becomes a part with its outline, its holes and what is carved into it as an engraving, named as the file names it. A model in one piece, such as a box, comes apart into its boards; boards that take the same place get fingers at corners, tabs in slots where one ends on another, or half a slot each where they cross. A body that is no board, such as a vase, comes apart into layers as thick as the sheet, each with the line where the next one stands. sheet is the thickness of the material in mm: the drawing's, else that of the model's boards, unless given; boards drawn for another become as thick as it, their fingers and slots made anew, while the model stays as large; keep leaves them as drawn and glues one as thick as two sheets of them. size makes the model so long along its longest side; scale makes all of it so large that its boards are as thick as sheet. letters scores each part's letter where the piece hides it, as label_parts does; for layers unless given. A part of another thickness goes onto a plate of its own; a rod is named to buy. Refuses a model whose parts are larger than the plate, with the size that fits. Returns the parts with their ids and sizes, what became of each body, the plates with their sheets, and notes to tell the user. The parts stand together already: offer_3d_view and make_assembly_guide take them without assemble_parts.",
    input: {
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of a model that the user sent with a message of the chat",
        ),
      picture: z
        .string()
        .optional()
        .describe("The id of an object of the drawing that holds a model"),
      solid: solidInput
        .optional()
        .describe(
          `A round body that you describe, such as an animal or a vase, for layers. ${SOLID_WORDS}`,
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe("Whether to take the body that SolidCraft has open"),
      body: z
        .string()
        .optional()
        .describe("The name of the body in SolidCraft, where it has several"),
      name: z
        .string()
        .min(1)
        .max(60)
        .optional()
        .describe(
          "What the parts are called that the file doesn't name; its own name unless given",
        ),
      sheet: mm("How thick the sheet is that the laser cuts")
        .min(FLAT_LIMITS.sheet[0])
        .max(FLAT_LIMITS.sheet[1])
        .optional(),
      size: mm("How long the longest side of the model becomes")
        .min(FLAT_LIMITS.size[0])
        .max(FLAT_LIMITS.size[1])
        .optional(),
      scale: z
        .boolean()
        .optional()
        .describe(
          "Whether the model becomes so large that its boards are as thick as sheet",
        ),
      keep: z
        .boolean()
        .optional()
        .describe(
          "Whether the boards stay as thick as the model has them where sheet is another; they become as thick as sheet unless given",
        ),
      way: z
        .enum(KIT_WAYS)
        .optional()
        .describe(
          "auto takes the boards as they are and the rest in layers, boards leaves the rest out, layers cuts all of it into layers",
        ),
      across: z
        .enum(UPS)
        .optional()
        .describe(
          "The axis that the layers are stacked along as the model stands: x to the right, y to the back, z up; the one with the fewest steps unless given",
        ),
      up: z
        .enum(UPS)
        .optional()
        .describe("The axis of the file that points up"),
      fingers: z
        .boolean()
        .optional()
        .describe(
          "Whether boards that take the same place get fingers, tabs and slots; true unless given",
        ),
      pins: mm(
        "How wide the holes for pins through the layers are; none unless given",
      )
        .min(FLAT_LIMITS.pins[0])
        .max(FLAT_LIMITS.pins[1])
        .optional(),
      letters: z
        .boolean()
        .optional()
        .describe("Whether each part gets its letter where the piece hides it"),
    },
    readOnly: false,
    run: async (
      workspace,
      { file, picture, solid, solidcraft, body, ...ask },
    ) => {
      const sources: FlatSource[] = [
        ...(file === undefined ? [] : [{ kind: "file" as const, file }]),
        ...(picture === undefined
          ? []
          : [
              {
                kind: "picture" as const,
                id: objectId(workspace.history.document, picture),
              },
            ]),
        ...(solid === undefined ? [] : [{ kind: "solid" as const, solid }]),
        ...(solidcraft ? [{ kind: "solidcraft" as const, body }] : []),
      ];
      if (sources.length !== 1) {
        throw new DocumentError(
          "Give one model to take apart: a file, a picture, a solid or solidcraft.",
        );
      }
      // The body of SolidCraft would wait behind what SolidCraft does.
      if (solidcraft) {
        notBusy(workspace.solidcraft);
      }
      return flatParts(workspace, {
        ...ask,
        source: sources[0] as FlatSource,
      });
    },
  }),
  tool({
    name: "make_board_kit",
    title: "Make a piece of boards",
    description:
      "Makes a piece of boards from where its boards are, such as a birdhouse, a shelf, an organizer, a stand or a house for dolls, in one step: where boards run into each other, it gives them fingers at a corner, tabs in slots where one ends on another, and half a slot each where they cross; it lays the parts onto plates and puts them together in the 3D view. Describe the piece whole, never its joints. In mm: x to the right, y to the back, z up, the floor z = 0. Draw each board as one sees it: seen from the top across x and up y, from the front across x and up z, from the side across y and up z, by rect or path, with holes; at says where its near face lies, its lower one in z, its front one in y or its left one in x, from where it is as thick as the sheet upward, to the back or to the right; more places make more of it. Give one that leans, such as a roof, by the corners of its lower face in space. Boards get joints only where they take the same place: at a corner, let both reach the outside; let a floor, a shelf or a divider reach through the wall to its outside. Boards that only touch are glued. A box of 100 × 80 × 60 outside of 3 mm: floor top rect [0,0,100,80] at 0; front and back front rect [0,0,100,60] at [0,77]; sides side rect [0,0,80,60] at [0,97]. To change a piece, call it again with all of its boards and the ids of the old parts in replaces. Returns the parts with their ids, the plates, fit: what is wrong with how they go together, such as a board that touches no other or lies in one, and notes to tell the user. Look at it with render_3d, then offer_3d_view. For a box alone, take add_finger_box; for a hinge or a lock, add_mechanism after it.",
    input: {
      name: z
        .string()
        .min(1)
        .max(60)
        .describe("What the piece is called, in the user's language"),
      boards: z
        .array(
          z.object({
            name: z
              .string()
              .min(1)
              .max(60)
              .describe("Its name for the guide, in the user's language"),
            seen: z.enum(VIEWS).optional().describe("How rect or path show it"),
            rect: z
              .tuple([z.number(), z.number(), z.number(), z.number()])
              .optional()
              .describe(
                "A rectangle: its lowest place across and up, then its highest",
              ),
            path: z
              .string()
              .optional()
              .describe(
                "Any other outline as SVG path data whose second numbers go up, with openings as further closed lines",
              ),
            holes: z
              .array(z.tuple([z.number(), z.number(), z.number().positive()]))
              .optional()
              .describe("Round holes: across, up and the diameter of each"),
            at: z
              .array(z.number())
              .min(1)
              .optional()
              .describe("Where its near face lies; a board for each place"),
            corners: z
              .array(z.tuple([z.number(), z.number(), z.number()]))
              .min(3)
              .optional()
              .describe(
                "Of a board that leans, the corners x, y, z of its lower face in their order, in place of seen, its outline and at",
              ),
            thickness: mm("How thick it is, where it is of another sheet")
              .min(FLAT_LIMITS.sheet[0])
              .max(FLAT_LIMITS.sheet[1])
              .optional(),
          }),
        )
        .min(1),
      sheet: mm(
        "How thick the sheet is; as the drawing's material unless given, else 3",
      )
        .min(FLAT_LIMITS.sheet[0])
        .max(FLAT_LIMITS.sheet[1])
        .optional(),
      fingers: z
        .boolean()
        .optional()
        .describe(
          "false ends one board at the other, to glue; true unless given",
        ),
      letters: z
        .boolean()
        .optional()
        .describe("Whether each part gets its letter where the piece hides it"),
      replaces: z
        .array(z.string())
        .optional()
        .describe(
          "The parts of the piece as it was, by their ids, which go in the same step",
        ),
    },
    readOnly: false,
    run: async (workspace, { boards, replaces = [], ...ask }) => {
      const { document } = workspace.history;
      const gone = [
        ...new Set(replaces.flatMap((ref) => namedOf(document, ref).ids)),
      ];
      noLocked(document, gone);
      const made = await flatParts(workspace, {
        ...ask,
        source: { kind: "boards", boards },
        names: { ...KIT_NAMES, step: "Build {name} from boards" },
        replaces: kitObjects(document, gone),
      });
      const placed = workspace.history.document;
      const fit = wrongFits(
        placed,
        buildThickness(placed, libraryOf(workspace)),
      );
      return {
        ...made,
        ...(fit.length > 0
          ? { fit: fit.map((problem) => problemText(problem, textOf("en"))) }
          : {}),
      };
    },
  }),
  tool({
    name: "set_artboard",
    title: "Set the artboard",
    description:
      "Sets the size of the artboard, or makes it the working area of a machine, which the export to xTool Studio and check_document then go by: x1 (the xTool X1, 615 × 320 mm), c1 (the C1, its mat of 304.8 × 304.8 mm), o1 (the O1 printer on its large board, 330 × 420 mm), o1-small (the O1 on its small board, 330 × 122 mm), o1-rotary and x1-rotary (the O1 and the X1 round a cup on their rotary attachments, which set_cup sizes), x1-crystal (the X1 with its UV laser inside a block of crystal, the artboard its front, which set_crystal sizes with its depth), or one of the user's own that list_machines names. The O1 prints and cuts nothing: a layer of print-and-cut, engrave-vector or engrave-raster prints in colour, with white under it; cut and score stay out of its job. A machine without a size takes its working area; with a size, the artboard keeps the machine's name, as for a turned artboard. A size without a machine is paper or a size of the user's. The plates after the first and the drafts of variants move with what lies on them, as their places go by the artboard's size.",
    input: {
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      machine: z
        .string()
        .optional()
        .describe("The id of the machine, such as x1, from list_machines"),
    },
    readOnly: false,
    run: (workspace, { width, height, machine }) => {
      const machines = allMachines(workspace.machines?.() ?? []);
      const named = machines.find((each) => each.id === machine);
      if (machine !== undefined && !named) {
        throw new DocumentError(
          `There is no machine ${machine}; list_machines names those there are: ${machines.map((each) => each.id).join(", ")}.`,
        );
      }
      const size =
        width !== undefined && height !== undefined
          ? { width, height }
          : named && width === undefined && height === undefined
            ? { width: named.width, height: named.height }
            : null;
      if (!size) {
        throw new DocumentError(
          "Give the width and the height of the artboard, or a machine, or both.",
        );
      }
      // A crystal stays as deep, with its margin and its points, as its front changes.
      const was = workspace.history.document.artboard;
      const crystal =
        named?.crystal && was.crystal ? { crystal: was.crystal } : {};
      // The cup goes along from one rotary attachment to the other.
      const moved =
        named && width === undefined ? movedCup(was, named.id) : null;
      const artboard = moved ?? {
        ...size,
        ...(named ? { machine: named.id } : {}),
        ...crystal,
      };
      step(workspace, "Set the artboard", [
        ...artboardOperations(workspace.history.document, artboard),
        ...(named?.rotary ? bedAway(workspace.history.document) : []),
      ]);
      return { artboard };
    },
  }),
  tool({
    name: "set_cup",
    title: "Lay the artboard round a cup",
    description:
      "Makes the artboard the surface of a cup, a tumbler, a bottle or a ring unrolled, which the O1 prints round or the X1 engraves round on its rotary attachment (machine o1-rotary or x1-rotary): as wide as the cup is round at its widest end, less the degrees that its handle takes, and as high as the design is long along the cup. top and bottom are the diameters where the top and the bottom of the artboard lie on the cup standing upright; give only top for a straight cylinder. Without a handle, the left and the right edge meet on the back of the cup, so a design that goes all round ends at both edges alike. A cup that tapers comes out narrower towards its narrow end by the percent returned; the export turns on xTool Studio's image correction for it, which widens each area and picture there. Draw upright, as the cup stands: the export turns the design as the X1 holds the cup. The X1's attachment, the RA3, is experimental: it scores and engraves and cuts nothing, grip and motorEnd say how it holds the cup, and check_document what it doesn't hold. In xTool Studio the user measures the cup on the device before it runs and checks where the design lies.",
    input: {
      top: mm("The diameter at the top of the artboard").positive(),
      bottom: mm(
        "The diameter at its bottom; the top's for a straight cylinder",
      )
        .positive()
        .optional(),
      length: mm("How long the print is along the cup").positive(),
      handle: z
        .number()
        .min(0)
        .max(180)
        .optional()
        .describe(
          "The degrees round the cup that its handle takes, which nothing prints on; 0 without one",
        ),
      machine: z
        .enum(ROTARIES)
        .optional()
        .describe(
          "The device: unless given, the X1 where the artboard is one of the X1's or grip or motorEnd is given, else the O1",
        ),
      grip: z
        .enum(CUP_GRIPS)
        .optional()
        .describe(
          "What holds the cup on the X1: the jaws of its chuck from outside, unless given, or from inside, or its rollers, for straight cups of 5 to 100 mm across, where the CO2 module doesn't work",
        ),
      motorEnd: z
        .enum(CUP_ENDS)
        .optional()
        .describe(
          "Which end of the cup lies at the motor of the X1's attachment, at the left in xTool Studio: top unless given, as xTool shows a tumbler; the wide end of a cup that tapers belongs there",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      { top, bottom, length, handle, machine, grip, motorEnd },
    ) => {
      const document = workspace.history.document;
      const held = grip !== undefined || motorEnd !== undefined;
      const on =
        machine ??
        (held || isLaserMachine(document.artboard.machine)
          ? X1_ROTARY
          : ROTARY);
      if (held && on === ROTARY) {
        throw new DocumentError(
          "grip and motorEnd are of the X1's rotary attachment: leave them out for the O1, or give the machine x1-rotary.",
        );
      }
      const cup = { top, bottom: bottom ?? top, handle: handle ?? 0 };
      const artboard = cupArtboard({ ...cup, grip, motorEnd }, length, on);
      const problem = cupProblem(artboard.cup);
      if (problem) {
        throw new DocumentError(`The cup is wrong: ${problem}.`);
      }
      step(workspace, "Lay the artboard round a cup", [
        ...artboardOperations(document, artboard),
        ...bedAway(document),
      ]);
      return { artboard, narrower: narrower(cup) };
    },
  }),
  tool({
    name: "list_machines",
    title: "List the machines",
    description:
      "The machines that a design can be made for: those of xTool and the user's own, each with its id, name, working area in mm, the finest detail that it makes in mm, the lines per mm at which it engraves a picture and the processes that it offers; and the id of the one whose working area the artboard is, or null. set_artboard takes an id.",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const own = workspace.machines?.() ?? [];
      return {
        machines: allMachines(own),
        artboard:
          machineOf(workspace.history.document.artboard, own)?.id ?? null,
      };
    },
  }),
  tool({
    name: "note_progress",
    title: "Note where the task stands",
    description:
      "Notes where the user's task stands, in a few short items in the user's language: what is done and what is still left. The chat shows it and keeps it, and when a limit of the user's plan stops you, Promptline gives it to you as the task goes on after the reset, or to the other agent that takes over, which knows only what you leave: name what is left so that it can go on without asking. Call it when Promptline asks you to, as a limit runs short, and in a long task after each part that you finished; a new note takes the place of the one before. It changes nothing of the drawing.",
    input: {
      done: z
        .array(z.string().trim().min(1).max(MAX_PROGRESS_ITEM))
        .max(MAX_PROGRESS_ITEMS)
        .optional()
        .describe("What of the task is done, briefly"),
      left: z
        .array(z.string().trim().min(1).max(MAX_PROGRESS_ITEM))
        .min(1)
        .max(MAX_PROGRESS_ITEMS)
        .describe(
          "What of the task is still left, in order, each a step that can be done on its own",
        ),
    },
    readOnly: true,
    run: (workspace, { done = [], left }) => {
      if (!workspace.noteProgress) {
        throw new DocumentError(
          "This client keeps no notes: the chat of Promptline does.",
        );
      }
      workspace.noteProgress({ done, left });
      return { noted: { done: done.length, left: left.length } };
    },
  }),
  tool({
    name: "get_view",
    title: "Read the view of the window",
    description: `How the window shows the drawing to the user now, without changing it: the objects selected there with their names, kinds and layers, in the order of their selection, which is what the user means by this one or the selected ones, of more than ${LISTED_SELECTED} the first of them, how many (selectedCount), the layers and groups selected whole, whose names stand for all of theirs (selectedWhole), and the ids of the others (selectedOthers); the plate shown, from 1, and how many there are; the zoom in percent of the real size and the part of the canvas in sight between the controls, in mm; whether the grid shows and its spacing, whether moves snap to it, whether the canvas shows the outlines alone (outline) or the design made of its material (look), and whether the live video of the X1 shows under it; the tool and the panel of the sidebar that the user chose. set_view and select_objects change it as the user would.`,
    input: {},
    readOnly: true,
    run: async (workspace) =>
      viewReport(workspace, await askView(workspace, {})),
  }),
  tool({
    name: "set_view",
    title: "Change the view of the window",
    description:
      "Changes how the window shows the drawing, as the buttons of the title bar and of the status bar do, for the user to watch: one zoom, fit (the whole drawing, every plate), actual (the real size, 100 %), in or out (a step to the next level, as the buttons) or selection (the box of what is selected); or a percent of the real size, as the user types it into the zoom of the status bar; or ids, whose box the canvas fits, such as to show the user what a call made; or a region in mm. Besides or alone: the grid on or off and its spacing, snapping to it, the outline view (each shape as the hairline of its outline, as the laser runs it) and the material preview (look: the design made of its material, as a customer sees it). It refuses objects on a hidden layer, which the canvas doesn't show, and the zoom to the selection while nothing is selected. It changes nothing of the drawing and makes no step of the history. Returns the view after, as get_view.",
    input: {
      zoom: z
        .enum(ZOOMS)
        .optional()
        .describe(
          "fit: the whole drawing; actual: the real size, 100 %; in or out: a step nearer or farther; selection: the box of what is selected",
        ),
      percent: z
        .number()
        .positive()
        .optional()
        .describe(
          "A zoom in percent of the real size, such as 200, about the middle of the canvas in sight; the canvas holds it to its least and most zoom",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Objects, groups or layers, by ids or names, whose box the canvas fits",
        ),
      region: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm("The height").positive(),
        })
        .optional()
        .describe("A box of the canvas that it fits"),
      grid: z.boolean().optional().describe("Whether the grid shows"),
      spacing: z
        .enum(GRID_CHOICES)
        .optional()
        .describe("The spacing of the grid in mm, or auto by the zoom"),
      snap: z
        .boolean()
        .optional()
        .describe("Whether moves and new shapes snap to the grid"),
      outline: z
        .boolean()
        .optional()
        .describe(
          "Whether the canvas shows each shape as the hairline of its outline",
        ),
      look: z
        .boolean()
        .optional()
        .describe("Whether the canvas shows the design made of its material"),
    },
    readOnly: true,
    run: async (
      workspace,
      { zoom, percent, ids: refs, region, ...switches },
    ) => {
      const ways = [zoom, percent, refs, region].filter(
        (each) => each !== undefined,
      ).length;
      const toggles = definedOf(switches);
      if (ways === 0 && Object.keys(toggles).length === 0) {
        throw new DocumentError(
          "Name what to change of the view: zoom, percent, ids or region, grid, spacing, snap, outline or look.",
        );
      }
      if (ways > 1) {
        throw new DocumentError(
          "Zoom one way at a time: zoom, percent, ids or region.",
        );
      }
      const document = workspace.history.document;
      let fitted = region;
      if (refs) {
        const ids = idsOf(document, refs);
        const hidden = ids.filter((id) => !layerHolding(document, id).visible);
        if (hidden.length > 0) {
          throw new DocumentError(
            `${namesOf(document, hidden)} lie(s) on a hidden layer, which the canvas doesn't show: show the layer first with update_layer and visible true, or leave them out.`,
          );
        }
        const box = boxOfIds(document, ids);
        if (!box) {
          throw new DocumentError(
            `${refs.join(", ")} draw(s) nothing whose box the canvas could fit.`,
          );
        }
        fitted = { x: box.x, y: box.y, width: box.width, height: box.height };
      }
      if (
        zoom === "selection" &&
        (await askView(workspace, {})).selection.length === 0
      ) {
        throw new DocumentError(
          "Nothing is selected in the window to zoom to: select it first with select_objects, or name ids.",
        );
      }
      const ask: WindowAsk = {
        ...toggles,
        ...(zoom ? { zoom } : {}),
        ...(percent ? { percent } : {}),
        ...(fitted ? { region: fitted } : {}),
      };
      return viewReport(workspace, await askView(workspace, ask));
    },
  }),
  tool({
    name: "select_objects",
    title: "Select objects in the window",
    description:
      "Selects objects in the window, as clicks of the user do, so that the user sees which ones the agent means and can go on with them by hand: ids (objects, or groups and layers for all their objects) in place of the selection, or added to it with add; all, every object that a click could select; same, every object like the first of ids, or of the selection, in its colours (color: fill, gradient and stroke) or in what the machine does with it (process), as Select Same does; none to select nothing. It refuses what a click can't select: an object on a hidden or a locked layer, or one locked itself. It changes nothing of the drawing. Returns the view after, as get_view.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Objects, groups or layers, by ids or names, which become the selection",
        ),
      add: z
        .boolean()
        .optional()
        .describe("Adds to the selection instead of replacing it"),
      all: z
        .boolean()
        .optional()
        .describe("Every object that a click could select"),
      same: z
        .enum(["color", "process"])
        .optional()
        .describe(
          "Every object like the first of ids, or of the selection, in its colours or its process",
        ),
      none: z.boolean().optional().describe("Selects nothing"),
    },
    readOnly: true,
    run: async (workspace, { ids: refs, add, all, same, none }) => {
      const ways = [
        refs !== undefined && same === undefined,
        all === true,
        none === true,
        same !== undefined,
      ].filter(Boolean).length;
      if (ways !== 1) {
        throw new DocumentError(
          "Name one way to select: ids, all, same (with ids or the selection) or none.",
        );
      }
      const document = workspace.history.document;
      const named = refs ? idsOf(document, refs) : [];
      const refused = unselectable(document, named);
      if (refused.length > 0) {
        throw new DocumentError(
          `The window can't select what a click can't: ${refused.join("; ")}. Show or unlock it first with update_layer or update_object, or leave it out.`,
        );
      }
      const before =
        add === true || (same !== undefined && !refs)
          ? (await askView(workspace, {})).selection.filter(
              (id) => document.objects[id] !== undefined,
            )
          : [];
      let chosen: string[] = named;
      if (all) {
        chosen = selectAll(document);
      } else if (none) {
        chosen = [];
      } else if (same) {
        const from = refs ? named : before;
        if (from.length === 0) {
          throw new DocumentError(
            "Nothing is selected to compare with: name the object to match in ids.",
          );
        }
        chosen = selectSame(document, from, same as Sameness);
      }
      const selection = add
        ? [...before, ...chosen.filter((id) => !before.includes(id))]
        : chosen;
      return viewReport(
        workspace,
        await askView(workspace, { select: selection }),
      );
    },
  }),
  tool({
    name: "duplicate_objects",
    title: "Duplicate objects",
    description:
      "Copies objects as one step, as Duplicate, Copy and Paste, and Paste in Place of the menu Edit do: each copy on the layer of its original where that is open, else on the top open layer, or all on the layer named; a group whose every object is copied comes as a group of its own, with the numbers of a box or a part. dx and dy move the copies from their originals, 5 mm each unless given; 0 and 0 lay them in place. It refuses a locked layer to put them on. Returns the ids of the copies, their layers and their box in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      dx: mm("How far right of their originals the copies lie").optional(),
      dy: mm("How far down of their originals the copies lie").optional(),
      layer: z
        .string()
        .optional()
        .describe("The layer, by id or name, that takes all the copies"),
    },
    readOnly: false,
    run: (workspace, { ids: refs, dx, dy, layer }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const into =
        layer === undefined ? undefined : layerNamed(document, layer).id;
      const target = document.layers.find((each) => each.id === into);
      if (target?.locked) {
        throw new DocumentError(
          `The layer ${target.name} is locked: unlock it first with update_layer, or name another.`,
        );
      }
      const made = copiesEdit(
        document,
        copyOf(document, ids),
        dx ?? COPY_OFFSET,
        dy ?? COPY_OFFSET,
        "Duplicate",
        into,
      );
      if (!made) {
        throw new DocumentError(
          "Every layer is locked, so the copies have no layer to go onto: unlock one first with update_layer.",
        );
      }
      const after = step(workspace, made.edit.label, made.edit.operations);
      const box = boxOfIds(after, made.ids) as Bounds;
      return {
        ...listedIds("copies", made.ids),
        layers: [
          ...new Set(made.ids.map((id) => layerHolding(after, id).name)),
        ],
        box: boxReport(box),
      };
    },
  }),
  tool({
    name: "stack_objects",
    title: "Change where objects lie in their layer",
    description: `Changes where objects lie in the stack of their layer as one step, as Arrange of the context menu does: front and back to the top or the bottom, forward and backward one place past the next object that isn't named; each object stays on its layer. What lies above covers what lies below on the canvas, in the material preview and in the pictures of the export. It refuses locked objects and those on a locked layer, and a call that moves nothing. Returns each layer that changed with its objects from the bottom up; of a layer of more than ${LISTED_IDS}, how many it has (count) and the places of those named, counted from the bottom.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      to: z
        .enum(["front", "forward", "backward", "back"])
        .describe(
          "front: on top of the layer; forward: one place up; backward: one place down; back: at the bottom",
        ),
    },
    readOnly: false,
    run: (workspace, { ids: refs, to }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const locked = ids.filter(
        (id) =>
          (document.objects[id] as DrawObject).locked === true ||
          layerHolding(document, id).locked,
      );
      if (locked.length > 0) {
        throw new DocumentError(
          `${namesOf(document, locked)} is locked or lies on a locked layer, which keeps its place in the stack: unlock it first, or leave it out.`,
        );
      }
      const edit = arrangeEdit(document, ids, to as Arrangement);
      if (!edit) {
        throw new DocumentError(
          `Nothing moves: ${namesOf(document, ids)} already lie(s) ${to === "front" || to === "forward" ? "on top" : "at the bottom"} of the stack of their layer.`,
        );
      }
      const after = step(workspace, edit.label, edit.operations);
      const touched = new Set(ids.map((id) => layerHolding(after, id).id));
      const named = new Set(ids);
      return {
        layers: after.layers
          .filter((each) => touched.has(each.id))
          .map((each) => ({
            id: each.id,
            name: each.name,
            // Of a layer of many, where those named lie now, counted from the bottom.
            ...(each.objects.length <= LISTED_IDS
              ? { objects: each.objects }
              : {
                  count: each.objects.length,
                  places: Object.fromEntries(
                    each.objects
                      .map((id, at) => [id, at + 1] as const)
                      .filter(([id]) => named.has(id))
                      .slice(0, LISTED_IDS),
                  ),
                }),
          })),
      };
    },
  }),
  tool({
    name: "save_project",
    title: "Save the project",
    description:
      "Saves the project as File > Save does, in its file; where it has none yet, or with as, as File > Save As, the user chooses the file in the dialog, which the call waits for. Returns whether it was saved, and its file then.",
    input: {
      as: z
        .boolean()
        .optional()
        .describe("Whether the user chooses a new file, as Save As"),
    },
    readOnly: true,
    run: async (workspace, { as }) => {
      if (!workspace.saveProject) {
        throw new DocumentError(
          "This client saves no project: the user saves it with File > Save.",
        );
      }
      return workspace.saveProject(as === true);
    },
  }),
  tool({
    name: "save_machine",
    title: "Keep the artboard as a machine of the user's own",
    description:
      "Keeps the size of the artboard as a machine of the user's own, as the button of the inspector of the artboard does, which list_machines, set_artboard and every project offer then and the artboard names, with a name, the finest detail it lasers and its lines per mm; or changes those of the own machine that the artboard names; or with remove deletes that one, the artboard keeping its size. The machines are a setting for every project. It refuses more than 20 own machines, and remove where the artboard names none of the user's own. Returns the machine.",
    input: {
      name: z.string().trim().min(1).max(60).optional(),
      finest: mm("The finest detail that it lasers")
        .min(MACHINE_RANGES.finest[0])
        .max(MACHINE_RANGES.finest[1])
        .optional(),
      linesPerMm: z
        .number()
        .min(MACHINE_RANGES.linesPerMm[0])
        .max(MACHINE_RANGES.linesPerMm[1])
        .optional()
        .describe("The lines per mm of its raster engraving"),
      remove: z
        .boolean()
        .optional()
        .describe("Deletes the own machine that the artboard names"),
    },
    readOnly: false,
    run: (workspace, { name, finest, linesPerMm, remove }) => {
      const keepMachines = workspace.keepMachines;
      if (!keepMachines) {
        throw new DocumentError(
          "This client keeps no machines of the user's own.",
        );
      }
      // The machine as the settings keep it; they refuse one that they can't take.
      const kept = (machines: readonly Machine[], id: string): Machine => {
        const machine = keepMachines(machines).find((each) => each.id === id);
        if (!machine) {
          throw new DocumentError(
            "The settings didn't keep the machine: its name, finest detail or lines per mm are out of range.",
          );
        }
        return machine;
      };
      const { artboard } = workspace.history.document;
      const own = workspace.machines?.() ?? [];
      const named = own.find((each) => each.id === artboard.machine);
      const fields = definedOf({ name, finest, linesPerMm });
      if (remove) {
        if (!named) {
          throw new DocumentError(
            "The artboard names no machine of the user's own, so there is none to delete; list_machines names them.",
          );
        }
        keepMachines(own.filter((each) => each !== named));
        step(workspace, `Delete the machine ${named.name}`, [
          {
            type: "set-artboard",
            artboard: { width: artboard.width, height: artboard.height },
          },
        ]);
        return {
          removed: named.id,
          artboard: workspace.history.document.artboard,
        };
      }
      if (named) {
        if (Object.keys(fields).length === 0) {
          throw new DocumentError(
            `The artboard names ${named.name}, a machine of the user's own already: give a name, finest or linesPerMm to change it, or remove.`,
          );
        }
        const changed: Machine = { ...named, ...fields };
        return {
          machine: kept(
            own.map((each) => (each === named ? changed : each)),
            named.id,
          ),
        };
      }
      if (own.length >= MAX_OWN_MACHINES) {
        throw new DocumentError(
          `The settings keep at most ${MAX_OWN_MACHINES} machines of the user's own: delete one first.`,
        );
      }
      const machine: Machine = {
        ...newOwnMachine(
          artboard,
          own,
          name ?? `${artboard.width} × ${artboard.height} mm`,
        ),
        ...definedOf({ finest, linesPerMm }),
      };
      const saved = kept([...own, machine], machine.id);
      step(workspace, `Keep the artboard as the machine ${saved.name}`, [
        {
          type: "set-artboard",
          artboard: {
            width: saved.width,
            height: saved.height,
            machine: saved.id,
          },
        },
      ]);
      return { machine: saved };
    },
  }),
  tool({
    name: "run_tools",
    title: "Run several tools in one call",
    description: `Runs calls of the other tools in order, in one call, so that many changes take one round rather than one each, such as twenty texts, ten moves and an align: put the calls that don't need the answer of another into one run_tools. Each call is a tool by its name with its arguments, as it takes them alone; it works on what the calls before it left, but its arguments can't use their answers, such as a new id: give a new object a name and name it so in a later call, or put the call that needs the id into the next round. All the changes are one step of the history under the label, which one undo takes back, and the window shows each as it happens. Where a call that changes the drawing fails, the calls after it don't run and the changes before it are taken back, so nothing of run_tools stays: the error names the call, says why and gives the answers before it. A call that only reads and fails changes nothing: its answer says why (failed), and the others go on. A layer that you made and that a call leaves empty stays until the end of run_tools, and goes then where it is still empty. Render_preview, the geometry of the window (combine_shapes, add_contour and the like) and nesting run inside it too, each in turn; Escape ends a nesting, and with it run_tools. Up to ${MAX_CALLS} calls. Returns the answer of each call in order, one over ${MAX_RESULT} characters cut short (its lists to their first ${KEPT_ITEMS}), and shorter still where all of them come to more than ${MAX_ANSWERS}, the pictures after them, and how many steps of the history it made: 1, or 0 where nothing changed. Refused before anything runs, as it waits for the user, a machine or a model, or leaves what run_tools couldn't take back, each called on its own: ${Object.keys(REFUSED).join(", ")}; ${REFUSED_WITH}.`,
    input: {
      label: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe(
          'What the calls do together, as the history lists the step, in the language of the user, such as "Namen eintragen"',
        ),
      calls: z
        .array(
          z.object({
            tool: z
              .string()
              .min(1)
              .describe("The name of a tool, such as update_object"),
            args: z
              .record(z.string(), z.unknown())
              .optional()
              .describe("Its arguments, as the tool takes them alone"),
          }),
        )
        .min(1)
        .max(MAX_CALLS)
        .describe("The calls, in the order they run"),
    },
    readOnly: false,
    run: (workspace, request) =>
      runTools(workspace, request, TOOLS, isToolImage),
  }),
  // The print passes of a picture on the O1 (pass-tools.ts).
  ...PASS_TOOLS,
  ...CRYSTAL_TOOLS,
  // The projects of Atomm, read and imported (atomm-tools.ts).
  ...atommTools(() => TOOLS),
  ...DEVICE_TEST_TOOLS,
  // The history, back and forth in it, and the checkpoints (history-tools.ts).
  ...HISTORY_TOOLS,
  // The pages of the web (web-tools.ts).
  ...WEB_TOOLS,
];

/** The English name of a new code of each kind. */
const CODE_NAMES: Readonly<Record<CodeType, string>> = {
  qr: "QR code",
  datamatrix: "DataMatrix",
  code128: "Barcode",
  ean13: "EAN-13",
};

/** What a call of add_code gives of a code. */
interface CodeInput {
  readonly type?: CodeType | undefined;
  readonly text?: string | undefined;
  readonly wifi?:
    | {
        readonly ssid: string;
        readonly password?: string | undefined;
        readonly security?: (typeof WIFI_SECURITIES)[number] | undefined;
        readonly hidden?: boolean | undefined;
      }
    | undefined;
  readonly contact?:
    | ({ readonly name: string } & {
        readonly [field in (typeof CONTACT_FIELDS)[number]]?:
          | string
          | undefined;
      })
    | undefined;
  readonly size?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly level?: (typeof QR_LEVELS)[number] | undefined;
  readonly quiet?: number | undefined;
  readonly label?: boolean | undefined;
  readonly invert?: boolean | undefined;
}

/** What a code says, of the values given, without those left out. */
function given(values: Record<string, unknown>): CodeContent {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as unknown as CodeContent;
}

/**
 * The code that a call of add_code asks for: what it gives, and for what it leaves out,
 * the code it changes or else the defaults of its kind; a DocumentError says what is
 * wrong.
 */
function codeFrom(input: CodeInput, before: Code | undefined): Code {
  const type = input.type ?? before?.type ?? "qr";
  const said = [input.text, input.wifi, input.contact].filter(
    (each) => each !== undefined,
  ).length;
  if (said > 1) {
    throw new DocumentError(
      "A code says one thing: a text, a wifi network or a contact.",
    );
  }
  const content: CodeContent | undefined =
    input.text !== undefined
      ? { kind: "text", text: input.text }
      : input.wifi
        ? given({
            kind: "wifi",
            ...input.wifi,
            security:
              input.wifi.security ?? (input.wifi.password ? "WPA" : "nopass"),
          })
        : input.contact
          ? given({ kind: "contact", ...input.contact })
          : before?.content;
  if (!content) {
    throw new DocumentError(
      "A code needs what it says: a text, a wifi network or a contact.",
    );
  }
  const square = SQUARE_CODES.includes(type);
  const kept = before && SQUARE_CODES.includes(before.type) === square;
  const side = input.size ?? input.width;
  const width =
    (square ? side : input.width) ??
    (kept ? before.width : DEFAULT_SIZE[type].width);
  const height = square
    ? width
    : (input.height ?? (kept ? before.height : DEFAULT_SIZE[type].height));
  const level = input.level ?? before?.level;
  const invert = input.invert ?? before?.invert;
  const label = input.label ?? before?.label ?? true;
  const code: Code = {
    type,
    content,
    ...(type === "qr" && level ? { level } : {}),
    quiet:
      input.quiet ??
      (before?.type === type ? before.quiet : DEFAULT_QUIET[type]),
    ...(invert ? { invert } : {}),
    ...(square ? {} : { label }),
    width,
    height,
  };
  const problem = codeProblem(code);
  if (problem) {
    throw new DocumentError(`That code makes none: ${problem}.`);
  }
  return code;
}

/** Keeps the rubber of a stamp in the library, which had none, and says so, or why not. */
function keptRubber(library: MaterialLibrary): string {
  try {
    library.save(STAMP_RUBBER);
    return `${STAMP_RUBBER.name.en} is a material of the library now.`;
  } catch (error) {
    return `${(error as Error).message} The drawing keeps the values of ${STAMP_RUBBER.name.en} all the same.`;
  }
}

/** The operations that engrave a picture just replaced as the old one was, by the window. */
async function engravedAnew(
  workspace: Workspace,
  document: Document,
  replace: Extract<Operation, { type: "update-object" }>,
  raster: Raster,
): Promise<readonly Operation[]> {
  if (!workspace.geometry) {
    throw new DocumentError(
      "The picture is engraved; engraving the new one takes the window of Promptline.",
    );
  }
  const answer = await workspace.geometry(
    { kind: "engrave", ids: [replace.id], raster },
    applyAll(document, [replace]).document,
  );
  if (answer && "unavailable" in answer) {
    throw new DocumentError(
      `The new picture can't be engraved: ${answer.unavailable}.`,
    );
  }
  return answer?.operations ?? [];
}

/**
 * The steps that let the pictures among the objects bleed, which a sticker prints:
 * their edge pixels carried outward as far as the cut lies beyond what they show and
 * the bleed beyond it, in mm, as the window computes them; none for a bleed of 0, for
 * pictures that bleed already, and without the window.
 */
async function bleedOf(
  workspace: Workspace,
  document: Document,
  ids: readonly string[],
  distance: number,
  bleed: number,
): Promise<Operation[]> {
  const pictures = ids.filter((id) => {
    const object = document.objects[id];
    return object?.kind === "image" && bleeds(object);
  });
  if (bleed <= 0 || pictures.length === 0 || !workspace.geometry) {
    return [];
  }
  const answer = await workspace.geometry(
    { kind: "bleed", ids: pictures, reach: distance + bleed },
    document,
  );
  return answer && !("unavailable" in answer) ? [...answer.operations] : [];
}

/**
 * The subject of a picture cut out here on the computer by ISNet, as one black
 * silhouette on white where asked, as one step: true, or why not, as words for the agent.
 */
async function cutHere(
  workspace: Workspace,
  picture: Picture,
  silhouette: boolean,
): Promise<true | string> {
  try {
    await geometryStep(
      workspace,
      {
        kind: "background",
        ids: [picture.id],
        tolerance: BACKGROUND_TOLERANCE,
        upscale: 1,
        method: "subject",
        ...(silhouette ? { silhouette } : {}),
      },
      `${picture.name} couldn't be read, so nothing of it was cut out.`,
    );
    return true;
  } catch (error) {
    // A call that ended is no reason to ask the picture model in its place.
    if (error instanceof DocumentError && whyEnded(workspace) === null) {
      return error.message;
    }
    throw error;
  }
}

/**
 * A picture drawn again as clean lines in its place, here by the model of line
 * drawings: true, or why not, as words for the agent.
 */
async function drawHere(
  workspace: Workspace,
  picture: Picture,
): Promise<true | string> {
  try {
    await geometryStep(
      workspace,
      { kind: "lines", ids: [picture.id] },
      `${picture.name} couldn't be read, so it wasn't drawn as lines.`,
    );
    return true;
  } catch (error) {
    // A call that ended is no reason to ask the picture model in its place.
    if (error instanceof DocumentError && whyEnded(workspace) === null) {
      return error.message;
    }
    throw error;
  }
}

/**
 * A step of geometry that the window computes, as the main process has no CanvasKit:
 * the shapes named by ids or names, the step committed as one of the agent. Where
 * nothing would change, the error says why: the message given, or for shapes combined
 * or a contour what the document shows, such as shapes that don't overlap.
 */
async function geometryStep(
  workspace: Workspace,
  request: GeometryRequest,
  nothing?: string,
  more?: (after: Document, added: string[]) => readonly Operation[],
): Promise<{ added: string[]; box?: BoxReport }> {
  const document = workspace.history.document;
  const ids = idsOf(document, request.ids);
  if (!workspace.geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which computes the geometry.",
    );
  }
  const answer = await workspace.geometry({ ...request, ids }, document);
  stillAsked(workspace);
  stillAsRead(workspace, document, ids);
  if (answer && "unavailable" in answer) {
    throw new DocumentError(
      `The geometry can't be computed: ${answer.unavailable}.`,
    );
  }
  if (!answer) {
    throw new DocumentError(
      nothing ??
        (request.kind === "combine" || request.kind === "contour"
          ? whyNothing(document, { ...request, ids })
          : "Nothing would change: nothing is left of the shapes, or none has an outline."),
    );
  }
  const added = answer.operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
  // What the call adds to the window's answer, in the same step.
  const extra = more
    ? more(
        applyAll(workspace.history.document, [...answer.operations]).document,
        added,
      )
    : [];
  if (answer.operations.length + extra.length === 0) {
    // Nothing to change, as a picture whose background is clear already: no step.
    return { added };
  }
  const after = step(workspace, answer.label, [...answer.operations, ...extra]);
  return { added, ...boxAfter(after, added) };
}

/** The paint that update_object gives. */
interface Paint {
  readonly fill: string | null | undefined;
  readonly stroke: string | null | undefined;
  readonly strokeWidth: number | undefined;
  readonly shade: Parameters<typeof gradientOf>[0] | undefined;
}

/** A style with the paint given; undefined where the call gives none. */
function restyled(style: Style, paint: Paint): Style | undefined {
  const { fill, stroke, strokeWidth, shade } = paint;
  if (
    fill === undefined &&
    stroke === undefined &&
    strokeWidth === undefined &&
    shade === undefined
  ) {
    return undefined;
  }
  // A fill colour takes the place of a gradient, unless the call gives one.
  const next =
    shade === undefined
      ? fill === undefined
        ? style.gradient
        : null
      : gradientOf(shade);
  return {
    fill: next
      ? (next.stops[0]?.color as string)
      : fill === undefined
        ? style.fill
        : fill,
    stroke: stroke === undefined ? style.stroke : stroke,
    strokeWidth: strokeWidth ?? style.strokeWidth,
    ...(next === undefined ? {} : { gradient: next }),
  };
}

/** The fields of update_object that change one object at a time, which a change of several refuses. */
const ONE_AT_A_TIME = [
  "x",
  "y",
  "rotation",
  "d",
  "formulas",
  "text",
  "fontSize",
  "capHeight",
  "fontFamily",
  "letterSpacing",
  "lineHeight",
  "align",
  "arc",
  // reserve_area keeps several objects free at once.
  "reserved",
] as const;

/** The fields of update_object that only some kinds of object have, and those kinds. */
const KIND_FIELDS = {
  cornerRadius: ["rect"],
  radiusX: ["ellipse"],
  radiusY: ["ellipse"],
  tabs: ["rect", "ellipse", "path", "text"],
} as const satisfies Record<string, readonly DrawObject["kind"][]>;

/**
 * update_object for several objects, a group or a layer, as one step: the box of them
 * all placed and sized as one, the rest of the change to each that has it; a locked
 * object keeps all but its lock.
 */
function updateMany(
  workspace: Workspace,
  refs: readonly string[],
  args: Record<string, unknown> & {
    readonly left?: number | undefined;
    readonly top?: number | undefined;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly name?: string | undefined;
    readonly locked?: boolean | undefined;
  },
) {
  const document = workspace.history.document;
  const named = refs.map((ref) => namedOf(document, ref, { layers: true }));
  const members = [...new Set(named.flatMap((each) => each.ids))];
  const one = ONE_AT_A_TIME.filter((key) => args[key] !== undefined);
  if (one.length > 0) {
    throw new DocumentError(
      `${one.join(", ")} change one object at a time: give the id of each in a call of its own.`,
    );
  }
  const group =
    named.length === 1 && named.every((each) => each.kind === "group")
      ? (named[0] as (typeof named)[number])
      : null;
  if (args.name !== undefined && !group) {
    throw new DocumentError(
      "A name belongs to one object or one group: name a group alone to rename it, or an object by its id; update_layer renames a layer.",
    );
  }
  if (members.length === 0) {
    throw new DocumentError(
      `${named.map((each) => each.name).join(", ")} has no objects.`,
    );
  }
  // What was locked keeps all but its lock, unless the call unlocks it.
  const { locked } = args;
  const kept = (id: string) =>
    locked !== false && (document.objects[id] as DrawObject).locked === true;
  const open = members.filter((id) => !kept(id));
  const operations: Operation[] = [];
  // The document after them, worked out once where the size or the place needs it: a
  // document after each of them took 16 s for a layer of 9,000 objects.
  const changedSoFar = () => applyAll(document, operations).document;
  if (group && args.name !== undefined) {
    checkFreeName(document, args.name, group.id);
    operations.push({
      type: "update-group",
      id: group.id,
      patch: { name: args.name },
    });
  }
  const skipped: Record<string, string[]> = {};
  for (const id of members) {
    const object = document.objects[id] as DrawObject;
    const patch: Record<string, unknown> = {};
    if (locked !== undefined) {
      patch.locked = locked;
    }
    if (!kept(id)) {
      for (const key of ["process", "helper"] as const) {
        if (args[key] !== undefined) {
          patch[key] = args[key];
        }
      }
      for (const [key, kinds] of Object.entries(KIND_FIELDS)) {
        if (args[key] === undefined) {
          continue;
        }
        if ((kinds as readonly string[]).includes(object.kind)) {
          // Tabs of null are none.
          patch[key] = args[key] ?? undefined;
        } else {
          skipped[key] ??= [];
          skipped[key].push(id);
        }
      }
      const style = restyled(object.style, {
        fill: args.fill as Paint["fill"],
        stroke: args.stroke as Paint["stroke"],
        strokeWidth: args.strokeWidth as Paint["strokeWidth"],
        shade: args.gradient as Paint["shade"],
      });
      if (style) {
        patch.style = style;
      }
    }
    if (Object.keys(patch).length > 0) {
      operations.push({
        type: "update-object",
        id,
        patch: patch as ObjectPatch,
      });
    }
  }
  const { left, top, width, height } = args;
  const placing = left !== undefined || top !== undefined;
  const sizing = width !== undefined || height !== undefined;
  if ((placing || sizing) && open.length === 0) {
    throw new DocumentError(
      "Each of them is locked, so they keep their size and their place; unlock them first.",
    );
  }
  if (sizing) {
    operations.push(
      ...reshapeEdit(changedSoFar(), open, {
        width,
        height,
        about: "top-left",
      }).operations,
    );
  }
  if (placing) {
    operations.push(...placeEdit(changedSoFar(), open, left, top));
  }
  if (operations.length === 0) {
    throw new DocumentError(
      "Nothing would change: the fields given fit none of the objects that aren't locked.",
    );
  }
  const label =
    named.length === 1
      ? (named[0] as { name: string }).name
      : `${members.length} objects`;
  const after = step(workspace, `Change ${label}`, operations);
  const box = boxOfIds(after, members);
  const others = members.filter(kept);
  return {
    ...listedIds("ids", members),
    changed: Object.keys(args).filter(
      (key) => key !== "id" && key !== "ids" && args[key] !== undefined,
    ),
    ...(Object.keys(skipped).length > 0 ? { skipped } : {}),
    ...(others.length > 0 ? { locked: others } : {}),
    ...(box ? { box: boxReport(box) } : {}),
  };
}

/** A box as the chat reads it, in mm to a hundredth. */
type BoxReport = ReturnType<typeof boxReport>;

/**
 * The box of what objects draw together after a step, in mm, as the answer of a tool
 * that adds or moves them gives it, so that the agent places the next object without
 * measuring first; nothing where none of them draws.
 */
function boxAfter(
  document: Document,
  ids: readonly string[],
): { box?: BoxReport } {
  const box = boxOfIds(document, ids);
  return box ? { box: boxReport(box) } : {};
}

/** The box of what each group draws, in mm, as the chat reads it. */
function drawnBoxes(document: Document, groups: readonly string[]) {
  return groups.map((group) => ({
    group,
    ...boxReport(boxOfIds(document, membersOf(document, group)) as Bounds),
  }));
}

/** The fields of an object that are given, without those left out. */
function definedOf<T extends object>(
  fields: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/** A topper as it is to be; a DocumentError for one that can't be. */
function checkedTopper(topper: Record<string, unknown>): Topper {
  const problem = topperProblem(topper);
  if (problem) {
    throw new DocumentError(`The topper can't be so: ${problem}.`);
  }
  return topper as unknown as Topper;
}

/** A cake topper drawn by the window as one step: a new one or that of a group anew, with the ids of its group and its path. */
async function topperStep(
  workspace: Workspace,
  topper: Topper,
  text: TopperText | null,
  place:
    | { readonly x: number; readonly y: number; readonly layer: string }
    | { readonly group: string },
): Promise<{ group: string; path: string }> {
  const nothing = "None of the letters of the topper draws.";
  if (!text) {
    throw new DocumentError(nothing);
  }
  const made = await geometryStep(
    workspace,
    { kind: "topper", ids: [], topper, text, place },
    nothing,
  );
  const document = workspace.history.document;
  const path =
    "group" in place
      ? (Object.values(document.objects).find(
          (object) => object.group === place.group,
        ) as DrawObject)
      : (document.objects[made.added[0] as string] as DrawObject);
  return { group: path.group as string, path: path.id };
}

/**
 * The text of a picture as Tesseract reads it here: its lines with how sure it is and
 * their boxes in mm on the canvas, and with place each line that it is sure of written
 * as a text in its place, on the picture's layer right above it, as one step of
 * `author`; the agent's unless given.
 */
export async function readPictureText(
  workspace: Workspace,
  args: {
    readonly id: string;
    readonly place?: boolean | undefined;
    readonly fontFamily?: string | undefined;
  },
  author: Author = { kind: "agent", client: workspace.client },
): Promise<Record<string, unknown>> {
  const before = workspace.history.document;
  const picture = before.objects[objectId(before, args.id)] as DrawObject;
  if (picture.kind !== "image") {
    throw new DocumentError(
      `${picture.name} is no picture; only the text of a picture is read.`,
    );
  }
  if (!workspace.readText) {
    throw new DocumentError(
      "This client reads no text of pictures: only the window of Promptline does, with Tesseract.",
    );
  }
  // The font first, so that one that isn't there fails before Tesseract reads.
  const family = args.fontFamily ?? FONT_FAMILY;
  const font = args.place ? await fontFor(workspace, before, family) : null;
  const read = await workspace.readText(asItCame(picture));
  stillAsked(workspace);
  const lines = read.lines.map((line) => ({
    text: line.text,
    confidence: line.confidence,
    box: canvasBoxOf(picture, line.box),
  }));
  const answer = { text: textOfLines(read), lines };
  if (!font) {
    return answer;
  }
  // The picture as it is now, as the user may have moved it while Tesseract read it.
  let document = workspace.history.document;
  const now = document.objects[picture.id];
  if (now?.kind !== "image") {
    throw new DocumentError(
      `${picture.name} went while its text was read, so no text was written.`,
    );
  }
  const single = isSingleLine(family);
  const layer = layerHolding(document, now.id);
  const operations: Operation[] = [];
  const texts: string[] = [];
  for (const line of read.lines) {
    const placed =
      line.confidence >= SURE_ENOUGH
        ? placedLine(now, line, (text, fontSize) =>
            textOutline(font, text, fontSize),
          )
        : null;
    if (!placed) {
      continue;
    }
    const id = newId(document, "text");
    const operation: Operation = {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(now.id) + 1 + texts.length,
      object: {
        id,
        kind: "text",
        name: id,
        transform: placed.transform,
        style: single
          ? { fill: null, stroke: "#000000", strokeWidth: SINGLE_LINE_STROKE }
          : { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        text: placed.text,
        fontFamily: family,
        fontSize: placed.fontSize,
        d: placed.d,
      },
    };
    document = applyAll(document, [operation]).document;
    operations.push(operation);
    texts.push(id);
  }
  if (texts.length === 0) {
    return {
      ...answer,
      texts,
      why: `No line was written: Tesseract is sure of none (${SURE_ENOUGH} or more), or found none.`,
    };
  }
  workspace.changed(
    workspace.history.commit({
      label: `Write the text of ${now.name}`,
      author,
      operations,
    }),
  );
  return { ...answer, texts };
}

/** The outline of a text in a font; a DocumentError where no glyph draws. */
function outlineOf(
  font: OutlineFont,
  text: string,
  fontSize: number,
  layout: TextLayout = {},
): string {
  const d = textOutline(font, text, fontSize, layout);
  if (!d) {
    throw new DocumentError(
      "The text has no letter that draws, such as only spaces.",
    );
  }
  return d;
}

/**
 * The font of a family for the outline of a text: Inter, which Promptline brings, a
 * font that the document keeps, or one of this computer, read from its file, which
 * takes a promise; a DocumentError for a family there is none of.
 */
function fontFor(
  workspace: Workspace,
  document: Document,
  family: string,
): OutlineFont | Promise<OutlineFont> {
  if (family === FONT_FAMILY) {
    return mainFont();
  }
  const single = singleLineFont(family);
  if (single) {
    return single;
  }
  const kept = document.fonts?.[family];
  if (kept) {
    return keptFont(kept);
  }
  const missing = () =>
    new DocumentError(
      `There is no font ${family}: Inter, the fonts of the document and those of this computer are, as list_fonts names them.`,
    );
  if (!workspace.fonts) {
    throw missing();
  }
  return workspace.fonts.bytes(family).then((bytes) => {
    if (!bytes) {
      throw missing();
    }
    // Where the history finds it too, for the texts along a curve.
    return parsedOnce(`system:${family}`, () => bytes);
  });
}

/** A value, or that of a promise, passed on: at once where it is there. */
function then<T, U>(
  value: T | Promise<T>,
  next: (value: T) => U,
): U | Promise<U> {
  return value instanceof Promise ? value.then(next) : next(value);
}
