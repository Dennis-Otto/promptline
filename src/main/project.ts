/**
 * The project of the window: the file that its document came from or went to, and
 * whether it changed since. It saves, opens and starts documents, and asks before it
 * drops changes that aren't saved. The dialogs come from Electron in the app and from
 * fakes in the tests.
 */

import { mkdir, open as openFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fromJson, inTexts } from "../shared/as-json.ts";
import { type ChatLog, EMPTY_CHAT, saidMore } from "../shared/chat-log.ts";
import {
  addedIds,
  withKeys,
  withSource,
} from "../shared/document/acknowledge.ts";
import { marksEdit, wantsMarks } from "../shared/document/align-marks.ts";
import { leanDocument, seedBoxes } from "../shared/document/check.ts";
import type { Offsets } from "../shared/document/device-offset.ts";
import { withoutPixels } from "../shared/document/dxf.ts";
import { EXTENSION, type LeftBehind } from "../shared/document/file.ts";
import { boxArea } from "../shared/document/frame-matters.ts";
import type { History } from "../shared/document/history.ts";
import {
  isWebp,
  needsWindow,
  type PictureSize,
  pictureSize,
  placeOf,
  startMm,
} from "../shared/document/image.ts";
import {
  type ImportWords,
  importEdit,
} from "../shared/document/import-plan.ts";
import {
  COLOR_NAMES,
  type ColorName,
} from "../shared/document/iron-template.ts";
import { isO1 } from "../shared/document/machines.ts";
import { type OwnWork, ownWork } from "../shared/document/material-library.ts";
import {
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
  type ProcessModules,
} from "../shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DocumentError,
  type DrawObject,
  MAX_PLATES,
  type Matrix,
  newId,
  plateArtboard,
  withOnly,
  withoutHelpers,
} from "../shared/document/model.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import type { AheadMessage, OpenedJson } from "../shared/document/patch.ts";
import {
  notesOf,
  type PdfRead,
  pageList,
  pdfImportEdit,
} from "../shared/document/pdf-import.ts";
import {
  plateDocument,
  plateLeft,
  plateObjects,
  platesOf,
  plateTop,
  takeAhead,
} from "../shared/document/plates.ts";
import type { Rescued } from "../shared/document/rescue.ts";
import { isTwoSided, sidedNames } from "../shared/document/sides.ts";
import { stepDocument } from "../shared/document/step-job.ts";
import { type DeviceStep, projectSteps } from "../shared/document/steps.ts";
import { documentSvg } from "../shared/document/svg.ts";
import type { SvgImport } from "../shared/document/svg-import.ts";
import { withVouched } from "../shared/document/vouched.ts";
import { workWithoutValues } from "../shared/document/without-values.ts";
import { modulesOn } from "../shared/document/x1-rotary.ts";
import { XTOOL_PROJECT } from "../shared/document/xcs-import.ts";
import { type PassInks, xsMachineOf } from "../shared/document/xs.ts";
import {
  MAX_XS,
  type XsNames,
  type XsRead,
  xsImportEdit,
} from "../shared/document/xs-import.ts";
import { type Text, textOf } from "../shared/i18n.ts";
import { failureWords } from "./failure-words.ts";
import type { AskPicture } from "./geometry.ts";
import { isPdf, PDF_FILE, PDF_LOCKED, readPdf } from "./pdf-read.ts";
import {
  type PassPrint,
  type PictureDecoder,
  passPrints,
  pictureDecoder,
  printOfStep,
  printsInPasses,
} from "./print-passes.ts";
import { restText } from "./rest-text.ts";
import { SeenFile } from "./seen-file.ts";
import type { SentFile, SentPart } from "./sent-file.ts";
import { NO_VERSIONS, type Version, type Versions } from "./versions.ts";
import type { ConvertWebp } from "./webp.ts";
import { type ToPlace, withoutRim } from "./without-rim.ts";
import { inlineWork, type Work, type XsMade } from "./work/jobs.ts";
import { SIDE_THREADS } from "./work/thread.ts";
import { writeNew, writeWhole } from "./write-whole.ts";
import { memoryWritten, type WrittenFiles } from "./written-files.ts";
import { zipFiles } from "./zip-pack.ts";

/** What the user answers when changes would be lost. */
export type Unsaved = "save" | "discard" | "cancel";

/** What the user answers where someone else wrote the file since: save under another name, over it, or not. */
export type SaveOver = "save-as" | "over" | "cancel";

export interface Dialogs {
  /** The path to save to, or null when the user cancels; why, where it isn't the user's own choice. */
  save(suggested: string, why?: string): Promise<string | null>;
  /** The path of a project to open, or null when the user cancels. */
  open(): Promise<string | null>;
  /** Asks what to do with the changes of the project of the name. */
  unsaved(name: string): Promise<Unsaved>;
  /** Asks what to do where someone else wrote the file of the name since it was opened or saved here. */
  over(name: string): Promise<SaveOver>;
  /** Tells the user that a file can't be opened or saved, and why. */
  failed(message: string, detail: string): Promise<void>;
  /** Tells the user that a project can't be opened, and why; true where they open the version kept of it instead. */
  earlier(message: string, detail: string): Promise<boolean>;
  /**
   * Tells the user that a project can't be opened, and why, but that something is left of
   * it: true where they open that, "earlier" where they open the version kept of it, which
   * is offered where there is one, and false where neither.
   */
  rest(
    message: string,
    detail: string,
    earlier: boolean,
  ): Promise<boolean | "earlier">;
  /** The path to export an SVG to, or null when the user cancels. */
  exportTo(suggested: string): Promise<string | null>;
  /** Tells the user what a file lacks, which they may want to know. */
  warned(message: string, detail: string): Promise<void>;
  /**
   * Tells the user which layers of a job for xTool Studio have no power and speed, and
   * what to choose; true where they hand it over all the same, as they set them there.
   */
  withoutValues(
    message: string,
    detail: string,
    saving: boolean,
  ): Promise<boolean>;
  /** The path of an SVG to import, or null when the user cancels. */
  importFrom(): Promise<string | null>;
  /** Asks whether to restore the changes that a crash left; true to restore them. */
  recover(): Promise<boolean>;
  /** The folder to save the files of an order to, or null when the user cancels. */
  folder(): Promise<string | null>;
}

/** The largest file that an import reads, in bytes; a project of xTool Studio may have more, MAX_XS. */
export const MAX_IMPORT = 20 * 1024 * 1024;

/**
 * How often the thread of the work checks an import again where the drawing changes
 * while it does, before the main process does it: changes that never stop, such as those
 * of an agent at work, keep no file out.
 */
const CHECKS_AGAIN = 3;

/** The ending of a project file, however its letters are written. */
const ENDING = new RegExp(`\\.${EXTENSION}$`, "i");

/** A project of xTool Studio, or one of xTool Creative Space, by the ending of its file. */
const XS_FILE = XTOOL_PROJECT;

/**
 * How a project without a file is named: the sample, in the language of the window,
 * or a project of xTool Studio that it was opened from, by the name of its file.
 */
export type ProjectName =
  | "sample"
  | {
      readonly title: string;
      /** Where its files for xTool Studio go while it has no file itself; without it, the user is asked to save it first. */
      readonly folder?: string | undefined;
    }
  | null;

/** The density of an exported picture, in dots per inch, as raster engraving takes it. */
export const PICTURE_DPI = 300;

/**
 * How many plates a save for xTool Studio makes and zips at once: one for each thread
 * side by side, as the file of a plate that holds its pictures deflates on one, 0.3 to
 * 0.5 s for a plate of a large project, which plate by plate took 3 to 5 s.
 */
export const PLATES_AT_ONCE = SIDE_THREADS;

/** How often a project is saved on leaving it, as long as it changes meanwhile, before the user is asked again. */
export const LEAVING_SAVES = 3;

/** What opens a file in xTool Studio: null where it did, else why not. */
export type OpenInXtool = (
  file: string,
) => string | null | Promise<string | null>;

/** What opening a design in xTool Studio did. */
export interface XtoolOpened {
  /** The name of the file without its ending, which the tab of xTool Studio shows. */
  readonly tab: string;
  /**
   * The tab of the state before, where this state went into a new file and so into a
   * new tab: xTool Studio only brings the tab of a file that it has open to the front,
   * as it was, so the old file would show the old state again.
   */
  readonly earlier?: string;
  /** The tabs of each print, where the print passes of the O1 opened several. */
  readonly tabs?: readonly string[];
  /** The alignment marks placed for the X1 or the C1 that cuts after the O1, else why not. */
  readonly marks?: MarksPlacedNote;
}

/**
 * The alignment marks that a file of the O1 got, as the window and the chat say it:
 * placed, again where the design changed, or not, where they found no room on the plate.
 */
export type MarksPlacedNote =
  | { readonly result: "placed"; readonly again: boolean }
  | { readonly result: "no-room"; readonly by: number };

/** The commands of the menu File, which the page sends too. */
export const PROJECT_COMMANDS = [
  "new",
  "open",
  "save",
  "save-as",
  "export",
  "import",
  "open-in-xtool",
  "save-xtool",
  "sample",
] as const;
export type ProjectCommand = (typeof PROJECT_COMMANDS)[number];

/**
 * The document with the cuts of its layers with a kerf made up for, which the window
 * computes; why not where it can't. Of the objects named alone, where an export takes
 * some: what lies round them tells which of them are holes.
 */
export type MakeUpForKerf = (
  document: Document,
  only?: readonly string[],
) => Promise<Document | { unavailable: string }>;

/** The file, the name and the revision of the last save of a project, as its tab hands it over. */
export interface ProjectState {
  readonly file: string | null;
  /** Whether it is the sample or a project of xTool Studio, which have no file. */
  readonly named: ProjectName;
  readonly saved: number;
  /** The chat of the last save, none unless given: what the user said since is a change too. */
  readonly kept?: ChatLog;
  /** Its file as it was read or written last. */
  readonly seen?: SeenFile;
}

/**
 * The file and the last save of a project: the very same while its tab is parked, so that
 * a save that ends then, or a file that the user names then, still counts for the project
 * that it is about, and so that what waits knows whether another project came meanwhile.
 */
class OwnState implements ProjectState {
  file: string | null;
  readonly named: ProjectName;
  saved: number;
  kept: ChatLog;
  seen: SeenFile;

  constructor(state: ProjectState) {
    this.file = state.file;
    this.named = state.named;
    this.saved = state.saved;
    this.kept = state.kept ?? EMPTY_CHAT;
    this.seen = state.seen ?? new SeenFile();
  }
}

/** A project as it is at a moment, which its file gets, though it goes on meanwhile. */
interface Moment {
  readonly own: OwnState;
  readonly revision: number;
  readonly document: Document;
  readonly chat: ChatLog;
}

/** The most characters of the name of an object, a plate or a pass in the name of a file, of which a system takes 255 in all. */
const MOST_NAME = 60;

/** A name that a file name can hold, its characters that no system allows as _. */
function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "_");
}

/**
 * A name of the drawing, such as that of an object, after that of the project in the
 * name of a file: on one line, as a text of several names its object so, and cut short
 * where it is long.
 */
function shortName(name: string): string {
  const letters = [
    ...safeName(name)
      .replace(/[\s\p{Cc}]+/gu, " ")
      .trim(),
  ];
  return letters.length > MOST_NAME
    ? `${letters.slice(0, MOST_NAME - 1).join("")}…`
    : letters.join("");
}

/** Whether there is a file or a folder of a path. */
function isThere(file: string): Promise<boolean> {
  return stat(file).then(
    () => true,
    () => false,
  );
}

/** Whether a file for xTool Studio has the name, alone or with a number after it, "Box (2).xs". */
function namedSo(file: string, name: string): boolean {
  const base = path.basename(file);
  return (
    base === `${name}.xs` ||
    (base.startsWith(`${name} (`) &&
      /^[1-9]\d*\)\.xs$/.test(base.slice(name.length + 2)))
  );
}

/** Where the chat of the project lives, which its file keeps and which opening it replaces. */
export interface ChatHolder {
  get(): ChatLog;
  set(chat: ChatLog): void;
}

export class Project {
  /**
   * The file and the last save of the project worked on. Another one means another
   * project: what waited before it reads the drawing, such as an export for its pictures,
   * stops then rather than taking that of another tab.
   */
  #own: OwnState;
  /** The chat of a project just taken up, until the windows have its drawing (settle). */
  #coming: ChatLog | null = null;
  readonly #history: History;
  readonly #dialogs: Dialogs;
  readonly #app: string;
  readonly #changed: (document: Document) => void;
  readonly #text: Text;
  readonly #picture: AskPicture;
  readonly #chat: ChatHolder;
  readonly #kerf: MakeUpForKerf;
  readonly #xtool: OpenInXtool;
  /** The sample project that the menu opens as a copy, in the language of the window, if the app brings one. */
  #sample: () => string | null;
  /** The plate, counted from 0, that the window shows, which xTool Studio opens. */
  #plate = 0;
  /** Who packs and reads the project files, off the main process in the app. */
  readonly #work: Work;
  /** The module of the X1 for each kind of work, as the settings choose them, which the files for xTool Studio take. */
  modules: () => ProcessModules = () => DEFAULT_MODULES;
  /** The user's library of materials, whose values objects with a process of their own take. */
  library: () => readonly Material[] = () => MATERIALS;
  /** The files that Promptline wrote for xTool Studio beside its projects, with their designs. */
  written: WrittenFiles = memoryWritten();
  /** The earlier versions of the projects, which a save adds to; none without a folder of data. */
  versions: Versions = NO_VERSIONS;
  /** A time in the language of the window, such as that of an earlier version. */
  when: (time: number) => string = (time) => new Date(time).toISOString();
  /** Reads the pixels of a picture for its print passes: PNG here, the rest by Electron's codec in the app. */
  decodePicture: PictureDecoder = pictureDecoder();
  /** Waits for the pictures that are being brought to 500 pixels per inch, before an export reads them. */
  settled: () => Promise<unknown> = async () => {};
  /** Makes a WebP that comes in the PNG or the JPEG that the window makes of it, and a JPEG to be turned an upright one. */
  convertWebp: ConvertWebp = async () => ({
    unavailable: "the window of Promptline isn't open",
  });
  /** Hears of a project just read from its file, before its document takes the place of the one worked on, as the thread that read it gave it. */
  opened: (document: Document, json: OpenedJson) => void = () => {};
  /** Hears what the thread worked out ahead of a project that it read, by the number of its opening; null where it couldn't. */
  ahead: (worked: AheadMessage) => void = () => {};
  /** Hears of the files that went to xTool Studio together, or were saved for it. */
  sent: (files: readonly SentFile[]) => void = () => {};
  /** Hears of a file that came in onto layers of its own, which the window shows with what each does. */
  imported?: (file: {
    readonly file: string;
    readonly layers: string[];
  }) => void;
  /**
   * @param changed called with the document after it was replaced, by opening or
   *   starting one, and after each save, so that the windows draw it and its title.
   */
  constructor(
    history: History,
    dialogs: Dialogs,
    app: string,
    changed: (document: Document) => void,
    text: Text = textOf("en"),
    picture: AskPicture = async () => ({
      unavailable: "the window of Promptline isn't open",
    }),
    chat: ChatHolder = { get: () => EMPTY_CHAT, set: () => {} },
    kerf: MakeUpForKerf = async (document) => document,
    xtool: OpenInXtool = () => "xTool Studio isn't available here.",
    sample: () => string | null = () => null,
    work: Work = inlineWork,
  ) {
    this.#work = work;
    this.#sample = sample;
    this.#xtool = xtool;
    this.#kerf = kerf;
    this.#chat = chat;
    this.#picture = picture;
    this.#history = history;
    this.#dialogs = dialogs;
    this.#app = app;
    this.#changed = changed;
    this.#text = text;
    this.#own = new OwnState({
      file: null,
      named: null,
      saved: history.revision,
      kept: chat.get(),
    });
  }

  /** The name of the file without its extension, or Untitled before the first save. */
  get name(): string {
    return this.#nameOf(this.#own);
  }

  #nameOf({ file, named }: ProjectState): string {
    return file
      ? path.basename(file).replace(ENDING, "")
      : named === "sample"
        ? this.#text("file.sampleName")
        : (named?.title ?? this.#text("window.untitled"));
  }

  /** Whether it is a new document as it began: no file, no name, no steps to save. */
  get pristine(): boolean {
    return this.#own.file === null && this.#own.named === null && !this.dirty;
  }

  /** Its file, its name and the revision of its last save, parked with its history. */
  park(): ProjectState {
    return this.#own;
  }

  /**
   * Takes up a project that was parked, with its chat, which `settle` shows once the
   * windows have its drawing; its history is taken up on its own.
   */
  resume(state: ProjectState, chat: ChatLog | null = null): void {
    this.#own = state instanceof OwnState ? state : new OwnState(state);
    this.#coming = chat;
  }

  /** Shows the chat of the project just taken up, whose long list takes the windows longer than its drawing. */
  settle(): void {
    const chat = this.#coming;
    this.#coming = null;
    if (chat) {
      this.#chat.set(chat);
    }
  }

  /** The name and whether it has changes, of a parked project at its revision with its chat. */
  describe(
    state: ProjectState,
    revision: number,
    chat: ChatLog = EMPTY_CHAT,
  ): { name: string; dirty: boolean } {
    return {
      name: this.#nameOf(state),
      dirty:
        revision !== state.saved || saidMore(chat, state.kept ?? EMPTY_CHAT),
    };
  }

  get file(): string | null {
    return this.#own.file;
  }

  /**
   * Whether the project changed since it was opened, started or saved: its document, or
   * what the user said in its chat, which its file keeps too.
   */
  get dirty(): boolean {
    return (
      this.#history.revision !== this.#own.saved ||
      saidMore(this.#coming ?? this.#chat.get(), this.#own.kept)
    );
  }

  /** The title of the window: the name, and whether it has changes, as macOS says it. */
  get title(): string {
    return this.dirty
      ? this.#text("window.edited", { name: this.name })
      : this.name;
  }

  /** Runs a command of the menu File; false when it didn't happen. */
  run(command: ProjectCommand): Promise<boolean> {
    switch (command) {
      case "new":
        return this.create();
      case "open":
        return this.open();
      case "save":
        return this.save();
      case "save-as":
        return this.saveAs();
      case "export":
        return this.export();
      case "import":
        return this.import();
      case "open-in-xtool":
        return this.openInXtool().then((opened) => opened !== null);
      case "save-xtool":
        return this.saveXtool().then((files) => files !== null);
      case "sample":
        return this.openSample();
    }
  }

  /**
   * Imports a picture onto a new layer on top, named after the file, for raster
   * engraving, in the middle of the plate that shows, no larger than it and as sharp as
   * an engraving has to be.
   */
  #importPicture(
    name: string,
    size: PictureSize,
    { bytes, cut }: ToPlace,
  ): boolean {
    const document = this.#history.document;
    const layer = newId(document, "layer");
    const id = newId(document, "image");
    const artboard = plateArtboard(document, this.plate);
    const { width, height } = startMm(size, artboard);
    const middle = (room: number, taken: number) =>
      Math.round((room - taken) * 50) / 100;
    const x = plateLeft(document, this.plate) + middle(artboard.width, width);
    const y = plateTop(document, this.plate) + middle(artboard.height, height);
    // Without its clear rim, what it shows stays where the whole picture showed it, so
    // that pictures of one frame still lie on each other.
    const frame = { width, height, transform: [1, 0, 0, 1, x, y] as Matrix };
    const placed = cut ? placeOf(frame, boxArea(frame, cut.box, cut)) : frame;
    this.#history.commit({
      label: `Import ${name}`,
      author: { kind: "user" },
      operations: [
        {
          type: "add-layer",
          layer: {
            id: layer,
            name: name.replace(/\.(png|jpe?g|webp)$/i, ""),
            visible: true,
            locked: false,
            process: "engrave-raster",
            objects: [],
          },
          index: document.layers.length,
        },
        {
          type: "add-object",
          layer,
          index: 0,
          object: {
            id,
            kind: "image",
            name: name.replace(/\.(png|jpe?g|webp)$/i, ""),
            ...placed,
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            src: `data:image/${size.type};base64,${Buffer.from(bytes).toString("base64")}`,
          },
        },
      ],
    });
    this.#changed(this.#history.document);
    return true;
  }

  /**
   * Imports the shapes of an SVG or a DXF file onto new layers on top, one for each kind of
   * work that the file tells apart, as one step that undo takes back; the window shows what
   * each layer does (`imported`). Says what the file had that Promptline can't draw yet. A picture comes onto a layer of its own, a project of xTool Studio or of
   * xTool Creative Space with its layers. The file given, such as one dropped onto the window, or one that the
   * user chooses.
   */
  async import(given?: string): Promise<boolean> {
    // The project that the user imports into: another tab may show by the answer.
    const own = this.#own;
    const file = given ?? (await this.#dialogs.importFrom());
    if (!file) {
      return false;
    }
    const name = path.basename(file);
    const fail = this.#failure(name);
    if (XS_FILE.test(name)) {
      const read = await this.#readXs(file, fail);
      return read !== null && this.#importXs(name, read, fail, own);
    }
    let imported: SvgImport;
    try {
      const data = await this.#readUpTo(file, MAX_IMPORT);
      if (PDF_FILE.test(name)) {
        return this.importPdf(name, data, fail, own);
      }
      // A picture comes in as it is, at its size, a WebP as the PNG or the JPEG that
      // the window makes of it, and an upright photo of a phone, which is stored lying,
      // as an upright one; anything else is read as SVG.
      let bytes = data;
      if (needsWindow(bytes)) {
        const made = await this.convertWebp(bytes);
        if (!("unavailable" in made)) {
          bytes = made.bytes;
        } else if (isWebp(bytes)) {
          return fail(this.#text("file.webpUnread", { why: made.unavailable }));
        }
      }
      const picture = pictureSize(bytes);
      if (picture) {
        const shown = await withoutRim(
          this.#work,
          this.#history.document,
          bytes,
          {},
        );
        return own === this.#own
          ? this.#importPicture(name, picture, shown)
          : fail(this.#text("file.otherTab"));
      }
      // Read in the thread of the work, as a traced picture of 20 MB takes a second.
      imported = await this.#work.run("readShapes", {
        bytes: data,
        dxf: /\.dxf$/i.test(name),
      });
    } catch (error) {
      return fail(this.#why(error));
    }
    if (imported.shapes.length === 0) {
      return fail(this.#text("file.importEmpty"));
    }
    const made = await this.#putIn(
      (document) => importEdit(document, imported, name, this.#importWords()),
      fail,
      own,
    );
    if (!made) {
      return false;
    }
    this.imported?.({
      file: name,
      layers: made.layers.map(({ id }) => id),
    });
    if (imported.skipped.length > 0) {
      await this.#dialogs.warned(
        this.#text("file.importLeft", { file: name }),
        this.#text("file.importWhy", { kinds: imported.skipped.join(", ") }),
      );
    }
    return true;
  }

  /**
   * Commits the step that puts a file into the drawing, which `edit` makes for the
   * drawing as it is, with the findings that the file's own shapes bring marked as in
   * the template: the thread of the work finds them, as the check of 10,000 shapes
   * takes a second. Where the drawing changed meanwhile, the step is made anew, for
   * what it is then, and its findings looked for again, there too for the first
   * CHECKS_AGAIN times. What `edit` made; null after saying why nothing came in, such
   * as where another tab shows by then, which the file doesn't go into.
   */
  async #putIn<
    Edit extends {
      readonly label: string;
      readonly operations: readonly Operation[];
    },
  >(
    edit: (document: Document) => Edit,
    fail: (why: string) => Promise<boolean>,
    own: OwnState,
  ): Promise<Edit | null> {
    try {
      let document = this.#history.document;
      let made = edit(document);
      let operations = await this.#sourced(document, made.operations);
      let again = 0;
      while (own === this.#own && this.#history.document !== document) {
        document = this.#history.document;
        made = edit(document);
        operations =
          again < CHECKS_AGAIN
            ? await this.#sourced(document, made.operations)
            : withSource(document, made.operations);
        again += 1;
      }
      if (own !== this.#own) {
        await fail(this.#text("file.otherTab"));
        return null;
      }
      this.#history.commit({
        label: made.label,
        author: { kind: "user" },
        operations,
      });
      this.#changed(this.#history.document);
      return made;
    } catch (error) {
      await fail((error as Error).message);
      return null;
    }
  }

  /** The operations of a step that puts in a file, as withSource, the check of its shapes in the thread of the work. */
  async #sourced(
    document: Document,
    operations: readonly Operation[],
  ): Promise<Operation[]> {
    const added = addedIds(operations);
    // The import wrote the base64 of the file's pictures itself, which needs no check.
    const pictures = operations.flatMap((operation) =>
      operation.type === "add-object" && operation.object.kind === "image"
        ? [operation.object.src]
        : [],
    );
    const after = withVouched(
      new Set(pictures),
      () => applyAll(document, operations).document,
    );
    const keys = await this.#work.run("sourceKeys", {
      document: leanDocument(withOnly(after, added)),
      added,
    });
    return withKeys(after, operations, keys);
  }

  /** Imports the data of a PDF that the clipboard holds. */
  pastePdf(bytes: Uint8Array): Promise<boolean> {
    return this.importPdf(this.#text("file.pastedPdf"), bytes);
  }

  /** Tells the user that the file of the name couldn't be imported, and why; false. */
  #failure(name: string): (why: string) => Promise<boolean> {
    return async (why) => {
      await this.#dialogs.failed(
        this.#text("file.notImported", { file: name }),
        why,
      );
      return false;
    };
  }

  /**
   * Imports the pages of a PDF, or of an .ai with its PDF inside, as one step that undo
   * takes back: its paths onto a layer for each colour, its pictures onto one that
   * engraves them, true to size; the first page onto the plate shown, each further one
   * onto a new plate. Says what came in changed, such as text without an outline.
   */
  async importPdf(
    name: string,
    bytes: Uint8Array,
    fail = this.#failure(name),
    own = this.#own,
  ): Promise<boolean> {
    if (!isPdf(bytes)) {
      return fail(
        this.#text(/\.ai$/i.test(name) ? "file.aiNoPdf" : "file.noPdf"),
      );
    }
    let read: PdfRead;
    try {
      read = await readPdf(bytes, undefined, this.#work);
    } catch (error) {
      const why = (error as Error).message;
      return fail(why === PDF_LOCKED ? this.#text("file.pdfLocked") : why);
    }
    const notes = notesOf(read.pages);
    const texts = notes.loose.map((each) => each.text.trim());
    const loose =
      texts.length > 0
        ? [
            this.#text("file.pdfLoose", {
              texts: `${texts.slice(0, 10).join(", ")}${texts.length > 10 ? ", …" : ""}`,
            }),
          ]
        : [];
    if (read.pages.every((page) => page.drawing.drawn.length === 0)) {
      return fail([this.#text("file.importEmpty"), ...loose].join("\n\n"));
    }
    const edit = await this.#putIn(
      (document) =>
        pdfImportEdit(
          document,
          read.pages,
          name.replace(PDF_FILE, ""),
          this.plate,
          {
            pictures: this.#text("file.pdfPictures"),
            dashed: this.#text("file.pdfDashed"),
          },
        ),
      fail,
      own,
    );
    if (!edit) {
      return false;
    }
    const left = [
      ...edit.pagesLeft,
      ...Array.from(
        { length: read.count - read.pages.length },
        (_, at) => read.pages.length + at + 1,
      ),
    ];
    const lines = [
      ...notes.leftOut.map((kind) => this.#text(`file.pdf.${kind}`)),
      ...loose,
      ...(notes.partly > 0
        ? [this.#text("file.pdfPartly", { count: notes.partly })]
        : []),
      ...(left.length > 0
        ? [
            this.#text("file.pdfPagesLeft", {
              pages: pageList(left),
              max: MAX_PLATES,
            }),
          ]
        : []),
    ];
    if (lines.length > 0) {
      await this.#dialogs.warned(
        this.#text("file.pdfChanged", { file: name }),
        lines.join("\n"),
      );
    }
    return true;
  }

  /** The words for the layers of an import, in the language of the window. */
  #importWords(): ImportWords {
    const text = this.#text;
    return {
      lines: text("import.lines"),
      dashed: text("import.dashed"),
      centre: text("import.centre"),
      area: text("import.area"),
      wide: text("import.wide"),
      picture: text("import.picture"),
      clear: text("import.clear"),
      colors: Object.fromEntries(
        (Object.keys(COLOR_NAMES) as ColorName[]).map((name) => [
          name,
          text(`ironTemplate.color.${name}`),
        ]),
      ) as Record<ColorName, string>,
    };
  }

  /** The names of the layers and the groups of a project of xTool Studio, in the language of the window. */
  #xsNames(): XsNames {
    const text = this.#text;
    return {
      group: text("xs.group"),
      layer: {
        cut: text("process.cut"),
        score: text("process.score"),
        "engrave-vector": text("process.engrave-vector"),
        "engrave-raster": text("process.engrave-raster"),
        "print-and-cut": text("process.print-and-cut"),
        none: text("xs.layer"),
      },
    };
  }

  /**
   * The bytes of a file of at most `most`: its size first, so that a large file isn't
   * read for nothing; by one handle, so that what is read is the file whose size was
   * looked at.
   */
  async #readUpTo(file: string, most: number): Promise<Uint8Array> {
    const handle = await openFile(file, "r");
    try {
      const { size } = await handle.stat();
      if (size > most) {
        const mb = (bytes: number) => Math.ceil(bytes / 1024 / 1024);
        throw new Error(
          this.#text("file.tooLarge", { size: mb(size), most: mb(most) }),
        );
      }
      return new Uint8Array(await handle.readFile());
    } finally {
      await handle.close();
    }
  }

  /** Why something with a file failed, as the user reads it. */
  #why(error: unknown): string {
    return failureWords(error, this.#text);
  }

  /** A project of xTool Studio or of xTool Creative Space read from its file; null where it can't be, which `fail` says. */
  async #readXs(
    file: string,
    fail: (why: string) => Promise<boolean>,
  ): Promise<XsRead | null> {
    try {
      const bytes = await this.#readUpTo(file, MAX_XS);
      // Read by the thread of the work, as one with many pictures takes seconds.
      return await this.#work.run("readXtool", {
        name: file,
        bytes,
        names: this.#xsNames(),
      });
    } catch (error) {
      await fail(this.#why(error));
      return null;
    }
  }

  /** Says which objects of a project of xTool Studio stayed out, where any did. */
  async #leftOut(name: string, skipped: readonly string[]): Promise<void> {
    if (skipped.length > 0) {
      await this.#dialogs.warned(
        this.#text("file.importLeft", { file: name }),
        this.#text("file.importWhy", { kinds: skipped.join(", ") }),
      );
    }
  }

  /**
   * Puts the layers and the objects of a project of xTool Studio into the document as
   * one step, as the layers on top, or in its place where it has no objects yet.
   */
  async #importXs(
    name: string,
    read: XsRead,
    fail: (why: string) => Promise<boolean>,
    own: OwnState,
  ): Promise<boolean> {
    if (Object.keys(read.document.objects).length === 0) {
      return fail(this.#text("file.importEmpty"));
    }
    const edit = await this.#putIn(
      (document) =>
        xsImportEdit(document, read.document, name.replace(XS_FILE, "")),
      fail,
      own,
    );
    if (!edit) {
      return false;
    }
    await this.#leftOut(name, [...read.skipped, ...edit.left]);
    return true;
  }

  /** The plate, counted from 0, that the window shows and xTool Studio opens. */
  get plate(): number {
    return Math.min(this.#plate, platesOf(this.#history.document) - 1);
  }

  set plate(at: number) {
    this.#plate = Number.isInteger(at) && at >= 0 ? at : 0;
  }

  /** The names of the plates, with the side of each plate of two sides in words. */
  #sidedNames(document: Document): string[] | undefined {
    return sidedNames(
      document,
      this.#text("plates.front"),
      this.#text("plates.back"),
    );
  }

  /**
   * The name of a plate of the drawing: the project's alone where it takes one, and
   * the name that the user or the agent gave the plate after its number.
   */
  #plateName(at: number, of: number, alias = ""): string {
    const base = safeName(this.name);
    const named =
      of === 1
        ? base
        : this.#text("order.plateFile", { name: base, at: at + 1, of });
    return alias ? `${named} – ${shortName(alias)}` : named;
  }

  /**
   * The file of the project, saved first where it has none, where the user chooses, the
   * dialog saying why; null where the user cancels. Files that go beside the project,
   * such as those for xTool Studio and SolidCraft, take its folder.
   */
  async saveFirst(why: string): Promise<string | null> {
    // The file of this project, though another tab may show once it is saved.
    const own = this.#own;
    if (!own.file && !(await this.saveAs(why))) {
      return null;
    }
    return own.file;
  }

  /**
   * The folder of the files for xTool Studio: that of the project, saved first where it
   * has no file; that of a drawing which Promptline made for itself where it names one,
   * which nobody needs to save. Null where the user cancels.
   */
  async #xtoolFolder(): Promise<string | null> {
    const { file, named } = this.#own;
    if (!file && named && named !== "sample" && named.folder) {
      try {
        await mkdir(named.folder, { recursive: true });
      } catch (error) {
        return this.#notOpened(this.#why(error));
      }
      return named.folder;
    }
    const project = await this.saveFirst(this.#text("xtool.saveFirst"));
    return project && path.dirname(project);
  }

  /**
   * Opens the document in xTool Studio: as a project of xTool Studio beside the project,
   * named as it is, without the helpers, the cuts with a kerf made up for; says which
   * objects it lacks, or why it didn't open. A project without a file is saved first,
   * where the user chooses. A design that it opened already, as it is still, opens its
   * file again, as xTool Studio or the user left it, rather than a copy each time, and
   * xTool Studio shows its tab. A new state goes into a new file, never into one that
   * Promptline wrote before or that is there: xTool Studio only brings the tab of a file
   * that it has open to the front, as it was, and a tab may still show each file. The
   * first new file takes the name, each after it the next number after the name, as
   * "Box (2)", and opens in a new tab; what it did names the tab of the state before,
   * which the user may close. A drawing of several plates opens the plate that the
   * window shows, or the one asked for, alone, as each is a job of its own; `only` opens
   * these objects of it alone, under the name of the first. Null where nothing opened.
   */
  async openInXtool(
    at?: number,
    only?: readonly string[],
    pass?: number,
    // Whether the user said already that they set missing values in xTool Studio.
    anyway = false,
  ): Promise<XtoolOpened | null> {
    if (at !== undefined) {
      this.plate = at;
    }
    const own = this.#own;
    const folder = await this.#xtoolFolder();
    if (folder === null) {
      return null;
    }
    await this.settled();
    if (own !== this.#own) {
      return this.#notOpened(this.#text("file.otherTab"));
    }
    // The marks of a print of the O1 that the X1 or the C1 cuts after it, not of a part.
    const marks = only ? undefined : this.#marked(this.plate);
    const whole = this.#history.document;
    const plates = platesOf(whole);
    const shown = this.plate;
    // The names now, before the window is asked for the kerf: another tab may show then.
    const plateName = this.#plateName(
      shown,
      plates,
      this.#sidedNames(whole)?.[shown] ?? "",
    );
    // The objects alone under the name of the first, and how many more.
    const name = only
      ? `${plateName} – ${shortName((whole.objects[only[0] as string] as DrawObject).name)}${only.length > 1 ? ` +${only.length - 1}` : ""}`
      : plateName;
    const title = plates > 1 || only ? name : this.name;
    const document = await this.#madeUpForKerf(
      withoutHelpers(plates > 1 ? plateDocument(whole, shown) : whole),
      "xtool.notOpened",
      only,
    );
    if (!(document && (anyway || (await this.#valuesThere([document]))))) {
      return null;
    }
    const went = await this.#passesToXtool(
      folder,
      name,
      title,
      document,
      { plate: shown, ...(only ? { some: true } : {}) },
      pass,
    );
    return went && marks ? { ...went, marks } : went;
  }

  /**
   * A plate in xTool Studio under the name and the title: as it is, or, where pictures
   * on it print in passes on the O1, each print its own project, one after the other,
   * or the print of the number `pass` alone. Null where nothing opened.
   */
  async #passesToXtool(
    folder: string,
    name: string,
    title: string,
    document: Document,
    part: SentPart,
    pass?: number,
  ): Promise<XtoolOpened | null> {
    if (!printsInPasses(document)) {
      return pass
        ? this.#notOpened(this.#text("pass.noPrint", { at: pass + 1 }))
        : this.#sentToXtool(folder, name, title, document, part);
    }
    // Each print of the passes of the O1 its own project, one after the other.
    const prints = await this.#prints(document, pass);
    if (!prints) {
      return null;
    }
    const tabs: string[] = [];
    let opened: XtoolOpened | null = null;
    for (const print of prints) {
      const printName = this.#printName(print);
      opened = await this.#sentToXtool(
        folder,
        `${name} – ${printName}`,
        `${title} – ${printName}`,
        print.document,
        { ...part, print: print.at },
        print.inks,
      );
      if (!opened) {
        return null;
      }
      tabs.push(opened.tab);
    }
    return tabs.length > 1 ? { ...(opened as XtoolOpened), tabs } : opened;
  }

  /** Says why the drawing didn't open in xTool Studio; null. */
  async #notOpened(why: string): Promise<null> {
    await this.#dialogs.failed(this.#text("xtool.notOpened"), why);
    return null;
  }

  /**
   * The prints of the print passes of a plate, `only` that of a number; null after
   * saying why they couldn't be made, under the heading of opening them or, `saving`,
   * of saving them.
   */
  async #prints(
    document: Document,
    only?: number,
    saving = false,
    made?: ReturnType<typeof passPrints>,
  ): Promise<readonly PassPrint[] | null> {
    const prints = await (made ??
      passPrints(document, this.#work, this.decodePicture, only));
    if ("unreadable" in prints) {
      const why = this.#text("pass.unreadable", { name: prints.unreadable });
      if (saving) {
        await this.#dialogs.failed(this.#text("order.notSaved"), why);
        return null;
      }
      return this.#notOpened(why);
    }
    return prints.length > 0
      ? prints
      : // Only a print of a number may be missing: the first is always there.
        this.#notOpened(this.#text("pass.noPrint", { at: Number(only) + 1 }));
  }

  /** The name of a print of the passes for its file: its number and its ink, or the name of its pass. */
  #printName(print: PassPrint): string {
    const at = print.at + 1;
    return print.pass
      ? this.#text("pass.file", {
          at,
          ink: shortName(
            print.pass.name ?? this.#text(`pass.ink.${print.pass.ink}`),
          ),
        })
      : this.#text("pass.print", { at });
  }

  /**
   * Opens one step of a project on several devices in xTool Studio, as Open in xTool
   * Studio does its plate: the step's objects alone on the working area of its device,
   * moved by the offset kept for the device that printed before it, under the name of
   * the plate and the step, such as "Box – 2 · X1 schneiden". Null where the user
   * cancelled, the drawing has no such step, or it couldn't be opened, which the user
   * is told.
   */
  async openStepInXtool(
    key: string,
    offsets: Offsets,
    title: (step: DeviceStep, document: Document) => string,
    anyway = false,
  ): Promise<XtoolOpened | null> {
    const own = this.#own;
    const folder = await this.#xtoolFolder();
    if (folder === null) {
      return null;
    }
    await this.settled();
    if (own !== this.#own) {
      return this.#notOpened(this.#text("file.otherTab"));
    }
    const found = projectSteps(this.#history.document).find(
      (each) => each.key === key,
    );
    if (!found) {
      return null;
    }
    this.plate = found.plate;
    // The O1's print of a plate whose lines the X1 or the C1 cuts after it gets its
    // alignment marks first, which its step then prints.
    const marks = isO1(found.device) ? this.#marked(found.plate) : undefined;
    const whole = this.#history.document;
    const step = projectSteps(whole).find(
      (each) => each.key === key,
    ) as DeviceStep;
    const name = `${this.#plateName(
      step.plate,
      platesOf(whole),
      this.#sidedNames(whole)?.[step.plate] ?? "",
    )} – ${shortName(title(step, whole))}`;
    const document = await this.#madeUpForKerf(
      withoutHelpers(stepDocument(whole, step, offsets)),
    );
    if (!(document && (anyway || (await this.#valuesThere([document]))))) {
      return null;
    }
    // A print of the passes of the O1: its pictures as they print, with their inks.
    const prints =
      isO1(step.device) && printsInPasses(document)
        ? await this.#prints(document, printOfStep(whole, step))
        : [{ document, inks: undefined }];
    const print = prints?.[0];
    const went = print
      ? await this.#sentToXtool(
          folder,
          name,
          name,
          print.document,
          { plate: step.plate, step: step.key },
          print.inks,
        )
      : null;
    return went && marks ? { ...went, marks } : went;
  }

  /**
   * The digests that a part of the drawing would go to xTool Studio with as it is now,
   * as the file of a run has one: a drawing of one plate has one where it is opened and
   * one where it is saved. Null where it can't be told, as for some objects alone or a
   * step that the drawing no longer has; nothing is asked, placed or written.
   */
  async designsNow(
    part: SentPart,
    offsets: Offsets,
  ): Promise<readonly string[] | null> {
    const whole = this.#history.document;
    const step = part.step
      ? projectSteps(whole).find((each) => each.key === part.step)
      : undefined;
    if (part.some || (part.step && !step) || part.plate >= platesOf(whole)) {
      return null;
    }
    const jobs = step
      ? [stepDocument(whole, step, offsets)]
      : [
          ...(platesOf(whole) > 1 ? [] : [whole]),
          plateDocument(whole, part.plate),
        ];
    const digests: string[] = [];
    for (const job of jobs) {
      const document = withoutHelpers(job);
      const made = document.layers.some((layer) => (layer.kerf ?? 0) > 0)
        ? await this.#kerf(document)
        : document;
      if (!("layers" in made)) {
        return null;
      }
      const prints = printsInPasses(made)
        ? await passPrints(
            made,
            this.#work,
            this.decodePicture,
            step ? printOfStep(whole, step) : part.print,
          )
        : [{ document: made, inks: undefined }];
      if ("unreadable" in prints) {
        return null;
      }
      for (const { document, inks } of prints) {
        digests.push(
          await this.#work.run("design", {
            document,
            modules: this.modules(),
            inks,
            own: this.#ownWork(document),
          }),
        );
      }
    }
    return digests;
  }

  /** Opens a file of xTool Studio in it as it is; null, or why it didn't open. */
  openXtoolFile(file: string): Promise<string | null> {
    return Promise.resolve(this.#xtool(file));
  }

  /** What the user agreed to hand over without values, by the project and its layers, asked once each. */
  readonly #agreed = new Set<string>();

  /**
   * Whether every work of a laser in jobs for xTool Studio has a power and a speed; else
   * asks the user, who chooses the material first or sets them in xTool Studio: true
   * where they hand it over all the same, which is asked once for the same layers.
   */
  async #valuesThere(
    jobs: readonly Document[],
    saving = false,
  ): Promise<boolean> {
    const missing = jobs.flatMap((job) =>
      workWithoutValues(job, this.#ownWork(job)),
    );
    // A layer once, though several plates have objects of it.
    const layers = [
      ...new Map(
        missing.map((work) => [`${work.layer} ${work.process}`, work] as const),
      ),
    ];
    const key = JSON.stringify([this.name, layers.map(([each]) => each)]);
    if (layers.length === 0 || this.#agreed.has(key)) {
      return true;
    }
    const goes = await this.#dialogs.withoutValues(
      this.#text("xtool.noValues", { count: layers.length }),
      this.#text("xtool.noValuesWhy", {
        layers: layers
          .map(
            ([, { name, process }]) =>
              `${name} (${this.#text(`process.${process}`)})`,
          )
          .join(", "),
      }),
      saving,
    );
    if (goes) {
      this.#agreed.add(key);
    }
    return goes;
  }

  /** What the laser does on the objects of a job that have a process of their own. */
  #ownWork(document: Document): OwnWork {
    return ownWork(
      document,
      modulesOn(document.artboard, this.modules()),
      this.library(),
    );
  }

  /**
   * Writes a job for xTool Studio into the folder of the project under its name and
   * opens it there: the file sent before of the same design again, where it still is,
   * else a new one, numbered after those of the name. Null where it couldn't be written
   * or opened, which the user is told.
   */
  async #sentToXtool(
    folder: string,
    name: string,
    title: string,
    document: Document,
    part: SentPart,
    inks?: PassInks,
  ): Promise<XtoolOpened | null> {
    // The project now: another tab may show before xTool Studio has the file.
    const project = this.#own.file;
    // The files of the name that xTool Studio got before, the newest last.
    const before = this.written
      .entries()
      .filter(([file]) => path.dirname(file) === folder && namedSo(file, name));
    // The design and the files of the job, made in the thread of the work and zipped
    // with the pictures deflated side by side, so that the window never waits for them.
    const now = Date.now();
    const [modules, own] = [this.modules(), this.#ownWork(document)];
    let job: XsMade;
    try {
      job = await this.#work.run("xs", {
        document,
        name: title,
        now,
        modules,
        inks,
        own,
      });
    } catch (error) {
      return this.#notOpened(this.#why(error));
    }
    // The same design as a file opened before: that file again, where it still is.
    const again = before.findLast(([, sent]) => sent === job.design)?.[0];
    let file = again && (await isThere(again)) ? again : "";
    const made = !file;
    if (made) {
      try {
        file = await this.#written(
          folder,
          name,
          await zipFiles(job.files, now, this.#work),
          new Set(before.map(([each]) => each)),
        );
      } catch (error) {
        return this.#notOpened(this.#why(error));
      }
    }
    // The newest of its name now, whose tab the next state names as the one before.
    this.written.set(file, job.design);
    const refused = await this.#xtool(file);
    if (refused) {
      return this.#notOpened(refused);
    }
    this.sent([
      {
        ...part,
        file,
        name,
        design: job.design,
        made,
        project,
        document,
        modules,
        own,
        ...(inks ? { inks } : {}),
      },
    ]);
    if (made && job.skipped.length > 0) {
      await this.#dialogs.warned(
        this.#text("xtool.left", { count: job.skipped.length }),
        this.#text("xtool.leftWhy", { names: job.skipped.join(", ") }),
      );
    }
    const earlier = made ? before.at(-1)?.[0] : undefined;
    return {
      tab: path.basename(file, ".xs"),
      ...(earlier ? { earlier: path.basename(earlier, ".xs") } : {}),
    };
  }

  /** The alignment marks that the last saveXtool placed, or why not, which the window says. */
  savedMarks: MarksPlacedNote[] = [];

  /**
   * Places the alignment marks of a plate that the O1 prints, whose lines the X1 or the
   * C1 cuts after the print, as one step, where they aren't where they belong yet, so
   * that the O1 prints them with the design; what came of it, or undefined where the
   * plate wants none or has them already.
   */
  #marked(plate: number): MarksPlacedNote | undefined {
    const document = this.#history.document;
    const machine = xsMachineOf(plateArtboard(document, plate))?.machine;
    if (!wantsMarks(document, plate, machine)) {
      return undefined;
    }
    const placed = marksEdit(document, plate, {
      layer: this.#text("marks.layer"),
      mark: this.#text("marks.mark"),
    });
    if (placed.result === "no-room") {
      return placed;
    }
    if (placed.result !== "placed") {
      return undefined;
    }
    this.#history.commit({
      label: placed.label,
      author: { kind: "user" },
      operations: placed.operations,
    });
    this.#changed(this.#history.document);
    return { result: "placed", again: placed.again };
  }

  /**
   * Saves each plate of an order as a project of xTool Studio, in a folder that the
   * user chooses, named after the project and the number of the plate; a file of the
   * name there already stays, and the new one takes a number after it. The files
   * written, or null where the user cancelled or a file couldn't be written, which the
   * user is told, and the plates written before it are taken away again: an order is
   * saved whole or not at all. What xTool Studio can't take is said after.
   */
  savePlates(
    plates: readonly Document[],
    names: readonly string[] = [],
  ): Promise<string[] | null> {
    return this.#saveFiles(
      plates.map((document, at) => ({
        document,
        name: this.#plateName(at, plates.length, names[at]),
        plate: at,
      })),
    );
  }

  /** Saves documents as projects of xTool Studio under their names, as savePlates says. */
  async #saveFiles(
    plates: readonly {
      readonly document: Document;
      readonly name: string;
      readonly plate: number;
      readonly print?: number;
      readonly inks?: PassInks;
    }[],
    anyway = false,
  ): Promise<string[] | null> {
    if (
      !(
        anyway ||
        (await this.#valuesThere(
          plates.map(({ document }) => document),
          true,
        ))
      )
    ) {
      return null;
    }
    const folder = plates.length > 0 ? await this.#dialogs.folder() : null;
    if (!folder) {
      return null;
    }
    const project = this.#own.file;
    const modules = this.modules();
    const files: string[] = [];
    const sent: SentFile[] = [];
    const left: string[] = [];
    const undone = async () => {
      await Promise.all(files.map((file) => rm(file, { force: true })));
      return null;
    };
    // The kerf of every plate first, which may ask the window, then each plate made in
    // the thread of the work and zipped by the threads side by side, a few plates at
    // once, and written in their order.
    const ready: (typeof plates)[number][] = [];
    for (const plate of plates) {
      const document = await this.#madeUpForKerf(
        withoutHelpers(plate.document),
        "order.notSaved",
      );
      if (!document) {
        return undone();
      }
      ready.push({ ...plate, document });
    }
    const made = (at: number) => {
      const plate = ready[at] as (typeof ready)[number];
      const { document, name, inks } = plate;
      const now = Date.now();
      const own = this.#ownWork(document);
      const job = this.#work.run("xs", {
        document,
        name,
        now,
        modules,
        inks,
        own,
      });
      const zipped = job.then(({ files }) => zipFiles(files, now, this.#work));
      // A plate that wasn't made says so where it is awaited, not here as well.
      zipped.catch(() => {});
      return { plate, own, job, zipped };
    };
    const going: ReturnType<typeof made>[] = [];
    for (let at = 0; at < ready.length; at += 1) {
      while (going.length < Math.min(ready.length, at + PLATES_AT_ONCE)) {
        going.push(made(going.length));
      }
      const { plate, own, job, zipped } = going[at] as ReturnType<typeof made>;
      try {
        const { skipped, design } = await job;
        left.push(...skipped);
        const file = await this.#written(folder, plate.name, await zipped);
        files.push(file);
        sent.push({
          ...plate,
          file,
          design,
          made: true,
          project,
          modules,
          own,
        });
      } catch (error) {
        // The plates after it, made meanwhile, are not written.
        await Promise.allSettled(going.map((each) => each.zipped));
        await this.#dialogs.failed(
          this.#text("order.notSaved"),
          this.#why(error),
        );
        return undone();
      }
    }
    this.sent(sent);
    if (left.length > 0) {
      await this.#dialogs.warned(
        this.#text("xtool.left", { count: left.length }),
        this.#text("xtool.leftWhy", { names: [...new Set(left)].join(", ") }),
      );
    }
    return files;
  }

  /**
   * Saves the drawing for xTool Studio, a file for each plate that holds something, in
   * a folder that the user chooses, as savePlates does an order; the files, or null.
   */
  async saveXtool(anyway = false): Promise<string[] | null> {
    this.savedMarks = [];
    // The pictures at their density first, as every plate keeps those that it is made of.
    const own = this.#own;
    await this.settled();
    if (own !== this.#own) {
      await this.#dialogs.failed(
        this.#text("order.notSaved"),
        this.#text("file.otherTab"),
      );
      return null;
    }
    // The marks of each plate that the O1 prints, as opening it in xTool Studio places them.
    this.savedMarks = Array.from(
      { length: platesOf(this.#history.document) },
      (_, at) => this.#marked(at),
    ).filter((note) => note !== undefined);
    const document = this.#history.document;
    // The back of a plate of two sides cuts the front's parts, though it may engrave nothing.
    const full = Array.from(
      { length: platesOf(document) },
      (_, at) => at,
    ).filter(
      (at) => plateObjects(document, at).length > 0 || isTwoSided(document, at),
    );
    const names = this.#sidedNames(document);
    const plates =
      full.length > 0
        ? full.map((at) => plateDocument(document, at))
        : [document];
    // The names now, before the prints are made: another tab may show then.
    const plateNames = plates.map((_plate, at) =>
      this.#plateName(at, plates.length, names?.[full[at] as number] ?? ""),
    );
    const files: {
      document: Document;
      name: string;
      plate: number;
      print?: number;
      inks?: PassInks;
    }[] = [];
    // The prints of every plate of the O1 with print passes made side by side.
    const made = plates.map((plate) => {
      if (!printsInPasses(plate)) {
        return null;
      }
      const prints = passPrints(plate, this.#work, this.decodePicture);
      // The prints of the plates after one that can't be made are not awaited.
      prints.catch(() => {});
      return prints;
    });
    for (const [at, plate] of plates.entries()) {
      const name = plateNames[at] as string;
      const printing = made[at];
      const on = full[at] ?? 0;
      if (!printing) {
        files.push({ document: plate, name, plate: on });
        continue;
      }
      // A plate of the O1 with print passes a file for each print.
      const prints = await this.#prints(plate, undefined, true, printing);
      if (!prints) {
        return null;
      }
      for (const print of prints) {
        files.push({
          document: print.document,
          name: `${name} – ${this.#printName(print)}`,
          plate: on,
          print: print.at,
          inks: print.inks,
        });
      }
    }
    return this.#saveFiles(files, anyway);
  }

  /**
   * Writes a new file of a name in a folder, with a number after the name where one is
   * there or where the path is taken, as by a file that xTool Studio may still have in
   * a tab though it is gone; its path.
   */
  async #written(
    folder: string,
    name: string,
    bytes: Uint8Array,
    taken: ReadonlySet<string> = new Set(),
    count = 1,
  ): Promise<string> {
    const file = path.join(
      folder,
      count === 1 ? `${name}.xs` : `${name} (${count}).xs`,
    );
    const next = () => this.#written(folder, name, bytes, taken, count + 1);
    if (taken.has(file)) {
      return next();
    }
    try {
      await writeNew(file, bytes);
      return file;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        throw error;
      }
      return next();
    }
  }

  /**
   * The document with the cuts of its layers with a kerf made up for by the window, in
   * a copy, or some of its objects alone so; null after saying why it couldn't.
   */
  async #madeUpForKerf(
    document: Document,
    failed: "xtool.notOpened" | "order.notSaved" = "xtool.notOpened",
    only?: readonly string[],
  ): Promise<Document | null> {
    const taken = (made: Document) => (only ? withOnly(made, only) : made);
    if (!document.layers.some((layer) => (layer.kerf ?? 0) > 0)) {
      return taken(document);
    }
    const made = await this.#kerf(document, only);
    if ("layers" in made) {
      return taken(made);
    }
    await this.#dialogs.failed(this.#text(failed), made.unavailable);
    return null;
  }

  /**
   * Exports the document as SVG for xTool Studio, where the user chooses; says which
   * objects the file lacks. Of a drawing of several plates, the plate that the window
   * shows, alone, as xTool Studio opens it. The project keeps its file and its changes.
   */
  async export(only?: readonly string[]): Promise<boolean> {
    const own = this.#own;
    // SVG where the name says no other kind.
    const file = await this.#whereTo(
      (suggested) => this.#dialogs.exportTo(suggested),
      `${safeName(this.name)}.svg`,
      /\.(svg|dxf|png)$/i,
      ".svg",
    );
    if (!file) {
      return false;
    }
    const fail = async (why: string) => {
      await this.#dialogs.failed(
        this.#text("file.notExported", { file: path.basename(file) }),
        why,
      );
      return false;
    };
    await this.settled();
    if (own !== this.#own) {
      return fail(this.#text("file.otherTab"));
    }
    // The objects named alone, such as the selection, or the plate that shows, without
    // the objects that only help to draw: the artboard is the first plate's, and would
    // give that one whichever shows.
    const whole = this.#history.document;
    const document = withoutHelpers(
      only
        ? withOnly(whole, only)
        : platesOf(whole) > 1
          ? plateDocument(whole, this.plate)
          : whole,
    );
    // A picture, drawn by the window, where the name says PNG.
    if (/\.png$/i.test(file)) {
      return this.#exportPicture(file, document, fail);
    }
    const dxf = /\.dxf$/i.test(file);
    // The cuts of the layers with a kerf, made up for by the window in a copy.
    let cut = document;
    if (document.layers.some((layer) => (layer.kerf ?? 0) > 0)) {
      const made = await this.#kerf(
        only ? withoutHelpers(whole) : document,
        only,
      );
      if (!("layers" in made)) {
        return fail(made.unavailable);
      }
      cut = only ? withOnly(made, only) : made;
    }
    let skipped: readonly string[];
    try {
      // A DXF in the thread of the work, of the document without the pixels of its
      // pictures, which it leaves out: its lines take a large drawing a second.
      const made = dxf
        ? await this.#work.run("dxf", withoutPixels(cut))
        : documentSvg(cut);
      skipped = made.skipped;
      // Whole or not at all, so that a file exported before stays until this one is there.
      await writeWhole(file, Buffer.from("dxf" in made ? made.dxf : made.svg));
    } catch (error) {
      return fail(this.#why(error));
    }
    if (skipped.length > 0) {
      await this.#dialogs.warned(
        this.#text("file.textsLeft", {
          file: path.basename(file),
          count: skipped.length,
        }),
        this.#text(dxf ? "file.dxfWhy" : "file.textsWhy", {
          names: skipped.join(", "),
        }),
      );
    }
    return true;
  }

  /** Exports the artboard as PNG at the density of raster engraving, as the window draws it. */
  async #exportPicture(
    file: string,
    document: Document,
    fail: (why: string) => Promise<boolean>,
  ): Promise<boolean> {
    const picture = await this.#picture(document, PICTURE_DPI);
    if (!(picture instanceof Uint8Array)) {
      return fail(picture.unavailable);
    }
    try {
      await writeWhole(file, picture);
    } catch (error) {
      return fail(this.#why(error));
    }
    return true;
  }

  /**
   * The file that a dialog of the system names, with its ending where the user typed
   * none. The dialog asks before a file of the name typed goes, but not about one of the
   * name with the ending: where there is one, it comes again with the whole name.
   */
  async #whereTo(
    ask: (suggested: string) => Promise<string | null>,
    suggested: string,
    endings: RegExp,
    ending: string,
  ): Promise<string | null> {
    const chosen = await ask(suggested);
    if (!chosen || endings.test(chosen)) {
      return chosen;
    }
    const file = `${chosen}${ending}`;
    return (await isThere(file))
      ? this.#whereTo(ask, file, endings, ending)
      : file;
  }

  /**
   * Saves to the file of the project, or asks for one before the first save. Where
   * someone else wrote the file since, the user is asked first.
   */
  async save(): Promise<boolean> {
    // What to save as it is now, though another tab may show before it is written.
    const now = this.#now();
    const { file, seen } = now.own;
    if (!file) {
      return this.#saveAs(now);
    }
    if (await seen.changed(file)) {
      const answer = await this.#dialogs.over(this.#nameOf(now.own));
      if (answer === "save-as") {
        return this.#saveAs(now);
      }
      if (answer !== "over") {
        return false;
      }
    }
    return this.#write(file, now, seen);
  }

  /** The project as it is now. */
  #now(): Moment {
    return {
      own: this.#own,
      revision: this.#history.revision,
      document: this.#history.document,
      chat: this.#chat.get(),
    };
  }

  /** Asks where to save, and saves there; why, where the user didn't ask to save. */
  saveAs(why?: string): Promise<boolean> {
    return this.#saveAs(this.#now(), why);
  }

  /**
   * Asks where to save a project, and saves it there: as it is by the answer, as an agent
   * goes on meanwhile, or as it was where another tab shows by then.
   */
  async #saveAs(before: Moment, why?: string): Promise<boolean> {
    const file = await this.#whereTo(
      (suggested) => this.#dialogs.save(suggested, why),
      `${safeName(this.#nameOf(before.own))}.${EXTENSION}`,
      ENDING,
      `.${EXTENSION}`,
    );
    return (
      file !== null &&
      this.#write(
        file,
        before.own === this.#own ? this.#now() : before,
        new SeenFile(),
      )
    );
  }

  /** Writes a project into a file: its own as it was seen last, or another one. */
  async #write(
    file: string,
    { own, revision, document, chat }: Moment,
    seen: SeenFile,
  ): Promise<boolean> {
    // Saved again without a change it makes no version, which would push out an earlier one.
    const same =
      own.file === file && own.saved === revision && own.kept === chat;
    try {
      const bytes = await this.#work.run("pack", {
        document,
        app: this.#app,
        chat,
      });
      await this.versions.before(file);
      // Whole or not at all, so that the project saved before stays until this one is there.
      await seen.written(file, bytes, writeWhole);
      if (!same) {
        await this.versions.saved(file, bytes);
      }
    } catch (error) {
      await this.#dialogs.failed(
        this.#text("file.notSaved", { file: path.basename(file) }),
        this.#why(error),
      );
      return false;
    }
    // Also where another tab was chosen meanwhile, whose own project stays as it is.
    own.file = file;
    own.seen = seen;
    own.saved = revision;
    own.kept = chat;
    this.#changed(this.#history.document);
    return true;
  }

  /**
   * Opens a project, the file given, such as one of Open Recent, or one that the user
   * chooses, once the changes of this one are safe. `place` is asked once it is read,
   * right before it takes the place of this one, as the window goes on meanwhile: where
   * it says no, nothing opens.
   */
  async open(
    given?: string,
    place: () => boolean = () => true,
  ): Promise<boolean> {
    if (!(await this.mayLeave())) {
      return false;
    }
    const file = given ?? (await this.#dialogs.open());
    if (!file) {
      return false;
    }
    if (XS_FILE.test(file)) {
      return this.#openXs(file, place);
    }
    const seen = new SeenFile();
    await seen.read(file);
    const [newest] = this.versions.of(file);
    /** What opens in its place, as the user answers: what is left of it, or its earlier version. */
    const instead: { rest: Rescued | null; earlier: boolean } = {
      rest: null,
      earlier: false,
    };
    const opened = await this.#read(file, async (message, why, error) => {
      // What Promptline kept of it at the last save, where there is something.
      const kept = newest
        ? [this.#text("file.earlierKept", { when: this.when(newest.saved) })]
        : [];
      const rest = await this.#rescued(file, error);
      if (rest) {
        const detail = [why, ...kept, restText(rest, this.#text)];
        const answer = await this.#dialogs.rest(
          message,
          detail.join("\n\n"),
          newest !== undefined,
        );
        instead.rest = answer === true ? rest : null;
        instead.earlier = answer === "earlier";
      } else if (newest) {
        const detail = [why, ...kept].join("\n\n");
        instead.earlier = await this.#dialogs.earlier(message, detail);
      } else {
        await this.#dialogs.failed(message, why);
      }
    });
    if (instead.earlier) {
      return this.#openVersion(file, newest as Version, place);
    }
    if (instead.rest) {
      return this.#openRest(file, instead.rest, place);
    }
    if (!(opened && place())) {
      return false;
    }
    this.#replace(opened.document, file, opened.chat);
    this.#own.seen = seen;
    await this.#leftBehind(file, opened.left);
    return true;
  }

  /**
   * Opens a project of xTool Studio, or of xTool Creative Space, as a document without a file, named after it, so
   * that saving asks where the project of Promptline goes and the file stays as xTool
   * Studio wrote it; says what it left out.
   */
  async #openXs(file: string, place: () => boolean): Promise<boolean> {
    const name = path.basename(file);
    const read = await this.#readXs(file, async (why) => {
      await this.#dialogs.failed(
        this.#text("file.notOpened", { file: name }),
        why,
      );
      return false;
    });
    if (!(read && place())) {
      return false;
    }
    this.#replace(read.document, null, EMPTY_CHAT, {
      title: name.replace(XS_FILE, ""),
    });
    await this.#leftOut(name, read.skipped);
    return true;
  }

  /**
   * Opens the sample project as a copy without a file, once the changes of this one
   * are safe, so that saving it asks where and its own file stays as it is; `place` as
   * open asks it.
   */
  async openSample(place: () => boolean = () => true): Promise<boolean> {
    const sample = this.#sample();
    return (
      sample !== null &&
      (await this.mayLeave()) &&
      this.#openCopy(sample, "sample", place)
    );
  }

  /**
   * Opens an earlier version of the project of a file as a document without a file, named
   * after both, once the changes of this one are safe: the file stays as it is until the
   * user saves the version over it. `place` as open asks it.
   */
  async openVersion(
    file: string,
    version: Version,
    place: () => boolean = () => true,
  ): Promise<boolean> {
    return (await this.mayLeave()) && this.#openVersion(file, version, place);
  }

  #openVersion(
    file: string,
    version: Version,
    place: () => boolean,
  ): Promise<boolean> {
    const name = path.basename(file).replace(ENDING, "");
    return this.#openCopy(
      version.file,
      { title: `${name} (${this.when(version.saved)})` },
      place,
    );
  }

  /** What is left of a project that didn't open; null where that is nothing, or its error is no damage. */
  async #rescued(file: string, error: unknown): Promise<Rescued | null> {
    const { refusal } = error as Partial<Pick<DocumentError, "refusal">>;
    const key = refusal?.key;
    return key === undefined || key === "file.broken"
      ? this.#work
          .run("rescue", { file, layer: this.#text("file.rescuedLayer") })
          .catch(() => null)
      : null;
  }

  /** Opens what is left of a project as a document without a file, so that the damaged one stays as it is. */
  #openRest(
    file: string,
    { document, chat }: Rescued,
    place: () => boolean,
  ): boolean {
    if (!place()) {
      return false;
    }
    const name = path.basename(file).replace(ENDING, "");
    this.#replace(document, null, chat, {
      title: this.#text("file.restTitle", { name }),
    });
    return true;
  }

  /** Opens a project as a copy without a file under a name, so that its own file stays as it is. */
  async #openCopy(
    file: string,
    named: ProjectName,
    place: () => boolean,
  ): Promise<boolean> {
    const opened = await this.#read(file);
    if (!(opened && place())) {
      return false;
    }
    this.#replace(opened.document, null, opened.chat, named);
    return true;
  }

  /**
   * Opens a drawing that Promptline made, such as one of the guided test of the devices,
   * as a document without a file under a name, once the changes of this one are safe; its
   * files for xTool Studio go into the folder, so that opening it there asks for no file.
   */
  async openMade(
    document: Document,
    title: string,
    folder?: string,
  ): Promise<boolean> {
    if (!(await this.mayLeave())) {
      return false;
    }
    this.#replace(document, null, EMPTY_CHAT, { title, folder });
    return true;
  }

  /** A project read from its file; null where it can't be, which a dialog says, unless another is given. */
  async #read(
    file: string,
    failed: (message: string, why: string, error: unknown) => Promise<void> = (
      message,
      why,
    ) => this.#dialogs.failed(message, why),
  ): Promise<{ document: Document; chat: ChatLog; left?: LeftBehind } | null> {
    try {
      const read = await this.#work.run("open", { file, app: this.#app });
      const json = inTexts(read.json);
      const document = fromJson<Document>(json);
      this.opened(document, { ...json, opening: read.opening });
      void this.#lookAhead(document, read.opening);
      return {
        document,
        chat: fromJson<ChatLog>(inTexts(read.chat)),
        ...(read.left ? { left: read.left } : {}),
      };
    } catch (error) {
      await failed(
        this.#text("file.notOpened", { file: path.basename(file) }),
        this.#why(error),
        error,
      );
      return null;
    }
  }

  /**
   * Says what the file of a project just opened holds that didn't come in, where
   * anything: a save over the file takes it away for good.
   */
  async #leftBehind(file: string, left?: LeftBehind): Promise<void> {
    if (left) {
      await this.#dialogs.warned(
        this.#text("file.leftBehind", { file: path.basename(file) }),
        [
          ...(left.newer
            ? [this.#text("file.leftNewer", { version: left.newer })]
            : []),
          ...(left.damaged ? [this.#text("file.leftDamaged")] : []),
          ...(left.chat ? [this.#text("file.leftChat")] : []),
          this.#text("file.leftSave"),
        ].join("\n"),
      );
    }
  }

  /**
   * What is asked first of a document just opened, such as the boxes of its objects,
   * which the thread that read it works out meanwhile: the first question about its
   * plates, such as the check of open_in_xtool, then finds it. Where the thread can't,
   * it is worked out here as it is asked, as before.
   */
  async #lookAhead(document: Document, opening: number): Promise<void> {
    const ahead = await this.#work
      .run("openedAhead", opening, (boxes) => {
        this.ahead({ opening, boxes });
        seedBoxes(document, boxes);
      })
      .catch(() => null);
    this.ahead({ opening, ahead });
    if (ahead) {
      // Between the plates, the main process answers whatever else comes.
      for (const _ of takeAhead(document, ahead)) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    }
  }

  /**
   * Takes back a document and its chat that a crash left, without a file and with its
   * changes not saved, so that the user saves it where they want.
   */
  restore(document: Document, chat: ChatLog = EMPTY_CHAT): void {
    this.#replace(document, null, chat);
    this.#own.saved = -1;
    this.#changed(document);
  }

  /**
   * Puts another document in place of one that is still as it began, unsaved, without
   * a file and without steps, such as the welcome document in another language.
   */
  translate(from: Document, to: Document): boolean {
    if (
      this.#own.file === null &&
      this.#history.revision === this.#own.saved &&
      JSON.stringify(this.#history.document) === JSON.stringify(from)
    ) {
      // What the user said in it already is still not saved.
      const { kept } = this.#own;
      this.#replace(to, null, this.#chat.get());
      this.#own.kept = kept;
      return true;
    }
    return false;
  }

  /** Starts an empty document, once the changes of this one are safe. */
  async create(): Promise<boolean> {
    if (!(await this.mayLeave())) {
      return false;
    }
    this.#replace(createDocument(), null);
    return true;
  }

  #replace(
    document: Document,
    file: string | null,
    chat: ChatLog = EMPTY_CHAT,
    named: ProjectName = null,
  ): void {
    this.#history.reset(document);
    this.#own = new OwnState({
      file,
      named,
      saved: this.#history.revision,
      kept: chat,
    });
    this.#coming = chat;
    // The drawing first, then the chat, whose long list takes the window longer.
    this.#changed(document);
    this.settle();
  }

  /**
   * Whether the document may go, such as when the window closes: at once without
   * changes, or after the user saved or dropped them; false when they cancel. What the
   * user or a picture being made sharp changed while the project was written is saved
   * with it, as the user chose to save, and asked about where changes go on.
   */
  async mayLeave(): Promise<boolean> {
    while (this.dirty) {
      const answer = await this.#dialogs.unsaved(this.name);
      if (answer !== "save") {
        return answer === "discard";
      }
      for (let saves = 0; saves < LEAVING_SAVES && this.dirty; saves += 1) {
        if (!(await this.save())) {
          return false;
        }
      }
    }
    return true;
  }
}
