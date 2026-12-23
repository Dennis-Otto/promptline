/**
 * What an assembly guide shows and says: the pictures of its steps from the model, the
 * parts and pictures that it names, what it leaves out, and a guide brought to the design of
 * now.
 */

import { z } from "zod";
import {
  chaptersOf,
  GUIDE_LIMITS,
  type GuidePart,
  type GuideRefusal,
  type GuideSource,
  type GuideStepSource,
  guideChanges,
  guideDesign,
  guidePictureNames,
  guidePlates,
  holdNote,
  partLettersOf,
} from "../../shared/assembly-guide.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { turnPicture, turnStepText } from "../../shared/document/turn-step.ts";
import {
  drawnView,
  type GuideUpdate,
  guideOrder,
  keptView,
  partsNow,
  stepNow,
  type ToldStep,
  updateLeaves,
  viewAgain,
} from "../../shared/guide-update.ts";
import { textOf } from "../../shared/i18n.ts";
import { type BuildProblem, problemText } from "../../shared/solid/check.ts";
import { contactOf } from "../../shared/solid/contact.ts";
import { type SolidModel, solidModel } from "../../shared/solid/model.ts";
import type { LetterMismatch } from "../../shared/solid/part-letters.ts";
import { productDocument } from "../../shared/solid/product.ts";
import {
  newParts,
  orderGaps,
  type StepView,
  stepLetters,
  unheldParts,
} from "../../shared/solid/step-checks.ts";
import { stillOrder } from "../../shared/solid/stills.ts";
import { guidePictureName, type ReadGuide } from "../guide-pdf.ts";
import { libraryOf } from "./material-help.ts";
import {
  drawnStills,
  lackingTexts,
  MEND_LACKING,
  noModelGaps,
  plannedStills,
  refusedFor,
  STILL_PIXELS,
  type StillInput,
  viewChecks,
  wrongFits,
} from "./model-stills.ts";
import { chatPicture } from "./picture-help.ts";
import type { ToolImage, Workspace } from "./workspace.ts";

/**
 * Refuses a guide whose 3D pictures show a model that lacks what the user makes, as the
 * check of their build says: parts that the laser cuts but the model leaves out, such
 * as a hook glued in the lid, hidden layers, or the picture on a lid's outside.
 */
export function noLackingViews(
  pictures: readonly (string | undefined)[],
): void {
  const stale = [
    ...new Set(
      pictures.filter(
        (picture): picture is string =>
          picture !== undefined &&
          lackingTexts(viewChecks.get(picture) ?? []).length > 0,
      ),
    ),
  ];
  const lacking = [
    ...new Set(
      stale.flatMap((picture) =>
        lackingTexts(viewChecks.get(picture) as readonly BuildProblem[]),
      ),
    ),
  ];
  if (lacking.length > 0) {
    throw new DocumentError(
      `The 3D pictures of the guide show a model that lacks what the user makes, as the check of its build says: ${lacking.join(" ")} Mend it first: ${MEND_LACKING} Then take these pictures anew with show_3d: ${stale.join(", ")}.`,
    );
  }
}

/** The input of a tool that takes several pictures of the chat, for the user's words that name those not chosen. */
export const saidPictures = z
  .string()
  .min(4)
  .max(300)
  .optional()
  .describe(
    'Only where the user named these pictures in the chat without choosing them with Use This One, or told you to choose, such as "take the second one for the cover": the words of that ask, as the user wrote them. Never on your own',
  );

/** What the tools say for a refusal of the steps of a guide. */
export function guideRefusalText(refusal: GuideRefusal): string {
  switch (refusal.kind) {
    case "letters":
      return `The steps name parts that the guide hasn't: ${refusal.letters.join(", ")}; its parts are ${refusal.known.join(", ") || "none"}.`;
    case "bare":
      return `Step ${refusal.steps.join(", ")} has no picture, and the user wants one or more in every step: give it a view, the 3D picture of the parts so far that the guide draws, with the new parts of the step as focus, or a photo or a generated picture of the chat.`;
    case "borrowed":
      return `Step ${refusal.steps.join(", ")} shows only pictures that other steps show too, and the user wants a picture of each step itself: give it a view of the model as it stands at the step, with the new parts of the step as focus, or a photo of the chat that shows the step; two steps with the same view show the same picture.`;
  }
}

/**
 * Why the parts of a guide don't match the letters that label_parts scored on them: each
 * part with its letter and the guide's, and what mends it.
 */
export function letterMismatchText(
  mismatches: readonly LetterMismatch[],
  asked: boolean,
): string {
  const each = mismatches
    .map(
      ({ part, engraved, guide }) =>
        `${part.name} (${part.id}) carries ${engraved}, ${guide === null ? "which no part of the guide names" : `the guide gives it ${guide}`}`,
    )
    .join("; ");
  return `The letters scored on the parts aren't those of the guide: ${each}. ${
    asked
      ? "Give the parts in the order of their letters, or score the guide's letters with label_parts, these parts as its guide."
      : "Score them anew with label_parts, which takes the letters in the order of place_parts, or give the parts as their letters have them."
  }`;
}

/**
 * A picture of the chat for a guide by its path, kept in `pictures` under its name,
 * which is by what it shows; its name.
 */
export function guidePictureIn(
  workspace: Workspace,
  file: string,
  pictures: Map<string, Uint8Array>,
): string {
  const picture = chatPicture(workspace, file);
  const name = guidePictureName(picture.bytes, picture.type);
  pictures.set(name, picture.bytes);
  return name;
}

/** A text of a guide changed: as it was where none is given, gone where it is empty. */
export function cleared(
  was: string | undefined,
  given: string | undefined,
): string | undefined {
  return given === undefined ? was : given || undefined;
}

/**
 * The pictures that a guide shows, by their names: the new ones of the chat, and the
 * others from the guide that it was made from; a DocumentError where those are gone.
 */
export function keptPictures(
  source: GuideSource,
  fresh: ReadonlyMap<string, Uint8Array>,
  from: ReadGuide,
): Map<string, Uint8Array> {
  return new Map(
    guidePictureNames(source).map((name) => {
      const bytes = fresh.get(name) ?? from.picture(name);
      if (!bytes) {
        throw new DocumentError(
          "The pictures of the guide are gone with its files, as after Promptline started again: give each step pictures of the chat anew, or make the guide anew with make_assembly_guide.",
        );
      }
      return [name, bytes] as const;
    }),
  );
}

/** The pictures that drawnStills drew, kept, and what each shows. */
export type DrawnStills = Awaited<ReturnType<typeof drawnStills>>;

/**
 * The answer of a guide whose steps have views: what it made, with the sheet of their
 * pictures for the agent to look at, each with whose it is, such as its step.
 */
export function viewsSheet(
  made: Readonly<Record<string, unknown>>,
  drawn: DrawnStills,
  whose: readonly Readonly<Record<string, number | boolean | string>>[],
): ToolImage {
  const count = drawn.files.length;
  return {
    image: drawn.sheet,
    type: "image/jpeg",
    files: drawn.files,
    text: JSON.stringify({
      ...made,
      pictures: drawn.shown.map((shown, at) => ({ ...whose[at], ...shown })),
      note: `The sheet shows the ${count === 1 ? "picture of the view" : `${count} pictures of the views`} small, numbered in their order; each is in the guide, and its file a picture of the chat as well.`,
    }),
  };
}

/**
 * The view of a step of a guide as a picture of render_3d: unless it gives parts, the
 * parts placed up to the last part of its focus, in the order of place_parts, which is
 * the parts so far; all without focus.
 */
export function guideStill(view: StillInput): StillInput {
  const last = Math.max(0, ...(view.focus ?? []));
  return { ...view, parts: view.parts ?? (last > 0 ? last : undefined) };
}

/** The name of the picture of a view of a guide before it is drawn: the same view, the same name. */
export function viewName(view: StillInput): string {
  return `view:${JSON.stringify(view)}`;
}

/** The steps, counted from 1, with more pictures than a step of a guide has room for; a reason, or none. */
export function crowdedSteps(
  steps: readonly { readonly pictures: readonly string[] }[],
): string[] {
  const crowded = steps.flatMap((step, at) =>
    step.pictures.length > GUIDE_LIMITS.pictures ? [at + 1] : [],
  );
  return crowded.length > 0
    ? [
        `Step ${crowded.join(", ")} has more than ${GUIDE_LIMITS.pictures} pictures with the picture of its view, which comes first: give it ${GUIDE_LIMITS.pictures - 1} pictures at most beside its view.`,
      ]
    : [];
}

/** Places in the order, counted from 1, as a short list, such as 22–25, 30. */
function placesText(places: readonly number[]): string {
  const sorted = [...new Set(places)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const place of sorted) {
    const last = runs.at(-1);
    if (last && place === last[1] + 1) {
      last[1] = place;
    } else {
      runs.push([place, place]);
    }
  }
  return runs
    .map(([first, end]) => (first === end ? `${first}` : `${first}–${end}`))
    .join(", ");
}

/**
 * Parts of the model by the parts of the guide that they are, each with its letter and
 * its places in the order, such as "Außenringe J (parts 26–29)"; parts of no part of
 * the guide by their own names.
 */
function guidePartsText(
  ids: readonly string[],
  order: readonly string[],
  model: SolidModel,
  letterOf: ReadonlyMap<string, string>,
  parts: readonly GuidePart[],
): string {
  const placeOf = new Map(order.map((id, at) => [id, at + 1]));
  const names = new Map<string, string>([
    ...model.parts.map((part): [string, string] => [part.id, part.name]),
    ...parts.map((part): [string, string] => [
      part.letter,
      `${part.name} ${part.letter}`,
    ]),
  ]);
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const key = letterOf.get(id) ?? id;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups]
    .map(([key, each]) => {
      const places = placesText(each.map((id) => placeOf.get(id) as number));
      return `${names.get(key)} (part${each.length === 1 ? "" : "s"} ${places})`;
    })
    .join(", ");
}

/** A step of a guide as its view tells it: its parts where it names none, how many of each it puts on, and what to hold. */
export type ViewedStep = ToldStep;

/** The steps each in its chapter: that which it begins, else that of the step before it. */
export function filledChapters(
  steps: readonly { readonly chapter?: string | undefined }[],
): { readonly chapter?: string }[] {
  let now: string | undefined;
  return steps.map(({ chapter }) => {
    now = chapter ?? now;
    return now === undefined ? {} : { chapter: now };
  });
}

/** The finished piece as a picture of a guide, for its cover: all its parts in their places. */
export const PIECE_VIEW = { label: "the cover", still: {} } as const;

/**
 * The picture of the finished piece for the cover of a guide whose steps have no
 * views; undefined where no part is placed, the model isn't whole, or the window draws
 * none, as nobody asked for it.
 */
export async function pieceDrawn(
  workspace: Workspace,
): Promise<Uint8Array | undefined> {
  const placed = workspace.history.document.assembly?.parts ?? {};
  if (Object.keys(placed).length === 0) {
    return undefined;
  }
  const { planned } = plannedStills(
    workspace,
    [PIECE_VIEW],
    undefined,
    "The guide",
  );
  try {
    return planned
      ? (await drawnStills(planned, STILL_PIXELS)).pictures[0]
      : undefined;
  } catch {
    return undefined;
  }
}

/** A guide brought to the design of now: what it is made of, its pictures, and what the update did. */
interface UpdatedGuide extends GuideUpdate {
  readonly source: GuideSource;
  readonly pictures: ReadonlyMap<string, Uint8Array>;
  readonly drawn: DrawnStills | null;
  /** Whose picture each of `drawn` is: its step counted from 1, the cover or a chapter. */
  readonly whose: readonly Readonly<
    Record<string, number | boolean | string>
  >[];
}

/**
 * A guide brought to the design of now, its words, tips and pictures of the chat as they
 * are: the list of its parts under their letters, its map of the plates, and the 3D
 * picture of each step, of the chapters and of the finished piece drawn anew, by the parts
 * that each showed, with how many each step puts on and what to hold. A DocumentError
 * where the window draws none or the model isn't whole, by the checks of
 * make_assembly_guide; what an update can't mend it tells: steps whose parts are gone, and
 * parts that are new.
 */
export async function updatedGuide(
  workspace: Workspace,
  read: ReadGuide,
): Promise<UpdatedGuide> {
  const { document } = workspace.history;
  const old = read.source;
  const parts = partsNow(document, old.parts);
  const letters = new Set(parts.map((part) => part.letter));
  const letterOf = partLettersOf(document, parts);
  const order = guideOrder(
    old.steps,
    stillOrder(
      solidModel(productDocument(document), libraryOf(workspace)),
      Object.keys(document.assembly?.parts ?? {}),
    ),
  );
  const joints = new Set(Object.keys(document.assembly?.joints ?? {}));
  const views = old.steps.flatMap((step, at) => {
    const view = drawnView(step);
    const still = view && viewAgain(view, order, joints);
    return still ? [{ at, label: `step ${at + 1}`, still }] : [];
  });
  const stillAt = new Map(views.map(({ at, still }) => [at, still]));
  // The piece as the last view of each chapter leaves it.
  const chapters = chaptersOf(old.steps).flatMap(({ title, from, to }) => {
    const last = views.findLast(({ at }) => at >= from && at <= to);
    return last && old.chapters?.some((each) => each.title === title)
      ? [
          {
            label: `the chapter ${title}`,
            title,
            still: { parts: last.still.parts },
          },
        ]
      : [];
  });
  const cover = old.piece === undefined ? [] : [PIECE_VIEW];
  const wanted = [...views, ...cover, ...chapters];
  const pictures = new Map<string, Uint8Array>();
  let drawn: DrawnStills | null = null;
  let told: readonly ViewedStep[] = [];
  if (wanted.length > 0) {
    const stills = plannedStills(workspace, wanted, undefined, "The guide", {
      turn: true,
      settle: true,
      follow: order,
    });
    if (!(stills.planned && stills.model)) {
      throw refusedFor(stills.reasons, "The guide waits");
    }
    told = viewedSteps(
      stills.model,
      stills.order,
      old.steps.map((_step, at) => ({ view: stillAt.get(at) })),
      parts,
      letterOf,
      old.language,
      "Step",
    ).steps;
    drawn = await drawnStills(stills.planned, STILL_PIXELS);
  }
  const names = (drawn?.pictures ?? []).map((bytes) => {
    const name = guidePictureName(bytes, "jpeg");
    pictures.set(name, bytes);
    return name;
  });
  const nameAt = new Map(
    views.map(({ at }, index) => [at, names[index] as string]),
  );
  const chapterNames = new Map(
    chapters.map(({ title }, at) => [
      title,
      names[views.length + cover.length + at] as string,
    ]),
  );
  // The step that turns a blank over shows its plate as it is now.
  const turns = new Map(
    (document.plateBacks ?? []).flatMap((back) => {
      const bytes = turnPicture(document, back);
      if (!bytes) {
        return [];
      }
      const name = guidePictureName(bytes, "png");
      pictures.set(name, bytes);
      return [[turnStepText(back, old.language).text, name] as const];
    }),
  );
  const steps = old.steps.map((step, at) => {
    const still = stillAt.get(at);
    const name = nameAt.get(at);
    const now = stepNow(
      step,
      letters,
      still && name !== undefined
        ? {
            view: keptView(still, order, name),
            told: told[at] as ViewedStep,
          }
        : null,
    );
    const turn = turns.get(step.text);
    return turn === undefined ? now : { ...now, pictures: [turn] };
  });
  const source: GuideSource = {
    ...old,
    ...(old.piece === undefined
      ? {}
      : { piece: names[views.length] as string }),
    design: guideDesign(document, parts),
    parts,
    plates: guidePlates(document, parts),
    ...(old.chapters
      ? {
          chapters: old.chapters.map(({ title, picture }) => ({
            title,
            picture: chapterNames.get(title) ?? picture,
          })),
        }
      : {}),
    steps,
  };
  return {
    source,
    pictures: keptPictures(source, pictures, read),
    drawn,
    whose: [
      ...views.map(({ at }) => ({ step: at + 1 })),
      ...cover.map(() => ({ cover: true })),
      ...chapters.map(({ title }) => ({ chapter: title })),
    ],
    ...updateLeaves(old, new Set(stillAt.keys()), letters),
    added: guideChanges(document, old).flatMap(({ letter, name }) =>
      letter === undefined ? [name] : [],
    ),
  };
}

/** What the agent hears of an update of a guide, each only where there is some. */
export function updateText({ gone, kept, added }: GuideUpdate): string[] {
  return [
    ...(gone.length > 0
      ? [
          `The parts of step ${gone.join(", ")} are gone from the design, so ${gone.length === 1 ? "it keeps its" : "they keep their"} old picture: remove ${gone.length === 1 ? "it" : "them"}, or change the words, parts and view.`,
        ]
      : []),
    ...(kept.length > 0
      ? [
          `Step ${kept.join(", ")} keeps the picture of before, as the guide was made before Promptline kept what each shows: give each a view with its new parts as focus.`,
        ]
      : []),
    ...(added.length > 0
      ? [
          `New in the piece, without a letter and a step: ${added.join(", ")}. A guide has them once make_assembly_guide makes it anew.`,
        ]
      : []),
  ];
}

/** How many parts the first step of a guide that counts them puts on; undefined where none counts. */
export function firstPieces(
  steps: readonly GuideStepSource[],
): number | undefined {
  const counts = steps.find((step) => step.counts)?.counts;
  return counts && Object.values(counts).reduce((sum, count) => sum + count, 0);
}

/**
 * What the views of the steps of a guide tell of them, by the parts that each shows
 * new: the letters of its new parts where a step names none, how many of each it puts
 * on, and what to hold where a new part holds only once a part of a later step is on,
 * in the guide's language; and why the guide can't be made so: a step that names its
 * parts but not all that it puts on, and a part that nothing holds, also once all the
 * parts are on. A step without a view, or a view without a focus, tells nothing.
 */
export function viewedSteps(
  model: SolidModel,
  order: readonly string[],
  steps: readonly {
    readonly parts?: readonly string[] | undefined;
    readonly view?: StillInput | undefined;
  }[],
  parts: readonly GuidePart[],
  letterOf: ReadonlyMap<string, string>,
  language: "en" | "de",
  label: string,
  // How many parts the first step of the guide puts on, which lie where one lays them;
  // those of the first of these views unless told.
  first?: number,
): {
  readonly reasons: string[];
  readonly steps: ViewedStep[];
  readonly views: (StepView | null)[];
} {
  const contact = contactOf(model);
  const named = (ids: readonly string[]) =>
    guidePartsText(ids, order, model, letterOf, parts);
  const reasons: string[] = [];
  const views = steps.map((step): StepView | null => {
    const still = step.view && guideStill(step.view);
    return still?.focus && still.focus.length > 0 && !still.apart
      ? {
          focus: still.focus,
          // As guideStill shows them: the parts up to the last of its focus, unless told.
          shown: still.parts as number,
          lifted: still.lift !== false,
        }
      : null;
  });
  // The parts that the pictures before a step show: one that shows its focus in place
  // looks again at those of them, as to check the bottom from the front.
  const before = new Set<string>();
  const laid =
    first ?? views.find((view) => view !== null)?.shown ?? order.length;
  const told = steps.map((step, at): ViewedStep => {
    const view = views[at];
    if (!view) {
      return {};
    }
    const ids = newParts(order, view).filter(
      (id) => view.lifted || !before.has(id),
    );
    for (const id of order.slice(0, view.shown)) {
      before.add(id);
    }
    if (ids.length === 0) {
      return {};
    }
    const letters = stepLetters(ids, letterOf);
    const unnamed = ids.filter(
      (id) =>
        step.parts !== undefined &&
        letterOf.has(id) &&
        !step.parts.includes(letterOf.get(id) as string),
    );
    if (unnamed.length > 0) {
      reasons.push(
        `${label} ${at + 1} puts on ${named(unnamed)} new, which its parts don't name: name them, or leave its parts out, and the guide takes them from its view.`,
      );
    }
    // The new parts that hold only once a later part is on, by the letter of that part.
    const holders = new Map<string, string[]>();
    // Of a view that looks again, only the parts that its step puts on.
    const groupsOf = unheldParts(order, view, laid, contact)
      .map(({ ids: found, by }) => ({
        loose: found.filter((id) => ids.includes(id)),
        by,
      }))
      .filter(({ loose }) => loose.length > 0);
    for (const { loose, by } of groupsOf) {
      const holder = by === null ? undefined : letterOf.get(by);
      if (by === null) {
        reasons.push(
          `${label} ${at + 1} puts on ${named(loose)}, which nothing holds, also once all the parts are on: place it where it touches what holds it, with place_parts.`,
        );
      } else if (holder !== undefined) {
        holders.set(holder, [
          ...(holders.get(holder) ?? []),
          ...loose.filter((id) => letterOf.has(id)),
        ]);
      }
    }
    const groups = [...holders]
      .filter(([, loose]) => loose.length > 0)
      .map(([by, loose]) => ({
        letters: [...new Set(loose.map((id) => letterOf.get(id) as string))],
        pieces: loose.length,
        by,
      }));
    return {
      ...(step.parts === undefined
        ? { parts: letters.map((each) => each.letter) }
        : {}),
      ...(letters.length > 0
        ? {
            counts: Object.fromEntries(
              letters.map((each) => [each.letter, each.count]),
            ),
          }
        : {}),
      ...(groups.length > 0
        ? { hold: holdNote(groups, textOf(language), language) }
        : {}),
    };
  });
  return { reasons, steps: told, views };
}

/**
 * Why the steps of a guide don't build the whole piece in the order of its pictures:
 * parts of the model that no part of the guide takes, parts that no step puts on,
 * where every step that names parts has a view that puts them on, and parts that a
 * picture shows in place before the step that puts them on.
 */
export function guideGaps(
  model: SolidModel,
  order: readonly string[],
  views: readonly (StepView | null)[],
  steps: readonly {
    readonly parts: readonly string[];
    readonly viewed: boolean;
  }[],
  parts: readonly GuidePart[],
  letterOf: ReadonlyMap<string, string>,
): string[] {
  const named = (ids: readonly string[]) =>
    guidePartsText(ids, order, model, letterOf, parts);
  const { unput, again } = orderGaps(order, views);
  const allViewed =
    views.some((view) => view !== null) &&
    steps.every((step) => step.viewed || step.parts.length === 0);
  const unlettered = order.filter((id) => !letterOf.has(id));
  return [
    ...(unlettered.length > 0
      ? [
          `The parts of the guide leave out ${named(unlettered)}, which the model has: add each to a part of parts, or leave it out of the build with leave_out of place_parts, with why.`,
        ]
      : []),
    ...(allViewed && unput.length > 0
      ? [
          `No step puts on ${named(unput)}: give each a step whose view has it in focus, or add it to the focus of the step that puts it on, as the pictures show the parts in place up to the last of a focus; a copy of the piece that the guide shows once, as a plate cuts several, leave out with leave_out of place_parts.`,
        ]
      : []),
    ...again.map(
      ({ step, ids, before }) =>
        `Step ${step + 1} puts on ${named(ids)}, which the picture of step ${before + 1} shows in place already: put each part on in one step, the first that shows it, by the order of place_parts.`,
    ),
  ];
}

/**
 * The parts of a guide that no step takes, where its steps name parts at all, as a
 * reason; none else.
 */
export function untakenParts(
  steps: readonly (readonly string[])[],
  parts: readonly GuidePart[],
): string[] {
  const taken = new Set(steps.flat());
  const untaken = parts.filter((part) => !taken.has(part.letter));
  return taken.size > 0 && untaken.length > 0
    ? [
        `No step takes ${untaken.map((part) => `${part.name} ${part.letter}`).join(", ")}: give each part a step that takes it, or leave it out of parts.`,
      ]
    : [];
}

/** Whether the model is the whole piece and moves as it does, as noModelGaps asks. */
export function modelWhole(workspace: Workspace): boolean {
  try {
    noModelGaps(workspace, "The guide");
    return true;
  } catch {
    return false;
  }
}

/**
 * Throws while parts of the model lie wrong, as the fit finds them without a build: a
 * finger or a stem inside another part, a part below the floor or touching none. The
 * pictures of a guide would show them so, and the piece wouldn't go together. Only for
 * a model that is whole, each of its parts placed, of the thickness of `model`.
 */
export function noWrongFit(
  workspace: Workspace,
  model: SolidModel,
  what: string,
): void {
  const wrong = wrongFits(workspace.history.document, model.thickness).filter(
    (problem) =>
      problem.kind === "fit-inside" ||
      problem.kind === "below-floor" ||
      problem.kind === "floating",
  );
  if (wrong.length > 0) {
    throw new DocumentError(
      [
        `${what} waits while parts lie wrong, as its pictures would show them and the piece wouldn't go together:`,
        ...wrong.map((problem) => problemText(problem, textOf("en"))),
        "Place them right with place_parts, whose fit says the same without a build.",
      ].join(" "),
    );
  }
}
