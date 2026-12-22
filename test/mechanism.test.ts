import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generatorPath } from "../src/shared/document/generator.ts";
import {
  CLEARANCE,
  flexWeb,
  freeRadius,
  keptMechanism,
  kitRefusal,
  livingHinge,
  livingHingeProblem,
  MECHANISM_DEFAULTS,
  MECHANISM_KINDS,
  type Mechanism,
  mechanismDefaults,
  mechanismEdit,
  mechanismFits,
  mechanismParts,
  mechanismProblem,
  mechanismRebuild,
  minWeb,
  selectedMechanism,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { KERF_WIDEST, webWidth } from "../src/shared/document/web.ts";

const HINGE = MECHANISM_DEFAULTS["pin-hinge"];
const LATCH = MECHANISM_DEFAULTS.latch;
const LOCK = MECHANISM_DEFAULTS["number-lock"];

/** An empty document of 600 × 400 mm with a layer that cuts. */
function sheet(): Document {
  const empty = { ...createDocument({ width: 600, height: 400 }), layers: [] };
  return applyAll(empty, [
    {
      type: "add-layer",
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 0,
    },
  ]).document;
}

/**
 * A document with a mechanism added, its group keeping the numbers as model.ts will
 * keep them, and the ids of the step.
 */
function added(m: Mechanism, document = sheet()) {
  const edit = mechanismEdit(document, m, { x: 10, y: 20, layer: "cut" });
  const applied = applyAll(document, edit.operations).document;
  const group = applied.groups?.[edit.group] as Group;
  return {
    edit,
    document: {
      ...applied,
      groups: {
        ...applied.groups,
        [edit.group]: { ...group, mechanism: keptMechanism(m) },
      },
    } as Document,
  };
}

/** The paths of a group in the order of the layer. */
function members(document: Document, group: string): DrawObject[] {
  return (document.layers[0]?.objects ?? [])
    .map((id) => document.objects[id] as DrawObject)
    .filter((object) => object.group === group);
}

describe("the webs and the numbers of a mechanism", () => {
  it("keeps the web that the check asks for round a hole, with the widest kerf, a little less between slits", () => {
    // 80 % of the thickness, at least 1.5 mm, and the widest kerf of the materials.
    assert.equal(KERF_WIDEST, 0.2);
    assert.equal(minWeb(1), 1.7);
    assert.equal(minWeb(3), 2.6);
    assert.equal(minWeb(10), 8.2);
    assert.equal(minWeb(3), webWidth(3, KERF_WIDEST));
    assert.equal(flexWeb(1), 1);
    assert.equal(flexWeb(3), 1.2);
    assert.equal(flexWeb(5), 2);
    assert.equal(CLEARANCE, 0.2);
  });

  it("starts each kind with numbers that work, for any material", () => {
    assert.deepEqual(MECHANISM_KINDS, ["pin-hinge", "latch", "number-lock"]);
    for (const kind of MECHANISM_KINDS) {
      assert.equal(mechanismProblem(MECHANISM_DEFAULTS[kind]), null);
      for (const thickness of [0.5, 1, 3, 6, 10, 20]) {
        const made = mechanismDefaults(kind, thickness);
        assert.equal(made.kind, kind);
        assert.equal(made.thickness, thickness);
        assert.equal(mechanismProblem(made), null, `${kind} ${thickness}`);
      }
    }
    assert.deepEqual(mechanismDefaults("latch", 3), LATCH);
    assert.deepEqual(mechanismDefaults("latch", 20), {
      kind: "latch",
      thickness: 20,
      width: 32.4,
      length: 72.4,
      travel: 20,
    });
    assert.deepEqual(mechanismDefaults("number-lock", 3), LOCK);
    assert.equal(
      (mechanismDefaults("number-lock", 10) as { diameter: number }).diameter,
      60,
    );
    assert.deepEqual(mechanismDefaults("pin-hinge", 4), {
      ...HINGE,
      thickness: 4,
    });
  });

  it("keeps the numbers of its kind and none that it isn't given", () => {
    assert.deepEqual(
      keptMechanism({
        ...HINGE,
        radius: undefined,
        kerf: 0.1,
        width: 5,
      } as Mechanism),
      { kind: "pin-hinge", thickness: 3, kerf: 0.1, knuckles: 3, opening: 110 },
    );
    assert.deepEqual(keptMechanism({ ...LATCH, clearance: 0.3 }), {
      kind: "latch",
      thickness: 3,
      clearance: 0.3,
      width: 10,
      length: 50,
      travel: 12,
    });
    assert.deepEqual(keptMechanism({ ...LOCK, pin: 4 } as Mechanism), LOCK);
  });

  it("refuses numbers that make no kit, or a web that breaks, with the least that works", () => {
    const refused: [unknown, string][] = [
      [
        null,
        "A mechanism takes its kind and the thickness of its material in mm.",
      ],
      [
        5,
        "A mechanism takes its kind and the thickness of its material in mm.",
      ],
      [
        { kind: "gear", thickness: 3 },
        "A mechanism is a pin-hinge, a latch or a number-lock.",
      ],
      [
        { ...LATCH, thickness: 0.2 },
        "The material of a mechanism is 0.5 to 20 mm thick.",
      ],
      [
        { ...LATCH, thickness: "3" },
        "The material of a mechanism is 0.5 to 20 mm thick.",
      ],
      [{ ...LATCH, kerf: 2 }, "The kerf is 0 to 1 mm."],
      [
        { ...LATCH, clearance: 0.6 },
        "The clearance of what turns or slides is 0 to 0.5 mm.",
      ],
      [{ ...HINGE, knuckles: 1 }, "A pin hinge has 2 to 15 knuckles."],
      [{ ...HINGE, knuckles: 2.5 }, "A pin hinge has 2 to 15 knuckles."],
      [{ ...HINGE, knuckles: 16 }, "A pin hinge has 2 to 15 knuckles."],
      [
        { ...HINGE, radius: 0 },
        "The knuckles of a pin hinge are round with a radius of more than 0 and up to 100 mm.",
      ],
      [
        { ...HINGE, pin: 60 },
        "A bought pin is more than 0 and up to 50 mm thick.",
      ],
      [
        { ...HINGE, opening: 200 },
        "A lid opens by more than 0 and up to 180 degrees.",
      ],
      [
        { ...HINGE, radius: 3 },
        "The knuckles leave 0.77 mm round the pin hole, less than the 2.6 mm that 3 mm material keeps whole: a radius of 4.9 mm at least.",
      ],
      [
        { ...HINGE, pin: 6, radius: 4 },
        "The knuckles leave 0.9 mm round the pin hole, less than the 2.6 mm that 3 mm material keeps whole: a radius of 5.7 mm at least.",
      ],
      [
        { ...HINGE, pin: 9, radius: 4 },
        "The knuckles leave 0 mm round the pin hole, less than the 2.6 mm that 3 mm material keeps whole: a radius of 7.2 mm at least.",
      ],
      [
        { ...LATCH, width: 0 },
        "A latch takes the width and the length of its bolt, up to 100 and 500 mm, and how far it slides, up to 200 mm.",
      ],
      [
        { ...LATCH, width: 4 },
        "The bolt of 4 mm is narrower than the 5.2 mm that 3 mm material keeps whole: a width of 5.2 mm at least.",
      ],
      [
        { ...LATCH, travel: 2 },
        "The bolt slides 2 mm into the keeper, less than the material is thick: a travel of 3 mm at least.",
      ],
      [
        { ...LATCH, length: 20 },
        "The bolt of 20 mm leaves less than the 2.6 mm that 3 mm material keeps whole at the ends of the slot of its knob: a length of 22.2 mm at least.",
      ],
      [{ ...LOCK, code: "12a" }, "The code of a number lock is 1 to 6 digits."],
      [{ ...LOCK, code: 123 }, "The code of a number lock is 1 to 6 digits."],
      [
        { ...LOCK, code: "1234567" },
        "The code of a number lock is 1 to 6 digits.",
      ],
      [
        { ...LOCK, diameter: 0 },
        "The discs of a number lock are more than 0 and up to 300 mm across.",
      ],
      [
        { ...LOCK, diameter: 20.5 },
        "The discs of 20.5 mm leave 0.7 mm for their digits, less than the 2 mm that the laser scores readably: a diameter of 25 mm at least.",
      ],
      [
        { ...LOCK, diameter: 10 },
        "The discs of 10 mm leave 0 mm for their digits, less than the 2 mm that the laser scores readably: a diameter of 25 mm at least.",
      ],
    ];
    for (const [raw, message] of refused) {
      assert.equal(mechanismProblem(raw), message, JSON.stringify(raw));
    }
    // What works just so.
    assert.equal(mechanismProblem({ ...HINGE, radius: 4.9 }), null);
    assert.equal(
      mechanismProblem({ ...LATCH, width: 5.2, length: 22.2 }),
      null,
    );
    assert.equal(mechanismProblem({ ...LOCK, diameter: 25, kerf: 0 }), null);
    assert.throws(
      () => mechanismParts({ ...HINGE, radius: 3 }),
      (error) =>
        error instanceof RangeError && /4\.9 mm at least/.test(error.message),
    );
    assert.throws(() => mechanismFits({ ...LOCK, code: "" }), RangeError);
  });
});

describe("a kerf as wide as a hole", () => {
  it("is refused, as it would turn the hole inside out, though a drawing may hold it", () => {
    const thin = { ...LATCH, thickness: 0.5, kerf: 0.5 } as const;
    assert.deepEqual(kitRefusal(thin), {
      says: "The kerf of 0.5 mm is as wide as the holes of 0.5 mm: give the width of the cut, such as 0.15 mm.",
      key: "mechanism.refused.wideKerf",
      values: { most: 0.5 },
    });
    assert.equal(mechanismProblem(thin), null);
    assert.equal(kitRefusal({ ...thin, kerf: 0.3 }), null);
    // The hole of a bought pin may be narrower than the material is thick.
    assert.equal(kitRefusal({ ...HINGE, pin: 0.8, kerf: 0.7 }), null);
    assert.equal(
      kitRefusal({ ...HINGE, pin: 0.8, kerf: 0.8 })?.key,
      "mechanism.refused.wideKerf",
    );
  });
});

describe("the parts of a pin hinge", () => {
  it("are knuckles on the lid and the box in turn, round about their holes, and a square pin", () => {
    const parts = mechanismParts(HINGE);
    assert.deepEqual(
      parts.map(({ role, name, width, height, pivot }) => [
        role,
        name,
        width,
        height,
        pivot,
      ]),
      [
        ["lid-knuckle", "knuckle 1", 22.6, 9.8, [17.7, 4.9]],
        ["body-knuckle", "knuckle 2", 22.6, 9.8, [17.7, 4.9]],
        ["lid-knuckle", "knuckle 3", 22.6, 9.8, [17.7, 4.9]],
        ["pin", "pin", 11.2, 3, [5.6, 1.5]],
      ],
    );
    // The lid's knuckles turn on the diagonal of the pin, 4.24 mm, with 0.2 mm of play;
    // the box's hold it in a square as thick as the material.
    assert.equal(
      parts[0]?.d,
      "M0 0 L17.7 0 A4.9 4.9 0 0 1 22.6 4.9 A4.9 4.9 0 0 1 17.7 9.8 L0 9.8 Z " +
        "M19.925 4.9 A2.225 2.225 0 0 1 17.7 7.125 A2.225 2.225 0 0 1 15.475 4.9 A2.225 2.225 0 0 1 17.7 2.675 A2.225 2.225 0 0 1 19.925 4.9 Z",
    );
    assert.equal(
      parts[1]?.d,
      "M0 0 L17.7 0 A4.9 4.9 0 0 1 22.6 4.9 A4.9 4.9 0 0 1 17.7 9.8 L0 9.8 Z M16.2 3.4 L19.2 3.4 L19.2 6.4 L16.2 6.4 Z",
    );
    assert.equal(parts[3]?.d, "M0 0 L11.2 0 L11.2 3 L0 3 Z");
    assert.equal(parts[0]?.marks, undefined);
    // The web round the hole is the least that 3 mm material keeps.
    assert.ok(4.9 - 4.45 / 2 >= minWeb(3));
  });

  it("take a bought round pin without a pin of their own, and make up for the kerf", () => {
    const bought = mechanismParts({ ...HINGE, pin: 4, knuckles: 2 });
    assert.deepEqual(
      bought.map((part) => part.role),
      ["lid-knuckle", "body-knuckle"],
    );
    // The lid's hole is the pin and its play, the box's as wide as the pin.
    assert.match(bought[0]?.d ?? "", / M19\.2 4\.7 A2\.1 2\.1 /);
    assert.match(bought[1]?.d ?? "", / M19\.1 4\.7 A2 2 /);
    const kerf = mechanismParts({ ...HINGE, kerf: 0.2, radius: 5 });
    assert.deepEqual(
      [kerf[0]?.width, kerf[0]?.height, kerf[0]?.pivot],
      [23.2, 10.2, [18.1, 5.1]],
    );
    // The outline 0.1 mm out, the hole 0.1 mm in, the square 0.1 mm in on each side.
    assert.match(
      kerf[0]?.d ?? "",
      /^M0 0 L18\.1 0 A5\.1 5\.1 0 0 1 23\.2 5\.1 /,
    );
    assert.match(kerf[0]?.d ?? "", / A2\.125 2\.125 /);
    assert.match(
      kerf[1]?.d ?? "",
      / M16\.7 3\.7 L19\.5 3\.7 L19\.5 6\.5 L16\.7 6\.5 Z$/,
    );
    assert.equal(kerf[3]?.d, "M0 0 L11.4 0 L11.4 3.2 L0 3.2 Z");
  });
});

describe("the parts of a latch", () => {
  it("are a base with a track, the bolt, a cover with the slot of the knob, the knob, the grip and the keeper", () => {
    const parts = mechanismParts(LATCH);
    assert.deepEqual(
      parts.map(({ role, width, height, pivot }) => [
        role,
        width,
        height,
        pivot,
      ]),
      [
        ["base", 53, 16.2, [0, 0]],
        ["bolt", 50, 10, [0, 0]],
        ["cover", 53, 16.2, [0, 0]],
        ["knob", 5, 5, [0, 0]],
        ["grip", 11, 11, [0, 0]],
        ["keeper", 15.2, 16.2, [0, 0]],
      ],
    );
    // The track is the bolt and its play wide, open toward the keeper, a rail of 3 mm beside it.
    assert.equal(
      parts[0]?.d,
      "M0 0 L53 0 L53 3 L3 3 L3 13.2 L53 13.2 L53 16.2 L0 16.2 Z",
    );
    // The slot of the knob is as long as the knob and the travel, in the middle of the bolt.
    assert.equal(
      parts[2]?.d,
      "M0 0 L53 0 L53 16.2 L0 16.2 Z M19.5 5.5 L36.5 5.5 L36.5 10.7 L19.5 10.7 Z",
    );
    // The notch of the keeper takes the travel and the play.
    assert.equal(
      parts[5]?.d,
      "M0 0 L15.2 0 L15.2 16.2 L0 16.2 L0 13.2 L12.2 13.2 L12.2 3 L0 3 Z",
    );
    // A narrow bolt has a knob as wide as the material.
    const narrow = mechanismParts({ ...LATCH, width: 5.2, kerf: 0.2 });
    assert.deepEqual(
      [narrow[3]?.width, narrow[0]?.d],
      [
        3.2,
        "M0 0 L53.2 0 L53.2 3.2 L3.2 3.2 L3.2 8.4 L53.2 8.4 L53.2 11.6 L0 11.6 Z",
      ],
    );
  });
});

describe("the parts of a number lock", () => {
  it("are the discs with notches at their digits and the digits scored, washers, side plates, the axle and the bar", () => {
    const parts = mechanismParts(LOCK);
    assert.deepEqual(
      parts.map(({ role, name, width, height, pivot }) => [
        role,
        name,
        width,
        height,
        pivot,
      ]),
      [
        ["disc", "disc 1 for digit 1", 30, 30, [15, 15]],
        ["disc", "disc 2 for digit 2", 30, 30, [15, 15]],
        ["disc", "disc 3 for digit 3", 30, 30, [15, 15]],
        ["washer", "washer 1", 9.6, 9.6, [4.8, 4.8]],
        ["washer", "washer 2", 9.6, 9.6, [4.8, 4.8]],
        ["washer", "washer 3", 9.6, 9.6, [4.8, 4.8]],
        ["washer", "washer 4", 9.6, 9.6, [4.8, 4.8]],
        ["side", "side 1", 36, 40, [18, 24]],
        ["side", "side 2", 36, 40, [18, 24]],
        ["axle", "axle", 27.8, 3, [13.9, 1.5]],
        ["bar", "bar", 27.8, 6, [13.9, 3]],
      ],
    );
    // The notch of 1 lies a tenth of a turn clockwise from the top: 3.4 mm wide and 3.2 deep.
    assert.equal(
      parts[0]?.d,
      "M25.1353 3.9422 A15 15 0 0 1 30 15 A15 15 0 0 1 15 30 A15 15 0 0 1 0 15 A15 15 0 0 1 15 0 " +
        "A15 15 0 0 1 22.3846 1.9437 L20.5605 4.4544 L23.3112 6.4528 Z " +
        "M17.225 15 A2.225 2.225 0 0 1 15 17.225 A2.225 2.225 0 0 1 12.775 15 A2.225 2.225 0 0 1 15 12.775 A2.225 2.225 0 0 1 17.225 15 Z",
    );
    // Ten digits round the face, each of single strokes, 0 straight up and inside the rim.
    const marks = parts[0]?.marks ?? "";
    const numbers = (marks.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    assert.ok(numbers.length > 100);
    for (let at = 0; at < numbers.length; at += 2) {
      const distance = Math.hypot(
        (numbers[at] as number) - 15,
        (numbers[at + 1] as number) - 15,
      );
      assert.ok(distance > 4.5 && distance < 15 - 3.2, String(distance));
    }
    assert.equal(parts[4]?.marks, undefined);
    // The washers and the side plates hold on the axle in square holes.
    assert.match(
      parts[3]?.d ?? "",
      / M3\.3 3\.3 L6\.3 3\.3 L6\.3 6\.3 L3\.3 6\.3 Z$/,
    );
    assert.match(
      parts[7]?.d ?? "",
      / M16\.5 22\.5 L19\.5 22\.5 L19\.5 25\.5 L16\.5 25\.5 Z M16\.4 3 L19\.6 3 L19\.6 12 L16\.4 12 Z$/,
    );
  });

  it("put a notch at the top, so that its disc is lower than round", () => {
    const [zero] = mechanismParts({ ...LOCK, code: "05", kerf: 0.2 });
    assert.equal(zero?.width, 30.2);
    assert.ok((zero?.height as number) < 30.2);
    assert.equal(zero?.pivot[0], 15.1);
    assert.ok((zero?.pivot[1] as number) < 15.1);
  });
});

describe("the fit of a mechanism", () => {
  it("says how each pin, bolt, axle and bar moves in its hole, and whether its play is right", () => {
    assert.deepEqual(mechanismFits(HINGE), [
      {
        between: "pin in the lid's knuckles",
        kind: "turns",
        play: 0.21,
        verdict: "ok",
        says: "The pin turns in the lid's knuckles with 0.21 mm of play.",
      },
      {
        between: "pin in the box's knuckles",
        kind: "holds",
        play: 0,
        verdict: "ok",
        says: "The pin holds in the box's knuckles with 0 mm of play.",
      },
    ]);
    assert.deepEqual(
      mechanismFits({ ...HINGE, pin: 4 }).map((each) => each.play),
      [0.2, 0],
    );
    assert.deepEqual(
      mechanismFits(LATCH).map((each) => [each.between, each.kind, each.play]),
      [
        ["bolt in the track of the base", "slides", 0.2],
        ["knob in the slot of the cover", "slides", 0.2],
        ["bolt in the notch of the keeper", "slides", 0.2],
      ],
    );
    assert.deepEqual(
      mechanismFits(LOCK).map((each) => [each.kind, each.play, each.verdict]),
      [
        ["turns", 0.21, "ok"],
        ["holds", 0, "ok"],
        ["holds", 0, "ok"],
        ["slides", 0.2, "ok"],
        ["slides", 0.4, "ok"],
      ],
    );
    const tight = mechanismFits({ ...HINGE, clearance: 0.05 })[0];
    assert.equal(tight?.verdict, "tight");
    assert.equal(
      tight?.says,
      "The pin turns in the lid's knuckles with 0.06 mm of play. That is tight: 0.1 mm of play at least lets it move.",
    );
    const loose = mechanismFits({ ...LOCK, clearance: 0.5 });
    assert.deepEqual(
      loose.map((each) => each.verdict),
      ["loose", "ok", "ok", "ok", "loose"],
    );
    assert.equal(
      loose[4]?.says,
      "The bar drops into the notches of the discs with 1 mm of play. That is loose: 0.5 mm of play at most keeps it true.",
    );
  });
});

describe("a mechanism on the canvas", () => {
  it("adds its parts in rows as a group that keeps its numbers, the digits to score after each disc", () => {
    const document = sheet();
    const edit = mechanismEdit(document, LOCK, {
      x: 10,
      y: 20,
      layer: "cut",
    });
    assert.equal(edit.label, "Add Lock 1");
    assert.deepEqual(edit.operations[0], {
      type: "add-group",
      group: { id: edit.group, name: "Lock 1", mechanism: LOCK },
    });
    const applied = applyAll(document, edit.operations).document;
    const objects = members(applied, edit.group);
    assert.deepEqual(
      objects.map((object) => [object.name, object.process]),
      [
        ["Lock 1 disc 1 for digit 1", "cut"],
        ["Lock 1 disc 1 for digit 1 marks", "score"],
        ["Lock 1 disc 2 for digit 2", "cut"],
        ["Lock 1 disc 2 for digit 2 marks", "score"],
        ["Lock 1 disc 3 for digit 3", "cut"],
        ["Lock 1 disc 3 for digit 3 marks", "score"],
        ["Lock 1 washer 1", "cut"],
        ["Lock 1 washer 2", "cut"],
        ["Lock 1 washer 3", "cut"],
        ["Lock 1 washer 4", "cut"],
        ["Lock 1 side 1", "cut"],
        ["Lock 1 side 2", "cut"],
        ["Lock 1 axle", "cut"],
        ["Lock 1 bar", "cut"],
      ],
    );
    assert.deepEqual(
      edit.parts,
      objects
        .filter((object) => object.process === "cut")
        .map((each) => each.id),
    );
    // In rows of at most 200 mm from the corner, 5 mm apart: the marks lie on their disc.
    assert.deepEqual(
      objects.map((object) => [object.transform[4], object.transform[5]]),
      [
        [10, 20],
        [10, 20],
        [45, 20],
        [45, 20],
        [80, 20],
        [80, 20],
        [115, 20],
        [129.6, 20],
        [144.2, 20],
        [158.8, 20],
        [173.4, 20],
        [10, 65],
        [51, 65],
        [83.8, 65],
      ],
    );
    assert.deepEqual(objects[0]?.style, {
      fill: null,
      stroke: "#e03131",
      strokeWidth: 0.1,
    });
    assert.deepEqual(objects[1]?.style, {
      fill: null,
      stroke: "#1c7ed6",
      strokeWidth: 0.1,
    });
  });

  it("names each new group anew, or as asked, and lays a part wider than a row alone", () => {
    const { document } = added(HINGE);
    const second = mechanismEdit(document, HINGE, {
      x: 0,
      y: 0,
      layer: "cut",
    });
    assert.equal(second.label, "Add Hinge 2");
    const named = mechanismEdit(document, LATCH, {
      x: 0,
      y: 0,
      layer: "cut",
      name: "Gate",
    });
    assert.equal(named.label, "Add Gate");
    const long = mechanismEdit(
      sheet(),
      { ...LATCH, length: 300 },
      {
        x: 0,
        y: 0,
        layer: "cut",
      },
    );
    const laid = members(
      applyAll(sheet(), long.operations).document,
      long.group,
    );
    assert.deepEqual(
      laid.map((object) => [object.transform[4], object.transform[5]]),
      [
        [0, 0],
        [0, 21.2],
        [0, 36.2],
        [0, 57.4],
        [10, 57.4],
        [26, 57.4],
      ],
    );
    assert.throws(
      () => mechanismEdit(sheet(), HINGE, { x: 0, y: 0, layer: "none" }),
      DocumentError,
    );
    assert.throws(
      () =>
        mechanismEdit(
          sheet(),
          { ...LATCH, travel: 0 },
          { x: 0, y: 0, layer: "cut" },
        ),
      RangeError,
    );
  });

  it("draws its parts again from new numbers, from where the first one is", () => {
    const { edit, document } = added(LOCK);
    const first = edit.parts[0] as string;
    const moved = applyAll(document, [
      {
        type: "update-object",
        id: first,
        patch: { transform: [1, 0, 0, 1, 100, 200] },
      },
    ]).document;
    // Two discs: the third disc and its marks become washers, the rest moves up.
    const fewer = mechanismRebuild(moved, edit.group, { ...LOCK, code: "12" });
    assert.equal(fewer.label, "Change Lock 1");
    assert.deepEqual(fewer.operations[0], {
      type: "update-group",
      id: edit.group,
      patch: { mechanism: { ...LOCK, code: "12" } },
    });
    const after = applyAll(moved, fewer.operations).document;
    const now = members(after, edit.group);
    assert.deepEqual(
      now.map((object) => [object.name, object.process]),
      [
        ["Lock 1 disc 1 for digit 1", "cut"],
        ["Lock 1 disc 1 for digit 1 marks", "score"],
        ["Lock 1 disc 2 for digit 2", "cut"],
        ["Lock 1 disc 2 for digit 2 marks", "score"],
        ["Lock 1 washer 1", "cut"],
        ["Lock 1 washer 2", "cut"],
        ["Lock 1 washer 3", "cut"],
        ["Lock 1 side 1", "cut"],
        ["Lock 1 side 2", "cut"],
        ["Lock 1 axle", "cut"],
        ["Lock 1 bar", "cut"],
      ],
    );
    assert.deepEqual(now[0]?.transform, [1, 0, 0, 1, 100, 200]);
    assert.equal(now[4]?.style.stroke, "#e03131");
    // More parts again: new paths right after the last part of the kit, before what
    // was drawn after it, so that the kit keeps the order of its parts.
    const drawnAfter = applyAll(after, [
      {
        type: "add-object",
        layer: "cut",
        index: after.layers[0]?.objects.length ?? 0,
        object: {
          id: "later",
          kind: "rect",
          name: "Later",
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: "cut",
          width: 5,
          height: 5,
          cornerRadius: 0,
        },
      },
    ]).document;
    const more = mechanismRebuild(drawnAfter, edit.group, {
      ...LOCK,
      code: "1234",
    });
    const grownDocument = applyAll(drawnAfter, more.operations).document;
    const grown = members(grownDocument, edit.group);
    assert.equal(grown.length, 4 * 2 + 5 + 4);
    assert.equal(grown.at(-1)?.name, "Lock 1 bar");
    assert.equal(grownDocument.layers[0]?.objects.at(-1), "later");
  });

  it("refuses to draw again a group without a mechanism or its parts, or numbers that make none", () => {
    const { edit, document } = added(HINGE);
    assert.throws(
      () => mechanismRebuild(document, edit.group, { ...HINGE, knuckles: 0 }),
      RangeError,
    );
    assert.throws(
      () => mechanismRebuild(document, "group-9", HINGE),
      /no mechanism with its parts/,
    );
    const plain = applyAll(sheet(), [
      { type: "add-group", group: { id: "group-1", name: "Plain" } },
    ]).document;
    assert.throws(() => mechanismRebuild(plain, "group-1", HINGE), RangeError);
    const empty = {
      ...plain,
      groups: {
        "group-1": { id: "group-1", name: "Hinge 1", mechanism: HINGE },
      },
    } as Document;
    assert.throws(() => mechanismRebuild(empty, "group-1", HINGE), RangeError);
    // A group keeps only numbers that make a kit, added or changed.
    assert.throws(
      () =>
        applyAll(sheet(), [
          {
            type: "add-group",
            group: {
              id: "group-1",
              name: "Hinge 1",
              mechanism: { ...HINGE, knuckles: 0 },
            },
          },
        ]),
      /The mechanism of the group group-1 is wrong/,
    );
    assert.throws(
      () =>
        applyAll(plain, [
          {
            type: "update-group",
            id: "group-1",
            patch: { mechanism: { ...LATCH, width: -1 } },
          },
        ]),
      /The mechanism of the group group-1 is wrong/,
    );
  });

  it("finds the mechanism whose every part, and nothing else, is selected", () => {
    const { edit, document } = added(LOCK);
    const all = members(document, edit.group).map((object) => object.id);
    assert.equal(selectedMechanism(document, all), edit.group);
    assert.equal(selectedMechanism(document, all.slice(1)), null);
    assert.equal(selectedMechanism(document, []), null);
    const other = applyAll(document, [
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          id: "loose",
          name: "Loose",
          kind: "rect",
          width: 5,
          height: 5,
          cornerRadius: 0,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
        },
      } as Operation,
    ]).document;
    assert.equal(selectedMechanism(other, ["loose"]), null);
    assert.equal(selectedMechanism(other, [...all, "loose"]), null);
    // A group without numbers of a mechanism, as one that model.ts doesn't keep.
    const bare = {
      ...document,
      groups: { [edit.group]: { id: edit.group, name: "Lock 1" } },
    } as Document;
    assert.equal(selectedMechanism(bare, all), null);
  });
});

describe("a living hinge by its bend", () => {
  it("gives the slits of the hinge generator for the bend and the part", () => {
    const hinge = livingHinge({
      thickness: 3,
      radius: 10,
      angle: 90,
      across: 50,
    });
    // The middle of the material round a quarter bend of 10 mm: (10 + 1.5) · π / 2.
    assert.deepEqual(hinge, {
      generator: {
        type: "hinge",
        width: 18.0642,
        height: 50,
        slit: 14.9333,
        bridge: 2.6,
        // 15 gaps in 18.06 mm, each a hair wider than the 1.2 mm that 3 mm keeps whole.
        spacing: 1.2043,
      },
      flex: 18.0642,
    });
    // Each column has at least two slits, none longer than 20 mm.
    const narrow = livingHinge({
      thickness: 3,
      radius: 3,
      angle: 180,
      across: 13,
      spacing: 2,
      bridge: 2.6,
    });
    assert.equal(narrow.generator.slit, 5.2);
    const wide = livingHinge({
      thickness: 3,
      radius: 20,
      angle: 45,
      across: 200,
    });
    assert.equal(wide.generator.slit, 19.9111);
    assert.ok(generatorPath(wide.generator).startsWith("M0 0 L0 19.9111 "));
  });

  it("keeps its columns the spacing apart however short the bend is", () => {
    for (const angle of [16, 20, 25, 30, 45, 90, 180]) {
      const { generator } = livingHinge({
        thickness: 3,
        radius: 3,
        angle,
        across: 60,
      });
      const places = [
        ...new Set(
          [...generatorPath(generator).matchAll(/M(\S+) /g)].map(([, x]) =>
            Number(x),
          ),
        ),
      ];
      assert.ok(places.length >= 2);
      assert.ok(
        places.slice(1).every((x, at) => x - (places[at] as number) > 1.1999),
        `${angle}°: ${places.join(" ")}`,
      );
    }
  });

  it("says from which radius on its slits leave room for the bend", () => {
    // 3 mm material, columns 1.2 mm apart, cut 0.15 mm wide: a strip turns against the
    // next by 1.2 / (radius + 1.5), which brings their edges 3 mm times that nearer.
    assert.equal(freeRadius(3), 23);
    assert.ok((3 * 1.2) / (23 + 1.5) <= 0.15);
    assert.ok((3 * 1.2) / (22 + 1.5) > 0.15);
    assert.equal(freeRadius(3, 1.2, 0.2), 17);
    assert.equal(freeRadius(3, 2.4), 47);
    // Without a kerf, by that of 3 mm plywood; never tighter than the material bends.
    assert.equal(freeRadius(3, 1.2, 0), 23);
    assert.equal(freeRadius(0.5, 1, 0.5), 1);
    assert.equal(freeRadius(3, 0.1, 0.2), 3);
  });

  it("refuses a bend that the material doesn't take, and webs that break, with the least that works", () => {
    const refused: [unknown, string][] = [
      [
        null,
        "A living hinge takes the thickness of its material, 0.5 to 20 mm, the radius of its bend in mm, its angle up to 360 degrees and how wide the part is across it in mm.",
      ],
      [
        { thickness: 3, radius: 10, angle: 400, across: 50 },
        "A living hinge takes the thickness of its material, 0.5 to 20 mm, the radius of its bend in mm, its angle up to 360 degrees and how wide the part is across it in mm.",
      ],
      [
        { thickness: 3, radius: 10, angle: 90, across: 50, spacing: 0 },
        "A living hinge takes the thickness of its material, 0.5 to 20 mm, the radius of its bend in mm, its angle up to 360 degrees and how wide the part is across it in mm.",
      ],
      [
        { thickness: 3, radius: 2, angle: 90, across: 50 },
        "A bend of 2 mm radius is tighter than 3 mm material bends: a radius of 3 mm at least.",
      ],
      [
        { thickness: 3, radius: 10, angle: 90, across: 50, spacing: 0.5 },
        "The columns of slits lie 0.5 mm apart, less than the 1.2 mm that 3 mm material keeps whole: a spacing of 1.2 mm at least.",
      ],
      [
        { thickness: 3, radius: 10, angle: 90, across: 50, bridge: 1 },
        "The bridges of 1 mm are thinner than the 2.6 mm that 3 mm material keeps whole: bridges of 2.6 mm at least.",
      ],
      [
        { thickness: 3, radius: 10, angle: 90, across: 12 },
        "The part is 12 mm across the bend, less than the 13 mm that two slits in a column and their bridge take: 13 mm across at least.",
      ],
      [
        { thickness: 3, radius: 3, angle: 10, across: 50 },
        "The bend is 0.79 mm long, less than the 1.2 mm between two columns of slits: bend it further, or round a larger radius.",
      ],
      [
        { thickness: 3, radius: 1000, angle: 360, across: 2000 },
        "The slits of the living hinge are wrong: it has at most 20000 slits.",
      ],
    ];
    for (const [raw, message] of refused) {
      assert.equal(livingHingeProblem(raw), message, JSON.stringify(raw));
    }
    assert.throws(
      () => livingHinge({ thickness: 3, radius: 1, angle: 90, across: 50 }),
      RangeError,
    );
  });
});
