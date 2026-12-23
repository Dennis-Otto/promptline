// The entry of the page, which only the renderer runs: the E2E test covers it. It loads
// CanvasKit from canvaskit.wasm beside it, draws the document onto a WebGL surface of
// the canvas, and wires the toolbar, the tools and the sidebar of page.ts to the DOM.

import CanvasKitInit from "canvaskit";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Circle,
  createIcons,
  Flag,
  FolderOpen,
  Grid3x3,
  Hand,
  History as HistoryIcon,
  Image as ImageIcon,
  Images,
  Layers,
  Link,
  ListTree,
  Magnet,
  Menu,
  MessageSquare,
  MousePointer2,
  Palette,
  PanelRight,
  Paperclip,
  PencilLine,
  PenTool,
  Pin,
  Plus,
  Redo2,
  Ruler,
  Scan,
  ScanSearch,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareDashed,
  Type,
  Undo2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide";
import type { UpdateState } from "../main/updates.ts";
import type { FoundLaser } from "../main/x1/discovery.ts";
import type { LaserAnswer, MeasuredHeights } from "../main/x1/ipc.ts";
import type { KnownLimits } from "../shared/agent-usage.ts";
import {
  admitted,
  leftOutLine,
  type ObjectReference,
} from "../shared/attachments.ts";
import { dataUrlBytes } from "../shared/base64.ts";
import { testCrossEdit } from "../shared/camera/cross.ts";
import type { ChatAgent, ChatEntry, ChatLog } from "../shared/chat-log.ts";
import { ChatStream } from "../shared/chat-patch.ts";
import type { SamPart } from "../shared/crystal/segment.ts";
import type { DepthLook } from "../shared/depth-look.ts";
import type { ScanDevice, ScanProgress } from "../shared/device-scan.ts";
import type {
  DeviceTestsState,
  MarkStates,
  StepAnswer,
  TestAction,
  TestDevice,
} from "../shared/device-tests.ts";
import {
  acknowledgeEdit,
  keysOf as findingKeys,
  restoreEdit,
} from "../shared/document/acknowledge.ts";
import {
  type Alignment,
  alignEdit,
  plateUnder,
} from "../shared/document/align.ts";
import {
  markGroups,
  marksEdit,
  removeMarksEdit,
} from "../shared/document/align-marks.ts";
import {
  alongEdit,
  curveOf,
  radiusOf,
  shareAt,
  straightLayout,
  takenArc,
} from "../shared/document/along.ts";
import {
  BACKGROUND_TOLERANCE,
  type BackgroundMethod,
} from "../shared/document/background.ts";
import {
  type BedCamera,
  type BedView,
  bedFound,
  bedOnPlate,
  MAX_HEIGHTS,
  photoRemoval,
  shownArea,
} from "../shared/document/bed.ts";
import {
  type BedShapeNames,
  freeHolders,
  keepHoldersFreeEdit,
  pieceAt,
  pieceOutlinesEdit,
} from "../shared/document/bed-shapes.ts";
import {
  bleedEdit,
  bleeds,
  DEFAULT_BLEED,
  stickerGap,
} from "../shared/document/bleed.ts";
import { breakApartEdit, breakable } from "../shared/document/break.ts";
import { MISSED_BASE } from "../shared/document/carried.ts";
import {
  boxKnown,
  type Finding,
  leanDocument,
  type Place,
  seedBoxes,
} from "../shared/document/check.ts";
import { fixEdit } from "../shared/document/check-fix.ts";
import { clipEdit } from "../shared/document/clip.ts";
import type { Code, CodeType } from "../shared/document/code-spec.ts";
import type { CodeDrawing } from "../shared/document/codes.ts";
import type {
  Area,
  CompareAnswer,
  CompareRequest,
  Pixels,
  Tint,
} from "../shared/document/compare.ts";
import {
  type ConstraintKind,
  constrainEdit,
  constrainedParts,
  constraintsAfterInsert,
  constraintsAfterRemove,
  keptSides,
  nearestObjectPoint,
  nextPoint,
  pairs,
  pathConstraints,
  pathFreedom,
  pins,
  pinsAfterInsert,
  pinsAfterRemove,
  pointIndex,
  pointsOf,
  previousPoint,
  relates,
  type SideConstraint,
  type Solver,
  smoothed,
  unconstrainEdit,
  withPins,
} from "../shared/document/constraints.ts";
import { isCrystal } from "../shared/document/crystal.ts";
import {
  depthEdit,
  depthRasterOf,
  remadeDepthEdit,
} from "../shared/document/depth.ts";
import {
  OFFSET_PAIRS,
  type OffsetPair,
  offsetsWith,
} from "../shared/document/device-offset.ts";
import {
  dimensionEdit,
  dimensionsOf,
  undimensionEdit,
} from "../shared/document/dimension.ts";
import {
  DOTS_PER_MM,
  engravingRaster,
  linesOf,
  MAX_RASTER_PIXELS,
  type Raster,
  type RasterMode,
  rasterProblem,
  unadjusted,
} from "../shared/document/dither.ts";
import { featureTree } from "../shared/document/features.ts";
import { fitPair, fitTextEdit } from "../shared/document/fit-text.ts";
import { fitSteps, fitsAt } from "../shared/document/fits.ts";
import type { FoldingKind } from "../shared/document/folding.ts";
import { followWith, nearestSide } from "../shared/document/follow.ts";
import { type Gradient, sortedStops } from "../shared/document/gradient.ts";
import type { HistoryList, TurnState } from "../shared/document/history.ts";
import {
  type Icon,
  type IconGeometry,
  iconEdit,
  iconsFrom,
  searchIcons,
} from "../shared/document/icons.ts";
import {
  backgroundEdit,
  type CropArea,
  cropArea,
  cropEdit,
  isWebp,
  linesEdit,
  objectEdit,
  pointOnPicture,
  upscaleEdit,
} from "../shared/document/image.ts";
import {
  type Inlay,
  inlayCorners,
  inlayMaterials,
  inlayShapes,
  inlayStart,
} from "../shared/document/inlay.ts";
import { cutOrderEdit } from "../shared/document/job.ts";
import { joinable, joinEdit } from "../shared/document/join.ts";
import { kerfTestModule } from "../shared/document/kerf-test.ts";
import type { LayeredOptions } from "../shared/document/layered.ts";
import {
  selectedTopper,
  type Topper,
  topperText,
} from "../shared/document/letters.ts";
import { documentMaterial, lookOf } from "../shared/document/look.ts";
import { type Machine, machineOf } from "../shared/document/machines.ts";
import {
  chosenMaterial,
  type LibraryView,
  layerModuleEdit,
  type MaterialProcess,
  matchingPreset,
  modulesEdit,
  presetEdit,
  renamedPreset,
  valuesOfProcess,
  withoutPreset,
  withoutSample,
  withPreset,
} from "../shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  kerfToStart,
  type LaserModule,
  MATERIALS,
  type Material,
  MODULE_NAMES,
  type ModuleKind,
  materialOf,
  moduleOf,
  withMaterialKerf,
} from "../shared/document/materials.ts";
import type { Mechanism, MechanismKind } from "../shared/document/mechanism.ts";
import type {
  CutMode,
  DepthMethod,
  Document,
  DrawObject,
  Id,
  Matrix,
  Picture,
  Process,
  RulerGuide,
} from "../shared/document/model.ts";
import {
  type Along,
  type ArcFrom,
  bedPlate,
  canvasBed,
  isReserved,
  MAX_KERF,
  openCutLayer,
  plateArtboard,
  plateCornerOf,
  plateNameOf,
  plateSlot,
  plateSpaces,
  platesSize,
  topOpenLayer,
} from "../shared/document/model.ts";
import { leastGap } from "../shared/document/nest-gap.ts";
import { normalizeEdit } from "../shared/document/normalize.ts";
import type { ObjectPatch, Operation } from "../shared/document/operations.ts";
import { applyAll } from "../shared/document/operations.ts";
import type { Order } from "../shared/document/order.ts";
import { documentLook } from "../shared/document/own-look.ts";
import {
  parameterEdit,
  renameParameterEdit,
} from "../shared/document/parametric.ts";
import {
  greyBoard,
  materialLook,
  pictureShare,
  placedSize,
  scanUnder,
} from "../shared/document/pass-look.ts";
import {
  colorAt,
  keptPassMask,
  maskShare,
  maskTint,
  passPixels,
  smallerSize,
} from "../shared/document/pass-mask.ts";
import {
  DEFAULT_TAB,
  type PeelNames,
  peelable,
  peelEdit,
} from "../shared/document/peel.ts";
import { wholeDesign } from "../shared/document/personalize.ts";
import {
  bedPieces,
  materialDesign,
  type OnMaterial,
  onMaterialEdit,
} from "../shared/document/pieces.ts";
import { onO1Plate } from "../shared/document/plate-passes.ts";
import {
  addPlateEdit,
  namePlateEdit,
  type PlateSummary,
  plateMiddle,
  plateSummaries,
  platesOf,
  removePlateEdit,
  takeAhead,
} from "../shared/document/plates.ts";
import { modelWorth, ppiEdit } from "../shared/document/ppi.ts";
import {
  measuredAhead,
  pricedAhead,
  priceOf,
} from "../shared/document/price.ts";
import {
  DEFAULT_REGISTRATION,
  plateSheet,
  registrationEdit,
  stickerEdit,
} from "../shared/document/print-cut.ts";
import { MAX_COPIES, repeatEdit } from "../shared/document/repeat.ts";
import { roundEdit } from "../shared/document/round.ts";
import { filled, placeholders } from "../shared/document/series.ts";
import { sidedNames } from "../shared/document/sides.ts";
import {
  isSingleLine,
  singleLineFont,
} from "../shared/document/single-line.ts";
import { smoothEdit } from "../shared/document/smooth-path.ts";
import { MAX_ALONG, spreadEdit } from "../shared/document/spread.ts";
import {
  DEFAULT_STAMP,
  STAMP_RUBBER,
  type Stamp,
  type StampNames,
} from "../shared/document/stamp.ts";
import { startsWithLaser } from "../shared/document/start.ts";
import {
  cutterEdit,
  matEdit,
  projectSteps,
  stepStateEdit,
} from "../shared/document/steps.ts";
import {
  fillHolesEdit,
  hasHoles,
  pickable,
  removeSubpathsEdit,
} from "../shared/document/subpaths.ts";
import { importSvg } from "../shared/document/svg-import.ts";
import {
  insertTemplateEdit,
  type TemplateView,
} from "../shared/document/templates.ts";
import {
  materialTestOf,
  selectedTest,
  testCellOf,
  testGridEdit,
} from "../shared/document/test-grid.ts";
import {
  capShare,
  FONT_FAMILY,
  type OutlineFont,
  sizeForCaps,
  type TextAlign,
  type TextLayout,
  textOutline,
  textWidth,
} from "../shared/document/text.ts";
import { tracedEdit } from "../shared/document/trace.ts";
import { colorTracedEdit } from "../shared/document/trace-colors.ts";
import {
  pickVariantEdit,
  type VariantName,
  variantsOf,
  variantsWidth,
} from "../shared/document/variants.ts";
import { vectorizedEdit } from "../shared/document/vectorize.ts";
import { modulesOn } from "../shared/document/x1-rotary.ts";
import type { GeometryRequest } from "../shared/geometry-request.ts";
import {
  formatNumber,
  type MessageKey,
  plateTitle,
  resolveLocale,
} from "../shared/i18n.ts";
import type {
  CreditLook,
  KeyProvider,
  KeysListed,
  PictureSpendLook,
} from "../shared/keys.ts";
import type { LimitStop } from "../shared/limit-stop.ts";
import {
  LIVE_OFF,
  type LiveStatus,
  liveIdle,
  liveWanted,
} from "../shared/live.ts";
import { type NestLook, receivedLook } from "../shared/nest-look.ts";
import type { PhoneStatus } from "../shared/phone.ts";
import {
  type Recipe,
  recipeFields,
  recipeName,
  recipePrompts,
} from "../shared/recipes.ts";
import { refusalWords } from "../shared/refusal.ts";
import { shownWords } from "../shared/replies.ts";
import type { GridChoice, Settings } from "../shared/settings.ts";
import {
  bedViewOf,
  DEFAULT_SETTINGS,
  MODULE_SETTINGS,
  modulesOf,
} from "../shared/settings.ts";
import {
  padSize,
  padView,
  type SketchFrame,
  type SketchNote,
  shownFrame,
} from "../shared/sketch.ts";
import { modelReader } from "../shared/solid/model-delta.ts";
import { limitsText } from "../shared/usage-text.ts";
import { webLink } from "../shared/web-address.ts";
import { visibleRegion, type Zoom } from "../shared/window-view.ts";
import { accentProperties } from "./accent.ts";
import { addMatches, addMenuHtml } from "./add-menu.ts";
import { type SliderKey, sliderKey, valueOfSlider } from "./adjust.ts";
import { askPage, tell } from "./alerts/index.ts";
import { Announcer } from "./announcer.ts";
import { answered } from "./answered.ts";
import { arcForSigned, MAX_BEND, snapBend } from "./bend.ts";
import { typedC1 } from "./c1-row.ts";
import { type DitherWorker, ditherer } from "./canvas/ditherer.ts";
import {
  DECODED_DRAW,
  DISTANCE_COLOR,
  type Drawn,
  type DrawPart,
  decodeOffPage,
  decodingPictures,
  drawDocument,
  drawFindingMark,
  drawGuides,
  drawHighlight,
  drawingRun,
  drawMarquee,
  drawMeasure,
  drawPoints,
  drawSelection,
  drawSnapMark,
  forgetKit,
  keepPicturesOf,
  LINE_PIXELS,
  type PointsOverlay,
  pathBounds,
  pictureBytes,
  pictureFailed,
  picturesFor,
  ROTATE_GAP,
  RULER_GUIDE_COLOR,
  type Shown,
} from "./canvas/draw.ts";
import {
  type Compared,
  compareDithered,
  DRAW_TRACE_PER_MM,
  pngOf,
  rasterEdit,
  type VectorizeOptions,
} from "./canvas/engrave.ts";
import { kitGeometry } from "./canvas/geometry.ts";
import {
  formatPosition,
  type GridSetting,
  gridSpacing,
  minorStrength,
  rulerTicks,
  snapToGrid,
  type Tick,
  zoomPercent,
} from "./canvas/grid.ts";
import {
  heapBytes,
  isKitTrap,
  kitLife,
  MOST_RENEWALS,
  RENEW_WAIT,
  showRenewed,
} from "./canvas/kit-life.ts";
import { Parts } from "./canvas/parts.ts";
import {
  drawPassOverlay,
  drawPassStroke,
  forgetPassOverlay,
  type PassOverlay,
} from "./canvas/pass-overlay.ts";
import { readingFast } from "./canvas/path-commands.ts";
import { rasterize, rasterizeReady, rasterizeView } from "./canvas/raster.ts";
import {
  liftedRegion,
  objectsWithin,
  pictureRegions,
  type Redrawn,
  type Region,
  type RegionDrawing,
  redrawnObjects,
  redrawRegion,
  regionDrawings,
} from "./canvas/redraw.ts";
import {
  drawScene,
  panelsDue,
  panelsWait,
  REST,
  type Scene,
  Scenes,
  sameView,
} from "./canvas/scene.ts";
import { surfaces } from "./canvas/surface.ts";
import {
  fitBox,
  fitsAnew,
  type Insets,
  pan,
  toDocument,
  type View,
  zoom,
} from "./canvas/view.ts";
import {
  choiceAt,
  freeMiddle,
  movedChoice,
  percentOf,
  scaleOf,
  steppedZoom,
  typedZoom,
  wheelZoom,
  wheelZooms,
  type ZoomChoice,
  zoomChoices,
  zoomChoicesHtml,
  zoomKey,
  zoomRange,
  zoomShown,
  zoomTyped,
} from "./canvas/zooming.ts";
import { canvasFile } from "./canvas-file/index.ts";
import { type NoteAction, showNote } from "./canvas-note/index.ts";
import { awayFromEnd, followsEnd, toEndBehavior } from "./chat-end.ts";
import {
  type ChatMedia,
  countIn,
  findIn,
  foldCase,
  foundText,
  isPdf,
  mediaHtml,
  mediaViewHtml,
  pictureName,
  searchWords,
  withoutPictureData,
} from "./chat-find.ts";
import { foldRowHtml, foldsOf, type RowKind } from "./chat-fold.ts";
import {
  chatEffortOptions,
  chatModelChanges,
  chatModelOptions,
  type ListedModel,
  pictureModelOptions,
  pictureStyleOptions,
  styleMenuHtml,
  workingText,
} from "./chat-models.ts";
import { ChatRows } from "./chat-rows.ts";
import { chatSaid } from "./chat-said.ts";
import { type Grown, grownStep } from "./chat-stream.ts";
import {
  type CheckListState,
  checkListHtml,
  countOf,
  nextPlace,
  placeBox,
  worstOf,
} from "./check-list.ts";
import { type CheckWorker, checker } from "./checker.ts";
import type { CodeValues } from "./code-sheet.ts";
import {
  COMBINE_OFF_PAGE,
  type CombineWorker,
  combiners,
  combineWeight,
  combineWorkers,
  OUTLINES_OFF_PAGE,
  outlinesHere,
} from "./combiner.ts";
import {
  type CommandId,
  type FileCommand,
  type Offered,
  recentOf,
  usedNow,
} from "./commands.ts";
import type { TilePlace, TileView } from "./compare-sheet.ts";
import type { CrystalView, ViewName } from "./crystal3d/index.ts";
import { type DepthWorker, depthEstimator } from "./depth.ts";
import { depthLookText, depthSaid } from "./depth-bar.ts";
import {
  dropIndex,
  type TabList,
  tabForKey,
  tabMenu,
  tabsHtml,
} from "./doc-tabs.ts";
import { DocumentStream, framePace, typesInField } from "./document-stream.ts";
import {
  failureMessage,
  plainReason,
  showFailure,
  showLaterFailure,
} from "./failure.ts";
import { featuresHtml } from "./features-panel.ts";
import { watchRefusals } from "./field-note/index.ts";
import { type FitsState, fitsHtml, fitsPart } from "./fits-view.ts";
import { type FitWorker, fitter } from "./fitter.ts";
import { FontCache } from "./font-cache.ts";
import { formulaRefusal } from "./formula-refusals.ts";
import { gifDataBytes, parseGif } from "./gif-player.ts";
import { gifTempo, shownStill } from "./gif-tempo/index.ts";
import {
  barColors,
  gradientEdit,
  movedStop,
  recolored,
  reversed,
  startGradient,
  stopStep,
  withoutStop,
  withStopAt,
} from "./gradient-editor.ts";
import { editGuide } from "./guide-sheet/index.ts";
import { historyHtml } from "./history-panel.ts";
import { escapeHtml } from "./html.ts";
import { iconGridHtml, iconSheetHtml, readIconSize } from "./icon-sheet.ts";
import {
  cutterFileOf,
  image3dFilesOf,
  makeImage3d,
  maskOf,
  samFilesOf,
  segmentOf,
  type WorkerLike,
} from "./image3d.ts";
import { ImportCard } from "./import-card/index.ts";
import {
  actionEdit,
  boxActionEdit,
  colorPickerHtml,
  crystalActEdit,
  DEFAULT_NEST_SPACE,
  DEFAULT_REPEAT,
  type FieldKey,
  fieldEdit,
  foldingActionEdit,
  fontMenuHtml,
  fontPreviewSvg,
  formatMm,
  GROUPS,
  inspect,
  inspectorHtml,
  matchingVariables,
  type NestSpace,
  ownMachineChange,
  ownMachineField,
  parseMm,
  plateActionEdit,
  pointHtml,
  type RepeatFields,
  readNestSpace,
  readRepeat,
  steppedNumber,
  topperChange,
  typedName,
  type Variable,
  variablesMenuHtml,
  variablesOf,
} from "./inspector.ts";
import { jobHtml } from "./job-view.ts";
import { KeptLast } from "./kept-last.ts";
import {
  canvasTakes,
  enterIsCanvas,
  HeldFocus,
  type KeyFocus,
  keyFocus,
  leavesDrawing,
} from "./keys.ts";
import { locale, speak, text } from "./language.ts";
import { LargerPictures } from "./larger-kept.ts";
import {
  alignedText,
  bedToggled,
  blanksText,
  boardEdit,
  boardScannedText,
  boardText,
  chosenText,
  cutText,
  DEVICE_NAMES,
  type DeviceStatuses,
  deviceButtonText,
  deviceOf,
  followedMaterial,
  forgottenHeights,
  foundDevices,
  freedText,
  heightMarks,
  helpToggled,
  jigFillText,
  jigText,
  type LaserSheetState,
  laserProblemText,
  laserSheetHtml,
  laserSheetState,
  machineDevice,
  measuredChanges,
  measuredShotChanges,
  measuredShotText,
  mosaicChanges,
  mosaicRequest,
  mosaicText,
  openingDevice,
  partsText,
  plateDeviceEdit,
  readThickness,
  type SheetDevice,
  scannedText,
  scanProgressText,
  sheetFields,
  shotText,
  takenSuggestion,
  tracedText,
  unpaired,
} from "./laser-sheet.ts";
import { later } from "./later.ts";
import {
  addLayerEdit,
  duplicateLayerEdit,
  iconSvg,
  layerObjects,
  layerPatchEdit,
  mergeDownEdit,
  moveLayerEdit,
  PRESET_ACTIONS,
  removeLayerEdit,
  stepLayerEdit,
  type TreeParts,
  treePartHtml,
  typedLaser,
  wholeGroups,
} from "./layers.ts";
import { drawnBy, lineDrawingOf, linesFileOf } from "./line-drawing.ts";
import { type LiveStats, layerSize, NO_STATS, PICTURE } from "./live-frame.ts";
import type { LiveAnswer, LiveMessage } from "./live-player.ts";
import {
  fpsText,
  type LiveHole,
  type LiveStills,
  layerTransform,
  liveBarHtml,
  liveHole,
  livePanelHtml,
  livePictureNote,
  liveThickness,
  liveZoomToolsHtml,
  type SheetLive,
} from "./live-view.ts";
import { containBox, zoomed, zoomText } from "./live-zoom.ts";
import { localize } from "./localize.ts";
import { type Locked, lockedAt, openLayerEdit, unlockEdit } from "./locked.ts";
import {
  type ConstraintMark,
  constraintMarks,
  followMarks,
  pickMark,
} from "./marks.ts";
import {
  EDIT_MATERIALS,
  materialOptionsHtml,
  materialPickerHtml,
  pickerChoiceOf,
} from "./material-picker.ts";
import {
  kerfOffer,
  testMaterial,
  testView,
  withTestView,
} from "./material-test-view.ts";
import {
  laserText,
  materialDetailHtml,
  materialListHtml,
  materialStep,
  materialsSheetHtml,
  presetAdded,
  presetNameFree,
  presetSheetHtml,
  sheetMaterial,
} from "./materials-sheet.ts";
import { type McpClientsView, mcpClientsHtml } from "./mcp-clients-view.ts";
import {
  addMenu,
  commandForKey,
  contextMenu,
  layerMenu,
  type MenuCommand,
  type MenuState,
} from "./menu.ts";
import { endsBadly, sendInTurn } from "./message-run.ts";
import { WINDOW_PIXELS } from "./model3d/controls.ts";
import type { ModelProbe, ModelView } from "./model3d/index.ts";
import type { MeshWorker } from "./model3d/mesher.ts";
import { boxWords, shownName } from "./object-name.ts";
// A project made on several devices: the bar of its steps and the sheet of the offset.
import {
  type OffsetSheetState,
  offsetKept,
  offsetSheetHtml,
  offsetSheetState,
} from "./offset-sheet.ts";
import { AHEAD, Opening, pagePace } from "./opening.ts";
import {
  MAX_ORDER_FILE,
  orderFileText,
  orderOf,
  orderPreview,
  orderSummaryHtml,
  unreadFont,
} from "./order-sheet.ts";
import {
  type AppApi,
  accentOf,
  type ChatChip,
  type ChatEvent,
  type ChosenSlide,
  canvasColors,
  chatEventHtml,
  fileForKey,
  historyForKey,
  jobTime,
  layerRows,
  limitRowHtml,
  limitTimeText,
  mount,
  nestLookText,
  offeredReplies,
  type Panel,
  panelTabStep,
  pendingFilesHtml,
  sidebarWidth,
  slideshowHtml,
  steerHtml,
  type Tool,
  thoughtHtml,
  toolForKey,
  toolRowHtml,
  toolStateText,
  turnStateHtml,
  typesText,
  userMessageHtml,
  writingHtml,
  zoomForKey,
  zoomStepForKey,
} from "./page.ts";
import {
  type PaletteEntry,
  paletteEntries,
  paletteHtml,
  searchPalette,
} from "./palette.ts";
import { PanelPress, PanelRedraw, takenOnLeaving } from "./panel-redraw.ts";
import {
  activeOf,
  PASS_UI,
  type PassAction,
  type PassUi,
  passAct,
  passField,
  strokeEdit as passStrokeEdit,
  pickEdit,
  tintOf,
  toolOver,
} from "./pass-stack.ts";
import {
  type NotifySaid,
  phoneNotifyHtml,
  phoneSheetHtml,
  pictureType,
} from "./phone-sheet.ts";
import { pricedActions, pricedItems, pricedLabel } from "./picture-cost.ts";
import {
  type PictureHere,
  type PictureJob,
  type PictureWorker,
  pictureWork,
  pictureWorkDone,
} from "./picture-work.ts";
import {
  plateBarHtml,
  plateBox,
  plateEdges,
  plateNameFieldHtml,
  plateTagAt,
  plateTagsHtml,
  plateWhat,
  wheelAcross,
} from "./plate-bar.ts";
import { fieldsSay, PreviewPace } from "./preview-pace.ts";
import { problemSheetHtml } from "./problem-sheet.ts";
import { type KeyRefusal, providerKeysHtml } from "./provider-keys-view.ts";
import {
  quickActions,
  quickActionsHtml,
  repliesHtml,
} from "./quick-actions.ts";
import {
  assemblyPlaceholder,
  quoteFieldsAsk,
  quoteSheetHtml,
} from "./quote-sheet.ts";
import { drawsOffPage, type RasterWorker, rasterer } from "./rasterer.ts";
import { languagesOf, readTextIn } from "./read-text.ts";
import { redrawn, relisted, rewritten } from "./redraw-form.ts";
import { refusedStep } from "./refused-step.ts";
import { openRegionPad, type RegionPad } from "./region/index.ts";
import { regionSheetHtml } from "./region-sheet.ts";
import { type ResizeWorker, resizeRunner } from "./resize-runner.ts";
import { segmentedBy } from "./segment.ts";
import { readFiles, wordsBack } from "./sent-files.ts";
import type { SheetAsk } from "./series-sheet.ts";
import { controlValue, refusalText, settingsHtml } from "./settings-form.ts";
import {
  openGroups as openSettingsGroups,
  showGroups,
} from "./settings-groups/index.ts";
import {
  type AgentReadiness,
  type AgentSetupStep,
  type AgentSetups,
  setupSheetHtml,
} from "./setup-sheet.ts";
import { keysOf, menuHere, shortcutsHtml, typesBrackets } from "./shortcuts.ts";
import {
  distanceText,
  offsetText,
  sizeText,
  typedDistance,
  typedMove,
  typedText,
} from "./size-tag.ts";
import { openPad, type PadGround, type SketchPad } from "./sketch/index.ts";
import { type SketchPlace, sketchSheetHtml } from "./sketch-sheet.ts";
import { SliderHold } from "./slider-hold.ts";
import { MOVED_TRIES, sliderSteps } from "./slider-steps.ts";
import { type SmoothWorker, smoothOffPage, stillAsked } from "./smoother.ts";
import { startPageHtml, wordsToReplace } from "./start-page.ts";
import {
  nextSheetDevice,
  type StepSaid,
  stepBarHtml,
  stepsDeviceText,
} from "./step-bar.ts";
import { clearedBy } from "./subject.ts";
import { TabPictures } from "./tab-pictures.ts";
import {
  templateFieldsHtml,
  templateGridHtml,
  templateSheetHtml,
  templateValues,
} from "./template-sheet.ts";
import {
  type BooleanOp,
  booleanEdit,
  combineLook,
  type Geometry,
  offsetEdit,
  rebasedCombine,
  stickerContours,
  strokeEdit,
} from "./tools/boolean.ts";
import {
  arrangeEdit,
  type Copied,
  type CopiedStyle,
  clipboardMark,
  clipboardSvg,
  copiedStyle,
  copyOf,
  duplicateEdit,
  pastedEdit,
  pasteEdit,
  pasteSource,
  pasteStyleEdit,
  selectAll,
  selectSame,
} from "./tools/edit.ts";
import {
  dropEdit,
  freeName,
  groupEdit,
  membersOf,
  namedUnits,
  renameEdit,
  selectOnCanvas,
  tabbedSelection,
  tabbedUnits,
  ungroupEdit,
  withGroups,
} from "./tools/groups.ts";
import {
  draggedGuides,
  evenSnap,
  type Guide,
  type GuideDrag,
  guideEdit,
  rulerBoxes,
  rulerGuideAt,
  rulerLines,
  type Spacing,
  smartSnap,
  spacings,
} from "./tools/guides.ts";
import type { InlayEdit } from "./tools/inlay.ts";
import type { KerfMaker } from "./tools/kerf.ts";
import {
  type LettersMaker,
  lettersAnswer,
  stencilEdit,
  topperEdit,
  weldEdit,
} from "./tools/letters.ts";
import { marqueeRect, marqueeSelection } from "./tools/marquee.ts";
import { measurementText } from "./tools/measure.ts";
import { NudgesSent } from "./tools/nudges.ts";
import {
  addAnchor,
  closesAt,
  constrained,
  type Draft,
  type Point,
  pathEdit,
  pullHandles,
  removeLast,
} from "./tools/pen.ts";
import {
  convertEdit,
  dragPoint,
  insertPoint,
  type PointRef,
  parsePath,
  pointAt,
  pointsEdit,
  removePoint,
  shapePath,
  toggleSmooth,
  toLocal,
  toPathData,
  toWorld,
} from "./tools/points.ts";
import { changedObjects, draggedTo } from "./tools/preview.ts";
import {
  boundsKnown,
  boundsOf,
  moveEdit,
  type NudgeRun,
  nudgeOf,
  nudgeRun,
  objectAt,
  removeEdit,
  stillThere,
} from "./tools/select.ts";
import {
  type Box,
  dragBox,
  type Edit,
  generatedEdit,
  shapeEdit,
  shapeOfTool,
} from "./tools/shapes.ts";
import { snapPointAt } from "./tools/snap-points.ts";
import {
  newTextEdit,
  newTextSize,
  type TypedAhead,
  textEdit,
  typeAhead,
  wordsEdit,
} from "./tools/text.ts";
import {
  cursorOf,
  dragAngle,
  flipEdit,
  type Handle,
  handleAt,
  rotateEdit,
  SIDE_WITH_HANDLE,
  scaleEdit,
  type TransformPath,
} from "./tools/transform.ts";
import { workEdit } from "./tools/work.ts";
import { followTreeKeys, tendTrees } from "./tree-keys/index.ts";
import { downloadShown, updateBadge, updateSheetHtml } from "./update-view.ts";
import { variantPickAt, variantPicksHtml } from "./variant-picks.ts";
import {
  type ColorsChoice,
  colorsPreviewSvg,
  colorsSizeText,
  oneAtATime,
  readVectorizeSheet,
  rowShows,
  swatchesHtml,
  type VectorResult,
  vectorizeAsk,
  vectorizeSheetHtml,
  vectorPreviewSvg,
  vectorSizeText,
} from "./vectorize-sheet.ts";
import { type PicturePage, webpAs } from "./webp.ts";
import { entryOf, nextPart, TABBABLE, WINDOW_PARTS } from "./window-parts.ts";
import { processName } from "./work-row.ts";
import { zoomable } from "./zoomable/index.ts";

// What the page loads only once it needs it (later.ts): until then these names are
// empty. opentype.js, which reads fonts and is the largest of all, loads after the
// first drawing, as the page reads its own font.
let opentype = {} as typeof import("opentype.js").default;
const opentypeLoaded = later(
  () => import("opentype.js"),
  (module) => {
    opentype = module.default;
  },
);
// The sheets that the user opens rarely, which each wait for them as they open.
let {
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
} = {} as typeof import("./rare-sheets.ts");
const sheetsLoaded = later(
  () => import("./rare-sheets.ts"),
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
let generators = {} as typeof import("./generator-sheets.ts");
const generatorsLoaded = later(
  () => import("./generator-sheets.ts"),
  (module) => {
    generators = module;
  },
);
// The sheet of papercraft, which waits for its module as it opens.
let papercraft = {} as typeof import("./papercraft-sheet.ts");
const papercraftLoaded = later(
  () => import("./papercraft-sheet.ts"),
  (module) => {
    papercraft = module;
  },
);
// The panel of the guided test of the devices with its tests, which waits for its module
// as it opens.
let testPanel = {} as typeof import("./device-test-panel.ts");
const testPanelLoaded = later(
  () => import("./device-test-panel.ts"),
  (module) => {
    testPanel = module;
  },
);
// The sheet of a model of 3D in flat parts, which waits for its module as it opens.
let flat = {} as typeof import("./flat-sheet.ts");
const flatLoaded = later(
  () => import("./flat-sheet.ts"),
  (module) => {
    flat = module;
  },
);

declare global {
  interface Window {
    app: AppApi;
  }
}

createIcons({
  icons: {
    Send,
    Smartphone,
    ChevronDown,
    ChevronUp,
    Images,
    ArrowDown,
    ArrowUp,
    Circle,
    FolderOpen,
    Menu,
    Grid3x3,
    SquareDashed,
    Palette,
    Settings: SettingsIcon,
    X,
    Hand,
    History: HistoryIcon,
    Image: ImageIcon,
    Flag,
    Layers,
    ListTree,
    Plus,
    ShieldCheck,
    Magnet,
    MessageSquare,
    Paperclip,
    PencilLine,
    MousePointer2,
    PanelRight,
    PenTool,
    Redo2,
    Ruler,
    Scan,
    ScanSearch,
    Search,
    SlidersHorizontal,
    Sparkles,
    Square,
    Type,
    Undo2,
    Video,
    ZoomIn,
    ZoomOut,
  },
});

const appearance = await window.app.appearance();
for (const [name, value] of Object.entries(
  accentProperties(accentOf(appearance)),
)) {
  document.documentElement.style.setProperty(name, value);
}
document.body.dataset.platform = appearance.platform;

// The language of the interface: the system's until the settings are read.
speak(resolveLocale("system", navigator.language));

// A failure as the page starts shows in the window, and marks it for the E2E test;
// each error of the page goes into the report of problems as well.
const keepProblem = (reason: unknown) => {
  const error = reason instanceof Error ? reason : null;
  void window.app
    .reportProblem({
      message: error ? `${error.name}: ${error.message}` : String(reason),
      ...(error?.stack ? { stack: error.stack } : {}),
    })
    .catch(() => {});
};
// A trap of CanvasKit, such as when its memory ran out, starts the canvas again
// (kit-life.ts) instead of leaving it dead; it fails only where that didn't help.
let renewKit: ((reason: unknown) => boolean) | null = null;
/** Says a failure: of the canvas for good, of anything else once it drew in a note. */
const sayFailure = (reason: unknown) => {
  keepProblem(reason);
  if (renewKit?.(reason)) {
    return;
  }
  const drew =
    document.querySelector<HTMLElement>("#canvas")?.dataset.objects !==
    undefined;
  if (drew && !isKitTrap(reason)) {
    showLaterFailure(document, reason, locale);
  } else {
    showFailure(document, reason, locale);
  }
};
addEventListener("error", (event) => sayFailure(event.error ?? event.message));
addEventListener("unhandledrejection", (event) => sayFailure(event.reason));

const kitFile = (file: string) => `./${file}`;
// CanvasKit through a stand-in, which takes the new one where it is made anew; each
// reads path data fast (path-commands.ts).
const life = kitLife(readingFast(await CanvasKitInit({ locateFile: kitFile })));
const kit = life.kit;
// How the page reads a picture and draws it off the page, to write a WebP again.
const picturePage: PicturePage = {
  read: (blob) => createImageBitmap(blob),
  canvas: (width, height) => new OffscreenCanvas(width, height),
  file: canvasFile,
};
// The dots of an engraving, made by a worker off the page, which esbuild bundles apart.
const dither = ditherer(
  () => new Worker("dither.js") as unknown as DitherWorker,
);
// The check for the machine, by a worker off the page a moment after the last change,
// so that a large design edits as fast as a small one.
const checkSoon = checker(
  () => new Worker("check.js") as unknown as CheckWorker,
);
// The depth maps, estimated by a worker off the page with the model that the main
// process downloads once; the worker gives its memory back a while after the last.
const estimateDepth = depthEstimator(
  () => new Worker("depth-worker.js") as unknown as DepthWorker,
  () => window.app.depthModel(),
  (why) => console.warn("The worker of depth maps failed:", why),
);
// Models of 3D of pictures for the main process, each by a worker of its own, which the
// files of ISNet and TripoSR reach from the main process; the page says every few
// seconds that it is at work, as the worker may run TripoSR for minutes on the processor.
window.app.onImage3d(({ id, src }) => {
  const alive = window.setInterval(
    () => window.app.image3dProgress(id, null),
    5000,
  );
  void makeImage3d(src, {
    worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
    cutter: async () => cutterFileOf(await window.app.image3dCutter()),
    files: async () => image3dFilesOf(await window.app.image3dModel()),
    progress: (stage) => window.app.image3dProgress(id, stage),
  })
    .catch((error: Error) => error.message)
    .then((answer) => {
      clearInterval(alive);
      window.app.answerImage3d(id, answer);
    });
});
// The text of a picture for the main process, read by Tesseract.js in a worker of its
// own, which the page imports at the first text read, with the language data that the
// main process downloads once; the page says every few seconds that it is at work.
window.app.onText(({ id, src }) => {
  const alive = window.setInterval(() => window.app.textProgress(id), 5000);
  void readTextIn(src, {
    languages: async () => languagesOf(await window.app.textModel()),
    recognize: async (picture, folder) =>
      (await import("./tesseract/index.ts")).recognize(picture, folder),
    shown: showDepthLook,
  })
    .catch((error: Error) => error.message)
    .then((answer) => {
      clearInterval(alive);
      window.app.answerText(id, answer);
    });
});
// Pictures made another size and encoded off the page, by a worker of its own, where
// the page does the work on a picture itself.
const resizer = resizeRunner(
  () => new Worker("resize-worker.js") as unknown as ResizeWorker,
);
/**
 * The work on a picture done by the page itself, where no worker does it: with the
 * page's CanvasKit, decoded, made another size and encoded by the workers of the
 * canvas, without the model.
 */
const pictureHere: PictureHere = (job, progress) =>
  pictureWorkDone(job, {
    kit,
    decode: (src, width, height) => decoder.decode(src, width, height),
    resize: resizer.resize,
    encode: (pixels) => resizer.encode(pixels),
    progress,
  });
// The work on pictures off the page, by workers of their own with CanvasKit, so that
// the canvas and the chat never wait for a picture: one for the steps of the window
// and of the chat, such as an engraving, a trace or a crop, and one for the pictures
// made larger and sharp, which the model takes tile by tile for minutes, with
// Real-ESRGAN, which the main process downloads once. Each gives its memory back a
// while after its last piece.
const pictureJobs = pictureWork(
  () => new Worker("picture-worker.js") as unknown as PictureWorker,
  pictureHere,
);
const sharpening = pictureWork(
  () => new Worker("picture-worker.js") as unknown as PictureWorker,
  pictureHere,
  () => window.app.upscaleModel(),
);
// Software draws on a layer above the canvas once the system took WebGL away from it;
// the layer lets the pointer through, so that the canvas keeps every event.
const drawing = surfaces(kit, () => {
  const layer = document.createElement("canvas");
  layer.id = "canvas-software";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  return layer;
});
const canvas = document.querySelector("#canvas") as HTMLCanvasElement;
// The picture of the last drawing of a large document, which a moving view shows.
const scenes = new Scenes();
// The pictures of the canvas, each at the size that it shows them, decoded off the page
// by a worker of their own, so that the window never stands still for one, nor waits
// for a picture that the keeper of 500 PPI makes another size; the canvas draws again
// once they are, once for those that come together, without the picture of its
// drawing before.
const decoder = resizeRunner(
  () => new Worker("resize-worker.js") as unknown as ResizeWorker,
);
// A project just opened, which the canvas draws in parts, and those parts.
const opening = new Opening(pagePace(framePace().frame));
const parts = new Parts();
let decodedSoon = false;
// The data of the pictures that came together, and whether each decoded; the next
// drawing draws anew where they lie, over the picture of the drawing.
let decodedSrcs = new Set<string>();
let decodedWell = true;
let picturesCame: ReadonlySet<string> | null = null;
decodeOffPage({
  // Of a project just opened, each in a task of its own once its first part shows, as
  // sending the pictures to the worker takes as long as drawing a part.
  decode: async (src, width, height) => {
    if (opening.drawing) {
      await new Promise<void>((resolve) =>
        framePace().frame(() => setTimeout(resolve)),
      );
    }
    return decoder.decode(src, width, height);
  },
  decoded: (src, fine) => {
    decodedSrcs.add(src);
    decodedWell &&= fine;
    drawDecodedSoon(DECODED_DRAW);
  },
});
/** Draws the pictures that came decoded, those of a while together. */
function drawDecodedSoon(ms: number) {
  if (!decodedSoon) {
    decodedSoon = true;
    setTimeout(() => {
      decodedSoon = false;
      drawDecoded();
    }, ms);
  }
}
/** Draws the pictures that came decoded; those of a project that is still being drawn once it is. */
function drawDecoded() {
  if (opening.drawing || decodedSrcs.size === 0) {
    return;
  }
  // During a drag, or where one decoded not, the whole is drawn anew.
  if (decodedWell && !gesture) {
    picturesCame = decodedSrcs;
    scenes.forgetOther();
  } else {
    scenes.forget();
  }
  decodedSrcs = new Set();
  decodedWell = true;
  liveRedraw();
}
// CanvasKit made anew where it trapped, the canvas drawn again; told once.
let renewing = false;
renewKit = (reason) => {
  if (!isKitTrap(reason)) {
    return false;
  }
  if (renewing) {
    return true;
  }
  if (life.renewals >= MOST_RENEWALS) {
    return false;
  }
  renewing = true;
  // While it starts again, marked for the end-to-end test; where it doesn't within a
  // while, the window says that the canvas failed rather than staying dead in silence.
  document.body.dataset.canvasRenewing = String(life.renewals + 1);
  let late: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
    late = undefined;
    showFailure(
      document,
      new Error(
        `CanvasKit didn't start again within ${RENEW_WAIT / 1000} s after: ${failureMessage(reason)}`,
      ),
      locale,
    );
  }, RENEW_WAIT);
  void CanvasKitInit({ locateFile: kitFile })
    .then((fresh) => {
      if (late === undefined) {
        // Too late: the window said that it failed.
        return;
      }
      life.renew(readingFast(fresh));
      // What the drawings kept went with the CanvasKit before.
      forgetKit(kit);
      forgetPassOverlay();
      scenes.drop();
      parts.forget();
      drawing.renewed();
      showRenewed(document, text("canvas.renewed"), life.renewals);
      repaint();
    })
    .catch((why: unknown) => showFailure(document, why, locale))
    .finally(() => {
      clearTimeout(late);
      renewing = false;
      delete document.body.dataset.canvasRenewing;
    });
  return true;
};
const dark = matchMedia("(prefers-color-scheme: dark)");
let current: Document | undefined;
/**
 * The tab whose drawing `current` is, which each step by hand names: the main process
 * may show another already, whose ids name other objects.
 */
let currentTab: number | undefined;
// Whose the next key is (keys.ts): the canvas's, or that of a control that the keyboard
// brought the focus to, by Tab or by the arrows of its bar.
const heldFocus = new HeldFocus();
/** The options of the materials, as the layers and the artboard show them last. */
let shownPicker = "";
/** What a screen reader says of the chat and of the bars over the canvas, line by line. */
const announcer = new Announcer<HTMLElement>(
  document.querySelector("#chat-status") as HTMLElement,
  () => document.createElement("div"),
);
addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Tab") {
      heldFocus.tab();
      // The focus goes on once every handler had the key, before the page does more.
      setTimeout(() => heldFocus.tabbed());
    }
  },
  true,
);
addEventListener("focusin", (event) =>
  heldFocus.focused(event.target as Element),
);
/** The control that had the focus last in each part of the window, by the part. */
const lastIn = new Map<string, HTMLElement>();
addEventListener("focusin", (event) => {
  const control = event.target as HTMLElement;
  const home = WINDOW_PARTS.find(({ part }) => control.closest(part));
  if (home) {
    lastIn.set(home.part, control);
  }
});
/** What takes the focus in a part of the window that shows; the part itself for the canvas. */
function controlsOf({ part, start }: (typeof WINDOW_PARTS)[number]) {
  const home = document.querySelector<HTMLElement>(part);
  const controls = !home
    ? []
    : start === null
      ? [home]
      : [...home.querySelectorAll<HTMLElement>(TABBABLE)];
  return controls.filter((control) =>
    control.checkVisibility({ visibilityProperty: true }),
  );
}
// F6 goes to the next part of the window, Shift+F6 to the one before: past the objects of
// the canvas and the controls of the others, which Tab goes through one by one.
addEventListener("keydown", (event) => {
  if (
    event.key !== "F6" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    document.querySelector("dialog[open]")
  ) {
    return;
  }
  event.preventDefault();
  const controls = WINDOW_PARTS.map(controlsOf);
  const to = nextPart(
    controls.map((each) => each.length > 0),
    WINDOW_PARTS.findIndex(({ part }) => document.activeElement?.closest(part)),
    event.shiftKey,
  );
  const { part, start } = WINDOW_PARTS[
    to ?? 0
  ] as (typeof WINDOW_PARTS)[number];
  const control =
    to === null
      ? undefined
      : entryOf(
          controls[to] as HTMLElement[],
          lastIn.get(part),
          (each) => start !== null && each.matches(start),
        );
  if (control) {
    // Its ring shows, and its keys are its own, as after Tab.
    heldFocus.hold(control);
    control.focus();
  }
});
addEventListener(
  "pointerdown",
  (event) => {
    const control = (event.target as Element).closest(
      "button, input, select, textarea, a, summary, [tabindex]",
    );
    if (control) {
      heldFocus.clicked(control);
    }
  },
  true,
);
/**
 * Draws a panel anew with what the user has in hand in it (panel-redraw.ts); a control
 * that the keyboard brought the focus to keeps its keys as it is drawn anew.
 */
function drawPanel(
  redraw: PanelRedraw,
  panel: HTMLElement,
  same: boolean,
  write: () => void,
) {
  const before = document.activeElement as HTMLElement | null;
  const again = redraw.draw(panel, before, same, write);
  if (before && again) {
    heldFocus.passOn(before, again);
  }
}
/** Where the focus is as a key comes to a part of the page. */
function keyFocusAt(target: EventTarget | null): KeyFocus {
  const on = target instanceof Element ? target : document.body;
  return keyFocus({
    sheet: document.querySelector("dialog:modal") !== null,
    canvas:
      on === canvas || on === document.body || on === document.documentElement,
    field: on.matches("input, textarea, select"),
    held: heldFocus.has(on) || on.closest("#add-menu") !== null,
  });
}
// The picture of each tab with a large drawing, taken after each drawing, which shows
// at once when its tab is chosen again, on a layer above the canvas, while the drawing
// itself follows a moment later.
const pictures = new TabPictures(
  () => document.createElement("canvas"),
  (into, of) => {
    if (into.width !== of.width || into.height !== of.height) {
      into.width = of.width;
      into.height = of.height;
    }
    // What shows: the canvas, or the layer that software draws on once WebGL is gone.
    const shown =
      drawing.renderer === "webgl"
        ? canvas
        : (document.querySelector<HTMLCanvasElement>("#canvas-software") ??
          canvas);
    const context = into.getContext("2d");
    context?.clearRect(0, 0, into.width, into.height);
    context?.drawImage(shown, 0, 0);
  },
);
/** The picture that shows above the canvas now, until the drawing is drawn. */
let pictureShown: HTMLCanvasElement | null = null;
function hidePicture() {
  pictureShown?.remove();
  pictureShown = null;
}
/** The tab whose document the canvas draws, and the revision of its history. */
let pictureTab: number | null = null;
let shownRevision: number | undefined;
/** What a picture taken of the canvas now shows. */
function pictureOf() {
  return {
    revision: shownRevision,
    width: canvas.width,
    height: canvas.height,
    dark: dark.matches,
  };
}
/** The drawing as a nesting of an agent tries it now, which the canvas shows until its step. */
let looking: Document | null = null;
// The sheet whose preview the canvas shows, how it makes it, and the document it was
// last made from (see previewSheet).
let sheetPreview: (() => SheetMade | Promise<SheetMade>) | null = null;
let sheetPreviewRun = 0;
// When it is made anew: at the next frame, or once the keys rest where it takes long.
const previewPace = new PreviewPace(() => void showSheetPreview(), {
  frame: (run) => {
    const asked = requestAnimationFrame(run);
    return () => cancelAnimationFrame(asked);
  },
  rest: (run, ms) => {
    const asked = setTimeout(run, ms);
    return () => clearTimeout(asked);
  },
});
let sheetPreviewBase: Document | null = null;
/**
 * The sheets that work on the drawing shown by the ids of its objects and its layers,
 * which name others in every other drawing.
 */
const drawingSheets = new Set<HTMLDialogElement>();
/** Closes them as another drawing takes the place of theirs, without a step. */
function closeDrawingSheets() {
  endSheetPreview(false);
  // The view that they bring back as they close was of that drawing too.
  inlayViewBefore = undefined;
  orderShown = 0;
  for (const sheet of drawingSheets) {
    if (sheet.open) {
      sheet.close();
    }
  }
}
// Whether the slider of a bent text or of the adjustments of a picture moves, while the
// inspector stays as it is and the canvas shows the text or the picture so far.
const sliderHold = new SliderHold();
/** The steps of a slider of the adjustments in a row, which undo takes back as one. */
let sliding: NudgeRun | null = null;
// The object under the pointer that a click would take while a side, a curve or another
// object is chosen, which the canvas outlines.
let pickHover: string | null = null;

/**
 * Shows above the canvas what a click takes now, with the button that gives it up, as
 * Escape does; null hides it.
 */
// What the button of the hint does that ends the choice well, where it has one.
let pickAction: (() => void) | null = null;
function showPickHint(
  hint: string | null,
  action?: { readonly label: string; readonly run: () => void },
) {
  let bar = document.querySelector<HTMLElement>("#pick-hint");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "pick-hint";
    const words = document.createElement("span");
    const go = document.createElement("button");
    go.type = "button";
    go.className = "pick-go";
    go.addEventListener("click", () => pickAction?.());
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "pick-cancel";
    cancel.addEventListener("click", () => {
      // As the key would come, from within the page, which the handlers of keys expect.
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    bar.append(words, go, cancel);
    canvas.parentElement?.append(bar);
  }
  bar.hidden = hint === null;
  announcer.bar(bar.id, hint);
  pickAction = action?.run ?? null;
  const [words, go, cancel] = bar.children as unknown as HTMLElement[];
  (words as HTMLElement).textContent = hint ?? "";
  (go as HTMLButtonElement).hidden = !action;
  (go as HTMLElement).textContent = action?.label ?? "";
  (cancel as HTMLElement).textContent = text("pick.cancel");
}
let view: View | undefined;
/** The view as it was fitted by itself, which follows the window until the user moves it. */
let autoView: View | undefined;
// The system may take the context of WebGL away, such as when its GPU resets, and
// may never give it back: the canvas draws on in software at once.
canvas.addEventListener("webglcontextlost", () => {
  scenes.forget();
  drawing.lost();
  repaint();
});
/** The ids of the selected objects, in the order of their selection. */
let selection: string[] = [];
/**
 * The stack of prints of the one picture selected on the O1 (pass-stack.ts): the pass
 * being edited, its tool on the canvas and the look on the material, for that picture.
 */
let passUi: PassUi = PASS_UI;
/** What the user's tests of their devices said of what is marked Experimental. */
let deviceMarks: MarkStates = {};
/** How the guided test of the devices stands, which the page asks for as it starts. */
let tests: DeviceTestsState | null = null;
/** Whether a step's command runs, or ran last: what the devices say then goes to the step. */
let testRuns = false;
let passUiOf = "";
/** A stroke of the brush over a picture with print passes, as shares of the picture. */
let passStroke: { readonly id: string; readonly points: Point[] } | null = null;
/** What the canvas shows over that picture, made for a key of what it shows, and the one being made. */
let passShown: {
  readonly key: string;
  readonly id: string;
  readonly overlay: PassOverlay;
} | null = null;
let passMaking: string | null = null;
/**
 * The cell of a material test that the last click on the canvas hit, whose values
 * Save as Preset… keeps, while its grid is selected as one; null for none.
 */
let pickedCell: string | null = null;
// The user's library of materials, for every project, as main keeps it: Promptline's
// until it has said it. The inspector of a material test reads it from the first paint.
let library: LibraryView = {
  materials: MATERIALS.map((material) => ({
    ...material,
    origin: "built-in" as const,
  })),
  restorable: false,
};
/** The selection that the inspector showed last; a new one fades in. */
let lastInspected = "";
/** How often the list of the layers was written, and the selection marked in it last. */
let treeWritten = 0;
let treeMarked = { written: -1, selected: "" };
/** The drag on the canvas that goes on, which the first drawing already asks for. */
let gesture: Gesture | null = null;
/** The number of the glide of the view; a newer one, or a view set by hand, ends it. */
let gliding = 0;
/** How many steps the list of the history showed last, so that a new one comes in; -1 before the first. */
let shownSteps = -1;
/**
 * The place in the history of the step of a measurement of the red dot that a click
 * chose there, whose heights the canvas marks until the history goes elsewhere or
 * its panel closes; null for none.
 */
let heightsAt: number | null = null;
/** The tabs that the tab bar showed last, so that a new one grows in. */
let knownTabs = new Set<number>();
/** The tab whose menu is open, which its commands act on. */
let menuTab: number | null = null;
/** A tab dragged along the tab bar, from where the pointer took it. */
let tabDrag: {
  id: number;
  element: HTMLElement;
  startX: number;
  moved: boolean;
} | null = null;
/** Whether a drag of a tab just ended, whose click chooses nothing. */
let tabDragged = false;
/** The path whose points the select tool edits, its parts, and the selected point. */
let points: {
  id: string;
  d: string;
  parts: Draft[];
  preview: Draft[] | null;
  selected: PointRef | null;
} | null = null;
/** The solver of the constraints, loaded once points are edited the first time. */
let solver: Solver | null = null;
/**
 * The constraint that waits for a click: a relation for the point that starts the other
 * side, a pair for the other point, symmetric with its other point for the side to
 * mirror about, and a pin on another object for a point of it.
 */
let relating: {
  kind: ConstraintKind | "pin-on";
  from: number;
  other?: number;
} | null = null;
/** Why the last constraint of a side failed, shown below its buttons until the next. */
let constraintProblem: string | null = null;

/** Keeps a side of the path whose points are edited as the constraint says; why not, or null. */
function constrain(constraint: SideConstraint): string | null {
  if (!(points && current && solver)) {
    return text("constraints.loading");
  }
  const made = constrainEdit(current, points.id, constraint, solver);
  if (typeof made === "string") {
    return made;
  }
  const d = (made.operations[0] as unknown as { patch: { d: string } }).patch.d;
  points.d = d;
  points.parts = parsePath(d) ?? points.parts;
  void commit(made);
  return null;
}
let solverAsked = false;
function loadSolver() {
  if (solverAsked) {
    return;
  }
  solverAsked = true;
  // The solver comes in a module of its own, which the page loads only now.
  void import("../shared/document/solver.ts")
    .then(({ makeSolver }) => makeSolver("./planegcs.wasm"))
    .then((loaded) => {
      solver = loaded;
    })
    .catch((error: Error) => console.warn("The solver didn't load:", error));
}
/** The length that Keep keeps the side of the selected point at, as typed. */
let constrainLength = "";
/** The angle in degrees that the field of the side holds, for the next angle to another side. */
let constrainAngle = "90";
/** The distance in mm that the field of the point holds, for the next distance to another point. */
let constrainDistance = "10";
/** The font that the page brings, Inter, once it is read; texts wait for it. */
let font: OutlineFont | null = null;
/** A text just written, which the inspector gives its words once the document has it. */
let pendingText: string | null = null;
/**
 * The text that the text tool wrote last, with the key of its step: its first words
 * join that step, so that undo takes the text back as one, and a text emptied before
 * anything else happened leaves no step behind.
 */
let freshText: { readonly id: string; readonly joins: string } | null = null;
/** What the user typed for a text just written before its field could take it. */
let typedAhead: TypedAhead | null = null;
/** Whether Space is held over the canvas, so that a drag moves the view with any tool. */
let spaceHeld = false;
/** The groups that the tree of the objects shows folded. */
const collapsedGroups = new Set<string>();
/** The marker of the gradient in the inspector that the user selected, if any. */
let selectedStop: number | null = null;
/** The marker of the gradient that the pointer moves, on its bar. */
let draggedStop: { index: number; bar: HTMLElement; moved: boolean } | null =
  null;
// The check for the machine: the document it checked last, and what it found.
const checkButton = document.querySelector("#check") as HTMLButtonElement;
const checkList = document.querySelector("#check-list") as HTMLElement;
let checked: Document | null = null;
let findings: Finding[] = [];
/** How many places the check lists no more, and the place of a finding that it shows. */
let checkState: CheckListState = {};
/** Where the place of a finding is, which the canvas rings, while the list shows it. */
let findingSpot: [number, number] | null = null;
/** The path that the pen draws, until it ends. */
const pen: { draft: Draft | null; dragging: boolean; hover: Point | null } = {
  draft: null,
  dragging: false,
  hover: null,
};
const measure = (d: string) => pathBounds(kit, d);
/** The box of an object on the artboard as the canvas measures it, one function for the counts to keep their silhouettes by. */
const measuredBox = (object: DrawObject) => boundsOf(object, measure);
/**
 * The box of an object as the canvas measures it, or, where it hasn't yet, as the
 * thread that read its project worked it out: what asks only which objects may reach
 * somewhere needn't wait until the canvas has read the paths of all of them.
 */
const nearBox = (object: DrawObject) => {
  const measured = boundsKnown(object, measure);
  return measured === undefined
    ? (boxKnown(object) ?? measuredBox(object))
    : measured;
};
/** The settings of the app, which the sheet of the settings changes. */
let settings: Settings = await window.app.settings();
speak(resolveLocale(settings.language, navigator.language));
/** The grid: shown or not, its spacing, and whether drawing and moving snap to it. */
let gridSetting: GridSetting = "auto";
/** The style that Copy Style took, which Paste Style gives the selection. */
let styleCopied: CopiedStyle | null = null;
let gridShown = true;
/** Whether the canvas shows only the outlines, as hairlines. */
let outlineView = false;
/** Whether the canvas shows the design made of its material, for a customer to see. */
let materialView = false;
/**
 * What the canvas shows of the bed, the photo or the scan and what was found on it, as
 * the toggles of the status bar left it for every drawing; the phone follows it.
 */
let bedView: BedView = bedViewOf(settings);
/** Their toggles in the status bar, which each frame of the canvas shows. */
const photoButton = document.querySelector(
  "#toggle-photo",
) as HTMLButtonElement;
const foundButton = document.querySelector(
  "#toggle-found",
) as HTMLButtonElement;
/** The settings that the grid and the snapping took last; none before the first. */
let gridTaken: Settings | null = null;
/** The live video of the X1: how it stands, and how its pictures come. */
let liveStatus: LiveStatus = LIVE_OFF;
let liveStats: LiveStats = NO_STATS;
/** Whether this computer can't decode the video, as the worker found. */
let liveUnsupported = false;
/** Whether the canvas shows the live video under the drawing, and the sheet its picture. */
let liveOnCanvas = false;
let liveInSheet = false;
/** The camera live, one at a time, as the bar of the canvas and the sheet choose it. */
let liveCamera: BedCamera = "far";
/** The camera whose picture the layer of the canvas shows now, as the worker says. */
let liveDrawn: BedCamera | null = null;
/** The frame that the drawing leaves clear for the video, one object while it stays. */
let liveFrame: LiveHole | null = null;
/** The layer of the canvas that the worker draws the video on, under the drawing. */
const liveLayer = document.querySelector("#live-layer") as HTMLCanvasElement;
let liveLayerShown = "";
/** The quick actions over the field of the chat, as they were last shown. */
const quickBox = document.querySelector(".quick-actions") as HTMLElement;
let quickShown = "";
/** The answers that the agent offered to its last message, which the quick actions show in place of those of the selection. */
let chatReplies: readonly string[] = [];
/** The start page of an empty tab, and the tabs where it was put aside. */
const startPage = document.querySelector("#start-page") as HTMLElement;
const startDismissed = new Set<number>();
let startShown = false;
/** The recipes of the chat, the newest first. */
let recipes: Recipe[] = [];
let snapping = true;
/** The line that the tool Measure measures, from where it went down to where it is. */
let measuring: {
  from: readonly [number, number];
  to: readonly [number, number];
} | null = null;
/** Shows the distance and the angle of the measure in the status bar, while the tool is chosen. */
function showMeasured() {
  const output = document.querySelector("#measured") as HTMLOutputElement;
  const shown = measuring && canvas.dataset.activeTool === "measure";
  output.hidden = !shown;
  output.textContent = shown
    ? measurementText(
        measuring?.from ?? [0, 0],
        measuring?.to ?? [0, 0],
        locale,
      )
    : "";
  canvas.dataset.measured = output.textContent;
}
/** The smart guides of the move or the drawing under way. */
let guides: Guide[] = [];
/** The distances of the selection being moved to its nearest neighbours, with their lengths. */
let distances: Spacing[] = [];
const distanceTags = document.querySelector("#distance-tags") as HTMLElement;
// The variants of a design side by side: a button above the place of each keeps it,
// its objects onto the artboard, and removes the others, in one step. When one more
// comes, the view glides to show them all, and back to the artboard when none is left.
const variantPicks = document.querySelector("#variant-picks") as HTMLElement;
/** How many variants the drawing of the tab had; null for a tab chosen again, which keeps its view. */
let variantsSeen: number | null = 0;
function showVariantPicks(at: View, shown: Document) {
  const names = variantsOf(shown).map((each) => each.name);
  variantPicks.hidden = names.length === 0;
  if (variantPicks.dataset.shown !== `${locale}:${names.join()}`) {
    variantPicks.innerHTML = variantPicksHtml(names, locale);
    variantPicks.dataset.shown = `${locale}:${names.join()}`;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  for (const button of variantPicks.querySelectorAll<HTMLElement>(
    "[data-variant]",
  )) {
    const [x, y] = variantPickAt(shown, button.dataset.variant as VariantName);
    button.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
    button.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
  }
}
function seeVariants(shown: Document) {
  const variants = variantsOf(shown);
  const last = variants.at(-1);
  const seen = variantsSeen ?? variants.length;
  const [more, gone] = [
    variants.length > seen,
    variants.length === 0 && seen > 0,
  ];
  variantsSeen = variants.length;
  if (gone) {
    fitArtboard();
  } else if (more && last && last.name !== "A") {
    glide(fitBox(wholeArea(shown), canvas.width, canvas.height, insets()));
  }
}
variantPicks.addEventListener("click", (event) => {
  const name = (event.target as Element).closest<HTMLElement>("[data-variant]")
    ?.dataset.variant;
  const made = current && name && pickVariantEdit(current, name as VariantName);
  if (made && typeof made !== "string") {
    selection = made.ids;
    void commit(made);
  }
});
// The plates of the drawing in rows of three: the bar in the status bar shows each with
// what lies on it, and a click shows that plate, which xTool Studio then opens; the
// name of each stands over its corner, whole. When more plates come, the view shows
// them all.
const plateBar = document.querySelector("#plate-bar") as HTMLElement;
const plateTags = document.querySelector("#plate-tags") as HTMLElement;
/** The plate, counted from 0, that the window shows, which xTool Studio opens. */
let plateShown = 0;
/** Counts the plates chosen and asked for, so that an answer from before a choice counts no more. */
let plateAsks = 0;
/** How many plates the drawing of the tab had; null for a tab chosen again, which keeps its view. */
let platesSeen: number | null = 1;
/**
 * The area of the whole drawing: every plate, the variants beside the artboard, and the
 * photo of the bed where it shows.
 */
function wholeArea(shown: Document) {
  const area = shownArea(shown.artboard, canvasBed(shown), bedView.photo);
  const plates = platesSize(plateSlot(shown), platesOf(shown));
  const right = Math.max(
    area.x + area.width,
    plates.width,
    variantsWidth(shown),
  );
  const bottom = Math.max(area.y + area.height, plates.height);
  return { ...area, width: right - area.x, height: bottom - area.y };
}
/** Where the plate shown begins on the canvas, its left and top edge in mm: the laser's places on it lie that far away. */
function plateShownCorner(): readonly [number, number] {
  return current ? plateCornerOf(current, plateShown) : [0, 0];
}

/** A box on the canvas in mm on the plate shown, as the laser takes it; null stays null. */
function onPlateShown(box: Box | null): Box | null {
  const [left, top] = plateShownCorner();
  return box && { ...box, x: box.x - left, y: box.y - top };
}

function showPlates(at: View, shown: Document) {
  // What lies on each plate, of the drawing, not of a step being shown.
  const whole = current ?? shown;
  const plates = platesOf(whole);
  plateShown = Math.min(plateShown, plates - 1);
  // Of a project that is still coming, the plates show once their times are known.
  const summaries =
    plates > 1 && !opening.settling ? plateSummaries(whole) : [];
  const key = `${locale}:${plateShown}:${JSON.stringify(summaries)}`;
  if (plateBar.dataset.shown !== key) {
    // The focus stays in the bar: on the button that had it, such as the one that adds
    // a plate, or on the plate shown where a plate had it, as the keys choose plates.
    const active = document.activeElement as HTMLElement | null;
    const focused = active && plateBar.contains(active) ? active : null;
    const scrolled = plateTrack()?.scrollLeft ?? 0;
    plateBar.innerHTML = plateBarHtml(summaries, plateShown, locale);
    plateBar.dataset.shown = key;
    const track = plateTrack();
    const pressed = plateBar.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    // Where the plates are many, their track scrolls: to a plate just added at its
    // end, else from where it was to the plate shown.
    if (track && summaries.length > Number(plateBar.dataset.count ?? 0)) {
      track.scrollLeft = track.scrollWidth;
    } else if (track) {
      track.scrollLeft = scrolled;
      pressed?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    if (focused) {
      const again =
        focused.dataset.plateAdd !== undefined
          ? plateBar.querySelector<HTMLElement>("[data-plate-add]")
          : focused.dataset.plateScroll !== undefined
            ? plateBar.querySelector<HTMLElement>(
                `[data-plate-scroll="${focused.dataset.plateScroll}"]`,
              )
            : pressed;
      if (again) {
        heldFocus.passOn(focused, again);
        again.focus({ preventScroll: true });
      }
    }
    plateBar.dataset.count = String(summaries.length);
    showPlateEdges();
    fitStatusBarSoon();
  }
  const tags = platesOf(shown);
  plateTags.hidden = tags <= 1;
  // The names with the side of each plate of two sides, Plate 1 · front.
  const tagNames = sidedNames(shown, text("plates.front"), text("plates.back"));
  const tagKey = `${locale}:${tags}:${JSON.stringify(tagNames ?? [])}`;
  if (plateTags.dataset.shown !== tagKey) {
    plateTags.innerHTML = plateTagsHtml(tags, locale, tagNames);
    plateTags.dataset.shown = tagKey;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  for (const tag of plateTags.querySelectorAll<HTMLElement>(
    "[data-plate], [data-plate-name]",
  )) {
    const plate = Number(tag.dataset.plate ?? tag.dataset.plateName);
    const [x, y] = plateTagAt(shown, plate);
    tag.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
    tag.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
    if (tag.tagName === "BUTTON") {
      tag.setAttribute("aria-pressed", String(plate === plateShown));
      // Whole, in lines over its plate as wide as the plate and the space beside it,
      // so that the names of plates side by side don't overlap.
      (tag.firstElementChild as HTMLElement).style.maxWidth =
        `${Math.max(96, (plateSlot(shown).width + plateSpaces(plateSlot(shown)).across) * at.scale * across - 12)}px`;
    }
  }
}
/** The track of the plates, which scrolls where they are many; none for one plate. */
function plateTrack(): HTMLElement | null {
  return plateBar.querySelector<HTMLElement>(".plate-track");
}
/** The arrows at the ends of the track where the plates don't fit, and the fade of an end that hides more. */
function showPlateEdges() {
  const track = plateTrack();
  const edges = track
    ? plateEdges(track.scrollLeft, track.clientWidth, track.scrollWidth)
    : { more: false, before: false, after: false };
  plateBar.toggleAttribute("data-more", edges.more);
  plateBar.toggleAttribute("data-before", edges.before);
  plateBar.toggleAttribute("data-after", edges.after);
  for (const arrow of plateBar.querySelectorAll<HTMLButtonElement>(
    "[data-plate-scroll]",
  )) {
    arrow.disabled =
      Number(arrow.dataset.plateScroll) < 0 ? !edges.before : !edges.after;
  }
}
// Scroll events don't bubble, so the bar hears its track's as they pass down to it.
plateBar.addEventListener("scroll", showPlateEdges, true);
new ResizeObserver(showPlateEdges).observe(plateBar);
// Where the status bar is too narrow for all that it shows, as in a small window beside
// the sidebar, the place of the pointer gives way and each plate shows only its name;
// where even that leaves no room for a whole plate, the zoom, and then the measure: the
// plates keep their room, so that each one can be chosen, as their track would
// otherwise shrink to nothing under the sidebar.
const statusBar = document.querySelector("#statusbar") as HTMLElement;
/** Whether the status bar shows all that it holds, and a whole plate where they scroll. */
function statusBarFits(): boolean {
  const whole = () => statusBar.scrollWidth - statusBar.clientWidth <= 0.5;
  const track = plateTrack();
  const plate = track?.querySelector<HTMLElement>(".plate");
  if (!track || !plate) {
    return whole();
  }
  // With the arrows of the track as they would be here, not as they were: none where
  // all the plates fit, else both. Arrows of before would take room that they won't, or
  // leave room that they take, and the bar would swing between two ways to fit.
  plateBar.removeAttribute("data-more");
  if (track.scrollWidth - track.clientWidth <= 0.5) {
    return whole();
  }
  plateBar.setAttribute("data-more", "");
  return whole() && track.clientWidth >= plate.offsetWidth;
}
/** What the status bar leaves out, one after the other, where it is too narrow. */
const STATUS_GIVES = ["data-tight", "data-no-zoom", "data-no-measured"];
function fitStatusBar() {
  // Measured with all that it shows first, at once, so that no frame shows it so.
  for (const each of STATUS_GIVES) {
    statusBar.removeAttribute(each);
  }
  for (const each of STATUS_GIVES) {
    if (statusBarFits()) {
      break;
    }
    statusBar.toggleAttribute(each, true);
  }
  showPlateEdges();
}
let statusFitting = 0;
/** Fits the status bar at the next frame, once for all that changed its room. */
function fitStatusBarSoon() {
  cancelAnimationFrame(statusFitting);
  statusFitting = requestAnimationFrame(fitStatusBar);
}
// Its room changes with the window and the sidebar, and what it holds with each part.
const roomObserver = new ResizeObserver(fitStatusBarSoon);
for (const each of [
  statusBar,
  ...statusBar.children,
  document.querySelector("#sidebar") as HTMLElement,
]) {
  roomObserver.observe(each);
}
window.addEventListener("resize", fitStatusBarSoon);
// The wheel of a mouse scrolls the plates sideways, as a trackpad does.
plateBar.addEventListener(
  "wheel",
  (event) => {
    const track = plateTrack();
    const across = wheelAcross(event.deltaX, event.deltaY);
    if (!track || track.scrollWidth <= track.clientWidth || across === 0) {
      return;
    }
    event.preventDefault();
    track.scrollLeft += across;
  },
  { passive: false },
);
// The arrow keys show the plate before or after the one shown, as the bar is a toolbar.
plateBar.addEventListener("keydown", (event) => {
  if (
    !(event.key === "ArrowLeft" || event.key === "ArrowRight") ||
    !(event.target as Element).closest(".plate-track")
  ) {
    return;
  }
  // The plates' alone: the arrow keys move no object that is selected meanwhile.
  event.preventDefault();
  event.stopPropagation();
  showPlate(plateShown + (event.key === "ArrowLeft" ? -1 : 1));
});
/** When the drawing takes more plates than before, the view shows them all. */
function seePlates(shown: Document) {
  const plates = platesOf(shown);
  const seen = platesSeen ?? plates;
  platesSeen = plates;
  if (plates > seen && !opening.settling) {
    fitArtboard();
  } else if (plates > seen && view) {
    // A project that was just opened shows whole from its first part on, rather than
    // drawn in the view of the drawing before and then once more in its own.
    gliding += 1;
    view = zoomedView(shown, view, "fit");
  }
}
/**
 * Shows a plate, which xTool Studio then opens, and the view glides to it; or, from
 * its name over the canvas, makes it the plate shown where the view stays, so that a
 * second click of a double click finds the name where it was. A plate that the agent
 * showed, the main process knows already, and its tool moved the photo of the bed.
 */
function showPlate(at: number, glideTo = true, byAgent = false) {
  if (!current) {
    return;
  }
  plateShown = Math.min(Math.max(at, 0), platesOf(current) - 1);
  plateAsks += 1;
  if (!byAgent) {
    void window.app.plate(plateShown);
  }
  // The photo of the bed or the scan, with what was found on it, follows the plate
  // chosen, as the material for it lies in the laser; the live picture does by itself.
  if (!byAgent && current.bed && bedPlate(current) !== plateShown) {
    void commit({
      label: `Move the bed photo to plate ${plateShown + 1}`,
      operations: [
        { type: "set-bed", bed: bedOnPlate(current.bed, plateShown) },
      ],
    }).then(() => {
      if (laserSheet.open) {
        showLaser();
      }
    });
  }
  if (laserSheet.open) {
    showLaser();
  }
  if (glideTo) {
    glide(
      fitBox(
        plateBox(current, plateShown),
        canvas.width,
        canvas.height,
        insets(),
      ),
    );
  }
  repaint();
}
// A plate that the agent shows, as the user's click on it does: the view glides to it,
// so that the user watches where the agent works. One that the drawing doesn't take
// yet waits for the step that adds it.
let plateComing: number | null = null;
window.app.onPlateShown((at) => {
  if (current && at < platesOf(current)) {
    plateComing = null;
    showPlate(at, true, true);
  } else {
    plateComing = at;
  }
});
/** The plate that the agent showed before the step that adds it came, once it came. */
function showPlateComing(shown: Document) {
  if (plateComing !== null && plateComing < platesOf(shown)) {
    const at = plateComing;
    plateComing = null;
    showPlate(at, true, true);
  }
}
plateBar.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("button");
  if (button?.dataset.plateScroll !== undefined) {
    // An arrow scrolls the plates by most of what the track shows.
    const track = plateTrack() as HTMLElement;
    track.scrollBy({
      left: Number(button.dataset.plateScroll) * track.clientWidth * 0.8,
      behavior: "smooth",
    });
    return;
  }
  if (!(button && current)) {
    return;
  }
  if (button.dataset.plate !== undefined) {
    showPlate(Number(button.dataset.plate));
    return;
  }
  void commit(
    button.dataset.plateRemove === undefined
      ? addPlateEdit(current)
      : removePlateEdit(current, Number(button.dataset.plateRemove)),
  );
});
/**
 * Names a plate in place of its button, in the bar or over the canvas, to tell it
 * apart: Enter or leaving the field keeps the name, an empty one takes it away, and
 * Escape keeps the old one.
 */
function namePlateIn(button: HTMLElement, holder: HTMLElement) {
  if (!current) {
    return;
  }
  const at = Number(button.dataset.plate);
  const template = document.createElement("template");
  template.innerHTML = plateNameFieldHtml(at, plateNameOf(current, at), locale);
  const field = template.content.firstElementChild as HTMLInputElement;
  field.style.left = button.style.left;
  field.style.top = button.style.top;
  button.replaceWith(field);
  field.focus();
  field.select();
  const tab = currentTab;
  let done = false;
  const end = (keep: boolean) => {
    if (done) {
      return;
    }
    done = true;
    const value = field.value;
    // The bar and the names anew, with the name or without.
    delete holder.dataset.shown;
    field.remove();
    if (current) {
      // Another tab chosen meanwhile has a plate of its own there.
      const edit =
        keep && currentTab === tab ? namePlateEdit(current, at, value) : null;
      if (edit) {
        void commit(edit);
      } else if (view) {
        showPlates(view, current);
      }
    }
  };
  field.addEventListener("keydown", (key) => {
    key.stopPropagation();
    if (key.key === "Enter") {
      end(true);
    } else if (key.key === "Escape") {
      end(false);
    }
  });
  field.addEventListener("blur", () => end(true));
}
plateBar.addEventListener("dblclick", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "button[data-plate]",
  );
  if (button) {
    namePlateIn(button, plateBar);
  }
});
// The name of a plate over the canvas: a click makes it the plate shown, a double
// click names it there.
plateTags.addEventListener("click", (event) => {
  const tag = (event.target as Element).closest<HTMLElement>(
    "button[data-plate]",
  );
  if (tag) {
    showPlate(Number(tag.dataset.plate), false);
  }
});
plateTags.addEventListener("dblclick", (event) => {
  const tag = (event.target as Element).closest<HTMLElement>(
    "button[data-plate]",
  );
  if (tag) {
    namePlateIn(tag, plateTags);
  }
});
/** The boxes of the objects on the layers that show, but those left out. */
function shownBoxes(
  shown: Document,
  without: ReadonlySet<string> = new Set(),
): Box[] {
  return [
    ...shown.layers
      .filter((layer) => layer.visible)
      .flatMap((layer) =>
        layer.objects.flatMap((id) => {
          const box = without.has(id)
            ? null
            : nearBox(shown.objects[id] as DrawObject);
          return box ? [box] : [];
        }),
      ),
    // The guides of the rulers, which moves and new shapes snap to too.
    ...rulerBoxes(shown.guides ?? [], shown.artboard),
  ];
}
/**
 * A point of a new shape where it lines up with the edges and the middles of the
 * others and of the plate under it, within six pixels, while snapping is on; the guides
 * show with what.
 */
function guided(
  point: [number, number],
  others: readonly Box[],
): [number, number] {
  guides = [];
  if (!(snapping && view && current)) {
    return point;
  }
  const at = { x: point[0], y: point[1], width: 0, height: 0 };
  const lined = smartSnap(
    at,
    others,
    plateUnder(current, at),
    (6 * window.devicePixelRatio) / view.scale,
  );
  guides = lined.guides;
  return [point[0] + lined.dx, point[1] + lined.dy];
}
/** The pointer on the artboard in mm, which the rulers and the status bar show. */
let pointer: [number, number] | null = null;
const accent = accentOf(appearance);

/** The parts of the canvas that the title bar, the tools and the sidebar cover, in pixels of the canvas. */
function insets(): Insets {
  const ratio = window.devicePixelRatio;
  const edge = (
    selector: string,
    side: "top" | "bottom" | "right" | "left",
  ) => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || element.getClientRects().length === 0) {
      return 0;
    }
    const box = element.getBoundingClientRect();
    return side === "left"
      ? innerWidth - box.left
      : side === "top"
        ? innerHeight - box.top
        : side === "right"
          ? box.right
          : box.bottom;
  };
  return {
    top: edge("#ruler-x", "bottom") * ratio,
    left: edge("#tools", "right") * ratio,
    right:
      Math.max(edge("#sidebar", "left"), edge("#device-test", "left")) * ratio,
    // The bar at the foot floats over the canvas: plates in rows reach down to it.
    bottom: edge("#statusbar", "top") * ratio,
  };
}

// The field of the zoom in the status bar, which shows the zoom unless the user typed
// into it since: the wheel then leaves what they type alone.
const zoomField = document.querySelector("#zoom") as HTMLInputElement;
let zoomTypedIn = false;
const cursorX = document.querySelector("#cursor-x") as HTMLOutputElement;
const cursorY = document.querySelector("#cursor-y") as HTMLOutputElement;

/** The step of the grid that drawing and moving snap to, in mm; null without snapping. */
function snapStep(): number | null {
  return snapping && view
    ? gridSpacing(gridSetting, view.scale / window.devicePixelRatio).minor
    : null;
}

/**
 * Draws a ruler with its ticks and labels in mm, and the pointer as a line in the
 * accent colour. Its canvas is in pixels of the screen, sharp on every display.
 */
function drawRuler(element: HTMLCanvasElement, axis: "x" | "y", shown: View) {
  const ratio = window.devicePixelRatio;
  const box = element.getBoundingClientRect();
  element.width = Math.round(box.width * ratio);
  element.height = Math.round(box.height * ratio);
  const context = element.getContext("2d");
  if (!context) {
    return;
  }
  context.scale(ratio, ratio);
  const across = axis === "x" ? box.width : box.height;
  const thick = axis === "x" ? box.height : box.width;
  // The view in pixels of the screen, from the start of this ruler.
  const local: View = {
    scale: shown.scale / ratio,
    offsetX: shown.offsetX / ratio - box.left,
    offsetY: shown.offsetY / ratio - box.top,
  };
  const ink =
    getComputedStyle(element).getPropertyValue("--ruler-text").trim() || "#888";
  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = 1;
  context.font = "9px ui-monospace, Menlo, Consolas, monospace";
  const lengths: Record<Tick["size"], number> = {
    label: thick,
    half: thick * 0.45,
    tick: thick * 0.25,
  };
  for (const tick of rulerTicks(local, axis, across)) {
    const at = Math.round(tick.at) + 0.5;
    const length = lengths[tick.size];
    context.beginPath();
    if (axis === "x") {
      context.moveTo(at, thick);
      context.lineTo(at, thick - length);
    } else {
      context.moveTo(thick, at);
      context.lineTo(thick - length, at);
    }
    context.stroke();
    if (tick.label !== undefined) {
      context.save();
      if (axis === "x") {
        context.fillText(formatNumber(locale, tick.label), at + 3, 9);
      } else {
        context.translate(9, at - 3);
        context.rotate(-Math.PI / 2);
        context.fillText(formatNumber(locale, tick.label), 0, 0);
      }
      context.restore();
    }
  }
  if (pointer) {
    const offset = axis === "x" ? local.offsetX : local.offsetY;
    const along = axis === "x" ? pointer[0] : pointer[1];
    const at = Math.round(offset + along * local.scale) + 0.5;
    context.strokeStyle = accent;
    context.beginPath();
    if (axis === "x") {
      context.moveTo(at, 0);
      context.lineTo(at, thick);
    } else {
      context.moveTo(0, at);
      context.lineTo(thick, at);
    }
    context.stroke();
  }
}

const rulerX = document.querySelector("#ruler-x") as HTMLCanvasElement;
const rulerY = document.querySelector("#ruler-y") as HTMLCanvasElement;
function drawRulers(shown: View) {
  drawRuler(rulerX, "x", shown);
  drawRuler(rulerY, "y", shown);
}

/**
 * How the canvas draws: "whole" draws the document anew with the inspector and the
 * panels that follow the document and the selection; "view", for a view that moves,
 * draws the canvas alone, a large document as the picture of its last drawing; "sharp"
 * draws the canvas alone anew, once a moving view rests; and "part" draws the next part
 * of a project that was just opened.
 */
type Frame = "whole" | "view" | "sharp" | "part";
/** How long the last drawing of the canvas took to reach the screen, in ms. */
let lastFlush = 0;
/** Whether the canvas shows the picture of a drawing, scaled, until it draws it sharp. */
let blurred = false;

/**
 * The objects that the canvas shows of a document, where it shows a part of it only,
 * as one plate of many or zoomed in: the drawing leaves out the others, which would
 * draw nothing on it. Null where it shows the whole, as after opening, which needs no
 * box of every object.
 */
function shownOnly(document: Document, shown: View): Shown | null {
  const area = wholeArea(document);
  const left = -shown.offsetX / shown.scale;
  const top = -shown.offsetY / shown.scale;
  if (
    area.x >= left &&
    area.y >= top &&
    area.x + area.width <= left + canvas.width / shown.scale &&
    area.y + area.height <= top + canvas.height / shown.scale
  ) {
    return null;
  }
  return {
    within: objectsWithin(
      document,
      { x: 0, y: 0, width: canvas.width, height: canvas.height },
      shown,
      nearBox,
      LINE_PIXELS * window.devicePixelRatio,
    ),
    drawable: (object) => nearBox(object) !== null,
  };
}

/** Draws a document, the current one or a preview of a step, and marks the canvas. */
function draw(shown: Document, frame: Frame = "whole") {
  const ratio = window.devicePixelRatio;
  // One surface for every drawing at this size, as surface.ts keeps it.
  const surface = drawing.surface(
    canvas,
    Math.round(canvas.clientWidth * ratio),
    Math.round(canvas.clientHeight * ratio),
  );
  canvas.dataset.renderer = drawing.renderer;
  if (!view) {
    view = fitBox(wholeArea(shown), canvas.width, canvas.height, insets());
    autoView = view;
  }
  // The grid follows the zoom in pixels of the screen, not of the canvas.
  const spacing = gridSpacing(gridSetting, view.scale / ratio);
  const colors = canvasColors(dark.matches);
  const plates = Math.max(platesOf(shown), looking ? orderShown : 1);
  // The frame of the live video under the canvas, which the drawing leaves clear; its
  // layer moves with the view, and a picture of the video draws nothing here.
  const hole = liveHoleNow();
  placeLiveLayer(view, ratio);
  // What a picture of the drawing shows, which a moving view takes only for the same.
  const shows = [
    shown,
    colors,
    gridShown,
    gridSetting,
    outlineView,
    materialView,
    bedView.photo,
    bedView.found,
    plates,
    hole,
  ];
  // The picture of the last drawing, where it shows the same: scaled for a moving view,
  // as it was where only what lies over it changes, such as the selection; not where
  // pictures came decoded since, which are drawn anew over it where they lie.
  const came = picturesCame;
  picturesCame = null;
  const scene =
    came || frame === "part"
      ? null
      : scenes.usable(surface, shows, frame === "view" ? null : view);
  /** Puts a picture of a drawing onto the canvas, where the view shows it now. */
  const putPicture = (picture: Pick<Scene, "image" | "view">) =>
    drawScene(
      kit,
      surface.getCanvas(),
      picture,
      view as View,
      colors.background,
      hole,
      drawing.renderer === "software",
    );
  const drawingOf = (document: Document, part: DrawPart | null = null) =>
    [
      kit,
      surface.getCanvas(),
      document,
      view as View,
      colors,
      gridShown && !materialView
        ? {
            spacing,
            strength: minorStrength(spacing, (view as View).scale / ratio),
          }
        : null,
      outlineView,
      materialView ? documentLook(document) : null,
      bedView,
      plates,
      part,
      hole,
      // No line thinner than 1.5 pixels of the screen, as the phone draws them.
      LINE_PIXELS * ratio,
      part && !("skip" in part) ? null : shownOnly(document, view as View),
    ] as const;
  const drawOf = (document: Document, part: DrawPart | null = null) =>
    drawDocument(...drawingOf(document, part));
  // A frame of a drag of a slow drawing: the objects it moves over the picture of the
  // others, which the first frame takes.
  const moved =
    !scene && gesture && current && scenes.slow()
      ? changedObjects(current, shown)
      : null;
  // A frame of a step of a slow drawing, such as a move of an object, a nudge or an
  // agent's: the picture of the drawing before it, and the part of the canvas that it
  // changes; or of the drawing, and the parts where pictures came decoded.
  const before =
    !scene && !moved && frame !== "view" && frame !== "part"
      ? came
        ? scenes.shown(surface, shows, view)
        : scenes.before(surface, shows, view)
      : null;
  let anew: { drawings: RegionDrawing[]; step?: Redrawn } | null = null;
  if (before && came) {
    const regions = pictureRegions(
      shown,
      came,
      view,
      nearBox,
      LINE_PIXELS * ratio,
      canvas.width,
      canvas.height,
    );
    anew = regions && {
      drawings: regionDrawings(
        shown,
        regions,
        view,
        nearBox,
        LINE_PIXELS * ratio,
      ),
    };
  } else if (before) {
    const step = redrawRegion(
      before.shows[0] as Document,
      shown,
      view,
      nearBox,
      LINE_PIXELS * ratio,
      canvas.width,
      canvas.height,
      pictureFailed,
      before.drawn,
      materialView ? documentLook(shown) : null,
    );
    anew = step && { drawings: [], step };
  }
  const stepped = before && anew ? ([before, anew] as const) : null;
  let drawn: Drawn;
  if (scene) {
    putPicture(scene);
    drawn = scene.drawn;
  } else if (moved && current) {
    const rest = [...shows.slice(1), current, view, [...moved].join(" ")];
    let under = scenes.under(surface, rest);
    // The first frame: the picture of the drawing as the drag began, drawn anew where
    // the objects that it moves lay, without them; or all but them, drawn anew.
    const start = under
      ? null
      : scenes.shown(surface, [current, ...shows.slice(1)], view);
    const lifting =
      start &&
      liftedRegion(
        current,
        moved,
        view,
        nearBox,
        LINE_PIXELS * ratio,
        canvas.width,
        canvas.height,
      );
    // The others count as in the drawing as it began, less what the moved ones count.
    const others = { objects: 0, skipped: 0 };
    if (under) {
      putPicture(under);
    } else if (start && lifting) {
      putPicture(start);
      surface.getCanvas().save();
      surface
        .getCanvas()
        .clipRect(
          kit.XYWHRect(lifting.x, lifting.y, lifting.width, lifting.height),
          kit.ClipOp.Intersect,
          false,
        );
      const within = objectsWithin(
        current,
        lifting,
        view,
        nearBox,
        LINE_PIXELS * ratio,
      );
      for (const id of moved) {
        within.delete(id);
      }
      drawOf(current, { redraw: within });
      surface.getCanvas().restore();
      under = scenes.drewUnder(surface, view, others, rest);
    } else {
      under = scenes.drewUnder(
        surface,
        view,
        drawOf(shown, { skip: moved }),
        rest,
      );
    }
    const over = drawOf(shown, { only: moved });
    if (start && lifting) {
      others.objects = start.drawn.objects - over.objects;
      others.skipped = start.drawn.skipped - over.skipped;
    }
    drawn = {
      objects: under.drawn.objects + over.objects,
      skipped: under.drawn.skipped + over.skipped,
    };
  } else if (stepped) {
    // A step that changed a few objects of a slow drawing: the picture of the drawing
    // before it, and anew only where they were and are; or where pictures came.
    const [before, { drawings, step }] = stepped;
    putPicture(before);
    drawn = before.drawn;
    const drawAnew = (
      region: Region,
      document: Document,
      redraw: ReadonlySet<string>,
    ) => {
      surface.getCanvas().save();
      surface
        .getCanvas()
        .clipRect(
          kit.XYWHRect(region.x, region.y, region.width, region.height),
          kit.ClipOp.Intersect,
          false,
        );
      const redrawn = drawOf(document, { redraw });
      surface.getCanvas().restore();
      return redrawn;
    };
    const enough = opening.part();
    for (const [at, { region, document, redraw }] of drawings.entries()) {
      // Where they take long, as all pictures of a large drawing that came at once, the
      // others come with the next frame.
      if (at > 0 && enough()) {
        for (const id of drawings
          .slice(at)
          .flatMap((each) => [...each.redraw])) {
          const object = shown.objects[id];
          if (object?.kind === "image" && came?.has(object.src)) {
            decodedSrcs.add(object.src);
          }
        }
        drawDecodedSoon(0);
        break;
      }
      drawAnew(region, document, redraw);
    }
    if (step) {
      const within = redrawnObjects(
        shown,
        step,
        view,
        nearBox,
        LINE_PIXELS * ratio,
        () => shownOnly(shown, view as View) !== null,
      );
      // It counts each object as the drawing before did, but those it counts anew.
      drawn = within.counted(drawn, drawAnew(step, shown, within.redraw));
    }
    scenes.redrew(surface, shows, drawn);
  } else if (opening.drawing && !gesture && !looking) {
    // A project that was just opened: as much of it as a frame may take, over what the
    // frames before drew.
    const part = parts.next(
      scenes,
      surface,
      view,
      shows,
      () => drawingRun(...drawingOf(shown)),
      () => opening.part(),
      (image) => putPicture({ image, view: view as View }),
      shownTab,
      lastFlush,
    );
    if (part.over) {
      // Begun anew for another view or after a step: what showed stays until it is back.
      putPicture(part.over);
    }
    if (part.done) {
      opening.drew();
    }
    drawn = part.drawn;
  } else {
    const started = performance.now();
    drawn = drawOf(shown);
    // Before the guides and the selection come over it, the picture of a slow drawing,
    // of this tab.
    scenes.drew(
      surface,
      view,
      drawn,
      shows,
      performance.now() - started + lastFlush,
      shownTab,
    );
  }
  blurred = scene !== null && !sameView(scene.view, view);
  canvas.toggleAttribute("data-coming", opening.settling);
  // Which picture the canvas shows: of the last drawing, scaled or as it was; of all
  // but what a drag moves, under it; of the drawing before a step, drawn anew where
  // the step changed it; or none, drawn anew.
  const picture = scene ? "kept" : moved ? "under" : stepped ? "stepped" : "";
  canvas.dataset.picture = blurred ? "scaled" : picture;
  canvas.dataset.look = materialView ? documentLook(shown).material : "";
  canvas.dataset.outline = String(outlineView);
  // How many pictures are still on their way from the worker that decodes them, and
  // the MB that the decoded ones and all of CanvasKit's memory take.
  canvas.dataset.decoding = String(decodingPictures());
  canvas.dataset.pictureMb = String(Math.round(pictureBytes() / 2 ** 20));
  canvas.dataset.heapMb = String(Math.round(heapBytes(kit) / 2 ** 20));
  drawRulers(view);
  // The guides of the rulers, with the one being dragged where it is.
  const rulerGuides = guideDrag
    ? draggedGuides(shown.guides ?? [], guideDrag)
    : (shown.guides ?? []);
  drawGuides(
    kit,
    surface.getCanvas(),
    rulerLines(rulerGuides, view, canvas.width, canvas.height),
    view,
    ratio,
    RULER_GUIDE_COLOR,
  );
  canvas.dataset.guides = String(shown.guides?.length ?? 0);
  const zoomNow = zoomShown(percentOf(view.scale, ratio), locale);
  if (!zoomTypedIn && zoomField.value !== zoomNow) {
    zoomField.value = zoomNow;
  }
  // The mask of the pass being edited, or the prints on the material, over the picture.
  drawPasses(shown, surface.getCanvas(), view);
  const selected = stillThere(shown, selection);
  const boxes = selected.flatMap((id) => {
    const box = boundsOf(shown.objects[id] as DrawObject, measure);
    return box ? [box] : [];
  });
  drawSelection(
    kit,
    surface.getCanvas(),
    boxes,
    view,
    accent,
    ratio,
    canvas.dataset.activeTool === "select" && !points ? frameOf(boxes) : null,
  );
  if (guides.length > 0) {
    drawGuides(kit, surface.getCanvas(), guides, view, ratio);
  }
  if (distances.length > 0) {
    drawGuides(
      kit,
      surface.getCanvas(),
      distances,
      view,
      ratio,
      DISTANCE_COLOR,
    );
  }
  showDistanceTags(view);
  showVariantPicks(view, shown);
  if (frame !== "part") {
    showPlates(view, shown);
  }
  if (snapMark) {
    drawSnapMark(kit, surface.getCanvas(), snapMark, view, ratio);
  }
  if (findingSpot && !checkList.hidden) {
    drawFindingMark(kit, surface.getCanvas(), findingSpot, view, ratio);
  }
  const hovered = pickHover ? shown.objects[pickHover] : undefined;
  if (hovered) {
    drawHighlight(kit, surface.getCanvas(), hovered, view, accent, ratio);
  }
  canvas.dataset.snapped = snapMark ? snapMark.join(",") : "";
  // The place of a finding that the ring marks, for the walks of the tests.
  canvas.dataset.finding =
    findingSpot && !checkList.hidden ? findingSpot.join(",") : "";
  if (gesture?.kind === "marquee" || gesture?.kind === "crop") {
    drawMarquee(
      kit,
      surface.getCanvas(),
      marqueeRect(gesture.from, gesture.to),
      view,
      accent,
      ratio,
    );
  }
  if (measuring && canvas.dataset.activeTool === "measure") {
    drawMeasure(
      kit,
      surface.getCanvas(),
      measuring.from,
      measuring.to,
      view,
      accent,
      ratio,
    );
  }
  const overlay = overlayOf();
  if (overlay) {
    drawPoints(kit, surface.getCanvas(), overlay, view, accent, ratio);
  }
  showMarks(ratio);
  canvas.dataset.selected = selected.join(" ");
  // Where the artboard is, in pixels of the page: a mm, and where its origin lies.
  if (view) {
    canvas.dataset.view = [view.scale, view.offsetX, view.offsetY]
      .map((value) => value / ratio)
      .join(",");
  }
  if (frame === "whole") {
    markTree(selected);
    showBedToggles(shown);
  }
  // The points being edited: how many, and where the first is in pixels of the page.
  const editing = pointsOverlay();
  if (editing && view) {
    const [x, y] = editing.anchors[0]?.at ?? [0, 0];
    canvas.dataset.points = String(editing.anchors.length);
    canvas.dataset.firstPoint = `${(x * view.scale + view.offsetX) / ratio},${(y * view.scale + view.offsetY) / ratio}`;
  } else {
    delete canvas.dataset.points;
    delete canvas.dataset.firstPoint;
  }
  // While a marker of a gradient moves, its bar stays as it is under the pointer.
  // The inspector stays while a marker of a gradient or the slider of a bend or of an
  // adjustment moves, and while the view alone moves, which changes nothing it shows.
  if (frame === "whole" && !(draggedStop || sliderHold.held)) {
    showPanels(shown, selected);
  }
  const flushed = performance.now();
  surface.flush();
  lastFlush = scene || moved ? lastFlush : performance.now() - flushed;
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
  return drawn;
}

/** When the panels beside the canvas followed last, and how long that took, in ms. */
let panelsAt = 0;
let panelsTook = 0;
/** The panels of a frame of a drag that they skipped, which follow a moment later. */
let panelsLater: ReturnType<typeof setTimeout> | undefined;
/** A press on the inspector or the layers, whose redraws wait for its click. */
const panelPress = new PanelPress();
/**
 * Shows the inspector, the quick actions and the start page for a drawing. While a drag
 * goes on, panels that take long follow it a few times a second, and the frame they
 * skipped a moment later, so that the canvas keeps up with the pointer.
 */
function showPanels(shown: Document, selected: readonly string[]) {
  const now = performance.now();
  clearTimeout(panelsLater);
  // A project that is still coming shows in them once it is there, but what the user
  // selects of it shows at once.
  if (opening.settling && selected.length === 0) {
    showStartPage(shown);
    return;
  }
  if (panelPress.holds("inspector", () => showPanels(shown, selected))) {
    return;
  }
  // The pen between two points, a guide and the edge of the sidebar drag as well.
  const dragging =
    gesture ||
    pen.draft ||
    guideDrag ||
    document.body.classList.contains("resizing-sidebar");
  if (dragging && !panelsDue(now, panelsAt, panelsTook)) {
    panelsLater = setTimeout(
      () => showPanels(shown, selected),
      panelsWait(now, panelsAt, panelsTook),
    );
    return;
  }
  showInspector(shown, selected);
  showQuickActions(shown, selected);
  showStartPage(shown);
  panelsAt = now;
  panelsTook = performance.now() - now;
}

/** Whether a tab closed since the canvas drew, whose pictures it then frees. */
let tabClosed = false;
function paint(shown: Document) {
  current = shown;
  if (tabClosed) {
    tabClosed = false;
    keepPicturesOf(shown);
  }
  picturesFor(shownTab);
  seeVariants(shown);
  seePlates(shown);
  showPlateComing(shown);
  if (!opening.settling) {
    showDeviceButton();
  }
  if (pendingText && shown.objects[pendingText]) {
    selection = [pendingText];
  }
  selection = stillThere(shown, selection);
  syncPoints(shown);
  if (shown !== checked && !opening.settling) {
    showCheck(shown);
  }
  // A document changed under an open sheet, by an agent or by undo: its preview anew.
  if (sheetPreview && shown !== sheetPreviewBase) {
    previewPace.ask();
  }
  const drawn = draw(looking ?? shown);
  // The picture of the tab, while WebGL still holds the drawing, which it clears once shown.
  if (pictureTab !== null && !opening.drawing) {
    pictures.keep(pictureTab, pictureOf(), drawn.objects);
  }
  return drawn;
}

/** The policy of the page allows no style in the markup, so the swatches get theirs here. */
function paintSwatches(root: ParentNode) {
  for (const swatch of root.querySelectorAll<HTMLElement>(
    ".swatch[data-color]",
  )) {
    swatch.style.backgroundColor = swatch.dataset.color as string;
  }
}

/**
 * Shows the values of the selection in the inspector. A control with the focus keeps it,
 * and a field that the user is typing in keeps what they typed (panel-redraw.ts).
 */
const inspector = document.querySelector("#panel-inspector") as HTMLElement;
const inspectorRedraw = new PanelRedraw();
/** The tab and the selection that the inspector shows. */
let inspectorShows = "";
/** Whether a width or a height typed keeps the proportions, as the chain in the width says. */
let keepRatio = false;
/** How many pieces the price in the inspector is reckoned for. */
let quantity = 1;
/** What the hidden inspector showed without its price, which it shows once it shows. */
let priceWaiting: { shown: Document; selected: readonly string[] } | null =
  null;
/** The price of each document as reckoned last, with the settings and the quantity it is of. */
const prices = new WeakMap<
  Document,
  { settings: Settings; quantity: number; price: ReturnType<typeof priceOf> }
>();
/**
 * The price of the job of a document, reckoned once for it: the inspector shows again
 * for each frame of a marquee, a hover or a sheet over the same document, and for a
 * tab chosen again, and the price takes each step of each device of each plate.
 */
function priceNow(shown: Document) {
  const kept = prices.get(shown);
  if (kept?.settings === settings && kept.quantity === quantity) {
    return kept.price;
  }
  const price = priceOf(shown, settings, quantity);
  prices.set(shown, { settings, quantity, price });
  return price;
}
function showInspector(shown: Document, selected: readonly string[]) {
  // With nothing selected, the time of the job and the order of the cuts wait while the
  // chat hides the inspector, as the price does.
  const resting = selected.length === 0 && inspector.hidden;
  const inspection = withTestView(
    pricedActions(
      inspect(
        shown,
        selected,
        measure,
        locale,
        contourDistance,
        repeatFields,
        spacingGap,
        roundRadius,
        widthOf,
        settings.machines,
        capOf,
        plateShown,
        !resting,
        (family) => fonts.get(family) ?? null,
      ),
      settings.pictureModel,
      text,
    ),
    testView(
      shown,
      selected,
      pickedCell,
      library.materials,
      locale,
      modulesHere(),
    ),
  );
  // The font of a selected text is read now, for its changes to come.
  if (inspection.font) {
    void fontFor(inspection.font);
  }
  // A selected picture is likely engraved, cropped or traced next: the worker of the
  // pictures loads CanvasKit meanwhile.
  if (selected.some((id) => shown.objects[id]?.kind === "image")) {
    pictureJobs.warm();
  }
  // A marker of a gradient that is gone is no longer selected.
  const stops = inspection.gradient?.value?.stops.length ?? 0;
  if (selectedStop !== null && selectedStop >= stops) {
    selectedStop = null;
  }
  // With nothing selected, the price of the job by the rates of the settings, once the
  // inspector shows: the chat, where an agent makes its steps, hides it, and the price
  // of a traced picture at 10,000 objects took each step 0.3 s.
  const priced = selected.length === 0 && inspection !== null;
  priceWaiting = priced && inspector.hidden ? { shown, selected } : null;
  const price = priced && !inspector.hidden ? priceNow(shown) : null;
  // One part selected: how many more of it fit, as counted so far.
  const fits = fitsState(shown, selected);
  // A box beside an action, such as Turn parts, stays as the user ticked it while the
  // inspector draws anew, as a nesting ended with Escape or a step of the drawing has it.
  const ticked = new Set(
    [
      ...inspector.querySelectorAll<HTMLInputElement>(
        ".action-check input:checked",
      ),
    ].map((input) => input.dataset.act),
  );
  const html =
    selectedPointHtml(shown) +
    inspectorHtml(
      withPassUi({
        ...inspection,
        spread: spreadCount,
        ...(price
          ? { price, currency: settings.currency }
          : fits
            ? { fits }
            : {}),
        ...(selected.length === 0
          ? {
              // Beside its name, the line without a material says to choose one.
              materials: shownPicker.replace(
                `>${escapeHtml(text("layers.material"))}<`,
                `>${escapeHtml(text("inspector.chooseMaterial"))}<`,
              ),
            }
          : {}),
        // Beside the button that nests, the space that it keeps.
        ...(inspection.actions?.some((action) => action.act === "nest")
          ? { nest: { space: nestSpace, least: leastGap(shown, selected) } }
          : {}),
      }),
      locale,
      selectedStop,
      keepRatio,
      openGroups(),
      deviceMarks,
    );
  const inspected = selected.join(" ");
  const shows = `${shownTab} ${inspected}`;
  drawPanel(inspectorRedraw, inspector, shows === inspectorShows, () => {
    inspector.innerHTML = html;
  });
  inspectorShows = shows;
  // What is selected anew fades in; a change of the same selection doesn't move.
  if (inspected !== lastInspected) {
    lastInspected = inspected;
    animate(inspector, "refresh");
  }
  for (const input of inspector.querySelectorAll<HTMLInputElement>(
    ".action-check input",
  )) {
    input.checked = ticked.has(input.dataset.act);
  }
  sayNested(inspected);
  paintSwatches(inspector);
  paintGradient(inspector);
  // A text just written: its words, selected to type over. What was typed before the
  // field came goes in as though typed there, and Enter or Escape then leave it.
  if (pendingText && shown.objects[pendingText]) {
    pendingText = null;
    const ahead = typedAhead;
    typedAhead = null;
    const words =
      inspector.querySelector<HTMLInputElement>('input[name="text"]');
    words?.focus();
    words?.select();
    if (words && ahead?.words != null) {
      document.execCommand(
        ahead.words === "" ? "delete" : "insertText",
        false,
        ahead.words,
      );
    }
    if (ahead?.leave) {
      words?.blur();
    }
  }
}

/**
 * The count of how many more of the selected part fit: the document and the part it
 * counts on, its count so far, and the step that places the copies once it ends.
 */
let fitting: {
  readonly document: Document;
  readonly part: readonly string[];
  readonly key: string;
  count: number;
  done: boolean;
  capped: boolean;
  /** Where each copy lies, once the count ended; null for a part without a size. */
  matrices: readonly Matrix[] | null;
} | null = null;
// The counts of how many more fit, by a worker off the page, which a large part kept
// the window still for seconds by.
const countFits = fitter(() => new Worker("fits.js") as unknown as FitWorker);
/** The boxes of the texts not yet outlined, as the canvas measures them, for the count off the page. */
function unlinedBoxes(document: Document): Record<string, Box | null> {
  const boxes: Record<string, Box | null> = {};
  for (const object of Object.values(document.objects)) {
    if (object.kind === "text" && !object.d) {
      boxes[object.id] = measuredBox(object);
    }
  }
  return boxes;
}
/**
 * How many more of the selected part fit, as counted so far; a count of a new part
 * or a changed document starts, a few copies a frame, so that the window stays
 * responsive. Null where the selection is no part, or the canvas shows a search.
 */
function fitsState(
  shown: Document,
  selected: readonly string[],
): FitsState | null {
  const part = shown === current && !nesting ? fitsPart(shown, selected) : null;
  if (!part) {
    fitting = null;
    return null;
  }
  const key = part.join(" ");
  if (!(fitting && fitting.document === shown && fitting.key === key)) {
    startFitting(shown, part, key);
  }
  const job = fitting as NonNullable<typeof fitting>;
  return { count: job.count, done: job.done, capped: job.capped };
}
/** How long the steps rest before the count of how many more fit begins, in ms. */
const FITS_LATER = 250;
function startFitting(start: Document, part: string[], key: string) {
  const job: NonNullable<typeof fitting> = {
    document: start,
    part,
    key,
    count: 0,
    done: false,
    capped: false,
    matrices: null,
  };
  fitting = job;
  const shown = () => {
    const row = inspector.querySelector("[data-fits]");
    if (row) {
      row.outerHTML = fitsHtml(job, locale);
    }
  };
  // The count begins once the steps rest a moment: the worker takes a copy of the
  // whole drawing, a tenth of a second at 10,000 objects, which each step of a drag,
  // a nudge or an agent would pay otherwise.
  setTimeout(() => {
    if (fitting !== job) {
      return;
    }
    void countFits(
      { document: leanDocument(start), ids: part, boxes: unlinedBoxes(start) },
      (count) => {
        if (fitting === job) {
          job.count = count;
          shown();
        }
      },
    ).then((made) => {
      if (fitting !== job) {
        return;
      }
      if (!made) {
        fitOnPage(job);
        return;
      }
      job.count = made.count;
      job.capped = made.capped;
      job.matrices = made.matrices;
      job.done = true;
      shown();
    });
  }, FITS_LATER);
}
/** The count on the page, a few copies a frame, where no worker counts. */
function fitOnPage(job: NonNullable<typeof fitting>) {
  const steps = fitSteps(job.document, job.part, measuredBox);
  void (async () => {
    while (!job.done) {
      await painted();
      if (fitting !== job) {
        return;
      }
      // Copies for about a frame, then the row says how many so far.
      const until = performance.now() + 12;
      let next = steps.next();
      while (!next.done && performance.now() < until) {
        job.count = next.value.count;
        next = steps.next();
      }
      if (next.done) {
        job.matrices = next.value?.matrices ?? null;
        job.count = next.value?.count ?? 0;
        job.capped = next.value?.capped ?? false;
        job.done = true;
      } else {
        job.count = next.value.count;
      }
      const row = inspector.querySelector("[data-fits]");
      if (row) {
        row.outerHTML = fitsHtml(job, locale);
      }
    }
  })();
}

watchRefusals();
/** The tools that put something new onto a layer. */
const DRAWS: ReadonlySet<string> = new Set([
  "pen",
  "rectangle",
  "ellipse",
  "text",
]);
/** Says at the lower edge of the canvas why something didn't happen, to a screen reader too. */
function note(words: string, action?: NoteAction) {
  showNote(words, action);
  announcer.say(words);
}
/** What the machine does with the files that came in, over the canvas until the drawing goes on. */
const importCard = new ImportCard(
  document.querySelector("#import-card") as HTMLElement,
  {
    select: (layer) => {
      const lies = current?.layers.find(({ id }) => id === layer);
      selection = [...(lies?.objects ?? [])];
      repaint();
    },
    process: setLayerProcess,
    material: () => showWorkLayer(true),
    say: (words) => announcer.say(words),
  },
);
window.app.onImported((file) => importCard.add(file, current));
canvas.addEventListener("pointerdown", () => importCard.close());
/** Says that every layer is locked, so that nothing new has a place, with a button that opens one. */
function noteLockedLayers() {
  note(text("note.allLocked"), {
    label: text("note.unlockLayer"),
    run: () => {
      if (current) {
        void commit(openLayerEdit(current));
      }
    },
  });
}
/** Says that what was clicked is locked, or its layer, with a button that unlocks it. */
function noteLocked(locked: Locked) {
  note(
    locked.layer
      ? text("note.layerLocked", { name: locked.layer.name })
      : text("note.locked", { name: shownName(locked.object, text) }),
    {
      label: text("note.unlock"),
      run: () => {
        if (current) {
          void commit(unlockEdit(current, locked));
        }
      },
    },
  );
}

/**
 * Commits a step by hand; a step that the document refuses leaves it as it was, and the
 * window says why. Whether the document took it.
 */
async function commit(edit: Edit | null): Promise<boolean> {
  if (!edit || edit.operations.length === 0) {
    return false;
  }
  // Another step than a nudge takes the drawing as it is.
  nudgesSent.forget();
  const refused = await window.app.edit(
    edit.label,
    edit.operations,
    edit.joins,
    currentTab,
  );
  if (refused) {
    console.warn(`The document refused "${edit.label}":`, refused);
    note(text(refusedStep(refused)));
    repaint();
  }
  return !refused;
}

/**
 * The frame that the drawing leaves clear for the live video: where the canvas shows
 * it and the worker drew a picture; the same object while it stays the same, so that
 * the picture that the canvas keeps of a slow drawing stays good.
 */
function liveHoleNow(): LiveHole | null {
  const hole = liveHole(
    liveOnCanvas && !materialView,
    liveStatus,
    liveDrawn,
    plateShownCorner(),
  );
  if (JSON.stringify(hole) !== JSON.stringify(liveFrame)) {
    liveFrame = hole;
  }
  return liveFrame;
}

/** Puts the layer of the live video where the view shows its frame, by its transform alone. */
function placeLiveLayer(shown: View, ratio: number) {
  const place = liveOnCanvas ? liveStatus.place : null;
  liveLayer.hidden = !place;
  if (!place) {
    return;
  }
  const size = layerSize(place);
  const transform = layerTransform(place, shown, ratio, plateShownCorner());
  const style = `${size.width} ${size.height} ${transform}`;
  if (style !== liveLayerShown) {
    liveLayerShown = style;
    liveLayer.style.width = `${size.width}px`;
    liveLayer.style.height = `${size.height}px`;
    liveLayer.style.transform = transform;
  }
}

/** Draws the canvas alone anew, as where the frame of the live video opens or closes. */
function liveRedraw() {
  const shown = looking ?? current;
  if (shown) {
    draw(shown, "sharp");
  }
}

function repaint(next?: View) {
  if (current) {
    if (next) {
      // A view set by hand ends a glide.
      gliding += 1;
    }
    view = next ?? view;
    paint(current);
  }
}

/** The wait until the canvas draws sharp what a moving view showed as a picture. */
let rest: ReturnType<typeof setTimeout> | undefined;
/**
 * Draws a frame of a view that moves, as a zoom, a pan or a glide does: the canvas
 * alone, a large document as the picture of its last drawing, which the canvas draws
 * sharp again once the view rests a moment.
 */
function viewFrame() {
  const shown = looking ?? current;
  if (!shown) {
    return;
  }
  draw(shown, "view");
  clearTimeout(rest);
  if (blurred) {
    rest = setTimeout(() => {
      const still = looking ?? current;
      if (blurred && still) {
        draw(still, "sharp");
      }
    }, REST);
  }
}

/** Moves the view by hand, as the wheel or the hand does, which ends a glide. */
function moveView(next: View) {
  if (current) {
    gliding += 1;
    view = next;
    viewFrame();
  }
}

/**
 * Moves the view to another in a quarter of a second, zooming evenly, as the zoom
 * buttons and fitting the artboard or the selection do; at once where the system asks
 * for less motion.
 */
function glide(target: View) {
  const from = view;
  if (
    !(from && current) ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    repaint(target);
    return;
  }
  gliding += 1;
  const mine = gliding;
  const start = performance.now();
  const step = (now: number) => {
    if (mine !== gliding || !current) {
      return;
    }
    const t = Math.min(1, (now - start) / 260);
    const eased = 1 - (1 - t) ** 3;
    view = {
      scale: from.scale * (target.scale / from.scale) ** eased,
      offsetX: from.offsetX + (target.offsetX - from.offsetX) * eased,
      offsetY: from.offsetY + (target.offsetY - from.offsetY) * eased,
    };
    // The frames on the way show the canvas alone; the last draws all anew, sharp.
    if (t < 1) {
      viewFrame();
      requestAnimationFrame(step);
    } else {
      clearTimeout(rest);
      paint(current);
    }
  };
  requestAnimationFrame(step);
}

/** Puts the texts of the language into the page, and its name onto the page. */
// The buttons with a shortcut name its keys in their tooltips, as the system writes them.
for (const button of document.querySelectorAll<HTMLElement>(
  "[data-shortcut]",
)) {
  button.dataset.key = keysOf(
    button.dataset.shortcut as string,
    appearance.platform,
  );
}
function localizePage() {
  document.documentElement.lang = locale;
  localize(document, text);
  for (const option of document.querySelectorAll<HTMLOptionElement>(
    "#grid-spacing option:not([data-i18n])",
  )) {
    option.textContent = `${formatNumber(locale, option.value)} mm`;
  }
  showDeviceButton();
  const mac = appearance.platform === "darwin";
  document
    .querySelector<HTMLElement>("[data-command=undo]")
    ?.setAttribute(
      "title",
      text("window.undoKeys", { keys: mac ? "⌘Z" : "Ctrl+Z" }),
    );
  document
    .querySelector<HTMLElement>("[data-command=redo]")
    ?.setAttribute(
      "title",
      text("window.redoKeys", { keys: mac ? "⇧⌘Z" : "Ctrl+Y" }),
    );
  document
    .querySelector<HTMLElement>("[data-command=search]")
    ?.setAttribute(
      "title",
      text("palette.search", { keys: mac ? "⌘K" : "Ctrl+K" }),
    );
}
localizePage();
await mount(document, window.app, paint, text);
// The title of the project: its name, and whether it changed since its last save.
function showTitle(title: string) {
  (document.querySelector("#title") as HTMLElement).textContent = title;
  document.title = title;
}
showTitle(await window.app.project());
window.app.onProjectChanged(showTitle);
// The tabs of the documents: each keeps its view and its selection while another is
// worked on, and a tab seen for the first time shows its whole artboard.
const docTabs = document.querySelector("#doc-tabs") as HTMLElement;
const tabViews = new Map<
  number,
  {
    view: View | undefined;
    selection: string[];
    /** Whether the view fits the artboard as it did by itself, and follows the window. */
    fitted: boolean;
  }
>();
let shownTab: number | null = null;
// The name of the tab that is worked on, as its tab shows it, which a quote names.
let activeTabName = "";
/** The tabs that the bar shows, for the bar in another language. */
let tabList: TabList | null = null;
function showTabs(list: TabList) {
  tabList = list;
  // The keys of the bar stay in it where the arrows went from tab to tab.
  const held =
    document.activeElement !== null &&
    docTabs.contains(document.activeElement) &&
    heldFocus.has(document.activeElement);
  const scrolled = docTabs.firstElementChild?.scrollLeft ?? 0;
  docTabs.innerHTML = tabsHtml(list, locale);
  (docTabs.firstElementChild as HTMLElement).scrollLeft = scrolled;
  const chosen = docTabs.querySelector<HTMLElement>('[aria-selected="true"]');
  // Of more tabs than fit, the one chosen comes into view.
  chosen?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (held && chosen) {
    heldFocus.hold(chosen);
    chosen.focus({ preventScroll: true });
  }
  activeTabName = list.tabs.find((tab) => tab.id === list.active)?.name ?? "";
  // A tab that wasn't there before grows in, after the first that the page shows.
  for (const tab of list.tabs) {
    if (knownTabs.size > 0 && !knownTabs.has(tab.id)) {
      const element = docTabs.querySelector(`[data-tab="${tab.id}"]`);
      if (element) {
        animate(element, "enter");
      }
    }
  }
  // A tab that closed leaves its picture, its document and its decoded pictures behind.
  for (const id of knownTabs) {
    if (!list.tabs.some((tab) => tab.id === id)) {
      tabClosed = true;
      pictures.forget(id);
      documents.forget(id);
      chats.forget(id);
    }
  }
  knownTabs = new Set(list.tabs.map((tab) => tab.id));
  for (const id of tabViews.keys()) {
    if (!list.tabs.some((tab) => tab.id === id)) {
      tabViews.delete(id);
    }
  }
  // The document of a tab chosen comes with its tab and took it up already; a list
  // of another tab without its document takes it up here.
  if (list.active !== shownTab) {
    const first = shownTab === null;
    if (first) {
      currentTab = list.active;
    }
    enterTab(list.active, first ? undefined : current);
    if (!first) {
      repaint();
    }
  }
}
/**
 * Takes up the tab whose document comes, before it is drawn once: keeps the view and
 * the selection of the tab shown, and brings back those of the tab, or shows the
 * whole of a document that the window sees for the first time, given it.
 */
function enterTab(id: number, shown: Document | undefined) {
  if (shownTab !== null) {
    const fitted = view !== undefined && view === autoView;
    tabViews.set(shownTab, { view, selection, fitted });
    endChoices();
  }
  shownTab = id;
  pictureTab = id;
  importCard.close();
  const kept = tabViews.get(id);
  selection = kept?.selection ?? [];
  // A tab with a view of its own keeps it; a new one shows all its variants.
  variantsSeen = kept?.view ? null : 0;
  platesSeen = kept?.view ? null : 1;
  // The plate that the project of the tab shows, drawn again only where it is another.
  plateAsks += 1;
  const asked = plateAsks;
  void window.app.plate().then((at) => {
    if (asked === plateAsks && at !== plateShown) {
      plateShown = at;
      repaint();
    }
  });
  // Another document shows in its own place at once, rather than gliding there from
  // the place of the one before, which is no place of its own.
  const next = kept?.view
    ? kept.view
    : shown
      ? fitBox(wholeArea(shown), canvas.width, canvas.height, insets())
      : undefined;
  if (next) {
    // A view set by hand ends a glide.
    gliding += 1;
    view = next;
    if (!kept?.view || kept.fitted) {
      autoView = next;
    }
  }
}
/**
 * Ends what the user was about to do in the tab shown before, such as cropping a picture
 * or choosing a side: it names its object by an id, and the drawing of the next tab has
 * another object of the same id, which it would change.
 */
function endChoices() {
  cancelGesture();
  nudgesSent.forget();
  cropping = null;
  delete canvas.dataset.cropping;
  points = null;
  relating = null;
  constraintProblem = null;
  measuring = null;
  showMeasured();
  endPick();
  endGuideDrag();
  pen.draft = null;
  pen.hover = null;
  pen.dragging = false;
}
/**
 * Shows a tab as chosen at once, before its document comes from the main process: a
 * large one takes a moment, and the click shouldn't seem to go nowhere meanwhile.
 */
function pressTab(id: number) {
  for (const tab of docTabs.querySelectorAll<HTMLElement>("[data-tab]")) {
    const chosen = Number(tab.dataset.tab) === id;
    tab.setAttribute("aria-selected", String(chosen));
    tab.tabIndex = chosen ? 0 : -1;
  }
}
showTabs(await window.app.tabs());
window.app.onTabsChanged((list) => {
  showTabs(list);
  // Whether the drawing of the test under way is the one that shows.
  if (testsShown()) {
    void window.app.deviceTests.state().then(takeTests);
  }
});
docTabs.addEventListener("click", (event) => {
  // The click that ends a drag of a tab chooses nothing.
  if (tabDragged) {
    tabDragged = false;
    return;
  }
  const target = event.target as Element;
  const close = target.closest<HTMLElement>("[data-close-tab]");
  if (close) {
    void window.app.closeTab(Number(close.dataset.closeTab));
  } else if (target.closest("[data-new-tab]")) {
    void endPath();
    void window.app.project("new-tab");
  } else {
    const tab = target.closest<HTMLElement>("[data-tab]");
    const id = Number(tab?.dataset.tab);
    if (tab && id !== shownTab) {
      // A path of the pen that isn't ended ends in its own drawing.
      void endPath();
      // While the agent works, the tab stays: it doesn't seem chosen for a moment.
      if (!document.body.classList.contains("thinking")) {
        pressTab(id);
      }
      // The tab shows chosen in the next frame, before its document comes; one that
      // can't be chosen, as while an agent works from a phone, gives the place back.
      void painted()
        .then(() => window.app.selectTab(id))
        .then((chosen) => {
          if (!chosen && shownTab !== null) {
            pressTab(shownTab);
          }
        });
    }
  }
});
// The right click opens the menu of a tab.
docTabs.addEventListener("contextmenu", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-tab]");
  if (!tab) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  menuTab = Number(tab.dataset.tab);
  void window.app.contextMenu(tabMenu(locale));
});
// A tab dragged along the bar moves there once it is let go.
docTabs.addEventListener("pointerdown", (event) => {
  const target = event.target as Element;
  const tab = target.closest<HTMLElement>("[data-tab]");
  if (event.button !== 0 || !tab || target.closest("[data-close-tab]")) {
    return;
  }
  tabDrag = {
    id: Number(tab.dataset.tab),
    element: tab,
    startX: event.clientX,
    moved: false,
  };
});
docTabs.addEventListener("pointermove", (event) => {
  if (!tabDrag) {
    return;
  }
  // The button was let go outside of the bar, which didn't hear it.
  if (event.buttons === 0) {
    tabDrag = null;
    return;
  }
  const dx = event.clientX - tabDrag.startX;
  if (!tabDrag.moved) {
    if (Math.abs(dx) < 5) {
      return;
    }
    tabDrag.moved = true;
    tabDrag.element.setPointerCapture(event.pointerId);
    tabDrag.element.classList.add("dragging");
  }
  tabDrag.element.style.translate = `${dx}px 0`;
});
function endTabDrag(event: PointerEvent) {
  const drag = tabDrag;
  tabDrag = null;
  if (!drag?.moved) {
    return;
  }
  // Only the end of a drag has a click after it, which chooses nothing.
  tabDragged = event.type === "pointerup";
  const tabs = [...docTabs.querySelectorAll<HTMLElement>("[data-tab]")];
  const middles = tabs.map((tab) => {
    const box = tab.getBoundingClientRect();
    return box.left + box.width / 2;
  });
  drag.element.style.translate = "";
  drag.element.classList.remove("dragging");
  if (event.type === "pointerup") {
    void window.app.tabAction(
      "move",
      drag.id,
      dropIndex(middles, tabs.indexOf(drag.element), event.clientX),
    );
  }
}
docTabs.addEventListener("pointerup", endTabDrag);
docTabs.addEventListener("pointercancel", endTabDrag);
// The wheel goes along the tabs where more are open than fit.
docTabs.addEventListener(
  "wheel",
  (event) => {
    const row = docTabs.firstElementChild;
    if (row) {
      row.scrollLeft += event.deltaX || event.deltaY;
    }
  },
  { passive: true },
);
// The middle button closes a tab, as in a browser.
docTabs.addEventListener("auxclick", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-tab]");
  if (event.button === 1 && tab) {
    void window.app.closeTab(Number(tab.dataset.tab));
  }
});
// The arrow keys go from tab to tab in the tab bar, and are its alone: they move no
// object that is selected in the tab before, nor its double in the next.
docTabs.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    if (document.activeElement) {
      heldFocus.hold(document.activeElement);
    }
    void endPath();
    void window.app.project(
      event.key === "ArrowRight" ? "next-tab" : "previous-tab",
    );
  }
});
/** Whether the window nests the selection now, which a second click then leaves be. */
let nesting = false;
/**
 * What the last nesting of the window said, on its button, of the selection that it
 * nested: the inspector draws anew as the drawing changes, and the button keeps it
 * until the selection changes or a nesting starts again.
 */
let nested: { readonly selected: string; readonly said: string } | null = null;
/** Puts on the button of the nesting what the last one said, of this selection only. */
function sayNested(selected: string) {
  if (nested && nested.selected !== selected) {
    nested = null;
  }
  if (nested) {
    inspector
      .querySelector('[data-act="nest"]')
      ?.setAttribute("title", nested.said);
  }
}
/** Whether a nesting searches now, of the window or of an agent, which Escape ends. */
let nestSearching = false;
// Whether a detail photo of the X1 grows on the canvas, and whether its sheet closed for
// it, which comes back with what it found.
let mosaicGrowing = false;
let sheetAfterMosaic = false;
/** Ends what the bar above the canvas shows: a nesting or a series, or a detail photo. */
function stopLook(): Promise<unknown> {
  return mosaicGrowing
    ? window.app.laser.cancelMosaic()
    : window.app.nestCancel();
}
/**
 * Nests the selection by its shapes beside the main process, which shows each way that
 * it tries on the canvas (onNestProgress) and makes the best one step; the button then
 * says what didn't fit, or onto how many plates it went.
 */
async function nestLive(turn: boolean, sheet = false) {
  if (nesting || !current) {
    return;
  }
  // A space that is no number has its field marked, and nothing moves.
  const space = readNestSpace(nestSpace);
  if (typeof space === "string") {
    inspector
      .querySelector<HTMLInputElement>(`input[name="nest-${space}"]`)
      ?.focus();
    return;
  }
  nesting = true;
  nested = null;
  const start = current;
  const selected = selection.join(" ");
  try {
    const made = await window.app.nest(
      stillThere(start, selection),
      turn,
      sheet,
      space,
    );
    const stayed = made
      ? [
          made.left > 0 ? text("inspector.nestLeft", { count: made.left }) : "",
          made.kept > 0 ? text("inspector.nestKept", { count: made.kept }) : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "";
    const said =
      stayed ||
      (made && made.plates !== platesOf(start)
        ? made.plates > 1
          ? text("plates.nested", { plates: made.plates })
          : text("plates.nestedOne")
        : null);
    if (said) {
      nested = { selected, said };
      sayNested(selection.join(" "));
    }
  } finally {
    nesting = false;
  }
}
/** Once the window painted what it shows now, so that a search can go on. */
function painted(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0)),
  );
}
/**
 * Shows above the canvas what a nesting tries now, with a ring that turns, and for
 * one of an agent the same in the row of its tool in the chat; null hides both.
 */
function showNestLook(look: NestLook | null, chat = true) {
  let bar = document.querySelector<HTMLElement>("#nest-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "nest-look";
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><span class="try"></span><button type="button" class="nest-stop" data-tip="${escapeHtml(text("nest.look.stop"))}" aria-label="${escapeHtml(text("nest.look.stop"))}">${iconSvg(X).replace('width="24" height="24"', 'width="12" height="12"')}</button>`;
    (bar.querySelector(".nest-stop") as HTMLElement).addEventListener(
      "click",
      () => void stopLook(),
    );
    canvas.parentElement?.append(bar);
  }
  const words = look ? nestLookText(look, locale, text) : null;
  bar.hidden = words === null;
  // What it does, once: the tries that it counts are for the eye.
  announcer.bar(bar.id, words?.title ?? null);
  // Only a nesting, a series or a detail photo can be ended; a search for a size ends
  // with its tool.
  const stop = bar.querySelector(".nest-stop") as HTMLElement;
  stop.hidden = !(
    look?.kind === "nesting" ||
    look?.kind === "series" ||
    look?.kind === "mosaic"
  );
  const tip = text(
    look?.kind === "mosaic" ? "mosaic.look.stop" : "nest.look.stop",
  );
  stop.dataset.tip = tip;
  stop.setAttribute("aria-label", tip);
  (bar.querySelector(".title") as HTMLElement).textContent = words?.title ?? "";
  (bar.querySelector(".try") as HTMLElement).textContent = words?.detail ?? "";
  const running = messages.querySelectorAll<HTMLElement>(
    ".tool[data-call]:not([data-ok])",
  );
  const row = chat ? running[running.length - 1] : undefined;
  if (row) {
    let detail = row.querySelector<HTMLElement>(".tool-detail");
    if (!detail) {
      detail = document.createElement("span");
      detail.className = "tool-detail";
      row.append(detail);
    }
    detail.hidden = words === null;
    detail.textContent = words?.detail ?? "";
  }
}
/** How the depth map of an object was made, where it is one. */
function depthOf(object: DrawObject | undefined): DepthMethod | undefined {
  return object?.kind === "image" ? object.depth?.method : undefined;
}
/**
 * Makes a depth map of the one picture selected, or the depth map selected again the
 * other way, through the main process, which tells how it comes along
 * (onDepthProgress) and selects it once it is there.
 */
async function makeDepth(method: DepthMethod) {
  const only = current ? stillThere(current, selection) : [];
  if (
    only.length === 1 &&
    current?.objects[only[0] as string]?.kind === "image"
  ) {
    await window.app.depthMap(only[0] as string, method);
  }
}
/** The depth map whose bar shows now, the timer that hides it, and the one that counts the time. */
let depthShown: DepthLook | null = null;
let depthHide = 0;
let depthTick = 0;
/**
 * Shows above the canvas how a depth map comes along: the download of the model with
 * a bar, the estimate or the picture model at work with a ring, then the map with a
 * button that makes it the other way, or why there is none, until a while later.
 */
function showDepthLook(look: DepthLook | null) {
  depthShown = look;
  clearTimeout(depthHide);
  clearInterval(depthTick);
  let bar = document.querySelector<HTMLElement>("#depth-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "depth-look";
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><span class="depth-detail"></span><progress max="1"></progress><button type="button" class="depth-remake"></button><button type="button" class="depth-close" data-tip="${escapeHtml(text("depth.look.close"))}" aria-label="${escapeHtml(text("depth.look.close"))}">${iconSvg(X).replace('width="24" height="24"', 'width="12" height="12"')}</button>`;
    (bar.querySelector(".depth-remake") as HTMLElement).addEventListener(
      "click",
      () => {
        if (depthShown?.kind === "done") {
          selection = [depthShown.id];
          repaint();
          void makeDepth("picture-model");
        }
      },
    );
    (bar.querySelector(".depth-close") as HTMLElement).addEventListener(
      "click",
      () => showDepthLook(null),
    );
    canvas.parentElement?.append(bar);
  }
  const words = look ? depthLookText(look, locale, Date.now(), text) : null;
  bar.hidden = words === null;
  announcer.bar(bar.id, words && depthSaid(words));
  bar.toggleAttribute("data-busy", words?.busy === true);
  (bar.querySelector(".ring") as HTMLElement).hidden = !words?.busy;
  (bar.querySelector(".title") as HTMLElement).textContent = words?.title ?? "";
  (bar.querySelector(".depth-detail") as HTMLElement).textContent =
    words?.detail ?? "";
  const meter = bar.querySelector("progress") as HTMLProgressElement;
  meter.hidden = words?.share === undefined;
  meter.value = words?.share ?? 0;
  const remake = bar.querySelector(".depth-remake") as HTMLElement;
  remake.hidden = words?.remake === undefined;
  remake.textContent = words?.remake
    ? pricedLabel(words.remake, settings.pictureModel, text)
    : "";
  (bar.querySelector(".depth-close") as HTMLElement).hidden =
    !words || words.busy;
  if (look?.kind === "drawing" || look?.kind === "model3d-online") {
    // The time that the picture model or fal.ai takes, counted on.
    depthTick = window.setInterval(() => {
      (bar.querySelector(".depth-detail") as HTMLElement).textContent =
        depthLookText(look, locale, Date.now(), text).detail;
    }, 1000);
  } else if (words && !words.busy) {
    depthHide = window.setTimeout(() => showDepthLook(null), 10_000);
  }
}
// A depth map comes along: the bar says how, and the map is selected once it is there.
window.app.onDepthProgress((look) => {
  if (look.kind === "done" && current?.objects[look.id]) {
    selection = [look.id];
    chooseTool("select");
    repaint();
  }
  // The main process asked for the model; where its tiles failed here, the bar says
  // that Lanczos made the picture larger.
  showDepthLook(
    look.kind === "upscaled" &&
      look.method === "model" &&
      look.id === upscaledLocally
      ? { ...look, method: "local" }
      : look,
  );
});
// While a nesting searches, the canvas shows each try and says which; the step that
// follows takes its place. One of the window's button shows nothing in the chat. A
// detail photo shows each photo where it lands, the sheet of the X1 out of the way
// until it ends.
window.app.onNestProgress((sent) => {
  // A look comes as what it changes in the document of the tab that the page has; one
  // that changes a document the page hasn't got yet waits for the next.
  const look = sent
    ? receivedLook(sent, (tab, base, patch) =>
        documents.patchedOf(tab, base, patch),
      )
    : null;
  if (sent && !look) {
    return;
  }
  looking = look?.document ?? null;
  nestSearching = look?.kind === "nesting" || look?.kind === "series";
  mosaicGrowing = look?.kind === "mosaic";
  if (
    (look?.kind === "mosaic" ||
      look?.kind === "glide" ||
      look?.kind === "trace") &&
    look.window &&
    laserSheet.open
  ) {
    laserSheet.close();
    sheetAfterMosaic = true;
  }
  showNestLook(
    look,
    !(
      (look?.kind === "nesting" ||
        look?.kind === "series" ||
        look?.kind === "mosaic" ||
        look?.kind === "unfolding" ||
        look?.kind === "glide" ||
        look?.kind === "trace") &&
      look.window
    ),
  );
  const shown = looking ?? current;
  if (shown) {
    draw(shown);
  }
});
// A step, by hand or of an agent, changed the document: draw it, and list its layers,
// again. The main process sends what the step changed, which the stream applies to the
// document before, so that every object the step left alone stays the same object.
const documents = new DocumentStream(
  () => window.app.documentWhole(),
  (changed, message) => {
    shownRevision = message.revision;
    currentTab = message.tab;
    // The document of another tab takes up its tab first, and is drawn once, in its view.
    const switched =
      message.tab !== undefined &&
      shownTab !== null &&
      message.tab !== shownTab;
    // Another tab or another project takes the place of one that was still coming.
    const project = "opened" in message ? message.opened : null;
    if (switched || project) {
      opening.end();
      openedProject = null;
      parts.drop(scenes);
      decodedSrcs = new Set();
      closeDrawingSheets();
    }
    if (switched) {
      enterTab(message.tab as number, changed);
    }
    // An artboard that becomes the front of a crystal, or of a crystal of another size,
    // shows whole, as small as a block of glass is.
    const before = current?.artboard;
    const refit =
      !switched &&
      before !== undefined &&
      isCrystal(changed.artboard) &&
      (!isCrystal(before) ||
        before.width !== changed.artboard.width ||
        before.height !== changed.artboard.height);
    if (
      !switched &&
      fitsAnew(
        before,
        changed.artboard,
        view !== undefined && view === autoView,
      )
    ) {
      view = undefined;
    }
    // What the user brought in is what the next step is about: its size, how a picture is
    // engraved.
    if (filesComing > 0 && current && !switched && !project) {
      const { objects } = current;
      const fresh = Object.keys(changed.objects).filter((id) => !objects[id]);
      if (fresh.length > 0) {
        selection = fresh;
      }
    }
    // The lists first, so that they show the document whether the canvas can draw or not.
    showLayers(changed, true);
    importCard.show(changed);
    void showHistory();
    showFeatures(changed);
    // A large drawing of a tab chosen again shows as its picture at once, and is drawn
    // once the picture shows.
    const picture = switched
      ? pictures.picture(message.tab as number, pictureOf())
      : null;
    hidePicture();
    if (project) {
      beginOpening(changed, project.opening);
    }
    if (!picture) {
      paint(changed);
      if (project && !opening.drawing) {
        // A small project shows whole at once, its panels too.
        opening.end();
        paint(changed);
      }
      if (refit) {
        fitArtboard();
      }
      return;
    }
    // The picture itself goes above the canvas, as a layer that lets the pointer through.
    current = changed;
    picture.id = "canvas-picture";
    picture.setAttribute("aria-hidden", "true");
    canvas.after(picture);
    pictureShown = picture;
    canvas.dataset.picture = String(message.tab);
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (current) {
          paint(current);
        }
        hidePicture();
      }),
    );
  },
  // The very document drawn already, as after a save: its revision and its history,
  // without drawing a large drawing again for a title that changed.
  (message) => {
    shownRevision = message.revision;
    currentTab = message.tab;
    void showHistory();
  },
  // The steps of a run, such as of run_tools, show once a frame where each takes long.
  framePace(),
);
window.app.onDocumentChanged((message) => documents.take(message));
/** The project that opens now, by the number of its opening, and what the thread worked out of it, a plate at a time. */
let openedProject: {
  readonly opening: number;
  readonly document: Document;
  taking: Generator<undefined, void> | null;
} | null = null;
window.app.onOpenedAhead((message) => {
  if (openedProject?.opening !== message.opening) {
    return;
  }
  if ("boxes" in message) {
    seedBoxes(openedProject.document, message.boxes);
    return;
  }
  if (message.ahead) {
    openedProject.taking = takeAhead(openedProject.document, message.ahead);
  }
  opening.aheadCame();
});
/**
 * Begins to show a project that was just opened: its drawing in parts, then, a bit at a
 * time, what the first click, the first step and the panels would ask of every object,
 * and last the panels.
 */
function beginOpening(project: Document, number: number) {
  const opened: NonNullable<typeof openedProject> = {
    opening: number,
    document: project,
    taking: null,
  };
  openedProject = opened;
  // The findings of the drawing before are none of this one, whose check comes last.
  checkButton.dataset.checking = "";
  opening.begin({
    draw() {
      // Not over a drag or a view that moves, which draw the canvas themselves.
      if (current && !gesture && !looking && !blurred) {
        draw(current, "part");
      }
    },
    *follow() {
      // The box of each object as the canvas measures it, which its pictures ask for too.
      for (const object of Object.values(project.objects)) {
        measuredBox(object);
        yield;
      }
      drawDecoded();
      yield AHEAD;
      // How long each plate takes, as the thread worked it out.
      if (opened.taking) {
        yield* opened.taking;
      }
      // What the price takes, which the inspector shows where nothing is selected.
      if (!inspector.hidden) {
        yield* pricedAhead(project);
      }
    },
    settle() {
      openedProject = null;
      if (current) {
        paint(current);
      }
    },
    rest: () => measuredAhead(project),
  });
}
// A shortcut, a click or a drag acts on the newest document, not on one that waits for
// its frame; a key that only types into a field leaves it to its frame.
for (const type of ["keydown", "pointerdown", "pointerup"]) {
  addEventListener(
    type,
    (event) => {
      if (!typesInField(event as KeyboardEvent, typesText(event.target))) {
        documents.flush();
      }
    },
    { capture: true },
  );
}

/** Writes a list of buttons anew; the keyboard stays on the one that had it, by its data. */
function writeList(list: HTMLElement, html: string, marks: readonly string[]) {
  const before = document.activeElement as HTMLElement | null;
  const again = relisted(
    list,
    () => {
      list.innerHTML = html;
    },
    before,
    marks,
  );
  if (before && again) {
    heldFocus.passOn(before, again);
  }
}
// The feature tree, while its panel shows: a click on an object selects it.
const featureList = document.querySelector("#features") as HTMLUListElement;
function showFeatures(shown: Document | undefined = current) {
  if (
    !shown ||
    (document.querySelector("#panel-features") as HTMLElement).hidden
  ) {
    return;
  }
  writeList(featureList, featuresHtml(featureTree(shown), selection, locale), [
    "feature",
  ]);
}
featureList.addEventListener("click", (event) => {
  const row = (event.target as Element).closest<HTMLElement>("[data-feature]");
  if (!(row && current?.objects[row.dataset.feature as string])) {
    return;
  }
  selection = [row.dataset.feature as string];
  chooseTool("select");
  repaint();
  showFeatures();
});

// The list of the history, while its panel shows: a click on a step goes to it.
const historyList = document.querySelector("#history") as HTMLUListElement;
/** Whether the list shows all the steps of a long history, until its panel closes. */
let historyWhole = false;
async function showHistory(list?: HistoryList) {
  if ((document.querySelector("#panel-history") as HTMLElement).hidden) {
    historyWhole = false;
    leaveHeights(null);
    return;
  }
  const shown = list ?? (await window.app.history());
  historyShown = shown;
  const steps = shown.done.length;
  leaveHeights(steps);
  writeList(
    historyList,
    historyHtml(
      shown,
      locale,
      historyWhole ? Number.POSITIVE_INFINITY : undefined,
    ),
    ["step", "checkpoint"],
  );
  // A step that was just done comes in at the top.
  if (steps > shownSteps && shownSteps >= 0) {
    const newest = historyList.querySelector('[aria-current="step"]');
    if (newest) {
      animate(newest, "enter");
    }
  }
  shownSteps = steps;
}
/** Takes the heights off the canvas once the history stands elsewhere than their step. */
function leaveHeights(position: number | null) {
  if (heightsAt !== null && heightsAt !== position) {
    heightsAt = null;
    repaint();
  }
}
/** The list of the history as the panel shows it last, whose checkpoints name the next. */
let historyShown: HistoryList | null = null;
// Keep a checkpoint: the drawing as it is now, under the next free name.
document.querySelector("#keep-checkpoint")?.addEventListener("click", () => {
  const taken = new Set(
    (historyShown?.checkpoints ?? []).map((each) => each.name),
  );
  let count = taken.size + 1;
  while (taken.has(text("history.checkpointName", { count }))) {
    count += 1;
  }
  void window.app
    .checkpoint({ keep: text("history.checkpointName", { count }) })
    .then((list) => showHistory(list));
});
historyList.addEventListener("click", (event) => {
  if ((event.target as Element).closest("[data-more-steps]")) {
    historyWhole = true;
    void showHistory(historyShown ?? undefined);
    return;
  }
  // A checkpoint brings its drawing back, as one step.
  const kept = (event.target as Element).closest<HTMLElement>(
    "[data-checkpoint]",
  );
  if (kept) {
    void window.app
      .checkpoint({ restore: kept.dataset.checkpoint as string })
      .then((list) => showHistory(list));
    return;
  }
  const step = (event.target as Element).closest<HTMLElement>("[data-step]");
  if (step) {
    const position = Number(step.dataset.step);
    void window.app.goToStep(position).then((list) => {
      heightsAt = step.hasAttribute("data-heights") ? position : null;
      void showHistory(list);
      repaint();
    });
  }
});

function chooseTool(tool: Tool) {
  if (tool !== "pen") {
    void endPath();
  }
  const changed = canvas.dataset.activeTool !== tool;
  const edited = tool !== "select" && points !== null;
  if (tool !== "select") {
    points = null;
    // Whoever takes a tool begins to draw: the start page would lie over the sheet.
    if (!startPage.hidden) {
      leaveStart();
    }
  }
  for (const button of document.querySelectorAll<HTMLElement>(
    "button[data-tool]",
  )) {
    button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
  }
  canvas.dataset.activeTool = tool;
  if (changed) {
    showMeasured();
    // The handles, the points and the measure of the tool before go from the canvas, and
    // the fields of a point from the inspector.
    requestAnimationFrame(() => {
      if (edited) {
        repaint();
      } else if (!gesture) {
        liveRedraw();
      }
    });
  }
}

function showPanel(panel: Panel) {
  const tabs = [...document.querySelectorAll<HTMLElement>("[data-panel]")];
  const was = tabs.findIndex(
    (tab) => tab.getAttribute("aria-selected") === "true",
  );
  const now = tabs.findIndex((tab) => tab.dataset.panel === panel);
  for (const tab of tabs) {
    tab.setAttribute("aria-selected", String(tab.dataset.panel === panel));
    // Tab reaches the chosen one; the arrows go to the others.
    tab.tabIndex = tab.dataset.panel === panel ? 0 : -1;
    if (panel === "inspector") {
      tab.classList.remove("waiting");
    }
  }
  for (const section of document.querySelectorAll<HTMLElement>(".panel")) {
    const shows = section.id === `panel-${panel}`;
    // The panel comes in from the side of its tab.
    if (shows && section.hidden && was !== -1 && was !== now) {
      animate(section, now > was ? "enter-right" : "enter-left");
    }
    section.hidden = !shows;
  }
  placeIndicator();
  void showHistory();
  showFeatures();
  if (panel === "layers" && treesWaiting && current) {
    showLayers(current);
  }
  if (panel === "inspector" && priceWaiting) {
    showInspector(priceWaiting.shown, priceWaiting.selected);
  }
}

/** Plays an animation of the CSS once, by its class, again where it played before. */
function animate(element: Element, name: string) {
  // Without motion no animation comes, nor its end, which would take the listener off.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  element.classList.remove(name);
  // Read the layout, so that the class takes again.
  void (element as HTMLElement).offsetWidth;
  element.classList.add(name);
  // Its own animation ends it, not one of what lies within, whose end bubbles up.
  const ended = (event: Event) => {
    if (event.target === element) {
      element.classList.remove(name);
      element.removeEventListener("animationend", ended);
    }
  };
  element.addEventListener("animationend", ended);
}

/** The highlight of the tab chosen in the sidebar, which slides to it; made at the first. */
function placeIndicator() {
  const segmented = document.querySelector(".segmented") as HTMLElement;
  let indicator = segmented.querySelector<HTMLElement>(".segmented-indicator");
  if (!indicator) {
    indicator = document.createElement("span");
    indicator.className = "segmented-indicator";
    indicator.setAttribute("aria-hidden", "true");
    segmented.prepend(indicator);
    new ResizeObserver(placeIndicator).observe(segmented);
  }
  const chosen = segmented.querySelector<HTMLElement>('[aria-selected="true"]');
  if (chosen) {
    indicator.style.width = `${chosen.offsetWidth}px`;
    indicator.style.translate = `${chosen.offsetLeft}px 0`;
  }
}
placeIndicator();

/**
 * After a selection on the canvas: the inspector where the layers or the history show,
 * so that what was selected can be changed at once; while the chat is open, it stays
 * and the tab of the inspector is marked.
 */
function revealInspector() {
  const shown = document.querySelector<HTMLElement>(
    '[data-panel][aria-selected="true"]',
  )?.dataset.panel;
  if (shown === "layers" || shown === "history" || shown === "features") {
    showPanel("inspector");
  } else if (shown === "chat") {
    document
      .querySelector('[data-panel="inspector"]')
      ?.classList.add("waiting");
  }
}

document.querySelector("#tools")?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-tool]");
  if (button?.dataset.tool) {
    chooseTool(button.dataset.tool as Tool);
  }
});
document.querySelector(".segmented")?.addEventListener("click", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-panel]");
  if (tab?.dataset.panel) {
    showPanel(tab.dataset.panel as Panel);
  }
});
// The arrows, Home and End go from tab to tab of the sidebar, as tabs do.
document.querySelector(".segmented")?.addEventListener("keydown", (event) => {
  const key = (event as KeyboardEvent).key;
  const tabs = [...document.querySelectorAll<HTMLElement>("[data-panel]")];
  const at = tabs.indexOf(document.activeElement as HTMLElement);
  const to = panelTabStep(key, at, tabs.length);
  const tab = to === null ? undefined : tabs[to];
  if (tab?.dataset.panel) {
    // The key is the tabs' alone: the arrows don't also move the selection.
    event.preventDefault();
    event.stopPropagation();
    showPanel(tab.dataset.panel as Panel);
    tab.focus();
  }
});
// What Tab selected on the canvas, for a screen reader: its name, and where it is.
const canvasStatus = document.querySelector("#canvas-status") as HTMLElement;
function sayTabbed(shown: Document, ids: readonly string[]) {
  const units = tabbedUnits(shown);
  const at = units.findIndex((unit) => unit.includes(ids[0] as string));
  const group = shown.objects[ids[0] as string]?.group;
  const name =
    (ids.length > 1 && group ? shown.groups?.[group]?.name : undefined) ??
    shown.objects[ids[0] as string]?.name ??
    "";
  canvasStatus.textContent = text("canvas.tabbed", {
    name,
    at: at + 1,
    of: units.length,
  });
}
/**
 * The view that a zoom of the title bar, the menu View or the agent goes to from the
 * view `from`: the whole drawing, the real size, the next level nearer or farther
 * about the middle of the canvas in sight, or the box of the selection, which is the
 * whole drawing when nothing is selected.
 */
function zoomedView(shown: Document, from: View, how: Zoom): View {
  const ratio = window.devicePixelRatio;
  const { least, most } = zoomRange(ratio);
  const fitted = (box: Box) =>
    fitBox(box, canvas.width, canvas.height, insets());
  switch (how) {
    case "actual":
      return zoomedTo(from, 100);
    case "in":
    case "out":
      return zoomedTo(
        from,
        steppedZoom(percentOf(from.scale, ratio), how, least, most),
      );
    case "selection": {
      const box = frameOf(
        stillThere(shown, selection).flatMap((id) => {
          const each = boundsOf(shown.objects[id] as DrawObject, measure);
          return each ? [each] : [];
        }),
      );
      return fitted(box ?? wholeArea(shown));
    }
    case "fit":
      return fitted(wholeArea(shown));
  }
}

/** The view `from` zoomed to a percent of the real size about the middle of the canvas in sight. */
function zoomedTo(from: View, percent: number): View {
  return zoom(
    from,
    scaleOf(percent, window.devicePixelRatio) / from.scale,
    ...freeMiddle(canvas.width, canvas.height, insets()),
  );
}

/**
 * Fits the artboard into the view, with the plates or the variants beside it, and the
 * photo of the bed where the canvas shows it.
 */
function fitArtboard() {
  if (current && view) {
    glide(zoomedView(current, view, "fit"));
  } else if (current) {
    glide(fitBox(wholeArea(current), canvas.width, canvas.height, insets()));
  }
}

/** Zooms to the box of the selection; to the artboard when nothing is selected. */
function zoomToSelection() {
  if (current && view) {
    glide(zoomedView(current, view, "selection"));
  }
}

// The view that the agent reads and sets: the page does what the clicks of the user do,
// the selection, a zoom and the switches of the status bar, so that the user watches
// it happen, and answers how the view stands then.
window.app.onAgentView((asked) => {
  // As the user's clicks, on the newest step, also one that came a moment ago.
  documents.flush();
  if (!current) {
    window.app.answerAgentView(asked.id, "the window shows no drawing yet");
    return;
  }
  const shown = current;
  if (asked.select) {
    selection = stillThere(shown, [...asked.select]);
    if (selection.length > 0) {
      chooseTool("select");
    }
  }
  const switched = (
    button: HTMLButtonElement,
    now: boolean,
    wanted: boolean | undefined,
  ) => {
    if (wanted !== undefined && wanted !== now) {
      button.click();
    }
  };
  switched(gridButton, gridShown, asked.grid);
  switched(snapButton, snapping, asked.snap);
  switched(outlineButton, outlineView, asked.outline);
  switched(lookButton, materialView, asked.look);
  if (asked.spacing !== undefined && spacingSelect.value !== asked.spacing) {
    spacingSelect.value = asked.spacing;
    spacingSelect.dispatchEvent(new Event("change"));
  }
  // The selection shows, and a view comes where the canvas had none yet; else nothing
  // changed that the switches didn't draw themselves, and a paint at L takes seconds.
  if (asked.select || !view) {
    repaint();
  }
  const from = view as View;
  const target = asked.region
    ? fitBox(asked.region, canvas.width, canvas.height, insets())
    : asked.zoom
      ? zoomedView(shown, from, asked.zoom)
      : asked.percent
        ? zoomedTo(from, asked.percent)
        : from;
  if (target !== from) {
    glide(target);
  }
  const panel = document.querySelector<HTMLElement>(
    '[data-panel][aria-selected="true"]',
  );
  window.app.answerAgentView(asked.id, {
    selection,
    zoom: zoomPercent(target.scale, window.devicePixelRatio),
    visible: visibleRegion(target, canvas.width, canvas.height, insets()),
    grid: gridShown,
    spacing: spacingSelect.value as GridChoice,
    snap: snapping,
    outline: outlineView,
    look: materialView,
    live: liveOnCanvas,
    tool: canvas.dataset.activeTool ?? "select",
    panel: panel?.dataset.panel ?? "",
  });
});

// The "+" of the tools: what it adds, in groups, each with a line of what it is for,
// beside the button; a click on an entry adds it, Escape or a click elsewhere closes.
const addPanel = document.querySelector("#add-menu") as HTMLElement;
function closeAddMenu() {
  addPanel.hidden = true;
  document
    .querySelector('[data-command="add"]')
    ?.setAttribute("aria-expanded", "false");
}
function openAddMenu(button: HTMLElement) {
  addPanel.innerHTML = addMenuHtml(locale);
  const box = button.getBoundingClientRect();
  addPanel.style.left = `${box.right + 10}px`;
  addPanel.style.width = "";
  addPanel.hidden = false;
  // As wide as all of it, also while the search leaves fewer tiles.
  addPanel.style.width = `${addPanel.offsetWidth}px`;
  // Beside the button, as high as it fits into the window above its bottom.
  addPanel.style.top = `${Math.max(8, Math.min(box.top - 8, innerHeight - addPanel.offsetHeight - 16))}px`;
  button.setAttribute("aria-expanded", "true");
  addPanel.querySelector<HTMLInputElement>('input[name="add-search"]')?.focus();
}
// What is typed into the field of the menu leaves the tiles that fit it, the groups
// without one hidden, and says so where none fits.
function filterAddMenu(query: string): MenuCommand[] {
  const fits = addMatches(query, locale);
  for (const tile of addPanel.querySelectorAll<HTMLElement>("[data-add]")) {
    tile.hidden = !fits.includes(tile.dataset.add as MenuCommand);
  }
  for (const group of addPanel.querySelectorAll<HTMLElement>(".add-group")) {
    group.hidden = !group.querySelector("[data-add]:not([hidden])");
  }
  const none = addPanel.querySelector<HTMLElement>(".add-none");
  if (none) {
    none.hidden = fits.length > 0;
    none.textContent =
      fits.length > 0 ? "" : text("add.none", { query: query.trim() });
  }
  return fits;
}
addPanel.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "add-search") {
    filterAddMenu(field.value);
  }
});
document.querySelector("#tools")?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    '[data-command="add"]',
  );
  if (button) {
    if (addPanel.hidden) {
      openAddMenu(button);
    } else {
      closeAddMenu();
    }
  }
});
addPanel.addEventListener("click", (event) => {
  const chosen = (event.target as Element).closest<HTMLElement>("[data-add]");
  if (chosen) {
    closeAddMenu();
    void run(chosen.dataset.add as MenuCommand);
  }
});
// The line at the bottom of the menu says what the tile under the pointer or the
// focus is for.
for (const kind of ["pointerover", "focusin"] as const) {
  addPanel.addEventListener(kind, (event) => {
    const tile = (event.target as Element).closest<HTMLElement>("[data-add]");
    const line = addPanel.querySelector<HTMLElement>(".add-line");
    if (tile && line) {
      line.textContent = tile.querySelector("span")?.textContent ?? "";
    }
  });
}
addPanel.addEventListener("keydown", (event) => {
  const entries = [
    ...addPanel.querySelectorAll<HTMLElement>("[data-add]:not([hidden])"),
  ];
  const at = entries.indexOf(document.activeElement as HTMLElement);
  const field = event.target as HTMLInputElement;
  // Enter in the field adds what fits best.
  if (field.name === "add-search" && event.key === "Enter") {
    event.preventDefault();
    const best = filterAddMenu(field.value)[0];
    if (best) {
      closeAddMenu();
      void run(best);
    }
    return;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    // Up from the field goes to the last tile, as down from it goes to the first.
    const from = at < 0 && event.key === "ArrowUp" ? entries.length : at;
    const step = event.key === "ArrowDown" ? 1 : -1;
    entries[(from + step + entries.length) % entries.length]?.focus();
  } else if (event.key === "Escape") {
    event.stopPropagation();
    closeAddMenu();
    // The keyboard goes on from the button that opened it.
    document.querySelector<HTMLElement>('[data-command="add"]')?.focus();
  }
});
document.addEventListener("pointerdown", (event) => {
  if (
    !addPanel.hidden &&
    !addPanel.contains(event.target as Node) &&
    !(event.target as Element).closest('[data-command="add"]')
  ) {
    closeAddMenu();
  }
});
document.querySelector("#titlebar")?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "[data-command]",
  );
  switch (button?.dataset.command) {
    case "settings":
      return openSettings();
    case "search":
      return openPalette();
    case "file": {
      const box = button.getBoundingClientRect();
      return void window.app.fileMenu(box.left, box.bottom + 4);
    }
    case "undo":
      return void window.app.undo();
    case "redo":
      return void window.app.redo();
    case "open-in-xtool":
      return void window.app.project("open-in-xtool");
    case "laser":
      return void openLaserSheet();
    case "phone":
      return void openPhoneSheet();
    case "zoom-in":
      return current && view && glide(zoomedView(current, view, "in"));
    case "zoom-out":
      return current && view && glide(zoomedView(current, view, "out"));
    case "zoom-fit":
      return fitArtboard();
    case "sidebar": {
      const hidden = document.body.classList.toggle("sidebar-hidden");
      button.setAttribute("aria-pressed", String(!hidden));
      fitStatusBarSoon();
      return;
    }
  }
});
/**
 * The field that a key goes to: where the key itself drew the inspector anew, as for a
 * step that waited for its frame, the field that took the place of its target.
 */
function fieldOfKey(event: KeyboardEvent): EventTarget | null {
  return event.target instanceof Element && !event.target.isConnected
    ? document.activeElement
    : event.target;
}
// Enter in a field of the inspector takes its value and leaves it, as Tab would, so
// that the next Ctrl+Z undoes in the document.
inspector.addEventListener("keydown", (event) => {
  const input = fieldOfKey(event);
  if (
    event.key === "Enter" &&
    input instanceof HTMLInputElement &&
    input.type !== "checkbox" &&
    (input !== event.target || !input.closest(".parameters"))
  ) {
    // Leaving the field takes its value, once.
    input.blur();
  }
});
// A press on the inspector or the layers finds the button that it began on, whatever
// step comes meanwhile.
for (const selector of ["#panel-inspector", "#panel-layers"]) {
  document
    .querySelector(selector)
    ?.addEventListener("pointerdown", () => panelPress.begin(), {
      capture: true,
    });
}
for (const type of ["pointerup", "pointercancel"]) {
  // The click comes with the end of the press, before the page does more.
  addEventListener(type, () => setTimeout(() => panelPress.end()));
}
// While the parameters are offered under a field, the arrow keys go through them, Enter
// and Tab take the one marked and Escape closes them, before anything else takes the keys.
addEventListener(
  "keydown",
  (event) => {
    if (!(completing && event.target === completing.field)) {
      return;
    }
    const { items, active } = completing;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      completing.active =
        (active + (event.key === "ArrowDown" ? 1 : items.length - 1)) %
        items.length;
      showVariables();
    } else if (event.key === "Enter" || event.key === "Tab") {
      insertCompletion(active);
    } else if (event.key === "Escape") {
      closeVariables();
    } else {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);

// In a field of a number, the arrow keys up and down step it, as one change.
addEventListener(
  "keydown",
  (event) => {
    const input = event.target as HTMLInputElement;
    const mode = input?.getAttribute?.("inputmode");
    if (
      !(mode === "decimal" || mode === "numeric") ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    const stepped = steppedNumber(
      input.value,
      event.key,
      { shift: event.shiftKey, alt: event.altKey },
      locale,
    );
    if (stepped === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    input.value = stepped;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  },
  true,
);
// Each field of a number has arrows up and down at its right, which step it as the
// arrow keys do: by 1, by 10 with Shift, by 0.1 with Alt. They come wherever a field of
// a number comes: in a field of the inspector at its right edge, in a sheet over the
// right end of the input. They are no buttons, so that the styles of the buttons around
// them don't reach them, and the keyboard has the arrow keys instead.
const NUMBER_FIELDS =
  'input[inputmode="decimal"]:not([data-stepper]), input[inputmode="numeric"]:not([data-stepper])';
// The field that each pair of arrows steps.
const steppedFields = new WeakMap<Element, HTMLInputElement>();
function addSteppers(root: ParentNode) {
  const inputs = [
    ...(root instanceof Element && root.matches(NUMBER_FIELDS) ? [root] : []),
    ...root.querySelectorAll(NUMBER_FIELDS),
  ] as HTMLInputElement[];
  for (const input of inputs) {
    const field = input.closest(".field");
    const row = input.parentElement;
    const beside = ["with-unit", "range", "setting"].some((kind) =>
      row?.classList.contains(kind),
    );
    if (!(field || beside)) {
      // A field of its own kind, such as of a layer, keeps its look; the arrow keys step it.
      continue;
    }
    input.dataset.stepper = "";
    const stepper = document.createElement("span");
    stepper.className = "stepper";
    stepper.setAttribute("aria-hidden", "true");
    const arrow = (
      way: string,
      icon: typeof ChevronUp,
      label: "field.stepUp" | "field.stepDown",
    ) =>
      `<span class="stepper-button" data-way="${way}" title="${escapeHtml(text(label))}">${iconSvg(icon).replace('class="lucide"', 'class="lucide stepper-icon"')}</span>`;
    stepper.innerHTML =
      arrow("ArrowUp", ChevronUp, "field.stepUp") +
      arrow("ArrowDown", ChevronDown, "field.stepDown");
    steppedFields.set(stepper, input);
    if (field) {
      field.append(stepper);
    } else {
      input.after(stepper);
    }
  }
}
addSteppers(document);
new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node instanceof Element && !node.closest("#marks")) {
        addSteppers(node);
      }
    }
  }
}).observe(document.body, { childList: true, subtree: true });
// The arrows keep the focus where it is, and step the field that they belong to.
document.addEventListener(
  "pointerdown",
  (event) => {
    if ((event.target as Element).closest?.(".stepper-button")) {
      event.preventDefault();
    }
  },
  true,
);
document.addEventListener(
  "click",
  (event) => {
    const arrow = (event.target as Element).closest?.<HTMLElement>(
      ".stepper-button",
    );
    const input = arrow?.parentElement
      ? steppedFields.get(arrow.parentElement)
      : undefined;
    if (!(arrow && input) || input.disabled || input.readOnly) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const stepped = steppedNumber(
      input.value,
      arrow.dataset.way ?? "",
      { shift: event.shiftKey, alt: event.altKey },
      locale,
    );
    if (stepped === null) {
      return;
    }
    input.value = stepped;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  },
  true,
);
addEventListener("keydown", (event) => {
  const keys = {
    key: event.key,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    inField:
      event.target instanceof Element &&
      event.target.matches("input, textarea, select"),
  };
  // The sheets of the settings and of the shortcuts keep the keys while they are open,
  // and another part of the page the keys that it took, such as the arrows of a menu.
  if (settingsSheet.open || shortcutsSheet.open || event.defaultPrevented) {
    return;
  }
  const focus = keyFocusAt(event.target);
  const forCanvas = canvasTakes(event, focus);
  // Space held over the canvas makes a drag move the view, whatever the tool, as in
  // every program of drawing, rather than move what lies under the pointer; meanwhile
  // it presses no button that has the focus.
  if (
    event.code === "Space" &&
    pointer &&
    !keys.inField &&
    !(event.ctrlKey || event.metaKey || event.altKey) &&
    forCanvas
  ) {
    event.preventDefault();
    if (!spaceHeld) {
      spaceHeld = true;
      canvas.dataset.space = "true";
      canvas.style.cursor = "";
    }
    return;
  }
  // F1, or ? outside a field, shows the shortcuts.
  if (event.key === "F1" || (event.key === "?" && !keys.inField)) {
    event.preventDefault();
    openShortcuts();
    return;
  }
  // Ctrl+, opens the settings where the page runs the shortcuts; macOS has its menu.
  if (
    event.key === "," &&
    event.ctrlKey &&
    !keys.inField &&
    appearance.platform !== "darwin"
  ) {
    event.preventDefault();
    openSettings();
    return;
  }
  // Escape in a field of the inspector puts its value back and leaves it; the words of
  // a text keep what was typed, as in xTool Studio, and leaving takes them.
  const left = event.key === "Escape" ? fieldOfKey(event) : null;
  if (left instanceof HTMLInputElement && inspector.contains(left)) {
    if (left.name !== "text") {
      left.value = left.defaultValue;
    }
    left.blur();
    return;
  }
  if (pen.draft && !keys.inField && forCanvas) {
    if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      void endPath();
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      pen.draft = removeLast(pen.draft);
      repaintPen();
      return;
    }
  }
  const file = fileForKey(keys, appearance.platform);
  const tabCommand = tabForKey(keys, appearance.platform);
  // A sheet works on the drawing behind it, which no key takes away under it.
  if (focus === "sheet" && leavesDrawing(file ?? tabCommand)) {
    event.preventDefault();
    return;
  }
  if (file) {
    event.preventDefault();
    if (file === "new" || file === "open") {
      void endPath();
    }
    void window.app.project(file);
    return;
  }
  if (tabCommand) {
    event.preventDefault();
    void endPath();
    void window.app.project(tabCommand);
    return;
  }
  // Escape ends a nesting that searches, and the parts stay where they were; a detail
  // photo after its photo of the moment.
  if (event.key === "Escape" && (nestSearching || mosaicGrowing)) {
    void stopLook();
    return;
  }
  // The rest acts on the canvas: under a sheet, and with the focus of the keyboard on a
  // button, the drawing behind stays as it is.
  if (!forCanvas) {
    return;
  }
  // Undo and redo undo the drawing unless a field of typed text has the keys: a box
  // to tick, a slider or a list chosen from last has no undo of its own.
  const step = historyForKey(
    { ...keys, inField: typesText(event.target) },
    appearance.platform,
  );
  if (step) {
    event.preventDefault();
    nudgesSent.forget();
    void window.app[step]();
    return;
  }
  // Escape puts back a guide that a drag moves.
  if (event.key === "Escape" && guideDrag) {
    endGuideDrag();
    repaint();
    return;
  }
  // Escape ends cropping before it does anything else.
  if (event.key === "Escape" && cropping) {
    cancelGesture();
    setCropping(null);
    return;
  }
  // While a side, a curve or an object is chosen, Escape gives that up alone.
  const picking = canvasPick || tracePicking || measurePicking;
  if (event.key === "Escape" && !picking && (gesture || selection.length > 0)) {
    // Escape cancels a drag first, then empties the selection.
    if (gesture) {
      cancelGesture();
    } else {
      selection = [];
    }
    repaint();
    return;
  }
  // On the canvas, Tab selects the objects one by one, Shift+Tab back; past the last
  // the focus goes on out of it, so that the keys never stay caught there.
  if (
    event.key === "Tab" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    document.activeElement === canvas &&
    current &&
    !gesture
  ) {
    const next = tabbedSelection(current, selection, event.shiftKey);
    selection = next ?? [];
    if (next) {
      event.preventDefault();
      revealInspector();
      sayTabbed(current, next);
    }
    repaint();
    return;
  }
  // While a drag moves the selection, digits type how far it goes; Enter puts it there.
  // Both are the drag's alone: no other shortcut sees them, nor the Enter that edits
  // the points of a rectangle.
  if (gesture?.kind === "move" && !keys.inField) {
    const typed = typedDistance(gesture.typed, event.key);
    if (typed !== null) {
      event.preventDefault();
      event.stopImmediatePropagation();
      gesture.typed = typed;
      moveTyped(gesture);
      return;
    }
    if (event.key === "Enter" && gesture.typed !== "") {
      event.preventDefault();
      event.stopImmediatePropagation();
      const done = gesture;
      gesture = null;
      sizeTag.hidden = true;
      void commit(done.edit);
      repaint();
      return;
    }
  }
  if (current && selection.length > 0 && !keys.inField) {
    const nudge = nudgeOf(
      event.key,
      event.shiftKey,
      settings.nudge,
      settings.bigNudge,
    );
    if (nudge) {
      // The nudges in a row of one selection come back with one undo.
      event.preventDefault();
      nudging = nudgeRun(nudging, selection, performance.now());
      // From where the nudges before it put the objects, though they aren't back yet.
      const from = nudgesSent.from(current, selection);
      const moved = moveEdit(from, selection, ...nudge, true);
      // The canvas shows the nudge at once, as a drag does; the step and the panels
      // follow once the history has it, which takes a moment for thousands of objects.
      if (moved) {
        draw(draggedTo(from, moved.operations), "sharp");
        const asked = commit({ ...moved, joins: nudging.key });
        nudgesSent.sent(selection, moved.operations);
        void asked.then((taken) => nudgesSent.answered(taken));
      }
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      void commit(removeEdit(current, selection));
      return;
    }
  }
  const command = commandForKey(keys, appearance.platform);
  // Text marked in the chat or a panel copies as text, not the selection of the canvas.
  if (command === "copy" && textMarked()) {
    return;
  }
  if (command) {
    event.preventDefault();
    void run(command);
    return;
  }
  const zoomStep = zoomStepForKey(keys, appearance.platform);
  if (zoomStep) {
    event.preventDefault();
    document
      .querySelector<HTMLElement>(`#titlebar [data-command="${zoomStep}"]`)
      ?.click();
    return;
  }
  const zoomTo = zoomForKey({ ...keys, code: event.code });
  if (zoomTo) {
    event.preventDefault();
    void run(zoomTo);
    return;
  }
  const tool = toolForKey(keys);
  if (tool) {
    chooseTool(tool);
  }
});

// A drag on the canvas: a shape tool spans a shape, whose preview follows the pointer
// until letting go commits it as a step; the hand pans the view.
/** The nudges in a row, which undo takes back as one step. */
let nudging: NudgeRun | null = null;
/** Those that the drawing doesn't show yet, from which the next one starts. */
const nudgesSent = new NudgesSent();
type Gesture =
  | {
      kind: "scale";
      handle: Exclude<Handle, "rotate">;
      box: Box;
      edit: Edit | null;
    }
  | { kind: "rotate"; box: Box; from: [number, number]; edit: Edit | null }
  | {
      kind: "shape";
      from: [number, number];
      edit: Edit | null;
      /** The boxes of the objects that show, which its corners line up with. */
      others: Box[];
      /** Its name, looked for once for the drawing, not at each move of the pointer. */
      name: KeptLast<string>;
    }
  | {
      kind: "move";
      from: [number, number];
      edit: Edit | null;
      /** The box of the selection when the move began, and those of the others. */
      start: Box | null;
      others: Box[];
      /** The distance typed meanwhile, the move as dragged, and where the pointer is. */
      typed: string;
      dragged: [number, number];
      at: [number, number];
    }
  | { kind: "pan"; x: number; y: number }
  | { kind: "measure" }
  | {
      kind: "marquee";
      from: [number, number];
      to: [number, number];
      /** The selection when it began, which Shift adds to. */
      selected: readonly string[];
      extend: boolean;
    }
  | { kind: "points"; ref: PointRef; edit: Edit | null }
  | { kind: "crop"; from: [number, number]; to: [number, number] };
const pointIn = (event: PointerEvent, shown: View) =>
  toDocument(
    shown,
    event.offsetX * window.devicePixelRatio,
    event.offsetY * window.devicePixelRatio,
  );
/**
 * The point under the pointer while snapping is on: a corner, a point of a path or a
 * middle of another object within six pixels, marked by a square; else on the nearest
 * line of the grid.
 */
let snapMark: [number, number] | null = null;
const snappedIn = (event: PointerEvent, shown: View) => {
  const point = pointIn(event, shown);
  snapMark = null;
  if (snapping && current) {
    const near = snapPointAt(
      current,
      point,
      (6 * window.devicePixelRatio) / shown.scale,
      measuredBox,
      new Set(selection),
    );
    if (near) {
      snapMark = [near[0], near[1]];
      return snapMark;
    }
  }
  const step = snapStep();
  return step ? snapToGrid(point, step) : point;
};
/** Gives up a drag that goes on: nothing of it stays, neither its guides and its tag nor the points as it dragged them. */
function cancelGesture() {
  gesture = null;
  guides = [];
  distances = [];
  snapMark = null;
  sizeTag.hidden = true;
  delete canvas.dataset.panning;
  if (points) {
    points.preview = null;
  }
}
// Cropping a picture: its button starts it, a drag frames the part to keep, Escape ends it.
let cropping: string | null = null;
function setCropping(id: string | null) {
  cropping = id;
  if (id) {
    canvas.dataset.cropping = id;
  } else {
    delete canvas.dataset.cropping;
  }
  repaint();
}
/**
 * A step of a picture of the window whose pixels a worker works on, off the page: made
 * from the drawing as it is now, and taken where the picture is still as it was once
 * the work is done; of one that was moved or changed meanwhile, made again from the
 * picture as it is then. `made` hears of it before, `none` where nothing came of it. The
 * step once taken, null where none was, or where the picture or its tab went.
 */
async function pictureStep<Made extends Edit>(
  id: string,
  make: (shown: Document, picture: Picture) => Promise<Made | null>,
  made: (step: Made) => void,
  none: () => void,
): Promise<Made | null> {
  const tab = currentTab;
  for (let tries = 1; ; tries += 1) {
    const shown = current;
    const picture = shown?.objects[id];
    const step =
      shown && picture?.kind === "image" ? await make(shown, picture) : null;
    const now = currentTab === tab ? current?.objects[id] : undefined;
    if (!now) {
      return null;
    }
    if (!step) {
      none();
      return null;
    }
    if (now === picture) {
      made(step);
      await commit(step);
      return step;
    }
    if (tries === MOVED_TRIES) {
      return null;
    }
  }
}
/** The step of a picture alone; null where a model said why there is none, as the bar above the canvas shows. */
function stepOf(
  made: Edit | { readonly unavailable: string } | null,
): Edit | null {
  return made && "unavailable" in made ? null : made;
}
/** The step that cuts a picture to a part in its own mm, engraved again where it was engraved, off the page; null where CanvasKit can't. */
async function cropStep(
  shown: Document,
  id: string,
  area: CropArea,
): Promise<Edit | null> {
  const picture = shown.objects[id];
  // An engraved picture is engraved again from its part as it came.
  const cropped =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "crop",
          picture,
          area,
          lines: machineLines(shown),
        })
      : null;
  return cropped
    ? cropEdit(shown, id, area, cropped.src, cropped.engraved)
    : null;
}
/**
 * The step that makes the background of a picture clear, as the method says: a plain
 * one from the edges inwards, the subject of any other cut out by ISNet in a worker of
 * its own, as one black silhouette on white where asked; made larger first where
 * asked, engraved again where it was engraved, off the page. Why not where ISNet didn't
 * come or found nothing; null where there is no plain background or CanvasKit can't.
 */
async function backgroundStep(
  shown: Document,
  id: string,
  tolerance: number,
  upscale: number,
  method: BackgroundMethod = "auto",
  silhouette = false,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const lines = machineLines(shown);
  const cleared = await clearedBy(silhouette ? "subject" : method, {
    kept: () => pictureJobs({ kind: "kept", picture, silhouette, lines }),
    plain: () =>
      pictureJobs({ kind: "background", picture, tolerance, upscale, lines }),
    mask: () =>
      maskOf(picture.original ?? picture.src, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        cutter: async () => cutterFileOf(await window.app.image3dCutter()),
        cutting: (gpu) => showDepthLook({ kind: "cutout", gpu }),
      }),
    subject: (mask) =>
      pictureJobs({
        kind: "background",
        picture,
        tolerance,
        upscale,
        lines,
        mask,
        silhouette,
      }),
    shown: showDepthLook,
  });
  if (cleared && "why" in cleared) {
    return { unavailable: cleared.why };
  }
  if (cleared && "kept" in cleared) {
    // Clear already, as SAM or ISNet left it: nothing to change, and no step.
    return {
      label: `Remove the background of ${picture.name}`,
      operations: [],
    };
  }
  return cleared
    ? backgroundEdit(shown, id, cleared.made.src, cleared.made.engraved)
    : null;
}
/**
 * The step that cuts out the object at a point of a picture here by SAM, the rest made
 * clear, engraved again where it was engraved; why not where it can't.
 */
async function objectStep(
  shown: Document,
  id: string,
  point: readonly [number, number],
  part: SamPart,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const lines = machineLines(shown);
  const cut = await segmentedBy({
    mask: () =>
      segmentOf(picture.original ?? picture.src, point, part, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        files: async () => samFilesOf(await window.app.samModel()),
        cutting: (gpu) => showDepthLook({ kind: "segment", gpu }),
      }),
    cut: (mask) =>
      pictureJobs({
        kind: "background",
        picture,
        tolerance: BACKGROUND_TOLERANCE,
        upscale: 1,
        lines,
        mask,
      }),
    shown: showDepthLook,
  });
  return "why" in cut
    ? { unavailable: cut.why }
    : objectEdit(shown, id, cut.made.src, cut.made.engraved);
}
/**
 * The step that puts a picture's line drawing in its place, drawn here by the model of
 * line drawings and engraved again where it was engraved; why not where it can't.
 */
async function linesStep(
  shown: Document,
  id: string,
): Promise<Edit | { readonly unavailable: string } | null> {
  const picture = shown.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const drawn = await drawnBy({
    lines: () =>
      lineDrawingOf(picture.original ?? picture.src, {
        worker: () => new Worker("image3d-worker.js") as unknown as WorkerLike,
        model: async () => linesFileOf(await window.app.linesModel()),
        drawing: (gpu) => showDepthLook({ kind: "lines", gpu }),
      }),
    made: (pixels) =>
      pictureJobs({
        kind: "drawn",
        picture,
        pixels,
        lines: machineLines(shown),
      }),
    shown: showDepthLook,
  });
  return "why" in drawn
    ? { unavailable: drawn.why }
    : linesEdit(shown, id, drawn.made.src, drawn.made.engraved);
}
/**
 * The step that lets the printed pictures of a sticker bleed: their edge pixels carried
 * outward by the reach in mm, beyond what each shows, on pictures grown by as much;
 * null where none takes a bleed, or CanvasKit can't read one.
 */
async function bleedStep(
  shown: Document,
  ids: readonly string[],
  reach: number,
): Promise<Edit | null> {
  const patches = new Map<string, ObjectPatch>();
  for (const id of ids) {
    const picture = shown.objects[id];
    // Its edge pixels carried outward off the page.
    const patch =
      picture?.kind === "image" && bleeds(picture)
        ? await pictureJobs({ kind: "bleed", picture, reach })
        : null;
    if (patch) {
      patches.set(id, patch);
    }
  }
  return bleedEdit(shown, patches);
}
/**
 * The step that cuts a picture to the outlines of a part or a shape, engraved again
 * where it was engraved, off the page; null where nothing of it would be left, or
 * CanvasKit can't.
 */
async function clipStep(
  shown: Document,
  request: Extract<GeometryRequest, { kind: "clip" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = shown.objects[id];
  const clipped =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "clip",
          picture,
          loops: request.loops,
          lines: machineLines(shown),
        })
      : null;
  return clipped
    ? clipEdit(shown, id, request, clipped.src, clipped.engraved)
    : null;
}
async function cropTo(from: [number, number], to: [number, number]) {
  const shown = current;
  const id = cropping;
  const picture = shown && id ? shown.objects[id] : undefined;
  const area = picture?.kind === "image" ? cropArea(picture, from, to) : null;
  setCropping(null);
  const edit = shown && id && area ? await cropStep(shown, id, area) : null;
  // Nothing where the picture changed while it was cut.
  await commit(
    edit && current?.objects[id as string] === picture ? edit : null,
  );
}

// The guides of the rulers: a drag out of the top ruler places a horizontal one, out
// of the left ruler a vertical one; a guide dragged back onto a ruler goes away. They
// land on the grid while snapping is on, else on a tenth of a mm.
let guideDrag: GuideDrag | null = null;
function guidePlace(event: PointerEvent, axis: "x" | "y"): number | null {
  const ruler = (axis === "y" ? rulerX : rulerY).getBoundingClientRect();
  const box = canvas.getBoundingClientRect();
  if (
    !view ||
    (axis === "y" ? event.clientY < ruler.bottom : event.clientX < ruler.right)
  ) {
    return null;
  }
  const ratio = window.devicePixelRatio;
  const [x, y] = toDocument(
    view,
    (event.clientX - box.left) * ratio,
    (event.clientY - box.top) * ratio,
  );
  const step = snapStep() || 0.1;
  return Math.round((axis === "x" ? x : y) / step) * step + 0;
}
function startGuide(
  axis: "x" | "y",
  index: number | null,
  event: PointerEvent,
  holder: HTMLElement,
) {
  guideDrag = { axis, index, at: guidePlace(event, axis) };
  holder.setPointerCapture(event.pointerId);
  document.body.dataset.guideDrag = axis;
  repaint();
}
for (const [ruler, axis] of [
  [rulerX, "y"],
  [rulerY, "x"],
] as const) {
  ruler.addEventListener("pointerdown", (event) => {
    if (current && view && event.button === 0) {
      startGuide(axis, null, event, ruler);
    }
  });
}
/** Ends the drag of a guide, which stays where it was. */
function endGuideDrag() {
  guideDrag = null;
  delete document.body.dataset.guideDrag;
}
addEventListener("pointercancel", () => {
  if (guideDrag) {
    endGuideDrag();
    repaint();
  }
});
addEventListener("pointermove", (event) => {
  if (guideDrag) {
    guideDrag = { ...guideDrag, at: guidePlace(event, guideDrag.axis) };
    repaint();
  }
});
addEventListener("pointerup", (event) => {
  if (!(guideDrag && current)) {
    return;
  }
  const drag = { ...guideDrag, at: guidePlace(event, guideDrag.axis) };
  endGuideDrag();
  const edit = guideEdit(current, drag);
  if (edit) {
    void commit(edit);
  } else {
    repaint();
  }
});

/** Space let go: a drag does what the tool does again. */
function letGoOfSpace() {
  spaceHeld = false;
  delete canvas.dataset.space;
}
addEventListener("keyup", (event) => {
  if (event.code === "Space" && spaceHeld) {
    event.preventDefault();
    letGoOfSpace();
  }
});
addEventListener("blur", letGoOfSpace);
// A press on the canvas takes what a field of the inspector holds first, as Tab would,
// before the press changes the selection that the field belongs to: a width typed for
// one object never goes to the next one clicked.
document.addEventListener(
  "pointerdown",
  (event) => {
    const field = document.activeElement;
    if (
      event.target === canvas &&
      field instanceof HTMLInputElement &&
      inspector.contains(field)
    ) {
      field.blur();
    }
  },
  true,
);
/** Gives the words of a text to the inspector, selected to type over. */
function editWords(id: string) {
  selection = [id];
  pendingText = id;
  chooseTool("select");
  showPanel("inspector");
  repaint();
}
// The middle button pans with every tool, as in the programs of drawing and of CAD,
// and so does the left one while Space is held; the cursor grabs while it does.
canvas.addEventListener("mousedown", (event) => {
  if (event.button === 1) {
    // Without it, Windows shows its autoscroll instead.
    event.preventDefault();
  }
});
canvas.addEventListener("pointerdown", (event) => {
  if (view && (event.button === 1 || (event.button === 0 && spaceHeld))) {
    gesture = { kind: "pan", x: event.clientX, y: event.clientY };
    canvas.dataset.panning = "true";
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  if (!(view && current) || event.button !== 0) {
    return;
  }
  // While a picture is cropped, a drag frames the part that it keeps.
  if (cropping) {
    const at = pointIn(event, view);
    gesture = { kind: "crop", from: at, to: at };
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  // A tool of the mask of a print pass picks a colour or paints on its picture.
  if (passUi.tool && passDown(event, view)) {
    return;
  }
  const tool = canvas.dataset.activeTool;
  if (tool && DRAWS.has(tool) && !topOpenLayer(current)) {
    noteLockedLayers();
    return;
  }
  if (tool === "pen") {
    penDown(event);
    return;
  }
  if (tool === "text") {
    // On a text the tool edits its words, as in xTool Studio; elsewhere it writes one.
    // Its field takes the focus once the press has given it to the canvas.
    const hit = objectAt(
      current,
      pointIn(event, view),
      (4 * window.devicePixelRatio) / view.scale,
      measure,
      boxKnown,
    );
    if (hit && current.objects[hit]?.kind === "text") {
      setTimeout(() => editWords(hit));
      return;
    }
    void placeText(snappedIn(event, view));
    return;
  }
  if (shapeOfTool(tool)) {
    // A new shape starts and ends where it lines up with the others, as a move does.
    const others = shownBoxes(current);
    gesture = {
      kind: "shape",
      from: guided(snappedIn(event, view), others),
      edit: null,
      others,
      name: new KeptLast(),
    };
  } else if (tool === "select") {
    // While its points are edited, a point or a handle moves, and the path stays.
    const point = pointIn(event, view);
    // A guide of the rulers under the pointer moves, or goes back into its ruler.
    const onGuide = rulerGuideAt(
      current.guides ?? [],
      point,
      (4 * window.devicePixelRatio) / view.scale,
    );
    if (!points && onGuide !== null) {
      const guide = current.guides?.[onGuide] as RulerGuide;
      startGuide(guide.axis, onGuide, event, canvas);
      return;
    }
    if (points && pointsDown(event, point)) {
      return;
    }
    // A handle of the frame of the selection scales or turns it.
    const frame = selectionFrame();
    const handle = frame && handleOf(frame, point, view);
    if (frame && handle === "rotate") {
      gesture = { kind: "rotate", box: frame, from: point, edit: null };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (frame && handle) {
      gesture = {
        kind: "scale",
        handle: handle as Exclude<Handle, "rotate">,
        box: frame,
        edit: null,
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    // A hit within 4 pixels of an outline counts, at every zoom.
    const hit = objectAt(
      current,
      point,
      (4 * window.devicePixelRatio) / view.scale,
      measure,
      boxKnown,
    );
    selection = selectOnCanvas(current, selection, hit, event.shiftKey);
    pickedCell = testCellOf(current, hit) ? hit : null;
    if (selection.length > 0) {
      revealInspector();
    }
    repaint();
    // On the empty canvas, a drag draws the selection rectangle.
    if (!hit) {
      gesture = {
        kind: "marquee",
        from: point,
        to: point,
        selected: [...selection],
        extend: event.shiftKey,
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (!selection.includes(hit)) {
      return;
    }
    // The boxes that the selection lines up with: the other objects that show.
    const others = shownBoxes(current, new Set(stillThere(current, selection)));
    gesture = {
      kind: "move",
      from: point,
      edit: null,
      start: selectionFrame(),
      others,
      typed: "",
      dragged: [0, 0],
      at: [event.clientX, event.clientY],
    };
  } else if (tool === "hand") {
    gesture = { kind: "pan", x: event.clientX, y: event.clientY };
  } else if (tool === "measure") {
    // A measure from where the pointer goes down, on the grid while snapping is on.
    const from = snappedIn(event, view);
    measuring = { from, to: from };
    gesture = { kind: "measure" };
    showMeasured();
  } else {
    return;
  }
  canvas.setPointerCapture(event.pointerId);
});
// The tag beside the pointer while a drag draws, scales or moves; hidden otherwise.
const sizeTag = document.querySelector("#size-tag") as HTMLOutputElement;
// The lengths of the distances of a move, each in the middle of its line.
function showDistanceTags(at: View) {
  if (distances.length === 0 && distanceTags.childElementCount === 0) {
    return;
  }
  const box = canvas.getBoundingClientRect();
  const across = box.width / canvas.width;
  const down = box.height / canvas.height;
  distanceTags.replaceChildren(
    ...distances.map((spacing) => {
      const tag = document.createElement("output");
      tag.className = "distance-tag";
      tag.textContent = distanceText(spacing.distance, locale);
      const middle = (spacing.from + spacing.to) / 2;
      const [x, y] =
        spacing.axis === "x" ? [spacing.at, middle] : [middle, spacing.at];
      tag.style.left = `${box.left + (x * at.scale + at.offsetX) * across}px`;
      tag.style.top = `${box.top + (y * at.scale + at.offsetY) * down}px`;
      return tag;
    }),
  );
}
function showSizeTag(event: PointerEvent, words: string | null) {
  sizeTag.hidden = words === null;
  sizeTag.textContent = words ?? "";
  sizeTag.style.left = `${event.clientX + 14}px`;
  sizeTag.style.top = `${event.clientY + 18}px`;
}
/** The frame of the selection in a document, such as one that a drag shows. */
function frameIn(shown: Document): Box | null {
  return frameOf(
    stillThere(shown, selection).flatMap((id) => {
      const box = boundsOf(shown.objects[id] as DrawObject, measure);
      return box ? [box] : [];
    }),
  );
}
canvas.addEventListener("pointermove", (event) => {
  if (view) {
    // The status bar and the rulers show where the pointer is, in mm.
    pointer = pointIn(event, view);
    cursorX.textContent = formatNumber(locale, formatPosition(pointer[0]));
    cursorY.textContent = formatNumber(locale, formatPosition(pointer[1]));
    if (!gesture) {
      drawRulers(view);
    }
  }
  if (canvas.dataset.activeTool === "pen" && !gesture) {
    penMove(event);
    return;
  }
  // Over a handle of the frame, the cursor says what a drag does; with Space held, it grabs.
  if (
    !(gesture || spaceHeld) &&
    view &&
    canvas.dataset.activeTool === "select"
  ) {
    const frame = selectionFrame();
    const handle = frame && handleOf(frame, pointIn(event, view), view);
    canvas.style.cursor = handle ? cursorOf(handle) : "";
  }
  if (gesture?.kind === "points" && view && current && points) {
    const object = current.objects[points.id];
    const local = object && toLocal(object.transform, snappedIn(event, view));
    if (local) {
      points.preview = dragPoint(
        points.parts,
        gesture.ref,
        local,
        event.altKey,
      );
      // A path with constraints keeps them as a point moves, the dragged one staying.
      const constraints = pathConstraints(object);
      if (solver && constraints.length > 0 && gesture.ref.what === "at") {
        points.preview =
          constrainedParts(
            points.preview,
            constraints,
            [pointIndex(points.preview, gesture.ref.part, gesture.ref.index)],
            solver,
          ) ?? points.preview;
      } else if (gesture.ref.what !== "at") {
        // A handle of a point that keeps its curves tangent turns the other along.
        points.preview = smoothed(points.preview, constraints, {
          point: pointIndex(
            points.preview,
            gesture.ref.part,
            gesture.ref.index,
          ),
          handle: gesture.ref.what,
        });
      }
      gesture.edit = pointsEdit(
        current,
        points.id,
        points.preview,
        gesture.ref.what === "at" ? "Move a point" : "Move a handle",
      );
      draw(
        gesture.edit ? draggedTo(current, gesture.edit.operations) : current,
      );
    }
    return;
  }
  if (gesture?.kind === "scale" && view && current) {
    gesture.edit = scaleEdit(
      current,
      selection,
      gesture.box,
      gesture.handle,
      snappedIn(event, view),
      { uniform: event.shiftKey, centred: event.altKey },
      transformPath,
    );
    const scaled = gesture.edit
      ? draggedTo(current, gesture.edit.operations)
      : current;
    const frame = frameIn(scaled);
    showSizeTag(event, frame && sizeText(frame, locale));
    draw(scaled);
    return;
  }
  if (gesture?.kind === "rotate" && view && current) {
    const angle = dragAngle(
      gesture.box,
      gesture.from,
      pointIn(event, view),
      event.shiftKey,
    );
    gesture.edit = rotateEdit(
      current,
      selection,
      gesture.box,
      angle,
      transformPath,
    );
    canvas.style.cursor = "grabbing";
    draw(gesture.edit ? draggedTo(current, gesture.edit.operations) : current);
    return;
  }
  if (!(gesture && view && current)) {
    return;
  }
  if (gesture.kind === "pan") {
    const ratio = window.devicePixelRatio;
    const moved = pan(
      view,
      (event.clientX - gesture.x) * ratio,
      (event.clientY - gesture.y) * ratio,
    );
    gesture = { kind: "pan", x: event.clientX, y: event.clientY };
    moveView(moved);
    return;
  }
  if (gesture.kind === "crop") {
    gesture.to = pointIn(event, view);
    draw(current);
    return;
  }
  if (gesture.kind === "marquee") {
    gesture.to = pointIn(event, view);
    // A click that hardly moves stays a click, which only cleared the selection.
    const [dx, dy] = [
      (gesture.to[0] - gesture.from[0]) * view.scale,
      (gesture.to[1] - gesture.from[1]) * view.scale,
    ];
    if (Math.hypot(dx, dy) >= 3 * window.devicePixelRatio) {
      revealInspector();
      selection = marqueeSelection(
        current,
        marqueeRect(gesture.from, gesture.to),
        (object) => boundsOf(object, measure),
        gesture.selected,
        gesture.extend,
      );
    }
    draw(current);
    return;
  }
  if (gesture.kind === "measure") {
    if (measuring) {
      measuring = { ...measuring, to: snappedIn(event, view) };
      showMeasured();
      draw(current);
    }
    return;
  }
  if (gesture.kind === "move") {
    // The selection moves by whole steps of the grid while snapping is on.
    const [x, y] = pointIn(event, view);
    const step = snapStep();
    let [dx, dy] = step
      ? snapToGrid([x - gesture.from[0], y - gesture.from[1]], step)
      : [x - gesture.from[0], y - gesture.from[1]];
    // Smart guides: the edges and the middle line up with those of the others,
    // within six pixels, before the grid.
    guides = [];
    const start = gesture.start;
    const plate =
      start &&
      plateUnder(current, { ...start, x: start.x + dx, y: start.y + dy });
    if (snapping && start && plate) {
      const lined = smartSnap(
        { ...start, x: start.x + dx, y: start.y + dy },
        gesture.others,
        plate,
        (6 * window.devicePixelRatio) / view.scale,
      );
      dx += lined.dx;
      dy += lined.dy;
      guides = lined.guides;
      // Where no edge lines up, as far from the one beside it as from the other.
      const even = evenSnap(
        { ...start, x: start.x + dx, y: start.y + dy },
        gesture.others,
        plate,
        (6 * window.devicePixelRatio) / view.scale,
      );
      dx += lined.dx === 0 ? even.dx : 0;
      dy += lined.dy === 0 ? even.dy : 0;
    }
    gesture.dragged = [dx, dy];
    gesture.at = [event.clientX, event.clientY];
    // A distance typed holds; the pointer gives only the direction.
    if (gesture.typed !== "") {
      moveTyped(gesture);
      return;
    }
    // How far it lies from those beside it, as lines with their lengths.
    distances =
      snapping && start && plate
        ? spacings(
            { ...start, x: start.x + dx, y: start.y + dy },
            gesture.others,
            plate,
          )
        : [];
    gesture.edit = moveEdit(current, selection, dx, dy, guides.length > 0);
    showSizeTag(event, gesture.edit && offsetText(dx, dy, locale));
    draw(gesture.edit ? draggedTo(current, gesture.edit.operations) : current);
    return;
  }
  if (gesture.kind !== "shape") {
    return;
  }
  const shown = current;
  const kind = shapeOfTool(canvas.dataset.activeTool);
  const box =
    kind &&
    dragBox({
      from: gesture.from,
      to: guided(snappedIn(event, view), gesture.others),
      square: event.shiftKey,
      centred: event.altKey,
    });
  gesture.edit =
    kind && box
      ? shapeEdit(
          shown,
          kind,
          box,
          gesture.name.of([shown, kind], () =>
            freeName(shown, text(`kind.${kind}`)),
          ),
        )
      : null;
  showSizeTag(event, box ? sizeText(box, locale) : null);
  draw(gesture.edit ? draggedTo(current, gesture.edit.operations) : current);
});
/**
 * The move of a drag at the distance typed, along the direction dragged, as CAD does:
 * the tag shows the distance, Enter or letting go puts it there.
 */
function moveTyped(move: Extract<Gesture, { kind: "move" }>) {
  if (!current) {
    return;
  }
  const exact = typedMove(...move.dragged, move.typed);
  const [dx, dy] = exact ?? move.dragged;
  guides = [];
  distances = [];
  move.edit = moveEdit(current, selection, dx, dy, exact !== null);
  showSizeTag(
    { clientX: move.at[0], clientY: move.at[1] } as PointerEvent,
    move.typed === ""
      ? offsetText(dx, dy, locale)
      : typedText(move.typed, locale),
  );
  draw(move.edit ? draggedTo(current, move.edit.operations) : current);
}
const finish = async (event: PointerEvent) => {
  const done = gesture;
  gesture = null;
  guides = [];
  distances = [];
  sizeTag.hidden = true;
  snapMark = null;
  delete canvas.dataset.panning;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  if (done?.kind === "crop") {
    void cropTo(done.from, done.to);
    return;
  }
  if (done?.kind === "marquee") {
    repaint();
    // A click that finds nothing to select says so where something lies there, locked.
    const [x, y] = done.from;
    if (current && view && done.to[0] === x && done.to[1] === y) {
      const locked = lockedAt(
        current,
        done.from,
        (4 * window.devicePixelRatio) / view.scale,
        measure,
      );
      if (locked) {
        noteLocked(locked);
      }
    }
    return;
  }
  if (done?.kind === "pan" || done?.kind === "measure" || !done) {
    return;
  }
  // The points that were dragged are the points of the path now.
  if (done.kind === "points" && points) {
    if (points.preview && done.edit) {
      points.parts = points.preview;
      points.d = toPathData(points.parts);
    }
    points.preview = null;
  }
  if (done.edit && event.type === "pointerup") {
    if (done.kind === "shape") {
      // The new shape becomes the selection, as in every editor of vectors.
      const added = done.edit.operations[0];
      selection = added?.type === "add-object" ? [added.object.id] : [];
    }
    await commit(done.edit);
  } else {
    repaint();
    // Dragged or scaled, what is locked stays where it is, and says why.
    const [first] = current ? stillThere(current, selection) : [];
    const held = first ? current?.objects[first] : undefined;
    if (
      held?.locked &&
      event.type === "pointerup" &&
      (done.kind === "scale" ||
        done.kind === "rotate" ||
        (done.kind === "move" && done.dragged.some((by) => by !== 0)))
    ) {
      noteLocked({ object: held, layer: null });
    }
  }
};
canvas.addEventListener("pointerup", (event) => {
  if (pen.dragging) {
    pen.dragging = false;
    canvas.releasePointerCapture(event.pointerId);
  }
});
canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);
// The turns of the wheel of one frame draw once, at the next frame: a fast wheel or a
// pinch sends several, and a large drawing takes its time to draw.
let wheelFrame = 0;
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    if (!(view && current)) {
      return;
    }
    const ratio = window.devicePixelRatio;
    // Pinch and Ctrl or ⌘ with the wheel zoom about the pointer, a notch by 10 %; the
    // wheel alone pans. Either ends a glide.
    gliding += 1;
    view = wheelZooms(event)
      ? zoom(
          view,
          wheelZoom(event),
          event.offsetX * ratio,
          event.offsetY * ratio,
        )
      : pan(view, -event.deltaX * ratio, -event.deltaY * ratio);
    if (wheelFrame === 0) {
      wheelFrame = requestAnimationFrame(() => {
        wheelFrame = 0;
        viewFrame();
      });
    }
  },
  { passive: false },
);
dark.addEventListener("change", () => repaint());
canvas.addEventListener("pointerleave", () => {
  pointer = null;
  cursorX.textContent = "–";
  cursorY.textContent = "–";
  if (view) {
    drawRulers(view);
  }
});

// The zoom of the status bar: a percent typed, digits and one decimal mark alone, goes
// on Enter or on leaving the field; Escape, or nothing that is a zoom, puts back the
// zoom of the canvas. The arrows step it a level; its list offers fitting and the
// levels, the keys going through it while the field keeps the focus, as a combobox.
const zoomOpen = document.querySelector("#zoom-open") as HTMLButtonElement;
const zoomList = document.querySelector("#zoom-choices") as HTMLElement;
let zoomListed: ZoomChoice[] = [];
let zoomActive = -1;
/** The zoom of the canvas in percent, unrounded. */
const zoomPercentNow = () =>
  view ? percentOf(view.scale, window.devicePixelRatio) : 100;
/** Shows the zoom of the canvas in the field again, over what was typed. */
function showZoomNow() {
  zoomTypedIn = false;
  zoomField.value = zoomShown(zoomPercentNow(), locale);
}
/** Glides to a zoom in percent, within the least and the most, as the field shows at once. */
function zoomToPercent(percent: number) {
  if (current && view) {
    const target = zoomedTo(view, percent);
    zoomTypedIn = false;
    zoomField.value = zoomShown(
      percentOf(target.scale, window.devicePixelRatio),
      locale,
    );
    glide(target);
  } else {
    showZoomNow();
  }
}
/** Takes the percent typed, if there is one; else shows the zoom again. */
function takeTypedZoom() {
  const percent = zoomTypedIn ? typedZoom(zoomField.value) : null;
  if (percent === null) {
    showZoomNow();
  } else {
    zoomToPercent(percent);
  }
}
function showZoomList() {
  zoomList.innerHTML = zoomChoicesHtml(
    zoomListed,
    zoomActive,
    zoomPercentNow(),
    text,
  );
  if (zoomActive < 0) {
    zoomField.removeAttribute("aria-activedescendant");
    return;
  }
  zoomField.setAttribute("aria-activedescendant", `zoom-choice-${zoomActive}`);
  zoomList
    .querySelector('[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
}
function openZoomList() {
  zoomListed = zoomChoices(
    current !== undefined && stillThere(current, selection).length > 0,
  );
  zoomActive = choiceAt(zoomListed, zoomPercentNow());
  zoomList.hidden = false;
  showZoomList();
  // Over the field, from its left edge.
  const box = (zoomField.parentElement as HTMLElement).getBoundingClientRect();
  zoomList.style.left = `${box.left}px`;
  zoomList.style.bottom = `${innerHeight - box.top + 6}px`;
  zoomField.setAttribute("aria-expanded", "true");
  zoomOpen.setAttribute("aria-expanded", "true");
}
function closeZoomList() {
  zoomList.hidden = true;
  zoomField.removeAttribute("aria-activedescendant");
  zoomField.setAttribute("aria-expanded", "false");
  zoomOpen.setAttribute("aria-expanded", "false");
}
function chooseZoom(choice: ZoomChoice | undefined) {
  closeZoomList();
  if (!choice) {
    takeTypedZoom();
  } else if ("level" in choice) {
    zoomToPercent(choice.level);
  } else {
    showZoomNow();
    if (choice.command === "zoom-fit") {
      fitArtboard();
    } else {
      zoomToSelection();
    }
  }
}
// A letter typed or pasted alone changes nothing, not even what was chosen; what is
// left of a paste of more drops all but the digits and one decimal mark.
zoomField.addEventListener("beforeinput", (event) => {
  const inserted =
    event.data ?? event.dataTransfer?.getData("text/plain") ?? null;
  if (
    event.inputType.startsWith("insert") &&
    inserted !== null &&
    zoomTyped(inserted, 0).text === ""
  ) {
    event.preventDefault();
  }
});
zoomField.addEventListener("input", () => {
  const typed = zoomTyped(
    zoomField.value,
    zoomField.selectionStart ?? zoomField.value.length,
  );
  if (typed.text !== zoomField.value) {
    zoomField.value = typed.text;
    zoomField.setSelectionRange(typed.caret, typed.caret);
  }
  zoomTypedIn = true;
});
// The whole percent is chosen once the field takes the focus, also by a click, whose
// release would put the cursor in it otherwise, so that what is typed replaces it.
let zoomClicked = false;
zoomField.addEventListener("mousedown", () => {
  zoomClicked = document.activeElement !== zoomField;
});
zoomField.addEventListener("mouseup", (event) => {
  if (zoomClicked) {
    event.preventDefault();
    zoomField.select();
  }
  zoomClicked = false;
});
zoomField.addEventListener("focus", () => zoomField.select());
zoomField.addEventListener("blur", () => {
  closeZoomList();
  takeTypedZoom();
});
// The keys of the field are its own: no shortcut of the canvas sees them.
zoomField.addEventListener("keydown", (event) => {
  const action = zoomKey(event.key, event.altKey, !zoomList.hidden);
  if (!action) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const { least, most } = zoomRange(window.devicePixelRatio);
  switch (action) {
    case "in":
    case "out":
      zoomToPercent(
        steppedZoom(
          (zoomTypedIn && typedZoom(zoomField.value)) || zoomPercentNow(),
          action,
          least,
          most,
        ),
      );
      return;
    case "open":
      openZoomList();
      return;
    case "close":
      closeZoomList();
      return;
    case "apply":
      chooseZoom(zoomList.hidden ? undefined : zoomListed[zoomActive]);
      zoomField.select();
      return;
    case "restore":
      showZoomNow();
      zoomField.blur();
      return;
    default:
      zoomActive = movedChoice(zoomActive, action, zoomListed.length);
      showZoomList();
  }
});
// The button and the list leave the focus where it was: a choice by the mouse leaves the
// keys to the canvas, and one in the field to the field. A click elsewhere, or Escape,
// closes the list.
zoomOpen.addEventListener("mousedown", (event) => event.preventDefault());
zoomList.addEventListener("mousedown", (event) => event.preventDefault());
zoomOpen.addEventListener("click", () => {
  if (zoomList.hidden) {
    openZoomList();
  } else {
    closeZoomList();
  }
});
zoomList.addEventListener("click", (event) => {
  const option = (event.target as Element).closest<HTMLElement>(
    "[data-zoom-level], [data-zoom-command]",
  );
  if (option) {
    chooseZoom(zoomListed[Number(option.id.slice("zoom-choice-".length))]);
    if (document.activeElement === zoomField) {
      zoomField.select();
    }
  }
});
addEventListener(
  "pointerdown",
  (event) => {
    const target = event.target as Element;
    if (
      !(zoomList.hidden || zoomList.contains(target)) &&
      !(zoomField.parentElement as HTMLElement).contains(target)
    ) {
      closeZoomList();
    }
  },
  true,
);
addEventListener(
  "keydown",
  (event) => {
    if (
      event.key === "Escape" &&
      !zoomList.hidden &&
      event.target !== zoomField
    ) {
      event.stopPropagation();
      closeZoomList();
    }
  },
  true,
);
addEventListener("resize", closeZoomList);

// The grid of the status bar: shown or not, its spacing, and snapping to it.
const gridButton = document.querySelector("#toggle-grid") as HTMLButtonElement;
const snapButton = document.querySelector("#toggle-snap") as HTMLButtonElement;
const spacingSelect = document.querySelector(
  "#grid-spacing",
) as HTMLSelectElement;
// The outline view: each shape as the hairline of its outline, the paths of the laser.
const outlineButton = document.querySelector(
  "#toggle-outline",
) as HTMLButtonElement;
outlineButton.addEventListener("click", () => {
  outlineView = !outlineView;
  outlineButton.setAttribute("aria-pressed", String(outlineView));
  repaint();
});
// The material preview: the design made of the material of its layers, without grid.
const lookButton = document.querySelector("#toggle-look") as HTMLButtonElement;
lookButton.addEventListener("click", () => {
  materialView = !materialView;
  lookButton.setAttribute("aria-pressed", String(materialView));
  repaint();
});
/**
 * Saves the design made of its material as a PNG of 200 dpi, as a customer sees it: drawn
 * and packed off the page, as those of an export are, or by the page where no worker does.
 */
async function savePreview() {
  if (!current) {
    return;
  }
  const shown = current;
  const look = documentLook(shown);
  const bytes =
    (await drawOffPage(shown, 200, {}, look)) ??
    rasterize(kit, shown, 200, look);
  if (typeof bytes === "string") {
    show(chatEventHtml({ type: "error", message: bytes }, text) as string);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" }),
  );
  // Named after the project, without the mark of unsaved changes.
  const name =
    (document.querySelector("#title") as HTMLElement).textContent
      ?.replace(/[•*●]/g, "")
      .trim() || "Promptline";
  link.download = `${text("look.file", { name })}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
gridButton.addEventListener("click", () => {
  gridShown = !gridShown;
  gridButton.setAttribute("aria-pressed", String(gridShown));
  repaint();
});
// The photo or the scan of the bed, and what was found on it, shown or hidden for every
// drawing as the grid is, and kept for the next start; the phone follows. Hidden is only
// not drawn: the check, the files and a job stay as they are.
function showBed(changes: Partial<BedView>) {
  bedView = { ...bedView, ...changes };
  repaint();
  if (laserSheet.open) {
    showLaser();
  }
  void window.app.setSettings({
    ...(changes.photo === undefined ? {} : { bedPhotoShown: changes.photo }),
    ...(changes.found === undefined ? {} : { bedFoundShown: changes.found }),
  });
}
photoButton.addEventListener("click", () => showBed({ photo: !bedView.photo }));
foundButton.addEventListener("click", () => showBed({ found: !bedView.found }));
/**
 * The toggles of the photo of the bed and of what was found on it, each where the
 * drawing has it, and for the tests what the canvas draws of them.
 */
function showBedToggles(shown: Document) {
  const photo = shown.bed?.photo !== undefined;
  const found = bedFound(shown.bed);
  photoButton.hidden = !photo;
  foundButton.hidden = !found;
  photoButton.setAttribute("aria-pressed", String(bedView.photo));
  foundButton.setAttribute("aria-pressed", String(bedView.found));
  canvas.dataset.bedPhoto = String(photo && bedView.photo && !materialView);
  canvas.dataset.bedFound = String(found && bedView.found && !materialView);
}
/** Removes the photo or the scan of the bed with all that was found on it, as one step that undo brings back. */
async function removePhoto(): Promise<void> {
  const removal = current ? photoRemoval(current.bed) : null;
  if (removal) {
    await commit({
      label: removal.label,
      operations: [{ type: "set-bed", bed: removal.bed }],
    });
  }
}
snapButton.addEventListener("click", () => {
  snapping = !snapping;
  snapButton.setAttribute("aria-pressed", String(snapping));
});
spacingSelect.addEventListener("change", () => {
  gridSetting =
    spacingSelect.value === "auto" ? "auto" : Number(spacingSelect.value);
  repaint();
});
// While the artboard is fitted as it came, it fits again as the window, the sidebar or
// the start page change what is free of the canvas, so that nothing lies behind them.
const refit = new ResizeObserver(() => {
  if (view && view === autoView) {
    view = undefined;
  }
  repaint();
});
refit.observe(canvas);
for (const selector of ["#sidebar", "#tools"]) {
  const element = document.querySelector(selector);
  if (element) {
    refit.observe(element);
  }
}

// The chat: a message goes to the agent, and each of its events shows as it comes.
const messages = document.querySelector("#messages") as HTMLOListElement;
// The arrow over the end of the chat, shown while the chat is read further up.
const chatEnd = document.querySelector("#panel-chat .chat-end") as HTMLElement;
const composer = document.querySelector(".composer") as HTMLFormElement;
const input = composer.querySelector(
  'textarea[name="prompt"]',
) as HTMLTextAreaElement;
// The search of the chat: the places that it finds marked, the one that it shows now
// stronger, from the newest; Enter and the arrows go to the one before or after, Shift
// with Enter to the one after, and Escape ends it.
const chatTools = document.querySelector(
  "#panel-chat .chat-tools",
) as HTMLElement;
const findInput = chatTools.querySelector(
  ".chat-find-input",
) as HTMLInputElement;
const findCount = chatTools.querySelector(".chat-find-count") as HTMLElement;
/**
 * A place that the search of the chat found: its range in a row drawn, or, in a part
 * of the chat not drawn yet, the place of its entry in the log, whose part the search
 * draws as it goes there.
 */
interface ChatHit {
  readonly range: Range | null;
  readonly entry: number;
  /** Which place of its entry it is, for one not drawn yet. */
  readonly nth: number;
}
/** The places that the search of the chat found, in their order, and the one shown. */
let found: ChatHit[] = [];
let foundAt = -1;
/**
 * The rows of the chat as the window draws them from its log: the newest first, the
 * older ones a block at a time as the user scrolls up (chat-rows.ts), from the place of
 * the first entry drawn.
 */
let chatRows: ChatRows | null = null;
let drawnFrom = 0;
/**
 * The rows that aren't drawn yet, read once the search or the sheet of the pictures
 * asks for them, in a template, where nothing of them loads or lays out.
 */
let undrawn: { rows: ChatRows; list: DocumentFragment } | null = null;
/** The rows of the chat that aren't drawn yet, the oldest first, each with data-entry. */
function undrawnRows(): HTMLElement[] {
  if (!chatRows || drawnFrom === 0) {
    return [];
  }
  if (undrawn?.rows !== chatRows) {
    const template = document.createElement("template");
    template.innerHTML = chatRows.html(0, drawnFrom, text);
    undrawn = { rows: chatRows, list: template.content };
  }
  return [...undrawn.list.children].filter(
    (row): row is HTMLElement =>
      row instanceof HTMLElement && Number(row.dataset.entry) < drawnFrom,
  );
}
/**
 * Draws the block of the chat before the rows drawn, or all blocks back to a place at
 * once, the row in view staying where it is.
 */
function drawOlder(to?: number) {
  if (!chatRows || drawnFrom === 0) {
    return;
  }
  const from = to ?? chatRows.blockStart(drawnFrom);
  // A row that no fold takes, as the first of those drawn may join a run above it.
  const anchor =
    messages.querySelector(`:scope > ${UNFOLDABLE}`) ??
    messages.lastElementChild;
  const top = anchor?.getBoundingClientRect().top ?? 0;
  messages.insertAdjacentHTML(
    "afterbegin",
    chatRows.html(from, drawnFrom, text),
  );
  drawnFrom = from;
  foldRows();
  if (anchor) {
    messages.scrollTop += anchor.getBoundingClientRect().top - top;
  }
}
/** A row of the chat that the fold of the steps leaves as it is. */
const UNFOLDABLE = ":not(.tool, .thought, .step-fold)";
/** What a row of the chat is to the fold of the steps (chat-fold.ts). */
function rowKind(row: Element): RowKind {
  if (row.classList.contains("step-fold")) {
    return "fold";
  }
  if (row.classList.contains("thought")) {
    return row.hasAttribute("data-live") ? "other" : "thought";
  }
  return row.matches('.tool[data-call][data-ok="true"]') ? "step" : "other";
}
/** Shows the steps of a run or folds them, by the row that stands before them. */
function openFold(fold: Element, open: boolean) {
  fold.querySelector("button")?.setAttribute("aria-expanded", String(open));
  for (
    let row = fold.nextElementSibling;
    row && ["step", "thought"].includes(rowKind(row));
    row = row.nextElementSibling
  ) {
    row.classList.toggle("folded", !open);
  }
}
/**
 * Folds the runs of steps of the answers that ended, each behind one row; a run that the
 * user opened stays open, and so does one that holds the focus. The rows stay in the
 * page, as the search and the results of the tools look for them there.
 */
function foldRows() {
  const rows = [...messages.children];
  const kept = new Set<Element>();
  // What the agent does now stays in sight until its answer ended.
  const end = document.body.classList.contains("thinking")
    ? rows.findLastIndex((row) => row.matches(".message.user"))
    : rows.length;
  for (const { from, to, steps } of foldsOf(rows.map(rowKind), end)) {
    const run = rows.slice(from, to + 1);
    const before = run.filter((row) => rowKind(row) === "fold");
    const inside = run.filter((row) => rowKind(row) !== "fold");
    const open =
      before.some((row) => row.querySelector('[aria-expanded="true"]')) ||
      inside.some((row) => row.contains(document.activeElement));
    let fold = before.find(
      (row) =>
        row === run[0] && (row as HTMLElement).dataset.steps === String(steps),
    );
    if (!fold) {
      const names = inside.flatMap((row) =>
        row.matches(".tool") ? [row.textContent?.trim() ?? ""] : [],
      );
      run[0]?.insertAdjacentHTML(
        "beforebegin",
        foldRowHtml(steps, names, text),
      );
      fold = run[0]?.previousElementSibling as Element;
    }
    kept.add(fold);
    for (const row of before) {
      if (row !== fold) {
        row.remove();
      }
    }
    openFold(fold, open);
  }
  for (const row of rows) {
    if (row.matches(".step-fold") && !kept.has(row)) {
      openFold(row, true);
      row.remove();
    }
  }
}
/** Folds the steps of the answers that ended, while what the user reads stays where it is. */
function foldSteps() {
  const frame = messages.getBoundingClientRect().top;
  const anchor = pinned
    ? undefined
    : [...messages.querySelectorAll(`:scope > ${UNFOLDABLE}`)].find(
        (row) => row.getBoundingClientRect().bottom > frame,
      );
  const top = anchor?.getBoundingClientRect().top ?? 0;
  foldRows();
  if (anchor) {
    messages.scrollTop += anchor.getBoundingClientRect().top - top;
  }
  keepPinned();
}
/** What follows rows drawn: the views whole, the steps of each answer, and the search. */
function drawn() {
  showWholeViews();
  markTurns();
  if (findInput.value.trim()) {
    findChat(false, false);
  }
}
/** Draws older blocks while less than a screen of the chat lies above what it shows. */
function fillChat() {
  const before = drawnFrom;
  while (drawnFrom > 0 && messages.scrollTop < messages.clientHeight) {
    drawOlder();
  }
  if (drawnFrom !== before) {
    drawn();
  }
}
/** The row of the entry at a place of the log, its part of the chat drawn first. */
function rowOfEntry(at: number): HTMLElement | null {
  if (chatRows && drawnFrom > at) {
    // The blocks back to it in one go, which the page lays out once.
    let from = drawnFrom;
    while (from > at) {
      from = chatRows.blockStart(from);
    }
    drawOlder(from);
    drawn();
  }
  return messages.querySelector<HTMLElement>(`:scope > [data-entry="${at}"]`);
}
/** What the search of the chat doesn't read: buttons, icons, fields, what is hidden, the files of a slideshow, the tempo under an animation, and the state of a turn. */
const UNFINDABLE =
  "button, svg, select, textarea, [hidden], .slide-files, .gif-tempo, .turn-state";
/**
 * The pieces of text of a row of the chat that its search reads: not those of its
 * buttons, its icons, what it hides, the tempo under an animation, or a thought that
 * is folded. One walk that passes over what it doesn't read, rather than a look up
 * from each piece.
 */
function findableText(row: Element): globalThis.Text[] {
  const pieces: globalThis.Text[] = [];
  const read = (element: Element) => {
    if (element.matches(UNFINDABLE)) {
      return;
    }
    // Of a folded thought only its summary.
    const folded =
      element.localName === "details" && !element.hasAttribute("open");
    for (let node = element.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === Node.TEXT_NODE) {
        pieces.push(node as globalThis.Text);
      } else if (
        node.nodeType === Node.ELEMENT_NODE &&
        !(folded && (node as Element).localName !== "summary")
      ) {
        read(node as Element);
      }
    }
  };
  read(row);
  return pieces;
}
/**
 * What the search read of the part of the chat not drawn yet: the text of each entry's
 * row without regard to case, from its HTML without the data of its pictures, read a
 * slice at a time once the field of the search has the focus or words, so that the
 * page stays free. That part of a chat never changes, so it is read once per chat.
 */
let chatIndex: {
  readonly rows: ChatRows;
  readonly texts: string[];
  /** The entries from here up to the rows drawn are read. */
  readFrom: number;
} | null = null;
/** How long a slice of the reading takes at most, in ms, before the page has its turn. */
const INDEX_SLICE = 8;
/** How many entries a slice reads at a time. */
const INDEX_ENTRIES = 8;
let indexing = false;
/** Whether the search has read all of the chat not drawn yet. */
function chatIndexed(): boolean {
  return (
    !chatRows ||
    drawnFrom === 0 ||
    (chatIndex?.rows === chatRows && chatIndex.readFrom === 0)
  );
}
/** Reads the entries of the chat from one place to another into its index. */
function readEntries(
  index: NonNullable<typeof chatIndex>,
  from: number,
  to: number,
) {
  const template = document.createElement("template");
  template.innerHTML = withoutPictureData(index.rows.html(from, to, text));
  for (const row of template.content.children) {
    const entry = Number((row as HTMLElement).dataset.entry);
    if (entry >= from && entry < to) {
      index.texts[entry] = foldCase(
        findableText(row)
          .map((piece) => piece.data)
          .join(""),
      );
    }
  }
}
/**
 * Reads the part of the chat not drawn yet, a slice at a time, and then finds the words
 * of the field in all of it, the place shown staying where one was.
 */
async function indexChat() {
  if (indexing || chatIndexed()) {
    return;
  }
  indexing = true;
  try {
    while (!chatIndexed()) {
      const rows = chatRows as ChatRows;
      if (chatIndex?.rows !== rows) {
        chatIndex = {
          rows,
          texts: new Array(drawnFrom).fill(""),
          readFrom: drawnFrom,
        };
      }
      const index = chatIndex;
      const started = performance.now();
      let to = Math.min(index.readFrom, drawnFrom);
      while (to > 0 && performance.now() - started < INDEX_SLICE) {
        const from = Math.max(0, to - INDEX_ENTRIES);
        readEntries(index, from, to);
        to = from;
      }
      index.readFrom = to;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    indexing = false;
  }
  if (findInput.value.trim()) {
    // Where nothing was shown yet, the newest place, drawn and shown.
    const shown = foundAt >= 0;
    findChat(!shown, !shown);
  }
}
/** The text of each row drawn that the search read, while the row stays as it was. */
let rowTexts = new WeakMap<
  Element,
  { readonly pieces: globalThis.Text[]; readonly whole: string }
>();
/** Whether the rows drawn changed since the search last read them. */
let rowsChanged = true;
/** Forgets the text of each row that changed. */
function forgetRows(records: readonly MutationRecord[]) {
  for (const record of records) {
    rowsChanged = true;
    let node: Node | null = record.target;
    while (node && node.parentNode !== messages) {
      node = node.parentNode;
    }
    if (node) {
      rowTexts.delete(node as Element);
    }
  }
}
const rowWatch = new MutationObserver(forgetRows);
let watchingRows = false;
/** Watches the rows drawn for changes while the search goes on, and only then. */
function watchRows(on: boolean) {
  if (on && !watchingRows) {
    rowTexts = new WeakMap();
    rowsChanged = true;
    rowWatch.observe(messages, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["hidden", "open", "class"],
    });
  } else if (!on && watchingRows) {
    rowWatch.disconnect();
  }
  watchingRows = on;
}
/** What the places found were found for, so that a step finds nothing again. */
let foundFor: {
  readonly words: string;
  readonly rows: ChatRows | null;
  readonly drawnFrom: number;
  readonly readFrom: number;
} | null = null;
/**
 * Finds the words of the field in the chat where it changed since: in the index of the
 * part not drawn yet, then in the rows drawn, each read once while it stays as it was.
 * Whether the places found changed.
 */
function searchChat(): boolean {
  forgetRows(rowWatch.takeRecords());
  const query = findInput.value;
  const words = searchWords(query);
  const index = chatIndex?.rows === chatRows ? chatIndex : null;
  const readFrom = index ? index.readFrom : -1;
  if (
    !rowsChanged &&
    foundFor?.words === words &&
    foundFor.rows === chatRows &&
    foundFor.drawnFrom === drawnFrom &&
    foundFor.readFrom === readFrom
  ) {
    return false;
  }
  const hits: ChatHit[] = [];
  if (words) {
    // The part of the chat not drawn yet, as far as it was read, then the rows drawn.
    for (let entry = 0; index && entry < drawnFrom; entry += 1) {
      const count = countIn(index.texts[entry] ?? "", words);
      for (let nth = 0; nth < count; nth += 1) {
        hits.push({ range: null, entry, nth });
      }
    }
    for (const row of messages.children) {
      let read = rowTexts.get(row);
      if (!read) {
        const pieces = findableText(row);
        read = {
          pieces,
          whole: foldCase(pieces.map((piece) => piece.data).join("")),
        };
        rowTexts.set(row, read);
      }
      if (!read.whole.includes(words)) {
        continue;
      }
      const { pieces } = read;
      for (const place of findIn(
        pieces.map((piece) => piece.data),
        query,
        read.whole,
      )) {
        const range = document.createRange();
        range.setStart(
          pieces[place.start.part] as globalThis.Text,
          place.start.offset,
        );
        range.setEnd(
          pieces[place.end.part] as globalThis.Text,
          place.end.offset,
        );
        hits.push({ range, entry: -1, nth: 0 });
      }
    }
  }
  found = hits;
  rowsChanged = false;
  foundFor = { words, rows: chatRows, drawnFrom, readFrom };
  CSS.highlights.set(
    "chat-find",
    new Highlight(...hits.flatMap((hit) => (hit.range ? [hit.range] : []))),
  );
  return true;
}
/** Whether two places found are the same place. */
function sameHit(one: ChatHit, other: ChatHit): boolean {
  return one.range && other.range
    ? one.range.startContainer === other.range.startContainer &&
        one.range.startOffset === other.range.startOffset
    : !one.range &&
        !other.range &&
        one.entry === other.entry &&
        one.nth === other.nth;
}
/**
 * Finds the words of the field in the chat, where the chat changed since: from the
 * newest place, or the one shown before, else near it.
 */
function findChat(fromNewest: boolean, scroll = true) {
  const searching = findInput.value.trim() !== "";
  watchRows(searching);
  if (searching) {
    void indexChat();
  }
  const was = found[foundAt];
  const changed = searchChat();
  const same =
    changed && was ? found.findIndex((hit) => sameHit(hit, was)) : -1;
  foundAt =
    found.length === 0
      ? -1
      : fromNewest
        ? found.length - 1
        : same >= 0
          ? same
          : Math.min(Math.max(foundAt, 0), found.length - 1);
  showFound(scroll);
}
/**
 * Marks the place shown now and scrolls the chat to it, and says which it is: a place
 * in a part of the chat not drawn yet draws it first.
 */
function showFound(scroll = true) {
  const now = found[foundAt];
  if (now && !now.range && scroll) {
    const at = foundAt;
    rowOfEntry(now.entry);
    foundAt = at;
    findChat(false);
    return;
  }
  if (now?.range) {
    CSS.highlights.set("chat-find-now", new Highlight(now.range));
    if (scroll) {
      showFolded(now.range.startContainer);
      const box = now.range.getBoundingClientRect();
      const frame = messages.getBoundingClientRect();
      messages.scrollTop += box.top - frame.top - messages.clientHeight / 2;
    }
  } else {
    CSS.highlights.delete("chat-find-now");
  }
  // While the part not drawn yet is still being read, what it found so far, or … .
  findCount.textContent = !findInput.value.trim()
    ? ""
    : found.length === 0 && !chatIndexed()
      ? "…"
      : foundText(foundAt, found.length, text);
}
/** Opens the run of steps that a place of the chat is folded in. */
function showFolded(place: Node) {
  let row = place.parentElement;
  while (row && row.parentElement !== messages) {
    row = row.parentElement;
  }
  if (!row?.classList.contains("folded")) {
    return;
  }
  let fold: Element | null = row;
  while (fold && !fold.classList.contains("step-fold")) {
    fold = fold.previousElementSibling;
  }
  if (fold) {
    openFold(fold, true);
  }
}
/** Goes to the place before, -1, or after, 1, round at the ends. */
function stepFound(step: number) {
  // Found anew only where the chat changed; shown once, at the place it goes to.
  findChat(false, false);
  if (found.length > 0) {
    foundAt = (foundAt + step + found.length) % found.length;
    showFound();
  }
}
/** Ends the search: the field empty, nothing marked. */
function endFind() {
  findInput.value = "";
  found = [];
  foundAt = -1;
  foundFor = null;
  watchRows(false);
  CSS.highlights.delete("chat-find");
  CSS.highlights.delete("chat-find-now");
  findCount.textContent = "";
}
/** Shows the chat with the field of its search, its words selected to type over. */
function openChatFind() {
  showPanel("chat");
  findInput.focus();
  findInput.select();
}
findInput.addEventListener("input", () => findChat(true));
// The part of the chat not drawn yet is read once the search may need it.
findInput.addEventListener("focus", () => void indexChat());
findInput.addEventListener("keydown", (event) => {
  if (
    event.key === "Enter" ||
    event.key === "ArrowUp" ||
    event.key === "ArrowDown"
  ) {
    event.preventDefault();
    stepFound(
      event.key === "ArrowDown" || (event.key === "Enter" && event.shiftKey)
        ? 1
        : -1,
    );
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    endFind();
    findInput.blur();
  }
});
chatTools.addEventListener("click", (event) => {
  const target = event.target as Element;
  const step = target.closest<HTMLElement>("[data-find]");
  if (step) {
    stepFound(Number(step.dataset.find));
  } else if (target.closest(".chat-media-open")) {
    openMediaSheet();
  }
});

// The pictures and PDFs that the chat made, in a sheet of their own, the newest first:
// a picture large on a click, with the others beside it, to download or to show in
// the chat; a PDF opens in the program of the system; each downloads from its tile.
const mediaSheet = document.querySelector("#media-sheet") as HTMLDialogElement;
const mediaBody = mediaSheet.querySelector(".media-body") as HTMLElement;
/** A picture or a file of the chat, with its row in the chat and its place in a slideshow. */
interface ChatMediaRow {
  readonly item: ChatMedia;
  readonly row: HTMLElement;
  readonly slide: number;
}
let media: ChatMediaRow[] = [];
/** The picture that the sheet shows large, by its place among the pictures; null for all. */
let mediaShown: number | null = null;
/**
 * The pictures and files of the whole chat, the newest row first, its pictures in their
 * order: those of the part not drawn yet from its log, whose row is drawn as one is
 * shown in the chat.
 */
function chatMedia(): ChatMediaRow[] {
  const kinds = ".slideshow, .message.download, .message.views";
  const rows = [
    ...undrawnRows().filter((row) => row.matches(kinds)),
    ...messages.querySelectorAll<HTMLElement>(
      ":scope > .slideshow, :scope > .message.download, :scope > .message.views",
    ),
  ].reverse();
  return rows.flatMap((row): ChatMediaRow[] => {
    if (row.classList.contains("views")) {
      return [...row.querySelectorAll<HTMLImageElement>("img.view")].map(
        (view, slide) => ({
          item: {
            kind: "picture",
            file: view.dataset.path ?? "",
            src: view.src,
          },
          row,
          slide,
        }),
      );
    }
    if (row.classList.contains("slideshow")) {
      return [
        ...row.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
      ].map((file, slide) => ({
        item: {
          kind: "picture",
          file: file.dataset.path ?? "",
          src: file.dataset.url ?? "",
        },
        row,
        slide,
      }));
    }
    const save = row.querySelector<HTMLElement>(".download-save");
    const made = Number(row.dataset.made);
    return [
      {
        item: {
          kind: "file",
          file: save?.dataset.file ?? "",
          name: save?.dataset.name ?? "",
          size: Number(row.dataset.size) || 0,
          made: row.dataset.made && Number.isFinite(made) ? made : null,
        },
        row,
        slide: 0,
      },
    ];
  });
}
/**
 * A view of the 3D model large in the sheet of the pictures, by a click or Enter on it,
 * or on the canvas that plays it at the tempo of its bar (gif-tempo/index.ts).
 */
function openView(event: Event) {
  const view = (event.target as Element).closest<HTMLElement>(".view");
  if (!view) {
    return;
  }
  if (event instanceof KeyboardEvent && event.key !== "Enter") {
    return;
  }
  event.preventDefault();
  openMediaSheet();
  const at = mediaPictures().findIndex(
    (each) =>
      each.item.kind === "picture" && each.item.file === view.dataset.path,
  );
  if (at >= 0) {
    showMediaPicture(at);
  }
}
// A link of an answer, in the chat or in the notes of a release, opens in the browser of
// the system once the user has seen where it leads: its address can come from a page that
// others wrote, and can carry what the chat knows.
document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>(
    "a.web-link",
  );
  if (!link) {
    return;
  }
  event.preventDefault();
  const site = webLink(link.href)?.site ?? "";
  void askPage(
    text("chat.link.ask", { site }),
    link.href,
    text("chat.link.open"),
  ).then((open) => open && window.app.openLink(link.href));
});
messages.addEventListener("click", openView);
messages.addEventListener("keydown", openView);
// The 3D model to turn, from its entry in the chat, the button under a view or the
// command: docs/mcp.md. Its code comes as a chunk of its own the first time it opens,
// and the view follows the design while it stays open.
const modelSheet = document.querySelector("#model-sheet") as HTMLDialogElement;
const modelStage = modelSheet.querySelector(".model3d-stage") as HTMLElement;
const modelControls = modelSheet.querySelector(
  ".model3d-controls",
) as HTMLElement;
let modelView: ModelView | null = null;
/** Counts the openings, so that a slow one that the user closed meanwhile shows nothing. */
let modelOpening = 0;
let modelTimer: ReturnType<typeof setTimeout> | undefined;
// The model as the 3D view holds it, which the main process changes by the parts that
// changed after each edit; let go as the view closes.
const modelRead = modelReader((held) => window.app.model3d(held));
async function openModelSheet(title: string, flyIn = false) {
  modelOpening += 1;
  const mine = modelOpening;
  (modelSheet.querySelector("#model-title") as HTMLElement).textContent =
    title || text("model3d.title");
  modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.loading"))}</p>`;
  if (!modelSheet.open) {
    modelSheet.showModal();
  }
  try {
    const [viewer, model] = await Promise.all([
      import("./model3d/index.ts"),
      modelRead.read(),
    ]);
    if (mine !== modelOpening || !modelSheet.open) {
      return;
    }
    modelView?.dispose();
    modelView = viewer.mountModel(modelStage, modelControls, model, {
      text,
      locale,
      touch: false,
      most: WINDOW_PIXELS,
      assemble: () => void assembleIn3d(),
      // The meshes of the parts made off the page, as dist/renderer/mesher.js.
      worker: () => new Worker("mesher.js") as unknown as MeshWorker,
      // Each picture on a face from the window's own drawing, not through the model.
      pictureSource: (layer) => {
        const picture = current?.objects[layer.id];
        return picture?.kind === "image" ? picture.src : null;
      },
    });
    // Parts just assembled come together from apart, as the user watches.
    if (flyIn) {
      modelView.flyIn();
    }
  } catch (error) {
    if (mine === modelOpening) {
      modelControls.innerHTML = `<p class="model3d-note">${escapeHtml(text("model3d.failed", { reason: error instanceof Error ? error.message : String(error) }))}</p>`;
    }
  }
}
modelSheet.addEventListener("close", () => {
  modelOpening += 1;
  clearTimeout(modelTimer);
  modelView?.dispose();
  modelView = null;
  modelRead.forget();
  modelStage.replaceChildren();
});
messages.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    ".model3d-open",
  );
  if (button) {
    void openModelSheet(button.dataset.title ?? "");
  }
});
// A product picture of the model from where the view looks now, for a shop or
// Instagram, as render_product makes it, on a card of the chat: docs/mcp.md.
const productForm = modelSheet.querySelector(
  ".model3d-product",
) as HTMLFormElement;
const productStatus = productForm.querySelector(
  ".model3d-product-status",
) as HTMLElement;
/** Whether the command waits for its picture, which then says how far it is. */
let productWaiting = false;
(
  modelSheet.querySelector(".model3d-product-open") as HTMLButtonElement
).addEventListener("click", () => {
  productForm.hidden = !productForm.hidden;
});
productForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (productWaiting) {
    return;
  }
  const asked = new FormData(productForm);
  const [motion, kind] = String(asked.get("motion")).split(":");
  const background = String(asked.get("background"));
  const state = (
    modelStage as HTMLElement & { model3d?: ModelProbe }
  ).model3d?.state();
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  // A video as Instagram takes it where the window records one, else as WebM.
  const format =
    kind === "video"
      ? MediaRecorder.isTypeSupported("video/mp4;codecs=avc1")
        ? "mp4"
        : "webm"
      : kind === "gif"
        ? "gif"
        : background === "transparent"
          ? "png"
          : "jpeg";
  const title =
    (modelSheet.querySelector("#model-title") as HTMLElement).textContent ||
    text("model3d.productTitle");
  productWaiting = true;
  productStatus.textContent = text("model3d.productMaking");
  void window.app
    .productPicture({
      title,
      motion,
      format,
      background,
      shape: String(asked.get("shape")),
      ...(state
        ? {
            turn: ((((-degrees(state.yaw) + 180) % 360) + 360) % 360) - 180,
            tilt: Math.min(90, Math.max(-30, degrees(state.pitch))),
          }
        : {}),
    })
    .then(
      (made) => {
        productStatus.textContent =
          "error" in made
            ? made.error
            : text("model3d.productMade", { name: made.name });
      },
      (error: unknown) => {
        productStatus.textContent =
          error instanceof Error ? error.message : String(error);
      },
    )
    .finally(() => {
      productWaiting = false;
    });
});
// The view follows the design as the user or the agent changes it, once it settles.
window.app.onDocumentChanged(() => {
  if (!modelView) {
    return;
  }
  clearTimeout(modelTimer);
  modelTimer = setTimeout(() => {
    void modelRead.read().then((model) => modelView?.update(model));
  }, 150);
});
// The crystal in 3D: the block of glass and the points that the laser makes inside it,
// with its sizes to measure, which the user turns and which follows each change, as
// show_crystal opens it: docs/xtool-devices.md.
const crystalSheet = document.querySelector(
  "#crystal-sheet",
) as HTMLDialogElement;
const crystalStage = crystalSheet.querySelector(
  ".crystal3d-stage",
) as HTMLElement;
const crystalControls = crystalSheet.querySelector(
  ".crystal3d-controls",
) as HTMLElement;
let crystalView: CrystalView | null = null;
let crystalOpening = 0;
let crystalTimer: ReturnType<typeof setTimeout> | undefined;
async function openCrystalSheet(view: ViewName = "angle") {
  crystalOpening += 1;
  const mine = crystalOpening;
  if (crystalView) {
    crystalView.look(view);
  } else {
    crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.loading"))}</p>`;
  }
  if (!crystalSheet.open) {
    crystalSheet.showModal();
  }
  try {
    const [viewer, scene] = await Promise.all([
      import("./crystal3d/index.ts"),
      window.app.crystalScene(),
    ]);
    if (mine !== crystalOpening || !crystalSheet.open) {
      return;
    }
    if (!scene) {
      crystalView?.dispose();
      crystalView = null;
      crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.none"))}</p>`;
      return;
    }
    if (crystalView) {
      crystalView.update(scene);
      return;
    }
    crystalView = viewer.mountCrystal(crystalStage, crystalControls, scene, {
      text,
      locale,
      exportFile: () => window.app.exportCrystal(),
    });
    crystalView.look(view);
  } catch (error) {
    if (mine === crystalOpening) {
      crystalControls.innerHTML = `<p class="crystal3d-note">${escapeHtml(text("crystal.failed", { reason: error instanceof Error ? error.message : String(error) }))}</p>`;
    }
  }
}
crystalSheet.addEventListener("close", () => {
  crystalOpening += 1;
  clearTimeout(crystalTimer);
  crystalView?.dispose();
  crystalView = null;
  crystalStage.replaceChildren();
});
window.app.onCrystalShown((view) => {
  void openCrystalSheet(view as ViewName);
});
window.app.onDocumentChanged(() => {
  if (!crystalSheet.open) {
    return;
  }
  clearTimeout(crystalTimer);
  crystalTimer = setTimeout(() => {
    const mine = crystalOpening;
    void window.app.crystalScene().then((scene) => {
      if (mine === crystalOpening && scene) {
        crystalView?.update(scene);
      }
    });
  }, 300);
});
/**
 * The views of the 3D model in the chat whole, as their files are: the chat keeps a small
 * still of each, where an animation moves.
 */
function showWholeViews() {
  for (const view of messages.querySelectorAll<HTMLImageElement>(
    "img.view[data-path]:not([data-whole])",
  )) {
    view.dataset.whole = "";
    void window.app.chatPicture(view.dataset.path ?? "").then((whole) => {
      if (whole) {
        view.src = whole;
      }
    });
  }
}
// An animation plays at the tempo of the slider under it, in the chat and large in the
// sheet of the pictures, one tempo for both; docs/mcp.md.
const gifTexts = { text: () => text, locale: () => locale };
gifTempo(
  messages,
  { pictures: "img.view", key: (view) => view.dataset.path },
  gifTexts,
);
gifTempo(
  mediaBody,
  {
    pictures: "img.media-big",
    key: () => {
      const shown =
        mediaShown === null ? undefined : mediaPictures()[mediaShown]?.item;
      return shown?.kind === "picture" && shown.file ? shown.file : undefined;
    },
    bar: (bar, canvas) => canvas.closest(".media-stage")?.after(bar),
  },
  gifTexts,
);
/** Opens the sheet with each picture and PDF of the chat as it is now. */
function openMediaSheet() {
  media = chatMedia();
  showMediaGrid();
  if (!mediaSheet.open) {
    mediaSheet.showModal();
  }
}
/** Shows all of them; back from one large, with the focus on its tile. */
function showMediaGrid() {
  const was = mediaShown === null ? undefined : mediaPictures()[mediaShown];
  mediaShown = null;
  mediaBody.innerHTML = mediaHtml(
    media.map((each) => each.item),
    text,
  );
  if (was) {
    mediaBody
      .querySelector<HTMLElement>(
        `[data-media="${media.indexOf(was)}"] .media-view`,
      )
      ?.focus();
  }
}
const mediaPictures = () =>
  media.filter((each) => each.item.kind === "picture");
/** Shows a picture large, at once as the chat has it, then whole as its file is. */
function showMediaPicture(at: number) {
  const pictures = mediaPictures();
  const shown = pictures[at]?.item;
  if (shown?.kind !== "picture") {
    return;
  }
  mediaShown = at;
  // The focus stays in the sheet, for its keys: on the arrow that was clicked, else
  // on Download.
  const step =
    document.activeElement instanceof HTMLElement
      ? document.activeElement.dataset.mediaStep
      : undefined;
  mediaBody.innerHTML = mediaViewHtml(shown.src, at, pictures.length, text);
  mediaBody
    .querySelector<HTMLElement>(
      step ? `[data-media-step="${step}"]` : '[data-media-act="download"]',
    )
    ?.focus();
  if (shown.file) {
    void window.app.chatPicture(shown.file).then((whole) => {
      const big = mediaBody.querySelector<HTMLImageElement>(".media-big");
      if (whole && big && mediaShown === at) {
        big.src = whole;
      }
    });
  }
}
/** Saves a picture or a file of the chat where the user chooses, from its button. */
function downloadMedia(button: HTMLButtonElement, item: ChatMedia) {
  return item.kind === "picture"
    ? downloadFrom(button, {
        file: item.file,
        url: item.src,
        name: pictureName(item.file, text),
      })
    : downloadFrom(button, { file: item.file, name: item.name });
}
/** Shows a picture of the sheet where it is in the chat, marked for a moment. */
function findMedia(entry: ChatMediaRow) {
  mediaSheet.close();
  showPanel("chat");
  const { slide } = entry;
  // A row of a part of the chat not drawn yet: that part drawn, and its row there.
  const row = entry.row.isConnected
    ? entry.row
    : rowOfEntry(Number(entry.row.dataset.entry));
  if (!row) {
    return;
  }
  // A slideshow folded to the picture chosen keeps it; one open shows this one.
  if (
    row.classList.contains("slideshow") &&
    (row.dataset.chosen === undefined || row.classList.contains("open"))
  ) {
    showSlide(row, slide);
  }
  row.scrollIntoView({ block: "center" });
  row.classList.remove("media-found");
  void row.offsetWidth;
  row.classList.add("media-found");
  setTimeout(() => row.classList.remove("media-found"), 1700);
}
function stepMedia(step: number) {
  const count = mediaPictures().length;
  if (mediaShown !== null && count > 0) {
    showMediaPicture((mediaShown + step + count) % count);
  }
}
mediaBody.addEventListener("click", (event) => {
  const target = event.target as Element;
  const download = target.closest<HTMLButtonElement>("[data-media-download]");
  if (download) {
    const entry = media[Number(download.dataset.mediaDownload)];
    if (entry) {
      void downloadMedia(download, entry.item);
    }
    return;
  }
  const view = target.closest<HTMLButtonElement>(".media-view");
  if (view) {
    const entry =
      media[Number(view.closest<HTMLElement>("[data-media]")?.dataset.media)];
    if (entry?.item.kind === "picture") {
      showMediaPicture(mediaPictures().indexOf(entry));
    } else if (entry && isPdf(entry.item.name)) {
      void window.app.openFile(entry.item.file);
    } else if (entry) {
      void downloadMedia(view, entry.item);
    }
    return;
  }
  const step = target.closest<HTMLElement>("[data-media-step]");
  if (step) {
    stepMedia(Number(step.dataset.mediaStep));
    return;
  }
  const act = target.closest<HTMLButtonElement>("[data-media-act]");
  const shown = mediaShown === null ? undefined : mediaPictures()[mediaShown];
  if (act?.dataset.mediaAct === "all") {
    showMediaGrid();
  } else if (act?.dataset.mediaAct === "download" && shown) {
    void downloadMedia(act, shown.item);
  } else if (act?.dataset.mediaAct === "find" && shown) {
    findMedia(shown);
  } else if (
    act?.dataset.mediaAct === "draw" &&
    shown?.item.kind === "picture"
  ) {
    // Draw on It: the pad over this picture, of an animation the frame shown now.
    const { file } = shown.item;
    void stillOf(file).then((still) => {
      mediaSheet.close();
      void openSketch({ file, still });
    });
  }
});
// The keys of the sheet stay in it: the arrows show the picture before or after, and
// Escape goes back to all of them before it closes the sheet.
mediaSheet.addEventListener("keydown", (event) => {
  if (mediaShown !== null && event.key === "ArrowLeft") {
    stepMedia(-1);
  } else if (mediaShown !== null && event.key === "ArrowRight") {
    stepMedia(1);
  } else if (mediaShown !== null && event.key === "Escape") {
    event.preventDefault();
    showMediaGrid();
  }
  if (!(event.ctrlKey || event.metaKey)) {
    event.stopPropagation();
  }
});

// Escape while a picture is shown goes back to all of them also when the focus has
// left the sheet, as it does while its Download button is disabled.
mediaSheet.addEventListener("cancel", (event) => {
  if (mediaShown !== null) {
    event.preventDefault();
    showMediaGrid();
  }
});

// The agent starts for the next message as the user starts to write it: Claude Code
// takes seconds to start and to list the tools, which the message then needn't wait
// for. The main process starts it only where none that fits waits, and no turn runs;
// typing asks again now and then, as after the stop button, where the field kept focus.
const WARM_AGAIN = 5_000;
let warmed = Number.NEGATIVE_INFINITY;
function warmChat(): void {
  warmed = performance.now();
  window.app.warmChat(filesOf(pending).length > 0);
}
input.addEventListener("focus", warmChat);
input.addEventListener("input", () => {
  if (performance.now() - warmed >= WARM_AGAIN) {
    warmChat();
  }
});

// Enter sends, Shift+Enter starts a new line; Enter that finishes a composed character
// of an input method only finishes it.
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    composer.requestSubmit();
  }
});
const fileInput = composer.querySelector(
  'input[name="files"]',
) as HTMLInputElement;
const pendingList = composer.querySelector(".pending-files") as HTMLElement;
// What the user writes while the agent works, which waits over the field until the
// agent reads it at its next step.
const steerList = document.querySelector(".steers") as HTMLUListElement;
const chatPanel = document.querySelector("#panel-chat") as HTMLElement;
/** The files and the objects of the document that wait to go with the next message. */
type Pending =
  | { readonly file: File; thumb?: string; readonly sketch?: SketchNote }
  | { readonly object: ObjectReference };
let pending: Pending[] = [];
const filesOf = (items: readonly Pending[]) =>
  items.flatMap((item) => ("file" in item ? [item.file] : []));
/** The chip of a waiting item: an object by its name now, as it may have been renamed. */
function chipOf(item: Pending): ChatChip {
  if ("file" in item) {
    return { name: item.file.name, thumb: item.thumb };
  }
  return {
    name: referenceOf(item.object.id)?.name ?? item.object.name,
    kind: item.object.kind,
  };
}
function showPending() {
  pendingList.innerHTML = pendingFilesHtml(pending.map(chipOf), text);
}
/** What a reference names now: an object or a group of the document by its id, or nothing where it is gone. */
function referenceOf(id: string): ObjectReference | null {
  const object = current?.objects[id];
  if (object) {
    return { id, name: object.name, kind: object.kind };
  }
  const group = current?.groups?.[id];
  return group ? { id, name: group.name, kind: "group" } : null;
}
/** Objects or groups of the document for the next message, each once, and the chat to write it in. */
function refer(ids: readonly string[]) {
  for (const id of ids) {
    const reference = referenceOf(id);
    if (
      reference &&
      !pending.some((item) => "object" in item && item.object.id === id)
    ) {
      pending.push({ object: reference });
    }
  }
  showPending();
  showPanel("chat");
  input.focus();
}
/** A small preview of a picture, as a PNG in a data URL, 40 pixels at most; none for another file. */
async function thumbnailOf(file: File): Promise<string | undefined> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
    return undefined;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = 40 / Math.max(bitmap.width, bitmap.height, 1);
    const shown = document.createElement("canvas");
    shown.width = Math.max(1, Math.round(bitmap.width * scale));
    shown.height = Math.max(1, Math.round(bitmap.height * scale));
    shown.getContext("2d")?.drawImage(bitmap, 0, 0, shown.width, shown.height);
    bitmap.close();
    return shown.toDataURL("image/png");
  } catch {
    // A picture that the page can't read goes with its paperclip.
    return undefined;
  }
}
/**
 * Files for the next message, a sketch with its note; those that can't go say so in
 * one line of the chat, with why, however many there were.
 */
function addFiles(files: Iterable<File>, sketch?: SketchNote) {
  const chosen = [...files];
  const waiting = filesOf(pending);
  const { taken, left } = admitted(chosen, {
    count: waiting.length,
    bytes: waiting.reduce((sum, file) => sum + file.size, 0),
  });
  for (const at of taken) {
    const file = chosen[at] as File;
    const item: Pending = sketch ? { file, sketch } : { file };
    pending.push(item);
    void thumbnailOf(file).then((thumb) => {
      if (thumb) {
        item.thumb = thumb;
        showPending();
      }
    });
  }
  const why = leftOutLine(left, text);
  if (why) {
    // An error always has its line in the chat.
    show(chatEventHtml({ type: "error", message: why }, text) as string);
  }
  showPending();
}
(composer.querySelector(".attach") as HTMLElement).addEventListener(
  "click",
  () => fileInput.click(),
);
fileInput.addEventListener("change", () => {
  addFiles(fileInput.files ?? []);
  fileInput.value = "";
});
pendingList.addEventListener("click", (event) => {
  const remove = (event.target as Element).closest<HTMLElement>(
    "[data-remove]",
  );
  if (remove) {
    pending.splice(Number(remove.dataset.remove), 1);
    showPending();
    input.focus();
  }
});
// The sketch of the chat: a pad over the free part of the canvas, faint, or on blank
// paper, whose picture goes with the next message as a file, with where it lies in mm.
const sketchSheet = document.querySelector(
  "#sketch-sheet",
) as HTMLDialogElement;
const sketchForm = sketchSheet.querySelector("form") as HTMLFormElement;
let sketchPad: SketchPad | null = null;
/** The part of the artboard that the free part of the canvas shows now; null without a drawing. */
function sketchFrameNow(): SketchFrame | null {
  if (!(current && view)) {
    return null;
  }
  const free = insets();
  return shownFrame(view, {
    left: free.left,
    top: free.top,
    right: canvas.width - free.right,
    bottom: canvas.height - free.bottom,
  });
}
/** The view of the canvas drawn onto a pad of a size, light; null where it can't be drawn. */
async function sketchBackground(
  frame: SketchFrame,
  size: { width: number; height: number },
): Promise<ImageBitmap | null> {
  if (!current) {
    return null;
  }
  const bytes = rasterizeView(
    kit,
    current,
    padView(frame, size.width),
    size.width,
    size.height,
    platesOf(current),
  );
  if (typeof bytes === "string") {
    return null;
  }
  try {
    return await createImageBitmap(
      new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" }),
    );
  } catch {
    // A pad that can't show the drawing behind it has blank paper.
    return null;
  }
}
/** The paper as large as the window leaves room for, as wide and high as a frame. */
function sketchSize(frame: { width: number; height: number }) {
  return padSize(frame, {
    width: Math.max(240, Math.min(960, innerWidth - 96)),
    height: Math.max(180, Math.min(620, innerHeight - 230)),
  });
}
/** A picture of the chat that the pad may show behind the strokes: its file, and its address as the chat shows it. */
interface SketchShown {
  readonly file: string;
  readonly src: string;
}
/** The pictures of the chat that the list of the pad offers, by their place in it. */
let sketchPictures: SketchShown[] = [];
/** The most pictures of the chat that the list of the pad offers, the newest. */
const SKETCH_PICTURES = 8;
/** The frame of an animation as it showed when the pad was opened on it, with its number. */
interface SketchStill {
  readonly file: string;
  readonly bitmap: ImageBitmap;
  readonly at: number;
  readonly of: number;
}
let sketchStill: SketchStill | null = null;
/** A picture by its address, loaded; null where the page can't read it. */
async function sketchImage(src: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}
/**
 * The frame that an animation of the chat shows now, copied with its number: large in
 * the sheet of the pictures, else in the chat; null where none plays.
 */
async function stillOf(file: string): Promise<SketchStill | null> {
  const big =
    mediaSheet.open && mediaShownFile() === file
      ? mediaBody.querySelector<HTMLImageElement>("img.media-big")
      : null;
  const inChat = [
    ...messages.querySelectorAll<HTMLImageElement>("img.view[data-path]"),
  ]
    .filter((view) => view.dataset.path === file)
    .at(-1);
  for (const picture of [big, inChat]) {
    const still = picture ? shownStill(picture) : null;
    if (still) {
      try {
        const bitmap = await createImageBitmap(still.canvas);
        return { file, bitmap, at: still.at, of: still.of };
      } catch {
        return null;
      }
    }
  }
  return null;
}
/** The file of the picture that the sheet of the pictures shows large; "" for none. */
function mediaShownFile(): string {
  const shown =
    mediaShown === null ? undefined : mediaPictures()[mediaShown]?.item;
  return shown?.kind === "picture" ? shown.file : "";
}
/**
 * What the pad shows behind the strokes for a choice of its list, as large as the
 * window leaves room for: what the canvas shows, a plate, the photo of the bed, or a
 * picture of the chat, whole, of an animation the frame that it showed; null where it
 * can't be shown.
 */
async function sketchGround(value: string): Promise<PadGround | null> {
  if (value.startsWith("picture:")) {
    const shown = sketchPictures[Number(value.slice("picture:".length))];
    if (!shown) {
      return null;
    }
    const still =
      sketchStill?.file === shown.file
        ? sketchStill
        : await stillOf(shown.file);
    let background: CanvasImageSource | null = still?.bitmap ?? null;
    let frames = still ? { at: still.at, of: still.of } : null;
    let size = still
      ? { width: still.bitmap.width, height: still.bitmap.height }
      : null;
    if (!background) {
      const whole =
        (shown.file ? await window.app.chatPicture(shown.file) : null) ??
        shown.src;
      const image = await sketchImage(whole);
      const bytes = image ? gifDataBytes(whole) : null;
      const count = bytes ? (parseGif(bytes)?.frames.length ?? 0) : 0;
      background = image;
      frames = count > 1 ? { at: 1, of: count } : null;
      size = image
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : null;
    }
    return background && size
      ? {
          ...sketchSize(size),
          background,
          frame: null,
          picture: {
            path: shown.file,
            ...(frames ? { still: frames } : {}),
          },
          label: text("sketch.picture"),
        }
      : null;
  }
  if (value === "bed") {
    const photo = current ? canvasBed(current)?.photo : undefined;
    const image = photo ? await sketchImage(photo.src) : null;
    if (!(current && photo && image)) {
      return null;
    }
    const frame = {
      x: photo.x,
      y: photo.y,
      width: photo.width,
      height: photo.height,
    };
    return {
      ...sketchSize(frame),
      background: image,
      frame,
      picture: { bed: true },
      ...(platesOf(current) > 1 ? { plate: bedPlate(current) } : {}),
      label: text("sketch.bed"),
    };
  }
  const plate = value === "view" ? undefined : Number(value);
  const frame =
    plate === undefined
      ? sketchFrameNow()
      : current
        ? plateBox(current, plate)
        : null;
  const size = sketchSize(frame ?? { width: 4, height: 3 });
  const background = frame ? await sketchBackground(frame, size) : null;
  return {
    ...size,
    background,
    frame: background ? frame : null,
    ...(plate === undefined ? {} : { plate }),
    label: text("sketch.drawing"),
  };
}
/**
 * Opens the pad: over what the canvas shows, faint, or over a picture of the chat that
 * Draw on It chose, with the frame of an animation as it showed. Its list offers what
 * the canvas shows, each plate of several, the photo of the bed, and the newest
 * pictures of the chat.
 */
async function openSketch(start?: { file: string; still: SketchStill | null }) {
  sketchStill = start?.still ?? null;
  const all = chatMedia().flatMap(({ item }) =>
    item.kind === "picture" ? [{ file: item.file, src: item.src }] : [],
  );
  sketchPictures = all.slice(0, SKETCH_PICTURES);
  const opened = start
    ? all.find((picture) => picture.file === start.file)
    : undefined;
  if (opened && !sketchPictures.includes(opened)) {
    sketchPictures.push(opened);
  }
  const place = opened ? `picture:${sketchPictures.indexOf(opened)}` : "view";
  const ground =
    (await sketchGround(place)) ?? ((await sketchGround("view")) as PadGround);
  const plates = current ? platesOf(current) : 1;
  const places: SketchPlace[] = [
    { value: "view", label: text("sketch.view") },
    ...(plates > 1
      ? Array.from({ length: plates }, (_, at) => ({
          value: String(at),
          label: plateTitle(text, at, current?.plateNames?.[at]),
        }))
      : []),
    ...(current && canvasBed(current)?.photo
      ? [{ value: "bed", label: text("sketch.bed") }]
      : []),
    ...sketchPictures.map((_, at) => ({
      value: `picture:${at}`,
      label: text("sketch.pictureNumber", { number: at + 1 }),
      group: text("sketch.pictures"),
    })),
  ];
  sketchForm.innerHTML = sketchSheetHtml(text, {
    drawing: ground.background !== null,
    places,
    place: ground.picture && "path" in ground.picture ? place : "view",
    ...(ground.label ? { ground: ground.label } : {}),
  });
  const add = sketchForm.querySelector(
    '[data-sketch="send"]',
  ) as HTMLButtonElement;
  sketchPad?.close();
  sketchPad = openPad(sketchForm, {
    ...ground,
    changed: (empty) => {
      add.disabled = empty;
    },
    write: canvasFile,
  });
  sketchSheet.showModal();
}
// Another part of the drawing or another picture behind the sketch: its strokes stay
// where they are on the paper, which takes the shape of the part.
sketchForm.addEventListener("change", async (event) => {
  const select = (event.target as Element).closest<HTMLSelectElement>(
    "[data-sketch-place]",
  );
  if (!(select && sketchPad)) {
    return;
  }
  const pad = sketchPad;
  const ground = await sketchGround(select.value);
  if (ground && pad === sketchPad) {
    pad.setGround(ground);
  }
});
(composer.querySelector(".sketch") as HTMLElement).addEventListener(
  "click",
  () => void openSketch(),
);
/**
 * Closes the pad, whose keys are its own while it is open, then its sheet: at once, as
 * the sheet tells of its close only a moment later, and a key pressed in that moment,
 * such as Enter in the field, belongs to the page again.
 */
function closeSketch() {
  sketchPad?.close();
  sketchPad = null;
  sketchSheet.close();
}
sketchForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-sketch="cancel"]')) {
    closeSketch();
  }
});
// Add to Chat: the sketch waits as a chip for the message, which the user writes.
sketchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void sketchPad?.picture().then((made) => {
    if (!made) {
      return;
    }
    closeSketch();
    addFiles(
      [
        new File(
          [made.data as Uint8Array<ArrayBuffer>],
          `${text("sketch.file")}.png`,
          { type: "image/png" },
        ),
      ],
      made.note,
    );
    showPanel("chat");
    input.focus();
  });
});
sketchSheet.addEventListener("close", () => {
  sketchPad?.close();
  sketchPad = null;
});
// "Change only this" under a chosen picture of the chat: the user marks the spot and
// says what changes there; a job of the picture model remakes that spot alone, and the
// rest of the picture stays exactly as it was.
const regionSheet = document.querySelector(
  "#region-sheet",
) as HTMLDialogElement;
const regionForm = regionSheet.querySelector("form") as HTMLFormElement;
let regionPad: RegionPad | null = null;
let regionFile = "";
async function openRegion(file: string, url: string) {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return;
  }
  regionFile = file;
  regionForm.innerHTML = regionSheetHtml(text);
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement;
  const ready = () => {
    send.disabled = !regionPad || regionPad.empty() || !field.value.trim();
  };
  regionPad?.close();
  regionPad = null;
  regionPad = openRegionPad(regionForm, {
    picture: image,
    width: image.naturalWidth,
    height: image.naturalHeight,
    room: {
      width: Math.min(680, innerWidth - 96),
      height: Math.max(200, innerHeight - 340),
    },
    changed: ready,
    write: canvasFile,
  });
  field.addEventListener("input", ready);
  regionSheet.showModal();
}
function closeRegion() {
  regionPad?.close();
  regionPad = null;
  regionSheet.close();
}
regionForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-region="cancel"]')) {
    closeRegion();
  }
});
regionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const pad = regionPad;
  const send = regionForm.querySelector(
    '[data-region="send"]',
  ) as HTMLButtonElement | null;
  const field = regionForm.querySelector(
    ".region-prompt",
  ) as HTMLTextAreaElement | null;
  const problem = regionForm.querySelector(
    ".region-problem",
  ) as HTMLElement | null;
  if (!(pad && send && field && problem)) {
    return;
  }
  send.disabled = true;
  const say = (why: string) => {
    problem.textContent = text(`region.${why}` as MessageKey);
    problem.hidden = false;
    send.disabled = false;
  };
  void pad.mask().then(async (mask) => {
    if (!mask) {
      say("empty");
      return;
    }
    const started = await window.app.regionEdit({
      file: regionFile,
      mask,
      prompt: field.value,
    });
    if ("problem" in started) {
      say(started.problem);
      return;
    }
    closeRegion();
    showPanel("chat");
  });
});
regionSheet.addEventListener("close", () => {
  regionPad?.close();
  regionPad = null;
});
input.addEventListener("paste", (event) => {
  const files = event.clipboardData?.files;
  if (files && files.length > 0) {
    event.preventDefault();
    addFiles(files);
  }
});
chatPanel.addEventListener("dragover", (event) => {
  if (event.dataTransfer?.types.includes("Files")) {
    event.preventDefault();
    chatPanel.classList.add("dropping");
  }
});
chatPanel.addEventListener("dragleave", (event) => {
  if (!chatPanel.contains(event.relatedTarget as Node | null)) {
    chatPanel.classList.remove("dropping");
  }
});
chatPanel.addEventListener("drop", (event) => {
  chatPanel.classList.remove("dropping");
  if (event.dataTransfer?.files.length) {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  }
});
// Files dropped anywhere else in the window, which Electron would show in place of the
// page: a project, of Promptline or of xTool Studio, opens; a drawing or a picture
// comes into the document, one after the other.
window.addEventListener("dragover", (event) => {
  if (!event.defaultPrevented && event.dataTransfer?.types.includes("Files")) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }
});
window.addEventListener("drop", (event) => {
  const files = [...(event.dataTransfer?.files ?? [])];
  if (event.defaultPrevented || files.length === 0) {
    return;
  }
  event.preventDefault();
  void takeFiles(files.map((file) => () => window.app.dropFile(file)));
});
/** How many files of the user are on their way into the drawing. */
let filesComing = 0;
/** Waits for a file of the user that comes into the drawing, whose objects are then selected. */
async function comingIn<T>(file: () => Promise<T>): Promise<T> {
  filesComing += 1;
  try {
    return await file();
  } finally {
    filesComing -= 1;
  }
}
/** Takes files dropped onto the window or pasted into it, one after the other. */
async function takeFiles(
  files: readonly (() => ReturnType<typeof window.app.dropFile>)[],
) {
  for (const take of files) {
    const taken = await comingIn(take);
    // A model of 3D waits in its sheet for how it comes apart.
    if (typeof taken === "object") {
      await openFlatSheet(taken.model);
    }
  }
}
// The newest message stays in view where the list was at its end, as the field grows
// by a line or the window gets smaller; read further up, it stays where it is.
let pinned = true;
/**
 * Adds a message at the end of the chat and scrolls to the very end, the space below
 * the message too, so that it doesn't touch the dots of the agent at work.
 */
function show(html: string) {
  showPendingChat();
  messages.insertAdjacentHTML("beforeend", html);
  messages.scrollTop = messages.scrollHeight;
  pinned = true;
  showToEnd();
}
// Read further up, an arrow over the end of the chat jumps back to the newest message.
function showToEnd() {
  chatEnd.toggleAttribute("data-shown", awayFromEnd(messages));
}
chatEnd.addEventListener("click", () => {
  pinned = true;
  messages.scrollTo({
    top: messages.scrollHeight,
    behavior: toEndBehavior(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  });
});
// Where the list stood at its last scroll: only a scroll up leaves the end, never a
// list that got shorter before the event of a scroll to its end came.
let scrolledTo = 0;
// Near the top of what is drawn, the older block of the chat comes, once a frame.
let olderAsked = false;
function askOlder() {
  if (olderAsked || drawnFrom === 0) {
    return;
  }
  olderAsked = true;
  requestAnimationFrame(() => {
    olderAsked = false;
    fillChat();
  });
}
messages.addEventListener("scroll", () => {
  pinned = followsEnd(messages, scrolledTo, pinned);
  scrolledTo = messages.scrollTop;
  showToEnd();
  if (messages.scrollTop < messages.clientHeight) {
    askOlder();
  }
});
new ResizeObserver(() => {
  if (pinned) {
    messages.scrollTop = messages.scrollHeight;
  }
  showToEnd();
  askOlder();
}).observe(messages);
// A picture makes its row higher once it loaded, which the observer of the list doesn't
// see: the end stays in view all the same.
messages.addEventListener("load", keepPinned, true);
// The slideshow of new pictures: the arrows, the thumbnails, the arrow keys and the
// digits show another; Use This One sends it to the agent as the user's choice, and the
// quieter buttons keep it in the chat, or put it onto the drawing as it is.
/** Shows the picture of a slideshow at its place, from 0. */
function showSlide(slideshow: HTMLElement, next: number) {
  const files = [
    ...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
  ];
  slideshow.dataset.index = String(next);
  const image = slideshow.querySelector<HTMLImageElement>(".slide");
  if (image) {
    image.src = files[next]?.dataset.url ?? "";
    image.alt = text("chat.picture", {
      number: next + 1,
      count: files.length,
    });
    animate(image, "enter");
  }
  const count = slideshow.querySelector(".slide-count");
  if (count) {
    count.textContent = `${next + 1} / ${files.length}`;
  }
  for (const thumb of slideshow.querySelectorAll("[data-slide-to]")) {
    thumb.setAttribute(
      "aria-pressed",
      String(Number((thumb as HTMLElement).dataset.slideTo) === next),
    );
  }
}
/** A picture as a PNG of 40 pixels in a data URL, for the chip of the message. */
async function smallPicture(src: string): Promise<string | undefined> {
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const scale = 40 / Math.max(image.naturalWidth, image.naturalHeight, 1);
    const shown = document.createElement("canvas");
    shown.width = Math.max(1, Math.round(image.naturalWidth * scale));
    shown.height = Math.max(1, Math.round(image.naturalHeight * scale));
    shown.getContext("2d")?.drawImage(image, 0, 0, shown.width, shown.height);
    return shown.toDataURL("image/png");
  } catch {
    return undefined;
  }
}
/** The chip of a picture chosen, by its number in its slideshow. */
function choiceChip(choice: ChosenSlide): ChatChip {
  const slideshow = slideshowOf(choice.path);
  const files = slideshow
    ? [...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]")]
    : [];
  const number =
    files.findIndex((file) => file.dataset.path === choice.path) + 1;
  return {
    name: text("chat.choiceChip", { number: Math.max(1, number) }),
    thumb: choice.thumb,
  };
}
/**
 * The newest slideshow that shows the file: of the rows drawn, else of the part of the
 * chat not drawn yet, which is drawn then, as a phone may choose from it.
 */
function slideshowOf(file: string): HTMLElement | null {
  const shows = [...messages.querySelectorAll<HTMLElement>(".slideshow")];
  const shown = shows
    .reverse()
    .find((show) =>
      [...show.querySelectorAll<HTMLElement>(".slide-files [data-path]")].some(
        (each) => each.dataset.path === file,
      ),
    );
  const older = chatRows?.slideshowWith(file, drawnFrom) ?? -1;
  return shown ?? (older >= 0 ? rowOfEntry(older) : null);
}
/**
 * The user's choice of a picture of a slideshow: the slideshow folds to it, and the
 * chat goes on at once with the message that names it, which the agent carries on
 * with.
 */
async function chooseSlide(file: string) {
  const slideshow = slideshowOf(file);
  const files = slideshow
    ? [...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]")]
    : [];
  const at = files.findIndex((each) => each.dataset.path === file);
  const shown = files[at];
  if (!slideshow || !shown) {
    return;
  }
  showSlide(slideshow, at);
  slideshow.dataset.chosen = String(at);
  slideshow.classList.remove("open");
  const others = slideshow.querySelector<HTMLElement>(".slide-others");
  others?.setAttribute("aria-expanded", "false");
  if (others) {
    others.textContent = others.dataset.label ?? "";
  }
  const said = slideshow.querySelector(".slide-chosen-text");
  if (said && files.length > 1) {
    said.textContent = text("chat.slideChosen", { number: at + 1 });
  }
  const thumb = await smallPicture(shown.dataset.url ?? "");
  showPanel("chat");
  void send(
    files.length > 1
      ? text("chat.choicePrompt", { number: at + 1 })
      : text("chat.choicePromptOne"),
    [],
    thumb ? { path: file, thumb } : { path: file },
  );
}
/**
 * Downloads a file of the chat from its button, which then says for a moment that it
 * is saved, or for good that the chat holds it no more.
 */
async function downloadFrom(
  button: HTMLButtonElement,
  asked: { file?: string; url?: string; name?: string },
) {
  // A disabled button lets the focus go, so it takes it back when it is enabled again:
  // the keys of the sheet of pictures would otherwise not reach the sheet.
  const focused = document.activeElement === button;
  button.disabled = true;
  // An alert says why it couldn't be saved: the button stays for another try.
  const done = await window.app.downloadFile(asked).catch(() => "failed");
  button.disabled = done === "gone";
  if (
    focused &&
    !button.disabled &&
    (document.activeElement === null ||
      document.activeElement === document.body)
  ) {
    button.focus();
  }
  if (done === "cancelled" || done === "failed") {
    return;
  }
  const label = button.getAttribute("aria-label");
  const words =
    button.lastChild?.nodeType === Node.TEXT_NODE ? button.lastChild : null;
  const before = words?.textContent ?? "";
  const said = text(done === "saved" ? "chat.downloaded" : "chat.downloadGone");
  button.dataset.done = done;
  button.title = said;
  if (label) {
    button.setAttribute("aria-label", said);
  }
  if (words) {
    words.textContent = said;
  }
  if (done === "saved") {
    setTimeout(() => {
      delete button.dataset.done;
      button.title = label ?? "";
      if (label) {
        button.setAttribute("aria-label", label);
      }
      if (words) {
        words.textContent = before;
      }
    }, 2500);
  }
}
// A file that the chat offers, such as an assembly guide, downloaded or opened from its
// card; a picture chosen in the chat downloaded from its button.
messages.addEventListener("click", (event) => {
  const target = event.target as Element;
  const save = target.closest<HTMLButtonElement>(".download-save");
  if (save) {
    void downloadFrom(save, {
      file: save.dataset.file ?? "",
      name: save.dataset.name ?? "",
    });
    return;
  }
  const open = target.closest<HTMLButtonElement>(".download-open");
  if (open) {
    void window.app.openFile(open.dataset.file ?? "");
    return;
  }
  const edit = target.closest<HTMLButtonElement>(".download-edit");
  if (edit) {
    void editGuide(edit.dataset.file ?? "", edit);
    return;
  }
  const picture = target.closest<HTMLButtonElement>(".picture-download");
  if (picture) {
    void downloadFrom(picture, {
      url: picture.parentElement?.querySelector("img")?.src ?? "",
      name: text("chat.pictureFile"),
    });
  }
});

messages.addEventListener("click", (event) => {
  const target = event.target as Element;
  const slideshow = target.closest<HTMLElement>(".slideshow");
  if (!slideshow) {
    return;
  }
  const files = [
    ...slideshow.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
  ];
  const step = target.closest<HTMLElement>("[data-slide]");
  const to = target.closest<HTMLElement>("[data-slide-to]");
  const pick = target.closest<HTMLElement>("[data-pick]");
  const others = target.closest<HTMLElement>(".slide-others");
  const now = Number(slideshow.dataset.index);
  if (step || to) {
    showSlide(
      slideshow,
      to
        ? Number(to.dataset.slideTo)
        : (now + Number(step?.dataset.slide) + files.length) % files.length,
    );
  } else if (others) {
    const open = slideshow.classList.toggle("open");
    others.setAttribute("aria-expanded", String(open));
    others.textContent =
      (open ? others.dataset.fold : others.dataset.label) ?? "";
  } else if (pick) {
    const file = files[now]?.dataset.path;
    if (!file) {
      return;
    }
    // A picture of the slideshow downloaded, which stays to choose from.
    if (pick.dataset.pick === "download") {
      void downloadFrom(pick as HTMLButtonElement, {
        file,
        url: files[now]?.dataset.url ?? "",
        name: file.split(/[\\/]/).pop() ?? "",
      });
      return;
    }
    if (pick.dataset.pick === "choose") {
      void chooseSlide(file);
      return;
    }
    // One spot of the picture changed, the rest kept.
    if (pick.dataset.pick === "region") {
      void openRegion(file, files[now]?.dataset.url ?? "");
      return;
    }
    // The picture as the style of the project, which new pictures take.
    if (pick.dataset.pick === "style") {
      void window.app.styleReference({ file }).then((done) => {
        if (done) {
          pick.dataset.done = "";
          const label = pick.lastChild;
          if (label) {
            label.textContent = text("chat.styleReference");
          }
        }
      });
      return;
    }
    slideshow.classList.add("picked");
    void window.app.pickPicture(file, pick.dataset.pick === "place");
  }
});
// A job of pictures cancelled from its row: its runs end, and the chat says so.
messages.addEventListener("click", (event) => {
  const cancel = (event.target as Element).closest<HTMLButtonElement>(
    "[data-cancel-job]",
  );
  if (cancel?.dataset.cancelJob) {
    cancel.disabled = true;
    void window.app.cancelPictures(cancel.dataset.cancelJob);
  }
});
messages.addEventListener("keydown", (event) => {
  const slideshow = (event.target as Element).closest<HTMLElement>(
    ".slideshow",
  );
  const count = slideshow?.querySelectorAll(".slide-files [data-path]").length;
  if (!slideshow || !count || count < 2) {
    return;
  }
  const now = Number(slideshow.dataset.index);
  const digit = Number(event.key);
  const next =
    event.key === "ArrowLeft"
      ? (now + count - 1) % count
      : event.key === "ArrowRight"
        ? (now + 1) % count
        : Number.isInteger(digit) && digit >= 1 && digit <= count
          ? digit - 1
          : null;
  if (next !== null) {
    // The key is the slideshow's: it neither nudges the selection nor runs a command.
    event.preventDefault();
    event.stopPropagation();
    showSlide(slideshow, next);
  }
});
/** Keeps the newest message in view as one grows, where the list was at its end. */
function keepPinned() {
  if (pinned) {
    messages.scrollTop = messages.scrollHeight;
  }
}
/**
 * Words of a thought or of the answer as the agent writes them: onto the one that
 * grows at the end of the chat, or a new one.
 */
function showDelta(kind: "thinking" | "text", words: string) {
  // The pieces of a frame go together, as an answer streams in hundreds of them.
  const last = undrawnWords.at(-1);
  if (last?.kind === kind) {
    last.words += words;
  } else {
    undrawnWords.push({ kind, words });
  }
  if (wordsFrame === 0) {
    wordsFrame = requestAnimationFrame(drawWords);
    // A hidden window draws no frames: its words come all the same.
    wordsTimer = setTimeout(drawWords, WORDS_LATEST);
  }
}
/** The longest that words wait for a frame of the window, in ms. */
const WORDS_LATEST = 100;
/** The words of the agent that came since the chat drew them, in their order. */
let undrawnWords: { kind: "thinking" | "text"; words: string }[] = [];
let wordsFrame = 0;
let wordsTimer: ReturnType<typeof setTimeout> | undefined;
/** What each growing thought or message shows already, so that only its newest block is drawn again. */
const grownWords = new WeakMap<Element, Grown>();
/** Draws the words that came since the last frame, before anything else of the agent shows. */
function drawWords() {
  cancelAnimationFrame(wordsFrame);
  clearTimeout(wordsTimer);
  wordsFrame = 0;
  const pieces = undrawnWords;
  undrawnWords = [];
  for (const { kind, words } of pieces) {
    growWords(kind, words);
  }
  if (pieces.length > 0) {
    keepPinned();
  }
}
/** Words onto the thought or the message that grows at the end of the chat, or a new one. */
function growWords(kind: "thinking" | "text", words: string) {
  const last = messages.lastElementChild as HTMLElement | null;
  const growing =
    last?.dataset.live &&
    last.matches(kind === "thinking" ? ".thought" : ".message.agent")
      ? last
      : null;
  const said = (growing?.dataset.text ?? "") + words;
  if (!growing) {
    show(
      kind === "thinking" ? thoughtHtml(said, true, text) : writingHtml(said),
    );
    return;
  }
  // Only the words change, so that a thought that the user closed stays closed.
  growing.dataset.text = said;
  const place = growing.querySelector(".thought-text") ?? growing;
  const source = kind === "text" ? shownWords(said) : said;
  const step = grownStep(grownWords.get(place), source);
  if (step.whole) {
    place.innerHTML = step.finished;
  } else {
    while (place.children.length > step.kept) {
      place.lastElementChild?.remove();
    }
    place.insertAdjacentHTML("beforeend", step.finished);
  }
  const blocks = place.children.length;
  place.insertAdjacentHTML("beforeend", step.tail);
  grownWords.set(place, { source, cut: step.cut, blocks });
}
/** A whole thought: in place of the one that grew, closed, or a new one where none did. */
function showThought(thought: string) {
  const growing = messages.querySelector<HTMLElement>(".thought[data-live]");
  const said = thought || growing?.dataset.text || "";
  if (growing) {
    growing.outerHTML = thoughtHtml(said, false, text);
  } else if (said) {
    show(thoughtHtml(said, false, text));
  }
}
/** A turn that ended leaves what still grew as it was: a thought closed, words kept. */
function endLive() {
  for (const growing of messages.querySelectorAll<HTMLElement>("[data-live]")) {
    if (growing.matches(".thought")) {
      growing.outerHTML = thoughtHtml(growing.dataset.text ?? "", false, text);
    } else {
      delete growing.dataset.live;
    }
  }
}
/** Shows an entry of the chat: a message of the user, or an event of the agent. */
function showEntry(entry: ChatEntry | ChatEvent) {
  showPendingChat();
  announcer.say(chatSaid(entry, text));
  // Whatever the agent does next ends the word that it says nothing.
  for (const row of messages.querySelectorAll(".stall-row")) {
    row.remove();
  }
  offerReplies(entry);
  // The words that came before anything else show first, in their place.
  if (entry.type !== "delta") {
    drawWords();
  }
  if (entry.type === "user") {
    show(userMessageHtml(entry.prompt, entry.chips, text, entry.steered));
    return;
  }
  // A message that waited over the field goes into the chat where the agent read it.
  if (entry.type === "steered") {
    steerList.querySelector(`[data-steer="${CSS.escape(entry.id)}"]`)?.remove();
    steerItems.delete(entry.id);
  }
  if (entry.type === "delta") {
    showDelta(entry.kind, entry.text);
    return;
  }
  if (entry.type === "thinking") {
    showThought(entry.text ?? "");
    return;
  }
  // The whole message takes the place of its words as they came.
  if (entry.type === "text") {
    messages.querySelector(".message.agent[data-live]")?.remove();
  }
  // A tool whose call started has its row already, which now says what run_tools
  // does, as its input came.
  const started =
    entry.type === "tool" &&
    messages.querySelector(`[data-call="${CSS.escape(entry.id)}"]`);
  if (started) {
    if (entry.name === "run_tools" && !started.hasAttribute("data-ok")) {
      started.outerHTML = toolRowHtml(
        entry.id,
        entry.name,
        undefined,
        text,
        entry.input,
      );
    }
    return;
  }
  if (entry.type === "done" || entry.type === "error") {
    endLive();
  }
  if (entry.type === "tool-result") {
    const row = messages.querySelector(`[data-call="${CSS.escape(entry.id)}"]`);
    row?.setAttribute("data-ok", String(entry.ok));
    row
      ?.querySelector(".state")
      ?.setAttribute("aria-label", toolStateText(entry.ok, text));
    return;
  }
  // Each event of a job of pictures, or of a build in SolidCraft, takes the place of
  // the one before.
  if (entry.type === "picture-job" || entry.type === "solidcraft-job") {
    messages.querySelector(`[data-job="${CSS.escape(entry.id)}"]`)?.remove();
  }
  // The new pictures of a job whose slideshow shows already join it, which grows as
  // each comes, at the picture that it shows.
  if (entry.type === "pictures" && entry.job) {
    const selector = `[data-slides-job="${CSS.escape(entry.job)}"]`;
    const grown = messages.querySelector<HTMLElement>(selector);
    if (grown) {
      const had = [
        ...grown.querySelectorAll<HTMLElement>(".slide-files [data-path]"),
      ].map((each) => ({
        path: each.dataset.path ?? "",
        url: each.dataset.url,
      }));
      const at = Number(grown.dataset.index);
      const focused = grown.contains(document.activeElement);
      grown.outerHTML = slideshowHtml(
        [...had, ...entry.pictures],
        text,
        undefined,
        entry.job,
      );
      const fresh = messages.querySelector<HTMLElement>(selector);
      if (fresh) {
        showSlide(fresh, at);
        if (focused) {
          fresh.focus({ preventScroll: true });
        }
      }
      return;
    }
  }
  const html = chatEventHtml(entry, text);
  if (html) {
    show(html);
  }
  if (entry.type === "changes") {
    markTurns();
  }
}
/**
 * The chat of a project, from its start: that of the tab chosen or the file opened, or
 * none for a new one. A long chat takes the page a moment to lay out, so it comes once
 * the canvas showed the document; anything new in the chat shows it first.
 */
let pendingChat: ChatLog | null = null;
function showChat(log: ChatLog) {
  if (pendingChat === null) {
    void painted().then(showPendingChat);
  }
  pendingChat = log;
}
function showPendingChat() {
  const log = pendingChat;
  if (log === null) {
    return;
  }
  pendingChat = null;
  // Words not drawn yet were of the chat shown before, as its growing row was.
  undrawnWords = [];
  // The newest block first, the older ones as the chat is read further up.
  chatRows = new ChatRows(log.entries);
  undrawn = null;
  drawnFrom = chatRows.blockStart(chatRows.count);
  messages.innerHTML = chatRows.html(drawnFrom, chatRows.count, text);
  foldRows();
  // A task that a limit stopped, which the chat ends with, goes on as its row says.
  awaitLimit(
    chatRows.limit >= 0 ? (log.entries[chatRows.limit] as LimitStop) : null,
    true,
  );
  showWholeViews();
  markTurns();
  messages.scrollTop = messages.scrollHeight;
  pinned = true;
  // Where the chat before stood says nothing of whether this one was moved up.
  scrolledTo = 0;
  fillChat();
  // The search goes on in the chat shown now, as the media of its sheet.
  if (findInput.value.trim()) {
    findChat(true);
  }
  showReplies(
    log.entries.reduce<readonly string[]>(
      (offered, entry) => offeredReplies(entry, offered),
      [],
    ),
  );
}
/**
 * A task that a limit of the plan stopped, as the row that the chat ends with offers it:
 * the stop, when the task goes on by itself, as counted down, and the other agent that
 * takes over at once where the settings say so; none once the user writes.
 */
let limitStop: LimitStop | null = null;
let goingOnAt: number | null = null;
let takingOver: ChatAgent | null = null;
/**
 * How long a task waits whose time to go on passed while the app was closed or the
 * chat of another tab showed, in ms: the user sees the countdown and may cancel it.
 */
const LATE_RESUME = 30_000;
/** Takes up the stop of a chat shown or of a task just ended (`loaded` where shown anew), or none. */
function awaitLimit(stop: LimitStop | null, loaded: boolean) {
  limitStop = stop;
  const now = Date.now();
  goingOnAt =
    stop?.resume && stop.resets !== null
      ? loaded && stop.resets <= now
        ? now + LATE_RESUME
        : stop.resets
      : null;
  takingOver =
    !loaded && settings.limitSwitch && stop?.other ? stop.other : null;
  goOnIfDue();
}
/** The row of the stop as the chat shows it once the task went on, or it no longer does by itself. */
function closeLimit(open = false) {
  const row = messages.querySelector<HTMLElement>(".limit-row.open");
  if (row && limitStop) {
    row.outerHTML = limitRowHtml(limitStop, open, text);
  }
  if (!open) {
    limitStop = null;
  }
  goingOnAt = null;
  takingOver = null;
}
/** Goes on with the task once it is time, or with the other agent at once, when no turn runs. */
function goOnIfDue() {
  if (document.body.classList.contains("thinking")) {
    return;
  }
  if (takingOver) {
    void continueWith(takingOver);
    return;
  }
  if (goingOnAt !== null && Date.now() >= goingOnAt) {
    void send(text("limit.goOn"), []);
  }
}
/** Goes on with the task with an agent: the other one takes over, with what it reads of the chat. */
async function continueWith(agent: ChatAgent) {
  closeLimit();
  if (settings.chatAgent !== agent) {
    await window.app.setSettings({ chatAgent: agent });
  }
  await send(text("limit.goOn"), []);
}
// The time that each job of pictures runs, and until a task goes on, every second.
setInterval(() => {
  for (const time of messages.querySelectorAll<HTMLElement>(
    ".picture-job .job-time",
  )) {
    const row = time.closest<HTMLElement>(".picture-job");
    time.textContent = jobTime(Date.now() - Number(row?.dataset.started));
  }
  if (goingOnAt !== null) {
    const left = messages.querySelector(".limit-row.open .limit-time");
    if (left) {
      left.textContent = limitTimeText(goingOnAt - Date.now(), text);
    }
    goOnIfDue();
  }
}, 1000);
window.app.onChatEvent((event) => {
  showEntry(event);
  if (event.type === "done" || endsBadly(event)) {
    turnFailed = endsBadly(event);
  }
  // The last events of an answer may come a moment after its end.
  if (!document.body.classList.contains("thinking")) {
    foldSteps();
  }
  // A task that a limit stopped: no Try again, which the limit would stop again.
  if (event.type === "limit") {
    for (const row of messages.querySelectorAll(".retry-row")) {
      row.remove();
    }
    awaitLimit(event, false);
    return;
  }
  // A turn that failed or was stopped may go again, with what went with it.
  if (
    lastMessage &&
    (event.type === "error" || (event.type === "done" && !event.ok))
  ) {
    show(
      `<li class="retry-row"><button type="button" class="retry">${escapeHtml(text("chat.retry"))}</button></li>`,
    );
  }
});
// The row under each answer that changed the drawing follows the history: what it
// offers as its steps are done, taken back, or gone, here or on a phone.
let turnStates: Readonly<Record<string, TurnState>> = {};
function markTurns() {
  for (const row of messages.querySelectorAll<HTMLElement>(
    ":scope > .turn-row[data-turn]",
  )) {
    const state = turnStates[row.dataset.turn as string];
    const shown = JSON.stringify(state ?? null);
    const place = row.querySelector(".turn-state");
    if (place && row.dataset.state !== shown) {
      row.dataset.state = shown;
      place.innerHTML = turnStateHtml(state, text);
    }
  }
  // The buttons make a row higher, which the observer of the list doesn't see.
  keepPinned();
}
window.app.onTurnsChanged((turns) => {
  turnStates = turns;
  markTurns();
});
/**
 * Takes back the steps of an answer as one step: where steps came after it, once the
 * user said that they go too.
 */
async function undoAnswer(turn: string) {
  const { undone, later } = await window.app.undoTurn(turn, false);
  if (
    undone === 0 &&
    later > 0 &&
    (await askPage(
      text("chat.undoLaterTitle"),
      text("chat.undoLater", { count: later }),
      text("chat.undoLaterButton"),
    ))
  ) {
    await window.app.undoTurn(turn, true);
  }
}
// While Before is held, the canvas shows the drawing as taking the answer back would.
let showingBefore = false;
messages.addEventListener("pointerdown", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(".before");
  const row = button?.closest<HTMLElement>(".turn-row");
  if (!(button && row)) {
    return;
  }
  showingBefore = true;
  button.setPointerCapture(event.pointerId);
  button.setAttribute("aria-pressed", "true");
  void window.app.turnBefore(row.dataset.turn ?? "").then((sent) => {
    const before = documents.carried(sent);
    if (showingBefore && before) {
      draw(before);
    }
  });
});
for (const name of ["pointerup", "pointercancel"] as const) {
  messages.addEventListener(name, (event) => {
    if (!showingBefore) {
      return;
    }
    showingBefore = false;
    (event.target as Element)
      .closest(".before")
      ?.setAttribute("aria-pressed", "false");
    if (current) {
      draw(current);
    }
  });
}
messages.addEventListener("click", (event) => {
  const target = event.target as Element;
  const copy = target.closest<HTMLElement>(".copy");
  const message = copy?.closest<HTMLElement>("[data-text], [data-prompt]");
  if (copy && message) {
    const words = message.dataset.text ?? message.dataset.prompt ?? "";
    void window.app.copyText(words).then((copied) => {
      copy.dataset.copied = String(copied);
      setTimeout(() => delete copy.dataset.copied, 1500);
    });
    return;
  }
  // The steps of an answer, folded or shown, where they are.
  const fold = target.closest(".step-fold button");
  if (fold) {
    openFold(
      fold.closest(".step-fold") as Element,
      fold.getAttribute("aria-expanded") !== "true",
    );
    pinned = false;
    return;
  }
  // The steps of an answer of the agent taken back as one, or brought back.
  const turn = target.closest<HTMLElement>(".turn-row")?.dataset.turn;
  if (turn && target.closest(".undo-answer")) {
    void undoAnswer(turn);
    return;
  }
  if (turn && target.closest(".redo-answer")) {
    void window.app.redoTurn(turn);
    return;
  }
  // A task that a limit stopped: it no longer goes on by itself, or the other agent
  // takes over now.
  if (target.closest(".limit-cancel")) {
    if (limitStop) {
      limitStop = { ...limitStop, resume: false };
    }
    closeLimit(true);
    void window.app.cancelChatResume();
    return;
  }
  const other = target.closest<HTMLElement>(".limit-switch")?.dataset.agent;
  if (other === "claude" || other === "codex") {
    void continueWith(other);
    return;
  }
  // The agent isn't there, isn't signed in or is too old.
  if (target.closest(".chat-setup")) {
    openSetup();
    return;
  }
  // A turn that hangs goes again, or stops.
  if (target.closest(".stall-retry")) {
    target.closest(".stall-row")?.remove();
    void window.app.retryChat();
    return;
  }
  if (target.closest(".stall-stop")) {
    target.closest(".stall-row")?.remove();
    void window.app.stopChat();
    return;
  }
  if (target.closest(".retry") && lastMessage) {
    for (const row of messages.querySelectorAll(".retry-row")) {
      row.remove();
    }
    void send(lastMessage.prompt, lastMessage.items, lastMessage.choice);
  }
});
// The chat of each tab as it shows: whole, or the entries that came since the window
// got it last, on the chat it kept of the tab.
const chats = new ChatStream(() => window.app.chatLog(), showChat);
window.app.onChatReplaced((message) => chats.take(message));
void window.app.chatLog().then(showChat);
(composer.querySelector(".stop") as HTMLElement).addEventListener(
  "click",
  () => void window.app.stopChat(),
);
/** The last message, which a turn that failed sends again with what went with it. */
let lastMessage: {
  prompt: string;
  items: Pending[];
  choice?: ChosenSlide | undefined;
} | null = null;
composer.addEventListener("submit", (event) => {
  event.preventDefault();
  const prompt = input.value.trim();
  // While the agent works, a message steers it, read at its next step, with the files
  // and the objects that go with it, as a message takes them.
  if (document.body.classList.contains("thinking")) {
    if (prompt || pending.length > 0) {
      const items = pending;
      pending = [];
      showPending();
      input.value = "";
      void steer(prompt, items);
    }
    return;
  }
  if (!prompt && pending.length === 0) {
    return;
  }
  const items = pending;
  pending = [];
  showPending();
  input.value = "";
  void send(prompt, items);
});
/** Sends a message with its files and the objects that are still there, by their names now. */
async function send(
  prompt: string,
  waiting: readonly Pending[],
  choice?: ChosenSlide,
) {
  // A message of the palette, a quick action, a recipe or the phone steers the agent
  // at work too.
  if (document.body.classList.contains("thinking")) {
    if (prompt.trim() || waiting.some((item) => "file" in item)) {
      void steer(prompt.trim(), waiting, choice);
    }
    return;
  }
  const items = waiting.filter(
    (item) => "file" in item || referenceOf(item.object.id),
  );
  turnFailed = false;
  lastMessage = { prompt, items, choice };
  // The agent likely works on a picture of the drawing, or on one it is sent: the
  // worker of the pictures loads CanvasKit while it thinks.
  if (
    items.some((item) => "file" in item) ||
    Object.values(current?.objects ?? {}).some(
      (object) => object.kind === "image",
    )
  ) {
    pictureJobs.warm();
  }
  const chips = items.map(chipOf);
  const references = items.flatMap((item, at) =>
    "object" in item
      ? [{ ...item.object, name: (chips[at] as ChatChip).name }]
      : [],
  );
  show(
    userMessageHtml(
      prompt,
      choice ? [...chips, choiceChip(choice)] : chips,
      text,
    ),
  );
  const shown = messages.lastElementChild;
  // The answers offered to the message before are answered now.
  offerReplies({ type: "user", prompt, chips: [] });
  document.body.classList.add("thinking");
  showWorking(true);
  announcer.say(workingText(settings, locale));
  let unreadIds: readonly string[] | undefined;
  try {
    const { files, gone } = await sentFiles(items);
    if (gone.length > 0) {
      shown?.remove();
      giveBack(prompt, items, gone);
      return;
    }
    // The message goes on with a task that a limit stopped, which no longer waits.
    closeLimit();
    unreadIds = await window.app.chat(prompt, files, references, choice);
  } finally {
    document.body.classList.remove("thinking");
    showWorking(false);
    foldSteps();
    // What the agent didn't read, as the turn was stopped, goes back into the field:
    // those that the end of the turn names, as what the agent read just before may
    // reach the window only after it.
    const rows = [...steerList.querySelectorAll<HTMLElement>(".steer")].filter(
      (row) => !unreadIds || unreadIds.includes(row.dataset.steer ?? ""),
    );
    const unread = rows.map(
      (row) => row.querySelector(".steer-text")?.textContent ?? "",
    );
    // Their files and objects wait again for the next message.
    const back = rows.flatMap(
      (row) => steerItems.get(row.dataset.steer ?? "") ?? [],
    );
    steerList.replaceChildren();
    steerItems.clear();
    if (unread.length > 0) {
      input.value = wordsBack(unread.filter(Boolean).join("\n"), input.value);
    }
    if (back.length > 0) {
      pending = [...back, ...pending];
      showPending();
    }
    // A limit that stopped the task: the other agent may take over now.
    goOnIfDue();
  }
}

let steers = 0;
/** What goes with the messages written meanwhile by their ids, until the agent read them. */
const steerItems = new Map<string, Pending[]>();
/** The files of the items, as a message takes them, a sketch with its note, and those that are gone. */
function sentFiles(items: readonly Pending[]) {
  return readFiles(items.flatMap((item) => ("file" in item ? [item] : [])));
}
/** Puts a message back into the field, without the files that are gone, and says so. */
function giveBack(
  prompt: string,
  items: readonly Pending[],
  gone: readonly Pending[],
) {
  input.value = wordsBack(prompt, input.value);
  pending = [...items.filter((item) => !gone.includes(item)), ...pending];
  showPending();
  input.focus();
  note(
    text("chat.fileGone", {
      files: gone.map((item) => chipOf(item).name).join(", "),
    }),
  );
}
/** The field while the agent works, which says that a message now steers it, or as it was. */
function showWorking(working: boolean) {
  const key = working ? "chat.steerPlaceholder" : "chat.placeholder";
  input.dataset.i18nPlaceholder = key;
  input.placeholder = text(key);
}
/**
 * Gives the turn that runs a message, with its files and the objects of the items that
 * are still there. Where the turn ended just then, it goes as a message of its own;
 * where it can't go, it comes back into the field, its files and objects with it.
 */
async function steer(
  prompt: string,
  items: readonly Pending[],
  choice?: ChosenSlide,
) {
  steers += 1;
  const id = `steer-${steers}`;
  const kept = items.filter(
    (item) => "file" in item || referenceOf(item.object.id),
  );
  const references = kept.flatMap((item) =>
    "object" in item ? [{ ...item.object, name: chipOf(item).name }] : [],
  );
  steerList.insertAdjacentHTML(
    "beforeend",
    steerHtml(id, prompt, text, kept.map(chipOf)),
  );
  steerItems.set(id, kept);
  const { files, gone } = await sentFiles(kept);
  // The turn that ended meanwhile gave the message back itself, with its files.
  if (gone.length > 0 && !steerItems.has(id)) {
    return;
  }
  const taken =
    gone.length === 0 &&
    (await window.app.steerChat(id, prompt, references, choice, files));
  if (!taken) {
    steerItems.delete(id);
    steerList.querySelector(`[data-steer="${id}"]`)?.remove();
    if (gone.length > 0) {
      giveBack(prompt, kept, gone);
    } else if (document.body.classList.contains("thinking")) {
      input.value = wordsBack(prompt, input.value);
      pending = [...kept, ...pending];
      showPending();
    } else {
      void send(prompt, kept, choice);
    }
  }
}

// The quick actions over the field of the chat: messages that fit the selection, sent
// with it on a click, which the chat answers as if they were typed. A whole group goes
// as the group: the agent takes the first hundred names alone.
function selectionItems(): Pending[] {
  return current
    ? namedUnits(current, stillThere(current, selection)).flatMap((id) => {
        const reference = referenceOf(id);
        return reference ? [{ object: reference }] : [];
      })
    : [];
}
function showQuickActions(shown: Document, selected: readonly string[]) {
  // After an answer of the agent, the answers that it offered: they fit the chat.
  const html =
    chatReplies.length > 0
      ? repliesHtml(chatReplies)
      : quickActionsHtml(quickActions(shown, selected, locale));
  if (html !== quickShown) {
    quickShown = html;
    quickBox.innerHTML = html;
  }
}
/** The answers of a message of the agent, gone once the user writes or the turn fails. */
function offerReplies(entry: ChatEntry | ChatEvent) {
  showReplies(offeredReplies(entry, chatReplies));
}
/** Shows the answers offered to send next, where they changed. */
function showReplies(offered: readonly string[]) {
  if (offered !== chatReplies) {
    chatReplies = offered;
    if (current) {
      showQuickActions(current, stillThere(current, selection));
    }
  }
}
quickBox.addEventListener("click", (event) => {
  const reply = (event.target as Element).closest<HTMLElement>("[data-reply]");
  const answer = reply ? chatReplies[Number(reply.dataset.reply)] : undefined;
  if (answer) {
    void send(answer, []);
    return;
  }
  const chosen = (event.target as Element).closest<HTMLElement>("[data-quick]");
  if (!(chosen && current)) {
    return;
  }
  const action = quickActions(
    current,
    stillThere(current, selection),
    locale,
  ).find((each) => each.id === chosen.dataset.quick);
  if (action) {
    void send(action.prompt, action.withSelection ? selectionItems() : []);
  }
});

// The recipes: messages that once made something good, sent again with one click, the
// words in braces asked for first.
const recipeSheet = document.querySelector(
  "#recipe-sheet",
) as HTMLDialogElement;
const recipeForm = document.querySelector("#recipe-form") as HTMLFormElement;
const valuesSheet = document.querySelector(
  "#recipe-values",
) as HTMLDialogElement;
const valuesForm = document.querySelector(
  "#recipe-values-form",
) as HTMLFormElement;
/** The messages that the sheet of a new recipe saves: the one chosen, and those after it. */
let recipeDraft: { first: string; following: string[] } | null = null;
void window.app.recipes().then((listed) => {
  recipes = listed;
  startShown = false;
  repaint();
});
messages.addEventListener("click", (event) => {
  const keep = (event.target as Element).closest(".save-recipe");
  const message = keep?.closest<HTMLElement>(".message.user");
  if (!message) {
    return;
  }
  const users = [
    ...messages.querySelectorAll<HTMLElement>(".message.user[data-prompt]"),
  ];
  const following = users
    .slice(users.indexOf(message) + 1)
    .map((each) => each.dataset.prompt as string);
  recipeDraft = { first: message.dataset.prompt as string, following };
  (recipeForm.elements.namedItem("name") as HTMLInputElement).value =
    recipeName(recipeDraft.first);
  const more = recipeForm.elements.namedItem("following") as HTMLInputElement;
  more.checked = false;
  (more.closest("label") as HTMLElement).hidden = following.length === 0;
  recipeSheet.showModal();
});
recipeForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => recipeSheet.close());
recipeForm.addEventListener("submit", () => {
  const draft = recipeDraft;
  const name = (
    recipeForm.elements.namedItem("name") as HTMLInputElement
  ).value.trim();
  if (!(draft && name)) {
    return;
  }
  const more = (recipeForm.elements.namedItem("following") as HTMLInputElement)
    .checked;
  void window.app
    .saveRecipe({
      name,
      prompts: [draft.first, ...(more ? draft.following : [])],
    })
    .then((saved) => {
      recipes = saved;
      startShown = false;
      show(
        `<li class="message note">${escapeHtml(text("recipe.saved", { name }))}</li>`,
      );
    });
});
/** The recipe whose words in braces the sheet asks for. */
let runningRecipe: Recipe | null = null;
/** Whether the turn that ended last was stopped, failed or ran into a limit. */
let turnFailed = false;
/**
 * Once no turn runs any more, whether the last ended well; its last events may reach
 * the window only a moment after its end.
 */
async function endedWell(): Promise<boolean> {
  do {
    await new Promise((resolve) => setTimeout(resolve, 150));
  } while (document.body.classList.contains("thinking"));
  return !turnFailed;
}
/**
 * Sends the messages one after another, each after the turn of the one before; after
 * one that was stopped or failed no more, which the chat says.
 */
async function sendAll(prompts: readonly string[]) {
  showPanel("chat");
  const count = await sendInTurn(
    prompts,
    (prompt) => send(prompt, []),
    endedWell,
  );
  if (count > 0) {
    show(
      `<li class="message note">${escapeHtml(text("recipe.stopped", { count }))}</li>`,
    );
  }
}
function runRecipe(id: string) {
  const recipe = recipes.find((each) => each.id === id);
  if (!recipe) {
    return;
  }
  const fields = recipeFields(recipe);
  if (fields.length === 0) {
    void sendAll(recipePrompts(recipe));
    return;
  }
  runningRecipe = recipe;
  (valuesForm.querySelector(".fields") as HTMLElement).innerHTML = fields
    .map(
      (field) =>
        `<label class="field"><span class="label">${escapeHtml(field)}</span><input name="${escapeHtml(field)}" autocomplete="off"></label>`,
    )
    .join("");
  valuesSheet.showModal();
}
valuesForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => valuesSheet.close());
valuesForm.addEventListener("submit", () => {
  const recipe = runningRecipe;
  if (!recipe) {
    return;
  }
  const values = Object.fromEntries(
    recipeFields(recipe).map((field) => [
      field,
      (valuesForm.elements.namedItem(field) as HTMLInputElement).value,
    ]),
  );
  void sendAll(recipePrompts(recipe, values));
});

// The start page of an empty tab: the question, with a button into the chat, ideas
// that start a chat, parts that come at once, the recipes, the projects opened last and
// the sample; the first object drawn, a photo of the bed or "Start empty" puts it aside.
function showStartPage(shown: Document) {
  const wanted =
    Object.keys(shown.objects).length === 0 &&
    // It would lie over the photo that the user just took of the bed.
    !shown.bed &&
    shownTab !== null &&
    !startDismissed.has(shownTab) &&
    // An empty drawing of the tests waits for the photo of a device, not for an idea.
    !(testsShown() && tests?.drawing);
  // Made anew each time it comes up: projects were opened and saved since.
  const comes = wanted && startPage.hidden;
  startPage.hidden = !wanted;
  if (comes || (wanted && !startShown)) {
    startShown = true;
    void window.app.recentFiles().then((recent) => {
      startPage.innerHTML = startPageHtml(
        recent,
        recipes,
        locale,
        startMaterialHtml(),
      );
    });
  } else if (wanted) {
    showStartMaterial(shown);
  }
}
/** The list of the materials for the start page and the welcome; empty where no laser works. */
function startMaterialHtml(): string {
  return current && startsWithLaser(current)
    ? materialPickerHtml("start-material", library.materials, locale, {
        chosen: current.material?.id ?? null,
        ...(current.material ? { missing: current.material.name } : {}),
        none: text("start.materialNone"),
      })
    : "";
}
/** The list of the start page after a step, such as another machine, or a material chosen elsewhere. */
function showStartMaterial(shown: Document) {
  const row = startPage.querySelector<HTMLElement>(".start-material");
  const list = row?.querySelector("select");
  if (
    row &&
    (row.hidden === startsWithLaser(shown) ||
      (list && list.value !== (shown.material?.id ?? "")))
  ) {
    list?.remove();
    row.insertAdjacentHTML("beforeend", startMaterialHtml());
    row.hidden = !startsWithLaser(shown);
  }
}
/**
 * The material of a drawing that begins: a part of the empty drawing, which stays without
 * changes to save; a step like any other once something was drawn.
 */
async function chooseStartMaterial(id: string) {
  if (id && !(await window.app.startMaterial(id))) {
    chooseMaterial(id);
  }
}
startPage.addEventListener("change", (event) => {
  const list = event.target as HTMLSelectElement;
  if (list.name === "start-material") {
    void chooseStartMaterial(list.value);
  }
});
function leaveStart() {
  if (shownTab !== null) {
    startDismissed.add(shownTab);
  }
  startPage.hidden = true;
}
/** Deletes a recipe once the user agrees, as nothing brings it back. */
async function removeRecipe(id: string) {
  const recipe = recipes.find((each) => each.id === id);
  if (
    recipe &&
    (await askPage(
      text("materials.deleteAsk", { name: recipe.name }),
      text("recipe.deleteDetail"),
      text("materials.delete"),
    ))
  ) {
    recipes = await window.app.deleteRecipe(id);
    startShown = false;
    repaint();
  }
}
startPage.addEventListener("click", (event) => {
  const target = event.target as Element;
  const idea = target.closest<HTMLElement>("[data-idea]")?.dataset.idea;
  const part = target.closest<HTMLElement>("[data-add]")?.dataset.add;
  const recipe = target.closest<HTMLElement>("[data-recipe]")?.dataset.recipe;
  const recent = target.closest<HTMLElement>("[data-recent]")?.dataset.recent;
  const start = target.closest<HTMLElement>("[data-start]")?.dataset.start;
  const gone = target.closest<HTMLElement>("[data-delete-recipe]")?.dataset
    .deleteRecipe;
  if (gone) {
    void removeRecipe(gone);
    return;
  }
  if (idea) {
    leaveStart();
    showPanel("chat");
    const prompt = text(`start.idea.${idea}.prompt` as MessageKey);
    // A sticker needs its photo first: the message waits in the field for it.
    if (idea === "sticker") {
      input.value = prompt;
      fileInput.click();
      return;
    }
    // The words of an example are the user's to write: they are chosen in the field, so
    // that no paid answer draws a name that nobody has.
    const words = wordsToReplace(prompt);
    if (words) {
      input.value = prompt;
      input.dispatchEvent(new Event("input"));
      input.focus();
      input.setSelectionRange(words.from, words.to);
      return;
    }
    void send(prompt, []);
  } else if (part) {
    // A part that comes at once, as from the + menu.
    leaveStart();
    void run(part as MenuCommand);
  } else if (recipe) {
    leaveStart();
    runRecipe(recipe);
  } else if (start === "chat") {
    // The one field to type into: the chat's.
    showPanel("chat");
    input.focus();
  } else if (recent) {
    void window.app.openRecent(recent);
  } else if (start === "sample") {
    void window.app.project("sample");
  } else if (start === "blank") {
    leaveStart();
  }
});

// The search of commands, which Ctrl+K or ⌘K or the button of the title bar opens
// anywhere: it finds every command that runs on the selection now, from the menus, the
// "+", the inspector and the context menu, those used last first, and Enter runs it;
// what names no command goes to the chat.
const palette = document.querySelector("#palette") as HTMLDialogElement;
const paletteInput = document.querySelector(
  "#palette-input",
) as HTMLInputElement;
const paletteList = document.querySelector("#palette-list") as HTMLElement;
let paletteShown: PaletteEntry[] = [];
let paletteActive = 0;
// The commands used last, also after a restart: a convenience of this computer.
const RECENT_KEY = "promptline.commands.recent";
function recentCommands(): string[] {
  try {
    return recentOf(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"));
  } catch {
    return [];
  }
}
// The layer of the selection, which the commands of a layer act on from the search.
function selectedLayer(shown: Document): string | null {
  const first = stillThere(shown, selection)[0];
  return (
    shown.layers.find((layer) => first && layer.objects.includes(first))?.id ??
    null
  );
}
// What runs now: the menus as they are for the selection, and the buttons of the
// inspector for it, which shows its selection whichever panel is in front.
function offeredNow(): Offered {
  if (!current) {
    return { menus: [addMenu(locale)], acts: [] };
  }
  const layer = selectedLayer(current);
  const index = current.layers.findIndex((each) => each.id === layer);
  return {
    menus: [
      addMenu(locale),
      contextMenu(canvasMenuState(current), locale),
      ...(layer
        ? [layerMenu(index > 0, locale, index < current.layers.length - 1)]
        : []),
    ],
    acts: [
      ...inspector.querySelectorAll<HTMLElement>(
        "[data-act]:not([disabled]):not(.action-check input)",
      ),
    ].map((each) => each.dataset.act as string),
  };
}
// The commands offered while the search is open, worked out once for the drawing and
// its selection, which each key of the search asks for: a traced picture took it a while.
const offeredKept = new KeptLast<PaletteEntry[]>();
function paletteEntriesNow(): PaletteEntry[] {
  return offeredKept.of([current, selection, recipes, locale], () =>
    paletteEntries(offeredNow(), recipes, recentCommands(), locale),
  );
}
// A command of the search runs as its menu entry, its button or its key would.
function runCommand(id: CommandId) {
  try {
    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(usedNow(recentCommands(), id)),
    );
  } catch {
    // Without the storage, the search finds the commands in their order.
  }
  // A command of the search means the tab that shows, not the one whose menu was open.
  menuTab = null;
  if (id === "settings") {
    openSettings();
  } else if (id.startsWith("panel:")) {
    showPanel(id.slice("panel:".length) as Panel);
  } else if (id.startsWith("tool:")) {
    chooseTool(id.slice("tool:".length) as Tool);
  } else if (id.startsWith("file:")) {
    void window.app.project(id.slice("file:".length) as FileCommand);
  } else if (id.startsWith("act:")) {
    // A button of the inspector, also one in "More …": clicked as the user would; a
    // way of engraving chosen in its pop-up button.
    const name = id.slice("act:".length);
    const control = [
      ...inspector.querySelectorAll<HTMLElement>("[data-act]"),
    ].find((each) => each.dataset.act === name);
    if (control instanceof HTMLOptionElement) {
      const choice = control.parentElement as HTMLSelectElement;
      choice.value = control.value;
      choice.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      control?.click();
    }
  } else {
    if (id.startsWith("layer-") && current) {
      menuLayer = selectedLayer(current);
    }
    void run(id as MenuCommand);
  }
}
function showPalette() {
  paletteShown = searchPalette(paletteEntriesNow(), paletteInput.value, locale);
  paletteActive = Math.min(paletteActive, Math.max(0, paletteShown.length - 1));
  paletteList.innerHTML = paletteHtml(
    paletteShown,
    paletteActive,
    locale,
    appearance.platform === "darwin",
    bracketKeys(),
  );
  paletteInput.setAttribute(
    "aria-activedescendant",
    paletteShown.length > 0 ? `palette-${paletteActive}` : "",
  );
  paletteList
    .querySelector('[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
}
function openPalette() {
  // The inspector as it is now, whose buttons the search offers, and not as it waits for
  // the end of a press just before.
  panelPress.end();
  paletteInput.value = "";
  paletteActive = 0;
  showPalette();
  palette.showModal();
  paletteInput.focus();
}
function choosePalette(entry: PaletteEntry | undefined) {
  if (!entry) {
    return;
  }
  palette.close();
  switch (entry.kind) {
    case "ask":
      showPanel("chat");
      void send(entry.prompt, selectionItems());
      return;
    case "command":
      runCommand(entry.id);
      return;
    case "recipe":
      runRecipe(entry.id);
      return;
  }
}
paletteInput.addEventListener("input", () => {
  paletteActive = 0;
  showPalette();
});
paletteInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    paletteActive =
      (paletteActive + step + paletteShown.length) %
      Math.max(1, paletteShown.length);
    showPalette();
  } else if (event.key === "Enter") {
    event.preventDefault();
    choosePalette(paletteShown[paletteActive]);
  }
});
paletteList.addEventListener("click", (event) => {
  const at = (event.target as Element).closest<HTMLElement>("[data-at]")
    ?.dataset.at;
  if (at !== undefined) {
    choosePalette(paletteShown[Number(at)]);
  }
});
// The next search offers what runs then.
palette.addEventListener("close", () => offeredKept.forget());
// A click beside the palette closes it.
palette.addEventListener("click", (event) => {
  if (event.target === palette) {
    palette.close();
  }
});
addEventListener(
  "keydown",
  (event) => {
    if (
      event.key.toLowerCase() === "k" &&
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (palette.open) {
        palette.close();
      } else {
        openPalette();
      }
    }
  },
  true,
);

/** Has the machine cut, score or engrave the selection, on a layer that does so. */
async function setWork(process: Process) {
  if (current) {
    await commit(
      workEdit(
        current,
        stillThere(current, selection),
        process,
        freeName(current, processName(process, current, locale)),
        valuesOfProcess(
          current,
          null,
          process,
          modulesHere(),
          library.materials,
        ),
      ),
    );
  }
}
/** Shows where the power and speed of the selection come from: its layer, or the list of the materials. */
function showWorkLayer(material: boolean) {
  const layer = current && selectedLayer(current);
  showPanel("layers");
  const row = material
    ? materialSelect
    : [...layerList.querySelectorAll<HTMLElement>(".layer")].find(
        (each) => each.dataset.layer === layer,
      );
  row?.scrollIntoView({ block: "nearest" });
  (material
    ? materialSelect
    : row?.querySelector<HTMLElement>("select.process")
  )?.focus();
}

// A value typed into the inspector: Enter or leaving the field commits it as a step,
// and a value that the field doesn't take says why.
inspector.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  // The browser takes the value of a field that a redraw takes away, typed by half.
  if (!current || inspectorRedraw.drawing) {
    return;
  }
  inspectorRedraw.taken();
  // Refused before, it says so again below where the new value is wrong too.
  input.removeAttribute("aria-invalid");
  // A field of the stack of prints of a picture on the O1.
  const passInput = input.closest<HTMLInputElement>("[data-pass-field]");
  if (passInput) {
    passChange(passInput);
    return;
  }
  // What the machine does with the selection, which goes onto the layer that does it.
  if (input.name === "work") {
    void setWork(input.value as Process);
    return;
  }
  // The machine of the artboard, or of the plate shown, and the material that lies on it.
  if (input.name === "machine") {
    void commit(
      input.value.startsWith("plate-")
        ? plateActionEdit(current, plateShown, input.value)
        : actionEdit(current, input.value, measure, settings.machines),
    );
    return;
  }
  if (input.name === "sheet-material") {
    chooseMaterial(input.value);
    return;
  }
  // The way of engraving a picture, chosen in its pop-up button.
  if (input.name === "raster-mode") {
    engraveMode(current, input.value);
    return;
  }
  // The expression of a parameter, which every field that names it follows.
  if (input.name === "parameter-expression") {
    const name =
      input.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
    if (name) {
      commitParameter(input, parameterEdit(current, name, input.value));
    }
    return;
  }
  // Its name, which every formula with it takes over.
  if (input.name === "parameter-rename") {
    const name =
      input.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
    const to = input.value.trim();
    if (name) {
      const edit = renameParameterEdit(current, name, to);
      if (edit && typeof edit !== "string") {
        inspectorRedraw.renamed(name, to);
      }
      commitParameter(input, edit);
    }
    return;
  }
  // A new parameter waits for its button, or Enter in its value.
  if (input.name === "parameter-name") {
    return;
  }
  if (input.name === "parameter-new") {
    return;
  }
  // The quantity of the price, which the inspector reckons anew.
  if (input.name === "quantity") {
    quantity = Math.max(1, Math.round(Number(input.value)) || 1);
    showInspector(current, stillThere(current, selection));
    return;
  }
  // The distance of the contour waits for its buttons, and so do the gap and the radius.
  if (input.name === "offset") {
    contourDistance = input.value;
    return;
  }
  // So does the width of the bridges and connectors of letters.
  if (input.name === "letters-width") {
    return;
  }
  if (input.name === "constrain-length") {
    constrainLength = input.value;
    return;
  }
  if (input.name === "constrain-angle") {
    constrainAngle = input.value;
    return;
  }
  if (input.name === "constrain-distance") {
    constrainDistance = input.value;
    return;
  }
  // How many to spread along a side waits for its button.
  if (input.name === "spread-count") {
    spreadCount = input.value;
    return;
  }
  if (input.name === "spacing") {
    spacingGap = input.value;
    return;
  }
  if (input.name === "round-radius") {
    roundRadius = input.value;
    return;
  }
  // So does the space of a nesting, which says at once where the kerf needs more.
  if (input.name.startsWith("nest-")) {
    nestSpace = {
      ...nestSpace,
      [input.name.slice("nest-".length)]: input.value,
    };
    repaint();
    return;
  }
  // So do the numbers of a repeat.
  if (input.name.startsWith("repeat-")) {
    repeatFields = {
      ...repeatFields,
      [input.name.slice("repeat-".length)]: input.value,
    };
    return;
  }
  // Where along its side, and how far across it, the one object follows.
  if (input.name.startsWith("follow-")) {
    const id = stillThere(current, selection)[0] as string;
    const follows = current.objects[id]?.follows;
    const typed = parseMm(input.value);
    // An empty turn lets the angle go; anything else that isn't a number is refused.
    const next =
      follows && (typed !== null || input.value.trim() === "")
        ? followWith(
            follows,
            input.name.slice("follow-".length) as "at" | "offset" | "turn",
            typed,
          )
        : null;
    if (!next) {
      input.setAttribute("aria-invalid", "true");
      input.title = text("refused.follow");
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit({
      label: "Move an object along its side",
      operations: [{ type: "update-object", id, patch: { follows: next } }],
    });
    return;
  }
  // A slider of the adjustments, let go: the picture engraved so as one step.
  const slider = sliderKey(input.name);
  if (slider) {
    sliderHold.end();
    const id = stillThere(current, selection)[0] as string;
    // The steps of one slider in a row, as its arrow keys make them, undo takes back as one.
    sliding = nudgeRun(sliding, [id, slider], performance.now());
    void commitSlider({
      id,
      key: slider,
      value: valueOfSlider(slider, Number(input.value)),
      joins: sliding.key,
      tab: currentTab,
    });
    return;
  }
  // The adjustments of an engraved picture, which the page engraves anew.
  if (
    input.name === "threshold" ||
    input.name === "brightness" ||
    input.name === "contrast" ||
    input.name === "gamma" ||
    input.name === "sharpen" ||
    input.name === "linesPerMm" ||
    input.name === "cell"
  ) {
    const id = stillThere(current, selection)[0] as string;
    const picture = current.objects[id];
    const typed = parseMm(input.value);
    if (picture?.kind !== "image" || !picture.raster) {
      return;
    }
    const raster = { ...picture.raster, [input.name]: typed ?? Number.NaN };
    if (rasterProblem(raster)) {
      input.setAttribute("aria-invalid", "true");
      input.title = text("refused.raster");
      return;
    }
    input.removeAttribute("aria-invalid");
    void engraveChosen(id, raster);
    return;
  }
  // How much more the radius of a text is than that of the object it takes it from.
  if (input.name === "arcFrom-offset") {
    const id = stillThere(current, selection)[0] as string;
    const object = current.objects[id];
    const typed = parseMm(input.value);
    const arcFrom = object?.kind === "text" ? object.arcFrom : undefined;
    const made =
      arcFrom && typed !== null && Math.abs(typed) <= 1000
        ? radiusFrom(current, id, { ...arcFrom, offset: typed })
        : null;
    if (!made) {
      input.setAttribute("aria-invalid", "true");
      input.title = text("refused.arcFrom");
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(made);
    return;
  }
  // Where along its curve a text runs, and how far above it.
  if (input.name === "along-at" || input.name === "along-offset") {
    const id = stillThere(current, selection)[0] as string;
    const object = current.objects[id];
    const typed = parseMm(input.value);
    const along = object?.kind === "text" ? object.along : undefined;
    const next =
      along && typed !== null
        ? input.name === "along-at"
          ? typed >= 0 && typed <= 100
            ? { ...along, at: Math.round(typed * 10) / 1000 }
            : null
          : Math.abs(typed) <= 1000
            ? { ...along, offset: typed }
            : null
        : null;
    const made = next ? alongTo(id, next) : null;
    if (!made) {
      input.setAttribute("aria-invalid", "true");
      input.title = text("refused.along");
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(made);
    return;
  }
  // The angle of a bent text, from its slider, as one step when it is let go.
  if (input.name === "bend-angle") {
    sliderHold.end();
    const made = bendTo(snapBend(Number(input.value)));
    if (made) {
      void commit(made);
    }
    return;
  }
  // The angle typed beside the slider, at most a whole circle either way.
  if (input.name === "bend-degrees") {
    const typed = parseMm(input.value);
    const made =
      typed === null
        ? null
        : bendTo(Math.max(-MAX_BEND, Math.min(MAX_BEND, typed)));
    if (!made) {
      input.setAttribute("aria-invalid", "true");
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(made);
    return;
  }
  // The radius of a bent text, in the direction it bends.
  if (input.name === "bend-radius") {
    const id = stillThere(current, selection)[0] as string;
    const object = current.objects[id];
    const typed = parseMm(input.value);
    const edit =
      object?.kind === "text" && typed !== null && typed > 0
        ? textEdit(
            current,
            id,
            { arc: (object.arc ?? 0) < 0 ? -typed : typed },
            outline,
            {
              size: text("refused.size"),
              empty: text("refused.text"),
              layout: text("refused.lineHeight"),
            },
          )
        : text("refused.bend");
    if (typeof edit === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = edit;
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(edit);
    return;
  }
  // The words of a text, whose outline the font of the page gives: those of a text
  // just written join the step that wrote it, and an emptied text goes.
  if (input.name === "text") {
    const id = stillThere(current, selection)[0];
    const fresh = freshText?.id === id ? freshText : null;
    freshText = null;
    const edit = id
      ? wordsEdit(current, id, input.value, outline, {
          size: text("refused.size"),
          empty: text("refused.text"),
        })
      : null;
    if (typeof edit === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = edit;
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(edit && fresh ? { ...edit, joins: fresh.joins } : edit);
    return;
  }
  // The size and the layout of a text.
  if (
    input.name === "fontSize" ||
    input.name === "capHeight" ||
    input.name === "letterSpacing" ||
    input.name === "lineHeight" ||
    input.name === "arc"
  ) {
    const id = stillThere(current, selection)[0];
    const number = parseMm(input.value) ?? Number.NaN;
    const edit = id
      ? textEdit(
          current,
          id,
          input.name === "capHeight"
            ? { fontSize: sizeOfCaps(current.objects[id], number) }
            : { [input.name]: number },
          outline,
          {
            size: text("refused.size"),
            empty: text("refused.text"),
            layout: text("refused.lineHeight"),
          },
        )
      : null;
    if (typeof edit === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = edit;
      return;
    }
    input.removeAttribute("aria-invalid");
    void commit(edit);
    return;
  }
  // The place of the selected point of a path.
  if ((input.name === "pointX" || input.name === "pointY") && points) {
    const object = current.objects[points.id];
    const selected = points.selected;
    const anchor =
      selected && points.parts[selected.part]?.anchors[selected.index];
    const value = parseMm(input.value);
    if (!(object && selected && anchor && value !== null)) {
      input.setAttribute("aria-invalid", "true");
      return;
    }
    const world = toWorld(object.transform, anchor.at);
    const target: [number, number] =
      input.name === "pointX" ? [value, world[1]] : [world[0], value];
    const local = toLocal(object.transform, target);
    if (local) {
      const moved = dragPoint(points.parts, selected, local, false);
      // A path with constraints keeps them, the typed point staying where it was put.
      const constraints = pathConstraints(object);
      const next =
        (solver && constraints.length > 0
          ? constrainedParts(
              moved,
              constraints,
              [pointIndex(moved, selected.part, selected.index)],
              solver,
            )
          : null) ?? moved;
      points.parts = next;
      points.d = toPathData(next);
      void commit(pointsEdit(current, points.id, next, "Move a point"));
    }
    return;
  }
  // The angle of a linear gradient, in degrees.
  if (input.name === "gradientAngle") {
    const gradient = shownGradient();
    const angle = parseMm(input.value);
    if (gradient && angle !== null) {
      void commit(
        gradientEdit(current, selection, {
          ...gradient,
          angle: Math.round(angle * 100) / 100,
        }),
      );
    } else {
      input.setAttribute("aria-invalid", "true");
    }
    return;
  }
  // The picker of the system, from the picker of colours, sets its colour at once.
  const picker = input.closest<HTMLElement>(".color-picker");
  if (picker) {
    void chooseColor(
      picker.dataset.for as "fill" | "stroke" | "stop",
      input.value,
    );
    return;
  }
  // A field of the user's own machine changes the settings, not the drawing.
  if (
    input.name === "machineName" ||
    input.name === "machineFinest" ||
    input.name === "machineLines"
  ) {
    const machines = ownMachineField(
      current,
      settings.machines,
      input.name,
      input.value,
      locale,
    );
    if (typeof machines === "string") {
      input.setAttribute("aria-invalid", "true");
      input.title = machines;
      return;
    }
    input.removeAttribute("aria-invalid");
    input.defaultValue = input.value;
    void keepOwnMachines(machines, null);
    return;
  }
  // A number of a cake topper: the topper drawn anew in its font.
  const topper = topperChange(
    current,
    selection,
    input.name,
    input.value,
    locale,
  );
  if (typeof topper === "string") {
    input.setAttribute("aria-invalid", "true");
    input.title = topper;
    return;
  }
  if (topper) {
    input.removeAttribute("aria-invalid");
    input.defaultValue = input.value;
    void changeTopper(topper.group, topper.topper);
    return;
  }
  const edit = fieldEdit(
    current,
    selection,
    input.name as FieldKey,
    input.value,
    measure,
    locale,
    transformPath,
    keepRatio,
  );
  if (typeof edit === "string") {
    input.setAttribute("aria-invalid", "true");
    input.title = edit;
    return;
  }
  input.removeAttribute("aria-invalid");
  // The value is taken: the inspector shows it again as the document has it.
  input.defaultValue = input.value;
  if (edit) {
    void commit(edit);
  } else {
    repaint();
  }
});
inspector.addEventListener("submit", (event) => event.preventDefault());
/**
 * Says below each field of the inspector that refused its value why: the tooltip alone
 * reaches only a mouse that rests on the field, and neither the keyboard nor a finger.
 */
function showRefusals() {
  const refused = new Map(
    [
      ...inspector.querySelectorAll<HTMLInputElement>(
        '.field input[aria-invalid="true"]',
      ),
    ].map((input) => {
      // A field of a button beside it says only that its number isn't one, or is too small.
      const why =
        input.title ||
        (parseMm(input.value) !== null
          ? text("refused.size")
          : input.closest(".field-mm")
            ? text("refused.length", { example: formatNumber(locale, "12.5") })
            : text("refused.number", { example: "90" }));
      return [input.name, { input, why }] as const;
    }),
  );
  for (const line of inspector.querySelectorAll<HTMLElement>(
    ".field-refused",
  )) {
    const name = line.dataset.field ?? "";
    if (refused.get(name)?.why === line.textContent) {
      refused.delete(name);
    } else {
      line.remove();
    }
  }
  for (const [name, { input, why }] of refused) {
    const field = input.closest<HTMLElement>(".field") as HTMLElement;
    const said = document.createElement("p");
    said.className = "field-refused";
    said.dataset.field = name;
    said.setAttribute("role", "alert");
    said.textContent = why;
    // Below its row, whose other field, such as the height beside a width, stays there.
    const beside = field.nextElementSibling;
    (beside instanceof HTMLElement &&
    beside.matches(".field") &&
    beside.offsetTop === field.offsetTop
      ? beside
      : field
    ).after(said);
  }
}
// A press that left the field finds its button where it was, so the line waits for its end.
new MutationObserver(() => {
  if (!panelPress.holds("refusals", showRefusals)) {
    showRefusals();
  }
}).observe(inspector, {
  attributes: true,
  attributeFilter: ["aria-invalid"],
  subtree: true,
});

// The commands of the context menu and of their shortcuts. What copy keeps stays in
// the page, for this window.
let copied: Copied[] = [];
/** The tab of the drawing that they were copied from. */
let copiedIn: number | null = null;
/**
 * What the clipboard holds for what Promptline copied last, to know its own copy again:
 * its SVG, or what lay there before where that didn't fit onto it.
 */
let clipboardOwn: Promise<string | null> = Promise.resolve(null);
/** Puts the SVG of what was copied onto the clipboard; the mark of what lies there then. */
async function keepOnClipboard(svg: string): Promise<string | null> {
  const kept = await window.app.writeClipboard(svg).catch(() => false);
  return kept ? svg : clipboardMark(await window.app.readClipboard());
}
async function run(command: MenuCommand) {
  // A command acts on the newest document, also right after a step of the agent.
  documents.flush();
  if (!current) {
    return;
  }
  switch (command) {
    case "undo":
    case "redo":
      await window.app[command]();
      return;
    case "refer":
      // A group whose members are all selected goes as the group, the rest one by one.
      refer(namedUnits(current, stillThere(current, selection)));
      return;
    case "copy":
    case "cut":
      if (selection.length === 0) {
        return;
      }
      copied = copyOf(current, selection);
      copiedIn = shownTab;
      // Other drawing programs paste it as SVG.
      clipboardOwn = keepOnClipboard(clipboardSvg(current, selection)).catch(
        () => null,
      );
      if (command === "cut") {
        await commit(removeEdit(current, selection));
      }
      return;
    case "paste-in-place": {
      // What Promptline copied, right where it was.
      const made = pasteEdit(current, copied, 0, copiedIn !== shownTab);
      if (made) {
        await commit(made.edit);
        selection = made.ids;
        repaint();
      }
      return;
    }
    case "paste":
    case "duplicate": {
      // What another program copied since comes before what Promptline copied.
      // A copy just made is on it first, however fast the keys come.
      const own = command === "paste" ? await clipboardOwn : null;
      const pasted =
        command === "paste" ? await window.app.readClipboard() : null;
      const source = pasted ? pasteSource(pasted, own) : "own";
      // Files copied in a file manager come in as those dropped onto the window do.
      if (pasted && source === "files") {
        await takeFiles(
          pasted.files.map((_name, at) => () => window.app.pasteFile(at)),
        );
        return;
      }
      // A PDF comes in as an import does, its paths true to size on layers by colour.
      if (source === "pdf") {
        await window.app.pastePdf();
        return;
      }
      const foreign =
        source === "svg"
          ? { shapes: importSvg(pasted?.svg ?? "").shapes }
          : source === "picture"
            ? { shapes: [], picture: pasted?.picture ?? null }
            : null;
      const made =
        command === "paste"
          ? foreign
            ? pastedEdit(current, foreign)
            : pasteEdit(
                current,
                copied,
                settings.copyOffset,
                copiedIn !== shownTab,
              )
          : duplicateEdit(current, selection, settings.copyOffset);
      if (made) {
        await commit(made.edit);
        // The copies become the selection, once the document has them.
        selection = made.ids;
        repaint();
      }
      return;
    }
    case "delete":
      await commit(removeEdit(current, selection));
      return;
    case "select-all":
      selection = selectAll(current);
      repaint();
      return;
    case "export-selection":
      await window.app.exportSelection(stillThere(current, selection));
      return;
    case "select-same-color":
    case "select-same-process":
      selection = selectSame(
        current,
        selection,
        command === "select-same-color" ? "color" : "process",
      );
      repaint();
      return;
    case "copy-style":
      styleCopied = copiedStyle(current, selection);
      return;
    case "paste-style":
      if (styleCopied) {
        await commit(pasteStyleEdit(current, selection, styleCopied));
      }
      return;
    case "layer-select":
      selection = layerObjects(current, menuLayer as string);
      repaint();
      return;
    case "layer-duplicate": {
      const made = duplicateLayerEdit(current, menuLayer as string, text);
      if (made) {
        await commit(made.edit);
      }
      return;
    }
    case "layer-merge-down":
      await commit(mergeDownEdit(current, menuLayer as string));
      return;
    case "layer-rename":
      // The same field as a double click on its name.
      showPanel("layers");
      layerList
        .querySelector(
          `li.layer[data-layer="${CSS.escape(menuLayer as string)}"] .name`,
        )
        ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
      return;
    case "layer-up":
    case "layer-down":
      await commit(
        stepLayerEdit(
          current,
          menuLayer as string,
          command === "layer-up" ? "up" : "down",
        ),
      );
      return;
    case "front":
    case "forward":
    case "backward":
    case "back":
      await commit(arrangeEdit(current, selection, command));
      return;
    case "break-apart": {
      const made = breakApartEdit(current, stillThere(current, selection));
      if (made) {
        selection = made.ids;
        await commit(made.edit);
      }
      return;
    }
    case "fill-holes":
    case "fill-hole-here":
    case "remove-subpath-here": {
      // All the holes of the selection, or the hole or the part of the right click.
      const at = command === "fill-holes" ? null : menuPoint;
      if (command !== "fill-holes" && at === null) {
        return;
      }
      const selected = stillThere(current, selection);
      const pick = at === null ? {} : { at: [at] };
      const made =
        command === "remove-subpath-here"
          ? removeSubpathsEdit(current, selected, pick)
          : fillHolesEdit(current, selected, pick);
      if (made) {
        // A text whose holes are filled becomes a path in its place.
        selection = [...new Set([...selected, ...made.ids])];
        await commit(made.edit);
      }
      return;
    }
    case "peel-tabs":
      addPeelTabs();
      return;
    case "join": {
      const made = joinEdit(current, stillThere(current, selection));
      if (made) {
        selection = [made.id];
        await commit(made.edit);
      }
      return;
    }
    case "normalize-paths": {
      // Holes open, ends joined, and no line twice; a path left without a line goes.
      const made = normalizeEdit(current, stillThere(current, selection));
      if (made) {
        selection = stillThere(current, selection).filter(
          (id) => !made.removed.includes(id),
        );
        await commit(made);
      }
      return;
    }
    case "depth-map":
    case "depth-map-local":
      await makeDepth("local");
      return;
    case "depth-map-picture-model":
      await makeDepth("picture-model");
      return;
    case "compare-engraving": {
      const only = stillThere(current, selection);
      if (
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
      ) {
        openCompare(only[0] as string);
      }
      return;
    }
    case "cut-out-object": {
      // The object under the right click, as SAM sees it, alone on the picture.
      const only = stillThere(current, selection);
      const id = only[0] as string;
      const picture = current.objects[id];
      const point =
        only.length === 1 && picture?.kind === "image" && menuPoint
          ? pointOnPicture(picture, menuPoint)
          : null;
      if (point) {
        await pictureStep(
          id,
          async (shown) => stepOf(await objectStep(shown, id, point, "whole")),
          () => {},
          () => {},
        );
      }
      return;
    }
    case "read-text": {
      // The lines of the picture written as texts in its place, read by Tesseract here;
      // the main process makes the step, and the bar says how it ended.
      const only = stillThere(current, selection);
      if (
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
      ) {
        await window.app.readTextHere(only[0] as string);
      }
      return;
    }
    case "remove-background": {
      const only = stillThere(current, selection);
      const id = only[0] as string;
      if (only.length === 1) {
        // The bar says why ISNet cut nothing out.
        await pictureStep(
          id,
          async (shown) =>
            stepOf(await backgroundStep(shown, id, BACKGROUND_TOLERANCE, 1)),
          () => {},
          () => {},
        );
      }
      return;
    }
    case "smooth-paths": {
      // The steps of pixels and jagged lines become curves, within a tolerance from their steps.
      await smoothPaths(current, stillThere(current, selection));
      return;
    }
    case "edit-points": {
      const only = stillThere(current, selection);
      if (only.length === 1) {
        await startPoints(only[0] as string);
      }
      return;
    }
    case "qr-code":
      openCodeSheet("qr");
      return;
    case "barcode":
      openCodeSheet("code128");
      return;
    case "stamp":
      openStampSheet();
      return;
    case "icon":
      void openIconSheet();
      return;
    case "template":
      void openTemplateSheet();
      return;
    case "tab-close":
      void window.app.closeTab(menuTab ?? shownTab ?? 0);
      return;
    case "tab-close-others":
      void window.app.tabAction("close-others", menuTab ?? shownTab ?? 0);
      return;
    case "tab-duplicate":
      void window.app.tabAction("duplicate", menuTab ?? shownTab ?? 0);
      return;
    case "tab-reopen":
      void window.app.project("reopen-tab");
      return;
    case "import":
      await comingIn(() => window.app.project("import"));
      return;
    case "shortcuts":
      openShortcuts();
      return;
    case "report-problem":
      void openProblemSheet();
      return;
    case "prepare-order":
      openOrderSheet();
      return;
    case "quote":
      openQuoteSheet();
      return;
    case "device-offset":
      openOffsetSheet();
      return;
    case "device-test":
      void actInTests({ do: "list" });
      return;
    case "series":
      openSeriesSheet();
      return;
    case "phone":
      void openPhoneSheet();
      return;
    case "chat-find":
      openChatFind();
      return;
    case "chat-media":
      openMediaSheet();
      return;
    case "devices":
      void openLaserSheet();
      return;
    case "materials":
      openMaterialsSheet();
      return;
    case "solidcraft":
      void buildInSolidcraft();
      return;
    case "model3d":
      void openModelSheet("");
      return;
    case "crystal3d":
      void openCrystalSheet();
      return;
    case "finger-box":
      openBoxSheet();
      return;
    case "mechanism":
      void openMechanismSheet();
      return;
    case "living-hinge":
      void openLivingSheet();
      return;
    case "stretch":
      void openStretchSheet();
      return;
    case "keep-slots":
      void openSlotsSheet();
      return;
    case "assemble":
      void assembleIn3d();
      return;
    case "folding-box":
      openFoldingSheet("box");
      return;
    case "card":
      openFoldingSheet("card");
      return;
    case "envelope":
      openFoldingSheet("envelope");
      return;
    case "papercraft":
      void openPapercraftSheet();
      return;
    case "flat-parts":
      void openFlatSheet();
      return;
    case "cake-topper":
      openTopperSheet();
      return;
    case "registration":
      selection = [];
      void commit(
        registrationEdit(
          current,
          DEFAULT_REGISTRATION,
          text("registration.layer"),
          plateSheet(current, plateShown),
        ),
      );
      return;
    case "align-marks":
      placeMarks();
      return;
    case "remove-align-marks": {
      const removed = removeMarksEdit(current);
      if (removed) {
        selection = [];
        void commit(removed);
      }
      return;
    }
    case "test-grid":
      // A sheet asks what the test tries: the material, the process, its powers and
      // its speeds.
      openGridSheet();
      return;
    case "kerf-test":
      // A sheet asks which material, and the kerfs that the slots stand for.
      openKerfSheet();
      return;
    case "apply-kerf":
      // The measured kerf of the drawing's material, to the design, once asked.
      void applyMaterialKerf("drawing");
      return;
    case "save-cell-preset":
      // The cell of a material test that was clicked, its values kept as a preset.
      openCellPresetSheet();
      return;
    case "inlay":
      // A sheet asks for the materials, their kerfs and the fit.
      openInlaySheet();
      return;
    case "puzzle": {
      // Over the picture selected, else over an area where the pointer is.
      const only = stillThere(current, selection);
      const picture =
        only.length === 1 &&
        current.objects[only[0] as string]?.kind === "image"
          ? (only[0] as string)
          : null;
      const [x, y] = pointer ?? [50, 50];
      await sheetsLoaded();
      const made = puzzleEdit(
        current,
        picture ? { picture } : { x, y, width: 100, height: 75 },
        PUZZLE_DEFAULTS,
        text("process.cut"),
      );
      selection = [made.id];
      await commit(made);
      return;
    }
    case "polygon":
    case "star":
    case "hinge":
    case "gear":
    case "dovetail":
    case "tslot":
    case "tag":
    case "coaster":
    case "slot": {
      const edit = generatedEdit(current, command, pointer ?? [50, 50]);
      const added = edit?.operations[0];
      if (added?.type === "add-object") {
        selection = [added.object.id];
      }
      await commit(edit);
      return;
    }
    case "group":
      await commit(
        groupEdit(
          current,
          stillThere(current, selection),
          freeName(current, text("groups.base")),
        ),
      );
      return;
    case "ungroup":
      await commit(ungroupEdit(current, stillThere(current, selection)));
      return;
    case "union":
    case "subtract":
    case "intersect":
    case "exclude":
      await combine(command);
      return;
    case "flip-horizontal":
    case "flip-vertical": {
      const frame = selectionFrame();
      if (frame) {
        await commit(
          flipEdit(
            current,
            stillThere(current, selection),
            frame,
            command === "flip-horizontal" ? "horizontal" : "vertical",
            transformPath,
          ),
        );
      }
      return;
    }
    case "zoom-fit":
      fitArtboard();
      return;
    case "zoom-selection":
      zoomToSelection();
      return;
    case "zoom-actual":
      // The real size, about the middle of the canvas.
      if (view) {
        repaint(zoomedView(current, view, "actual"));
      }
      return;
    case "grid":
      gridButton.click();
      return;
    case "snap":
      snapButton.click();
      return;
    case "clear-guides":
      await commit({
        label: "Clear the guides",
        operations: [{ type: "set-guides", guides: [] }],
      });
      return;
    case "outline-view":
      outlineButton.click();
      return;
    case "material-view":
      lookButton.click();
      return;
    case "photo-view":
      photoButton.click();
      return;
    case "found-view":
      foundButton.click();
      return;
    case "remove-photo":
      await removePhoto();
      return;
    case "live-view":
      liveButton.click();
      return;
    case "save-preview":
      await savePreview();
      return;
    case "keep-holders":
      await keepHolders();
      return;
    case "outline-piece":
    case "outline-pieces": {
      // The piece of the right click, or every piece, as paths selected after.
      const number =
        command === "outline-piece" && menuPoint
          ? pieceAt(canvasBed(current), menuPoint)
          : null;
      if (command === "outline-piece" && number === null) {
        return;
      }
      const made = pieceOutlinesEdit(
        current,
        number === null ? undefined : [number],
        undefined,
        bedShapeNames(),
      );
      selection = made.ids;
      await commit(made);
      return;
    }
  }
}
window.app.onMenuCommand((command) => void run(command));

/** The names of the areas and paths of the photo of the bed, in the language of the window. */
function bedShapeNames(): BedShapeNames {
  return { holder: text("bed.holderName"), outline: text("bed.outlineName") };
}

/**
 * Keeps the holders that the photo of the bed found free, those that no area keeps
 * free yet, as one step that undo takes back; how many areas it added.
 */
async function keepHolders(): Promise<number> {
  if (!current?.bed?.holders?.length) {
    return 0;
  }
  const made = keepHoldersFreeEdit(
    current,
    undefined,
    undefined,
    bedShapeNames(),
  );
  if (made.ids.length > 0) {
    await commit(made);
  }
  return made.ids.length;
}

// A right click on a layer opens its menu: select its objects, duplicate it, merge it down.
let menuLayer: string | null = null;
document.querySelector("#layers")?.addEventListener("contextmenu", (event) => {
  const row = (event.target as Element).closest<HTMLElement>("li[data-layer]");
  if (!(row && current)) {
    return;
  }
  event.preventDefault();
  menuLayer = row.dataset.layer as string;
  const index = current.layers.findIndex((layer) => layer.id === menuLayer);
  void window.app.contextMenu(
    layerMenu(index > 0, locale, index < current.layers.length - 1),
  );
});

// What the next click on the canvas takes for an object, after its button in the
// inspector: a side of a path that it follows, another object whose centre it keeps, a
// curve that a text runs along, or an object whose radius a text takes. One choice at a
// time: another button, or a choice on the bed, takes the place of the one before.
interface CanvasPick {
  readonly kind: "follow" | "centre" | "along" | "arcFrom";
  /** The object that waits for the click. */
  readonly id: string;
}
let canvasPick: CanvasPick | null = null;
/** Its button, and whether it was pressed before, as that of a text that runs along a curve is. */
let pickButton: { button: HTMLElement; pressed: string | null } | null = null;
/** The mark of where an object that follows would go on the side under the pointer. */
let followHover: ConstraintMark | null = null;
/** Begins a choice for the selected object, its button pressed until the click or Escape. */
function pickOnCanvas(
  kind: CanvasPick["kind"],
  button: HTMLElement,
  hint: MessageKey,
) {
  endPick();
  endBedPick();
  const id = current ? stillThere(current, selection)[0] : undefined;
  canvasPick = id ? { kind, id } : null;
  pickButton = { button, pressed: button.getAttribute("aria-pressed") };
  button.setAttribute("aria-pressed", "true");
  showPickHint(text(hint));
}
/** Ends the choice for an object, where one waits for its click. */
function endPick() {
  canvasPick = null;
  followHover = null;
  pickHover = null;
  if (pickButton?.pressed) {
    pickButton.button.setAttribute("aria-pressed", pickButton.pressed);
  } else {
    pickButton?.button.removeAttribute("aria-pressed");
  }
  pickButton = null;
  // The choice of a place on the bed is of the machine, not of the drawing: it stays.
  if (!(tracePicking || measurePicking)) {
    showPickHint(null);
  }
}
/** Gives up the choice of a place on the bed: of a blank to trace, or of where the red dot measures. */
function endBedPick() {
  tracePicking = false;
  measurePicking = false;
  measurePoints = null;
  delete canvas.dataset.measuring;
}
/** The object under the pointer for a choice, within 6 pixels of its outline at every zoom. */
function pickHit(event: PointerEvent): string | null {
  return view && current
    ? objectAt(
        current,
        pointIn(event, view),
        (6 * window.devicePixelRatio) / view.scale,
        measure,
        boxKnown,
      )
    : null;
}
/** The step that a click on an object at a point makes of a choice; null where it takes none. */
function pickedStep(
  shown: Document,
  { kind, id }: CanvasPick,
  hit: string,
  point: [number, number],
): Edit | null {
  if (kind === "follow") {
    const side = nearestSide(shown.objects[hit] as DrawObject, point);
    return side
      ? {
          label: "Keep an object on a side",
          operations: [
            {
              type: "update-object",
              id,
              patch: { follows: { id: hit, side: side.side, at: side.at } },
            },
          ],
        }
      : null;
  }
  if (kind === "centre") {
    return {
      label: "Keep an object on the centre of another",
      operations: [
        {
          type: "update-object",
          id,
          patch: { centres: { id: hit }, follows: undefined },
        },
      ],
    };
  }
  if (kind === "along") {
    // The middle of the text goes where the curve was clicked.
    const at = shareAt(shown, { id: hit }, point);
    return at === null ? null : alongTo(id, { id: hit, at });
  }
  const object = shown.objects[id];
  return object?.kind === "text"
    ? radiusFrom(shown, id, {
        id: hit,
        ...((object.arc ?? 0) < 0 ? { down: true } : {}),
      })
    : null;
}
canvas.addEventListener(
  "pointerdown",
  (event) => {
    if (!(canvasPick && view && current && event.button === 0)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const hit = pickHit(event);
    const made =
      hit && hit !== canvasPick.id
        ? pickedStep(current, canvasPick, hit, pointIn(event, view))
        : null;
    // A click on nothing that it takes leaves the choice as it is.
    if (made) {
      endPick();
      void commit(made);
    }
  },
  true,
);
// The object under the pointer that a click would take lights up: a side, a curve with a
// radius, any curve, or any other object; with the mark of where one that follows goes.
canvas.addEventListener("pointermove", (event) => {
  const pick = canvasPick;
  if (!(pick && view && current)) {
    return;
  }
  const shown = current;
  const hit = pickHit(event);
  const takes = (id: string) =>
    pick.kind === "arcFrom"
      ? radiusOf(shown, id) !== null
      : pick.kind === "along"
        ? curveOf(shown, { id }) !== null
        : pick.kind === "follow"
          ? nearestSide(shown.objects[id] as DrawObject, [0, 0]) !== null
          : true;
  const next = hit && hit !== pick.id && takes(hit) ? hit : null;
  const mark =
    pick.kind === "follow"
      ? pickMark(shown, pick.id, hit, pointIn(event, view), locale)
      : null;
  if (
    next !== pickHover ||
    JSON.stringify(mark) !== JSON.stringify(followHover)
  ) {
    pickHover = next;
    followHover = mark;
    repaint();
  }
});
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && canvasPick) {
    endPick();
    repaint();
  }
});

// The click on a blank on the scan under the drawing that Trace blank waits for: the
// blank is traced exactly along its rim, the canvas showing it grow, and the sheet
// says what came of it.
let tracePicking = false;
canvas.addEventListener(
  "pointerdown",
  (event) => {
    if (!(tracePicking && view && event.button === 0)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const [x, y] = pointIn(event, view);
    tracePicking = false;
    showPickHint(null);
    void laserCall(
      "laser.o1Tracing",
      () => window.app.printer.trace([x, y]),
      (traced) => tracedText(traced, locale),
    ).then(() => {
      sheetAfterMosaic = true;
      sheetAgain();
    });
  },
  true,
);
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && tracePicking) {
    tracePicking = false;
    showPickHint(null);
  }
});

// A right click selects what is under the pointer, as a left click does, unless it is
// selected already, and opens the menu of the selection, or of the canvas.
canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (!(view && current)) {
    return;
  }
  const hit = objectAt(
    current,
    pointIn(event, view),
    (4 * window.devicePixelRatio) / view.scale,
    measure,
    boxKnown,
  );
  if (hit === null || !selection.includes(hit)) {
    selection = hit === null ? [] : withGroups(current, [hit]);
    repaint();
  }
  // A right click on a cell of a material test picks it, as a click does.
  const cell = testCellOf(current, hit) ? hit : null;
  if (cell !== pickedCell) {
    pickedCell = cell;
    repaint();
  }
  menuPoint = pointIn(event, view);
  void window.app.contextMenu(
    menuHere(
      pricedItems(
        contextMenu(canvasMenuState(current, menuPoint), locale),
        settings.pictureModel,
        text,
      ),
      bracketKeys(),
    ),
  );
});
/**
 * Where the last right click on the canvas was, in mm: the hole or the part of a path
 * there is the one that the menu fills or removes.
 */
let menuPoint: [number, number] | null = null;
/**
 * What the context menu of the canvas depends on, which the palette lists too: with the
 * point of a right click, whether a hole or a part of a path lies there.
 */
/** Whether a point of the artboard lies on the one picture selected. */
function onPictureSelected(
  shown: Document,
  at: [number, number] | null,
): boolean {
  const picture =
    selection.length === 1 ? shown.objects[selection[0] as string] : undefined;
  return (
    at !== null &&
    picture?.kind === "image" &&
    pointOnPicture(picture, at) !== null
  );
}
function canvasMenuState(
  shown: Document,
  at: [number, number] | null = null,
): MenuState {
  const selected = stillThere(shown, selection);
  return {
    selected: selection.length,
    canPaste: copied.length > 0,
    canPasteStyle: styleCopied !== null,
    gridShown,
    snapping,
    guides: (shown.guides ?? []).length > 0,
    outlineView,
    materialView,
    liveView: livePaired ? liveOnCanvas : undefined,
    grouped: selection.some((id) => Boolean(shown.objects[id]?.group)),
    breakable: breakable(shown, selection),
    holes: hasHoles(shown, selected),
    holeHere: at !== null && pickable(shown, selected, at, true),
    partHere: at !== null && pickable(shown, selected, at, false),
    joinable: joinable(shown, selection),
    paths: selection.some((id) => shown.objects[id]?.kind === "path"),
    stretchable:
      selection.length === 1 &&
      shown.objects[selection[0] as string]?.kind === "path",
    picture:
      selection.length === 1 &&
      shown.objects[selection[0] as string]?.kind === "image",
    pictureHere: onPictureSelected(shown, at),
    depthMap:
      selection.length === 1
        ? depthOf(shown.objects[selection[0] as string])
        : undefined,
    texts: selected.some((id) => shown.objects[id]?.kind === "text"),
    peelable:
      machineOf(shown.artboard)?.id === "c1" &&
      peelable(shown, stillThere(shown, selection)).length > 0,
    inlay: inlayShapes(shown, selected).length > 0,
    editable:
      selection.length === 1 &&
      ["rect", "ellipse", "path"].includes(
        shown.objects[selection[0] as string]?.kind ?? "",
      ),
    testCell: at !== null && testCellOf(shown, pickedCell) !== null,
    // What was found on the photo, only while the canvas shows it.
    pieceHere:
      bedView.found && at !== null && pieceAt(canvasBed(shown), at) !== null,
    pieces: bedView.found && (shown.bed?.pieces?.length ?? 0) > 0,
    holders: bedView.found && freeHolders(shown).length > 0,
    photoView: shown.bed?.photo ? bedView.photo : undefined,
    foundView: bedFound(shown.bed) ? bedView.found : undefined,
    removable: photoRemoval(shown.bed) !== null,
  };
}

/** Whether text of the page is marked, such as a message of the chat. */
function textMarked(): boolean {
  const marked = getSelection();
  return marked !== null && !marked.isCollapsed && marked.toString() !== "";
}
// A click on the canvas leaves text marked elsewhere, so that copy copies the drawing.
canvas.addEventListener("pointerdown", () => getSelection()?.removeAllRanges());
// On macOS, copy, cut and paste come from the menu Edit of the menu bar, as events of
// the clipboard; outside a field of text, they act on the canvas, but marked text
// copies as text.
if (appearance.platform === "darwin") {
  for (const kind of ["copy", "cut", "paste"] as const) {
    document.addEventListener(kind, (event) => {
      const target = event.target;
      if (
        (target instanceof Element && target.matches("input, textarea")) ||
        (kind === "copy" && textMarked())
      ) {
        return;
      }
      event.preventDefault();
      void run(kind);
    });
  }
}

// The picker of colours: a click on the swatch of a colour opens it under its field,
// with none, the palette and the picker of the system; a choice is one step, as typing
// the colour is, and Escape or a click elsewhere closes it.
function closePicker() {
  inspector.querySelector(".color-picker")?.remove();
}
async function chooseColor(field: "fill" | "stroke" | "stop", color: string) {
  closePicker();
  if (field === "stop") {
    const gradient = shownGradient();
    if (current && gradient && selectedStop !== null) {
      await commit(
        gradientEdit(
          current,
          selection,
          recolored(gradient, selectedStop, color.toLowerCase()),
        ),
      );
    }
    return;
  }
  if (current) {
    const edit = fieldEdit(current, selection, field, color, measure, locale);
    if (edit && typeof edit !== "string") {
      await commit(edit);
    }
  }
}
// The groups of the inspector that are open, as they were left, also after a restart:
// a convenience of this computer, which works without it, all of them closed.
const GROUPS_KEY = "promptline.inspector.open";
function openGroups(): ReadonlySet<string> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? "[]");
    return new Set(
      Array.isArray(kept)
        ? kept.filter((each) => (GROUPS as readonly unknown[]).includes(each))
        : [],
    );
  } catch {
    return new Set();
  }
}
// A picture engraved by the page, which has CanvasKit, or as it came; a new mode keeps
// the adjustments, Invert swaps light and dark, and Reset takes the adjustments back.
function engraveMode(shown: Document, mode: string) {
  const id = stillThere(shown, selection)[0] as string;
  const picture = shown.objects[id];
  const before = picture?.kind === "image" ? picture.raster : undefined;
  const raster =
    mode === "reset"
      ? before
        ? unadjusted(before)
        : null
      : mode === "none"
        ? null
        : mode === "optimize"
          ? // What suits a laser, on a dark material where it was inverted, at
            // the lines that it had.
            {
              ...engravingRaster(before?.invert ? "dark" : "light"),
              ...(before?.linesPerMm ? { linesPerMm: before.linesPerMm } : {}),
            }
          : mode === "invert" || mode === "levels"
            ? before
              ? { ...before, [mode]: !before[mode] }
              : null
            : ({ ...before, mode } as Raster);
  void engraveChosen(id, raster);
}

// "More …" opens or closes below the buttons, and stays so for the next selection.
function toggleMore(button: HTMLElement) {
  const opened = button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(opened));
  const area = inspector.querySelector<HTMLElement>("#more-actions");
  if (area) {
    area.hidden = !opened;
  }
  const open = new Set(openGroups());
  if (opened) {
    open.add("more");
  } else {
    open.delete("more");
  }
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify([...open]));
  } catch {
    // Without the storage, "More …" stays as it is until the next selection.
  }
}

// The parameters under a field that takes a formula, as "=" begins one or a name in it
// is typed: those whose names fit, the first marked, which a click, Enter or Tab puts
// in place of what is typed of it. The field keeps its focus, so that Enter or leaving
// it takes the formula, as typing does.
let variablesMenu: HTMLElement | null = null;
let completing: {
  field: HTMLInputElement;
  start: number;
  items: Variable[];
  active: number;
} | null = null;
function closeVariables() {
  variablesMenu?.remove();
  variablesMenu = null;
  completing = null;
}
function showVariables() {
  if (!completing) {
    return;
  }
  if (!variablesMenu) {
    const menu = document.createElement("div");
    menu.className = "variables-menu glass";
    menu.setAttribute("role", "listbox");
    // A press on the list keeps the cursor in the field.
    menu.addEventListener("mousedown", (event) => event.preventDefault());
    menu.addEventListener("click", (event) => {
      const item = (event.target as Element).closest<HTMLElement>(
        "[data-insert]",
      );
      if (item && completing) {
        insertCompletion(
          completing.items.findIndex(
            (each) => each.name === item.dataset.insert,
          ),
        );
      }
    });
    document.body.append(menu);
    variablesMenu = menu;
  }
  variablesMenu.innerHTML = variablesMenuHtml(
    completing.items,
    locale,
    completing.active,
  );
  const box = completing.field.getBoundingClientRect();
  variablesMenu.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - 328))}px`;
  variablesMenu.style.top = `${box.bottom + 4}px`;
}
/** Offers the parameters whose names fit what is typed before the cursor of a field. */
function offerVariables(field: HTMLInputElement) {
  const caret = field.selectionStart ?? field.value.length;
  const typed = typedName(
    field.value,
    caret,
    field.dataset.formula === "field",
  );
  const own =
    field.name === "parameter-expression"
      ? (field.closest<HTMLElement>("[data-parameter]")?.dataset.parameter ??
        null)
      : null;
  const items =
    typed && current
      ? matchingVariables(variablesOf(current, locale, own), typed.typed)
      : [];
  if (!typed || items.length === 0) {
    closeVariables();
    return;
  }
  const before = completing?.field === field ? completing.active : 0;
  completing = {
    field,
    start: typed.start,
    items,
    active: Math.min(before, items.length - 1),
  };
  showVariables();
}
/** Puts the parameter of the list in place of what is typed of its name. */
function insertCompletion(index: number) {
  const chosen = completing?.items[index];
  if (!(completing && chosen)) {
    return;
  }
  const { field, start } = completing;
  const caret = field.selectionStart ?? field.value.length;
  field.value = `${field.value.slice(0, start)}${chosen.name}${field.value.slice(caret)}`;
  field.setSelectionRange(
    start + chosen.name.length,
    start + chosen.name.length,
  );
  closeVariables();
  // Set by the page, the value takes leaving the field, or Enter, to commit.
  inspectorRedraw.typed(field);
  takenOnLeaving(field);
}
inspector.addEventListener("input", (event) => {
  const field = event.target;
  inspectorRedraw.typed(field);
  if (field instanceof HTMLInputElement && field.dataset.formula) {
    offerVariables(field);
  }
});
/** Whether the outlines of letters are being made, which a second press then leaves be. */
let changingLetters = false;
/**
 * The step of a button of the letters for the selection, whose outlines the workers may
 * take a while to make: made again where the drawing changed meanwhile. False where
 * nothing of the selection takes it.
 */
async function changeLetters(
  button: HTMLElement,
  make: (shown: Document, ids: string[]) => Promise<Edit | string>,
): Promise<boolean> {
  if (changingLetters) {
    return true;
  }
  changingLetters = true;
  button.setAttribute("aria-busy", "true");
  try {
    const chosen = selection;
    const tab = currentTab;
    let shown = current;
    // In the drawing of another tab, the same ids name other objects.
    while (shown && currentTab === tab) {
      const made = await make(shown, stillThere(shown, chosen));
      if (current === shown) {
        if (typeof made === "string") {
          return false;
        }
        void commit(made);
        return true;
      }
      shown = current;
    }
    return true;
  } finally {
    changingLetters = false;
    button.removeAttribute("aria-busy");
  }
}
inspector.addEventListener("focusout", (event) => {
  if (completing && event.target === completing.field) {
    closeVariables();
  }
});
inspector.addEventListener("click", (event) => {
  const target = event.target as Element;
  const more = target.closest<HTMLElement>("button[data-more]");
  if (more) {
    toggleMore(more);
    return;
  }
  // The chain in the width: a typed width or height keeps the proportions, or not.
  if (target.closest("button[data-ratio]")) {
    event.preventDefault();
    keepRatio = !keepRatio;
    repaint();
    return;
  }
  // A button below the fields, such as a size of the artboard, or the box of a helper
  // or of an area kept free, which acts at once; the other boxes qualify a button.
  const act = target.closest<HTMLElement>(
    'button[data-act], input[data-act="helper"], input[data-act="reserved"]',
  );
  if (act && current) {
    const what = act.dataset.act as string;
    if (what === "work:layer" || what === "work:material") {
      showWorkLayer(what === "work:material");
    } else if (what.startsWith("pass:")) {
      void passClick(what);
    } else if (what.startsWith("parameter:")) {
      changeParameter(what, act);
    } else if (what.startsWith("gradient:")) {
      void changeGradient(what.slice("gradient:".length));
    } else if (what.startsWith("box:")) {
      const edit = boxActionEdit(current, selection, what, locale);
      void commit(typeof edit === "string" ? null : edit);
    } else if (what.startsWith("folding:")) {
      void commit(foldingActionEdit(current, selection, what));
    } else if (what === "test:preset") {
      openCellPresetSheet();
    } else if (what.startsWith("test:kerf:")) {
      void keepTestKerf(Number(what.slice("test:kerf:".length)));
    } else if (what === "test:apply-kerf") {
      void applyMaterialKerf("test");
    } else if (what === "mechanism:edit") {
      // The sheet of the hinge or the lock with its numbers, which Make draws anew.
      const group = current.objects[selection[0] as string]?.group;
      if (group) {
        void openMechanismSheet(group);
      }
    } else if (what === "topper:bar") {
      // The bar under the letters of a topper, on or off: the topper drawn anew.
      const change = topperChange(current, selection, what, "", locale);
      if (change && typeof change !== "string") {
        void changeTopper(change.group, change.topper);
      }
    } else if (what === "letters:stencil" || what === "letters:weld") {
      // Bridges for the islands of the letters, or the letters welded into one
      // piece, at the width typed beside them, along a bar where its box says.
      const field = inspector.querySelector<HTMLInputElement>(
        'input[name="letters-width"]',
      );
      const width = parseMm(field?.value ?? "");
      if (width === null || width <= 0) {
        field?.setAttribute("aria-invalid", "true");
        return;
      }
      const bar =
        inspector.querySelector<HTMLInputElement>(
          'input[data-act="letters:bar"]',
        )?.checked === true;
      void changeLetters(act, (shown, ids) =>
        what === "letters:stencil"
          ? stencilEdit(shown, ids, width, outlinesFor(shown, ids))
          : weldEdit(
              shown,
              ids[0] as string,
              { bar, width },
              outlinesFor(shown, ids),
            ),
      ).then((changed) => {
        if (!changed) {
          act.title = text(
            what === "letters:stencil" ? "letters.none" : "letters.noWeld",
          );
          act.setAttribute("aria-invalid", "true");
        }
      });
    } else if (what.startsWith("align:")) {
      void commit(
        alignEdit(
          current,
          stillThere(current, selection),
          what.slice("align:".length) as Alignment,
          (object) => boundsOf(object, measure),
        ),
      );
    } else if (what.startsWith("space:")) {
      const gap = parseMm(spacingGap);
      if (gap === null || gap < 0) {
        inspector
          .querySelector('input[name="spacing"]')
          ?.setAttribute("aria-invalid", "true");
        return;
      }
      void commit(
        alignEdit(
          current,
          stillThere(current, selection),
          what.slice("space:".length) as Alignment,
          (object) => boundsOf(object, measure),
          gap,
        ),
      );
    } else if (what === "round") {
      const radius = parseMm(roundRadius);
      const edit =
        radius !== null && radius > 0
          ? roundEdit(current, stillThere(current, selection), radius)
          : null;
      if (!edit) {
        inspector
          .querySelector('input[name="round-radius"]')
          ?.setAttribute("aria-invalid", "true");
        return;
      }
      void commit(edit);
    } else if (what === "dimension") {
      // A second click takes the dimension lines of the selection away again.
      const shown = dimensionsOf(current, stillThere(current, selection));
      if (shown.length > 0) {
        void commit(undimensionEdit(current, shown));
        return;
      }
      const made = dimensionEdit(
        current,
        stillThere(current, selection),
        (words, size) => outline(words, size),
        (mm) => `${formatNumber(locale, formatPosition(mm))} mm`,
        text("dimension.layer"),
      );
      void commit(made);
    } else if (what === "cut-order") {
      const edit = cutOrderEdit(current);
      if (edit) {
        void commit(edit);
      }
    } else if (what === "series") {
      openSeriesSheet();
    } else if (what === "fits:place") {
      // The copies that the count laid, as one step, while the drawing is as it counted.
      if (fitting?.done && fitting.document === current && fitting.matrices) {
        void commit(
          fitsAt(current, fitting.part, fitting.matrices, fitting.capped),
        );
      }
    } else if (what === "fit-text") {
      // The text as large as it fits into the shape, its words broken where the box beside it says.
      const document = current;
      const pair = fitPair(document, stillThere(document, selection));
      const words = pair ? document.objects[pair.text] : undefined;
      const lines =
        inspector.querySelector<HTMLInputElement>(
          'input[data-act="fit-text:lines"]',
        )?.checked === true;
      if (pair && words?.kind === "text") {
        void fontFor(words.fontFamily).then((font) => {
          const made = font
            ? fitTextEdit(document, pair.text, pair.shape, font, { lines })
            : null;
          if (typeof made === "string" || !made) {
            act.title = text("fitText.none");
            act.setAttribute("aria-invalid", "true");
            return;
          }
          if (current === document) {
            void commit(made);
          }
        });
      }
    } else if (what === "nest" || what === "nest:sheet") {
      // By their shapes, interlocked; turned by the degree where the box beside it
      // says; on one sheet, within the sheet that the O1 and the cutter both take.
      const turn =
        inspector.querySelector<HTMLInputElement>('input[data-act="nest:turn"]')
          ?.checked === true;
      void nestLive(turn, what === "nest:sheet");
    } else if (what.startsWith("repeat:")) {
      const repeat = readRepeat(
        repeatFields,
        what === "repeat:grid" ? "grid" : "circle",
        locale,
      );
      const ids = stillThere(current, selection);
      const made =
        typeof repeat === "string"
          ? repeat
          : repeatEdit(current, ids, repeat, (object) =>
              boundsOf(object, measure),
            );
      if (typeof made === "string") {
        // The numbers are right each by itself, so the copies are too many.
        act.title =
          typeof repeat === "string"
            ? repeat
            : text("refused.repeatMany", { most: MAX_COPIES });
        act.setAttribute("aria-invalid", "true");
        return;
      }
      selection = [...ids, ...made.ids];
      void commit(made);
    } else if (what === "crop") {
      setCropping(stillThere(current, selection)[0] ?? null);
    } else if (what === "follow:pick") {
      // The next click on a side of a path takes it; Escape gives it up.
      pickOnCanvas("follow", act, "follow.pickHint");
    } else if (what === "follow:spread") {
      const id = stillThere(current, selection)[0] as string;
      const made = spreadEdit(current, id, Number(spreadCount.trim()));
      if (typeof made === "string") {
        // The object follows a side, or the button wouldn't be there: the count is wrong.
        act.title = text("refused.spread", { most: MAX_ALONG });
        act.setAttribute("aria-invalid", "true");
        return;
      }
      selection = made.ids;
      void commit(made);
    } else if (what === "centre:pick") {
      // The next click on another object takes it; Escape gives it up.
      pickOnCanvas("centre", act, "centre.pickHint");
    } else if (what === "centre:release") {
      const id = stillThere(current, selection)[0] as string;
      void commit({
        label: "Let an object go of a centre",
        operations: [
          { type: "update-object", id, patch: { centres: undefined } },
        ],
      });
    } else if (what === "crystal-show") {
      void openCrystalSheet();
    } else if (what === "crystal-model3d") {
      // The picture's subject made a model of 3D here on the computer, as the bar shows.
      const id = stillThere(current, selection)[0] as string;
      void window.app.pictureModel3d(id, "local").then((made) => {
        if (made && current?.objects[made]) {
          selection = [made];
          repaint();
        }
      });
    } else if (what.startsWith("crystal-")) {
      // The block of the crystal, or how the selection lies inside it.
      void commit(crystalActEdit(current, selection, what));
    } else if (what === "helper") {
      // Every selected object only helps to draw, or none does any more, nor keeps an
      // area free.
      const ids = stillThere(current, selection);
      const helper = !ids.every((id) => current?.objects[id]?.helper === true);
      void commit({
        label: helper ? "Make objects helpers" : "Make helpers objects again",
        operations: ids.map((id) => ({
          type: "update-object" as const,
          id,
          patch: helper ? { helper } : { helper, reserved: undefined },
        })),
      });
    } else if (what === "reserved") {
      // Every selected object keeps an area of the material free, as a helper, or none
      // does any more and each stays a helper.
      const shown = current;
      const ids = stillThere(shown, selection);
      const reserved = !ids.every((id) =>
        isReserved(shown.objects[id] as DrawObject),
      );
      void commit({
        label: reserved ? "Keep areas free" : "Free the areas kept free",
        operations: ids.map((id) => ({
          type: "update-object" as const,
          id,
          patch: reserved
            ? { helper: true, reserved: true }
            : { reserved: undefined },
        })),
      });
    } else if (what === "arcFrom:pick") {
      // The next click on a circle, an ellipse or a path takes its radius.
      pickOnCanvas("arcFrom", act, "arcFrom.pickHint");
    } else if (what === "arcFrom:release") {
      const id = stillThere(current, selection)[0] as string;
      void commit({
        label: "Keep the radius of a text as it is",
        operations: [
          { type: "update-object", id, patch: { arcFrom: undefined } },
        ],
      });
    } else if (what === "along:pick") {
      // The next click on a path, a rectangle or a circle takes it; Escape gives it up.
      pickOnCanvas("along", act, "along.pickHint");
    } else if (what === "along:release") {
      const id = stillThere(current, selection)[0] as string;
      void commit(unbent(current, id));
    } else if (what === "along:flip") {
      const id = stillThere(current, selection)[0] as string;
      const object = current.objects[id];
      const along = object?.kind === "text" ? object.along : undefined;
      if (along) {
        void commit(alongTo(id, { ...along, flip: !along.flip }));
      }
    } else if (what === "arcFrom:flip") {
      // The radius taken, along the bottom of the circle or its top again.
      const id = stillThere(current, selection)[0] as string;
      const object = current.objects[id];
      if (object?.kind === "text" && object.arcFrom) {
        void commit(
          radiusFrom(current, id, {
            ...object.arcFrom,
            down: !object.arcFrom.down,
          }),
        );
      }
    } else if (what === "follow:release") {
      const id = stillThere(current, selection)[0] as string;
      void commit({
        label: "Let an object go of its side",
        operations: [
          { type: "update-object", id, patch: { follows: undefined } },
        ],
      });
    } else if (what.startsWith("unconstrain:")) {
      // A constraint of the list of the selected path, taken off.
      const [, from, kind] = what.split(":");
      const id = stillThere(current, selection)[0] as string;
      const made = unconstrainEdit(
        current,
        id,
        Number(from),
        kind as ConstraintKind,
      );
      if (typeof made !== "string") {
        void commit(made);
      }
    } else if (what.startsWith("constrain:")) {
      const selected = points?.selected;
      const path = points ? current.objects[points.id] : undefined;
      if (!(points && selected && path)) {
        return;
      }
      // Before the solver loads, constrain says so below the buttons.
      const kind = what.slice("constrain:".length) as ConstraintKind;
      const from = pointIndex(points.parts, selected.part, selected.index);
      constraintProblem = null;
      if (what === "constrain:pin-on") {
        // A pin on another object comes off again; else the next click picks its point.
        const linked = pathConstraints(path).some(
          (each) => each.from === from && each.on,
        );
        if (linked) {
          void commit(unconstrainEdit(current, points.id, from, "pin") as Edit);
          return;
        }
        relating =
          relating?.kind === "pin-on" ? null : { kind: "pin-on", from };
        repaint();
        return;
      }
      // A button of a constraint that the side keeps frees it again, unless the field of
      // its length or its angle says something new, which it keeps in its place.
      const kept = pathConstraints(path).find(
        (each) => each.from === from && each.kind === kind,
      );
      if (kept && relating?.kind !== kind) {
        const typed = parseMm(
          kind === "angle"
            ? constrainAngle
            : kind === "distance"
              ? constrainDistance
              : constrainLength,
        );
        const was =
          kind === "angle" ? Math.abs(kept.angle ?? 0) : (kept.length ?? 0);
        const changed =
          (kind === "length" || kind === "angle" || kind === "distance") &&
          typed !== null &&
          Math.abs(typed - was) >= 0.01;
        if (!changed) {
          const freed = unconstrainEdit(current, points.id, from, kind);
          // The side keeps the constraint, which unconstrainEdit frees.
          void commit(freed as Edit);
          return;
        }
        if (kind === "angle") {
          constraintProblem = constrain({
            kind,
            from,
            ...(kept.other === undefined ? {} : { other: kept.other }),
            angle: typed as number,
          });
          if (constraintProblem) {
            repaint();
          }
          return;
        }
        if (kind === "distance") {
          constraintProblem = constrain({
            kind,
            from,
            other: kept.other as number,
            length: typed as number,
          });
          if (constraintProblem) {
            repaint();
          }
          return;
        }
      }
      if (relates(kind) || pairs(kind)) {
        // The other side, or the other point, comes from the next click on a point;
        // again, and it doesn't.
        relating = relating?.kind === kind ? null : { kind, from };
        repaint();
        return;
      }
      relating = null;
      const length = parseMm(constrainLength);
      constraintProblem = constrain({
        kind,
        from,
        ...(kind === "length" ? { length: length ?? 0 } : {}),
      });
      if (constraintProblem) {
        repaint();
      }
    } else if (what === "trace:colors") {
      // The picture in its colours, each a drawing above it, as a color cutter takes them:
      // the sheet shows them first, and how many there are.
      openVectorSheet(
        stillThere(current, selection)[0] as string,
        null,
        "colors",
      );
    } else if (what === "depth" || what === "depth:local") {
      void makeDepth("local");
    } else if (what === "depth:picture-model") {
      void makeDepth("picture-model");
    } else if (what === "ppi") {
      // Kept at 500 pixels per inch of its size from now on, as the bar above the
      // canvas shows while the main process makes it so.
      const id = stillThere(current, selection)[0] as string;
      act.setAttribute("disabled", "");
      void window.app.picturePpi(id);
    } else if (what === "background") {
      // The plain background clear, from the edges inwards; else why not.
      const id = stillThere(current, selection)[0] as string;
      void pictureStep(
        id,
        async (shown) =>
          stepOf(await backgroundStep(shown, id, BACKGROUND_TOLERANCE, 1)),
        () => {},
        () => {
          act.title = text("inspector.removeBackgroundNothing");
          act.setAttribute("aria-invalid", "true");
        },
      );
    } else if (what === "layered") {
      const id = stillThere(current, selection)[0] as string;
      if (current.objects[id]?.kind === "image") {
        openLayeredSheet(id);
      }
    } else if (what === "vectorize") {
      const id = stillThere(current, selection)[0] as string;
      const picture = current.objects[id];
      if (picture?.kind === "image") {
        openVectorSheet(id, picture.raster?.threshold ?? null);
      }
    } else if (what === "trace") {
      // The dark shapes of a picture as a drawing above it, by its threshold or its own.
      const id = stillThere(current, selection)[0] as string;
      void pictureStep(
        id,
        async (shown, picture) => {
          const made = await pictureJobs(
            traceJob(picture, picture.raster?.threshold ?? null),
          );
          return made?.d
            ? tracedEdit(
                shown,
                id,
                made.d,
                text("inspector.tracedOf", { name: picture.name }),
              )
            : null;
        },
        (made) => {
          selection = [made.id];
        },
        () => {
          act.title = text("inspector.traceNothing");
          act.setAttribute("aria-invalid", "true");
        },
      );
    } else if (what === "raster:compare") {
      // Each method side by side, as it engraves; a click on one takes it.
      openCompare(stillThere(current, selection)[0] as string);
    } else if (what.startsWith("raster:")) {
      engraveMode(current, what.slice("raster:".length));
    } else if (what.startsWith("menu:")) {
      // A command of the menus that the inspector offers too, such as Group.
      void run(what.slice("menu:".length) as MenuCommand);
    } else if (what.startsWith("textAlign:")) {
      const id = stillThere(current, selection)[0] as string;
      const edit = textEdit(
        current,
        id,
        { align: what.slice("textAlign:".length) as TextAlign },
        outline,
        { size: text("refused.size"), empty: text("refused.text") },
      );
      void commit(typeof edit === "string" ? null : edit);
    } else if (what === "outline-stroke") {
      // The areas of the strokes become the selection, as a combination does.
      const edit = strokeEdit(
        current,
        stillThere(current, selection),
        geometry,
      );
      selection = (edit?.operations ?? []).flatMap((operation) =>
        operation.type === "add-object" ? [operation.object.id] : [],
      );
      void commit(edit);
    } else if (what.startsWith("boolean:")) {
      void combine(what.slice("boolean:".length) as BooleanOp);
    } else if (what === "code") {
      // The sheet of the code opens with what it says, as a double click opens it.
      openCodeSheet(stillThere(current, selection)[0] as string);
    } else if (what === "weeding") {
      // A sheet asks for the margin and which way the lines run.
      openWeedingSheet();
    } else if (what === "vinyl") {
      // A sheet asks how the colours meet, the weeding and whether it irons on.
      openVinylSheet();
    } else if (what === "iron-template") {
      // A sheet asks what the design goes on, where, and what the template is of.
      openIronTemplateSheet();
    } else if (what === "inlay") {
      // A sheet asks for the materials, their kerfs and the fit.
      openInlaySheet();
    } else if (what === "sticker-sheet") {
      // A sheet asks for its size, the gap, the cut and the peel help.
      openStickerSheet();
    } else if (what === "peel-tabs") {
      addPeelTabs();
    } else if (what === "sticker") {
      // Printed, and cut along its contour at the distance typed.
      const typed = parseMm(contourDistance);
      const ids = stillThere(current, selection);
      if (typed === null || typed <= 0) {
        inspector
          .querySelector('input[name="offset"]')
          ?.setAttribute("aria-invalid", "true");
        return;
      }
      const shown = current;
      const holes = contourHoles();
      void tracingOf(shown, ids, holes).then(async (tracing) => {
        // Nothing where the drawing changed while its pictures were traced.
        if (current !== shown) {
          return;
        }
        const made = stickerEdit(
          shown,
          ids,
          await contoursOf(shown, ids, typed, tracing, holes),
          text("sticker.layer"),
        );
        // Its pictures bleed beyond the cut, in the same step.
        const bled =
          made && (await bleedStep(shown, ids, typed + DEFAULT_BLEED));
        if (current !== shown) {
          return;
        }
        await commit(
          made && bled
            ? {
                label: made.label,
                operations: [...bled.operations, ...made.operations],
              }
            : made,
        );
      });
    } else if (what.startsWith("contour:")) {
      const typed = parseMm(contourDistance);
      if (typed === null || typed <= 0) {
        inspector
          .querySelector('input[name="offset"]')
          ?.setAttribute("aria-invalid", "true");
        return;
      }
      // A picture's contour follows what it shows, traced from its pixels off the page.
      const shown = current;
      const ids = stillThere(shown, selection);
      const holes = contourHoles();
      void tracingOf(shown, ids, holes).then((tracing) =>
        current === shown
          ? commit(
              offsetEdit(
                shown,
                ids,
                what === "contour:in" ? -typed : typed,
                tracing,
                (name) => text("inspector.contourOf", { name }),
                holes,
              ),
            )
          : undefined,
      );
    } else if (what === "save-machine" || what === "remove-machine") {
      const mm = (value: number) => formatNumber(locale, formatMm(value));
      const change = ownMachineChange(
        current,
        what,
        settings.machines,
        text("machine.ownName", {
          width: mm(current.artboard.width),
          height: mm(current.artboard.height),
        }),
      );
      if (change) {
        void keepOwnMachines(change.machines, change.edit);
      }
    } else if (what.startsWith("plate-")) {
      // The machine of the plate shown, or its sides; a new back shows its plate.
      const before = platesOf(current);
      const front = plateShown;
      void commit(plateActionEdit(current, plateShown, what)).then((done) => {
        if (
          done &&
          what === "plate-back" &&
          current &&
          platesOf(current) > before
        ) {
          showPlate(front + 1);
        }
      });
    } else {
      void commit(actionEdit(current, what, measure, settings.machines));
    }
    return;
  }
  const choose = target.closest<HTMLElement>("[data-choose]");
  if (choose) {
    const picker = choose.closest<HTMLElement>(".color-picker") as HTMLElement;
    void chooseColor(
      picker.dataset.for as "fill" | "stroke" | "stop",
      choose.dataset.choose as string,
    );
    return;
  }
  const pick = target.closest<HTMLElement>("[data-pick]");
  if (!pick) {
    return;
  }
  event.preventDefault();
  const field = pick.dataset.pick as "fill" | "stroke" | "stop";
  const open = inspector.querySelector<HTMLElement>(".color-picker");
  closePicker();
  if (open?.dataset.for === field) {
    return;
  }
  const input = inspector.querySelector<HTMLInputElement>(
    `input[name="${field}"]`,
  );
  (
    pick.closest(".field") ?? pick.closest(".gradient-tools")
  )?.insertAdjacentHTML(
    "afterend",
    colorPickerHtml(
      field,
      field === "stop" ? (pick.dataset.color ?? "") : (input?.value ?? ""),
      locale,
      // Of several objects, whose fills may differ, the picker takes a colour alone.
      field === "fill" && current && stillThere(current, selection).length === 1
        ? ((
            inspector.querySelector<HTMLElement>(
              '.gradient-kind [aria-pressed="true"]',
            )?.dataset.act ?? "gradient:none"
          ).slice("gradient:".length) as "none" | "linear" | "radial")
        : null,
    ),
  );
  const picker = inspector.querySelector<HTMLElement>(".color-picker");
  if (picker) {
    paintSwatches(picker);
    picker
      .querySelector<HTMLElement>('[aria-pressed="true"], [data-choose]')
      ?.focus();
  }
});
addEventListener("pointerdown", (event) => {
  const target = event.target as Element;
  if (!target.closest(".color-picker, [data-pick]")) {
    closePicker();
  }
});
addEventListener("keydown", (event) => {
  if (
    canvasTakes(event, keyFocusAt(event.target)) &&
    event.key === "Escape" &&
    inspector.querySelector(".color-picker")
  ) {
    closePicker();
  }
});

// The settings: the grid of the status bar starts as they say, and the sheet changes
// them; each change goes to the main process, which checks and keeps it, and the
// canvas takes it up at once.
const settingsSheet = document.querySelector("#settings") as HTMLDialogElement;
const shortcutsSheet = document.querySelector(
  "#shortcuts",
) as HTMLDialogElement;
const settingsForm = document.querySelector(
  "#settings-form",
) as HTMLFormElement;
// The MCP clients below the settings, and the token of the one just allowed.
const mcpClientsSection = document.querySelector("#mcp-clients") as HTMLElement;
let mcpView: McpClientsView = { clients: [], url: null };
// The keys of other providers of pictures and of models of 3D, above the clients.
const providerKeysSection = document.querySelector(
  "#provider-keys",
) as HTMLElement;
let keysListed: KeysListed = {
  available: false,
  openai: false,
  google: false,
  openrouter: false,
  fal: false,
};
// What the pictures of the user's own keys cost this month, below the keys.
let pictureSpend: PictureSpendLook | null = null;
// What is left of the credit of OpenRouter, and whether its sign-in waits for the browser.
let openRouterCredit: CreditLook | null = null;
let signingIn = false;
/**
 * Shows the section of the keys as it stands, with why a key was refused and whether the
 * budget was, each row anew only where it changed: a key that is being typed as the
 * credit of OpenRouter comes from the network stays in its field.
 */
function showKeysSection(
  refused: KeyRefusal | null = null,
  budgetRefused = false,
) {
  const rows = document.createElement("template");
  rows.innerHTML = providerKeysHtml(keysListed, locale, {
    refused,
    spend: pictureSpend,
    budgetRefused,
    credit: openRouterCredit,
    signingIn,
  });
  rewritten<Element>(providerKeysSection, [...rows.content.children]);
}
// The left edge of the sidebar: a drag makes it wider or narrower, the arrow keys
// too, a double click brings back its width at first; the settings keep the width.
const grip = document.querySelector("#sidebar-grip") as HTMLElement;
function showSidebarWidth(width: number) {
  document.documentElement.style.setProperty("--sidebar-width", `${width}px`);
}
async function keepSidebarWidth(width: number) {
  showSidebarWidth(width);
  repaint();
  await window.app.setSettings({ sidebarWidth: width });
}
/** Where the pointer took hold of the edge, from the left of the sidebar. */
let gripOffset = 0;
grip.addEventListener("pointerdown", (event) => {
  gripOffset =
    event.clientX -
    (document.querySelector("#sidebar") as HTMLElement).getBoundingClientRect()
      .left;
  grip.setPointerCapture(event.pointerId);
  document.body.classList.add("resizing-sidebar");
});
grip.addEventListener("pointermove", (event) => {
  if (!grip.hasPointerCapture(event.pointerId)) {
    return;
  }
  const gap = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--gap"),
  );
  // The canvas follows as the page lays the sidebar out anew, which `refit` hears.
  showSidebarWidth(
    sidebarWidth(event.clientX - gripOffset, innerWidth, gap || 0),
  );
});
grip.addEventListener("pointerup", (event) => {
  grip.releasePointerCapture(event.pointerId);
  document.body.classList.remove("resizing-sidebar");
  void keepSidebarWidth(
    Math.round(
      (
        document.querySelector("#sidebar") as HTMLElement
      ).getBoundingClientRect().width,
    ),
  );
});
grip.addEventListener("dblclick", () => {
  void keepSidebarWidth(DEFAULT_SETTINGS.sidebarWidth);
});
grip.addEventListener("keydown", (event) => {
  const step =
    event.key === "ArrowLeft" ? 16 : event.key === "ArrowRight" ? -16 : 0;
  if (step) {
    event.preventDefault();
    const box = (
      document.querySelector("#sidebar") as HTMLElement
    ).getBoundingClientRect();
    void keepSidebarWidth(
      sidebarWidth(box.left - step, innerWidth, innerWidth - box.right),
    );
  }
});
/** Keeps the user's own machines in the settings, then takes the step, and shows both. */
async function keepOwnMachines(
  machines: readonly Machine[],
  edit: Edit | null,
) {
  await window.app.setSettings({ machines });
  settings = { ...settings, machines };
  if (edit) {
    await commit(edit);
  } else if (current) {
    showInspector(current, selection);
    showCheck(current);
  }
}
function applySettings(next: Settings) {
  // Other modules show in the layers panel at once, as the chat or the sheet chose them.
  const modulesBefore = JSON.stringify(modulesOf(settings));
  const cellBefore = settings.bedCell;
  settings = next;
  // The check looks for the parts that fall through a cell as wide as it is now.
  if (current && next.bedCell !== cellBefore) {
    showCheck(current);
  }
  if (current && JSON.stringify(modulesOf(next)) !== modulesBefore) {
    showLayers(current);
  }
  // A new language takes effect at once: the page, its lists, and an open sheet.
  const language = resolveLocale(next.language, navigator.language);
  if (language !== locale) {
    speak(language);
    localizePage();
    if (tabList) {
      showTabs(tabList);
    }
    // The start page, over which the sheet of the first start asks for the language.
    startShown = false;
    if (current) {
      showLayers(current);
      // The words of its button.
      showCheck(current);
    }
    if (settingsSheet.open) {
      settingsForm.innerHTML = settingsHtml(settings, locale);
      mcpClientsSection.innerHTML = mcpClientsHtml(mcpView, locale);
      showKeysSection();
      showGroups();
    }
    if (testsShown()) {
      showTests();
    }
  }
  showSetup();
  // The grid and the snapping take a setting only where it changed, so that their
  // toggles stay as the user left them while another setting changes, as the toggles
  // of the bed, which keep themselves as settings.
  const taken = gridTaken;
  gridTaken = next;
  if (taken?.gridShown !== next.gridShown) {
    gridShown = next.gridShown;
  }
  if (taken?.snapping !== next.snapping) {
    snapping = next.snapping;
  }
  if (taken?.gridSpacing !== next.gridSpacing) {
    gridSetting =
      next.gridSpacing === "auto" ? "auto" : Number(next.gridSpacing);
    spacingSelect.value = next.gridSpacing;
  }
  gridButton.setAttribute("aria-pressed", String(gridShown));
  snapButton.setAttribute("aria-pressed", String(snapping));
  // The sheet of the devices shows the boxes of the bed as the toggles are now; it
  // comes later in this page, after the first settings, which change nothing.
  const bedBefore = bedView;
  bedView = bedViewOf(next);
  if (
    (bedBefore.photo !== bedView.photo || bedBefore.found !== bedView.found) &&
    laserSheet.open
  ) {
    showLaser();
  }
  showSidebarWidth(next.sidebarWidth);
  showChatModels();
  // The offsets between devices that the bar of the steps and its sheet show.
  showSteps();
  repaint();
}
// The updates of an installed app: a button in the title bar while there is one, and
// the sheet with what is new, the progress of the download and the restart.
const updateButton = document.querySelector(
  "#update-button",
) as HTMLButtonElement;
const updateSheet = document.querySelector(
  "#update-sheet",
) as HTMLDialogElement;
const updateBody = updateSheet.querySelector(".update-body") as HTMLElement;
let update: UpdateState = { state: "off" };
function showUpdate(next: UpdateState) {
  const was = update.state;
  update = next;
  const badge = updateBadge(update, locale);
  updateButton.hidden = badge === null;
  updateButton.textContent = badge ?? "";
  updateButton.dataset.state = update.state;
  updateButton.title = badge ?? "";
  const line = updateBody.querySelector(".update-status");
  const bar = updateBody.querySelector("progress");
  if (
    updateSheet.open &&
    update.state === "downloading" &&
    was === "downloading" &&
    line &&
    bar
  ) {
    const shown = downloadShown(update, locale);
    line.textContent = shown.line;
    bar.value = Number(shown.percent);
  } else if (updateSheet.open) {
    updateBody.innerHTML = updateSheetHtml(update, locale);
  }
  // Downloaded, it offers the restart, even where its sheet was put aside meanwhile.
  if (update.state === "ready" && was === "downloading" && !updateSheet.open) {
    openUpdate();
  }
}
function openUpdate() {
  updateBody.innerHTML = updateSheetHtml(update, locale);
  if (!updateSheet.open) {
    updateSheet.showModal();
  }
}
updateButton.addEventListener("click", openUpdate);
updateBody.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-update]")
    ?.dataset.update;
  if (action === "download") {
    void window.app.downloadUpdate();
  } else if (action === "install") {
    void window.app.installUpdate();
  } else if (action === "page") {
    void window.app.openUpdatePage();
  } else if (action === "later" || action === "close") {
    updateSheet.close();
  }
});
window.app.onUpdate(showUpdate);
window.app.onUpdateOpen(openUpdate);
void window.app.updateState().then(showUpdate);
// The models of the chat: which agent chats, in which model, and what makes pictures.
const chatModelSelect = document.querySelector(
  "#chat-model",
) as HTMLSelectElement;
const pictureModelSelect = document.querySelector(
  "#picture-model",
) as HTMLSelectElement;
const chatEffortSelect = document.querySelector(
  "#chat-effort",
) as HTMLSelectElement;
const pictureStyleSelect = document.querySelector(
  "#picture-style",
) as HTMLSelectElement;
const pictureClearButton = document.querySelector(
  "#picture-clear",
) as HTMLButtonElement;
const styleReferenceButton = document.querySelector(
  "#style-reference",
) as HTMLButtonElement;
const styleMenu = document.querySelector("#style-menu") as HTMLElement;
const chatOptionsButton = document.querySelector(
  "#chat-options-open",
) as HTMLButtonElement;
const chatOptions = document.querySelector("#chat-options") as HTMLElement;
let codexModels: readonly ListedModel[] | null = null;
// What is left of the limits of the plan of the agent chosen, under the models, as the
// agents told them last: anew after each turn, and from the files of Codex as it opens.
const chatLimits = document.querySelector("#chat-limits") as HTMLElement;
let agentLimits: KnownLimits = {};
function showLimits() {
  const limits = agentLimits[settings.chatAgent];
  const shown = limits ? limitsText(limits, Date.now(), text) : null;
  chatLimits.hidden = shown === null;
  chatLimits.textContent = shown?.line ?? "";
  chatLimits.title = shown?.hint ?? "";
  chatLimits.classList.toggle("short", shown?.short === true);
}
function readLimits() {
  void window.app.agentLimits().then((limits) => {
    agentLimits = limits;
    showLimits();
  });
}
window.app.onAgentLimits((limits) => {
  agentLimits = limits;
  showLimits();
});
readLimits();
// A window that starts anew shows all of it left, once its time came.
setInterval(showLimits, 60_000);
/** Whose words a message is, which a screen reader says before it and the page doesn't show. */
function nameSpeakers() {
  messages.style.setProperty("--you", JSON.stringify(text("chat.you")));
  messages.style.setProperty("--agent", JSON.stringify(text("chat.answer")));
}
function showChatModels() {
  nameSpeakers();
  chatModelSelect.innerHTML = chatModelOptions(settings, codexModels, locale);
  pictureModelSelect.innerHTML = pictureModelOptions(settings, locale);
  chatEffortSelect.innerHTML = chatEffortOptions(settings, locale);
  // How new pictures come shows only while a picture model makes them.
  const pictures = settings.pictureModel !== "off";
  pictureStyleSelect.innerHTML = pictureStyleOptions(settings, locale);
  pictureStyleSelect.hidden = !pictures;
  pictureClearButton.hidden = !pictures;
  pictureClearButton.setAttribute(
    "aria-pressed",
    String(settings.pictureClear),
  );
  showStyleReference();
  // The one button says what is chosen behind it.
  const chosen = (list: HTMLSelectElement) =>
    list.selectedOptions[0]?.textContent ?? "";
  const words = chatOptionsButton.querySelectorAll("span");
  (words[0] as HTMLElement).textContent =
    `${chosen(chatModelSelect)} · ${chosen(chatEffortSelect)}`;
  (words[1] as HTMLElement).textContent = pictures
    ? chosen(pictureStyleSelect)
    : text("chat.noPictures");
  const working = document.querySelector(
    ".working [data-i18n='chat.thinking']",
  ) as HTMLElement | null;
  if (working) {
    working.textContent = workingText(settings, locale);
  }
  showLimits();
}
chatModelSelect.addEventListener("change", () => {
  const changes = chatModelChanges(chatModelSelect.value);
  if (changes) {
    void window.app.setSettings(changes).then(readLimits);
  }
});
pictureModelSelect.addEventListener("change", () => {
  void window.app.setSettings({ pictureModel: pictureModelSelect.value });
});
pictureStyleSelect.addEventListener("change", () => {
  void window.app.setSettings({ pictureStyle: pictureStyleSelect.value });
});
pictureClearButton.addEventListener("click", () => {
  void window.app.setSettings({ pictureClear: !settings.pictureClear });
});
// The style of the project under the chat: its picture small, a click shows what it
// does, the switch that uses it for new pictures and the button that takes it away.
function showStyleReference() {
  const reference = current?.styleReference;
  styleReferenceButton.hidden = !reference || settings.pictureModel === "off";
  styleReferenceButton.classList.toggle("off", reference?.off === true);
  const image = styleReferenceButton.querySelector("img") as HTMLImageElement;
  if (reference && image.getAttribute("src") !== reference.src) {
    image.src = reference.src;
  }
  if (styleMenu.matches(":popover-open")) {
    if (reference) {
      styleMenu.innerHTML = styleMenuHtml(reference, locale);
    } else {
      styleMenu.hidePopover();
    }
  }
}
styleReferenceButton.addEventListener("click", () => {
  if (styleMenu.matches(":popover-open")) {
    styleMenu.hidePopover();
    return;
  }
  styleMenu.innerHTML = styleMenuHtml(current?.styleReference, locale);
  const box = styleReferenceButton.getBoundingClientRect();
  styleMenu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 268))}px`;
  styleMenu.style.bottom = `${Math.max(8, innerHeight - box.top + 6)}px`;
  // From its button within the options, which stay open behind it.
  styleMenu.showPopover({ source: styleReferenceButton });
});
// The options of the chat over their button, as wide as the chat.
chatOptions.addEventListener("beforetoggle", (event) => {
  if ((event as ToggleEvent).newState === "open") {
    const box = chatOptionsButton.getBoundingClientRect();
    chatOptions.style.left = `${box.left}px`;
    chatOptions.style.width = `${box.width}px`;
    chatOptions.style.bottom = `${innerHeight - box.top + 6}px`;
  }
});
chatOptions.addEventListener("toggle", () => {
  const open = chatOptions.matches(":popover-open");
  chatOptionsButton.setAttribute("aria-expanded", String(open));
  if (open) {
    chatModelSelect.focus();
  }
});
styleMenu.addEventListener("toggle", () => {
  styleReferenceButton.setAttribute(
    "aria-expanded",
    String(styleMenu.matches(":popover-open")),
  );
});
styleMenu.addEventListener("change", (event) => {
  const use = (event.target as Element).closest<HTMLInputElement>(
    "[data-style-use]",
  );
  if (use) {
    void window.app.styleReference({ use: use.checked });
  }
});
styleMenu.addEventListener("click", (event) => {
  if ((event.target as Element).closest("[data-style-remove]")) {
    styleMenu.hidePopover();
    void window.app.styleReference({ remove: true });
  }
});
documents.follow(showStyleReference);
chatEffortSelect.addEventListener("change", () => {
  void window.app.setSettings({ chatEffort: chatEffortSelect.value });
});
void window.app.chatModels().then((listed) => {
  codexModels = listed.codex;
  showChatModels();
});
function openSettings() {
  settingsForm.innerHTML = settingsHtml(settings, locale);
  void Promise.all([showMcpClients(), showProviderKeys()]).then(showGroups);
  if (!settingsSheet.open) {
    settingsSheet.showModal();
    openSettingsGroups();
  }
}
/** Lists the MCP clients again, with the one just allowed or the name refused. */
async function showMcpClients(
  change: Pick<McpClientsView, "made" | "refused"> = {},
) {
  mcpView = { ...(await window.app.mcpClients()), ...change };
  mcpClientsSection.innerHTML = mcpClientsHtml(mcpView, locale);
}
// A new client by its name, its token shown this once; a refused name stays typed.
mcpClientsSection.addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = mcpClientsSection.querySelector(
    "#mcp-client-name",
  ) as HTMLInputElement;
  const typed = input.value;
  const made = await window.app.allowMcpClient(typed);
  if ("refused" in made) {
    await showMcpClients({ refused: made.refused });
    const again = mcpClientsSection.querySelector(
      "#mcp-client-name",
    ) as HTMLInputElement;
    again.value = typed;
    again.focus();
    return;
  }
  await showMcpClients({
    made: { name: made.client.name, token: made.token, command: made.command },
  });
});
mcpClientsSection.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (button?.dataset.revoke) {
    await window.app.revokeMcpClient(button.dataset.revoke);
    await showMcpClients({ made: mcpView.made ?? null });
  } else if (button?.dataset.copy) {
    if (await window.app.copyText(button.dataset.copy)) {
      button.title = text("mcpClients.copied");
    }
  }
});
/**
 * Shows whether each provider has a key, with why the last one wasn't saved, and the
 * budget of the pictures with what this month cost, or what a budget refused takes.
 */
async function showProviderKeys(
  refused: KeyRefusal | null = null,
  budgetRefused = false,
) {
  [keysListed, pictureSpend] = await Promise.all([
    window.app.providerKeys(),
    window.app.pictureSpend(),
  ]);
  if (!keysListed.openrouter) {
    openRouterCredit = null;
  }
  showKeysSection(refused, budgetRefused);
  // The credit of OpenRouter comes after, as OpenRouter answers.
  if (keysListed.openrouter) {
    openRouterCredit = await window.app.openRouterCredit();
    if (keysListed.openrouter) {
      showKeysSection(refused, budgetRefused);
    }
  }
}
// A key goes into the keychain and leaves its field at once; the page never reads it
// back. The budget of the pictures is a setting, kept as the field is left.
providerKeysSection.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const input = form.querySelector("input") as HTMLInputElement;
  if (form.dataset.setting === "pictureBudget") {
    input.blur();
    return;
  }
  const key = input.value;
  input.value = "";
  const provider = form.dataset.provider as KeyProvider;
  const saved = await window.app.setProviderKey(provider, key);
  await showProviderKeys(saved === "saved" ? null : { provider, saved });
});
providerKeysSection.addEventListener("change", async (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "pictureBudget") {
    const result = await window.app.setSettings({ pictureBudget: input.value });
    await showProviderKeys(null, result.refused.includes("pictureBudget"));
  }
});
providerKeysSection.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (button?.dataset.removeKey) {
    keysListed = await window.app.removeProviderKey(
      button.dataset.removeKey as KeyProvider,
    );
    if (!keysListed.openrouter) {
      openRouterCredit = null;
    }
    showKeysSection();
  } else if (button?.dataset.keyPage) {
    void window.app.openKeyPage(button.dataset.keyPage as KeyProvider);
  } else if (button?.dataset.creditPage) {
    void window.app.openRouterCreditPage();
  } else if (button?.dataset.signIn && !signingIn) {
    // The sign-in waits for the browser, and says so, until OpenRouter gave a key or not.
    signingIn = true;
    showKeysSection();
    const saved = await window.app.signInOpenRouter();
    signingIn = false;
    await showProviderKeys(
      saved === "saved" ? null : { provider: "openrouter", saved },
    );
  }
});
// A token shows only while the sheet is open, which it was made in.
settingsSheet.addEventListener("close", () => {
  mcpView = { ...mcpView, made: null, refused: null };
  mcpClientsSection.innerHTML = "";
  // Nor does a key that was typed and not saved wait for the next time.
  providerKeysSection.innerHTML = "";
});
applySettings(settings);
window.app.onSettingsChanged(applySettings);

// The setup of the first start: the language, the machine of new documents, whether
// the agents of the chat are ready, and the way to pair a device. Each choice takes
// effect at once; once started, it stays away, and the settings open it again.
let setupAgents: AgentReadiness = null;
/** What the user began to set up in a terminal, whose end the sheet looks for by itself. */
let setups: AgentSetups = {};
/** The sheet again with the settings and the agents as they are now, where it is open. */
function showSetup() {
  const sheet = document.querySelector<HTMLDialogElement>("#setup-sheet");
  const form = document.querySelector<HTMLFormElement>("#setup-form");
  if (!(sheet?.open && form)) {
    return;
  }
  const focused = (document.activeElement as HTMLElement | null)?.getAttribute(
    "name",
  );
  const step =
    document.activeElement?.closest<HTMLElement>("[data-agent]")?.dataset.agent;
  form.innerHTML = setupSheetHtml(
    settings,
    setupAgents,
    locale,
    setups,
    startMaterialHtml(),
  );
  // The field or the button that had the focus has it again; the one that starts where
  // an agent got ready meanwhile, whose button went.
  if (focused) {
    form.querySelector<HTMLElement>(`[name="${focused}"]`)?.focus();
  } else if (step) {
    (
      form.querySelector<HTMLElement>(`[data-agent="${step}"] button`) ??
      form.querySelector<HTMLElement>('[data-setup="done"]')
    )?.focus();
  }
}
const setupSheet = document.querySelector("#setup-sheet") as HTMLDialogElement;
const setupForm = document.querySelector("#setup-form") as HTMLFormElement;
/** Asks again whether Claude Code and Codex are ready, which takes a moment. */
function checkAgents() {
  setupAgents = null;
  showSetup();
  void window.app.agentReadiness().then((ready) => {
    setupAgents = ready;
    showSetup();
  });
}
/** How often the sheet looks whether the terminal is done, and for how long, in ms. */
const SETUP_LOOK = 4000;
const SETUP_WAIT = 15 * 60_000;
let setupLook: ReturnType<typeof setTimeout> | undefined;
/** Looks again and again whether the agent is ready that the user sets up in the terminal. */
function lookForSetup(agent: "claude" | "codex", until: number) {
  clearTimeout(setupLook);
  setupLook = setTimeout(async () => {
    const before = setupAgents?.[agent];
    const ready = await window.app.agentReadiness();
    if (!setupSheet.open || setups[agent] !== "waiting") {
      return;
    }
    // Installed, but not signed in yet: the terminal goes on with it.
    if (ready[agent] === "ready" || Date.now() > until) {
      setups = {};
    }
    if (ready[agent] !== before || !setups[agent]) {
      setupAgents = ready;
      showSetup();
    }
    if (setups[agent]) {
      lookForSetup(agent, until);
    }
  }, SETUP_LOOK);
}
/** Installs an agent, updates it or signs in to it, in a terminal, and waits for it. */
async function setUpAgent(agent: "claude" | "codex", step: AgentSetupStep) {
  const opened = await window.app.agentSetup(agent, step);
  // The page of Codex says how it is installed: the user comes back and checks again.
  if (opened && agent === "codex" && step === "install") {
    return;
  }
  setups = { [agent]: opened ? "waiting" : "refused" };
  showSetup();
  if (opened) {
    lookForSetup(agent, Date.now() + SETUP_WAIT);
  }
}
function openSetup() {
  setups = {};
  if (!setupSheet.open) {
    setupSheet.showModal();
  }
  checkAgents();
  setupForm.querySelector<HTMLElement>('[data-setup="done"]')?.focus();
}
/** Closes the sheet; the next start goes without it. */
function finishSetup() {
  setupSheet.close();
  if (!settings.welcomed) {
    void window.app.setSettings({ welcomed: true });
  }
}
setupForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "start-material") {
    void chooseStartMaterial(field.value);
    return;
  }
  void window.app.setSettings({ [field.name]: field.value });
});
setupForm.addEventListener("click", (event) => {
  const action = (event.target as Element).closest<HTMLElement>("[data-setup]")
    ?.dataset.setup;
  const row = (event.target as Element).closest<HTMLElement>("[data-agent]");
  const step = (event.target as Element).closest<HTMLElement>("[data-step]")
    ?.dataset.step;
  if (action === "recheck") {
    setups = {};
    checkAgents();
  } else if (action === "agent") {
    void setUpAgent(
      row?.dataset.agent as "claude" | "codex",
      step as AgentSetupStep,
    );
  } else if (action === "devices") {
    finishSetup();
    void openLaserSheet();
  }
});
setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  finishSetup();
});
// Escape puts it aside as the button does.
setupSheet.addEventListener("cancel", () => finishSetup());
settingsSheet
  .querySelector("[data-open-setup]")
  ?.addEventListener("click", () => {
    settingsSheet.close();
    openSetup();
  });
if (!settings.welcomed) {
  openSetup();
}
window.app.onOpenSettings(openSettings);
settingsSheet
  .querySelector("[data-close]")
  ?.addEventListener("click", () => settingsSheet.close());
// The sheet of the shortcuts, in the language and with the keys of the system.
/** What the keys of the user's keyboard type, as the browser tells it; none until it does. */
let keyLayout: readonly string[] = [];
async function readKeyLayout() {
  const { keyboard } = navigator as Navigator & {
    readonly keyboard?: { getLayoutMap(): Promise<Map<string, string>> };
  };
  const layout = await keyboard?.getLayoutMap().catch(() => null);
  keyLayout = [...(layout?.values() ?? [])];
}
void readKeyLayout();
// Another layout chosen in the system holds once the window is back in front.
window.addEventListener("focus", () => void readKeyLayout());
/** Whether the shortcuts show with "[" and "]", or with Page Up and Page Down in their place. */
function bracketKeys(): boolean {
  return typesBrackets(keyLayout, locale);
}
function openShortcuts() {
  (shortcutsSheet.querySelector(".shortcut-list") as HTMLElement).innerHTML =
    shortcutsHtml(appearance.platform, locale, bracketKeys());
  shortcutsSheet.showModal();
}
shortcutsSheet
  .querySelector("[data-close]")
  ?.addEventListener("click", () => shortcutsSheet.close());
settingsForm.addEventListener("submit", (event) => event.preventDefault());
settingsForm.addEventListener("change", async (event) => {
  const control = event.target as HTMLInputElement;
  const row = control.closest<HTMLElement>(".setting");
  const refusal = row?.querySelector<HTMLElement>(".refusal");
  // A module of the settings runs the layers of its process in the open drawing at
  // once, with the values of its material for it, as one step.
  const kind = (Object.entries(MODULE_SETTINGS) as [ModuleKind, string][]).find(
    ([, key]) => key === control.name,
  )?.[0];
  const modules = kind
    ? { ...modulesOf(settings), [kind]: control.value as LaserModule }
    : null;
  const { refused } = await window.app.setSettings({
    [control.name]: controlValue(control),
  });
  if (current && kind && modules && refused.length === 0) {
    const made = modulesEdit(
      current,
      [kind],
      modulesOn(current.artboard, modules),
      library.materials,
    );
    if (made.operations.length > 0) {
      await commit(made);
    }
    if (kind === "cut") {
      await offerKerf();
    }
  }
  control.setAttribute("aria-invalid", String(refused.length > 0));
  if (refusal) {
    refusal.hidden = refused.length === 0;
    refusal.textContent = refused
      .map((key) => refusalText(key, locale))
      .join(" ");
  }
});

// The pen: a click sets a corner, a drag pulls the handles of a smooth point, a click
// on the first point closes the path, and Enter, Escape, a double click or another
// tool ends it. Shift keeps a point on 0, 45 or 90 degrees; points snap to the grid.
/** The point of a click or a move of the pen, snapped and, with Shift, kept on its angle. */
function penPoint(event: PointerEvent): Point {
  const point = snappedIn(event, view as View);
  const last = pen.draft?.anchors.at(-1);
  return event.shiftKey && last ? constrained(last.at, point) : point;
}
/** The points of the path and the handles of its last point, over the canvas. */
function overlayOf(): PointsOverlay | null {
  if (!pen.draft) {
    return pointsOverlay();
  }
  const last = pen.draft.anchors.at(-1);
  return {
    anchors: pen.draft.anchors.map((anchor, index) => ({
      at: anchor.at,
      large: index === 0 && pen.draft !== null && pen.draft.anchors.length > 1,
      selected: anchor === last,
    })),
    handles: [last?.in, last?.out]
      .filter((handle): handle is Point => handle !== undefined)
      .map((to) => ({ from: (last as { at: Point }).at, to })),
  };
}
/** Draws the document with the path so far, and a line to the pointer while it moves. */
function repaintPen() {
  if (!current) {
    return;
  }
  const shown =
    pen.draft && pen.hover && !pen.dragging
      ? addAnchor(pen.draft, pen.hover)
      : pen.draft;
  // Its name comes with the step: to look for a free one among thousands of objects at
  // each move of the pointer held the pen up, and the canvas doesn't show it.
  const edit = shown && pathEdit(current, shown);
  draw(edit ? applyAll(current, edit.operations).document : current);
}
function penDown(event: PointerEvent) {
  if (!view) {
    return;
  }
  const point = penPoint(event);
  const tolerance = (6 * window.devicePixelRatio) / view.scale;
  if (pen.draft && closesAt(pen.draft, point, tolerance)) {
    pen.draft = { ...pen.draft, closed: true };
    void endPath();
    return;
  }
  pen.draft = addAnchor(pen.draft, point);
  pen.dragging = true;
  canvas.setPointerCapture(event.pointerId);
  repaintPen();
}
function penMove(event: PointerEvent) {
  if (!(view && pen.draft)) {
    return;
  }
  if (pen.dragging) {
    pen.draft = pullHandles(pen.draft, snappedIn(event, view));
  } else {
    pen.hover = penPoint(event);
  }
  repaintPen();
}
/** Ends the path: a step of two points or more, nothing of fewer. */
async function endPath() {
  const draft = pen.draft;
  pen.draft = null;
  pen.hover = null;
  pen.dragging = false;
  if (!(draft && current)) {
    return;
  }
  const tab = currentTab;
  const edit = pathEdit(current, draft, freeName(current, text("kind.path")));
  if (edit) {
    await commit(edit);
    // Another tab was chosen meanwhile, whose selection is its own.
    if (tab !== currentTab) {
      return;
    }
    const added = edit.operations[0];
    selection = added?.type === "add-object" ? [added.object.id] : [];
  }
  repaint();
}
// A double click ends an open path where its second click set no new point.
canvas.addEventListener("dblclick", () => {
  if (pen.draft) {
    pen.draft = removeLast(pen.draft);
    void endPath();
  }
});

// The panel of the layers: the eye, the lock, the process, the name by a double
// click, the order by dragging, a new layer and a deleted one, each one step.
const layerList = document.querySelector("#layers") as HTMLElement;
const materialSelect = document.querySelector("#material") as HTMLSelectElement;
const layersPanel = document.querySelector("#panel-layers") as HTMLElement;
/** Whether the objects of the layers wait for their panel to show. */
let treesWaiting = false;
const layersRedraw = new PanelRedraw();
/** The tab whose layers the list shows. */
let layersTab: number | null = null;
/**
 * Lists the layers again, with the presets of the material, unless the user is
 * renaming one, which keeps its field; and the material of the drawing above them.
 * After a step of the document, a list that comes out the same stays as it is, and one
 * that is written again keeps the focus and what is typed (panel-redraw.ts).
 */
function showLayers(shown: Document, stepped = false) {
  if (
    stepped &&
    panelPress.holds("layers", () => {
      if (current) {
        showLayers(current);
      }
    })
  ) {
    return;
  }
  const chosen = chosenMaterial(shown, library.materials, locale);
  const picker = materialOptionsHtml(library.materials, locale, {
    chosen: chosen?.id ?? null,
    ...(chosen && !chosen.material ? { missing: chosen.name } : {}),
    none: text("layers.material"),
  });
  // After a step, each list is written again only where it changed: a move of
  // thousands of objects leaves their rows as they are, which the page would otherwise
  // build anew. Otherwise always, as after a field of a name that replaced a row.
  if (!stepped || picker !== shownPicker) {
    shownPicker = picker;
    materialSelect.innerHTML = picker;
  }
  materialSelect.dataset.chosen = chosen?.id ?? "";
  // A panel that doesn't show lists its layers without their objects, which may be
  // thousands, and lists them once it shows.
  const shows = !layersPanel.hidden;
  treesWaiting = !shows;
  // The list of another tab takes the place of a name that was being typed in this one.
  const another = layersTab !== shownTab;
  if (another || !layerList.querySelector("input.rename")) {
    // After a step, the rows without the selection, which the drawing that follows marks
    // in them: so a step of a large selection, such as a nudge, finds the rows the same.
    const rows = layerRows(
      shown,
      text,
      {
        selection: stepped ? [] : selection,
        collapsed: collapsedGroups,
        marks: deviceMarks,
      },
      library.materials,
      shows && treePartsShown,
      modulesHere(),
    );
    if (!stepped || another || rows !== rowsShown()) {
      shownRows = rows;
      drawPanel(layersRedraw, layerList, !another, () => {
        layerList.innerHTML = rows;
      });
      layersTab = shownTab;
      treeWritten += 1;
      placeTreeRests();
    }
  }
}
/**
 * What the list of the layers shows, as written last; the rows
 * null since a part of a tree opened or closed, until a step asks for them.
 */
let shownRows: string | null = "";
/** The document whose rows the list of the layers shows. */
let rowsDocument: Document | undefined;
/**
 * The rows that the list of the layers shows: worked out where a part of a tree opened
 * or closed since they were written, once a step compares them, not each time a part
 * scrolls into view.
 */
function rowsShown(): string {
  if (shownRows === null) {
    shownRows = rowsDocument
      ? layerRows(
          rowsDocument,
          text,
          { selection: [], collapsed: collapsedGroups, marks: deviceMarks },
          library.materials,
          treePartsShown,
          modulesHere(),
        )
      : "";
  }
  return shownRows;
}
/**
 * The parts of the large trees that show in full, by layer: the first of each, and
 * those that scrolled near the view. The others wait as placeholders as high as their
 * rows, so that a drawing of ten thousand objects puts a few hundred rows in the page.
 */
const treePartsOpen = new Map<string, Set<number>>();
const treePartsShown: TreeParts = (layer, part) =>
  part === 0 || (treePartsOpen.get(layer)?.has(part) ?? false);
/** How high a row of the tree is, in pixels of the page, as a placeholder reckons it. */
const TREE_ROW = 26;
/** How far beyond the panel's view a part of a tree shows, and goes again, in pixels. */
const TREE_NEAR = 600;
const treeRests = new IntersectionObserver(
  (entries) => {
    let opened = false;
    for (const entry of entries) {
      if (entry.isIntersecting && entry.target.isConnected) {
        opened = openTreePart(entry.target as HTMLElement) || opened;
      }
    }
    // The selection is marked once for all the parts that came near together.
    if (opened) {
      treeWrittenAgain();
    }
  },
  { root: layersPanel, rootMargin: `${TREE_NEAR}px 0px` },
);
/** Gives each placeholder of the trees its height, and shows its part once it comes near. */
function placeTreeRests() {
  treeRests.disconnect();
  for (const rest of layerList.querySelectorAll<HTMLElement>(".tree-rest")) {
    rest.style.height = `${Number(rest.dataset.rows) * TREE_ROW}px`;
    treeRests.observe(rest);
  }
}
/** The list of the layers as written, with the parts of the trees that show now. */
function treeWrittenAgain() {
  shownRows = null;
  rowsDocument = current;
  treeWritten += 1;
  if (current) {
    markTree(stillThere(current, selection));
  }
}
/** Shows a part of a tree in the place of its placeholder, with its selection marked. */
function openTreePart(rest: HTMLElement): boolean {
  const layerId = rest.closest<HTMLElement>("ul.tree")?.dataset.layer;
  const layer = current?.layers.find((each) => each.id === layerId);
  if (!(current && layer && layerId)) {
    return false;
  }
  const part = Number(rest.dataset.part);
  treeRests.unobserve(rest);
  rest.insertAdjacentHTML(
    "afterend",
    treePartHtml(
      current,
      layer,
      part,
      { selection: [], collapsed: collapsedGroups, marks: deviceMarks },
      text,
    ),
  );
  rest.remove();
  const open = treePartsOpen.get(layerId) ?? new Set<number>();
  open.add(part);
  treePartsOpen.set(layerId, open);
  return true;
}
/**
 * Puts the parts of the trees that scrolled far out of the panel's view back into
 * their placeholders, each as high as it was, so that the page keeps a few hundred
 * rows however far the user scrolls.
 */
function closeFarTreeParts() {
  const view = layersPanel.getBoundingClientRect();
  let closed = false;
  // Where each part lies, all measured before any closes, so that the page lays the
  // panel out once rather than once for each part that it closes.
  const parts = [
    ...layerList.querySelectorAll<HTMLElement>(
      "ul.tree > li[data-part]:not(.tree-rest)",
    ),
  ].flatMap((first) => {
    const part = Number(first.dataset.part);
    if (part === 0) {
      return [];
    }
    // The rows of the part, up to where the next part begins.
    const rows: HTMLElement[] = [first];
    for (
      let next = first.nextElementSibling as HTMLElement | null;
      next && next.dataset.part === undefined;
      next = next.nextElementSibling as HTMLElement | null
    ) {
      rows.push(next);
    }
    const top = first.getBoundingClientRect().top;
    const bottom = (rows.at(-1) as HTMLElement).getBoundingClientRect().bottom;
    return [{ first, part, rows, top, bottom }];
  });
  for (const { first, part, rows, top, bottom } of parts) {
    const layerId = (first.parentElement as HTMLElement).dataset
      .layer as string;
    if (
      bottom < view.top - 2 * TREE_NEAR ||
      top > view.bottom + 2 * TREE_NEAR
    ) {
      const rest = document.createElement("li");
      rest.className = "tree-rest";
      rest.dataset.part = String(part);
      rest.dataset.rows = String(
        rows.reduce(
          (sum, row) =>
            sum +
            (row.classList.contains("members")
              ? row.querySelectorAll(".node").length
              : 1),
          0,
        ),
      );
      rest.setAttribute("aria-hidden", "true");
      rest.style.height = `${bottom - top}px`;
      first.before(rest);
      for (const row of rows) {
        row.remove();
      }
      treePartsOpen.get(layerId)?.delete(part);
      treeRests.observe(rest);
      closed = true;
    }
  }
  if (closed) {
    treeWrittenAgain();
  }
}
let treeScrolled = 0;
layersPanel.addEventListener("scroll", () => {
  cancelAnimationFrame(treeScrolled);
  treeScrolled = requestAnimationFrame(closeFarTreeParts);
});
followTreeKeys(layerList, {
  open: (rest) => {
    if (openTreePart(rest)) {
      treeWrittenAgain();
    }
  },
});
/** Marks the selection in the tree of the objects, without drawing it again. */
function markTree(selected: readonly string[]) {
  // The same selection in the same rows is marked already.
  const marked = { written: treeWritten, selected: selected.join(" ") };
  if (
    marked.written === treeMarked.written &&
    marked.selected === treeMarked.selected
  ) {
    return;
  }
  const written = marked.written !== treeMarked.written;
  treeMarked = marked;
  // The first drawing comes before the panel's constant, so it asks the page.
  const tree = document.querySelector("#layers") as HTMLElement;
  // A set, as a tree of thousands of objects asks for each whether it is selected.
  const chosen = new Set(selected);
  // Only a mark that changes is set, so that the rows of a large tree stay as they are.
  const mark = (node: HTMLElement, on: boolean) => {
    if (node.getAttribute("aria-selected") !== String(on)) {
      node.setAttribute("aria-selected", String(on));
    }
  };
  for (const node of tree.querySelectorAll<HTMLElement>(".node[data-object]")) {
    mark(node, chosen.has(node.dataset.object as string));
  }
  const groups = tree.querySelectorAll<HTMLElement>(".node[data-group]");
  if (groups.length > 0 && current) {
    const whole = wholeGroups(current, chosen);
    for (const node of groups) {
      mark(node, whole.has(node.dataset.group as string));
    }
  }
  tendTrees(tree, written);
}
function layerIdOf(target: EventTarget | null): string | null {
  return (
    (target as HTMLElement | null)?.closest<HTMLElement>("li.layer")?.dataset
      .layer ?? null
  );
}
document.querySelector("#add-layer")?.addEventListener("click", () => {
  if (current) {
    void commit(addLayerEdit(current, text));
  }
});
layerList.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "button[data-act]",
  );
  // The lock of an object, in its row of the tree, and its button into the chat.
  const row = button?.closest<HTMLElement>("li.node[data-object]");
  if (button?.dataset.act === "refer-object" && row) {
    refer([row.dataset.object as string]);
    return;
  }
  const groupRow = button?.closest<HTMLElement>("li.node[data-group]");
  if (button?.dataset.act === "refer-group" && groupRow) {
    refer([groupRow.dataset.group as string]);
    return;
  }
  if (button?.dataset.act === "lock-object" && row && current) {
    const object = current.objects[row.dataset.object as string];
    if (object) {
      void commit({
        label: `${object.locked ? "Unlock" : "Lock"} ${object.name}`,
        operations: [
          {
            type: "update-object",
            id: object.id,
            patch: { locked: !object.locked },
          },
        ],
      });
    }
    return;
  }
  const id = layerIdOf(button);
  const layer = current?.layers.find((each) => each.id === id);
  if (!(button && current && id && layer)) {
    return;
  }
  if (button.dataset.act === "visible") {
    void commit(layerPatchEdit(current, id, { visible: !layer.visible }));
  } else if (button.dataset.act === "locked") {
    void commit(layerPatchEdit(current, id, { locked: !layer.locked }));
  } else if (button.dataset.act === "remove") {
    selection = selection.filter((object) => !layer.objects.includes(object));
    void commit(removeLayerEdit(current, id));
  }
});
layerList.addEventListener("input", (event) =>
  layersRedraw.typed(event.target),
);
layerList.addEventListener("change", (event) => {
  // The browser takes the value of a field that a redraw takes away, typed by half. A
  // name being typed is taken by its own keys, and marked by them where another has it.
  if (
    layersRedraw.drawing ||
    (event.target as HTMLElement).matches("input.rename")
  ) {
    return;
  }
  layersRedraw.taken();
  const select = event.target as HTMLSelectElement;
  // Refused before, it says so again below where the new value is wrong too.
  select.removeAttribute("aria-invalid");
  const id = layerIdOf(select);
  // The tool of the C1 that runs the layer and its values, and iron-on vinyl.
  const act = select.dataset.act ?? "";
  if (current && id && (act.startsWith("c1-") || act === "iron-on")) {
    const field = select as unknown as HTMLInputElement;
    const patch = typedC1(
      current.layers.find(
        (layer) => layer.id === id,
      ) as Document["layers"][number],
      act,
      field.type === "checkbox" ? field.checked : field.value,
    );
    if (!patch) {
      select.setAttribute("aria-invalid", "true");
      select.title = text("refused.c1");
      return;
    }
    void commit(layerPatchEdit(current, id, patch));
    return;
  }
  // What the laser does on the layer: the values shown together, over those that its
  // module doesn't show, or none where all are empty.
  if (current && id && select.dataset.act?.startsWith("laser-")) {
    const fields = [
      ...(select.closest(".laser") as HTMLElement).querySelectorAll<
        HTMLInputElement | HTMLSelectElement
      >('[name^="laser-"]'),
    ];
    const typed = Object.fromEntries(
      fields.map((field) => [field.name.slice("laser-".length), field.value]),
    );
    const laser = typedLaser(
      typed,
      current.layers.find((layer) => layer.id === id)?.laser,
    );
    if (laser === null) {
      select.setAttribute("aria-invalid", "true");
      select.title = text("refused.laser");
      return;
    }
    // One that waited for another value of the layer is taken with it.
    for (const field of fields) {
      field.removeAttribute("aria-invalid");
    }
    void commit(layerPatchEdit(current, id, { laser }));
    return;
  }
  // The module of the X1 that runs the layer, with its material's values for it.
  if (current && id && select.dataset.act === "module") {
    void commit(
      layerModuleEdit(
        current,
        id,
        select.value as LaserModule,
        modulesHere(),
        library.materials,
      ),
    ).then(offerKerf);
    return;
  }
  // How the knife of the C1 cuts the layer: empty, as the material says.
  if (current && id && select.dataset.act === "cut-mode") {
    void commit(
      layerPatchEdit(current, id, {
        cutMode: (select.value || undefined) as CutMode | undefined,
      }),
    );
    return;
  }
  // The kerf of a layer that cuts: empty or 0 takes it away.
  if (current && id && select.dataset.act === "kerf") {
    const typed = select.value.trim() === "" ? 0 : parseMm(select.value);
    if (typed === null || typed < 0 || typed > MAX_KERF) {
      select.setAttribute("aria-invalid", "true");
      select.title = text("refused.kerf", {
        most: formatNumber(locale, String(MAX_KERF)),
      });
      return;
    }
    void commit(
      layerPatchEdit(current, id, { kerf: typed > 0 ? typed : undefined }),
    );
    return;
  }
  // A preset of the material: its values in one step, or keeping, renaming or
  // deleting one.
  if (current && id && select.dataset.act === "preset") {
    void choosePreset(id, select.value);
    return;
  }
  // With what the drawing's material says for the process, never the values of the one before.
  if (id && select.dataset.act === "process") {
    setLayerProcess(id, select.value as Process);
  }
});
/** Has the machine do something else with a layer, with the values of the material for it. */
function setLayerProcess(id: Id, process: Process) {
  if (!current) {
    return;
  }
  void commit(
    layerPatchEdit(current, id, {
      process,
      ...valuesOfProcess(
        current,
        current.layers.find((layer) => layer.id === id) ?? null,
        process,
        modulesHere(),
        library.materials,
      ),
    }),
  );
}
// A series of names of the selection: a sheet takes the names, or a table such as a
// CSV, the text of the design that each column goes into, and how a name fits; what
// becomes of the names shows before anything is made. Each name then makes a copy,
// made and nested beside the main process, each copy and each way of the nesting shown
// on the canvas as it comes, all of it one step.
const seriesSheet = document.querySelector(
  "#series-sheet",
) as HTMLDialogElement;
const seriesForm = document.querySelector("#series-form") as HTMLFormElement;
const seriesRowsField = seriesForm.elements.namedItem(
  "rows",
) as HTMLTextAreaElement;
const seriesFit = seriesForm.elements.namedItem("fit") as HTMLSelectElement;
const seriesWidth = seriesForm.elements.namedItem("width") as HTMLInputElement;
const seriesNest = seriesForm.elements.namedItem("nest") as HTMLInputElement;
const seriesPieces = seriesForm.elements.namedItem(
  "pieces",
) as HTMLInputElement;
const seriesPlan = seriesForm.querySelector("#series-plan") as HTMLElement;
const seriesMake = seriesForm.querySelector(
  'button[type="submit"]',
) as HTMLButtonElement;
/** The objects of the design, the columns that the sheet shows, and the text that each goes into. */
let seriesDesign: Id[] = [];
let seriesColumns: readonly string[] = [];
let seriesChosen: Record<string, Id | null> = {};
/** The how-manyth plan the sheet asked for, so that an older answer is left be. */
let seriesAsked = 0;
let seriesTimer: ReturnType<typeof setTimeout> | undefined;
/** The table of the names as the sheet holds them now. */
function seriesTable() {
  return sheetTable(current as Document, seriesDesign, seriesRowsField.value);
}
/** What the sheet asks now, or why it can't yet. */
function seriesAskNow(): SheetAsk | string {
  const table = seriesTable();
  return sheetAsk(
    seriesDesign,
    table,
    seriesChosen,
    sheetFit(seriesFit.value, seriesWidth.value),
    seriesPieces.checked ? "pieces" : seriesNest.checked ? "nest" : "rows",
    locale,
  );
}
/** The choices of the fit for the text that takes the names, with its width as the hint of the field. */
function showSeriesFit() {
  const shown = current as Document;
  const main = chosenTexts(seriesColumns, seriesChosen)?.text ?? null;
  seriesFit.innerHTML = fitHtml(
    shown,
    seriesDesign,
    main,
    seriesFit.value,
    locale,
  );
  seriesWidth.placeholder = widthHint(shown, main, locale);
  (seriesWidth.closest("label") as HTMLElement).hidden =
    seriesFit.value !== "box";
}
/** The choices of the texts, once more where the columns of the names changed. */
function showSeriesColumns() {
  const shown = current as Document;
  const { columns } = seriesTable();
  if (columns.join("\n") === seriesColumns.join("\n")) {
    return;
  }
  const fresh = columnTexts(shown, seriesDesign, columns);
  seriesChosen = Object.fromEntries(
    columns.map((column): [string, Id | null] => [
      column,
      (column in seriesChosen ? seriesChosen[column] : fresh[column]) ?? null,
    ]),
  );
  seriesColumns = columns;
  (seriesForm.querySelector("#series-columns") as HTMLElement).innerHTML =
    columnsHtml(shown, seriesDesign, columns, seriesChosen, locale);
  showSeriesFit();
}
/** What becomes of the names, from the work thread a moment after the last change. */
function planSeries() {
  clearTimeout(seriesTimer);
  seriesAsked += 1;
  const asked = seriesAsked;
  const ask = seriesAskNow();
  seriesMake.disabled = typeof ask === "string";
  if (typeof ask === "string") {
    seriesPlan.innerHTML = `<p class="series-summary${seriesTable().rows.length > 0 ? " warn" : ""}">${escapeHtml(ask)}</p>`;
    return;
  }
  seriesPlan.innerHTML = `<p class="series-summary">${escapeHtml(text("series.planning"))}</p>`;
  seriesTimer = setTimeout(async () => {
    const planned = await window.app.personalizePlan(ask);
    if (asked === seriesAsked && seriesSheet.open) {
      seriesPlan.innerHTML =
        "lines" in planned
          ? planHtml(planned.lines, locale)
          : `<p class="series-summary warn">${escapeHtml(planned.error)}</p>`;
    }
  }, PLAN_DELAY);
}
async function openSeriesSheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  seriesDesign = wholeDesign(current, stillThere(current, selection));
  seriesColumns = [];
  seriesChosen = {};
  // The names stay for the next design, as for a family's bauble and tag; the width
  // was that of the text before.
  seriesFit.value = "box";
  seriesWidth.value = "";
  showSeriesColumns();
  // The pieces that the camera found on the bed, which the names may go onto.
  const count = bedPieces(current.bed?.zone).length;
  seriesPieces.disabled = count === 0;
  seriesPieces.checked = seriesPieces.checked && count > 0;
  seriesNest.disabled = seriesPieces.checked;
  const label = seriesPieces.closest("label") as HTMLElement;
  label.title = text(count > 0 ? "series.onPiecesHint" : "series.noPieces");
  (seriesForm.querySelector("#series-pieces") as HTMLElement).textContent =
    text("series.onPieces", { count });
  planSeries();
  seriesSheet.showModal();
}
seriesForm.addEventListener("input", (event) => {
  if (!current) {
    return;
  }
  const target = event.target as HTMLElement;
  if (target === seriesRowsField) {
    showSeriesColumns();
  } else if (target.matches('select[name="column"]')) {
    const select = target as HTMLSelectElement;
    seriesChosen[select.dataset.column as string] = select.value || null;
    showSeriesFit();
  } else if (target === seriesFit) {
    showSeriesFit();
  }
  seriesNest.disabled = seriesPieces.checked;
  planSeries();
});
// A list of names or a table from a file: its text goes into the field, as if pasted.
const seriesFile = seriesForm.elements.namedItem("file") as HTMLInputElement;
seriesForm
  .querySelector('[data-series="load"]')
  ?.addEventListener("click", () => seriesFile.click());
seriesFile.addEventListener("change", async () => {
  const file = seriesFile.files?.[0];
  seriesFile.value = "";
  if (!file || file.size > MAX_ORDER_FILE) {
    return;
  }
  seriesRowsField.value = orderFileText(await file.arrayBuffer());
  seriesRowsField.dispatchEvent(new Event("input", { bubbles: true }));
});
seriesForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => seriesSheet.close());
seriesSheet.addEventListener("close", () => clearTimeout(seriesTimer));
seriesForm.addEventListener("submit", async (event) => {
  const ask = current ? seriesAskNow() : "";
  if (typeof ask === "string") {
    event.preventDefault();
    return;
  }
  // The sheet closes, so that the canvas shows each copy as it comes.
  const made = await window.app.personalize(ask);
  const said = (message: string) =>
    show(chatEventHtml({ type: "error", message }, text) as string);
  if (made && "error" in made) {
    said(text("series.failed", { why: made.error }));
  } else if (made && made.unplaced.length > 0) {
    said(text("series.unplaced", { names: made.unplaced.join(", ") }));
  } else if (made && made.left > 0) {
    said(text("series.left", { count: made.left }));
  }
});
// An order: the rows of a table of orders, each as often as ordered, made into copies
// of the design and laid out on as many plates as they take; the canvas shows the
// plates side by side while the sheet is open, and its button saves a file of xTool
// Studio for each plate. The document itself doesn't change.
const orderSheet = document.querySelector("#order-sheet") as HTMLDialogElement;
const orderForm = document.querySelector("#order-form") as HTMLFormElement;
const orderSummary = orderForm.querySelector("#order-summary") as HTMLElement;
const orderSaved = orderForm.querySelector(".order-saved") as HTMLElement;
const orderSave = orderForm.querySelector(
  '[type="submit"]',
) as HTMLButtonElement;
// The design of the order, chosen as the sheet opens: the selection, else the drawing.
let orderDesign: string[] = [];
// How many plates the view shows side by side, beside the sheet; 0 while it is closed.
let orderShown = 0;
// Whether the files of the order are being saved, while the button waits.
let orderSaving = false;
// The order as reckoned last, which the buttons take from the preview: hundreds of
// copies take a moment to nest.
const orderKept = new KeptLast<Order | string>();
/** The view of all the plates side by side, left of the sheet, as their number changes. */
function showOrderPlates(plates: number) {
  if (!current || plates === orderShown) {
    return;
  }
  orderShown = plates;
  const room = insets();
  glide(
    fitBox(
      { x: 0, y: 0, ...platesSize(plateSlot(current), plates) },
      canvas.width,
      canvas.height,
      {
        ...room,
        right: Math.max(
          room.right,
          (innerWidth - orderSheet.getBoundingClientRect().left) *
            window.devicePixelRatio,
        ),
      },
    ),
  );
}
function orderNow(): Order | string {
  const field = (name: string) =>
    orderForm.elements.namedItem(name) as HTMLInputElement;
  if (!current) {
    return text("order.nothing");
  }
  const design = stillThere(current, orderDesign);
  // A text whose font the page can't read would keep the outline of its placeholder.
  const font = unreadFont(current, design, (family) => fonts.has(family));
  if (font) {
    return text("order.noFont", { font });
  }
  const shown = current;
  const form = {
    rows: field("rows").value,
    each: field("each").valueAsNumber,
    gap: field("gap").valueAsNumber,
    turn: field("turn").checked,
  };
  return orderKept.of(
    [shown, orderDesign, ...Object.values(form), settings, locale],
    () =>
      orderOf(
        shown,
        design,
        form,
        (object, words) =>
          outline(
            words,
            object.fontSize,
            straightLayout(object),
            object.fontFamily,
          ),
        settings,
        locale,
      ),
  );
}
const showOrderPreview = previewSheet(orderSheet, orderForm, () => {
  const order = orderNow();
  orderSummary.innerHTML = current
    ? orderSummaryHtml(order, current, locale, settings.currency)
    : "";
  // The note of what was saved stays: a preview drawn anew, as when the field gives
  // its focus to the button or the document changes, says nothing of new files.
  orderSave.disabled = orderSaving || typeof order === "string";
  if (typeof order !== "string") {
    showOrderPlates(order.plates.length);
  }
  return typeof order === "string" || !current
    ? order
    : { label: order.label, operations: orderPreview(current, order) };
});
// The phone in the home network, as docs/phone.md says: the sheet turns it on, shows
// the QR code that pairs one more phone, and the phones paired; a message of a phone
// goes into the chat as if it were typed here.
const phoneSheet = document.querySelector("#phone-sheet") as HTMLDialogElement;
const phoneForm = document.querySelector("#phone-form") as HTMLFormElement;
const phoneButton = document.querySelector(
  '#titlebar [data-command="phone"]',
) as HTMLElement;
let phoneTimer: number | undefined;
/** The wait for a new code after wrong ones ended the last, one at a time. */
let phonePause: number | undefined;
/** Asks how the phones stand, with a code that pairs one only while the sheet shows it. */
function askPhone() {
  void window.app.phone.status(phoneSheet.open).then(showPhone);
}
function showPhone(status: PhoneStatus) {
  phoneButton.dataset.on = String(status.on);
  phoneButton.dataset.connected = String(status.connected > 0);
  if (phoneSheet.open) {
    // Drawn anew as a phone comes or goes: the keyboard stays at the button where it was,
    // or goes to the switch, where that button is gone or the switch waited for the
    // server, which let the focus go.
    const focused = document.activeElement as HTMLElement;
    const inForm =
      phoneForm.contains(focused) ||
      (phoneForm.dataset.switching === "true" && focused === document.body);
    const id = focused.dataset.remove ?? "";
    phoneForm.innerHTML = phoneSheetHtml(status, locale);
    delete phoneForm.dataset.switching;
    if (inForm) {
      const button =
        phoneForm.querySelector<HTMLElement>(
          `[data-remove="${CSS.escape(id)}"]`,
        ) ?? phoneForm.querySelector<HTMLElement>('input[name="on"]');
      button?.focus();
    }
    // A new code comes a moment after wrong ones ended the last.
    if (status.paused) {
      window.clearTimeout(phonePause);
      phonePause = window.setTimeout(askPhone, 5_000);
    }
  }
}
// The push of Home Assistant, in a form of its own, which the status leaves as it is.
const phoneNotify = document.querySelector("#phone-notify") as HTMLFormElement;
async function showNotify(
  said: NotifySaid | null = null,
  typed?: { url: string; service: string },
) {
  phoneNotify.innerHTML = phoneNotifyHtml(
    await window.app.phone.notify(),
    locale,
    said,
    typed,
  );
}
/** The address and the service as typed in the form, saved or not. */
function typedNotify() {
  const { url = "", service = "" } = formValues(phoneNotify);
  return { url, service };
}
phoneNotify.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(phoneNotify);
  const typed = typedNotify();
  void window.app.phone
    .setNotify({ ...typed, token: String(data.get("token") ?? "") })
    .then((saved) =>
      "refused" in saved
        ? showNotify({ kind: "refused", why: saved.refused }, typed)
        : showNotify({ kind: "saved" }),
    );
});
phoneNotify.addEventListener("click", (event) => {
  const act = (event.target as Element).closest<HTMLElement>("[data-notify]")
    ?.dataset.notify;
  if (act === "test") {
    void window.app.phone
      .testNotify()
      .then((problem) =>
        showNotify(
          problem === null
            ? { kind: "sent" }
            : { kind: "failed", message: problem },
          typedNotify(),
        ),
      );
  } else if (act === "remove") {
    void window.app.phone.setNotify(null).then(() => showNotify());
  }
});
async function openPhoneSheet() {
  const status = await window.app.phone.status();
  if (!phoneSheet.open) {
    phoneSheet.showModal();
  }
  showPhone(status);
  void showNotify();
  // The code to pair with changes after a while: the sheet asks anew while it is open.
  window.clearInterval(phoneTimer);
  phoneTimer = window.setInterval(askPhone, 30_000);
}
phoneSheet.addEventListener("close", () => window.clearInterval(phoneTimer));
phoneForm.addEventListener("change", (event) => {
  const toggle = (event.target as Element).closest<HTMLInputElement>(
    'input[name="on"]',
  );
  if (toggle) {
    toggle.disabled = true;
    phoneForm.dataset.switching = "true";
    void window.app.phone.set(toggle.checked).then(showPhone);
  }
});
phoneForm.addEventListener("click", (event) => {
  const remove = (event.target as Element).closest<HTMLElement>(
    "[data-remove]",
  );
  if (remove?.dataset.remove) {
    void window.app.phone.remove(remove.dataset.remove).then(showPhone);
  }
});
window.app.phone.onChanged(askPhone);
askPhone();
window.app.phone.onPrompt(async ({ prompt, files, objects, choice }) => {
  // A picture of a slideshow chosen on the phone, as if Use This One was clicked here.
  if (choice) {
    void chooseSlide(choice);
    return;
  }
  // The objects that the phone points at, as the chips of the field point at them.
  const pointed: Pending[] = objects.flatMap((id) => {
    const object = referenceOf(id);
    return object ? [{ object }] : [];
  });
  const items: Pending[] = await Promise.all(
    files.map(async (each) => {
      const file = new File([each.data as Uint8Array<ArrayBuffer>], each.name, {
        type: pictureType(each.name),
      });
      const thumb = await thumbnailOf(file);
      return {
        file,
        ...(thumb ? { thumb } : {}),
        ...(each.sketch ? { sketch: each.sketch } : {}),
      };
    }),
  );
  showPanel("chat");
  // While the agent works, the message steers it with its photos.
  void send(prompt, [...pointed, ...items]);
});

function openOrderSheet() {
  if (!current) {
    return;
  }
  orderDesign = materialDesign(current, stillThere(current, selection));
  const fields = placeholders(current, orderDesign);
  (orderForm.querySelector("#order-fields") as HTMLElement).textContent =
    fields.length > 0
      ? text("order.fields", {
          fields: fields.map((each) => `{${each}}`).join(", "),
        })
      : text("order.noFields");
  orderSaved.hidden = true;
  orderSheet.showModal();
  showOrderPreview();
  // The fonts of its texts, where the page hasn't read them yet: the preview anew.
  void readDesignFonts(current, orderDesign).then((read) => {
    if (read) {
      showOrderPreview();
    }
  });
}
/** Reads the fonts of the texts of a design that hold placeholders; whether it read one. */
async function readDesignFonts(shown: Document, ids: readonly string[]) {
  let read = false;
  for (const id of ids) {
    const object = shown.objects[id];
    if (
      object?.kind === "text" &&
      !fonts.has(object.fontFamily) &&
      placeholders(shown, [id]).length > 0
    ) {
      read = (await fontFor(object.fontFamily)) !== null || read;
    }
  }
  return read;
}
orderForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => orderSheet.close());
// The plates of the order into the drawing, in place of the design, as one step: the
// sheet closes, and the bar of the plates takes them on, to laser one after the other.
orderForm
  .querySelector('[data-order="plates"]')
  ?.addEventListener("click", () => {
    const order = orderNow();
    if (typeof order === "string" || !current) {
      return;
    }
    const shown = current;
    orderSheet.close();
    void commit({
      label: order.label,
      operations: [
        ...orderPreview(shown, order),
        ...(order.plates.length === platesOf(shown)
          ? []
          : [{ type: "set-plates" as const, plates: order.plates.length }]),
      ],
    });
  });
// Closed, the view goes back to the artboard where it showed several plates.
orderSheet.addEventListener("close", () => {
  orderKept.forget();
  if (orderShown > 1) {
    fitArtboard();
  }
  orderShown = 0;
});
// A table of orders from a file: its text goes into the field, as if pasted.
const orderFile = orderForm.elements.namedItem("file") as HTMLInputElement;
orderForm
  .querySelector('[data-order="load"]')
  ?.addEventListener("click", () => orderFile.click());
orderFile.addEventListener("change", async () => {
  const file = orderFile.files?.[0];
  orderFile.value = "";
  if (!file || file.size > MAX_ORDER_FILE) {
    return;
  }
  const rows = orderForm.elements.namedItem("rows") as HTMLTextAreaElement;
  rows.value = orderFileText(await file.arrayBuffer());
  rows.dispatchEvent(new Event("input", { bubbles: true }));
});
orderForm.addEventListener("submit", (event) => {
  // The sheet stays open, and says what was saved.
  event.preventDefault();
  const order = orderNow();
  if (typeof order === "string") {
    return;
  }
  orderSave.disabled = true;
  orderSaving = true;
  orderSaved.hidden = true;
  void window.app
    .orderFiles(order.plates.map((plate) => plate.document))
    .then((count) => {
      if (count) {
        orderSaved.textContent =
          count === 1 ? text("order.savedOne") : text("order.saved", { count });
        orderSaved.hidden = false;
      }
    })
    .catch((error: unknown) => {
      orderSaved.textContent = text("order.notSaved");
      orderSaved.hidden = false;
      keepProblem(error);
    })
    .finally(() => {
      orderSaving = false;
      orderSave.disabled = false;
    });
});
// What was saved is said until the order changes: a new entry in the form.
orderForm.addEventListener("input", () => {
  orderSaved.hidden = true;
});
// The quote of the design: what it costs to make and what to charge for a count of
// pieces, reckoned by the main process from the open document, the library and the
// settings, the minutes of assembly from the newest guide of the chat unless typed;
// its button saves it as a PDF where the user chooses.
const quoteSheet = document.querySelector("#quote-sheet") as HTMLDialogElement;
const quoteForm = document.querySelector("#quote-form") as HTMLFormElement;
const quoteBody = quoteForm.querySelector("#quote-body") as HTMLElement;
const quoteSaved = quoteForm.querySelector(".quote-saved") as HTMLElement;
const quoteSave = quoteForm.querySelector(
  '[type="submit"]',
) as HTMLButtonElement;
// Each ask of the sheet, counted, so that only the answer to the last one shows.
let quoteAsks = 0;
/** What the fields of the sheet ask. */
function quoteAsk() {
  const field = (name: string) =>
    (quoteForm.elements.namedItem(name) as HTMLInputElement).value;
  return quoteFieldsAsk({ count: field("count"), assembly: field("assembly") });
}
/** The quote of the fields as they are, once the main process reckoned it. */
async function showQuote() {
  const asked = ++quoteAsks;
  const ask = quoteAsk();
  try {
    const shown = await window.app.quote(ask);
    if (asked !== quoteAsks) {
      return;
    }
    (quoteForm.elements.namedItem("assembly") as HTMLInputElement).placeholder =
      assemblyPlaceholder(shown.guide);
    quoteBody.innerHTML = quoteSheetHtml(
      shown,
      ask.assemblyMinutes !== null,
      locale,
    );
  } catch (error) {
    keepProblem(error);
  }
}
function openQuoteSheet() {
  quoteSaved.hidden = true;
  quoteBody.textContent = text("quote.wait");
  quoteSheet.showModal();
  void showQuote();
}
quoteForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => quoteSheet.close());
quoteForm.addEventListener("input", () => {
  quoteSaved.hidden = true;
  void showQuote();
});
quoteForm.addEventListener("submit", (event) => {
  // The sheet stays open, and says where the PDF went.
  event.preventDefault();
  quoteSave.disabled = true;
  quoteSaved.hidden = true;
  void window.app
    .quotePdf({ ...quoteAsk(), design: activeTabName })
    .then((saved) => {
      if (saved) {
        quoteSaved.textContent =
          "name" in saved
            ? text("quote.saved", { name: saved.name })
            : text("quote.notSaved", { why: saved.problem });
        quoteSaved.hidden = false;
      }
    })
    .catch(keepProblem)
    .finally(() => {
      quoteSave.disabled = false;
    });
});
/**
 * Makes a material of the library the drawing's, as both pickers of the drawing's
 * material do, the layers panel and the sheet of the xTool devices: what the laser does
 * on each layer by its process and the material that the drawing keeps, as one step,
 * which both pickers then show. A material that no layer has values for is the
 * drawing's all the same, which its tooltip says. Returns what it did, in a line.
 */
function chooseMaterial(id: string): string | null {
  const material = materialOf(id, library.materials);
  if (!(current && material)) {
    return null;
  }
  const made = chooseMaterialEdit(current, material, locale, modulesHere());
  const said = chosenText(material, made.layers.length, locale);
  materialSelect.title =
    made.layers.length > 0 ? text("layers.materialHint") : said;
  void commit(made);
  return said;
}
// The material of the layers panel; its last line opens the sheet of the materials.
materialSelect.addEventListener("change", () => {
  chooseMaterial(materialSelect.value);
  if (current) {
    showLayers(current);
  }
});
// "Edit Materials…", the last line of every material picker, opens the sheet of the
// materials over the sheet that has the picker; the picker keeps what it showed, and
// the sheet that owns it hears nothing of the line. Each other choice is kept, so that
// the picker can go back to it.
document.addEventListener(
  "change",
  (event) => {
    const picker = event.target;
    if (
      !(
        picker instanceof HTMLSelectElement &&
        (picker === materialSelect || picker.dataset.picker !== undefined)
      )
    ) {
      return;
    }
    if (picker.value !== EDIT_MATERIALS) {
      picker.dataset.chosen = picker.value;
      return;
    }
    event.stopImmediatePropagation();
    picker.value = picker.dataset.chosen ?? "";
    openMaterialsSheet();
  },
  true,
);
/**
 * Draws the material pickers of the open sheets again for the library as it is now,
 * each keeping its choice; one whose material went tells its sheet, as a choice does.
 * The sheet of the xTool devices draws itself.
 */
function showMaterialPickers() {
  for (const picker of document.querySelectorAll<HTMLSelectElement>(
    ":is(dialog[open], #start-page) select[data-picker]:not(#laser-form select)",
  )) {
    const before = picker.value;
    picker.innerHTML = materialOptionsHtml(
      library.materials,
      locale,
      pickerChoiceOf(picker.dataset, before, [STAMP_RUBBER]),
    );
    if (picker.value !== before) {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  if (laserSheet.open) {
    showLaser(laserFields());
  }
}
/** Takes the library that main says, and shows it where it shows. */
function showLibrary(view: LibraryView) {
  library = view;
  if (current) {
    showLayers(current);
  }
  if (materialsSheet.open) {
    showMaterialsSheet();
  }
  showMaterialPickers();
}
void window.app.materials().then(showLibrary);
window.app.onMaterials(showLibrary);
/** Keeps a material in the library; says why not where main refuses it. */
async function keepMaterial(
  change: Promise<LibraryView | { refused: string }>,
): Promise<LibraryView | null> {
  const kept = await change;
  if ("refused" in kept) {
    if (materialsSheet.open) {
      refuseMaterial(kept.refused);
    } else {
      tell(text("refused.material"), kept.refused);
    }
    return null;
  }
  showLibrary(kept);
  return kept;
}
/**
 * The material of the drawing in the library, or the one named, such as the material
 * that a test tests, and a layer of the drawing, or null.
 */
function layerMaterial(
  layerId: string,
  materialId: string | null = null,
): { material: Material; layer: Document["layers"][number] } | null {
  const material = !current
    ? null
    : materialId
      ? library.materials.find((each) => each.id === materialId)
      : chosenMaterial(current, library.materials, locale)?.material;
  const layer = current?.layers.find((each) => each.id === layerId);
  return material && layer ? { material, layer } : null;
}
/**
 * A choice of the dropdown of presets of a layer: a preset sets the layer's values in
 * one step; the lines below it keep the values as a preset, or rename or delete the
 * one chosen.
 */
async function choosePreset(layerId: string, value: string) {
  const found = layerMaterial(layerId);
  if (!(current && found)) {
    return;
  }
  const { material, layer } = found;
  const process = layer.process as MaterialProcess;
  const matched = matchingPreset(
    material,
    layer,
    moduleOf(layer, modulesHere()),
  );
  // The dropdown shows the layer as it is until the step or the sheet changes it.
  showLayers(current);
  if (value === PRESET_ACTIONS.save) {
    openPresetSheet(layerId, null);
  } else if (value === PRESET_ACTIONS.rename && matched?.name) {
    openPresetSheet(layerId, matched.id);
  } else if (value === PRESET_ACTIONS.delete && matched?.name) {
    const yes = await askPage(
      text("presets.deleteAsk", { name: matched.name }),
      text("presets.deleteDetail", {
        material: material.name[locale],
        process: text(`process.${process}`),
      }),
      text("materials.delete"),
    );
    if (yes) {
      await keepMaterial(
        window.app.saveMaterial(withoutPreset(material, process, matched.id)),
      );
    }
  } else {
    await commit(presetEdit(current, layerId, material, value, modulesHere()));
  }
}
// The small sheet that names a preset: the values of a layer kept by a name, or a
// preset of the user's renamed. Enter keeps it, Escape leaves it.
const presetSheet = document.querySelector(
  "#preset-sheet",
) as HTMLDialogElement;
const presetForm = document.querySelector("#preset-form") as HTMLFormElement;
let presetAsked: {
  layer: string;
  renamed: string | null;
  material: string | null;
} | null = null;
function openPresetSheet(
  layerId: string,
  renamed: string | null,
  materialId: string | null = null,
) {
  const found = layerMaterial(layerId, materialId);
  const laser = found?.layer.laser;
  if (!(found && laser)) {
    return;
  }
  const { material, layer } = found;
  const preset = renamed
    ? material.presets?.[layer.process]?.find((each) => each.id === renamed)
    : undefined;
  presetAsked = { layer: layerId, renamed, material: materialId };
  presetForm.innerHTML = presetSheetHtml(
    {
      title: renamed ? "presets.renameTitle" : "presets.saveTitle",
      detail: text("presets.saveDetail", {
        material: material.name[locale],
        process: text(`process.${layer.process as MaterialProcess}`),
        values: laserText(
          laser,
          layer.process as MaterialProcess,
          moduleOf(layer, modulesHere()),
          locale,
        ),
      }),
      name: preset?.name ?? "",
      button: renamed ? "presets.renameButton" : "presets.saveButton",
    },
    locale,
  );
  presetSheet.showModal();
  presetForm.querySelector<HTMLInputElement>('[name="preset-name"]')?.select();
}
presetForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-preset-act="cancel"]')) {
    presetSheet.close();
  }
});
presetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const asked = presetAsked;
  const found = asked && layerMaterial(asked.layer, asked.material);
  const laser = found?.layer.laser;
  if (!(asked && found && laser)) {
    presetSheet.close();
    return;
  }
  const { material, layer } = found;
  const process = layer.process as MaterialProcess;
  const field = presetForm.querySelector(
    '[name="preset-name"]',
  ) as HTMLInputElement;
  const refusal = presetForm.querySelector(".refusal") as HTMLElement;
  if (!presetNameFree(material, process, field.value, asked.renamed)) {
    refusal.textContent = text("materials.refused.presetName");
    refusal.hidden = false;
    field.setAttribute("aria-invalid", "true");
    field.focus();
    return;
  }
  // Keeping values under the name of a preset of the process changes that preset.
  let kept: Material;
  try {
    kept = asked.renamed
      ? renamedPreset(material, process, asked.renamed, field.value)
      : withPreset(
          material,
          process,
          field.value,
          laser,
          layer.kerf,
          moduleOf(layer, modulesHere()),
        ).material;
  } catch (error) {
    refusal.textContent = refusalWords(error, locale);
    refusal.hidden = false;
    return;
  }
  presetSheet.close();
  void keepMaterial(window.app.saveMaterial(kept));
});
/**
 * The sheet that keeps the values of the cell of a material test that was clicked as a
 * preset of the material that its grid tests, else of the drawing's material.
 */
function openCellPresetSheet() {
  const cell = current ? testCellOf(current, pickedCell) : null;
  const test = cell && current ? materialTestOf(current, cell.group) : null;
  if (!(current && cell && test)) {
    return;
  }
  const { material, name } = testMaterial(
    current,
    test,
    library.materials,
    locale,
  );
  if (!material) {
    tell(
      text("refused.material"),
      name
        ? text("test.missing", { material: name })
        : text("test.chooseMaterial"),
    );
    return;
  }
  openPresetSheet(cell.layer.id, null, material.id);
}
/**
 * Keeps the kerf of the slot that holds the tab tight as the kerf of the material that
 * the selected kerf test tests, on the module of the X1 that cut it, in the library, for
 * every project.
 */
async function keepTestKerf(kerf: number) {
  const selected = current
    ? selectedTest(current, stillThere(current, selection))
    : null;
  const material =
    current && selected
      ? testMaterial(current, selected.test, library.materials, locale).material
      : null;
  if (!(current && selected && material)) {
    return;
  }
  // Where the slot of no kerf fits, the cut is too fine to make up for: the material
  // keeps none. Either way the kerf is measured now, for the module that cut the test.
  const module = kerfTestModule(current, selected.group, modulesHere());
  const kept = await keepMaterial(
    window.app.saveMaterial(withMaterialKerf(material, kerf, module)),
  );
  if (kept) {
    canvasStatus.textContent = text("test.kerfKept", {
      material: material.name[locale],
      module: MODULE_NAMES[module],
      kerf: `${formatNumber(locale, kerf)} mm`,
    });
    repaint();
    // The design of the material offered the kerf at once, as the test was cut for it.
    const saved = kept.materials.find((each) => each.id === material.id);
    if (saved) {
      await applyKerf(saved, true);
    }
  }
}
/**
 * Brings the design to the measured kerf of a material as one step that undo takes
 * back, its boxes, kits and layers to cut, after a question that shows each change
 * where `ask`; whether it did.
 */
async function applyKerf(material: Material, ask: boolean): Promise<boolean> {
  const offer = current
    ? kerfOffer(current, material, locale, modulesHere())
    : null;
  if (
    !offer ||
    (ask &&
      !(await askPage(
        text("kerfApply.title", { kerf: offer.kerf }),
        offer.detail,
        offer.label,
      )))
  ) {
    return false;
  }
  const done = await commit({
    label: offer.plan.label,
    operations: offer.plan.operations,
  });
  if (done) {
    canvasStatus.textContent = text("kerfApply.done", { kerf: offer.kerf });
  }
  return done;
}
/**
 * Asks to bring the boxes and the kits to the kerf that the user measured for the module
 * that cuts them now, as after another module was chosen: their joints made up for that
 * of the one before.
 */
async function offerKerf() {
  const material = current
    ? chosenMaterial(current, library.materials, locale)?.material
    : null;
  if (material) {
    await applyKerf(material, true);
  }
}
/**
 * Apply to the design: the measured kerf of the material that the selected kerf test
 * tests, at once as its button says it; or, from the commands, that of the drawing's
 * material after the question, and why nothing changes where nothing does.
 */
async function applyMaterialKerf(from: "test" | "drawing") {
  if (!current) {
    return;
  }
  const selected =
    from === "test"
      ? selectedTest(current, stillThere(current, selection))
      : null;
  const material =
    from === "drawing"
      ? (chosenMaterial(current, library.materials, locale)?.material ?? null)
      : selected
        ? testMaterial(current, selected.test, library.materials, locale)
            .material
        : null;
  if (
    from === "drawing" &&
    !(material && kerfOffer(current, material, locale, modulesHere()))
  ) {
    tell(text("kerfApply.none"), text("kerfApply.noneDetail"));
    return;
  }
  if (material) {
    await applyKerf(material, from === "drawing");
  }
}
// The sheet of the materials: the library on the left, the one chosen on the right,
// each change of a field kept at once; a new one starts from the one shown.
const materialsSheet = document.querySelector(
  "#materials-sheet",
) as HTMLDialogElement;
const materialsForm = document.querySelector(
  "#materials-form",
) as HTMLFormElement;
const sampleFile = document.querySelector(
  "#material-sample-file",
) as HTMLInputElement;
let materialShown: string | null = null;
/** What the details show of a material, which they draw again where it changes. */
let detailShown = "";
function openMaterialsSheet() {
  materialsForm.innerHTML = materialsSheetHtml(locale);
  materialShown =
    (current && chosenMaterial(current, library.materials)?.material?.id) ??
    null;
  detailShown = "";
  showMaterialsSheet();
  materialsSheet.showModal();
  materialsForm
    .querySelector<HTMLElement>('.material-item[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
  void window.app.materials().then(showLibrary);
}
/** Says why not below the details; nothing clears it. */
function refuseMaterial(why: string) {
  const refusal = materialsForm.querySelector(".refusal") as HTMLElement | null;
  if (refusal) {
    refusal.textContent = why;
    refusal.hidden = why === "";
  }
}
/** The material that the details show, from the library. */
function shownMaterial() {
  return library.materials.find((each) => each.id === materialShown);
}
/**
 * The library in the sheet: the list, and the details of the one shown, drawn again
 * where it changed, unless the user is in a field of it whose material changed only
 * by its values, as the fields say them already; the field keeps its focus.
 */
function showMaterialsSheet() {
  const list = materialsForm.querySelector(".materials-list") as HTMLElement;
  const detail = materialsForm.querySelector(
    ".materials-detail",
  ) as HTMLElement;
  if (!shownMaterial()) {
    materialShown = library.materials[0]?.id ?? null;
  }
  const material = shownMaterial();
  const inList = list.contains(document.activeElement);
  list.innerHTML = materialListHtml(library, materialShown, locale);
  if (inList) {
    list.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }
  (
    materialsForm.querySelector(
      '[data-materials-act="delete"]',
    ) as HTMLButtonElement
  ).disabled = !material;
  (
    materialsForm.querySelector(
      '[data-materials-act="restore"]',
    ) as HTMLButtonElement
  ).disabled = !library.restorable;
  const bed = !!current?.bed?.photo;
  const shape = material
    ? JSON.stringify([
        material.id,
        material.origin,
        bed,
        Object.values(material.presets ?? {}).map((each) =>
          (each ?? []).map((preset) => preset.id),
        ),
        (material.samples ?? []).map((each) => each.id),
      ])
    : "";
  const focused = document.activeElement as HTMLInputElement | null;
  const editing = !!focused && detail.contains(focused);
  if (editing && shape === detailShown) {
    return;
  }
  detailShown = shape;
  detail.innerHTML = material ? materialDetailHtml(material, locale, bed) : "";
  if (editing && focused.name) {
    detail
      .querySelector<HTMLInputElement>(`[name="${CSS.escape(focused.name)}"]`)
      ?.focus();
  }
}
/** The fields of the details by their names. */
function detailValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const input of materialsForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >(".materials-detail :is(input, select)[name]")) {
    values[input.name] = input.value;
  }
  return values;
}
/**
 * The change of a field on its way to the library, which a button pressed right after
 * waits for: each keeps the whole material, so it would take the change back.
 */
let materialKept: Promise<unknown> = Promise.resolve();
/** The field of the details whose value was refused, and still is; null for none. */
function refusedField(): HTMLElement | null {
  return materialsForm.querySelector<HTMLElement>(
    ".materials-detail [aria-invalid]",
  );
}
/** Keeps the material shown as its fields say it, or marks the field that is wrong. */
function keepShownMaterial() {
  const material = shownMaterial();
  if (!material) {
    return;
  }
  for (const wrong of materialsForm.querySelectorAll("[aria-invalid]")) {
    wrong.removeAttribute("aria-invalid");
  }
  const read = sheetMaterial(material, detailValues(), locale);
  if ("refused" in read) {
    refuseMaterial(text(read.refused));
    materialsForm
      .querySelector(`[name="${CSS.escape(read.field)}"]`)
      ?.setAttribute("aria-invalid", "true");
    return;
  }
  refuseMaterial("");
  materialKept = keepMaterial(window.app.saveMaterial(read.material)).catch(
    sayFailure,
  );
}
materialsForm.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (!field.closest(".materials-detail")) {
    return;
  }
  // No price leaves no amount behind, which would ask what it is for.
  if (field.name === "price-per" && field.value === "") {
    for (const input of materialsForm.querySelectorAll<HTMLInputElement>(
      '.materials-detail input[name^="price-"]',
    )) {
      input.value = "";
    }
  }
  keepShownMaterial();
});
// Enter in a field keeps it, as leaving it does, and leaves the sheet open.
materialsForm.addEventListener("keydown", (event) => {
  const field = event.target as HTMLElement;
  if (event.key === "Enter" && field.matches(".materials-detail input")) {
    event.preventDefault();
    keepShownMaterial();
  } else if (field.matches(".material-item")) {
    // The arrow keys go through the list, as through any list to choose from.
    const items = [
      ...materialsForm.querySelectorAll<HTMLElement>(".material-item"),
    ];
    const to = materialStep(event.key, items.indexOf(field), items.length);
    if (to !== null) {
      event.preventDefault();
      items[to]?.click();
    }
  }
});
materialsForm.addEventListener("submit", (event) => event.preventDefault());
materialsForm.addEventListener("click", (event) => {
  void materialsClick(event.target as HTMLElement);
});
async function materialsClick(target: HTMLElement) {
  // The details name their material too, but a click in them chooses none.
  const named = target.closest<HTMLElement>("[data-material]");
  const item = named?.classList.contains("material-item") ? named : null;
  const act = target.closest<HTMLElement>("[data-materials-act]")?.dataset
    .materialsAct;
  // A value refused as this very press left its field stays to be read and changed,
  // where the sheet would close or show another material without it; Escape lets it go.
  const refused = refusedField();
  if (refused && (item || act === "done")) {
    refused.focus();
    return;
  }
  if (item) {
    materialShown = item.dataset.material as string;
    refuseMaterial("");
    showMaterialsSheet();
    return;
  }
  // With what was typed a moment before, whose save ends first.
  await materialKept;
  const material = shownMaterial();
  const added = target.closest<HTMLElement>("[data-preset-add]")?.dataset
    .presetAdd as MaterialProcess | undefined;
  const removed = target.closest<HTMLElement>("[data-preset-delete]")?.dataset
    .presetDelete;
  const sample = target.closest<HTMLElement>("[data-sample-delete]")?.dataset
    .sampleDelete;
  if (material && added) {
    await keepMaterial(
      window.app.saveMaterial(presetAdded(material, added, locale)),
    );
    // The name of the new preset, to type over.
    materialsForm
      .querySelector<HTMLInputElement>(
        `.material-process[data-process="${added}"] .material-preset:last-child input`,
      )
      ?.select();
    return;
  }
  if (material && removed) {
    const [process, id] = removed.split(":") as [MaterialProcess, string];
    await keepMaterial(
      window.app.saveMaterial(withoutPreset(material, process, id)),
    );
    return;
  }
  if (material && sample) {
    await keepMaterial(
      window.app.saveMaterial(withoutSample(material, sample)),
    );
    return;
  }
  switch (act) {
    case "new": {
      const made = await window.app.addMaterial(
        text("materials.newName"),
        materialShown ?? "",
      );
      if ("refused" in made) {
        refuseMaterial(made.refused);
        return;
      }
      materialShown = made.added;
      showLibrary(made);
      materialsForm
        .querySelector<HTMLElement>('.material-item[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
      materialsForm.querySelector<HTMLInputElement>('[name="name"]')?.select();
      return;
    }
    case "delete": {
      if (
        material &&
        (await askPage(
          text("materials.deleteAsk", { name: material.name[locale] }),
          text(
            material.origin === "own"
              ? "materials.deleteOwn"
              : "materials.deleteBuiltIn",
          ),
          text("materials.delete"),
        ))
      ) {
        await keepMaterial(window.app.deleteMaterial(material.id));
      }
      return;
    }
    case "restore": {
      if (
        await askPage(
          text("materials.restoreAsk"),
          text("materials.restoreDetail"),
          text("materials.restore"),
        )
      ) {
        await keepMaterial(window.app.restoreMaterials());
      }
      return;
    }
    case "sample-bed":
      if (material) {
        await keepMaterial(
          window.app.addMaterialSample(material.id, { box: selectionFrame() }),
        );
        showSamples();
      }
      return;
    case "sample-file":
      sampleFile.value = "";
      sampleFile.click();
      return;
    case "done":
      materialsSheet.close();
      return;
  }
}
// A picture file as an example photo of the material shown.
sampleFile.addEventListener("change", async () => {
  const file = sampleFile.files?.[0];
  const material = shownMaterial();
  if (!(file && material)) {
    return;
  }
  const read = new Uint8Array(await file.arrayBuffer());
  // A WebP as a PNG, as the main process reads PNG and JPEG.
  const made = isWebp(read)
    ? await webpAs(read, "image/png", picturePage)
    : read;
  const bytes = typeof made === "string" ? read : made;
  await keepMaterial(window.app.addMaterialSample(material.id, { bytes }));
  showSamples();
});
/** Scrolls the example photos of the details into view, where one was added. */
function showSamples() {
  materialsForm
    .querySelector(".material-sample-buttons")
    ?.scrollIntoView({ block: "nearest" });
}
// A double click on the name renames the layer in place: Enter or leaving the field
// keeps the name, Escape keeps the old one.
layerList.addEventListener("dblclick", (event) => {
  const name = (event.target as HTMLElement).closest<HTMLElement>(".name");
  const id = layerIdOf(name);
  const layer = current?.layers.find((each) => each.id === id);
  if (!(name && id && layer)) {
    return;
  }
  const field = document.createElement("input");
  field.type = "text";
  field.className = "rename";
  field.value = layer.name;
  field.setAttribute("aria-label", text("layers.rename"));
  name.replaceWith(field);
  field.focus();
  field.select();
  const tab = currentTab;
  let done = false;
  const end = (keep: boolean) => {
    if (done) {
      return;
    }
    done = true;
    const value = field.value.trim();
    field.remove();
    // Another tab chosen meanwhile has its own layers in the list already.
    if (current && currentTab === tab) {
      showLayers(current);
      if (keep && value && value !== layer.name) {
        void commit(layerPatchEdit(current, layer.id, { name: value }));
      }
    }
  };
  field.addEventListener("keydown", (key) => {
    key.stopPropagation();
    if (key.key === "Enter") {
      end(true);
    } else if (key.key === "Escape") {
      end(false);
    }
  });
  field.addEventListener("blur", () => end(true));
});
// Dragging a row moves the layer: before the row under the pointer, or after it in
// its lower half.
let draggedLayer: string | null = null;
function dropPlace(event: DragEvent): number | null {
  const rows = [...layerList.querySelectorAll<HTMLElement>("li.layer")];
  const row = (event.target as HTMLElement).closest<HTMLElement>("li.layer");
  if (!row) {
    return null;
  }
  const box = row.getBoundingClientRect();
  const below = event.clientY > box.top + box.height / 2;
  return rows.indexOf(row) + (below ? 1 : 0);
}
function clearDropMarks() {
  for (const row of layerList.querySelectorAll(".drop-before, .drop-after")) {
    row.classList.remove("drop-before", "drop-after");
  }
}
layerList.addEventListener("dragstart", (event) => {
  draggedLayer = layerIdOf(event.target);
  if (draggedLayer && event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedLayer);
    (event.target as HTMLElement).classList.add("dragging");
  }
});
layerList.addEventListener("dragover", (event) => {
  const place = draggedLayer ? dropPlace(event) : null;
  if (place === null) {
    return;
  }
  event.preventDefault();
  clearDropMarks();
  const rows = layerList.querySelectorAll<HTMLElement>("li.layer");
  const before = rows[place];
  if (before) {
    before.classList.add("drop-before");
  } else {
    rows[rows.length - 1]?.classList.add("drop-after");
  }
});
layerList.addEventListener("drop", (event) => {
  const place = dropPlace(event);
  const id = draggedLayer;
  clearDropMarks();
  // A file from outside goes on to the window, which opens it or brings it in.
  if (!(current && id && place !== null)) {
    return;
  }
  event.preventDefault();
  const rows = [...layerList.querySelectorAll<HTMLElement>("li.layer")];
  const from = rows.findIndex((row) => row.dataset.layer === id);
  void commit(moveLayerEdit(current, id, place > from ? place - 1 : place));
});
layerList.addEventListener("dragend", () => {
  draggedLayer = null;
  clearDropMarks();
  for (const row of layerList.querySelectorAll(".dragging")) {
    row.classList.remove("dragging");
  }
});

// The frame of the selection, which scales and turns it.
/** The box around the boxes, or null without any. */
function frameOf(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }
  // Not spread into Math.min, which throws from some 120,000 boxes on.
  let [x, y, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const box of boxes) {
    x = Math.min(x, box.x);
    y = Math.min(y, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}
/** The frame of the selection as worked out last, for the document and the selection it is of. */
let frameKept: {
  document: Document;
  selection: readonly string[];
  frame: Box | null;
} | null = null;
/**
 * The frame of the selection in the document of now, or null without one; kept while
 * both stay the same, as each move of the pointer over the canvas asks for it.
 */
function selectionFrame(): Box | null {
  if (!current) {
    return null;
  }
  const shown = current;
  if (frameKept?.document === shown && frameKept.selection === selection) {
    return frameKept.frame;
  }
  const frame = frameOf(
    stillThere(shown, selection).flatMap((id) => {
      const box = boundsOf(shown.objects[id] as DrawObject, measure);
      return box ? [box] : [];
    }),
  );
  frameKept = { document: shown, selection, frame };
  return frame;
}
/** The handle of the frame under the point, within 5 pixels at every zoom. */
function handleOf(frame: Box, point: [number, number], shown: View) {
  const ratio = window.devicePixelRatio;
  return handleAt(
    frame,
    point,
    (5 * ratio) / shown.scale,
    (ROTATE_GAP * ratio) / shown.scale,
    (SIDE_WITH_HANDLE * ratio) / shown.scale,
  );
}
/** CanvasKit moves the points of a path, so that a scale goes into the path itself. */
const transformPath: TransformPath = (d, [a, b, c, dd, e, f]) => {
  const path = kit.Path.MakeFromSVGString(d);
  if (!path) {
    return null;
  }
  // A path of CanvasKit doesn't change; a builder copies it and moves its points.
  const builder = new kit.PathBuilder(path);
  path.delete();
  builder.transform([a, c, e, b, dd, f, 0, 0, 1]);
  const moved = builder.detachAndDelete();
  const data = moved.toSVGString();
  moved.delete();
  return data;
};

// Shapes made of shapes, and contours at a distance, which CanvasKit computes.
/** The distance of the contour, as the user typed it last. */
let contourDistance = "2";
/** Whether the contour of a picture cuts its holes too, as the box beside its buttons says; else as a contour goes by default. */
function contourHoles(): true | undefined {
  return (
    inspector.querySelector<HTMLInputElement>('input[data-act="contour:holes"]')
      ?.checked || undefined
  );
}
/** The gap that Space spaces the selection by, as typed. */
let spacingGap = "5";
let spreadCount = "3";
/** The radius that Round rounds the corners of paths by, as typed. */
let roundRadius = "2";
/** The lines per mm of the machine whose working area the artboard is, where it is one. */
function machineLines(document: Document): number | undefined {
  return machineOf(document.artboard, settings.machines)?.linesPerMm;
}
/**
 * Engraves a picture as the raster says, its dots made off the page, or brings it back
 * as it came, as one step; nothing where the picture changed meanwhile. Whether a step
 * came of it.
 */
async function engraveAs(
  id: string,
  raster: Raster | null,
  joins?: string,
): Promise<boolean> {
  if (!current) {
    return false;
  }
  const picture = current.objects[id];
  const src =
    raster && picture?.kind === "image"
      ? await pictureJobs({
          kind: "engrave",
          picture,
          raster,
          lines: machineLines(current),
          most: MAX_RASTER_PIXELS,
        })
      : null;
  const edit =
    current?.objects[id] === picture
      ? rasterEdit(current, id, raster, src)
      : null;
  await commit(edit && joins ? { ...edit, joins } : edit);
  return edit !== null;
}

/** The last engraving that the user chose for each picture, which one before it doesn't take the place of. */
const engravingChosen = new Map<string, Raster | null>();
/**
 * Engraves a picture as the user chose it, or brings it back; one that was moved or
 * changed while its dots were made, again as it is then, so that the last choice stays.
 */
async function engraveChosen(id: string, raster: Raster | null) {
  const tab = currentTab;
  engravingChosen.set(id, raster);
  for (
    let tries = 0;
    tries < MOVED_TRIES &&
    currentTab === tab &&
    engravingChosen.get(id) === raster;
    tries += 1
  ) {
    const picture = current?.objects[id];
    if (
      (await engraveAs(id, raster)) ||
      !current?.objects[id] ||
      current.objects[id] === picture
    ) {
      return;
    }
  }
}

/** A slider of the adjustments let go, and the step that it joins. */
interface SliderStep {
  readonly id: string;
  readonly key: SliderKey;
  readonly value: number;
  readonly joins: string;
  /** The tab of the picture, as another drawing has another object of its id. */
  readonly tab: number | undefined;
}
/**
 * Engraves a picture as a slider was let go, as one step, on top of the step of the
 * slider before once that is done, so that none is lost while the dots are made;
 * where it moves on meanwhile, only its last value. A step whose picture changed
 * while its dots were made, as when the document of the step before came only then,
 * is engraved again on the picture as it is now.
 */
const commitSlider = sliderSteps<SliderStep>(
  async ({ id, key, value, joins, tab }) => {
    const picture = currentTab === tab ? current?.objects[id] : undefined;
    if (!(picture?.kind === "image" && picture.raster)) {
      return "nothing";
    }
    engravingChosen.delete(id);
    if (await engraveAs(id, { ...picture.raster, [key]: value }, joins)) {
      return "made";
    }
    return current?.objects[id] === picture ? "nothing" : "moved";
  },
  // Where nothing came of it, the canvas shows the picture as it is again.
  () => repaint(),
);

/** The most dots that the canvas shows of a picture while a slider of its adjustments moves, so that it follows the slider. */
const ADJUSTING_PIXELS = 1_500_000;
/** The adjustment that the canvas shows next while a slider moves, and whether one is being engraved now. */
let adjustNext: { readonly id: string; readonly raster: Raster } | null = null;
let adjustBusy = false;
/**
 * Shows the picture on the canvas adjusted as a slider stands, its dots made off the
 * page at fewer of them where it is large, the last position only where the slider
 * moves faster than the dots come; no step until the slider is let go.
 */
async function showAdjusted(id: string, raster: Raster) {
  adjustNext = { id, raster };
  if (adjustBusy) {
    return;
  }
  adjustBusy = true;
  while (adjustNext && sliderHold.held && current) {
    const next = adjustNext;
    adjustNext = null;
    const picture = current.objects[next.id];
    const src =
      picture?.kind === "image"
        ? await pictureJobs({
            kind: "engrave",
            picture,
            raster: next.raster,
            lines: machineLines(current),
            most: ADJUSTING_PIXELS,
          }).catch((error: unknown) => {
            // One that failed holds up none of the positions after it.
            keepProblem(error);
            return null;
          })
        : null;
    if (src && sliderHold.held && current?.objects[next.id] === picture) {
      draw(
        applyAll(current, [
          {
            type: "update-object",
            id: next.id,
            patch: { src, raster: next.raster },
          },
        ]).document,
      );
    }
  }
  adjustBusy = false;
}
let repeatFields: RepeatFields = DEFAULT_REPEAT;
/** The space that the nestings of the window keep, as typed last. */
let nestSpace: NestSpace = DEFAULT_NEST_SPACE;
/** The geometry that CanvasKit does, its results with their holes kept as holes. */
const geometry: Geometry = kitGeometry(kit);

/** The geometry of an icon: its lines with round ends and corners, its filled parts united with them. */
const iconGeometry: IconGeometry = {
  stroke: (d, width) => geometry.stroke(d, width, true),
  unite: (a, b) => geometry.combine(a, b, "union"),
};

/**
 * The geometry in which a picture's outline is what it shows, traced from its pixels
 * off the page, with its holes where asked: the outlines of the pictures among `ids`
 * traced first, as a contour asks them.
 */
async function tracingOf(
  document: Document,
  ids: readonly Id[],
  holes: boolean | undefined,
): Promise<Geometry> {
  const outlines = new Map<Id, string | null>();
  for (const id of ids) {
    const picture = document.objects[id];
    if (picture?.kind === "image") {
      outlines.set(
        id,
        await pictureJobs({ kind: "outline", picture, holes: holes === true }),
      );
    }
  }
  return {
    ...geometry,
    outline: (object) =>
      object.kind === "image"
        ? (outlines.get(object.id) ?? null)
        : geometry.outline(object),
  };
}
/** The contours that stickers of objects are cut along, those of many shapes united off the page. */
function contoursOf(
  document: Document,
  ids: readonly Id[],
  distance: number,
  tracing: Geometry,
  holes: boolean | undefined,
): Promise<Edit | null> {
  return stickerContours(
    document,
    ids,
    distance,
    tracing,
    combineWeight(document, ids) < COMBINE_OFF_PAGE ? geometry : combining,
    (name) => text("inspector.contourOf", { name }),
    holes,
  );
}
// The shapes of a large combination, outlined and combined by workers off the page,
// each with CanvasKit of its own, so that the window stays to be used meanwhile.
const combining = combiners(
  () => new Worker("combine.js") as unknown as CombineWorker,
  combineWorkers(navigator.hardwareConcurrency),
  geometry,
  (why) => console.warn("A worker that combines shapes failed:", why),
);
const outlinesOnPage = outlinesHere(geometry);
/** What makes the outlines of objects for a kerf, a stencil or a weld: the page for a few small ones, else the workers. */
function outlinesFor(
  document: Document,
  ids: readonly Id[],
): KerfMaker & LettersMaker {
  return combineWeight(document, ids) < OUTLINES_OFF_PAGE
    ? outlinesOnPage
    : combining;
}
/**
 * How often the canvas draws the shapes that a combination has so far, at most, in ms;
 * shapes that take long to draw wait four times as long as they took, so that the
 * window spends most of its time on the user.
 */
const COMBINE_FRAME = 250;
/** How often the page tells the main process that a combination is still at work, in ms. */
const COMBINE_BEAT = 5_000;
/**
 * The step that combines shapes into one path: a few small ones at once on the page,
 * as before; many detailed ones by the workers, while the bar above the canvas, and
 * for the chat the row of its tool, count the pairs combined, and the canvas shows the
 * shapes that it has so far. `alive` hears that it is still at work: after each pair,
 * and every few seconds while a long pair runs. Where nothing comes of it, the canvas
 * shows the drawing as it was; otherwise the last shapes stay until the step comes.
 */
async function combineShown(
  asked: Document,
  ids: readonly string[],
  op: BooleanOp,
  chat: boolean,
  alive: () => void = () => {},
): Promise<Edit | null> {
  if (combineWeight(asked, ids) < COMBINE_OFF_PAGE) {
    return booleanEdit(asked, ids, op, geometry);
  }
  const tab = currentTab;
  let next = Number.NEGATIVE_INFINITY;
  let edit: Edit | null = null;
  const beat = window.setInterval(alive, COMBINE_BEAT);
  try {
    edit = await booleanEdit(asked, ids, op, combining, (made) => {
      alive();
      showNestLook(
        { kind: "combining", document: asked, done: made.done, of: made.total },
        chat,
      );
      const now = performance.now();
      // Another tab chosen meanwhile shows its own drawing.
      if ((made.done < made.total && now < next) || currentTab !== tab) {
        return;
      }
      looking = combineLook(asked, made.order, made.shapes);
      // The canvas alone: the inspector keeps showing the selection as it is.
      draw(looking, "sharp");
      const end = performance.now();
      next = end + Math.max(COMBINE_FRAME, 4 * (end - now));
    });
  } finally {
    clearInterval(beat);
    if (currentTab === tab) {
      looking = null;
    }
    showNestLook(null, chat);
    if (!edit) {
      repaint();
    }
  }
  return edit;
}
/** Whether a worker makes paths smooth now, which a second command then leaves be. */
let smoothing = false;
/**
 * Makes the paths among ids smooth, as one step: a few on the page at once, many by a
 * worker off it, while the canvas says so; those that changed meanwhile stay.
 */
async function smoothPaths(asked: Document, ids: readonly string[]) {
  if (combineWeight(asked, ids) < COMBINE_OFF_PAGE) {
    await commit(smoothEdit(asked, ids));
    return;
  }
  if (smoothing) {
    return;
  }
  smoothing = true;
  showNestLook(
    { kind: "smoothing", document: asked, count: ids.length },
    false,
  );
  try {
    const made = await smoothOffPage(
      () => new Worker("smooth.js") as unknown as SmoothWorker,
      asked,
      ids,
    );
    if (made && current) {
      await commit({
        ...made,
        operations: stillAsked(made.operations, asked, current),
      });
    }
  } finally {
    smoothing = false;
    showNestLook(null, false);
  }
}
/** Whether the window combines shapes now, which a second Combine then leaves be. */
let combiningShapes = false;
/**
 * Combines the selection into one path, which becomes the selection; where the drawing
 * changed meanwhile, the path goes where the shapes lie now, unless one of them changed.
 */
async function combine(op: BooleanOp) {
  if (!current || combiningShapes) {
    return;
  }
  combiningShapes = true;
  const start = current;
  try {
    const made = await combineShown(
      start,
      stillThere(start, selection),
      op,
      false,
    );
    const edit = made
      ? rebasedCombine(made, op, start, current ?? start)
      : null;
    const added = edit?.operations.at(-1);
    if (added?.type === "add-object") {
      selection = [added.object.id];
    }
    if (made && !edit) {
      repaint();
    }
    await commit(edit);
  } finally {
    combiningShapes = false;
  }
}

// The check for the machine, in the status bar: its button counts what to fix, in the
// colour of the worst, and opens the list, where a finding selects its objects. The
// worker answers a moment later; an answer for a document since changed doesn't count.
function showCheck(shown: Document) {
  checked = shown;
  checkButton.dataset.checking = "";
  checkSoon(
    shown,
    settings.machines,
    (found, accepted) => {
      if (checked === shown) {
        showFindings(shown, found, accepted);
      }
    },
    settings.bedCell,
  );
}
function showFindings(shown: Document, found: Finding[], accepted = 0) {
  findings = found;
  // Another document has other findings: the place shown goes with the old ones.
  checkState = { accepted };
  findingSpot = null;
  delete checkButton.dataset.checking;
  const count = countOf(findings);
  checkButton.className = worstOf(findings);
  (checkButton.querySelector(".count") as HTMLElement).textContent = count
    ? String(count)
    : "";
  // In words as well, and to a screen reader, which would hear only what it is for.
  const word = text(count ? "check.look" : "check.ready");
  (checkButton.querySelector(".word") as HTMLElement).textContent = word;
  checkButton.setAttribute(
    "aria-label",
    `${text("check.title")}: ${count ? `${count} ` : ""}${word}`,
  );
  if (!checkList.hidden) {
    drawCheckList(shown);
  }
}
/** Draws the list of the findings, the keyboard on the button at the place where it was. */
function drawCheckList(shown: Document) {
  const buttons = () => [...checkList.querySelectorAll("button")];
  const held = buttons().indexOf(document.activeElement as HTMLButtonElement);
  checkList.innerHTML = checkListHtml(
    findings,
    shown,
    text,
    locale,
    checkState,
  ).concat(jobHtml(shown, locale));
  if (held >= 0) {
    (
      buttons()
        .slice(0, held + 1)
        .at(-1) ?? checkButton
    ).focus();
  }
}
function closeCheck() {
  checkList.hidden = true;
  checkButton.setAttribute("aria-expanded", "false");
  if (findingSpot) {
    findingSpot = null;
    repaint();
  }
}
/**
 * Shows a place of a finding: selects its objects and zooms to them, or to the place
 * itself where they are large, which a ring marks.
 */
function showPlace(shown: Document, place: Place) {
  chooseTool("select");
  selection = stillThere(shown, [...place.ids]);
  findingSpot =
    place.x === undefined || place.y === undefined ? null : [place.x, place.y];
  const box = placeBox(
    frameOf(
      selection.flatMap((id) => {
        const each = boundsOf(shown.objects[id] as DrawObject, measure);
        return each ? [each] : [];
      }),
    ),
    findingSpot,
  );
  if (box) {
    glide(fitBox(box, canvas.width, canvas.height, insets()));
  } else {
    repaint();
  }
}
checkButton.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!checkList.hidden) {
    closeCheck();
    return;
  }
  if (current) {
    drawCheckList(current);
  }
  checkList.hidden = false;
  checkButton.setAttribute("aria-expanded", "true");
});
checkList.addEventListener("click", (event) => {
  event.stopPropagation();
  const target = event.target as Element;
  const shown = current;
  if (!shown) {
    return;
  }
  // What stood shows again; a finding stands, which the check lists no more.
  if (target.closest("[data-restore]")) {
    void commit(restoreEdit(shown));
    return;
  }
  if (target.closest("[data-material]")) {
    closeCheck();
    showWorkLayer(true);
    return;
  }
  const accept = target.closest<HTMLElement>("[data-accept]");
  const standing = accept && findings[Number(accept.dataset.accept)];
  if (standing) {
    void commit(acknowledgeEdit(shown, findingKeys([standing]), [standing]));
    return;
  }
  // What needs no eye for the design is fixed at once, as one step that undo takes back.
  const fix = target.closest<HTMLElement>("[data-fix]");
  const fixed = fix && findings[Number(fix.dataset.fix)];
  if (fixed) {
    void commit(fixEdit(shown, fixed));
    return;
  }
  const button = target.closest<HTMLElement>("[data-finding]");
  const index = Number(button?.dataset.finding);
  const finding = button && findings[index];
  if (!finding) {
    return;
  }
  // A finding of a layer shows the layers; one of objects shows its places, one after
  // the other, while the list stays open.
  if (finding.layer) {
    closeCheck();
    showPanel("layers");
    return;
  }
  checkState = {
    ...checkState,
    shown: nextPlace(checkState.shown, index, finding.places.length),
  };
  drawCheckList(shown);
  showPlace(shown, finding.places[checkState.shown?.place ?? 0] as Place);
});
document.addEventListener("click", () => {
  if (!checkList.hidden) {
    closeCheck();
  }
});
document.addEventListener("keydown", (event) => {
  if (
    canvasTakes(event, keyFocusAt(event.target)) &&
    event.key === "Escape" &&
    !checkList.hidden
  ) {
    closeCheck();
  }
});

// The gradient of the selected shape: its kind, its markers, which a click selects
// and a drag moves, and the bar, where a click adds a colour.
/** The gradient of the one selected shape, or null. */
function shownGradient(): Gradient | null {
  const ids = current ? stillThere(current, selection) : [];
  const only =
    ids.length === 1 && current ? current.objects[ids[0] as string] : null;
  return only?.style.gradient ?? null;
}
/** Paints the bar and the markers, whose colours the policy of the page keeps out of the markup. */
function paintGradient(root: ParentNode) {
  const bar = root.querySelector<HTMLElement>(".gradient-bar");
  if (bar) {
    bar.style.background = `linear-gradient(90deg, ${bar.dataset.colors})`;
  }
  for (const stop of root.querySelectorAll<HTMLElement>(".stop")) {
    stop.style.left = `${Number(stop.dataset.offset) * 100}%`;
    stop.style.backgroundColor = stop.dataset.color as string;
  }
}
async function changeGradient(what: string) {
  if (!current) {
    return;
  }
  const ids = stillThere(current, selection);
  const object = current.objects[ids[0] as string];
  const gradient = shownGradient();
  let next: Gradient | null | undefined;
  if (what === "none") {
    next = null;
    selectedStop = null;
  } else if (what === "linear" || what === "radial") {
    next = gradient
      ? { ...gradient, kind: what }
      : startGradient(what, object?.style.fill ?? null);
  } else if (what === "reverse" && gradient) {
    next = reversed(gradient);
    if (selectedStop !== null) {
      selectedStop = gradient.stops.length - 1 - selectedStop;
    }
  } else if (what === "remove" && gradient && selectedStop !== null) {
    next = withoutStop(gradient, selectedStop) ?? undefined;
    selectedStop = null;
  }
  if (next !== undefined) {
    await commit(gradientEdit(current, ids, next));
  }
}
/** Where on the bar the pointer is, from 0 to 1. */
function barOffset(bar: HTMLElement, event: PointerEvent): number {
  const box = bar.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
}
inspector.addEventListener("pointerdown", (event) => {
  const target = event.target as HTMLElement;
  const bar = target.closest<HTMLElement>(".gradient-bar");
  const gradient = shownGradient();
  if (!(bar && gradient && current)) {
    return;
  }
  event.preventDefault();
  const stop = target.closest<HTMLElement>(".stop");
  if (stop) {
    // The bar stays while the marker moves; the inspector shows it again after.
    selectedStop = Number(stop.dataset.stop);
    draggedStop = { index: selectedStop, bar, moved: false };
    bar.setPointerCapture(event.pointerId);
    for (const each of bar.querySelectorAll(".stop")) {
      each.setAttribute("aria-pressed", String(each === stop));
    }
    return;
  }
  // A click on the bar adds a colour there, in the colour that the bar has there.
  const added = withStopAt(gradient, barOffset(bar, event));
  if (added.index >= 0) {
    selectedStop = added.index;
    void commit(gradientEdit(current, selection, added.gradient));
  }
});
inspector.addEventListener("pointermove", (event) => {
  const gradient = shownGradient();
  if (!(draggedStop && gradient && current)) {
    return;
  }
  draggedStop.moved = true;
  const moved = movedStop(
    gradient,
    draggedStop.index,
    barOffset(draggedStop.bar, event),
  );
  const marker = draggedStop.bar.querySelector<HTMLElement>(
    `.stop[data-stop="${draggedStop.index}"]`,
  );
  if (marker) {
    marker.style.left = `${barOffset(draggedStop.bar, event) * 100}%`;
  }
  // The colours of the bar follow the marker, as the shape on the canvas does.
  draggedStop.bar.style.background = `linear-gradient(90deg, ${barColors(moved.gradient)})`;
  const edit = gradientEdit(current, selection, moved.gradient);
  draw(edit ? applyAll(current, edit.operations).document : current);
});
inspector.addEventListener("pointerup", (event) => {
  const dragged = draggedStop;
  draggedStop = null;
  const gradient = shownGradient();
  if (!(dragged && gradient && current)) {
    return;
  }
  // A click selects the marker: the inspector shows its colour and its buttons.
  if (!dragged.moved) {
    repaint();
    return;
  }
  const moved = movedStop(
    gradient,
    dragged.index,
    barOffset(dragged.bar, event),
  );
  selectedStop = moved.index;
  void commit(gradientEdit(current, selection, moved.gradient));
});

// By the keyboard, Enter or Space on a marker selects it, as a click does, and the
// arrows move it along the bar, those in a row one step that undo takes back at once.
inspector.addEventListener("click", (event) => {
  const stop = (event.target as Element).closest<HTMLElement>(".stop");
  // The pointer selected it as it was let go.
  if (stop && event.detail === 0) {
    selectedStop = Number(stop.dataset.stop);
    repaint();
  }
});
inspector.addEventListener("keydown", (event) => {
  const stop = (event.target as Element).closest<HTMLElement>(".stop");
  const by = stop ? stopStep(event.key, event.shiftKey) : null;
  const gradient = shownGradient();
  if (!(stop && by !== null && gradient && current)) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const index = Number(stop.dataset.stop);
  const moved = movedStop(
    gradient,
    index,
    (sortedStops(gradient)[index]?.offset ?? 0) + by,
  );
  selectedStop = moved.index;
  sliding = nudgeRun(sliding, [...selection, "stop"], performance.now());
  const edit = gradientEdit(current, selection, moved.gradient);
  void commit(edit && { ...edit, joins: sliding.key }).then(() => {
    // Past another marker, it has that one's place in the row, and the focus with it.
    if (moved.index !== index) {
      inspector
        .querySelector<HTMLElement>(`.stop[data-stop="${moved.index}"]`)
        ?.focus({ preventScroll: true });
    }
  });
});

// The tree of the objects in the panel of the layers: a click selects an object or a
// whole group, Shift adds; a double click renames it, by a name that no other has; a
// drag moves an object above another, into its group, or onto a layer.
layerList.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const node = target.closest<HTMLElement>(".node");
  if (!(node && current)) {
    return;
  }
  const group = node.dataset.group;
  if (target.closest(".caret") && group) {
    if (!collapsedGroups.delete(group)) {
      collapsedGroups.add(group);
    }
    showLayers(current);
    return;
  }
  const ids = group
    ? membersOf(current, group)
    : [node.dataset.object as string];
  if (event.shiftKey) {
    const all = ids.every((id) => selection.includes(id));
    selection = all
      ? selection.filter((id) => !ids.includes(id))
      : [...selection, ...ids.filter((id) => !selection.includes(id))];
  } else {
    selection = ids;
  }
  chooseTool("select");
  repaint();
});
layerList.addEventListener("dblclick", (event) => {
  const name = (event.target as HTMLElement).closest<HTMLElement>(".name");
  const node = name?.closest<HTMLElement>(".node");
  const id = node?.dataset.object ?? node?.dataset.group;
  if (!(name && id && current)) {
    return;
  }
  const field = document.createElement("input");
  field.type = "text";
  field.className = "rename";
  const was = name.textContent ?? "";
  field.value = was;
  field.setAttribute("aria-label", text("tree.rename"));
  name.replaceWith(field);
  field.focus();
  field.select();
  const tab = currentTab;
  let done = false;
  /** Takes the name, or says why not and keeps the field open. */
  const end = (keep: boolean) => {
    // Another tab chosen meanwhile has its own objects in the list already.
    if (done || !current || currentTab !== tab) {
      return;
    }
    // What the row shows of an object without a name of its own is no name yet.
    const edit =
      keep && field.value !== was
        ? renameEdit(current, id, field.value, (taken) =>
            text("tree.taken", { name: taken }),
          )
        : null;
    if (typeof edit === "string") {
      field.setAttribute("aria-invalid", "true");
      field.title = edit;
      return;
    }
    done = true;
    field.remove();
    showLayers(current);
    void commit(edit);
  };
  field.addEventListener("keydown", (key) => {
    key.stopPropagation();
    if (key.key === "Enter") {
      end(true);
    } else if (key.key === "Escape") {
      field.value = "";
      end(false);
    }
  });
  field.addEventListener("blur", () => end(true));
});
let draggedNode: string | null = null;
layerList.addEventListener("dragstart", (event) => {
  const node = (event.target as HTMLElement).closest<HTMLElement>(
    ".node[data-object]",
  );
  if (node && event.dataTransfer) {
    draggedNode = node.dataset.object as string;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedNode);
  }
});
/** Where a dragged object would land: above an object, or on top of a layer. */
function nodeTarget(
  event: DragEvent,
): { object: string } | { layer: string } | null {
  const target = event.target as HTMLElement;
  const node = target.closest<HTMLElement>(".node[data-object]");
  if (node) {
    return { object: node.dataset.object as string };
  }
  const layer = target.closest<HTMLElement>("li.layer")?.dataset.layer;
  return layer ? { layer } : null;
}
layerList.addEventListener("dragover", (event) => {
  if (draggedNode && nodeTarget(event)) {
    event.preventDefault();
  }
});
layerList.addEventListener("drop", (event) => {
  const target = draggedNode ? nodeTarget(event) : null;
  const id = draggedNode;
  draggedNode = null;
  if (id && target && current) {
    event.preventDefault();
    // One of the selection takes the others along, as a drag on the canvas does.
    const ids = selection.includes(id) ? stillThere(current, selection) : [id];
    void commit(dropEdit(current, ids, target));
  }
});
layerList.addEventListener("dragend", () => {
  draggedNode = null;
});

// The points of a path: a double click on a shape, or Edit Points of its context
// menu, shows them; a drag moves a point or a handle, mirrored unless Alt; a double
// click makes a corner a curve or a curve a corner, or adds a point on a segment;
// Delete takes the selected point away; Escape or a click beside the path ends it.
/** Shows the points of a shape, a rectangle or an ellipse made a path first. */
async function startPoints(id: string) {
  const object = current?.objects[id];
  if (!(current && object)) {
    return;
  }
  const d = object.kind === "path" ? object.d : shapePath(object);
  const parts = d === null ? null : parsePath(d);
  if (!(d && parts)) {
    return;
  }
  relating = null;
  constraintProblem = null;
  chooseTool("select");
  selection = [id];
  points = { id, d, parts, preview: null, selected: null };
  loadSolver();
  if (object.kind !== "path") {
    await commit(convertEdit(current, id));
  }
  repaint();
}
/** Follows the document: an undo or the chat may change the path, or take it away. */
function syncPoints(shown: Document) {
  if (!points) {
    return;
  }
  const object = shown.objects[points.id];
  if (!object) {
    points = null;
    return;
  }
  if (object.kind !== "path" || object.d === points.d || points.preview) {
    return;
  }
  const parts = parsePath(object.d);
  if (!parts) {
    points = null;
    return;
  }
  points.d = object.d;
  points.parts = parts;
  const selected = points.selected;
  if (selected && !parts[selected.part]?.anchors[selected.index]) {
    points.selected = null;
  }
}
/** The points and the handles of the selected one, on the artboard. */
/**
 * The marks of the constraints of the path whose points are edited, where the canvas
 * shows its sides and points, in pixels of the page; none without points.
 */
function showMarks(ratio: number) {
  // Looked up here, as the first paint comes before this part of the module runs.
  const marksLayer = document.querySelector("#marks") as HTMLElement;
  const object = points && current?.objects[points.id];
  if (!(points && object && view)) {
    // Without points: where each selected object that follows a side keeps its centre.
    const shown = view;
    // While a side is being chosen, also where the object would go on the one under the pointer.
    const picking = canvasPick && followHover ? [followHover] : [];
    const follows =
      shown && current
        ? [...followMarks(current, selection, locale), ...picking]
        : [];
    // The points chosen for the red dot, and where it measured, each with its
    // height, only while its step, chosen in the history, is the current one.
    const heights = shown
      ? heightMarks(
          current && canvasBed(current),
          measurePoints,
          locale,
          heightsAt !== null,
          bedView.photo,
        )
      : [];
    marksLayer.replaceChildren(
      ...heights.map((mark) => {
        const element = document.createElement("span");
        element.className = mark.pending
          ? "height-mark pending"
          : "height-mark";
        element.style.left = `${(mark.at[0] * (shown as View).scale + (shown as View).offsetX) / ratio}px`;
        element.style.top = `${(mark.at[1] * (shown as View).scale + (shown as View).offsetY) / ratio}px`;
        element.innerHTML = `<span class="height-label">${escapeHtml(mark.text)}</span>`;
        return element;
      }),
      ...follows.map((mark) => {
        const element = document.createElement("span");
        element.className = picking.includes(mark)
          ? "constraint-mark follow picking"
          : "constraint-mark follow";
        element.style.left = `${(mark.at[0] * (shown as View).scale + (shown as View).offsetX) / ratio}px`;
        element.style.top = `${(mark.at[1] * (shown as View).scale + (shown as View).offsetY) / ratio}px`;
        element.innerHTML = `${iconSvg(Link).replace('class="lucide"', 'class="lucide mark-icon"')}<span>${escapeHtml(mark.text)}</span>`;
        return element;
      }),
    );
    marksLayer.dataset.marks = String(follows.length);
    marksLayer.dataset.heights = String(heights.length);
    return;
  }
  const shown = view;
  const marks = constraintMarks(
    points.preview ?? points.parts,
    pathConstraints(object),
    locale,
  );
  marksLayer.replaceChildren(
    ...marks.map((mark) => {
      const element = document.createElement("span");
      element.className = mark.pin
        ? "constraint-mark pin"
        : mark.point
          ? "constraint-mark point"
          : "constraint-mark";
      const [x, y] = toWorld(object.transform, mark.at);
      element.style.left = `${(x * shown.scale + shown.offsetX) / ratio}px`;
      element.style.top = `${(y * shown.scale + shown.offsetY) / ratio}px`;
      if (mark.pin) {
        element.innerHTML = iconSvg(Pin).replace(
          'class="lucide"',
          'class="lucide mark-icon"',
        );
      } else {
        element.textContent = mark.text;
      }
      return element;
    }),
  );
  marksLayer.dataset.marks = String(marks.length);
}
function pointsOverlay(): PointsOverlay | null {
  const object = points && current?.objects[points.id];
  if (!(points && object)) {
    return null;
  }
  const parts = points.preview ?? points.parts;
  const selected = points.selected;
  const world = (point: Point) => toWorld(object.transform, point);
  const chosen = selected && parts[selected.part]?.anchors[selected.index];
  return {
    anchors: parts.flatMap((part, partIndex) =>
      part.anchors.map((anchor, index) => ({
        at: world(anchor.at),
        selected: selected?.part === partIndex && selected.index === index,
      })),
    ),
    handles: chosen
      ? [chosen.in, chosen.out]
          .filter((handle): handle is Point => handle !== undefined)
          .map((to) => ({ from: world(chosen.at), to: world(to) }))
      : [],
    kept: keptSides(parts, pathConstraints(object)).map(([from, to]) => ({
      from: world(from),
      to: world(to),
    })),
  };
}
/** The tolerance of a click on a point, 6 pixels at every zoom, in the path's units. */
function pointTolerance(object: DrawObject): number {
  const [a, b, c, d] = object.transform;
  const scale = Math.sqrt(Math.abs(a * d - b * c)) || 1;
  return (6 * window.devicePixelRatio) / ((view as View).scale * scale);
}
/** A press while points are shown: on a point or a handle, it drags it; true where it took the press. */
function pointsDown(event: PointerEvent, point: [number, number]): boolean {
  const object = points && current?.objects[points.id];
  if (!(points && object && current && view)) {
    return false;
  }
  const local = toLocal(object.transform, point);
  const hit =
    local &&
    pointAt(points.parts, local, pointTolerance(object), points.selected);
  if (relating && relating.kind !== "pin-on" && hit?.what === "at") {
    // The point that starts the other side of a relation, or the other point of a pair.
    const picked = pointIndex(points.parts, hit.part, hit.index);
    const { from, other } = relating;
    const kind = relating.kind as ConstraintKind;
    if (kind === "symmetric" && other === undefined) {
      // The other point first, then the point that starts the side to mirror about.
      relating = { kind, from, other: picked };
      repaint();
      return true;
    }
    relating = null;
    constraintProblem = constrain({
      kind,
      from,
      ...(kind === "symmetric"
        ? { other: other as number, axis: picked }
        : { other: picked }),
      ...(kind === "angle" ? { angle: parseMm(constrainAngle) ?? 90 } : {}),
      ...(kind === "distance"
        ? { length: parseMm(constrainDistance) ?? 0 }
        : {}),
    });
    repaint();
    return true;
  }
  if (relating?.kind === "pin-on") {
    // The point of another object nearest to the click, which the point stays on.
    const { from } = relating;
    relating = null;
    const near = nearestObjectPoint(
      current,
      point,
      (8 * window.devicePixelRatio) / view.scale,
      points.id,
    );
    constraintProblem = near
      ? constrain({ kind: "pin", from, on: near })
      : text("constraints.noObjectPoint");
    repaint();
    return true;
  }
  if (hit) {
    constraintProblem = null;
    points.selected = hit.what === "at" ? hit : points.selected;
    gesture = { kind: "points", ref: hit, edit: null };
    canvas.setPointerCapture(event.pointerId);
    repaint();
    return true;
  }
  const on = objectAt(
    current,
    point,
    (4 * window.devicePixelRatio) / view.scale,
    measure,
    boxKnown,
  );
  if (on === points.id) {
    points.selected = null;
    repaint();
    return true;
  }
  points = null;
  return false;
}
canvas.addEventListener("dblclick", (event) => {
  if (!(view && current) || canvas.dataset.activeTool !== "select") {
    return;
  }
  const point = pointIn(event as unknown as PointerEvent, view);
  const object = points ? current.objects[points.id] : undefined;
  if (points && object) {
    const local = toLocal(object.transform, point);
    if (!local) {
      return;
    }
    const tolerance = pointTolerance(object);
    const hit = pointAt(points.parts, local, tolerance, null);
    if (hit) {
      const next = toggleSmooth(points.parts, hit);
      const anchor = next[hit.part]?.anchors[hit.index];
      points.selected = hit;
      void commit(
        pointsEdit(
          current,
          points.id,
          next,
          anchor?.in ? "Make a curve" : "Make a corner",
        ),
      );
      return;
    }
    const added = insertPoint(points.parts, local, tolerance * 1.5);
    if (added) {
      points.selected = added.ref;
      const at = pointIndex(added.parts, added.ref.part, added.ref.index);
      void commit(
        withPins(
          pointsEdit(
            current,
            points.id,
            added.parts,
            "Add a point",
            constraintsAfterInsert(pathConstraints(object), at),
          ),
          pinsAfterInsert(current, points.id, at),
        ),
      );
    }
    return;
  }
  const hit = objectAt(
    current,
    point,
    (4 * window.devicePixelRatio) / view.scale,
    measure,
    boxKnown,
  );
  const kind = hit ? current.objects[hit]?.kind : undefined;
  const hitObject = hit ? current.objects[hit] : undefined;
  // A text gives its words to the inspector, as in xTool Studio.
  if (hit && kind === "text") {
    editWords(hit);
    return;
  }
  // A code opens its sheet again, as its points are its modules.
  if (
    hit &&
    hitObject?.kind === "path" &&
    hitObject.code &&
    !hitObject.locked
  ) {
    openCodeSheet(hit);
    return;
  }
  if (hit && (kind === "rect" || kind === "ellipse" || kind === "path")) {
    void startPoints(hit);
  }
});
// The keys of the points come before those of the selection; Enter starts them for
// the one selected shape.
addEventListener(
  "keydown",
  (event) => {
    const field = (event.target as HTMLElement).closest(
      "input, textarea, select",
    );
    if (field) {
      return;
    }
    const focus = keyFocusAt(event.target);
    if (!points) {
      const only = current ? stillThere(current, selection) : [];
      const kind =
        only.length === 1
          ? current?.objects[only[0] as string]?.kind
          : undefined;
      // Not during a drag, whose Enter puts the selection at the distance typed, and
      // not of a button that has the focus, such as that of a question: Enter presses it.
      if (
        event.key === "Enter" &&
        enterIsCanvas(focus) &&
        !gesture &&
        canvas.dataset.activeTool === "select" &&
        (kind === "rect" || kind === "ellipse" || kind === "path")
      ) {
        event.preventDefault();
        void startPoints(only[0] as string);
      }
      return;
    }
    if (!canvasTakes(event, focus)) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      // The drag of a point is given up first, and the point goes back.
      if (gesture) {
        cancelGesture();
        repaint();
        return;
      }
      // A relation that waits for its other side ends first, then the points.
      if (relating) {
        relating = null;
        repaint();
        return;
      }
      points = null;
      repaint();
      return;
    }
    const selected = points.selected;
    if (
      (event.key === "Delete" || event.key === "Backspace") &&
      selected &&
      current
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const next = removePoint(points.parts, selected);
      points.selected = null;
      if (next) {
        const at = pointIndex(points.parts, selected.part, selected.index);
        void commit(
          withPins(
            pointsEdit(
              current,
              points.id,
              next,
              "Delete a point",
              constraintsAfterRemove(
                points.parts,
                pathConstraints(current.objects[points.id]),
                at,
              ),
            ),
            pinsAfterRemove(current, points.id, at),
          ),
        );
      } else {
        repaint();
      }
    }
  },
  true,
);

/** The fields of the selected point of the path whose points are edited, or nothing. */
function selectedPointHtml(shown: Document): string {
  const object = points && shown.objects[points.id];
  const selected = points?.selected;
  const parts = points ? (points.preview ?? points.parts) : [];
  const anchor = selected && parts[selected.part]?.anchors[selected.index];
  if (!(object && anchor)) {
    return "";
  }
  // The side from the point to the next, with the constraints that keep it.
  const from = pointIndex(parts, selected.part, selected.index);
  const to = nextPoint(parts, from);
  const kept =
    object.kind === "path"
      ? (object.constraints ?? []).filter((each) => each.from === from)
      : [];
  const next = to === null ? null : pointsOf(parts)[to];
  const length = kept.find((each) => each.kind === "length")?.length;
  const angle = kept.find((each) => each.kind === "angle")?.angle;
  if (angle !== undefined) {
    constrainAngle = formatNumber(locale, Math.abs(angle));
  }
  const distance = kept.find((each) => each.kind === "distance")?.length;
  if (distance !== undefined) {
    constrainDistance = formatNumber(locale, formatMm(distance));
  }
  constrainLength = formatNumber(
    locale,
    formatMm(
      length ??
        (next ? Math.hypot(next[0] - anchor.at[0], next[1] - anchor.at[1]) : 0),
    ),
  );
  return pointHtml(toWorld(object.transform, anchor.at), object.name, locale, {
    kinds: kept.map((each) => (each.on ? "pin-on" : each.kind)),
    length: constrainLength,
    angle: constrainAngle,
    distance: constrainDistance,
    relating:
      relating?.from === from
        ? relating.kind === "symmetric" && relating.other !== undefined
          ? "symmetric-axis"
          : relating.kind
        : null,
    curve: Boolean(
      (anchor.in || anchor.out) &&
        to !== null &&
        previousPoint(parts, from) !== null,
    ),
    problem: constraintProblem,
    freedom: solver
      ? pathFreedom(parts, pathConstraints(object), solver)
      : null,
    placed: pathConstraints(object).some(pins),
    hasSide: to !== null,
  });
}

/** The work that traces the dark shapes of a picture as they are, for a drawing above it. */
function traceJob(
  picture: Picture,
  threshold: number | null,
  speck?: number,
): Extract<PictureJob, { kind: "vectorize" }> {
  return {
    kind: "vectorize",
    picture,
    options: { mode: "outline", threshold, smoothness: "fine", speck },
  };
}

/**
 * The step that makes a picture into a drawing for the laser, on a layer that lasers
 * it as it is, named in the language of the window, traced off the page; null where
 * nothing is dark.
 */
async function vectorizeStep(
  asked: Document,
  id: string,
  options: VectorizeOptions & { readonly keepPicture: boolean },
) {
  const picture = asked.objects[id];
  const made =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "vectorize",
          picture,
          options: {
            mode: options.mode,
            threshold: options.threshold,
            smoothness: options.smoothness,
            speck: options.speck,
          },
        })
      : null;
  return made?.d && picture
    ? vectorizedEdit(asked, id, made.d, {
        mode: options.mode,
        keepPicture: options.keepPicture,
        name: text("vectorize.of", { name: picture.name }),
        layerName: text(
          options.mode === "outline"
            ? "vectorize.layerEngrave"
            : "vectorize.layerScore",
        ),
      })
    : null;
}

/**
 * The step that makes a picture into sheets of plywood to stack, side by side below
 * it, named in the language of the window, traced off the page; null where the
 * picture has one tone only.
 */
async function layeredStep(
  asked: Document,
  id: string,
  options: LayeredOptions,
) {
  const picture = asked.objects[id];
  const outlines =
    picture?.kind === "image"
      ? await pictureJobs({
          kind: "layers",
          picture,
          options: {
            count: options.count,
            mode: options.mode,
            frame: options.frame,
          },
          perMm: DRAW_TRACE_PER_MM,
        })
      : null;
  return outlines
    ? layeredEdit(asked, id, outlines, options.frame, {
        sheet: (number) => text("layered.sheet", { number }),
        cut: text("process.cut"),
        engrave: text("process.engrave-vector"),
      })
    : null;
}

/**
 * Why the page couldn't do what the main process asked, for its answer: the failure goes
 * into the report of problems, and a trap of CanvasKit starts the canvas again.
 */
function failedHere(why: unknown, what: string): string {
  keepProblem(why);
  renewKit?.(why);
  return `the window couldn't ${what}: ${failureMessage(why)}`;
}

// The geometry that the chat asks for: the page computes the step on the document
// that the main process sends, as only the page has CanvasKit.
// The document of a request comes as a patch on the last one that the page got, else
// whole; where the page hasn't the one patched, it says so and gets it whole.
window.app.onGeometry((carried) => {
  const { id, request } = carried;
  const asked = documents.carried(carried);
  if (!asked) {
    window.app.answerGeometry(id, MISSED_BASE);
    return;
  }
  void answered(
    answerOf(asked, request, () => window.app.geometryProgress(id)),
    (why) => ({ unavailable: failedHere(why, "make the step") }),
    (answer) => window.app.answerGeometry(id, answer),
  );
});
/**
 * The step of a depth map that the main process asked for: the depth map of the
 * picture, by the model in the worker or from the map that the picture model drew,
 * above it, or in the place of the depth map that it makes again; null where none came.
 */
async function depthStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "depth" }>,
): Promise<Edit | null> {
  const from = request.ids[0] as string;
  const picture = asked.objects[from];
  if (picture?.kind !== "image") {
    return null;
  }
  // Read and drawn off the page, estimated by the worker of depth maps between.
  const ask = {
    method: request.method,
    invert: request.invert,
    drawn: request.drawn,
  };
  const input = await pictureJobs({ kind: "depth-input", picture, ask });
  const map =
    input &&
    ("map" in input
      ? input.map
      : await estimateDepth(
          input.pixels.rgba,
          input.pixels.width,
          input.pixels.height,
          ask.invert,
        ));
  const made = map
    ? await pictureJobs({
        kind: "depth",
        picture,
        map,
        ask,
        raster: depthRasterOf(asked, request.replace),
        lines: machineLines(asked),
      })
    : null;
  if (!made) {
    return null;
  }
  return request.replace
    ? remadeDepthEdit(asked, request.replace, made)
    : depthEdit(asked, from, made, text("depth.name", { name: picture.name }));
}

/** The picture that this window made larger by Lanczos, as the tiles of the model failed. */
let upscaledLocally: string | null = null;

/**
 * The step that makes a picture larger and sharp: by the model, tile by tile, as the
 * bar above the canvas shows, or by Lanczos where the main process has no model;
 * engraved again where it was engraved; all of it off the page. Null where CanvasKit
 * can't read the picture.
 */
async function upscaleStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "upscale" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = asked.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const made = await sharpening(
    {
      kind: "upscale",
      picture,
      factor: request.factor,
      model: request.method === "model",
      lines: machineLines(asked),
    },
    (done, total) => showDepthLook({ kind: "upscaling", done, total }),
  );
  if (!made) {
    return null;
  }
  upscaledLocally = request.method === "model" && made.local ? id : null;
  return upscaleEdit(asked, id, made.src, made.engraved);
}
/** What the model made four times larger of the pictures that came last, for a new size of one. */
const ppiLarger = new LargerPictures();

/**
 * The step that brings a picture to 500 pixels per inch of its size, from the picture
 * that it came as: by Lanczos where the main process asks it so, or what the model made
 * of it before; by the model tile by tile where it asks that; as the bar above the
 * canvas shows. Decoded, made another size, encoded and engraved again where it is
 * engraved, all of it off the page. Null where the picture can't be read.
 */
async function ppiStep(
  asked: Document,
  request: Extract<GeometryRequest, { kind: "ppi" }>,
): Promise<Edit | null> {
  const id = request.ids[0] as string;
  const picture = asked.objects[id];
  if (picture?.kind !== "image" || picture.unscaled === undefined) {
    return null;
  }
  const unscaled = picture.unscaled;
  // What the model made of it before moves to the worker, and back with the answer.
  const larger = ppiLarger.take(unscaled);
  const made = await sharpening(
    {
      kind: "ppi",
      // Made from what it came as: its pixels now and before an engraving stay here.
      picture: (({ original: _original, ...rest }) => ({
        ...rest,
        src: unscaled,
      }))(picture),
      width: request.width,
      height: request.height,
      // The model not for a picture that prints no colour, as varnish alone.
      model: request.method === "model" && modelWorth(picture),
      larger,
      lines: machineLines(asked),
    },
    (done, total) =>
      showDepthLook({ kind: "ppi", name: picture.name, done, total }),
  );
  if (made?.larger) {
    ppiLarger.keep(unscaled, made.larger);
  }
  return made ? ppiEdit(asked, id, made.src, made.engraved, made.sharp) : null;
}

/**
 * The step that the chat asked for, computed with CanvasKit, as the inspector does it;
 * `alive` hears that a long one is still at work.
 */
async function answerOf(
  asked: Document,
  request: GeometryRequest,
  alive: () => void = () => {},
) {
  let edit: Edit | null;
  if (request.kind === "combine") {
    edit = await combineShown(asked, request.ids, request.op, true, alive);
  } else if (request.kind === "bleed") {
    edit = await bleedStep(asked, request.ids, request.reach);
  } else if (request.kind === "contour") {
    const tracing = await tracingOf(asked, request.ids, request.holes);
    edit = request.stickers
      ? await contoursOf(
          asked,
          request.ids,
          request.distance,
          tracing,
          request.holes,
        )
      : offsetEdit(
          asked,
          request.ids,
          request.distance,
          tracing,
          (name) => text("inspector.contourOf", { name }),
          request.holes,
        );
  } else if (request.kind === "stroke") {
    edit = strokeEdit(asked, request.ids, geometry);
  } else if (request.kind === "kerf") {
    await sheetsLoaded();
    const cut = asked.layers.flatMap((layer) =>
      layer.kerf ? layer.objects : [],
    );
    edit = await kerfEdit(
      asked,
      outlinesFor(asked, request.ids.length > 0 ? request.ids : cut),
      request.ids,
      alive,
    );
  } else if (
    request.kind === "stencil" ||
    request.kind === "weld" ||
    request.kind === "topper"
  ) {
    edit = await lettersAnswer(
      asked,
      request,
      geometry,
      outlinesFor(asked, "ids" in request ? request.ids : []),
    );
  } else if (request.kind === "stamp") {
    await sheetsLoaded();
    edit = stampEdit(
      asked,
      request.ids,
      request.stamp,
      geometry,
      stampNames(),
      request.material,
      locale,
      modulesHere(),
    );
  } else if (request.kind === "icon") {
    edit = iconEdit(asked, request.icon, request.place, iconGeometry);
  } else if (request.kind === "crop") {
    edit = await cropStep(asked, request.ids[0] as string, request.area);
  } else if (request.kind === "clip") {
    edit = await clipStep(asked, request);
  } else if (request.kind === "background") {
    const made = await backgroundStep(
      asked,
      request.ids[0] as string,
      request.tolerance,
      request.upscale,
      request.method,
      request.silhouette,
    );
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "object") {
    const made = await objectStep(
      asked,
      request.ids[0] as string,
      request.point,
      request.part,
    );
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "lines") {
    const made = await linesStep(asked, request.ids[0] as string);
    if (made && "unavailable" in made) {
      return made;
    }
    edit = made;
  } else if (request.kind === "trace" && request.colors) {
    const id = request.ids[0] as string;
    const picture = asked.objects[id];
    edit =
      picture?.kind === "image"
        ? colorTracedEdit(
            asked,
            id,
            await pictureJobs({
              kind: "colors",
              picture,
              count: request.colors,
              speck: request.speck,
            }),
            text("inspector.tracedOf", { name: picture.name }),
          )
        : null;
  } else if (request.kind === "vectorize") {
    edit = await vectorizeStep(asked, request.ids[0] as string, request);
  } else if (request.kind === "layered") {
    await sheetsLoaded();
    edit = await layeredStep(asked, request.ids[0] as string, request);
  } else if (request.kind === "depth") {
    edit = await depthStep(asked, request);
  } else if (request.kind === "upscale") {
    edit = await upscaleStep(asked, request);
  } else if (request.kind === "ppi") {
    edit = await ppiStep(asked, request);
  } else if (request.kind === "inlay") {
    await sheetsLoaded();
    const made = inlayEdit(
      asked,
      request.ids,
      request.inlay,
      inlayNamesOf(locale),
      geometry,
    );
    edit = "refused" in made ? null : made;
  } else if (request.kind === "trace") {
    const id = request.ids[0] as string;
    const picture = asked.objects[id];
    const made =
      picture?.kind === "image"
        ? await pictureJobs(traceJob(picture, request.threshold, request.speck))
        : null;
    edit =
      made?.d && picture
        ? tracedEdit(
            asked,
            id,
            made.d,
            text("inspector.tracedOf", { name: picture.name }),
          )
        : null;
  } else {
    const picture = asked.objects[request.ids[0] as string];
    const src =
      request.raster && picture?.kind === "image"
        ? await pictureJobs({
            kind: "engrave",
            picture,
            raster: request.raster,
            lines: machineLines(asked),
            most: MAX_RASTER_PIXELS,
          })
        : null;
    edit = rasterEdit(asked, request.ids[0] as string, request.raster, src);
  }
  return edit ? { label: edit.label, operations: edit.operations } : null;
}

// The pictures of the artboard for an export, drawn and encoded by a worker with
// CanvasKit of its own, byte for byte as the page draws them, so that the window
// stays to be used meanwhile; the page draws the others, and those where it failed.
const drawOffPage = rasterer(
  () => new Worker("raster.js") as unknown as RasterWorker,
  (why) => console.warn("The worker that draws pictures failed:", why),
);
const exportPicture = async (
  asked: Document,
  dpi: number,
  look: boolean | undefined,
  view: Parameters<typeof drawOffPage>[2],
) =>
  (drawsOffPage(look, view) ? await drawOffPage(asked, dpi, view) : null) ??
  rasterizeReady(kit, asked, dpi, look ? documentLook(asked) : null, view);

// The picture of the artboard that the export asks for, drawn by CanvasKit: its
// pictures whole for an export, and at the size that it shows them, decoded off the
// page first, for a preview of the chat. Its document comes as a patch on the last one
// that the page got, else whole; where the page hasn't the one patched, it says so and
// gets it whole.
window.app.onPicture((carried) => {
  const { id, dpi, look, view } = carried;
  const asked = documents.carried(carried);
  if (!asked) {
    window.app.answerPicture(id, MISSED_BASE);
    return;
  }
  void exportPicture(asked, dpi, look, view).then(
    (answer) => window.app.answerPicture(id, answer),
    (why: unknown) => {
      // A trap of CanvasKit here starts the canvas again too.
      renewKit?.(why);
      window.app.answerPicture(
        id,
        `The window couldn't draw the picture: ${failureMessage(why)}`,
      );
    },
  );
});

// A WebP that came in, which the main process reads not, written again as the PNG or
// the JPEG that it becomes, as Chromium reads it.
window.app.onWebp(({ id, bytes, type }) => {
  void webpAs(bytes, type, picturePage).then((answer) =>
    window.app.answerWebp(id, answer),
  );
});

// The 3D pictures of render_3d, drawn with three.js as the 3D view draws the model, lit
// with shadows; the code of the view comes as its chunk the first time.
window.app.onModelStills(({ id, model, plans, width, height }) => {
  void import("./model3d/index.ts")
    .then((viewer) =>
      viewer.renderStills(model, plans, {
        text,
        width,
        height,
        most: WINDOW_PIXELS,
        // Each picture on a face from the window's own drawing, as the 3D view takes it.
        pictureSource: (layer) => {
          const picture = current?.objects[layer.id];
          return picture?.kind === "image" ? picture.src : null;
        },
        progress: () => window.app.modelStillsProgress(id),
      }),
    )
    .then(
      (drawn) =>
        window.app.answerModelStills(id, {
          pictures: [...drawn.pictures],
          sheet: drawn.sheet,
        }),
      (error: unknown) =>
        window.app.answerModelStills(
          id,
          `the window couldn't draw the model: ${error instanceof Error ? error.message : String(error)}`,
        ),
    );
});

// The product pictures and animations of render_product, drawn with three.js in the
// light of a studio, each frame one after another: the row of the tool in the chat and
// the command of the 3D view say how far it is. The code comes as its chunk the first time.
window.app.onModelProduct(({ id, ...asked }) => {
  const rows = () =>
    [...messages.querySelectorAll<HTMLElement>("li.tool:not([data-ok])")].at(
      -1,
    );
  const progress = (done: number, of: number) => {
    const line = text("chat.productProgress", { done, of });
    rows()?.setAttribute("data-progress", line);
    if (productWaiting) {
      productStatus.textContent = `${text("model3d.productMaking")} ${line}`;
    }
    window.app.modelProductProgress(id);
  };
  void import("./product/index.ts")
    .then((viewer) =>
      viewer.renderProduct(asked, {
        text,
        most: WINDOW_PIXELS,
        // Each picture on a face from the window's own drawing, as the 3D view takes it.
        pictureSource: (layer) => {
          const picture = current?.objects[layer.id];
          return picture?.kind === "image" ? picture.src : null;
        },
        frame: (at, pixels) =>
          window.app.modelProductFrame(asked.ticket, at, pixels),
        progress,
      }),
    )
    .then(
      (drawn) =>
        window.app.answerModelProduct(id, {
          bytes: drawn.bytes,
          preview: drawn.preview,
        }),
      (error: unknown) =>
        window.app.answerModelProduct(
          id,
          `the window couldn't draw the product picture: ${error instanceof Error ? error.message : String(error)}`,
        ),
    );
});

// The text tool: a click writes a text there, which the inspector then changes; its
// outline comes from the font that the page brings.
void fetch("fonts/Inter-Regular.woff")
  .then((response) => response.arrayBuffer())
  .then(async (bytes) => {
    await opentypeLoaded();
    font = opentype.parse(bytes);
    fonts.set(FONT_FAMILY, font);
  })
  .catch((error: Error) => console.warn("The font didn't load:", error));
/** The bytes of a data URL. */
function bytesOfUrl(url: string): ArrayBuffer {
  return dataUrlBytes(url).buffer as ArrayBuffer;
}
/** A font of its bytes, whose letters are read as they are asked for: a font of Chinese holds tens of thousands. */
async function parsedFont(bytes: ArrayBuffer): Promise<OutlineFont> {
  await opentypeLoaded();
  return opentype.parse(bytes, { lowMemory: true });
}
/**
 * The font of a family from what the document keeps of it, or of this computer; null
 * where neither has it. One `listed` is only for its preview in the list of the fonts,
 * and the main process doesn't keep it for texts along a curve.
 */
async function readFont(
  family: string,
  own: string | null,
  listed = false,
): Promise<OutlineFont | null> {
  const bytes = own
    ? bytesOfUrl(own)
    : family === FONT_FAMILY
      ? null
      : ((await window.app.fontBytes(family, listed))?.slice().buffer ?? null);
  return bytes
    ? parsedFont(bytes as ArrayBuffer).catch((): null => null)
    : null;
}
/** The fonts that the page has read, by their families: Inter, and those of its texts. */
const fonts = new FontCache<OutlineFont>(readFont);
// A font may have been installed while another program was in front.
addEventListener("focus", () => fonts.forgetMissing());
/**
 * The font of a family, read once: one that the document keeps, or one of this
 * computer; null for one that neither has.
 */
async function fontFor(family: string): Promise<OutlineFont | null> {
  const single = fonts.has(family) ? null : singleLineFont(family);
  if (single) {
    fonts.set(family, single);
  }
  return fonts.read(family, current?.fonts?.[family]?.src ?? null);
}
/** A font for its preview in the list, which goes again once it is drawn: together, the fonts of a computer take gigabytes. */
async function listedFont(family: string): Promise<OutlineFont | null> {
  return (
    fonts.get(family) ??
    singleLineFont(family) ??
    readFont(family, current?.fonts?.[family]?.src ?? null, true)
  );
}
/**
 * The step that bends a text by the radius of another object as given, where it
 * stands, a text along a curve back to a line of its own first; null where the other
 * has no radius, or the page hasn't read the font.
 */
function radiusFrom(document: Document, id: string, arcFrom: ArcFrom) {
  const arc = takenArc(document, arcFrom);
  const released = unbent(document, id);
  const base = released
    ? applyAll(document, released.operations).document
    : document;
  const edit =
    arc === null
      ? null
      : textEdit(base, id, { arc }, outline, {
          size: text("refused.size"),
          empty: text("refused.text"),
          layout: text("refused.lineHeight"),
        });
  return edit && typeof edit !== "string"
    ? {
        label: "Bend a text by the radius of another object",
        operations: [
          ...(released ? released.operations : []),
          ...edit.operations,
          {
            type: "update-object" as const,
            id,
            patch: { arcFrom },
          },
        ],
      }
    : null;
}

/**
 * The step that runs the text with an id along a curve as given, in the font that the
 * page has read; null before it has, or where the curve won't do.
 */
function alongTo(id: string, along: Along) {
  const object = current?.objects[id];
  const font = object?.kind === "text" ? fonts.get(object.fontFamily) : null;
  const made =
    current && font ? alongEdit(current, id, along, font) : "no font yet";
  return typeof made === "string" ? null : made;
}

/**
 * The step that brings a text along a curve back to a line of its own, where its box
 * is now; null for one that runs along none, or whose font the page hasn't read.
 */
function unbent(document: Document, id: string) {
  const object = document.objects[id];
  if (!(object?.kind === "text" && object.along)) {
    return null;
  }
  const box = boundsOf(object, measure);
  const d = outline(
    object.text,
    object.fontSize,
    straightLayout(object),
    object.fontFamily,
  );
  return d
    ? {
        label: "Let a text go of its curve",
        operations: [
          {
            type: "update-object" as const,
            id,
            patch: {
              along: undefined,
              arc: undefined,
              d,
              transform: [1, 0, 0, 1, box?.x ?? 0, box?.y ?? 0] as const,
            },
          },
        ],
      }
    : null;
}

/** The height of the capitals of a text, in a font that the page has read. */
function capOf(object: DrawObject): number | null {
  const font = object.kind === "text" ? fonts.get(object.fontFamily) : null;
  return object.kind === "text" && font
    ? object.fontSize * capShare(font)
    : null;
}

/**
 * The size of font that gives a text capitals as high, in its font that the page has
 * read; not a number before it has, which the field refuses.
 */
function sizeOfCaps(object: DrawObject | undefined, height: number): number {
  const font = object?.kind === "text" ? fonts.get(object.fontFamily) : null;
  return font && height > 0 ? sizeForCaps(font, height) : Number.NaN;
}

/** The width of the widest line of a text, straight, in a font that the page has read. */
function widthOf(object: DrawObject): number | null {
  const font = object.kind === "text" ? fonts.get(object.fontFamily) : null;
  return object.kind === "text" && font
    ? textWidth(font, object.text, object.fontSize, {
        ...(object.letterSpacing === undefined
          ? {}
          : { letterSpacing: object.letterSpacing }),
      })
    : null;
}

/**
 * The step that bends the selected text by an angle from the middle of its slider, up
 * above 0 and down below; null where none is selected, or its font isn't read yet.
 */
function bendTo(degrees: number) {
  const id = current ? stillThere(current, selection)[0] : undefined;
  const object = id ? current?.objects[id] : undefined;
  const width = object ? widthOf(object) : null;
  if (!(current && id && object?.kind === "text" && width)) {
    return null;
  }
  const edit = textEdit(
    current,
    id,
    { arc: arcForSigned(degrees, width) },
    outline,
    {
      size: text("refused.size"),
      empty: text("refused.text"),
      layout: text("refused.lineHeight"),
    },
  );
  return typeof edit === "string" ? null : edit;
}

// While a slider of the adjustments of an engraved picture moves, the canvas shows the
// picture adjusted so far, and its number beside it, the inspector staying as it is;
// letting go makes it a step.
inspector.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  const key = sliderKey(input.name);
  const id = current ? stillThere(current, selection)[0] : undefined;
  const picture = id ? current?.objects[id] : undefined;
  if (!(key && id && picture?.kind === "image" && picture.raster)) {
    return;
  }
  sliderHold.move();
  const value = valueOfSlider(key, Number(input.value));
  const typed = input.parentElement?.querySelector<HTMLInputElement>(
    `input[name="${key}"]`,
  );
  if (typed) {
    typed.value = formatNumber(locale, String(value));
  }
  void showAdjusted(id, { ...picture.raster, [key]: value });
});

// While the slider of a bent text moves, the canvas shows the text bent so far, and
// its angle beside it, the inspector staying as it is; letting go makes it a step.
inspector.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name !== "bend-angle" || !current) {
    return;
  }
  sliderHold.move();
  // The angle beside it follows, straight near the middle as letting go makes it.
  const snapped = snapBend(Number(input.value));
  const typed = input.parentElement?.querySelector<HTMLInputElement>(
    'input[name="bend-degrees"]',
  );
  if (typed) {
    typed.value = String(snapped);
  }
  const made = bendTo(snapped);
  if (made) {
    draw(applyAll(current, made.operations).document);
  }
});

// A slider brought back to where it began sends no change: the inspector follows the
// selection again all the same, once the pointer is let go wherever it is.
for (const type of ["pointerup", "pointercancel"]) {
  addEventListener(
    type,
    () =>
      sliderHold.pointerUp(
        () => repaint(),
        (run) => setTimeout(run),
      ),
    { capture: true },
  );
}

/** The outline of a text in a font that the page has read, or null before it is. */
function outline(
  words: string,
  fontSize: number,
  layout?: TextLayout,
  family: string = FONT_FAMILY,
): string | null {
  const chosen = fonts.get(family);
  return chosen ? textOutline(chosen, words, fontSize, layout) : null;
}

// The font of a text: its button lists the fonts of the document, of Promptline and
// of this computer, each with the text in it, read as it comes into view; a click
// takes one, and a font file can be loaded, which the document then keeps.
let fontMenu: HTMLElement | null = null;
// The button whose list is open.
let fontButton: HTMLElement | null = null;
let systemFamilies: string[] | null = null;
function closeFonts() {
  fontMenu?.remove();
  fontMenu = null;
  fontButton?.setAttribute("aria-expanded", "false");
  fontButton = null;
}
/**
 * What a list of fonts chooses for: the words it shows in each font, the family
 * chosen, whether it lists the fonts of single lines, and what taking one does, after
 * the operations that keep a font file loaded for it.
 */
interface FontChoice {
  readonly text: string;
  readonly fontFamily: string;
  readonly singleLine: boolean;
  readonly choose: (family: string, before?: Operation[]) => Promise<void>;
}
/** The selected text, if one text alone is selected. */
function selectedText() {
  const ids = current ? stillThere(current, selection) : [];
  const object =
    ids.length === 1 && current ? current.objects[ids[0] as string] : null;
  return object?.kind === "text" ? object : null;
}
/**
 * What the button of the font shows: the selected text, or the cake topper selected
 * whole, which takes no font of single lines, as its letters are cut out.
 */
function fontTarget(): {
  readonly text: string;
  readonly fontFamily: string;
  readonly singleLine: boolean;
} | null {
  const group = current
    ? selectedTopper(current, stillThere(current, selection))
    : null;
  const topper = group ? current?.groups?.[group]?.topper : undefined;
  if (topper) {
    return {
      text: topper.text,
      fontFamily: topper.fontFamily,
      singleLine: false,
    };
  }
  const chosen = selectedText();
  return chosen
    ? { text: chosen.text, fontFamily: chosen.fontFamily, singleLine: true }
    : null;
}
/** Commits the font of the selected text, once the page has read it. */
async function chooseFont(family: string, before: Operation[] = []) {
  const group = current
    ? selectedTopper(current, stillThere(current, selection))
    : null;
  const topper = group ? current?.groups?.[group]?.topper : undefined;
  if (group && topper) {
    await changeTopper(group, { ...topper, fontFamily: family }, before);
    return;
  }
  const chosen = selectedText();
  if (!(chosen && current && (await fontFor(family)))) {
    return;
  }
  const edit = textEdit(current, chosen.id, { fontFamily: family }, outline, {
    size: text("refused.size"),
    empty: text("refused.text"),
  });
  if (typeof edit === "string") {
    return;
  }
  const operations = [...before, ...(edit?.operations ?? [])];
  if (operations.length > 0) {
    await commit({
      label: edit?.label ?? `Load the font ${family}`,
      operations,
    });
  }
}
function showFonts(button: HTMLElement, choice?: FontChoice) {
  const target = fontTarget();
  const chosen = choice ?? (target ? { ...target, choose: chooseFont } : null);
  if (!(chosen && current)) {
    return;
  }
  closeFonts();
  const menu = document.createElement("div");
  menu.className = "font-menu glass";
  menu.setAttribute("role", "listbox");
  // In the top layer, so that it shows above a sheet that is open too.
  menu.popover = "manual";
  const sample =
    chosen.text.split("\n")[0]?.trim().slice(0, 40) || "Promptline";
  // The previews drawn, by their fonts, which a list filled again shows at once.
  const drawn = new Map<string, string>();
  const fill = () => {
    menu.innerHTML = fontMenuHtml(
      {
        document: Object.keys(current?.fonts ?? {}),
        system: systemFamilies,
      },
      chosen.fontFamily,
      locale,
      chosen.singleLine,
    );
    // Each preview drawn once it shows, in its font.
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const place = entry.target as HTMLElement;
          watcher.unobserve(place);
          const family = place.dataset.preview as string;
          void listedFont(family).then((each) => {
            const d = each ? textOutline(each, sample, 10) : null;
            const svg = fontPreviewSvg(
              d,
              d ? measure(d) : null,
              isSingleLine(family),
            );
            drawn.set(family, svg);
            // Into the list as it is now, which the fonts of this computer may have
            // filled again meanwhile.
            for (const shown of menu.querySelectorAll<HTMLElement>(
              "[data-preview]",
            )) {
              if (shown.dataset.preview === family) {
                shown.innerHTML = svg;
              }
            }
          });
        }
      },
      { root: menu },
    );
    for (const place of menu.querySelectorAll<HTMLElement>("[data-preview]")) {
      const svg = drawn.get(place.dataset.preview as string);
      if (svg === undefined) {
        watcher.observe(place);
      } else {
        place.innerHTML = svg;
      }
    }
  };
  fill();
  // The fonts of this computer, asked anew each time, as one may have come or gone.
  void window.app.fonts().then((found) => {
    const families = found.map((each) => each.family);
    if (families.join("\n") !== systemFamilies?.join("\n")) {
      systemFamilies = families;
      if (fontMenu === menu) {
        fill();
      }
    }
  });
  const box = button.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 328))}px`;
  menu.style.top = `${Math.min(box.bottom + 4, innerHeight - 200)}px`;
  menu.addEventListener("click", async (event) => {
    const target = event.target as Element;
    const option = target.closest<HTMLElement>("[data-family]");
    if (option) {
      closeFonts();
      await chosen.choose(option.dataset.family as string);
      return;
    }
    if (target.closest("[data-load-font]")) {
      const loaded = await window.app.loadFont();
      if (!loaded) {
        return;
      }
      if ("why" in loaded) {
        menu.insertAdjacentHTML(
          "afterbegin",
          `<p class="hint">${escapeHtml(loaded.why)}</p>`,
        );
        return;
      }
      closeFonts();
      try {
        fonts.set(loaded.family, await parsedFont(bytesOfUrl(loaded.src)));
      } catch {
        return;
      }
      await chosen.choose(loaded.family, [
        { type: "set-font", family: loaded.family, font: loaded },
      ]);
    }
  });
  document.body.append(menu);
  menu.showPopover();
  fontMenu = menu;
  fontButton = button;
  button.setAttribute("aria-expanded", "true");
}
inspector.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-font]");
  if (!button) {
    return;
  }
  if (fontMenu) {
    closeFonts();
  } else {
    showFonts(button);
  }
});
document.addEventListener("mousedown", (event) => {
  const target = event.target as Element;
  if (
    fontMenu &&
    !fontMenu.contains(target) &&
    !target.closest("[data-font], [data-sheet-font]")
  ) {
    closeFonts();
  }
});
// Escape closes the list alone, before the canvas takes it to clear the selection.
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape" && fontMenu) {
      event.stopImmediatePropagation();
      event.preventDefault();
      closeFonts();
    }
  },
  true,
);
/** How much of the plate shown the canvas shows, in mm; the whole plate where it shows none of it. */
function visibleSheet(shown: Document): { width: number; height: number } {
  const [left, top] = plateShownCorner();
  const { width, height } = plateArtboard(shown, plateShown);
  if (!view) {
    return { width, height };
  }
  const room = insets();
  const along = (from: number, to: number, start: number, size: number) =>
    Math.min(to, start + size) - Math.max(from, start);
  const { scale, offsetX, offsetY } = view;
  const across = along(
    (room.left - offsetX) / scale,
    (canvas.width - room.right - offsetX) / scale,
    left,
    width,
  );
  const down = along(
    (room.top - offsetY) / scale,
    (canvas.height - room.bottom - offsetY) / scale,
    top,
    height,
  );
  return across > 0 && down > 0
    ? { width: across, height: down }
    : { width, height };
}
/** Writes a text at a point and gives its words to the inspector, selected to type over. */
async function placeText(at: [number, number]) {
  if (!current) {
    return;
  }
  const edit = newTextEdit(
    current,
    at,
    text("textTool.default"),
    outline,
    newTextSize(current, at, visibleSheet(current)),
  );
  const added = edit?.operations[0];
  if (!(edit && added?.type === "add-object")) {
    return;
  }
  const id = added.object.id;
  pendingText = id;
  freshText = { id, joins: `text:${id}:${performance.now()}` };
  typedAhead = { words: null, leave: false };
  chooseTool("select");
  showPanel("inspector");
  if (!(await commit({ ...edit, joins: freshText.joins }))) {
    pendingText = null;
    freshText = null;
    typedAhead = null;
  }
}
// The keys typed for a text just written before its field could take them wait for it,
// rather than choose tools: with a large drawing, the field comes a moment later.
addEventListener(
  "keydown",
  (event) => {
    if (!(typedAhead && pendingText) || typesText(event.target)) {
      return;
    }
    const next = typeAhead(typedAhead, event);
    if (next) {
      typedAhead = next;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true,
);

// The parameters below the artboard: a value or a formula for each, one that is new,
// and one that goes; each change computes every field that names it, in one step.
/** Commits the step of a parameter, or marks the field with why not. */
function commitParameter(
  field: HTMLElement,
  edit: ReturnType<typeof parameterEdit>,
) {
  if (typeof edit === "string") {
    field.setAttribute("aria-invalid", "true");
    field.title = formulaRefusal(edit, locale);
    return;
  }
  field.removeAttribute("aria-invalid");
  void commit(edit);
}
// Enter in the value of a new parameter adds it, as its button does.
inspector.addEventListener("keydown", (event) => {
  const input = event.target as HTMLInputElement;
  if (event.key === "Enter" && input.name === "parameter-new") {
    event.preventDefault();
    changeParameter("parameter:add", input);
  }
});
function changeParameter(what: string, from: HTMLElement) {
  if (!current) {
    return;
  }
  if (what === "parameter:remove") {
    const name =
      from.closest<HTMLElement>("[data-parameter]")?.dataset.parameter;
    if (name) {
      commitParameter(from, parameterEdit(current, name, null));
    }
    return;
  }
  const name = inspector.querySelector<HTMLInputElement>(
    'input[name="parameter-name"]',
  );
  const value = inspector.querySelector<HTMLInputElement>(
    'input[name="parameter-new"]',
  );
  if (name && value && name.value.trim() && value.value.trim()) {
    const edit = parameterEdit(current, name.value.trim(), value.value);
    // Taken, the row is empty for the next one.
    if (edit && typeof edit !== "string") {
      name.value = "";
      value.value = "";
    }
    commitParameter(value, edit);
  }
}

// The sheet of a material test: the material and what the laser does, the powers and
// the speeds from one value to another in so many steps, and the cells; how large it
// will be, as typed.
const gridSheet = document.querySelector("#grid-sheet") as HTMLDialogElement;
const gridForm = document.querySelector("#grid-form") as HTMLFormElement;
/** The values of the fields of a sheet, by their names. */
function formValues(form: HTMLFormElement): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of form.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}
function showGridSummary() {
  (gridForm.querySelector(".grid-summary") as HTMLElement).textContent =
    testGridSummary(
      readTestGridSheet(formValues(gridForm), locale, library.materials),
      locale,
    );
}
// The sheet of a kerf test: the material to cut, the kerfs of the slots, the tab.
const kerfSheet = document.querySelector("#kerf-sheet") as HTMLDialogElement;
const kerfForm = document.querySelector("#kerf-form") as HTMLFormElement;
function showKerfSummary() {
  (kerfForm.querySelector(".grid-summary") as HTMLElement).textContent =
    kerfTestSummary(
      readKerfTestSheet(
        formValues(kerfForm),
        locale,
        library.materials,
        modulesHere(),
      ),
      locale,
    );
}
// The sheet that makes a picture into a drawing for the laser: here at once, or by
// the assistant of the chat where the AI prepares the picture first.
const vectorSheet = document.querySelector(
  "#vector-sheet",
) as HTMLDialogElement;
const vectorForm = document.querySelector("#vector-form") as HTMLFormElement;
let vectorPicture = "";
/** What the sheet asks for, from its fields and its button of the threshold. */
function vectorChoice() {
  const values: Record<string, string | boolean> = {
    automatic: saysItself(),
  };
  for (const field of vectorForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  return readVectorizeSheet(values, locale);
}
const vectorAutomatic = () =>
  vectorForm.querySelector('[value="automatic"]') as HTMLElement;
/** Whether the picture says itself what is dark. */
const saysItself = () =>
  vectorAutomatic().getAttribute("aria-pressed") === "true";
/** Shows a value on a slider of the sheet and beside it: the threshold, or how many colours. */
function showVectorThreshold(value: number, name = "threshold") {
  const slider = vectorForm.elements.namedItem(name) as HTMLInputElement;
  slider.value = String(value);
  (slider.nextElementSibling as HTMLOutputElement).value = slider.value;
}
/**
 * The drawing over the picture as the sheet asks for it, traced off the page at the
 * pixels of the step itself, so that it is what the button makes, and its size.
 */
const showVectorPreview = oneAtATime(async () => {
  const picture = current?.objects[vectorPicture];
  const choice = vectorChoice();
  if (!vectorSheet.open || picture?.kind !== "image") {
    return;
  }
  const refusal = vectorForm.querySelector(".refusal") as HTMLElement;
  const size = vectorForm.querySelector(".vector-size") as HTMLElement;
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  const wrong = typeof choice === "string";
  refusal.hidden = !wrong;
  refusal.textContent = wrong ? choice : "";
  if (wrong) {
    return;
  }
  if (choice.mode === "colors") {
    await showVectorColors(picture, choice);
    return;
  }
  const prepared = choice.prepare !== "none";
  preview.hidden = prepared;
  size.textContent = text(
    prepared ? "vectorize.noPreview" : "vectorize.previewing",
  );
  const made = prepared
    ? null
    : await pictureJobs({
        kind: "vectorize",
        picture: { ...picture, transform: [1, 0, 0, 1, 0, 0] },
        options: choice,
      });
  // The sheet may show another picture by now, or none.
  if (!made || !preview.isConnected || !vectorSheet.open) {
    return;
  }
  // The slider stays where the user put it meanwhile.
  if (choice.threshold === null && saysItself()) {
    showVectorThreshold(made.threshold);
  }
  (preview.lastElementChild as Element).outerHTML = vectorPreviewSvg(
    made.d ?? "",
    choice.mode,
    picture.width,
    picture.height,
  );
  size.textContent = made.d
    ? vectorSizeText(made.d, locale)
    : text("vectorize.nothing");
});
/** The areas of each colour over the picture as the sheet asks for them, with their swatches. */
async function showVectorColors(picture: Picture, choice: ColorsChoice) {
  const size = vectorForm.querySelector(".vector-size") as HTMLElement;
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  preview.hidden = false;
  size.textContent = text("vectorize.previewing");
  const made = await pictureJobs({
    kind: "colors",
    picture: { ...picture, transform: [1, 0, 0, 1, 0, 0] },
    count: choice.colors,
    speck: choice.speck,
  });
  if (!preview.isConnected || !vectorSheet.open) {
    return;
  }
  (preview.lastElementChild as Element).outerHTML = colorsPreviewSvg(
    made,
    picture.width,
    picture.height,
  );
  (vectorForm.querySelector(".vector-swatches") as HTMLElement).innerHTML =
    swatchesHtml(made);
  size.textContent =
    made.length > 0
      ? colorsSizeText(made, locale)
      : text("inspector.traceColorsNothing");
}
/** Only the rows of the sheet that the result chosen takes. */
function showVectorRows() {
  const { value } = vectorForm.elements.namedItem("mode") as HTMLSelectElement;
  for (const row of vectorForm.querySelectorAll<HTMLElement>("[data-row]")) {
    row.hidden = !rowShows(row.dataset.row, value);
  }
}
function openVectorSheet(
  id: string,
  threshold: number | null,
  result: VectorResult = "outline",
) {
  const picture = current?.objects[id];
  if (picture?.kind !== "image") {
    return;
  }
  vectorPicture = id;
  vectorForm.innerHTML = vectorizeSheetHtml(threshold, locale, result);
  const preview = vectorForm.querySelector(".vector-preview") as HTMLElement;
  preview.style.aspectRatio = `${picture.width} / ${picture.height}`;
  preview.style.setProperty("--shape", `${picture.width / picture.height}`);
  (preview.firstElementChild as HTMLImageElement).src =
    picture.original ?? picture.src;
  vectorSheet.showModal();
  void showVectorPreview();
}
vectorForm.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "threshold") {
    showVectorThreshold(Number(field.value));
    vectorAutomatic().setAttribute("aria-pressed", "false");
  } else if (field.name === "colors") {
    showVectorThreshold(Number(field.value), "colors");
  } else if (field.name === "mode") {
    showVectorRows();
  }
  if (field.name !== "keepPicture" && field.name !== "svg") {
    void showVectorPreview();
  }
});
vectorForm.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button")?.value;
  if (button === "cancel") {
    vectorSheet.close();
  } else if (button === "automatic") {
    vectorAutomatic().setAttribute("aria-pressed", "true");
    void showVectorPreview();
  }
});
/** Takes no second click on the button while the first is at work, which would lay two drawings on each other. */
function vectorBusy(busy: boolean) {
  const button = vectorForm.querySelector('[type="submit"]');
  button?.toggleAttribute("disabled", busy);
  vectorForm.setAttribute("aria-busy", String(busy));
}
vectorForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const picture = current?.objects[vectorPicture];
  if (!current || picture?.kind !== "image") {
    vectorSheet.close();
    return;
  }
  const choice = vectorChoice();
  const refusal = vectorForm.querySelector(".refusal") as HTMLElement;
  if (typeof choice === "string") {
    refusal.textContent = choice;
    refusal.hidden = false;
    return;
  }
  vectorBusy(true);
  if (choice.mode === "colors") {
    const id = vectorPicture;
    void pictureStep(
      id,
      async (shown, picture) =>
        colorTracedEdit(
          shown,
          id,
          await pictureJobs({
            kind: "colors",
            picture,
            count: choice.colors,
            speck: choice.speck,
          }),
          text("inspector.tracedOf", { name: picture.name }),
          choice.keepPicture,
        ),
      (made) => {
        vectorSheet.close();
        selection = made.ids;
      },
      () => {
        refusal.textContent = text("inspector.traceColorsNothing");
        refusal.hidden = false;
      },
    )
      .finally(() => vectorBusy(false))
      .then((made) =>
        made && choice.svg ? window.app.exportSelection(made.ids) : undefined,
      );
    return;
  }
  if (choice.prepare !== "none") {
    // ISNet makes the silhouette here, the model of line drawings the line drawing, and
    // the drawing follows in the same step; the chat's picture model makes them only
    // where those can't.
    const id = vectorPicture;
    void pictureStep(
      id,
      async (shown) => {
        const cut =
          choice.prepare === "silhouette"
            ? await backgroundStep(
                shown,
                id,
                BACKGROUND_TOLERANCE,
                1,
                "subject",
                true,
              )
            : await linesStep(shown, id);
        if (!cut || "unavailable" in cut) {
          return null;
        }
        const drawn = await vectorizeStep(
          applyAll(shown, [...cut.operations]).document,
          id,
          choice,
        );
        return (
          drawn && {
            ...drawn,
            operations: [...cut.operations, ...drawn.operations],
          }
        );
      },
      (made) => {
        vectorSheet.close();
        selection = [made.id];
      },
      () => {
        vectorSheet.close();
        showPanel("chat");
        void send(vectorizeAsk(picture.name, choice, locale), []);
      },
    ).finally(() => vectorBusy(false));
    return;
  }
  const id = vectorPicture;
  void pictureStep(
    id,
    (shown) => vectorizeStep(shown, id, choice),
    (made) => {
      vectorSheet.close();
      selection = [made.id];
    },
    () => {
      refusal.textContent = text("vectorize.nothing");
      refusal.hidden = false;
    },
  )
    .finally(() => vectorBusy(false))
    .then((made) =>
      made && choice.svg ? window.app.exportSelection([made.id]) : undefined,
    );
});

// The sheet Compare: a picture engraved in each raster method side by side, as the
// laser burns it into the material, each method as soon as the worker made it; whole,
// at its actual size or zoomed, a drag moving every method alike, and a click taking
// one. The chat's compare_engraving shows the same sheet, where the user picks.
const compareSheet = document.querySelector(
  "#compare-sheet",
) as HTMLDialogElement;
const compareForm = document.querySelector("#compare-form") as HTMLFormElement;
/** The comparison on the sheet: of which picture, with which raster, the methods made so far and how they show. */
interface Comparing {
  readonly run: number;
  readonly id: string;
  readonly raster: Raster;
  readonly modes: readonly RasterMode[];
  readonly tiles: Map<RasterMode, Pixels>;
  readonly area: Area;
  view: TileView;
  /** The point of the picture in the middle of each method, from 0 to 1 each way. */
  centre: [number, number];
}
let comparing: Comparing | null = null;
let compareRuns = 0;
/** How the methods showed last, which the sheet opens with again. */
let compareView: TileView = "fit";
/** A drag over the methods, from where the pointer was last, and whether it moved, so that it takes none. */
let comparePan: { x: number; y: number; moved: boolean } | null = null;

/** What the sheet made: the methods and how, or null where it can't read the picture. */
type Made = {
  readonly compared: Compared;
  readonly raster: Raster;
  readonly tiles: ReadonlyMap<RasterMode, Pixels>;
} | null;

/**
 * Opens the sheet for a picture and engraves it in each method, each tile filling as
 * its method comes; another comparison ends this one, and so does closing the sheet,
 * unless the chat asked, which gets what was made. The methods made and how, or null
 * where it can't read the picture.
 */
async function openCompare(
  id: string,
  modes: readonly RasterMode[] = COMPARE_MODES,
  asked: Document | undefined = current,
  forChat = false,
): Promise<Made> {
  await sheetsLoaded();
  const picture = asked?.objects[id];
  if (!(asked && picture?.kind === "image")) {
    return null;
  }
  compareRuns += 1;
  const run = compareRuns;
  const tint: Tint = documentLook(asked);
  const raster = compareBase(picture.raster, tint);
  const machine = machineLines(asked);
  const lines = linesOf(raster, { linesPerMm: machine ?? DOTS_PER_MM });
  const { dots: _dots, ...area } = compareArea(
    picture.width,
    picture.height,
    lines,
  );
  const tiles = new Map<RasterMode, Pixels>();
  comparing = {
    run,
    id,
    raster,
    modes,
    tiles,
    area,
    view: compareView,
    centre: [0.5, 0.5],
  };
  compareForm.innerHTML = compareSheetHtml(
    {
      name: picture.name,
      lines,
      material: asked.material?.name ?? null,
      modes,
      chosen: picture.raster?.mode ?? null,
      view: compareView,
      part: area.width < picture.width ? area : null,
    },
    locale,
  );
  if (!compareSheet.open) {
    compareSheet.showModal();
  }
  // Read off the page, then each method engraved by the worker of the dithering.
  const read = await pictureJobs({
    kind: "compare",
    picture,
    raster,
    lines: machine,
  });
  const compared =
    read &&
    (await compareDithered(
      dither,
      read,
      raster,
      modes,
      tint,
      (mode, pixels) => {
        tiles.set(mode, pixels);
        if (comparing?.run === run) {
          placeTiles(mode);
          showCompareStatus();
        }
      },
      () => compareRuns !== run || !(forChat || compareSheet.open),
    ));
  if (!compared) {
    if (comparing?.run === run) {
      const status = compareForm.querySelector(".compare-count");
      if (status) {
        status.textContent = text("compare.unreadable");
      }
    }
    return null;
  }
  return { compared, raster, tiles };
}

/** How many methods are ready, on the bar of the sheet; its ring stops when all are. */
function showCompareStatus() {
  if (!comparing) {
    return;
  }
  const done = comparing.tiles.size;
  const all = comparing.modes.length;
  const status = compareForm.querySelector<HTMLElement>(".compare-status");
  const count = status?.querySelector(".compare-count");
  if (status && count) {
    count.textContent = compareStatus(done, all, locale);
    status.toggleAttribute("data-done", done >= all);
  }
}

/**
 * Lays each method that is ready into its tile as the view and the point in the middle
 * say, or only the one given: drawn anew where its size changed, else only moved.
 */
function placeTiles(only?: RasterMode) {
  if (!comparing) {
    return;
  }
  for (const tile of compareForm.querySelectorAll<HTMLElement>(
    ".compare-tile",
  )) {
    const mode = tile.dataset.mode as RasterMode;
    const pixels = comparing.tiles.get(mode);
    if (!pixels || (only && mode !== only)) {
      continue;
    }
    drawTile(
      tile,
      pixels,
      tilePlace(
        comparing.view,
        pixels,
        comparing.area,
        comparing.centre,
        devicePixelRatio,
      ),
    );
  }
}

/** One method in its tile: its pixels as many as the screen shows, where the tile shows them. */
function drawTile(tile: HTMLElement, pixels: Pixels, place: TilePlace) {
  const view = tile.querySelector(".compare-view") as HTMLElement;
  let canvas = view.querySelector("canvas");
  if (!canvas) {
    canvas = document.createElement("canvas");
    view.replaceChildren(canvas);
    // The order in which the methods came, which the end-to-end test reads.
    tile.dataset.ready = String(
      compareForm.querySelectorAll(".compare-tile[data-ready]").length + 1,
    );
  }
  if (
    canvas.width !== place.drawn.width ||
    canvas.height !== place.drawn.height ||
    !canvas.dataset.drawn
  ) {
    const shown = shrunkTo(pixels, place.drawn.width, place.drawn.height);
    canvas.width = shown.width;
    canvas.height = shown.height;
    canvas.dataset.drawn = "true";
    canvas
      .getContext("2d")
      ?.putImageData(
        new ImageData(
          new Uint8ClampedArray(shown.rgba),
          shown.width,
          shown.height,
        ),
        0,
        0,
      );
  }
  canvas.style.width = `${place.width}px`;
  canvas.style.height = `${place.height}px`;
  canvas.style.left = `${place.left}px`;
  canvas.style.top = `${place.top}px`;
}

compareSheet.addEventListener("close", () => {
  comparing = null;
  comparePan = null;
});
// Escape closes the sheet alone: the picture stays selected, to work on with the method taken.
compareSheet.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.stopPropagation();
  }
});
compareForm.addEventListener("pointerdown", (event) => {
  const tile = (event.target as Element).closest<HTMLElement>(".compare-tile");
  if (!(tile && comparing && comparing.view !== "fit")) {
    return;
  }
  tile.setPointerCapture(event.pointerId);
  comparePan = { x: event.clientX, y: event.clientY, moved: false };
});
compareForm.addEventListener("pointermove", (event) => {
  const first = comparing?.tiles.values().next().value;
  if (!(comparePan && comparing && first)) {
    return;
  }
  const by: [number, number] = [
    event.clientX - comparePan.x,
    event.clientY - comparePan.y,
  ];
  // A click that wobbles a little still takes the method.
  if (!comparePan.moved && Math.hypot(...by) < 4) {
    return;
  }
  comparePan = { x: event.clientX, y: event.clientY, moved: true };
  comparing.centre = panned(
    comparing.centre,
    by,
    tilePlace(comparing.view, first, comparing.area, comparing.centre, 1),
  );
  placeTiles();
});
compareForm.addEventListener("click", (event) => {
  const target = event.target as Element;
  const view = target.closest<HTMLElement>("[data-view]");
  if (view && comparing) {
    comparing.view = view.dataset.view as TileView;
    compareView = comparing.view;
    for (const each of compareForm.querySelectorAll("[data-view]")) {
      each.setAttribute("aria-pressed", String(each === view));
    }
    (compareForm.querySelector(".compare-pan") as HTMLElement).hidden =
      compareView === "fit";
    placeTiles();
    return;
  }
  const tile = target.closest<HTMLElement>(".compare-tile");
  // A drag looked at another part, and takes no method.
  const dragged = comparePan?.moved;
  comparePan = null;
  if (!(tile && comparing) || dragged) {
    return;
  }
  const raster = {
    ...comparing.raster,
    mode: tile.dataset.mode as RasterMode,
  };
  const id = comparing.id;
  compareSheet.close();
  // The method that the picture has already takes no step.
  const picture = current?.objects[id];
  if (!(picture?.kind === "image" && picture.raster?.mode === raster.mode)) {
    void engraveChosen(id, raster);
  }
});

// The chat's compare_engraving: the same sheet, and small previews of the methods.
window.app.onCompare((carried) => {
  const { id, request } = carried;
  const asked = documents.carried(carried);
  if (!asked) {
    window.app.answerCompare(id, MISSED_BASE);
    return;
  }
  void answered(
    compareAnswer(asked, request),
    (why) => failedHere(why, "compare the methods"),
    (answer) => window.app.answerCompare(id, answer),
  );
});
/** The previews that the chat asked for, of the methods that the sheet made, or why there are none. */
async function compareAnswer(
  asked: Document,
  request: CompareRequest,
): Promise<CompareAnswer | string> {
  const made = await openCompare(request.id, request.modes, asked, true);
  // The chat reads English, whichever language the window speaks.
  if (!made) {
    return "the window can't read the picture";
  }
  const previews = request.modes.flatMap((mode) => {
    const pixels = made.tiles.get(mode);
    const small = pixels ? previewOf(pixels, request.view, request.size) : null;
    const png = small
      ? pngOf(kit, small.rgba, small.width, small.height)
      : null;
    return png ? [{ mode, png }] : [];
  });
  return { ...made.compared, raster: made.raster, previews };
}

// The sheet that makes a picture into sheets of plywood to stack, with a picture of
// the stack that follows each change, drawn at a lower density than the sheets.
const layeredSheet = document.querySelector(
  "#layered-sheet",
) as HTMLDialogElement;
const layeredForm = document.querySelector("#layered-form") as HTMLFormElement;
let layeredPicture = "";
/** The density in pixels per mm of the picture of the stack, which is quick to draw. */
const PREVIEW_PER_MM = 3;
function layeredChoice(): LayeredOptions | string {
  const values: Record<string, string> = {};
  for (const field of layeredForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return readLayeredSheet(values, locale);
}
/** The preview that the sheet shows now, so that one made for numbers before shows not. */
let layeredShown = 0;
async function showLayeredPreview() {
  const picture = current?.objects[layeredPicture];
  const choice = layeredChoice();
  const refusal = layeredForm.querySelector(".refusal") as HTMLElement;
  const preview = layeredForm.querySelector(".layered-preview") as HTMLElement;
  layeredShown += 1;
  const shown = layeredShown;
  const outlines =
    picture?.kind === "image" && typeof choice !== "string"
      ? await pictureJobs({
          kind: "layers",
          picture,
          options: choice,
          perMm: PREVIEW_PER_MM,
        })
      : null;
  if (shown !== layeredShown) {
    return;
  }
  refusal.hidden = outlines !== null;
  refusal.textContent =
    typeof choice === "string" ? choice : text("layered.oneTone");
  preview.innerHTML =
    outlines && picture?.kind === "image" && typeof choice !== "string"
      ? stackedPreviewSvg(
          outlines,
          picture.width + 2 * choice.frame,
          picture.height + 2 * choice.frame,
          current ? documentLook(current) : lookOf(null),
        )
      : "";
}
async function openLayeredSheet(id: string) {
  await sheetsLoaded();
  layeredPicture = id;
  layeredForm.innerHTML = layeredSheetHtml(LAYERED_DEFAULTS, locale);
  layeredSheet.showModal();
  await showLayeredPreview();
}
layeredForm.addEventListener("change", () => void showLayeredPreview());
layeredForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[value="cancel"]')) {
    layeredSheet.close();
  }
});
layeredForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const choice = layeredChoice();
  const id = layeredPicture;
  if (typeof choice === "string") {
    void showLayeredPreview();
    return;
  }
  void pictureStep(
    id,
    (shown) => layeredStep(shown, id, choice),
    (made) => {
      layeredSheet.close();
      selection = made.operations.flatMap((operation) =>
        operation.type === "add-object" ? [operation.object.id] : [],
      );
    },
    () => void showLayeredPreview(),
  );
});

// The live preview of a sheet that makes something: what its numbers make, drawn on
// the canvas beside the sheet while it is open and as the numbers change; nothing is a
// step until its button. A refusal shows nothing, and says why only on the button.
type SheetMade = Edit | string | null;
/** Makes the sheet preview what `made` makes; the returned function shows it now. */
function previewSheet(
  sheet: HTMLDialogElement,
  form: HTMLFormElement,
  made: () => SheetMade | Promise<SheetMade>,
): () => void {
  sheet.classList.add("previews");
  drawingSheets.add(sheet);
  // What the fields said as the preview was asked for last.
  let said = "";
  const says = () => fieldsSay(form.elements as Iterable<HTMLInputElement>);
  const show = () => {
    if (!sheet.open) {
      return;
    }
    sheetPreview = made;
    said = says();
    previewPace.ask();
  };
  form.addEventListener("input", show);
  // Leaving a field says again what its last key said, for which the preview is made.
  form.addEventListener("change", () => {
    if (says() !== said) {
      show();
    }
  });
  sheet.addEventListener("close", () => {
    if (sheetPreview === made) {
      endSheetPreview();
    }
  });
  return show;
}
async function showSheetPreview() {
  const run = ++sheetPreviewRun;
  const make = sheetPreview;
  const base = current;
  if (!(make && base)) {
    return;
  }
  sheetPreviewBase = base;
  const started = performance.now();
  let shown: Document | null = null;
  try {
    const made = await make();
    shown =
      made && typeof made === "object"
        ? applyAll(base, made.operations).document
        : null;
  } catch {
    // What can't be made shows nothing; the button says why.
  }
  if (run !== sheetPreviewRun || make !== sheetPreview || base !== current) {
    return;
  }
  looking = shown;
  draw(looking ?? base);
  canvas.dataset.previewing = String(looking !== null);
  previewPace.took(performance.now() - started);
}
/** Ends the preview; the canvas shows the document again, unless a step comes at once. */
function endSheetPreview(repaintNow = true) {
  sheetPreview = null;
  sheetPreviewBase = null;
  sheetPreviewRun += 1;
  previewPace.end();
  delete canvas.dataset.previewing;
  if (looking) {
    looking = null;
    if (repaintNow) {
      repaint();
    }
  }
}
// These preview nothing on the canvas, and name objects or layers of the drawing too.
for (const sheet of [
  seriesSheet,
  presetSheet,
  vectorSheet,
  layeredSheet,
  compareSheet,
  document.querySelector("#icon-sheet") as HTMLDialogElement,
]) {
  drawingSheets.add(sheet);
}
/**
 * The end of a sheet's button: why it can't, in the sheet, or the step, which the
 * canvas shows at once in place of the preview, with what it made selected.
 */
function sheetDone<T extends Edit>(
  sheet: HTMLDialogElement,
  form: HTMLFormElement,
  made: T | string | null,
  selected: (made: T) => string[],
): T | null {
  if (made === null) {
    return null;
  }
  if (typeof made === "string") {
    const refusal = form.querySelector<HTMLElement>(".refusal");
    if (refusal) {
      refusal.textContent = made;
      refusal.hidden = false;
    }
    return null;
  }
  endSheetPreview(false);
  sheet.close();
  selection = selected(made);
  void commit(made);
  return made;
}

/**
 * The objects that a step adds: a test selects them once laid out, so that the inspector
 * says what to do with it after lasering.
 */
function addedObjects(made: Edit): string[] {
  return made.operations.flatMap((operation) =>
    operation.type === "add-object" ? [operation.object.id] : [],
  );
}
/** The material of the drawing in the library, which a test starts with; null for none. */
function drawingMaterial(): string | null {
  return current
    ? (chosenMaterial(current, library.materials)?.material?.id ?? null)
    : null;
}
/** What the sheet of a test makes: the step with its plate, or why it can't. */
type TestMade = (Edit & { readonly plate: number }) | string | null;
/** Shows the plate that a test took anew, as the one shown had no room for it, once its step came. */
function showTestPlate(made: { readonly plate: number } | null) {
  if (made && made.plate !== plateShown) {
    plateComing = made.plate;
    void window.app.plate(made.plate);
  }
}
/** Opens the sheet of a material test, of a process and a material, with the ranges they start with. */
async function openGridSheet(
  process: Process = "engrave-vector",
  material: string | null = drawingMaterial(),
  typed: Readonly<Record<string, string>> = {},
) {
  await sheetsLoaded();
  redrawn(
    gridForm,
    () => {
      gridForm.innerHTML = testGridSheetHtml(
        process,
        locale,
        library.materials,
        material,
        typed,
      );
    },
    document.activeElement,
  );
  showGridSummary();
  if (!gridSheet.open) {
    gridSheet.showModal();
  }
  showGridPreview();
}
gridForm.addEventListener("input", showGridSummary);
// Another process or material starts with the values that fit it.
gridForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "process" || field.name === "material") {
    const values = formValues(gridForm);
    openGridSheet(values.process as Process, values.material || null, values);
  }
});
gridForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-grid="cancel"]')) {
    gridSheet.close();
  }
});
/** The grid that the sheet makes, or why it can't. */
function gridMade(): TestMade {
  if (!current) {
    return null;
  }
  const read = readTestGridSheet(
    formValues(gridForm),
    locale,
    library.materials,
  );
  return typeof read === "string"
    ? read
    : testGridEdit(
        current,
        read,
        (words, size) => outline(words, size),
        plateShown,
      );
}
const showGridPreview = previewSheet(gridSheet, gridForm, gridMade);
gridForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showTestPlate(sheetDone(gridSheet, gridForm, gridMade(), addedObjects));
});
/** Opens the sheet of a kerf test, of the drawing's material where the laser cuts it. */
async function openKerfSheet() {
  await sheetsLoaded();
  kerfForm.innerHTML = kerfTestSheetHtml(
    locale,
    library.materials,
    drawingMaterial(),
    modulesHere(),
  );
  showKerfSummary();
  if (!kerfSheet.open) {
    kerfSheet.showModal();
  }
  showKerfPreview();
}
kerfForm.addEventListener("input", showKerfSummary);
kerfForm.addEventListener("change", showKerfSummary);
kerfForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-kerf="cancel"]')) {
    kerfSheet.close();
  }
});
/** The kerf test that the sheet makes, or why it can't. */
function kerfMade(): TestMade {
  if (!current) {
    return null;
  }
  const read = readKerfTestSheet(
    formValues(kerfForm),
    locale,
    library.materials,
    modulesHere(),
  );
  return typeof read === "string"
    ? read
    : kerfTestEdit(
        current,
        read,
        (words, size) => outline(words, size),
        plateShown,
      );
}
const showKerfPreview = previewSheet(kerfSheet, kerfForm, kerfMade);
kerfForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showTestPlate(sheetDone(kerfSheet, kerfForm, kerfMade(), addedObjects));
});
// The sheet of the user's xTool devices: the list of the X1 and the C1, each chosen to
// set the drawing up for it, paired by its button or removed. Below it, what the device
// chosen does. The X1: its photo of the bed under the drawing as one step, and the test
// cross that aligns its camera. The C1: its last scan of the mat.
const laserSheet = document.querySelector("#laser-sheet") as HTMLDialogElement;
const laserForm = document.querySelector("#laser-form") as HTMLFormElement;
let laserState: LaserSheetState | null = null;
/** The calls of a device, by default of the one chosen. */
function deviceCalls(device: SheetDevice = laserState?.device ?? "x1") {
  return device === "c1"
    ? window.app.cutter
    : device === "o1"
      ? window.app.printer
      : window.app.laser;
}
/** The status of each device, as the main process says it now. */
async function deviceStatuses(): Promise<DeviceStatuses> {
  const [x1, c1, o1] = await Promise.all([
    window.app.laser.status(),
    window.app.cutter.status(),
    window.app.printer.status(),
  ]);
  livePaired = x1.paired;
  if (!livePaired) {
    liveOnCanvas = false;
    liveInSheet = false;
  }
  syncLive();
  return { x1, c1, o1 };
}
/** The modules that run the layers of the drawing where they name none, as those of the settings work on it. */
function modulesHere() {
  return modulesOn(current?.artboard, modulesOf(settings));
}
/** The machine whose working area the artboard of the document is. */
function documentMachine(): string | undefined {
  return current
    ? machineOf(current.artboard, settings.machines)?.id
    : undefined;
}
/**
 * The button of the title bar names the device that the drawing is set up for, or the
 * devices of its steps, as "O1 → X1", whose bar shows above the canvas.
 */
function showDeviceButton() {
  const name = document.querySelector(".device-button-name");
  if (name) {
    name.textContent =
      (current && stepsDeviceText(current)) ??
      deviceButtonText(documentMachine(), locale);
  }
  showSteps();
}
const laserRedraw = new PanelRedraw();
/** What the sheet shows: a device, or the pairing of one. */
let laserShows = "";
/**
 * Shows the sheet of the devices again, with changes. What is typed into it meanwhile,
 * such as an address while the search still runs, stays, and so does the focus.
 */
function showLaser(changes: Partial<LaserSheetState> = {}) {
  if (!laserState) {
    return;
  }
  // The picker shows the drawing's material, as the layers panel does, and the
  // thickness follows it where it changed.
  const chosen = current
    ? chosenMaterial(current, library.materials, locale)
    : null;
  laserState = followedMaterial(
    { ...laserState, ...laserFields(), ...changes },
    chosen?.id ?? null,
    library.materials,
  );
  const plates = current ? platesOf(current) : 1;
  const live = liveSheet();
  const html = laserSheetHtml(
    // The holders that no area keeps free yet, whose button keeps them free; the live
    // picture where it is open.
    {
      ...laserState,
      openHolders: current ? freeHolders(current).length : 0,
      live,
      marks: deviceMarks,
    },
    current?.bed,
    locale,
    documentMachine(),
    current && plates > 1
      ? {
          at: plateShown,
          of: plates,
          what: plateWhat(
            plateSummaries(current)[plateShown] as PlateSummary,
            locale,
          ),
          name: plateNameOf(current, plateShown),
          ...(current.bed?.photo ? { bed: bedPlate(current) } : {}),
        }
      : undefined,
    library.materials,
    chosen,
    bedView,
    current ? markGroups(current).length > 0 : false,
  );
  const shows = laserState.adding ? "adding" : laserState.device;
  drawPanel(laserRedraw, laserForm, shows === laserShows, () => {
    laserForm.innerHTML = html;
  });
  laserShows = shows;
  livePanelShown = live ? livePanelHtml(live, locale) : "";
  mountLivePicture();
  tellTest(laserState);
}
async function openLaserSheet() {
  const statuses = await deviceStatuses();
  // Opened anew, it starts without what was typed the last time.
  laserForm.innerHTML = "";
  laserState = {
    ...laserSheetState(
      statuses,
      current ? documentMaterial(current) : null,
      // A project on several devices opens on the device of its next step.
      openingDevice(
        (current && nextSheetDevice(current)) ?? documentMachine(),
        statuses,
        laserState?.device,
      ),
      library.materials,
    ),
  };
  showLaser();
  if (!laserSheet.open) {
    laserSheet.showModal();
  }
  if (laserState.adding) {
    void searchDevices();
  }
}
/** What the fields of the sheet say now, kept when it draws again. */
function laserFields(): Partial<LaserSheetState> {
  const values: Record<string, string> = {};
  for (const field of laserForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input:not([type=checkbox]), select")) {
    values[field.name] = field.value;
  }
  return sheetFields(values);
}
/** Runs a call of a device while the sheet says what it does, and shows its answer. */
async function laserCall<T>(
  doing: MessageKey,
  call: () => Promise<LaserAnswer<T>>,
  done: (value: T) => string,
  values: Record<string, string> = {},
  device: SheetDevice = laserState?.device ?? "x1",
): Promise<T | null> {
  if (!laserState) {
    return null;
  }
  showLaser({
    ...laserFields(),
    busy: true,
    message: text(doing, values),
    failed: false,
  });
  let answer: LaserAnswer<T>;
  try {
    answer = await call();
  } catch (error) {
    // The sheet says what failed, and its buttons work again.
    keepProblem(error);
    showLaser({ busy: false, message: plainReason(error), failed: true });
    return null;
  }
  if (laserState) {
    laserState = { ...laserState, busy: false };
  }
  const statuses = await deviceStatuses();
  showLaser(
    answer.ok
      ? { statuses, message: done(answer.value), failed: false }
      : {
          statuses,
          message: laserProblemText(answer, locale, device),
          failed: true,
        },
  );
  return answer.ok ? answer.value : null;
}
/**
 * A series on the O1's board from its sheet, with the newest scan and the selection:
 * the design onto the blanks, the prints onto the parts that the X1 cut, a jig made
 * from the outline selected or the blank scanned, or the design into the jig. The
 * sheet gives way to the canvas while the prints glide into place, then says what
 * came of it.
 */
async function seriesAction(
  action: "board-blanks" | "board-parts" | "board-jig" | "board-jig-fill",
) {
  const ids = current ? stillThere(current, selection) : [];
  const { printer } = window.app;
  if (action === "board-blanks") {
    await laserCall(
      "laser.o1Blanking",
      () => printer.blanks(ids),
      (placed) => blanksText(placed, locale),
    );
  } else if (action === "board-parts") {
    await laserCall(
      "laser.o1Parting",
      () => printer.parts(),
      (printed) => partsText(printed, locale),
    );
  } else if (action === "board-jig") {
    await laserCall(
      "laser.o1Jigging",
      () => printer.jig(ids),
      (made) => jigText(made, locale),
    );
  } else {
    await laserCall(
      "laser.o1JigFilling",
      () => printer.jigFill(ids),
      (filled) => jigFillText(filled, locale),
    );
  }
  // The sheet, out of the way while the prints glided, says what came of them.
  sheetAgain();
}
/**
 * The sheet again, where it gave way to the canvas, as for the photos and the prints that
 * landed there or a click on it; not where the guide of the tests runs the command, whose
 * panel says what came of it.
 */
function sheetAgain() {
  if (sheetAfterMosaic && laserState && !laserSheet.open && !testRuns) {
    laserSheet.showModal();
  }
  sheetAfterMosaic = false;
}
/** Both devices searched for in the network, and at the address typed. */
async function searchDevices() {
  const address = laserFields().address?.trim();
  const addresses = address ? [address] : [];
  // The devices paired already don't show again among those to pair.
  let pairedOnly = false;
  const found = await laserCall(
    "laser.searching",
    async () => {
      const answer = foundDevices(
        await Promise.all([
          window.app.laser.discover(addresses),
          window.app.cutter.discover(addresses),
          window.app.printer.discover(addresses),
        ]),
      );
      if (!(answer.ok && laserState)) {
        return answer;
      }
      const fresh = unpaired(answer.value, laserState.statuses);
      pairedOnly = fresh.length === 0 && answer.value.length > 0;
      return { ok: true as const, value: fresh };
    },
    (devices) =>
      devices.length > 0
        ? ""
        : text(pairedOnly ? "laser.allPaired" : "laser.noneFoundAny"),
  );
  if (found) {
    showLaser({ found });
  }
}
/** Sets the drawing up for a device, as one step, and shows what it does. */
function useDevice(device: SheetDevice) {
  // The plate shown is made on the device; the first, the whole drawing.
  const edit = current ? plateDeviceEdit(current, plateShown, device) : null;
  if (edit) {
    // The view shows all of the new artboard.
    void commit(edit).then(fitArtboard);
  }
  showLaser({ device, adding: false, message: "", failed: false });
}
/** Pairs a device by its button; once paired, the drawing is set up for it. */
async function pairDevice(found: FoundLaser, device: SheetDevice) {
  const status = await laserCall(
    "laser.pressButton",
    () => deviceCalls(device).pair(found),
    (paired) =>
      text("laser.paired", {
        name: paired.name ?? found.name,
        ip: paired.ip ?? found.ip,
      }),
    { device: DEVICE_NAMES[device] },
    device,
  );
  if (status && laserState) {
    const { message } = laserState;
    useDevice(device);
    showLaser({ message, found: [] });
  }
}
window.app.onLaserButton(() =>
  showLaser({ message: text("laser.pressButton", { device: "X1" }) }),
);
window.app.onCutterButton(() =>
  showLaser({ message: text("laser.pressButton", { device: "C1" }) }),
);
window.app.onPrinterButton(() =>
  showLaser({ message: text("laser.pressButton", { device: "O1" }) }),
);
// The live video of the X1, one camera at a time, under the drawing and in the sheet:
// a worker decodes it and draws it, the units coming from the main process on a port
// of their own. It runs only while something shows it: the canvas or the sheet open,
// the window visible, someone at it within the last 10 minutes.
let liveWorker: Worker | null = null;
/** Whether the worker holds a port of the units, and what the page asked for last. */
let livePort = false;
let liveAsked = "";
let livePaired = false;
/** Whether a phone that plays no video wants still pictures, which the worker makes. */
let liveFrames = false;
/** Whether the window is shown, not minimised or hidden, which the page itself doesn't hear. */
let windowShown = true;
/** When the user last moved the pointer or pressed a key, for the live video to stop after a while. */
let liveInput = performance.now();
/** The stills of the cameras, each of its last live pictures. */
let liveStills: LiveStills = { far: null, near: null };
/** The picture of the sheet, which moves into each new drawing of the sheet. */
const livePicture = document.createElement("canvas");
livePicture.width = 640;
livePicture.height = 360;
let livePanelShown = "";
const liveBar = document.querySelector("#live-bar") as HTMLElement;
let liveBarShown = "";
const liveButton = document.querySelector("#toggle-live") as HTMLButtonElement;
/**
 * The frame of the sheet's picture, which moves into each new drawing of the sheet with
 * it: the wheel, a pinch, a drag and the buttons in its corner zoom and move the
 * picture by a transform of its own, and full screen shows the frame over the whole
 * screen, out of the sheet's form, which draws itself anew meanwhile, until Esc or the
 * button ends it. The zoom stays as it is on entering and leaving full screen.
 */
const liveViewer = document.createElement("div");
liveViewer.className = "live-frame";
liveViewer.tabIndex = 0;
liveViewer.innerHTML =
  '<div class="live-zoom"></div><div class="live-frame-note"></div><div class="live-zoom-tools" role="group"></div>';
(liveViewer.firstElementChild as HTMLElement).append(livePicture);
/** What the frame shows: its buttons, in the language and the state they are in, and its note. */
let liveToolsShown = "";
let liveNoteShown = "";
/** Whether the worker draws the sheet's picture as large as the camera's own. */
let liveSharp = false;
/** Whether the frame is on its way to full screen, so that the sheet doesn't take it back meanwhile. */
let liveLifting = false;
const liveFull = () => document.fullscreenElement === liveViewer;
const liveZoom = zoomable(
  liveViewer,
  liveViewer.firstElementChild as HTMLElement,
  {
    picture: () =>
      liveStats.camera === "near"
        ? { width: liveStats.height, height: liveStats.width }
        : liveStats,
    // The picture lies in the middle of its 16:9, which lies in the middle of the frame.
    frame: (size, picture) => ({
      size,
      content: containBox(
        picture,
        containBox(PICTURE, { x: 0, y: 0, ...size }),
      ),
    }),
    changed: () => showLiveFrame(),
  },
);

/** The worker of the live video, made at the first video, with the canvases it draws on. */
function liveWorkerOf(): Worker {
  if (!liveWorker) {
    const worker = new Worker("live.js");
    const post = (message: LiveMessage, transfer: Transferable[] = []) =>
      worker.postMessage(message, transfer);
    const bed = liveLayer.transferControlToOffscreen();
    const picture = livePicture.transferControlToOffscreen();
    post({ kind: "bed", canvas: bed }, [bed]);
    post({ kind: "picture", canvas: picture }, [picture]);
    post({ kind: "sharp", on: liveSharp });
    post({ kind: "place", place: liveStatus.place ?? null });
    worker.onmessage = (event: MessageEvent<LiveAnswer>) =>
      liveAnswered(event.data);
    liveWorker = worker;
  }
  return liveWorker;
}
function postLive(message: LiveMessage, transfer: Transferable[] = []) {
  liveWorker?.postMessage(message, transfer);
}

/** What the worker says: how the pictures come, which the layer shows, and the stills. */
function liveAnswered(answer: LiveAnswer) {
  if (answer.kind === "report") {
    liveStats = answer.stats;
    liveUnsupported = answer.unsupported;
  } else if (answer.kind === "drawn") {
    liveDrawn = answer.camera;
    liveRedraw();
  } else {
    liveStills = { ...liveStills, [answer.camera]: answer.src };
  }
  showLiveControls();
}

/** The live picture of the sheet, while it is open. */
function liveSheet(): SheetLive | null {
  return liveInSheet
    ? {
        status: liveStatus,
        stats: liveStats,
        camera: liveCamera,
        stills: liveStills,
        unsupported: liveUnsupported,
      }
    : null;
}

/** Puts the picture of the sheet into its place in the sheet, with its pictures a second. */
function mountLivePicture() {
  const slot = laserForm.querySelector(".live-slot");
  if (liveLifting || liveFull()) {
    // Over the whole screen it stays, until the sheet no longer shows the video.
    if (!slot) {
      void document.exitFullscreen().catch(() => undefined);
    }
  } else if (!slot) {
    liveViewer.remove();
  } else if (liveViewer.parentElement !== slot) {
    slot.append(liveViewer);
  }
  const live = liveSheet();
  if (live) {
    const note = livePictureNote(live, locale);
    liveViewer.classList.toggle("showing", note.showing);
    if (note.html !== liveNoteShown) {
      liveNoteShown = note.html;
      (liveViewer.children[1] as HTMLElement).innerHTML = note.html;
    }
    liveZoom.refresh();
  }
  showLiveFrame();
  for (const fps of laserSheet.querySelectorAll(".live-fps")) {
    fps.textContent = ` ${fpsText(liveStats, locale)}`;
  }
}

/** The buttons of the frame, the factor of its zoom, and the picture drawn large while it is zoomed or over the screen. */
function showLiveFrame() {
  const full = liveFull();
  const zoom = liveZoom.zoom();
  const tools = `${locale} ${full}`;
  if (tools !== liveToolsShown) {
    liveToolsShown = tools;
    const group = liveViewer.children[2] as HTMLElement;
    group.innerHTML = liveZoomToolsHtml(locale, full, zoom);
    group.setAttribute("aria-label", text("live.zoom"));
    liveViewer.setAttribute("aria-label", text("live.zoomHint"));
  }
  (liveViewer.querySelector(".live-level") as HTMLElement).textContent =
    zoomText(zoom, locale);
  const sharp = full || zoomed(zoom);
  if (sharp !== liveSharp) {
    liveSharp = sharp;
    postLive({ kind: "sharp", on: sharp });
  }
}

liveViewer.addEventListener("click", (event) => {
  const act = (event.target as Element).closest<HTMLElement>("[data-zoom]")
    ?.dataset.zoom;
  if (act === "in" || act === "out") {
    liveZoom.step(act === "in" ? 1 : -1);
  } else if (act === "fit") {
    liveZoom.fit();
  } else if (act === "full" && liveFull()) {
    void document.exitFullscreen().catch(() => undefined);
  } else if (act === "full") {
    // Out of the sheet's form, which draws itself anew while the picture fills the screen.
    liveLifting = true;
    laserSheet.append(liveViewer);
    void liveViewer
      .requestFullscreen()
      .then(() => liveViewer.focus({ preventScroll: true }))
      .catch(() => undefined)
      .finally(() => {
        liveLifting = false;
        mountLivePicture();
      });
  }
});
// Back from full screen, by Esc or the button, the frame goes back into the sheet.
document.addEventListener("fullscreenchange", () => mountLivePicture());
// Esc ends the full screen of the picture, not the sheet under it: the window's full
// screen leaves Esc to the page.
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && liveFull()) {
    event.preventDefault();
    void document.exitFullscreen().catch(() => undefined);
  }
});
laserSheet.addEventListener("cancel", (event) => {
  if (liveFull()) {
    event.preventDefault();
  }
});

/** The status bar's button, the bar of the canvas and the sheet's picture, as the video stands. */
function showLiveControls() {
  liveButton.hidden = !livePaired;
  liveButton.setAttribute("aria-pressed", String(liveOnCanvas));
  liveBar.hidden = !liveOnCanvas;
  // For the tests: how the video stands, and what the canvas shows of it.
  liveBar.dataset.state = liveStatus.state;
  liveBar.dataset.camera = liveCamera;
  liveBar.dataset.frames = String(liveStats.frames);
  liveBar.dataset.fps = String(liveStats.fps);
  liveBar.dataset.drawn = liveDrawn ?? "";
  if (liveOnCanvas) {
    const html = liveBarHtml(
      liveStatus,
      liveStats,
      liveCamera,
      locale,
      liveUnsupported,
    );
    if (html !== liveBarShown) {
      liveBarShown = html;
      liveBar.innerHTML = html;
    }
  }
  const live = liveSheet();
  const panel = laserForm.querySelector(".laser-live");
  if (live && panel && laserSheet.open) {
    const html = livePanelHtml(live, locale);
    if (html !== livePanelShown) {
      livePanelShown = html;
      panel.outerHTML = html;
    }
    mountLivePicture();
  }
}

/**
 * Asks the main process for the video that something shows now, or for none: only
 * where it changed, or once more where the user tries again.
 */
function syncLive(again = false) {
  const camera = liveWanted({
    paired: livePaired,
    visible: document.visibilityState === "visible" && windowShown,
    canvas: liveOnCanvas,
    sheet: liveInSheet && laserSheet.open,
    camera: liveCamera,
  });
  if (camera || liveFrames) {
    liveWorkerOf();
  }
  // What shows the video, so that the worker draws only there, and makes still
  // pictures for a phone.
  postLive({
    kind: "shows",
    shows: { bed: liveOnCanvas, picture: liveInSheet ? liveCamera : null },
  });
  postLive({ kind: "frames", on: liveFrames });
  showLiveControls();
  const thickness = liveThickness(
    laserState?.thickness,
    current
      ? materialOf(documentMaterial(current) ?? "", library.materials)
          ?.thickness
      : undefined,
  );
  const asked = camera ? `${camera} ${thickness}` : liveFrames ? "frames" : "";
  if (asked === liveAsked && !again) {
    return;
  }
  liveAsked = asked;
  if (camera || liveFrames) {
    // Without a camera of its own, the window keeps the port for the phone's pictures.
    const port = !livePort;
    livePort = true;
    void window.app.laser.live(camera, thickness, {
      again,
      port,
      frames: liveFrames,
    });
  } else {
    // The main process closes the port; a later video comes with a new one.
    livePort = false;
    void window.app.laser.live(null, 0);
    postLive({ kind: "reset" });
  }
}

// The port of the units comes as a message of this window, from the preload script.
window.addEventListener("message", (event) => {
  const data = event.data as { promptline?: unknown } | null;
  const port = event.ports[0];
  if (
    event.source === window &&
    data?.promptline === "laser-live-port" &&
    port
  ) {
    liveWorkerOf();
    postLive({ kind: "port", port }, [port]);
  }
});
window.app.onLiveState((status) => {
  const moved =
    JSON.stringify(status.place ?? null) !==
    JSON.stringify(liveStatus.place ?? null);
  liveStatus = status;
  if (moved) {
    postLive({ kind: "place", place: status.place ?? null });
  }
  // The camera is everyone's: where a phone chose the other one, the window shows it too.
  if (status.camera && status.camera !== liveCamera) {
    liveCamera = status.camera;
    syncLive();
    if (laserSheet.open && liveInSheet) {
      showLaser();
    }
  }
  showLiveControls();
  liveRedraw();
});
// A phone that plays no video asks for still pictures, which the worker makes.
window.app.onLiveFrames((on) => {
  liveFrames = on;
  syncLive();
});
// The chat switches the live view of the canvas on or off.
window.app.onLiveView((request) => {
  liveCamera = request.camera;
  liveOnCanvas = request.on;
  if (request.on) {
    livePaired = true;
    liveInput = performance.now();
  }
  syncLive();
  liveRedraw();
});
liveButton.addEventListener("click", () => {
  liveOnCanvas = !liveOnCanvas;
  liveInput = performance.now();
  syncLive();
  liveRedraw();
});
liveBar.addEventListener("click", (event) => {
  const action = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-live]",
  )?.dataset.live;
  if (action === "again") {
    syncLive(true);
    return;
  }
  if (action === "stop") {
    liveOnCanvas = false;
  } else if (action?.startsWith("camera:")) {
    liveCamera = action.slice(7) as BedCamera;
  } else {
    return;
  }
  syncLive();
  if (laserSheet.open) {
    showLaser();
  }
  liveRedraw();
});
laserSheet.addEventListener("close", () => {
  liveInSheet = false;
  if (liveFull()) {
    void document.exitFullscreen().catch(() => undefined);
  }
  syncLive();
});
// Hidden or minimised, the window shows no video, and the X1 sends none.
document.addEventListener("visibilitychange", () => syncLive());
window.app.onWindowShown((shown) => {
  windowShown = shown;
  syncLive();
});
for (const type of ["pointerdown", "pointermove", "keydown", "wheel"]) {
  addEventListener(
    type,
    () => {
      liveInput = performance.now();
    },
    { capture: true, passive: true },
  );
}
// Nobody at it for 10 minutes: the live video stops by itself.
setInterval(() => {
  if ((liveOnCanvas || liveInSheet) && liveIdle(liveInput, performance.now())) {
    liveOnCanvas = false;
    liveInSheet = false;
    syncLive();
    if (laserSheet.open) {
      showLaser();
    }
    liveRedraw();
  }
}, 15_000);
void window.app.laser.status().then((status) => {
  livePaired = status.paired;
  showLiveControls();
});

/**
 * A scan that the O1 or the C1 runs shows on the canvas, step by step, whether the
 * window's button or the chat started it, until it ends.
 */
function showScanLook(device: ScanDevice, progress: ScanProgress | null) {
  let bar = document.querySelector<HTMLElement>("#scan-look");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "scan-look";
    bar.setAttribute("role", "status");
    bar.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="title"></span><progress max="1"></progress>`;
    canvas.parentElement?.append(bar);
  }
  bar.hidden = progress === null;
  if (progress) {
    (bar.querySelector(".title") as HTMLElement).textContent = scanProgressText(
      progress,
      locale,
      device,
    );
    (bar.querySelector("progress") as HTMLProgressElement).value =
      progress.done / Math.max(1, progress.of);
  }
}
// A scan says each step on the canvas, and in the sheet where it waits for it.
window.app.onScanProgress((device, progress) => {
  showScanLook(device, progress);
  if (progress && laserState?.busy) {
    showLaser({ message: scanProgressText(progress, locale, device) });
  }
});
// The detail photo says how far it is after each photo, while it runs.
window.app.onMosaicProgress((done, of) => {
  if (laserState?.busy) {
    showLaser({
      mosaic: { done, of },
      message: text("laser.mosaicProgress", { done, of }),
    });
  }
});
laserForm.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (field.name === "material") {
    // The material chosen is the drawing's, as in the layers panel, as one step; the
    // sheet draws itself again once the document changed, the thickness following.
    // A choice that changes nothing goes back to the drawing's material.
    const said = chooseMaterial(field.value);
    if (said && laserState) {
      laserState = { ...laserState, message: said, failed: false };
    } else {
      showLaser(laserFields());
    }
    return;
  }
  // What Cut around print takes for print, which the sheet keeps while it is open.
  if (field.name === "printLight" || field.name === "printBurns") {
    if (laserState) {
      laserState = {
        ...laserState,
        [field.name]: (field as HTMLInputElement).checked,
      };
    }
    return;
  }
  // The boxes that show the photo and what was found on it are the toggles of the
  // status bar; the one that keeps the photo is a step of the drawing.
  if (field.name === "shown" || field.name === "found") {
    showBed({
      [field.name === "shown" ? "photo" : "found"]: (field as HTMLInputElement)
        .checked,
    });
    return;
  }
  const bed = bedToggled(
    current?.bed,
    field.name,
    (field as HTMLInputElement).checked,
  );
  if (bed) {
    void commit({
      label: "Change the bed photo",
      operations: [{ type: "set-bed", bed }],
    });
  }
});
// Enter in the address searches there, as its button does; in the thickness it takes the
// value. The browser would close the sheet, as its form has one field to type into.
laserForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (laserState?.adding && !laserState.busy) {
    runLaser("search");
  }
});
laserForm.addEventListener("click", (event) => {
  const action = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-laser]",
  )?.dataset.laser;
  if (action && laserState) {
    runLaser(action);
  }
});
/**
 * Runs what a button of the sheet of the devices does, by its data-laser, for the sheet
 * itself and for a step of the guided test of the devices.
 */
function runLaser(action: string) {
  if (!laserState) {
    return;
  }
  if (action === "close") {
    laserSheet.close();
  } else if (action === "test") {
    laserSheet.close();
    void actInTests({ do: "list" });
  } else if (action === "device-offset") {
    laserSheet.close();
    openOffsetSheet();
  } else if (action === "remove-photo") {
    void removePhoto();
  } else if (action === "live") {
    // The live picture opens under its button, or closes again.
    liveInSheet = !liveInSheet;
    liveInput = performance.now();
    syncLive();
    showLaser(laserFields());
  } else if (action.startsWith("camera:")) {
    // One camera at a time: the other's still makes it live, as the toggle does.
    liveCamera = action.slice(7) as BedCamera;
    liveInput = performance.now();
    syncLive();
    showLaser({ ...laserFields(), camera: liveCamera });
  } else if (action === "live-again") {
    syncLive(true);
  } else if (action.startsWith("help:")) {
    // The "?" of an action shows its explanation under it, or hides it again.
    laserState = helpToggled(
      { ...laserState, ...laserFields() },
      action.slice(5),
    );
    showLaser();
  } else if (action === "cancel-mosaic") {
    // The photo of the moment ends first, then the head goes home.
    void window.app.laser.cancelMosaic();
    showLaser({ message: text("laser.mosaicCancelling") });
  } else if (action.startsWith("use:")) {
    useDevice(action.slice(4) as SheetDevice);
  } else if (action.startsWith("forget:")) {
    const device = action.slice(7) as SheetDevice;
    void deviceCalls(device)
      .forget()
      .then(deviceStatuses)
      .then((statuses) =>
        showLaser({ statuses, found: [], message: "", failed: false }),
      );
  } else if (action === "add") {
    showLaser({ adding: true, found: [], message: "", failed: false });
    void searchDevices();
  } else if (action === "back") {
    showLaser({ adding: false, message: "", failed: false });
  } else if (action === "scan") {
    // The scan fetched: the view shows all of the mat.
    void laserCall(
      "laser.scanning",
      () => window.app.cutter.scan(),
      (scanned) => scannedText(scanned, locale),
    ).then((scanned) => {
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "cut-scan") {
    // The scan with its cut lines: the view shows all of the mat.
    void laserCall(
      "laser.cutting",
      () => window.app.cutter.cut(),
      (cut) => cutText(cut, locale),
    ).then((cut) => {
      if (cut) {
        fitArtboard();
      }
    });
  } else if (action === "align-marks") {
    // The cut lines onto the print of the O1 by its marks, on the X1 or the C1 of the
    // plate shown: the main process asks before the head moves, and the canvas shows
    // each stage; the marks of the design selected, else of the one that the photo shows.
    // The X1's photos lie for the thickness of the field; the C1's scan needs none.
    const thickness =
      laserState?.device === "x1"
        ? readThickness(laserFields().thickness ?? "", locale)
        : 0;
    if (typeof thickness === "string") {
      showLaser({ ...laserFields(), message: thickness, failed: true });
      return;
    }
    void laserCall(
      "laser.aligningMarks",
      () => window.app.laser.alignMarks(thickness, selection),
      (aligned) => aligned.message,
    );
  } else if (action === "cut-print") {
    // The cut lines around the print on the photo of the X1's bed under the drawing.
    void laserCall(
      "laser.cuttingPrint",
      () =>
        window.app.laser.cutPrint({
          light: laserState?.printLight === true,
          burns: laserState?.printBurns === true,
        }),
      (cut) => cutText(cut, locale, "x1"),
    );
  } else if (action === "board-cut") {
    // The scan of the O1's board with its cut lines: the view shows all of the board.
    void laserCall(
      "laser.cutting",
      () => window.app.printer.cut(),
      (cut) => cutText(cut, locale, "o1"),
    ).then((cut) => {
      if (cut) {
        fitArtboard();
      }
    });
  } else if (
    action === "board-blanks" ||
    action === "board-parts" ||
    action === "board-jig" ||
    action === "board-jig-fill"
  ) {
    void seriesAction(action);
  } else if (action === "board-start-scan") {
    // The O1 scans its board once the user agreed: the view shows all of the board.
    void laserCall(
      "laser.startScanning",
      () => window.app.printer.startScan(),
      (scanned) =>
        scanned
          ? boardScannedText(scanned, locale)
          : text("laser.scanDeclined"),
      { device: DEVICE_NAMES.o1 },
    ).then((scanned) => {
      sheetAgain();
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "start-scan") {
    // The C1 scans its mat once the user agreed: the view shows all of the mat.
    void laserCall(
      "laser.startScanning",
      () => window.app.cutter.startScan(),
      (scanned) =>
        scanned ? scannedText(scanned, locale) : text("laser.scanDeclined"),
      { device: DEVICE_NAMES.c1 },
    ).then((scanned) => {
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "board-trace") {
    // The next click on a blank on the scan under the drawing traces it exactly; the
    // sheet gives way to the canvas until then.
    laserSheet.close();
    endPick();
    endBedPick();
    tracePicking = true;
    showPickHint(text("laser.o1TraceClick"));
  } else if (action === "board-scan") {
    // The scan of the O1's board from xTool Studio: the view shows all of the board.
    void laserCall(
      "laser.scanning",
      () => window.app.printer.scan(),
      (scanned) => boardScannedText(scanned, locale),
    ).then((scanned) => {
      sheetAgain();
      if (scanned) {
        fitArtboard();
      }
    });
  } else if (action === "board") {
    // The board that lies in the O1 becomes the artboard, as one step.
    void laserCall(
      "laser.o1Boarding",
      () => window.app.printer.board(),
      (board) => boardText(board, locale),
    ).then((board) => {
      const edit = board && current ? boardEdit(current, board) : null;
      if (edit) {
        void commit(edit).then(fitArtboard);
      }
    });
  } else if (action === "free") {
    // What of the sheet is still free: the canvas shows the zone that nesting fills.
    void laserCall(
      "laser.freeing",
      () => window.app.cutter.free(),
      (freed) => freedText(freed, locale),
    );
  } else if (action === "search") {
    void searchDevices();
  } else if (action.startsWith("pair:")) {
    const found = laserState.found[Number(action.slice(5))];
    if (found) {
      void pairDevice(found, deviceOf(found));
    }
  } else if (action === "pair-address") {
    // A C1 or an O1 confirms itself at the address; otherwise it is an X1, as before.
    const ip = laserFields().address?.trim() ?? "";
    if (!ip) {
      // Without an address, the field asks for one.
      laserForm.querySelector<HTMLInputElement>('[name="address"]')?.focus();
      return;
    }
    void laserCall(
      "laser.searching",
      async () =>
        foundDevices(
          await Promise.all([
            window.app.cutter.discover([ip]),
            window.app.printer.discover([ip]),
          ]),
        ),
      () => "",
      {},
      "c1",
    ).then((found) => {
      const confirmed = found?.[0];
      void pairDevice(
        confirmed ?? {
          ip,
          name: "xTool X1",
          serial: "",
          firmware: "",
          code: "",
        },
        confirmed ? deviceOf(confirmed) : "x1",
      );
    });
  } else if (action === "measure" || action === "measure-points") {
    // The sheet gives way to the canvas, where a click says where the red dot measures,
    // or clicks say where it measures several points; the start page of an empty tab,
    // which would hide the material, goes aside.
    laserState = { ...laserState, ...laserFields() };
    laserSheet.close();
    leaveStart();
    endPick();
    endBedPick();
    measurePicking = true;
    measurePoints = action === "measure-points" ? [] : null;
    canvas.dataset.measuring = "true";
    showMeasureHint();
  } else if (action === "keep-holders") {
    // The holders of the photo kept free, as one step that undo takes back.
    void keepHolders().then((count) =>
      showLaser({
        message: text("laser.holdersDone", { count }),
        failed: false,
      }),
    );
  } else if (action === "forget-height") {
    // The photos lie for the thickness again, as one step that undo takes back.
    if (current?.bed?.heights) {
      void commit({
        label: "Forget the measured height",
        operations: [{ type: "set-bed", bed: forgottenHeights(current.bed) }],
      });
    }
  } else if (action === "take") {
    // The material that the photo suggests, taken as one step for the layers.
    if (current) {
      const taken = takenSuggestion(
        { ...laserState, ...laserFields() },
        current,
        locale,
        library.materials,
        modulesHere(),
      );
      showLaser(taken.changes);
      if (taken.edit) {
        void commit(taken.edit);
      }
    }
  } else if (action === "cross") {
    if (current) {
      const made = testCrossEdit(current);
      selection = [made.id];
      void commit(made);
    }
  } else if (action === "bed-here") {
    // The photo of the bed, and what the camera found on it, under the plate shown.
    if (current?.bed) {
      void commit({
        label: `Move the bed photo to plate ${plateShown + 1}`,
        operations: [
          { type: "set-bed", bed: bedOnPlate(current.bed, plateShown) },
        ],
      }).then(() => showLaser());
    }
  } else if (action === "plate-open" || action === "plate-next") {
    // The plates one after the other: the one shown, or the next, into xTool Studio,
    // with a laser paired or none, as no field of the sheet counts for it.
    if (current) {
      if (action === "plate-next") {
        showPlate(plateShown + 1);
      }
      void window.app
        .plate(plateShown)
        .then(() => window.app.project("open-in-xtool"));
      showLaser();
    }
  } else {
    const thickness = readThickness(laserFields().thickness ?? "", locale);
    if (typeof thickness === "string") {
      showLaser({ ...laserFields(), message: thickness, failed: true });
    } else if (action === "capture") {
      // A photo taken: the view shows all of the bed.
      void laserCall(
        "laser.capturing",
        () =>
          window.app.laser.capture(laserFields().camera ?? "far", thickness),
        (shot) => shotText(shot, locale),
      ).then((shot) => {
        if (shot) {
          // The photo is the work now, which the start page would hide; its largest
          // piece suggests its material.
          leaveStart();
          fitArtboard();
          showLaser({ suggestion: shot.material ?? null });
        }
      });
    } else if (action === "capture-measured") {
      // The photo and the height in one go: the main process asks before the head
      // moves; where nothing is measured, the photo stays, straight for the height
      // measured last or else for the field's thickness. The red dot aims at the
      // middle of the design on the plate shown, where it lies on the material.
      const aim = current ? plateMiddle(current, plateShown) : null;
      void laserCall(
        "laser.capturingMeasured",
        () => window.app.laser.captureMeasured(thickness, aim),
        (shot) => measuredShotText(shot, locale),
      ).then((shot) => {
        if (shot) {
          leaveStart();
          fitArtboard();
          showLaser(measuredShotChanges(shot));
        }
      });
    } else if (action === "on-material") {
      // In one go: the photo and the height, then the design onto the middle of the
      // largest piece, at its own size, then into xTool Studio where it lies wholly on it.
      // The design of the plate shown, which the new photo lies under.
      const design = current
        ? materialDesign(current, stillThere(current, selection), plateShown)
        : [];
      if (design.length === 0) {
        showLaser({
          ...laserFields(),
          message: text("laser.onMaterialNothing"),
          failed: true,
        });
        return;
      }
      const tab = currentTab;
      void laserCall(
        "laser.capturingMeasured",
        () => window.app.laser.captureMeasured(thickness),
        (shot) => measuredShotText(shot, locale),
      ).then(async (shot) => {
        // The design is of the drawing that it began in, not of a tab chosen since.
        if (!shot || !current || currentTab !== tab) {
          return;
        }
        leaveStart();
        let laid: OnMaterial;
        try {
          laid = onMaterialEdit(current, design);
        } catch {
          // No piece on the bed, or a design that draws nothing.
          fitArtboard();
          showLaser({
            ...measuredShotChanges(shot),
            message: `${measuredShotText(shot, locale)} ${text(
              bedPieces(current.bed?.zone).length === 0
                ? "laser.onMaterialNoPiece"
                : "laser.onMaterialNothing",
            )}`,
            failed: true,
          });
          return;
        }
        selection = design;
        const placed = await commit(laid);
        fitArtboard();
        if (!placed) {
          // Not on the material, it doesn't go to the laser either.
          showLaser({
            ...measuredShotChanges(shot),
            message: `${measuredShotText(shot, locale)} ${text("laser.onMaterialRefused")}`,
            failed: true,
          });
          return;
        }
        showLaser({
          ...measuredShotChanges(shot),
          message: `${measuredShotText(shot, locale)} ${text(
            laid.fits ? "laser.onMaterialDone" : "laser.onMaterialTooLarge",
          )}`,
          failed: !laid.fits,
        });
        if (laid.fits) {
          // The material that the camera found is that of the plate under its photo.
          plateShown = bedPlate(current);
          void window.app
            .plate(plateShown)
            .then(() => window.app.project("open-in-xtool"));
        }
      });
    } else if (action === "capture-mosaic") {
      // The detail photo of the selection, else of the largest piece, else of the whole
      // bed: the main process asks before the head moves, and it says how far it is.
      const area = current
        ? mosaicRequest(
            onPlateShown(frameIn(current)),
            current.bed?.zone,
            locale,
          )
        : null;
      if (typeof area === "string") {
        showLaser({ ...laserFields(), message: area, failed: true });
        return;
      }
      void laserCall(
        "laser.mosaicStarting",
        () => window.app.laser.captureMosaic(thickness, area),
        (shot) => mosaicText(shot, locale),
      ).then((shot) => {
        if (shot?.result === "taken") {
          leaveStart();
          fitArtboard();
        }
        // The sheet, out of the way while the photos landed, says what came of them.
        sheetAgain();
        showLaser(shot ? mosaicChanges(shot) : { mosaic: null });
      });
    } else if (action === "align") {
      void laserCall(
        "laser.aligning",
        () => window.app.laser.align(thickness),
        (aligned) => alignedText(aligned, locale),
      );
    }
  }
}
// Whether the next click on the canvas says where the red dot of the X1 measures, as
// in xTool Studio: the head moves there, measures and moves back.
let measurePicking = false;
// The points clicked so far where the red dot measures several, up to MAX_HEIGHTS,
// which the canvas marks; null where one click measures at once.
let measurePoints: Point[] | null = null;
/** What the hint says while the points are chosen, with its button that measures them. */
function showMeasureHint() {
  const points = measurePoints;
  if (points === null) {
    showPickHint(text("laser.measurePick"));
  } else if (points.length === 0) {
    showPickHint(text("laser.measurePickPoints"));
  } else {
    showPickHint(text("laser.measurePickCount", { points: points.length }), {
      label: text("laser.measurePickGo"),
      run: () => measureAt(points),
    });
  }
  repaint();
}
/** Ends the choice of the points; the sheet comes back as it was. */
function endMeasurePick() {
  endBedPick();
  showPickHint(null);
  repaint();
  if (laserState && !laserSheet.open) {
    if (!testRuns) {
      laserSheet.showModal();
    }
    showLaser();
  }
}
/**
 * Measures at the points chosen, as one step of the history: the main process asks
 * before the head moves; null is a measurement declined.
 */
function measureAt(points: readonly Point[]) {
  endMeasurePick();
  let measured: MeasuredHeights | null | undefined;
  void laserCall(
    "laser.measuring",
    () =>
      window.app.laser.measure(
        points.map(([x, y]): Point => {
          const [left, top] = plateShownCorner();
          return [x - left, y - top];
        }),
      ),
    (value) => {
      measured = value;
      return "";
    },
  ).then(() => {
    if (measured !== undefined) {
      showLaser(measuredChanges(measured, locale));
    }
  });
}
canvas.addEventListener(
  "pointerdown",
  (event) => {
    if (!(measurePicking && view && event.button === 0)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const [x, y] = pointIn(event, view);
    const point: Point = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    if (measurePoints === null) {
      measureAt([point]);
      return;
    }
    measurePoints = [...measurePoints, point];
    if (measurePoints.length >= MAX_HEIGHTS) {
      measureAt(measurePoints);
    } else {
      showMeasureHint();
    }
  },
  true,
);
// Escape, or the button of the hint, gives the choice up.
addEventListener("keydown", (event) => {
  // Enter measures the points chosen, as the button of the hint does, unless the
  // keyboard has another button, such as the one that gives it up.
  if (
    event.key === "Enter" &&
    measurePicking &&
    measurePoints?.length &&
    canvasTakes(event, keyFocusAt(event.target))
  ) {
    event.preventDefault();
    measureAt(measurePoints);
    return;
  }
  if (event.key === "Escape" && measurePicking) {
    // The key would close the sheet again that it brings back.
    event.preventDefault();
    endMeasurePick();
  }
});
// The sheet follows the document: a photo taken shows its boxes.
documents.follow(() => {
  if (laserSheet.open) {
    showLaser(laserFields());
  }
});
// The sheet that reports a problem: the report of the last errors, to read, then to
// copy, with the page of a new issue on GitHub, which opens empty.
const problemSheet = document.querySelector(
  "#problem-sheet",
) as HTMLDialogElement;
const problemForm = document.querySelector("#problem-form") as HTMLFormElement;
let problemText = "";
async function openProblemSheet() {
  problemForm.innerHTML = problemSheetHtml(null, locale);
  problemSheet.showModal();
  problemText = await window.app.problemReport();
  problemForm.innerHTML = problemSheetHtml(problemText, locale);
  problemForm.querySelector<HTMLButtonElement>("[data-problem=issue]")?.focus();
}
async function copyProblem() {
  await window.app.copyText(problemText);
  const copied = problemForm.querySelector<HTMLElement>(".problem-copied");
  if (copied) {
    copied.hidden = false;
  }
}
problemForm.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-problem]",
  );
  if (button?.dataset.problem === "close") {
    problemSheet.close();
  } else if (button?.dataset.problem === "copy") {
    void copyProblem();
  }
});
problemForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void copyProblem().then(() => window.app.openIssue());
});

// The sheet of a code: a new one comes where the context menu opened, as a filled
// path on the top open layer, in one step; a code that is there, opened by a double
// click, is drawn again in its place. The sheet shows the code as it engraves, and the
// canvas shows it where it goes.
const codeSheet = document.querySelector("#code-sheet") as HTMLDialogElement;
const codeForm = document.querySelector("#code-form") as HTMLFormElement;
let codeAt: [number, number] = [10, 10];
/** The code that the sheet changes; null for a new one. */
let codeEditing: string | null = null;
/** Opens the sheet for a new code of a kind, or for the code of an object. */
async function openCodeSheet(start: CodeType | string) {
  await sheetsLoaded();
  const object = current?.objects[start];
  const code = object?.kind === "path" ? object.code : undefined;
  codeEditing = code ? start : null;
  codeAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  const values = code
    ? codeValues(code, locale)
    : newCodeValues(start as CodeType, locale);
  codeForm.innerHTML = codeSheetHtml(values, code !== undefined, locale);
  codeSheet.showModal();
  codeForm
    .querySelector<HTMLInputElement>(
      ".setting:not([hidden]) input:not([type='checkbox'])",
    )
    ?.focus();
  showCodePreview();
  showCodeSvg();
}
/** The values of the form, a switch as "on" or nothing. */
function codeFormValues(): CodeValues {
  const values: Record<string, string> = {};
  for (const field of codeForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
          ? "on"
          : ""
        : field.value;
  }
  return values;
}
/** The code of the form and what it draws, or why it draws nothing. */
function codeOfForm(): { code: Code; drawing: CodeDrawing } | string {
  const code = readCodeSheet(codeFormValues(), locale);
  if (typeof code === "string") {
    return code;
  }
  const drawing = codeDrawing(code, font);
  return "why" in drawing
    ? codeRefusal(drawing.why, drawing.check, locale)
    : { code, drawing };
}
/** The code that the sheet makes, with its id, or why it can't. */
function codeMade(): (Edit & { ids: string[] }) | string | null {
  if (!current) {
    return null;
  }
  const layer = topOpenLayer(current);
  if (!layer) {
    return text("icons.locked");
  }
  const made = codeOfForm();
  if (typeof made === "string") {
    return made;
  }
  const editing = codeEditing && current.objects[codeEditing];
  return codeEdit(
    current,
    made.code,
    made.drawing,
    editing
      ? { id: editing.id }
      : {
          layer: layer.id,
          x: codeAt[0],
          y: codeAt[1],
          name: text(`code.name.${made.code.type}` as MessageKey),
        },
  );
}
/** The code in the sheet as it engraves, or nothing where the form makes none. */
function showCodeSvg() {
  const made = codeOfForm();
  const preview = codeForm.querySelector<HTMLElement>(".code-preview");
  if (preview) {
    preview.innerHTML =
      typeof made === "string" ? "" : codePreviewSvg(made.code, made.drawing);
  }
}
codeForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-code="cancel"]')) {
    codeSheet.close();
  }
});
// Another kind of code, or another content, shows its fields; every change shows the
// code anew.
codeForm.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (field.name === "type" || field.name === "kind") {
    const values = switchedValues(codeFormValues(), field.name, locale);
    for (const name of ["quiet", "size", "width", "height"]) {
      const input = codeForm.querySelector<HTMLInputElement>(
        `input[name="${name}"]`,
      );
      if (input) {
        input.value = values[name] ?? input.value;
      }
    }
    const parts = codeParts(values);
    for (const row of codeForm.querySelectorAll<HTMLElement>("[data-part]")) {
      row.hidden = !parts.includes(row.dataset.part as string);
    }
    const textField = textFieldOf(values.type as CodeType, locale);
    const label = codeForm.querySelector("[data-text-label]");
    if (label) {
      label.textContent = textField.label;
    }
    codeForm
      .querySelector<HTMLInputElement>('input[name="text"]')
      ?.setAttribute("placeholder", textField.placeholder);
  }
  showCodeSvg();
});
codeForm.addEventListener("input", showCodeSvg);
const showCodePreview = previewSheet(codeSheet, codeForm, codeMade);
codeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(codeSheet, codeForm, codeMade(), (made) => made.ids);
});

// The sheet that weeds vinyl: the frame and the lines around the selection come on
// the layer that cuts it, as a group, in one step.
const weedingSheet = document.querySelector(
  "#weeding-sheet",
) as HTMLDialogElement;
const weedingForm = document.querySelector("#weeding-form") as HTMLFormElement;
async function openWeedingSheet() {
  await sheetsLoaded();
  weedingForm.innerHTML = weedingSheetHtml(locale);
  weedingSheet.showModal();
  weedingForm.querySelector<HTMLInputElement>('input[name="margin"]')?.focus();
  showWeedingPreview();
}
weedingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-weeding="cancel"]')) {
    weedingSheet.close();
  }
});
/** The frame and the lines of the weeding that the sheet makes, or why it can't. */
function weedingMade(): ReturnType<typeof weedingEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string> = {};
  for (const field of weedingForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  const weeding = readWeedingSheet(values, locale);
  let made: ReturnType<typeof weedingEdit> | string;
  try {
    made =
      typeof weeding === "string"
        ? weeding
        : weedingEdit(current, stillThere(current, selection), weeding, {
            group: text("weeding.groupName"),
            frame: text("weeding.frameName"),
            lines: text("weeding.linesName"),
            layer: text("sticker.layer"),
          });
  } catch (error) {
    made = refusalWords(error, locale);
  }
  return made;
}
const showWeedingPreview = previewSheet(weedingSheet, weedingForm, weedingMade);
weedingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(weedingSheet, weedingForm, weedingMade(), (made) => made.ids);
});

// The sheet that cuts the selection in vinyl: each colour a layer and a plate of its
// own with the same marks or frame, and its weeding lines, in one step.
const vinylSheet = document.querySelector("#vinyl-sheet") as HTMLDialogElement;
const vinylForm = document.querySelector("#vinyl-form") as HTMLFormElement;
async function openVinylSheet() {
  await sheetsLoaded();
  vinylForm.innerHTML = vinylSheetHtml(locale);
  vinylSheet.showModal();
  vinylForm.querySelector<HTMLSelectElement>('select[name="align"]')?.focus();
  showVinylPreview();
}
vinylForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-vinyl="cancel"]')) {
    vinylSheet.close();
  }
});
/** The layers and the plates of the colours that the sheet makes, or why it can't. */
function vinylMade(): ReturnType<typeof vinylEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string | boolean> = {};
  for (const field of vinylForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  const vinyl = readVinylSheet(values, locale);
  try {
    return typeof vinyl === "string"
      ? vinyl
      : vinylEdit(
          current,
          stillThere(current, selection),
          vinyl,
          vinylNamesOf(locale),
        );
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showVinylPreview = previewSheet(vinylSheet, vinylForm, vinylMade);
vinylForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(vinylSheet, vinylForm, vinylMade(), (made) =>
    made.colors.flatMap((color) => color.ids),
  );
});

// The sheet of the iron-on template: a template for each layer ironed on, each on a
// plate of its own, with a window for each piece, in one step.
const ironTemplateSheet = document.querySelector(
  "#iron-template-sheet",
) as HTMLDialogElement;
const ironTemplateForm = document.querySelector(
  "#iron-template-form",
) as HTMLFormElement;
/** The values of the form by the names of its fields. */
function ironTemplateValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of ironTemplateForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}
async function openIronTemplateSheet() {
  await sheetsLoaded();
  ironTemplateForm.innerHTML = ironTemplateSheetHtml(locale);
  ironTemplateSheet.showModal();
  ironTemplateForm
    .querySelector<HTMLSelectElement>('select[name="garment"]')
    ?.focus();
  showIronTemplatePreview();
}
ironTemplateForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-iron-template="cancel"]')) {
    ironTemplateSheet.close();
  }
});
// Another garment brings its own sizes, and the places of a T-shirt only for one.
ironTemplateForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name !== "garment") {
    return;
  }
  const kept = readIronTemplateSheet(
    { ...ironTemplateValues(), size: "", distance: "", width: "" },
    locale,
  );
  // A number typed wrong goes with the garment before.
  const chosen =
    typeof kept === "string"
      ? readIronTemplateSheet({ garment: field.value })
      : kept;
  if (typeof chosen !== "string") {
    ironTemplateForm.innerHTML = ironTemplateSheetHtml(locale, chosen);
    ironTemplateForm
      .querySelector<HTMLSelectElement>('select[name="garment"]')
      ?.focus();
  }
});
/** The templates that the sheet makes, or why it can't. */
function ironTemplateMade():
  | ReturnType<typeof ironTemplateEdit>
  | string
  | null {
  if (!current) {
    return null;
  }
  const template = readIronTemplateSheet(ironTemplateValues(), locale);
  try {
    return typeof template === "string"
      ? template
      : ironTemplateEdit(
          current,
          template,
          ironTemplateNamesOf(locale),
          library.materials,
          modulesHere(),
        );
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showIronTemplatePreview = previewSheet(
  ironTemplateSheet,
  ironTemplateForm,
  ironTemplateMade,
);
ironTemplateForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(ironTemplateSheet, ironTemplateForm, ironTemplateMade(), (made) => {
    const groups = new Set(made.templates.map((each) => each.group));
    return made.operations.flatMap((operation) =>
      operation.type === "add-object" &&
      groups.has(operation.object.group ?? "")
        ? [operation.object.id]
        : [],
    );
  });
});

// The sheet that makes a rubber stamp of the selection: the canvas shows the stamp as
// the margin and the notch change, and its button makes it in one step, with the
// rubber of the library as the material of the drawing; a library without one gets it.
const stampSheet = document.querySelector("#stamp-sheet") as HTMLDialogElement;
const stampForm = document.querySelector("#stamp-form") as HTMLFormElement;
/** The values of the last stamp, which the sheet starts from the next time. */
let lastStamp: Stamp = DEFAULT_STAMP;
/** The material of the last stamp, which the sheet starts from the next time; the rubber at first. */
let lastStampMaterial: string | null = null;
/** The material that the picker of the stamp sheet chose, else the rubber. */
function stampChosen(): Material {
  return stampMaterial(
    stampForm.querySelector<HTMLSelectElement>('select[name="material"]')
      ?.value,
    library.materials,
  );
}
async function openStampSheet() {
  await sheetsLoaded();
  if (!current || stillThere(current, selection).length === 0) {
    return;
  }
  stampForm.innerHTML = stampSheetHtml(
    library.materials,
    locale,
    lastStamp,
    lastStampMaterial ?? stampRubber(library.materials).id,
  );
  stampSheet.showModal();
  stampForm.querySelector<HTMLInputElement>('input[name="margin"]')?.focus();
  showStampPreview();
}
stampForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-stamp="cancel"]')) {
    stampSheet.close();
  }
});
/** The names of a stamp and of what it makes, in the language. */
function stampNames(): StampNames {
  return {
    group: text("stamp.name.group"),
    engraving: text("stamp.name.engraving"),
    outline: text("stamp.name.outline"),
    engraveLayer: text("process.engrave-vector"),
    cutLayer: text("process.cut"),
  };
}
/** The values of the sheet, or why they are wrong. */
function stampValues(): Stamp | string {
  const values: Record<string, string> = {};
  for (const field of stampForm.querySelectorAll<HTMLInputElement>("input")) {
    values[field.name] =
      field.type === "checkbox" ? (field.checked ? "on" : "") : field.value;
  }
  return readStampSheet(values, locale);
}
/** The stamp that the sheet makes, or why it can't. */
function stampMade(): ReturnType<typeof stampEdit> | string | null {
  if (!current) {
    return null;
  }
  const stamp = stampValues();
  if (typeof stamp === "string") {
    return stamp;
  }
  return (
    stampEdit(
      current,
      stillThere(current, selection),
      stamp,
      geometry,
      stampNames(),
      stampChosen(),
      locale,
      modulesHere(),
    ) ?? text("stamp.nothing")
  );
}
const showStampPreview = previewSheet(stampSheet, stampForm, stampMade);
stampForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const made = sheetDone(
    stampSheet,
    stampForm,
    stampMade(),
    (made) => made.ids,
  );
  if (!made) {
    return;
  }
  lastStamp = stampValues() as Stamp;
  const material = stampChosen();
  lastStampMaterial = material.id;
  // The drawing names the rubber now, which the library keeps where it has none.
  if (
    material.id === STAMP_RUBBER.id &&
    !library.materials.some((each) => each.id === STAMP_RUBBER.id)
  ) {
    void keepMaterial(window.app.saveMaterial(STAMP_RUBBER));
  }
});

/** The names of the layers and the lines of a peel help, in the language. */
function peelNames(): PeelNames {
  return {
    kissLayer: text("peel.kissLayer"),
    throughLayer: text("peel.throughLayer"),
    kiss: text("peel.kiss"),
    border: text("peel.border"),
  };
}

/** How long the page shows what a build in SolidCraft did, in ms. */
const BUILT_SHOWN = 8_000;
let builtShown: ReturnType<typeof setTimeout> | undefined;
/**
 * Shows above the canvas for a while what a build in SolidCraft did, such as "Rebuilt 1
 * part, kept 3 as built.", which a screen reader says too.
 */
function showBuilt(words: string) {
  let bar = document.querySelector<HTMLElement>("#solid-built");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "solid-built";
    canvas.parentElement?.append(bar);
  }
  const shown = bar;
  shown.textContent = words;
  shown.hidden = false;
  announcer.say(words);
  clearTimeout(builtShown);
  builtShown = setTimeout(() => {
    shown.hidden = true;
  }, BUILT_SHOWN);
}

/**
 * The design built in 3D in SolidCraft's window, which the user watches there; the page
 * says what it built, how many parts anew and how many kept as the last build made them,
 * and what went wrong: SolidCraft missing, refusing the design, or parts of it.
 */
async function buildInSolidcraft() {
  const built = await window.app.solidcraft();
  if (!built.ok) {
    tell(
      text(
        built.problem === "missing"
          ? "solidcraft.missing"
          : "solidcraft.failed",
      ),
      built.problem === "missing"
        ? text("solidcraft.missingDetail")
        : built.detail,
    );
    return;
  }
  showBuilt(built.summary);
  if (built.refused.length > 0 || built.problems.length > 0) {
    tell(
      text(
        built.refused.length > 0 ? "solidcraft.failed" : "solidcraft.checked",
      ),
      [
        ...(built.refused.length > 0
          ? [
              text("solidcraft.refused", {
                parts: String(built.parts),
                names: built.refused.join(", "),
              }),
            ]
          : []),
        ...built.problems,
      ].join("\n"),
    );
  }
}

/**
 * The alignment marks of the plate shown, beside the print of the O1 whose cut lines
 * the X1 or the C1 cuts after it, as one step; where it has no such design, or the
 * marks don't fit on the plate, the page says why.
 */
function placeMarks() {
  if (!current) {
    return;
  }
  const placed = marksEdit(current, plateShown, {
    layer: text("marks.layer"),
    mark: text("marks.mark"),
  });
  if (placed.result === "placed") {
    selection = [];
    void commit(placed);
  } else if (placed.result === "nothing") {
    tell(text("marks.cannot"), text("marks.nothing"));
  } else if (placed.result === "no-room") {
    tell(
      text("marks.cannot"),
      text("marks.noRoom", { by: formatNumber(locale, placed.by) }),
    );
  }
}

// Peel tabs for die-cut stickers: each selected closed shape gets its tab, cut
// through, and the kiss cut across its base, in one step.
function addPeelTabs() {
  if (!current) {
    return;
  }
  try {
    const made = peelEdit(
      current,
      stillThere(current, selection),
      { kind: "tab", tab: DEFAULT_TAB },
      peelNames(),
    );
    selection = made.ids;
    void commit(made);
  } catch (error) {
    tell(text("peel.refused"), text("peel.refusedDetail"));
    console.warn((error as Error).message);
  }
}

// The sheet that fills a sticker sheet: it starts with what was chosen last, and the
// copies of the sticker come in one step.
const stickerSheetDialog = document.querySelector(
  "#sticker-sheet",
) as HTMLDialogElement;
const stickerSheetForm = document.querySelector(
  "#sticker-sheet-form",
) as HTMLFormElement;
/** The values of the fields of the sticker sheet, by their names. */
function stickerSheetValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of stickerSheetForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] = field.value;
  }
  return values;
}
/** The fields that count for the values chosen, and the note that fits them. */
function showStickerSheetParts() {
  const values = stickerSheetValues();
  const shown = stickerSheetShown(values);
  for (const part of stickerSheetForm.querySelectorAll<HTMLElement>(
    '[data-part="custom"]',
  )) {
    part.hidden = !shown.custom;
  }
  (
    stickerSheetForm.querySelector(
      '[data-part="peel"] select',
    ) as HTMLSelectElement
  ).disabled = !shown.peel;
  (
    stickerSheetForm.querySelector('[data-part="border"]') as HTMLElement
  ).hidden = !shown.border;
  (stickerSheetForm.querySelector(".hint") as HTMLElement).textContent =
    stickerSheetHint(values, locale);
}
async function openStickerSheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  let marks = true;
  try {
    marks = printed(
      current,
      stickerOf(current, stillThere(current, selection)),
    );
  } catch {
    // Without a sticker the sheet says why when it is filled.
  }
  stickerSheetForm.innerHTML = stickerSheetHtml(locale, {
    ...rememberedSheet(localStorage.getItem(STICKER_SHEET_KEY)),
    marks,
  });
  showStickerSheetParts();
  stickerSheetDialog.showModal();
  stickerSheetForm
    .querySelector<HTMLSelectElement>('select[name="size"]')
    ?.focus();
  showStickerPreview();
}
stickerSheetForm.addEventListener("change", showStickerSheetParts);
stickerSheetForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-sticker-sheet="cancel"]')) {
    stickerSheetDialog.close();
  }
});
/** The bleed of the pictures of the sticker of a sheet, kept for its document, as each change of the sheet shows it again. */
let stickerBled: {
  readonly document: Document;
  readonly ids: string;
  readonly edit: Promise<Edit | null>;
} | null = null;
function stickerBleed(
  shown: Document,
  sticker: { readonly objects: string[]; readonly contours: string[] },
): Promise<Edit | null> {
  const ids = sticker.objects.join(" ");
  if (stickerBled?.document !== shown || stickerBled.ids !== ids) {
    stickerBled = {
      document: shown,
      ids,
      edit: bleedStep(
        shown,
        sticker.objects,
        stickerGap(shown, sticker) + DEFAULT_BLEED,
      ),
    };
  }
  return stickerBled.edit;
}
/** The sticker sheet that the sheet makes, or why it can't. */
async function stickerMade(): Promise<
  ReturnType<typeof stickerSheetEdit> | string | null
> {
  const shown = current;
  if (!shown) {
    return null;
  }
  const marks = (
    stickerSheetForm.querySelector('input[name="marks"]') as HTMLInputElement
  ).checked;
  const sheet = readStickerSheet(stickerSheetValues(), marks, locale);
  let made: ReturnType<typeof stickerSheetEdit> | string;
  try {
    if (typeof sheet === "string") {
      made = sheet;
    } else {
      const ids = stillThere(shown, selection);
      // A peel border is the contour at its distance, which CanvasKit computes.
      const borders = new Map<string, string>();
      if (sheet.cut === "through" && sheet.peel === "border") {
        for (const id of stickerOf(shown, ids).contours) {
          const outline = geometry.outline(shown.objects[id] as DrawObject);
          const d = outline ? geometry.offset(outline, sheet.border) : null;
          if (d) {
            borders.set(id, d);
          }
        }
      }
      // The pictures of the sticker bleed beyond its cut first, where they don't yet.
      const bled = await stickerBleed(shown, stickerOf(shown, ids));
      const sheetMade = stickerSheetEdit(
        bled ? applyAll(shown, bled.operations).document : shown,
        ids,
        sheet,
        {
          ...peelNames(),
          sticker: text("stickerSheet.sticker"),
          sheet: text("stickerSheet.title"),
          frame: text("stickerSheet.frame"),
          marks: text("registration.layer"),
        },
        borders,
      );
      made = bled
        ? {
            ...sheetMade,
            operations: [...bled.operations, ...sheetMade.operations],
          }
        : sheetMade;
    }
  } catch (error) {
    made = refusalWords(error, locale);
  }
  return made;
}
const showStickerPreview = previewSheet(
  stickerSheetDialog,
  stickerSheetForm,
  stickerMade,
);
stickerSheetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const marks = (
    stickerSheetForm.querySelector('input[name="marks"]') as HTMLInputElement
  ).checked;
  const sheet = readStickerSheet(stickerSheetValues(), marks, locale);
  void stickerMade().then((made) => {
    if (
      sheetDone(
        stickerSheetDialog,
        stickerSheetForm,
        made,
        (each) => each.ids,
      ) &&
      typeof sheet !== "string"
    ) {
      // The sheet starts with these numbers the next time.
      const { marks: _marks, ...kept } = sheet;
      localStorage.setItem(STICKER_SHEET_KEY, JSON.stringify(kept));
    }
  });
});

// The sheet that makes an inlay of the selected shapes: the materials of the base and
// of the inserts with their kerfs, the fit, the rounding of sharp corners and the
// numbers. The canvas previews the pockets and the inserts as the values change; its
// button nests the inserts beside the main process, each way shown on the canvas, and
// all of it is one step.
const inlaySheet = document.querySelector("#inlay-sheet") as HTMLDialogElement;
const inlayForm = document.querySelector("#inlay-form") as HTMLFormElement;
let inlayIds: string[] = [];
/** The values of the fields of the inlay sheet, by their names. */
function inlayValues(): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of inlayForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input:not([type=checkbox]), select")) {
    values[field.name] = field.value;
  }
  return values;
}
/** Whether a switch of the inlay sheet is on. */
function inlaySwitch(name: string): boolean {
  return (inlayForm.querySelector(`input[name="${name}"]`) as HTMLInputElement)
    .checked;
}
/** The inlay that the sheet asks for, or why it can't be. */
function inlayChoice(): Inlay | string {
  return readInlaySheet(
    inlayValues(),
    { round: inlaySwitch("round"), numbers: inlaySwitch("numbers") },
    inlayMaterials(library.materials),
    locale,
    modulesHere(),
  );
}
/**
 * The inlay that the sheet makes, or why it can't: under the fields, what it makes and
 * its sharp corners, or at once why not.
 */
function inlayMade(): Exclude<InlayEdit, { refused: unknown }> | string | null {
  const made = inlayMaking();
  const refusal = inlayForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = typeof made === "string" ? made : "";
  refusal.hidden = typeof made !== "string";
  return made;
}
function inlayMaking():
  | Exclude<InlayEdit, { refused: unknown }>
  | string
  | null {
  if (!current) {
    return null;
  }
  const choice = inlayChoice();
  const summary = inlayForm.querySelector(".inlay-summary") as HTMLElement;
  const warning = inlayForm.querySelector(".inlay-corners") as HTMLElement;
  const rounding = inlayForm.querySelector(
    '[data-part="round"]',
  ) as HTMLElement;
  (inlayForm.querySelector("output") as HTMLOutputElement).value = fitText(
    Number(inlayValues().fit),
    locale,
  );
  if (typeof choice === "string") {
    summary.textContent = "";
    return choice;
  }
  const corners = inlayCorners(current, inlayShapes(current, inlayIds), choice);
  warning.textContent = cornersText(corners, locale);
  warning.hidden = corners.count === 0;
  rounding.hidden = corners.count === 0;
  const made = inlayEdit(
    current,
    inlayIds,
    choice,
    inlayNamesOf(locale),
    geometry,
  );
  if ("refused" in made) {
    summary.textContent = "";
    return inlayRefusalText(made.refused, locale);
  }
  const shown = current;
  summary.textContent = inlaySummary(
    { pockets: made.pockets.length, plate: made.plate + 1 },
    choice,
    made.skipped.map((id) => (shown.objects[id] as DrawObject).name),
    locale,
  );
  return made;
}
const showInlayPreview = previewSheet(inlaySheet, inlayForm, inlayMade);
/** The view before the sheet showed the plate of the inserts, which a cancel brings back. */
let inlayViewBefore: View | undefined;
/**
 * The view of every plate with the new one of the inserts after them, left of the
 * sheet, so that its preview and then the nesting of the inserts show whole.
 */
function seeInlayPlates(shown: Document) {
  const whole = wholeArea(shown);
  const room = insets();
  glide(
    fitBox(
      {
        ...whole,
        ...(() => {
          // With the plate that the inserts take after the last.
          const plates = platesSize(plateSlot(shown), platesOf(shown) + 1);
          return {
            width: Math.max(whole.x + whole.width, plates.width) - whole.x,
            height: Math.max(whole.y + whole.height, plates.height) - whole.y,
          };
        })(),
      },
      canvas.width,
      canvas.height,
      {
        ...room,
        right: Math.max(
          room.right,
          (innerWidth - inlaySheet.getBoundingClientRect().left) *
            window.devicePixelRatio,
        ),
      },
    ),
  );
}
inlaySheet.addEventListener("close", () => {
  if (inlayViewBefore) {
    glide(inlayViewBefore);
    inlayViewBefore = undefined;
  }
});
async function openInlaySheet() {
  await sheetsLoaded();
  if (!current) {
    return;
  }
  inlayIds = stillThere(current, selection);
  const materials = inlayMaterials(library.materials);
  const start = inlayStart(materials, documentMaterial(current));
  inlayForm.innerHTML = inlaySheetHtml(
    materials,
    { base: start?.base.id ?? "", insert: start?.insert.id ?? "" },
    inlayShapes(current, inlayIds).length,
    locale,
    modulesHere().cut,
  );
  inlaySheet.showModal();
  inlayForm.querySelector<HTMLSelectElement>('select[name="insert"]')?.focus();
  inlayViewBefore = view;
  seeInlayPlates(current);
  showInlayPreview();
}
// Another material brings its own kerf into its field.
inlayForm.addEventListener("change", (event) => {
  const field = event.target as HTMLSelectElement;
  if (field.name === "base" || field.name === "insert") {
    (
      inlayForm.querySelector(
        `input[name="${field.name}Kerf"]`,
      ) as HTMLInputElement
    ).value = kerfField(
      library.materials.find((each) => each.id === field.value),
      locale,
      modulesHere().cut,
    );
  }
});
inlayForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-inlay="cancel"]')) {
    inlaySheet.close();
  }
});
inlayForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const made = inlayMade();
  if (made === null || typeof made === "string") {
    return;
  }
  endSheetPreview(false);
  // The view stays on the plate of the inserts, whose nesting shows there until the
  // step comes.
  inlayViewBefore = undefined;
  inlaySheet.close();
  void window.app.inlay(made.label, made.operations).then((done) => {
    if (done && "refused" in done) {
      console.warn(`The document refused "${made.label}":`, done.refused);
      repaint();
      return;
    }
    if (done && current) {
      selection = stillThere(
        current,
        made.operations.flatMap((operation) =>
          operation.type === "add-object" ? [operation.object.id] : [],
        ),
      );
      repaint();
    }
  });
});

// The sheet of a folding box, a card or an envelope: its outline and its folds come
// where the pointer was, as a group to cut and to score, in one step.
const foldingSheet = document.querySelector(
  "#folding-sheet",
) as HTMLDialogElement;
const foldingForm = document.querySelector("#folding-form") as HTMLFormElement;
let foldingKind: FoldingKind = "box";
let foldingAt: [number, number] = [10, 10];
async function openFoldingSheet(kind: FoldingKind) {
  await sheetsLoaded();
  foldingKind = kind;
  foldingAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  (foldingSheet.querySelector("#folding-title") as HTMLElement).textContent =
    text(`folding.${kind}`);
  foldingForm.innerHTML = foldingSheetHtml(kind, locale);
  foldingSheet.showModal();
  foldingForm.querySelector<HTMLInputElement>("input")?.focus();
  showFoldingPreview();
}
foldingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-folding="cancel"]')) {
    foldingSheet.close();
  }
});
/** The box, card or envelope that the sheet makes, or why it can't. */
function foldingMade(): ReturnType<typeof foldingWithTextEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string> = {};
  for (const field of foldingForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea")) {
    values[field.name] = field.value;
  }
  const folding = readFoldingSheet(foldingKind, values, locale);
  if (typeof folding === "string") {
    return folding;
  }
  // The words that the C1 draws on a card or an envelope, in the same step.
  try {
    return foldingWithTextEdit(
      current,
      folding,
      { x: foldingAt[0], y: foldingAt[1] },
      readFoldingText(foldingKind, values),
      {
        title: text(`folding.${foldingKind}`),
        outline: text("folding.outline"),
        folds: text("folding.folds"),
        cutLayer: text("sticker.layer"),
        scoreLayer: text("folding.scoreLayer"),
      },
      foldingTextNamesOf(locale),
    );
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showFoldingPreview = previewSheet(foldingSheet, foldingForm, foldingMade);
foldingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(foldingSheet, foldingForm, foldingMade(), (made) => made.ids);
});

// The sheet of papercraft: a model unfolded into paper beside the main process, its
// pieces laid onto the canvas one by one and nested onto the sheets of the machine,
// all in one step. The sheet closes as it starts, so that the canvas shows them come.
const papercraftSheet = document.querySelector(
  "#papercraft-sheet",
) as HTMLDialogElement;
const papercraftForm = document.querySelector(
  "#papercraft-form",
) as HTMLFormElement;
let papercraftState: import("./papercraft-sheet.ts").PaperSheetState | null =
  null;
async function openPapercraftSheet() {
  await papercraftLoaded();
  papercraftState ??= papercraft.PAPER_SHEET_START;
  papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
    papercraftState,
    locale,
  );
  papercraftSheet.showModal();
}
/** The state of the papercraft sheet as its fields are now. */
function papercraftNow(): import("./papercraft-sheet.ts").PaperSheetState {
  const values: Record<string, string> = {};
  for (const field of papercraftForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? String(field.checked)
        : field.value;
  }
  papercraftState = papercraft.paperSheetState(
    papercraftState ?? papercraft.PAPER_SHEET_START,
    values,
  );
  return papercraftState;
}
papercraftForm.addEventListener("change", (event) => {
  const state = papercraftNow();
  // A choice that shows other fields draws the form again.
  if (
    ["source", "shape", "machine", "fit", "print"].includes(
      (event.target as HTMLInputElement).name,
    )
  ) {
    redrawn(
      papercraftForm,
      () => {
        papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
          state,
          locale,
        );
      },
      document.activeElement,
    );
  }
});
papercraftForm.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-papercraft="cancel"]')) {
    papercraftSheet.close();
  } else if (target.closest('[data-papercraft="file"]')) {
    const chosen = await window.app.papercraftFile();
    if (chosen) {
      papercraftState = { ...papercraftNow(), file: chosen.name };
      papercraftForm.innerHTML = papercraft.papercraftSheetHtml(
        papercraftState,
        locale,
      );
    }
  }
});
papercraftForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const state = papercraftNow();
  const ask =
    state.source === "file" && state.file === null
      ? text("papercraft.noFile")
      : papercraft.paperSheetAsk(state, locale);
  if (typeof ask === "string") {
    const refusal = papercraftForm.querySelector(".refusal") as HTMLElement;
    refusal.textContent = ask;
    refusal.hidden = false;
    return;
  }
  papercraftSheet.close();
  const answer = await window.app.papercraft(ask);
  if (answer && "refused" in answer) {
    show(
      chatEventHtml(
        {
          type: "error",
          message: text("papercraft.failed", { why: answer.refused }),
        },
        text,
      ) as string,
    );
  } else if (answer) {
    for (const line of papercraft.paperMadeLines(answer.made, locale)) {
      show(chatEventHtml({ type: "note", text: line }, text) as string);
    }
    // Paper that lies after the sheets the drawing fills shows there, once its step came.
    if (answer.made.plate > 0) {
      if (current && answer.made.plate < platesOf(current)) {
        showPlate(answer.made.plate);
      } else {
        plateComing = answer.made.plate;
      }
    }
  }
});

// The sheet of a model of 3D in flat parts: a file, dropped onto the window or chosen
// here, taken apart beside the main process, nested as the canvas shows it and put
// together in the 3D view, all in one step.
const flatSheet = document.querySelector("#flat-sheet") as HTMLDialogElement;
const flatForm = document.querySelector("#flat-form") as HTMLFormElement;
let flatState: import("./flat-sheet.ts").FlatSheetState | null = null;
/** Opens the sheet, with the file that was dropped onto the window where one was. */
async function openFlatSheet(file?: string) {
  await flatLoaded();
  flatState = {
    ...(flatState ?? flat.FLAT_SHEET_START),
    ...(file === undefined ? {} : { source: "file" as const, file }),
    material: await window.app.flatThickness(),
  };
  flatForm.innerHTML = flat.flatSheetHtml(flatState, locale);
  if (!flatSheet.open) {
    flatSheet.showModal();
  }
}
/** The state of the sheet as its fields are now. */
function flatNow(): import("./flat-sheet.ts").FlatSheetState {
  const values: Record<string, string> = {};
  for (const field of flatForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? String(field.checked)
        : field.value;
  }
  flatState = flat.flatSheetState(flatState ?? flat.FLAT_SHEET_START, values);
  return flatState;
}
flatForm.addEventListener("change", (event) => {
  const state = flatNow();
  // A choice that shows other fields draws the form again.
  if (
    ["source", "fit", "way"].includes((event.target as HTMLInputElement).name)
  ) {
    redrawn(
      flatForm,
      () => {
        flatForm.innerHTML = flat.flatSheetHtml(state, locale);
      },
      document.activeElement,
    );
  }
});
flatForm.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-flat="cancel"]')) {
    flatSheet.close();
  } else if (target.closest('[data-flat="file"]')) {
    const chosen = await window.app.flatFile();
    if (chosen) {
      flatState = { ...flatNow(), file: chosen.name };
      flatForm.innerHTML = flat.flatSheetHtml(flatState, locale);
    }
  }
});
flatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const ask = flat.flatSheetAsk(flatNow(), locale);
  if (typeof ask === "string") {
    const refusal = flatForm.querySelector(".refusal") as HTMLElement;
    refusal.textContent = ask;
    refusal.hidden = false;
    return;
  }
  flatSheet.close();
  const answer = await window.app.flatParts(ask);
  if (answer && "refused" in answer) {
    show(
      chatEventHtml(
        { type: "error", message: flat.flatRefusal(answer, locale) },
        text,
      ) as string,
    );
  } else if (answer) {
    for (const line of flat.flatMadeLines(answer.made, locale)) {
      show(chatEventHtml({ type: "note", text: line }, text) as string);
    }
    // Parts that lie after the plates the drawing fills show there, once their step came.
    const plate = answer.made.plates[0]?.at ?? 0;
    if (plate > 0) {
      if (current && plate < platesOf(current)) {
        showPlate(plate);
      } else {
        plateComing = plate;
      }
    }
    // The parts come together as the model has them, so that the user sees what they make.
    if (answer.made.placed > 0) {
      await openModelSheet(answer.made.name, true);
    }
  }
});

// The sheet of the icons: a search of the icons of Lucide, which the page reads once
// it first opens, and a click that puts one into the drawing, centred where the
// pointer was or on the artboard, on the layer chosen, in one step.
const iconSheet = document.querySelector("#icon-sheet") as HTMLDialogElement;
const iconForm = document.querySelector("#icon-form") as HTMLFormElement;
let iconLibrary: Promise<Icon[]> | null = null;
/** The icons, read once from icons.json beside the page; none where they didn't load. */
function loadIcons(): Promise<Icon[]> {
  iconLibrary ??= fetch("icons.json")
    .then((response) => response.json())
    .then(iconsFrom)
    .catch((error: Error) => {
      console.warn("The icons didn't load:", error);
      iconLibrary = null;
      return [];
    });
  return iconLibrary;
}
/** The icons that the sheet shows now, the best first. */
let iconsShown: Icon[] = [];
let iconAt: [number, number] | null = null;
async function openIconSheet() {
  if (!current) {
    return;
  }
  iconAt = pointer;
  const open = current.layers.filter((layer) => !layer.locked);
  iconForm.innerHTML = iconSheetHtml(locale, open, topOpenLayer(current)?.id);
  iconSheet.showModal();
  iconForm.querySelector<HTMLInputElement>('input[name="query"]')?.focus();
  await showIcons();
}
async function showIcons() {
  const icons = await loadIcons();
  const query =
    iconForm.querySelector<HTMLInputElement>('input[name="query"]')?.value ??
    "";
  const grid = iconForm.querySelector<HTMLElement>(".icon-grid");
  if (!grid) {
    return;
  }
  iconsShown = searchIcons(icons, query);
  grid.innerHTML =
    icons.length === 0
      ? `<p class="icon-note">${escapeHtml(text("icons.failed"))}</p>`
      : iconGridHtml(iconsShown, query, locale);
}
/** Puts the icon into the drawing at the size and on the layer of the sheet, and closes it. */
function insertIcon(name: string) {
  const icon = iconsShown.find((each) => each.name === name);
  const refusal = iconForm.querySelector<HTMLElement>(
    ".refusal",
  ) as HTMLElement;
  if (!(current && icon)) {
    return;
  }
  const values = new FormData(iconForm);
  const size = readIconSize(String(values.get("size") ?? ""), locale);
  const layer = String(values.get("layer") ?? "") || undefined;
  if (typeof size === "string" || !layer) {
    refusal.textContent =
      typeof size === "string" ? size : text("icons.locked");
    refusal.hidden = false;
    return;
  }
  const [x, y] = iconAt ?? [
    current.artboard.width / 2,
    current.artboard.height / 2,
  ];
  const edit = iconEdit(
    current,
    icon,
    { x: x - size / 2, y: y - size / 2, size, layer },
    iconGeometry,
  );
  iconSheet.close();
  if (edit) {
    selection = [edit.id];
    void commit(edit);
  }
}
iconForm.addEventListener("input", (event) => {
  if ((event.target as HTMLInputElement).name === "query") {
    void showIcons();
  }
});
iconForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-icon-sheet="cancel"]')) {
    iconSheet.close();
  }
  const chosen = target.closest<HTMLElement>("[data-icon]");
  if (chosen) {
    insertIcon(chosen.dataset.icon as string);
  }
});
// Enter in the search puts the best icon in; the form itself never submits.
iconForm.addEventListener("submit", (event) => event.preventDefault());
iconForm.addEventListener("keydown", (event) => {
  const best = iconsShown[0];
  if (
    event.key === "Enter" &&
    (event.target as HTMLInputElement).name === "query" &&
    best
  ) {
    event.preventDefault();
    insertIcon(best.name);
  }
});

// The sheet of the user's templates: the selection, or the drawing, kept by a name; a
// click on one puts it in, or shows its fields first where it has any, at the pointer
// or where it was, in one step. Pencil and bin rename and delete one.
const templateSheet = document.querySelector(
  "#template-sheet",
) as HTMLDialogElement;
const templateForm = document.querySelector(
  "#template-form",
) as HTMLFormElement;
let templatesShown: TemplateView[] = [];
let templateChosen: string | null = null;
let templateRenaming: string | null = null;
let templateAt: [number, number] | null = null;
async function openTemplateSheet() {
  if (!current) {
    return;
  }
  templateAt = pointer;
  templateChosen = null;
  templateRenaming = null;
  templateForm.innerHTML = templateSheetHtml(
    locale,
    stillThere(current, selection).length,
  );
  templateSheet.showModal();
  templateForm
    .querySelector<HTMLInputElement>('input[name="template-name"]')
    ?.focus();
  showTemplates(await window.app.templates());
}
/** Says why not below the templates; nothing clears it. */
function refuseTemplate(why: string) {
  const refusal = templateForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = why === "";
}
/** Shows the templates of the library, or why it refused the change. */
function showTemplates(listed: TemplateView[] | { refused: string }) {
  if (!Array.isArray(listed)) {
    refuseTemplate(listed.refused);
    return;
  }
  refuseTemplate("");
  templatesShown = listed;
  const chosen = listed.find((each) => each.id === templateChosen);
  templateChosen = chosen?.id ?? null;
  (templateForm.querySelector(".template-grid") as HTMLElement).innerHTML =
    templateGridHtml(listed, locale, templateChosen, templateRenaming);
  (templateForm.querySelector(".template-fields") as HTMLElement).innerHTML =
    chosen ? templateFieldsHtml(chosen, locale) : "";
  (
    templateForm.querySelector(
      '[data-template-act="insert"]',
    ) as HTMLButtonElement
  ).disabled = !chosen;
  templateForm
    .querySelector<HTMLInputElement>('input[name="template-rename"]')
    ?.select();
}
/** Deletes a template once the user agrees, as nothing brings it back. */
async function removeTemplate(id: string) {
  const template = templatesShown.find((each) => each.id === id);
  if (
    template &&
    (await askPage(
      text("materials.deleteAsk", { name: template.name }),
      text("templates.deleteDetail"),
      text("materials.delete"),
    ))
  ) {
    showTemplates(await window.app.deleteTemplate(id));
  }
}
async function saveTemplate() {
  const field = templateForm.querySelector(
    'input[name="template-name"]',
  ) as HTMLInputElement;
  const name = field.value.trim();
  if (!(current && name)) {
    refuseTemplate(text("templates.nameFirst"));
    field.focus();
    return;
  }
  const chosen = stillThere(current, selection);
  // A template of that name goes for good, so the user agrees first.
  const same = templatesShown.find(
    (each) => each.name.toLowerCase() === name.toLowerCase(),
  );
  if (
    same &&
    !(await askPage(
      text("templates.replaceAsk", { name: same.name }),
      text("templates.replaceDetail"),
      text("templates.replace"),
    ))
  ) {
    return;
  }
  const saved = await window.app.saveTemplate(name, chosen);
  if (Array.isArray(saved)) {
    field.value = "";
  }
  showTemplates(saved);
}
/** Gives the template being renamed the name of its field; an empty one or its own, none. */
async function finishRename() {
  const id = templateRenaming;
  const field = templateForm.querySelector<HTMLInputElement>(
    'input[name="template-rename"]',
  );
  templateRenaming = null;
  const template = templatesShown.find((each) => each.id === id);
  const name = field?.value.trim() ?? "";
  if (!(template && name) || name === template.name) {
    showTemplates(templatesShown);
    return;
  }
  const other = templatesShown.find(
    (each) =>
      each.id !== template.id && each.name.toLowerCase() === name.toLowerCase(),
  );
  if (other) {
    showTemplates(templatesShown);
    refuseTemplate(text("templates.taken", { name: other.name }));
    return;
  }
  showTemplates(await window.app.renameTemplate(template.id, name));
}
/** Reads the fonts of the texts of a template that say other words, where the page hasn't yet. */
async function readTemplateFonts(
  template: TemplateView,
  values: Readonly<Record<string, string>>,
) {
  for (const object of Object.values(template.document.objects)) {
    const family =
      object.kind === "text" && filled(object.text, values) !== object.text
        ? object.fontFamily
        : null;
    const own = family ? template.document.fonts?.[family] : undefined;
    if (!family || fonts.has(family)) {
      continue;
    }
    if (own && !current?.fonts?.[family]) {
      try {
        fonts.set(family, await parsedFont(bytesOfUrl(own.src)));
      } catch {
        // Its texts keep the outlines they were saved with.
      }
    } else {
      await fontFor(family);
    }
  }
}
/** Puts the chosen template in with the values of its fields, and closes the sheet. */
/**
 * Puts a template into the drawing with the values of its fields, where it was or at a
 * point, selected as one step of the user: its objects, why not, or null without a drawing.
 */
async function placeTemplate(
  template: TemplateView,
  values: Readonly<Record<string, string>>,
  at: Parameters<typeof insertTemplateEdit>[4],
) {
  await readTemplateFonts(template, values);
  if (!current) {
    return null;
  }
  const made = insertTemplateEdit(
    current,
    template,
    values,
    (object, words) =>
      outline(
        words,
        object.fontSize,
        straightLayout(object),
        object.fontFamily,
      ),
    at,
  );
  if (typeof made !== "string") {
    selection = made.ids;
    void commit({ label: made.label, operations: made.operations });
  }
  return made;
}

async function insertTemplate() {
  const template = templatesShown.find((each) => each.id === templateChosen);
  if (!(current && template)) {
    return;
  }
  const values = templateValues(new FormData(templateForm));
  const made = await placeTemplate(
    template,
    values,
    templateAt ? { x: templateAt[0], y: templateAt[1] } : {},
  );
  if (made === null) {
    return;
  }
  if (typeof made === "string") {
    // A value that isn't one: its field is marked, and the sheet says why.
    const name = made.slice(0, made.indexOf(":"));
    for (const input of templateForm.querySelectorAll<HTMLInputElement>(
      ".template-field input",
    )) {
      input.setAttribute(
        "aria-invalid",
        String(input.name === `field:${name}`),
      );
    }
    refuseTemplate(made);
    return;
  }
  templateSheet.close();
}

// A recipe or a template that a phone runs with a tap, as a click here runs it: the
// phone hears at once whether it ran, and a recipe sends its messages after.
window.app.phone.onRun(async ({ id, kind, shortcut, values }) => {
  const given = (name: string) =>
    Object.hasOwn(values, name) ? (values[name] as string).trim() : "";
  if (kind === "recipe") {
    const recipe = recipes.find((each) => each.id === shortcut);
    window.app.phone.answerRun(id, recipe ? null : text("phone.runGone"));
    if (recipe) {
      void sendAll(
        recipePrompts(
          recipe,
          Object.fromEntries(
            recipeFields(recipe).map((field) => [field, given(field)]),
          ),
        ),
      );
    }
    return;
  }
  const template = (await window.app.templates()).find(
    (each) => each.id === shortcut,
  );
  const made = template
    ? await placeTemplate(
        template,
        Object.fromEntries(
          Object.keys(values)
            .filter((name) => given(name) !== "")
            .map((name) => [name, given(name)]),
        ),
        {},
      )
    : null;
  window.app.phone.answerRun(
    id,
    made === null
      ? text("phone.runGone")
      : typeof made === "string"
        ? made
        : null,
  );
});
templateForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const act = target.closest<HTMLElement>("[data-template-act]")?.dataset
    .templateAct;
  const tile = target.closest<HTMLElement>("[data-template]")?.dataset.template;
  const renamed = target.closest<HTMLElement>("[data-template-rename]")?.dataset
    .templateRename;
  const deleted = target.closest<HTMLElement>("[data-template-delete]")?.dataset
    .templateDelete;
  if (act === "cancel") {
    templateSheet.close();
  } else if (act === "save") {
    void saveTemplate();
  } else if (act === "insert") {
    void insertTemplate();
  } else if (tile) {
    templateChosen = tile;
    const chosen = templatesShown.find((each) => each.id === tile);
    const { texts, parameters } = (chosen as TemplateView).fields;
    // One without fields comes in at once; one with fields shows them first.
    if (texts.length + parameters.length === 0) {
      void insertTemplate();
      return;
    }
    showTemplates(templatesShown);
    templateForm
      .querySelector<HTMLInputElement>(".template-field input")
      ?.focus();
  } else if (renamed) {
    templateRenaming = renamed;
    showTemplates(templatesShown);
  } else if (deleted) {
    void removeTemplate(deleted);
  }
});
// Enter saves in the name, renames in a name being changed, and puts the template in
// from its fields; Escape gives up the new name and leaves the sheet open.
templateForm.addEventListener("submit", (event) => event.preventDefault());
templateForm.addEventListener("keydown", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "template-rename" && event.key === "Escape") {
    event.preventDefault();
    templateRenaming = null;
    showTemplates(templatesShown);
    return;
  }
  if (event.key !== "Enter" || event.isComposing) {
    return;
  }
  if (input.name === "template-name") {
    event.preventDefault();
    void saveTemplate();
  } else if (input.name === "template-rename") {
    event.preventDefault();
    void finishRename();
  } else if (input.name?.startsWith("field:")) {
    event.preventDefault();
    void insertTemplate();
  }
});
templateForm.addEventListener("focusout", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "template-rename" && templateRenaming) {
    void finishRename();
  }
});

// The sheet of a box with finger joints: its panels come where the context menu
// opened, as a group to cut, in one step.
const boxSheet = document.querySelector("#box-sheet") as HTMLDialogElement;
const boxForm = document.querySelector("#box-form") as HTMLFormElement;
/** Where the panels start, on the artboard: where the pointer was, or its corner. */
let boxAt: [number, number] = [10, 10];
async function openBoxSheet() {
  await Promise.all([sheetsLoaded(), generatorsLoaded()]);
  if (!current) {
    return;
  }
  boxAt = pointer ? [Math.round(pointer[0]), Math.round(pointer[1])] : [10, 10];
  boxForm.innerHTML = boxSheetHtml(locale, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
  });
  boxSheet.showModal();
  boxForm.querySelector<HTMLInputElement>('input[name="width"]')?.focus();
  showBoxPreview();
}
boxForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-box="cancel"]')) {
    boxSheet.close();
  }
});
/** The panels of the box that the sheet makes, or why it can't. */
function boxMade(): ReturnType<typeof boxEdit> | string | null {
  if (!current) {
    return null;
  }
  const values: Record<string, string | boolean> = {};
  for (const input of boxForm.querySelectorAll<HTMLInputElement>("input")) {
    values[input.name] =
      input.type === "checkbox" ? input.checked : input.value;
  }
  const size = readBoxSheet(values, locale);
  const layer = openCutLayer(current);
  let made: ReturnType<typeof boxEdit> | string;
  try {
    made =
      typeof size === "string"
        ? size
        : !layer
          ? text("icons.locked")
          : boxEdit(current, size, {
              x: boxAt[0],
              y: boxAt[1],
              layer: layer.id,
              words: boxWords(locale),
            });
  } catch {
    // Only its numbers make no box.
    made = text("refused.box");
  }
  return made;
}
const showBoxPreview = previewSheet(boxSheet, boxForm, boxMade);
boxForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(boxSheet, boxForm, boxMade(), (made) => made.panels);
});

// The sheet of a cake topper: it comes where the context menu opened, its letters
// welded on its stakes, as a group that keeps its numbers, in one step.
const topperSheet = document.querySelector(
  "#topper-sheet",
) as HTMLDialogElement;
const topperForm = document.querySelector("#topper-form") as HTMLFormElement;
let topperAt: [number, number] = [10, 10];
async function openTopperSheet() {
  await sheetsLoaded();
  topperAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : [10, 10];
  topperFonts.clear();
  topperForm.innerHTML = topperSheetHtml(locale);
  topperSheet.showModal();
  topperForm.querySelector<HTMLInputElement>('input[name="text"]')?.focus();
  showTopperPreview();
}
// The font files loaded for the topper of the sheet, which the document keeps with it.
const topperFonts = new Map<string, Operation[]>();
topperForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-topper="cancel"]')) {
    topperSheet.close();
    return;
  }
  // The font: the list of the inspector, each font with the name typed in it.
  const button = target.closest<HTMLElement>("[data-sheet-font]");
  const field = topperForm.querySelector<HTMLInputElement>(
    'input[name="fontFamily"]',
  );
  if (!(button && field)) {
    return;
  }
  if (fontMenu) {
    closeFonts();
    return;
  }
  const typed =
    topperForm.querySelector<HTMLInputElement>('input[name="text"]')?.value;
  showFonts(button, {
    text: typed?.trim() || text("topper.placeholder"),
    fontFamily: field.value,
    singleLine: false,
    choose: async (family, before = []) => {
      if (before.length > 0) {
        topperFonts.set(family, before);
      }
      field.value = family;
      const shown = button.querySelector(".family");
      if (shown) {
        shown.textContent = family;
      }
      showTopperPreview();
    },
  });
});
// What the sheet refused goes once the user changes what it refused.
topperForm.addEventListener("input", () => {
  const refusal = topperForm.querySelector<HTMLElement>(".refusal");
  if (refusal) {
    refusal.hidden = true;
  }
});
/**
 * The cake topper that the sheet makes once its font is read, with a font file loaded
 * for it, which the document keeps from then on; or why it can't.
 */
async function topperMade(): Promise<
  (Edit & { path: string }) | string | null
> {
  if (!current) {
    return null;
  }
  const layer = openCutLayer(current);
  if (!layer) {
    return text("icons.locked");
  }
  const values: Record<string, string | boolean> = {};
  for (const field of topperForm.querySelectorAll<
    HTMLInputElement | HTMLSelectElement
  >("input, select")) {
    values[field.name] =
      field instanceof HTMLInputElement && field.type === "checkbox"
        ? field.checked
        : field.value;
  }
  const topper = readTopperSheet(values, locale);
  const document = current;
  const font =
    typeof topper === "string" ? null : await fontFor(topper.fontFamily);
  const letters =
    font && typeof topper !== "string" ? topperText(font, topper) : null;
  const made =
    letters && typeof topper !== "string"
      ? topperEdit(document, topper, letters, geometry, {
          x: topperAt[0],
          y: topperAt[1],
          layer: layer.id,
        })
      : null;
  if (!made || typeof made === "string") {
    return typeof topper === "string" ? topper : text("topper.none");
  }
  const kept = topperFonts.get((topper as Topper).fontFamily) ?? [];
  return {
    label: made.label,
    operations: [...kept, ...made.operations],
    path: made.path,
  };
}
const showTopperPreview = previewSheet(topperSheet, topperForm, topperMade);
topperForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const document = current;
  const made = await topperMade();
  if (current !== document) {
    topperSheet.close();
    return;
  }
  sheetDone(topperSheet, topperForm, made, (topper) => [topper.path]);
});

/** The thickness of the drawing's material, or of a box or a kit in it, else 3 mm. */
function sheetThickness(document: Document): number {
  return (
    generators.materialThickness(document, library.materials) ??
    generators.groupThickness(document) ??
    3
  );
}
/** The kerf that the cuts of the drawing burn away: that of the layer that a sheet cuts on, else its material's. */
function sheetKerf(document: Document): number | undefined {
  const material = chosenMaterial(document, library.materials)?.material;
  return (
    openCutLayer(document)?.kerf ??
    (material ? kerfToStart(material, modulesHere().cut) : undefined)
  );
}
/** The ids of the members of a group as a document has them. */
function membersOfGroup(document: Document, group: string): string[] {
  return Object.values(document.objects)
    .filter((object) => object.group === group)
    .map((object) => object.id);
}
// What a sheet of the generators refused goes once the user changes what it refused.
function hideRefusal(form: HTMLFormElement) {
  form.addEventListener("input", () => {
    const refusal = form.querySelector<HTMLElement>(".refusal");
    if (refusal) {
      refusal.hidden = true;
    }
  });
}

// The sheet of a pin hinge, a sliding latch or a number lock: its kind, then its own
// numbers, each sized by the material; its parts come where the context menu opened,
// as a group that keeps its numbers, in one step. From the inspector it changes the
// numbers of a kit, whose parts it draws anew where they lie.
const mechanismSheet = document.querySelector(
  "#mechanism-sheet",
) as HTMLDialogElement;
const mechanismForm = document.querySelector(
  "#mechanism-form",
) as HTMLFormElement;
/** Where the pointer was as the sheet opened; null for the free room of the plate. */
let mechanismAt: [number, number] | null = null;
/** The group of the kit that the sheet changes; null for a new one. */
let mechanismChanging: string | null = null;
async function openMechanismSheet(changing: string | null = null) {
  await generatorsLoaded();
  if (!current) {
    return;
  }
  mechanismAt = pointer
    ? [Math.round(pointer[0]), Math.round(pointer[1])]
    : null;
  mechanismChanging = changing;
  const kit = changing ? current.groups?.[changing]?.mechanism : undefined;
  showMechanismForm(kit?.kind ?? "pin-hinge", kit);
  mechanismSheet.showModal();
  mechanismForm
    .querySelector<HTMLInputElement>('input:not([type="hidden"])')
    ?.focus();
  showMechanismPreview();
}
/** The form of the sheet for a kind, with the numbers of a kit that it changes, and what was typed. */
function showMechanismForm(
  kind: MechanismKind,
  kit?: Mechanism,
  typed?: Readonly<Record<string, string>>,
) {
  if (!current) {
    return;
  }
  mechanismForm.innerHTML = generators.mechanismSheetHtml(locale, kind, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
    mechanism: kit,
    typed,
  });
}
mechanismForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-mechanism="cancel"]')) {
    mechanismSheet.close();
  }
});
// Another kind draws the sheet anew with the numbers of that kind.
mechanismForm.addEventListener("change", (event) => {
  const select = (event.target as HTMLElement).closest<HTMLSelectElement>(
    '[data-mechanism="kind"]',
  );
  if (select && current) {
    const kit = mechanismChanging
      ? current.groups?.[mechanismChanging]?.mechanism
      : undefined;
    redrawn(
      mechanismForm,
      () =>
        showMechanismForm(
          select.value as MechanismKind,
          kit,
          formValues(mechanismForm),
        ),
      document.activeElement,
    );
  }
});
hideRefusal(mechanismForm);
/** The parts of the kit that the sheet makes or changes, or why it can't. */
function mechanismMade(): (Edit & { group: string }) | string | null {
  if (!current) {
    return null;
  }
  const kit = generators.readMechanismSheet(formValues(mechanismForm), locale);
  if (typeof kit === "string") {
    return kit;
  }
  try {
    const changing = mechanismChanging;
    if (changing && current.groups?.[changing]?.mechanism) {
      return {
        ...generators.mechanismRebuild(current, changing, kit),
        group: changing,
      };
    }
    const layer = openCutLayer(current);
    if (!layer) {
      return text("icons.locked");
    }
    const [x, y] =
      mechanismAt ?? generators.freeKitAt(current, kit, layer.id, plateShown);
    return generators.mechanismEdit(current, kit, { x, y, layer: layer.id });
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showMechanismPreview = previewSheet(
  mechanismSheet,
  mechanismForm,
  mechanismMade,
);
mechanismForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const base = current;
  sheetDone(mechanismSheet, mechanismForm, mechanismMade(), (made) =>
    base
      ? membersOfGroup(applyAll(base, made.operations).document, made.group)
      : [],
  );
});

// The sheet of a living hinge for a bend: the cuts across the one part selected, as
// long as the middle of the material round the bend, in one step.
const livingSheet = document.querySelector(
  "#living-sheet",
) as HTMLDialogElement;
const livingForm = document.querySelector("#living-form") as HTMLFormElement;
/** The part that the sheet bends. */
let livingPart: string | null = null;
async function openLivingSheet() {
  await generatorsLoaded();
  const [part, ...more] = current ? stillThere(current, selection) : [];
  if (!(current && part) || more.length > 0) {
    return;
  }
  livingPart = part;
  livingForm.innerHTML = generators.livingSheetHtml(locale, {
    thickness: sheetThickness(current),
    kerf: sheetKerf(current),
    length: generators.boxOfIds(current, [part])?.width,
  });
  livingSheet.showModal();
  livingForm.querySelector<HTMLInputElement>('input[name="radius"]')?.focus();
  showLivingPreview();
}
livingForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-living="cancel"]')) {
    livingSheet.close();
  }
});
hideRefusal(livingForm);
/** The cuts of the living hinge that the sheet adds, or why it can't. */
function livingMade(): (Edit & { id: string }) | string | null {
  if (!(current && livingPart)) {
    return null;
  }
  const bend = generators.readLivingSheet(formValues(livingForm), locale);
  if (typeof bend === "string") {
    return bend;
  }
  try {
    return generators.livingHingeEdit(current, livingPart, {
      ...bend,
      thickness: sheetThickness(current),
    });
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showLivingPreview = previewSheet(livingSheet, livingForm, livingMade);
livingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sheetDone(livingSheet, livingForm, livingMade(), (made) => [made.id]);
});

// The sheet that stretches the one path selected at a cut, such as the stakes of a
// cake topper, drawn or imported: longer or shorter, in one step.
const stretchSheet = document.querySelector(
  "#stretch-sheet",
) as HTMLDialogElement;
const stretchForm = document.querySelector("#stretch-form") as HTMLFormElement;
/** The path that the sheet stretches. */
let stretchPath: string | null = null;
async function openStretchSheet() {
  await generatorsLoaded();
  const [path, ...more] = current ? stillThere(current, selection) : [];
  if (!(current && path) || more.length > 0) {
    return;
  }
  stretchPath = path;
  stretchForm.innerHTML = generators.stretchSheetHtml(locale);
  stretchSheet.showModal();
  stretchForm.querySelector<HTMLInputElement>('input[name="by"]')?.focus();
  showStretchPreview();
}
stretchForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-stretch="cancel"]')) {
    stretchSheet.close();
  }
});
hideRefusal(stretchForm);
/** The path stretched as the sheet says, or why it can't; nothing before a length is typed. */
function stretchMade(): Edit | string | null {
  if (!(current && stretchPath)) {
    return null;
  }
  const request = generators.readStretchSheet(formValues(stretchForm), locale);
  if (typeof request === "string") {
    return request;
  }
  try {
    return generators.stretchEdit(current, stretchPath, request);
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showStretchPreview = previewSheet(stretchSheet, stretchForm, stretchMade);
stretchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const path = stretchPath;
  sheetDone(stretchSheet, stretchForm, stretchMade(), () =>
    path ? [path] : [],
  );
});

// The sheet that scales the selection while its slots and tabs keep the thickness of
// the material, as a kit of plates such as a plane, in one step.
const slotsSheet = document.querySelector("#slots-sheet") as HTMLDialogElement;
const slotsForm = document.querySelector("#slots-form") as HTMLFormElement;
/** The objects that the sheet scales. */
let slotsObjects: string[] = [];
async function openSlotsSheet() {
  await generatorsLoaded();
  const objects = current ? stillThere(current, selection) : [];
  if (!current || objects.length === 0) {
    return;
  }
  slotsObjects = objects;
  const thickness = sheetThickness(current);
  slotsForm.innerHTML = generators.slotsSheetHtml(locale, {
    thickness,
    from: generators.slotWidthOf(current, objects, thickness),
  });
  slotsSheet.showModal();
  slotsForm.querySelector<HTMLInputElement>('input[name="scale"]')?.focus();
  showSlotsPreview();
}
slotsForm.addEventListener("click", (event) => {
  if ((event.target as HTMLElement).closest('[data-slots="cancel"]')) {
    slotsSheet.close();
  }
});
hideRefusal(slotsForm);
/** The selection scaled keeping its slots, or why it can't. */
function slotsMade(): Edit | string | null {
  if (!current || slotsObjects.length === 0) {
    return null;
  }
  const wanted = generators.readSlotsSheet(formValues(slotsForm), locale);
  if (typeof wanted === "string") {
    return wanted;
  }
  try {
    return generators.bringSlotsEdit(current, slotsObjects, wanted);
  } catch (error) {
    return refusalWords(error, locale);
  }
}
const showSlotsPreview = previewSheet(slotsSheet, slotsForm, slotsMade);
slotsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const objects = slotsObjects;
  sheetDone(slotsSheet, slotsForm, slotsMade(), () => objects);
});

/** Whether the parts are put together now, which a second click then leaves be. */
let assembling = false;
/**
 * The parts assembled in 3D by their joints, as one step, beside the main process: the
 * panels of each box, each hinge, latch or lock on its box, and plates by their slots and
 * tabs; then the 3D view shows them coming together. Where nothing joins, the window says
 * what joins, and where the drawing changed meanwhile, that it stayed as it is.
 */
async function assembleIn3d() {
  const document = current;
  if (assembling || !document) {
    return;
  }
  assembling = true;
  // The bar above the canvas says that it works, and in the 3D view its button.
  showNestLook({ kind: "assembling", document }, false);
  const button =
    modelControls.querySelector<HTMLButtonElement>("[data-assemble]");
  const label = button?.textContent ?? "";
  if (button) {
    button.disabled = true;
    button.textContent = text("assemble.look");
  }
  let outcome: Awaited<ReturnType<typeof window.app.assemble>>;
  try {
    outcome = await window.app.assemble();
  } finally {
    assembling = false;
    showNestLook(null, false);
    if (button) {
      button.disabled = false;
      button.textContent = label;
    }
  }
  if (outcome === "assembled") {
    await openModelSheet("", true);
  } else {
    tell(text(`assemble.${outcome}`), text(`assemble.${outcome}Detail`));
  }
}
/**
 * The cake topper of a group drawn anew with its new numbers, once the page has read
 * its font, as one step after the operations before it, such as one that keeps a font.
 */
async function changeTopper(
  group: string,
  topper: Topper,
  before: Operation[] = [],
) {
  const document = current;
  const font = await fontFor(topper.fontFamily);
  const letters = font ? topperText(font, topper) : null;
  const made =
    document && letters
      ? topperEdit(document, topper, letters, geometry, { group })
      : null;
  if (made && typeof made !== "string" && current === document) {
    await commit({
      label: made.label,
      operations: [...before, ...made.operations],
    });
  }
}

// The prints of a picture on the O1 (pass-stack.ts): the stack in the inspector, the
// tools of the mask of the pass being edited on the canvas, its mask as a tint over the
// picture or the prints on the material of the board's scan, and a print opened in
// xTool Studio or the picture laid onto its print, through the main process.
/** The one picture selected on a plate of the O1, whose prints the inspector shows. */
function passTarget(shown = current): (DrawObject & { kind: "image" }) | null {
  if (!shown) {
    return null;
  }
  const only = stillThere(shown, selection);
  const picture =
    only.length === 1 ? shown.objects[only[0] as string] : undefined;
  return picture?.kind === "image" && onO1Plate(shown, picture)
    ? picture
    : null;
}
/** The stack's state for the picture selected now: anew for another picture. */
function passUiNow(): PassUi {
  const id = passTarget()?.id ?? "";
  if (id !== passUiOf) {
    passUiOf = id;
    passUi = PASS_UI;
  }
  return passUi;
}
/** The inspection with the stack's state of the page. */
function withPassUi<T extends { readonly passes?: unknown } | null>(
  inspection: T,
): T {
  return inspection?.passes
    ? ({
        ...inspection,
        passes: {
          ...(inspection.passes as object),
          ui: { ...passUiNow(), marks: deviceMarks },
        },
      } as T)
    : inspection;
}
/** The stack and the canvas shown again after a change of the stack's state. */
function passShowAgain() {
  if (current) {
    showInspector(current, stillThere(current, selection));
  }
  repaint();
}
/** Does what a button or a field of the stack asks. */
async function passDo(
  picture: DrawObject & { kind: "image" },
  action: PassAction | null,
): Promise<void> {
  if (!action) {
    return;
  }
  if (action.kind === "edit") {
    passUi = { ...action.ui, note: "" };
    await commit(action.edit);
    return;
  }
  if (action.kind === "ui") {
    passUi = action.ui;
    passShowAgain();
    return;
  }
  if (action.kind === "open") {
    await window.app.printPass(
      action.pass === undefined
        ? { do: "open" }
        : { do: "open", pass: action.pass },
    );
    return;
  }
  const found = await window.app.printPass({ do: "align", id: picture.id });
  passUi = {
    ...passUi,
    note:
      found && typeof found === "object" && "dx" in found
        ? text("pass.aligned", {
            dx: formatNumber(locale, found.dx),
            dy: formatNumber(locale, found.dy),
            turn: formatNumber(locale, found.turn),
            residual: formatNumber(locale, found.residual),
          })
        : found && typeof found === "object" && found.problem === "scan"
          ? text("pass.noScan")
          : text("pass.notAligned"),
  };
  passShowAgain();
}
/** A button of the stack. */
async function passClick(what: string) {
  const picture = passTarget();
  if (picture) {
    await passDo(picture, passAct(picture, what, passUiNow()));
  }
}
/** A field of the stack, changed: a step, or the stack's own state; marked where it can't take what was typed. */
function passChange(input: HTMLInputElement) {
  const picture = passTarget();
  if (!picture) {
    return;
  }
  const row = input.closest<HTMLElement>(".pass")?.dataset.passAt;
  const action = passField(
    picture,
    input.dataset.passField ?? "",
    input.type === "checkbox" ? String(input.checked) : input.value,
    row === undefined ? null : Number(row),
    passUiNow(),
  );
  if (!action) {
    input.setAttribute("aria-invalid", "true");
    return;
  }
  input.removeAttribute("aria-invalid");
  void passDo(picture, action);
}
/** The longer side of the pictures that the canvas shows the masks on, in pixels. */
const PASS_SIDE = 768;
/** The small copies of pictures that the masks show on, by their data, the last few. */
const passPictures = new Map<string, Promise<Pixels | null>>();
/** A small copy of a picture, decoded by the page, of at most a side. */
function passPicture(src: string, side = PASS_SIDE): Promise<Pixels | null> {
  const key = `${side} ${src}`;
  const kept = passPictures.get(key);
  if (kept) {
    return kept;
  }
  const made = (async () => {
    try {
      const bytes = dataUrlBytes(src) as Uint8Array<ArrayBuffer>;
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: src.slice(5, src.indexOf(";")) }),
      );
      const size = smallerSize(bitmap.width, bitmap.height, side);
      const page = new OffscreenCanvas(size.width, size.height);
      const context = page.getContext("2d");
      context?.drawImage(bitmap, 0, 0, size.width, size.height);
      bitmap.close();
      const data = context?.getImageData(0, 0, size.width, size.height).data;
      return data ? { ...size, rgba: new Uint8Array(data.buffer) } : null;
    } catch {
      return null;
    }
  })();
  passPictures.set(key, made);
  if (passPictures.size > 4) {
    passPictures.delete(passPictures.keys().next().value as string);
  }
  return made;
}
/** What the canvas shows over the picture selected, by what it depends on. */
function passKey(
  shown: Document,
  picture: DrawObject & { kind: "image" },
): string {
  const photo = passUi.look ? canvasBed(shown)?.photo : undefined;
  return JSON.stringify([
    picture.id,
    picture.src.length,
    picture.src.slice(-48),
    picture.transform,
    picture.width,
    picture.height,
    picture.passes,
    passUi.active,
    passUi.look,
    photo
      ? [photo.src.length, photo.x, photo.y, photo.width, photo.height]
      : null,
  ]);
}
/** Draws what the canvas shows over the picture selected, made first where it changed. */
function drawPasses(
  shown: Document,
  surface: ReturnType<ReturnType<typeof drawing.surface>["getCanvas"]>,
  shownView: View,
) {
  const picture = passTarget(shown);
  canvas.dataset.passes = picture?.passes ? (passUi.look ?? "mask") : "";
  canvas.dataset.passTool = toolOver(passUi, passUiOf, picture) ?? "";
  if (!picture?.passes) {
    return;
  }
  const key = passKey(shown, picture);
  if (passShown?.key !== key && passMaking !== key) {
    passMaking = key;
    void makePassOverlay(shown, picture, key);
  }
  if (passShown?.id === picture.id) {
    drawPassOverlay(kit, surface, passShown.overlay, shownView);
  }
  // The stroke that the brush draws now, which the mask takes once it is let go.
  const pass = picture.passes.passes[activeOf(picture.passes, passUi)];
  if (passStroke?.id === picture.id && pass) {
    drawPassStroke(
      kit,
      surface,
      {
        transform: picture.transform,
        width: picture.width,
        height: picture.height,
        points: passStroke.points,
        brush: passUi.brush,
        tint: passUi.tool === "brush" ? tintOf(pass) : null,
      },
      shownView,
    );
  }
}
/** Makes what the canvas shows over a picture: the tint of the mask of the pass being edited, or the prints on the material. */
async function makePassOverlay(
  shown: Document,
  picture: DrawObject & { kind: "image" },
  key: string,
) {
  const passes = picture.passes;
  const small = await passPicture(picture.src);
  if (!passes || !small || passMaking !== key) {
    return;
  }
  const size = placedSize(picture);
  let pixels: Pixels;
  // How much of the picture the mask shown covers, in %, for a test to read.
  let share = "";
  if (passUi.look) {
    const photo = canvasBed(shown)?.photo;
    const scan = photo ? await passPicture(photo.src, 2048) : null;
    if (passMaking !== key) {
      return;
    }
    const material =
      scan && photo
        ? scanUnder(
            scan,
            {
              x: photo.x,
              y: photo.y,
              width: photo.width,
              height: photo.height,
            },
            picture,
            false,
            small.width,
            small.height,
          )
        : greyBoard(small.width, small.height);
    pixels = materialLook(
      material,
      passes.passes
        .filter((pass) => !pass.hidden)
        .map((pass) => ({
          ink: pass.ink,
          finish: pass.finish,
          pixels: passPixels(
            small,
            keptPassMask(small, size, pass.mask),
            pass.ink,
            passes.mirror === true,
          ),
        })),
      passUi.look === "white",
    );
  } else {
    const pass = passes.passes[activeOf(passes, passUi)];
    if (!pass) {
      return;
    }
    const mask = keptPassMask(small, size, pass.mask);
    pixels = maskTint(mask, small.width, small.height, tintOf(pass), 120);
    share = String(Math.round(maskShare(mask) * 1000) / 10);
  }
  passShown = {
    key,
    id: picture.id,
    overlay: {
      transform: picture.transform,
      width: picture.width,
      height: picture.height,
      pixels,
    },
  };
  passMaking = null;
  canvas.dataset.passShare = share;
  repaint();
}
/** A press of a tool of the mask on its picture: a colour picked, or a stroke begun; false elsewhere. */
function passDown(event: PointerEvent, shownView: View): boolean {
  const picture = passTarget();
  const share = picture
    ? pictureShare(picture, false, pointIn(event, shownView))
    : null;
  if (!picture?.passes || !share) {
    return false;
  }
  if (passUi.tool === "pick" || passUi.tool === "pick-keep") {
    void passPicture(picture.src).then((small) => {
      const color = small ? colorAt(small, share[0], share[1]) : null;
      // The picture as it is now, with a pick that came in meanwhile.
      const now = passTarget();
      if (color && now?.id === picture.id) {
        void passDo(now, pickEdit(now, passUi, share, color));
      }
    });
    return true;
  }
  passStroke = { id: picture.id, points: [share] };
  canvas.setPointerCapture(event.pointerId);
  liveRedraw();
  return true;
}
canvas.addEventListener("pointermove", (event) => {
  const picture = passStroke && current?.objects[passStroke.id];
  if (!(passStroke && view && picture?.kind === "image")) {
    return;
  }
  // Beyond the picture, the stroke runs on along its edge.
  const local = pictureShare(picture, false, pointIn(event, view), true);
  if (local) {
    passStroke.points.push(local);
    liveRedraw();
  }
});
// A stroke that the system took away, as a gesture of the pen does, makes no step.
canvas.addEventListener("pointercancel", () => {
  if (passStroke) {
    passStroke = null;
    liveRedraw();
  }
});
canvas.addEventListener("pointerup", () => {
  const stroke = passStroke;
  passStroke = null;
  const picture = stroke && current?.objects[stroke.id];
  if (stroke && picture?.kind === "image") {
    const action = passStrokeEdit(picture, passUi, stroke.points);
    void passDo(picture, action);
    // A mask with as many strokes as it takes gets no more: this one goes again.
    if (!action) {
      liveRedraw();
    }
  }
});

// A project made on several devices: the bar of its steps above the canvas, each step
// opening only its device's job in xTool Studio, ticked done by the user; and the sheet
// that measures the offset between two devices once.
// docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
/**
 * What the step bar was written of last; none before the first, which the page asks
 * for as it starts, before it comes to this line.
 */
let stepsAsked: readonly unknown[] | undefined;
/** The bar of the steps as the drawing and the offsets kept have it, hidden for a drawing of one device. */
function showSteps() {
  const bar = document.querySelector<HTMLElement>("#step-bar");
  if (!bar) {
    return;
  }
  // Written anew where the drawing, its offsets, the language or what the bar said
  // changed: every paint asks, and the bar reckons the price of each step.
  const asked = [current, settings.deviceOffsets, locale, stepSaid];
  const html =
    stepsAsked?.length === asked.length &&
    stepsAsked.every((each, at) => each === asked[at])
      ? (bar.dataset.shown ?? "")
      : current
        ? stepBarHtml(current, settings.deviceOffsets, locale, stepSaid)
        : "";
  stepsAsked = asked;
  if (bar.dataset.shown !== html) {
    bar.innerHTML = html;
    bar.dataset.shown = html;
    bar.hidden = html === "";
  }
  if (document.querySelector<HTMLDialogElement>("#offset-sheet")?.open) {
    showOffsetSheet();
  }
}
/** What the bar says of its last alignment to marks, until another of its buttons. */
let stepSaid: StepSaid | undefined;
/**
 * Lays the cut of a step onto the print of the O1 by its marks, where it lies in the X1
 * or the C1, as the sheet of the devices does on the plate of the step, and says on the
 * bar what came of it. The X1's photo lies for the thickness of the drawing's material.
 */
async function alignStep(key: string) {
  const step = current
    ? projectSteps(current).find((each) => each.key === key)
    : undefined;
  if (!(current && step)) {
    return;
  }
  showPlate(step.plate);
  stepSaid = { message: text("laser.aligningMarks"), failed: false };
  showSteps();
  // The thickness of the drawing's material comes from the module of the generators.
  await generatorsLoaded();
  const answer = await window.app.laser.alignMarks(
    sheetThickness(current),
    selection,
  );
  stepSaid = answer.ok
    ? { message: answer.value.message, failed: false }
    : {
        message: laserProblemText(
          answer,
          locale,
          step.device === "c1" ? "c1" : "x1",
        ),
        failed: true,
      };
  showSteps();
}
const stepBar = document.querySelector("#step-bar") as HTMLElement;
stepBar.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const open = target.closest<HTMLElement>("[data-step-open]");
  const offset = target.closest<HTMLElement>("[data-step-offset]");
  const align = target.closest<HTMLElement>("[data-step-align]");
  if (open || offset) {
    stepSaid = undefined;
    showSteps();
  }
  if (align) {
    void alignStep(align.dataset.stepAlign as string);
  } else if (open) {
    // The main process asks first where a step before it on its material isn't done.
    void window.app.workflow({
      type: "open-step",
      key: open.dataset.stepOpen as string,
    });
  } else if (offset) {
    openOffsetSheet(offset.dataset.stepOffset as OffsetPair);
  }
});
stepBar.addEventListener("change", (event) => {
  const target = event.target as HTMLElement;
  const done = target.closest<HTMLInputElement>("[data-step-done]");
  const cutter = target.closest<HTMLSelectElement>("[data-step-cutter]");
  const mat = target.closest<HTMLSelectElement>("[data-step-mat]");
  if (!current) {
    return;
  }
  if (done) {
    const step = projectSteps(current).find(
      (each) => each.key === done.dataset.stepDone,
    );
    if (step) {
      void commit(stepStateEdit(current, step, done.checked ? "done" : "open"));
    }
  } else if (cutter) {
    void commit(
      cutterEdit(
        current,
        Number(cutter.dataset.stepCutter),
        cutter.value === "c1" ? "c1" : "x1",
      ),
    );
  } else if (mat) {
    void commit(
      matEdit(
        current,
        mat.value === "electrostatic" ? "electrostatic" : "adhesive-12",
      ),
    );
  }
});
const offsetSheet = document.querySelector(
  "#offset-sheet",
) as HTMLDialogElement;
const offsetForm = document.querySelector("#offset-form") as HTMLFormElement;
let offsetState: OffsetSheetState = offsetSheetState();
/** The sheet of the offset again, with the numbers typed kept. */
function showOffsetSheet(changes: Partial<OffsetSheetState> = {}) {
  const typed = Object.fromEntries(new FormData(offsetForm));
  offsetState = {
    ...offsetState,
    ...(typeof typed.x === "string" ? { x: typed.x } : {}),
    ...(typeof typed.y === "string" ? { y: typed.y } : {}),
    ...changes,
  };
  offsetForm.innerHTML = offsetSheetHtml(
    offsetState,
    settings.deviceOffsets,
    locale,
  );
}
/** Opens the sheet of the offset on a pair: the one asked, else the pair of the steps, else the O1 and the X1. */
function openOffsetSheet(pair?: OffsetPair) {
  offsetForm.innerHTML = "";
  offsetState = offsetSheetState(
    pair ??
      (current && projectSteps(current).some((step) => step.device === "c1")
        ? "o1>c1"
        : "o1>x1"),
  );
  showOffsetSheet();
  if (!offsetSheet.open) {
    offsetSheet.showModal();
  }
}
offsetForm.addEventListener("change", (event) => {
  const target = event.target as HTMLSelectElement;
  if (
    target.name === "pair" &&
    OFFSET_PAIRS.includes(target.value as OffsetPair)
  ) {
    showOffsetSheet({
      pair: target.value as OffsetPair,
      x: "",
      y: "",
      message: "",
      failed: false,
    });
  }
});
offsetForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const open = target.closest<HTMLElement>("[data-offset-open]");
  if (open) {
    const part = open.dataset.offsetOpen === "cut" ? "cut" : "print";
    void window.app
      .workflow({ type: "offset-test", pair: offsetState.pair, part })
      .then((went) => {
        const answer = went as { file?: string; refused?: string } | null;
        showOffsetSheet(
          answer?.file
            ? {
                message: text("offset.opened", {
                  name: answer.file.split(/[\\/]/).pop() as string,
                }),
                failed: false,
              }
            : {
                message: text("offset.notOpened", {
                  reason: answer?.refused ?? "",
                }),
                failed: true,
              },
        );
      });
  } else if (target.closest("[data-offset-forget]")) {
    void window.app.setSettings({
      deviceOffsets: offsetsWith(
        settings.deviceOffsets,
        offsetState.pair,
        null,
      ),
    });
    showOffsetSheet({ message: text("offset.forgotten"), failed: false });
  } else if (target.closest("[data-offset-close]")) {
    offsetSheet.close();
  }
});
// The numbers read make the offset, by the button or by Enter in their fields.
offsetForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showOffsetSheet();
  const kept = offsetKept(offsetState, settings.deviceOffsets, locale);
  if (kept.offset) {
    void window.app.setSettings({
      deviceOffsets: offsetsWith(
        settings.deviceOffsets,
        offsetState.pair,
        kept.offset,
      ),
    });
  }
  showOffsetSheet({
    x: kept.offset ? "" : offsetState.x,
    y: kept.offset ? "" : offsetState.y,
    message: kept.message,
    failed: kept.offset === null,
  });
  if (!kept.offset) {
    offsetForm.querySelector<HTMLInputElement>('input[name="x"]')?.select();
  }
});

// The guided test of the devices: its panel beside the canvas, whose steps run the
// window's own commands, with the questions that these ask before a device moves. The
// main process keeps where it stands, and the answers of the phone come through it.
const testSection = document.querySelector("#device-test") as HTMLElement;
/** What the panel shows besides: what a command does now, and what the user typed and ticked. */
let testDoing: string | null = null;
let testNote = "";
let testPhoto = false;
let testMessage = "";
/** The step that the panel shows, and whether each device is paired. */
let testShown = "";
let testPaired = { x1: false, c1: false, o1: false };
/** Whether the panel of the tests shows. */
function testsShown(): boolean {
  return tests !== null && tests.shows !== null;
}
/** Takes how the tests stand: the marks of the window by them, and the panel. */
async function takeTests(state: DeviceTestsState): Promise<void> {
  const marked = JSON.stringify(state.marks) !== JSON.stringify(deviceMarks);
  tests = state;
  if (marked) {
    deviceMarks = state.marks;
    if (laserSheet.open) {
      showLaser(laserFields());
    }
    if (current) {
      showLayers(current);
      showInspector(current, stillThere(current, selection));
    }
  }
  if (state.shows !== null) {
    await testPanelLoaded();
  }
  showTests();
}
/** Does something in the guide, and shows how it stands then. */
async function actInTests(action: TestAction): Promise<void> {
  const opens = !testsShown();
  if (action.do === "list" && opens) {
    await pairedForTests();
  }
  await takeTests(await window.app.deviceTests.act(action));
  if (opens !== !testsShown()) {
    fitArtboard();
  }
}
async function pairedForTests(): Promise<void> {
  const { x1, c1, o1 } = await deviceStatuses();
  testPaired = { x1: x1.paired, c1: c1.paired, o1: o1.paired };
}
/** The panel of the tests as it is now, what is typed into its field kept. */
function showTests() {
  const { now, shows } = tests ?? { now: null, shows: null };
  document.body.classList.toggle("device-testing", shows !== null);
  testSection.hidden = shows === null;
  if (!tests || shows === null) {
    testSection.innerHTML = "";
    testShown = "";
    testRuns = false;
    testDoing = null;
    return;
  }
  if (tests.drawing) {
    leaveStart();
  }
  const shown = shows === "test" && now ? `${now.test} ${now.step}` : "list";
  if (shown !== testShown) {
    // Another step: the words that the test has so far, and nothing of the last command.
    testShown = shown;
    testNote = now?.note ?? "";
    testPhoto = false;
    testMessage = "";
    testRuns = false;
    testDoing = null;
    testSection.scrollTop = 0;
    testSection.focus({ preventScroll: true });
  }
  const typing = document.activeElement?.closest("#device-test input");
  const field = typing instanceof HTMLInputElement ? typing : null;
  const caret = field?.type === "text" ? field.selectionStart : null;
  const scrolled = testSection.querySelector(".device-test-body")?.scrollTop;
  testSection.innerHTML = testPanel.deviceTestPanelHtml(
    {
      state: tests,
      paired: testPaired,
      doing: testDoing,
      photo: current?.bed?.photo !== undefined,
      note: testNote,
      keepPhoto: testPhoto,
      message: testMessage,
    },
    locale,
  );
  testSection.querySelector(".device-test-body")?.scrollTo(0, scrolled ?? 0);
  if (field) {
    const again = testSection.querySelector<HTMLInputElement>(
      `input[name="${field.name}"]`,
    );
    again?.focus({ preventScroll: true });
    again?.setSelectionRange?.(caret, caret);
  }
}
/** What a device says as the command of a step ran goes to the step, once it is done; while it runs, the panel says it. */
function tellTest(state: LaserSheetState) {
  if (!testRuns) {
    return;
  }
  testDoing = state.busy ? state.message : null;
  if (!state.busy && state.message) {
    void actInTests({
      do: "said",
      text: state.message,
      failed: state.failed,
    });
  } else {
    showTests();
  }
}
/** Runs the command of the step under way, by the same call as the window's own button. */
async function runTestStep(): Promise<void> {
  const run = tests && testPanel.stepRun(tests);
  if (!run) {
    return;
  }
  testMessage = "";
  if (run.kind === "device") {
    // The sheet of the devices on the device of the step, which stays closed: the
    // panel says what it says.
    laserSheet.close();
    const statuses = await deviceStatuses();
    laserForm.innerHTML = "";
    laserState = {
      ...laserSheetState(
        statuses,
        current ? documentMaterial(current) : null,
        run.device,
        library.materials,
      ),
      adding: false,
    };
    showLaser();
    testRuns = true;
    if (run.device === "x1" && !statuses.x1.paired) {
      // The sheet of an X1 that isn't paired has none of its fields, nor its buttons.
      showLaser({
        message: `X1: ${text("laser.notPaired")}`,
        failed: true,
      });
      return;
    }
    runLaser(run.action);
    return;
  }
  if (run.kind === "job") {
    // The main process asks first where a step before it isn't done, as on the bar.
    const step = current
      ? projectSteps(current).find(
          (each) => machineDevice(each.device) === run.device,
        )
      : undefined;
    if (step) {
      await window.app.workflow({ type: "open-step", key: step.key });
    }
    return;
  }
  if (run.kind === "pass") {
    const picture = Object.values(current?.objects ?? {}).find(
      (object) => object.kind === "image" && object.passes,
    );
    if (picture?.kind === "image" && current) {
      selection = [picture.id];
      showPanel("inspector");
      showInspector(current, selection);
      repaint();
      await passDo(picture, passAct(picture, `pass:${run.act}`, passUiNow()));
      // What aligning said; opening a print says nothing.
      if (passUi.note && run.act === "align") {
        await actInTests({ do: "said", text: passUi.note, failed: false });
      }
    }
    return;
  }
  runCommand(run.id as CommandId);
}
/** Begins the test shown: its drawing in front first, for which it waits while the chat works in another. */
async function startTest(): Promise<void> {
  const waits = setTimeout(() => {
    testMessage = text("deviceTest.waits");
    showTests();
  }, 800);
  const there = await window.app.deviceTests
    .open()
    .finally(() => clearTimeout(waits));
  testMessage = there ? "" : text("deviceTest.waits");
  if (there && tests?.now?.step === 0) {
    await actInTests({ do: "answer", answer: "next" });
  } else {
    showTests();
  }
}
testSection.addEventListener("click", (event) => {
  const act = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-device-test]",
  )?.dataset.deviceTest;
  if (!act) {
    return;
  }
  const [what, of] = act.split(":") as [string, string | undefined];
  if (what === "list" || what === "close") {
    void actInTests({ do: what });
  } else if (what === "show" && of) {
    void actInTests({ do: "show", test: of });
  } else if (what === "forget" && of) {
    void actInTests({ do: "forget", test: of });
  } else if (what === "answer") {
    // A command that still waits for a click on the canvas is given up with its step.
    if (measurePicking) {
      endMeasurePick();
    }
    void actInTests({
      do: "answer",
      answer: of as StepAnswer,
      note: testNote,
      photo: testPhoto,
    });
  } else if (what === "start" || what === "open") {
    void startTest();
  } else if (what === "run") {
    void runTestStep();
  } else if (what === "pair") {
    // Paired in the sheet of the devices, by the button on the device.
    void openLaserSheet().then(() => runLaser("add"));
  } else if (what === "copy" || what === "save") {
    void window.app.deviceTests.report(what).then((went) => {
      testMessage =
        went === true
          ? text(what === "copy" ? "deviceTest.copied" : "deviceTest.saved")
          : (went ?? "");
      showTests();
    });
  }
});
testSection.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "note") {
    testNote = field.value;
  } else if (field.name === "photo") {
    testPhoto = field.checked;
  } else if (field.name === "device") {
    const devices = [
      ...testSection.querySelectorAll<HTMLInputElement>('[name="device"]'),
    ]
      .filter((each) => each.checked)
      .map((each) => each.value as TestDevice);
    void actInTests({ do: "devices", devices });
  }
});
// A device paired or removed in the sheet shows in the panel; a photo that a step took
// offers to be kept with its answer.
laserSheet.addEventListener("close", () => {
  if (testsShown()) {
    void pairedForTests().then(showTests);
  }
});
documents.follow(() => {
  if (testsShown() && testDoing === null) {
    showTests();
  }
});
window.app.onDeviceTests((state) => void takeTests(state));
void window.app.deviceTests.state().then(takeTests);
