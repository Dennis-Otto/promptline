/**
 * The quote of the window in the main process: reckoned from the open document, the
 * library of materials, the figures of the business in the settings and the time of
 * the newest assembly guide of the chat, off the main process; and its page printed
 * as a PDF, as the assembly guide is (guide-pdf.ts), saved where the user chooses or
 * offered in the chat. docs/xtool-devices.md
 */
import { leanDocument } from "../shared/document/check.ts";
import type { Material } from "../shared/document/materials.ts";
import type { Document } from "../shared/document/model.ts";
import { inkPrices } from "../shared/document/price.ts";
import {
  type GuideTime,
  MAX_ASSEMBLY_MINUTES,
  newestGuideTime,
  type Quote,
  quoteOf,
} from "../shared/document/quote.ts";
import { type Locale, type Text, textOf } from "../shared/i18n.ts";
import { quoteDate, quoteFileName, quotePage } from "../shared/quote-page.ts";
import type { Settings } from "../shared/settings.ts";
import type { ElectronApi } from "./app/host.ts";
import { failureWords } from "./failure-words.ts";
import { guidePdf } from "./guide-pdf.ts";
import type { Work } from "./work/jobs.ts";
import { writeWhole } from "./write-whole.ts";

/** What a quote of the window is reckoned from. */
export interface QuoteHost {
  readonly document: () => Document;
  readonly library: () => readonly Material[];
  readonly settings: () => Settings;
  /** The guides of the chat, the oldest first, each with its time where it names one. */
  readonly guides: () => readonly {
    readonly name: string;
    readonly time?: string | undefined;
  }[];
  readonly work: Work;
}

/** What the window asks a quote for: how many pieces, the minutes of assembly, and the name of the design. */
export interface QuoteAsked {
  readonly count: number;
  /** The minutes that the user typed; null for the guide's, or none. */
  readonly assemblyMinutes: number | null;
  readonly design: string;
}

/** What the window asks, as its page sends it, each value checked: 1 piece and no minutes where it is wrong. */
export function quoteAsked(raw: unknown): QuoteAsked {
  const { count, assemblyMinutes, design } = (raw ?? {}) as Record<
    string,
    unknown
  >;
  return {
    count: typeof count === "number" && Number.isFinite(count) ? count : 1,
    assemblyMinutes:
      typeof assemblyMinutes === "number" &&
      Number.isFinite(assemblyMinutes) &&
      assemblyMinutes >= 0 &&
      assemblyMinutes <= MAX_ASSEMBLY_MINUTES
        ? assemblyMinutes
        : null,
    design:
      typeof design === "string" && design.trim() !== ""
        ? design.trim().slice(0, 100)
        : "",
  };
}

/** A quote of the window: the quote, and the guide whose time it took where the user typed none. */
export interface WindowQuote {
  readonly quote: Quote;
  readonly guide: GuideTime | null;
}

/** The quote of the open document as the window asks it. */
export async function windowQuote(
  host: QuoteHost,
  asked: QuoteAsked,
): Promise<WindowQuote> {
  const settings = host.settings();
  const job = await host.work.run("quoteJob", {
    document: leanDocument(host.document()),
    library: [...host.library()],
    inks: inkPrices(settings),
  });
  const guide = newestGuideTime(host.guides());
  return {
    quote: quoteOf(job, settings, {
      count: asked.count,
      assemblyMinutes: asked.assemblyMinutes ?? guide?.minutes ?? null,
    }),
    guide,
  };
}

/** The page of a quote and the name of its file, for a design, on a day, in the language. */
export function quoteDocument(
  quote: Quote,
  design: string,
  locale: Locale,
  now: Date = new Date(),
): { readonly html: string; readonly name: string } {
  return {
    html: quotePage(quote, { design, date: quoteDate(now, locale) }, locale),
    name: quoteFileName(design, locale),
  };
}

/** A quote saved, by the path of its file, or why it wasn't. */
export type QuoteSaved =
  { readonly file: string } | { readonly problem: string };

/**
 * The page of a quote printed as a PDF and saved where the user chooses, with the name
 * given: the file, or why it couldn't be written, such as over one that a viewer still
 * has open; null where the user cancelled.
 */
export async function saveQuotePdf(
  electron: Pick<ElectronApi, "BrowserWindow" | "dialog">,
  html: string,
  name: string,
  folder: string,
  text: Text = textOf("en"),
): Promise<QuoteSaved | null> {
  const chosen = await electron.dialog.showSaveDialog({
    defaultPath: name,
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (chosen.canceled || !chosen.filePath) {
    return null;
  }
  const bytes = await guidePdf(electron, html, folder);
  try {
    await writeWhole(chosen.filePath, bytes);
  } catch (error) {
    return { problem: failureWords(error, text) };
  }
  return { file: chosen.filePath };
}
