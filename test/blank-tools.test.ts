/**
 * The user's blanks as the chat and the window use them: the tools of the agent, the short
 * requests that the chat answers by itself, and what the main process does for the sheet.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { startBlanks } from "../src/main/app/blanks.ts";
import { RecordStore, Shelves } from "../src/main/library/record-store.ts";
import { blankAnswer, blankRequestOf } from "../src/main/local-blank.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  type BlankRecord,
  blankFrom,
  MAX_BLANK_PHOTO,
} from "../src/shared/blanks/blank-record.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const birch = MATERIALS.find((each) => each.laser.cut) as (typeof MATERIALS)[0];

const record = (more: object = {}): BlankRecord =>
  blankFrom({
    id: "slate",
    name: "Schiefer Probe",
    kind: "flat",
    width: 100,
    height: 60,
    ...more,
  }) as BlankRecord;

const glass = (more: object = {}) =>
  record({
    id: "glass",
    name: "Weinglas 350 ml",
    kind: "cup",
    height: 95,
    cup: { top: 64, bottom: 80 },
    ...more,
  });

const path = (id: string, d: string): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    d,
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
  }) as DrawObject;

/** A drawing on the X1 with a shape of 40 × 30 mm and one that reaches far out. */
function drawn(): Document {
  const document = createDocument({ width: 300, height: 200, machine: "x1" });
  const objects = [
    path("shape", "M20 20L60 20L60 50L20 50Z"),
    path("far", "M20 20L260 20L260 50L20 50Z"),
  ];
  return {
    ...document,
    objects: Object.fromEntries(objects.map((each) => [each.id, each])),
    layers: document.layers.map((layer) => ({
      ...layer,
      objects: objects.map(({ id }) => id),
    })),
  };
}

function space(
  records: readonly BlankRecord[] = [record(), glass()],
  more: Partial<Workspace> = {},
) {
  const blanks = new RecordStore("blanks", null, blankFrom);
  for (const each of records) {
    blanks.save(each);
  }
  const history = new History(drawn());
  const workspace: Workspace = {
    history,
    client: "Test agent",
    changed: () => {},
    blanks,
    ...more,
  };
  const call = async (name: string, args: object = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(workspace, args as never)) as Record<
      string,
      unknown
    >;
  };
  return { workspace, history, blanks, call };
}

describe("the tools for blanks", () => {
  it("list them with their measures and where they take print, and that of the drawing", async () => {
    const { call } = space([
      record({ thickness: 5, margins: { top: 5, left: 5 }, price: 2 }),
      glass({ photo: "data:image/png;base64,AAAA" }),
      record({
        id: "crystal",
        name: "Kristall",
        kind: "crystal",
        width: 50,
        height: 50,
        crystal: { depth: 50, shape: undefined },
      }),
      record({
        id: "shaped",
        name: "Herz",
        outline: [
          [
            [0, 0],
            [100, 0],
            [50, 60],
          ],
        ],
      }),
    ]);
    const { blanks, drawing } = (await call("list_blanks")) as {
      blanks: Record<string, unknown>[];
      drawing: unknown;
    };
    assert.equal(drawing, null);
    const named = Object.fromEntries(blanks.map((each) => [each.id, each]));
    assert.equal(named.slate?.size, "100 × 60 × 5 mm");
    assert.deepEqual(named.slate?.area, {
      x: 5,
      y: 5,
      width: 95,
      height: 55,
    });
    assert.deepEqual(named.glass?.cup, { top: 64, bottom: 80, handle: 0 });
    assert.equal(named.glass?.photo, true);
    assert.equal(named.crystal?.depth, 50);
    assert.equal(named.crystal?.shape, "block");
    assert.equal(named.shaped?.outlined, true);
    assert.equal(named.shaped?.outline, undefined);
  });

  it("take one by its name for the drawing, on a machine that takes it, and leave it", async () => {
    const { call, history } = space([
      record({ note: "Rand brüchig" }),
      glass(),
    ]);
    const taken = await call("use_blank", { blank: "schiefer probe" });
    assert.equal(taken.machine, "x1");
    assert.equal(taken.note, "Rand brüchig");
    assert.equal((taken.blank as { id: string }).id, "slate");
    assert.equal(history.document.artboard.width, 100);
    // The view of the drawing names it as well.
    const read = await call("get_document", {});
    assert.equal((read.blank as { id: string }).id, "slate");
    const round = await call("use_blank", {
      blank: "Weinglas",
      machine: "x1-rotary",
    });
    assert.equal(round.machine, "x1-rotary");
    assert.equal(round.note, undefined);
    assert.equal(history.steps.at(-1)?.author.kind, "agent");
    await assert.rejects(
      call("use_blank", { blank: "Weinglas", machine: "c1" }),
      /Weinglas 350 ml goes on o1-rotary, x1-rotary, not on c1/,
    );
    const left = await call("use_blank", { blank: null });
    assert.equal(left.blank, null);
    assert.equal(history.document.blank, undefined);
    const steps = history.steps.length;
    await call("use_blank", { blank: null });
    assert.equal(history.steps.length, steps);
  });

  it("name those there are where a name means none, and say when there is no shelf", async () => {
    await assert.rejects(
      space().call("use_blank", { blank: "Becher" }),
      /no one blank Becher\. The user's blanks: .*Schiefer Probe \(slate\)/,
    );
    await assert.rejects(
      space([]).call("use_blank", { blank: "Becher" }),
      /no blanks yet: save_blank keeps one/,
    );
    await assert.rejects(
      space([], { blanks: undefined }).call("list_blanks"),
      /only Promptline keeps them/,
    );
  });

  it("keep one from a row of a table and say what is missing", async () => {
    const { call, blanks } = space([], {
      materials: { list: () => MATERIALS } as never,
    });
    const saved = await call("save_blank", {
      name: " Becher 330 ml ",
      kind: "cup",
      top: 82,
      height: 95,
      handle: 60,
      price: 1.8,
      supplier: "Muster",
      article: "B-330",
      link: "https://shop.example/b-330",
      note: "Spülmaschinenfest",
    });
    const blank = saved.blank as BlankRecord;
    assert.match(blank.id, /^[\w-]{36}$/);
    assert.deepEqual(blank.cup, { top: 82, bottom: 82, handle: 60 });
    assert.deepEqual(blank.machines, ["o1-rotary", "x1-rotary"]);
    assert.deepEqual(
      (saved.missing as string[]).map((each) => each.split(":")[0]),
      ["material", "margins"],
    );
    assert.equal(blanks.list().length, 1);
    const flat = await call("save_blank", {
      name: "Untersetzer",
      width: 90,
      height: 90,
      corner: 45,
      material: birch.id,
      margins: { top: 3, right: 3, bottom: 3, left: 3 },
    });
    assert.equal((flat.blank as BlankRecord).kind, "flat");
    assert.deepEqual((flat.blank as BlankRecord).material, {
      id: birch.id,
      name: birch.name.en,
    });
    assert.deepEqual(
      (flat.missing as string[]).map((each) => each.split(":")[0]),
      ["price", "thickness"],
    );
    const block = await call("save_blank", {
      name: "Block",
      kind: "crystal",
      width: 50,
      height: 80,
      depth: 50,
      shape: "heart",
      price: 4,
    });
    assert.deepEqual(block.missing, []);
    assert.equal((block.blank as { shape?: string }).shape, "heart");
  });

  it("change one, where what isn't given stays", async () => {
    const { call, blanks } = space([
      record({
        thickness: 5,
        price: 2,
        note: "alt",
        area: [
          [
            [10, 10],
            [90, 10],
            [50, 50],
          ],
        ],
        outline: [
          [
            [0, 0],
            [100, 0],
            [50, 60],
          ],
        ],
        machines: ["x1"],
      }),
      glass({ cup: { top: 80, bottom: 80, handle: 60 } }),
    ]);
    await call("save_blank", { id: "slate", name: "Schiefer neu", price: 0 });
    const slate = blanks.find("slate");
    assert.equal(slate?.name, "Schiefer neu");
    assert.equal(slate?.price, undefined);
    assert.equal(slate?.note, "alt");
    assert.deepEqual(slate?.machines, ["x1"]);
    assert.ok(slate?.outline && slate.area);
    await call("save_blank", {
      id: "slate",
      corner: 4,
      margins: { top: 5, right: 5, bottom: 5, left: 5 },
      machines: ["o1"],
    });
    const square = blanks.find("slate");
    assert.equal(square?.outline, undefined);
    assert.equal(square?.area, undefined);
    assert.equal(square?.corner, 4);
    assert.deepEqual(square?.machines, ["o1"]);
    await call("save_blank", { id: "Weinglas", bottom: 70 });
    assert.deepEqual(blanks.find("glass")?.cup, {
      top: 80,
      bottom: 70,
      handle: 60,
    });
    await call("save_blank", { id: "glass", top: 75 });
    assert.equal(blanks.find("glass")?.cup?.bottom, 75);
    await call("save_blank", { id: "glass", height: 100 });
    assert.deepEqual(blanks.find("glass")?.cup, {
      top: 75,
      bottom: 75,
      handle: 60,
    });
    const block = { kind: "crystal", width: 50, height: 50, depth: 40 };
    const { blank: made } = await call("save_blank", {
      ...block,
      name: "Block",
      shape: "heart",
    });
    const { blank: usual } = await call("save_blank", {
      ...block,
      name: "Quader",
    });
    assert.equal((usual as { shape?: string }).shape, "block");
    const { blank: wider } = await call("save_blank", {
      id: (made as BlankRecord).id,
      width: 60,
    });
    assert.deepEqual(wider, {
      ...(made as object),
      width: 60,
      size: "60 × 50 × 40 mm",
    });
    const only = await call("save_blank", {
      name: "Glas",
      kind: "cup",
      bottom: 70,
      height: 90,
    });
    assert.equal((only.blank as BlankRecord).cup?.top, 70);
    // As a light, it goes where lights go.
    await call("save_blank", { id: "slate", kind: "light" });
    assert.equal(blanks.find("slate")?.kind, "light");
  });

  it("start from the drawing, and take outlines of it", async () => {
    const { call } = space([]);
    const whole = await call("save_blank", {
      name: "Platte",
      fromDrawing: true,
    });
    assert.equal((whole.blank as BlankRecord).width, 300);
    assert.deepEqual((whole.blank as BlankRecord).machines, ["x1"]);
    const shaped = await call("save_blank", {
      name: "Scan",
      outlineFrom: ["shape"],
    });
    assert.equal((shaped.blank as BlankRecord).width, 40);
    assert.equal((shaped.blank as BlankRecord).height, 30);
    const area = await call("save_blank", {
      name: "Feld",
      width: 100,
      height: 60,
      areaFrom: ["shape"],
    });
    assert.deepEqual((area.blank as { area?: unknown }).area, {
      x: 20,
      y: 20,
      width: 40,
      height: 30,
    });
    await assert.rejects(
      call("save_blank", {
        name: "Zu weit",
        width: 100,
        height: 60,
        areaFrom: ["far"],
      }),
      /areaFrom reach beyond the blank, 100 × 60 mm/,
    );
  });

  it("refuse what is no blank, with what to give instead", async () => {
    const { call, blanks } = space();
    const refused: readonly [object, RegExp][] = [
      [{ width: 100, height: 60 }, /needs a name/],
      [{ name: "Schiefer PROBE", width: 9, height: 9 }, /give its id, slate/],
      [{ name: "Becher", kind: "cup", height: 90 }, /A cup needs top/],
      [{ name: "Block", kind: "crystal", width: 50 }, /A crystal needs/],
      [{ name: "Platte", width: 100 }, /A flat piece needs/],
      [
        { name: "Platte", width: 100, height: 60, link: "http://shop.example" },
        /no https address/,
      ],
      [
        { name: "Platte", width: 100, height: 60, machines: ["o1-rotary"] },
        /A flat goes on .*, not on o1-rotary/,
      ],
      [
        {
          name: "Platte",
          width: 100,
          height: 60,
          margins: { top: 40, bottom: 40 },
        },
        /margins leave nothing/,
      ],
      [
        { name: "Platte", width: 100, height: 60, photo: "C:/bild.png" },
        /no pictures of the chat/,
      ],
    ];
    for (const [args, message] of refused) {
      await assert.rejects(call("save_blank", args), message);
    }
    assert.equal(blanks.list().length, 2);
  });

  it("take a picture of the chat as its small photo", async () => {
    const pictured = (small: Uint8Array | null) =>
      space([], {
        attachment: () => new Uint8Array([1]),
        styleSmall: () => small,
      } as Partial<Workspace>);
    const args = { name: "Platte", width: 100, height: 60, photo: "bild.png" };
    const good = pictured(new Uint8Array([255, 216]));
    const { blank } = await good.call("save_blank", args);
    assert.equal((blank as { photo?: boolean }).photo, true);
    assert.equal(good.blanks.list()[0]?.photo, "data:image/jpeg;base64,/9g=");
    for (const small of [null, new Uint8Array(MAX_BLANK_PHOTO)]) {
      await assert.rejects(
        pictured(small).call("save_blank", args),
        /can't be made a small photo/,
      );
    }
  });

  it("delete one for good", async () => {
    const { call, blanks, workspace } = space();
    // Only once the user agreed, whom a client without a window can't ask.
    await assert.rejects(
      call("delete_blank", { blank: "Schiefer" }),
      /they kept it/,
    );
    const asked: string[] = [];
    Object.assign(workspace, {
      confirmDelete: async (what: string) => asked.push(what) > 0,
    });
    assert.deepEqual(await call("delete_blank", { blank: "Schiefer" }), {
      deleted: "Schiefer Probe",
    });
    assert.deepEqual(
      blanks.list().map(({ id }) => id),
      ["glass"],
    );
  });
});

describe("short requests about blanks", () => {
  const shelf = [
    record({ note: "Rand brüchig", margins: { top: 5 } }),
    glass(),
    glass({ id: "glass-2", name: "Weinglas 500 ml" }),
  ];
  const asked = (prompt: string, blanks = shelf) =>
    blankRequestOf(prompt, () => blanks);

  it("take the one that is named", () => {
    for (const prompt of [
      "Nimm den Rohling Weinglas 350 ml",
      "Bitte nimm mal meinen Rohling „Weinglas 350ml“.",
      "nimm mein Weinglas 350 ml",
      "take my blank Weinglas 350 ml, please".replace(",", ""),
      "Use the blank Weinglas 350",
    ]) {
      const request = asked(prompt);
      assert.equal(request?.tool, "use_blank", prompt);
      assert.deepEqual(request?.input, { blank: "glass" }, prompt);
    }
  });

  it("leave to the agent what could mean another thing", () => {
    for (const prompt of [
      "Nimm den Rohling Weinglas",
      "Nimm den Rohling Becher",
      "Nimm mein Weinglas 350",
      "Nimm mein Logo",
      "Nimm eine andere Schrift",
      "Nimm den Rohling Weinglas 350 ml und schreibe Anna auf die Vorderseite davon",
      "Was für Rohlinge soll ich kaufen?",
      "",
    ]) {
      assert.equal(asked(prompt), null, prompt);
    }
  });

  it("list them all", () => {
    for (const prompt of [
      "Welche Rohlinge habe ich?",
      "Zeig mir meine Rohlinge",
      "What blanks do I have?",
      "list my blanks",
    ]) {
      const request = asked(prompt);
      assert.equal(request?.tool, "list_blanks", prompt);
      assert.equal(request?.blanks?.[0]?.id, "slate");
    }
  });

  it("answer in the words of the window", () => {
    const take = asked("Nimm den Rohling Schiefer Probe");
    assert.ok(take);
    assert.equal(
      localAnswer("de", take, {}),
      "Die Zeichnung ist jetzt für Schiefer Probe: 100 × 60 mm.\n\nDie gestrichelte Linie zeigt, wo er bedruckt werden darf.\n\nRand brüchig",
    );
    const other = asked("Take the blank Weinglas 350 ml");
    assert.ok(other);
    assert.equal(
      blankAnswer("en", other),
      "The drawing is for Weinglas 350 ml now: Ø 64/80 × 95 mm.",
    );
    const all = asked("Welche Rohlinge habe ich?");
    assert.ok(all);
    assert.equal(
      localAnswer("de", all, {}),
      "Deine Rohlinge:\n\n- Schiefer Probe: 100 × 60 mm\n- Weinglas 350 ml: Ø 64/80 × 95 mm\n- Weinglas 500 ml: Ø 64/80 × 95 mm",
    );
    const none = asked("list my blanks", []);
    assert.ok(none);
    assert.match(blankAnswer("de", none), /noch keine/);
    const many = asked(
      "list my blanks",
      Array.from({ length: 25 }, (_, at) => record({ id: `s-${at}` })),
    );
    assert.ok(many);
    assert.match(blankAnswer("de", many), /- und 5 weitere$/);
    assert.match(
      blankAnswer("de", { tool: "list_blanks", input: {}, picture: null }),
      /noch keine/,
    );
  });
});

describe("the blanks of the window", () => {
  function app(tab: number | null = 1) {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const sent: [string, unknown][] = [];
    const history = new History(drawn());
    const opened: unknown[] = [];
    startBlanks(
      {
        electron: {
          ipcMain: {
            handle: (name: string, run: (...args: unknown[]) => unknown) =>
              handlers.set(name, run),
          },
        },
        shelves: new Shelves(null),
        history,
        materials: { list: () => MATERIALS },
        appWindows: () => [
          {
            webContents: {
              send: (name: string, value: unknown) => sent.push([name, value]),
            },
          },
        ],
        current: { locale: "de", settings: DEFAULT_SETTINGS },
      } as never,
      { changed: () => {} } as never,
      {
        tabbed: {
          open: async (load: (place: () => unknown) => Promise<unknown>) => {
            opened.push(await load(() => tab !== null));
            return tab !== null;
          },
        },
      } as never,
    );
    const call = async (name: string, ...args: unknown[]) =>
      handlers.get(name)?.({}, ...args);
    return { call, sent, history, opened };
  }

  it("keeps a new one with an id of its own, and tells each window", async () => {
    const { call, sent } = app();
    const { id: _, ...fresh } = record();
    const saved = (await call("blank-save", fresh)) as BlankRecord;
    assert.match(saved.id, /^[\w-]{36}$/);
    assert.deepEqual(await call("blanks"), [saved]);
    assert.deepEqual(sent, [["blanks-changed", [saved]]]);
    const again = (await call("blank-save", {
      ...saved,
      price: 3,
    })) as BlankRecord;
    assert.equal(again.id, saved.id);
    assert.ok(
      ((await call("blank-save", null)) as { refused: string }).refused,
    );
    await call("blank-delete", saved.id);
    assert.deepEqual(await call("blanks"), []);
  });

  it("takes one for the drawing that shows, or for a new one", async () => {
    const { call, history, opened } = app();
    await call("blank-save", record());
    assert.equal(await call("blank-take", "none"), false);
    assert.equal(await call("blank-take", "slate"), true);
    assert.equal(history.document.blank?.id, "slate");
    assert.equal(history.steps.at(-1)?.author.kind, "user");
    assert.equal(await call("blank-take", "slate", true), true);
    assert.deepEqual(opened, [true]);
    const full = app(null);
    await full.call("blank-save", record());
    assert.equal(await full.call("blank-take", "slate", true), false);
    assert.equal(full.history.document.blank, undefined);
  });
});
