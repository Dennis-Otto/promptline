import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { phoneChatRows } from "../src/renderer/phone/view.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { PhoneEntry } from "../src/shared/phone.ts";

const en = textOf("en");
const user = (prompt: string, more: object = {}) =>
  ({ type: "user", prompt, chips: [], ...more }) as PhoneEntry;
const said = (text: string) => ({ type: "text", text }) as PhoneEntry;
/** Tools called one after the other, each with how it ended; null for one that runs. */
const tools = (from: number, ends: readonly (boolean | null)[]) =>
  ends.flatMap((ok, at): PhoneEntry[] => [
    {
      type: "tool",
      id: `t${from + at}`,
      name: at % 2 === 0 ? "add_shape" : "check_design",
      input: {},
    } as PhoneEntry,
    ...(ok === null
      ? []
      : [{ type: "tool-result", id: `t${from + at}`, ok } as PhoneEntry]),
  ]);
/** What each row is: the class of its element, with the number of steps that a fold holds. */
const kinds = (rows: readonly string[]) =>
  rows.map((row) => {
    const name = /^<li class="(?:message )?([\w-]+)/.exec(
      row.replace(/ data-entry="\d+"/, ""),
    )?.[1];
    const inside = row.split('<li class="tool"').length - 1;
    return name === "step-fold" ? `fold ${inside}` : name;
  });

describe("the steps in the chat of the phone", () => {
  const done = [
    user("Draw a box"),
    ...tools(0, [true, true, true, true, true]),
    said("Here it is."),
  ];

  it("fold behind one row that a tap opens once the answer is done, so that the question stays in sight", () => {
    const rows = phoneChatRows(done, en, [], { start: 7 });
    assert.deepEqual(kinds(rows), ["user", "fold 5", "agent"]);
    assert.match(
      rows[1] ?? "",
      /^<li data-entry="8" class="step-fold"><details><summary title="[^"]+ · [^"]+"><span class="fold-state" aria-hidden="true"><\/span>5 steps<\/summary><ul class="fold-steps"><li class="tool" data-ok="true">/,
    );
    // The message after it keeps its place in the chat.
    assert.match(rows[2] ?? "", /data-entry="18"/);
  });

  it("stay in sight while the agent works on them, also after a word that steered it", () => {
    const going = [
      ...done,
      user("Now a lid"),
      ...tools(10, [true, true]),
      user("A round one", { steered: true }),
      ...tools(20, [true, true, true, true, null]),
    ];
    const tool = "tool";
    assert.deepEqual(kinds(phoneChatRows(going, en, [], { working: true })), [
      "user",
      "fold 5",
      "agent",
      "user",
      tool,
      tool,
      "user",
      ...Array(5).fill(tool),
    ]);
    // Stopped, the one that never ended stays beside the fold.
    assert.deepEqual(kinds(phoneChatRows(going, en)).slice(3), [
      "user",
      tool,
      tool,
      "user",
      "fold 4",
      tool,
    ]);
    // Of an answer whose question isn't loaded, nothing folds yet.
    assert.deepEqual(
      kinds(
        phoneChatRows(tools(0, [true, true, true, true]), en, [], {
          working: true,
        }),
      ),
      Array(4).fill(tool),
    );
  });

  it("leave what failed in sight, and a few steps as they are", () => {
    assert.deepEqual(
      kinds(
        phoneChatRows(
          [
            user("Cut"),
            ...tools(0, [true, true, true, true, false, true, true]),
          ],
          en,
        ),
      ),
      ["user", "fold 4", "tool", "tool", "tool"],
    );
  });
});
