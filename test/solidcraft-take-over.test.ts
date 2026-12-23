import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Assembly,
  type BackSide,
  frameOf,
  type Joint,
  type Placement,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import { History } from "../src/shared/document/history.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  MAX_PLATES,
  plateLeft,
  plateTop,
} from "../src/shared/document/model.ts";
import type { PartRead } from "../src/shared/solid/back.ts";
import { backPoint } from "../src/shared/solid/marks.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";
import {
  NEW_PART_ROOM,
  type NewPart,
  THICKNESS_TOLERANCE,
  takeOver,
} from "../src/shared/solid/take-over.ts";
import {
  assembledBox,
  BOX_PARTS,
  boxDocument,
  LID_JOINT,
} from "./solidcraft-fakes.ts";

/** A rectangle of a size from 0, 0, as SolidCraft's outline gives it. */
function square(width: number, height: number) {
  return [
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
  ] as [number, number][][];
}

/** The size of a rectangle, as the read back says it. */
function sized(width: number, height: number) {
  return {
    area: width * height,
    holes: 0,
    box: { x: 0, y: 0, width, height },
    pieces: 1,
  };
}

/** The lid as SolidCraft has it: 20 mm shorter, without its holes. */
const SHORTER: PartRead = {
  id: "lid",
  name: "Lid",
  change: "changed",
  deviation: 20,
  loops: square(100, 40),
};

/** A part that the user made in SolidCraft. */
function made(name: string, width: number, thickness = 3): NewPart {
  return {
    name,
    thickness,
    loops: square(width, 10),
    size: sized(width, 10),
  };
}

/** The document after the operations, each applied as one step of the history. */
function after(document: Document, operations: readonly unknown[]): Document {
  const history = new History(document);
  return history.commit({
    label: "Take over",
    author: { kind: "user" },
    operations: operations as never,
  });
}

describe("the changes from SolidCraft taken into the plates", () => {
  it("puts the new outline of a changed part in place of its old ones, on its layer where it was", () => {
    const box = boxDocument();
    const taken = takeOver(box, [SHORTER], [], 3, "SolidCraft");
    assert.equal(taken.plate, null);
    assert.deepEqual(taken.kept, []);
    assert.deepEqual(taken.added, []);
    assert.deepEqual(taken.replaced, [
      { id: "lid", name: "Lid", now: "path-1" },
    ]);
    // The rectangle of the lid and the circles of its holes go; one path comes.
    assert.deepEqual(
      taken.operations.map((operation) => operation.type),
      ["remove-object", "remove-object", "remove-object", "add-object"],
    );
    const document = after(box, taken.operations);
    assert.deepEqual(document.layers[0]?.objects, [
      "bottom",
      "path-1",
      "front",
    ]);
    assert.deepEqual(document.objects["path-1"], {
      id: "path-1",
      name: "Lid",
      kind: "path",
      d: "M 120 10 L 220 10 L 220 50 L 120 50 Z",
      transform: [1, 0, 0, 1, 0, 0],
      style: DEFAULT_STYLE,
      process: null,
    });
    // Without an assembly, nothing else.
    assert.equal(document.assembly, undefined);
  });

  it("keeps the group, the lock and the tabs of the old outline", () => {
    const box = boxDocument();
    const lid = box.objects.lid as DrawObject;
    const held = {
      ...box,
      groups: { "group-1": { id: "group-1", name: "Box" } },
      objects: {
        ...box.objects,
        lid: {
          ...lid,
          group: "group-1",
          locked: true,
          tabs: { count: 2, width: 0.5 },
        } as DrawObject,
      },
    };
    const taken = takeOver(held, [SHORTER], [], 3, "SolidCraft");
    const now = after(held, taken.operations).objects["path-1"] as DrawObject;
    assert.equal(now.group, "group-1");
    assert.equal(now.locked, true);
    assert.deepEqual(now.tabs, { count: 2, width: 0.5 });
  });

  it("keeps a part where it was that grew to its left and its top, its back too", () => {
    const box = assembledBox(LID_JOINT);
    for (const [flip, turn] of [
      ["sideways", 0],
      ["upside-down", 30],
    ] as const) {
      const placed = {
        ...box,
        assembly: {
          ...(box.assembly as Assembly),
          parts: {
            ...(box.assembly as Assembly).parts,
            lid: {
              at: [5, 6, 7],
              facing: "front",
              turn,
              back: { plate: 1, at: [30, 40], flip },
            } as Placement,
          },
        },
      };
      const lid = solidParts(placed).find(
        (part) => part.id === "lid",
      ) as SolidPart;
      const { width, height } = lid.box;
      // 10 mm longer to the left, 4 mm to the top and 3 mm to the right.
      const taken = takeOver(
        placed,
        [
          {
            ...SHORTER,
            loops: [
              [
                [-10, -4],
                [width + 3, -4],
                [width + 3, height],
                [-10, height],
              ],
            ],
          },
        ],
        [],
        3,
        "SolidCraft",
      );
      const document = after(placed, taken.operations);
      const now = solidParts(document).find(
        (part) => part.id === "path-1",
      ) as SolidPart;
      const [was, is] = [
        placed.assembly.parts.lid,
        document.assembly?.parts["path-1"],
      ] as [Placement, Placement];
      // A point of the lid lies where it lay, in the world and on the plate of its back.
      const point: [number, number] = [20, 15];
      const moved: [number, number] = [point[0] + 10, point[1] + 4];
      const near = (one: readonly number[], other: readonly number[]) =>
        one.every(
          (value, at) => Math.abs(value - (other[at] as number)) < 1e-9,
        );
      assert.ok(
        near(worldPoint(frameOf(was), point), worldPoint(frameOf(is), moved)),
        flip,
      );
      const onBack = (
        part: SolidPart,
        { back }: Placement,
        at: [number, number],
      ) => {
        const side = back as BackSide;
        const [x, y] = backPoint(part, side.flip, at);
        return [side.at[0] + x, side.at[1] + y];
      };
      assert.ok(near(onBack(lid, was, point), onBack(now, is, moved)), flip);
      assert.equal(now.box.width, width + 13);
    }
  });

  it("lets the placements and the joints follow the new ids of their parts", () => {
    const box = assembledBox({
      ...LID_JOINT,
      Flap: { ...(LID_JOINT.Lid as Joint), part: "front", base: "lid" },
      Rest: { ...(LID_JOINT.Lid as Joint), base: "bottom" },
    });
    const taken = takeOver(box, [SHORTER], [], 3, "SolidCraft");
    const set = taken.operations.at(-1);
    assert.equal(set?.type, "set-assembly");
    const document = after(box, taken.operations);
    assert.deepEqual(Object.keys(document.assembly?.parts ?? {}), [
      "bottom",
      "front",
      "path-1",
    ]);
    const joints = document.assembly?.joints ?? {};
    assert.deepEqual(
      Object.entries(joints).map(([name, joint]) => [
        name,
        joint.part,
        joint.base,
      ]),
      [
        ["Lid", "path-1", null],
        ["Flap", "front", "path-1"],
        ["Rest", "path-1", "bottom"],
      ],
    );
    // An assembly without joints stays without them.
    const placed = assembledBox(null);
    const plain = after(
      placed,
      takeOver(placed, [SHORTER], [], 3, "SolidCraft").operations,
    );
    assert.equal("joints" in (plain.assembly ?? {}), false);
    assert.equal("left" in (plain.assembly ?? {}), false);
    assert.ok(plain.assembly?.parts["path-1"]);
    // A part left out stays left out under its new id.
    const { lid: _lid, ...others } = placed.assembly?.parts ?? {};
    const spare = {
      ...placed,
      assembly: { parts: others, left: { lid: "Ersatzteil", front: "Probe" } },
    };
    const kept = after(
      spare,
      takeOver(spare, [SHORTER], [], 3, "SolidCraft").operations,
    );
    assert.deepEqual(kept.assembly?.left, {
      "path-1": "Ersatzteil",
      front: "Probe",
    });
    // A part glued on it stays glued on it under its new id.
    const glued = {
      ...placed,
      assembly: {
        parts: {
          ...placed.assembly?.parts,
          front: { ...BOX_PARTS.front, on: "lid" },
        } as Assembly["parts"],
      },
    };
    const held = after(
      glued,
      takeOver(glued, [SHORTER], [], 3, "SolidCraft").operations,
    );
    assert.equal(held.assembly?.parts.front?.on, "path-1");
    assert.equal("on" in (held.assembly?.parts["path-1"] ?? {}), false);
  });

  it("leaves alone a part as it was, one without an outline, one that is gone or that it doesn't know, and one whose path holds another part", () => {
    const box = boxDocument();
    const pair: Document = {
      ...box,
      layers: box.layers.map((layer) =>
        layer.id === "cut"
          ? { ...layer, objects: [...layer.objects, "pair"] }
          : layer,
      ),
      objects: {
        ...box.objects,
        pair: {
          id: "pair",
          kind: "path",
          name: "Pair",
          d: "M 120 150 L 140 150 L 140 170 L 120 170 Z M 150 150 L 170 150 L 170 170 L 150 170 Z",
          transform: [1, 0, 0, 1, 0, 0],
          style: DEFAULT_STYLE,
          process: null,
        },
      },
    };
    const taken = takeOver(
      pair,
      [
        { id: "bottom", name: "Bottom", change: "same", deviation: 0 },
        { id: "front", name: "Front", change: "changed", deviation: 3 },
        { ...SHORTER, id: "door", name: "Door" },
        { id: "lid", name: "Lid", change: "gone" },
        { ...SHORTER, id: "pair:0", name: "Pair 1" },
      ],
      [],
      3,
      "SolidCraft",
    );
    assert.deepEqual(taken, {
      operations: [],
      replaced: [],
      added: [],
      kept: [{ name: "Pair 1", why: "shared" }],
      plate: null,
    });
  });

  it("lays the new parts as thick as the material on a new plate, named, side by side", () => {
    const box = boxDocument();
    const taken = takeOver(
      box,
      [],
      [
        made("Shelf", 40),
        made("Thick", 20, 3 + THICKNESS_TOLERANCE * 2),
        made("Peg", 20, 3 + THICKNESS_TOLERANCE / 2),
      ],
      3,
      "SolidCraft",
    );
    assert.equal(taken.plate, 1);
    assert.deepEqual(taken.kept, [{ name: "Thick", why: "thickness" }]);
    assert.deepEqual(taken.added, [
      { name: "Shelf", id: "path-1" },
      { name: "Peg", id: "path-2" },
    ]);
    const document = after(box, taken.operations);
    assert.equal(document.plates, 2);
    assert.deepEqual(document.plateNames, ["", "SolidCraft"]);
    // On the layer that cuts the parts there, at the new plate's left edge with room.
    // The second plate begins 300 + 30 mm across, the space a tenth of its width.
    const left = 300 + 30 + NEW_PART_ROOM;
    assert.deepEqual(document.layers[0]?.objects.slice(-2), [
      "path-1",
      "path-2",
    ]);
    assert.equal(
      (document.objects["path-1"] as { d: string }).d,
      `M ${left} 10 L ${left + 40} 10 L ${left + 40} 20 L ${left} 20 Z`,
    );
    const next = left + 40 + NEW_PART_ROOM;
    assert.equal(
      (document.objects["path-2"] as { d: string }).d,
      `M ${next} 10 L ${next + 20} 10 L ${next + 20} 20 L ${next} 20 Z`,
    );
    assert.deepEqual(document.objects["path-2"]?.style, {
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.1,
    });
    // As large as it is, and only what is as thick as the material within a tenth of a mm.
    for (const id of ["path-1", "path-2"]) {
      assert.deepEqual(document.objects[id]?.transform, [1, 0, 0, 1, 0, 0]);
    }
    assert.equal(THICKNESS_TOLERANCE, 0.1);
  });

  it("lays the new parts on the layer of the others, also where the first of those changed, never on a hidden one that cuts", () => {
    const box = boxDocument();
    const document: Document = {
      ...box,
      layers: [
        {
          id: "old",
          name: "Old",
          visible: false,
          locked: false,
          process: "cut",
          objects: [],
        },
        ...box.layers,
      ],
    };
    const bottom: PartRead = { ...SHORTER, id: "bottom", name: "Bottom" };
    for (const reads of [[], [bottom]]) {
      const taken = takeOver(document, reads, [made("Shelf", 40)], 3, "SC");
      const { layers } = after(document, taken.operations);
      const id = taken.added[0]?.id as string;
      assert.equal(
        layers.find((layer) => layer.objects.includes(id))?.name,
        "Cut",
      );
    }
  });

  it("lays new parts that don't fit side by side in rows, none on the plate beside theirs", () => {
    const box = boxDocument();
    const { width } = box.artboard;
    const long = Math.floor(width / 2) - NEW_PART_ROOM;
    const parts = [
      { ...made("One", long), size: sized(long, 30), loops: square(long, 30) },
      made("Two", long - NEW_PART_ROOM),
      made("Three", long),
      // One wider than the plate takes a row of its own all the same.
      made("Four", width + 50),
      made("Five", 20),
    ];
    const taken = takeOver(box, [], parts, 3, "SolidCraft");
    const document = after(box, taken.operations);
    const left = plateLeft(document, taken.plate as number);
    const top = plateTop(document, taken.plate as number);
    const places = taken.added.map(({ id }) => {
      const { d } = document.objects[id] as { d: string } & DrawObject;
      const [, x, y] = /^M (\S+) (\S+)/.exec(d) as RegExpExecArray;
      return [Number(x) - left, Number(y) - top];
    });
    const room = NEW_PART_ROOM;
    assert.deepEqual(places, [
      [room, room],
      [room + long + room, room],
      [room, 2 * room + 30],
      [room, 3 * room + 40],
      [room, 4 * room + 50],
    ]);
  });

  it("keeps a plate's name as it is where it would take the name it has", () => {
    const box = boxDocument();
    const taken = takeOver(box, [], [made("Shelf", 40)], 3, "");
    assert.deepEqual(
      taken.operations.map((operation) => operation.type),
      ["set-plates", "add-object"],
    );
  });

  it("keeps the new parts out where no plate can be added or no layer cuts", () => {
    const full = { ...boxDocument(), plates: MAX_PLATES };
    assert.deepEqual(
      takeOver(full, [], [made("Shelf", 40), made("Thick", 20, 6)], 3, "SC"),
      {
        operations: [],
        replaced: [],
        added: [],
        kept: [
          { name: "Thick", why: "thickness" },
          { name: "Shelf", why: "plates" },
        ],
        plate: null,
      },
    );
    const box = boxDocument();
    const uncut: Document = {
      ...box,
      layers: box.layers.map((layer) => ({ ...layer, process: "score" })),
    };
    assert.deepEqual(takeOver(uncut, [], [made("Shelf", 40)], 3, "SC").kept, [
      { name: "Shelf", why: "layer" },
    ]);
  });

  it("lays new parts on an empty layer that cuts where no part is there yet", () => {
    const box = boxDocument();
    const empty: Document = {
      ...box,
      layers: [
        ...box.layers.map((layer) => ({
          ...layer,
          process: "score" as const,
        })),
        {
          id: "cuts",
          name: "Cuts",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
      ],
    };
    const taken = takeOver(empty, [], [made("Shelf", 40)], 3, "SC");
    const document = after(empty, taken.operations);
    assert.deepEqual(document.layers.at(-1)?.objects, ["path-1"]);
  });
});
