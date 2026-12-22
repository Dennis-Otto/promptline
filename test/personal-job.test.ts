import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont, mainFontBytes } from "../src/main/font.ts";
import { parsedFont } from "../src/main/nesting.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import type { NestProgress } from "../src/shared/document/nest-job.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  jobFonts,
  type PersonalJob,
  type PersonalResult,
  personalJob,
  personalTeller,
} from "../src/shared/document/personal-job.ts";
import {
  type CopyProgress,
  personalRequest,
} from "../src/shared/document/personalize.ts";
import { plateObjects } from "../src/shared/document/plates.ts";
import type { Point } from "../src/shared/document/region.ts";
import { singleLineFont } from "../src/shared/document/single-line.ts";
import {
  FONT_FAMILY,
  type OutlineFont,
  textOutline,
} from "../src/shared/document/text.ts";

const LINE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A tag of 40 × 15 mm with a name on it, grouped, in a font of a family. */
function tag(family = FONT_FAMILY, words = "Anna"): Document {
  const font = family === FONT_FAMILY ? mainFont() : singleLineFont(family);
  const d = textOutline(font as OutlineFont, words, 5);
  const name: TextObject = {
    id: "name",
    name: "Name",
    kind: "text",
    transform: [1, 0, 0, 1, 14, 14],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    text: words,
    fontFamily: family,
    fontSize: 5,
    group: "g",
    ...(d ? { d } : {}),
  };
  const frame: DrawObject = {
    id: "frame",
    name: "Frame",
    kind: "rect",
    transform: [1, 0, 0, 1, 10, 10],
    style: LINE,
    process: null,
    width: 40,
    height: 15,
    cornerRadius: 0,
    group: "g",
  };
  return applyAll(createDocument({ width: 300, height: 200 }), [
    { type: "add-group", group: { id: "g", name: "Muster" } },
    ...[frame, name].map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

/** A job of names for the tag, laid out as asked. */
function jobOf(
  document: Document,
  names: readonly string[],
  layout: PersonalJob["layout"],
  more: Partial<PersonalJob> = {},
): PersonalJob {
  return {
    personal: true,
    document,
    request: personalRequest(document, {
      design: ["name"],
      rows: names.map((name) => ({ Name: name })),
    }),
    layout,
    fonts: { [FONT_FAMILY]: mainFontBytes() },
    ...more,
  };
}

/** Runs a job to its end: what it told, and its result. */
function run(job: PersonalJob): {
  told: (CopyProgress | NestProgress)[];
  result: PersonalResult;
} {
  const steps = personalJob(job, parsedFont);
  const told: (CopyProgress | NestProgress)[] = [];
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return { told, result: next.value };
    }
    told.push(next.value);
  }
}

/** A rectangle of the bed from a corner. */
const piece = (
  x: number,
  y: number,
  width: number,
  height: number,
): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

describe("a series of names in the worker", () => {
  it("reads each font of a job once, from Promptline, the job or the document", () => {
    let parsed = 0;
    const parse = (_family: string, bytes: Uint8Array) => {
      parsed += 1;
      assert.ok(bytes.byteLength > 0);
      return mainFont();
    };
    const kept = applyAll(tag(), [
      {
        type: "set-font",
        family: "Kept",
        font: {
          family: "Kept",
          src: `data:font/woff;base64,${Buffer.from(mainFontBytes()).toString("base64")}`,
        },
      },
    ]).document;
    const fonts = jobFonts(
      { document: kept, fonts: { [FONT_FAMILY]: new Uint8Array([1, 2, 3]) } },
      parse,
    );
    assert.equal(fonts("Hershey Sans"), singleLineFont("Hershey Sans"));
    assert.equal(fonts(FONT_FAMILY), mainFont());
    assert.equal(fonts(FONT_FAMILY), mainFont());
    assert.equal(fonts("Kept"), mainFont());
    assert.equal(fonts("Gone"), null);
    assert.equal(fonts("Gone"), null);
    assert.equal(parsed, 2);
  });

  it("makes the copies, tells each, and lays them in rows as one step", () => {
    const document = tag();
    const { told, result } = run(
      jobOf(document, ["Anna", "Ben", "Maximiliane-Sophie"], "rows"),
    );
    assert.deepEqual(
      told.map((each) => ("made" in each ? each.made : "way")),
      [1, 2, 3],
    );
    assert.equal(result.label, "Make a series of 3 names");
    assert.deepEqual(
      result.copies.map((copy) => copy.name),
      ["Anna", "Ben", "Maximiliane-Sophie"],
    );
    assert.equal(result.copies[0]?.group, "g");
    assert.equal(result.left, 0);
    assert.equal(result.plates, 1);
    assert.ok((result.lines[2]?.scale ?? 1) < 1);
    const after = applyAll(document, result.operations).document;
    const frames = Object.values(after.objects).filter(
      (object) => object.kind === "rect",
    );
    assert.equal(frames.length, 3);
    // In rows, apart from each other.
    const xs = new Set(frames.map((frame) => Math.round(frame.transform[4])));
    const ys = new Set(frames.map((frame) => Math.round(frame.transform[5])));
    assert.ok(xs.size > 1 || ys.size > 1);
  });

  it("nests the copies onto the plates, telling each way after the copies", () => {
    const document = tag();
    const { told, result } = run(
      jobOf(document, ["Anna", "Ben", "Carla", "Dieter"], "nest", {
        budget: 200,
        limit: 1,
        turn: false,
        gap: 2,
        margin: 2,
      }),
    );
    const firstWay = told.findIndex((each) => !("made" in each));
    assert.ok(firstWay >= 4, `${firstWay}`);
    assert.ok(told.slice(0, 4).every((each) => "made" in each));
    assert.equal(result.left, 0);
    assert.equal(result.plates, 1);
    const after = applyAll(document, result.operations).document;
    assert.deepEqual(
      Object.values(after.groups ?? {}).map((group) => group.name),
      ["Anna", "Ben", "Carla", "Dieter"],
    );
  });

  it("leaves the design on a plate of two sides, onto which its back is drawn, and lays its copies", () => {
    const document = applyAll(tag(), [
      {
        type: "set-plates",
        plates: 2,
        backs: [{ plate: 1, flip: "sideways", align: "jig" }],
      },
    ]).document;
    const { result } = run(jobOf(document, ["Ben", "Cleo"], "nest"));
    const after = applyAll(document, result.operations).document;
    assert.deepEqual([result.plates, result.left], [3, 0]);
    assert.deepEqual(plateObjects(after, 0).sort(), ["frame", "name"]);
    assert.equal(plateObjects(after, 2).length, 2);
    // A list of one name has no copy to lay.
    const one = run(jobOf(document, ["Ben"], "nest")).result;
    assert.deepEqual([one.plates, one.left, one.copies.length], [2, 0, 1]);
  });

  it("lays each name onto a piece on the bed, and names those left over", () => {
    const document = applyAll(tag(), [
      {
        type: "set-bed",
        bed: {
          shown: false,
          kept: false,
          zone: [piece(100, 100, 80, 40), piece(200, 105, 80, 40)],
        },
      },
    ]).document;
    const { told, result } = run(
      jobOf(document, ["Anna", "Ben", "Carla"], "pieces"),
    );
    assert.equal(told.length, 2);
    assert.deepEqual(result.unplaced, ["Carla"]);
    assert.equal(result.left, 1);
    assert.equal(result.empty, 0);
    assert.equal(result.smaller, 0);
    assert.equal(result.label, "Make a series of 2 names");
    const after = applyAll(document, result.operations).document;
    assert.deepEqual(
      Object.values(after.groups ?? {}).map((group) => group.name),
      ["Anna", "Ben"],
    );
  });

  it("leaves copies that draw nothing where they are", () => {
    // A single-line font that lacks each letter draws nothing, which no layout takes.
    const document = applyAll(tag("Hershey Sans", "ŐŐ"), [
      { type: "remove-object", id: "frame" },
    ]).document;
    const rows = run(jobOf(document, ["ŐŐ", "ŰŰ"], "rows")).result;
    assert.equal(rows.left, 0);
    assert.equal(rows.copies.length, 2);
    const nested = run(
      jobOf(document, ["ŐŐ", "ŰŰ"], "nest", { budget: 50 }),
    ).result;
    assert.equal(nested.left, 2);
    assert.equal(nested.plates, 1);
  });

  it("tells the copies together, at most once in a while, and the last at once", () => {
    let time = 0;
    const copies: CopyProgress[] = [];
    const ways: NestProgress[] = [];
    const tell = personalTeller(
      {
        copies: (each) => copies.push(each),
        nest: (each) => ways.push(each),
      },
      100,
      () => time,
    );
    const copy = (made: number, id: Id): CopyProgress => ({
      made,
      of: 4,
      operations: [{ type: "remove-object", id }],
    });
    const way: NestProgress = {
      plate: 0,
      tried: 1,
      planned: 2,
      best: 0.5,
      operations: [],
    };
    // A way before any copy tells only the way.
    tell(way);
    assert.equal(copies.length, 0);
    time = 200;
    tell(copy(1, "a"));
    time = 250;
    tell(copy(2, "b"));
    tell(copy(3, "c"));
    assert.deepEqual(
      copies.map((each) => [each.made, each.operations.length]),
      [[1, 1]],
    );
    // A way tells the copies that wait first.
    time = 260;
    tell(way);
    assert.deepEqual(
      copies.map((each) => [each.made, each.operations.length]),
      [
        [1, 1],
        [3, 2],
      ],
    );
    assert.equal(ways.length, 2);
    time = 270;
    tell(copy(4, "d"));
    assert.deepEqual(copies.at(-1)?.made, 4);
    time = 300;
    tell(way);
    assert.equal(ways.length, 2);
    time = 400;
    tell(way);
    assert.equal(ways.length, 3);
    assert.equal(copies.length, 3);
  });
});
