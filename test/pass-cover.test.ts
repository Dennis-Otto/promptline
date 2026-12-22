import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COVER_SETTLE,
  type CoverHost,
  coverKeeper,
  coverMeasure,
  KNOWN_COVERS,
  SMALL_PICTURES,
} from "../src/main/pass-cover.ts";
import { pictureDecoder } from "../src/main/print-passes.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  newPass,
  type PrintPasses,
  presetPasses,
} from "../src/shared/document/print-passes.ts";
import { staleCovers } from "../src/shared/document/step-prints.ts";
import { nightPicture, nightPixels, pngData } from "./pass-fixtures.ts";

/** An empty drawing of the O1. */
const blank = (): Document =>
  createDocument({ width: 330, height: 420, machine: "o1" });

/** The step that adds a picture with passes. */
const adding = (picture: Picture): Operation => ({
  type: "add-object",
  layer: "layer-1",
  index: 0,
  object: picture,
});

/** The passes of a picture of a drawing. */
const passesIn = (document: Document, id = "night") =>
  (document.objects[id] as Picture).passes?.passes ?? [];

/** A keeper whose rounds the test runs itself, with the measures it asks. */
function kept(history: History, measure?: CoverHost["measure"]) {
  const rounds: (() => unknown)[] = [];
  const forgotten: unknown[] = [];
  const measured: string[] = [];
  let changes = 0;
  const keeper = coverKeeper({
    history,
    measure:
      measure ??
      (async (picture, pass) => {
        measured.push(`${picture.id} ${pass.ink}`);
        return pass.ink === "white" ? 0.25 : 0.75;
      }),
    changed: () => {
      changes += 1;
    },
    wait: (run, ms) => {
      assert.equal(ms, COVER_SETTLE);
      rounds.push(run);
      return rounds.length;
    },
    forget: (timer) => forgotten.push(timer),
  });
  return {
    keeper,
    rounds,
    forgotten,
    measured,
    changes: () => changes,
    /** Runs the newest round that is waiting. */
    round: () => rounds.at(-1)?.() as Promise<void>,
  };
}

describe("what the masks of the passes cover, kept by the app", () => {
  it("measures each mask once after the step that left it, as part of that step", async () => {
    const history = new History(blank());
    const keeper = kept(history);
    // A step without passes measures nothing.
    history.commit({
      label: "Box",
      author: { kind: "user" },
      operations: [adding(nightPicture())],
    });
    keeper.keeper.committed();
    assert.equal(keeper.rounds.length, 0);
    history.commit({
      label: "Passes",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "night",
          patch: { passes: presetPasses("acrylic") },
        },
      ],
    });
    keeper.keeper.committed();
    // A second step before the round runs puts it off.
    keeper.keeper.committed();
    assert.deepEqual(keeper.forgotten, [1]);
    await keeper.round();
    assert.deepEqual(keeper.measured, ["night color", "night white"]);
    assert.deepEqual(
      passesIn(history.document).map((pass) => pass.covers?.share),
      [0.75, 0.25],
    );
    assert.equal(keeper.changes(), 1);
    // Part of the step: undo takes the passes and their covers back as one.
    assert.equal(history.steps.length, 2);
    assert.equal(history.steps.at(-1)?.label, "Passes");
    history.undo();
    assert.equal(passesIn(history.document).length, 0);
    history.redo();
    assert.equal(passesIn(history.document)[1]?.covers?.share, 0.25);
    // Measured already: nothing to do.
    keeper.keeper.committed();
    assert.equal(keeper.rounds.length, 2);
  });

  it("measures again where the drawing changed meanwhile, and keeps nothing while the user undoes", async () => {
    const history = new History(blank());
    let undoing = false;
    let moving = false;
    const keeper = kept(history, async (_picture, pass) => {
      if (undoing) {
        undoing = false;
        history.undo();
      }
      if (moving) {
        moving = false;
        history.commit({
          label: "Move",
          author: { kind: "user" },
          operations: [
            {
              type: "update-object",
              id: "night",
              patch: { transform: [1, 0, 0, 1, 60, 60] },
            },
          ],
        });
      }
      return pass.ink === "white" ? 0.5 : 1;
    });
    history.commit({
      label: "Picture",
      author: { kind: "user" },
      operations: [adding(nightPicture({ passes: presetPasses("acrylic") }))],
    });
    // The drawing changes while it measures: measured again from what it knows.
    moving = true;
    keeper.keeper.committed();
    await keeper.round();
    assert.equal(keeper.rounds.length, 2);
    assert.equal(passesIn(history.document)[0]?.covers, undefined);
    await keeper.round();
    assert.deepEqual(
      passesIn(history.document).map((pass) => pass.covers?.share),
      [1, 0.5],
    );
    assert.equal(history.steps.at(-1)?.label, "Move");
    assert.equal(keeper.changes(), 1);
    // The user undoes while it measures: nothing is kept, until the next step.
    history.commit({
      label: "Smaller",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "night",
          patch: { transform: [0.5, 0, 0, 0.5, 50, 60] },
        },
      ],
    });
    undoing = true;
    keeper.keeper.committed();
    await keeper.round();
    assert.equal(history.canRedo, true);
    assert.equal(keeper.changes(), 1);
    history.redo();
    assert.equal(staleCovers(history.document).length, 2);
    assert.equal(keeper.rounds.length, 3);
  });

  it("waits for a round that runs, tries no picture again that it can't read, and keeps no step of a drawing just opened", async () => {
    const history = new History(blank());
    let release: ((share: number | null) => void) | null = null;
    let asked = 0;
    const keeper = kept(history, (picture) => {
      asked += 1;
      return picture.id === "unread"
        ? Promise.resolve(null)
        : new Promise((resolve) => {
            release = resolve;
          });
    });
    history.commit({
      label: "Pictures",
      author: { kind: "user" },
      operations: [
        adding(
          nightPicture({
            id: "unread",
            src: pngData({ ...nightPixels(), width: 20, height: 40 }),
            passes: { passes: [newPass("white")] },
          }),
        ),
        adding(nightPicture({ passes: { passes: [newPass("white")] } })),
      ],
    });
    keeper.keeper.committed();
    const first = keeper.round();
    // A round while one runs waits for it, and runs after.
    while (release === null) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    keeper.keeper.committed();
    await keeper.round();
    assert.equal(keeper.rounds.length, 2);
    (release as (share: number | null) => void)(0.125);
    await first;
    assert.equal(keeper.rounds.length, 3);
    await keeper.round();
    assert.equal(passesIn(history.document)[0]?.covers?.share, 0.125);
    assert.equal(passesIn(history.document, "unread")[0]?.covers, undefined);
    // The picture that can't be read isn't asked again.
    keeper.keeper.committed();
    await keeper.round();
    assert.equal(asked, 2);
    // A drawing just opened has no step to keep its covers in.
    const opened = new History(
      applyAll(blank(), [
        adding(nightPicture({ passes: { passes: [newPass("color")] } })),
      ]).document,
    );
    const fresh = kept(opened);
    fresh.keeper.committed();
    await fresh.round();
    assert.deepEqual(fresh.measured, ["night color"]);
    assert.equal(passesIn(opened.document)[0]?.covers, undefined);
  });

  it("measures the other masks where one can't be measured, and tries that one again after the next step", async () => {
    const history = new History(blank());
    let broken = true;
    const keeper = kept(history, async (_picture, pass) => {
      if (pass.ink === "color" && broken) {
        throw new Error("The thread of the work ended.");
      }
      return pass.ink === "white" ? 0.25 : 0.75;
    });
    history.commit({
      label: "Picture",
      author: { kind: "user" },
      operations: [adding(nightPicture({ passes: presetPasses("acrylic") }))],
    });
    keeper.keeper.committed();
    await keeper.round();
    assert.deepEqual(
      passesIn(history.document).map((pass) => pass.covers?.share),
      [undefined, 0.25],
    );
    broken = false;
    keeper.keeper.committed();
    await keeper.round();
    assert.deepEqual(
      passesIn(history.document).map((pass) => pass.covers?.share),
      [0.75, 0.25],
    );
  });

  it("remembers the newest measures only, and waits by the clock unless told otherwise", async () => {
    // More masks than it remembers, each measured once.
    const many = Array.from({ length: 33 }, (_, at) =>
      nightPicture({
        id: `night-${at}`,
        passes: {
          passes: Array.from({ length: 8 }, (_, pass) => ({
            ...newPass("white"),
            mask: { start: "printed" as const, fillHoles: at * 8 + pass },
          })),
        } as PrintPasses,
      }),
    );
    assert.ok(many.length * 8 > KNOWN_COVERS);
    const history = new History(blank());
    let asked = 0;
    const keeper = coverKeeper({
      history,
      measure: async () => {
        asked += 1;
        return 0.5;
      },
      changed: () => {},
    });
    history.commit({
      label: "Many",
      author: { kind: "user" },
      operations: many.map(adding),
    });
    keeper.committed();
    keeper.committed();
    const until = Date.now() + 5000;
    while (
      passesIn(history.document, "night-0")[0]?.covers === undefined &&
      Date.now() < until
    ) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(asked, 33 * 8);
    assert.equal(passesIn(history.document, "night-32")[7]?.covers?.share, 0.5);
  });
});

describe("the measure of a mask", () => {
  it("makes a picture small again whose thread failed, as that failure isn't the picture's", async () => {
    let fails = 1;
    const work: Work = {
      ...inlineWork,
      run: ((job: "smallPicture", input: never) => {
        if (job === "smallPicture" && fails > 0) {
          fails -= 1;
          return Promise.reject(new Error("The thread of the work ended."));
        }
        return inlineWork.run(job, input);
      }) as Work["run"],
    };
    const measure = coverMeasure(pictureDecoder(), work);
    const picture = nightPicture();
    await assert.rejects(measure(picture, newPass("color")), /thread/);
    assert.equal(await measure(picture, newPass("color")), 780 / 800);
    // One that others pushed out meanwhile leaves the newer ones where they are.
    fails = 1;
    const others = Array.from({ length: SMALL_PICTURES + 1 }, (_, at) => {
      const other = nightPixels();
      other.rgba[0] = at + 1;
      return { ...picture, src: pngData(other) };
    });
    const asked = others.map((other) => measure(other, newPass("white")));
    await assert.rejects(asked[0] as Promise<unknown>, /thread/);
    assert.equal((await Promise.all(asked.slice(1))).length, SMALL_PICTURES);
  });

  it("makes the picture small once, and measures the mask on it in the thread of the work", async () => {
    let decoded = 0;
    const decode = pictureDecoder();
    const measure = coverMeasure((src) => {
      decoded += 1;
      return decode(src);
    }, inlineWork);
    const picture = nightPicture();
    assert.equal(await measure(picture, newPass("color")), 780 / 800);
    const sky = await measure(picture, {
      ...newPass("white"),
      mask: {
        start: "all",
        picks: [
          {
            x: 0.5,
            y: 0.1,
            color: "#0f1446",
            tolerance: 10,
            connected: false,
            keep: false,
          },
        ],
      },
    });
    assert.ok((sky as number) < 0.6, String(sky));
    assert.equal(decoded, 1);
    // A picture that can't be read is none; others push out the one asked longest ago.
    assert.equal(
      await measure(
        { ...picture, src: "data:image/png;base64,AAAA" },
        newPass("white"),
      ),
      null,
    );
    const others = Array.from({ length: SMALL_PICTURES }, (_, at) => {
      const other = nightPixels();
      other.rgba[0] = at;
      return { ...picture, src: pngData(other) };
    });
    for (const [at, other] of others.entries()) {
      await measure(other, newPass("white"));
      if (at === SMALL_PICTURES - 3) {
        // The first, asked again, is the newest and stays.
        await measure(picture, newPass("white"));
      }
    }
    assert.equal(decoded, 2 + SMALL_PICTURES);
    await measure(picture, newPass("white"));
    assert.equal(decoded, 2 + SMALL_PICTURES);
    // The one that can't be read went first, then the oldest of the others.
    await measure(others[0] as Picture, newPass("white"));
    assert.equal(decoded, 3 + SMALL_PICTURES);
    // The app's decoder gives the thread a PNG unread, which it reads and makes small.
    const app = coverMeasure(pictureDecoder(), inlineWork);
    assert.equal(await app(picture, newPass("color")), 780 / 800);
    assert.equal(
      await app(
        { ...picture, src: "data:image/png;base64,AAAA" },
        newPass("white"),
      ),
      null,
    );
  });
});
