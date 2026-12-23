import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import type { PathBounds } from "../src/renderer/tools/select.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import { History } from "../src/shared/document/history.ts";
import {
  boxOfIds,
  LISTED_BOXES,
  roundOf,
  roundSelected,
} from "../src/shared/document/measure.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Bounds, Point } from "../src/shared/document/region.ts";
import {
  ANCHORS,
  anchorPoint,
  nameOf,
  placeEdit,
  type Reshape,
  reshapeEdit,
  reshapeReport,
} from "../src/shared/document/scale.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A path of points, closed unless said. */
function pathOf(
  id: string,
  points: readonly Point[],
  closed = true,
): DrawObject {
  const [first, ...rest] = points.map(([x, y]) => `${x} ${y}`);
  return {
    id,
    name: id,
    kind: "path",
    transform: [1, 0, 0, 1, 0, 0],
    style: DEFAULT_STYLE,
    process: null,
    d: `M${first} ${rest.map((point) => `L${point}`).join(" ")}${closed ? " Z" : ""}`,
  } as DrawObject;
}

/** A rectangle at a place. */
function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    transform: [1, 0, 0, 1, x, y],
    style: DEFAULT_STYLE,
    process: null,
    width,
    height,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/** A bauble of 80 mm round (50, 60) with a hanger of 8 by 12 mm on top. */
function bauble(id = "bauble"): DrawObject {
  const top = 60 - Math.sqrt(40 * 40 - 4 * 4);
  const gap = (Math.asin(4 / 40) * 180) / Math.PI;
  const points: Point[] = [];
  for (let angle = -90 + gap; angle < 270 - gap; angle += 1) {
    const turn = (angle * Math.PI) / 180;
    points.push([50 + 40 * Math.cos(turn), 60 + 40 * Math.sin(turn)]);
  }
  return pathOf(id, [
    ...points,
    [46, top],
    [46, top - 12],
    [54, top - 12],
    [54, top],
  ]);
}

/** A text whose outline the window hasn't made yet. */
const unshaped = {
  id: "words",
  name: "Words",
  kind: "text",
  transform: [1, 0, 0, 1, 10, 10],
  style: DEFAULT_STYLE,
  process: null,
  text: "Probe",
  fontFamily: "Inter",
  fontSize: 10,
} as DrawObject;

/** A drawing of 300 by 200 mm with objects on its one layer, and groups where given. */
function drawing(
  objects: readonly DrawObject[],
  groups: Record<string, readonly string[]> = {},
): Document {
  return applyAll(createDocument({ width: 300, height: 200 }), [
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
    ...Object.entries(groups).flatMap(([name, ids], at): Operation[] => [
      { type: "add-group", group: { id: `group-${at + 1}`, name } },
      ...ids.map(
        (id): Operation => ({
          type: "update-object",
          id,
          patch: { group: `group-${at + 1}` },
        }),
      ),
    ]),
  ]).document;
}

/** The box of objects after a change. */
function boxAfter(
  document: Document,
  ids: readonly string[],
  reshape: Reshape,
): Bounds {
  const done = reshapeEdit(document, ids, reshape);
  return boxOfIds(
    applyAll(document, [...done.operations]).document,
    ids,
  ) as Bounds;
}

/** Whether two numbers are within a tolerance of each other. */
function near(actual: number, expected: number, within = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= within,
    `${actual} is not within ${within} of ${expected}`,
  );
}

/** Whether two boxes are the same, to a tolerance. */
function sameBox(actual: Bounds, expected: Bounds, within = 1e-6) {
  near(actual.x, expected.x, within);
  near(actual.y, expected.y, within);
  near(actual.width, expected.width, within);
  near(actual.height, expected.height, within);
}

describe("the points of a box", () => {
  it("are its corners, the middles of its edges and its middle", () => {
    const box = { x: 10, y: 20, width: 100, height: 50 };
    assert.deepEqual(
      ANCHORS.map((anchor) => anchorPoint(box, anchor)),
      [
        [60, 45],
        [10, 20],
        [60, 20],
        [110, 20],
        [110, 45],
        [110, 70],
        [60, 70],
        [10, 70],
        [10, 45],
      ],
    );
  });
});

describe("the name of what changes", () => {
  it("is that of a whole group, of one object, or how many there are", () => {
    const document = drawing(
      [
        rect("a", 0, 0, 10, 10),
        rect("b", 20, 0, 10, 10),
        rect("c", 40, 0, 5, 5),
        rect("solo", 60, 0, 5, 5),
      ],
      { Pair: ["a", "b"], Solo: ["solo"] },
    );
    assert.equal(nameOf(document, ["c"]), "c");
    assert.equal(nameOf(document, ["solo"]), "Solo");
    assert.equal(nameOf(document, ["a", "b"]), "Pair");
    assert.equal(nameOf(document, ["a", "c"]), "2 objects");
    assert.equal(nameOf(document, ["c", "a"]), "2 objects");
    assert.equal(nameOf(document, ["a", "b", "c"]), "3 objects");
  });
});

describe("scaling, mirroring and turning", () => {
  it("scales by a factor about the middle, or a point of the box", () => {
    const document = drawing([rect("a", 10, 10, 20, 10)]);
    sameBox(boxAfter(document, ["a"], { scale: 2 }), {
      x: 0,
      y: 5,
      width: 40,
      height: 20,
    });
    sameBox(boxAfter(document, ["a"], { scale: 2, about: "top-left" }), {
      x: 10,
      y: 10,
      width: 40,
      height: 20,
    });
    sameBox(boxAfter(document, ["a"], { scale: 0.5, point: [10, 10] }), {
      x: 10,
      y: 10,
      width: 10,
      height: 5,
    });
    const done = reshapeEdit(document, ["a"], { scale: 2 });
    assert.equal(done.label, "Scale a");
    // The size goes into the rectangle itself.
    const scaled = applyAll(document, [...done.operations]).document.objects.a;
    assert.ok(scaled?.kind === "rect");
    assert.deepEqual([scaled.width, scaled.height], [40, 20]);
  });

  it("keeps the proportions for one side, and stretches for both", () => {
    const document = drawing([bauble()]);
    const before = boxOfIds(document, ["bauble"]) as Bounds;
    const wide = boxAfter(document, ["bauble"], {
      width: 160,
      about: "top-left",
    });
    sameBox(
      wide,
      {
        x: before.x,
        y: before.y,
        width: 160,
        height: (before.height * 160) / before.width,
      },
      0.001,
    );
    // The points of the shapes go to a ten-thousandth of a mm.
    const high = boxAfter(document, ["bauble"], { height: 46 });
    near(high.height, 46, 0.001);
    near(high.width, (before.width * 46) / before.height, 0.001);
    const both = boxAfter(document, ["bauble"], { width: 30, height: 30 });
    near(both.width, 30, 0.001);
    near(both.height, 30, 0.001);
  });

  it("scales to the diameter of the round part, the hanger aside", () => {
    const document = drawing([bauble()]);
    const done = reshapeEdit(document, ["bauble"], { diameter: 107 });
    const after = applyAll(document, [...done.operations]).document;
    near(roundOf(after, ["bauble"])?.diameter as number, 107, 0.05);
    near(done.parts[0]?.scaleX as number, 107 / 80, 0.001);
    assert.throws(
      () =>
        reshapeEdit(drawing([rect("a", 0, 0, 20, 10)]), ["a"], {
          diameter: 50,
        }),
      /a has no round part: its largest outline lies on a circle along \d+ % of it, and a round part along 60 % at least\. Give a width or a height instead\./,
    );
    assert.throws(
      () =>
        reshapeEdit(
          drawing([
            pathOf(
              "line",
              [
                [0, 0],
                [50, 0],
              ],
              false,
            ),
          ]),
          ["line"],
          { diameter: 50 },
        ),
      /line has no round part: it has no closed outline/,
    );
  });

  it("refuses a size of a side that a line hasn't", () => {
    const document = drawing([
      pathOf(
        "across",
        [
          [0, 10],
          [50, 10],
        ],
        false,
      ),
      pathOf(
        "down",
        [
          [10, 0],
          [10, 50],
        ],
        false,
      ),
    ]);
    assert.throws(
      () => reshapeEdit(document, ["across"], { height: 5 }),
      /across is a line without height, which no factor gives a size; give the other side\./,
    );
    assert.throws(
      () => reshapeEdit(document, ["down"], { width: 5 }),
      /down is a line without width/,
    );
    sameBox(boxAfter(document, ["across"], { width: 100, about: "left" }), {
      x: 0,
      y: 10,
      width: 100,
      height: 0,
    });
  });

  it("mirrors and turns about the middle", () => {
    const document = drawing([
      pathOf("wedge", [
        [0, 0],
        [40, 0],
        [0, 10],
      ]),
    ]);
    const flipped = reshapeEdit(document, ["wedge"], { mirror: "horizontal" });
    assert.equal(flipped.label, "Flip wedge");
    // The flip stays in the transform, as a flip on the canvas does, and the box stays.
    const transformOf = (mirror: "horizontal" | "vertical" | "both") => {
      const after = applyAll(document, [
        ...reshapeEdit(document, ["wedge"], { mirror }).operations,
      ]).document;
      sameBox(boxOfIds(after, ["wedge"]) as Bounds, {
        x: 0,
        y: 0,
        width: 40,
        height: 10,
      });
      return after.objects.wedge?.transform;
    };
    assert.deepEqual(transformOf("horizontal"), [-1, 0, 0, 1, 40, 0]);
    assert.deepEqual(transformOf("vertical"), [1, 0, 0, -1, 0, 10]);
    assert.deepEqual(transformOf("both"), [-1, 0, 0, -1, 40, 10]);
    const turned = reshapeEdit(document, ["wedge"], { rotate: 90 });
    assert.equal(turned.label, "Rotate wedge by 90°");
    sameBox(
      boxOfIds(applyAll(document, [...turned.operations]).document, [
        "wedge",
      ]) as Bounds,
      { x: 15, y: -15, width: 10, height: 40 },
    );
  });

  it("changes each part on its own about its own box, and leaves what is locked", () => {
    const document = drawing(
      [
        rect("a", 0, 0, 10, 10),
        rect("b", 20, 0, 10, 10),
        rect("c", 100, 100, 10, 10),
        rect("held", 150, 150, 10, 10, { locked: true }),
      ],
      { Pair: ["a", "b"] },
    );
    const done = reshapeEdit(document, ["a", "b", "c", "held"], {
      scale: 2,
      each: true,
    });
    assert.deepEqual(done.locked, ["held"]);
    assert.deepEqual(
      done.parts.map((part) => part.ids),
      [["a", "b"], ["c"]],
    );
    const after = applyAll(document, [...done.operations]).document;
    sameBox(boxOfIds(after, ["a", "b"]) as Bounds, {
      x: -15,
      y: -5,
      width: 60,
      height: 20,
    });
    sameBox(boxOfIds(after, ["c"]) as Bounds, {
      x: 95,
      y: 95,
      width: 20,
      height: 20,
    });
    assert.deepEqual(reshapeReport(after, done), {
      parts: [
        {
          name: "Pair",
          x: -15,
          y: -5,
          width: 60,
          height: 20,
          scaleX: 2,
          scaleY: 2,
        },
        {
          name: "c",
          x: 95,
          y: 95,
          width: 20,
          height: 20,
          scaleX: 2,
          scaleY: 2,
        },
      ],
      locked: ["held"],
    });
    assert.equal(
      "locked" in reshapeReport(after, { ...done, locked: [] }),
      false,
    );
  });

  it("gives the boxes of the first of many parts, how many more, and the box of all", () => {
    const count = LISTED_BOXES + 5;
    const ids = Array.from({ length: count }, (_, at) => `part-${at}`);
    const document = drawing(ids.map((id, at) => rect(id, at * 3, 10, 2, 2)));
    const done = reshapeEdit(document, ids, { scale: 2, each: true });
    const after = applyAll(document, [...done.operations]).document;
    const report = reshapeReport(after, done);
    assert.equal(report.parts.length, LISTED_BOXES);
    assert.equal(report.parts.at(-1)?.name, `part-${LISTED_BOXES - 1}`);
    assert.equal(report.more, 5);
    assert.deepEqual(report.together, {
      x: -1,
      y: 9,
      width: (count - 1) * 3 + 4,
      height: 4,
    });
  });

  it("refuses two sizes, nothing to do, a point with an anchor, what is locked and what draws nothing", () => {
    const document = drawing([
      rect("a", 0, 0, 10, 10),
      rect("held", 20, 0, 10, 10, { locked: true }),
      unshaped,
    ]);
    assert.throws(
      () => reshapeEdit(document, ["a"], { scale: 2, width: 5 }),
      /Give one size/,
    );
    assert.throws(
      () => reshapeEdit(document, ["a"], { diameter: 2, height: 5 }),
      /Give one size/,
    );
    assert.throws(() => reshapeEdit(document, ["a"], {}), /Give what changes/);
    assert.throws(
      () => reshapeEdit(document, ["a"], { rotate: 0 }),
      /Give what changes/,
    );
    assert.throws(
      () =>
        reshapeEdit(document, ["a"], {
          scale: 2,
          point: [0, 0],
          about: "top",
        }),
      /goes without about and each/,
    );
    assert.throws(
      () =>
        reshapeEdit(document, ["a"], { scale: 2, point: [0, 0], each: true }),
      /goes without about and each/,
    );
    assert.throws(
      () => reshapeEdit(document, ["held"], { scale: 2 }),
      /held is locked, so it keeps its size, its turn and its place; unlock it first\./,
    );
    assert.throws(
      () => reshapeEdit(document, ["words"], { scale: 2 }),
      /Words draws nothing yet, so it has no size to change\./,
    );
  });
});

describe("the place of a box", () => {
  it("moves what is drawn to a left edge, a top edge or both", () => {
    const document = drawing([bauble(), rect("a", 0, 0, 10, 10), unshaped]);
    const before = boxOfIds(document, ["bauble"]) as Bounds;
    const placed = (left?: number, top?: number) =>
      boxOfIds(
        applyAll(document, placeEdit(document, ["bauble", "a"], left, top))
          .document,
        ["bauble"],
      ) as Bounds;
    near(placed(5, 7).x, before.x + 5);
    near(placed(5, 7).y, before.y + 7);
    near(placed(undefined, 7).x, before.x);
    near(placed(5).y, before.y);
    assert.throws(
      () => placeEdit(document, ["words"], 0, 0),
      /Words draws nothing yet, so it has no box to place\./,
    );
  });
});

describe("the tools that scale", () => {
  function workspace(document: Document) {
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("scale a group by its name to the diameter of its round part, as one step", () => {
    const { space, call } = workspace(
      drawing([bauble(), bauble("second")], { Baubles: ["bauble"] }),
    );
    const steps = space.history.steps.length;
    const made = call("transform_objects", {
      ids: ["Baubles"],
      diameter: 80 * 1.5,
    }) as { parts: { name: string; scaleX: number; width: number }[] };
    assert.equal(space.history.steps.length, steps + 1);
    assert.equal(space.history.steps.at(-1)?.label, "Scale Baubles");
    assert.equal(made.parts[0]?.name, "Baubles");
    assert.equal(made.parts[0]?.scaleX, 1.5);
    near(made.parts[0]?.width as number, 120, 0.01);
    // A layer stands for its objects, each on its own about a point given for all.
    const turned = call("transform_objects", {
      ids: ["Layer 1"],
      rotate: 180,
      point: { x: 0, y: 0 },
    }) as { parts: { x: number }[] };
    assert.ok((turned.parts[0]?.x as number) < 0);
  });

  it("give update_object a size and a place for every kind", () => {
    const welcome = welcomeDocument();
    const { space, call } = workspace(welcome);
    const star = boxOfIds(welcome, ["star"]) as Bounds;
    const sized = call("update_object", { id: "star", width: 50 }) as {
      changed: string[];
      box: Bounds;
    };
    assert.deepEqual(sized.changed, ["width"]);
    sameBox(
      sized.box,
      {
        x: Math.round(star.x * 100) / 100,
        y: Math.round(star.y * 100) / 100,
        width: 50,
        height: Math.round(((star.height * 50) / star.width) * 100) / 100,
      },
      0.011,
    );
    // An ellipse given a height alone keeps its proportions.
    const circle = call("update_object", { id: "circle", height: 40 }) as {
      box: Bounds;
    };
    assert.deepEqual([circle.box.width, circle.box.height], [40, 40]);
    // A rectangle changes that side alone, as it did.
    const frame = call("update_object", { id: "frame", width: 100 }) as {
      box: Bounds;
    };
    assert.deepEqual([frame.box.width, frame.box.height], [100, 160]);
    // The box of what a text draws, placed by its edges.
    const title = call("update_object", {
      id: "title",
      left: 5,
      top: 6,
      height: 10,
    }) as { changed: string[]; box: Bounds };
    assert.deepEqual(title.changed, ["height", "left", "top"]);
    assert.deepEqual([title.box.x, title.box.y, title.box.height], [5, 6, 10]);
    const moved = call("update_object", { id: "circle", left: 0 }) as {
      changed: string[];
      box: Bounds;
    };
    assert.deepEqual([moved.changed, moved.box.x], [["left"], 0]);
    const down = call("update_object", { id: "circle", top: 1 }) as {
      changed: string[];
    };
    assert.deepEqual(down.changed, ["top"]);
    // A locked path keeps its size, unless the call unlocks it too.
    call("update_object", { id: "star", locked: true });
    assert.throws(
      () => call("update_object", { id: "star", width: 80 }),
      /Star is locked/,
    );
    const unlocked = call("update_object", {
      id: "star",
      locked: false,
      width: 80,
    }) as { box: Bounds };
    assert.equal(unlocked.box.width, 80);
    assert.ok(space.history.steps.length > 0);
  });

  it("say nothing of a box where a text has no outline yet", () => {
    const { call } = workspace(drawing([unshaped]));
    assert.deepEqual(call("update_object", { id: "words", name: "Wort" }), {
      id: "words",
      changed: ["name"],
    });
  });
});

describe("the diameter in the inspector", () => {
  const bounds: PathBounds = () => [0, 0, 10, 10];

  it("shows the diameter of a round path or group, which a value typed scales about its middle", () => {
    const document = drawing(
      [bauble(), bauble("other"), rect("a", 200, 100, 20, 10)],
      { Pair: ["other", "a"] },
    );
    const field = (ids: string[]) =>
      inspect(document, ids, bounds).fields.find(
        (each) => each.key === "roundDiameter",
      );
    assert.deepEqual(
      [field(["bauble"])?.label, field(["bauble"])?.value],
      ["Ø", "80"],
    );
    assert.equal(field(["a"]), undefined);
    // The group of a bauble and a rectangle: the bauble is its largest round outline.
    assert.equal(field(["other", "a"])?.value, "80");
    // Two parts have no one diameter.
    assert.equal(field(["bauble", "a"]), undefined);
    const edit = fieldEdit(
      document,
      ["bauble"],
      "roundDiameter",
      "100",
      bounds,
    ) as Edit;
    assert.equal(edit.label, "Scale bauble");
    const after = applyAll(document, [...edit.operations]).document;
    const round = roundOf(after, ["bauble"]);
    near(round?.diameter as number, 100, 0.05);
    near(round?.centre[0] as number, 50, 0.05);
    near(round?.centre[1] as number, 60, 0.05);
    assert.match(
      String(fieldEdit(document, ["bauble"], "roundDiameter", "0", bounds)),
      /more than 0 mm/,
    );
    assert.equal(
      fieldEdit(document, ["a"], "roundDiameter", "10", bounds),
      null,
    );
    // Kept for the document, as the inspector asks again.
    assert.equal(
      roundSelected(document, ["bauble"]),
      roundSelected(document, ["bauble"]),
    );
  });
});
