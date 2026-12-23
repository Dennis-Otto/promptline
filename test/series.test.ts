import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import type {
  Document,
  DrawObject,
  Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  filled,
  MAX_SERIES,
  placeholders,
  seriesCopies,
  seriesEdit,
  seriesRows,
} from "../src/shared/document/series.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

/** The welcome drawing on a large artboard, its title saying {Name} and {Ort}, the star on the frame. */
function plate(): Document {
  return applyAll(welcomeDocument(), [
    { type: "set-artboard", artboard: { width: 1000, height: 1000 } },
    { type: "update-object", id: "title", patch: { text: "{Name} aus {Ort}" } },
    {
      type: "update-object",
      id: "star",
      patch: { follows: { id: "frame", side: 0, at: 0.5 } },
    },
  ]).document;
}

const outline = (object: TextObject, words: string) =>
  `M0 0 L${words.length} ${object.fontSize}`;

describe("a series of a design", () => {
  it("finds the placeholders of its texts", () => {
    assert.deepEqual(placeholders(plate(), ["title", "frame"]), [
      "Name",
      "Ort",
    ]);
    assert.deepEqual(placeholders(plate(), ["frame"]), []);
    assert.equal(
      filled("{Name} aus {Ort} {Fehlt}", { Name: "Anna", Ort: "Köln" }),
      "Anna aus Köln {Fehlt}",
    );
  });

  it("reads a list of names, or a table whose first line names the columns", () => {
    assert.deepEqual(seriesRows(" Anna \n\nBen\r\n", ["Name"]), [
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
    assert.deepEqual(seriesRows("Name;Ort\nAnna;Köln\nBen", ["Name", "Ort"]), [
      { Name: "Anna", Ort: "Köln" },
      { Name: "Ben", Ort: "" },
    ]);
    assert.deepEqual(seriesRows("Name\tOrt\nAnna\tKöln", ["Ort"]), [
      { Name: "Anna", Ort: "Köln" },
    ]);
    assert.deepEqual(seriesRows("Order,Item\n1,Plate", ["Name"]), [
      { Name: "Order,Item" },
      { Name: "1,Plate" },
    ]);
    // An empty first cell copied from a spreadsheet stays empty.
    assert.deepEqual(seriesRows("Name\tOrt\n\tKöln\r\n", ["Name"]), [
      { Name: "", Ort: "Köln" },
    ]);
    assert.deepEqual(seriesRows("\tAnna\n\tBen", ["Name"]), [
      { Name: "Anna" },
      { Name: "Ben" },
    ]);
    assert.deepEqual(seriesRows("Anna", []), [{ Name: "Anna" }]);
    // A cell that holds the separator stands in quotes, as a spreadsheet writes it.
    assert.deepEqual(seriesRows('Name,"Note"\n"Smith, Jo",x', ["Name"]), [
      { Name: "Smith, Jo", Note: "x" },
    ]);
    assert.deepEqual(seriesRows("", ["Name"]), []);
  });

  it("fills the design and a copy for each other line, each a group, nested", () => {
    const document = plate();
    const design = ["frame", "star", "title"];
    const made = seriesEdit(
      document,
      design,
      [
        { Name: "Anna", Ort: "Köln" },
        { Name: "Ben", Ort: "Bonn" },
      ],
      outline,
    );
    assert.equal(made.label, "Make a series of 2");
    assert.equal(stepLabel(made.label, "de"), "Serie von 2 erstellen");
    assert.equal(
      stepLabel("Make a series of 1 name", "de"),
      "Serie mit 1 Namen erstellen",
    );
    assert.equal(
      stepLabel("Make a series of 12 names", "de"),
      "Serie mit 12 Namen erstellen",
    );
    const series = applyAll(document, made.operations).document;
    const texts = Object.values(series.objects).filter(
      (each): each is TextObject => each.kind === "text",
    );
    assert.deepEqual(texts.map((each) => each.text).sort(), [
      "Anna aus Köln",
      "Ben aus Bonn",
    ]);
    assert.ok(texts.every((each) => each.d?.startsWith("M0 0 L")));
    assert.deepEqual(
      Object.values(series.groups ?? {}).map((group) => group.name),
      ["1: Anna Köln", "2: Ben Bonn"],
    );
    // The copy of the star follows the copy of the frame.
    const copied = Object.values(series.objects).find(
      (each) => each.name === "Star 2",
    );
    assert.equal(
      copied?.follows?.id,
      Object.values(series.objects).find((each) => each.name === "Frame 2")?.id,
    );
    assert.equal(made.left, 0);
  });

  it("keeps a series of one line in one piece, as its group is all there is then", () => {
    const document = plate();
    const made = seriesEdit(
      document,
      ["frame", "star", "title"],
      [{ Name: "Anna", Ort: "Köln" }],
      outline,
    );
    const series = applyAll(document, made.operations).document;
    const moved = ["frame", "title"].map((id) => {
      const of = (each: Document) =>
        (each.objects[id] as DrawObject).transform.slice(4);
      const from = of(document);
      return of(series).map((value, at) =>
        Math.round((value - (from[at] as number)) * 1000),
      );
    });
    assert.deepEqual(moved[1], moved[0]);
  });

  it("keeps the ids of copies of one kind apart, and names a line without values by its number", () => {
    const document = applyAll(plate(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: {
          ...(plate().objects.frame as DrawObject),
          id: "rim",
          name: "Rim",
          centres: { id: "frame" },
        } as DrawObject,
      },
    ]).document;
    const made = seriesEdit(
      document,
      ["frame", "rim"],
      [{ Name: "" }, { Name: "B" }],
      outline,
    );
    const series = applyAll(document, made.operations).document;
    const rects = Object.values(series.objects).filter(
      (each) => each.kind === "rect",
    );
    assert.equal(new Set(rects.map((each) => each.id)).size, 4);
    assert.deepEqual(
      Object.values(series.groups ?? {}).map((group) => group.name),
      ["1: 1", "2: B"],
    );
    const rim = rects.find((each) => each.name === "Rim 2");
    assert.equal(
      rim?.centres?.id,
      rects.find((each) => each.name === "Frame 2")?.id,
    );
    // A text without a placeholder stays as it is. The star follows a frame outside the
    // design, which would hold each copy at one place: the copies let go of it.
    const fixed = applyAll(document, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          ...(document.objects.title as DrawObject),
          id: "fixed",
          name: "Fixed",
          text: "Fest",
        } as DrawObject,
      },
    ]).document;
    const kept = applyAll(
      fixed,
      seriesEdit(
        fixed,
        ["fixed", "star"],
        [{ Name: "A" }, { Name: "B" }],
        outline,
      ).operations,
    ).document;
    const copies = Object.values(kept.objects);
    assert.ok(
      copies
        .filter((each) => each.name.startsWith("Fixed"))
        .every((each) => each.kind === "text" && each.text === "Fest"),
    );
    assert.equal(kept.objects.star?.follows?.id, "frame");
    assert.equal(
      copies.find((each) => each.name === "Star 2")?.follows,
      undefined,
    );
    // A design without a size nests nothing.
    const bare = applyAll(document, [
      { type: "update-object", id: "title", patch: { d: undefined } },
    ]).document;
    const words = seriesEdit(
      bare,
      ["title"],
      [{ Name: "A" }, { Name: "B" }],
      () => null,
    );
    assert.equal(words.left, 0);
  });

  it("gives each copy the next free id of its kind, beside those of other objects, layers and groups", () => {
    const base = plate();
    const frame = base.objects.frame as DrawObject;
    const layer = base.layers[0] as Document["layers"][number];
    // rect-2 is an object and rect-4 a layer already, and group-1 a group.
    const document: Document = {
      ...base,
      objects: { ...base.objects, "rect-2": { ...frame, id: "rect-2" } },
      groups: { "group-1": { id: "group-1", name: "Mine" } },
      layers: [
        { ...layer, objects: [...layer.objects, "rect-2"] },
        ...base.layers.slice(1),
        { ...layer, id: "rect-4", objects: [] },
      ],
    };
    const before = structuredClone(document);
    const made = seriesCopies(
      document,
      ["frame"],
      ["A", "B", "C", "D"].map((Name) => ({ Name })),
      () => null,
    );
    assert.deepEqual(made.copies, [
      ["frame"],
      ["rect-1"],
      ["rect-3"],
      ["rect-5"],
    ]);
    assert.deepEqual(Object.keys(made.working.groups ?? {}), [
      "group-1",
      "group-2",
      "group-3",
      "group-4",
      "group-5",
    ]);
    // The drawing that it gives is the one that its operations make, and the one that
    // it was given stays as it was, as do the layers that took no copy.
    assert.deepEqual(
      applyAll(document, made.operations).document,
      made.working,
    );
    assert.deepEqual(document, before);
    assert.equal(made.working.layers.at(-1), document.layers.at(-1));
  });

  it("takes a time in the number of its copies, not in its square", () => {
    const many = applyAll(
      plate(),
      Array.from({ length: 9 }, (_, index) => ({
        type: "add-object" as const,
        layer: "layer-1",
        index: 0,
        object: {
          ...(plate().objects.frame as DrawObject),
          id: `part-${index}`,
        },
      })),
    ).document;
    const ids = Object.keys(many.objects);
    const rows = Array.from({ length: MAX_SERIES }, (_, at) => ({
      Name: `Name ${at}`,
    }));
    const spent = cpuClock();
    const made = seriesCopies(many, ids, rows, () => null);
    assert.equal(
      Object.keys(made.working.objects).length,
      ids.length * MAX_SERIES,
    );
    // Each object copied with a copy of all the others took half a minute; now it takes
    // some hundredths of a second.
    assert.ok(spent() < 5_000);
  });

  it("says what didn't fit, and needs a design and lines", () => {
    const document = plate();
    const many = Array.from({ length: 30 }, (_, at) => ({ Name: `N${at}` }));
    const made = seriesEdit(document, ["frame", "title"], many, () => null);
    assert.ok(made.left > 0);
    assert.throws(
      () => seriesEdit(document, [], [{ Name: "A" }], outline),
      /needs a design/,
    );
    assert.throws(
      () => seriesEdit(document, ["title"], [], outline),
      /needs a design/,
    );
    assert.throws(
      () =>
        seriesEdit(
          document,
          ["title"],
          Array.from({ length: MAX_SERIES + 1 }, () => ({ Name: "A" })),
          outline,
        ),
      /at most 500/,
    );
  });

  it("keeps a text that keeps to the centre of a shape on its centre, whatever the length of its words", () => {
    // A tag with its name on its middle, a name shorter and one longer than {Name}.
    const design = applyAll(welcomeDocument(), [
      { type: "set-artboard", artboard: { width: 1000, height: 1000 } },
      { type: "update-object", id: "title", patch: { text: "{Name}" } },
      {
        type: "update-object",
        id: "title",
        patch: { centres: { id: "frame", dy: 4 } },
      },
    ]).document;
    const history = new History(design);
    const made = seriesEdit(
      history.document,
      ["frame", "title"],
      seriesRows("Al\nMaximiliane", ["Name"]),
      outline,
    );
    history.commit({
      label: made.label,
      author: { kind: "user" },
      operations: made.operations,
    });
    const texts = Object.values(history.document.objects).filter(
      (each): each is TextObject => each.kind === "text" && !!each.centres,
    );
    assert.deepEqual(
      texts.map((each) => each.text),
      ["Al", "Maximiliane"],
    );
    for (const text of texts) {
      const box = boxOf(text) as NonNullable<ReturnType<typeof boxOf>>;
      const other = boxOf(
        history.document.objects[text.centres?.id as string] as DrawObject,
      ) as NonNullable<ReturnType<typeof boxOf>>;
      assert.deepEqual(text.centres, {
        id: text.centres?.id,
        dy: 4,
      });
      assert.ok(
        Math.abs(box.x + box.width / 2 - (other.x + other.width / 2)) < 1e-6,
        `${text.text} isn't on the middle of its shape`,
      );
    }
  });

  it("is offered by the inspector, and made by the agent from lines or a file", async () => {
    const document = plate();
    const bounds = () => null;
    const html = inspectorHtml(
      inspect(document, ["title"], bounds, "de"),
      "de",
    );
    assert.match(
      html,
      /data-act="series" title="Der Entwurf einmal für jeden Namen[^>]*>Serie mit Namen …</,
    );
    assert.equal(
      inspectorHtml(inspect(document, ["frame"], bounds)).includes(
        'data-act="series"',
      ),
      false,
    );
    const attached = attachedFiles(() =>
      new TextEncoder().encode("Name\nAnna\nBen\nCarla"),
    );
    attached.add("/chat/orders.csv");
    const space: Workspace = {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
      attachment: attached.read,
    };
    const tool = TOOLS.find((each) => each.name === "make_series");
    assert.ok(tool);
    assert.deepEqual(
      await tool.run(space, {
        ids: ["Title", "frame"],
        file: "/chat/orders.csv",
      } as never),
      { copies: 3, left: 0 },
    );
    assert.deepEqual(
      await tool.run(space, { ids: ["title"], lines: "Dora" } as never),
      { copies: 1, left: 0 },
    );
    // A CSV of Excel in Germany is Windows-1252: its umlauts came out as question marks.
    const excel = {
      ...space,
      history: new History(document),
      attachment: () => Buffer.from("Name;Ort\r\nMüller;Köln\r\n", "latin1"),
    };
    await tool.run(excel, { ids: ["title"], file: "excel.csv" } as never);
    assert.equal(
      (excel.history.document.objects.title as TextObject).text,
      "Müller aus Köln",
    );
    await assert.rejects(
      async () => tool.run(space, { ids: ["title"] } as never),
      /needs a design and at least one line/,
    );
    await assert.rejects(
      async () =>
        tool.run(
          { ...space, attachment: undefined } as Workspace,
          { file: "/chat/orders.csv" } as never,
        ),
      /Only the chat of Promptline sends files/,
    );
  });
});
