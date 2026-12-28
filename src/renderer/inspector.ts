/**
 * The inspector: the exact values of the selection in mm, which the user changes by
 * typing, each change one step of the history. As plain functions, so that the tests
 * run them without a page.
 */

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ChevronDown,
  Cpu,
  Crosshair,
  type IconNode,
  Link2,
  Mountain,
  Sparkles,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  SquaresUnite,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignStart,
  Unlink2,
  X,
} from "lucide";
import { model3dOf, modelDepth } from "../shared/crystal/model3d.ts";
import type { DeviceMark, MarkStates } from "../shared/device-tests.ts";
import {
  ALIGNMENTS,
  type Alignment,
  DISTRIBUTIONS,
} from "../shared/document/align.ts";
import {
  MAX_ASSEMBLY_THICKNESS,
  placedOf,
  withThickness,
} from "../shared/document/assembly.ts";
import {
  type BoxSize,
  boxRebuild,
  boxRefusal,
  selectedBox,
} from "../shared/document/box.ts";
import type { SideConstraint } from "../shared/document/constraints.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_FILLS,
  CRYSTAL_FORMS,
  CRYSTAL_SHAPES,
  type CrystalBlock,
  crystalArtboard,
  crystalOf,
  crystalProblem,
  FORM_DEPTH,
  isCrystal,
  LOOK_RANGES,
} from "../shared/document/crystal.ts";
import {
  bedAway,
  CUP_ENDS,
  CUP_GRIPS,
  CUP_RANGES,
  type CupEnd,
  type CupGrip,
  cupArtboard,
  cupDiameters,
  cupOf,
  cupProblem,
  isRotary,
  movedCup,
  narrower,
  ROTARY,
  X1_ROTARY,
} from "../shared/document/cup.ts";
import { bySteps } from "../shared/document/device-cost.ts";
import { boxAround, dimensionsOf } from "../shared/document/dimension.ts";
import {
  HALFTONE_CELL,
  linesOf,
  RASTER_MODES,
} from "../shared/document/dither.ts";
import { blankOn, turnedBlank } from "../shared/document/document-blank.ts";
import { stockCalled, stockOn } from "../shared/document/document-stock.ts";
import { fitPair } from "../shared/document/fit-text.ts";
import {
  CARD_FOLDS,
  type CardFold,
  type Folding,
  foldingProblem,
  foldingRebuild,
  selectedFolding,
} from "../shared/document/folding.ts";
import {
  evaluate,
  type FormulaError,
  isFormula,
} from "../shared/document/formula.ts";
import {
  type Generator,
  generatorPath,
  generatorProblem,
  type Part,
} from "../shared/document/generator.ts";
import type { Gradient } from "../shared/document/gradient.ts";
import { pictureSize } from "../shared/document/image.ts";
import { hasInlayShape } from "../shared/document/inlay.ts";
import { cutOrderEdit, jobTime, spokenTime } from "../shared/document/job.ts";
import { joinable } from "../shared/document/join.ts";
import {
  type FontOf,
  lackingIn,
  lackingText,
} from "../shared/document/lacking.ts";
import { processLengths } from "../shared/document/length.ts";
import {
  lettersOf,
  lettersWidth,
  selectedTopper,
  type Topper,
  topperProblem,
} from "../shared/document/letters.ts";
import {
  allMachines,
  isO1,
  MACHINE_RANGES,
  MACHINES,
  MAX_OWN_MACHINES,
  type Machine,
  machineOf,
  newOwnMachine,
} from "../shared/document/machines.ts";
import { partsApart, roundSelected } from "../shared/document/measure.ts";
import {
  type Mechanism,
  selectedMechanism,
} from "../shared/document/mechanism.ts";
import {
  type Artboard,
  backAt,
  type Crystal,
  type CrystalLook,
  type Cup,
  type Document,
  type DrawObject,
  type Generated,
  type Group,
  type Id,
  isReserved,
  ownPlateMachine,
  type Picture,
  PLATE_MACHINES,
  plateArtboard,
  plateNameOf,
  platesOf,
  SIDE_ALIGNS,
  SIDE_FLIPS,
  type SideAlign,
  type SideFlip,
  type Style,
} from "../shared/document/model.ts";
import {
  MAX_NEST_SPACE,
  NEST_GAP,
  NEST_MARGIN,
} from "../shared/document/nest.ts";
import {
  applyAll,
  type ObjectPatch,
  type Operation,
} from "../shared/document/operations.ts";
import {
  FORMULA_KEYS,
  type FormulaKey,
  formulaEdit,
  valuesOf,
} from "../shared/document/parametric.ts";
import {
  backEdit,
  oneSideEdit,
  twoSidedProblem,
} from "../shared/document/plate-sides.ts";
import {
  artboardOperations,
  movedBy,
  placesOf,
  plateMachineEdit,
} from "../shared/document/plates.ts";
import { atPpi, PICTURE_PPI, ppiOf } from "../shared/document/ppi.ts";
import type { Price } from "../shared/document/price.ts";
import { partsOf } from "../shared/document/refs.ts";
import { type Repeat, repeatProblem } from "../shared/document/repeat.ts";
import { nameOf } from "../shared/document/scale.ts";
import { drawingSheet, sheetName } from "../shared/document/shared-sheet.ts";
import { objectSharpness, srcPixels } from "../shared/document/sharpness.ts";
import { backOf } from "../shared/document/sides.ts";
import {
  isSingleLine,
  SINGLE_LINE_FAMILIES,
} from "../shared/document/single-line.ts";
import { largeParts } from "../shared/document/split-ask.ts";
import { type Tabs, tabsProblem } from "../shared/document/tabs.ts";
import {
  FONT_FAMILY,
  LINE_HEIGHT,
  TEXT_ALIGNS,
} from "../shared/document/text.ts";
import { resizedPatch, scaleAbout } from "../shared/document/transform.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  plateTitle,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import { formatDollars } from "../shared/picture-models.ts";
import { type Adjust, adjustHtml, adjustOf } from "./adjust.ts";
import { type BendDirection, bendOf, MAX_BEND } from "./bend.ts";
import type { Task } from "./commands.ts";
import { markHtml } from "./device-mark.ts";
import { type FitsState, fitsHtml } from "./fits-view.ts";
import { formulaRefusal } from "./formula-refusals.ts";
import { gradientEditorHtml } from "./gradient-editor.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import { boxWords, shownName } from "./object-name.ts";
import { type PassStack, passStackHtml, passStackOf } from "./pass-stack.ts";
import { priceHtml } from "./price-view.ts";
import { BOOLEAN_OPS } from "./tools/boolean.ts";
import {
  boundsOf,
  moveEdit,
  type PathBounds,
  stillThere,
} from "./tools/select.ts";
import type { Box, Edit } from "./tools/shapes.ts";
import {
  angleOf,
  resizeEdit,
  rotateEdit,
  type TransformPath,
  transformEdit,
} from "./tools/transform.ts";
import { workOf } from "./tools/work.ts";
import { type WorkRow, workRow, workRowHtml } from "./work-row.ts";

/** The fields of the inspector, by what they change. */
export const FIELD_KEYS = [
  "x",
  "y",
  "width",
  "height",
  "roundDiameter",
  "cornerRadius",
  "fill",
  "stroke",
  "strokeWidth",
  "rotation",
  "pointX",
  "pointY",
  "text",
  "fontSize",
  "capHeight",
  "letterSpacing",
  "lineHeight",
  "arc",
  "tabs",
  "tabWidth",
  "threshold",
  "brightness",
  "contrast",
  "gamma",
  "sharpen",
  "linesPerMm",
  "cell",
  "sides",
  "points",
  "radius",
  "outer",
  "inner",
  "slit",
  "bridge",
  "spacing",
  "teeth",
  "module",
  "bore",
  "material",
  "slots",
  "slotStep",
  "slotDepth",
  "boardLength",
  "boardBreadth",
  "tails",
  "tailDepth",
  "tailAngle",
  "screw",
  "screwLength",
  "nut",
  "nutThickness",
  "nutAt",
  "tagLength",
  "tagBreadth",
  "tagCorner",
  "hole",
  "diameter",
  "scallops",
  "slotLength",
  "slotWidth",
  "columns",
  "rows",
  "knob",
  "seed",
  "frame",
  "boxWidth",
  "depth",
  "boxHeight",
  "thickness",
  "finger",
  "kerf",
  "foldLength",
  "foldWidth",
  "foldHeight",
  "board",
  "glueFlap",
  "cardWidth",
  "cardHeight",
  "artboardWidth",
  "artboardHeight",
  "cupTop",
  "cupBottom",
  "cupHandle",
  "machineName",
  "machineFinest",
  "machineLines",
  "topperText",
  "topperHeight",
  "stakes",
  "stakeLength",
  "stakeWidth",
  "point",
  "crystalDepth",
  "crystalMargin",
  "crystalPitch",
  "crystalLayer",
  "crystalZ",
  "crystalReach",
  "crystalDensity",
  "crystalLayers",
  "partThickness",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export interface Field {
  readonly key: FieldKey;
  readonly label: string;
  readonly value: string;
  readonly kind: "mm" | "color" | "deg" | "text";
  /** The formula of the field, which it shows in place of its value. */
  readonly formula?: string;
  /** What it shows while it is empty. */
  readonly placeholder?: string;
}

/** A parameter of the document as the inspector lists it. */
export interface ParameterRow {
  readonly name: string;
  readonly expression: string;
  /** Its value, as the language writes it, or why it has none. */
  readonly value: string;
}

/** A button below the fields, such as a size of the artboard, by what it does. */
export interface Action {
  readonly act: string;
  readonly label: string;
  /** Whether it shows what is set now, as a preset that matches the artboard. */
  readonly pressed?: boolean;
  /** The icon that stands for it, its name its tooltip. */
  readonly icon?: IconNode;
  /** Whether its icon stands before its name, among the buttons with names, rather than alone. */
  readonly labelled?: boolean;
  /** Whether it is a checkbox that the next action reads, rather than a button. */
  readonly check?: boolean;
  /** What it does, as its tooltip says. */
  readonly hint?: string;
}

/**
 * The button that nests within one sheet that the O1 and the cutter of the drawing
 * both take, named with the sheet's size, where the drawing has a plate on the O1's
 * board; none elsewhere.
 */
function sheetActions(document: Document, locale: Locale): Action[] {
  const boards = Array.from(
    { length: platesOf(document) },
    (_, plate) => plateArtboard(document, plate).machine,
  ).some((machine) => machine === "o1" || machine === "o1-small");
  if (!boards) {
    return [];
  }
  const sheet = drawingSheet(document);
  const text = textOf(locale);
  return [
    {
      act: "nest:sheet",
      label: text("inspector.nestSheet", {
        machines: sheetName(sheet, text("laser.boardSmall")),
        width: formatNumber(locale, sheet.width),
        height: formatNumber(locale, sheet.height),
      }),
    },
  ];
}

/** What the actions of the inspector do, by their names, as their tooltips say; each action has one here or its own. */
const ACT_HINTS: Readonly<Partial<Record<string, MessageKey>>> = {
  swap: "hint.swap",
  "remove-machine": "hint.removeMachine",
  nest: "hint.nest",
  "nest:turn": "hint.nestTurn",
  "nest:sheet": "hint.nestSheet",
  "contour:holes": "hint.contourHoles",
  "fit-text": "hint.fitText",
  "fit-text:lines": "hint.fitTextLines",
  "letters:stencil": "hint.lettersStencil",
  "letters:weld": "hint.lettersWeld",
  "letters:bar": "hint.lettersBar",
  "topper:bar": "hint.topperBar",
  "outline-stroke": "hint.outlineStroke",
  code: "hint.code",
  lettering: "hint.lettering",
  names: "hint.names",
  "box:lid": "hint.boxLid",
  "box:outer": "hint.boxOuter",
  "box:hinged": "hint.boxHinged",
  "mechanism:edit": "hint.mechanismEdit",
  "raster:none": "hint.rasterNone",
  "raster:grey": "hint.rasterGrey",
  "raster:threshold": "hint.rasterThreshold",
  "raster:floyd-steinberg": "hint.rasterFloyd",
  "raster:atkinson": "hint.rasterAtkinson",
  "raster:jarvis": "hint.rasterJarvis",
  "raster:stucki": "hint.rasterStucki",
  "raster:ordered": "hint.rasterOrdered",
  "raster:halftone": "hint.rasterHalftone",
  "raster:compare": "hint.rasterCompare",
  "raster:invert": "hint.rasterInvert",
  "raster:levels": "hint.rasterLevels",
  "raster:optimize": "hint.rasterOptimize",
  trace: "hint.trace",
  vectorize: "hint.vectorize",
  layered: "hint.layered",
  "trace:colors": "hint.traceColors",
  crop: "hint.crop",
  background: "hint.removeBackground",
  depth: "hint.depthMap",
  "depth:picture-model": "hint.depthPictureModel",
  "depth:local": "hint.depthLocal",
};

/** The icons of the operations of shapes, for their buttons. */
const BOOLEAN_ICONS: Record<string, IconNode> = {
  union: SquaresUnite,
  subtract: SquaresSubtract,
  intersect: SquaresIntersect,
  exclude: SquaresExclude,
};

/** The icons of the sides that a text lines up on. */
const TEXT_ALIGN_ICONS: Record<string, IconNode> = {
  left: TextAlignStart,
  center: TextAlignCenter,
  right: TextAlignEnd,
};

/** Rows of buttons that each choose one, below a title. */
interface Choices {
  readonly title: string;
  /** Whether its buttons each do something, as opening a sheet, rather than choose one. */
  readonly acts?: boolean;
  /** The mark of what no device ran yet, and why it has it, as the tooltip of its tag says. */
  readonly untried?: { readonly mark: DeviceMark; readonly hint: string };
  readonly rows: readonly (readonly Action[])[];
}

export interface Inspection {
  /** What is selected, which decides the buttons in sight: none for the artboard. */
  readonly kind?: "text" | "shape" | "image" | "several" | "part";
  /** Whether the selection can become a rubber stamp, which "More …" offers. */
  readonly stamp?: boolean;
  /** Whether every selected object only helps to draw, as its button shows it. */
  readonly helper?: boolean;
  /** Whether every selected object keeps an area of the material free. */
  readonly reserved?: boolean;
  /** How the one selected text bends, with the radius of its arc as its field shows it. */
  readonly bend?: {
    readonly direction: BendDirection;
    readonly degrees: number | null;
    readonly radius: string;
    /** The object whose radius the text takes, as its row and field show it. */
    readonly arcFrom?: { readonly label: string; readonly offset: string };
    /** The curve that the text runs along instead, as its row and fields show it. */
    readonly along?: {
      readonly label: string;
      readonly at: string;
      readonly offset: string;
      readonly flip: boolean;
    };
  };
  readonly title: string;
  readonly detail: string;
  /** What the machine does with the selection, the first row, which changes it. */
  readonly work?: WorkRow;
  readonly fields: readonly Field[];
  readonly actions?: readonly Action[];
  /**
   * The crystal that the artboard is the front of, or how the selection lies inside it:
   * rows of buttons that each choose one, such as its shape or a form.
   */
  readonly crystal?: Choices;
  /** How the rotary attachment of the X1 holds the cup that the artboard is the surface of. */
  readonly rotary?: Choices;
  /** The blank that the artboard lies on, and the user's blanks to take one of. */
  readonly blank?: Choices;
  /** The sheet or the offcut of the stock that the drawing is cut from, and what it does with the stock. */
  readonly stock?: Choices;
  /** The title of the buttons of the actions that are icons, such as the lines of a text. */
  readonly iconsTitle?: string;
  /** A note below the fields, such as what the artboard is. */
  readonly hint?: string;
  /**
   * The pixels per inch of a picture at its size: whether it keeps 500, and the button
   * that brings it to 500 where it doesn't.
   */
  readonly ppi?: { readonly text: string; readonly act?: "ppi" };
  /** A warning above the buttons, such as a picture too coarse for its size, with the button that helps where one does. */
  readonly warning?:
    | { readonly text: string }
    | { readonly text: string; readonly act: string; readonly label: string };
  /** The list of the materials as options, which the artboard chooses from as the layers do. */
  readonly materials?: string;
  /** The font of a text, which its button shows and its list changes. */
  readonly font?: string;
  /** The distance of a contour around the selection, as the field shows it. */
  readonly contour?: string;
  /** Whether the selection has a picture, whose contour can cut its holes too, as the box beside its buttons says. */
  readonly contourHoles?: boolean;
  /** The width of the bridges and connectors of the letters of one text or path, and whether they have islands to hold. */
  readonly letters?: { readonly width: string; readonly islands: boolean };
  /** The radius that the corners of the selected paths are rounded by, as typed. */
  readonly corners?: string;
  /** Whether the ends of the selected paths meet, so that they join into one. */
  readonly join?: boolean;
  /** The numbers of a repeat of the selection, as its fields show them. */
  readonly repeat?: RepeatFields;
  /** How many to spread along the side that the one object follows, as typed last. */
  readonly spread?: string;
  /** The parameters of the document, below the artboard. */
  readonly parameters?: readonly ParameterRow[];
  /** The gap that the selection of two or more is spaced by, as its field shows it. */
  readonly spacing?: string;
  /** The space that a nesting of the selection keeps, as its fields show it, and the least gap that its kerf needs. */
  readonly nest?: { readonly space: NestSpace; readonly least: number };
  /** The buttons that align the selection, or distribute it where it has three or more. */
  readonly align?: readonly Alignment[];
  /** What the buttons that align line up on, as their title says. */
  readonly alignTitle?: string;
  /** Whether the selection holds a text, which a series of names fills. */
  readonly series?: boolean;
  /** How many more of the selected part fit onto the free material, as counted so far. */
  readonly fits?: FitsState;
  /** The gradient of one shape, or null for its plain fill; absent for text and several. */
  readonly gradient?: { readonly value: Gradient | null };
  /** The length of the paths that the machine follows, by process: of the selection, or of the document without one. */
  readonly lengths?: readonly {
    readonly label: string;
    readonly value: string;
  }[];
  /** Whether the layers that cut may be put in a better order: inside out, short moves. */
  readonly cutOrder?: boolean;
  /** Whether the artboard is the C1's, whose contour section fills a sticker sheet and adds peel tabs. */
  readonly cutter?: boolean;
  /** Whether the selection has shapes that an inlay can be made of, which its button makes. */
  readonly inlay?: boolean;
  /** Whether the selection has a size, which dimension lines can show. */
  readonly dimension?: boolean;
  /** Whether dimension lines show its size already, which the button takes away. */
  readonly dimensioned?: boolean;
  /** The price of the job, with nothing selected, as the window reckons it from the settings. */
  readonly price?: Price;
  /** The currency of the price, as the settings name it; EUR without one. */
  readonly currency?: string;
  /** What the one object follows, as the inspector says it, or null for none yet. */
  readonly follow?: {
    readonly label: string | null;
    /** The share of the side in percent and the distance across it in mm, as the fields show them. */
    readonly at?: string;
    readonly offset?: string;
    /** The angle to the side in degrees, or empty for one that keeps its own. */
    readonly turn?: string;
    /** What the one object keeps its centre on, as the inspector says it. */
    readonly centre?: string;
  };
  /** The sliders of the adjustments of one engraved picture, with Reset. */
  readonly adjust?: Adjust;
  /** The prints of one picture on a plate of the O1, each on the same place (pass-stack.ts). */
  readonly passes?: PassStack;
  /** The constraints of one path, each as the list says it, with what removes it. */
  readonly constraints?: readonly {
    readonly from: number;
    readonly kind: string;
    readonly label: string;
  }[];
}

/** A constraint of a path as the list of the inspector says it, its sides and points counted from 1. */
export function constraintLabel(
  constraint: SideConstraint,
  locale: Locale = "en",
  /** The name of the object that a pin holds the point on. */
  on?: string,
): string {
  const text = textOf(locale);
  const number = (value: number) =>
    formatNumber(locale, String(Math.round(value * 100) / 100));
  const key =
    constraint.on && on !== undefined
      ? "constraints.item.pinOn"
      : `constraints.item.${constraint.kind}`;
  return text(key as MessageKey, {
    side: constraint.from + 1,
    point: constraint.from + 1,
    other: (constraint.other ?? 0) + 1,
    axis: (constraint.axis ?? 0) + 1,
    length: number(constraint.length ?? 0),
    angle: number(Math.abs(constraint.angle ?? 0)),
    name: on ?? "",
  });
}

/** The numbers of a repeat as its fields show them, before they are read. */
export interface RepeatFields {
  readonly columns: string;
  readonly rows: string;
  readonly gap: string;
  readonly count: string;
  readonly radius: string;
}

/** A row of three, 5 mm apart; six around a circle of 30 mm. */
export const DEFAULT_REPEAT: RepeatFields = {
  columns: "3",
  rows: "1",
  gap: "5",
  count: "6",
  radius: "30",
};

/** The space of a nesting as its fields show it, before it is read: between the parts, and to the edges of the artboard. */
export interface NestSpace {
  readonly gap: string;
  readonly margin: string;
}

/** The space that a nesting keeps unless the user types another, in mm. */
export const DEFAULT_NEST_SPACE: NestSpace = {
  gap: String(NEST_GAP),
  margin: String(NEST_MARGIN),
};

/** The space of a nesting in mm from its fields, or the field that is wrong. */
export function readNestSpace(
  fields: NestSpace,
): { readonly gap: number; readonly margin: number } | keyof NestSpace {
  const read = (typed: string) => {
    const value = parseMm(typed);
    return value !== null && value >= 0 && value <= MAX_NEST_SPACE
      ? value
      : null;
  };
  const [gap, margin] = [read(fields.gap), read(fields.margin)];
  return gap === null ? "gap" : margin === null ? "margin" : { gap, margin };
}

/** The fields of the space of a nesting, and below them the gap that the kerf needs where the one typed is less. */
function nestSpaceHtml(
  { space, least }: NonNullable<Inspection["nest"]>,
  locale: Locale,
): string {
  const text = textOf(locale);
  const read = readNestSpace(space);
  const field = (key: keyof NestSpace) =>
    `<label class="field field-mm" title="${escapeHtml(text(`hint.nest.${key}`))}"><span class="label">${escapeHtml(text(`field.nest.${key}`))}</span>` +
    `<input name="nest-${key}" value="${escapeHtml(space[key])}"${read === key ? ' aria-invalid="true"' : ""} spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>`;
  const near = typeof read !== "string" && read.gap < least;
  return (
    `<div class="nest-space">${field("gap")}${field("margin")}` +
    `<p class="nest-least" role="status"${near ? "" : " hidden"}>${escapeHtml(text("inspector.nestLeast", { gap: formatNumber(locale, least), kerf: formatNumber(locale, least / 2) }))}</p></div>`
  );
}

/** A repeat from its fields, as a grid or around a circle; why not where a field is wrong. */
export function readRepeat(
  fields: RepeatFields,
  kind: "grid" | "circle",
  locale: Locale = "en",
): Repeat | string {
  const number = (typed: string) => parseMm(typed) ?? Number.NaN;
  const repeat: Repeat =
    kind === "grid"
      ? {
          kind,
          columns: number(fields.columns),
          rows: number(fields.rows),
          gap: number(fields.gap),
        }
      : { kind, count: number(fields.count), radius: number(fields.radius) };
  return repeatProblem(repeat, 1) ? textOf(locale)("refused.repeat") : repeat;
}

/**
 * The name of a machine in the language of the window: the O1's with its board, said
 * so, and the X1's round a cup and inside a crystal; the others' as they are named.
 */
export function machineName(
  machine: Machine,
  text: Text = textOf("en"),
): string {
  return isO1(machine.id) || machine.rotary || machine.crystal
    ? text(`machine.${machine.id}` as MessageKey)
    : machine.name;
}

/** The name of a machine on its button: that of xTool's without the brand. */
export function machineLabel(
  machine: Machine,
  text: Text = textOf("en"),
): string {
  return machineName(machine, text).replace(/^xTool /, "");
}

/** The margin around the content when the artboard fits it, in mm. */
export const FIT_MARGIN = 5;

/** The names of the fields in the labels of the steps of the history, which stay English. */
const LABELS: Record<FieldKey, string> = {
  x: "X",
  y: "Y",
  width: "W",
  height: "H",
  roundDiameter: "Diameter",
  cornerRadius: "Corners",
  fill: "Fill",
  stroke: "Stroke",
  strokeWidth: "Stroke width",
  rotation: "Rotation",
  pointX: "Point X",
  pointY: "Point Y",
  text: "Text",
  fontSize: "Size",
  capHeight: "Cap height",
  letterSpacing: "Letter spacing",
  lineHeight: "Line height",
  arc: "Arc",
  tabs: "Tabs",
  tabWidth: "Tab width",
  threshold: "Threshold",
  brightness: "Brightness",
  contrast: "Contrast",
  gamma: "Gamma",
  sharpen: "Sharpen",
  linesPerMm: "Lines per mm",
  cell: "Dot spacing",
  sides: "Corners",
  points: "Points",
  radius: "Radius",
  outer: "Outer radius",
  inner: "Inner radius",
  slit: "Slit",
  bridge: "Bridge",
  spacing: "Spacing",
  teeth: "Teeth",
  module: "Module",
  bore: "Bore",
  material: "Material",
  slots: "Slots",
  slotStep: "Step",
  slotDepth: "Slot depth",
  boardLength: "Board length",
  boardBreadth: "Board width",
  tails: "Tails",
  tailDepth: "Tail depth",
  tailAngle: "Tail angle",
  screw: "Screw",
  screwLength: "Screw length",
  nut: "Nut",
  nutThickness: "Nut thickness",
  nutAt: "Nut at",
  tagLength: "Length",
  tagBreadth: "Width",
  tagCorner: "Corners",
  hole: "Hole",
  diameter: "Diameter",
  scallops: "Scallops",
  slotLength: "Length",
  slotWidth: "Width",
  columns: "Columns",
  rows: "Rows",
  knob: "Knob size",
  seed: "Seed",
  frame: "Frame",
  boxWidth: "Width",
  depth: "Depth",
  boxHeight: "Height",
  thickness: "Thickness",
  finger: "Finger",
  kerf: "Kerf",
  foldLength: "Length",
  foldWidth: "Width",
  foldHeight: "Height",
  board: "Board",
  glueFlap: "Glue flap",
  cardWidth: "Card width",
  cardHeight: "Card height",
  artboardWidth: "Artboard width",
  artboardHeight: "Artboard height",
  cupTop: "Top diameter",
  cupBottom: "Bottom diameter",
  cupHandle: "Handle",
  machineName: "Machine",
  machineFinest: "Finest detail",
  machineLines: "Lines per mm",
  topperText: "Name",
  topperHeight: "Height",
  stakes: "Stakes",
  stakeLength: "Stake length",
  stakeWidth: "Stake width",
  point: "Point",
  crystalDepth: "Crystal depth",
  crystalMargin: "Crystal margin",
  crystalPitch: "Point pitch",
  crystalLayer: "Layer pitch",
  crystalZ: "Depth in crystal",
  crystalReach: "Thickness in crystal",
  crystalDensity: "Density",
  crystalLayers: "Layers",
  partThickness: "Thickness in 3D",
};

/** The fields of each part of the workshop, in the order the inspector shows them. */
const PART_KEYS: Record<
  Part["type"],
  readonly (readonly [FieldKey, Field["kind"]])[]
> = {
  gear: [
    ["teeth", "text"],
    ["module", "mm"],
    ["bore", "mm"],
  ],
  comb: [
    ["material", "mm"],
    ["slots", "text"],
    ["slotStep", "mm"],
    ["slotDepth", "mm"],
  ],
  dovetail: [
    ["boardLength", "mm"],
    ["boardBreadth", "mm"],
    ["tails", "text"],
    ["tailDepth", "mm"],
    ["tailAngle", "deg"],
  ],
  tslot: [
    ["screw", "mm"],
    ["screwLength", "mm"],
    ["nut", "mm"],
    ["nutThickness", "mm"],
    ["nutAt", "mm"],
  ],
  tag: [
    ["tagLength", "mm"],
    ["tagBreadth", "mm"],
    ["tagCorner", "mm"],
    ["hole", "mm"],
  ],
  coaster: [
    ["diameter", "mm"],
    ["scallops", "text"],
  ],
  slot: [
    ["slotLength", "mm"],
    ["slotWidth", "mm"],
  ],
};
/** The fields of a jigsaw puzzle. */
const PUZZLE_KEYS: ReadonlySet<string> = new Set([
  "columns",
  "rows",
  "knob",
  "seed",
  "frame",
]);
const PART_FIELD_KEYS: ReadonlySet<string> = new Set(
  Object.values(PART_KEYS).flatMap((keys) => keys.map(([key]) => key)),
);

/** A length as the inspector shows it: at most two decimals, without trailing zeros. */
export function formatMm(value: number): string {
  return String(Math.round(value * 100) / 100 + 0);
}

/** The box around all the objects, or null when none of them has one. */
function union(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

function boxOf(
  document: Document,
  ids: readonly Id[],
  pathBounds: PathBounds,
): Box | null {
  return union(
    ids.flatMap((id) => {
      const box = boundsOf(document.objects[id] as DrawObject, pathBounds);
      return box ? [box] : [];
    }),
  );
}

/**
 * The size of several selected, and where they are two parts, such as two objects or
 * a group and an object, how far apart their outlines are or that they overlap.
 */
function severalDetail(
  document: Document,
  ids: readonly Id[],
  box: Box,
  text: Text,
  mm: (value: number) => string,
): string {
  const size = { width: mm(box.width), height: mm(box.height) };
  const between = partsApart(document, ids);
  if (!between) {
    return text("inspector.size", size);
  }
  return between.overlap
    ? text("inspector.sizeOverlap", size)
    : text("inspector.sizeApart", { ...size, gap: mm(between.outline) });
}

/** The objects of a selection that have a fill and a stroke: all but the pictures. */
function painted(document: Document, ids: readonly Id[]): Id[] {
  return ids.filter((id) => document.objects[id]?.kind !== "image");
}

/**
 * The fill, the stroke and its width of several objects, each as all of them have it, or
 * empty and said so where they differ; none for pictures alone, which have neither.
 */
function styleFields(
  document: Document,
  ids: readonly Id[],
  text: Text,
  mm: (value: number) => string,
): Field[] {
  const styles = painted(document, ids).map(
    (id) => (document.objects[id] as DrawObject).style,
  );
  const [first] = styles;
  if (!first) {
    return [];
  }
  const each = (
    key: "fill" | "stroke" | "strokeWidth",
    kind: Field["kind"],
    value: string,
  ): Field =>
    styles.every(
      (style) =>
        style[key] === first[key] &&
        // A fill of a gradient is another than its first colour alone.
        (key !== "fill" ||
          JSON.stringify(style.gradient ?? null) ===
            JSON.stringify(first.gradient ?? null)),
    )
      ? field(key, value, kind, text)
      : {
          ...field(key, "", kind, text),
          placeholder: text("inspector.mixed"),
        };
  return [
    each("fill", "color", first.fill ?? ""),
    each("stroke", "color", first.stroke ?? ""),
    each("strokeWidth", "mm", mm(first.strokeWidth)),
  ];
}

/**
 * What several objects of one kind have beside their look: the size of the font of texts,
 * and the corners of rectangles, empty and said so where they differ.
 */
function sharedFields(
  document: Document,
  ids: readonly Id[],
  text: Text,
  mm: (value: number) => string,
): Field[] {
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  const shared = (key: FieldKey, values: readonly (number | null)[]) => {
    const [first] = values;
    if (first === undefined || values.includes(null)) {
      return [];
    }
    return values.every((value) => value === first)
      ? [field(key, mm(first as number), "mm", text)]
      : [
          {
            ...field(key, "", "mm", text),
            placeholder: text("inspector.mixed"),
          },
        ];
  };
  return [
    ...shared(
      "fontSize",
      objects.map((each) => (each.kind === "text" ? each.fontSize : null)),
    ),
    ...shared(
      "cornerRadius",
      objects.map((each) => (each.kind === "rect" ? each.cornerRadius : null)),
    ),
  ];
}

function field(
  key: FieldKey,
  value: string,
  kind: Field["kind"],
  text: Text,
): Field {
  return { key, label: text(`field.${key}`), value, kind };
}

/** The name of a field within a sentence: lower case in English, as German keeps its nouns. */
function within(label: string, locale: Locale): string {
  return locale === "en" ? label.toLowerCase() : label;
}

/**
 * The artboard, which the inspector shows when nothing is selected: its size, sizes
 * to choose, its turn, and a fit to the content.
 */
function artboardInspection(
  document: Document,
  locale: Locale,
  own: readonly Machine[],
): PlateInspection {
  const text = textOf(locale);
  const mm = (value: number) => formatNumber(locale, formatMm(value));
  const { width, height } = document.artboard;
  // The machine whose working area the artboard is, and whether it is the user's own.
  const machine = machineOf(document.artboard, own);
  const owned = own.find((each) => each.id === machine?.id);
  const size = { width: mm(width), height: mm(height) };
  // Round a cup, the artboard is as wide as the cup is round: its diameters and its
  // handle set the width, and the print's length along it the height.
  const cup = machine?.rotary ? cupOf(document.artboard) : null;
  const narrow = cup ? narrower(cup) : 0;
  // Inside a crystal, the artboard is its front, and its depth, margin and points are fields.
  const crystal = machine?.crystal ? crystalOf(document.artboard) : null;
  const blank = blankOn(document);
  const stock = stockOn(document);
  return {
    title: text("inspector.artboard"),
    detail: machine
      ? text("inspector.sizeOn", {
          ...size,
          machine: machineName(machine, text),
        }) +
        (narrow > 0
          ? text(
              // On the rollers of the X1's attachment, nothing makes up for it.
              cup?.grip === "rollers"
                ? "inspector.cupNarrowerRolled"
                : "inspector.cupNarrower",
              { narrow },
            )
          : "")
      : text("inspector.size", size),
    fields: [
      ...(cup
        ? [
            field("cupTop", mm(cup.top), "mm", text),
            field("cupBottom", mm(cup.bottom), "mm", text),
            field("cupHandle", formatNumber(locale, cup.handle), "deg", text),
          ]
        : [field("artboardWidth", mm(width), "mm", text)]),
      field("artboardHeight", mm(height), "mm", text),
      ...(crystal
        ? [
            field("crystalDepth", mm(crystal.depth), "mm", text),
            field("crystalMargin", mm(crystal.margin), "mm", text),
            field("crystalPitch", mm(crystal.pitch), "mm", text),
            field("crystalLayer", mm(crystal.layer), "mm", text),
          ]
        : []),
      ...(owned
        ? [
            field("machineName", owned.name, "text", text),
            field("machineFinest", mm(owned.finest), "mm", text),
            field(
              "machineLines",
              formatNumber(locale, owned.linesPerMm),
              "text",
              text,
            ),
          ]
        : []),
    ],
    // How the RA3 of the X1 holds the cup, and which end of it lies at the motor.
    ...(cup && machine?.id === X1_ROTARY
      ? {
          rotary: {
            title: text("inspector.rotary"),
            untried: {
              mark: "x1-rotary",
              hint: text("inspector.rotaryUntried"),
            },
            rows: [
              CUP_GRIPS.map((grip) => ({
                act: `cup-grip:${grip}`,
                label: text(`inspector.grip.${grip}`),
                hint: text(`hint.grip.${grip}`),
                pressed: cup.grip === grip,
              })),
              CUP_ENDS.map((end) => ({
                act: `cup-motor:${end}`,
                label: text(`inspector.motorEnd.${end}`),
                hint: text(`hint.motorEnd.${end}`),
                pressed: cup.motorEnd === end,
              })),
            ],
          },
        }
      : {}),
    ...(crystal
      ? {
          crystal: {
            title: text("inspector.crystal"),
            rows: [
              CRYSTAL_SHAPES.map((shape) => ({
                act: `crystal-shape:${shape}`,
                label: text(`inspector.crystalShape.${shape}`),
                pressed: (crystal.shape ?? "block") === shape,
              })),
              (Object.keys(CRYSTAL_BLOCKS) as CrystalBlock[]).map((name) => {
                const [w, h, d, shape] = CRYSTAL_BLOCKS[name];
                return {
                  act: `crystal-block:${name}`,
                  label: `${mm(w)} × ${mm(h)} × ${mm(d)}${shape === "heart" ? ` · ${text("inspector.crystalShape.heart")}` : ""}`,
                  pressed:
                    w === width &&
                    h === height &&
                    d === crystal.depth &&
                    shape === (crystal.shape ?? "block"),
                };
              }),
              [{ act: "crystal-show", label: text("inspector.crystalShow") }],
            ],
          },
        }
      : {}),
    // The blank that the user bought, which the artboard is the front or the surface of.
    blank: {
      title: blank
        ? text("inspector.blankOn", { name: blank.name })
        : text("inspector.blank"),
      acts: true,
      rows: [
        [
          {
            act: "blanks",
            label: text("inspector.blanks"),
            hint: text("hint.blanks"),
          },
          blank
            ? {
                act: "leave-blank",
                label: text("inspector.leaveBlank"),
                hint: text("hint.leaveBlank"),
              }
            : {
                act: "save-blank",
                label: text("inspector.saveBlank"),
                hint: text("hint.saveBlank"),
              },
        ],
      ],
    },
    // What the parts are cut from: a sheet or an offcut of the stock.
    stock: {
      title: stock
        ? text(
            stock.kind === "sheet"
              ? "inspector.stockSheet"
              : "inspector.stockOffcut",
            { name: stockCalled(stock, locale) },
          )
        : text("inspector.stock"),
      acts: true,
      rows: [
        [
          {
            act: "stock",
            label: text("stock.menu"),
            hint: text("hint.stock"),
          },
          {
            act: "stock-book",
            label: text("stock.book"),
            hint: text("stock.bookHint"),
          },
        ],
        [
          {
            act: "stock-fit",
            label: text("stock.fit"),
            hint: text("stock.fitHint"),
          },
          ...(stock
            ? [
                {
                  act: "leave-stock",
                  label: text("inspector.leaveStock"),
                  hint: text("hint.leaveStock"),
                },
              ]
            : []),
        ],
      ],
    },
    actions: [
      // The working areas of the machines only, those of xTool and the user's own: the
      // user lasers on them, never on a size of paper.
      ...allMachines(own).map((each) => ({
        act: `machine:${each.id}`,
        label: machineLabel(each, text),
        hint: text("hint.machine", {
          name: machineName(each, text),
          width: mm(each.width),
          height: mm(each.height),
        }),
        pressed: each.id === machine?.id,
      })),
      // A size of the user's becomes a machine of the user's own; an own one goes again.
      ...(owned
        ? [{ act: "remove-machine", label: text("inspector.removeMachine") }]
        : machine
          ? []
          : [
              {
                act: "save-machine",
                label: text("inspector.saveMachine"),
                hint: text("hint.saveMachine"),
              },
            ]),
      // Round a cup, its size is the cup's.
      ...(cup
        ? [
            {
              act: "wrap-picture",
              label: text("inspector.wrapPicture"),
              hint: text("hint.wrapPicture"),
            },
          ]
        : [
            { act: "swap", label: text("inspector.swap") },
            {
              act: "fit",
              label: text("inspector.fit", { margin: FIT_MARGIN }),
              hint: text("hint.fit", { margin: FIT_MARGIN }),
            },
          ]),
    ],
    hint: text(cup ? "inspector.cupHint" : "inspector.artboardHint"),
    parameters: parameterRows(document, locale),
  };
}

/**
 * The buttons of the sides of a plate, counted from 0: one that engraves it on both
 * sides, where it can be; for a plate of two sides, front or back, how its blank turns
 * over, how the back's job finds it, and one that makes it a plate of one side again.
 */
function sideActions(document: Document, locale: Locale, plate: number) {
  const text = textOf(locale);
  const front = backAt(document, plate) ? plate - 1 : plate;
  const back = backOf(document, front);
  if (!back) {
    return twoSidedProblem(document, front, "jig") &&
      twoSidedProblem(document, front, "frame")
      ? []
      : [
          {
            act: "plate-back",
            label: text("inspector.twoSided"),
            hint: text("hint.twoSided", { at: front + 1 }),
          },
        ];
  }
  const c1 = plateArtboard(document, front).machine === "c1";
  return [
    ...SIDE_FLIPS.map((flip) => ({
      act: `plate-flip:${flip}`,
      label: text(
        flip === "sideways"
          ? "inspector.turnSideways"
          : "inspector.turnUpsideDown",
      ),
      hint: text(
        flip === "sideways" ? "hint.turnSideways" : "hint.turnUpsideDown",
      ),
      pressed: back.flip === flip,
    })),
    ...SIDE_ALIGNS.filter((align) => !(c1 && align === "jig")).map((align) => ({
      act: `plate-align:${align}`,
      label: text(
        align === "jig" ? "inspector.alignJig" : "inspector.alignFrame",
      ),
      hint: text(align === "jig" ? "hint.alignJig" : "hint.alignFrame"),
      pressed: back.align === align,
    })),
    {
      act: "plate-one-side",
      label: text("inspector.oneSide"),
      hint: text("hint.oneSide", { at: front + 1 }),
    },
  ];
}

/** What the inspector shows of a plate, which always has buttons of its own. */
type PlateInspection = Inspection & { readonly actions: readonly Action[] };

/** An inspection of a plate with the buttons of its sides after its own, where the drawing has several plates. */
function withSides(
  inspection: PlateInspection,
  document: Document,
  locale: Locale,
  plate: number,
): Inspection {
  const sides =
    platesOf(document) > 1 || document.plateBacks
      ? sideActions(document, locale, plate)
      : [];
  return sides.length > 0
    ? { ...inspection, actions: [...inspection.actions, ...sides] }
    : inspection;
}

/**
 * A plate after the first, which the inspector shows when it is shown and nothing is
 * selected: its size on its machine, the machines that it can be made on, the one that
 * it is made on pressed, and the buttons of its sides; a back follows its front's
 * machine, so it shows whose back it is instead.
 */
function plateInspection(
  document: Document,
  locale: Locale,
  plate: number,
): Inspection {
  const text = textOf(locale);
  const mm = (value: number) => formatNumber(locale, formatMm(value));
  const artboard = plateArtboard(document, plate);
  const machine = MACHINES.find((each) => each.id === artboard.machine);
  const size = { width: mm(artboard.width), height: mm(artboard.height) };
  const front = backAt(document, plate) ? plate - 1 : null;
  const detail = machine
    ? text("inspector.sizeOn", { ...size, machine: machineName(machine, text) })
    : text("inspector.size", size);
  const own = ownPlateMachine(document, plate) !== "";
  const machines =
    front === null
      ? [
          ...PLATE_MACHINES.map((id) => {
            const each = MACHINES.find((one) => one.id === id) as Machine;
            return {
              act: `plate-machine:${id}`,
              label: machineLabel(each, text),
              hint: text("hint.plateMachine", {
                at: plate + 1,
                name: machineName(each, text),
                width: mm(each.width),
                height: mm(each.height),
              }),
              pressed: each.id === artboard.machine,
            };
          }),
          // Back to the artboard's machine, where it isn't among those above.
          ...(own
            ? [
                {
                  act: "plate-machine:",
                  label: text("inspector.plateLikeFirst"),
                  hint: text("hint.plateLikeFirst", { at: plate + 1 }),
                },
              ]
            : []),
        ]
      : [];
  return withSides(
    {
      title: plateTitle(text, plate, plateNameOf(document, plate)),
      detail:
        front === null
          ? detail
          : `${detail} · ${text("inspector.backOf", { at: front + 1 })}`,
      fields: [],
      actions: machines,
      hint: text("inspector.plateHint"),
      parameters: parameterRows(document, locale),
    },
    document,
    locale,
    plate,
  );
}

/**
 * The step of a button of a plate, counted from 0, by what it does: its machine, its
 * back, how the back turns over or is found, or one side again; null where nothing
 * changes or it can't, as the buttons offer only what it can.
 */
export function plateActionEdit(
  document: Document,
  plate: number,
  act: string,
): Edit | null {
  const front = backAt(document, plate) ? plate - 1 : plate;
  try {
    if (act.startsWith("plate-machine:")) {
      return plateMachineEdit(
        document,
        plate,
        act.slice("plate-machine:".length),
      );
    }
    if (act === "plate-back") {
      return backEdit(document, front);
    }
    if (act.startsWith("plate-flip:")) {
      return backEdit(document, front, {
        flip: act.slice("plate-flip:".length) as SideFlip,
      });
    }
    if (act.startsWith("plate-align:")) {
      return backEdit(document, front, {
        align: act.slice("plate-align:".length) as SideAlign,
      });
    }
    return act === "plate-one-side" ? oneSideEdit(document, front) : null;
  } catch {
    return null;
  }
}

/** What the inspector shows of the selection; the artboard when nothing is selected. */
export function inspect(
  document: Document,
  selection: readonly Id[],
  pathBounds: PathBounds,
  locale: Locale = "en",
  contour = "2",
  repeat: RepeatFields = DEFAULT_REPEAT,
  spacing = "5",
  corners = "2",
  widthOf: (object: DrawObject) => number | null = () => null,
  own: readonly Machine[] = [],
  capOf: (object: DrawObject) => number | null = () => null,
  plate = 0,
  reckoned = true,
  fontOf: FontOf = () => null,
): Inspection {
  const plain = inspectPlain(
    document,
    selection,
    pathBounds,
    locale,
    contour,
    own,
    plate,
  );
  const ids = stillThere(document, selection);
  // A path's sharp corners can be rounded, and open paths whose ends meet joined.
  const pathed = ids.some((id) => document.objects[id]?.kind === "path")
    ? { ...plain, corners, ...(joinable(document, ids) ? { join: true } : {}) }
    : plain;
  const placed = thicknessField(document, ids, locale);
  const work = workOf(document, ids);
  const inspection = {
    ...pathed,
    ...(work ? { work: workRow(document, work, locale) } : {}),
    ...(placed ? { fields: [...pathed.fields, placed] } : {}),
  };
  // Of the whole document, how long the laser runs it, and whether its cuts may go in a
  // better order: not while the inspector is hidden, which reckons them as it shows.
  // The lengths it reckons all the same: they keep the length of each path, which a
  // selection of all asks at once else, 13 to 35 ms at M.
  const whole = ids.length === 0 && reckoned;
  // The length of the paths, of the selection or of the whole document.
  const text = textOf(locale);
  const lengths = processLengths(
    document,
    ids.length > 0 ? ids : undefined,
  ).map(({ process, length }) => ({
    label: text(`process.${process}`),
    value: `${formatNumber(locale, (Math.round(length * 10) / 10).toFixed(1))} mm`,
  }));
  // Not where the O1 prints or the C1 cuts any of it: that of a laser was another number
  // than the price below has for the same job, whose devices tell it (inspectorHtml).
  const seconds =
    whole && !bySteps(document) ? jobTime(document, own).seconds : 0;
  const rows =
    seconds > 0
      ? [
          ...lengths,
          { label: text("inspector.time"), value: `≈ ${spokenTime(seconds)}` },
        ]
      : lengths;
  const ordered =
    whole && cutOrderEdit(document)
      ? { ...inspection, cutOrder: true }
      : inspection;
  const cutting =
    machineOf(document.artboard)?.id === "c1" &&
    inspection.contour !== undefined
      ? { ...ordered, cutter: true }
      : ordered;
  // Shapes that make the pockets of a base plate and the inserts that fill them.
  const inlaid =
    inspection.contour !== undefined && hasInlayShape(document, ids)
      ? { ...cutting, inlay: true }
      : cutting;
  // A picture's contour goes around it alone, or cuts the holes of what it shows too.
  const holed =
    inspection.contour !== undefined &&
    ids.some((id) => document.objects[id]?.kind === "image")
      ? { ...inlaid, contourHoles: true }
      : inlaid;
  const sized =
    ids.length > 0 && boxAround(document, ids)
      ? {
          ...holed,
          dimension: true,
          dimensioned: dimensionsOf(document, ids).length > 0,
        }
      : holed;
  const listedLengths = rows.length > 0 ? { ...sized, lengths: rows } : sized;
  // The objects that only help to draw, which no export takes.
  const counted =
    ids.length > 0
      ? {
          ...listedLengths,
          stamp: true,
          helper: ids.every((id) => document.objects[id]?.helper === true),
          reserved: ids.every((id) =>
            isReserved(document.objects[id] as DrawObject),
          ),
        }
      : listedLengths;
  // One text bends up or down, by the angle that it spans on its circle.
  const alone = ids.length === 1 ? document.objects[ids[0] as Id] : undefined;
  const measured =
    alone?.kind === "text"
      ? {
          ...counted,
          bend: {
            ...bendOf(alone.arc, widthOf(alone)),
            radius: formatNumber(
              locale,
              String(Math.round(Math.abs(alone.arc ?? 0) * 100) / 100),
            ),
            ...(alone.arcFrom
              ? {
                  arcFrom: {
                    label: text("arcFrom.label", {
                      name:
                        document.objects[alone.arcFrom.id]?.name ??
                        alone.arcFrom.id,
                    }),
                    offset: formatNumber(
                      locale,
                      String(
                        Math.round((alone.arcFrom.offset ?? 0) * 100) / 100,
                      ),
                    ),
                  },
                }
              : {}),
            ...(alone.along
              ? {
                  along: {
                    label: text("along.label", {
                      name:
                        document.objects[alone.along.id]?.name ??
                        alone.along.id,
                    }),
                    at: formatNumber(
                      locale,
                      String(Math.round((alone.along.at ?? 0.5) * 1000) / 10),
                    ),
                    offset: formatNumber(
                      locale,
                      String(Math.round((alone.along.offset ?? 0) * 100) / 100),
                    ),
                    flip: alone.along.flip === true,
                  },
                }
              : {}),
          },
        }
      : counted;
  // The height of the capitals of one text, below its size, in a font the page has read.
  const cap = alone?.kind === "text" ? capOf(alone) : null;
  const capped =
    cap === null
      ? measured
      : {
          ...measured,
          fields: measured.fields.flatMap((each) =>
            each.key === "fontSize"
              ? [
                  each,
                  field(
                    "capHeight",
                    formatNumber(locale, formatMm(cap)),
                    "mm",
                    text,
                  ),
                ]
              : [each],
          ),
        };
  // The characters of one text that its font lacks, which it draws as empty boxes.
  const lacking = alone ? lackingIn(alone, fontOf) : null;
  const lettered = lacking
    ? { ...capped, warning: { text: lackingText(text, lacking) } }
    : largeParts(document, ids, own).length > 0
      ? {
          // A part that no place on the bed takes, and the sheet that splits it.
          ...capped,
          warning: {
            text: text("split.warning"),
            act: "menu:split",
            label: text("menu.split"),
          },
        }
      : capped;
  // Any selection lines up, alone on the artboard; three or more also spread out.
  const aligned =
    ids.length === 0
      ? lettered
      : {
          ...lettered,
          align:
            ids.length >= 3 ? [...ALIGNMENTS, ...DISTRIBUTIONS] : ALIGNMENTS,
          alignTitle: text(
            ids.length >= 3
              ? "inspector.alignTitle"
              : ids.length === 2
                ? "inspector.alignTitleTwo"
                : "inspector.alignTitleOne",
          ),
          repeat,
          ...(ids.length >= 2 ? { spacing } : {}),
          ...(ids.some((id) => document.objects[id]?.kind === "text")
            ? { series: true }
            : {}),
        };
  // The constraints of one path, each to remove from the list.
  const only = ids.length === 1 ? document.objects[ids[0] as Id] : undefined;
  // The side of a path that the one object follows, or the button to choose one.
  const follows = only?.follows;
  const followed = follows ? document.objects[follows.id] : undefined;
  // The other object whose centre the one object keeps its centre on.
  const centres = only?.centres;
  const centred = centres ? document.objects[centres.id] : undefined;
  const mm = (value: number | undefined) =>
    formatNumber(locale, String(Math.round((value ?? 0) * 100) / 100));
  const following = only
    ? {
        ...aligned,
        follow: {
          label:
            follows && followed
              ? text(follows.offset ? "follow.labelOffset" : "follow.label", {
                  side: follows.side + 1,
                  path: followed.name,
                  share: formatNumber(
                    locale,
                    String(Math.round(follows.at * 100)),
                  ),
                  offset: formatNumber(
                    locale,
                    String(Math.round((follows.offset ?? 0) * 100) / 100),
                  ),
                })
              : null,
          ...(follows && followed
            ? {
                at: formatNumber(
                  locale,
                  String(Math.round(follows.at * 1000) / 10),
                ),
                offset: formatNumber(
                  locale,
                  String(Math.round((follows.offset ?? 0) * 100) / 100),
                ),
                turn:
                  follows.turn === undefined
                    ? ""
                    : formatNumber(locale, String(follows.turn)),
              }
            : {}),
          ...(centres && centred
            ? {
                centre: text(
                  centres.dx || centres.dy
                    ? "centre.labelOffset"
                    : "centre.label",
                  {
                    name: centred.name,
                    dx: mm(centres.dx),
                    dy: mm(centres.dy),
                  },
                ),
              }
            : {}),
        },
      }
    : aligned;
  const kept = only?.kind === "path" ? (only.constraints ?? []) : [];
  const listed =
    kept.length > 0
      ? {
          ...aligned,
          ...following,
          constraints: kept.map((each) => ({
            from: each.from,
            kind: each.kind,
            label: constraintLabel(
              each,
              locale,
              each.on && document.objects[each.on.id]?.name,
            ),
          })),
        }
      : following;
  const looked = crystalLook(document, ids, locale, listed);
  const formulas =
    ids.length === 1 ? document.objects[ids[0] as Id]?.formulas : undefined;
  if (!formulas) {
    return looked;
  }
  // The fields with their formulas, and all else that the inspection lists.
  return {
    ...looked,
    fields: looked.fields.map((each) =>
      formulas[each.key] === undefined
        ? each
        : { ...each, formula: formulas[each.key] as string },
    ),
  };
}

/**
 * How thick the selected parts are in 3D, where some of them are placed there: their own
 * thickness, or empty where they are as thick as the material, or not all alike. A box
 * of the generator says its thickness itself.
 */
function thicknessField(
  document: Document,
  ids: readonly Id[],
  locale: Locale,
): Field | null {
  const text = textOf(locale);
  const placed = placedOf(document.assembly, new Set(ids));
  if (placed.length === 0 || selectedBox(document, ids)) {
    return null;
  }
  const own = new Set(
    placed.map((id) => document.assembly?.parts[id]?.thickness),
  );
  const [only] = own;
  const value =
    own.size === 1 && only !== undefined
      ? formatNumber(locale, formatMm(only))
      : "";
  return {
    ...field("partThickness", value, "mm", text),
    placeholder: text(
      own.size === 1
        ? "field.partThickness.material"
        : "field.partThickness.several",
    ),
  };
}

/** The step that sets how thick the selected parts are in 3D; none typed for as thick as the material. */
function thicknessEdit(
  document: Document,
  ids: readonly Id[],
  typed: string,
  locale: Locale,
): Edit | string | null {
  const { assembly } = document;
  const placed = placedOf(assembly, new Set(ids));
  if (!assembly || placed.length === 0) {
    return null;
  }
  const value = parseMm(typed);
  if (
    typed.trim() !== "" &&
    (value === null || value <= 0 || value > MAX_ASSEMBLY_THICKNESS)
  ) {
    return textOf(locale)("refused.partThickness", {
      most: MAX_ASSEMBLY_THICKNESS,
    });
  }
  const thickness = value ?? undefined;
  return placed.every((id) => assembly.parts[id]?.thickness === thickness)
    ? null
    : {
        label: `Set the thickness of ${placed.length} part${placed.length === 1 ? "" : "s"} in 3D`,
        operations: [
          {
            type: "set-assembly",
            assembly: withThickness(assembly, placed, thickness),
          },
        ],
      };
}

/** The look of an object inside the crystal: as it says, else flat for a drawing and a body for a model. */
function lookOf(object: DrawObject): CrystalLook {
  return (
    object.crystal ?? {
      form: object.kind === "image" && object.model ? "solid" : "flat",
    }
  );
}

/**
 * The selection inside the crystal that the artboard is the front of, as the first
 * object lies: the depth of its middle and how thick it is, its density and the
 * layers of a flat one, and its form, its fill and whether a picture inverts; the
 * inspection as it was where the artboard is no crystal.
 */
function crystalLook(
  document: Document,
  ids: readonly Id[],
  locale: Locale,
  inspection: Inspection,
): Inspection {
  if (ids.length === 0 || !isCrystal(document.artboard)) {
    return inspection;
  }
  const text = textOf(locale);
  const mm = (value: number) => formatNumber(locale, formatMm(value));
  const first = document.objects[ids[0] as Id] as DrawObject;
  const look = lookOf(first);
  const model = first.kind === "image" ? first.model : undefined;
  const reach =
    look.depth ??
    (model
      ? modelDepth(model3dOf(model), first as Picture)
      : FORM_DEPTH[look.form]);
  const pictures = ids.some((id) => document.objects[id]?.kind === "image");
  // One picture, no model yet, whose subject TripoSR makes a model of.
  const flatPicture = ids.length === 1 && first.kind === "image" && !model;
  return {
    ...inspection,
    fields: [
      ...inspection.fields,
      field(
        "crystalZ",
        mm(look.z ?? crystalOf(document.artboard).depth / 2),
        "mm",
        text,
      ),
      ...(look.form === "flat"
        ? [field("crystalLayers", String(look.layers ?? 1), "text", text)]
        : [field("crystalReach", mm(reach), "mm", text)]),
      field(
        "crystalDensity",
        formatNumber(locale, String(look.density ?? 1)),
        "text",
        text,
      ),
    ],
    crystal: {
      title: text("inspector.inCrystal"),
      rows: [
        CRYSTAL_FORMS.map((form) => ({
          act: `crystal-form:${form}`,
          label: text(`inspector.crystalForm.${form}`),
          pressed: look.form === form,
        })),
        [
          ...(look.form === "flat"
            ? []
            : CRYSTAL_FILLS.map((fill) => ({
                act: `crystal-fill:${fill}`,
                label: text(`inspector.crystalFill.${fill}`),
                pressed: (look.fill ?? "shell") === fill,
              }))),
          ...(pictures
            ? [
                {
                  act: "crystal-invert",
                  label: text("inspector.crystalInvert"),
                  pressed: look.invert === true,
                },
              ]
            : []),
          ...(flatPicture
            ? [
                {
                  act: "crystal-model3d",
                  label: text("inspector.crystalModel3d"),
                },
              ]
            : []),
          { act: "crystal-show", label: text("inspector.crystalShow") },
        ],
      ],
    },
  };
}

/**
 * The step of a button of the crystal: the shape of the block or a block that is sold,
 * or the form, the fill or the inverting of the selected objects inside it; null where
 * nothing changes or the artboard is no crystal.
 */
export function crystalActEdit(
  document: Document,
  selection: readonly Id[],
  act: string,
): Edit | null {
  const { artboard } = document;
  if (!isCrystal(artboard)) {
    return null;
  }
  const crystal = crystalOf(artboard);
  const [kind, value] = act.split(":") as [string, string | undefined];
  if (kind === "crystal-shape" || kind === "crystal-block") {
    const sold = CRYSTAL_BLOCKS[value as CrystalBlock];
    const [width, height, depth, shape] =
      kind === "crystal-block"
        ? sold
        : [artboard.width, artboard.height, crystal.depth, value];
    const next = crystalArtboard(width, height, {
      ...crystal,
      depth,
      shape: shape as "block" | "heart",
    });
    if (
      crystalProblem(next.crystal) ||
      2 * crystal.margin >= Math.min(width, height, depth)
    ) {
      return null;
    }
    return {
      label: `Make the crystal ${width} × ${height} × ${depth} mm`,
      operations: artboardOperations(document, next),
    };
  }
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    return null;
  }
  const looks = ids.map((id) => lookOf(document.objects[id] as DrawObject));
  const invert = !looks.every((look) => look.invert === true);
  return {
    label: "Change how objects lie in the crystal",
    operations: ids.map((id, at) => {
      const look = looks[at] as CrystalLook;
      const patch: CrystalLook =
        kind === "crystal-form"
          ? { ...look, form: value as CrystalLook["form"] }
          : kind === "crystal-fill"
            ? { ...look, fill: value as "shell" | "volume" }
            : { ...look, invert };
      return { type: "update-object", id, patch: { crystal: patch } };
    }),
  };
}

/**
 * The step of a field of the crystal: the depth, the margin, the pitch or the layer of
 * the block, or where the selected objects lie inside it, how thick, how dense and in
 * how many layers; the text of why where the value is wrong, null where it isn't one
 * of the crystal's.
 */
function crystalFieldEdit(
  document: Document,
  selection: readonly Id[],
  key: FieldKey,
  typed: string,
  locale: Locale,
): Edit | string | null {
  const text = textOf(locale);
  const { artboard } = document;
  if (!key.startsWith("crystal") || !isCrystal(artboard)) {
    return null;
  }
  const value = parseMm(typed);
  if (value === null) {
    return text("refused.length", { example: formatNumber(locale, "12.5") });
  }
  const crystal = crystalOf(artboard);
  if (
    key === "crystalDepth" ||
    key === "crystalMargin" ||
    key === "crystalPitch" ||
    key === "crystalLayer"
  ) {
    const name = key.slice("crystal".length).toLowerCase() as
      | "depth"
      | "margin"
      | "pitch"
      | "layer";
    const next = crystalArtboard(artboard.width, artboard.height, {
      ...crystal,
      [name]: value,
    });
    const room = next.crystal as Crystal;
    if (
      crystalProblem(room) ||
      2 * room.margin >= Math.min(artboard.width, artboard.height, room.depth)
    ) {
      return text("refused.crystal");
    }
    return {
      label: `Set the ${name} of the crystal`,
      operations: artboardOperations(document, next),
    };
  }
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    return null;
  }
  const name = (
    {
      crystalZ: "z",
      crystalReach: "depth",
      crystalDensity: "density",
      crystalLayers: "layers",
    } as const
  )[key as "crystalZ" | "crystalReach" | "crystalDensity" | "crystalLayers"];
  const [least, most] =
    name === "z"
      ? [0, crystal.depth]
      : name === "depth"
        ? LOOK_RANGES.depth
        : name === "density"
          ? LOOK_RANGES.density
          : LOOK_RANGES.layers;
  if (
    value < least ||
    value > most ||
    (name === "layers" && !Number.isInteger(value))
  ) {
    return text("refused.crystalLook", {
      least: formatNumber(locale, String(least)),
      most: formatNumber(locale, String(most)),
    });
  }
  return {
    label: "Change how objects lie in the crystal",
    operations: ids.map((id) => ({
      type: "update-object" as const,
      id,
      patch: {
        crystal: {
          ...lookOf(document.objects[id] as DrawObject),
          [name]: value,
        },
      },
    })),
  };
}

function inspectPlain(
  document: Document,
  selection: readonly Id[],
  pathBounds: PathBounds,
  locale: Locale,
  contour: string,
  own: readonly Machine[],
  plate = 0,
): Inspection {
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    // A plate after the first shows itself: its machine and its sides; the first, the artboard.
    return plate > 0 && plate < platesOf(document)
      ? plateInspection(document, locale, plate)
      : withSides(
          artboardInspection(document, locale, own),
          document,
          locale,
          0,
        );
  }
  const text = textOf(locale);
  // A length as the language writes it.
  const mm = (value: number) => formatNumber(locale, formatMm(value));
  const box = boxOf(document, ids, pathBounds);
  const position = box
    ? [field("x", mm(box.x), "mm", text), field("y", mm(box.y), "mm", text)]
    : [];
  // The size of the box, which scales what is in it.
  const boxSize = box
    ? [
        field("width", mm(box.width), "mm", text),
        field("height", mm(box.height), "mm", text),
      ]
    : [];
  // One part that is round, such as a bauble with its hanger: the diameter of its round part.
  const round =
    partsOf(document, ids).length === 1 ? roundSelected(document, ids) : null;
  const diameter = round
    ? [field("roundDiameter", mm(round.diameter), "mm", text)]
    : [];
  // Every panel of a box: the numbers it is drawn from, and where it is.
  const boxGroup = selectedBox(document, ids);
  if (boxGroup) {
    const group = document.groups?.[boxGroup] as Group;
    const size = group.box as BoxSize;
    return {
      kind: "part",
      title: group.name,
      detail: text("kind.box"),
      fields: [
        field("boxWidth", mm(size.width), "mm", text),
        field("depth", mm(size.depth), "mm", text),
        field("boxHeight", mm(size.height), "mm", text),
        field("thickness", mm(size.thickness), "mm", text),
        field("finger", mm(size.finger ?? 3 * size.thickness), "mm", text),
        field("kerf", mm(size.kerf ?? 0), "mm", text),
        ...position,
      ],
      actions: [
        { act: "box:lid", label: text("inspector.lid"), pressed: !!size.lid },
        {
          act: "box:hinged",
          label: text("inspector.hinged"),
          pressed: !!size.hinged,
        },
        {
          act: "box:outer",
          label: text("inspector.outer"),
          pressed: !!size.outer,
        },
        { act: "nest", label: text("inspector.nest") },
        // Nested with parts turned a quarter where that leaves less over.
        { act: "nest:turn", label: text("inspector.nestTurn"), check: true },
        ...sheetActions(document, locale),
      ],
    };
  }
  // A folding box, card or envelope: the numbers it is drawn from, and where it is.
  const foldingGroup = selectedFolding(document, ids);
  if (foldingGroup) {
    const group = document.groups?.[foldingGroup] as Group;
    const folding = group.folding as Folding;
    const sizes =
      folding.kind === "box"
        ? [
            field("foldLength", mm(folding.length), "mm", text),
            field("foldWidth", mm(folding.width), "mm", text),
            field("foldHeight", mm(folding.height), "mm", text),
            field("board", mm(folding.thickness), "mm", text),
            field("glueFlap", mm(folding.glue), "mm", text),
          ]
        : folding.kind === "card"
          ? [
              field("foldWidth", mm(folding.width), "mm", text),
              field("foldHeight", mm(folding.height), "mm", text),
            ]
          : [
              field("cardWidth", mm(folding.width), "mm", text),
              field("cardHeight", mm(folding.height), "mm", text),
            ];
    return {
      kind: "part",
      title: group.name,
      detail: text(`folding.${folding.kind}`),
      fields: [...sizes, ...position],
      actions: [
        ...(folding.kind === "card"
          ? CARD_FOLDS.map((fold) => ({
              act: `folding:${fold}`,
              label: text(`folding.${fold}`),
              pressed: folding.fold === fold,
              hint: text(`folding.${fold}Hint`),
            }))
          : []),
        { act: "nest", label: text("inspector.nest") },
        // Nested with parts turned a quarter where that leaves less over.
        { act: "nest:turn", label: text("inspector.nestTurn"), check: true },
        ...sheetActions(document, locale),
      ],
    };
  }
  // A hinge or a lock: what kind, where it is, and its numbers changed in its sheet.
  const mechanismGroup = selectedMechanism(document, ids);
  if (mechanismGroup) {
    const group = document.groups?.[mechanismGroup] as Group;
    const kit = group.mechanism as Mechanism;
    return {
      kind: "part",
      title: group.name,
      detail: text(`mechanism.${kit.kind}`),
      fields: position,
      actions: [
        { act: "mechanism:edit", label: text("inspector.mechanismEdit") },
        { act: "nest", label: text("inspector.nest") },
        { act: "nest:turn", label: text("inspector.nestTurn"), check: true },
        ...sheetActions(document, locale),
      ],
    };
  }
  // A cake topper: the numbers it is drawn from, its font, and where it is.
  const topperGroup = selectedTopper(document, ids);
  if (topperGroup) {
    const group = document.groups?.[topperGroup] as Group;
    const topper = group.topper as Topper;
    return {
      kind: "part",
      title: group.name,
      detail: text("kind.topper"),
      font: topper.fontFamily,
      fields: [
        field("topperText", topper.text, "text", text),
        field("topperHeight", mm(topper.height), "mm", text),
        field("stakes", String(topper.stakes), "text", text),
        field("stakeLength", mm(topper.stakeLength), "mm", text),
        field("stakeWidth", mm(topper.stakeWidth), "mm", text),
        field("point", mm(topper.point), "mm", text),
        ...position,
      ],
      actions: [
        {
          act: "topper:bar",
          label: text("inspector.topperBar"),
          pressed: topper.bar,
        },
      ],
    };
  }
  if (ids.length > 1) {
    // A text and a closed shape: the text fitted into the shape, its words broken where asked.
    const fitting = fitPair(document, ids)
      ? [
          { act: "fit-text", label: text("inspector.fitText") },
          {
            act: "fit-text:lines",
            label: text("inspector.fitTextLines"),
            check: true,
          },
        ]
      : [];
    // Several objects kept together as a group, or taken apart again, as the context
    // menu offers it.
    const grouped = ids.some((id) => document.objects[id]?.group);
    const grouping = [
      {
        act: "menu:group",
        label: text("menu.group"),
        hint: text("hint.group"),
      },
      ...(grouped
        ? [
            {
              act: "menu:ungroup",
              label: text("menu.ungroup"),
              hint: text("hint.ungroup"),
            },
          ]
        : []),
    ];
    return {
      kind: "several",
      title: text("inspector.objects", { count: ids.length }),
      detail: box ? severalDetail(document, ids, box, text, mm) : "",
      fields: [
        ...position,
        ...boxSize,
        ...diameter,
        ...sharedFields(document, ids, text, mm),
        ...styleFields(document, ids, text, mm),
      ],
      iconsTitle: text("boolean.title"),
      actions: [
        ...BOOLEAN_OPS.map((op) => ({
          act: `boolean:${op}`,
          label: text(`menu.${op}`),
          icon: BOOLEAN_ICONS[op] as IconNode,
        })),
        ...grouping,
        { act: "nest", label: text("inspector.nest") },
        // Nested with parts turned a quarter where that leaves less over.
        { act: "nest:turn", label: text("inspector.nestTurn"), check: true },
        ...sheetActions(document, locale),
        ...fitting,
        { act: "outline-stroke", label: text("inspector.outlineStroke") },
      ],
      contour,
    };
  }
  const object = document.objects[ids[0] as Id] as DrawObject;
  const size =
    object.kind === "image"
      ? [
          field("width", mm(object.width), "mm", text),
          field("height", mm(object.height), "mm", text),
        ]
      : object.kind === "rect"
        ? [
            field("width", mm(object.width), "mm", text),
            field("height", mm(object.height), "mm", text),
            field("cornerRadius", mm(object.cornerRadius), "mm", text),
          ]
        : object.kind === "ellipse"
          ? [
              field("width", mm(2 * object.radiusX), "mm", text),
              field("height", mm(2 * object.radiusY), "mm", text),
            ]
          : object.kind === "path"
            ? [...boxSize, ...diameter]
            : [];
  const rotation = box
    ? [
        field(
          "rotation",
          formatNumber(locale, String(angleOf(object))),
          "deg",
          text,
        ),
      ]
    : [];
  // A parametric shape: the numbers it is drawn from, first.
  const generator = object.kind === "path" ? object.generator : undefined;
  const shapeFields = !generator
    ? []
    : generator.type === "polygon"
      ? [
          field("sides", String(generator.sides), "text", text),
          field("radius", mm(generator.radius), "mm", text),
        ]
      : generator.type === "star"
        ? [
            field("points", String(generator.points), "text", text),
            field("outer", mm(generator.outer), "mm", text),
            field("inner", mm(generator.inner), "mm", text),
          ]
        : generator.type === "hinge"
          ? [
              field("slit", mm(generator.slit), "mm", text),
              field("bridge", mm(generator.bridge), "mm", text),
              field("spacing", mm(generator.spacing), "mm", text),
            ]
          : generator.type === "puzzle"
            ? [
                field("columns", String(generator.columns), "text", text),
                field("rows", String(generator.rows), "text", text),
                field("knob", mm(generator.knob), "text", text),
                field("seed", String(generator.seed), "text", text),
                field("frame", mm(generator.frame), "mm", text),
              ]
            : PART_KEYS[generator.type].map(([key, kind]) =>
                field(
                  key,
                  kind === "text"
                    ? String(
                        (generator as unknown as Record<string, number>)[key],
                      )
                    : mm(
                        (generator as unknown as Record<string, number>)[
                          key
                        ] as number,
                      ),
                  kind,
                  text,
                ),
              );
  // The tabs of a shape, which hold it in the material.
  const tabFields =
    object.kind === "rect" ||
    object.kind === "ellipse" ||
    object.kind === "path"
      ? [
          field("tabs", String(object.tabs?.count ?? 0), "text", text),
          ...(object.tabs
            ? [field("tabWidth", mm(object.tabs.width), "mm", text)]
            : []),
        ]
      : [];
  // A text: its words and its size first, which its outline follows.
  const words =
    object.kind === "text"
      ? [
          field("text", object.text, "text", text),
          field("fontSize", mm(object.fontSize), "mm", text),
          field("letterSpacing", mm(object.letterSpacing ?? 0), "mm", text),
          field(
            "lineHeight",
            formatNumber(locale, formatMm(object.lineHeight ?? LINE_HEIGHT)),
            "text",
            text,
          ),
        ]
      : [];
  // The side that the lines of a text line up on.
  const sides =
    object.kind === "text"
      ? {
          actions: TEXT_ALIGNS.map((side) => ({
            act: `textAlign:${side}`,
            label: text(`textAlign.${side}`),
            pressed: (object.align ?? "left") === side,
            icon: TEXT_ALIGN_ICONS[side] as IconNode,
          })),
        }
      : {};
  if (object.kind === "image") {
    // How it is engraved: as it came, in grey, or in dots of black and white.
    const raster = object.raster;
    const chosen = raster?.mode ?? "none";
    // Engraved, its greys are adjusted by the sliders before the dots are made; the
    // spacing of the dots of a halftone and the lines are typed.
    const number = (value: number) => formatNumber(locale, formatMm(value));
    const engraving = raster
      ? [
          ...(raster.mode === "halftone"
            ? [field("cell", number(raster.cell ?? HALFTONE_CELL), "mm", text)]
            : []),
          // The lines of the machine of the artboard, unless the picture has its own.
          field(
            "linesPerMm",
            number(linesOf(raster, machineOf(document.artboard, own))),
            "text",
            text,
          ),
        ]
      : [];
    return {
      kind: "image",
      title: shownName(object, text),
      detail: text("kind.image"),
      fields: [...position, ...size, ...rotation, ...engraving],
      ...(raster ? { adjust: adjustOf(raster) } : {}),
      // On the O1, its prints, each on the same place.
      ...((stack) => (stack ? { passes: stack } : {}))(
        passStackOf(document, object),
      ),
      // Its contour follows what it shows: a sticker's, to print and cut.
      contour,
      // A generated picture says what it was asked for, and by which provider.
      ...(object.generated
        ? { hint: generatedText(object.generated, text) }
        : {}),
      // Too coarse for its size and process: a warning, and the button that brings it
      // to 500 pixels per inch; one that keeps them is made so after each size.
      ...((sharp) =>
        sharp?.coarse && object.unscaled === undefined
          ? {
              warning: {
                text: text(
                  sharp.print ? "sharpness.coarsePrint" : "sharpness.coarse",
                  { dpi: sharp.dpi, needed: sharp.needed },
                ),
                act: "ppi",
                label: text("ppi.bring"),
              },
            }
          : {})(objectSharpness(document, object.id)),
      // Its pixels per inch, and whether it keeps 500.
      ...((own) => {
        if (!own) {
          return {};
        }
        const ppi = ppiOf(object, own);
        if (object.unscaled === undefined) {
          const warned = objectSharpness(document, object.id)?.coarse;
          return {
            ppi: {
              text: text("ppi.own", { ppi }),
              ...(warned ? {} : { act: "ppi" as const }),
            },
          };
        }
        const key = !atPpi(object, own)
          ? "ppi.making"
          : ppi < PICTURE_PPI - 1
            ? "ppi.capped"
            : "ppi.kept";
        return { ppi: { text: text(key, { ppi }) } };
      })(srcPixels(object.original ?? object.src, pictureSize)),
      actions: [
        ...(["none", ...RASTER_MODES] as const).map((mode) => ({
          act: `raster:${mode}`,
          label: text(`raster.${mode}`),
          pressed: mode === chosen,
        })),
        ...(raster
          ? [
              {
                act: "raster:invert",
                label: text("raster.invert"),
                pressed: !!raster.invert,
              },
              {
                act: "raster:levels",
                label: text("raster.levels"),
                pressed: !!raster.levels,
              },
            ]
          : []),
        // What suits most pictures for a laser, at once.
        { act: "raster:optimize", label: text("raster.optimize") },
        // Each method side by side as it engraves, a click taking one.
        { act: "raster:compare", label: text("raster.compare") },
        // Traced into a drawing of its dark shapes, as paths to cut or engrave.
        { act: "trace", label: text("inspector.trace") },
        // Traced in colours, one drawing of each, for a color cutter.
        { act: "trace:colors", label: text("inspector.traceColors") },
        // Smooth curves or middle lines for the laser, with the AI first if asked.
        { act: "vectorize", label: text("inspector.vectorize") },
        // Sheets of plywood to cut and stack, the dark parts deep.
        { act: "layered", label: text("inspector.layered") },
        // Its plain background clear, here on the computer.
        { act: "background", label: text("inspector.removeBackground") },
        // A depth map in greys for relief engraving, or one made again the other way.
        object.depth?.method === "local"
          ? {
              act: "depth:picture-model",
              label: text("depth.remakePictureModel"),
              icon: Sparkles,
              labelled: true,
            }
          : object.depth?.method === "picture-model"
            ? {
                act: "depth:local",
                label: text("depth.remakeLocal"),
                icon: Cpu,
                labelled: true,
              }
            : {
                act: "depth",
                label: text("menu.depthMap"),
                icon: Mountain,
                labelled: true,
              },
        // Cut to a part, which a drag over the picture frames.
        { act: "crop", label: text("inspector.crop") },
      ],
    };
  }
  return {
    kind: object.kind === "text" ? "text" : "shape",
    title: shownName(object, text),
    detail: text(generator ? `kind.${generator.type}` : `kind.${object.kind}`),
    fields: [
      ...shapeFields,
      ...words,
      ...position,
      ...size,
      ...rotation,
      field("fill", object.style.fill ?? "", "color", text),
      field("stroke", object.style.stroke ?? "", "color", text),
      field("strokeWidth", mm(object.style.strokeWidth), "mm", text),
      ...tabFields,
    ],
    ...(box
      ? { contour, gradient: { value: object.style.gradient ?? null } }
      : {}),
    // Letters: bridges for their islands, or welded into one piece.
    ...((letters) =>
      letters
        ? {
            letters: {
              width: mm(lettersWidth(object)),
              islands: letters.islands,
            },
          }
        : {})(lettersOf(object)),
    // The buttons of a text, that of a code, which opens its sheet again, and that of
    // a shape with a stroke, which can become the area that its stroke covers.
    ...((list) => (list.length > 0 ? { actions: list } : {}))([
      ...("actions" in sides ? sides.actions : []),
      ...(object.kind === "path" && object.code
        ? [{ act: "code", label: text("code.edit") }]
        : []),
      ...(object.kind === "path" && object.lettering
        ? [
            { act: "lettering", label: text("lettering.change") },
            { act: "names", label: text("menu.namesList") },
          ]
        : []),
      ...(object.style.stroke && object.style.strokeWidth > 0
        ? [{ act: "outline-stroke", label: text("inspector.outlineStroke") }]
        : []),
    ]),
    ...(object.kind === "text"
      ? { font: object.fontFamily, iconsTitle: text("textAlign.title") }
      : {}),
  };
}

/** The parts of the inspector that fold away, and stay as the user left them: "More …". */
export const GROUPS = ["more"] as const;
export type InspectorGroup = (typeof GROUPS)[number];

/** The tasks of "More …", in their order, each under its heading. */
export const MORE_TASKS = [
  "make",
  "arrange",
  "shape",
  "picture",
  "laser",
] as const satisfies readonly Task[];
export type MoreTask = (typeof MORE_TASKS)[number];

/** The most buttons with names that stay in sight; the rest go into "More …". */
export const MAX_PRIMARY = 5;

/** The fields that belong to the laser rather than to the shape. */
const LASER_FIELDS: readonly string[] = ["tabs", "tabWidth"];

/** The fields of words rather than of a number, which the arrow keys would step. */
const WORD_FIELDS: ReadonlySet<FieldKey> = new Set([
  "text",
  "topperText",
  "machineName",
]);

/** The modes of engraving a picture, which one pop-up button chooses. */
const ENGRAVE_MODES: readonly string[] = ["none", ...RASTER_MODES];

/**
 * The task of a button of the inspector where "More …" holds it rather than the row of
 * the buttons in sight: the less common ways to trace a picture, and the outline of a
 * stroke. The others stay in sight.
 */
function moreTaskOf(action: Action): MoreTask | null {
  return [
    "trace",
    "trace:colors",
    "layered",
    "depth",
    "depth:local",
    "depth:picture-model",
  ].includes(action.act)
    ? "picture"
    : action.act === "outline-stroke"
      ? "shape"
      : action.act === "nest:sheet"
        ? "arrange"
        : null;
}

/**
 * The inspector as HTML: the values of the selection, then the few buttons that its
 * kind needs most, and "More …" with the rest, task by task; or a hint without one.
 */
export function inspectorHtml(
  inspection: Inspection | null,
  locale: Locale = "en",
  selectedStop: number | null = null,
  keepRatio = false,
  open: ReadonlySet<string> = new Set(),
  marks: MarkStates = {},
): string {
  const text = textOf(locale);
  if (!inspection) {
    return `<p class="hint">${escapeHtml(text("inspector.hint"))}</p>`;
  }
  const shown = withFormulas(inspection.fields);
  const fieldHtml = (each: (typeof shown)[number]) => {
    // The swatch of a colour is a button, which opens the picker of colours.
    const swatch =
      each.kind === "color"
        ? `<button type="button" class="swatch${each.value ? "" : each.placeholder ? " mixed" : " none"}" data-pick="${each.key}"` +
          `${each.value ? ` data-color="${escapeHtml(each.value)}"` : ""}` +
          ` aria-label="${escapeHtml(text("inspector.choose", { field: within(each.label, locale) }))}" title="${escapeHtml(text("inspector.choose", { field: within(each.label, locale) }))}" aria-haspopup="dialog"></button>`
        : "";
    const unit =
      each.kind === "mm"
        ? '<span class="unit">mm</span>'
        : each.kind === "deg"
          ? '<span class="unit">°</span>'
          : "";
    // An empty colour is none, unless the objects have several.
    const empty =
      each.placeholder ??
      (each.kind === "color" ? text("inspector.none") : null);
    const placeholder =
      empty === null ? "" : ` placeholder="${escapeHtml(empty)}"`;
    return (
      `<label class="field field-${each.kind}"><span class="label" title="${escapeHtml(each.label)}">${escapeHtml(each.label)}</span>` +
      // A field that takes a formula offers the parameters as "=" begins one.
      // A swatch before it takes the label, so the field says its name itself.
      `${swatch}<input name="${each.key}"${swatch ? ` aria-label="${escapeHtml(each.label)}"` : ""} value="${escapeHtml(each.value)}"${each.formula === undefined ? "" : ` title="${escapeHtml(`=${each.formula}`)}"`} spellcheck="false" autocomplete="off"${each.kind === "color" || WORD_FIELDS.has(each.key) ? "" : ' inputmode="decimal"'}${(FORMULA_KEYS as readonly string[]).includes(each.key) ? ' data-formula="field"' : ""}${placeholder}>` +
      // The chain in the width keeps the proportions of the size.
      (each.key === "width" &&
      inspection.fields.some((other) => other.key === "height")
        ? ratioButton(keepRatio, text)
        : "") +
      `${unit}</label>`
    );
  };
  const fields = shown
    .filter((each) => !LASER_FIELDS.includes(each.key))
    .map(fieldHtml)
    .join("");
  const laserFields = shown.filter((each) => LASER_FIELDS.includes(each.key));
  const tabsSet = laserFields.some(
    (each) => each.key === "tabs" && each.value !== "0",
  );
  // Each action with a tooltip of what it does, as its name alone doesn't say it.
  const hintOf = (action: Action) => {
    const key = ACT_HINTS[action.act];
    const hint = action.hint ?? (key && text(key));
    return hint ? ` title="${escapeHtml(hint)}"` : "";
  };
  const actionHtml = (action: Action) =>
    action.check
      ? `<label class="action-check"${hintOf(action)}><input type="checkbox" data-act="${escapeHtml(action.act)}"><span>${escapeHtml(action.label)}</span></label>`
      : action.icon && !action.labelled
        ? `<button type="button" class="icon-action" data-act="${escapeHtml(action.act)}" aria-label="${escapeHtml(action.label)}" title="${escapeHtml(action.label)}"${action.pressed === undefined ? "" : ` aria-pressed="${action.pressed}"`}>${iconSvg(action.icon)}</button>`
        : `<button type="button"${action.icon ? ' class="labelled-action"' : ""} data-act="${escapeHtml(action.act)}"${hintOf(action)}${action.pressed === undefined ? "" : ` aria-pressed="${action.pressed}"`}>${action.icon ? iconSvg(action.icon).replace('width="24" height="24"', 'width="14" height="14"') : ""}${escapeHtml(action.label)}</button>`;
  // A plain button of the inspector, with its tooltip.
  const button = (act: string, label: MessageKey, hint: MessageKey) =>
    `<button type="button" data-act="${act}" title="${escapeHtml(text(hint))}">${escapeHtml(text(label))}</button>`;
  // The rows of "More …", by their tasks: its buttons first, then its rows of fields.
  const more = Object.fromEntries(
    MORE_TASKS.map((task) => [
      task,
      { buttons: [] as string[], rows: [] as string[] },
    ]),
  ) as Record<MoreTask, { buttons: string[]; rows: string[] }>;
  const kind = inspection.kind;
  // The buttons of the selection: with icons in a row of their own, then the others,
  // a checkbox where it qualifies the action before it; a picture chooses how it is
  // engraved with one pop-up button.
  const actions = inspection.actions ?? [];
  // The machines are a list, whose names stay whole; the buttons beside it change the sheet.
  const machines = actions.filter((each) =>
    /^(?:plate-)?machine:/.test(each.act),
  );
  const withIcons = actions.filter((each) => each.icon && !each.labelled);
  const engraving = actions.filter(
    (each) =>
      each.act.startsWith("raster:") &&
      ENGRAVE_MODES.includes(each.act.slice("raster:".length)),
  );
  const toggles = actions.filter(
    (each) => each.act === "raster:invert" || each.act === "raster:levels",
  );
  const own = actions.flatMap((action) => {
    if (
      withIcons.includes(action) ||
      engraving.includes(action) ||
      toggles.includes(action) ||
      machines.includes(action)
    ) {
      return [];
    }
    const task = moreTaskOf(action);
    if (task) {
      more[task].buttons.push(actionHtml(action));
      return [];
    }
    // The space of a nesting stands under its button and its switch, over the whole row.
    return [
      actionHtml(action) +
        (action.act === "nest:turn" && inspection.nest
          ? nestSpaceHtml(inspection.nest, locale)
          : ""),
    ];
  });
  // A series of names of the design, where it holds a text that takes them: in sight
  // for a text, else under Make.
  const series = inspection.series
    ? `<button type="button" data-act="series" title="${escapeHtml(text("series.hint"))}">${escapeHtml(text("menu.series"))}</button>`
    : "";
  if (series && kind !== "text") {
    more.make.buttons.push(series);
  }
  // Dimension lines of the selection, as helpers that no export takes; a picture has
  // more of its own to show.
  const dimension = inspection.dimension
    ? `<button type="button" data-act="dimension" aria-pressed="${Boolean(inspection.dimensioned)}" title="${escapeHtml(text(inspection.dimensioned ? "dimension.removeHint" : "dimension.hint"))}">${escapeHtml(text(inspection.dimensioned ? "dimension.remove" : "dimension.add"))}</button>`
    : "";
  if (dimension && kind === "image") {
    more.make.buttons.push(dimension);
  }
  // The buttons with names in sight: the few that the kind of selection needs most.
  const primary = [
    ...(kind === "text" ? [series] : []),
    ...own,
    ...(kind === "image" ? [] : [dimension]),
  ].filter(Boolean);
  const icons =
    withIcons.length > 0
      ? `<span class="section-title">${escapeHtml(inspection.iconsTitle ?? "")}</span><div class="icon-actions">${withIcons.map(actionHtml).join("")}</div>`
      : "";
  const engraveRow =
    engraving.length > 0
      ? `<div class="engrave-row"><label class="field field-select"><span class="label">${escapeHtml(text("inspector.engraving"))}</span>` +
        `<select name="raster-mode" title="${escapeHtml(text("hint.engraving"))}">${engraving
          .map(
            (each) =>
              `<option value="${escapeHtml(each.act.slice("raster:".length))}" data-act="${escapeHtml(each.act)}" title="${escapeHtml(text(ACT_HINTS[each.act] as MessageKey))}"${each.pressed ? " selected" : ""}>${escapeHtml(each.label)}</option>`,
          )
          .join("")}</select></label>` +
        (toggles.length > 0
          ? `<div class="actions">${toggles.map(actionHtml).join("")}</div>`
          : "") +
        "</div>"
      : "";
  const machineRow =
    machines.length > 0
      ? '<div class="sheet-rows">' +
        `<label class="field field-select"><span class="label">${escapeHtml(text("inspector.machine"))}</span><select name="machine">` +
        (machines.some((each) => each.pressed)
          ? ""
          : `<option value="" selected disabled>${escapeHtml(text("inspector.ownSize"))}</option>`) +
        machines
          .map(
            (each) =>
              `<option value="${escapeHtml(each.act)}" data-act="${escapeHtml(each.act)}" title="${escapeHtml(each.hint as string)}"${each.pressed ? " selected" : ""}>${escapeHtml(each.label)}</option>`,
          )
          .join("") +
        "</select></label>" +
        (inspection.materials
          ? `<label class="field field-select"><span class="label">${escapeHtml(text("inspector.material"))}</span><select name="sheet-material" data-picker title="${escapeHtml(text("layers.materialHint"))}">${inspection.materials}</select></label>`
          : "") +
        "</div>"
      : "";
  // The buttons that align or distribute, as icons with their names as tooltips.
  const align = inspection.align
    ? `<span class="section-title">${escapeHtml(inspection.alignTitle ?? "")}</span><div class="align">${inspection.align
        .map((how) => {
          const label = escapeHtml(text(`align.${how}`));
          return `<button type="button" data-act="align:${how}" aria-label="${label}" title="${label}">${iconSvg(ALIGN_ICONS[how])}</button>`;
        })
        .join("")}</div>`
    : "";
  // Two or more spaced by a gap, side by side or one under another.
  if (inspection.spacing !== undefined) {
    more.arrange.rows.push(
      `<div class="spacing"><label class="field field-mm"><span class="label" title="${escapeHtml(text("inspector.spacing"))}">${escapeHtml(text("inspector.spacing"))}</span>` +
        `<input name="spacing" value="${escapeHtml(inspection.spacing)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
        (["horizontal", "vertical"] as const)
          .map((how) => {
            const label = escapeHtml(text(`inspector.space.${how}`));
            return `<button type="button" data-act="space:${how}" aria-label="${label}" title="${label}">${iconSvg(ALIGN_ICONS[how])}</button>`;
          })
          .join("") +
        "</div>",
    );
  }
  // How many more fit onto the free material, and the button that places them.
  if (inspection.fits) {
    more.arrange.rows.push(fitsHtml(inspection.fits, locale));
  }
  // A repeat: a grid of columns and rows with a gap, or a number around a circle.
  const repeatField = (key: keyof RepeatFields, value: string, unit: boolean) =>
    `<label class="field field-${unit ? "mm" : "text"}"><span class="label" title="${escapeHtml(text(`field.repeat.${key}`))}">${escapeHtml(text(`field.repeat.${key}`))}</span>` +
    `<input name="repeat-${key}" value="${escapeHtml(value)}" spellcheck="false" autocomplete="off" inputmode="decimal">${unit ? '<span class="unit">mm</span>' : ""}</label>`;
  if (inspection.repeat) {
    more.arrange.rows.push(
      `<div class="repeat"><span class="title">${escapeHtml(text("inspector.repeat"))}</span>` +
        repeatField("columns", inspection.repeat.columns, false) +
        repeatField("rows", inspection.repeat.rows, false) +
        repeatField("gap", inspection.repeat.gap, true) +
        `<button type="button" data-act="repeat:grid" title="${escapeHtml(text("hint.repeatGrid"))}">${escapeHtml(text("inspector.grid"))}</button>` +
        repeatField("count", inspection.repeat.count, false) +
        repeatField("radius", inspection.repeat.radius, true) +
        `<span></span><button type="button" data-act="repeat:circle" title="${escapeHtml(text("hint.repeatCircle"))}">${escapeHtml(text("inspector.circle"))}</button></div>`,
    );
  }
  // What the one object follows or keeps its centre on, under its title.
  const follow = followRow(inspection, text);
  if (follow) {
    more.arrange.rows.push(
      `<div class="linked"><span class="title">${escapeHtml(text("link.title"))}</span>${follow}</div>`,
    );
  }
  // The contour at a distance: its field, and a button for each side.
  if (inspection.contour !== undefined) {
    more.shape.rows.push(
      `<div class="contour"><span class="title">${escapeHtml(text("inspector.contour"))}</span>` +
        `<label class="field field-mm"><span class="label" title="${escapeHtml(text("field.offset"))}">${escapeHtml(text("field.offset"))}</span>` +
        `<input name="offset" value="${escapeHtml(inspection.contour)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
        button("contour:out", "inspector.outside", "hint.contourOut") +
        button("contour:in", "inspector.inside", "hint.contourIn") +
        (inspection.contourHoles
          ? actionHtml({
              act: "contour:holes",
              label: text("inspector.contourHoles"),
              check: true,
            })
          : "") +
        "</div>",
    );
    // A sticker: printed, its contour at the distance cut.
    more.make.buttons.push(
      button("sticker", "inspector.sticker", "inspector.stickerHint"),
      // Vinyl: a frame and lines between the parts, so that the waste peels off.
      button("weeding", "inspector.weeding", "inspector.weedingHint"),
      // Vinyl of several colours, or iron-on: a layer and a plate for each colour.
      button("vinyl", "inspector.vinyl", "inspector.vinylHint"),
      // Wood: pockets of a base plate and the inserts of another material.
      ...(inspection.inlay
        ? [button("inlay", "inspector.inlay", "hint.inlay")]
        : []),
      // The C1: a sheet full of the sticker, and peel tabs for die-cut stickers.
      ...(inspection.cutter
        ? [
            button(
              "sticker-sheet",
              "inspector.stickerSheet",
              "inspector.stickerSheetHint",
            ),
            button("peel-tabs", "inspector.peelTabs", "inspector.peelTabsHint"),
            // Iron-on: a template with a window for each piece, for a garment.
            button(
              "iron-template",
              "inspector.ironTemplate",
              "inspector.ironTemplateHint",
            ),
          ]
        : []),
    );
  }
  // The selection as a rubber stamp: mirrored, the rest engraved away, and cut out.
  if (inspection.stamp) {
    more.make.buttons.push(button("menu:stamp", "menu.stamp", "hint.stamp"));
  }
  // The corners of the selected paths, rounded by a radius.
  if (inspection.corners !== undefined) {
    more.shape.rows.push(
      `<div class="contour"><span class="title">${escapeHtml(text("inspector.round"))}</span>` +
        `<label class="field field-mm"><span class="label" title="${escapeHtml(text("field.radius"))}">${escapeHtml(text("field.radius"))}</span>` +
        `<input name="round-radius" value="${escapeHtml(inspection.corners)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
        `<button type="button" data-act="round">${escapeHtml(text("inspector.roundAct"))}</button></div>`,
    );
  }
  // Open paths whose ends meet, joined into one, as the context menu offers it.
  if (inspection.join) {
    more.shape.buttons.push(button("menu:join", "menu.join", "hint.join"));
  }
  // How the one text bends, under its title.
  const bend = bendRow(inspection, text);
  if (bend) {
    more.shape.rows.push(
      `<div class="bending"><span class="title">${escapeHtml(text("bend.title"))}</span>${bend}</div>`,
    );
  }
  // Letters held by bridges, or welded: the width of both, and their buttons.
  if (inspection.letters) {
    more.make.rows.push(
      `<div class="contour letters"><span class="title">${escapeHtml(text("inspector.letters"))}</span>` +
        `<label class="field field-mm"><span class="label" title="${escapeHtml(text("field.lettersWidth"))}">${escapeHtml(text("field.lettersWidth"))}</span>` +
        `<input name="letters-width" value="${escapeHtml(inspection.letters.width)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
        (inspection.letters.islands
          ? actionHtml({
              act: "letters:stencil",
              label: text("inspector.lettersStencil"),
            })
          : "<span></span>") +
        actionHtml({
          act: "letters:weld",
          label: text("inspector.lettersWeld"),
        }) +
        actionHtml({
          act: "letters:bar",
          label: text("inspector.lettersBar"),
          check: true,
        }) +
        "</div>",
    );
  }
  // The time of a job of several devices comes with its price: that of all of them.
  const ways = inspection.price?.devices
    ? [
        ...(inspection.lengths ?? []),
        {
          label: text("inspector.time"),
          value: `≈ ${spokenTime(inspection.price.seconds)}`,
        },
      ]
    : inspection.lengths;
  const lengths = ways
    ? `<div class="lengths"><span class="title">${escapeHtml(text("inspector.lengths"))}</span><dl>${ways
        .map(
          (each) =>
            `<dt>${escapeHtml(each.label)}</dt><dd>${escapeHtml(each.value)}</dd>`,
        )
        .join("")}</dl>${
        inspection.cutOrder
          ? `<div class="actions"><button type="button" data-act="cut-order" title="${escapeHtml(text("inspector.cutOrderHint"))}">${escapeHtml(text("inspector.cutOrder"))}</button></div>`
          : ""
      }</div>`
    : "";
  // The laser: helpers, areas kept free, the tabs and the lengths of the ways.
  if (inspection.helper !== undefined) {
    more.laser.rows.push(
      `<label class="helper-row" title="${escapeHtml(text("helper.hint"))}"><input type="checkbox" data-act="helper"${inspection.helper ? " checked" : ""}><span>${escapeHtml(text("helper.toggle"))}</span></label>` +
        `<label class="helper-row" title="${escapeHtml(text("reserve.hint"))}"><input type="checkbox" data-act="reserved"${inspection.reserved ? " checked" : ""}><span>${escapeHtml(text("reserve.toggle"))}</span></label>` +
        (laserFields.length > 0
          ? `<form class="fields">${laserFields.map(fieldHtml).join("")}</form>`
          : "") +
        lengths,
    );
  }
  // "More …" in the row of the buttons, a dot on it where it holds something set
  // while it is closed, and below the row what it holds, each task under its heading.
  const sections = MORE_TASKS.flatMap((task) => {
    const { buttons, rows } = more[task];
    return buttons.length + rows.length > 0
      ? [
          `<section class="more-group" data-task="${task}"><h4>${escapeHtml(text(`task.${task}`))}</h4>` +
            (buttons.length > 0
              ? `<div class="actions">${buttons.join("")}</div>`
              : "") +
            rows.join("") +
            "</section>",
        ]
      : [];
  });
  const opened = open.has("more");
  const set =
    Boolean(
      inspection.bend &&
        (inspection.bend.along ||
          inspection.bend.arcFrom ||
          inspection.bend.direction !== "none"),
    ) ||
    Boolean(inspection.follow?.label || inspection.follow?.centre) ||
    Boolean(inspection.helper) ||
    tabsSet;
  const moreButton =
    sections.length > 0
      ? `<button type="button" class="more-button" data-more aria-expanded="${opened}" aria-controls="more-actions" title="${escapeHtml(text("inspector.moreHint"))}">${escapeHtml(text("inspector.moreActions"))}${set ? '<span class="set" aria-hidden="true"></span>' : ""}</button>`
      : "";
  const row =
    primary.length + moreButton.length > 0
      ? `<div class="actions${kind ? " primary" : ""}">${primary.join("")}${moreButton}</div>`
      : "";
  const moreArea =
    sections.length > 0
      ? `<div class="more-actions" id="more-actions"${opened ? "" : " hidden"}>${sections.join("")}</div>`
      : "";
  const hint = inspection.hint
    ? `<p class="hint">${escapeHtml(inspection.hint)}</p>`
    : "";
  const ppi = inspection.ppi
    ? `<div class="inspector-ppi" role="status"><span class="inspector-ppi-text">${escapeHtml(inspection.ppi.text)}</span>${inspection.ppi.act ? `<button type="button" class="inspector-ppi-button" data-act="${inspection.ppi.act}" title="${escapeHtml(text("hint.ppi"))}">${escapeHtml(text("ppi.bring"))}</button>` : ""}</div>`
    : "";
  const warning = inspection.warning
    ? `<div class="inspector-warning" role="status"><p class="inspector-warning-text">${escapeHtml(inspection.warning.text)}</p>${"act" in inspection.warning ? `<button type="button" class="inspector-warning-button" data-act="${escapeHtml(inspection.warning.act)}">${escapeHtml(inspection.warning.label)}</button>` : ""}</div>`
    : "";
  const parameters = inspection.parameters
    ? parametersHtml(inspection.parameters, text)
    : "";
  return (
    `<header class="inspect-head"><strong>${escapeHtml(inspection.title)}</strong>` +
    `<span>${escapeHtml(inspection.detail)}</span></header>` +
    (inspection.work ? workRowHtml(inspection.work, locale) : "") +
    (inspection.font === undefined
      ? ""
      : `<div class="font-choice"><button type="button" data-font aria-haspopup="listbox" aria-expanded="false">` +
        `<span class="label">${escapeHtml(text("fonts.font"))}</span>` +
        `<span class="family">${escapeHtml(inspection.font)}</span>${iconSvg(ChevronDown)}</button></div>`) +
    machineRow +
    `<form class="fields">${fields}</form>` +
    ppi +
    warning +
    choicesHtml(inspection.rotary, marks, locale) +
    choicesHtml(inspection.crystal, marks, locale) +
    choicesHtml(inspection.blank, marks, locale) +
    choicesHtml(inspection.stock, marks, locale) +
    (inspection.adjust ? adjustHtml(inspection.adjust, locale) : "") +
    (inspection.passes ? passStackHtml(inspection.passes, locale) : "") +
    (inspection.gradient
      ? gradientEditorHtml(inspection.gradient.value, selectedStop, locale)
      : "") +
    `${engraveRow}${align}${icons}${row}${moreArea}` +
    (inspection.helper === undefined
      ? lengths +
        (inspection.price
          ? priceHtml(inspection.price, locale, inspection.currency)
          : "")
      : "") +
    `${constraintList(inspection, text)}${hint}${parameters}`
  );
}

/** Rows of buttons, each of which chooses one, such as those of the crystal, as the inspection lists them. */
function choicesHtml(
  choices: Choices | undefined,
  marks: MarkStates,
  locale: Locale,
): string {
  if (!choices) {
    return "";
  }
  const { title, acts, untried, rows } = choices;
  const tag = untried
    ? markHtml(untried.mark, marks, untried.hint, locale)
    : "";
  return (
    `<div class="crystal-look" role="group" aria-label="${escapeHtml(title)}"><span class="crystal-look-title">${escapeHtml(title)}${tag && ` ${tag}`}</span>` +
    rows
      .map(
        (row) =>
          `<div class="crystal-look-row">${row
            .map(
              (action) =>
                `<button type="button" class="crystal-option" data-act="${escapeHtml(action.act)}"${action.hint ? ` title="${escapeHtml(action.hint)}"` : ""}${acts ? "" : ` aria-pressed="${action.pressed === true}"`}>${escapeHtml(action.label)}</button>`,
            )
            .join("")}</div>`,
      )
      .join("") +
    "</div>"
  );
}

/**
 * How the one text bends: straight, up or down, and where bent, the angle that it
 * spans with its slider, the radius of its circle, and the button for a half circle.
 */
function bendRow(inspection: Inspection, text: Text): string {
  if (!inspection.bend) {
    return "";
  }
  const { direction, degrees, radius, along, arcFrom } = inspection.bend;
  const kinds =
    `<button type="button" class="bend-option" data-act="along:pick" aria-pressed="${Boolean(along)}" title="${escapeHtml(text("along.pickHint"))}">${escapeHtml(text("along.pick"))}</button>` +
    `<button type="button" class="bend-option" data-act="arcFrom:pick" aria-pressed="${Boolean(arcFrom)}" title="${escapeHtml(text("arcFrom.pickHint"))}">${escapeHtml(text("arcFrom.pick"))}</button>`;
  if (arcFrom) {
    return (
      `<div class="bend">` +
      `<div class="bend-kind" role="group" aria-label="${escapeHtml(text("bend.title"))}">${kinds}</div>` +
      `<div class="follow-row"><span>${escapeHtml(arcFrom.label)}</span><button type="button" class="remove-constraint" data-act="arcFrom:release" aria-label="${escapeHtml(text("arcFrom.release"))}" title="${escapeHtml(text("arcFrom.release"))}">${iconSvg(X)}</button></div>` +
      `<div class="along-fields"><label class="field field-mm"><span class="label" title="${escapeHtml(text("arcFrom.offset"))}">${escapeHtml(text("arcFrom.offset"))}</span><input name="arcFrom-offset" value="${escapeHtml(arcFrom.offset)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
      `<button type="button" class="bend-option" data-act="arcFrom:flip" aria-pressed="${direction === "down"}">${escapeHtml(text("bend.down"))}</button></div>` +
      "</div>"
    );
  }
  if (along) {
    return (
      `<div class="bend">` +
      `<div class="bend-kind" role="group" aria-label="${escapeHtml(text("bend.title"))}">${kinds}</div>` +
      `<div class="follow-row"><span>${escapeHtml(along.label)}</span><button type="button" class="remove-constraint" data-act="along:release" aria-label="${escapeHtml(text("along.release"))}" title="${escapeHtml(text("along.release"))}">${iconSvg(X)}</button></div>` +
      `<div class="along-fields">` +
      `<label class="field field-mm"><span class="label" title="${escapeHtml(text("along.at"))}">${escapeHtml(text("along.at"))}</span><input name="along-at" value="${escapeHtml(along.at)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">%</span></label>` +
      `<label class="field field-mm"><span class="label" title="${escapeHtml(text("along.offset"))}">${escapeHtml(text("along.offset"))}</span><input name="along-offset" value="${escapeHtml(along.offset)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
      "</div>" +
      `<button type="button" class="bend-option bend-half" data-act="along:flip" aria-pressed="${along.flip}">${escapeHtml(text("along.flip"))}</button>` +
      "</div>"
    );
  }
  // One slider from bent down to bent up, straight in its middle, with its angle to type.
  const signed =
    degrees === null ? null : direction === "down" ? -degrees : degrees;
  const angle =
    signed === null
      ? ""
      : `<label class="field bend-angle"><span class="label" title="${escapeHtml(text("bend.angle"))}">${escapeHtml(text("bend.angle"))}</span>` +
        `<input type="range" name="bend-angle" min="-${MAX_BEND}" max="${MAX_BEND}" step="1" value="${signed}" list="bend-marks" aria-label="${escapeHtml(text("bend.hint"))}" title="${escapeHtml(text("bend.hint"))}">` +
        `<datalist id="bend-marks"><option value="0"></option></datalist>` +
        `<input name="bend-degrees" value="${signed}" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${escapeHtml(text("bend.angle"))}"><span class="unit">°</span></label>`;
  return (
    `<div class="bend">` +
    angle +
    (direction === "none"
      ? ""
      : `<label class="field field-mm"><span class="label" title="${escapeHtml(text("bend.radius"))}">${escapeHtml(text("bend.radius"))}</span>` +
        `<input name="bend-radius" value="${escapeHtml(radius)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>`) +
    `<div class="bend-kind" role="group" aria-label="${escapeHtml(text("bend.title"))}">${kinds}</div>` +
    "</div>"
  );
}

/** What the one object follows, with the button that lets it go, or the button that chooses a side. */
function followRow(inspection: Inspection, text: Text): string {
  if (!inspection.follow) {
    return "";
  }
  const { label, at, offset, turn, centre } = inspection.follow;
  if (centre) {
    return `<div class="follow-row"><span>${escapeHtml(centre)}</span><button type="button" class="remove-constraint" data-act="centre:release" aria-label="${escapeHtml(text("centre.release"))}" title="${escapeHtml(text("centre.release"))}">${iconSvg(X)}</button></div>`;
  }
  const field = (
    name: string,
    key: MessageKey,
    value: string,
    unit: string,
    placeholder = "",
  ) =>
    `<label class="field field-mm"><span class="label" title="${escapeHtml(text(key))}">${escapeHtml(text(key))}</span>` +
    `<input name="${name}" value="${escapeHtml(value)}"${placeholder ? ` placeholder="${escapeHtml(placeholder)}" title="${escapeHtml(text("follow.turnHint"))}"` : ""} spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">${unit}</span></label>`;
  return label
    ? `<div class="follow-row"><span>${escapeHtml(label)}</span><button type="button" class="remove-constraint" data-act="follow:release" aria-label="${escapeHtml(text("follow.release"))}" title="${escapeHtml(text("follow.release"))}">${iconSvg(X)}</button></div>` +
        `<div class="follow-spread"><label class="field field-text"><span class="label" title="${escapeHtml(text("follow.count"))}">${escapeHtml(text("follow.count"))}</span><input name="spread-count" value="${escapeHtml(inspection.spread ?? "3")}" spellcheck="false" autocomplete="off" inputmode="numeric"></label><button type="button" data-act="follow:spread" title="${escapeHtml(text("follow.spreadHint"))}">${escapeHtml(text("follow.spread"))}</button></div>` +
        `<div class="follow-fields">${field("follow-at", "follow.at", at as string, "%")}${field("follow-offset", "follow.offset", offset as string, "mm")}${field("follow-turn", "follow.turn", turn as string, "°", text("follow.turnFree"))}</div>`
    : `<div class="link-row">` +
        `<button type="button" class="bend-option" data-act="follow:pick" title="${escapeHtml(text("follow.pickHint"))}">${iconSvg(Link2)}<span>${escapeHtml(text("follow.pick"))}</span></button>` +
        `<button type="button" class="bend-option" data-act="centre:pick" title="${escapeHtml(text("centre.pickHint"))}">${iconSvg(Crosshair)}<span>${escapeHtml(text("centre.pick"))}</span></button></div>`;
}

/** The list of the constraints of a path, each with the button that takes it off. */
function constraintList(inspection: Inspection, text: Text): string {
  if (!inspection.constraints) {
    return "";
  }
  const rows = inspection.constraints
    .map(
      ({ from, kind, label }) =>
        `<li class="constraint-row"><span>${escapeHtml(label)}</span><button type="button" class="remove-constraint" data-act="unconstrain:${from}:${escapeHtml(kind)}" aria-label="${escapeHtml(text("constraints.remove", { what: label }))}" title="${escapeHtml(text("constraints.remove", { what: label }))}">${iconSvg(X)}</button></li>`,
    )
    .join("");
  return `<div class="constraint-list"><span class="title">${escapeHtml(text("constraints.list"))}</span><ul class="constraint-rows">${rows}</ul></div>`;
}

/** The icons of Lucide for aligning and distributing. */
const ALIGN_ICONS: Record<Alignment, IconNode> = {
  left: AlignStartVertical,
  center: AlignCenterVertical,
  right: AlignEndVertical,
  top: AlignStartHorizontal,
  middle: AlignCenterHorizontal,
  bottom: AlignEndHorizontal,
  horizontal: AlignHorizontalSpaceAround,
  vertical: AlignVerticalSpaceAround,
};

/**
 * The artboard of another size, to a hundredth of a mm, and of the machine that it
 * names; null where both stay.
 */
function artboardOf(
  document: Document,
  width: number,
  height: number,
  machine: string | null,
): Artboard | null {
  const size = {
    width: Math.round(width * 100) / 100,
    height: Math.round(height * 100) / 100,
  };
  const { artboard } = document;
  if (
    size.width === artboard.width &&
    size.height === artboard.height &&
    machine === (artboard.machine ?? null)
  ) {
    return null;
  }
  // The cup stays round which the print grows longer or shorter, and a crystal as deep.
  const cup =
    artboard.cup &&
    machine === artboard.machine &&
    size.width === artboard.width
      ? { cup: artboard.cup }
      : {};
  const crystal =
    artboard.crystal && machine === artboard.machine
      ? { crystal: artboard.crystal }
      : {};
  return machine === null ? size : { ...size, machine, ...cup, ...crystal };
}

/**
 * The step that sets the size of the artboard, to a hundredth of a mm, and the machine
 * that it names, which it keeps unless told, null for none; null where both stay. The
 * plates after the first and the drafts of variants go along with what lies on them.
 */
export function artboardEdit(
  document: Document,
  width: number,
  height: number,
  machine: string | null = document.artboard.machine ?? null,
): Edit | null {
  const artboard = artboardOf(document, width, height, machine);
  return (
    artboard && {
      label: `Set the artboard to ${formatMm(artboard.width)} × ${formatMm(artboard.height)} mm`,
      operations: artboardOperations(document, artboard),
    }
  );
}

/**
 * The step that lays the artboard round a cup on the rotary attachment that it is on, the
 * O1's or the X1's, the design as long as `length` along it; the refusal where the cup is
 * wrong, and null where it stays.
 */
export function cupEdit(
  document: Document,
  cup: Cup,
  length: number = document.artboard.height,
  text: Text = textOf("en"),
): Edit | string | null {
  if (cupProblem(cup) !== null) {
    const [low, high] = cupDiameters(cup);
    const [none, most] = CUP_RANGES.handle;
    return text("refused.cup", { low, high, none, most });
  }
  const { machine } = document.artboard;
  const artboard = cupArtboard(
    cup,
    length,
    isRotary(machine) ? machine : ROTARY,
  );
  if (JSON.stringify(artboard) === JSON.stringify(document.artboard)) {
    return null;
  }
  const diameters =
    artboard.cup?.top === artboard.cup?.bottom
      ? formatMm(cup.top)
      : `${formatMm(cup.top)}/${formatMm(cup.bottom)}`;
  return {
    label: `Lay the artboard round a cup of ${diameters} mm`,
    operations: [
      ...artboardOperations(document, artboard),
      ...bedAway(document),
    ],
  };
}

/** The step of a button of the rotary attachment of the X1: what holds the cup, or which end of it lies at the motor. */
function cupActEdit(document: Document, act: string): Edit | null {
  const [kind, value] = act.split(":") as [string, string];
  const cup = cupOf(document.artboard);
  const artboard = cupArtboard(
    kind === "cup-grip"
      ? { ...cup, grip: value as CupGrip }
      : { ...cup, motorEnd: value as CupEnd },
    document.artboard.height,
    X1_ROTARY,
  );
  return JSON.stringify(artboard.cup) === JSON.stringify(cup)
    ? null
    : {
        label: "Hold the cup another way",
        operations: artboardOperations(document, artboard),
      };
}

/**
 * The step that fits the artboard around what is drawn with a margin: the objects,
 * locked ones too, move so that the content starts at the margin, and the artboard takes
 * its size. Of several plates, or drafts of variants, each starts at the margin of its
 * own place, and the artboard takes the largest; a plate on a machine of its own stays as
 * it is. Null without an object, or where it fits already.
 */
export function fitEdit(
  document: Document,
  pathBounds: PathBounds,
  margin: number = FIT_MARGIN,
): Edit | null {
  const places = placesOf(document).map((place) => ({
    ...place,
    box: place.artboard ? boxOf(document, place.ids, pathBounds) : null,
  }));
  const boxes = places.flatMap(({ box }) => (box ? [box] : []));
  if (boxes.length === 0) {
    return null;
  }
  const side = (length: number) =>
    Math.ceil((length + 2 * margin) * 10 - 1e-6) / 10;
  const artboard = artboardOf(
    document,
    side(Math.max(...boxes.map((box) => box.width))),
    side(Math.max(...boxes.map((box) => box.height))),
    document.artboard.machine ?? null,
  );
  const after = artboard ? { ...document, artboard } : document;
  const operations = places.flatMap(({ ids, corner, box }) => {
    const [left, top] = corner(document);
    const [newLeft, newTop] = corner(after);
    // As exact as a place is kept, so that what lies there already doesn't move.
    const [by, down] = [
      box ? newLeft + margin - box.x : newLeft - left,
      box ? newTop + margin - box.y : newTop - top,
    ].map((each) => Math.round(each * 10_000) / 10_000) as [number, number];
    return by === 0 && down === 0 ? [] : movedBy(document, ids, by, down);
  });
  return artboard || operations.length > 0
    ? {
        label: "Fit the artboard to the content",
        operations: [
          ...operations,
          ...(artboard ? [{ type: "set-artboard" as const, artboard }] : []),
        ],
      }
    : null;
}

/** The numbers of a cake topper by the fields that show them. */
const TOPPER_KEYS = {
  topperText: "text",
  topperHeight: "height",
  stakes: "stakes",
  stakeLength: "stakeLength",
  stakeWidth: "stakeWidth",
  point: "point",
} as const;

/**
 * A cake topper as a field or its button changes it: the group and its new numbers,
 * which the window draws anew in its font; why not where they can't be, and null for
 * a field or a selection of no topper.
 */
export function topperChange(
  document: Document,
  selection: readonly Id[],
  key: string,
  typed: string,
  locale: Locale = "en",
): { readonly group: Id; readonly topper: Topper } | string | null {
  const group = selectedTopper(document, stillThere(document, selection));
  const topper = group ? document.groups?.[group]?.topper : undefined;
  if (
    !(
      group &&
      topper &&
      (Object.hasOwn(TOPPER_KEYS, key) || key === "topper:bar")
    )
  ) {
    return null;
  }
  const name = TOPPER_KEYS[key as keyof typeof TOPPER_KEYS];
  const changed = {
    ...topper,
    ...(key === "topper:bar"
      ? { bar: !topper.bar }
      : { [name]: name === "text" ? typed.trim() : parseMm(typed) }),
  };
  return topperProblem(changed)
    ? textOf(locale)("refused.topper")
    : { group, topper: changed };
}

/** The numbers of a box that its fields change. */
const BOX_KEYS = {
  boxWidth: "width",
  depth: "depth",
  boxHeight: "height",
  thickness: "thickness",
  finger: "finger",
  kerf: "kerf",
} as const;

/** The numbers of a folding box, card or envelope that its fields change. */
const FOLDING_KEYS = {
  foldLength: "length",
  foldWidth: "width",
  foldHeight: "height",
  board: "thickness",
  glueFlap: "glue",
  cardWidth: "width",
  cardHeight: "height",
} as const;

/**
 * The step of a button of a card, which folds it at its side or at its top; null
 * without a card, or where it folds there already.
 */
export function foldingActionEdit(
  document: Document,
  selection: readonly Id[],
  act: string,
): Edit | null {
  const group = selectedFolding(document, stillThere(document, selection));
  const folding = group ? document.groups?.[group]?.folding : undefined;
  const fold = act.slice("folding:".length) as CardFold;
  if (
    !(group && folding?.kind === "card") ||
    !CARD_FOLDS.includes(fold) ||
    folding.fold === fold
  ) {
    return null;
  }
  return foldingRebuild(document, group, { ...folding, fold });
}

/**
 * The step of a button of a box, which turns its lid or its outside sizes on or off;
 * why not where the box can't take that, and null without a box.
 */
export function boxActionEdit(
  document: Document,
  selection: readonly Id[],
  act: string,
  locale: Locale = "en",
): Edit | string | null {
  const group = selectedBox(document, stillThere(document, selection));
  const size = group ? document.groups?.[group]?.box : undefined;
  const key =
    act === "box:lid"
      ? "lid"
      : act === "box:outer"
        ? "outer"
        : act === "box:hinged"
          ? "hinged"
          : null;
  if (!(group && size && key)) {
    return null;
  }
  // A lid on a hinge is a lid; without a lid, none is on a hinge.
  const on = !size[key];
  const changed = {
    ...size,
    [key]: on,
    ...(key === "hinged" && on ? { lid: true } : {}),
    ...(key === "lid" && !on ? { hinged: false } : {}),
  };
  if (boxRefusal(changed)) {
    return textOf(locale)("refused.box");
  }
  return boxRebuild(document, group, changed, boxWords(locale));
}

/** The step of a button of the inspector, by what it does; null where nothing changes. */
export function actionEdit(
  document: Document,
  act: string,
  pathBounds: PathBounds,
  own: readonly Machine[] = [],
): Edit | null {
  const { width, height } = document.artboard;
  if (act === "swap") {
    const edit = artboardEdit(document, height, width);
    // A blank that lies flat turns along, with where it takes print.
    const blank = blankOn(document);
    const turned = blank && turnedBlank(blank);
    return edit && turned
      ? {
          ...edit,
          operations: [
            ...edit.operations,
            { type: "set-blank", blank: turned },
          ],
        }
      : edit;
  }
  if (act === "fit") {
    return fitEdit(document, pathBounds);
  }
  if (act.startsWith("cup-")) {
    return cupActEdit(document, act);
  }
  // A machine's working area lies as xTool Studio places the design on its bed.
  const machine = allMachines(own).find((each) => `machine:${each.id}` === act);
  if (!machine) {
    return null;
  }
  // The cup goes along from the rotary attachment of the O1 to the X1's and back.
  const moved = movedCup(document.artboard, machine.id);
  if (moved) {
    return {
      label: `Set the artboard to ${formatMm(moved.width)} × ${formatMm(moved.height)} mm`,
      operations: artboardOperations(document, moved),
    };
  }
  const edit = artboardEdit(
    document,
    machine.width,
    machine.height,
    machine.id,
  );
  return edit && machine.rotary
    ? { ...edit, operations: [...edit.operations, ...bedAway(document)] }
    : edit;
}

/**
 * What saving the artboard as a machine of the user's own, or removing the user's own
 * machine that it names, does: the machines that the settings keep then, and the step
 * that names the new machine on the artboard or the one that names none; null for any
 * other act, or where it can't, as with the most machines kept already.
 */
export function ownMachineChange(
  document: Document,
  act: string,
  own: readonly Machine[],
  name: string,
): { machines: Machine[]; edit: Edit | null } | null {
  const { artboard } = document;
  if (act === "save-machine" && own.length < MAX_OWN_MACHINES) {
    const machine = newOwnMachine(artboard, own, name);
    return {
      machines: [...own, machine],
      edit: artboardEdit(document, machine.width, machine.height, machine.id),
    };
  }
  if (act === "remove-machine") {
    return {
      machines: own.filter((each) => each.id !== artboard.machine),
      edit: artboardEdit(document, artboard.width, artboard.height, null),
    };
  }
  return null;
}

/**
 * The user's own machines with a field of the one that the artboard names changed as
 * typed, or the text of why the value is wrong.
 */
export function ownMachineField(
  document: Document,
  own: readonly Machine[],
  key: "machineName" | "machineFinest" | "machineLines",
  value: string,
  locale: Locale,
): Machine[] | string {
  const text = textOf(locale);
  const number = parseMm(value) ?? Number.NaN;
  const [low, high] =
    key === "machineFinest" ? MACHINE_RANGES.finest : MACHINE_RANGES.linesPerMm;
  if (key === "machineName") {
    const name = value.trim();
    if (name === "" || name.length > 60) {
      return text("refused.machineName");
    }
  } else if (!(number >= low && number <= high)) {
    return text("refused.machineNumber", {
      low: formatNumber(locale, low),
      high: formatNumber(locale, high),
    });
  }
  return own.map((each) =>
    each.id !== document.artboard.machine
      ? each
      : key === "machineName"
        ? { ...each, name: value.trim() }
        : key === "machineFinest"
          ? { ...each, finest: number }
          : { ...each, linesPerMm: number },
  );
}

/**
 * The colours of the picker: greys, then the colours of a circle, each clear on the
 * white artboard and apart from each other, so that the processes of a machine, which
 * xTool Studio tells by colour, are told apart at a glance.
 */
export const PALETTE = [
  "#000000",
  "#495057",
  "#adb5bd",
  "#ffffff",
  "#e03131",
  "#f76707",
  "#f59f00",
  "#fab005",
  "#2f9e44",
  "#0ca678",
  "#1098ad",
  "#1c7ed6",
  "#4263eb",
  "#7048e8",
  "#ae3ec9",
  "#d6336c",
] as const;

/**
 * The picker of a colour as HTML: none, the palette, and the picker of the system for
 * any other colour; the current colour is marked.
 */
export function colorPickerHtml(
  field: "fill" | "stroke" | "stop",
  current: string,
  locale: Locale = "en",
  gradient: "none" | "linear" | "radial" | null = null,
): string {
  const chosen = current.toLowerCase();
  const text = textOf(locale);
  const name = within(
    field === "stop" ? text("gradient.color") : text(`field.${field}`),
    locale,
  );
  const cell = (color: string | null, label: string) => {
    const value = color ?? "";
    const pressed = value === chosen ? "true" : "false";
    return (
      `<button type="button" class="swatch${color ? "" : " none"}" data-choose="${value}"` +
      `${color ? ` data-color="${color}"` : ""} aria-label="${label}" aria-pressed="${pressed}"></button>`
    );
  };
  return (
    `<div class="color-picker" role="dialog" aria-label="${escapeHtml(text("inspector.picker", { field: name }))}" data-for="${field}">` +
    // The fill is a colour or a gradient, which the picker begins.
    (gradient === null
      ? ""
      : `<div class="fill-kind" role="group" aria-label="${escapeHtml(text("gradient.title"))}">${(
          ["none", "linear", "radial"] as const
        )
          .map(
            (kind) =>
              `<button type="button" data-act="gradient:${kind}" aria-pressed="${kind === gradient}">${escapeHtml(text(kind === "none" ? "gradient.solid" : `gradient.${kind}`))}</button>`,
          )
          .join("")}</div>`) +
    `<div class="palette">${cell(null, escapeHtml(text("inspector.none")))}${PALETTE.map((color) => cell(color, color)).join("")}</div>` +
    `<label class="more">${escapeHtml(text("inspector.more"))}<input type="color" value="${/^#[0-9a-f]{6}$/.test(chosen) ? chosen : "#000000"}"></label>` +
    "</div>"
  );
}

/**
 * A number as typed, stepped by an arrow key: up by 1, down by 1, by 10 with Shift
 * and by 0.1 with Alt, to the hundredth, written as the locale writes it; null for a
 * key that is no arrow up or down, or a field that holds no number, such as a formula.
 */
export function steppedNumber(
  text: string,
  key: string,
  { shift = false, alt = false }: { shift?: boolean; alt?: boolean },
  locale: Locale = "en",
): string | null {
  const value = isFormula(text) ? null : parseMm(text);
  const way = key === "ArrowUp" ? 1 : key === "ArrowDown" ? -1 : 0;
  if (value === null || way === 0) {
    return null;
  }
  const step = shift ? 10 : alt ? 0.1 : 1;
  return formatNumber(
    locale,
    String(Math.round((value + way * step) * 100) / 100 + 0),
  );
}

/** How many mm a unit is, by what the user writes after a number: centimetres, inches. */
const UNITS: Readonly<Record<string, number>> = {
  cm: 10,
  in: 25.4,
  inch: 25.4,
  zoll: 25.4,
  '"': 25.4,
  "″": 25.4,
};

/** What a unit but mm stands after: one number, or a fraction such as 3/8 or 1 1/2. */
const MEASURED = /^(?:-?[\d.,]+(?:\s*\/\s*\d+)?|\d+\s+\d+\s*\/\s*\d+)$/;

/**
 * A number as typed, with a point or a comma, in mm where it is a length; also a sum,
 * such as 90/2 + 5, and a length in cm or inches, such as 9 cm or 3/8 in. Null for
 * anything else, such as a sum in inches, as its first part could be in mm.
 */
export function parseMm(text: string): number | null {
  const trimmed = text.trim();
  const plain = trimmed.replace(",", ".");
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(plain)) {
    return Number(plain);
  }
  const [, typed, unit = "mm"] = /^(.*?)\s*(mm|cm|inch|in|zoll|["″])?$/is.exec(
    trimmed,
  ) as unknown as [string, string, string | undefined];
  const factor = UNITS[unit.toLowerCase()];
  // A plus in front may mean so much more than now, which a field doesn't know.
  if (typed.startsWith("+") || (factor && !MEASURED.test(typed))) {
    return null;
  }
  try {
    const value = factor
      ? factor * evaluate(typed.replace(/^(\d+)\s+/, "$1+"), new Map())
      : evaluate(typed, new Map());
    return Math.round(value * 10_000) / 10_000 + 0;
  } catch {
    return null;
  }
}

/**
 * A colour as typed, with or without its #, in six digits or in three, as #rrggbb; null
 * for none, empty or by its word in the language, undefined for no colour.
 */
export function parseColor(
  text: string,
  locale: Locale = "en",
): string | null | undefined {
  const trimmed = text.trim().toLowerCase();
  const none = textOf(locale)("inspector.none").toLowerCase();
  if (trimmed === "" || trimmed === "none" || trimmed === none) {
    return null;
  }
  const hex = trimmed.replace(/^#/, "");
  return /^[0-9a-f]{6}$/.test(hex)
    ? `#${hex}`
    : /^[0-9a-f]{3}$/.test(hex)
      ? `#${hex.replace(/./g, "$&$&")}`
      : undefined;
}

/** The fields that a locked object takes all the same, as they change neither its place nor its shape. */
const LOOK_FIELDS: ReadonlySet<FieldKey> = new Set([
  "fill",
  "stroke",
  "strokeWidth",
  "partThickness",
]);

/**
 * The step that sets a field of the selection to what the user typed: an Edit, a
 * message that says what the field takes, or null when the value stays as it is.
 */
export function fieldEdit(
  document: Document,
  selection: readonly Id[],
  key: FieldKey,
  typed: string,
  pathBounds: PathBounds,
  locale: Locale = "en",
  transformPath: TransformPath = () => null,
  keepRatio = false,
): Edit | string | null {
  const text = textOf(locale);
  // A locked object keeps its place, its size and its shape, as on the canvas; of
  // several, those that aren't locked take the value.
  const chosen = stillThere(document, selection);
  if (
    chosen.length > 0 &&
    !LOOK_FIELDS.has(key) &&
    chosen.every((id) => document.objects[id]?.locked)
  ) {
    const [first] = chosen;
    return text("refused.locked", {
      name: (document.objects[first as Id] as DrawObject).name,
    });
  }
  if (key.startsWith("crystal")) {
    return crystalFieldEdit(document, selection, key, typed, locale);
  }
  if (key === "partThickness") {
    return thicknessEdit(
      document,
      stillThere(document, selection),
      typed,
      locale,
    );
  }
  // The numbers of a box, whose panels they draw again.
  if (Object.hasOwn(BOX_KEYS, key)) {
    const boxKey = BOX_KEYS[key as keyof typeof BOX_KEYS];
    const group = selectedBox(document, stillThere(document, selection));
    const size = group ? document.groups?.[group]?.box : undefined;
    const value = parseMm(typed);
    if (!(group && size)) {
      return null;
    }
    const changed = value === null ? null : { ...size, [boxKey]: value };
    if (!changed || boxRefusal(changed)) {
      return text("refused.box");
    }
    return boxRebuild(document, group, changed, boxWords(locale));
  }
  // The numbers of a folding box, card or envelope, whose outline and folds they draw again.
  if (Object.hasOwn(FOLDING_KEYS, key)) {
    const group = selectedFolding(document, stillThere(document, selection));
    const folding = group ? document.groups?.[group]?.folding : undefined;
    if (!(group && folding)) {
      return null;
    }
    const value = parseMm(typed);
    const changed = {
      ...folding,
      [FOLDING_KEYS[key as keyof typeof FOLDING_KEYS]]: value,
    } as Folding;
    if (value === null || foldingProblem(changed)) {
      return text("refused.folding");
    }
    return foldingRebuild(document, group, changed);
  }
  // A formula in a field: kept by the object, its value computed from the parameters.
  const formulaKey = (FORMULA_KEYS as readonly string[]).includes(key)
    ? (key as FormulaKey)
    : null;
  const selected = stillThere(document, selection);
  if (formulaKey && isFormula(typed) && selected.length > 0) {
    if (selected.length > 1) {
      return text("refused.formulaOne");
    }
    const object = document.objects[selected[0] as Id] as DrawObject;
    if (
      (formulaKey === "width" || formulaKey === "height") &&
      !["rect", "ellipse", "image"].includes(object.kind)
    ) {
      return text("refused.formulaSize");
    }
    const made = formulaEdit(document, selected, formulaKey, typed);
    return typeof made === "string" ? formulaRefusal(made, locale) : made;
  }
  // A plain number takes the place of a formula.
  const dropped =
    formulaKey && !isFormula(typed)
      ? selected.filter(
          (id) => document.objects[id]?.formulas?.[formulaKey] !== undefined,
        )
      : [];
  if (dropped.length > 0) {
    const plain = fieldEdit(
      withoutFormulas(document, dropped, formulaKey as FormulaKey),
      selection,
      key,
      typed,
      pathBounds,
      locale,
      transformPath,
      keepRatio,
    );
    if (typeof plain === "string") {
      return plain;
    }
    return {
      label: plain?.label ?? `Change the ${LABELS[key].toLowerCase()}`,
      operations: [
        ...dropped.map(
          (id): Operation => ({
            type: "update-object",
            id,
            patch: {
              formulas: without(
                (document.objects[id] as DrawObject).formulas as Record<
                  string,
                  string
                >,
                formulaKey as string,
              ),
            },
          }),
        ),
        ...(plain?.operations ?? []),
      ],
    };
  }
  // The numbers of a parametric shape, whose outline they draw again.
  if (
    PART_FIELD_KEYS.has(key) ||
    key === "sides" ||
    key === "points" ||
    key === "radius" ||
    key === "outer" ||
    key === "inner" ||
    key === "slit" ||
    key === "bridge" ||
    key === "spacing" ||
    PUZZLE_KEYS.has(key)
  ) {
    const only = stillThere(document, selection);
    const object =
      only.length === 1 ? document.objects[only[0] as Id] : undefined;
    const value = parseMm(typed);
    if (object?.kind !== "path" || !object.generator) {
      return null;
    }
    const generator = { ...object.generator, [key]: value } as Generator;
    if (value === null || generatorProblem(generator)) {
      return text("refused.shape");
    }
    return {
      label: `Change the ${LABELS[key].toLowerCase()}`,
      operations: [
        {
          type: "update-object",
          id: object.id,
          patch: { generator, d: generatorPath(generator) },
        },
      ],
    };
  }
  // The tabs of a shape: how many, none for 0, and how wide.
  if (key === "tabs" || key === "tabWidth") {
    const only = stillThere(document, selection);
    const object =
      only.length === 1 ? document.objects[only[0] as Id] : undefined;
    const value = parseMm(typed);
    if (!object || object.kind === "text" || object.kind === "image") {
      return null;
    }
    if (key === "tabs" && value === 0) {
      return {
        label: "Take the tabs away",
        operations: [
          { type: "update-object", id: object.id, patch: { tabs: undefined } },
        ],
      };
    }
    const tabs = {
      count: key === "tabs" ? value : (object.tabs?.count ?? 4),
      width: key === "tabWidth" ? value : (object.tabs?.width ?? 1),
    };
    if (tabsProblem(tabs)) {
      return text("refused.tabs");
    }
    return {
      label: `Set the tabs of ${object.name}`,
      operations: [
        { type: "update-object", id: object.id, patch: { tabs: tabs as Tabs } },
      ],
    };
  }
  // The words and the size of a text are the page's to set, which has the font.
  if (
    key === "text" ||
    key === "fontSize" ||
    key === "capHeight" ||
    key === "letterSpacing" ||
    key === "lineHeight" ||
    key === "arc" ||
    key === "threshold" ||
    key === "brightness" ||
    key === "contrast" ||
    key === "gamma" ||
    key === "sharpen" ||
    key === "linesPerMm" ||
    key === "cell"
  ) {
    return null;
  }
  if (key === "cupTop" || key === "cupBottom" || key === "cupHandle") {
    const value = parseMm(typed);
    if (value === null) {
      return text("refused.length", { example: formatNumber(locale, "12.5") });
    }
    const cup = cupOf(document.artboard);
    return cupEdit(
      document,
      {
        ...cup,
        top: key === "cupTop" ? value : cup.top,
        bottom: key === "cupBottom" ? value : cup.bottom,
        handle: key === "cupHandle" ? value : cup.handle,
      },
      document.artboard.height,
      text,
    );
  }
  if (key === "artboardWidth" || key === "artboardHeight") {
    const value = parseMm(typed);
    if (value === null) {
      return text("refused.length", { example: formatNumber(locale, "12.5") });
    }
    // As the artboard keeps it, to a hundredth of a mm.
    if (!(value >= 0.01)) {
      return text("refused.size");
    }
    const { width, height } = document.artboard;
    return key === "artboardWidth"
      ? artboardEdit(document, value, height)
      : artboardEdit(document, width, value);
  }
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    return null;
  }
  if (key === "fill" || key === "stroke") {
    const color = parseColor(typed, locale);
    if (color === undefined) {
      return text("refused.color");
    }
    return styleEdit(document, ids, key, color);
  }
  const value = parseMm(typed);
  if (value === null) {
    return text("refused.length", { example: formatNumber(locale, "12.5") });
  }
  if (key === "x" || key === "y") {
    const box = boxOf(document, ids, pathBounds) as Box;
    return key === "x"
      ? moveEdit(document, ids, value - box.x, 0, true)
      : moveEdit(document, ids, 0, value - box.y, true);
  }
  if (key === "rotation") {
    const object = document.objects[ids[0] as Id] as DrawObject;
    const box = boxOf(document, ids, pathBounds) as Box;
    const turn = value - angleOf(object);
    const wrapped = ((((turn + 180) % 360) + 360) % 360) - 180;
    return rotateEdit(
      document,
      ids,
      box,
      Math.round(wrapped * 100) / 100 + 0,
      transformPath,
    );
  }
  if (key === "strokeWidth") {
    return value < 0
      ? text("refused.stroke")
      : styleEdit(document, ids, key, Math.round(value * 100) / 100);
  }
  if (key === "roundDiameter") {
    const round = roundSelected(document, ids);
    if (value <= 0) {
      return text("refused.size");
    }
    if (!round) {
      return null;
    }
    // Scaled about the middle of the round part, which stays where it is.
    const factor = value / round.diameter;
    return transformEdit(
      document,
      ids,
      scaleAbout(factor, factor, round.centre),
      `Scale ${nameOf(document, ids)}`,
      transformPath,
    );
  }
  const single = document.objects[ids[0] as Id] as DrawObject;
  if (
    (key === "width" || key === "height") &&
    (ids.length > 1 || single.kind === "path")
  ) {
    if (value <= 0) {
      return text("refused.size");
    }
    const box = boxOf(document, ids, pathBounds) as Box;
    // With the proportions kept, the other side follows; a flat side stays flat.
    const [width, height] =
      key === "width"
        ? [value, keepRatio ? (box.height * value) / box.width : box.height]
        : [keepRatio ? (box.width * value) / box.height : box.width, value];
    return resizeEdit(
      document,
      ids,
      box,
      Number.isFinite(width) ? width : box.width,
      Number.isFinite(height) ? height : box.height,
      transformPath,
    );
  }
  if ((key === "width" || key === "height") && keepRatio) {
    return ratioEdit(document, ids[0] as Id, key, value, text);
  }
  // The place of a point of a path is the page's to set, which knows the points.
  if (key === "pointX" || key === "pointY") {
    return null;
  }
  const edits = (key === "cornerRadius" ? ids : ids.slice(0, 1)).map((id) =>
    sizeEdit(
      document,
      id,
      key as "width" | "height" | "cornerRadius",
      value,
      text,
    ),
  );
  const refused = edits.find((edit) => typeof edit === "string");
  const made = edits.filter((edit) => edit !== null) as Edit[];
  return (
    refused ??
    (made.length < 2
      ? (made[0] ?? null)
      : {
          label: "Change the corners",
          operations: made.flatMap((edit) => edit.operations),
        })
  );
}

function styleEdit<K extends "fill" | "stroke" | "strokeWidth">(
  document: Document,
  ids: readonly Id[],
  key: K,
  value: Style[K],
): Edit | null {
  const changed = painted(document, ids).filter((id) => {
    const style = (document.objects[id] as DrawObject).style;
    return style[key] !== value || (key === "fill" && Boolean(style.gradient));
  });
  if (changed.length === 0) {
    return null;
  }
  return {
    label: `Change the ${LABELS[key].toLowerCase()}`,
    operations: changed.map((id) => {
      const style = (document.objects[id] as DrawObject).style;
      // A colour of the fill takes the place of a gradient.
      return {
        type: "update-object",
        id,
        patch: {
          style:
            key === "fill" && style.gradient
              ? { ...style, fill: value as string | null, gradient: null }
              : { ...style, [key]: value },
        },
      };
    }),
  };
}

/** The size of a rectangle, an ellipse or a picture with its proportions kept: both sides, as one step. */
function ratioEdit(
  document: Document,
  id: Id,
  key: "width" | "height",
  typed: number,
  text: Text,
): Edit | string | null {
  const object = document.objects[id] as DrawObject;
  const size =
    object.kind === "ellipse"
      ? { width: object.radiusX * 2, height: object.radiusY * 2 }
      : object.kind === "rect" || object.kind === "image"
        ? { width: object.width, height: object.height }
        : null;
  const first = sizeEdit(document, id, key, typed, text);
  if (!size || first === null || typeof first === "string") {
    return first;
  }
  const other = key === "width" ? "height" : "width";
  const resized = applyAll(document, first.operations).document;
  const second = sizeEdit(
    resized,
    id,
    other,
    (size[other] * typed) / size[key],
    text,
  ) as Edit | null;
  return {
    label: "Change the size",
    operations: [...first.operations, ...(second?.operations ?? [])],
  };
}

/** The size of a rectangle, an ellipse or a picture, whose left and top edges stay where they are (resizedPatch). */
function sizeEdit(
  document: Document,
  id: Id,
  key: "width" | "height" | "cornerRadius",
  typed: number,
  text: Text,
): Edit | string | null {
  const object = document.objects[id] as DrawObject;
  const value = Math.round(typed * 100) / 100;
  if (key === "cornerRadius") {
    if (object.kind !== "rect") {
      return null;
    }
    return value < 0
      ? text("refused.corners")
      : value === object.cornerRadius
        ? null
        : patchEdit(id, "Change the corners", { cornerRadius: value });
  }
  if (value <= 0) {
    return text("refused.size");
  }
  const patch = resizedPatch(object, key, value);
  return patch && patchEdit(id, `Change the ${key}`, patch);
}

function patchEdit(id: Id, label: string, patch: ObjectPatch): Edit {
  return { label, operations: [{ type: "update-object", id, patch }] };
}

/** What the hint asks to click, by what waits for the click; a side for the rest. */
const PICK_HINTS: Partial<Record<string, MessageKey>> = {
  coincident: "constraints.pickPoint",
  distance: "constraints.pickPoint",
  symmetric: "constraints.pickPoint",
  "symmetric-axis": "constraints.pickAxis",
  "pin-on": "constraints.pickObject",
};

/**
 * The place of the selected point of a path on the artboard, above the fields of its
 * shape, which a value typed moves it to.
 */
export function pointHtml(
  at: readonly [number, number],
  name: string,
  locale: Locale = "en",
  side: {
    kinds: readonly string[];
    length: string;
    angle?: string;
    /** The distance that Keep the distance keeps the point from another at, as typed. */
    distance?: string;
    /**
     * What waits for a click: a kind of relation, which waits for the side, or for
     * the other point; "symmetric-axis" for the side to mirror about; "pin-on" for a
     * point of another object.
     */
    relating?: string | null;
    problem?: string | null;
    /** The degrees of freedom that the path keeps beside its place, where the solver knows them. */
    freedom?: number | null;
    /** Whether a pin holds the path in its place, so that the freedom counts the place too. */
    placed?: boolean;
    /** Whether the point starts a side, which an end of an open part doesn't. */
    hasSide?: boolean;
    /** Whether the point has a handle between two sides, so that it can keep its curves tangent. */
    curve?: boolean;
  } | null = null,
): string {
  const text = textOf(locale);
  const mm = (value: number) => formatNumber(locale, formatMm(value));
  // The point itself, which a pin holds, and the side from it to the next, which
  // constraints keep; an end of an open part has no side.
  const sideHtml = side
    ? `<div class="contour constraints"><span class="title">${escapeHtml(text("constraints.point"))}</span>` +
      `<button type="button" data-act="constrain:pin" aria-pressed="${side.kinds.includes("pin")}" title="${escapeHtml(text("constraints.pinHint"))}">${escapeHtml(text("constraints.pin"))}</button>` +
      `<button type="button" data-act="constrain:pin-on" aria-pressed="${side.kinds.includes("pin-on") || side.relating === "pin-on"}" title="${escapeHtml(text("constraints.pinOnHint"))}">${escapeHtml(text("constraints.pinOn"))}</button>` +
      // As another point: the button waits for the click on it, and symmetric then for
      // the point that starts the side to mirror about.
      `<button type="button" data-act="constrain:coincident" aria-pressed="${side.kinds.includes("coincident") || side.relating === "coincident"}">${escapeHtml(text("constraints.coincident"))}</button>` +
      `<button type="button" data-act="constrain:symmetric" aria-pressed="${side.kinds.includes("symmetric") || side.relating === "symmetric" || side.relating === "symmetric-axis"}">${escapeHtml(text("constraints.symmetric"))}</button>` +
      (side.curve
        ? `<button type="button" data-act="constrain:tangent" aria-pressed="${side.kinds.includes("tangent")}" title="${escapeHtml(text("constraints.tangentHint"))}">${escapeHtml(text("constraints.tangent"))}</button>`
        : "") +
      `<label class="field field-mm"><span class="label" title="${escapeHtml(text("constraints.distance"))}">${escapeHtml(text("constraints.distance"))}</span>` +
      `<input name="constrain-distance" value="${escapeHtml(side.distance ?? "10")}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
      `<button type="button" data-act="constrain:distance" aria-pressed="${side.kinds.includes("distance") || side.relating === "distance"}">${escapeHtml(text("constraints.keepDistance"))}</button>` +
      (side.hasSide === false
        ? ""
        : `<span class="title">${escapeHtml(text("constraints.side"))}</span>` +
          (["horizontal", "vertical"] as const)
            .map(
              (kind) =>
                `<button type="button" data-act="constrain:${kind}" aria-pressed="${side.kinds.includes(kind)}">${escapeHtml(text(`constraints.${kind}`))}</button>`,
            )
            .join("") +
          `<label class="field field-mm"><span class="label" title="${escapeHtml(text("constraints.length"))}">${escapeHtml(text("constraints.length"))}</span>` +
          `<input name="constrain-length" value="${escapeHtml(side.length)}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">mm</span></label>` +
          `<button type="button" data-act="constrain:length" aria-pressed="${side.kinds.includes("length")}">${escapeHtml(text("constraints.keepLength"))}</button>` +
          // As another side: the button waits for the click on the point that starts it.
          (["parallel", "perpendicular", "equal"] as const)
            .map(
              (kind) =>
                `<button type="button" data-act="constrain:${kind}" aria-pressed="${side.kinds.includes(kind) || side.relating === kind}">${escapeHtml(text(`constraints.${kind}`))}</button>`,
            )
            .join("") +
          `<label class="field field-deg"><span class="label" title="${escapeHtml(text("constraints.angle"))}">${escapeHtml(text("constraints.angle"))}</span>` +
          `<input name="constrain-angle" value="${escapeHtml(side.angle ?? "90")}" spellcheck="false" autocomplete="off" inputmode="decimal"><span class="unit">°</span></label>` +
          `<button type="button" data-act="constrain:angle" aria-pressed="${side.kinds.includes("angle") || side.relating === "angle"}">${escapeHtml(text("constraints.keepAngle"))}</button>`) +
      (side.relating
        ? `<p class="hint" role="status">${escapeHtml(text(PICK_HINTS[side.relating] ?? "constraints.pick"))}</p>`
        : side.problem
          ? `<p class="hint" role="alert">${escapeHtml(side.problem)}</p>`
          : "") +
      // How much of the path its constraints leave free, beside its place unless a pin
      // holds it there.
      (typeof side.freedom === "number"
        ? `<p class="hint freedom" data-freedom="${side.freedom}">${escapeHtml(
            side.placed
              ? side.freedom === 0
                ? text("constraints.determinedPlaced")
                : text("constraints.freedomPlaced", { count: side.freedom })
              : side.freedom === 0
                ? text("constraints.determined")
                : text("constraints.freedom", { count: side.freedom }),
          )}</p>`
        : "") +
      "</div>"
    : "";
  return (
    inspectorHtml(
      {
        title: text("inspector.point"),
        detail: name,
        fields: [
          field("pointX", mm(at[0]), "mm", text),
          field("pointY", mm(at[1]), "mm", text),
        ],
      },
      locale,
    ).replace(
      '<header class="inspect-head">',
      '<header class="inspect-head point">',
    ) + sideHtml
  );
}

function without(
  formulas: Readonly<Record<string, string>>,
  key: string,
): Record<string, string> {
  const { [key]: _gone, ...rest } = formulas;
  return rest;
}

/** The document as if the objects had no formula in the field, to compute a plain value. */
function withoutFormulas(
  document: Document,
  ids: readonly Id[],
  key: FormulaKey,
): Document {
  const objects = { ...document.objects };
  for (const id of ids) {
    const object = objects[id] as DrawObject;
    objects[id] = {
      ...object,
      formulas: without(object.formulas as Record<string, string>, key),
    };
  }
  return { ...document, objects };
}

/** The fields as they show their formulas: = and the formula, in place of the value. */
function withFormulas(fields: readonly Field[]): Field[] {
  return fields.map((each) =>
    each.formula === undefined ? each : { ...each, value: `=${each.formula}` },
  );
}

/** The parameters of the document, by name, each with its value or why it has none. */
export function parameterRows(
  document: Document,
  locale: Locale = "en",
): ParameterRow[] {
  let values: Map<string, number> | null = null;
  let problem = "";
  try {
    values = valuesOf(document);
  } catch (error) {
    problem = formulaRefusal((error as FormulaError).message, locale);
  }
  return Object.values(document.parameters ?? {})
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((parameter) => {
      const value = values?.get(parameter.name);
      return {
        name: parameter.name,
        expression: parameter.expression,
        value:
          value === undefined
            ? problem
            : formatNumber(locale, String(Math.round(value * 1000) / 1000)),
      };
    });
}

/** The parameters as HTML: a row for each, and a row that adds one. */
/** The button beside a field that opens the parameters to put into it. */
function ratioButton(keepRatio: boolean, text: Text): string {
  const label = escapeHtml(text("inspector.keepRatio"));
  return `<button type="button" class="ratio" tabindex="-1" data-ratio aria-pressed="${keepRatio}" aria-label="${label}" title="${label}">${iconSvg(keepRatio ? Link2 : Unlink2)}</button>`;
}

/** A parameter as the list of a field offers it: its name and its value now. */
export interface Variable {
  readonly name: string;
  readonly value: string;
}

/** The parameters that a field can take, all but one whose own expression it is. */
export function variablesOf(
  document: Document,
  locale: Locale = "en",
  without: string | null = null,
): Variable[] {
  return parameterRows(document, locale)
    .filter((row) => row.name !== without)
    .map(({ name, value }) => ({ name, value }));
}

/**
 * The name of a parameter that is being typed before the cursor of a field: where it
 * begins and what of it is typed, empty right after the "=" that begins a formula;
 * null where the field holds no formula, or the cursor follows no name.
 */
export function typedName(
  value: string,
  caret: number,
  formula: boolean,
): { start: number; typed: string } | null {
  const before = value.slice(0, caret);
  if (formula && !before.trimStart().startsWith("=")) {
    return null;
  }
  const name = /[\p{L}_][\p{L}\p{N}_]*$/u.exec(before);
  if (name && !/[\p{N}.,]$/u.test(before.slice(0, name.index))) {
    return { start: name.index, typed: name[0] };
  }
  return /^\s*=\s*$/.test(before) ? { start: caret, typed: "" } : null;
}

/**
 * The parameters whose names fit what is typed: those that begin with it first, then
 * those that hold it, whatever the case; none where one is typed whole already.
 */
export function matchingVariables(
  variables: readonly Variable[],
  typed: string,
): Variable[] {
  const lower = typed.toLocaleLowerCase();
  const name = (each: Variable) => each.name.toLocaleLowerCase();
  const begin = variables.filter((each) => name(each).startsWith(lower));
  const hold = variables.filter(
    (each) => !begin.includes(each) && name(each).includes(lower),
  );
  const found = [...begin, ...hold];
  return found.length === 1 && found[0]?.name === typed ? [] : found;
}

/** The list of the parameters under a field, the one that Enter takes marked; or why it has none. */
export function variablesMenuHtml(
  variables: readonly Variable[],
  locale: Locale = "en",
  active = -1,
): string {
  const text = textOf(locale);
  const items = variables
    .map(
      (variable, index) =>
        `<button type="button" role="menuitem" tabindex="-1" data-insert="${escapeHtml(variable.name)}"${index === active ? ' aria-selected="true"' : ""}>` +
        `<span class="name">${escapeHtml(variable.name)}</span>` +
        `<span class="value">${escapeHtml(variable.value)}</span></button>`,
    )
    .join("");
  return items || `<p class="hint">${escapeHtml(text("parameters.none"))}</p>`;
}

function parametersHtml(rows: readonly ParameterRow[], text: Text): string {
  const items = rows
    .map(
      (row) =>
        `<li data-parameter="${escapeHtml(row.name)}"><input name="parameter-rename" class="name" value="${escapeHtml(row.name)}" title="${escapeHtml(text("parameters.renameHint"))}" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(text("parameters.rename", { name: row.name }))}">` +
        `<input name="parameter-expression" value="${escapeHtml(row.expression)}" spellcheck="false" autocomplete="off" data-formula="parameter" aria-label="${escapeHtml(text("parameters.expression"))}">` +
        `<output>${escapeHtml(row.value)}</output>` +
        `<button type="button" data-act="parameter:remove" aria-label="${escapeHtml(text("parameters.remove", { name: row.name }))}">×</button></li>`,
    )
    .join("");
  return (
    `<div class="parameters"><span class="title">${escapeHtml(text("parameters.title"))}</span>` +
    `<ul>${items}</ul>` +
    `<div class="add-parameter"><input name="parameter-name" placeholder="${escapeHtml(text("parameters.name"))}" spellcheck="false" autocomplete="off" aria-label="${escapeHtml(text("parameters.name"))}">` +
    `<input name="parameter-new" placeholder="${escapeHtml(text("parameters.expression"))}" spellcheck="false" autocomplete="off" data-formula="parameter" aria-label="${escapeHtml(text("parameters.expression"))}">` +
    `<button type="button" data-act="parameter:add" title="${escapeHtml(text("hint.parameterAdd"))}">${escapeHtml(text("parameters.add"))}</button></div>` +
    `<p class="hint">${escapeHtml(text("parameters.hint"))}</p></div>`
  );
}

/** The families that the list of fonts offers, in its groups. */
export interface FontGroups {
  /** The fonts that the document keeps, which the user loaded. */
  readonly document: readonly string[];
  /** The fonts of the system, or null while they are still being read. */
  readonly system: readonly string[] | null;
}

/**
 * The list of the fonts under the button of a text: loading a font file first, then
 * the fonts of the document, the one of Promptline and those of the system, each with
 * a place for the preview of the text in it, the chosen one marked.
 */
export function fontMenuHtml(
  groups: FontGroups,
  chosen: string,
  locale: Locale = "en",
  /** Whether the fonts of single lines are listed, which a cake topper doesn't take. */
  singleLine = true,
): string {
  const text = textOf(locale);
  const option = (family: string) =>
    `<button type="button" role="option" data-family="${escapeHtml(family)}" aria-selected="${family === chosen}">` +
    `<span class="family">${escapeHtml(family)}</span>` +
    `<span class="preview" data-preview="${escapeHtml(family)}"></span></button>`;
  const group = (title: string, families: readonly string[]) =>
    families.length > 0
      ? `<div class="group" role="group" aria-label="${escapeHtml(title)}"><span class="title">${escapeHtml(title)}</span>${families.map(option).join("")}</div>`
      : "";
  return (
    `<button type="button" class="load" data-load-font>${escapeHtml(text("fonts.load"))}</button>` +
    group(text("fonts.document"), groups.document) +
    group(text("fonts.app"), [FONT_FAMILY]) +
    group(text("fonts.singleLine"), singleLine ? SINGLE_LINE_FAMILIES : []) +
    (groups.system === null
      ? `<p class="hint">${escapeHtml(text("fonts.reading"))}</p>`
      : group(
          text("fonts.system"),
          groups.system.filter(
            (family) =>
              family !== FONT_FAMILY &&
              !isSingleLine(family) &&
              !groups.document.includes(family),
          ),
        ))
  );
}

/**
 * The preview of a text in a font: its outline as SVG, fitted to its box; empty where
 * the font draws nothing of it.
 */
export function fontPreviewSvg(
  d: string | null,
  bounds: readonly [number, number, number, number] | null,
  strokes = false,
): string {
  if (!(d && bounds)) {
    return "";
  }
  const [left, top, right, bottom] = bounds;
  const width = Math.max(right - left, 0.01);
  const height = Math.max(bottom - top, 0.01);
  const box = [left, top, width, height]
    .map((value) => Math.round(value * 100) / 100)
    .join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><path d="${escapeHtml(d)}" ${strokes ? 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"' : 'fill="currentColor"'}/></svg>`;
}

/** The providers of pictures whose names the interface knows. */
const PROVIDERS = ["chatgpt", "openai", "google", "openrouter"] as const;

/**
 * What a generated picture was asked for, by which provider, and what it cost where a
 * key of the user's own paid for it, as the inspector says it.
 */
export function generatedText(generated: Generated, text: Text): string {
  // The user's own picture, whose ends Promptline joined here.
  if (generated.provider === "promptline") {
    return text("inspector.joined");
  }
  const known = PROVIDERS.find((each) => each === generated.provider);
  const provider = known ? text(`provider.${known}`) : generated.provider;
  const said = generated.model
    ? text("inspector.generatedModel", {
        provider,
        model: generated.model,
        prompt: generated.prompt,
      })
    : text("inspector.generated", { provider, prompt: generated.prompt });
  return generated.cost === undefined
    ? said
    : text("inspector.generatedCost", {
        said,
        cost: formatDollars(text, generated.cost),
      });
}
