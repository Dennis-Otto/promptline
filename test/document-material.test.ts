import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { documentFrom } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import { documentMaterial } from "../src/shared/document/look.ts";
import { chosenMaterial } from "../src/shared/document/material-library.ts";
import {
  MATERIALS,
  type Material,
  materialEdit,
  materialOf,
} from "../src/shared/document/materials.ts";
import { documentMaterialProblem } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const PLYWOOD = MATERIALS[0] as Material;

describe("the material of a drawing", () => {
  it("is an id of the library and a name", () => {
    assert.equal(
      documentMaterialProblem({ id: "own-cork", name: "Kork" }),
      null,
    );
    for (const wrong of [
      null,
      { id: "Own Cork", name: "Kork" },
      { id: 7, name: "Kork" },
      { id: "own-cork", name: " " },
      { id: "own-cork", name: "x".repeat(81) },
      { id: "own-cork" },
    ]) {
      assert.match(
        String(documentMaterialProblem(wrong)),
        /lower case letters/,
        JSON.stringify(wrong),
      );
    }
  });

  it("is set and taken away by one operation each, which undo takes back", () => {
    const document = welcomeDocument();
    const set = apply(document, {
      type: "set-material",
      material: { id: "own-cork", name: " Kork " },
    });
    assert.deepEqual(set.document.material, { id: "own-cork", name: "Kork" });
    assert.deepEqual(set.inverse, { type: "set-material", material: null });
    const other = apply(set.document, {
      type: "set-material",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    });
    assert.deepEqual(other.inverse, {
      type: "set-material",
      material: { id: "own-cork", name: "Kork" },
    });
    const none = apply(other.document, {
      type: "set-material",
      material: null,
    });
    assert.equal("material" in none.document, false);
    assert.throws(
      () =>
        apply(document, {
          type: "set-material",
          material: { id: "Kork", name: "Kork" },
        }),
      /The material is wrong/,
    );
  });

  it("goes with the project, and a wrong one goes alone", () => {
    const saved = JSON.parse(
      JSON.stringify({
        ...welcomeDocument(),
        material: { id: "own-cork", name: "Kork vom Markt" },
      }),
    );
    const opened = documentFrom(saved);
    assert.deepEqual(opened.material, {
      id: "own-cork",
      name: "Kork vom Markt",
    });
    // On a computer whose library lacks it, the drawing opens with its values and
    // says the material by its name.
    assert.deepEqual(chosenMaterial(opened, MATERIALS), {
      id: "own-cork",
      name: "Kork vom Markt",
      material: null,
    });
    assert.deepEqual(
      opened.layers.map((layer) => layer.laser),
      saved.layers.map((layer: { laser?: unknown }) => layer.laser),
    );
    const wrong = documentFrom({ ...saved, material: { id: "Kork" } });
    assert.equal("material" in wrong, false);
    assert.equal(wrong.layers.length, opened.layers.length);
  });

  it("is the one chosen before the one that the values of the layers say", () => {
    const history = new History(welcomeDocument());
    history.commit({
      author: { kind: "user" },
      ...materialEdit(history.document, PLYWOOD, "de"),
    });
    assert.deepEqual(history.document.material, {
      id: "plywood-3",
      name: "Birkensperrholz 3 mm",
    });
    assert.equal(documentMaterial(history.document), "plywood-3");
    // Values changed by hand keep the material that the user chose.
    history.commit({
      label: "Power",
      author: { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: "engrave",
          patch: { laser: { power: 33, speed: 300, passes: 1 } },
        },
        {
          type: "update-layer",
          id: "layer-1",
          patch: { laser: { power: 61, speed: 12, passes: 1 } },
        },
      ],
    });
    assert.equal(documentMaterial(history.document), "plywood-3");
    history.undo();
    history.undo();
    assert.equal(history.document.material, undefined);
  });

  it("is found in the user's library", () => {
    const own = { ...PLYWOOD, id: "own-ply" };
    assert.equal(materialOf("own-ply", [own]), own);
    assert.equal(materialOf("own-ply"), null);
  });
});
