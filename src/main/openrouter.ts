/**
 * OpenRouter, which sells the picture models of Google and OpenAI, among others, for
 * one credit: pictures by its API of images with the user's key, one picture for each
 * request; what is left of the credit; and the key that its sign-in gives for a code.
 * The requests follow the API reference of OpenRouter; the tests answer as it does, and
 * no test calls OpenRouter itself, whose pictures cost the user. Every call takes the
 * address of OpenRouter, which a test gives as its own server.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { PictureShape } from "../shared/document/clip.ts";
import { type CreditLook, OPENROUTER_CREDITS } from "../shared/keys.ts";
import { type PictureModelInfo, tokenCost } from "../shared/picture-models.ts";
import { GOOGLE_RATIOS } from "./google-pictures.ts";
import type { Fetcher } from "./openai-pictures.ts";

/** The address of OpenRouter, its pages and its API. */
export const OPENROUTER = "https://openrouter.ai";

/** How long a request for a picture may take; a picture takes a minute at most. */
const PICTURE_TIMEOUT = 5 * 60_000;

/** How long a request for the credit or a key may take. */
const ASK_TIMEOUT = 15_000;

/** The error of an answer of OpenRouter. */
interface RouterError {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly metadata?: { readonly limit_source?: unknown } | null;
}

/** What a request cost as OpenRouter counts it. */
interface RouterUsage {
  readonly prompt_tokens?: unknown;
  readonly completion_tokens?: unknown;
  readonly cost?: unknown;
}

/** A number of an answer, where it is one that is finite and not negative. */
function amount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

/**
 * What a request cost, in US dollars: as OpenRouter tells it, else by its tokens at
 * the rates of the model, else at the price of a picture, so that the month still
 * counts it.
 */
export function openRouterCost(
  info: PictureModelInfo,
  usage: RouterUsage | undefined,
  pictures: number,
): number {
  const told = amount(usage?.cost);
  if (told !== undefined) {
    return told;
  }
  const input = amount(usage?.prompt_tokens);
  const image = amount(usage?.completion_tokens);
  if (info.rates && input !== undefined && image !== undefined) {
    return tokenCost(info.rates, { input, text: 0, image });
  }
  return (info.each ?? 0) * pictures;
}

/** Why OpenRouter made no picture, by its status and its error, as the chat says it. */
function refusal(status: number, error: RouterError | undefined): string {
  const said =
    typeof error?.message === "string" && error.message
      ? error.message
      : `status ${status}`;
  switch (status) {
    case 401:
      return `OpenRouter made no picture: it doesn't take the key (${said}). The user signs in again in the settings, under Pictures.`;
    case 402:
      return error?.metadata?.limit_source === "openrouter_key_limit"
        ? `OpenRouter made no picture: the key has spent what its limit allows (${said}). The user raises the limit of the key at OpenRouter, or signs in again.`
        : `OpenRouter made no picture: the credit is used up (${said}). The user adds credit at ${OPENROUTER_CREDITS}, which the settings open under Pictures.`;
    case 403:
      return `OpenRouter refused the picture by its rules (${said}).`;
    case 429:
      return `OpenRouter made no picture: its limit of requests is reached for now (${said}). Wait a little and try again.`;
    case 502:
    case 503:
      return `The model at OpenRouter made no picture (${said}); OpenRouter charges nothing for it. Try again, or choose another picture model.`;
    default:
      return `OpenRouter made no picture: ${said}`;
  }
}

/** The ending of a file of a picture of its type, PNG unless OpenRouter says otherwise. */
function endingOf(type: unknown): string {
  return type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
}

/**
 * Asks OpenRouter for one picture by a model, saved as a file in the folder: its file
 * and what the request cost, or why there is none. The pictures that it starts from go
 * as data URLs; the shape as an aspect ratio, at the smallest size the model takes.
 */
export async function openRouterPictures(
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
  server = OPENROUTER,
  signal?: AbortSignal,
  name = "picture",
): Promise<{ files: string[]; cost: number } | { why: string; cost?: number }> {
  let response: Response;
  try {
    response = await fetcher(`${server}/api/v1/images`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        "x-title": "Promptline",
      },
      body: JSON.stringify({
        model: info.model,
        prompt: request.prompt,
        n: 1,
        aspect_ratio: GOOGLE_RATIOS[request.shape ?? "square"],
        ...(info.resolution ? { resolution: info.resolution } : {}),
        ...(request.clear && info.clear ? { background: "transparent" } : {}),
        response_format: "b64_json",
        ...(request.from.length > 0
          ? {
              input_references: request.from.map((url) => ({
                type: "image_url",
                image_url: { url },
              })),
            }
          : {}),
      }),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(PICTURE_TIMEOUT)])
        : AbortSignal.timeout(PICTURE_TIMEOUT),
    });
  } catch (error) {
    return {
      why: `OpenRouter couldn't be reached: ${(error as Error).message}`,
    };
  }
  const body = (await response.json().catch(() => null)) as {
    data?: { b64_json?: unknown; media_type?: unknown }[];
    usage?: RouterUsage;
    error?: RouterError;
  } | null;
  if (!response.ok) {
    return { why: refusal(response.status, body?.error) };
  }
  const pictures = (Array.isArray(body?.data) ? body.data : []).flatMap(
    (each) =>
      typeof each?.b64_json === "string" && each.b64_json
        ? [{ data: each.b64_json, type: each.media_type }]
        : [],
  );
  if (pictures.length === 0) {
    // A request that the model answered without a picture is charged where OpenRouter says so.
    const cost = amount(body?.usage?.cost);
    return {
      why: "OpenRouter sent no picture.",
      ...(cost === undefined ? {} : { cost }),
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
    cost: openRouterCost(info, body?.usage, pictures.length),
  };
}

/** The JSON of an answer that OpenRouter gave with success, else null. */
async function asked(
  fetcher: Fetcher,
  url: string,
  init: RequestInit,
): Promise<unknown> {
  try {
    const response = await fetcher(url, {
      ...init,
      signal: AbortSignal.timeout(ASK_TIMEOUT),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * The credit of the user's key: what is left of the account, where OpenRouter tells
 * it to the key, else what is left of the limit of the key, else what the key spent;
 * null where OpenRouter can't be asked.
 */
export async function openRouterCredit(
  fetcher: Fetcher,
  key: string,
  server = OPENROUTER,
): Promise<CreditLook | null> {
  const init = { method: "GET", headers: { authorization: `Bearer ${key}` } };
  const credits = (await asked(fetcher, `${server}/api/v1/credits`, init)) as {
    data?: { total_credits?: unknown; total_usage?: unknown };
  } | null;
  const total = amount(credits?.data?.total_credits);
  const used = amount(credits?.data?.total_usage);
  if (total !== undefined && used !== undefined) {
    return { left: Math.max(0, total - used) };
  }
  const own = (await asked(fetcher, `${server}/api/v1/key`, init)) as {
    data?: { limit_remaining?: unknown; usage?: unknown };
  } | null;
  const left = amount(own?.data?.limit_remaining);
  if (left !== undefined) {
    return { left };
  }
  const spent = amount(own?.data?.usage);
  return spent === undefined ? null : { spent };
}

/**
 * Trades the code of the sign-in for a key, with the verifier of its challenge: the
 * key, or why there is none.
 */
export async function openRouterKey(
  fetcher: Fetcher,
  code: string,
  verifier: string,
  server = OPENROUTER,
): Promise<{ key: string } | { why: string }> {
  let response: Response;
  try {
    response = await fetcher(`${server}/api/v1/auth/keys`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code,
        code_verifier: verifier,
        code_challenge_method: "S256",
      }),
      signal: AbortSignal.timeout(ASK_TIMEOUT),
    });
  } catch (error) {
    return {
      why: `OpenRouter couldn't be reached: ${(error as Error).message}`,
    };
  }
  const body = (await response.json().catch(() => null)) as {
    key?: unknown;
    error?: RouterError;
  } | null;
  if (response.ok && typeof body?.key === "string" && body.key) {
    return { key: body.key };
  }
  const said =
    typeof body?.error?.message === "string" && body.error.message
      ? body.error.message
      : `status ${response.status}`;
  return { why: `OpenRouter gave no key for the code: ${said}` };
}
