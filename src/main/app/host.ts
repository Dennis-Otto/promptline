/**
 * What the parts of the app work with: what startApp was given, the windows of the drawing,
 * and what changes while the app runs. startApp starts one part after the other, and hands
 * each what the parts before it made.
 */

import type * as Electron from "electron";
import type { KnownLimits } from "../../shared/agent-usage.ts";
import type { Attachment } from "../../shared/attachments.ts";
import type { ChatAgent, ChatLog, LoggedChip } from "../../shared/chat-log.ts";
import type { DepthLook } from "../../shared/depth-look.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
import type { Locale, Text } from "../../shared/i18n.ts";
import type { OrderHere } from "../../shared/orders/page.ts";
import type { PhoneLiveAsk, PhoneWaiting } from "../../shared/phone.ts";
import type { Recipe } from "../../shared/recipes.ts";
import type { Settings } from "../../shared/settings.ts";
import type { SpeechKind } from "../../shared/speech/kinds.ts";
import type { ClaudeChat, Spawn } from "../agents/claude.ts";
import type { SetupStep } from "../agents/setup.ts";
import type { Steering } from "../agents/steer.ts";
import type { atommAccount } from "../atomm-account.ts";
import type { Cutter } from "../c1/cutter.ts";
import type { CompactCodec, PictureCodec } from "../chat-pictures.ts";
import type { electronDialogs } from "../dialogs.ts";
import type { Tabs } from "../document-tabs.ts";
import type { GivenFiles } from "../given-files.ts";
import type { KeptGuide } from "../guide-pdf.ts";
import type {
  IsnetModel,
  LinesModel,
  SamModel,
  TextModel,
  TriposrModel,
} from "../image3d-model.ts";
import type { Shelves } from "../library/record-store.ts";
import type { MaterialStore } from "../material-store.ts";
import type { McpOptions, RunningMcp } from "../mcp/server.ts";
import type { BedLaser, OrdersHost, ResultsHost } from "../mcp/workspace.ts";
import type { Printer } from "../o1/printer.ts";
import type { PhonePictureCodec } from "../phone/canvas-pictures.ts";
import type { PhoneControl } from "../phone/control.ts";
import type { PhotoCodec } from "../picture-photo.ts";
import type { PassCodec } from "../print-passes.ts";
import type { Problems } from "../problems.ts";
import type { ChatHolder, Project } from "../project.ts";
import type { ProviderKeys } from "../provider-keys.ts";
import type { RecoveryStore } from "../recovery.ts";
import type { SolidcraftHost } from "../solidcraft/build.ts";
import type { SpeechModel } from "../speech-model.ts";
import type { Updater } from "../updates.ts";
import type { webBrowser } from "../web/browser.ts";
import type { Work } from "../work/jobs.ts";
import type { HeadMove, Laser } from "../x1/laser.ts";
import type { LiveHost } from "../x1/live-ipc.ts";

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
  /** The folder of the shelves of records, such as the blanks and the orders; without it, they stay in memory. */
  shelves?: string;
  /** The file of what this computer remembers of the shared library; without it, it stays in memory. */
  sharing?: string;
  /** The folder of the versions that a later one of another computer took the place of; without it, none is kept. */
  sharingAside?: string;
  /** The folder of the names drawn into designs; without it, they stay in memory. */
  drawnNames?: string;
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

/**
 * What changes while the app runs and more than one of its parts reads, and what a part
 * uses that starts after it: each is there once its part has started, before the window opens.
 */
export interface Current {
  /** How large the words and the buttons of the window are, in percent, by the settings. */
  uiScale: number;
  /**
   * Whether the copy that a crash left still waits for the user's answer: until then,
   * neither a window that closes nor the next copy takes its place.
   */
  copyWaits: boolean;
  /** Whether the user let everything go, so that the window closes without a question. */
  leaving: boolean;
  /** Whether the whole app is to end, as by Cmd+Q, which a question of the window holds up. */
  quitting: boolean;
  /** Whether closing would lose changes or stop work, once the app is ready. */
  atStake: () => boolean;
  /** Asks the user about what is at stake: whether all of it may go. */
  mayGo: () => Promise<boolean>;
  /**
   * What a page that shows brings, once the app is ready: the copy, then the projects
   * given.
   */
  pageShows: () => void;
  /** Keeps the copy of the changes at once, rather than with the next of every two minutes. */
  keepCopy: () => void;
  /** The project of the window, once the app is ready. */
  project: Project | undefined;
  /** The documents of the window, each in a tab, once the project is made. */
  tabs: Tabs | undefined;
  /** The chat of the project, which the app keeps once it is ready. */
  chatHolder: ChatHolder | undefined;
  /**
   * Claude Code in one process that waits for the next message of the chat, once the app
   * is ready: it ends with the chat of its tab, with the window and with the app.
   */
  claude: ClaudeChat | null;
  /** The texts of the window in the language of the moment, once the app is ready. */
  windowText: Text;
  /** Whether the app is ready and opened its window, which a project given shows. */
  started: boolean;
  /** TripoSR, whose files the window's worker reads once they are checked. */
  triposr: TriposrModel | undefined;
  /** ISNet, as TripoSR. */
  isnet: IsnetModel | undefined;
  /** The model that draws a picture as lines, as TripoSR. */
  lines: LinesModel | undefined;
  /** SAM, as TripoSR. */
  sam: SamModel | undefined;
  /** The languages that Tesseract reads, as TripoSR. */
  languageData: TextModel | undefined;
  /** The two Whispers, which write down what the user says, as TripoSR. */
  speech: Readonly<Record<SpeechKind, SpeechModel>> | undefined;
  /** The settings of the user: from their file, applied, and changed by the page. */
  settings: Settings;
  /** The language of the texts of the main process, as the settings or the system say. */
  locale: Locale;
  /** The projects opened or saved last, the newest first. */
  recent: string[];
  /** The drawing as the way that a nesting tries now lays it, null while none runs. */
  looking: Document | null;
  /**
   * The pages of the phones, once their server is made: told that the chat or the
   * drawing changed, they get it a moment later, not at their next look.
   */
  phones: PhoneControl | null;
  /** The photo of the bed that the drawing of the tab shown had, by when it was taken. */
  photoSeen: { tab?: number | undefined; taken?: string | undefined };
  /**
   * The file of the project whose earlier versions the menu bar of macOS has; undefined
   * once there are more.
   */
  barOf: string | null | undefined;
  /** The drawing of a job that starts a while after it was asked for, as it starts. */
  startsFor: object | null;
  /** The sign-in at OpenRouter that waits for the browser, if any. */
  signingIn: AbortController | null;
  /** How often the chat asked the phones to show the live view, and whether it goes on. */
  phoneAsked: PhoneLiveAsk;
  /**
   * The chat of the project, which its file keeps: each message and each event of the
   * agent, and the session of Claude Code to go on with.
   */
  chatLog: ChatLog;
  /**
   * The limits of the user's plans as the agents told them last, which the chat shows as
   * it opens.
   */
  knownLimits: KnownLimits;
  /**
   * Counts the chats that took the place of the one before, as of another tab: a phone
   * loads older entries only of the chat that it shows.
   */
  chatEpoch: number;
  /**
   * The last answer of the agent that changed the drawing, by its id, with its steps,
   * which a phone keeps or takes back from its bar; none once the chat goes on, or goes
   * with its tab.
   */
  openTurn: { turn: string; count: number } | null;
  /** The answers of the chat, each by an id of its own, which marks its steps. */
  answers: number;
  /** The turn of the agent that runs, which the stop button of the chat ends. */
  turn: AbortController | null;
  /**
   * The try of the turn that runs, which "Try again" ends, for the turn to send its
   * message once more, where the agent hung.
   */
  attempt: { readonly stop: AbortController; retry: boolean } | null;
  /**
   * The message of the chat that runs: what the user writes meanwhile, which its agent
   * reads at its next step, and how the chat shows each.
   */
  steering: {
    readonly steers: Steering;
    readonly shown: Map<string, { prompt: string; chips: LoggedChip[] }>;
    /** The agent of the message, which gets the files written meanwhile in its way. */
    readonly agent: ChatAgent;
  } | null;
  /**
   * The messages written meanwhile that the agent hasn't read yet, by their ids, as the
   * phones show them; a new list at each change, which the phones look for.
   */
  waiting: readonly (PhoneWaiting & { readonly id: string })[];
  /**
   * The words that the agent writes now, as they stream, which the phones show as the
   * window does; its entry of the chat ends them.
   */
  writing: string;
  /** The recipes of the chat, which hold for every project. */
  recipes: Recipe[];
  /** Sends a drawing that a step changed to each window and to the phones (drawing.ts). */
  changed: (document: Document) => void;
  /**
   * Shows the user how far a model or a device has come, null once it is done
   * (depth.ts).
   */
  showDepth: (look: DepthLook | null) => void;
  /** An assembly guide as a PDF in the chat, which the user downloads (guides.ts). */
  guideInChat: (
    html: string,
    name: string,
    kept?: KeptGuide,
  ) => Promise<string>;
  /** A quote as a PDF in the chat, on a card of its own (guides.ts). */
  quoteInChat: (html: string, name: string) => Promise<string>;
  /** The guides of the chat that keep what they are made of (guides.ts). */
  chatGuides: () => { file: string; name: string }[];
  /** The orders of the user (orders.ts). */
  orders: OrdersHost;
  /** How the user's jobs came out (results.ts). */
  results: ResultsHost;
  /** The order of the project that shows, as its window has it (orders.ts). */
  orderHere: () => OrderHere | null;
  /** Shows the order of the project that shows, where it is another than before (orders.ts). */
  showOrder: (() => void) | undefined;
  /** Asks the user whether a device may move its head (turn.ts). */
  mayMove: (move: HeadMove) => Promise<boolean>;
  /** The server of Promptline Lite (phone.ts). */
  phone: PhoneControl;
  /** Tells the phones that an answer is there (phone.ts). */
  pushTurn: () => void;
  /** The questions and the files that the app asks the user for (project.ts). */
  dialogs: ReturnType<typeof electronDialogs>;
  /** The project, once it is made (project.ts). */
  opened: Project;
  /**
   * The file of the project, saved first where it has none; an error for the agent where
   * the user cancels (project.ts).
   */
  savedFirst: () => Promise<string>;
  /** The tabs, once they are made (project.ts). */
  tabbed: Tabs;
  /** Keeps the projects opened or saved last (files.ts). */
  remember: (files: string[]) => void;
  /** Makes the menu bar of macOS anew, in the language of the moment (menus.ts). */
  setMenuBar: () => void;
}

/** What every part of the app works with. */
export interface AppHost {
  readonly electron: ElectronApi;
  readonly paths: AppPaths;
  readonly platform: NodeJS.Platform;
  readonly history: History;
  readonly environment: NodeJS.ProcessEnv;
  readonly agents: AgentHost | undefined;
  readonly laser:
    | (BedLaser &
        Pick<
          Laser,
          | "status"
          | "discover"
          | "pair"
          | "forget"
          | "capture"
          | "cancelMosaic"
          | "alignCamera"
        >)
    | undefined;
  readonly cutter:
    | Pick<
        Cutter,
        | "status"
        | "discover"
        | "pair"
        | "forget"
        | "lastScan"
        | "picture"
        | "scan"
      >
    | undefined;
  readonly printer:
    | (Pick<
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
        Partial<Pick<Printer, "blanks">>)
    | undefined;
  readonly keys: ProviderKeys;
  readonly problems: Problems;
  readonly work: Work;
  readonly materials: MaterialStore;
  /** The shelves of records of the user's library, which hold for every project. */
  readonly shelves: Shelves;
  readonly live: LiveHost | undefined;
  readonly every: (run: () => void, ms: number) => void;
  readonly mcp: (options: McpOptions) => Promise<RunningMcp>;
  readonly solid: SolidcraftHost | undefined;
  readonly atomm: ReturnType<typeof atommAccount>;
  readonly web: ReturnType<typeof webBrowser>;
  readonly recovery: RecoveryStore | null;
  readonly given: GivenFiles;
  readonly discards: boolean;
  readonly appWindow: () => Electron.BrowserWindow | null;
  readonly appWindows: () => Electron.BrowserWindow[];
  readonly scaleNow: () => number;
  readonly scaleWindow: (window: Electron.BrowserWindow) => void;
  readonly openWindow: () => void;
  readonly current: Current;
}
