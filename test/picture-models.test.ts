import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { textOf } from "../src/shared/i18n.ts";
import {
  estimateOf,
  formatDollars,
  monthOf,
  overBudget,
  PICTURE_CATALOG,
  paidModel,
  pictureModelInfo,
  tokenCost,
} from "../src/shared/picture-models.ts";
import { PICTURE_MODELS } from "../src/shared/settings.ts";

describe("the picture models and what their pictures cost", () => {
  it("name each model of the settings but off, with who makes it", () => {
    assert.deepEqual(
      Object.keys(PICTURE_CATALOG),
      PICTURE_MODELS.filter((model) => model !== "off"),
    );
    assert.equal(pictureModelInfo("off"), undefined);
    assert.equal(pictureModelInfo("chatgpt")?.provider, "chatgpt");
    assert.equal(
      pictureModelInfo("nano-banana-3")?.model,
      "gemini-nano-banana-3",
    );
    assert.equal(
      pictureModelInfo("nano-banana-pro")?.model,
      "gemini-3-pro-image",
    );
    assert.equal(pictureModelInfo("openai")?.model, "gpt-image-2.6-sunburst");
  });

  it("cost the user's money by a key, but not through the plan of ChatGPT", () => {
    assert.equal(paidModel("chatgpt"), false);
    assert.equal(paidModel("off"), false);
    assert.equal(paidModel("openai"), true);
    assert.equal(paidModel("nano-banana-3"), true);
    assert.equal(paidModel("nano-banana-pro"), true);
  });

  it("price tokens by their kind, and pictures given by the words where they have no rate", () => {
    const rates = { input: 2, text: 10, image: 100 };
    // A picture of 1120 tokens and 100 of thinking, from 1000 of words.
    assert.equal(
      tokenCost(rates, { input: 1000, text: 100, image: 1120 }),
      (2000 + 1000 + 112_000) / 1_000_000,
    );
    assert.equal(
      tokenCost(rates, { input: 0, pictures: 500, text: 0, image: 0 }),
      0.001,
    );
    assert.equal(
      tokenCost(
        { ...rates, pictures: 8 },
        { input: 0, pictures: 500, text: 0, image: 0 },
      ),
      0.004,
    );
    // A picture of Nano Banana 3 at 1K costs what Google says.
    const google = PICTURE_CATALOG["nano-banana-3"].rates;
    assert.ok(google);
    assert.ok(
      Math.abs(tokenCost(google, { input: 0, text: 0, image: 1120 }) - 0.0336) <
        1e-12,
    );
  });

  it("estimate a job where the provider prices a picture, and nothing else", () => {
    assert.ok(Math.abs((estimateOf("nano-banana-3", 2) ?? 0) - 0.0672) < 1e-12);
    assert.equal(estimateOf("nano-banana-pro", 1), 0.134);
    assert.equal(estimateOf("openai", 2), undefined);
    assert.equal(estimateOf("chatgpt", 2), undefined);
    assert.equal(estimateOf("off", 1), undefined);
  });

  it("keep a job of a key within the budget of the month", () => {
    // No budget, or the plan pays: always.
    assert.equal(overBudget("nano-banana-3", 4, 100, null), null);
    assert.equal(overBudget("chatgpt", 4, 100, 1), null);
    // Within it, or beyond it with the job's estimate.
    assert.equal(overBudget("nano-banana-pro", 1, 0.8, 1), null);
    assert.deepEqual(overBudget("nano-banana-pro", 2, 0.8, 1), {
      spent: 0.8,
      budget: 1,
    });
    // Without an estimate, until all of it is spent.
    assert.equal(overBudget("openai", 4, 0.99, 1), null);
    assert.deepEqual(overBudget("openai", 1, 1, 1), { spent: 1, budget: 1 });
    // A budget of nothing lets no picture of a key through.
    assert.deepEqual(overBudget("openai", 1, 0, 0), { spent: 0, budget: 0 });
  });

  it("add up by the month of the time, in UTC", () => {
    assert.equal(monthOf(Date.UTC(2026, 11, 20, 12)), "2026-12");
    assert.equal(monthOf(Date.UTC(2027, 0, 1)), "2027-01");
  });

  it("say amounts in dollars as each language writes them", () => {
    const english = textOf("en");
    const german = textOf("de");
    assert.equal(formatDollars(english, 0.0336), "$0.034");
    assert.equal(formatDollars(german, 0.0336), "0,034 $");
    assert.equal(formatDollars(english, 0), "$0.00");
    assert.equal(formatDollars(english, 0.05), "$0.05");
    assert.equal(formatDollars(english, 12.5), "$12.50");
    assert.equal(formatDollars(german, 1234.567), "1234,57 $");
    // Just below a dollar rounds up to one, with two places.
    assert.equal(formatDollars(english, 0.9996), "$1.00");
  });
});
