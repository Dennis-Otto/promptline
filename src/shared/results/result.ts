/**
 * How a job came out, as the user says it with a click: too light, good or too dark, and
 * with which values on which material. Plain records, one file each on the shelf
 * `results` of the user's library, which their computers share; read leniently. From
 * them, a material knows what is proven, and the rules of suggest.ts say what to try
 * next. Plain functions, so that the window, the main process and the tests share them.
 * docs/results.md
 */
import { C1_TOOL_INFO, type C1Tool } from "../document/c1-tools.ts";
import {
  type Laser,
  type LaserModule,
  laserOnly,
  laserProblem,
} from "../document/materials.ts";
import { orderText } from "../orders/book.ts";
import { type WorkValues, workFrom, workKey } from "../orders/job-values.ts";

/** How a job came out: with too little of what the machine does, good, or with too much. */
export const VERDICTS = ["weak", "good", "strong"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** The longest note of a result. */
export const MAX_RESULT_NOTE = 1000;
/** The longest small photo of a result, as a data URL. */
export const MAX_RESULT_PHOTO = 60_000;
/** The most results of the same work on a material: the oldest go first. */
export const MAX_RESULTS = 40;

/** The material that a job was made of. */
export interface ResultMaterial {
  readonly id: string;
  readonly name: string;
}

/** How one process of a job came out. */
export interface Result {
  readonly id: string;
  /** What it is of, such as "Birch plywood 3 mm", by which the shared folder names it. */
  readonly name: string;
  readonly material: ResultMaterial;
  /** X1, O1 or C1. */
  readonly device: string;
  readonly work: WorkValues;
  readonly verdict: Verdict;
  /** When the user said it, as an ISO time. */
  readonly at: string;
  readonly note: string;
  /** A small photo of it, as a data URL. */
  readonly photo?: string;
  /** The run of an order that it is of. */
  readonly run?: string;
  /** What the material took after it, once the user said *Next time like this*. */
  readonly kept?: Kept;
}

/** Values that a material took, as its standard ones or in a preset of the user's. */
export interface Kept {
  readonly laser: Laser;
  readonly preset?: string;
}

const PHOTO = /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;

/** A photo of a result as the page or a file gives it, or undefined where it is none. */
export function resultPhoto(raw: unknown): string | undefined {
  return typeof raw === "string" &&
    raw.length <= MAX_RESULT_PHOTO &&
    PHOTO.test(raw)
    ? raw
    : undefined;
}

function keptFrom(raw: unknown): Kept | null {
  const { laser, preset } = (raw ?? {}) as Record<string, unknown>;
  return laserProblem(laser)
    ? null
    : {
        laser: laserOnly(laser as Laser),
        ...(typeof preset === "string" && preset
          ? { preset: orderText(preset, 40) }
          : {}),
      };
}

/** A result as a file or the page has it, or null where it is none; a wrong part of it goes. */
export function resultFrom(raw: unknown): Result | null {
  const result = (raw ?? {}) as Record<string, unknown>;
  const material = (result.material ?? {}) as Record<string, unknown>;
  const work = workFrom(result.work);
  const at = typeof result.at === "string" ? Date.parse(result.at) : Number.NaN;
  if (
    typeof result.id !== "string" ||
    !ID.test(result.id) ||
    typeof material.id !== "string" ||
    !ID.test(material.id) ||
    !work ||
    work.process === "none" ||
    !(VERDICTS as readonly unknown[]).includes(result.verdict) ||
    Number.isNaN(at)
  ) {
    return null;
  }
  const photo = resultPhoto(result.photo);
  const kept = keptFrom(result.kept);
  const name = orderText(material.name, 60) || material.id;
  return {
    id: result.id,
    name,
    material: { id: material.id, name },
    device: orderText(result.device, 60),
    work,
    verdict: result.verdict as Verdict,
    at: new Date(at).toISOString(),
    note: orderText(result.note, MAX_RESULT_NOTE, true),
    ...(photo ? { photo } : {}),
    ...(typeof result.run === "string" && ID.test(result.run)
      ? { run: result.run }
      : {}),
    ...(kept ? { kept } : {}),
  };
}

/** What a job does to the material, by which the words of its verdict go. */
export type WorkKind =
  "engrave" | "mark" | "score" | "cut" | "knife" | "print" | "line";

/** The materials that an engraving makes lighter rather than darker, by Promptline's own and by the words of the user's. */
const BRIGHTENED =
  /slate|schiefer|glas|acryl|plexi|anodi[sz]ed|elox|alumini?um|granit|marble|marmor|stone|stein|mirror|spiegel/i;

/** What a work does: on wood an engraving gets darker, on slate only stronger; the blade of the C1 cuts and its pens draw. */
export function workKind(
  { process, c1 }: Pick<WorkValues, "process" | "c1">,
  device: string,
  material = "",
): WorkKind {
  const family = c1?.tool && C1_TOOL_INFO[c1.tool as C1Tool].family;
  if (device === "O1" || family === "print") {
    return "print";
  }
  if (family) {
    return process === "cut" ? "knife" : "line";
  }
  if (process === "cut" || process === "score") {
    return process;
  }
  return BRIGHTENED.test(material) ? "mark" : "engrave";
}

/**
 * The module of the X1 whose values a work ran with; null for another machine and for the
 * inside of a crystal, whose values a material doesn't keep.
 */
export function workModule(
  { module, laser }: Pick<WorkValues, "module" | "laser">,
  device: string,
): LaserModule | null {
  return laser && module && device === "X1" ? module : null;
}

/** A key of what two results have in common to be compared: the material, the device, the process and what does it. */
export function slotOf(
  result: Pick<Result, "device" | "work"> & {
    readonly material: Pick<ResultMaterial, "id">;
  },
): string {
  const { process, c1, inks } = result.work;
  return JSON.stringify([
    result.material.id,
    result.device,
    process,
    workModule(result.work, result.device) ?? "",
    c1?.tool ?? "",
    inks ?? [],
  ]);
}

/** The results of the same work on the same material, the newest first. */
export function resultsLike(
  results: readonly Result[],
  like: Parameters<typeof slotOf>[0],
): Result[] {
  const slot = slotOf(like);
  return newestFirst(results.filter((each) => slotOf(each) === slot));
}

/** The results with the newest first. */
export function newestFirst(results: readonly Result[]): Result[] {
  return [...results].sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * What the user found of each values tried, of results of the same work with the newest
 * first: only the last word on the same values counts.
 */
export function lastWords(results: readonly Result[]): Result[] {
  const seen = new Set<string>();
  return results.filter(({ work }) => {
    const key = workKey(work);
    return !seen.has(key) && seen.add(key);
  });
}

/** Values that came out good, when last and how often. */
export interface Proven {
  readonly result: Result;
  readonly times: number;
}

/** The values of a work that are proven on a material: the ones that came out good last and weren't found wrong since. */
export function provenOf(
  results: readonly Result[],
  like: Parameters<typeof slotOf>[0],
): Proven | null {
  const all = resultsLike(results, like);
  const result = lastWords(all).find(({ verdict }) => verdict === "good");
  return result
    ? {
        result,
        times: all.filter(
          (each) =>
            each.verdict === "good" &&
            workKey(each.work) === workKey(result.work),
        ).length,
      }
    : null;
}

/** The proven values of each work on a material, in the order of its newest results. */
export function allProven(results: readonly Result[]): Proven[] {
  const seen = new Set<string>();
  return newestFirst(results).flatMap((result) => {
    const slot = slotOf(result);
    const proven = seen.has(slot) ? null : provenOf(results, result);
    seen.add(slot);
    return proven ? [proven] : [];
  });
}

/** The ids of the results of the same work that go to make room for a new one: the oldest. */
export function tooOld(
  results: readonly Result[],
  like: Parameters<typeof slotOf>[0],
): string[] {
  return resultsLike(results, like)
    .slice(MAX_RESULTS - 1)
    .map(({ id }) => id);
}
