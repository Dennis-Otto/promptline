import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contextMenu } from "../src/renderer/menu.ts";
import { breakApartEdit } from "../src/shared/document/break.ts";
import { followedAnew } from "../src/shared/document/follow.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  fillHolesEdit,
  hasHoles,
  holesToFill,
  missedParts,
  partAreas,
  partsToRemove,
  pickable,
  removeSubpathsEdit,
  subpathsOf,
  withoutHoles,
} from "../src/shared/document/subpaths.ts";
import { textOf } from "../src/shared/i18n.ts";

const square = (x: number, y: number, size: number) =>
  `M${x} ${y}H${x + size}V${y + size}H${x}Z`;
/** Two stars of the drawing as rings: each an outline with a hole of the same shape. */
const STARS = [
  square(0, 0, 20),
  square(5, 5, 10),
  square(40, 0, 20),
  square(43, 3, 4),
].join(" ");

function drawing(
  objects: Partial<DrawObject>[],
  extra: Parameters<typeof applyAll>[1] = [],
): Document {
  return applyAll(createDocument(), [
    ...extra,
    ...objects.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object: {
        kind: "path",
        name: `Sample ${index + 1}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        ...object,
      } as DrawObject,
    })),
  ]).document;
}

const dataOf = (document: Document, id: string) =>
  (document.objects[id] as Path).d;

describe("the subpaths of a path", () => {
  it("know which part is a hole of which, and how much each encloses on the artboard", () => {
    const [ring] = Object.values(
      drawing([{ id: "ring", d: STARS, transform: [2, 0, 0, 2, 0, 0] }])
        .objects,
    );
    const parts = subpathsOf(ring as DrawObject);
    assert.deepEqual(
      parts?.map(({ depth, holder, area, closed }) => ({
        depth,
        holder,
        area,
        closed,
      })),
      [
        { depth: 0, holder: -1, area: 1600, closed: true },
        { depth: 1, holder: 0, area: 400, closed: true },
        { depth: 0, holder: -1, area: 1600, closed: true },
        { depth: 1, holder: 2, area: 64, closed: true },
      ],
    );
  });

  it("count a part in a hole as an island again, and an open line as holding nothing", () => {
    const target = [
      square(0, 0, 40),
      square(5, 5, 30),
      square(10, 10, 20),
      square(15, 15, 10),
      "M18 20L22 20",
    ].join(" ");
    const parts = subpathsOf(
      drawing([{ id: "t", d: target }]).objects.t as DrawObject,
    );
    assert.deepEqual(
      parts?.map((part) => [part.depth, part.holder]),
      [
        [0, -1],
        [1, 0],
        [2, 1],
        [3, 2],
        [4, 3],
      ],
    );
    assert.equal(
      subpathsOf({
        ...(drawing([{ id: "t", d: target }]).objects.t as DrawObject),
        d: "nonsense",
      } as DrawObject),
      null,
    );
  });

  it("fill every hole of the stars, so that each star is filled", () => {
    const document = drawing([{ id: "stars", d: STARS }]);
    const made = fillHolesEdit(document, ["stars"]);
    assert.equal(made?.edit.label, "Fill 2 hole(s)");
    assert.deepEqual(made?.ids, ["stars"]);
    const filled = applyAll(document, made?.edit.operations ?? []).document;
    const left = subpathsOf(filled.objects.stars as DrawObject);
    assert.deepEqual(
      left?.map((part) => part.area),
      [400, 400],
    );
    assert.equal(hasHoles(document, ["stars"]), true);
    assert.equal(hasHoles(filled, ["stars"]), false);
  });

  it("fill only the hole at a point, or those smaller than an area, with what lies in them", () => {
    const document = drawing([
      {
        id: "stars",
        d: `${STARS} ${square(8, 8, 4)}`,
        transform: [1, 0, 0, 1, 100, 50],
      },
    ]);
    // A point in the hole of the left star, on the island in it, takes the hole
    // with the island; the other star stays a ring.
    const atPoint = fillHolesEdit(document, ["stars"], { at: [[110, 60]] });
    assert.equal(atPoint?.parts, 2);
    const once = applyAll(document, atPoint?.edit.operations ?? []).document;
    assert.equal(subpathsOf(once.objects.stars as DrawObject)?.length, 3);
    const small = fillHolesEdit(document, ["stars"], { below: 20 });
    assert.equal(small?.parts, 1);
    const smaller = applyAll(document, small?.edit.operations ?? []).document;
    assert.equal(
      dataOf(smaller, "stars").split("M").length - 1,
      4,
      "the small hole of the right star is filled",
    );
    // A point on a shape, or out of every hole, fills nothing.
    assert.equal(fillHolesEdit(document, ["stars"], { at: [[101, 51]] }), null);
    assert.equal(fillHolesEdit(document, ["stars"], { below: 1 }), null);
  });

  it("are read in good time in the drawing of a traced photo, of thousands of parts", () => {
    const count = 24_000;
    const specks = Array.from({ length: count }, (_, at) => {
      const [x, y] = [(at % 200) + 1, Math.floor(at / 200) + 1];
      return `M${x} ${y} h0.4 v0.4 h-0.4 Z`;
    });
    const { specks: drawn } = drawing([
      { id: "specks", d: `M0 0 h210 v130 h-210 Z ${specks.join(" ")}` },
    ]).objects;
    const before = performance.now();
    const parts = subpathsOf(drawn as DrawObject);
    const took = performance.now() - before;
    assert.equal(parts?.filter((part) => part.depth === 1).length, count);
    assert.ok(parts?.every((part) => part.index === 0 || part.holder === 0));
    // Half a second here; each part with each other took more than 20.
    assert.ok(took < 8000, `${took} ms`);
  });

  it("change nothing of shapes without holes, and of what has no path", () => {
    const document = drawing([
      { id: "plain", d: square(0, 0, 10) },
      {
        id: "box",
        kind: "rect",
        width: 10,
        height: 10,
        cornerRadius: 0,
      } as Partial<DrawObject>,
    ]);
    assert.equal(fillHolesEdit(document, ["plain", "box"]), null);
    assert.equal(hasHoles(document, ["plain", "box", "gone"]), false);
  });

  it("give a shape with its holes filled, for the contour of its outer outline", () => {
    const document = drawing([
      { id: "stars", d: `${STARS} ${square(8, 8, 4)}` },
      { id: "plain", d: square(0, 0, 10) },
      {
        id: "box",
        kind: "rect",
        width: 10,
        height: 10,
        cornerRadius: 0,
      } as Partial<DrawObject>,
    ]);
    const stars = document.objects.stars as Path;
    const filled = withoutHoles(stars) as Path;
    // The holes and the island in one of them go; the object is otherwise the same.
    assert.equal(filled.d.split("M").length - 1, 2);
    assert.deepEqual({ ...filled, d: stars.d }, stars);
    assert.equal(stars.d.split("M").length - 1, 5);
    for (const id of ["plain", "box"]) {
      const object = document.objects[id] as DrawObject;
      assert.equal(withoutHoles(object), object);
    }
  });

  it("make a text with holes a path of its outline, filled, in its place and group", () => {
    const document = drawing(
      [
        {
          id: "word",
          kind: "text",
          text: "O",
          fontFamily: "Inter",
          fontSize: 10,
          group: "g",
          helper: true,
          d: `${square(0, 0, 10)} ${square(3, 3, 4)}`,
        } as Partial<DrawObject>,
      ],
      [{ type: "add-group", group: { id: "g", name: "Sample group" } }],
    );
    const made = fillHolesEdit(document, ["word"]);
    const filled = applyAll(document, made?.edit.operations ?? []).document;
    assert.equal(filled.objects.word, undefined);
    const path = filled.objects[made?.ids[0] as string] as Path;
    assert.equal(path.kind, "path");
    assert.equal(path.name, "Sample 1");
    assert.equal(path.group, "g");
    // A helper stays one, which no machine cuts.
    assert.equal(path.helper, true);
    assert.equal(path.d.split("M").length - 1, 1);
    assert.deepEqual(filled.layers[0]?.objects, [path.id]);
    // A text without its outline yet has nothing to fill.
    const bare = drawing([
      {
        id: "bare",
        kind: "text",
        text: "O",
        fontFamily: "Inter",
        fontSize: 10,
      } as Partial<DrawObject>,
    ]);
    assert.equal(fillHolesEdit(bare, ["bare"]), null);
  });

  it("drop the numbers of a parametric shape and its constraints, whose points change", () => {
    const document = drawing([
      {
        id: "ring",
        d: STARS,
        constraints: [{ kind: "horizontal", from: 0 }],
      } as Partial<DrawObject>,
    ]);
    const made = fillHolesEdit(document, ["ring"]);
    const patch = (made?.edit.operations[0] as { patch: object } | undefined)
      ?.patch as object;
    assert.deepEqual(Object.keys(patch).sort(), [
      "constraints",
      "d",
      "generator",
    ]);
  });

  it("remove the part at a point, the specks under an area, and an open line near a point", () => {
    const document = drawing([
      {
        id: "drawing",
        d: [STARS, square(70, 0, 1), square(80, 0, 0.5), "M0 30L20 30"].join(
          " ",
        ),
      },
    ]);
    const specks = removeSubpathsEdit(document, ["drawing"], { below: 2 });
    assert.equal(specks?.edit.label, "Remove 2 subpath(s)");
    // The right star by a point on it, with its hole inside it.
    const star = removeSubpathsEdit(document, ["drawing"], { at: [[41, 1]] });
    assert.equal(star?.parts, 2);
    // A point in the hole of the left star takes the hole; one beside the line, the line.
    const hole = removeSubpathsEdit(document, ["drawing"], { at: [[10, 10]] });
    assert.equal(hole?.parts, 1);
    const line = removeSubpathsEdit(document, ["drawing"], {
      at: [[10, 30.8]],
    });
    const after = applyAll(document, line?.edit.operations ?? []).document;
    assert.ok(!dataOf(after, "drawing").includes("30"));
    assert.equal(
      removeSubpathsEdit(document, ["drawing"], { at: [[10, 35]] }),
      null,
    );
  });

  it("keep what follows a side of a part that stays, and let go what followed one that goes", () => {
    const follower = (id: string, side: number, of = "drawing") =>
      ({
        id,
        kind: "rect",
        width: 2,
        height: 2,
        cornerRadius: 0,
        follows: { id: of, side, at: 0.25 },
      }) as Partial<DrawObject>;
    const document = drawing([
      { id: "drawing", d: STARS },
      // On the outline of the right star, on the hole of the left one, and on another path.
      follower("right", 10),
      follower("hole", 5),
      { id: "else", d: square(0, 50, 20) },
      follower("apart", 1, "else"),
    ]);
    const made = removeSubpathsEdit(document, ["drawing"], { at: [[10, 10]] });
    const after = applyAll(document, made?.edit.operations ?? []).document;
    // Four points fewer before it: the bottom of the right star.
    assert.deepEqual(after.objects.right?.follows, {
      id: "drawing",
      side: 6,
      at: 0.25,
    });
    assert.equal(after.objects.hole?.follows, undefined);
    assert.equal(after.objects.apart, document.objects.apart);
    // A path that a transform has squeezed flat says of no point where it lies on it.
    const flat = drawing([
      { id: "drawing", d: STARS, transform: [1, 0, 0, 0, 0, 0] },
      follower("right", 10),
    ]);
    assert.deepEqual(
      followedAnew(
        flat,
        "drawing",
        { d: STARS, transform: [1, 0, 0, 0, 0, 0] },
        1,
      ),
      [],
    );
    // One whose path has no sides left follows none.
    assert.deepEqual(
      followedAnew(
        document,
        "drawing",
        { d: "M0 0", transform: [1, 0, 0, 1, 0, 0] },
        1,
      ).map((operation) => "patch" in operation && operation.patch),
      [{ follows: undefined }, { follows: undefined }],
    );
  });

  it("remove the object of which no part is left, and pick through its transform", () => {
    const document = drawing([
      { id: "speck", d: square(0, 0, 1), transform: [3, 0, 0, 3, 10, 10] },
    ]);
    // 9 mm² on the artboard, as the transform scales it threefold.
    assert.equal(removeSubpathsEdit(document, ["speck"], { below: 9 }), null);
    const made = removeSubpathsEdit(document, ["speck"], { at: [[11, 11]] });
    const after = applyAll(document, made?.edit.operations ?? []).document;
    assert.equal(after.objects.speck, undefined);
    assert.deepEqual(made?.ids, []);
  });

  it("hold a part only where it lies inside, and take the smallest part around it", () => {
    // A small square in the corner of an L lies within its box but not in it.
    const corner = subpathsOf(
      drawing([{ id: "l", d: `M0 0H20V5H5V20H0Z ${square(12, 12, 4)}` }])
        .objects.l as DrawObject,
    );
    assert.deepEqual(
      corner?.map((part) => part.depth),
      [0, 0],
    );
    // Two shapes that overlap both hold the small one; the smaller is right around it.
    const overlap = subpathsOf(
      drawing([
        {
          id: "o",
          d: `${square(0, 0, 10)} M2 2H40V40H2Z ${square(4, 4, 2)}`,
        },
      ]).objects.o as DrawObject,
    );
    assert.deepEqual(overlap?.[2]?.holder, 0);
    // Of two lines near a point, the nearer goes.
    const lines = drawing([{ id: "lines", d: "M0 0L10 0 M0 1L10 1" }]);
    const made = removeSubpathsEdit(lines, ["lines"], { at: [[5, 0.8]] });
    const after = applyAll(lines, made?.edit.operations ?? []).document;
    assert.equal(dataOf(after, "lines"), "M 0 0 L 10 0");
    // A text without a group becomes a path without one.
    const word = drawing([
      {
        id: "word",
        kind: "text",
        text: "o",
        fontFamily: "Inter",
        fontSize: 10,
        d: `${square(0, 0, 10)} ${square(3, 3, 4)}`,
      } as Partial<DrawObject>,
    ]);
    const filled = fillHolesEdit(word, ["word"]);
    const added = filled?.edit.operations[1] as { object: DrawObject };
    assert.equal("group" in added.object, false);
  });

  it("pick nothing through a transform without an inverse", () => {
    const parts = subpathsOf(
      drawing([{ id: "ring", d: STARS }]).objects.ring as DrawObject,
    ) as NonNullable<ReturnType<typeof subpathsOf>>;
    const flat: Matrix = [0, 0, 0, 0, 0, 0];
    assert.equal(holesToFill(parts, flat, { at: [[10, 10]] }).size, 0);
    assert.equal(partsToRemove(parts, flat, { at: [[10, 10]] }).size, 0);
    // A part of one point only is found near it.
    const dot = subpathsOf(
      drawing([{ id: "dot", d: "M5 5" }]).objects.dot as DrawObject,
    ) as NonNullable<ReturnType<typeof subpathsOf>>;
    assert.deepEqual(
      [...partsToRemove(dot, [1, 0, 0, 1, 0, 0], { at: [[5.5, 5]] })],
      [0],
    );
  });
});

describe("breaking apart every subpath", () => {
  it("makes each hole a path of its own too", () => {
    const document = drawing([{ id: "stars", d: STARS }]);
    assert.equal(breakApartEdit(document, ["stars"])?.ids.length, 2);
    const every = breakApartEdit(document, ["stars"], true);
    assert.equal(every?.ids.length, 4);
  });
});

describe("why no part goes", () => {
  it("measures the closed parts, or only the holes, and says why none is picked", () => {
    const document = drawing([
      { id: "stars", d: STARS },
      { id: "line", d: "M0 30L20 30" },
    ]);
    assert.deepEqual(
      partAreas(document, ["stars", "line", "gone"]),
      [400, 100, 400, 16],
    );
    assert.deepEqual(partAreas(document, ["stars"], true), [100, 16]);
    assert.equal(
      missedParts([], true, {}),
      "Nothing would change: none of these has a hole, a part inside another part; break_apart splits the parts that lie side by side.",
    );
    assert.equal(
      missedParts([100, 16], true, { at: [[30, 30]], below: 2 }),
      "Nothing would change: no hole lies around these points, and no hole is smaller than 2 mm²: the smallest encloses 16 mm².",
    );
    assert.equal(
      missedParts([], false, { at: [[30, 50]] }),
      "Nothing would change: no part lies at these points, around them or within 1 mm of an open line.",
    );
    assert.equal(
      missedParts([], false, { below: 2 }),
      "Nothing would change: none of these has a closed part, which encloses an area.",
    );
    assert.equal(
      missedParts([400, 12.345], false, { below: 2 }),
      "Nothing would change: no closed part is smaller than 2 mm²: the smallest encloses 12.35 mm².",
    );
  });
});

describe("the parts of a path in the context menu", () => {
  it("knows whether a right click is in a hole, or on a part of several", () => {
    const document = drawing([
      { id: "stars", d: STARS },
      { id: "square", d: square(100, 0, 10) },
    ]);
    const ids = ["stars", "square", "gone"];
    assert.equal(pickable(document, ids, [10, 10], true), true);
    assert.equal(pickable(document, ids, [1, 1], true), false);
    assert.equal(pickable(document, ids, [1, 1], false), true);
    // A shape of one part is deleted, not taken apart.
    assert.equal(pickable(document, ids, [105, 5], false), false);
    assert.equal(pickable(document, ids, [30, 30], false), false);
  });

  it("offers to fill the holes, the one clicked, and to remove the part clicked", () => {
    const labels = (state: {
      holes?: boolean;
      holeHere?: boolean;
      partHere?: boolean;
    }) =>
      contextMenu(
        {
          selected: 1,
          canPaste: false,
          gridShown: true,
          snapping: true,
          ...state,
        },
        "de",
      ).map((item) => ("label" in item ? item.label : "—"));
    const text = textOf("de");
    const all = labels({ holes: true, holeHere: true, partHere: true });
    for (const key of [
      "menu.fillHoleHere",
      "menu.fillHoles",
      "menu.removeSubpathHere",
    ] as const) {
      assert.ok(all.includes(text(key)), key);
    }
    assert.deepEqual(
      labels({ partHere: true }).filter((label) =>
        [text("menu.fillHoles"), text("menu.removeSubpathHere")].includes(
          label,
        ),
      ),
      [text("menu.removeSubpathHere")],
    );
    assert.equal(labels({}).includes(text("menu.fillHoles")), false);
  });
});
