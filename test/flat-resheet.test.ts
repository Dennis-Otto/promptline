import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { frameOf } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
import { type Kit, type KitOptions, kitOf } from "../src/shared/flat/kit.ts";
import { noteText } from "../src/shared/flat/notes.ts";
import { areaWithin } from "../src/shared/flat/plates.ts";
import { areaOf } from "../src/shared/flat/section.ts";
import { united } from "../src/shared/flat/union.ts";
import {
  block,
  board,
  hollowed,
  modelOf,
  type Named,
  put,
  SHELF,
  solidsOf,
} from "./flat-models.ts";

const NAMED = { name: "Thing", layer: "layer" };

/** The kit of solids, named as a file names them or not, as an STL doesn't. */
const kit = (
  solids: readonly Named[],
  options: Partial<KitOptions> = {},
  named = true,
) => kitOf(modelOf(solids, named), { ...NAMED, ...options });

/** The volume of all the parts of a kit, in mm³. */
const volumeOf = ({ parts }: Kit) =>
  parts.reduce((sum, { d, thickness }) => {
    const areas = outlinesOfData(d).loops.map((loop) =>
      Math.abs(areaWithin([loop])),
    );
    const holes = areas.reduce((all, area) => all + area, -Math.max(...areas));
    return sum + (Math.max(...areas) - holes) * thickness;
  }, 0);

const notesOf = ({ notes }: Kit) => notes.map((each) => noteText(each));
const sizes = ({ parts }: Kit) =>
  parts.map(
    ({ name, width, height }) =>
      `${name}: ${width.toFixed(1)} × ${height.toFixed(1)}`,
  );

/** A room of a tray by the middles of the boards round it: from where to where, and whether each side is a wall outside. */
interface Room {
  readonly x: readonly [Side, Side];
  readonly y: readonly [Side, Side];
}
interface Side {
  readonly at: number;
  readonly outer: boolean;
}

/** The free floor of a room between boards of a thickness: outer ones keep their outside, the others their middle. */
function floorOf(
  { x, y }: Room,
  thick: number,
): [number, number, number, number] {
  const span = ([from, to]: readonly [Side, Side]) => {
    const low = from.at + (from.outer ? thick : thick / 2);
    const high = to.at - (to.outer ? thick : thick / 2);
    return [low, high - low] as const;
  };
  const [[left, width], [front, depth]] = [span(x), span(y)];
  return [left, front, width, depth];
}

/** A tray in one piece from its rooms and its size outside, of boards of a thickness, and what it holds. */
function trayOf(
  rooms: readonly Room[],
  size: readonly [number, number, number],
  thick: number,
) {
  const floors = rooms.map((room) => floorOf(room, thick));
  const [width, depth, height] = size;
  return {
    solid: hollowed("Tray", size, thick, floors),
    volume:
      width * depth * height -
      (height - thick) * floors.reduce((sum, [, , w, d]) => sum + w * d, 0),
  };
}

const outer = (at: number): Side => ({ at, outer: true });
const inner = (at: number): Side => ({ at, outer: false });

describe("a model drawn for another sheet", () => {
  // 150 × 80 × 50 mm with a divider.
  const rooms: Room[] = [
    { x: [outer(0), inner(97.5)], y: [outer(0), outer(80)] },
    { x: [inner(97.5), outer(150)], y: [outer(0), outer(80)] },
  ];
  const size = [150, 80, 50] as const;
  const { solid } = trayOf(rooms, size, 5);

  it("stays as large, with joints made anew for its boards of the sheet", () => {
    const parts = solidsOf(kit([solid]));
    for (const [solids, named] of [
      [[solid], true],
      [parts, true],
      [parts, false],
      // Turned in space, no two points of a file without names lie on each other exactly.
      [parts.map((each) => put(each, [20, 35, 50])), false],
    ] as const) {
      for (const sheet of [3, 8, 2.5]) {
        const made = kit(solids, { sheet }, named);
        const { volume } = trayOf(rooms, size, sheet);
        assert.equal(made.parts.length, 6);
        assert.ok(
          Math.abs(volumeOf(made) - volume) < volume * 1e-3,
          `${volumeOf(made)} of ${volume} mm³ at ${sheet} mm`,
        );
        assert.ok(made.parts.every(({ thickness }) => thickness === sheet));
        assert.deepEqual(
          [made.boards, made.sheet, made.scale],
          [sheet, sheet, 1],
        );
        assert.deepEqual(notesOf(made), [
          `The model is drawn for boards of 5 mm. They are ${sheet} mm thick now, with fingers and slots made anew for it, and the model stays as large.`,
        ]);
      }
    }
  });

  it("holds exactly what a model of that sheet holds, with any dividers", () => {
    // Random numbers from a seed, the same each time.
    let state = 11_22;
    const between = (low: number, high: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return Math.round((low + (state / 2_147_483_647) * (high - low)) * 2) / 2;
    };
    for (let run = 0; run < 36; run += 1) {
      const thick = [3, 4, 5, 6][run % 4] as number;
      const sheet = thick * ([0.6, 1.5, 0.75][run % 3] as number);
      const whole = [between(80, 280), between(70, 220), between(35, 110)] as [
        number,
        number,
        number,
      ];
      const made: Room[] = [];
      // A room cut in two by a divider across it, a few times over.
      const cut = (room: Room, more: number) => {
        const [left, front, width, depth] = floorOf(room, thick);
        const long = Math.max(width, depth);
        if (more === 0 || long < 50 + thick) {
          made.push(room);
          return;
        }
        const off = between(22, long - 22 - thick) + thick / 2;
        const side = inner((width > depth ? left : front) + off);
        const { x, y } = room;
        for (const half of width > depth
          ? [
              { x: [x[0], side] as const, y },
              { x: [side, x[1]] as const, y },
            ]
          : [
              { x, y: [y[0], side] as const },
              { x, y: [side, y[1]] as const },
            ]) {
          cut(half, more - 1);
        }
      };
      cut(
        { x: [outer(0), outer(whole[0])], y: [outer(0), outer(whole[1])] },
        run % 4,
      );
      const tray = trayOf(made, whole, thick).solid;
      const { volume } = trayOf(made, whole, sheet);
      const parts = run % 2 === 1 ? solidsOf(kit([tray])) : [tray];
      const again = kit(
        run % 3 === 0 ? parts.map((each) => put(each, [20, 35, 50])) : parts,
        { sheet },
        run % 5 !== 0,
      );
      assert.equal(again.boards, sheet, `run ${run}`);
      assert.ok(
        Math.abs(volumeOf(again) - volume) < volume * 1e-3,
        `run ${run}: ${volumeOf(again)} of ${volume} mm³`,
      );
    }
  });

  it("keeps the outside of a house, whose roof leans and hangs over", () => {
    const house: Named[] = [
      ...[0, 97].map((y, at) =>
        put(
          board(
            ["Back", "Front"][at] as string,
            [
              [0, 0],
              [120, 0],
              [120, 80],
              [60, 140],
              [0, 80],
            ],
            3,
            [[60, 70, 12]],
          ),
          [90, 0, 0],
          [0, y + 3, 0],
        ),
      ),
      block("Left", [3, 100, 80]),
      block("Right", [3, 100, 80], [117, 0, 0]),
      ...[-1, 1].map((side) =>
        put(
          block(
            side < 0 ? "Roof left" : "Roof right",
            [100, 130, 3],
            [side < 0 ? -100 : 0, -15, 0],
          ),
          [0, side * 45, 0],
          [60, 0, 140],
        ),
      ),
    ];
    const drawn = kit(house);
    for (const sheet of [2, 5]) {
      const made = kit(house, { sheet });
      assert.equal(made.parts.length, 6);
      const [back, , left] = made.parts as [
        Kit["parts"][0],
        unknown,
        Kit["parts"][0],
      ];
      // The walls stay outside where they were; the front ends under the roof within a sheet.
      assert.ok(Math.abs(back.width - 120) < 1, sizes(made).join());
      assert.ok(Math.abs(back.height - 140) < 3, sizes(made).join());
      assert.ok(Math.abs(left.width - 100) < 0.1, sizes(made).join());
      assert.ok(made.parts.every(({ thickness }) => thickness === sheet));
      assert.deepEqual(made.size, drawn.size);
    }
  });

  it("keeps boards of another thickness, and glues those of several sheets", () => {
    // A base twice as thick below a frame of 3 mm.
    const made = kit(
      [
        block("Base", [100, 80, 10]),
        block("Front", [100, 3, 40], [0, 0, 10]),
        block("Back", [100, 3, 40], [0, 77, 10]),
        block("Left", [3, 74, 40], [0, 3, 10]),
      ],
      { sheet: 5 },
    );
    assert.deepEqual(
      made.bodies.map(({ name, kind, parts, thickness }) => [
        name,
        kind,
        parts,
        thickness,
      ]),
      [
        ["Base", "layers", 2, 5],
        ["Front", "board", 1, 5],
        ["Back", "board", 1, 5],
        ["Left", "board", 1, 5],
      ],
    );
    assert.deepEqual(notesOf(made), [
      "The model is drawn for boards of 3 mm. They are 5 mm thick now, with fingers and slots made anew for it, and the model stays as large.",
    ]);
  });

  it("ends one board at the other where no fingers are asked", () => {
    const made = kit([solid], { sheet: 3, fingers: false });
    const { volume } = trayOf(rooms, size, 3);
    assert.ok(Math.abs(volumeOf(made) - volume) < volume * 1e-3);
    assert.deepEqual(notesOf(made), [
      "The model is drawn for boards of 5 mm. They are 3 mm thick now, and the model stays as large.",
    ]);
  });

  it("stays as it is drawn where that is asked, or a board would be lost", () => {
    const kept = kit([solid], { sheet: 3, keep: true });
    assert.ok(
      kept.parts.every(({ thickness }) => Math.abs(thickness - 5) < 0.01),
    );
    assert.match(
      notesOf(kept).join(" "),
      /got fingers.*5 mm thick and the sheet 3 mm.*0.6 times as large/,
    );
    // Walls of 14 mm fill a tray of 30 mm, and leave its divider no room.
    const small = trayOf(
      [
        { x: [outer(0), inner(20)], y: [outer(0), outer(30)] },
        { x: [inner(20), outer(40)], y: [outer(0), outer(30)] },
      ],
      [40, 30, 30],
      3,
    ).solid;
    const lost = kit([small], { sheet: 15.5 });
    assert.ok(
      lost.parts.every(({ thickness }) => Math.abs(thickness - 3) < 0.01),
    );
    assert.match(notesOf(lost).join(" "), /3 mm thick and the sheet 15.5 mm/);
    // Two dividers a millimetre apart have no room to get thicker.
    const crowded = kit(
      [
        trayOf(
          [
            { x: [outer(0), inner(40)], y: [outer(0), outer(60)] },
            { x: [inner(40), inner(44)], y: [outer(0), outer(60)] },
            { x: [inner(44), outer(90)], y: [outer(0), outer(60)] },
          ],
          [90, 60, 30],
          3,
        ).solid,
      ],
      { sheet: 5 },
    );
    assert.equal(crowded.parts.length, 7);
    assert.ok(
      crowded.parts.every(({ thickness }) => Math.abs(thickness - 3) < 0.01),
    );
    assert.match(notesOf(crowded).join(" "), /3 mm thick and the sheet 5 mm/);
  });

  it("moves a board that lies on another with its face", () => {
    for (const sheet of [2, 5]) {
      const made = kit(
        [
          ...SHELF,
          // One on the back outside, one on it inside, and one of its own thickness on a side.
          block("Sign", [30, 3, 20], [20, 60, 10]),
          // A hair askew, so that its normal counts the other way.
          put(
            block("Plate", [20, 3, 20], [-10, 0, 0]),
            [0, 0, 0.07],
            [75, 60, 10],
          ),
          block("Rail", [40, 3, 8], [30, 54, 20]),
          block("Badge", [1.5, 20, 20], [100, 20, 10]),
        ],
        { sheet },
      );
      const spanOf = (name: string, axis: number) => {
        const { d, placement, thickness } = made.parts.find(
          (part) => part.name === name,
        ) as Kit["parts"][0];
        const frame = frameOf(placement);
        const values = (outlinesOfData(d).loops[0] as Point[]).flatMap(
          ([x, y]) =>
            [0, thickness].map((deep) =>
              Number(
                (
                  (frame.origin[axis] as number) +
                  (frame.x[axis] as number) * x +
                  (frame.down[axis] as number) * y -
                  (frame.normal[axis] as number) * deep
                ).toFixed(2),
              ),
            ),
        );
        return [Math.min(...values), Math.max(...values)];
      };
      assert.deepEqual(spanOf("Back", 1), [60 - sheet, 60]);
      assert.deepEqual(spanOf("Sign", 1), [60, 60 + sheet]);
      const [from, to] = spanOf("Plate", 1) as [number, number];
      assert.ok(
        Math.abs(from - 60) < 0.05 && Math.abs(to - 60 - sheet) < 0.05,
        `${from} to ${to} mm`,
      );
      assert.deepEqual(spanOf("Rail", 1), [60 - 2 * sheet, 60 - sheet]);
      assert.deepEqual(spanOf("Side 2", 0), [100 - sheet, 100]);
      assert.deepEqual(spanOf("Badge", 0), [100, 101.5]);
    }
  });
});

describe("areas made one", () => {
  const rect = (x: number, y: number, w: number, h: number): Point[] => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const hole = (loop: readonly Point[]) => loop.toReversed();
  const area = (loops: readonly (readonly Point[])[]) =>
    loops.reduce((sum, loop) => sum + areaOf(loop), 0);

  it("are as large as all of them together, with as few points as their outline has", () => {
    const comb: Point[] = [
      [0, 0],
      [30, 0],
      [30, 10],
      [20, 10],
      [20, 7],
      [10, 7],
      [10, 10],
      [0, 10],
    ];
    for (const [loops, wanted, corners] of [
      // Side by side, twice the same, over each other's corner, and apart.
      [[rect(0, 0, 10, 10), rect(10, 0, 10, 10)], 200, [4]],
      [[rect(0, 0, 10, 10), rect(0, 0, 10, 10)], 100, [4]],
      [[rect(0, 0, 10, 10), rect(5, 5, 10, 10)], 175, [8]],
      [[rect(0, 0, 10, 10), rect(20, 0, 10, 10)], 200, [4, 4]],
      // A slot filled by the end of another board, and one half filled.
      [
        [rect(0, 0, 30, 30), hole(rect(10, 10, 5, 3)), rect(10, 10, 5, 3)],
        900,
        [4],
      ],
      [
        [rect(0, 0, 30, 30), hole(rect(10, 10, 5, 3)), rect(10, 10, 5, 2)],
        895,
        [4, 4],
      ],
      // The room between two fingers, a hair apart as a file has it, and a board through another.
      [[comb, rect(10, 7, 10, 3)], 300, [4]],
      [[rect(0, 0, 10, 10), rect(10.0004, 0, 10, 10)], 200, [4]],
      [[rect(0, 0, 30, 5), rect(10, -10, 4, 40)], 290, [12]],
    ] as const) {
      for (const turn of [0, 0.7]) {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const made = united(
          loops.map((loop) =>
            loop.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos]),
          ),
        );
        assert.ok(
          Math.abs(area(made) - wanted) < 0.01,
          `${area(made)} of ${wanted} mm²`,
        );
        assert.deepEqual(
          made.map((loop) => loop.length),
          corners,
        );
      }
    }
  });
});
