import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { Box } from "../src/shared/document/align.ts";
import { boxOf } from "../src/shared/document/check.ts";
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
import { cpuClock } from "./cpu-time.ts";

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

  it("keeps the order of the cuts through steps that change no cut", () => {
    const document = made([
      {
        layer: { process: "cut" },
        objects: [rect("far", 200, 0, 50, 50), rect("near", 0, 0, 50, 50)],
      },
      { layer: { process: "score" }, objects: [rect("mark", 90, 90, 2, 2)] },
    ]);
    const edit = cutOrderEdit(document);
    assert.ok(edit);
    const moveOf = (id: string, x: number) => ({
      type: "update-object" as const,
      id,
      patch: { transform: [1, 0, 0, 1, x, 0] as const },
    });
    // A step of the mark alone: the very order.
    const marked = applyAll(document, [moveOf("mark", 5)]).document;
    assert.equal(cutOrderEdit(marked), edit);
    // A cut moved, a cut layer changed, a layer that cuts no more: each anew.
    const moved = applyAll(marked, [moveOf("far", 300)]).document;
    assert.notEqual(cutOrderEdit(moved), edit);
    assert.deepEqual(cutOrderEdit(moved), edit);
    const shorter = applyAll(moved, [
      { type: "remove-object", id: "near" },
    ]).document;
    assert.equal(cutOrderEdit(shorter), null);
    const scored = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { process: "score" } },
    ]).document;
    assert.equal(cutOrderEdit(scored), null);
  });

  it("moves each cut to its place as a copy of the list moved at each step does", async () => {
    const at = fc.record({
      x: fc.integer({ min: 0, max: 300 }),
      y: fc.integer({ min: 0, max: 200 }),
      size: fc.integer({ min: 1, max: 80 }),
    });
    await fc.assert(
      fc.property(fc.array(at, { maxLength: 40 }), (places) => {
        const document = made([
          {
            layer: { process: "cut" },
            objects: places.map(({ x, y, size }, number) =>
              rect(`r${number}`, x, y, size, size),
            ),
          },
        ]);
        const layer = document.layers[0] as Layer;
        const order = cutOrder(document, layer.objects);
        // The moves as a list that is moved at each step makes them.
        const now = [...layer.objects];
        const moves = order.flatMap((id, index) => {
          if (now[index] === id) {
            return [];
          }
          now.splice(now.indexOf(id), 1);
          now.splice(index, 0, id);
          return [{ type: "move-object", id, layer: layer.id, index }];
        });
        const edit = cutOrderEdit(document);
        assert.deepEqual(edit?.operations ?? [], moves);
        const ordered = applyAll(document, edit?.operations ?? []).document;
        assert.deepEqual(ordered.layers[0]?.objects, order);
      }),
    );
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

  it("engraves a picture by dots as long as its dots burn, whatever its speed says", () => {
    const by = (laser: object) =>
      jobTime(
        made([
          {
            layer: {
              process: "engrave-raster",
              laser: { power: 30, speed: 10, passes: 2, ...laser },
            },
            objects: [
              {
                ...rect("dots", 0, 0, 10, 4),
                kind: "image",
              } as unknown as DrawObject,
            ],
          },
        ]),
      ).processes[0]?.seconds as number;
    const dots = (10 * 4 * (254 / 25.4) ** 2 * 500 * 2) / 1e6;
    for (const speed of [10, 400]) {
      assert.ok(Math.abs(by({ speed, dpi: 254, dot: 500 }) - dots) < 1e-9);
    }
    assert.notEqual(by({ speed: 10, dpi: 254 }), by({ speed: 400, dpi: 254 }));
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
    // The lines per cm of the layer come first, as xTool Studio engraves at them.
    const fine = engraving(photo({ mode: "grey", linesPerMm: 13 }));
    const dense = {
      ...fine,
      layers: fine.layers.map((layer) => ({
        ...layer,
        laser: { power: 55, speed: 350, passes: 1, lines: 140 },
      })),
    };
    assert.equal(Math.round(seconds(dense)), 22 * 140);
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
    // While the inspector is hidden, what it tells of the whole drawing waits; of a
    // selection, it tells the lengths all the same.
    const hidden = (ids: readonly string[]) =>
      inspect(
        document,
        ids,
        bounds,
        "en",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
      );
    const waiting = hidden([]);
    const shown = inspect(document, [], bounds);
    assert.deepEqual(waiting.lengths, shown.lengths?.slice(0, -1));
    assert.match(shown.lengths?.at(-1)?.label ?? "", /Time of the job/);
    assert.equal(waiting.cutOrder, undefined);
    assert.deepEqual(hidden(["far"]), inspect(document, ["far"], bounds));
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

/**
 * The order of the cuts as Promptline worked it out before it grew a grid, in the
 * square of the number of the objects: the reference that the fast one must match.
 */
function slowCutOrder(document: Document, ids: readonly string[]): string[] {
  const middle = (box: Box) => [box.x + box.width / 2, box.y + box.height / 2];
  const within = (inner: Box, outer: Box) =>
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height &&
    inner.width * inner.height < outer.width * outer.height;
  const found = ids.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [{ id, box }] : [];
  });
  const left = found.map((one) => ({
    ...one,
    depth: found.filter((other) => other !== one && within(one.box, other.box))
      .length,
  }));
  const order: string[] = [];
  let at = [0, 0];
  while (left.length > 0) {
    const deepest = Math.max(...left.map((each) => each.depth));
    const next = left
      .filter((each) => each.depth === deepest)
      .reduce((best, each) => {
        const [bx, by] = middle(best.box) as [number, number];
        const [ex, ey] = middle(each.box) as [number, number];
        return Math.hypot(ex - (at[0] as number), ey - (at[1] as number)) <
          Math.hypot(bx - (at[0] as number), by - (at[1] as number))
          ? each
          : best;
      });
    order.push(next.id);
    at = middle(next.box);
    left.splice(left.indexOf(next), 1);
  }
  return [...order, ...ids.filter((id) => !order.includes(id))];
}

describe("the order of the cuts of many objects", () => {
  /** A layer that cuts the rectangles, each [x, y, width, height]. */
  const cutting = (boxes: readonly (readonly number[])[]) => {
    const objects = boxes.map(([x, y, width, height], at) =>
      rect(`Probe ${at}`, x ?? 0, y ?? 0, width ?? 0, height ?? 0),
    );
    return {
      document: made([{ layer: { process: "cut" }, objects }]),
      ids: objects.map((each) => each.id),
    };
  };

  it("orders any rectangles as the slow way did, ties and all", async () => {
    const whole = fc.tuple(
      fc.integer({ min: -20, max: 40 }),
      fc.integer({ min: -20, max: 40 }),
      fc.integer({ min: 0, max: 30 }),
      fc.integer({ min: 0, max: 30 }),
    );
    const any = fc.tuple(
      fc.double({ min: -500, max: 500, noNaN: true }),
      fc.double({ min: -500, max: 500, noNaN: true }),
      fc.double({ min: 0, max: 300, noNaN: true }),
      fc.double({ min: 0, max: 300, noNaN: true }),
    );
    for (const box of [whole, any]) {
      await fc.assert(
        fc.property(fc.array(box, { maxLength: 80 }), (boxes) => {
          const { document, ids } = cutting(boxes);
          assert.deepEqual(
            cutOrder(document, ids),
            slowCutOrder(document, ids),
          );
        }),
        { numRuns: 300 },
      );
    }
  });

  it("orders a grid of thousands with frames around it as the slow way did", () => {
    const boxes = Array.from({ length: 1500 }, (_, at) => [
      (at % 50) * 10 + (at % 7) * 0.3,
      Math.floor(at / 50) * 6,
      3 + (at % 5),
      3 + (at % 3),
    ]);
    // Two frames, one in the other, and a part far off the rest.
    boxes.push([-5, -5, 600, 400], [-10, -10, 700, 500], [5000, 5000, 4, 4]);
    const { document, ids } = cutting(boxes);
    assert.deepEqual(cutOrder(document, ids), slowCutOrder(document, ids));
  });

  it("orders 20000 objects in a time near their number", () => {
    const boxes = Array.from({ length: 20_000 }, (_, at) => [
      (at % 200) * 10,
      Math.floor(at / 200) * 6,
      4,
      3,
    ]);
    const { document, ids } = cutting(boxes);
    const spent = cpuClock();
    const order = cutOrder(document, ids);
    // The slow way took minutes for as many.
    assert.ok(spent() < 5_000);
    assert.equal(new Set(order).size, ids.length);
    // From the origin to the nearest, then down the rows, which lie nearer than the columns.
    assert.deepEqual(order.slice(0, 3), ["Probe 0", "Probe 200", "Probe 400"]);
  });

  it("moves each object to its place, as moving them all in a list for each would", async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.integer({ min: 0, max: 380 }),
            fc.integer({ min: 0, max: 280 }),
            fc.boolean(),
          ),
          { minLength: 1, maxLength: 24 },
        ),
        (spots) => {
          const document = made([
            {
              layer: {},
              objects: spots.map(([x, y, wide], at) =>
                rect(`r${at}`, x, y, wide ? 12 : 4, 4),
              ),
            },
          ]);
          const layer = document.layers[0] as Layer;
          const order = cutOrder(document, layer.objects);
          // The moves as worked out before: in a list, moved for each object.
          const now = [...layer.objects];
          const moves = order.flatMap((id, index) => {
            if (now[index] === id) {
              return [];
            }
            now.splice(now.indexOf(id), 1);
            now.splice(index, 0, id);
            return [{ type: "move-object", id, layer: layer.id, index }];
          });
          const operations = cutOrderEdit(document)?.operations ?? [];
          assert.deepEqual(operations, moves);
          assert.deepEqual(
            applyAll(document, operations).document.layers[0]?.objects,
            order,
          );
        },
      ),
    );
  });

  it("works out the moves of a layer of thousands in one pass", () => {
    const document = made([
      {
        layer: {},
        objects: Array.from({ length: 6000 }, (_, at) =>
          rect(`r${at}`, (at * 37) % 390, (at * 53) % 290, 3, 3),
        ),
      },
    ]);
    const spent = cpuClock();
    const edit = cutOrderEdit(document);
    const took = spent();
    assert.ok(edit && edit.operations.length > 0);
    // Moving thousands in a list for each took seconds, a large drawing for each step.
    assert.ok(took < 3000, `the order took ${took} ms`);
  });
});
