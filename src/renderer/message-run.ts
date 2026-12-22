/**
 * The messages of a recipe, sent one after another, each after the turn of the one
 * before: a turn that the user stopped, that failed or that a limit of the plan ended
 * ends the run too, as each message goes on from the answer before it.
 */
export async function sendInTurn(
  prompts: readonly string[],
  send: (prompt: string) => Promise<void>,
  endedWell: () => Promise<boolean>,
): Promise<number> {
  for (const [at, prompt] of prompts.entries()) {
    await send(prompt);
    const left = prompts.length - at - 1;
    if (left > 0 && !(await endedWell())) {
      return left;
    }
  }
  return 0;
}

/** Whether an event of the chat says that its turn didn't end well. */
export function endsBadly(event: {
  readonly type: string;
  readonly ok?: unknown;
}): boolean {
  return (
    event.type === "error" ||
    event.type === "limit" ||
    (event.type === "done" && event.ok !== true)
  );
}
