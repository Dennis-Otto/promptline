import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { designModel } from "../src/main/papercraft.ts";
import { reviewPrompt } from "../src/main/review.ts";
import { partMesh } from "../src/renderer/model3d/mesh.ts";
import { guideHtml, guideParts } from "../src/shared/assembly-guide.ts";
import {
  type Assembly,
  assemblyProblem,
  type Placement,
  placedOf,
  withThickness,
  worldBox,
} from "../src/shared/document/assembly.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { deviceFindings } from "../src/shared/document/device-check.ts";
import { packProject, unpackProjectFile } from "../src/shared/document/file.ts";
import type { Document, Layer } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { projectSteps } from "../src/shared/document/steps.ts";
import { partSize } from "../src/shared/guide-plates.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  type AssembleRequest,
  assembleParts,
} from "../src/shared/solid/assemble.ts";
import {
  buildParts,
  type ChosenPart,
  partSteps,
} from "../src/shared/solid/build.ts";
import { checkBuild } from "../src/shared/solid/check.ts";
import { contactOf } from "../src/shared/solid/contact.ts";
import { areCopies } from "../src/shared/solid/copies.ts";
import {
  fitsWrong,
  holeFits,
  partFits,
  pinFits,
  sheetsOf,
} from "../src/shared/solid/fit.ts";
import { partFaces, pieceSight } from "../src/shared/solid/mark-check.ts";
import {
  type ModelPart,
  modelReport,
  type SolidModel,
  solidModel,
} from "../src/shared/solid/model.ts";
import { letterEdit } from "../src/shared/solid/part-letters.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";
import {
  inPlate,
  partBox,
  pegClear,
  pegsOf,
  platePieces,
} from "../src/shared/solid/plates.ts";
import {
  objectSheets,
  ownThickness,
  ownThicknesses,
  plateSheets,
} from "../src/shared/solid/sheets.ts";
import {
  BASE,
  FRONT,
  THICK_KIT,
  thickDrawing,
  thickKit,
  WALL,
} from "./thick-kit.ts";

/** A document changed by operations. */
const with_ = (document: Document, ...operations: Operation[]) =>
  applyAll(document, operations).document;

const chosenOf = (document: Document) =>
  buildParts(solidParts(document), document.assembly, WALL);

const modelOf = (document: Document) => solidModel(document, []);
const partOf = (model: SolidModel, id: string) =>
  model.parts.find((part) => part.id === id) as ModelPart;

/** The kit with a part at another place. */
function moved(
  id: string,
  change: Partial<Placement>,
  kit = thickKit(),
): Document {
  const assembly = kit.assembly as Assembly;
  return with_(kit, {
    type: "set-assembly",
    assembly: {
      ...assembly,
      parts: {
        ...assembly.parts,
        [id]: { ...(assembly.parts[id] as Placement), ...change },
      },
    },
  });
}

describe("the thickness of a placed part", () => {
  it("is its own, else that of the material, and is more than 0 and at most 500 mm", () => {
    const placement: Placement = { at: [0, 0, 0], facing: "up", turn: 0 };
    const size = { width: 10, height: 20 };
    assert.equal(worldBox(placement, size, 3).min[2], -3);
    assert.equal(worldBox({ ...placement, thickness: 5 }, size, 3).min[2], -5);
    const problem = (thickness: unknown) =>
      assemblyProblem({ parts: { a: { ...placement, thickness } } });
    assert.equal(problem(5), null);
    for (const wrong of [0, -1, 501, "5", null, Number.NaN]) {
      assert.equal(
        problem(wrong),
        "the part a is wrong: its thickness is more than 0 and at most 500 mm",
      );
    }
  });

  it("stays in the project file, and a project without it opens as before", async () => {
    const kit = thickKit();
    const again = unpackProjectFile(packProject(kit, "1.0.0")).document;
    assert.deepEqual(again.assembly, kit.assembly);
    const plain = with_(thickDrawing(), {
      type: "set-assembly",
      assembly: {
        parts: { base: { at: [0, 90, 3], facing: "up", turn: 0 } },
      },
    });
    const opened = unpackProjectFile(packProject(plain, "1.0.0")).document;
    assert.deepEqual(opened.assembly, plain.assembly);
    assert.equal("thickness" in partOf(modelOf(opened), "base"), false);
  });

  it("is set for the parts that some objects outline, and taken away again", () => {
    const placement: Placement = { at: [0, 0, 0], facing: "up", turn: 0 };
    const assembly: Assembly = {
      parts: {
        a: placement,
        "b:0": placement,
        "b:2": placement,
        ba: placement,
      },
      thickness: 4,
    };
    assert.deepEqual(placedOf(assembly, new Set(["b"])), ["b:0", "b:2"]);
    assert.deepEqual(placedOf(assembly, new Set(["a", "none"])), ["a"]);
    assert.deepEqual(placedOf(undefined, new Set(["a"])), []);
    const thick = withThickness(assembly, ["a", "b:2"], 5);
    assert.deepEqual(
      Object.values(thick.parts).map((part) => part.thickness),
      [5, undefined, 5, undefined],
    );
    assert.equal(thick.thickness, 4);
    assert.deepEqual(withThickness(thick, ["a", "b:2"], undefined), assembly);
  });
});

describe("the sheets of an assembly", () => {
  it("are the thicknesses that the parts of a plate share, which a part placed later takes", () => {
    const kit = thickKit();
    const parts = solidParts(kit);
    assert.deepEqual(
      [...plateSheets(kit, parts)],
      [
        [1, BASE],
        [2, FRONT],
      ],
    );
    const assembly = kit.assembly as Assembly;
    const { front: _, ...others } = assembly.parts;
    // A second part on the plate of the base that isn't placed: 5 mm as well.
    const second = with_(
      kit,
      {
        type: "add-object",
        layer: (kit.layers[0] as Layer).id,
        index: 0,
        object: {
          ...(kit.objects.front as NonNullable<Document["objects"][string]>),
          id: "second",
          transform: [
            1,
            0,
            0,
            1,
            (kit.objects.base?.transform[4] ?? 0) + 0,
            150,
          ],
        },
      },
      { type: "set-assembly", assembly: { ...assembly, parts: others } },
    );
    const own = ownThicknesses(second, solidParts(second), WALL);
    assert.deepEqual([...own].sort(), [
      ["base", BASE],
      ["second", BASE],
    ]);
    // Parts of several thicknesses on one plate are of no sheet.
    const mixed = moved("back", { thickness: 4 });
    assert.equal(plateSheets(mixed, solidParts(mixed)).has(0), false);
    const both = moved("left", { thickness: 4 });
    assert.equal(plateSheets(both, solidParts(both)).has(0), false);
  });

  it("are as asked, by parts or by a plate, none for the thickness of the material", () => {
    assert.equal(ownThickness(null, 3), undefined);
    assert.equal(ownThickness(3.0004, 3), undefined);
    assert.equal(ownThickness(3, null), 3);
    assert.equal(ownThickness(5, 3), 5);
    const kit = thickKit();
    const parts = solidParts(kit);
    const own = ownThicknesses(kit, parts, WALL, [
      { thickness: 4, plate: 0 },
      { thickness: 6, parts: ["left"] },
      { thickness: WALL, parts: ["base"] },
      { thickness: null, plate: 2 },
    ]);
    assert.deepEqual(
      [...own],
      [
        ["back", 4],
        ["left", 6],
        ["right", 4],
      ],
    );
  });

  it("are told of the objects of the outlines, at once where no part has one", () => {
    assert.deepEqual(
      [...objectSheets(thickKit(), WALL)],
      [
        ["base", BASE],
        ["front", FRONT],
      ],
    );
    assert.equal(objectSheets(thickDrawing(), WALL).size, 0);
  });
});

describe("the fit of parts of several thicknesses", () => {
  it("fills each slot by the part that is as thick as it is deep, whatever its own is", () => {
    const chosen = chosenOf(thickKit());
    assert.deepEqual(sheetsOf(chosen, WALL), [FRONT, WALL, BASE]);
    const fits = partFits(chosen, WALL);
    assert.deepEqual(fits.filter(fitsWrong), []);
    // The gaps of the walls at the base are as deep as the base is thick, 5 mm: 60 mm
    // of the back between and beside its tabs, and its two gaps for the sides.
    const back = fits.find((fit) => fit.name === "back");
    assert.deepEqual([back?.slots, back?.empty], [90, 0]);
    // Where nothing says that the base is thicker, only its gaps for the sides are slots.
    const flat = with_(thickKit(), {
      type: "set-assembly",
      assembly: {
        parts: Object.fromEntries(
          THICK_KIT.map(({ id, placement: { thickness: _, ...rest } }) => [
            id,
            rest,
          ]),
        ),
      },
    });
    const flatBack = partFits(chosenOf(flat), WALL).find(
      (fit) => fit.name === "back",
    );
    assert.equal(flatBack?.slots, 30);
  });

  it("says which slots stay empty, of a part that is gone, and which part lies inside another", () => {
    const kit = thickKit();
    const assembly = kit.assembly as Assembly;
    const { base: _, ...others } = assembly.parts;
    const without = with_(kit, {
      type: "set-assembly",
      assembly: {
        ...assembly,
        parts: {
          ...others,
          left: { ...(others.left as Placement), thickness: BASE },
        },
      },
    });
    const back = partFits(chosenOf(without), WALL).find(
      (fit) => fit.name === "back",
    );
    assert.equal(back?.empty, 60);
    // A base moved up into the feet of the walls lies in them.
    const raised = partFits(
      chosenOf(moved("base", { at: [0, 90, BASE + 3] })),
      WALL,
    );
    assert.ok(raised.some((fit) => fit.inside > 20));
    // Below the floor by its own thickness, not by that of the material.
    const low = partFits(chosenOf(moved("base", { at: [0, 90, 4] })), WALL);
    assert.equal(low.find((fit) => fit.name === "base")?.below, 1);
  });

  it("measures a hole halfway through its own part, by the material of the one in it", () => {
    const chosen = chosenOf(thickKit());
    const fits = holeFits(chosen, WALL);
    // Each slot of the base holds a tab that fills it.
    assert.deepEqual(
      fits.map((fit) => [fit.part.name, fit.pin.name, fit.filled, fit.reach]),
      [
        ["base", "back", 1, 0],
        ["base", "back", 1, 0],
        ["base", "left", 1, 0],
        ["base", "right", 1, 0],
        ["base", "front", 1, 0],
        ["base", "front", 1, 0],
      ],
    );
    assert.ok(
      pinFits(chosen, WALL, thickKit()).every(
        ({ tight, loose }) => !(tight || loose),
      ),
    );
    // A front of 4 mm reaches into the material round its slots of 2 mm.
    const tight = pinFits(
      chosenOf(moved("front", { thickness: 4 })),
      WALL,
    ).filter((fit) => fit.tight);
    assert.deepEqual(
      tight.map(({ fit }) => fit.pin.name),
      ["front", "front"],
    );
  });

  it("follows a hinge through a hole of a part of its own thickness", () => {
    // A hinge through the slot of the front, whose middle lies 2.5 mm deep in the base.
    const kit = thickKit();
    const joints = {
      Turn: {
        kind: "hinge" as const,
        part: "front",
        base: "back",
        from: [35, 11, 0] as const,
        to: [35, 11, 10] as const,
        min: 0,
        max: 90,
      },
    };
    const hinged = with_(kit, {
      type: "set-assembly",
      assembly: { ...(kit.assembly as Assembly), joints },
    });
    assert.equal(pinFits(chosenOf(hinged), WALL, hinged).length, 6);
  });
});

describe("assembling parts of several thicknesses", () => {
  const assembled = (document: Document, request: AssembleRequest = {}) =>
    assembleParts(document, solidParts(document), WALL, request);
  const SHEETS = [
    { thickness: BASE, plate: 1 },
    { thickness: FRONT, parts: ["front"] },
  ];

  it("joins them by slots as wide as the part that goes through, not as their own part", () => {
    const drawing = thickDrawing();
    // All as thick as the material, no slot takes a part: the tabs are longer than it.
    assert.deepEqual(assembled(drawing).groups, []);
    const done = assembled(drawing, { sheets: SHEETS });
    assert.deepEqual(done.loose, []);
    assert.deepEqual(done.wrong, []);
    assert.deepEqual(
      done.groups.map(({ parts }) => [...parts].sort()),
      [["back", "base", "front", "left", "right"]],
    );
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(done.parts).map(([id, { thickness }]) => [
          id,
          thickness,
        ]),
      ),
      {
        base: BASE,
        back: undefined,
        left: undefined,
        right: undefined,
        front: FRONT,
      },
    );
    // The front of 2 mm goes into the slots of 2 mm and no wall does.
    assert.deepEqual(done.parts.front?.at, [10, 10, BASE + 40]);
    // Assembled again, they keep their thicknesses.
    const again = with_(drawing, {
      type: "set-assembly",
      assembly: { parts: done.parts },
    });
    assert.deepEqual(assembled(again).parts, done.parts);
  });

  it("tells copies of an outline apart by their thickness", () => {
    // Two boards of one outline with a slot of 5 mm and one of 3 mm for each other.
    let drawing = thickDrawing();
    const layer = (drawing.layers[0] as Layer).id;
    drawing = with_(
      drawing,
      ...THICK_KIT.map(({ id }) => ({ type: "remove-object", id }) as const),
      ...["thick", "thin", "other"].map(
        (id, index): Operation => ({
          type: "add-object",
          layer,
          index,
          object: {
            ...(thickDrawing().objects.front as NonNullable<
              Document["objects"][string]
            >),
            id,
            name: id,
            d: "M0 0 H47.5 V20 H52.5 V0 H100 V40 H51.5 V20 H48.5 V40 H0 Z",
            transform: [1, 0, 0, 1, 10, 10 + index * 60],
          } as Document["objects"][string] & object,
        }),
      ),
    );
    const done = assembled(drawing, {
      sheets: [{ thickness: BASE, parts: ["thick"] }],
    });
    // The thick one takes a thin one in its slot of 3 mm, which holds it in its of 5 mm.
    assert.ok(
      done.groups.some(
        ({ parts }) => parts.includes("thick") && parts.length > 1,
      ),
      JSON.stringify(done.groups),
    );
    assert.deepEqual(done.wrong, []);
    const parts = solidParts(drawing);
    const [thick, thin, other] = parts as [SolidPart, SolidPart, SolidPart];
    const placed = with_(drawing, {
      type: "set-assembly",
      assembly: {
        parts: {
          ...done.parts,
          other: { ...(done.parts.other as Placement), thickness: WALL },
        },
      },
    });
    assert.equal(areCopies(placed, thick, thin, 0.01), false);
    assert.equal(areCopies(placed, thin, other, 0.01), true);
  });

  it("puts a box together whose front is of thinner acrylic and whose lid is thicker, flush outside", () => {
    let drawing = with_(
      thickDrawing(),
      ...THICK_KIT.map(({ id }) => ({ type: "remove-object", id }) as const),
    );
    drawing = with_(
      drawing,
      ...boxEdit(
        drawing,
        {
          width: 60,
          depth: 50,
          height: 40,
          thickness: WALL,
          lid: true,
          hinged: true,
          outer: true,
        },
        { x: 0, y: 0, layer: (drawing.layers[0] as Layer).id },
      ).operations,
    );
    const parts = solidParts(drawing);
    const named = (name: string) =>
      parts.find((part) => part.name.toLowerCase().includes(name)) as SolidPart;
    const [front, lid] = [named("front"), named("lid")];
    const done = assembled(drawing, {
      sheets: [
        { thickness: FRONT, parts: [front.id] },
        { thickness: BASE, parts: [lid.id] },
      ],
    });
    assert.deepEqual(done.loose, []);
    const boxOfPart = (part: SolidPart) =>
      worldBox(done.parts[part.id] as Placement, part.box, WALL);
    // The front lies by its face outside and is 2 mm deep; the lid lies on the walls.
    const near = Math.min(...parts.map((part) => boxOfPart(part).min[1]));
    assert.equal(boxOfPart(front).min[1], near);
    assert.ok(
      Math.abs(boxOfPart(front).max[1] - boxOfPart(front).min[1] - FRONT) <
        1e-6,
    );
    const top = boxOfPart(named("back")).max[2];
    assert.ok(Math.abs(boxOfPart(lid).min[2] - top) < 1e-6);
    assert.ok(Math.abs(boxOfPart(lid).max[2] - top - BASE) < 1e-6);
  });
});

describe("the model of parts of several thicknesses", () => {
  it("has the thickness of each part where it isn't the material's, and counts them", () => {
    const kit = thickKit();
    const model = modelOf(kit);
    assert.equal(model.thickness, WALL);
    assert.deepEqual(
      model.parts.map(({ id, thickness }) => [id, thickness]),
      [
        ["back", undefined],
        ["left", undefined],
        ["right", undefined],
        ["base", BASE],
        ["front", FRONT],
      ],
    );
    // Its key says it, so that the view draws it anew.
    const back = partOf(model, "back");
    const thinner = modelOf(moved("base", { thickness: 4 }, kit));
    assert.notEqual(partOf(thinner, "base").key, partOf(model, "base").key);
    assert.ok(partOf(thinner, "back") === back);
    assert.deepEqual(model.min, [0, 0, 0]);
    assert.deepEqual(modelReport(model).sheets, [
      { mm: FRONT, parts: 1 },
      { mm: WALL, parts: 3 },
      { mm: BASE, parts: 1 },
    ]);
    assert.equal(modelReport(modelOf(thickDrawing())).sheets, undefined);
  });

  it("draws, holds and looks through each part as thick as it is", () => {
    const model = modelOf(thickKit());
    const base = partOf(model, "base");
    const mesh = partMesh(base, model.thickness);
    assert.deepEqual([mesh.min[2], mesh.max[2]], [0, BASE]);
    assert.deepEqual(partBox(base, WALL).min[2], 0);
    assert.equal(inPlate(base, WALL, [5, 5, 0.5]), true);
    const front = partOf(model, "front");
    assert.equal(inPlate(front, WALL, [60, 11.5, 30]), true);
    assert.equal(inPlate(front, WALL, [60, 12.5, 30]), false);
    // The pieces of its edge lie halfway through it.
    assert.ok(
      platePieces(front, WALL).some(({ at }) => Math.abs(at[1] - 11) < 1e-9),
    );
  });

  it("finds what passes through a hole of a thick part, and how far it comes out", () => {
    const model = modelOf(thickKit());
    const pegs = pegsOf(model.parts, model.thickness);
    assert.deepEqual(
      pegs.map(({ one, other }) => [one, other]),
      ["back", "left", "right", "front"].map((other) => ["base", other]),
    );
    const parts = new Map(model.parts.map((part) => [part.id, part]));
    const [peg] = pegs as [(typeof pegs)[0]];
    // The tab reaches through all 5 mm: the wall goes up by as much.
    const clear = pegClear(peg, parts, model.thickness, peg.other, 1);
    assert.ok(clear >= 4.5 && clear <= 5.5, String(clear));
  });

  it("tells which parts touch by their own thickness", () => {
    const contact = contactOf(modelOf(thickKit()));
    assert.equal(contact.touches("base", "front"), true);
    assert.equal(contact.touches("front", "left"), true);
    assert.equal(contact.floor("base"), true);
    // A front of 2 mm that stands 2 mm before the sides leaves a gap to them, which one
    // of 3 mm would close.
    const apart = contactOf(modelOf(moved("front", { at: [10, 8.5, 45] })));
    assert.equal(apart.touches("front", "left"), false);
  });

  it("is what papercraft takes of a part and of the whole", () => {
    const model = modelOf(thickKit());
    const heights = (points: readonly (readonly number[])[]) =>
      points.map((point) => point[2] as number);
    const base = designModel(model, "base");
    assert.equal(Math.min(...heights(base.positions)), 0);
    assert.equal(Math.max(...heights(base.positions)), BASE);
    assert.equal(Math.min(...heights(designModel(model).positions)), 0);
  });
});

describe("a build of parts of several thicknesses", () => {
  it("presses each as deep as it is, and measures it so", () => {
    const kit = thickKit();
    const planned = chosenOf(kit).map((each) => ({ ...each, decals: [] }));
    const depth = (each: ChosenPart) =>
      partSteps({ ...each, outline: "a.svg", decals: [] }, WALL).find(
        ({ command }) => command === "solid.extrude",
      )?.params.distance;
    assert.deepEqual(planned.map(depth), [WALL, WALL, WALL, BASE, FRONT]);
    const bodies = planned.map((each) => {
      const thick = depth(each) as number;
      return {
        name: each.name,
        bbox: worldBox(each.placement, each.part.box, WALL),
        volume_mm3: each.part.area * thick,
      };
    });
    const problems = (bodiesNow: typeof bodies) =>
      checkBuild(kit, solidParts(kit), planned, WALL, true, {
        bodies: bodiesNow,
        canvases: [],
        overlaps: [],
      });
    assert.deepEqual(problems(bodies), []);
    // A base of 3 mm is one too thin.
    const thin = bodies.map((body) =>
      body.name === "base"
        ? { ...body, volume_mm3: (body.volume_mm3 * WALL) / BASE }
        : body,
    );
    assert.deepEqual(
      problems(thin).map(({ kind }) => kind),
      ["body-volume"],
    );
  });
});

describe("the faces and the letters of parts of several thicknesses", () => {
  it("have the back of a part behind all of its own material", () => {
    const kit = thickKit();
    const chosen = chosenOf(kit);
    const base = chosen.find((each) => each.name === "base") as ChosenPart;
    const [front, back] = partFaces(kit, base, WALL);
    const at = base.part.inside;
    assert.equal(front.world(at)[2], BASE);
    assert.equal(back.world(at)[2], 0);
    assert.equal(back.onPlate([5, 5, 1]).depth, 1);
    // The light from below reaches it where the base ends, not 3 mm down in it.
    const sight = pieceSight(kit, chosen, WALL);
    const index = chosen.indexOf(base);
    assert.equal(sight.light(index, sight.faces(index)[1], at), 1);
  });

  it("score a letter as far from the edge as its own part is thick", () => {
    const kit = thickKit();
    const edit = letterEdit(kit, 1, { parts: ["base"] });
    const [place] = edit.places;
    assert.ok(place?.spot);
    const { box } = place.spot;
    const { x, y } = place.part.box;
    // 3 mm for a part of 5 mm, at the most, where the material of 1 mm gives 1.5 mm.
    assert.ok(box.x - x >= 3 && box.y - y >= 3);
  });
});

describe("the list of the parts of a guide", () => {
  const text = textOf("en");

  it("says how thick each is where a kit has several sheets, and nothing where it has one", () => {
    const kit = thickKit();
    const parts = guideParts(kit);
    assert.deepEqual(
      parts.map(({ name, sheets }) => [name, sheets]),
      [
        ["base", [BASE]],
        ["back", [WALL]],
        ["left", [WALL]],
        ["right", [WALL]],
        ["front", [FRONT]],
      ],
    );
    assert.equal(
      partSize(parts[0] as (typeof parts)[0], text),
      "120 × 90 × 5 mm",
    );
    const html = guideHtml(
      {
        title: "Tray",
        tools: [],
        cover: null,
        parts,
        steps: [{ text: "Glue.", parts: ["A"], pictures: [] }],
      },
      text,
    );
    assert.match(html, /100 × 45 × 2 mm/);
    assert.match(html, /66 × 45 × 3 mm/);
    assert.equal(guideParts(thickDrawing())[0]?.sheets, undefined);
    // A part of the guide of pieces of two sheets names both, in the user's language.
    const [walls] = guideParts(
      moved("front", { thickness: 2.5 }),
      [
        { name: "Walls", ids: ["back", "front"] },
        { name: "Base", ids: ["base"] },
      ],
      WALL,
    );
    assert.deepEqual(walls?.sheets, [2.5, WALL]);
    assert.match(
      partSize({ width: 100, height: 45, sheets: [2.5, 3] }, textOf("de")),
      /^100 × 45 × 2,5 \/ 3 mm$/,
    );
    assert.equal(partSize({ width: 100, height: 45 }, text), "100 × 45 mm");
  });
});

describe("the check of parts of several thicknesses", () => {
  const VALUES = { power: 60, speed: 12, passes: 1 };
  const kinds = (document: Document) =>
    checkDocument(document).filter(({ kind }) => kind === "other-sheet");
  /** The kit on a layer that cuts by values, as a material sets them. */
  const cutting = () => {
    const kit = thickKit();
    return with_(kit, {
      type: "update-layer",
      id: (kit.layers[0] as Layer).id,
      patch: { process: "cut", laser: VALUES },
    });
  };

  it("names the parts of another sheet that the laser cuts by the values of the others", () => {
    const document = cutting();
    const layer = (document.layers[0] as Layer).id;
    assert.deepEqual(
      kinds(document).map(({ size, ids, layer, severity }) => [
        size,
        ids,
        layer,
        severity,
      ]),
      [
        [BASE, ["base"], layer, "warning"],
        [FRONT, ["front"], layer, "warning"],
      ],
    );
    const [first] = kinds(document) as [ReturnType<typeof kinds>[0]];
    assert.match(
      reviewPrompt([first], document),
      /are 5 mm thick, but the laser cuts them by the same values as parts of another thickness: put them on a layer of their own/,
    );
    // Without a part of another sheet, nothing.
    assert.deepEqual(kinds(thickDrawing()), []);
  });

  it("leaves them alone on a layer with values of their own", () => {
    let document = cutting();
    const own = (id: string, laser: typeof VALUES, ids: string[]) => {
      document = with_(
        document,
        {
          type: "add-layer",
          index: document.layers.length,
          layer: {
            id,
            name: id,
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
            laser,
          },
        },
        ...ids.map(
          (object, index): Operation => ({
            type: "move-object",
            id: object,
            layer: id,
            index,
          }),
        ),
      );
    };
    // The same values on another layer are the same values.
    own("thick", VALUES, ["base"]);
    assert.deepEqual(
      kinds(document).map(({ size, layer }) => [size, layer]),
      [
        [BASE, "thick"],
        [FRONT, (document.layers[0] as Layer).id],
      ],
    );
    own("thicker", { ...VALUES, speed: 6 }, ["base"]);
    own("acrylic", { ...VALUES, speed: 20 }, ["front"]);
    assert.deepEqual(kinds(document), []);
  });

  it("holds the webs of a part to its own thickness", () => {
    // The slots of the base lie 10 mm from its edge: enough for 10 mm of wood, not for 14 mm.
    const webs = (document: Document) =>
      checkDocument(document).filter(({ kind }) => kind === "thin-web");
    assert.deepEqual(webs(cutting()), []);
    const thick = webs(moved("base", { thickness: 10 }));
    assert.deepEqual(
      thick.map(({ size }) => size),
      [],
    );
    const thicker = webs(moved("base", { thickness: 14 }));
    assert.deepEqual(
      thicker.map(({ size, ids }) => [size, ids]),
      [[11.3, ["base"]]],
    );
  });

  it("holds the thickest part of a step to what its device takes", () => {
    const kit = with_(thickKit(), {
      type: "set-artboard",
      artboard: { width: 304.8, height: 304.8, machine: "c1" },
    });
    const steps = projectSteps(kit);
    const sheets = objectSheets(kit, 2);
    const found = (map?: ReadonlyMap<string, number>) =>
      deviceFindings(kit, steps, 2, map)
        .filter(({ kind }) => kind === "too-thick")
        .map(({ step, size }) => [step, size]);
    assert.deepEqual(found(), []);
    assert.equal(found(sheets).length, 1);
    assert.equal(found(sheets)[0]?.[1], 3);
  });
});
