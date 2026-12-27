/**
 * The tools for the user's blanks: what they bought ready to be decorated, such as tumblers,
 * slates or crystals, listed, kept, as from the page of a catalog that they sent, taken for
 * the drawing and deleted, as the sheet My Blanks of the window does.
 */

import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  BLANK_MACHINES,
  type BlankRecord,
  blankArea,
  blankFrom,
  blankSize,
  liesFlat,
  MAX_BLANK_NOTE,
  MAX_BLANK_PHOTO,
  MAX_BLANK_WORDS,
  namedOne,
  takesBlank,
} from "../../shared/blanks/blank-record.ts";
import {
  blankOfDocument,
  leaveBlankEdit,
  shapeOfObjects,
  takeBlankEdit,
} from "../../shared/blanks/use-blank.ts";
import {
  CRYSTAL_RANGES,
  CRYSTAL_SHAPES,
} from "../../shared/document/crystal.ts";
import { CUP_RANGES } from "../../shared/document/cup.ts";
import {
  BLANK_KINDS,
  type BlankKind,
  blankSeen,
  MAX_BLANK_NAME,
  MAX_BLANK_PRICE,
  MAX_BLANK_SIDE,
  MAX_BLANK_THICKNESS,
} from "../../shared/document/document-blank.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { type Bounds, boundsOf } from "../../shared/document/region.ts";
import { webLink } from "../../shared/web-address.ts";
import { libraryOf, materialById, modulesIn } from "./material-help.ts";
import { mm, step } from "./tool-help.ts";
import {
  askToDelete,
  type Blanks,
  type Tool,
  tool,
  type Workspace,
} from "./workspace.ts";

/** The user's shelf of blanks; a DocumentError where the client has none. */
export function blanksOf(workspace: Workspace): Blanks {
  if (!workspace.blanks) {
    throw new DocumentError(
      "This client has no blanks: only Promptline keeps them.",
    );
  }
  return workspace.blanks;
}

/** A blank by its id or its name, case aside; a DocumentError that names those there are. */
export function blankNamed(workspace: Workspace, named: string): BlankRecord {
  const listed = blanksOf(workspace).list();
  const blank = namedOne(listed, named);
  if (!blank) {
    throw new DocumentError(
      listed.length === 0
        ? "The user has no blanks yet: save_blank keeps one."
        : `There is no one blank ${named}. The user's blanks: ${listed.map((each) => `${each.name} (${each.id})`).join(", ")}.`,
    );
  }
  return blank;
}

/** A blank as the agent reads it: its measures by its kind, where it takes print as a box, and no picture. */
function blankEntry(blank: BlankRecord) {
  const { outline, area: _, photo, crystal, cup, ...rest } = blank;
  const area = blankArea(blank);
  return {
    ...rest,
    size: blankSize(blank, "en"),
    ...(cup ? { cup } : {}),
    ...(crystal
      ? { depth: crystal.depth, shape: crystal.shape ?? "block" }
      : {}),
    ...(outline ? { outlined: true } : {}),
    ...(area ? { area: boundsOf(area) as Bounds } : {}),
    ...(photo ? { photo: true } : {}),
  };
}

/** What a blank doesn't say yet and the user could, for the agent to ask for in one go. */
function missingOf(blank: BlankRecord): string[] {
  return [
    ...(blank.price ? [] : ["price: what one costs to buy"]),
    ...(blank.material || blank.kind === "crystal"
      ? []
      : ["material: which of the library it is of, for the laser's values"]),
    ...(blank.margins || blank.area || blank.kind === "crystal"
      ? []
      : ["margins: how far from its edges it takes no print"]),
    ...(liesFlat(blank.kind) && !blank.thickness
      ? ["thickness: which the O1 and the laser focus by"]
      : []),
  ];
}

const side = (what: string) =>
  mm(what).positive().max(MAX_BLANK_SIDE).optional();
const margin = (what: string) => mm(what).min(0).max(MAX_BLANK_SIDE).optional();
const diameter = (what: string) =>
  mm(what).min(CUP_RANGES.diameter[0]).max(CUP_RANGES.diameter[1]).optional();

/** Why the measures of a kind are none, in what the call has to give. */
const NEEDS: Readonly<Record<BlankKind, string>> = {
  cup: `A cup needs top, its diameter at the rim, and height, that of its wall; bottom too where it tapers, all in mm, and handle in degrees where it has one: ${CUP_RANGES.handle[1]} at most.`,
  crystal: `A crystal needs width, height and depth in mm, each ${CRYSTAL_RANGES.side[0]} to ${CRYSTAL_RANGES.side[1]}, as it stands before the user.`,
  flat: `A flat piece needs width and height in mm, 1 to ${MAX_BLANK_SIDE}, or outlineFrom.`,
  light: `A light needs the width and the height of its acrylic in mm, 1 to ${MAX_BLANK_SIDE}, or outlineFrom.`,
  picture: `A picture needs width and height in mm, 1 to ${MAX_BLANK_SIDE}.`,
};

/** A picture of the chat as the small photo of a blank; a DocumentError where it can't be one. */
function photoOf(workspace: Workspace, file: string): string {
  if (!workspace.attachment || !workspace.styleSmall) {
    throw new DocumentError(
      "This client has no pictures of the chat: only Promptline's chat sends them.",
    );
  }
  const small = workspace.styleSmall(workspace.attachment(file));
  const url = small
    ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
    : "";
  if (!small || url.length > MAX_BLANK_PHOTO) {
    throw new DocumentError(
      "The picture can't be made a small photo of the blank: keep the blank without it, and tell the user.",
    );
  }
  return url;
}

export const BLANK_TOOLS: readonly Tool[] = [
  tool({
    name: "list_blanks",
    title: "List the blanks",
    description:
      'The user\'s blanks, which hold for every project: what they bought ready to be decorated, such as tumblers and glasses, crystals, slates and other flat pieces, acrylic lights with a base, and canvases, each with its size, where it takes print (area, in mm on its front), the machines that take it, its material, what one costs, its supplier and number, and a note; and the blank that the drawing lies on. Look here first where the user names one, such as "on my wine glass", and take it with use_blank instead of asking for its measures. Sheets to cut parts from are no blanks.',
    input: {},
    readOnly: true,
    run: (workspace) => ({
      blanks: blanksOf(workspace).list().map(blankEntry),
      drawing: blankSeen(workspace.history.document),
    }),
  }),
  tool({
    name: "use_blank",
    title: "Take a blank",
    description:
      "Lays the drawing onto a blank of the user's, as one step: the artboard becomes its front, or the surface of a cup unrolled, on a machine that takes it, with its material and the values of the laser for it, and where it takes print shows as a dashed line, which check_document checks; a quote reckons with its price. What is drawn stays where it is, so take the blank before you draw, and each further plate of its size (add_plate) is one more of it. Null leaves the blank: the artboard and the material stay. Returns the artboard, and the area to stay within, in mm.",
    input: {
      blank: z
        .string()
        .nullable()
        .describe(
          "The name or the id of a blank of list_blanks; null for none again",
        ),
      machine: z
        .string()
        .optional()
        .describe(
          "The machine to make it on, one of the blank's: unless given, that of the artboard where it takes the blank, else the blank's first",
        ),
    },
    readOnly: false,
    run: (workspace, { blank: named, machine }) => {
      const { history } = workspace;
      if (named === null) {
        const left = leaveBlankEdit(history.document);
        if (left) {
          step(workspace, left.label, left.operations);
        }
        return { blank: null, artboard: history.document.artboard };
      }
      const blank = blankNamed(workspace, named);
      if (machine !== undefined && !blank.machines.includes(machine)) {
        throw new DocumentError(
          `${blank.name} goes on ${blank.machines.join(", ")}, not on ${machine}. Where the user says that it does, add it with save_blank.`,
        );
      }
      const taken = takeBlankEdit(history.document, blank, {
        library: libraryOf(workspace),
        locale: "en",
        modules: modulesIn(workspace),
        machine,
      });
      step(workspace, taken.label, taken.operations);
      const { document } = history;
      return {
        blank: blankSeen(document),
        artboard: document.artboard,
        machine: taken.machine,
        ...(blank.note ? { note: blank.note } : {}),
      };
    },
  }),
  tool({
    name: "save_blank",
    title: "Keep a blank",
    description:
      "Keeps a blank of the user's, a new one or, with id, a change of one, where what isn't given stays. Fill it in from what the user says or from the page of a catalog that they sent, a call for each row that they want, converted to mm and with the words of the catalog for the name, the number and the note; never guess a measure: where a table lacks one that its kind needs, or it isn't clear which side is meant, ask the user. A cup or a glass takes top, bottom and height, a crystal width, height and depth, what lies flat width, height, thickness and corner. fromDrawing starts from what the drawing is set to, and outlineFrom takes the outline of objects, as of a piece found on a scan. Where a blank of that name is there, give its id. Returns the blank, and in missing what it doesn't say yet: ask for it once, all in one question, and leave out what the user doesn't know.",
    input: {
      id: z.string().optional().describe("The id of the blank to change"),
      name: z
        .string()
        .min(1)
        .max(MAX_BLANK_NAME)
        .optional()
        .describe("Its name, as the user calls it, such as Weinglas 350 ml"),
      kind: z
        .enum(BLANK_KINDS)
        .optional()
        .describe(
          "cup for all that is round and turns, crystal for a block to engrave inside, flat for a slate, a plate or a coaster, light for acrylic with a LED base, picture for a canvas or an aluminium picture",
        ),
      fromDrawing: z
        .boolean()
        .optional()
        .describe(
          "Whether a new one starts from the artboard, the machine and the material of the drawing",
        ),
      width: side("Its width"),
      height: side("Its height; of a cup that of its wall"),
      thickness: mm("How thick what lies flat is")
        .positive()
        .max(MAX_BLANK_THICKNESS)
        .optional(),
      corner: margin(
        "The radius of its corners, half the width for a round one, 0 for none",
      ),
      top: diameter("The diameter of a cup at its rim"),
      bottom: diameter("The diameter at its bottom; that of the rim without"),
      handle: z
        .number()
        .min(CUP_RANGES.handle[0])
        .max(CUP_RANGES.handle[1])
        .optional()
        .describe("The degrees round a cup that its handle takes"),
      depth: side("The depth of a crystal"),
      shape: z.enum(CRYSTAL_SHAPES).optional().describe("That of a crystal"),
      margins: z
        .object({
          top: margin("From the top"),
          right: margin("From the right"),
          bottom: margin("From the bottom"),
          left: margin("From the left"),
        })
        .optional()
        .describe(
          "How far from each edge it takes no print, such as from the rim of a glass; zeros for all of it",
        ),
      outlineFrom: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "The ids of objects of the drawing whose outline is that of the blank",
        ),
      areaFrom: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "The ids of objects whose outline is where it takes print, as they lie on the artboard of the blank",
        ),
      machines: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          `The machines that take it, the usual one first: ${Object.entries(
            BLANK_MACHINES,
          )
            .map(([kind, ids]) => `${kind} ${ids.join(", ")}`)
            .join(
              "; ",
            )}, and own- ones of the user for what lies flat; those that it fits on unless given`,
        ),
      material: z
        .string()
        .optional()
        .describe("The id of a material of list_materials"),
      price: z
        .number()
        .min(0)
        .max(MAX_BLANK_PRICE)
        .optional()
        .describe(
          "What one costs to buy, in the currency of the settings, a box of six divided by six; 0 for not known",
        ),
      supplier: z.string().max(MAX_BLANK_WORDS).optional(),
      article: z
        .string()
        .max(MAX_BLANK_WORDS)
        .optional()
        .describe("Its number at the supplier"),
      link: z
        .string()
        .optional()
        .describe("Where to buy it again, an https address"),
      note: z.string().max(MAX_BLANK_NOTE).optional(),
      photo: z
        .string()
        .optional()
        .describe("The path of a picture of it that was sent with the chat"),
    },
    readOnly: false,
    run: (workspace, given) => {
      const blanks = blanksOf(workspace);
      const { document } = workspace.history;
      const { id, fromDrawing, outlineFrom, areaFrom, material, photo } = given;
      const before = id === undefined ? null : blankNamed(workspace, id);
      const start: Partial<BlankRecord> =
        before ??
        (fromDrawing ? blankOfDocument(document, libraryOf(workspace)) : {});
      const name = given.name?.trim() || before?.name;
      if (!name) {
        throw new DocumentError("A new blank needs a name.");
      }
      const same = namedOne(blanks.list(), name);
      if (same && same.name.toLowerCase() === name.toLowerCase() && !before) {
        throw new DocumentError(
          `The user has a blank ${same.name} already: give its id, ${same.id}, to change it, or another name for another blank.`,
        );
      }
      const kind = given.kind ?? start.kind ?? "flat";
      if (given.link && !webLink(given.link)) {
        throw new DocumentError(
          "The link is no https address of the web: leave it out, or ask the user for it.",
        );
      }
      const wrong = given.machines?.filter((each) => !takesBlank(each, kind));
      if (wrong && wrong.length > 0) {
        throw new DocumentError(
          `A ${kind} goes on ${BLANK_MACHINES[kind].join(", ")}, not on ${wrong.join(", ")}.`,
        );
      }
      const outline = outlineFrom
        ? shapeOfObjects(document, outlineFrom, "corner")
        : null;
      const top = given.top ?? start.cup?.top ?? given.bottom;
      const {
        width = outline?.width ?? start.width,
        height = outline?.height ?? start.height,
        thickness = start.thickness,
        corner = start.corner,
        depth = start.crystal?.depth,
        shape = start.crystal?.shape,
        price = start.price,
        supplier = start.supplier,
        article = start.article,
        link = start.link,
        note = start.note,
      } = given;
      const known = material && materialById(workspace, material);
      const raw = {
        // An id only so that it is checked whole: a new one gets its own below.
        id: before?.id ?? "new",
        name,
        kind,
        width,
        height,
        thickness,
        corner,
        // Another corner makes it a rectangle again.
        outline:
          outline?.shape ??
          (given.corner === undefined ? start.outline : undefined),
        cup: top && {
          ...start.cup,
          top,
          bottom: given.bottom ?? given.top ?? start.cup?.bottom,
          handle: given.handle ?? start.cup?.handle ?? 0,
        },
        crystal: depth && {
          ...start.crystal,
          depth,
          ...(shape ? { shape } : {}),
        },
        margins: given.margins ?? start.margins,
        area: areaFrom
          ? shapeOfObjects(document, areaFrom, "artboard").shape
          : given.margins
            ? undefined
            : start.area,
        machines: given.machines ?? (given.kind ? undefined : start.machines),
        material: known
          ? { id: known.id, name: known.name.en }
          : start.material,
        price: price || undefined,
        supplier,
        article,
        link,
        note,
        photo: photo ? photoOf(workspace, photo) : start.photo,
      };
      const blank = blankFrom(raw);
      if (!blank) {
        throw new DocumentError(NEEDS[kind]);
      }
      if (areaFrom && !blank.area) {
        throw new DocumentError(
          `The objects of areaFrom reach beyond the blank, ${blank.width} × ${blank.height} mm from the corner of the artboard.`,
        );
      }
      const margins = Object.values(given.margins ?? {});
      if (margins.some((each) => Number(each) > 0) && !blank.margins) {
        throw new DocumentError(
          "The margins leave nothing of the blank to print on.",
        );
      }
      const saved = blanks.save({ ...blank, id: before?.id ?? randomUUID() });
      return { blank: blankEntry(saved), missing: missingOf(saved) };
    },
  }),
  tool({
    name: "delete_blank",
    title: "Delete a blank",
    description:
      "Deletes a blank of the user's for good, which nothing brings back; drawings made for it stay as they are. Call it only where the user asks to delete it, and name it in your answer: Promptline asks them in a window first.",
    input: {
      blank: z.string().describe("The name or the id of a blank"),
    },
    readOnly: false,
    run: async (workspace, { blank: named }) => {
      const blank = blankNamed(workspace, named);
      await askToDelete(workspace, blank.name);
      blanksOf(workspace).remove(blank.id);
      return { deleted: blank.name };
    },
  }),
];
