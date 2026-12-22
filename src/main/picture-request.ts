/**
 * What the requests for pictures to the APIs of OpenAI, Google and OpenRouter share: how
 * long they may take, and their answers, which may break off on the way.
 */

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
