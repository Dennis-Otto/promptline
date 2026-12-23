/**
 * Promptline: Desktop app for the xTool X1 laser, the O1 printer and the C1 cutter: an AI-first vector editor whose chat with Claude Code or Codex draws parametric designs in mm, checks them for the machine, builds them in 3D and opens them in xTool Studio with the settings of each layer, on Windows, macOS and Linux.
 *
 * The main process of the app, with the defaults of Electron's security checklist:
 * a sandbox for every page, no Node in the page, the pages from app://bundle/ only,
 * no permission, no new window and no navigation away. It keeps the document in
 * its history and gives the page what it draws; its tests show how to test the main
 * process without Electron.
 */

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type * as Electron from "electron";
import {
  type AgentLimits,
  addTokens,
  type KnownLimits,
  type LimitWindow,
  type TokenCount,
  taskCost,
  usedAt,
  WEEK,
} from "../shared/agent-usage.ts";
import {
  changedParts,
  guideChanges,
  guideFileName,
  guidePictureNames,
} from "../shared/assembly-guide.ts";
import {
  type Attachment,
  attachmentsOf,
  referencesOf,
  withAttachments,
  withReferences,
  withShownAttachments,
} from "../shared/attachments.ts";
import { dataUrlBytes } from "../shared/base64.ts";
import {
  CHAT_AGENTS,
  type ChatAgent,
  type ChatLog,
  chatFiles,
  datedDownloads,
  EMPTY_CHAT,
  type LoggedChip,
  logged,
  missedTurns,
  saidInChat,
  sessionOf,
  thumbOf,
  userMessages,
  withJobPictures,
  withoutResume,
  withSession,
} from "../shared/chat-log.ts";
import { ChatFeed } from "../shared/chat-patch.ts";
import type { DepthLook } from "../shared/depth-look.ts";
import { newPhoto } from "../shared/document/bed.ts";
import { leanDocument } from "../shared/document/check.ts";
import type { Framed } from "../shared/document/clip.ts";
import { relinker } from "../shared/document/constraints.ts";
import {
  OFFSET_PAIRS,
  type OffsetPair,
} from "../shared/document/device-offset.ts";
import { documentFrom } from "../shared/document/file.ts";
import { History, historyList } from "../shared/document/history.ts";
import { needsWindow } from "../shared/document/image.ts";
import { machineOf } from "../shared/document/machines.ts";
import {
  startOfMaterial,
  withMaterialValues,
} from "../shared/document/material-library.ts";
import { chooseMaterialEdit } from "../shared/document/materials.ts";
import {
  canvasBed,
  DEPTH_METHODS,
  type DepthMethod,
  type Document,
  DocumentError,
  type Id,
  MAX_PLATES,
  type StyleReference,
} from "../shared/document/model.ts";
import { MAX_NEST_SPACE } from "../shared/document/nest.ts";
import { applyAll } from "../shared/document/operations.ts";
import type { PersonalResult } from "../shared/document/personal-job.ts";
import { personalRequest } from "../shared/document/personalize.ts";
import {
  looseParts,
  nestParts,
  platesOf,
  withWhatLiesOn,
} from "../shared/document/plates.ts";
import { keepAtPpiEdit } from "../shared/document/ppi.ts";
import {
  drawingSheet,
  sheetMarksAfter,
} from "../shared/document/shared-sheet.ts";
import { sharedSolver } from "../shared/document/solver.ts";
import { startDocument, startsWithLaser } from "../shared/document/start.ts";
import { templateOf, templateView } from "../shared/document/templates.ts";
import {
  type ReadText,
  readTextOf,
  TEXT_LONGEST,
  TEXT_QUIET,
} from "../shared/document/text-read.ts";
import { modulesOn } from "../shared/document/x1-rotary.ts";
import {
  type Locale,
  resolveLocale,
  type Text,
  textOf,
  timeText,
} from "../shared/i18n.ts";
import {
  type CreditLook,
  KEY_PAGES,
  KEY_PROVIDERS,
  type KeyProvider,
  OPENROUTER_CREDITS,
  type PictureSpendLook,
  type SignedIn,
} from "../shared/keys.ts";
import {
  drawingState,
  goOnText,
  hasQuota,
  limitAtEnd,
  limitNote,
  lowWindow,
  resumeTime,
  stepNames,
  warnKey,
  warnsOf,
} from "../shared/limit-stop.ts";
import type { NestLook } from "../shared/nest-look.ts";
import {
  lookDpi,
  type NotifyStatus,
  PHONE_PORT,
  type PhoneLiveAsk,
  type PhoneRun,
  type PhoneWaiting,
  turnNote,
  writingAfter,
} from "../shared/phone.ts";
import {
  chosenInChat,
  slideOf,
  withChoice,
  withChosen,
} from "../shared/picture-choice.ts";
import {
  estimateOf,
  formatDollars,
  overBudget,
  PICTURE_CATALOG,
} from "../shared/picture-models.ts";
import { pictureWhy } from "../shared/picture-why.ts";
import { type Recipe, recipeFrom, withRecipe } from "../shared/recipes.ts";
import { REPLIES_NOTE, withReplies } from "../shared/replies.ts";
import {
  BED_VIEW_SETTINGS,
  bedViewOf,
  checkSettings,
  DEFAULT_SETTINGS,
  MODULE_SETTINGS,
  modulesOf,
  type Settings,
  startMachineOf,
} from "../shared/settings.ts";
import {
  pngSize,
  type SentSketch,
  sketchNoteOf,
  withSketches,
} from "../shared/sketch.ts";
import { solidModel } from "../shared/solid/model.ts";
import { modelSender } from "../shared/solid/model-delta.ts";
import { packedModel } from "../shared/solid/packed.ts";
import { percentText, resetText } from "../shared/usage-text.ts";
import { webLink } from "../shared/web-address.ts";
import { readLimits, withLimits, writeLimits } from "./agent-limits.ts";
import { pageView } from "./agent-view.ts";
import {
  autoModel,
  FAST_MODEL,
  offeredReplies,
  quickReply,
  STRONG_MODEL,
} from "./agents/auto-model.ts";
import {
  type ChatEvent,
  CLAUDE_ENVIRONMENT,
  ClaudeChat,
  type ClaudeTurn,
  mcpConfig,
  type Spawn,
} from "./agents/claude.ts";
import {
  codexHome,
  codexProgram,
  keptProgram,
  namedFirst,
  windowsCodexPackage,
} from "./agents/codex.ts";
import {
  askCodex,
  CODEX_RULES_FILE,
  CODEX_TOKEN_VARIABLE,
  type CodexModel,
  codexModels,
} from "./agents/codex-chat.ts";
import { CodexRollouts } from "./agents/codex-usage.ts";
import { agentReadiness, readiness } from "./agents/readiness.ts";
import { RunningProcesses } from "./agents/running.ts";
import {
  CODEX_PAGE,
  SETUP_STEPS,
  type SetupStep,
  sessionLost,
  setupNeed,
} from "./agents/setup.ts";
import {
  isPicture,
  type MessageBlock,
  messageBlocks,
  STEER_PIXELS,
  Steering,
  steerPrompt,
} from "./agents/steer.ts";
import { retryMessage, STALL_AFTER, watchdog } from "./agents/watchdog.ts";
import { alignMarksHandlers, marksNoteText } from "./align-to-marks.ts";
import { assembleHere } from "./assemble.ts";
import { atommAccount } from "./atomm-account.ts";
import { attachedFiles } from "./attached.ts";
import type { Cutter } from "./c1/cutter.ts";
import { cutterHandlers } from "./c1/ipc.ts";
import {
  downloadChatFile,
  fileMade,
  keptDownload,
  openChatFile,
} from "./chat-download.ts";
import { chatFolders, relocatedChat, within } from "./chat-files.ts";
import {
  AGENT_PIXELS,
  ChatPictures,
  type CompactCodec,
  compacter,
  fileKey,
  type PictureCodec,
  SLIDE_PIXELS,
  shrinker,
  THUMB_PIXELS,
} from "./chat-pictures.ts";
import {
  clipboardFiles,
  clipboardPdf,
  copyText,
  readClipboard,
  writeClipboard,
} from "./clipboard.ts";
import { confirmBounds, windowConfirms } from "./confirm.ts";
import { crystalShown, exportCrystal } from "./crystal-window.ts";
import { makeDepthMap } from "./depth-maps.ts";
import { DepthModel, depthModelSpec, diskFiles } from "./depth-model.ts";
import {
  nextOfPlate,
  type OffsetPart,
  openOffsetTest,
  openStep,
  type StepHost,
  waitQuestion,
} from "./device-steps.ts";
import { DeviceTests, deviceTestHandlers, searched } from "./device-tests.ts";
import { DeviceWork } from "./device-work.ts";
import { electronDialogs, pageAlerts } from "./dialogs.ts";
import { DocumentFeed } from "./document-feed.ts";
import {
  TAB_COMMANDS,
  type TabCommand,
  Tabs,
  unpackTabs,
} from "./document-tabs.ts";
import { IMPORTED_FILE, OPENED_FILE, takesDropped } from "./dropped.ts";
import { falModel, falQueue } from "./fal.ts";
import { flatIpc } from "./flat-ipc.ts";
import { learnFont, mainLayout } from "./font.ts";
import { fontFolders, fontLibrary, loadedFont } from "./fonts.ts";
import {
  GEOMETRY_LONGEST,
  GEOMETRY_TIMEOUT,
  PICTURE_TIMEOUT,
  pageCompare,
  pageGeometry,
  pageKerf,
  pagePicture,
  SHARPEN_TIMEOUT,
} from "./geometry.ts";
import { GivenFiles, projectArgs } from "./given-files.ts";
import {
  chatGuidePictures,
  guideDraftFrom,
  guidePictureFile,
  savedGuide,
} from "./guide-edit.ts";
import {
  guidePage,
  guidePdf,
  guidePictureUrl,
  type KeptGuide,
  keptGuide,
  readKeptGuide,
} from "./guide-pdf.ts";
import { iconLibrary } from "./icons.ts";
import {
  FAL_PIXELS,
  IMAGE3D_LONGEST,
  IMAGE3D_QUIET,
  type Image3dHost,
  type Image3dMethod,
  image3dOf,
  model3dLook,
  stageOf,
} from "./image3d.ts";
import {
  IsnetModel,
  isnetSpec,
  LinesModel,
  linesSpec,
  SamModel,
  samSpec,
  TextModel,
  TriposrModel,
  textSpec,
  triposrSpec,
} from "./image3d-model.ts";
import { inlayShown } from "./inlay.ts";
import { checkKey } from "./key-check.ts";
import { languageNote, messageLanguage } from "./language.ts";
import { linksOf, loadLinks, withLinks } from "./links.ts";
import { localAnswer, localRequestOf, untilStopped } from "./local-turn.ts";
import { MaterialStore, markedBox } from "./material-store.ts";
import { askedNow } from "./mcp/asked.ts";
import { AllowedClients, claudeCommand } from "./mcp/clients.ts";
import { lateMcp } from "./mcp/later.ts";
import { livePause } from "./mcp/live-pause.ts";
import type { McpOptions, RunningMcp } from "./mcp/server.ts";
import type { BedLaser, Workspace } from "./mcp/workspace.ts";
import {
  inProcessThread,
  Nesting,
  nestShown,
  personalShown,
  threadOf,
} from "./nesting.ts";
import { printerHandlers } from "./o1/ipc.ts";
import type { Printer } from "./o1/printer.ts";
import { seriesHandlers } from "./o1/series-ipc.ts";
import { OPENROUTER, openRouterCredit, openRouterKey } from "./openrouter.ts";
import { signInOpenRouter } from "./openrouter-sign-in.ts";
import { OwnDrawing } from "./own-drawing.ts";
import { askPage } from "./page.ts";
import { pageAgain } from "./page-again.ts";
import { paperIpc, paperParts } from "./papercraft-ipc.ts";
import { coverKeeper, coverMeasure } from "./pass-cover.ts";
import { personalFonts, planOf, windowAskOf } from "./personalize.ts";
import {
  type PhonePictureCodec,
  phoneShrinker,
} from "./phone/canvas-pictures.ts";
import { phoneCertificate } from "./phone/certificate.ts";
import { PhoneControl } from "./phone/control.ts";
import { PhoneLive, phoneLiveState } from "./phone/live.ts";
import { homeAssistantOf, pushNote } from "./phone/notify.ts";
import { PairedPhones } from "./phone/phones.ts";
import { photoOf } from "./phone/server.ts";
import { cached, phoneShortcuts, SHORTCUTS_FRESH } from "./phone/shortcuts.ts";
import { photoCutHandlers } from "./photo-cut.ts";
import { type Made, PictureJobs } from "./picture-jobs.ts";
import {
  type PhotoCodec,
  photoTrimmer,
  trimmedPictures,
} from "./picture-photo.ts";
import { PPI_EXPORT_WAIT, ppiKeeper } from "./picture-ppi.ts";
import { PictureSpend } from "./picture-spend.ts";
import {
  chatPictures,
  googleKeyPictures,
  keyPictures,
  openRouterKeyPictures,
  type PictureHost,
  type PictureOptions,
  pickedPlace,
  pictureRequest,
  pictureUrl,
  standInPictures,
} from "./pictures.ts";
import {
  alignedToScan,
  type PassCodec,
  pictureDecoder,
  stepOfPrint,
} from "./print-passes.ts";
import { ISSUES, Problems, problemReport } from "./problems.ts";
import { pageProduct } from "./product.ts";
import {
  type ChatHolder,
  PROJECT_COMMANDS,
  Project,
  type ProjectCommand,
  type XtoolOpened,
} from "./project.ts";
import {
  isAppUrl,
  modelPathOf,
  resolveAppFile,
  SCHEME,
  START_URL,
} from "./protocol.ts";
import { ProviderKeys } from "./provider-keys.ts";
import {
  type QuoteHost,
  quoteAsked,
  quoteDocument,
  saveQuotePdf,
  windowQuote,
} from "./quote.ts";
import {
  readRecent,
  recentLabels,
  withoutRecent,
  withRecent,
  writeRecent,
} from "./recent.ts";
import { readRecipes, writeRecipes } from "./recipe-file.ts";
import {
  RECOVERY_INTERVAL,
  type RecoveryStore,
  recoveryFile,
  recoveryKeeper,
} from "./recovery.ts";
import { regionAskOf, startRegionEdit } from "./region-job.ts";
import { reviewPrompt } from "./review.ts";
import { readSettings, writeSettings } from "./settings.ts";
import {
  designFile,
  type SolidcraftHost,
  type ViewAsk,
} from "./solidcraft/build.ts";
import { solidcraftHandlers } from "./solidcraft/ipc.ts";
import { chatProgress } from "./solidcraft/progress.ts";
import { keptView } from "./solidcraft/views.ts";
import { pageStills } from "./stills.ts";
import {
  firstStyleStep,
  STYLE_PIXELS,
  styleReferenceOf,
} from "./style-reference.ts";
import { TemplateLibrary } from "./templates.ts";
import {
  appUpdates,
  RELEASES,
  UPDATE_INTERVAL,
  type Updater,
} from "./updates.ts";
import { UPSCALE_WORDS, upscaleModelSpec } from "./upscale-model.ts";
import { versionsIn } from "./versions.ts";
import { webBrowser } from "./web/browser.ts";
import { WebTrail } from "./web/guard.ts";
import { pageWebp, readableFiles } from "./webp.ts";
import {
  MIN_HEIGHT,
  MIN_WIDTH,
  type Placement,
  readPlacement,
  writePlacement,
} from "./window-state.ts";
import { inlineWork, type Work } from "./work/jobs.ts";
import { filesPutAside } from "./write-whole.ts";
import { writtenFiles } from "./written-files.ts";
import { laserHandlers } from "./x1/ipc.ts";
import type { HeadMove, Laser } from "./x1/laser.ts";
import { type LiveHost, liveHandlers } from "./x1/live-ipc.ts";
import { launchDetached, openInXtool } from "./xtool.ts";

/** What the app takes from Electron, so that the tests can give it fakes instead. */
export type ElectronApi = Pick<
  typeof Electron,
  | "app"
  | "BrowserWindow"
  | "ipcMain"
  | "net"
  | "protocol"
  | "session"
  | "systemPreferences"
  | "Menu"
  | "dialog"
  | "nativeTheme"
  | "screen"
  | "clipboard"
  | "ClipboardItem"
  | "shell"
> & {
  autoUpdater: Updater;
  /**
   * The codec of pictures, which makes the small pictures of the chat and of the canvas
   * for the phone and cuts the photo of the bed to what a picture of the window shows;
   * none in the tests.
   */
  nativeImage?: PictureCodec &
    PhotoCodec &
    PassCodec &
    PhonePictureCodec &
    CompactCodec;
};

/** How long the chat asks whether the other agent is ready, where a limit stopped one, in ms. */
const OTHER_WAIT = 5000;

/** How long the window waits for the agent to end that it stopped as it closes, in ms. */
const STOP_WAIT = 5000;

/**
 * How long the app waits at most, before it closes, for a device that moves its head to
 * finish and bring it home, in ms: a measurement at several points takes some minutes.
 */
const DEVICE_WAIT = 5 * 60_000;

export interface AppPaths {
  /** The folder of the pages, dist/renderer. */
  renderer: string;
  /** The preload script, dist/preload/index.cjs. */
  preload: string;
  /**
   * The preload script of the window that asks before the X1 moves its head,
   * dist/preload/confirm.cjs; without it, the message box of the system asks.
   */
  confirmPreload?: string;
  /** The file of the settings in the user's data; without it, they stay in memory. */
  settings?: string;
  /** The file of the place of the window, for its next start; without it, it isn't kept. */
  window?: string;
  /** The file of the projects opened last; without it, they stay in memory. */
  recent?: string;
  /** The file of the limits of the plans of the agents as they told them last; without it, they stay in memory. */
  limits?: string;
  /** The file of what the pictures of the user's own keys cost each month; without it, it stays in memory. */
  pictureSpend?: string;
  /** The file of the files written for xTool Studio beside the projects; without it, they stay in memory. */
  written?: string;
  /** The file of the recipes of the chat; without it, they stay in memory. */
  recipes?: string;
  /** The folder of the user's templates; without it, they stay in memory. */
  templates?: string;
  /** The file of the copy of a project with changes, for after a crash; without it, none is kept. */
  recovery?: string;
  /** The file of the MCP clients that the user allows; without it, they stay in memory. */
  mcpClients?: string;
  /** The file of the names of the fonts of the system, for the next start; without it, each start reads them all. */
  fontCache?: string;
  /**
   * The folder of the files that the chat makes for itself, the assembly guides, the
   * pictures of the tools, the files exported for the user, the views of the 3D model
   * and the new pictures, in the app's data; never a temporary folder of the system.
   */
  chatFiles: string;
  /**
   * The sample project in each language, which the menu File opens as a copy in that of
   * the window; without it, the menu offers none.
   */
  sample?: Readonly<Record<Locale, string>>;
  /** The file of the phones paired and whether they may reach the app; without it, they stay in memory. */
  phones?: string;
  /** The key and certificate of the phone server's HTTPS bridge, which Safari is opened by. */
  phoneCertificate?: string;
  /**
   * The folder of the results of the guided test of the devices, with the photos kept
   * with them; without it, they stay in memory.
   */
  deviceTests?: string;
  /**
   * The worker that nests beside the main process, dist/main/nest-worker.cjs; without
   * it, the main process nests itself, a slice at a time.
   */
  nestWorker?: string;
  /**
   * The folder of the earlier versions of the projects; without it, the app keeps none.
   */
  versions?: string;
  /**
   * The folder of the models that the app downloads, such as that of depth maps;
   * without it, the app makes depth maps with the picture model alone.
   */
  models?: string;
}

/** How far the buttons of macOS stand from the corner of the window, in pixels. */
const TRAFFIC_LIGHTS = 18;
/** The height of the title bar that the page draws, in pixels. */
export const TITLE_BAR = 52;

/**
 * The window draws its own title bar, as the toolbar of the guidelines: on macOS the
 * traffic lights sit in it, elsewhere the buttons of the window lie over its right end.
 */
export function windowChrome(
  platform: NodeJS.Platform,
): Electron.BrowserWindowConstructorOptions {
  return platform === "darwin"
    ? {
        titleBarStyle: "hidden",
        trafficLightPosition: { x: TRAFFIC_LIGHTS, y: TRAFFIC_LIGHTS },
      }
    : {
        titleBarStyle: "hidden",
        titleBarOverlay: {
          color: "#00000000",
          symbolColor: "#808080",
          height: TITLE_BAR,
        },
      };
}

/** The accent colour of the system as #rrggbb, where the system has one. */
export function accentColor(
  preferences: Pick<typeof Electron.systemPreferences, "getAccentColor">,
): string | null {
  try {
    const color = preferences.getAccentColor();
    return /^[0-9a-f]{6}/i.test(color)
      ? `#${color.slice(0, 6).toLowerCase()}`
      : null;
  } catch {
    // Linux has no accent colour that Electron reads.
    return null;
  }
}

/** A system without a keychain, where the app keeps no key of a provider. */
export const NO_KEYCHAIN = {
  isEncryptionAvailable: () => false,
  encryptString: (text: string) => Buffer.from(text),
  decryptString: (sealed: Buffer) => sealed.toString(),
};

/** The port of the MCP server, unless PROMPTLINE_MCP_PORT names another. */
export const MCP_PORT = DEFAULT_SETTINGS.mcpPort;

/**
 * The client that a developer names with PROMPTLINE_MCP_TOKEN, which may call the MCP
 * server besides those that the user allows in the settings.
 */
export function mcpClients(
  environment: NodeJS.ProcessEnv,
): Map<string, string> {
  const token = environment.PROMPTLINE_MCP_TOKEN;
  return new Map(
    token && token.length >= 16 ? [[token, "Development client"]] : [],
  );
}

/** The projects of the menu Open Recent, the newest first, and what its items do. */
export interface RecentMenu {
  readonly files: readonly string[];
  open(file: string): void;
  clear(): void;
  /** The earlier versions of the project worked on, the newest first; none where the app keeps none. */
  readonly versions?:
    | readonly { readonly label: string; open(): void }[]
    | undefined;
}

/** A command of the menus: of the project, or of its tabs. */
export type AppCommand = ProjectCommand | TabCommand;

/**
 * The items of the menu File, which run a command of the project, and open the sheets
 * of the xTool devices and of the materials where the window can.
 */
export function fileMenu(
  run: (command: AppCommand) => void,
  text: Text = textOf("en"),
  recent?: RecentMenu,
  showDevices?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
): Electron.MenuItemConstructorOptions[] {
  const files = recent?.files ?? [];
  const labels = recentLabels(files);
  return [
    {
      label: text("file.new"),
      accelerator: "CmdOrCtrl+N",
      click: () => run("new"),
    },
    {
      label: text("file.open"),
      accelerator: "CmdOrCtrl+O",
      click: () => run("open"),
    },
    {
      label: text("file.sample"),
      click: () => run("sample"),
    },
    {
      label: text("file.openRecent"),
      submenu:
        files.length === 0
          ? [{ label: text("file.noRecent"), enabled: false }]
          : [
              ...files.map((file, at) => ({
                label: labels[at] as string,
                click: () => (recent as RecentMenu).open(file),
              })),
              { type: "separator" as const },
              {
                label: text("file.clearRecent"),
                click: () => (recent as RecentMenu).clear(),
              },
            ],
    },
    { type: "separator" },
    {
      label: text("file.save"),
      accelerator: "CmdOrCtrl+S",
      click: () => run("save"),
    },
    {
      label: text("file.saveAs"),
      accelerator: "CmdOrCtrl+Shift+S",
      click: () => run("save-as"),
    },
    ...(recent?.versions
      ? [
          {
            label: text("file.earlier"),
            submenu:
              recent.versions.length === 0
                ? [{ label: text("file.noEarlier"), enabled: false }]
                : recent.versions.map(({ label, open }) => ({
                    label,
                    click: open,
                  })),
          },
        ]
      : []),
    { type: "separator" },
    {
      label: text("file.import"),
      accelerator: "CmdOrCtrl+I",
      click: () => run("import"),
    },
    {
      label: text("file.export"),
      accelerator: "CmdOrCtrl+E",
      click: () => run("export"),
    },
    {
      label: text("xtool.open"),
      click: () => run("open-in-xtool"),
    },
    {
      label: text("xtool.save"),
      click: () => run("save-xtool"),
    },
    ...(buildIn3d
      ? [{ label: text("solidcraft.menu"), click: buildIn3d }]
      : []),
    ...(prepareOrder
      ? [{ label: text("order.menu"), click: prepareOrder }]
      : []),
    ...(showDevices ? [{ label: text("laser.menu"), click: showDevices }] : []),
    ...(showMaterials
      ? [{ label: text("materials.menu"), click: showMaterials }]
      : []),
    ...(showPhone ? [{ label: text("phone.menu"), click: showPhone }] : []),
    { type: "separator" },
    {
      label: text("tabs.new"),
      accelerator: "CmdOrCtrl+T",
      click: () => run("new-tab"),
    },
    {
      label: text("tabs.close"),
      accelerator: "CmdOrCtrl+W",
      click: () => run("close-tab"),
    },
    {
      label: text("tabs.reopen"),
      accelerator: "Shift+CmdOrCtrl+T",
      click: () => run("reopen-tab"),
    },
  ];
}

/**
 * The menu of the button of the title bar on Windows and Linux, whose windows have no
 * menu bar: the menu File, the settings, the sheet of the shortcuts, and quitting.
 */
export function appMenu(
  run: (command: AppCommand) => void,
  openSettings: () => void,
  showShortcuts: () => void,
  text: Text = textOf("en"),
  recent: RecentMenu | undefined,
  checkUpdates: () => void,
  showDevices?: () => void,
  reportProblem?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
): Electron.MenuItemConstructorOptions[] {
  return [
    ...fileMenu(
      run,
      text,
      recent,
      showDevices,
      prepareOrder,
      showPhone,
      showMaterials,
      buildIn3d,
    ),
    { type: "separator" },
    {
      label: text("file.settings"),
      accelerator: "Ctrl+,",
      click: openSettings,
    },
    { label: text("file.shortcuts"), accelerator: "F1", click: showShortcuts },
    { label: text("file.updates"), click: checkUpdates },
    ...(reportProblem
      ? [{ label: text("file.reportProblem"), click: reportProblem }]
      : []),
    { type: "separator" },
    { label: text("file.quit"), role: "quit" },
  ];
}

/**
 * The menu bar of macOS, whose shortcuts run there; elsewhere the window has no
 * menu bar, and the page runs the shortcuts and opens the menu File from its title bar.
 */
export function menuBar(
  run: (command: AppCommand) => void,
  openSettings: () => void,
  text: Text = textOf("en"),
  recent?: RecentMenu,
  checkUpdates?: () => void,
  showDevices?: () => void,
  reportProblem?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
): Electron.MenuItemConstructorOptions[] {
  return [
    {
      role: "appMenu",
      submenu: [
        { role: "about" },
        ...(checkUpdates
          ? [{ label: text("file.updates"), click: checkUpdates }]
          : []),
        { type: "separator" },
        {
          label: text("file.settings"),
          accelerator: "Cmd+,",
          click: openSettings,
        },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: text("file.file"),
      submenu: [
        ...fileMenu(
          run,
          text,
          recent,
          showDevices,
          prepareOrder,
          showPhone,
          showMaterials,
          buildIn3d,
        ),
        { type: "separator" },
        // Cmd+W closes the tab; the window closes with Shift.
        { role: "close", accelerator: "Shift+Cmd+W" },
      ],
    },
    // Undo and redo of the document are the page's, which leaves those of a field to it.
    {
      label: text("file.edit"),
      submenu: [
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    // Full screen, with its shortcut of macOS, Ctrl+Cmd+F.
    {
      label: text("file.view"),
      submenu: [
        { role: "togglefullscreen" },
        { type: "separator" },
        {
          label: text("tabs.next"),
          accelerator: "Ctrl+Tab",
          click: () => run("next-tab"),
        },
        {
          label: text("tabs.previous"),
          accelerator: "Ctrl+Shift+Tab",
          click: () => run("previous-tab"),
        },
      ],
    },
    { role: "windowMenu" },
    ...(reportProblem
      ? [
          {
            role: "help" as const,
            submenu: [
              { label: text("file.reportProblem"), click: reportProblem },
            ],
          },
        ]
      : []),
  ];
}

/**
 * The items of a context menu that the page asks for, as a native menu: a command
 * with its label, its shortcut, whether it is enabled or checked, or a separator. The
 * page is no source to trust blindly, so only items of that shape pass, at most 40,
 * and a click sends the id of the command back to it.
 */
export function nativeItems(
  items: unknown,
  send: (id: string) => void,
): Electron.MenuItemConstructorOptions[] {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .slice(0, 40)
    .flatMap((item): Electron.MenuItemConstructorOptions[] => {
      const raw = (item ?? {}) as Record<string, unknown>;
      if (raw.separator === true) {
        return [{ type: "separator" }];
      }
      const { id, label } = raw;
      if (
        typeof id !== "string" ||
        !/^[a-z-]{1,24}$/.test(id) ||
        typeof label !== "string"
      ) {
        return [];
      }
      return [
        {
          label: label.slice(0, 60),
          enabled: raw.enabled !== false,
          ...(typeof raw.checked === "boolean"
            ? { type: "checkbox" as const, checked: raw.checked }
            : {}),
          // The page runs the shortcut itself; the menu only shows it.
          ...(typeof raw.accelerator === "string"
            ? { accelerator: raw.accelerator, registerAccelerator: false }
            : {}),
          click: () => send(id),
        },
      ];
    });
}

/** What a right click on text of the window finds, as Electron's event context-menu gives it. */
export interface TextClick {
  readonly isEditable: boolean;
  readonly selectionText: string;
  readonly editFlags: {
    readonly canCut: boolean;
    readonly canCopy: boolean;
    readonly canPaste: boolean;
    readonly canSelectAll: boolean;
  };
}

/**
 * The context menu of text in the window, as the roles of the system do it: cut, copy,
 * paste and select all in a field, copy where text is marked, such as a message of the
 * chat; none elsewhere. The canvas, the layers and the tabs show their own menus.
 */
export function textMenu(
  click: TextClick,
  text: Text,
): Electron.MenuItemConstructorOptions[] {
  if (click.isEditable) {
    return [
      { role: "cut", label: text("menu.cut"), enabled: click.editFlags.canCut },
      {
        role: "copy",
        label: text("menu.copy"),
        enabled: click.editFlags.canCopy,
      },
      {
        role: "paste",
        label: text("menu.paste"),
        enabled: click.editFlags.canPaste,
      },
      { type: "separator" },
      {
        role: "selectAll",
        label: text("menu.selectAll"),
        enabled: click.editFlags.canSelectAll,
      },
    ];
  }
  return click.selectionText.trim()
    ? [{ role: "copy", label: text("menu.copy") }]
    : [];
}

/** How the app starts an agent: its process, and the file of its configuration of MCP. */
export interface AgentHost {
  /** Starts the agent by its command, as the settings name it, with the arguments, and more of the environment. */
  spawn(
    args: readonly string[],
    command: string,
    environment?: Readonly<Record<string, string>>,
  ): ReturnType<Spawn>;
  /**
   * Writes a file into the folder that the agents run in, where only the user may read
   * it, the configuration of MCP unless named, and returns its path.
   */
  configFile(content: string, name?: string): string;
  /** Saves the files that go with a message where the agent reads them, and returns their paths. */
  attachments(files: readonly Attachment[]): string[];
  /** The file of a program of an agent where the PATH or its installers have it; null for none. */
  programFile?(name: string): string | null;
  /**
   * Opens the terminal of the system with the step of the setup of an agent, whose
   * program or command it takes; false where there is no terminal that it knows. The
   * fakes of the tests that set nothing up leave it out.
   */
  setUp?(
    step: SetupStep,
    agent: ChatAgent,
    program: string,
    text: Text,
  ): Promise<boolean>;
  /**
   * Whether the chat reads what the agents cost and the limits of the user's plan: it
   * asks Claude Code for them at each turn and reads the files of the sessions of Codex
   * in its home. The fakes of most tests leave it out, as their agents say nothing of it.
   */
  readonly usage?: boolean;
}

/** Starts the app: one window, with the defaults of Electron's security checklist. */
export function startApp(
  electron: ElectronApi,
  paths: AppPaths,
  platform: NodeJS.Platform = process.platform,
  history: History = new History(startDocument()),
  // The MCP server with its tools, which load only once the window opens (mcp/later.ts).
  mcp: (options: McpOptions) => Promise<RunningMcp> = lateMcp,
  environment: NodeJS.ProcessEnv = process.env,
  agents?: AgentHost,
  every: (run: () => void, ms: number) => void = (run, ms) => {
    setInterval(run, ms).unref();
  },
  laser?: BedLaser &
    Pick<
      Laser,
      | "status"
      | "discover"
      | "pair"
      | "forget"
      | "capture"
      | "cancelMosaic"
      | "alignCamera"
    >,
  // The keys of other providers of pictures; without a keychain, none is kept.
  keys: ProviderKeys = new ProviderKeys(null, NO_KEYCHAIN),
  // The user's C1, for the scans of its mat.
  cutter?: Pick<
    Cutter,
    "status" | "discover" | "pair" | "forget" | "lastScan" | "picture" | "scan"
  >,
  // The errors of the app, kept on this computer for a report the user reads first.
  problems: Problems = new Problems(null),
  // Who does the long work, such as packing a large project, off the main process;
  // the main process itself in the tests.
  work: Work = inlineWork,
  // The user's library of materials, which holds for every project.
  materials: MaterialStore = new MaterialStore(null),
  // The live video of the X1's cameras, which the window watches; none in most tests.
  live?: LiveHost,
  // The command line of the app and the folder that it started in, which name the
  // projects that a double click on their files opens.
  args: readonly string[] = [],
  folder: string = process.cwd(),
  // The user's O1, for the board in it and xTool Studio's scans of its board.
  printer?: Pick<
    Printer,
    | "status"
    | "discover"
    | "pair"
    | "forget"
    | "board"
    | "lastScan"
    | "picture"
    | "scanBoard"
  > &
    Partial<Pick<Printer, "blanks">>,
  // SolidCraft, which builds the design in 3D in its window; none in most tests.
  solidcraft?: SolidcraftHost,
): void {
  // The windows of the drawing. Others are open at times, such as those of the sign-in at
  // Atomm, which show pages of others, or the hidden one that prints a guide: they get
  // neither the drawing nor a question, and don't keep the app open.
  const ofDrawing = new WeakSet<Electron.BrowserWindow>();
  const appWindows = () =>
    electron.BrowserWindow.getAllWindows().filter((each) =>
      ofDrawing.has(each),
    );
  /** The window of the drawing, null while there is none. */
  const appWindow = () => appWindows()[0] ?? null;
  /** How large the words and the buttons of the window are, in percent, by the settings. */
  let uiScale = DEFAULT_SETTINGS.uiScale;
  /**
   * How large they are now, 1 for their own size: no larger than leaves the page the room
   * of the smallest window, as everything else would lie on top of each other.
   */
  const scaleNow = () => {
    const window = appWindow();
    const { width, height } = window?.getBounds() ?? {
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
    };
    return Math.min(
      uiScale / 100,
      Math.max(1, Math.min(width / MIN_WIDTH, height / MIN_HEIGHT)),
    );
  };
  /** Shows a window at the size of the settings, its title bar with the buttons of the system too. */
  const scaleWindow = (window: Electron.BrowserWindow) => {
    const scale = scaleNow();
    window.webContents.setZoomFactor(scale);
    if (platform === "darwin") {
      window.setWindowButtonPosition({
        x: Math.round(TRAFFIC_LIGHTS * scale),
        y: Math.round(TRAFFIC_LIGHTS * scale),
      });
    } else {
      window.setTitleBarOverlay({ height: Math.round(TITLE_BAR * scale) });
    }
  };
  // Each build in SolidCraft shows in the chat of each window how far it has come.
  const solid =
    solidcraft &&
    chatProgress(solidcraft, (event) => {
      for (const window of appWindows()) {
        window.webContents.send("chat-event", event);
      }
    });
  // The copy of a project with changes, for after a crash.
  const recovery = paths.recovery ? recoveryFile(paths.recovery) : null;
  // Whether the copy that a crash left still waits for the user's answer: until then,
  // neither a window that closes nor the next copy takes its place.
  let copyWaits = false;
  // Whether the user let everything go, so that the window closes without a question;
  // a run by a test or a script that says PROMPTLINE_DISCARD_ON_CLOSE=1 closes at once,
  // so that no question waits for an answer that never comes.
  const discards = environment.PROMPTLINE_DISCARD_ON_CLOSE === "1";
  let leaving = discards;
  // Whether the whole app is to end, as by Cmd+Q, which a question of the window holds up.
  let quitting = false;
  /** Whether closing would lose changes or stop work, once the app is ready. */
  let atStake: () => boolean;
  /** Asks the user about what is at stake: whether all of it may go. */
  let mayGo: () => Promise<boolean>;
  /** What a page that shows brings, once the app is ready: the copy, then the projects given. */
  let pageShows: () => void;
  const dropCopy = () => {
    if (!copyWaits) {
      recovery?.clear();
    }
  };
  // Each step puts the texts along a curve onto it, in the fonts that the app knows.
  history.layout = mainLayout;
  // Each step brings the points pinned on another object along to where it is now.
  history.relink = relinker(sharedSolver);
  const {
    app,
    BrowserWindow,
    ipcMain,
    net,
    protocol,
    session,
    systemPreferences,
    Menu,
    dialog,
    nativeTheme,
    screen,
    clipboard,
    ClipboardItem,
  } = electron;
  /** The project of the window, once the app is ready. */
  let project: Project | undefined;
  // The documents of the window, each in a tab, once the project is made.
  let tabs: Tabs | undefined;
  // The chat of the project, which the app keeps once it is ready.
  let chatHolder: ChatHolder | undefined;
  // Claude Code in one process that waits for the next message of the chat, once the
  // app is ready: it ends with the chat of its tab, with the window and with the app.
  let claude: ClaudeChat | null = null;

  app.enableSandbox();
  // V8 keeps what it compiled of the page's scripts between starts, as for a web page,
  // so that every start after the first reads the page faster.
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        codeCache: true,
      },
    },
  ]);

  // The texts of the window in the language of the moment, once the settings are read.
  let windowText: Text = textOf("en");
  // Atomm, xTool's community of projects, for the agent, with the user's own sign-in
  // there in a window of its own, which shows only Atomm and the accounts of its sign-in.
  const atomm = atommAccount(electron, () => windowText("atomm.signIn"));
  // The pages of the web that the agent of the chat reads, in a session of their own; a
  // test serves its pages at the address that the environment names.
  const web = webBrowser(electron, () => environment.PROMPTLINE_WEB_STAND_IN);
  /** The window of the drawing closed: the agent ends, and the app with it, but on macOS. */
  const lastClosed = () => {
    claude?.close();
    if (platform !== "darwin" || quitting) {
      app.quit();
    }
  };
  const openWindow = (): void => {
    // Maximized the first time, and afterwards as the user left the window.
    const placed: Placement = paths.window
      ? readPlacement(
          paths.window,
          screen.getAllDisplays().map((display) => display.workArea),
        )
      : { maximized: true };
    const window = new BrowserWindow({
      width: placed.bounds?.width ?? 1280,
      height: placed.bounds?.height ?? 800,
      ...(placed.bounds ? { x: placed.bounds.x, y: placed.bounds.y } : {}),
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      show: false,
      ...windowChrome(platform),
      webPreferences: {
        preload: paths.preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    ofDrawing.add(window);
    window.on("closed", () => {
      // The windows that are left, such as that of the sign-in at Atomm, go with it.
      ofDrawing.delete(window);
      if (appWindow() === null) {
        lastClosed();
      }
    });
    // It shows once its page is drawn, maximized or in its place, without a flash.
    window.once("ready-to-show", () => {
      if (placed.maximized) {
        window.maximize();
      }
      window.show();
    });
    // Minimised or hidden, the page still counts itself visible; it hears so from here,
    // so that the X1's live video stops while nobody sees it, and goes on once shown.
    const shown = (visible: boolean) => () =>
      window.webContents.send("window-shown", visible);
    window.on("minimize", shown(false));
    window.on("hide", shown(false));
    window.on("restore", shown(true));
    window.on("show", shown(true));
    // A right click on text: copy, cut and paste, where the page shows no menu of its own.
    window.webContents.on("context-menu", (_event, click) => {
      const items = textMenu(click, windowText);
      if (items.length > 0) {
        Menu.buildFromTemplate(items).popup({ window });
      }
    });
    // A page that went away is an error of the report, by the reason alone; one that
    // broke down, as when its process crashed or ran out of memory, loads again
    // (page-again.ts), and shows the drawing, the chat and the tabs again.
    const again = pageAgain();
    window.webContents.on("render-process-gone", (_event, details) => {
      const loads = !window.isDestroyed() && again(details.reason);
      problems.record(
        "window",
        `The page went away: ${details.reason}${loads ? "; it loads again" : ""}`,
      );
      if (loads) {
        window.webContents.reload();
      }
    });
    // F11 switches full screen on and off, on Windows and Linux as on macOS its menu.
    window.webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && input.key === "F11") {
        event.preventDefault();
        window.setFullScreen(!window.isFullScreen());
      }
    });
    // A window with changes that aren't saved, or with work that runs, asks first, and
    // closes once they are safe.
    leaving = discards;
    window.on("close", (event) => {
      // Its place, for the next start: full screen counts as maximized.
      if (paths.window) {
        writePlacement(paths.window, {
          bounds: window.getNormalBounds(),
          maximized: window.isMaximized() || window.isFullScreen(),
        });
      }
      if (leaving || !atStake()) {
        // Closed as the user wanted: no copy for after a crash.
        dropCopy();
        return;
      }
      event.preventDefault();
      void mayGo().then((may) => {
        if (!may) {
          quitting = false;
        } else if (!window.isDestroyed()) {
          leaving = true;
          dropCopy();
          window.close();
        }
      });
    });
    window.webContents.once("did-finish-load", () => pageShows());
    // Each time the page loads, as it does again after it went away.
    window.webContents.on("dom-ready", () => scaleWindow(window));
    window.on("resize", () => {
      if (uiScale > 100) {
        scaleWindow(window);
      }
    });
    void window.loadURL(START_URL);
  };

  // The projects that the system gives the app, as a double click on their files
  // does, which open each in a tab once the window can.
  const given = new GivenFiles();
  given.give(projectArgs(args, folder));
  /** Whether the app is ready and opened its window, which a project given shows. */
  let started = false;
  const showWindow = () => {
    if (!started) {
      return;
    }
    const window = appWindow();
    if (!window) {
      openWindow();
      return;
    }
    if (window.isMinimized()) {
      window.restore();
    }
    window.focus();
  };
  // macOS hands a file over by an event, also before the app is ready.
  app.on("open-file", (event, file) => {
    event.preventDefault();
    given.give([file]);
    showWindow();
  });
  // A second start, as a double click makes while the app runs, hands its command
  // line over and ends.
  app.on("second-instance", (_event, argv, workingDirectory) => {
    given.give(projectArgs(argv, workingDirectory));
    showWindow();
  });

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-navigate", (event, address) => {
      if (!isAppUrl(address) && !atomm.navigates(contents, address)) {
        event.preventDefault();
      }
    });
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
  });

  // On macOS an app stays open without a window, as its users expect, unless they quit
  // it: Electron gives a quit up as soon as a window asks before it closes.
  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("window-all-closed", () => lastClosed());

  void app.whenReady().then(() => {
    // Nothing but full screen, which the live picture of the sheet asks for.
    session.defaultSession.setPermissionRequestHandler(
      (_contents, permission, callback) =>
        callback(permission === "fullscreen"),
    );
    // TripoSR and ISNet, whose files the window's worker reads once they are checked;
    // the app's own files otherwise.
    let triposr: TriposrModel | undefined;
    let isnet: IsnetModel | undefined;
    let lines: LinesModel | undefined;
    let sam: SamModel | undefined;
    let languageData: TextModel | undefined;
    protocol.handle(SCHEME, (request) => {
      const relative = modelPathOf(request.url);
      const file =
        relative === null
          ? resolveAppFile(paths.renderer, request.url)
          : (triposr?.served(relative) ??
            isnet?.served(relative) ??
            lines?.served(relative) ??
            sam?.served(relative) ??
            languageData?.served(relative) ??
            null);
      return file
        ? net.fetch(pathToFileURL(file).toString())
        : new Response("Not found", { status: 404 });
    });
    // The settings of the user: from their file, applied, and changed by the page.
    let settings: Settings = paths.settings
      ? readSettings(paths.settings)
      : DEFAULT_SETTINGS;
    nativeTheme.themeSource = settings.theme;
    uiScale = settings.uiScale;
    // The language of the texts of the main process, as the settings or the system say.
    const localeOf = (chosen: Settings): Locale =>
      resolveLocale(chosen.language, app.getLocale());
    let locale = localeOf(settings);
    /** A new document as the settings make it: in their language, on the working area of their machine. */
    const startOf = (chosen: Settings): Document =>
      startDocument(localeOf(chosen), startMachineOf(chosen));
    /** A new document with a material of the library in the laser; as it is for none, or where no laser works. */
    const withStartMaterial = (
      document: Document,
      id: string | undefined,
      chosen: Settings = settings,
    ): Document => {
      const material = materials.list().find((each) => each.id === id);
      return material && startsWithLaser(document)
        ? applyAll(
            document,
            chooseMaterialEdit(
              document,
              material,
              localeOf(chosen),
              modulesOn(document.artboard, modulesOf(chosen)),
            ).operations,
          ).document
        : document;
    };
    // The welcome document, untouched, in the language of the window.
    if (
      history.revision === 0 &&
      JSON.stringify(history.document) === JSON.stringify(startDocument())
    ) {
      history.reset(startOf(settings));
    }
    const text: Text = (key, values) => textOf(locale)(key, values);
    windowText = text;
    /**
     * Writes a small file of the app's data. Where the disk takes none, as a full one,
     * the report of problems says so, and what the user did goes on without it.
     */
    const kept = (write: () => void) => {
      try {
        write();
      } catch (error) {
        problems.record("app", error);
      }
    };
    ipcMain.handle("settings", () => settings);
    ipcMain.handle("set-settings", (_event, changes: unknown) =>
      changeSettings(changes),
    );
    /** The settings with the changes that pass their checks, kept and sent to each window. */
    function changeSettings(changes: unknown) {
      const checked = checkSettings(settings, changes);
      const { material } = history.document;
      const before = withStartMaterial(startOf(settings), material?.id);
      settings = checked.settings;
      uiScale = settings.uiScale;
      nativeTheme.themeSource = settings.theme;
      // The welcome document, still untouched, takes a new language or machine too.
      const after = withStartMaterial(startOf(settings), material?.id);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        project?.translate(before, after);
        changed(history.document);
      }
      // A new language renames the menus and the title at once.
      if (localeOf(settings) !== locale) {
        locale = localeOf(settings);
        setMenuBar();
        changed(history.document);
      }
      const file = paths.settings;
      if (file) {
        kept(() => writeSettings(file, settings));
      }
      for (const window of appWindows()) {
        scaleWindow(window);
        window.webContents.send("settings-changed", settings);
      }
      return checked;
    }
    // The page draws the document as the history has it now.
    ipcMain.handle("document", () => history.document);
    // Each window gets the document whole once, then what each step changed in it, and
    // whole again where its page asks, as after it loaded again.
    const feed = new DocumentFeed();
    // The chat of each tab that each window got, so that a tab shown again sends only
    // the entries that came since.
    const chatFeed = new ChatFeed();
    const about = () => ({ tab: tabs?.active, revision: history.revision });
    ipcMain.handle("document-whole", (event) =>
      feed.whole(event.sender, history.document, about()),
    );
    // Each window draws the document again after each step, and shows the title of
    // the project.
    let recent = paths.recent ? readRecent(paths.recent) : [];
    // The nesting, beside the main process, and the drawing as the way that it tries
    // now lays it, which each window and the phone show until its step comes.
    const nestWorker = paths.nestWorker;
    const nesting = new Nesting(
      nestWorker ? () => threadOf(nestWorker) : () => inProcessThread(),
    );
    let looking: Document | null = null;
    const showLook = (look: NestLook | null) => {
      looking = look?.document ?? null;
      for (const window of appWindows()) {
        // What the look changes in the document that the window has, as a step sends
        // it: a try moves a few parts, not the pictures of the drawing.
        if (!look) {
          window.webContents.send("nest-progress", null);
          continue;
        }
        const { document, ...said } = look;
        window.webContents.send("nest-progress", {
          ...said,
          ...feed.shown(window.webContents, document, about()),
        });
      }
    };
    // Where the steps of each answer stand, for the rows of the chat of each window:
    // sent where it changed since the windows heard it last.
    let turnsShown = "{}";
    const showTurns = () => {
      const turns = history.turns();
      const shown = JSON.stringify(turns);
      if (shown !== turnsShown) {
        turnsShown = shown;
        for (const window of appWindows()) {
          window.webContents.send("turns-changed", turns);
        }
      }
    };
    // Tells the pages of the phones that the chat or the drawing changed, once their
    // server is made: they get it a moment later, not at their next look.
    let phones: PhoneControl | null = null;
    // The photo of the bed that the drawing of the tab shown had, by when it was taken.
    let photoSeen: { tab?: number | undefined; taken?: string | undefined } =
      {};
    // The title of the project and the tabs, each with whether it has changes; on macOS
    // the window marks its changes and its file too.
    const showTitles = () => {
      for (const window of appWindows()) {
        window.webContents.send("project-changed", project?.title);
        window.webContents.send("tabs-changed", tabs?.list());
        if (platform === "darwin" && project) {
          window.setDocumentEdited(project.dirty);
          window.setRepresentedFilename(project.file ?? "");
        }
      }
    };
    /** The file of the project whose earlier versions the menu bar of macOS has; undefined once there are more. */
    let barOf: string | null | undefined = null;
    const changed = (document: Document) => {
      // A step of the drawing ends the nesting of the drawing before it.
      if (nesting.drawing && nesting.drawing !== document) {
        nesting.cancel();
      }
      // A photo or a scan new to the drawing shows itself, where the toggle hid the
      // last: one that a step took, or that undo brought back; another tab and a
      // project opened, which has no steps yet, only look.
      const tab = tabs?.active;
      if (
        tab === photoSeen.tab &&
        (history.canUndo || history.canRedo) &&
        !settings.bedPhotoShown &&
        newPhoto(photoSeen.taken, document.bed)
      ) {
        changeSettings({ bedPhotoShown: true });
      }
      photoSeen = { tab, taken: document.bed?.photo?.taken };
      for (const window of appWindows()) {
        window.webContents.send(
          "document-changed",
          feed.message(window.webContents, document, about()),
        );
      }
      showTitles();
      // The rows of the answers after the drawing, which the page waits for first: a
      // message before it would hold it back behind the answer to the page's step.
      showTurns();
      phones?.update();
      // The menu bar of macOS has the earlier versions of the project shown, which a save adds to.
      if (platform === "darwin" && project && project.file !== barOf) {
        barOf = project.file;
        setMenuBar();
      }
      // A project opened or saved goes to the top of Open Recent.
      if (project?.file && project.file !== recent[0]) {
        remember(withRecent(recent, project.file, platform));
      }
    };
    // The updates of an installed app, which the window shows and the user starts.
    const updates = appUpdates(
      electron.autoUpdater,
      app.isPackaged,
      (state) => {
        // An update that didn't install leaves the window as it was, which asks again.
        if (state.state === "error") {
          leaving = discards;
        }
        for (const window of appWindows()) {
          window.webContents.send("update-changed", state);
        }
      },
    );
    ipcMain.handle("update-state", () => updates.state());
    ipcMain.handle("update-check", () => updates.check());
    ipcMain.handle("update-download", () => updates.download());
    // The installer of an update ends every process of the app, so what isn't saved is
    // asked about before it starts.
    ipcMain.handle("update-install", async () => {
      if (updates.state().state === "ready" && (await mayGo())) {
        leaving = true;
        updates.install();
      }
    });
    ipcMain.handle("update-page", () => electron.shell.openExternal(RELEASES));
    // An error of the page, kept with those of the app; the report of them, which
    // the page shows before the user copies it; and the page of a new issue, which
    // opens empty, as the user pastes the report there.
    ipcMain.handle("report-problem", (_event, problem: unknown) => {
      const { message, stack } = (problem ?? {}) as {
        message?: unknown;
        stack?: unknown;
      };
      if (typeof message !== "string") {
        return false;
      }
      problems.record("page", {
        message,
        ...(typeof stack === "string" ? { stack } : {}),
      });
      return true;
    });
    ipcMain.handle("problem-report", () =>
      problemReport(
        {
          version: app.getVersion(),
          platform,
          arch: process.arch,
          electron: process.versions.electron ?? "–",
          locale: localeOf(settings),
        },
        problems.list(),
      ),
    );
    ipcMain.handle("open-issue", () => electron.shell.openExternal(ISSUES));
    // A link of an answer in the browser of the system, of the public web alone.
    ipcMain.handle("open-link", async (_event, address: unknown) => {
      const link = webLink(address);
      if (link) {
        await electron.shell.openExternal(link.address);
      }
      return link !== null;
    });
    // The plates of an order, each a document that the page laid out: each is built
    // again as a file is, saved as a project of xTool Studio in a folder that the user
    // chooses, and the folder shown. How many files, or null.
    // The plate that the window shows, which xTool Studio opens.
    ipcMain.handle("plate", (_event, at: unknown) => {
      if (typeof at === "number") {
        opened.plate = at;
      }
      return opened.plate;
    });
    ipcMain.handle("order-files", async (_event, plates: unknown) => {
      if (
        !Array.isArray(plates) ||
        plates.length === 0 ||
        plates.length > MAX_PLATES
      ) {
        return null;
      }
      // A plate that isn't a document is a fault of the page, which its report keeps.
      const documents = plates.map((plate) => documentFrom(plate));
      const files = await opened.savePlates(documents);
      if (!files) {
        return null;
      }
      electron.shell.showItemInFolder(files[0] as string);
      return files.length;
    });
    // The menu looks at once, and opens the sheet of the update to say what it found.
    const checkUpdates = () => {
      for (const window of appWindows()) {
        window.webContents.send("update-open");
      }
      void updates.check();
    };
    // The chat's agent gets a token of its own, which no other client knows.
    const clients = mcpClients(environment);
    const chatToken = randomUUID();
    clients.set(chatToken, "Claude Code");
    // Codex, when it is the agent of the chat, has a token of its own.
    const codexToken = randomUUID();
    clients.set(codexToken, "Codex");
    // The clients that the user allows in the settings, each with a token of its own.
    const allowed = new AllowedClients(paths.mcpClients ?? null);
    // The fonts of the system, for the page and for the chat: their names kept between
    // the starts of the app, and only the files that came or changed read at an ask.
    const fonts = fontLibrary(
      () => fontFolders(platform, environment, homedir()),
      paths.fontCache ?? null,
    );
    // The window that answers what only it computes.
    const pageWindow = appWindow;
    // The document of each request goes to the window as a patch on the last one of the
    // tab that the window got, not whole with all its pictures: 29 MB at M for each
    // picture of the agent.
    const carry = (document: Document) =>
      feed.carried(pageWindow()?.webContents, document, tabs?.active);
    // The picture of the artboard that the window draws, for the chat and the export,
    // sent with no more of the photo of the bed than it shows.
    const askPicture = trimmedPictures(
      pagePicture(ipcMain, pageWindow, PICTURE_TIMEOUT, carry),
      photoTrimmer(electron.nativeImage),
    );
    // The geometry that only the window computes, for the chat and for the export.
    const askGeometry = pageGeometry(
      ipcMain,
      pageWindow,
      GEOMETRY_TIMEOUT,
      GEOMETRY_LONGEST,
      SHARPEN_TIMEOUT,
      carry,
    );
    // A WebP that comes in as the PNG or the JPEG that the window makes of it, as the
    // document keeps those and nativeImage reads no WebP.
    const convertWebp = pageWebp(ipcMain, pageWindow);
    // The guides, the pictures of the tools, the exports, the views and the new pictures
    // in the app's data, where they stay after a start; those of temporary folders of
    // before are copied there when named.
    const folders = chatFolders(paths.chatFiles);
    // The files sent with the chat, which the tools of files, such as import_svg and read_svg, alone may read.
    const attached = attachedFiles(undefined, folders.toolPictures, folders);
    const webTrail = new WebTrail();
    // A guide of the chat with what it is made of beside its PDF: its guide.json and the
    // pictures that it names by their keys. Only a guide that the chat offered is read,
    // in the folder where the app keeps it, and from its files on disk, so a chat that
    // comes back, as after a start of the app, has its guides to edit and to show step by
    // step while their folder is there.
    const keptGuideOf = (file: string) => {
      const now = folders.relocated(file);
      return folders.isKept(now)
        ? readKeptGuide(now, (beside) => new Uint8Array(readFileSync(beside)))
        : null;
    };
    /**
     * A file that the chat offers the user on a card with Download, which only the
     * card may read: logged with the chat, and shown in each window; its file. A guide
     * that keeps what it is made of beside it is marked so.
     */
    const offered = (
      kept: { readonly file: string; readonly size: number },
      name: string,
      guide = false,
      drawing = history.drawing,
    ) => {
      attached.add(kept.file);
      const event = {
        type: "download",
        file: kept.file,
        name,
        size: kept.size,
        made: Date.now(),
        ...(guide ? { guide: true as const } : {}),
      } as const;
      intoChat(drawing, (chat) => logged(chat, event), event);
      return kept.file;
    };
    /** A file that the agent or a command made, on a card of the chat as the guide is. */
    const offerFile = async (
      bytes: Uint8Array,
      name: string,
      drawing = history.drawing,
    ) =>
      offered(
        keptDownload(bytes, name, folders.exports()),
        name,
        false,
        drawing,
      );
    // The product pictures and animations that the window draws, for render_product
    // and the command of the 3D view, a GIF made in the thread of the long work.
    const product = pageProduct(ipcMain, pageWindow, work);
    // The pictures of the chat for the phone, small as the codec of Electron makes them.
    const shrink = shrinker(electron.nativeImage);
    const shownPictures = new ChatPictures(attached.read, (bytes) =>
      shrink(bytes),
    );
    // The processes of Codex that run, for a message or for pictures.
    const processes = new RunningProcesses();
    // The pictures that Codex makes for the chat, through the user's ChatGPT.
    const pictureHost: PictureHost = {
      program: namedFirst(
        environment,
        existsSync,
        keptProgram(
          () =>
            codexProgram(
              platform,
              environment,
              existsSync,
              windowsCodexPackage,
              () => agents?.programFile?.("codex") ?? null,
            ),
          existsSync,
        ),
      ),
      spawn: agents
        ? (args, program) => processes.kept(agents.spawn(args, program))
        : undefined,
      // Asked anew for each job, as the end-to-end test sets it while the app runs.
      get home() {
        return codexHome(environment);
      },
      attached,
      convert: convertWebp,
      work,
      // Each request in a folder of the app's data, as the user chooses of its
      // pictures and places them later, after a start too.
      folder: folders.pictures,
      // The new pictures go into the chat, which keeps each by its file, its key and a
      // small preview, for the slideshow of each window and of the phone.
      show: (pictures, job) => {
        const shown = pictures.map(({ path: file }) => {
          const bytes = attached.read(file);
          const small = shrink(bytes, SLIDE_PIXELS);
          return {
            path: file,
            // By its bytes, so that a choice by the key names this picture alone.
            key: fileKey(bytes),
            ...(small
              ? {
                  thumb: `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`,
                }
              : {}),
          };
        });
        // The pictures of a job join its slideshow, which grows as each comes, in the
        // chat that asked for them, also where the user is in another tab by now.
        intoChat(
          drawingOf(job),
          (chat) =>
            job
              ? withJobPictures(chat, job, shown)
              : logged(chat, { type: "pictures", pictures: shown }),
          {
            type: "pictures",
            ...(job ? { job } : {}),
            pictures: shown.map((picture, at) => ({
              ...picture,
              url: pictures[at]?.url,
            })),
          },
        );
      },
    };
    /**
     * An entry for the chat of a drawing: shown in each window where it is the one open,
     * else put into the chat of its tab, which shows it once it is chosen again. Where
     * its tab is gone for good, into the chat that shows, so that no picture is lost.
     */
    const intoChat = (
      drawing: object,
      change: (chat: ChatLog) => ChatLog,
      event: unknown,
    ) => {
      if (drawing !== history.drawing && tabs?.changeChat(drawing, change)) {
        showTitles();
        return;
      }
      const dirty = tabs?.dirty;
      chatLog = change(chatLog);
      if (tabs?.dirty !== dirty) {
        showTitles();
      }
      for (const window of appWindows()) {
        window.webContents.send("chat-event", event);
      }
    };
    // Work that ends after the user went on to another tab goes on in its own drawing.
    const ownDrawing = new OwnDrawing(history, () => showDepth(null));
    // The drawing that each job of pictures was started for.
    const jobDrawings = new Map<string, object>();
    // The drawing of a job that starts a while after it was asked for, as it starts.
    let startsFor: object | null = null;
    const drawingOf = (job: string | undefined) =>
      (job === undefined ? undefined : jobDrawings.get(job)) ??
      startsFor ??
      history.drawing;
    // A word of the app between the messages, which the chat keeps, on the phone too.
    const noteInChat = (said: string, drawing = history.drawing) => {
      const note = { type: "note" as const, text: said };
      intoChat(drawing, (chat) => logged(chat, note), note);
    };
    // What the pictures of the user's own keys cost each month, against the budget.
    const pictureSpend = new PictureSpend(paths.pictureSpend ?? null);
    // OpenRouter, or the server that the environment names in its place, as a test does.
    const openRouterServer =
      environment.PROMPTLINE_OPENROUTER_URL?.replace(/\/+$/, "") || OPENROUTER;
    // The sign-in at OpenRouter that waits for the browser, if any.
    let signingIn: AbortController | null = null;
    // The pictures that are made in the background, which each window shows as they run,
    // in the chat that asked for them; a job cancelled says so there, on the phone too.
    const pictureJobs = new PictureJobs(
      (event) => {
        const drawing = drawingOf(event.id);
        jobDrawings.set(event.id, drawing);
        if (drawing === history.drawing) {
          for (const window of appWindows()) {
            window.webContents.send("chat-event", event);
          }
        }
        if (event.state === "cancelled") {
          noteInChat(
            event.count > 0
              ? text("chat.pictureJobCancelledKept", { count: event.count })
              : text("chat.pictureJobCancelled"),
            drawing,
          );
        }
      },
      undefined,
      undefined,
      // While a job runs, the chat shows what it will cost with the model chosen now.
      (count) => estimateOf(settings.pictureModel, count),
      (job, run) => ownDrawing.when(drawingOf(job), run),
      // A picture that can't be placed stays in the chat, and the report says why.
      problems.record.bind(problems, "app"),
    );
    /** The jobs of pictures that run for the drawing that is open now. */
    const jobsHere = () =>
      pictureJobs
        .running()
        .filter((job) => jobDrawings.get(job.id) === history.drawing);
    // A job of pictures cancelled in the window: its runs of Codex end, its requests stop.
    ipcMain.handle("picture-cancel", (_event, job: unknown) =>
      typeof job === "string" ? pictureJobs.cancel(job) : false,
    );
    // The first picture that the user chooses of the chat becomes the style reference of
    // the project, as one step of the user, which later pictures take as their style.
    const styleSmall = (bytes: Uint8Array) => shrink(bytes, STYLE_PIXELS);
    const keepStyle = (file: string) => {
      let bytes: Uint8Array;
      try {
        bytes = attached.read(file);
      } catch {
        return;
      }
      const first = firstStyleStep(
        history.document,
        styleReferenceOf(bytes, styleSmall, attached.origin(file)?.prompt),
      );
      if (first) {
        changed(
          history.commit({
            label: first.label,
            author: { kind: "user" },
            operations: first.operations,
          }),
        );
      }
    };
    // The style reference changed under the chat, in the window or on the phone: on or
    // off for new pictures, taken away, or another picture of the chat made it.
    const changeStyle = (raw: unknown): boolean => {
      const asked = (raw ?? {}) as {
        use?: unknown;
        remove?: unknown;
        file?: unknown;
      };
      const reference = history.document.styleReference;
      let label: string;
      let next: StyleReference | null;
      if (typeof asked.file === "string") {
        let bytes: Uint8Array;
        try {
          bytes = attached.read(asked.file);
        } catch {
          return false;
        }
        next = styleReferenceOf(
          bytes,
          styleSmall,
          attached.origin(asked.file)?.prompt,
        );
        if (!next) {
          return false;
        }
        label = "Keep the style of the project";
      } else if (asked.remove === true && reference) {
        next = null;
        label = "Remove the style of the project";
      } else if (typeof asked.use === "boolean" && reference) {
        const { off: _off, ...on } = reference;
        next = asked.use ? on : { ...on, off: true };
        label = asked.use
          ? "Turn the style of the project on"
          : "Turn the style of the project off";
      } else {
        return false;
      }
      changed(
        history.commit({
          label,
          author: { kind: "user" },
          operations: [{ type: "set-style-reference", reference: next }],
        }),
      );
      return true;
    };
    ipcMain.handle("style-reference", (_event, raw: unknown) =>
      changeStyle(raw),
    );
    // One region of a picture of the chat remade, in the window or on the phone: a job
    // of the picture model, whose new pictures keep the rest exactly.
    const changeRegion = async (raw: unknown) => {
      const { drawing } = history;
      const ask = regionAskOf(raw);
      return ask
        ? startRegionEdit(
            {
              read: attached.read,
              generate,
              work,
              // For the chat that asked, though its mask is read first and the user may
              // be in another tab by then.
              start: (count, make, hooks) => {
                startsFor = drawing;
                try {
                  return pictureJobs.start(count, make, hooks);
                } finally {
                  startsFor = null;
                }
              },
            },
            ask,
          )
        : { problem: "mask" as const };
    };
    ipcMain.handle("region-edit", (_event, raw: unknown) => changeRegion(raw));
    // The user's templates, for the sheet of the library and the agents alike.
    const templates = new TemplateLibrary(paths.templates ?? null);
    // New pictures from the picture model that the user chose, none where it is off;
    // the file of a test in its place, so that no test asks a real one.
    // With a key of the user's own, a job waits for the next month once the month
    // reaches the budget, and what it cost counts towards the month and shows in the chat.
    const generate = async (
      prompt: string,
      count: number,
      from: readonly string[],
      framed?: Framed,
      options: PictureOptions = {},
    ): Promise<Made> => {
      // The chat that asked hears what they cost, wherever the user is by then.
      const drawing = drawingOf(options.run?.id);
      const standIn = environment.PROMPTLINE_PICTURE_STAND_IN;
      const request = pictureRequest(prompt, count, from, framed, options);
      const model = settings.pictureModel;
      if (model === "off") {
        return { why: text("pictures.off") };
      }
      const over = overBudget(
        model,
        count,
        pictureSpend.month(),
        settings.pictureBudget,
      );
      if (over) {
        return {
          why: text("pictures.budget", {
            spent: formatDollars(text, over.spent),
            budget: formatDollars(text, over.budget),
          }),
        };
      }
      const fetcher = (url: string, init: RequestInit) => net.fetch(url, init);
      const made = standIn
        ? await standInPictures(pictureHost, standIn, request, options.run)
        : model === "openai"
          ? await keyPictures(
              pictureHost,
              keys.get("openai"),
              fetcher,
              request,
              options.run,
            )
          : model === "nano-banana-3" || model === "nano-banana-pro"
            ? await googleKeyPictures(
                pictureHost,
                keys.get("google"),
                fetcher,
                model,
                request,
                options.run,
              )
            : model === "openrouter-nano-banana-3" ||
                model === "openrouter-nano-banana-pro" ||
                model === "openrouter-gpt-image"
              ? await openRouterKeyPictures(
                  pictureHost,
                  keys.get("openrouter"),
                  fetcher,
                  model,
                  request,
                  options.run,
                  openRouterServer,
                )
              : await chatPictures(pictureHost, request, options.run);
      // Some of the pictures came: the slideshow shows those, and this says why no more.
      if ("files" in made && made.missing) {
        const { count, why } = made.missing;
        noteInChat(
          text("chat.picturesMissing", { count, why: pictureWhy(why, text) }),
          drawing,
        );
      }
      if (made.cost !== undefined) {
        pictureSpend.add(made.cost);
        const spent = pictureSpend.month();
        const cost = formatDollars(text, made.cost);
        noteInChat(
          settings.pictureBudget === null
            ? text("chat.pictureCost", {
                cost,
                spent: formatDollars(text, spent),
              })
            : text("chat.pictureCostBudget", {
                cost,
                spent: formatDollars(text, spent),
                budget: formatDollars(text, settings.pictureBudget),
              }),
          drawing,
        );
        // What is left of the credit of OpenRouter after its pictures, where it tells it.
        const key = keys.get("openrouter");
        if (PICTURE_CATALOG[model].provider === "openrouter" && key) {
          void openRouterCredit(fetcher, key, openRouterServer).then(
            (credit) => {
              if (credit && "left" in credit) {
                noteInChat(
                  text("chat.pictureCredit", {
                    left: formatDollars(text, credit.left),
                  }),
                  drawing,
                );
              }
            },
          );
        }
      }
      return made;
    };
    // The model of depth maps, downloaded at the first one; each window shows how a
    // depth map comes along, above its canvas.
    const modelFolder = paths.models;
    const depthModel = modelFolder
      ? new DepthModel(
          modelFolder,
          (url) => net.fetch(url),
          () => depthModelSpec(environment),
        )
      : undefined;
    const showDepth = (look: DepthLook | null) => {
      for (const window of appWindows()) {
        window.webContents.send("depth-progress", look);
      }
    };
    // The live video on the phones: remuxed once for all of them, while one watches; the
    // window's worker makes still pictures where a phone plays no video.
    const phoneLive = live
      ? new PhoneLive(live.live, live.clock, (on) => {
          const window = appWindow();
          window?.webContents.send("live-frames", on);
        })
      : null;
    // The live video of the X1's cameras: each window hears how it stands, and the chat
    // switches the live view of the window of the drawing on and off.
    const liveView =
      live && phoneLive
        ? liveHandlers(
            ipcMain,
            live.live,
            live.channel,
            history,
            (status) => {
              for (const window of appWindows()) {
                window.webContents.send("laser-live-state", status);
              }
            },
            (request) => {
              const window = appWindow();
              window?.webContents.send("live-view", {
                camera: request.camera,
                on: request.on,
              });
              return window !== null;
            },
            live.clock,
            // The still pictures of the window's worker, for a phone that plays no video.
            (jpeg) => phoneLive.frame(jpeg),
          )
        : null;
    // How often the chat asked the phones to show the live view, and for what.
    let phoneAsked: PhoneLiveAsk = { n: 0, on: false, camera: "far" };
    const depthHost = {
      history,
      geometry: ownDrawing.own(askGeometry),
      depthModel: depthModel && {
        bytes: ownDrawing.own(
          (progress: (received: number, total: number) => void) =>
            depthModel.bytes(progress),
        ),
      },
      generate,
      pictureJobs,
      attachment: attached.read,
      pictureModel: () => settings.pictureModel,
      showDepth,
    };
    // A depth map of the window's button, as one step of the user: its id, or the job
    // of the picture model that draws it; null where none came, as the window shows.
    ipcMain.handle("depth-map", async (_event, request: unknown) => {
      const { id, method, invert } = (request ?? {}) as Record<string, unknown>;
      if (typeof id !== "string" || !(id in history.document.objects)) {
        return null;
      }
      try {
        return await makeDepthMap(
          depthHost,
          {
            id,
            method: DEPTH_METHODS.includes(method as DepthMethod)
              ? (method as DepthMethod)
              : "local",
            invert: invert === true ? true : undefined,
          },
          (label, operations) =>
            changed(
              history.commit({ label, author: { kind: "user" }, operations }),
            ),
        );
      } catch {
        return null;
      }
    });
    // The model that makes pictures sharp, downloaded at the first one, which the
    // window runs in a worker of its own, for upscale_picture and the keeper of 500 PPI.
    const upscaleModel = modelFolder
      ? new DepthModel(
          modelFolder,
          (url) => net.fetch(url),
          () => upscaleModelSpec(environment),
          diskFiles,
          UPSCALE_WORDS,
        )
      : undefined;
    // Generated pictures kept at 500 pixels per inch of their size: made again from the
    // picture that they came as after each step that changes it, in the background.
    const ppi = ppiKeeper({
      history,
      geometry: askGeometry,
      upscaleModel,
      lines: ({ artboard }) =>
        machineOf(artboard, settings.machines)?.linesPerMm,
      showDepth,
      changed,
    });
    // What the masks of the print passes cover, measured after each step that changes
    // them, for the ink of the price.
    const covers = coverKeeper({
      history,
      measure: coverMeasure(pictureDecoder(electron.nativeImage), work),
      changed,
    });
    history.committed = (step) => {
      ppi.committed(step);
      covers.committed();
    };
    // A picture brought to 500 pixels per inch by the button of the inspector, as one
    // step of the user: its pixels as they are now become what it is made from.
    ipcMain.handle("picture-ppi", (_event, id: unknown) => {
      const edit =
        typeof id === "string" ? keepAtPpiEdit(history.document, id) : null;
      if (!edit) {
        return false;
      }
      changed(
        history.commit({
          label: edit.label,
          author: { kind: "user" },
          operations: edit.operations,
        }),
      );
      return true;
    });
    // TripoSR, which makes models of 3D of pictures here on the computer, downloaded at
    // the first one into the folder of models; the window's worker reads its files from
    // app://bundle/models/ once they are checked.
    triposr = modelFolder
      ? new TriposrModel(
          modelFolder,
          (url) => net.fetch(url),
          () => triposrSpec(environment),
        )
      : undefined;
    // ISNet, which cuts the subject out of a photo before TripoSR sees it, downloaded
    // at the first picture whose background isn't clear, the same way.
    isnet = modelFolder
      ? new IsnetModel(
          modelFolder,
          (url) => net.fetch(url),
          () => isnetSpec(environment),
        )
      : undefined;
    // The model of line drawings, which draws a picture as clean lines, downloaded at
    // the first line drawing, the same way.
    lines = modelFolder
      ? new LinesModel(
          modelFolder,
          (url) => net.fetch(url),
          () => linesSpec(environment),
        )
      : undefined;
    // SlimSAM, which cuts out the object at a point of a picture, downloaded at the
    // first object cut out, the same way.
    sam = modelFolder
      ? new SamModel(
          modelFolder,
          (url) => net.fetch(url),
          () => samSpec(environment),
        )
      : undefined;
    // The language data of Tesseract, which reads the text of a picture, downloaded at
    // the first text read, the same way.
    languageData = modelFolder
      ? new TextModel(
          modelFolder,
          (url) => net.fetch(url),
          () => textSpec(environment),
        )
      : undefined;
    // The window's text of a picture, which it says every few seconds that it reads.
    const askText = askPage<{ src: string }, ReadText>(
      ipcMain,
      pageWindow,
      "text",
      (answer) =>
        readTextOf(answer) ?? {
          unavailable: typeof answer === "string" ? answer : "it read no text",
        },
      TEXT_QUIET,
      TEXT_LONGEST,
    );
    const readText = async (src: string): Promise<ReadText> => {
      const answer = await askText({ src });
      if ("unavailable" in answer) {
        throw new DocumentError(answer.unavailable);
      }
      return answer;
    };
    // The window's model of a picture, a GLB, which it says every few seconds that it
    // makes, while the bar shows each stage.
    const askImage3d = askPage<{ src: string }, Uint8Array>(
      ipcMain,
      pageWindow,
      "image3d",
      (answer) =>
        answer instanceof Uint8Array
          ? answer
          : {
              unavailable:
                typeof answer === "string" ? answer : "it made no model",
            },
      IMAGE3D_QUIET,
      IMAGE3D_LONGEST,
    );
    ipcMain.on("image3d-progress", (_event, _id: unknown, sent: unknown) => {
      const stage = stageOf(sent);
      if (stage) {
        showDepth(model3dLook(stage));
      }
    });
    // TripoSR's files for the window's worker, downloaded where they aren't there, as
    // the bar shows; why not where they don't come.
    ipcMain.handle("image3d-model", async () => {
      if (!triposr) {
        return { why: "this app keeps no folder of models" };
      }
      try {
        await triposr.files((received, total) =>
          showDepth({
            kind: "model3d-download",
            model: "triposr",
            received,
            total,
          }),
        );
        return triposr.addresses();
      } catch (error) {
        showDepth({ kind: "model3d-failed", why: (error as Error).message });
        return { why: (error as Error).message };
      }
    });
    // ISNet's file for the window's worker, downloaded where it isn't there, as the bar
    // shows; why not where it doesn't come, which the page tells the agent, or it
    // clears a plain background as before.
    ipcMain.handle("image3d-cutter", async () => {
      if (!isnet) {
        return { why: "this app keeps no folder of models" };
      }
      try {
        await isnet.files((received, total) =>
          showDepth({
            kind: "model3d-download",
            model: "isnet",
            received,
            total,
          }),
        );
        return isnet.addresses();
      } catch (error) {
        return { why: (error as Error).message };
      }
    });
    // The file of the model of line drawings for the window's worker, downloaded where
    // it isn't there, as the bar shows; why not where it doesn't come.
    ipcMain.handle("lines-model", async () => {
      if (!lines) {
        return { why: "this app keeps no folder of models" };
      }
      try {
        await lines.files((received, total) =>
          showDepth({
            kind: "model3d-download",
            model: "lines",
            received,
            total,
          }),
        );
        return lines.addresses();
      } catch (error) {
        return { why: (error as Error).message };
      }
    });
    // The language data for Tesseract in the window, downloaded where they aren't there,
    // as the bar shows; why not where they don't come.
    ipcMain.handle("text-model", async () => {
      if (!languageData) {
        return { why: "this app keeps no folder of models" };
      }
      try {
        await languageData.files((received, total) =>
          showDepth({
            kind: "model3d-download",
            model: "text",
            received,
            total,
          }),
        );
        return languageData.addresses();
      } catch (error) {
        return { why: (error as Error).message };
      }
    });
    // SAM's files for the window's worker, downloaded where they aren't there, as the
    // bar shows; why not where they don't come.
    ipcMain.handle("sam-model", async () => {
      if (!sam) {
        return { why: "this app keeps no folder of models" };
      }
      try {
        await sam.files((received, total) =>
          showDepth({
            kind: "model3d-download",
            model: "sam",
            received,
            total,
          }),
        );
        return sam.addresses();
      } catch (error) {
        return { why: (error as Error).message };
      }
    });
    // Models of 3D of pictures, here by the window or online by fal.ai with the user's key.
    const image3dHost: Image3dHost = {
      window: (src) => askImage3d({ src }),
      falKey: () => keys.get("fal"),
      online: (key, picture) =>
        falModel(
          {
            fetch: (url, init) => net.fetch(url, init),
            wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
            now: Date.now,
            queue: falQueue(environment),
          },
          key,
          picture,
        ),
      // The picture goes no larger than TRELLIS sees it.
      shrink: (picture) => {
        const small = shrink(dataUrlBytes(picture), FAL_PIXELS);
        return small
          ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
          : picture;
      },
      showDepth,
    };
    const image3d = (src: string, method: Image3dMethod) =>
      image3dOf(image3dHost, src, method);
    // What runs here on the computer, without an agent: the button of the inspector, and
    // a clear request of the chat. Each takes the models of the window, as a tool does,
    // and what comes back once the user is in another tab waits for its own; once the
    // signal stopped it, nothing of it changes the drawing.
    const workHere = (signal?: AbortSignal): Workspace => ({
      history,
      client: "Promptline",
      changed,
      geometry: ownDrawing.own(askGeometry, signal),
      work: { run: ownDrawing.own(work.run.bind(work), signal) as Work["run"] },
      image3d: ownDrawing.own(image3d, signal),
      readText: ownDrawing.own(readText, signal),
      depthModel: depthHost.depthModel,
      showDepth,
      shownPlate: () => opened.plate,
    });
    // The lines of a picture written as texts in its place, by the menu, as one step of
    // the user: how many, or why not, which the bar says too.
    ipcMain.handle("read-text", async (_event, id: unknown) => {
      if (typeof id !== "string" || !(id in history.document.objects)) {
        return { why: "there is no such picture" };
      }
      try {
        const { readPictureText } = await import("./mcp/picture-tools.ts");
        const { texts, why } = await readPictureText(
          workHere(),
          { id, place: true },
          { kind: "user" },
        );
        return why ? { why } : { texts: (texts as string[]).length };
      } catch (error) {
        showDepth({ kind: "text-failed", why: (error as Error).message });
        return { why: (error as Error).message };
      }
    });
    // The model of a picture of a crystal, by the button of the inspector, as one step
    // of the user: its id, or null, as the bar says why.
    ipcMain.handle("picture-model3d", async (_event, request: unknown) => {
      const { id, method } = (request ?? {}) as Record<string, unknown>;
      if (typeof id !== "string" || !(id in history.document.objects)) {
        return null;
      }
      const workspace = workHere();
      try {
        // Only now, as the tools bring zod, which the window would wait for at each start.
        const { putModel } = await import("./mcp/crystal-tools.ts");
        const made = await putModel(
          workspace,
          { picture: id, method: method === "online" ? "online" : "local" },
          { kind: "user" },
        );
        return made.id;
      } catch (error) {
        // The bar says why, as it does for a model that the window or fal.ai made none of.
        showDepth({ kind: "model3d-failed", why: (error as Error).message });
        return null;
      }
    });
    // The bytes of that model for the worker; null where it isn't there.
    ipcMain.handle("upscale-model", async () => {
      try {
        return (await upscaleModel?.bytes()) ?? null;
      } catch {
        return null;
      }
    });
    // The bytes of the model for the worker of the window, which estimates the depth;
    // null where it isn't there and doesn't download.
    ipcMain.handle("depth-model", async () => {
      try {
        return (await depthModel?.bytes()) ?? null;
      } catch {
        return null;
      }
    });
    // The guided test of the user's devices: its results beside the settings, its
    // drawings in tabs of their own, and where it stands, for the window, the phones
    // and the chat. The window runs each step by its own calls, with their questions.
    const deviceTests = new DeviceTests({
      folder: paths.deviceTests ?? null,
      app: app.getVersion(),
      locale: () => locale,
      devices: {
        ...(laser ? { x1: searched(laser) } : {}),
        ...(cutter ? { c1: searched(cutter) } : {}),
        ...(printer ? { o1: searched(printer) } : {}),
      },
      document: () => history.document,
      tabs: () => {
        const { active, tabs: open } = tabbed.list();
        return { active, ids: open.map(({ id }) => id) };
      },
      selectTab: (id) => tabbed.select(id),
      putAway: (id) => tabbed.putAway(id),
      openDrawing: (made, name) =>
        tabbed.open(() =>
          opened.openMade(
            made,
            name,
            // Their files for xTool Studio beside the results, not where the user is asked.
            paths.deviceTests && path.join(paths.deviceTests, "xtool"),
          ),
        ),
      // The tools that draw them load with the MCP server, not before the window opens.
      draw: async (design, language) =>
        (await import("./device-test-designs.ts")).testDesignDocument(
          design,
          language,
          opened.decodePicture,
        ),
      changed: (state) => {
        for (const window of appWindows()) {
          window.webContents.send("device-tests-changed", state);
        }
        phones?.update();
      },
    });
    deviceTestHandlers(
      ipcMain,
      deviceTests,
      (report) => void copyText(clipboard, report),
      dialog,
      () => locale,
    );
    // How the steps of a project made on several devices open in xTool Studio, each
    // alone and marked opened, and the parts of the test of the offset between the
    // devices, for the window and the chat alike; Promptline starts no job.
    // docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
    const stepHost = (): StepHost => ({
      history,
      openStep: (key, offsets, title) =>
        opened.openStepInXtool(key, offsets, title),
      offsets: () => settings.deviceOffsets,
      text,
      commit: (edit) =>
        changed(
          history.commit({
            label: edit.label,
            author: { kind: "user" },
            operations: edit.operations,
          }),
        ),
    });
    const offsetTest = (pair: OffsetPair, part: OffsetPart) =>
      openOffsetTest(
        folders.exports(),
        pair,
        part,
        settings.deviceOffsets,
        text,
        modulesOf(settings),
        (file) =>
          openInXtool(
            file,
            platform,
            environment,
            existsSync,
            launchDetached,
            text,
          ),
      );
    /**
     * Whether a step of the drawing opens now: where its material goes through a step
     * before it that isn't done, the user is asked first, as the X1 cuts out what the O1
     * printed only once it is printed. Never where another drawing shows by the answer,
     * whose steps have the same keys.
     */
    const opensNow = async (key: string): Promise<boolean> => {
      const { drawing } = history;
      const question = waitQuestion(history.document, key, text);
      return (
        (question === null || (await dialogs.stepFirst(question))) &&
        drawing === history.drawing
      );
    };
    ipcMain.handle("workflow", (_event, raw: unknown) => {
      const ask = (raw ?? {}) as Record<string, unknown>;
      const { key } = ask;
      if (ask.type === "open-step" && typeof key === "string") {
        return (async () => {
          if (!(await opensNow(key))) {
            return null;
          }
          const went = await openStep(stepHost(), key);
          // The alignment marks that the O1's step got, which the chat of the window says.
          if (went?.marks) {
            noteInChat(marksNoteText(went.marks, locale));
          }
          return went;
        })();
      }
      if (
        ask.type === "offset-test" &&
        (OFFSET_PAIRS as readonly unknown[]).includes(ask.pair) &&
        (ask.part === "print" || ask.part === "cut")
      ) {
        return offsetTest(ask.pair as OffsetPair, ask.part);
      }
      return null;
    });
    // What papercraft takes from the app: SolidCraft's bodies, the 3D view and the
    // pictures that only Electron reads, for the chat and the window alike.
    const papercraft = paperParts({
      solid,
      codec: electron.nativeImage,
      history,
      materials,
    });
    // A server that can't start leaves the app running, and the chat says why.
    const served = mcp({
      history,
      clients,
      allowed,
      changed,
      // Each change of run_tools shows on the canvas a moment before the next.
      drawn: livePause,
      geometry: askGeometry,
      picture: askPicture,
      // A preview goes to the agent as a smaller JPEG where one is.
      compact: compacter(electron.nativeImage),
      // The view of the window, which the agent reads and sets as the user's clicks do.
      view: pageView(ipcMain, pageWindow),
      // The raster methods side by side, which the window's sheet Compare shows too.
      compare: pageCompare(ipcMain, pageWindow, GEOMETRY_TIMEOUT, carry),
      attachment: attached.read,
      // Atomm's projects, whose downloads become files of the chat as the exports do.
      atomm: {
        ...atomm.host,
        keepFile: (bytes, name) =>
          keptDownload(bytes, name, folders.exports()).file,
      },
      // The pages of the web, by the addresses that the agent was given.
      web: {
        on: () => settings.webAccess,
        browser: web,
        trail: webTrail,
        messages: () => userMessages(chatLog),
        // A WebP as the PNG or the JPEG that the window makes of it.
        keepFile: async (name, bytes) => {
          const [file] = await readableFiles(
            [{ name, data: bytes }],
            convertWebp,
          );
          const { data, name: kept } = file as Attachment;
          return keptDownload(data, kept, folders.exports()).file;
        },
      },
      // The user's words of an ask out of the ordinary, which an agent gives back.
      said: (words: string) => saidInChat(chatLog, words),
      origin: attached.origin,
      // Whether the user chose a picture of a slideshow, which alone the agent places.
      chosen: (file: string) =>
        chosenInChat(
          chatLog,
          (each) => path.resolve(each) === path.resolve(file),
        ),
      // The pictures that the tools show the agent, as files of the chat.
      keep: attached.keep,
      // The 3D pictures of render_3d, which the window draws with shadows.
      stills: pageStills(ipcMain, pageWindow),
      // The product pictures of render_product, a GIF made in the thread of the long work.
      product,
      icons: iconLibrary(path.join(paths.renderer, "icons.json")),
      templates,
      materials,
      // Each window and the phone show what a nesting tries, until its step comes.
      progress: showLook,
      nesting,
      papercraft,
      // No pictures where the chat says so.
      generate,
      pictureJobs,
      // The style reference of the project, small.
      styleSmall,
      // The style and the background that the user chose under the chat.
      pictureDefaults: () => ({
        style: settings.pictureStyle,
        clear: settings.pictureClear,
        module: settings.engraveModule,
      }),
      // The pictures of the chat, small, as the agent sees them.
      preview: (bytes) => shrink(bytes, AGENT_PIXELS),
      depthModel,
      pictureModel: depthHost.pictureModel,
      showDepth,
      upscaleModel,
      image3d,
      readText,
      ppi,
      fonts,
      rates: () => settings,
      quoteRates: () => settings,
      offerQuote: quoteInChat,
      machines: () => settings.machines,
      bedCell: () => settings.bedCell,
      // The user's own machines, kept in the settings as the inspector keeps them.
      keepMachines: (machines) => {
        changeSettings({ machines });
        return settings.machines;
      },
      // A project made on several devices: each step alone in xTool Studio, the
      // offsets between the devices in the settings, and the parts of their test.
      openStep: (key) => openStep(stepHost(), key),
      deviceOffsets: {
        get: () => settings.deviceOffsets,
        set: (offsets) => {
          changeSettings({ deviceOffsets: offsets });
        },
      },
      openOffsetTest: offsetTest,
      deviceTests: {
        results: () => deviceTests.state().results,
        photo: (id) => deviceTests.photo(id),
      },
      // What the canvas shows of the bed, as the toggles of the status bar, which the
      // chat turns too.
      bedView: {
        get: () => bedViewOf(settings),
        set: (changes) => {
          changeSettings(
            Object.fromEntries(
              Object.entries(changes).map(([part, shown]) => [
                BED_VIEW_SETTINGS[part as keyof typeof BED_VIEW_SETTINGS],
                shown,
              ]),
            ),
          );
          return bedViewOf(settings);
        },
      },
      // The modules of the X1 for each kind of work, which the chat chooses too.
      modules: {
        get: () => modulesOf(settings),
        set: (changes) => {
          changeSettings(
            Object.fromEntries(
              Object.entries(changes).map(([kind, module]) => [
                MODULE_SETTINGS[kind as keyof typeof MODULE_SETTINGS],
                module,
              ]),
            ),
          );
          return modulesOf(settings);
        },
      },
      // The design in 3D in SolidCraft's window, saved beside the project.
      ...(solid
        ? {
            solidcraft: {
              // Saved first, so that the model takes the name that the user gave it.
              build: async (document: Document) => {
                const file = designFile(await savedFirst());
                return solid.build(document, {
                  name: opened.name,
                  file,
                  library: materials.list(),
                });
              },
              readBack: (document: Document) =>
                solid.readBack(document, {
                  file: designFile(opened.file),
                  library: materials.list(),
                }),
              // What SolidCraft does now, which the chat's calls don't wait behind.
              busy: () => solid.busy(),
              idle: () => solid.idle(),
              // A view of the model in the chat of each window and of the phone: kept
              // as a file, by its key, with a small preview, as a slideshow's pictures.
              view: async (document: Document, ask: ViewAsk, title: string) => {
                const { drawing } = history;
                const design = designFile(await savedFirst());
                const shown = await solid.view(
                  document,
                  {
                    name: opened.name,
                    file: design,
                    library: materials.list(),
                  },
                  ask,
                );
                const { file, still } = keptView(shown.view, folders.views());
                attached.add(file);
                attached.add(still);
                const small = shrink(shown.view.still, SLIDE_PIXELS);
                const picture = {
                  path: file,
                  key: fileKey(shown.view.bytes),
                  ...(small
                    ? {
                        thumb: `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`,
                      }
                    : {}),
                };
                const type =
                  shown.view.kind === "picture" ? "image/jpeg" : "image/gif";
                // Into the chat of the drawing that it shows, wherever the user is by now.
                intoChat(
                  drawing,
                  (chat) =>
                    logged(chat, { type: "views", title, pictures: [picture] }),
                  {
                    type: "views",
                    title,
                    pictures: [
                      {
                        ...picture,
                        url: `data:${type};base64,${Buffer.from(shown.view.bytes).toString("base64")}`,
                      },
                    ],
                  },
                );
                return { ...shown, file, still };
              },
            },
          }
        : {}),
      // The drawing of a picture saved where the user chooses, as the selection is.
      saveSvg: (ids) => opened.export(ids),
      // A plate into xTool Studio, and a file for each, as the menu File does.
      openInXtool: (plate, ids, print) => opened.openInXtool(plate, ids, print),
      // The pixels of a picture for the masks of the print passes of the O1.
      decodePicture: (src) => opened.decodePicture(src),
      shownPlate: () => opened.plate,
      // The project saved as the menu File saves it, the dialog first where it asks.
      saveProject: async (as) => ({
        saved: await opened.run(as ? "save-as" : "save"),
        file: opened.file,
      }),
      // A plate that the agent shows, as the user's click on it does: each window
      // glides to it and marks it, and the phone follows by its extras.
      showPlate: (at) => {
        opened.plate = at;
        for (const window of appWindows()) {
          window.webContents.send("plate-shown", opened.plate);
        }
      },
      saveXtool: async () => {
        const files = await opened.saveXtool();
        if (files) {
          electron.shell.showItemInFolder(files[0] as string);
        }
        return files ? files.length : null;
      },
      // The crystal in 3D in each window, which the user turns, from a view.
      showCrystal: (view) => {
        for (const window of appWindows()) {
          window.webContents.send("crystal-shown", view);
        }
      },
      // The 3D model in the chat of each window and of the phone, which the user turns.
      offerModel: (title) => {
        const event = { type: "model", title } as const;
        intoChat(history.drawing, (chat) => logged(chat, event), event);
      },
      // Where the user's task stands, in the chat of each window and of the phone, which
      // the agent that goes on after a limit of the plan reads.
      noteProgress: (progress) => {
        const event = { type: "progress", ...progress } as const;
        intoChat(history.drawing, (chat) => logged(chat, event), event);
        phones?.update();
      },
      offerGuide: guideInChat,
      // The guides of the chat for edit_assembly_guide, read as the chat's files are.
      guides: {
        list: chatGuides,
        read: (file) => keptGuideOf(file),
      },
      // A file that the agent exported, on a card of the chat as the guide is.
      offerFile,
      laser,
      // The agent's photo with its thickness asks the user as the window's does.
      confirmMove: (move) => mayMove(move),
      // A scan that the agent started shows its steps in each window, as the window's.
      scanProgress: (device, progress) => {
        for (const window of appWindows()) {
          window.webContents.send("scan-progress", device, progress);
        }
      },
      // The chat's live view, on the phones too where it asks: each page of a phone
      // that is open hears it and shows the live view, or stops it.
      liveView: liveView
        ? async (request) => {
            if (request.phone) {
              phoneAsked = {
                n: phoneAsked.n + 1,
                on: request.on,
                camera: request.camera,
              };
            }
            const status = await liveView.show(request);
            return request.phone
              ? { ...status, phones: phone.status(false).connected }
              : status;
          }
        : undefined,
      cutter,
      printer,
      work,
      port: Number(environment.PROMPTLINE_MCP_PORT) || settings.mcpPort,
    }).catch((error: Error) => {
      console.warn("The MCP server didn't start:", error);
      return error;
    });
    // The settings list the allowed clients, allow a new one and show its token this
    // once with the command for Claude Code, and take one back.
    const servedUrl = async () => {
      const running = await served;
      return running instanceof Error ? null : running.url;
    };
    ipcMain.handle("mcp-clients", async () => ({
      clients: allowed.list(),
      url: await servedUrl(),
    }));
    ipcMain.handle("mcp-client-allow", async (_event, name: unknown) => {
      const made = allowed.allow(typeof name === "string" ? name : "");
      if ("refused" in made) {
        return made;
      }
      const url = await servedUrl();
      return {
        ...made,
        command: url === null ? null : claudeCommand(url, made.token),
      };
    });
    ipcMain.handle("mcp-client-revoke", (_event, id: unknown) =>
      typeof id === "string" ? allowed.revoke(id) : false,
    );
    // The keys of other providers: the page saves and removes one, and learns only
    // whether one is saved, never the key itself.
    const isProvider = (raw: unknown): raw is KeyProvider =>
      KEY_PROVIDERS.includes(raw as KeyProvider);
    ipcMain.handle("provider-keys", () => keys.listed());
    // A key that its provider refuses isn't saved; one that it can't be asked about is.
    ipcMain.handle(
      "provider-key-set",
      async (_event, provider: unknown, key: unknown) => {
        if (!(isProvider(provider) && typeof key === "string")) {
          return "empty";
        }
        if (key.trim().length > 0 && keys.available()) {
          const checked = await checkKey(
            (url, init) => net.fetch(url, init),
            provider,
            key,
            environment.PROMPTLINE_KEY_CHECK_URL,
          );
          if (checked === "invalid") {
            return "invalid";
          }
        }
        return keys.set(provider, key);
      },
    );
    // The page of a provider where the user makes a key, in the browser of the system.
    ipcMain.handle("provider-key-page", (_event, provider: unknown) =>
      isProvider(provider)
        ? electron.shell.openExternal(KEY_PAGES[provider])
        : undefined,
    );
    // The sign-in at OpenRouter in the browser of the system, whose key the keychain
    // keeps; a new one ends the one before, and so does the end of the app.
    const signIn = async (): Promise<SignedIn> => {
      if (!keys.available()) {
        return "no-keychain";
      }
      signingIn?.abort();
      const own = new AbortController();
      signingIn = own;
      const result = await signInOpenRouter({
        auth: `${openRouterServer}/auth`,
        open: (url) => electron.shell.openExternal(url),
        trade: (code, verifier) =>
          openRouterKey(
            (url, init) => net.fetch(url, init),
            code,
            verifier,
            openRouterServer,
          ),
        page: (failure) => ({
          lang: locale,
          title: text("openrouter.title"),
          body: failure
            ? text("openrouter.notSignedIn", { why: text(`keys.${failure}`) })
            : text("openrouter.signedIn"),
        }),
        signal: own.signal,
        ...(environment.PROMPTLINE_OPENROUTER_SIGN_IN_MS
          ? { limit: Number(environment.PROMPTLINE_OPENROUTER_SIGN_IN_MS) }
          : {}),
      });
      if (signingIn === own) {
        signingIn = null;
      }
      if ("failure" in result) {
        if (result.why) {
          console.warn("The sign-in at OpenRouter gave no key:", result.why);
        }
        return result.failure;
      }
      // A key that the keychain doesn't take, as one too long, is no sign-in.
      return keys.set("openrouter", result.key) === "saved"
        ? "saved"
        : "failed";
    };
    ipcMain.handle("openrouter-sign-in", signIn);
    // What is left of the credit of the key of OpenRouter, none without a key.
    ipcMain.handle(
      "openrouter-credit",
      async (): Promise<CreditLook | null> => {
        const key = keys.get("openrouter");
        return key
          ? openRouterCredit(
              (url, init) => net.fetch(url, init),
              key,
              openRouterServer,
            )
          : null;
      },
    );
    // The page of OpenRouter where the user adds credit.
    ipcMain.handle("openrouter-credit-page", () =>
      electron.shell.openExternal(OPENROUTER_CREDITS),
    );
    // What the pictures of the user's own keys cost this month, against the budget.
    ipcMain.handle(
      "picture-spend",
      (): PictureSpendLook => ({
        spent: pictureSpend.month(),
        budget: settings.pictureBudget,
      }),
    );
    ipcMain.handle("provider-key-remove", (_event, provider: unknown) => {
      if (isProvider(provider)) {
        keys.remove(provider);
      }
      return keys.listed();
    });
    // The chat of the project, which its file keeps: each message and each event of the
    // agent, and the session of Claude Code to go on with.
    let chatLog: ChatLog = EMPTY_CHAT;
    // The limits of the user's plans as the agents told them last, which the chat shows
    // as it opens, and the files of the sessions of Codex that tell them.
    let knownLimits: KnownLimits = paths.limits ? readLimits(paths.limits) : {};
    const rollouts = agents?.usage
      ? new CodexRollouts(codexHome(environment))
      : null;
    // When each window that runs short starts anew, by its agent and its length, for
    // the chat to warn of it once, not at every message until it starts anew.
    const warned = new Map<string, number | null>();
    // Until when a limit stopped each agent, or for good until a turn of it ends well,
    // so that two stopped agents never hand a task to each other again and again.
    const limitedUntil = new Map<ChatAgent, number>();
    // Whether they changed since the file was written, which a task writes once at its
    // end, not at each limit that the agent tells while it streams.
    let limitsChanged = false;
    const keepLimits = (limits: AgentLimits) => {
      const kept = withLimits(knownLimits, limits);
      if (kept === knownLimits) {
        return;
      }
      knownLimits = kept;
      limitsChanged = true;
      for (const window of appWindows()) {
        window.webContents.send("agent-limits", knownLimits);
      }
    };
    const saveLimits = () => {
      if (limitsChanged && paths.limits) {
        writeLimits(paths.limits, knownLimits);
      }
      limitsChanged = false;
    };
    // The limits for the chat as it opens: those of Codex as its newest file ends.
    ipcMain.handle("agent-limits", async () => {
      const latest = await rollouts?.latest();
      if (latest) {
        keepLimits(latest);
      }
      saveLimits();
      return knownLimits;
    });
    /**
     * The sketches drawn in the chat among the files of a message, each by the path
     * that the agent reads it at: its note, its size in pixels, and the picture of the
     * chat that it marks up, as the chat names it.
     */
    const sketchesOf = (
      files: readonly Attachment[],
      paths: readonly string[],
    ): SentSketch[] =>
      files.flatMap((file, at) => {
        const note = sketchNoteOf(file.sketch);
        if (!note) {
          return [];
        }
        const picture = shownPictures.named(note.picture, chatLog);
        return [
          {
            path: paths[at] as string,
            note,
            size: pngSize(file.data),
            ...(picture ? { picture } : {}),
          },
        ];
      });
    // Counts the chats that took the place of the one before, as of another tab: a
    // phone loads older entries only of the chat that it shows.
    let chatEpoch = 0;
    // The last answer of the agent that changed the drawing, by its id, with its steps,
    // which a phone keeps or takes back from its bar; none once the chat goes on, or
    // goes with its tab.
    let openTurn: { turn: string; count: number } | null = null;
    // The answers of the chat, each by an id of its own, which marks its steps.
    let answers = 0;
    // The steps of an answer taken back as one step: with the steps that came after its
    // first only where the user said so, else how many those are.
    const undoAnswer = (turn: string, all: boolean) => {
      const state = history.turns()[turn];
      const later = state?.done ? state.later : 0;
      if (later > 0 && !all) {
        return { undone: 0, later };
      }
      const undone = history.undoTurn(turn);
      // The bar of the phone closes once the steps of its answer are gone.
      if (openTurn && history.turns()[openTurn.turn]?.done !== true) {
        openTurn = null;
      }
      if (undone > 0) {
        changed(history.document);
      }
      return { undone, later: 0 };
    };
    // The keys of the problems that the check gave the agent back in this chat, which
    // it never gives again.
    const told = new Set<string>();
    chatHolder = {
      get: () => chatLog,
      set: (log: ChatLog) => {
        // The chat of the tab goes, and the process of Claude Code with it.
        claude?.close();
        // Its guides of temporary folders of before in the app's data, where they
        // stay; the files of a chat of before with the time when each was made, which
        // tells the newest guide of a name from the others.
        const moved = relocatedChat(log, folders.relocated);
        // Only a file in the folders of the app is looked at: a project may come from
        // someone else, and name any file of this computer or a share of another one.
        chatLog = datedDownloads(moved, (file) =>
          folders.isKept(file) ? fileMade(file) : null,
        );
        chatEpoch += 1;
        // Its pictures and guides stay files of the chat, which the agent places or
        // puts in a guide again and the user downloads, after a start of the app too:
        // those that the app keeps, which attached knows by their folder, and pictures
        // that a chat of before has where Codex made them.
        const byCodex = path.join(codexHome(environment), "generated_images");
        for (const file of chatFiles(moved)) {
          if (within(byCodex, file)) {
            attached.add(file);
          }
        }
        openTurn = null;
        told.clear();
        for (const window of appWindows()) {
          window.webContents.send(
            "chat-replaced",
            chatFeed.message(window.webContents, tabs?.active, moved),
          );
          // The rows of the pictures that are still being made for it.
          for (const job of jobsHere()) {
            window.webContents.send("chat-event", {
              type: "picture-job",
              state: "running",
              ...job,
            });
          }
        }
        ownDrawing.opened();
      },
    };
    // The chat whole, for a window that forgot what it had, as its page loaded again.
    ipcMain.handle("chat-log", (event?: { sender?: object }) => {
      if (event?.sender) {
        chatFeed.forget(event.sender);
      }
      return chatLog;
    });
    // A picture chosen in the slideshow of the chat stays in the chat, and goes onto
    // the drawing where the user wants it there.
    ipcMain.handle(
      "picture-pick",
      async (_event, file: unknown, place: unknown) => {
        if (typeof file !== "string") {
          return false;
        }
        let bytes: Uint8Array;
        try {
          bytes = attached.read(file);
        } catch {
          return false;
        }
        const src = pictureUrl(bytes);
        keepStyle(file);
        chatLog = logged(chatLog, { type: "picture", src });
        for (const window of appWindows()) {
          window.webContents.send("chat-event", { type: "picture", src });
        }
        // A picture drawn for a part goes onto that part, cut to its outline.
        const frame = attached.origin(file)?.frame;
        if (place === true && frame) {
          const { TOOLS } = await import("./mcp/tools.ts");
          const tool = TOOLS.find(
            (each) => each.name === "put_picture_on_part",
          ) as (typeof TOOLS)[number];
          try {
            await tool.run(
              {
                history,
                client: "Promptline",
                changed,
                geometry: ownDrawing.own(askGeometry),
                attachment: attached.read,
                origin: attached.origin,
              },
              { picture: file, part: frame.part } as never,
            );
          } catch {
            // The part is gone: the picture stays in the chat, where the agent hears
            // of the choice and puts it where the user wants it.
          }
          return true;
        }
        const spot =
          place === true ? pickedPlace(bytes, history.document.artboard) : null;
        if (spot) {
          const { TOOLS } = await import("./mcp/tools.ts");
          const tool = TOOLS.find((each) => each.name === "add_picture");
          await tool?.run(
            {
              history,
              client: "Promptline",
              changed,
              attachment: attached.read,
              origin: attached.origin,
            },
            { file, x: spot.x, y: spot.y, width: spot.width } as never,
          );
        }
        return true;
      },
    );
    // A file of the chat saved where the user chooses, such as a guide or a picture.
    ipcMain.handle("chat-download", (_event, asked: unknown) =>
      downloadChatFile(electron, asked, attached.read, (file, why) =>
        dialogs.failed(text("file.notSaved", { file }), why),
      ),
    );
    // A PDF of the chat, such as a guide, opened in the program of the system.
    ipcMain.handle("chat-open", (_event, file: unknown) =>
      openChatFile(electron, file, attached.read),
    );
    // The design as a 3D model, which the 3D view of the window turns: docs/mcp.md. Its
    // outlines packed, which the IPC copies as blocks of memory (packed.ts), after the
    // first time only the parts that changed since the model the window holds
    // (model-delta.ts).
    const sendModel = modelSender();
    ipcMain.handle("model3d", (event, held: unknown) =>
      sendModel(
        event.sender,
        packedModel(solidModel(history.document, materials.list())),
        held,
      ),
    );
    // The crystal of the plate that shows, in 3D for the view of the window, and saved
    // for xTool Studio where the user chooses: crystal-window.ts.
    ipcMain.handle("crystal-scene", () =>
      crystalShown(history.document, opened.plate, work, opened.decodePicture),
    );
    ipcMain.handle("crystal-export", () =>
      exportCrystal(
        electron,
        history.document,
        opened.plate,
        work,
        opened.decodePicture,
      ),
    );
    // A product picture from the command of the 3D view, as render_product makes it:
    // on a card of the chat, by the same checks.
    ipcMain.handle("product-picture", async (_event, asked: unknown) => {
      const { drawing } = history;
      return (await import("./mcp/product-pictures.ts")).productFromWindow(
        {
          history,
          client: "Promptline",
          changed,
          materials,
          product,
          offerFile: (bytes, name) => offerFile(bytes, name, drawing),
        },
        asked,
        locale,
      );
    });
    // A picture of the chat whole, for the sheet of its pictures, which has it small;
    // only one that the chat holds, else none.
    ipcMain.handle("chat-picture", (_event, file: unknown) => {
      try {
        return typeof file === "string"
          ? pictureUrl(attached.read(file))
          : null;
      } catch {
        return null;
      }
    });
    // An assembly guide as a PDF in the chat, which the user downloads or opens from
    // its card, with what it is made of beside it where `kept` gives it, which the
    // phone shows step by step and the window edits.
    async function guideInChat(
      html: string,
      name: string,
      kept?: KeptGuide,
    ): Promise<string> {
      const { drawing } = history;
      mkdirSync(folders.guides, { recursive: true, mode: 0o700 });
      const made = await keptGuide(electron, html, name, folders.guides, kept);
      for (const file of made.files) {
        attached.add(file);
      }
      return offered(made, name, kept !== undefined, drawing);
    }
    // A quote as a PDF in the chat, on a card of its own as an export is.
    async function quoteInChat(html: string, name: string): Promise<string> {
      const { drawing } = history;
      const bytes = await guidePdf(electron, html, folders.exports());
      const made = keptDownload(bytes, name, folders.exports());
      return offered(made, name, false, drawing);
    }
    // The quote of the open document for its sheet, the time of the newest guide of
    // the chat for its assembly where the user typed none, and its PDF where the user
    // chooses.
    const quoteHost: QuoteHost = {
      document: () => history.document,
      library: () => materials.list(),
      settings: () => settings,
      guides: () =>
        chatGuides().map((guide) => ({
          name: guide.name,
          time: keptGuideOf(guide.file)?.source.time,
        })),
      work,
    };
    ipcMain.handle("quote", (_event, asked: unknown) =>
      windowQuote(quoteHost, quoteAsked(asked)),
    );
    ipcMain.handle("quote-pdf", async (_event, asked: unknown) => {
      const ask = quoteAsked(asked);
      const { quote } = await windowQuote(quoteHost, ask);
      const made = quoteDocument(
        quote,
        ask.design || text("window.untitled"),
        localeOf(settings),
      );
      const saved = await saveQuotePdf(
        electron,
        made.html,
        made.name,
        folders.exports(),
        text,
      );
      return saved && "file" in saved
        ? { name: path.basename(saved.file) }
        : saved;
    });
    /** The guides of the chat that keep what they are made of, the oldest first. */
    function chatGuides(): { file: string; name: string }[] {
      return chatLog.entries.flatMap((entry) =>
        entry.type === "download" && entry.guide
          ? [{ file: entry.file, name: entry.name }]
          : [],
      );
    }
    /** A guide of the chat by its file, as the files of the chat are read; null for another. */
    function chatGuide(file: unknown) {
      return typeof file === "string" &&
        chatGuides().some((guide) => guide.file === folders.relocated(file))
        ? keptGuideOf(file)
        : null;
    }
    // A guide of the chat for its editor: what it is made of, each picture as a data
    // URL by its name; null where it is gone.
    ipcMain.handle("guide-read", (_event, file: unknown) => {
      const read = chatGuide(file);
      if (!read) {
        return null;
      }
      return {
        source: read.source,
        changed: changedParts(guideChanges(history.document, read.source)),
        pictures: Object.fromEntries(
          guidePictureNames(read.source).flatMap((name) => {
            const bytes = read.picture(name);
            return bytes ? [[name, guidePictureUrl(name, bytes)]] : [];
          }),
        ),
      };
    });
    // The pictures of the chat that the editor of a guide offers, each small.
    ipcMain.handle("guide-pictures", () =>
      chatGuidePictures(
        chatLog,
        (key) => shownPictures.file(key),
        (file) => {
          const picture = guidePictureFile(file, attached.read);
          const small = picture && shrink(picture.bytes, THUMB_PIXELS);
          return small
            ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
            : null;
        },
      ),
    );
    // A guide edited in the window, saved as a new version of it in the chat by the
    // rules of make_assembly_guide; its file, or why it can't be.
    ipcMain.handle("guide-save", async (_event, raw: unknown) => {
      const draft = guideDraftFrom(raw);
      if (!draft) {
        return { refused: [] };
      }
      const read = chatGuide(draft.from);
      if (!read) {
        return { refused: [{ kind: "gone" }] };
      }
      const saved = savedGuide(read, draft, (file) =>
        guidePictureFile(file, attached.read),
      );
      if ("refused" in saved) {
        return saved;
      }
      return {
        file: await guideInChat(
          guidePage(saved.kept),
          guideFileName(saved.kept.source.title),
          saved.kept,
        ),
      };
    });
    // The guide of the editor, with what was changed there, brought to the design of now as
    // a new version in the chat: its file with what the update couldn't mend, or why not.
    ipcMain.handle("guide-update", async (_event, raw: unknown) => {
      const draft = guideDraftFrom(raw);
      const read = draft && chatGuide(draft.from);
      if (!read) {
        return { refused: [{ kind: "gone" }] };
      }
      const saved = savedGuide(read, draft, (file) =>
        guidePictureFile(file, attached.read),
      );
      if ("refused" in saved) {
        return saved;
      }
      const { updatedGuide } = await import("./mcp/guide-views.ts");
      const updated = await updatedGuide(
        {
          ...workHere(),
          materials,
          stills: pageStills(ipcMain, pageWindow),
          keep: attached.keep,
        },
        {
          source: saved.kept.source,
          picture: (name) => saved.kept.pictures.get(name) as Uint8Array,
        },
        // The model lacks parts, or the window drew none.
      ).catch(() => null);
      if (!updated) {
        return { refused: [{ kind: "model" }] };
      }
      const { source, pictures, gone, kept, added } = updated;
      const made = { source, pictures };
      return {
        file: await guideInChat(
          guidePage(made),
          guideFileName(source.title),
          made,
        ),
        gone,
        kept,
        added,
      };
    });
    // The models of Codex that the chat offers, read from its catalog once it has any.
    let models: Promise<CodexModel[]> | null = null;
    // Whether Claude Code and Codex are there and signed in, for the setup of the first start.
    ipcMain.handle("agent-readiness", async () =>
      agents
        ? readiness(
            (args, program) => agents.spawn(args, program),
            settings.claudeCommand,
            await pictureHost.program(),
          )
        : { claude: "missing", codex: "missing" },
    );
    // A step of the setup of an agent, in a terminal where the user sees it; false where
    // none opens. Codex, which isn't there, has a page that says how it is installed.
    ipcMain.handle("agent-setup", async (_event, agent, step) => {
      if (
        !CHAT_AGENTS.includes(agent) ||
        !SETUP_STEPS.includes(step) ||
        !agents?.setUp
      ) {
        return false;
      }
      if (agent === "codex" && step === "install") {
        await electron.shell.openExternal(CODEX_PAGE);
        return true;
      }
      const program =
        agent === "codex"
          ? await pictureHost.program()
          : settings.claudeCommand;
      return program !== null && agents.setUp(step, agent, program, text);
    });
    ipcMain.handle("chat-models", async () => {
      const program = await pictureHost.program();
      if (!(program && agents)) {
        return { codex: null };
      }
      models ??= codexModels(agents.spawn(["debug", "models"], program));
      const known = await models;
      // None where Codex isn't signed in yet: asked again the next time.
      if (known.length === 0) {
        models = null;
      }
      return { codex: known };
    });
    // The turn of the agent that runs, which the stop button of the chat ends.
    let turn: AbortController | null = null;
    // Whether the user let a device move its head, for the window or an agent: it brings
    // the head home and its bed down at the end, which the end of the app would cut off.
    let headMoves = false;
    const mayMove = async (move: HeadMove): Promise<boolean> => {
      const may = await dialogs.measure(move);
      // The C1 pulls its mat through by itself. A no to one device leaves another moving.
      headMoves = moving() || (may && move.kind !== "c1-scan");
      return may;
    };
    /** Whether the head of a device moves for Promptline now. */
    const moving = () =>
      headMoves &&
      [laser, printer].some((device) => device?.status().busy === true);
    claude = agents
      ? new ClaudeChat(
          (args, command) => agents.spawn(args, command, CLAUDE_ENVIRONMENT),
          undefined,
          agents.usage === true,
        )
      : null;
    const chatting = claude;
    // The app goes once the processes of the agents ended, or a few seconds after.
    app.on("will-quit", (event: { preventDefault(): void }) => {
      // The server of the phone ends with the app; the user's choice stays for the next start.
      void phone.close();
      // A sign-in at OpenRouter that waits for the browser ends, and its server with it.
      signingIn?.abort();
      // The live video of the X1 ends with the app too.
      live?.live.end();
      // No agent works on once the app is gone: the turn and the pictures that it makes
      // stop, and their processes with them.
      turn?.abort();
      for (const { id } of pictureJobs.running()) {
        pictureJobs.cancel(id);
      }
      if (chatting?.running || processes.any || moving()) {
        event.preventDefault();
        void Promise.all([chatting?.end(), processes.end(), headHome()]).then(
          () => app.quit(),
        );
      }
    });
    // The stop button of the chat, in the window or on the phone.
    const stopTurn = () => {
      turn?.abort();
    };
    /** Settles once something is over, which it looks for every moment, or after the time given. */
    const over = async (works: () => boolean, most: number) => {
      const since = Date.now();
      while (works() && Date.now() - since < most) {
        await new Promise((resolve) => setTimeout(resolve, 50).unref());
      }
    };
    /** Settles once no agent works in the chat, or after the time given. */
    const atRest = (most = Number.POSITIVE_INFINITY) =>
      over(() => turn !== null, most);
    /** Settles once the device whose head moves brought it home; a detail photo ends early. */
    const headHome = async () => {
      if (moving()) {
        laser?.cancelMosaic();
        await over(moving, DEVICE_WAIT);
        headMoves = false;
      }
    };
    ipcMain.handle("chat-stop", stopTurn);
    // What a message of the chat asks of Claude Code: its process, session, model and pace.
    const claudeTurn = (
      url: string,
      read: boolean,
      model: string,
    ): ClaudeTurn => ({
      command: settings.claudeCommand,
      configFile: (agents as AgentHost).configFile(mcpConfig(url, chatToken)),
      session: sessionOf(chatLog, "claude"),
      read,
      folder: paths.chatFiles,
      web: settings.webAccess,
      model,
      effort: settings.chatEffort,
    });
    // The user starts to write: Claude Code starts for the message ahead of it, as its
    // start and its tools take seconds that the message would wait for. With files, it
    // reads them; the model is the one the chat chose, the strong one where it chooses.
    ipcMain.on("chat-warm", (_event, files: unknown) => {
      void served.then((running) => {
        if (
          chatting &&
          settings.chatAgent === "claude" &&
          !turn &&
          !(running instanceof Error)
        ) {
          chatting.warm(
            claudeTurn(
              running.url,
              files === true,
              settings.claudeModel === "auto"
                ? STRONG_MODEL
                : settings.claudeModel,
            ),
          );
        }
      });
    });
    // The try of the turn that runs, which "Try again" ends, for the turn to send its
    // message once more, where the agent hung.
    let attempt: { readonly stop: AbortController; retry: boolean } | null =
      null;
    ipcMain.handle("chat-retry", () => {
      if (attempt) {
        attempt.retry = true;
        attempt.stop.abort();
      }
    });
    // The task that a limit stopped no longer goes on by itself, as the user cancelled it.
    ipcMain.handle("chat-limit-cancel", () => {
      chatLog = withoutResume(chatLog, limitAtEnd(chatLog.entries));
    });
    // The message of the chat that runs: what the user writes meanwhile, which its
    // agent reads at its next step, and how the chat shows each.
    let steering: {
      readonly steers: Steering;
      readonly shown: Map<string, { prompt: string; chips: LoggedChip[] }>;
      /** The agent of the message, which gets the files written meanwhile in its way. */
      readonly agent: ChatAgent;
    } | null = null;
    // The messages written meanwhile that the agent hasn't read yet, by their ids, as
    // the phones show them; a new list at each change, which the phones look for.
    let waiting: readonly (PhoneWaiting & { readonly id: string })[] = [];
    // The words that the agent writes now, as they stream, which the phones show as
    // the window does; its entry of the chat ends them.
    let writing = "";
    // A message written while the agent works, for it to read at its next step; false
    // where no message runs, which the page then sends as one of its own.
    // The picture that the user chose of a slideshow, as the chat shows it, with the
    // chip of the message; the agent gets its file, or where the app no longer has it,
    // as after a restart, its preview saved as a file of the chat. Null for a picture
    // that the chat doesn't show, so that no other file reaches the agent.
    const chosenPicture = (raw: unknown) => {
      const wanted = (raw ?? {}) as { path?: unknown; thumb?: unknown };
      const choice =
        typeof wanted.path === "string"
          ? slideOf(chatLog, { path: wanted.path })
          : null;
      if (!choice || !agents) {
        return null;
      }
      let file = choice.path;
      try {
        attached.read(file);
      } catch {
        if (choice.thumb) {
          // A JPEG or a PNG, as its data URL says.
          const type = choice.thumb.slice(11, choice.thumb.indexOf(";"));
          [file] = agents.attachments([
            {
              name: `picture-${choice.number}.${type}`,
              data: new Uint8Array(
                Buffer.from(
                  choice.thumb.slice(choice.thumb.indexOf(",") + 1),
                  "base64",
                ),
              ),
            },
          ]) as [string];
          attached.add(file);
        }
      }
      const thumb = thumbOf(wanted.thumb);
      const chip: LoggedChip = {
        name: text("chat.choiceChip", { number: choice.number }),
        ...(thumb ? { thumb } : {}),
        key: choice.key,
      };
      return { choice, file, chip };
    };
    ipcMain.handle(
      "chat-steer",
      (
        _event,
        id: unknown,
        prompt: unknown,
        pointed: unknown,
        picked: unknown,
        raw: unknown,
      ) => {
        // A WebP among them, or a photo to be turned, as the window writes it first,
        // and the message to the agent where it still works then.
        const sent = attachmentsOf(raw, text);
        return typeof sent !== "string" &&
          sent.some((file) => needsWindow(file.data))
          ? readableFiles(sent, convertWebp).then((files) =>
              steer(id, prompt, pointed, picked, files),
            )
          : steer(id, prompt, pointed, picked, sent);
      },
    );
    /** Gives a message written meanwhile to the agent that works, false where none does. */
    function steer(
      id: unknown,
      prompt: unknown,
      pointed: unknown,
      picked: unknown,
      files: readonly Attachment[] | string,
    ): boolean {
      if (
        !(steering && agents) ||
        typeof id !== "string" ||
        typeof prompt !== "string" ||
        typeof files === "string" ||
        (!prompt.trim() && files.length === 0)
      ) {
        return false;
      }
      const references = referencesOf(pointed);
      const chosen = chosenPicture(picked);
      // The files, kept for the agent and the chat as those of a message are, the
      // pictures by their keys, which the phone loads them by.
      const paths = files.length > 0 ? agents.attachments(files) : [];
      const keys = files.map((file) =>
        isPicture(file.name) ? fileKey(file.data) : null,
      );
      paths.forEach((saved, at) => {
        attached.add(saved);
        const key = keys[at];
        if (key) {
          shownPictures.add(key, saved);
        }
      });
      const said = {
        prompt: prompt.trim(),
        chips: [
          ...references.map(({ name, kind }) => ({ name, kind })),
          ...files.map(({ name, thumb }, at) => ({
            name,
            ...(thumb ? { thumb } : {}),
            ...(keys[at] ? { key: keys[at] } : {}),
          })),
          ...(chosen ? [chosen.chip] : []),
        ],
      };
      steering.shown.set(id, said);
      waiting = [...waiting, { id, ...said }];
      // Claude Code sees the pictures, the PDFs and the texts with the message, as
      // the tool Read may not be there; Codex reads them as those of a message, and
      // gets the pictures as it goes on.
      const blocks =
        steering.agent === "claude"
          ? messageBlocks(files, (bytes) => shrink(bytes, STEER_PIXELS))
          : [];
      const referred = withReferences(prompt.trim(), references);
      const asked = withSketches(
        steering.agent === "claude"
          ? withShownAttachments(referred, paths, blocks.length)
          : withAttachments(referred, paths),
        sketchesOf(files, paths),
      );
      const pictures = paths.filter(isPicture);
      steering.steers.add({
        id,
        prompt:
          (chosen ? withChoice(asked, chosen.choice, chosen.file) : asked) +
          languageNote(messageLanguage(prompt, locale)) +
          REPLIES_NOTE,
        ...(blocks.length > 0 ? { blocks } : {}),
        ...(pictures.length > 0 ? { images: pictures } : {}),
      });
      if (chosen) {
        keepStyle(chosen.file);
        chatLog = withChosen(chatLog, chosen.choice);
      }
      return true;
    }
    /**
     * Ends a turn, unless it ended before: the ids of the messages written meanwhile that
     * its agent didn't read.
     */
    const endTurn = (of: AbortController): string[] => {
      if (turn !== of) {
        return [];
      }
      turn = null;
      attempt = null;
      writing = "";
      steering = null;
      const unread = waiting.map((each) => each.id);
      waiting = [];
      return unread;
    };
    /**
     * Runs a message of the chat as the turn, from its first step on, so that Stop ends
     * it and the tab stays. The turn ends with it whatever breaks, such as a file that
     * can't be written, which the chat says: the tabs and the chat stayed locked before.
     */
    const inTurn =
      (
        run: (
          stopping: AbortController,
          tell: (chat: unknown) => void,
          ...asked: unknown[]
        ) => Promise<readonly string[] | undefined>,
      ) =>
      async (
        event: { readonly sender: Pick<Electron.WebContents, "send"> },
        ...asked: unknown[]
      ) => {
        const tell = (chat: unknown) => {
          try {
            event.sender.send("chat-event", chat);
          } catch {
            // Its window closed meanwhile, as on macOS, where the app goes on.
          }
        };
        // One after the other, as where the page loaded again while an agent worked.
        while (turn !== null) {
          await atRest();
        }
        const stopping = new AbortController();
        turn = stopping;
        try {
          const unread = await run(stopping, tell, ...asked);
          endTurn(stopping);
          return unread;
        } catch (error) {
          problems.record("app", error);
          const unread = endTurn(stopping);
          const chat = {
            type: "error",
            message: text("chat.brokeOff", { why: (error as Error).message }),
          };
          chatLog = logged(chatLog, chat);
          tell(chat);
          phones?.update();
          return unread;
        }
      };
    // A message of the chat: the agent that the chat chose works on it, Claude Code or
    // Codex, and the page shows each event.
    ipcMain.handle(
      "chat",
      inTurn(async (stopping, tell, prompt, raw, pointed, picked) => {
        const files = attachmentsOf(raw, text);
        if (
          !agents ||
          typeof prompt !== "string" ||
          (!prompt.trim() && !(Array.isArray(files) && files.length > 0))
        ) {
          return;
        }
        const references = referencesOf(pointed);
        const chosen = chosenPicture(picked);
        // What the agent says, its answers to send next beside its message.
        const emit = (raw: unknown) => {
          webTrail.follow(raw);
          const chat = withReplies(raw);
          chatLog = logged(chatLog, chat);
          tell(chat);
          writing = writingAfter(writing, raw);
          phones?.update();
        };
        // A short, clear request about one picture runs here first, as the button would,
        // without the agent and its quota; where its tool fails, the agent reads why
        // with the message, and where it works, the agent reads of it with the next.
        const local =
          Array.isArray(files) &&
          files.length === 0 &&
          !chosen &&
          limitAtEnd(chatLog.entries) < 0
            ? localRequestOf(prompt, history.document, references)
            : null;
        let triedNote = "";
        if (local) {
          openTurn = null;
          const { TOOLS } = await import("./mcp/tools.ts");
          const tool = TOOLS.find(
            (each) => each.name === local.tool,
          ) as (typeof TOOLS)[number];
          const before = new Set(history.steps);
          const saidHere = () => {
            chatLog = logged(chatLog, {
              type: "user",
              local: true,
              prompt: prompt.trim(),
              chips: references.map(({ name, kind }) => ({ name, kind })),
            });
            showTitles();
          };
          try {
            const result = await untilStopped(
              Promise.resolve(
                // On the drawing that is open now, also where the user goes to another tab.
                tool.run(
                  askedNow(workHere(stopping.signal), stopping.signal),
                  local.input as never,
                ),
              ),
              stopping.signal,
            );
            saidHere();
            const id = `local-${Date.now().toString(36)}`;
            emit({ type: "tool", id, name: local.tool, input: local.input });
            emit({
              type: "tool-result",
              id,
              ok: true,
              text: JSON.stringify(result),
            });
            emit({
              type: "text",
              text: localAnswer(text, local, result),
            });
            // What the user drew meanwhile is no step of the answer.
            const made = history.steps.filter(
              (step) => !before.has(step) && step.author.kind === "agent",
            );
            if (made.length > 0) {
              answers += 1;
              const turn = `turn-${Date.now().toString(36)}-${answers}`;
              history.markTurn(turn, made);
              openTurn = { turn, count: made.length };
              showTurns();
              emit({ type: "changes", turn, count: made.length });
            }
            emit({ type: "done", ok: true, text: "" });
            return;
          } catch (error) {
            if (stopping.signal.aborted) {
              saidHere();
              emit({ type: "done", ok: false, text: "" });
              return;
            }
            triedNote = `\n\nPromptline ran ${local.tool} on ${local.picture.name} here on the computer first, for this message, which failed: ${(error as Error).message}`;
          }
        }
        // The agent of this message, and what it missed while the other answered.
        const agent: ChatAgent = settings.chatAgent;
        openTurn = null;
        const missed = missedTurns(chatLog, agent);
        // A task that a limit of the plan stopped goes on with this message: in the same
        // session, or with the other agent, which reads where it stands.
        const stopAt = limitAtEnd(chatLog.entries);
        const goOn =
          stopAt >= 0
            ? goOnText(
                chatLog.entries,
                stopAt,
                agent,
                drawingState(history.document, history.checkpoints),
              )
            : "";
        // The pictures sent, by their keys, which the phone loads them by.
        const keys = (Array.isArray(files) ? files : []).map((file) =>
          /\.(png|jpe?g|gif|webp)$/i.test(file.name)
            ? fileKey(file.data)
            : null,
        );
        // The answers that the agent offered last, which a click sends as they are.
        const offered = offeredReplies(chatLog);
        // What the task costs, from the message of the user to the end of its last
        // turn: the tokens and dollars of its turns, and the limits at its start and end.
        const started = Date.now();
        let spent: TokenCount | null = null;
        let usd: number | null = null;
        let opening: AgentLimits | null = null;
        let closing: AgentLimits | null = null;
        // That a limit of the plan stopped the agent, and when it starts anew, if it said.
        let hit: { readonly resets: number | null } | null = null;
        // The chat before the message, which an agent that lost its session reads anew.
        const chatBefore = chatLog;
        chatLog = logged(chatLog, {
          type: "user",
          agent,
          prompt: prompt.trim(),
          chips: [
            ...references.map(({ name, kind }) => ({ name, kind })),
            ...(Array.isArray(files) ? files : []).map(
              ({ name, thumb }, at) => ({
                name,
                thumb,
                key: keys[at],
              }),
            ),
            ...(chosen ? [chosen.chip] : []),
          ],
        });
        showTitles();
        // The slideshow of a picture chosen folds, in the window and on the phone.
        if (chosen) {
          keepStyle(chosen.file);
          chatLog = withChosen(chatLog, chosen.choice);
        }
        if (typeof files === "string") {
          emit({ type: "error", message: files });
          return;
        }
        const running = await served;
        if (running instanceof Error) {
          emit({
            type: "error",
            message: text("chat.noServer", { reason: running.message }),
          });
          return;
        }
        const codex = agent === "codex" ? await pictureHost.program() : null;
        if (agent === "codex" && !codex) {
          emit({
            type: "error",
            message: text("chat.noCodexApp"),
            setup: true,
          });
          return;
        }
        if (codex) {
          // The rules of the server, of which Codex reads only the first line, and the
          // common tools in short, which it would look up one by one.
          const { RULES, toolList } = await import("./mcp/server.ts");
          const { codexRules } = await import("./mcp/signatures.ts");
          agents.configFile(
            codexRules(RULES, (await toolList()).tools),
            CODEX_RULES_FILE,
          );
        }
        const steers = new Steering();
        // A window of the limits that runs short, which the chat says once, and the note
        // that the agent reads of it: to keep its state and note what is left.
        const warnLow = (window: LimitWindow): string => {
          warned.set(warnKey(agent, window), window.resets);
          const now = Date.now();
          const open = window.resets !== null && window.resets > now;
          emit({
            type: "note",
            text: text(open ? "limit.low" : "limit.lowOpen", {
              share: percentText(Math.max(0, 100 - usedAt(window, now)), text),
              window: text(
                window.minutes === WEEK
                  ? "limit.window.10080"
                  : "limit.window.300",
              ),
              agent: agent === "codex" ? "Codex" : "Claude Code",
              time: open ? resetText(window.resets as number, now, text) : "",
            }),
          });
          return limitNote(window, now);
        };
        // Those that ran short before the message: the agent reads the note with it.
        const lowFirst = lowWindow(knownLimits[agent], Date.now());
        const lowNote =
          lowFirst && warnsOf(warned, agent, lowFirst)
            ? `\n\n${warnLow(lowFirst)}`
            : "";
        // The notes for Claude Code that it reads while it works, by their ids.
        let notes = 0;
        const shown = new Map<
          string,
          { prompt: string; chips: LoggedChip[] }
        >();
        steering = { steers, shown, agent };
        // A message that the user wrote meanwhile, in the chat where the agent read it.
        const steered = (id: string) => {
          const said = shown.get(id);
          waiting = waiting.filter((each) => each.id !== id);
          if (said) {
            chatLog = logged(chatLog, {
              type: "user",
              agent,
              prompt: said.prompt,
              chips: said.chips,
              steered: true,
            });
            showTitles();
            tell({ type: "steered", id, ...said });
          }
        };
        // The addresses that the user wrote, loaded for the agent.
        const links = await loadLinks(
          linksOf(prompt),
          (url, init) => net.fetch(url, init),
          stopping.signal,
        );
        const linked = links.flatMap((link) => ("file" in link ? [link] : []));
        // A WebP among them as the PNG or the JPEG that the window makes of it.
        const all = await readableFiles(
          [...files, ...linked.map((link) => link.file)],
          convertWebp,
        );
        const paths = all.length > 0 ? agents.attachments(all) : [];
        for (const saved of paths) {
          attached.add(saved);
        }
        const own = paths.slice(0, files.length);
        own.forEach((file, at) => {
          const key = keys[at];
          if (key) {
            shownPictures.add(key, file);
          }
        });
        const linkPaths = new Map(
          linked.map((link, at) => [
            link.url,
            paths[files.length + at] as string,
          ]),
        );
        const resumed = sessionOf(chatLog, agent);
        const before = new Set(history.steps);
        const drawn = history.document;
        let done = false;
        // Whether a turn of the agent ended well, which shows that no limit stops it.
        let went = false;
        // The model of the message, where the chat leaves it to the message. A click on
        // an answer that only goes on with what is there goes fast, where the process
        // takes another model without a restart: the default of Claude Code has no
        // alias to go back to, and a new process takes longer than the fast model saves.
        const asked = { prompt, followUp: resumed !== null, files: all.length };
        const quick = quickReply(asked, offered);
        const usual =
          settings.claudeModel === "auto"
            ? autoModel(asked)
            : settings.claudeModel;
        const model = quick && usual !== "" ? FAST_MODEL : usual;
        // The files written meanwhile that go with the message of a turn after, as
        // parts of it for Claude Code.
        let blocks: MessageBlock[] = [];
        // The pictures of the message go with its first turn only.
        let images = [
          ...paths.filter((file) => /\.(png|jpe?g|gif|webp)$/i.test(file)),
          ...(chosen ? [chosen.file] : []),
        ];
        // A turn of the agent of this message, in its session as it is now.
        const ask = (message: string, signal: AbortSignal) =>
          agent === "codex"
            ? askCodex(
                (args) =>
                  processes.kept(
                    agents.spawn(args, codex as string, {
                      [CODEX_TOKEN_VARIABLE]: codexToken,
                    }),
                  ),
                message,
                {
                  url: running.url,
                  session: sessionOf(chatLog, agent),
                  model: settings.codexModel,
                  effort: quick ? "low" : settings.chatEffort,
                  images,
                  web: settings.webAccess,
                },
                text,
                signal,
                steers,
                rollouts ?? undefined,
              )
            : (claude as ClaudeChat).turn(
                message,
                claudeTurn(running.url, paths.length > 0, model),
                text,
                signal,
                steers,
                blocks,
              );
        // Every message of the turn in the language that the user writes in, the last
        // with answers for the user to send next.
        const language =
          languageNote(messageLanguage(prompt, locale)) + REPLIES_NOTE;
        // The sketches drawn in the chat, with where each lies on the artboard or
        // which picture of the chat it marks up.
        const sketches = sketchesOf(files, own);
        const asks =
          goOn +
          withLinks(
            withSketches(
              withAttachments(
                chosen
                  ? withChoice(
                      withReferences(prompt.trim(), references),
                      chosen.choice,
                      chosen.file,
                    )
                  : withReferences(prompt.trim(), references),
                own,
              ),
              sketches,
            ),
            links,
            linkPaths,
            settings.webAccess,
          ) +
          lowNote +
          triedNote +
          language;
        let message = missed + asks;
        // Whether the agent began anew, as it no longer had the session of the chat.
        let anew = false;
        // What the setup has to do before the agent can answer, if anything.
        let need: Awaited<ReturnType<typeof setupNeed>> = null;
        // The turn, once more with what the user wrote after its end, and once more
        // where Promptline's check finds new problems in it, which the agent fixes or
        // explains, as the settings allow.
        let checked = false;
        for (;;) {
          done = false;
          // A try of its own, which the user may end to try again where it hangs.
          const tried = { stop: new AbortController(), retry: false };
          attempt = tried;
          const steps = history.steps.length;
          // How it failed, said once it is known whether the setup helps, and whether it
          // did anything before, as one that isn't signed in never does.
          let failure: Extract<ChatEvent, { type: "done" | "error" }> | null =
            null;
          let worked = false;
          for await (const chat of watchdog(
            ask(message, AbortSignal.any([stopping.signal, tried.stop.signal])),
            // How long it may say nothing before the chat offers to try again;
            // shorter for the walks of the tests, read at each try.
            Number(environment.PROMPTLINE_STALL_MS) || STALL_AFTER,
          )) {
            // That it says nothing goes to the window alone, as what a try that the
            // user ended says as it ends; not once the user stopped it or tries again,
            // while its program still ends: that row would stay in the chat for good.
            if (chat.type === "stalled") {
              if (!(stopping.signal.aborted || tried.stop.signal.aborted)) {
                tell(chat);
              }
              continue;
            }
            // What a turn cost counts for the task, that of a try ended too.
            if (chat.type === "usage") {
              spent = addTokens(spent, chat.tokens);
              usd = chat.usd === null ? usd : (usd ?? 0) + chat.usd;
              continue;
            }
            // The limits before the task are those that the agent told before anything
            // else of it; those after, the last.
            if (chat.type === "limits") {
              if (chat.start && !(opening || closing)) {
                opening = chat.limits;
              } else {
                closing = chat.limits;
              }
              keepLimits(chat.limits);
              // One that runs short meanwhile: Claude Code reads the note at its next
              // step; Codex tells its limits only after its turn, for the next message.
              const low =
                agent === "claude" && chat.limits.agent === agent
                  ? lowWindow(chat.limits, Date.now())
                  : null;
              if (low && warnsOf(warned, agent, low)) {
                notes += 1;
                steers.add({
                  id: `limit-note-${notes}`,
                  prompt: warnLow(low),
                  note: true,
                });
              }
              continue;
            }
            // A limit of the plan stopped it: the chat says so once the turn ended.
            if (chat.type === "limit-hit") {
              const before = hit as { readonly resets: number | null } | null;
              hit = { resets: chat.resets ?? before?.resets ?? null };
              continue;
            }
            if (tried.retry) {
              continue;
            }
            // What it waits for goes to the window alone, and not once the user stopped
            // it, as nothing of the turn would take it away again.
            if (chat.type === "status") {
              if (!stopping.signal.aborted) {
                tell({ ...chat, agent });
              }
              continue;
            }
            if (chat.type === "steered") {
              steered(chat.id);
              continue;
            }
            if (chat.type === "session") {
              chatLog = withSession(chatLog, agent, chat.id);
            }
            done ||= chat.type === "done";
            went ||= chat.type === "done" && chat.ok;
            if (chat.type === "error" || (chat.type === "done" && !chat.ok)) {
              failure = chat;
              continue;
            }
            worked ||= chat.type === "text" || chat.type === "tool";
            emit(chat);
          }
          attempt = null;
          const failed = failure as Extract<
            ChatEvent,
            { type: "done" | "error" }
          > | null;
          if (failed) {
            const said = failed.type === "done" ? failed.text : failed.message;
            const open =
              !(stopping.signal.aborted || worked) &&
              (hit as { readonly resets: number | null } | null) === null;
            // The agent no longer has the session, as after a month or on another
            // computer: it reads the chat so far with the message, in a new one.
            if (open && !anew && resumed && sessionLost(said)) {
              anew = true;
              chatLog = withSession(chatLog, agent, null);
              emit({
                type: "note",
                text: text("chat.sessionAnew", {
                  agent: agent === "codex" ? "Codex" : "Claude Code",
                }),
              });
              message =
                missedTurns(withSession(chatBefore, agent, null), agent) + asks;
              continue;
            }
            need = open
              ? await setupNeed(said, async () =>
                  agentReadiness(
                    agent,
                    (args, program) => agents.spawn(args, program),
                    settings.claudeCommand,
                    codex,
                    OTHER_WAIT,
                  ),
                )
              : null;
            emit(
              need
                ? {
                    type: "error",
                    message: text(`chat.need.${agent}.${need}`),
                    // The setup brings Claude Code up to date, Codex only its own command.
                    ...(agent === "codex" && need === "outdated"
                      ? {}
                      : { setup: true }),
                  }
                : failed,
            );
          }
          if (stopping.signal.aborted) {
            break;
          }
          if (tried.retry) {
            message = retryMessage(message, history.steps.length !== steps);
            continue;
          }
          // A limit of the plan stopped it: no other turn and no check, which the limit
          // would stop again; what the user wrote meanwhile goes back into the field.
          if ((hit as { readonly resets: number | null } | null) !== null) {
            break;
          }
          // A note for the agent that it didn't read before its turn ended starts none.
          const late = steers.take().filter((steer) => !steer.note);
          if (late.length > 0) {
            for (const steer of late) {
              steered(steer.id);
            }
            message = steerPrompt(late.map((steer) => steer.prompt));
            images = late.flatMap((steer) => steer.images ?? []);
            blocks = late.flatMap((steer) => steer.blocks ?? []);
            continue;
          }
          // Off the main process, as the check of a large design takes long.
          const after = history.document;
          const problems =
            !checked && done && settings.selfCheck && drawn !== after
              ? await work.run("newProblems", {
                  before: leanDocument(drawn),
                  after: leanDocument(after),
                  machines: settings.machines,
                  told: [...told],
                  cell: settings.bedCell,
                })
              : [];
          checked = true;
          if (problems.length === 0) {
            break;
          }
          for (const problem of problems) {
            for (const place of problem.places) {
              told.add(place.key);
            }
          }
          tell({ type: "review", count: problems.length });
          message = reviewPrompt(problems, history.document) + language;
          images = [];
          blocks = [];
        }
        // Where a limit stopped it: when the task goes on, and whether the other agent may
        // take it over, asked while the turn keeps its tab, as the chat says it last. Asked
        // after it, the answer came seconds later into the chat of a tab chosen meanwhile.
        const stopped = hit as { readonly resets: number | null } | null;
        let goesOn: { resets: number | null; other?: ChatAgent } | null = null;
        if (went && !stopped) {
          limitedUntil.delete(agent);
        }
        if (stopped && !stopping.signal.aborted) {
          const now = Date.now();
          const resets = resumeTime(stopped.resets, knownLimits[agent], now);
          limitedUntil.set(agent, resets ?? Number.POSITIVE_INFINITY);
          const other: ChatAgent = agent === "claude" ? "codex" : "claude";
          const takes =
            (limitedUntil.get(other) ?? 0) <= now &&
            hasQuota(knownLimits[other], now) &&
            (await untilStopped(
              pictureHost
                .program()
                .then((program) =>
                  agentReadiness(
                    other,
                    (args, program) => agents.spawn(args, program),
                    settings.claudeCommand,
                    program,
                    OTHER_WAIT,
                  ),
                ),
              stopping.signal,
            ).catch(() => null)) === "ready";
          goesOn = { resets, ...(takes ? { other } : {}) };
        }
        // What the agent didn't read, as the turn was stopped, goes back into the field
        // of the window, which learns it by the answer: what the agent read may reach
        // the window only after it.
        const unread = endTurn(stopping);
        pushTurn();
        // What the task cost, under its last answer, once, where the agent told any of
        // it, not after one that didn't start; and the limits for the next start. A fixed
        // time for the pictures of the README, which come out the same each run.
        saveLimits();
        if (spent !== null || usd !== null || closing !== null) {
          emit({
            type: "cost",
            ...taskCost(
              agent,
              Number(environment.PROMPTLINE_TASK_MS) || Date.now() - started,
              spent,
              usd,
              opening,
              closing,
            ),
          });
        }
        // The steps of the agent in this turn, which the chat keeps or takes back.
        const client = agent === "codex" ? "Codex" : "Claude Code";
        const made = history.steps.filter(
          (step) =>
            !before.has(step) &&
            step.author.kind === "agent" &&
            step.author.client === client,
        );
        if (made.length > 0) {
          // The steps of the answer, marked by its id, which the chat keeps with it and
          // takes back as one.
          answers += 1;
          const id = `turn-${Date.now().toString(36)}-${answers}`;
          history.markTurn(id, made);
          openTurn = { turn: id, count: made.length };
          showTurns();
          emit({ type: "changes", turn: id, count: made.length });
        }
        // A session that the agent no longer has, such as one of a file from another
        // computer, isn't asked for again: the next message starts a new one. One that a
        // limit stopped goes on after it.
        if (
          !done &&
          !stopping.signal.aborted &&
          hit === null &&
          need === null &&
          resumed &&
          sessionOf(chatLog, agent) === resumed
        ) {
          chatLog = withSession(chatLog, agent, null);
        }
        // The stop at the limit, last under the task: when it goes on, by itself where
        // the settings say so, and the other agent where it is set up and has quota.
        if (goesOn && !stopping.signal.aborted) {
          emit({
            type: "limit",
            agent,
            resume: settings.limitResume && goesOn.resets !== null,
            steps: stepNames(made.map((step) => step.label)),
            ...goesOn,
          });
        }
        return unread;
      }),
    );
    // The calls of the window to the devices that put a photo or a scan into the drawing,
    // which keep its tab meanwhile.
    const deviceWork = new DeviceWork(() => showDepth({ kind: "tab-kept" }));
    const deviceIpc = deviceWork.over(ipcMain);
    // The user's X1: found, paired by its button, and its photos of the bed, which a
    // phone asks for too.
    const phoneLaser = laser
      ? laserHandlers(
          deviceIpc,
          laser,
          history,
          changed,
          mayMove,
          materials.list.bind(materials),
          () => opened.plate,
          showLook,
        )
      : null;
    // SolidCraft, which builds the design of the tab that shows in 3D.
    if (solid) {
      solidcraftHandlers(
        ipcMain,
        solid,
        async () => {
          const file = await opened.saveFirst(text("solidcraft.saveFirst"));
          return file
            ? {
                document: history.document,
                name: opened.name,
                file: designFile(file),
              }
            : null;
        },
        () => materials.list(),
        () => text,
      );
    }
    // The user's C1: found, paired by its button, and its last scan of the mat.
    if (cutter) {
      cutterHandlers(
        deviceIpc,
        cutter,
        history,
        changed,
        text,
        () => opened.plate,
        mayMove,
        work,
      );
      // The cut around the print on the X1's photo under the drawing: the codec of the
      // C1's link reads the photo, as for the chat.
      photoCutHandlers(
        deviceIpc,
        cutter.picture.bind(cutter),
        history,
        changed,
        text,
        work,
      );
    }
    // The cut lines onto a print of the O1 by its marks, on the X1's photo or the C1's
    // scan, as align_to_marks does for the chat.
    if (laser || cutter) {
      alignMarksHandlers(
        deviceIpc,
        {
          history,
          commit: (label, operations) => {
            const document = history.commit({
              label,
              author: { kind: "user" },
              operations,
            });
            changed(document);
            return document;
          },
          picture: (src) => cutter?.picture(src) ?? null,
          laser,
          cutter,
          confirm: mayMove,
          look: showLook,
          offsets: () => settings.deviceOffsets,
        },
        () => opened.plate,
        () => locale,
      );
    }
    // The user's O1: found, paired by its button, the board in it, and the last scan
    // of its board that xTool Studio keeps.
    if (printer) {
      printerHandlers(
        deviceIpc,
        printer,
        history,
        changed,
        () => opened.plate,
        text,
        mayMove,
        showLook,
        work,
      );
      // The series on its board: blanks, parts that the X1 cut, and jigs, each shown
      // gliding into place on the plate that it then shows.
      seriesHandlers(
        deviceIpc,
        printer,
        history,
        changed,
        () => opened.plate,
        text,
        showLook,
        (at) => {
          opened.plate = at;
          for (const window of appWindows()) {
            window.webContents.send("plate-shown", at);
          }
        },
      );
    }
    // A step by hand: the history checks it, as every step of an agent, and commits it.
    ipcMain.handle("edit", (_event, request: unknown) => {
      const { label, operations, joins, tab } = (request ?? {}) as Record<
        string,
        unknown
      >;
      if (typeof label !== "string" || !Array.isArray(operations)) {
        return "A step needs a label and a list of operations.";
      }
      // The page made it from the drawing of a tab: where another tab shows meanwhile, its
      // ids name other objects, as those of every drawing count from 1.
      if (typeof tab === "number" && tab !== tabs?.active) {
        return "The step is of the drawing of another tab.";
      }
      try {
        changed(
          history.commit({
            label,
            author: { kind: "user" },
            operations,
            // The nudges in a row of the page, one step to undo.
            ...(typeof joins === "string" ? { joins } : {}),
          }),
        );
        return null;
      } catch (error) {
        // A DocumentError, or the TypeError of an operation that is no operation.
        return (error as Error).message;
      }
    });
    // The nesting of the window's button, beside the main process: each way that it
    // tries shows, its result is one step of the user, and Escape ends it.
    ipcMain.handle("nest", async (_event, request: unknown) => {
      const { ids, turn, sheet, gap, margin } = (request ?? {}) as Record<
        string,
        unknown
      >;
      // The space between the parts and to the edges, as the fields of the window say it.
      const space = (value: unknown) =>
        typeof value === "number" && value >= 0 && value <= MAX_NEST_SPACE
          ? value
          : undefined;
      const document = history.document;
      // A locked object stays where it is, as for the chat, and keeps its room.
      const found = (Array.isArray(ids) ? ids : []).filter(
        (id): id is Id =>
          typeof id === "string" &&
          id in document.objects &&
          !document.objects[id]?.locked,
      );
      // Within the sheet that the O1 and the cutter of the drawing both take.
      const shared = sheet === true ? drawingSheet(document) : undefined;
      const { parts, kept } = looseParts(
        document,
        withWhatLiesOn(document, nestParts(document, found), space(margin)),
      );
      if (parts.length === 0) {
        return kept > 0 ? { left: 0, plates: platesOf(document), kept } : null;
      }
      let result: { left: number; plates: number; kept: number } | null = null;
      await nestShown(
        nesting,
        history,
        {
          parts,
          turn: turn === true,
          gap: space(gap),
          margin: space(margin),
          ...(shared ? { sheet: shared } : {}),
        },
        (look) =>
          showLook(
            look && look.kind === "nesting" ? { ...look, window: true } : look,
          ),
        (made) => {
          result = { left: made.left, plates: made.plates, kept };
          if (made.operations.length > 0) {
            changed(
              history.commit({
                label: made.label,
                author: { kind: "user" },
                operations: [
                  ...made.operations,
                  ...(shared
                    ? sheetMarksAfter(
                        document,
                        made.operations,
                        shared,
                        made.placed.map((part) => part.plate),
                      )
                    : []),
                ],
              }),
            );
          }
        },
      );
      return result;
    });
    ipcMain.handle("nest-cancel", () => nesting.cancel());
    // The parts put together in 3D by their joints, in the thread of the work.
    ipcMain.handle("assemble", () =>
      assembleHere(history, materials.list(), work, changed),
    );
    // The window's papercraft: a model unfolded into paper, its pieces shown as they
    // come and nested beside the main process, one step of the user.
    paperIpc({
      ipcMain,
      dialog,
      BrowserWindow,
      history,
      changed,
      work,
      nesting,
      show: showLook,
      parts: papercraft,
      locale: () => locale,
    });
    // The window's models of 3D in flat parts: a file chosen or dropped onto the window,
    // taken apart, nested and put together in 3D, one step of the user.
    const droppedModel = flatIpc({
      ipcMain,
      dialog,
      BrowserWindow,
      history,
      changed,
      work,
      nesting,
      show: showLook,
      solidcraft: papercraft.solidcraft,
      materials,
    });
    // The inlay of the window's sheet: the step that the page made, its inserts nested
    // beside the main process with each way shown, and all of it one step of the user,
    // which Escape keeps without the nesting.
    ipcMain.handle("inlay", async (_event, request: unknown) => {
      const { label, operations } = (request ?? {}) as Record<string, unknown>;
      if (typeof label !== "string" || !Array.isArray(operations)) {
        return { refused: "An inlay needs a label and a list of operations." };
      }
      try {
        const outcome = await inlayShown(
          nesting,
          history,
          { label, operations },
          (look) =>
            showLook(
              look && look.kind === "nesting"
                ? { ...look, window: true }
                : look,
            ),
          (step, made) =>
            changed(
              history.commit({
                label: step,
                author: { kind: "user" },
                operations: made,
              }),
            ),
        );
        return outcome.kind === "cancelled"
          ? null
          : { nested: outcome.nested, plates: platesOf(history.document) };
      } catch (error) {
        // A DocumentError, or the TypeError of an operation that is no operation.
        return { refused: (error as Error).message };
      }
    });
    // A series of names of the window's sheet: what becomes of each name, which the
    // sheet shows before anything is made, from the work thread; then the series
    // itself, made and nested beside the main process as one step of the user, each
    // copy and each way shown as it comes. Escape ends it, and nothing changes.
    const systemFont = (family: string) => fonts.bytes(family);
    ipcMain.handle("personalize-plan", async (_event, raw: unknown) => {
      const ask = windowAskOf(raw);
      if (!ask) {
        return { error: "That is no series of names." };
      }
      try {
        const document = history.document;
        const request = personalRequest(document, ask);
        return { lines: await planOf(work, document, request, systemFont) };
      } catch (error) {
        return { error: (error as Error).message };
      }
    });
    ipcMain.handle("personalize", async (_event, raw: unknown) => {
      const ask = windowAskOf(raw);
      if (!ask) {
        return { error: "That is no series of names." };
      }
      try {
        const request = personalRequest(history.document, ask);
        const bytes = await ownDrawing.own(personalFonts)(
          history.document,
          request,
          systemFont,
        );
        let made = null as PersonalResult | null;
        await personalShown(
          nesting,
          history,
          { request, fonts: bytes, layout: ask.layout },
          showLook,
          (result) => {
            made = result;
            changed(
              history.commit({
                label: result.label,
                author: { kind: "user" },
                operations: result.operations,
              }),
            );
          },
          true,
        );
        return made
          ? {
              copies: made.copies.length,
              left: made.left,
              plates: made.plates,
              unplaced: made.unplaced ?? [],
            }
          : null;
      } catch (error) {
        return { error: (error as Error).message };
      }
    });
    // The list of the history: the steps done and undone, each with its author, and
    // a click on one goes back or forward to it.
    ipcMain.handle("history", () => historyList(history));
    ipcMain.handle("history-go", (_event, position: unknown) => {
      if (typeof position === "number" && history.goTo(position) > 0) {
        changed(history.document);
      }
      return historyList(history);
    });
    // A checkpoint that the user keeps under a name, or goes back to as one step.
    ipcMain.handle("history-checkpoint", (_event, request: unknown) => {
      const { keep, restore } = (request ?? {}) as Record<string, unknown>;
      const named = (name: unknown) =>
        typeof name === "string" && name.trim() !== "" && name.length <= 80;
      if (named(keep)) {
        history.checkpoint((keep as string).trim());
      } else if (named(restore)) {
        const before = history.document;
        const after = history.restore(restore as string, { kind: "user" });
        if (after && after !== before) {
          changed(after);
        }
      }
      return historyList(history);
    });
    // The drawing as taking back the steps of an answer would leave it, for a look at
    // what it changes in the document that the window has, not all its pictures again.
    ipcMain.handle("turn-before", (event, turn: unknown) =>
      feed.carried(
        event.sender,
        typeof turn === "string" ? history.beforeTurn(turn) : history.document,
        tabs?.active,
      ),
    );
    // The steps of an answer of the agent taken back as one step, which redo brings
    // back as one; with the steps that came after it only where the user said so.
    ipcMain.handle("undo-turn", (_event, turn: unknown, all: unknown) =>
      typeof turn === "string"
        ? undoAnswer(turn, all === true)
        : { undone: 0, later: 0 },
    );
    ipcMain.handle("redo-turn", (_event, turn: unknown) => {
      const redone = typeof turn === "string" && history.redoTurn(turn);
      if (redone) {
        changed(history.document);
      }
      return redone;
    });
    // Undo and redo take the newest step, whoever made it, by hand or an agent.
    const step = (command: "undo" | "redo") => {
      const label = history[command]();
      if (label !== null) {
        changed(history.document);
      }
      return label;
    };
    for (const command of ["undo", "redo"] as const) {
      ipcMain.handle(command, () => step(command));
    }
    // The phone in the home network, as docs/phone.md says: its page shows the chat and
    // the canvas, and a message of it goes to the window, which sends it as its own.
    const toWindows = (channel: string, payload?: unknown) => {
      for (const window of appWindows()) {
        window.webContents.send(channel, payload);
      }
    };
    // The recipes and templates that a phone runs with a tap, read anew after the user
    // changes them, and where a file of a template changed, looked for every few seconds.
    const shortcuts = cached(
      () => phoneShortcuts(recipes, templates.list()),
      SHORTCUTS_FRESH,
      () => templates.state(),
    );
    // The window runs one as a click there does: null once it did, else why not.
    const askRun = askPage<Omit<PhoneRun, "id">, string | null>(
      ipcMain,
      pageWindow,
      "phone-run",
      (answer) => (typeof answer === "string" ? answer : null),
    );
    const paired = new PairedPhones(paths.phones ?? null);
    const phone = new PhoneControl(
      paired,
      {
        // Every network of the computer, unless a test keeps it to this one.
        host: environment.PROMPTLINE_PHONE_HOST || "0.0.0.0",
        port: Number(environment.PROMPTLINE_PHONE_PORT || PHONE_PORT),
        certificate: (addresses) =>
          phoneCertificate(paths.phoneCertificate ?? null, addresses),
        asset: (name) => {
          try {
            return readFileSync(path.join(paths.renderer, "phone", name));
          } catch {
            return null;
          }
        },
        // While a nesting searches, the drawing as the way that it tries lays it.
        document: () => looking ?? history.document,
        // The photo of the bed as the toggle of the window's status bar shows it.
        photoShown: () => settings.bedPhotoShown,
        chat: () => ({
          log: chatLog,
          working: turn !== null,
          waiting,
          epoch: chatEpoch,
          writing,
        }),
        locale: () => locale,
        photo: (key) => photoOf(history.document, key),
        // The pictures of the canvas and the photo of the bed, small for the phone.
        shrink: phoneShrinker(electron.nativeImage),
        picture: (key, small) => shownPictures.get(key, chatLog, small),
        // A file that the chat offers, such as a guide as a PDF, as the window reads it.
        file: (file) => {
          try {
            return attached.read(file);
          } catch {
            return null;
          }
        },
        // An assembly guide of the chat, which the phone shows step by step.
        guide: (file) => keptGuideOf(file),
        prompt: (prompt, files, objects) => {
          const contents = appWindow()?.webContents;
          // Without a page that hears it, as where macOS runs the app on without a
          // window, the message went nowhere, and the phone took it for sent.
          if (!contents || contents.isLoading() || contents.isCrashed()) {
            return false;
          }
          contents.send("phone-prompt", { prompt, files, objects });
          return true;
        },
        stop: stopTurn,
        undo: () => step("undo"),
        redo: () => step("redo"),
        live: phoneLive ?? undefined,
        extras: () => ({
          turn: openTurn,
          turns: history.turns(),
          laser: laser?.status().paired ?? false,
          live: live ? phoneLiveState(live, phoneAsked) : null,
          tabs: (({ active, tabs }) => ({ active, list: tabs }))(tabbed.list()),
          shortcuts: shortcuts.get(),
          plate: opened.plate,
          ...(() => {
            // The step of the test of the devices, to read beside the machine.
            const test = deviceTests.step();
            return test ? { test } : {};
          })(),
          ...(() => {
            const jobs = jobsHere();
            return jobs.length > 0 ? { jobs } : {};
          })(),
          pictures: {
            style: settings.pictureStyle,
            clear: settings.pictureClear,
            reference: history.document.styleReference
              ? {
                  src: history.document.styleReference.src,
                  on: history.document.styleReference.off !== true,
                }
              : null,
          },
        }),
        act: async (action) => {
          // The answer to the step of the test of the devices, for the step it shows.
          if (action.type === "device-test") {
            const { answer, note } = action;
            const step = deviceTests.step();
            if (step?.test !== action.test || step.at !== action.at) {
              return { ok: false };
            }
            deviceTests.act({ do: "answer", answer, note });
            return { ok: true };
          }
          // A job of pictures cancelled on the phone, as its button in the window does.
          if (action.type === "cancel-pictures") {
            return { ok: pictureJobs.cancel(action.id) };
          }
          // The style and the background of new pictures, chosen on the phone.
          if (action.type === "picture-style") {
            changeSettings({
              pictureStyle: action.style,
              pictureClear: action.clear,
            });
            return { ok: true };
          }
          if (action.type === "style-reference") {
            if ("key" in action) {
              const slide = slideOf(chatLog, { key: action.key });
              return { ok: slide ? changeStyle({ file: slide.path }) : false };
            }
            return { ok: changeStyle(action) };
          }
          // One spot of a picture of a slideshow remade, as under the chosen one in the
          // window: a job of the picture model, which the chat shows.
          if (action.type === "region-edit") {
            const slide = slideOf(chatLog, { key: action.key });
            if (!slide) {
              return { ok: false, message: text("region.gone") };
            }
            const started = await changeRegion({
              file: slide.path,
              mask: new Uint8Array(Buffer.from(action.mask, "base64")),
              prompt: action.prompt,
            });
            return "job" in started
              ? { ok: true }
              : { ok: false, message: text(`region.${started.problem}`) };
          }
          // A picture of a slideshow chosen on the phone: the window sends the choice
          // as if it was clicked there.
          if (action.type === "choose") {
            const slide = slideOf(chatLog, { key: action.key });
            const window = appWindow();
            if (!slide || !window) {
              return { ok: false };
            }
            window.webContents.send("phone-prompt", {
              prompt: "",
              files: [],
              objects: [],
              choice: slide.path,
            });
            return { ok: true };
          }
          // A recipe or a template with one tap, which the window runs.
          if (action.type === "run") {
            const { kind, shortcut, values } = action;
            const why = await askRun({ kind, shortcut, values });
            return why === null
              ? { ok: true }
              : {
                  ok: false,
                  message: typeof why === "string" ? why : why.unavailable,
                };
          }
          // A photo of the bed by the far camera of the X1, under the drawing.
          if (action.type === "bed-photo") {
            const shot = await deviceWork.run(() => phoneLaser?.photograph());
            return shot?.ok
              ? { ok: true }
              : { ok: false, message: shot?.message ?? "" };
          }
          // Another project: refused while an agent works, as in the window.
          if (action.type === "tab") {
            return action.id === tabbed.list().active ||
              tabbed.select(action.id)
              ? { ok: true }
              : { ok: false, message: text("phone.tabRefused") };
          }
          // The steps of an answer taken back from the phone as one, or brought
          // back: the window's chat follows the history.
          if (action.type === "undo-answer") {
            const { undone, later } = undoAnswer(action.turn, action.all);
            return undone > 0 ? { ok: true } : { ok: false, later };
          }
          if (action.type === "redo-answer") {
            const redone = history.redoTurn(action.turn);
            if (redone) {
              changed(history.document);
            }
            return { ok: redone };
          }
          // The bar of the last answer closed: its steps stay.
          const open = openTurn;
          openTurn = null;
          return { ok: open !== null };
        },
        before: () => (openTurn ? history.beforeTurn(openTurn.turn) : null),
        // The drawing as it looks lasered, as the window draws it for the order.
        look: async () => {
          const document = history.document;
          // A look, not an export: its pictures at the size that it shows them.
          const picture = await askPicture(document, lookDpi(document), true, {
            shrunk: true,
          });
          return picture instanceof Uint8Array ? picture : null;
        },
        // Reckoned beside the app, as a large plate takes a moment.
        time: () =>
          work.run("plateTime", {
            document: leanDocument(history.document),
            at: opened.plate,
            machines: settings.machines,
          }),
        // The design as a 3D model, as the window's 3D view takes it.
        model: () => solidModel(history.document, materials.list()),
      },
      () => toWindows("phone-changed"),
    );
    ipcMain.handle("phone-status", (_event, pairs: unknown) =>
      phone.status(pairs !== false),
    );
    ipcMain.handle("phone-set", async (_event, on: unknown) => {
      const status =
        typeof on === "boolean" ? await phone.set(on) : phone.status();
      toWindows("phone-changed");
      return status;
    });
    ipcMain.handle("phone-remove", (_event, id: unknown) =>
      typeof id === "string" ? phone.remove(id) : phone.status(),
    );
    phones = phone;
    void phone.resume();
    // The push of Home Assistant, as the agent ends its turn while the user is away:
    // no window in front and no page of a phone. The sheet of the phone sets where it
    // goes; the token stays in the keychain.
    const notifyStatus = (): NotifyStatus => ({
      url: paired.notify?.url ?? "",
      service: paired.notify?.service ?? "",
      token: keys.get("homeassistant") !== null,
      keychain: keys.available(),
    });
    const pushTurn = () => {
      const home = paired.notify;
      const token = keys.get("homeassistant");
      if (
        home &&
        token &&
        !BrowserWindow.getFocusedWindow() &&
        !phone.watching()
      ) {
        void pushNote(
          fetch,
          home,
          token,
          turnNote(chatLog.entries, text),
          phone.link(),
        );
      }
    };
    ipcMain.handle("phone-notify", notifyStatus);
    ipcMain.handle("phone-notify-set", (_event, raw: unknown) => {
      // Nothing: the push goes nowhere, and the token leaves the keychain.
      if (raw === null) {
        paired.setNotify(null);
        keys.remove("homeassistant");
        return notifyStatus();
      }
      const home = homeAssistantOf(raw);
      if (!home) {
        return { refused: "address" };
      }
      const token = (raw as { token?: unknown }).token;
      if (typeof token === "string" && token.trim()) {
        const saved = keys.set("homeassistant", token);
        if (saved !== "saved") {
          return { refused: saved };
        }
      }
      paired.setNotify(home);
      return notifyStatus();
    });
    // A push to try it: null once Home Assistant took it, else why not.
    ipcMain.handle("phone-notify-test", async () => {
      const home = paired.notify;
      const token = keys.get("homeassistant");
      return home && token
        ? pushNote(
            fetch,
            home,
            token,
            {
              title: text("phone.noteTestTitle"),
              message: text("phone.noteTest"),
            },
            phone.link(),
          )
        : text("phone.notifyMissing");
    });
    const dialogs = electronDialogs(
      dialog,
      appWindow,
      text,
      pageAlerts(ipcMain),
      paths.confirmPreload
        ? windowConfirms({
            ipc: ipcMain,
            accent: () => accentColor(systemPreferences),
            scale: scaleNow,
            locale: () => locale,
            open: (owner) =>
              new BrowserWindow({
                ...confirmBounds(owner.getBounds(), scaleNow()),
                parent: owner,
                modal: true,
                show: false,
                frame: false,
                resizable: false,
                minimizable: false,
                maximizable: false,
                fullscreenable: false,
                skipTaskbar: true,
                useContentSize: true,
                title: "Promptline",
                backgroundColor: nativeTheme.shouldUseDarkColors
                  ? "#28282c"
                  : "#f6f6f8",
                webPreferences: {
                  preload: paths.confirmPreload as string,
                  contextIsolation: true,
                  nodeIntegration: false,
                  sandbox: true,
                  webSecurity: true,
                },
              }),
          })
        : undefined,
    );
    project = new Project(
      history,
      dialogs,
      app.getVersion(),
      changed,
      text,
      askPicture,
      chatHolder,
      pageKerf(askGeometry),
      (file) =>
        openInXtool(
          file,
          platform,
          environment,
          existsSync,
          launchDetached,
          text,
        ),
      () => paths.sample?.[locale] ?? null,
      work,
    );
    project.modules = () => modulesOf(settings);
    // A layer that a step adds for the laser takes the power of the drawing's material.
    history.completed = (document, operations) =>
      withMaterialValues(
        document,
        operations,
        modulesOn(document.artboard, modulesOf(settings)),
        materials.list(),
      );
    // A project just opened goes to the window as the thread read it, and what the
    // thread worked out ahead of it follows, which the window then needn't work out.
    project.opened = (document, json) => feed.opened(document, json);
    project.ahead = (worked) => {
      for (const window of appWindows()) {
        window.webContents.send("opened-ahead", worked);
      }
    };
    // What the machine does with a file that came in shows over the canvas.
    project.imported = (file) => {
      for (const window of appWindows()) {
        window.webContents.send("imported", file);
      }
    };
    // An export waits for the pictures that are being brought to 500 pixels per inch.
    project.settled = () => ppi.settled(PPI_EXPORT_WAIT);
    project.convertWebp = convertWebp;
    // A picture with print passes on the O1 read as a PNG, or a JPEG by Electron's codec.
    project.decodePicture = pictureDecoder(electron.nativeImage);
    if (paths.written) {
      project.written = writtenFiles(paths.written);
    }
    if (paths.versions) {
      const versions = versionsIn(paths.versions, platform);
      project.versions = {
        ...versions,
        saved: async (file, bytes) => {
          await versions.saved(file, bytes);
          barOf = undefined;
        },
      };
    }
    project.when = (time) => timeText(time, locale);
    const opened = project;
    // The file of the project, saved first where it has none, for a model of SolidCraft
    // that goes beside it; an error for the agent where the user cancels.
    const savedFirst = async (): Promise<string> => {
      const file = await opened.saveFirst(text("solidcraft.saveFirst"));
      if (!file) {
        throw new DocumentError(
          "The project has no file, and the user didn't save it: the 3D model goes beside the project, so ask the user to save it first.",
        );
      }
      return file;
    };
    // Each document in a tab: a new one, one opened and the sample come in a tab of
    // their own, unless the tab worked on is new as it began; an agent at work keeps
    // its tab, and so does a device that brings a photo or a scan for it.
    const tabbed = new Tabs(
      history,
      opened,
      chatHolder as ChatHolder,
      () => startOf(settings),
      () => changed(history.document),
      () => turn !== null || deviceWork.keepsTab(),
      // A project given while the agent works, as by a double click, opens after.
      () => noteInChat(text("tabs.opensLater")),
      platform,
    );
    tabs = tabbed;
    atStake = () =>
      tabbed.dirty ||
      turn !== null ||
      pictureJobs.running().length > 0 ||
      moving();
    // One question at a time, which a second click on the button of the window waits for.
    let asking: Promise<boolean> | null = null;
    const askToGo = async (): Promise<boolean> => {
      const running = {
        agent: turn !== null,
        pictures: pictureJobs.running().length > 0,
        device: moving(),
      };
      if (running.agent || running.pictures || running.device) {
        if (!(await dialogs.stopWork(running))) {
          return false;
        }
        // The agent ends before the tabs show one after the other, so that no late step
        // of it goes into the project of another.
        stopTurn();
        await atRest(STOP_WAIT);
        // A device brings its head home first, which the window says while it waits.
        if (moving()) {
          showDepth({ kind: "closing" });
          await headHome();
          showDepth(null);
        }
      }
      if (!(await tabbed.mayLeave())) {
        return false;
      }
      // A message of a phone may have set the agent to work while the window asked.
      if (turn !== null || moving()) {
        return askToGo();
      }
      for (const { id } of pictureJobs.running()) {
        pictureJobs.cancel(id);
      }
      return true;
    };
    mayGo = () => {
      asking ??= askToGo().finally(() => {
        asking = null;
      });
      return asking;
    };
    // The drawing that the app starts with, empty, in the tab that shows first.
    photoSeen.tab = tabbed.active;
    // What opening in xTool Studio came to, in the chat of the window, as the agent's
    // answer says it for the agent: the alignment marks that the O1's file got for the
    // X1 or the C1, and why, and a new state in a new tab beside the tab of the state
    // before.
    const sayOpened = (went: XtoolOpened | null) => {
      if (went?.marks) {
        noteInChat(marksNoteText(went.marks, locale));
      }
      if (went?.earlier) {
        noteInChat(
          text("xtool.newTab", {
            tab: went.tab,
            earlier: went.earlier,
          }),
        );
      }
    };
    // The prints of a picture on the O1 from the stack of the window: one print or all
    // opened in xTool Studio, or the picture laid onto its print on the scan, as a step.
    ipcMain.handle("print-pass", async (_event, ask: unknown) => {
      const request = (ask ?? {}) as Record<string, unknown>;
      if (request.do === "open") {
        const pass =
          typeof request.pass === "number" &&
          Number.isInteger(request.pass) &&
          request.pass >= 0
            ? request.pass
            : undefined;
        // On a plate that several devices make, each print is a step of its own, which
        // opens as the bar of the steps opens it; all of them, the plate's next step.
        const document = history.document;
        const next = nextOfPlate(document, opened.plate);
        const step =
          next && pass !== undefined
            ? stepOfPrint(document, opened.plate, pass)
            : next;
        if ((next && !step) || (step && !(await opensNow(step.key)))) {
          return false;
        }
        const went = step
          ? await openStep(stepHost(), step.key)
          : await opened.openInXtool(undefined, undefined, pass);
        sayOpened(went);
        return went !== null;
      }
      const picture =
        typeof request.id === "string"
          ? history.document.objects[request.id]
          : undefined;
      if (request.do !== "align" || picture?.kind !== "image") {
        return null;
      }
      const found = await ownDrawing.own(alignedToScan)(
        history.document,
        picture,
        opened.decodePicture,
        work,
      );
      if ("problem" in found) {
        return found;
      }
      changed(
        history.commit({
          label: "Align to the print",
          author: { kind: "user" },
          operations: [
            {
              type: "update-object",
              id: picture.id,
              patch: { transform: found.transform },
            },
          ],
        }),
      );
      return {
        dx: found.dx,
        dy: found.dy,
        turn: found.turn,
        residual: found.residual,
      };
    });
    /** Opens the project of a file: in a tab, and in the one that has it already where one does. */
    const openFile = (file: string): Promise<boolean> =>
      tabbed.open((place) => opened.open(file, place), file);
    const runCommand = async (command: AppCommand): Promise<boolean> => {
      if (TAB_COMMANDS.includes(command as TabCommand)) {
        return tabbed.run(command as TabCommand);
      }
      if (command === "new") {
        return tabbed.run("new-tab");
      }
      if (command === "open") {
        const file = await dialogs.open();
        return file ? openFile(file) : false;
      }
      if (command === "sample") {
        return tabbed.open((place) => opened.openSample(place));
      }
      if (command === "open-in-xtool") {
        // A plate that several devices make opens its next step, alone on its device.
        const next = nextOfPlate(history.document, opened.plate);
        // A new state in a new tab of xTool Studio beside the tab of the state before,
        // which the chat of the window says, as the agent's answer says it for the agent.
        const went = next
          ? await openStep(stepHost(), next.key)
          : await opened.openInXtool();
        sayOpened(went);
        return went !== null;
      }
      if (command === "save-xtool") {
        // The folder of the files, shown where they went, as an order's.
        const files = await opened.saveXtool();
        for (const marks of opened.savedMarks) {
          noteInChat(marksNoteText(marks, locale));
        }
        if (files) {
          electron.shell.showItemInFolder(files[0] as string);
        }
        return files !== null;
      }
      return opened.run(command as ProjectCommand);
    };
    const run = (command: AppCommand) => {
      // The page asks for an import itself, so that it selects what came in.
      const window = command === "import" ? appWindow() : null;
      if (window) {
        window.webContents.send("menu-command", "import");
        return;
      }
      void runCommand(command);
    };
    // The projects opened or saved last, for the menu Open Recent; one that is gone
    // leaves it when it can't be opened.
    const remember = (files: string[]) => {
      recent = files;
      const file = paths.recent;
      if (file) {
        kept(() => writeRecent(file, files));
      }
      setMenuBar();
    };
    const recentMenu: RecentMenu = {
      get files() {
        return recent;
      },
      open: (file) =>
        void openFile(file).then((done) => {
          if (!done && !existsSync(file)) {
            remember(withoutRecent(recent, file));
          }
        }),
      clear: () => remember([]),
      get versions() {
        const { file } = opened;
        return paths.versions
          ? (file ? opened.versions.of(file) : []).map((version) => ({
              label: opened.when(version.saved),
              open: () =>
                void tabbed.open((place) =>
                  opened.openVersion(file as string, version, place),
                ),
            }))
          : undefined;
      },
    };
    // The projects opened last, which the start page offers; only one of them opens.
    ipcMain.handle("recent-files", () =>
      recent.map((file) => ({
        file,
        name: path.basename(file).replace(/\.promptline$/i, ""),
      })),
    );
    ipcMain.handle("open-recent", (_event, file: unknown) => {
      if (typeof file === "string" && recent.includes(file)) {
        recentMenu.open(file);
      }
    });
    // A file dropped onto the window: a project opens in a tab, as Open does, a drawing or
    // a picture comes into the document, as Import does, and a model of 3D waits in the
    // sheet that takes it apart.
    const takeDropped = (file: string) => {
      if (OPENED_FILE.test(file)) {
        return openFile(file);
      }
      return (
        droppedModel(file) ?? (IMPORTED_FILE.test(file) && opened.import(file))
      );
    };
    ipcMain.handle("drop-file", (_event, file: unknown) =>
      typeof file === "string" && path.isAbsolute(file)
        ? takeDropped(file)
        : false,
    );
    // The recipes of the chat, which hold for every project.
    let recipes: Recipe[] = paths.recipes ? readRecipes(paths.recipes) : [];
    const keepRecipes = (next: Recipe[]) => {
      recipes = next;
      shortcuts.clear();
      if (paths.recipes) {
        writeRecipes(paths.recipes, recipes);
      }
      return recipes;
    };
    ipcMain.handle("recipes", () => recipes);
    ipcMain.handle("recipe-save", (_event, raw: unknown) => {
      const recipe = recipeFrom({
        ...((raw ?? {}) as object),
        id: randomUUID(),
      });
      return recipe ? keepRecipes(withRecipe(recipes, recipe)) : recipes;
    });
    ipcMain.handle("recipe-delete", (_event, id: unknown) =>
      keepRecipes(recipes.filter((recipe) => recipe.id !== id)),
    );
    // The user's library of materials, which holds for every project: listed, a material
    // saved, deleted, Promptline's brought back, and an example photo kept from the
    // photo of the bed or from a picture file. A change answers with the library after
    // it, or why it didn't happen, and each window hears of it, an agent's too.
    materials.onChange((view) => {
      for (const window of appWindows()) {
        window.webContents.send("materials", view);
      }
    });
    const changingMaterials = (change: () => void) => {
      try {
        change();
        return materials.view();
      } catch (error) {
        return { refused: (error as Error).message };
      }
    };
    ipcMain.handle("materials", () => materials.view());
    // The material of a drawing that nobody changed yet: a part of the empty drawing, so
    // that it asks about no changes as it closes. False for any other drawing.
    ipcMain.handle("start-material", (_event, id: unknown) => {
      const { document } = history;
      const chosen = withStartMaterial(document, id as string);
      const taken = chosen !== document && opened.translate(document, chosen);
      if (taken) {
        changed(history.document);
      }
      return taken;
    });
    ipcMain.handle("material-save", (_event, raw: unknown) =>
      changingMaterials(() => materials.save(raw)),
    );
    // A new material starts from the values of the one shown, else from none, and
    // says its id, so that the sheet shows it.
    ipcMain.handle("material-add", (_event, name: unknown, from: unknown) => {
      let added = "";
      const view = changingMaterials(() => {
        const base = materials.list().find((each) => each.id === from) ?? {
          thickness: 3,
          laser: {},
        };
        added = materials.add(String(name), startOfMaterial(base)).id;
      });
      return "refused" in view ? view : { ...view, added };
    });
    ipcMain.handle("material-delete", (_event, id: unknown) =>
      changingMaterials(() => materials.remove(String(id))),
    );
    ipcMain.handle("materials-restore", () =>
      changingMaterials(() => materials.restore()),
    );
    ipcMain.handle("material-sample", (_event, id: unknown, request: unknown) =>
      changingMaterials(() => {
        const asked = (request ?? {}) as Record<string, unknown>;
        if (asked.bytes instanceof Uint8Array) {
          materials.sampleFromFile(String(id), asked.bytes);
        } else {
          // The box marked on the canvas, where the photo lies under its plate.
          materials.sampleFromBed(
            String(id),
            canvasBed(history.document),
            markedBox(asked.box),
          );
        }
      }),
    );
    // The user's templates, which hold for every project: listed with their fields and
    // pictures, the selection or the drawing kept as one, renamed and deleted. A
    // change answers with the templates after it, or why it didn't happen.
    const listed = () => templates.list().map(templateView);
    const changing = (change: () => void) => {
      try {
        change();
        shortcuts.clear();
        return listed();
      } catch (error) {
        return { refused: (error as Error).message };
      }
    };
    ipcMain.handle("templates", listed);
    ipcMain.handle("template-save", (_event, name: unknown, ids: unknown) =>
      changing(() => {
        templates.save(
          String(name),
          templateOf(
            history.document,
            Array.isArray(ids) ? ids.map(String) : [],
          ),
        );
      }),
    );
    ipcMain.handle("template-rename", (_event, id: unknown, name: unknown) =>
      changing(() => {
        templates.rename(String(id), String(name));
      }),
    );
    ipcMain.handle("template-delete", (_event, id: unknown) =>
      changing(() => {
        templates.remove(String(id));
      }),
    );
    // The page asks for the title, runs a command of the menu File, or opens the menu
    // under its button.
    ipcMain.handle("project", async (_event, command: unknown) => {
      if (
        PROJECT_COMMANDS.includes(command as ProjectCommand) ||
        TAB_COMMANDS.includes(command as TabCommand)
      ) {
        await runCommand(command as AppCommand);
      }
      return opened.title;
    });
    // The tab bar: the tabs, and a tab chosen or closed by its id.
    ipcMain.handle("tabs", () => tabbed.list());
    ipcMain.handle("tab-select", (_event, id: unknown) =>
      typeof id === "number" ? tabbed.select(id) : false,
    );
    ipcMain.handle("tab-close", (_event, id: unknown) =>
      typeof id === "number" ? tabbed.close(id) : false,
    );
    // The menu of a tab and a drag in the tab bar: a copy, the others closed, a move.
    ipcMain.handle(
      "tab-action",
      (_event, action: unknown, id: unknown, index: unknown) => {
        if (typeof id !== "number") {
          return false;
        }
        if (action === "duplicate") {
          return tabbed.duplicate(id);
        }
        if (action === "close-others") {
          return tabbed.closeOthers(id);
        }
        return action === "move" && typeof index === "number"
          ? tabbed.move(id, index)
          : false;
      },
    );
    // The selection alone, which the page names, exported as the menu File does.
    ipcMain.handle("export-selection", async (_event, ids: unknown) =>
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.every((id) => typeof id === "string")
        ? opened.export(ids)
        : false,
    );
    ipcMain.handle("file-menu", (event, x: unknown, y: unknown) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      Menu.buildFromTemplate(
        appMenu(
          run,
          () => window?.webContents.send("open-settings"),
          () => window?.webContents.send("menu-command", "shortcuts"),
          text,
          recentMenu,
          checkUpdates,
          () => window?.webContents.send("menu-command", "devices"),
          () => window?.webContents.send("menu-command", "report-problem"),
          () => window?.webContents.send("menu-command", "prepare-order"),
          () => window?.webContents.send("menu-command", "phone"),
          () => window?.webContents.send("menu-command", "materials"),
          solid
            ? () => window?.webContents.send("menu-command", "solidcraft")
            : undefined,
        ),
      ).popup({
        ...(window ? { window } : {}),
        x: Math.round(Number(x) * scaleNow()) || 0,
        y: Math.round(Number(y) * scaleNow()) || 0,
      });
    });
    // The context menu of the canvas, whose items the page chooses.
    ipcMain.handle("context-menu", (event, items: unknown) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      Menu.buildFromTemplate(
        nativeItems(items, (id) => event.sender.send("menu-command", id)),
      ).popup(window ? { window } : {});
    });
    // The menu bar of macOS, in the language of the moment; elsewhere none.
    const setMenuBar = () =>
      Menu.setApplicationMenu(
        platform === "darwin"
          ? Menu.buildFromTemplate(
              menuBar(
                run,
                () => appWindow()?.webContents.send("open-settings"),
                text,
                recentMenu,
                checkUpdates,
                () => appWindow()?.webContents.send("menu-command", "devices"),
                () =>
                  appWindow()?.webContents.send(
                    "menu-command",
                    "report-problem",
                  ),
                () =>
                  appWindow()?.webContents.send(
                    "menu-command",
                    "prepare-order",
                  ),
                () => appWindow()?.webContents.send("menu-command", "phone"),
                () =>
                  appWindow()?.webContents.send("menu-command", "materials"),
                solid
                  ? () =>
                      appWindow()?.webContents.send(
                        "menu-command",
                        "solidcraft",
                      )
                  : undefined,
              ),
            )
          : null,
      );
    setMenuBar();
    // The clipboard of the system, which other drawing programs share.
    ipcMain.handle("read-clipboard", () =>
      readClipboard(clipboard, takesDropped),
    );
    /** What the clipboard holds; nothing where it can't be read. */
    const onClipboard = () => clipboard.read().catch(() => []);
    // A file copied in a file manager, by its place among those that read-clipboard
    // named, comes in as one dropped onto the window does.
    ipcMain.handle("paste-file", async (_event, at: unknown) => {
      const files = await clipboardFiles(await onClipboard(), takesDropped);
      const file = typeof at === "number" ? files[at] : undefined;
      return file !== undefined && takeDropped(file);
    });
    // The data of a PDF that the clipboard holds comes in as an import does.
    ipcMain.handle("paste-pdf", async () => {
      const pdf = await clipboardPdf(await onClipboard());
      return pdf !== null && opened.pastePdf(pdf);
    });
    ipcMain.handle("write-clipboard", (_event, svg: unknown) =>
      writeClipboard(clipboard, (payloads) => new ClipboardItem(payloads), svg),
    );
    // A text of the chat, such as a reply of the agent, as plain text.
    ipcMain.handle("copy-text", (_event, text: unknown) =>
      copyText(clipboard, text),
    );
    // The fonts of the system, and a font file that the user loads.
    ipcMain.handle("fonts", () => fonts.families());
    // The main process keeps each font it reads, for the texts along a curve, but not
    // those that the list of the fonts only previews: hundreds of them take gigabytes,
    // and reading one of Chinese holds everything up for a second.
    ipcMain.handle("font-bytes", async (_event, family: unknown, listed) => {
      const bytes = await fonts.bytes(family);
      if (typeof family === "string" && listed !== true) {
        learnFont(family, bytes);
      }
      return bytes;
    });
    ipcMain.handle("load-font", async (event) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const options = {
        properties: ["openFile" as const],
        filters: [
          { name: text("fonts.kind"), extensions: ["ttf", "otf", "woff"] },
        ],
      };
      const chosen = await (window
        ? dialog.showOpenDialog(window, options)
        : dialog.showOpenDialog(options));
      const file = chosen.canceled ? undefined : chosen.filePaths[0];
      if (!file) {
        return null;
      }
      const bytes = await readFile(file).catch(() => null);
      const loaded = loadedFont(
        bytes && new Uint8Array(bytes),
        path.basename(file),
        text,
      );
      return typeof loaded === "string" ? { why: loaded } : loaded;
    });
    ipcMain.handle("appearance", () => ({
      accent: accentColor(systemPreferences),
      platform,
    }));
    // One new document to work on; the sample opens from its start page or the menu.
    // A copy that a crash left is offered back once the page shows; the changes are
    // kept every two minutes from then on.
    const left = recovery?.load() ?? null;
    copyWaits = left !== null;
    // The projects given to open, once the page shows and a copy that a crash left
    // was offered back, which would take the place of a project opened before.
    const openGiven = () => given.ready(openFile);
    const keepCopy = recovery ? recoveryKeeper(recovery) : null;
    const version = app.getVersion();
    const keep = async () => {
      if (!copyWaits) {
        await keepCopy?.({
          get dirty() {
            return tabbed.dirty;
          },
          // The same documents and chats as in the copy before need no new one.
          get parts() {
            return tabbed.unsavedParts();
          },
          packed: () => tabbed.packed(version, work),
        });
      }
    };
    if (keepCopy) {
      every(() => void keep(), RECOVERY_INTERVAL);
    }
    /**
     * Offers the copy back. What the user doesn't want back, or what can't be read,
     * stays under another name; what comes back is kept anew at once, before the copy
     * that it came from goes, as what broke the app before may break it again.
     */
    const offerCopy = async (store: RecoveryStore, copy: Uint8Array) => {
      if (!(await dialogs.recover())) {
        // A window closed without an answer leaves the copy for the next one.
        if (appWindow()) {
          store.setAside();
          copyWaits = false;
        }
        return;
      }
      let broken = 0;
      let restored = 0;
      for (const packed of unpackTabs(copy)) {
        try {
          // Each tab with changes comes back in a tab of its own, read off the main
          // process, as a large project takes long to read.
          const { document, chat } = await work.run("unpack", packed);
          // Where the user set an agent to work or opened a file meanwhile, it waits for
          // that: put into the tab at once, it took the place of what was there.
          await tabbed.open(async () => {
            opened.restore(document, chat);
            return true;
          });
          restored += 1;
        } catch (error) {
          broken += 1;
          console.warn("A copy of the changes was broken:", error);
        }
      }
      copyWaits = false;
      if (broken === 0) {
        await keep();
      } else {
        const kept = store.setAside(restored > 0);
        await keep();
        await dialogs.failed(
          text("file.notRestored"),
          text("file.notRestoredDetail", { file: kept }),
        );
      }
    };
    /** Says once which files of the app's data were broken and are put aside. */
    const sayPutAside = async () => {
      const files = filesPutAside();
      if (files.length > 0) {
        await dialogs.warned(
          text("file.putAside"),
          text("file.putAsideDetail", { files: files.join(", ") }),
        );
      }
    };
    pageShows = () =>
      void (async () => {
        if (recovery && left && copyWaits) {
          await offerCopy(recovery, left);
        }
        await sayPutAside();
      })().finally(openGiven);
    openWindow();
    started = true;
    app.on("activate", () => {
      if (!appWindow()) {
        openWindow();
      }
    });
    // An installed app looks for a newer release on GitHub, by the latest*.yml that
    // every release attaches, at its start and every few hours, as the settings allow;
    // the window says what it found, and the user downloads it.
    const look = () => {
      if (settings.checkForUpdates) {
        void updates.check();
      }
    };
    look();
    every(look, UPDATE_INTERVAL);
  });
}
