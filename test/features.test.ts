import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { PANEL_IDS } from "../src/renderer/commands.ts";
import { featuresHtml } from "../src/renderer/features-panel.ts";
import { PANELS } from "../src/renderer/page.ts";
import { featureTree } from "../src/shared/document/features.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";

/** A document of objects as they are, in one layer, the first at the bottom. */
function documentOf(
  objects: Partial<DrawObject>[],
  more: Partial<Document> = {},
): Document {
  const base = createDocument();
  const layer = base.layers[0] as Document["layers"][number];
  return {
    ...base,
    ...more,
    layers: [{ ...layer, objects: objects.map((each) => each.id as string) }],
    objects: Object.fromEntries(
      objects.map((each) => [
        each.id,
        {
          name: each.id,
          kind: "path",
          d: "M0 0 L10 0",
          transform: [1, 0, 0, 1, 0, 0],
          ...each,
        },
      ]),
    ) as Document["objects"],
  };
}

const DESIGN = documentOf(
  [
    { id: "plain" },
    {
      id: "plate",
      kind: "rect",
      formulas: { width: "length + 2*wall", height: "length" },
    } as Partial<DrawObject>,
    {
      id: "slot",
      generator: { type: "slot", slotLength: 20, slotWidth: 6 },
      follows: { id: "plate", side: 0, at: 0.5 },
      formulas: { slotLength: "length / 4" },
    } as Partial<DrawObject>,
    {
      id: "label",
      kind: "text",
      along: { id: "slot" },
      arcFrom: { id: "ring" },
    } as Partial<DrawObject>,
    { id: "ring", kind: "ellipse" } as Partial<DrawObject>,
    {
      id: "hook",
      constraints: [
        { kind: "horizontal", from: 0 },
        { kind: "pin", from: 0, at: [0, 0], on: { id: "plate", point: 1 } },
        { kind: "pin", from: 1, at: [0, 0], on: { id: "plate", point: 2 } },
        { kind: "pin", from: 1, at: [0, 0], on: { id: "gone", point: 2 } },
      ],
    } as Partial<DrawObject>,
    { id: "centred", centres: { id: "hook" } } as Partial<DrawObject>,
    { id: "panel", group: "box" } as Partial<DrawObject>,
    { id: "loose", group: "plain-group" } as Partial<DrawObject>,
  ],
  {
    parameters: {
      length: { name: "length", expression: "80" },
      wall: { name: "wall", expression: "length / 20" },
      broken: { name: "broken", expression: "1 +" },
    },
    groups: {
      box: {
        id: "box",
        name: "Box",
        box: { width: 1, depth: 1, height: 1, thickness: 3 },
      } as never,
      "plain-group": { id: "plain-group", name: "Two" },
    },
  },
);

describe("the feature tree", () => {
  it("lists the parametric objects after those they depend on, a plain drawing left out", () => {
    const tree = featureTree(DESIGN);
    assert.deepEqual(
      tree.features.map((each) => [each.id, each.depth]),
      [
        ["plate", 0],
        ["slot", 1],
        ["ring", 0],
        ["label", 2],
        ["hook", 1],
        ["centred", 2],
        ["panel", 0],
      ],
    );
    const slot = tree.features.find((each) => each.id === "slot");
    assert.deepEqual(slot, {
      id: "slot",
      name: "slot",
      type: "slot",
      generated: true,
      formulas: ["slotLength"],
      parameters: ["length"],
      constraints: 0,
      on: [{ id: "plate", relation: "follows" }],
      depth: 1,
    });
    assert.deepEqual(tree.features.find((each) => each.id === "label")?.on, [
      { id: "slot", relation: "along" },
      { id: "ring", relation: "radius" },
    ]);
    // Two pins on the one object, once; one on an object that is gone, left out.
    const hook = tree.features.find((each) => each.id === "hook");
    assert.deepEqual(hook?.on, [{ id: "plate", relation: "pin" }]);
    assert.equal(hook?.constraints, 4);
    assert.equal(tree.features.find((each) => each.id === "panel")?.box, "Box");
    assert.deepEqual(
      tree.features.find((each) => each.id === "plate")?.parameters,
      ["length", "wall"],
    );
  });

  it("lists the parameters, what each reads and which objects read it", () => {
    assert.deepEqual(featureTree(DESIGN).parameters, [
      {
        name: "length",
        expression: "80",
        uses: [],
        usedBy: ["plate", "slot"],
      },
      {
        name: "wall",
        expression: "length / 20",
        uses: ["length"],
        usedBy: ["plate"],
      },
      { name: "broken", expression: "1 +", uses: [], usedBy: [] },
    ]);
  });

  it("stops where a ring of objects closes", () => {
    const ring = documentOf([
      { id: "a", follows: { id: "b", side: 0, at: 0 } } as Partial<DrawObject>,
      { id: "b", centres: { id: "a" } } as Partial<DrawObject>,
    ]);
    assert.deepEqual(
      featureTree(ring).features.map((each) => [each.id, each.depth]),
      [
        ["b", 0],
        ["a", 1],
      ],
    );
    assert.deepEqual(featureTree(createDocument()), {
      parameters: [],
      features: [],
    });
  });

  it("shows in its panel, indented, the selected object marked", () => {
    assert.deepEqual(
      PANELS.map((panel) => panel.id),
      ["chat", "layers", "inspector", "history", "features"],
    );
    assert.ok(PANEL_IDS.includes("features"));
    const html = featuresHtml(featureTree(DESIGN), ["slot"], "de");
    assert.match(html, /<li class="feature-title">Parameter<\/li>/);
    assert.match(
      html,
      /wall = length \/ 20<\/span><span class="detail">genutzt von 1/,
    );
    assert.match(
      html,
      /style="--depth: 1"><button type="button" data-feature="slot" aria-current="true" title="slot auswählen">/,
    );
    assert.match(html, /Langloch · liest length · folgt plate/);
    assert.match(html, /Text · entlang slot · Radius von ring/);
    assert.match(html, /Pfad · Bedingungen: 4 · geheftet an plate/);
    assert.match(html, /Pfad · mittig auf hook/);
    assert.match(html, /Pfad · Teil von Box/);
    assert.match(html, /Rechteck · liest length, wall/);
    assert.match(
      featuresHtml({ parameters: [], features: [] }),
      /Nothing parametric yet/,
    );
    const onlyParameters = featuresHtml({
      parameters: [{ name: "a", expression: "1", uses: [], usedBy: [] }],
      features: [],
    });
    assert.equal(onlyParameters.includes("Objects"), false);
    const deep = featuresHtml({
      parameters: [],
      features: [
        {
          id: "x",
          name: "x",
          type: "ellipse",
          generated: false,
          formulas: [],
          parameters: [],
          constraints: 0,
          on: [],
          depth: 9,
        },
      ],
    });
    assert.match(deep, /--depth: 6/);
    assert.equal(deep.includes("Parameters"), false);
  });

  it("stands at the left like the history, though a button centres what it holds", () => {
    const style = readFileSync(
      new URL("../src/renderer/style.css", import.meta.url),
      "utf8",
    );
    assert.match(
      style,
      /\nbutton \{\n {2}display: inline-grid;\n {2}place-items: center;/,
    );
    for (const row of [
      "#features.list .feature button,\n#features.list .feature.parameter",
      "#history .step button,\n#history .checkpoint button",
    ]) {
      const rule = style.slice(style.indexOf(`\n${row} {`));
      assert.match(
        rule.slice(0, rule.indexOf("}")),
        /\n {2}justify-items: start;/,
      );
    }
  });

  it("comes from the chat", () => {
    const space: Workspace = {
      history: new History(DESIGN),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "get_feature_tree");
    assert.ok(tool?.readOnly);
    assert.deepEqual(tool.run(space, {} as never), featureTree(DESIGN));
  });
});
