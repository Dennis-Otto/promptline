import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { failureMessage, showFailure } from "../src/renderer/failure.ts";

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
