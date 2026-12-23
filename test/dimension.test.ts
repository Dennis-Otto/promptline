import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import { distanceText } from "../src/renderer/size-tag.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { evenSnap, spacings } from "../src/renderer/tools/guides.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  boxAround,
  dimensionEdit,
  dimensionsOf,
  undimensionEdit,
} from "../src/shared/document/dimension.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type DrawObject,
  withoutHelpers,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A figure as a box of 2 mm per character, 3 mm high, a little off its origin. */
const outline = (words: string, size: number) =>
  `M1 0.5 L${1 + 2 * words.length} 0.5 L${1 + 2 * words.length} ${0.5 + size} Z`;
const figure = (mm: number) => `${Math.round(mm * 10) / 10}`;

describe("dimension lines", () => {
  it("measure the box around objects", () => {
    const welcome = welcomeDocument();
    assert.equal(boxAround(welcome, []), null);
    assert.equal(boxAround(welcome, ["missing"]), null);
    const frame = boxOf(welcome.objects.frame as DrawObject);
    assert.deepEqual(boxAround(welcome, ["frame"]), frame);
    const both = boxAround(welcome, ["frame", "star"]);
    assert.ok(both && frame);
    assert.ok(both.width >= frame.width && both.height >= frame.height);
  });

  it("add the width above and the height to the left, as helpers on their own layer", () => {
    const welcome = welcomeDocument();
    const box = boxAround(welcome, ["frame"]);
    assert.ok(box);
    const made = dimensionEdit(welcome, ["frame"], outline, figure);
    assert.equal(
      made.label,
      `Add the dimensions ${figure(box.width)} × ${figure(box.height)}`,
    );
    const done = applyAll(welcome, made.operations).document;
    const layer = done.layers.at(-1);
    assert.equal(layer?.name, "Dimensions");
    assert.equal(layer?.process, "none");
    assert.equal(layer?.objects.length, 4);
    const objects = (layer?.objects ?? []).map(
      (id) => done.objects[id] as DrawObject,
    );
    assert.ok(
      objects.every((each) => each.helper && each.group === made.group),
    );
    // No export takes them.
    assert.equal(
      Object.keys(withoutHelpers(done).objects).length,
      Object.keys(welcome.objects).length,
    );
    // The figure of the width lies centred above the line of the width.
    const [widthLine, widthFigure, heightLine, heightFigure] = objects.map(
      (each) => boxOf(each),
    );
    assert.ok(widthLine && widthFigure && heightLine && heightFigure);
    assert.ok(
      Math.abs(
        widthFigure.x + widthFigure.width / 2 - (box.x + box.width / 2),
      ) < 1e-6,
    );
    assert.ok(
      Math.abs(widthFigure.y + widthFigure.height - (box.y - 6 - 1)) < 1e-6,
    );
    // The figure of the height is turned, centred beside the line of the height.
    assert.ok(heightFigure.height > heightFigure.width);
    assert.ok(
      Math.abs(
        heightFigure.y + heightFigure.height / 2 - (box.y + box.height / 2),
      ) < 1e-6,
    );
    assert.ok(
      Math.abs(heightFigure.x + heightFigure.width - (box.x - 6 - 1)) < 1e-6,
    );
    // Another set goes on the same layer, in a group of its own.
    const again = dimensionEdit(
      done,
      ["star"],
      outline,
      figure,
      "Bemaßung",
      10,
    );
    const twice = applyAll(done, again.operations).document;
    assert.equal(twice.layers.length, done.layers.length);
    assert.equal(twice.layers.at(-1)?.objects.length, 8);
    assert.notEqual(again.group, made.group);
    // On a layer that is hidden, they show it again: else nothing would be seen of them.
    const hidden = applyAll(done, [
      {
        type: "update-layer",
        id: layer?.id as string,
        patch: { visible: false },
      },
    ]).document;
    const shown = applyAll(
      hidden,
      dimensionEdit(hidden, ["star"], outline, figure).operations,
    ).document;
    assert.equal(shown.layers.at(-1)?.visible, true);
    assert.equal(
      stepLabel("Add the dimensions 120 × 80", "de"),
      "Maße 120 × 80 hinzufügen",
    );
  });

  it("leave out the figures without a font, and need objects with a size", () => {
    const welcome = welcomeDocument();
    const made = dimensionEdit(
      welcome,
      ["frame"],
      () => null,
      figure,
      "Bemaßung",
    );
    const done = applyAll(welcome, made.operations).document;
    assert.equal(done.layers.at(-1)?.name, "Bemaßung");
    assert.equal(done.layers.at(-1)?.objects.length, 2);
    // A figure whose outline has no points has no box either.
    const empty = dimensionEdit(welcome, ["frame"], () => "", figure);
    assert.equal(
      applyAll(welcome, empty.operations).document.layers.at(-1)?.objects
        .length,
      2,
    );
    assert.throws(
      () => dimensionEdit(welcome, [], outline, figure),
      /Dimensions need objects with a size/,
    );
  });

  it("are offered in the inspector for a selection with a size", () => {
    const bounds = () => [0, 0, 10, 10] as const;
    const welcome = welcomeDocument();
    assert.match(
      inspectorHtml(inspect(welcome, ["frame"], bounds, "de"), "de"),
      /data-act="dimension" aria-pressed="false" title="Breite oben[^"]*">Bemaßen<\/button>/,
    );
    assert.equal(inspect(welcome, [], bounds).dimension, undefined);
    // Where they show its size already, the button takes them away.
    const made = dimensionEdit(welcome, ["frame"], outline, figure);
    const done = applyAll(welcome, made.operations).document;
    assert.match(
      inspectorHtml(inspect(done, ["frame"], bounds, "de"), "de"),
      /data-act="dimension" aria-pressed="true" title="Entfernt die Maßlinien der Auswahl wieder">Bemaßung entfernen<\/button>/,
    );
  });

  it("are taken away again by a second click, older ones too", () => {
    const welcome = welcomeDocument();
    assert.deepEqual(dimensionsOf(welcome, []), []);
    // A drawing without dimension lines has none of anything selected, nor one whose
    // layer of dimensions holds objects of no group.
    assert.deepEqual(dimensionsOf(welcome, ["frame"]), []);
    const { groups: _groups, ...plain } = welcome;
    const ungrouped = {
      ...plain,
      layers: welcome.layers.map((layer) => ({
        ...layer,
        name: "Dimensions",
      })),
    };
    assert.deepEqual(dimensionsOf(ungrouped, ["frame"]), []);
    const made = dimensionEdit(welcome, ["frame"], outline, figure);
    const done = applyAll(welcome, made.operations).document;
    assert.deepEqual(done.groups?.[made.group]?.measures, ["frame"]);
    assert.deepEqual(dimensionsOf(done, ["frame"]), [made.group]);
    assert.deepEqual(dimensionsOf(done, ["frame", "star"]), []);
    assert.deepEqual(dimensionsOf(done, ["star"]), []);
    // Dimensions of before say nothing of what they measure: where they begin tells.
    const { measures: _measures, ...older } = done.groups?.[made.group] ?? {
      id: "",
      name: "",
    };
    const before = { ...done, groups: { ...done.groups, [made.group]: older } };
    assert.deepEqual(dimensionsOf(before, ["frame"]), [made.group]);
    assert.deepEqual(dimensionsOf(before, ["star"]), []);
    // A second set of the same, as a click twice made before: both go at once.
    const again = dimensionEdit(before, ["frame"], outline, figure);
    const twice = applyAll(before, again.operations).document;
    const both = dimensionsOf(twice, ["frame"]);
    assert.deepEqual(both, [made.group, again.group]);
    const removed = undimensionEdit(twice, both);
    assert.equal(removed.label, "Remove the dimensions");
    const clean = applyAll(twice, removed.operations).document;
    assert.deepEqual(
      clean.layers.map((layer) => layer.name),
      welcome.layers.map((layer) => layer.name),
    );
    assert.deepEqual(Object.keys(clean.objects), Object.keys(welcome.objects));
    assert.deepEqual(clean.groups ?? {}, welcome.groups ?? {});
    // The dimensions of another keep their layer.
    const star = dimensionEdit(done, ["star"], outline, figure);
    const two = applyAll(done, star.operations).document;
    const kept = applyAll(
      two,
      undimensionEdit(two, [made.group]).operations,
    ).document;
    assert.equal(kept.layers.at(-1)?.name, "Dimensions");
    assert.deepEqual(dimensionsOf(kept, ["star"]), [star.group]);
    // A document keeps its last layer.
    const alone = {
      ...done,
      layers: done.layers.filter((layer) => layer.name === "Dimensions"),
    };
    assert.ok(
      undimensionEdit(alone, [made.group]).operations.every(
        (operation) => operation.type !== "remove-layer",
      ),
    );
    // A group without objects, or with some off the layer, measures nothing.
    const grouped = applyAll(done, [
      { type: "add-group", group: { id: "loose", name: "Loose" } },
      {
        type: "add-group",
        group: { id: "mixed", name: "Mixed", measures: ["frame"] },
      },
      {
        type: "update-object",
        id: "star",
        patch: { group: "mixed" },
      },
    ]).document;
    assert.deepEqual(dimensionsOf(grouped, ["frame"]), [made.group]);
    assert.throws(
      () =>
        applyAll(welcome, [
          {
            type: "add-group",
            group: { id: "bad", name: "Bad", measures: "frame" as never },
          },
        ]),
      /The group bad measures no list of objects/,
    );
  });

  it("come from the chat", async () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Claude Code",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_dimensions");
    assert.ok(tool);
    const made = (await tool.run(space, {
      ids: ["frame"],
      offset: 8,
    } as never)) as { group: string };
    const document = space.history.document;
    assert.ok(document.groups?.[made.group]);
    assert.equal(document.layers.at(-1)?.name, "Dimensions");
    assert.match(
      space.history.steps.at(-1)?.label ?? "",
      /^Add the dimensions [\d.]+ mm × [\d.]+ mm$/,
    );
  });
});

describe("distances while moving", () => {
  const artboard = { x: 0, y: 0, width: 100, height: 50 };
  const left = { x: 0, y: 10, width: 10, height: 10 };
  const right = { x: 50, y: 10, width: 10, height: 10 };
  const below = { x: 20, y: 40, width: 10, height: 5 };
  const far = { x: 80, y: 0, width: 5, height: 5 };

  it("go to the nearest beside it on each side, or to the edge", () => {
    const moved = { x: 20, y: 12, width: 10, height: 6 };
    assert.deepEqual(spacings(moved, [left, right, below, far], artboard), [
      { axis: "y", at: 15, from: 10, to: 20, distance: 10 },
      { axis: "y", at: 15, from: 30, to: 50, distance: 20 },
      { axis: "x", at: 25, from: 0, to: 12, distance: 12 },
      { axis: "x", at: 25, from: 18, to: 40, distance: 22 },
    ]);
    // Those farther on the same side, and one it overlaps, don't count.
    const farther = [
      { x: 2, y: 10, width: 3, height: 10 },
      { x: 70, y: 10, width: 3, height: 10 },
      { x: 25, y: 14, width: 2, height: 2 },
    ];
    assert.deepEqual(
      spacings(moved, [...farther, left, right], artboard)
        .filter((each) => each.axis === "y")
        .map((each) => each.distance),
      [10, 20],
    );
    // Where it touches its neighbours, there is no distance.
    const touching = { x: 10, y: 10, width: 40, height: 10 };
    assert.deepEqual(
      spacings(touching, [left, right], artboard).map((each) => each.distance),
      [10, 30],
    );
    assert.equal(distanceText(12.25, "de"), "12,3 mm");
    assert.equal(distanceText(4), "4.0 mm");
  });

  it("snap to the middle between two neighbours", () => {
    const moved = { x: 23, y: 12, width: 10, height: 6 };
    // 13 before, 17 after: 2 on to the middle.
    assert.deepEqual(evenSnap(moved, [left, right], artboard, 3), {
      dx: 2,
      dy: 0,
    });
    assert.deepEqual(evenSnap(moved, [left, right], artboard, 1), {
      dx: 0,
      dy: 0,
    });
    // Between the one above and the one below, on y.
    const above = { x: 20, y: 0, width: 10, height: 4 };
    assert.deepEqual(evenSnap(moved, [above, below], artboard, 10), {
      dx: 0,
      dy: 7,
    });
    assert.deepEqual(evenSnap(moved, [left], artboard, 10), { dx: 0, dy: 0 });
  });

  it("leave a document without objects alone", () => {
    assert.deepEqual(
      spacings({ x: 0, y: 0, width: 100, height: 50 }, [], artboard),
      [],
    );
    assert.equal(createDocument().layers.length, 1);
  });
});
