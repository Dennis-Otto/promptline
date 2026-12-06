import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ProcessSystem, ProcessWatch } from "../src/main/agents/watch.ts";

const MARK = "C:\\Users\\u\\AppData\\Roaming\\Promptline\\agent\\mcp.json";

/** A system of processes by their numbers and command lines, and a file. */
function system(
  running: Record<number, string>,
  file: string | null = null,
): ProcessSystem & { file: string | null; ended: number[] } {
  const made = {
    file,
    ended: [] as number[],
    read: () => made.file,
    write: (text: string) => {
      made.file = text;
    },
    alive: (pid: number) => pid in running,
    commandLine: async (pid: number) => running[pid] ?? null,
    end: async (pid: number) => {
      made.ended.push(pid);
      delete running[pid];
    },
  };
  return made;
}

const claudeLine = `cmd.exe /d /s /c ""claude" "-p" "--input-format" "stream-json" "--mcp-config" "${MARK}""`;

describe("the watch over the processes of the chat", () => {
  it("notes each process that the app starts, and takes it out as it ends", () => {
    const watched = system({});
    const watch = new ProcessWatch(watched, 100);
    watch.started(7, MARK);
    watch.started(8, MARK);
    watch.ended(7);
    assert.deepEqual(JSON.parse(watched.file ?? ""), [
      { pid: 8, mark: MARK, owner: 100 },
    ]);
  });

  it("ends at the start what an app that crashed left, with its mark only", async () => {
    const running = {
      // Left by the app that crashed, still running.
      21: claudeLine,
      // A number that another program got after the process of the chat ended.
      22: "C:\\Windows\\notepad.exe",
      // The process of an app that still runs, such as a second window of the profile.
      31: claudeLine,
      30: "Promptline.exe",
    };
    const watched = system(
      running,
      JSON.stringify([
        { pid: 21, mark: MARK, owner: 20 },
        { pid: 22, mark: MARK, owner: 20 },
        { pid: 23, mark: MARK, owner: 20 },
        { pid: 31, mark: MARK, owner: 30 },
      ]),
    );
    const watch = new ProcessWatch(watched, 100);
    assert.deepEqual(await watch.sweep(), [21]);
    assert.deepEqual(watched.ended, [21]);
    assert.equal(running[22], "C:\\Windows\\notepad.exe");
    assert.equal(running[31], claudeLine);
    assert.deepEqual(JSON.parse(watched.file ?? ""), [
      { pid: 31, mark: MARK, owner: 30 },
    ]);
  });

  it("keeps what this app started, and reads a file that is broken or of no processes as empty", async () => {
    const watched = system({ 5: claudeLine }, "{broken");
    const watch = new ProcessWatch(watched, 100);
    assert.deepEqual(await watch.sweep(), []);
    watch.started(5, MARK);
    assert.deepEqual(await watch.sweep(), []);
    assert.deepEqual(watched.ended, []);
    watched.file = JSON.stringify({ pid: 5 });
    assert.deepEqual(await watch.sweep(), []);
    watched.file = JSON.stringify([
      null,
      { pid: 5, mark: "", owner: 1 },
      { pid: "5", mark: MARK, owner: 1 },
      { pid: 5, mark: MARK, owner: "1" },
    ]);
    assert.deepEqual(await watch.sweep(), []);
    assert.equal(watched.file, "[]");
    watched.file = null;
    watch.ended(5);
    assert.equal(watched.file, "[]");
  });
});
