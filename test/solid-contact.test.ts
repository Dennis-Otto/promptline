/**
 * Tests of which parts of a model touch by their material, where their boxes meet
 * also round a hole, in a bay or beside a part at a slant.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { frameOf } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { contactOf } from "../src/shared/solid/contact.ts";
import type { ModelPart, SolidModel } from "../src/shared/solid/model.ts";

const square = (
  x: number,
  y: number,
  width: number,
  height: number,
): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

/** A plate that lies flat, its face up at a height, its corner at a place. */
function plate(
  id: string,
  at: readonly [number, number, number],
  outline: readonly Point[],
  holes: readonly (readonly Point[])[] = [],
): ModelPart {
  return {
    id,
    name: id,
    width: Math.max(...outline.map((point) => point[0])),
    height: Math.max(...outline.map((point) => point[1])),
    outline,
    holes,
    frame: { origin: at, x: [1, 0, 0], down: [0, -1, 0], normal: [0, 0, 1] },
  } as unknown as ModelPart;
}

const model = (...parts: ModelPart[]): SolidModel =>
  ({ thickness: 3, parts }) as unknown as SolidModel;

describe("the parts of a model that touch", () => {
  it("are those whose edges or faces meet, with the play of a kit, not those whose boxes do", () => {
    const { floor, near, touches } = contactOf(
      model(
        // A ring on the floor with a hole of 20 mm.
        plate("ring", [0, 40, 3], square(0, 0, 40, 40), [
          square(10, 10, 20, 20),
        ]),
        // In the hole: a disc with 0.2 mm of play at a side, and one in the middle of it.
        plate("tight", [10.2, 30, 3], square(0, 0, 8, 8)),
        plate("free", [22, 22, 3], square(0, 0, 4, 4)),
        // On the ring, on nothing over the hole, and far away.
        plate("on", [2, 38, 6], square(0, 0, 6, 6)),
        plate("over", [16, 24, 6], square(0, 0, 6, 6)),
        plate("far", [90, 90, 40], square(0, 0, 5, 5)),
      ),
    );
    assert.equal(touches("ring", "tight"), true);
    assert.equal(touches("tight", "ring"), true);
    assert.equal(touches("ring", "on"), true);
    for (const id of ["free", "over"]) {
      assert.equal(near("ring", id), true, id);
      assert.equal(touches("ring", id), false, id);
    }
    assert.equal(near("ring", "far"), false);
    assert.equal(touches("ring", "far"), false);
    assert.deepEqual(
      [floor("ring"), floor("on"), floor("far")],
      [true, false, false],
    );
  });

  it("are found from the smaller part too, and past a point of an outline given twice", () => {
    // The small plate lies in the middle of the large one, far from every edge of it.
    const doubled = square(0, 0, 4, 4).flatMap((point) => [point, point]);
    const { touches } = contactOf(
      model(
        plate("large", [0, 60, 3], square(0, 0, 60, 60)),
        plate("small", [28, 32, 6], doubled),
      ),
    );
    assert.equal(touches("large", "small"), true);
    // Asked the other way round first, the points of the small one tell it as well.
    const again = contactOf(
      model(
        plate("large", [0, 60, 3], square(0, 0, 60, 60)),
        plate("small", [28, 32, 6], doubled),
      ),
    );
    assert.equal(again.touches("small", "large"), true);
  });

  it("touch with 0.3 mm of play, and not with 0.4, on each side of a hole", () => {
    // A hole of 20 × 20 mm in a ring of 40 × 40, and a disc of 8 × 8 mm in it, whose box
    // lies in that of the ring wherever it is.
    for (const [side, x, y] of [
      ["left", 0, -6],
      ["right", 12, -6],
      ["top", 6, 0],
      ["bottom", 6, -12],
    ] as const) {
      for (const [play, touching] of [
        [0.3, true],
        [0.4, false],
      ] as const) {
        const [right, down] = [
          { left: play, right: -play, top: 0, bottom: 0 }[side],
          { left: 0, right: 0, top: -play, bottom: play }[side],
        ];
        const { near, touches } = contactOf(
          model(
            plate("ring", [0, 40, 3], square(0, 0, 40, 40), [
              square(10, 10, 20, 20),
            ]),
            plate(
              "disc",
              [10 + x + right, 30 + y + down, 3],
              square(0, 0, 8, 8),
            ),
          ),
        );
        assert.equal(near("ring", "disc"), true);
        assert.equal(touches("ring", "disc"), touching, `${side} ${play}`);
      }
    }
  });

  it("are those that lie on each other within 0.35 mm, and on the floor as near", () => {
    for (const [gap, touching] of [
      [0, true],
      [0.3, true],
      [0.4, false],
    ] as const) {
      const { floor, near, touches } = contactOf(
        model(
          plate("low", [0, 20, 3 + gap], square(0, 0, 20, 20)),
          plate("high", [5, 15, 6 + gap + gap], square(0, 0, 10, 10)),
        ),
      );
      assert.equal(floor("low"), touching, `${gap}`);
      assert.equal(near("low", "high"), touching, `${gap}`);
      assert.equal(touches("low", "high"), touching, `${gap}`);
      // Side by side along one way of the world alone, as far apart as they lay above.
      for (const [x, y] of [
        [20 + gap, 20],
        [0, 40 + gap],
      ] as const) {
        const row = contactOf(
          model(
            plate("one", [0, 20, 3], square(0, 0, 20, 20)),
            plate("next", [x, y, 3], square(0, 0, 20, 20)),
          ),
        );
        assert.equal(row.near("one", "next"), touching, `${x}, ${y}`);
        assert.equal(row.touches("one", "next"), touching, `${x}, ${y}`);
      }
    }
  });

  it("take a part in the bay of another as beside it, until it lies against an arm", () => {
    // An L of two arms, 40 mm long and 10 wide, and a block of 10 × 10 mm in its corner.
    const corner: Point[] = [
      [0, 0],
      [40, 0],
      [40, 10],
      [10, 10],
      [10, 40],
      [0, 40],
    ];
    const block = (x: number, y: number) =>
      contactOf(
        model(
          plate("corner", [0, 40, 3], corner),
          plate("block", [10 + x, 30 - y, 3], square(0, 0, 10, 10)),
        ),
      );
    const beside = block(1, 1);
    assert.equal(beside.near("corner", "block"), true);
    assert.equal(beside.touches("corner", "block"), false);
    assert.equal(block(0.2, 1).touches("corner", "block"), true);
    assert.equal(block(1, 0.2).touches("corner", "block"), true);
  });

  it("take what lies in the air before a windscreen at a slant as beside it", () => {
    // A pane of 40 × 40 mm that leans back by 45°, its lower edge at the front on the
    // floor: before it, a point as high above the floor as far back lies on its face.
    const pane: ModelPart = {
      ...plate("pane", [0, 0, 0], square(0, 0, 40, 40)),
      frame: frameOf({
        at: [0, 40 * Math.SQRT1_2, 40 * Math.SQRT1_2],
        facing: "front",
        turn: 0,
        tilt: { axis: [1, 0, 0], degrees: -45 },
      }),
    };
    // A plate of 4 × 4 mm that lies flat, its lower edge at the back so far from the pane.
    const before = (away: number) =>
      contactOf(
        model(
          pane,
          plate("card", [18, 6, 6 + away * Math.SQRT2 + 3], square(0, 0, 4, 4)),
        ),
      );
    for (const away of [8, 1.5]) {
      assert.equal(before(away).near("pane", "card"), true, `${away}`);
      assert.equal(before(away).touches("pane", "card"), false, `${away}`);
    }
    assert.equal(before(0.2).touches("pane", "card"), true);
  });
});
