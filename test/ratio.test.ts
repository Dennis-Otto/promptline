import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fieldEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import type { PathBounds } from "../src/renderer/tools/select.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
const bounds: PathBounds = () => [0, 0, 100, 50];
const sized = (
  key: "width" | "height",
  typed: string,
  ids: string[],
  pathBounds = bounds,
) => fieldEdit(welcome, ids, key, typed, pathBounds, "en", () => null, true);
const after = (edit: Edit | string | null) => {
  assert.ok(edit && typeof edit !== "string", `No step: ${edit}`);
  return applyAll(welcome, edit.operations).document;
};

describe("keeping the proportions", () => {
  it("scales the other side of a rectangle, an ellipse and a picture with it, as one step", () => {
    // The frame is 260 × 160 mm.
    const frame = sized("width", "130", ["frame"]);
    assert.equal((frame as Edit).label, "Change the size");
    const rect = after(frame).objects.frame;
    assert.ok(rect?.kind === "rect");
    assert.deepEqual([rect.width, rect.height], [130, 80]);
    // The circle of 80 mm keeps its left and top edges as it grows to 120 mm.
    const circle = after(sized("height", "120", ["circle"])).objects.circle;
    assert.ok(circle?.kind === "ellipse");
    const old = welcome.objects.circle;
    assert.ok(old?.kind === "ellipse");
    assert.deepEqual([circle.radiusX, circle.radiusY], [60, 60]);
    assert.deepEqual(circle.transform.slice(4), [
      old.transform[4] + 20,
      old.transform[5] + 20,
    ]);
  });

  it("scales a path or several objects by their box", () => {
    const star = welcome.objects.star?.transform.slice(4);
    // The box of the star is 100 × 50 mm here: a width of 50 halves both.
    const half = after(sized("width", "50", ["star"])).objects.star;
    assert.deepEqual(half?.transform, [0.5, 0, 0, 0.5, ...(star ?? [])]);
    const plain = after(
      fieldEdit(welcome, ["star"], "width", "50", bounds, "en", () => null),
    ).objects.star;
    assert.deepEqual(plain?.transform, [0.5, 0, 0, 1, ...(star ?? [])]);
    // The frame of 260 × 160 mm holds the circle: both, and the space between, halve.
    const both = sized("width", "130", ["frame", "circle"]);
    const { frame, circle } = after(both).objects;
    assert.ok(frame?.kind === "rect" && circle?.kind === "ellipse");
    assert.deepEqual([frame.width, frame.height], [130, 80]);
    assert.deepEqual([circle.radiusX, circle.radiusY], [20, 20]);
    assert.deepEqual(circle.transform, [1, 0, 0, 1, 115, 60]);
    // A flat box keeps its flat side, which gives the other no size to follow.
    const line: PathBounds = () => [0, 0, 100, 0];
    const short = after(sized("width", "50", ["star"], line)).objects.star;
    assert.deepEqual(short?.transform, [0.5, 0, 0, 1, ...(star ?? [])]);
    assert.equal(sized("height", "5", ["star"], line), null);
    // An upright line has no width that its height could follow: neither changes.
    assert.equal(
      sized("width", "50", ["star"], () => [0, 0, 0, 100]),
      null,
    );
  });

  it("keeps a side that rounds to the same hundredth of a mm", () => {
    const flat = applyAll(welcome, [
      {
        type: "update-object",
        id: "frame",
        patch: { width: 100, height: 0.01 },
      },
    ]).document;
    const edit = fieldEdit(
      flat,
      ["frame"],
      "width",
      "101",
      bounds,
      "en",
      () => null,
      true,
    );
    assert.ok(edit && typeof edit !== "string");
    assert.equal(edit.operations.length, 1);
  });

  it("leaves a text alone, and refuses a size of nothing as before", () => {
    assert.equal(sized("width", "50", ["title"]), null);
    assert.equal(typeof sized("width", "0", ["frame"]), "string");
  });

  it("shows its chain in the width, pressed while it keeps them", () => {
    const inspection = inspect(welcome, ["frame"], bounds);
    assert.match(
      inspectorHtml(inspection, "de", null, true),
      /<input name="width"[^>]*><button type="button" class="ratio" tabindex="-1" data-ratio aria-pressed="true" aria-label="Seitenverhältnis beibehalten"/,
    );
    assert.match(inspectorHtml(inspection), /data-ratio aria-pressed="false"/);
    // Only where there is a height beside the width, as the artboard has its own.
    assert.equal(
      inspectorHtml(inspect(welcome, [], bounds)).includes("data-ratio"),
      false,
    );
  });
});
