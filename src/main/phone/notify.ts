/**
 * The push that tells the phone that the agent is done or asks, as docs/phone.md
 * describes it: through the user's Home Assistant, whose app on the phone shows it,
 * while no window and no page of a phone is in front. The app keeps the address and
 * the service in the file of the phones, and the token sealed in the keychain.
 */
import type { TurnNote } from "../../shared/phone.ts";

/** Where the push goes: the address of Home Assistant and its service of notify, such as mobile_app_pixel_8. */
export interface HomeAssistant {
  readonly url: string;
  readonly service: string;
}

/** How long Home Assistant has to take a push, in ms. */
export const PUSH_TIMEOUT = 10_000;

/** The longest address of Home Assistant. */
const MAX_URL = 300;

/**
 * Home Assistant as the user typed it: an http or https address without anything
 * after its path, and a service of notify, without "notify." before it; null for
 * anything else, or for neither.
 */
export function homeAssistantOf(raw: unknown): HomeAssistant | null {
  const given = raw as { url?: unknown; service?: unknown } | null;
  if (typeof given?.url !== "string" || typeof given.service !== "string") {
    return null;
  }
  const service = given.service.trim().replace(/^notify\./, "");
  let url: URL;
  try {
    url = new URL(given.url.trim());
  } catch {
    return null;
  }
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    given.url.length > MAX_URL ||
    !/^[a-z0-9_]{1,100}$/.test(service)
  ) {
    return null;
  }
  return { url: url.href.replace(/\/+$/, ""), service };
}

/**
 * Why a request didn't go through, as the system says it: fetch itself says only "fetch
 * failed", and what failed, such as a name that isn't found, as its cause.
 */
function whyOf(error: Error): string {
  const { message, code } = (error.cause ?? {}) as {
    message?: string;
    code?: string;
  };
  return message || code || error.message;
}

/**
 * Sends the note to Home Assistant, with the address of the page of the phone, which
 * a tap on it opens; null once it is taken, else why not.
 */
export async function pushNote(
  fetcher: typeof fetch,
  home: HomeAssistant,
  token: string,
  note: Pick<TurnNote, "title" | "message">,
  link: string | null,
  timeout: number = PUSH_TIMEOUT,
): Promise<string | null> {
  try {
    const answer = await fetcher(
      `${home.url}/api/services/notify/${home.service}`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: note.title,
          message: note.message,
          // The app of Home Assistant opens the page: url on an iPhone, clickAction on Android.
          ...(link ? { data: { url: link, clickAction: link } } : {}),
        }),
        signal: AbortSignal.timeout(timeout),
      },
    );
    return answer.ok ? null : `HTTP ${answer.status}`;
  } catch (error) {
    return whyOf(error as Error);
  }
}
