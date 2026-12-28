/**
 * What the tools of the agents work in: the workspace, with the history of the document and
 * what the app lends the tools, and what a tool is. The files of the tools, one for each
 * subject, take both from here; tools.ts lists them all.
 */

import type { z } from "zod";
import type { BlankRecord } from "../../shared/blanks/blank-record.ts";
import type { O1Board } from "../../shared/camera/board.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import type { Area, MosaicPlan } from "../../shared/camera/mosaic.ts";
import type { ScanDevice, ScanProgress } from "../../shared/device-scan.ts";
import type {
  BedCamera,
  BedPhoto,
  Point as BedPoint,
  BedView,
} from "../../shared/document/bed.ts";
import type { Framed } from "../../shared/document/clip.ts";
import type { InkPrices } from "../../shared/document/device-cost.ts";
import type {
  OffsetPair,
  Offsets,
} from "../../shared/document/device-offset.ts";
import type { History } from "../../shared/document/history.ts";
import type { Icon } from "../../shared/document/icons.ts";
import type { LetteringDraft } from "../../shared/document/lettering.ts";
import type { Machine } from "../../shared/document/machines.ts";
import type { ProcessModules } from "../../shared/document/materials.ts";
import {
  type Document,
  DocumentError,
  type Generated,
} from "../../shared/document/model.ts";
import type { Rates } from "../../shared/document/price.ts";
import type { QuoteRates } from "../../shared/document/quote.ts";
import type { ReadText } from "../../shared/document/text-read.ts";
import type { Progress } from "../../shared/limit-stop.ts";
import type { LiveStatus } from "../../shared/live.ts";
import type { NestLook } from "../../shared/nest-look.ts";
import type { Workshop } from "../../shared/paper.ts";
import type {
  NoView,
  WindowAsk,
  WindowView,
} from "../../shared/window-view.ts";
import type { AtommHost } from "../atomm-project.ts";
import type { BlankSearcher } from "../blank-trace.ts";
import type { MatScan } from "../c1/cutter.ts";
import type { DepthHost } from "../depth-maps.ts";
import type { OffsetPart } from "../device-steps.ts";
import type { AskCompare, AskGeometry, AskPicture } from "../geometry.ts";
import type { KeptGuide, ReadGuide } from "../guide-pdf.ts";
import type { Image3dMethod } from "../image3d.ts";
import type { LetteringTold } from "../lettering-job.ts";
import type { RecordStore } from "../library/record-store.ts";
import type { MaterialStore } from "../material-store.ts";
import type { NameLists } from "../name-lists.ts";
import type { Nesting } from "../nesting.ts";
import type { BlankLook, BoardScan } from "../o1/printer.ts";
import type { OrderBook } from "../orders/order-book.ts";
import type { PaperFormat } from "../paper-print.ts";
import type { PaperParts } from "../papercraft-ipc.ts";
import type { PictureDefaults } from "../picture-ask.ts";
import type { JobHooks, Made, PictureJobs } from "../picture-jobs.ts";
import type { PpiKeeper } from "../picture-ppi.ts";
import type { PictureOptions } from "../pictures.ts";
import type { PictureDecoder } from "../print-passes.ts";
import type { AskProduct } from "../product.ts";
import type { MarksPlacedNote } from "../project.ts";
import type { ResultBook } from "../results/result-book.ts";
import type { ReadBack } from "../solidcraft/back.ts";
import type {
  BuildResult,
  SolidcraftWork,
  ViewAsk,
} from "../solidcraft/build.ts";
import type { CapturedView } from "../solidcraft/views.ts";
import type { AskStills } from "../stills.ts";
import type { StockShelf } from "../stock-shelf.ts";
import type { TemplateLibrary } from "../templates.ts";
import type { UpscaleHost } from "../upscale-pictures.ts";
import type { Work } from "../work/jobs.ts";
import type { WrapAsk } from "../wrap-job.ts";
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
import type { DeviceTestReader } from "./device-test-tools.ts";
import type { WebHost } from "./web-tools.ts";

/** How the jobs of the user came out, as the tools reach it. */
export interface ResultsHost {
  readonly book: ResultBook;
}

/** The orders of the user as the tools reach them. */
export interface OrdersHost {
  readonly book: OrderBook;
  /** The file of the project that shows; null for one without. */
  readonly projectFile: () => string | null;
  /** The same, saved first where it has none; an error for the agent where the user cancels. */
  readonly saved: () => Promise<string>;
  /** A small picture of the drawing, for its order; undefined for an empty one. */
  readonly picture: () => Promise<string | undefined>;
  /** The currency of the settings. */
  readonly currency: () => string;
}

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
   * opened. The window asks the user about layers without power and speed, but where
   * `anyway` says that they answered already. Without it, the client opens nothing.
   */
  readonly openInXtool?:
    | ((
        plate: number,
        ids?: readonly string[],
        print?: number,
        anyway?: boolean,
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
   * how many, or null where the user cancelled; `anyway` as openInXtool takes it.
   * Without it, the client saves none.
   */
  readonly saveXtool?:
    | ((anyway?: boolean) => Promise<number | null>)
    | undefined;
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
  /** Who makes the products, for the papers of the business; no one named without it. */
  readonly workshop?: (() => Workshop) | undefined;
  /**
   * Makes a page of HTML into a file on paper, a PDF or a picture of the page. Without
   * it, the client makes no sheet to approve.
   */
  readonly printPaper?:
    | ((html: string, format: PaperFormat) => Promise<Uint8Array>)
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
   * Starts a picture that goes all the way round a cup in the background, its ends
   * joined: its job, or why none starts. Without it, the client makes none.
   */
  readonly startWrap?:
    | ((
        ask: WrapAsk,
        hooks?: JobHooks,
      ) => { readonly job: string } | { readonly refused: string })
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
  /**
   * Asks the user in a window whether something of theirs may be deleted for good, by
   * what it is called; without it, an agent deletes nothing that no undo brings back.
   */
  readonly confirmDelete?: ((what: string) => Promise<boolean>) | undefined;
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
  /** The name that a picture of the chat draws in a design, where change_name made it. */
  readonly nameOf?: ((file: string) => LetteringDraft | undefined) | undefined;
  /** Hears that another name is in its design, or that it didn't come there, for a word in the chat. */
  readonly named?: LetteringTold["done"] | undefined;
  /** The lists of names that are drawn into a design, each name by itself; without them, the client draws none. */
  readonly nameLists?: NameLists | undefined;
  /** The user's blanks, which hold for every project; without them, the client keeps none. */
  readonly blanks?: Blanks | undefined;
  /** The user's stock of sheets, blanks and offcuts; without it, the client keeps none. */
  readonly stock?: StockShelf | undefined;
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
  /** The user's orders; without it, the client knows none. */
  readonly orders?: OrdersHost | undefined;
  /** How the user's jobs came out; without it, the client knows of none. */
  readonly results?: ResultsHost | undefined;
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
    | ((
        key: string,
        anyway?: boolean,
      ) => Promise<{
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

/** What the tools take of the user's shelf of blanks. */
export type Blanks = Pick<
  RecordStore<BlankRecord>,
  "list" | "find" | "save" | "remove"
>;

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

/**
 * Asks the user before a tool deletes something of theirs that no undo brings back, by
 * what it is called; a DocumentError where they keep it, or nobody can ask them.
 */
export async function askToDelete(
  workspace: Workspace,
  what: string,
): Promise<void> {
  if (!(await workspace.confirmDelete?.(what))) {
    throw new DocumentError(
      `Nothing was deleted: Promptline asks the user in a window before ${what} goes for good, and they kept it. Don't call it again unless they ask for it anew.`,
    );
  }
}

/** Whether a result of a tool is a picture. */
export function isToolImage(result: unknown): result is ToolImage {
  return (
    typeof result === "object" &&
    result !== null &&
    (result as { image?: unknown }).image instanceof Uint8Array
  );
}

/** Where the fonts of this computer come from: their families, and the bytes of one. */
export interface FontSource {
  families(): Promise<readonly { family: string; style: string }[]>;
  bytes(family: string): Promise<Uint8Array | null>;
}

export interface Tool<Shape extends z.ZodRawShape = z.ZodRawShape> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly input: Shape;
  /** Whether the tool only reads. */
  readonly readOnly: boolean;
  run(workspace: Workspace, args: z.infer<z.ZodObject<Shape>>): unknown;
}

export function tool<Shape extends z.ZodRawShape>(
  definition: Tool<Shape>,
): Tool {
  return definition as unknown as Tool;
}
