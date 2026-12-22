import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { endsBadly, sendInTurn } from "../src/renderer/message-run.ts";

describe("the messages of a recipe", () => {
  const run = async (ends: readonly boolean[]) => {
    const said: string[] = [];
    const left = await sendInTurn(
      ["one", "two", "three"],
      async (prompt) => {
        said.push(prompt);
      },
      async () => {
        said.push("ended");
        return ends[said.filter((each) => each === "ended").length - 1] ?? true;
      },
    );
    return { said, left };
  };

  it("go one after another, each after the turn of the one before", async () => {
    assert.deepEqual(await run([true, true]), {
      said: ["one", "ended", "two", "ended", "three"],
      left: 0,
    });
    assert.equal(
      await sendInTurn(
        [],
        async () => {},
        async () => false,
      ),
      0,
    );
  });

  it("end with a turn that was stopped or failed, and say how many are left", async () => {
    assert.deepEqual(await run([false]), { said: ["one", "ended"], left: 2 });
    assert.deepEqual(await run([true, false]), {
      said: ["one", "ended", "two", "ended"],
      left: 1,
    });
  });

  it("know a turn that didn't end well by its events", () => {
    assert.equal(endsBadly({ type: "error" }), true);
    assert.equal(endsBadly({ type: "limit" }), true);
    assert.equal(endsBadly({ type: "done", ok: false }), true);
    assert.equal(endsBadly({ type: "done", ok: true }), false);
    assert.equal(endsBadly({ type: "text" }), false);
  });
});
