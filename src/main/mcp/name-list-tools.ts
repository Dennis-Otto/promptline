/**
 * The tools of a list of names for a design with a marked name: each name drawn into the
 * design by the picture model, one after the other in the background; all of them shown
 * to check their letters; and the finished pieces laid onto the plates.
 */
import { z } from "zod";
import { letteringText } from "../../shared/document/lettering.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { MAX_SERIES } from "../../shared/document/series.ts";
import { orderFileText } from "../../shared/document/table.ts";
import {
  NAME_DRAFTS,
  type NameAsk,
  type NameLook,
  type NameSource,
  type NameTile,
  nameTakes,
} from "../../shared/name-look.ts";
import { NAMES_ON_SHEET, namesSheet } from "../../shared/names-sheet.ts";
import { laidNames, type NameLists } from "../name-lists.ts";
import { templateNamed, templatesOf } from "./series-tools.ts";
import { idsOf, nestingOf, step } from "./tool-help.ts";
import {
  type FontSource,
  type Tool,
  type ToolImage,
  tool,
  type Workspace,
} from "./workspace.ts";

/** From how many new names on the agent asks the user before it draws them. */
export const ASK_FROM = 10;

/** The most pictures that show names at once. */
const MAX_SHEETS = 4;

/** The design of a list as each of these tools names it. */
const DESIGN = {
  ids: z
    .array(z.string())
    .optional()
    .describe(
      "Ids or names of the objects of the design, or of its group; the only design of the drawing with a marked name unless given",
    ),
  template: z
    .string()
    .optional()
    .describe(
      "A template of the user's library with a name in its outline, by its name, instead of a design of the drawing",
    ),
  values: z
    .record(z.string(), z.string())
    .optional()
    .describe(
      "What the other fields of the template say in every piece, by their names",
    ),
} as const;

interface DesignInput {
  readonly ids?: readonly string[] | undefined;
  readonly template?: string | undefined;
  readonly values?: Readonly<Record<string, string>> | undefined;
}

/** The lists of names of the workspace; a DocumentError where there are none. */
function listsOf({ nameLists }: Workspace): NameLists {
  if (!nameLists) {
    throw new DocumentError(
      "This client draws no names: only Promptline itself does, with the picture model that the user chose under the chat.",
    );
  }
  return nameLists;
}

/** The design of a list that a call names. */
function sourceOf(
  workspace: Workspace,
  { ids, template, values }: DesignInput,
): NameSource {
  if (template !== undefined) {
    return {
      template: templateNamed(templatesOf(workspace), template).id,
      ...(values ? { values } : {}),
    };
  }
  const document = workspace.history.document;
  return { ids: ids && ids.length > 0 ? idsOf(document, [...ids]) : [] };
}

/** The rows of a list that a call gives; undefined for those that the design kept. */
function rowsOf(
  workspace: Workspace,
  {
    names,
    list,
    file,
  }: {
    readonly names?: readonly string[] | undefined;
    readonly list?: string | undefined;
    readonly file?: string | undefined;
  },
): string | undefined {
  if ([names, list, file].filter((each) => each !== undefined).length > 1) {
    throw new DocumentError("Give names, list or file, one of them.");
  }
  if (file !== undefined) {
    if (!workspace.attachment) {
      throw new DocumentError("Only the chat of Promptline sends files.");
    }
    return orderFileText(workspace.attachment(file));
  }
  // A heading, so that a name with a comma or a number in it stays one.
  return names
    ? ["Name", ...names.map((name) => name.replaceAll("\n", " "))].join("\n")
    : list;
}

/** How a list stands, as the tools answer it. */
function said(workspace: Workspace, look: NameLook) {
  const { plan, tiles, run, skipped, tooMany, stopped } = look;
  return {
    design: look.base,
    pieces: plan.pieces,
    names: tiles.map(({ text, count, state, out, pieces, why }) => ({
      name: text,
      count,
      state: out ? "left out" : state,
      ...(pieces === undefined ? {} : { pieces }),
      ...(why === undefined ? {} : { why }),
    })),
    ...(plan.fresh.length > 0
      ? { toDraw: nameTakes(plan, workspace.pictureModel?.() ?? "chatgpt") }
      : {}),
    ...(look.fields.length > 0 ? { fields: look.fields } : {}),
    ...(skipped.length > 0 ? { skipped } : {}),
    ...(tooMany ? { tooMany: `more than ${MAX_SERIES} pieces` } : {}),
    ...(run ? { job: run.job } : {}),
    ...(stopped ? { stopped: stopped.why } : {}),
  };
}

/** Pictures of names as they are drawn into the design, as many as fit on each, for the agent to read. */
async function shownNames(
  workspace: Workspace,
  tiles: readonly NameTile[],
): Promise<{ images: Uint8Array[]; order: string[][] }> {
  const { picture } = workspace;
  const drawn = tiles.filter((tile) => tile.d !== undefined);
  const images: Uint8Array[] = [];
  const order: string[][] = [];
  for (
    let from = 0;
    picture && from < drawn.length && images.length < MAX_SHEETS;
    from += NAMES_ON_SHEET
  ) {
    const shown = drawn.slice(from, from + NAMES_ON_SHEET);
    const { document, dpi } = namesSheet(
      shown.map((tile) => ({ name: tile.text, d: tile.d as string })),
    );
    const image = await picture(document, dpi, false);
    if (!(image instanceof Uint8Array)) {
      break;
    }
    images.push(image);
    order.push(shown.map((tile) => tile.text));
  }
  return { images, order };
}

export const NAME_LIST_TOOLS: readonly Tool[] = [
  tool({
    name: "draw_names",
    title: "Draw a list of names into a design",
    description: `Draws each name of a list into the same design in the place of the name that mark_name marked, in the same hand, as change_name does for one: for a dozen cake toppers, baubles or signs that differ in their names. Use it, not change_name again and again and not personalize_design, wherever the name is part of the outline of the design, whatever the user calls it ("make this for Anna, Ben and Clara", "take my template Cake topper for these names"). The design is one of the drawing, or a template of the user's library with template. names is a name for each piece; list takes them as text, one per line, or as a table whose first line names the columns, with a column Quantity for how many and further columns for the texts of the design that say {Column}; file reads such a list from a file of the chat, such as a CSV of orders. It takes the place of the list that the design had, and a name left out of that one is in it again; without any of them, the list that it has goes on where it stopped, such as at a limit of the plan. Each name is drawn once, whatever its quantity, and a name drawn before costs nothing. It takes about a minute a name, one after the other in the background: it answers at once with the job, so end your turn; the chat shows how far it is and says when they are there, and the user can work on. With preview, nothing is drawn: it says how many names are new, how many pictures they take, about how long and, where a key pays for them, what they cost. Preview first and ask the user where more than ${ASK_FROM} names are new. again draws names of the list once more, such as a misspelled one, and keeps their drafts. cancel_pictures with the job stops it; what is drawn stays. The sheet Names from a List… of the window shows the user the same list. Then review_names, and lay_out_names once the user is content.`,
    input: {
      ...DESIGN,
      names: z
        .array(z.string().min(1))
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe("The names, one for each piece, spelled as they are written"),
      list: z
        .string()
        .optional()
        .describe(
          "The names one per line, or a table of orders whose first line names its columns",
        ),
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of the chat with the names, such as a CSV",
        ),
      each: z
        .number()
        .int()
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe("How many pieces of each row, 1 unless given"),
      drafts: z
        .number()
        .int()
        .min(1)
        .max(NAME_DRAFTS)
        .optional()
        .describe(
          `How many pictures of each name, the best of which is taken, ${NAME_DRAFTS} unless given`,
        ),
      again: z
        .array(z.string())
        .optional()
        .describe("Names of the list to draw once more"),
      preview: z
        .boolean()
        .optional()
        .describe("Whether only to say what it takes, false unless given"),
    },
    readOnly: false,
    run: (workspace, input) => {
      const lists = listsOf(workspace);
      const ask: NameAsk = {
        source: sourceOf(workspace, input),
        rows: rowsOf(workspace, input),
        each: input.each,
        drafts: input.drafts ?? NAME_DRAFTS,
      };
      return said(
        workspace,
        input.preview
          ? lists.look(ask)
          : lists.draw(ask, input.again?.map(letteringText)),
      );
    },
  }),
  tool({
    name: "review_names",
    title: "Look at the names drawn into a design",
    description:
      "Shows how a list of draw_names stands and the names as they are drawn, side by side in pictures, in the order that shown gives, each picture read by rows from its top left. Read each letter by letter against its name: the picture model can misspell, and say to the user which look wrong. state look means that the design falls into more pieces with that name, as a part of it has no hold. next takes the next draft of names, out leaves names out of the pieces, in takes them in again, and draw_names with again draws them once more. show names those to look at, all of them unless given. Returns the names with how each stands.",
    input: {
      ...DESIGN,
      show: z
        .array(z.string())
        .optional()
        .describe("The names to show, all that are drawn unless given"),
      next: z
        .array(z.string())
        .optional()
        .describe("Names that take their next draft"),
      out: z.array(z.string()).optional().describe("Names to leave out"),
      in: z.array(z.string()).optional().describe("Names to take in again"),
    },
    readOnly: false,
    run: async (workspace, input): Promise<ToolImage | object> => {
      const lists = listsOf(workspace);
      const ask: NameAsk = {
        source: sourceOf(workspace, input),
        drafts: NAME_DRAFTS,
      };
      let look = lists.look(ask);
      const changes = (["next", "out", "in"] as const).flatMap((act) =>
        (input[act] ?? []).map((name) => ({ act, name: letteringText(name) })),
      );
      const show = input.show?.map(letteringText);
      for (const { name } of [
        ...changes,
        ...(show ?? []).map((each) => ({ name: each })),
      ]) {
        if (!look.tiles.some((tile) => tile.text === name)) {
          throw new DocumentError(
            `The list has no name ${name}; it has ${look.tiles.map((tile) => tile.text).join(", ") || "none"}.`,
          );
        }
      }
      for (const { act, name } of changes) {
        look = lists.change(ask, name, act);
      }
      const { images, order } = await shownNames(
        workspace,
        show
          ? look.tiles.filter((tile) => show.includes(tile.text))
          : look.tiles.filter((tile) => !tile.out),
      );
      const answer = said(workspace, look);
      const [image, ...more] = images;
      return image
        ? {
            image,
            more: more.map((each) => ({ image: each })),
            text: JSON.stringify({ ...answer, shown: order }),
          }
        : answer;
    },
  }),
  tool({
    name: "lay_out_names",
    title: "Lay the pieces of a list of names onto the plates",
    description:
      "Makes the pieces of a list that draw_names drew: the design once for each row, as often as its quantity asks, each with its name in its outline and the texts of the design filled by the same row, named after the name, and nests them onto as many plates as they take, beside the app, which shows each as it comes. All of it is one step that undo takes back. The design of the drawing takes the first of them; a template comes into the drawing with them. Names that aren't drawn yet or are left out stay out. Only once the user has looked at the names. Returns the pieces with their names, how many no plate took, how many plates the drawing takes, the names that are missing, and in leftOut those that the user left out: say both.",
    input: DESIGN,
    readOnly: false,
    run: async (workspace, input) => {
      const { fonts } = workspace;
      const laid = await laidNames(
        listsOf(workspace),
        { source: sourceOf(workspace, input), drafts: NAME_DRAFTS },
        {
          nesting: nestingOf(workspace),
          history: workspace.history,
          system: fonts && ((family) => (fonts as FontSource).bytes(family)),
          show: (look) => workspace.progress?.(look),
          commit: (label, operations) => step(workspace, label, operations),
        },
      );
      if (!laid) {
        throw new DocumentError(
          "The nesting ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing changed; lay the names out again if the user still wants it.",
        );
      }
      const { missing, out, ...rest } = laid;
      return {
        ...rest,
        ...(missing.length > 0 ? { missing } : {}),
        ...(out.length > 0 ? { leftOut: out } : {}),
      };
    },
  }),
];
