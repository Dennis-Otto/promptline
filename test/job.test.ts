import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  cutOrder,
  cutOrderEdit,
  jobTime,
  LINE_SPACING,
  spokenTime,
  TRAVEL_SPEED,
} from "../src/shared/document/job.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const rect = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...more,
  }) as DrawObject;

/** A document of its layers, each with its objects. */
function made(layers: { layer: Partial<Layer>; objects: DrawObject[] }[]) {
  const base = createDocument({ width: 400, height: 300 });
  return {
    ...base,
    layers: layers.map(({ layer, objects }, at) => ({
      id: `layer-${at + 1}`,
      name: `Layer ${at + 1}`,
      visible: true,
      locked: false,
      process: "cut",
      objects: objects.map((each) => each.id),
      ...layer,
    })),
    objects: Object.fromEntries(
      layers.flatMap(({ objects }) => objects.map((each) => [each.id, each])),
    ),
  } as Document;
}

/** Two parts, each with a hole, the parts listed first and far from the start. */
function parts(): Document {
  return made([
    {
      layer: { process: "cut" },
      objects: [
        rect("far", 200, 0, 50, 50),
        rect("near", 0, 0, 100, 100),
        rect("far-hole", 210, 10, 5, 5),
        rect("near-hole", 40, 40, 10, 10),
      ],
    },
  ]);
}

describe("the job of the laser", () => {
  it("cuts the holes before their parts, from each to the nearest", () => {
    const document = parts();
    const ids = document.layers[0]?.objects ?? [];
    assert.deepEqual(cutOrder(document, ids), [
      "near-hole",
      "far-hole",
      "far",
      "near",
    ]);
    const edit = cutOrderEdit(document);
    assert.ok(edit);
    assert.equal(edit.label, "Order the cuts inside out");
    const ordered = applyAll(document, edit.operations).document;
    assert.deepEqual(ordered.layers[0]?.objects, [
      "near-hole",
      "far-hole",
      "far",
      "near",
    ]);
    // In its order, nothing is left to do.
    assert.equal(cutOrderEdit(ordered), null);
    assert.equal(stepLabel(edit.label, "de"), "Schnittreihenfolge optimieren");
  });

  it("keeps those without a box after the others, and leaves layers that don't cut", () => {
    const empty = {
      ...rect("empty", 0, 0, 1, 1),
      kind: "path",
      d: "",
    } as unknown as DrawObject;
    const document = made([
      { layer: { process: "cut" }, objects: [empty, rect("a", 5, 5, 2, 2)] },
      {
        layer: { process: "score" },
        objects: [rect("b", 90, 90, 2, 2), rect("c", 0, 0, 2, 2)],
      },
    ]);
    assert.deepEqual(cutOrder(document, ["empty", "a"]), ["a", "empty"]);
    const edit = cutOrderEdit(document);
    assert.deepEqual(edit?.operations, [
      { type: "move-object", id: "a", layer: "layer-1", index: 0 },
    ]);
  });

  it("estimates how long it runs, by the laser of each layer", () => {
    const filled = { fill: "#000000", stroke: null, strokeWidth: 0 };
    const picture = {
      ...rect("picture", 0, 0, 10, 4),
      kind: "image",
    } as unknown as DrawObject;
    const document = made([
      {
        layer: { process: "cut", laser: { power: 60, speed: 10, passes: 2 } },
        objects: [rect("part", 0, 0, 10, 10)],
      },
      {
        layer: { process: "engrave-vector" },
        objects: [
          rect("area", 0, 0, 8, 1, { style: filled }),
          rect("line", 0, 0, 10, 10),
          rect("off", 0, 0, 10, 10, { process: "none" }),
        ],
      },
      { layer: { process: "engrave-raster" }, objects: [picture] },
      // A picture that cuts has no line to run along.
      { layer: { process: "cut" }, objects: [{ ...picture, id: "cut-pic" }] },
      {
        layer: { process: "cut", visible: false },
        objects: [rect("hidden", 0, 0, 10, 10)],
      },
      {
        layer: { process: "cut" },
        objects: [rect("helper", 0, 0, 10, 10, { helper: true })],
      },
    ]);
    const time = jobTime(document);
    const cut = (40 / 10) * 2;
    const area = ((8 + 2) * Math.ceil(1 / LINE_SPACING)) / 300;
    const line = 40 / 300;
    const raster = ((10 + 2) * Math.ceil(4 / LINE_SPACING)) / 350;
    assert.deepEqual(
      time.processes.map((each) => each.process),
      ["cut", "engrave-vector", "engrave-raster"],
    );
    const seconds = Object.fromEntries(
      time.processes.map((each) => [each.process, each.seconds]),
    );
    assert.ok(Math.abs((seconds.cut ?? 0) - cut) < 1e-9);
    assert.ok(Math.abs((seconds["engrave-vector"] ?? 0) - area - line) < 1e-9);
    assert.ok(Math.abs((seconds["engrave-raster"] ?? 0) - raster) < 1e-9);
    // The moves: to the part, to the area, back to the line, to the pictures.
    const travel =
      Math.hypot(5, 5) +
      Math.hypot(1, 4.5) +
      Math.hypot(1, 4.5) +
      Math.hypot(0, 3) +
      0;
    assert.ok(Math.abs(time.travel - travel) < 1e-9);
    assert.ok(
      Math.abs(
        time.seconds - (cut + area + line + raster + travel / TRAVEL_SPEED),
      ) < 1e-9,
    );
  });

  it("engraves a picture at its own lines per mm, else at those of the machine", () => {
    const photo = (raster?: object) =>
      ({
        ...rect("photo", 0, 0, 20, 10),
        kind: "image",
        ...(raster ? { raster } : {}),
      }) as unknown as DrawObject;
    const engraving = (object: DrawObject, more: Partial<Document> = {}) =>
      ({
        ...made([{ layer: { process: "engrave-raster" }, objects: [object] }]),
        ...more,
      }) as Document;
    const seconds = (document: Document, own?: never[]) =>
      (jobTime(document, own).processes[0]?.seconds ?? 0) * 350;
    // Ten lines per mm, as nothing names others: 100 lines of 22 mm.
    assert.equal(seconds(engraving(photo())), 22 * 100);
    assert.equal(seconds(engraving(photo({ mode: "grey" }))), 22 * 100);
    // Thirteen lines per mm take 30 % longer, as the user set them on the picture.
    assert.equal(
      seconds(engraving(photo({ mode: "grey", linesPerMm: 13 }))),
      22 * 130,
    );
    // The lines of the user's own machine where the picture names none, for a filled shape too.
    const own = [
      {
        id: "own-1",
        name: "Probe",
        width: 400,
        height: 300,
        finest: 0.1,
        linesPerMm: 20,
        processes: ["engrave-raster", "engrave-vector"],
      },
    ];
    const onOwn = engraving(photo({ mode: "grey" }), {
      artboard: { width: 400, height: 300, machine: "own-1" },
    });
    assert.equal(seconds(onOwn, own as never[]), 22 * 200);
    assert.equal(seconds(onOwn), 22 * 100);
    const filled = made([
      {
        layer: { process: "engrave-vector" },
        objects: [
          rect("area", 0, 0, 8, 1, {
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          }),
        ],
      },
    ]);
    const shape = jobTime(
      { ...filled, artboard: onOwn.artboard },
      own as never[],
    );
    assert.equal((shape.processes[0]?.seconds ?? 0) * 300, 10 * 20);
    // The same machines again: the time that was found, not a new one.
    assert.equal(
      jobTime(onOwn, own as never[]),
      jobTime(onOwn, own as never[]),
    );
  });

  it("says a time as people say it", () => {
    assert.equal(spokenTime(0.2), "1 s");
    assert.equal(spokenTime(45.4), "45 s");
    assert.equal(spokenTime(200), "3 min 20 s");
    assert.equal(spokenTime(3900), "1 h 5 min");
  });

  it("shows the time of the job and orders the cuts in the inspector", () => {
    const bounds = () => [0, 0, 10, 10] as const;
    const document = parts();
    const html = inspectorHtml(inspect(document, [], bounds, "de"), "de");
    assert.match(html, /<dt>Laufzeit<\/dt><dd>≈ \d+ min \d+ s<\/dd>/);
    assert.match(
      html,
      /data-act="cut-order" title="Schneidet die Löcher[^"]*">Schnittreihenfolge optimieren<\/button>/,
    );
    // Of a selection, neither.
    const one = inspectorHtml(inspect(document, ["far"], bounds));
    assert.doesNotMatch(one, /Time of the job|cut-order/);
    // In its order, only the time.
    const ordered = applyAll(
      document,
      cutOrderEdit(document)?.operations ?? [],
    ).document;
    const done = inspectorHtml(inspect(ordered, [], bounds));
    assert.match(done, /<dt>Time of the job<\/dt>/);
    assert.doesNotMatch(done, /cut-order/);
    // Nothing to run, no time.
    assert.equal(inspect(createDocument(), [], bounds).lengths, undefined);
  });

  it("comes from the chat: the time with the check, and the order of the cuts", async () => {
    const space: Workspace = {
      history: new History(parts()),
      client: "Test agent",
      changed: () => {},
    };
    const call = async (name: string) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return (await tool.run(space, {} as never)) as Record<string, unknown>;
    };
    const checked = (await call("check_document")).time as {
      seconds: number;
      processes: { process: string; seconds: number }[];
      travelMm: number;
    };
    assert.deepEqual(
      checked.processes.map((each) => each.process),
      ["cut"],
    );
    assert.ok(checked.seconds > 0 && checked.travelMm > 0);
    const ordered = await call("order_cuts");
    assert.equal(ordered.changed, true);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Order the cuts inside out",
    );
    assert.equal((await call("order_cuts")).changed, false);
    // With the machines of the user's own, as the app passes them.
    const own: Workspace = {
      ...space,
      history: new History(parts()),
      machines: () => [],
    };
    const order = TOOLS.find((each) => each.name === "order_cuts");
    assert.ok(order);
    assert.equal(
      ((await order.run(own, {} as never)) as { changed: boolean }).changed,
      true,
    );
  });
});
