import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import {
  History,
  historyList,
  type Transaction,
} from "../src/shared/document/history.ts";
import { changedSince } from "../src/shared/document/lineage.ts";
import {
  checkObject,
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  FORMAT_VERSION,
  IDENTITY,
  type Layer,
  layerHolding,
  noSuchLayer,
  objectOf,
  processLayer,
  processOf,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

const common = {
  name: "",
  transform: IDENTITY,
  style: DEFAULT_STYLE,
  process: null,
};

function rect(id: string, extra: Partial<DrawObject> = {}): DrawObject {
  return {
    ...common,
    id,
    kind: "rect",
    width: 10,
    height: 5,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

const SAMPLES: DrawObject[] = [
  rect("r"),
  { ...common, id: "e", kind: "ellipse", radiusX: 3, radiusY: 2 },
  { ...common, id: "p", kind: "path", d: "M 0 0 L 10 10" },
  {
    ...common,
    id: "t",
    kind: "text",
    text: "Hi",
    fontFamily: "Inter",
    fontSize: 4,
  },
];

function layer(id: string, extra: Partial<Layer> = {}): Layer {
  return {
    id,
    name: id,
    visible: true,
    locked: false,
    process: "cut",
    objects: [],
    ...extra,
  };
}

/** A document with two layers and the objects r and e on the first. */
function sample(): Document {
  let document = createDocument();
  for (const operation of [
    { type: "add-object", object: SAMPLES[0], layer: "layer-1", index: 0 },
    { type: "add-object", object: SAMPLES[1], layer: "layer-1", index: 1 },
    { type: "add-layer", layer: layer("layer-2"), index: 1 },
  ] as Operation[]) {
    document = apply(document, operation).document;
  }
  return document;
}

/** Applies an operation and its inverse, and checks that nothing changed. */
function roundTrip(document: Document, operation: Operation): Document {
  const { document: changed, inverse } = apply(document, operation);
  assert.deepEqual(apply(changed, inverse).document, document);
  return changed;
}

function refuses(
  document: Document,
  operation: Operation,
  message: RegExp,
): void {
  assert.throws(
    () => apply(document, operation),
    (error: unknown) => {
      assert.ok(error instanceof DocumentError);
      assert.match(error.message, message);
      return true;
    },
  );
}

describe("createDocument", () => {
  it("starts with one empty layer in mm, on A4 unless named", () => {
    const document = createDocument();
    assert.equal(document.version, FORMAT_VERSION);
    assert.equal(document.units, "mm");
    assert.deepEqual(document.artboard, { width: 210, height: 297 });
    assert.equal(document.layers.length, 1);
    assert.deepEqual(createDocument({ width: 400, height: 300 }).artboard, {
      width: 400,
      height: 300,
    });
  });

  it("refuses an artboard without an area", () => {
    assert.throws(
      () => createDocument({ width: 0, height: 10 }),
      /width of the artboard is 0; it takes a positive/,
    );
    assert.throws(
      () => createDocument({ width: 10, height: Number.NaN }),
      /height of the artboard is NaN/,
    );
  });
});

describe("the objects", () => {
  it("takes every kind, with the process of its layer or its own", () => {
    let document = createDocument();
    SAMPLES.forEach((object, index) => {
      document = roundTrip(document, {
        type: "add-object",
        object,
        layer: "layer-1",
        index,
      });
    });
    assert.equal(processOf(document, "r"), "none");
    document = roundTrip(document, {
      type: "update-object",
      id: "r",
      patch: { process: "engrave-raster" },
    });
    assert.equal(processOf(document, "r"), "engrave-raster");
    assert.equal(layerHolding(document, "t").id, "layer-1");
  });

  it("says what is wrong with an object", () => {
    const document = createDocument();
    const add = (object: unknown) =>
      ({ type: "add-object", object, layer: "layer-1", index: 0 }) as Operation;
    refuses(document, add(rect("")), /An object needs an id/);
    refuses(
      document,
      add(rect("x", { transform: [1, 0, 0, 1, 0] as never })),
      /six finite numbers/,
    );
    refuses(
      document,
      add(rect("x", { transform: [1, 0, 0, 1, 0, Number.POSITIVE_INFINITY] })),
      /six finite/,
    );
    refuses(
      document,
      add(rect("x", { style: { ...DEFAULT_STYLE, fill: "red" } })),
      /fill of the object x is red/,
    );
    refuses(
      document,
      add(rect("x", { style: { ...DEFAULT_STYLE, stroke: 3 as never } })),
      /stroke of the object x/,
    );
    refuses(
      document,
      add(rect("x", { style: { ...DEFAULT_STYLE, strokeWidth: -1 } })),
      /non-negative number of mm/,
    );
    refuses(
      document,
      add(rect("x", { process: "melt" as never })),
      /process of the object x is melt.*or null/,
    );
    refuses(
      document,
      add(rect("x", { width: 0 } as never)),
      /width of the object x is 0/,
    );
    refuses(
      document,
      add(rect("x", { height: "5" } as never)),
      /height of the object x is 5/,
    );
    refuses(
      document,
      add(rect("x", { cornerRadius: -2 } as never)),
      /corner radius/,
    );
    refuses(
      document,
      add({ ...SAMPLES[1], id: "x", radiusX: 0 }),
      /horizontal radius/,
    );
    refuses(
      document,
      add({ ...SAMPLES[1], id: "x", radiusY: -1 }),
      /vertical radius/,
    );
    refuses(
      document,
      add({ ...SAMPLES[2], id: "x", d: "L 1 1" }),
      /starts with a move/,
    );
    refuses(
      document,
      add({ ...SAMPLES[3], id: "x", fontSize: 0 }),
      /size of the font/,
    );
    refuses(
      document,
      add({ ...SAMPLES[3], id: "x", fontFamily: "" }),
      /needs a font family/,
    );
  });

  it("refuses an id twice, a missing layer and an index outside the layer", () => {
    const document = sample();
    refuses(
      document,
      { type: "add-object", object: rect("r"), layer: "layer-1", index: 0 },
      /has an object r already/,
    );
    refuses(
      document,
      { type: "add-object", object: rect("x"), layer: "nope", index: 0 },
      /has no layer nope/,
    );
    refuses(
      document,
      { type: "add-object", object: rect("x"), layer: "layer-1", index: 3 },
      /index 3 .* 0 to 2/,
    );
    refuses(
      document,
      { type: "add-object", object: rect("x"), layer: "layer-1", index: 0.5 },
      /index 0.5/,
    );
  });

  it("removes, updates and moves an object, and undoes each", () => {
    const document = sample();
    assert.deepEqual(
      roundTrip(document, { type: "remove-object", id: "r" }).layers[0]
        ?.objects,
      ["e"],
    );
    const updated = roundTrip(document, {
      type: "update-object",
      id: "r",
      patch: { width: 20, name: "Box" },
    });
    assert.equal((updated.objects.r as { width: number }).width, 20);
    const moved = roundTrip(document, {
      type: "move-object",
      id: "r",
      layer: "layer-2",
      index: 0,
    });
    assert.deepEqual(
      moved.layers.map((each) => each.objects),
      [["e"], ["r"]],
    );
    const reordered = roundTrip(document, {
      type: "move-object",
      id: "r",
      layer: "layer-1",
      index: 1,
    });
    assert.deepEqual(reordered.layers[0]?.objects, ["e", "r"]);
  });

  it("says what an update or a move can't do", () => {
    const document = sample();
    refuses(
      document,
      { type: "remove-object", id: "nope" },
      /has no object nope/,
    );
    refuses(
      document,
      { type: "update-object", id: "r", patch: { id: "s" } },
      /can't change its id/,
    );
    refuses(
      document,
      { type: "update-object", id: "r", patch: { kind: "path" } },
      /can't change its kind/,
    );
    refuses(
      document,
      { type: "update-object", id: "r", patch: { radiusX: 2 } },
      /kind rect has no radiusX/,
    );
    refuses(
      document,
      { type: "update-object", id: "r", patch: { width: -1 } },
      /width of the object r is -1/,
    );
    refuses(
      document,
      { type: "move-object", id: "r", layer: "layer-2", index: 1 },
      /index 1 .* 0 to 0/,
    );
    refuses(
      document,
      { type: "move-object", id: "r", layer: "layer-1", index: 2 },
      /index 2 .* 0 to 1/,
    );
  });

  it("finds the layer of each object of a large drawing at once, the first that names it", () => {
    const base = createDocument();
    const ids = Array.from({ length: 20_000 }, (_, at) => `o${at}`);
    // Each layer counts how often its list of objects is read.
    let reads = 0;
    const counted = (layer: Layer, objects: string[]): Layer =>
      Object.defineProperty({ ...layer }, "objects", {
        enumerable: true,
        get: () => {
          reads += 1;
          return objects;
        },
      });
    const large: Document = {
      ...base,
      layers: [
        counted(base.layers[0] as Layer, ids.slice(0, 10_000)),
        counted({ ...(base.layers[0] as Layer), id: "layer-2" }, [
          ...ids.slice(10_000),
          "o0",
        ]),
      ],
      objects: Object.fromEntries(ids.map((id) => [id, rect(id)])),
    };
    const held = ids.map((id) => layerHolding(large, id).id);
    assert.equal(held[0], "layer-1");
    assert.equal(held[9_999], "layer-1");
    assert.equal(held[10_000], "layer-2");
    // Each list once for all objects, where a search read them for each object.
    assert.equal(reads, 2);
    // A step that moves an object gives a new list of layers, and the layer anew.
    const moved = applyAll(large, [
      { type: "move-object", id: "o1", layer: "layer-2", index: 0 },
    ]).document;
    assert.equal(layerHolding(moved, "o1").id, "layer-2");
    assert.equal(layerHolding(large, "o1").id, "layer-1");
  });

  it("checks an object once, as objects never change, and undo brings back the same", () => {
    let reads = 0;
    const src = `data:image/png;base64,${"A".repeat(1_000)}`;
    const picture = {
      ...common,
      id: "p",
      kind: "image",
      width: 10,
      height: 10,
      get src() {
        reads += 1;
        return src;
      },
    } as unknown as DrawObject;
    checkObject(picture);
    const first = reads;
    assert.ok(first > 0);
    checkObject(picture);
    assert.equal(reads, first);
    // A step that removes the picture, undone, puts back the very object, unread.
    let document = applyAll(createDocument(), [
      { type: "add-object", object: picture, layer: "layer-1", index: 0 },
    ]).document;
    const removed = applyAll(document, [{ type: "remove-object", id: "p" }]);
    reads = 0;
    document = applyAll(removed.document, removed.inverses).document;
    assert.equal(document.objects.p, picture);
    assert.equal(reads, 0);
    // A copy is another object, and checked.
    assert.throws(
      () =>
        checkObject({
          ...picture,
          src: "data:image/gif;base64,AAAA",
        } as DrawObject),
      /is a data URL of PNG or JPEG/,
    );
  });

  it("copies a record of the objects in its order, an id __proto__ as an object", () => {
    const base = applyAll(createDocument(), [
      { type: "add-object", object: rect("7"), layer: "layer-1", index: 0 },
      { type: "add-object", object: rect("a"), layer: "layer-1", index: 1 },
    ]).document;
    // No operation adds one, but a record may hold it as an own key.
    const objects = { ...base.objects };
    Object.defineProperty(objects, "__proto__", {
      value: rect("__proto__"),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const document = { ...base, objects } as Document;
    const moved = applyAll(document, [
      { type: "update-object", id: "a", patch: { name: "moved" } },
    ]).document;
    assert.deepEqual(Object.keys(moved.objects), ["7", "a", "__proto__"]);
    assert.equal(Object.getPrototypeOf(moved.objects), Object.prototype);
    assert.equal(
      Object.getOwnPropertyDescriptor(moved.objects, "__proto__")?.value,
      Object.getOwnPropertyDescriptor(document.objects, "__proto__")?.value,
    );
    assert.equal(moved.objects["7"], document.objects["7"]);
  });

  it("finds no object or group of Object.prototype by a key such as constructor", () => {
    const document = applyAll(createDocument(), [
      { type: "add-group", group: { id: "g", name: "G" } },
    ]).document;
    for (const id of ["constructor", "__proto__", "toString"]) {
      assert.throws(() => objectOf(document, id), /has no object/);
      assert.throws(
        () =>
          apply(document, {
            type: "update-group",
            id,
            patch: { name: "hostile" },
          }),
        /has no group/,
      );
      assert.throws(
        () => apply(document, { type: "remove-group", id }),
        /has no group/,
      );
    }
    assert.equal(Object.hasOwn(Object.prototype, "name"), false);
    assert.equal(({} as { name?: string }).name, undefined);
  });

  it("adds an object or a group whose id is a key of Object.prototype as its own", () => {
    const { document } = applyAll(createDocument(), [
      {
        type: "add-object",
        object: rect("constructor"),
        layer: "layer-1",
        index: 0,
      },
      { type: "add-group", group: { id: "toString", name: "T" } },
    ]);
    assert.ok(Object.hasOwn(document.objects, "constructor"));
    assert.equal(objectOf(document, "constructor").id, "constructor");
    assert.ok(Object.hasOwn(document.groups ?? {}, "toString"));
    assert.equal(Object.prototype.constructor, Object);
    assert.equal(typeof Object.prototype.toString, "function");
    // Each is there once: a second one is refused.
    assert.throws(
      () =>
        apply(document, {
          type: "add-object",
          object: rect("constructor"),
          layer: "layer-1",
          index: 0,
        }),
      /has an object constructor already/,
    );
    assert.throws(
      () =>
        apply(document, {
          type: "add-group",
          group: { id: "toString", name: "Again" },
        }),
      /has a group or object toString already/,
    );
  });

  it("finds no layer of an object that no layer holds", () => {
    const broken = { ...createDocument(), objects: { x: rect("x") } };
    assert.throws(
      () => layerHolding(broken, "x"),
      /No layer holds the object x/,
    );
    assert.throws(() => processOf(broken, "x"), /No layer holds/);
  });
});

describe("the layers", () => {
  it("names the layers that there are where a call names one that isn't", () => {
    const document = sample();
    assert.equal(
      noSuchLayer(document, "layer-9").message,
      `The document has no layer layer-9. Its layers: ${document.layers
        .map((each) => `${each.id} (${each.name})`)
        .join(", ")}.`,
    );
    assert.equal(
      noSuchLayer({ ...document, layers: [] }, "layer-1").message,
      "The document has no layer layer-1. It has no layers.",
    );
  });

  it("adds, updates, moves and removes a layer, and undoes each", () => {
    const document = sample();
    const added = roundTrip(document, {
      type: "add-layer",
      layer: layer("top", { process: "score" }),
      index: 2,
    });
    assert.deepEqual(
      added.layers.map((each) => each.id),
      ["layer-1", "layer-2", "top"],
    );
    const hidden = roundTrip(document, {
      type: "update-layer",
      id: "layer-1",
      patch: { visible: false, process: "engrave-vector" },
    });
    assert.equal(hidden.layers[0]?.visible, false);
    const moved = roundTrip(document, {
      type: "move-layer",
      id: "layer-1",
      index: 1,
    });
    assert.deepEqual(
      moved.layers.map((each) => each.id),
      ["layer-2", "layer-1"],
    );
    assert.equal(
      roundTrip(document, { type: "remove-layer", id: "layer-2" }).layers
        .length,
      1,
    );
  });

  it("gives new work the top layer of its process that shows and is free, else a new one", () => {
    const document = applyAll(createDocument(), [
      { type: "add-layer", index: 1, layer: layer("cut-1") },
      { type: "add-layer", index: 2, layer: layer("cut-2") },
      { type: "add-layer", index: 3, layer: layer("cut-3") },
      ...["cut-1", "cut-2", "cut-3"].map(
        (id): Operation => ({
          type: "update-layer",
          id,
          patch: { process: "cut" },
        }),
      ),
      { type: "update-layer", id: "cut-3", patch: { visible: false } },
      { type: "update-layer", id: "cut-2", patch: { locked: true } },
    ]).document;
    const made = processLayer(document, "cut", "Jig");
    assert.deepEqual([made.layer.id, made.added], ["cut-1", false]);
    // On a hidden one nobody would see it, and no export takes it.
    const hidden = applyAll(document, [
      { type: "update-layer", id: "cut-1", patch: { visible: false } },
    ]).document;
    const { layer: fresh, added } = processLayer(hidden, "cut", "Jig");
    assert.deepEqual(
      [added, fresh.id, fresh.name, fresh.process, fresh.visible],
      [true, "layer-2", "Jig", "cut", true],
    );
  });

  it("says what a layer can't do", () => {
    const document = sample();
    refuses(
      document,
      { type: "add-layer", layer: layer(""), index: 0 },
      /A layer needs an id/,
    );
    refuses(
      document,
      { type: "add-layer", layer: layer("layer-2"), index: 0 },
      /has a layer layer-2 already/,
    );
    refuses(
      document,
      { type: "add-layer", layer: layer("x", { objects: ["r"] }), index: 0 },
      /starts empty/,
    );
    refuses(
      document,
      {
        type: "add-layer",
        layer: layer("x", { process: "glue" as never }),
        index: 0,
      },
      /it takes one of cut/,
    );
    refuses(
      document,
      { type: "add-layer", layer: layer("x"), index: 3 },
      /index 3/,
    );
    refuses(
      document,
      { type: "remove-layer", id: "layer-1" },
      /holds 2 object\(s\)/,
    );
    refuses(
      createDocument(),
      { type: "remove-layer", id: "layer-1" },
      /the last one/,
    );
    refuses(
      document,
      { type: "update-layer", id: "layer-1", patch: { objects: [] } as never },
      /can't change its objects/,
    );
    refuses(
      document,
      {
        type: "update-layer",
        id: "layer-1",
        patch: { process: null } as never,
      },
      /process of the layer layer-1 is null/,
    );
    refuses(
      document,
      { type: "move-layer", id: "layer-1", index: 2 },
      /index 2 .* 0 to 1/,
    );
    refuses(
      document,
      { type: "update-layer", id: "nope", patch: {} },
      /has no layer nope/,
    );
  });
});

describe("the artboard", () => {
  it("changes its size and undoes it, never to nothing", () => {
    const document = sample();
    assert.deepEqual(
      roundTrip(document, {
        type: "set-artboard",
        artboard: { width: 300, height: 200 },
      }).artboard,
      {
        width: 300,
        height: 200,
      },
    );
    refuses(
      document,
      { type: "set-artboard", artboard: { width: -3, height: 200 } },
      /width of the artboard is -3/,
    );
  });

  it("takes the id of a machine, and nothing else", () => {
    const document = sample();
    const artboard = { width: 300, height: 200 };
    assert.equal(
      roundTrip(document, {
        type: "set-artboard",
        artboard: { ...artboard, machine: "x1" },
      }).artboard.machine,
      "x1",
    );
    refuses(
      document,
      { type: "set-artboard", artboard: { ...artboard, machine: "X 1" } },
      /The machine of the artboard is X 1; it is the id of a machine/,
    );
  });
});

/** The commands of the property tests, which operationOf makes operations of. */
const COMMAND = fc.oneof(
  fc.record({
    kind: fc.constant("add"),
    layer: fc.nat(3),
    index: fc.nat(4),
    width: fc.double({ min: -1, max: 50, noNaN: true }),
  }),
  fc.record({ kind: fc.constant("remove"), pick: fc.nat(9) }),
  fc.record({
    kind: fc.constant("update"),
    pick: fc.nat(9),
    x: fc.double({ min: -100, max: 100, noNaN: true }),
  }),
  fc.record({
    kind: fc.constant("move"),
    pick: fc.nat(9),
    layer: fc.nat(3),
    index: fc.nat(4),
  }),
  fc.record({ kind: fc.constant("layer"), index: fc.nat(4) }),
  fc.record({ kind: fc.constant("drop-layer"), pick: fc.nat(3) }),
  fc.record({
    kind: fc.constant("move-layer"),
    pick: fc.nat(3),
    index: fc.nat(3),
  }),
  fc.record({ kind: fc.constant("hide"), pick: fc.nat(3) }),
);

/** The operation of a command on a document, the next-th of its run. */
function operationOf(
  document: Document,
  step: typeof COMMAND extends fc.Arbitrary<infer Step> ? Step : never,
  next: number,
): Operation {
  const ids = Object.keys(document.objects);
  const object =
    ids[("pick" in step ? step.pick : 0) % Math.max(ids.length, 1)] ?? "none";
  const layers = document.layers.map((each) => each.id);
  const pickLayer = (n: number) => layers[n % layers.length] as string;
  const operation: Operation =
    step.kind === "add"
      ? {
          type: "add-object",
          object: rect(`n${next}`, { width: step.width } as never),
          layer: pickLayer(step.layer),
          index: step.index,
        }
      : step.kind === "remove"
        ? { type: "remove-object", id: object }
        : step.kind === "update"
          ? {
              type: "update-object",
              id: object,
              patch: { transform: [1, 0, 0, 1, step.x, 0] },
            }
          : step.kind === "move"
            ? {
                type: "move-object",
                id: object,
                layer: pickLayer(step.layer),
                index: step.index,
              }
            : step.kind === "layer"
              ? {
                  type: "add-layer",
                  layer: layer(`l${next}`),
                  index: step.index,
                }
              : step.kind === "drop-layer"
                ? { type: "remove-layer", id: pickLayer(step.pick) }
                : step.kind === "move-layer"
                  ? {
                      type: "move-layer",
                      id: pickLayer(step.pick),
                      index: step.index,
                    }
                  : {
                      type: "update-layer",
                      id: pickLayer(step.pick),
                      patch: { visible: false },
                    };
  return operation;
}

/** The document frozen through and through, so that any change in place throws. */
function deepFrozen<Value>(value: Value): Value {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const each of Object.values(value)) {
      deepFrozen(each);
    }
  }
  return value;
}

describe("applyAll", () => {
  it("applies all or none, with the inverses in the order that undoes them", () => {
    const document = sample();
    const operations: Operation[] = [
      { type: "add-object", object: rect("x"), layer: "layer-2", index: 0 },
      { type: "move-object", id: "x", layer: "layer-1", index: 0 },
    ];
    const { document: changed, inverses } = applyAll(document, operations);
    assert.deepEqual(changed.layers[0]?.objects, ["x", "r", "e"]);
    assert.equal(inverses[0]?.type, "move-object");
    assert.deepEqual(applyAll(changed, inverses).document, document);
    assert.throws(
      () =>
        applyAll(document, [
          ...operations,
          { type: "remove-object", id: "nope" },
        ]),
      DocumentError,
    );
  });

  it("undoes any sequence of operations, also those that it refuses", async () => {
    await fc.assert(
      fc.property(fc.array(COMMAND, { maxLength: 30 }), (commands) => {
        const start = sample();
        let document = start;
        const inverses: Operation[] = [];
        commands.forEach((step, next) => {
          const operation = operationOf(document, step, next);
          try {
            const applied = apply(document, operation);
            document = applied.document;
            inverses.unshift(applied.inverse);
          } catch (error) {
            assert.ok(error instanceof DocumentError, String(error));
          }
        });
        assert.deepEqual(applyAll(document, inverses).document, start);
      }),
    );
  });

  it("applies a run of operations at once as one by one, and changes none of the documents it was given", async () => {
    await fc.assert(
      fc.property(fc.array(COMMAND, { maxLength: 30 }), (commands) => {
        const start = deepFrozen(sample());
        let document = start;
        const taken: Operation[] = [];
        const inverses: Operation[] = [];
        commands.forEach((step, next) => {
          const operation = operationOf(document, step, next);
          try {
            const applied = apply(document, operation);
            document = deepFrozen(applied.document);
            taken.push(operation);
            inverses.unshift(applied.inverse);
          } catch (error) {
            assert.ok(error instanceof DocumentError, String(error));
          }
        });
        // The frozen documents throw at any change in place.
        const together = applyAll(start, taken);
        assert.deepEqual(together.document, document);
        assert.deepEqual(together.inverses, inverses);
        assert.deepEqual(
          Object.keys(together.document.objects),
          Object.keys(document.objects),
        );
        // Each object that the run left alone is the same object.
        for (const [id, object] of Object.entries(together.document.objects)) {
          if (document.objects[id] === start.objects[id]) {
            assert.equal(object, start.objects[id]);
          }
        }
        // A document handed out stays as it was while the next run changes it.
        const twice = applyAll(together.document, inverses);
        assert.deepEqual(twice.document, start);
        assert.deepEqual(together.document, document);
      }),
    );
  });

  it("refuses to remove or move an object that no layer holds", () => {
    const document = sample();
    // A record that holds an object which no layer lists, as no checked document does.
    const stray = {
      ...document,
      objects: { ...document.objects, x: rect("x") },
    } as Document;
    refuses(
      stray,
      { type: "remove-object", id: "x" },
      /No layer holds the object x/,
    );
    refuses(
      stray,
      { type: "move-object", id: "x", layer: "layer-1", index: 0 },
      /No layer holds the object x/,
    );
  });

  it("copies the objects once in a step that adds layers and groups between them", () => {
    const start = sample();
    const names = Array.from({ length: 30 }, (_, at) => `part ${at}`);
    const { document, inverses } = applyAll(
      start,
      names.flatMap((name, at): Operation[] => [
        { type: "add-layer", index: at, layer: layer(name) },
        { type: "add-group", group: { id: `group ${at}`, name } },
        {
          type: "add-object",
          object: rect(name, { group: `group ${at}` }),
          layer: name,
          index: 0,
        },
        { type: "update-layer", id: name, patch: { kerf: 0.1 } },
      ]),
    );
    // A record made by more than sixteen copies tells no more what changed since the first.
    assert.deepEqual(changedSince(start.objects, document.objects), names);
    assert.deepEqual(
      document.layers.slice(0, 30).map((each) => [...each.objects, each.kerf]),
      names.map((name) => [name, 0.1]),
    );
    assert.deepEqual(document.layers.slice(30), start.layers);
    assert.deepEqual(applyAll(document, inverses).document, {
      ...start,
      groups: {},
    });
  });

  it("takes a time in the number of objects of a step, not in its square", () => {
    const many = 20_000;
    const spent = cpuClock();
    const added = applyAll(
      createDocument(),
      Array.from(
        { length: many },
        (_, index): Operation => ({
          type: "add-object",
          object: rect(`Probe ${index}`),
          layer: "layer-1",
          index,
        }),
      ),
    );
    const moved = applyAll(
      added.document,
      Array.from(
        { length: many },
        (_, index): Operation => ({
          type: "update-object",
          id: `Probe ${index}`,
          patch: { transform: [1, 0, 0, 1, 5, 0] },
        }),
      ),
    );
    // Removed from the end, as an undo of the add removes them, and from the start.
    const undone = applyAll(moved.document, added.inverses);
    const removed = applyAll(
      moved.document,
      Array.from(
        { length: many },
        (_, index): Operation => ({
          type: "remove-object",
          id: `Probe ${index}`,
        }),
      ),
    );
    assert.equal(Object.keys(undone.document.objects).length, 0);
    assert.deepEqual(removed.document, undone.document);
    // A run in the square of 20000 took minutes; in their number, well under a second.
    assert.ok(spent() < 5_000);
  });

  it("takes a group away once the run left it empty, and counts its objects as it goes", () => {
    const grouped = applyAll(sample(), [
      { type: "add-group", group: { id: "g", name: "G" } },
      { type: "add-group", group: { id: "h", name: "H" } },
      { type: "update-object", id: "r", patch: { group: "g" } },
    ]).document;
    const gone = (id: string): Operation => ({ type: "remove-group", id });
    const { document, inverses } = applyAll(grouped, [
      gone("h"),
      { type: "add-group", group: { id: "i", name: "I" } },
      { type: "update-object", id: "r", patch: { group: "i" } },
      gone("g"),
      { type: "add-object", object: rect("x"), layer: "layer-1", index: 0 },
      { type: "update-object", id: "x", patch: { group: "i" } },
      { type: "remove-object", id: "r" },
      { type: "update-layer", id: "layer-1", patch: { name: "Front" } },
      { type: "update-object", id: "x", patch: { group: null } },
      gone("i"),
    ]);
    assert.deepEqual(document.groups, {});
    assert.deepEqual(applyAll(document, inverses).document, grouped);
    // One that holds an object, or two that came in the run, stays.
    assert.throws(
      () => applyAll(grouped, [gone("h"), gone("g")]),
      /The group g holds 1 object\(s\); take them out first/,
    );
    assert.throws(
      () =>
        applyAll(grouped, [
          gone("h"),
          {
            type: "add-object",
            object: { ...rect("x"), group: "g" },
            layer: "layer-1",
            index: 0,
          },
          gone("g"),
        ]),
      /holds 2 object/,
    );
  });
});

describe("History", () => {
  const user = { kind: "user" } as const;
  const move: Transaction = {
    label: "Move the box",
    author: user,
    operations: [
      {
        type: "update-object",
        id: "r",
        patch: { transform: [1, 0, 0, 1, 5, 5] },
      },
    ],
  };

  it("undoes and redoes each step as one, and forgets the undone ones after a new step", () => {
    const history = new History(sample());
    const start = history.document;
    assert.equal(history.canUndo, false);
    assert.equal(history.undo(), null);
    assert.equal(history.redo(), null);
    history.commit(move);
    history.commit({
      label: "Add two",
      author: { kind: "agent", client: "Claude Code" },
      operations: [
        { type: "add-object", object: rect("a"), layer: "layer-2", index: 0 },
        { type: "add-object", object: rect("b"), layer: "layer-2", index: 1 },
      ],
    });
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Move the box", "Add two"],
    );
    assert.equal(history.undo(), "Add two");
    assert.equal(history.canRedo, true);
    assert.equal(history.document.layers[1]?.objects.length, 0);
    assert.equal(history.redo(), "Add two");
    assert.deepEqual(history.document.layers[1]?.objects, ["a", "b"]);
    // What a step led to goes and comes with it, however often.
    const newest = history.steps.at(-1);
    assert.ok(newest);
    history.extend(newest, [
      { type: "update-object", id: "a", patch: { name: "Sharp" } },
    ]);
    for (const _time of [1, 2, 3]) {
      history.undo();
      history.redo();
      assert.equal(history.document.objects.a?.name, "Sharp");
    }
    history.undo();
    history.undo();
    assert.deepEqual(history.document, start);
    history.redo();
    history.commit({ label: "Nothing", author: user, operations: [] });
    history.commit({
      label: "Hide",
      author: user,
      operations: [
        { type: "update-layer", id: "layer-1", patch: { visible: false } },
      ],
    });
    assert.equal(history.canRedo, false);
    assert.equal(history.steps.length, 2);
  });

  it("goes back or forward to a step, and lists each with its author", () => {
    const history = new History(sample());
    const start = history.document;
    history.commit(move);
    history.commit({
      label: "Add one",
      author: { kind: "agent", client: "Claude Code" },
      operations: [
        { type: "add-object", object: rect("a"), layer: "layer-2", index: 0 },
      ],
    });
    const after = history.document;
    assert.equal(history.goTo(0), 2);
    assert.deepEqual(history.document, start);
    assert.deepEqual(
      history.undone.map((step) => step.label),
      ["Move the box", "Add one"],
    );
    assert.deepEqual(historyList(history), {
      done: [],
      undone: [
        { label: "Move the box", agent: null },
        { label: "Add one", agent: "Claude Code" },
      ],
    });
    assert.equal(history.goTo(2), 2);
    assert.deepEqual(history.document, after);
    assert.equal(history.goTo(1), 1);
    assert.deepEqual(historyList(history), {
      done: [{ label: "Move the box", agent: null }],
      undone: [{ label: "Add one", agent: "Claude Code" }],
    });
    // Where it is already, or out of reach, nothing moves.
    for (const position of [1, -1, 3, 0.5, Number.NaN]) {
      assert.equal(history.goTo(position), 0);
    }
    assert.equal(history.steps.length, 1);
  });

  it("keeps the document when a step is refused", () => {
    const history = new History(sample());
    const before = history.document;
    assert.throws(
      () =>
        history.commit({
          label: "Broken",
          author: user,
          operations: [
            ...move.operations,
            { type: "remove-object", id: "nope" },
          ],
        }),
      DocumentError,
    );
    assert.equal(history.document, before);
    assert.equal(history.canUndo, false);
  });
});

describe("the revision of the history", () => {
  it("changes with every step, undo, redo and reset, and never comes back", () => {
    const history = new History(welcomeDocument());
    const seen = [history.revision];
    history.commit({
      label: "Hide",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "engrave", patch: { visible: false } },
      ],
    });
    seen.push(history.revision);
    history.commit({
      label: "Nothing",
      author: { kind: "user" },
      operations: [],
    });
    assert.equal(history.revision, seen.at(-1));
    history.undo();
    seen.push(history.revision);
    history.redo();
    seen.push(history.revision);
    history.reset(createDocument());
    seen.push(history.revision);
    assert.equal(new Set(seen).size, seen.length);
    assert.equal(history.canUndo, false);
    assert.equal(history.canRedo, false);
    assert.equal(history.document.layers.length, 1);
    history.undo();
    assert.equal(history.revision, seen.at(-1));
  });
});
