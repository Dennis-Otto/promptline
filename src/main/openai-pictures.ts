/**
 * Pictures from the API of OpenAI with the user's own key, which the keychain of the
 * system keeps: a new picture from a prompt, or one that starts from pictures of the
 * chat. The requests follow the reference of the API; the tests answer as it does,
 * and no test has called the API itself yet.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { PictureShape } from "../shared/document/clip.ts";

/** The model of the API that makes the pictures. */
export const OPENAI_MODEL = "gpt-image-1";

const API = "https://api.openai.com/v1/images";

/** The size of a picture of the API in each shape that it makes. */
export const OPENAI_SIZES: Record<PictureShape, string> = {
  square: "1024x1024",
  landscape: "1536x1024",
  portrait: "1024x1536",
};

/** A request over the network, as fetch or Electron's net.fetch makes it. */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** The pictures of a data URL, as the API takes a file. */
function referenceOf(url: string, at: number): [Blob, string] {
  const jpeg = url.startsWith("data:image/jpeg");
  const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  return [
    new Blob([bytes], { type: jpeg ? "image/jpeg" : "image/png" }),
    `from-${at + 1}.${jpeg ? "jpg" : "png"}`,
  ];
}

/** Asks the API for pictures, saved as PNG files in the folder; their files, or why there are none. */
export async function openaiPictures(
  fetcher: Fetcher,
  key: string,
  request: {
    readonly prompt: string;
    readonly count: number;
    readonly from: readonly string[];
    /** The shape of the pictures, square unless given. */
    readonly shape?: PictureShape | undefined;
    /** Whether the motif stands alone on a clear background, as a PNG with alpha. */
    readonly clear?: boolean | undefined;
    /**
     * The mask of an edit of the first picture, a PNG as large as it, clear where it
     * may change.
     */
    readonly mask?: Uint8Array<ArrayBuffer> | undefined;
  },
  folder: string,
  signal?: AbortSignal,
  name = "picture",
): Promise<{ files: string[] } | { why: string }> {
  const authorization = `Bearer ${key}`;
  const size = OPENAI_SIZES[request.shape ?? "square"];
  // A clear background comes only as a PNG, which the API makes unless told otherwise.
  const background = request.clear ? { background: "transparent" } : {};
  let response: Response;
  try {
    if (request.from.length === 0) {
      response = await fetcher(`${API}/generations`, {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          prompt: request.prompt,
          n: request.count,
          size,
          ...background,
        }),
        ...(signal ? { signal } : {}),
      });
    } else {
      // Pictures that the new ones start from go as files of a form.
      const form = new FormData();
      form.append("model", OPENAI_MODEL);
      form.append("prompt", request.prompt);
      form.append("n", String(request.count));
      form.append("size", size);
      if (request.clear) {
        form.append("background", "transparent");
      }
      request.from.forEach((url, at) => {
        form.append("image[]", ...referenceOf(url, at));
      });
      if (request.mask) {
        form.append(
          "mask",
          new Blob([request.mask], { type: "image/png" }),
          "mask.png",
        );
      }
      response = await fetcher(`${API}/edits`, {
        method: "POST",
        headers: { authorization },
        body: form,
        ...(signal ? { signal } : {}),
      });
    }
  } catch (error) {
    return {
      why: `The OpenAI API couldn't be reached: ${(error as Error).message}`,
    };
  }
  const body = (await response.json().catch(() => null)) as {
    data?: { b64_json?: unknown }[];
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    return {
      why: `The OpenAI API refused: ${body?.error?.message ?? `status ${response.status}`}`,
    };
  }
  const pictures = (body?.data ?? []).flatMap((each) =>
    typeof each.b64_json === "string" ? [each.b64_json] : [],
  );
  if (pictures.length === 0) {
    return { why: "The OpenAI API sent no picture." };
  }
  return {
    files: pictures.map((data, at) => {
      const file = path.join(folder, `${name}-${at + 1}.png`);
      writeFileSync(file, Buffer.from(data, "base64"), { mode: 0o600 });
      return file;
    }),
  };
}
