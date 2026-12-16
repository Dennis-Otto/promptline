/**
 * The work that would hold up the main process for long in a large project, such as
 * packing a project with its pictures into its file or checking a design with many
 * parts: plain functions of what they are given, so that a thread of its own runs
 * them (thread.ts), while the window keeps answering, and the tests run them here.
 */
import { strToU8, zipSync } from "fflate";
import {
  type BlankStage,
  type BlanksFound,
  findBlanks,
} from "../../shared/camera/blank.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import type { ChatLog } from "../../shared/chat-log.ts";
import { keysOf } from "../../shared/document/acknowledge.ts";
import {
  type Finding,
  checkReport as findingsOf,
  MIN_GAP,
} from "../../shared/document/check.ts";
import { packProject, unpackProjectFile } from "../../shared/document/file.ts";
import { jobTime } from "../../shared/document/job.ts";
import { processLengths } from "../../shared/document/length.ts";
import type { Machine } from "../../shared/document/machines.ts";
import type { Document } from "../../shared/document/model.ts";
import type { Box, Placed } from "../../shared/document/pass-look.ts";
import {
  maskShare,
  passMask,
  passPixels,
} from "../../shared/document/pass-mask.ts";
import { registerOnScan } from "../../shared/document/pass-register.ts";
import { jobFonts } from "../../shared/document/personal-job.ts";
import {
  type PersonalRequest,
  personalPlan,
} from "../../shared/document/personalize.ts";
import { priceOf, type Rates } from "../../shared/document/price.ts";
import type { PassInk, PassMask } from "../../shared/document/print-passes.ts";
import {
  type UnfoldModel,
  unfoldModel,
} from "../../shared/papercraft/model.ts";
import { encodePng, type Pixels } from "../../shared/png.ts";
import { jobFont } from "../font.ts";
import { newProblems } from "../review.ts";
import { type GifFrames, gifOf } from "../solidcraft/views.ts";

/** A project as its file keeps it: the document and its chat. */
export interface Packed {
  readonly document: Document;
  readonly chat: ChatLog;
}

/** The most places of a finding that check_document lists; it counts the rest. */
export const LISTED_PLACES = 30;

/** A finding as check_document lists it: its first places, and how many more there are. */
export type ListedFinding = Finding & { readonly morePlaces?: number };

/** A finding with its first places only, and how many more there are. */
export function listedFinding(finding: Finding): ListedFinding {
  const more = finding.places.length - LISTED_PLACES;
  return {
    ...finding,
    places: finding.places.slice(0, LISTED_PLACES),
    ...(more > 0 ? { morePlaces: more } : {}),
  };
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
  readonly time: {
    seconds: number;
    processes: { process: string; seconds: number }[];
    travelMm: number;
  };
}

/**
 * How long the laser runs a document, in whole seconds, as the tools say it, with the
 * lines per mm of its machine, one of xTool's or of the user's own.
 */
export function timeOf(
  document: Document,
  machines: readonly Machine[],
): CheckReport["time"] {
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
 * The check of a design for the machine, parts nearer than the gap counted too close,
 * with the findings let stand where asked for, and the lengths and the time of its job.
 */
export function checkReport(
  document: Document,
  machines: readonly Machine[],
  gap?: number,
  accepted = false,
): CheckReport {
  const report = findingsOf(
    document,
    machines,
    gap === undefined ? {} : { gap },
  );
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

/** What findBlanks looks at: a scan at a scale in pixels per mm, and how to look. */
export interface BlankSearch {
  readonly photo: Rgba;
  readonly scale: number;
  readonly board: readonly [number, number, number];
  readonly point?: readonly [number, number] | undefined;
}

/**
 * The jobs, by their name, each of one argument; a job that says how far it is hears
 * a second, which the main process hears each step by.
 */
export const JOBS = {
  /** The project file of a document and its chat. */
  pack: ({ document, chat, app }: Packed & { readonly app: string }) =>
    packProject(document, app, chat),
  /** The copy after a crash of the tabs with changes. */
  packTabs: ({ tabs, app }: { tabs: readonly Packed[]; app: string }) =>
    packTabs(tabs, app),
  /** The document and the chat of a project file; a DocumentError says what is wrong. */
  unpack: (bytes: Uint8Array): Packed => unpackProjectFile(bytes),
  /** What check_document says of a design, as checkReport. */
  check: ({
    document,
    machines,
    gap,
    accepted,
  }: {
    document: Document;
    machines: readonly Machine[];
    gap?: number | undefined;
    accepted?: boolean | undefined;
  }) => checkReport(document, machines, gap, accepted),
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
  }: {
    before: Document;
    after: Document;
    machines: readonly Machine[];
    told: readonly string[];
  }) => newProblems(before, after, machines, new Set(told)),
  /** A model unfolded into the net of its paper, as unfold_model and the window's papercraft make it. */
  unfold: (request: UnfoldModel) => unfoldModel(request),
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
   * mirrors (pass-mask.ts).
   */
  passPicture: ({
    pixels,
    size,
    mask,
    ink,
    mirror,
  }: {
    pixels: Pixels;
    size: { width: number; height: number };
    mask: PassMask;
    ink: PassInk;
    mirror: boolean;
  }): Uint8Array =>
    encodePng(
      passPixels(pixels, passMask(pixels, size, mask), ink, mirror),
      true,
    ),
  /** The share of a picture, 0 to 1, that the mask of a pass prints on, as passMask makes it (pass-cover.ts). */
  passShare: ({
    pixels,
    size,
    mask,
  }: {
    pixels: Pixels;
    size: { width: number; height: number };
    mask: PassMask;
  }): number => maskShare(passMask(pixels, size, mask)),
  /**
   * The exact outlines of the blanks on a scan, or of the one at a point, as findBlanks
   * finds them, each stage as it is done.
   */
  findBlanks: (
    { photo, scale, board, point }: BlankSearch,
    progress?: (stage: BlankStage) => void,
  ): BlanksFound => findBlanks(photo, scale, { board, point, progress }),
  /** Where a picture lies best on its print on the scan of the board, as registerOnScan. */
  registerPrint: ({
    source,
    picture,
    mirror,
    scan,
    box,
  }: {
    source: Pixels;
    picture: Placed;
    mirror: boolean;
    scan: Pixels;
    box: Box;
  }) => registerOnScan(source, picture, mirror, scan, box),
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
