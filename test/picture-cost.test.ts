import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import {
  pricedActions,
  pricedItems,
  pricedLabel,
} from "../src/renderer/picture-cost.ts";
import { textOf } from "../src/shared/i18n.ts";

const en = textOf("en");
const de = textOf("de");

describe("what a click costs that has the picture model make a picture", () => {
  it("stands on its button: by the price of the provider, by the key, or nothing for the plan", () => {
    const label = "Remake with Picture Model";
    assert.equal(
      pricedLabel(label, "nano-banana-pro", en),
      "Remake with Picture Model (≈ $0.134)",
    );
    assert.equal(
      pricedLabel(
        "Mit Bildmodell neu erstellen",
        "openrouter-nano-banana-3",
        de,
      ),
      "Mit Bildmodell neu erstellen (≈ 0,034 $)",
    );
    // The API of OpenAI charges by what a picture took, which nobody knows before.
    assert.equal(
      pricedLabel(label, "openai", en),
      "Remake with Picture Model (charged to your key)",
    );
    assert.equal(pricedLabel(label, "chatgpt", en), label);
    assert.equal(pricedLabel(label, "off", en), label);
  });

  it("stands in the inspector and in the menu at what buys a picture, and nowhere else", () => {
    const shown = {
      title: "Map",
      actions: [
        { act: "depth:picture-model", label: "Remake with Picture Model" },
        { act: "crop", label: "Crop" },
      ],
    };
    assert.deepEqual(pricedActions(shown, "nano-banana-3", en).actions, [
      {
        act: "depth:picture-model",
        label: "Remake with Picture Model (≈ $0.034)",
      },
      { act: "crop", label: "Crop" },
    ]);
    const other = { actions: [{ act: "crop", label: "Crop" }] };
    assert.equal(pricedActions(other, "nano-banana-3", en), other);
    const bare: { actions?: undefined } = {};
    assert.equal(pricedActions(bare, "nano-banana-3", en), bare);
    const items = contextMenu(
      {
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
        picture: true,
        depthMap: "local",
      },
      "en",
    );
    const priced = pricedItems(items, "nano-banana-3", en);
    assert.deepEqual(
      priced.filter((item, at) => item !== items[at]),
      [
        {
          id: "depth-map-picture-model",
          label: "Remake with Picture Model (≈ $0.034)",
        },
      ],
    );
    assert.equal(priced.length, items.length);
  });
});
