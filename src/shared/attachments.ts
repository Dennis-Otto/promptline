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
 * reads, the projects of xTool Studio and xTool Creative Space, which import_xs reads,
 * the files of Illustrator, whose PDF inside import_pdf reads, and the models of 3D
 * that xTool Studio engraves inside a crystal, which add_3d_model reads.
 */
export const ATTACHMENT_TYPES = [
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "pdf",
  "ai",
  "txt",
  "md",
  "csv",
  "svg",
  "json",
  "dxf",
  "xs",
  "xcs",
  "stl",
  "obj",
  "mtl",
  "ply",
  "3mf",
  "amf",
  "glb",
] as const;

/**
 * The most files that go with one message: as many as the parts of a project, such as
 * the walls, the lid and the wheels of a box, each an SVG of its own.
 */
export const MAX_ATTACHMENTS = 50;

/** The most bytes of one file: 20 MB. */
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

/** The most bytes of all files of one message together: 200 MB, as ten of the largest. */
export const MAX_MESSAGE_BYTES = 200 * 1024 * 1024;

const MB = 1024 * 1024;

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
  let bytes = 0;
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
    bytes += file.data.length;
    if (bytes > MAX_MESSAGE_BYTES) {
      return text("chat.filesTooLarge", { size: MAX_MESSAGE_BYTES / MB });
    }
    if (file.sketch !== undefined && sketchNoteOf(file.sketch) === null) {
      return text("chat.noFile");
    }
  }
  return raw as Attachment[];
}

/** Why a file chosen for a message stays out: its kind, its size, one too many, or too many bytes in all. */
export type LeftOut = "kind" | "large" | "many" | "total";

/**
 * The files chosen for the next message that go with it, by their index, and those
 * that stay out with why, after what waits already: each that the agent can't read,
 * that is larger than 20 MB, past the most files, or past the bytes of a message.
 */
export function admitted(
  chosen: readonly { readonly name: string; readonly size: number }[],
  waiting: { readonly count: number; readonly bytes: number },
): {
  readonly taken: readonly number[];
  readonly left: readonly { readonly name: string; readonly why: LeftOut }[];
} {
  let { count, bytes } = waiting;
  const taken: number[] = [];
  const left: { name: string; why: LeftOut }[] = [];
  chosen.forEach(({ name, size }, at) => {
    const why: LeftOut | null = !attachable(name)
      ? "kind"
      : size > MAX_ATTACHMENT_BYTES
        ? "large"
        : count >= MAX_ATTACHMENTS
          ? "many"
          : bytes + size > MAX_MESSAGE_BYTES
            ? "total"
            : null;
    if (why) {
      left.push({ name, why });
    } else {
      taken.push(at);
      count += 1;
      bytes += size;
    }
  });
  return { taken, left };
}

/** The most names that a line of the chat lists before it counts the rest. */
export const NAMES_SHOWN = 3;

const LEFT_OUT: readonly LeftOut[] = ["kind", "large", "many", "total"];

/**
 * One line of the chat that says which files stayed out and why, a sentence for each
 * reason with at most NAMES_SHOWN names and how many more; null where none did.
 */
export function leftOutLine(
  left: readonly { readonly name: string; readonly why: LeftOut }[],
  text: Text,
): string | null {
  const sentences = LEFT_OUT.flatMap((why) => {
    const names = left
      .filter((each) => each.why === why)
      .map((each) => each.name);
    if (names.length === 0) {
      return [];
    }
    const shown = names.slice(0, NAMES_SHOWN).join(", ");
    const listed =
      names.length > NAMES_SHOWN
        ? text("chat.andMore", {
            names: shown,
            count: names.length - NAMES_SHOWN,
          })
        : shown;
    const reason =
      why === "kind"
        ? text("chat.leftOutKind")
        : why === "large"
          ? text("chat.leftOutLarge", { size: MAX_ATTACHMENT_BYTES / MB })
          : why === "many"
            ? text("chat.tooManyFiles", { count: MAX_ATTACHMENTS })
            : text("chat.filesTooLarge", { size: MAX_MESSAGE_BYTES / MB });
    return [`${reason} ${text("chat.leftOut", { names: listed })}`];
  });
  return sentences.length > 0 ? sentences.join(" ") : null;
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
 * is without. An SVG file the agent reads with read_svg, which shows all of it, where
 * the Read tool cuts long lines of path data, so that it can build on it and improve
 * it; it places it with import_svg, at its own size or another, rather than writing
 * its paths out again, which takes long, and changes it there with the tools; a DXF it
 * places the same way. The
 * projects of xTool Studio, which are zips, and of xTool Creative Space it imports
 * with import_xs; a PDF or a file .ai of Illustrator it places as vectors with
 * import_pdf.
 */
export function withAttachments(
  prompt: string,
  paths: readonly string[],
): string {
  if (paths.length === 0) {
    return prompt;
  }
  const list = paths.map((path) => `- ${path}`).join("\n");
  return `${prompt}\n\nThe user attached these files for reference; read each with the Read tool:\n${list}${toolNotes(paths)}`.trimStart();
}

/** What the agent does with the SVG files, the PDFs and the projects of xTool Studio and xTool Creative Space among the files of a message. */
function toolNotes(paths: readonly string[]): string {
  const svg = paths.some((path) => /\.svg$/i.test(path))
    ? "\nFor the SVG files, read_svg shows what each holds, all of its markup in parts, where the Read tool cuts long lines: read them where you build on them, change or improve them. Place them with import_svg, with own_size to keep the size that a file gives, such as parts drawn to measure, and with as_in_file where a file isn't all one outline to cut, rather than writing their paths out again, then change the shapes with the tools, such as join_paths, smooth_path, normalize_paths and update_object."
    : "";
  const dxf = paths.some((path) => /\.dxf$/i.test(path))
    ? "\nPlace the DXF files with import_svg, with own_size to keep their size and as_in_file so that each of their layers is cut, scored or engraved as it says; don't read them yourself."
    : "";
  const xs = paths.some((path) => /\.xc?s$/i.test(path))
    ? "\nImport the projects of xTool Studio (.xs) and of xTool Creative Space (.xcs) with import_xs, which reads them; don't read them yourself."
    : "";
  const pdf = paths.some((path) => /\.(pdf|ai)$/i.test(path))
    ? "\nWhere the user wants a PDF or an Illustrator file (.ai) on the canvas, such as a template to cut, place it as vectors with import_pdf, true to size, rather than drawing it again or placing a picture of it; tell the user of text without outlines that it reports. Don't read a file .ai yourself: import_pdf reads it."
    : "";
  return `${svg}${dxf}${pdf}${xs}`;
}

/**
 * The message with the files that went with it as parts of it, as Claude Code gets
 * those of a message written while it works: the pictures, the PDFs and the texts come
 * with the message, in their order, `shown` of them; the SVG files and the projects of
 * xTool Studio by their paths, which the tools of Promptline read.
 */
export function withShownAttachments(
  prompt: string,
  paths: readonly string[],
  shown: number,
): string {
  if (paths.length === 0) {
    return prompt;
  }
  const list = paths.map((path) => `- ${path}`).join("\n");
  const parts =
    shown === 0
      ? ""
      : shown === 1
        ? "\nThe picture or document among them comes with this message."
        : `\nThe ${shown} pictures and documents among them come with this message, in this order.`;
  return `${prompt}\n\nThe user attached these files:\n${list}${parts}${toolNotes(paths)}`.trimStart();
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
