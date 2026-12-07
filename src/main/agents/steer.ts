/**
 * What the user writes in the chat while the agent works, for the agent to read at its
 * next step: Claude Code takes it on its input as it comes and reads it after the tool
 * that runs, and Codex, which reads its input once, stops there and goes on with it in
 * the same session. Nothing is lost of what the agent did before.
 */

/** A message that the user wrote while a turn of the agent ran. */
export interface Steer {
  /** The id that the page gave it, by which it shows the message when the agent took it. */
  readonly id: string;
  /** What the agent reads. */
  readonly prompt: string;
}

/**
 * The messages that wait for the turn that runs: the page adds them, and the turn takes
 * them as it can, hearing of each new one at once.
 */
export class Steering {
  readonly #waiting: Steer[] = [];
  #listener: (() => void) | null = null;

  /** Adds a message, which waits until a turn takes it. */
  add(steer: Steer): void {
    this.#waiting.push(steer);
    this.#listener?.();
  }

  /** How many messages wait. */
  get waiting(): number {
    return this.#waiting.length;
  }

  /** The messages that wait, the oldest first, which no longer wait then. */
  take(): Steer[] {
    return this.#waiting.splice(0);
  }

  /** Calls the listener at each message added, or no longer with null. */
  listen(listener: (() => void) | null): void {
    this.#listener = listener;
  }
}

/**
 * What the agent reads of messages that the user wrote while it worked: that it takes
 * them into account from now on, and, where it was `stopped` to read them, that it goes
 * on from where it was.
 */
export function steerPrompt(
  prompts: readonly string[],
  stopped = false,
): string {
  const said = prompts.join("\n\n");
  return stopped
    ? `The user stopped you to write this while you were working. What you did so far stays; go on with the task from where you were, as it says now:\n\n${said}`
    : `The user wrote this while you were working; take it into account from now on:\n\n${said}`;
}
