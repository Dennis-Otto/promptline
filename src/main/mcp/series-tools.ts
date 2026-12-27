/**
 * The tools that make several of one design: templates, variants, a series with its texts,
 * and pieces with a name each.
 */

import { z } from "zod";
import { straightLayout } from "../../shared/document/along.ts";
import {
  type Document,
  DocumentError,
  type Text as TextObject,
} from "../../shared/document/model.ts";
import {
  columnHints,
  NAME_COLUMN,
  nameTable,
  type PersonalFit,
  personalRequest,
  planProblems,
  SHRUNK,
  shapesAround,
} from "../../shared/document/personalize.ts";
import { piecesSeriesEdit } from "../../shared/document/pieces.ts";
import { namedOf } from "../../shared/document/refs.ts";
import {
  filled,
  MAX_SERIES,
  placeholders,
  type SeriesRow,
  seriesEdit,
  seriesRows,
} from "../../shared/document/series.ts";
import { orderFileText } from "../../shared/document/table.ts";
import {
  insertTemplateEdit,
  MAX_TEMPLATE_NAME,
  type Template,
  templateFields,
  templateOf,
} from "../../shared/document/templates.ts";
import { type OutlineFont, textOutline } from "../../shared/document/text.ts";
import {
  pickVariantEdit,
  putInVariantEdit,
  startVariantsEdit,
  VARIANTS,
} from "../../shared/document/variants.ts";
import { personalShown } from "../nesting.ts";
import { personalFonts, planOf } from "../personalize.ts";
import type { TemplateLibrary } from "../templates.ts";
import { inlineWork } from "../work/jobs.ts";
import { drawName } from "./name-tools.ts";
import { listedIds } from "./reading.ts";
import {
  fontFor,
  GROUPED,
  idsOf,
  mm,
  nestingOf,
  outlineOf,
  step,
} from "./tool-help.ts";
import {
  type FontSource,
  type Tool,
  tool,
  type Workspace,
} from "./workspace.ts";

/** The library of templates of the workspace; a DocumentError where there is none. */
export function templatesOf(
  workspace: Workspace,
): Pick<TemplateLibrary, "list" | "find" | "save" | "rename" | "remove"> {
  if (!workspace.templates) {
    throw new DocumentError(
      "This client has no library of templates: only Promptline keeps one.",
    );
  }
  return workspace.templates;
}

/** A template of the library by its name, in any case; a DocumentError that names those there are. */
export function templateNamed(
  library: Pick<TemplateLibrary, "list" | "find">,
  name: string,
): Template {
  const template = library.find(name);
  if (!template) {
    const names = library.list().map((each) => each.name);
    throw new DocumentError(
      names.length === 0
        ? "The library has no templates yet; save_template keeps one."
        : `The library has no template ${name}; it has ${names.join(", ")}.`,
    );
  }
  return template;
}

/** The fields of a template as the tools say them, the names within its outlines only where it has any. */
function saidFields(document: Document) {
  const { texts, names, parameters } = templateFields(document);
  return {
    texts,
    ...(names.length > 0
      ? { names: names.map(({ name, value }) => ({ name, value })) }
      : {}),
    parameters,
  };
}

export const SERIES_TOOLS: readonly Tool[] = [
  tool({
    name: "list_templates",
    title: "List my templates",
    description:
      "The user's own templates of the library of Promptline, by their names, each with its fields: the placeholders of its texts, such as Name for {Name}, the names within its outlines with the name that each has now, and its parameters that are numbers, with their values. insert_template puts one into the drawing.",
    input: {},
    readOnly: true,
    run: (workspace) => ({
      templates: templatesOf(workspace)
        .list()
        .map((template) => ({
          name: template.name,
          objects: Object.keys(template.document.objects).length,
          ...saidFields(template.document),
        })),
    }),
  }),
  tool({
    name: "insert_template",
    title: "Insert one of my templates",
    description:
      'Puts a template of the user\'s library into the drawing as one step, such as "take my template Door sign with the name Probe": its texts say the values given where they say {Name} or another field, its parameters take the numbers given, a name within its outline, such as that of a family sign, is drawn anew by the picture model where another is given, as change_name does, and the rest stays as the template has it. Its objects go onto the open layers that make them alike (the same process, kiss or die cut, tool and material ironed on), or onto new ones, as a group named after it (or in its own groups), with their left edge at x and their top edge at y where given, else where they were. A parameter that the drawing has already comes in under a name with a number, such as width_2. Returns the ids of the objects, and the jobs of the names that are drawn, each of which takes its place in the design by itself once it is there.',
    input: {
      name: z.string().min(1).describe("The name of the template"),
      values: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe(
          "The values of its fields by their names: words for the placeholders of the texts, numbers or formulas for the parameters",
        ),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
    },
    readOnly: false,
    run: async (workspace, { name, values, x, y }) => {
      const template = templateNamed(templatesOf(workspace), name);
      const document = workspace.history.document;
      const given = Object.fromEntries(
        Object.entries(values ?? {}).map(([key, value]) => [
          key,
          String(value),
        ]),
      );
      // The fonts of the texts that say other words, for their outlines.
      const kept = {
        ...document,
        fonts: { ...template.document.fonts, ...document.fonts },
      };
      const fonts = new Map<string, OutlineFont>();
      for (const object of Object.values(template.document.objects)) {
        if (
          object.kind === "text" &&
          filled(object.text, given) !== object.text &&
          !fonts.has(object.fontFamily)
        ) {
          fonts.set(
            object.fontFamily,
            await fontFor(workspace, kept, object.fontFamily),
          );
        }
      }
      const made = insertTemplateEdit(
        document,
        template,
        given,
        (object, words) =>
          textOutline(
            fonts.get(object.fontFamily) as OutlineFont,
            words,
            object.fontSize,
            straightLayout(object),
          ),
        { x, y },
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      if (made.names.length > 0 && !workspace.generate) {
        throw new DocumentError(
          "This client makes no pictures: only the chat of Promptline draws another name in a template.",
        );
      }
      step(workspace, made.label, made.operations);
      const names: Record<string, unknown>[] = [];
      for (const each of made.names) {
        names.push(await drawName(workspace, each));
      }
      return {
        ...listedIds("ids", made.ids),
        ...(names.length > 0 ? { names } : {}),
      };
    },
  }),
  tool({
    name: "save_template",
    title: "Save a template",
    description:
      "Keeps objects, named by ids or names, or the whole drawing, as a template of the user's library under a name, in place of one of the same name; texts that say {Name} or another placeholder and the parameters of their formulas become its fields, and so does the name within an outline that mark_name marked. Returns its name and its fields.",
    input: {
      name: z.string().min(1).max(MAX_TEMPLATE_NAME),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects or their groups, else all of them",
        ),
    },
    readOnly: false,
    run: (workspace, { name, ids }) => {
      const document = workspace.history.document;
      const saved = templatesOf(workspace).save(
        name,
        templateOf(document, idsOf(document, ids ?? [])),
      );
      return { name: saved.name, ...saidFields(saved.document) };
    },
  }),
  tool({
    name: "rename_template",
    title: "Rename a template",
    description:
      "Gives a template of the user's library another name, which no other has, or with remove deletes it for good, which undo doesn't bring back: only where the user asked for it. What was put into drawings from it stays as it is.",
    input: {
      template: z.string().min(1).describe("Its name"),
      name: z
        .string()
        .min(1)
        .max(MAX_TEMPLATE_NAME)
        .optional()
        .describe("The new name"),
      remove: z.boolean().optional().describe("Deletes the template"),
    },
    readOnly: false,
    run: (workspace, { template: ref, name, remove }) => {
      const library = templatesOf(workspace);
      const template = templateNamed(library, ref);
      if (remove) {
        library.remove(template.id);
        return { removed: template.name };
      }
      if (name === undefined) {
        throw new DocumentError("Give the new name, or remove: true.");
      }
      return {
        renamed: template.name,
        name: library.rename(template.id, name).name,
      };
    },
  }),
  tool({
    name: "start_variants",
    title: "Start variants side by side",
    description:
      "Starts two or three variants of a design side by side, for the user to choose from, as one step: the objects named, else all of them, become variant A where they are on the artboard, and a copy of them each other variant beside it to the right, its place as far further as the artboard is wide and 20 mm more, its objects named with its letter, such as Frame B. Change each variant with the other tools, by the ids returned; put_in_variant moves objects drawn on the artboard into one. In a drawing without objects, the variants start empty. The user picks one with a click on the canvas, or pick_variant keeps the one they name. Returns the variants, each with the x where its place begins and the ids of its objects.",
    input: {
      count: z.number().int().min(2).max(3).describe("How many variants"),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of the objects of the design or their groups, else all objects",
        ),
    },
    readOnly: false,
    run: (workspace, { count, ids }) => {
      const document = workspace.history.document;
      const made = startVariantsEdit(
        document,
        idsOf(document, ids ?? []),
        count as 2 | 3,
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      return {
        variants: made.variants.map((variant) => ({
          ...variant,
          ...listedIds("ids", variant.ids),
        })),
      };
    },
  }),
  tool({
    name: "put_in_variant",
    title: "Put objects into a variant",
    description:
      "Puts objects into a variant as one step, each moved across by as far as the place of the variant lies from where it is: objects drawn on the artboard into the place of B or C beside it, or from one variant into another. Returns their ids.",
    input: {
      variant: z.enum(VARIANTS),
      ids: z.array(z.string()).min(1).describe(GROUPED),
    },
    readOnly: false,
    run: (workspace, { variant, ids }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const made = putInVariantEdit(document, found, variant);
      step(workspace, made.label, made.operations);
      return listedIds("ids", found);
    },
  }),
  tool({
    name: "pick_variant",
    title: "Take a variant",
    description:
      'Keeps the variant that the user chose, such as "take B", as one step that undo takes back: its objects move onto the artboard and lose their letter, and the objects of the other variants go. Returns the ids kept.',
    input: { variant: z.enum(VARIANTS) },
    readOnly: false,
    run: (workspace, { variant }) => {
      const made = pickVariantEdit(workspace.history.document, variant);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return listedIds("kept", made.ids);
    },
  }),
  tool({
    name: "make_series",
    title: "Make a series of a design",
    description:
      "Makes a series of a design, such as a name plate for each name of a list or each order of a table: the design (the objects named, else all of them) takes the first line, a copy takes each other, and the texts of each say the values of its line where they say {Name} or the name of another column. Lines are one value each, or a table whose first line names the columns, split by tabs, semicolons or commas; file takes them from a file of the chat, such as a CSV of orders. All copies are nested on the artboard, each a group of its own; with onPieces, each line goes onto a piece of its own that the camera of the X1 found on the bed instead, in the order that a reader goes, rows from the top and each from the left: in the middle of the piece, turned with it, made smaller where the piece is smaller, never larger. Returns how many there are, and how many didn't fit; on pieces also the names of the lines that found no piece, how many pieces stay empty, and how many copies were made smaller.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe("Ids or names of the objects of the design, or of its group"),
      lines: z.string().optional().describe("The names, or a table of orders"),
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of the chat with the lines, such as a CSV",
        ),
      onPieces: z
        .boolean()
        .optional()
        .describe(
          "Whether each line goes onto a piece of its own that the camera of the X1 found on the bed, rather than nested on the artboard; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, lines, file, onPieces }) => {
      const document = workspace.history.document;
      const design = idsOf(document, ids ?? Object.keys(document.objects));
      if (file !== undefined && !workspace.attachment) {
        throw new DocumentError("Only the chat of Promptline sends files.");
      }
      const input =
        file === undefined
          ? (lines ?? "")
          : orderFileText(
              (workspace.attachment as (file: string) => Uint8Array)(file),
            );
      const rows = seriesRows(input, placeholders(document, design));
      // The fonts of the texts, for their outlines with the new words.
      const fonts = new Map<string, Awaited<ReturnType<typeof fontFor>>>();
      for (const id of design) {
        const object = document.objects[id];
        if (object?.kind === "text" && !fonts.has(object.fontFamily)) {
          fonts.set(
            object.fontFamily,
            await fontFor(workspace, document, object.fontFamily),
          );
        }
      }
      const words = (object: TextObject, words: string) =>
        outlineOf(
          fonts.get(object.fontFamily) as Awaited<ReturnType<typeof fontFor>>,
          words,
          object.fontSize,
          straightLayout(object),
        );
      if (onPieces) {
        const laid = piecesSeriesEdit(document, design, rows, words);
        step(workspace, laid.label, laid.operations);
        return {
          copies: laid.placed,
          left: laid.unplaced.length,
          unplaced: laid.unplaced,
          empty: laid.empty,
          smaller: laid.smaller,
        };
      }
      const made = seriesEdit(document, design, rows, words);
      step(workspace, made.label, made.operations);
      return { copies: rows.length, left: made.left };
    },
  }),
  tool({
    name: "personalize_design",
    title: "Personalise a design for a list of names",
    description: `Makes the same design once for each name of a list, such as a Christmas bauble with another name on each: use it, rather than copies and booleans by hand, wherever the name is a text of the design. The template (a group, or the objects of the design) takes the first name, a copy each other, each a group named after its name. The name takes the place of the words of the text named by text (the only text of the design, or the one whose words are the name of a column, unless given), in their font and in the middle of where they were: as large as they were, smaller where it is longer, so that it never runs over their width (fit box; width gives a wider room in mm), or over a closed shape of the design (fit shape, in its middle; the smallest shape around the text unless shape names one); fit none keeps their size whatever the length. A text along a curve or bent by a radius stays on it. rows fill several texts, a column each: a text whose words are the name of a column, or that says {Column}, takes it by itself, and columns gives the others; file reads the names, or a table with a first line of columns, from a file of the chat, such as a CSV. The copies are nested by their shapes onto the plates beside the app, which shows each copy and each way as it comes; all of it is one step that undo takes back. With nest false they go in rows at once; with plates false onto the first plate only; with onPieces onto the pieces that the camera of the X1 found on the bed. With preview, nothing changes: it only says what would become of the names. Returns how many names; those that kept less than ${SHRUNK * 100} % of the size, in percent; those with characters that the font lacks, which would draw as empty boxes (tell the user, or take another font); those that didn't fit into their shape and took the width of the words instead; and, once made, each copy with its group, how many no plate took, and how many plates the drawing takes.`,
    input: {
      template: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects of the design, or of its group"),
      text: z
        .string()
        .optional()
        .describe("Id or name of the text of the design that takes the names"),
      names: z
        .array(z.string().min(1))
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe("The names, a copy for each"),
      rows: z
        .array(z.record(z.string(), z.string()))
        .min(1)
        .max(MAX_SERIES)
        .optional()
        .describe(
          'Rows of a table, a copy for each, each with the value of each column, such as {"Name": "Anna", "Datum": "24.12."}',
        ),
      file: z
        .string()
        .optional()
        .describe(
          "The path of a file of the chat with the names, one per line, or a table, such as a CSV",
        ),
      columns: z
        .record(z.string(), z.string())
        .optional()
        .describe(
          "The column of the rows that each text takes, by the id or the name of the text",
        ),
      fit: z
        .enum(["box", "shape", "none"])
        .optional()
        .describe(
          "Into the width of the words (box, unless given), into a closed shape (shape), or at their size (none)",
        ),
      width: mm(
        "The width that the names fit into, that of the words of the text unless given",
      )
        .positive()
        .optional(),
      shape: z
        .string()
        .optional()
        .describe(
          "Id or name of the closed shape that the names fit into with fit shape",
        ),
      margin: mm("The space from the edge of the shape, 2 unless given")
        .nonnegative()
        .optional(),
      nest: z
        .boolean()
        .optional()
        .describe(
          "Whether the copies are nested by their shapes, true unless given; false lays them in rows at once",
        ),
      plates: z
        .boolean()
        .optional()
        .describe(
          "Whether what doesn't fit goes onto further plates, true unless given",
        ),
      onPieces: z
        .boolean()
        .optional()
        .describe(
          "Whether each name goes onto a piece of its own that the camera of the X1 found on the bed, false unless given",
        ),
      preview: z
        .boolean()
        .optional()
        .describe(
          "Whether only to say what would become of the names, false unless given",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      {
        template,
        text,
        names,
        rows,
        file,
        columns,
        fit,
        width,
        shape,
        margin,
        nest,
        plates,
        onPieces,
        preview,
      },
    ) => {
      const document = workspace.history.document;
      const design = idsOf(document, template);
      const objectOf = (ref: string) =>
        namedOf(document, ref, { groups: false }).id;
      const main = text === undefined ? undefined : objectOf(text);
      if (file !== undefined && !workspace.attachment) {
        throw new DocumentError("Only the chat of Promptline sends files.");
      }
      // A plain list fills the first placeholder of the text, else the column Name.
      const column =
        placeholders(document, main ? [main] : design)[0] ?? NAME_COLUMN;
      const table: readonly SeriesRow[] =
        file !== undefined
          ? nameTable(
              orderFileText(
                (workspace.attachment as (file: string) => Uint8Array)(file),
              ),
              columnHints(document, design),
              [NAME_COLUMN, ...placeholders(document, design)],
            ).rows
          : (rows ?? (names ?? []).map((name) => ({ [column]: name })));
      const ask = {
        design,
        text: main,
        rows: table,
        texts: columns
          ? Object.fromEntries(
              Object.entries(columns).map(([ref, each]) => [
                objectOf(ref),
                each,
              ]),
            )
          : undefined,
        fit: (fit === "none"
          ? { kind: "none" }
          : { kind: "box", width }) as PersonalFit,
      };
      let request = personalRequest(document, ask);
      if (fit === "shape") {
        const around =
          shape === undefined
            ? shapesAround(document, request.design, request.text)[0]
            : objectOf(shape);
        if (around === undefined) {
          throw new DocumentError(
            `${document.objects[request.text]?.name} lies in no closed shape of the design: name one with shape, or fit the names into the width of its words.`,
          );
        }
        request = personalRequest(document, {
          ...ask,
          text: request.text,
          fit: { kind: "shape", shape: around, margin },
        });
      }
      const system = workspace.fonts
        ? (family: string) => (workspace.fonts as FontSource).bytes(family)
        : undefined;
      if (preview) {
        return planProblems(
          await planOf(workspace.work ?? inlineWork, document, request, system),
        );
      }
      const outcome = await personalShown(
        nestingOf(workspace),
        workspace.history,
        {
          request,
          fonts: await personalFonts(document, request, system),
          layout: onPieces ? "pieces" : nest === false ? "rows" : "nest",
          limit: plates === false ? 1 : undefined,
        },
        (look) => workspace.progress?.(look),
        (made) => step(workspace, made.label, made.operations),
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The series ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing changed; make it again if the user still wants it.",
        );
      }
      const made = outcome.result;
      return {
        ...planProblems(made.lines),
        copies: made.copies,
        left: made.left,
        plates: made.plates,
        ...(made.unplaced
          ? {
              unplaced: made.unplaced,
              empty: made.empty,
              smaller: made.smaller,
            }
          : {}),
      };
    },
  }),
];
