/**
 * What has to hold after every step of a drawing, whatever the steps are: each object
 * lies on one layer and names a group that is there, a new id is nobody's and named by
 * nothing, the window makes the same document of what a step sends it, the file gives it
 * back, and undo and redo bring back exactly what was. Random steps of all sorts of
 * objects, relations, groups, layers, plates and parameters try it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import { documentFrom } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Matrix,
  newId,
} from "../src/shared/document/model.ts";
import {
  apply,
  type ObjectPatch,
  type Operation,
} from "../src/shared/document/operations.ts";
import { documentPatch, patched } from "../src/shared/document/patch.ts";

/** The numbers of a random operation: which sort, and what it takes. */
type Dice = readonly number[];
const DICE = fc.array(fc.nat(999), { minLength: 6, maxLength: 6 });
const STEPS = fc.array(
  fc.record({
    operations: fc.array(DICE, { minLength: 1, maxLength: 3 }),
    joins: fc.boolean(),
    back: fc.nat(9),
  }),
  { maxLength: 25 },
);

const KINDS = [
  { kind: "rect", width: 30, height: 20, cornerRadius: 2 },
  { kind: "ellipse", radiusX: 8, radiusY: 5 },
  { kind: "path", d: "M0 0 H20 V10 H0 Z" },
  {
    kind: "text",
    text: "Hi",
    fontFamily: "Inter",
    fontSize: 8,
    d: "M0 0h9v7z",
  },
] as const;

/** A random operation on a document, which it may refuse. */
function operationOf(document: Document, dice: Dice): Operation {
  const [sort, a, b, c, d, e] = dice as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const of = <T>(list: readonly T[], at: number) => list[at % list.length] as T;
  const ids = [...Object.keys(document.objects), "none"];
  const groups = [...Object.keys(document.groups ?? {}), "none"];
  const layer = of(document.layers, b);
  const id = of(ids, a);
  const other = of(ids, b);
  const update = (patch: ObjectPatch): Operation => ({
    type: "update-object",
    id,
    patch,
  });
  const transform: Matrix = [1, 0, 0, 1, d / 5, e / 5];
  const index = c % (layer.objects.length + 1);
  const sorts: (() => Operation)[] = [
    ...Array.from({ length: 4 }, () => (): Operation => {
      const kind = of(KINDS, a);
      return {
        type: "add-object",
        layer: layer.id,
        index,
        object: {
          id: newId(document, kind.kind),
          name: kind.kind,
          transform,
          style: DEFAULT_STYLE,
          process: null,
          ...kind,
          ...(c % 3 === 0 && groups.length > 1 ? { group: of(groups, d) } : {}),
        } as DrawObject,
      };
    }),
    () => ({ type: "remove-object", id }),
    () => update({ transform }),
    () =>
      update({
        follows: {
          id: other,
          side: c % 4,
          at: d / 999,
          ...(e % 2 ? { turn: e % 90 } : {}),
        },
        centres: undefined,
      }),
    () => update({ centres: { id: other, dx: c % 9 }, follows: undefined }),
    () => update({ group: c % 2 ? of(groups, b) : null }),
    () => update({ formulas: { x: "a + 1", width: "b" } }),
    () => ({ type: "move-object", id, layer: layer.id, index }),
    () => ({
      type: "add-group",
      group: {
        id: newId(document, "group"),
        name: "Group",
        ...(c % 2 ? { measures: [id] } : {}),
      },
    }),
    () => ({ type: "remove-group", id: of(groups, a) }),
    () => ({ type: "update-group", id: of(groups, a), patch: { name: "New" } }),
    () => ({
      type: "add-layer",
      index: a % (document.layers.length + 1),
      layer: {
        id: newId(document, "layer"),
        name: "Layer",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
    }),
    () => ({ type: "remove-layer", id: layer.id }),
    () => ({
      type: "update-layer",
      id: layer.id,
      patch: of(
        [{ kerf: 0.1 }, { kerf: undefined }, { visible: false }, { name: "L" }],
        c,
      ),
    }),
    () => ({
      type: "move-layer",
      id: layer.id,
      index: a % document.layers.length,
    }),
    () => ({
      type: "set-plates",
      plates: 1 + (a % 5),
      ...(b % 2 ? { names: ["", "a", "b", "c", "d"].slice(0, c % 6) } : {}),
      ...(d % 2 ? { machines: ["", "x1", "o1", "c1"].slice(0, c % 5) } : {}),
      ...(e % 2
        ? { backs: [{ plate: 1 + (c % 4), flip: "sideways", align: "jig" }] }
        : {}),
    }),
    () => {
      const name = of(["a", "b", "constructor"], a);
      const expression = of(["1", "a + 1", "b * 2", "constructor", "4"], b);
      return {
        type: "set-parameter",
        name,
        parameter: c % 4 ? { name, expression } : null,
      };
    },
    () => ({ type: "set-guides", guides: [{ axis: "x", at: a }] }),
    () => ({
      type: "set-check",
      check: b % 3 ? { accepted: [`tiny:${id}`] } : null,
    }),
    () => ({
      type: "set-material",
      material: b % 3 ? { id: "plywood", name: " Plywood " } : null,
    }),
    () => ({
      type: "set-artboard",
      artboard: { width: 100 + a, height: 100 + b },
    }),
  ];
  return of(sorts, sort)();
}

/** A document as its file has it: no field without a value, nor a list that says nothing. */
function saved(document: Document): Record<string, unknown> {
  const plain = JSON.parse(JSON.stringify(document));
  for (const key of ["parameters", "groups", "guides"]) {
    if (plain[key] && Object.keys(plain[key]).length === 0) {
      delete plain[key];
    }
  }
  return plain;
}

/** The layers of a document hold each of its objects once, and each names a group that it has. */
function whole(document: Document): void {
  const held = document.layers.flatMap((layer) => layer.objects);
  assert.deepEqual([...held].sort(), Object.keys(document.objects).sort());
  for (const object of Object.values(document.objects)) {
    assert.ok(!object.group || document.groups?.[object.group]);
  }
  for (const prefix of ["rect", "path", "group", "layer"]) {
    const id = newId(document, prefix);
    // Nothing of the document says it, neither as its own nor of another.
    const text = JSON.stringify(document);
    assert.ok(!new RegExp(`[":+]${id}["+]`).test(text), id);
  }
}

describe("a drawing after any steps", () => {
  it("is whole, comes back from its file and by undo and redo, and is the same in the window", async () => {
    await fc.assert(
      fc.property(STEPS, (steps) => {
        const history = new History(createDocument());
        const start = saved(history.document);
        for (const { operations, joins, back } of steps) {
          const before = history.document;
          let document = before;
          const taken: Operation[] = [];
          for (const dice of operations) {
            const operation = operationOf(document, dice);
            try {
              document = apply(document, operation).document;
              taken.push(operation);
            } catch (error) {
              assert.ok(error instanceof DocumentError, String(error));
            }
          }
          history.commit({
            label: "Step",
            author: { kind: "user" },
            operations: taken,
            ...(joins ? { joins: "run" } : {}),
          });
          const after = history.document;
          whole(after);
          const shown = patched(
            before,
            structuredClone(documentPatch(before, after)),
          );
          assert.deepEqual(shown, after);
          assert.deepEqual(
            Object.keys(shown.objects),
            Object.keys(after.objects),
          );
          assert.deepEqual(saved(documentFrom(saved(after))), saved(after));
          if (back === 0) {
            history.undo();
          }
        }
        const end = saved(history.document);
        const count = history.steps.length;
        history.goTo(0);
        assert.deepEqual(saved(history.document), start);
        history.goTo(count);
        assert.deepEqual(saved(history.document), end);
      }),
      { numRuns: 300 },
    );
  });
});
