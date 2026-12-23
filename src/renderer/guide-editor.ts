/**
 * The editor of an assembly guide in the window, as docs/mcp.md describes it: the
 * title, the cover picture, and each step's words, tip, caution and pictures, which
 * come from the pictures of the chat; the steps dragged into another order, added and
 * deleted. Save makes a new version of the PDF by the rules of make_assembly_guide,
 * which the editor tells before it sends. What decides is here, as plain functions;
 * index.ts wires them to the sheet.
 */
import { GripVertical, Plus, Trash2, X } from "lucide";
import type {
  GuideDraft,
  GuidePictureChoice,
  GuidePictureRef,
} from "../main/guide-edit.ts";
import {
  editRefusals,
  GUIDE_LIMITS,
  type GuideEditRefusal,
  type GuideSource,
  movedSteps,
  type StepCounts,
} from "../shared/assembly-guide.ts";
import type { GuideUpdate } from "../shared/guide-update.ts";
import type { MessageKey, Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** A step as the editor holds it: an id of its own while it moves, and its pictures. */
export interface EditorStep {
  readonly id: number;
  readonly text: string;
  readonly tip: string;
  readonly warning: string;
  /** The chapter that the step belongs to, as the guide was made. */
  readonly chapter?: string | undefined;
  readonly parts: readonly string[];
  /** How many of each part the step puts on, and what to hold, as the guide was made: kept as they are. */
  readonly counts?: StepCounts | undefined;
  readonly hold?: string | undefined;
  readonly pictures: readonly GuidePictureRef[];
}

/** A guide as the editor holds it, from the file of the guide that it edits. */
export interface EditorGuide {
  readonly from: string;
  readonly title: string;
  readonly cover: GuidePictureRef | null;
  /** The finished piece in 3D by the name of its picture, the cover without another; null without one. */
  readonly piece: string | null;
  /** The parts on their plates as SVG, the cover without either. */
  readonly design: string | null;
  readonly letters: readonly string[];
  readonly steps: readonly EditorStep[];
}

/** Where a picture chosen in the picker goes: a step's own, in place of one, or the cover. */
export type Picking =
  | { readonly kind: "add"; readonly step: number }
  | { readonly kind: "swap"; readonly step: number; readonly at: number }
  | { readonly kind: "cover" };

/** A guide of the chat in the editor, as its file keeps it. */
export function editorOf(from: string, source: GuideSource): EditorGuide {
  return {
    from,
    title: source.title,
    cover: source.cover === null ? null : { name: source.cover },
    piece: source.piece ?? null,
    design: source.design,
    letters: source.parts.map((part) => part.letter),
    steps: source.steps.map((step, id) => ({
      id,
      text: step.text,
      tip: step.tip ?? "",
      warning: step.warning ?? "",
      parts: step.parts,
      ...(step.counts === undefined ? {} : { counts: step.counts }),
      ...(step.hold === undefined ? {} : { hold: step.hold }),
      ...chapterOf(step),
      pictures: step.pictures.map((name) => ({ name })),
    })),
  };
}

/** A picture of the editor by what it is: one of the guide by its name, one of the chat by its file. */
export function pictureKey(picture: GuidePictureRef): string {
  return "name" in picture ? `name:${picture.name}` : `file:${picture.file}`;
}

/** The whole design as a picture of its own, which runs nothing. */
export function designUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * The address of a picture of the editor: of the guide from what the guide gives,
 * of the chat from the pictures that the picker offers; empty where neither has it.
 */
export function pictureUrlOf(
  picture: GuidePictureRef,
  guide: Readonly<Record<string, string>>,
  chat: readonly GuidePictureChoice[],
): string {
  return "name" in picture
    ? (guide[picture.name] ?? "")
    : (chat.find((choice) => choice.file === picture.file)?.url ?? "");
}

/** A step of the editor: its handle to drag, its number, its words, its notes and its pictures. */
function stepHtml(
  step: EditorStep,
  at: number,
  count: number,
  url: (picture: GuidePictureRef) => string,
  text: Text,
): string {
  const n = at + 1;
  const pictures = step.pictures
    .map(
      (picture, number) =>
        `<li class="guide-edit-picture"><button type="button" class="guide-edit-swap" data-swap="${number}" aria-label="${escapeHtml(text("guide.swapPicture", { number: number + 1, n }))}" title="${escapeHtml(text("guide.swapPicture", { number: number + 1, n }))}"><img class="guide-edit-thumb" src="${escapeHtml(url(picture))}" alt=""></button><button type="button" class="guide-edit-unpicture" data-remove="${number}" aria-label="${escapeHtml(text("guide.removePicture", { number: number + 1, n }))}" title="${escapeHtml(text("guide.removePicture", { number: number + 1, n }))}">${iconOfSize(X, 12)}</button></li>`,
    )
    .join("");
  const more =
    step.pictures.length < GUIDE_LIMITS.pictures
      ? `<li><button type="button" class="guide-edit-add-picture" aria-label="${escapeHtml(text("guide.addPicture"))}" title="${escapeHtml(text("guide.addPicture"))}">${iconOfSize(Plus, 18)}</button></li>`
      : "";
  const field = (
    name: "tip" | "warning",
    hint: "guide.tipHint" | "guide.warningHint",
  ) =>
    `<input type="text" class="guide-edit-note" name="${name}" maxlength="${GUIDE_LIMITS.note}" value="${escapeHtml(step[name])}" placeholder="${escapeHtml(text(hint))}" aria-label="${escapeHtml(text(hint))}">`;
  return `<li class="guide-edit-step" data-id="${step.id}"><div class="guide-edit-side"><button type="button" class="guide-edit-handle" aria-label="${escapeHtml(text("guide.moveStep", { n }))}" title="${escapeHtml(text("guide.moveStep", { n }))}">${iconOfSize(GripVertical, 16)}</button><span class="guide-edit-number">${n}</span></div><div class="guide-edit-fields"><textarea class="guide-edit-text" name="text" rows="2" maxlength="${GUIDE_LIMITS.text}" aria-label="${escapeHtml(text("guide.stepText", { n }))}">${escapeHtml(step.text)}</textarea><div class="guide-edit-notes">${field("tip", "guide.tipHint")}${field("warning", "guide.warningHint")}</div><ul class="guide-edit-pictures">${pictures}${more}</ul></div><button type="button" class="guide-edit-delete" aria-label="${escapeHtml(text("guide.deleteStep", { n }))}" title="${escapeHtml(text("guide.deleteStep", { n }))}"${count === 1 ? " disabled" : ""}>${iconOfSize(Trash2, 16)}</button></li>`;
}

/** The steps of the editor, each with its number, and the button that adds one. */
export function stepsHtml(
  editor: EditorGuide,
  url: (picture: GuidePictureRef) => string,
  text: Text,
): string {
  const steps = editor.steps
    .map((step, at) => {
      const heading =
        step.chapter !== undefined &&
        step.chapter !== editor.steps[at - 1]?.chapter
          ? `<li class="guide-edit-chapter">${escapeHtml(step.chapter)}</li>`
          : "";
      return `${heading}${stepHtml(step, at, editor.steps.length, url, text)}`;
    })
    .join("");
  const add =
    editor.steps.length < GUIDE_LIMITS.steps
      ? `<button type="button" class="guide-edit-add-step">${iconOfSize(Plus, 14)}${escapeHtml(text("guide.addStep"))}</button>`
      : "";
  return `<ol class="guide-edit-steps">${steps}</ol>${add}`;
}

/** What a cover without a picture shows: the finished piece in 3D, else the parts on their plates; "" for neither. */
export function wholeUrl(
  editor: EditorGuide,
  url: (picture: GuidePictureRef) => string,
): string {
  return editor.piece !== null
    ? url({ name: editor.piece })
    : editor.design === null
      ? ""
      : designUrl(editor.design);
}

/** The name of what a cover without a picture shows. */
function wholeText(editor: EditorGuide, text: Text): string {
  return text(editor.piece === null ? "guide.coverDesign" : "guide.coverPiece");
}

/** The cover of the editor: its picture, or the whole piece, with the button that changes it. */
export function coverHtml(
  editor: EditorGuide,
  url: (picture: GuidePictureRef) => string,
  text: Text,
): string {
  const shown =
    editor.cover === null ? wholeUrl(editor, url) : url(editor.cover);
  return `<button type="button" class="guide-edit-cover" aria-label="${escapeHtml(text("guide.changeCover"))}" title="${escapeHtml(text("guide.changeCover"))}">${shown ? `<img class="guide-edit-cover-picture" src="${escapeHtml(shown)}" alt="">` : ""}<span>${escapeHtml(editor.cover === null ? wholeText(editor, text) : text("guide.changeCover"))}</span></button>`;
}

/**
 * The pictures of the chat to choose from, the newest first; for the cover, the whole
 * piece first; a word where the chat has none.
 */
export function pickerHtml(
  choices: readonly GuidePictureChoice[],
  picking: Picking,
  editor: EditorGuide,
  url: (picture: GuidePictureRef) => string,
  text: Text,
): string {
  const shown = picking.kind === "cover" ? wholeUrl(editor, url) : "";
  const whole = shown
    ? `<li><button type="button" class="guide-pick" data-design="true"><img class="guide-pick-picture" src="${escapeHtml(shown)}" alt=""><span>${escapeHtml(wholeText(editor, text))}</span></button></li>`
    : "";
  const pictures = choices
    .map(
      (choice, at) =>
        `<li><button type="button" class="guide-pick" data-pick="${at}" aria-label="${escapeHtml(text("chat.mediaShow", { number: at + 1 }))}"><img class="guide-pick-picture" src="${escapeHtml(choice.url)}" alt=""></button></li>`,
    )
    .join("");
  const none =
    choices.length === 0
      ? `<p class="guide-pick-none">${escapeHtml(text("guide.noPictures"))}</p>`
      : "";
  return `<h3 class="guide-pick-title">${escapeHtml(text("guide.choosePicture"))}</h3>${none}<ul class="guide-pick-grid">${whole}${pictures}</ul>`;
}

/** The editor with other steps. */
function withSteps(
  editor: EditorGuide,
  steps: readonly EditorStep[],
): EditorGuide {
  return { ...editor, steps };
}

/** The editor with a field of a step as typed. */
export function typed(
  editor: EditorGuide,
  step: number,
  field: "text" | "tip" | "warning",
  value: string,
): EditorGuide {
  return withSteps(
    editor,
    editor.steps.map((each, at) =>
      at === step ? { ...each, [field]: value } : each,
    ),
  );
}

/** The editor with a picture chosen where `picking` says: a step's own, in place of one, or the cover. */
export function picked(
  editor: EditorGuide,
  picking: Picking,
  picture: GuidePictureRef | null,
): EditorGuide {
  if (picking.kind === "cover") {
    return { ...editor, cover: picture };
  }
  if (picture === null) {
    return editor;
  }
  return withSteps(
    editor,
    editor.steps.map((step, at) => {
      if (at !== picking.step) {
        return step;
      }
      const pictures =
        picking.kind === "add"
          ? [...step.pictures, picture].slice(0, GUIDE_LIMITS.pictures)
          : step.pictures.map((each, number) =>
              number === picking.at ? picture : each,
            );
      return { ...step, pictures };
    }),
  );
}

/** The editor without a picture of a step. */
export function unpictured(
  editor: EditorGuide,
  step: number,
  picture: number,
): EditorGuide {
  return withSteps(
    editor,
    editor.steps.map((each, at) =>
      at === step
        ? {
            ...each,
            pictures: each.pictures.filter((_, number) => number !== picture),
          }
        : each,
    ),
  );
}

/** The chapter of a step, for another in the same; nothing without one. */
function chapterOf(
  step: { readonly chapter?: string | undefined } | undefined,
): { chapter?: string } {
  return step?.chapter === undefined ? {} : { chapter: step.chapter };
}

/** The editor with a new step at its end, without words or pictures yet. */
export function withNewStep(editor: EditorGuide): EditorGuide {
  const id = Math.max(-1, ...editor.steps.map((step) => step.id)) + 1;
  return withSteps(editor, [
    ...editor.steps,
    {
      id,
      text: "",
      tip: "",
      warning: "",
      parts: [],
      pictures: [],
      ...chapterOf(editor.steps.at(-1)),
    },
  ]);
}

/** The editor without a step, which keeps one at least. */
export function withoutStep(editor: EditorGuide, step: number): EditorGuide {
  return editor.steps.length < 2
    ? editor
    : withSteps(
        editor,
        editor.steps.filter((_, at) => at !== step),
      );
}

/** The editor with a step moved to another place, held to the steps, in the chapter that it comes to lie in. */
export function movedStep(
  editor: EditorGuide,
  from: number,
  to: number,
): EditorGuide {
  if (!editor.steps[from]) {
    return editor;
  }
  const place = Math.min(Math.max(to, 0), editor.steps.length - 1);
  return withSteps(editor, movedSteps(editor.steps, from, place));
}

/**
 * The editor with its steps in the order of their ids, as a drag left them; others after.
 * The one step that the drag moved comes into the chapter that it lies in then, as by the
 * arrow keys.
 */
export function ordered(
  editor: EditorGuide,
  ids: readonly number[],
): EditorGuide {
  const at = (id: number) => {
    const place = ids.indexOf(id);
    return place === -1 ? ids.length : place;
  };
  const steps = [...editor.steps].sort((a, b) => at(a.id) - at(b.id));
  // The step without which both orders are the same.
  const others = (all: readonly EditorStep[], moved: EditorStep) =>
    all
      .filter((step) => step !== moved)
      .map((step) => step.id)
      .join();
  const from = editor.steps.findIndex(
    (step, place) =>
      steps[place] !== step &&
      others(steps, step) === others(editor.steps, step),
  );
  return from < 0
    ? withSteps(editor, steps)
    : movedStep(editor, from, steps.indexOf(editor.steps[from] as EditorStep));
}

/** Why the guide of the editor can't be saved, by its pictures as they are chosen. */
export function editorRefusals(editor: EditorGuide): GuideEditRefusal[] {
  return editRefusals(
    editor.title,
    editor.steps.map((step) => ({
      text: step.text,
      parts: step.parts,
      pictures: step.pictures.map(pictureKey),
    })),
    editor.letters,
  );
}

/** The guide of the editor as it goes to be saved. */
export function draftOf(editor: EditorGuide): GuideDraft {
  return {
    from: editor.from,
    title: editor.title,
    cover: editor.cover,
    steps: editor.steps.map((step) => ({
      text: step.text,
      parts: step.parts,
      ...(step.counts === undefined ? {} : { counts: step.counts }),
      pictures: step.pictures,
      tip: step.tip,
      warning: step.warning,
      ...(step.hold === undefined ? {} : { hold: step.hold }),
      ...chapterOf(step),
    })),
  };
}

/** Whether the editor holds anything else than what it opened with, which closing it would lose. */
export function changedGuide(opened: EditorGuide, now: EditorGuide): boolean {
  return JSON.stringify(draftOf(opened)) !== JSON.stringify(draftOf(now));
}

/** The most parts that the editor names of those that the design has otherwise now. */
const NAMED_CHANGES = 12;

/**
 * What the editor says as it opens a guide whose design changed since it was made, by the
 * letters of the parts that changed; null where none did.
 */
export function outdatedText(
  changed: readonly string[],
  text: Text,
): string | null {
  if (changed.length === 0) {
    return null;
  }
  const named = changed.slice(0, NAMED_CHANGES);
  return text("guide.outdated", {
    parts: [...named, ...(changed.length > named.length ? ["…"] : [])].join(
      ", ",
    ),
  });
}

/**
 * What the editor says after it brought a guide to the design of now: that it did, and
 * what is left for the user, each as a sentence.
 */
export function updatedText(
  { gone, kept, added }: GuideUpdate,
  text: Text,
): string {
  const listed = (key: MessageKey, items: readonly (string | number)[]) =>
    items.length > 0 ? [text(key, { list: items.join(", ") })] : [];
  return [
    text("guide.updated"),
    ...listed("guide.updatedGone", gone),
    ...listed("guide.updatedKept", kept),
    ...listed("guide.updatedAdded", added),
  ].join(" ");
}

/** What the editor says for why a guide can't be saved, each reason a sentence. */
export function editRefusalText(
  refusals: readonly GuideEditRefusal[],
  text: Text,
): string {
  if (refusals.length === 0) {
    return text("guide.refusedFailed");
  }
  const plain = {
    title: "guide.refusedTitle",
    gone: "guide.refusedGone",
    model: "guide.refusedModel",
  } as const;
  const steps = {
    text: "guide.refusedText",
    bare: "guide.refusedBare",
    borrowed: "guide.refusedBorrowed",
  } as const;
  return refusals
    .map((refusal) =>
      refusal.kind === "title" ||
      refusal.kind === "gone" ||
      refusal.kind === "model"
        ? text(plain[refusal.kind])
        : refusal.kind === "letters"
          ? text("guide.refusedLetters", {
              letters: refusal.letters.join(", "),
            })
          : text(steps[refusal.kind], { steps: refusal.steps.join(", ") }),
    )
    .join(" ");
}

/**
 * The place that a step dragged to `y` takes among the other steps, by the middles of
 * their boxes from top to bottom: before the first whose middle lies below it, else
 * after the last.
 */
export function stepDropPlace(middles: readonly number[], y: number): number {
  const below = middles.findIndex((middle) => y < middle);
  return below === -1 ? middles.length : below;
}
