import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  c1Input,
  c1LayerPatch,
  IRON_ON_NOTE,
  ironOnNote,
  PAPER_NOTES,
} from "../src/main/mcp/c1-input.ts";
import { c1RowHtml, typedC1 } from "../src/renderer/c1-row.ts";
import { layerPatchEdit } from "../src/renderer/layers.ts";
import { c1Items, c1ToolRefusal } from "../src/shared/document/c1-check.ts";
import {
  C1_TOOL_INFO,
  C1_TOOLS,
  type C1Key,
  type C1Settings,
  c1Default,
  c1ExportType,
  c1ExportValues,
  c1FitProblem,
  c1Pace,
  c1PrintValues,
  c1Problem,
  c1Range,
  c1Read,
  c1SettingsOf,
  c1Takes,
  c1ToolOf,
  c1ToolsFor,
  c1Values,
  FOILS,
  IRON_ON_LABELS,
  IRON_ON_MATERIALS,
  ironOnRefusal,
  ironsMirrored,
  isC1Number,
  PATTERNS,
  PENS,
  PRINT_EFFECTS,
  TIPS,
} from "../src/shared/document/c1-tools.ts";
import { checkDocument, leanDocument } from "../src/shared/document/check.ts";
import { dataUrlOf } from "../src/shared/document/image.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Layer,
  PROCESSES,
  type Process,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { encodePng } from "../src/shared/png.ts";

const text = textOf("en");

/** A layer of a process with objects, on the artboard of the C1. */
function onC1(
  process: Process,
  objects: DrawObject[],
  more: Partial<Layer> = {},
): Document {
  return applyAll(
    createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
    [
      {
        type: "add-layer",
        layer: {
          id: "work",
          name: "Work",
          visible: true,
          locked: false,
          process,
          objects: [],
          ...more,
        },
        index: 1,
      },
      ...objects.map((object, index) => ({
        type: "add-object" as const,
        layer: "work",
        index,
        object,
      })),
    ],
  ).document;
}

const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };
const open: DrawObject = {
  id: "line",
  kind: "path",
  name: "Line",
  transform: [1, 0, 0, 1, 10, 10],
  style,
  process: null,
  d: "M0 0 L20 0",
};
const closed: DrawObject = {
  id: "box",
  kind: "rect",
  name: "Box",
  transform: [1, 0, 0, 1, 40, 10],
  style,
  process: null,
  width: 20,
  height: 10,
  cornerRadius: 0,
};
const words = (font: string): DrawObject =>
  ({
    id: `text-${font.replace(/\s/g, "")}`,
    kind: "text",
    name: `Text ${font}`,
    transform: [1, 0, 0, 1, 10, 40],
    style,
    process: null,
    text: "Anna",
    fontFamily: font,
    fontSize: 10,
    d: "M0 0 L5 -8 L10 0 Z",
  }) as unknown as DrawObject;

describe("the tools of the C1", () => {
  it("offer no tool of Object.prototype for a process such as constructor", () => {
    for (const process of ["constructor", "__proto__", "toString"]) {
      assert.deepEqual(c1ToolsFor(process as Process), []);
    }
    const processing = { cut: "CUT" };
    const typed = c1ExportType(
      { process: "cut" },
      "__proto__" as Process,
      processing,
    );
    assert.equal(typed, processing);
    assert.equal(Object.getPrototypeOf(typed), Object.prototype);
  });

  it("are offered by process, each with its settings and their ranges", () => {
    assert.deepEqual(c1ToolsFor("none"), []);
    assert.equal(c1ToolsFor("cut")[0], "fine-cut");
    assert.equal(c1ToolsFor("score")[0], "emboss-line");
    assert.equal(c1ToolsFor("engrave-vector")[0], "print");
    assert.deepEqual(c1ToolsFor("engrave-raster"), ["print"]);
    for (const tool of C1_TOOLS) {
      const takes = c1Takes(tool);
      assert.ok(takes.length >= 2, tool);
      for (const key of takes) {
        const fallback = c1Default(tool, key, true);
        if (isC1Number(key)) {
          const [low, high] = c1Range(tool, key);
          assert.ok(low < high);
          assert.equal(typeof fallback, "number");
        }
      }
    }
    assert.deepEqual(c1Takes("print"), ["effect", "bleed"]);
    assert.deepEqual(c1Takes("pen-line").at(-1), "width");
    assert.deepEqual(c1Range("rotary", "pressure"), [50, 4600]);
    assert.deepEqual(c1Range("pen-line", "pressure"), [50, 200]);
    assert.deepEqual(c1Range("emboss-line", "pressure"), [50, 1000]);
    assert.deepEqual(c1Range("fine-cut", "pressure"), [50, 2000]);
    assert.deepEqual(c1Range("knife", "passes"), [1, 50]);
    assert.deepEqual(c1Range("deep-cut", "passes"), [1, 20]);
    assert.deepEqual(c1Range("ultrasonic", "power"), [1, 100]);
    assert.equal(c1Default("print", "bleed"), false);
    assert.equal(c1Default("print", "effect"), "vivid");
    assert.equal(c1Default("foil-line", "foil"), "gold");
    assert.equal(c1Default("emboss-line", "foil"), "none");
    assert.equal(c1Default("foil-fill", "spacing"), 0.3);
    assert.equal(c1Default("pen-fill", "spacing"), 0.4);
    assert.equal(c1Default("emboss-fill", "spacing"), 0.25);
    assert.equal(
      c1Default("ultrasonic", "speed"),
      c1Values("ultrasonic").speed,
    );
    assert.equal(isC1Number("foil"), false);
    for (const key of ["temperature", "angle", "pattern", "power", "width"]) {
      assert.notEqual(c1Default("pen-fill", key as C1Key), undefined);
    }
  });

  it("are refused where their settings are wrong", () => {
    assert.match(c1Problem(null) as string, /object with its tool/);
    assert.match(c1Problem([]) as string, /object with its tool/);
    assert.match(c1Problem({ tool: "saw" }) as string, /one of fine-cut/);
    assert.match(
      c1Problem({ tool: "fine-cut", foil: "gold" }) as string,
      /takes no foil/,
    );
    assert.match(
      c1Problem({ tool: "foil-line", foil: "copper" }) as string,
      /foil is one of/,
    );
    assert.match(
      c1Problem({ tool: "fine-cut", pressure: 4000 }) as string,
      /pressure of 50 to 2000/,
    );
    assert.match(
      c1Problem({ tool: "fine-cut", passes: 1.5 }) as string,
      /passes of 1 to 20, whole/,
    );
    assert.match(
      c1Problem({ tool: "foil-line", temperature: 75 }) as string,
      /steps of 10/,
    );
    assert.match(
      c1Problem({ tool: "foil-fill", tip: "fine" }) as string,
      /bold tip/,
    );
    assert.equal(
      c1Problem({ tool: "foil-fill", tip: "bold", speed: undefined }),
      null,
    );
    assert.equal(c1Problem({ tool: "print", bleed: false }), null);
    assert.equal(c1FitProblem("fine-cut", "cut"), null);
    assert.match(c1FitProblem("print", "cut") as string, /cuts takes one of/);
    assert.match(c1FitProblem("print", "score") as string, /scores/);
    assert.match(
      c1FitProblem("fine-cut", "engrave-vector") as string,
      /engraves shapes/,
    );
    assert.match(c1FitProblem("fine-cut", "print-and-cut") as string, /prints/);
    assert.match(
      c1FitProblem("fine-cut", "none") as string,
      /without a process/,
    );
  });

  it("fill as far apart as their tip asks, also for the time that a layer takes", () => {
    const spacing = (c1: C1Settings) =>
      c1Pace({ process: "engrave-vector", c1 }, "engrave-vector")?.spacing;
    assert.equal(spacing({ tool: "emboss-fill" }), 0.25);
    assert.equal(spacing({ tool: "emboss-fill", tip: "bold" }), 0.3);
    assert.equal(
      c1Values("emboss-fill", { tip: "bold" }).lineOffset,
      spacing({ tool: "emboss-fill", tip: "bold" }),
    );
    assert.equal(
      spacing({ tool: "emboss-fill", tip: "bold", spacing: 0.7 }),
      0.7,
    );
  });

  it("know the tool of a layer, its own or the first of its process", () => {
    assert.equal(c1ToolOf({ process: "cut" }), "fine-cut");
    assert.equal(
      c1ToolOf({ process: "cut", c1: { tool: "rotary" } }),
      "rotary",
    );
    assert.equal(
      c1ToolOf({ process: "cut", c1: { tool: "print" } }),
      "fine-cut",
    );
    assert.equal(c1ToolOf({ process: "none" }), null);
    assert.deepEqual(
      c1SettingsOf({ process: "score", c1: { tool: "rotary" } }),
      {},
    );
    assert.deepEqual(
      c1SettingsOf({ process: "cut", c1: { tool: "rotary", speed: 9 } }),
      { tool: "rotary", speed: 9 },
    );
  });

  it("give xTool Studio its values of every tool", () => {
    for (const tool of C1_TOOLS.filter((each) => each !== "print")) {
      const values = c1Values(tool as Exclude<typeof tool, "print">, {
        pressure: 60,
        speed: 7,
        passes: 2,
      });
      assert.equal(values.speed, 7, tool);
      assert.ok(values.processingTechnology, tool);
      assert.ok(values.processHead, tool);
    }
    const foil = c1Values("foil-fill", {
      foil: "silver",
      tip: "bold",
      temperature: 90,
      spacing: 0.5,
      angle: 45,
      pattern: "zigzag",
    });
    assert.equal(foil.foilColor, "silvery");
    assert.equal(foil.temperature_c, 90);
    assert.equal(foil.lineOffset, 0.5);
    assert.equal(foil.lineRangle, 45);
    assert.equal(foil.fillMode, 1);
    assert.equal(c1Values("foil-line").temperature_c, 100);
    const emboss = c1Values("emboss-line", { tip: "fine", pressure: 300 });
    assert.equal(emboss.press, "regular");
    assert.equal(emboss.brushValue, 300);
    const pen = c1Values("pen-line", { pen: "red", width: 0.8 });
    assert.equal(pen.brush, "Office brush 1 red");
    assert.equal(pen.strokeWidth, 0.8);
    assert.equal(c1Values("pen-fill").strokeWidth, undefined);
    assert.equal(c1Values("ultrasonic", { power: 40 }).ultraTempPower, 40);
    assert.equal(c1Values("fine-cut", { pressure: 99 }).cutValue, 99);
    assert.deepEqual(c1PrintValues(undefined, true), { bleedLine: 1 });
    assert.deepEqual(
      c1PrintValues({ effect: "plain-paper", bleed: false }, true),
      {
        printEffect: c1PrintValues({ effect: "plain-paper" }, false)
          .printEffect,
      },
    );
    assert.deepEqual(c1ExportType({ process: "score" }, "score", {}), {
      score: C1_TOOL_INFO["emboss-line"].type,
    });
    assert.deepEqual(c1ExportType({ process: "none" }, "none", { cut: "X" }), {
      cut: "X",
    });
    assert.deepEqual(c1ExportValues({ process: "none" }, "none"), {});
    assert.deepEqual(
      c1ExportValues(
        { process: "print-and-cut", ironOn: "light-paper" },
        "print-and-cut",
      ),
      { printEffect: "lightTransfer", bleedLine: 1 },
    );
    assert.equal(
      c1ExportValues(
        {
          process: "print-and-cut",
          ironOn: "light-paper",
          c1: { tool: "print", effect: "vivid" },
        },
        "print-and-cut",
      ).printEffect,
      c1PrintValues({ effect: "vivid" }, false).printEffect,
    );
    assert.equal(
      c1ExportValues({ process: "cut", c1: { tool: "rotary" } }, "cut")
        .processHead,
      "DISC",
    );
  });

  it("come back from the values of xTool Studio as the settings that wrote them", () => {
    const every: readonly C1Settings[] = [
      { tool: "fine-cut", pressure: 150, speed: 80, passes: 2 },
      { tool: "deep-cut" },
      { tool: "deep-cut", passes: 3 },
      { tool: "knife", pressure: 900, passes: 12 },
      { tool: "rotary", speed: 30 },
      { tool: "ultrasonic", power: 40, passes: 2 },
      { tool: "ultrasonic-chop" },
      { tool: "ultrasonic-chop", passes: 3 },
      { tool: "ultrasonic-punch" },
      { tool: "emboss-line", foil: "silver", tip: "fine" },
      { tool: "foil-line", foil: "rose-gold", tip: "medium", temperature: 70 },
      { tool: "pen-line", pen: "blue", width: 2 },
      { tool: "print", effect: "anti-bleed", bleed: true },
      { tool: "emboss-fill", tip: "bold", spacing: 0.5, angle: 45 },
      { tool: "emboss-fill", tip: "bold" },
      { tool: "foil-fill", pattern: "spiral", temperature: 50 },
      { tool: "pen-fill", pen: "green", pattern: "zigzag", spacing: 1 },
    ];
    for (const c1 of every) {
      const process = PROCESSES.find((each) =>
        c1ToolsFor(each).includes(c1.tool as (typeof C1_TOOLS)[number]),
      ) as Process;
      const layer = { process, c1 };
      const type = c1ExportType(layer, process, {})[process] as string;
      const values = c1ExportValues(layer, process);
      assert.deepEqual(c1Read(type, values), c1, JSON.stringify(c1));
    }
    // The first tool of a process as xTool Studio starts it is what a layer has anyway.
    for (const process of ["cut", "score", "engrave-vector"] as const) {
      const type = c1ExportType({ process }, process, {})[process] as string;
      assert.equal(
        c1Read(type, c1ExportValues({ process }, process)),
        undefined,
      );
    }
    // A value that the tool can't have is left out, and another machine has no tool.
    assert.deepEqual(c1Read("DQ_CUT", { cutValue: 1e9, speed: 25 }), {
      tool: "knife",
      speed: 25,
    });
    assert.equal(c1Read("VECTOR_CUTTING", { speed: 25 }), undefined);
  });

  it("know the materials ironed onto fabric and which go mirrored", () => {
    assert.deepEqual(
      IRON_ON_MATERIALS.map((material) => ironsMirrored(material)),
      [true, true, false],
    );
    assert.equal(ironsMirrored(undefined), false);
    assert.equal(IRON_ON_LABELS.vinyl, "heat transfer vinyl");
    assert.equal(ironOnRefusal("A", "cut", "vinyl"), null);
    assert.match(
      ironOnRefusal("A", "print-and-cut", "vinyl") as string,
      /Only a layer that cuts/,
    );
    assert.match(ironOnRefusal("A", "score", "dark-paper") as string, /scores/);
    assert.match(
      ironOnRefusal("A", "none", "dark-paper") as string,
      /no process/,
    );
    assert.equal(ironOnRefusal("A", "none", null), null);
    assert.equal(ironOnRefusal("A", "print-and-cut", "light-paper"), null);
    assert.equal(ironOnNote("vinyl"), IRON_ON_NOTE);
    assert.equal(ironOnNote("dark-paper"), PAPER_NOTES["dark-paper"]);
  });
});

describe("the check of the C1", () => {
  it("finds open paths for a tool that fills, outline fonts for a pen, tools not offered and iron-on", () => {
    const fill = onC1("engrave-vector", [open, closed], {
      c1: { tool: "pen-fill" },
    });
    assert.deepEqual(
      c1Items(fill, () => true),
      [{ kind: "fill-open", ids: ["line"], layer: "work" }],
    );
    const pen = onC1("score", [words("Inter"), words("Hershey Sans")], {
      c1: { tool: "foil-line" },
    });
    assert.deepEqual(
      c1Items(pen, () => true),
      [{ kind: "pen-outline", ids: ["text-Inter"], layer: "work" }],
    );
    const unlisted = onC1("cut", [closed], {
      c1: { tool: "ultrasonic-punch" },
      ironOn: "vinyl",
    });
    assert.deepEqual(
      c1Items(unlisted, () => true).map((item) => item.kind),
      ["tool-unlisted", "iron-on"],
    );
    // An object that says the process of its layer itself runs with its tool too, and one
    // of another process doesn't.
    const own = onC1(
      "engrave-vector",
      [
        { ...open, process: "engrave-vector" },
        { ...open, id: "cut", name: "Cut", process: "cut" },
      ],
      { c1: { tool: "pen-fill" } },
    );
    assert.deepEqual(
      c1Items(own, () => true).map(({ ids }) => ids),
      [["line"]],
    );
    // Off the C1, or nothing on the layer: nothing found.
    assert.deepEqual(
      c1Items(unlisted, () => false),
      [],
    );
    assert.deepEqual(
      c1Items(onC1("none", [closed]), () => true),
      [],
    );
    // A picture on paper for light fabric that is no PNG can't be mirrored.
    const jpeg: DrawObject = {
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 10,
      height: 10,
      src: "data:image/jpeg;base64,/9j/",
    } as DrawObject;
    const paper = onC1("print-and-cut", [jpeg], { ironOn: "light-paper" });
    assert.deepEqual(
      c1Items(paper, () => true).map((item) => item.kind),
      ["iron-on", "iron-on-picture"],
    );
    // A PNG can, also where the check has its size alone, as in the window and the chat.
    const png = encodePng({
      width: 4,
      height: 4,
      rgba: new Uint8Array(64).fill(200),
    });
    const found = (bytes: Uint8Array) => {
      const printed = onC1(
        "print-and-cut",
        [{ ...jpeg, src: dataUrlOf(bytes, "image/png") } as DrawObject],
        { ironOn: "light-paper" },
      );
      const kinds = checkDocument(printed).map((each) => each.kind);
      assert.deepEqual(
        checkDocument(leanDocument(printed)).map((each) => each.kind),
        kinds,
      );
      return kinds.includes("iron-on-picture");
    };
    assert.equal(found(png), false);
    // One of 4 bits, or interlaced, isn't read by its pixels.
    for (const [at, value] of [
      [24, 4],
      [28, 1],
    ] as const) {
      const other = Uint8Array.from(png);
      other[at] = value;
      assert.equal(found(other), true);
    }
    for (const kind of [
      "iron-on",
      "iron-on-picture",
      "fill-open",
      "pen-outline",
      "tool-unlisted",
    ] as const) {
      assert.ok(text(`check.${kind}`, { count: 1, layer: "Work" }).length > 20);
    }
  });

  it("refuses a tool for what it can't make", () => {
    const fill = onC1("engrave-vector", [open]);
    const layer = fill.layers[1] as Layer;
    assert.match(
      c1ToolRefusal(fill, layer, "emboss-fill") as string,
      /open path/,
    );
    assert.equal(c1ToolRefusal(fill, layer, "print"), null);
    // Nothing makes a helper, whatever tool the layer has.
    const helped = onC1("engrave-vector", [{ ...open, helper: true }]);
    assert.equal(
      c1ToolRefusal(helped, helped.layers[1] as Layer, "emboss-fill"),
      null,
    );
    const pen = onC1("score", [words("Inter")]);
    assert.match(
      c1ToolRefusal(pen, pen.layers[1] as Layer, "pen-line") as string,
      /pen-fill/,
    );
    assert.equal(c1ToolRefusal(pen, pen.layers[1] as Layer, "fine-cut"), null);
  });
});

describe("the tool of the C1 from the chat", () => {
  it("is set, kept for the same tool, let go and refused", () => {
    const document = onC1("score", [words("Hershey Sans")]);
    const layer = document.layers[1] as Layer;
    assert.deepEqual(c1LayerPatch(document, layer, {}), {});
    assert.deepEqual(
      c1LayerPatch(document, layer, { c1: { tool: "foil-line", foil: "red" } }),
      { c1: { tool: "foil-line", foil: "red" } },
    );
    const own = {
      ...layer,
      c1: { tool: "foil-line", foil: "red" } as C1Settings,
    };
    assert.deepEqual(c1LayerPatch(document, own, { c1: { speed: 20 } }), {
      c1: { tool: "foil-line", foil: "red", speed: 20 },
    });
    assert.deepEqual(c1LayerPatch(document, own, { c1: null }), {
      c1: undefined,
    });
    // A new process lets go of a tool that it doesn't take, and keeps one that it does.
    assert.deepEqual(c1LayerPatch(document, own, { process: "cut" }), {
      c1: undefined,
    });
    assert.deepEqual(c1LayerPatch(document, own, { process: "score" }), {});
    assert.throws(
      () => c1LayerPatch(document, own, { c1: { tool: "fine-cut" } }),
      /doesn't run Work/,
    );
    assert.throws(
      () => c1LayerPatch(document, own, { c1: { pressure: 5000 } }),
      /is wrong/,
    );
    const outlined = onC1("score", [words("Inter")]);
    assert.throws(
      () =>
        c1LayerPatch(outlined, outlined.layers[1] as Layer, {
          c1: { tool: "pen-line" },
        }),
      /outline font/,
    );
    assert.throws(
      () => c1LayerPatch(document, { ...layer, process: "none" }, { c1: {} }),
      /has no process/,
    );
    assert.ok(c1Input.safeParse({ tool: "pen-line", pen: "blue" }).success);
  });

  it("makes a layer of a material ironed on, or none", () => {
    const document = onC1("cut", [closed]);
    const layer = document.layers[1] as Layer;
    assert.deepEqual(c1LayerPatch(document, layer, { ironOn: "vinyl" }), {
      ironOn: "vinyl",
    });
    assert.deepEqual(c1LayerPatch(document, layer, { ironOn: null }), {
      ironOn: undefined,
    });
    assert.throws(
      () =>
        c1LayerPatch(
          document,
          { ...layer, process: "score" },
          {
            ironOn: "dark-paper",
          },
        ),
      DocumentError,
    );
  });
});

describe("the row of a layer on the C1", () => {
  it("offers the tools of its process, their values and the materials ironed on", () => {
    const cut = onC1("cut", []).layers[1] as Layer;
    const html = c1RowHtml(cut, text);
    assert.match(html, /data-act="c1-tool"/);
    assert.match(html, /data-act="c1-pressure"/);
    assert.match(html, /data-act="iron-on"/);
    assert.match(html, /value="vinyl"/);
    const print = { ...cut, process: "print-and-cut" as const };
    const printed = c1RowHtml(print, text);
    assert.doesNotMatch(printed, /data-act="c1-tool"/);
    assert.match(printed, /data-act="c1-bleed"/);
    assert.doesNotMatch(printed, /value="vinyl"/);
    assert.match(printed, /value="light-paper"/);
    const foil = {
      ...cut,
      process: "score" as const,
      c1: { tool: "foil-line", foil: "silver", speed: 30 } as C1Settings,
      ironOn: undefined,
    };
    const foiled = c1RowHtml(foil, text);
    assert.match(foiled, /value="silver" selected/);
    assert.match(foiled, /value="30"/);
    assert.doesNotMatch(foiled, /data-act="iron-on"/);
    const none = { ...cut, process: "none" as const };
    assert.equal(c1RowHtml(none, text), "");
    // The numbers as the language writes them, typed and xTool Studio's own.
    const pen = {
      ...cut,
      process: "score" as const,
      c1: { tool: "pen-line", width: 0.5 } as C1Settings,
      ironOn: undefined,
    };
    assert.match(
      c1RowHtml(pen, textOf("de")),
      /name="c1-width" value="0,5" placeholder="0,4"/,
    );
    assert.match(
      c1RowHtml(pen, text),
      /name="c1-width" value="0.5" placeholder="0.4"/,
    );
    const ironed = c1RowHtml({ ...cut, ironOn: "vinyl" }, text);
    assert.match(ironed, /value="vinyl" selected/);
    for (const choices of [FOILS, TIPS, PENS, PATTERNS, PRINT_EFFECTS]) {
      assert.ok(choices.length > 1);
    }
  });

  it("changes the layer by a field, or says null for a wrong value", () => {
    const cut = onC1("cut", []).layers[1] as Layer;
    assert.deepEqual(typedC1(cut, "iron-on", "vinyl"), { ironOn: "vinyl" });
    assert.deepEqual(typedC1(cut, "iron-on", ""), { ironOn: undefined });
    assert.equal(typedC1(cut, "iron-on", "linen"), null);
    assert.equal(
      typedC1({ ...cut, process: "score" }, "iron-on", "dark-paper"),
      null,
    );
    assert.deepEqual(typedC1(cut, "c1-tool", "rotary"), {
      c1: { tool: "rotary" },
    });
    assert.equal(typedC1(cut, "c1-tool", "print"), null);
    assert.deepEqual(typedC1(cut, "c1-pressure", "300"), {
      c1: { tool: "fine-cut", pressure: 300 },
    });
    assert.deepEqual(typedC1(cut, "c1-pressure", ""), {
      c1: { tool: "fine-cut" },
    });
    assert.equal(typedC1(cut, "c1-pressure", "lots"), null);
    assert.equal(typedC1(cut, "c1-pressure", "9000"), null);
    const print = { ...cut, process: "print-and-cut" as const };
    assert.deepEqual(typedC1(print, "c1-bleed", false), {
      c1: { tool: "print", bleed: false },
    });
    const foil = {
      ...cut,
      process: "score" as const,
      c1: { tool: "foil-line" } as C1Settings,
    };
    assert.deepEqual(typedC1(foil, "c1-foil", "red"), {
      c1: { tool: "foil-line", foil: "red" },
    });
    assert.equal(typedC1(foil, "c1-foil", ""), null);
  });
});

describe("a layer of the document", () => {
  it("takes the tool of the C1 and a material ironed on only where they are right", () => {
    const base = createDocument();
    const layer = (more: object) =>
      applyAll(base, [
        {
          type: "add-layer",
          layer: {
            id: "l",
            name: "L",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
            ...more,
          } as Layer,
          index: 1,
        },
      ]);
    assert.doesNotThrow(() =>
      layer({ c1: { tool: "rotary" }, ironOn: "vinyl" }),
    );
    assert.throws(() => layer({ c1: { tool: "saw" } }), /C1 tool/);
    assert.throws(() => layer({ ironOn: true }), /ironed onto fabric/);
    for (const process of PROCESSES) {
      assert.ok(Array.isArray(c1ToolsFor(process)));
    }
  });
});

describe("the rest of the C1 in the window and the check", () => {
  it("shows the bleed of the ink as set, and runs another process by its first tool", () => {
    const print = {
      ...(onC1("print-and-cut", []).layers[1] as Layer),
      c1: { tool: "print", bleed: false } as C1Settings,
    };
    assert.doesNotMatch(
      c1RowHtml(print, text),
      /data-act="c1-bleed"[^>]*checked/,
    );
    assert.match(
      c1RowHtml(
        {
          ...print,
          process: "engrave-raster",
          c1: { tool: "print", bleed: true },
        },
        text,
      ),
      /checked aria-label/,
    );
    assert.deepEqual(c1ExportType({ process: "cut" }, "score", {}), {
      score: C1_TOOL_INFO["emboss-line"].type,
    });
  });

  it("leaves pictures to a tool that fills, and places a finding at the shapes", () => {
    const picture = {
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 10,
      height: 10,
      src: "data:image/png;base64,AAAA",
    } as DrawObject;
    const filled = onC1("engrave-vector", [picture], {
      c1: { tool: "emboss-fill" },
    });
    assert.deepEqual(
      c1Items(filled, () => true),
      [],
    );
    assert.equal(
      c1ToolRefusal(filled, filled.layers[1] as Layer, "pen-fill"),
      null,
    );
    const lines = onC1("engrave-vector", [open], {
      c1: { tool: "pen-fill" },
    });
    const found = checkDocument(lines).find(
      (each) => each.kind === "fill-open",
    );
    assert.equal(typeof found?.places[0]?.x, "number");
  });

  it("names the steps of the row of a layer", () => {
    const document = onC1("cut", []);
    assert.equal(
      layerPatchEdit(document, "work", { c1: { tool: "rotary" } })?.label,
      "Run Work with the rotary of the C1",
    );
    const own = applyAll(document, [
      {
        type: "update-layer",
        id: "work",
        patch: { c1: { tool: "rotary" }, ironOn: "vinyl" },
      },
    ]).document;
    assert.equal(
      layerPatchEdit(own, "work", { c1: undefined })?.label,
      "Run Work with the first tool of the C1",
    );
    assert.equal(
      layerPatchEdit(document, "work", { ironOn: "vinyl" })?.label,
      "Make Work of heat transfer vinyl",
    );
    assert.equal(
      layerPatchEdit(own, "work", { ironOn: undefined })?.label,
      "Make Work of no material ironed on",
    );
  });
});
