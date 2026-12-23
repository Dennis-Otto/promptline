import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { printOfStep, stepOfPrint } from "../src/main/print-passes.ts";
import { deviceFindings } from "../src/shared/document/device-check.ts";
import {
  INK_PER_MM2,
  printInk,
  stepCosts,
} from "../src/shared/document/device-cost.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  newPass,
  type PrintPass,
  type PrintPasses,
  presetPasses,
} from "../src/shared/document/print-passes.ts";
import {
  coverKey,
  coverOperations,
  passLayers,
  passShare,
  staleCovers,
  stepPrints,
} from "../src/shared/document/step-prints.ts";
import {
  INK_LAYER,
  projectSteps,
  stepTitle,
} from "../src/shared/document/steps.ts";
import { textOf } from "../src/shared/i18n.ts";
import { nightPicture } from "./pass-fixtures.ts";

/** A box of 10 × 10 mm, filled, which prints as it did. */
function box(id = "box"): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 5, 5],
    style: { fill: "#ff0000", stroke: null, strokeWidth: 0 },
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
  };
}

/** An outline round the picture, which the X1 cuts out after the O1 printed. */
function outline(): DrawObject {
  return {
    id: "outline",
    kind: "rect",
    name: "outline",
    transform: [1, 0, 0, 1, 45, 55],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: 50,
    height: 30,
    cornerRadius: 0,
  };
}

/** A drawing of the O1 that prints the objects, and cuts an outline where asked. */
function onO1(objects: readonly DrawObject[], cut = false): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine: "o1" }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "print-and-cut" },
    },
    ...objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
    ...(cut
      ? [
          {
            type: "add-layer" as const,
            index: 1,
            layer: {
              id: "cuts",
              name: "Cuts",
              visible: true,
              locked: false,
              process: "cut" as const,
              objects: [],
            },
          },
          {
            type: "add-object" as const,
            layer: "cuts",
            index: 0,
            object: outline(),
          },
        ]
      : []),
  ]).document;
}

/** The night picture with passes. */
const night = (passes: PrintPasses, more: Partial<Picture> = {}) =>
  nightPicture({ passes, ...more });

describe("the layers of the inks of a pass", () => {
  it("are one of each ink it prints, and of what stands high as many as its thickness takes", () => {
    const layers = (pass: PrintPass) => passLayers(pass, INK_LAYER);
    assert.deepEqual(layers(newPass("color")), {
      colour: 1,
      white: 0,
      varnish: 0,
    });
    assert.deepEqual(layers(newPass("color-white")), {
      colour: 1,
      white: 1,
      varnish: 0,
    });
    assert.deepEqual(layers(newPass("white")), {
      colour: 0,
      white: 1,
      varnish: 0,
    });
    assert.deepEqual(layers(newPass("varnish")), {
      colour: 0,
      white: 0,
      varnish: 1,
    });
    // 0.5 mm of raised white, 1 mm of raised varnish, a relief of 2 mm on its colour.
    assert.deepEqual(layers(newPass("raised-white")), {
      colour: 0,
      white: 31,
      varnish: 0,
    });
    assert.deepEqual(layers({ ...newPass("raised-varnish"), thickness: 1 }), {
      colour: 0,
      white: 0,
      varnish: 63,
    });
    assert.deepEqual(layers(newPass("relief")), {
      colour: 1,
      white: 125,
      varnish: 0,
    });
    // Without a thickness, what xTool Studio starts with; never less than one layer.
    const { thickness: _raised, ...bare } = newPass("raised-white");
    assert.equal(layers(bare).white, 31);
    const { thickness: _relief, ...flat } = newPass("relief");
    assert.equal(layers(flat).white, 125);
    assert.equal(passLayers(newPass("raised-white"), 10).white, 1);
  });
});

describe("what the masks of the passes cover", () => {
  it("is measured for the pixels, the size and the mask of a pass, and kept as the last measure", () => {
    const pass = presetPasses("acrylic").passes[1] as PrintPass;
    const picture = night(presetPasses("acrylic"));
    const key = coverKey(picture, pass);
    assert.match(key, /^\d+-[0-9a-f]{8}$/);
    assert.equal(coverKey(picture, { ...pass }), key);
    // Another mask, another size, other pixels: another key.
    assert.notEqual(
      coverKey(picture, { ...pass, mask: { ...pass.mask, invert: true } }),
      key,
    );
    assert.notEqual(
      coverKey({ ...picture, transform: [2, 0, 0, 2, 50, 60] }, pass),
      key,
    );
    assert.notEqual(
      coverKey({ ...picture, src: `${picture.src}=` }, pass),
      key,
    );
    // A picture brought to 500 pixels per inch keeps what it is made from: the same key.
    const kept = { ...picture, unscaled: picture.src };
    assert.equal(coverKey({ ...kept, src: `${picture.src}AA` }, pass), key);
    // Never measured: all of it; else the last measure, even of a mask before.
    assert.equal(passShare(pass), 1);
    assert.equal(passShare({ ...pass, covers: { share: 0.2, key: "x" } }), 0.2);
  });

  it("goes stale with its pass, and the measures come back as one step for each picture", () => {
    const passes = presetPasses("acrylic");
    const picture = night(passes);
    const colourKey = coverKey(picture, passes.passes[0] as PrintPass);
    const whiteKey = coverKey(picture, passes.passes[1] as PrintPass);
    const measured: PrintPasses = {
      ...passes,
      passes: [
        {
          ...(passes.passes[0] as PrintPass),
          covers: { share: 0.9, key: colourKey },
        },
        passes.passes[1] as PrintPass,
      ],
    };
    const document = onO1([night(measured), box()]);
    const stale = staleCovers(document);
    assert.deepEqual(
      stale.map((each) => [each.picture.id, each.at, each.key]),
      [["night", 1, whiteKey]],
    );
    assert.deepEqual(coverOperations(document, new Map()), []);
    const operations = coverOperations(
      document,
      new Map([
        [whiteKey, 0.05],
        [colourKey, 0.5],
      ]),
    );
    assert.equal(operations.length, 1);
    const after = applyAll(document, operations).document;
    const kept = (after.objects.night as Picture).passes?.passes;
    // The colour's measure held already; the white's is new.
    assert.deepEqual(kept?.[0]?.covers, { share: 0.9, key: colourKey });
    assert.deepEqual(kept?.[1]?.covers, { share: 0.05, key: whiteKey });
    assert.deepEqual(staleCovers(after), []);
    assert.deepEqual(coverOperations(after, new Map([[whiteKey, 0.1]])), []);
  });
});

describe("the prints of the passes as steps", () => {
  it("are none without a picture of passes, so that the objects print as one", () => {
    const document = onO1([nightPicture(), box()]);
    assert.equal(stepPrints(document, ["night", "box"], INK_LAYER), null);
    const [only] = projectSteps(document);
    assert.deepEqual(only?.inks, { colour: 1, white: 1, varnish: 0 });
    assert.equal(only?.pass, undefined);
  });

  it("print the plate's other objects first, each pass after in its own step, its inks as its mask covers", () => {
    const passes = presetPasses("acrylic");
    const picture = night({
      ...passes,
      passes: [
        passes.passes[0] as PrintPass,
        {
          ...(passes.passes[1] as PrintPass),
          covers: { share: 0.25, key: "measured" },
        },
      ],
    });
    const document = onO1([box(), picture], true);
    const prints = stepPrints(document, ["box", "night"], INK_LAYER);
    assert.deepEqual(
      prints?.map((print) => [print.at, print.ids, print.height]),
      [
        [0, ["box", "night"], 2 * INK_LAYER],
        [1, ["night"], INK_LAYER],
      ],
    );
    assert.deepEqual(prints?.[0]?.inks, {
      colour: 1,
      white: 1,
      varnish: 0,
      byObject: {
        box: { colour: 1, white: 1, varnish: 0 },
        night: { colour: 1, white: 0, varnish: 0 },
      },
    });
    assert.deepEqual(prints?.[1]?.inks, {
      colour: 0,
      white: 1,
      varnish: 0,
      byObject: { night: { colour: 0, white: 0.25, varnish: 0 } },
    });
    // The steps of the plate: two prints of the O1, then the X1 cuts the outline.
    const all = projectSteps(document);
    assert.deepEqual(
      all.map((step) => [step.key, step.pass, step.after]),
      [
        ["0:o1:0", 0, undefined],
        ["0:o1:1", 1, 0],
        ["0:x1", undefined, 1],
      ],
    );
    const text = textOf("en");
    assert.equal(
      stepTitle(text, all[1] as never, document),
      "2 · O1 prints pass 2",
    );
    // The ink of the price: the white only where its mask covers the picture.
    const [colour, white] = stepCosts(document, 0, {
      colorInkPrice: 1,
      whiteInkPrice: 1,
      flexibleWhiteInkPrice: 1,
      varnishInkPrice: 1,
    });
    assert.ok(
      Math.abs((white?.ink?.white ?? 0) - 40 * 20 * 0.25 * INK_PER_MM2.white) <
        1e-12,
    );
    assert.equal(white?.ink?.colour, 0);
    assert.ok(
      Math.abs((colour?.ink?.colour ?? 0) - (100 + 800) * INK_PER_MM2.colour) <
        1e-12,
    );
    assert.ok(
      Math.abs((colour?.ink?.white ?? 0) - 100 * INK_PER_MM2.white) < 1e-12,
    );
    // The main process names the print of each step, and the step of each print.
    assert.equal(printOfStep(document, all[1] as never), 1);
    assert.equal(stepOfPrint(document, 0, 1)?.key, "0:o1:1");
    assert.equal(stepOfPrint(document, 0, 7), null);
  });

  it("print a picture without passes, and a depth map that no relief takes, with the first", () => {
    const plain = nightPicture({ id: "plain", name: "Plain" });
    const depth = nightPicture({
      id: "depth",
      name: "Depth",
      depth: { from: "night", method: "local" },
    });
    const of = (...passes: PrintPass[]) => {
      const document = onO1([night({ passes }), plain, depth]);
      return stepPrints(document, ["night", "plain", "depth"], INK_LAYER)?.map(
        (print) => print.ids,
      );
    };
    assert.deepEqual(
      of(newPass("color"), newPass("white"))?.map((ids) => [...ids].sort()),
      [["depth", "night", "plain"], ["night"]],
    );
    assert.deepEqual(
      of(newPass("color"), { ...newPass("relief"), thickness: 1 })?.map((ids) =>
        [...ids].sort(),
      ),
      [["night", "plain"], ["night"]],
    );
  });

  it("leave out a pass that is hidden and a print that nothing prints in, and the depth maps of a relief", () => {
    const depth = nightPicture({
      id: "depth",
      name: "Depth",
      depth: { from: "night", method: "local" },
    });
    const picture = night({
      passes: [
        { ...newPass("color"), hidden: true },
        { ...newPass("white"), hidden: true },
        { ...newPass("relief"), thickness: 1 },
        { ...newPass("raised-varnish"), finish: "gloss" },
      ],
    });
    const document = onO1([picture, depth], true);
    const prints = stepPrints(document, ["night", "depth"], INK_LAYER);
    assert.deepEqual(
      prints?.map((print) => [print.at, print.ids, print.height]),
      [
        [2, ["night"], (1 + 63) * INK_LAYER],
        [3, ["night"], 31 * INK_LAYER],
      ],
    );
    const all = projectSteps(document);
    // Each step of the O1 says which print it makes, though the first ones print nothing.
    assert.deepEqual(
      all.map((step) => [step.key, printOfStep(document, step)]),
      [
        ["0:o1:0", 2],
        ["0:o1:1", 3],
        ["0:x1", 0],
      ],
    );
    assert.equal(stepOfPrint(document, 0, 0), null);
    assert.equal(stepOfPrint(document, 0, 3)?.key, "0:o1:1");
    // A print that stands high: the X1 cuts over what the prints built up.
    const high = onO1(
      [
        night({
          passes: [{ ...newPass("raised-white"), thickness: 3 }],
        }),
      ],
      true,
    );
    const steps = projectSteps(high);
    assert.deepEqual(
      steps.map((step) => [step.key, step.height]),
      [
        ["0:o1", 188 * INK_LAYER],
        ["0:x1", undefined],
      ],
    );
    assert.deepEqual(
      deviceFindings(high, steps, null).map((each) => [each.kind, each.step]),
      [["print-height", "0:x1"]],
    );
    // The chat lets it stand by its key, as the window does, and none of a step that isn't there.
    const tool = TOOLS.find((each) => each.name === "acknowledge_findings");
    const space: Workspace = {
      history: new History(high),
      client: "Test",
      changed: () => {},
    };
    assert.throws(
      () => tool?.run(space, { keys: ["print-height:4:x1"] } as never),
      /no key of a finding/,
    );
    tool?.run(space, { keys: ["print-height:0:x1"] } as never);
    assert.deepEqual(space.history.document.check?.accepted, [
      "print-height:0:x1",
    ]);
    // A step of one print makes the plate's only print.
    assert.equal(printOfStep(high, steps[0] as never), 0);
    // A relief without a depth map yet prints all the same, flat.
    assert.deepEqual(
      stepPrints(
        onO1([night({ passes: [newPass("relief")] })]),
        ["night"],
        INK_LAYER,
      )?.map((print) => print.ids),
      [["night"]],
    );
    // A plate whose pictures all skip every pass prints nothing on the O1.
    const none = onO1(
      [night({ passes: [{ ...newPass("color"), hidden: true }] })],
      true,
    );
    assert.deepEqual(
      projectSteps(none).map((step) => step.key),
      ["0:x1"],
    );
  });
});

describe("the ink of a print of passes", () => {
  it("is each object's area by its own layers, the print's where it has none, the white flexible where asked", () => {
    const art = [box("a"), box("b")];
    const inks = {
      colour: 1,
      white: 2,
      varnish: 1,
      byObject: { a: { colour: 0.5, white: 0, varnish: 0 } },
    };
    const ink = printInk(art, inks);
    assert.ok(Math.abs(ink.colour - (50 + 100) * INK_PER_MM2.colour) < 1e-15);
    assert.ok(Math.abs(ink.white - 200 * INK_PER_MM2.white) < 1e-15);
    assert.ok(Math.abs(ink.varnish - 100 * INK_PER_MM2.white) < 1e-15);
    assert.equal(ink.flexible, 0);
    const flexible = printInk(art, { ...inks, flexible: true });
    assert.equal(flexible.white, 0);
    assert.ok(Math.abs(flexible.flexible - 200 * INK_PER_MM2.white) < 1e-15);
  });
});
