/**
 * Models of 3D of pictures online, by TRELLIS on fal.ai, with the user's own key of
 * fal.ai: the picture goes to fal.ai in the request, which queues it, and the model
 * comes back as a GLB from fal.ai's own store, at about 2 cents a model, which fal.ai
 * bills to the user. The key goes to fal.ai's queue alone, never to the address of a
 * file; an answer that names another host is refused.
 */

/** The queue of fal.ai, which takes the requests. */
export const FAL_QUEUE = "https://queue.fal.run";

/** The model of fal.ai that makes a model of 3D of a picture. */
export const FAL_MODEL = "fal-ai/trellis";

/** The page of that model, with its price. */
export const FAL_PAGE = "https://fal.ai/models/fal-ai/trellis";

/** How long a model may take at fal.ai, queue and all, in ms. */
export const FAL_LONGEST = 10 * 60_000;

/** How often the queue is asked how the model stands, in ms. */
export const FAL_EVERY = 2000;

/** The most bytes of a model that comes back. */
const MOST_BYTES = 100 * 1024 * 1024;

/** An answer of fal.ai, as fetch gives it. */
export interface FalResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** What a model online needs: the network, a clock and the queue. */
export interface FalHost {
  readonly fetch: (
    url: string,
    init?: {
      readonly method?: string;
      readonly headers?: Record<string, string>;
      readonly body?: string;
    },
  ) => Promise<FalResponse>;
  readonly wait: (ms: number) => Promise<void>;
  readonly now: () => number;
  /** The queue, FAL_QUEUE unless a test names its own, whose host then serves the files too. */
  readonly queue?: string | undefined;
}

/** Why no model came from fal.ai, in words for the agent and the user. */
export class FalError extends Error {
  override name = "FalError";
}

/** The queue that the environment names in PROMPTLINE_FAL_URL, as the end-to-end test does with a server of its own; fal.ai's otherwise. */
export function falQueue(env: NodeJS.ProcessEnv): string {
  return env.PROMPTLINE_FAL_URL?.replace(/\/+$/, "") || FAL_QUEUE;
}

/** Why fal.ai refused a request, by its status and its answer. */
async function refusal(response: FalResponse): Promise<FalError> {
  if (response.status === 401 || response.status === 403) {
    return new FalError(
      "fal.ai didn't take the key: check the key of fal.ai in Settings > Pictures.",
    );
  }
  if (response.status === 402) {
    return new FalError(
      "fal.ai asks for credit on the account of the key before it makes a model: add some at fal.ai.",
    );
  }
  let detail = "";
  try {
    const body = (await response.json()) as { detail?: unknown };
    detail =
      typeof body.detail === "string"
        ? body.detail
        : Array.isArray(body.detail)
          ? body.detail
              .map((item) => (item as { msg?: unknown }).msg)
              .filter((msg) => typeof msg === "string")
              .join("; ")
          : "";
  } catch {
    // An answer without JSON says only its status.
  }
  return new FalError(
    `fal.ai answered HTTP ${response.status}${detail ? `: ${detail}` : ""}.`,
  );
}

/** Whether an address lies on a host: the queue's own, or fal.ai's store of files. */
function onHost(address: unknown, queue: string, files: boolean): boolean {
  if (typeof address !== "string") {
    return false;
  }
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  const own = new URL(queue);
  if (url.protocol === own.protocol && url.host === own.host) {
    return true;
  }
  return (
    files &&
    url.protocol === "https:" &&
    (url.hostname === "fal.media" || url.hostname.endsWith(".fal.media"))
  );
}

/**
 * The model of 3D of a picture, a data URL, by TRELLIS on fal.ai with the key, as a
 * GLB: the request queued, its state asked every FAL_EVERY ms for at most FAL_LONGEST,
 * then the model fetched. A FalError says why not.
 */
export async function falModel(
  host: FalHost,
  key: string,
  picture: string,
): Promise<Uint8Array> {
  const queue = host.queue ?? FAL_QUEUE;
  const headers = {
    Authorization: `Key ${key}`,
    "Content-Type": "application/json",
  };
  const ask = async (
    url: string,
    init?: { method: string; body?: string },
  ): Promise<FalResponse> => {
    try {
      return await host.fetch(url, { ...init, headers });
    } catch (error) {
      throw new FalError(
        `fal.ai couldn't be reached (${(error as Error).message}): check the connection to the internet and try again.`,
      );
    }
  };
  const submitted = await ask(`${queue}/${FAL_MODEL}`, {
    method: "POST",
    body: JSON.stringify({ image_url: picture }),
  });
  if (!submitted.ok) {
    throw await refusal(submitted);
  }
  const request = (await submitted.json()) as {
    status_url?: unknown;
    response_url?: unknown;
    cancel_url?: unknown;
  };
  if (
    !onHost(request.status_url, queue, false) ||
    !onHost(request.response_url, queue, false)
  ) {
    throw new FalError(
      "fal.ai answered with addresses outside its queue, which Promptline doesn't follow.",
    );
  }
  const statusUrl = request.status_url as string;
  const responseUrl = request.response_url as string;
  const started = host.now();
  for (;;) {
    const stated = await ask(statusUrl);
    if (!stated.ok) {
      throw await refusal(stated);
    }
    const status = (await stated.json()) as {
      status?: unknown;
      error?: unknown;
    };
    if (status.status === "COMPLETED") {
      if (typeof status.error === "string" && status.error) {
        throw new FalError(`fal.ai made no model: ${status.error}.`);
      }
      break;
    }
    if (host.now() - started >= FAL_LONGEST) {
      if (onHost(request.cancel_url, queue, false)) {
        await ask(request.cancel_url as string, { method: "PUT" }).catch(
          () => undefined,
        );
      }
      throw new FalError(
        `fal.ai made no model within ${FAL_LONGEST / 60_000} minutes; it was cancelled. Try again later.`,
      );
    }
    await host.wait(FAL_EVERY);
  }
  const answered = await ask(responseUrl);
  if (!answered.ok) {
    throw await refusal(answered);
  }
  const result = (await answered.json()) as {
    model_mesh?: { url?: unknown; file_size?: unknown };
  };
  const file = result.model_mesh?.url;
  if (!onHost(file, queue, true)) {
    throw new FalError(
      "fal.ai gave no model, or one at an address outside its store, which Promptline doesn't fetch.",
    );
  }
  // The file comes from fal.ai's store without the key.
  let fetched: FalResponse;
  try {
    fetched = await host.fetch(file as string);
  } catch (error) {
    throw new FalError(
      `The model of fal.ai didn't download (${(error as Error).message}): try again.`,
    );
  }
  if (!fetched.ok) {
    throw new FalError(
      `The model of fal.ai didn't download (HTTP ${fetched.status}): try again.`,
    );
  }
  const bytes = new Uint8Array(await fetched.arrayBuffer());
  const glb =
    bytes.length >= 12 &&
    bytes[0] === 0x67 &&
    bytes[1] === 0x6c &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x46;
  if (!glb || bytes.length > MOST_BYTES) {
    throw new FalError(
      "fal.ai gave a file that is no GLB of a size that Promptline reads.",
    );
  }
  return bytes;
}
