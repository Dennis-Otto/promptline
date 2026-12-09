import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { later } from "../src/renderer/later.ts";

describe("later", () => {
  it("loads once, the first time it is asked, and hands the modules over once", async () => {
    const loads: string[] = [];
    const taken: string[] = [];
    const loaded = later(
      async () => {
        loads.push("Probe");
        return "Probe";
      },
      (module) => taken.push(module),
    );
    assert.deepEqual(loads, []);
    await Promise.all([loaded(), loaded()]);
    await loaded();
    assert.deepEqual(loads, ["Probe"]);
    assert.deepEqual(taken, ["Probe"]);
  });

  it("tries again where a loading failed", async () => {
    let fail = true;
    const taken: string[] = [];
    const loaded = later(
      async () => {
        if (fail) {
          throw new Error("The chunk is missing.");
        }
        return "Sample A";
      },
      (module) => taken.push(module),
    );
    await assert.rejects(loaded(), /The chunk is missing/);
    fail = false;
    await loaded();
    assert.deepEqual(taken, ["Sample A"]);
  });
});
