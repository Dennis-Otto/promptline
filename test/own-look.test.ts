import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOOKS } from "../src/shared/document/look.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import {
  documentLook,
  lookByName,
  seeThrough,
  UNCUT,
} from "../src/shared/document/own-look.ts";

/** A design of a material of the user's own. */
const of = (name: string): Document => ({
  ...createDocument(),
  material: { id: "own-1", name },
});

/** How bright a colour is, roughly, from 0 to 765. */
const light = (color: string) =>
  [1, 3, 5].reduce(
    (sum, at) => sum + Number.parseInt(color.slice(at, at + 2), 16),
    0,
  );

describe("the look of the material of a design", () => {
  it("is that of a material that Promptline knows, and birch plywood where nothing says one", () => {
    for (const { id, name } of MATERIALS) {
      const known = { ...createDocument(), material: { id, name: name.en } };
      assert.equal(documentLook(known), LOOKS[id]);
      // Its own values say whether a laser cuts it, and its edge comes burnt.
      assert.equal(
        UNCUT.has(id),
        !MATERIALS.find((each) => each.id === id)?.laser.cut,
        id,
      );
    }
    assert.equal(documentLook(createDocument()), LOOKS["plywood-3"]);
    assert.equal(documentLook(of("Reststück 4 mm")), LOOKS["plywood-3"]);
    // An id such as "constructor" is no look of Object.prototype.
    assert.equal(
      documentLook({
        ...createDocument(),
        material: { id: "constructor", name: "Slate" },
      }),
      LOOKS.slate,
    );
  });

  it("is what the name of a material of the user's own says, in English and in German", () => {
    for (const [name, material] of [
      ["Schiefer rund 10 cm", "slate"],
      ["Slate coaster", "slate"],
      ["Aluvisitenkarte", "anodised-aluminium"],
      ["Acrylglas klar 3 mm", "acrylic-3"],
      ["Glas 4 mm", "glass"],
      ["Messing", "brass"],
      ["Stainless steel 1 mm", "steel"],
      ["Kork", "cork"],
      ["Filz", "felt"],
      ["Kraftpapier", "kraft"],
      ["Fotokarton", "card-1"],
      ["Stempelgummi", "rubber"],
      ["Oak plywood 4 mm", "oak"],
      ["Nussbaum massiv", "walnut-3"],
      ["Kirschbaum", "cherry"],
      ["Bambus", "bamboo"],
      ["Buche", "beech"],
      ["Ahorn", "maple"],
      ["Kiefer", "pine"],
      ["Pappel 5 mm", "poplar-3"],
      ["MDF 6 mm", "mdf-3"],
      ["Leder", "leather-2"],
    ] as const) {
      assert.equal(documentLook(of(name)).material, material, name);
    }
    // The same name gives the same look, by which the canvas keeps what it drew.
    assert.equal(lookByName("Kork"), lookByName("Kork"));
    assert.equal(lookByName("Irgendwas"), null);
    // Soft wood is no oak, though its German name holds one.
    assert.equal(lookByName("Weiches Holz"), null);
    assert.equal(lookByName("Räuchereiche")?.material, "oak");
  });

  it("is seen through where it is glass or an acrylic without a colour, or says so", () => {
    const through = (id: string, name: string) =>
      seeThrough({
        ...createDocument({ width: 10, height: 10 }),
        material: { id, name },
      });
    const clear = [
      ["acrylic-3", "Acrylic 3 mm"],
      ["own", "Plexiglas 4 mm"],
      ["own", "Glas 2 mm"],
      ["own", "Acryl orange transparent"],
    ] as const;
    const solid = [
      ["plywood-3", "Birch plywood 3 mm"],
      ["own", "Acryl schwarz"],
      ["own", "Acrylic mirror"],
      ["own", "Plexiglas opal"],
      ["own", "Clear pine"],
      ["slate", "Slate"],
    ] as const;
    for (const [id, name] of clear) {
      assert.equal(through(id, name), true, name);
    }
    for (const [id, name] of solid) {
      assert.equal(through(id, name), false, name);
    }
    assert.equal(seeThrough(createDocument({ width: 9, height: 9 })), false);
  });

  it("takes the colour that the name says, lighter where the laser frosts it or takes its dye, else darker", () => {
    const red = documentLook(of("Acryl Rot 3 mm"));
    assert.equal(red.sheet, "#b3272d");
    assert.ok(light(red.engrave) > light(red.sheet));
    assert.ok(light(red.cut) < light(red.score));
    const black = documentLook(of("Black leather"));
    assert.ok(light(black.engrave) > light(black.sheet) + 100);
    const blue = documentLook(of("Blauer Karton"));
    assert.ok(light(blue.engrave) < light(blue.sheet));
    // A wood keeps its own, and a word that only holds a colour says none.
    assert.equal(documentLook(of("Rotbuche")).sheet, "#dcb58b");
    assert.equal(
      documentLook(of("Acryl Karotte")).sheet,
      LOOKS["acrylic-3"]?.sheet,
    );
  });
});
