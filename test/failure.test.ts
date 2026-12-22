import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  failureMessage,
  LATER_SHOWN,
  showFailure,
  showLaterFailure,
} from "../src/renderer/failure.ts";

/** A fake of the document, with a body that records what it gets. */
function fakeDocument() {
  const appended: { className: string; textContent: string; role?: string }[] =
    [];
  const root = {
    body: {
      dataset: {} as Record<string, string>,
      append: (element: (typeof appended)[number]) => appended.push(element),
    },
    createElement: () => ({
      className: "",
      textContent: "",
      role: undefined as string | undefined,
      setAttribute(name: string, value: string) {
        if (name === "role") this.role = value;
      },
    }),
  } as unknown as Pick<globalThis.Document, "body" | "createElement">;
  return { root, appended };
}

describe("a failure as the page starts", () => {
  it("says why in the window, once, and marks the body with the reason", () => {
    const { root, appended } = fakeDocument();
    showFailure(root, new Error("No WebGL."));
    showFailure(root, new Error("A second one."));
    assert.equal(root.body.dataset.failure, "No WebGL.");
    assert.equal(appended.length, 1);
    assert.equal(appended[0]?.className, "start-failure");
    assert.equal(appended[0]?.role, "alert");
    assert.equal(
      appended[0]?.textContent,
      "Promptline couldn't start its canvas: No WebGL.",
    );
  });

  it("reads the reason of anything that was thrown", () => {
    assert.equal(failureMessage(new TypeError("bad")), "bad");
    assert.equal(failureMessage("Script error."), "Script error.");
    assert.equal(failureMessage(""), "");
    assert.equal(failureMessage(undefined), "undefined");
    assert.equal(failureMessage({ code: 1 }), "[object Object]");
  });
});

describe("a failure of the window later on", () => {
  /** An element that knows its children, its listeners and whether it is on the page. */
  class Element {
    className = "";
    textContent = "";
    type = "";
    role: string | undefined;
    readonly children: Element[] = [];
    parent: Element | undefined;
    click: () => void = () => {};
    readonly dataset: Record<string, string> = {};
    setAttribute(_name: string, value: string) {
      this.role = value;
    }
    addEventListener(_name: string, listener: () => void) {
      this.click = listener;
    }
    append(child: Element) {
      child.parent = this;
      this.children.push(child);
    }
    remove() {
      this.parent?.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = undefined;
    }
  }
  const page = () => {
    const body = new Element();
    return {
      body,
      createElement: () => new Element(),
      querySelector: () =>
        body.children.find((each) => each.className === "later-failure") ??
        null,
    };
  };
  type Root = Parameters<typeof showLaterFailure>[0];

  it("says why in a note that goes, and leaves the canvas as it is", () => {
    const root = page();
    const waiting: { go: () => void; ms: number }[] = [];
    const later = (go: () => void, ms: number) => waiting.push({ go, ms });
    showLaterFailure(
      root as unknown as Root,
      new Error(
        "Error invoking remote method 'chat-open': Error: EBUSY: resource busy",
      ),
      "de",
      later,
    );
    const [note] = root.body.children;
    assert.equal(
      note?.textContent,
      "Das hat nicht geklappt: EBUSY: resource busy",
    );
    assert.equal(note?.role, "alert");
    // It isn't the failure of the start, which marks the page for good.
    assert.equal(root.body.dataset.failure, undefined);
    assert.equal(waiting[0]?.ms, LATER_SHOWN);
    waiting[0]?.go();
    assert.equal(root.body.children.length, 0);
  });

  it("shows one note at a time, which its button closes", () => {
    const root = page();
    showLaterFailure(root as unknown as Root, "the first", "en", () => 0);
    showLaterFailure(root as unknown as Root, "the second", "en", () => 0);
    assert.deepEqual(
      root.body.children.map((each) => each.textContent),
      ["That didn't work: the second"],
    );
    const [close] = root.body.children[0]?.children ?? [];
    assert.equal(close?.textContent, "Close");
    close?.click();
    assert.equal(root.body.children.length, 0);
  });
});
