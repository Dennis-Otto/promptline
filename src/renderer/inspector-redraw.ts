/**
 * The inspector drawn anew while the user is in it. Each step of the drawing, by hand or
 * by an agent, writes its HTML again, and the browser takes the value of a field that
 * goes away as though the user had left it: half a number typed became a step, and the
 * new field stood there without what was typed, without the focus or without the
 * selection that Tab makes, so that the next digits joined the old ones. Here a redraw
 * takes no value, and gives back what was typed, the focus and the selection to the same
 * control: the one of the same name in the same row, as the fields of the parameters
 * share one name. Plain of the page, so that the tests run it without one.
 */

/** The controls of the inspector that a redraw finds again. */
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
] as const;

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
 * What tells a control of the inspector from the others: its name or what it does, and
 * its row; null for one that nothing tells apart, such as a colour of the picker, which
 * a redraw closes.
 */
export function controlKey(control: HTMLElement): string | null {
  const told = [
    control.getAttribute("name"),
    ...MARKS.map((mark) => control.dataset[mark] ?? null),
  ];
  if (told.every((each) => each === null)) {
    return null;
  }
  const row = control.closest<HTMLElement>("[data-parameter], [data-pass-at]");
  return JSON.stringify([
    ...told,
    row?.dataset.parameter ?? row?.dataset.passAt ?? null,
  ]);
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
  /** Whether the user typed it and hasn't taken it yet. */
  readonly typed: boolean;
  /** Why the field refused its value, as its tooltip says it, or null where it didn't. */
  readonly refused: string | null;
  /** How long the text of the field was, and the selection in it; null where it has none. */
  readonly length: number;
  readonly selected: readonly [number, number] | null;
}

/** A place in the text of a field after the text changed: its end stays its end. */
function placeIn(place: number, before: number, now: number): number {
  return place === before ? now : Math.min(place, now);
}

/** Draws the inspector anew under the hands of the user. */
export class InspectorRedraw {
  #drawing = false;
  /** The field that the user types into, until its value is taken. */
  #typing: EventTarget | null = null;

  /** Whether the inspector is being drawn anew: what the browser tells of its fields then isn't of the user. */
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

  /**
   * Draws the panel anew by `write`, and gives the control `active` back what the user
   * has in hand; gives the new control that has the focus, or null for none. Of another
   * selection, as `same` says, only the focus stays: what was typed was of the other.
   */
  draw(
    panel: HTMLElement,
    active: HTMLElement | null,
    same: boolean,
    write: () => void,
  ): HTMLElement | null {
    const held =
      active && panel.contains(active) ? this.#heldOf(active, same) : null;
    const waiting = new Map<string | null, string>();
    for (const field of same ? panel.querySelectorAll("input") : []) {
      if (WAITING.has(field.name) && field.value !== field.defaultValue) {
        waiting.set(controlKey(field), field.value);
      }
    }
    this.#drawing = true;
    try {
      write();
    } finally {
      this.#drawing = false;
      this.#typing = null;
    }
    let again: HTMLElement | null = null;
    if (held || waiting.size > 0) {
      for (const control of panel.querySelectorAll<HTMLElement>(CONTROLS)) {
        const key = controlKey(control);
        const typed = waiting.get(key);
        if (typed !== undefined && isInput(control)) {
          control.value = typed;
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
      typed: value !== null && this.#typing === active,
      refused:
        value !== null && active.getAttribute("aria-invalid") === "true"
          ? active.title
          : null,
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
    if (held.value !== null) {
      control.value = held.value;
      if (held.refused !== null) {
        control.setAttribute("aria-invalid", "true");
        control.title = held.refused;
      }
    }
    if (held.typed) {
      this.#typing = control;
      takenOnLeaving(control);
    }
    if (held.selected) {
      const [start, end] = held.selected;
      const now = control.value.length;
      control.setSelectionRange(
        placeIn(start, held.length, now),
        placeIn(end, held.length, now),
      );
    }
  }
}

/**
 * The longest that a redraw waits for a press on the inspector to end, in ms: a press
 * that opens a list tells of no end.
 */
export const PRESS_LATEST = 400;

/**
 * A press on the inspector, which stays as it is until it ends: a value typed becomes a
 * step as the press leaves its field, and the step drew the inspector anew between the
 * press and its click, so that the button pressed was gone and did nothing.
 */
export class InspectorPress {
  #since: number | null = null;

  /** A press begins at a time. */
  begin(now: number): void {
    this.#since = now;
  }

  /** The press ended, and its click was heard. */
  end(): void {
    this.#since = null;
  }

  /** How long a redraw waits yet at a time, in ms; 0 where nothing presses. */
  wait(now: number): number {
    return this.#since === null
      ? 0
      : Math.max(0, this.#since + PRESS_LATEST - now);
  }
}
