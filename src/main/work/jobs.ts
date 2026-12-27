/**
 * The work that would hold up the main process for long in a large project, such as
 * packing a project with its pictures into its file or checking a design with many
 * parts: plain functions of what they are given, so that a thread of its own runs
 * them (thread.ts), while the window keeps answering, and the tests run them here.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { deflateSync, strToU8, zipSync } from "fflate";
import { type AsJson, asJson, inBytes } from "../../shared/as-json.ts";
import {
  type Blank,
  type BlankStage,
  type BlanksFound,
  blankOf,
  findBlanks,
  type RoughSearch,
  rimsOf,
  roughSearch,
} from "../../shared/camera/blank.ts";
import {
  foundAgain,
  type OnBed,
  onBed,
  onMat,
} from "../../shared/camera/found.ts";
import { scanFreeZone } from "../../shared/camera/free.ts";
import {
  type Camera,
  type Point,
  type Rgba,
  straightened,
  type View,
} from "../../shared/camera/lens.ts";
import type { Area, MaterialOptions } from "../../shared/camera/material.ts";
import {
  type GreyTile,
  type LaidAsk,
  laidPhoto,
  type Mosaic,
  mosaicFit,
  mosaicImage,
  mosaicPairs,
} from "../../shared/camera/mosaic.ts";
import { type Affine, MAT_SCALE, matScan } from "../../shared/camera/scan.ts";
import { type PrintKinds, scanLoops } from "../../shared/camera/scan-cut.ts";
import {
  STUDIO_TONE,
  type StripGeometry,
  stitchBoard,
  toned,
  toneTable,
} from "../../shared/camera/stitch.ts";
import type { ChatLog } from "../../shared/chat-log.ts";
import { type Trimmed, trimmedPng } from "../../shared/clear-rim.ts";
import type { Block } from "../../shared/crystal/columns.ts";
import { fieldMesh } from "../../shared/crystal/field-mesh.ts";
import {
  blockOf,
  crystalPieces,
  crystalSources,
} from "../../shared/crystal/made.ts";
import {
  type Mesh,
  type ModelFormat,
  readModel,
  writeModel,
} from "../../shared/crystal/mesh.ts";
import {
  bytesUrl,
  CLOUD_URL,
  MESH_URL,
  model3dOf,
  modelPicture,
  modelSize,
  openShare,
} from "../../shared/crystal/model3d.ts";
import { crystalMesh } from "../../shared/crystal/nets.ts";
import { type PlyFormat, plyOf } from "../../shared/crystal/ply.ts";
import {
  type CrystalPoints,
  crystalPoints,
} from "../../shared/crystal/points.ts";
import {
  type CrystalView,
  crystalPicture,
} from "../../shared/crystal/render.ts";
import type { Field } from "../../shared/crystal/solid.ts";
import { type Box3, tightBox } from "../../shared/crystal/solid.ts";
import { keysOf, withSource } from "../../shared/document/acknowledge.ts";
import type { BedPhoto } from "../../shared/document/bed.ts";
import {
  boxOf,
  type Finding,
  checkReport as findingsOf,
  MIN_GAP,
  sourceKeys,
} from "../../shared/document/check.ts";
import { bySteps, type InkPrices } from "../../shared/document/device-cost.ts";
import { documentDxf } from "../../shared/document/dxf.ts";
import { importDxf } from "../../shared/document/dxf-import.ts";
import { type ExactOptions, exactEdit } from "../../shared/document/exact.ts";
import {
  type LeftBehind,
  packProject,
  unpackProjectFile,
} from "../../shared/document/file.ts";
import {
  type FitOptions,
  type FitsLaid,
  layFits,
} from "../../shared/document/fits.ts";
import { jobTime } from "../../shared/document/job.ts";
import { processLengths } from "../../shared/document/length.ts";
import type {
  Lettering,
  LetteringBox,
} from "../../shared/document/lettering.ts";
import {
  letteringPath,
  letteringPicture,
} from "../../shared/document/lettering-picture.ts";
import { type Machine, runsLaser } from "../../shared/document/machines.ts";
import type { OwnWork } from "../../shared/document/material-library.ts";
import type {
  Material,
  ProcessModules,
} from "../../shared/document/materials.ts";
import { moduleKind } from "../../shared/document/materials.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type ModelOf,
  plateNameOf,
  platesOf,
} from "../../shared/document/model.ts";
import { normalizeEdit, pathTrouble } from "../../shared/document/normalize.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  BOARD_GREY,
  type Box,
  type LookPrint,
  materialLook,
  type Placed,
  scanUnder,
  shrunkPixels,
} from "../../shared/document/pass-look.ts";
import {
  maskShare,
  type PictureMm,
  PREVIEW_SIDE,
  passMask,
  passPixels,
  smallerSize,
} from "../../shared/document/pass-mask.ts";
import {
  type Registered,
  registerOnScan,
} from "../../shared/document/pass-register.ts";
import { jobFonts } from "../../shared/document/personal-job.ts";
import {
  type PersonalRequest,
  personalPlan,
} from "../../shared/document/personalize.ts";
import {
  type OpenedAhead,
  plateDocument,
  workedAhead,
} from "../../shared/document/plates.ts";
import {
  devicePrices,
  priceOf,
  type Rates,
} from "../../shared/document/price.ts";
import type {
  Finish,
  PassInk,
  PassMask,
} from "../../shared/document/print-passes.ts";
import { quoteJob } from "../../shared/document/quote.ts";
import { type Rescued, rescueProject } from "../../shared/document/rescue.ts";
import {
  drawingStairs,
  smoothEdit,
} from "../../shared/document/smooth-path.ts";
import { deviceSaid } from "../../shared/document/steps.ts";
import {
  type SvgFile,
  type SvgFilesOptions,
  svgFilesEdit,
} from "../../shared/document/svg-files.ts";
import { importSvg } from "../../shared/document/svg-import.ts";
import { readXtool } from "../../shared/document/xcs-import.ts";
import { type PassInks, xsFiles } from "../../shared/document/xs.ts";
import type { XsNames, XsRead } from "../../shared/document/xs-import.ts";
import {
  finishedDraft,
  type RegionEdit,
  regionFiles,
} from "../../shared/drafts.ts";
import { type Kit, type KitOptions, kitOf } from "../../shared/flat/kit.ts";
import { KitError, type KitNote } from "../../shared/flat/notes.ts";
import {
  type Unfolding,
  type UnfoldModel,
  unfoldModel,
} from "../../shared/papercraft/model.ts";
import type { PhoneJobTime } from "../../shared/phone.ts";
import { decodePng, encodePng, type Pixels } from "../../shared/png.ts";
import { DEFAULT_SETTINGS } from "../../shared/settings.ts";
import {
  type AssembleRequest,
  assembleParts,
} from "../../shared/solid/assemble.ts";
import {
  type LetterRequest,
  letterEdit,
} from "../../shared/solid/part-letters.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import {
  wrapBridge,
  wrapBridged,
  wrapFinished,
  wrapHere,
} from "../../shared/wrap/finish.ts";
import type { Ring } from "../../shared/wrap/make.ts";
import { jobFont } from "../font.ts";
import { fileModel, paperFailure } from "../papercraft.ts";
import { regionEditOf } from "../region-job.ts";
import { newProblems } from "../review.ts";
import { type GifFrames, gifOf } from "../solidcraft/views.ts";
import { digestOf } from "../written-files.ts";

/** A project as its file keeps it: the document and its chat. */
export interface Packed {
  readonly document: Document;
  readonly chat: ChatLog;
}

/** The most places of a finding that check_document lists; it counts the rest. */
export const LISTED_PLACES = 30;

/**
 * A finding as check_document lists it: its first places and ids, and how many more
 * there are of each.
 */
export type ListedFinding = Finding & {
  readonly morePlaces?: number;
  readonly moreIds?: number;
};

/**
 * A finding with its first places and ids only, and how many more there are: a note of
 * a layer without a process named each of its hundreds of objects, most of an answer
 * of 13 kB. acknowledge_findings takes the rest by the kind.
 */
export function listedFinding(finding: Finding): ListedFinding {
  const more = finding.places.length - LISTED_PLACES;
  const moreIds = finding.ids.length - LISTED_PLACES;
  return {
    ...finding,
    ids: finding.ids.slice(0, LISTED_PLACES),
    places: finding.places.slice(0, LISTED_PLACES),
    ...(more > 0 ? { morePlaces: more } : {}),
    ...(moreIds > 0 ? { moreIds } : {}),
  };
}

/** The model that a kit is made of: its mesh, the bytes of its file, or one that the drawing holds or the chat describes. */
export type KitModel =
  | { readonly mesh: Mesh }
  | { readonly bytes: Uint8Array; readonly format: ModelFormat }
  | { readonly held: ModelOf };

/** The mesh of a model of the drawing: its own, or the surface of its solid. */
function meshHeld(held: ModelOf): Mesh {
  const model = model3dOf(held);
  return model.mesh ?? fieldMesh(model.field as Field, model.box);
}

/**
 * What check_document tells the agent: the gap that it checked with, the findings with
 * their places, those let stand or how many, the lengths and the time of the job.
 */
export interface CheckReport {
  readonly gap: number;
  readonly findings: ListedFinding[];
  readonly accepted: ListedFinding[] | number;
  readonly lengths: { process: string; mm: number }[];
  readonly time: WorkTime;
}

/** How long a drawing takes, in whole seconds: a laser by its processes and the way of its head, several devices each. */
export type WorkTime =
  | {
      readonly seconds: number;
      readonly processes: { process: string; seconds: number }[];
      readonly travelMm: number;
    }
  | {
      readonly seconds: number;
      readonly devices: { device: string; seconds: number }[];
    };

/**
 * How long a document takes, in whole seconds, as the tools say it: the laser with the
 * lines per mm of its machine, one of xTool's or of the user's own; where the O1 prints or
 * the C1 cuts any of it, each device, as the price reckons them.
 */
export function timeOf(
  document: Document,
  machines: readonly Machine[],
): WorkTime {
  if (bySteps(document)) {
    const devices = devicePrices(document, DEFAULT_SETTINGS);
    return {
      seconds: Math.round(devices.reduce((sum, each) => sum + each.seconds, 0)),
      devices: devices.map(({ device, seconds }) => ({
        device: deviceSaid(device),
        seconds: Math.round(seconds),
      })),
    };
  }
  const time = jobTime(document, machines);
  return {
    seconds: Math.round(time.seconds),
    processes: time.processes.map(({ process, seconds }) => ({
      process,
      seconds: Math.round(seconds),
    })),
    travelMm: Math.round(time.travel),
  };
}

/**
 * How long the laser runs a plate, counted from 0, as the phone at the laser shows it; null
 * for a plate that no laser runs. A layer without values counts with those that a material
 * starts with, and the time is a rough one then.
 */
export function plateTime(
  document: Document,
  at: number,
  machines: readonly Machine[],
): PhoneJobTime | null {
  const plate = plateDocument(document, at);
  const { machine } = plate.artboard;
  if (!runsLaser(machine)) {
    return null;
  }
  return {
    plate: at + 1,
    plates: platesOf(document),
    name: plateNameOf(document, at),
    seconds: Math.round(jobTime(plate, machines).seconds),
    guessed: plate.layers.some(
      (layer) =>
        layer.visible &&
        layer.objects.length > 0 &&
        moduleKind(layer.process) !== null &&
        !layer.laser,
    ),
  };
}

/**
 * The check of a design for the machine, parts nearer than the gap counted too close and
 * those smaller than a cell of the bed as falling through, with the findings let stand
 * where asked for, and the lengths and the time of its job.
 */
export function checkReport(
  document: Document,
  machines: readonly Machine[],
  gap?: number,
  accepted = false,
  cell?: number | null,
): CheckReport {
  const report = findingsOf(document, machines, { gap, cell });
  return {
    gap: gap ?? MIN_GAP,
    findings: report.findings.map(listedFinding),
    accepted: accepted
      ? report.accepted.map(listedFinding)
      : keysOf(report.accepted).length,
    lengths: processLengths(document).map(({ process, length }) => ({
      process,
      mm: Math.round(length * 10) / 10,
    })),
    time: timeOf(document, machines),
  };
}

/**
 * The copy after a crash of the projects with changes: one is its project file,
 * several are files of an archive of their own, which unpackTabs takes apart. The
 * archive only stores them, as each is packed already.
 */
export function packTabs(tabs: readonly Packed[], app: string): Uint8Array {
  const files = tabs.map(({ document, chat }) =>
    packProject(document, app, chat),
  );
  return files.length === 1
    ? (files[0] as Uint8Array)
    : zipSync(
        Object.fromEntries([
          ["tabs.json", strToU8(`${files.length}\n`)],
          ...files.map((file, index) => [`tab-${index + 1}.promptline`, file]),
        ]),
        { level: 0 },
      );
}

/** What a project of xTool Studio is made of: the document, its name, the time and the modules of the X1. */
export interface XsAsk {
  readonly document: Document;
  readonly name: string;
  readonly now: number;
  readonly modules: ProcessModules;
  readonly inks?: PassInks | undefined;
  /** What the laser does on objects with a process of their own; nothing where none has one. */
  readonly own?: OwnWork | undefined;
}

/** A project of xTool Studio before it is zipped: its design, its files and what it left out. */
export interface XsMade {
  /** The digest of the design, by which Promptline knows a file that it sent before. */
  readonly design: string;
  readonly files: Record<string, Uint8Array>;
  readonly skipped: string[];
}

/**
 * What xsFiles makes of a design, counted up with each change of it, so that a file that
 * an older Promptline wrote, with what was wrong in it, isn't opened again for the design.
 */
const XS_EXPORT = 2;

/**
 * The digest of a design for xTool Studio: of the document, of the modules of the X1 that
 * run the layers which name none, of the inks of its print where it prints passes, and of
 * the values of objects with work of their own, as Promptline notes it beside each file
 * it wrote.
 */
export function designOf({
  document,
  modules,
  inks,
  own = {},
}: Pick<XsAsk, "document" | "modules" | "inks" | "own">): string {
  return digestOf(
    new TextEncoder().encode(
      JSON.stringify([
        XS_EXPORT,
        document,
        modules,
        inks ? [...inks.passes, ...inks.depths] : [],
        // Only where an object has such work, so that the files of before stay known.
        ...(Object.keys(own).length > 0 ? [own] : []),
      ]),
    ),
  );
}

/** The design and the files of a project of xTool Studio, each id new. */
export function xsMade({
  document,
  name,
  now,
  modules,
  inks,
  own,
}: XsAsk): XsMade {
  return {
    design: designOf({ document, modules, inks, own }),
    ...xsFiles(document, name, now, randomUUID, modules, inks, own),
  };
}

/** A raw scan of the C1, and how its calibration lays it onto the mat (cutter.ts). */
export interface MatAsk {
  readonly raw: Rgba;
  readonly affine: Affine;
  /** The density of the scan to that of the calibration. */
  readonly ratio: number;
  /** The corner of the mat on the calibrated scan, in mm. */
  readonly origin: Point;
  /** The mat, in mm. */
  readonly size: { readonly width: number; readonly height: number };
}

/** A scan of the C1 made straight onto its mat at MAT_SCALE, and what lies on it. */
export type MatScanned = Pick<OnBed, "zone" | "pieces" | "outlines"> & {
  readonly image: Rgba;
};

/** A straight photo of the bed and where it lies, as onBed takes it (laser.ts). */
export interface BedAsk {
  readonly photo: Rgba;
  readonly scale: number;
  readonly corner: Point;
  readonly inside?: Area | undefined;
  readonly options?: MaterialOptions | undefined;
}

/** A photo or a scan under the drawing, its pixels, and the reach of the laser in mm, as foundAgain takes them. */
export interface AgainAsk {
  readonly photo: BedPhoto;
  readonly image: Rgba;
  readonly reach: { readonly width: number; readonly height: number };
}

/** The strips of a scan of the O1 and the board that they lie on, in mm (o1/printer.ts). */
export interface StripsAsk {
  readonly strips: readonly Rgba[];
  readonly geometry: StripGeometry;
  readonly size: { readonly width: number; readonly height: number };
}

/** A scan of the C1 under the drawing, its pixels, and the margin of its free sheet in mm. */
export interface SheetAsk {
  readonly photo: BedPhoto;
  readonly image: Rgba;
  readonly margin: number;
}

/** A scan or a photo under the drawing, and how to cut around its print. */
export interface PrintAsk extends SheetAsk {
  readonly kinds?: PrintKinds | undefined;
}

/** The curve by which xTool Studio makes its stitched scans brighter. */
const STUDIO_TABLE = toneTable(STUDIO_TONE);

/** What findBlanks looks at: a scan at a scale in pixels per mm, and how to look. */
export interface BlankSearch {
  readonly photo: Rgba;
  readonly scale: number;
  readonly board: readonly [number, number, number];
  readonly point?: readonly [number, number] | undefined;
}

/** Some of the blanks that a rough search found on a scan, to be traced. */
export interface BlankShare extends RoughSearch {
  readonly photo: Rgba;
  readonly scale: number;
}

/** A blank whose rim was followed: its place among those asked for, and its loops. */
export interface RimFollowed {
  readonly at: number;
  readonly loops: Point[][];
}

/** Blanks found roughly, their rims followed, each told as it is done, and their shapes fitted. */
function tracedBlanks(
  { photo, scale, blanks, stripes }: BlankShare,
  progress?: (followed: RimFollowed) => void,
): (Blank | null)[] {
  const followed = blanks.map((rough, at) => {
    const rims = rimsOf(photo, scale, rough, stripes);
    progress?.({ at, loops: rims.map((rim) => rim.points) });
    return { rough, rims };
  });
  return followed.map(({ rough, rims }) =>
    blankOf(photo, scale, rough, rims, stripes),
  );
}

/**
 * The document of the project that the thread opened last, by the number of the
 * opening, kept for what is asked of it first (openedAhead); none once it was asked.
 */
let opened: { readonly opening: number; readonly document: Document } | null =
  null;
/** Paths to clean up, by their ids, or all of the drawing. */
interface PathsAsk {
  readonly document: Document;
  readonly ids: readonly Id[] | undefined;
  readonly tolerance: number | undefined;
}

/** How often a count of what fits says where its copies lie, in ms: the window draws each. */
const FIT_LOOKS_MS = 40;

/** How many projects the thread opened. */
let openings = 0;

/** A model unfolded, or why not, as an error whose words for the window leave the thread with it. */
function unfolded(request: UnfoldModel): Unfolding {
  try {
    return unfoldModel(request);
  } catch (error) {
    throw paperFailure(error);
  }
}

/**
 * The jobs, by their name, each of one argument; a job that says how far it is hears
 * a second, which the main process hears each step by.
 */
export const JOBS = {
  /** The design and the files of a project of xTool Studio, which the main process zips. */
  xs: (ask: XsAsk): XsMade => xsMade(ask),
  /** The digest of a design alone, which tells whether a file holds the drawing as it is. */
  design: (ask: Parameters<typeof designOf>[0]): string => designOf(ask),
  /** A file deflated as zipSync deflates it, on one of the threads side by side (thread.ts). */
  deflate: (bytes: Uint8Array): Uint8Array => deflateSync(bytes),
  /** The document as a file of DXF, and the names of the objects that it left out. */
  dxf: (document: Document) => documentDxf(document),
  /** The project file of a document and its chat. */
  pack: ({ document, chat, app }: Packed & { readonly app: string }) =>
    packProject(document, app, chat),
  /** The copy after a crash of the tabs with changes. */
  packTabs: ({ tabs, app }: { tabs: readonly Packed[]; app: string }) =>
    packTabs(tabs, app),
  /** The document and the chat of a project file; a DocumentError says what is wrong. */
  unpack: (bytes: Uint8Array): Packed => unpackProjectFile(bytes),
  /**
   * As unpack, for a project that the user opens, by its file, which the thread reads
   * itself rather than being sent its bytes: the document and the chat as their JSON,
   * which the main process and the window each make their own of. The thread keeps its document for
   * what is asked of it first, which the main process asks for next by the number of
   * the opening.
   */
  open: ({
    file,
    app,
  }: {
    readonly file: string;
    /** The version of this Promptline, which tells whether a newer one wrote the file. */
    readonly app?: string;
  }): {
    readonly json: AsJson<Uint8Array>;
    readonly chat: AsJson<Uint8Array>;
    readonly opening: number;
    /** What the file holds that didn't come in, where anything. */
    readonly left?: LeftBehind;
  } => {
    const { document, chat, left } = unpackProjectFile(readFileSync(file), app);
    openings += 1;
    opened = { opening: openings, document };
    return {
      json: inBytes(asJson(document)),
      chat: inBytes(asJson(chat)),
      opening: openings,
      ...(left ? { left } : {}),
    };
  },
  /** What is left of a project that doesn't open; null where nothing of it can be read. */
  rescue: ({
    file,
    layer,
  }: {
    readonly file: string;
    /** The name of the layer for objects that no layer holds any more. */
    readonly layer: string;
  }): Rescued | null => rescueProject(readFileSync(file), layer),
  /**
   * What is asked first of the project opened last (workedAhead), which the main process
   * and the window take rather than work out themselves, the boxes of its objects on the
   * way; null where another was opened since, or it was asked already.
   */
  openedAhead: (
    opening: number,
    boxes?: (boxes: Float64Array) => void,
  ): OpenedAhead | null => {
    if (opened?.opening !== opening) {
      return null;
    }
    const { document } = opened;
    opened = null;
    return workedAhead(document, (made) => boxes?.(made));
  },
  /** A project of xTool Studio or of xTool Creative Space read, as readXtool. */
  readXtool: ({
    name,
    bytes,
    names,
  }: {
    name: string;
    bytes: Uint8Array;
    names?: XsNames | undefined;
  }): XsRead => readXtool(name, bytes, names),
  /** The shapes of an SVG or a DXF file read, as importSvg and importDxf. */
  readShapes: ({ bytes, dxf }: { bytes: Uint8Array; dxf: boolean }) => {
    const text = Buffer.from(bytes).toString("utf8");
    return dxf ? importDxf(text) : importSvg(text);
  },
  /** A picture as a PNG, such as one of a page of a PDF, on one of the threads side by side. */
  png: (pixels: Pixels): Uint8Array => encodePng(pixels),
  /** A PNG without the clear rim round what it shows, as trimmedPng; null for one without. */
  trimmed: ({ bytes }: { bytes: Uint8Array }): Trimmed | null =>
    trimmedPng(bytes),
  /** What an edit of a region of a picture starts from, read from the PNGs of the picture and its mask, as regionEditOf. */
  regionEdit: ({ bytes, mask }: { bytes: Uint8Array; mask: Uint8Array }) =>
    regionEditOf(bytes, decodePng(mask)),
  /** The picture of a design for another name in it, as letteringPicture. */
  lettering: ({
    d,
    lettering,
  }: {
    d: string;
    lettering: Pick<Lettering, "area">;
  }) => letteringPicture(d, lettering),
  /** The outline of a picture of a design with another name, as letteringPath; null for none. */
  letteringPath: ({
    bytes,
    frame,
  }: {
    bytes: Uint8Array;
    frame: LetteringBox;
  }) => {
    const laid = decodePng(bytes);
    return laid && letteringPath(laid, frame);
  },
  /** The PNGs that an edit of a region goes to a picture model with, as regionFiles. */
  regionFiles: ({ edit, marked }: { edit: RegionEdit; marked: boolean }) =>
    regionFiles(edit, marked),
  /** A new picture as its request wants it, as finishedDraft, on one of the threads side by side. */
  finishedDraft: ({
    bytes,
    clear,
    edit,
  }: {
    bytes: Uint8Array;
    clear: boolean;
    edit?: RegionEdit | undefined;
  }) => finishedDraft(bytes, clear, edit),
  /** The keys of the findings that the shapes of a file bring, as sourceKeys finds them. */
  sourceKeys: ({
    document,
    added,
  }: {
    document: Document;
    added: readonly Id[];
  }): string[] => sourceKeys(document, added),
  /** What check_document says of a design, as checkReport. */
  check: ({
    document,
    machines,
    gap,
    accepted,
    cell,
  }: {
    document: Document;
    machines: readonly Machine[];
    gap?: number | undefined;
    accepted?: boolean | undefined;
    cell?: number | null | undefined;
  }) => checkReport(document, machines, gap, accepted, cell),
  /** Every finding of a design with all its places, as acknowledge_findings lets them stand. */
  findings: ({
    document,
    machines,
    gap,
    cell,
  }: {
    document: Document;
    machines: readonly Machine[];
    gap?: number | undefined;
    cell?: number | null | undefined;
  }) => findingsOf(document, machines, { gap, cell }),
  /** How long the laser runs a document, as timeOf. */
  time: ({
    document,
    machines,
  }: {
    document: Document;
    machines: readonly Machine[];
  }) => timeOf(document, machines),
  /** What a design costs to make, as priceOf; null without a part. */
  price: ({
    document,
    rates,
    quantity,
  }: {
    document: Document;
    rates: Rates;
    quantity: number;
  }) => priceOf(document, rates, quantity),
  /** What a design takes for a quote, plate by plate, as quoteJob. */
  quoteJob: ({
    document,
    library,
    inks,
  }: {
    document: Document;
    library: readonly Material[];
    inks: InkPrices;
  }) => quoteJob(document, library, inks),
  /**
   * Where the copies of a part fit onto the free material, as layFits, which says on the
   * way where those laid so far lie, so that the window shows them come; null for a part
   * without a size.
   */
  fits: (
    {
      document,
      ids,
      options,
    }: { document: Document; ids: readonly Id[]; options: FitOptions },
    progress?: (laid: FitsLaid["matrices"]) => void,
  ): FitsLaid | null =>
    layFits(document, ids, boxOf, options, progress, undefined, FIT_LOOKS_MS),
  /**
   * What becomes of each name of a series before anything is made, as personalPlan
   * says it, in the fonts that the main process read for it.
   */
  personalPlan: ({
    document,
    request,
    fonts,
  }: {
    document: Document;
    request: PersonalRequest;
    fonts: Readonly<Record<string, Uint8Array>>;
  }) => personalPlan(document, request, jobFonts({ document, fonts }, jobFont)),
  /** The problems that a turn of the agent made, as newProblems, without those the agent was told of. */
  newProblems: ({
    before,
    after,
    machines,
    told,
    cell,
  }: {
    before: Document;
    after: Document;
    machines: readonly Machine[];
    told: readonly string[];
    cell?: number | null;
  }) => newProblems(before, after, machines, new Set(told), cell),
  /** The steps of the pixels that drawings traced from a picture keep, as drawingStairs. */
  stairs: ({
    drawings,
    longest,
  }: {
    drawings: readonly (DrawObject & { kind: "path" })[];
    longest: number;
  }) => drawingStairs(drawings, longest),
  /** The step that makes paths smooth, as smoothEdit: a second for some fifty parts of a trace. */
  smooth: ({
    document,
    ids,
    tolerance,
  }: {
    document: Document;
    ids: readonly Id[];
    tolerance: number | undefined;
  }) => smoothEdit(document, ids, tolerance),
  /** The step that makes round and straight edges exact, as exactEdit; null where there is none. */
  exact: ({
    document,
    ids,
    options,
  }: {
    document: Document;
    ids: readonly Id[];
    options: ExactOptions;
  }) => exactEdit(document, ids, options),
  /** The step that cleans up paths, as normalizeEdit; null where nothing would change. */
  normalize: ({ document, ids, tolerance }: PathsAsk) =>
    normalizeEdit(document, ids, tolerance),
  /** What cleaning paths up would do, as pathTrouble. */
  pathTrouble: ({ document, ids, tolerance }: PathsAsk) =>
    pathTrouble(document, ids, tolerance),
  /** The step that places SVG files, as svgFilesEdit, with the findings that they bring (withSource). */
  svgFiles: ({
    document,
    files,
    size,
    options,
    machines,
  }: {
    document: Document;
    files: readonly SvgFile[];
    size: number | null;
    options: SvgFilesOptions;
    machines: readonly Machine[];
  }) => {
    const made = svgFilesEdit(document, files, size, options);
    return {
      ...made,
      operations: withSource(document, made.operations, machines),
    };
  },
  /** How long the laser runs a plate, for the phone at the laser, as plateTime. */
  plateTime: ({
    document,
    at,
    machines,
  }: {
    document: Document;
    at: number;
    machines: readonly Machine[];
  }) => plateTime(document, at, machines),
  /** What marks the findings that the objects of a file bring, as withSource adds it to their step. */
  source: ({
    document,
    operations,
    machines,
  }: {
    document: Document;
    operations: readonly Operation[];
    machines: readonly Machine[];
  }) => withSource(document, operations, machines).slice(operations.length),
  /** A model unfolded into the net of its paper, as unfold_model and the window's papercraft make it. */
  unfold: (request: UnfoldModel) => unfolded(request),
  /**
   * As unfold, of a model in a file, which is read here first as fileModel reads it, with
   * those beside it by their names: also the pictures of its materials that are PNGs,
   * and the names of them all.
   */
  unfoldFile: ({
    file,
    bytes,
    beside,
    ...ask
  }: Omit<UnfoldModel, "mesh"> & {
    file: string;
    bytes: Uint8Array;
    beside: ReadonlyMap<string, Uint8Array>;
  }) => {
    const { mesh, pictures } = fileModel(
      file,
      bytes,
      (name) => beside.get(name) ?? null,
    );
    return {
      ...unfolded({ ...ask, mesh }),
      pictures,
      textures: mesh.textures ?? [],
    };
  },
  /**
   * A model taken apart into the flat parts that a laser cuts, as make_flat_parts and the
   * window do it: one of a file is read here first, as a large one takes a second. Why it
   * stays whole otherwise, which an error loses on its way out of the thread.
   */
  kit: ({
    model,
    options,
  }: {
    model: KitModel;
    options: KitOptions;
  }): Kit | { readonly refused: KitNote } => {
    try {
      return kitOf(
        "mesh" in model
          ? model.mesh
          : "held" in model
            ? meshHeld(model.held)
            : readModel(model.bytes, model.format),
        options,
      );
    } catch (error) {
      if (error instanceof KitError) {
        return { refused: error.why };
      }
      throw error;
    }
  },
  /**
   * The crystal of a plate, made in one go for what asks for it: its points, from the
   * pictures that crystalSources names, each a PNG read here or pixels, and as asked
   * pictures of it from views, as PNGs, its PLY and the points themselves, for the
   * window's view (made.ts, render.ts, ply.ts).
   */
  crystal: (ask: CrystalAsk): CrystalMade => crystalJob(ask),
  /**
   * A model that the user brought, read: as the document keeps it, a mesh as a GLB or a
   * cloud of points as a PLY in a data URL, with the picture of its front as a PNG and
   * its size (mesh.ts, model3d.ts); a ModelError where it can't be read.
   */
  readModel: ({
    bytes,
    format,
    turn,
    longest,
  }: {
    bytes: Uint8Array;
    format: ModelFormat;
    turn?: readonly [number, number, number];
    longest: number;
  }): ModelMade => {
    const mesh = readModel(bytes, format);
    const cloud = mesh.triangles.length === 0;
    const src = bytesUrl(
      cloud ? CLOUD_URL : MESH_URL,
      writeModel(mesh, cloud ? "ply" : "glb"),
    );
    return {
      src,
      ...modelMade({ src, ...(turn ? { turn } : {}) }, longest),
      vertices: mesh.positions.length / 3,
      triangles: mesh.triangles.length / 3,
    };
  },
  /** The picture of the front of a model as a PNG, and its size as it lies (model3d.ts). */
  modelPicture: ({ model, longest }: { model: ModelOf; longest: number }) =>
    modelMade(model, longest),
  /**
   * The parts of a drawing put together in 3D by their joints, as assemble_parts puts
   * them (assemble.ts): a second and more for a kit of some hundred parts.
   */
  assemble: ({
    document,
    thickness,
    ...request
  }: {
    document: Document;
    thickness: number;
  } & AssembleRequest) =>
    assembleParts(document, solidParts(document), thickness, request),
  /** The letters of the parts of an assembled piece, as label_parts scores them (part-letters.ts). */
  letters: ({
    document,
    thickness,
    request,
  }: {
    document: Document;
    thickness: number;
    request: LetterRequest;
  }) => letterEdit(document, thickness, request),
  /** The GIF of an animation of SolidCraft's window, as gifOf: for many frames, seconds. */
  gif: ({
    frames,
    width,
    height,
  }: {
    frames: GifFrames;
    width: number;
    height: number;
  }): Uint8Array => gifOf(frames, width, height),
  /**
   * The picture of a print pass as xTool Studio prints it, as a PNG: its mask, made on
   * the picture's own pixels from its recipe, in the alpha, mirrored where the stack
   * mirrors (pass-mask.ts); a PNG read here first, rather than in the main process;
   * null where it can't be read.
   */
  passPicture: ({
    pixels: source,
    size,
    mask,
    ink,
    mirror,
  }: {
    pixels: PassSource;
    size: PictureMm;
    mask: PassMask;
    ink: PassInk;
    mirror: boolean;
  }): Uint8Array | null => {
    const pixels = readSource(source);
    return (
      pixels &&
      encodePng(
        passPixels(pixels, passMask(pixels, size, mask), ink, mirror),
        true,
      )
    );
  },
  /**
   * A picture at most `side` pixels on its longer side, as the window shows its mask
   * (pass-cover.ts); a PNG read here first; null where it can't be read.
   */
  smallPicture: ({
    pixels: source,
    side,
  }: {
    pixels: PassSource;
    side: number;
  }): Pixels | null => smallOf(source, side),
  /**
   * The share of the picture, in % to a tenth, that each mask prints on, measured on its
   * small copy as the window shows the mask; nulls where it can't be read (pass-tools.ts).
   */
  passShares: ({
    pixels: source,
    size,
    masks,
  }: {
    pixels: PassSource;
    size: PictureMm;
    masks: readonly PassMask[];
  }): (number | null)[] => {
    const pixels = smallOf(source, PREVIEW_SIDE);
    return pixels
      ? masks.map(
          (mask) =>
            Math.round(maskShare(passMask(pixels, size, mask)) * 1000) / 10,
        )
      : masks.map(() => null);
  },
  /**
   * The prints of a picture on the material, as preview_print_passes shows them: on the
   * scan of the board under it where it can be read, else on grey, as a PNG of the
   * picture's small copy; null where the picture can't be read.
   */
  passPreview: (ask: PassPreview): PassPreviewMade | null => {
    const source = smallOf(ask.pixels, PREVIEW_SIDE);
    if (!source) {
      return null;
    }
    const { width, height } = source;
    const scan = ask.scan && readSource(ask.scan);
    const material =
      scan && ask.box
        ? scanUnder(scan, ask.box, ask.picture, false, width, height)
        : {
            width,
            height,
            rgba: Uint8Array.from({ length: width * height * 4 }, (_, at) =>
              at % 4 === 3 ? 255 : (BOARD_GREY[at % 4] as number),
            ),
          };
    const prints: LookPrint[] = ask.prints.map((pass) => ({
      ink: pass.ink,
      finish: pass.finish,
      pixels: passPixels(
        source,
        passMask(source, ask.size, pass.mask),
        pass.ink,
        ask.mirror,
      ),
    }));
    return {
      png: encodePng(materialLook(material, prints, ask.white)),
      width,
      height,
      onScan: scan !== null,
    };
  },
  /** The ends of a picture that goes round a cup joined here (shared/wrap/finish.ts); null where it can't be read. */
  wrapHere: ({ pixels, ratio }: { pixels: PassSource; ratio: number }) => {
    const picture = readSource(pixels);
    return picture && wrapHere(picture, ratio);
  },
  /** What the picture model is asked for the bridge between the ends of a picture that wrapHere read. */
  wrapBridge: ({ pixels, ratio }: { pixels: PassSource; ratio: number }) =>
    wrapBridge(readSource(pixels) as Pixels, ratio),
  /** The picture with the bridge that the model made; null where that can't be read. */
  wrapBridged: ({
    pixels,
    made,
    ratio,
  }: {
    pixels: PassSource;
    made: PassSource;
    ratio: number;
  }) => {
    const bridge = readSource(made);
    return bridge && wrapBridged(readSource(pixels) as Pixels, bridge, ratio);
  },
  /** The picture as the cup takes it, as a PNG. */
  wrapFinished: ({
    ring,
    ratio,
    handle,
    clear,
  }: {
    ring: Ring;
    ratio: number;
    handle: number;
    clear: boolean;
  }): Uint8Array => encodePng(wrapFinished(ring, ratio, handle, clear)),
  /** The share of a picture, 0 to 1, that the mask of a pass prints on, as passMask makes it (pass-cover.ts). */
  passShare: ({
    pixels,
    size,
    mask,
  }: {
    pixels: Pixels;
    size: PictureMm;
    mask: PassMask;
  }): number => maskShare(passMask(pixels, size, mask)),
  /**
   * A raw scan of the C1 made straight onto its mat by its calibration, and the material
   * found on it without the bare mat, as the C1's own scans give it (cutter.ts).
   */
  matScanned: ({ raw, affine, ratio, origin, size }: MatAsk): MatScanned => {
    const image = matScan(raw, affine, ratio, origin, size, MAT_SCALE);
    const { zone, pieces, outlines } = onMat(image, MAT_SCALE);
    return { image, zone, pieces, outlines };
  },
  /** A raw photo of a camera made straight onto a part of its frame (laser.ts). */
  straightened: ({
    photo,
    camera,
    view,
  }: {
    photo: Rgba;
    camera: Camera;
    view: View;
  }): Rgba => straightened(photo, camera, view),
  /** What a straight photo of the bed shows: the material, its zone, pieces and holders (laser.ts). */
  onBed: ({ photo, scale, corner, inside, options }: BedAsk): OnBed =>
    onBed(photo, scale, corner, inside, options),
  /** What the photo or the scan under the drawing shows, from its pixels, as foundAgain (mcp/tools.ts). */
  foundAgain: ({ photo, image, reach }: AgainAsk): OnBed | null =>
    foundAgain(photo, () => image, reach),
  /** A raw photo of the close camera laid onto a detail photo, which comes back with it (laser.ts). */
  laid: (ask: LaidAsk) => laidPhoto(ask),
  /** How the photos of a detail photo lie against each other, by their greys (laser.ts). */
  mosaicFit: ({
    corners,
    greys,
    scale,
  }: {
    corners: readonly Point[];
    greys: readonly GreyTile[];
    scale: number;
  }) => mosaicFit(corners, mosaicPairs(greys, scale)),
  /** A detail photo as a picture (laser.ts). */
  mosaicImage: (mosaic: Mosaic): Rgba => mosaicImage(mosaic),
  /**
   * The strips of the O1's scan stitched onto its board, made brighter as xTool Studio
   * makes them; null where they don't stitch (o1/printer.ts).
   */
  stitchedBoard: ({ strips, geometry, size }: StripsAsk): Rgba | null => {
    const image = stitchBoard(strips, geometry, size);
    return image && toned(image, STUDIO_TABLE);
  },
  /**
   * The outlines to cut around the print on a scan or a photo under the drawing, from
   * its pixels, in mm on the artboard, as scanLoops finds them (scan-work.ts).
   */
  scanLoops: ({ photo, image, margin, kinds }: PrintAsk): Point[][] =>
    scanLoops(photo, () => image, margin, undefined, kinds),
  /** The zone of the free sheet on a scan of the C1, from its pixels, as scanFreeZone (scan-work.ts). */
  scanFreeZone: ({ photo, image, margin }: SheetAsk): Point[][] | null =>
    scanFreeZone({ shown: true, kept: false, photo }, () => image, margin),
  /**
   * The exact outlines of the blanks on a scan, or of the one at a point, as findBlanks
   * finds them, each stage as it is done.
   */
  findBlanks: (
    { photo, scale, board, point }: BlankSearch,
    progress?: (stage: BlankStage) => void,
  ): BlanksFound => findBlanks(photo, scale, { board, point, progress }),
  /** The blanks on a scan found roughly, which tracedBlanks then follows (blank-work.ts). */
  roughBlanks: ({ photo, scale, board, point }: BlankSearch): RoughSearch =>
    roughSearch(photo, scale, { board, point }),
  /** A share of the blanks found roughly, traced on the thread that found them (blank-work.ts). */
  tracedBlanks,
  /** Another share of them, on one of the threads side by side (blank-work.ts). */
  tracedShare: tracedBlanks,
  /**
   * Where a picture lies best on its print on the scan of the board, as registerOnScan,
   * the picture at most `side` pixels on its longer side; a PNG read here first;
   * "unreadable" where the picture or the scan can't be read.
   */
  registerPrint: ({
    source,
    side,
    picture,
    mirror,
    scan,
    box,
  }: {
    source: PassSource;
    side: number;
    picture: Placed;
    mirror: boolean;
    scan: PassSource;
    box: Box;
  }): Registered | "unreadable" | null => {
    const small = smallOf(source, side);
    const board = readSource(scan);
    return small && board
      ? registerOnScan(small, picture, mirror, board, box)
      : "unreadable";
  },
};

export type Jobs = typeof JOBS;
export type JobName = keyof Jobs;
export type JobInput<Name extends JobName> = Parameters<Jobs[Name]>[0];
export type JobOutput<Name extends JobName> = ReturnType<Jobs[Name]>;

/** What a job says of how far it is, for the jobs that say it. */
export type JobProgress<Name extends JobName> = Parameters<
  Jobs[Name]
>[1] extends ((value: infer Value) => void) | undefined
  ? Value
  : never;

/** The pixels of a picture, or the bytes of a PNG that the thread reads itself. */
export type PassSource = Pixels | { readonly png: Uint8Array };

/** The pixels of a source, a PNG read; null where it can't be read. */
function readSource(source: PassSource): Pixels | null {
  return "png" in source ? decodePng(source.png) : source;
}

/** What the crystal of a plate is asked for. */
export interface CrystalAsk {
  readonly document: Document;
  readonly plate: number;
  /** The pictures that crystalSources names, in its order; null for one that can't be read. */
  readonly sources: readonly (PassSource | null)[];
  /** Pictures of the crystal from views, each of its size in pixels. */
  readonly views?: readonly {
    readonly view: CrystalView;
    readonly width: number;
    readonly height: number;
  }[];
  /** Its PLY, in text or binary. */
  readonly ply?: PlyFormat;
  /** A closed mesh of its bodies in a format of models, and the size of its cubes in mm. */
  readonly mesh?: ModelFormat;
  readonly cube?: number;
  /** Whether the points come back themselves. */
  readonly points?: boolean;
  /** The most points, MOST_POINTS unless given. */
  readonly most?: number;
}

/** The crystal of a plate, as it was asked for. */
export interface CrystalMade extends Omit<CrystalPoints, "points"> {
  readonly block: Block;
  /** The box of the points in the block, in mm from its left, top and front; null without any. */
  readonly box: {
    readonly x: readonly [number, number];
    readonly y: readonly [number, number];
    readonly z: readonly [number, number];
  } | null;
  readonly pictures: readonly Uint8Array[];
  readonly ply?: Uint8Array;
  /** The mesh, or null where nothing has a body. */
  readonly mesh?: Uint8Array | null;
  readonly points?: Float32Array;
}

/** A model read, as the document keeps it. */
export interface ModelMade {
  readonly src?: string;
  readonly png: Uint8Array;
  /** Its width, height and depth as it lies, in its own mm. */
  readonly size: readonly [number, number, number];
  readonly vertices?: number;
  readonly triangles?: number;
  /** Which share of a mesh, seen from its front as it lies, has no back, 0 to 1. */
  readonly open?: number;
  /** The box of what a solid fills as it lies, in its own mm. */
  readonly box?: Box3;
}

/**
 * The picture of a model's front and its size; of a solid also the box of what it fills,
 * which its picture shows and its frame has for its size.
 */
function modelMade(model: ModelOf, longest: number): ModelMade {
  const loose = model3dOf(model);
  const made = loose.field
    ? { field: loose.field, box: tightBox(loose.field, loose.box) }
    : loose;
  return {
    ...(loose.field ? { box: made.box } : {}),
    ...(loose.mesh ? { open: openShare(loose.mesh) } : {}),
    png: encodePng(modelPicture(made, longest)),
    size: modelSize(made).map((side) => Math.round(side * 1000) / 1000) as [
      number,
      number,
      number,
    ],
  };
}

/** The crystal of a plate, made as it is asked for. */
function crystalJob(ask: CrystalAsk): CrystalMade {
  const urls = crystalSources(ask.document, ask.plate);
  const read = new Map<string, Pixels | null>();
  const pixels = (src: string) => {
    if (!read.has(src)) {
      const source = ask.sources[urls.indexOf(src)];
      read.set(src, source ? readSource(source) : null);
    }
    return read.get(src) ?? null;
  };
  const block = blockOf(ask.document);
  const pieces = crystalPieces(ask.document, ask.plate, pixels);
  const made = crystalPoints(block, pieces, ask.most);
  const { points, ...counts } = made;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < made.count * 3; at += 1) {
    const value = points[at] as number;
    low[at % 3] = Math.min(low[at % 3] as number, value);
    high[at % 3] = Math.max(high[at % 3] as number, value);
  }
  const span = (axis: number): readonly [number, number] => [
    Math.round((low[axis] as number) * 100) / 100,
    Math.round((high[axis] as number) * 100) / 100,
  ];
  return {
    ...counts,
    block,
    box: made.count > 0 ? { x: span(0), y: span(1), z: span(2) } : null,
    pictures: (ask.views ?? []).map(({ view, width, height }) =>
      encodePng(crystalPicture(block, points, made.count, view, width, height)),
    ),
    ...(ask.ply ? { ply: plyOf(points, made.count, block, ask.ply) } : {}),
    ...(ask.mesh
      ? {
          mesh: (() => {
            const mesh = crystalMesh(block, pieces, ask.cube);
            return mesh ? writeModel(mesh, ask.mesh as ModelFormat) : null;
          })(),
        }
      : {}),
    ...(ask.points ? { points: points.slice(0, made.count * 3) } : {}),
  };
}

/** A source read and made at most `side` pixels on its longer side; null where unread. */
function smallOf(source: PassSource, side: number): Pixels | null {
  const pixels = readSource(source);
  if (!pixels) {
    return null;
  }
  const size = smallerSize(pixels.width, pixels.height, side);
  return shrunkPixels(pixels, size.width, size.height);
}

/** What preview_print_passes asks of the thread (pass-tools.ts). */
export interface PassPreview {
  /** The picture. */
  readonly pixels: PassSource;
  /** The scan of the board, where the bed has one. */
  readonly scan: PassSource | null;
  /** Where the scan lies on the canvas, in mm. */
  readonly box: Box | null;
  readonly picture: Placed;
  /** The picture's size as placed, in mm. */
  readonly size: PictureMm;
  /** The passes that show, in their order. */
  readonly prints: readonly {
    readonly ink: PassInk;
    readonly finish?: Finish | undefined;
    readonly mask: PassMask;
  }[];
  readonly mirror: boolean;
  /** Whether the white shows. */
  readonly white: boolean;
}

/** The preview as a PNG, its size in pixels, and whether it lies on the scan. */
export interface PassPreviewMade {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly onScan: boolean;
}

/** Who runs the jobs: a thread of its own in the app, or the main process itself. */
export interface Work {
  run<Name extends JobName>(
    job: Name,
    input: JobInput<Name>,
    progress?: (value: JobProgress<Name>) => void,
  ): Promise<JobOutput<Name>>;
}

/** The jobs run in the main process itself, as the tests and a failed thread do. */
export const inlineWork: Work = {
  run: async (job, input, progress) =>
    (
      JOBS[job] as (
        input: unknown,
        progress?: (value: unknown) => void,
      ) => JobOutput<typeof job>
    )(input, progress as ((value: unknown) => void) | undefined),
};
