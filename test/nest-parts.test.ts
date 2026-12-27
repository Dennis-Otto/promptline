import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Group,
  type Id,
  type Matrix,
  type Process,
} from "../src/shared/document/model.ts";
import {
  driveNest,
  type NestResult,
  nestJob,
} from "../src/shared/document/nest-job.ts";
import {
  HOLE_CLEARANCE,
  nestParts,
  partsToNest,
  withWhatLiesOn,
} from "../src/shared/document/nest-parts.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { fillEdit } from "../src/shared/document/svg-files.ts";
import { circle, frame, rectangle } from "./nest-fixtures.ts";

/** A path at a place, on the layer that cuts unless another process is given. */
interface Drawn {
  readonly d?: string;
  readonly at?: readonly [number, number];
  readonly process?: Process;
  readonly group?: Id;
  readonly more?: Partial<DrawObject>;
}

/** A drawing of an artboard with objects by their ids, on one layer that cuts. */
function drawn(
  objects: Readonly<Record<Id, Drawn>>,
  size: readonly [number, number] = [300, 200],
): Document {
  const blank = createDocument({ width: size[0], height: size[1] });
  const document = {
    ...blank,
    layers: blank.layers.map((layer) => ({
      ...layer,
      process: "cut" as const,
    })),
  };
  const groups = new Set(
    Object.values(objects).flatMap(({ group }) => (group ? [group] : [])),
  );
  return applyAll(document, [
    ...[...groups].map(
      (id): Operation => ({ type: "add-group", group: { id, name: id } }),
    ),
    ...Object.entries(objects).map(
      ([id, { d = rectangle(10, 10), at = [0, 0], process, group, more }], n) =>
        ({
          type: "add-object",
          layer: document.layers[0]?.id as Id,
          index: n,
          object: {
            id,
            name: id,
            kind: "path",
            d,
            transform: [1, 0, 0, 1, at[0], at[1]] as Matrix,
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: process ?? null,
            ...(group ? { group } : {}),
            ...more,
          } as DrawObject,
        }) as Operation,
    ),
  ]).document;
}

/** The parts of all objects of a drawing, with what lies on each. */
const laden = (document: Document) =>
  withWhatLiesOn(document, nestParts(document, Object.keys(document.objects)));

/** The nesting of parts of a drawing, and the drawing after it. */
function nested(
  document: Document,
  parts: readonly (readonly Id[])[],
  more: Partial<Parameters<typeof nestJob>[0]> = {},
): { result: NestResult; after: Document } {
  const result = driveNest(
    nestJob({ document, parts, ...more }),
    () => {},
  ) as NestResult;
  return { result, after: applyAll(document, result.operations).document };
}

/** How far the box of one object lies from that of another, across and down, in mm. */
function apart(document: Document, one: Id, two: Id): [number, number] {
  const [a, b] = [one, two].map((id) =>
    boxOf(document.objects[id] as DrawObject),
  );
  assert.ok(a && b);
  const tidy = (value: number) => Math.round(value * 1000) / 1000;
  return [tidy(b.x - a.x), tidy(b.y - a.y)];
}

describe("what lies on a part", () => {
  it("goes with it: holes, engravings and prints, in one step with what they lie on", () => {
    const tag = drawn({
      name: { d: rectangle(20, 5), at: [15, 10], process: "engrave-vector" },
      hole: { d: circle(5, 5, 2), at: [2, 2] },
      tag: { d: rectangle(60, 30) },
      other: { d: rectangle(60, 30), at: [100, 0] },
    });
    // The part that carries first, wherever it lies in the drawing.
    assert.deepEqual(laden(tag), [["tag", "name", "hole"], ["other"]]);
    // Only what the nesting is given counts.
    assert.deepEqual(withWhatLiesOn(tag, [["name"], ["hole"]]), [
      ["name"],
      ["hole"],
    ]);
    const { result, after } = nested(tag, laden(tag), { turn: true });
    assert.equal(result.left, 0);
    for (const id of ["name", "hole"]) {
      const [a, b] = (after.objects[id] as DrawObject).transform;
      const [c, d] = (after.objects.tag as DrawObject).transform;
      assert.deepEqual([a, b], [c, d]);
    }
    const lying = laden(after);
    assert.deepEqual(lying[0]?.sort(), ["hole", "name", "tag"]);
  });

  it("goes with a part of a kit too, one group of loose outlines as a file brings it", () => {
    // Without a process yet, as an imported drawing is until the user chooses one.
    const kit = drawn({
      side: { d: rectangle(80, 50), group: "kit", process: "none" },
      slot: {
        d: rectangle(20, 3),
        at: [30, 10],
        group: "kit",
        process: "none",
      },
      floor: {
        d: rectangle(80, 40),
        at: [90, 0],
        group: "kit",
        process: "none",
      },
      peg: {
        d: rectangle(3, 20),
        at: [120, 10],
        group: "kit",
        process: "none",
      },
    });
    assert.deepEqual(laden(kit), [
      ["side", "slot"],
      ["floor", "peg"],
    ]);
    const { result, after } = nested(kit, laden(kit));
    assert.deepEqual(apart(after, "side", "slot"), [30, 10]);
    assert.deepEqual(apart(after, "floor", "peg"), [30, 10]);
    // Each is a part of the group, not the group: it is told by its own id.
    assert.deepEqual(
      result.placed.map(({ id }) => id),
      ["side", "floor"],
    );
  });

  it("is what reaches over the edge that is cut by less than half, as the bleed of a print", () => {
    const sticker = drawn({
      print: {
        at: [-3, -3],
        process: "print-and-cut",
        more: {
          kind: "image",
          width: 46,
          height: 36,
          src: "data:image/png;base64,AAAA",
          d: undefined,
        } as never,
      },
      contour: { d: rectangle(40, 30) },
      // Half beside the contour and more: a print of its own.
      stray: { at: [36, 0], process: "print-and-cut" },
    });
    assert.deepEqual(laden(sticker), [["contour", "print"], ["stray"]]);
    // Over two parts that overlap, it goes with the one that more of it lies on; a line
    // apart from all of them stays by itself.
    const across = drawn({
      left: { d: rectangle(40, 20) },
      right: { d: rectangle(44, 20), at: [16, 0] },
      stripe: { d: rectangle(40, 8), at: [10, 6], process: "score" },
      line: { d: "M0 0 L0 20", at: [-60, -40] },
    });
    assert.deepEqual(laden(across), [["left"], ["right", "stripe"], ["line"]]);
    // A small part cut out of a large photo goes with the photo that it is cut out of.
    const photo = drawn({
      photo: { d: rectangle(200, 150), process: "engrave-raster" },
      heart: { d: circle(20, 20, 20), at: [50, 50] },
    });
    assert.deepEqual(laden(photo), [["photo", "heart"]]);
  });

  it("isn't what lies in a hole, nor what touches the edge, nor a part with a drawing on it", () => {
    // A small part in the hole of a frame, as a nesting laid it there, the hole in the
    // frame's own path or drawn as an object.
    const laid = drawn({
      frame: { d: frame(100, 80) },
      small: { d: rectangle(30, 30), at: [20, 20] },
    });
    assert.deepEqual(laden(laid), [["frame"], ["small"]]);
    const loose = drawn({
      outer: { d: rectangle(100, 100) },
      hole: { d: rectangle(80, 80), at: [10, 10] },
      small: { d: rectangle(30, 30), at: [20, 20] },
    });
    assert.deepEqual(laden(loose), [["outer", "hole"], ["small"]]);
    // Parts that an agent put onto each other at one corner, to be spread.
    const heap = drawn({
      a: { d: rectangle(60, 40) },
      b: { d: rectangle(30, 20) },
      c: { d: rectangle(60, 40) },
      d: { d: rectangle(20, 20), at: [HOLE_CLEARANCE / 2, 10] },
    });
    assert.deepEqual(laden(heap), [["a"], ["b"], ["c"], ["d"]]);
    // A coaster drawn on the sheet that it is cut from, with a word on it: a hole would
    // lose the word.
    const sheet = drawn({
      sheet: { d: rectangle(150, 150) },
      coaster: { d: circle(40, 40, 40), at: [20, 20] },
      word: { d: rectangle(30, 6), at: [45, 55], process: "score" },
    });
    assert.deepEqual(laden(sheet), [["sheet"], ["coaster", "word"]]);
  });

  it("isn't what lies on the outline of the material, too large for every plate", () => {
    const parts = {
      board: { d: rectangle(200, 150) },
      one: { d: rectangle(40, 40), at: [10, 10] },
      two: { d: rectangle(40, 40), at: [80, 10] },
    } as const;
    assert.deepEqual(laden(drawn(parts, [200, 150])), [
      ["board"],
      ["one"],
      ["two"],
    ]);
    // It fits where the margin is none, and a quarter round.
    const upright = drawn(parts, [150, 200]);
    const all = Object.keys(upright.objects);
    assert.deepEqual(withWhatLiesOn(upright, nestParts(upright, all), 0), [
      ["board", "one", "two"],
    ]);
  });

  it("isn't what lies in a helper, which itself goes with the part under it", () => {
    const guided = drawn({
      sheet: { d: rectangle(150, 100), more: { helper: true } },
      tag: { d: rectangle(60, 40), at: [10, 10] },
      other: { d: rectangle(60, 40), at: [80, 10] },
      hole: { d: circle(5, 5, 5), at: [20, 20] },
      // A guide through the hole makes no part of it.
      middle: { d: rectangle(2, 2), at: [24, 24], more: { helper: true } },
    });
    assert.deepEqual(laden(guided), [
      ["sheet"],
      ["tag", "hole", "middle"],
      ["other"],
    ]);
  });

  it("goes through several of them, and leaves what draws nothing as it is", () => {
    const badge = drawn({
      badge: { d: rectangle(80, 80) },
      ring: { d: circle(30, 30, 30), at: [10, 10], process: "score" },
      hole: { d: circle(5, 5, 5), at: [35, 35] },
      bare: {
        more: { kind: "text", text: "", fontFamily: "Inter", fontSize: 5 },
        d: "M0 0 L1 0",
      } as never,
    });
    const { d: _d, ...bare } = badge.objects.bare as DrawObject & { d: string };
    const document = {
      ...badge,
      objects: { ...badge.objects, bare: bare as DrawObject },
    };
    // The hole lies in the ring round it, which lies on the badge.
    assert.deepEqual(laden(document), [["badge", "ring", "hole"], ["bare"]]);
    assert.deepEqual(withWhatLiesOn(document, []), []);
  });

  it("is found among thousands of parts in a moment, each looked at with those near it", () => {
    const objects: Record<Id, Drawn> = {};
    for (let at = 0; at < 1500; at += 1) {
      const place = [(at % 50) * 30, Math.floor(at / 50) * 30] as const;
      objects[`tag-${at}`] = { d: rectangle(25, 25), at: place };
      objects[`hole-${at}`] = {
        d: circle(3, 3, 2),
        at: [place[0] + 5, place[1] + 5],
      };
    }
    // A frame round all of them, in whose hole they lie.
    objects.frame = {
      d: `${rectangle(1700, 1100)} M40 40 L40 1060 L1660 1060 L1660 40 Z`,
      at: [-50, -50],
    };
    const parts = laden(drawn(objects, [2000, 2000]));
    assert.equal(parts.length, 1501);
    assert.ok(
      parts.every(
        (part) =>
          part[0] === "frame" || part[1] === part[0]?.replace("tag", "hole"),
      ),
    );
  });
});

describe("a group that a nesting moves as one", () => {
  const signs = drawn(
    Object.fromEntries(
      [0, 1].flatMap((at): [Id, Drawn][] => [
        [
          `sign-${at}`,
          { d: rectangle(90, 90), at: [200, at * 100], group: `g${at}` },
        ],
        [
          `mark-${at}`,
          { d: frame(10, 6), at: [230, at * 100 + 20], group: `g${at}` },
        ],
      ]),
    ),
    [100, 100],
  );

  it("stays whole on the plate that takes it alone, as the last of several", () => {
    const { result, after } = nested(
      signs,
      nestParts(signs, Object.keys(signs.objects)),
    );
    // One to a plate: the second was taken apart there, its mark left on the first.
    assert.deepEqual([result.plates, result.left], [2, 0]);
    assert.deepEqual(
      result.placed.map(({ id, plate }) => [id, plate]),
      [
        ["g0", 0],
        ["g1", 1],
      ],
    );
    for (const at of [0, 1]) {
      assert.deepEqual(apart(after, `sign-${at}`, `mark-${at}`), [30, 20]);
    }
  });

  it("stays whole where it is all that the chat names", async () => {
    const space: Workspace = {
      history: new History(signs),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "nest_objects");
    const made = (await tool?.run(space, { ids: ["g1"] } as never)) as {
      parts: { id: Id }[];
    };
    assert.deepEqual(
      made.parts.map(({ id }) => id),
      ["g1"],
    );
    assert.deepEqual(
      apart(space.history.document, "sign-1", "mark-1"),
      [30, 20],
    );
  });

  it("stays whole as the drawing of the one file that fills the material", () => {
    const markup =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="20mm" height="20mm"><rect width="20" height="20"/><circle cx="10" cy="10" r="4"/></svg>';
    const blank = drawn({}, [100, 100]);
    const made = fillEdit(blank, [{ name: "Sign.svg", markup }], 60);
    const after = applyAll(blank, made.operations).document;
    const [square, hole] = made.members as [Id, Id];
    assert.deepEqual(apart(after, square, hole), [18, 18]);
  });
});

describe("the parts of a nesting", () => {
  const of = (
    document: Document,
    ids = Object.keys(document.objects),
    ask = {},
  ) => partsToNest(document, ids, ask);
  /** The drawing with more said of one of its groups. */
  const made = (
    document: Document,
    id: Id,
    more: Partial<Group>,
  ): Document => ({
    ...document,
    groups: {
      ...document.groups,
      [id]: { ...(document.groups?.[id] as Group), ...more },
    },
  });
  /** Three cut squares of a group, as those of a test of the kerf, and one beside them. */
  const grouped = drawn({
    one: { group: "set" },
    two: { at: [20, 0], group: "set" },
    three: { at: [40, 0], group: "set" },
    loose: { at: [60, 0] },
  });

  it("take a group apart only where it is all there is, and no one thing", () => {
    const set = ["one", "two", "three"];
    assert.deepEqual(of(grouped, set).parts, [["one"], ["two"], ["three"]]);
    assert.deepEqual(of(grouped).parts, [set, ["loose"]]);
    assert.deepEqual(of(grouped, set, { whole: new Set(["set"]) }).parts, [
      set,
    ]);
    for (const thing of [
      { test: {} },
      { jig: {} },
      { marks: {} },
      { measures: [] },
      { weeding: {} },
      { folding: {} },
      { topper: {} },
      { inlay: {} },
      { piece: {} },
    ]) {
      const document = made(grouped, "set", thing as never);
      assert.deepEqual(of(document, set).parts, [set], Object.keys(thing)[0]);
      // One of its pieces alone takes the others with it.
      assert.deepEqual(of(document, ["two"]).parts, [set]);
    }
    // The panels of a box are parts of their own, whatever they are named with.
    const box = made(grouped, "set", { box: {} as never });
    assert.deepEqual(of(box, ["one", "loose"]).parts, [["one"], ["loose"]]);
  });

  it("take the rest of a group with a piece of it, named beside something else", () => {
    assert.deepEqual(of(grouped, ["two", "loose"]).parts, [
      ["one", "two", "three"],
      ["loose"],
    ]);
    // Of one group alone, those named are spread, and the others stay.
    assert.deepEqual(of(grouped, ["one", "two"]).parts, [["one"], ["two"]]);
    assert.deepEqual(of(grouped, ["gone"]), { parts: [], locked: [] });
  });

  it("keep what is only engraved in one piece, as the letters of a word", () => {
    const word = drawn({
      a: { group: "word", process: "engrave-vector" },
      b: { at: [12, 0], group: "word", process: "engrave-vector" },
    });
    assert.deepEqual(of(word).parts, [["a", "b"]]);
    // A plate with its name beside it is one drawing too; two plates are two parts.
    const plate = drawn({
      plate: { d: rectangle(40, 30), group: "sign" },
      name: { at: [50, 0], group: "sign", process: "score" },
    });
    assert.deepEqual(of(plate).parts, [["plate", "name"]]);
    const plates = drawn({
      left: { d: rectangle(40, 30), group: "sign" },
      right: { d: rectangle(40, 30), at: [50, 0], group: "sign" },
      name: { at: [100, 0], group: "sign", process: "score" },
    });
    assert.deepEqual(of(plates).parts, [["left"], ["right"], ["name"]]);
  });

  it("leave a group that moves as one where it is once a piece of it is locked", () => {
    const { document } = applyAll(grouped, [
      { type: "update-object", id: "two", patch: { locked: true } },
    ]);
    assert.deepEqual(of(document), { parts: [["loose"]], locked: ["two"] });
    assert.deepEqual(of(document, ["one", "two", "three"]), {
      parts: [["one"], ["three"]],
      locked: ["two"],
    });
    assert.deepEqual(of(document, undefined, { together: true }), {
      parts: [],
      locked: ["two"],
    });
  });

  it("are one where all of it moves together, as a test sheet onto an offcut", async () => {
    assert.deepEqual(of(grouped, undefined, { together: true }).parts, [
      ["one", "two", "three", "loose"],
    ]);
    assert.deepEqual(of(grouped, [], { together: true }).parts, []);
    const space: Workspace = {
      history: new History(grouped),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "nest_objects");
    const done = (await tool?.run(space, {
      ids: ["one", "loose"],
      together: true,
      margin: 10,
    } as never)) as { parts: { x: number; y: number }[] };
    assert.deepEqual(
      done.parts.map(({ x, y }) => [x, y]),
      [[10, 10]],
    );
    const { document } = space.history;
    assert.deepEqual(apart(document, "one", "three"), [40, 0]);
    assert.deepEqual(apart(document, "one", "loose"), [60, 0]);
  });
});
