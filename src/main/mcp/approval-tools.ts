/**
 * The sheet that a customer approves before a product is made: its pictures, drawn by
 * the window, what the drawing says of it, and what the user adds, on one page
 * (src/shared/approval-page.ts), as a PDF or a picture for a messenger. The tool and the
 * sheet of the window make it by the same functions.
 */
import { z } from "zod";
import {
  type Approval,
  type ApprovalPrice,
  approvalFileName,
  approvalPage,
  MOST_PICTURES,
} from "../../shared/approval-page.ts";
import { MAX_VIEW_TITLE } from "../../shared/chat-log.ts";
import { leanDocument } from "../../shared/document/check.ts";
import { fromTheFront } from "../../shared/document/from-behind.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import { inkPrices, MAX_QUANTITY } from "../../shared/document/price.ts";
import { quoteOf, toCents } from "../../shared/document/quote.ts";
import { type Locale, textOf } from "../../shared/i18n.ts";
import { paperDate } from "../../shared/paper.ts";
import { approvalFacts } from "../../shared/product/approval.ts";
import type { Goods } from "../../shared/product/goods.ts";
import { furtherViews } from "../../shared/product/goods-scene.ts";
import {
  type Drawings,
  drawingsFor,
  eachGoods,
  quotedText,
} from "../../shared/product/pieces.ts";
import { needText } from "../../shared/quote-page.ts";
import { DEFAULT_SETTINGS } from "../../shared/settings.ts";
import { PRODUCT_BACKGROUNDS } from "../../shared/solid/product.ts";
import { PAPER_FORMATS, type PaperFormat } from "../paper-print.ts";
import { inlineWork } from "../work/jobs.ts";
import { libraryOf } from "./material-help.ts";
import { guideTime } from "./price-tools.ts";
import {
  GOODS_INPUT,
  goodsInput,
  productShot,
  type ShotArgs,
  shotGoods,
} from "./product-shot.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The input of make_approval_sheet, which the sheet of the window takes as well. */
export const APPROVAL_INPUT = {
  title: z
    .string()
    .max(MAX_VIEW_TITLE)
    .optional()
    .describe(
      "What the customer ordered, in their language, such as Mug with a name; the file takes it as its name. The kind of the product unless given",
    ),
  language: z
    .enum(["en", "de"])
    .optional()
    .describe(
      "The language of the page, that of the customer; English unless given",
    ),
  customer: z
    .string()
    .max(100)
    .optional()
    .describe("Whom the page is for, only where the user said it"),
  quantity: z
    .number()
    .int()
    .min(1)
    .max(MAX_QUANTITY)
    .optional()
    .describe("How many are made, 1 unless given"),
  texts: z
    .array(z.string().min(1).max(500))
    .max(300)
    .optional()
    .describe(
      "Words and names to check that no text of the drawing says, letter by letter, such as those in a picture that you looked at; the texts, the marked names and the codes of the drawing stand on the page by themselves",
    ),
  price: z
    .union([z.literal("quote"), z.number().min(0).max(10_000_000)])
    .optional()
    .describe(
      "Only where the user wants a price on the page: quote for that of quote_price with the VAT, for as many times the drawing as give the quantity, or the price of the whole order as the user says it, in the currency of the settings",
    ),
  due: z
    .string()
    .max(60)
    .optional()
    .describe(
      "The day that it is ready by, only where the user said it: a date such as 2027-01-15, or their words",
    ),
  note: z
    .string()
    .max(600)
    .optional()
    .describe("A note of the user to the customer, only where they gave one"),
  background: z
    .enum(PRODUCT_BACKGROUNDS)
    .optional()
    .describe("What lies behind the product, as render_product takes it"),
  turn: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe(
      "From where the first picture looks, as render_product takes it; from the best side unless given",
    ),
  ...GOODS_INPUT,
};

/** What make_approval_sheet and the sheet of the window ask for. */
export type ApprovalArgs = z.infer<z.ZodObject<typeof APPROVAL_INPUT>>;

/** The pixels of the first picture of a sheet, which prints sharp, and of the smaller ones beside it. */
const FIRST_PIXELS = 1400;
const MORE_PIXELS = 900;

/** The pictures of a sheet as data URLs, what they show, and each of the products that the drawing gives and the sheet is for. */
interface Pictures {
  readonly goods: Goods;
  readonly count: number;
  readonly all: readonly Goods[];
  readonly pictures: readonly string[];
}

/**
 * The pictures of the sheets of a document, by what they show: a word more in the note
 * draws none of them anew. The document of the next step is another one.
 */
const drawn = new WeakMap<Document, Map<string, Promise<Pictures>>>();

/** Draws the pictures of a sheet: the product from its best side, and the sides that it hides. */
async function pictures(
  workspace: Workspace,
  args: ShotArgs,
): Promise<Pictures> {
  const lead = "The sheet to approve waits";
  const seen = fromTheFront(workspace.history.document, args.from_behind);
  const { goods, count, reasons } = shotGoods(workspace, args);
  // What is wrong with them, the first picture says.
  const more =
    reasons.length > 0
      ? []
      : furtherViews(seen, goods, args.turn).slice(0, MOST_PICTURES - 1);
  const first = await productShot(
    workspace,
    {
      ...args,
      // Alone it has the whole width of the page.
      shape: more.length > 0 ? "square" : "landscape",
      pixels: FIRST_PIXELS,
    },
    lead,
  );
  const url = ({ made }: typeof first) =>
    `data:${made.type};base64,${Buffer.from(made.bytes).toString("base64")}`;
  const found = [url(first)];
  for (const view of more) {
    found.push(
      url(
        await productShot(
          workspace,
          { ...args, second: false, ...view, pixels: MORE_PIXELS },
          lead,
        ),
      ),
    );
  }
  const { input } = goodsInput(args);
  const all = eachGoods(seen, input, libraryOf(workspace), { goods, count });
  return { goods, count, all, pictures: found };
}

/** The pictures of a sheet, drawn once for what they show. */
function picturesOnce(workspace: Workspace, args: ShotArgs): Promise<Pictures> {
  const { document } = workspace.history;
  const kept = drawn.get(document) ?? new Map<string, Promise<Pictures>>();
  drawn.set(document, kept);
  const key = JSON.stringify(args);
  const known = kept.get(key);
  if (known) {
    return known;
  }
  const made = pictures(workspace, args);
  kept.set(key, made);
  // What failed is tried again.
  made.catch(() => kept.delete(key));
  return made;
}

/** The price of a sheet, with what the quote still needs where it has none, and what it is for. */
async function priceOf(
  workspace: Workspace,
  { price }: ApprovalArgs,
  drawings: Drawings,
  locale: Locale,
): Promise<{
  readonly price: ApprovalPrice | null;
  readonly needs: readonly string[];
  readonly quoted: Drawings | null;
}> {
  const rates = workspace.quoteRates?.() ?? DEFAULT_SETTINGS;
  if (price === undefined) {
    return { price: null, needs: [], quoted: null };
  }
  if (price !== "quote") {
    return {
      price: { cents: toCents(price), currency: rates.currency, vat: null },
      needs: [],
      quoted: null,
    };
  }
  const { times, pieces } = drawings;
  if (times === null) {
    // A price that may be that of something else goes to no customer.
    return { price: null, needs: [], quoted: drawings };
  }
  const job = await (workspace.work ?? inlineWork).run("quoteJob", {
    document: leanDocument(workspace.history.document),
    library: [...libraryOf(workspace)],
    inks: inkPrices(rates),
  });
  const quote = quoteOf(job, rates, {
    count: times,
    assemblyMinutes: guideTime(workspace)?.minutes ?? null,
  });
  return {
    price: quote.all && {
      cents: quote.all.gross,
      currency: quote.currency,
      vat: quote.vat,
    },
    needs: quote.needs.map((need) => needText(need, quote, locale)),
    quoted: quote.all && !(times === 1 && pieces === 1) ? drawings : null,
  };
}

/** A day as the page says it: a date in its language, else the user's words. */
function dayText(day: string, locale: Locale): string {
  const [, year, month, date] =
    /^(\d{4})-(\d\d)-(\d\d)$/.exec(day.trim()) ?? [];
  const found = new Date(Number(year), Number(month) - 1, Number(date));
  return year && found.getMonth() === Number(month) - 1
    ? paperDate(found, locale)
    : day.trim();
}

/** A sheet to approve, what the quote needs before it gives a price, and what that price is for where a drawing isn't one piece. */
export interface MadeApproval {
  readonly approval: Approval;
  readonly needs: readonly string[];
  readonly quoted: Drawings | null;
}

/** What a sheet to approve says, with its pictures, from the drawing and from what the user adds. */
export async function approvalOf(
  workspace: Workspace,
  args: ApprovalArgs,
  now: Date = new Date(),
): Promise<MadeApproval> {
  const locale = args.language ?? "en";
  // The texts in the order in which the customer reads them.
  const document = fromTheFront(workspace.history.document, args.from_behind);
  const {
    title = "",
    language: _language,
    customer = "",
    quantity = 1,
    texts = [],
    price: _price,
    due = "",
    note = "",
    ...shown
  } = args;
  const made = await picturesOnce(workspace, shown);
  const { goods, all, pictures: found } = made;
  const facts = approvalFacts(
    document,
    goods,
    libraryOf(workspace),
    locale,
    all,
  );
  const { price, needs, quoted } = await priceOf(
    workspace,
    args,
    drawingsFor(document, made, args.piece !== undefined, quantity),
    locale,
  );
  const said = new Set(facts.texts.map(({ text }) => text));
  return {
    needs,
    quoted,
    approval: {
      ...facts,
      texts: [
        ...facts.texts,
        ...[...new Set(texts.map((text) => text.trim()))]
          .filter((text) => text !== "" && !said.has(text))
          .map((text) => ({ text, times: 1, code: false })),
      ],
      title: title.trim() || facts.product,
      customer: customer.trim(),
      quantity,
      price,
      date: paperDate(now, locale),
      due: dayText(due, locale),
      note: note.trim(),
      workshop: workspace.workshop?.() ?? { name: "", logo: "" },
      pictures: found,
    },
  };
}

/** The endings of the files of a sheet. */
export const ENDINGS = { pdf: "pdf", png: "png", jpeg: "jpg" } as const;

/** A sheet to approve as a file of a format, by the printer of the client. */
export function approvalBytes(
  workspace: Workspace,
  { approval }: MadeApproval,
  format: PaperFormat,
  locale: Locale,
): Promise<Uint8Array> {
  return (workspace.printPaper as NonNullable<Workspace["printPaper"]>)(
    approvalPage(approval, locale),
    format,
  );
}

export const APPROVAL_TOOLS: readonly Tool[] = [
  tool({
    name: "make_approval_sheet",
    title: "Make the sheet to approve",
    description:
      "Makes the page that the user sends a customer before the product is made, for them to check and approve: Preview to approve, in German Vorschau zur Freigabe. One page on A4 with the product pictures of render_product (the product from its best side, and the sides that it hides), what it is, every text, marked name and code of the drawing spelled out in plain letters to check, those of its back and of all pieces too where the drawing holds several and piece chooses none, the size, the material, how it is made in plain words, the quantity, room for changes, and a line for the approval with date and signature, with the hint that laser and print can differ slightly from the picture; the name and the logo of the workshop where the settings hold them. Use it when the user wants a preview for the customer, an approval, a proof or a Freigabe. Give a price, a day, a customer or a note only where the user said so, never made up. Where a name is part of a picture, look at the picture and give its words in texts, exactly as they stand there. It refuses while a text still holds a placeholder such as {Name}: fill it, or make the series, first. The chat offers each file on a card with Download: a PDF to print and sign, or a PNG or JPEG of the same page for a messenger; Promptline sends it to no one. Returns a picture of the page for you to look at, and what it says; tell the user which names they should look over.",
    input: {
      ...APPROVAL_INPUT,
      formats: z
        .array(z.enum(PAPER_FORMATS))
        .min(1)
        .max(3)
        .optional()
        .describe(
          "The files: pdf (unless given), png or jpeg, such as jpeg for a messenger",
        ),
    },
    readOnly: true,
    run: async (workspace, { formats, ...args }) => {
      const { offerFile, printPaper } = workspace;
      if (!offerFile || !printPaper) {
        throw new DocumentError(
          "This client makes no pages: only the chat of Promptline does.",
        );
      }
      const locale = args.language ?? "en";
      const made = await approvalOf(workspace, args);
      const { approval, needs, quoted } = made;
      if (approval.open.length > 0) {
        throw new DocumentError(
          `The texts of the drawing still hold ${approval.open.map((name) => `{${name}}`).join(", ")} in place of what the customer checks: write the name into the text with update_object, or make the copies with make_series, before the sheet.`,
        );
      }
      if (needs.length > 0) {
        throw new DocumentError(
          `The quote gives no price yet, as it needs ${needs.join("; ")}: ask the user for it, give the price that they say, or leave the price out.`,
        );
      }
      if (quoted?.times === null) {
        throw new DocumentError(
          "The quote is for the whole drawing, and whether the quantity means pieces of it or the drawing as often isn't clear, so its price may be a wrong one: ask the user, take quote_price for as many times the drawing as the order needs, and give the price as a number, or leave it out.",
        );
      }
      const look = await approvalBytes(workspace, made, "jpeg", locale);
      const files: { readonly file: string; readonly name: string }[] = [];
      for (const format of new Set(formats ?? ["pdf" as const])) {
        const name = approvalFileName(approval.title, ENDINGS[format], locale);
        files.push({
          name,
          file: await offerFile(
            format === "jpeg"
              ? look
              : await approvalBytes(workspace, made, format, locale),
            name,
          ),
        });
      }
      const {
        pictures: _pictures,
        workshop: { name: workshop },
        note: toCustomer,
        ...says
      } = approval;
      return {
        image: workspace.preview?.(look) ?? look,
        type: "image/jpeg",
        files: files.map(({ file }) => file),
        text: JSON.stringify({
          ...says,
          toCustomer,
          workshop,
          files,
          ...(quoted ? { priceFor: quotedText(quoted, textOf("en")) } : {}),
          note: "The chat shows each file on a card with Download: tell the user that it is there, and which names the customer should check. Look at the page here: every text of the product has to stand in it.",
        }),
      };
    },
  }),
];
