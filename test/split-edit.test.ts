import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guideParts } from "../src/shared/assembly-guide.ts";
import { bytesBase64 } from "../src/shared/base64.ts";
import {
  frameOf,
  type Placement,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import { kerfFits, kerfPlan } from "../src/shared/document/kerf-apply.ts";
import {
  type Document,
  type DrawObject,
  type Group,
  type Id,
  type Picture,
  platesOf,
  processOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { boundsOf, outlinesOf } from "../src/shared/document/region.ts";
import {
  cutPictures,
  type SplitEdit,
  splitEdit,
} from "../src/shared/document/split-edit.ts";
import { splitPlan } from "../src/shared/document/split-part.ts";
import { pieceProblem } from "../src/shared/document/split-piece.ts";
import type { GeometryRequest } from "../src/shared/geometry-request.ts";
import { encodePng } from "../src/shared/png.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import { ask, circle, drawing, FILLED, SMALL_LASER } from "./split-shapes.ts";

const large = { id: "sign", name: "Sign", d: "M0 0 H600 V200 H0 Z" };

/** The drawing after a split, and its step. */
function split(
  document: Document,
  ref = "sign",
  more: Parameters<typeof ask>[0] = {},
): { after: Document; made: SplitEdit } {
  const made = splitEdit(document, splitPlan(document, ref, ask(more)));
  return { after: applyAll(document, made.operations).document, made };
}

const boxOn = (document: Document, id: Id) =>
  boxOf(document.objects[id] as DrawObject) as NonNullable<
    ReturnType<typeof boxOf>
  >;

const named = (document: Document, name: string) =>
  Object.values(document.objects).filter((object) => object.name === name);

describe("the step that splits a part", () => {
  it("makes a numbered group of each piece, with all that lay on it, and undo takes it back whole", () => {
    const document = drawing({
      cut: [
        large,
        {
          id: "near",
          name: "Near",
          kind: "ellipse",
          radiusX: 4,
          radiusY: 4,
          transform: [1, 0, 0, 1, 20, 20],
        },
        {
          id: "far",
          name: "Far",
          kind: "ellipse",
          radiusX: 4,
          radiusY: 4,
          transform: [1, 0, 0, 1, 580, 20],
          formulas: { x: "580", radiusX: "4" },
        },
        // Four holes in one path: two on each side of the seam.
        {
          id: "screws",
          name: "Screws",
          d: `${circle(20, 180, 3)} ${circle(40, 180, 3)} ${circle(560, 180, 3)} ${circle(580, 180, 3)}`,
        },
        // A hole that the seam opens, whichever way it goes, and one more in its path.
        {
          id: "window",
          name: "Window",
          d: `M150 80 H450 V120 H150 Z ${circle(100, 100, 5)}`,
        },
      ],
      score: [{ id: "line", name: "Line", d: "M10 150 H590" }],
      "engrave-vector": [
        { id: "logo", name: "Logo", style: FILLED, d: "M60 20 h60 v40 h-60 Z" },
      ],
    });
    const { after, made } = split(document);
    assert.equal(made.label, "Split Sign into 2 pieces");
    assert.deepEqual(
      made.pieces.map(({ number, name, plate, turned }) => [
        number,
        name,
        plate,
        turned,
      ]),
      [
        [1, "Sign 1/2", 0, false],
        [2, "Sign 2/2", 1, false],
      ],
    );
    const groups = Object.values(after.groups ?? {}) as Group[];
    assert.deepEqual(
      groups.map(({ name, piece }) => [name, piece]),
      [1, 2].map((number) => [
        `Sign ${number}/2`,
        { of: "Sign", number, count: 2, joint: "puzzle", kerf: 0 },
      ]),
    );
    const [one, two] = made.pieces;
    const in_ = (group: Id | undefined) =>
      Object.values(after.objects)
        .filter((object) => object.group === group)
        .map((object) => `${object.name} ${processOf(after, object.id)}`)
        .sort();
    assert.deepEqual(in_(one?.group), [
      "Line 1 score",
      "Logo engrave-vector",
      "Near cut",
      "Screws 1 cut",
      "Sign 1/2 cut",
      "Window cut",
    ]);
    assert.deepEqual(in_(two?.group), [
      "Far cut",
      "Line 2 score",
      "Screws 2 cut",
      "Sign 2/2 cut",
    ]);
    // What no seam passes is the object that it was, moved with its piece, no formula left
    // that would put it back.
    const far = after.objects.far as DrawObject;
    assert.equal(far.kind, "ellipse");
    assert.deepEqual(far.formulas, { radiusX: "4" });
    const second = boxOn(after, two?.id as Id);
    assert.ok(
      Math.abs(second.x + second.width - boxOn(after, "far").x - 24) < 1e-3,
    );
    // The layers keep their order, and nothing of it lies beyond a plate or on anything.
    assert.deepEqual(checkDocument(after, [SMALL_LASER]), []);
    assert.equal(platesOf(after), 2);
    const { inverses } = applyAll(document, made.operations);
    const plain = (of: Document) =>
      JSON.parse(JSON.stringify({ ...of, groups: of.groups ?? {} }));
    assert.deepEqual(
      plain(applyAll(after, inverses).document),
      plain(document),
    );
  });

  it("lays the pieces clear of what lies there, on empty plates before new ones, and turned where they fit so", () => {
    const beside = applyAll(
      drawing({
        cut: [
          { ...large, d: "M0 0 H700 V420 H0 Z" },
          { id: "other", d: "M1000 0 H1100 V100 H1000 Z" },
        ],
      }),
      [{ type: "set-plates", plates: 4 }],
    ).document;
    // The other part lies on the third plate: the second and the fourth are empty.
    const { made } = split(beside, "sign", { joint: "straight" });
    assert.deepEqual(
      made.pieces.map(({ plate, turned }) => [plate, turned]),
      [
        [0, true],
        [1, true],
      ],
    );
    assert.deepEqual(
      made.pieces.map(({ box }) =>
        [box.width, box.height].map((side) => Math.round(side)),
      ),
      [
        [420, 350],
        [420, 350],
      ],
    );
    // Small pieces share a plate, but keep clear of a clamp's place on it.
    const clamped = drawing({
      cut: [{ ...large, d: "M0 0 H500 V60 H0 Z" }],
      none: [
        {
          id: "clamp",
          kind: "rect",
          width: 430,
          height: 100,
          cornerRadius: 0,
          helper: true,
          reserved: true,
          transform: [1, 0, 0, 1, 0, 100],
        },
      ],
    });
    const small = split(clamped, "sign", { joint: "straight" }).made.pieces;
    assert.deepEqual(
      small.map(({ plate }) => plate),
      [0, 0],
    );
    assert.ok(
      small.every(({ box }) => box.y + box.height < 100 || box.y > 200),
    );
    // Pieces as large as the bed, as asked, have no margin left.
    const filled = split(
      drawing({ cut: [{ ...large, d: "M0 0 H860 V390 H0 Z" }] }),
      "sign",
      { joint: "straight", width: 430, height: 390 },
    ).made.pieces;
    assert.deepEqual(
      filled.map(({ box }) => [box.x, box.y]),
      [
        [0, 0],
        [475, 0],
      ],
    );
  });

  it("keeps off the bed where no material lies, and off plates of another machine", () => {
    const zoned = applyAll(drawing({ cut: [large] }), [
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: true,
          zone: [
            [
              [0, 0],
              [100, 0],
              [100, 100],
              [0, 100],
            ],
          ],
        },
      },
    ] as unknown as Operation[]).document;
    assert.deepEqual(
      split(zoned).made.pieces.map(({ plate }) => plate),
      [1, 2],
    );
    // The part of a plate on the C1 stays on plates of the C1.
    const mixed = applyAll(
      drawing(
        { cut: [{ ...large, d: "M700 0 H1200 V200 H700 Z" }] },
        { width: 615, height: 320, machine: "x1" },
      ),
      [{ type: "set-plates", plates: 3, machines: ["", "c1", ""] }],
    ).document;
    const { after, made } = split(mixed);
    assert.deepEqual(
      made.pieces.map(({ plate }) => plate),
      [1, 3],
    );
    assert.deepEqual(after.plateMachines, ["", "c1", "", "c1"]);
  });

  it("says where no plate is left", () => {
    const full = applyAll(
      drawing({
        cut: [
          large,
          ...[...Array(50).keys()].slice(1).map((at) => ({
            id: `other-${at}`,
            kind: "rect",
            width: 100,
            height: 100,
            cornerRadius: 0,
          })),
        ],
      }),
      [{ type: "set-plates", plates: 50 }],
    ).document;
    const { plates = 1 } = full;
    // One part on each of the other plates.
    const spread = applyAll(
      full,
      [...Array(plates).keys()].slice(1).map(
        (at): Operation => ({
          type: "update-object",
          id: `other-${at}`,
          patch: {
            transform: [
              1,
              0,
              0,
              1,
              (at % 3) * 475 + 20,
              Math.floor(at / 3) * 470 + 250,
            ],
          },
        }),
      ),
    ).document;
    assert.throws(() => split(spread), /The pieces find no plate/);
  });

  it("makes an artboard larger than the machine as large as its bed, where the rest allows it", () => {
    const on = (rest: string) =>
      split(
        applyAll(
          drawing(
            {
              cut: [
                { ...large, d: "M0 0 H900 V200 H0 Z" },
                { id: "rest", d: rest },
              ],
            },
            { width: 1000, height: 600, machine: "x1" },
          ),
          [{ type: "set-plates", plates: 1 }],
        ).document,
      ).after;
    const small = on("M10 210 h50 v50 h-50 Z");
    assert.deepEqual(small.artboard, {
      width: 615,
      height: 320,
      machine: "x1",
    });
    assert.deepEqual(checkDocument(small), []);
    // Another part lies where the bed doesn't reach: the pieces take the bed's corner of
    // the artboard, which stays.
    const wide = on("M700 400 h50 v50 h-50 Z");
    assert.equal(wide.artboard.width, 1000);
    assert.deepEqual(
      checkDocument(wide).map(({ kind, ids }) => [kind, ids]),
      [["beyond-machine", ["rest"]]],
    );
  });

  it("keeps the other shapes of the same path where they are, and gives a nameless part the name of its group", () => {
    const document = applyAll(
      drawing({
        cut: [
          { id: "path-9", d: "M0 0 H600 V200 H0 Z M0 300 H50 V350 H0 Z" },
          { id: "path-8", d: "M0 360 H20 V380 H0 Z" },
        ],
      }),
      [
        { type: "add-group", group: { id: "group-1", name: "Shelf front" } },
        ...["path-9", "path-8"].map(
          (id): Operation => ({
            type: "update-object",
            id,
            patch: { group: "group-1" },
          }),
        ),
      ],
    ).document;
    const { after, made } = split(document, "path-9:0");
    assert.deepEqual(
      made.pieces.map(({ name }) => name),
      ["Shelf front 1/2", "Shelf front 2/2"],
    );
    const box = boundsOf(
      outlinesOf(after.objects["path-9"] as DrawObject).loops,
    );
    assert.deepEqual(box, { x: 0, y: 300, width: 50, height: 50 });
    assert.ok(after.groups?.["group-1"]);
    // A group of which nothing is left goes.
    const alone = split(
      applyAll(drawing({ cut: [large] }), [
        { type: "add-group", group: { id: "group-1", name: "Alone" } },
        { type: "add-group", group: { id: "group-2", name: "Empty" } },
        { type: "update-object", id: "sign", patch: { group: "group-1" } },
      ]).document,
    );
    assert.equal(alone.after.groups?.["group-1"], undefined);
    assert.ok(alone.after.groups?.["group-2"]);
    assert.equal(alone.made.pieces[0]?.name, "Sign 1/2");
  });

  it("names what loses its numbers, keeps those of what it only moves, and takes the lines of the old sizes away", () => {
    const inlay = { part: "pocket", number: 1, kerf: 0.1 } as const;
    const document = applyAll(
      drawing({
        cut: [
          large,
          { id: "pocket", d: "M20 20 h30 v30 h-30 Z" },
          { id: "loose", d: "M20 60 h30 v30 h-30 Z" },
          { id: "beside", d: "M20 300 h30 v30 h-30 Z" },
          {
            id: "gear",
            name: "Gear",
            d: "M150 80 H450 V120 H150 Z",
            generator: { type: "slot", slotLength: 300, slotWidth: 40 },
          },
          {
            id: "code",
            name: "Code",
            d: "M20 150 H580 M20 160 H580",
            generator: {
              type: "hinge",
              width: 560,
              height: 10,
              slit: 5,
              bridge: 2,
              spacing: 3,
            },
          },
        ],
        none: [
          { id: "size", helper: true, d: "M0 -10 H600" },
          { id: "size-label", helper: true, d: "M290 -20 h20 v5 h-20 Z" },
          { id: "arrow", helper: true, d: "M10 100 H590" },
        ],
      }),
      [
        { type: "add-group", group: { id: "pockets", name: "Pocket", inlay } },
        {
          type: "add-group",
          group: {
            id: "halves",
            name: "Halves",
            inlay: { ...inlay, number: 2 },
          },
        },
        {
          type: "add-group",
          group: { id: "sizes", name: "Sizes", measures: ["sign"] },
        },
        ...(
          [
            ["pocket", "pockets"],
            ["loose", "halves"],
            ["beside", "halves"],
            ["gear", "halves"],
            ["size", "sizes"],
            ["size-label", "sizes"],
            ["arrow", "sizes"],
          ] as const
        ).map(
          ([id, group]): Operation => ({
            type: "update-object",
            id,
            patch: { group },
          }),
        ),
      ] as Operation[],
    ).document;
    const { after, made } = split(document);
    assert.deepEqual(made.numbers, ["Gear", "Code"]);
    assert.equal(after.objects.pocket?.group, "pockets");
    assert.deepEqual(after.groups?.pockets?.inlay, inlay);
    // Not all of its group went with the piece, so it goes into that of the piece.
    assert.equal(after.objects.loose?.group, made.pieces[0]?.group);
    assert.deepEqual(
      ["sizes", "halves"].map((id) => after.groups?.[id]),
      [undefined, document.groups?.halves],
    );
    assert.deepEqual(named(after, "size"), []);
    const kit = applyAll(document, [
      {
        type: "add-group",
        group: { id: "kit", name: "Kit", inlay: { ...inlay, number: 3 } },
      },
      ...["sign", "loose"].map(
        (id): Operation => ({
          type: "update-object",
          id,
          patch: { group: "kit" },
        }),
      ),
    ]).document;
    const numberless = split(kit);
    assert.deepEqual(numberless.made.numbers, ["Kit", "Gear", "Code"]);
    assert.equal(
      numberless.after.objects.loose?.group,
      numberless.made.pieces[0]?.group,
    );
  });

  it("splits a fill and the line round it apart, so that no line runs along the seam", () => {
    const { after } = split(
      drawing({
        cut: [large],
        "engrave-vector": [
          {
            id: "bar",
            name: "Bar",
            style: { fill: "#123456", stroke: "#654321", strokeWidth: 0.5 },
            d: "M20 80 H580 V120 H20 Z",
            transform: [2, 0, 0, 1, -30, 0],
          },
          {
            id: "bar",
            name: "Bar",
            style: { fill: "#123456", stroke: "#654321", strokeWidth: 0.5 },
            d: "M20 80 H280 V120 H20 Z",
            transform: [2, 0, 0, 2, -30, -60],
          },
        ].slice(1),
      }),
    );
    assert.deepEqual(
      [...named(after, "Bar 1"), ...named(after, "Bar 2")].map(({ style }) => [
        style.fill,
        style.stroke,
        style.strokeWidth,
      ]),
      [
        ["#123456", null, 1],
        [null, "#654321", 1],
        ["#123456", null, 1],
        [null, "#654321", 1],
      ],
    );
  });

  it("lets go of what a moved object kept to, unless that moves with it", () => {
    const document = drawing({
      cut: [
        large,
        { id: "hole", d: circle(40, 40, 5) },
        {
          id: "ring",
          d: circle(40, 40, 10),
          centres: { id: "hole" },
          process: "score",
        },
        {
          id: "pinned",
          d: circle(80, 0, 3),
          process: "score",
          follows: { id: "sign", side: 0, at: 0.1 },
        },
      ],
      "engrave-vector": [
        {
          id: "middle",
          style: FILLED,
          d: "M95 95 h10 v10 h-10 Z",
          centres: { id: "sign", dx: -200, dy: 0 },
        },
        {
          id: "bent",
          kind: "text",
          text: "Hi",
          fontFamily: "Inter",
          fontSize: 10,
          transform: [1, 0, 0, 1, 20, 160],
          d: "M0 0 h10 v10 h-10 Z",
          arc: 300,
          arcFrom: { id: "sign" },
        },
        {
          id: "words",
          kind: "text",
          text: "Hi",
          fontFamily: "Inter",
          fontSize: 10,
          transform: [1, 0, 0, 1, 60, 60],
          d: "M0 0 h10 v10 h-10 Z",
          along: { id: "sign" },
        },
      ],
    } as never);
    const made = splitEdit(document, splitPlan(document, "sign", ask()));
    const patches = new Map(
      made.operations.flatMap((operation) =>
        operation.type === "update-object"
          ? [[operation.id, operation.patch as Record<string, unknown>]]
          : [],
      ),
    );
    assert.equal("centres" in (patches.get("ring") ?? {}), false);
    assert.equal("centres" in (patches.get("middle") ?? {}), true);
    assert.equal("arcFrom" in (patches.get("bent") ?? {}), true);
    assert.equal("follows" in (patches.get("pinned") ?? {}), true);
    assert.equal(patches.get("pinned")?.follows, undefined);
    assert.equal("along" in (patches.get("words") ?? {}), true);
    assert.equal("arcFrom" in (patches.get("words") ?? {}), false);
  });

  it("puts the pieces where the part was in the 3D assembly, turned back where they lie turned on the bed", () => {
    const placement: Placement = {
      at: [100, 50, 30],
      facing: "front",
      turn: 0,
      on: "base",
    };
    const document = applyAll(
      drawing({
        cut: [
          { ...large, d: "M0 0 H700 V420 H0 Z" },
          { id: "base", d: "M0 440 H100 V500 H0 Z" },
          { id: "knob", d: "M120 440 H140 V460 H120 Z" },
          { id: "spare", d: "M160 440 H180 V460 H160 Z" },
        ],
      }),
      [
        {
          type: "set-assembly",
          assembly: {
            parts: {
              sign: placement,
              base: { at: [0, 0, 0], facing: "up", turn: 0 },
              knob: { at: [5, 5, 5], facing: "up", turn: 0, on: "sign" },
            },
            joints: {
              lid: {
                kind: "hinge",
                part: "sign",
                base: null,
                from: [0, 0, 0],
                to: [1, 0, 0],
                min: 0,
                max: 90,
              },
              knob: {
                kind: "hinge",
                part: "knob",
                base: "sign",
                from: [0, 0, 0],
                to: [1, 0, 0],
                min: 0,
                max: 90,
              },
            },
            left: { spare: "a spare" },
          },
        } as unknown as Operation,
      ],
    ).document;
    const plan = splitPlan(document, "sign", ask({ joint: "straight" }));
    const made = splitEdit(document, plan);
    const after = applyAll(document, made.operations).document;
    const ids = made.pieces.map(({ id }) => id);
    const { parts, joints, left } = after.assembly ?? { parts: {} };
    assert.deepEqual(Object.keys(parts), [...ids, "base", "knob"]);
    assert.deepEqual(
      ids.map((id) => parts[id]?.on),
      ["base", ids[0]],
    );
    assert.equal(parts.knob?.on, ids[0]);
    assert.deepEqual(
      Object.values(joints ?? {}).map(({ part, base }) => [part, base]),
      [
        [ids[0], null],
        ["knob", ids[0]],
      ],
    );
    assert.deepEqual(left, { spare: "a spare" });
    // Every corner of every piece lies in the world where that corner of the part lay.
    const before = frameOf(placement);
    const whole = new Set(
      [
        [0, 0],
        [700, 0],
        [700, 420],
        [0, 420],
      ].map((corner) =>
        worldPoint(before, corner as never)
          .map(Math.round)
          .join(),
      ),
    );
    const own = new Set(
      made.pieces.flatMap(({ id }) => {
        const frame = frameOf(parts[id] as Placement);
        const { width, height } = boxOn(after, id);
        return [
          [0, 0],
          [width, 0],
          [width, height],
          [0, height],
        ].map((corner) =>
          worldPoint(frame, corner as never)
            .map(Math.round)
            .join(),
        );
      }),
    );
    assert.deepEqual([...whole].filter((corner) => own.has(corner)).length, 4);
    assert.equal(own.size, 6);
    assert.deepEqual(
      ids.map((id) => parts[id]?.turn),
      [90, 90],
    );
    // One left out on purpose leaves its pieces out, and a design without joints has none.
    const out = applyAll(document, [
      {
        type: "set-assembly",
        assembly: { parts: {}, left: { sign: "a jig" } },
      },
    ]).document;
    const pieces = splitEdit(out, splitPlan(out, "sign", ask()));
    const { assembly } = applyAll(out, pieces.operations).document;
    assert.deepEqual(Object.values(assembly?.left ?? {}), ["a jig", "a jig"]);
    assert.equal(assembly?.joints, undefined);
    const alone = applyAll(document, [
      {
        type: "set-assembly",
        assembly: { parts: { sign: { at: [0, 0, 0], facing: "up", turn: 0 } } },
      },
    ]).document;
    const lying = applyAll(
      alone,
      splitEdit(alone, splitPlan(alone, "sign", ask())).operations,
    ).document.assembly;
    assert.deepEqual(Object.keys(lying ?? {}), ["parts"]);
  });

  it("keeps every other part of the same path: its place in 3D, its slits, its picture and its room on the plate", () => {
    // One path of a board and two feet, as a kit from the web comes, a slit in each.
    const kit = {
      id: "kit",
      name: "Kit",
      d: "M0 0 H600 V200 H0 Z M150 100 V150 M10 215 H90 V300 H10 Z M20 260 H60 M120 215 H200 V330 H120 Z",
    };
    const shape = (document: Document, id: string) => {
      const part = solidParts(document).find((each) => each.id === id);
      return part && [part.box, part.area, part.holes];
    };
    const place = (x: number, on?: string) => ({
      at: [x, 0, 0] as const,
      facing: "up" as const,
      turn: 0,
      ...(on === undefined ? {} : { on }),
    });
    const hinge = (part: string, base: string | null) => ({
      kind: "hinge",
      part,
      base,
      from: [0, 0, 0],
      to: [1, 0, 0],
      min: 0,
      max: 90,
    });
    const document = applyAll(
      drawing({
        cut: [
          kit,
          // Holes of the board and of a foot in one path of their own.
          {
            id: "holes",
            d: `${circle(50, 50, 5)} ${circle(50, 285, 5)} ${circle(160, 300, 5)}`,
          },
        ],
        "engrave-raster": [
          {
            id: "photo",
            kind: "image",
            width: 20,
            height: 20,
            src: "data:image/png;base64,AAAA",
            transform: [1, 0, 0, 1, 150, 230],
            clip: "kit:2",
          },
          {
            id: "logo",
            kind: "image",
            width: 20,
            height: 20,
            src: "data:image/png;base64,AAAA",
            transform: [1, 0, 0, 1, 550, 20],
            clip: "kit:0",
          },
        ],
      }),
      [
        {
          type: "set-assembly",
          assembly: {
            parts: {
              "kit:0": place(0),
              "kit:1": place(100, "kit:2"),
              "kit:2": place(200, "kit:0"),
            },
            joints: {
              one: hinge("kit:1", "kit:2"),
              two: hinge("kit:2", "kit:0"),
            },
          },
        } as unknown as Operation,
      ],
    ).document;
    const { after, made } = split(document, "kit:0");
    const [first, second] = made.pieces.map(({ id }) => id) as [Id, Id];
    const { parts, joints } = after.assembly ?? { parts: {} };
    // Their numbers moved up by one, and what names them with them.
    assert.deepEqual(Object.keys(parts), [first, second, "kit:0", "kit:1"]);
    assert.deepEqual(parts["kit:0"], place(100, "kit:1"));
    assert.deepEqual(parts["kit:1"], place(200, first));
    assert.deepEqual(
      Object.values(joints ?? {}).map(({ part, base }) => [part, base]),
      [
        ["kit:0", "kit:1"],
        ["kit:1", first],
      ],
    );
    // Each name has the very part that had the place, where it lay, with its hole.
    assert.deepEqual(shape(after, "kit:0"), shape(document, "kit:1"));
    assert.deepEqual(shape(after, "kit:1"), shape(document, "kit:2"));
    const clips = (of: Document) =>
      ["photo", "logo"].map((id) => (of.objects[id] as Picture).clip);
    assert.deepEqual(clips(after), ["kit:1", second]);
    // The slit of the foot stays in the foot, and that of the board goes with its piece.
    const lines = (id: Id) =>
      outlinesOf(after.objects[id] as DrawObject).lines.length;
    assert.equal(lines("kit"), 1);
    assert.equal(
      Object.values(after.objects).filter(
        ({ group, id }) => group === made.pieces[0]?.group && lines(id) > 0,
      ).length,
      1,
    );
    // No piece lies on a foot: the check finds nothing that wasn't there.
    assert.deepEqual(
      checkDocument(after, [SMALL_LASER]).map(({ kind }) => kind),
      checkDocument(document, [SMALL_LASER])
        .map(({ kind }) => kind)
        .filter((kind) => kind !== "too-large"),
    );
    // Without the board in 3D, the feet keep their places as well; one alone has the name of
    // the path.
    const feet = applyAll(document, [
      {
        type: "set-assembly",
        assembly: { parts: { "kit:2": place(7) }, left: { "kit:1": "spare" } },
      },
    ]).document;
    const lying = split(feet, "kit:0").after.assembly;
    assert.deepEqual(lying, {
      parts: { "kit:1": place(7) },
      left: { "kit:0": "spare" },
    });
    const pair = applyAll(
      drawing({
        cut: [{ id: "pair", d: "M0 0 H600 V200 H0 Z M10 215 H90 V300 H10 Z" }],
      }),
      [{ type: "set-assembly", assembly: { parts: { "pair:1": place(7) } } }],
    ).document;
    assert.deepEqual(split(pair, "pair:0").after.assembly, {
      parts: { pair: place(7) },
    });
  });

  it("keeps what follows a side of another part of the path, and the letters of a text beside the one that is split", () => {
    const pinned = applyAll(
      drawing({
        cut: [
          { id: "kit", d: "M0 0 H600 V200 H0 Z M10 215 H90 V300 H10 Z" },
          { id: "pin", d: circle(50, 215, 3) },
        ],
      }),
      [
        {
          type: "update-object",
          id: "pin",
          // On the upper side of the foot, the first after the four of the board.
          patch: { follows: { id: "kit", side: 4, at: 0.5 } },
        },
      ],
    ).document;
    const pin = boxOn(pinned, "pin");
    const { after } = split(pinned, "kit:0");
    assert.equal(after.objects.pin?.follows?.side, 0);
    assert.deepEqual(boxOn(after, "pin"), pin);
    // A word to cut whose first letter is as wide as this.
    const word = applyAll(
      drawing({
        cut: [
          {
            id: "word",
            name: "Word",
            kind: "text",
            text: "Hi",
            fontFamily: "Inter",
            fontSize: 100,
            d: "M0 0 H600 V200 H0 Z M10 215 H90 V300 H10 Z M120 215 H200 V330 H120 Z",
          },
        ],
      }),
      [
        {
          type: "set-assembly",
          assembly: {
            parts: { "word:2": { at: [1, 2, 3], facing: "up", turn: 0 } },
          },
        },
      ],
    ).document;
    const letters = split(word, "word:0").after;
    const [placed] = Object.keys(letters.assembly?.parts ?? {});
    assert.deepEqual(
      solidParts(letters).find(({ id }) => id === placed)?.box,
      solidParts(word).find(({ id }) => id === "word:2")?.box,
    );
    assert.equal(solidParts(letters).length, 4);
  });

  it("leaves an artboard as large where another part of the same path needs it", () => {
    const wide = (rest: string) =>
      split(
        drawing(
          { cut: [{ id: "kit", d: `M0 0 H900 V200 H0 Z ${rest}` }] },
          { width: 1000, height: 600, machine: "x1" },
        ),
        "kit:0",
      ).after.artboard.width;
    assert.equal(wide("M10 210 h50 v50 h-50 Z"), 615);
    assert.equal(wide("M700 400 h50 v50 h-50 Z"), 1000);
    // On the second plate, which would move away from under it.
    const second = applyAll(
      drawing(
        {
          cut: [
            { id: "kit", d: "M0 0 H900 V200 H0 Z M1110 10 h50 v50 h-50 Z" },
          ],
        },
        { width: 1000, height: 600, machine: "x1" },
      ),
      [{ type: "set-plates", plates: 2 }],
    ).document;
    const { after, made } = split(second, "kit:0");
    assert.equal(after.artboard.width, 1000);
    // And no piece goes onto the plate that it lies on.
    assert.deepEqual(
      made.pieces.map(({ plate }) => plate),
      [0, 2],
    );
  });

  it("shows in the assembly guide by its number, beside every other part", () => {
    const design = applyAll(
      drawing(
        {
          cut: [
            { ...large, name: "Shelf front", d: "M0 0 H1300 V100 H0 Z" },
            { id: "left", name: "Left side", d: "M0 120 H100 V220 H0 Z" },
            { id: "right", name: "Right side", d: "M120 120 H220 V240 H120 Z" },
          ],
        },
        { width: 615, height: 320, machine: "x1" },
      ),
      [],
    ).document;
    const names = (of: Document) => guideParts(of).map(({ name }) => name);
    const { after, made } = split(design);
    const pieces = ["Shelf front 1/3", "Shelf front 2/3", "Shelf front 3/3"];
    assert.deepEqual(names(design), ["Shelf front", "Left side", "Right side"]);
    assert.deepEqual(names(after), [...pieces, "Left side", "Right side"]);
    // Named by their groups, as the chat names them, with all that lies on them.
    assert.deepEqual(
      guideParts(
        after,
        made.pieces.map(({ name, group }) => ({ name, ids: [group] })),
      ).map(({ letter, name }) => [letter, name]),
      [
        ["A", pieces[0]],
        ["B", pieces[1]],
        ["C", pieces[2]],
      ],
    );
    // A design of groups lists its groups, the pieces among them.
    const grouped = applyAll(design, [
      { type: "add-group", group: { id: "sides", name: "Sides" } },
      ...["left", "right"].map(
        (id): Operation => ({
          type: "update-object",
          id,
          patch: { group: "sides" },
        }),
      ),
    ]).document;
    assert.deepEqual(names(split(grouped).after), ["Sides", ...pieces]);
  });

  it("shows in the list of the parts by its number", () => {
    const { after } = split(
      drawing({ cut: [{ ...large, d: "M0 0 H1200 V100 H0 Z" }] }),
    );
    assert.deepEqual(
      solidParts(after).map(({ name }) => name),
      ["Sign 1/3", "Sign 2/3", "Sign 3/3"],
    );
  });
});

describe("the pictures on the pieces", () => {
  // A white picture of 100 × 10 pixels.
  const src = `data:image/png;base64,${bytesBase64(
    encodePng({
      width: 100,
      height: 10,
      rgba: new Uint8Array(100 * 10 * 4).fill(255),
    }),
  )}`;
  const photo = {
    id: "photo",
    name: "Photo",
    kind: "image",
    width: 500,
    height: 50,
    src,
    transform: [1, 0, 0, 1, 50, 100],
  };
  const document = drawing({
    cut: [large],
    "engrave-raster": [
      photo,
      {
        ...photo,
        id: "small",
        name: "Small",
        width: 40,
        height: 4,
        transform: [1, 0, 0, 1, 20, 20],
      },
    ],
  });

  it("are cut to what each shows, at whole pixels, and gone where nothing is left of them", async () => {
    const made = splitEdit(
      document,
      splitPlan(document, "sign", ask({ joint: "straight" })),
    );
    assert.deepEqual(
      made.pictures.map(({ name, area }) => [name, area]),
      [
        ["Sign 1/2", { x: 0, y: 0, width: 250, height: 50 }],
        ["Sign 2/2", { x: 250, y: 0, width: 250, height: 50 }],
      ],
    );
    const asked: GeometryRequest[] = [];
    const operations = await cutPictures(
      document,
      made,
      async (request, shown) => {
        asked.push(request);
        const id = request.ids[0] as Id;
        assert.equal(shown.objects[id]?.kind, "image");
        // Nothing of the picture shows on the second piece.
        return request.kind === "clip" && request.name === "Sign 2/2"
          ? null
          : {
              label: request.kind,
              operations: [
                { type: "update-object", id, patch: { name: request.kind } },
              ],
            };
      },
    );
    assert.deepEqual(
      asked.map(({ kind }) => kind),
      ["crop", "clip", "crop", "clip"],
    );
    const after = applyAll(document, [
      ...made.operations,
      ...operations,
    ]).document;
    assert.deepEqual(
      Object.values(after.objects)
        .filter((object): object is Picture => object.kind === "image")
        .map(({ name }) => name)
        .sort(),
      ["Small", "clip"],
    );
    // Its place on the piece is where it lay on the part.
    const [clip] = asked.slice(1) as [
      Extract<GeometryRequest, { kind: "clip" }>,
    ];
    const box = boundsOf(clip.loops);
    const piece = made.pieces[0]?.box;
    assert.ok(box && piece);
    assert.ok(Math.abs(box.x - piece.x - 50) < 1e-3);
    assert.ok(Math.abs(box.y - piece.y - 100) < 1e-3);
  });

  it("stay as large where all of them shows round a tab, and go where the window can't crop them", async () => {
    // A picture of pixels that can't be read, across the knobs of the seam alone.
    const odd = drawing({
      cut: [large],
      "engrave-raster": [
        {
          ...photo,
          src: "data:image/png;base64,AAAA",
          width: 200,
          height: 200,
          transform: [1, 0, 0, 1, 200, 0],
        },
      ],
    });
    const made = splitEdit(
      odd,
      splitPlan(odd, "sign", ask({ moved: { 1: 300 } })),
    );
    const [first, second] = made.pictures;
    assert.ok((first?.area?.width ?? 0) > 100);
    assert.equal(second?.area?.x, 100);
    const operations = await cutPictures(odd, made, async () => null);
    assert.deepEqual(
      operations.map(({ type }) => type),
      ["remove-object", "remove-object"],
    );
    // One whose every edge shows beside a knob isn't cropped, only cleared.
    const round = drawing({
      cut: [large],
      "engrave-raster": [
        {
          ...photo,
          width: 20,
          height: 200,
          transform: [1, 0, 0, 1, 290, 0],
        },
      ],
    });
    const { pictures } = splitEdit(
      round,
      splitPlan(round, "sign", ask({ moved: { 1: 300 } })),
    );
    assert.deepEqual(
      pictures.map(({ area }) => area === null),
      [true, false],
    );
    const whole = await cutPictures(
      odd,
      {
        ...made,
        pictures: [{ ...(first as NonNullable<typeof first>), area: null }],
      },
      async (request) => {
        assert.equal(request.kind, "clip");
        return { label: "", operations: [] };
      },
    );
    assert.deepEqual(whole, []);
  });
});

describe("the kerf of pieces", () => {
  it("is kept by their groups, named where the design takes another, and tested before the first cut", () => {
    const { after } = split(drawing({ cut: [large] }), "sign", { kerf: 0.15 });
    const { left, changes } = kerfPlan(after, 0.2);
    assert.deepEqual(changes, []);
    assert.deepEqual(
      left.map(({ kind, name, reason }) => [kind, name, reason]),
      [["piece", "Sign", "piece"]],
    );
    assert.match(left[0]?.why ?? "", /its 2 pieces make up for 0\.15 mm/);
    assert.deepEqual(kerfPlan(after, 0.15).left, []);
    assert.deepEqual(kerfFits(after), Object.keys(after.groups ?? {}));
    const glued = split(drawing({ cut: [large] }), "sign", {
      joint: "straight",
    }).after;
    assert.deepEqual(kerfFits(glued), []);
    assert.throws(
      () =>
        applyAll(after, [
          {
            type: "add-group",
            group: {
              id: "wrong",
              name: "Wrong",
              piece: { of: "", number: 3, count: 2, joint: "puzzle", kerf: 0 },
            },
          },
        ]),
      /The piece of the group wrong is wrong: it names the part/,
    );
    assert.match(pieceProblem(null) ?? "", /one of puzzle, dovetail/);
  });
});
