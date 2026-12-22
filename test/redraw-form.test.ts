import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type FormField,
  type ListButton,
  redrawn,
  relisted,
  rewritten,
} from "../src/renderer/redraw-form.ts";

/** A form of fields by their names, and which one has the focus and where its cursor is. */
function formOf(names: readonly Partial<FormField>[]) {
  const page: { active: unknown; cursor: unknown } = {
    active: null,
    cursor: null,
  };
  const fieldOf = (given: Partial<FormField>): FormField => {
    const field: FormField = {
      name: "",
      selectionStart: null,
      selectionEnd: null,
      focus: () => {
        page.active = field;
      },
      setSelectionRange: (start, end) => {
        page.cursor = [start, end];
      },
      ...given,
    };
    return field;
  };
  const root = {
    fields: names.map(fieldOf),
    querySelectorAll: () => root.fields,
  };
  /** Writes the fields anew, as the markup of a form does. */
  const write = (next: readonly Partial<FormField>[]) => () => {
    root.fields = next.map(fieldOf);
    page.active = null;
  };
  return { page, root, write };
}

describe("a form that is written anew", () => {
  it("gives the focus back to the list that changed it", () => {
    const { page, root, write } = formOf([{ name: "kind" }, { name: "size" }]);
    redrawn(
      root,
      write([{ name: "kind" }, { name: "radius" }]),
      root.fields[0],
    );
    assert.equal(page.active, root.fields[0]);
    // A list has no cursor.
    assert.equal(page.cursor, null);
    // Where the field is gone, nothing takes the focus.
    redrawn(root, write([{ name: "kind" }]), root.fields[1]);
    assert.equal(page.active, null);
    // Nor where the focus was elsewhere, or on a field without a name.
    redrawn(root, write([{}]), {});
    redrawn(root, write([{}]), root.fields[0]);
    assert.equal(page.active, null);
  });

  it("puts the cursor back into the number that is being typed", () => {
    const typed = { name: "thickness", selectionStart: 1, selectionEnd: 3 };
    const { page, root, write } = formOf([typed]);
    redrawn(root, write([typed]), root.fields[0]);
    assert.equal(page.active, root.fields[0]);
    assert.deepEqual(page.cursor, [1, 3]);
    redrawn(root, write([typed]), { ...root.fields[0] });
    assert.equal(page.active, null);
    // One without an end has its cursor at its start, and a list none to set.
    root.fields = [{ ...(root.fields[0] as FormField), selectionEnd: null }];
    redrawn(root, write([typed]), root.fields[0]);
    assert.deepEqual(page.cursor, [1, 1]);
    page.cursor = null;
    redrawn(
      root,
      write([{ name: "thickness", setSelectionRange: undefined as never }]),
      root.fields[0],
    );
    assert.equal(page.active, root.fields[0]);
    assert.equal(page.cursor, null);
  });
});

describe("a list of buttons that is written anew", () => {
  /** A list whose buttons say what they stand for, and which one has the focus. */
  const listOf = (steps: readonly Record<string, string>[]) => {
    const page: { active: unknown } = { active: null };
    const buttonOf = (dataset: Record<string, string>): ListButton => {
      const button: ListButton = {
        dataset,
        focus: (options) => {
          assert.deepEqual(options, { preventScroll: true });
          page.active = button;
        },
      };
      return button;
    };
    const list = {
      buttons: steps.map(buttonOf),
      querySelectorAll: () => list.buttons,
    };
    const write = (next: readonly Record<string, string>[]) => () => {
      list.buttons = next.map(buttonOf);
    };
    return { page, list, write };
  };
  const marks = ["step", "checkpoint"];

  it("keeps the keyboard on the step that it went to", () => {
    const { page, list, write } = listOf([{ step: "2" }, { step: "1" }]);
    const again = relisted(
      list,
      write([{ step: "3" }, { step: "2" }, { step: "1" }]),
      list.buttons[1],
      marks,
    );
    assert.equal(again, list.buttons[2]);
    assert.equal(page.active, list.buttons[2]);
  });

  it("tells a checkpoint from a step", () => {
    const { page, list, write } = listOf([{ checkpoint: "1" }]);
    relisted(
      list,
      write([{ step: "1" }, { checkpoint: "1" }]),
      list.buttons[0],
      marks,
    );
    assert.equal(page.active, list.buttons[1]);
  });

  it("takes the focus of nothing else", () => {
    const { page, list, write } = listOf([{ step: "1" }, { moreSteps: "" }]);
    // The focus was elsewhere, on a button that stands for nothing, or on one that is gone.
    assert.equal(relisted(list, write([{ step: "1" }]), {}, marks), null);
    list.buttons = listOf([{ moreSteps: "" }]).list.buttons;
    assert.equal(
      relisted(list, write([{ step: "1" }]), list.buttons[0], marks),
      null,
    );
    assert.equal(
      relisted(list, write([{ step: "2" }]), list.buttons[0], marks),
      null,
    );
    assert.equal(page.active, null);
  });
});

/** A section of the page, whose parts say their markup. */
function sectionOf() {
  type Each = { outerHTML: string; replaceWith(next: Each): void };
  const part = (outerHTML: string): Each => {
    const each: Each = {
      outerHTML,
      replaceWith: (next) => {
        section.children[section.children.indexOf(each)] = next;
      },
    };
    return each;
  };
  const section = {
    children: [] as Each[],
    replaceChildren: (...parts: Each[]) => {
      section.children = parts;
    },
  };
  return { section, parts: (...html: string[]) => html.map(part) };
}

describe("a section that is written anew", () => {
  it("leaves each part that stays the same, such as a key that is being typed", () => {
    const { section, parts } = sectionOf();
    const first = parts("<form>OpenAI</form>", "<form>OpenRouter</form>");
    rewritten(section, first);
    assert.deepEqual(section.children, first);
    // The page adds the arrows of a number to a part, which is no other markup.
    (first[0] as { outerHTML: string }).outerHTML =
      "<form>OpenAI <i>arrows</i></form>";
    const credit = parts(
      "<form>OpenAI</form>",
      "<form>OpenRouter: $ 4 left</form>",
    );
    rewritten(section, credit);
    assert.equal(section.children[0], first[0]);
    assert.equal(section.children[1], credit[1]);
    // The same once more changes nothing.
    rewritten(
      section,
      parts("<form>OpenAI</form>", "<form>OpenRouter: $ 4 left</form>"),
    );
    assert.deepEqual(section.children, [first[0], credit[1]]);
  });

  it("is written whole where parts come or go", () => {
    const { section, parts } = sectionOf();
    rewritten(section, parts("<h3>Keys</h3>"));
    const more = parts("<h3>Keys</h3>", "<form>Budget</form>");
    rewritten(section, more);
    assert.deepEqual(section.children, more);
  });
});
