/**
 * What the requests for pictures to the APIs of OpenAI, Google and OpenRouter share: how
 * long they may take, their answers, which may break off on the way, and the files of
 * the pictures that they send.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

/**
 * How long a request for a picture may take, in ms: far longer than the minute or two
 * that a picture takes, as an answer that comes late is paid all the same, but not
 * without end, as where the connection stands still.
 */
export const PICTURE_LIMIT = 10 * 60_000;

/** The signal of a request for a picture: of the job that the user may cancel, where it has one, and of its time. */
export function pictureSignal(job?: AbortSignal): AbortSignal {
  const limit = AbortSignal.timeout(PICTURE_LIMIT);
  return job ? AbortSignal.any([job, limit]) : limit;
}

/** The JSON of an answer, null where it is none; why, where it broke off before its end. */
export async function answerOf<Body>(
  response: Response,
): Promise<{ readonly body: Body | null } | { readonly broken: string }> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    return { broken: (error as Error).message };
  }
  try {
    return { body: JSON.parse(text) as Body };
  } catch {
    return { body: null };
  }
}

/** The ending of a file of a picture of its type, PNG unless the API says otherwise. */
function endingOf(type: unknown): string {
  return type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
}

/**
 * Saves the pictures that an API sent as base64 in a folder, and gives their files; or
 * why they couldn't be saved, as on a full disk, which is no reason to forget what they
 * cost: whoever asked adds that either way.
 */
export function savedPictures(
  folder: string,
  name: string,
  pictures: readonly { readonly data: string; readonly type?: unknown }[],
): { files: string[] } | { why: string } {
  try {
    return {
      files: pictures.map(({ data, type }, at) => {
        const file = path.join(folder, `${name}-${at + 1}.${endingOf(type)}`);
        writeFileSync(file, Buffer.from(data, "base64"), { mode: 0o600 });
        return file;
      }),
    };
  } catch (error) {
    return {
      why: `The picture came, but couldn't be saved: ${(error as Error).message}`,
    };
  }
}
