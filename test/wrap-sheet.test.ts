import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CupShape } from "../src/renderer/cup-view.ts";
import {
  cupLook,
  joinText,
  paintedCup,
  withCup,
  wrapFront,
  wrapHeard,
  wrapShape,
  wrapSheetAsk,
  wrapSheetHtml,
  wrapSheetStart,
  wrapSheetState,
  wrapTurned,
} from "../src/renderer/wrap-parts.ts";
import { wrapCup } from "../src/renderer/wrap-sheet.ts";
import { cupArtboard } from "../src/shared/document/cup.ts";
import type { Artboard } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { WrapLook, WrapMade } from "../src/shared/wrap/look.ts";
import { drawn } from "./wrap-pixels.ts";

const artboard: Artboard = { width: 600, height: 300, machine: "x1" };

describe("the sheet of a picture round a cup", () => {
  it("opens with a mug on the device of the drawing, or with the cup of the artboard", () => {
    const start = wrapSheetStart(artboard);
    assert.equal(start.machine, "x1-rotary");
    assert.deepEqual([start.top, start.length], ["82", "90"]);
    assert.equal(
      wrapSheetStart({ width: 330, height: 420, machine: "o1" }).machine,
      "o1-rotary",
    );
    const cup = { top: 85.5, bottom: 60, handle: 40 };
    const round = cupArtboard(cup, 100, "o1-rotary");
    const german = wrapSheetStart(round, "de");
    assert.equal(german.machine, "o1-rotary");
    assert.deepEqual(
      [german.top, german.bottom, german.length, german.gap],
      ["85,5", "60", "100", "29,85"],
    );
    assert.deepEqual([german.tapers, german.handle], [true, true]);
    // Measured round it with a tape; without a handle, its gap stays as it was.
    const straight = withCup(
      { ...start, measure: "round", gap: "50" },
      cupArtboard({ top: 80, bottom: 80, handle: 0 }, 90, "o1-rotary"),
    );
    assert.deepEqual(
      [straight.top, straight.tapers, straight.handle, straight.gap],
      ["251.33", false, false, "50"],
    );
    assert.equal(withCup(start, artboard), start);
  });

  it("shows the fields that its choices need", () => {
    const start = wrapSheetStart(artboard);
    const plain = wrapSheetHtml(start, true);
    assert.match(plain, /name="top" value="82"/);
    assert.doesNotMatch(plain, /name="bottom"|name="gap"|data-wrap="file"/);
    assert.match(plain, /data-wrap="close"/);
    assert.match(plain, /type="submit" class="default"/);
    assert.match(plain, /class="hint"/);
    const full = wrapSheetHtml(
      {
        ...start,
        tapers: true,
        handle: true,
        source: "own",
        own: { name: "Hügel <1>.png", src: "data:" },
        join: "here",
        job: "pictures-1",
      },
      true,
      "de",
    );
    assert.match(full, /name="bottom"/);
    assert.match(full, /name="gap"/);
    assert.match(full, /Hügel &lt;1&gt;\.png/);
    assert.match(full, /data-wrap="stop"/);
    assert.match(full, /type="submit"[^>]* disabled/);
    // Joined here alone, nothing is asked of a picture model.
    assert.doesNotMatch(full, /class="hint"/);
    const off = wrapSheetHtml(
      { ...start, source: "own", made: {} as WrapMade },
      false,
    );
    assert.ok(off.includes(textOf("en")("wrap.off").split(":")[0] as string));
    assert.ok(off.includes(textOf("en")("wrap.noFile")));
    assert.ok(off.includes(`>${textOf("en")("wrap.again")}<`));
  });

  it("takes what is typed, and turns a size over as it is measured the other way", () => {
    const start = wrapSheetStart(artboard);
    const next = wrapSheetState(start, {
      measure: "round",
      machine: "o1-rotary",
      tapers: "true",
      bottom: "?",
      handle: "true",
      gap: "40",
      length: "80",
      source: "own",
      prompt: "Wald",
      edge: "flowing",
      join: "model",
    });
    assert.deepEqual(
      [next.top, next.bottom, next.machine, next.edge, next.join, next.source],
      ["257.61", "?", "o1-rotary", "flowing", "model", "own"],
    );
    assert.deepEqual([next.tapers, next.handle], [true, true]);
    const back = wrapSheetState(next, { measure: "across", bottom: "188.5" });
    assert.deepEqual([back.top, back.bottom], ["82", "60"]);
    assert.deepEqual(
      [back.gap, back.length, back.prompt],
      ["40", "80", "Wald"],
    );
    // A value that no list has changes nothing.
    assert.deepEqual(
      wrapSheetState(start, { machine: "c1", tapers: "false" }),
      start,
    );
  });

  it("reads the cup, or says which size is none", () => {
    const start = wrapSheetStart(artboard);
    assert.deepEqual(wrapCup(start), {
      cup: { top: 82, bottom: 82, handle: 0 },
      length: 90,
    });
    const round = wrapCup({
      ...start,
      measure: "round",
      top: "251.33",
      tapers: true,
      bottom: "200",
      handle: true,
      gap: "25.133",
    });
    assert.ok(typeof round === "object");
    assert.ok(Math.abs(round.cup.top - 80) < 0.01);
    assert.ok(Math.abs(round.cup.bottom - 63.66) < 0.01);
    assert.equal(round.cup.handle, 36);
    assert.match(String(wrapCup({ ...start, top: "5" })), /10.*300/);
    assert.match(String(wrapCup({ ...start, length: "x" }, "de")), /5.*400/);
    assert.match(
      String(wrapCup({ ...start, handle: true, gap: "200" })),
      /handle/i,
    );
    // The view keeps the cup before while a size is none.
    const before: CupShape = { top: 80, bottom: 80, handle: 0, length: 90 };
    assert.equal(wrapShape({ ...start, top: "" }, before), before);
    assert.deepEqual(wrapShape(start, before), {
      top: 82,
      bottom: 82,
      handle: 0,
      length: 90,
    });
  });

  it("asks for the picture, or says what is missing", () => {
    const start = wrapSheetStart(artboard);
    const text = textOf("en");
    assert.equal(wrapSheetAsk(start), text("wrap.noPrompt"));
    assert.equal(wrapSheetAsk({ ...start, source: "own" }), text("wrap.noOwn"));
    assert.match(String(wrapSheetAsk({ ...start, top: "" })), /10.*300/);
    assert.deepEqual(wrapSheetAsk({ ...start, prompt: " Wald " }), {
      cup: { top: 82, bottom: 82, handle: 0 },
      length: 90,
      machine: "x1-rotary",
      prompt: "Wald",
      edge: "full",
      join: "auto",
    });
    const own = wrapSheetAsk({
      ...start,
      source: "own",
      own: { name: "Muster", src: "data:image/png;base64,AAAA", id: "photo" },
    }) as Record<string, unknown>;
    assert.equal(own.picture, "data:image/png;base64,AAAA");
    assert.equal(own.instead, "photo");
  });

  it("follows its own job, and shows a picture of the agent while it makes none", () => {
    const start = wrapSheetStart(artboard);
    const made = { file: "/chat/round.png" } as WrapMade;
    const job = "pictures-1";
    const asked = { ...start, job };
    const at = wrapHeard(asked, { job, stage: "bridge" });
    assert.equal(at.stage, "bridge");
    const other: WrapLook = { job: "pictures-2", made };
    assert.equal(wrapHeard(at, other), at);
    const done = wrapHeard(at, { job, made });
    assert.deepEqual([done.job, done.stage, done.made], [null, null, made]);
    const failed = wrapHeard(at, { job, why: "Refused." });
    assert.deepEqual([failed.job, failed.why], [null, "Refused."]);
    assert.equal(wrapHeard(start, other).made, made);
    assert.equal(wrapHeard(start, { job, stage: "draw" }), start);
  });

  it("turns the join to the front, or the motif where a handle parts the ends", () => {
    assert.deepEqual(
      [wrapFront({ handle: 0 }), wrapFront({ handle: 30 })],
      [0, 0.5],
    );
    assert.deepEqual(
      [wrapTurned(0.9, 0.25), wrapTurned(0.1, -0.25)].map(
        (each) => Math.round(each * 100) / 100,
      ),
      [0.15, 0.85],
    );
    const join = {
      visible: false,
      tone: 0.4,
      line: 0.5,
      by: "here",
      shown: 1,
    } as const;
    assert.equal(
      joinText(join, 0, textOf("en")),
      textOf("en")("wrap.said.here"),
    );
  });
});

describe("the cup with the picture round it", () => {
  const [width, height] = [120, 120];
  const mug: CupShape = { top: 80, bottom: 80, length: 90, handle: 0 };
  /** The left half of the picture red, the right half blue. */
  const halves = drawn(80, 20, (x) => (x < 40 ? [220, 0, 0] : [0, 0, 220]));
  const at = (rgba: Uint8ClampedArray, x: number, y: number) => [
    ...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
  ];
  const redder = ([r = 0, , b = 0]: number[]) => r > b;

  it("shows the join in front, the right end of the picture left of it and the left end right of it", () => {
    const look = cupLook(mug, width, height, 12);
    const rgba = paintedCup(look, halves, 0);
    const y = 65;
    assert.equal(redder(at(rgba, 50, y)), false, "blue left of the join");
    assert.equal(redder(at(rgba, 70, y)), true, "red right of it");
    // Turned by half, the middle of the picture lies in front.
    const turned = paintedCup(look, halves, 0.5);
    assert.equal(redder(at(turned, 50, y)), true);
    assert.equal(redder(at(turned, 70, y)), false);
    // Nothing beside the cup, and the bare cup without a picture.
    assert.deepEqual(at(rgba, 1, 1), [0, 0, 0, 0]);
    const [r = 0, g = 0, b = 0, a] = at(paintedCup(look, null, 0), 60, y);
    assert.equal(a, 255);
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 6);
  });

  it("shows the rim, the inside and, from above, the bottom of the cup, and the bare cup where the picture is clear", () => {
    const low: CupShape = { ...mug, top: 100, bottom: 100, length: 20 };
    const look = cupLook(low, width, height, 50);
    const kinds = new Set(look.kinds);
    assert.deepEqual([...kinds].sort(), [0, 1, 2]);
    const clear = drawn(40, 10, () => [0, 0, 0, 0]);
    const bare = paintedCup(look, null, 0);
    assert.deepEqual(paintedCup(look, clear, 0), bare);
    // From below, the rim hides the inside.
    const below = cupLook(mug, width, height, -10);
    assert.equal(new Set(below.kinds).has(2), false);
  });

  it("follows a cup that tapers, and leaves its handle free of the picture", () => {
    const shape: CupShape = { top: 90, bottom: 60, length: 90, handle: 60 };
    const look = cupLook(shape, width, height, 12);
    const wide = (y: number) => {
      let count = 0;
      for (let x = 0; x < width; x += 1) {
        count += look.kinds[y * width + x] === 1 ? 1 : 0;
      }
      return count;
    };
    assert.ok(wide(50) > wide(95), "narrower towards its bottom");
    // The handle in front: neither end of the picture lies there.
    const front = paintedCup(look, halves, 0);
    const [r = 0, g = 0, b = 0] = at(front, 60, 65);
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 8, `${[r, g, b]}`);
    // From the side, it stands off the cup, where a straight one has nothing.
    const side = paintedCup(look, halves, 0.25);
    const off = (rgba: Uint8ClampedArray) => {
      let count = 0;
      for (let place = 0; place < look.kinds.length; place += 1) {
        count += look.kinds[place] === 0 && rgba[place * 4 + 3] === 255 ? 1 : 0;
      }
      return count;
    };
    assert.ok(off(side) > 40);
    // On the far side, the cup hides it.
    assert.equal(off(paintedCup(look, halves, 0.5)), 0);
  });
});
