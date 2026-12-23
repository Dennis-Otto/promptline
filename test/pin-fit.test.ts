import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { checkListHtml } from "../src/renderer/check-list.ts";
import type { Placement } from "../src/shared/document/assembly.ts";
import { checkDocument, checkReport } from "../src/shared/document/check.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import { fitProblems } from "../src/shared/solid/check.ts";
import {
  type HoleFit,
  holeFits,
  OPEN_SLOT,
  PIN_FILL,
  PIN_LEAST,
  PIN_TOLERANCE,
  pinFits,
  pinLoose,
  pinTight,
} from "../src/shared/solid/fit.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";

/** A circle round a middle, as 64 short lines, anticlockwise as x turns towards y. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from(
    { length: 64 },
    (_, at): Point => [
      x + radius * Math.cos((at * Math.PI) / 32),
      y + radius * Math.sin((at * Math.PI) / 32),
    ],
  );
}

/** A rectangle by its corner and size, one way round or, turned, the other. */
function rectangle(
  x: number,
  y: number,
  width: number,
  height: number,
  turned = false,
): Point[] {
  const points: Point[] = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ];
  return turned ? points.reverse() : points;
}

/** A slot along x about a middle, round at its ends. */
function slot(x: number, y: number, length: number, width: number): Point[] {
  const radius = width / 2;
  const end = (centre: number, from: number): Point[] =>
    Array.from(
      { length: 17 },
      (_, at): Point => [
        centre + radius * Math.cos(from + (at * Math.PI) / 16),
        y + radius * Math.sin(from + (at * Math.PI) / 16),
      ],
    );
  return [
    ...end(x + length / 2 - radius, -Math.PI / 2),
    ...end(x - length / 2 + radius, Math.PI / 2),
  ];
}

/** A part of the plates by its outline and holes, as the build takes it. */
function part(id: string, outline: Point[], holes: Point[][] = []): SolidPart {
  const xs = outline.map((point) => point[0]);
  const ys = outline.map((point) => point[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return {
    id,
    name: id,
    plate: 0,
    box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
    outline,
    holeLines: holes,
    sources: [{ object: id, index: null }],
  } as unknown as SolidPart;
}

/** A part placed so. */
function placed(each: SolidPart, placement: Placement): ChosenPart {
  return { part: each, name: each.name, placement };
}

/** A part face up, the top left corner of its box at a point. */
const up = (at: Placement["at"]): Placement => ({ at, facing: "up", turn: 0 });

/**
 * An axle of 3 mm plywood, 3 mm wide and 30 mm long, standing upright through the point
 * 10, 10 of the floor: 3 mm square across, from 10 mm below the floor to 20 mm above.
 */
const AXLE = placed(part("Axle", rectangle(100, 0, 3, 30)), {
  at: [8.5, 8.5, 20],
  facing: "front",
  turn: 0,
});

/** A disc of 20 mm round a hole, face up at a height with the middle of its hole on the axle. */
const disc = (name: string, hole: Point[], z: number) =>
  placed(part(name, circle(20, 20, 10), [hole]), up([0, 20, z]));

/** How each hole fits, by its part, its pin, its share filled and its reach. */
const fits = (parts: readonly ChosenPart[]) =>
  holeFits(parts, 3).map((fit) => ({
    part: fit.part.name,
    hole: fit.hole,
    pin: fit.pin.name,
    filled: Math.round(fit.filled * 100),
    reach: fit.reach,
    slot: fit.slot,
  }));

describe("how the holes fit their pins", () => {
  it("finds the same fits for the same parts where they lay, and anew where one moved", () => {
    const loose = disc("Round", circle(20, 20, 2.15), 3);
    const first = holeFits([loose, AXLE], 3);
    assert.equal(first.length, 1);
    const at = [...(first[0] as HoleFit).at];
    // A fit is its own: changing it changes nothing that the next search finds.
    ((first[0] as HoleFit).at as unknown as number[])[0] = -1;
    const again = holeFits([{ ...loose }, { ...AXLE }], 3);
    assert.deepEqual(again[0]?.at, at);
    assert.deepEqual(fits([loose, AXLE]), fits([{ ...loose }, { ...AXLE }]));
    // The axle moved away from the hole, then back.
    const away: ChosenPart = {
      ...AXLE,
      placement: { ...AXLE.placement, at: [60, 8.5, 20] },
    };
    assert.deepEqual(holeFits([loose, away], 3), []);
    assert.deepEqual(holeFits([loose, AXLE], 3)[0]?.at, at);
    // The disc moved along the axle, then above its end.
    const higher = { ...loose, placement: up([0, 20, 13]) };
    const [moved] = holeFits([higher, AXLE], 3);
    assert.equal(moved?.part, higher);
    assert.equal(moved?.pin, AXLE);
    assert.deepEqual(
      holeFits([{ ...loose, placement: up([0, 20, 40]) }, AXLE], 3),
      [],
    );
    // A part without holes has no fits of its own.
    assert.deepEqual(holeFits([AXLE], 3), []);
  });

  it("knows a round hole on a square axle, a square hole on it, and a hole too small", () => {
    assert.equal(PIN_TOLERANCE, 0.2);
    assert.equal(PIN_FILL, 0.85);
    assert.equal(PIN_LEAST, 0.25);
    const loose = disc("Round", circle(20, 20, 2.15), 3);
    const square = disc("Square", rectangle(18.5, 18.5, 3, 3, true), 8);
    const small = disc("Small", circle(20, 20, 1.5), 13);
    const found = holeFits([loose, square, small, AXLE], 3);
    assert.deepEqual(fits([loose, square, small, AXLE]), [
      // The axle touches the round hole with its corners and fills 62 % of it.
      {
        part: "Round",
        hole: 0,
        pin: "Axle",
        filled: 62,
        reach: 0,
        slot: false,
      },
      {
        part: "Square",
        hole: 0,
        pin: "Axle",
        filled: 100,
        reach: 0,
        slot: false,
      },
      // Its corners reach 0.62 mm into the material around the hole of 3 mm, which
      // the points a twentieth of a mm apart measure as 0.55.
      {
        part: "Small",
        hole: 0,
        pin: "Axle",
        filled: 100,
        reach: 0.55,
        slot: false,
      },
    ]);
    assert.deepEqual(
      found.map((fit) => [pinTight(fit), pinLoose(fit)]),
      [
        [false, true],
        [false, false],
        [true, false],
      ],
    );
    // The middle of the hole on its plate.
    assert.ok(Math.abs((found[1]?.at[0] as number) - 20) < 1e-9);
    assert.ok(Math.abs((found[1]?.at[1] as number) - 20) < 1e-9);
  });

  it("stops where the material ends, and leaves a slot room to slide", () => {
    // A plate whose square hole lies 0.5 mm from its left edge, on a pin of 4.5 mm
    // that reaches 1.5 mm beyond the hole that way: into the plate only as far as its
    // edge, beyond which there is no material.
    const edge = placed(
      part("Edge", rectangle(0, 0, 20, 10), [rectangle(0.5, 3, 3, 3)]),
      up([0, 10, 3]),
    );
    const wide = placed(part("Wide", rectangle(200, 0, 4.5, 30)), {
      at: [-1, 4, 20],
      facing: "front",
      turn: 0,
    });
    const [fit] = holeFits([edge, wide], 3);
    assert.ok(
      (fit?.reach as number) >= 0.4 && (fit?.reach as number) <= 0.5,
      `${fit?.reach}`,
    );
    assert.ok(pinTight(fit as HoleFit));
    // An axle in a slot that runs along it slides by design: never loose.
    const slotted = disc("Slotted", slot(22, 20, 10, 3.2), 3);
    const [sliding] = holeFits([slotted, AXLE], 3);
    assert.equal(sliding?.slot, true);
    assert.ok((sliding?.filled as number) < PIN_FILL);
    assert.equal(pinLoose(sliding as HoleFit), false);
  });

  it("measures the slots open at an edge as holes, and names two parts crossed once", () => {
    // Two cards crossed by half a slot each, as wide as given, in material of 3 mm.
    const cards = (wide: number, other = wide) => {
      const card = (name: string, x: number, slit: number) =>
        part(name, [
          [x, 0],
          [x + 50 - slit / 2, 0],
          [x + 50 - slit / 2, 30],
          [x + 50 + slit / 2, 30],
          [x + 50 + slit / 2, 0],
          [x + 100, 0],
          [x + 100, 60],
          [x, 60],
        ]);
      return [
        placed(card("Upright", 0, wide), {
          at: [0, 48.5, 60],
          facing: "front",
          turn: 0,
        }),
        placed(card("Turned", 200, other), {
          at: [48.5, 0, 0],
          facing: "left",
          turn: 180,
        }),
      ];
    };
    assert.deepEqual(
      fits(cards(3)).map(({ hole, filled, reach, slot }) => [
        hole,
        filled,
        reach,
        slot,
      ]),
      [
        [OPEN_SLOT, 100, 0, true],
        [OPEN_SLOT, 100, 0, true],
      ],
    );
    const said = (parts: readonly ChosenPart[]) =>
      pinFits(parts, 3).map(({ fit, tight, loose }) => [
        fit.part.name,
        fit.pin.name,
        tight,
        loose,
      ]);
    // As wide as the board, or as a press fit: they go together. A wider one wobbles,
    // which glue holds.
    assert.deepEqual(said(cards(3)), [["Upright", "Turned", false, false]]);
    assert.deepEqual(said(cards(2.7)), [["Upright", "Turned", false, false]]);
    assert.deepEqual(said(cards(3.5)), [["Upright", "Turned", false, false]]);
    // For a thinner sheet: the tighter of the two slots is named.
    assert.deepEqual(said(cards(2.4)), [["Upright", "Turned", true, false]]);
    assert.deepEqual(said(cards(3, 2.4)), [["Turned", "Upright", true, false]]);
    assert.deepEqual(
      fitProblems(cards(3, 2.4), 3, true).filter(
        (problem) => problem.kind === "pin-tight",
      ),
      [{ kind: "pin-tight", part: "Turned", pin: "Upright", length: 0.3 }],
    );
  });

  it("knows no pin where nothing passes, or a part only passes through a window", () => {
    // A window of 12 mm that the axle fills to 6 %, and a disc away from everything.
    const window = disc("Window", rectangle(14, 14, 12, 12), 8);
    const alone = placed(
      part("Alone", circle(20, 20, 10), [circle(20, 20, 2)]),
      up([500, 20, 3]),
    );
    // A plate with a hole on the axle and one that nothing passes, beside a block whose
    // box meets the plate's but that holds nothing of its holes.
    const plate = placed(
      part("Plate", rectangle(0, 0, 40, 20), [
        rectangle(8.5, 8.5, 3, 3),
        circle(30, 10, 2),
      ]),
      up([0, 20, 3]),
    );
    const block = placed(
      part("Block", rectangle(300, 0, 10, 10)),
      up([40, 20, 3]),
    );
    assert.deepEqual(fits([window, alone, plate, block, AXLE]), [
      {
        part: "Plate",
        hole: 0,
        pin: "Axle",
        filled: 100,
        reach: 0,
        slot: false,
      },
    ]);
  });

  it("tells the build of the pins that don't fit, while assembled", () => {
    const loose = disc("Round", circle(20, 20, 2.15), 3);
    const square = disc("Square", rectangle(18.5, 18.5, 3, 3), 8);
    const small = disc("Small", circle(20, 20, 1.5), 13);
    const planned = [loose, square, small, AXLE];
    assert.deepEqual(
      fitProblems(planned, 3, true).filter((problem) =>
        problem.kind.startsWith("pin-"),
      ),
      [
        { kind: "pin-loose", part: "Round", pin: "Axle", share: 62 },
        { kind: "pin-tight", part: "Small", pin: "Axle", length: 0.6 },
      ],
    );
    assert.deepEqual(fitProblems(planned, 3, false), []);
  });
});

describe("the check of the pins in their holes", () => {
  const common = { style: DEFAULT_STYLE, process: null } as const;
  const ellipse = (id: string, x: number, y: number, radius: number) =>
    ({
      id,
      name: id,
      kind: "ellipse",
      radiusX: radius,
      radiusY: radius,
      ...common,
      transform: [1, 0, 0, 1, x, y],
    }) as DrawObject;
  const rect = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ) =>
    ({
      id,
      name: id,
      kind: "rect",
      width,
      height,
      cornerRadius: 0,
      ...common,
      transform: [1, 0, 0, 1, x, y],
    }) as DrawObject;
  // Three discs of 3 mm plywood stacked on a square axle: one with a round hole that the
  // axle touches with its corners, one with a square hole that it fills, and one with a
  // round hole of 3 mm, smaller than the axle.
  const objects = [
    ellipse("loose", 20, 20, 10),
    ellipse("round-hole", 20, 20, 2.15),
    ellipse("fits", 50, 20, 10),
    rect("square-hole", 48.5, 18.5, 3, 3),
    ellipse("tight", 80, 20, 10),
    ellipse("small-hole", 80, 20, 1.5),
    rect("axle", 100, 5, 3, 30),
  ];
  const flat = (z: number): Placement => ({
    at: [0, 20, z],
    facing: "up",
    turn: 0,
  });
  const base = createDocument({ width: 150, height: 50 });
  const drawn: Document = {
    ...base,
    material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    layers: [
      {
        ...(base.layers[0] as Layer),
        process: "cut",
        kerf: 0.15,
        objects: objects.map((object) => object.id),
      },
    ],
    objects: Object.fromEntries(objects.map((object) => [object.id, object])),
  };
  const assembled: Document = {
    ...drawn,
    assembly: {
      parts: {
        loose: flat(3),
        fits: flat(8),
        tight: flat(13),
        axle: { at: [8.5, 8.5, 20], facing: "front", turn: 0 },
      },
    },
  };

  it("names each hole that doesn't fit with the part through it, at its middle", () => {
    const findings = checkDocument(assembled).map((finding) => ({
      kind: finding.kind,
      severity: finding.severity,
      size: finding.size,
      places: finding.places.map((place) => [
        place.key,
        place.ids,
        Math.round(place.x as number),
        Math.round(place.y as number),
      ]),
    }));
    assert.deepEqual(findings, [
      {
        kind: "pin-tight",
        severity: "warning",
        size: 0.6,
        places: [["pin-tight:axle+small-hole", ["small-hole", "axle"], 80, 20]],
      },
      {
        kind: "pin-loose",
        severity: "warning",
        size: 62,
        places: [["pin-loose:axle+round-hole", ["round-hole", "axle"], 20, 20]],
      },
    ]);
    // Without an assembly, or while it places nothing, there is no pin to fit.
    assert.deepEqual(checkDocument(drawn), []);
    assert.deepEqual(checkDocument({ ...drawn, assembly: { parts: {} } }), []);
  });

  it("says it in the list and to the agent", () => {
    const { findings } = checkReport(assembled);
    const english = checkListHtml(findings, assembled, textOf("en"));
    assert.match(
      english,
      /1 hole or slot is smaller than the part through it, which reaches 0\.6 mm into the material/,
    );
    assert.match(
      english,
      /1 hole is only 62 % filled by the part through it: it turns loose or doesn&#39;t grip\./,
    );
    assert.match(
      checkListHtml(findings, assembled, textOf("de"), "de"),
      /1 Loch füllt das Teil darin nur zu 62 %/,
    );
    const problems = newProblems(drawn, assembled);
    const prompt = reviewPrompt(problems, assembled);
    assert.match(
      prompt,
      /- small-hole \(small-hole\) and axle \(axle\) are a hole or slot and the part through it, which reaches 0\.6 mm into the material around it: it doesn't go in or splits the part at 80, 20 mm \[pin-tight:axle\+small-hole\]/,
    );
    assert.match(
      prompt,
      /which fills only 62 % of the hole: it turns loose or doesn't grip at 20, 20 mm \[pin-loose:axle\+round-hole\]/,
    );
  });
});
