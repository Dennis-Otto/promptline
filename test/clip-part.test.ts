// The part that a picture is cut to (src/shared/document/clip-part.ts): the same part,
// outline, holes, box and objects as solidParts gives for every id and name, found
// from its own plate and the outlines round it, so that its cost doesn't grow with the
// drawing, as solidParts' point inside every part of a plate of traced outlines did.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  type ClipShape,
  clipEdit,
  partShape,
  placeOnPart,
} from "../src/shared/document/clip.ts";
import {
  clipPartReads,
  closedOutlines,
  cutPart,
} from "../src/shared/document/clip-part.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  type Matrix,
  type Picture,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import {
  benchDocument,
  benchPictures,
  partPath,
  pictureLooks,
  randomOf,
} from "./bench/projects.ts";
import {
  circle,
  design,
  layer,
  moved,
  PNG,
  path,
  picture,
  rect,
  text,
} from "./solid-geometry-fixtures.ts";

/** The shape that partShape gave before clip-part.ts: the part of solidParts by its id, else by its one name. */
function solidShape(document: Document, ref: string): ClipShape | null {
  const parts = solidParts(document);
  const part =
    parts.find((each) => each.id === ref) ??
    ((named) => (named.length === 1 ? named[0] : undefined))(
      parts.filter((each) => each.name === ref),
    );
  return part
    ? {
        part: part.id,
        name: part.name,
        loops: [part.outline, ...part.holeLines],
        box: part.box,
        objects: [...new Set(part.sources.map((source) => source.object))],
      }
    : null;
}

/** Every id and name that a call might give: of the parts, of all objects, and some of none. */
function refsOf(document: Document): string[] {
  const parts = solidParts(document);
  const objects = Object.values(document.objects);
  return [
    ...new Set([
      ...parts.flatMap((part) => [part.id, part.name]),
      ...objects.flatMap((object) => [object.id, object.name]),
      "",
      " ",
      ":",
      "nothing",
      "constructor",
      "toString",
    ]),
  ];
}

/** Asserts that partShape gives what solidParts gave for every ref of a document. */
function sameForAll(document: Document): number {
  const refs = refsOf(document);
  for (const ref of refs) {
    assert.deepEqual(partShape(document, ref), solidShape(document, ref), ref);
  }
  return refs.length;
}

/** A document with objects put into its layers as they are, without the checks of an edit. */
function withObjects(
  document: Document,
  into: Record<Id, readonly DrawObject[]>,
): Document {
  return {
    ...document,
    objects: {
      ...document.objects,
      ...Object.fromEntries(
        Object.values(into)
          .flat()
          .map((object) => [object.id, object]),
      ),
    },
    layers: document.layers.map((each) => ({
      ...each,
      objects: [
        ...each.objects,
        ...(into[each.id] ?? []).map((object) => object.id),
      ],
    })),
  };
}

/** A design of every kind of part and of what is none, on two plates. */
function edgeDesign(): Document {
  const plain = design(
    [
      [layer("cut", "cut"), []],
      [layer("score", "score"), []],
      [layer("hidden", "cut", false), []],
      [layer("cut-2", "cut"), []],
    ],
    2,
  );
  const [right, top] = plateCornerOf(plain, 1);
  return withObjects(plain, {
    cut: [
      // Two parts of one path, numbered, and a rectangle named as the first of them.
      path("gear", "M0 0 H20 V20 H0 Z M30 0 H50 V20 H30 Z", { name: "Gear" }),
      rect("gear-1", 60, 0, 10, 10, { name: "Gear 1" }),
      // An outline with a hole, an island in the hole and a hole in the island.
      path(
        "frame",
        "M0 30 H100 V130 H0 Z M10 40 H90 V120 H10 Z M20 50 H80 V110 H20 Z M30 60 H70 V100 H30 Z",
        { name: "Frame" },
      ),
      // A part in the frame's hole, and a hole of the frame of another object.
      circle("pin", 15, 45, 3),
      rect("plug", 2, 32, 5, 5),
      // Two squares across each other, and a square in both.
      rect("cross-a", 120, 0, 30, 30),
      rect("cross-b", 135, 15, 30, 30),
      rect("in-both", 140, 20, 5, 5),
      // Two squares of the same depth across each other, and one in both: the first holds it.
      rect("tie-a", 200, 0, 30, 30),
      rect("tie-b", 190, 10, 30, 30),
      rect("tied", 205, 15, 3, 3),
      // A part closed by its ends, an open line, a line of two points and a lone point.
      path(
        "loose",
        "M0 150 L10 150 L10 160 L0 150 M20 150 L30 150 M40 150 L41 151 Z M50 150 Z M60 170 L70 170 L70 180",
      ),
      // Path data that isn't a path, a text with its letters and one without.
      path("broken", "M0 0 X 5"),
      text("label", "M60 150 H70 V160 H60 Z", { name: "Label" }),
      text("blank", undefined),
      picture("photo", PNG, moved(80, 150)),
      // A helper, a draft of the variant B, a rounded rectangle and a turned ellipse.
      path("guide", "M100 150 H110 V160 H100 Z", { helper: true }),
      rect("draft-b", 120, 150, 10, 10, { variant: "B" }),
      rect("rounded", 140, 150, 20, 10, { cornerRadius: 3 }),
      {
        ...circle("oval", 180, 160, 6),
        radiusY: 3,
        transform: [0.8, 0.6, -0.6, 0.8, 180, 160],
      } as DrawObject,
      // At no place: on no plate; and beyond every number, on the last.
      rect("far", 0, 0, 5, 5, { transform: [1, 0, 0, 1, Number.NaN, 0] }),
      rect("huge", 0, 0, 1e308, 10, { transform: [1, 0, 0, 1, 1e308, 0] }),
      // Two parts of a path whose ids a rectangle on the next layer shares.
      path("twin", "M240 100 H250 V110 H240 Z M260 100 H270 V110 H260 Z"),
      // Two parts on the second plate, whose id a rectangle on the first shares.
      path(
        "other",
        `M${right + 10} ${top + 10} h20 v20 h-20 Z M${right + 40} ${top + 10} h20 v20 h-20 Z`,
        { name: "Other" },
      ),
      // A part named as the stem of another's numbered name, and one named twice.
      rect("box-2", 250, 150, 10, 10, { name: "Box 2" }),
      path("box", "M270 150 h10 v10 h-10 Z M285 150 h10 v10 h-10 Z", {
        name: "Box",
      }),
      rect("same-a", 250, 170, 5, 5, { name: "Same" }),
      rect("same-b", 260, 170, 5, 5, { name: "Same" }),
    ],
    score: [
      rect("scored", 100, 170, 10, 10),
      rect("forced", 115, 170, 10, 10, { process: "cut", name: "Forced" }),
    ],
    hidden: [rect("ghost", 130, 170, 10, 10)],
    "cut-2": [rect("twin:1", 280, 100, 5, 5), rect("other:0", 280, 120, 5, 5)],
  });
}

describe("the part that a picture is cut to", () => {
  it("is the part of solidParts for every id and name of a design of every kind", () => {
    const document = edgeDesign();
    assert.equal(plateOf(document, "other"), 1);
    assert.ok(Number.isNaN(plateOf(document, "far")));
    // The rectangle on the later layer loses its id to the path's part before it.
    assert.deepEqual(partShape(document, "twin:1")?.objects, ["twin"]);
    // The rectangle on the first plate keeps it from the part on the second.
    assert.deepEqual(partShape(document, "other:0")?.objects, ["other:0"]);
    assert.equal(partShape(document, "Gear 1"), null);
    assert.equal(partShape(document, "Gear 2")?.part, "gear:1");
    assert.equal(partShape(document, "Box 2"), null);
    assert.equal(partShape(document, "Same"), null);
    assert.deepEqual(partShape(document, "frame:0")?.objects, [
      "frame",
      "plug",
    ]);
    assert.equal(partShape(document, "frame:2")?.loops.length, 2);
    assert.deepEqual(partShape(document, "tie-a")?.objects, ["tie-a", "tied"]);
    assert.deepEqual(partShape(document, "tie-b")?.objects, ["tie-b"]);
    for (const none of ["cross-b", "photo", "guide", "draft-b", "far"]) {
      assert.equal(partShape(document, none), null, none);
    }
    assert.ok(sameForAll(document) >= 60);
  });

  it("is that part in the welcome design and in a project of the benchmark", () => {
    assert.ok(sameForAll(welcomeDocument()) >= 14);
    const looks = pictureLooks().map(() => ({ src: PNG, unscaled: PNG }));
    const bench = benchDocument("S", benchPictures("S", looks));
    assert.ok(sameForAll(bench) >= 420);
    // A sheet round all of them, whose holes they become, and the holes in them parts.
    const sheet = withObjects(bench, {
      "layer-cut": [rect("sheet", -1, -1, 620, 330, { name: "Sheet" })],
    });
    assert.equal(partShape(sheet, "Sheet")?.loops.length, 181);
    assert.ok(sameForAll(sheet) >= 420);
    // Its parts each with their hole, by the id and the name of each.
    const part = cutPart(bench, "part-7");
    assert.equal(part?.holes.length, 1);
    assert.equal(cutPart(bench, "Part 7")?.id, "part-7");
  });
});

/** A design of plates side by side, each with parts in a grid, as the benchmark makes them. */
function platesOfParts(plates: number, perPlate: number): Document {
  const plain = design([[layer("cut", "cut"), []]], plates);
  // The same parts on the first plates of each size.
  const random = randomOf(4242 + perPlate);
  const across = Math.ceil(Math.sqrt(perPlate));
  const cell = 280 / across;
  const objects = Array.from({ length: plates * perPlate }, (_, at) => {
    const plate = Math.floor(at / perPlate);
    const [left, top] = plateCornerOf(plain, plate);
    const place = at % perPlate;
    return path(`part-${at + 1}`, partPath(random, cell * 0.7, cell * 0.6), {
      name: `Part ${at + 1}`,
      transform: moved(
        left + 5 + (place % across) * cell,
        top + 5 + Math.floor(place / across) * cell * 0.7,
      ),
    });
  });
  return withObjects(plain, { cut: objects });
}

/** What a call costs: the objects whose outlines it read, and the points it tested in an outline. */
function costOf(run: () => unknown): { objects: number; tests: number } {
  const [objects, tests] = [clipPartReads.objects, clipPartReads.tests];
  run();
  return {
    objects: clipPartReads.objects - objects,
    tests: clipPartReads.tests - tests,
  };
}

describe("the cost of finding a part", () => {
  it("reads the outlines of its own plate once, and doesn't grow with the drawing", () => {
    const one = platesOfParts(1, 100);
    const ten = platesOfParts(10, 100);
    // Its plate's outlines once, of no other plate, the same in a drawing ten times larger.
    const small = costOf(() => partShape(one, "part-50"));
    const large = costOf(() => partShape(ten, "part-50"));
    assert.deepEqual(small, { objects: 100, tests: large.tests });
    assert.equal(large.objects, 100);
    assert.equal(cutPart(ten, "part-50")?.holes.length, 1);
    // After a step elsewhere, and on its own plate, it reads only what the step changed.
    const moved10 = applyAll(ten, [
      {
        type: "update-object",
        id: "part-950",
        patch: { name: "Moved" },
      },
      { type: "update-object", id: "part-3", patch: { name: "Renamed" } },
    ]).document;
    assert.deepEqual(
      costOf(() => partShape(moved10, "Part 50")),
      { objects: 1, tests: large.tests },
    );
    // Each further part of a plate read before costs a few tests and no reading.
    const another = costOf(() => partShape(moved10, "part-650"));
    assert.equal(another.objects, 100);
    const again = costOf(() => partShape(moved10, "part-651"));
    assert.equal(again.objects, 0);
    for (const each of [large, another, again]) {
      assert.ok(each.tests <= 4, `${each.tests} points tested`);
    }
  });

  it("takes as long in a drawing ten times larger", () => {
    // Fresh objects each time, which no cache holds: the first call of each drawing.
    const timed = (plates: number) => {
      const document = platesOfParts(plates, 400);
      const started = performance.now();
      partShape(document, "part-200");
      return performance.now() - started;
    };
    const best = (plates: number) =>
      Math.min(timed(plates), timed(plates), timed(plates));
    const [small, large] = [best(1), best(10)];
    // solidParts took about ten times as long for ten plates.
    assert.ok(large < small * 3 + 20, `${large} ms against ${small} ms`);
  });
});

/** The bytes of a PNG of a size, at 10 pixels a mm, as a picture of the chat. */
function pngBytes(width: number, height: number): Uint8Array {
  const u32 = (value: number) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ];
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...[...type].map((character) => character.charCodeAt(0)),
    ...data,
    0,
    0,
    0,
    0,
  ];
  return new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...chunk("IHDR", [...u32(width), ...u32(height), 8, 6, 0, 0, 0]),
    ...chunk("pHYs", [...u32(10_000), ...u32(10_000), 1]),
    ...chunk("IDAT", [0]),
    ...chunk("IEND", []),
  ]);
}

describe("a picture put on a part of a large drawing", () => {
  it("is laid, scaled and cut exactly as with the parts of solidParts", async () => {
    const looks = pictureLooks().map(() => ({ src: PNG, unscaled: PNG }));
    const bench = benchDocument("S", benchPictures("S", looks));
    const tool = TOOLS.find(
      (each) => each.name === "put_picture_on_part",
    ) as (typeof TOOLS)[number];
    for (const [ref, keep] of [
      ["part-17", false],
      ["Part 121", false],
      ["part-77", false],
      ["part-33", true],
    ] as const) {
      const chat = "/chat/1/Wood.png";
      const attached = attachedFiles(() => pngBytes(400, 300));
      attached.add(chat, undefined as never);
      const asked: { request: GeometryRequest; document: Document }[] = [];
      const space: Workspace = {
        history: new History(bench),
        client: "Codex",
        changed: () => {},
        attachment: attached.read,
        origin: attached.origin,
        geometry: async (request, document) => {
          asked.push({ request, document });
          return clipEdit(
            document,
            request.ids[0] as string,
            request as { part: string; name: string },
            "data:image/png;base64,Q0xJUA==",
            null,
          );
        },
      };
      // A picture of the drawing kept in place, else one of the chat laid over the part.
      const picture = keep ? "picture-1" : chat;
      const put = (await tool.run(space, {
        picture,
        part: ref,
        engrave: false,
        ...(keep ? { keep_place: true } : {}),
      } as never)) as { id: string };
      const was = solidShape(bench, ref) as ClipShape;
      const request = asked[0]?.request as Extract<
        GeometryRequest,
        { kind: "clip" }
      >;
      assert.deepEqual(
        { loops: request.loops, part: request.part, name: request.name },
        { loops: was.loops, part: was.part, name: was.name },
        ref,
      );
      const made = space.history.document.objects[put.id] as Picture;
      const before = asked[0]?.document.objects[put.id] as Picture;
      if (keep) {
        assert.deepEqual(
          [made.transform, made.width, made.height],
          [
            bench.objects["picture-1"]?.transform,
            (bench.objects["picture-1"] as Picture).width,
            (bench.objects["picture-1"] as Picture).height,
          ],
        );
      } else {
        const place = placeOnPart(was, 40 / 30, undefined);
        assert.deepEqual(
          [made.transform, made.width, made.height],
          [[1, 0, 0, 1, place.x, place.y], place.width, place.height],
          ref,
        );
      }
      assert.deepEqual(
        [before.transform, before.width, before.height],
        [made.transform, made.width, made.height],
      );
      assert.equal(made.clip, was.part);
      // The rest of the drawing is the very same.
      for (const [id, object] of Object.entries(bench.objects)) {
        if (id !== put.id) {
          assert.equal(space.history.document.objects[id], object);
        }
      }
    }
  });
});

describe("the closed outlines of a path", () => {
  it("are those of its path data on the artboard, rounded as it has them, wherever the path lies", () => {
    const random = randomOf(77);
    const near = (value: number, by: number) => value + (random() - 0.5) * by;
    let found = 0;
    for (let round = 0; round < 200; round += 1) {
      const points = Array.from({ length: 2 + (round % 7) }, () => [
        near(20, 60),
        near(20, 60),
      ]);
      const [first] = points as [[number, number]];
      if (round % 3 === 0) {
        // It ends on its start, or a hair off, which the data joins.
        points.push([near(first[0], 0.002), near(first[1], 0.002)]);
      }
      const digits = round % 6;
      const lines = points
        .map((at) => at.map((value) => value.toFixed(digits)).join(" "))
        .join("L");
      const bend = round % 5 === 0 ? "C10 0 20 10 5 20" : "";
      const turn = random() * 7;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const transform: Matrix =
        round % 2 === 0
          ? [1, 0, 0, 1, random() * 300, random() * 300]
          : [1.7 * cos, 1.7 * sin, 0.6 * sin, -0.6 * cos, 80, 90];
      const object = path("odd", `M${lines}${bend}ZM1 1l3 0l0 3z`, {
        transform,
      });
      for (const outline of closedOutlines(object)) {
        found += 1;
        assert.deepEqual(
          outline.points,
          outlinesOfData(outline.data(), IDENTITY, true).loops[0],
          `round ${round}`,
        );
      }
    }
    assert.ok(found > 350, `${found}`);
  });
});
