import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { jobHtml } from "../src/renderer/job-view.ts";
import { layerRows } from "../src/renderer/layers.ts";
import {
  boxWords,
  NAME_LETTERS,
  shownName,
} from "../src/renderer/object-name.ts";
import { workEdit, workOf } from "../src/renderer/tools/work.ts";
import { workRow, workRowHtml } from "../src/renderer/work-row.ts";
import { boxEdit, boxRebuild } from "../src/shared/document/box.ts";
import { MACHINES, type Machine } from "../src/shared/document/machines.ts";
import {
  ownWork,
  ownWorkKey,
} from "../src/shared/document/material-library.ts";
import {
  DEFAULT_MODULES,
  MATERIALS,
} from "../src/shared/document/materials.ts";
import {
  type Document,
  type DrawObject,
  layerHolding,
  type Process,
  processOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { type Locale, textOf } from "../src/shared/i18n.ts";

const machine = (id: string) =>
  MACHINES.find((each) => each.id === id) as Machine;
const start = startDocument("en");
const engrave = start.layers.find((each) => each.process !== "cut")
  ?.id as string;
const cut = start.layers.find((each) => each.process === "cut")?.id as string;
const line = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

const rect = (
  id: string,
  layer = engrave,
  more: Partial<DrawObject> = {},
): Operation => ({
  type: "add-object",
  layer,
  index: 0,
  object: {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, 10, 10],
    style: line,
    process: null,
    width: 40,
    height: 20,
    cornerRadius: 0,
    ...more,
  } as DrawObject,
});
const picture = (id: string, layer = engrave): Operation => ({
  type: "add-object",
  layer,
  index: 0,
  object: {
    id,
    kind: "image",
    name: "Cat",
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 10,
    height: 10,
    src: "data:image/png;base64,iVBORw0KGgo=",
  },
});
const drawn = (...operations: Operation[]) =>
  applyAll(start, operations).document;
const with_ = (document: Document, ...operations: Operation[]) =>
  applyAll(document, operations).document;
const row = (document: Document, ids: string[], locale: Locale = "en") => {
  const work = workOf(document, ids);
  assert.ok(work);
  return workRow(document, work, locale);
};

describe("what the machine does with the selection", () => {
  it("is what its layer does, with what else the laser can do", () => {
    const document = drawn(rect("rect-1"), rect("rect-2", cut));
    assert.equal(workOf(document, []), null);
    assert.deepEqual(workOf(document, ["rect-1"]), {
      process: "engrave-vector",
      choices: ["engrave-vector", "score", "cut"],
      layer: layerHolding(document, "rect-1"),
    });
    // Of two that differ, neither what it does nor whose values it takes.
    const both = workOf(document, ["rect-1", "rect-2"]);
    assert.equal(both?.process, null);
    assert.equal(both?.layer, null);
  });

  it("leaves out what only helps to draw, and a crystal, whose layer has its points", () => {
    const document = drawn(rect("rect-1", engrave, { helper: true }));
    assert.equal(workOf(document, ["rect-1"]), null);
    const crystal = startDocument("en", machine("x1-crystal"));
    const block = with_(crystal, rect("rect-1", crystal.layers[0]?.id));
    assert.equal(workOf(block, ["rect-1"]), null);
  });

  it("engraves a picture in raster, and prints on the O1", () => {
    const document = with_(
      drawn(rect("rect-1")),
      {
        type: "update-layer",
        id: engrave,
        patch: { process: "engrave-raster" },
      },
      picture("image-1"),
    );
    assert.deepEqual(workOf(document, ["image-1"])?.choices, [
      "engrave-raster",
    ]);
    const o1 = startDocument("en", machine("o1"));
    const print = o1.layers[0]?.id;
    const printed = with_(o1, picture("image-1", print), rect("rect-1", print));
    for (const id of ["image-1", "rect-1"]) {
      assert.deepEqual(workOf(printed, [id])?.choices, ["print-and-cut"]);
    }
    // A drawing that the O1 prints and the X1 cuts has both.
    const mixed = with_(drawn(rect("rect-1"), picture("image-1")), {
      type: "add-layer",
      layer: {
        id: "print",
        name: "Print",
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: [],
      },
      index: 2,
    });
    assert.deepEqual(workOf(mixed, ["rect-1"])?.choices, [
      "engrave-vector",
      "score",
      "cut",
      "print-and-cut",
    ]);
  });
});

describe("the choice of what the machine does", () => {
  it("moves the object onto the layer that does it, in the red of cutting", () => {
    const document = drawn(rect("rect-1"), rect("rect-2", cut));
    const edit = workEdit(document, ["rect-1"], "cut", "Cut 2");
    assert.equal(edit?.label, "Set the process of rect-1 to cut");
    const after = with_(document, ...(edit?.operations ?? []));
    assert.equal(layerHolding(after, "rect-1").id, cut);
    assert.deepEqual(layerHolding(after, "rect-1").objects, [
      "rect-2",
      "rect-1",
    ]);
    assert.equal(after.objects["rect-1"]?.style.stroke, "#e03131");
    assert.equal(after.layers.length, document.layers.length);
    // Back again, it is black as before.
    const back = with_(
      after,
      ...(workEdit(after, ["rect-1"], "engrave-vector", "Engrave")
        ?.operations ?? []),
    );
    assert.equal(layerHolding(back, "rect-1").id, engrave);
    assert.equal(back.objects["rect-1"]?.style.stroke, "#000000");
    // Nothing to do where it does it already.
    assert.equal(workEdit(after, ["rect-1"], "cut", "Cut"), null);
  });

  it("makes a layer under the name, with the values of the material, where the drawing has none", () => {
    const document = drawn(
      rect("rect-1"),
      rect("rect-2", engrave, { style: { ...line, stroke: "#123456" } }),
    );
    const laser = { power: 20, speed: 100, passes: 1 };
    const edit = workEdit(document, ["rect-1", "rect-2"], "score", "Score", {
      laser,
    });
    assert.equal(edit?.label, "Set the process of 2 objects to score");
    const after = with_(document, ...(edit?.operations ?? []));
    const layer = after.layers.at(-1);
    assert.equal(layer?.name, "Score");
    assert.deepEqual(layer?.laser, laser);
    // One on the other as before, each in the colour that it had.
    assert.deepEqual(layer?.objects, ["rect-2", "rect-1"]);
    assert.equal(after.objects["rect-2"]?.style.stroke, "#123456");
    assert.equal(after.objects["rect-1"]?.style.stroke, "#000000");
  });

  it("takes the process of its own from an object, and leaves it where its layer does the same", () => {
    const document = drawn(
      rect("rect-1", engrave, {
        process: "cut",
        style: { ...line, stroke: "#e03131" },
      }),
      rect("rect-2", engrave, { style: { ...line, fill: "#000000" } }),
    );
    const edit = workEdit(document, ["rect-1"], "engrave-vector", "Engrave");
    const after = with_(document, ...(edit?.operations ?? []));
    assert.equal(after.objects["rect-1"]?.process, null);
    assert.equal(after.objects["rect-1"]?.style.stroke, "#000000");
    assert.equal(layerHolding(after, "rect-1").id, engrave);
    // So does one in a colour of its own, which loses its process alone.
    const blue = drawn(
      rect("rect-1", engrave, {
        process: "cut",
        style: { ...line, stroke: "#0000ff" },
      }),
    );
    assert.deepEqual(
      workEdit(blue, ["rect-1"], "engrave-vector", "Engrave")?.operations,
      [{ type: "update-object", id: "rect-1", patch: { process: null } }],
    );
    // A filled shape keeps its look: only a bare outline says by its colour what it is.
    const filled = with_(
      document,
      ...(workEdit(document, ["rect-2"], "cut", "Cut")?.operations ?? []),
    );
    assert.equal(filled.objects["rect-2"]?.style.fill, "#000000");
    assert.equal(processOf(filled, "rect-2"), "cut");
    assert.equal(layerHolding(filled, "rect-2").id, cut);
  });
});

describe("the row of the inspector that says it", () => {
  it("asks for a material until the layer has its values, then says them", () => {
    const document = drawn(rect("rect-1"));
    assert.deepEqual(row(document, ["rect-1"], "de"), {
      label: "Laser",
      process: "engrave-vector",
      choices: [
        { process: "engrave-vector", label: "Gravieren" },
        { process: "score", label: "Ritzen" },
        { process: "cut", label: "Schneiden" },
      ],
      values: {
        text: "Noch ohne Leistung und Tempo: Material wählen",
        missing: true,
      },
    });
    const set = with_(document, {
      type: "update-layer",
      id: engrave,
      patch: { laser: { power: 12.5, speed: 300, passes: 1 } },
    });
    assert.deepEqual(row(set, ["rect-1"], "de").values, {
      text: "Engrave: 12,5 %, 300 mm/s",
      missing: false,
    });
    // A material that says nothing for the process: the layer alone.
    const chosen: Document = {
      ...document,
      material: { id: "slate-5" } as unknown as NonNullable<
        Document["material"]
      >,
    };
    assert.deepEqual(row(chosen, ["rect-1"]).values, {
      text: "Layer Engrave",
      missing: false,
    });
  });

  it("names the machine, and what it does in its words", () => {
    for (const [id, label, process] of [
      ["c1", "Cutter", "Cut"],
      ["o1", "Printer", "Print"],
    ] as const) {
      const document = startDocument("en", machine(id));
      const layer = document.layers.at(-1)?.id;
      const said = row(with_(document, rect("rect-1", layer)), ["rect-1"]);
      assert.equal(said.label, label);
      assert.ok(said.choices.some((each) => each.label === process));
      assert.equal(said.values?.missing, false);
    }
    // What the O1 prints of a drawing for the X1.
    const document = drawn(
      rect("rect-1", engrave, { process: "print-and-cut" }),
      rect("rect-2", engrave, { process: "none" }),
    );
    assert.equal(row(document, ["rect-1"]).label, "Machine");
    assert.equal(
      row(document, ["rect-1"]).choices.at(-1)?.label,
      "Print & cut",
    );
    assert.equal(row(document, ["rect-2"]).choices.at(-1)?.label, "Nothing");
  });

  it("is a list to choose from, or the word alone where there is no choice", () => {
    const document = drawn(rect("rect-1"), rect("rect-2", cut));
    const one = workRowHtml(row(document, ["rect-1"]), "en");
    assert.match(one, /<option value="engrave-vector" selected>Engrave</);
    assert.match(one, /<option value="cut" data-act="work:cut">Cut</);
    assert.match(one, /data-act="work:material"/);
    const both = workRowHtml(row(document, ["rect-1", "rect-2"]), "de");
    assert.match(both, /<select name="work" title=/);
    assert.match(both, /<option value="" selected disabled>Verschieden</);
    assert.doesNotMatch(both, /work-values/);
    const o1 = startDocument("en", machine("o1"));
    const printed = with_(o1, rect("rect-1", o1.layers[0]?.id));
    const alone = workRowHtml(row(printed, ["rect-1"]), "en");
    assert.match(alone, /<span class="work-only process-print-and-cut">Print</);
    assert.match(alone, /data-act="work:layer"/);
  });

  it("is the first row of the inspector", () => {
    const document = drawn(rect("rect-1"));
    const html = inspectorHtml(inspect(document, ["rect-1"], () => null, "de"));
    assert.ok(html.indexOf('name="work"') < html.indexOf('name="x"'));
    assert.match(html, /<strong>Rechteck 1<\/strong>/);
  });
});

describe("what the machine will do, under the findings of the check", () => {
  it("counts the objects of each process, with its power and speed", () => {
    const document = with_(
      drawn(
        rect("rect-1", cut),
        rect("rect-2", cut),
        rect("rect-3"),
        rect("rect-4", engrave, { helper: true }),
        rect("rect-5", engrave, { process: "none" }),
        rect("rect-6", engrave, { process: "cut" }),
      ),
      {
        type: "update-layer",
        id: cut,
        patch: { laser: { power: 60, speed: 12, passes: 1 } },
      },
    );
    const html = jobHtml(document, "de");
    assert.match(html, /Schneiden<\/span><span class="job-count">3 Objekte/);
    assert.match(html, /60 %, 12 mm\/s/);
    assert.match(html, /Gravieren<\/span><span class="job-count">1 Objekt</);
    // The layer that engraves has no values, as no material is chosen.
    assert.match(html, /1 % bei 20 mm\/s/);
    assert.match(html, /data-material>Material wählen/);
    // Nor did the material that the drawing names give it any: the layer is named.
    const named = jobHtml(
      with_(document, {
        type: "set-material",
        material: { id: "own-felt", name: "Felt" },
      }),
      "en",
    );
    const layer = document.layers.find(({ id }) => id === engrave)?.name;
    assert.ok(named.includes(`No power and no speed: ${layer}. Choose`));
    assert.match(named, /data-material>Choose a material/);
  });

  it("has the values of the material for an object that does other work than its layer", () => {
    const document = with_(
      drawn(rect("rect-1", cut, { process: "engrave-vector" }), rect("rect-2")),
      {
        type: "update-layer",
        id: cut,
        patch: { laser: { power: 60, speed: 12, passes: 1 } },
      },
      {
        type: "update-layer",
        id: engrave,
        patch: { laser: { power: 22, speed: 200, passes: 1 } },
      },
      { type: "set-material", material: { id: "plywood-3", name: "Birch" } },
    );
    const own = ownWork(document, DEFAULT_MODULES, MATERIALS);
    assert.deepEqual(Object.keys(own), [ownWorkKey(cut, "engrave-vector")]);
    assert.match(
      jobHtml(document, "en", own),
      /2 objects<\/span><span class="job-values">20 %, 300 mm\/s · 22 %, 200 mm\/s</,
    );
    // The library lacks the material, or has no values for that work.
    assert.deepEqual(ownWork(document, DEFAULT_MODULES, []), {});
    assert.deepEqual(
      ownWork(
        document,
        DEFAULT_MODULES,
        MATERIALS.map((each) => ({ ...each, laser: {} })),
      ),
      {},
    );
  });

  it("says nothing of an empty drawing, of a hidden layer, or of values that a printer has none of", () => {
    assert.equal(jobHtml(start), "");
    const hidden = with_(drawn(rect("rect-1")), {
      type: "update-layer",
      id: engrave,
      patch: { visible: false },
    });
    assert.equal(jobHtml(hidden), "");
    const o1 = startDocument("en", machine("o1"));
    const printed = jobHtml(with_(o1, rect("rect-1", o1.layers[0]?.id)));
    assert.match(printed, />Print</);
    assert.doesNotMatch(printed, /data-material/);
  });

  it("leaves the values out where a process has many", () => {
    let document = start;
    [10, 20, 30].forEach((power, at) => {
      document = with_(
        document,
        {
          type: "add-layer",
          layer: {
            id: `more-${at}`,
            name: `More ${at}`,
            visible: true,
            locked: false,
            process: "cut",
            laser: { power, speed: 10, passes: 1 },
            objects: [],
          },
          index: document.layers.length,
        },
        rect(`side-${at}`, `more-${at}`),
      );
    });
    assert.doesNotMatch(jobHtml(document), /job-values/);
  });
});

describe("the names of objects in the window", () => {
  const de = textOf("de");
  const text = (id: string, words: string): DrawObject =>
    ({ id, kind: "text", name: id, text: words }) as unknown as DrawObject;
  const shape = (id: string, more: object = {}): DrawObject =>
    ({ id, kind: "path", name: id, ...more }) as unknown as DrawObject;

  it("say the words of a text and the kind of a shape that has none", () => {
    assert.equal(
      shownName(text("text-1", " Familie Berg \nseit 1998"), de),
      "Familie Berg",
    );
    assert.equal(shownName(text("text-2", "  "), de), "Text 2");
    const long = shownName(text("text-3", "a".repeat(60)), de);
    assert.equal(long.length, NAME_LETTERS);
    assert.ok(long.endsWith("…"));
    assert.equal(shownName(shape("path-4"), de), "Pfad 4");
    assert.equal(
      shownName(shape("path-1", { generator: { type: "coaster" } }), de),
      "Untersetzer 1",
    );
  });

  it("stay as somebody gave them", () => {
    assert.equal(shownName(shape("path-4", { name: "Lid" }), de), "Lid");
    assert.equal(shownName(shape("wrench"), de), "wrench");
  });

  it("are those of the language for the panels of a box, a lid that comes later too", () => {
    const size = {
      width: 60,
      depth: 50,
      height: 40,
      thickness: 3,
      kerf: 0.1,
      outer: false,
      lid: false,
    };
    const made = boxEdit(start, size, {
      x: 5,
      y: 5,
      layer: cut,
      words: boxWords("de"),
    });
    const box = with_(start, ...made.operations);
    const names = (document: Document) =>
      Object.values(document.objects).map((each) => each.name);
    assert.ok(names(box).includes("Box 1 vorne"));
    const lidded = with_(
      box,
      ...boxRebuild(box, made.group, { ...size, lid: true }, boxWords("de"))
        .operations,
    );
    assert.ok(names(lidded).includes("Box 1 Deckel"));
  });
});

describe("the tree of the layers", () => {
  it("says of an object what the machine does with it where its layer does another", () => {
    const own = (process: Process | null) =>
      layerRows(drawn(rect("rect-1", engrave, { process })), textOf("de"));
    assert.match(
      own("cut"),
      /<span class="own-process process-cut"[^>]*>Schneiden/,
    );
    assert.doesNotMatch(own("engrave-vector"), /own-process/);
    assert.doesNotMatch(own("none"), /own-process/);
    assert.doesNotMatch(own(null), /own-process/);
    assert.match(own(null), />Rechteck 1</);
  });
});
