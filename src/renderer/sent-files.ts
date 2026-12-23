/**
 * The files that go with a message of the chat, read as it is sent. A file that was moved,
 * deleted or saved anew since it was attached can't be read any more: the message then
 * stays with the user, without it, rather than go nowhere. As plain functions, so that the
 * tests run them without a page.
 */
import type { Attachment } from "../shared/attachments.ts";
import type { SketchNote } from "../shared/sketch.ts";

/** A file that waits to go with a message, as the page holds it. */
export interface WaitingFile {
  readonly file: Pick<File, "name" | "arrayBuffer">;
  readonly thumb?: string;
  readonly sketch?: SketchNote;
}

/** The files as a message takes them, and those that can't be read any more. */
export async function readFiles<Item extends WaitingFile>(
  items: readonly Item[],
): Promise<{ readonly files: Attachment[]; readonly gone: Item[] }> {
  const read = await Promise.all(
    items.map(async (item) => {
      const { file, thumb, sketch } = item;
      try {
        return {
          name: file.name,
          data: new Uint8Array(await file.arrayBuffer()),
          thumb,
          ...(sketch ? { sketch } : {}),
        };
      } catch {
        return null;
      }
    }),
  );
  return {
    files: read.filter((each) => each !== null),
    gone: items.filter((_item, at) => read[at] === null),
  };
}

/** What the field says once a message came back into it: its words before those typed since. */
export function wordsBack(prompt: string, typed: string): string {
  return [prompt, typed.trim()].filter(Boolean).join("\n");
}
