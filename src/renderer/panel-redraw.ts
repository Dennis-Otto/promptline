/**
 * The inspector, the layers and the sheet of the devices drawn anew while the user is in
 * them. Each step of the drawing, by hand or by an agent, writes their HTML again, and
 * the browser takes the value of a field that goes away as though the user had left it:
 * half a number typed became a step, and the new field stood there without what was
 * typed, without the focus or without the selection that Tab makes, so that the next
 * digits joined the old ones or went to the page as its shortcuts. Here a redraw takes
 * no value, and gives back what was typed, the focus and the selection to the same
 * control: the one of the same name in the same row, as the fields of the parameters and
 * those of the layers share their names. Plain of the page, so that the tests run it
 * without one.
 */

/** The controls of a panel that a redraw finds again. */
const CONTROLS = "input, select, button";

/** What tells the controls without a name of their own apart, by their data. */
const MARKS = [
  "act",
  "pick",
  "stop",
  "passField",
  "font",
  "more",
  "ratio",
  "laser",
] as const;

/** The rows that hold controls of the same names, by the data that names each. */
const ROWS = ["parameter", "passAt", "object", "group", "layer"] as const;
const ROW =
  "[data-parameter], [data-pass-at], [data-object], [data-group], [data-layer]";

/**
 * The fields that wait for a button beside them, which takes them: what is typed into
 * them stays while the user types into another.
 */
const WAITING: ReadonlySet<string> = new Set([
  "parameter-name",
  "parameter-new",
  "letters-width",
]);

/**
 * What tells a control of a panel from the others: its name or what it does, and its
 * row; null for one that nothing tells apart, such as a colour of the picker, which a
 * redraw closes.
 */
export function controlKey(control: HTMLElement): string | null {
  const told = [
    control.getAttribute("name"),
    ...MARKS.map((mark) => control.dataset[mark] ?? null),
  ];
  if (told.every((each) => each === null)) {
    return null;
  }
  const row = control.closest<HTMLElement>(ROW);
  return JSON.stringify([
    ...told,
    ...ROWS.map((name) => row?.dataset[name] ?? null),
  ]);
}

/** The key that a control had before the parameter of its row was renamed; as it is in any other row. */
function keyRenamed(
  key: string,
  [from, to]: readonly [string, string],
): string {
  const parts = JSON.parse(key) as (string | null)[];
  const row = parts.length - ROWS.length + ROWS.indexOf("parameter");
  return parts[row] === to ? JSON.stringify(parts.with(row, from)) : key;
}

/** Why a field refused its value, as its tooltip says it; null where it didn't. */
function refusalOf(field: HTMLElement): string | null {
  return field.getAttribute("aria-invalid") === "true" ? field.title : null;
}

/** Marks a field that refused its value, with why. */
function refuse(field: HTMLElement, why: string): void {
  field.setAttribute("aria-invalid", "true");
  field.title = why;
}

/** Whether a control is an input, whose value and selection a redraw gives back. */
function isInput(control: HTMLElement): control is HTMLInputElement {
  return "defaultValue" in control;
}

/**
 * Has a field that the page put a value into commit it once, at Enter or as it is left:
 * the browser tells only of what the user typed since. A field that has the value of the
 * drawing again, as Escape gives it back, commits nothing.
 */
export function takenOnLeaving(field: HTMLInputElement): void {
  let done = false;
  const end = () => {
    done = true;
    field.removeEventListener("change", end);
    field.removeEventListener("blur", take);
    field.removeEventListener("keydown", enter);
  };
  const take = () => {
    if (done) {
      return;
    }
    end();
    if (field.value !== field.defaultValue) {
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  // The browser's own change of what was typed comes after the key.
  const enter = (event: Event) => {
    if ((event as KeyboardEvent).key === "Enter") {
      setTimeout(take);
    }
  };
  field.addEventListener("change", end);
  field.addEventListener("blur", take);
  field.addEventListener("keydown", enter);
}

/** The control that has the focus, as a redraw gives it back. */
interface Held {
  readonly key: string;
  /** What the field says that the drawing doesn't, or null. */
  readonly value: string | null;
  /**
   * What the drawing said there: once it says something else, a value that was taken
   * shows as the drawing writes it, as 0.5 where 0,5 was typed.
   */
  readonly drawn: string | null;
  /** Whether the user typed it and hasn't taken it yet. */
  readonly typed: boolean;
  /** How long the text of the field was, and the selection in it; null where it has none. */
  readonly length: number;
  readonly selected: readonly [number, number] | null;
}

/**
 * What is selected in a field after its text changed from one length to another: its end
 * stays its end, and one that was empty is ready to be typed over, as the speed of a
 * layer that got one with its power.
 */
function selectedIn(
  [start, end]: readonly [number, number],
  before: number,
  now: number,
): [number, number] {
  const place = (at: number) => (at === before ? now : Math.min(at, now));
  return before === 0 ? [0, now] : [place(start), place(end)];
}

/** What a field without the focus says that the drawing doesn't, and why it refused it. */
interface Said {
  readonly value: string;
  /** What the drawing said there: once it says something else, as by a preset, that shows. */
  readonly drawn: string;
  readonly refused: string | null;
}

/**
 * The fields without the focus that keep what was typed: those that wait for a button,
 * and those that refused it, such as the speed of a layer until its power is typed too.
 */
function saidIn(panel: HTMLElement): Map<string | null, Said> {
  const said = new Map<string | null, Said>();
  for (const field of panel.querySelectorAll("input")) {
    const refused = refusalOf(field);
    if (
      field.value !== field.defaultValue &&
      (refused !== null || WAITING.has(field.name))
    ) {
      said.set(controlKey(field), {
        value: field.value,
        drawn: field.defaultValue,
        refused,
      });
    }
  }
  return said;
}

/** Draws a panel anew under the hands of the user. */
export class PanelRedraw {
  #drawing = false;
  /** The field that the user types into, until its value is taken. */
  #typing: EventTarget | null = null;
  /** The parameter that the user renamed last, whose row goes on under its new name. */
  #renamed: readonly [string, string] | null = null;

  /** Whether the panel is being drawn anew: what the browser tells of its fields then isn't of the user. */
  get drawing(): boolean {
    return this.#drawing;
  }

  /** The user typed into a field. */
  typed(field: EventTarget | null): void {
    this.#typing = field;
  }

  /** The value of a field is taken. */
  taken(): void {
    this.#typing = null;
  }

  /** The user renames a parameter: its row keeps what it has under the new name, once that shows. */
  renamed(from: string, to: string): void {
    this.#renamed = [from, to];
  }

  /**
   * Draws the panel anew by `write`, and gives the control `active` back what the user
   * has in hand; gives the new control that has the focus, or null for none. Where the
   * panel shows something else now, as `same` says, such as another selection, only the
   * focus stays: what was typed was of the other.
   */
  draw(
    panel: HTMLElement,
    active: HTMLElement | null,
    same: boolean,
    write: () => void,
  ): HTMLElement | null {
    const held =
      active && panel.contains(active) ? this.#heldOf(active, same) : null;
    const said = same ? saidIn(panel) : new Map<string | null, Said>();
    this.#drawing = true;
    try {
      write();
    } finally {
      this.#drawing = false;
      this.#typing = null;
    }
    let again: HTMLElement | null = null;
    const renamed = this.#renamed;
    if (held || said.size > 0 || renamed) {
      for (const control of panel.querySelectorAll<HTMLElement>(CONTROLS)) {
        const now = controlKey(control);
        // As it was before its parameter was renamed.
        const key = renamed && now ? keyRenamed(now, renamed) : now;
        if (key !== now) {
          this.#renamed = null;
        }
        const typed = said.get(key);
        if (
          typed &&
          typed.drawn === (control as HTMLInputElement).defaultValue
        ) {
          (control as HTMLInputElement).value = typed.value;
          if (typed.refused !== null) {
            refuse(control, typed.refused);
          }
        }
        if (!again && held?.key === key) {
          again = control;
        }
      }
    }
    if (held && again) {
      this.#giveBack(again, held);
    }
    return again;
  }

  /**
   * What a redraw gives back of the control with the focus. A field and a slider always
   * have it; a button, a list and a box only where the keyboard is on them, as its ring
   * shows: after a click, the keys are those of the canvas.
   */
  #heldOf(active: HTMLElement, same: boolean): Held | null {
    const field = isInput(active) && active.type !== "checkbox" ? active : null;
    const key = controlKey(active);
    if (key === null || !(field || active.matches(":focus-visible"))) {
      return null;
    }
    const value =
      field && same && field.value !== field.defaultValue ? field.value : null;
    const start = field?.selectionStart ?? null;
    const end = field?.selectionEnd ?? null;
    const length = field?.value.length ?? 0;
    return {
      key,
      value,
      drawn: field?.defaultValue ?? null,
      typed: value !== null && this.#typing === active,
      length,
      // A field of another selection is ready to be typed over.
      selected:
        start === null || end === null
          ? null
          : same
            ? [start, end]
            : [0, length],
    };
  }

  /** Gives a control the focus, what was typed into it and its selection. */
  #giveBack(control: HTMLElement, held: Held): void {
    control.focus({ preventScroll: true });
    if (!isInput(control)) {
      return;
    }
    if (
      held.value !== null &&
      (held.typed || held.drawn === control.defaultValue)
    ) {
      control.value = held.value;
    }
    if (held.typed) {
      this.#typing = control;
      takenOnLeaving(control);
    }
    if (held.selected) {
      const now = control.value.length;
      control.setSelectionRange(...selectedIn(held.selected, held.length, now));
    }
  }
}

/**
 * The longest that a redraw waits for a press on a panel to end, in ms: a press that
 * opens a list tells of no end.
 */
export const PRESS_LATEST = 400;

/**
 * A press on a panel, which stays as it is until it ends: a value typed becomes a step
 * as the press leaves its field, and the step drew the panel anew between the press and
 * its click, so that the button pressed was gone and did nothing.
 */
export class PanelPress {
  #timer: ReturnType<typeof setTimeout> | null = null;
  /** The redraws that wait, the newest of each panel. */
  readonly #waiting = new Map<string, () => void>();

  /** A press begins. */
  begin(): void {
    this.end();
    this.#timer = setTimeout(() => this.end(), PRESS_LATEST);
  }

  /** Whether a redraw of a panel waits for the end of a press, which then runs it. */
  holds(panel: string, redraw: () => void): boolean {
    if (this.#timer === null) {
      return false;
    }
    this.#waiting.set(panel, redraw);
    return true;
  }

  /** The press ended and its click was heard: what waited is drawn. */
  end(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    const waiting = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const redraw of waiting) {
      redraw();
    }
  }
}
