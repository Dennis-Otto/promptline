/**
 * A page of the window that broke down loads again, as when its process crashed or ran
 * out of memory: the drawing, the chat and the tabs live in the main process, so that
 * the window shows them again rather than staying white. A page that keeps breaking
 * down loads again a few times only, so that it never loads without end.
 */

/** The reasons of Electron for a page that went away, after which it loads again. */
const AGAIN = new Set(["crashed", "oom", "abnormal-exit", "killed"]);

/** How often a page loads again at most within a while, and that while, in milliseconds. */
export const MOST_AGAIN = 3;
export const AGAIN_WITHIN = 10 * 60_000;

/**
 * Whether a page that went away for a reason loads again: for a reason above, at most
 * `most` times within `within` milliseconds.
 */
export function pageAgain(
  most = MOST_AGAIN,
  within = AGAIN_WITHIN,
  now: () => number = Date.now,
): (reason: string) => boolean {
  let times: number[] = [];
  return (reason) => {
    if (!AGAIN.has(reason)) {
      return false;
    }
    const at = now();
    times = times.filter((each) => at - each < within);
    if (times.length >= most) {
      return false;
    }
    times.push(at);
    return true;
  };
}
