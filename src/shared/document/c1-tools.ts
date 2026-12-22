/**
 * The tools of the C1, as xTool Studio names them by their processing types: its knives
 * (the fine-point blade, the deep-point blade, the cutting blade), the rotary blade for
 * fabric and felt, the ultrasonic cutter, the tip that embosses or transfers foil cold,
 * the hot foil pen, the pen that draws, and the ink. A layer on the artboard of the C1
 * takes one of them, by its process: a layer that cuts takes a knife, one that scores a
 * tool that follows lines, and one that engraves shapes the ink or a tool that fills
 * them. Each tool comes with the values that xTool Studio gives a new object of its
 * processing type, which the layer's own settings change. Plain functions, so that the
 * window, the chat and the export of xTool Studio agree.
 */
import type { Process } from "./model.ts";

/**
 * The materials that the C1 cuts for ironing onto fabric: heat transfer vinyl, cut
 * mirrored from its back and laid glue side down; transfer paper for light fabric,
 * printed and cut mirrored and laid face down (xTool Studio's Light Fabric Heat
 * Transfer); and transfer paper for dark fabric, printed as it is, peeled off its
 * backing and laid face up (its Printable Heat Transfer Paper).
 */
export const IRON_ON_MATERIALS = [
  "vinyl",
  "light-paper",
  "dark-paper",
] as const;

export type IronOnMaterial = (typeof IRON_ON_MATERIALS)[number];

/** The materials ironed onto fabric in English, as the labels of the steps name them. */
export const IRON_ON_LABELS: Readonly<Record<IronOnMaterial, string>> = {
  vinyl: "heat transfer vinyl",
  "light-paper": "transfer paper for light fabric",
  "dark-paper": "transfer paper for dark fabric",
};

/** Whether the C1 cuts and prints a material mirrored, as it is laid face down. */
export function ironsMirrored(material: IronOnMaterial | undefined): boolean {
  return material === "vinyl" || material === "light-paper";
}

/** Whether a layer is cut in vinyl, which is PVC and gives off chlorine under a laser. */
export function cutsVinyl(layer: {
  readonly vinyl?: true | undefined;
  readonly ironOn?: IronOnMaterial | undefined;
}): boolean {
  return layer.vinyl === true || layer.ironOn === "vinyl";
}

/**
 * Why a layer of a process isn't of a material ironed onto fabric: vinyl is only cut,
 * and transfer paper is printed and cut, but nothing scores it; null where it is.
 */
export function ironOnRefusal(
  name: string,
  process: Process,
  material: IronOnMaterial | null,
): string | null {
  if (material === "vinyl" && process !== "cut") {
    return `Only a layer that cuts is heat transfer vinyl, and ${name} doesn't cut.`;
  }
  if (material !== null && (process === "score" || process === "none")) {
    return `${name} ${process === "none" ? "has no process" : "scores"}: transfer paper is printed and cut.`;
  }
  return null;
}

/** The tools of the C1, each a processing type of xTool Studio. */
export const C1_TOOLS = [
  "fine-cut",
  "deep-cut",
  "knife",
  "rotary",
  "ultrasonic",
  "ultrasonic-chop",
  "ultrasonic-punch",
  "emboss-line",
  "foil-line",
  "pen-line",
  "print",
  "emboss-fill",
  "foil-fill",
  "pen-fill",
] as const;
export type C1Tool = (typeof C1_TOOLS)[number];

/** What kind of tool it is, which decides the values that it takes. */
type Family = "knife" | "rotary" | "ultrasonic" | "emboss" | "foil" | "pen";

interface ToolInfo {
  /** The processing type of xTool Studio. */
  readonly type: string;
  readonly family: Family | "print";
  /** Whether it fills closed shapes, rather than following their lines. */
  readonly fills: boolean;
  /**
   * Whether xTool Studio 1.11 lists it for the C1 yet: the ultrasonic chop and punch
   * are processing types of xTool Studio that its extension of the C1 doesn't offer,
   * so that it stops a job with them until a later version does.
   */
  readonly listed: boolean;
}

export const C1_TOOL_INFO: Readonly<Record<C1Tool, ToolInfo>> = {
  "fine-cut": {
    type: "DQ_FINE_CUT",
    family: "knife",
    fills: false,
    listed: true,
  },
  "deep-cut": {
    type: "DQ_DEEP_CUT",
    family: "knife",
    fills: false,
    listed: true,
  },
  knife: { type: "DQ_CUT", family: "knife", fills: false, listed: true },
  rotary: { type: "DQ_DISC", family: "rotary", fills: false, listed: true },
  ultrasonic: {
    type: "DQ_ULTRA_KNIFE",
    family: "ultrasonic",
    fills: false,
    listed: true,
  },
  "ultrasonic-chop": {
    type: "DQ_ULTRA_CHOP",
    family: "ultrasonic",
    fills: false,
    listed: false,
  },
  "ultrasonic-punch": {
    type: "DQ_ULTRA_PUNCH",
    family: "ultrasonic",
    fills: false,
    listed: false,
  },
  "emboss-line": {
    type: "DQ_PRESS_LINE",
    family: "emboss",
    fills: false,
    listed: true,
  },
  "foil-line": {
    type: "DQ_HOT_PRESS_LINE",
    family: "foil",
    fills: false,
    listed: true,
  },
  "pen-line": {
    type: "DQ_BRUSH_LINE",
    family: "pen",
    fills: false,
    listed: true,
  },
  print: { type: "INK_PRINT", family: "print", fills: true, listed: true },
  "emboss-fill": {
    type: "DQ_PRESS_FILL",
    family: "emboss",
    fills: true,
    listed: true,
  },
  "foil-fill": {
    type: "DQ_HOT_PRESS_FILL",
    family: "foil",
    fills: true,
    listed: true,
  },
  "pen-fill": {
    type: "DQ_BRUSH_BLOCK",
    family: "pen",
    fills: true,
    listed: true,
  },
};

/** The tools that a layer of each process takes on the C1, the first unless it names one. */
const BY_PROCESS: Readonly<Partial<Record<Process, readonly C1Tool[]>>> = {
  cut: [
    "fine-cut",
    "deep-cut",
    "knife",
    "rotary",
    "ultrasonic",
    "ultrasonic-chop",
    "ultrasonic-punch",
  ],
  score: ["emboss-line", "foil-line", "pen-line"],
  "engrave-vector": ["print", "emboss-fill", "foil-fill", "pen-fill"],
  "engrave-raster": ["print"],
  "print-and-cut": ["print"],
};

/**
 * The process of the layer that each processing type of the C1 comes back to from a
 * project of xTool Studio: a print of its ink to an engraving of shapes.
 */
export const C1_PROCESSES: Readonly<Record<string, Process>> =
  Object.fromEntries(
    (Object.entries(BY_PROCESS) as [Process, readonly C1Tool[]][])
      .reverse()
      .flatMap(([process, tools]) =>
        tools.map((tool) => [C1_TOOL_INFO[tool].type, process]),
      ),
  );

/** The tools that a layer of a process takes on the C1; none for a layer that does nothing. */
export function c1ToolsFor(process: Process): readonly C1Tool[] {
  // An own key alone: a process such as "constructor" takes no tool of Object.prototype.
  return (Object.hasOwn(BY_PROCESS, process) && BY_PROCESS[process]) || [];
}

/** The colours of foil, as xTool Studio offers them, and none for embossing without foil. */
export const FOILS = [
  "gold",
  "silver",
  "red",
  "rose-gold",
  "purple",
  "none",
] as const;
export type Foil = (typeof FOILS)[number];

/** The tips of the embossing tool and of the hot foil pen. */
export const TIPS = ["bold", "medium", "fine"] as const;
export type Tip = (typeof TIPS)[number];

/** The colours of xTool's pens. */
export const PENS = [
  "black",
  "red",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
] as const;
export type Pen = (typeof PENS)[number];

/** How a fill runs: in lines, in rectangles, or in a spiral. */
export const PATTERNS = ["lines", "zigzag", "spiral"] as const;
export type Pattern = (typeof PATTERNS)[number];

/** How the ink prints, as xTool Studio's print effects. */
export const PRINT_EFFECTS = [
  "vivid",
  "anti-bleed",
  "plain-paper",
  "light-transfer",
] as const;
export type PrintEffect = (typeof PRINT_EFFECTS)[number];

/** The temperatures of the hot foil pen in °C. */
export const TEMPERATURES = [50, 60, 70, 80, 90, 100] as const;

/**
 * The tool of a layer on the C1 and how it runs, each value as xTool Studio's unless
 * given: the pressure in g, the speed in mm/s, how often it runs, the foil and the tip
 * of the embossing tool and the hot foil pen, the temperature of the hot pen, the pen's
 * colour and the width of its line, how a fill runs (the distance of its lines in mm,
 * their angle and their pattern), the power of the ultrasonic cutter in %, and for the
 * ink its effect and whether the print reaches beyond its edges (xTool Studio's bleed).
 */
export interface C1Settings {
  readonly tool?: C1Tool;
  readonly pressure?: number;
  readonly speed?: number;
  readonly passes?: number;
  readonly foil?: Foil;
  readonly tip?: Tip;
  readonly temperature?: number;
  readonly pen?: Pen;
  readonly width?: number;
  readonly spacing?: number;
  readonly angle?: number;
  readonly pattern?: Pattern;
  readonly power?: number;
  readonly effect?: PrintEffect;
  readonly bleed?: boolean;
}

export type C1Key = Exclude<keyof C1Settings, "tool">;

/** The settings that each tool takes, besides the tool. */
export function c1Takes(tool: C1Tool): readonly C1Key[] {
  const { family, fills } = C1_TOOL_INFO[tool];
  const fill: readonly C1Key[] = fills ? ["spacing", "angle", "pattern"] : [];
  switch (family) {
    case "print":
      return ["effect", "bleed"];
    case "ultrasonic":
      return ["pressure", "speed", "passes", "power"];
    case "emboss":
      return ["pressure", "speed", "passes", "foil", "tip", ...fill];
    case "foil":
      return [
        "pressure",
        "speed",
        "passes",
        "foil",
        "tip",
        "temperature",
        ...fill,
      ];
    case "pen":
      return [
        "pressure",
        "speed",
        "passes",
        "pen",
        ...(fills ? fill : (["width"] as const)),
      ];
    default:
      return ["pressure", "speed", "passes"];
  }
}

/** The least and the most of a number that a tool takes. */
export function c1Range(tool: C1Tool, key: C1Key): readonly [number, number] {
  const { family, type } = C1_TOOL_INFO[tool];
  switch (key) {
    case "pressure":
      return family === "rotary"
        ? [50, 4600]
        : family === "pen"
          ? [50, 200]
          : family === "emboss" || family === "foil"
            ? [50, 1000]
            : [50, 2000];
    case "speed":
      return [1, 509];
    case "passes":
      return type === "DQ_CUT" ? [1, 50] : [1, 20];
    case "width":
      return [0.4, 10];
    case "spacing":
      return [0.01, 3];
    case "angle":
      return [0, 180];
    case "temperature":
      return [50, 100];
    default:
      return [1, 100];
  }
}

/** The values that are numbers, and those of a list. */
const NUMBERS: readonly C1Key[] = [
  "pressure",
  "speed",
  "passes",
  "temperature",
  "width",
  "spacing",
  "angle",
  "power",
];
const CHOICES: Readonly<Partial<Record<C1Key, readonly unknown[]>>> = {
  foil: FOILS,
  tip: TIPS,
  pen: PENS,
  pattern: PATTERNS,
  effect: PRINT_EFFECTS,
  bleed: [true, false],
};

/**
 * Why the settings of the C1 on a layer are wrong, or null where they are right: one of
 * its tools, only the values that it takes, each within what xTool Studio allows for
 * it, the passes and the temperature whole, the temperature in steps of 10 °C, and the
 * hot foil pen filling with its bold tip only, as xTool Studio has it.
 */
export function c1Problem(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return "its settings of the C1 are an object with its tool";
  }
  const settings = raw as Record<string, unknown>;
  const tool = settings.tool as C1Tool;
  if (!C1_TOOLS.includes(tool)) {
    return `its tool is one of ${C1_TOOLS.join(", ")}`;
  }
  const takes = c1Takes(tool);
  for (const [key, value] of Object.entries(settings)) {
    if (key === "tool" || value === undefined) {
      continue;
    }
    if (!takes.includes(key as C1Key)) {
      return `the ${tool} takes no ${key}; it takes ${takes.join(", ")}`;
    }
    const choices = CHOICES[key as C1Key];
    if (choices) {
      if (!choices.includes(value)) {
        return `its ${key} is one of ${choices.join(", ")}`;
      }
      continue;
    }
    const [low, high] = c1Range(tool, key as C1Key);
    const whole = key === "passes" || key === "temperature";
    if (
      !(
        typeof value === "number" &&
        value >= low &&
        value <= high &&
        (!whole || Number.isInteger(value)) &&
        (key !== "temperature" || value % 10 === 0)
      )
    ) {
      return `the ${tool} takes a ${key} of ${low} to ${high}${key === "temperature" ? " °C in steps of 10" : whole ? ", whole" : ""}`;
    }
  }
  if (tool === "foil-fill" && (settings.tip ?? "bold") !== "bold") {
    return "the hot foil pen fills only with its bold tip";
  }
  return null;
}

/** Why a tool doesn't fit a layer of a process, or null where it does. */
export function c1FitProblem(tool: C1Tool, process: Process): string | null {
  const offered = c1ToolsFor(process);
  if (offered.includes(tool)) {
    return null;
  }
  return offered.length === 0
    ? "a layer without a process takes no tool of the C1"
    : `a layer that ${process === "cut" ? "cuts" : process === "score" ? "scores" : process === "engrave-vector" ? "engraves shapes" : "prints"} takes one of ${offered.join(", ")}`;
}

/** Whether a number is one of the settings that are numbers, for the fields of the window. */
export function isC1Number(key: string): key is C1Key {
  return NUMBERS.includes(key as C1Key);
}

/**
 * The value of a setting that a tool runs with where the layer gives none, as xTool
 * Studio gives it to a new object; for the bleed of the ink, whether what it prints is
 * cut out.
 */
export function c1Default(
  tool: C1Tool,
  key: C1Key,
  cut = false,
): number | string | boolean {
  const { family, type } = C1_TOOL_INFO[tool];
  const start = STARTS[type] ?? {};
  switch (key) {
    case "pressure":
      return (start.cutValue ?? start.brushValue ?? 50) as number;
    case "speed":
      return (start.speed ?? 5) as number;
    case "passes":
      return 1;
    case "foil":
      return family === "foil" ? "gold" : "none";
    case "tip":
      return family === "foil" ? "bold" : "medium";
    case "temperature":
      return 100;
    case "pen":
      return "black";
    case "width":
      return 0.4;
    case "spacing":
      return family === "foil" ? 0.3 : family === "pen" ? 0.4 : 0.25;
    case "angle":
      return 0;
    case "pattern":
      return "lines";
    case "power":
      return 1;
    case "effect":
      return "vivid";
    default:
      return cut;
  }
}

/** The tool that runs a layer on the C1: its own, or the first of its process; null for none. */
export function c1ToolOf(layer: {
  readonly process: Process;
  readonly c1?: C1Settings | undefined;
}): C1Tool | null {
  const offered = c1ToolsFor(layer.process);
  const own = layer.c1?.tool;
  return own && offered.includes(own) ? own : (offered[0] ?? null);
}

/** The settings of a layer on the C1 that its process takes: none where its tool is of another process. */
export function c1SettingsOf(layer: {
  readonly process: Process;
  readonly c1?: C1Settings | undefined;
}): C1Settings {
  return layer.c1?.tool && c1ToolsFor(layer.process).includes(layer.c1.tool)
    ? layer.c1
    : {};
}

/** The widths of the line and the distances of a fill of each tip, as xTool Studio sizes them. */
const TIP_SIZES: Readonly<
  Record<Tip, { press: number; hot: number; spacing: number }>
> = {
  bold: { press: 0.32, hot: 0.81, spacing: 0.3 },
  medium: { press: 0.25, hot: 0.62, spacing: 0.25 },
  fine: { press: 0.17, hot: 0.43, spacing: 0.25 },
};

/** The names of the values that xTool Studio gives them. */
const FOIL_VALUES: Readonly<Record<Foil, string>> = {
  gold: "golden",
  silver: "silvery",
  red: "red",
  "rose-gold": "roseGold",
  purple: "purple",
  none: "colorless",
};
const TIP_VALUES: Readonly<Record<Tip, string>> = {
  bold: "bold",
  medium: "medium",
  fine: "regular",
};
const PATTERN_VALUES: Readonly<Record<Pattern, number>> = {
  zigzag: 1,
  spiral: 2,
  lines: 3,
};
const EFFECT_VALUES: Readonly<Record<PrintEffect, string>> = {
  vivid: "vivid",
  "anti-bleed": "antiBleed",
  "plain-paper": "plainPaper",
  "light-transfer": "lightTransfer",
};

/** The colours of xTool's pens, as xTool Studio keeps them with the pen. */
export const PEN_COLORS: Readonly<Record<Pen, string>> = {
  black: "#0F0F0E",
  red: "#F53864",
  orange: "#FF8522",
  yellow: "#FFE500",
  green: "#9BEA63",
  cyan: "#34D8CD",
  blue: "#3E33DA",
  purple: "#CB3AE7",
};

/** The colours of the foils, as the canvas shows a layer that transfers them. */
export const FOIL_COLORS: Readonly<Record<Foil, string>> = {
  gold: "#c9a227",
  silver: "#a8a9ad",
  red: "#c92a2a",
  "rose-gold": "#d4a29c",
  purple: "#7048e8",
  none: "#1c7ed6",
};

/** What every knife, the rotary blade and the ultrasonic cutter start with. */
const BLADE = {
  bSpeed: 40,
  convexEdgeMinLen: 0.6,
  convexInsideOut: false,
  convexMinTurnDeg: 160,
  cutValue: 50,
  emptySpeed: 200,
  materialColor: "NONE",
  repeat: 1,
} as const;

/** What the tools that turn their blade start with: the cutting blade, the rotary one and the ultrasonic cutter. */
const TURNING = {
  smallArcAngle: 70,
  wSpeed: 200,
  pathOffsetOption: 0,
} as const;

/** What the tools that press start with: the embossing tip and the hot foil pen. */
const PRESSING = {
  bSpeed: 10,
  brushValue: 50,
  closeOffset: 0,
  emptySpeed: 100,
  lineConnect: true,
  materialColor: "NONE",
  repeat: 1,
  speed: 10,
} as const;

/** What a fill starts with, of the tools that press and of the pen. */
const FILLING = {
  bleedLine: 0,
  connectFactor: 1,
  fillMode: 3,
  importVector: true,
  lineRangle: 0,
  lineWidth: 0,
  openStroke: true,
} as const;

/** What the pen starts with. */
const DRAWING = {
  bSpeed: 40,
  brush: "Office brush 1 black",
  brushID: "Office brush 1",
  brushValue: 50,
  closeOffset: 0,
  emptySpeed: 509,
  lineOffset: 0.4,
  materialColor: "NONE",
  officeBrush: true,
  repeat: 1,
  speed: 50,
} as const;

/**
 * The values that xTool Studio gives a new object of each processing type of the C1,
 * as its profile of the C1 lists them, besides the technology and the head.
 */
const STARTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  DQ_FINE_CUT: {
    ...BLADE,
    angleOffset: 0.45,
    closeOffset: 1,
    cutMode: "fullCut",
    liftAngleInner: 180,
    speed: 50,
    test_z: 60,
  },
  DQ_DEEP_CUT: {
    ...BLADE,
    angleOffset: 0.54,
    closeOffset: 1,
    cutReverse: false,
    cut_times: 1,
    liftAngleInner: 180,
    pressure_step: 30,
    pressureMode: 0,
    pressure_layers: [],
    speed: 20,
    test_z: 60,
  },
  DQ_CUT: {
    ...BLADE,
    ...TURNING,
    angleMax: 360,
    angleOffset: 3.2,
    closeOffset: 0,
    cutReverse: false,
    cut_times: 1,
    pressure_step: 1,
    pressureMode: 0,
    pressure_layers: [],
    speed: 20,
  },
  DQ_DISC: {
    ...BLADE,
    ...TURNING,
    angleOffset: 0,
    closeOffset: 0.5,
    speed: 20,
  },
  DQ_ULTRA_KNIFE: {
    ...BLADE,
    ...TURNING,
    angleOffset: 0,
    closeOffset: 0,
    cutReverse: false,
    cut_times: 1,
    kerfDistance: 0,
    maxRotationW: 400,
    pressureMode: 0,
    pressure_layers: [],
    speed: 5,
    ultraDownDelay: 0,
    ultraPathDirectionMode: 0,
    ultraPathOffset: 0,
    ultraPathOffsetEnabled: false,
    ultraTempOffDelay: 10_000,
    ultraTempOn: true,
    ultraTempPower: 1,
    ultraTempPowerLayers: [],
    ultraZInstance: 0,
  },
  DQ_PRESS_LINE: {
    ...PRESSING,
    enableBoldStroke: false,
    fillMode: 0,
    penWidthMode: true,
    strokeWidth: 0,
  },
  DQ_PRESS_FILL: { ...PRESSING, ...FILLING, useBorder: true },
  DQ_HOT_PRESS_LINE: {
    ...PRESSING,
    angleOffset: 0,
    connectFactor: 1,
    enableBoldStroke: false,
    fillMode: 0,
    lineRangle: 0,
    pathOffsetOption: 0,
    penWidthMode: true,
    strokeWidth: 0,
  },
  DQ_HOT_PRESS_FILL: {
    ...PRESSING,
    ...FILLING,
    angleOffset: 0,
    pathOffsetOption: 0,
    useBorder: false,
  },
  DQ_BRUSH_LINE: {
    ...DRAWING,
    brushAntiInkEnabled: false,
    brushLineAdvanced: false,
    enableBoldStroke: false,
    penWidthMode: true,
    strokeWidth: 0.4,
  },
  DQ_BRUSH_BLOCK: {
    ...DRAWING,
    ...FILLING,
    brushBlockAdvanced: false,
    lineConnect: true,
    lineFillMode: 2,
  },
};

/** The technology of each kind of tool, as xTool Studio sorts its processing types. */
const TECHNOLOGY: Readonly<Record<Family, string>> = {
  knife: "cut",
  rotary: "cut",
  ultrasonic: "cut",
  emboss: "press",
  foil: "hotPress",
  pen: "brush",
};

/** The head of each tool of the C1 that holds it, as xTool Studio names it. */
const HEADS: Readonly<Record<string, string>> = {
  DQ_FINE_CUT: "FINE_CUT",
  DQ_DEEP_CUT: "DEEP_CUT",
  DQ_CUT: "CUT_KNIFE",
  DQ_DISC: "DISC",
};

/**
 * The values of a profile of xTool Studio for a tool of the C1 other than the ink, as
 * xTool Studio gives them to a new object, changed by the layer's settings: the
 * pressure of a blade or of a tool that presses, the passes as the tool counts them,
 * the foil and the tip with the width of its line and the distance of its fill, the
 * pen with its colour, and the pattern of a fill.
 */
export function c1Values(
  tool: Exclude<C1Tool, "print">,
  settings: C1Settings = {},
): Record<string, unknown> {
  const { type, family } = C1_TOOL_INFO[tool];
  const values: Record<string, unknown> = {
    ...(STARTS[type] ?? STARTS.DQ_ULTRA_KNIFE),
    processingTechnology: TECHNOLOGY[family as Family],
    processHead:
      HEADS[type] ??
      (family === "ultrasonic"
        ? "ULTRA_CUT"
        : family === "emboss"
          ? "PRESS"
          : family === "foil"
            ? "HOT_PRESS"
            : "BRUSH"),
  };
  if (family === "emboss" || family === "foil") {
    const tip = (settings.tip ?? c1Default(tool, "tip")) as Tip;
    const foil = (settings.foil ?? c1Default(tool, "foil")) as Foil;
    const size = TIP_SIZES[tip];
    values.press = TIP_VALUES[tip];
    values.foilColor = FOIL_VALUES[foil];
    values.pressWidth = family === "foil" ? size.hot : size.press;
    values.lineOffset = size.spacing;
    if (family === "foil") {
      values.temperature_c = settings.temperature ?? 100;
    }
  }
  if (family === "pen") {
    const pen: Pen = settings.pen ?? "black";
    values.brush = `Office brush 1 ${pen}`;
    values.brushData = {
      office: true,
      brushWidth: settings.width ?? 0.4,
      machine: "DQ003",
      brushColor: PEN_COLORS[pen],
      colorName: `device.color.${pen}`,
      label: "device.m1lite.xtool_brush",
      value: `Office brush 1 ${pen}`,
      colorGroup: [
        {
          id: PENS.indexOf(pen) + 1,
          name: `device.color.${pen}`,
          color: PEN_COLORS[pen],
          label: "device.m1lite.xtool_brush",
          value: `Office brush 1 ${pen}`,
        },
      ],
    };
    if (settings.width !== undefined) {
      values.strokeWidth = settings.width;
    }
  }
  if (settings.pressure !== undefined) {
    values[
      family === "emboss" || family === "foil" || family === "pen"
        ? "brushValue"
        : "cutValue"
    ] = settings.pressure;
  }
  if (settings.speed !== undefined) {
    values.speed = settings.speed;
  }
  if (settings.passes !== undefined) {
    values["cut_times" in values ? "cut_times" : "repeat"] = settings.passes;
  }
  if (settings.power !== undefined) {
    values.ultraTempPower = settings.power;
  }
  if (settings.spacing !== undefined) {
    values.lineOffset = settings.spacing;
  }
  if (settings.angle !== undefined) {
    values.lineRangle = settings.angle;
  }
  if (settings.pattern !== undefined) {
    values.fillMode = PATTERN_VALUES[settings.pattern];
  }
  return values;
}

/**
 * The values that the ink of the C1 adds to those it prints by: xTool Studio's print
 * effect, and its bleed, which widens the print a little beyond its edges so that no
 * white rim shows where the knife cuts along it, on for what is printed and cut unless
 * the layer turns it off.
 */
export function c1PrintValues(
  settings: C1Settings | undefined,
  cut: boolean,
): Record<string, unknown> {
  return {
    ...(settings?.effect
      ? { printEffect: EFFECT_VALUES[settings.effect] }
      : {}),
    ...((settings?.bleed ?? cut) ? { bleedLine: 1 } : {}),
  };
}

/**
 * The tool that runs an object of a process on a layer of the C1, and the settings it
 * runs with: those of the layer for the layer's own process, and xTool Studio's for an
 * object of a process of its own.
 */
function toolFor(
  layer: { readonly process: Process; readonly c1?: C1Settings | undefined },
  process: Process,
): { tool: C1Tool | undefined; settings: C1Settings } {
  const settings = process === layer.process ? c1SettingsOf(layer) : {};
  return { tool: settings.tool ?? c1ToolsFor(process)[0], settings };
}

/** How the C1 runs over an object: how fast, how often, and how far apart the lines of a fill lie. */
export interface C1Pace {
  /** In mm/s. */
  readonly speed: number;
  readonly passes: number;
  /** In mm, for a tool that fills; none for one that follows the lines of the object. */
  readonly spacing?: number;
}

/**
 * How the tool of the C1 runs over an object of a process on a layer, by the values that
 * its job gets: those of the layer, else xTool Studio's. What it prints and cuts out goes
 * by the first of its knives; null for what the ink only prints, whose time only xTool
 * Studio reckons.
 */
export function c1Pace(
  layer: { readonly process: Process; readonly c1?: C1Settings | undefined },
  process: Process,
): C1Pace | null {
  const { tool, settings } = toolFor(
    process === "print-and-cut" ? { process: "cut" } : layer,
    process === "print-and-cut" ? "cut" : process,
  );
  if (!tool || tool === "print") {
    return null;
  }
  const value = (key: "speed" | "passes" | "spacing") =>
    settings[key] ?? (c1Default(tool, key) as number);
  return {
    speed: value("speed"),
    passes: value("passes"),
    ...(C1_TOOL_INFO[tool].fills ? { spacing: value("spacing") } : {}),
  };
}

/**
 * The processing types of xTool Studio by the processes of the C1, with that of an
 * object of a process on a layer by the layer's tool.
 */
export function c1ExportType(
  layer: { readonly process: Process; readonly c1?: C1Settings | undefined },
  process: Process,
  processing: Readonly<Partial<Record<Process, string>>>,
): Partial<Record<Process, string>> {
  const { tool } = toolFor(layer, process);
  return tool
    ? { ...processing, [process]: C1_TOOL_INFO[tool].type }
    : processing;
}

/**
 * The values of xTool Studio's profile that the tool of the C1 runs an object of a
 * process on a layer with: the ink's effect and bleed, where what it prints is cut out,
 * or every value of another tool.
 */
export function c1ExportValues(
  layer: {
    readonly process: Process;
    readonly c1?: C1Settings | undefined;
    readonly ironOn?: IronOnMaterial | undefined;
  },
  process: Process,
): Record<string, unknown> {
  const { tool, settings } = toolFor(layer, process);
  // Transfer paper for light fabric takes the ink of its own unless one is chosen.
  const effect: C1Settings =
    layer.ironOn === "light-paper" && settings.effect === undefined
      ? { ...settings, effect: "light-transfer" }
      : settings;
  return tool === undefined
    ? {}
    : tool === "print"
      ? c1PrintValues(effect, process === "print-and-cut")
      : c1Values(tool, settings);
}

/** The name in a list of values that xTool Studio writes; undefined for a value that isn't among them. */
function named<Name extends string>(
  values: Readonly<Record<Name, unknown>>,
  value: unknown,
): Name | undefined {
  return (Object.keys(values) as Name[]).find((name) => values[name] === value);
}

/** The value that a tool runs with where its settings give none: the distance of a fill goes by the tip. */
function runsWith(tool: C1Tool, settings: C1Settings, key: C1Key): unknown {
  return key === "spacing" && settings.tip
    ? TIP_SIZES[settings.tip].spacing
    : c1Default(tool, key);
}

/**
 * The settings of a layer of the C1 that a profile of xTool Studio says, the reverse of
 * c1ExportType and c1ExportValues: the tool, and those of its values that differ from
 * what it runs with anyway, each only where the tool takes it. None for the first tool
 * of its process as xTool Studio starts it, and for a processing type of another machine.
 */
export function c1Read(
  type: string,
  values: Readonly<Record<string, unknown>>,
): C1Settings | undefined {
  const tool = C1_TOOLS.find((each) => C1_TOOL_INFO[each].type === type);
  if (!tool) {
    return undefined;
  }
  const written: Readonly<Record<C1Key, unknown>> = {
    pressure: values.cutValue ?? values.brushValue,
    speed: values.speed,
    passes:
      "cut_times" in (STARTS[type] ?? {}) ? values.cut_times : values.repeat,
    foil: named(FOIL_VALUES, values.foilColor),
    tip: named(TIP_VALUES, values.press),
    temperature: values.temperature_c,
    pen: PENS.find((pen) => values.brush === `Office brush 1 ${pen}`),
    width: values.strokeWidth,
    spacing: values.lineOffset,
    angle: values.lineRangle,
    pattern: named(PATTERN_VALUES, values.fillMode),
    power: values.ultraTempPower,
    effect: named(EFFECT_VALUES, values.printEffect),
    bleed: values.bleedLine === 1,
  };
  let settings: C1Settings = { tool };
  for (const key of c1Takes(tool)) {
    const next = { ...settings, [key]: written[key] };
    if (
      written[key] !== undefined &&
      c1Problem(next) === null &&
      written[key] !== runsWith(tool, settings, key)
    ) {
      settings = next;
    }
  }
  const first = Object.values(BY_PROCESS).some(([each]) => each === tool);
  return first && Object.keys(settings).length === 1 ? undefined : settings;
}
