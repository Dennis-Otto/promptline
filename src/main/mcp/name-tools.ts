/**
 * The tools of a name within the outline of a design, such as that of a family in a
 * round sign: which name stands where marked, so that a template asks for it, and
 * another drawn in its place by the picture model, in the same hand.
 */
import { z } from "zod";
import { MAX_LETTERING } from "../../shared/document/lettering.ts";
import {
  letteringAt,
  letterings,
  markAreaEdit,
} from "../../shared/document/lettering-edit.ts";
import { DocumentError, type Id } from "../../shared/document/model.ts";
import {
  LETTERING_DRAFTS,
  type LetteringHost,
  letteringAsk,
  letteringChosen,
} from "../lettering-job.ts";
import { idsOf, mm, step } from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** What a name drawn in a drawing needs of a workspace; a DocumentError where it makes no pictures. */
function nameHost(workspace: Workspace): LetteringHost {
  const { generate, attachment } = workspace;
  if (!generate || !attachment) {
    throw new DocumentError(
      "This client makes no pictures: only the chat of Promptline draws another name, with the picture model that the user chose under it.",
    );
  }
  return {
    document: () => workspace.history.document,
    generate,
    read: attachment,
    work: workspace.work,
    step: (label, operations) => {
      step(workspace, label, operations);
    },
    keep: workspace.nameLists?.keep,
  };
}

/** Another name on its way: its job, or where the workspace has no jobs, what came. */
export async function drawName(
  workspace: Workspace,
  ask: { readonly id: Id; readonly text: string; readonly count?: number },
): Promise<Record<string, unknown>> {
  const { count, make, hooks } = await letteringAsk(nameHost(workspace), ask, {
    done: workspace.named,
  });
  if (workspace.pictureJobs) {
    return {
      id: ask.id,
      name: ask.text,
      job: workspace.pictureJobs.start(count, make, hooks),
      drafts: count,
    };
  }
  const made = await make();
  hooks.ready(made);
  if ("why" in made) {
    throw new DocumentError(`The picture model made no picture: ${made.why}`);
  }
  return { id: ask.id, name: ask.text, files: made.files };
}

/** The object whose name changes: the one named, else the only one of the drawing that holds one. */
function lettered(workspace: Workspace, ref: string | undefined): Id {
  const { document } = workspace.history;
  const all = letterings(document, ref ? idsOf(document, [ref]) : undefined);
  const [only] = all;
  if (!only || all.length > 1) {
    throw new DocumentError(
      only
        ? `Several designs hold a name to change: ${all
            .map(
              ({ id, lettering }) =>
                `${id} (${document.objects[id]?.name}, ${lettering.text})`,
            )
            .join(", ")}. Say which with id.`
        : "No design here holds a name to change: mark_name says which name stands where in its outline.",
    );
  }
  return only.id;
}

export const NAME_TOOLS: readonly Tool[] = [
  tool({
    name: "mark_name",
    title: "Mark the name in a design",
    description:
      "Marks the name within the outline of a design, such as that of a family in a round sign to cut, so that another can take its place while the rest stays as it is, whatever hand it is written in: no font has to look like it. The design is one outline, such as a picture made into a drawing with vectorize_picture; combine_shapes makes parts one first. text is what stands there now, and the box in mm on the artboard is where, all of its letters within it, taken from a preview of the drawing; where the name hangs in an opening of the design, such as the half of a ring below a bar, another may use all of that opening. change_name then draws another name there, and save_template keeps the design as a template that asks for the name. remove takes the mark away. One step. Returns the mark.",
    input: {
      id: z
        .string()
        .min(1)
        .describe("The id or name of the object, or of its group"),
      text: z
        .string()
        .min(1)
        .max(MAX_LETTERING)
        .optional()
        .describe("The name that stands there now, spelled as it is"),
      x: mm("The left edge of the name").optional(),
      y: mm("The top edge of the name").optional(),
      width: z.number().positive().optional().describe("Its width, in mm"),
      height: z.number().positive().optional().describe("Its height, in mm"),
      remove: z.boolean().optional().describe("Takes the mark away"),
    },
    readOnly: false,
    run: (workspace, { id, text, x, y, width, height, remove }) => {
      const { document } = workspace.history;
      const [object, ...more] = idsOf(document, [id]);
      if (!object || more.length > 0) {
        throw new DocumentError(
          "A name is marked in one outline: name one object, or make the parts of the design one shape with combine_shapes first.",
        );
      }
      if (remove) {
        const edit = markAreaEdit(document, object, null);
        if (edit) {
          step(workspace, edit.label, edit.operations);
        }
        return { id: object, removed: edit !== null };
      }
      if (
        text === undefined ||
        x === undefined ||
        y === undefined ||
        width === undefined ||
        height === undefined
      ) {
        throw new DocumentError(
          "Say which name stands there, as text, and where, as x, y, width and height in mm on the artboard.",
        );
      }
      const lettering = letteringAt(document, object, text, {
        x,
        y,
        width,
        height,
      });
      const edit = markAreaEdit(document, object, lettering);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      return { id: object, name: lettering.text };
    },
  }),
  tool({
    name: "change_name",
    title: "Change the name in a design",
    description: `Draws another name in a design in the place of the one that mark_name marked, or that came with a template: the picture model writes it by the same hand, as wide and joined to the design as the old one, and everything else keeps its edges. Runs in the background as a job, ${LETTERING_DRAFTS} drafts unless count says otherwise: the best of them takes the place of the outline in the drawing by itself once they are there, its round and straight edges exact, so vectorize and place nothing; the chat shows all of them, and the user takes another with Use This One. With picture, the path of one of these drafts that the user named, that one goes into the design at once. A picture model can misspell: ask the user to check the letters. Returns the job, or how many pieces the design has with the picture.`,
    input: {
      id: z
        .string()
        .optional()
        .describe(
          "The id or name of the design, where several of the drawing hold a name",
        ),
      name: z
        .string()
        .min(1)
        .max(MAX_LETTERING)
        .optional()
        .describe("The new name, spelled as it is to be written"),
      count: z.number().int().min(1).max(4).optional(),
      picture: z
        .string()
        .optional()
        .describe(
          "The path of a draft of this tool that the user chose, instead of a name",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, name, count, picture }) => {
      if ((name === undefined) === (picture === undefined)) {
        throw new DocumentError(
          "Give the new name, or a picture of a name that the user chose; one of them.",
        );
      }
      if (picture !== undefined) {
        const draft = workspace.nameOf?.(picture);
        if (!draft) {
          throw new DocumentError(
            "The chat has no such picture of a name: change_name makes them.",
          );
        }
        return {
          ...(await letteringChosen(nameHost(workspace), picture, draft)),
        };
      }
      return drawName(workspace, {
        id: lettered(workspace, id),
        text: name as string,
        ...(count === undefined ? {} : { count }),
      });
    },
  }),
];
