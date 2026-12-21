import { deepEqual, equal } from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  controlKey,
  InspectorPress,
  InspectorRedraw,
  PRESS_LATEST,
  takenOnLeaving,
} from "../src/renderer/inspector-redraw.ts";
import type { Document } from "../src/shared/document/model.ts";

/** A row of the inspector, which its controls find with closest. */
type Row = { parameter?: string; passAt?: string };

/** A control as a page has it, as far as a redraw asks for it. */
class Control extends EventTarget {
  title = "";
  type: string;
  // Only an input has them, by which a redraw tells it from a button.
  declare value: string | undefined;
  declare defaultValue: string | undefined;
  selectionStart: number | null = null;
  selectionEnd: number | null = null;
  focused = 0;
  /** Whether the browser shows the ring of the focus, as after the Tab key. */
  ring = false;
  readonly dataset: Record<string, string>;
  readonly #name: string | null;
  readonly #row: Row | null;
  readonly #attributes = new Map<string, string>();

  constructor(
    name: string | null,
    {
      value,
      type = "text",
      data = {},
      row = null,
    }: {
      value?: string;
      type?: string;
      data?: Record<string, string>;
      row?: Row | null;
    } = {},
  ) {
    super();
    this.#name = name;
    this.#row = row;
    this.type = type;
    this.dataset = data;
    if (value !== undefined) {
      this.value = value;
      this.defaultValue = value;
      if (type === "text") {
        this.selectionStart = 0;
        this.selectionEnd = 0;
      }
    }
  }

  get name(): string {
    return this.#name ?? "";
  }

  getAttribute(name: string): string | null {
    return name === "name" ? this.#name : (this.#attributes.get(name) ?? null);
  }

  setAttribute(name: string, value: string): void {
    this.#attributes.set(name, value);
  }

  closest(): { dataset: Row } | null {
    return this.#row && { dataset: this.#row };
  }

  matches(): boolean {
    return this.ring;
  }

  focus(options: FocusOptions): void {
    deepEqual(options, { preventScroll: true });
    this.focused += 1;
  }

  setSelectionRange(start: number, end: number): void {
    this.selectionStart = start;
    this.selectionEnd = end;
  }

  /** The user types, over all of the field. */
  typed(value: string, redraw: InspectorRedraw): this {
    this.value = value;
    this.selectionStart = value.length;
    this.selectionEnd = value.length;
    redraw.typed(this);
    return this;
  }

  get element(): HTMLElement {
    return this as unknown as HTMLElement;
  }
}

/** The inspector as a page has it: its controls, which a redraw takes the place of. */
class Panel {
  controls: Control[];

  constructor(...controls: Control[]) {
    this.controls = controls;
  }

  contains(control: Control): boolean {
    return this.controls.includes(control);
  }

  querySelectorAll(selector: string): Control[] {
    return selector === "input"
      ? this.controls.filter((each) => each.defaultValue !== undefined)
      : this.controls;
  }

  /** Draws other controls, and gives the one that has the focus then. */
  draw(
    redraw: InspectorRedraw,
    active: Control | null,
    next: Control[],
    same = true,
  ): Control | null {
    return redraw.draw(
      this as unknown as HTMLElement,
      active?.element ?? null,
      same,
      () => {
        this.controls = next;
      },
    ) as unknown as Control | null;
  }
}

const field = (name: string, value: string, row: Row | null = null) =>
  new Control(name, { value, row });

/** The changes that a field tells of. */
function changesOf(control: Control): (string | undefined)[] {
  const told: (string | undefined)[] = [];
  control.addEventListener("change", () => told.push(control.value));
  return told;
}

/** A key pressed in a field. */
function press(control: Control, key: string) {
  const event = new Event("keydown");
  Object.assign(event, { key });
  control.dispatchEvent(event);
}

const moment = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("the inspector drawn anew", () => {
  it("says that it draws while the browser takes the values of the fields that go", () => {
    const redraw = new InspectorRedraw();
    const panel = new Panel();
    const during: boolean[] = [];
    redraw.draw(panel as unknown as HTMLElement, null, true, () =>
      during.push(redraw.drawing),
    );
    deepEqual([...during, redraw.drawing], [true, false]);
  });

  it("draws on after a redraw that failed", () => {
    const redraw = new InspectorRedraw();
    let failed = false;
    try {
      redraw.draw(new Panel() as unknown as HTMLElement, null, true, () => {
        throw new Error("no markup");
      });
    } catch {
      failed = true;
    }
    deepEqual([failed, redraw.drawing], [true, false]);
  });

  it("keeps half a number typed, with the cursor where it was, and takes it as it is left", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40").typed("1", redraw);
    const panel = new Panel(width, field("height", "30"));
    const next = field("width", "40");
    const told = changesOf(next);
    equal(panel.draw(redraw, width, [next, field("height", "30")]), next);
    deepEqual(
      [next.value, next.focused, next.selectionStart, next.selectionEnd],
      ["1", 1, 1, 1],
    );
    next.dispatchEvent(new Event("blur"));
    next.dispatchEvent(new Event("blur"));
    deepEqual(told, ["1"]);
  });

  it("keeps what is typed over a second redraw, and takes it once", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40").typed("12", redraw);
    const panel = new Panel(width);
    const second = field("width", "40");
    panel.draw(redraw, width, [second]);
    const third = field("width", "40");
    const told = changesOf(third);
    panel.draw(redraw, second, [third]);
    third.dispatchEvent(new Event("blur"));
    deepEqual([third.value, told], ["12", ["12"]]);
  });

  it("selects all of the next field again after Tab, also where its value changed", () => {
    const redraw = new InspectorRedraw();
    const height = field("height", "30");
    height.setSelectionRange(0, 2);
    const panel = new Panel(field("width", "60"), height);
    const next = field("height", "45.5");
    panel.draw(redraw, height, [field("width", "60"), next]);
    deepEqual(
      [next.value, next.selectionStart, next.selectionEnd],
      ["45.5", 0, 4],
    );
    // Nothing was typed, so leaving it commits nothing.
    const told = changesOf(next);
    next.dispatchEvent(new Event("blur"));
    deepEqual(told, []);
  });

  it("keeps the cursor within a text that got shorter", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "1234567");
    width.setSelectionRange(5, 6);
    const next = field("width", "12");
    new Panel(width).draw(redraw, width, [next]);
    deepEqual([next.selectionStart, next.selectionEnd], [2, 2]);
  });

  it("shows the value of the drawing again once the typed one was taken", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40").typed("60.004", redraw);
    // As the inspector does with a value that it takes.
    redraw.taken();
    width.defaultValue = width.value as string;
    const next = field("width", "60");
    new Panel(width).draw(redraw, width, [next]);
    equal(next.value, "60");
  });

  it("keeps a value that the field refused, with why", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40").typed("wide", redraw);
    redraw.taken();
    width.setAttribute("aria-invalid", "true");
    width.title = "A length in mm, such as 12.5.";
    const next = field("width", "40");
    const told = changesOf(next);
    new Panel(width).draw(redraw, width, [next]);
    next.dispatchEvent(new Event("blur"));
    deepEqual(
      [next.value, next.getAttribute("aria-invalid"), next.title, told],
      ["wide", "true", "A length in mm, such as 12.5.", []],
    );
  });

  it("gives the focus back to the parameter that had it, not to the first", () => {
    const redraw = new InspectorRedraw();
    const rows = () => [
      field("parameter-expression", "0.1", { parameter: "kerf" }),
      field("parameter-expression", "3", { parameter: "thickness" }),
    ];
    const [kerf, thickness] = rows() as [Control, Control];
    thickness.typed("4", redraw);
    const next = rows();
    const again = new Panel(kerf, thickness).draw(redraw, thickness, next);
    equal(again, next[1]);
    deepEqual(
      next.map((each) => each.value),
      ["0.1", "4"],
    );
  });

  it("tells the fields of the prints apart, which have no name", () => {
    const pass = (at: string) =>
      new Control(null, {
        value: "50",
        data: { passField: "opacity" },
        row: { passAt: at },
      });
    const redraw = new InspectorRedraw();
    const [first, second] = [pass("0"), pass("1")];
    const next = [pass("0"), pass("1")];
    equal(new Panel(first, second).draw(redraw, second, next), next[1]);
  });

  it("keeps the name of a new parameter while its value is typed", () => {
    const redraw = new InspectorRedraw();
    const name = field("parameter-name", "").typed("height", redraw);
    const value = field("parameter-new", "").typed("12", redraw);
    const next = [field("parameter-name", ""), field("parameter-new", "")];
    new Panel(name, value).draw(redraw, value, next);
    deepEqual(
      next.map((each) => each.value),
      ["height", "12"],
    );
    // Also where the focus is elsewhere, but not once another object is selected.
    const last = [field("parameter-name", ""), field("parameter-new", "")];
    const panel = new Panel(...next);
    panel.draw(redraw, null, last);
    deepEqual(
      last.map((each) => each.value),
      ["height", "12"],
    );
    const other = [field("parameter-name", ""), field("parameter-new", "")];
    panel.draw(redraw, null, other, false);
    deepEqual(
      other.map((each) => each.value),
      ["", ""],
    );
  });

  it("carries nothing typed to another selection, whose field is ready to be typed over", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40").typed("12", redraw);
    const next = field("width", "200");
    const told = changesOf(next);
    new Panel(width).draw(redraw, width, [next], false);
    next.dispatchEvent(new Event("blur"));
    deepEqual(
      [next.value, next.focused, next.selectionStart, next.selectionEnd, told],
      ["200", 1, 0, 3, []],
    );
  });

  it("gives a button and a list the focus back where the keyboard is on them", () => {
    const redraw = new InspectorRedraw();
    const button = (ring: boolean) => {
      const made = new Control(null, { data: { act: "align:left" } });
      made.ring = ring;
      return made;
    };
    const [reached, clicked] = [button(true), button(false)];
    const next = button(false);
    equal(new Panel(reached).draw(redraw, reached, [next]), next);
    equal(next.focused, 1);
    const last = button(false);
    equal(new Panel(clicked).draw(redraw, clicked, [last]), null);
    equal(last.focused, 0);
    // A box is an input, but takes no text: after a click, the canvas has the keys.
    const box = new Control(null, {
      value: "on",
      type: "checkbox",
      data: { act: "helper" },
    });
    equal(new Panel(box).draw(redraw, box, [box]), null);
  });

  it("keeps a slider where it stands, which has no text to select", () => {
    const redraw = new InspectorRedraw();
    const slider = new Control("adjust-contrast", {
      value: "0",
      type: "range",
    });
    slider.value = "20";
    const next = new Control("adjust-contrast", { value: "0", type: "range" });
    new Panel(slider).draw(redraw, slider, [next]);
    deepEqual([next.value, next.selectionStart], ["20", null]);
  });

  it("gives nothing back where the control is gone, elsewhere or not to be told apart", () => {
    const redraw = new InspectorRedraw();
    const width = field("width", "40");
    equal(new Panel(width).draw(redraw, width, [field("height", "30")]), null);
    equal(new Panel(width).draw(redraw, field("search", ""), [width]), null);
    const colour = new Control(null);
    colour.ring = true;
    equal(new Panel(colour).draw(redraw, colour, [new Control(null)]), null);
    equal(controlKey(colour.element), null);
  });
});

describe("a value that the page put into a field", () => {
  it("is taken once at Enter", async () => {
    const width = field("width", "40");
    const told = changesOf(width);
    takenOnLeaving(width.element as HTMLInputElement);
    width.value = "=thickness";
    press(width, "x");
    press(width, "Enter");
    await moment();
    width.dispatchEvent(new Event("blur"));
    deepEqual(told, ["=thickness"]);
  });

  it("is taken once where the browser tells of the change itself", async () => {
    const width = field("width", "40");
    const told = changesOf(width);
    takenOnLeaving(width.element as HTMLInputElement);
    width.value = "=thickness*2";
    press(width, "Enter");
    width.dispatchEvent(new Event("change"));
    await moment();
    width.dispatchEvent(new Event("blur"));
    deepEqual(told, ["=thickness*2"]);
  });

  it("is not taken once Escape gave the value of the drawing back", () => {
    const width = field("width", "40");
    const told = changesOf(width);
    takenOnLeaving(width.element as HTMLInputElement);
    width.value = "40";
    width.dispatchEvent(new Event("blur"));
    deepEqual(told, []);
  });
});

describe("the keys of the controls", () => {
  it("are one for each of the inspector", () => {
    const document: Document = {
      artboard: { width: 300, height: 200 },
      layers: [],
      objects: {},
      parameters: {
        a: { name: "kerf", expression: "0.1" },
        b: { name: "thickness", expression: "3" },
      },
    } as unknown as Document;
    const html = inspectorHtml(inspect(document, [], () => null));
    let row: Row | null = null;
    const keys: (string | null)[] = [];
    for (const [, tag, attributes] of html.matchAll(
      /<(\/?[a-z]+)\b([^>]*)>/g,
    )) {
      const has = (name: string) =>
        new RegExp(` ${name}="([^"]*)"`).exec(attributes as string)?.[1];
      if (tag === "li") {
        const parameter = has("data-parameter");
        row = parameter === undefined ? null : { parameter };
      } else if (tag === "/li") {
        row = null;
      } else if (["input", "select", "button"].includes(tag as string)) {
        const act = has("data-act");
        keys.push(
          controlKey(
            new Control(has("name") ?? null, {
              data: act === undefined ? {} : { act },
              row,
            }).element,
          ),
        );
      }
    }
    equal(keys.includes(null), false);
    equal(new Set(keys).size, keys.length);
    equal(keys.length > 8, true);
  });
});

describe("a press on the inspector", () => {
  it("holds a redraw until its click, a moment at the most", () => {
    const press = new InspectorPress();
    equal(press.wait(1000), 0);
    press.begin(1000);
    equal(press.wait(1000), PRESS_LATEST);
    equal(press.wait(1100), PRESS_LATEST - 100);
    equal(press.wait(1000 + PRESS_LATEST + 1), 0);
    press.begin(2000);
    press.end();
    equal(press.wait(2001), 0);
  });
});
