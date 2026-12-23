import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readBack } from "../src/main/solidcraft/back.ts";
import type { Document } from "../src/shared/document/model.ts";
import { READ_SKETCH } from "../src/shared/solid/back.ts";
import {
  type Answer,
  assembledBox,
  boxDocument,
  fakeLink,
} from "./solidcraft-fakes.ts";

/** The SVG of a sketch as SolidCraft exports it: a rectangle of a size, its box at some corner. */
function rectSvg(width: number, height: number, at = 500): string {
  return `<svg xmlns="http://www.w3.org/2000/svg"><path d="M ${at} ${at} L ${at + width} ${at} L ${at + width} ${at + height} L ${at} ${at + height} Z"/></svg>`;
}

/** A flat face of a body, as model.faces lists it. */
function plane(
  normal: [number, number, number],
  point: [number, number, number],
  area: number,
) {
  return { surface_type: "plane", plane_normal: normal, point, area };
}

/**
 * SolidCraft with some bodies, the faces of each, and the SVG of the sketch that reads a
 * face of each, as a dry run of its batch gives it; a body without an SVG gives none.
 */
function solid(
  bodies: readonly {
    name: string;
    bbox: { min: number[]; max: number[] };
    volume_mm3?: number;
    faces?: unknown[] | null;
    svg?: string | null;
  }[],
  more: Readonly<Record<string, Answer>> = {},
) {
  return fakeLink({
    "inspect.measure": () => ({
      bodies: bodies.map(({ faces: _faces, svg: _svg, ...body }) => body),
    }),
    "model.faces": (args) => {
      const faces = bodies.find((body) => body.name === args.body)?.faces;
      return faces === null ? null : { faces };
    },
    batch: (args) => {
      const [, project] = args.commands as {
        params: { refs: { body: string }[] };
      }[];
      const body = bodies.find(
        (each) => each.name === project?.params.refs[0]?.body,
      );
      return body?.svg === null
        ? null
        : { results: [{}, {}, body?.svg ? { svg: body.svg } : {}] };
    },
    ...more,
  });
}

describe("the design read back from SolidCraft", () => {
  it("finds each placed part as on its plate, changed or gone, from its laser side, in dry runs", async () => {
    const fake = solid([
      {
        name: "Bottom",
        bbox: { min: [0, 0, 0], max: [100, 60, 3] },
        // The underside and an edge, then the laser side, which faces up as placed.
        faces: [
          plane([0, 0, -1], [50, 30, 0], 6000),
          { surface_type: "cylinder", area: 9000 },
          plane([0, 0, 1], [50, 30, 3], 6000),
        ],
        svg: rectSvg(100, 60),
      },
      {
        // The lid, 20 mm shorter in SolidCraft, without its holes.
        name: "Lid",
        bbox: { min: [0, 20, 43], max: [100, 60, 46] },
        faces: [plane([0, 0, 1], [50, 40, 46], 4000)],
        svg: rectSvg(100, 40),
      },
    ]);
    const read = await readBack(fake.link, assembledBox(), 3);
    assert.equal(read.thickness, 3);
    assert.deepEqual(read.added, []);
    const [bottom, lid, front] = read.parts;
    assert.deepEqual(
      [bottom?.change, bottom?.deviation, bottom?.after?.area],
      ["same", 0, 6000],
    );
    assert.equal(bottom?.loops, undefined);
    assert.equal(lid?.change, "changed");
    assert.deepEqual(lid?.after?.box, { x: 0, y: 0, width: 100, height: 40 });
    assert.equal(lid?.before?.holes, 2);
    assert.equal(lid?.after?.holes, 0);
    assert.ok((lid?.deviation ?? 0) > 0.2);
    assert.equal(lid?.loops?.length, 1);
    assert.deepEqual(front, { id: "front", name: "Front", change: "gone" });
    // Each face read in a dry run: a sketch on the laser side, the face projected, its SVG.
    const batches = fake.asked.filter((each) => each.tool === "batch");
    assert.equal(batches.length, 2);
    const [first] = batches;
    assert.ok(first);
    const commands = first.args.commands as {
      command: string;
      params: unknown;
    }[];
    assert.deepEqual(
      {
        ...first.args,
        commands: commands.map((each) => each.command),
      },
      {
        commands: ["sketch.create", "sketch.project", "sketch.export_svg"],
        dry_run: true,
        verbose: false,
      },
    );
    assert.deepEqual(commands[1]?.params, {
      refs: [{ face: [50, 30, 3], body: "Bottom" }],
    });
    assert.deepEqual(commands[2]?.params, { sketch: READ_SKETCH });
    assert.deepEqual(
      fake.asked
        .filter((each) => each.tool === "model.faces")
        .map((each) => each.args),
      [{ body: "Bottom" }, { body: "Lid" }],
    );
  });

  it("leaves a part unread where SolidCraft gives no face or no outline of it", async () => {
    const fake = solid([
      // No faces at all.
      {
        name: "Bottom",
        bbox: { min: [0, 0, 0], max: [100, 60, 3] },
        faces: null,
      },
      // No face that faces as the laser side does.
      {
        name: "Lid",
        bbox: { min: [0, 0, 43], max: [100, 60, 46] },
        faces: [plane([0, 0, -1], [50, 30, 43], 6000)],
      },
      // A face, but the dry run gives no SVG.
      {
        name: "Front",
        bbox: { min: [0, 0, 3], max: [100, 3, 43] },
        faces: [plane([0, -1, 0], [50, 0, 23], 4000)],
        svg: null,
      },
    ]);
    const read = await readBack(fake.link, assembledBox(), 3);
    assert.deepEqual(
      read.parts.map((part) => part.change),
      ["unread", "unread", "unread"],
    );
  });

  it("finds the parts that the user made in SolidCraft, from their largest flat face", async () => {
    const fake = solid([
      { name: "Bottom", bbox: { min: [10, -70, 0], max: [110, -10, 3] } },
      {
        // A peg of 20 × 10 mm, 6 mm thick, lying flat.
        name: "Peg",
        bbox: { min: [200, 0, 0], max: [220, 10, 6] },
        faces: [
          plane([1, 0, 0], [220, 5, 3], 60),
          { surface_type: "plane", area: 500 },
          {
            surface_type: "plane",
            plane_normal: [0, 0, 1],
            point: [210, 5, 6],
          },
          plane([0, 0, 1], [210, 5, 6], 200),
        ],
        svg: rectSvg(20, 10, 7),
      },
      // A body without a flat face, and one whose face gives no outline.
      {
        name: "Ball",
        bbox: { min: [0, 0, 0], max: [10, 10, 10] },
        faces: [{ surface_type: "sphere", area: 314 }],
      },
      {
        name: "Ghost",
        bbox: { min: [0, 0, 0], max: [10, 10, 10] },
        faces: [plane([0, 0, 1], [5, 5, 10], 100)],
      },
    ]);
    const read = await readBack(fake.link, boxDocument(), 3);
    assert.deepEqual(
      read.parts.map((part) => [part.name, part.change]),
      [
        ["Bottom", "unread"],
        ["Lid", "gone"],
        ["Front", "gone"],
      ],
    );
    assert.deepEqual(read.added, [
      {
        name: "Peg",
        thickness: 6,
        loops: [
          [
            [0, 0],
            [20, 0],
            [20, 10],
            [0, 10],
          ],
        ],
        size: {
          area: 200,
          holes: 0,
          box: { x: 0, y: 0, width: 20, height: 10 },
          pieces: 1,
        },
      },
    ]);
  });

  it("finds how thick a part of the user's is as it stands, facing any way or at a slant", async () => {
    const slope = Math.SQRT1_2;
    const fake = solid([
      {
        // A wall of 40 × 60 mm that stands across y, and one across x.
        name: "Wall",
        bbox: { min: [0, 10, 0], max: [40, 13, 60] },
        // Less than its box, as of a pocket in it: it is as thick as before.
        volume_mm3: 6000,
        faces: [plane([0, -1, 0], [20, 10, 30], 2400)],
        svg: rectSvg(40, 60),
      },
      {
        name: "Side",
        bbox: { min: [50, 0, 0], max: [56, 40, 60] },
        faces: [plane([1, 0, 0], [56, 20, 30], 2400)],
        svg: rectSvg(40, 60),
      },
      {
        // A brace of 40 × 60 mm and 3 mm thick that leans at 45 degrees, whose box is
        // far thicker than it across its face.
        name: "Brace",
        bbox: { min: [0, 0, 0], max: [40, 63 * slope, 63 * slope] },
        volume_mm3: 7200,
        faces: [plane([0, -slope, slope], [20, 21, 23], 2400)],
        svg: rectSvg(40, 60),
      },
    ]);
    const read = await readBack(fake.link, boxDocument(), 3);
    assert.deepEqual(
      read.added.map((each) => [each.name, each.thickness, each.size.box]),
      [
        ["Wall", 3, { x: 0, y: 0, width: 40, height: 60 }],
        ["Side", 6, { x: 0, y: 0, width: 40, height: 60 }],
        ["Brace", 3, { x: 0, y: 0, width: 40, height: 60 }],
      ],
    );
  });

  it("reads a SolidCraft without bodies, and refuses a design that cuts nothing out", async () => {
    const empty = fakeLink();
    const read = await readBack(empty.link, boxDocument(), 3);
    assert.deepEqual(
      read.parts.map((part) => part.change),
      ["gone", "gone", "gone"],
    );
    assert.deepEqual(empty.names(), ["inspect.measure"]);
    const uncut: Document = {
      ...boxDocument(),
      layers: boxDocument().layers.map((layer) => ({
        ...layer,
        process: "score",
      })),
    };
    await assert.rejects(readBack(fakeLink().link, uncut, 3), {
      name: "DocumentError",
      message: /nothing to read back/,
    });
  });
});
