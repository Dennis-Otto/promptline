import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { DocumentFeed } from "../src/main/document-feed.ts";
import {
  DocumentStream,
  FRAME_LATEST,
  framePace,
  type Pace,
  RUN_GAP,
  SLOW_SHOW,
} from "../src/renderer/document-stream.ts";
import { MISSED_BASE } from "../src/shared/document/carried.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import {
  changedFields,
  type DocumentMessage,
  documentPatch,
  idRuns,
  KEPT_TABS,
  KeptDocuments,
  patched,
  runIds,
  SAME_LEAST,
} from "../src/shared/document/patch.ts";
import {
  type NestLook,
  receivedLook,
  type SentLook,
} from "../src/shared/nest-look.ts";

function rect(id: string, x = 0): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 0],
    style: DEFAULT_STYLE,
    process: null,
    width: 10,
    height: 5,
    cornerRadius: 0,
  } as DrawObject;
}

/** A document with the objects of the ids on its one layer, in their order. */
function withObjects(...ids: string[]): Document {
  let document = createDocument();
  const layer = document.layers[0]?.id as string;
  ids.forEach((id, index) => {
    document = apply(document, {
      type: "add-object",
      object: rect(id),
      layer,
      index,
    }).document;
  });
  return document;
}

/** The document after the operations, each on the one before. */
function after(document: Document, ...operations: Operation[]): Document {
  return operations.reduce(
    (at, operation) => apply(at, operation).document,
    document,
  );
}

describe("documentPatch and patched", () => {
  it("gives nothing for the same document, and the same document back", () => {
    const document = withObjects("Probe");
    const patch = documentPatch(document, document);
    assert.deepEqual(patch, {
      keys: Object.keys(document),
      fields: {},
      objects: [],
      removed: [],
    });
    assert.equal(patched(document, patch), document);
  });

  it("carries the objects added, changed and removed, and keeps every other as it was", () => {
    const before = withObjects("a", "b", "c");
    const layer = before.layers[0]?.id as string;
    const changed = after(
      before,
      { type: "update-object", id: "b", patch: { name: "Muster" } },
      { type: "remove-object", id: "c" },
      { type: "add-object", object: rect("d"), layer, index: 0 },
    );
    const patch = documentPatch(before, changed);
    assert.deepEqual(
      patch.objects.map(([id]) => id),
      ["b", "d"],
    );
    assert.deepEqual(patch.removed, ["c"]);
    assert.equal(patch.order, undefined);
    assert.deepEqual(patch.fields, {});
    assert.deepEqual(changedFields(patch), ["layers"]);
    const made = patched(before, patch);
    assert.deepEqual(made, changed);
    assert.deepEqual(Object.keys(made.objects), Object.keys(changed.objects));
    // The object that the step left alone is the same object, which the window's caches know.
    assert.equal(made.objects.a, before.objects.a);
    assert.equal(made.artboard, before.artboard);
  });

  it("gives the order of the objects where the step changed it", () => {
    const before = withObjects("a", "b");
    const layer = before.layers[0]?.id as string;
    // An object taken away and put back comes last in the record of the main process.
    const changed = after(
      before,
      { type: "remove-object", id: "a" },
      { type: "add-object", object: rect("a", 5), layer, index: 0 },
    );
    const patch = documentPatch(before, changed);
    assert.deepEqual(patch.order, ["b", "a"]);
    const made = patched(before, patch);
    assert.deepEqual(Object.keys(made.objects), ["b", "a"]);
    assert.equal(made.objects.b, before.objects.b);
    assert.deepEqual(made, changed);
  });

  it("sends no long text of an object again that the window has, as the pixels of a moved picture", () => {
    const pixels = `data:image/png;base64,${"A".repeat(SAME_LEAST * 4)}`;
    const original = `data:image/png;base64,${"B".repeat(SAME_LEAST)}`;
    const picture = {
      ...rect("p"),
      kind: "image",
      src: pixels,
      original,
      name: "x".repeat(SAME_LEAST),
    } as unknown as DrawObject;
    const layer = createDocument().layers[0]?.id as string;
    const before = after(withObjects("a"), {
      type: "add-object",
      object: picture,
      layer,
      index: 1,
    });
    for (const changed of [
      // A move: steps that keep the order, and a record made elsewhere.
      after(before, {
        type: "update-object",
        id: "p",
        patch: { transform: [1, 0, 0, 1, 7, 0] },
      }),
      {
        ...before,
        objects: {
          ...before.objects,
          p: { ...picture, transform: [1, 0, 0, 1, 7, 0] },
        },
      } as Document,
    ]) {
      const patch = documentPatch(before, changed);
      assert.deepEqual(patch.same, [["p", ["name", "src", "original"]]]);
      assert.ok(JSON.stringify(patch).length < 2_000);
      const made = patched(before, patch);
      assert.deepEqual(made, changed);
      assert.deepEqual(
        Object.keys(made.objects.p as DrawObject),
        Object.keys(changed.objects.p as DrawObject),
      );
    }
    // A picture of new pixels sends them; one added sends all.
    const repainted = after(before, {
      type: "update-object",
      id: "p",
      patch: { src: `data:image/png;base64,${"C".repeat(SAME_LEAST)}` },
    });
    const patch = documentPatch(before, repainted);
    assert.deepEqual(patch.same, [["p", ["name", "original"]]]);
    assert.deepEqual(patched(before, patch), repainted);
    const added = documentPatch(withObjects("a"), before);
    assert.equal(added.same, undefined);
    const sentPicture = added.objects.find(([id]) => id === "p")?.[1];
    assert.ok((sentPicture as { src: string } | undefined)?.src === pixels);
  });

  it("puts an object of the id __proto__ as an object, never as the prototype", () => {
    // No operation adds one, but a record may hold it as an own key.
    const before = withObjects("a");
    const objects = { ...before.objects };
    Object.defineProperty(objects, "__proto__", {
      value: rect("__proto__"),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    const changed = { ...before, objects } as Document;
    const made = patched(before, documentPatch(before, changed));
    assert.ok(Object.hasOwn(made.objects, "__proto__"));
    assert.equal(Object.getPrototypeOf(made.objects), Object.prototype);
    assert.deepEqual(Object.keys(made.objects), ["a", "__proto__"]);
  });

  it("follows the fields of the document that a step adds, takes away or reorders", () => {
    const before = withObjects("a");
    const { artboard, ...rest } = before;
    // A field taken away, and the same fields in another order.
    const without = rest as unknown as Document;
    const lessPatch = documentPatch(before, without);
    assert.deepEqual(lessPatch.fields, {});
    const less = patched(before, lessPatch);
    assert.notEqual(less, before);
    assert.deepEqual(Object.keys(less), Object.keys(without));
    const reordered = { artboard, ...rest } as Document;
    const again = patched(before, documentPatch(before, reordered));
    assert.notEqual(again, before);
    assert.deepEqual(Object.keys(again), Object.keys(reordered));
    // A field that only the later one has.
    const more = { ...before, guides: [] } as unknown as Document;
    const morePatch = documentPatch(before, more);
    assert.deepEqual(morePatch.fields, { guides: [] });
    assert.deepEqual(patched(before, morePatch), more);
  });

  it("makes the document after any run of steps from the one before", async () => {
    const step = fc.oneof(
      fc.record({
        kind: fc.constant("add"),
        id: fc.constantFrom("a", "b", "c", "d", "7"),
      }),
      fc.record({
        kind: fc.constant("remove"),
        id: fc.constantFrom("a", "b", "c", "d", "7"),
      }),
      fc.record({
        kind: fc.constant("move"),
        id: fc.constantFrom("a", "b", "c", "d", "7"),
        x: fc.integer({ min: -5, max: 5 }),
      }),
    );
    await fc.assert(
      fc.property(fc.array(step, { maxLength: 12 }), (steps) => {
        const before = withObjects("a", "b");
        let document = before;
        const layer = document.layers[0]?.id as string;
        for (const each of steps) {
          const there = Object.hasOwn(document.objects, each.id);
          if (each.kind === "add" && !there) {
            document = apply(document, {
              type: "add-object",
              object: rect(each.id),
              layer,
              index: 0,
            }).document;
          } else if (each.kind === "remove" && there) {
            document = apply(document, {
              type: "remove-object",
              id: each.id,
            }).document;
          } else if (each.kind === "move" && there) {
            document = apply(document, {
              type: "update-object",
              id: each.id,
              patch: { transform: [1, 0, 0, 1, "x" in each ? each.x : 0, 0] },
            }).document;
          }
        }
        const made = patched(before, documentPatch(before, document));
        assert.deepEqual(made, document);
        assert.deepEqual(
          Object.keys(made.objects),
          Object.keys(document.objects),
        );
        for (const [id, object] of Object.entries(made.objects)) {
          if (document.objects[id] === before.objects[id]) {
            assert.equal(object, before.objects[id]);
          }
        }
      }),
    );
  });
});

describe("documentPatch of steps that each run several operations", () => {
  it("makes the document after any runs, also where an object comes back as it was", async () => {
    const ids = ["a", "b", "c", "d", "7"] as const;
    const step = fc.record({
      kind: fc.constantFrom("add", "remove", "move", "back"),
      id: fc.constantFrom(...ids),
      x: fc.integer({ min: -5, max: 5 }),
      // Whether the run of operations ends after this one.
      ends: fc.boolean(),
    });
    await fc.assert(
      fc.property(
        fc.array(step, { maxLength: 16 }),
        fc.boolean(),
        (steps, early) => {
          const first = withObjects("a", "b", "c");
          const layer = first.layers[0]?.id as string;
          // The patch from a document that a run made before as well as from the first.
          let before = first;
          let document = first;
          const present = new Map(Object.entries(first.objects));
          const gone = new Map<string, DrawObject>();
          let run: Operation[] = [];
          const flush = () => {
            document = applyAll(document, run).document;
            run = [];
            if (early && before === first) {
              before = document;
            }
          };
          for (const each of steps) {
            const object = present.get(each.id);
            const back = gone.get(each.id);
            if (each.kind === "add" && !object) {
              const added = rect(each.id, each.x);
              run.push({ type: "add-object", object: added, layer, index: 0 });
              present.set(each.id, added);
            } else if (each.kind === "back" && !object && back) {
              run.push({ type: "add-object", object: back, layer, index: 0 });
              present.set(each.id, back);
            } else if (each.kind === "remove" && object) {
              run.push({ type: "remove-object", id: each.id });
              present.delete(each.id);
              gone.set(each.id, object);
            } else if (each.kind === "move" && object) {
              const moved = {
                ...object,
                transform: [1, 0, 0, 1, each.x, 1],
              } as DrawObject;
              run.push({
                type: "update-object",
                id: each.id,
                patch: { transform: moved.transform },
              });
              present.set(each.id, moved);
            }
            if (each.ends) {
              flush();
            }
          }
          flush();
          const patch = documentPatch(before, document);
          const made = patched(before, patch);
          assert.deepEqual(made, document);
          assert.deepEqual(
            Object.keys(made.objects),
            Object.keys(document.objects),
          );
          // The same as the patch of a record that no step made, compared whole.
          const whole = documentPatch(before, {
            ...document,
            objects: { ...document.objects },
          });
          assert.deepEqual(new Map(patch.objects), new Map(whole.objects));
          assert.deepEqual(
            [...patch.removed].sort(),
            [...whole.removed].sort(),
          );
        },
      ),
      { numRuns: 400 },
    );
  });
});

/** A layer of its own, empty. */
function layerNamed(id: string): Layer {
  return {
    id,
    name: id,
    visible: true,
    locked: false,
    process: "none",
    objects: [],
  };
}

describe("the layers of a patch", () => {
  it("sends a step of one object on a layer of thousands as the runs of that layer, the others by their place", () => {
    const ids = Array.from({ length: 5000 }, (_, at) => `part-${at}`);
    const empty = createDocument();
    const before = {
      ...empty,
      layers: [
        layerNamed("under"),
        { ...(empty.layers[0] as Layer), objects: ids },
        layerNamed("top"),
      ],
      objects: Object.fromEntries(ids.map((id) => [id, rect(id)])),
    } as Document;
    const added = after(before, {
      type: "add-object",
      object: rect("new"),
      layer: "layer-1",
      index: 2500,
    });
    const patch = documentPatch(before, added);
    assert.deepEqual(patch.fields, {});
    assert.deepEqual(changedFields(patch), ["layers"]);
    assert.deepEqual(patch.layers, [
      0,
      {
        from: 1,
        layer: {
          ...(added.layers[1] as Layer),
          objects: [[0, 2500], "new", [2500, 2500]],
        },
      },
      2,
    ]);
    // A few hundred bytes, where the layers whole were all 5,000 ids.
    assert.ok(JSON.stringify(patch).length < 1000);
    const made = patched(before, structuredClone(patch));
    assert.deepEqual(made, added);
    assert.equal(JSON.stringify(made), JSON.stringify(added));
    // The layers that the step left alone are the very layers that the window has.
    assert.equal(made.layers[0], before.layers[0]);
    assert.equal(made.layers[2], before.layers[2]);
    // One taken away, and the layers moved.
    const removed = after(added, { type: "remove-object", id: "part-7" });
    assert.deepEqual(
      (
        (documentPatch(added, removed).layers ?? [])[1] as {
          layer: Layer;
        }
      ).layer.objects,
      [
        [0, 7],
        [8, 4993],
      ],
    );
    const moved = after(removed, { type: "move-layer", id: "top", index: 0 });
    const movedPatch = documentPatch(removed, moved);
    assert.deepEqual(movedPatch.layers, [2, 0, 1]);
    assert.equal(patched(removed, movedPatch).layers[1], removed.layers[0]);
  });

  it("sends a layer whole that is new, or whose runs are no fewer than its ids, and all whole as a field where none was there before", () => {
    const before = withObjects("a", "b");
    // A list of the layer anew in another order: no run is longer than one.
    const turned = {
      ...before,
      layers: [
        { ...(before.layers[0] as Layer), objects: ["b", "a"] },
        layerNamed("new"),
      ],
    } as Document;
    const patch = documentPatch(before, turned);
    assert.deepEqual(patch.layers, [
      { layer: turned.layers[0] },
      { layer: turned.layers[1] },
    ]);
    assert.deepEqual(patched(before, patch), turned);
    // Every layer new: the field, as a patch always sent it.
    const others = { ...before, layers: [layerNamed("x")] } as Document;
    const otherPatch = documentPatch(before, others);
    assert.equal(otherPatch.layers, undefined);
    assert.deepEqual(otherPatch.fields, { layers: others.layers });
    assert.deepEqual(changedFields(otherPatch), ["layers"]);
    assert.deepEqual(patched(before, otherPatch), others);
    // A document without its list of layers before, or after.
    const without = { ...before, layers: undefined } as unknown as Document;
    assert.deepEqual(documentPatch(without, before).fields, {
      layers: before.layers,
    });
    assert.equal(documentPatch(before, without).layers, undefined);
  });

  it("gives the ids of any list by its runs on the list before", async () => {
    const ids = fc.uniqueArray(fc.constantFrom(..."abcdefghijklmnop"), {
      maxLength: 16,
    });
    await fc.assert(
      fc.property(ids, ids, (before, later) => {
        const runs = idRuns(before, later);
        assert.deepEqual(runIds(runs, before), later);
        // No two runs that follow each other in the list before.
        for (let at = 1; at < runs.length; at += 1) {
          const [one, two] = [runs[at - 1], runs[at]];
          if (typeof one === "object" && typeof two === "object") {
            assert.notEqual(one[0] + one[1], two[0]);
          }
        }
      }),
      { numRuns: 1000 },
    );
    assert.deepEqual(idRuns(["a", "b", "c"], ["a", "b", "c"]), [[0, 3]]);
    assert.deepEqual(idRuns([], []), []);
    assert.deepEqual(idRuns(["a", "b", "c", "d"], ["a", "d", "b", "c"]), [
      [0, 1],
      [3, 1],
      [1, 2],
    ]);
  });

  it("makes the document after any run of steps on objects and layers, as the layers whole made it", async () => {
    const layers = ["layer-1", "two", "three"] as const;
    const ids = ["a", "b", "c", "d", "e", "f"] as const;
    const step = fc.record({
      kind: fc.constantFrom(
        "add",
        "remove",
        "move",
        "to-layer",
        "add-layer",
        "remove-layer",
        "update-layer",
        "move-layer",
      ),
      id: fc.constantFrom(...ids),
      layer: fc.constantFrom(...layers),
      index: fc.nat({ max: 8 }),
      ends: fc.boolean(),
    });
    await fc.assert(
      fc.property(fc.array(step, { maxLength: 20 }), (steps) => {
        const before = after(
          withObjects("a", "b", "c"),
          { type: "add-layer", layer: layerNamed("two"), index: 1 },
          {
            type: "add-object",
            object: rect("d"),
            layer: "two",
            index: 0,
          },
        );
        let document = before;
        let run: Operation[] = [];
        const flush = () => {
          document = applyAll(document, run).document;
          run = [];
        };
        for (const each of steps) {
          // Each operation on the document so far, where it applies.
          const now =
            run.length > 0 ? applyAll(document, run).document : document;
          const layer = now.layers.find((one) => one.id === each.layer);
          const holder = now.layers.find((one) =>
            one.objects.includes(each.id),
          );
          let operation: Operation | null = null;
          if (each.kind === "add" && !holder && layer) {
            operation = {
              type: "add-object",
              object: rect(each.id, each.index),
              layer: layer.id,
              index: Math.min(each.index, layer.objects.length),
            };
          } else if (each.kind === "remove" && holder) {
            operation = { type: "remove-object", id: each.id };
          } else if (each.kind === "move" && holder) {
            operation = {
              type: "move-object",
              id: each.id,
              layer: holder.id,
              index: Math.min(each.index, holder.objects.length - 1),
            };
          } else if (each.kind === "to-layer" && holder && layer) {
            operation = {
              type: "move-object",
              id: each.id,
              layer: layer.id,
              index: Math.min(
                each.index,
                layer.objects.length - (layer === holder ? 1 : 0),
              ),
            };
          } else if (each.kind === "add-layer" && !layer) {
            operation = {
              type: "add-layer",
              layer: layerNamed(each.layer),
              index: Math.min(each.index, now.layers.length),
            };
          } else if (
            each.kind === "remove-layer" &&
            layer?.objects.length === 0 &&
            now.layers.length > 1
          ) {
            operation = { type: "remove-layer", id: layer.id };
          } else if (each.kind === "update-layer" && layer) {
            operation = {
              type: "update-layer",
              id: layer.id,
              patch: { visible: !layer.visible },
            };
          } else if (each.kind === "move-layer" && layer) {
            operation = {
              type: "move-layer",
              id: layer.id,
              index: Math.min(each.index, now.layers.length - 1),
            };
          }
          if (operation) {
            run.push(operation);
          }
          if (each.ends) {
            flush();
          }
        }
        flush();
        const patch = documentPatch(before, document);
        // As the window gets it, a copy of what the main process sent.
        const made = patched(before, structuredClone(patch));
        assert.deepEqual(made, document);
        assert.equal(JSON.stringify(made), JSON.stringify(document));
        // The patch as it was, with the layers whole, makes the same document.
        const { layers: _, ...rest } = patch;
        const whole = patched(before, {
          ...rest,
          fields: Object.fromEntries(
            changedFields(patch).map((key) => [
              key,
              (document as unknown as Record<string, unknown>)[key],
            ]),
          ),
        });
        assert.deepEqual(made, whole);
        // A layer that the steps left alone is the very layer before.
        for (const each of made.layers) {
          const was = before.layers.find((one) => one.id === each.id);
          const now = document.layers.find((one) => one.id === each.id);
          if (now === was) {
            assert.equal(each, was);
          }
        }
      }),
      { numRuns: 500 },
    );
  });
});

describe("KeptDocuments", () => {
  it("keeps the last document of the tabs shown last, and of no tab as one of its own", () => {
    const kept = new KeptDocuments();
    const document = createDocument();
    assert.equal(kept.of(1), undefined);
    kept.keep(undefined, document, 1);
    assert.deepEqual(kept.of(undefined), { document, number: 1 });
    for (let tab = 1; tab <= KEPT_TABS; tab += 1) {
      kept.keep(tab, document, tab + 1);
    }
    // The tab of no number was shown longest ago, and went.
    assert.equal(kept.of(undefined), undefined);
    assert.deepEqual(kept.of(1), { document, number: 2 });
    // Shown again, a tab is the last shown.
    kept.keep(1, document, 20);
    kept.keep(KEPT_TABS + 1, document, 21);
    assert.deepEqual(kept.of(1), { document, number: 20 });
    assert.equal(kept.of(2), undefined);
    // A tab that closed leaves its document behind.
    kept.forget(1);
    assert.equal(kept.of(1), undefined);
  });
});

describe("DocumentFeed", () => {
  it("sends a window the first document whole, then what each step changed in it", () => {
    const feed = new DocumentFeed();
    const window = {};
    const first = withObjects("a");
    const layer = first.layers[0]?.id as string;
    const second = after(first, {
      type: "add-object",
      object: rect("b"),
      layer,
      index: 1,
    });
    assert.deepEqual(feed.message(window, first, { tab: 1, revision: 1 }), {
      number: 1,
      tab: 1,
      revision: 1,
      document: first,
    });
    const message = feed.message(window, second, { tab: 1, revision: 2 });
    assert.ok("patch" in message);
    assert.equal(message.base, 1);
    assert.deepEqual(
      message.patch.objects.map(([id]) => id),
      ["b"],
    );
    // Another window gets its first document whole, and with no word of a tab.
    assert.deepEqual(feed.message({}, second), { number: 3, document: second });
  });

  it("patches a tab chosen again on its own last document, and sends it whole where asked", () => {
    const feed = new DocumentFeed();
    const window = {};
    const large = withObjects("a", "b");
    const empty = createDocument();
    feed.message(window, large, { tab: 1 });
    // A new tab has no document before, and goes whole.
    assert.ok("document" in feed.message(window, empty, { tab: 2 }));
    const back = feed.message(window, large, { tab: 1 });
    assert.ok("patch" in back);
    assert.equal(back.base, 1);
    assert.deepEqual(back.patch.objects, []);
    // A window that lost its documents gets the whole one, and patches on it after.
    assert.deepEqual(feed.whole(window, large, { tab: 1 }), {
      number: 4,
      tab: 1,
      document: large,
    });
    assert.ok("document" in feed.message(window, empty, { tab: 2 }));
    assert.deepEqual(feed.whole(window, empty), { number: 6, document: empty });
  });
});

/** A stream whose main process answers with the whole document of the feed. */
function streamed(whole: () => Promise<DocumentMessage>) {
  const shown: [Document, DocumentMessage][] = [];
  const asked: number[] = [];
  const stream = new DocumentStream(
    () => {
      asked.push(asked.length);
      return whole();
    },
    (document, message) => shown.push([document, message]),
  );
  return { stream, shown, asked };
}

describe("the document of a request to the window", () => {
  it("goes as a patch on the last of its tab that the window got, and whole before the first", () => {
    const feed = new DocumentFeed();
    const window = {};
    const first = withObjects("a", "b");
    const layer = first.layers[0]?.id as string;
    const asked = after(first, {
      type: "add-object",
      object: rect("c"),
      layer,
      index: 2,
    });
    assert.deepEqual(feed.carried(window, asked, 1), { document: asked });
    assert.deepEqual(feed.carried(undefined, asked, 1), { document: asked });
    const { stream } = streamed(async () => {
      throw new Error("never asked");
    });
    stream.take(feed.message(window, first, { tab: 1 }));
    const carried = feed.carried(window, asked, 1);
    assert.ok(!("document" in carried));
    assert.deepEqual(
      carried.patch.objects.map(([id]) => id),
      ["c"],
    );
    // The window makes the very document asked, with the objects it had.
    const made = stream.carried(carried);
    assert.deepEqual(made, asked);
    assert.equal(made?.objects.a, first.objects.a);
    assert.equal(stream.carried({ document: asked }), asked);
    // Nothing goes by it: the next step patches the last one sent.
    assert.equal(
      (feed.message(window, asked, { tab: 1 }) as { base?: number }).base,
      1,
    );
    // Of another tab, or after the window lost it, it makes none.
    assert.equal(stream.carried(feed.carried(window, asked, 2)), asked);
    const other = new DocumentFeed();
    other.message(window, first, { tab: 3 });
    other.message(window, first, { tab: 1 });
    assert.equal(stream.carried(other.carried(window, asked, 1)), null);
    stream.forget(1);
    assert.equal(stream.carried(feed.carried(window, asked, 1)), null);
    assert.equal(MISSED_BASE.length > 0, true);
  });
});

describe("DocumentStream", () => {
  it("shows each document as the feed sends it, whole or as a patch on the one of its tab", () => {
    const feed = new DocumentFeed();
    const window = {};
    const { stream, shown, asked } = streamed(async () => {
      throw new Error("never asked");
    });
    const large = withObjects("a", "b");
    const layer = large.layers[0]?.id as string;
    const larger = after(large, {
      type: "add-object",
      object: rect("c"),
      layer,
      index: 2,
    });
    const empty = createDocument();
    for (const [document, tab] of [
      [large, 1],
      [larger, 1],
      [empty, 2],
      [larger, 1],
    ] as const) {
      stream.take(feed.message(window, document, { tab }));
    }
    assert.deepEqual(asked, []);
    assert.deepEqual(
      shown.map(([document]) => document),
      [large, larger, empty, larger],
    );
    // The tab chosen again is the very document that the window had of it.
    assert.equal(shown[3]?.[0], shown[1]?.[0]);
    assert.equal(shown[1]?.[0].objects.a, large.objects.a);
    assert.equal(shown[3]?.[1].tab, 1);
  });

  it("tells of the very document shown again without showing it, as after a save", () => {
    const feed = new DocumentFeed();
    const window = {};
    const shown: Document[] = [];
    const same: DocumentMessage[] = [];
    const stream = new DocumentStream(
      async () => {
        throw new Error("never asked");
      },
      (document) => shown.push(document),
      (message) => same.push(message),
    );
    const first = withObjects("a");
    const second = withObjects("a", "b");
    stream.take(feed.message(window, first, { tab: 1, revision: 1 }));
    // Saved: the same document, its title changed.
    stream.take(feed.message(window, first, { tab: 1, revision: 1 }));
    assert.deepEqual(shown, [first]);
    assert.deepEqual(
      same.map((message) => message.revision),
      [1],
    );
    // Another tab, and back to the first with its document as it was: each shows.
    stream.take(feed.message(window, second, { tab: 2, revision: 1 }));
    stream.take(feed.message(window, first, { tab: 1, revision: 1 }));
    assert.deepEqual(shown, [first, second, first]);
    // The same document in another tab, as a copy of a tab, shows there.
    stream.take(feed.message(window, first, { tab: 3, revision: 1 }));
    assert.deepEqual(shown, [first, second, first, first]);
    assert.equal(same.length, 1);
  });

  /**
   * A main process that sends each document to a window through the feed, and answers
   * the window's question for the whole document a moment later, as IPC does.
   */
  function mainProcess(first: Document) {
    const feed = new DocumentFeed();
    const window = {};
    let current = first;
    let fail = false;
    return {
      send: (document: Document) => {
        current = document;
        return feed.message(window, document);
      },
      whole: async () => {
        await Promise.resolve();
        if (fail) {
          throw new Error("The window closed.");
        }
        return feed.whole(window, current);
      },
      failing: (failing: boolean) => {
        fail = failing;
      },
    };
  }
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  it("asks once for the whole document where a patch is on one it doesn't have", async () => {
    const first = withObjects("a");
    const second = withObjects("a", "b");
    const main = mainProcess(first);
    // The window lost the first document, as when its page loaded again.
    main.send(first);
    const { stream, shown, asked } = streamed(main.whole);
    stream.take(main.send(second));
    // A patch that comes while it asks is in the whole one already.
    stream.take(main.send(first));
    assert.deepEqual(asked, [0]);
    await settled();
    assert.deepEqual(
      shown.map(([document]) => Object.keys(document.objects)),
      [["a"]],
    );
    // The next step patches the whole one.
    stream.take(main.send(second));
    assert.deepEqual(asked, [0]);
    assert.deepEqual(
      shown.map(([document]) => Object.keys(document.objects)),
      [["a"], ["a", "b"]],
    );
  });

  it("asks for the whole document each time that it has lost it", async () => {
    const feed = new DocumentFeed();
    const window = {};
    let current = withObjects("a");
    const { stream, shown, asked } = streamed(async () =>
      feed.whole(window, current, { tab: 1 }),
    );
    const step = async (...ids: string[]) => {
      current = withObjects(...ids);
      stream.take(feed.message(window, current, { tab: 1 }));
      await settled();
    };
    await step("a");
    // The tab closed and opened again, twice: a step on it comes as a patch on a
    // document that the window no longer has.
    for (const [times, id] of ["b", "c"].entries()) {
      stream.forget(1);
      await step("a", id);
      assert.equal(asked.length, times + 1);
      assert.deepEqual(Object.keys(shown.at(-1)?.[0].objects ?? {}), ["a", id]);
    }
  });

  it("asks again at the next step where the main process didn't answer", async () => {
    const first = withObjects("a");
    const main = mainProcess(first);
    main.send(first);
    main.failing(true);
    const { stream, shown, asked } = streamed(main.whole);
    stream.take(main.send(first));
    await settled();
    assert.deepEqual(shown, []);
    main.failing(false);
    stream.take(main.send(first));
    await settled();
    assert.deepEqual(asked, [0, 1]);
    assert.equal(shown.length, 1);
  });

  /** A stream whose shows take `took` ms each on a clock of its own, and whose frames come when called. */
  function paced(took: number) {
    let time = 0;
    const frames: (() => void)[] = [];
    const shown: Document[] = [];
    const same: DocumentMessage[] = [];
    const pace: Pace = {
      now: () => time,
      frame: (show) => frames.push(show),
    };
    const stream = new DocumentStream(
      async () => {
        throw new Error("never asked");
      },
      (document) => {
        shown.push(document);
        time += took;
      },
      (message) => same.push(message),
      pace,
    );
    const wait = (ms: number) => {
      time += ms;
    };
    const frame = () => frames.shift()?.();
    return { stream, shown, same, frames, wait, frame };
  }

  it("shows the newest of a run once a frame where each document takes long to show", () => {
    const feed = new DocumentFeed();
    const window = {};
    const documents = ["a", "b", "c", "d"].map((id) => withObjects(id));
    const { stream, shown, frames, wait, frame } = paced(SLOW_SHOW + 1);
    const [a, b, c, d] = documents as [Document, Document, Document, Document];
    stream.take(feed.message(window, a));
    assert.deepEqual(shown, [a]);
    // The next two come right after it: the newest shows with the next frame, once.
    stream.take(feed.message(window, b));
    stream.take(feed.message(window, c));
    assert.deepEqual(shown, [a]);
    assert.equal(frames.length, 1);
    frame();
    assert.deepEqual(shown, [a, c]);
    // One that comes a while later shows at once.
    wait(RUN_GAP);
    stream.take(feed.message(window, d));
    assert.deepEqual(shown, [a, c, d]);
    // The patches of a run apply all the same: the next patches the newest.
    stream.take(feed.message(window, a));
    frame();
    assert.deepEqual(shown, [a, c, d, a]);
    assert.deepEqual(Object.keys(shown[3]?.objects ?? {}), ["a"]);
  });

  it("shows each at once where each shows fast, and forgets the one waiting of a tab that closed", () => {
    const feed = new DocumentFeed();
    const window = {};
    const first = withObjects("a");
    const second = withObjects("a", "b");
    const fast = paced(SLOW_SHOW);
    fast.stream.take(feed.message(window, first));
    fast.stream.take(feed.message(window, second));
    assert.deepEqual(fast.shown, [first, second]);
    // The very document shown last, as after a save, isn't drawn again, also in a run.
    fast.stream.take(feed.message(window, second));
    assert.deepEqual(fast.shown, [first, second]);
    assert.equal(fast.same.length, 1);
    const slow = paced(SLOW_SHOW + 1);
    const other = new DocumentFeed();
    slow.stream.take(other.message(window, first, { tab: 1 }));
    slow.stream.take(other.message(window, second, { tab: 1 }));
    slow.stream.forget(1);
    slow.frame();
    assert.deepEqual(slow.shown, [first]);
    slow.stream.take(other.message(window, first, { tab: 2 }));
    slow.frame();
    assert.deepEqual(slow.shown, [first, first]);
    slow.stream.take(other.message(window, first, { tab: 2 }));
    slow.frame();
    assert.deepEqual(slow.shown, [first, first]);
    assert.equal(slow.same.length, 1);
  });

  it("waits for the next frame of the page, or a while where it draws none", async () => {
    const frames: (() => void)[] = [];
    const real = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = (run: FrameRequestCallback) => {
      frames.push(() => run(0));
      return frames.length;
    };
    try {
      const pace = framePace();
      assert.ok(pace.now() > 0);
      let shows = 0;
      pace.frame(() => {
        shows += 1;
      });
      frames.shift()?.();
      assert.equal(shows, 1);
      // The time after it shows nothing again.
      await new Promise((resolve) => setTimeout(resolve, FRAME_LATEST + 20));
      assert.equal(shows, 1);
      // Without a frame, the time shows it.
      pace.frame(() => {
        shows += 1;
      });
      await new Promise((resolve) => setTimeout(resolve, FRAME_LATEST + 20));
      assert.equal(shows, 2);
    } finally {
      globalThis.requestAnimationFrame = real;
    }
  });

  it("asks for the whole document of a tab whose document it forgot as the tab closed", async () => {
    const feed = new DocumentFeed();
    const window = {};
    const first = withObjects("a");
    const { stream, shown, asked } = streamed(async () =>
      feed.whole(window, first, { tab: 1 }),
    );
    stream.take(feed.message(window, first, { tab: 1 }));
    stream.forget(1);
    stream.take(feed.message(window, first, { tab: 1 }));
    assert.deepEqual(asked, [0]);
    await settled();
    assert.equal(shown.length, 2);
  });
});

describe("looks sent as patches", () => {
  it("sends a window a try of a nesting as what it moves in the document that the window has", () => {
    const feed = new DocumentFeed();
    const window = {};
    const start = withObjects("a", "b");
    // A window that has no document of the tab gets the look whole.
    assert.deepEqual(feed.shown(window, start, { tab: 1 }), {
      document: start,
    });
    const { stream, shown } = (() => {
      const shown: Document[] = [];
      const stream = new DocumentStream(
        async () => {
          throw new Error("never asked");
        },
        (document) => shown.push(document),
      );
      return { stream, shown };
    })();
    stream.take(feed.message(window, start, { tab: 1, revision: 3 }));
    const tried = after(start, {
      type: "update-object",
      id: "a",
      patch: { transform: [1, 0, 0, 1, 40, 0] },
    } as Operation);
    const sent = feed.shown(window, tried, { tab: 1, revision: 3 });
    assert.ok("patch" in sent);
    assert.deepEqual(sent.patch.objects, [["a", tried.objects.a]]);
    assert.equal(sent.tab, 1);
    // The window makes the try of the document that it has, the parts left alone the same.
    const made = stream.patchedOf(1, sent.base, sent.patch) as Document;
    assert.deepEqual(made, tried);
    assert.equal(made.objects.b, shown[0]?.objects.b);
    // A patch on another document, or of another tab, makes nothing.
    assert.equal(stream.patchedOf(1, sent.base + 1, sent.patch), null);
    assert.equal(stream.patchedOf(2, sent.base, sent.patch), null);
    // The look is kept nowhere: the next step patches the last document sent.
    const next = feed.message(window, tried, { tab: 1 });
    assert.ok("patch" in next);
    assert.equal(next.base, sent.base);
  });

  it("sends a try of a large drawing in a few kilobytes, whatever its pictures weigh", () => {
    // 45 pictures of a megabyte each and 2,000 parts; a try moves two of them.
    const pixels = `data:image/png;base64,${"A".repeat(1_000_000)}`;
    const objects: DrawObject[] = [
      ...Array.from({ length: 2000 }, (_, at) => rect(`part-${at}`, at)),
      ...Array.from(
        { length: 45 },
        (_, at) =>
          ({
            id: `picture-${at}`,
            kind: "image",
            name: `Picture ${at}`,
            transform: [1, 0, 0, 1, at, 0],
            style: DEFAULT_STYLE,
            process: null,
            width: 10,
            height: 10,
            src: pixels,
          }) as DrawObject,
      ),
    ];
    const empty = createDocument();
    const start: Document = {
      ...empty,
      objects: Object.fromEntries(objects.map((object) => [object.id, object])),
      layers: [
        {
          ...(empty.layers[0] as Document["layers"][number]),
          objects: objects.map((object) => object.id),
        },
        ...empty.layers.slice(1),
      ],
    };
    const feed = new DocumentFeed();
    const window = {};
    feed.message(window, start, { tab: 1 });
    const tried = after(
      start,
      ...["part-7", "picture-3"].map(
        (id): Operation => ({
          type: "update-object",
          id,
          patch: { transform: [1, 0, 0, 1, 99, 99] },
        }),
      ),
    );
    const sent = feed.shown(window, tried, { tab: 1 });
    assert.ok("patch" in sent);
    // Not even the pixels of the moved picture go again, which the window has.
    assert.ok(JSON.stringify(sent).length < 4_000);
    const without = feed.shown(
      window,
      after(start, {
        type: "update-object",
        id: "part-7",
        patch: { transform: [1, 0, 0, 1, 99, 99] },
      }),
      { tab: 1 },
    );
    assert.ok(JSON.stringify(without).length < 4_000);
  });

  it("gives the page the look as the main process made it, its drawing whole or patched", () => {
    const start = withObjects("a");
    const moved = after(start, {
      type: "update-object",
      id: "a",
      patch: { transform: [1, 0, 0, 1, 9, 0] },
    } as Operation);
    const whole: SentLook = {
      kind: "nesting",
      tries: 2,
      of: 8,
      document: moved,
    };
    assert.equal(
      receivedLook(whole, () => {
        throw new Error("never patched");
      }),
      whole,
    );
    const asked: [number | undefined, number][] = [];
    const sent: SentLook = {
      kind: "series",
      made: 1,
      of: 4,
      window: true,
      tab: 2,
      base: 7,
      patch: documentPatch(start, moved),
    };
    const look = receivedLook(sent, (tab, base, patch) => {
      asked.push([tab, base]);
      return patched(start, patch);
    });
    assert.deepEqual(asked, [[2, 7]]);
    assert.deepEqual(look, {
      kind: "series",
      made: 1,
      of: 4,
      window: true,
      document: moved,
    } satisfies NestLook);
    // A look on a document that the page hasn't got is none.
    assert.equal(
      receivedLook(sent, () => null),
      null,
    );
  });
});
