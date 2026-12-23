/**
 * A guide brought to the design of now: its parts under their letters, which may be scored
 * on the wood already, its steps with the parts that are left, and what each of its 3D
 * pictures shows, by the places that its parts have in the order of now. Plain functions,
 * which the main process runs before the window draws the pictures.
 */
import {
  type GuidePart,
  type GuideSource,
  type GuideStepSource,
  type GuideStepView,
  guideParts,
  type StepCounts,
} from "./assembly-guide.ts";
import { boxOfIds } from "./document/measure.ts";
import type { Document } from "./document/model.ts";
import type { Look } from "./solid/views.ts";

/** A 3D picture as render_3d takes it, its parts by their places from 1 in the order of place_parts. */
export interface StillAsk {
  readonly parts?: number | undefined;
  readonly focus?: number[] | undefined;
  readonly look?: Look | undefined;
  readonly pose?: { joint: string; at: number | "min" | "max" }[] | undefined;
  readonly apart?: boolean | undefined;
  readonly lift?: boolean | undefined;
}

/** What the picture of a view shows by its parts, for the file of its guide. */
export function keptView(
  still: StillAsk,
  order: readonly string[],
  picture: string,
): GuideStepView {
  const shown = Math.min(still.parts ?? order.length, order.length);
  const { look, pose = [], focus = [] } = still;
  const upToNew = focus.length > 0 && shown === Math.max(...focus);
  return {
    picture,
    focus: focus.flatMap((place) => order[place - 1] ?? []),
    ...(upToNew
      ? {}
      : shown < order.length
        ? { last: order[shown - 1] as string }
        : focus.length > 0
          ? { whole: true }
          : {}),
    ...(look === undefined ? {} : { look }),
    ...(pose.length === 0
      ? {}
      : { pose: Object.fromEntries(pose.map(({ joint, at }) => [joint, at])) }),
    ...(still.apart ? { apart: true } : {}),
    ...(still.lift === false ? { inPlace: true } : {}),
  };
}

/**
 * The picture of a view as the design has its parts now: those that are left, up to the
 * last new one, or to the last that it showed after that; null once all its new parts are
 * gone.
 */
export function viewAgain(
  view: GuideStepView,
  order: readonly string[],
  joints: ReadonlySet<string>,
): StillAsk | null {
  const places = new Map(order.map((id, at) => [id, at + 1]));
  const focus = view.focus.flatMap((id) => places.get(id) ?? []);
  if (order.length === 0 || (focus.length === 0 && view.focus.length > 0)) {
    return null;
  }
  const last = places.get(view.last ?? "") ?? 0;
  const parts = view.whole ? order.length : Math.max(last, ...focus);
  const pose = Object.entries(view.pose ?? {}).flatMap(([joint, at]) =>
    joints.has(joint) ? [{ joint, at }] : [],
  );
  return {
    parts: parts || order.length,
    focus,
    ...(view.look === undefined ? {} : { look: view.look }),
    ...(pose.length === 0 ? {} : { pose }),
    ...(view.apart ? { apart: true } : {}),
    ...(view.inPlace ? { lift: false } : {}),
  };
}

/**
 * The order in which the steps of a guide put the parts on, which its pictures build the
 * piece in: that of place_parts while the steps follow it; a step that was moved takes its
 * parts along, and a part that no step names stays behind the one before it.
 */
export function guideOrder(
  steps: readonly GuideStepSource[],
  order: readonly string[],
): string[] {
  const stepOf = new Map<string, number>();
  for (const [at, step] of steps.entries()) {
    for (const id of drawnView(step)?.focus ?? []) {
      if (!stepOf.has(id)) {
        stepOf.set(id, at);
      }
    }
  }
  let last = -1;
  return order
    .map((id) => {
      last = stepOf.get(id) ?? last;
      return { id, step: last };
    })
    .sort((one, other) => one.step - other.step)
    .map(({ id }) => id);
}

/** The parts of a guide as the design has them now, each under its letter; those of which nothing is left out. */
export function partsNow(
  document: Document,
  parts: readonly GuidePart[],
): GuidePart[] {
  const there = parts.flatMap((part) => {
    const ids = part.objects?.filter((id) => document.objects[id]) ?? [];
    return boxOfIds(document, ids) === null ? [] : [{ part, ids }];
  });
  const drawn = guideParts(
    document,
    there.map(({ part, ids }) => ({
      name: part.name,
      ids,
      // How many the agent said there are, while they are the same objects.
      ...(ids.length === part.objects?.length ? { count: part.count } : {}),
    })),
  );
  const now = new Map(
    there.map(({ part: { letter, name } }, at) => [
      letter,
      { ...(drawn[at] as GuidePart), letter, name },
    ]),
  );
  // A part of a guide made before the parts knew their objects stays as it is.
  return parts.flatMap((part) =>
    part.objects?.length ? (now.get(part.letter) ?? []) : [part],
  );
}

/** What a view drawn anew tells of its step: the parts that it puts on, how many of each, and what to hold. */
export interface ToldStep {
  readonly parts?: readonly string[];
  readonly counts?: StepCounts;
  readonly hold?: string;
}

/**
 * A step with the parts that the design still has: those that it goes on, and those that
 * its view shows new now, where that is drawn anew under the name `picture`.
 */
export function stepNow(
  step: GuideStepSource,
  letters: ReadonlySet<string>,
  again: { readonly view: GuideStepView; readonly told: ToldStep } | null,
): GuideStepSource {
  const { counts: before, hold, view, ...rest } = step;
  const left = step.parts.filter((letter) => letters.has(letter));
  const counts =
    again?.told.counts ??
    (before &&
      Object.fromEntries(
        Object.entries(before).filter(([letter]) => letters.has(letter)),
      ));
  const parts = again
    ? [
        ...new Set([
          ...left.filter(
            (letter) =>
              !(before && letter in before) ||
              again.told.parts?.includes(letter),
          ),
          ...(again.told.parts ?? []),
        ]),
      ]
    : left;
  const held = again ? again.told.hold : hold;
  const shows = again?.view ?? view;
  return {
    ...rest,
    parts,
    ...(counts && Object.keys(counts).length > 0 ? { counts } : {}),
    pictures: again
      ? step.pictures.map((name) =>
          name === view?.picture ? again.view.picture : name,
        )
      : step.pictures,
    ...(shows === undefined ? {} : { view: shows }),
    ...(held === undefined ? {} : { hold: held }),
  };
}

/** The view of a step, where its picture is still among those of the step. */
export function drawnView(step: GuideStepSource): GuideStepView | null {
  return step.view && step.pictures.includes(step.view.picture)
    ? step.view
    : null;
}

/** What an update of a guide did, for the user and the agent; the steps counted from 1. */
export interface GuideUpdate {
  /** The steps whose parts are gone from the design, with their old pictures. */
  readonly gone: readonly number[];
  /** The steps with a picture that only the chat can draw anew, as their guide was made before. */
  readonly kept: readonly number[];
  /** The parts that came to the piece and have no letter and no step, by their names. */
  readonly added: readonly string[];
}

/** The steps that an update leaves as they were, with why. */
export function updateLeaves(
  before: GuideSource,
  drawn: ReadonlySet<number>,
  letters: ReadonlySet<string>,
): Pick<GuideUpdate, "gone" | "kept"> {
  const gone: number[] = [];
  const kept: number[] = [];
  for (const [at, step] of before.steps.entries()) {
    if (drawn.has(at)) {
      continue;
    }
    const view = drawnView(step);
    if (
      view ||
      (step.parts.length > 0 && !step.parts.some((each) => letters.has(each)))
    ) {
      gone.push(at + 1);
    } else if (step.counts && !step.view) {
      kept.push(at + 1);
    }
  }
  return { gone, kept };
}
