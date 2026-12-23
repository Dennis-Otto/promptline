/**
 * The tools for what lies on the material: the areas to keep free, the pieces with their
 * outlines, the place of the drawing on them, the order of the cuts and the guides.
 */

import { z } from "zod";
import {
  keepHoldersFreeEdit,
  pieceOutlinesEdit,
} from "../../shared/document/bed-shapes.ts";
import { leanDocument } from "../../shared/document/check.ts";
import { cutOrderEdit } from "../../shared/document/job.ts";
import { boxReport } from "../../shared/document/measure.ts";
import {
  canvasBed,
  DEFAULT_STYLE,
  DocumentError,
  type Layer,
  MAX_GUIDES,
  newId,
} from "../../shared/document/model.ts";
import {
  materialDesign,
  onMaterialEdit,
  pieceOf,
} from "../../shared/document/pieces.ts";
import { inlineWork } from "../work/jobs.ts";
import { listedIds } from "./reading.ts";
import {
  boxAfter,
  checkFreeName,
  GROUPED,
  idsOf,
  mm,
  noLocked,
  shownPlate,
  step,
  targetLayer,
  tenth,
  unselectable,
} from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

export const SHEET_TOOLS: readonly Tool[] = [
  tool({
    name: "reserve_area",
    title: "Keep an area free",
    description:
      "Keeps an area of the material free, such as where a clamp holds it, a hole or a flaw of the board, or the place of a part still to come: a rectangle at x, y (its top left corner) of width and height, the objects of ids, which become such areas, or the holders that the photo of the bed found, such as clamps, weights or magnets: one rectangle each, turned with it and 2 mm larger on every side, named Holder and its number. An area kept free is a helper: it shows on the canvas in purple and is never lasered, but the check reports any part on it or nearer than the gap, and nest_objects lays no part there. update_object with reserved: false makes it a plain helper again. Returns the ids.",
    input: {
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "The ids or names of objects or groups to keep free instead of a rectangle",
        ),
      holders: z
        .union([z.literal(true), z.array(z.number().int().min(1)).min(1)])
        .optional()
        .describe(
          "The holders that the photo of the bed found, instead of a rectangle: true for every one that no area covers yet, or their numbers from 1 as read_bed lists them",
        ),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { x, y, width, height, ids, holders, name, layer }) => {
      const document = workspace.history.document;
      if (holders !== undefined) {
        const edit = keepHoldersFreeEdit(
          document,
          holders === true ? undefined : holders,
          layer,
        );
        if (edit.ids.length === 0) {
          return {
            ids: [],
            note: "An area kept free covers every holder already.",
          };
        }
        step(workspace, edit.label, edit.operations);
        return { ids: edit.ids };
      }
      if (ids) {
        const parts = idsOf(document, ids);
        // A locked outline would become a helper, which the machine leaves out.
        noLocked(document, parts);
        step(
          workspace,
          parts.length === 1 ? "Keep an area free" : "Keep areas free",
          parts.map((id) => ({
            type: "update-object" as const,
            id,
            patch: { helper: true, reserved: true },
          })),
        );
        return listedIds("ids", parts);
      }
      if (
        x === undefined ||
        y === undefined ||
        width === undefined ||
        height === undefined
      ) {
        throw new DocumentError(
          "An area to keep free needs x, y, width and height, or the ids of objects.",
        );
      }
      const id = newId(document, "reserved");
      if (name !== undefined) {
        checkFreeName(document, name, id);
      }
      const target = targetLayer(document, layer);
      step(workspace, "Keep an area free", [
        {
          type: "add-object",
          layer: target,
          index: (document.layers.find((each) => each.id === target) as Layer)
            .objects.length,
          object: {
            id,
            name: name ?? id,
            kind: "rect",
            transform: [1, 0, 0, 1, x, y],
            width,
            height,
            cornerRadius: 0,
            style: DEFAULT_STYLE,
            process: null,
            helper: true,
            reserved: true,
          },
        },
      ]);
      return { ids: [id] };
    },
  }),
  tool({
    name: "outline_pieces",
    title: "Outline the pieces as paths",
    description:
      "Draws the outlines of pieces of material that the photo of the bed found as paths, as one step: the edge of each piece with its holes, curved where it goes on smoothly and with corners where it turns, on a layer, the top one that is neither locked nor hidden unless given, named Outline of piece and its number. To cut the shape of a piece again, to engrave along its edge, or to lay a design within it. The pieces by their numbers from 1 as read_bed lists them, else every one. Returns the ids.",
    input: {
      pieces: z
        .array(z.number().int().min(1))
        .min(1)
        .optional()
        .describe(
          "The numbers of the pieces, from 1 as read_bed lists them; every piece without them",
        ),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: (workspace, { pieces, layer }) => {
      const document = workspace.history.document;
      const edit = pieceOutlinesEdit(
        document,
        pieces,
        layer === undefined ? undefined : targetLayer(document, layer),
      );
      step(workspace, edit.label, edit.operations);
      return { ids: edit.ids };
    },
  }),
  tool({
    name: "place_on_material",
    title: "Place on the material",
    description:
      "Lays the design onto the material that the photo of the bed found, as Place on Material of the sheet of the devices does, as one step that undo takes back: in the middle of the piece, at its own size, never larger or smaller; turned as the piece lies, or a quarter more, where it then lies wholly on it at a margin from its edges, else upright in its middle. Name objects, groups or layers, else the design of the plate that the window shows: every object drawn on a visible layer that isn't locked, without helpers or the drafts of variants. Name a piece by its number as read_bed lists them, else the largest. Take the photo first with capture_bed, which finds the pieces; read_bed gives each with its box and the angle it lies at. Put each part of a job on its piece with a call each. It refuses where the photo found no material, objects that a click can't select (on a hidden or locked layer, or locked), and a design that draws nothing. Returns whether it fits wholly on the piece, the piece (its box in mm on the canvas and its angle) and the box of the design after; where it doesn't fit, make the design smaller or take a larger piece. Opening it in xTool Studio is open_in_xtool's.",
    input: {
      ids: z.array(z.string()).min(1).optional().describe(GROUPED),
      piece: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The piece by its number as read_bed lists them; the largest unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { ids: refs, piece }) => {
      const document = workspace.history.document;
      const ids = refs
        ? idsOf(document, refs)
        : materialDesign(document, [], shownPlate(workspace));
      if (ids.length === 0) {
        throw new DocumentError(
          "The plate that the window shows has nothing to lay onto the material: name the objects, or show the plate that holds them with show_plate.",
        );
      }
      const blocked = unselectable(document, ids);
      if (blocked.length > 0) {
        throw new DocumentError(
          `${blocked.join("; ")}: the window doesn't move them onto the material either. Unlock or show them with update_layer or update_object first, or leave them out.`,
        );
      }
      const found = canvasBed(document)?.pieces ?? [];
      const shape = piece === undefined ? undefined : found[piece - 1];
      if (piece !== undefined && !shape) {
        throw new DocumentError(
          found.length === 0
            ? "The photo of the bed found no pieces to choose from: capture_bed finds them, or leave out piece to take the material found."
            : `There is no piece ${piece}: read_bed lists ${found.length}.`,
        );
      }
      const laid = onMaterialEdit(
        document,
        ids,
        undefined,
        shape && pieceOf(shape),
      );
      step(workspace, laid.label, laid.operations);
      const { bounds, box } = laid.piece;
      return {
        fits: laid.fits,
        piece: {
          box: boxReport(bounds),
          angle: tenth(box.angle),
        },
        ...boxAfter(workspace.history.document, ids),
      };
    },
  }),
  tool({
    name: "order_cuts",
    title: "Order the cuts",
    description:
      "Puts the objects of each layer that cuts in the order the laser cuts best: the holes and inner parts of a part before the part, which would fall and move once cut free, and from each to the nearest next, which keeps the moves short. Returns whether the order changed, and the time of the job after it.",
    input: {},
    readOnly: false,
    run: async (workspace) => {
      const edit = cutOrderEdit(workspace.history.document);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      return {
        changed: edit !== null,
        time: await (workspace.work ?? inlineWork).run("time", {
          document: leanDocument(workspace.history.document),
          machines: workspace.machines?.() ?? [],
        }),
      };
    },
  }),
  tool({
    name: "set_guides",
    title: "Set the guides of the rulers",
    description:
      "Sets the guides across the artboard, all of them at once, as the rulers place them: x for a vertical line at x mm, y for a horizontal one at y mm; moves and new shapes snap to them. An empty list takes them away. get_document lists those there are.",
    input: {
      guides: z
        .array(
          z.object({
            axis: z.enum(["x", "y"]),
            at: z.number().describe("The place in mm"),
          }),
        )
        .max(MAX_GUIDES),
    },
    readOnly: false,
    run: (workspace, { guides }) => {
      step(
        workspace,
        guides.length === 0 ? "Clear the guides" : "Set the guides",
        [{ type: "set-guides", guides }],
      );
      return { guides: guides.length };
    },
  }),
];
