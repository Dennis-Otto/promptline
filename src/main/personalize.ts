/**
 * A series of names from the main process, for the sheet of the window and the chat
 * alike: the fonts that the worker needs, read here, what the window sends checked,
 * and the plan, which the work thread makes, so that the window never waits for it.
 * The copies themselves are made and nested in the worker of the nesting
 * (personalShown in nesting.ts).
 */

import type { Document } from "../shared/document/model.ts";
import { DocumentError, type Id } from "../shared/document/model.ts";
import type { PersonalLayout } from "../shared/document/personal-job.ts";
import {
  type PersonalAsk,
  type PersonalFit,
  type PersonalLine,
  type PersonalRequest,
  personalTextIds,
} from "../shared/document/personalize.ts";
import { isSingleLine } from "../shared/document/single-line.ts";
import { FONT_FAMILY } from "../shared/document/text.ts";
import { mainFontBytes } from "./font.ts";
import type { Work } from "./work/jobs.ts";

/** The bytes of a font of this computer by its family; null for one there is none of. */
export type SystemFonts = (family: string) => Promise<Uint8Array | null>;

/**
 * The bytes of the fonts of the texts that a series changes, which the worker can't
 * find by itself: Inter, which Promptline brings, and those of this computer. A
 * single-line font and one that the document keeps need none. A DocumentError for a
 * family there is none of.
 */
export async function personalFonts(
  document: Document,
  request: Pick<PersonalRequest, "design" | "texts" | "rows">,
  system?: SystemFonts,
): Promise<Record<string, Uint8Array>> {
  const fonts: Record<string, Uint8Array> = {};
  for (const id of personalTextIds(document, request)) {
    const family = (document.objects[id] as { fontFamily: string }).fontFamily;
    if (
      family in fonts ||
      isSingleLine(family) ||
      document.fonts?.[family] !== undefined
    ) {
      continue;
    }
    const bytes =
      family === FONT_FAMILY ? mainFontBytes() : await system?.(family);
    if (!bytes) {
      throw new DocumentError(
        `There is no font ${family}: Inter, the fonts of the document and those of this computer are, as list_fonts names them.`,
      );
    }
    fonts[family] = bytes;
  }
  return fonts;
}

/** The plan of a series, made by the work thread in the fonts that it needs. */
export async function planOf(
  work: Work,
  document: Document,
  request: PersonalRequest,
  system?: SystemFonts,
): Promise<PersonalLine[]> {
  const fonts = await personalFonts(document, request, system);
  return work.run("personalPlan", { document, request, fonts });
}

/** What the sheet of the window asks: a series and how to lay out its copies. */
export interface WindowAsk extends PersonalAsk {
  readonly layout: PersonalLayout;
}

const LAYOUTS: readonly PersonalLayout[] = ["nest", "rows", "pieces"];

/** A record of strings, as the rows and the columns of the texts are; null for anything else. */
function strings(raw: unknown): Record<string, string> | null {
  return typeof raw === "object" &&
    raw !== null &&
    !Array.isArray(raw) &&
    Object.values(raw).every((value) => typeof value === "string")
    ? (raw as Record<string, string>)
    : null;
}

/** The fit that the window sends; null for one that is no fit. */
function fitOf(raw: unknown): PersonalFit | null {
  const fit = (raw ?? {}) as Record<string, unknown>;
  const number = (value: unknown) =>
    value === undefined || (typeof value === "number" && value > 0);
  if (fit.kind === "none") {
    return { kind: "none" };
  }
  if (fit.kind === "box" && number(fit.width)) {
    return { kind: "box", width: fit.width as number | undefined };
  }
  if (
    fit.kind === "shape" &&
    typeof fit.shape === "string" &&
    number(fit.margin)
  ) {
    return {
      kind: "shape",
      shape: fit.shape,
      margin: fit.margin as number | undefined,
    };
  }
  return null;
}

/**
 * What the window asks, read from what it sent, which the main process doesn't trust:
 * the ids of the design, the text that takes the names, the rows, the column of each
 * text, the fit and the layout; null where any of it is no such thing.
 */
export function windowAskOf(raw: unknown): WindowAsk | null {
  const ask = (raw ?? {}) as Record<string, unknown>;
  const design = Array.isArray(ask.design)
    ? ask.design.filter((id): id is Id => typeof id === "string")
    : [];
  const rows = Array.isArray(ask.rows) ? ask.rows.map(strings) : [];
  const texts = ask.texts === undefined ? undefined : strings(ask.texts);
  const fit = ask.fit === undefined ? undefined : fitOf(ask.fit);
  const layout = ask.layout ?? "nest";
  if (
    design.length === 0 ||
    rows.length === 0 ||
    rows.includes(null) ||
    texts === null ||
    fit === null ||
    (ask.text !== undefined && typeof ask.text !== "string") ||
    !LAYOUTS.includes(layout as PersonalLayout)
  ) {
    return null;
  }
  return {
    design,
    rows: rows as Record<string, string>[],
    layout: layout as PersonalLayout,
    ...(typeof ask.text === "string" ? { text: ask.text } : {}),
    ...(texts ? { texts } : {}),
    ...(fit ? { fit } : {}),
  };
}
