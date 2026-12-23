import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { amount, currencySign, priceHtml } from "../src/renderer/price-view.ts";
import { settingsHtml } from "../src/renderer/settings-form.ts";
import { History } from "../src/shared/document/history.ts";
import { jobTime } from "../src/shared/document/job.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  DEFAULT_RATES,
  MAX_QUANTITY,
  measuredAhead,
  pricedAhead,
  priceOf,
} from "../src/shared/document/price.ts";
import { checkSettings, DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const part = (id: string, x: number, more: Partial<DrawObject> = {}) =>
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
    ...more,
  }) as DrawObject;

/** The step that gives a drawing two plates. */
const TWO = { type: "set-plates", plates: 2 } as const;

/** Two parts of 100 × 50 mm side by side on a layer that cuts, and a helper beside them. */
function sheet(): Document {
  const base = createDocument({ width: 400, height: 300 });
  return applyAll(base, [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    { type: "add-object", layer: "layer-1", index: 0, object: part("a", 0) },
    { type: "add-object", layer: "layer-1", index: 1, object: part("b", 100) },
    {
      type: "add-object",
      layer: "layer-1",
      index: 2,
      object: part("help", 300, { helper: true }),
    },
  ]).document;
}

describe("the price of a job", () => {
  it("reckons the material of the box around the parts, the laser time, the setup and the markup", () => {
    const document = sheet();
    const price = priceOf(document, DEFAULT_RATES, 10);
    assert.ok(price);
    // 200 × 50 mm, not the helper.
    assert.equal(price.area, 10_000);
    assert.equal(price.material, 0.25);
    const seconds = jobTime(document).seconds;
    assert.equal(price.seconds, seconds);
    assert.ok(Math.abs(price.laser - (seconds / 3600) * 40) < 1e-12);
    assert.equal(price.setup, 5);
    const total = (5 + 10 * (0.25 + price.laser)) * 1.3;
    assert.ok(Math.abs(price.total - total) < 1e-9);
    assert.ok(Math.abs(price.each - total / 10) < 1e-9);
    // The same document again, as each paint asks: the very price kept, for the same
    // rates and quantity, also as another object of the same values.
    assert.equal(priceOf(document, DEFAULT_RATES, 10), price);
    assert.equal(priceOf(document, { ...DEFAULT_RATES }, 10), price);
    // The settings whole, as the window passes them, ask the same rates.
    assert.equal(priceOf(document, { ...DEFAULT_SETTINGS }, 10), price);
    const inked = priceOf(
      document,
      { ...DEFAULT_RATES, varnishInkPrice: 99 },
      10,
    );
    assert.notEqual(inked, price);
    const dearer = priceOf(document, { ...DEFAULT_RATES, margin: 50 }, 10);
    assert.notEqual(dearer, price);
    assert.ok((dearer?.total ?? 0) > price.total);
    // A quantity is a whole number from 1 to the most.
    assert.equal(priceOf(document, DEFAULT_RATES, 0)?.quantity, 1);
    assert.equal(priceOf(document, DEFAULT_RATES, 2.6)?.quantity, 3);
    assert.equal(priceOf(document, DEFAULT_RATES, 1e9)?.quantity, MAX_QUANTITY);
  });

  it("reckons the material of each plate, not of the space between them, and of a back none of its own", () => {
    const one = sheet();
    const left = plateLeft(applyAll(one, [TWO]).document, 1);
    const two = applyAll(one, [
      TWO,
      {
        type: "add-object",
        layer: "layer-1",
        index: 3,
        object: part("c", left + 20),
      },
    ]).document;
    assert.equal(priceOf(one, DEFAULT_RATES, 1)?.area, 10_000);
    assert.equal(priceOf(two, DEFAULT_RATES, 1)?.area, 15_000);
    // The same plate as the back of the first: one piece of material, turned over.
    const back = { plate: 1, flip: "sideways", align: "jig" } as const;
    const sided = applyAll(two, [{ ...TWO, backs: [back] }]).document;
    assert.equal(priceOf(sided, DEFAULT_RATES, 1)?.area, 10_000);
    // A back whose front makes nothing is made of a sheet all the same.
    const alone = applyAll(sided, [
      { type: "remove-object", id: "a" },
      { type: "remove-object", id: "b" },
    ]).document;
    assert.equal(priceOf(alone, DEFAULT_RATES, 1)?.area, 5_000);
  });

  it("works out ahead what it asks of each object, one at a time, on the drawing and on its plates", () => {
    // Two plates, a part turned on each, whose box and length take the longest.
    const turned = (id: string, x: number) =>
      part(id, x, { transform: [0.8, 0.6, -0.6, 0.8, x, 20] });
    const document = applyAll(sheet(), [
      TWO,
      {
        type: "add-object",
        layer: "layer-1",
        index: 3,
        object: turned("t", 60),
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 4,
        object: turned("u", plateLeft(sheet(), 1) + 60),
      },
    ]).document;
    const fresh = structuredClone(document);
    let steps = 0;
    for (const _ of pricedAhead(document)) {
      steps += 1;
    }
    // Each object once on the drawing, and once on its plate.
    const count = Object.keys(document.objects).length;
    assert.equal(steps, 2 * count);
    // Only what all of them together ask of each, once the panels show.
    assert.equal([...measuredAhead(structuredClone(document))].length, count);
    assert.deepEqual(
      priceOf(document, DEFAULT_RATES, 10),
      priceOf(fresh, DEFAULT_RATES, 10),
    );
  });

  it("has none where nothing is made: hidden layers and layers without a process", () => {
    const hidden = applyAll(sheet(), [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]).document;
    assert.equal(priceOf(hidden, DEFAULT_RATES, 1), null);
    const none = applyAll(sheet(), [
      { type: "update-layer", id: "layer-1", patch: { process: "none" } },
    ]).document;
    assert.equal(priceOf(none, DEFAULT_RATES, 1), null);
  });

  it("shows in the inspector, the total under a line", () => {
    const price = priceOf(sheet(), DEFAULT_RATES, 4);
    assert.ok(price);
    assert.equal(amount(12.5, "EUR", "de"), "12,50 €");
    assert.equal(amount(3, "EUR"), "3.00 €");
    // In the currency of the settings, by its sign or its code.
    assert.equal(amount(3, "USD"), "3.00 $");
    assert.equal(amount(12.5, "CHF", "de"), "12,50 CHF");
    assert.equal(currencySign("EUR"), "€");
    const html = priceHtml(price, "de");
    assert.match(html, /<span class="title">Preis<\/span>/);
    assert.match(html, /name="quantity" value="4"/);
    assert.match(html, /<dt>Je Stück<\/dt><dd>[\d,]+ €<\/dd><dt>Gesamt<\/dt>/);
    const bounds = () => [0, 0, 1, 1] as const;
    const inspection = inspect(sheet(), [], bounds, "de");
    assert.ok(inspection);
    assert.match(
      inspectorHtml({ ...inspection, price }, "de"),
      /<\/dl><\/div><div class="price">/,
    );
    assert.doesNotMatch(inspectorHtml(inspection, "de"), /class="price"/);
  });

  it("names the markup, so that what it shows adds up to the total", () => {
    const amounts = (margin: number, quantity: number) => {
      const price = priceOf(
        sheet(),
        { ...DEFAULT_RATES, hourlyRate: 61.3, margin },
        quantity,
      );
      assert.ok(price);
      assert.equal(price.margin, margin);
      return [
        ...priceHtml(price).matchAll(/<dt>([^<]+)<\/dt><dd>([\d.]+) €<\/dd>/g),
      ].map(([, label, amount]) => [label, Number(amount)] as const);
    };
    for (const quantity of [1, 3, 7, 40]) {
      const rows = amounts(32.5, quantity);
      assert.deepEqual(
        rows.map(([label]) => label),
        [
          "Material",
          "Laser time",
          "Setup",
          "Markup (32.5 %)",
          "Per piece",
          "Total",
        ],
      );
      const parts = rows
        .slice(0, 4)
        .reduce((sum, [, amount]) => sum + amount, 0);
      assert.equal(parts.toFixed(2), rows.at(-1)?.[1].toFixed(2));
    }
    // A markup of less than a cent is nothing, without a minus before it.
    const small = priceOf(sheet(), { ...DEFAULT_RATES, margin: 1 }, 1);
    assert.ok(small);
    assert.match(
      priceHtml({
        ...small,
        material: 0.1,
        laser: 0.2,
        setup: 0,
        total: 0.303,
      }),
      /<dt>Markup \(1 %\)<\/dt><dd>0\.00 €<\/dd>/,
    );
    // Without a markup there is none to name.
    assert.ok(amounts(0, 1).every(([label]) => !label?.startsWith("Markup")));
  });

  it("takes its rates from the settings", () => {
    assert.equal(DEFAULT_SETTINGS.hourlyRate, DEFAULT_RATES.hourlyRate);
    const checked = checkSettings(DEFAULT_SETTINGS, {
      hourlyRate: "55,5",
      setupCost: 0,
      materialPrice: 10_001,
      margin: -1,
    });
    assert.equal(checked.settings.hourlyRate, 55.5);
    assert.equal(checked.settings.setupCost, 0);
    assert.deepEqual(checked.refused, ["materialPrice", "margin"]);
    assert.deepEqual(
      checkSettings(DEFAULT_SETTINGS, { margin: "viel" }).refused,
      ["margin"],
    );
    const html = settingsHtml(DEFAULT_SETTINGS, "de");
    assert.match(html, /<h3>Preise<\/h3>/);
    assert.match(
      html,
      /name="materialPrice" id="setting-materialPrice" aria-describedby="setting-materialPrice-hint setting-materialPrice-refusal" inputmode="decimal" value="25"><span class="unit">€\/m²<\/span>/,
    );
  });

  it("comes from the chat, by the rates of the settings or those given", async () => {
    const space: Workspace = {
      history: new History(sheet()),
      client: "Test agent",
      changed: () => {},
      rates: () => ({ ...DEFAULT_RATES, margin: 0, setupCost: 0 }),
    };
    const tool = TOOLS.find((each) => each.name === "estimate_price");
    assert.ok(tool);
    const call = async (args: object) =>
      (await tool.run(space, args as never)) as Record<string, number>;
    const one = await call({});
    assert.equal(one.quantity, 1);
    assert.equal(one.areaMm2, 10_000);
    assert.equal(one.setup, 0);
    assert.equal(one.materialEach, 0.25);
    assert.equal(one.each, one.total);
    const given = await call({
      quantity: 2,
      hourlyRate: 0,
      setupCost: 10,
      materialPrice: 100,
      margin: 50,
    });
    assert.equal(given.total, (10 + 2 * 1) * 1.5);
    // Without the rates of the settings, the defaults.
    const plain: Workspace = { ...space, rates: undefined };
    assert.deepEqual(
      ((await tool.run(plain, {} as never)) as { rates: object }).rates,
      DEFAULT_RATES,
    );
    const empty: Workspace = {
      ...space,
      history: new History(createDocument()),
    };
    await assert.rejects(
      async () => tool.run(empty, {} as never),
      /The design has no part that the machine makes/,
    );
  });
});
