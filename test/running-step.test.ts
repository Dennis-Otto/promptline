import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import {
  type Geometry,
  offsetEdit,
  strokeEdit,
} from "../src/renderer/tools/boolean.ts";
import { scanCutEdit } from "../src/shared/camera/scan-cut.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import {
  DEFAULT_IRON_TEMPLATE,
  ironTemplateEdit,
} from "../src/shared/document/iron-template.ts";
import { makeJigEdit } from "../src/shared/document/jig.ts";
import { joinEdit } from "../src/shared/document/join.ts";
import { kerfPlan } from "../src/shared/document/kerf-apply.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  newId,
  type Path,
} from "../src/shared/document/model.ts";
import {
  apply,
  applyAll,
  type Operation,
} from "../src/shared/document/operations.ts";
import { peelEdit } from "../src/shared/document/peel.ts";
import { running } from "../src/shared/document/running.ts";
import { spreadEdit } from "../src/shared/document/spread.ts";
import { stickerSheetEdit } from "../src/shared/document/sticker-sheet.ts";
import { fillHolesEdit } from "../src/shared/document/subpaths.ts";
import { testGridEdit } from "../src/shared/document/test-grid.ts";
import { vinylEdit } from "../src/shared/document/vinyl.ts";
import { takeOver } from "../src/shared/solid/take-over.ts";

/** A path with a square outline of 4 mm and a hole in it, or another outline. */
function square(id: Id, x = 0, y = 0, d?: string): Path {
  return {
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
    process: null,
    d: d ?? "M0 0L4 0L4 4L0 4Z M1 1L1 3L3 3L3 1Z",
  };
}

const layer = (id: Id, process: Layer["process"], objects: Id[]): Layer => ({
  id,
  name: id,
  visible: true,
  locked: false,
  process,
  objects,
});

/** A drawing of many squares to engrave, and those given on a layer that cuts. */
function large(objects: readonly DrawObject[], machine = "x1"): Document {
  const others = Array.from({ length: 1000 }, (_, at) =>
    square(`other-${at + 1}`, 5 * (at % 60), 300 + 5 * Math.floor(at / 60)),
  );
  return {
    ...createDocument({ width: 600, height: 600, machine }),
    layers: [
      layer(
        "engrave",
        "engrave-vector",
        others.map((each) => each.id),
      ),
      layer(
        "cut",
        "cut",
        objects.map((each) => each.id),
      ),
    ],
    objects: Object.fromEntries(
      [...others, ...objects].map((each) => [each.id, each]),
    ),
  };
}

/** Numbers from 0 to 1 that are the same each time. */
function numbers(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

describe("a step made one operation after the other", () => {
  it("gives the ids, the places and the documents that each operation applied alone gives", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = numbers(seed);
      const some = <T>(items: readonly T[]) =>
        items[Math.floor(random() * items.length)] as T;
      let alone: Document = applyAll(createDocument(), [
        { type: "add-object", layer: "layer-1", index: 0, object: square("a") },
      ]).document;
      const steps = running(alone);
      const operations: Operation[] = [];
      const handed: [Document, string][] = [];
      for (let step = 0; step < 60; step += 1) {
        const kind = some(["path", "group", "layer"]);
        const id = newId(alone, kind);
        assert.equal(steps.newId(kind), id);
        // Asked again before it is taken, it is the same.
        assert.equal(steps.newId(kind), id);
        const into = some(alone.layers).id;
        const index = (alone.layers.find((each) => each.id === into) as Layer)
          .objects.length;
        assert.equal(steps.end(into), index);
        const taken = some([
          ...Object.keys(alone.objects).map(
            (each): Operation => ({ type: "remove-object", id: each }),
          ),
          ...Object.keys(alone.groups ?? {}).map(
            (each): Operation => ({ type: "remove-group", id: each }),
          ),
          ...(alone.layers.length > 1
            ? alone.layers
                .filter((each) => each.objects.length === 0)
                .map(
                  (each): Operation => ({
                    type: "remove-layer",
                    id: each.id,
                  }),
                )
            : []),
        ]);
        const operation: Operation =
          random() < 0.45 && taken
            ? taken
            : kind === "path"
              ? {
                  type: "add-object",
                  layer: into,
                  index,
                  // Now and then one of another number, which the step didn't ask for.
                  object: square(random() < 0.2 ? `${id}0` : id),
                }
              : kind === "group"
                ? { type: "add-group", group: { id, name: id } }
                : { type: "add-layer", layer: layer(id, "cut", []), index: 0 };
        try {
          alone = apply(alone, operation).document;
        } catch (error) {
          assert.ok(error instanceof DocumentError);
          assert.throws(() => steps.run(operation), DocumentError);
          continue;
        }
        steps.run(operation);
        operations.push(operation);
        assert.deepEqual(steps.layers(), alone.layers);
        if (random() < 0.2) {
          const document = steps.document();
          assert.deepEqual(document, alone);
          handed.push([document, JSON.stringify(document)]);
        }
      }
      assert.deepEqual(steps.document(), alone);
      assert.deepEqual(
        Object.keys(steps.document().objects),
        Object.keys(alone.objects),
      );
      assert.deepEqual(steps.operations, operations);
      // A document handed out never changes again.
      for (const [document, was] of handed) {
        assert.equal(JSON.stringify(document), was);
      }
    }
  });

  /** How often work goes through the keys of a record of all objects, as a copy of it does. */
  function copies(t: TestContext, work: () => unknown): number {
    const keysOf = Object.keys;
    let count = 0;
    const keys = t.mock.method(Object, "keys", (value: object) => {
      const found = keysOf(value);
      count += found.length >= 1000 ? 1 : 0;
      return found;
    });
    work();
    keys.mock.restore();
    return count;
  }

  it("copies the record of all objects a few times, not for each object of a step", (t) => {
    const many = Array.from({ length: 100 }, (_, at) =>
      square(`path-${at + 1}`, 10 * (at % 20), 10 * Math.floor(at / 20)),
    );
    const ids = many.map((each) => each.id);
    const lines = many.map((each, at) => ({
      ...each,
      transform: [1, 0, 0, 1, 0, 0] as Path["transform"],
      d: `M${at} 0L${at + 1} 0`,
    }));
    const coloured = many.map((each, at) => ({
      ...each,
      style: {
        fill: at % 2 === 0 ? "#e03131" : "#1971c2",
        stroke: null,
        strokeWidth: 0,
      },
    }));
    const geometry: Geometry = {
      combine: () => null,
      outline: (object) => (object as Path).d,
      offset: (d) => d,
      stroke: (d) => d,
    } as Geometry;
    const words = (text: string, size: number) =>
      `M0 0h${text.length * size}v${size}h${-text.length * size}Z`;
    const ring = Array.from({ length: 24 }, (_, at): [number, number] => [
      20 + 10 * Math.cos((at / 12) * Math.PI),
      20 + 10 * Math.sin((at / 12) * Math.PI),
    ]);
    const plain = large(many);
    let boxed = large([]);
    for (let at = 0; at < 6; at += 1) {
      boxed = applyAll(
        boxed,
        boxEdit(
          boxed,
          { width: 80, depth: 60, height: 40, thickness: 3, kerf: 0.1 },
          { x: 100 * at, y: 0, layer: "cut" },
        ).operations,
      ).document;
    }
    const followed = large([
      { ...square("hole"), follows: { id: "panel", side: 0, at: 0.5 } },
      square("panel"),
    ] as DrawObject[]);
    const onC1 = large(coloured, "c1");
    const ironed = applyAll(
      onC1,
      vinylEdit(onC1, ids, {
        align: "none",
        weeding: "none",
        margin: 3,
        iron: true,
      }).operations,
    ).document;
    const work: Record<
      string,
      () => { readonly operations: readonly Operation[] } | null
    > = {
      join: () => joinEdit(large(lines), ids)?.edit ?? null,
      "fill holes": () => fillHolesEdit(plain, ids)?.edit ?? null,
      "peel border": () =>
        peelEdit(
          plain,
          ids,
          { kind: "border", border: 2 },
          undefined,
          new Map(ids.map((id) => [id, "M0 0L9 0L9 9Z"])),
        ),
      "sticker sheet": () => stickerSheetEdit(onC1, ["path-1"]),
      offset: () => offsetEdit(plain, ids, 2, geometry, (name) => name),
      stroke: () => strokeEdit(plain, ids, geometry),
      spread: () => {
        const made = spreadEdit(followed, "hole", 100);
        assert.ok(typeof made !== "string", made as string);
        return made;
      },
      kerf: () => kerfPlan(boxed, 0.2),
      jig: () => makeJigEdit(plain, ring, 0, { count: 40 }),
      "test grid": () =>
        testGridEdit(
          plain,
          {
            process: "score",
            powers: [10, 20, 30, 40, 50, 60],
            speeds: [10, 20, 30, 40, 50, 60],
          },
          words,
        ),
      "cut around prints": () => scanCutEdit(plain, Array(40).fill(ring)),
      "take over": () =>
        takeOver(
          plain,
          ids.map((id) => ({
            id,
            name: id,
            change: "changed" as const,
            deviation: 1,
            loops: [
              [
                [0, 0],
                [5, 0],
                [5, 5],
              ],
            ],
          })),
          [],
          3,
          "SolidCraft",
        ),
      vinyl: () => vinylEdit(onC1, ids),
      "iron-on template": () =>
        ironTemplateEdit(ironed, {
          ...DEFAULT_IRON_TEMPLATE,
          garment: "tshirt-adult",
          size: "XL",
        }),
    };
    for (const [name, edit] of Object.entries(work)) {
      let operations = 0;
      const count = copies(t, () => {
        operations = edit()?.operations.length ?? 0;
      });
      assert.ok(operations > 30, `${name}: ${operations} operations`);
      assert.ok(count < 10, `${name}: ${count} copies`);
    }
  });
});
