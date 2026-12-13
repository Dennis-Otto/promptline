import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import {
  type Assembly,
  frameOf,
  type Placement,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { MESSAGES, textOf } from "../src/shared/i18n.ts";
import {
  type BuildProblem,
  type BuiltDesign,
  canvasPlace,
  centreMoves,
  checkBuild,
  culprits,
  designCanvases,
  faceSides,
  fitProblems,
  namedSide,
  oddSides,
  type PlannedPart,
  problemText,
  type StoredCanvas,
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
      // A hundredth of its height off, a picture is as large as it should be.
      [
        withCanvas("Front marks", (canvas) => ({
          ...canvas,
          pixels: [1000, 401],
        })),
        [],
      ],
    ];
    // As the chat takes them, as JSON, where a mirror without a turn is one of 0°, not -0°.
    for (const [alter, problems] of cases) {
      const found = problemsOf(NAMED, ASSEMBLED, alter);
      assert.deepEqual(JSON.parse(JSON.stringify(found)), problems);
    }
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
        { kind: "fit-inside", part: "Left", length: 6 },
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
        { kind: "fit-inside", part: "Bottom", length: 48 },
        { kind: "fit-empty", part: "Lid", length: 45 },
        { kind: "fit-inside", part: "Lid", length: 48 },
        { kind: "fit-empty", part: "Front", length: 140 },
        { kind: "fit-inside", part: "Front", length: 90 },
        { kind: "fit-empty", part: "Left", length: 18 },
        { kind: "fit-inside", part: "Right", length: 16 },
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
    "side-in": { kind: "side-in", part: "Lid", plateName: "Außen" },
    "side-out": { kind: "side-out", part: "Lid", plateName: "Innen" },
    "side-odd": { kind: "side-odd", part: "Lid", plateName: "1" },
    "fit-empty": { kind: "fit-empty", part: "Lid", length: 46 },
    "fit-inside": { kind: "fit-inside", part: "Lid", length: 6 },
    "below-floor": { kind: "below-floor", part: "Lid", length: 3 },
    floating: { kind: "floating", part: "Lid" },
    "mark-upside-down": {
      kind: "mark-upside-down",
      part: "Lid",
      marks: "A, B",
    },
    "mark-sideways": { kind: "mark-sideways", part: "Lid", marks: "A, B" },
    "joint-left": { kind: "joint-left", joint: "Hinge" },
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
    // Where each lies as it should, or is missing, nothing moves.
    assert.deepEqual(centreMoves(planned, perfectBuild(planned).canvases), []);
    assert.deepEqual(centreMoves(planned, []), []);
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
    assert.equal(namedSide("Plate 2"), null);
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
      { kind: "fit-inside", part: "Left", length: 6 },
      { kind: "mark-sideways", part: "Left", marks: "A" },
      { kind: "side-out", part: "Lid", plateName: "Innen" },
    ];
    assert.deepEqual(culprits(problems), problems.slice(1));
    const fits = problems.slice(0, 2);
    const kept = culprits(fits);
    assert.deepEqual(kept, fits);
    assert.notEqual(kept, fits);
  });

  it("show nothing of the fit or the letters while the parts lie flat or alone", () => {
    const { planned } = planOf(NAMED, ASSEMBLED);
    assert.deepEqual(fitProblems(planned, T, false), []);
    assert.deepEqual(fitProblems(planned.slice(0, 1), T, true), []);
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
