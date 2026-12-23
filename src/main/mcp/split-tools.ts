/**
 * The tool that splits a part larger than the machine into pieces that join.
 */

import { z } from "zod";
import { MACHINES, type Machine } from "../../shared/document/machines.ts";
import { DocumentError, MAX_KERF } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { SEAM_JOINTS } from "../../shared/document/seam.ts";
import { splitStart } from "../../shared/document/split-ask.ts";
import {
  cutPictures,
  type MadePiece,
  type SplitEdit,
  splitEdit,
} from "../../shared/document/split-edit.ts";
import {
  LEAST_FINGERS,
  LEAST_PIECE,
  type SplitPlan,
  seamsToGlue,
  splitPlan,
} from "../../shared/document/split-part.ts";
import { libraryOf, modulesHere } from "./material-help.ts";
import { whyNoPicture } from "./picture-help.ts";
import { definedOf, hundredth, mm, showPlateIn, step } from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The seams of a plan as an answer gives them, in mm from the left or the top edge of the part. */
function seamsOf(plan: SplitPlan) {
  const { x, y } = plan.box;
  return plan.seams.map((seam) => {
    const from = seam.axis === "x" ? x : y;
    return {
      seam: seam.id,
      runs: seam.axis === "x" ? "up and down" : "across",
      at: hundredth(seam.at - from),
      from: Math.ceil((seam.from - from) * 10) / 10,
      to: Math.floor((seam.to - from) * 10) / 10,
      tabs: seam.tabs.length,
      joins: [seam.before, seam.after],
    };
  });
}

/** What the user should hear of a plan, in words for the agent. */
function notesOf(plan: SplitPlan, numbers: readonly string[]): string[] {
  const { plain, gaps } = seamsToGlue(plan);
  return [
    ...(plan.joint === "straight" || plan.joint === "fingers"
      ? ["The seams don't hold by themselves: the user glues them."]
      : []),
    ...(plain.length > 0
      ? [
          `Seam ${plain.join(", ")} has no room for a tab anywhere: it is straight, to be glued, best with a strip across the back.`,
        ]
      : []),
    ...(gaps.length > 0
      ? [
          `Seam ${gaps.join(", ")} passes a place too narrow for a tab as well, which is glued there.`,
        ]
      : []),
    ...(numbers.length > 0
      ? [
          `${numbers.join(", ")} keeps its shape but not the numbers that it was drawn from.`,
        ]
      : []),
  ];
}

/** The pictures of the pieces cut to what each shows, which the window does, as steps after those of the split. */
async function picturesCut(
  workspace: Workspace,
  made: SplitEdit,
): Promise<Operation[]> {
  const document = workspace.history.document;
  const cut = await cutPictures(document, made, async (request, shown) => {
    if (!workspace.geometry) {
      throw new DocumentError(
        "A picture lies on the part, which the window of Promptline cuts along the seams: this takes the window.",
      );
    }
    const answer = await workspace.geometry(request, shown);
    if (answer && "unavailable" in answer) {
      throw new DocumentError(
        `A picture on the part couldn't be cut: ${whyNoPicture(answer.unavailable)}.`,
      );
    }
    return answer;
  });
  if (workspace.history.document !== document) {
    throw new DocumentError(
      "The drawing changed while the pictures were cut, so nothing was split: ask again.",
    );
  }
  return cut;
}

export const SPLIT_TOOLS: readonly Tool[] = [
  tool({
    name: "split_part",
    title: "Split a part into pieces that join",
    description: `Splits a part to cut that is larger than the machine takes, which check_document calls too-large, into as few pieces as fit its bed less a margin, as one step: a sign, a shelf, a ring. width and height ask for smaller pieces, such as to post them. The seams run up and down or across where they hurt least: beside holes, letters and small engravings, straight through the material, never along an edge. joint: puzzle (round knobs, the default from 1 mm of material on, which hold without glue and neither tear plywood nor crack acrylic), dovetail (holds without glue too), fingers (a comb to glue, from ${LEAST_FINGERS} mm on) or straight (to glue, for paper and foil). The seams make up for the kerf of the material, unless the layer has a kerf, which the export makes up for (kerfBy). What is engraved, scored, printed or cut on the part goes on across the seams; holes, layers, processes, tabs and values stay. Each piece is a group with a number, such as Sign 1/3, counted as one reads the part, on the part's plate and new ones after it; an artboard larger than the machine becomes its bed; in the 3D assembly the pieces take the place of the part. With plan: true, only says what it would make: do so first where the user cares where the seams lie, and move one by its number with seams. Where it refuses, tell the user why and don't split the part with other tools. Returns the pieces (group, the id that names a piece with all that lies on it in later calls; id, its outline as list_parts gives it; plate, counted from 1; x, y, width, height), the seams (which way each runs, at how many mm from the left or the top edge of the part, the range from–to that it can move in, its tabs, the numbers of the pieces on its two sides) and notes to pass on to the user.`,
    input: {
      part: z
        .string()
        .min(1)
        .describe(
          "The id or name of the part as list_parts gives it, of its outline or of its group, whose largest part it takes",
        ),
      joint: z
        .enum(SEAM_JOINTS)
        .optional()
        .describe("How the pieces join, as the material suits unless given"),
      seams: z
        .array(
          z.object({
            seam: z
              .string()
              .min(1)
              .describe("The number of the seam, counted from 1, as plan says"),
            at: mm(
              "Where it goes: from the left edge of the part for a seam up and down, from its top edge for one across",
            ),
          }),
        )
        .max(40)
        .optional()
        .describe(
          "The seams that the user wants elsewhere; the others stay where they hurt least",
        ),
      width: mm(
        "The width of the largest piece, that of the bed less the margin unless given",
      )
        .min(LEAST_PIECE)
        .optional(),
      height: mm(
        "The height of the largest piece, that of the bed less the margin unless given",
      )
        .min(LEAST_PIECE)
        .optional(),
      margin: mm("The space kept free to the edges of the bed, 3 unless given")
        .min(0)
        .max(100)
        .optional(),
      kerf: mm(
        "The width of the cut that the seams make up for, that of the drawing's material unless given",
      )
        .min(0)
        .max(MAX_KERF)
        .optional(),
      plan: z
        .boolean()
        .optional()
        .describe(
          "Whether to only say what it would make, changing nothing; false unless given",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      { part, joint, seams = [], width, height, margin, kerf, plan: only },
    ) => {
      const document = workspace.history.document;
      const start = splitStart(
        document,
        libraryOf(workspace),
        modulesHere(workspace),
        workspace.machines?.() ?? [],
        MACHINES[0] as Machine,
      );
      const plan = splitPlan(document, part, {
        ...start,
        ...definedOf({ joint, margin, width, height }),
        ...(kerf === undefined ? {} : { kerf: () => kerf }),
        moved: Object.fromEntries(seams.map(({ seam, at }) => [seam, at])),
      });
      const strange = seams.find(
        ({ seam }) => !plan.seams.some(({ id }) => id === seam),
      );
      if (strange) {
        throw new DocumentError(
          `There is no seam ${strange.seam}: the part takes ${plan.seams.length}, counted from 1.`,
        );
      }
      const made = splitEdit(document, plan, margin);
      const answer = {
        part: {
          name: plan.part.name,
          width: hundredth(plan.box.width),
          height: hundredth(plan.box.height),
        },
        ...(plan.machine ? { machine: plan.machine.name } : {}),
        largest: {
          width: hundredth(plan.most.width),
          height: hundredth(plan.most.height),
        },
        joint: plan.joint,
        kerf: plan.kerf,
        kerfBy: plan.kerfBy,
        seams: seamsOf(plan),
        notes: notesOf(plan, made.numbers),
      };
      const pieces = made.pieces.map((piece) => ({
        number: piece.number,
        name: piece.name,
        width: hundredth(piece.box.width),
        height: hundredth(piece.box.height),
        plate: piece.plate + 1,
        ...(piece.turned ? { turned: true } : {}),
      }));
      if (only) {
        return { planned: true, ...answer, pieces };
      }
      const pictures = await picturesCut(workspace, made);
      step(workspace, made.label, [...made.operations, ...pictures]);
      showPlateIn(workspace, (made.pieces[0] as MadePiece).plate);
      return {
        ...answer,
        pieces: pieces.map((piece, at) => {
          const { group, id, box } = made.pieces[
            at
          ] as (typeof made.pieces)[number];
          return {
            ...piece,
            group,
            id,
            x: hundredth(box.x),
            y: hundredth(box.y),
          };
        }),
      };
    },
  }),
];
