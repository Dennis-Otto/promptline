import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import type { Placement } from "../src/shared/document/assembly.ts";
import { FreeGrid } from "../src/shared/document/free-place.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  FORMAT_VERSION,
  type Layer,
  type Matrix,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { buildParts } from "../src/shared/solid/build.ts";
import { markProblems, partFaces } from "../src/shared/solid/mark-check.ts";
import {
  engravedLetters,
  type GuideLettering,
  guideLettering,
  LETTER_LAYER,
  type LetterEdit,
  type LetterPlace,
  letterEdit,
  letterMargin,
  letterMismatches,
  letterSets,
  letterSize,
  placedParts,
} from "../src/shared/solid/part-letters.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";
import { helpsToBuild, wallMarks } from "../src/shared/solid/upright.ts";

/** The thickness of the plywood, in mm. */
const T = 3;

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

function moved(x: number, y: number): Matrix {
  return [1, 0, 0, 1, x, y];
}

/** A rectangle, its top left corner at x, y unless a transform places it. */
function rect(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  name = id,
  transform: Matrix = moved(x, y),
): DrawObject {
  return {
    id,
    name,
    kind: "rect",
    width: w,
    height: h,
    cornerRadius: 0,
    transform,
    style: STYLE,
    process: null,
  };
}

/** A text of capitals whose outline is a rectangle, its top left corner at x, y. */
function capitals(
  id: string,
  text: string,
  x: number,
  y: number,
  name = id,
): Extract<DrawObject, { kind: "text" }> {
  return {
    id,
    name,
    kind: "text",
    text,
    fontFamily: "Hershey Sans",
    fontSize: 3,
    d: "M0 0H2V3H0Z",
    transform: moved(x, y),
    style: STYLE,
    process: null,
  };
}

/** A part of a scene: its outline on the plates, and where it lies in the world. */
interface Part {
  readonly object: DrawObject;
  readonly placement: Placement;
}

function layer(
  id: string,
  process: Layer["process"],
  objects: readonly DrawObject[],
  name = id,
): Layer {
  return {
    id,
    name,
    visible: true,
    locked: false,
    process,
    objects: objects.map((object) => object.id),
  };
}

/**
 * A document of parts to cut, placed in the order given, holes to cut and marks to
 * engrave, on two plates.
 */
function scene(
  parts: Readonly<Record<string, Part>>,
  {
    holes = [],
    marks = [],
    more = {},
  }: {
    holes?: readonly DrawObject[];
    marks?: readonly DrawObject[];
    more?: Partial<Document>;
  } = {},
): Document {
  const outlines = Object.values(parts).map((part) => part.object);
  return {
    version: FORMAT_VERSION,
    units: "mm",
    artboard: { width: 400, height: 300 },
    plates: 2,
    layers: [
      layer("cut", "cut", [...outlines, ...holes], "Cut"),
      layer("engrave", "engrave-vector", marks, "Engrave"),
    ],
    objects: Object.fromEntries(
      [...outlines, ...holes, ...marks].map((object) => [object.id, object]),
    ),
    assembly: {
      parts: Object.fromEntries(
        Object.entries(parts).map(([id, part]) => [id, part.placement]),
      ),
      thickness: T,
    },
    ...more,
  };
}

/**
 * A closed box of 100 × 60 × 40 mm, its laser sides facing into it, with a knob glued
 * onto its lid: bottom and lid, front and back, left and right are copies.
 */
const INSIDE: Readonly<Record<string, Part>> = {
  bottom: {
    object: rect("bottom", 0, 0, 100, 60, "Bottom"),
    placement: { at: [0, 60, 3], facing: "up", turn: 0 },
  },
  lid: {
    object: rect("lid", 0, 70, 100, 60, "Lid"),
    placement: { at: [0, 0, 37], facing: "down", turn: 0 },
  },
  front: {
    object: rect("front", 110, 0, 100, 34, "Wall 1"),
    placement: { at: [100, 3, 37], facing: "back", turn: 0 },
  },
  back: {
    object: rect("back", 110, 40, 100, 34, "Wall 2"),
    placement: { at: [0, 57, 37], facing: "front", turn: 0 },
  },
  left: {
    object: rect("left", 220, 0, 54, 34, "Left"),
    placement: { at: [3, 3, 37], facing: "right", turn: 0 },
  },
  right: {
    object: rect("right", 220, 40, 54, 34, "Right"),
    placement: { at: [97, 57, 37], facing: "left", turn: 0 },
  },
  knob: {
    object: rect("knob", 220, 80, 20, 20, "Knob"),
    placement: { at: [40, 40, 43], facing: "up", turn: 0 },
  },
};

/** The same box, its laser sides facing out, the knob on the lid. */
const OUTSIDE: Readonly<Record<string, Part>> = {
  bottom: {
    ...(INSIDE.bottom as Part),
    placement: { at: [0, 0, 0], facing: "down", turn: 0 },
  },
  lid: {
    ...(INSIDE.lid as Part),
    placement: { at: [0, 60, 40], facing: "up", turn: 0 },
  },
  front: {
    ...(INSIDE.front as Part),
    placement: { at: [0, 0, 37], facing: "front", turn: 0 },
  },
  back: {
    ...(INSIDE.back as Part),
    placement: { at: [100, 60, 37], facing: "back", turn: 0 },
  },
  left: {
    ...(INSIDE.left as Part),
    placement: { at: [0, 57, 37], facing: "left", turn: 0 },
  },
  right: {
    ...(INSIDE.right as Part),
    placement: { at: [100, 3, 37], facing: "right", turn: 0 },
  },
  // Off the middle of the lid, towards its right back corner.
  knob: {
    ...(INSIDE.knob as Part),
    placement: { at: [70, 50, 43], facing: "up", turn: 0 },
  },
};

/** A tag of 6 × 6 mm and a pin of 3 × 3 mm, lying alone beside the box. */
const SMALL: Readonly<Record<string, Part>> = {
  tag: {
    object: rect("tag", 300, 0, 6, 6, "Tag"),
    placement: { at: [200, 6, 3], facing: "up", turn: 0 },
  },
  pin: {
    object: rect("pin", 300, 20, 3, 3, "Pin"),
    placement: { at: [220, 3, 3], facing: "up", turn: 0 },
  },
};

/**
 * A tag of 20 × 20 mm lying alone, its laser side full of a mark, its back on the second
 * plate; and a mark without a box, which takes no room.
 */
function tagScene(): Document {
  return scene(
    {
      tag: {
        object: rect("tag", 300, 0, 20, 20, "Tag"),
        placement: {
          at: [200, 20, 3],
          facing: "up",
          turn: 0,
          back: { plate: 1, at: [10, 10], flip: "upside-down" },
        },
      },
    },
    {
      marks: [
        rect("full", 301, 1, 18, 18, "Full"),
        { ...capitals("empty", "E", 305, 5), d: "" },
      ],
    },
  );
}

/** The document without its assembly, its parts lying flat. */
function unplaced(document: Document): Document {
  const { assembly: _, ...rest } = document;
  return rest;
}

/** The document with the operations of a step done. */
function done(document: Document, edit: Pick<LetterEdit, "operations">) {
  return applyAll(document, edit.operations).document;
}

/** Where each part's letter went, by the id of the part. */
function placesOf(edit: LetterEdit): Map<string, LetterPlace> {
  return new Map(edit.places.map((place) => [place.part.id, place]));
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  margin = 0,
): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  );
}

describe("the letters of the parts", () => {
  it("follow the order of place_parts, copies of one outline under one letter, however turned", () => {
    const parts: Record<string, Part> = {
      square: {
        object: rect("square", 0, 0, 40, 40, "Square"),
        placement: { at: [0, 0, 0], facing: "down", turn: 0 },
      },
      one: {
        object: rect("one", 50, 0, 50, 30, "Side 1"),
        placement: { at: [0, 40, 0], facing: "front", turn: 0 },
      },
      // The same outline, standing on the plate and turned by a quarter.
      two: {
        object: rect("two", 110, 0, 30, 50, "Side 2"),
        placement: { at: [0, 80, 0], facing: "front", turn: 0 },
      },
      three: {
        object: rect("three", 0, 0, 50, 30, "Side 3", [0, 1, -1, 0, 180, 0]),
        placement: { at: [0, 120, 0], facing: "front", turn: 0 },
      },
      other: {
        object: rect("other", 200, 0, 50, 31, "Side 4"),
        placement: { at: [0, 160, 0], facing: "front", turn: 0 },
      },
      // Two plates with two holes each, and one without a name.
      holed: {
        object: rect("holed", 260, 0, 40, 20, "Plate"),
        placement: { at: [0, 200, 0], facing: "front", turn: 0 },
      },
      again: {
        object: rect("again", 260, 30, 40, 20, "Plate"),
        placement: { at: [0, 240, 0], facing: "front", turn: 0 },
      },
      blank: {
        object: rect("blank", 310, 0, 10, 70, " "),
        placement: { at: [0, 280, 0], facing: "front", turn: 0 },
      },
    };
    const holes = [0, 30].flatMap((y) => [
      rect(`round${y}`, 265, y + 5, 5, 5),
      rect(`long${y}`, 285, y + 5, 5, 10),
    ]);
    const document = scene(parts, { holes });
    const sets = letterSets(document);
    assert.deepEqual(
      sets.map((set) => [set.letter, set.name, set.parts.map((p) => p.id)]),
      [
        ["A", "Square", ["square"]],
        ["B", "Side", ["one", "two", "three"]],
        ["C", "Side 4", ["other"]],
        ["D", "Plate", ["holed", "again"]],
        ["E", "blank", ["blank"]],
      ],
    );
    // Copies of other names keep the name of the first; a placement of no part counts not.
    const renamed = scene(
      {
        ...parts,
        two: {
          ...(parts.two as Part),
          object: rect("two", 110, 0, 30, 50, "Brace"),
        },
      },
      {
        more: {
          assembly: {
            parts: {
              gone: { at: [0, 0, 0], facing: "up", turn: 0 },
              ...Object.fromEntries(
                Object.entries(parts).map(([id, part]) => [id, part.placement]),
              ),
            },
          },
        },
      },
    );
    assert.deepEqual(
      letterSets(renamed).map((set) => set.name),
      ["Square", "Side 1", "Side 4", "Plate", "blank"],
    );
    assert.deepEqual(
      placedParts(renamed).map((part) => part.id),
      ["square", "one", "two", "three", "other", "holed", "again", "blank"],
    );
    assert.deepEqual(placedParts(unplaced(document)), []);
  });

  it("follow the parts of a guide where it gives them, each placed part once", () => {
    const document = scene(INSIDE);
    const sets = letterSets(
      { ...document, groups: { empty: { id: "empty", name: "Empty" } } },
      [
        { name: "Walls", ids: ["front", "back"] },
        { name: "Nothing", ids: ["empty"] },
        { name: "Bottom and lid", ids: ["bottom", "lid", "front"] },
      ],
    );
    assert.deepEqual(
      sets.map((set) => [set.letter, set.name, set.parts.map((p) => p.id)]),
      [
        ["A", "Walls", ["front", "back"]],
        ["B", "Bottom and lid", ["bottom", "lid"]],
      ],
    );
    // Copies that it counts but doesn't name take the letter of the part named.
    const counted = letterSets(document, [
      { name: "Lid", ids: ["lid"], count: 2 },
      { name: "Knob", ids: ["knob"], count: 3 },
      { name: "Wall", ids: ["front"] },
      { name: "Sides", ids: ["left"], count: 2 },
    ]);
    assert.deepEqual(
      counted.map((set) => [set.letter, set.parts.map((p) => p.id)]),
      [
        ["A", ["lid", "bottom"]],
        ["B", ["knob"]],
        ["C", ["front"]],
        ["D", ["left", "right"]],
      ],
    );
  });

  it("are as large as the part takes them, and keep a margin by the material", () => {
    const [bottom, front, knob] = ["bottom", "front", "knob"].map<SolidPart>(
      (id) =>
        solidParts(scene(INSIDE)).find((part) => part.id === id) as SolidPart,
    );
    assert.deepEqual(
      [bottom, front, knob].map((part) => letterSize(part as SolidPart)),
      [4, 3, 2.5],
    );
    assert.deepEqual([1, 2, 6].map(letterMargin), [1.5, 2, 3]);
  });
});

describe("where a letter goes", () => {
  it("faces into the closed box, upright on its walls, read from the front on its bottom and lid", () => {
    const document = scene(INSIDE);
    const edit = letterEdit(document, T);
    const places = placesOf(edit);
    assert.deepEqual(
      [...places.values()].map((place) => [place.part.id, place.letter]),
      [
        ["bottom", "A"],
        ["lid", "A"],
        ["front", "B"],
        ["back", "B"],
        ["left", "C"],
        ["right", "C"],
        ["knob", "D"],
      ],
    );
    for (const id of ["bottom", "lid", "front", "back", "left", "right"]) {
      const spot = places.get(id)?.spot;
      assert.equal(spot?.face, "laser", id);
      assert.deepEqual(spot?.hiding, { kind: "inside" }, id);
    }
    // Upright on the walls, whose top lies at the top of their plates, and read
    // from the front on the bottom; the lid lies turned over, so its letter turns.
    assert.deepEqual(
      places.get("front")?.spot?.transform.slice(0, 4),
      [1, 0, 0, 1],
    );
    assert.deepEqual(
      places.get("bottom")?.spot?.transform.slice(0, 4),
      [1, 0, 0, 1],
    );
    assert.deepEqual(
      places.get("lid")?.spot?.transform.slice(0, 4),
      [-1, 0, 0, -1],
    );
    assert.equal(places.get("bottom")?.spot?.size, 4);
    assert.equal(places.get("front")?.spot?.size, 3);
    // The knob on the lid shows all round: its letter goes small to a corner, and
    // its back, which the lid hides, isn't drawn by any plate.
    const knob = places.get("knob");
    assert.equal(knob?.spot?.hiding.kind, "shows");
    assert.equal(knob?.spot?.size, 2);
    assert.deepEqual(knob?.hiddenBack, { twoSided: false });
    // Each letter lies on its part, clear of its edge by the margin.
    for (const place of places.values()) {
      const box = place.spot?.box as NonNullable<LetterPlace["spot"]>["box"];
      const outline = place.part.box;
      assert.ok(box.x >= outline.x + 1.5 - 1e-6, place.part.id);
      assert.ok(box.y >= outline.y + 1.5 - 1e-6, place.part.id);
      assert.ok(box.x + box.width <= outline.x + outline.width - 1.5 + 1e-6);
      assert.ok(box.y + box.height <= outline.y + outline.height - 1.5 + 1e-6);
    }
    assert.deepEqual(edit.layer, {
      id: "layer-1",
      name: LETTER_LAYER,
      added: true,
    });
  });

  it("goes under the part glued onto it, else small at an edge, saying where its back hides", () => {
    const document = scene(OUTSIDE);
    const places = placesOf(letterEdit(document, T));
    const lid = places.get("lid")?.spot;
    assert.equal(lid?.hiding.kind, "covered");
    assert.equal(
      lid?.hiding.kind === "covered" ? lid.hiding.by.id : null,
      "knob",
    );
    // Under the knob, whose middle lies at 80, 40 of the world, at 80, 90 of the lid's plate.
    const knob = solidParts(document).find((part) => part.id === "knob");
    assert.ok(knob);
    const middle = [
      (lid?.box.x ?? 0) + (lid?.box.width ?? 0) / 2,
      (lid?.box.y ?? 0) + (lid?.box.height ?? 0) / 2,
    ];
    assert.ok(Math.abs((middle[0] as number) - 80) < 5, String(middle));
    assert.ok(Math.abs((middle[1] as number) - 90) < 5, String(middle));
    for (const id of ["bottom", "front", "left"]) {
      assert.equal(places.get(id)?.spot?.hiding.kind, "shows", id);
      assert.deepEqual(places.get(id)?.hiddenBack, { twoSided: false }, id);
    }
    // A plate of two sides engraves the back in its second job.
    const twoSided = scene(OUTSIDE, {
      more: { plateBacks: [{ plate: 1, flip: "sideways", align: "jig" }] },
    });
    assert.deepEqual(
      placesOf(letterEdit(twoSided, T, { parts: ["bottom"] })).get("bottom")
        ?.hiddenBack,
      { twoSided: true },
    );
  });

  it("goes onto the back that place_parts gave, where the laser side shows", () => {
    const [x, y] = plateCornerOf(scene(OUTSIDE), 1);
    const document = scene(
      {
        ...OUTSIDE,
        bottom: {
          ...(OUTSIDE.bottom as Part),
          placement: {
            ...(OUTSIDE.bottom as Part).placement,
            back: { plate: 1, at: [10, 10], flip: "sideways" },
          },
        },
      },
      {
        holes: [rect("vent", 40, 20, 20, 20, "Vent")],
        marks: [rect("photo", x + 10, y + 10, 100, 60, "Photo")],
      },
    );
    const edit = letterEdit(document, T, { parts: ["bottom"] });
    const bottom = placesOf(edit).get("bottom");
    assert.equal(bottom?.spot?.face, "back");
    assert.equal(bottom?.spot?.plate, 1);
    assert.equal(bottom?.spot?.hiding.kind, "inside");
    assert.equal(bottom?.hiddenBack, undefined);
    // Clear of the vent, as the back has it, turned over sideways.
    const box = bottom?.spot?.box as NonNullable<LetterPlace["spot"]>["box"];
    assert.equal(
      overlaps(
        box,
        { x: x + 10 + 40, y: y + 10 + 20, width: 20, height: 20 },
        3 - 1e-6,
      ),
      false,
    );
    // The letter on the back is the part's, as the guide finds it.
    const lettered = done(document, edit);
    assert.deepEqual(
      engravedLetters(
        lettered,
        buildParts(solidParts(lettered), lettered.assembly, T),
      ).get("bottom")?.letters,
      ["A"],
    );
  });

  it("keeps clear of holes and of other marks, by the margin", () => {
    const hole = rect("hole", 35, 15, 30, 30, "Hole");
    const logo = rect("logo", 66, 5, 30, 50, "Logo");
    const document = scene(INSIDE, { holes: [hole], marks: [logo] });
    const spot = placesOf(letterEdit(document, T, { parts: ["bottom"] })).get(
      "bottom",
    )?.spot;
    assert.ok(spot);
    assert.equal(spot.hiding.kind, "inside");
    for (const other of [
      { x: 35, y: 15, width: 30, height: 30 },
      { x: 66, y: 5, width: 30, height: 50 },
    ]) {
      assert.equal(overlaps(spot.box, other, 3 - 1e-6), false);
    }
  });

  it("shrinks where the part has no room, and goes nowhere where it has none at all", () => {
    const document = scene({ ...INSIDE, ...SMALL });
    const places = placesOf(letterEdit(document, T, { parts: ["tag", "pin"] }));
    assert.equal(places.get("tag")?.spot?.size, 1.5);
    assert.equal(places.get("tag")?.spot?.hiding.kind, "shows");
    assert.equal(places.get("tag")?.hiddenBack, undefined);
    assert.equal(places.get("pin")?.spot, null);
    // A size and a margin given, the smallest margin below the least.
    const given = placesOf(
      letterEdit(document, T, {
        parts: ["bottom", "tag"],
        size: 6,
        margin: 0.5,
      }),
    );
    assert.equal(given.get("bottom")?.spot?.size, 6);
    assert.equal(given.get("tag")?.spot?.size, 2);
  });

  it("shows on the back where the laser side has no room for it", () => {
    const tag = placesOf(letterEdit(tagScene(), T, { parts: ["tag"] })).get(
      "tag",
    );
    assert.equal(tag?.spot?.face, "back");
    assert.equal(tag?.spot?.plate, 1);
    assert.equal(tag?.spot?.hiding.kind, "shows");
  });
});

describe("the step of label_parts", () => {
  it("adds the letters to a layer of their own, named once each, and takes them away again", () => {
    const named = scene(INSIDE, {
      marks: [capitals("old", "Z", 400, 400, "Part letter A")],
      more: { groups: { g: { id: "g", name: "Part letter B" } } },
    });
    const edit = letterEdit(named, T);
    const added = edit.operations.filter((each) => each.type === "add-object");
    assert.equal(added.length, 7);
    assert.equal(edit.operations[0]?.type, "add-layer");
    const document = done(named, edit);
    const letters = document.layers.find((each) => each.name === LETTER_LAYER);
    assert.equal(letters?.process, "score");
    const objects = (letters?.objects ?? []).map(
      (id) => document.objects[id] as DrawObject & { kind: "text" },
    );
    assert.deepEqual(
      objects.map((object) => [object.id, object.name, object.text]),
      [
        ["letter-1", "Part letter A (2)", "A"],
        ["letter-2", "Part letter A (3)", "A"],
        ["letter-3", "Part letter B (2)", "B"],
        ["letter-4", "Part letter B (3)", "B"],
        ["letter-5", "Part letter C", "C"],
        ["letter-6", "Part letter C (2)", "C"],
        ["letter-7", "Part letter D", "D"],
      ],
    );
    assert.equal(objects[0]?.fontFamily, "Hershey Sans");
    assert.equal(objects[0]?.style.strokeWidth, 0.2);
    // Each is a letter that the check of a build leaves alone.
    assert.ok(objects.every((object) => helpsToBuild(document, object)));
    // Lettered again: the old letters go, and the new ones take their place.
    const again = letterEdit(document, T, { parts: ["front"] });
    assert.equal(again.removed, 1);
    assert.deepEqual(again.layer, {
      id: letters?.id,
      name: LETTER_LAYER,
      added: false,
    });
    const twice = done(document, again);
    assert.equal(
      twice.layers.find((each) => each.name === LETTER_LAYER)?.objects.length,
      7,
    );
    assert.equal(twice.objects["letter-3"], undefined);
    // Taken away: those of some parts, or all of them.
    const some = letterEdit(twice, T, {
      parts: ["front", "back"],
      remove: true,
    });
    assert.equal(some.removed, 2);
    assert.deepEqual(some.layer, null);
    // All of them: a text named so, which lies on no part, as well.
    const all = letterEdit(twice, T, { remove: true });
    assert.equal(all.removed, 8);
    const none = done(twice, all);
    assert.throws(
      () => letterEdit(none, T, { remove: true }),
      /No part has a letter of label_parts to take away/,
    );
    assert.throws(
      () => letterEdit(none, T, { parts: ["front"], remove: true }),
      /None of these parts has a letter of label_parts to take away/,
    );
  });

  it("puts the letters on the layer named, by its id or its name, or a new one of that name", () => {
    const document = scene(INSIDE);
    assert.equal(
      letterEdit(document, T, { layer: "engrave", parts: ["bottom"] }).layer
        ?.id,
      "engrave",
    );
    assert.deepEqual(
      letterEdit(document, T, { layer: "Engrave", parts: ["bottom"] }).layer,
      { id: "engrave", name: "Engrave", added: false },
    );
    assert.deepEqual(
      letterEdit(document, T, { layer: "ENGRAVE", parts: ["bottom"] }).layer,
      { id: "engrave", name: "Engrave", added: false },
    );
    const own = letterEdit(document, T, { layer: "Marks", parts: ["bottom"] });
    assert.deepEqual(own.layer, { id: "layer-1", name: "Marks", added: true });
    // A letter on the engraving layer is known by its name.
    const engraved = done(
      document,
      letterEdit(document, T, { layer: "engrave", parts: ["bottom"] }),
    );
    assert.deepEqual(
      engravedLetters(
        engraved,
        buildParts(solidParts(engraved), engraved.assembly, T),
      ).get("bottom")?.letters,
      ["A"],
    );
  });

  it("refuses a layer that would cut the letters through the parts, or leave them out", () => {
    const document = scene(INSIDE);
    const on = (patch: Partial<Layer>) =>
      letterEdit(
        {
          ...document,
          layers: document.layers.map((each) =>
            each.id === "engrave" ? { ...each, ...patch } : each,
          ),
        },
        T,
        { layer: "Engrave" },
      );
    assert.throws(
      () => letterEdit(document, T, { layer: "Cut" }),
      /The layer Cut cuts: the laser would cut the letters through the parts\./,
    );
    assert.throws(
      () => on({ process: "none" }),
      /Nothing on the layer Engrave is made/,
    );
    assert.throws(() => on({ visible: false }), /Engrave is hidden.*: show it/);
    assert.throws(() => on({ locked: true }), /Engrave is locked: unlock it/);
    // Letters go from any layer.
    assert.throws(
      () => letterEdit(document, T, { layer: "Cut", remove: true }),
      /No part has a letter/,
    );
  });

  it("leaves the letter of a part in the hole of another to that part, such as a door in its wall", () => {
    // The door lies in the opening that the laser cut it out of.
    const { bottom, ...others } = INSIDE;
    const door = rect("door", 32, 17, 26, 26, "Door");
    const placement = bottom?.placement as Placement;
    const document = scene(
      {
        bottom: bottom as Part,
        ...others,
        door: { object: door, placement: { ...placement, at: [32, 17, 40] } },
      },
      {
        holes: [rect("opening", 30, 15, 30, 30, "Opening")],
        marks: [
          capitals("own", "A", 10, 10, "Part letter A"),
          capitals("doors", "F", 40, 25, "Part letter F"),
        ],
      },
    );
    const chosen = buildParts(solidParts(document), document.assembly, T);
    const engraved = engravedLetters(document, chosen);
    assert.deepEqual(engraved.get("bottom")?.letters, ["A"]);
    assert.deepEqual(engraved.get("door")?.letters, ["F"]);
    // So the bottom lettered again takes its own letter away alone.
    const again = letterEdit(document, T, { parts: ["bottom"] });
    assert.deepEqual(
      again.operations.flatMap((operation) =>
        operation.type === "remove-object" ? [operation.id] : [],
      ),
      ["own"],
    );
  });

  it("knows a letter by its layer of letters, not every text of capitals", () => {
    const document = scene(INSIDE);
    const lettered = {
      ...document,
      layers: [
        ...document.layers,
        layer("letters", "score", [capitals("x", "B", 50, 30)], "part letters"),
        layer("names", "engrave-vector", [
          capitals("label", "C", 60, 30),
          capitals("word", "ab", 70, 30, "Part letter ab"),
          rect("mark", 80, 30, 3, 3, "Part letter E"),
        ]),
      ],
      objects: {
        ...document.objects,
        x: capitals("x", "B", 50, 30),
        label: capitals("label", "C", 60, 30),
        word: capitals("word", "ab", 70, 30, "Part letter ab"),
        mark: rect("mark", 80, 30, 3, 3, "Part letter E"),
      },
    };
    const engraved = engravedLetters(
      lettered,
      buildParts(solidParts(lettered), lettered.assembly, T),
    );
    assert.deepEqual([...engraved.keys()], ["bottom"]);
    assert.deepEqual(engraved.get("bottom")?.letters, ["B"]);
    assert.deepEqual(
      engravedLetters(
        document,
        buildParts(solidParts(document), document.assembly, T),
      ),
      new Map(),
    );
  });

  it("refuses a design without placed parts, and parts that aren't placed", () => {
    const document = scene(INSIDE);
    assert.throws(
      () => letterEdit(unplaced(document), T),
      (error) =>
        error instanceof DocumentError &&
        /No part is placed yet/.test(error.message),
    );
    assert.throws(
      () => letterEdit(document, T, { parts: ["bottom", "nope", "nope"] }),
      /No placed part has the id nope: list_parts/,
    );
  });

  it("letters the parts of a guide by its letters, and names the parts it leaves out", () => {
    const document = scene(INSIDE);
    const edit = letterEdit(document, T, {
      guide: [
        { name: "Knob", ids: ["knob"] },
        { name: "Walls", ids: ["front", "back"] },
      ],
    });
    assert.deepEqual(
      edit.places.map((place) => [place.part.id, place.letter]),
      [
        ["front", "B"],
        ["back", "B"],
        ["knob", "A"],
      ],
    );
    assert.deepEqual(
      edit.unlettered.map((part) => part.id),
      ["bottom", "lid", "left", "right"],
    );
    // None to letter: no layer.
    const nothing = letterEdit(document, T, {
      guide: [{ name: "Knob", ids: ["knob"] }],
      parts: ["front"],
    });
    assert.deepEqual(nothing.operations, []);
    assert.equal(nothing.layer, null);
  });
});

describe("the letters in the assembly guide", () => {
  it("are those of the parts, which the guide takes, and mismatches are named", () => {
    const document = scene(INSIDE);
    assert.deepEqual(guideLettering(document, T), {
      lettered: false,
      parts: undefined,
      mismatches: [],
    });
    assert.deepEqual(guideLettering(unplaced(document), T).lettered, false);
    const lettered = done(document, letterEdit(document, T));
    const guide: GuideLettering = guideLettering(lettered, T);
    assert.equal(guide.lettered, true);
    assert.deepEqual(guide.parts, [
      { name: "Bottom", ids: ["bottom"], count: 2 },
      { name: "Wall", ids: ["front"], count: 2 },
      { name: "Left", ids: ["left"], count: 2 },
      { name: "Knob", ids: ["knob"], count: 1 },
    ]);
    assert.deepEqual(guide.mismatches, []);
    // Lettered by a guide of another order, the guide takes the letters of the parts.
    const byGuide = done(
      document,
      letterEdit(document, T, {
        guide: [
          { name: "Knob", ids: ["knob"] },
          { name: "Sides", ids: ["left", "right"] },
          { name: "Walls", ids: ["front", "back"] },
          { name: "Bottom", ids: ["bottom", "lid"] },
        ],
      }),
    );
    assert.deepEqual(
      guideLettering(byGuide, T).parts?.map((part) => part.ids),
      [["knob"], ["left"], ["front"], ["bottom"]],
    );
    // Parts asked in another order than their letters.
    const asked = guideLettering(lettered, T, [
      { name: "Knob", ids: ["knob"] },
      { name: "Bottom", ids: ["bottom", "lid"] },
    ]);
    assert.deepEqual(
      asked.mismatches.map((each) => [each.part.id, each.engraved, each.guide]),
      [
        ["bottom", "A", "B"],
        ["lid", "A", "B"],
        ["front", "B", null],
        ["back", "B", null],
        ["left", "C", null],
        ["right", "C", null],
        ["knob", "D", "A"],
      ],
    );
  });

  it("take the order of place_parts where the letters leave a gap or a part has two", () => {
    const document = scene(INSIDE);
    // Only the walls lettered, by a guide: the others carry none.
    const walls = done(
      document,
      letterEdit(document, T, {
        guide: [{ name: "Walls", ids: ["front", "back"] }],
      }),
    );
    assert.deepEqual(
      guideLettering(walls, T).mismatches.map((each) => [
        each.part.id,
        each.engraved,
        each.guide,
      ]),
      [
        ["front", "A", "B"],
        ["back", "A", "B"],
      ],
    );
    // Every part lettered, but B left out.
    const gap = done(
      document,
      letterEdit(document, T, {
        guide: [
          { name: "Bottom", ids: ["bottom", "lid"] },
          { name: "Nothing", ids: ["knob"] },
          { name: "Rest", ids: ["front", "back", "left", "right"] },
        ],
        parts: ["bottom", "lid", "front", "back", "left", "right"],
      }),
    );
    assert.ok(guideLettering(gap, T).mismatches.length > 0);
    // Every part lettered, by guides that leave B out.
    const first = done(
      document,
      letterEdit(document, T, {
        guide: [
          { name: "Bottom", ids: ["bottom", "lid"] },
          { name: "Walls", ids: ["front", "back"] },
          { name: "Rest", ids: ["left", "right", "knob"] },
        ],
      }),
    );
    const skipped = done(
      first,
      letterEdit(first, T, {
        guide: [
          { name: "One", ids: ["knob"] },
          { name: "Two", ids: ["left"] },
          { name: "Three", ids: ["right"] },
          { name: "Walls", ids: ["front", "back"] },
        ],
        parts: ["front", "back"],
      }),
    );
    assert.deepEqual(
      [
        ...engravedLetters(
          skipped,
          buildParts(solidParts(skipped), skipped.assembly, T),
        ).values(),
      ].map((each) => each.letters[0]),
      ["A", "A", "D", "D", "C", "C", "C"],
    );
    assert.deepEqual(
      guideLettering(skipped, T).parts?.map((part) => part.name),
      ["Bottom", "Wall", "Left", "Knob"],
    );
    // Lettered by a guide that gives parts of two shapes one letter, it shows each shape once.
    assert.deepEqual(guideLettering(first, T).parts, [
      { name: "Bottom", ids: ["bottom"], count: 2 },
      { name: "Wall", ids: ["front"], count: 2 },
      { name: "Left", ids: ["left", "knob"], count: 3 },
    ]);
    // A part with two letters.
    const two = done(done(document, letterEdit(document, T)), {
      operations: letterEdit(document, T, {
        parts: ["knob"],
        layer: "Engrave",
      }).operations.map((each) =>
        each.type === "add-object"
          ? {
              ...each,
              object: {
                ...each.object,
                id: "extra",
                name: "Part letter extra",
                text: "Q",
              } as DrawObject,
            }
          : each,
      ),
    });
    const mismatched = guideLettering(two, T).mismatches;
    assert.deepEqual(
      mismatched.map((each) => [each.part.id, each.engraved, each.guide]),
      [["knob", "Q, D", "D"]],
    );
    assert.deepEqual(
      letterMismatches(new Map(), letterSets(document), placedParts(document)),
      [],
    );
  });
});

describe("the checks of the lettered piece", () => {
  it("leave the letters alone in the check of the marks", () => {
    for (const parts of [INSIDE, OUTSIDE]) {
      const document = scene(parts);
      const lettered = done(document, letterEdit(document, T));
      const chosen = (each: Document) =>
        buildParts(solidParts(each), each.assembly, T);
      assert.deepEqual(
        markProblems(lettered, chosen(lettered), T),
        markProblems(document, chosen(document), T),
      );
    }
  });

  it("take no letter for a mark of a wall that should stand upright", () => {
    const document = scene(OUTSIDE);
    const lettered = done(
      document,
      letterEdit(document, T, { parts: ["front"] }),
    );
    // The letter turned by a quarter, as an agent might have it.
    const id = lettered.layers.at(-1)?.objects[0] as string;
    const letter = lettered.objects[id] as DrawObject;
    const turned = {
      ...lettered,
      objects: {
        ...lettered.objects,
        [id]: {
          ...letter,
          name: "Mark",
          transform: [0, 1, -1, 0, letter.transform[4], letter.transform[5]],
        } as DrawObject,
      },
    };
    const front = buildParts(solidParts(turned), turned.assembly, T).find(
      (each) => each.part.id === "front",
    );
    assert.ok(front);
    assert.deepEqual(wallMarks(turned, front), []);
  });

  it("see through the part where no plate draws its back", () => {
    const document = scene(INSIDE);
    const chosen = buildParts(solidParts(document), document.assembly, T);
    const bottom = chosen.find((each) => each.part.id === "bottom");
    assert.ok(bottom);
    const [front, back] = partFaces(document, bottom, T);
    assert.equal(back.drawn, false);
    const point = front.world([50, 30]);
    const seen = [front.onPlate(point), back.onPlate(point)];
    assert.deepEqual(
      seen.map(({ at, depth }) => [...at, Math.abs(depth)]),
      [
        [50, 30, 0],
        [50, 30, T],
      ],
    );
  });
});

describe("a free place nearest a point", () => {
  it("is the block of cells there that is free, or the nearest, else none", () => {
    const grid = new FreeGrid({ x: 0, y: 0, width: 10, height: 10 }, 10);
    assert.deepEqual(grid.placeNear(2, 2, 0, [5, 5]), {
      x: 4,
      y: 4,
      width: 2,
      height: 2,
    });
    for (let x = 0; x < 10; x += 1) {
      for (let y = 0; y < 10; y += 1) {
        if (x >= 3 && x < 7 && y >= 3 && y < 7) {
          grid.mark(x + 0.5, y + 0.5);
        }
      }
    }
    // Of the blocks as near, the first row by row.
    assert.deepEqual(grid.placeNear(2, 2, 0, [5, 5]), {
      x: 4,
      y: 1,
      width: 2,
      height: 2,
    });
    assert.equal(grid.placeNear(20, 2, 0, [5, 5]), null);
    assert.equal(grid.placeNear(9, 9, 0, [5, 5]), null);
  });
});

describe("the chat tool label_parts", () => {
  const tool = TOOLS.find((each) => each.name === "label_parts");
  const guideTool = TOOLS.find((each) => each.name === "make_assembly_guide");
  const space = (
    document: Document,
    guides: readonly { file: string; name: string }[] = [],
  ) => {
    const pages: string[] = [];
    const workspace: Workspace = {
      history: new History(document),
      client: "Claude Code",
      changed: () => {},
      offerGuide: async (html, name) => {
        pages.push(html);
        return `/chat/guides/${name}`;
      },
      guides: { list: () => guides, read: () => null },
    };
    return { workspace, pages };
  };

  it("finds the places in the thread of the work, and leaves a design alone that changed meanwhile", async () => {
    assert.ok(tool);
    const { workspace } = space(scene({ ...OUTSIDE, ...SMALL }));
    const asked: string[] = [];
    // The user turns the material while the thread looks for the places.
    const busy: Workspace = {
      ...workspace,
      work: {
        run: async (job, input) => {
          asked.push(job);
          workspace.history.commit({
            label: "Material",
            author: { kind: "user" },
            operations: [{ type: "set-material", material: null }],
          });
          return inlineWork.run(job, input);
        },
      },
    };
    await assert.rejects(
      async () => tool.run(busy, {} as never),
      /The design changed while the places of the letters were found, so nothing changed/,
    );
    assert.deepEqual(asked, ["letters"]);
    assert.equal(workspace.history.steps.length, 1);
  });

  it("scores the letters in one step, which undo takes back, and says where each went", async () => {
    assert.ok(tool);
    assert.equal(tool.readOnly, false);
    const { workspace } = space(scene({ ...OUTSIDE, ...SMALL }), [
      { file: "/chat/guides/Box.pdf", name: "Box" },
    ]);
    const before = workspace.history.document;
    const made = (await tool.run(workspace, {})) as Record<string, unknown>;
    assert.equal(workspace.history.steps.length, 1);
    assert.equal(
      workspace.history.steps[0]?.label,
      "Score the letters of 8 parts",
    );
    assert.deepEqual(made.layer, {
      id: "layer-1",
      name: LETTER_LAYER,
      added: true,
    });
    const letters = made.letters as Record<string, unknown>[];
    assert.deepEqual(letters[1], {
      id: "lid",
      name: "Lid",
      letter: "A",
      face: "laser side",
      plate: 1,
      size: 4,
      box: letters[1]?.box,
      hides: "under Knob (knob)",
    });
    assert.equal(letters.length, 8);
    const shows = made.shows as string[];
    assert.match(
      shows[0] ?? "",
      /^Bottom \(bottom\) has no face that the assembled piece hides with room for its letter, so A is 2 mm high at an edge of its laser side, where it shows least\. Its back looks into the piece, but the laser reaches it only in a second job: set_plate_back makes plate 1 one of two sides/,
    );
    assert.ok(shows.some((each) => /^Tag \(tag\).*least\.$/.test(each)));
    assert.deepEqual(made.noRoom, ["Pin (pin)"]);
    assert.match(String(made.guide), /make it anew with make_assembly_guide/);
    workspace.history.undo();
    assert.deepEqual(workspace.history.document, before);
  });

  it("says where a letter faces in, and what a plate of two sides takes", async () => {
    assert.ok(tool);
    const { workspace } = space(
      scene(
        { ...INSIDE },
        {
          more: { plateBacks: [{ plate: 1, flip: "sideways", align: "jig" }] },
        },
      ),
    );
    const made = (await tool.run(workspace, { parts: ["front", "knob"] })) as {
      letters: { hides: string }[];
      shows: string[];
      guide?: string;
    };
    assert.deepEqual(
      made.letters.map((each) => each.hides),
      ["faces into the piece", "shows"],
    );
    assert.equal(made.guide, undefined);
    assert.match(
      made.shows[0] ?? "",
      /which the job of the back of plate 1 engraves: give the part its back with place_parts/,
    );
    assert.equal(
      workspace.history.steps[0]?.label,
      "Score the letters of 2 parts",
    );
    const again = (await tool.run(workspace, { parts: ["front"] })) as {
      replaced?: number;
    };
    assert.equal(again.replaced, 1);
    assert.equal(
      workspace.history.steps[1]?.label,
      "Score the letters of 1 part",
    );
    assert.deepEqual(
      await tool.run(workspace, { parts: ["front"], remove: true }),
      {
        removed: 1,
      },
    );
    assert.equal(workspace.history.steps[2]?.label, "Take away 1 part letter");
    assert.deepEqual(await tool.run(workspace, { remove: true }), {
      removed: 1,
    });
    assert.equal(workspace.history.steps[3]?.label, "Take away 1 part letter");
  });

  it("says where a letter shows on a back, by the thickness of the material, without guides", async () => {
    assert.ok(tool);
    const document = tagScene();
    const { thickness: _, ...assembly } = document.assembly as NonNullable<
      Document["assembly"]
    >;
    const workspace: Workspace = {
      history: new History({ ...document, assembly }),
      client: "Codex",
      changed: () => {},
    };
    const made = (await tool.run(workspace, {})) as {
      letters: { face: string; plate: number }[];
      shows: string[];
      guide?: string;
    };
    assert.deepEqual(
      made.letters.map(({ face, plate }) => [face, plate]),
      [["back", 2]],
    );
    assert.match(
      made.shows[0] ?? "",
      /^Tag \(tag\) has no face .* at an edge of its back, where it shows least\.$/,
    );
    assert.equal(made.guide, undefined);
  });

  it("names the parts that a guide leaves out, and refuses where none takes a letter", async () => {
    assert.ok(tool);
    const { workspace } = space(scene({ ...INSIDE, ...SMALL }));
    const made = (await tool.run(workspace, {
      guide: [{ name: "Walls", ids: ["front", "back"] }],
      parts: ["front", "back", "left"],
    })) as { unlettered: string[] };
    assert.deepEqual(made.unlettered, ["Left (left)"]);
    await assert.rejects(
      async () =>
        tool.run(workspace, {
          guide: [{ name: "Walls", ids: ["front", "back"] }],
          parts: ["left"],
        }),
      /^DocumentError: The parts of guide name none of these placed parts: Left \(left\)\.$/,
    );
    await assert.rejects(
      async () => tool.run(workspace, { parts: ["pin"] }),
      /^DocumentError: These parts have no room for a letter 1\.5 mm high with a margin of 0\.8 mm: Pin \(pin\)\.$/,
    );
  });

  it("gives the guide the letters of the parts, which its list of the parts names", async () => {
    assert.ok(tool && guideTool);
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 60);
    new DataView(png.buffer).setUint32(20, 40);
    const photo = "/chat/5/Schritt.png";
    const attached = attachedFiles(() => png);
    attached.add(photo);
    const { workspace, pages } = space(scene(INSIDE));
    const lettered = { ...workspace, attachment: attached.read };
    // A step that takes every part, as the guide asks each part to be taken.
    const guide = (parts?: unknown, letters = ["A", "B", "C", "D"]) =>
      guideTool.run(lettered, {
        title: "Box",
        language: "en",
        ...(parts ? { parts } : {}),
        steps: [
          { text: "Put it together.", parts: letters, pictures: [photo] },
        ],
      } as never);
    // Without letters, the guide takes each object cut and says nothing of letters.
    assert.deepEqual(await guide(undefined, [..."ABCDEFG"]), {
      file: "/chat/guides/Box.pdf",
      parts: 7,
      steps: 1,
    });
    assert.doesNotMatch(pages[0] ?? "", /class="lettered"/);
    await tool.run(workspace, {});
    assert.deepEqual(await guide(), {
      file: "/chat/guides/Box.pdf",
      parts: 4,
      steps: 1,
    });
    assert.match(
      pages[1] ?? "",
      /<h3 class="sub">Parts<\/h3><p class="lettered">Each part has its letter scored on it, on a face that won&#39;t show once the piece is put together\.<\/p>/,
    );
    assert.match(
      pages[1] ?? "",
      /<span class="letter">A<\/span><span class="count">2×<\/span>/,
    );
    // Parts given in another order than their letters are refused, saying why.
    await assert.rejects(
      async () =>
        guide([
          { name: "Walls", ids: ["front", "back"] },
          { name: "Bottom", ids: ["bottom", "lid"] },
        ]),
      /The letters scored on the parts aren't those of the guide: Bottom \(bottom\) carries A, the guide gives it B; .*Left \(left\) carries C, which no part of the guide names; .* Give the parts in the order of their letters, or score the guide's letters with label_parts/,
    );
    // Lettered only in part, by a guide of its own, the order of place_parts disagrees.
    await tool.run(workspace, { remove: true });
    await tool.run(workspace, {
      guide: [{ name: "Walls", ids: ["front", "back"] }],
      parts: ["front", "back"],
    });
    await assert.rejects(
      async () => guide(),
      /Wall 1 \(front\) carries A, the guide gives it B; .* Score them anew with label_parts, which takes the letters in the order of place_parts/,
    );
  });
});
