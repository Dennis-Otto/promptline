/**
 * The tools for what a job costs and what it is offered for.
 */

import { z } from "zod";
import { leanDocument } from "../../shared/document/check.ts";
import { DocumentError } from "../../shared/document/model.ts";
import {
  DEFAULT_RATES,
  inkPrices,
  MAX_QUANTITY,
  type Rates,
} from "../../shared/document/price.ts";
import {
  type GuideTime,
  MAX_ASSEMBLY_MINUTES,
  newestGuideTime,
  type Quote,
  type QuoteTotals,
  quoteOf,
} from "../../shared/document/quote.ts";
import { deviceSaid } from "../../shared/document/steps.ts";
import { textOf } from "../../shared/i18n.ts";
import { paperDate } from "../../shared/paper.ts";
import { needText, quoteFileName, quotePage } from "../../shared/quote-page.ts";
import { DEFAULT_SETTINGS } from "../../shared/settings.ts";
import { inlineWork } from "../work/jobs.ts";
import { libraryOf } from "./material-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The time of the newest assembly guide of the chat that names one, in minutes, with the guide and its words. */
export function guideTime(workspace: Workspace): GuideTime | null {
  const guides = workspace.guides;
  return guides
    ? newestGuideTime(
        guides.list().map((guide) => ({
          name: guide.name,
          time: guides.read(guide.file)?.source.time,
        })),
      )
    : null;
}

/** An amount in cents in the currency, as quote_price gives it; null for one not known. */
const inCurrency = (cents: number | null) =>
  cents === null ? null : cents / 100;

/** The totals of a quote in the currency, as quote_price gives them. */
function totalsEntry(totals: QuoteTotals | null) {
  return (
    totals && {
      count: totals.count,
      costs: totals.costs / 100,
      margin: totals.margin / 100,
      net: totals.net / 100,
      vat: totals.vat / 100,
      total: totals.gross / 100,
      each: totals.each / 100,
    }
  );
}

/**
 * A quote as quote_price gives it: each amount in the currency, the plates counted
 * from 1, where the minutes of assembly came from, and what it needs in words.
 */
function quoteEntry(
  quote: Quote,
  given: number | undefined,
  guide: GuideTime | null,
) {
  return {
    currency: quote.currency,
    count: quote.count,
    material: quote.material && {
      id: quote.material.id,
      name: quote.material.name.en,
      price: quote.material.price,
    },
    plates: quote.plates.map((plate) => ({
      plate: plate.plate + 1,
      ...(plate.name ? { name: plate.name } : {}),
      // The rectangle of material with its waste, and how much of the material it takes.
      width: Math.round(plate.width * 10) / 10,
      height: Math.round(plate.height * 10) / 10,
      material: plate.use && {
        per: plate.use.per,
        amount: Math.round(plate.use.amount * 1000) / 1000,
        cost: inCurrency(plate.use.cost),
      },
      ...(plate.sheets
        ? {
            sheets: plate.sheets,
            note: `Its parts are ${plate.sheets.join(" and ")} mm thick, while the quote reckons them at the price of the drawing's material: tell the user.`,
          }
        : {}),
      machines: plate.machines.map((machine) => ({
        device: machine.device,
        seconds: Math.round(machine.seconds),
        cost: inCurrency(machine.cost),
        ...(machine.ink > 0 ? { ink: machine.ink / 100 } : {}),
      })),
    })),
    seconds: Math.round(quote.seconds),
    piece: {
      material: inCurrency(quote.piece.material),
      machines: inCurrency(quote.piece.machines),
      ink: quote.piece.ink / 100,
      assemblyMinutes: quote.piece.assemblyMinutes,
      assembly: inCurrency(quote.piece.assembly),
      total: inCurrency(quote.piece.total),
    },
    // Where the minutes of assembly came from: the call, a guide of the chat, or nowhere.
    assemblyFrom:
      given !== undefined
        ? "given"
        : guide
          ? { guide: guide.guide, time: guide.time }
          : "none",
    setup: {
      minutes: quote.setup.minutes,
      cost: inCurrency(quote.setup.cost),
    },
    margin: quote.margin,
    vat: quote.vat,
    one: totalsEntry(quote.one),
    all: totalsEntry(quote.all),
    needs: quote.needs.map((need) => needText(need, quote, "en")),
  };
}

export const PRICE_TOOLS: readonly Tool[] = [
  tool({
    name: "estimate_price",
    title: "Estimate the price of the job",
    description:
      "Reckons what the design costs to make, by the rates of the settings of Promptline unless given: the material of the box around the parts of each plate, a back made of its front's (its price per m²), the time of the laser at the rate of an hour of the machine, the setup of the order once, and the markup in percent on all of it. Where the O1 prints or the C1 cuts any of it, the time is that of each step on its device, the O1's by the sweeps of its head and the C1's by its blade, and the ink of the O1 counts too, from the area that its colour and white cover, by the bottle as xTool Studio prices it. Returns each part of it, the time and cost of each device, the price per piece and the total for the quantity, all in the currency of the settings, which it names.",
    input: {
      quantity: z.number().int().min(1).max(MAX_QUANTITY).optional(),
      hourlyRate: z
        .number()
        .min(0)
        .optional()
        .describe("The price of an hour of the machine"),
      setupCost: z
        .number()
        .min(0)
        .optional()
        .describe("The price of the setup of an order"),
      materialPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a m² of material"),
      margin: z.number().min(0).optional().describe("The markup in percent"),
      colorInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a bottle of colour ink of the O1, of 125 ml"),
      whiteInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe(
          "The price of a bottle of rigid white ink of the O1, of 290 ml",
        ),
      flexibleWhiteInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe(
          "The price of a bottle of flexible white ink of the O1, of 290 ml",
        ),
      varnishInkPrice: z
        .number()
        .min(0)
        .optional()
        .describe("The price of a bottle of varnish of the O1, of 125 ml"),
    },
    readOnly: true,
    run: async (workspace, { quantity, ...given }) => {
      const base = workspace.rates?.() ?? DEFAULT_RATES;
      const ink = inkPrices(base);
      const rates: Rates = {
        hourlyRate: given.hourlyRate ?? base.hourlyRate,
        setupCost: given.setupCost ?? base.setupCost,
        materialPrice: given.materialPrice ?? base.materialPrice,
        margin: given.margin ?? base.margin,
        colorInkPrice: given.colorInkPrice ?? ink.colorInkPrice,
        whiteInkPrice: given.whiteInkPrice ?? ink.whiteInkPrice,
        flexibleWhiteInkPrice:
          given.flexibleWhiteInkPrice ?? ink.flexibleWhiteInkPrice,
        varnishInkPrice: given.varnishInkPrice ?? ink.varnishInkPrice,
      };
      // Off the main process: the time of the job of a large design takes long.
      const price = await (workspace.work ?? inlineWork).run("price", {
        document: leanDocument(workspace.history.document),
        rates,
        quantity: quantity ?? 1,
      });
      if (!price) {
        throw new DocumentError(
          "The design has no part that the machine makes.",
        );
      }
      const cents = (value: number) => Math.round(value * 100) / 100;
      return {
        quantity: price.quantity,
        currency: (workspace.quoteRates?.() ?? DEFAULT_SETTINGS).currency,
        rates,
        areaMm2: Math.round(price.area),
        seconds: Math.round(price.seconds),
        materialEach: cents(price.material),
        laserEach: cents(price.laser),
        inkEach: cents(price.ink),
        // The time and cost of each device, where the O1 or the C1 makes any of it.
        ...(price.devices
          ? {
              devices: price.devices.map((each) => ({
                device: deviceSaid(each.device),
                seconds: Math.round(each.seconds),
                costEach: cents(each.cost),
              })),
            }
          : {}),
        setup: cents(price.setup),
        each: cents(price.each),
        total: cents(price.total),
      };
    },
  }),
  tool({
    name: "quote_price",
    title: "Quote the price of the job",
    description:
      "A quote of the design, for what to charge the user's customer, by the figures of the business in the settings of Promptline (under Quote: the machine rate and the labour rate per hour, the extra minutes once per order for setting up, sanding and packing, the margin and the VAT in percent, the currency) and the price of the drawing's material in the library (per sheet of a size, per m² or per piece, which update_material sets). Per plate: the material that its parts take, the rectangle around them with 5 mm all round, by the sheet its share of a sheet (never more than one where they fit on one), by the m² that area, by the piece one for each blank traced or scanned on it, else one, a plate of two sides once, with the time of both; and each machine that makes something on it, its time at the machine rate, and the ink of the O1. Per piece: the assembly at the labour rate, its minutes as given, else from the time of the newest assembly guide of the chat, else none. Then the totals of one piece and of the count, the extra minutes once: costs, margin, net, VAT and the total with it, and per piece; every amount in the currency, each line rounded to a cent. A figure that the settings or the library lack is never made up: needs says what the quote still needs, and its totals are null until then; ask the user for those figures, and set the price of a material with update_material, not the settings, which only the user sets. With pdf, the chat also gets the quote as a sober PDF to download, in the language given: tell the user that it is there. Returns the quote.",
    input: {
      count: z
        .number()
        .int()
        .min(1)
        .max(MAX_QUANTITY)
        .optional()
        .describe("How many pieces the order has, 1 unless given"),
      assemblyMinutes: z
        .number()
        .min(0)
        .max(MAX_ASSEMBLY_MINUTES)
        .optional()
        .describe(
          "The minutes of assembly and finishing of a piece, 0 for none; else the time of the newest assembly guide of the chat",
        ),
      pdf: z
        .boolean()
        .optional()
        .describe("Whether the chat also gets the quote as a PDF"),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe("The language of the PDF, English unless given"),
      design: z
        .string()
        .min(1)
        .max(100)
        .optional()
        .describe("The name of the design on the PDF, such as Clock kit"),
    },
    readOnly: true,
    run: async (
      workspace,
      { count, assemblyMinutes, pdf, language, design },
    ) => {
      const rates = workspace.quoteRates?.() ?? DEFAULT_SETTINGS;
      // Off the main process: the time of the job of a large design takes long.
      const job = await (workspace.work ?? inlineWork).run("quoteJob", {
        document: leanDocument(workspace.history.document),
        library: [...libraryOf(workspace)],
        inks: inkPrices(rates),
      });
      const guide = assemblyMinutes === undefined ? guideTime(workspace) : null;
      const quote = quoteOf(job, rates, {
        count: count ?? 1,
        assemblyMinutes: assemblyMinutes ?? guide?.minutes ?? null,
      });
      if (!pdf) {
        return quoteEntry(quote, assemblyMinutes, guide);
      }
      if (!workspace.offerQuote) {
        throw new DocumentError(
          "This client offers no PDF: only the chat of Promptline does. Give the quote in the chat instead.",
        );
      }
      const locale = language ?? "en";
      const name = design ?? textOf(locale)("window.untitled");
      const file = await workspace.offerQuote(
        quotePage(
          quote,
          {
            design: name,
            date: paperDate(new Date(), locale),
            workshop: workspace.workshop?.(),
          },
          locale,
        ),
        quoteFileName(name, locale),
      );
      return { ...quoteEntry(quote, assemblyMinutes, guide), pdf: file };
    },
  }),
];
