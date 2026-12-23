import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { mainFont, mainFontBytes } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inProcessThread, Nesting } from "../src/main/nesting.ts";
import { personalFonts, planOf, windowAskOf } from "../src/main/personalize.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Text as TextObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { personalRequest } from "../src/shared/document/personalize.ts";
import type { Point } from "../src/shared/document/region.ts";
import { textOutline } from "../src/shared/document/text.ts";

const LINE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A text of a family at a place, with its outline in Inter. */
function words(
  id: Id,
  text: string,
  more: Partial<TextObject> = {},
): TextObject {
  return {
    id,
    name: id === "name" ? "Name" : id,
    kind: "text",
    transform: [1, 0, 0, 1, 46, 54],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    text,
    fontFamily: "Inter",
    fontSize: 10,
    d: textOutline(mainFont(), text, 10) as string,
    ...more,
  };
}

/** A bauble: a ball and a name in a group "Muster", on an artboard of 300 × 200 mm. */
function bauble(extra: readonly DrawObject[] = []): Document {
  const ball: DrawObject = {
    id: "ball",
    name: "Kugel",
    kind: "ellipse",
    transform: [1, 0, 0, 1, 60, 60],
    style: LINE,
    process: null,
    radiusX: 30,
    radiusY: 30,
    group: "g",
  };
  return applyAll(createDocument({ width: 300, height: 200 }), [
    { type: "add-group", group: { id: "g", name: "Muster" } },
    ...[ball, { ...words("name", "Anna"), group: "g" }, ...extra].map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

/** A workspace of the chat on a drawing. */
function workspace(document: Document, more: Partial<Workspace> = {}) {
  return {
    history: new History(document),
    client: "Claude Code",
    changed: () => {},
    ...more,
  } as Workspace;
}

const tool = TOOLS.find((each) => each.name === "personalize_design");

/** Runs the tool with an input as the chat sends it. */
function personalize(space: Workspace, input: Record<string, unknown>) {
  assert.ok(tool);
  return tool.run(space, input as never) as Promise<Record<string, unknown>>;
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

describe("a series of names from the main process", () => {
  it("brings the fonts that the worker can't find by itself", async () => {
    const document = bauble([
      words("place", "Köln", { fontFamily: "Probe Sans" }),
      words("date", "Datum", { fontFamily: "Probe Sans" }),
      words("line", "Linie", { fontFamily: "Hershey Sans" }),
      words("kept", "Kept", { fontFamily: "Kept" }),
    ]);
    const kept = applyAll(document, [
      {
        type: "set-font",
        family: "Kept",
        font: {
          family: "Kept",
          src: `data:font/woff;base64,${Buffer.from(mainFontBytes()).toString("base64")}`,
        },
      },
    ]).document;
    const request = {
      design: ["name", "place", "date", "line", "kept"],
      texts: {
        name: "Name",
        place: "Ort",
        date: "Datum",
        line: "Linie",
        kept: "Kept",
      },
      rows: [{ Name: "Ben", Ort: "Bonn", Datum: "1", Linie: "x", Kept: "y" }],
    };
    let asked = 0;
    const fonts = await personalFonts(kept, request, async (family) => {
      asked += 1;
      return family === "Probe Sans" ? new Uint8Array([7]) : null;
    });
    assert.deepEqual(Object.keys(fonts), ["Inter", "Probe Sans"]);
    assert.equal(fonts.Inter, mainFontBytes());
    assert.equal(asked, 1);
    await assert.rejects(
      personalFonts(kept, request, async () => null),
      /There is no font Probe Sans/,
    );
    await assert.rejects(
      personalFonts(kept, request),
      /There is no font Probe Sans/,
    );
    // The plan comes from the work thread, in those fonts.
    const plan = await planOf(
      inlineWork,
      document,
      personalRequest(document, {
        design: ["name"],
        rows: [{ Name: "Ben" }, { Name: "Maximiliane-Sophie" }],
      }),
    );
    assert.deepEqual(
      plan.map((line) => line.name),
      ["Ben", "Maximiliane-Sophie"],
    );
  });

  it("reads what the window asks, and nothing that is no such thing", () => {
    assert.deepEqual(
      windowAskOf({ design: ["name", 3], rows: [{ Name: "Ben" }] }),
      { design: ["name"], rows: [{ Name: "Ben" }], layout: "nest" },
    );
    assert.deepEqual(
      windowAskOf({
        design: ["name"],
        text: "name",
        rows: [{ Name: "Ben" }],
        texts: { name: "Name" },
        fit: { kind: "box", width: 40 },
        layout: "rows",
      }),
      {
        design: ["name"],
        text: "name",
        rows: [{ Name: "Ben" }],
        texts: { name: "Name" },
        fit: { kind: "box", width: 40 },
        layout: "rows",
      },
    );
    const fit = (raw: unknown) =>
      windowAskOf({ design: ["name"], rows: [{ Name: "Ben" }], fit: raw })
        ?.fit ?? null;
    assert.deepEqual(fit({ kind: "none" }), { kind: "none" });
    assert.deepEqual(fit({ kind: "box" }), { kind: "box", width: undefined });
    assert.deepEqual(fit({ kind: "shape", shape: "ball", margin: 2 }), {
      kind: "shape",
      shape: "ball",
      margin: 2,
    });
    for (const wrong of [
      null,
      { kind: "box", width: 0 },
      { kind: "box", width: "40" },
      { kind: "shape" },
      { kind: "shape", shape: "ball", margin: -1 },
      { kind: "round" },
    ]) {
      assert.equal(fit(wrong), null, JSON.stringify(wrong));
    }
    for (const wrong of [
      undefined,
      null,
      { design: "name", rows: [{ Name: "Ben" }] },
      { design: [], rows: [{ Name: "Ben" }] },
      { design: ["name"], rows: "Ben" },
      { design: ["name"], rows: [] },
      { design: ["name"], rows: [null] },
      { design: ["name"], rows: [["Ben"]] },
      { design: ["name"], rows: [{ Name: 3 }] },
      { design: ["name"], rows: [{ Name: "Ben" }], texts: "Name" },
      { design: ["name"], rows: [{ Name: "Ben" }], text: 3 },
      { design: ["name"], rows: [{ Name: "Ben" }], layout: "spiral" },
    ]) {
      assert.equal(windowAskOf(wrong), null, JSON.stringify(wrong));
    }
  });

  it("is a tool of the chat, which first says what becomes of the names", async () => {
    const space = workspace(bauble());
    const before = space.history.document;
    const preview = await personalize(space, {
      template: ["Muster"],
      names: ["Anna", "Ben", "Maximiliane-Sophie", "Łukasz"],
      preview: true,
    });
    assert.deepEqual(preview, {
      names: 4,
      shrunk: [
        {
          name: "Maximiliane-Sophie",
          percent: (preview.shrunk as { percent: number }[])[0]?.percent,
        },
      ],
      missing: [{ name: "Łukasz", characters: "Ł" }],
      unfitted: [],
    });
    assert.equal(space.history.document, before);
    assert.equal(space.history.steps.length, 0);
    // In the work thread where the app has one, and in the fonts of this computer.
    let worked = 0;
    const asked: string[] = [];
    const inProbe = applyAll(bauble(), [
      {
        type: "update-object",
        id: "name",
        patch: { fontFamily: "Probe Sans" },
      },
    ]).document;
    const fonted = workspace(inProbe, {
      work: {
        run: (job: string, input: unknown) => {
          worked += 1;
          return inlineWork.run(job as "personalPlan", input as never);
        },
      } as Workspace["work"],
      fonts: {
        families: async () => [],
        bytes: async (family) => {
          asked.push(family);
          return mainFontBytes();
        },
      },
    });
    await personalize(fonted, {
      template: ["Name"],
      text: "Name",
      names: ["Ben"],
      fit: "shape",
      preview: true,
    });
    assert.equal(worked, 1);
    assert.deepEqual(asked, ["Probe Sans"]);
  });

  it("makes the series as one step, nested onto the plates, each copy and way shown", async () => {
    const looks: unknown[] = [];
    const space = workspace(bauble(), {
      progress: (look) => looks.push(look?.kind ?? null),
    });
    const made = await personalize(space, {
      template: ["Muster"],
      names: ["Anna", "Ben", "Carla"],
      fit: "shape",
      margin: 3,
    });
    assert.equal(made.names, 3);
    assert.deepEqual(
      (made.copies as { name: string }[]).map((copy) => copy.name),
      ["Anna", "Ben", "Carla"],
    );
    assert.equal(made.left, 0);
    assert.equal(made.plates, 1);
    assert.equal("unplaced" in made, false);
    assert.deepEqual(looks.slice(0, 2), ["series", "series"]);
    assert.equal(looks.at(-1), null);
    assert.deepEqual(
      space.history.steps.map((step) => step.label),
      ["Make a series of 3 names"],
    );
    // In rows at once, onto the first plate only, without a window to show it.
    const rows = workspace(bauble());
    const laid = await personalize(rows, {
      template: ["ball"],
      rows: [{ Name: "Ben" }, { Name: "Carla" }],
      columns: { Name: "Name" },
      fit: "none",
      nest: false,
      plates: false,
    });
    assert.equal(laid.left, 0);
    const wide = workspace(bauble());
    const widened = await personalize(wide, {
      template: ["ball"],
      names: ["Maximiliane-Sophie"],
      width: 50,
    });
    // A wider room shrinks it less than the width of the words of the design does.
    const percent = (widened.shrunk as { percent: number }[])[0]?.percent ?? 0;
    assert.ok(percent > 45 && percent < 60, `${percent}`);
  });

  it("reads the names from a file of the chat, and a placeholder takes them", async () => {
    const document = bauble([
      { ...words("place", "{Ort}"), group: "g" },
      {
        id: "line",
        name: "Line",
        kind: "path",
        d: "M 0 0 L 10 0",
        transform: [1, 0, 0, 1, 200, 150],
        style: LINE,
        process: null,
      },
    ]);
    // As Excel in Germany saves a CSV, in Windows-1252.
    const attached = attachedFiles(() =>
      Buffer.from("Name;Ort\nBen;Bonn\nCarla;Köln", "latin1"),
    );
    attached.add("/chat/names.csv");
    const space = workspace(document, { attachment: attached.read });
    const made = await personalize(space, {
      template: ["Muster"],
      text: "name",
      file: "/chat/names.csv",
      nest: false,
    });
    assert.equal(made.names, 2);
    const texts = Object.values(space.history.document.objects)
      .filter((object): object is TextObject => object.kind === "text")
      .map((object) => object.text);
    assert.deepEqual(texts, ["Ben", "Bonn", "Carla", "Köln"]);
    // A plain list fills the placeholder of the text that takes the names.
    const placed = workspace(
      applyAll(bauble(), [
        { type: "update-object", id: "name", patch: { text: "{Vorname}" } },
      ]).document,
    );
    const filled = await personalize(placed, {
      template: ["Muster"],
      text: "name",
      names: ["Dora"],
      nest: false,
    });
    assert.deepEqual(filled.copies, [{ name: "Dora", group: "g" }]);
    await assert.rejects(
      personalize(workspace(document), {
        template: ["Muster"],
        file: "/chat/names.csv",
      }),
      /Only the chat of Promptline sends files/,
    );
    await assert.rejects(
      personalize(workspace(document), { template: ["Muster"] }),
      /needs at least one name/,
    );
    await assert.rejects(
      personalize(workspace(document), {
        template: ["Muster"],
        text: "name",
        names: ["Ben"],
        fit: "shape",
        shape: "line",
      }),
      /Line is no closed shape/,
    );
    const loose = applyAll(document, [
      {
        type: "update-object",
        id: "name",
        patch: { transform: [1, 0, 0, 1, 250, 150] },
      },
    ]).document;
    await assert.rejects(
      personalize(workspace(loose), {
        template: ["Muster"],
        text: "name",
        names: ["Ben"],
        fit: "shape",
      }),
      /Name lies in no closed shape of the design/,
    );
  });

  it("lays each name onto a piece on the bed, and says what ended it early", async () => {
    const onBed = applyAll(bauble(), [
      {
        type: "set-bed",
        bed: {
          shown: false,
          kept: false,
          zone: [piece(100, 100, 80, 80), piece(200, 100, 80, 80)],
        },
      },
    ]).document;
    const space = workspace(onBed);
    const laid = await personalize(space, {
      template: ["Muster"],
      names: ["Anna", "Ben", "Carla"],
      onPieces: true,
    });
    assert.deepEqual(laid.unplaced, ["Carla"]);
    assert.equal(laid.empty, 0);
    assert.equal(typeof laid.smaller, "number");
    // Escape or a step of the drawing meanwhile ends it, and nothing changes.
    const nesting = new Nesting(() => inProcessThread(0, 0));
    const ended = workspace(bauble(), {
      nesting,
      progress: (look) => {
        if (look?.kind === "series" && look.made > 0) {
          nesting.cancel();
        }
      },
    });
    await assert.rejects(
      personalize(ended, {
        template: ["Muster"],
        names: ["Anna", "Ben", "Carla"],
      }),
      /The series ended before its result/,
    );
    assert.equal(ended.history.steps.length, 0);
  });
});
