/**
 * The pause of run_tools between its changes, in a module of its own without the
 * schemas of the tools, as the app takes it before its window opens (later.ts).
 */

/**
 * How long run_tools waits after a change before the next call, in ms, so that the
 * window draws each change and the user sees them come one by one: 25 a second.
 */
export const LIVE_PAUSE = 40;

/** A pause of LIVE_PAUSE, which the window takes to draw the newest change. */
export function livePause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, LIVE_PAUSE));
}
