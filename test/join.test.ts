import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commandForKey, contextMenu } from "../src/renderer/menu.ts";
import { groupEdit } from "../src/renderer/tools/groups.ts";
import { toPathData } from "../src/renderer/tools/points.ts";
import { joinable, joinEdit, joinParts } from "../src/shared/document/join.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { type Draft, parsePath } from "../src/shared/document/path-data.ts";
import { cpuClock } from "./cpu-time.ts";

const parts = (d: string) => parsePath(d) as Draft[];
const joined = (d: string) => {
  const result = joinParts(parts(d));
  return { d: toPathData(result.parts), joins: result.joins };
};

/** A document of paths, each [id, path data, transform] in its order from the bottom. */
function withPaths(
  ...paths: [string, string, DrawObject["transform"]?][]
): Document {
  return paths.reduce(
    (document, [id, d, transform], index) =>
      apply(document, {
        type: "add-object",
        layer: "layer-1",
        index,
        object: {
          id,
          kind: "path",
          name: `Line ${id}`,
          transform: transform ?? [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: "cut",
          d,
        },
      }).document,
    createDocument(),
  );
}

describe("joining paths", () => {
  it("chains open parts whose ends meet, either way round, and closes a ring", () => {
    // Four sides of a square, one run the other way, the last end 0.03 mm off.
    assert.deepEqual(
      joined("M0 0 L10 0 M10 10 L10 0 M10 10 L0 10 M0 10 L0 0.03"),
      {
        d: "M 0 0 L 10 0 L 10 10 L 0 10 Z",
        joins: 4,
      },
    );
    // A part that comes before the chain, either way round.
    assert.deepEqual(joined("M5 0 L10 0 M0 0 L5 0"), {
      d: "M 0 0 L 5 0 L 10 0",
      joins: 1,
    });
    assert.deepEqual(joined("M5 0 L10 0 M5 0 L0 0"), {
      d: "M 0 0 L 5 0 L 10 0",
      joins: 1,
    });
  });

  it("closes a ring where a third line begins at its seam, as the stem of a leaf does", () => {
    assert.deepEqual(joined("M0 0 L5 5 L0 10 M0 10 L-5 5 L0 0 M0 10 L0 20"), {
      d: "M 0 0 L 5 5 L 0 10 L -5 5 Z M 0 10 L 0 20",
      joins: 2,
    });
    // The same with the leaf drawn as one line that ends where it began.
    assert.deepEqual(joined("M0 10 L0 20 M0 10 L5 5 L-5 5 L0 10").joins, 1);
    assert.deepEqual(joined("M0 10 L5 5 L-5 5 L0 10 M0 10 L0 20"), {
      d: "M 0 10 L 5 5 L -5 5 Z M 0 10 L 0 20",
      joins: 1,
    });
  });

  it("keeps the handles of curves, turned with a part that runs the other way", () => {
    assert.deepEqual(
      joinParts(parts("M0 0 C1 1 2 1 3 0 M6 0 C5 -1 4 -1 3 0")).parts,
      [
        {
          anchors: [
            { at: [0, 0], out: [1, 1] },
            { at: [3, 0], in: [2, 1], out: [4, -1] },
            { at: [6, 0], in: [5, -1] },
          ],
          closed: false,
        },
      ],
    );
  });

  it("leaves closed parts, single points, ends apart and a line onto itself as they are", () => {
    assert.deepEqual(joined("M20 0 L30 0 L30 5 Z M5 5 M0 0 L1 0 M3 0 L4 0"), {
      d: "M 20 0 L 30 0 L 30 5 Z M 5 5 M 0 0 L 1 0 M 3 0 L 4 0",
      joins: 0,
    });
    assert.equal(joined("M0 0 L0 0.01").joins, 0);
    assert.equal(joinParts(parts("M0 0 L1 0 M1.5 0 L2 0"), 1).joins, 1);
  });

  it("joins the selected paths into one in the place of the lowest, on the artboard", () => {
    const document = withPaths(
      ["a", "M0 0 L10 0"],
      ["other", "M50 50 L60 60"],
      ["b", "M0 0 L0 10", [1, 0, 0, 1, 10, 0]],
      ["c", "M10 10 L0 0"],
    );
    assert.equal(joinable(document, ["a", "b", "c"]), true);
    assert.equal(joinable(document, ["a", "other"]), false);
    const made = joinEdit(document, ["c", "b", "a"]);
    assert.ok(made);
    assert.equal(made.edit.label, "Join 3 path(s)");
    const after = applyAll(document, made.edit.operations).document;
    const path = after.objects[made.id];
    assert.deepEqual(after.layers[0]?.objects, [made.id, "other"]);
    assert.ok(path?.kind === "path");
    assert.equal(path.d, "M 0 0 L 10 0 L 10 10 Z");
    assert.equal(path.name, "Line a");
    assert.equal(path.process, "cut");
    assert.deepEqual(path.transform, [1, 0, 0, 1, 0, 0]);
    // Shapes of other kinds stay out, and nothing that meets gives no step.
    const square = apply(document, {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "square",
        kind: "rect",
        name: "Square",
        transform: [1, 0, 0, 1, 10, 0],
        style: DEFAULT_STYLE,
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
      },
    }).document;
    assert.equal(joinable(square, ["square", "a"]), false);
    assert.equal(joinEdit(document, ["a", "other"]), null);
    assert.equal(joinEdit(document, []), null);
  });

  it("moves the handles of curves with their transform, and passes over unreadable data", () => {
    const document = withPaths(
      ["curve", "M0 0 C1 1 2 1 3 0", [1, 0, 0, 1, 10, 0]],
      ["line", "M13 0 L20 0"],
      ["odd", "M0 0 K1 1"],
    );
    const made = joinEdit(document, ["curve", "line", "odd"]);
    assert.ok(made);
    const after = applyAll(document, made.edit.operations).document;
    const path = after.objects[made.id];
    assert.ok(path?.kind === "path");
    assert.equal(path.d, "M 10 0 C 11 1 12 1 13 0 L 20 0");
    assert.equal(joinable(document, ["odd"]), false);
  });

  it("passes over paths closed throughout, and finds an open part beside a closed one", () => {
    const closed = withPaths(
      ["rings", "M0 0 L10 0 L10 10 Z M2 2 L3 3 L2 3 z "],
      ["square", "M10 0 L20 0 L20 10 Z"],
    );
    assert.equal(joinable(closed, ["rings", "square"]), false);
    // Two moves before a close: the first part is open and meets the next path.
    const twice = withPaths(
      ["two", "M100 0 L105 5 M200 0 L210 0 L210 10 Z"],
      ["meet", "M105 5 L110 0"],
    );
    assert.equal(joinable(twice, ["two", "meet"]), true);
    // A part after a close that begins with no move of its own, as SVG lets it.
    const after = withPaths(
      ["on", "M0 0 L10 0 L10 10 Z L-5 5 Z"],
      ["meet", "M0 0 L-5 5"],
    );
    assert.equal(
      joinable(after, ["on", "meet"]),
      joinParts(
        [
          ...parts("M0 0 L10 0 L10 10 Z L-5 5 Z"),
          ...parts("M0 0 L-5 5"),
        ].filter((part) => !part.closed && part.anchors.length > 1),
      ).joins > 0,
    );
  });

  it("keeps the group of the lowest path", () => {
    const lines = withPaths(["a", "M0 0 L1 0"], ["b", "M1 0 L2 0"]);
    const grouping = groupEdit(lines, ["a", "b"], "Lines");
    assert.ok(grouping && typeof grouping !== "string");
    const document = applyAll(lines, grouping.operations).document;
    const made = joinEdit(document, ["a", "b"]);
    assert.ok(made);
    const after = applyAll(document, made.edit.operations).document;
    assert.equal(after.objects[made.id]?.group, document.objects.a?.group);
  });

  it("keeps helpers helpers, and the lines of a variant in it, where all of them are", () => {
    const lines = withPaths(["a", "M0 0 L10 0"], ["b", "M10 0 L10 10"]);
    const kept = (...patches: Partial<DrawObject>[]) => {
      const document = applyAll(
        lines,
        ["a", "b"].map((id, at) => ({
          type: "update-object" as const,
          id,
          patch: patches[at] ?? {},
        })),
      ).document;
      const made = joinEdit(document, ["a", "b"]);
      assert.ok(made);
      const { helper, variant } = applyAll(document, made.edit.operations)
        .document.objects[made.id] as DrawObject;
      return { helper, variant };
    };
    assert.deepEqual(
      kept({ helper: true, variant: "B" }, { helper: true, variant: "B" }),
      { helper: true, variant: "B" },
    );
    assert.deepEqual(kept({ helper: true, variant: "B" }, { variant: "C" }), {
      helper: undefined,
      variant: undefined,
    });
  });

  it("asks a hinge of 20,000 slits at once, and joins as many lines", () => {
    const slits = Array.from(
      { length: 20_000 },
      (_, at) => `M${at % 200} ${Math.floor(at / 200) * 3} v2`,
    );
    const spent = cpuClock();
    assert.equal(
      joinable(withPaths(["hinge", slits.join(" ")]), ["hinge"]),
      false,
    );
    // The last of them reaches the one below it.
    const meeting = withPaths(["hinge", `${slits.join(" ")} M0 2 v1`]);
    assert.equal(joinable(meeting, ["hinge"]), true);
    const chain = Array.from(
      { length: 20_000 },
      (_, at): Draft => ({
        closed: false,
        anchors: [{ at: [at, 0] }, { at: [at + 1, 0] }],
      }),
    );
    for (const order of [chain, [...chain].reverse()]) {
      const made = joinParts(order);
      assert.equal(made.joins, 19_999);
      assert.equal(made.parts[0]?.anchors.length, 20_001);
      assert.deepEqual(made.parts[0]?.anchors[0]?.at, [0, 0]);
    }
    // It took half a minute while each part was looked at for each other.
    assert.ok(spent() < 8000);
  });

  it("joins only ends on one point without a tolerance, and a part that meets itself", () => {
    const near = parts("M0 0 L10 0 M10.01 0 L20 0 M20 0 L30 0");
    assert.equal(joinParts(near, 0).joins, 1);
    assert.equal(joinParts(near).joins, 2);
    const ring = withPaths(["ring", "M0 0 L10 0 L10 10 L0 0.02"]);
    assert.equal(joinable(ring, ["ring"]), true);
    // Two ends of one short line are no ring, and no two parts.
    const short = withPaths(["short", "M0 0 L0.02 0"]);
    assert.equal(joinable(short, ["short"]), false);
  });

  it("stands in the context menu where it changes something, and on Ctrl+J", () => {
    const labels = (joinable: boolean) =>
      contextMenu({
        selected: 2,
        canPaste: false,
        gridShown: true,
        snapping: true,
        joinable,
      }).map((item) => ("separator" in item ? "—" : item.label));
    assert.ok(labels(true).includes("Join Paths"));
    assert.equal(labels(false).includes("Join Paths"), false);
    const key = (shiftKey: boolean) =>
      commandForKey(
        {
          key: "j",
          ctrlKey: true,
          metaKey: false,
          shiftKey,
          altKey: false,
          inField: false,
        },
        "win32",
      );
    assert.equal(key(false), "join");
    assert.equal(key(true), null);
  });
});
