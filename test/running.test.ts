import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentProcess } from "../src/main/agents/claude.ts";
import { RunningProcesses } from "../src/main/agents/running.ts";

/** A process that the test ends, or that ends as it is killed, or never. */
function child(ends = true) {
  const listeners = new Map<string, (() => void)[]>();
  const state = { kills: 0 };
  const say = (event: string) => {
    for (const listener of listeners.get(event) ?? []) {
      listener();
    }
  };
  const process = {
    kill: () => {
      state.kills += 1;
      if (ends) {
        setImmediate(() => say("close"));
      }
    },
    on: (event: string, listener: () => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    },
  } as unknown as AgentProcess;
  return { process, state, say };
}

describe("the processes of the agents as the app quits", () => {
  it("are those that run, not those that ended or didn't start", () => {
    const running = new RunningProcesses();
    assert.equal(running.any, false);
    const [one, other] = [child(), child()];
    assert.equal(running.kept(one.process), one.process);
    running.kept(other.process);
    assert.equal(running.any, true);
    one.say("close");
    assert.equal(running.any, true);
    other.say("error");
    assert.equal(running.any, false);
  });

  it("end, which the app waits for, and for one that doesn't only a while", async () => {
    const running = new RunningProcesses();
    const ended = child();
    const quick = child();
    const stuck = child(false);
    running.kept(ended.process);
    ended.say("close");
    running.kept(quick.process);
    await running.end(60_000);
    assert.deepEqual([ended.state.kills, quick.state.kills], [0, 1]);
    running.kept(stuck.process);
    await running.end(5);
    assert.equal(stuck.state.kills, 1);
    // It doesn't hold up the quit after it.
    assert.equal(running.any, false);
    await running.end();
    assert.equal(stuck.state.kills, 1);
  });
});
