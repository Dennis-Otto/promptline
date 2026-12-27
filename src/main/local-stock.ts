/**
 * "Was ist noch da?", "Was muss ich nachkaufen?" and "Passt das auf einen Rest?" in the chat,
 * which need no agent: the stock knows what is there, and the app's own nesting which offcut
 * takes the drawing. Plain functions, so that the tests run them without the chat.
 */
import { type Locale, textOf } from "../shared/i18n.ts";
import {
  buyingList,
  inOrder,
  type StockRecord,
  type StockWords,
  stockName,
  stockSize,
} from "../shared/stock/stock-record.ts";
import type { LocalRequest } from "./local-turn.ts";
import { MOST_WORDS, wordsOf } from "./local-words.ts";

/** The words that a request may have round what it asks. */
const ROUND = new Set(
  "ist was noch da im in auf einen einem ein eine das dies dieses diese es alles hier ich habe hab haben wir mein meine meinem zeig zeige mir den dem der die gibt denn bitte mal eigentlich muss müssen sind von davon dafür welcher welches what is s do does i have to in the my a an one it this that on onto of there still left any show me please which for all parts teile alle again".split(
    " ",
  ),
);

/** What names the stock, what names an offcut, and what asks whether something fits. */
const STOCK = new Set(["lager", "bestand", "vorrat", "stock", "inventory"]);
const OFFCUT = new Set(
  "rest reste reststück reststücke verschnitt offcut offcuts remnant remnants leftover leftovers scrap".split(
    " ",
  ),
);
const FITS = new Set(
  "passt passen passender passenden passendes fit fits reicht enough".split(
    " ",
  ),
);
const BUY = new Set(
  "nachkaufen nachbestellen nachzukaufen buy reorder restock".split(" "),
);

/** "Der Rest passt" says that all else is fine, and asks for no offcut. */
const THE_REST = /(?<!\b(?:auf|in|aus|onto|on|into) )\b(?:der|the) rest\b/;

/** What asks for all that is there without naming the stock. */
const THERE =
  /^(?:was (?:ist|hab(?:e)? ich|haben wir) (?:alles )?noch (?:alles )?(?:da|übrig)|what(?:'s| is) (?:still )?(?:left|there)(?: in (?:the )?stock)?)\s*[?.!]*$/iu;

/** The most records that an answer lists. */
const LISTED = 25;

/**
 * What a message asks of the user's stock and nothing more: what is there, what is to be
 * bought again, or whether the drawing fits onto an offcut; null for any other.
 */
export function stockRequestOf(
  prompt: string,
  stock: () => readonly StockRecord[],
  words: () => StockWords,
): LocalRequest | null {
  const said = wordsOf(prompt);
  if (said.length === 0 || said.length > MOST_WORDS) {
    return null;
  }
  const has = (set: ReadonlySet<string>) => said.some((word) => set.has(word));
  const only = (...sets: ReadonlySet<string>[]) =>
    said.every((word) => sets.some((set) => set.has(word)));
  const request = (tool: "list_stock" | "find_offcut", buying = false) => ({
    tool,
    input: {},
    picture: null,
    stock: { records: stock(), words: words(), buying },
  });
  if (
    has(OFFCUT) &&
    has(FITS) &&
    only(ROUND, OFFCUT, FITS) &&
    !THE_REST.test(said.join(" "))
  ) {
    return request("find_offcut");
  }
  if (has(BUY) && only(ROUND, BUY)) {
    return request("list_stock", true);
  }
  return THERE.test(prompt.trim()) || (has(STOCK) && only(ROUND, STOCK))
    ? request("list_stock")
    : null;
}

/** What the chat says of the stock: what is there with what is to be bought again, or which offcuts take the drawing. */
export function stockAnswer(
  locale: Locale,
  { tool, stock }: LocalRequest,
  result: unknown,
): string {
  const text = textOf(locale);
  const { records, words, buying } = stock as NonNullable<
    LocalRequest["stock"]
  >;
  // The unit stays with its number at the end of a line of the chat.
  const line = (record: StockRecord, more: string) =>
    `- ${[stockName(record, words), stockSize(record, words).replace(/ mm$/, "\u00a0mm")].filter(Boolean).join(", ")}: ${more}`;
  if (tool === "find_offcut") {
    return fitAnswer(result, records, line, text);
  }
  if (records.length === 0) {
    return text("chat.localNoStock");
  }
  const buy = buyingList(records, words)
    .split("\n")
    .filter(Boolean)
    .map((each) => `- ${each}`);
  const list = inOrder(records, words);
  return [
    ...(buying
      ? []
      : [
          text("chat.localStock"),
          [
            ...list
              .slice(0, LISTED)
              .map((record) =>
                line(
                  record,
                  [
                    record.kind === "offcut"
                      ? text("stock.kind.offcut")
                      : text("stock.thereCount", { count: record.count }),
                    record.place,
                  ]
                    .filter(Boolean)
                    .join(", "),
                ),
              ),
            ...(list.length > LISTED
              ? [`- ${text("chat.localMore", { count: list.length - LISTED })}`]
              : []),
          ].join("\n"),
        ]),
    ...(buy.length > 0
      ? [text("chat.localBuy"), buy.join("\n")]
      : buying
        ? [text("chat.localEnough")]
        : []),
  ].join("\n\n");
}

/** What the chat says of a search for an offcut: those that take the drawing, or that none does and which sheet there is. */
function fitAnswer(
  result: unknown,
  records: readonly StockRecord[],
  line: (record: StockRecord, more: string) => string,
  text: ReturnType<typeof textOf>,
): string {
  const {
    tried,
    fits,
    sheets = [],
  } = result as {
    tried: number;
    fits: readonly { readonly id: string; readonly turned: boolean }[];
    sheets?: readonly { readonly id: string }[];
  };
  const found = (id: string) =>
    records.find((record) => record.id === id) as StockRecord;
  if (fits.length > 0) {
    return [
      text(fits.length === 1 ? "stock.fitOne" : "stock.fitMany", {
        count: fits.length,
      }),
      fits
        .map(({ id, turned }) => {
          const record = found(id);
          return line(
            record,
            [record.place, turned ? text("stock.turned") : undefined]
              .filter(Boolean)
              .join(", ") || text("stock.kind.offcut"),
          );
        })
        .join("\n"),
      text("chat.localTake"),
    ].join("\n\n");
  }
  return [
    text(
      tried === 0
        ? "stock.fitNoOffcut"
        : tried === 1
          ? "stock.fitNotOne"
          : "stock.fitNone",
      { of: tried },
    ),
    ...(sheets.length > 0
      ? [
          text("stock.fitSheet"),
          sheets
            .slice(0, 3)
            .map(({ id }) => {
              const record = found(id);
              return line(
                record,
                text("stock.thereCount", { count: record.count }),
              );
            })
            .join("\n"),
        ]
      : [text("stock.fitNoSheet")]),
  ].join("\n\n");
}
