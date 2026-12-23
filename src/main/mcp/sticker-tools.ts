/**
 * The tools for what is printed or cut from a sheet: registration marks, stickers and their
 * sheets, vinyl with its weeding lines, and templates for ironing on.
 */

import { z } from "zod";
import { guideFileName } from "../../shared/assembly-guide.ts";
import {
  bleeds,
  DEFAULT_BLEED,
  stickerGap,
} from "../../shared/document/bleed.ts";
import {
  ironGuideHtml,
  ironGuideSteps,
  ironTemplateNamesOf,
} from "../../shared/document/iron-guide.ts";
import {
  DEFAULT_CLEARANCE,
  DEFAULT_IRON_TEMPLATE,
  defaultGarmentSize,
  garmentSizes,
  IRON_GARMENTS,
  IRON_PLACEMENTS,
  type IronTemplate,
  ironTemplateEdit,
  MAX_CLEARANCE,
  MIN_CLEARANCE,
  MIN_DISTANCE,
  TEMPLATE_MATERIALS,
  templateMachine,
} from "../../shared/document/iron-template.ts";
import {
  CUT_MODES,
  type Document,
  DocumentError,
  type Path,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import {
  DEFAULT_BORDER,
  DEFAULT_TAB,
  MAX_BORDER,
  PEEL_NAMES,
  PEELS,
  type PeelHelp,
  peelable,
  peelEdit,
  TAB_DEPTHS,
  TAB_WIDTHS,
} from "../../shared/document/peel.ts";
import {
  DEFAULT_REGISTRATION,
  plateSheet,
  registrationEdit,
  stickerEdit,
} from "../../shared/document/print-cut.ts";
import {
  DEFAULT_STICKER_SHEET,
  MAX_GAP,
  printed,
  SHEET_SIDES,
  SHEET_SIZES,
  STICKER_SHEET_NAMES,
  stickerOf,
  stickerSheetEdit,
} from "../../shared/document/sticker-sheet.ts";
import {
  DEFAULT_VINYL,
  MAX_VINYL_MARGIN,
  VINYL_ALIGNS,
  VINYL_WEEDING,
  type Vinyl,
  vinylEdit,
} from "../../shared/document/vinyl.ts";
import {
  DEFAULT_WEEDING,
  MAX_WEEDING_MARGIN,
  WEEDING_LINES,
  weedingEdit,
} from "../../shared/document/weeding.ts";
import { textOf } from "../../shared/i18n.ts";
import { stillAsRead } from "./asked.ts";
import { IRON_ON_NOTE, ironOnNote } from "./c1-input.ts";
import { libraryOf, modulesHere } from "./material-help.ts";
import { bleedInput, HOLES, holesInput } from "./picture-help.ts";
import { listedIds } from "./reading.ts";
import {
  GROUPED,
  idsOf,
  mm,
  plateInput,
  plateNamed,
  shownPlate,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * The outline of each shape at a distance, as the window computes it, by its id: path
 * data on the artboard. Throws a DocumentError without the window.
 */
async function outlinesAround(
  workspace: Workspace,
  ids: readonly string[],
  distance: number,
): Promise<Map<string, string>> {
  if (!workspace.geometry) {
    throw new DocumentError(
      "This takes the window of Promptline, which computes the geometry.",
    );
  }
  const outlines = new Map<string, string>();
  for (const id of ids) {
    const answer = await workspace.geometry(
      { kind: "contour", ids: [id], distance },
      workspace.history.document,
    );
    if (answer && "unavailable" in answer) {
      throw new DocumentError(
        `The geometry can't be computed: ${answer.unavailable}.`,
      );
    }
    const d = (answer?.operations ?? []).flatMap((operation) =>
      operation.type === "add-object" ? [(operation.object as Path).d] : [],
    )[0];
    if (d) {
      outlines.set(id, d);
    }
  }
  return outlines;
}

/**
 * The steps that let the pictures among the objects bleed, which a sticker prints:
 * their edge pixels carried outward as far as the cut lies beyond what they show and
 * the bleed beyond it, in mm, as the window computes them; none for a bleed of 0, for
 * pictures that bleed already, and without the window.
 */
async function bleedOf(
  workspace: Workspace,
  document: Document,
  ids: readonly string[],
  distance: number,
  bleed: number,
): Promise<Operation[]> {
  const pictures = ids.filter((id) => {
    const object = document.objects[id];
    return object?.kind === "image" && bleeds(object);
  });
  if (bleed <= 0 || pictures.length === 0 || !workspace.geometry) {
    return [];
  }
  const answer = await workspace.geometry(
    { kind: "bleed", ids: pictures, reach: distance + bleed },
    document,
  );
  return answer && !("unavailable" in answer) ? [...answer.operations] : [];
}

export const STICKER_TOOLS: readonly Tool[] = [
  tool({
    name: "add_registration_marks",
    title: "Add registration marks",
    description:
      "Adds registration marks for print and cut: filled circles at the corners of a plate, the one shown unless given, on a layer to print, which the camera of the C1, or of a laser after a printer, finds to lay the cut onto the print. Three leave the corner at the bottom right free, so that the camera knows which way the sheet lies. Returns their group.",
    input: {
      count: z.union([z.literal(3), z.literal(4)]).optional(),
      size: mm("The diameter of a mark, 5 unless given").positive().optional(),
      margin: mm("The distance of a mark from the edges, 5 unless given")
        .min(0)
        .optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { count, size, margin, plate }) => {
      const document = workspace.history.document;
      const made = registrationEdit(
        document,
        {
          count: count ?? DEFAULT_REGISTRATION.count,
          size: size ?? DEFAULT_REGISTRATION.size,
          margin: margin ?? DEFAULT_REGISTRATION.margin,
        },
        undefined,
        plateSheet(
          document,
          plate === undefined
            ? shownPlate(workspace)
            : plateNamed(document, plate),
        ),
      );
      step(workspace, made.label, made.operations);
      return { group: made.group };
    },
  }),
  tool({
    name: "make_sticker",
    title: "Make stickers",
    description: `Makes stickers of objects, named by ids or names, such as pictures freed of their background (remove_background frees a photo here on the computer): they are printed (print-and-cut), and a contour at a distance outside them, a picture's traced from what it shows, is cut on the first layer that cuts or a new one: one round each object, but one round all shapes of a group, and of those so near each other that their contours would meet, where a sticker of several shapes has no holes unless holes is true. ${HOLES} The print bleeds: a picture's edge pixels are carried outward to reach the bleed beyond the cut (1 mm unless given, 0 for none, which keeps a white rim of paper as wide as the distance), so that no white rim shows where the cut runs a little off; shapes printed by the C1 take xTool Studio's bleed. Add registration marks where a printer prints them before the laser cuts. Returns the ids of the cut contours and of the pictures that bleed.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      distance: mm("How far outside the cut runs, 2 unless given")
        .positive()
        .optional(),
      holes: holesInput,
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (workspace, { ids, distance, holes, bleed }) => {
      const document = workspace.history.document;
      const own = idsOf(document, ids);
      if (!workspace.geometry) {
        throw new DocumentError(
          "This takes the window of Promptline, which computes the geometry.",
        );
      }
      const answer = await workspace.geometry(
        {
          kind: "contour",
          stickers: true,
          ids: own,
          distance: distance ?? 2,
          ...(holes === undefined ? {} : { holes }),
        },
        document,
      );
      if (answer && "unavailable" in answer) {
        throw new DocumentError(
          `The geometry can't be computed: ${answer.unavailable}.`,
        );
      }
      const made = stickerEdit(document, own, answer);
      if (!made) {
        throw new DocumentError("None of them has an outline to cut around.");
      }
      // The pictures bleed beyond the cut, in the same step.
      const bled = await bleedOf(
        workspace,
        document,
        own,
        distance ?? 2,
        bleed ?? DEFAULT_BLEED,
      );
      stillAsRead(workspace, document, own);
      step(workspace, made.label, [...bled, ...made.operations]);
      return {
        contours: made.operations.flatMap((operation) =>
          operation.type === "add-object" ? [operation.object.id] : [],
        ),
        ...(bled.length > 0
          ? { bled: bled.map((operation) => (operation as { id: string }).id) }
          : {}),
      };
    },
  }),
  tool({
    name: "add_weeding",
    title: "Add weeding lines and a frame",
    description:
      "Weeds a design of vinyl, named by ids or names: a frame around it at the margin, and lines through the empty space between its parts, across, down or both, halfway between two parts that lie one above the other or side by side, which run from the frame to the frame but stop the margin before any part, so that the waste around the design peels off in pieces. The frame and the lines come as a group on the layer that cuts the design, else the first layer that cuts, else a new one. Returns the group, the frame and the lines.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      margin: mm(
        "How far the frame and the lines keep from the parts, 3 unless given",
      )
        .positive()
        .max(MAX_WEEDING_MARGIN)
        .optional(),
      lines: z
        .enum(WEEDING_LINES)
        .optional()
        .describe(
          "Which way the lines run: across (horizontal), down (vertical) or both, both unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, margin, lines }) => {
      const document = workspace.history.document;
      const made = weedingEdit(document, idsOf(document, ids), {
        margin: margin ?? DEFAULT_WEEDING.margin,
        lines: lines ?? DEFAULT_WEEDING.lines,
      });
      step(workspace, made.label, made.operations);
      const [frame, path] = made.ids;
      return { group: made.group, frame, lines: path ?? null };
    },
  }),
  tool({
    name: "make_vinyl",
    title: "Cut a design in vinyl",
    description:
      "Cuts a design, named by ids or names, in vinyl on the C1: its shapes split by their colour (the fill, else the stroke) into a layer each that kiss-cuts the vinyl and leaves its carrier whole, each on a plate of its own, so that each colour is a job of its own for its own sheet of vinyl: the first colour where the design lies, each other on a new plate after the last, as far from the plate's corner. align marks (the default) gives each colour the same three registration marks outside the design, crosses at its corners, frame the same frame around it, none neither; each colour gets weeding lines (both unless given, or across, down, none) with the same frame. iron: true is heat transfer vinyl (iron-on): its layers go to xTool Studio mirrored, as it is cut from its back, and the answer has a note on the material for the user. A picture is refused: make it into shapes of its colours first (vectorize_picture). The laser of the X1 never cuts vinyl, which is PVC and gives off chlorine, and the O1 cuts nothing: a design on one of their plates is refused, whatever the artboard. The new plates are made on the machine of the design's plate. One step. Returns each colour with its layer, its plate counted from 1 and its ids, and the note.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      align: z
        .enum(VINYL_ALIGNS)
        .optional()
        .describe(
          "How the colours find each other: marks, the same registration marks, the default; frame, the same frame; none",
        ),
      weeding: z
        .enum(VINYL_WEEDING)
        .optional()
        .describe("The weeding lines of each colour: both unless given"),
      margin: mm(
        "How far the marks, the frame and the weeding keep from the design, 3 unless given",
      )
        .positive()
        .max(MAX_VINYL_MARGIN)
        .optional(),
      iron: z
        .boolean()
        .optional()
        .describe(
          "Whether it is heat transfer vinyl (iron-on), which goes to the C1 mirrored",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, ...given }) => {
      const document = workspace.history.document;
      const vinyl = {
        ...DEFAULT_VINYL,
        ...Object.fromEntries(
          Object.entries(given).filter(([, value]) => value !== undefined),
        ),
      } as Vinyl;
      const made = vinylEdit(document, idsOf(document, ids), vinyl);
      step(workspace, made.label, made.operations);
      return {
        colors: made.colors.map((color) => ({
          ...color,
          plate: color.plate + 1,
        })),
        ...(vinyl.iron ? { note: IRON_ON_NOTE } : {}),
      };
    },
  }),
  tool({
    name: "add_iron_on_template",
    title: "Make an iron-on template",
    description:
      "Makes templates that lay the pieces of heat transfer vinyl or transfer paper of the design onto a garment exactly where they go: each piece's own cut outline is a puzzle piece, and each template has a window for it, that outline as it lies on the garment with the clearance around (0.4 mm unless given, 0.3 to 0.5), which only that piece drops into. The windows of vinyl and of transfer paper are the outline as drawn, as the C1 cuts mirrored what is laid face down. A piece that carries print and would fit its window another way round, a circle or a square, gets a small notch in the margin of its cut outside the print, which its window matches; one without that margin is refused. The template finds its place without measuring: on a T-shirt its curved edge follows the collar and its notches meet the crease of the shirt folded in half; on a bag or a pillow its edge lies along the top edge; on a cap its edge follows the brim. One template for each layer that cuts a material ironed on, in the order of ironing, the lowest layer first, each on a plate of its own after the last, each window's number and the template's colour cut out as a stencil beside it. material baking-paper (the default) is cut on the C1 and stays on as it is ironed, under a second sheet; card on the C1, or plywood or acrylic of 3 mm on the X1, are for a series and lifted off after each piece is tacked. Refused where no layer is ironed on (make_vinyl with iron, or update_layer ironOn), the design is too wide for the garment, it comes over the collar, or a template is larger than its machine cuts. With guide (true unless false), the chat also gets a guide of one page as a PDF in the language given, each step with a picture: tell the user that it is there. Returns the machine that cuts the templates, each template with its plate counted from 1, its colour, its windows, the pieces that took a notch, how many windows found no room for their number, and whether it lies turned on its plate, notes on the materials, and the guide's file where it was made.",
    input: {
      garment: z
        .enum(IRON_GARMENTS)
        .optional()
        .describe(
          "What the design goes on: tshirt-kids (the default), tshirt-adult, tote, pillow, cap",
        ),
      size: z
        .string()
        .optional()
        .describe(
          `The size of the garment: tshirt-kids ${garmentSizes("tshirt-kids").join(", ")} (122-128 unless given); tshirt-adult ${garmentSizes("tshirt-adult").join(", ")} (M); tote ${garmentSizes("tote").join(", ")}; pillow ${garmentSizes("pillow").join(", ")}; cap ${garmentSizes("cap").join(", ")}`,
        ),
      placement: z
        .enum(IRON_PLACEMENTS)
        .optional()
        .describe(
          "Where on a T-shirt: chest, the middle of the chest (the default), left-chest, or back; a bag, a pillow and a cap take the middle",
        ),
      material: z
        .enum(TEMPLATE_MATERIALS)
        .optional()
        .describe(
          "What the template is of: baking-paper (the default, C1, stays on while ironing), card (C1), plywood or acrylic of 3 mm (X1)",
        ),
      distance: mm(
        "How far the design starts below the collar's lowest point, below the top edge of a bag or a pillow, or above the brim of a cap; the size's unless given, a pillow's design centred",
      )
        .min(MIN_DISTANCE)
        .max(400)
        .optional(),
      width: mm(
        "The width of the garment flat, which the design must fit; the size's unless given",
      )
        .min(100)
        .max(1000)
        .optional(),
      clearance: mm("The room between a piece and its window, 0.4 unless given")
        .min(MIN_CLEARANCE)
        .max(MAX_CLEARANCE)
        .optional(),
      guide: z
        .boolean()
        .optional()
        .describe(
          "Whether the chat also gets the guide as a PDF: true unless false",
        ),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe(
          "The language of the guide and of the names of the templates, the user's; en unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const garment = input.garment ?? DEFAULT_IRON_TEMPLATE.garment;
      const template: IronTemplate = {
        garment,
        size: input.size ?? defaultGarmentSize(garment),
        placement: input.placement ?? DEFAULT_IRON_TEMPLATE.placement,
        material: input.material ?? DEFAULT_IRON_TEMPLATE.material,
        clearance: input.clearance ?? DEFAULT_CLEARANCE,
        ...(input.distance === undefined ? {} : { distance: input.distance }),
        ...(input.width === undefined ? {} : { width: input.width }),
      };
      const language = input.language ?? "en";
      const names = ironTemplateNamesOf(language);
      const made = ironTemplateEdit(
        document,
        template,
        names,
        libraryOf(workspace),
        modulesHere(workspace),
      );
      step(workspace, made.label, made.operations);
      const materials = [
        ...new Set(made.plan.sheets.map((sheet) => sheet.layer.material)),
      ];
      let guide: string | undefined;
      if (input.guide !== false && workspace.offerGuide) {
        const text = textOf(language);
        const title = `${text("ironTemplate.title")}: ${text(`ironTemplate.garment.${garment}`)}`;
        const steps = ironGuideSteps(
          made.plan,
          template,
          names.colors,
          language,
        );
        guide = await workspace.offerGuide(
          ironGuideHtml(title, steps, language),
          guideFileName(title),
        );
      }
      return {
        machine: templateMachine(template.material),
        templates: made.templates.map((each) => ({
          plate: each.plate + 1,
          order: each.order,
          color: names.colors[each.name],
          layer: each.layer,
          windows: each.windows,
          notched: each.notched,
          unnumbered: each.unnumbered,
          turned: each.turned,
        })),
        notes: materials.map(ironOnNote),
        ...(guide ? { guide } : {}),
      };
    },
  }),
  tool({
    name: "add_sticker_sheet",
    title: "Fill a sticker sheet",
    description:
      "Fills a sheet at the top left of the artboard with copies of a sticker, named by ids or names: its print and its closed contour that cuts, the smallest one around the print where none is named. As many as fit within the edges at the gap, in rows shifted against each other and turned a quarter where that fits more; the sticker gives way to its copies, each a group. cut through cuts each sticker out through its backing, a loose piece, with a peel tab, a peel border or none; cut kiss kiss cuts them on the sheet and cuts its border through around them. The kiss cuts go on a layer below the cuts through, so that the C1 runs them first. Registration marks at the corners of the sheet where the sticker is printed. A picture of the sticker that doesn't bleed yet bleeds first (bleed, 1 mm beyond its cut unless given, 0 for none). Returns how many stickers, whether they turned, and the ids added.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      size: z
        .enum(SHEET_SIZES)
        .optional()
        .describe(
          "a4 (210 × 297 mm), a5 (148 × 210 mm), c1 (the mat of the C1, 304.8 mm square) or custom with width and height; a4 unless given",
        ),
      width: mm("The width of a custom sheet")
        .min(SHEET_SIDES[0])
        .max(SHEET_SIDES[1])
        .optional(),
      height: mm("The height of a custom sheet")
        .min(SHEET_SIDES[0])
        .max(SHEET_SIDES[1])
        .optional(),
      gap: mm("The space between the cuts of two stickers, 3 unless given")
        .positive()
        .max(MAX_GAP)
        .optional(),
      cut: z
        .enum(CUT_MODES)
        .optional()
        .describe(
          "through: each sticker cut out through its backing, through unless given; kiss: kiss cut on the sheet, whose border is cut through",
        ),
      peel: z
        .enum(PEELS)
        .optional()
        .describe(
          "How a sticker cut through peels: tab, a small round tab with a kiss cut across its base, tab unless given; border, cut through at a distance around it and kiss cut on its contour; or none",
        ),
      border: mm("The distance of a peel border, 1.5 unless given")
        .positive()
        .max(MAX_BORDER)
        .optional(),
      marks: z
        .boolean()
        .optional()
        .describe(
          "Registration marks at the corners of the sheet; where the sticker is printed unless given",
        ),
      bleed: bleedInput,
    },
    readOnly: false,
    run: async (workspace, input) => {
      const document = workspace.history.document;
      const own = idsOf(document, input.ids);
      if (
        input.size === "custom" &&
        (input.width === undefined || input.height === undefined)
      ) {
        throw new DocumentError(
          "A sheet of its own takes a width and a height.",
        );
      }
      const sticker = stickerOf(document, own);
      const sheet = {
        ...DEFAULT_STICKER_SHEET,
        ...Object.fromEntries(
          Object.entries(input).filter(
            ([key, value]) =>
              key !== "ids" && key !== "bleed" && value !== undefined,
          ),
        ),
        marks: input.marks ?? printed(document, sticker),
      };
      const borders =
        sheet.cut === "through" && sheet.peel === "border"
          ? await outlinesAround(workspace, sticker.contours, sheet.border)
          : new Map<string, string>();
      // The pictures of the sticker bleed beyond its cut first, where they don't yet,
      // so that each copy bleeds.
      const bled = await bleedOf(
        workspace,
        document,
        sticker.objects,
        stickerGap(document, sticker),
        input.bleed ?? DEFAULT_BLEED,
      );
      stillAsRead(workspace, document, [
        ...own,
        ...sticker.objects,
        ...sticker.contours,
      ]);
      const made = stickerSheetEdit(
        applyAll(document, bled).document,
        own,
        sheet,
        STICKER_SHEET_NAMES,
        borders,
      );
      step(workspace, made.label, [...bled, ...made.operations]);
      return {
        stickers: made.count,
        turned: made.turned,
        ...listedIds("ids", made.ids),
      };
    },
  }),
  tool({
    name: "add_peel_tabs",
    title: "Add peel tabs",
    description:
      "Helps closed shapes, named by ids or names, peel as die-cut stickers that the C1 cuts through their backing. kind tab: the outline cut through gets a small round tab at its sharpest corner under 120°, else at its point farthest to the lower right, and a kiss cut across the tab's base closes the shape's own contour; a tab keeps 1 mm from the other outlines that cut, or takes the next spot; a shape where none fits stays. kind border: the shape becomes the kiss cut, and its outline at the distance is cut through. The kiss cuts go on a layer below the cuts through, so that the C1 runs them first. One step. Returns the ids added or moved, and the names of the shapes without a tab.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      kind: z
        .enum(["tab", "border"])
        .optional()
        .describe("A peel tab or a peel border, tab unless given"),
      width: mm("The width of a tab across its base, 5 unless given")
        .min(TAB_WIDTHS[0])
        .max(TAB_WIDTHS[1])
        .optional(),
      depth: mm("How far a tab reaches out, 3 unless given")
        .min(TAB_DEPTHS[0])
        .max(TAB_DEPTHS[1])
        .optional(),
      border: mm("The distance of a peel border, 1.5 unless given")
        .positive()
        .max(MAX_BORDER)
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, kind, width, depth, border }) => {
      const document = workspace.history.document;
      const own = idsOf(document, ids);
      const help: PeelHelp =
        kind === "border"
          ? { kind, border: border ?? DEFAULT_BORDER }
          : {
              kind: "tab",
              tab: {
                width: width ?? DEFAULT_TAB.width,
                depth: depth ?? DEFAULT_TAB.depth,
              },
            };
      const borders =
        help.kind === "border"
          ? await outlinesAround(
              workspace,
              peelable(document, own),
              help.border,
            )
          : new Map<string, string>();
      stillAsRead(workspace, document, own);
      const made = peelEdit(document, own, help, PEEL_NAMES, borders);
      step(workspace, made.label, made.operations);
      return { ids: made.ids, without: made.without };
    },
  }),
];
