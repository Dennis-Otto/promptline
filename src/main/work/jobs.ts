/**
 * The work that would hold up the main process for long in a large project, such as
 * packing a project with its pictures into its file or checking a design with many
 * parts: plain functions of what they are given, so that a thread of its own runs
 * them (thread.ts), while the window keeps answering, and the tests run them here.
 */
import { strToU8, zipSync } from "fflate";
import type { ChatLog } from "../../shared/chat-log.ts";
import { checkDocument, type Finding } from "../../shared/document/check.ts";
import { packProject, unpackProjectFile } from "../../shared/document/file.ts";
import { jobTime } from "../../shared/document/job.ts";
import { processLengths } from "../../shared/document/length.ts";
import type { Machine } from "../../shared/document/machines.ts";
import type { Document } from "../../shared/document/model.ts";
import { jobFonts } from "../../shared/document/personal-job.ts";
import {
  type PersonalRequest,
  personalPlan,
} from "../../shared/document/personalize.ts";
import { priceOf, type Rates } from "../../shared/document/price.ts";
import { jobFont } from "../font.ts";
import { newProblems } from "../review.ts";

/** A project as its file keeps it: the document and its chat. */
export interface Packed {
  readonly document: Document;
  readonly chat: ChatLog;
}

/** What check_document tells the agent: the findings, the lengths and the time of the job. */
export interface CheckReport {
  readonly findings: Finding[];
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

/** The check of a design for the machine, with the lengths and the time of its job. */
export function checkReport(
  document: Document,
  machines: readonly Machine[],
): CheckReport {
  return {
    findings: checkDocument(document, machines),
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

/** The jobs, by their name, each of one argument. */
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
  }: {
    document: Document;
    machines: readonly Machine[];
  }) => checkReport(document, machines),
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
  /** The problems that a turn of the agent made, as newProblems. */
  newProblems: ({
    before,
    after,
    machines,
  }: {
    before: Document;
    after: Document;
    machines: readonly Machine[];
  }) => newProblems(before, after, machines),
};

export type Jobs = typeof JOBS;
export type JobName = keyof Jobs;
export type JobInput<Name extends JobName> = Parameters<Jobs[Name]>[0];
export type JobOutput<Name extends JobName> = ReturnType<Jobs[Name]>;

/** Who runs the jobs: a thread of its own in the app, or the main process itself. */
export interface Work {
  run<Name extends JobName>(
    job: Name,
    input: JobInput<Name>,
  ): Promise<JobOutput<Name>>;
}

/** The jobs run in the main process itself, as the tests and a failed thread do. */
export const inlineWork: Work = {
  run: async (job, input) =>
    (JOBS[job] as (input: unknown) => JobOutput<typeof job>)(input),
};
