import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fieldsSay,
  PREVIEW_REST,
  PreviewPace,
  SLOW_PREVIEW,
} from "../src/renderer/preview-pace.ts";

/** A pace whose waits run by hand, and what they were asked for. */
function byHand() {
  const waits: { run: () => void; ms: number; givenUp: boolean }[] = [];
  const wait = (run: () => void, ms: number) => {
    const asked = { run, ms, givenUp: false };
    waits.push(asked);
    return () => {
      asked.givenUp = true;
    };
  };
  let made = 0;
  const pace = new PreviewPace(
    () => {
      made += 1;
    },
    { frame: (run) => wait(run, 0), rest: wait },
  );
  return {
    pace,
    waits,
    made: () => made,
    /** Runs what waits still. */
    run: () => {
      for (const each of waits.splice(0).filter((one) => !one.givenUp)) {
        each.run();
      }
    },
  };
}

describe("the pace of the preview of a sheet", () => {
  it("makes a quick one at the next frame, once however often it is asked", () => {
    const { pace, waits, made, run } = byHand();
    pace.ask();
    pace.ask();
    pace.ask();
    assert.deepEqual(
      waits.map((each) => each.ms),
      [0],
    );
    run();
    assert.equal(made(), 1);
    pace.took(SLOW_PREVIEW);
    pace.ask();
    run();
    assert.equal(made(), 2);
  });

  it("makes a slow one once the keys rest, for the last of them alone", () => {
    const { pace, waits, made, run } = byHand();
    pace.took(SLOW_PREVIEW + 1);
    pace.ask();
    pace.ask();
    pace.ask();
    assert.deepEqual(
      waits.map(({ ms, givenUp }) => [ms, givenUp]),
      [
        [PREVIEW_REST, true],
        [PREVIEW_REST, true],
        [PREVIEW_REST, false],
      ],
    );
    run();
    assert.equal(made(), 1);
  });

  it("gives up what waits as the sheet closes, and begins the next sheet quick", () => {
    const { pace, waits, made, run } = byHand();
    pace.took(5_000);
    pace.ask();
    pace.end();
    run();
    assert.equal(made(), 0);
    pace.ask();
    assert.equal(waits[0]?.ms, 0);
    pace.end();
    pace.end();
  });

  it("tells whether the fields say anything new", () => {
    const margin = { name: "margin", value: "3", checked: false };
    const said = fieldsSay([margin, {}]);
    assert.equal(fieldsSay([{ ...margin }, {}]), said);
    assert.notEqual(fieldsSay([{ ...margin, value: "4" }, {}]), said);
    assert.notEqual(fieldsSay([{ ...margin, checked: true }, {}]), said);
    assert.notEqual(fieldsSay([margin]), said);
  });
});
