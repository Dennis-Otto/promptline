import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { materialResultsHtml } from "../src/renderer/material-results.ts";
import { askedHtml } from "../src/renderer/orders-sheet.ts";
import {
  adviceHtml,
  askedAnswers,
  askedSuggestion,
  type ResultAsk,
  type ResultFacts,
  resultPhotoHtml,
  resultSheetHtml,
  type ToldWork,
} from "../src/renderer/result-sheet.ts";
import type { ListedMaterial } from "../src/shared/document/material-library.ts";
import {
  type Laser,
  MATERIALS,
  type Material,
} from "../src/shared/document/materials.ts";
import type { WorkValues } from "../src/shared/orders/job-values.ts";
import type { OrderHere } from "../src/shared/orders/page.ts";
import type { Result, Verdict } from "../src/shared/results/result.ts";

const PLYWOOD = {
  ...(MATERIALS.find(({ id }) => id === "plywood-3") as Material),
  origin: "built-in",
} as ListedMaterial;
const PHOTO = "data:image/jpeg;base64,AA==";

const cut = (power: number, layer = "Outline"): WorkValues => ({
  layer,
  process: "cut",
  module: "55@co2",
  laser: { power, speed: 12, passes: 1 },
});

const told = (
  work: WorkValues,
  verdict: Verdict | null = null,
  more: Partial<ToldWork> = {},
): ToldWork => ({ work, verdict, next: false, here: false, ...more });

const asked = (
  works: readonly ToldWork[],
  more: Partial<ResultAsk> = {},
): ResultAsk => ({
  name: "Sign",
  device: "X1",
  material: { id: "plywood-3", name: "Birch <3> mm" },
  works,
  ...more,
});

const facts = (more: Partial<ResultFacts> = {}): ResultFacts => ({
  library: [PLYWOOD],
  results: [],
  inDrawing: () => true,
  ...more,
});

const result = (
  id: string,
  verdict: Verdict,
  more: Partial<Result> = {},
): Result => ({
  id,
  name: "Plywood",
  material: { id: "plywood-3", name: "Plywood" },
  device: "X1",
  work: cut(60),
  verdict,
  at: `2026-12-0${id}T10:00:00.000Z`,
  note: "",
  ...more,
});

describe("the sheet that asks how a job came out", () => {
  it("asks of each process in words that fit it, and escapes what the user wrote", () => {
    const html = resultSheetHtml(
      asked([told(cut(60, "A <b>")), told({ layer: "", process: "score" })], {
        run: "run-1",
      }),
      facts(),
      'Corner "one"',
      "en",
    );
    assert.match(html, /<strong class="result-name">Sign<\/strong>/);
    assert.match(html, /Not through.*Good.*Burnt edges/);
    assert.match(html, /name="verdict:1" value="weak"/);
    assert.match(html, /A &lt;b&gt;/);
    assert.match(html, /Birch &lt;3&gt; mm/);
    assert.match(html, /Corner &quot;one&quot;/);
    // The file that ran says its material; nobody chooses it.
    assert.doesNotMatch(html, /result-material"[^>]*data-picker|<select/);
    // A layer called as what it does is named once.
    assert.doesNotMatch(
      resultSheetHtml(
        asked([told(cut(60, "Cut")), told(cut(61, "Schneiden"))]),
        facts(),
        "",
        "de",
      ),
      /<legend>[^/]*<\/strong> <span>/,
    );
    // Values that nobody knows leave no empty line.
    assert.equal(html.match(/class="result-values"/g)?.length, 1);
    assert.doesNotMatch(html, / checked/);
  });

  it("lets the user choose the material where the job doesn't say it", () => {
    const none = resultSheetHtml(
      asked([told(cut(60))], { material: null, name: "", run: "run-1" }),
      facts(),
      "",
      "de",
    );
    assert.match(none, /<select name="result-material" data-picker/);
    assert.match(none, /Welches Material war es\?/);
    assert.doesNotMatch(none, /<strong><\/strong>/);
    // What was clicked before the material stays clicked.
    assert.match(
      resultSheetHtml(
        asked([told(cut(60), "weak")], { material: null }),
        facts(),
        "",
        "en",
      ),
      /value="weak" checked/,
    );
    const drawn = resultSheetHtml(asked([told(cut(60))]), facts(), "", "en");
    assert.match(drawn, /<option value="plywood-3" selected>/);
  });

  it("shows what to try next beside the values that ran, which stay unless the user says so", () => {
    const html = adviceHtml(asked([told(cut(60), "weak")]), 0, facts(), "en");
    assert.match(html, /60 %, 12 mm\/s, 1×.*<strong>69 %, 12 mm\/s, 1×/);
    assert.match(html, /More power/);
    assert.match(html, /value="stay" checked/);
    assert.doesNotMatch(html, /here:0|data-result-act="test"/);
    // With the click, it says what keeps them, and offers the drawing.
    const next = adviceHtml(
      asked([told(cut(60), "weak", { next: true, here: true })]),
      0,
      facts(),
      "en",
    );
    assert.match(next, /value="next" checked/);
    assert.match(next, /standard values of Birch/);
    assert.match(next, /name="here:0" checked/);
    const alone = adviceHtml(
      asked([told(cut(60), "weak", { next: true })]),
      0,
      facts(),
      "en",
    );
    assert.match(alone, /name="here:0">/);
    const other = adviceHtml(
      asked([told(cut(60), "weak", { next: true })]),
      0,
      facts({ inDrawing: () => false }),
      "en",
    );
    assert.doesNotMatch(other, /here:0/);
    // A library without the material suggests, but keeps nothing.
    const lost = adviceHtml(
      asked([told(cut(60), "weak")]),
      0,
      facts({ library: [] }),
      "en",
    );
    assert.match(lost, /69 %/);
    assert.doesNotMatch(lost, /way:0/);
  });

  it("offers a material test where the results jump", () => {
    const odd = adviceHtml(
      asked([told(cut(60), "weak")]),
      0,
      facts({ results: [result("1", "strong", { work: cut(50) })] }),
      "en",
    );
    assert.match(odd, /contradicts.*data-result-act="test">Material Test/);
    const third = adviceHtml(
      asked([told(cut(60), "weak")]),
      0,
      facts({ results: [result("1", "weak"), result("2", "weak")] }),
      "en",
    );
    assert.match(third, /third time.*data-result-act="test"/);
  });

  it("says that good values are proven, or offers to keep them", () => {
    const standard: WorkValues = {
      ...cut(60),
      laser: PLYWOOD.laser.cut as Laser,
    };
    const advice = (ask: ResultAsk, more = facts()) =>
      adviceHtml(ask, 0, more, "en");
    assert.match(advice(asked([told(standard, "good")])), /Proven/);
    const other = advice(asked([told(cut(61), "good", { next: true })]));
    assert.match(other, /has other values so far.*value="next" checked/);
    assert.equal(
      advice(asked([told(cut(61), "good")]), facts({ library: [] })),
      "",
    );
    assert.equal(advice(asked([told(cut(61))])), "");
    assert.match(
      advice(asked([told(cut(61), "weak")], { material: null })),
      /Choose the material first/,
    );
  });

  it("offers the pressure of a blade to the drawing alone", () => {
    const blade: WorkValues = {
      layer: "",
      process: "cut",
      c1: { tool: "fine-cut", pressure: 100 },
    };
    const ask = asked([told(blade, "weak", { here: true })], { device: "C1" });
    const html = adviceHtml(ask, 0, facts(), "en");
    assert.match(html, /110.*name="here:0" checked.*In this drawing/);
    assert.doesNotMatch(html, /way:0/);
    assert.doesNotMatch(
      adviceHtml(ask, 0, facts({ inDrawing: () => false }), "en"),
      /here:0/,
    );
    // The test of a material is one of the laser.
    const print = adviceHtml(
      asked([told({ layer: "", process: "engrave-raster" }, "weak")], {
        device: "O1",
      }),
      0,
      facts(),
      "de",
    );
    assert.match(print, /Beim Druck/);
    assert.doesNotMatch(print, /data-result-act/);
  });

  it("keeps what was clicked, and says what is missing", () => {
    const ask = asked([told(cut(60), "weak", { next: true }), told(cut(70))], {
      run: "run-1",
      photo: PHOTO,
    });
    assert.deepEqual(askedAnswers(ask, " Corner "), {
      material: ask.material,
      device: "X1",
      note: "Corner",
      photo: PHOTO,
      run: "run-1",
      answers: [{ work: cut(60), verdict: "weak", next: true }],
    });
    assert.deepEqual(
      Object.keys(askedAnswers(asked([told(cut(60), "good")]), "")),
      ["material", "device", "note", "answers"],
    );
    assert.deepEqual(askedAnswers(asked([told(cut(60))]), ""), {
      refused: "results.nothingSaid",
    });
    assert.deepEqual(
      askedAnswers(asked([told(cut(60), "good")], { material: null }), ""),
      { refused: "results.noMaterial" },
    );
    assert.equal(askedSuggestion(asked([]), told(cut(60)), []), null);
  });

  it("shows the photo with what takes it away", () => {
    assert.match(
      resultPhotoHtml(PHOTO, "en"),
      /<img class="result-shown" src="data:.*no-photo/,
    );
    assert.match(resultPhotoHtml(undefined, "de"), /data-result-act="photo"/);
  });
});

describe("the results in the sheet of a material", () => {
  it("start with what is proven, and fold the older ones away", () => {
    const html = materialResultsHtml(
      [
        result("7", "good", { photo: PHOTO, note: "Fine <b>" }),
        result("6", "weak", {
          kept: { laser: { power: 69, speed: 12, passes: 1 } },
        }),
        result("5", "good"),
        result("4", "strong"),
        result("3", "weak"),
        result("2", "weak"),
      ],
      "en",
    );
    assert.match(html, /result-proven.*proven 2×, last on 7 Dec 2026/);
    assert.match(html, /after it: .*69 %/);
    assert.match(html, /<img class="result-thumbnail"/);
    assert.match(html, /Fine &lt;b&gt;/);
    assert.match(
      html,
      /<details class="result-older"><summary class="result-more">1 older<\/summary>.*data-result-delete="2"/,
    );
    assert.match(html, /Delete the result of 7 Dec 2026/);
    const once = materialResultsHtml([result("7", "good")], "de");
    assert.match(once, /bewährt, zuletzt am 7\. Dez\. 2026/);
    assert.doesNotMatch(once, /<details>/);
  });

  it("say that there are none, with what enters one", () => {
    const html = materialResultsHtml([], "de");
    assert.match(html, /Noch keine Ergebnisse\..*data-result-act="tell"/);
    assert.doesNotMatch(html, /result-proven|result-list/);
  });
});

describe("the bar of the order", () => {
  it("asks how the file came out once it ran", () => {
    const here = {
      id: "o",
      number: "12",
      name: "Sign",
      state: "making",
      untold: { id: "r", name: "Sign 1" },
    } as OrderHere;
    const html = askedHtml(here, "de");
    assert.match(html, /Nr. 12: Wie ist „Sign 1“ geworden\?/);
    assert.match(html, /data-order-asked="tell">Eintragen …/);
    assert.match(
      askedHtml({ ...here, asked: { id: "s", name: "Sign 2" } }, "en"),
      /data-order-asked="ran"/,
    );
  });
});
