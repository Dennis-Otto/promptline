// What the end-to-end test waits for, where Playwright alone wouldn't wait.

/** What a wait asks of the page, again and again until it holds. */
type Check = (arg: never) => unknown;

/** The part of a page of Playwright that waits. */
interface Waiting {
  waitForFunction(
    check: Check | string,
    arg?: unknown,
    options?: object,
  ): Promise<unknown>;
}

/** The pages whose waitForFunction waits already. */
const waiting = new WeakSet<object>();

/**
 * Has `waitForFunction` of every page wait for a function that answers with a promise,
 * such as one that asks window.app for the document. Playwright takes the promise itself
 * for a yes and never looks at what it brings: some eighty waits of the test for a change
 * of the document ended at once, whether it came or not, and nothing checked them.
 * Here such a function is asked again until its answer holds, as any other, one question
 * at a time; one that fails fails the wait, and what it answered is what the wait gives.
 */
export function waitForAnswers(page: Waiting): void {
  const pages = Object.getPrototypeOf(page) as Waiting;
  if (waiting.has(pages)) {
    return;
  }
  waiting.add(pages);
  const { waitForFunction } = pages;
  pages.waitForFunction = function (this: Waiting, check, arg, options) {
    return waitForFunction.call(
      this,
      typeof check === "function" ? answered(check) : check,
      arg,
      options,
    );
  };
}

/**
 * A function of the page as one that says no as long as the answer of `check` is on its
 * way, and then gives that answer. Playwright sends the page the source of a function,
 * reads it once for each wait and calls what it reads again and again.
 */
export function answered(check: Check): () => string {
  const source = `(() => {
    const check = (${String(check)});
    let asked = null;
    return (arg) => {
      if (asked === null) {
        const answer = check(arg);
        if (typeof answer?.then !== "function") {
          return answer;
        }
        const now = { done: false };
        asked = now;
        answer.then(
          (value) => Object.assign(now, { done: true, value }),
          (error) => Object.assign(now, { done: true, failed: true, error }),
        );
        return false;
      }
      if (!asked.done) {
        return false;
      }
      const { value, failed, error } = asked;
      asked = null;
      if (failed) {
        throw error;
      }
      return value;
    };
  })()`;
  return Object.assign(() => source, { toString: () => source });
}
