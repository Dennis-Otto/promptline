import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { startResults } from "../src/main/app/results.ts";
import { Shelves } from "../src/main/library/record-store.ts";
import { resultAnswer, resultRequestOf } from "../src/main/local-results.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import { MaterialStore } from "../src/main/material-store.ts";
import { argumentsOf } from "../src/main/mcp/arguments.ts";
import { MATERIAL_TOOLS } from "../src/main/mcp/material-tools.ts";
import { RESULT_TOOLS } from "../src/main/mcp/result-tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import type { Laser } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { BookedOrder, Run } from "../src/shared/orders/book.ts";
import type { WorkValues } from "../src/shared/orders/job-values.ts";
import type { OrderHere } from "../src/shared/orders/page.ts";
import type { Answers, Outcome } from "../src/shared/results/page.ts";
import type { Result } from "../src/shared/results/result.ts";
import { tempFolder } from "./temp.ts";

const cut = (power: number): WorkValues => ({
  layer: "Outline",
  process: "cut",
  module: "55@co2",
  laser: { power, speed: 12, passes: 1 },
});
const engraved: WorkValues = {
  layer: "Motif",
  process: "engrave-vector",
  module: "55@co2",
  laser: { power: 20, speed: 300, passes: 1 },
};

const said = (
  works: readonly [WorkValues, "weak" | "good" | "strong", boolean?][],
  more: Partial<Answers> = {},
): Answers => ({
  material: { id: "plywood-3", name: "" },
  device: "X1",
  note: "",
  answers: works.map(([work, verdict, next = false]) => ({
    work,
    verdict,
    next,
  })),
  ...more,
});

/** The part of the results on a library of its own, with a codec that the test answers. */
function started() {
  const folder = tempFolder("promptline-app-results-");
  const handlers = new Map<string, (...given: unknown[]) => unknown>();
  const messages: string[] = [];
  const shrunk = { sizes: [] as number[], bytes: (pixels: number) => pixels };
  const materials = new MaterialStore(null);
  const current = { locale: "en" } as Record<string, unknown>;
  const shelves = new Shelves(path.join(folder, "data"));
  const host = {
    electron: {
      ipcMain: {
        handle: (name: string, handler: (...given: unknown[]) => unknown) =>
          handlers.set(name, handler),
      },
    },
    materials,
    appWindows: () => [
      { webContents: { send: (name: string) => messages.push(name) } },
    ],
    current,
    shelves,
  };
  const { book } = startResults(
    host as never,
    { text: textOf("en") } as never,
    {
      shrink: (bytes: Uint8Array, pixels: number) => {
        shrunk.sizes.push(pixels);
        return bytes.length === 0 ? null : new Uint8Array(shrunk.bytes(pixels));
      },
    } as never,
  );
  const ask = async (name: string, ...given: unknown[]) => {
    const handler = handlers.get(name);
    assert.ok(handler, name);
    // biome-ignore lint/suspicious/noExplicitAny: each answer has a shape of its own.
    return (await handler({}, ...given)) as any;
  };
  return { ask, book, materials, messages, shrunk, current, shelves };
}

describe("the results of the app", () => {
  it("keep what the user says, and the material takes only what they agree to", async () => {
    const app = started();
    const before = app.materials.find("plywood-3").laser;
    const [first, second] = (await app.ask(
      "results-add",
      said([
        [cut(60), "weak"],
        [engraved, "good"],
      ]),
    )) as Outcome[];
    assert.equal(first?.result.name, "Birch plywood 3 mm");
    assert.equal(first?.suggestion?.laser?.power, 69);
    assert.equal(first?.keeping?.preset, null);
    assert.equal(second?.suggestion, null);
    assert.deepEqual(app.materials.find("plywood-3").laser, before);
    assert.deepEqual(app.messages, ["results-changed", "results-changed"]);
    // With the click, the material starts with the new values.
    const [taken] = (await app.ask(
      "results-add",
      said([[cut(60), "weak", true]]),
    )) as Outcome[];
    const next = { power: 69, speed: 12, passes: 1 };
    assert.deepEqual(taken?.result.kept, { laser: next });
    assert.deepEqual(app.materials.find("plywood-3").laser.cut, next);
    const all = (await app.ask("results", "plywood-3")) as Result[];
    assert.equal(all.length, 3);
    assert.equal(all[0]?.id, taken?.result.id);
    assert.equal((await app.ask("results")).length, 3);
    assert.deepEqual(await app.ask("results", "mdf-3"), []);
    // The other start of the app has them too.
    assert.equal(app.shelves.open("results", () => null).list().length, 3);
  });

  it("stand in the order that they came in, also where a quick computer keeps them within a millisecond", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 28) });
    const { book } = started();
    const job = book.add(
      said([
        [cut(60), "good"],
        [engraved, "good"],
      ]),
    );
    const next = book.add(said([[cut(70), "good"]]));
    assert.deepEqual(
      book.list().map(({ id }) => id),
      [...job, ...next].map(({ result }) => result.id).reverse(),
    );
  });

  it("keep the values of a preset in it, and good ones that the material didn't have", async () => {
    const app = started();
    const plywood = app.materials.find("plywood-3");
    app.materials.save({
      ...plywood,
      presets: {
        cut: [{ id: "fast", name: "Fast", laser: cut(80).laser as Laser }],
      },
    });
    const [preset] = (await app.ask(
      "results-add",
      said([[cut(80), "strong", true]]),
    )) as Outcome[];
    assert.deepEqual(preset?.result.kept, {
      laser: { power: 80, speed: 13, passes: 1 },
      preset: "Fast",
    });
    const [good] = (await app.ask(
      "results-add",
      said([[engraved, "good", true]]),
    )) as Outcome[];
    assert.deepEqual(good?.result.kept, { laser: engraved.laser });
    // A second time, the preset has other values already.
    assert.throws(() => app.book.keep(preset?.result.id as string), /already/);
  });

  it("say why nothing was kept", async () => {
    const app = started();
    assert.deepEqual(await app.ask("results-add", null), {
      refused: "The result couldn’t be saved.",
    });
    assert.deepEqual(
      await app.ask(
        "results-add",
        said([[cut(60), "weak"]], { material: { id: "../x", name: "x" } }),
      ),
      { refused: "The result couldn’t be saved." },
    );
    assert.deepEqual(await app.ask("result-delete", "gone"), {
      refused: "The result is no longer there.",
    });
    // A material that the library lost keeps nothing, but the result stays.
    const [lost] = (await app.ask(
      "results-add",
      said([[cut(60), "weak", true]], {
        material: { id: "mine-1", name: "Oak" },
      }),
    )) as Outcome[];
    assert.deepEqual(
      [lost?.result.name, lost?.result.kept, lost?.keeping],
      ["Oak", undefined, undefined],
    );
    assert.throws(
      () => app.book.keep(lost?.result.id as string),
      /library no longer has Oak/,
    );
    app.materials.save = () => {
      throw new Error("ENOSPC");
    };
    const full = await app.ask("results-add", said([[cut(60), "weak", true]]));
    assert.match(full.refused, /\w/);
    assert.equal(await app.ask("result-delete", lost?.result.id), null);
    assert.equal((await app.ask("results", "mine-1")).length, 0);
  });

  it("let the oldest of the same work go once there are many", async () => {
    const app = started();
    for (let count = 0; count < 41; count += 1) {
      await app.ask("results-add", said([[cut(60), "good"]]));
    }
    await app.ask("results-add", said([[engraved, "good"]]));
    assert.equal(app.book.list().length, 41);
  });

  it("make a photo small enough for the shelf", async () => {
    const app = started();
    app.shrunk.bytes = (pixels) => pixels * 200;
    const photo = await app.ask("result-photo", new Uint8Array(4));
    assert.match(photo, /^data:image\/jpeg;base64,/);
    assert.deepEqual(app.shrunk.sizes, [480, 320, 200]);
    app.shrunk.bytes = () => 100_000;
    assert.equal(await app.ask("result-photo", new Uint8Array(4)), null);
    assert.equal(await app.ask("result-photo", new Uint8Array(0)), null);
    assert.equal(await app.ask("result-photo", "bytes"), null);
  });

  it("wait a day for the user to agree to what they suggest", async () => {
    const app = started();
    const here = ["run-1", "run-2"];
    assert.equal(app.book.waiting(here), undefined);
    const [weak] = app.book.add(said([[cut(60), "weak"]], { run: "run-1" }));
    // Later ones of another project, and of no order, are none of this one's.
    app.book.add(said([[engraved, "weak"]], { run: "run-9" }));
    app.book.add(said([[engraved, "weak"]]));
    assert.equal(app.book.waiting(here), weak?.result.id);
    assert.equal(app.book.waiting([]), undefined);
    app.book.keep(weak?.result.id as string);
    assert.equal(app.book.waiting(here), undefined);
    app.book.add(said([[engraved, "good"]], { run: "run-2" }));
    assert.equal(app.book.waiting(here), undefined);
  });
});

/** The tools of an agent on the results, with a drawing and an order that ran. */
function withTools(document: Document = drawing()) {
  const app = started();
  const run = {
    id: "run-1",
    device: "X1",
    material: { id: "plywood-3", name: "Plywood 3 mm" },
    values: [cut(60), engraved],
    ran: "2026-12-20T10:00:00.000Z",
  } as unknown as Run;
  const order = { id: "order-1", runs: [run] } as unknown as BookedOrder;
  const has = { order: order as BookedOrder | undefined };
  const workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    materials: app.materials,
    results: { book: app.book },
    orders: {
      book: { orderOf: () => has.order, find: () => order },
      projectFile: () => null,
    },
  } as unknown as Workspace;
  const call = async (name: string, args: object = {}, space = workspace) => {
    const tool = [...RESULT_TOOLS, ...MATERIAL_TOOLS].find(
      (each) => each.name === name,
    );
    assert.ok(tool, name);
    return (await tool.run(
      space,
      argumentsOf(tool.input).parse(args) as never,
      // biome-ignore lint/suspicious/noExplicitAny: each answer has a shape of its own.
    )) as any;
  };
  return { ...app, workspace, call, has };
}

/** A drawing for the X1 on plywood with an outline to cut. */
function drawing(more: Partial<Document["layers"][number]> = {}): Document {
  const base = createDocument({ width: 200, height: 100, machine: "x1" });
  const [layer] = base.layers;
  assert.ok(layer);
  return {
    ...base,
    material: { id: "plywood-3", name: "Plywood 3 mm" },
    layers: [
      {
        ...layer,
        id: "outline",
        name: "Outline",
        process: "cut",
        laser: { power: 60, speed: 12, passes: 1 },
        objects: ["part"],
        ...more,
      },
    ],
    objects: {
      part: {
        id: "part",
        kind: "rect",
        name: "Part",
        transform: [1, 0, 0, 1, 20, 10],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 60,
        height: 30,
        cornerRadius: 0,
      } as DrawObject,
    },
  } as Document;
}

describe("the tools for the results", () => {
  it("keep a word on the file that ran last, and suggest what to try next", async () => {
    const { call, workspace, materials } = withTools();
    const { results } = await call("add_result", {
      verdict: "weak",
      process: "cut",
      note: "Two corners hang",
    });
    assert.equal(results.length, 1);
    const [told] = results;
    assert.deepEqual(
      [told.material, told.says, told.suggestion.laser, told.suggestion.step],
      [
        "plywood-3",
        "Not through",
        { power: 69, speed: 12, passes: 1 },
        "more-power",
      ],
    );
    assert.match(told.suggestion.keepValues, /standard values/);
    // Both the material and the drawing take it, where the user says so.
    const kept = await call("keep_values", {
      result: told.result,
      drawing: true,
    });
    assert.deepEqual(
      [kept.materialTook, kept.drawingLayers],
      [{ laser: { power: 69, speed: 12, passes: 1 }, as: "standard" }, 1],
    );
    assert.equal(workspace.history.document.layers[0]?.laser?.power, 69);
    assert.equal(materials.find("plywood-3").laser.cut?.power, 69);
    workspace.history.undo();
    assert.equal(workspace.history.document.layers[0]?.laser?.power, 60);
    const listed = await call("list_results", {});
    assert.deepEqual(
      [listed.count, listed.results[0].note, listed.proven],
      [1, "Two corners hang", []],
    );
    const gone = { result: told.result };
    await assert.rejects(call("delete_result", gone), /they kept it/);
    const deleted = await call("delete_result", gone, {
      ...workspace,
      confirmDelete: async (what) => /^Birch plywood 3 mm, 20/.test(what),
    });
    assert.equal(deleted.deleted, told.result);
    assert.equal((await call("list_results")).count, 0);
  });

  it("take good for all that ran, and ask which work was wrong", async () => {
    const { call } = withTools();
    const { results } = await call("add_result", { verdict: "good" });
    assert.deepEqual(
      results.map((each: { process: string }) => each.process),
      ["cut", "engrave-vector"],
    );
    assert.equal(results[0].suggestion, undefined);
    await assert.rejects(
      call("add_result", { verdict: "weak", run: "run-1" }),
      /Several works ran.*Cut.*Engrave.*process\.$/,
    );
    await assert.rejects(
      call("add_result", { verdict: "weak", process: "print" }),
      /no such work: it has Cut/,
    );
    // Proven values show in the library, and in the list of its results.
    const { proven } = await call("list_results", { material: "plywood-3" });
    assert.deepEqual(
      proven.map((each: { laser: Laser; times: number }) => [
        each.laser.power,
        each.times,
      ]),
      [
        [20, 1],
        [60, 1],
      ],
    );
    const { materials } = await call("list_materials");
    const plywood = materials.find(
      (each: { id: string }) => each.id === "plywood-3",
    );
    assert.equal(plywood.proven.length, 2);
    assert.equal(
      materials.find((each: { id: string }) => each.id === "mdf-3").proven,
      undefined,
    );
  });

  it("go by the drawing or by the values that the user names, without an order", async () => {
    const { call, has, workspace } = withTools();
    has.order = undefined;
    const drawn = await call("add_result", { verdict: "strong" });
    assert.equal(drawn.results[0].suggestion.step, "faster");
    // What the user says of values of their own, on a material of its own.
    const named = await call("add_result", {
      verdict: "good",
      material: "mdf-3",
      values: { process: "score", laser: { power: 10, speed: 50, passes: 1 } },
    });
    assert.deepEqual(
      [named.results[0].material, named.results[0].device],
      ["mdf-3", "X1"],
    );
    const keeps = await call("keep_values", {
      result: named.results[0].result,
    });
    assert.equal(keeps.drawingLayers, undefined);
    assert.deepEqual(keeps.materialTook.laser, {
      power: 10,
      speed: 50,
      passes: 1,
    });
    // A drawing of another material takes nothing.
    const other = await call("add_result", {
      verdict: "weak",
      material: "mdf-3",
      values: { process: "cut", laser: { power: 70, speed: 12, passes: 1 } },
    });
    const kept = await call("keep_values", {
      result: other.results[0].result,
      drawing: true,
    });
    assert.equal(kept.drawingLayers, 0);
    await assert.rejects(
      call("add_result", { verdict: "good", run: "run-1" }),
      /No file of this order ran/,
    );
    const { orders: _, ...without } = workspace;
    assert.equal(
      (await call("add_result", { verdict: "good" }, without as Workspace))
        .results.length,
      1,
    );
    const bare = {
      ...without,
      history: new History(createDocument()),
    } as Workspace;
    await assert.rejects(
      call("add_result", { verdict: "good" }, bare),
      /which material/,
    );
    await assert.rejects(
      call("add_result", { verdict: "good", material: "mdf-3" }, bare),
      /none that anybody knows/,
    );
    const { results: __, ...none } = workspace;
    await assert.rejects(
      call("list_results", {}, none as Workspace),
      /keeps no results/,
    );
  });

  it("name two works of one kind with their values, and what a named order ran", async () => {
    const [outline] = drawing().layers;
    assert.ok(outline);
    const { call, has } = withTools({
      ...drawing(),
      layers: [
        outline,
        {
          ...outline,
          id: "holes",
          name: "Holes",
          laser: { power: 50, speed: 12, passes: 1 },
          objects: ["hole"],
        },
      ],
      objects: {
        ...drawing().objects,
        hole: { ...drawing().objects.part, id: "hole" } as DrawObject,
      },
    });
    has.order = undefined;
    await assert.rejects(
      call("add_result", { verdict: "weak", process: "cut" }),
      /Outline: .*60 %.*Holes: .*50 %.*or its values\.$/,
    );
    const named = await call("add_result", { verdict: "good", order: "12" });
    assert.equal(named.results.length, 2);
  });

  it("say what else is known of a result", async () => {
    const { call, book } = withTools();
    // The third time in the same direction, a material test tells more.
    const photo = "data:image/jpeg;base64,AA==";
    for (let count = 0; count < 2; count += 1) {
      book.add(said([[cut(60), "weak"]], { photo }));
    }
    const { results } = await call("add_result", {
      verdict: "weak",
      process: "cut",
    });
    assert.equal(results[0].suggestion.materialTestTellsMore, true);
    assert.match(resultAnswer("en", { results }), /third time/);
    const listed = await call("list_results", { limit: 2 });
    assert.deepEqual(
      [listed.count, listed.results.length, listed.results[1].hasPhoto],
      [3, 2, true],
    );
    // A print has no values of a laser to prove.
    book.add(
      said([[{ layer: "", process: "engrave-raster" }, "good"]], {
        device: "O1",
      }),
    );
    const { proven } = await call("list_results");
    assert.deepEqual(
      [proven[0].device, proven[0].laser, proven[0].module],
      ["O1", undefined, undefined],
    );
  });

  it("give the pressure of a blade to the drawing alone", async () => {
    const { laser: _, ...layer } = drawing()
      .layers[0] as Document["layers"][number];
    const blade: Document = {
      ...drawing(),
      artboard: { ...drawing().artboard, machine: "c1" },
      layers: [
        {
          ...layer,
          c1: { tool: "fine-cut", pressure: 100, speed: 20, passes: 1 },
        },
      ],
    } as Document;
    const { call, has, workspace } = withTools(blade);
    has.order = undefined;
    const { results } = await call("add_result", { verdict: "weak" });
    assert.equal(results[0].suggestion.c1.pressure, 110);
    assert.equal(results[0].suggestion.keepValues, undefined);
    assert.match(resultAnswer("en", { results }), /little more pressure/);
    await assert.rejects(
      call("keep_values", { result: results[0].result }),
      /only values of the laser/,
    );
    await call("keep_values", { result: results[0].result, drawing: true });
    assert.equal(workspace.history.document.layers[0]?.c1?.pressure, 110);
  });
});

describe("a word on a job in the chat", () => {
  const here = {
    id: "order-1",
    number: "1",
    name: "Sign",
    state: "making",
    untold: { id: "run-1", name: "Sign" },
  } as OrderHere;
  const asks = (prompt: string, order: OrderHere | null = here) =>
    resultRequestOf(prompt, order, "r-1");

  it("is kept here where it is plain", () => {
    const told = (verdict: string, process?: string) => ({
      tool: "add_result",
      input: {
        verdict,
        order: "order-1",
        run: "run-1",
        note: "",
        ...(process ? { process } : {}),
      },
      picture: null,
    });
    assert.deepEqual(asks("Ist gut geworden!"), told("good"));
    assert.deepEqual(
      asks("Die Gravur ist zu dunkel geworden"),
      told("strong", "engrave"),
    );
    assert.deepEqual(
      asks("The engraving is a bit too light."),
      told("weak", "engrave"),
    );
    assert.deepEqual(asks("Nicht durch"), told("weak", "cut"));
    assert.deepEqual(asks("Der Druck ist zu blass"), told("weak", "print"));
    assert.deepEqual(asks("Beim nächsten Mal so"), {
      tool: "keep_values",
      input: { result: "r-1", drawing: false },
      picture: null,
    });
    // Anything else, or without a job that waits, means something else.
    for (const other of [
      "Zu dunkel",
      "Ist die Gravur zu dunkel?",
      "Ist die Gravur zu dunkel",
      "Ist das nicht durch",
      "Gut geworden?",
      "Is the engraving too dark?",
      "Das Bild ist zu dunkel",
      "Gravur und Schnitt zu dunkel",
      "Mach die Gravur dunkler",
      "Die Gravur ist zu dunkel, mach sie im nächsten Entwurf bitte viel heller",
    ]) {
      assert.equal(asks(other), null, other);
    }
    assert.equal(asks("Ist gut geworden", null), null);
    assert.equal(resultRequestOf("Next time like this", here, undefined), null);
  });

  it("is answered in the language of the user", async () => {
    const { call } = withTools();
    const weak = await call("add_result", { verdict: "weak", process: "cut" });
    const local = { tool: "add_result", input: {}, picture: null } as const;
    const answer = localAnswer("de", local, weak);
    assert.match(
      answer,
      /^Notiert: Schneiden: Nicht durch\. Vorschlag: .*69 %.* statt .*60 %/,
    );
    assert.match(answer, /Mehr Leistung.*Beim nächsten Mal so.*Birch plywood/);
    const kept = await call("keep_values", { result: weak.results[0].result });
    assert.match(
      resultAnswer("en", kept),
      /^Birch plywood 3 mm starts with .*69 %.* next time\.$/,
    );
    const good = await call("add_result", { verdict: "good" });
    assert.match(resultAnswer("en", good), /^- Noted: Cut: Good\.\n- Noted/);
    // Values that contradict each other have only words.
    const odd = await call("add_result", {
      verdict: "strong",
      values: { process: "cut", laser: { power: 50, speed: 12, passes: 1 } },
    });
    const words = resultAnswer("en", odd);
    assert.match(words, /contradicts an earlier result/);
    assert.doesNotMatch(words, /Suggestion|Next time/);
    // The middle knows when the other side ran.
    const middle = await call("add_result", {
      verdict: "strong",
      values: { process: "cut", laser: { power: 90, speed: 12, passes: 1 } },
    });
    assert.match(
      resultAnswer("en", middle),
      /The middle: .*Suggestion|Suggestion/,
    );
  });
});
