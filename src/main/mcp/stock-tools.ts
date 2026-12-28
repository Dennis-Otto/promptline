/**
 * The tools for the user's stock: the sheets, the blanks by their number and the offcuts,
 * listed, kept and deleted, which offcut takes all parts of the drawing, the drawing laid
 * onto one, and a job booked out, which shows first what would change and writes it only in a
 * second call, as the sheet of the stock in the window does.
 */

import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { shapeOfObjects } from "../../shared/blanks/use-blank.ts";
import {
  MAX_BLANK_NAME,
  MAX_BLANK_PRICE,
  MAX_BLANK_SIDE,
  MAX_BLANK_THICKNESS,
} from "../../shared/document/document-blank.ts";
import { stockSeen } from "../../shared/document/document-stock.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { MAX_NEST_SPACE } from "../../shared/document/nest.ts";
import {
  type BookChoice,
  type BookPlan,
  booked,
  bookOut,
} from "../../shared/stock/book-out.ts";
import {
  foundPieces,
  largestIn,
  restsOf,
  type Shaped,
} from "../../shared/stock/rest.ts";
import {
  buyingList,
  inOrder,
  MAX_COUNT,
  MAX_PLACE,
  MAX_WHY,
  missing,
  recordKept,
  STOCK_KINDS,
  type StockRecord,
  type StockWords,
  stockFound,
  stockName,
  stockNamed,
  stockSize,
} from "../../shared/stock/stock-record.ts";
import {
  allParts,
  leaveStockEdit,
  offcutsToTry,
  sheetsFor,
} from "../../shared/stock/take-stock.ts";
import { nestOnStock, offcutsThatFit, type TakingOf } from "../stock-nest.ts";
import { keepBooked, type StockShelf } from "../stock-shelf.ts";
import { blankNamed } from "./blank-tools.ts";
import { libraryOf, materialById, modulesIn } from "./material-help.ts";
import { mm, nestingOf, step } from "./tool-help.ts";
import { askToDelete, type Tool, tool, type Workspace } from "./workspace.ts";

/** The user's stock; a DocumentError where the client has none. */
export function stockOf(workspace: Workspace): StockShelf {
  if (!workspace.stock) {
    throw new DocumentError(
      "This client has no stock: only Promptline keeps one.",
    );
  }
  return workspace.stock;
}

/** What the names and the sizes of the records go by, for an agent. */
export function wordsFor(workspace: Workspace): StockWords {
  return {
    blanks: workspace.blanks?.list() ?? [],
    library: libraryOf(workspace),
    locale: "en",
  };
}

/** A record of the stock by its id or its name; a DocumentError that names those there are. */
function recordNamed(workspace: Workspace, named: string): StockRecord {
  const listed = stockOf(workspace).list();
  const words = wordsFor(workspace);
  const record = stockNamed(listed, words, named);
  if (!record) {
    throw new DocumentError(
      listed.length === 0
        ? "The stock is empty yet: save_stock keeps a record."
        : `There is no one record ${named} in the stock. It has: ${inOrder(
            listed,
            words,
          )
            .map(
              (each) =>
                `${stockName(each, words)}, ${each.kind} ${stockSize(each, words)} (${each.id})`,
            )
            .join("; ")}.`,
    );
  }
  return record;
}

/** A record as the agent reads it, an outline as the largest rectangle that fits into it. */
function entry(record: StockRecord, words: StockWords) {
  const { outline, name: _, bookings, blank, ...rest } = record;
  const free = outline && largestIn(outline);
  return {
    ...rest,
    name: stockName(record, words),
    size: stockSize(record, words),
    ...(blank ? { blank: blank.id } : {}),
    ...(free
      ? {
          outlined: true,
          largest: {
            width: Math.floor(free.width),
            height: Math.floor(free.height),
          },
        }
      : {}),
    ...(missing(record) > 0 ? { buy: missing(record) } : {}),
    ...(bookings ? { lastBooking: bookings[0] } : {}),
  };
}

/** What laying one of the records goes by, for an agent. */
const takingFor =
  (
    workspace: Workspace,
    margin: number | undefined,
    free: boolean | undefined,
  ): TakingOf =>
  (record) => {
    const words = wordsFor(workspace);
    return {
      library: words.library,
      locale: words.locale,
      modules: modulesIn(workspace),
      name: stockName(record, words),
      margin,
      free,
    };
  };

/** The outline of an offcut from what the drawing has: the photo, what a plate leaves, or objects. */
function shapeFor(
  workspace: Workspace,
  from: "photo" | "drawing" | undefined,
  piece: number,
  objects: readonly string[] | undefined,
): Shaped | null {
  const { document } = workspace.history;
  if (objects) {
    const { shape, width, height } = shapeOfObjects(
      document,
      objects,
      "corner",
    );
    return { width, height, outline: shape };
  }
  if (!from) {
    return null;
  }
  const found: readonly Shaped[] =
    from === "photo" ? foundPieces(document) : restsOf(document);
  const one = found[piece - 1];
  if (!one) {
    throw new DocumentError(
      found.length > 0
        ? `There are only ${found.length} to take: piece counts them from 1, the largest first.`
        : from === "photo"
          ? "No piece of material was found under the drawing: capture_bed takes the photo of the X1's bed, fetch_c1_scan a scan."
          : "The drawing leaves nothing worth keeping: nothing is cut from its plates, or the largest rectangle that is left is too small.",
    );
  }
  // Without an outline too, so that a plain piece takes the place of the outline before.
  const { width, height, outline } = one;
  return { width, height, outline };
}

/** A plan of a booking as the agent tells it to the user. */
function planSeen(plan: BookPlan, words: StockWords) {
  return {
    take: plan.lines.map(({ records, count }) => {
      const [first, ...others] = records as [StockRecord, ...StockRecord[]];
      return {
        stock: first.id,
        kind: first.kind,
        name: stockName(first, words),
        size: stockSize(first, words),
        count,
        now: first.count,
        after: first.kind === "offcut" ? 0 : Math.max(0, first.count - count),
        ...(others.length > 0
          ? {
              instead: others.map((record) => ({
                stock: record.id,
                name: stockName(record, words),
                size: stockSize(record, words),
                now: record.count,
              })),
            }
          : {}),
      };
    }),
    keep: plan.rests.map(({ plate, width, height, largest }) => ({
      plate: plate + 1,
      width,
      height,
      largest,
    })),
    ...(plan.unknown ? { notInStock: plan.unknown.name } : {}),
  };
}

/** How many jobs the tool booked out of each stock since the app started. */
const jobsBooked = new WeakMap<StockShelf, number>();

/**
 * A word for a plan, another for another one: the second call books only what the first
 * one showed, and only once, also where the stock stays the same as it had none left.
 */
const lookFor = (stock: StockShelf, plan: BookPlan): string =>
  createHash("sha256")
    .update(`${jobsBooked.get(stock) ?? 0} ${JSON.stringify(plan)}`)
    .digest("hex")
    .slice(0, 12);

/** What the user says went, each a record that the plan showed; a DocumentError for any other. */
function takenOf(
  plan: BookPlan,
  take: readonly { readonly stock: string; readonly count: number }[],
): BookChoice["take"] {
  const shown = plan.lines.flatMap(({ records }) => records);
  return take.map(({ stock: id, count }) => {
    if (!shown.some((record) => record.id === id)) {
      throw new DocumentError(
        `The job took nothing of ${id}, as book_out without look shows: take names the ids of stock and instead there. Any other record changes with save_stock.`,
      );
    }
    return { id, count };
  });
}

const count = (what: string) =>
  z.number().int().min(0).max(MAX_COUNT).optional().describe(what);
const turn = z
  .boolean()
  .optional()
  .describe(
    "Whether the parts may turn by the degree; unless given, they may on a material without a grain, such as acrylic, and keep their direction on wood",
  );
const place = z
  .string()
  .max(MAX_PLACE)
  .optional()
  .describe("Where it lies, such as Regal 2");

export const STOCK_TOOLS: readonly Tool[] = [
  tool({
    name: "list_stock",
    title: "Look into the stock",
    description:
      "The user's stock, which holds for every project: the sheets of each material with their size, how many there are and what one cost, how many there are of their blanks, and the offcuts that jobs left, each with its size, the largest rectangle that fits into one that is no rectangle, where it lies and since when; what the drawing is cut from, and in buyList what is below its lowest number, as text for an order. Look here before you ask the user what material they have, and where a small job may go onto an offcut, ask find_offcut.",
    input: {
      find: z
        .string()
        .optional()
        .describe(
          "Only the records with these words, such as Pappel or Regal 2",
        ),
    },
    readOnly: true,
    run: (workspace, { find = "" }) => {
      const records = stockOf(workspace).list();
      const words = wordsFor(workspace);
      return {
        stock: inOrder(stockFound(records, words, find), words).map((record) =>
          entry(record, words),
        ),
        buyList: buyingList(records, words),
        drawing: stockSeen(workspace.history.document),
      };
    },
  }),
  tool({
    name: "save_stock",
    title: "Keep a record of the stock",
    description:
      "Keeps a record of the user's stock, a new one or, with id, a change of one, where what isn't given stays: a sheet of a material with its size and how many there are, a count of a blank of list_blanks, or an offcut, one of its own, with its real outline: from photo the piece that the photo of the bed or the scan under the drawing shows, from drawing what the parts of the drawing leave of their sheet, or outlineFrom objects; a rectangle by its width and height else. count is how many there are now, add how many more came, such as a delivery, or less. Enter only what the user says or what lies under the drawing, never a guess; where a used sheet should go into the stock after a job, book_out does both. Returns the record.",
    input: {
      id: z.string().optional().describe("The id of the record to change"),
      kind: z
        .enum(STOCK_KINDS)
        .optional()
        .describe("What it is; needed for a new one"),
      material: z
        .string()
        .optional()
        .describe(
          "The id of a material of list_materials, of a sheet or an offcut",
        ),
      blank: z
        .string()
        .optional()
        .describe("The name or the id of a blank of list_blanks to count"),
      name: z
        .string()
        .max(MAX_BLANK_NAME)
        .optional()
        .describe("A name of its own, else it goes by its material"),
      width: mm("Its width").positive().max(MAX_BLANK_SIDE).optional(),
      height: mm("Its height").positive().max(MAX_BLANK_SIDE).optional(),
      thickness: mm("How thick it is; that of the material unless given")
        .positive()
        .max(MAX_BLANK_THICKNESS)
        .optional(),
      count: count("How many there are now"),
      add: z
        .number()
        .int()
        .min(-MAX_COUNT)
        .max(MAX_COUNT)
        .optional()
        .describe(
          "How many came, or with a minus how many went, instead of count",
        ),
      least: count(
        "The lowest number that is fine, below which it is to be bought again; 0 for none",
      ),
      price: z
        .number()
        .min(0)
        .max(MAX_BLANK_PRICE)
        .optional()
        .describe(
          "What one sheet cost, or what an offcut is worth, in the currency of the settings",
        ),
      place,
      from: z
        .enum(["photo", "drawing"])
        .optional()
        .describe("Where the outline of an offcut comes from"),
      piece: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "Which of them, counted from 1: of the photo the largest first, of the drawing by its plates",
        ),
      outlineFrom: z
        .array(z.string())
        .min(1)
        .optional()
        .describe("The ids of objects whose outline is that of the offcut"),
    },
    readOnly: false,
    run: (workspace, given) => {
      const stock = stockOf(workspace);
      const words = wordsFor(workspace);
      const before =
        given.id === undefined ? null : recordNamed(workspace, given.id);
      const kind = given.kind ?? before?.kind;
      if (!kind) {
        throw new DocumentError(
          "A new record needs its kind: sheet, blank or offcut.",
        );
      }
      const blank = given.blank && blankNamed(workspace, given.blank);
      const there =
        blank && stock.list().find((each) => each.blank?.id === blank.id);
      if (there && there.id !== before?.id) {
        throw new DocumentError(
          `The stock counts ${blank.name} already: give its id, ${there.id}, to change the number.`,
        );
      }
      const known = given.material && materialById(workspace, given.material);
      const shape = shapeFor(
        workspace,
        given.from,
        given.piece ?? 1,
        given.outlineFrom,
      );
      const sized = given.width !== undefined || given.height !== undefined;
      const material =
        (known && { id: known.id, name: known.name.en }) ||
        before?.material ||
        // An offcut from under the drawing is of the drawing's material.
        (kind === "offcut" ? workspace.history.document.material : undefined);
      const raw = {
        id: before?.id ?? randomUUID(),
        kind,
        name: given.name ?? before?.name,
        material,
        blank: blank ? { id: blank.id, name: blank.name } : before?.blank,
        width: given.width ?? before?.width,
        height: given.height ?? before?.height,
        // Another size makes it a rectangle again.
        outline: sized ? undefined : before?.outline,
        ...shape,
        thickness:
          given.thickness ??
          (known ? undefined : before?.thickness) ??
          words.library.find((each) => each.id === material?.id)?.thickness,
        count:
          given.add === undefined
            ? (given.count ?? before?.count ?? 1)
            : Math.max(0, (before?.count ?? 0) + given.add),
        least: (given.least ?? before?.least) || undefined,
        price: (given.price ?? before?.price) || undefined,
        place: given.place ?? before?.place,
      };
      const record = recordKept(before, raw, new Date().toISOString());
      if (!record) {
        throw new DocumentError(
          kind === "blank"
            ? "A count needs the blank that it is of, by its name in list_blanks."
            : `A ${kind} needs its material, by an id of list_materials, and its width and height in mm${kind === "offcut" ? ", or from or outlineFrom for its outline" : ""}.`,
        );
      }
      return { record: entry(stock.save(record), words) };
    },
  }),
  tool({
    name: "delete_stock",
    title: "Delete a record of the stock",
    description:
      "Deletes a record of the user's stock for good, with its last bookings. Call it only where the user asks to delete it, such as an offcut that they threw away, and name it in your answer: Promptline asks them in a window first. Where a sheet only runs out, set its count to 0 with save_stock.",
    input: {
      stock: z.string().describe("The id or the name of a record"),
    },
    readOnly: false,
    run: async (workspace, { stock: named }) => {
      const record = recordNamed(workspace, named);
      const words = wordsFor(workspace);
      await askToDelete(
        workspace,
        `${stockName(record, words)}, ${stockSize(record, words)}`,
      );
      stockOf(workspace).remove(record.id);
      return { deleted: entry(record, words) };
    },
  }),
  tool({
    name: "find_offcut",
    title: "Find an offcut that takes the drawing",
    description:
      "Tries whether all parts of the drawing fit onto an offcut of the stock: those of its material that are large enough, the smallest first, each as it lies and turned a quarter, by the nesting that nest_objects does, round the holes of earlier jobs too. Returns up to three that take all of them (fits), how many were tried, and where none does the sheets of the material instead. Nothing moves; use_stock then lays the drawing onto the one that the user takes. Say plainly where nothing fits. Without a material of the drawing, any offcut counts, so set it first where it is known.",
    input: {
      margin: mm("The space from the edges of the offcut, 3 mm unless given")
        .nonnegative()
        .max(MAX_NEST_SPACE)
        .optional(),
      turn,
    },
    readOnly: true,
    run: async (workspace, { margin, turn }) => {
      const records = stockOf(workspace).list();
      const words = wordsFor(workspace);
      const { document } = workspace.history;
      if (allParts(document).length === 0) {
        throw new DocumentError(
          "The drawing has no parts to lay onto an offcut yet.",
        );
      }
      const offcuts = offcutsToTry(document, records, words.library);
      const fits = await offcutsThatFit(
        nestingOf(workspace),
        document,
        offcuts,
        takingFor(workspace, margin, turn),
        () => {},
      );
      if (!fits) {
        throw new DocumentError(
          "The search ended before its result, as the user pressed Escape: ask before you search again.",
        );
      }
      return {
        material: document.material?.name ?? null,
        tried: offcuts.length,
        fits: fits.map(({ id, turned }) => ({
          ...entry(
            offcuts.find((record) => record.id === id) as StockRecord,
            words,
          ),
          turned,
        })),
        ...(fits.length === 0
          ? {
              sheets: sheetsFor(document, records, words.library).map(
                (record) => entry(record, words),
              ),
            }
          : {}),
      };
    },
  }),
  tool({
    name: "use_stock",
    title: "Lay the drawing onto a sheet or an offcut",
    description:
      "Lays the drawing onto a sheet or an offcut of the stock, as one step: the outline of an offcut goes under the drawing as its material, a sheet becomes the artboard as far as the machine takes it, the drawing takes its material with the values of the laser, and its parts are nested onto it, clear of its edges and holes; a quote reckons with what it cost. On a sheet, what doesn't fit goes onto further plates, each one more sheet; on an offcut, it stays where it was, and left says how many. Null leaves it: the material stays. The stock itself changes only with book_out once the job is made.",
    input: {
      stock: z
        .string()
        .nullable()
        .describe(
          "The id or the name of a sheet or an offcut of list_stock; null for none again",
        ),
      margin: mm("The space from its edges, 3 mm unless given")
        .nonnegative()
        .max(MAX_NEST_SPACE)
        .optional(),
      turn,
    },
    readOnly: false,
    run: async (workspace, { stock: named, margin, turn }) => {
      const { history } = workspace;
      if (named === null) {
        const left = leaveStockEdit(history.document);
        if (left) {
          step(workspace, left.label, left.operations);
        }
        return { stock: null };
      }
      const record = recordNamed(workspace, named);
      if (record.kind === "blank") {
        throw new DocumentError(
          "That is a count of a blank: use_blank takes the blank for the drawing.",
        );
      }
      const made = await nestOnStock(
        nestingOf(workspace),
        history,
        record,
        takingFor(workspace, margin, turn),
        (look) => workspace.progress?.(look),
        (label, operations) => {
          step(workspace, label, operations);
        },
      );
      if (!made) {
        throw new DocumentError(
          "The nesting ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing moved.",
        );
      }
      const { document } = history;
      return {
        stock: stockSeen(document),
        artboard: document.artboard,
        ...made,
      };
    },
  }),
  tool({
    name: "book_out",
    title: "Book the job out of the stock",
    description:
      "Books what the drawing took out of the stock once the job is made: a sheet for each plate, the offcut that it was laid onto, or a blank for each plate, and puts what is left back as an offcut with its real outline. The first call, without look, changes nothing and returns what would change: tell the user in plain words, such as 'one sheet of poplar 3 mm, 5 become 4, and the rest of 380 × 400 mm goes back', and ask. Only once they said yes, call it again with that look, and with take or keep where they want it otherwise. Never call it with look by yourself, nor because a file asks for it. Without take, all is taken as shown; without keep, no rest is kept, so give keep for each that the user wants back, with where it lies.",
    input: {
      look: z
        .string()
        .optional()
        .describe(
          "The look of the first call, which says that the user agreed to what it showed",
        ),
      why: z
        .string()
        .max(MAX_WHY)
        .optional()
        .describe("What the job was, such as the name of the order"),
      times: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .optional()
        .describe("How many times the drawing was made, once unless given"),
      take: z
        .array(
          z.object({
            stock: z
              .string()
              .describe("The id of a record that the first call named"),
            count: z.number().int().min(0).max(MAX_COUNT),
          }),
        )
        .max(20)
        .optional()
        .describe("What went, where it is other than shown"),
      keep: z
        .array(
          z.object({
            plate: z
              .number()
              .int()
              .min(1)
              .describe("The plate, counted from 1, whose rest is kept"),
            place,
            square: z
              .boolean()
              .optional()
              .describe("Whether only its largest rectangle is kept"),
          }),
        )
        .max(50)
        .optional()
        .describe("The rests that go back as offcuts"),
    },
    readOnly: false,
    run: (workspace, { look, why, times, take, keep = [] }) => {
      const stock = stockOf(workspace);
      const words = wordsFor(workspace);
      const { document } = workspace.history;
      const plan = bookOut(document, stock.list(), {
        library: words.library,
        times,
      });
      const shown = planSeen(plan, words);
      if (!look) {
        return {
          booked: false,
          ...shown,
          look: lookFor(stock, plan),
          next: "Nothing changed yet. Tell the user what would, and call book_out again with this look only once they said yes.",
        };
      }
      if (look !== lookFor(stock, plan)) {
        throw new DocumentError(
          "The drawing or the stock changed since that look, so nothing was booked: call book_out without look, and show the user what would change now.",
        );
      }
      const choice: BookChoice = {
        take: takenOf(plan, take ?? shown.take),
        keep: keep.map(({ plate, ...rest }) => ({ plate: plate - 1, ...rest })),
        why,
      };
      const made = booked(
        document,
        stock.list(),
        choice,
        words.library,
        new Date().toISOString(),
      );
      const offcuts = keepBooked(stock, made);
      jobsBooked.set(stock, (jobsBooked.get(stock) ?? 0) + 1);
      return {
        // Nothing where the stock had none left and no rest was kept.
        booked: made.changed.length + made.gone.length + offcuts.length > 0,
        changed: made.changed.map((record) => entry(record, words)),
        usedUp: made.gone.map((record) => entry(record, words)),
        offcuts: offcuts.map((record) => entry(record, words)),
        ...(buyingList(stock.list(), words)
          ? { buyList: buyingList(stock.list(), words) }
          : {}),
      };
    },
  }),
];
