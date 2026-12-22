import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BooleanOp,
  booleanEdit,
  type Combined,
  type CombineProgress,
  combined,
  combinedLive,
  combineLook,
  type Geometry,
  offsetEdit,
  rebasedCombine,
  SLIVER_AREA,
  stacked,
  strokeEdit,
} from "../src/renderer/tools/boolean.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
/** A fake of CanvasKit that writes down what it combines, and leaves nothing where told. */
function fakeGeometry(
  empty: { combine?: BooleanOp; offset?: number; stroke?: number } = {},
) {
  const calls: string[] = [];
  const geometry: Geometry = {
    outline: (object: DrawObject) =>
      object.kind === "text" ? null : `M0 0 ${object.id}`,
    combine: (a, b, op) => {
      calls.push(`${op}(${a.split(" ").pop()}, ${b.split(" ").pop()})`);
      return op === empty.combine ? null : `M0 0 ${op}`;
    },
    offset: (d, distance) =>
      distance === empty.offset
        ? null
        : `M1 1 ${d.split(" ").pop()}@${distance}`,
    stroke: (d, width) =>
      width === empty.stroke ? null : `M2 2 ${d.split(" ").pop()}~${width}`,
  };
  return { geometry, calls };
}
const after = (edit: Edit | null, document: Document = welcome) => {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
};

describe("shapes made of shapes", () => {
  it("stack the selection from the bottom up, across the layers", () => {
    assert.deepEqual(stacked(welcome, ["title", "frame", "circle", "star"]), [
      "frame",
      "star",
      "circle",
      "title",
    ]);
  });

  it("unite the selection into one path in the place, id, style and name of the bottom one", async () => {
    const { geometry, calls } = fakeGeometry();
    // The frame on the bottom layer, the star and the circle on the one above; the
    // text has no outline and stays.
    const edit = await booleanEdit(
      welcome,
      ["circle", "frame", "star", "title"],
      "union",
      geometry,
    );
    assert.equal(edit?.label, "Unite 3 objects");
    assert.deepEqual(calls, ["union(frame, star)", "union(union, circle)"]);
    const united = after(edit);
    assert.deepEqual(united.layers[0]?.objects, ["frame"]);
    assert.deepEqual(united.layers[1]?.objects, ["title"]);
    assert.deepEqual(united.objects.frame, {
      id: "frame",
      kind: "path",
      name: "Frame",
      transform: [1, 0, 0, 1, 0, 0],
      style: welcome.objects.frame?.style,
      process: null,
      d: "M0 0 union",
    });
  });

  it("subtract, intersect and exclude with the operation of CanvasKit", async () => {
    for (const op of ["subtract", "intersect", "exclude"] as const) {
      const { geometry, calls } = fakeGeometry();
      const edit = await booleanEdit(welcome, ["star", "circle"], op, geometry);
      assert.deepEqual(calls, [`${op}(star, circle)`]);
      assert.equal(after(edit).objects.star?.name, "Star");
    }
  });

  it("combine many shapes in pairs, then the pairs, and subtract the others united from the bottom one", () => {
    const calls: string[] = [];
    const geometry: Geometry = {
      ...fakeGeometry().geometry,
      combine: (a, b, op) => {
        calls.push(`${op}(${a}, ${b})`);
        return op === "exclude" && a === b ? null : `(${a}${b})`;
      },
    };
    assert.equal(
      combined(["a", "b", "c", "d", "e"], "union", geometry),
      "(((ab)(cd))e)",
    );
    assert.deepEqual(calls, [
      "union(a, b)",
      "union(c, d)",
      "union((ab), (cd))",
      "union(((ab)(cd)), e)",
    ]);
    assert.equal(combined(["a", "b", "c"], "subtract", geometry), "(a(bc))");
    assert.equal(calls.at(-1), "subtract(a, (bc))");
    // An exclusion of a shape with itself leaves nothing, and the next shape stays.
    assert.equal(combined(["a", "a", "b"], "exclude", geometry), "b");
    assert.equal(combined([], "union", geometry), null);
    assert.equal(combined([], "subtract", geometry), null);
    assert.equal(combined(["a"], "subtract", geometry), "a");
  });

  it("keep the group of the bottom shape, and take away a group that only the others were in", async () => {
    const { geometry } = fakeGeometry();
    const grouped = applyAll(welcome, [
      { type: "add-group", group: { id: "sign", name: "Sign" } },
      { type: "add-group", group: { id: "deco", name: "Deco" } },
      { type: "update-object", id: "star", patch: { group: "sign" } },
      { type: "update-object", id: "title", patch: { group: "sign" } },
      { type: "update-object", id: "circle", patch: { group: "deco" } },
    ]).document;
    const united = after(
      await booleanEdit(grouped, ["star", "circle"], "union", geometry),
      grouped,
    );
    assert.equal(united.objects.star?.group, "sign");
    assert.equal(united.objects.star?.kind, "path");
    assert.deepEqual(Object.keys(united.groups ?? {}), ["sign"]);
    // A bottom shape without a group: the path has none either.
    const loose = after(
      await booleanEdit(grouped, ["frame", "star"], "union", geometry),
      grouped,
    );
    assert.equal(loose.objects.frame?.group, undefined);
    assert.equal(loose.groups?.sign?.name, "Sign");
  });

  it("stay what they were: drafts of a variant, helpers, with their tabs", async () => {
    const { geometry } = fakeGeometry();
    const tabs = { count: 2, width: 0.5 };
    const marked = (patches: Record<string, Record<string, unknown>>) =>
      applyAll(
        welcome,
        Object.entries(patches).map(([id, patch]) => ({
          type: "update-object" as const,
          id,
          patch: patch as Partial<DrawObject>,
        })),
      ).document;
    const look = { form: "extrude" };
    const draft = marked({
      frame: { variant: "B", tabs, crystal: look },
      star: { variant: "B", helper: true },
    });
    const united = after(
      await booleanEdit(draft, ["frame", "star"], "union", geometry),
      draft,
    ).objects.frame;
    assert.equal(united?.variant, "B");
    assert.deepEqual(united?.tabs, tabs);
    assert.deepEqual(united?.crystal, look);
    // One helper among shapes to cut makes no helper of them; helpers alone stay one.
    assert.equal(united?.helper, undefined);
    const helpers = marked({
      frame: { helper: true, reserved: true, locked: true },
      star: { helper: true, reserved: true },
    });
    for (const kept of [
      after(
        await booleanEdit(helpers, ["frame", "star"], "union", geometry),
        helpers,
      ).objects.frame,
      combineLook(helpers, ["frame", "star"], ["M0 0 L1 1"]).objects[
        "combining-1-0"
      ],
    ]) {
      assert.deepEqual(
        [kept?.helper, kept?.reserved, kept?.locked],
        [true, true, true],
      );
    }
    // A contour round a draft is of its variant, but has no tabs and helps nobody.
    const contour = Object.values(
      after(
        offsetEdit(draft, ["star"], 2, geometry, (name) => name),
        draft,
      ).objects,
    ).at(-1);
    assert.deepEqual(
      [contour?.variant, contour?.helper, contour?.tabs],
      ["B", undefined, undefined],
    );
    // The area of a stroke keeps all but the gaps of its line.
    const area = Object.values(
      after(strokeEdit(draft, ["frame"], geometry), draft).objects,
    ).at(-1);
    assert.deepEqual([area?.variant, area?.tabs], ["B", undefined]);
  });

  it("change nothing with fewer than two shapes, or where nothing is left", async () => {
    const { geometry } = fakeGeometry({ combine: "intersect" });
    assert.equal(await booleanEdit(welcome, ["star"], "union", geometry), null);
    assert.equal(
      await booleanEdit(welcome, ["star", "title"], "union", geometry),
      null,
    );
    assert.equal(
      await booleanEdit(
        welcome,
        ["frame", "star", "circle"],
        "intersect",
        geometry,
      ),
      null,
    );
  });
});

/** Geometry that writes each pair as its two shapes in brackets, and leaves nothing of a shape excluded from itself. */
function bracketing(calls: string[] = []): Geometry {
  return {
    ...fakeGeometry().geometry,
    combine: (a, b, op) => {
      calls.push(`${op}(${a}, ${b})`);
      return op === "exclude" && a === b ? null : `(${a}${b})`;
    },
  };
}

/** Geometry whose pairs answer only once the test lets them, as workers answer later. */
function deferred() {
  const asked: {
    readonly pair: string;
    readonly answer: (d: string | null) => void;
  }[] = [];
  const geometry = {
    outline: (object: DrawObject) => Promise.resolve(object.id),
    combine: (a: string, b: string) =>
      new Promise<string | null>((answer) =>
        asked.push({ pair: `(${a}${b})`, answer }),
      ),
  };
  /** Answers the pair asked, as its two shapes in brackets, and waits for what follows. */
  const answer = async (pair: string) => {
    const at = asked.findIndex((each) => each.pair === pair);
    assert.notEqual(at, -1, `${pair} wasn't asked`);
    const [each] = asked.splice(at, 1);
    each?.answer(pair);
    await new Promise((resolve) => setImmediate(resolve));
  };
  const waiting = () => asked.map((each) => each.pair);
  return { geometry, answer, waiting };
}

describe("shapes combined as they come", () => {
  it("combine in the same pairs as combined(), to the same shape, for any number and operation", async () => {
    for (const op of ["union", "subtract", "intersect", "exclude"] as const) {
      for (let count = 0; count <= 9; count += 1) {
        const outlines = Array.from({ length: count }, (_, at) =>
          String.fromCharCode(97 + at),
        );
        const before: string[] = [];
        const now: string[] = [];
        assert.equal(
          await combinedLive(outlines, op, bracketing(now)),
          combined(outlines, op, bracketing(before)),
        );
        assert.deepEqual(now, before);
      }
    }
    // Where nothing is left of a pair, as combined() does it.
    assert.equal(
      await combinedLive(["a", "a", "b"], "exclude", bracketing()),
      "b",
    );
    const empty: Geometry = { ...bracketing(), combine: () => null };
    assert.equal(await combinedLive(["a", "b", "c"], "intersect", empty), null);
    assert.equal(combined(["a", "b", "c"], "intersect", empty), null);
    assert.equal(await combinedLive(["a", "b", "c"], "subtract", empty), "a");
  });

  it("say at the start and after each pair how many are done and the shapes so far, from the bottom up", async () => {
    const seen: Combined[] = [];
    assert.equal(
      await combinedLive(
        ["a", "b", "c", "d", "e"],
        "union",
        bracketing(),
        (made) => seen.push(made),
      ),
      "(((ab)(cd))e)",
    );
    assert.deepEqual(seen, [
      { done: 0, total: 4, shapes: ["a", "b", "c", "d", "e"] },
      { done: 1, total: 4, shapes: ["(ab)", "c", "d", "e"] },
      { done: 2, total: 4, shapes: ["(ab)", "(cd)", "e"] },
      { done: 3, total: 4, shapes: ["((ab)(cd))", "e"] },
      { done: 4, total: 4, shapes: ["(((ab)(cd))e)"] },
    ]);
    // Subtract unites the others first, then takes them from the bottom one.
    const cut: Combined[] = [];
    await combinedLive(["a", "b", "c"], "subtract", bracketing(), (made) =>
      cut.push(made),
    );
    assert.deepEqual(cut, [
      { done: 0, total: 2, shapes: ["a", "b", "c"] },
      { done: 1, total: 2, shapes: ["a", "(bc)"] },
      { done: 2, total: 2, shapes: ["(a(bc))"] },
    ]);
    // A shape of which nothing is left shows no more.
    const excluded: Combined[] = [];
    await combinedLive(["a", "a", "b"], "exclude", bracketing(), (made) =>
      excluded.push(made),
    );
    assert.deepEqual(excluded.at(1), { done: 1, total: 2, shapes: ["b"] });
  });

  it("ask the pairs of a level side by side, and each pair of the next as soon as both of its shapes are there", async () => {
    const { geometry, answer, waiting } = deferred();
    const seen: Combined[] = [];
    const made = combinedLive(
      ["a", "b", "c", "d", "e", "f"],
      "union",
      geometry,
      (each) => seen.push(each),
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(waiting(), ["(ab)", "(cd)", "(ef)"]);
    // The second pair first: the shapes stay in their order.
    await answer("(cd)");
    assert.deepEqual(seen.at(-1)?.shapes, ["a", "b", "(cd)", "e", "f"]);
    assert.deepEqual(waiting(), ["(ab)", "(ef)"]);
    await answer("(ab)");
    // The pair of the next level starts while (ef) still runs.
    assert.deepEqual(waiting(), ["(ef)", "((ab)(cd))"]);
    await answer("((ab)(cd))");
    await answer("(ef)");
    assert.deepEqual(waiting(), ["(((ab)(cd))(ef))"]);
    await answer("(((ab)(cd))(ef))");
    assert.equal(await made, "(((ab)(cd))(ef))");
    assert.deepEqual(seen.at(-1), {
      done: 5,
      total: 5,
      shapes: ["(((ab)(cd))(ef))"],
    });
  });

  it("outline each shape once, and tell the step how far it has come with the shapes that it takes in", async () => {
    const outlined: string[] = [];
    const geometry: Geometry = {
      ...bracketing(),
      outline: (object) => {
        outlined.push(object.id);
        return object.kind === "text" ? null : object.id;
      },
    };
    const seen: CombineProgress[] = [];
    const edit = await booleanEdit(
      welcome,
      ["title", "circle", "frame", "star"],
      "union",
      geometry,
      (made) => seen.push(made),
    );
    assert.deepEqual(outlined, ["frame", "star", "circle", "title"]);
    assert.equal(edit?.label, "Unite 3 objects");
    assert.deepEqual(seen.at(-1), {
      done: 2,
      total: 2,
      shapes: ["((framestar)circle)"],
      order: ["frame", "star", "circle"],
    });
    const added = edit?.operations.at(-1) as { object: { d: string } };
    assert.equal(added.object.d, "((framestar)circle)");
  });

  it("show the shapes so far in the place and the style of the bottom one", () => {
    const look = combineLook(
      welcome,
      ["star", "circle"],
      ["M0 0 L1 1", "M2 2 L3 3"],
    );
    assert.deepEqual(look.layers[1]?.objects, [
      "combining-1-0",
      "combining-1-1",
      "title",
    ]);
    assert.equal(look.objects.star, undefined);
    assert.deepEqual(look.objects["combining-1-1"], {
      id: "combining-1-1",
      kind: "path",
      name: "Star",
      transform: [1, 0, 0, 1, 0, 0],
      style: welcome.objects.star?.style,
      process: null,
      d: "M2 2 L3 3",
    });
    // The other layer stays as it was.
    assert.equal(look.layers[0], welcome.layers[0]);
  });

  it("put the path where the shapes lie now, where the drawing changed meanwhile but not them", async () => {
    const { geometry } = fakeGeometry();
    const edit = await booleanEdit(
      welcome,
      ["star", "circle"],
      "union",
      geometry,
    );
    assert.ok(edit);
    assert.equal(rebasedCombine(edit, "union", welcome, welcome), edit);
    // Meanwhile a path came below the star.
    const grown = applyAll(welcome, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "path-1",
          kind: "path",
          name: "Line",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0 L5 5",
        },
      },
    ]).document;
    const rebased = rebasedCombine(edit, "union", welcome, grown);
    assert.equal(rebased?.label, "Unite 2 objects");
    const united = after(rebased, grown);
    assert.deepEqual(united.layers[1]?.objects, ["path-1", "star", "title"]);
    assert.equal((united.objects.star as { d?: string }).d, "M0 0 union");
    // A shape that moved or went meanwhile takes no path that no longer fits it.
    const moved = applyAll(welcome, [
      {
        type: "update-object",
        id: "circle",
        patch: { transform: [1, 0, 0, 1, 5, 5] },
      },
    ]).document;
    assert.equal(rebasedCombine(edit, "union", welcome, moved), null);
    const gone = applyAll(welcome, [
      { type: "remove-object", id: "star" },
    ]).document;
    assert.equal(rebasedCombine(edit, "union", welcome, gone), null);
  });
});

describe("contours at a distance", () => {
  it("add the contour above each shape, without a fill, in the colour of its stroke", () => {
    const { geometry } = fakeGeometry();
    const edit = offsetEdit(
      welcome,
      ["circle", "star", "title"],
      2,
      geometry,
      (name) => `${name} contour`,
    );
    assert.equal(edit?.label, "Offset 2 object(s) by 2 mm");
    const contoured = after(edit);
    assert.deepEqual(contoured.layers[1]?.objects, [
      "star",
      "path-1",
      "circle",
      "path-2",
      "title",
    ]);
    // The star has no stroke: its contour is a hairline in black.
    assert.deepEqual(contoured.objects["path-1"], {
      id: "path-1",
      kind: "path",
      name: "Star contour",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: "M1 1 star@2",
    });
    assert.deepEqual(contoured.objects["path-2"]?.style, {
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.5,
    });
  });

  it("go inside with a negative distance, and change nothing where nothing is left", () => {
    const { geometry } = fakeGeometry({ offset: -50 });
    const inside = offsetEdit(welcome, ["frame"], -3, geometry, (name) => name);
    assert.equal(after(inside).objects["path-1"]?.kind, "path");
    assert.equal(
      offsetEdit(welcome, ["frame"], 0, geometry, (n) => n),
      null,
    );
    assert.equal(
      offsetEdit(welcome, ["frame"], -50, geometry, (n) => n),
      null,
    );
    assert.equal(
      offsetEdit(welcome, ["title"], 2, geometry, (n) => n),
      null,
    );
  });
});

describe("the holes of contours", () => {
  // A ring as a path: its outer square and a hole in it, and a picture beside it.
  const ring = applyAll(welcome, [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "ring",
        kind: "path",
        name: "Ring",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        d: "M0 0 L30 0 L30 30 L0 30 Z M10 10 L10 20 L20 20 L20 10 Z",
      },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 50, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 20,
        height: 20,
        src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      },
    },
  ]).document;
  /** A geometry that writes down what each outline was asked for. */
  const asking = () => {
    const asked: string[] = [];
    const geometry: Geometry = {
      ...fakeGeometry().geometry,
      outline: (object, holes) => {
        asked.push(
          `${object.id} ${holes} ${object.kind === "path" ? object.d : object.kind}`,
        );
        return `M0 0 ${object.id}`;
      },
    };
    return { asked, geometry };
  };

  it("cut the holes of a picture with holes, and keep those of a shape unless told not to", () => {
    const keep = asking();
    offsetEdit(ring, ["ring", "photo"], 2, keep.geometry, (n) => n);
    // Unless given: a picture around it alone, a shape with its holes.
    assert.deepEqual(keep.asked, [
      "photo false image",
      "ring false M0 0 L30 0 L30 30 L0 30 Z M10 10 L10 20 L20 20 L20 10 Z",
    ]);
    const cut = asking();
    offsetEdit(ring, ["ring", "photo"], 2, cut.geometry, (n) => n, true);
    assert.deepEqual(cut.asked, [
      "photo true image",
      "ring true M0 0 L30 0 L30 30 L0 30 Z M10 10 L10 20 L20 20 L20 10 Z",
    ]);
    // Without holes: the shape's filled first, the picture's outer outline.
    const outer = asking();
    offsetEdit(
      ring,
      ["ring", "photo", "frame"],
      -2,
      outer.geometry,
      (n) => n,
      false,
    );
    assert.deepEqual(outer.asked, [
      "photo false image",
      "ring false M 0 0 L 30 0 L 30 30 L 0 30 Z",
      "frame false rect",
    ]);
  });

  it("leave out the slivers of notches, and with holes the specks of holes a little wider than twice the distance", () => {
    // As CanvasKit gives it: the square grown by 1 mm, a hole of 10 mm less 2 mm,
    // what is left of one of 2.2 mm, 0.2 mm wide, and a sliver of a notch.
    const grown =
      "M-1 -1 L31 -1 L31 31 L-1 31 Z M11 11 L11 19 L19 19 L19 11 Z M24 24 L24 24.2 L24.2 24.2 L24.2 24 Z M5 5 L5 5.01 L5.01 5.01 L5.01 5 Z";
    const geometry: Geometry = {
      ...fakeGeometry().geometry,
      offset: () => grown,
    };
    const contourOf = (holes?: boolean) => {
      const made = offsetEdit(ring, ["ring"], 1, geometry, (n) => n, holes);
      const operation = made?.operations[0] as { object: { d: string } };
      return operation.object.d;
    };
    const cut = contourOf(true);
    assert.equal((cut.match(/M/gi) ?? []).length, 2, cut);
    assert.ok(!cut.includes("24.2") && !cut.includes("5.01"), cut);
    // Unless the holes are asked for, only the sliver goes.
    const kept = contourOf();
    assert.equal((kept.match(/M/gi) ?? []).length, 3, kept);
    assert.ok(kept.includes("24.2") && !kept.includes("5.01"), kept);
    assert.ok(SLIVER_AREA < 0.2 * 0.2);
    // Where all of it would go, it stays.
    const speck = "M0 0 L0.1 0 L0.1 0.1 L0 0.1 Z";
    const small = offsetEdit(
      ring,
      ["ring"],
      1,
      { ...geometry, offset: () => speck },
      (n) => n,
      true,
    )?.operations[0] as { object: { d: string } };
    assert.equal(small.object.d, speck);
  });
});

describe("outline stroke", () => {
  it("puts the area of the stroke in the place of the shape, filled in its colour", () => {
    const { geometry } = fakeGeometry();
    const made = strokeEdit(welcome, ["frame", "title", "gone"], geometry);
    assert.equal(made?.label, "Outline the stroke of 1 object(s)");
    const after = applyAll(welcome, made?.operations ?? []).document;
    assert.equal(after.objects.frame, undefined);
    const layer = after.layers.find((each) => each.id === "layer-1");
    const path = after.objects[layer?.objects[0] as string] as DrawObject;
    assert.equal(path.kind, "path");
    assert.equal(path.name, "Frame");
    assert.deepEqual(path.style, {
      fill: welcome.objects.frame?.style.stroke,
      stroke: null,
      strokeWidth: 0,
    });
    assert.equal(path.kind === "path" && path.d, "M2 2 frame~0.1");
  });

  it("takes the width that the transform makes, keeps the group, and leaves what has no stroke", () => {
    const { geometry } = fakeGeometry();
    const scaled = applyAll(welcome, [
      { type: "add-group", group: { id: "g", name: "G" } },
      {
        type: "update-object",
        id: "frame",
        patch: { transform: [2, 0, 0, 2, 20, 20], group: "g" },
      },
    ]).document;
    const made = strokeEdit(scaled, ["frame"], geometry);
    const added = made?.operations[1] as { object: DrawObject };
    assert.equal(
      added.object.kind === "path" && added.object.d,
      "M2 2 frame~0.2",
    );
    assert.equal(added.object.group, "g");
    assert.equal(strokeEdit(welcome, ["title"], geometry), null);
    assert.equal(
      strokeEdit(welcome, ["frame"], fakeGeometry({ stroke: 0.1 }).geometry),
      null,
    );
  });
});
