/**
 * A guide edited by hand in the window, as docs/mcp.md describes it: the pictures of
 * the chat that the editor offers, what the editor sends, read as the main process
 * takes it, and the guide that it makes of it, by the same rules as
 * make_assembly_guide, its pictures by their names.
 */
import path from "node:path";
import {
  editRefusals,
  GUIDE_LIMITS,
  type GuideEditRefusal,
  type GuideSource,
  type GuideStepSource,
  heldSteps,
  isGuidePicture,
  keptChapters,
  type StepCounts,
  stepCountsFrom,
} from "../shared/assembly-guide.ts";
import type { ChatLog } from "../shared/chat-log.ts";
import { pictureSize } from "../shared/document/image.ts";
import {
  guidePictureName,
  type KeptGuide,
  type ReadGuide,
} from "./guide-pdf.ts";

/** A picture of the chat that a guide can take: its file and a small preview. */
export interface GuidePictureChoice {
  readonly file: string;
  readonly url: string;
}

/**
 * The file of a picture of the chat as a guide takes it: the still of an animation,
 * which lies beside it, for the animation itself.
 */
export function stillOf(file: string): string {
  return /\.gif$/i.test(file)
    ? path.join(path.dirname(file), "still.jpg")
    : file;
}

/**
 * The pictures of the chat that a guide can take, the newest first and each once:
 * those of the slideshows and of the views of the 3D model, an animation by its
 * still, and the pictures sent with a message while the app has their files, by
 * `sent`; each with the preview that the chat keeps, else the one that `small` makes,
 * which leaves out a picture that it can't make one of, as an animation that the user
 * sent, which has no still beside it.
 */
export function chatGuidePictures(
  log: ChatLog,
  sent: (key: string) => string | undefined,
  small: (file: string) => string | null,
): GuidePictureChoice[] {
  const found = new Map<string, string | null>();
  const add = (file: string, thumb: string | undefined) => {
    const picture = stillOf(file);
    if (!found.has(picture)) {
      found.set(picture, thumb ?? small(picture));
    }
  };
  for (const entry of [...log.entries].reverse()) {
    if (entry.type === "pictures" || entry.type === "views") {
      for (const picture of entry.pictures) {
        add(picture.path, picture.thumb);
      }
    } else if (entry.type === "user") {
      for (const chip of entry.chips) {
        const file = chip.key === undefined ? undefined : sent(chip.key);
        if (file !== undefined) {
          add(file, stillOf(file) === file ? chip.thumb : undefined);
        }
      }
    }
  }
  return [...found].flatMap(([file, url]) => (url ? [{ file, url }] : []));
}

/** A picture of a step in the editor: one that the guide has, by its name, or one of the chat, by its file. */
export type GuidePictureRef =
  { readonly name: string } | { readonly file: string };

/** A step as the editor sends it. */
export interface GuideDraftStep {
  readonly text: string;
  readonly parts: readonly string[];
  /** How many of each part the step puts on, as make_assembly_guide counted them, which the editor keeps. */
  readonly counts?: StepCounts | undefined;
  readonly pictures: readonly GuidePictureRef[];
  readonly tip: string;
  readonly warning: string;
  /** What to hold, as make_assembly_guide wrote it, which the editor keeps. */
  readonly hold?: string | undefined;
  /** The chapter that the step belongs to, which the editor keeps. */
  readonly chapter?: string | undefined;
}

/** A guide as the editor of the window sends it to be saved, from the file of the guide that it edits. */
export interface GuideDraft {
  readonly from: string;
  readonly title: string;
  readonly cover: GuidePictureRef | null;
  readonly steps: readonly GuideDraftStep[];
}

function refOf(raw: unknown): GuidePictureRef | null {
  const ref = (raw ?? {}) as Record<string, unknown>;
  if (isGuidePicture(ref.name)) {
    return { name: ref.name };
  }
  return typeof ref.file === "string" && ref.file.length <= 4096
    ? { file: ref.file }
    : null;
}

function textOf(value: unknown, most: number): string | null {
  return typeof value === "string" && value.length <= most ? value : null;
}

function draftStepOf(raw: unknown): GuideDraftStep | null {
  const step = (raw ?? {}) as Record<string, unknown>;
  const text = textOf(step.text, GUIDE_LIMITS.text);
  const tip = textOf(step.tip, GUIDE_LIMITS.note);
  const warning = textOf(step.warning, GUIDE_LIMITS.note);
  const parts =
    Array.isArray(step.parts) &&
    step.parts.length <= GUIDE_LIMITS.stepParts &&
    step.parts.every((letter) => typeof letter === "string")
      ? (step.parts as string[])
      : null;
  const pictures =
    Array.isArray(step.pictures) &&
    step.pictures.length <= GUIDE_LIMITS.pictures
      ? step.pictures.map(refOf)
      : null;
  const counts = parts ? stepCountsFrom(step.counts, parts) : null;
  const hold =
    step.hold === undefined ? undefined : textOf(step.hold, GUIDE_LIMITS.hold);
  const chapter =
    step.chapter === undefined
      ? undefined
      : textOf(step.chapter, GUIDE_LIMITS.chapter);
  return text !== null &&
    tip !== null &&
    warning !== null &&
    parts &&
    counts !== null &&
    pictures &&
    !pictures.includes(null) &&
    hold !== null &&
    chapter !== null
    ? {
        text,
        parts,
        ...(counts === undefined ? {} : { counts }),
        pictures: pictures as GuidePictureRef[],
        tip,
        warning,
        ...(hold ? { hold } : {}),
        ...(chapter ? { chapter } : {}),
      }
    : null;
}

/** A guide that the editor sends, as the main process takes it; null for anything else. */
export function guideDraftFrom(raw: unknown): GuideDraft | null {
  const draft = (raw ?? {}) as Record<string, unknown>;
  const title = textOf(draft.title, GUIDE_LIMITS.title);
  const cover = draft.cover === null ? null : refOf(draft.cover);
  const steps =
    Array.isArray(draft.steps) &&
    draft.steps.length >= 1 &&
    draft.steps.length <= GUIDE_LIMITS.steps
      ? draft.steps.map(draftStepOf)
      : null;
  return typeof draft.from === "string" &&
    title !== null &&
    (draft.cover === null || cover) &&
    steps &&
    !steps.includes(null)
    ? {
        from: draft.from,
        title,
        cover,
        steps: steps as GuideDraftStep[],
      }
    : null;
}

/**
 * A picture of the chat for a guide, as `read` reads the files of the chat: a PNG or
 * a JPEG, an animation by its still; null where it can't be read or is neither.
 */
export function guidePictureFile(
  file: string,
  read: (file: string) => Uint8Array,
): { readonly bytes: Uint8Array; readonly type: "png" | "jpeg" } | null {
  try {
    const bytes = read(stillOf(file));
    const size = pictureSize(bytes);
    return size ? { bytes, type: size.type } : null;
  } catch {
    return null;
  }
}

/**
 * The guide that an edit of the window makes of the one that it came from, its
 * pictures by their names; or why it can't be made, as editRefusals says, or that a
 * picture is gone. `picture` reads a picture of the chat, as guidePictureFile does.
 */
export function savedGuide(
  from: ReadGuide,
  draft: GuideDraft,
  picture: (
    file: string,
  ) => { readonly bytes: Uint8Array; readonly type: "png" | "jpeg" } | null,
): { readonly kept: KeptGuide } | { readonly refused: GuideEditRefusal[] } {
  const pictures = new Map<string, Uint8Array>();
  const named = (ref: GuidePictureRef): string | null => {
    const read =
      "name" in ref
        ? { bytes: from.picture(ref.name), name: ref.name }
        : (() => {
            const chat = picture(ref.file);
            return chat
              ? {
                  bytes: chat.bytes,
                  name: guidePictureName(chat.bytes, chat.type),
                }
              : { bytes: null, name: "" };
          })();
    if (!read.bytes) {
      return null;
    }
    pictures.set(read.name, read.bytes);
    return read.name;
  };
  const steps = draft.steps.map((step) => ({
    ...step,
    pictures: step.pictures.map(named),
  }));
  const cover = draft.cover === null ? null : named(draft.cover);
  const { piece, chapters = [] } = from.source;
  const own = [
    ...(piece === undefined ? [] : [piece]),
    ...chapters.map((chapter) => chapter.picture),
  ];
  if (
    (draft.cover !== null && cover === null) ||
    own.map((name) => named({ name })).includes(null) ||
    steps.some((step) => step.pictures.includes(null))
  ) {
    return { refused: [{ kind: "gone" }] };
  }
  // What each 3D picture shows goes with it into whichever step has it now.
  const views = new Map(
    from.source.steps.flatMap(({ view }) =>
      view ? [[view.picture, view] as const] : [],
    ),
  );
  const viewOf = (names: readonly (string | null)[]) =>
    names.flatMap((name) => views.get(name as string) ?? [])[0];
  const shown: GuideStepSource[] = steps.map((step) => ({
    text: step.text.trim(),
    parts: step.parts,
    ...(step.counts === undefined ? {} : { counts: step.counts }),
    pictures: step.pictures as string[],
    ...(viewOf(step.pictures) ? { view: viewOf(step.pictures) } : {}),
    ...(step.tip.trim() ? { tip: step.tip.trim() } : {}),
    ...(step.warning.trim() ? { warning: step.warning.trim() } : {}),
    ...(step.hold === undefined ? {} : { hold: step.hold }),
    ...(step.chapter === undefined ? {} : { chapter: step.chapter }),
  }));
  const refused = editRefusals(
    draft.title,
    shown,
    from.source.parts.map((part) => part.letter),
  );
  if (refused.length > 0) {
    return { refused };
  }
  const source: GuideSource = {
    ...from.source,
    title: draft.title.trim(),
    cover,
    ...(from.source.chapters
      ? { chapters: keptChapters(chapters, from.source.steps, shown) }
      : {}),
    steps: heldSteps(shown, from.source.language),
  };
  return { kept: { source, pictures } };
}
