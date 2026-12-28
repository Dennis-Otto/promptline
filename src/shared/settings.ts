/**
 * The settings of the app, which hold for every project of the user: the appearance,
 * the defaults of the canvas and of the tools by hand, the agent of the chat, the MCP
 * server and the updates. The main process keeps them in a file of the user's data
 * and checks every value, from the file as from the page, with `checkSettings`.
 */

import { CHAT_AGENTS, type ChatAgent } from "./chat-log.ts";
import type { BedView } from "./document/bed.ts";
import { type Offsets, offsetsOf } from "./document/device-offset.ts";
import {
  allMachines,
  MACHINES,
  type Machine,
  machineIdProblem,
  ownMachines,
} from "./document/machines.ts";
import {
  DEFAULT_MODULE,
  isModule,
  type LaserModule,
  type ProcessModules,
} from "./document/materials.ts";
import { LANGUAGES, type Language } from "./i18n.ts";
import type { Workshop } from "./paper.ts";
import { isPictureStyle, type PictureStyle } from "./picture-styles.ts";
import { REFUSED_PORTS } from "./ports.ts";

/** The sizes of the words and the buttons of the window, in percent. */
export const UI_SCALES = [90, 100, 110, 125, 150] as const;
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** The spacings of the grid that the settings offer, in mm, or by the zoom. */
export const GRID_CHOICES = [
  "auto",
  "0.1",
  "0.5",
  "1",
  "2",
  "5",
  "10",
] as const;
export type GridChoice = (typeof GRID_CHOICES)[number];

export interface Settings {
  /** Light, dark, or as the system is. */
  readonly theme: Theme;
  /** The language of the interface: German, English, or that of the system. */
  readonly language: Language;
  /** Whether the canvas starts with the grid shown, its spacing, and snapping. */
  readonly gridShown: boolean;
  readonly gridSpacing: GridChoice;
  readonly snapping: boolean;
  /**
   * Whether the canvas shows the photo or the scan of the bed, and what was found on
   * it, as the two toggles of the status bar left them, for every drawing.
   */
  readonly bedPhotoShown: boolean;
  readonly bedFoundShown: boolean;
  /** How far an arrow key moves the selection, and with Shift, in mm. */
  readonly nudge: number;
  readonly bigNudge: number;
  /** How far a duplicate or a pasted copy lies from its original, in mm. */
  readonly copyOffset: number;
  /** The command that starts Claude Code, such as `claude` or the path of its program. */
  readonly claudeCommand: string;
  /** The model of Claude Code for the chat, as its option --model names it; "" for its own default. */
  readonly claudeModel: ClaudeModel;
  /** The agent of the chat: Claude Code, or Codex with the user's ChatGPT. */
  readonly chatAgent: ChatAgent;
  /** The model of Codex for the chat, a slug of its catalog; "" for its own default. */
  readonly codexModel: string;
  /**
   * What makes the pictures of the chat: ChatGPT through Codex, the API of OpenAI or
   * a Nano Banana of Google with the user's own key, or nothing.
   */
  readonly pictureModel: PictureModel;
  /**
   * The most that the pictures of the user's own keys may cost in a month, in US
   * dollars as the providers charge; null for no limit.
   */
  readonly pictureBudget: number | null;
  /** The style of the list that new pictures take unless the agent asks another; "" for none. */
  readonly pictureStyle: PictureStyle | "";
  /** Whether new pictures come without a background, as a motif alone, unless the agent says otherwise. */
  readonly pictureClear: boolean;
  /** How long the model of the chat thinks before each step: fast, balanced or thorough. */
  readonly chatEffort: ChatEffort;
  /** Whether the agent of the chat searches the web and reads its pages. */
  readonly webAccess: boolean;
  /** Whether the agent gets the new problems of its turn back once, to fix them. */
  readonly selfCheck: boolean;
  /** Whether a task that a limit of the plan stopped goes on by itself once the limit starts anew. */
  readonly limitResume: boolean;
  /** Whether the other agent takes over at once where a limit stops one, if it is set up and has quota. */
  readonly limitSwitch: boolean;
  /** The port of the MCP server on this computer, which a restart takes up. */
  readonly mcpPort: number;
  /** Whether an installed app looks for a newer release by itself. */
  readonly checkForUpdates: boolean;
  /** How large the words and the buttons of the window are, in percent; the drawing has its own zoom. */
  readonly uiScale: number;
  /** How wide the sidebar is, in pixels, as its left edge was dragged. */
  readonly sidebarWidth: number;
  /** What a job costs: an hour of the machine, the setup of an order and a m² of material in €, and the markup in percent. */
  readonly hourlyRate: number;
  readonly setupCost: number;
  readonly materialPrice: number;
  readonly margin: number;
  /**
   * What a bottle of each ink of the O1 costs in €, as xTool Studio asks it: colour of
   * 125 ml, rigid and flexible white of 290 ml, varnish of 125 ml.
   */
  readonly colorInkPrice: number;
  readonly whiteInkPrice: number;
  readonly flexibleWhiteInkPrice: number;
  readonly varnishInkPrice: number;
  /**
   * The figures of the business that a quote reckons with, none until the user gives
   * them, so that no quote pretends to know them: an hour of the machine and of the
   * user's work, in the currency; the minutes of work once per order, such as setting
   * up, sanding and packing; the margin and the VAT in percent, 0 for a small business
   * that charges none; and the currency, as ISO 4217 names it.
   */
  readonly machineRate: number | null;
  readonly labourRate: number | null;
  readonly jobMinutes: number | null;
  readonly quoteMargin: number | null;
  readonly vatRate: number | null;
  readonly currency: string;
  /**
   * Who makes the products, on the quotes and the sheets that a customer approves: the
   * name of the workshop, and its logo as a data URL; "" for none.
   */
  readonly workshopName: string;
  readonly workshopLogo: string;
  /** The offsets between devices, measured once, by their pair, such as o1>x1, in mm. */
  readonly deviceOffsets: Offsets;
  /** The machines of the user's own, beside those of xTool, with their working areas. */
  readonly machines: readonly Machine[];
  /** The machine whose working area a new document starts with, by its id: x1, c1 or one of the user's own. */
  readonly startMachine: string;
  /** Whether the setup of the first start was done; until then it shows as the window opens. */
  readonly welcomed: boolean;
  /** The module of the X1 that cuts, that scores and that engraves, unless a layer says another. */
  readonly cutModule: LaserModule;
  readonly scoreModule: LaserModule;
  readonly engraveModule: LaserModule;
  /**
   * How wide a cell of the honeycomb is, or the space between two slats, in mm, as the
   * user measured it on their bed: a part smaller than that falls through. None until
   * then, and the check says nothing of small parts.
   */
  readonly bedCell: number | null;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  language: "system",
  gridShown: true,
  gridSpacing: "auto",
  snapping: true,
  bedPhotoShown: true,
  bedFoundShown: true,
  nudge: 1,
  bigNudge: 10,
  copyOffset: 5,
  claudeCommand: "claude",
  claudeModel: "",
  chatAgent: "claude",
  codexModel: "",
  pictureModel: "chatgpt",
  pictureBudget: null,
  pictureStyle: "",
  pictureClear: false,
  chatEffort: "medium",
  webAccess: true,
  selfCheck: true,
  limitResume: true,
  limitSwitch: false,
  mcpPort: 47321,
  checkForUpdates: true,
  uiScale: 100,
  sidebarWidth: 320,
  hourlyRate: 40,
  setupCost: 5,
  materialPrice: 25,
  margin: 30,
  // What xTool Studio starts the prices of the inks with, in € (DT002_PRICE_PARAMS_V3).
  colorInkPrice: 20.99,
  whiteInkPrice: 35.99,
  flexibleWhiteInkPrice: 35.99,
  varnishInkPrice: 23.99,
  machineRate: null,
  labourRate: null,
  jobMinutes: null,
  quoteMargin: null,
  vatRate: null,
  currency: "EUR",
  workshopName: "",
  workshopLogo: "",
  deviceOffsets: {},
  machines: [],
  startMachine: "x1",
  welcomed: false,
  cutModule: DEFAULT_MODULE,
  scoreModule: DEFAULT_MODULE,
  engraveModule: DEFAULT_MODULE,
  bedCell: null,
};

/** The settings' module of each kind of work. */
export function modulesOf(settings: Settings): ProcessModules {
  return {
    cut: settings.cutModule,
    score: settings.scoreModule,
    engrave: settings.engraveModule,
  };
}

/** What the canvas shows of the bed, as the toggles of the status bar left it. */
export function bedViewOf(settings: Settings): BedView {
  return { photo: settings.bedPhotoShown, found: settings.bedFoundShown };
}

/** The settings of what the canvas shows of the bed, by its part. */
export const BED_VIEW_SETTINGS = {
  photo: "bedPhotoShown",
  found: "bedFoundShown",
} as const;

/** The settings of the modules, by the kind of work. */
export const MODULE_SETTINGS = {
  cut: "cutModule",
  score: "scoreModule",
  engrave: "engraveModule",
} as const;

/** The models that the chat offers, by the names of Claude Code; "" is its own default. */
export const CLAUDE_MODELS = ["", "auto", "opus", "sonnet", "haiku"] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];

/** How long the model of the chat thinks, as both agents name it: fast, balanced, thorough. */
export const CHAT_EFFORTS = ["low", "medium", "high"] as const;
export type ChatEffort = (typeof CHAT_EFFORTS)[number];

/** The settings that the chat chooses under its field, which the sheet of the settings leaves out. */
export const CHAT_SETTINGS: readonly (keyof Settings)[] = [
  "chatAgent",
  "claudeModel",
  "codexModel",
  "pictureModel",
  "pictureStyle",
  "pictureClear",
  "chatEffort",
];

/**
 * The settings that the section of the keys of providers shows beside them, the budget
 * of their pictures, which the form of the settings leaves out.
 */
export const KEY_SETTINGS: readonly (keyof Settings)[] = ["pictureBudget"];

/**
 * The settings that the inspector keeps with the artboard, and the sheet of the offset
 * between devices, which the sheet of the settings leaves out too.
 */
export const INSPECTOR_SETTINGS: readonly (keyof Settings)[] = [
  "machines",
  "deviceOffsets",
];

/**
 * The settings of the workshop, which the computers of one user share with the library:
 * the prices and the figures of a quote, the machines, the modules and the bed. How the
 * window looks and which programs, models and ports it uses stays with each computer.
 */
export const SHARED_SETTINGS = [
  "hourlyRate",
  "setupCost",
  "materialPrice",
  "margin",
  "colorInkPrice",
  "whiteInkPrice",
  "flexibleWhiteInkPrice",
  "varnishInkPrice",
  "machineRate",
  "labourRate",
  "jobMinutes",
  "quoteMargin",
  "vatRate",
  "currency",
  "deviceOffsets",
  "machines",
  "cutModule",
  "scoreModule",
  "engraveModule",
  "bedCell",
] as const satisfies readonly (keyof Settings)[];

/** Whether a setting is one that the computers of one user share. */
export function isSharedSetting(
  key: string,
): key is (typeof SHARED_SETTINGS)[number] {
  return (SHARED_SETTINGS as readonly string[]).includes(key);
}

/** The machine that a new document starts with: the one of the settings, or the X1 where it is gone. */
export function startMachineOf(settings: Settings): Machine {
  return (
    allMachines(settings.machines).find(
      (each) => each.id === settings.startMachine,
    ) ?? (MACHINES[0] as Machine)
  );
}

/** The settings that the setup of the first start keeps, which the sheet of the settings leaves out too. */
export const SETUP_SETTINGS: readonly (keyof Settings)[] = ["welcomed"];

/**
 * What can make the pictures of the chat: the model of ChatGPT through Codex, the API
 * of OpenAI, Nano Banana 3 or Nano Banana Pro of Google, the same Nano Bananas or GPT
 * Image through OpenRouter, or nothing.
 */
export const PICTURE_MODELS = [
  "chatgpt",
  "openai",
  "nano-banana-3",
  "nano-banana-pro",
  "openrouter-nano-banana-3",
  "openrouter-nano-banana-pro",
  "openrouter-gpt-image",
  "off",
] as const;
export type PictureModel = (typeof PICTURE_MODELS)[number];

/** The narrowest and the widest that the sidebar can be dragged, in pixels. */
export const SIDEBAR_LIMITS = [260, 1600] as const;

/** A length in mm that a setting takes: from 0.01 to 1000, rounded to a hundredth. */
function length(value: unknown, minimum: number): number | null {
  const number =
    typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) {
    return null;
  }
  const rounded = Math.round(number * 100) / 100;
  return rounded >= minimum && rounded <= 1000 ? rounded : null;
}

/** An amount of money or a percentage that a setting takes: from 0 to its most, rounded to a cent. */
function amount(value: unknown, most: number): number | null {
  // An emptied field is no price of 0, which would leave the ink or the material out of
  // every quote without a word.
  if (emptied(value)) {
    return null;
  }
  const number =
    typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) {
    return null;
  }
  const rounded = Math.round(number * 100) / 100;
  return rounded >= 0 && rounded <= most ? rounded : null;
}

/** The widest space between two slats of a bed that a setting takes, in mm. */
export const MAX_BED_CELL = 200;

/** The longest name of a workshop, and the largest logo as a data URL, in characters: some 400 KB. */
export const MAX_WORKSHOP_NAME = 80;
export const MAX_LOGO = 550_000;

/** Who makes the products, as the papers of the business name it. */
export function workshopOf(
  settings: Pick<Settings, "workshopName" | "workshopLogo">,
): Workshop {
  return { name: settings.workshopName, logo: settings.workshopLogo };
}

/** The settings that may be empty, as a quote's figures are until the user gives them. */
const EMPTY_ALLOWED: ReadonlySet<keyof Settings> = new Set([
  "machineRate",
  "labourRate",
  "jobMinutes",
  "quoteMargin",
  "vatRate",
  "pictureBudget",
  "bedCell",
]);

/** Whether a value empties a setting that may be empty: null, or a field left empty. */
function emptied(value: unknown): boolean {
  return value === null || (typeof value === "string" && value.trim() === "");
}

function flag(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

/** Each setting with the check of its value: the value as the app keeps it, or null. */
const CHECKS: {
  [K in keyof Settings]: (value: unknown) => Settings[K] | null;
} = {
  theme: (value) => (THEMES.includes(value as Theme) ? (value as Theme) : null),
  language: (value) =>
    LANGUAGES.includes(value as Language) ? (value as Language) : null,
  gridShown: flag,
  gridSpacing: (value) =>
    GRID_CHOICES.includes(value as GridChoice) ? (value as GridChoice) : null,
  snapping: flag,
  bedPhotoShown: flag,
  bedFoundShown: flag,
  nudge: (value) => length(value, 0.01),
  bigNudge: (value) => length(value, 0.01),
  copyOffset: (value) => length(value, 0),
  // One of the list, also as the sheet gives it, as text.
  uiScale: (value) =>
    UI_SCALES.find((scale) => scale === Number(value)) ?? null,
  // Whole pixels, also as the field of the sheet gives them, as text.
  sidebarWidth: (value) => {
    const width = typeof value === "string" ? Number(value) : value;
    return typeof width === "number" &&
      Number.isInteger(width) &&
      width >= SIDEBAR_LIMITS[0] &&
      width <= SIDEBAR_LIMITS[1]
      ? width
      : null;
  },
  // A command without quotes or line breaks, which the command line of Windows quotes.
  claudeCommand: (value) =>
    typeof value === "string" &&
    value.trim() !== "" &&
    value.length <= 500 &&
    !/["\r\n]/.test(value)
      ? value.trim()
      : null,
  // A model that Claude Code knows by its name, its own default, or the choice by message.
  claudeModel: (value) =>
    CLAUDE_MODELS.includes(value as ClaudeModel)
      ? (value as ClaudeModel)
      : null,
  // A port that a user's program may open, above those of the system.
  mcpPort: (value) => {
    const port = typeof value === "string" ? Number(value) : value;
    return Number.isInteger(port) &&
      (port as number) >= 1024 &&
      (port as number) <= 65535 &&
      !REFUSED_PORTS.has(port as number)
      ? (port as number)
      : null;
  },
  checkForUpdates: flag,
  webAccess: flag,
  selfCheck: flag,
  limitResume: flag,
  limitSwitch: flag,
  chatAgent: (value) =>
    CHAT_AGENTS.includes(value as ChatAgent) ? (value as ChatAgent) : null,
  // A slug as the catalog of Codex names its models, or its own default.
  codexModel: (value) =>
    typeof value === "string" &&
    (value === "" || /^[a-z0-9][a-z0-9.-]{0,63}$/.test(value))
      ? value
      : null,
  chatEffort: (value) =>
    CHAT_EFFORTS.includes(value as ChatEffort) ? (value as ChatEffort) : null,
  pictureModel: (value) =>
    PICTURE_MODELS.includes(value as PictureModel)
      ? (value as PictureModel)
      : null,
  pictureBudget: (value) => amount(value, 10_000),
  pictureStyle: (value) =>
    value === "" || isPictureStyle(value) ? value : null,
  pictureClear: flag,
  hourlyRate: (value) => amount(value, 10_000),
  setupCost: (value) => amount(value, 10_000),
  materialPrice: (value) => amount(value, 10_000),
  margin: (value) => amount(value, 1000),
  colorInkPrice: (value) => amount(value, 10_000),
  whiteInkPrice: (value) => amount(value, 10_000),
  flexibleWhiteInkPrice: (value) => amount(value, 10_000),
  varnishInkPrice: (value) => amount(value, 10_000),
  machineRate: (value) => amount(value, 10_000),
  labourRate: (value) => amount(value, 10_000),
  // Whole minutes, up to a day.
  jobMinutes: (value) => {
    const minutes = amount(value, 1440);
    return minutes !== null && Number.isInteger(minutes) ? minutes : null;
  },
  quoteMargin: (value) => amount(value, 1000),
  vatRate: (value) => amount(value, 100),
  // A code of three letters, as ISO 4217 names a currency, also typed in lower case.
  currency: (value) =>
    typeof value === "string" && /^[A-Za-z]{3}$/.test(value.trim())
      ? value.trim().toUpperCase()
      : null,
  // A line of text, its spaces tidied; "" for none.
  workshopName: (value) =>
    typeof value === "string" && value.length <= 200
      ? value.trim().replace(/\s+/g, " ").slice(0, MAX_WORKSHOP_NAME).trim()
      : null,
  workshopLogo: (value) =>
    value === "" ||
    (typeof value === "string" &&
      value.length <= MAX_LOGO &&
      /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
      ? value
      : null,
  deviceOffsets: offsetsOf,
  machines: ownMachines,
  startMachine: (value) =>
    machineIdProblem(value) === null ? (value as string) : null,
  welcomed: flag,
  cutModule: (value) => (isModule(value) ? value : null),
  scoreModule: (value) => (isModule(value) ? value : null),
  engraveModule: (value) => (isModule(value) ? value : null),
  bedCell: (value) => {
    const cell = length(value, 1);
    return cell !== null && cell <= MAX_BED_CELL ? cell : null;
  },
};

/**
 * The settings with the changes that pass their checks, and the names of those that
 * don't, whose texts `takes.<name>` say what they take. Unknown names are ignored, so
 * that a file of a newer app opens in an older one.
 */
export function checkSettings(
  base: Settings,
  changes: unknown,
): { settings: Settings; refused: (keyof Settings)[] } {
  const settings: Record<string, unknown> = { ...base };
  const refused: (keyof Settings)[] = [];
  if (changes && typeof changes === "object") {
    for (const [name, value] of Object.entries(changes)) {
      if (!Object.hasOwn(CHECKS, name)) {
        continue;
      }
      const key = name as keyof Settings;
      if (EMPTY_ALLOWED.has(key) && emptied(value)) {
        settings[key] = null;
        continue;
      }
      const checked = CHECKS[key](value);
      if (checked === null) {
        refused.push(key);
      } else {
        settings[key] = checked;
      }
    }
  }
  return { settings: settings as unknown as Settings, refused };
}
