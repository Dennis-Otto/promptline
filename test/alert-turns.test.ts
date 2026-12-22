import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AlertTurns } from "../src/renderer/alert-turns.ts";
import type { AlertRequest } from "../src/shared/alert.ts";

const question = (message: string): AlertRequest => ({
  kind: "warning",
  message,
  detail: "",
  buttons: ["Save", "Don't Save", "Cancel"],
  defaultId: 0,
  cancelId: 2,
});

/** The alerts as they show, and the answers as they come. */
function turns() {
  const shown: (string | null)[] = [];
  const answers: [string, number][] = [];
  const alerts = new AlertTurns((request) =>
    shown.push(request?.message ?? null),
  );
  return {
    alerts,
    shown,
    answers,
    ask: (message: string, replaced = false) =>
      alerts.ask(
        question(message),
        (response) => answers.push([message, response]),
        replaced,
      ),
  };
}

describe("the alerts of the page", () => {
  it("show at once, and close with their answer", () => {
    const { alerts, shown, answers, ask } = turns();
    ask("Save?");
    alerts.answered(1);
    // Escape answers with Cancel.
    ask("Save?");
    alerts.answered();
    assert.deepEqual(answers, [
      ["Save?", 1],
      ["Save?", 2],
    ]);
    assert.deepEqual(shown, ["Save?", null, "Save?", null]);
    // The sheet that closed hears its end later, when nothing asks.
    alerts.answered();
    assert.equal(answers.length, 2);
  });

  it("wait for the one before them, so that none loses its answer", () => {
    const { alerts, shown, answers, ask } = turns();
    ask("Save the changes?", true);
    // A build that ended with a problem says so meanwhile.
    ask("The build failed.");
    ask("Delete it?");
    assert.deepEqual(shown, ["Save the changes?"]);
    alerts.answered(0);
    assert.deepEqual(shown, ["Save the changes?", "The build failed."]);
    alerts.answered(0);
    alerts.answered(1);
    assert.deepEqual(answers, [
      ["Save the changes?", 0],
      ["The build failed.", 0],
      ["Delete it?", 1],
    ]);
    assert.equal(shown.at(-1), null);
  });

  it("give way to a newer one of the main process, answered with their Cancel", () => {
    const { alerts, shown, answers, ask } = turns();
    ask("Close the first time?", true);
    ask("Close the second time?", true);
    assert.deepEqual(answers, [["Close the first time?", 2]]);
    assert.deepEqual(shown, [
      "Close the first time?",
      "Close the second time?",
    ]);
    alerts.answered(0);
    // One that waits behind a note of the page gives way as well.
    ask("A note.");
    ask("Close?", true);
    ask("Close again?", true);
    assert.deepEqual(answers.slice(1), [
      ["Close the second time?", 0],
      ["Close?", 2],
    ]);
    alerts.answered();
    assert.equal(shown.at(-1), "Close again?");
  });

  it("may ask again as they answer", () => {
    const { alerts, shown, answers, ask } = turns();
    alerts.ask(question("First?"), () => ask("Second?"));
    alerts.answered(0);
    assert.deepEqual(shown, ["First?", null, "Second?"]);
    alerts.answered(1);
    assert.deepEqual(answers, [["Second?", 1]]);
  });
});
