/**
 * The tools that show the design in 3D, its pictures and those of the finished product, and
 * what changed in SolidCraft.
 */

import { z } from "zod";
import { MAX_VIEW_TITLE } from "../../shared/chat-log.ts";
import {
  MAX_ASSEMBLY_PARTS,
  MAX_JOINTS,
} from "../../shared/document/assembly.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { textOf } from "../../shared/i18n.ts";
import { problemText } from "../../shared/solid/check.ts";
import { modelReport, solidModel } from "../../shared/solid/model.ts";
import { MOST_PIXELS } from "../../shared/solid/product.ts";
import { takeOver } from "../../shared/solid/take-over.ts";
import {
  LOOKS,
  MAX_SECONDS,
  MIN_SECONDS,
  MOVE_SECONDS,
  ORBIT_SECONDS,
  STEP_SECONDS,
} from "../../shared/solid/views.ts";
import { buildSummary, type JointAt } from "../solidcraft/build.ts";
import { libraryOf } from "./material-help.ts";
import {
  bareWords,
  drawnStills,
  jointAt,
  lackingTexts,
  lastChecks,
  MEND_LACKING,
  markAnswer,
  noLayersHiddenForViews,
  noModelGaps,
  plannedStills,
  refusedFor,
  STILL_PIXELS,
  stillShape,
  viewChecks,
} from "./model-stills.ts";
import { madeProduct, PRODUCT_INPUT } from "./product-pictures.ts";
import { jobKey, solidcraftJob, waitForSolidcraft } from "./solid-jobs.ts";
import { step } from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

/**
 * Refuses a view of the model that the last build showed lacking what the user makes,
 * while the design is still the one built: the agent took nine pictures of a model
 * whose back lacked its picture, which the guide then refused one by one.
 */
function noKnownLack(solidcraft: object, document: Document): void {
  const last = lastChecks.get(solidcraft);
  const lacking =
    last?.document === document ? lackingTexts(last.problems) : [];
  if (lacking.length > 0) {
    throw new DocumentError(
      `The last build of this design lacks what the user makes, as its check says: ${lacking.join(" ")} A view of it can't go into a guide, and the user wants the model whole. Mend it first: ${MEND_LACKING} Then build again, or take the view, which builds anew.`,
    );
  }
}

/** The most pictures of one call of render_3d, as many as the steps of a long guide. */
export const MAX_STILLS = 40;

export const MIN_STILL_PIXELS = 480;

export const MAX_STILL_PIXELS = 2400;

export const SOLID_TOOLS: readonly Tool[] = [
  tool({
    name: "read_from_solidcraft",
    title: "Read the changes back from SolidCraft",
    description:
      "Reads the design back from SolidCraft as the user changed it there: each part that build_in_solidcraft built, from the face of its laser side, against its outline on its plate (same; changed, with how far it lies off and its area, holes and box before and after; gone, where SolidCraft has no body of its name; unread), and each body that the user made there, with its size and how thick it is. Use it when the user says they changed something in SolidCraft, such as a size, a hole or a new part. Where SolidCraft takes longer than five minutes, it answers running, and wait_for_solidcraft waits for its answer; while SolidCraft is busy with something else, it fails at once and says what runs. Without apply it changes nothing: tell the user what changed and ask before you take it over. With apply it takes the changes into the plates in one step of the history, which undo takes back: the outline and holes of each changed part in place of its old ones where they lie on its plate, its engravings as they are, its placement and joints following; each new part as thick as the material on a new plate. A part whose path holds other parts too stays as it is, and so does a new part of another thickness: say so. Returns the parts, the new ones, and with apply what it replaced, added and kept.",
    input: {
      apply: z
        .boolean()
        .optional()
        .describe("Whether to take the changes into the plates"),
    },
    readOnly: false,
    run: async (workspace, { apply: taking }) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      const document = workspace.history.document;
      const solid = workspace.solidcraft;
      return solidcraftJob(
        solid,
        "read_from_solidcraft",
        jobKey(document, taking ?? false),
        async () => {
          const read = await solid.readBack(document);
          const parts = read.parts.map(({ loops: _loops, ...part }) => part);
          const added = read.added.map(({ loops: _loops, ...part }) => part);
          if (!taking) {
            return { parts, added, thickness: read.thickness };
          }
          // What the user changed in Promptline while SolidCraft read goes first.
          if (workspace.history.document !== document) {
            throw new DocumentError(
              "The design changed while SolidCraft read it back: call read_from_solidcraft again.",
            );
          }
          const taken = takeOver(
            document,
            read.parts,
            read.added,
            read.thickness,
            "SolidCraft",
          );
          if (taken.operations.length > 0) {
            step(
              workspace,
              "Take over the changes from SolidCraft",
              taken.operations as Operation[],
            );
          }
          return {
            parts,
            added,
            replaced: taken.replaced,
            made: taken.added,
            kept: taken.kept,
            ...(taken.plate === null ? {} : { plate: taken.plate + 1 }),
          };
        },
      );
    },
  }),
  tool({
    name: "show_3d",
    title: "Show the model in 3D in the chat",
    description: `Shows the user the model in 3D in the chat, in the window and on the phone: a picture, or an animation as a GIF, of SolidCraft's window, the model cut out of it, with each engraving on its face. Use it whenever the user asks how the design looks in 3D, such as "how does it look assembled" (no more), "how does it look with the lid opened as far as it goes" (pose Lid at max), "show me animated how the lock opens and then the lid" (moves: first Lock to max, then Lid to max), "turn it once round" (orbit), "slower" (the same again with more seconds), "show it exploded" (apart) or "show me how to put it together" (steps: the parts come one after another, as place_parts placed them). It shows the design as it is: where it changed since the last build, it builds it anew first, which takes a while, and gives the problems of that build's check; mend those before you show more. A view that takes longer than five minutes, as one whose build is of a hundred parts and more, answers running with how far it came: tell the user, and wait_for_solidcraft waits for it; while SolidCraft is busy with something else, it fails at once and says what runs. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a view, and a view refuses while layers that you hid yourself stay hidden. Only where the user asks in so many words for views without them, give their words in bare, which leaves them out of the view alone; never on your own, such as for a clearer view. The joints are those of set_joints, by their names; min and max are as far as each goes. The title says what it shows, in the user's language, over the picture. For the pictures of an assembly guide, the views of its steps are quicker: make_assembly_guide draws them all in its own call in Promptline itself, without a build. Where the user asks for pictures of SolidCraft, show each step with parts (all placed up to that step: 2 for the first two placed, and so on) and focus (the parts that the step adds), without a look: the camera then aims at the new parts from where they show best, comes close to them with what lies round them, looks inside through the walls that hide them, such as at a lock inside the box, shown see-through, and outlines them in blue; give make_assembly_guide each still as the picture of its step. Place the parts with place_parts in the order that one assembles them, so that each step adds the next. It takes no view of a design whose last build lacks what the user makes, a part or the back of one, and a view whose build finds that says so in guide. Returns a picture of the first frame, how many frames the view has, its file, a JPEG of its first frame (still), which make_assembly_guide takes as a picture, and the build where it made one, with how many parts it built anew and how many it kept as the last build made them.`,
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the view shows, in the user's language"),
      look: z
        .enum(LOOKS)
        .optional()
        .describe("From where the camera looks; front-right unless given"),
      pose: z
        .array(jointAt)
        .max(MAX_JOINTS)
        .optional()
        .describe("Where joints stand, as the view starts; 0 for the others"),
      moves: z
        .array(z.array(jointAt).min(1).max(MAX_JOINTS))
        .max(12)
        .optional()
        .describe(
          "Where joints move, one move after another, as an animation; each moves its joints together",
        ),
      orbit: z
        .boolean()
        .optional()
        .describe(
          "Whether the camera goes once round the model, as an animation",
        ),
      apart: z
        .boolean()
        .optional()
        .describe("Whether the parts show apart, as an exploded view"),
      steps: z
        .boolean()
        .optional()
        .describe(
          "Whether the parts come one after another, as an animation that guides the assembly",
        ),
      parts: z
        .number()
        .int()
        .min(1)
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "How many parts show, in the order that place_parts placed them, such as the parts of the first steps of an assembly guide; all unless given",
        ),
      focus: z
        .array(z.number().int().min(1).max(MAX_ASSEMBLY_PARTS))
        .min(1)
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "The parts that a step of an assembly guide adds, by their places from 1 in the order that place_parts placed them, such as [3] or [5, 6], within parts: the camera aims at them from where they show best, unless look is given, comes close to them with what lies round them, shows the parts that hide them see-through, as a look inside the box at a lock, and outlines them in blue in a picture",
        ),
      seconds: z
        .number()
        .min(MIN_SECONDS)
        .max(MAX_SECONDS)
        .optional()
        .describe(
          `How long each move, the turn round the model or each part of steps takes, in seconds: ${MOVE_SECONDS}, ${ORBIT_SECONDS} and ${STEP_SECONDS} unless given; more is slower. The user can also set the tempo of an animation from 0.25× to 4× with the slider under it in the chat, in the window and on the phone, without asking you; where they ask for one slower or faster, show it again with more or fewer, and mention the slider`,
        ),
      bare: z
        .string()
        .min(8)
        .max(300)
        .optional()
        .describe(
          "Only where the user asked in so many words for views without the engravings and pictures on the parts: the words of that ask, as the user wrote them in the chat. The view leaves them out, and the design stays as it is; without it, every view shows them, as the user makes the piece. Never on your own, such as for a clearer view",
        ),
    },
    readOnly: true,
    run: async (
      workspace,
      {
        title,
        look,
        pose,
        moves,
        orbit,
        apart,
        steps,
        seconds,
        parts,
        focus,
        bare,
      },
    ) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      const beyond = (focus ?? []).filter((place) => place > (parts ?? place));
      if (beyond.length > 0) {
        throw new DocumentError(
          `focus names part ${beyond.join(", ")}, which the view doesn't show: parts shows the first ${parts}. Give parts at least as many as the last part of focus.`,
        );
      }
      noLayersHiddenForViews(workspace);
      noModelGaps(workspace, "A view");
      noKnownLack(workspace.solidcraft, workspace.history.document);
      if (bare !== undefined && !workspace.said?.(bare)) {
        throw new DocumentError(
          `The user didn't write "${bare}" in the chat. Views show the engravings and pictures, as the user makes the piece, unless the user asks in so many words for views without them: leave them in, and the design as it is.`,
        );
      }
      const byName = (list: readonly { joint: string; at: JointAt }[]) =>
        Object.fromEntries(list.map((each) => [each.joint, each.at]));
      const viewed = workspace.history.document;
      const solid = workspace.solidcraft;
      const asked = {
        title,
        look,
        pose,
        moves,
        orbit,
        apart,
        steps,
        seconds,
        parts,
        focus,
        bare,
      };
      return solidcraftJob(
        solid,
        "show_3d",
        jobKey(viewed, asked),
        async () => {
          const shown = await solid.view(
            viewed,
            {
              look: look ?? (focus ? null : "front-right"),
              pose: byName(pose ?? []),
              moves: (moves ?? []).map(byName),
              orbit: orbit ?? false,
              apart: apart ?? false,
              steps: steps ?? false,
              seconds: seconds ?? null,
              upTo: parts ?? null,
              focus: focus ?? [],
              pictures: bare === undefined,
            },
            title,
          );
          if (shown.built) {
            lastChecks.set(solid, {
              document: viewed,
              problems: shown.built.problems,
            });
          }
          // The agent gives a picture of a view by its file or by its still.
          const checked = lastChecks.get(solid)?.problems ?? [];
          viewChecks.set(shown.file, checked);
          viewChecks.set(shown.still, checked);
          const lacking = lackingTexts(checked);
          return {
            image: shown.view.still,
            type: "image/jpeg",
            files: [shown.still],
            text: JSON.stringify({
              shown: shown.view.kind,
              frames: shown.view.frames,
              file: shown.file,
              still: shown.still,
              ...(shown.built
                ? {
                    built: {
                      summary: buildSummary(shown.built, textOf("en")),
                      parts: shown.built.parts,
                      rebuilt: shown.built.rebuilt,
                      kept: shown.built.kept,
                      refused: shown.built.refused,
                      problems: shown.built.problems.map((problem) =>
                        problemText(problem, textOf("en")),
                      ),
                    },
                  }
                : {}),
              ...(lacking.length > 0
                ? {
                    guide: `This view can't go into a guide, as the model lacks what the user makes: ${lacking.join(" ")} Mend it first: ${MEND_LACKING}`,
                  }
                : {}),
            }),
          };
        },
      );
    },
  }),
  tool({
    name: "wait_for_solidcraft",
    title: "Wait for SolidCraft",
    description:
      "Waits for what SolidCraft does for the chat, for at most five minutes: a call of build_in_solidcraft, show_3d, read_from_solidcraft or assemble_parts with solidcraft that answered running, as SolidCraft went on with it. Returns the answer of that call once SolidCraft is done, as the call would have given it, or that it still runs and how far it came, such as how many parts it built: then tell the user how far it is and wait again. Also waits for a build that the user started in Promptline's window.",
    input: {},
    readOnly: true,
    run: async (workspace) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      return waitForSolidcraft(workspace.solidcraft);
    },
  }),
  tool({
    name: "render_3d",
    title: "Render 3D pictures of the model",
    description: `Renders 3D pictures of the model in Promptline itself, without SolidCraft, in well under a second: the parts of list_parts where place_parts placed them, each as thick as the material, with what is engraved, scored or printed on its faces, on a white floor, lit from above with soft shadows so that the depth of the piece shows, their edges drawn in a fine line. It is for single pictures and previews, such as a step or the piece apart to show the user, or a view to look at before a guide takes it: the pictures of an assembly guide come with the guide itself, as make_assembly_guide draws the view of each step in the same call, by the same fields, so never take them here one by one or all first. Each picture with parts (how many show, in the order of place_parts: 2 for the first two placed, and so on; all unless given) and focus (the parts that a step adds), without a look, is as clear as a guide to assembling furniture: the new parts show in a muted blue, lifted out of their place along the way that they go in, with slim arrows to where they go, in the sober style of a technical manual; the camera aims at them from where they show best and comes close to them with what lies round them, and the parts that hide them show see-through. Place the parts with place_parts in the order that one assembles them, so that each step adds the next: it refuses to lift a new part out through parts placed before it, as it goes in only through them, and names the order of place_parts that puts it in before them, or show it in place with lift false. Other pictures: apart for an exploded view, pose for the joints of set_joints, look for a camera of its own. Never draw such pictures yourself with shapes and render_preview: this tool and the views of a guide draw them. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a picture, and it refuses while layers that you hid yourself stay hidden; only where the user asks in so many words for pictures without them, give their words in bare. The window of Promptline draws them, so it takes it open. Returns a sheet of all the pictures, numbered, to look at, and for each its file, which make_assembly_guide and the tools of pictures take, with the parts that it shows new and those that it shows see-through.`,
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the pictures show, in the user's language"),
      pictures: z
        .array(
          stillShape(
            "How many parts show, in the order that place_parts placed them; all unless given",
          ),
        )
        .min(1)
        .max(MAX_STILLS),
      pixels: z
        .number()
        .int()
        .min(MIN_STILL_PIXELS)
        .max(MAX_STILL_PIXELS)
        .optional()
        .describe(
          `The width of each picture in pixels, its height three quarters of it; ${STILL_PIXELS} unless given`,
        ),
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, { title, pictures, pixels, bare }) => {
      const { reasons, planned } = plannedStills(
        workspace,
        pictures.map((still, at) => ({ label: `picture ${at + 1}`, still })),
        bare,
        "A picture",
      );
      if (!planned) {
        throw refusedFor(reasons, "The pictures wait");
      }
      const width = pixels ?? STILL_PIXELS;
      const drawn = await drawnStills(planned, width);
      return {
        image: drawn.sheet,
        type: "image/jpeg",
        files: drawn.files,
        text: JSON.stringify({
          title,
          pictures: drawn.shown,
          note: `The sheet shows the ${drawn.files.length === 1 ? "picture" : `${drawn.files.length} pictures`} small, numbered; each file is the picture at ${width} pixels, which make_assembly_guide and the tools of pictures take.`,
        }),
      };
    },
  }),
  tool({
    name: "render_product",
    title: "Render product pictures and animations",
    description: `Renders product pictures and animations of whatever the user sells, from the drawing as it is, in Promptline itself, without SolidCraft and without an AI model, for their shop and Instagram before the first one is made, as a maker photographs what they sell. It chooses by itself what the design is made into, from the machine, the material and the drawing, and made_into says another: plates put together; a mug, a tumbler, a bottle, a glass or a stemmed wine glass with the design round it, printed in its colours, engraved to the bright steel or frosted in clear glass; a crystal with its points inside, on a lit base with stand; a canvas on its frame or an aluminium picture on the wall; one flat piece as cut, such as a sign, a tag, a bauble or a coaster, standing or on the wall; and a clear acrylic that glows in its lit base, with its light off where lit is false. body, color, height, stand, light and the like say what the drawing doesn't, only as the user said it. A piece of plates shows in the colour and grain of its material (one of the user's own by its name, else birch plywood), its engravings and scores burnt in, light on slate, its prints in their colours, its cut edges dark, in the soft light of a studio with a soft shadow and a gentle contact shadow where it stands; on white, on light grey with a soft gradient, dark, on a wall (for what hangs), or clear (a PNG), and what glows in the dark unless given; no arrows, no edges drawn, no colours of a guide. Use it when the user asks for product photos, a mockup, pictures for a shop, a post or a story, how the mug, the glass or the lamp will look, a picture on white, a turntable, a spinning or rotating view, or an animation of the piece coming together; render_3d and the views of a guide make the sober pictures of steps instead. A picture (jpeg or png) takes a moment, up to ${MOST_PIXELS.picture} pixels; a turntable or an assembly as a GIF (or a webm or mp4 video, as Instagram takes it) takes a few seconds to a minute, its frames drawn one after another while the chat shows how far it is. An assembly brings the parts in, one after another, in the order of place_parts, each the way that it goes in; place the parts in the order that one assembles them. The engravings and pictures belong to the model, as the user makes it: never hide a layer for a picture, and it refuses while layers that you hid yourself stay hidden; only where the user asks in so many words for pictures without them, give their words in bare. A piece of several parts waits, as render_3d does, until the parts that the laser cuts are placed and those that move have their joints; anything else needs no place_parts. The window of Promptline draws it, so it takes it open. The chat shows the file on a card with Download, as a guide: tell the user that it is there. Returns a small picture of it to look at (of an assembly its end), its file of the chat, its name, format, size in pixels, the frames and seconds of an animation, its bytes and how long it took.`,
    input: PRODUCT_INPUT,
    readOnly: true,
    run: (workspace, args) => madeProduct(workspace, args),
  }),
  tool({
    name: "offer_3d_view",
    title: "Offer the 3D model to turn",
    description:
      "Puts the design as a 3D model in the chat for the user to turn themselves, in the window and on the phone: an entry with a button that opens Promptline's own 3D view, which needs no SolidCraft. The model is the parts of list_parts where place_parts placed them, or all of them flat as on their plates while none is placed, each as thick as the material, its holes through it, with what is engraved, scored or printed on its faces as the plates show it, on its laser side and on its back where place_parts gave one. The user turns it with a drag or one finger, zooms with the wheel or two fingers, moves it with a right drag or two fingers, pulls the parts apart with a slider, moves each joint of set_joints with a slider of its own, and Reset View brings the view back; while it stays open, it follows the design as it changes. Offer it once the parts are placed or built, after you changed how they go together, and whenever the user asks to look at the model themselves, to turn it or to take it apart; show_3d makes pictures and animations of SolidCraft instead. The title says what it shows, in the user's language. Returns what the user sees: how many parts, whether they are assembled or lie flat, the size of the model in mm along x, y and z, the thickness and whether the material says it, each face with marks and which way it faces, the joints with how far each moves and the parts that it moves, and marks: what the assembled piece covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do; none where all show or the parts lie flat.",
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .describe("What the model shows, in the user's language"),
    },
    readOnly: true,
    run: (workspace, { title }) => {
      if (!workspace.offerModel) {
        throw new DocumentError(
          "This client shows no 3D view: the window of Promptline and its phone do.",
        );
      }
      const model = solidModel(
        workspace.history.document,
        libraryOf(workspace),
      );
      if (model.parts.length === 0) {
        throw new DocumentError(
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
        );
      }
      workspace.offerModel(title);
      return {
        offered: title,
        ...modelReport(model),
        ...markAnswer(workspace.history.document),
      };
    },
  }),
];
