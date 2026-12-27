/**
 * The page of the window, as docs/decisions/0028-the-window-follows-apples-human-interface-guidelines.md
 * decides: the canvas fills it, and the toolbar, the tools and the sidebar float above.
 * What decides is here, as plain functions; index.ts wires them to the DOM.
 */

import {
  Bookmark,
  Brush,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Palette,
  Paperclip,
  Pencil,
  Rotate3d,
  Spline,
  X,
} from "lucide";
import type { CutterCalls } from "../main/c1/ipc.ts";
import type { Pasted } from "../main/clipboard.ts";
import type { GuideDraft, GuidePictureChoice } from "../main/guide-edit.ts";
import type { MadeApproval } from "../main/mcp/approval-tools.ts";
import type { AllowedClient, AllowRefusal } from "../main/mcp/clients.ts";
import type { ProductPreview } from "../main/mcp/product-pictures.ts";
import type { PrinterCalls } from "../main/o1/ipc.ts";
import type { SeriesCalls } from "../main/o1/series-ipc.ts";
import type { QuoteAsked, WindowQuote } from "../main/quote.ts";
import type { SolidcraftBuilt } from "../main/solidcraft/ipc.ts";
import type { StillsRequest } from "../main/stills.ts";
import type { UpdateState } from "../main/updates.ts";
import type { LaserCalls } from "../main/x1/ipc.ts";
import type { LiveRequest } from "../main/x1/live-ipc.ts";
import type { KnownLimits, TaskCost } from "../shared/agent-usage.ts";
import type { AskedAlert } from "../shared/alert.ts";
import type {
  GuideEditRefusal,
  GuideSource,
} from "../shared/assembly-guide.ts";
import type {
  Attachment,
  ObjectReference,
  ReferenceKind,
} from "../shared/attachments.ts";
import type { BlankRecord } from "../shared/blanks/blank-record.ts";
import type { Box } from "../shared/camera/samples.ts";
import type { ChatAgent, ChatEntry, ChatLog } from "../shared/chat-log.ts";
import type { ChatMessage } from "../shared/chat-patch.ts";
import type { DepthLook } from "../shared/depth-look.ts";
import type { ScanDevice, ScanProgress } from "../shared/device-scan.ts";
import type { DeviceTestsState, TestAction } from "../shared/device-tests.ts";
import type { CarriedDocument } from "../shared/document/carried.ts";
import type {
  CompareAnswer,
  CompareRequest,
} from "../shared/document/compare.ts";
import type { DrawnNames } from "../shared/document/drawn-names.ts";
import type { HistoryList, TurnState } from "../shared/document/history.ts";
import type { LibraryView } from "../shared/document/material-library.ts";
import type { Material } from "../shared/document/materials.ts";
import type { DepthMethod, Document } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import type {
  AheadMessage,
  DocumentMessage,
} from "../shared/document/patch.ts";
import type { PersonalLayout } from "../shared/document/personal-job.ts";
import type {
  PersonalAsk,
  PersonalLine,
} from "../shared/document/personalize.ts";
import type { TemplateView } from "../shared/document/templates.ts";
import type { ReadText } from "../shared/document/text-read.ts";
import type { KitNote } from "../shared/flat/notes.ts";
import type {
  AskedGeometry,
  AskedPicture,
  GeometryAnswer,
} from "../shared/geometry-request.ts";
import type { GuideUpdate } from "../shared/guide-update.ts";
import {
  formatNumber,
  type Locale,
  MESSAGES,
  type MessageKey,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import type {
  CreditLook,
  KeyProvider,
  KeySaved,
  KeysListed,
  PictureSpendLook,
  SignedIn,
} from "../shared/keys.ts";
import type { SharedLibraryState } from "../shared/library/shared-library.ts";
import type { LimitStop, Progress } from "../shared/limit-stop.ts";
import type { LiveStatus } from "../shared/live.ts";
import type { NameAct, NameAsk, NameLook } from "../shared/name-look.ts";
import type { NestLook, SentLook } from "../shared/nest-look.ts";
import type {
  AgainSaid,
  OrderDraft,
  OrderFields,
  OrderHere,
  OrderSaved,
  OrdersView,
} from "../shared/orders/page.ts";
import type {
  NotifyStatus,
  PhoneFile,
  PhoneRun,
  PhoneStatus,
} from "../shared/phone.ts";
import { formatDollars } from "../shared/picture-models.ts";
import { pictureWhy } from "../shared/picture-why.ts";
import type { Recipe } from "../shared/recipes.ts";
import { shownWords } from "../shared/replies.ts";
import type { Answers, Outcome } from "../shared/results/page.ts";
import type { Result } from "../shared/results/result.ts";
import type { Settings } from "../shared/settings.ts";
import { SIDEBAR_LIMITS } from "../shared/settings.ts";
import type { ModelUpdate } from "../shared/solid/model-delta.ts";
import type { ProductRequest } from "../shared/solid/product.ts";
import type { SpeechKind } from "../shared/speech/kinds.ts";
import type { BookChoice } from "../shared/stock/book-out.ts";
import type { StockRecord } from "../shared/stock/stock-record.ts";
import { costRowHtml, durationText, resetText } from "../shared/usage-text.ts";
import { trimmedAddress, webLink } from "../shared/web-address.ts";
import type { WindowAsk, WindowView } from "../shared/window-view.ts";
import type { WrapLook } from "../shared/wrap/look.ts";
import { type CanvasColors, DARK, LIGHT } from "./canvas/draw.ts";
import type { CrystalScene } from "./crystal3d/index.ts";
import type { TabList } from "./doc-tabs.ts";
import type { FlatMadeShown } from "./flat-sheet.ts";
import { escapeHtml } from "./html.ts";
import type { Image3dProgress } from "./image3d.ts";
import type { ImportedFile } from "./import-view.ts";
import { iconSvg, kindIcon, layerRows } from "./layers.ts";
import type { MenuCommand, MenuItem } from "./menu.ts";
import type { PaperMadeShown } from "./papercraft-sheet.ts";
import type { AgentReadiness, AgentSetupStep } from "./setup-sheet.ts";
import type { FitShown } from "./stock-sheet.ts";

/** What the main process tells the page about the system. */
export interface Appearance {
  /** The accent colour of the system as #rrggbb, or null where it has none. */
  readonly accent: string | null;
  readonly platform: string;
}

/** The calls that the preload script gives the page as window.app. */
export interface AppApi {
  document(): Promise<Document>;
  appearance(): Promise<Appearance>;
  /**
   * Calls the listener after each step, by hand or of an agent, with the document
   * whole or what the step changed in it, which a DocumentStream applies.
   */
  onDocumentChanged(listener: (message: DocumentMessage) => void): void;
  /** What the thread that read a project just opened worked out ahead of it. */
  onOpenedAhead(listener: (message: AheadMessage) => void): void;
  /** The document whole, for a page that got a change of a document it doesn't have. */
  documentWhole(): Promise<DocumentMessage>;
  /**
   * Calls the listener with what a nesting tries, then with null: its drawing whole, or
   * what it changes in the document of the tab that the window got last.
   */
  onNestProgress(listener: (look: SentLook | null) => void): void;
  /**
   * Nests objects by their shapes beside the main process, as one step of the user:
   * how many parts no plate took, how many stay on a plate of two sides, and how many
   * plates the drawing takes; null where it was ended, or had nothing to nest. With sheet, within the sheet that the O1 and the
   * cutter of the drawing both take, its corners marked. The space in mm is that between
   * the parts and to the edges of the artboard.
   */
  nest(
    ids: readonly string[],
    turn: boolean,
    sheet?: boolean,
    space?: { readonly gap: number; readonly margin: number },
  ): Promise<{ left: number; plates: number; kept: number } | null>;
  /** Ends the nesting that searches, of the window or of an agent; whether one did. */
  nestCancel(): Promise<boolean>;
  /**
   * Puts the parts of the drawing together in 3D by their joints beside the main process,
   * as one step of the user: whether it did, nothing joins, or the drawing changed
   * meanwhile, so that it stays as it is.
   */
  assemble(): Promise<"assembled" | "none" | "changed">;
  /** Calls the listener with how a depth map comes along, as the main process makes it. */
  onDepthProgress(listener: (look: DepthLook) => void): void;
  /**
   * Makes a depth map of a picture, or a depth map again, one way, as one step of the
   * user: its id, or the job of the picture model that draws it; null where none came.
   */
  depthMap(
    id: string,
    method: DepthMethod,
    invert?: boolean,
  ): Promise<{ id: string } | { job: string } | null>;
  /**
   * The prints of a picture on the O1 (pass-stack.ts): opens one print, counted from 0,
   * or all of them in xTool Studio, whether it did; or lays the picture onto its print
   * on the scan of the board as one step, by how much, or why not.
   */
  printPass(
    ask:
      | { readonly do: "open"; readonly pass?: number }
      | { readonly do: "align"; readonly id: string },
  ): Promise<
    | boolean
    | { dx: number; dy: number; turn: number; residual: number }
    | { problem: "scan" | "unreadable" | "none" }
    | null
  >;
  /** The bytes of the model of depth maps, downloaded at the first; null where there is none. */
  depthModel(): Promise<Uint8Array | null>;
  /** The main process asks for a model of 3D of a picture, a data URL, by its number. */
  onImage3d(
    listener: (asked: { readonly id: number; readonly src: string }) => void,
  ): void;
  /** The model as a GLB, or why there is none, for the ask of that number. */
  answerImage3d(id: number, answer: Uint8Array | string): void;
  /** The page is at work on the ask of that number, at a stage where it says. */
  image3dProgress(id: number, stage: Image3dProgress | null): void;
  /** TripoSR's files, downloaded once by the main process, or why they didn't come. */
  image3dModel(): Promise<unknown>;
  /** ISNet's file, which the main process downloads where it isn't there: its address, or why not. */
  image3dCutter(): Promise<unknown>;
  /** The file of the model of line drawings, downloaded once; why not where it doesn't come. */
  linesModel(): Promise<unknown>;
  /** The files of SAM, downloaded once; why not where they don't come. */
  samModel(): Promise<unknown>;
  /** The main process asks for the text of a picture, a data URL, by its number. */
  onText(
    listener: (asked: { readonly id: number; readonly src: string }) => void,
  ): void;
  /** The text read, or why there is none, for the ask of that number. */
  answerText(id: number, answer: ReadText | string): void;
  /** The page is still at work on the ask of that number. */
  textProgress(id: number): void;
  /** The files of the language data of Tesseract, downloaded once; why not where they don't come. */
  textModel(): Promise<unknown>;
  /**
   * Whether the user can dictate with a Whisper: "here", "fetched" where it downloaded
   * just now, after they said yes, "declined" where they said no, or why it didn't come.
   */
  speechOffer(kind: SpeechKind): Promise<unknown>;
  /** The files of a Whisper, each checked, or why they didn't come. */
  speechModel(kind: SpeechKind): Promise<unknown>;
  /** The lines of a picture written as texts in its place, as a step of the user: how many, or why not. */
  readTextHere(id: string): Promise<unknown>;
  /** The model of 3D of a picture of a crystal, as a step of the user: its id, or null. */
  pictureModel3d(
    id: string,
    method: "local" | "online",
  ): Promise<string | null>;
  /** The bytes of the model that makes pictures sharp, for the worker; null where it isn't there. */
  upscaleModel(): Promise<Uint8Array | null>;
  /** Keeps a picture at 500 pixels per inch of its size from now on, as one step; whether it did. */
  picturePpi(id: string): Promise<boolean>;
  /**
   * Makes an inlay of the step that the page made, its inserts nested by their shapes
   * beside the main process, all of it one step of the user: how the nesting ended and
   * how many plates the drawing takes; null where the drawing changed meanwhile, and
   * why where the step is wrong.
   */
  inlay(
    label: string,
    operations: readonly Operation[],
  ): Promise<
    | {
        nested: { left: number; plates: number } | "stopped" | null;
        plates: number;
      }
    | { refused: string }
    | null
  >;
  /**
   * What becomes of each name of a series before anything is made: whether it shrinks,
   * the characters its font lacks, and whether it fits its shape; or why not.
   */
  personalizePlan(
    ask: PersonalAsk,
  ): Promise<{ lines: PersonalLine[] } | { error: string }>;
  /**
   * Makes a series of names beside the main process, as one step of the user, and lays
   * its copies out as `layout` says: how many copies, how many no plate or piece took,
   * how many plates the drawing takes, and the names that found no piece; null where
   * it was ended, or why it failed.
   */
  personalize(ask: PersonalAsk & { layout: PersonalLayout }): Promise<
    | {
        copies: number;
        left: number;
        plates: number;
        unplaced: string[];
      }
    | { error: string }
    | null
  >;
  /** Asks for a file of a model of 3D for papercraft, STL, OBJ, PLY, 3MF, AMF or GLB, which the main process keeps: its name; null where none was chosen. */
  papercraftFile(): Promise<{ name: string } | null>;
  /**
   * Unfolds a model into paper beside the main process, its pieces shown as they come,
   * as one step of the user: what it made; null where the drawing changed meanwhile,
   * or why it made none.
   */
  papercraft(
    ask: Record<string, unknown>,
  ): Promise<{ made: PaperMadeShown } | { refused: string } | null>;
  /** Asks for a file of a model of 3D to take apart, which the main process keeps: its name; null where none was chosen. */
  flatFile(): Promise<{ name: string } | null>;
  /** How thick the material of the drawing is, in mm; null where nothing says it. */
  flatThickness(): Promise<number | null>;
  /**
   * Takes a model of 3D apart into flat parts beside the main process, as one step of the
   * user: what it made; null where the drawing changed meanwhile, or why it made none.
   */
  flatParts(
    ask: Record<string, unknown>,
  ): Promise<
    { made: FlatMadeShown } | { refused: string; why?: KitNote } | null
  >;
  /** Starts a picture all the way round a cup in the background: its job, or why none starts. */
  wrapPicture(
    ask: Record<string, unknown>,
  ): Promise<{ job: string } | { refused: string }>;
  /** Lays a picture that was made so round its cup on the artboard, as one step of the user: false where it is gone. */
  placeWrap(file: string): Promise<boolean>;
  /** Calls the listener with what each such picture is at, and what it became. */
  onWrapLook(listener: (look: WrapLook) => void): void;
  /**
   * Sends a message to the agent of the chat, with the files that go with it, and once
   * its turn ended, the ids of the messages written meanwhile that it didn't read; none
   * where the turn didn't run.
   */
  chat(
    prompt: string,
    files?: readonly Attachment[],
    references?: readonly ObjectReference[],
    choice?: ChosenSlide,
  ): Promise<readonly string[] | undefined>;
  /** The drawing as taking back the steps of an answer would leave it, which nothing takes back. */
  turnBefore(turn: string): Promise<CarriedDocument>;
  /**
   * Takes back the steps of an answer of the agent as one step, with those after it
   * only where `all` says so: how many steps went, and how many came after it, which
   * held it back where `all` doesn't say so.
   */
  undoTurn(
    turn: string,
    all: boolean,
  ): Promise<{ readonly undone: number; readonly later: number }>;
  /** Brings back the steps of an answer taken back, where redo would next; whether it did. */
  redoTurn(turn: string): Promise<boolean>;
  /** Calls the listener with where the steps of each answer stand in the history, as they change. */
  onTurnsChanged(
    listener: (turns: Readonly<Record<string, TurnState>>) => void,
  ): void;
  /** The limits of the user's plans as the agents told them last, Codex's read anew from its files. */
  agentLimits(): Promise<KnownLimits>;
  /** Calls the listener with the limits of the plans as an agent tells them anew. */
  onAgentLimits(listener: (limits: KnownLimits) => void): void;
  /** Ends the turn of the agent that runs. */
  stopChat(): Promise<void>;
  warmChat(files: boolean): void;
  /** Ends the try of the turn that hangs, which then sends its message once more. */
  retryChat(): Promise<void>;
  /** The task that a limit stopped no longer goes on by itself once the limit starts anew. */
  cancelChatResume(): Promise<void>;
  /**
   * Saves a file of the chat where the user chooses: by its file, else a picture by its
   * data URL; saved, cancelled, failed, as an alert then said, or gone where the chat
   * holds it no more.
   */
  downloadFile(asked: {
    file?: string;
    url?: string;
    name?: string;
  }): Promise<"saved" | "cancelled" | "gone" | "failed">;
  /** Opens a PDF of the chat in the program of the system; whether it did. */
  openFile(file: string): Promise<boolean>;
  /** A picture of the chat whole, as a data URL; null for one that the chat doesn't hold. */
  chatPicture(file: string): Promise<string | null>;
  /**
   * An assembly guide of the chat by the file of its PDF, for its editor: what it is
   * made of, each picture as a data URL by its name, and the parts that the design has
   * otherwise now, by their letters, a new one by its name; null where it is gone.
   */
  guideRead(file: string): Promise<{
    readonly source: GuideSource;
    readonly changed: readonly string[];
    readonly pictures: Readonly<Record<string, string>>;
  } | null>;
  /** The pictures of the chat that the editor of a guide offers, the newest first, each small. */
  guidePictures(): Promise<readonly GuidePictureChoice[]>;
  /**
   * A guide edited, saved as a new version in the chat by the rules of
   * make_assembly_guide: its file, or why it can't be saved.
   */
  guideSave(
    draft: GuideDraft,
  ): Promise<
    | { readonly file: string }
    | { readonly refused: readonly GuideEditRefusal[] }
  >;
  /**
   * A guide edited and brought to the design of now, as a new version in the chat: its
   * file with what the update left, or why it can't be.
   */
  guideUpdate(
    draft: GuideDraft,
  ): Promise<
    | ({ readonly file: string } & GuideUpdate)
    | { readonly refused: readonly GuideEditRefusal[] }
  >;
  /**
   * Gives the turn of the agent that runs a message, which it reads at its next step,
   * with the objects and the files that go with it; false where no turn runs.
   */
  steerChat(
    id: string,
    prompt: string,
    references?: readonly ObjectReference[],
    choice?: ChosenSlide,
    files?: readonly Attachment[],
  ): Promise<boolean>;
  /** The chat of the project, which its file keeps. */
  chatLog(): Promise<ChatLog>;
  /**
   * Calls the listener with the chat of a project that was opened or started, or of a
   * tab shown, whole or as the entries after those of the chat of the tab got last.
   */
  onChatReplaced(listener: (message: ChatMessage) => void): void;
  /** Calls the listener with each event of the agent. */
  onChatEvent(listener: (event: ChatEvent) => void): void;
  /**
   * Commits a step by hand, of the drawing of a tab by its id; null, or why the document
   * refused it, as where another tab shows meanwhile.
   */
  edit(
    label: string,
    operations: readonly Operation[],
    joins?: string,
    tab?: number,
  ): Promise<string | null>;
  /** Takes the newest step back, whoever made it; its label, or null without one. */
  undo(): Promise<string | null>;
  /** Applies the step that undo took back last; its label, or null without one. */
  redo(): Promise<string | null>;
  /** The steps done and undone, for the list of the history. */
  history(): Promise<HistoryList>;
  /** Goes back or forward to as many steps done, 0 for the document as it opened; the list then. */
  goToStep(position: number): Promise<HistoryList>;
  /** Keeps the drawing under a name, or brings back that of a checkpoint as one step; the list then. */
  checkpoint(
    request: { readonly keep: string } | { readonly restore: string },
  ): Promise<HistoryList>;
  /** Runs a command of the menu File, if any, and gives the title of the project. */
  project(command?: FileCommand): Promise<string>;
  /** Exports the objects named alone, as SVG, DXF or PNG; false where nothing was written. */
  exportSelection(ids: readonly string[]): Promise<boolean>;
  /** Calls the listener with the title of the project after each change. */
  onProjectChanged(listener: (title: string) => void): void;
  /** Keeps a picture of the slideshow in the chat, and places it on the canvas where asked. */
  pickPicture(file: string, place: boolean): Promise<boolean>;
  /** Cancels a job of pictures that runs: whether there was one. */
  cancelPictures(job: string): Promise<boolean>;
  /** Remakes one region of a picture of the chat, the rest kept: its job, or why none. */
  regionEdit(ask: {
    file: string;
    mask: Uint8Array;
    prompt: string;
  }): Promise<{ job: string } | { problem: string }>;
  /** Draws another name in a design that holds one, in the same look: its job, or why none. */
  changeName(
    id: string,
    text: string,
  ): Promise<{ job: string } | { refused: string }>;
  /** How a list of names stands and what the rest of it takes, or why there is none; nothing starts. */
  namesLook(ask: NameAsk): Promise<NameLook | { refused: string }>;
  /** Draws the names of a list that aren't drawn yet, or one of them again, in the background. */
  namesDraw(
    ask: NameAsk,
    again?: string,
  ): Promise<NameLook | { refused: string }>;
  /** Takes another draft of a name, leaves it out of the pieces or takes it in again. */
  namesChange(
    ask: NameAsk,
    name: string,
    act: NameAct,
  ): Promise<NameLook | { refused: string }>;
  /** The names drawn into a design of the drawing, for its order; null for none. */
  namesDrawn(ids: readonly string[]): Promise<DrawnNames | null>;
  /** Lays the pieces of a list onto the plates as one step; null where Escape ended it. */
  namesLay(
    ask: NameAsk,
  ): Promise<
    | { copies: number; left: number; plates: number }
    | { refused: string }
    | null
  >;
  /** Calls the listener as a name of a list is drawn, or a list ends. */
  onNamesChanged(listener: () => void): void;
  /**
   * Changes the style reference of the project: another picture of the chat, on or off
   * for new pictures, or taken away. Whether it changed.
   */
  styleReference(
    change: { file: string } | { use: boolean } | { remove: true },
  ): Promise<boolean>;
  /**
   * A project made on several devices: opens a step alone in xTool Studio and marks it
   * opened, giving the tab that shows it or null; or opens a part of the test of the
   * offset between two devices there, giving its file or what xTool Studio said.
   */
  workflow(
    ask:
      | { readonly type: "open-step"; readonly key: string }
      | {
          readonly type: "offset-test";
          readonly pair: string;
          readonly part: "print" | "cut";
        },
  ): Promise<unknown>;
  /** The tabs of the documents and the one worked on. */
  tabs(): Promise<TabList>;
  /** Works on the document of another tab; false while an agent works. */
  selectTab(id: number): Promise<boolean>;
  /** Closes a tab once its changes are safe; false where the user cancels. */
  closeTab(id: number): Promise<boolean>;
  /** Copies a tab, closes the others, or moves it to a place in the row. */
  tabAction(
    action: "duplicate" | "close-others" | "move",
    id: number,
    index?: number,
  ): Promise<boolean>;
  /** Calls the listener with the tabs after each change. */
  onTabsChanged(listener: (tabs: TabList) => void): void;
  /** Opens the menu File at the point of the window. */
  fileMenu(x: number, y: number): Promise<void>;
  /** Shows the context menu with the items, as a native menu of the system. */
  contextMenu(items: readonly MenuItem[]): Promise<void>;
  /** Calls the listener with each command that the user chose in a context menu. */
  onMenuCommand(listener: (command: MenuCommand) => void): void;
  /** The settings of the app. */
  settings(): Promise<Settings>;
  /** What the app knows of its updates. */
  updateState(): Promise<UpdateState>;
  /** Looks for a newer release, downloads the one found, or restarts into it. */
  checkUpdates(): Promise<UpdateState>;
  downloadUpdate(): Promise<UpdateState>;
  installUpdate(): Promise<void>;
  /** Opens the page of the release, for an update that the app can't install. */
  openUpdatePage(): Promise<void>;
  /** Calls the listener with each change of the updates. */
  onUpdate(listener: (state: UpdateState) => void): void;
  /** Calls the listener when the menu asks for the sheet of the update. */
  onUpdateOpen(listener: () => void): void;
  /** The projects opened last, the newest first, for the start page. */
  recentFiles(): Promise<{ file: string; name: string }[]>;
  /** Opens one of the projects opened last. */
  openRecent(file: string): Promise<void>;
  /**
   * Opens a project dropped onto the window, of Promptline or of xTool Studio, or
   * imports a drawing or a picture; false for a file of another kind.
   */
  dropFile(file: File): Promise<boolean | { readonly model: string }>;
  /** The recipes of the chat, the newest first. */
  recipes(): Promise<Recipe[]>;
  /** Saves a recipe by its name and messages; the recipes after. */
  saveRecipe(recipe: { name: string; prompts: string[] }): Promise<Recipe[]>;
  /** Deletes a recipe; the recipes after. */
  deleteRecipe(id: string): Promise<Recipe[]>;
  /** Hears of the recipes that another computer changed, where they share the library. */
  onRecipes(listener: (recipes: Recipe[]) => void): void;
  /** The library that the computers of the user share: how it stands. */
  librarySharing(): Promise<SharedLibraryState>;
  /** Lets the user choose its folder, and joins it. */
  chooseSharedLibrary(): Promise<SharedLibraryState>;
  /** Brings this computer and the folder together now. */
  shareLibraryNow(): Promise<SharedLibraryState>;
  /** Shares no more; this computer and the folder keep what they have. */
  leaveSharedLibrary(): Promise<SharedLibraryState>;
  /** Opens its folder in the file manager. */
  showSharedLibrary(): Promise<void>;
  /** Takes a version kept aside back, on every computer, or throws it away. */
  takeSharedBack(file: string): Promise<SharedLibraryState>;
  forgetShared(file: string): Promise<SharedLibraryState>;
  onLibrarySharing(listener: (state: SharedLibraryState) => void): void;
  /** How the user's jobs came out, as app/results.ts answers it. */
  readonly results: {
    /** The results of a material, or all of them, the newest first. */
    list(material?: string): Promise<readonly Result[]>;
    /** Keeps what the user said of a job, with the values that the materials took. */
    add(
      answers: Answers,
    ): Promise<readonly Outcome[] | { readonly refused: string }>;
    remove(id: string): Promise<{ readonly refused: string } | null>;
    /** A picture file as a small photo; null where it can't be read. */
    photo(bytes: Uint8Array): Promise<string | null>;
    onChanged(listener: () => void): void;
  };
  /** The orders of the user, as app/orders.ts answers them. */
  readonly orders: {
    list(): Promise<OrdersView>;
    /** The order of the project that shows; null for none. */
    here(): Promise<OrderHere | null>;
    open(id: string): Promise<OrderSaved>;
    /** What a new order starts from: the drawing that is open. */
    draft(): Promise<OrderDraft>;
    /** A new order of the project that shows, which is saved first where it has no file. */
    add(fields: OrderFields): Promise<OrderSaved>;
    save(id: string, fields: OrderFields): Promise<OrderSaved>;
    remove(id: string): Promise<{ readonly refused: string } | null>;
    /** Takes the picture of the order from the drawing that shows. */
    picture(id: string): Promise<OrderSaved>;
    /** Gives the order the project that is open, or the file that the user points at. */
    project(id: string, from: "open" | "file"): Promise<OrderSaved>;
    /** Opens the project of the order in a tab; false where it isn't there or the user cancelled. */
    show(id: string): Promise<boolean>;
    /** The price of so many pieces of the open drawing in cents; null where the quote lacks a figure. */
    price(count: number): Promise<number | null>;
    /** Notes that a file ran, or, with false, that it didn't. */
    ran(id: string, run: string, ran: boolean): Promise<OrderSaved>;
    /** Opens the project and the file that ran, one changed since only with `anyway`. */
    again(
      id: string,
      run: string | undefined,
      anyway: boolean,
    ): Promise<AgainSaid>;
    /** Saves the orders as a table where the user chooses; null where they cancel. */
    csv(): Promise<
      { readonly name: string } | { readonly problem: string } | null
    >;
    onChanged(listener: () => void): void;
    onHere(listener: (order: OrderHere | null) => void): void;
  };
  /** The user's library of materials, for every project. */
  materials(): Promise<LibraryView>;
  /** Builds the design of the tab that shows in 3D in SolidCraft's window. */
  solidcraft(): Promise<SolidcraftBuilt>;
  /**
   * The design of the tab that shows as a 3D model, for the 3D view of the window: the
   * parts that changed since the model of the number held, or the whole.
   */
  model3d(held: number | null): Promise<ModelUpdate>;
  /** The crystal of the plate that shows, for its view in 3D; null where the artboard is none. */
  crystalScene(): Promise<CrystalScene | null>;
  /** Saves the crystal for xTool Studio where the user chooses; the name of the file, null where cancelled. */
  exportCrystal(): Promise<string | null>;
  /** The chat opens the view of the crystal, from a view. */
  onCrystalShown(listener: (view: string) => void): void;
  /** Keeps a material in place of the one of its id; the library after, or why not. */
  saveMaterial(material: Material): Promise<LibraryView | { refused: string }>;
  /**
   * A new material of the user's under a name, with the values of another, else none;
   * the library after with the id of the new one, or why not.
   */
  addMaterial(
    name: string,
    from: string,
  ): Promise<(LibraryView & { added: string }) | { refused: string }>;
  /** Deletes a material, or hides one of Promptline's; the library after, or why not. */
  deleteMaterial(id: string): Promise<LibraryView | { refused: string }>;
  /** Brings Promptline's materials back as they came; the library after. */
  restoreMaterials(id?: string): Promise<LibraryView | { refused: string }>;
  /**
   * Keeps an example photo of a material: from the photo of the bed, the box marked or
   * else the zone, or from the bytes of a picture file; the library after, or why not.
   */
  addMaterialSample(
    id: string,
    request: { box?: Box | null } | { bytes: Uint8Array },
  ): Promise<LibraryView | { refused: string }>;
  /** Hears of each change of the library, an agent's too. */
  onMaterials(listener: (view: LibraryView) => void): void;
  /** The user's blanks, which hold for every project. */
  blanks(): Promise<BlankRecord[]>;
  /** Keeps a blank, in place of the one of its id or as a new one; the blank kept, or why not. */
  saveBlank(
    blank: Omit<BlankRecord, "id"> & { readonly id?: string },
  ): Promise<BlankRecord | { refused: string }>;
  /** Deletes a blank; whether there was one. */
  deleteBlank(id: string): Promise<boolean>;
  /** Lays the drawing that shows, or a new one in a tab, onto a blank; whether it did. */
  takeBlank(id: string, fresh: boolean): Promise<boolean>;
  /** Hears of the blanks after each change, also of an agent or of another computer. */
  onBlanksChanged(listener: (blanks: BlankRecord[]) => void): void;
  /** The user's stock of sheets, blanks and offcuts, which holds for every project. */
  stock(): Promise<StockRecord[]>;
  /** Keeps a record of the stock, in place of the one of its id or as a new one; the record kept, or why not. */
  saveStock(
    record: Omit<StockRecord, "id"> & { readonly id?: string },
    from?: number,
  ): Promise<StockRecord | { refused: string }>;
  /** Another number of a record by hand, which its bookings keep. */
  countStock(id: string, count: number): Promise<StockRecord | null>;
  /** Deletes a record; whether there was one. */
  deleteStock(id: string): Promise<boolean>;
  /** Which offcuts take all parts of the drawing, of how many large enough; null where Escape ended it. */
  fitStock(): Promise<{ of: number; fits: FitShown[] } | null>;
  /** Lays the drawing onto a sheet or an offcut and nests its parts there, one step; null where nothing moved. */
  takeStock(id: string): Promise<{ left: number; plates: number } | null>;
  /** Books a job out of the stock as the user chose, for an order where one is named, which remembers it; the offcuts kept. */
  bookStock(choice: BookChoice, order?: string): Promise<StockRecord[]>;
  /** Hears of the stock after each change, also of an agent or of another computer. */
  onStockChanged(listener: (stock: StockRecord[]) => void): void;
  /** Hears which offcut a search tries now, and what it found. */
  onStockFitting(
    listener: (told: {
      at: number;
      of: number;
      fits: readonly FitShown[];
    }) => void,
  ): void;
  /** The user's templates, by their names, with their fields and pictures. */
  templates(): Promise<TemplateView[]>;
  /** Hears that the templates changed, as an agent or another computer changed them. */
  onTemplatesChanged(listener: () => void): void;
  /** Keeps the objects, or the drawing where none, as a template; the templates after, or why not. */
  saveTemplate(
    name: string,
    ids: readonly string[],
  ): Promise<TemplateView[] | { refused: string }>;
  /** Gives a template another name; the templates after, or why not. */
  renameTemplate(
    id: string,
    name: string,
  ): Promise<TemplateView[] | { refused: string }>;
  /** Deletes a template; the templates after. */
  deleteTemplate(id: string): Promise<TemplateView[] | { refused: string }>;
  /** Whether Claude Code and Codex are there and signed in, for the setup of the first start. */
  agentReadiness(): Promise<NonNullable<AgentReadiness>>;
  /**
   * Installs an agent, updates it or signs in to it, in a terminal that the user sees;
   * false where none opens.
   */
  agentSetup(agent: ChatAgent, step: AgentSetupStep): Promise<boolean>;
  /** Keeps an error of the page with those of the app, scrubbed of the user's data. */
  reportProblem(problem: { message: string; stack?: string }): Promise<boolean>;
  /** The report of the last errors, as Markdown for an issue. */
  problemReport(): Promise<string>;
  /** Opens an address that an answer of the agent leads to in the browser of the system; false for none of the public web. */
  openLink(address: string): Promise<boolean>;
  /** Opens the page of a new issue on GitHub, empty. */
  openIssue(): Promise<void>;
  /** Saves each plate of an order as a file of xTool Studio in a folder the user chooses: how many, or null. */
  orderFiles(plates: readonly Document[]): Promise<number | null>;
  /** The quote of the open document for so many pieces and minutes of assembly, the guide's where none. */
  quote(asked: Omit<QuoteAsked, "design">): Promise<WindowQuote>;
  /** Saves the quote as a PDF where the user chooses: the name of its file, or why it couldn't be written; null where the user cancelled. */
  quotePdf(
    asked: QuoteAsked,
  ): Promise<{ readonly name: string } | { readonly problem: string } | null>;
  /** Tells the app which plate, counted from 0, the window shows, which xTool Studio opens; the plate it took. */
  plate(at?: number): Promise<number>;
  /** Calls the listener with a plate, counted from 0, that the agent shows, as a click on it does. */
  onPlateShown(listener: (at: number) => void): void;
  /**
   * Has the material lie in the laser for a drawing that nobody changed yet, which stays
   * without changes; false for another, whose material is a step of it.
   */
  startMaterial(id: string): Promise<boolean>;
  /** Calls the listener with each SVG or DXF that came in, and the ids of the layers that it added. */
  onImported(listener: (file: ImportedFile) => void): void;
  /** The models of Codex that the chat offers; null where Codex isn't installed. */
  chatModels(): Promise<{
    codex: readonly { slug: string; name: string }[] | null;
  }>;
  /** Changes settings; the settings after, and a message for each value refused. */
  setSettings(
    changes: Partial<Record<keyof Settings, unknown>>,
  ): Promise<{ settings: Settings; refused: (keyof Settings)[] }>;
  /** Calls the listener with the settings after each change, in any window. */
  onSettingsChanged(listener: (settings: Settings) => void): void;
  /** Calls the listener when the menu of macOS opens the settings. */
  onOpenSettings(listener: () => void): void;
  /** The MCP clients that the user allows, and the address of the server; null when it didn't start. */
  mcpClients(): Promise<{
    clients: AllowedClient[];
    url: string | null;
  }>;
  /** Allows a client by its name: its token, shown this once, and the command for Claude Code. */
  allowMcpClient(
    name: string,
  ): Promise<
    | { client: AllowedClient; token: string; command: string | null }
    | { refused: AllowRefusal }
  >;
  revokeMcpClient(id: string): Promise<boolean>;
  /** Which providers of pictures have a key saved, and whether the system keeps keys. */
  providerKeys(): Promise<KeysListed>;
  setProviderKey(provider: KeyProvider, key: string): Promise<KeySaved>;
  removeProviderKey(provider: KeyProvider): Promise<KeysListed>;
  /** Opens the page of a provider where the user makes a key, in the browser of the system. */
  openKeyPage(provider: KeyProvider): Promise<void>;
  /** What the pictures of the user's own keys cost this month, against the budget. */
  pictureSpend(): Promise<PictureSpendLook>;
  /** Signs in at OpenRouter in the browser of the system, whose key the keychain keeps. */
  signInOpenRouter(): Promise<SignedIn>;
  /** What is left of the credit of the key of OpenRouter, null without a key or an answer. */
  openRouterCredit(): Promise<CreditLook | null>;
  /** Opens the page of OpenRouter where the user adds credit. */
  openRouterCreditPage(): Promise<void>;
  /** Calls the listener with each alert that the main process asks the page to show. */
  onAlert(listener: (alert: AskedAlert) => void): void;
  /** Answers an alert with the number of the button that the user pressed. */
  answerAlert(id: number, response: number): void;
  /** What the clipboard of the system holds: the SVG of shapes, a picture, or a PDF. */
  readClipboard(): Promise<Pasted>;
  /** Imports the PDF that the clipboard of the system holds, as File → Import does; false without one. */
  pastePdf(): Promise<boolean>;
  /**
   * Takes a file copied in a file manager, by its place among the names that
   * readClipboard gave, as dropFile takes one dropped.
   */
  pasteFile(at: number): Promise<boolean | { readonly model: string }>;
  /** Puts the SVG of what Promptline copied onto the clipboard of the system. */
  writeClipboard(svg: string): Promise<boolean>;
  /** Puts a text of the chat onto the clipboard as plain text. */
  copyText(text: string): Promise<boolean>;
  /** The families of the fonts of the system, read once. */
  fonts(): Promise<{ family: string; style: string }[]>;
  /**
   * The file of a family of the system as bytes, or null for one it hasn't; one that is
   * only `listed`, for its preview, the main process doesn't keep for texts along a curve.
   */
  fontBytes(family: string, listed?: boolean): Promise<Uint8Array | null>;
  /** A font file that the user picks: its family and a data URL, why not, or null. */
  loadFont(): Promise<{ family: string; src: string } | { why: string } | null>;
  /** Calls the listener with each request of geometry of the chat. */
  onGeometry(listener: (asked: AskedGeometry) => void): void;
  /** Answers a request of geometry with the step that the page computed. */
  answerGeometry(
    id: number,
    answer: GeometryAnswer | string | { readonly unavailable: string },
  ): void;
  /** Says that the page is still at work on a request of geometry, so that the main process waits on. */
  geometryProgress(id: number): void;
  /** Calls the listener with each ask of the agent of the view of the window. */
  onAgentView(
    listener: (asked: WindowAsk & { readonly id: number }) => void,
  ): void;
  /** Answers it with how the view stands then, or with why the page can't. */
  answerAgentView(id: number, answer: WindowView | string): void;
  /** Calls the listener with each picture of the artboard that the export asks for. */
  onPicture(listener: (asked: AskedPicture) => void): void;
  /** Answers with the picture as PNG, or with why the page couldn't draw it. */
  answerPicture(id: number, answer: Uint8Array | string): void;
  /** Calls the listener with each WebP that came in, which the page writes again as `type`, a PNG or a JPEG. */
  onWebp(
    listener: (asked: {
      readonly id: number;
      readonly bytes: Uint8Array;
      readonly type: string;
    }) => void,
  ): void;
  /** Answers with the picture written again, or with why the page couldn't read the WebP. */
  answerWebp(id: number, answer: Uint8Array | string): void;
  /** Calls the listener with each request of render_3d for pictures of the model. */
  onModelStills(
    listener: (asked: StillsRequest & { readonly id: number }) => void,
  ): void;
  /** Answers with the pictures as JPEGs and their sheet, or with why the page couldn't draw them. */
  answerModelStills(
    id: number,
    answer: { pictures: Uint8Array[]; sheet: Uint8Array } | string,
  ): void;
  /** Says that the page drew one more of the pictures, so that the main process waits on. */
  modelStillsProgress(id: number): void;
  /** Calls the listener with each request of render_product for a product picture or an animation. */
  onModelProduct(
    listener: (asked: ProductRequest & { readonly id: number }) => void,
  ): void;
  /** Answers with the file and its preview, or with why the page couldn't draw it. */
  answerModelProduct(
    id: number,
    answer: { bytes: Uint8Array | null; preview: Uint8Array } | string,
  ): void;
  /** Says that the page drew one more frame, so that the main process waits on. */
  modelProductProgress(id: number): void;
  /** Sends the pixels of a frame of a GIF, by the ticket of its request. */
  modelProductFrame(ticket: number, at: number, pixels: Uint8Array): void;
  /** Makes a product picture for the command of the 3D view: its file and name, or why not. */
  productPicture(
    asked: Readonly<Record<string, unknown>>,
  ): Promise<{ file: string; name: string } | { error: string }>;
  /** A small product picture for the sheet of the window, with what the design is made into, or why there is none. */
  productPreview(
    asked: Readonly<Record<string, unknown>>,
  ): Promise<ProductPreview | { error: string }>;
  /** What the page of the sheet to approve says, with its pictures, or why there is none. */
  approval(
    asked: Readonly<Record<string, unknown>>,
  ): Promise<MadeApproval | { error: string }>;
  /** Saves the sheet to approve as a PDF or a picture where the user chooses: the name of its file, or why it couldn't be written; null where the user cancelled. */
  approvalSave(
    asked: Readonly<Record<string, unknown>>,
    format: "pdf" | "jpeg",
  ): Promise<{ readonly name: string } | { readonly problem: string } | null>;
  /** Calls the listener with each comparison of the raster methods of a picture that the chat asks for. */
  onCompare(
    listener: (
      asked: CarriedDocument & {
        readonly id: number;
        readonly request: CompareRequest;
      },
    ) => void,
  ): void;
  /** Answers with the previews of the methods, or with why the page couldn't compare them. */
  answerCompare(id: number, answer: CompareAnswer | string): void;
  /** The user's X1: found, paired by its button, and its photos of the bed. */
  readonly laser: LaserCalls;
  /** Calls the listener when the X1 waits for its button to be pressed. */
  onLaserButton(listener: () => void): void;
  /** Calls the listener after each photo of a detail photo: how many are done, of how many. */
  onMosaicProgress(listener: (done: number, of: number) => void): void;
  /** Calls the listener each time the live video of the X1 changes how it stands. */
  onLiveState(listener: (status: LiveStatus) => void): void;
  /** Calls the listener when the chat switches the live view of the canvas on or off. */
  onLiveView(listener: (request: LiveRequest) => void): void;
  /** Calls the listener when a phone that plays no video wants still pictures of the live video, or no more. */
  onLiveFrames(listener: (on: boolean) => void): void;
  /** Calls the listener when the window is minimised or hidden, and shown again. */
  onWindowShown(listener: (shown: boolean) => void): void;
  /** The user's C1: found, paired by its button, a new scan of its mat, and its last scan. */
  readonly cutter: CutterCalls;
  /** Calls the listener when the C1 waits for its button to be pressed. */
  onCutterButton(listener: () => void): void;
  /** The user's O1: found, paired by its button, the board in it, a new scan of its board, and its last scan. */
  readonly printer: PrinterCalls & SeriesCalls;
  /** The guided test of the devices, as the main process keeps it. */
  readonly deviceTests: {
    state(): Promise<DeviceTestsState>;
    /** Does what the user did in the guide; how it stands then. */
    act(action: TestAction): Promise<DeviceTestsState>;
    /** Brings the drawing of the test under way to the front; false where it can't come now. */
    open(): Promise<boolean>;
    /** The report on the clipboard, or saved where the user chooses: null where they cancel, or why it couldn't be. */
    report(how: "copy" | "save"): Promise<true | string | null>;
  };
  /** Calls the listener as the tests change, in the window or on the phone. */
  onDeviceTests(listener: (state: DeviceTestsState) => void): void;
  /** Calls the listener when the O1 waits for its button to be pressed. */
  onPrinterButton(listener: () => void): void;
  /** Calls the listener at each step of a scan that the O1 or the C1 runs, for the window or the chat. */
  onScanProgress(
    listener: (device: ScanDevice, progress: ScanProgress | null) => void,
  ): void;
  /** The phone in the home network: whether it may reach the app, its QR code, and the phones paired. */
  readonly phone: PhoneCalls;
}

/** The calls of the phone, as docs/phone.md describes it. */
export interface PhoneCalls {
  /** The status, with a code that pairs a phone unless `pairs` is false, as while the sheet is closed. */
  status(pairs?: boolean): Promise<PhoneStatus>;
  /** Lets phones reach the app, or no more; the status once the server runs or is gone. */
  set(on: boolean): Promise<PhoneStatus>;
  /** Takes a phone off the list. */
  remove(id: string): Promise<PhoneStatus>;
  /** Where the push of Home Assistant goes, which tells the phone that the agent is done. */
  notify(): Promise<NotifyStatus>;
  /**
   * Sets where it goes, with a token to keep in the keychain where one is typed;
   * null sends it nowhere and forgets the token. What is refused, and why.
   */
  setNotify(
    raw: { url: string; service: string; token: string } | null,
  ): Promise<NotifyStatus | { refused: "address" | "empty" | "no-keychain" }>;
  /** A push to try it: null once Home Assistant took it, else why not. */
  testNotify(): Promise<string | null>;
  /** Calls the listener as a phone pairs, opens its page or closes it. */
  onChanged(listener: () => void): void;
  /** Calls the listener with each message of a phone and the objects that it points at, which the window sends as its own. */
  onPrompt(
    listener: (message: {
      prompt: string;
      files: PhoneFile[];
      objects: string[];
      /** The file of a picture of a slideshow that the phone chose. */
      choice?: string;
    }) => void,
  ): void;
  /** Calls the listener with a recipe or a template that a phone runs with a tap. */
  onRun(listener: (asked: PhoneRun) => void): void;
  /** Answers that the window ran it, with null, or why not. */
  answerRun(id: number, answer: string | null): void;
}

export type FileCommand =
  | "new"
  | "open"
  | "save"
  | "save-as"
  | "export"
  | "import"
  | "open-in-xtool"
  | "save-xtool"
  | "sample"
  | "new-tab"
  | "close-tab"
  | "next-tab"
  | "previous-tab"
  | "reopen-tab";

/** What the chat shows of a turn of an agent, as the main process sends it. */
export type ChatEvent =
  /** The steps that an answer made, by its id, which the chat takes back as one. */
  | { readonly type: "changes"; readonly turn: string; readonly count: number }
  /** What a task cost, under its last answer: how long it took, its tokens and the share of the limits. */
  | ({ readonly type: "cost" } & TaskCost)
  /** A limit of the user's plan stopped the agent: when the task goes on, and who may take over. */
  | ({ readonly type: "limit" } & LimitStop)
  /** Where the user's task stands, as the agent noted it: what is done and what is left. */
  | ({ readonly type: "progress" } & Progress)
  | { readonly type: "session"; readonly id: string }
  /** A whole message of the agent, and the answers that it offers to send next. */
  | {
      readonly type: "text";
      readonly text: string;
      readonly replies?: readonly string[];
    }
  /** A thought of the agent, as a summary; empty where the agent shows none. */
  | { readonly type: "thinking"; readonly text?: string }
  /** What the agent thinks or writes, a few words at a time; the whole follows. */
  | {
      readonly type: "delta";
      readonly kind: "thinking" | "text";
      readonly text: string;
    }
  /** A tool that the agent starts to call, whose row the whole call keeps. */
  | { readonly type: "calling"; readonly id: string; readonly name: string }
  /** Promptline's check found new problems of the turn, which the agent now fixes. */
  | { readonly type: "review"; readonly count: number }
  /** The turn said nothing for so many seconds, which the user may try again or stop. */
  | { readonly type: "stalled"; readonly seconds: number }
  /** What the agent waits for: its service, tried again, or its summary of a long chat. */
  | {
      readonly type: "status";
      readonly status: "retry" | "compacting";
      readonly agent: ChatAgent;
      readonly attempt?: number;
      readonly most?: number;
    }
  | {
      readonly type: "tool";
      readonly id: string;
      readonly name: string;
      readonly input: unknown;
    }
  | {
      readonly type: "tool-result";
      readonly id: string;
      readonly ok: boolean;
      readonly text: string;
    }
  | { readonly type: "done"; readonly ok: boolean; readonly text: string }
  | {
      readonly type: "error";
      readonly message: string;
      /** Whether the setup of the agents helps, which the row then opens. */
      readonly setup?: true;
    }
  /** The agent read a message that the user wrote while it worked, the one of the id. */
  | {
      readonly type: "steered";
      readonly id: string;
      readonly prompt: string;
      readonly chips: readonly ChatChip[];
    }
  /**
   * New pictures of Codex to choose from, each with its file, its key, and its data,
   * or only its preview where it comes from the chat of a file.
   */
  | {
      readonly type: "pictures";
      readonly pictures: readonly SlideShown[];
      /** The place of the picture that the user chose, from 0, once chosen. */
      readonly chosen?: number;
      /**
       * The job that made them, whose slideshow grows: new pictures of a job that the
       * chat shows already come with the job and only the new ones.
       */
      readonly job?: string;
    }
  /** A word of the app between the messages, such as that a job of pictures was cancelled. */
  | { readonly type: "note"; readonly text: string }
  /** Views of the 3D model, each whole as it comes, or its preview from the chat of a file. */
  | {
      readonly type: "views";
      readonly title: string;
      readonly pictures: readonly SlideShown[];
    }
  /** The 3D model offered to turn, with what it shows. */
  | { readonly type: "model"; readonly title: string }
  /** A picture chosen in the chat. */
  | { readonly type: "picture"; readonly src: string }
  /** A file that the chat offers to download, such as an assembly guide as a PDF. */
  | {
      readonly type: "download";
      readonly file: string;
      readonly name: string;
      readonly size: number;
      /** When it was made, in milliseconds since 1970; unknown for some of before. */
      readonly made?: number;
      /** An assembly guide that keeps what it is made of, which its card edits. */
      readonly guide?: true;
    }
  /** Pictures that are made in the background: since when, and how it ended. */
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "running" | "done" | "failed" | "cancelled";
      readonly count?: number;
      readonly started?: number;
      /** How many of its pictures are there already, while it runs. */
      readonly ready?: number;
      readonly why?: string;
      /** What it will cost, in US dollars, while it runs, where the provider prices a picture. */
      readonly estimate?: number;
    }
  /** A build in SolidCraft: how far it came, while it runs; nothing once it is done. */
  | {
      readonly type: "solidcraft-job";
      readonly id: string;
      readonly kind: "build" | "view";
      readonly state: "running" | "done";
      readonly started: number;
      readonly done: number;
      readonly total: number;
      readonly part: string | null;
      readonly stage: "check" | "joints" | "picture" | null;
    };

/** A picture of a slideshow: its file, and its data, or its preview where the chat kept only that. */
export interface SlideShown {
  readonly path: string;
  readonly url?: string | undefined;
  readonly key?: string;
  readonly thumb?: string;
}

/** A picture of a slideshow that the user chose, by its file, with a small PNG for the chip of the message. */
export interface ChosenSlide {
  readonly path: string;
  readonly thumb?: string;
}

/** What a picture of a slideshow shows: its data, else its preview. */
export function slideSource(picture: SlideShown): string {
  return picture.url ?? picture.thumb ?? "";
}

/** The texts of English, which the functions take unless they are given others. */
const ENGLISH = textOf("en");

/** The site of an address, as a reader names it; null for no address. */
function siteOf(address: unknown): string | null {
  try {
    return new URL(String(address)).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * The label of a tool of Promptline in the chat, or its own name for another; a call of
 * run_tools also says what its steps do together, by its label, once its input came, a
 * search of the web what it looks for, and a page that is read its site.
 */
export function toolLabel(name: string, text: Text, input?: unknown): string {
  const { label, query, url } = (input ?? {}) as {
    label?: unknown;
    query?: unknown;
    url?: unknown;
  };
  if (name === "web_search" || name === "read_web_page") {
    const site = siteOf(url);
    if (typeof query === "string" && query.trim()) {
      return text("chat.web.search", { query: query.trim() });
    }
    if (site) {
      return text("chat.web.read", { site });
    }
  }
  if (name === "run_tools" && typeof label === "string" && label.trim()) {
    return text("chat.batch", { label: label.trim() });
  }
  const key = `chat.tool.${name}` as MessageKey;
  return key in MESSAGES.en ? text(key) : name;
}

/** A file or an object of the document that goes with a message: an object shows the icon of its kind. */
export interface ChatChip {
  readonly name: string;
  readonly kind?: ReferenceKind | undefined;
  /** The preview of a picture, in place of the paperclip. */
  readonly thumb?: string | undefined;
}

/** The icon before the name of a chip: the paperclip of a file, or the kind of an object. */
function chipIcon(chip: ChatChip): string {
  // The preview of a picture, which the page made as a PNG in a data URL.
  if (chip.thumb) {
    return `<img class="file-thumb" src="${escapeHtml(chip.thumb)}" alt="">`;
  }
  return (chip.kind ? kindIcon(chip.kind) : iconSvg(Paperclip)).replace(
    'class="lucide"',
    'class="lucide file-icon"',
  );
}

/** The class of a chip: an object of the document apart from a file. */
function chipClass(base: string, chip: ChatChip): string {
  return chip.kind ? `${base} object` : base;
}

/** The files and the objects that went with a message, under its words; nothing for none. */
function sentFilesHtml(chips: readonly ChatChip[]): string {
  return chips.length
    ? `<ul class="sent-files">${chips.map((chip) => `<li class="${chipClass("sent-file", chip)}">${chipIcon(chip)}<span class="file-name">${escapeHtml(chip.name)}</span></li>`).join("")}</ul>`
    : "";
}

/**
 * A message of the user in the chat, with the files and the objects that went with it;
 * one that was `steered` says that it was written while the agent worked.
 */
export function userMessageHtml(
  prompt: string,
  chips: readonly ChatChip[] = [],
  text?: Text,
  steered = false,
): string {
  const list = sentFilesHtml(chips);
  // With the texts of the window, a message keeps itself as a recipe on a click, and
  // copies itself, as a reply of the agent does.
  const keep =
    text && prompt.trim()
      ? `<button type="button" class="save-recipe" title="${escapeHtml(text("recipe.save"))}" aria-label="${escapeHtml(text("recipe.save"))}">${iconSvg(Bookmark)}</button><button type="button" class="copy" title="${escapeHtml(text("chat.copy"))}" aria-label="${escapeHtml(text("chat.copy"))}">${iconSvg(Copy)}</button>`
      : "";
  const note =
    text && steered
      ? `<span class="steer-note">${escapeHtml(text("chat.steered"))}</span>`
      : "";
  return text
    ? `<li class="message user${steered ? " steered" : ""}" data-prompt="${escapeHtml(prompt)}">${note}${escapeHtml(prompt)}${list}${keep}</li>`
    : `<li class="message user">${escapeHtml(prompt)}${list}</li>`;
}

/**
 * A message written while the agent works, which waits over the field until the agent
 * reads it at its next step, by its id, with the files and the objects that go with it.
 */
export function steerHtml(
  id: string,
  prompt: string,
  text: Text = ENGLISH,
  chips: readonly ChatChip[] = [],
): string {
  return `<li class="steer" data-steer="${escapeHtml(id)}"><span class="steer-text">${escapeHtml(prompt)}</span>${sentFilesHtml(chips)}<span class="steer-state">${escapeHtml(text("chat.steerWaiting"))}</span></li>`;
}

/** The files and the objects waiting to go with the next message, each with a button that takes it off. */
export function pendingFilesHtml(
  chips: readonly ChatChip[],
  text: Text = ENGLISH,
): string {
  return chips
    .map(
      (chip, at) =>
        `<li class="${chipClass("pending-file", chip)}">${chipIcon(chip)}<span class="file-name">${escapeHtml(chip.name)}</span><button type="button" class="remove-file" data-remove="${at}" aria-label="${escapeHtml(text("chat.removeFile", { name: chip.name }))}">${iconSvg(X).replace('class="lucide"', 'class="lucide file-icon"')}</button></li>`,
    )
    .join("");
}

/**
 * Words between single asterisks, which touch the words and stand free outside of them:
 * so a product, such as 2 * 3 or 20*30*4 mm, the ends of files, such as *.svg and *.dxf,
 * a folder, such as src/*, and an asterisk after a backslash stay as they are.
 */
const ITALIC =
  /(?<![\p{L}\p{N}*/\\])\*(?![\s*/]|\.\p{L})([^*]*[^\s*\\])\*(?![\p{L}\p{N}*])/gu;

/**
 * An address in a line that escapeHtml already escaped: as Markdown links words to it,
 * the words in brackets before it, or as it stands. Of what is escaped, it holds only
 * the "and" of its query.
 */
const LINK =
  /\[([^[\]]+)\]\((https:\/\/(?:&amp;|[^\s<>&()]|\((?:&amp;|[^\s<>&()])*\))+)\)|https:\/\/(?:&amp;|[^\s<>&*])+/g;

/** The words of code, which stay as they are: what Markdown reads in them, written as numbers. */
function plainMarks(html: string): string {
  return html.replace(
    /[*[\]]|:(?=\/\/)/g,
    (mark) => `&#${mark.codePointAt(0)};`,
  );
}

/**
 * A link of an answer, whose words may say anything: the site that it leads to follows
 * them, unless they are the site or the address. The page asks before it opens one.
 */
function linkHtml(address: string, words: string): string | null {
  const link = webLink(address.replaceAll("&amp;", "&"));
  if (!link) {
    return null;
  }
  // An asterisk of the address makes nothing italic.
  const href = escapeHtml(link.address).replaceAll("*", "&#42;");
  const site = [link.site, `www.${link.site}`, address].includes(words)
    ? ""
    : ` <span class="link-site">(${escapeHtml(link.site)})</span>`;
  return `<a class="web-link" href="${href}" title="${href}" target="_blank" rel="noopener noreferrer">${words}</a>${site}`;
}

/** The addresses of a line as links; one that leads to no page of the public web stays as it was written. */
function linkedHtml(escaped: string): string {
  return escaped.replace(
    LINK,
    (whole: string, words: string | undefined, address: string | undefined) => {
      if (words !== undefined && address !== undefined) {
        return linkHtml(address, words) ?? whole;
      }
      const bare = trimmedAddress(whole);
      const link = linkHtml(bare, bare);
      return link ? `${link}${whole.slice(bare.length)}` : whole;
    },
  );
}

/**
 * Bold, italic, code and links within a line that escapeHtml already escaped. Names with
 * underscores, such as those of tools and files, stay as they are, as the agents write
 * italic with asterisks.
 */
function inlineHtml(escaped: string): string {
  return (
    linkedHtml(
      // The asterisks, the brackets and the addresses of code are its own.
      escaped.replace(
        /`([^`]+)`/g,
        (_, code: string) => `<code>${plainMarks(code)}</code>`,
      ),
    )
      // What is italic within bold, then bold, then what is italic with bold in it.
      .replace(ITALIC, "<em>$1</em>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(ITALIC, "<em>$1</em>")
  );
}

/** How an item of a list starts: its indent, its mark, and its number where it has one. */
const ITEM = /^(\s*)(?:[-*]|(\d{1,9})[.)])\s+/;
/** The line that opens or closes lines of code. */
const FENCE = /^\s*```/;
const HEADING = /^\s*#{1,6}\s+/;
/** A row of a table: between pipes. */
const TABLE_ROW = /^\s*\|.*\|\s*$/;
/** The rule under the head of a table, whose colons say how each column aligns. */
const TABLE_RULE = /^\s*\|(\s*:?-+:?\s*\|)+\s*$/;

/** The cells of a row of a table; a pipe after a backslash stays in its cell. */
function cellsOf(row: string): string[] {
  return row
    .trim()
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

/** A table of Markdown as HTML: its head, and how each column aligns by its rule. */
function tableHtml(
  head: string,
  rule: string,
  rows: readonly string[],
): string {
  const aligns = cellsOf(rule).map((cell) =>
    cell.endsWith(":") ? (cell.startsWith(":") ? "center" : "right") : "",
  );
  const row = (line: string, tag: "th" | "td") =>
    `<tr>${cellsOf(line)
      .map(
        (cell, at) =>
          `<${tag}${aligns[at] ? ` class="${aligns[at]}"` : ""}>${inlineHtml(cell)}</${tag}>`,
      )
      .join("")}</tr>`;
  return `<div class="table"><table><thead>${row(head, "th")}</thead><tbody>${rows.map((line) => row(line, "td")).join("")}</tbody></table></div>`;
}

/**
 * Lines that are neither a table nor a heading: paragraphs and lists, also a list right
 * below the line that names it. The first of the lines of an item of a list
 * (`inItem`) is its words, which take no paragraph of their own.
 */
function linesHtml(lines: readonly string[], inItem = false): string {
  let html = "";
  let plain: string[] = inItem ? lines.slice(0, 1) : [];
  const flush = () => {
    if (plain.length > 0) {
      const said = plain.map(inlineHtml).join("<br>");
      html += inItem && html === "" ? said : `<p>${said}</p>`;
      plain = [];
    }
  };
  for (let at = plain.length; at < lines.length; ) {
    const line = lines[at] as string;
    const mark = ITEM.exec(line);
    // Right below words, only a 1 starts a list, so that a line that begins with a
    // date, such as "24. December", stays with them.
    if (mark && (plain.length === 0 || Number(mark[2] ?? 1) === 1)) {
      flush();
      const end = listEnd(lines, at);
      html += listHtml(lines.slice(at, end));
      at = end;
    } else {
      plain.push(line);
      at += 1;
    }
  }
  flush();
  return html;
}

/** How far the words of a line are indented. */
function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/**
 * The mark of a line where it starts an item of a list as far left as the list, whose
 * own indent is given; null for a line within an item, or for none of the list.
 */
function itemAt(line: string, indent: number): RegExpExecArray | null {
  const mark = ITEM.exec(line);
  return mark && indentOf(line) < indent + 2 ? mark : null;
}

/** Where the list ends that starts at a line: past its items and the lines indented below them. */
function listEnd(lines: readonly string[], start: number): number {
  const first = ITEM.exec(lines[start] as string) as RegExpExecArray;
  const indent = (first[1] as string).length;
  const numbered = first[2] !== undefined;
  let at = start + 1;
  for (; at < lines.length; at += 1) {
    const line = lines[at] as string;
    const mark = itemAt(line, indent);
    if (
      mark ? (mark[2] !== undefined) !== numbered : indentOf(line) <= indent
    ) {
      break;
    }
  }
  return at;
}

/**
 * A list of its lines, each item with those indented below it, such as a list of its
 * own. A numbered one starts at the number that the agent gave it: a blank line between
 * two items makes them two lists, of which the second goes on.
 */
function listHtml(lines: readonly string[]): string {
  const first = ITEM.exec(lines[0] as string) as RegExpExecArray;
  const indent = (first[1] as string).length;
  const items: string[][] = [];
  for (const line of lines) {
    const mark = itemAt(line, indent);
    if (mark) {
      items.push([line.slice(mark[0].length)]);
    } else {
      items.at(-1)?.push(line);
    }
  }
  const listed = items
    .map((item) => `<li>${linesHtml(item, true)}</li>`)
    .join("");
  if (first[2] === undefined) {
    return `<ul>${listed}</ul>`;
  }
  const start = Number(first[2]);
  return `<ol${start === 1 ? "" : ` start="${start}"`}>${listed}</ol>`;
}

/**
 * The text of an agent as HTML, with the little Markdown that the agents write:
 * paragraphs, lists, headings, tables, bold, italic, code, links and lines of code
 * between ```. It escapes the text first, so that no markup of the agent reaches the page.
 */
export function markdownHtml(text: string): string {
  return blocksOf(text.trim()).map(markdownBlockHtml).join("");
}

/** Where a blank line between two blocks of a text starts, and where the block after it does. */
export interface BlankLine {
  readonly start: number;
  readonly end: number;
}

/** The lines of code of a text, from the line that opens them to the end of the one that closes them. */
function codeOf(text: string): BlankLine[] {
  const code: BlankLine[] = [];
  let opened: number | null = null;
  let start = 0;
  for (const line of text.split("\n")) {
    if (FENCE.test(line)) {
      if (opened === null) {
        opened = start;
      } else {
        code.push({ start: opened, end: start + line.length });
        opened = null;
      }
    }
    start += line.length + 1;
  }
  return code;
}

/** The blank lines that part the blocks of a text of an agent: all but those within its lines of code. */
export function blankLines(text: string): BlankLine[] {
  const code = codeOf(text);
  let at = 0;
  return [...text.matchAll(/\n\s*\n/g)].flatMap((match) => {
    const start = match.index;
    while (at < code.length && (code[at] as BlankLine).end <= start) {
      at += 1;
    }
    return start > (code[at]?.start ?? Number.POSITIVE_INFINITY)
      ? []
      : [{ start, end: start + match[0].length }];
  });
}

/** The blocks of a text of an agent, which markdownBlockHtml draws one by one. */
export function blocksOf(text: string): string[] {
  const blanks = blankLines(text);
  return [...blanks, { start: text.length, end: text.length }].map(
    (blank, at) => text.slice(blanks[at - 1]?.end ?? 0, blank.start),
  );
}

/** One block of a text of an agent as HTML: a paragraph, a list, headings and tables. */
export function markdownBlockHtml(block: string): string {
  const lines = block.split("\n").map((line) => escapeHtml(line));
  // A block in parts: its tables and headings, and the lines between them.
  let html = "";
  let plain: string[] = [];
  const flush = () => {
    html += plain.length > 0 ? linesHtml(plain) : "";
    plain = [];
  };
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at] as string;
    const rule = lines[at + 1] ?? "";
    const closed = FENCE.test(line)
      ? lines.findIndex((each, below) => below > at && FENCE.test(each))
      : -1;
    if (closed > 0) {
      flush();
      html += `<pre>${lines.slice(at + 1, closed).join("\n")}</pre>`;
      at = closed;
    } else if (TABLE_ROW.test(line) && TABLE_RULE.test(rule)) {
      flush();
      const rows: string[] = [];
      at += 2;
      while (at < lines.length && TABLE_ROW.test(lines[at] as string)) {
        rows.push(lines[at] as string);
        at += 1;
      }
      at -= 1;
      html += tableHtml(line, rule, rows);
    } else if (HEADING.test(line)) {
      flush();
      html += `<p class="heading"><strong>${inlineHtml(line.replace(HEADING, ""))}</strong></p>`;
    } else {
      plain.push(line);
    }
  }
  flush();
  return html;
}

/** What the agent waits for, in words: the nth try of its service, or its summary of the chat. */
export function statusText(
  event: Extract<ChatEvent, { type: "status" }>,
  text: Text,
): string {
  const agent = agentName(event.agent);
  if (event.status === "compacting") {
    return text("chat.compacting", { agent });
  }
  return event.attempt === undefined || event.most === undefined
    ? text("chat.serviceWait", { agent })
    : text("chat.serviceRetry", {
        agent,
        attempt: event.attempt,
        most: event.most,
      });
}

/**
 * What the chat shows of an event, as HTML, or null for one that it shows nowhere,
 * such as the session or the thinking, whose sign index.ts shows instead.
 */
export function chatEventHtml(
  event: ChatEvent,
  text: Text = ENGLISH,
): string | null {
  switch (event.type) {
    case "text":
      // With a button that copies what the agent wrote, as it wrote it.
      return `<li class="message agent" data-text="${escapeHtml(event.text)}">${markdownHtml(event.text)}<button type="button" class="copy" title="${escapeHtml(text("chat.copy"))}" aria-label="${escapeHtml(text("chat.copy"))}">${iconSvg(Copy)}</button></li>`;
    case "tool":
      return toolRowHtml(event.id, event.name, undefined, text, event.input);
    case "calling":
      return toolRowHtml(event.id, event.name, undefined, text);
    case "error":
      return `<li class="message failure">${escapeHtml(event.message)}${event.setup ? `<button type="button" class="chat-setup">${escapeHtml(text("chat.openSetup"))}</button>` : ""}</li>`;
    case "steered":
      return userMessageHtml(event.prompt, event.chips, text, true);
    case "cost":
      return costRowHtml(event, text);
    case "limit":
      return limitRowHtml(event, true, text);
    case "progress":
      return progressHtml(event, text);
    case "changes":
      // The steps of the answer, which the chat takes back as one while the history
      // has them: what it offers follows the history (turnStateHtml).
      return `<li class="turn-row" data-turn="${escapeHtml(event.turn)}" data-count="${event.count}"><span class="turn-text">${escapeHtml(text("chat.turnSteps", { count: event.count }))}</span><span class="turn-state"></span></li>`;
    case "done":
      return event.ok
        ? null
        : `<li class="message failure">${escapeHtml(event.text || text("chat.stopped"))}</li>`;
    case "review":
      return `<li class="message note">${escapeHtml(text("chat.review", { count: event.count }))}</li>`;
    case "status":
      return `<li class="stall-row" role="status"><span>${escapeHtml(statusText(event, text))}</span><button type="button" class="stall-stop">${escapeHtml(text("chat.stallStop"))}</button></li>`;
    case "stalled":
      return `<li class="stall-row" role="status"><span>${escapeHtml(text("chat.stalled", { seconds: event.seconds }))}</span><button type="button" class="stall-retry">${escapeHtml(text("chat.stallRetry"))}</button><button type="button" class="stall-stop">${escapeHtml(text("chat.stallStop"))}</button></li>`;
    case "pictures":
      return slideshowHtml(event.pictures, text, event.chosen, event.job);
    case "note":
      return `<li class="message note">${escapeHtml(event.text)}</li>`;
    case "views":
      return viewsHtml(event.title, event.pictures, text);
    case "model":
      return modelEntryHtml(event.title, text);
    case "picture":
      return `<li class="message picture"><img src="${escapeHtml(event.src)}" alt="${escapeHtml(text("chat.chosenPicture"))}"><button type="button" class="picture-download" aria-label="${escapeHtml(text("chat.download"))}" title="${escapeHtml(text("chat.download"))}">${iconOfSize(Download, 14)}</button></li>`;
    case "download":
      return downloadHtml(event, text);
    case "picture-job":
      return pictureJobHtml(event, text);
    case "solidcraft-job":
      return solidcraftJobHtml(event, text);
    default:
      return null;
  }
}

/**
 * What the row of an answer's steps offers, as the history has them (TurnState): while
 * they are done, Before, where the window holds it, and the button that takes them back
 * as one; once taken back, that they are, and the button that brings them back while
 * redo would; nothing where the history has them no more.
 */
export function turnStateHtml(
  state: TurnState | undefined,
  text: Text = ENGLISH,
  before = true,
): string {
  if (!state) {
    return "";
  }
  if (state.done) {
    const hold = before
      ? `<button type="button" class="before" title="${escapeHtml(text("chat.beforeHint"))}">${escapeHtml(text("chat.before"))}</button>`
      : "";
    return `${hold}<button type="button" class="undo-answer">${escapeHtml(text("chat.undoAnswer"))}</button>`;
  }
  const again = state.next
    ? `<button type="button" class="redo-answer">${escapeHtml(text("chat.redoAnswer"))}</button>`
    : "";
  return `<span class="turn-undone">${escapeHtml(text("chat.answerUndone"))}</span>${again}`;
}

/**
 * Views of the 3D model in the chat, to look at: what they show, then each picture or
 * animation, whole as it came, or its preview in a chat read from a file.
 */
export function viewsHtml(
  title: string,
  pictures: readonly SlideShown[],
  text: Text = ENGLISH,
): string {
  return `<li class="message views"><p class="views-title">${escapeHtml(title)}</p>${pictures
    .map(
      (picture, at) =>
        `<img class="view" src="${escapeHtml(slideSource(picture))}" data-path="${escapeHtml(picture.path)}"${picture.url ? " data-whole" : ""} alt="${escapeHtml(text("chat.view", { number: at + 1, title }))}" tabindex="0">`,
    )
    .join("")}${modelButtonHtml(title, text)}</li>`;
}

/**
 * The button that opens the 3D model to turn in Promptline's own 3D view, as the chat
 * offers it and under each view of the model, in the window and on the phone.
 */
export function modelButtonHtml(title: string, text: Text = ENGLISH): string {
  return `<button type="button" class="model3d-open" data-title="${escapeHtml(title)}">${iconOfSize(Rotate3d, 16)}<span>${escapeHtml(text("model3d.open"))}</span></button>`;
}

/** The 3D model offered in the chat to turn: what it shows, and the button that opens it. */
export function modelEntryHtml(title: string, text: Text = ENGLISH): string {
  return `<li class="message model3d-entry"><p class="views-title">${escapeHtml(title)}</p>${modelButtonHtml(title, text)}</li>`;
}

/** How a tool stands, as the dot before its name says it to a screen reader. */
export function toolStateText(ok: boolean | undefined, text: Text): string {
  return text(
    ok === undefined
      ? "chat.working"
      : ok
        ? "chat.toolDone"
        : "chat.toolFailed",
  );
}

/** The row of a tool that the agent called, with how it ended once it did. */
export function toolRowHtml(
  id: string,
  name: string,
  ok: boolean | undefined,
  text: Text,
  input?: unknown,
): string {
  const ended = ok === undefined ? "" : ` data-ok="${ok}"`;
  return `<li class="tool" data-call="${escapeHtml(id)}"${ended}><span class="state" role="img" aria-label="${escapeHtml(toolStateText(ok, text))}"></span>${escapeHtml(toolLabel(name, text, input))}</li>`;
}

/**
 * What the row of an entry of the chat takes from the whole of it: how each tool
 * ended, as the last of its results marked it while the agent worked, and the places
 * of the entries that draw the row of a tool, the first of each id.
 */
export interface ChatContext {
  readonly ended: ReadonlyMap<string, boolean>;
  readonly tools: ReadonlySet<number>;
  /**
   * The place of the stop at a limit that the chat ends with, no message of the user
   * after it, whose row offers to go on; -1 for none.
   */
  readonly limit: number;
}

/** The context of the rows of a chat, read once for all of them. */
export function chatContext(entries: readonly ChatEntry[]): ChatContext {
  const ended = new Map<string, boolean>();
  const tools = new Set<number>();
  const seen = new Set<string>();
  let limit = -1;
  entries.forEach((entry, at) => {
    if (entry.type === "tool-result") {
      ended.set(entry.id, entry.ok);
    } else if (entry.type === "tool" && !seen.has(entry.id)) {
      seen.add(entry.id);
      tools.add(at);
    } else if (entry.type === "limit") {
      limit = at;
    } else if (entry.type === "user") {
      limit = -1;
    }
  });
  return { ended, tools, limit };
}

/** The row of the entry at a place of the chat, as HTML; empty for one that draws none. */
export function chatEntryHtml(
  entries: readonly ChatEntry[],
  at: number,
  context: ChatContext,
  text: Text,
): string {
  const entry = entries[at] as ChatEntry;
  switch (entry.type) {
    case "user":
      return userMessageHtml(entry.prompt, entry.chips, text, entry.steered);
    case "tool":
      return context.tools.has(at)
        ? toolRowHtml(
            entry.id,
            entry.name,
            context.ended.get(entry.id),
            text,
            entry.input,
          )
        : "";
    case "tool-result":
      return "";
    case "limit":
      return limitRowHtml(entry, at === context.limit, text);
    default:
      return chatEventHtml(entry, text) ?? "";
  }
}

/** The name of an agent of the chat, as the window shows it. */
function agentName(agent: LimitStop["agent"]): string {
  return agent === "codex" ? "Codex" : "Claude Code";
}

/** How long until the task goes on, as the row of a stop at a limit counts it down. */
export function limitTimeText(ms: number, text: Text = ENGLISH): string {
  return ` · ${ms > 0 ? text("limit.in", { left: durationText(ms, text) }) : text("limit.now")}`;
}

/**
 * The row under a task that a limit of the user's plan stopped: that it stopped, and
 * when the limit starts anew; while it is the last of the chat (`open`), when the
 * task goes on by itself, counted down, with the button that cancels that, and the
 * button that goes on with the other agent at once where it can take over.
 */
export function limitRowHtml(
  stop: LimitStop,
  open: boolean,
  text: Text = ENGLISH,
  now: number = Date.now(),
): string {
  const going = open && stop.resume && stop.resets !== null;
  const time = stop.resets === null ? "" : resetText(stop.resets, now, text);
  const when =
    stop.resets === null
      ? ""
      : going
        ? ` <span class="limit-when">${escapeHtml(text("limit.resumes", { time }))}</span><span class="limit-time">${escapeHtml(limitTimeText(stop.resets - now, text))}</span>`
        : ` <span class="limit-when">${escapeHtml(text("limit.resets", { time }))}</span>`;
  const buttons = open
    ? [
        ...(going
          ? [
              `<button type="button" class="limit-cancel">${escapeHtml(text("limit.cancel"))}</button>`,
            ]
          : []),
        ...(stop.other
          ? [
              `<button type="button" class="limit-switch" data-agent="${stop.other}">${escapeHtml(text("limit.switch", { agent: agentName(stop.other) }))}</button>`,
            ]
          : []),
      ]
    : [];
  const actions =
    buttons.length > 0
      ? `<span class="limit-actions">${buttons.join("")}</span>`
      : "";
  return `<li class="limit-row${open ? " open" : ""}" role="status"><span class="limit-text">${escapeHtml(text("limit.stopped", { agent: agentName(stop.agent) }))}</span>${when}${actions}</li>`;
}

/** Where the user's task stands, as the agent noted it: what is still to do, and what is done. */
export function progressHtml(progress: Progress, text: Text = ENGLISH): string {
  const left =
    progress.left.length > 0
      ? `<p class="progress-title">${escapeHtml(text("progress.left"))}</p><ul class="progress-list">${progress.left.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
      : "";
  const done =
    progress.done.length > 0
      ? `<p class="progress-done">${escapeHtml(text("progress.done", { items: progress.done.join("; ") }))}</p>`
      : "";
  return `<li class="progress-row">${left}${done}</li>`;
}

/**
 * The answers that the chat offers to send next after an entry: those of a message of
 * the agent, none after a message of the user or a turn that failed, else still those
 * offered before.
 */
export function offeredReplies(
  entry: ChatEntry | ChatEvent,
  offered: readonly string[],
): readonly string[] {
  if (entry.type === "text") {
    return entry.replies ?? [];
  }
  return entry.type === "user" ||
    entry.type === "steered" ||
    entry.type === "error" ||
    (entry.type === "done" && !entry.ok)
    ? []
    : offered;
}

/**
 * What a thought is about, in a line: its heading, such as "Checking the sizes", or
 * its first sentence, cut at 60 characters.
 */
function thoughtTitle(thought: string): string {
  const heading = /^\s*\*\*([^*\n]+)\*\*/.exec(thought)?.[1]?.trim();
  const first =
    heading ?? (thought.trim().split(/(?<=[.!?])\s|\n/)[0] as string);
  return first.length > 60 ? `${first.slice(0, 59).trimEnd()}…` : first;
}

/**
 * A thought of the agent in the chat, which opens: while it thinks, open, its words as
 * they come under a label that shimmers; once thought, closed under what it is about,
 * or under "Thought" where it says nothing.
 */
export function thoughtHtml(
  thought: string,
  live: boolean,
  text: Text = ENGLISH,
): string {
  const label = live
    ? text("chat.thinkingNow")
    : thoughtTitle(thought) || text("chat.thought");
  return `<li class="thought"${live ? ' data-live="true"' : ""} data-text="${escapeHtml(thought)}"><details${live ? " open" : ""}><summary>${escapeHtml(label)}</summary><div class="thought-text">${markdownHtml(thought)}</div></details></li>`;
}

/** What the agent writes, while it writes it, which its whole message then takes the place of. */
export function writingHtml(written: string): string {
  return `<li class="message agent" data-live="true" data-text="${escapeHtml(written)}">${markdownHtml(shownWords(written))}</li>`;
}

/**
 * The words of a picture model that refused a request by its own rules, as OpenAI's
 * answer "a safety rejection" or "content policy" for a character of a film or a game;
 * no connection that a computer refused, such as net::ERR_CONNECTION_REFUSED.
 */
const REFUSED_BY_RULES =
  /safety|content.?polic|moderation|rejected|(?<!connection )\brefused\b|not allowed/i;

/**
 * A job of pictures in the chat: a ring that turns with the time that it runs, while
 * the chat goes on; why it made none where it failed, and nothing once it is done, as
 * the slideshow of its pictures follows. Each event of a job takes the place of the
 * one before, by data-job.
 */
function pictureJobHtml(
  job: Extract<ChatEvent, { type: "picture-job" }>,
  text: Text,
): string | null {
  if (job.state === "running") {
    const said = job.ready
      ? text("chat.pictureJobReady", {
          ready: job.ready,
          count: job.count ?? 1,
        })
      : text("chat.pictureJob", { count: job.count ?? 1 });
    // What the job will cost, where the provider prices a picture.
    const priced =
      job.estimate === undefined
        ? ""
        : `<span class="job-cost">${escapeHtml(text("chat.pictureJobEstimate", { cost: formatDollars(text, job.estimate) }))}</span>`;
    return `<li class="tool picture-job" data-job="${escapeHtml(job.id)}" data-started="${job.started ?? 0}"><span class="state" role="img" aria-label="${escapeHtml(text("chat.working"))}"></span>${escapeHtml(said)}${priced}<span class="job-time">0:00</span><button type="button" class="job-cancel" data-cancel-job="${escapeHtml(job.id)}">${escapeHtml(text("chat.pictureJobCancel"))}</button></li>`;
  }
  if (job.state !== "failed") {
    return null;
  }
  const why = job.why ?? "";
  // A refusal by the rules of the picture model says what Promptline can't change, and
  // what works without the model.
  const refused = REFUSED_BY_RULES.test(why)
    ? ` ${text("chat.pictureRefused")}`
    : "";
  return `<li class="message failure" data-job="${escapeHtml(job.id)}">${escapeHtml(text("chat.pictureJobFailed", { why: pictureWhy(why, text) }) + refused)}</li>`;
}

/**
 * A build in SolidCraft in the chat, as a job of pictures shows: a ring that turns with
 * the time that it runs, and how many parts SolidCraft built of how many and which last,
 * or what it does after them; nothing once it is done. Each event of a build takes the
 * place of the one before, by data-job.
 */
function solidcraftJobHtml(
  job: Extract<ChatEvent, { type: "solidcraft-job" }>,
  text: Text,
): string | null {
  if (job.state !== "running") {
    return null;
  }
  const said =
    job.stage !== null
      ? text(`chat.solidcraft.${job.stage}`, { total: job.total })
      : job.total > 0
        ? text("chat.solidcraft.parts", { done: job.done, total: job.total }) +
          (job.part === null ? "" : ` · ${job.part}`)
        : text(`chat.solidcraft.${job.kind}`);
  return `<li class="tool picture-job solidcraft-job" data-job="${escapeHtml(job.id)}" data-started="${job.started}"><span class="state" role="img" aria-label="${escapeHtml(text("chat.working"))}"></span>${escapeHtml(said)}<span class="job-time">0:00</span></li>`;
}

/**
 * What a nesting of an agent tries now, in words: what it does, such as finding the
 * largest size, and this try, such as 126,5 mm passt.
 */
export function nestLookText(
  look: NestLook,
  locale: Locale,
  text: Text = textOf(locale),
): { readonly title: string; readonly detail: string } {
  if (look.kind === "nesting") {
    const parts =
      look.tries === 0
        ? []
        : look.of === undefined
          ? [text("nest.look.try", { tries: look.tries })]
          : [
              ...(look.plate
                ? [text("nest.look.plate", { plate: look.plate + 1 })]
                : []),
              text("nest.look.ways", { tries: look.tries, of: look.of }),
              text("nest.look.rest", {
                rest: formatNumber(locale, Math.round((look.best ?? 0) * 100)),
              }),
            ];
    return { title: text("nest.look.nesting"), detail: parts.join(" · ") };
  }
  if (look.kind === "fitting") {
    return {
      title: text("nest.look.fitting"),
      detail: text("nest.look.count", { count: look.count }),
    };
  }
  if (look.kind === "series") {
    return {
      title: text("nest.look.series"),
      detail: text("nest.look.names", { made: look.made, of: look.of }),
    };
  }
  if (look.kind === "combining") {
    return {
      title: text("combine.look.title"),
      detail: text("combine.look.pairs", { done: look.done, of: look.of }),
    };
  }
  if (look.kind === "smoothing") {
    return {
      title: text("smooth.look.title"),
      detail: text("smooth.look.paths", {
        count: formatNumber(locale, look.count),
      }),
    };
  }
  if (look.kind === "assembling") {
    return { title: text("assemble.look"), detail: "" };
  }
  if (look.kind === "unfolding") {
    return {
      title: text("papercraft.look.title"),
      detail: text("papercraft.look.pieces", { laid: look.laid, of: look.of }),
    };
  }
  if (look.kind === "glide") {
    // What the scan of the O1's board found, outlined, and the prints gliding onto it.
    return {
      title: text(`o1.look.${look.what}`),
      detail: text(`o1.look.${look.what}Count`, { count: look.count }),
    };
  }
  if (look.kind === "trace") {
    // The blanks on a scan as they are found: roughly, along their rims, fitted.
    return {
      title: text("trace.look.title"),
      detail: text(`trace.look.${look.stage}`, {
        done: look.done,
        of: look.of,
      }),
    };
  }
  if (look.kind === "marks") {
    return {
      title: text("marks.look.title"),
      detail:
        look.stage === "close"
          ? text("marks.look.close", { done: look.done, of: look.of })
          : text(
              look.stage === "photo"
                ? "marks.look.photo"
                : "marks.look.finding",
            ),
    };
  }
  if (look.kind === "mosaic") {
    // Once the last photo is taken, they are matched and joined.
    return {
      title: text("mosaic.look.title"),
      detail:
        look.done < look.of
          ? text("mosaic.look.photos", { done: look.done, of: look.of })
          : text("mosaic.look.joining", { of: look.of }),
    };
  }
  const size = formatNumber(locale, look.size);
  return {
    title: text("nest.look.searching"),
    detail:
      look.kind === "placing"
        ? text("nest.look.placing", { size })
        : text(look.fits ? "nest.look.fits" : "nest.look.misses", { size }),
  };
}

/** The time that a job runs, as minutes and seconds, such as 1:05. */
export function jobTime(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The new pictures of Codex as a slideshow to choose one from: a heading that says
 * so, one picture large with arrows, a row of numbered thumbnails, and Use This One,
 * which sends the choice to the agent; placing the picture as it is and keeping it in
 * the chat are quieter beside it. Once chosen, the slideshow folds to the picture
 * chosen, and Show All brings the others back.
 */
export function slideshowHtml(
  pictures: readonly SlideShown[],
  text: Text = ENGLISH,
  chosen?: number,
  job?: string,
): string {
  const at = chosen ?? 0;
  const shown = pictures[at];
  if (!shown) {
    return "";
  }
  const count = pictures.length;
  const many = count > 1;
  const label = (number: number) =>
    escapeHtml(text("chat.picture", { number, count }));
  const vector = `<button type="button" class="slide-quiet" data-pick="vector">${iconOfSize(Spline, 14)}${escapeHtml(text("quick.vector"))}</button>`;
  return (
    `<li class="slideshow" data-index="${at}" tabindex="0"${chosen === undefined ? "" : ` data-chosen="${chosen}"`}${job === undefined ? "" : ` data-slides-job="${escapeHtml(job)}"`} aria-label="${escapeHtml(text(many ? "chat.slideTitle" : "chat.slideTitleOne", { count }))}">` +
    `<div class="slide-head"><span class="slide-title">${escapeHtml(text(many ? "chat.slideTitle" : "chat.slideTitleOne", { count }))}</span>` +
    `<span class="slide-chosen">${iconSvg(Check)}<span class="slide-chosen-text">${escapeHtml(many ? text("chat.slideChosen", { number: at + 1 }) : text("chat.slideChosenOne"))}</span></span>` +
    (many
      ? `<button type="button" class="slide-others" aria-expanded="false" data-label="${escapeHtml(text("chat.slideOthers"))}" data-fold="${escapeHtml(text("chat.slideFold"))}">${escapeHtml(text("chat.slideOthers"))}</button>`
      : "") +
    "</div>" +
    `<div class="slide-stage"><img class="slide" src="${escapeHtml(slideSource(shown))}" alt="${label(at + 1)}">` +
    (many
      ? `<button type="button" class="slide-step" data-slide="-1" aria-label="${escapeHtml(text("chat.slidePrevious"))}">${iconSvg(ChevronLeft)}</button>` +
        `<button type="button" class="slide-step next" data-slide="1" aria-label="${escapeHtml(text("chat.slideNext"))}">${iconSvg(ChevronRight)}</button>` +
        `<span class="slide-count">${at + 1} / ${count}</span>`
      : "") +
    "</div>" +
    (many
      ? `<div class="slide-thumbs">${pictures
          .map(
            (picture, each) =>
              `<button type="button" class="slide-thumb" data-slide-to="${each}" aria-pressed="${each === at}" aria-label="${label(each + 1)}"><img src="${escapeHtml(slideSource(picture))}" alt=""><span class="slide-number">${each + 1}</span></button>`,
          )
          .join("")}</div>`
      : "") +
    `<div class="slide-files" hidden>${pictures
      .map(
        (picture) =>
          `<span data-path="${escapeHtml(picture.path)}" data-url="${escapeHtml(slideSource(picture))}"></span>`,
      )
      .join("")}</div>` +
    `<div class="slide-actions"><button type="button" class="primary slide-choose" data-pick="choose">${escapeHtml(text("chat.choosePicture"))}</button>` +
    `<div class="slide-more"><button type="button" class="slide-quiet" data-pick="place">${escapeHtml(text("chat.placePicture"))}</button>` +
    vector +
    `<button type="button" class="slide-quiet" data-pick="keep">${escapeHtml(text("chat.keepPicture"))}</button>` +
    `<button type="button" class="slide-quiet slide-download" data-pick="download">${iconOfSize(Download, 14)}${escapeHtml(text("chat.download"))}</button></div></div>` +
    // Under the chosen picture: made into a drawing, one spot of it changed, or its style
    // for the project.
    `<div class="slide-after">${vector}<button type="button" class="slide-quiet" data-pick="region">${iconOfSize(Brush, 14)}${escapeHtml(text("chat.regionEdit"))}</button>` +
    `<button type="button" class="slide-quiet" data-pick="style">${iconOfSize(Palette, 14)}${escapeHtml(text("chat.styleReferenceSet"))}</button></div>` +
    "</li>"
  );
}

/** An icon of Lucide at a size of its own, in pixels. */
export function iconOfSize(
  icon: Parameters<typeof iconSvg>[0],
  size: number,
): string {
  return iconSvg(icon).replace(
    'width="24" height="24"',
    `width="${size}" height="${size}"`,
  );
}

/** A size of a file as the chat shows it: in KB below a MB, else in MB with a tenth. */
export function fileSizeText(bytes: number, text: Text): string {
  const tenths = Math.round((bytes / 1024 / 1024) * 10);
  return tenths < 10
    ? text("chat.sizeKb", { n: Math.max(1, Math.round(bytes / 1024)) })
    : text("chat.sizeMb", {
        whole: Math.floor(tenths / 10),
        tenth: tenths % 10,
      });
}

/**
 * When a file of the chat was made, as a date and a time of the day where the user is:
 * always the date, so that it holds the next day as well.
 */
export function madeText(made: number, text: Text): string {
  const date = new Date(made);
  const two = (value: number) => String(value).padStart(2, "0");
  return text("chat.made", {
    day: two(date.getDate()),
    month: two(date.getMonth() + 1),
    year: date.getFullYear(),
    hours: two(date.getHours()),
    minutes: two(date.getMinutes()),
  });
}

/**
 * What the card of a file of the chat says under its name: PDF and its size for a PDF,
 * else its size, and when it was made, where that is known.
 */
export function fileLine(
  file: {
    readonly name: string;
    readonly size: number;
    readonly made?: number;
  },
  text: Text,
): string {
  const size = fileSizeText(file.size, text);
  const line = /\.pdf$/i.test(file.name)
    ? text("chat.guideFile", { size })
    : size;
  return file.made === undefined
    ? line
    : `${line} · ${madeText(file.made, text)}`;
}

/**
 * The card of a file that the chat offers, such as a guide as a PDF: to download, and
 * to open; a guide that keeps what it is made of, also to edit.
 */
export function downloadHtml(
  event: {
    readonly file: string;
    readonly name: string;
    readonly size: number;
    readonly made?: number;
    readonly guide?: true;
  },
  text: Text,
): string {
  const pdf = /\.pdf$/i.test(event.name);
  const edit = event.guide
    ? `<button type="button" class="download-edit" data-file="${escapeHtml(event.file)}">${iconOfSize(Pencil, 14)}${escapeHtml(text("chat.guideEdit"))}</button>`
    : "";
  const open = pdf
    ? `${edit}<button type="button" class="download-open" data-file="${escapeHtml(event.file)}">${escapeHtml(text("chat.openFile"))}</button>`
    : edit;
  const made = event.made === undefined ? "" : ` data-made="${event.made}"`;
  return `<li class="message download" data-size="${event.size}"${made}><div class="download-card"><span class="download-kind" aria-hidden="true">${iconOfSize(FileText, 20)}</span><div class="download-text"><b class="download-name">${escapeHtml(event.name)}</b><small class="download-size">${escapeHtml(fileLine(event, text))}</small></div><div class="download-actions">${open}<button type="button" class="primary download-save" data-file="${escapeHtml(event.file)}" data-name="${escapeHtml(event.name)}">${iconOfSize(Download, 14)}${escapeHtml(text("chat.download"))}</button></div></div></li>`;
}

/** What draws a document onto the canvas, as index.ts sets it up with CanvasKit. */
export type Painter = (document: Document) => {
  objects: number;
  skipped: number;
};

export const TOOLS = [
  { id: "select", label: "Select", key: "v", icon: "mouse-pointer-2" },
  { id: "pen", label: "Pen", key: "p", icon: "pen-tool" },
  { id: "rectangle", label: "Rectangle", key: "r", icon: "square" },
  { id: "ellipse", label: "Ellipse", key: "e", icon: "circle" },
  { id: "text", label: "Text", key: "t", icon: "type" },
  { id: "measure", label: "Measure", key: "m", icon: "ruler" },
  { id: "hand", label: "Hand", key: "h", icon: "hand" },
] as const;
export type Tool = (typeof TOOLS)[number]["id"];

export const PANELS = [
  { id: "chat", label: "Chat", icon: "message-square" },
  { id: "layers", label: "Layers", icon: "layers" },
  { id: "inspector", label: "Inspector", icon: "sliders-horizontal" },
  { id: "history", label: "History", icon: "history" },
  { id: "features", label: "Features", icon: "list-tree" },
] as const;
export type Panel = (typeof PANELS)[number]["id"];

/**
 * The tool that a key chooses, as the key of each tool says, or null: a key with a
 * modifier, or in a field of text, belongs to the field or to a shortcut of the app.
 */
export function toolForKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  inField: boolean;
}): Tool | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.inField) {
    return null;
  }
  return TOOLS.find((tool) => tool.key === event.key.toLowerCase())?.id ?? null;
}

/** Zoom in or out by key: Cmd on macOS, Ctrl elsewhere, with + (or =) or −; null for another key. */
export function zoomStepForKey(
  event: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    inField: boolean;
  },
  platform: string,
): "zoom-in" | "zoom-out" | null {
  const command = platform === "darwin" ? event.metaKey : event.ctrlKey;
  if (!command || event.altKey || event.inField) {
    return null;
  }
  return event.key === "+" || event.key === "="
    ? "zoom-in"
    : event.key === "-"
      ? "zoom-out"
      : null;
}

/**
 * The zoom that Shift+0 (the real size), Shift+1 (the artboard) and Shift+2 (the
 * selection) choose, as in other editors; by the place of the key, so that it holds for
 * each layout of the keyboard.
 */
export function zoomForKey(event: {
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  inField: boolean;
}): "zoom-actual" | "zoom-fit" | "zoom-selection" | null {
  if (
    !event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.inField
  ) {
    return null;
  }
  const zooms = {
    Digit0: "zoom-actual",
    Digit1: "zoom-fit",
    Digit2: "zoom-selection",
  } as const;
  return zooms[event.code as keyof typeof zooms] ?? null;
}

/** The kinds of input that hold no text to type, whose keys therefore have no undo of their own. */
const UNTYPED_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/**
 * Whether the target of a key is a field that the user types text into, which keeps
 * Ctrl+Z (⌘Z) for its own undo of what was typed: a field of text, a box of several
 * lines or editable text. A box to tick, a slider, a list to choose from or a button
 * holds no typed text, so the keys of the history undo the drawing there.
 */
export function typesText(target: unknown): boolean {
  const element = target as {
    readonly tagName?: unknown;
    readonly type?: unknown;
    readonly isContentEditable?: unknown;
  } | null;
  if (typeof element?.tagName !== "string") {
    return false;
  }
  const tag = element.tagName.toLowerCase();
  return (
    tag === "textarea" ||
    (tag === "input" && !UNTYPED_INPUTS.has(String(element.type))) ||
    element.isContentEditable === true
  );
}

/**
 * The step of the history that a shortcut takes: Cmd+Z and Shift+Cmd+Z on macOS,
 * Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y elsewhere; null in a field of text, which has its own.
 */
export function historyForKey(
  event: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
    inField: boolean;
  },
  platform: string,
): "undo" | "redo" | null {
  const command = platform === "darwin" ? event.metaKey : event.ctrlKey;
  if (!command || event.altKey || event.inField) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === "z") {
    return event.shiftKey ? "redo" : "undo";
  }
  return key === "y" && platform !== "darwin" && !event.shiftKey
    ? "redo"
    : null;
}

/**
 * The command of the menu File that a shortcut runs, where the page runs them: on
 * Windows and Linux, whose windows have no menu bar. On macOS the menu bar runs them.
 */
export function fileForKey(
  event: {
    key: string;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
  },
  platform: string,
): FileCommand | null {
  if (platform === "darwin" || !event.ctrlKey || event.altKey) {
    return null;
  }
  switch (event.key.toLowerCase()) {
    case "n":
      return event.shiftKey ? null : "new";
    case "o":
      return event.shiftKey ? null : "open";
    case "s":
      return event.shiftKey ? "save-as" : "save";
    case "e":
      return event.shiftKey ? null : "export";
    case "i":
      return event.shiftKey ? null : "import";
    default:
      return null;
  }
}

/** The colours of the canvas, for the light or the dark appearance. */
export function canvasColors(dark: boolean): CanvasColors {
  return dark ? DARK : LIGHT;
}

/** The accent colour that the page uses: the system's, or blue where it has none. */
export function accentOf(appearance: Appearance): string {
  return appearance.accent && /^#[0-9a-f]{6}$/i.test(appearance.accent)
    ? appearance.accent
    : "#0a84ff";
}

/**
 * Draws the document of the app, lists its layers, and marks the canvas with what it
 * drew, which the end-to-end test reads.
 */
export async function mount(
  root: Pick<globalThis.Document, "querySelector">,
  api: AppApi,
  painter: Painter,
  text: Text = ENGLISH,
): Promise<Document> {
  const canvas = root.querySelector<HTMLCanvasElement>("#canvas");
  const layers = root.querySelector<HTMLElement>("#layers");
  if (!(canvas && layers)) {
    throw new Error("The page lacks the canvas #canvas or the list #layers.");
  }
  const document = await api.document();
  const drawn = painter(document);
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
  layers.innerHTML = layerRows(document, text);
  return document;
}

// The callers of page.ts keep these where they found them.
export { escapeHtml, layerRows };

/** The room that the canvas keeps beside the sidebar, in pixels, for the tools and a view. */
export const CANVAS_ROOM = 360;

/**
 * How wide the sidebar is when its left edge is dragged to a point of the window:
 * at least as narrow as its panels take, and leaving the canvas its room.
 */
export function sidebarWidth(
  pointerX: number,
  windowWidth: number,
  gap: number,
): number {
  const widest = Math.min(
    SIDEBAR_LIMITS[1],
    Math.max(SIDEBAR_LIMITS[0], windowWidth - CANVAS_ROOM),
  );
  return Math.round(
    Math.min(widest, Math.max(SIDEBAR_LIMITS[0], windowWidth - gap - pointerX)),
  );
}

/**
 * The tab of the sidebar that a key goes to from the one at `at` of `count`: the arrows
 * to the next or the one before, round, Home and End to the first and the last; null
 * for another key, or where no tab has the focus.
 */
export function panelTabStep(
  key: string,
  at: number,
  count: number,
): number | null {
  if (at < 0 || count === 0) {
    return null;
  }
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (at + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (at - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
