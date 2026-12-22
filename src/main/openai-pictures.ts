/**
 * Pictures from the API of OpenAI with the user's own key, which the keychain of the
 * system keeps: a new picture from a prompt, or one that starts from pictures of the
 * chat. The requests follow the reference of the API; the tests answer as it does,
 * and no test has called the API itself yet.
 */
import type { PictureShape } from "../shared/document/clip.ts";
import { PICTURE_CATALOG, tokenCost } from "../shared/picture-models.ts";
import { answerOf, pictureSignal, savedPictures } from "./picture-request.ts";

/**
 * The model of the API that makes the pictures: the one that OpenAI names in place of
 * gpt-image-1, which it shut down on 23 October 2026.
 */
export const OPENAI_MODEL = PICTURE_CATALOG.openai.model as string;

const API = "https://api.openai.com/v1/images";

/** The page of OpenAI where the user adds credit for the key. */
export const OPENAI_BILLING =
  "https://platform.openai.com/settings/organization/billing";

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

/** The usage of a request as the API counts it, by its tokens. */
interface Usage {
  readonly input_tokens?: unknown;
  readonly output_tokens?: unknown;
  readonly input_tokens_details?: {
    readonly text_tokens?: unknown;
    readonly image_tokens?: unknown;
  };
}

/** A count of tokens of the usage, 0 where it has none. */
function tokens(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

/**
 * What a request cost by its usage, in US dollars: its words, the pictures that it
 * started from and the new pictures, each at its rate; undefined without a usage.
 */
export function openaiCost(usage: Usage | undefined): number | undefined {
  if (!usage || typeof usage !== "object") {
    return undefined;
  }
  const details = usage.input_tokens_details;
  const pictures = tokens(details?.image_tokens);
  // Where the usage doesn't tell words from pictures, all of the input counts as words.
  const words = details
    ? tokens(details.text_tokens)
    : tokens(usage.input_tokens);
  return tokenCost(
    PICTURE_CATALOG.openai.rates as NonNullable<
      typeof PICTURE_CATALOG.openai.rates
    >,
    {
      input: words,
      pictures,
      text: 0,
      image: tokens(usage.output_tokens),
    },
  );
}

/** The error of an answer of the API. */
interface ApiError {
  readonly message?: unknown;
  readonly code?: unknown;
}

/**
 * Why the API made no picture, by its status and its error, as the chat says it. Of a
 * key that it doesn't take, never its own words, which repeat the ends of the key: the
 * chat keeps them in the project. Only a refusal by the rules of the model says that it
 * refused, which the chat explains.
 */
function refusal(status: number, error: ApiError | undefined): string {
  if (status === 401) {
    return "The OpenAI API made no picture: it doesn't take the key. The user checks the key in the settings, under Pictures.";
  }
  const said =
    typeof error?.message === "string" && error.message
      ? error.message
      : `status ${status}`;
  if (
    error?.code === "insufficient_quota" ||
    error?.code === "billing_hard_limit_reached"
  ) {
    return `The OpenAI API made no picture: the credit of the key is used up (${said}). The user adds credit at ${OPENAI_BILLING}.`;
  }
  if (status === 429) {
    return `The OpenAI API made no picture: its limit of requests is reached for now (${said}). Wait a little and try again.`;
  }
  return error?.code === "moderation_blocked"
    ? `The OpenAI API refused the picture by its rules (${said}).`
    : `The OpenAI API made no picture: ${said}`;
}

/**
 * Asks the API for pictures, saved as PNG files in the folder; their files, or why
 * there are none, with what the request cost where the API told its usage.
 */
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
): Promise<
  { files: string[]; cost?: number } | { why: string; cost?: number }
> {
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
        signal: pictureSignal(signal),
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
        signal: pictureSignal(signal),
      });
    }
  } catch (error) {
    return {
      why: `The OpenAI API couldn't be reached: ${(error as Error).message}`,
    };
  }
  const answer = await answerOf<{
    data?: { b64_json?: unknown }[];
    error?: ApiError;
    usage?: Usage;
  }>(response);
  if ("broken" in answer) {
    return { why: `The answer of the OpenAI API broke off: ${answer.broken}` };
  }
  const { body } = answer;
  if (!response.ok) {
    return { why: refusal(response.status, body?.error) };
  }
  const pictures = (body?.data ?? []).flatMap((each) =>
    typeof each.b64_json === "string" ? [{ data: each.b64_json }] : [],
  );
  const cost = openaiCost(body?.usage);
  const paid = cost === undefined ? {} : { cost };
  if (pictures.length === 0) {
    return { why: "The OpenAI API sent no picture.", ...paid };
  }
  return { ...savedPictures(folder, name, pictures), ...paid };
}
