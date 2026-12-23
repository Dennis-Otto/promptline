/**
 * The waits of the end-to-end test for what the app answers with a promise: Playwright
 * takes the promise itself for a yes, so that such a wait ended at once, whether what it
 * waited for came or not.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answered, waitForAnswers } from "./e2e-waits.ts";

type Check = (arg: never) => unknown;

/** A page whose wait takes any answer that isn't false for a yes, as Playwright's does. */
class Page {
  waits = 0;

  async waitForFunction(
    check: Check | string,
    arg?: unknown,
  ): Promise<unknown> {
    this.waits += 1;
    // The page gets the source alone, reads it once and calls what it is.
    // biome-ignore lint/security/noGlobalEval: as Playwright reads a function in the page.
    const read = globalThis.eval(`(${String(check)})`) as (
      arg: unknown,
    ) => unknown;
    for (let asked = 0; asked < 50; asked += 1) {
      const answer = read(arg);
      if (answer) {
        return answer;
      }
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw new Error("Timeout");
  }
}

/** A page of a class of its own, so that each test changes its own. */
function waitingPage(): Page {
  const page = new (class extends Page {})();
  waitForAnswers(page);
  return page;
}

describe("The waits of the end-to-end test", () => {
  it("don't end with a promise that says no", async () => {
    await assert.rejects(
      waitingPage().waitForFunction(async () => false),
      /Timeout/,
    );
    // Without them, Playwright's own does.
    assert.equal(await new Page().waitForFunction(async () => false), false);
  });

  it("ask again until the answer holds, and give it", async () => {
    (globalThis as { asked?: number }).asked = 0;
    const answer = await waitingPage().waitForFunction(
      async (wanted: number) => {
        const seen = globalThis as unknown as { asked: number };
        seen.asked += 1;
        return seen.asked === wanted ? { asked: seen.asked } : null;
      },
      3,
    );
    assert.deepEqual(answer, { asked: 3 });
    delete (globalThis as { asked?: number }).asked;
  });

  it("fail with a question that fails", async () => {
    await assert.rejects(
      waitingPage().waitForFunction(() => Promise.reject(new Error("gone"))),
      /gone/,
    );
  });

  it("leave a function that answers at once as it was", async () => {
    const page = waitingPage();
    assert.equal(
      await page.waitForFunction((one: string) => one, "here"),
      "here",
    );
    await assert.rejects(
      page.waitForFunction(() => false),
      /Timeout/,
    );
  });

  it("take the source of a function and change a page once", async () => {
    const page = waitingPage();
    waitForAnswers(page);
    assert.equal(await page.waitForFunction("() => 7"), 7);
    assert.equal(page.waits, 1);
    // What Playwright sends the page is the text of the function, called with nothing else.
    const check = answered(() => 1);
    assert.equal(typeof check, "function");
    assert.equal(String(check), check());
  });
});
