import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  namesButtonsHtml,
  namesPlanHtml,
  namesRunHtml,
  namesSheetHtml,
  namesToDraw,
  nameTileHtml,
} from "../src/renderer/names-sheet.ts";
import {
  type NameFamily,
  newFamily,
  withDrafts,
} from "../src/shared/document/drawn-names.ts";
import { outlineBox } from "../src/shared/document/lettering-edit.ts";
import { nameList } from "../src/shared/document/name-list.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  aboutTime,
  NAME_SECONDS,
  type NameEnd,
  type NameLook,
  type NameRun,
  type NamesEnded,
  type NameTile,
  nameAskFrom,
  nameLook,
  namesEndedText,
  nameTakes,
  nameTakesText,
  readyNames,
  secondsEach,
} from "../src/shared/name-look.ts";
import { NAMES_ON_SHEET, namesSheet } from "../src/shared/names-sheet.ts";
import { MARKED, SIGN } from "./lettering-fixtures.ts";

const en = textOf("en");
const de = textOf("de");
const ANNA = SIGN.replaceAll("55", "54");
const PAID = "nano-banana-pro";

/** The sign with Anna in one piece and Ben in three, and a list. */
function family(rows: string, out: readonly string[] = []): NameFamily {
  const drawn = withDrafts(
    withDrafts(
      newFamily("one", { d: SIGN, lettering: MARKED }),
      "Anna",
      [
        { d: ANNA, pieces: 1 },
        { d: SIGN, pieces: 1 },
      ],
      50,
    ),
    "Ben",
    [{ d: ANNA, pieces: 3 }],
    30,
  );
  return { ...drawn, list: { rows, each: 1, out } };
}

const ROWS = "Anna\nAnna\nBen\nClara\nEmil\nMuster";

function look(
  rows = ROWS,
  {
    out = [],
    run = null,
    end = null,
    fields = [],
    drafts = 2,
  }: {
    out?: readonly string[];
    run?: NameRun | null;
    end?: NameEnd | null;
    fields?: readonly string[];
    drafts?: number;
  } = {},
): NameLook {
  const own = family(rows, out);
  return nameLook(own, nameList(rows, fields), fields, drafts, run, end);
}

const states = ({ tiles }: NameLook) =>
  tiles.map((tile) => `${tile.text}:${tile.state}`).join(" ");
const tileOf = (each: NameLook, name: string) =>
  each.tiles.find((tile) => tile.text === name) as NameTile;

describe("how the names of a list stand", () => {
  it("is read off what is drawn", () => {
    const all = look();
    assert.equal(
      states(all),
      "Anna:done Ben:look Clara:new Emil:new Muster:done",
    );
    assert.deepEqual(tileOf(all, "Anna"), {
      text: "Anna",
      count: 2,
      state: "done",
      d: ANNA,
      drafts: 2,
      draft: 1,
    });
    assert.equal(tileOf(all, "Ben").pieces, 3);
    assert.equal(tileOf(all, "Muster").own, true);
    assert.deepEqual(all.plan, {
      pieces: 6,
      names: 5,
      fresh: ["Clara", "Emil"],
      pictures: 4,
      seconds: 80,
    });
    assert.equal(all.run, null);
    assert.equal(all.stopped, null);
  });

  it("follows what runs, and what failed or stopped it", () => {
    const run = { job: "1", waiting: ["Emil"], drawing: "Clara" };
    const end = {
      failed: new Map([["Emil", "No picture came."]]),
      stopped: { why: "Stop.", resets: null },
    };
    const running = look(ROWS, { run, end });
    assert.match(states(running), /Clara:drawing Emil:waiting/);
    assert.equal(running.stopped, null);
    const ended = look(ROWS, { end });
    assert.match(states(ended), /Clara:new Emil:failed/);
    assert.equal(tileOf(ended, "Emil").why, "No picture came.");
    assert.equal(ended.stopped?.why, "Stop.");
  });

  it("leaves out what the user leaves out, from what it takes and from what is ready", () => {
    const some = look(ROWS, { out: ["Anna", "Clara"] });
    assert.equal(tileOf(some, "Clara").out, true);
    assert.deepEqual(some.plan.fresh, ["Emil"]);
    // Nor do they count as drawn before.
    assert.deepEqual([some.plan.pieces, some.plan.names], [3, 3]);
    assert.match(
      namesPlanHtml(some, "chatgpt", 0, "en"),
      /3 pieces, 3 different names\. 1 name is new: .* 2 were drawn before/,
    );
    assert.doesNotMatch(
      namesPlanHtml(look("Anna", { out: ["Anna"] }), "chatgpt", 0, "en"),
      /Type the names/,
    );
    assert.deepEqual(readyNames(some), { names: 2, pieces: 2, missing: 1 });
    assert.deepEqual(readyNames(look()), { names: 3, pieces: 4, missing: 2 });
  });
});

describe("what a list takes", () => {
  it("counts the time of the names drawn last, else what one took with ChatGPT", () => {
    assert.equal(secondsEach({ names: [] }), NAME_SECONDS);
    const name = { text: "x", drafts: [], chosen: 0 };
    assert.equal(
      secondsEach({
        names: [
          { ...name, seconds: 900 },
          name,
          ...Array.from({ length: 6 }, () => ({ ...name, seconds: 20 })),
        ],
      }),
      20,
    );
    assert.equal(aboutTime(3, en), "10 seconds");
    assert.equal(aboutTime(55, en), "60 seconds");
    assert.equal(aboutTime(61, de), "70 Sekunden");
    assert.equal(aboutTime(91, en), "2 minutes");
    assert.equal(aboutTime(660, de), "11 Minuten");
  });

  it("says it in pictures of the plan, or in what they cost with a key", () => {
    const { plan } = look();
    const takes = nameTakes(plan, "chatgpt");
    assert.deepEqual(takes, { names: 2, pictures: 4, seconds: 80 });
    assert.equal(
      nameTakesText(5, takes, en),
      "2 names are new: 4 pictures of your ChatGPT plan, about 80 seconds. 3 were drawn before and cost nothing.",
    );
    const paid = nameTakes(plan, PAID);
    assert.equal(paid.paid, true);
    assert.ok((paid.estimate as number) > 0);
    assert.match(nameTakesText(2, paid, en), /4 pictures.*\$0\.\d+/);
    assert.doesNotMatch(nameTakesText(2, paid, en), /before/);
    // A provider that gives no price for a picture.
    const openai = nameTakes(plan, "openai");
    assert.equal("estimate" in openai, false);
    const words = nameTakesText(2, openai, de);
    assert.match(words, /4 Bilder/);
    assert.doesNotMatch(words, /\$/);
    assert.match(
      nameTakesText(5, { names: 0, pictures: 0, seconds: 0 }, de),
      /^Alle Namen sind gezeichnet/,
    );
  });
});

describe("what the window asks of a list", () => {
  it("is taken where it names a design", () => {
    assert.deepEqual(nameAskFrom({ source: { ids: ["a", 3] }, drafts: 1 }), {
      source: { ids: ["a"] },
      drafts: 1,
      edits: true,
    });
    assert.deepEqual(
      nameAskFrom({
        source: { template: "t", values: { Datum: "24.12.", x: 1 } },
        rows: "Anna",
        each: 2,
        drafts: 9,
      }),
      {
        source: { template: "t", values: { Datum: "24.12." } },
        rows: "Anna",
        each: 2,
        drafts: 2,
        edits: true,
      },
    );
    assert.deepEqual(
      nameAskFrom({ source: { template: "t" }, rows: 1, each: "2" }),
      { source: { template: "t", values: {} }, drafts: 2, edits: true },
    );
    assert.equal(nameAskFrom(null), null);
    assert.equal(nameAskFrom({ source: { template: 3 } }), null);
  });
});

describe("the word of the chat after a list", () => {
  const ended: NamesEnded = {
    family: "one",
    job: "1",
    drawn: ["Anna"],
    loose: [],
    failed: [],
    left: 0,
    stopped: null,
    cancelled: false,
  };
  const month = { spent: 1.5, budget: null };

  it("says how many are there and what to do with them", () => {
    assert.equal(
      namesEndedText(ended, en, month),
      "1 name is drawn into the design. Read it letter by letter in Names from a List…, then lay it onto the plates there.",
    );
  });

  it("names those that need a look, and those that failed, the first few of them", () => {
    const many = Array.from({ length: 8 }, (_, at) => `Name ${at + 1}`);
    const words = namesEndedText(
      { ...ended, drawn: many, loose: many.slice(0, 1), failed: many },
      en,
      month,
    );
    assert.match(words, /into more pieces with “Name 1”:/);
    assert.match(words, /“Name 6” .*2/);
    assert.doesNotMatch(words, /Name 7/);
  });

  it("says why it stopped, what is left, and what it cost", () => {
    const stopped = namesEndedText(
      {
        ...ended,
        drawn: [],
        left: 3,
        stopped: { why: "You've hit your usage limit.", resets: null },
      },
      de,
      month,
    );
    assert.match(stopped, /^Die Liste/);
    assert.match(stopped, /3/);
    const cancelled = namesEndedText(
      { ...ended, cancelled: true, cost: 0.08 },
      en,
      month,
    );
    assert.match(cancelled, /^The list was stopped\./);
    assert.match(cancelled, /\$0\.08.*\$1\.50/);
    assert.match(
      namesEndedText({ ...ended, cost: 0.08 }, en, { spent: 1.5, budget: 5 }),
      /\$5\.00/,
    );
  });
});

describe("the sheet of a list", () => {
  it("names its design, and the columns that fill its texts", () => {
    const html = namesSheetHtml(look("Anna & <b>"), null, 1, "en");
    assert.match(html, /For the design with the name “Muster”\./);
    assert.match(html, /Anna &amp; &lt;b&gt;<\/textarea>/);
    assert.match(html, /<option value="1" selected>1</);
    assert.doesNotMatch(html, /Further columns/);
    const template = namesSheetHtml(
      look("", { fields: ["Datum", "Ort"] }),
      "Stecker",
      2,
      "de",
    );
    assert.match(template, /Für die Vorlage „Stecker“ mit dem Namen „Muster“/);
    assert.match(template, /\{Datum\}, \{Ort\}/);
  });

  it("says what it takes before it starts, and what is wrong with the list", () => {
    const plan = (each: NameLook, model: "chatgpt" | "off" = "chatgpt") =>
      namesPlanHtml(each, model, 1000, "en");
    assert.match(plan(look("")), /Type the names or load a CSV/);
    assert.match(
      plan(look()),
      /6 pieces, 5 different names\. 2 names are new: 4 pictures/,
    );
    assert.match(plan(look(), "off"), /5 different names\. (?!2 names)/);
    assert.match(plan(look("Anna"), "off"), /Every name is drawn/);
    const run = { job: "1", waiting: [], drawing: "Clara" };
    assert.match(plan(look(ROWS, { run })), /different names\.<\/p>$/);
    const wrong = plan(
      look(`Name;Quantity\n;1\n${"x".repeat(61)};1\nAnna;500\nBen;1`),
    );
    assert.equal(wrong.split('class="names-line warn"').length, 4);
    assert.match(
      plan({ ...look("Anna"), cut: true }),
      /warn">A list makes at most 500 of each/,
    );
  });

  it("says why the list stopped, and when it can go on", () => {
    const stopped = (resets: number | null) =>
      namesPlanHtml(
        look(ROWS, {
          end: {
            failed: new Map(),
            stopped: { why: "You've hit your usage limit.", resets },
          },
        }),
        "chatgpt",
        1_000_000,
        "en",
      );
    assert.match(stopped(null), /warn">Stopped: /);
    assert.doesNotMatch(stopped(null), /It starts anew/);
    assert.doesNotMatch(stopped(5), /It starts anew/);
    assert.match(stopped(5_000_000), /It starts anew: /);
  });

  it("shows how far the names are, and lets the user stop them", () => {
    assert.equal(namesRunHtml(look(), "en"), "");
    const run = { job: "1", waiting: ["Emil"], drawing: "Clara" };
    const html = namesRunHtml(look(ROWS, { run, out: ["Muster"] }), "en");
    assert.match(html, /Name 3 of 4: “Clara”/);
    assert.match(html, /max="4" value="2"/);
    assert.match(html, /data-names="stop"/);
    const first = { job: "1", waiting: ["Clara", "Emil"], drawing: null };
    assert.match(
      namesRunHtml(look("Clara\nEmil", { run: first }), "de"),
      /erste Name/,
    );
  });

  it("spells each name above the design with it", () => {
    const all = look();
    const anna = nameTileHtml(tileOf(all, "Anna"), false, "en");
    assert.match(anna, /<strong>Anna<\/strong><span>× 2<\/span>/);
    assert.match(anna, /viewBox="-3 -3 106 86"/);
    assert.match(anna, />Draft 1 of 2</);
    assert.match(anna, /aria-label="Another Draft: Anna"/);
    assert.match(anna, /data-name-act="again"/);
    assert.match(anna, /data-name-act="out"/);
    assert.match(anna, /aria-expanded="false"/);
    const ben = nameTileHtml(tileOf(all, "Ben"), true, "en");
    assert.match(ben, /class="names-tile large" data-state="look"/);
    assert.match(ben, /title="[^"]+">3 pieces, please look/);
    assert.doesNotMatch(ben, /Draft/);
    const clara = nameTileHtml(tileOf(all, "Clara"), false, "de");
    assert.match(clara, /<div class="names-picture"><\/div>/);
    assert.doesNotMatch(clara, /data-name-act="again"/);
    // Nothing draws the name that the design has.
    const own = nameTileHtml(tileOf(all, "Muster"), false, "en");
    assert.match(own, /the name of the design/);
    assert.doesNotMatch(own, /data-name-act="again"/);
  });

  it("says why a name failed, and leaves one alone that is on its way", () => {
    const end = {
      failed: new Map([["Emil", "The Gemini API sent no picture."]]),
      stopped: null,
    };
    const failed = nameTileHtml(
      tileOf(look(ROWS, { end, out: ["Emil"] }), "Emil"),
      false,
      "de",
    );
    assert.match(failed, /data-state="out"/);
    assert.match(failed, /<span>Google hat kein Bild geschickt/);
    assert.match(failed, /data-name-act="again"/);
    assert.match(failed, /data-name-act="in"/);
    const run = { job: "1", waiting: ["Emil"], drawing: "Anna" };
    const anna = nameTileHtml(tileOf(look(ROWS, { run }), "Anna"), false, "en");
    assert.doesNotMatch(anna, /data-name-act="(?:again|next)"/);
  });

  it("has the next step as its blue button", () => {
    const buttons = (each: NameLook, model: "chatgpt" | "off" = "chatgpt") =>
      namesButtonsHtml(each, model, "en");
    const some = buttons(look());
    assert.match(some, /class="default" data-names="draw">Draw 2 Names</);
    assert.match(some, /data-names="lay">Lay 4 on Plates</);
    assert.match(some, /names-missing">2 names aren/);
    assert.match(buttons(look(), "off"), /data-names="draw" disabled/);
    const ready = buttons(look("Anna"));
    assert.match(ready, /data-names="lay" class="default">Lay 1 on Plates/);
    assert.doesNotMatch(ready, /data-names="draw"/);
    assert.doesNotMatch(ready, /names-missing/);
    const none = buttons(look("Clara"));
    assert.match(none, /data-names="order" disabled/);
    assert.match(none, /data-names="lay" disabled>Lay on Plates/);
    const stopped = {
      failed: new Map(),
      stopped: { why: "Stop.", resets: null },
    };
    assert.match(buttons(look(ROWS, { end: stopped })), />Go On with 2 Names</);
    // Names on their way aren't drawn twice, and too many pieces aren't drawn at all.
    const run = { job: "1", waiting: ["Emil"], drawing: "Clara" };
    const running = look(ROWS, { run });
    assert.equal(namesToDraw(running), 0);
    assert.doesNotMatch(buttons(running), /class="default"/);
    assert.doesNotMatch(buttons(look("Clara;600")), /data-names="draw"/);
    assert.equal(namesToDraw(look(ROWS, { out: ["Clara"] })), 1);
  });
});

describe("the sheet of names for the agent", () => {
  it("shows the names side by side, each as large as fits", () => {
    const { document, dpi } = namesSheet(
      Array.from({ length: NAMES_ON_SHEET }, (_, at) => ({
        name: `Name ${at + 1}`,
        d: SIGN,
      })),
    );
    const objects = Object.values(document.objects);
    assert.equal(objects.length, NAMES_ON_SHEET);
    assert.equal(document.layers[0]?.objects.length, NAMES_ON_SHEET);
    const { width, height } = document.artboard;
    assert.ok(Math.max(width, height) / Math.min(width, height) < 2);
    assert.equal(Math.round((dpi * Math.max(width, height)) / 25.4), 1500);
    for (const { transform } of objects) {
      const [scale, , , , x, y] = transform;
      const box = outlineBox(SIGN) as { width: number; height: number };
      assert.ok(x >= 0 && x + scale * box.width <= width);
      assert.ok(y >= 0 && y + scale * box.height <= height);
    }
  });

  it("keeps a high design within its place", () => {
    const high = "M0 0 L10 0 L10 100 L0 100 Z";
    const { document } = namesSheet([{ name: "Anna", d: high }]);
    assert.equal(document.artboard.width, 116);
    assert.equal(document.artboard.height, 216);
    assert.equal(document.objects["name-1"]?.transform[0], 2);
  });
});
