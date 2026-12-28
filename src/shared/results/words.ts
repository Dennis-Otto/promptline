/**
 * The results in words, in the language of the user: how a job came out by what it did,
 * what to try next and why, or why there is nothing to suggest. The window, the chat
 * and the tools of an agent say them alike.
 */
import { C1_TOOL_INFO, type C1Tool } from "../document/c1-tools.ts";
import { laserText } from "../document/laser-text.ts";
import { DEFAULT_MODULE, type Laser } from "../document/materials.ts";
import { type Locale, type MessageKey, textOf } from "../i18n.ts";
import { doneText, valuesText, type WorkValues } from "../orders/job-values.ts";
import type { Keeping } from "./keep.ts";
import { type Result, type Verdict, workKind } from "./result.ts";
import type { Suggestion } from "./suggest.ts";

/** A verdict on a work in a word or two: "Too light" of an engraving, "Not through" of a cut. */
export function verdictText(
  work: WorkValues,
  device: string,
  material: string,
  verdict: Verdict,
  locale: Locale,
): string {
  const text = textOf(locale);
  return verdict === "good"
    ? text("results.good")
    : text(`results.verdict.${workKind(work, device, material)}.${verdict}`);
}

/** The day of a result as the language writes it, such as "3 Dec 2026". */
export function resultDay(at: string, locale: Locale): string {
  return new Date(at).toLocaleDateString(locale === "de" ? "de-DE" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Why a suggestion is what it is, or why there is none, in a sentence or two; `verdict` is what it answers. */
export function whyText(
  { change, from, stuck, test, c1 }: Suggestion,
  work: WorkValues,
  verdict: Verdict,
  locale: Locale,
): string {
  const text = textOf(locale);
  if (stuck) {
    const key: MessageKey =
      stuck === "print"
        ? `results.stuck.print.${verdict === "weak" ? "weak" : "strong"}`
        : stuck === "limit" &&
            work.c1 &&
            C1_TOOL_INFO[work.c1.tool as C1Tool].family !== "print"
          ? "results.stuck.limitTool"
          : `results.stuck.${stuck}`;
    return text(key);
  }
  const why = text(
    `results.change.${change as NonNullable<Suggestion["change"]>}`,
    { day: from ? resultDay(from.at, locale) : "" },
  );
  return [
    why,
    ...(test ? [text("results.thirdTime")] : []),
    ...(c1 ? [text("results.drawingOnly")] : []),
  ].join(" ");
}

/** What of a material takes the values: its standard values, or a preset of the user's. */
export function keepingText(
  { preset }: Keeping,
  material: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  return preset === null
    ? text("results.asStandard", { material })
    : text("results.inPreset", { material, preset });
}

/** The values that a suggestion names and those of the work that they take the place of; null for a suggestion without any. */
export function changeText(
  { laser, c1 }: Suggestion,
  work: WorkValues,
  locale: Locale,
): { readonly values: string; readonly before: string } | null {
  // The module stays the same, so that nobody has to read it twice.
  const said = (values: Laser) =>
    laserText(values, work.process, work.module ?? DEFAULT_MODULE, locale);
  return laser
    ? { values: said(laser), before: said(work.laser as Laser) }
    : c1
      ? {
          values: valuesText({ ...work, c1 }, locale),
          before: valuesText(work, locale),
        }
      : null;
}

/** How a job came out in a line: "Engrave areas: too dark". */
export function resultText(
  {
    work,
    device,
    material,
    verdict,
  }: Pick<Result, "work" | "device" | "material" | "verdict">,
  locale: Locale,
): string {
  return `${doneText(work, device, locale)}: ${verdictText(work, device, material.name, verdict, locale)}`;
}
