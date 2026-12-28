import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFontBytes } from "../src/main/font.ts";
import { laidNames } from "../src/main/name-lists.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import type { Document, Path } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { templateOf } from "../src/shared/document/templates.ts";
import type { NameAsk, NameLook } from "../src/shared/name-look.ts";
import { MARKED, signDocument } from "./lettering-fixtures.ts";
import { datedSign, namesChat } from "./names-fixtures.ts";

const ask = (rows?: string, more: Partial<NameAsk> = {}): NameAsk => ({
  source: { ids: [] },
  ...(rows === undefined ? {} : { rows }),
  drafts: 2,
  ...more,
});

const states = ({ tiles }: NameLook) =>
  tiles.map((tile) => `${tile.text}:${tile.state}`).join(" ");

/** The chat with some names drawn into its design. */
async function withNames(
  rows: string,
  options: Parameters<typeof namesChat>[0] = {},
  more: Partial<NameAsk> = {},
) {
  const chat = namesChat(options);
  chat.lists.draw(ask(rows, more));
  await chat.done();
  return chat;
}

/** Lays the list out as the app does. */
async function lay(
  { lists, history }: ReturnType<typeof namesChat>,
  asked: NameAsk = ask(),
  more: Partial<Parameters<typeof laidNames>[2]> = {},
) {
  return laidNames(lists, asked, {
    nesting: new Nesting(() => inProcessThread(0, 0)),
    history,
    show: () => {},
    commit: (label, operations) => {
      history.commit({ label, author: { kind: "user" }, operations });
    },
    ...more,
  });
}

const lettered = ({ objects }: Document) =>
  Object.values(objects)
    .filter((object): object is Path => object.kind === "path")
    .map((path) => path.lettering?.text)
    .sort();

describe("a list of names for a design", () => {
  it("says how it stands without keeping anything of it", () => {
    const { lists, asked } = namesChat();
    const look = lists.look(ask("Anna\nBen\nAnna", { each: 2 }));
    assert.equal(look.base, "Muster");
    assert.equal(states(look), "Anna:new Ben:new");
    assert.deepEqual(look.plan, {
      pieces: 6,
      names: 2,
      fresh: ["Anna", "Ben"],
      pictures: 4,
      seconds: 110,
    });
    assert.equal(lists.look(ask()).rows, "");
    assert.equal(asked.length, 0);
  });

  it("draws each new name once and is there again without its rows", async () => {
    const { lists, asked, done } = await withNames("Anna\nBen\nAnna\nMuster");
    assert.deepEqual(
      asked.map((each) => each.name),
      ["Anna", "Ben"],
    );
    const again = lists.look(ask());
    assert.equal(again.rows, "Anna\nBen\nAnna\nMuster");
    assert.equal(states(again), "Anna:done Ben:done Muster:done");
    // A list whose names are there starts nothing, and only what is new is drawn.
    assert.equal(lists.draw(ask("Ben")).run, null);
    lists.draw(ask("Ben\nClara", { drafts: 1 }));
    await done();
    assert.equal(asked.length, 3);
    assert.equal(asked[2]?.count, 1);
  });

  it("draws a name once more where it is asked for, and nothing that is on its way twice", async () => {
    const { lists, asked, done } = await withNames("Anna\nBen");
    const look = lists.draw(ask(), ["Anna"]);
    assert.match(states(look), /Anna:waiting/);
    assert.equal(lists.draw(ask(), ["Anna"]).run?.waiting.length, 1);
    await done();
    assert.equal(asked.length, 3);
    assert.equal(lists.look(ask()).tiles[0]?.drafts, 4);
    assert.throws(
      () => lists.draw(ask(), ["Emil"]),
      /The list has no name Emil/,
    );
  });

  it("needs a name, and no more pieces than a series makes", () => {
    const { lists } = namesChat();
    assert.throws(() => lists.draw(ask("")), /no name yet/);
    assert.throws(() => lists.draw(ask("Anna;900")), /more pieces/);
    assert.throws(
      () => lists.look(ask("", { source: { template: "gone" } })),
      /no such template/,
    );
  });

  it("takes the next draft of a name, leaves it out and takes it in again", async () => {
    const { lists } = await withNames("Anna\nBen");
    assert.equal(lists.change(ask(), "Anna", "next").tiles[0]?.draft, 2);
    assert.equal(lists.change(ask(), "Anna", "out").tiles[0]?.out, true);
    lists.change(ask(), "Anna", "out");
    assert.equal(lists.look(ask()).tiles[0]?.out, true);
    assert.equal(lists.look(ask()).tiles[0]?.draft, 2);
    assert.equal(lists.change(ask(), "Anna", "in").tiles[0]?.out, undefined);
  });

  it("starts a new list without the names that the last one left out", async () => {
    const chat = await withNames("Anna\nBen");
    const { lists } = chat;
    const left = (asked: NameAsk) =>
      lists
        .look(asked)
        .tiles.filter((tile) => tile.out)
        .map((tile) => tile.text);
    lists.change(ask(), "Anna", "out");
    assert.deepEqual(left(ask()), ["Anna"]);
    // Lines of the chat or of an agent are a list of their own.
    assert.deepEqual(left(ask("Anna\nBen\nClara")), []);
    // The sheet edits the list that is there, until its pieces are laid.
    const typed = (rows: string) => ask(rows, { edits: true });
    assert.deepEqual(left(typed("Anna\nBen\nClara")), ["Anna"]);
    const laid = await lay(chat, typed("Anna\nBen"));
    assert.deepEqual(laid?.out, ["Anna"]);
    assert.deepEqual(laid?.missing, []);
    chat.history.undo();
    assert.deepEqual(left(typed("Anna\nBen")), ["Anna"]);
    assert.deepEqual(left(typed("Anna\nClara")), []);
    // Once it is worked on again, it is the list that is there.
    lists.change(typed("Anna\nClara"), "Clara", "out");
    assert.deepEqual(left(typed("Anna\nClara\nEmil")), ["Clara"]);
  });

  it("makes at most as many of each as a series, and says that it cut the number", () => {
    const { lists } = namesChat();
    const many = lists.look(ask("Anna", { each: 150 }));
    assert.equal(many.plan.pieces, 150);
    assert.equal("cut" in many, false);
    const cut = lists.look(ask("Anna", { each: 501 }));
    assert.equal(cut.each, 500);
    assert.equal(cut.plan.pieces, 500);
    assert.equal(cut.cut, true);
  });

  it("has a name that was drawn by itself, and gives an order those that are drawn", async () => {
    const { lists, history } = namesChat();
    assert.equal(lists.drawn(["sign"]), null);
    const sign = history.document.objects.sign as Path;
    lists.keep(
      { d: sign.d, lettering: MARKED },
      {
        text: "Anna",
        drafts: [{ d: sign.d, pieces: 1 }],
        before: 1,
        seconds: 9,
      },
    );
    assert.equal(states(lists.look(ask("Anna\nBen"))), "Anna:done Ben:new");
    assert.deepEqual(
      lists.drawn(["sign"])?.outlines.map((each) => each.text),
      ["Muster", "Anna"],
    );
    assert.equal(
      namesChat({ document: signDocument(null) }).lists.drawn([]),
      null,
    );
  });
});

describe("the pieces of a list", () => {
  it("come onto the plates as one step, as often as each is asked for", async () => {
    const chat = await withNames("Name;Anzahl\nAnna;3\nBen;2\nClara;1");
    chat.lists.change(ask(), "Clara", "out");
    const laid = await lay(chat);
    assert.equal(laid?.copies.length, 5);
    assert.equal(laid?.plates, 2);
    assert.equal(laid?.left, 0);
    assert.deepEqual(laid?.missing, []);
    assert.deepEqual(lettered(chat.history.document), [
      "Anna",
      "Anna",
      "Anna",
      "Ben",
      "Ben",
    ]);
    assert.equal(chat.history.steps.length, 1);
    chat.history.undo();
    assert.deepEqual(lettered(chat.history.document), ["Muster"]);
  });

  it("leave out the names that aren't drawn, and need one that is", async () => {
    const chat = await withNames("Anna");
    const laid = await lay(chat, ask("Anna\nBen"));
    assert.deepEqual(laid?.missing, ["Ben"]);
    assert.deepEqual(lettered(chat.history.document), ["Anna"]);
    await assert.rejects(lay(chat, ask("Ben")), /No name of the list is drawn/);
  });

  it("fill the texts of the design by the same rows", async () => {
    const chat = await withNames("Name;Datum\nAnna;24.12.\nBen;25.12.", {
      document: datedSign(),
    });
    assert.deepEqual(chat.lists.look(ask()).fields, ["Datum"]);
    await lay(chat);
    const texts = Object.values(chat.history.document.objects).flatMap(
      (object) => (object.kind === "text" ? [object.text] : []),
    );
    assert.deepEqual(texts.sort(), ["24.12.", "25.12."]);
    assert.deepEqual(lettered(chat.history.document), ["Anna", "Ben"]);
  });

  it("of a template come into the drawing with it, in the same step", async () => {
    const chat = namesChat({ document: signDocument(null) });
    const { id } = chat.templates.save(
      "Schild",
      templateOf(datedSign("Kursiv", "{Ort}"), []),
    );
    const source = { template: id, values: { Ort: "Hafen" } };
    chat.lists.draw(ask("Anna\nBen", { source }));
    await chat.done();
    const asked: string[] = [];
    const laid = await lay(chat, ask(undefined, { source }), {
      system: async (family: string) => {
        asked.push(family);
        return mainFontBytes();
      },
    });
    assert.deepEqual([...new Set(asked)], ["Kursiv"]);
    assert.equal(laid?.copies.length, 2);
    assert.deepEqual(lettered(chat.history.document), [
      "Anna",
      "Ben",
      undefined,
    ]);
    const texts = Object.values(chat.history.document.objects).flatMap(
      (object) => (object.kind === "text" ? [object.text] : []),
    );
    assert.deepEqual(texts, ["Hafen", "Hafen"]);
    assert.equal(chat.history.steps.length, 1);
    chat.history.undo();
    assert.deepEqual(lettered(chat.history.document), [undefined]);
  });

  it("of a template of one outline have no group round them", async () => {
    const chat = namesChat({ document: signDocument(null) });
    const { id } = chat.templates.save(
      "Schild",
      templateOf(signDocument(), []),
    );
    const source = { template: id };
    chat.lists.draw(ask("Anna", { source }));
    await chat.done();
    await lay(chat, ask(undefined, { source }));
    assert.deepEqual(Object.keys(chat.history.document.groups ?? {}), []);
    assert.deepEqual(lettered(chat.history.document), ["Anna", undefined]);
  });

  it("of a template need values that its fields take", async () => {
    const chat = namesChat({ document: signDocument(null) });
    const document = applyAll(signDocument(), [
      {
        type: "set-parameter",
        name: "Breite",
        parameter: { name: "Breite", expression: "3" },
      },
    ]).document;
    const { id } = chat.templates.save("Schild", document);
    const source = { template: id, values: { Breite: "3 *" } };
    chat.lists.draw(ask("Anna", { source }));
    await chat.done();
    await assert.rejects(lay(chat, ask(undefined, { source })), /^.*Breite: /);
  });

  it("change nothing where Escape or a step of the drawing ended them", async () => {
    const chat = await withNames("Anna\nBen");
    const nesting = new Nesting(() => inProcessThread(0, 0));
    const ended = await lay(chat, ask(), {
      nesting,
      show: (look) => {
        if (look) {
          nesting.cancel();
        }
      },
    });
    assert.equal(ended, null);
    assert.equal(chat.history.steps.length, 0);
    const move: Operation = {
      type: "update-object",
      id: "sign",
      patch: { name: "Anders" },
    };
    const step = () =>
      chat.history.commit({
        label: "Rename",
        author: { kind: "user" },
        operations: [move],
      });
    // The drawing changes as the fonts are read.
    const late = lay(chat);
    step();
    assert.equal(await late, null);
    assert.equal(chat.history.steps.length, 1);
    const during = await lay(chat, ask(), {
      show: (look) => {
        if (look && chat.history.steps.length === 1) {
          step();
        }
      },
    });
    assert.equal(during, null);
    assert.deepEqual(lettered(chat.history.document), ["Muster"]);
  });
});
