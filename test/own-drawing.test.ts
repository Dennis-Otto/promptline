// Work that ends after the user went on to another tab: it waits for its own drawing.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OwnDrawing, STOPPED } from "../src/main/own-drawing.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

describe("work of a drawing", () => {
  const other = {
    document: createDocument(),
    done: [],
    undone: [],
    revision: 0,
  };

  it("goes on at once where its drawing is open, and else once it is open again", async () => {
    const history = new History(createDocument());
    let away = 0;
    const own = new OwnDrawing(history, () => {
      away += 1;
    });
    const { drawing } = history;
    const ran: string[] = [];
    own.when(drawing, () => ran.push("here"));
    assert.deepEqual([ran, away], [["here"], 0]);
    const parked = history.park();
    history.resume(other);
    own.opened();
    own.when(drawing, () => ran.push("first"));
    own.when(drawing, () => ran.push("second"));
    assert.deepEqual([ran, away], [["here"], 2]);
    history.resume(parked);
    own.opened();
    own.opened();
    assert.deepEqual(ran, ["here", "first", "second"]);
    // Another document in its place is another drawing.
    history.reset(createDocument());
    assert.notEqual(history.drawing, drawing);
  });

  it("gets its answer in its own drawing, or none where it was stopped", async () => {
    const history = new History(createDocument());
    const own = new OwnDrawing(history, () => {});
    let answer: (made: string) => void = () => {};
    const ask = own.own(
      (what: string) =>
        new Promise<string>((resolve) => {
          answer = (made) => resolve(`${what} ${made}`);
        }),
    );
    let got = "";
    const asking = ask("depth").then((made) => {
      got = made;
    });
    const parked = history.park();
    history.resume(other);
    answer("map");
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(got, "");
    history.resume(parked);
    own.opened();
    await asking;
    assert.equal(got, "depth map");
    const stop = new AbortController();
    const stopped = own.own(async () => "lines", stop.signal);
    assert.equal(await stopped(), "lines");
    stop.abort();
    await assert.rejects(stopped(), { message: STOPPED });
  });
});
