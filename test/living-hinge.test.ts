import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { livingHingeEdit } from "../src/shared/document/living-hinge.ts";
import { boxOfIds } from "../src/shared/document/measure.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { germanRefusal } from "./refused.ts";

/** A part of 120 × 60 mm to cut, at 10, 20, in a group where wanted. */
function withPart(extra: Partial<DrawObject> = {}): Document {
  const document = createDocument();
  return applyAll(document, [
    { type: "add-group", group: { id: "g", name: "Lid" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "part",
        kind: "rect",
        name: "Lid",
        width: 120,
        height: 60,
        cornerRadius: 0,
        transform: [1, 0, 0, 1, 10, 20],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: "cut",
        ...extra,
      } as DrawObject,
    },
  ]).document;
}

describe("a living hinge cut into a part", () => {
  it("lays its slits over the middle of the part, down it, in its group, after it", () => {
    const document = withPart({ group: "g" });
    const made = livingHingeEdit(document, "part", {
      thickness: 3,
      radius: 10,
      angle: 90,
    });
    assert.equal(made.label, "Add a living hinge to Lid");
    const after = applyAll(document, made.operations).document;
    const slits = after.objects[made.id] as DrawObject & { generator: unknown };
    assert.equal(slits.name, "Lid living hinge");
    assert.equal(slits.group, "g");
    assert.equal(after.layers[0]?.objects.indexOf(made.id), 1);
    assert.deepEqual(slits.generator, made.hinge.generator);
    // As long as the middle of the material round the bend, about the middle of the part.
    const box = boxOfIds(after, [made.id]);
    assert.ok(Math.abs((box?.width ?? 0) - made.hinge.flex) < 0.01);
    assert.ok(Math.abs((box?.x ?? 0) + made.hinge.flex / 2 - 70) < 0.01);
    // Out over both edges, as a strip left whole along one would have to bend as solid
    // material, and break: each column has a slit that begins at either edge.
    assert.ok(Math.abs((box?.y ?? 0) - 20) < 0.01);
    assert.ok(Math.abs((box?.height ?? 0) - 60) < 0.01);
    const slitsOf = Map.groupBy(
      [...(slits as Path).d.matchAll(/M(\S+) (\S+) L\S+ (\S+)/g)],
      ([, x]) => x,
    );
    assert.equal(slitsOf.size, 16);
    for (const column of slitsOf.values()) {
      assert.equal(column[0]?.[2], "0");
      assert.equal(column.at(-1)?.[3], "60");
    }
    // The strips between two columns are never thinner than the material keeps whole.
    const places = [...slitsOf.keys()].map(Number);
    assert.ok(
      places.slice(1).every((x, at) => x - (places[at] as number) >= 1.2),
    );
  });

  it("takes a part as wide as it is where it bends, as at a neck", () => {
    // A T: 120 mm wide at its head, its stem 40 mm wide from 40 to 80 mm.
    const document = withPart({
      kind: "path",
      d: "M0 0 L120 0 L120 20 L80 20 L80 60 L40 60 L40 20 L0 20 Z",
    } as Partial<DrawObject>);
    const bend = { thickness: 3, radius: 5, angle: 60, at: 65 } as const;
    const box = (line: "down" | "across", at: number) => {
      const made = livingHingeEdit(document, "part", { ...bend, line, at });
      const after = applyAll(document, made.operations).document;
      return boxOfIds(after, [made.id]);
    };
    const stem = box("across", 60);
    assert.ok(Math.abs((stem?.x ?? 0) - 50) < 0.01);
    assert.ok(Math.abs((stem?.width ?? 0) - 40) < 0.01);
    // Through the head and the stem, and through an arm of the head alone.
    assert.ok(Math.abs((box("down", 70)?.height ?? 0) - 60) < 0.01);
    const arm = box("down", 25);
    assert.ok(Math.abs((arm?.y ?? 0) - 20) < 0.01);
    assert.ok(Math.abs((arm?.height ?? 0) - 20) < 0.01);
    // Across the line of the head's lower edge, both of them.
    assert.ok(Math.abs((box("across", 40)?.width ?? 0) - 120) < 0.01);
  });

  it("turns them for a bend across the part, at a place given", () => {
    const document = withPart();
    const made = livingHingeEdit(document, "part", {
      thickness: 3,
      radius: 5,
      angle: 45,
      line: "across",
      at: 50,
    });
    const after = applyAll(document, made.operations).document;
    const box = boxOfIds(after, [made.id]);
    assert.ok(Math.abs((box?.height ?? 0) - made.hinge.flex) < 0.01);
    assert.ok(Math.abs((box?.y ?? 0) + made.hinge.flex / 2 - 50) < 0.01);
    assert.ok(Math.abs((box?.x ?? 0) - 10) < 0.01);
    assert.ok(Math.abs((box?.width ?? 0) - 120) < 0.01);
    assert.equal((after.objects[made.id] as DrawObject).group, undefined);
  });

  it("refuses no part, a locked one, a bend over its edge and one tighter than the material", () => {
    const bend = { thickness: 3, radius: 10, angle: 90 };
    assert.throws(
      () => livingHingeEdit(withPart(), "none", bend),
      /no part none/,
    );
    assert.throws(
      () => livingHingeEdit(withPart({ locked: true }), "part", bend),
      /locked/,
    );
    assert.throws(
      () => livingHingeEdit(withPart(), "part", { ...bend, at: 15 }),
      /runs over the edge of Lid/,
    );
    // Beside the part, where it is as wide as nothing.
    assert.throws(
      () => livingHingeEdit(withPart(), "part", { ...bend, at: 500 }),
      /runs over the edge of Lid/,
    );
    assert.throws(
      () => livingHingeEdit(withPart(), "part", { ...bend, spacing: 0.5 }),
      DocumentError,
    );
    assert.throws(
      () => livingHingeEdit(withPart(), "part", { ...bend, radius: 1 }),
      /tighter than 3 mm material bends/,
    );
    assert.equal(
      germanRefusal(() => livingHingeEdit(withPart(), "none", bend)),
      "Das Objekt ist nicht mehr da.",
    );
    assert.equal(
      germanRefusal(() =>
        livingHingeEdit(withPart({ locked: true }), "part", bend),
      ),
      "Lid ist gesperrt oder liegt auf einer gesperrten Ebene: Entsperre das zuerst.",
    );
    assert.match(
      germanRefusal(() =>
        livingHingeEdit(withPart(), "part", { ...bend, radius: 200 }),
      ),
      /^Die Biegung braucht 316,\d+ mm, Lid ist dort aber nur \d+ mm lang: Biege weniger/,
    );
    assert.match(
      germanRefusal(() =>
        livingHingeEdit(withPart(), "part", { ...bend, radius: 1 }),
      ),
      /^Diese Zahlen ergeben kein Scharnier/,
    );
  });

  it("refuses a bend beside the part, whichever way it runs", () => {
    for (const line of ["down", "across"] as const) {
      assert.throws(
        () =>
          livingHingeEdit(withPart(), "part", {
            thickness: 3,
            radius: 20,
            angle: 90,
            at: 900,
            line,
          }),
        DocumentError,
        line,
      );
    }
  });
});
