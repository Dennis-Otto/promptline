/**
 * What the user writes in the chat while the agent works, for the agent to read at its
 * next step: Claude Code takes it on its input as it comes and reads it after the tool
 * that runs, and Codex, which reads its input once, stops there and goes on with it in
 * the same session. Nothing is lost of what the agent did before.
 */
import { cutText } from "../../shared/cut-text.ts";

/**
 * A part of a message beside its words, as Claude Code takes it on its input: a picture,
 * a PDF or the text of a file, which it sees without a tool of its own.
 */
export type MessageBlock =
  | {
      readonly type: "image";
      readonly source: {
        readonly type: "base64";
        readonly media_type: string;
        readonly data: string;
      };
    }
  | {
      readonly type: "document";
      readonly source:
        | {
            readonly type: "base64";
            readonly media_type: "application/pdf";
            readonly data: string;
          }
        | {
            readonly type: "text";
            readonly media_type: "text/plain";
            readonly data: string;
          };
      readonly title: string;
    };

/** A message that the user wrote while a turn of the agent ran. */
export interface Steer {
  /** The id that the page gave it, by which it shows the message when the agent took it. */
  readonly id: string;
  /** What the agent reads. */
  readonly prompt: string;
  /** The pictures that went with it, as files, which Codex sees as it goes on. */
  readonly images?: readonly string[];
  /** The files that went with it, as parts of the message, which Claude Code sees with it. */
  readonly blocks?: readonly MessageBlock[];
  /**
   * A note of Promptline for Claude Code, not a message of the user, such as that a
   * limit of the plan runs short: it goes as it is, and the chat shows nothing of it.
   */
  readonly note?: true;
}

/** The types of the pictures that go with a message, by their endings. */
const PICTURE_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

/** The longer side of a picture of a message written meanwhile, in pixels, as large as the model sees one. */
export const STEER_PIXELS = 1568;

/** The most bytes of a picture that goes as it is, which base64 makes 5 MB, the most that the model takes. */
export const MAX_PICTURE_BYTES = 3_750_000;

/** The most characters of the text of a file that go with a message; the rest is left out. */
export const MAX_TEXT_CHARACTERS = 100_000;

/** The most bytes of the parts of one message in base64, well below what one request may carry. */
export const MAX_BLOCK_BYTES = 20_000_000;

/** Whether the agent sees a file of this name as a picture. */
export function isPicture(name: string): boolean {
  return /\.(png|jpe?g|gif|webp)$/i.test(name);
}

/**
 * Whether a tool of Promptline reads a file of this name by its path: an SVG, a project
 * of xTool Studio or xTool Creative Space, a file of Illustrator, whose PDF inside
 * import_pdf reads, or a model of 3D, which would come to the model as text that it
 * can't read, or as thousands of lines of numbers.
 */
export function readByTool(name: string): boolean {
  return /\.(svg|xc?s|ai|stl|obj|mtl|ply|3mf|amf|glb)$/i.test(name);
}

/**
 * The files of a message written while Claude Code works, as parts of it, so that it
 * sees them without the tool Read, which a turn started without files doesn't have:
 * each picture small, as `shrink` makes it a JPEG, or as it is where it can't and it
 * isn't too large; a PDF as it is; the text of any other file, cut after
 * MAX_TEXT_CHARACTERS. The SVG files, the projects of xTool Studio and xTool Creative
 * Space, the files of Illustrator and the models of 3D stay out, as the tools of
 * Promptline read them by their paths. Past MAX_BLOCK_BYTES, the rest stays
 * out too, and a picture too large for the model.
 */
export function messageBlocks(
  files: readonly { readonly name: string; readonly data: Uint8Array }[],
  shrink: (bytes: Uint8Array) => Uint8Array | null,
): MessageBlock[] {
  const blocks: MessageBlock[] = [];
  let bytes = 0;
  const fits = (data: string) => {
    bytes += data.length;
    return bytes <= MAX_BLOCK_BYTES;
  };
  for (const file of files) {
    if (readByTool(file.name)) {
      continue;
    }
    const ending = file.name
      .slice(file.name.lastIndexOf(".") + 1)
      .toLowerCase();
    const picture = PICTURE_TYPES[ending];
    if (picture) {
      const small = shrink(file.data);
      if (!small && file.data.length > MAX_PICTURE_BYTES) {
        continue;
      }
      const data = Buffer.from(small ?? file.data).toString("base64");
      if (fits(data)) {
        blocks.push({
          type: "image",
          source: {
            type: "base64",
            media_type: small ? "image/jpeg" : picture,
            data,
          },
        });
      }
      continue;
    }
    if (ending === "pdf") {
      const data = Buffer.from(file.data).toString("base64");
      if (fits(data)) {
        blocks.push({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data },
          title: file.name,
        });
      }
      continue;
    }
    const whole = new TextDecoder().decode(file.data);
    const data = cutText(whole, MAX_TEXT_CHARACTERS);
    if (fits(data)) {
      blocks.push({
        type: "document",
        source: { type: "text", media_type: "text/plain", data },
        title:
          data.length < whole.length
            ? `${file.name}, the first ${MAX_TEXT_CHARACTERS} of ${whole.length} characters`
            : file.name,
      });
    }
  }
  return blocks;
}

/**
 * The messages that wait for the turn that runs: the page adds them, and the turn takes
 * them as it can, hearing of each new one at once.
 */
export class Steering {
  readonly #waiting: Steer[] = [];
  #listener: (() => void) | null = null;

  /** Adds a message, which waits until a turn takes it. */
  add(steer: Steer): void {
    this.#waiting.push(steer);
    this.#listener?.();
  }

  /** How many messages wait. */
  get waiting(): number {
    return this.#waiting.length;
  }

  /** The messages that wait, the oldest first, which no longer wait then. */
  take(): Steer[] {
    return this.#waiting.splice(0);
  }

  /** Calls the listener at each message added, or no longer with null. */
  listen(listener: (() => void) | null): void {
    this.#listener = listener;
  }
}

/**
 * What the agent reads of messages that the user wrote while it worked: that it takes
 * them into account from now on, and, where it was `stopped` to read them, that it goes
 * on from where it was.
 */
export function steerPrompt(
  prompts: readonly string[],
  stopped = false,
): string {
  const said = prompts.join("\n\n");
  return stopped
    ? `The user stopped you to write this while you were working. What you did so far stays; go on with the task from where you were, as it says now:\n\n${said}`
    : `The user wrote this while you were working; take it into account from now on:\n\n${said}`;
}
