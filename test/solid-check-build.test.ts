import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import {
  buildParts,
  type ChosenPart,
  type DecalPlan,
  faceStep,
  MARK_PIXELS,
  type PartBuild,
  partDecals,
  partSteps,
  pictureSteps,
  WOOD,
} from "../src/shared/solid/build.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import {
  ASSEMBLED,
  boxDocument,
  PLACED,
  PNG,
  placedWith,
  T,
  text,
} from "./solid-check-box.ts";

const BOX = boxDocument();
const PARTS = solidParts(BOX);

/** A value as it goes to SolidCraft, as JSON, where -0 is 0. */
function wire<V>(value: V): V {
  return JSON.parse(JSON.stringify(value)) as V;
}

/** The part of the box of a name, placed as the assembly says. */
function chosen(name: string, assembly = ASSEMBLED): ChosenPart {
  return buildParts(PARTS, assembly, T).find(
    (each) => each.name === name,
  ) as ChosenPart;
}

/** The pictures of a part of the box, without the data of what they show. */
function decalsOf(
  document: Document,
  part: ChosenPart,
): (Omit<DecalPlan, "source"> & { source: string })[] {
  return partDecals(document, part, T).map((decal) => ({
    ...decal,
    source: decal.source.kind,
  }));
}

describe("the parts that a build of the box takes", () => {
  it("lie flat as on their plates while the assembly places none", () => {
    for (const assembly of [undefined, { parts: {} }]) {
      const flat = buildParts(PARTS, assembly, T);
      assert.deepEqual(
        flat.map((each) => each.name),
        ["Bottom", "Lid", "Front", "Back", "Left", "Right"],
      );
      assert.deepEqual(flat[2]?.placement, {
        at: [10, -80, T],
        facing: "up",
        turn: 0,
      });
    }
  });

  it("are those that the assembly places, in the order of the plates", () => {
    const some = buildParts(
      PARTS,
      { parts: { left: PLACED.left, front: PLACED.front } },
      T,
    );
    assert.deepEqual(
      some.map((each) => [each.name, each.placement]),
      [
        ["Front", PLACED.front],
        ["Left", PLACED.left],
      ],
    );
  });

  it("each have a name of their own, a number after one that another has, the id for none", () => {
    const named = (name: string) => (part: (typeof PARTS)[number]) => ({
      ...part,
      name,
    });
    const renamed = PARTS.map((part) =>
      part.id === "bottom"
        ? named("   ")(part)
        : ["back", "left"].includes(part.id)
          ? named("Wall")(part)
          : part.id === "right"
            ? named(" Wall ")(part)
            : part,
    );
    assert.deepEqual(
      buildParts(renamed, ASSEMBLED, T).map((each) => each.name),
      ["bottom", "Lid", "Front", "Wall", "Wall (2)", "Wall (3)"],
    );
    // A part that has such a name itself keeps it, alone.
    const own = renamed.map((part) =>
      part.id === "lid" ? named("Wall (2)")(part) : part,
    );
    assert.deepEqual(
      buildParts(own, ASSEMBLED, T).map((each) => each.name),
      ["bottom", "Wall (2)", "Front", "Wall", "Wall (3)", "Wall (4)"],
    );
  });
});

describe("the pictures on the faces of a part", () => {
  it("lie on the front of the box, its middle over the handle, and on its back turned over sideways", () => {
    const [front, back] = decalsOf(BOX, chosen("Front"));
    assert.deepEqual(wire(front), {
      name: "Front marks",
      side: "front",
      source: "svg",
      // SolidCraft finds the face on the material, beside the handle.
      pick: [25, 0, 30],
      centre: [50, 0, 20],
      right: [1, 0, 0],
      up: [0, 0, 1],
      normal: [0, -1, 0],
      width: 100,
      height: 40,
      mirrored: false,
      resolution: 1000,
    });
    assert.deepEqual(wire(back), {
      ...wire(front),
      name: "Front back marks",
      side: "back",
      pick: [25, T, 30],
      centre: [50, T, 20],
      right: [-1, 0, 0],
      normal: [0, 1, 0],
    });
    const [frontSvg, backSvg] = partDecals(BOX, chosen("Front"), T).map(
      (decal) => (decal.source.kind === "svg" ? decal.source.svg : ""),
    );
    assert.match(frontSvg as string, /id="Hello"/);
    assert.doesNotMatch(frontSvg as string, /Front back/);
    assert.match(backSvg as string, /id="Front back"/);
  });

  it("lie on a back turned over upside down with its up down", () => {
    const upsideDown = placedWith({
      front: {
        ...PLACED.front,
        back: { plate: 1, at: [10, 100], flip: "upside-down" },
      },
    });
    const [, back] = decalsOf(BOX, chosen("Front", upsideDown));
    assert.deepEqual(
      wire({ centre: back?.centre, right: back?.right, up: back?.up }),
      { centre: [50, T, 20], right: [1, 0, 0], up: [0, 0, -1] },
    );
  });

  it("go from the bottom up, the drawings between two pictures as one, each picture its own", () => {
    const [ring, photo] = partDecals(BOX, chosen("Right"), T);
    assert.equal(ring?.name, "Right marks 1");
    assert.equal(ring?.source.kind, "svg");
    assert.match(
      ring?.source.kind === "svg" ? ring.source.svg : "",
      /id="ring"/,
    );
    assert.deepEqual(photo, {
      name: "Right marks 2",
      side: "front",
      source: { kind: "picture", src: PNG, type: "png" },
      pick: [100, 30, 20],
      centre: [100, 30, 20],
      // The directions of a picture come without the dust of sines, nor -0.
      right: [0, 1, 0],
      up: [0, 0, 1],
      normal: [1, 0, 0],
      width: 20,
      height: 10,
      mirrored: true,
      resolution: null,
    });
  });

  it("turn a picture with the part, as it turns on its plate", () => {
    const photo = BOX.objects.photo as DrawObject;
    // A quarter clockwise on the plate, its middle where it was.
    const turned = boxDocument({
      objects: {
        ...BOX.objects,
        photo: { ...photo, transform: [0, 1, -1, 0, 115, 140] },
      },
    });
    const [, picture] = partDecals(turned, chosen("Right"), T);
    assert.deepEqual(
      [picture?.centre, picture?.right, picture?.up, picture?.mirrored],
      [[100, 30, 20], [0, 0, -1], [0, 1, 0], false],
    );
    // On the lid, which lies: its right runs down the plate, to the front of the box.
    const lying = boxDocument({
      objects: {
        ...BOX.objects,
        photo: { ...photo, transform: [0, 1, -1, 0, 175, 30] },
      },
    });
    const onLid = partDecals(lying, chosen("Lid"), T).find(
      (decal) => decal.source.kind === "picture",
    );
    assert.deepEqual(
      [onLid?.centre, onLid?.right, onLid?.up],
      [
        [50, 30, 40],
        [0, -1, 0],
        [1, 0, 0],
      ],
    );
    const build: PartBuild = {
      ...chosen("Right"),
      outline: "part-6.svg",
      decals: [{ ...(picture as DecalPlan), file: "part-6-2.png" }],
    };
    assert.deepEqual(
      partSteps(build, T).find((step) => step.command === "canvas.decal")
        ?.params.angle,
      -90,
    );
  });

  it("take at most so many pixels, however large the part", () => {
    const wide: Document = {
      ...boxDocument(),
      artboard: { width: 600, height: 200 },
      plates: 1,
      layers: [
        {
          id: "cut",
          name: "cut",
          visible: true,
          locked: false,
          process: "cut",
          objects: ["shelf"],
        },
        {
          id: "engrave",
          name: "engrave",
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: ["Shelf"],
        },
      ],
      objects: {
        shelf: {
          id: "shelf",
          name: "Shelf",
          kind: "rect",
          width: 500,
          height: 100,
          cornerRadius: 0,
          transform: [1, 0, 0, 1, 10, 10],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
        Shelf: text("Shelf", 200, 50),
      },
    };
    const [shelf] = buildParts(solidParts(wide), undefined, T);
    const [decal] = partDecals(wide, shelf as ChosenPart, T);
    assert.equal(decal?.resolution, MARK_PIXELS);
    // A part without marks has no pictures.
    assert.deepEqual(partDecals(BOX, chosen("Bottom"), T), []);
  });
});

describe("the commands that build a part in SolidCraft", () => {
  it("draw its outline on its laser side, press it into the wood and lay its pictures on it", () => {
    const right = chosen("Right");
    const [ring, photo] = partDecals(BOX, right, T) as DecalPlan[];
    const build: PartBuild = {
      ...right,
      outline: "part-6.svg",
      decals: [
        { ...(ring as DecalPlan), file: "part-6-1.svg" },
        { ...(photo as DecalPlan), file: "part-6-2.png" },
      ],
    };
    assert.deepEqual(wire(partSteps(build, T)), [
      {
        command: "component.create",
        params: { name: "Right", parent: "root", activate: true },
      },
      {
        command: "sketch.create",
        params: {
          plane: { origin: [100, 0, 40], x_dir: [0, 1, 0], y_dir: [0, 0, 1] },
          name: "Right outline",
        },
      },
      {
        command: "sketch.insert_svg",
        params: { path: "part-6.svg", at: [0, 0], size_from: "viewbox" },
      },
      { command: "sketch.finish", params: {} },
      {
        command: "solid.extrude",
        params: {
          distance: T,
          direction: "negative",
          operation: "new",
          name: "Right",
          body_name: "Right",
        },
      },
      {
        command: "appearance.assign",
        params: { bodies: ["Right"], color: WOOD },
      },
      // Drawings at the pixels of their size, a picture at its own.
      {
        command: "canvas.decal",
        params: {
          path: "part-6-1.svg",
          face: [100, 30, 20],
          width: 60,
          angle: 0,
          resolution: 600,
          name: "Right marks 1",
        },
      },
      {
        command: "canvas.decal",
        params: {
          path: "part-6-2.png",
          face: [100, 30, 20],
          width: 20,
          angle: 0,
          name: "Right marks 2",
        },
      },
      // The picture is mirrored on its plate.
      {
        command: "canvas.edit",
        params: { canvas: "Right marks 2", flip: true },
      },
      { command: "component.activate", params: { component: "root" } },
    ]);
  });

  it("lay the pictures on the faces of the part's body by their index, once it is built", () => {
    const right = chosen("Right");
    const [ring, photo] = partDecals(BOX, right, T) as DecalPlan[];
    const build: PartBuild = {
      ...right,
      outline: "part-6.svg",
      decals: [
        { ...(ring as DecalPlan), file: "part-6-1.svg" },
        { ...(photo as DecalPlan), file: "part-6-2.png" },
      ],
    };
    // The one flat face of its body that looks the way of its laser side.
    assert.deepEqual(wire(faceStep(build, "front")), {
      command: "model.select",
      params: {
        kind: "face",
        body: "Right",
        type: "plane",
        normal: [1, 0, 0],
        mode: "one",
      },
    });
    const steps = wire(pictureSteps(build, new Map([["front", 0]])));
    assert.deepEqual(steps[0], {
      command: "component.activate",
      params: { component: "Right" },
    });
    assert.deepEqual(
      steps.flatMap((step) =>
        step.command === "canvas.decal" ? [step.params.face] : [],
      ),
      [
        { face: [100, 30, 20], body: "Right", index: 0 },
        { face: [100, 30, 20], body: "Right", index: 0 },
      ],
    );
    // The mirrored picture flipped, then the root again.
    assert.deepEqual(
      steps.slice(-2).map((step) => step.command),
      ["canvas.edit", "component.activate"],
    );
    // A side that SolidCraft gave no face for takes the face at the point.
    assert.deepEqual(
      wire(pictureSteps(build, new Map([["back", 3]])))[1]?.params.face,
      [100, 30, 20],
    );
  });

  it("end with the root again for a part without pictures", () => {
    const steps = partSteps(
      { ...chosen("Bottom"), outline: "part-1.svg", decals: [] },
      T,
    );
    assert.deepEqual(
      steps.map((step) => step.command),
      [
        "component.create",
        "sketch.create",
        "sketch.insert_svg",
        "sketch.finish",
        "solid.extrude",
        "appearance.assign",
        "component.activate",
      ],
    );
  });
});
