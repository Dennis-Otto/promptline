/**
 * Files that go with a message of the chat, for reference: pictures, PDFs and text,
 * such as a sketch, a drawing with its sizes or a list of parts. The page sends their
 * bytes; the main process checks them, saves each in a folder of the message inside
 * the folder of the agents, and gives their paths with the prompt, so that Claude Code
 * reads them with its Read tool, which takes pictures and PDFs as they are. Plain
 * functions, so that the page and the main process check alike.
 */
import type { DrawObject } from "./document/model.ts";
import type { Text } from "./i18n.ts";
import { type SketchNote, sketchNoteOf } from "./sketch.ts";

/**
 * The endings of the files that go with a message: what the Read tool of Claude Code
 * reads, and the projects of xTool Studio, which import_xs reads.
 */
export const ATTACHMENT_TYPES = [
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "pdf",
  "txt",
  "md",
  "csv",
  "svg",
  "json",
  "dxf",
  "xs",
] as const;

/** The most files that go with one message. */
export const MAX_ATTACHMENTS = 10;

/** The most bytes of one file: 20 MB. */
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

/** A file that goes with a message: its name, its bytes, and for a picture a small preview. */
export interface Attachment {
  readonly name: string;
  readonly data: Uint8Array;
  /** A preview of a picture as a PNG in a data URL, which the chat shows in its chip. */
  readonly thumb?: string | undefined;
  /** For a sketch drawn in the chat, the part of the artboard that it lies over. */
  readonly sketch?: SketchNote | undefined;
}

/** The ending of a name, in small letters, without its dot; "" for none. */
function ending(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** Whether a file of a name goes with a message, by its ending. */
export function attachable(name: string): boolean {
  return (ATTACHMENT_TYPES as readonly string[]).includes(ending(name));
}

/**
 * The files that the page sent with a message, or why they can't go with it: too
 * many, one that is no file or has a note of a sketch that is none, of a kind that
 * the agent can't read, or too large. Nothing sent is no files.
 */
export function attachmentsOf(raw: unknown, text: Text): Attachment[] | string {
  if (raw === undefined || raw === null) {
    return [];
  }
  if (!Array.isArray(raw) || raw.length > MAX_ATTACHMENTS) {
    return text("chat.tooManyFiles", { count: MAX_ATTACHMENTS });
  }
  for (const each of raw as unknown[]) {
    const file = (each ?? {}) as Record<string, unknown>;
    if (typeof file.name !== "string" || !(file.data instanceof Uint8Array)) {
      return text("chat.noFile");
    }
    if (!attachable(file.name)) {
      return text("chat.fileKind", { name: file.name });
    }
    if (file.data.length > MAX_ATTACHMENT_BYTES) {
      return text("chat.fileTooLarge", { name: file.name, size: 20 });
    }
    if (file.sketch !== undefined && sketchNoteOf(file.sketch) === null) {
      return text("chat.noFile");
    }
  }
  return raw as Attachment[];
}

/**
 * A name that is safe for a file of its own: its last part only, any character but a
 * letter, a digit, a space, a dot, a dash or an underscore as an underscore, no dot or
 * space at its start, at most 100 characters with its ending, and apart from the names
 * already taken, which it joins, by a number before its ending.
 */
export function safeName(name: string, taken: Set<string>): string {
  const last = name.split(/[\\/]/).pop() as string;
  const cleaned = last
    .replace(/[^\p{L}\p{N} ._-]/gu, "_")
    .replace(/^[. ]+/, "");
  const end = ending(cleaned);
  const stem = (end ? cleaned.slice(0, -(end.length + 1)) : cleaned).slice(
    0,
    90,
  );
  const suffix = end ? `.${end}` : "";
  let chosen = `${stem || "file"}${suffix}`;
  for (let n = 2; taken.has(chosen.toLowerCase()); n += 1) {
    chosen = `${stem || "file"} (${n})${suffix}`;
  }
  taken.add(chosen.toLowerCase());
  return chosen;
}

/**
 * The prompt with the paths of the files that go with it, for the agent to read; as it
 * is without. SVG files the agent places with import_svg rather than reading them, as
 * writing their paths out again takes long, and the projects of xTool Studio, which
 * are zips, it imports with import_xs.
 */
export function withAttachments(
  prompt: string,
  paths: readonly string[],
): string {
  if (paths.length === 0) {
    return prompt;
  }
  const list = paths.map((path) => `- ${path}`).join("\n");
  const svg = paths.some((path) => /\.svg$/i.test(path))
    ? "\nPlace the SVG files with import_svg, which reads them; don't read them yourself."
    : "";
  const xs = paths.some((path) => /\.xs$/i.test(path))
    ? "\nImport the projects of xTool Studio (.xs) with import_xs, which reads them; don't read them yourself."
    : "";
  return `${prompt}\n\nThe user attached these files for reference; read each with the Read tool:\n${list}${svg}${xs}`.trimStart();
}

/** The kind of what a message points to: an object of the document, or a group of them. */
export type ReferenceKind = DrawObject["kind"] | "group";

/** An object or a group of the document that a message points to: its id, its name and its kind. */
export interface ObjectReference {
  readonly id: string;
  readonly name: string;
  readonly kind: ReferenceKind;
}

/** The kinds that a message points to. */
export const REFERENCE_KINDS: readonly ReferenceKind[] = [
  "rect",
  "ellipse",
  "path",
  "text",
  "image",
  "group",
];

/** The most objects that one message points to. */
export const MAX_REFERENCES = 100;

/** The objects that the page sent with a message, those that aren't left out; none for nothing sent. */
export function referencesOf(raw: unknown): ObjectReference[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.slice(0, MAX_REFERENCES).flatMap((each: unknown) => {
    const reference = (each ?? {}) as Record<string, unknown>;
    return typeof reference.id === "string" &&
      typeof reference.name === "string" &&
      REFERENCE_KINDS.includes(reference.kind as ReferenceKind)
      ? [
          {
            id: reference.id,
            name: reference.name,
            kind: reference.kind as ReferenceKind,
          },
        ]
      : [];
  });
}

const KIND_NAMES: Record<ReferenceKind, string> = {
  group: "a group",
  rect: "a rectangle",
  ellipse: "an ellipse",
  path: "a path",
  text: "a text",
  image: "a picture",
};

/** The prompt with the objects of the document that it points to, for the agent to find; as it is without. */
export function withReferences(
  prompt: string,
  references: readonly ObjectReference[],
): string {
  if (references.length === 0) {
    return prompt;
  }
  const list = references
    .map((each) => `- "${each.name}" (id ${each.id}, ${KIND_NAMES[each.kind]})`)
    .join("\n");
  return `${prompt}\n\nThe user points to these objects of the document, which get_document gives:\n${list}`.trimStart();
}
