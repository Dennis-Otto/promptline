/**
 * Answers a request of the main process with what comes of the work, or with why it
 * failed, as `failed` says it: a request that is never answered lets the agent wait for
 * its whole time, a minute for a contour and a quarter of an hour for a line drawing,
 * and tells it then that the shapes are too detailed.
 */
export function answered<Answer>(
  work: Promise<Answer>,
  failed: (why: unknown) => Answer,
  answer: (made: Answer) => void,
): Promise<void> {
  return work.then(answer, (why: unknown) => answer(failed(why)));
}
