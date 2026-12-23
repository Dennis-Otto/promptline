/**
 * Whether a provider takes a key, asked once as the settings save it, by a request that
 * costs nothing: the list of the models of OpenAI, the model of Google that makes the
 * pictures, what OpenRouter knows of the key. A key that the provider refuses isn't saved, so that the chat doesn't find
 * out only at the first picture; where the provider can't be reached or answers
 * otherwise, the key is saved all the same, as only the provider can tell. So is one
 * that the provider takes but not for this question, as a key of OpenAI that may make
 * pictures and nothing else.
 */
import type { KeyProvider } from "../shared/keys.ts";
import { PICTURE_CATALOG } from "../shared/picture-models.ts";
import { GOOGLE_API } from "./google-pictures.ts";
import type { Fetcher } from "./openai-pictures.ts";
import { OPENROUTER } from "./openrouter.ts";

/** What the check of a key came to: taken, refused, or not known. */
export type KeyCheck = "valid" | "invalid" | "unknown";

/**
 * The request that asks a provider whether it takes a key; none for a provider without
 * one. Where the environment names a server in PROMPTLINE_KEY_CHECK_URL, as the
 * end-to-end test does, the request goes there instead, to `<server>/<provider>`, so
 * that no key of a test reaches a provider.
 */
function checkRequest(
  provider: KeyProvider,
  key: string,
  server: string | undefined,
): { url: string; init: RequestInit } | null {
  const request = providerRequest(provider, key);
  return request && server
    ? { ...request, url: `${server.replace(/\/+$/, "")}/${provider}` }
    : request;
}

/** The request of the provider itself that asks whether it takes a key. */
function providerRequest(
  provider: KeyProvider,
  key: string,
): { url: string; init: RequestInit } | null {
  switch (provider) {
    case "openai":
      return {
        url: "https://api.openai.com/v1/models",
        init: { headers: { authorization: `Bearer ${key}` } },
      };
    case "google":
      return {
        url: `${GOOGLE_API}/${PICTURE_CATALOG["nano-banana-3"].model}`,
        init: { headers: { "x-goog-api-key": key } },
      };
    case "openrouter":
      return {
        url: `${OPENROUTER}/api/v1/key`,
        init: { headers: { authorization: `Bearer ${key}` } },
      };
    case "fal":
      return null;
  }
}

/**
 * What a provider says of a request that it refuses for another reason than the key:
 * OpenAI of a key that may not list the models, which a key for pictures alone needn't,
 * and Google of a country or an account that it doesn't serve.
 */
const NOT_THE_KEY =
  /missing scopes|insufficient permissions|FAILED_PRECONDITION/i;

/** Whether an answer refuses the key itself: 400, 401 or 403, unless its words name another reason. */
async function refusesKey(response: Response): Promise<boolean> {
  return (
    [400, 401, 403].includes(response.status) &&
    !NOT_THE_KEY.test(await response.text())
  );
}

/**
 * Asks the provider whether it takes the key: refused where it answers that the key
 * isn't valid, taken where it answers, else not known.
 */
export async function checkKey(
  fetcher: Fetcher,
  provider: KeyProvider,
  key: string,
  server?: string,
): Promise<KeyCheck> {
  const request = checkRequest(provider, key.trim(), server);
  if (!request) {
    return "unknown";
  }
  try {
    const response = await fetcher(request.url, {
      method: "GET",
      ...request.init,
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      return "valid";
    }
    return (await refusesKey(response)) ? "invalid" : "unknown";
  } catch {
    return "unknown";
  }
}
