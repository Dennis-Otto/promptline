import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import {
  normalizeEdit,
  pathTrouble,
} from "../src/shared/document/normalize.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { parsePath } from "../src/shared/document/path-data.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A path of its id and its data, with a transform where it has one. */
const path = (
  id: string,
  d: string,
  more: Partial<DrawObject> = {},
): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, 0, 0],
    style: STYLE,
    process: null,
    d,
    ...more,
  }) as DrawObject;

/** A document of objects on its first layer, from the bottom up, with a group named "Muster". */
function drawn(...objects: DrawObject[]): Document {
  return applyAll(createDocument({ width: 300, height: 300 }), [
    { type: "add-group", group: { id: "g1", name: "Muster" } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

/** The data of a path after the cleaning, as it is on the artboard. */
const dOf = (document: Document, id: string) =>
  (document.objects[id] as DrawObject & { kind: "path" }).d;

/** A circle of radius 20 round 50, 50 in four curves, clockwise on the screen. */
const CIRCLE =
  "M70 50 C70 61.0457 61.0457 70 50 70 C38.9543 70 30 61.0457 30 50 C30 38.9543 38.9543 30 50 30 C61.0457 30 70 38.9543 70 50 Z";

describe("cleaning up paths", () => {
  it("turns holes, joins ends, and takes away the lines that lie on others", () => {
    const document = drawn(
      path("a", "M0 0 L50 0 L50 50 L0 50 Z"),
      // The same square again, the other way round from another corner.
      path("b", "M50 0 L0 0 L0 50 L50 50 Z"),
      // A short line on the top of the square.
      path("c", "M10 0 L40 0"),
      // A line along the bottom of the square, and on beyond it.
      path("d", "M0 50 L100 50"),
      // Two parts that meet.
      path("e", "M60 0 L70 10 M70 10 L80 0"),
      // A frame whose hole turns the way of its outline.
      path(
        "f",
        "M100 100 L150 100 L150 150 L100 150 Z M110 110 L140 110 L140 140 L110 140 Z",
      ),
      // Two lines that cross, which stay as they are.
      path("g", "M0 100 L60 160"),
      path("h", "M60 100 L0 160"),
    );
    const before = pathTrouble(document);
    assert.deepEqual(before, {
      turned: 1,
      joined: 1,
      duplicates: 2,
      overlaps: 1,
    });
    const made = normalizeEdit(document);
    assert.ok(made);
    assert.equal(made.label, "Clean up 8 path(s)");
    assert.equal(stepLabel(made.label, "de"), "8 Pfad(e) bereinigen");
    assert.deepEqual(made.done, before);
    assert.deepEqual(made.removed, ["b", "c"]);
    // The square, the lines that cross: not a step for them.
    assert.deepEqual(
      made.operations.map((each) => ("id" in each ? each.id : "")),
      ["b", "c", "d", "e", "f"],
    );
    const after = applyAll(document, made.operations).document;
    assert.equal(dOf(after, "d"), "M 50 50 L 100 50");
    assert.equal(dOf(after, "e"), "M 60 0 L 70 10 L 80 0");
    assert.equal(
      dOf(after, "f"),
      "M 100 100 L 150 100 L 150 150 L 100 150 Z M 110 110 L 110 140 L 140 140 L 140 110 Z",
    );
    // Right after it, no such line is left, and nothing is left to do.
    assert.deepEqual(pathTrouble(after), {
      turned: 0,
      joined: 0,
      duplicates: 0,
      overlaps: 0,
    });
    assert.equal(normalizeEdit(after), null);
  });

  it("cuts the stretches of a curve along a curve, and keeps its handles", () => {
    const document = drawn(
      path("circle", CIRCLE),
      // Up the left of the circle, along its top left quarter, and off to the top right.
      path(
        "s",
        "M30 90 L30 50 C30 38.9543 38.9543 30 50 30 C61.0457 30 70 21 70 10",
      ),
    );
    const made = normalizeEdit(document);
    assert.ok(made);
    assert.deepEqual(made.done, {
      turned: 0,
      joined: 0,
      duplicates: 0,
      overlaps: 1,
    });
    const after = applyAll(document, made.operations).document;
    const parts = parsePath(dOf(after, "s")) ?? [];
    assert.equal(parts.length, 2);
    // The line up to where it meets the circle, and the curve from where it leaves it.
    const [line, curve] = parts;
    assert.deepEqual(line?.anchors[0], { at: [30, 90] });
    assert.ok(line && Math.abs((line.anchors[1]?.at[1] ?? 0) - 51.4) < 0.2);
    assert.equal(line?.anchors[1]?.in, undefined);
    assert.deepEqual(curve?.anchors.at(-1)?.at, [70, 10]);
    const start = curve?.anchors[0];
    assert.ok(start?.out && (start.at[0] ?? 0) > 50 && start.at[0] < 52);
    assert.ok(curve?.anchors.at(-1)?.in);
    assert.deepEqual(pathTrouble(after).overlaps, 0);
    // The circle stays as it was.
    assert.equal(dOf(after, "circle"), CIRCLE);
  });

  it("cuts a stretch between two that stay, and one at the end", () => {
    const document = drawn(
      path("a", "M0 0 L50 0 L50 50 L0 50 Z"),
      path("through", "M-30 50 L100 50"),
      path("end", "M-30 0 L25 0"),
      // A line that comes in from the side, the curve of a part ahead of it.
      path("bend", "M80 0 C90 0 100 10 100 20 L100 60 L50 60 L50 50 L40 50"),
    );
    const made = normalizeEdit(document);
    assert.ok(made);
    const after = applyAll(document, made.operations).document;
    assert.equal(dOf(after, "through"), "M -30 50 L 0 50 M 50 50 L 100 50");
    assert.equal(dOf(after, "end"), "M -30 0 L 0 0");
    assert.equal(
      dOf(after, "bend"),
      "M 80 0 C 90 0 100 10 100 20 L 100 60 L 50 60 L 50 50",
    );
    assert.equal(made.done.overlaps, 3);
  });

  it("leaves a line that touches another only briefly, or crosses it", () => {
    const document = drawn(
      path("base", "M0 0 L50 0"),
      // Along the base for a tenth of a mm, then up.
      path("hook", "M10 0 L10.1 0 L10.1 -10"),
      // Ends on the base.
      path("tee", "M30 -10 L30 0"),
      path("cross", "M40 -5 L45 5"),
    );
    assert.equal(normalizeEdit(document), null);
  });

  it("keeps an outline that a line covers, and takes the line away", () => {
    const document = drawn(
      path("line", "M0 0 L50 0 L50 50 L0 50 L0 0"),
      path("square", "M0 0 L50 0 L50 50 L0 50 Z"),
    );
    // The line's ends meet, so it is closed first: the square above it goes.
    const joined = normalizeEdit(document);
    assert.deepEqual(joined?.removed, ["square"]);
    const open = drawn(
      path("line", "M0 0 L50 0 L50 50 L0 50 L0 10"),
      path("square", "M0 0 L50 0 L50 50 L0 50 Z"),
    );
    const made = normalizeEdit(open);
    assert.deepEqual(made?.removed, ["line"]);
    assert.equal(made?.done.duplicates, 1);
  });

  it("takes two copies of three away, and a point that lies on a line", () => {
    const square = "M0 0 L50 0 L50 50 L0 50 Z";
    const document = drawn(
      path("one", square),
      path("two", square),
      path("three", `${square} M20 0 L20 0`),
    );
    const made = normalizeEdit(document);
    assert.deepEqual(made?.removed, ["two", "three"]);
    assert.equal(made?.done.duplicates, 3);
  });

  it("places each path on the artboard, and cleans only those named", () => {
    const moved = path("moved", "M0 0 L50 0 L50 50 L0 50 Z", {
      transform: [1, 0, 0, 1, 100, 0],
    });
    const document = drawn(
      moved,
      path("copy", "M100 0 L150 0 L150 50 L100 50 Z"),
      path("other", "M0 0 L10 0 M10 0 L10 10"),
    );
    const made = normalizeEdit(document, ["moved", "copy"]);
    assert.deepEqual(made?.removed, ["copy"]);
    assert.deepEqual(made?.operations, [{ type: "remove-object", id: "copy" }]);
    // Of only the other, the join.
    const other = normalizeEdit(document, ["other"]);
    assert.deepEqual(other?.done.joined, 1);
    const after = applyAll(document, other?.operations ?? []).document;
    assert.equal(dOf(after, "other"), "M 0 0 L 10 0 L 10 10");
    assert.deepEqual(after.objects.other?.transform, [1, 0, 0, 1, 0, 0]);
  });

  it("looks at the paths that are shown and free, without helpers, where none are named", () => {
    const square = "M0 0 L50 0 L50 50 L0 50 Z";
    const base = drawn(
      path("shown", square),
      path("helper", square, { helper: true }),
      {
        id: "box",
        kind: "rect",
        name: "box",
        transform: [1, 0, 0, 1, 0, 0],
        style: STYLE,
        process: null,
        width: 50,
        height: 50,
        cornerRadius: 0,
      } as DrawObject,
    );
    const layered = applyAll(base, [
      {
        type: "add-layer",
        index: 1,
        layer: {
          id: "hidden",
          name: "Hidden",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
      {
        type: "add-object",
        layer: "hidden",
        index: 0,
        object: path("under", square),
      },
      {
        type: "add-layer",
        index: 2,
        layer: {
          id: "locked",
          name: "Locked",
          visible: true,
          locked: true,
          process: "cut",
          objects: [],
        },
      },
      {
        type: "add-object",
        layer: "locked",
        index: 0,
        object: path("fixed", square),
      },
    ] as Operation[]).document;
    assert.equal(normalizeEdit(layered), null);
  });
});

describe("cleaning up paths from the menu and the chat", () => {
  it("offers the command on a selection with paths", () => {
    const items = contextMenu({
      selected: 1,
      canPaste: false,
      gridShown: true,
      snapping: true,
      paths: true,
    });
    const ids = items.flatMap((item) => ("separator" in item ? [] : [item.id]));
    assert.ok(ids.includes("normalize-paths"));
    const german = contextMenu(
      {
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
        paths: true,
      },
      "de",
    );
    assert.ok(
      german.some(
        (item) => !("separator" in item) && item.label === "Pfade bereinigen",
      ),
    );
  });

  it("cleans the paths in one step, and says that none lie on others after it", async () => {
    const space: Workspace = {
      history: new History(
        drawn(
          path("a", "M0 0 L50 0 L50 50 L0 50 Z", { group: "g1" }),
          path("b", "M50 0 L0 0 L0 50 L50 50 Z", { group: "g1" }),
          path("c", "M10 0 L40 0"),
        ),
      ),
      client: "Test agent",
      changed: () => {},
    };
    const call = (input: object) => {
      const tool = TOOLS.find((each) => each.name === "normalize_paths");
      assert.ok(tool);
      return tool.run(space, input as never) as Promise<unknown>;
    };
    // The check changes nothing.
    assert.deepEqual(await call({ check: true }), {
      changed: false,
      turned: 0,
      joined: 0,
      duplicates: 2,
      overlaps: 0,
      left: 2,
    });
    assert.equal(space.history.steps.length, 0);
    // Of the group alone, the copy goes; the short line stays.
    assert.deepEqual(await call({ ids: ["g1"] }), {
      changed: true,
      turned: 0,
      joined: 0,
      duplicates: 1,
      overlaps: 0,
      removed: ["b"],
      left: 0,
    });
    assert.equal(space.history.steps.at(-1)?.label, "Clean up 2 path(s)");
    assert.deepEqual(await call({ tolerance: 0.1 }), {
      changed: true,
      turned: 0,
      joined: 0,
      duplicates: 1,
      overlaps: 0,
      removed: ["c"],
      left: 0,
    });
    assert.deepEqual(await call({}), {
      changed: false,
      turned: 0,
      joined: 0,
      duplicates: 0,
      overlaps: 0,
      removed: [],
      left: 0,
    });
    assert.deepEqual(Object.keys(space.history.document.objects), ["a"]);
  });
});
