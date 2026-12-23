/**
 * Whose a key of the window is. The keys of the canvas, such as the arrows that nudge,
 * Delete and the letters of the tools, work while the focus is on the page or on a
 * button that a click left it on. A sheet open over the page keeps its keys to itself,
 * and so does a menu, and a control that the keyboard brought the focus to, whose ring
 * shows where the next key goes.
 */

/** Where the focus is as a key comes. */
export type KeyFocus =
  /** On the page itself, or on the canvas. */
  | "canvas"
  /** In a field, whose keys the shortcuts leave out themselves. */
  | "field"
  /** On a control that a click left the focus on, such as a button of the inspector. */
  | "clicked"
  /** On a control that the keyboard brought the focus to, or in a menu. */
  | "held"
  /** Behind a sheet that is open over the page. */
  | "sheet";

/** What of a key says whose it is. */
export interface KeyPressed {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}

/** Where the focus is, by what the page finds of it. */
export function keyFocus(at: {
  readonly sheet: boolean;
  readonly canvas: boolean;
  readonly field: boolean;
  readonly held: boolean;
}): KeyFocus {
  if (at.sheet) {
    return "sheet";
  }
  if (at.canvas) {
    return "canvas";
  }
  if (at.field) {
    return "field";
  }
  return at.held ? "held" : "clicked";
}

/**
 * Whether the canvas takes a key: never under a sheet, and of a control that the
 * keyboard brought the focus to only Escape and the shortcuts with Ctrl or ⌘, which no
 * button or menu has a use for.
 */
export function canvasTakes(key: KeyPressed, focus: KeyFocus): boolean {
  if (focus === "sheet") {
    return false;
  }
  return focus !== "held" || key.key === "Escape" || key.ctrlKey || key.metaKey;
}

/** The commands of the keys that show another drawing: a new one, one opened, or another tab. */
const LEAVE: readonly string[] = [
  "new",
  "open",
  "new-tab",
  "close-tab",
  "reopen-tab",
  "next-tab",
  "previous-tab",
];

/**
 * Whether the command of a key shows another drawing, which no key does under a sheet:
 * the sheet works on the drawing behind it, whose ids name other objects in the next.
 */
export function leavesDrawing(command: string | null): boolean {
  return command !== null && LEAVE.includes(command);
}

/**
 * Whether Enter starts what it starts on the canvas, such as the points of the selected
 * shape: on any control with the focus, a click left it there or not, it presses that.
 */
export function enterIsCanvas(focus: KeyFocus): boolean {
  return focus === "canvas";
}

/**
 * The controls that the keyboard brought the focus to: by Tab, or by the arrows within
 * a bar. A click takes one off again.
 */
export class HeldFocus {
  readonly #held = new WeakSet<object>();
  #tabbing = false;

  /** Tab goes down: what takes the focus until it is through has it by the keyboard. */
  tab(): void {
    this.#tabbing = true;
  }

  /** Tab is through. */
  tabbed(): void {
    this.#tabbing = false;
  }

  /** A control took the focus. */
  focused(control: object): void {
    if (this.#tabbing) {
      this.#held.add(control);
    }
  }

  /** A control has the focus by the keyboard, as the arrows went to it. */
  hold(control: object): void {
    this.#held.add(control);
  }

  /** A click on a control: the canvas has the keys again. */
  clicked(control: object): void {
    this.#held.delete(control);
  }

  /** Whether the keyboard brought the focus to a control. */
  has(control: object): boolean {
    return this.#held.has(control);
  }

  /** A control drawn anew takes the place of the one before, the focus with it. */
  passOn(before: object, after: object): void {
    if (this.#held.has(before)) {
      this.#held.add(after);
    }
  }
}
