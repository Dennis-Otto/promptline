import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFontBytes } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { NAMES_ON_SHEET } from "../src/shared/names-sheet.ts";
import { signDocument } from "./lettering-fixtures.ts";
import {
  type Draws,
  datedSign,
  FALLS,
  HOLDS,
  type NamesChatOptions,
  namesChat,
} from "./names-fixtures.ts";

const run = async (space: Workspace, name: string, input: unknown = {}) =>
  (await (
    TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]
  ).run(space, input as never)) as Record<string, unknown>;

/** The chat of Promptline on a sign, with what it draws and the pictures that it shows. */
function chat(options: NamesChatOptions = {}, more: Partial<Workspace> = {}) {
  const list = namesChat(options);
  const shown: Document[] = [];
  const space: Workspace = {
    history: list.history,
    client: "Claude Code",
    changed: () => {},
    templates: list.templates,
    nameLists: list.lists,
    pictureJobs: list.jobs,
    nesting: new Nesting(() => inProcessThread(0, 0)),
    picture: async (document) => {
      shown.push(document);
      return new Uint8Array([shown.length]);
    },
    ...more,
  };
  return { ...list, space, shown };
}

const namesOf = (answer: Record<string, unknown>) =>
  (answer.names as { name: string; state: string }[])
    .map((each) => `${each.name}:${each.state}`)
    .join(" ");

describe("draw_names", () => {
  it("says what a list takes before it starts, and then draws it in the background", async () => {
    const { space, asked, done, history } = chat();
    const input = { names: ["Anna", "Ben", "Anna"] };
    const preview = await run(space, "draw_names", { ...input, preview: true });
    assert.deepEqual(preview, {
      design: "Muster",
      pieces: 3,
      names: [
        { name: "Anna", count: 2, state: "new" },
        { name: "Ben", count: 1, state: "new" },
      ],
      toDraw: { names: 2, pictures: 4, seconds: 110 },
    });
    assert.equal(asked.length, 0);
    const started = await run(space, "draw_names", input);
    assert.equal(namesOf(started), "Anna:waiting Ben:waiting");
    assert.equal(started.job, "pictures-1");
    await done();
    // Nothing of it is in the drawing before the names are laid out.
    assert.equal(history.steps.length, 0);
    const there = await run(space, "draw_names", { names: ["Anna", "Ben"] });
    assert.equal(there.job, undefined);
    assert.equal(there.toDraw, undefined);
    await run(space, "draw_names", { again: ["Ben"], drafts: 1 });
    await done();
    assert.deepEqual(
      asked.map((each) => `${each.name} ${each.count}`),
      ["Anna 2", "Ben 2", "Ben 1"],
    );
  });

  it("reads a table, also from a file, and says what is wrong with it", async () => {
    const file = "C:/chat/namen.csv";
    const table = `Name;Anzahl\nAnna;2\n;1\n${"x".repeat(61)};1\nBen;900`;
    const { space } = chat(
      {},
      {
        attachment: (path) => {
          assert.equal(path, file);
          return new TextEncoder().encode(table);
        },
        pictureModel: () => "nano-banana-pro",
      },
    );
    const read = await run(space, "draw_names", { file, preview: true });
    assert.equal(read.pieces, 2);
    assert.deepEqual(read.skipped, [
      { row: 2, why: "empty" },
      { row: 3, why: "long" },
    ]);
    assert.match(read.tooMany as string, /more than/);
    assert.equal((read.toDraw as { paid?: boolean }).paid, true);
    const list = await run(space, "draw_names", {
      list: "Anna\nBen",
      each: 2,
      preview: true,
    });
    assert.equal(list.pieces, 4);
    // Names with a comma or a number in them stay whole.
    const odd = await run(space, "draw_names", {
      names: ["Anna, 2", "Ben\nMuster"],
      preview: true,
    });
    assert.equal(namesOf(odd), "Anna, 2:new Ben Muster:new");
    await assert.rejects(
      run(space, "draw_names", { list: "Anna", names: ["Ben"] }),
      /one of them/,
    );
    await assert.rejects(
      run(chat().space, "draw_names", { file }),
      /Only the chat of Promptline sends files/,
    );
  });

  it("takes a design of the drawing, or a template of the library", async () => {
    const { space, templates } = chat();
    templates.save("Kuchenstecker", signDocument());
    const input = { names: ["Anna"], preview: true };
    assert.equal(
      (await run(space, "draw_names", { ...input, ids: ["Schild Muster"] }))
        .design,
      "Muster",
    );
    for (const values of [undefined, { Datum: "24.12." }]) {
      const answer = await run(space, "draw_names", {
        ...input,
        template: "kuchenstecker",
        values,
      });
      assert.equal(answer.design, "Muster");
    }
    await assert.rejects(
      run(space, "draw_names", { ...input, template: "Stern" }),
      /Stern/,
    );
    await assert.rejects(
      run(space, "draw_names", { ...input, ids: ["gone"] }),
      /gone/,
    );
  });

  it("says why a list stopped", async () => {
    const { space, done } = chat({
      draws: (): Draws => ({ why: "You've hit your usage limit." }),
    });
    await run(space, "draw_names", { names: ["Anna"] });
    await done();
    const answer = await run(space, "draw_names", { preview: true });
    assert.equal(answer.stopped, "You've hit your usage limit.");
  });

  it("needs Promptline itself", async () => {
    const { nameLists: _none, ...space } = chat().space;
    await assert.rejects(
      run(space, "draw_names", { names: ["Anna"] }),
      /This client draws no names/,
    );
  });
});

describe("review_names", () => {
  const drawn = async (
    names: string[],
    options: NamesChatOptions = {},
    more: Partial<Workspace> = {},
  ) => {
    const all = chat(options, more);
    await run(all.space, "draw_names", { names });
    await all.done();
    return all;
  };

  it("shows the names in pictures, in the order that it says", async () => {
    const names = Array.from(
      { length: NAMES_ON_SHEET + 1 },
      (_, at) => `Name ${String.fromCharCode(65 + at)}`,
    );
    const { space, shown } = await drawn(names);
    const answer = await run(space, "review_names");
    assert.deepEqual(answer.image, new Uint8Array([1]));
    assert.deepEqual(answer.more, [{ image: new Uint8Array([2]) }]);
    const text = JSON.parse(answer.text as string);
    assert.deepEqual(text.shown.flat(), names);
    assert.equal(Object.keys(shown[0]?.objects ?? {}).length, NAMES_ON_SHEET);
    const some = await run(space, "review_names", { show: ["Name B"] });
    assert.deepEqual(JSON.parse(some.text as string).shown, [["Name B"]]);
  });

  it("takes other drafts, and leaves names out or takes them in again", async () => {
    const { space, lists } = await drawn(["Anna", "Ben"], {
      draws: (name) =>
        name === "Ben" ? FALLS : name === "Clara" ? { why: "None." } : HOLDS,
    });
    const answer = await run(space, "review_names", {
      next: ["Anna"],
      out: ["Ben"],
    });
    const { names, shown } = JSON.parse(answer.text as string);
    assert.deepEqual(names, [
      { name: "Anna", count: 1, state: "done" },
      { name: "Ben", count: 1, state: "left out", pieces: 2 },
    ]);
    assert.deepEqual(shown, [["Anna"]]);
    assert.equal(
      lists.look({ source: { ids: [] }, drafts: 2 }).tiles[0]?.draft,
      2,
    );
    const back = await run(space, "review_names", { in: ["Ben"] });
    assert.equal(
      namesOf(JSON.parse(back.text as string)),
      "Anna:done Ben:look",
    );
    await assert.rejects(
      run(space, "review_names", { show: ["Emil"] }),
      /no name Emil; it has Anna, Ben/,
    );
    await assert.rejects(
      run(chat().space, "review_names", { out: ["Emil"] }),
      /it has none/,
    );
  });

  it("knows a name however its accents are written", async () => {
    const { space, asked, done } = await drawn(["Zo\u00eb"]);
    const accent = "Zoe\u0308";
    const answer = await run(space, "review_names", {
      show: [accent],
      out: [accent],
    });
    assert.equal(
      namesOf(JSON.parse(answer.text as string)),
      "Zo\u00eb:left out",
    );
    await run(space, "draw_names", { again: [accent] });
    await done();
    assert.equal(asked.length, 2);
  });

  it("says how the names stand where there is no picture of them", async () => {
    const none = await run(chat().space, "review_names");
    assert.deepEqual(none, { design: "Muster", pieces: 0, names: [] });
    const failed = await drawn(["Anna"], { draws: () => ({ why: "None." }) });
    assert.deepEqual((await run(failed.space, "review_names")).names, [
      { name: "Anna", count: 1, state: "failed", why: "None." },
    ]);
    const blind = await drawn(
      ["Anna"],
      {},
      { picture: async () => ({ unavailable: "no window" }) },
    );
    assert.equal(namesOf(await run(blind.space, "review_names")), "Anna:done");
  });
});

describe("lay_out_names", () => {
  it("lays the pieces onto the plates as one step, and names what is missing", async () => {
    const looks: unknown[] = [];
    const { space, done, history } = chat(
      {},
      { progress: (look) => looks.push(look) },
    );
    await run(space, "draw_names", { names: ["Anna", "Ben"] });
    await done();
    const laid = await run(space, "lay_out_names");
    assert.deepEqual(
      (laid.copies as { name: string }[]).map((copy) => copy.name),
      ["Anna", "Ben"],
    );
    assert.equal(laid.plates, 1);
    assert.equal("missing" in laid, false);
    assert.ok(looks.length > 0);
    assert.equal(history.steps.length, 1);
    history.undo();
    await run(space, "review_names", { out: ["Ben"] });
    const some = await run(space, "lay_out_names");
    assert.equal((some.copies as unknown[]).length, 1);
    assert.deepEqual(some.leftOut, ["Ben"]);
    assert.equal("leftOut" in laid, false);
    const sign = Object.values(history.document.objects)[0] as Path;
    assert.equal(sign.lettering?.text, "Anna");
  });

  it("fills the texts of the design by the table, in the fonts of this computer", async () => {
    const asked: string[] = [];
    const { space, done, history } = chat(
      { document: datedSign("Kursiv") },
      {
        fonts: {
          bytes: async (family: string) => {
            asked.push(family);
            return mainFontBytes();
          },
        } as never,
      },
    );
    const list = "Name;Datum\nAnna;24.12.";
    const answer = await run(space, "draw_names", { list });
    assert.deepEqual(answer.fields, ["Datum"]);
    await done();
    await run(space, "lay_out_names");
    assert.deepEqual(asked, ["Kursiv"]);
    const texts = Object.values(history.document.objects).flatMap((object) =>
      object.kind === "text" ? [object.text] : [],
    );
    assert.deepEqual(texts, ["24.12."]);
  });

  it("says which names aren't drawn, and what ended it", async () => {
    const { space, done, history } = chat({
      draws: (name) => (name === "Ben" ? { why: "None." } : HOLDS),
    });
    await run(space, "draw_names", { names: ["Anna", "Ben"] });
    await done();
    const nesting = new Nesting(() => inProcessThread(0, 0));
    await assert.rejects(
      run(
        {
          ...space,
          nesting,
          progress: (look) => {
            if (look) {
              nesting.cancel();
            }
          },
        },
        "lay_out_names",
      ),
      /pressed Escape or the drawing changed/,
    );
    assert.equal(history.steps.length, 0);
    const laid = await run(space, "lay_out_names");
    assert.deepEqual(laid.missing, ["Ben"]);
  });
});
