/**
 * What the window holds: the drawing and its view, what is selected and dragged, what
 * each panel shows, and the settings of the user. Another module reads each of them as
 * it is now, and changes it by its setter, as only this module may write to its own
 * variables.
 */

import type { BlankRecord } from "../../../shared/blanks/blank-record.ts";
import type {
  DeviceTestsState,
  MarkStates,
} from "../../../shared/device-tests.ts";
import type { BedCamera, BedView } from "../../../shared/document/bed.ts";
import { boxKnown } from "../../../shared/document/check.ts";
import type {
  ConstraintKind,
  Solver,
} from "../../../shared/document/constraints.ts";
import { machineOf } from "../../../shared/document/machines.ts";
import type { LibraryView } from "../../../shared/document/material-library.ts";
import { MATERIALS } from "../../../shared/document/materials.ts";
import type { Document, DrawObject } from "../../../shared/document/model.ts";
import { modulesOn } from "../../../shared/document/x1-rotary.ts";
import { resolveLocale } from "../../../shared/i18n.ts";
import { LIVE_OFF, type LiveStatus } from "../../../shared/live.ts";
import type { Recipe } from "../../../shared/recipes.ts";
import {
  bedViewOf,
  modulesOf,
  type Settings,
} from "../../../shared/settings.ts";
import type { StockRecord } from "../../../shared/stock/stock-record.ts";
import { pathBounds } from "../../canvas/draw.ts";
import type { GridSetting } from "../../canvas/grid.ts";
import type { View } from "../../canvas/view.ts";
import type { ChatMedia } from "../../chat-find.ts";
import type { CheckListState } from "../../check-list.ts";
import {
  DEFAULT_NEST_SPACE,
  DEFAULT_REPEAT,
  type NestSpace,
  type RepeatFields,
} from "../../inspector.ts";
import type { KeptLast } from "../../kept-last.ts";
import { locale, speak } from "../../language.ts";
import type { LaserSheetState } from "../../laser-sheet.ts";
import type { ConstraintMark } from "../../marks.ts";
import { PASS_UI, type PassUi } from "../../pass-stack.ts";
import { SliderHold } from "../../slider-hold.ts";
import { TabPictures } from "../../tab-pictures.ts";
import type { Guide, GuideDrag } from "../../tools/guides.ts";
import { measurementText } from "../../tools/measure.ts";
import { NudgesSent } from "../../tools/nudges.ts";
import type { Draft, Point } from "../../tools/pen.ts";
import type { PointRef } from "../../tools/points.ts";
import { boundsKnown, boundsOf, type NudgeRun } from "../../tools/select.ts";
import type { Box, Edit } from "../../tools/shapes.ts";
import type { TypedAhead } from "../../tools/text.ts";
import type { Handle } from "../../tools/transform.ts";
import { canvas } from "../elements/index.ts";
import { drawing, kit } from "../kit/index.ts";

export const dark = matchMedia("(prefers-color-scheme: dark)");

export let current: Document | undefined;
export function setCurrent(value: Document | undefined): void {
  current = value;
}

/**
 * The tab whose drawing `current` is, which each step by hand names: the main process
 * may show another already, whose ids name other objects.
 */
export let currentTab: number | undefined;
export function setCurrentTab(value: number | undefined): void {
  currentTab = value;
}

// The picture of each tab with a large drawing, taken after each drawing, which shows
// at once when its tab is chosen again, on a layer above the canvas, while the drawing
// itself follows a moment later.
export const pictures = new TabPictures(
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

/** The tab whose document the canvas draws, and the revision of its history. */
export let pictureTab: number | null = null;
export function setPictureTab(value: number | null): void {
  pictureTab = value;
}

export let shownRevision: number | undefined;
export function setShownRevision(value: number | undefined): void {
  shownRevision = value;
}

/** What a picture taken of the canvas now shows. */
export function pictureOf() {
  return {
    revision: shownRevision,
    width: canvas.width,
    height: canvas.height,
    dark: dark.matches,
  };
}

/** The drawing as a nesting of an agent tries it now, which the canvas shows until its step. */
export let looking: Document | null = null;
export function setLooking(value: Document | null): void {
  looking = value;
}

/**
 * The sheets that work on the drawing shown by the ids of its objects and its layers,
 * which name others in every other drawing.
 */
export const drawingSheets = new Set<HTMLDialogElement>();

// Whether the slider of a bent text or of the adjustments of a picture moves, while the
// inspector stays as it is and the canvas shows the text or the picture so far.
export const sliderHold = new SliderHold();

/** The steps of a slider of the adjustments in a row, which undo takes back as one. */
export let sliding: NudgeRun | null = null;
export function setSliding(value: NudgeRun | null): void {
  sliding = value;
}

// The object under the pointer that a click would take while a side, a curve or another
// object is chosen, which the canvas outlines.
export let pickHover: string | null = null;
export function setPickHover(value: string | null): void {
  pickHover = value;
}

export let view: View | undefined;
export function setView(value: View | undefined): void {
  view = value;
}

/** The view as it was fitted by itself, which follows the window until the user moves it. */
export let autoView: View | undefined;
export function setAutoView(value: View | undefined): void {
  autoView = value;
}

/** The ids of the selected objects, in the order of their selection. */
export let selection: string[] = [];
export function setSelection(value: string[]): void {
  selection = value;
}

/**
 * The stack of prints of the one picture selected on the O1 (pass-stack.ts): the pass
 * being edited, its tool on the canvas and the look on the material, for that picture.
 */
export let passUi: PassUi = PASS_UI;
export function setPassUi(value: PassUi): void {
  passUi = value;
}

/** What the user's tests of their devices said of what is marked Experimental. */
export let deviceMarks: MarkStates = {};
export function setDeviceMarks(value: MarkStates): void {
  deviceMarks = value;
}

/** How the guided test of the devices stands, which the page asks for as it starts. */
export let tests: DeviceTestsState | null = null;
export function setTests(value: DeviceTestsState | null): void {
  tests = value;
}

/** Whether a step's command runs, or ran last: what the devices say then goes to the step. */
export let testRuns = false;
export function setTestRuns(value: typeof testRuns): void {
  testRuns = value;
}

/** A stroke of the brush over a picture with print passes, as shares of the picture. */
export let passStroke: {
  readonly id: string;
  readonly points: Point[];
} | null = null;
export function setPassStroke(
  value: { readonly id: string; readonly points: Point[] } | null,
): void {
  passStroke = value;
}

/**
 * The cell of a material test that the last click on the canvas hit, whose values
 * Save as Preset… keeps, while its grid is selected as one; null for none.
 */
export let pickedCell: string | null = null;
export function setPickedCell(value: string | null): void {
  pickedCell = value;
}

// The user's library of materials, for every project, as main keeps it: Promptline's
// until it has said it. The inspector of a material test reads it from the first paint.
export let library: LibraryView = {
  materials: MATERIALS.map((material) => ({
    ...material,
    origin: "built-in" as const,
  })),
  deleted: [],
  restorable: false,
};
export function setLibrary(value: LibraryView): void {
  library = value;
}

/** The drag on the canvas that goes on, which the first drawing already asks for. */
export let gesture: Gesture | null = null;
export function setGesture(value: Gesture | null): void {
  gesture = value;
}

/** The number of the glide of the view; a newer one, or a view set by hand, ends it. */
export let gliding = 0;
export function setGliding(value: typeof gliding): void {
  gliding = value;
}

/**
 * The place in the history of the step of a measurement of the red dot that a click
 * chose there, whose heights the canvas marks until the history goes elsewhere or
 * its panel closes; null for none.
 */
export let heightsAt: number | null = null;
export function setHeightsAt(value: number | null): void {
  heightsAt = value;
}

/** The tab whose menu is open, which its commands act on. */
export let menuTab: number | null = null;
export function setMenuTab(value: number | null): void {
  menuTab = value;
}

/** The path whose points the select tool edits, its parts, and the selected point. */
export let points: {
  id: string;
  d: string;
  parts: Draft[];
  preview: Draft[] | null;
  selected: PointRef | null;
} | null = null;
export function setPoints(
  value: {
    id: string;
    d: string;
    parts: Draft[];
    preview: Draft[] | null;
    selected: PointRef | null;
  } | null,
): void {
  points = value;
}

/** The solver of the constraints, loaded once points are edited the first time. */
export let solver: Solver | null = null;
export function setSolver(value: Solver | null): void {
  solver = value;
}

/**
 * The constraint that waits for a click: a relation for the point that starts the other
 * side, a pair for the other point, symmetric with its other point for the side to
 * mirror about, and a pin on another object for a point of it.
 */
export let relating: {
  kind: ConstraintKind | "pin-on";
  from: number;
  other?: number;
} | null = null;
export function setRelating(
  value: {
    kind: ConstraintKind | "pin-on";
    from: number;
    other?: number;
  } | null,
): void {
  relating = value;
}

/** Why the last constraint of a side failed, shown below its buttons until the next. */
export let constraintProblem: string | null = null;
export function setConstraintProblem(value: string | null): void {
  constraintProblem = value;
}

/** The length that Keep keeps the side of the selected point at, as typed. */
export let constrainLength = "";
export function setConstrainLength(value: typeof constrainLength): void {
  constrainLength = value;
}

/** The angle in degrees that the field of the side holds, for the next angle to another side. */
export let constrainAngle = "90";
export function setConstrainAngle(value: typeof constrainAngle): void {
  constrainAngle = value;
}

/** The distance in mm that the field of the point holds, for the next distance to another point. */
export let constrainDistance = "10";
export function setConstrainDistance(value: typeof constrainDistance): void {
  constrainDistance = value;
}

/** A text just written, which the inspector gives its words once the document has it. */
export let pendingText: string | null = null;
export function setPendingText(value: string | null): void {
  pendingText = value;
}

/**
 * The text that the text tool wrote last, with the key of its step: its first words
 * join that step, so that undo takes the text back as one, and a text emptied before
 * anything else happened leaves no step behind.
 */
export let freshText: { readonly id: string; readonly joins: string } | null =
  null;
export function setFreshText(
  value: { readonly id: string; readonly joins: string } | null,
): void {
  freshText = value;
}

/** What the user typed for a text just written before its field could take it. */
export let typedAhead: TypedAhead | null = null;
export function setTypedAhead(value: TypedAhead | null): void {
  typedAhead = value;
}

/** Whether Space is held over the canvas, so that a drag moves the view with any tool. */
export let spaceHeld = false;
export function setSpaceHeld(value: typeof spaceHeld): void {
  spaceHeld = value;
}

/** The groups that the tree of the objects shows folded. */
export const collapsedGroups = new Set<string>();

/** The marker of the gradient in the inspector that the user selected, if any. */
export let selectedStop: number | null = null;
export function setSelectedStop(value: number | null): void {
  selectedStop = value;
}

/** The marker of the gradient that the pointer moves, on its bar. */
export let draggedStop: {
  index: number;
  bar: HTMLElement;
  moved: boolean;
} | null = null;
export function setDraggedStop(
  value: { index: number; bar: HTMLElement; moved: boolean } | null,
): void {
  draggedStop = value;
}

// The check for the machine: the document it checked last, and what it found.
export const checkButton = document.querySelector(
  "#check",
) as HTMLButtonElement;

export const checkList = document.querySelector("#check-list") as HTMLElement;

/** How many places the check lists no more, and the place of a finding that it shows. */
export let checkState: CheckListState = {};
export function setCheckState(value: CheckListState): void {
  checkState = value;
}

/** Where the place of a finding is, which the canvas rings, while the list shows it. */
export let findingSpot: [number, number] | null = null;
export function setFindingSpot(value: [number, number] | null): void {
  findingSpot = value;
}

/** The path that the pen draws, until it ends. */
export const pen: {
  draft: Draft | null;
  dragging: boolean;
  hover: Point | null;
} = {
  draft: null,
  dragging: false,
  hover: null,
};

export const measure = (d: string) => pathBounds(kit, d);

/** The box of an object on the artboard as the canvas measures it, one function for the counts to keep their silhouettes by. */
export const measuredBox = (object: DrawObject) => boundsOf(object, measure);

/**
 * The box of an object as the canvas measures it, or, where it hasn't yet, as the
 * thread that read its project worked it out: what asks only which objects may reach
 * somewhere needn't wait until the canvas has read the paths of all of them.
 */
export const nearBox = (object: DrawObject) => {
  const measured = boundsKnown(object, measure);
  return measured === undefined
    ? (boxKnown(object) ?? measuredBox(object))
    : measured;
};

/** The settings of the app, which the sheet of the settings changes. */
export let settings: Settings = await window.app.settings();
export function setSettings(value: Settings): void {
  settings = value;
}

speak(resolveLocale(settings.language, navigator.language));

/** The grid: shown or not, its spacing, and whether drawing and moving snap to it. */
export let gridSetting: GridSetting = "auto";
export function setGridSetting(value: GridSetting): void {
  gridSetting = value;
}

export let gridShown = true;
export function setGridShown(value: typeof gridShown): void {
  gridShown = value;
}

/** Whether the canvas shows only the outlines, as hairlines. */
export let outlineView = false;
export function setOutlineView(value: typeof outlineView): void {
  outlineView = value;
}

/** Whether the canvas shows the design made of its material, for a customer to see. */
export let materialView = false;
export function setMaterialView(value: typeof materialView): void {
  materialView = value;
}

/**
 * What the canvas shows of the bed, the photo or the scan and what was found on it, as
 * the toggles of the status bar left it for every drawing; the phone follows it.
 */
export let bedView: BedView = bedViewOf(settings);
export function setBedView(value: BedView): void {
  bedView = value;
}

/** Their toggles in the status bar, which each frame of the canvas shows. */
export const photoButton = document.querySelector(
  "#toggle-photo",
) as HTMLButtonElement;

export const foundButton = document.querySelector(
  "#toggle-found",
) as HTMLButtonElement;

/** The live video of the X1: how it stands, and how its pictures come. */
export let liveStatus: LiveStatus = LIVE_OFF;
export function setLiveStatus(value: LiveStatus): void {
  liveStatus = value;
}

/** Whether the canvas shows the live video under the drawing, and the sheet its picture. */
export let liveOnCanvas = false;
export function setLiveOnCanvas(value: typeof liveOnCanvas): void {
  liveOnCanvas = value;
}

export let liveInSheet = false;
export function setLiveInSheet(value: typeof liveInSheet): void {
  liveInSheet = value;
}

/** The camera live, one at a time, as the bar of the canvas and the sheet choose it. */
export let liveCamera: BedCamera = "far";
export function setLiveCamera(value: BedCamera): void {
  liveCamera = value;
}

/** The camera whose picture the layer of the canvas shows now, as the worker says. */
export let liveDrawn: BedCamera | null = null;
export function setLiveDrawn(value: BedCamera | null): void {
  liveDrawn = value;
}

/** The layer of the canvas that the worker draws the video on, under the drawing. */
export const liveLayer = document.querySelector(
  "#live-layer",
) as HTMLCanvasElement;

/** The quick actions over the field of the chat, as they were last shown. */
export const quickBox = document.querySelector(".quick-actions") as HTMLElement;

/** The start page of an empty tab, and the tabs where it was put aside. */
export const startPage = document.querySelector("#start-page") as HTMLElement;

export let startShown = false;
export function setStartShown(value: typeof startShown): void {
  startShown = value;
}

/** The user's blanks, which hold for every project. */
export let blanks: BlankRecord[] = [];
export function setBlanks(value: BlankRecord[]): void {
  blanks = value;
}

/** The user's stock, which holds for every project. */
export let stock: StockRecord[] = [];
export function setStock(value: StockRecord[]): void {
  stock = value;
}

/** The recipes of the chat, the newest first. */
export let recipes: Recipe[] = [];
export function setRecipes(value: Recipe[]): void {
  recipes = value;
}

export let snapping = true;
export function setSnapping(value: typeof snapping): void {
  snapping = value;
}

/** The line that the tool Measure measures, from where it went down to where it is. */
export let measuring: {
  from: readonly [number, number];
  to: readonly [number, number];
} | null = null;
export function setMeasuring(
  value: {
    from: readonly [number, number];
    to: readonly [number, number];
  } | null,
): void {
  measuring = value;
}

/** Shows the distance and the angle of the measure in the status bar, while the tool is chosen. */
export function showMeasured() {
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
export let guides: Guide[] = [];
export function setGuides(value: Guide[]): void {
  guides = value;
}

export let shownTab: number | null = null;
export function setShownTab(value: number | null): void {
  shownTab = value;
}

/** Those that the drawing doesn't show yet, from which the next one starts. */
export const nudgesSent = new NudgesSent();

export type Gesture =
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

/**
 * The point under the pointer while snapping is on: a corner, a point of a path or a
 * middle of another object within six pixels, marked by a square; else on the nearest
 * line of the grid.
 */
export let snapMark: [number, number] | null = null;
export function setSnapMark(value: [number, number] | null): void {
  snapMark = value;
}

// Cropping a picture: its button starts it, a drag frames the part to keep, Escape ends it.
export let cropping: string | null = null;
export function putCropping(value: string | null): void {
  cropping = value;
}

// The guides of the rulers: a drag out of the top ruler places a horizontal one, out
// of the left ruler a vertical one; a guide dragged back onto a ruler goes away. They
// land on the grid while snapping is on, else on a tenth of a mm.
export let guideDrag: GuideDrag | null = null;
export function setGuideDrag(value: GuideDrag | null): void {
  guideDrag = value;
}

/** A picture or a file of the chat, with its row in the chat and its place in a slideshow. */
export interface ChatMediaRow {
  readonly item: ChatMedia;
  readonly row: HTMLElement;
  readonly slide: number;
}

export let media: ChatMediaRow[] = [];
export function setMedia(value: ChatMediaRow[]): void {
  media = value;
}

/** The picture that the sheet shows large, by its place among the pictures; null for all. */
export let mediaShown: number | null = null;
export function setMediaShown(value: number | null): void {
  mediaShown = value;
}

export const mediaPictures = () =>
  media.filter((each) => each.item.kind === "picture");

/** How many files of the user are on their way into the drawing. */
export let filesComing = 0;
export function setFilesComing(value: typeof filesComing): void {
  filesComing = value;
}

// A right click on a layer opens its menu: select its objects, duplicate it, merge it down.
export let menuLayer: string | null = null;
export function setMenuLayer(value: string | null): void {
  menuLayer = value;
}

// What the next click on the canvas takes for an object, after its button in the
// inspector: a side of a path that it follows, another object whose centre it keeps, a
// curve that a text runs along, or an object whose radius a text takes. One choice at a
// time: another button, or a choice on the bed, takes the place of the one before.
export interface CanvasPick {
  readonly kind: "follow" | "centre" | "along" | "arcFrom";
  /** The object that waits for the click. */
  readonly id: string;
}

export let canvasPick: CanvasPick | null = null;
export function setCanvasPick(value: CanvasPick | null): void {
  canvasPick = value;
}

/** The mark of where an object that follows would go on the side under the pointer. */
export let followHover: ConstraintMark | null = null;
export function setFollowHover(value: ConstraintMark | null): void {
  followHover = value;
}

// The click on a blank on the scan under the drawing that Trace blank waits for: the
// blank is traced exactly along its rim, the canvas showing it grow, and the sheet
// says what came of it.
export let tracePicking = false;
export function setTracePicking(value: typeof tracePicking): void {
  tracePicking = value;
}

/**
 * Where the last right click on the canvas was, in mm: the hole or the part of a path
 * there is the one that the menu fills or removes.
 */
export let menuPoint: [number, number] | null = null;
export function setMenuPoint(value: [number, number] | null): void {
  menuPoint = value;
}

// How many plates the view shows side by side, beside the sheet; 0 while it is closed.
export let orderShown = 0;
export function setOrderShown(value: typeof orderShown): void {
  orderShown = value;
}

// Shapes made of shapes, and contours at a distance, which CanvasKit computes.
/** The distance of the contour, as the user typed it last. */
export let contourDistance = "2";
export function setContourDistance(value: typeof contourDistance): void {
  contourDistance = value;
}

/** The gap that Space spaces the selection by, as typed. */
export let spacingGap = "5";
export function setSpacingGap(value: typeof spacingGap): void {
  spacingGap = value;
}

export let spreadCount = "3";
export function setSpreadCount(value: typeof spreadCount): void {
  spreadCount = value;
}

/** The radius that Round rounds the corners of paths by, as typed. */
export let roundRadius = "2";
export function setRoundRadius(value: typeof roundRadius): void {
  roundRadius = value;
}

export let repeatFields: RepeatFields = DEFAULT_REPEAT;
export function setRepeatFields(value: RepeatFields): void {
  repeatFields = value;
}

/** The space that the nestings of the window keep, as typed last. */
export let nestSpace: NestSpace = DEFAULT_NEST_SPACE;
export function setNestSpace(value: NestSpace): void {
  nestSpace = value;
}

/** The picture that this window made larger by Lanczos, as the tiles of the model failed. */
export let upscaledLocally: string | null = null;
export function setUpscaledLocally(value: string | null): void {
  upscaledLocally = value;
}

export let laserState: LaserSheetState | null = null;
export function setLaserState(value: LaserSheetState | null): void {
  laserState = value;
}

/** The modules that run the layers of the drawing where they name none, as those of the settings work on it. */
export function modulesHere() {
  return modulesOn(current?.artboard, modulesOf(settings));
}

/** The machine whose working area the artboard of the document is. */
export function documentMachine(): string | undefined {
  return current
    ? machineOf(current.artboard, settings.machines)?.id
    : undefined;
}

// Whether the next click on the canvas says where the red dot of the X1 measures, as
// in xTool Studio: the head moves there, measures and moves back.
export let measurePicking = false;
export function setMeasurePicking(value: typeof measurePicking): void {
  measurePicking = value;
}

// The points clicked so far where the red dot measures several, up to MAX_HEIGHTS,
// which the canvas marks; null where one click measures at once.
export let measurePoints: Point[] | null = null;
export function setMeasurePoints(value: Point[] | null): void {
  measurePoints = value;
}

/** The view before the sheet showed the plate of the inserts, which a cancel brings back. */
export let inlayViewBefore: View | undefined;
export function setInlayViewBefore(value: View | undefined): void {
  inlayViewBefore = value;
}

/** Whether the panel of the tests shows. */
export function testsShown(): boolean {
  return tests !== null && tests.shows !== null;
}
