/**
 * The tools that fit things into each other: how many parts fit, a text in a shape, letters
 * that hold together, and toppers for cakes.
 */

import { z } from "zod";
import { leanDocument } from "../../shared/document/check.ts";
import {
  FIT_MARGIN,
  fitTextEdit,
  MAX_FIT_LINES,
} from "../../shared/document/fit-text.ts";
import { type Fits, fitsAt } from "../../shared/document/fits.ts";
import {
  MAX_PIECES,
  MAX_TOPPER_TEXT,
  piecesOf,
  TOPPER_DEFAULTS,
  type Topper,
  type TopperText,
  topperProblem,
  topperText,
} from "../../shared/document/letters.ts";
import { DocumentError, type DrawObject } from "../../shared/document/model.ts";
import { applyAll } from "../../shared/document/operations.ts";
import { outlinesOf } from "../../shared/document/region.ts";
import { stretchEdit } from "../../shared/document/stretch.ts";
import { FONT_FAMILY } from "../../shared/document/text.ts";
import { inlineWork } from "../work/jobs.ts";
import {
  definedOf,
  fontFamily,
  fontFor,
  geometryStep,
  idsOf,
  madeGroup,
  mm,
  newPlace,
  objectId,
  step,
  targetLayer,
  then,
  unlessGiven,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** How often count_fits counts again where the drawing changes while it counts. */
const FIT_TRIES = 3;

/** The numbers of a cake topper besides its name and its font, each optional. */
const topperInput = {
  height: mm("How high the capitals are").positive().optional(),
  stakes: z
    .union([z.literal(1), z.literal(2)])
    .optional()
    .describe("One stake in the middle, or two"),
  stakeLength: mm("How far the stakes reach below the letters, to their tips")
    .positive()
    .optional(),
  stakeWidth: mm("The width of a stake").positive().optional(),
  point: mm("How long the point at the end of a stake is")
    .nonnegative()
    .optional(),
  bar: z
    .boolean()
    .optional()
    .describe("Whether a bar runs along the line under the letters"),
};

/** A topper as it is to be; a DocumentError for one that can't be. */
function checkedTopper(topper: Record<string, unknown>): Topper {
  const problem = topperProblem(topper);
  if (problem) {
    throw new DocumentError(`The topper can't be so: ${problem}.`);
  }
  return topper as unknown as Topper;
}

/** A cake topper drawn by the window as one step: a new one or that of a group anew, with the ids of its group and its path. */
async function topperStep(
  workspace: Workspace,
  topper: Topper,
  text: TopperText | null,
  place:
    | { readonly x: number; readonly y: number; readonly layer: string }
    | { readonly group: string },
): Promise<{ group: string; path: string }> {
  const nothing = "None of the letters of the topper draws.";
  if (!text) {
    throw new DocumentError(nothing);
  }
  const made = await geometryStep(
    workspace,
    { kind: "topper", ids: [], topper, text, place },
    nothing,
  );
  const document = workspace.history.document;
  const path =
    "group" in place
      ? (Object.values(document.objects).find(
          (object) => object.group === place.group,
        ) as DrawObject)
      : (document.objects[made.added[0] as string] as DrawObject);
  return { group: path.group as string, path: path.id };
}

export const FIT_TOOLS: readonly Tool[] = [
  tool({
    name: "count_fits",
    title: "Count how many more fit",
    description:
      "Counts how many more copies of a part fit onto the free material, by their real shapes as nest_objects lays parts, with its gap: on the plate that the part lies on, the material zone of the bed where capture_bed or set_material_zone found one there, else its artboard less its margin. Everything that lies there already, the part itself among it, keeps its room. The part is the objects named, as one, or a group by its id or name; a copy may lie as the part lies or half round, which keeps the grain of wood, or with turn in any step of 15°. The count stops at 200. With place, the copies go there as one step, each a copy of the part, a group of its own for a group. The window shows the copies as they are laid. Returns how many fit, whether the count stopped at its most, and with place the ids of the copies.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects of the part, or of its group"),
      gap: mm("The space between the copies and what lies there")
        .nonnegative()
        .optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a copy may turn by the degree rather than only half round, false unless given",
        ),
      place: z
        .boolean()
        .optional()
        .describe(
          "Whether to place the copies that fit, as one step; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, gap, margin, turn, place }) => {
      const show = workspace.progress;
      let made: Fits;
      try {
        // In a thread, as a count takes seconds in a large drawing, while the window
        // answers: again where the user changed the drawing meanwhile.
        for (let tried = 1; ; tried += 1) {
          const { document } = workspace.history;
          const found = idsOf(document, ids);
          const laid = await (workspace.work ?? inlineWork).run(
            "fits",
            {
              document: leanDocument(document),
              ids: found,
              options: { gap, margin, turn },
            },
            (matrices) => {
              if (
                matrices.length > 0 &&
                workspace.history.document === document
              ) {
                const { operations, count } = fitsAt(
                  document,
                  found,
                  matrices,
                  false,
                );
                show?.({
                  kind: "fitting",
                  document: applyAll(document, operations).document,
                  count,
                });
              }
            },
          );
          if (!laid) {
            throw new DocumentError("None of the objects has a size to count.");
          }
          if (workspace.history.document === document) {
            made = fitsAt(document, found, laid.matrices, laid.capped);
            break;
          }
          if (tried === FIT_TRIES) {
            throw new DocumentError(
              "The drawing changed each time while this was counted, so nothing was done: call it again.",
            );
          }
        }
        if (place && made.count > 0) {
          step(workspace, made.label, made.operations);
        }
      } finally {
        show?.(null);
      }
      return {
        count: made.count,
        capped: made.capped,
        ...(place ? { copies: made.ids } : {}),
      };
    },
  }),
  tool({
    name: "fit_text_in_shape",
    title: "Fit a text into a shape",
    description: `Fits a text into a closed shape, such as a name onto a heart, a coaster or a plate: gives it the largest size of font at which the outlines of its letters, not just their box, lie wholly inside the shape at the margin, and puts it in the middle of the shape, as it turns. With lines, its words may also break into up to ${MAX_FIT_LINES} lines, as even as they go and centred, where that makes them larger. One step that undo takes back. Returns the size of the font, the words as they now break, and how many lines they take.`,
    input: {
      text: z.string().describe("Id or name of the text"),
      shape: z
        .string()
        .describe("Id or name of the closed shape that the text fits into"),
      margin: mm(
        `The space between the letters and the edge of the shape, ${FIT_MARGIN} mm unless given`,
      )
        .nonnegative()
        .optional(),
      lines: z
        .boolean()
        .optional()
        .describe(
          `Whether the words may break into up to ${MAX_FIT_LINES} lines where that makes them larger; false unless given`,
        ),
    },
    readOnly: false,
    run: (workspace, { text, shape, margin, lines }) => {
      const document = workspace.history.document;
      const textId = objectId(document, text);
      const shapeId = objectId(document, shape);
      const object = document.objects[textId] as DrawObject;
      const family = object.kind === "text" ? object.fontFamily : FONT_FAMILY;
      return then(fontFor(workspace, document, family), (font) => {
        const made = fitTextEdit(document, textId, shapeId, font, {
          margin,
          lines,
        });
        if (typeof made === "string") {
          throw new DocumentError(made);
        }
        step(workspace, made.label, made.operations);
        return {
          fontSize: made.fontSize,
          text: made.text,
          lines: made.lines,
        };
      });
    },
  }),
  tool({
    name: "add_stencil_bridges",
    title: "Add bridges to lettering",
    description:
      "Holds the islands in the letters of texts and paths, such as the middle of an O, an A or an 8, by bridges across their stroke, as a stencil needs them so that nothing falls out when the laser cuts it: one bridge for each island, the shortest that keeps it held, away from thin spots, as wide as given or about an eighth of the height of the capitals. A text becomes a path of its letters. One step that undo takes back. Returns the ids of the objects that got bridges.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the texts and paths, or of their groups"),
      width: mm("The width of the bridges").positive().optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, width }) => {
      const made = await geometryStep(
        workspace,
        { kind: "stencil", ids, width },
        "None of the letters has an island inside it to hold.",
      );
      return { changed: made.added };
    },
  }),
  tool({
    name: "weld_letters",
    title: "Join the letters",
    description:
      "Welds the letters of a text or a path into one piece, as a name cut out of wood holds together: letters that touch are united, the others joined to their neighbour by a connector just above the line they stand on, the dot of an i to its stem; with bar, a bar along that line joins them as well. The connectors are as wide as given or about an eighth of the height of the capitals. A text becomes a path of its letters. One step that undo takes back. Returns its id and how many pieces it is of now, 1 where all hold together.",
    input: {
      id: z.string().describe("Id or name of the text or path"),
      bar: z
        .boolean()
        .optional()
        .describe("Whether a bar runs along the line; false unless given"),
      width: mm("The width of the connectors and the bar")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { id, bar, width }) => {
      const document = workspace.history.document;
      const found = objectId(document, id);
      const object = document.objects[found] as DrawObject;
      if (object.kind !== "text" && object.kind !== "path") {
        throw new DocumentError(`${object.name} is no text or path to weld.`);
      }
      await geometryStep(
        workspace,
        { kind: "weld", ids: [found], bar, width },
        `The letters of ${object.name} can't be welded: none of them draws, or they are more than ${MAX_PIECES} pieces.`,
      );
      const welded = workspace.history.document.objects[found] as DrawObject;
      return { id: found, pieces: piecesOf(outlinesOf(welded).loops).length };
    },
  }),
  tool({
    name: "add_cake_topper",
    title: "Add a cake topper",
    description: `Adds a cake topper to cut: a name in a font (Inter unless given; list_fonts names the others), its capitals as high as given, its letters welded into one piece, standing on one stake in the middle or on two, each reaching below the letters as far as given and ending in a point, with a bar along the line of the letters unless bar is false. It comes as a group that keeps these numbers, with one path to cut, its top left corner at x, y, on the layer that cuts, else the top open one, unless a layer is given; update_cake_topper changes the numbers. Unless given: capitals ${TOPPER_DEFAULTS.height} mm high, ${TOPPER_DEFAULTS.stakes} stakes ${TOPPER_DEFAULTS.stakeLength} mm long and ${TOPPER_DEFAULTS.stakeWidth} mm wide with points of ${TOPPER_DEFAULTS.point} mm. One step that undo takes back. Returns the ids of the group and the path.`,
    input: {
      text: z
        .string()
        .min(1)
        .max(MAX_TOPPER_TEXT)
        .describe("The name, on one line"),
      fontFamily,
      ...topperInput,
      x: mm(`The left edge, ${unlessGiven()}`).optional(),
      y: mm(`The top edge, ${unlessGiven()}`).optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer, the one that cuts unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { x, y, layer, ...wanted }) => {
      const document = workspace.history.document;
      const topper = checkedTopper({
        ...TOPPER_DEFAULTS,
        fontFamily: FONT_FAMILY,
        ...definedOf(wanted),
      });
      const place = {
        ...newPlace(workspace, { x, y }),
        layer: targetLayer(document, layer, true),
      };
      return then(fontFor(workspace, document, topper.fontFamily), (font) =>
        topperStep(workspace, topper, topperText(font, topper), place),
      );
    },
  }),
  tool({
    name: "update_cake_topper",
    title: "Change a cake topper",
    description:
      "Changes the numbers of a cake topper that add_cake_topper made: those given, while the others stay. Its path is drawn again from them where it stands. One step that undo takes back. Returns the ids of the group and the path.",
    input: {
      group: z.string().describe("The id or the unique name of the group"),
      text: z
        .string()
        .min(1)
        .max(MAX_TOPPER_TEXT)
        .optional()
        .describe("The name, on one line"),
      fontFamily,
      ...topperInput,
    },
    readOnly: false,
    run: (workspace, { group: wanted, ...changes }) => {
      const document = workspace.history.document;
      const group = madeGroup(document, wanted, "topper");
      const topper = checkedTopper({ ...group.topper, ...definedOf(changes) });
      return then(fontFor(workspace, document, topper.fontFamily), (font) =>
        topperStep(workspace, topper, topperText(font, topper), {
          group: group.id,
        }),
      );
    },
  }),
  tool({
    name: "stretch_path",
    title: "Stretch or shorten a path at a cut",
    description:
      "Makes a path longer or shorter at a cut, as the rods of a cake topper: everything beyond the cut moves by the length, and only the straight lines that cross the cut grow or shrink, so letters, points and curves keep their shape. Use it instead of drawing a path anew to change its length: for any path, a topper of add_cake_topper as well as an imported one. The cut runs across the path at a place on the artboard (at, in mm: down for a stretch down, across for one across); left out, it lies in the middle of the longest band that only straight lines cross, as the stakes of a topper are. Refuses a cut that a curve crosses, a shortening by as much as the band is long, and a locked path. A topper of add_cake_topper keeps its numbers, its stakes longer or shorter, where the cut lies in its stakes; elsewhere it becomes a plain path. A parametric shape becomes a plain path. One step that undo takes back. Returns the cut, the band and the length before and after.",
    input: {
      id: z
        .string()
        .describe(
          "The id or the name of the path, or of a group of one path such as a cake topper",
        ),
      by: mm("How much longer: more than 0 lengthens, less than 0 shortens"),
      direction: z
        .enum(["down", "across"])
        .optional()
        .describe("Which way it stretches: down unless across"),
      at: mm(
        "Where the cut lies on the artboard: down for a stretch down, across for one across",
      ).optional(),
    },
    readOnly: false,
    run: (workspace, { id: wanted, by, direction, at }) => {
      const document = workspace.history.document;
      const found = idsOf(document, [wanted]);
      if (found.length !== 1) {
        throw new DocumentError(
          `${wanted} names ${found.length} objects: stretch_path takes one path.`,
        );
      }
      const done = stretchEdit(document, found[0] as string, {
        axis: direction === "across" ? "x" : "y",
        by,
        ...(at === undefined ? {} : { at }),
      });
      const after = step(workspace, done.label, done.operations);
      const object = after.objects[found[0] as string] as DrawObject;
      const topper = object.group
        ? after.groups?.[object.group]?.topper
        : undefined;
      return {
        id: found[0],
        at: done.at,
        band: done.band,
        length: done.size,
        ...(object.group && document.groups?.[object.group]?.topper
          ? { topper: topper ? { stakeLength: topper.stakeLength } : null }
          : {}),
      };
    },
  }),
];
