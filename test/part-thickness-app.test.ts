import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleHere } from "../src/main/assemble.ts";
import { MaterialStore } from "../src/main/material-store.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import {
  fieldEdit,
  type Inspection,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  type Assembly,
  withThickness,
} from "../src/shared/document/assembly.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { DEFAULT_INK_PRICES } from "../src/shared/document/device-cost.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document, Layer } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { quoteJob, quoteOf } from "../src/shared/document/quote.ts";
import { quoteTables } from "../src/shared/quote-page.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";
import { BASE, FRONT, THICK_KIT, thickDrawing, thickKit } from "./thick-kit.ts";

function workspace(document: Document, more: Partial<Workspace> = {}) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    materials: new MaterialStore(null),
    quoteRates: () => ({
      ...DEFAULT_SETTINGS,
      machineRate: 36,
      labourRate: 24,
      jobMinutes: 15,
      quoteMargin: 30,
      vatRate: 19,
    }),
    ...more,
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
  const thick = () =>
    Object.fromEntries(
      Object.entries(space.history.document.assembly?.parts ?? {}).map(
        ([id, { thickness }]) => [id, thickness],
      ),
    );
  return { space, call, thick };
}

/** The places of the kit as place_parts takes them, without how thick each part is. */
const PLACES = THICK_KIT.map(({ id, placement }) => ({
  id,
  at: placement.at,
  facing: placement.facing,
}));

const SHEETS = [
  { thickness: BASE, plate: 2 },
  { thickness: FRONT, parts: ["front"] },
];

describe("the thickness of parts for the chat", () => {
  it("is set by place_parts for a plate or by ids, and given back with each part", async () => {
    const { call, space, thick } = workspace(thickDrawing());
    const placed = (await call("place_parts", {
      parts: PLACES,
      sheets: SHEETS,
    })) as {
      thickness: number;
      placed: { id: string; thickness?: number; box: { min: number[] } }[];
      fit?: string[];
    };
    assert.equal(placed.thickness, 3);
    assert.deepEqual(
      placed.placed.map(({ id, thickness }) => [id, thickness]),
      [
        ["base", BASE],
        ["back", undefined],
        ["left", undefined],
        ["right", undefined],
        ["front", FRONT],
      ],
    );
    assert.equal(placed.placed[0]?.box.min[2], 0);
    // Each fits: without their thicknesses, the slots of the base would hold nothing.
    assert.equal(placed.fit, undefined);
    const listed = (await call("list_parts")) as {
      parts: {
        id: string;
        placed: { thickness?: number };
        holeBoxes?: { middle: number[] }[];
      }[];
    };
    const base = listed.parts.find(({ id }) => id === "base");
    assert.equal(base?.placed.thickness, BASE);
    // The middle of a hole lies halfway through its own part.
    assert.equal(base?.holeBoxes?.[0]?.middle[2], BASE / 2);
    const plates = (await call("list_plates")) as {
      plates: { sheet?: number }[];
    };
    assert.deepEqual(
      plates.plates.map(({ sheet }) => sheet),
      [undefined, BASE, FRONT],
    );
    // A part placed again keeps its own, and one taken out and in again takes that of
    // the other parts of its plate, here none.
    await call("place_parts", { parts: [PLACES[0]], clear: true });
    assert.deepEqual(thick(), { base: BASE });
    await call("place_parts", { remove: ["base"], parts: [PLACES[4]] });
    await call("place_parts", { parts: [PLACES[0]] });
    assert.deepEqual(thick(), { front: undefined, base: undefined });
    assert.match(
      space.history.steps.at(-1)?.label ?? "",
      /^Place 1 part in 3D$/,
    );
  });

  it("changes without a new place, and goes back to that of the material", async () => {
    const { call, space, thick } = workspace(thickKit());
    const label = () => space.history.steps.at(-1)?.label;
    await call("place_parts", { sheets: [{ thickness: 6, parts: ["base"] }] });
    assert.equal(thick().base, 6);
    assert.equal(label(), "Set the thickness of 1 part in 3D");
    await call("place_parts", { sheets: [{ thickness: 4, plate: 1 }] });
    assert.equal(label(), "Set the thickness of 3 parts in 3D");
    // That of the material is none of its own, so that it follows the material.
    await call("place_parts", {
      sheets: [
        { thickness: null, parts: ["base", "left"] },
        { thickness: 3, parts: ["back"] },
      ],
    });
    assert.deepEqual(thick(), {
      base: undefined,
      back: undefined,
      left: undefined,
      right: 4,
      front: FRONT,
    });
    // The same again changes no part.
    await call("place_parts", { sheets: [{ thickness: 4, parts: ["right"] }] });
    assert.equal(label(), "Change the parts in 3D");
  });

  it("is refused for a part that isn't placed, a plate without one and a sheet without parts", async () => {
    const { call } = workspace(thickDrawing());
    const refused = (sheets: unknown[], name = "place_parts") =>
      assert.rejects(call(name, { sheets }));
    await call("place_parts", { parts: PLACES.slice(1, 2) });
    await assert.rejects(
      call("place_parts", { sheets: [{ thickness: 5, parts: ["base"] }] }),
      /The sheets name parts that aren't placed: base/,
    );
    await assert.rejects(
      call("place_parts", { sheets: [{ thickness: 5, plate: 2 }] }),
      /No part of plate 2 is placed/,
    );
    await assert.rejects(
      call("place_parts", { sheets: [{ thickness: 5 }] }),
      /Each sheet names its parts by their ids, or their plate/,
    );
    await assert.rejects(
      call("assemble_parts", { sheets: [{ thickness: 5, plate: 9 }] }),
      /No part of plate 9 is cut out/,
    );
    await refused([{ thickness: 5, parts: ["none"] }], "assemble_parts");
  });

  it("puts a kit together by assemble_parts, and counts its sheets in the model", async () => {
    const { call, thick } = workspace(thickDrawing());
    const done = (await call("assemble_parts", { sheets: SHEETS })) as {
      loose: string[];
      wrong: string[];
      model: { sheets: unknown };
    };
    assert.deepEqual(done.loose, []);
    assert.deepEqual(done.wrong, []);
    assert.deepEqual(done.model.sheets, [
      { mm: FRONT, parts: 1 },
      { mm: 3, parts: 3 },
      { mm: BASE, parts: 1 },
    ]);
    assert.equal(thick().base, BASE);
  });

  it("stays when the window assembles the parts again", async () => {
    const history = new History(thickKit());
    const outcome = await assembleHere(history, [], inlineWork, () => {});
    assert.equal(outcome, "assembled");
    const parts = (history.document.assembly as Assembly).parts;
    assert.equal(parts.base?.thickness, BASE);
    assert.equal(parts.front?.thickness, FRONT);
    history.undo();
    assert.deepEqual(history.document.assembly, thickKit().assembly);
  });
});

describe("the thickness of parts in the inspector", () => {
  const bounds = () => null;
  const shown = (
    document: Document,
    ids: string[],
    locale: "en" | "de" = "en",
  ) => inspect(document, ids, bounds, locale) as Inspection;
  const fieldOf = (...args: Parameters<typeof shown>) =>
    shown(...args).fields.find(({ key }) => key === "partThickness");
  const typed = (document: Document, ids: string[], value: string) =>
    fieldEdit(document, ids, "partThickness", value, bounds);

  it("shows for a placed part alone, empty for the thickness of the material", () => {
    const kit = thickKit();
    assert.deepEqual(fieldOf(kit, ["base"]), {
      key: "partThickness",
      label: "Thickness in 3D",
      value: "5",
      kind: "mm",
      placeholder: "As material",
    });
    assert.equal(fieldOf(kit, ["back"], "de")?.value, "");
    assert.match(
      inspectorHtml(shown(kit, ["back"], "de"), "de"),
      /Dicke in 3D<\/span><input name="partThickness" value=""[^>]*placeholder="Wie Material">/,
    );
    // Parts of several thicknesses say so.
    assert.equal(fieldOf(kit, ["base", "back"])?.value, "");
    assert.equal(fieldOf(kit, ["base", "back"])?.placeholder, "Several");
    assert.equal(fieldOf(kit, ["back", "left"])?.placeholder, "As material");
    assert.equal(fieldOf(thickDrawing(), ["base"]), undefined);
    assert.equal(fieldOf(kit, []), undefined);
  });

  it("sets it for all the selected parts as one step, and takes it away where the field is empty", () => {
    const kit = thickKit();
    const edit = typed(kit, ["back", "left"], "4,5") as Exclude<
      ReturnType<typeof fieldEdit>,
      string | null
    >;
    assert.equal(edit.label, "Set the thickness of 2 parts in 3D");
    assert.equal(
      stepLabel(edit.label, "de"),
      "Dicke von 2 Teilen in 3D setzen",
    );
    const after = applyAll(kit, edit.operations).document;
    assert.equal(fieldOf(after, ["back", "left"])?.value, "4.5");
    const back = typed(after, ["back"], " ") as Exclude<
      ReturnType<typeof fieldEdit>,
      string | null
    >;
    assert.equal(back.label, "Set the thickness of 1 part in 3D");
    assert.equal(stepLabel(back.label, "de"), "Dicke von 1 Teil in 3D setzen");
    const undone = applyAll(after, back.operations).document;
    assert.equal(undone.assembly?.parts.back?.thickness, undefined);
    assert.equal(undone.assembly?.parts.left?.thickness, 4.5);
    // The same again is no step, and what is no part of the model takes none.
    assert.equal(typed(kit, ["base"], "5"), null);
    assert.equal(typed(thickDrawing(), ["base"], "5"), null);
    assert.equal(
      typed({ ...kit, assembly: { parts: {} } }, ["base"], "5"),
      null,
    );
  });

  it("says what it takes", () => {
    for (const wrong of ["0", "-2", "501", "thick"]) {
      assert.equal(
        typed(thickKit(), ["base"], wrong),
        "A part is more than 0 and at most 500 mm thick. Left empty, it is as thick as the material.",
      );
    }
  });

  it("leaves a box of the generator to its own numbers", () => {
    const drawing = thickDrawing();
    const made = boxEdit(
      drawing,
      {
        width: 60,
        depth: 50,
        height: 40,
        thickness: 3,
        lid: false,
        outer: true,
      },
      { x: 0, y: 200, layer: (drawing.layers[0] as Layer).id },
    );
    const document = applyAll(drawing, made.operations).document;
    const panels = Object.values(document.objects)
      .filter((object) => object.group)
      .map((object) => object.id);
    const placed = applyAll(document, [
      {
        type: "set-assembly",
        assembly: {
          parts: Object.fromEntries(
            panels.map((id) => [id, { at: [0, 0, 0], facing: "up", turn: 0 }]),
          ),
        },
      },
    ]).document;
    assert.equal(fieldOf(placed, panels), undefined);
    assert.notEqual(fieldOf(placed, panels.slice(0, 1)), undefined);
  });
});

describe("the quote of parts of several thicknesses", () => {
  it("says which plates are of another sheet than the material that it reckons with", async () => {
    const library = MATERIALS.map((material) =>
      material.id === "plywood-3"
        ? {
            ...material,
            price: { per: "m2" as const, amount: 20 },
          }
        : material,
    );
    const kit = applyAll(thickKit(), [
      {
        type: "set-material",
        material: { id: "plywood-3", name: "Birch plywood 3 mm" },
      },
    ]).document;
    const job = quoteJob(kit, library, DEFAULT_INK_PRICES);
    assert.deepEqual(
      job.plates.map(({ sheets }) => sheets),
      [undefined, [BASE], [FRONT]],
    );
    const quote = quoteOf(
      job,
      {
        machineRate: 36,
        labourRate: 24,
        jobMinutes: 15,
        quoteMargin: 30,
        vatRate: 19,
        currency: "EUR",
      },
      { count: 1, assemblyMinutes: 0 },
    );
    const html = quoteTables(quote, "de");
    assert.match(html, /Teile 5 mm dick, zum Preis dieses Materials/);
    assert.equal(html.match(/zum Preis dieses Materials/g)?.length, 2);
    // A plate of two sheets names both.
    const two = applyAll(kit, [
      {
        type: "set-assembly",
        assembly: withThickness(
          withThickness(kit.assembly as Assembly, ["left"], 6),
          ["right"],
          4,
        ),
      },
    ]).document;
    assert.deepEqual(
      quoteJob(two, library, DEFAULT_INK_PRICES).plates[0]?.sheets,
      [4, 6],
    );
    // Without a material, there is no price to reckon with.
    const bare = quoteJob(
      applyAll(kit, [{ type: "set-material", material: null }]).document,
      library,
      DEFAULT_INK_PRICES,
    );
    assert.doesNotMatch(
      quoteTables(
        {
          ...quote,
          material: null,
          plates: bare.plates.map((plate, at) => ({
            ...(quote.plates[at] as (typeof quote.plates)[0]),
            ...(plate.sheets ? { sheets: plate.sheets } : {}),
            use: null,
          })),
        },
        "de",
      ),
      /zum Preis/,
    );
    const { call } = workspace(kit);
    const told = (await call("quote_price")) as {
      plates: { sheets?: number[]; note?: string }[];
    };
    assert.deepEqual(
      told.plates.map(({ sheets }) => sheets),
      [undefined, [BASE], [FRONT]],
    );
    assert.match(
      told.plates[1]?.note ?? "",
      /Its parts are 5 mm thick, while the quote reckons them at the price of the drawing's material/,
    );
  });
});
