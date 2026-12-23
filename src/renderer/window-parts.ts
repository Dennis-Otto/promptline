/**
 * The parts of the window that F6 goes round, and Shift+F6 back, as in other apps with
 * several panes: Tab goes through each control, and on the canvas through each object, so
 * that the way from a drawing of three hundred parts to the chat was three hundred keys.
 * Plain functions, so that the tests run them without a page.
 */

/**
 * The parts in the order that they lie in, by their selectors, each with where the focus
 * begins in it; a part without one takes the focus itself.
 */
export const WINDOW_PARTS: readonly {
  readonly part: string;
  readonly start: string | null;
}[] = [
  { part: "#titlebar", start: "button" },
  { part: "#tools", start: '[data-tool][aria-pressed="true"]' },
  { part: "#start-page", start: "textarea, input, button" },
  { part: "#canvas", start: null },
  { part: "#import-card", start: "select" },
  { part: "#device-test", start: "button" },
  { part: "#sidebar", start: '[role="tab"][aria-selected="true"]' },
  { part: "#statusbar", start: "input, button" },
];

/** What takes the focus by Tab in a part. */
export const TABBABLE =
  'button:not([disabled], [tabindex="-1"]), input:not([disabled], [type="hidden"], [tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

/**
 * The part that comes after the one with the focus, or before it, by which of them show;
 * the first or the last of them where the focus is in none, `at` -1. Null where no other
 * shows.
 */
export function nextPart(
  shown: readonly boolean[],
  at: number,
  back: boolean,
): number | null {
  const count = shown.length;
  const step = back ? -1 : 1;
  const from = at < 0 && back ? count : at;
  for (let far = 1; far <= count; far += 1) {
    const next = (((from + step * far) % count) + count) % count;
    if (shown[next] && next !== at) {
      return next;
    }
  }
  return null;
}

/**
 * Where the focus goes in a part: back to the control that had it there last, while the
 * part still has it, else to where it begins, else to the first that takes it.
 */
export function entryOf<Control>(
  controls: readonly Control[],
  last: Control | undefined,
  begins: (control: Control) => boolean,
): Control | undefined {
  return last !== undefined && controls.includes(last)
    ? last
    : (controls.find(begins) ?? controls[0]);
}
