/** The tool that makes a picture go all the way round a cup, its ends joined. */

import { z } from "zod";
import {
  cupOf,
  isRotary,
  ROTARIES,
  unrolledWidth,
} from "../../shared/document/cup.ts";
import { firstFreeName } from "../../shared/document/free-name.ts";
import { type Cup, DocumentError } from "../../shared/document/model.ts";
import { asItCame } from "../../shared/document/ppi.ts";
import { estimateOf } from "../../shared/picture-models.ts";
import { PICTURE_STYLES } from "../../shared/picture-styles.ts";
import { WRAP_EDGES, WRAP_JOINS } from "../../shared/wrap/plan.ts";
import type { Made } from "../picture-jobs.ts";
import { pictureUrl } from "../pictures.ts";
import { MAX_WISH, wrapPictures } from "../wrap-job.ts";
import { wrapStep } from "../wrap-place.ts";
import { whyEnded } from "./asked.ts";
import { libraryOf, modulesIn } from "./material-help.ts";
import { chatPicture, drawingPicture } from "./picture-help.ts";
import { mm, shownPlate, step } from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The cup that a call names, or that the artboard lies round, and how high the print is along it. */
function cupAsked(
  workspace: Workspace,
  {
    top,
    bottom,
    length,
    handle,
  }: {
    readonly top?: number | undefined;
    readonly bottom?: number | undefined;
    readonly length?: number | undefined;
    readonly handle?: number | undefined;
  },
): { readonly cup: Cup; readonly length: number } {
  const { artboard } = workspace.history.document;
  const round = isRotary(artboard.machine) ? cupOf(artboard) : null;
  if (top === undefined && !round) {
    throw new DocumentError(
      "The artboard lies round no cup: give top, the diameter of the cup, and length, how high the print is along it; ask the user for them where they didn't say.",
    );
  }
  const high = length ?? (round ? artboard.height : undefined);
  if (high === undefined) {
    throw new DocumentError(
      "Give length, how high the print is along the cup, in mm.",
    );
  }
  return {
    cup:
      top === undefined
        ? {
            top: (round as Cup).top,
            bottom: bottom ?? (round as Cup).bottom,
            handle: handle ?? (round as Cup).handle,
          }
        : { top, bottom: bottom ?? top, handle: handle ?? 0 },
    length: high,
  };
}

/** A picture of the drawing or of the chat as a data URL. */
function pictureOf(workspace: Workspace, ref: string): string {
  const drawn = drawingPicture(workspace.history.document, ref);
  return drawn ? asItCame(drawn) : chatPicture(workspace, ref).url;
}

export const WRAP_TOOLS: readonly Tool[] = [
  tool({
    name: "make_wrap_picture",
    title: "Make a picture that goes all the way round a cup",
    description:
      'Makes a picture that goes all the way round a cup, a glass, a tumbler or a bottle, whose ends join so that nobody sees where it begins, for "ein Rundum-Bild für die Tasse", "a print all round the glass" or "seamless": use it for that, never generate_pictures, whose pictures have a left and a right edge. It has the picture model paint a stretch of a panorama for how round and how high the print is, joins its ends here on the computer where that is good enough, else has the picture model paint what lies between them, and measures the join. With picture, it joins the ends of that one and makes no new one; prompt then says in a few words what it shows. The cup is that of the artboard unless top, bottom, length and handle name one, as set_cup takes them. The motif comes on the front and the join on the back; with a handle, the motif comes across from it and the picture ends on both its sides. It answers at once with a job, as generate_pictures does, and takes two to five minutes: end the turn and say that it comes, unless this turn needs it (wait_for_pictures). Then Promptline lays the artboard round the cup and the picture round it, exactly as wide, below what else lies there and in the place of one that went round before; with place false, it stays in the chat. The chat tells the user how the ends join, and wait_for_pictures tells you as join: visible, whether somebody who looks for it still sees it, by whom it was joined (own: it ran on already, here, model), and shown, the share of its height that is left. Say so honestly and offer another try where it is visible. Never crop, stretch or move such a picture. Returns the job, the width and height in mm, and what the picture model costs at most in US dollars, where a key pays.',
    input: {
      prompt: z
        .string()
        .trim()
        .max(MAX_WISH)
        .optional()
        .describe(
          "What the picture shows, its style and its colours, as the user wishes it; how it goes round is added",
        ),
      picture: z
        .string()
        .optional()
        .describe(
          "The id or the name of a picture of the drawing, or the path of a picture of the chat, whose ends are joined",
        ),
      from: z
        .array(z.string())
        .max(3)
        .optional()
        .describe(
          "Pictures of the drawing or of the chat that a new picture starts from, such as a photo of the user's dog that it shows",
        ),
      top: mm("The diameter of the cup at the top of the print")
        .positive()
        .optional(),
      bottom: mm("The diameter at its bottom; the top's for a straight cup")
        .positive()
        .optional(),
      length: mm("How high the print is along the cup").positive().optional(),
      handle: z
        .number()
        .min(0)
        .max(180)
        .optional()
        .describe(
          "The degrees round the cup that its handle takes, which stay free; 0 without one",
        ),
      machine: z
        .enum(ROTARIES)
        .optional()
        .describe(
          "The device with its rotary attachment; that of the artboard unless given, else the O1",
        ),
      edge: z
        .enum(WRAP_EDGES)
        .optional()
        .describe(
          "full fills the whole print, unless given; flowing ends it at the top and at the bottom in an organic outline on a clear ground, for a motif without hard edges",
        ),
      join: z
        .enum(WRAP_JOINS)
        .optional()
        .describe(
          "Who joins the ends: auto, unless given, this computer where that is good enough, else the picture model; here never asks the picture model; model always does, such as for another try",
        ),
      style: z
        .enum([...PICTURE_STYLES, "none"])
        .optional()
        .describe(
          "A style for the laser, as generate_pictures takes it; as the user chose under the chat unless given",
        ),
      place: z
        .boolean()
        .optional()
        .describe(
          "Whether it goes round the cup of the artboard once it is there, true unless given",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      {
        prompt = "",
        picture,
        from,
        machine,
        edge,
        join,
        style,
        place,
        ...sizes
      },
    ) => {
      if (!workspace.startWrap) {
        throw new DocumentError(
          "This client makes no pictures: only the chat of Promptline does.",
        );
      }
      const { cup, length } = cupAsked(workspace, sizes);
      const instead =
        picture === undefined
          ? undefined
          : drawingPicture(workspace.history.document, picture)?.id;
      const ask = {
        prompt,
        cup,
        length,
        machine,
        edge: edge ?? "full",
        join: join ?? "auto",
        style,
        ...(picture === undefined
          ? {}
          : { picture: pictureOf(workspace, picture), instead }),
        ...(from
          ? { from: from.map((each) => pictureOf(workspace, each)) }
          : {}),
      };
      const ready = (made: Made) => {
        const file = "files" in made ? made.files[0] : undefined;
        const generated = file && workspace.origin?.(file);
        if (!file || !generated || whyEnded(workspace) !== null) {
          return;
        }
        const { document } = workspace.history;
        const { label, operations } = wrapStep(
          document,
          {
            name: firstFreeName(document, "Round the cup"),
            src: pictureUrl(workspace.attachment?.(file) as Uint8Array),
            generated,
            cup,
            length,
          },
          {
            plate: shownPlate(workspace),
            machine,
            instead,
            modules: modulesIn(workspace),
            library: libraryOf(workspace),
          },
        );
        step(workspace, label, operations);
      };
      const started = workspace.startWrap(
        ask,
        place === false ? {} : { ready },
      );
      if ("refused" in started) {
        throw new DocumentError(started.refused);
      }
      const model = workspace.pictureModel?.();
      const estimate = model && estimateOf(model, wrapPictures(ask));
      return {
        job: started.job,
        width: unrolledWidth(cup),
        height: length,
        ...(estimate === undefined ? {} : { estimate }),
      };
    },
  }),
];
