import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Joint, Placement } from "../src/shared/document/assembly.ts";
import { boxEdit } from "../src/shared/document/box.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import {
  MECHANISM_DEFAULTS,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { KERF_WIDEST } from "../src/shared/document/web.ts";
import { assembleParts, withAssembled } from "../src/shared/solid/assemble.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import {
  FIT_PRESS,
  FIT_STEP,
  PIN_TOLERANCE,
  pinFits,
} from "../src/shared/solid/fit.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";
import { solidParts } from "../src/shared/solid/parts.ts";

/** A circle round a middle, as 64 short lines. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from(
    { length: 64 },
    (_, at): Point => [
      x + radius * Math.cos((at * Math.PI) / 32),
      y + radius * Math.sin((at * Math.PI) / 32),
    ],
  );
}

/** A rectangle by its corner and size. */
function rectangle(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ] as Point[];
}

/** A part of the plates by its outline and holes, its object of the same id. */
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

/** An axle of 3 mm, 3 mm square across, standing upright through 10, 10 of the floor. */
const AXLE: ChosenPart = {
  part: part("Axle", rectangle(100, 0, 3, 30)),
  name: "Axle",
  placement: { at: [8.5, 8.5, 20], facing: "front", turn: 0 },
};

/** A disc of 20 mm round a hole, face up at a height on the axle, glued on a part where given. */
function disc(name: string, hole: Point[], z: number, on?: string): ChosenPart {
  const placement: Placement = { at: [0, 20, z], facing: "up", turn: 0 };
  return {
    part: part(name, circle(20, 20, 10), [hole]),
    name,
    placement: on === undefined ? placement : { ...placement, on },
  };
}

/** A document whose objects lie in groups that make up for a kerf, and whose assembly has joints. */
function drawing(
  kerfs: Readonly<Record<string, { box?: number; mechanism?: number }>>,
  joints: Readonly<Record<string, Joint>> = {},
): Document {
  return {
    objects: Object.fromEntries(
      Object.keys(kerfs).map((id) => [id, { id, group: `g-${id}` }]),
    ),
    groups: Object.fromEntries(
      Object.entries(kerfs).map(([id, kerf]) => [
        `g-${id}`,
        {
          id: `g-${id}`,
          name: id,
          ...(kerf.box === undefined ? {} : { box: { kerf: kerf.box } }),
          ...(kerf.mechanism === undefined
            ? {}
            : { mechanism: { kerf: kerf.mechanism } }),
        },
      ]),
    ),
    assembly: { parts: {}, joints },
  } as unknown as Document;
}

/** Whether each hole is tight or loose on its pin, by the name of its part. */
function verdicts(placed: readonly ChosenPart[], document?: Document) {
  return Object.fromEntries(
    pinFits(placed, 3, document).map((each) => [
      each.fit.part.name,
      [each.tight, each.loose],
    ]),
  );
}

/** A hinge of a part about the axle, on a base or on the world. */
const hinge = (moving: string, base: string | null): Joint => ({
  kind: "hinge",
  part: moving,
  base,
  from: [10, 10, 0],
  to: [10, 10, 20],
  min: 0,
  max: 360,
});

describe("a press fit and a hole that turns", () => {
  it("takes the overlap of the press fit and the give of the material as one rule", () => {
    // The widest kerf of the materials that Promptline knows.
    assert.equal(
      KERF_WIDEST,
      Math.max(...MATERIALS.map((material) => material.kerf ?? 0)),
    );
    assert.equal(FIT_PRESS, PIN_TOLERANCE + KERF_WIDEST);
    assert.ok(FIT_PRESS < FIT_STEP / 2);
  });

  it("lets a pin press as far into its hole as the kerf that their outlines make up for", () => {
    // A round hole of 3 mm on the square axle: its corners reach 0.55 mm into it.
    const small = disc("Small", circle(20, 20, 1.5), 13);
    assert.deepEqual(verdicts([small, AXLE]), { Small: [true, false] });
    // Both make up for a kerf of 0.4 mm: they overlap by as much in the drawing.
    assert.deepEqual(
      verdicts(
        [small, AXLE],
        drawing({ Small: { mechanism: 0.4 }, Axle: { box: 0.4 } }),
      ),
      { Small: [false, false] },
    );
    // Only one of them makes up for it: half the overlap.
    assert.deepEqual(
      verdicts([small, AXLE], drawing({ Small: {}, Axle: { mechanism: 0.4 } })),
      { Small: [true, false] },
    );
  });

  it("leaves a hole that turns on its pin by a hinge loose by design", () => {
    const round = disc("Round", circle(20, 20, 2.15), 3);
    assert.deepEqual(verdicts([round, AXLE]), { Round: [false, true] });
    // A hinge of the disc on the world, or on the axle, or of the axle on the disc.
    for (const joint of [
      hinge("Round", null),
      hinge("Round", "Axle"),
      hinge("Axle", "Round"),
    ]) {
      assert.deepEqual(
        verdicts([round, AXLE], drawing({ Round: {} }, { turn: joint })),
        { Round: [false, false] },
        JSON.stringify(joint),
      );
    }
    // A hinge on another part, a slide, or a disc glued on its axle: loose all the same.
    const slide: Joint = { ...hinge("Round", null), kind: "slide", max: 5 };
    for (const joint of [hinge("Round", "Lid"), slide]) {
      assert.deepEqual(
        verdicts([round, AXLE], drawing({ Round: {} }, { turn: joint })),
        { Round: [false, true] },
        JSON.stringify(joint),
      );
    }
    const glued = disc("Glued", circle(20, 20, 2.15), 3, "Axle");
    assert.deepEqual(
      verdicts([glued, AXLE], drawing({}, { turn: hinge("Glued", null) })),
      { Glued: [false, true] },
    );
  });

  it("lets an axle turn in both walls that hold it by its one hinge on either", () => {
    const lower = disc("Lower", circle(20, 20, 2.15), 3);
    const upper = disc("Upper", circle(20, 20, 2.15), 13);
    const design = [lower, upper, AXLE];
    const turning = (joints: Readonly<Record<string, Joint>>) =>
      verdicts(design, drawing({}, joints));
    assert.deepEqual(turning({ turn: hinge("Axle", "Lower") }), {
      Lower: [false, false],
      Upper: [false, false],
    });
    // Not where the hinge runs beside the hole of the other wall, or across it.
    for (const line of [
      { from: [40, 10, 0], to: [40, 10, 20] },
      { from: [10, 10, 10], to: [20, 10, 10] },
    ] as const) {
      assert.deepEqual(
        turning({ turn: { ...hinge("Axle", "Lower"), ...line } }),
        { Lower: [false, false], Upper: [false, true] },
        JSON.stringify(line),
      );
    }
    // Nor where the other wall moves on its own, or the axle turns on what isn't placed.
    const slide: Joint = { ...hinge("Upper", null), kind: "slide", max: 5 };
    assert.deepEqual(turning({ turn: hinge("Axle", "Lower"), slide }), {
      Lower: [false, false],
      Upper: [false, true],
    });
    assert.deepEqual(turning({ turn: hinge("Axle", "Elsewhere") }), {
      Lower: [false, true],
      Upper: [false, true],
    });
  });

  it("finds no thin web and no pin that doesn't fit in a box with its hinge, latch and lock, whatever their kerf", () => {
    for (const kerf of [0, 0.1, 0.2, 0.3]) {
      let document = createDocument({ width: 1200, height: 1200 });
      const add = (operations: readonly Operation[]) => {
        document = applyAll(document, operations).document;
      };
      add(
        boxEdit(
          document,
          {
            width: 100,
            depth: 70,
            height: 60,
            thickness: 3,
            kerf,
            lid: true,
            hinged: true,
          },
          { x: 10, y: 10, layer: "layer-1" },
        ).operations,
      );
      for (const [kind, x, y] of [
        ["pin-hinge", 10, 500],
        ["latch", 400, 500],
        ["number-lock", 10, 800],
      ] as const) {
        add(
          mechanismEdit(
            document,
            { ...MECHANISM_DEFAULTS[kind], thickness: 3, kerf },
            { x, y, layer: "layer-1" },
          ).operations,
        );
      }
      const done = assembleParts(document, solidParts(document), 3, {});
      assert.deepEqual([done.wrong, done.loose], [[], []], String(kerf));
      add([
        {
          type: "set-assembly",
          assembly: withAssembled(document.assembly, done, 3),
        },
      ]);
      assert.deepEqual(
        checkDocument(document)
          .filter((finding) =>
            ["thin-web", "pin-tight", "pin-loose"].includes(finding.kind),
          )
          .map((finding) => finding.kind),
        [],
        String(kerf),
      );
    }
  });
});
