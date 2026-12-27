import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_MODULES,
  type Laser,
  type LaserModule,
  MATERIALS,
  type Material,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type Process,
} from "../src/shared/document/model.ts";
import type { WorkValues } from "../src/shared/orders/job-values.ts";
import {
  drawingEdit,
  keepingOf,
  keepsAlready,
  withKept,
} from "../src/shared/results/keep.ts";
import { answersFrom, worksToTell } from "../src/shared/results/page.ts";
import {
  allProven,
  MAX_RESULT_PHOTO,
  MAX_RESULTS,
  provenOf,
  type Result,
  resultFrom,
  resultsLike,
  tooOld,
  type Verdict,
  workKind,
} from "../src/shared/results/result.ts";
import {
  type Suggestion,
  strengthOf,
  suggestionFor,
} from "../src/shared/results/suggest.ts";
import { toldWork } from "../src/shared/results/tried.ts";
import {
  changeText,
  keepingText,
  resultText,
  verdictText,
  whyText,
} from "../src/shared/results/words.ts";

const PLYWOOD = MATERIALS.find(({ id }) => id === "plywood-3") as Material;
const PHOTO = "data:image/jpeg;base64,AA==";

const work = (
  process: Process,
  laser: Laser,
  module: LaserModule = "55@co2",
): WorkValues => ({ layer: "Outline", process, module, laser });
const cut = (power: number, speed: number, passes = 1) =>
  work("cut", { power, speed, passes });

let made = 0;
/** A result on plywood, each later than the one before. */
function result(
  of: WorkValues,
  verdict: Verdict,
  more: Partial<Result> = {},
): Result {
  made += 1;
  return {
    id: `r-${made}`,
    name: "Plywood",
    material: { id: "plywood-3", name: "Plywood" },
    device: "X1",
    work: of,
    verdict,
    at: new Date(Date.UTC(2026, 10, 1) + made * 60_000).toISOString(),
    note: "",
    ...more,
  };
}

/** What comes after a job on plywood that came out so. */
const after = (
  of: WorkValues,
  verdict: Verdict,
  before: readonly Result[] = [],
  more: Partial<Result> = {},
) => suggestionFor(result(of, verdict, more), before);

describe("a result", () => {
  it("is read leniently, but keeps nothing that isn't one", () => {
    const full = {
      id: "r-1",
      name: "x",
      material: { id: "plywood-3", name: " Plywood  3 mm " },
      device: "X1",
      work: cut(60, 12),
      verdict: "weak",
      at: "2026-12-01T10:00:00Z",
      note: " Corner ",
      photo: PHOTO,
      run: "run-1",
      kept: { laser: { power: 69, speed: 12, passes: 1 }, preset: "Fast" },
      other: true,
    };
    const read = resultFrom(full);
    assert.deepEqual(read, {
      id: "r-1",
      name: "Plywood 3 mm",
      material: { id: "plywood-3", name: "Plywood 3 mm" },
      device: "X1",
      work: cut(60, 12),
      verdict: "weak",
      at: "2026-12-01T10:00:00.000Z",
      note: "Corner",
      photo: PHOTO,
      run: "run-1",
      kept: { laser: { power: 69, speed: 12, passes: 1 }, preset: "Fast" },
    });
    assert.deepEqual(resultFrom(JSON.parse(JSON.stringify(read))), read);
    // What of it is wrong goes, the rest stays.
    const lean = resultFrom({
      ...full,
      material: { id: "plywood-3" },
      photo: `${PHOTO.slice(0, -4)}${"A".repeat(MAX_RESULT_PHOTO)}`,
      run: "../up",
      kept: { laser: { power: 69, speed: 12, passes: 1 }, preset: "" },
    });
    assert.deepEqual(
      [lean?.name, lean?.photo, lean?.run, lean?.kept],
      [
        "plywood-3",
        undefined,
        undefined,
        { laser: { power: 69, speed: 12, passes: 1 } },
      ],
    );
    assert.equal(resultFrom({ ...full, kept: { laser: {} } })?.kept, undefined);
    assert.equal(resultFrom({ ...full, kept: null })?.kept, undefined);
    assert.equal(resultFrom({ ...full, photo: "http://x" })?.photo, undefined);
    for (const wrong of [
      null,
      {},
      { ...full, id: "../r" },
      { ...full, material: undefined },
      { ...full, material: { id: "../x", name: "x" } },
      { ...full, work: null },
      { ...full, work: { layer: "", process: "none" } },
      { ...full, verdict: "fine" },
      { ...full, at: "someday" },
      { ...full, at: 5 },
    ]) {
      assert.equal(resultFrom(wrong), null, JSON.stringify(wrong));
    }
  });

  it("is compared with those of the same work alone, and makes room for new ones", () => {
    const one = result(cut(60, 12), "weak");
    const other = result(cut(60, 12), "weak", {
      material: { id: "mdf-3", name: "MDF" },
    });
    const blue = result(
      work("cut", { power: 60, speed: 12, passes: 1 }, "20@blue"),
      "weak",
    );
    const late = result(cut(70, 12), "good");
    assert.deepEqual(resultsLike([one, other, blue, late], one), [late, one]);
    // Another blade of the C1 cuts another way.
    const blade = (tool: "fine-cut" | "knife") =>
      result({ layer: "", process: "cut", c1: { tool } }, "weak", {
        device: "C1",
      });
    const fine = blade("fine-cut");
    assert.deepEqual(resultsLike([fine, blade("knife")], fine), [fine]);
    // A print goes by its inks.
    const print = (inks: WorkValues["inks"]) =>
      result(
        { layer: "", process: "engrave-raster", ...(inks ? { inks } : {}) },
        "good",
        { device: "O1" },
      );
    const colour = print(["color"]);
    assert.deepEqual(resultsLike([colour, print(undefined)], colour), [colour]);
    const many = Array.from({ length: MAX_RESULTS + 1 }, () =>
      result(cut(60, 12), "weak"),
    );
    assert.deepEqual(tooOld(many, one), [many[1]?.id, many[0]?.id]);
    assert.deepEqual(tooOld([one], one), []);
  });

  it("proves values until somebody finds them wrong", () => {
    const good = [result(cut(69, 12), "good"), result(cut(69, 12), "good")];
    const proven = provenOf(good, good[0] as Result);
    assert.deepEqual([proven?.result.id, proven?.times], [good[1]?.id, 2]);
    const wrong = [...good, result(cut(69, 12), "strong")];
    assert.equal(provenOf(wrong, good[0] as Result), null);
    // An older word on other values holds then.
    const older = result(cut(60, 12), "good");
    const engraved = result(
      work("engrave-vector", { power: 20, speed: 300, passes: 1 }),
      "good",
    );
    assert.deepEqual(
      allProven([...wrong, older, engraved]).map((each) => each.result.id),
      [engraved.id, older.id],
    );
    assert.deepEqual(allProven(wrong), []);
  });

  it("is told by what the job does", () => {
    const kind = (process: Process, more: object = {}, device = "X1") =>
      workKind({ process, ...more } as WorkValues, device, "");
    assert.equal(kind("cut"), "cut");
    assert.equal(kind("score"), "score");
    assert.equal(kind("engrave-raster"), "engrave");
    assert.equal(kind("engrave-raster", {}, "O1"), "print");
    assert.equal(kind("cut", { c1: { tool: "fine-cut" } }, "C1"), "knife");
    assert.equal(kind("score", { c1: { tool: "pen-line" } }, "C1"), "line");
    assert.equal(
      workKind({ process: "engrave-vector" }, "X1", "Schiefer 5 mm"),
      "mark",
    );
    const told = (process: Process, more: object = {}, device = "X1") =>
      toldWork({ layer: "", process, ...more } as WorkValues, device);
    assert.deepEqual(
      [
        told("cut"),
        told("score"),
        told("engrave-vector"),
        told("cut", { c1: { tool: "fine-cut" } }, "C1"),
        told("score", { c1: { tool: "pen-line" } }, "C1"),
        told("engrave-raster", {}, "O1"),
      ],
      ["cut", "score", "engrave", "cut", "score", "print"],
    );
  });
});

describe("what to try next", () => {
  const laser = (suggestion: Suggestion | null) => {
    const { power, speed, passes, dot } = suggestion?.laser ?? ({} as Laser);
    return [power, speed, passes, ...(dot === undefined ? [] : [dot])];
  };

  it("is nothing after a job that was good", () => {
    assert.equal(after(cut(60, 12), "good"), null);
  });

  it("is more power before less speed where it was too weak", () => {
    const more = after(cut(60, 12), "weak");
    assert.deepEqual([more?.change, laser(more)], ["more-power", [69, 12, 1]]);
    // An engraving takes the smaller step.
    const darker = after(
      work("engrave-vector", { power: 20, speed: 300, passes: 1 }),
      "weak",
    );
    assert.deepEqual(laser(darker), [22, 300, 1]);
    const slower = after(cut(100, 20), "weak");
    assert.deepEqual(
      [slower?.change, laser(slower)],
      ["slower", [100, 17.5, 1]],
    );
    // So close to all of the power, only the speed has a step left.
    assert.equal(after(cut(98, 20), "weak")?.change, "slower");
  });

  it("is another pass before a very slow cut, but not without end", () => {
    const pass = after(cut(100, 5.5), "weak", [], {
      material: { id: "mine-1", name: "Oak" },
    });
    assert.equal(pass?.change, "one-more-pass");
    assert.deepEqual(laser(pass), [100, 9.6, 2]);
    assert.ok(
      strengthOf(pass?.laser as Laser, false) >
        strengthOf(cut(100, 5.5).laser as Laser, false),
    );
    assert.deepEqual(
      after(cut(100, 5.5, 4), "weak", [], {
        material: { id: "mine-1", name: "Oak" },
      }),
      { stuck: "limit", test: true },
    );
    // Engraved lines get slow without a second pass.
    assert.equal(
      after(work("score", { power: 100, speed: 5.5, passes: 1 }), "weak", [], {
        material: { id: "mine-1", name: "Oak" },
      })?.change,
      "slower",
    );
  });

  it("is faster before less power where it was too strong", () => {
    const faster = after(cut(60, 12), "strong");
    assert.deepEqual([faster?.change, laser(faster)], ["faster", [60, 13, 1]]);
    // Rounded as one would type it.
    const mine = { material: { id: "mine-1", name: "Oak" } };
    for (const [from, to] of [
      [300, 330],
      [150, 165],
      [50, 55],
      [9, 9.9],
    ] as const) {
      assert.equal(after(cut(60, from), "strong", [], mine)?.laser?.speed, to);
    }
    const less = after(
      work("engrave-vector", { power: 20, speed: 1000, passes: 1 }),
      "strong",
      [],
      { material: { id: "mine-1", name: "Oak" } },
    );
    assert.deepEqual(
      [less?.change, laser(less)],
      ["less-power", [18, 1000, 1]],
    );
    assert.equal(
      after(
        work("engrave-vector", { power: 1, speed: 1000, passes: 1 }),
        "strong",
        [],
        { material: { id: "mine-1", name: "Oak" } },
      )?.stuck,
      "limit",
    );
  });

  it("goes by the dots of a picture where the module does", () => {
    const picture = (power: number, dot: number) =>
      work(
        "engrave-raster",
        { power, speed: 100, passes: 1, dot, dpi: 254 },
        "20@blue",
      );
    const mine = { material: { id: "mine-1", name: "Oak" } };
    assert.deepEqual(
      laser(after(picture(50, 200), "weak", [], mine)),
      [55, 100, 1, 200],
    );
    const longer = after(picture(100, 200), "weak", [], mine);
    assert.deepEqual(
      [longer?.change, laser(longer)],
      ["longer-dots", [100, 100, 1, 220]],
    );
    assert.equal(after(picture(100, 3000), "weak", [], mine)?.stuck, "limit");
    const shorter = after(picture(50, 200), "strong", [], mine);
    assert.deepEqual(
      [shorter?.change, laser(shorter)],
      ["shorter-dots", [50, 100, 1, 182]],
    );
    assert.equal(
      after(picture(50, 40), "strong", [], mine)?.change,
      "less-power",
    );
    // The middle of two pictures.
    const middle = after(
      picture(50, 200),
      "weak",
      [result(picture(60, 300), "strong", mine)],
      mine,
    );
    assert.deepEqual(
      [middle?.change, laser(middle)],
      ["middle", [55, 100, 1, 250]],
    );
    // One without dots, as an older file may have it, has the time of one.
    assert.equal(
      after(
        work("engrave-raster", { power: 50, speed: 100, passes: 1 }, "20@blue"),
        "weak",
        [
          result(
            work(
              "engrave-raster",
              { power: 90, speed: 100, passes: 1 },
              "20@blue",
            ),
            "strong",
            mine,
          ),
        ],
        mine,
      )?.stuck,
      "near",
    );
  });

  it("is what is proven on the same material, where it lies that way", () => {
    const good = result(cut(80, 12), "good");
    const proven = after(cut(60, 12), "weak", [good]);
    assert.deepEqual([proven?.change, proven?.from?.at], ["proven", good.at]);
    assert.deepEqual(laser(proven), [80, 12, 1]);
    // A good one on the other side contradicts it.
    assert.deepEqual(after(cut(90, 12), "weak", [good]), {
      stuck: "contradict",
      test: true,
    });
    // And so does one that was too much before the good one.
    assert.equal(
      after(cut(60, 12), "weak", [good, result(cut(70, 12), "strong")])?.stuck,
      "contradict",
    );
    // Other lines per cm say nothing about these.
    const lines = (value: number) =>
      work("engrave-vector", {
        power: 20,
        speed: 300,
        passes: 1,
        lines: value,
      });
    assert.equal(
      after(lines(100), "weak", [
        result(
          {
            ...lines(200),
            laser: { ...(lines(200).laser as Laser), power: 30 },
          },
          "good",
        ),
      ])?.change,
      "more-power",
    );
  });

  it("is the middle where one was too weak and another too strong", () => {
    const strong = result(cut(80, 12), "strong");
    const middle = after(cut(60, 12), "weak", [strong]);
    assert.deepEqual([middle?.change, laser(middle)], ["middle", [70, 12, 1]]);
    // The nearest of each side counts, also one tried before.
    const nearer = after(cut(60, 12), "weak", [
      strong,
      result(cut(70, 12), "weak"),
    ]);
    assert.deepEqual(laser(nearer), [75, 12, 1]);
    // Another number of passes goes by the speed.
    const passes = after(cut(60, 12), "weak", [
      result(cut(60, 12, 2), "strong"),
    ]);
    assert.deepEqual([passes?.change, laser(passes)], ["middle", [60, 8.5, 1]]);
    assert.deepEqual(
      after(cut(60, 12), "weak", [result(cut(61, 12), "strong")]),
      { stuck: "near", test: true },
    );
    assert.equal(
      after(cut(60, 12), "weak", [result(cut(50, 12), "strong")])?.stuck,
      "contradict",
    );
  });

  it("goes on from the furthest tried, and offers a material test the third time", () => {
    const first = result(cut(60, 12), "weak");
    const second = result(cut(69, 12), "weak");
    const on = after(cut(60, 12), "weak", [first, second]);
    assert.deepEqual([laser(on), on?.test], [[79, 12, 1], true]);
    assert.equal(after(cut(69, 12), "weak", [first])?.test, false);
  });

  it("stays near what the material starts with", () => {
    assert.deepEqual(after(cut(100, 5.5), "weak"), {
      stuck: "far",
      test: true,
    });
  });

  it("is only words where no value helps, or none is known", () => {
    assert.deepEqual(
      after({ layer: "", process: "engrave-raster" }, "weak", [], {
        device: "O1",
      }),
      { stuck: "print", test: false },
    );
    assert.equal(
      after({ layer: "", process: "cut" }, "weak")?.stuck,
      "unknown",
    );
    assert.deepEqual(
      after(cut(60, 12), "weak", [], { device: "Other laser" }),
      { stuck: "unknown", test: false },
    );
    assert.deepEqual(
      after(cut(60, 12), "weak", [], {
        material: { id: "mine-1", name: "PVC" },
      }),
      { stuck: "unsafe", test: false },
    );
  });

  it("is a little more or less pressure for a tool of the C1", () => {
    const blade = (pressure?: number): WorkValues => ({
      layer: "",
      process: "cut",
      c1: { tool: "fine-cut", ...(pressure ? { pressure } : {}) },
    });
    const c1 = { device: "C1" };
    const more = after(blade(100), "weak", [], c1);
    assert.deepEqual(
      [more?.change, more?.c1?.pressure, more?.test],
      ["more-pressure", 110, false],
    );
    const less = after(blade(100), "strong", [], c1);
    assert.deepEqual([less?.change, less?.c1?.pressure], ["less-pressure", 91]);
    assert.equal(after(blade(), "weak", [], c1)?.stuck, "limit");
    assert.equal(
      after(
        {
          layer: "",
          process: "engrave-raster",
          c1: { tool: "print" },
        } as never,
        "weak",
        [],
        c1,
      )?.stuck,
      "print",
    );
  });
});

describe("what keeps the values of a result", () => {
  it("is the material, as its standard values or in the preset that ran", () => {
    const standard = PLYWOOD.laser.cut as Laser;
    const keeping = keepingOf(PLYWOOD, work("cut", standard), "X1");
    assert.deepEqual(keeping, {
      process: "cut",
      module: "55@co2",
      preset: null,
      before: standard,
    });
    assert.ok(keeping);
    const next = { ...standard, power: 50 };
    assert.deepEqual(withKept(PLYWOOD, keeping, next).laser.cut, next);
    // The values of another module are kept beside them.
    const uv = keepingOf(PLYWOOD, work("score", next, "5@uv"), "X1");
    assert.ok(uv);
    assert.deepEqual(
      withKept(PLYWOOD, uv, next).modules?.["5@uv"]?.score,
      next,
    );
    const own: Material = {
      ...PLYWOOD,
      presets: {
        cut: [{ id: "fast", name: "Fast", laser: next, kerf: 0.1 }],
      },
    };
    const preset = keepingOf(own, work("cut", next), "X1");
    assert.equal(preset?.preset, "Fast");
    assert.ok(preset);
    const kept = withKept(own, preset, { ...next, power: 55 });
    assert.deepEqual(
      [kept.presets?.cut?.[0]?.laser.power, kept.presets?.cut?.[0]?.kerf],
      [55, 0.1],
    );
    assert.deepEqual(kept.laser.cut, standard);
    assert.equal(keepingOf(PLYWOOD, work("cut", next), "O1"), null);
    assert.equal(keepsAlready(own, work("cut", next), "X1"), true);
    assert.equal(keepsAlready(PLYWOOD, work("cut", next), "X1"), false);
    assert.equal(keepsAlready(PLYWOOD, work("cut", next), "C1"), false);
    // A process that the material has no values for yet.
    const bare = MATERIALS.find(({ id }) => id === "slate") as Material;
    assert.equal(keepingOf(bare, work("cut", next), "X1")?.before, undefined);
  });

  it("is the drawing, on the layers that have the values that ran", () => {
    const base = createDocument({ width: 200, height: 100, machine: "x1" });
    const [layer] = base.layers;
    assert.ok(layer);
    const ran = { power: 60, speed: 12, passes: 1 };
    const document: Document = {
      ...base,
      layers: [
        { ...layer, id: "a", name: "A", process: "cut", laser: ran },
        {
          ...layer,
          id: "b",
          name: "B",
          process: "cut",
          laser: { ...ran, power: 40 },
        },
        { ...layer, id: "c", name: "C", process: "score", laser: ran },
        { ...layer, id: "d", name: "D", process: "cut" },
        {
          ...layer,
          id: "e",
          name: "E",
          process: "cut",
          laser: ran,
          module: "20@blue",
        },
      ],
    };
    const change = {
      result: {
        work: work("cut", ran),
        device: "X1",
        material: { id: "plywood-3", name: "Plywood" },
      },
      next: { laser: { ...ran, power: 69 } },
    };
    assert.deepEqual(drawingEdit(document, [change], DEFAULT_MODULES), {
      label: "Set the values that suit A better",
      operations: [
        {
          type: "update-layer",
          id: "a",
          patch: { laser: { ...ran, power: 69 } },
        },
      ],
    });
    // A drawing of another material keeps its values.
    const other = {
      ...document,
      material: { id: "mdf-3", name: "MDF" },
    } as Document;
    assert.equal(drawingEdit(other, [change], DEFAULT_MODULES), null);
    assert.equal(drawingEdit(document, [], DEFAULT_MODULES), null);
    // The blade of the C1, also with the pressure that xTool Studio gives it.
    const blade: Document = {
      ...document,
      layers: [
        {
          ...layer,
          id: "a",
          name: "A",
          process: "cut",
          c1: { tool: "fine-cut", pressure: 100, speed: 60 },
        },
        {
          ...layer,
          id: "b",
          name: "B",
          process: "cut",
          c1: { tool: "fine-cut" },
        },
        { ...layer, id: "c", name: "C", process: "none" },
      ],
    };
    const edit = drawingEdit(
      blade,
      [
        {
          result: {
            ...change.result,
            device: "C1",
            work: {
              layer: "A",
              process: "cut",
              c1: { tool: "fine-cut", pressure: 100 },
            },
          },
          next: { c1: { tool: "fine-cut", pressure: 110 } },
        },
      ],
      DEFAULT_MODULES,
    );
    assert.deepEqual(edit?.operations, [
      {
        type: "update-layer",
        id: "a",
        patch: { c1: { tool: "fine-cut", pressure: 110, speed: 60 } },
      },
    ]);
  });
});

describe("what the page says of a job", () => {
  it("is checked before anything is kept", () => {
    const answers = [
      { work: cut(60, 12), verdict: "weak", next: true },
      { work: cut(60, 12), verdict: "good" },
      { work: cut(60, 12), verdict: "so-so", next: true },
      { work: null, verdict: "good" },
      null,
    ];
    assert.deepEqual(
      answersFrom({
        material: { id: "plywood-3", name: "Plywood" },
        device: "X1",
        note: " Corner ",
        photo: PHOTO,
        run: "run-1",
        answers,
      }),
      {
        material: { id: "plywood-3", name: "Plywood" },
        device: "X1",
        note: "Corner",
        photo: PHOTO,
        run: "run-1",
        answers: [
          { work: cut(60, 12), verdict: "weak", next: true },
          { work: cut(60, 12), verdict: "good", next: false },
        ],
      },
    );
    assert.deepEqual(
      answersFrom({ material: { id: "plywood-3" }, answers })?.note,
      "",
    );
    assert.equal(answersFrom(null), null);
    assert.equal(answersFrom({ answers }), null);
    assert.equal(
      answersFrom({ material: { id: "plywood-3" }, answers: "all" }),
      null,
    );
  });

  it("asks about the same work of several layers once", () => {
    const works = worksToTell([
      cut(60, 12),
      { ...cut(60, 12), layer: "Holes" },
      cut(70, 12),
      { layer: "Guide", process: "none" },
    ]);
    assert.deepEqual(
      works.map(({ layer, laser }) => [layer, laser?.power]),
      [
        ["Outline, Holes", 60],
        ["Outline", 70],
      ],
    );
  });
});

describe("the words of a result", () => {
  it("say what came out and why the next step is what it is", () => {
    const of = cut(60, 12);
    assert.equal(verdictText(of, "X1", "Plywood", "weak", "de"), "Nicht durch");
    assert.equal(verdictText(of, "X1", "Plywood", "good", "en"), "Good");
    assert.equal(resultText(result(of, "strong"), "en"), "Cut: Burnt edges");
    const good = result(cut(80, 12), "good");
    assert.match(
      whyText(after(of, "weak", [good]) as Suggestion, of, "weak", "en"),
      /good on 1 Nov 2026/,
    );
    const third = [result(of, "weak"), result(of, "weak")];
    assert.match(
      whyText(after(of, "weak", third) as Suggestion, of, "weak", "de"),
      /^Mehr Leistung .* dritte Mal/,
    );
    assert.match(
      whyText(after(of, "weak", [good]) as Suggestion, of, "weak", "de"),
      /am 1\. Nov\. 2026 gut/,
    );
    const print = { stuck: "print", test: false } as const;
    assert.notEqual(
      whyText(print, of, "weak", "en"),
      whyText(print, of, "strong", "en"),
    );
    const limit = { stuck: "limit", test: true } as const;
    assert.match(whyText(limit, of, "weak", "en"), /material test/);
    const blade: WorkValues = {
      layer: "",
      process: "cut",
      c1: { tool: "fine-cut", pressure: 100 },
    };
    assert.match(whyText(limit, blade, "weak", "en"), /blade sharp/);
    const more = after(blade, "weak", [], { device: "C1" }) as Suggestion;
    assert.match(
      whyText(more, blade, "weak", "en"),
      /little more pressure\. .*layer/,
    );
    assert.match(changeText(more, blade, "en")?.values ?? "", /110/);
    assert.deepEqual(changeText(after(of, "weak") as Suggestion, of, "en"), {
      values: "69 %, 12 mm/s, 1×",
      before: "60 %, 12 mm/s, 1×",
    });
    // An older file may not say the module.
    const { module: _, ...bare } = of;
    assert.equal(
      changeText({ laser: of.laser as Laser, test: false }, bare, "en")?.values,
      "60 %, 12 mm/s, 1×",
    );
    assert.equal(changeText(limit, of, "en"), null);
    const place = { process: "cut", module: "55@co2" } as const;
    assert.match(
      keepingText({ ...place, preset: null }, "Oak", "en"),
      /standard values of Oak/,
    );
    assert.match(
      keepingText({ ...place, preset: "Fast" }, "Oak", "de"),
      /Preset „Fast“ von Oak/,
    );
  });
});
