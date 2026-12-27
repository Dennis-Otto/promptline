import assert from "node:assert/strict";
import { test } from "node:test";
import { inTurn, oneAtATime } from "../src/renderer/one-at-a-time.ts";

test("a second click while the first is on its way does nothing, and a later one does", async () => {
  let done = 0;
  let free = () => {};
  const click = oneAtATime(async () => {
    await new Promise<void>((resolve) => {
      free = resolve;
    });
    done += 1;
  });
  const first = click();
  await click();
  assert.equal(done, 0);
  free();
  await first;
  assert.equal(done, 1);
  const later = click();
  free();
  await later;
  assert.equal(done, 2);
});

test("one that failed can be clicked again", async () => {
  let tries = 0;
  const click = oneAtATime(async () => {
    tries += 1;
    throw new Error("no");
  });
  await assert.rejects(click(), /no/);
  await assert.rejects(click(), /no/);
  assert.equal(tries, 2);
});

test("steps in turn wait for each other, also for one that failed", async () => {
  const turn = inTurn();
  const heard: string[] = [];
  const step = (name: string, fails = false) =>
    turn(async () => {
      heard.push(`${name} begins`);
      await Promise.resolve();
      heard.push(`${name} ends`);
      if (fails) {
        throw new Error(name);
      }
    });
  const one = step("one", true);
  const two = step("two");
  await assert.rejects(one, /one/);
  await two;
  assert.deepEqual(heard, ["one begins", "one ends", "two begins", "two ends"]);
});
