import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import {
  type Assembly,
  decalAngle,
  frameOf,
  type Placement,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import type { Transaction } from "../src/shared/document/history.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { MESSAGES, textOf } from "../src/shared/i18n.ts";
import type { DecalPlan } from "../src/shared/solid/build.ts";
import {
  type BuildProblem,
  type BuiltDesign,
  backOf,
  canvasPlace,
  centreMoves,
  checkBuild,
  culprits,
  designCanvases,
  dialMarks,
  faceSides,
  fitProblems,
  hiddenByAgent,
  hiddenLayers,
  missingParts,
  namedSide,
  oddSides,
  outOfBuild,
  type PlannedPart,
  problemText,
  type StoredCanvas,
  unplacedParts,
  uprightProblems,
} from "../src/shared/solid/check.ts";
import {
  ASSEMBLED,
  boxDocument,
  measuredBody,
  PLACED,
  perfectBuild,
  placedWith,
  planOf,
  storedCanvas,
  T,
  text,
} from "./solid-check-box.ts";

/** The box whose first plate says its outside and whose second its inside, as the user named them. */
const NAMED = boxDocument({ plateNames: ["Außen", "Innen"] });

/**
 * The problems of a build of a document, its parts placed so, as SolidCraft replies for
 * a build just as the plates say, but what `alter` changes.
 */
function problemsOf(
  document: Document,
  assembly: Assembly | undefined,
  alter: (
    built: BuiltDesign,
    planned: readonly PlannedPart[],
  ) => BuiltDesign = (built) => built,
  assembled = assembly !== undefined,
): BuildProblem[] {
  const { parts, planned } = planOf(document, assembly);
  return checkBuild(
    document,
    parts,
    planned,
    T,
    assembled,
    alter(perfectBuild(planned), planned),
  );
}

/** A build whose one body is changed, or gone where `change` gives null. */
function withBody(
  name: string,
  change: (
    body: BuiltDesign["bodies"][number],
    each: PlannedPart,
  ) => BuiltDesign["bodies"][number] | null,
) {
  return (
    built: BuiltDesign,
    planned: readonly PlannedPart[],
  ): BuiltDesign => ({
    ...built,
    bodies: built.bodies.flatMap((body) => {
      const each = planned.find((part) => part.name === body.name);
      const changed = body.name === name && each ? change(body, each) : body;
      return changed ? [changed] : [];
    }),
  });
}

/** A build whose one picture is changed, or gone where `change` gives null. */
function withCanvas(
  name: string,
  change: (canvas: StoredCanvas) => StoredCanvas | null,
) {
  return (built: BuiltDesign): BuiltDesign => ({
    ...built,
    canvases: built.canvases.flatMap((canvas) => {
      const changed = canvas.name === name ? change(canvas) : canvas;
      return changed ? [changed] : [];
    }),
  });
}

describe("the check of a build of a box against its plates", () => {
  it("finds nothing where SolidCraft built the box just as its plates say", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    // The fake reply of SolidCraft is where the panels lie, as worked out by hand.
    const front = measuredBody(planned[2] as PlannedPart);
    assert.deepEqual(front.bbox, { min: [0, 0, 0], max: [100, 3, 40] });
    assert.deepEqual(measuredBody(planned[1] as PlannedPart).bbox, {
      min: [0, 0, 37],
      max: [100, 60, 40],
    });
    assert.equal(planned.length, 6);
    assert.deepEqual(problemsOf(NAMED, ASSEMBLED), []);
  });

  it("finds a part that SolidCraft didn't build, built too thin or thick, elsewhere or mirrored", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    const right = planned.find((each) => each.name === "Right") as PlannedPart;
    // The right wall is lopsided by its cable hole: built mirrored, its material
    // balances on the other side of its middle.
    const { centroid, box } = right.part;
    assert.ok(centroid[0] - box.x > box.width / 2 + 0.25);
    const mirrored = worldPoint(
      frameOf(right.placement),
      [box.width - (centroid[0] - box.x), centroid[1] - box.y],
      T / 2,
    );
    const cases: [ReturnType<typeof withBody>, BuildProblem[]][] = [
      [
        withBody("Front", () => null),
        [{ kind: "body-missing", part: "Front" }],
      ],
      [
        withBody("Lid", (body) => ({
          ...body,
          volume_mm3: (body.volume_mm3 as number) / 2,
        })),
        [{ kind: "body-volume", part: "Lid", expected: 16719, actual: 8359 }],
      ],
      [
        withBody("Lid", ({ volume_mm3: _, ...body }) => body),
        [{ kind: "body-volume", part: "Lid", expected: 16719, actual: 0 }],
      ],
      // Within a hundredth of its volume, a part is as thick as it should be.
      [
        withBody("Lid", (body) => ({
          ...body,
          volume_mm3: (body.volume_mm3 as number) * 1.005,
        })),
        [],
      ],
      [
        withBody("Left", (body) => ({
          ...body,
          bbox: { min: body.bbox.min, max: [3, 60, 41] },
        })),
        [{ kind: "body-place", part: "Left" }],
      ],
      [
        withBody("Left", (body) => ({
          ...body,
          bbox: { min: [-1, 0, 0], max: body.bbox.max },
        })),
        [{ kind: "body-place", part: "Left" }],
      ],
      [
        withBody("Right", (body) => ({ ...body, center_of_mass: mirrored })),
        [{ kind: "body-shape", part: "Right" }],
      ],
      // Where SolidCraft doesn't say where the material balances, the shape is unchecked.
      [withBody("Right", ({ center_of_mass: _, ...body }) => body), []],
    ];
    for (const [alter, problems] of cases) {
      assert.deepEqual(problemsOf(NAMED, ASSEMBLED, alter), problems);
    }
  });

  it("finds a picture that is missing, on the wrong face, turned, mirrored, elsewhere or of another size", () => {
    const picture = (
      kind: BuildProblem["kind"],
      part: string,
      name: string,
      degrees?: number,
    ) =>
      ({
        kind,
        part,
        picture: name,
        ...(degrees === undefined ? {} : { degrees }),
      }) as BuildProblem;
    const cases: [ReturnType<typeof withCanvas>, BuildProblem[]][] = [
      [
        withCanvas("Lid marks", () => null),
        [picture("picture-missing", "Lid", "Lid marks")],
      ],
      // On the face behind: its normal points into the material.
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          plane: {
            plane: {
              ...canvas.plane.plane,
              x_dir: canvas.plane.plane.y_dir,
              y_dir: canvas.plane.plane.x_dir,
            },
          },
        })),
        [picture("picture-side", "Front", "Front marks")],
      ],
      // On a plane that leans by 10° from the face, about its right.
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          plane: {
            plane: {
              ...canvas.plane.plane,
              y_dir: [0, Math.sin(Math.PI / 18), Math.cos(Math.PI / 18)],
            },
          },
        })),
        [picture("picture-side", "Front", "Front marks")],
      ],
      // The back's picture on the outside of the front: the right way round, a plate too far.
      [
        withCanvas("Front back marks", (canvas) => ({
          ...canvas,
          plane: {
            plane: { ...canvas.plane.plane, origin: [25, 0, 30] },
          },
        })),
        [picture("picture-side", "Front", "Front back marks")],
      ],
      [
        withCanvas("Left marks", (canvas) => ({
          ...canvas,
          angle: canvas.angle + Math.PI / 2,
        })),
        [picture("picture-turned", "Left", "Left marks", 90)],
      ],
      // Turned by less than half a degree, a picture is as it should be.
      [
        withCanvas("Left marks", (canvas) => ({
          ...canvas,
          angle: canvas.angle + 0.005,
        })),
        [],
      ],
      [
        withCanvas("Right marks 2", ({ flip: _, ...canvas }) => canvas),
        [picture("picture-turned", "Right", "Right marks 2", 0)],
      ],
      [
        withCanvas("Lid back marks", (canvas) => ({ ...canvas, flip: true })),
        [picture("picture-turned", "Lid", "Lid back marks", 0)],
      ],
      [
        withCanvas("Right marks 1", (canvas) => ({
          ...canvas,
          center: [canvas.center[0] + 1, canvas.center[1]],
        })),
        [picture("picture-place", "Right", "Right marks 1")],
      ],
      [
        withCanvas("Left marks", (canvas) => ({
          ...canvas,
          width: canvas.width + 1,
        })),
        [picture("picture-size", "Left", "Left marks")],
      ],
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          pixels: [1000, 410],
        })),
        [picture("picture-size", "Front", "Front marks")],
      ],
      // Less than a hundredth of its height off, 0.3 mm of 40, a picture is as large as
      // it should be; half a mm is more.
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          pixels: [1000, 403],
        })),
        [],
      ],
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          pixels: [1000, 405],
        })),
        [picture("picture-size", "Front", "Front marks")],
      ],
    ];
    // As the chat takes them, as JSON, where a mirror without a turn is one of 0°, not -0°.
    for (const [alter, problems] of cases) {
      const found = problemsOf(NAMED, ASSEMBLED, alter);
      assert.deepEqual(JSON.parse(JSON.stringify(found)), problems);
    }
  });

  it("finds the same on a lid that stands open, tilted about an axis across all three", () => {
    const lid = PLACED.lid as Placement;
    const open = placedWith({
      lid: { ...lid, tilt: { axis: [3, 2, 1], degrees: 35 } },
    });
    // What lies wrong with the lid alone: its fingers miss, as it stands open.
    const wrongWith = (alter?: ReturnType<typeof withCanvas>) =>
      problemsOf(NAMED, open, alter).filter(
        ({ kind }) => kind.startsWith("picture") || kind.startsWith("body"),
      );
    assert.deepEqual(wrongWith(), []);
    const turned = (degrees: number) =>
      withCanvas("Lid marks", (canvas) => ({
        ...canvas,
        angle: canvas.angle + (degrees * Math.PI) / 180,
      }));
    for (const degrees of [30, -120]) {
      assert.deepEqual(wrongWith(turned(degrees)), [
        { kind: "picture-turned", part: "Lid", picture: "Lid marks", degrees },
      ]);
    }
    assert.deepEqual(
      wrongWith(
        withCanvas("Lid marks", (canvas) => ({
          ...canvas,
          center: [canvas.center[0], canvas.center[1] - 0.3],
        })),
      ),
      [{ kind: "picture-place", part: "Lid", picture: "Lid marks" }],
    );
  });

  it("takes the first of two bodies of a name, as SolidCraft lists them", () => {
    const twice = (built: BuiltDesign): BuiltDesign => {
      const lid = built.bodies.find((body) => body.name === "Lid");
      assert.ok(lid);
      return {
        ...built,
        bodies: [...built.bodies, { ...lid, volume_mm3: 1 }],
      };
    };
    assert.deepEqual(problemsOf(NAMED, ASSEMBLED, twice), []);
  });

  it("finds a picture of a kind that SolidCraft doesn't take, such as a GIF", () => {
    const photo = NAMED.objects.photo as DrawObject;
    const gif: Document = {
      ...NAMED,
      objects: {
        ...NAMED.objects,
        photo: {
          ...photo,
          src: "data:image/gif;base64,R0lGODlh",
        } as DrawObject,
      },
    };
    // The build sent SolidCraft no file of it, so its canvas is missing too.
    assert.deepEqual(
      problemsOf(
        gif,
        ASSEMBLED,
        withCanvas("Right marks 2", () => null),
      ),
      [{ kind: "picture-type", part: "Right", picture: "Right marks 2" }],
    );
  });

  it("finds engravings that lie on no built part, by their plate", () => {
    // Laid flat, no part takes a back: the backs' engravings lie on nothing.
    const flat = problemsOf(NAMED, undefined);
    assert.deepEqual(flat, [
      { kind: "loose-marks", plate: 1, plateName: "Innen", count: 2 },
    ]);
    assert.equal(
      problemText(flat[0] as BuildProblem, textOf("en")),
      "Plate 2: 2 engravings lie on no built part, as on a back that no part takes yet.",
    );
    // A mark beside the panels of the first plate, which has no name: it is
    // called by its number.
    const beside = boxDocument({ plateNames: ["", "Innen"] }, [
      text("Beside", 240, 150),
    ]);
    assert.deepEqual(problemsOf(beside, ASSEMBLED), [
      { kind: "loose-marks", plate: 0, plateName: "1", count: 1 },
    ]);
  });

  it("names the part whose back the loose engravings are, by the name of their plate", () => {
    const picture = {
      id: "Picture back",
      name: "Picture back",
      kind: "rect",
      width: 40,
      height: 30,
      cornerRadius: 0,
      transform: [1, 0, 0, 1, 350, 30],
      style: { fill: null, stroke: "#000", strokeWidth: 0.1 },
      process: null,
    } as DrawObject;
    const turned = boxDocument(
      { plateNames: ["Außen", "Lid outside (turned)"] },
      [picture],
    );
    const { back: _, ...lid } = PLACED.lid as Placement;
    const loose = (found: BuildProblem[]) =>
      found.filter((problem) => problem.kind.startsWith("loose"));
    const named = loose(problemsOf(turned, placedWith({ lid })));
    assert.deepEqual(named, [
      {
        kind: "loose-back",
        part: "Lid",
        id: "lid",
        x: -2.5,
        y: 15,
        plate: 1,
        plateName: "Lid outside (turned)",
        count: 2,
      },
    ]);
    assert.equal(
      problemText(named[0] as BuildProblem, textOf("en")),
      "Plate 2: 2 engravings lie on no built part. As the name of the plate says, they are the back of Lid (lid): place_parts gives it back with plate 2, x -2.5 and y 15, turned over sideways, its middle under them, unless it lies turned otherwise.",
    );
    // The back that it names takes them.
    const given = placedWith({
      lid: { ...lid, back: { plate: 1, at: [-2.5, 15], flip: "sideways" } },
    });
    assert.deepEqual(loose(problemsOf(turned, given)), []);
    const { parts, planned } = planOf(turned, placedWith({ lid }));
    const ids = ["Picture back"];
    const none = new Map<string, unknown>();
    // On the first plate of the second row, 240 mm down the canvas, its place counts
    // from the corner of that plate.
    const lower = boxDocument(
      { plates: 4, plateNames: ["", "", "", "Lid outside"] },
      [{ ...picture, transform: [1, 0, 0, 1, 20, 270] }],
    );
    assert.deepEqual(
      backOf(lower, planOf(lower, placedWith({ lid })).planned, none, {
        plate: 3,
        ids,
      }),
      { part: "Lid", id: "lid", x: -10, y: 15 },
    );
    // A part that has a back, or that lies on the plate itself, is none.
    assert.equal(
      backOf(turned, planned, new Map([["lid", {}]]), { plate: 1, ids }),
      null,
    );
    const onItsPlate = boxDocument({ plateNames: ["Lid", ""] }, [picture]);
    assert.equal(
      backOf(onItsPlate, planOf(onItsPlate, ASSEMBLED).planned, none, {
        plate: 0,
        ids,
      }),
      null,
    );
    // Marks larger than the part, marks without a box, or two parts that the name says.
    const large = { ...picture, width: 200 } as DrawObject;
    const big = boxDocument({ plateNames: ["", "Lid outside"] }, [large]);
    assert.equal(
      backOf(big, planOf(big, placedWith({ lid })).planned, none, {
        plate: 1,
        ids,
      }),
      null,
    );
    const { d: _d, ...unshaped } = text("Unshaped", 350, 30) as DrawObject & {
      d?: string;
    };
    const shapeless = boxDocument({ plateNames: ["", "Lid outside"] }, [
      unshaped as DrawObject,
    ]);
    assert.equal(
      backOf(shapeless, planOf(shapeless, placedWith({ lid })).planned, none, {
        plate: 1,
        ids: ["Unshaped"],
      }),
      null,
    );
    const both = boxDocument({ plateNames: ["", "Lid and front"] }, [picture]);
    const { back: __, ...front } = PLACED.front as Placement;
    assert.equal(
      backOf(both, planOf(both, placedWith({ lid, front })).planned, none, {
        plate: 1,
        ids,
      }),
      null,
    );
    assert.ok(parts.length > 0);
  });

  it("finds a lid turned over, its engraving inside, by the names of its plates", () => {
    const down = placedWith({
      lid: { ...(PLACED.lid as Placement), at: [0, 0, 37], facing: "down" },
    });
    assert.deepEqual(problemsOf(NAMED, down), [
      { kind: "side-in", part: "Lid", plateName: "Außen" },
      { kind: "side-out", part: "Lid", plateName: "Innen" },
    ]);
    // Where only the back's plate has a name, that name finds it, and it is not
    // counted again as odd among the others.
    const inside = boxDocument({ plateNames: ["", "Innen"] });
    assert.deepEqual(problemsOf(inside, down), [
      { kind: "side-out", part: "Lid", plateName: "Innen" },
    ]);
    // Without names, it faces the other way than the walls, by its laser side.
    assert.deepEqual(problemsOf(boxDocument(), down), [
      { kind: "side-odd", part: "Lid", plateName: "1" },
    ]);
  });

  it("takes no side by the letter of a part, which faces into the piece by design", () => {
    // The bottom's laser side faces into the box, on the plate named its outside:
    // a mark there would be turned in, its letter of label_parts is not.
    const letter = { ...text("A", 55, 35, 3, 4), name: "Part letter A" };
    assert.deepEqual(
      problemsOf(
        boxDocument({ plateNames: ["Außen", "Innen"] }, [letter]),
        ASSEMBLED,
      ),
      problemsOf(NAMED, ASSEMBLED),
    );
    const mark = text("Mark", 55, 35, 3, 4);
    for (const marks of [[mark], [letter, mark]]) {
      assert.deepEqual(
        problemsOf(
          boxDocument({ plateNames: ["Außen", "Innen"] }, marks),
          ASSEMBLED,
        ),
        [
          ...problemsOf(NAMED, ASSEMBLED),
          { kind: "side-in", part: "Bottom", plateName: "Außen" },
        ],
      );
    }
  });

  it("takes engraved backs on plates without names as the box is built", () => {
    // A back faces the other way than its front by design: a box built right, with
    // the backs of the lid and the front engraved, has nothing turned over.
    assert.deepEqual(problemsOf(boxDocument(), ASSEMBLED), []);
  });

  it("finds a wall mirrored, its laser side facing into the box", () => {
    const front = PLACED.front as Placement;
    const mirrored = { ...front, at: [100, 3, 40], facing: "back" } as const;
    assert.deepEqual(problemsOf(NAMED, placedWith({ front: mirrored })), [
      { kind: "side-in", part: "Front", plateName: "Außen" },
      { kind: "side-out", part: "Front", plateName: "Innen" },
    ]);
    // Without names and backs, it faces the other way than the other engraved walls.
    const { back: _, ...alone } = mirrored;
    const { back: __, ...lid } = PLACED.lid as Placement;
    assert.deepEqual(
      problemsOf(boxDocument(), placedWith({ front: alone, lid })),
      [
        { kind: "loose-marks", plate: 1, plateName: "2", count: 2 },
        { kind: "side-odd", part: "Front", plateName: "1" },
      ],
    );
  });

  it("finds a wall turned by 90° or upside down by its letters, and only its own fit", () => {
    // Turned by 90°, the left wall stands 60 mm high and its fingers miss: the slots of
    // the others that it leaves empty follow from it, so only its own stay.
    assert.deepEqual(
      problemsOf(
        NAMED,
        placedWith({ left: { at: [0, 60, 0], facing: "left", turn: 90 } }),
      ),
      [
        { kind: "mark-sideways", part: "Left", marks: "A, B, C, …" },
        { kind: "fit-empty", part: "Left", length: 60 },
        // Its edges where they lie inside the others, at their fingers and between.
        {
          kind: "fit-inside",
          part: "Left",
          length: 8,
          into: "Lid, Back, Bottom",
        },
      ],
    );
    // Upside down, it fits as well as before, but its letters stand on their heads.
    assert.deepEqual(
      problemsOf(
        NAMED,
        placedWith({ left: { at: [0, 0, 0], facing: "left", turn: 180 } }),
      ),
      [{ kind: "mark-upside-down", part: "Left", marks: "A, B, C, …" }],
    );
  });

  it("finds a back engraved the wrong way up for how the part was turned over", () => {
    const front = PLACED.front as Placement;
    assert.deepEqual(
      problemsOf(
        NAMED,
        placedWith({
          front: {
            ...front,
            back: { plate: 1, at: [10, 100], flip: "upside-down" },
          },
        }),
      ),
      [{ kind: "mark-upside-down", part: "Front", marks: "Front back" }],
    );
  });

  it("finds fingers that don't fill their slots", () => {
    const front = PLACED.front as Placement;
    // The front 3 mm in front of the box: its fingers and the slots for them stay empty.
    assert.deepEqual(
      problemsOf(NAMED, placedWith({ front: { ...front, at: [0, -3, 40] } })),
      [
        { kind: "fit-empty", part: "Bottom", length: 46 },
        { kind: "fit-empty", part: "Lid", length: 46 },
        { kind: "fit-empty", part: "Front", length: 140 },
        { kind: "fit-empty", part: "Left", length: 18 },
        { kind: "fit-empty", part: "Right", length: 18 },
      ],
    );
    // A finger to the right: its fingers go into the fingers of the others.
    assert.deepEqual(
      problemsOf(NAMED, placedWith({ front: { ...front, at: [9, 0, 40] } })),
      [
        { kind: "fit-empty", part: "Bottom", length: 45 },
        { kind: "fit-inside", part: "Bottom", length: 45, into: "Front" },
        { kind: "fit-empty", part: "Lid", length: 45 },
        { kind: "fit-inside", part: "Lid", length: 45, into: "Front" },
        { kind: "fit-empty", part: "Front", length: 140 },
        { kind: "fit-inside", part: "Front", length: 82, into: "Bottom, Lid" },
        { kind: "fit-empty", part: "Left", length: 18 },
        { kind: "fit-inside", part: "Right", length: 16, into: "Front" },
      ],
    );
  });

  it("finds a part below the floor, or touching nothing, without the empty slots that follow from it", () => {
    assert.deepEqual(
      problemsOf(
        NAMED,
        placedWith({ bottom: { at: [0, 60, 0], facing: "up", turn: 0 } }),
      ),
      [
        { kind: "below-floor", part: "Bottom", length: 3 },
        { kind: "fit-empty", part: "Bottom", length: 140 },
      ],
    );
    const lid = PLACED.lid as Placement;
    assert.deepEqual(
      problemsOf(NAMED, placedWith({ lid: { ...lid, at: [0, 60, 100] } })),
      [
        { kind: "floating", part: "Lid" },
        { kind: "fit-empty", part: "Lid", length: 140 },
      ],
    );
  });

  it("finds parts that run into each other by a mm³ or more", () => {
    assert.deepEqual(
      problemsOf(NAMED, ASSEMBLED, (built) => ({
        ...built,
        overlaps: [
          { a: "Front", b: "Left", volume_mm3: 27.4 },
          { a: "Back", b: "Right", volume_mm3: 0.5 },
        ],
      })),
      [{ kind: "overlap", a: "Front", b: "Left", volume: 27 }],
    );
  });

  it("finds a peg that turns in the hole of a wall without a joint, once it is assembled", () => {
    // A peg of 7.8 mm through the hole of 8 mm for the cable, flush with the right wall.
    const peg = {
      ...(NAMED.objects.cable as DrawObject),
      id: "peg",
      name: "Peg",
      radiusX: 3.9,
      radiusY: 3.9,
      transform: [1, 0, 0, 1, 240, 150],
      process: "cut",
    } as DrawObject;
    const assembly = placedWith({
      peg: { at: [100, 6.1, 23.9], facing: "right", turn: 0 },
    });
    const document = boxDocument({ assembly }, [peg]);
    assert.deepEqual(problemsOf(document, assembly), [
      { kind: "turns-free", part: "Peg", base: "Right" },
    ]);
    const turning: Assembly = {
      ...assembly,
      joints: {
        Turn: {
          kind: "hinge",
          part: "peg",
          base: "right",
          from: [97, 10, 20],
          to: [100, 10, 20],
          min: -180,
          max: 180,
        },
      },
    };
    assert.deepEqual(
      problemsOf({ ...document, assembly: turning }, turning),
      [],
    );
  });

  it("checks no sides, letters or fingers while the parts lie flat", () => {
    // Placed upside down, turned and below the floor, but not assembled yet.
    const wrong = placedWith({
      left: { at: [0, 0, 0], facing: "left", turn: 180 },
      bottom: { at: [0, 60, 0], facing: "up", turn: 0 },
      lid: { ...(PLACED.lid as Placement), at: [0, 0, 37], facing: "down" },
    });
    assert.deepEqual(problemsOf(NAMED, wrong, undefined, false), []);
  });
});

describe("the parts that the build leaves out, and the hidden layers", () => {
  /** The box without some of its panels placed. */
  const without = (...ids: string[]): Assembly => ({
    parts: Object.fromEntries(
      Object.entries(PLACED).filter(([id]) => !ids.includes(id)),
    ),
  });

  /** The problems of the parts left out, as the slots that they leave empty show too. */
  const missingOf = (document: Document, assembly: Assembly) =>
    problemsOf(document, assembly).filter(
      (problem) => problem.kind === "parts-missing",
    );

  it("names the parts that the laser cuts but the model misses, plate by plate", () => {
    assert.deepEqual(missingOf(NAMED, without("right", "left")), [
      {
        kind: "parts-missing",
        plate: 0,
        plateName: "Außen",
        count: 2,
        parts: "Left, Right",
      },
    ]);
    // None while the parts lie flat, as then the build takes all of them.
    const flat = planOf(NAMED, undefined);
    assert.deepEqual(missingParts(NAMED, flat.parts, flat.planned, false), []);
  });

  it("names a few of many, and a part without a name by its id", () => {
    const many = boxDocument({
      objects: {
        ...boxDocument().objects,
        right: { ...(boxDocument().objects.right as DrawObject), name: " " },
      },
    });
    const one = planOf(many, { parts: { bottom: PLACED.bottom } });
    assert.deepEqual(missingParts(many, one.parts, one.planned, true), [
      {
        kind: "parts-missing",
        plate: 0,
        plateName: "1",
        count: 5,
        parts: "Lid, Front, Back, Left, right",
      },
    ]);
    // Plate by plate, the first plate first, whichever comes first in the drawing.
    const shelf = {
      ...(one.parts[1] as (typeof one.parts)[number]),
      id: "shelf",
      name: "Shelf",
      plate: 1,
    };
    assert.deepEqual(
      missingParts(many, [shelf, ...one.parts], one.planned, true).map(
        (problem) => (problem as { plate: number }).plate,
      ),
      [0, 1],
    );
    // Four times over, 20 parts miss: the first 16 by name.
    const many4 = [...one.parts, ...one.parts, ...one.parts, ...one.parts];
    const named = missingParts(many, many4, one.planned, true)[0] as {
      count: number;
      parts: string;
    };
    assert.equal(named.count, 20);
    assert.equal(
      named.parts,
      `${"Lid, Front, Back, Left, right, ".repeat(3)}Lid, …`,
    );
  });

  it("weighs tests, samples, spares and jigs, and the parts left out with why, as rightly out", () => {
    for (const name of [
      "Schloss-Test (zuerst)",
      "Kerf test",
      "Ersatzteile",
      "Probe 3 mm",
    ]) {
      const named = boxDocument({ plateNames: [name] });
      assert.deepEqual(missingOf(named, without("right", "left")), [], name);
    }
    const spare = boxDocument({
      objects: {
        ...boxDocument().objects,
        right: {
          ...(boxDocument().objects.right as DrawObject),
          name: "Right spare",
        },
      },
    });
    assert.deepEqual(missingOf(spare, without("right")), []);
    const leftOut: Assembly = {
      ...without("right", "left"),
      left: { right: "Ersatzteil", left: "Schablone zum Kleben" },
    };
    assert.deepEqual(missingOf({ ...NAMED, assembly: leftOut }, leftOut), []);
    assert.deepEqual(
      ["Schloss-Test", "Muster", "Kalibrierung", "calibration jig", "Teil"].map(
        outOfBuild,
      ),
      [true, true, true, true, false],
    );
    for (const name of [
      "Testplatte",
      "Materialtest 2",
      "Farbmuster",
      "Materialproben",
      "wall_test",
      "KerfTest",
      "Spare hook",
      "Reserve",
      "Bohrschablone",
      "Prüfstück",
      "Drilling jigs",
      "Ersatz-Haken",
    ]) {
      assert.equal(outOfBuild(name), true, name);
    }
    // Words that only hold one of them, and the spares that a model has.
    for (const name of [
      "Transparent window",
      "Latest lid",
      "Fastest car",
      "Protest sign",
      "Jigsaw wing",
      "Contemplation",
      "Spare wheel",
      "Reserverad",
      "Reservetank links",
      "Ersatzrad",
    ]) {
      assert.equal(outOfBuild(name), false, name);
    }
  });

  it("names the hidden layers whose objects lie on the plates of the build", () => {
    const hidden = (...ids: string[]) =>
      boxDocument({
        layers: boxDocument().layers.map((layer) =>
          ids.includes(layer.id) ? { ...layer, visible: false } : layer,
        ),
      });
    // The picture's layer hidden: the picture misses on the right, and the check says so.
    assert.deepEqual(
      problemsOf(hidden("raster"), ASSEMBLED).filter(
        (problem) => problem.kind === "layer-hidden",
      ),
      [{ kind: "layer-hidden", layer: "raster", count: 1 }],
    );
    // Only the objects on the plates that the build takes: the backs lie on the second.
    const { planned } = planOf(hidden("engrave"), {
      parts: { bottom: PLACED.bottom },
    });
    assert.deepEqual(hiddenLayers(hidden("engrave"), planned), [
      { kind: "layer-hidden", layer: "engrave", count: 7 },
    ]);
    // With the backs of the lid and the front, the second plate counts too.
    assert.deepEqual(
      hiddenLayers(
        hidden("engrave"),
        planOf(hidden("engrave"), ASSEMBLED).planned,
      ),
      [{ kind: "layer-hidden", layer: "engrave", count: 9 }],
    );
    // A layer that the laser doesn't work on, helpers and objects that it doesn't make count not.
    const idle = boxDocument({
      layers: [
        ...hidden("raster").layers,
        {
          id: "notes",
          name: "notes",
          visible: false,
          locked: false,
          process: "none",
          objects: ["note"],
        },
      ],
      objects: {
        ...boxDocument().objects,
        photo: { ...(boxDocument().objects.photo as DrawObject), helper: true },
        note: { ...(boxDocument().objects.ring as DrawObject), id: "note" },
        ring: {
          ...(boxDocument().objects.ring as DrawObject),
          process: "none",
        },
      },
    });
    const idleHidden = {
      ...idle,
      layers: idle.layers.map((layer) =>
        layer.id === "engrave"
          ? { ...layer, objects: ["ring"], visible: false }
          : layer,
      ),
    };
    assert.deepEqual(
      hiddenLayers(idleHidden, planOf(idleHidden, ASSEMBLED).planned),
      [],
    );
  });
});

describe("the parts that the design places, without a build", () => {
  it("names the parts cut but neither placed nor left out, none before any is placed", () => {
    const parts = [
      { id: "a", plate: 0, name: "Haken" },
      { id: "b", plate: 0, name: "Boden" },
    ] as never;
    const placed = (ids: string[]): Document =>
      ({
        ...NAMED,
        assembly: {
          parts: Object.fromEntries(ids.map((id) => [id, PLACED.bottom])),
        },
      }) as Document;
    assert.deepEqual(
      unplacedParts(placed(["b"]), parts).map(
        (problem) => problem.kind === "parts-missing" && problem.parts,
      ),
      ["Haken"],
    );
    assert.deepEqual(unplacedParts(placed([]), parts), []);
    const { assembly: _, ...unassembled } = placed([]);
    assert.deepEqual(unplacedParts(unassembled, parts), []);
  });
});

describe("the layers that the agent hid itself", () => {
  /** A step that shows or hides layers, by the user or by the agent. */
  const shown = (
    by: "user" | "agent",
    changes: Readonly<Record<string, boolean>>,
  ): Transaction => ({
    label: "Show or hide",
    author:
      by === "user"
        ? { kind: "user" }
        : { kind: "agent", client: "Claude Code" },
    operations: Object.entries(changes).map(([id, visible]) => ({
      type: "update-layer",
      id,
      patch: { visible },
    })),
  });
  /** The box with its layers of engravings, of helpers and of no process hidden. */
  const document = (): Document => {
    const box = NAMED;
    const first = box.layers[0] as Document["layers"][number];
    const objects = box.objects;
    const ids = Object.keys(objects);
    const helper = {
      ...(objects[ids[0] as string] as DrawObject),
      id: "helper",
      helper: true,
    } as DrawObject;
    const plain = {
      ...(objects[ids[0] as string] as DrawObject),
      id: "plain",
      process: "none",
    } as DrawObject;
    return {
      ...box,
      objects: { ...objects, helper, plain },
      layers: [
        ...box.layers,
        {
          ...first,
          id: "pictures",
          name: "Pictures",
          visible: false,
          process: "engrave-raster",
          objects: [ids[0] as string, "gone"],
        },
        {
          ...first,
          id: "helpers",
          name: "Helpers",
          visible: false,
          process: "engrave-raster",
          objects: ["helper", "plain"],
        },
        {
          ...first,
          id: "none",
          name: "None",
          visible: false,
          process: "none",
          objects: [ids[0] as string],
        },
        {
          ...first,
          id: "kept",
          name: "Kept",
          visible: false,
          process: "cut",
          objects: [ids[0] as string],
        },
      ],
    } as Document;
  };
  const names = (steps: readonly Transaction[]) =>
    hiddenByAgent(document(), steps).map((layer) => layer.name);

  it("names the hidden layers that make something whose last change of showing was the agent's", () => {
    // Hidden by the agent, then a name changed: still the agent's.
    assert.deepEqual(
      names([
        shown("user", { pictures: true }),
        shown("agent", { pictures: false, kept: false }),
        {
          label: "Rename",
          author: { kind: "user" },
          operations: [
            {
              type: "update-layer",
              id: "pictures",
              patch: { name: "Pictures" },
            },
          ],
        },
      ]),
      ["Pictures", "Kept"],
    );
    // Hidden by the user after the agent, or hidden as the file holds it: the user's.
    assert.deepEqual(
      names([
        shown("agent", { pictures: false }),
        shown("user", { pictures: false }),
      ]),
      [],
    );
    assert.deepEqual(names([]), []);
    // Layers of helpers, of objects of no process, or of no process themselves make nothing.
    assert.deepEqual(
      names([shown("agent", { helpers: false, none: false })]),
      [],
    );
  });
});

describe("the words of a problem of a build", () => {
  /** One problem of each kind, which the types keep complete. */
  const EACH: { [K in BuildProblem["kind"]]: BuildProblem & { kind: K } } = {
    "body-missing": { kind: "body-missing", part: "Lid" },
    "body-volume": {
      kind: "body-volume",
      part: "Lid",
      expected: 16719,
      actual: 8360,
    },
    "body-place": { kind: "body-place", part: "Lid" },
    "body-shape": { kind: "body-shape", part: "Lid" },
    "picture-missing": {
      kind: "picture-missing",
      part: "Lid",
      picture: "Lid marks",
    },
    "picture-type": {
      kind: "picture-type",
      part: "Lid",
      picture: "Lid marks",
    },
    "picture-place": {
      kind: "picture-place",
      part: "Lid",
      picture: "Lid marks",
    },
    "picture-side": {
      kind: "picture-side",
      part: "Lid",
      picture: "Lid marks",
    },
    "picture-size": {
      kind: "picture-size",
      part: "Lid",
      picture: "Lid marks",
    },
    "picture-turned": {
      kind: "picture-turned",
      part: "Lid",
      picture: "Lid marks",
      degrees: 90,
    },
    "loose-marks": {
      kind: "loose-marks",
      plate: 1,
      plateName: "Innen",
      count: 2,
    },
    "loose-back": {
      kind: "loose-back",
      plate: 6,
      plateName: "Deckel außen (gewendet)",
      count: 1,
      part: "Deckel",
      id: "path-1",
      x: 19.8,
      y: 13.7,
    },
    "parts-missing": {
      kind: "parts-missing",
      plate: 1,
      plateName: "Schlossteile",
      count: 2,
      parts: "Haken, Achse",
    },
    "layer-hidden": { kind: "layer-hidden", layer: "Bilder", count: 4 },
    "side-in": { kind: "side-in", part: "Lid", plateName: "Außen" },
    "side-out": { kind: "side-out", part: "Lid", plateName: "Innen" },
    "side-odd": { kind: "side-odd", part: "Lid", plateName: "1" },
    "fit-empty": { kind: "fit-empty", part: "Lid", length: 46 },
    "fit-inside": {
      kind: "fit-inside",
      part: "Lid",
      length: 6,
      into: "Front, Left",
    },
    "below-floor": { kind: "below-floor", part: "Lid", length: 3 },
    floating: { kind: "floating", part: "Lid" },
    "pin-tight": { kind: "pin-tight", part: "Disc", pin: "Axle", length: 0.6 },
    "pin-loose": { kind: "pin-loose", part: "Disc", pin: "Axle", share: 64 },
    "mark-upside-down": {
      kind: "mark-upside-down",
      part: "Lid",
      marks: "A, B",
    },
    "mark-sideways": { kind: "mark-sideways", part: "Lid", marks: "A, B" },
    "joint-left": { kind: "joint-left", joint: "Hinge" },
    "turns-free": { kind: "turns-free", part: "Wheel", base: "Front" },
    "slides-free": {
      kind: "slides-free",
      part: "Pin",
      base: "Front",
      length: 7.6,
    },
    "joint-short": {
      kind: "joint-short",
      joint: "Bolt",
      part: "Pin",
      base: "Front",
      range: "3 mm",
      length: "7.6 mm",
    },
    "joint-failed": {
      kind: "joint-failed",
      joint: "Hinge",
      why: "No such body.",
    },
    "joint-blocked": {
      kind: "joint-blocked",
      joint: "Hinge",
      reached: 85,
      wanted: 110,
      by: "Back",
    },
    "joint-unchecked": {
      kind: "joint-unchecked",
      joint: "Hinge",
      reached: 40,
    },
    overlap: { kind: "overlap", a: "Front", b: "Left", volume: 27 },
  };

  it("has a text in English and in German for every kind, each with all its values", () => {
    const keys = Object.keys(MESSAGES.en).filter((key) =>
      key.startsWith("solidcraft.problem."),
    );
    assert.deepEqual(
      keys.sort(),
      Object.keys(EACH)
        .map((kind) => `solidcraft.problem.${kind}`)
        .sort(),
    );
    for (const problem of Object.values(EACH)) {
      const english = problemText(problem, textOf("en"));
      const german = problemText(problem, textOf("de"));
      for (const said of [english, german]) {
        assert.doesNotMatch(said, /[{}]|solidcraft\./, said);
      }
      assert.notEqual(english, german);
    }
  });

  it("counts the plates from 1 and says each value as it is", () => {
    const en = textOf("en");
    assert.equal(
      problemText(EACH["loose-marks"], textOf("de")),
      "Platte 2: 2 Gravuren liegen auf keinem gebauten Teil, etwa auf einer Rückseite, die noch keinem Teil zugeordnet ist.",
    );
    assert.equal(
      problemText(EACH["body-volume"], en),
      "Lid: its volume is 8360 mm³, the plate gives 16719 mm³.",
    );
    assert.equal(
      problemText(EACH["side-in"], en),
      "Lid: its engraved side faces in, but the plate Außen says outside.",
    );
    assert.equal(
      problemText(EACH["parts-missing"], en),
      "2 parts of the plate Schlossteile are cut but not in the model (Haken, Achse). Place them, as where they are glued on, unless they don't belong to the build, as spares.",
    );
    assert.equal(
      problemText(EACH["joint-blocked"], en),
      "The joint Hinge moves only to 85 instead of 110: then it runs into Back.",
    );
  });
});

describe("the pictures that SolidCraft keeps", () => {
  /** A picture of 20 × 10 mm on the front of a box, turned a quarter anticlockwise. */
  const TURNED: StoredCanvas = {
    name: "Front marks",
    center: [5, 2],
    angle: Math.PI / 2,
    width: 20,
    pixels: [200, 100],
    plane: {
      plane: { origin: [10, 0, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1] },
    },
  };

  it("lie where their plane and their middle on it say, turned on it", () => {
    const place = canvasPlace(TURNED);
    assert.deepEqual(place.centre, [15, 0, 2]);
    assert.deepEqual(place.normal, [0, -1, 0]);
    assert.equal(place.height, 10);
    assert.ok(Math.abs(place.right[0]) < 1e-12);
    assert.deepEqual([place.right[1], place.right[2]], [0, 1]);
  });

  it("come out of the design file of SolidCraft, the pictures it can't place left out", () => {
    const file = (design: unknown, more: Record<string, Uint8Array> = {}) =>
      zipSync({
        "document.json": strToU8(JSON.stringify(design)),
        ...more,
      });
    assert.deepEqual(
      designCanvases(
        file(
          {
            canvases: [
              TURNED,
              null,
              { ...TURNED, name: 5 },
              { name: "No plane" },
              { name: "No plane in it", plane: {} },
              { name: "No origin", plane: { plane: { origin: "here" } } },
            ],
          },
          { "thumbnail.png": new Uint8Array([0x89, 0x50]) },
        ),
      ),
      [TURNED],
    );
    // A design without pictures, without a list of them, or without its document.
    assert.deepEqual(designCanvases(file({})), []);
    assert.deepEqual(designCanvases(file({ canvases: { a: TURNED } })), []);
    assert.deepEqual(
      designCanvases(zipSync({ "other.json": strToU8("{}") })),
      [],
    );
  });

  it("move their middles where the plates have them, over a hole as SolidCraft can't", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    // SolidCraft lays each picture's middle on the point where it found its face, on
    // the material: the front's middle is its handle.
    const laid = planned.flatMap((each) =>
      each.decals.map(
        (decal): StoredCanvas => ({ ...storedCanvas(decal), center: [0, 0] }),
      ),
    );
    assert.deepEqual(centreMoves(planned, laid), [
      {
        command: "canvas.edit",
        params: { canvas: "Front marks", center: [25, -10] },
      },
      {
        command: "canvas.edit",
        params: { canvas: "Front back marks", center: [-25, -10] },
      },
    ]);
    // From wherever on its face, back to its middle: the lid's lies on its material.
    const lid = planned.flatMap((each) =>
      each.decals.filter((decal) => decal.name === "Lid marks"),
    )[0] as DecalPlan;
    assert.deepEqual(
      centreMoves(planned, [{ ...storedCanvas(lid), center: [3, 4] }]),
      [
        {
          command: "canvas.edit",
          params: { canvas: "Lid marks", center: [0, 0] },
        },
      ],
    );
    // Where each lies as it should, or is missing, nothing moves.
    assert.deepEqual(centreMoves(planned, perfectBuild(planned).canvases), []);
    assert.deepEqual(centreMoves(planned, []), []);
  });

  it("turn a picture back the way that its plate reads, where SolidCraft laid it otherwise", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    const decals = planned.flatMap((each) => each.decals);
    const turned = (canvas: StoredCanvas, by: number): StoredCanvas => ({
      ...canvas,
      angle: canvas.angle + by,
    });
    // In its place but turned: turned back alone.
    const laid = decals.map((decal) => turned(storedCanvas(decal), 0.2));
    assert.deepEqual(
      centreMoves(planned, laid),
      decals.map((decal) => ({
        command: "canvas.edit",
        params: {
          canvas: decal.name,
          angle: decalAngle(decal.right, decal.normal),
        },
      })),
    );
    // Turned by less than a hundredth of a degree: left as it is.
    assert.deepEqual(
      centreMoves(
        planned,
        decals.map((decal) => turned(storedCanvas(decal), 1e-5)),
      ),
      [],
    );
    // Moved and turned: both at once.
    const [first] = centreMoves(planned, [
      {
        ...turned(
          storedCanvas(
            decals.find((decal) => decal.name === "Front marks") as DecalPlan,
          ),
          0.2,
        ),
        center: [0, 0],
      },
    ]);
    assert.deepEqual(Object.keys(first?.params ?? {}), [
      "canvas",
      "center",
      "angle",
    ]);
  });
});

describe("the faces, the letters and the fit of the assembled parts", () => {
  it("say a side by the names of the plates, in English and in German", () => {
    for (const name of [
      "Außen",
      "aussen",
      "Box outside",
      "outer faces",
      "Exterior",
    ]) {
      assert.equal(namedSide(name), "out", name);
    }
    for (const name of ["Innen", "inside", "Inner", "interior"]) {
      assert.equal(namedSide(name), "in", name);
    }
    assert.equal(namedSide("Deckelinnenseite"), "in");
    assert.equal(namedSide("Deckelaußenseite"), "out");
    // Words that only hold one of them.
    for (const name of [
      "Plate 2",
      "Dinner tray",
      "Winner plate",
      "Router table",
      "Spinnennetz",
    ]) {
      assert.equal(namedSide(name), null, name);
    }
  });

  it("face out of the middle of the assembly or into it, none while flat or alone", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    assert.deepEqual(
      faceSides(planned, T, true),
      new Map([
        ["Bottom", "in"],
        ["Lid", "out"],
        ["Front", "out"],
        ["Back", "out"],
        ["Left", "out"],
        ["Right", "out"],
      ]),
    );
    // Five parts, the lid left out: the middle is the middle one on each axis, which
    // the lid lifted far away doesn't move.
    const five = planned.filter((each) => each.name !== "Lid");
    const lifted = planned.map((each) =>
      each.name === "Lid"
        ? { ...each, placement: { ...each.placement, at: [0, 60, 900] } }
        : each,
    ) as PlannedPart[];
    assert.equal(faceSides(five, T, true)?.get("Bottom"), "in");
    assert.equal(faceSides(lifted, T, true)?.get("Bottom"), "in");
    assert.equal(faceSides(planned, T, false), null);
    assert.equal(faceSides(planned.slice(0, 1), T, true), null);
    // Two parts have a middle, and the box the same sides wherever it stands.
    assert.deepEqual(
      faceSides(planned.slice(0, 2), T, true),
      new Map([
        ["Bottom", "in"],
        ["Lid", "out"],
      ]),
    );
    const away = planned.map((each) => {
      const [x, y, z] = each.placement.at;
      return {
        ...each,
        placement: { ...each.placement, at: [x + 400, y - 300, z] },
      };
    }) as PlannedPart[];
    assert.deepEqual(faceSides(away, T, true), faceSides(planned, T, true));
  });

  it("find the faces that face the other way than most, where two or more face the usual way", () => {
    const face = (part: string, side: "in" | "out") => ({
      part,
      side,
      plateName: "1",
    });
    assert.deepEqual(
      oddSides([face("A", "out"), face("B", "out"), face("C", "in")]),
      [{ kind: "side-odd", part: "C", plateName: "1" }],
    );
    assert.deepEqual(
      oddSides([face("A", "in"), face("B", "in"), face("C", "out")]),
      [{ kind: "side-odd", part: "C", plateName: "1" }],
    );
    // As many each way, or one alone: nothing says which way is right.
    assert.deepEqual(oddSides([face("A", "in"), face("B", "out")]), []);
    assert.deepEqual(oddSides([face("A", "out")]), []);
    assert.deepEqual(oddSides([]), []);
  });

  it("keep the fit of a part that shows by itself that it lies wrong, and leave the others'", () => {
    const problems: BuildProblem[] = [
      { kind: "fit-empty", part: "Front", length: 46 },
      { kind: "fit-inside", part: "Left", length: 6, into: "Lid" },
      { kind: "mark-sideways", part: "Left", marks: "A" },
      { kind: "side-out", part: "Lid", plateName: "Innen" },
    ];
    assert.deepEqual(culprits(problems), problems.slice(1));
    // Each sign alone that a part lies wrong takes the fit of the others for its result.
    const wrong: BuildProblem = { kind: "fit-empty", part: "Lid", length: 9 };
    for (const sign of [
      { kind: "mark-upside-down", part: "Lid", marks: "A" },
      { kind: "mark-sideways", part: "Lid", marks: "A" },
      { kind: "side-in", part: "Lid", plateName: "Außen" },
      { kind: "side-out", part: "Lid", plateName: "Innen" },
      { kind: "side-odd", part: "Lid", plateName: "1" },
      { kind: "below-floor", part: "Lid", length: 3 },
      { kind: "floating", part: "Lid" },
    ] satisfies BuildProblem[]) {
      assert.deepEqual(
        culprits([...problems.slice(0, 2), wrong, sign]),
        [wrong, sign],
        sign.kind,
      );
    }
    const fits = problems.slice(0, 2);
    const kept = culprits(fits);
    assert.deepEqual(kept, fits);
    assert.notEqual(kept, fits);
  });

  it("take the digits round a dial as they are, but not marks that all point one way", () => {
    // Six digits round the middle of the front, each top pointing out, as on a number wheel.
    const digit = (id: string, angle: number, radius = 12): DrawObject => {
      const [ux, uy] = [Math.sin(angle), -Math.cos(angle)];
      const [a, b, c, d] = [-uy, ux, -ux, -uy];
      const [x, y] = [60 + radius * ux, 100 + radius * uy];
      return text(id, x - (a * 2 + c * 2), y - (b * 2 + d * 2), 4, 4, [
        a,
        b,
        c,
        d,
        x - (a * 2 + c * 2),
        y - (b * 2 + d * 2),
      ]);
    };
    const digits = Array.from({ length: 6 }, (_, at) =>
      digit(`Z${at}`, (at / 6) * 2 * Math.PI),
    );
    const dialled = boxDocument({}, digits);
    const front = planOf(dialled, ASSEMBLED).planned.filter(
      (each) => each.name === "Front",
    );
    assert.deepEqual(uprightProblems(dialled, front, true), []);
    const box = { x: 10, y: 80, width: 100, height: 40 };
    assert.deepEqual(
      [
        ...dialMarks(
          dialled,
          [...digits.map((each) => each.id), "Hello", "ring"],
          box,
        ),
      ],
      // Hello stands upright right over the middle, on the ring, so it reads as one of
      // it; the ring, an ellipse, has no top.
      ["Z0", "Z1", "Z2", "Z3", "Z4", "Z5", "Hello"],
    );
    // Three upside down below the middle point out too, but all one way: a wall turned over.
    const turned = [0, 1, 2].map((at) => digit(`T${at}`, Math.PI, 8 + at * 4));
    const upsideDown = boxDocument({}, turned);
    assert.deepEqual(
      [
        ...dialMarks(
          upsideDown,
          turned.map((each) => each.id),
          box,
        ),
      ],
      [],
    );
    assert.deepEqual(
      uprightProblems(
        upsideDown,
        planOf(upsideDown, ASSEMBLED).planned.filter(
          (each) => each.name === "Front",
        ),
        true,
      ),
      [{ kind: "mark-upside-down", part: "Front", marks: "T0, T1, T2" }],
    );
    // A mark in the middle points nowhere; two are no dial.
    const middle = digit("M", 0, 0);
    assert.deepEqual(
      [
        ...dialMarks(
          boxDocument({}, [middle, ...digits.slice(0, 2)]),
          ["M", "Z0", "Z1"],
          box,
        ),
      ],
      [],
    );
  });

  it("show nothing of the fit or the letters while the parts lie flat or alone", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    assert.deepEqual(fitProblems(planned, T, false), []);
    assert.deepEqual(fitProblems(planned.slice(0, 1), T, true), []);
    // Two are enough to lie wrong: nothing fills the slots of the bottom and the lid.
    assert.deepEqual(
      fitProblems(planned.slice(0, 2), T, true).map(({ kind }) => kind),
      ["floating", "fit-empty", "floating", "fit-empty"],
    );
    assert.deepEqual(uprightProblems(NAMED, planned, false), []);
    // The lid and the bottom lie flat in the box: their letters have no up.
    assert.deepEqual(
      uprightProblems(
        NAMED,
        planned.filter((each) => ["Lid", "Bottom"].includes(each.name)),
        true,
      ),
      [],
    );
  });
});
