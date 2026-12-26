/**
 * A project of xTool Studio, the file with the extension .xs that it opens in a tab of
 * its own when it gets its path: a zip of JSON, as xTool Studio 1.11 writes it, with one
 * canvas of the vector outlines of the document in mm and, where the artboard is that
 * of a machine that Promptline knows, that machine. xTool doesn't document the format;
 * what is here is what xTool Studio writes and opened in a test.
 */
import { strToU8, zipSync } from "fflate";
import { dataUrlBytes } from "../base64.ts";
import { printedAlready } from "./align-marks.ts";
import { X1_ORIGIN } from "./bed.ts";
import { C1_TOOL_INFO, c1ExportType, c1ExportValues } from "./c1-tools.ts";
import { X1_ROTARY } from "./cup.ts";
import { drawnPictures } from "./drawn-shapes.ts";
import { outlinesToMake } from "./dxf.ts";
import { colorAt } from "./gradient.ts";
import { pictureSize } from "./image.ts";
import { ironedDocument } from "./iron-on.ts";
import { type OwnWork, ownWorkKey } from "./material-library.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  LASER_MODULES,
  type Laser,
  type LaserModule,
  laserKey,
  laserOn,
  moduleKind,
  moduleOf,
  type ProcessModules,
} from "./materials.ts";
import type {
  Artboard,
  Document,
  DrawObject,
  Id,
  Matrix,
  Picture,
  Process,
  Style,
} from "./model.ts";
import type { Point } from "./path-data.ts";
import type { PrintPass } from "./print-passes.ts";
import { boundsOf } from "./region.ts";
import { multiply } from "./transform.ts";
import {
  CHUCK_MODE,
  isRotaryMode,
  modulesOn,
  onRollers,
  rotaryData,
  rotaryFrame,
  rotaryMode,
} from "./x1-rotary.ts";
import { inkKey, inkProcessing, inkValues, RELIEF_PRINT } from "./xs-inks.ts";

/**
 * What the X1 engraves by besides the power and the speed, as xTool Studio names it:
 * the lines per cm (`density`), the dots of a picture (`dpi`, `dotDuration`) and the
 * beam of the galvo (`galvoLightMode`, `fourAxis` where it swings), which the CO2 has
 * none of. xTool Studio shows of them what the module and the processing take.
 */
function engravingValues(
  laser: Laser,
  head: LaserModule,
): Record<string, unknown> {
  return {
    ...(laser.lines === undefined ? {} : { density: laser.lines }),
    ...(laser.dpi === undefined ? {} : { dpi: laser.dpi }),
    ...(laser.dot === undefined ? {} : { dotDuration: laser.dot }),
    ...(laser.beam === undefined || head === DEFAULT_MODULE
      ? {}
      : {
          galvoLightMode: laser.beam === "vertical" ? "vertical" : "fourAxis",
        }),
  };
}

/** How xTool Studio processes an object of each process of Promptline; none for the others. */
export const XS_PROCESSING: Partial<Record<Process, string>> = {
  cut: "VECTOR_CUTTING",
  score: "VECTOR_ENGRAVING",
  "engrave-vector": "FILL_VECTOR_ENGRAVING",
  "engrave-raster": "BITMAP_ENGRAVING",
};

/** How the processing type of an engraving of the laser is where it has no fill: a line. */
const OUTLINED: Readonly<Record<string, string>> = {
  FILL_VECTOR_ENGRAVING: "VECTOR_ENGRAVING",
};

/**
 * How xTool Studio processes a shape where a machine processes a picture by what
 * Promptline does in raster: a print of a bitmap is one of pictures alone.
 */
const SHAPE_PROCESSING: Readonly<Record<string, string>> = {
  BITMAP_PRINT: "VECTOR_PRINT",
};

/** The processing types that fill a shape, rather than follow its line: engravings, prints and the tools of the C1 that fill. */
const FILLS: ReadonlySet<string> = new Set([
  "FILL_VECTOR_ENGRAVING",
  "VECTOR_PRINT",
  ...Object.values(C1_TOOL_INFO)
    .filter((tool) => tool.fills)
    .map((tool) => tool.type),
]);

/** The processing types that print, in the colours that a shape is drawn in. */
const PRINTS: ReadonlySet<string> = new Set([
  "VECTOR_PRINT",
  "BITMAP_PRINT",
  "INK_PRINT",
]);

/** How xTool Studio processes a picture where a machine processes it by what Promptline engraves. */
const PICTURE_PROCESSING: Readonly<Record<string, string>> = {
  FILL_VECTOR_ENGRAVING: "BITMAP_ENGRAVING",
  BITMAP_ENGRAVING: "BITMAP_ENGRAVING",
  INK_PRINT: "INK_PRINT",
  VECTOR_PRINT: "BITMAP_PRINT",
  BITMAP_PRINT: "BITMAP_PRINT",
};

/**
 * The processing types that xTool Studio's image correction takes round a cup: the O1's
 * prints, and the areas and pictures of the X1, not its lines.
 */
const CORRECTED = {
  VECTOR_PRINT: true,
  BITMAP_PRINT: true,
  FILL_VECTOR_ENGRAVING: true,
  BITMAP_ENGRAVING: true,
} as const;

/** What the X1 engraves round a cup, where xTool Studio offers no cut. */
const X1_ROUND: Partial<Record<Process, string>> = {
  score: "VECTOR_ENGRAVING",
  "engrave-vector": "FILL_VECTOR_ENGRAVING",
  "engrave-raster": "BITMAP_ENGRAVING",
};

/** How the O1 prints each process of Promptline: in colour and white, as it cuts nothing. */
const O1_PROCESSING: Partial<Record<Process, string>> = {
  "engrave-vector": "VECTOR_PRINT",
  "engrave-raster": "BITMAP_PRINT",
  "print-and-cut": "VECTOR_PRINT",
};

/**
 * What the O1 prints by on its boards, as xTool's own projects of the O1 save it: a
 * layer of white under the colour, at 720 dpi, the ink cured by the UV lamp at half its
 * power. xTool Studio takes the board from `meshSize`, 1 the large one and 2 the small
 * one, which must be the board that lies in the O1 when it prints.
 */
const O1_DATA = {
  direction: 0,
  curingDirection: 2,
  curingPower: 50,
  whiteEdgeReduction: 0.05,
  whiteMixChannel: "WV",
  whiteFixSliceNum: 1,
  renderingIntent: "PERCEPTION",
  optionalIccFileName: "default",
  dpiAndPassNum: "720_720",
  isSplit720dpi: true,
  feathering: 100,
  inkSavingMode: "cmyk",
  paramTemplate: "official",
  halfToningType: "FLOYD_TYPE",
  highSpeedPrint: false,
  imagePrinting: false,
  zAxisSink: 2,
  zAxisSinkDistant: 0.032,
} as const;

/**
 * What a print of the O1 starts with, as in xTool's own projects: white, then colour,
 * one layer of each, of hard white, with the varnish's finish that xTool Studio
 * chooses; the user sets white and varnish there for the material.
 */
const O1_START = {
  imageCorrection: false,
  inkMode: "WC",
  inkModeGroup: "normal",
  fluorInkMode: "Vr",
  whiteInkType: "HW",
  printThickness: 0.5,
  isRaised: false,
  edgeChamfer: "vertical",
  edgeWidth: 0.2,
  cutAngle: 45,
  glossType: "sandBlasting",
  dynamicFields: {},
  "inkLayer-1": 1,
  "inkLayer-2": 1,
} as const;

/**
 * The values that a profile of xTool Studio starts with, by its processing type: for
 * the laser those that xTool Studio gives a new object, 1 % of the power at 20 mm/s
 * once, which the user sets for the material before the machine runs; for the ink of
 * the C1 those of its profile; xTool Studio's own for the others.
 */
const LASER_START = {
  power: 1,
  speed: 20,
  repeat: 1,
  processHead: "LASER",
} as const;
export const XS_VALUES: Readonly<Record<string, Record<string, unknown>>> = {
  VECTOR_CUTTING: LASER_START,
  VECTOR_ENGRAVING: LASER_START,
  FILL_VECTOR_ENGRAVING: LASER_START,
  // A picture as xTool Studio engraves one: in its own dots, Jarvis's, unless the
  // picture says otherwise.
  BITMAP_ENGRAVING: { ...LASER_START, bitmapMode: "Jarvis" },
  INK_PRINT: {
    dpi: 1200,
    speed: 300,
    bitmapMode: "grayscale",
    colorDensity: 100,
    processHead: "PRINTER",
  },
  VECTOR_PRINT: O1_START,
  BITMAP_PRINT: O1_START,
  [RELIEF_PRINT]: O1_START,
};

/**
 * The print passes of one print of the O1 (plate-passes.ts): the pass that each picture
 * prints, by its id, and the depth map that each relief prints from, as a data URL, with
 * whether its near is black.
 */
export interface PassInks {
  readonly passes: ReadonlyMap<Id, PrintPass>;
  readonly depths: ReadonlyMap<
    Id,
    { readonly src: string; readonly inverted: boolean }
  >;
}

/**
 * A picture's display printing its pass: a relief by its processing, its depth map on
 * it; what tells its profile apart, and the values that it prints by, else null.
 */
function inkedDisplay(
  display: Record<string, unknown>,
  pass: PrintPass | undefined,
  depth: { readonly src: string; readonly inverted: boolean } | undefined,
): { key: string; values: Record<string, unknown> } | null {
  const customData = display.customData as { processingType?: string };
  if (!pass || !customData.processingType) {
    return null;
  }
  display.customData = { processingType: inkProcessing(pass) };
  if (pass.ink === "relief" && depth) {
    display.depthImg = depth.src;
  }
  const inverted = depth?.inverted === true;
  return {
    key: `${inkKey(pass)} ${inverted}`,
    values: inkValues(pass, inverted),
  };
}

export interface XsMachine {
  /** The id of the machine in Promptline, as an artboard names it. */
  readonly machine: string;
  readonly width: number;
  readonly height: number;
  readonly code: string;
  readonly extId: string;
  /** The name of its extension in xTool Studio, where it isn't its id. */
  readonly extName?: string;
  readonly mode: string;
  readonly processing: Partial<Record<Process, string>>;
  /** What its mode prints by, beside the size of its frame; none for the others. */
  readonly data?: Readonly<Record<string, unknown>>;
  /** Whether it works round a cup, whose size is that of the artboard. */
  readonly rotary?: true;
}

/** The code of the X1 in xTool Studio. */
const X1_CODE = "JS001";

/**
 * The machines of xTool whose working area the artboard presets have, as xTool Studio
 * names them: the laser X1, the cutter C1 on its mat and the printer O1, each with the
 * mode of its canvas and how it processes each process of Promptline. The C1 cuts with its
 * knife, presses a line where Promptline scores, and prints with ink what Promptline engraves.
 */
export const XS_MACHINES: readonly XsMachine[] = [
  {
    machine: "x1",
    width: 615,
    height: 320,
    code: X1_CODE,
    extId: "X1",
    mode: "LASER_PLANE",
    processing: XS_PROCESSING,
  },
  {
    machine: "c1",
    width: 304.8,
    height: 304.8,
    code: "DQ003",
    extId: "DQ003",
    mode: "MULTI_MATERIAL",
    processing: {
      cut: "DQ_FINE_CUT",
      score: "DQ_PRESS_LINE",
      "engrave-vector": "INK_PRINT",
      "engrave-raster": "INK_PRINT",
      "print-and-cut": "INK_PRINT",
    },
  },
  {
    machine: "o1",
    width: 330,
    height: 420,
    code: "DT002",
    extId: "DT002",
    extName: "O1 omni printer",
    mode: "UV_PRINT",
    processing: O1_PROCESSING,
    data: { ...O1_DATA, meshSize: 1 },
  },
  {
    machine: "o1-small",
    width: 330,
    height: 122,
    code: "DT002",
    extId: "DT002",
    extName: "O1 omni printer",
    mode: "UV_PRINT",
    processing: O1_PROCESSING,
    data: { ...O1_DATA, meshSize: 2 },
  },
  {
    machine: "o1-rotary",
    width: 314,
    height: 150,
    code: "DT002",
    extId: "DT002",
    extName: "O1 omni printer",
    mode: "ROTATE_ATTACHMENT",
    processing: O1_PROCESSING,
    data: {
      ...O1_DATA,
      fullWrapLayout: false,
      rotaryPrintExpandTop: 0,
      rotaryPrintExpandBottom: 0,
    },
    rotary: true,
  },
  {
    machine: X1_ROTARY,
    width: 251.33,
    height: 150,
    code: X1_CODE,
    extId: "X1",
    // Its other mode is that of the rollers, by the cup (x1-rotary.ts).
    mode: CHUCK_MODE,
    processing: X1_ROUND,
    rotary: true,
  },
];

/** The mode of xTool Studio's canvas for an artboard of a machine. */
function modeOf(machine: XsMachine, artboard: Artboard): string {
  return machine.machine === X1_ROTARY ? rotaryMode(artboard) : machine.mode;
}

/**
 * What the mode of xTool Studio's canvas says: of the cup on the X1's attachment, or of
 * the O1's board or the cup unrolled with its frame; nothing of the others.
 */
function modeData(
  machine: XsMachine,
  artboard: Artboard,
): Record<string, unknown> {
  if (machine.machine === X1_ROTARY) {
    return rotaryData(artboard);
  }
  const { width, height } = machine.rotary ? artboard : machine;
  return machine.data
    ? { ...machine.data, frameWidth: width, frameHeight: height }
    : {};
}

/**
 * From the artboard to xTool Studio's canvas. That of the X1 is the frame of its overview
 * camera: the objects move by where the laser's origin lies in it, by the corner of the
 * overview photo where they lie on one, so that they lie on the same material in xTool
 * Studio; round a cup, they turn as the X1 holds it. The others' is the artboard.
 */
function canvasFrame(
  document: Document,
  machine: XsMachine | undefined,
): Matrix {
  if (machine?.machine === X1_ROTARY) {
    return rotaryFrame(document.artboard);
  }
  const photo = document.bed?.photo;
  const [x, y] =
    machine?.machine !== "x1"
      ? [0, 0]
      : photo?.camera === "far"
        ? [-photo.x, -photo.y]
        : X1_ORIGIN;
  return [1, 0, 0, 1, x, y];
}

/**
 * The machine of xTool that an artboard is made for: the one that it names, or, where
 * it names none, the one of its size, as an artboard of an older Promptline names
 * none; round a cup only where named, as the cup gives the size.
 */
export function xsMachineOf(artboard: {
  readonly width: number;
  readonly height: number;
  readonly machine?: string | undefined;
}): XsMachine | undefined {
  return artboard.machine === undefined
    ? XS_MACHINES.find(
        (each) =>
          !each.rotary &&
          each.width === artboard.width &&
          each.height === artboard.height,
      )
    : XS_MACHINES.find((each) => each.machine === artboard.machine);
}

/**
 * The machine of xTool of a project of xTool Studio, by its device and the mode of its
 * canvas: the O1 by its board, it or the X1 round a cup on its rotary attachment.
 */
export function xsMachineFrom(
  device: { readonly extId?: unknown; readonly deviceCode?: unknown },
  mode: unknown,
  data: { readonly meshSize?: unknown },
): XsMachine | undefined {
  const all = XS_MACHINES.filter(
    (each) => each.extId === device.extId || each.code === device.deviceCode,
  );
  return (
    all.find(
      (each) =>
        each.rotary &&
        (each.machine === X1_ROTARY ? isRotaryMode(mode) : each.mode === mode),
    ) ??
    all.find(
      (each) =>
        each.mode === mode &&
        (each.data?.meshSize ?? data.meshSize) === data.meshSize,
    ) ??
    all[0]
  );
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * A number of a matrix, which stands for the thousands of pixels of a picture: rounded
 * to a ten-thousandth, as a length is, the mm of each pixel laid a picture of 330 mm
 * 0.3 mm beside the line that cuts it.
 */
const exact = (value: number) => Math.round(value * 1e10) / 1e10 + 0;

const toInt = (color: string) => Number.parseInt(color.slice(1), 16);

function apply(matrix: Matrix, [x, y]: Point): Point {
  const [a, b, c, d, e, f] = matrix;
  return [a * x + c * y + e, b * x + d * y + f];
}

/**
 * A matrix as xTool Studio keeps a display, which it makes again from these alone when
 * it opens the project, not from its transform: the turn of its x axis in degrees, the
 * lengths of its axes as its scale, and the rest as the skew of its y axis in radians,
 * a mirror among it, as xTool Studio takes a matrix apart itself when it saves one. A
 * picture mirrored sideways is thus turned by 180° with a skew of π; without the skew,
 * xTool Studio would turn it on its head and above its place.
 */
function xsPlacement([a, b, c, d]: Matrix): {
  angle: number;
  scale: { x: number; y: number };
  skew: { x: number; y: number };
} {
  const turn = Math.atan2(b, a);
  // Between -π and π, the way the y axis leans from where the turn alone puts it.
  let lean = turn - Math.atan2(-c, d);
  if (lean > Math.PI) {
    lean -= 2 * Math.PI;
  } else if (lean <= -Math.PI) {
    lean += 2 * Math.PI;
  }
  return {
    angle: tidy((turn * 180) / Math.PI),
    scale: { x: exact(Math.hypot(a, b)), y: exact(Math.hypot(c, d)) },
    skew: { x: exact(lean), y: 0 },
  };
}

/** The bytes of a data URL of base64, and the ending of its type. */
function bytesOf(url: string): { bytes: Uint8Array; ending: string } {
  const ending = url.startsWith("data:image/jpeg") ? "jpg" : "png";
  return { bytes: dataUrlBytes(url), ending };
}

/**
 * A picture as a bitmap of xTool Studio, its file in the resources of the project:
 * where Promptline engraves it, its engraving dot by dot, which xTool Studio passes
 * through as it is, or in greys, which it engraves in greys; as it came otherwise,
 * which xTool Studio engraves in its own dots. Null for a picture it can't read.
 */
function pictureDisplay(
  object: Picture,
  process: Process,
  zOrder: number,
  id: string,
  processing: Partial<Record<Process, string>>,
): {
  display: Record<string, unknown>;
  file: string;
  bytes: Uint8Array;
  bitmapMode: string | undefined;
} | null {
  const { bytes, ending } = bytesOf(object.src);
  const size = pictureSize(bytes);
  if (!size) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  // From the pixels of the picture to mm on the artboard.
  const [sx, sy] = [object.width / size.width, object.height / size.height];
  const placed = xsPlacement([a * sx, b * sx, c * sy, d * sy, e, f]);
  const { scale } = placed;
  const typed = process === "none" ? undefined : processing[process];
  const processingType = typed ? PICTURE_PROCESSING[typed] : undefined;
  const bitmapMode = object.raster
    ? object.raster.mode === "grey"
      ? "grayscale"
      : "passthrough"
    : undefined;
  const file = `${id}.${ending}`;
  const [x, y] = [tidy(e), tidy(f)];
  return {
    file,
    bytes,
    bitmapMode,
    display: {
      id,
      name: object.name,
      type: "BITMAP",
      x,
      y,
      angle: placed.angle,
      scale,
      skew: placed.skew,
      pivot: { x: 0, y: 0 },
      localSkew: placed.skew,
      offsetX: x,
      offsetY: y,
      lockRatio: true,
      isClosePath: false,
      zOrder,
      groupTags: [],
      groupTag: "",
      layerTag: "#000000",
      layerColor: "#000000",
      visible: true,
      originColor: "#000000",
      enableTransform: true,
      visibleState: true,
      lockState: false,
      resourceOrigin: "",
      customData: processingType ? { processingType } : {},
      rootComponentId: "",
      minCanvasVersion: "0.0.0",
      alpha: 1,
      fill: { paintType: "color", visible: false, color: 0, alpha: 1 },
      stroke: {
        paintType: "color",
        visible: false,
        color: 0,
        alpha: 1,
        width: 1,
        cap: "butt",
        join: "miter",
        miterLimit: 4,
        alignment: 0.5,
      },
      effects: [],
      transform: [
        exact(a * sx),
        exact(b * sx),
        exact(c * sy),
        exact(d * sy),
        x,
        y,
      ],
      width: tidy(object.width * Math.hypot(a, b)),
      height: tidy(object.height * Math.hypot(c, d)),
      isFill: true,
      filterList: [],
      grayValue: [0, 255],
      sharpness: 50,
      brightness: 0,
      contrast: 0,
      colorInverted: false,
      originWidth: size.width,
      originHeight: size.height,
      dpi: { dpiX: tidy(25.4 / scale.x), dpiY: tidy(25.4 / scale.y) },
      isGray: false,
      format: ending,
      resourcePath: `resources/${file}`,
      opacity: 1,
    },
  };
}

/** The colour that fills a shape, of a gradient its first; null for one that is only a line. */
function fillOf({ fill, gradient }: Style): string | null {
  return fill ?? (gradient ? colorAt(gradient, 0) : null);
}

/** How much wider a line is drawn on the artboard than its style says, by the transform of its object. */
function widened([a, b, c, d]: Matrix): number {
  return Math.sqrt(Math.abs(a * d - b * c));
}

/** One object of the canvas of xTool Studio: a path in mm, from the top left corner of its box. */
function display(
  object: DrawObject,
  process: Process,
  zOrder: number,
  id: string,
  processing: Partial<Record<Process, string>>,
): Record<string, unknown> | null {
  const own = processing[process];
  const typed = own && (SHAPE_PROCESSING[own] ?? own);
  // What a machine prints, it prints filled as it is drawn, as an engraving of a fill.
  const fills = typed !== undefined && FILLS.has(typed);
  const outlines = outlinesToMake(object);
  if (!outlines || object.kind === "image") {
    return null;
  }
  const lines = outlines
    .map((outline) => ({
      points: outline.points.map((point) => apply(object.transform, point)),
      closed: outline.closed,
    }))
    .filter((line) => line.points.length > 1);
  const box = boundsOf(lines.map((line) => line.points));
  if (!box) {
    return null;
  }
  const { x: left, y: top, width, height } = box;
  const dPath = lines
    .map(
      (line) =>
        line.points
          .map(
            ([x, y], at) =>
              `${at === 0 ? "M" : "L"}${tidy(x - left)} ${tidy(y - top)}`,
          )
          .join(" ") + (line.closed ? " Z" : ""),
    )
    .join(" ");
  // A filled engraving has the colour of its fill, which xTool Studio fills with the
  // colour of its line; any other the colour of its stroke.
  const { stroke, strokeWidth } = object.style;
  const fill = fillOf(object.style);
  const filled = fills && fill !== null;
  const color = (filled ? fill : stroke) ?? fill ?? "#000000";
  const [x, y] = [tidy(left), tidy(top)];
  // An engraving without a fill is a line, as xTool Studio engraves its outline.
  const processingType =
    typed && !filled && fills ? (OUTLINED[typed] ?? typed) : typed;
  return {
    id,
    name: object.name,
    type: "PATH",
    x,
    y,
    angle: 0,
    scale: { x: 1, y: 1 },
    skew: { x: 0, y: 0 },
    pivot: { x: 0, y: 0 },
    localSkew: { x: 0, y: 0 },
    offsetX: x,
    offsetY: y,
    lockRatio: true,
    isClosePath: lines.every((line) => line.closed),
    zOrder,
    groupTags: [],
    groupTag: "",
    layerTag: color,
    layerColor: color,
    visible: true,
    originColor: "#000000",
    enableTransform: true,
    enableDash: false,
    visibleState: true,
    lockState: false,
    resourceOrigin: "",
    customData: processingType ? { processingType } : {},
    rootComponentId: "",
    minCanvasVersion: "0.0.0",
    alpha: 1,
    fill: {
      paintType: "color",
      visible: filled,
      color: toInt(fill ?? color),
      alpha: 1,
    },
    stroke: {
      paintType: "color",
      visible: true,
      color: toInt(color),
      alpha: 1,
      // As wide as it is drawn; a fill without a line has none that a printer could add.
      width:
        filled && stroke === null
          ? 0
          : tidy(strokeWidth * widened(object.transform)),
      cap: "butt",
      join: "miter",
      miterLimit: 4,
      alignment: 0.5,
      dashOffset: 0,
    },
    effects: [],
    transform: [1, 0, 0, 1, x, y],
    width: tidy(width),
    height: tidy(height),
    isFill: filled,
    lineColor: toInt(color),
    fillColor: toInt(fill ?? color),
    dPath,
    fillRule: "nonzero",
    graphicX: x,
    graphicY: y,
    isCompoundPath: lines.length > 1,
    sourceId: "",
  };
}

/**
 * The objects that a job of the X1 or the C1 leaves out, as the O1 printed them before
 * it: alignment marks and the print that they frame, which the job shows where they lie
 * but neither lasers nor prints again (align-marks.ts).
 */
function leftAsPrinted(
  document: Document,
  machine: XsMachine | undefined,
): ReadonlySet<string> {
  return machine?.machine === "x1" || machine?.machine === "c1"
    ? printedAlready(document)
    : new Set();
}

/** A display left as printed, without the processing that would make it again. */
function printedBefore(
  made: Record<string, unknown> | null,
  printed: boolean,
): Record<string, unknown> | null {
  return made && printed ? { ...made, customData: {} } : made;
}

/**
 * The objects of a layer as the file takes them, from the bottom up, and the names of
 * those that it can't: shapes of which xTool Studio makes only a picture drawn as one, the
 * shades of an engraving in raster and the gradients of a print; and a shape that is
 * printed with a line of another colour as its fill and its line above it, as a path of
 * xTool Studio has one colour. What the job leaves as printed only shows, as it is.
 */
function objectsToFile(
  objects: readonly DrawObject[],
  processOf: (object: DrawObject) => Process,
  typeOf: (process: Process) => string | undefined,
  left: ReadonlySet<Id>,
): { readonly objects: DrawObject[]; readonly skipped: string[] } {
  const made: DrawObject[] = [];
  const skipped: string[] = [];
  // Shapes of one process, one after the other, that go as pictures: they may overlap.
  let run: DrawObject[] = [];
  const draw = () => {
    const { pictures, empty } = drawnPictures(run);
    made.push(...pictures);
    skipped.push(...empty.map((object) => object.name));
    run = [];
  };
  for (const object of objects) {
    const type = typeOf(processOf(object));
    const { style } = object;
    const drawn = object.kind !== "image" && !left.has(object.id) && type;
    if (
      drawn &&
      (type === "BITMAP_ENGRAVING" || (PRINTS.has(type) && style.gradient))
    ) {
      const [first] = run;
      if (first && processOf(first) !== processOf(object)) {
        draw();
      }
      run.push(object);
      continue;
    }
    draw();
    if (
      drawn &&
      PRINTS.has(type) &&
      style.fill !== null &&
      style.stroke !== null &&
      style.stroke !== style.fill &&
      style.strokeWidth > 0
    ) {
      made.push(
        { ...object, style: { ...style, stroke: null } },
        { ...object, style: { ...style, fill: null } },
      );
    } else {
      made.push(object);
    }
  }
  draw();
  return { objects: made, skipped };
}

/**
 * The document as a project of xTool Studio, zipped, with the names of the objects
 * that it left out, such as pictures; `id` gives each id it needs, `now` the time, of
 * its entries too, so that the same export gives the same bytes, and `modules` the
 * module of the X1 for each kind of work where a layer names none.
 */
export function documentXs(
  document: Document,
  name: string,
  now: number,
  id: () => string,
  modules: ProcessModules = DEFAULT_MODULES,
  inks?: PassInks,
  own?: OwnWork,
): { bytes: Uint8Array; skipped: string[] } {
  const { files, skipped } = xsFiles(
    document,
    name,
    now,
    id,
    modules,
    inks,
    own,
  );
  // A zip holds no time before 1980: one before it, as of a test, is its first day.
  const dated = Math.max(now, new Date(1980, 0, 1).getTime());
  return { bytes: zipSync(files, { mtime: dated }), skipped };
}

/**
 * The files of the project of xTool Studio of a document, by their paths in its zip and
 * in its order, before they are zipped, with the names of the objects that it left
 * out: what documentXs zips, which the main process packs side by side instead. The
 * objects with a process of their own take the values that `own` has for them.
 */
export function xsFiles(
  document: Document,
  name: string,
  now: number,
  id: () => string,
  modules: ProcessModules = DEFAULT_MODULES,
  inks?: PassInks,
  own: OwnWork = {},
): { files: Record<string, Uint8Array>; skipped: string[] } {
  const canvasId = id();
  // The machine that the artboard names, or whose working area it is; otherwise the
  // X1 where a layer has the values of a laser, as xTool Studio takes the values of the
  // objects only with a machine.
  const { artboard } = document;
  const machine =
    xsMachineOf(artboard) ??
    (document.layers.some((layer) => layer.visible && layer.laser)
      ? XS_MACHINES[0]
      : undefined);
  const frame = canvasFrame(document, machine);
  // On the rollers of the X1's attachment, the diode runs what the CO2 would.
  const running = modulesOn(artboard, modules);
  const displays: Record<string, unknown>[] = [];
  // What the laser does on the layer of each object, by the id of its display, and how
  // it engraves each picture.
  const lasers = new Map<string, Laser>();
  // The module of the X1 that runs each object, as xTool Studio names it, such as
  // 20@blue; and the objects that no laser runs, which xTool Studio leaves out of the
  // job, as its switch of the processing of an object does.
  const heads = new Map<string, LaserModule>();
  const ignored: string[] = [];
  const modes = new Map<string, string>();
  // The pictures that go all the way round a cup, which nothing may widen.
  const rounds = new Set<string>();
  // How the knife of the C1 cuts each object, by its layer: a kiss cut is xTool
  // Studio's half cut, through the backing its full cut.
  const cuts = new Map<string, string>();
  // What each picture of a print pass prints by, by the id of its display.
  const inked = new Map<
    string,
    { key: string; values: Record<string, unknown> }
  >();
  // The values of the tool of the C1 that runs each object, as its layer sets them.
  const c1 = machine?.machine === "c1" ? machine : undefined;
  const tools = new Map<string, Record<string, unknown>>();
  // Heat transfer vinyl leaves for the C1 mirrored, as it is cut from its back.
  const source = c1 ? ironedDocument(document) : document;
  const resources: Record<string, Uint8Array> = {};
  const skipped: string[] = [];
  const left = leftAsPrinted(document, machine);
  for (const layer of source.layers.filter((each) => each.visible)) {
    const processOf = (object: DrawObject) => object.process ?? layer.process;
    const processingOf = (process: Process) =>
      c1
        ? c1ExportType(layer, process, c1.processing)
        : (machine?.processing ?? XS_PROCESSING);
    const taken = objectsToFile(
      layer.objects.map((id): DrawObject => {
        const drawn = source.objects[id] as DrawObject;
        return { ...drawn, transform: multiply(frame, drawn.transform) };
      }),
      processOf,
      (process) => processingOf(process)[process],
      left,
    );
    skipped.push(...taken.skipped);
    for (const object of taken.objects) {
      const process = processOf(object);
      const processing = processingOf(process);
      const picture =
        object.kind === "image"
          ? pictureDisplay(
              object,
              process,
              displays.length + 1,
              id(),
              processing,
            )
          : null;
      if (picture) {
        resources[`resources/${picture.file}`] = picture.bytes;
        resources[`resources/${picture.file}.meta.json`] = strToU8(
          JSON.stringify(
            {
              ref: `resources/${picture.file}`,
              metadata: {
                kind: "image",
                source: { type: "workspace", value: picture.file },
              },
            },
            null,
            2,
          ),
        );
        if (object.kind === "image" && object.wraps) {
          rounds.add(picture.display.id as string);
        }
        if (picture.bitmapMode) {
          modes.set(picture.display.id as string, picture.bitmapMode);
        }
        const ink =
          machine?.code === "DT002"
            ? inkedDisplay(
                picture.display,
                inks?.passes.get(object.id),
                inks?.depths.get(object.id),
              )
            : null;
        if (ink) {
          inked.set(picture.display.id as string, ink);
        }
      }
      const made = printedBefore(
        picture?.display ??
          display(object, process, displays.length + 1, id(), processing),
        left.has(object.id),
      );
      if (made) {
        displays.push(made);
        const laser =
          laserOn(layer, process) ?? own[ownWorkKey(layer.id, process)];
        if (laser) {
          lasers.set(made.id as string, laser);
        }
        if (machine?.code === X1_CODE && moduleKind(process)) {
          heads.set(
            made.id as string,
            moduleOf({ process, module: layer.module }, running),
          );
        }
        // What has no process, what a machine doesn't do, such as a cut on the O1, which
        // prints only, or a print or a cut picture on the X1, and what is printed already
        // stays out of the job: left without a processing type alone, xTool Studio could
        // process it as it does a new object.
        if (!(made.customData as { processingType?: string }).processingType) {
          ignored.push(made.id as string);
        }
        if (
          layer.cutMode &&
          (made.customData as { processingType?: string }).processingType ===
            "DQ_FINE_CUT"
        ) {
          cuts.set(
            made.id as string,
            layer.cutMode === "kiss" ? "halfCut" : "fullCut",
          );
        }
        if (c1) {
          tools.set(made.id as string, c1ExportValues(layer, process));
        }
      } else {
        skipped.push(object.name);
      }
    }
  }
  // Each colour a layer of its own, in the order they come.
  const colors = [
    ...new Set(displays.map((each) => each.layerColor as string)),
  ];
  const deviceId = machine ? `${machine.code}-1` : "";
  // A profile of each processing type that the objects have, and a binding of the
  // objects to it, which the overview of the settings of xTool Studio lists.
  const byType = new Map<
    string,
    {
      type: string;
      laser: Laser | undefined;
      head: LaserModule | undefined;
      mode: string | undefined;
      cut: string | undefined;
      ink: Record<string, unknown> | undefined;
      tool: Record<string, unknown> | undefined;
      wraps: boolean;
      ids: string[];
    }
  >();
  for (const each of displays) {
    const type = (each.customData as { processingType?: string })
      .processingType;
    if (type) {
      const laser = lasers.get(each.id as string);
      const head = heads.get(each.id as string);
      const mode = modes.get(each.id as string);
      const cut = cuts.get(each.id as string);
      const ink = inked.get(each.id as string);
      const tool = tools.get(each.id as string);
      const wraps = rounds.has(each.id as string);
      const key = `${type} ${laserKey(laser)} ${head ?? ""} ${mode ?? ""} ${cut ?? ""} ${ink?.key ?? ""} ${tool ? JSON.stringify(tool) : ""}${wraps ? " round" : ""}`;
      const known = byType.get(key) ?? {
        type,
        laser,
        head,
        mode,
        cut,
        ink: ink?.values,
        tool,
        wraps,
        ids: [],
      };
      known.ids.push(each.id as string);
      byType.set(key, known);
    }
  }
  const profiles = [...byType.values()].map(
    ({ type, laser, head, mode, cut, ink, tool, wraps, ids }) => ({
      id: `profile:${id()}`,
      binding: `binding:${id()}`,
      type,
      laser,
      head,
      mode,
      cut,
      ink,
      tool,
      wraps,
      ids,
    }),
  );
  const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2));
  // On the rollers, xTool Studio knows no cup that tapers.
  const tapered =
    machine?.rotary === true &&
    artboard.cup !== undefined &&
    artboard.cup.top !== artboard.cup.bottom &&
    !onRollers(artboard);
  const files: Record<string, Uint8Array> = {
    ".format": strToU8("v2"),
    "project.json": json({
      __v2__: true,
      version: "2.0.0",
      schemaMeta: { schemaVersion: "2.1.0", format: "directory" },
      projectId: id(),
      projectTraceID: id(),
      projectName: name,
      activeCanvasId: canvasId,
      activeDeviceId: deviceId,
      versionInfo: {
        source: "pc",
        appVersion: "1.11.9",
        savedAt: now,
        ua: "Promptline",
        minRequiredVersion: "2.6.0",
        appMinRequiredVersion: "",
        webMinRequiredVersion: "",
      },
      created: now,
      modify: now,
      modules: { canvases: [canvasId], devices: machine ? [deviceId] : [] },
      customProjectData: {},
    }),
    "meta/persistence-meta.json": json({
      schemaVersion: "2.0.0",
      protocol: "xcs-workspace-v2",
    }),
    "profiles.json": json({
      profiles: Object.fromEntries(
        profiles.map((profile) => [
          profile.id,
          {
            id: profile.id,
            processingType: profile.type,
            values: {
              ...(XS_VALUES[profile.type] ?? {}),
              // The values of the layer, as the material set them.
              ...(profile.laser
                ? {
                    power: profile.laser.power,
                    speed: profile.laser.speed,
                    repeat: profile.laser.passes,
                  }
                : {}),
              // The module of the X1 that runs them, and what it engraves by.
              ...(profile.head ? { laser: profile.head } : {}),
              ...(profile.laser && profile.head
                ? engravingValues(profile.laser, profile.head)
                : {}),
              // The tool of the C1 and its values, as the layer sets them.
              ...(profile.tool ?? {}),
              // How a picture is engraved, where Promptline engraves it already.
              ...(profile.mode ? { bitmapMode: profile.mode } : {}),
              // How deep the knife of the C1 cuts, where the layer says it.
              ...(profile.cut ? { cutMode: profile.cut } : {}),
              // Round a cup that tapers, xTool Studio's image correction widens each
              // object towards the narrow end, so that it prints as drawn; a picture that
              // goes all the way round would lie over its own beginning there.
              ...(tapered && !profile.wraps && profile.type in CORRECTED
                ? { imageCorrection: true }
                : {}),
              // The inks of a print pass, which xTool Studio prints by as they are.
              ...profile.ink,
            },
          },
        ]),
      ),
    }),
    [`canvases/${canvasId}.json`]: json({
      id: canvasId,
      title: "{panel}1",
      hidden: false,
      layerData: Object.fromEntries(
        colors.map((color, at) => [
          color,
          { name: color, order: at + 1, visible: true },
        ]),
      ),
      groupData: {},
      batchData: { entryType: "BATCH_TEMPLATE", bindings: [] },
      extendInfo: {
        version: "2.16.7",
        minCanvasVersion: "0.0.0",
        displayProcessConfigMap: {},
        rulerPluginData: { rulerGuide: [] },
        type: "2d",
      },
      chunkLayout: {
        displayCount: displays.length,
        chunkCount: 1,
        chunkIndexes: [0],
      },
    }),
    [`canvases/${canvasId}/displays-0.json`]: json({
      canvasId,
      chunkIndex: 0,
      displays,
    }),
  };
  if (machine) {
    const mode = modeOf(machine, artboard);
    files[`devices/device-${deviceId}.json`] = json({
      id: deviceId,
      deviceCode: machine.code,
      extId: machine.extId,
      extName: machine.extName ?? machine.extId,
      // The X1 names the watts of its modules, as xTool Studio's own projects do; the
      // O1 none, as its own do.
      power:
        machine.code === X1_CODE
          ? LASER_MODULES.map((module) => Number.parseInt(module, 10))
          : machine.data
            ? [0]
            : [],
      processing: {
        [canvasId]: {
          id: canvasId,
          activeMode: mode,
          modes: {
            [mode]: {
              ignoredDisplayIds: ignored,
              data: modeData(machine, artboard),
              profileRefs: profiles.map((profile) => profile.id),
              patches: {},
              bindings: profiles.map((profile) => ({
                bindingId: profile.binding,
                canvasId,
                mode,
                baseProfileId: profile.id,
                displayIds: profile.ids,
                patchIds: [],
              })),
            },
          },
        },
      },
    });
  }
  return { files: { ...files, ...resources }, skipped };
}
