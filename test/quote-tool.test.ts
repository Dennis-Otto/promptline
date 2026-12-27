import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { refusedWith } from "../src/main/mcp/run-tools.ts";
import { INSTRUCTIONS } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const part = (id: string, x: number) =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 0],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 100,
    height: 50,
    cornerRadius: 0,
  }) as DrawObject;

/** Two parts of 100 × 50 mm on the X1, of birch plywood. */
function sheet(): Document {
  return applyAll(createDocument({ width: 400, height: 300, machine: "x1" }), [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    { type: "add-object", layer: "layer-1", index: 0, object: part("a", 0) },
    { type: "add-object", layer: "layer-1", index: 1, object: part("b", 100) },
    {
      type: "set-material",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    },
  ]).document;
}

const RATES = {
  ...DEFAULT_SETTINGS,
  machineRate: 36,
  labourRate: 24,
  jobMinutes: 15,
  quoteMargin: 30,
  vatRate: 19,
};

/** The totals of a quote as the tool gives them, in the currency. */
interface Totals {
  count: number;
  costs: number;
  margin: number;
  net: number;
  vat: number;
  total: number;
  each: number;
}

function workspace(more: Partial<Workspace> = {}) {
  const store = new MaterialStore(null);
  const space: Workspace = {
    history: new History(sheet()),
    client: "Test agent",
    changed: () => {},
    materials: store,
    ...more,
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
  return { space, store, call };
}

describe("the price of a material for the chat", () => {
  it("is set, changed and taken away by update_material, and listed", async () => {
    const { call, store } = workspace();
    assert.deepEqual(
      await call("update_material", {
        id: "plywood-3",
        price: { per: "sheet", amount: 6, width: 300, height: 300 },
      }),
      {
        id: "plywood-3",
        price: { per: "sheet", amount: 6, width: 300, height: 300 },
      },
    );
    const listed = (await call("list_materials")) as {
      materials: { id: string; price: unknown }[];
    };
    assert.deepEqual(
      listed.materials.find((each) => each.id === "plywood-3")?.price,
      { per: "sheet", amount: 6, width: 300, height: 300 },
    );
    assert.equal(
      listed.materials.find((each) => each.id === "plywood-6")?.price,
      null,
    );
    // A change of something else keeps it.
    await call("update_material", { id: "plywood-3", thickness: 3.1 });
    assert.deepEqual(store.find("plywood-3").price, {
      per: "sheet",
      amount: 6,
      width: 300,
      height: 300,
    });
    // null takes it away.
    assert.deepEqual(
      await call("update_material", { id: "plywood-3", price: null }),
      { id: "plywood-3", price: null },
    );
    assert.equal(store.find("plywood-3").price, undefined);
  });

  it("comes with a new material of add_material", async () => {
    const { call, store } = workspace();
    const made = (await call("add_material", {
      name: "Slate coaster",
      thickness: 5,
      from: "plywood-3",
      price: { per: "piece", amount: 2.5 },
    })) as { id: string };
    assert.deepEqual(store.find(made.id).price, { per: "piece", amount: 2.5 });
    const plain = (await call("add_material", {
      name: "Oak",
      thickness: 4,
      from: "plywood-3",
    })) as { id: string };
    assert.equal(store.find(plain.id).price, undefined);
  });
});

describe("the quote for the chat", () => {
  it("is what the agent takes when asked what a design costs or what to charge", () => {
    assert.match(
      INSTRUCTIONS,
      /"what does it cost", "what should I charge" or "was soll ich verlangen", call quote_price/,
    );
    assert.match(INSTRUCTIONS, /never make a figure up/);
  });

  it("says what it needs where the settings and the library lack the figures", async () => {
    const { call } = workspace();
    const quote = await call("quote_price");
    assert.equal(quote.currency, "EUR");
    assert.equal(quote.count, 1);
    assert.equal(quote.one, null);
    assert.equal(quote.all, null);
    assert.deepEqual(quote.needs, [
      "the price of Birch plywood 3 mm in the library of materials",
      "the machine rate in the settings, under Quote",
      "the labour rate in the settings, under Quote",
      "the extra minutes per order in the settings, under Quote (0 for none)",
      "the markup in the settings, under Quote (0 for none)",
      "the VAT in the settings, under Quote: 0 for a small business, else such as 19",
    ]);
    assert.equal(quote.assemblyFrom, "none");
    // Without a library, Promptline's materials, which have no price either.
    const bare = workspace({ materials: undefined });
    const plain = await bare.call("quote_price", { count: 3 });
    assert.equal(plain.count, 3);
    assert.equal((plain.material as { price: unknown }).price, null);
  });

  it("reckons each plate, a piece and the totals of one and of the count, in the currency", async () => {
    const { call } = workspace({ quoteRates: () => RATES });
    // The estimate names the currency of the same settings.
    const estimate = (await call("estimate_price")) as { currency: string };
    assert.equal(estimate.currency, RATES.currency);
    await call("update_material", {
      id: "plywood-3",
      price: { per: "sheet", amount: 6, width: 300, height: 300 },
    });
    const quote = (await call("quote_price", {
      count: 10,
      assemblyMinutes: 10,
    })) as {
      plates: {
        plate: number;
        width: number;
        height: number;
        material: { per: string; amount: number; cost: number };
        machines: { device: string; seconds: number; cost: number }[];
      }[];
      piece: Record<string, number>;
      setup: Record<string, number>;
      one: Totals;
      all: Totals;
      needs: string[];
      assemblyFrom: unknown;
      material: unknown;
    };
    assert.deepEqual(quote.needs, []);
    assert.equal(quote.assemblyFrom, "given");
    assert.deepEqual(quote.material, {
      id: "plywood-3",
      name: "Birch plywood 3 mm",
      price: { per: "sheet", amount: 6, width: 300, height: 300 },
    });
    const [plate] = quote.plates;
    assert.ok(plate);
    assert.deepEqual(
      [plate.plate, plate.width, plate.height, plate.material],
      [1, 210, 60, { per: "sheet", amount: 0.14, cost: 0.84 }],
    );
    const [machine] = plate.machines;
    assert.equal(machine?.device, "x1");
    // Both parts are cut, 600 mm in all, which takes the machine a while at 36 an hour.
    const { seconds, cost } = machine ?? { seconds: 0, cost: 0 };
    assert.ok(seconds > 5, `${seconds} s`);
    assert.ok(Math.abs(cost - (seconds / 3600) * 36) < 0.0101, `${cost}`);
    assert.equal(quote.piece.assembly, 4);
    assert.deepEqual(quote.setup, { minutes: 15, cost: 6 });
    assert.equal(quote.one.count, 1);
    assert.equal(quote.all.count, 10);
    // The setup once: ten pieces cost ten times a piece and the setup.
    assert.ok(
      Math.abs(quote.all.costs - (6 + 10 * (quote.piece.total ?? 0))) < 0.005,
    );
    assert.ok(Math.abs(quote.all.total - quote.all.net * 1.19) < 0.01);
    assert.equal(
      quote.all.each,
      Math.round((quote.all.total / 10) * 100) / 100,
    );
  });

  it("names a plate that has a name, and the ink of the O1 where it prints", async () => {
    const printed = applyAll(
      createDocument({ width: 330, height: 420, machine: "o1" }),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { process: "print-and-cut" },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            ...part("art", 20),
            transform: [1, 0, 0, 1, 20, 20],
            width: 280,
            height: 380,
            style: { fill: "#336699", stroke: null, strokeWidth: 0 },
          } as DrawObject,
        },
        { type: "set-plates", plates: 1, names: ["Board"] },
      ],
    ).document;
    const { call } = workspace({
      history: new History(printed),
      quoteRates: () => RATES,
    });
    const quote = (await call("quote_price")) as {
      plates: { name?: string; machines: { device: string; ink?: number }[] }[];
      piece: { ink: number };
    };
    assert.equal(quote.plates[0]?.name, "Board");
    const o1 = quote.plates[0]?.machines.find((each) => each.device === "o1");
    assert.ok((o1?.ink ?? 0) > 0);
    assert.ok(quote.piece.ink > 0);
    // A plate without a name has none in the answer, and a laser no ink.
    const plain = (await workspace({ quoteRates: () => RATES }).call(
      "quote_price",
    )) as { plates: { name?: string; machines: { ink?: number }[] }[] };
    const [first] = plain.plates;
    assert.ok(first);
    assert.equal("name" in first, false);
    assert.equal("ink" in (first.machines[0] ?? {}), false);
  });

  it("takes the minutes of assembly from the newest guide of the chat that names a time", async () => {
    const sources: Record<string, { time?: string } | null> = {
      "a.pdf": { time: "20 min" },
      "b.pdf": { time: "1 h 15 min" },
      "c.pdf": {},
      "d.pdf": null,
    };
    const guides: Workspace["guides"] = {
      list: () =>
        Object.keys(sources).map((file) => ({ file, name: `Guide ${file}` })),
      read: (file) => {
        const source = sources[file];
        return source
          ? ({ source, picture: () => null } as unknown as ReturnType<
              NonNullable<Workspace["guides"]>["read"]
            >)
          : null;
      },
    };
    const { call } = workspace({ quoteRates: () => RATES, guides });
    const quote = (await call("quote_price")) as {
      piece: { assemblyMinutes: number; assembly: number };
      assemblyFrom: unknown;
    };
    assert.deepEqual(quote.assemblyFrom, {
      guide: "Guide b.pdf",
      time: "1 h 15 min",
    });
    assert.equal(quote.piece.assemblyMinutes, 75);
    assert.equal(quote.piece.assembly, 30);
    // Given, the call's minutes count, 0 too.
    const given = (await call("quote_price", { assemblyMinutes: 0 })) as {
      piece: { assemblyMinutes: number };
      assemblyFrom: unknown;
    };
    assert.equal(given.piece.assemblyMinutes, 0);
    assert.equal(given.assemblyFrom, "given");
    // Guides without a time give none.
    const timeless = workspace({
      guides: { list: () => [{ file: "c.pdf", name: "C" }], read: guides.read },
    });
    const none = (await timeless.call("quote_price")) as {
      assemblyFrom: unknown;
    };
    assert.equal(none.assemblyFrom, "none");
  });

  it("offers the quote as a PDF in the chat, in the language asked", async () => {
    const offered: [string, string][] = [];
    const { call } = workspace({
      quoteRates: () => RATES,
      workshop: () => ({ name: "Werkstatt Winter", logo: "" }),
      offerQuote: async (html, name) => {
        offered.push([html, name]);
        return `/chat/${name}`;
      },
    });
    const quote = await call("quote_price", {
      pdf: true,
      language: "de",
      design: "Uhr",
    });
    assert.equal(quote.pdf, "/chat/Angebot Uhr.pdf");
    const [html, name] = offered[0] as [string, string];
    assert.equal(name, "Angebot Uhr.pdf");
    assert.match(html, /<h1>Angebot<\/h1><p class="about">Uhr<\/p>/);
    assert.match(html, /<p class="workshop"><span>Werkstatt Winter<\/span>/);
    // In English and untitled unless asked.
    await call("quote_price", { pdf: true });
    assert.equal(offered[1]?.[1], "Quote Untitled.pdf");
    // A client without the chat of Promptline makes none.
    const bare = workspace();
    await assert.rejects(
      async () => bare.call("quote_price", { pdf: true }),
      /This client offers no PDF/,
    );
    // run_tools leaves a PDF to a call of its own.
    assert.match(
      refusedWith("quote_price", { pdf: true }) ?? "",
      /with pdf, it offers the user a file/,
    );
    assert.equal(refusedWith("quote_price", { count: 2 }), null);
  });
});
