import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { MARK } from "../src/shared/camera/marks.ts";
import {
  ALIGN_LABEL,
  alignedEdit,
  framedMiddle,
  framedOn,
  lopsided,
  MARK_LAYERS,
  MARK_PATH,
  markGroups,
  markPlaces,
  marksEdit,
  marksOn,
  PLACE_LABEL,
  printedAlready,
  REMOVE_LABEL,
  removeMarksEdit,
  wantsMarks,
} from "../src/shared/document/align-marks.ts";
import { duplicateEdit } from "../src/shared/document/copies.ts";
import type {
  Document,
  DrawObject,
  Matrix,
} from "../src/shared/document/model.ts";
import { alignMarksProblem, MAX_FRAMED } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { moved, stickerDocument, turnedBy } from "./marks-scene.ts";

/** The document after the marks of its first plate, as one step. */
function marked(document: Document = stickerDocument()): Document {
  const placed = marksEdit(document, 0);
  assert.equal(placed.result, "placed");
  return applyAll(document, (placed as { operations: Operation[] }).operations)
    .document;
}

/** The sides of a triangle of marks, in mm. */
function sides(marks: readonly (readonly [number, number])[]): number[] {
  return marks.map((point, at) => {
    const next = marks[(at + 1) % marks.length] as readonly [number, number];
    return Math.hypot(point[0] - next[0], point[1] - next[1]);
  });
}

describe("alignment marks of the O1", () => {
  it("places three marks as xTool Studio does, the top one moved until the triangle is lopsided", () => {
    // Wide enough: the lower marks inside the edges, the top one above, 1 mm from the
    // bounds, and moved to the left until no two sides are alike.
    const wide = markPlaces({ x: 0, y: 0, width: 140, height: 90 });
    assert.deepEqual(wide[1], [5, 96]);
    assert.deepEqual(wide[2], [135, 96]);
    assert.equal(wide[0][1], -6);
    assert.ok(wide[0][0] < 70 && wide[0][0] >= 5);
    assert.ok(lopsided(wide) > 0);
    const [a, b, c] = sides(wide) as [number, number, number];
    assert.ok(
      Math.min(Math.abs(a - b), Math.abs(b - c), Math.abs(c - a)) > 2 * 3,
    );
    // Narrow: the lower marks outside its edges.
    const narrow = markPlaces({ x: 10, y: 10, width: 12, height: 30 });
    assert.deepEqual(narrow[1], [4, 46]);
    assert.deepEqual(narrow[2], [28, 46]);
    // Tiny: never lopsided enough, so the top mark goes where it is the most.
    const tiny = markPlaces({ x: 0, y: 0, width: 4, height: 4 });
    assert.ok(lopsided(tiny) < 0);
    assert.ok(tiny[0][0] < 2);
    // Sides of 30, 40 and 50 mm differ by 10; a photo may be 3 mm and 1.5 % of 50 mm
    // off at each of two marks.
    assert.ok(
      Math.abs(
        lopsided([
          [0, 0],
          [30, 0],
          [30, 40],
        ]) -
          (10 - 2 * (3 + 0.75)),
      ) < 1e-9,
    );
  });

  it("draws each mark as a white disc under a black dot and ring, by either rule of filling", () => {
    // Each circle in two arcs, the ring's inner one turning the other way.
    assert.deepEqual(
      [...MARK_PATH.matchAll(/A([\d.]+) [\d.]+ 0 0 (\d)/g)].map(
        ([, radius, sweep]) => `${radius}:${sweep}`,
      ),
      [
        `${MARK.outer}:1`,
        `${MARK.outer}:1`,
        `${MARK.ring}:0`,
        `${MARK.ring}:0`,
        `${MARK.dot}:1`,
        `${MARK.dot}:1`,
      ],
    );
    const document = marked();
    const group = markGroups(document)[0];
    assert.ok(group);
    const kinds = group.objects.map((id) => document.objects[id]?.kind);
    assert.deepEqual(kinds, [
      "ellipse",
      "path",
      "ellipse",
      "path",
      "ellipse",
      "path",
    ]);
    // Each drawn as large as it is, the disc and its mark round one centre.
    group.centres.forEach(([x, y], at) => {
      for (const id of group.objects.slice(2 * at, 2 * at + 2)) {
        assert.deepEqual(document.objects[id]?.transform, [1, 0, 0, 1, x, y]);
      }
    });
    const layer = document.layers.at(-1);
    assert.equal(layer?.name, MARK_LAYERS[0]);
    assert.equal(layer?.process, "print-and-cut");
  });

  it("frames the print and its cut lines, on layers that show, and knows its plate", () => {
    const document = marked();
    const [group] = markGroups(document);
    assert.deepEqual(group?.frames, ["sticker", "contour"]);
    assert.equal(group?.plate, 0);
    assert.deepEqual(
      group?.centres,
      markPlaces(framedOn(stickerDocument(), 0)?.bounds as never),
    );
    assert.equal(marksOn(document, 0)?.id, group?.id);
    assert.equal(marksOn(document, 1), undefined);
    assert.deepEqual(framedMiddle(group as never), [130, 100]);
    // Nothing to frame: no cut lines, nothing printed, a hidden layer, a helper.
    const sticker = stickerDocument();
    const without = (layer: string) => ({
      ...sticker,
      layers: sticker.layers.filter((each) => each.id !== layer),
    });
    assert.equal(framedOn(without("layer-cut"), 0), null);
    assert.equal(framedOn(without("layer-print"), 0), null);
    assert.equal(
      framedOn(
        {
          ...sticker,
          layers: sticker.layers.map((each) =>
            each.id === "layer-cut" ? { ...each, visible: false } : each,
          ),
        },
        0,
      ),
      null,
    );
    const helped = {
      ...sticker,
      objects: {
        ...sticker.objects,
        contour: { ...sticker.objects.contour, helper: true },
      },
    } as Document;
    assert.equal(framedOn(helped, 0), null);
    // A process of no print and no cut, and a path with no outline, are left out.
    const other = applyAll(sticker, [
      {
        type: "add-layer",
        layer: {
          id: "layer-none",
          name: "None",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 0,
      },
      {
        type: "add-object",
        layer: "layer-none",
        index: 0,
        object: {
          id: "guide",
          kind: "rect",
          name: "Guide",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          width: 300,
          height: 300,
          cornerRadius: 0,
        },
      },
      {
        type: "add-object",
        layer: "layer-cut",
        index: 1,
        object: {
          id: "empty",
          kind: "path",
          name: "Empty",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0 L5",
        },
      },
    ]).document;
    assert.deepEqual(framedOn(other, 0)?.frames, [
      "sticker",
      "contour",
      "empty",
    ]);
    assert.deepEqual(framedOn(other, 0)?.bounds, {
      x: 98,
      y: 78,
      width: 64,
      height: 44,
    });
  });

  it("wants marks only on a flat plate of the O1 with lines cut after the print", () => {
    const sticker = stickerDocument();
    assert.equal(wantsMarks(sticker, 0, "o1"), true);
    assert.equal(wantsMarks(sticker, 0, "o1-small"), true);
    assert.equal(wantsMarks(sticker, 0, "o1-rotary"), false);
    assert.equal(wantsMarks(sticker, 0, "x1"), false);
    assert.equal(wantsMarks(sticker, 0, undefined), false);
    assert.equal(
      wantsMarks({ ...sticker, layers: sticker.layers.slice(0, 1) }, 0, "o1"),
      false,
    );
  });

  it("keeps marks where they belong, places them again where the design moved, and on their own layer", () => {
    const document = marked();
    const kept = marksEdit(document, 0);
    assert.equal(kept.result, "kept");
    // The sticker moved: the marks go, new ones take their place on the same layer.
    const shifted = applyAll(document, [
      {
        type: "update-object",
        id: "contour",
        patch: { transform: [1, 0, 0, 1, 90, 78] },
      },
    ]).document;
    const again = marksEdit(shifted, 0, {
      layer: "Ausrichtmarken",
      mark: "Marke",
    });
    assert.equal(again.result, "placed");
    assert.equal(again.result === "placed" && again.again, true);
    assert.equal(again.result === "placed" && again.label, PLACE_LABEL);
    const after = applyAll(
      shifted,
      (again as { operations: Operation[] }).operations,
    ).document;
    assert.equal(markGroups(after).length, 1);
    assert.equal(
      after.layers.filter((each) => MARK_LAYERS.includes(each.name)).length,
      1,
    );
    assert.equal(
      after.objects[markGroups(after)[0]?.objects[1] as string]?.name,
      "Marke 1",
    );
    // A cut line more: the marks frame it too, so they come again.
    const more = applyAll(document, [
      {
        type: "add-object",
        layer: "layer-cut",
        index: 1,
        object: {
          id: "hole",
          kind: "ellipse",
          name: "Hole",
          transform: [1, 0, 0, 1, 130, 100],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          radiusX: 3,
          radiusY: 3,
        },
      },
    ]).document;
    const framedMore = marksEdit(more, 0);
    assert.equal(framedMore.result, "placed");
    // A layer of the other language is taken for the marks too.
    const german = marksEdit(stickerDocument(), 0, {
      layer: "Ausrichtmarken",
      mark: "Ausrichtmarke",
    });
    const named = applyAll(
      stickerDocument(),
      (german as { operations: Operation[] }).operations,
    ).document;
    assert.equal(named.layers.at(-1)?.name, "Ausrichtmarken");
    assert.equal(
      named.objects[markGroups(named)[0]?.objects[1] as string]?.name,
      "Ausrichtmarke 1",
    );
  });

  it("leaves a layer of marks that is hidden or no longer prints, and takes a new one", () => {
    const document = marked();
    const id = document.layers.find((each) => MARK_LAYERS.includes(each.name))
      ?.id as string;
    const shifted = {
      type: "update-object",
      id: "contour",
      patch: { transform: [1, 0, 0, 1, 90, 78] },
    } as const;
    for (const patch of [{ process: "cut" }, { visible: false }] as const) {
      const before = applyAll(document, [
        shifted,
        { type: "update-layer", id, patch },
      ]).document;
      const made = marksEdit(before, 0) as { operations: Operation[] };
      const after = applyAll(before, made.operations).document;
      const holding = after.layers.find((each) =>
        each.objects.includes(markGroups(after)[0]?.objects[0] as string),
      );
      assert.notEqual(holding?.id, id);
      assert.equal(holding?.process, "print-and-cut");
      assert.equal(holding?.visible, true);
    }
  });

  it("finds no room near the edge of the plate, and nothing without a design", () => {
    const sticker = stickerDocument();
    const edge = applyAll(sticker, [
      {
        type: "update-object",
        id: "sticker",
        patch: { transform: [1, 0, 0, 1, 2, 3] },
      },
      {
        type: "update-object",
        id: "contour",
        patch: { transform: [1, 0, 0, 1, 0, 1] },
      },
    ]).document;
    assert.deepEqual(marksEdit(edge, 0), { result: "no-room", by: 10 });
    const bottom = applyAll(sticker, [
      {
        type: "update-object",
        id: "contour",
        patch: { transform: [1, 0, 0, 1, 260, 370] },
      },
    ]).document;
    assert.equal(marksEdit(bottom, 0).result, "no-room");
    // Up to each edge of the plate there is room, and a mm on there isn't, by that mm.
    const centres = markPlaces({ x: 98, y: 78, width: 64, height: 44 });
    const [across, down] = [0, 1].map((axis) =>
      centres.map((at) => at[axis] as number),
    ) as [number[], number[]];
    const { width, height } = sticker.artboard;
    const half = MARK.size / 2;
    const at = (dx: number, dy: number) =>
      marksEdit(
        applyAll(
          sticker,
          ["sticker", "contour"].map((id): Operation => {
            const [a, b, c, d, e, f] = (sticker.objects[id] as DrawObject)
              .transform;
            return {
              type: "update-object",
              id,
              patch: { transform: [a, b, c, d, e + dx, f + dy] },
            };
          }),
        ).document,
        0,
      );
    for (const [dx, dy, x, y] of [
      [half - Math.min(...across), 0, -1, 0],
      [width - half - Math.max(...across), 0, 1, 0],
      [0, half - Math.min(...down), 0, -1],
      [0, height - half - Math.max(...down), 0, 1],
    ] as const) {
      assert.equal(at(dx, dy).result, "placed", `${[dx, dy]}`);
      assert.deepEqual(at(dx + x, dy + y), { result: "no-room", by: 1 });
    }
    assert.deepEqual(
      marksEdit({ ...sticker, layers: sticker.layers.slice(1) }, 0),
      { result: "nothing" },
    );
  });

  it("takes the marks away, those of groups named or all", () => {
    const document = marked();
    const [group] = markGroups(document);
    const removed = removeMarksEdit(document);
    assert.equal(removed?.label, REMOVE_LABEL);
    assert.equal(removed?.removed, 1);
    const after = applyAll(document, removed?.operations ?? []).document;
    assert.equal(markGroups(after).length, 0);
    assert.equal(Object.keys(after.objects).length, 2);
    assert.equal(removeMarksEdit(document, ["other"]), null);
    assert.equal(removeMarksEdit(document, [group?.id as string])?.removed, 1);
    assert.equal(removeMarksEdit(stickerDocument()), null);
  });

  it("makes a copy of marks plain shapes, as what they frame stays where it is", () => {
    const document = marked();
    const [group] = markGroups(document);
    const copy = duplicateEdit(document, group?.objects ?? []);
    const after = applyAll(document, copy?.edit.operations ?? []).document;
    assert.equal(Object.keys(after.groups ?? {}).length, 2);
    assert.equal(markGroups(after).length, 1);
  });

  it("is no group of marks once a mark is gone, nor a group without them", () => {
    const document = marked();
    const [group] = markGroups(document);
    const lost = applyAll(document, [
      { type: "remove-object", id: group?.objects[1] as string },
    ]).document;
    assert.deepEqual(markGroups(lost), []);
    const plain = applyAll(stickerDocument(), [
      { type: "add-group", group: { id: "plain", name: "Plain" } },
    ]).document;
    assert.deepEqual(markGroups(plain), []);
    assert.deepEqual(markGroups({ ...plain, groups: undefined } as never), []);
  });

  it("lays the marks and the design that they frame onto the print, locked ones too, without the formulas that would put them back", () => {
    const document = applyAll(marked(), [
      {
        type: "update-object",
        id: "contour",
        patch: { locked: true, formulas: { x: "98", width: "64" } },
      },
    ]).document;
    const [group] = markGroups(document);
    const truth: Matrix = turnedBy(7, [130, 100], [40, 25]);
    const edit = alignedEdit(document, group as never, truth);
    assert.equal(edit.label, ALIGN_LABEL);
    assert.equal(edit.moved.length, 8);
    const after = applyAll(document, edit.operations).document;
    const contour = after.objects.contour;
    assert.deepEqual(contour?.formulas, { width: "64" });
    const corner = moved(truth, [98, 78]);
    assert.ok(Math.abs((contour?.transform[4] ?? 0) - corner[0]) < 1e-3);
    assert.ok(Math.abs((contour?.transform[5] ?? 0) - corner[1]) < 1e-3);
    assert.equal(after.objects.sticker?.formulas, undefined);
    const [now] = markGroups(after);
    for (const [at, point] of (now?.centres ?? []).entries()) {
      const want = moved(truth, group?.centres[at] as [number, number]);
      assert.ok(Math.hypot(point[0] - want[0], point[1] - want[1]) < 1e-3);
    }
  });

  it("leaves the marks and what they print out of a job after the O1", () => {
    const document = marked();
    const left = printedAlready(document);
    assert.equal(left.size, 7);
    assert.ok(left.has("sticker"));
    assert.ok(!left.has("contour"));
    assert.equal(printedAlready(stickerDocument()).size, 0);
  });

  it("prints the marks with the design on the O1, and leaves both out of the cut on the X1 and the C1", () => {
    let count = 0;
    const ids = () => {
      count += 1;
      return `id-${count}`;
    };
    /** Each display of a project of xTool Studio: name, processing, whether ignored. */
    const displays = (document: Document) => {
      const files = unzipSync(documentXs(document, "Sticker", 1000, ids).bytes);
      const json = (name: string) =>
        JSON.parse(strFromU8(files[name] as Uint8Array));
      const project = json("project.json");
      const device = json(`devices/device-${project.activeDeviceId}.json`);
      const canvas = device.processing[project.activeCanvasId];
      const ignored: string[] =
        canvas.modes[canvas.activeMode].ignoredDisplayIds;
      return (
        json(`canvases/${project.activeCanvasId}/displays-0.json`).displays as {
          id: string;
          name: string;
          customData: { processingType?: string };
        }[]
      ).map(
        (each) =>
          `${each.name}: ${each.customData.processingType ?? "-"}${ignored.includes(each.id) ? " ignored" : ""}`,
      );
    };
    const document = marked();
    const o1 = displays(document);
    assert.equal(o1.filter((each) => each.includes("VECTOR_PRINT")).length, 7);
    assert.ok(o1.includes("Contour: - ignored"));
    const on = (machine: string, width: number, height: number) =>
      displays(
        applyAll(document, [
          { type: "set-artboard", artboard: { width, height, machine } },
        ]).document,
      );
    for (const [machine, cut] of [
      ["x1", "VECTOR_CUTTING"],
      ["c1", "DQ_FINE_CUT"],
    ] as const) {
      const lines = on(
        machine,
        machine === "x1" ? 615 : 304.8,
        machine === "x1" ? 320 : 304.8,
      );
      assert.deepEqual(
        lines.filter((each) => !each.endsWith("ignored")),
        [`Contour: ${cut}`],
      );
      assert.equal(lines.length, 8);
      assert.ok(lines.includes("Sticker: - ignored"));
    }
  });

  it("checks what marks frame", () => {
    assert.equal(alignMarksProblem({ frames: ["a", "b"] }), null);
    assert.match(alignMarksProblem({ frames: [""] }) ?? "", /at most/);
    assert.match(alignMarksProblem(undefined) ?? "", /frame/);
    assert.match(
      alignMarksProblem({
        frames: Array.from({ length: MAX_FRAMED + 1 }, (_, at) => `o${at}`),
      }) ?? "",
      /at most/,
    );
    assert.throws(
      () =>
        applyAll(stickerDocument(), [
          {
            type: "add-group",
            group: { id: "bad", name: "Bad", marks: { frames: [3] } } as never,
          },
        ]),
      /alignment marks of the group bad are wrong/,
    );
  });
});
