import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answered } from "../src/renderer/answered.ts";

describe("a request of the main process", () => {
  it("is answered with what comes of the work, or with why it failed", async () => {
    const answers: unknown[] = [];
    const ask = (work: Promise<unknown>) =>
      answered(
        work,
        (why) => ({ unavailable: (why as Error).message }),
        (answer) => answers.push(answer),
      );
    await ask(Promise.resolve({ label: "Contour", operations: [] }));
    await ask(Promise.reject(new Error("memory access out of bounds")));
    assert.deepEqual(answers, [
      { label: "Contour", operations: [] },
      { unavailable: "memory access out of bounds" },
    ]);
  });
});
