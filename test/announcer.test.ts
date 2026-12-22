import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Announcer, LINES_KEPT } from "../src/renderer/announcer.ts";

/** A log whose lines a test reads. */
function log() {
  class Line {
    textContent: string | null = null;
    remove() {
      children.splice(children.indexOf(this), 1);
    }
  }
  const children: Line[] = [];
  const announcer = new Announcer<Line>(
    { children, append: (line) => children.push(line) },
    () => new Line(),
  );
  return { announcer, lines: () => children.map((line) => line.textContent) };
}

describe("what a screen reader says of the window", () => {
  it("is a line for each message, also where the next comes at once, and the last few stay", () => {
    const { announcer, lines } = log();
    announcer.say("The lid is ready.");
    announcer.say("The limit of the plan is reached.");
    announcer.say(null);
    announcer.say("");
    assert.deepEqual(lines(), [
      "The lid is ready.",
      "The limit of the plan is reached.",
    ]);
    // The same words again are said again.
    announcer.say("The limit of the plan is reached.");
    assert.equal(lines().length, 3);
    for (let at = 0; at < LINES_KEPT; at += 1) {
      announcer.say(`Line ${at}`);
    }
    assert.deepEqual(
      lines(),
      Array.from({ length: LINES_KEPT }, (_, at) => `Line ${at}`),
    );
  });

  it("is what a bar shows, once while it shows it, and again once it came back", () => {
    const { announcer, lines } = log();
    announcer.bar("depth-look", null);
    announcer.bar("depth-look", "Downloading");
    announcer.bar("depth-look", "Downloading");
    announcer.bar("nest-look", "Nesting");
    announcer.bar("depth-look", "Done");
    announcer.bar("depth-look", null);
    announcer.bar("depth-look", "Downloading");
    assert.deepEqual(lines(), [
      "Downloading",
      "Nesting",
      "Done",
      "Downloading",
    ]);
  });
});
