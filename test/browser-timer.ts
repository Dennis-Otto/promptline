/**
 * setTimeout as a browser has it: called as a member of anything but the window, as a
 * class does that keeps it in a field, it refuses with "Illegal invocation". Node's own
 * takes any, so that a test passed what failed in the window.
 */
export function browserTimer(this: unknown): number {
  if (this !== undefined && this !== globalThis) {
    throw new TypeError("Illegal invocation");
  }
  return 1;
}
