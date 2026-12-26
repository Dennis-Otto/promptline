import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { textOf } from "../src/shared/i18n.ts";
import { SHAPE_PIXELS } from "../src/shared/picture-styles.ts";
import type { Pixels } from "../src/shared/png.ts";
import { resized } from "../src/shared/region-edit.ts";
import {
  MOST_PIXELS,
  wrapBridge,
  wrapBridged,
  wrapFinished,
  wrapHere,
} from "../src/shared/wrap/finish.ts";
import { joinText } from "../src/shared/wrap/look.ts";
import {
  bridgeCanvas,
  cupPicture,
  type Ring,
  ringHere,
} from "../src/shared/wrap/make.ts";
import { columnsOf } from "../src/shared/wrap/pixels.ts";
import {
  bridgePlan,
  bridges,
  bridgeWords,
  LEAST_BRIDGE,
  wayRound,
  wrapRatio,
  wrapShape,
  wrapWords,
} from "../src/shared/wrap/plan.ts";
import { seamAt } from "../src/shared/wrap/seam.ts";
import { drawn, hills } from "./wrap-pixels.ts";

describe("what a picture round a cup is asked for", () => {
  it("follows how round the cup is at its widest end and how high the print is", () => {
    const cup = { top: 80, bottom: 60, handle: 30 };
    assert.ok(Math.abs(wayRound(cup) - 251.327) < 0.001);
    assert.ok(Math.abs(wrapRatio(cup, 100) - 2.513) < 0.001);
    assert.ok(
      Math.abs(wrapRatio({ ...cup, top: 50 }, 100) - (Math.PI * 60) / 100) <
        1e-9,
    );
  });

  it("asks for the shape that the way round takes the most of", () => {
    assert.deepEqual([0.9, 1.2, 2.6].map(wrapShape), [
      "portrait",
      "square",
      "landscape",
    ]);
    assert.deepEqual([bridges(0.3), bridges(0.45)], [false, true]);
  });

  it("bridges what the picture lacks, in the shape that shows the most of its sides", () => {
    // A mug: the picture of 3:2 stays nearly whole, and the bridge makes up the rest.
    const mug = bridgePlan(1536, 1024, 2.6);
    assert.equal(mug.shape, "landscape");
    assert.equal(mug.canvas, 1536);
    assert.equal(mug.bridge + 2 * mug.side, 1536);
    // As wide a bridge as one picture makes, with what lies beside it.
    assert.equal(mug.side, 256);
    assert.equal(mug.kept, 1536);
    // A way round hardly wider than the picture: it gives up some of its sides.
    const tight = bridgePlan(1536, 1024, 1.6);
    assert.equal(tight.bridge, Math.round(1536 * LEAST_BRIDGE));
    assert.equal(tight.kept + tight.bridge, Math.round(1024 * 1.6));
    // A slim glass, in portrait, and a high picture whose bridge fits there.
    const glass = bridgePlan(1024, 1536, 0.9);
    assert.equal(glass.shape, "portrait");
    assert.equal(bridgePlan(1024, 1536, 1.1).shape, "portrait");
    assert.equal(bridgePlan(1024, 1536, 1.5).shape, "landscape");
  });

  it("says how the picture ends, and what of it is cut away", () => {
    const full = wrapWords(1, "full");
    assert.match(full, /endless panorama/);
    assert.match(full, /fills the whole picture/);
    assert.doesNotMatch(full, /cut away/);
    const flowing = wrapWords(0.8, "flowing");
    assert.match(flowing, /flowing, organic outline/);
    assert.match(flowing, /The top 10 % and the bottom 10 % are cut away/);
    assert.match(bridgeWords("a quiet lake"), /The scene: a quiet lake$/);
  });
});

describe("the ends of a picture joined here", () => {
  it("leaves a picture whose ends run on as it is", () => {
    const picture = hills(480, 180);
    const ring = ringHere(picture, 2.7);
    assert.equal(ring.by, "own");
    assert.equal(ring.pixels, picture);
    assert.equal(ring.middle, 240);
  });

  it("joins ends that don't meet, by a slant that nobody sees where the horizon is higher at one of them", () => {
    const picture = hills(480, 180, { slope: 0.02, light: 25 });
    assert.equal(seamAt(picture).visible, true);
    const ring = ringHere(picture, 2.7);
    assert.equal(ring.by, "here");
    assert.equal(ring.seam.visible, false, JSON.stringify(ring.seam));
    assert.ok(ring.pixels.width < 480 && ring.pixels.width > 340);
  });

  it("joins a picture that is wider than the way round from its middle", () => {
    // Its ends run on, but it is twice as wide as it should be.
    const ring = ringHere(hills(480, 180, { waves: 4 }), 1.3);
    assert.equal(ring.by, "here");
    assert.ok(ring.pixels.width <= Math.round((180 * 1.3) / 0.94));
  });
});

/** What a picture model makes of the canvas of a bridge that keeps what it should: the hills go on between the sides. */
function painted({ canvas }: { canvas: Pixels }, moved: number): Pixels {
  const picture = drawn(canvas.width, canvas.height, (x, y) => {
    const at =
      (Math.max(0, Math.min(canvas.height - 1, y - moved)) * canvas.width + x) *
      4;
    return [0, 1, 2].map((channel) => canvas.rgba[at + channel] as number);
  });
  return picture;
}

describe("a bridge between the ends of a picture", () => {
  const mug = 2.6;
  const picture = hills(480, 320, { slope: 0.05, light: 40, waves: 1.3 });

  it("shows the model both ends with a soft gap between them", () => {
    const { canvas, region, plan } = bridgeCanvas(picture, mug);
    assert.deepEqual(
      [canvas.width, canvas.height],
      [plan.canvas, picture.height],
    );
    // The right end of the picture on the left, its left end on the right.
    const kept = Math.floor((picture.width - plan.kept) / 2);
    const own = (x: number) => picture.rgba.slice(x * 4, x * 4 + 3);
    assert.deepEqual(
      canvas.rgba.slice(0, 3),
      own(kept + plan.kept - plan.side),
    );
    assert.deepEqual(
      canvas.rgba.slice((canvas.width - 1) * 4, (canvas.width - 1) * 4 + 3),
      own(kept + plan.side - 1),
    );
    assert.deepEqual(
      [region[0], region[plan.side], region[canvas.width - plan.side]],
      [0, 1, 0],
    );
    assert.ok(canvas.rgba.every((value, at) => at % 4 !== 3 || value === 255));
  });

  it("asks for it in the pixels of the shape", () => {
    const { edit, shape } = wrapBridge(picture, mug);
    const size = SHAPE_PIXELS[shape];
    assert.deepEqual(
      [edit.original.width, edit.original.height, edit.region.length],
      [size.width, size.height, size.width * size.height],
    );
    // The gap runs from the top to the bottom.
    const middle = Math.round(size.width / 2);
    assert.deepEqual(
      [edit.region[0], edit.region[middle], edit.region.at(-middle)],
      [0, 1, 1],
    );
  });

  it("lays in what the model made, also where it moved what it should keep", () => {
    const canvas = bridgeCanvas(picture, mug);
    for (const moved of [0, 3]) {
      const made = resized(painted(canvas, moved), 1536, 1024);
      const { ring, shown } = wrapBridged(picture, made, mug);
      assert.equal(ring.by, "model");
      assert.equal(ring.seam.visible, false, JSON.stringify(ring.seam));
      assert.equal(
        ring.pixels.width,
        canvas.plan.kept + canvas.plan.bridge,
        "the way round is the picture and the bridge",
      );
      assert.ok(shown > 0.95);
    }
  });

  it("takes the middle rows of a picture that is too narrow for them all", () => {
    const narrow = hills(120, 320, { waves: 1 });
    const { canvas } = bridgeCanvas(narrow, 2);
    assert.equal(canvas.height, 200);
  });
});

describe("the picture as the cup takes it", () => {
  /** A ring with one busy quarter, away from its middle, as an object at the back of a cup. */
  const ring: Ring = {
    pixels: drawn(200, 40, (x, y) =>
      x >= 180 || x < 30 ? [(x * 37 + y * 91) % 255, 0, 0] : [200, 200, 200],
    ),
    seam: { tone: 1, line: 1, visible: false },
    by: "here",
    middle: 100,
  };

  it("begins on the back where it is calmest", () => {
    const cup = cupPicture({ ...ring, middle: 110 }, 5, 0);
    assert.deepEqual([cup.width, cup.height], [200, 40]);
    // Opposite of 110 lies 10, in what is busy: it begins past it.
    const first = cup.rgba.slice(0, 3);
    assert.deepEqual([...first], [200, 200, 200]);
    assert.deepEqual(
      [...cup.rgba.slice(199 * 4, 199 * 4 + 3)],
      [200, 200, 200],
    );
  });

  it("keeps the rows that the way round is wide enough for, from its middle", () => {
    const tall = { ...ring, pixels: drawn(200, 100, (_x, y) => [y, 0, 0]) };
    const cup = cupPicture(tall, 4, 0);
    assert.deepEqual([cup.width, cup.height, cup.rgba[0]], [200, 50, 25]);
  });

  it("lies across from a handle, and ends on both its sides", () => {
    const wide = { ...ring, pixels: drawn(200, 40, (x) => [x, 0, 0]) };
    const cup = cupPicture(wide, 5, 90);
    assert.equal(cup.width, 150);
    assert.deepEqual([cup.rgba[0], cup.rgba[149 * 4]], [25, 174]);
  });

  it("makes its plain ground clear where asked, all the way round", () => {
    const flowing: Ring = {
      ...ring,
      pixels: drawn(200, 40, (x, y) =>
        y > 12 + 3 * Math.sin((2 * Math.PI * x) / 200) && y < 30
          ? [40, 90, 60]
          : [255, 255, 255],
      ),
    };
    const alpha = ({ rgba, width }: Pixels, x: number, y: number) =>
      rgba[(y * width + x) * 4 + 3];
    const cup = wrapFinished(flowing, 5, 0, true);
    assert.deepEqual(
      [alpha(cup, 0, 1), alpha(cup, 199, 38), alpha(cup, 0, 20)],
      [0, 0, 255],
    );
    assert.equal(alpha(wrapFinished(flowing, 5, 0, false), 0, 1), 255);
    // Without a plain ground, it stays.
    const full = { ...ring, pixels: hills(200, 40) };
    assert.equal(alpha(wrapFinished(full, 5, 0, true), 0, 1), 255);
  });
});

describe("a picture that comes from outside", () => {
  it("is made as small as a cup shows, and its clear parts are told", () => {
    const large = resized(hills(480, 120), MOST_PIXELS + 928, 1000);
    const { ring, clear } = wrapHere(large, 4);
    assert.ok(ring.pixels.width <= MOST_PIXELS);
    assert.equal(clear, false);
    const ragged = hills(240, 90);
    ragged.rgba.fill(0, 0, 240 * 4);
    assert.equal(wrapHere(ragged, 2.6).clear, true);
    // The picture model sees white where it is clear.
    const { edit } = wrapBridge(ragged, 2.6);
    assert.deepEqual([...edit.original.rgba.slice(0, 4)], [255, 255, 255, 255]);
  });
});

describe("what is said of the join", () => {
  const text = textOf("en");
  const report = { tone: 0.5, line: 0.5, visible: false, shown: 1 };

  it("is honest", () => {
    assert.match(
      joinText({ ...report, by: "here" }, 0, text),
      /here on the computer: nobody sees/,
    );
    assert.match(
      joinText({ ...report, by: "model" }, 0, text),
      /painted by the picture model/,
    );
    assert.match(
      joinText({ ...report, by: "own" }, 0, text),
      /run on into each other/,
    );
    const seen = joinText(
      { ...report, by: "here", visible: true, shown: 0.6 },
      0,
      text,
    );
    assert.match(seen, /can still be seen/);
    assert.match(seen, /60 % of its height is left/);
    assert.match(
      joinText({ ...report, by: "here", visible: true }, 40, text),
      /from one side of the handle to the other/,
    );
  });
});

it("rolls to the same ring wherever it begins", () => {
  const picture = hills(200, 60);
  assert.deepEqual(columnsOf(columnsOf(picture, 70, 200), -70, 200), picture);
});
