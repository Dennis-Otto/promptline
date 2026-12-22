/**
 * The processes of an agent that work on their own once they have their message, as
 * those of Codex for a message of the chat or for a picture: nothing tells them that the
 * app is gone, and they would go on with the quota of the user. The app ends them as it
 * quits.
 */
import type { AgentProcess } from "./claude.ts";

/** How long the app waits for them to end, at most, in ms. */
const END_WAIT = 3000;

export class RunningProcesses {
  /** Each process that runs, with a promise that it ended. */
  readonly #running = new Map<AgentProcess, Promise<void>>();

  /** Keeps a process that was just started, until it ended or didn't start. */
  kept(child: AgentProcess): AgentProcess {
    this.#running.set(
      child,
      new Promise((resolve) => {
        const ended = () => {
          this.#running.delete(child);
          resolve();
        };
        child.on("close", ended);
        child.on("error", ended);
      }),
    );
    return child;
  }

  /** Whether any of them runs. */
  get any(): boolean {
    return this.#running.size > 0;
  }

  /**
   * Ends them all with what they started, and waits until they ended, at most `wait` ms:
   * one that doesn't end keeps the app no longer.
   */
  async end(wait = END_WAIT): Promise<void> {
    const running = [...this.#running];
    this.#running.clear();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, wait);
    });
    for (const [child] of running) {
      child.kill();
    }
    await Promise.race([Promise.all(running.map(([, ended]) => ended)), late]);
    clearTimeout(timer);
  }
}
