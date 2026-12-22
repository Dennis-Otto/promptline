/**
 * Pictures from the Gemini API of Google, the models that Google calls Nano Banana,
 * with the user's own key, which the keychain of the system keeps: a new picture from a
 * prompt, or one that starts from pictures of the chat, one picture for each request.
 * The requests follow the reference of generateContent of the API; the tests answer as
 * it does, and no test calls the API itself, whose pictures cost the user.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { PictureShape } from "../shared/document/clip.ts";
import { type PictureModelInfo, tokenCost } from "../shared/picture-models.ts";
import type { Fetcher } from "./openai-pictures.ts";
import { answerOf, pictureSignal } from "./picture-request.ts";

/** The models of the API, each of which answers at its own path. */
export const GOOGLE_API =
  "https://generativelanguage.googleapis.com/v1beta/models";

/** The page of Google AI Studio that shows the limits of the key's project. */
export const GOOGLE_LIMITS = "https://aistudio.google.com/rate-limit";

/** The aspect ratio of each shape, as OpenAI's sizes of 1536 by 1024 have it. */
export const GOOGLE_RATIOS: Record<PictureShape, string> = {
  square: "1:1",
  landscape: "3:2",
  portrait: "2:3",
};

/** The size that Promptline asks, the smallest and cheapest: it upscales a picture where it grows. */
export const GOOGLE_SIZE = "1K";

/** A part of the answer: its words, or a picture as base64, and whether it is a thought. */
interface Part {
  readonly text?: unknown;
  readonly thought?: unknown;
  readonly inlineData?: {
    readonly mimeType?: unknown;
    readonly data?: unknown;
  };
}

/** The tokens of a request as the API counts them. */
export interface UsageMetadata {
  readonly promptTokenCount?: unknown;
  readonly candidatesTokenCount?: unknown;
  readonly thoughtsTokenCount?: unknown;
  readonly candidatesTokensDetails?: readonly {
    readonly modality?: unknown;
    readonly tokenCount?: unknown;
  }[];
}

/** A count of tokens, 0 where there is none. */
function tokens(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

/**
 * What a request cost, in US dollars: its words and pictures, the thinking and the
 * words of the answer, and its pictures, each at its rate; at the price of a picture
 * where the API sent no usage, so that the month still counts it.
 */
export function googleCost(
  info: PictureModelInfo,
  usage: UsageMetadata | undefined,
  pictures: number,
): number {
  const rates = info.rates;
  if (!usage || !rates) {
    return (info.each ?? 0) * pictures;
  }
  const answer = tokens(usage.candidatesTokenCount);
  const details = usage.candidatesTokensDetails;
  // Where the API doesn't tell the pictures from the words, the answer is its pictures.
  const image = Array.isArray(details)
    ? details
        .filter((each) => each.modality === "IMAGE")
        .reduce((sum, each) => sum + tokens(each.tokenCount), 0)
    : answer;
  return tokenCost(rates, {
    input: tokens(usage.promptTokenCount),
    text: tokens(usage.thoughtsTokenCount) + Math.max(0, answer - image),
    image,
  });
}

/** The ending of a file of a picture of its type, PNG unless the API says otherwise. */
function endingOf(type: unknown): string {
  return type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
}

/** A part of a request for a picture that it starts from, as a data URL gives it. */
function referencePart(url: string): Part {
  return {
    inlineData: {
      mimeType: url.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png",
      data: url.slice(url.indexOf(",") + 1),
    },
  };
}

/** Why the API didn't make a picture, by its status and its error, as the chat says it. */
function refusal(
  status: number,
  error: { readonly message?: unknown; readonly status?: unknown } | undefined,
): string {
  const said =
    typeof error?.message === "string" && error.message
      ? error.message
      : `status ${status}`;
  if (status === 429) {
    return `The Gemini API made no picture: the limit of the key's project at Google is reached for now (${said}). Wait a little and try again; ${GOOGLE_LIMITS} shows the limits.`;
  }
  if (status === 402) {
    return `The Gemini API made no picture: the credit of the key's project at Google is used up (${said}). It takes new credit in Google AI Studio.`;
  }
  if (
    status === 401 ||
    status === 403 ||
    error?.status === "INVALID_ARGUMENT"
  ) {
    return `The Gemini API made no picture: it doesn't take the key, or its project has no billing (${said}). The user checks the key in the settings, under Pictures.`;
  }
  return `The Gemini API made no picture: ${said}`;
}

/**
 * Asks the API for one picture, saved as a file in the folder: its file and what the
 * request cost, or why there is none.
 */
export async function googlePictures(
  fetcher: Fetcher,
  key: string,
  info: PictureModelInfo,
  request: {
    readonly prompt: string;
    readonly from: readonly string[];
    /** The shape of the picture, square unless given. */
    readonly shape?: PictureShape | undefined;
    /** Whether the motif stands alone on a clear background, which a model that can makes itself. */
    readonly clear?: boolean | undefined;
  },
  folder: string,
  signal?: AbortSignal,
  name = "picture",
): Promise<{ files: string[]; cost: number } | { why: string; cost?: number }> {
  const imageConfig = {
    aspectRatio: GOOGLE_RATIOS[request.shape ?? "square"],
    imageSize: GOOGLE_SIZE,
    ...(request.clear && info.clear ? { background: "TRANSPARENT" } : {}),
  };
  let response: Response;
  try {
    response = await fetcher(`${GOOGLE_API}/${info.model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              ...request.from.map(referencePart),
              { text: request.prompt },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig,
        },
      }),
      signal: pictureSignal(signal),
    });
  } catch (error) {
    return {
      why: `The Gemini API couldn't be reached: ${(error as Error).message}`,
    };
  }
  const answer = await answerOf<{
    candidates?: {
      content?: { parts?: Part[] };
      finishReason?: unknown;
    }[];
    promptFeedback?: { blockReason?: unknown };
    usageMetadata?: UsageMetadata;
    error?: { message?: unknown; status?: unknown };
  }>(response);
  if ("broken" in answer) {
    return { why: `The answer of the Gemini API broke off: ${answer.broken}` };
  }
  const { body } = answer;
  if (!response.ok) {
    return { why: refusal(response.status, body?.error) };
  }
  const candidate = body?.candidates?.[0];
  // The thoughts of the model may hold pictures of their own, which aren't the answer.
  const parts = (candidate?.content?.parts ?? []).filter(
    (part) => part.thought !== true,
  );
  const pictures = parts.flatMap((part) =>
    typeof part.inlineData?.data === "string"
      ? [{ data: part.inlineData.data, type: part.inlineData.mimeType }]
      : [],
  );
  if (pictures.length === 0) {
    const words = parts
      .flatMap((part) => (typeof part.text === "string" ? [part.text] : []))
      .join(" ")
      .trim();
    const reason = body?.promptFeedback?.blockReason ?? candidate?.finishReason;
    const told = words ? `: ${words}` : ".";
    // A request that the model answered without a picture is charged for its tokens.
    const usage = body?.usageMetadata;
    return {
      why:
        typeof reason === "string" && reason !== "STOP"
          ? `The Gemini API refused the picture by its rules (${reason})${told}`
          : `The Gemini API sent no picture${told}`,
      ...(usage ? { cost: googleCost(info, usage, 0) } : {}),
    };
  }
  return {
    files: pictures.map((picture, at) => {
      const file = path.join(
        folder,
        `${name}-${at + 1}.${endingOf(picture.type)}`,
      );
      writeFileSync(file, Buffer.from(picture.data, "base64"), {
        mode: 0o600,
      });
      return file;
    }),
    cost: googleCost(info, body?.usageMetadata, pictures.length),
  };
}
