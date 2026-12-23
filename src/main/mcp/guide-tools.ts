/**
 * The tools that make an assembly guide and change it, with the pictures of its steps.
 */

import { z } from "zod";
import {
  changesText,
  chaptersOf,
  editedSteps,
  GUIDE_LIMITS,
  type GuideSource,
  type GuideStepEdit,
  type GuideStepSource,
  type GuideStepView,
  guideChanges,
  guideDesign,
  guideFileName,
  guideOverflow,
  guideParts,
  guidePlates,
  guideRefusals,
  heldSteps,
  keptChapters,
  partLettersOf,
} from "../../shared/assembly-guide.ts";
import { checkThickness } from "../../shared/document/check.ts";
import { boxOfIds } from "../../shared/document/measure.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { turnPicture, turnStepText } from "../../shared/document/turn-step.ts";
import { keptView } from "../../shared/guide-update.ts";
import type { SolidModel } from "../../shared/solid/model.ts";
import { guideLettering } from "../../shared/solid/part-letters.ts";
import type { Look } from "../../shared/solid/views.ts";
import { guidePage, guidePictureName, type ReadGuide } from "../guide-pdf.ts";
import { buildThickness } from "../solidcraft/build.ts";
import {
  cleared,
  crowdedSteps,
  type DrawnStills,
  filledChapters,
  firstPieces,
  guideGaps,
  guidePictureIn,
  guideRefusalText,
  guideStill,
  keptPictures,
  letterMismatchText,
  modelWhole,
  noLackingViews,
  noWrongFit,
  PIECE_VIEW,
  pieceDrawn,
  saidPictures,
  untakenParts,
  updatedGuide,
  updateText,
  type ViewedStep,
  viewedSteps,
  viewName,
  viewsSheet,
} from "./guide-views.ts";
import { libraryOf } from "./material-help.ts";
import {
  bareWords,
  checked,
  drawnStills,
  noModelGaps,
  type PlannedStills,
  plannedStills,
  refusedFor,
  STILL_PIXELS,
  stillShape,
} from "./model-stills.ts";
import { noUnchosenPictures } from "./picture-help.ts";
import { GROUPED, idsNamed } from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

export const GUIDE_TOOLS: readonly Tool[] = [
  tool({
    name: "make_assembly_guide",
    title: "Make an assembly guide",
    description:
      "Makes an assembly guide of the design as a PDF, detailed and easy to follow, which the chat offers the user to download and to open: a cover with the title, a picture (one of the chat, else the finished piece in 3D, which the guide draws itself where the parts are placed, so give none for that), how long it takes, how hard it is and how many parts and steps; a page of what the user needs, the tools and material to tick off and the parts, each with a letter, its outline, its count and its size in mm; a map of the plates as the laser cuts them, each part with its letter, to find it; then the numbered steps, each with its words, the parts that it takes by their letters with their outlines and how many of each it puts on, the parts that lie there from before faint, one or more pictures, which every step has, and a tip or a caution. The 3D pictures of the steps come in this same call: give each step that puts parts together a view, and the guide draws the views of all its steps at once in the window of Promptline, in seconds, as render_3d draws them: lit with soft shadows, the parts placed so far, the new parts of the step in a muted blue, lifted out of their place with arrows to where they go, the camera aimed at them. Place the parts with place_parts in the order that one assembles them, and give a view only focus, the parts that the step adds by their places in that order, such as [3] or [5, 6]: it shows the parts placed up to them. Of many new parts of one shape, as the profiles of a tyre, the picture lifts one, and a small new part shows large in a circle beside it, so put alike parts into one step. A guide of more than some twelve steps gets chapters, the assemblies of the piece, such as Undercarriage, Wheels, Cabin: give each step that begins one its chapter, and the cover shows them with the piece as each leaves it. Give a view parts, how many show, only where its step shows other parts than those, such as one that adds none or closes a part placed before the last; apart lays the parts out, pose stands the joints of set_joints. A view's picture comes first among the step's pictures; pictures adds pictures of the chat after it, such as a photo or a generated picture, and a step without a view needs one or more of them, such as the still of show_3d. Take the pictures of a guide this way, not with render_3d first. A step with a view takes the parts that it puts on from its view, and counts them, so leave its parts out or name them all, the parts that it puts on with those that it only names. The guide thinks along and checks the steps by their views before it draws: each part of the model in a part of the guide, each part put on by one step, the first whose picture shows it, each letter taken by a step, no part inside another, below the floor or touching none, as the fit of place_parts finds them, and each part held by the parts below it once the piece is whole; a step whose new parts hold only once a later part is on, as the outer ring of a wheel with its tyre, says on its own what to hold until then, by the letter of that part. Of the new pictures of a slideshow, only those that the user chose with Use This One go in, unless the user named them in the chat, whose words said then gives. Without parts, each group of the design is a part, else each object on a layer that is cut; where label_parts scored the letters onto the parts, the parts are those of the letters, in their order, each with its copies, given parts must give each part the letter that it carries, and the list of the parts says that the letters are scored on them. Write the steps short and plain, one action each, in the user's language, naming the parts by their letters, such as \"Glue side wall B into the slots of base A.\", and give the language. The chat shows the PDF with a button to download it, so tell the user that it is there. It refuses 3D pictures of a model whose check says that it lacks parts that the laser cuts, such as a hook glued in a lid, or the back of a part: place them, each on the part that it is glued on, or leave out with why what doesn't belong in the finished piece, such as a test cut, and take the pictures anew. Its views refuse as render_3d does: while layers that you hid yourself stay hidden, until the parts that the laser cuts are placed and those that move have their joints, without the engravings only by the user's words in bare, and where a step would lift a new part out through parts placed before it, as it goes in only through them, such as a windscreen after the bonnet that leaves it no room: put it in before them with the order of place_parts that the refusal gives, so that the steps go in the order that one can build them, or show it in place with lift false. A guide it refuses names every reason at once, each picture to take anew among them. A drawing with plates of two sides (set_plate_back) gets at its start a step for each that turns the blank over between its two jobs, with its picture, which Promptline writes in the guide's language: don't write it yourself. Returns its file, how many steps turn a blank over (turns), the steps that say what to hold (holds), those whose look would have shown the parts by their edges alone, which the guide shows from another side (turned; edit_assembly_guide keeps a look that the user asks for), and where steps have views a sheet of their pictures, numbered, to look at, with for each its step as the guide counts it, its file of the chat, and the parts that it shows new and see-through.",
    input: {
      title: z
        .string()
        .min(1)
        .max(120)
        .describe("The title, such as Box with a lid"),
      subtitle: z.string().max(200).optional(),
      intro: z
        .string()
        .max(2000)
        .optional()
        .describe("What it is and what it is for, a short paragraph"),
      language: z
        .enum(["en", "de"])
        .optional()
        .describe("The language of the headings, the user's; en unless given"),
      time: z
        .string()
        .max(40)
        .optional()
        .describe("How long it takes, such as 30 min"),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tools: z
        .array(z.string().min(1).max(120))
        .max(30)
        .optional()
        .describe(
          "The tools and material besides the parts, such as wood glue or sandpaper 240",
        ),
      picture: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat for the cover, such as a photo of the finished piece; without it, the guide draws the finished piece in 3D itself where its parts are placed, else the parts as they lie on the plates",
        ),
      parts: z
        .array(
          z.object({
            name: z.string().min(1).max(80),
            ids: z.array(z.string()).min(1).describe(GROUPED),
            count: z.number().int().min(1).max(999).optional(),
          }),
        )
        .max(GUIDE_LIMITS.parts)
        .optional()
        .describe(
          "The parts in the order of their letters A, B, C…, copies as one part, but parts that look alike and go to places of their own each as one, as the discs of a number lock for different digits; those of the letters that label_parts scored on the parts, else each group of the design, else each object cut, unless given",
        ),
      steps: z
        .array(
          z.object({
            text: z.string().min(1).max(1500),
            parts: z
              .array(z.string())
              .max(26)
              .optional()
              .describe(
                "The letters of the parts that the step takes; with a view, those that it puts on come from its view unless given, and given they name them all",
              ),
            view: stillShape(
              "How many parts show, in the order of place_parts; unless given, the parts placed up to the last part of focus, all without focus",
            )
              .optional()
              .describe(
                "The 3D picture of the step, which the guide draws in this call and puts first among its pictures: focus the parts that the step adds, as a picture of render_3d",
              ),
            pictures: z
              .array(z.string().min(1))
              .min(1)
              .max(GUIDE_LIMITS.pictures)
              .optional()
              .describe(
                `The paths of pictures of the chat that show the step, after the picture of its view: one or more where the step has no view, one at least of its own that no other step shows, such as a photo, a generated picture or the still of show_3d; ${GUIDE_LIMITS.pictures - 1} at most beside a view`,
              ),
            tip: z.string().max(500).optional(),
            warning: z.string().max(500).optional(),
            chapter: z
              .string()
              .min(1)
              .max(GUIDE_LIMITS.chapter)
              .optional()
              .describe(
                "The chapter that the step begins, such as Undercarriage, in the language of the guide; the steps after it belong to it until one begins another",
              ),
          }),
        )
        .min(1)
        .max(60),
      finish: z
        .string()
        .max(1000)
        .optional()
        .describe("What to do when it is done, such as how to care for it"),
      said: saidPictures,
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, args) => {
      if (!workspace.offerGuide) {
        throw new DocumentError(
          "This client makes no PDF: only the chat of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const thickness =
        buildThickness(document, libraryOf(workspace)) ??
        checkThickness(document);
      // The parts by the letters that label_parts scored on them, where it did.
      const lettering = guideLettering(document, thickness, args.parts);
      const parts = guideParts(document, lettering.parts, thickness);
      // Each reason at once: the agent tried seven times, mending one reason a time.
      const reasons: string[] = [];
      if (lettering.mismatches.length > 0) {
        reasons.push(
          letterMismatchText(lettering.mismatches, args.parts !== undefined),
        );
      }
      const check = (test: () => void) => checked(reasons, test);
      const empty = (args.parts ?? []).filter(
        (part) => !boxOfIds(document, idsNamed(document, part.ids)),
      );
      if (empty.length > 0) {
        reasons.push(
          `These parts draw nothing: ${empty.map((part) => part.name).join(", ")}.`,
        );
      }
      const letters = parts.map((part) => part.letter);
      // The views of the steps, drawn in one call once nothing refuses the guide: each
      // picture first among those of its step, by a name of its view until it is drawn.
      const views = args.steps.flatMap((step, at) =>
        step.view === undefined
          ? []
          : [{ at, label: `step ${at + 1}`, still: guideStill(step.view) }],
      );
      // Each chapter with the piece as the last view of its steps leaves it.
      const inChapters = filledChapters(args.steps);
      const chapters = chaptersOf(inChapters);
      const ends = (chapters.length > 1 ? chapters : []).flatMap(
        ({ title, from, to }) => {
          const last = views.findLast(
            (view) =>
              view.at >= from &&
              view.at <= to &&
              view.still.parts !== undefined,
          );
          return last
            ? [
                {
                  label: `the chapter ${title}`,
                  title,
                  still: { parts: last.still.parts },
                },
              ]
            : [];
        },
      );
      const viewed = new Map(views.map((view) => [view.at, view]));
      const own = (at: number) => {
        const view = viewed.get(at);
        return view ? [viewName(view.still)] : [];
      };
      const paths = args.steps.map((step, at) => ({
        parts: step.parts ?? [],
        pictures: [...own(at), ...(step.pictures ?? [])],
      }));
      // The letters and the steps without a picture by the paths given; the pictures
      // borrowed from other steps once they are read, by what they show.
      for (const refusal of guideRefusals(paths, letters)) {
        if (refusal.kind !== "borrowed") {
          reasons.push(guideRefusalText(refusal));
        }
      }
      reasons.push(...crowdedSteps(paths));
      const language = args.language ?? "en";
      let planned: PlannedStills | null = null;
      // The steps whose look would show the parts by their edges alone.
      let turned: { step: number; look: Look }[] = [];
      // What the views tell of their steps: the parts of each where it names none, how
      // many it puts on, what to hold, and whether the steps build the whole piece.
      let told: ViewedStep[] = args.steps.map(() => ({}));
      // The steps by their views only where the views show the whole piece, each its
      // focus among the parts that it shows, as the other reasons say otherwise.
      let viewsChecked = views.length === 0;
      let order: readonly string[] = [];
      if (views.length > 0) {
        const stills = plannedStills(
          workspace,
          [...views, ...(args.picture ? [] : [PIECE_VIEW]), ...ends],
          args.bare,
          "The guide",
          { turn: true },
        );
        turned = stills.turned.map((at) => {
          const view = views[at] as (typeof views)[number];
          return { step: view.at + 1, look: view.still.look as Look };
        });
        reasons.push(...stills.reasons);
        planned = stills.planned;
        order = stills.order;
        viewsChecked =
          stills.model !== null &&
          modelWhole(workspace) &&
          // guideStill shows the parts up to the last of a focus, unless told.
          views.every(({ still }) =>
            (still.focus ?? []).every(
              (place) => place <= Math.min(still.parts as number, order.length),
            ),
          );
        if (stills.model && viewsChecked) {
          const letterOf = partLettersOf(document, parts);
          const viewed = viewedSteps(
            stills.model,
            stills.order,
            args.steps,
            parts,
            letterOf,
            language,
            "Step",
          );
          told = viewed.steps;
          reasons.push(
            ...viewed.reasons,
            ...guideGaps(
              stills.model,
              stills.order,
              viewed.views,
              args.steps.map((step, at) => ({
                parts: step.parts ?? [],
                viewed: viewed.views[at] !== null,
              })),
              parts,
              letterOf,
            ),
          );
          check(() =>
            noWrongFit(workspace, stills.model as SolidModel, "The guide"),
          );
        }
      }
      const stepParts = args.steps.map(
        (step, at) => (told[at] as ViewedStep).parts ?? step.parts ?? [],
      );
      if (viewsChecked) {
        reasons.push(...untakenParts(stepParts, parts));
      }
      reasons.push(
        ...guideOverflow(
          parts.length,
          stepParts,
          (document.plateBacks ?? []).length,
        ),
      );
      check(() => noModelGaps(workspace, "The guide"));
      const given = [
        args.picture,
        ...args.steps.flatMap((step) => step.pictures ?? []),
      ];
      check(() => noLackingViews(given));
      check(() => noUnchosenPictures(workspace, given, args.said));
      // A picture by what it shows, so that the same one under two names counts once.
      const pictures = new Map<string, Uint8Array>();
      const named = (file: string) => guidePictureIn(workspace, file, pictures);
      let steps: GuideStepSource[] = [];
      check(() => {
        steps = args.steps.map((step, at) => {
          const { counts, hold } = told[at] as ViewedStep;
          const { chapter } = inChapters[at] as { chapter?: string };
          return {
            text: step.text,
            ...(chapter === undefined ? {} : { chapter }),
            parts: stepParts[at] as readonly string[],
            ...(counts === undefined ? {} : { counts }),
            pictures: [...own(at), ...(step.pictures ?? []).map(named)],
            ...(step.tip === undefined ? {} : { tip: step.tip }),
            ...(step.warning === undefined ? {} : { warning: step.warning }),
            ...(hold === undefined ? {} : { hold }),
          };
        });
      });
      // A step without a picture has its reason above.
      for (const refusal of guideRefusals(steps, letters)) {
        if (refusal.kind === "borrowed") {
          reasons.push(guideRefusalText(refusal));
        }
      }
      if (reasons.length > 0) {
        throw refusedFor(reasons, "The guide waits");
      }
      const drawn = planned && (await drawnStills(planned, STILL_PIXELS));
      // The finished piece for the cover, drawn with the views, or alone where the steps
      // have none and its parts are placed; the guide goes without it where it can't be.
      const pieceBytes = args.picture
        ? undefined
        : drawn
          ? drawn.pictures[views.length]
          : await pieceDrawn(workspace);
      let piece: string | null = null;
      if (pieceBytes) {
        piece = guidePictureName(pieceBytes, "jpeg");
        pictures.set(piece, pieceBytes);
      }
      const chapterPictures = ends.map(({ title }, at) => {
        const bytes = drawn?.pictures[
          views.length + (args.picture ? 0 : 1) + at
        ] as Uint8Array;
        const name = guidePictureName(bytes, "jpeg");
        pictures.set(name, bytes);
        return { title, picture: name };
      });
      if (drawn) {
        const drawnAt = new Map(
          views.map((view, index) => {
            const bytes = drawn.pictures[index] as Uint8Array;
            const name = guidePictureName(bytes, "jpeg");
            pictures.set(name, bytes);
            return [view.at, { name, still: view.still }];
          }),
        );
        steps = steps.map((step, at) => {
          const shows = drawnAt.get(at);
          return shows === undefined
            ? step
            : {
                ...step,
                pictures: [shows.name, ...step.pictures.slice(1)],
                view: keptView(shows.still, order, shows.name),
              };
        });
      }
      // Each plate of two sides first turns its blank over, between its two jobs.
      const turns = (document.plateBacks ?? []).flatMap(
        (back): GuideStepSource[] => {
          const bytes = turnPicture(document, back);
          if (!bytes) {
            return [];
          }
          const name = guidePictureName(bytes, "png");
          pictures.set(name, bytes);
          return [
            { ...turnStepText(back, language), parts: [], pictures: [name] },
          ];
        },
      );
      const source: GuideSource = {
        title: args.title,
        subtitle: args.subtitle,
        intro: args.intro,
        language,
        time: args.time,
        difficulty: args.difficulty,
        ...(lettering.lettered ? { lettered: true } : {}),
        tools: args.tools ?? [],
        cover: args.picture ? named(args.picture) : null,
        ...(piece === null ? {} : { piece }),
        design: guideDesign(document, parts),
        parts,
        plates: guidePlates(document, parts),
        ...(chapterPictures.length > 0 ? { chapters: chapterPictures } : {}),
        steps: [...turns, ...steps],
        finish: args.finish,
      };
      const kept = { source, pictures };
      const file = await workspace.offerGuide(
        guidePage(kept),
        guideFileName(args.title),
        kept,
      );
      // The steps that say what to hold, which the agent may tell the user of.
      const holds = steps.flatMap((step, at) =>
        step.hold ? [{ step: turns.length + at + 1, hold: step.hold }] : [],
      );
      const made = {
        file,
        parts: parts.length,
        steps: turns.length + args.steps.length,
        ...(turns.length > 0 ? { turns: turns.length } : {}),
        ...(holds.length > 0 ? { holds } : {}),
        ...(turned.length > 0
          ? {
              turned: turned.map(({ step, look }) => ({
                step: turns.length + step,
                look,
              })),
            }
          : {}),
      };
      return drawn
        ? viewsSheet(made, drawn, [
            ...views.map((view) => ({ step: turns.length + view.at + 1 })),
            ...(args.picture ? [] : [{ cover: true }]),
            ...ends.map(({ title }) => ({ chapter: title })),
          ])
        : made;
    },
  }),
  tool({
    name: "edit_assembly_guide",
    title: "Edit an assembly guide",
    description:
      'Changes an assembly guide of the chat without making it anew, made by make_assembly_guide or edited by the user in the window: its texts, language, time, difficulty, tools, cover and its steps, one change after another: change a step\'s words, parts, view, pictures, tip or caution (an empty tip or caution takes it away), move it, add one after another (after 0 for the first), or remove one. The steps count from 1 as the guide stands when each change comes. With update, the guide first comes to the design of now: its parts under the same letters, its map of the plates, its counts and its 3D pictures are drawn anew, its words, tips and pictures of the chat stay; do that where outdated says that the design changed, and correct in the same call the words that name old sizes. A view draws the 3D picture of its step anew, as make_assembly_guide does, in place of the step\'s first picture; pictures given follow it in place of all the others. It counts the parts that its step puts on, says what to hold, and waits while parts lie inside each other, below the floor or touching none. The rules of make_assembly_guide hold: each step has a picture that no other step shows, and names only parts of the guide; of the new pictures of a slideshow only those that the user chose go in, unless said gives the words that name them. Use it whenever the user asks to change a guide, such as "make step 3 clearer" or "swap steps 4 and 5". It makes a new version of the PDF, the older ones folded under it in the chat, and for the phone. Returns its file, the file it changed, how many steps it has, in outdated where the design changed since, in updated what an update left for you to mend, such as steps whose parts are gone, and a sheet of the pictures drawn, numbered, with for each its change, its file of the chat and the parts that it shows new and see-through.',
    input: {
      guide: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The guide by its file, as make_assembly_guide returned it, or by its name, such as Box.pdf; the newest guide of the chat unless given",
        ),
      update: z
        .boolean()
        .optional()
        .describe(
          "Whether the guide is brought to the design of now first: its parts, its map of the plates and its 3D pictures, its words staying",
        ),
      title: z.string().min(1).max(GUIDE_LIMITS.title).optional(),
      subtitle: z
        .string()
        .max(GUIDE_LIMITS.subtitle)
        .optional()
        .describe("Empty takes it away"),
      intro: z
        .string()
        .max(GUIDE_LIMITS.intro)
        .optional()
        .describe("Empty takes it away"),
      language: z.enum(["en", "de"]).optional(),
      time: z
        .string()
        .max(GUIDE_LIMITS.time)
        .optional()
        .describe("Empty takes it away"),
      difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      tools: z
        .array(z.string().min(1).max(GUIDE_LIMITS.tool))
        .max(GUIDE_LIMITS.tools)
        .optional()
        .describe("All tools and material besides the parts"),
      picture: z
        .string()
        .optional()
        .describe(
          "The path of a picture of the chat for the cover; empty for the finished piece in 3D, or the parts on their plates where the guide has none",
        ),
      finish: z
        .string()
        .max(GUIDE_LIMITS.finish)
        .optional()
        .describe("Empty takes it away"),
      steps: z
        .array(
          z.object({
            op: z
              .enum(["change", "move", "add", "remove"])
              .describe("What the change does to the steps"),
            step: z
              .number()
              .int()
              .min(1)
              .optional()
              .describe("The step to change, move or remove, counted from 1"),
            to: z
              .number()
              .int()
              .min(1)
              .optional()
              .describe("Where move puts the step, counted from 1"),
            after: z
              .number()
              .int()
              .min(0)
              .optional()
              .describe(
                "The step after which add puts the new one; 0 for the first",
              ),
            text: z.string().min(1).max(GUIDE_LIMITS.text).optional(),
            parts: z
              .array(z.string())
              .max(GUIDE_LIMITS.stepParts)
              .optional()
              .describe("All letters of the parts that the step takes"),
            view: stillShape(
              "How many parts show, in the order of place_parts; unless given, the parts placed up to the last part of focus, all without focus",
            )
              .optional()
              .describe(
                "The 3D picture of the step, which the guide draws anew in this call: in place of the step's first picture, or first before pictures where given",
              ),
            pictures: z
              .array(z.string().min(1))
              .min(1)
              .max(GUIDE_LIMITS.pictures)
              .optional()
              .describe(
                "All pictures of the step, or all after the picture of its view, the paths of pictures of the chat, one at least of its own that no other step shows",
              ),
            tip: z
              .string()
              .max(GUIDE_LIMITS.note)
              .optional()
              .describe("Empty takes it away"),
            warning: z
              .string()
              .max(GUIDE_LIMITS.note)
              .optional()
              .describe("The caution; empty takes it away"),
            chapter: z
              .string()
              .max(GUIDE_LIMITS.chapter)
              .optional()
              .describe(
                "The chapter that the step begins, with the steps after it that were in the same one as it; empty takes it away",
              ),
          }),
        )
        .max(GUIDE_LIMITS.steps * 2)
        .optional()
        .describe("The changes of the steps, one after another"),
      said: saidPictures,
      bare: bareWords,
    },
    readOnly: true,
    run: async (workspace, args) => {
      if (!(workspace.offerGuide && workspace.guides)) {
        throw new DocumentError(
          "This client edits no guide: only the chat of Promptline does.",
        );
      }
      const changes = Object.entries(args).filter(
        ([key, value]) =>
          key !== "guide" &&
          key !== "said" &&
          key !== "bare" &&
          value !== undefined,
      );
      if (changes.length === 0) {
        throw new DocumentError(
          "Nothing to change: give the title, another field or the changes of the steps.",
        );
      }
      const guides = workspace.guides.list();
      const chosen =
        args.guide === undefined
          ? guides.at(-1)
          : (guides.findLast((guide) => guide.file === args.guide) ??
            guides.findLast(
              (guide) =>
                guide.name === args.guide ||
                guide.name === guideFileName(args.guide as string),
            ));
      if (!chosen) {
        throw new DocumentError(
          guides.length === 0
            ? "The chat has no guide to edit: make one with make_assembly_guide."
            : `The chat has no guide ${args.guide}; its guides are ${[...new Set(guides.map((guide) => guide.name))].join(", ")}.`,
        );
      }
      const before = workspace.guides.read(chosen.file);
      if (!before) {
        throw new DocumentError(
          `The guide ${chosen.name} is gone with its files, as after Promptline started again: make it anew with make_assembly_guide.`,
        );
      }
      const update = args.update ? await updatedGuide(workspace, before) : null;
      // The other changes come after the update, on the steps as it leaves them.
      const read: ReadGuide = update
        ? {
            source: update.source,
            picture: (name) => update.pictures.get(name) as Uint8Array,
          }
        : before;
      const old = read.source;
      const asked = args.steps ?? [];
      const given = [
        args.picture || undefined,
        ...asked.flatMap((edit) => edit.pictures ?? []),
      ];
      noLackingViews(given);
      noUnchosenPictures(workspace, given, args.said);
      const pictures = new Map<string, Uint8Array>();
      const named = (file: string) => guidePictureIn(workspace, file, pictures);
      // The views of the changes, drawn in one call before the steps change, so that a
      // step that shows only what another shows is found by the picture itself.
      const views = asked.flatMap((edit, at) =>
        edit.view === undefined
          ? []
          : [{ at, label: `change ${at + 1}`, still: guideStill(edit.view) }],
      );
      let drawn: DrawnStills | null = null;
      const drawnAt = new Map<number, GuideStepView>();
      // What the views tell of their steps: how many of each part they put on, and what
      // to hold, by the letters of the parts as the guide took them.
      let told: ViewedStep[] = [];
      if (views.length > 0) {
        // From the look that the edit asks for, as the user wants that picture.
        const stills = plannedStills(workspace, views, args.bare, "The guide", {
          turn: false,
        });
        const reasons = [...stills.reasons];
        if (stills.model && modelWhole(workspace)) {
          const viewed = viewedSteps(
            stills.model,
            stills.order,
            asked,
            old.parts,
            partLettersOf(workspace.history.document, old.parts),
            args.language ?? old.language,
            "Change",
            firstPieces(old.steps),
          );
          reasons.push(...viewed.reasons);
          told = viewed.steps;
          const { model } = stills;
          checked(reasons, () => noWrongFit(workspace, model, "The guide"));
        }
        const { planned } = stills;
        if (!planned || reasons.length > 0) {
          throw refusedFor(reasons, "The views wait");
        }
        drawn = await drawnStills(planned, STILL_PIXELS);
        for (const [index, view] of views.entries()) {
          const bytes = drawn.pictures[index] as Uint8Array;
          const name = guidePictureName(bytes, "jpeg");
          pictures.set(name, bytes);
          drawnAt.set(view.at, keptView(view.still, stills.order, name));
        }
      }
      const edits: GuideStepEdit[] = asked.map((edit, at) => {
        const { counts, hold } = told[at] ?? {};
        return {
          ...edit,
          view: drawnAt.get(at),
          pictures: edit.pictures?.map(named),
          ...(counts === undefined ? {} : { counts }),
          ...(hold === undefined ? {} : { hold }),
        };
      });
      const steps = heldSteps(
        editedSteps(old.steps, edits),
        old.language,
        args.language,
      );
      if (steps.length === 0 || steps.length > GUIDE_LIMITS.steps) {
        throw new DocumentError(
          `A guide has 1 to ${GUIDE_LIMITS.steps} steps; the changes leave ${steps.length}.`,
        );
      }
      const refusals = [
        ...guideRefusals(
          steps,
          old.parts.map((part) => part.letter),
        ).map(guideRefusalText),
        ...crowdedSteps(steps),
        ...guideOverflow(
          0,
          steps.map((step) => step.parts),
          0,
        ),
      ];
      if (refusals.length > 0) {
        throw new DocumentError(refusals.join(" "));
      }
      const cover =
        args.picture === undefined
          ? old.cover
          : args.picture === ""
            ? null
            : named(args.picture);
      const source: GuideSource = {
        ...old,
        title: args.title ?? old.title,
        subtitle: cleared(old.subtitle, args.subtitle),
        intro: cleared(old.intro, args.intro),
        language: args.language ?? old.language,
        time: cleared(old.time, args.time),
        difficulty: args.difficulty ?? old.difficulty,
        tools: args.tools ?? old.tools,
        cover,
        ...(old.chapters
          ? { chapters: keptChapters(old.chapters, old.steps, steps) }
          : {}),
        steps,
        finish: cleared(old.finish, args.finish),
      };
      const kept = { source, pictures: keptPictures(source, pictures, read) };
      const file = await workspace.offerGuide(
        guidePage(kept),
        guideFileName(source.title),
        kept,
      );
      const outdated = changesText(
        guideChanges(workspace.history.document, old),
      );
      const made = {
        file,
        from: chosen.file,
        steps: steps.length,
        ...(outdated && !update ? { outdated } : {}),
        ...(update ? { updated: updateText(update) } : {}),
      };
      if (!drawn && update?.drawn) {
        return viewsSheet(made, update.drawn, update.whose);
      }
      return drawn
        ? viewsSheet(
            made,
            drawn,
            views.map((view) => ({ change: view.at + 1 })),
          )
        : made;
    },
  }),
];
