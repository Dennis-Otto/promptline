import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LISTED_PARTS } from "../src/main/mcp/assembly-tools.ts";
import { REFUSED } from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import type { ReadBack } from "../src/main/solidcraft/back.ts";
import type {
  BuildResult,
  SolidcraftWork,
  ViewAsk,
} from "../src/main/solidcraft/build.ts";
import type { CapturedView } from "../src/main/solidcraft/views.ts";
import type { Placement } from "../src/shared/document/assembly.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { type BuildProblem, problemText } from "../src/shared/solid/check.ts";
import {
  assembledBox,
  BOX_PARTS,
  boxDocument,
  LID_JOINT,
  rect,
} from "./solidcraft-fakes.ts";

/** What a build of the box gave: Lid refused, a problem of the check, a picture or none. */
function built(
  picture: Uint8Array | null,
  problems: readonly BuildProblem[] = [{ kind: "body-missing", part: "Lid" }],
): BuildResult {
  return {
    parts: 2,
    rebuilt: 1,
    kept: 1,
    incremental: true,
    thickness: 3,
    assembled: true,
    file: "/projects/Box.sc",
    spared: null,
    refused: [{ part: "Lid", why: "The sketch doesn't close." }],
    problems,
    picture,
    views: [],
    joints: ["Lid"],
  };
}

/** A view of the model, as SolidCraft's window gave it. */
const VIEW: CapturedView = {
  kind: "animation",
  bytes: new Uint8Array([0x47, 0x49, 0x46]),
  still: new Uint8Array([0xff, 0xd8]),
  frames: 24,
};

/**
 * The tools with a workspace of a document, and SolidCraft as the window gives it, which
 * builds, shows and reads back as it is told and notes what it was asked.
 */
function workspace(
  document: Document = boxDocument(),
  solid: {
    picture?: Uint8Array | null;
    rebuilt?: boolean;
    read?: ReadBack;
    /** The problems of each new build, and the still of each view, in turn. */
    problems?: (readonly BuildProblem[])[];
    stills?: string[];
  } | null = {},
  more: Partial<Workspace> = {},
) {
  const asked: unknown[][] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...(solid
      ? {
          solidcraft: {
            build: async (shown: Document) => {
              asked.push(["build", shown]);
              return built(solid.picture ?? null, solid.problems?.shift());
            },
            view: async (shown: Document, ask: ViewAsk, title: string) => {
              asked.push(["view", shown, ask, title]);
              return {
                view: VIEW,
                built: solid.rebuilt
                  ? built(null, solid.problems?.shift())
                  : null,
                file: "/tmp/view/view.gif",
                still: solid.stills?.shift() ?? "/tmp/view/still.jpg",
              };
            },
            readBack: async (shown: Document) => {
              asked.push(["readBack", shown]);
              return solid.read as ReadBack;
            },
          },
        }
      : {}),
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Promise<Record<string, unknown>>;
  };
  return { space, call, asked };
}

/** The box with a shelf on a second plate, named, whose first plate's name says its face. */
function twoPlates(): Document {
  const box = boxDocument();
  const shelf: DrawObject = {
    ...(box.objects.bottom as DrawObject),
    id: "shelf",
    name: "Shelf",
    transform: [1, 0, 0, 1, 340, 20],
  } as DrawObject;
  return {
    ...box,
    plates: 2,
    plateNames: ["Box outside"],
    layers: box.layers.map((layer) =>
      layer.id === "cut"
        ? { ...layer, objects: [...layer.objects, "shelf"] }
        : layer,
    ),
    objects: { ...box.objects, shelf },
  };
}

describe("the parts to build in 3D, from the chat", () => {
  it("lists the parts plate by plate, the holes of each, and where each placed part lies", async () => {
    const { call } = workspace({
      ...twoPlates(),
      assembly: { parts: { lid: BOX_PARTS.lid as never } },
    });
    const listed = (await call("list_parts")) as {
      thickness: number;
      plateNames: Record<string, string>;
      parts: Record<string, unknown>[];
    };
    assert.equal(listed.thickness, 3);
    // The name of each plate once, by its number, of the plates that have one.
    assert.deepEqual(listed.plateNames, { 1: "Box outside" });
    assert.deepEqual(
      listed.parts.map((part) => [part.id, part.plate]),
      [
        ["bottom", 1],
        ["lid", 1],
        ["front", 1],
        ["shelf", 2],
      ],
    );
    const [bottom, lid, , shelf] = listed.parts;
    // Without holes, no boxes of them.
    assert.deepEqual(bottom, {
      id: "bottom",
      name: "Bottom",
      plate: 1,
      x: 10,
      y: 10,
      width: 100,
      height: 60,
      area: 6000,
      holes: 0,
    });
    // On its own plate, from that plate's left edge.
    assert.deepEqual([shelf?.x, shelf?.y], [10, 20]);
    // The lid's two holes, each with its middle half through the placed lid.
    const holes = lid?.holeBoxes as {
      x: number;
      y: number;
      width: number;
      height: number;
      middle: number[];
    }[];
    assert.equal(holes.length, 2);
    assert.deepEqual(
      holes.map((hole) => [
        Math.round(hole.x + hole.width / 2),
        Math.round(hole.y + hole.height / 2),
      ]),
      [
        [125, 15],
        [215, 15],
      ],
    );
    assert.deepEqual(
      holes.map((hole) => hole.middle.map(Math.round)),
      [
        [5, 55, 45],
        [95, 55, 45],
      ],
    );
    assert.equal(holes[0]?.middle[2], 44.5);
    assert.deepEqual(lid?.placed, {
      ...BOX_PARTS.lid,
      box: { min: [0, 0, 43], max: [100, 60, 46] },
    });
    assert.equal("placed" in (bottom ?? {}), false);
    // Only those of a plate.
    const second = (await call("list_parts", { plate: 2 })) as {
      parts: { id: string }[];
    };
    assert.deepEqual(
      second.parts.map((part) => part.id),
      ["shelf"],
    );
    // Before any part is placed, the holes have no middle in the world.
    const loose = (await workspace().call("list_parts")) as {
      parts: { id: string; holeBoxes: object[]; placed?: unknown }[];
    };
    const unplaced = loose.parts.find((part) => part.id === "lid");
    assert.equal(unplaced?.holeBoxes.length, 2);
    assert.equal("middle" in (unplaced?.holeBoxes[0] ?? {}), false);
    assert.equal(unplaced?.placed, undefined);
  });

  it("lists the parts of a large drawing a page at a time", async () => {
    const box = boxDocument();
    const ids = Array.from({ length: LISTED_PARTS + 10 }, (_, at) => `p${at}`);
    const many: Document = {
      ...box,
      layers: [
        { ...(box.layers[0] as Document["layers"][number]), objects: ids },
      ],
      objects: Object.fromEntries(
        ids.map((id, at) => [
          id,
          rect(
            id,
            id,
            2 + (at % 20) * 14,
            2 + Math.floor(at / 20) * 14,
            10,
            10,
          ),
        ]),
      ),
    };
    const { call } = workspace(many);
    const first = (await call("list_parts")) as {
      total: number;
      offset: number;
      more: string;
      parts: unknown[];
    };
    assert.equal(first.total, LISTED_PARTS + 10);
    assert.equal(first.offset, 0);
    assert.equal(first.parts.length, LISTED_PARTS);
    assert.match(
      first.more,
      new RegExp(`^10 more part.*offset ${LISTED_PARTS}`),
    );
    const next = (await call("list_parts", { offset: LISTED_PARTS })) as {
      total: number;
      more?: string;
      parts: unknown[];
    };
    assert.equal(next.parts.length, 10);
    assert.equal(next.more, undefined);
    assert.equal(next.total, LISTED_PARTS + 10);
    // A part named by its id says it once, and a drawing without names of plates has
    // none to list.
    assert.equal("name" in (next.parts[0] as object), false);
    assert.equal("plateNames" in next, false);
  });

  it("lists only the parts whose entry changed since a version, and those that went", async () => {
    const { call, byHand } = (() => {
      const made = workspace(twoPlates());
      return {
        ...made,
        byHand: (operations: Operation[]) =>
          made.space.history.commit({
            label: "By hand",
            author: { kind: "user" },
            operations,
          }),
      };
    })();
    const first = (await call("list_parts")) as {
      version: string;
      parts: { id: string }[];
    };
    assert.equal(first.parts.length, 4);
    const same = await call("list_parts", { since: first.version });
    assert.deepEqual(same, {
      version: first.version,
      since: first.version,
      thickness: 3,
      parts: [],
    });
    // The agent places the lid, and the user takes the shelf away in the window.
    await call("place_parts", {
      parts: [{ id: "lid", at: [0, 60, 46], facing: "up" }],
    });
    byHand([{ type: "remove-object", id: "shelf" }]);
    const changed = (await call("list_parts", { since: first.version })) as {
      version: string;
      plateNames: Record<string, string>;
      parts: { id: string; placed?: unknown }[];
      removed: string[];
    };
    assert.notEqual(changed.version, first.version);
    assert.deepEqual(
      changed.parts.map((part) => [part.id, "placed" in part]),
      [["lid", true]],
    );
    assert.deepEqual(changed.removed, ["shelf"]);
    assert.deepEqual(changed.plateNames, { 1: "Box outside" });
    // A version unknown lists them all, and says why.
    const whole = (await call("list_parts", { since: "elsewhere.1" })) as {
      sinceUnknown: string;
      parts: unknown[];
    };
    assert.match(whole.sinceUnknown, /isn't known/);
    assert.equal(whole.parts.length, 3);
  });

  it("gives where a part lies to a thousandth, its back too", async () => {
    const { call } = workspace({
      ...twoPlates(),
      assembly: {
        parts: {
          lid: {
            at: [0.1 + 0.2, 60, 46],
            facing: "up",
            turn: 0,
            back: { plate: 1, at: [1.1 + 2.2, 5], flip: "sideways" },
          },
          bottom: { at: [-28.729999999999997, 60, 3], facing: "up", turn: 0 },
        },
      },
    });
    const { parts } = (await call("list_parts")) as {
      parts: {
        id: string;
        placed?: { at: number[]; back?: { at: number[] } };
      }[];
    };
    const placed = (id: string) => parts.find((part) => part.id === id)?.placed;
    assert.deepEqual(placed("lid")?.at, [0.3, 60, 46]);
    assert.deepEqual(placed("lid")?.back?.at, [3.3, 5]);
    assert.deepEqual(placed("bottom")?.at, [-28.73, 60, 3]);
    assert.equal("back" in (placed("bottom") ?? {}), false);
  });

  it("places a part without a thickness flat on its face, as thick as nothing", async () => {
    const { material: _material, ...bare } = boxDocument();
    const { call } = workspace({
      ...bare,
      assembly: { parts: { lid: BOX_PARTS.lid as never } },
    });
    const listed = (await call("list_parts")) as {
      thickness: null;
      parts: {
        id: string;
        holeBoxes: { middle: number[] }[];
        placed: unknown;
      }[];
    };
    assert.equal(listed.thickness, null);
    const lid = listed.parts.find((part) => part.id === "lid");
    assert.equal(lid?.holeBoxes[0]?.middle[2], 46);
    assert.deepEqual((lid?.placed as { box: unknown } | undefined)?.box, {
      min: [0, 0, 46],
      max: [100, 60, 46],
    });
  });

  it("says which marks the assembled piece covers, as place_parts and the 3D view answer", async () => {
    const offered: string[] = [];
    const { call } = workspace(boxDocument(), null, {
      offerModel: (title) => offered.push(title),
    });
    const placed = await call("place_parts", {
      parts: [
        { id: "bottom", at: [0, 60, 3], facing: "up" },
        { id: "front", at: [0, 0, 43], facing: "front" },
        // The lid stands just in front of the front, over its marks.
        { id: "lid", at: [0, -5, 43], facing: "front" },
      ],
    });
    const covered = (mark: string) =>
      `${mark} on Front (front) is 100 % covered by Lid (lid) once the piece is assembled: move the mark to a free place of its face, or move that part`;
    const marks = [
      covered("Mark (mark)"),
      covered("photo (photo)"),
      covered("snap (snap)"),
      covered("odd (odd)"),
    ];
    assert.deepEqual(placed.marks, marks);
    const view = await call("offer_3d_view", { title: "Box" });
    assert.deepEqual(view.marks, marks);
    // On top of the box, the lid covers none of them.
    const closed = await call("place_parts", {
      parts: [{ id: "lid", at: [0, 60, 46], facing: "up" }],
    });
    assert.equal(closed.marks, undefined);
    assert.equal(
      (await call("offer_3d_view", { title: "Box" })).marks,
      undefined,
    );
  });

  it("places parts, one step each, turned over where another plate holds their back", async () => {
    const { space, call } = workspace();
    const placed = await call("place_parts", {
      parts: [
        { id: "bottom", at: [0, 60, 3], facing: "up" },
        {
          id: "lid",
          at: [0, 60, 46],
          facing: "down",
          turn: 90,
          back: { plate: 1, x: 120, y: 80 },
        },
        {
          id: "front",
          at: [0, 0, 43],
          facing: "front",
          back: { plate: 1, x: 10, y: 150, flip: "upside-down" },
        },
      ],
      thickness: 4,
    });
    assert.equal(space.history.steps.at(-1)?.label, "Place 3 parts in 3D");
    assert.equal(placed.thickness, 4);
    assert.deepEqual(space.history.document.assembly, {
      parts: {
        bottom: { at: [0, 60, 3], facing: "up", turn: 0 },
        lid: {
          at: [0, 60, 46],
          facing: "down",
          turn: 90,
          back: { plate: 0, at: [120, 80], flip: "sideways" },
        },
        front: {
          at: [0, 0, 43],
          facing: "front",
          turn: 0,
          back: { plate: 0, at: [10, 150], flip: "upside-down" },
        },
      },
      thickness: 4,
    });
    assert.deepEqual(
      (placed.placed as { id: string; name: string; box: unknown }[])[0],
      {
        id: "bottom",
        name: "Bottom",
        box: { min: [0, 0, -1], max: [100, 60, 3] },
      },
    );
    // One part placed again, one removed; the thickness stays.
    await call("place_parts", {
      parts: [{ id: "bottom", at: [0, 60, 4], facing: "up" }],
      remove: ["front"],
    });
    assert.equal(space.history.steps.at(-1)?.label, "Place 1 part in 3D");
    assert.deepEqual(
      Object.keys(space.history.document.assembly?.parts ?? {}),
      ["bottom", "lid"],
    );
    assert.equal(space.history.document.assembly?.thickness, 4);
  });

  it("tilts a part about a line through its corner or through a point given, and says where it lies and looks", async () => {
    const { space, call } = workspace();
    // The front leans back by 30 degrees about its bottom edge, along x at the floor.
    const placed = await call("place_parts", {
      parts: [
        {
          id: "front",
          at: [0, 0, 43],
          facing: "front",
          tilt: { axis: [2, 0, 0], degrees: -30, through: [50, 0, 0] },
        },
        // About its own corner, which stays; a tilt of 0 degrees is none.
        {
          id: "lid",
          at: [0, 60, 46],
          facing: "up",
          tilt: { axis: [0, 1, 0], degrees: 90 },
        },
        {
          id: "bottom",
          at: [0, 60, 3],
          facing: "up",
          tilt: { axis: [0, 0, 1], degrees: 0, through: [9, 9, 9] },
        },
      ],
      thickness: 3,
    });
    const parts = space.history.document.assembly?.parts ?? {};
    const front = parts.front as Placement;
    assert.deepEqual(front.tilt, { axis: [1, 0, 0], degrees: -30 });
    assert.equal(front.at[0], 0);
    assert.ok(Math.abs(front.at[1] - 21.5) < 1e-9);
    assert.ok(Math.abs(front.at[2] - 43 * Math.cos(Math.PI / 6)) < 1e-9);
    assert.deepEqual(parts.lid, {
      at: [0, 60, 46],
      facing: "up",
      turn: 0,
      tilt: { axis: [0, 1, 0], degrees: 90 },
    });
    assert.deepEqual(parts.bottom, BOX_PARTS.bottom);
    const reply = placed.placed as {
      id: string;
      at?: number[];
      normal?: number[];
    }[];
    // A tilted part with its corner after the tilt and the way its laser side looks.
    assert.deepEqual(
      reply.find((part) => part.id === "front")?.normal,
      [0, -0.866, 0.5],
    );
    assert.deepEqual(reply.find((part) => part.id === "front")?.at, front.at);
    assert.deepEqual(
      reply.find((part) => part.id === "lid")?.normal,
      [1, 0, 0],
    );
    assert.equal(
      "normal" in (reply.find((part) => part.id === "bottom") ?? {}),
      false,
    );
    // A line without a direction tilts about nothing.
    assert.throws(
      () =>
        call("place_parts", {
          parts: [
            {
              id: "front",
              at: [0, 0, 43],
              facing: "front",
              tilt: { axis: [0, 0, 0], degrees: 10 },
            },
          ],
        }),
      {
        name: "DocumentError",
        message:
          "The tilt of front has no axis: give the direction of the line that the part turns about, not all 0.",
      },
    );
  });

  it("clears the placed parts, and the assembly with them where no thickness stays", async () => {
    const { space, call } = workspace(assembledBox(null));
    const cleared = await call("place_parts", { clear: true });
    assert.equal(space.history.steps.at(-1)?.label, "Change the parts in 3D");
    assert.equal(space.history.document.assembly, undefined);
    // The material's thickness, as no part is placed.
    assert.deepEqual(cleared, { thickness: 3, placed: [], left: [] });
    // A thickness alone keeps an assembly without parts.
    await call("place_parts", { thickness: 6 });
    assert.deepEqual(space.history.document.assembly, {
      parts: {},
      thickness: 6,
    });
    // Without a thickness anywhere, a part placed lies as thick as nothing.
    const { material: _material, ...bare } = boxDocument();
    const thin = workspace(bare);
    const flat = await thin.call("place_parts", {
      parts: [{ id: "bottom", at: [0, 0, 0], facing: "up" }],
    });
    assert.equal(flat.thickness, null);
    assert.deepEqual((flat.placed as unknown[])[0], {
      id: "bottom",
      name: "Bottom",
      box: { min: [0, -60, 0], max: [100, 0, 0] },
    });
  });

  it("leaves parts out with why, and keeps the joints whose parts stay placed", async () => {
    const { space, call } = workspace({
      ...assembledBox(),
      assembly: {
        parts: BOX_PARTS,
        joints: LID_JOINT,
        // A part that the design no longer cuts goes with the next step.
        left: { gone: "Alt" },
      },
    });
    // The lid placed anew keeps its hinge; the front leaves its place.
    const left = await call("place_parts", {
      parts: [{ id: "lid", at: [0, 60, 46], facing: "up" }],
      leave_out: [{ id: "front", why: "Ersatzteil" }],
    });
    assert.equal(space.history.steps.at(-1)?.label, "Place 1 part in 3D");
    assert.deepEqual(left.left, [
      { id: "front", name: "Front", why: "Ersatzteil" },
    ]);
    assert.deepEqual(space.history.document.assembly, {
      parts: { bottom: BOX_PARTS.bottom, lid: BOX_PARTS.lid },
      joints: LID_JOINT,
      left: { front: "Ersatzteil" },
    });
    // list_parts says why.
    const listed = (await call("list_parts")) as {
      parts: { id: string; left?: string }[];
    };
    assert.equal(
      listed.parts.find((part) => part.id === "front")?.left,
      "Ersatzteil",
    );
    assert.equal(
      "left" in (listed.parts.find((part) => part.id === "lid") ?? {}),
      false,
    );
    // Left out alone, one step of its own.
    await call("place_parts", { leave_out: [{ id: "bottom", why: "Probe" }] });
    assert.equal(space.history.steps.at(-1)?.label, "Leave 1 part out of 3D");
    // Placed again, a part is no longer left out; removed, it is undecided.
    await call("place_parts", {
      parts: [{ id: "front", at: [0, 0, 43], facing: "front" }],
      remove: ["bottom"],
    });
    assert.deepEqual(space.history.document.assembly, {
      parts: { lid: BOX_PARTS.lid, front: BOX_PARTS.front },
      joints: LID_JOINT,
    });
    // The lid removed, its hinge goes with it.
    await call("place_parts", { remove: ["lid"] });
    assert.deepEqual(space.history.document.assembly, {
      parts: { front: BOX_PARTS.front },
    });
  });

  it("lets a part that the design no longer cuts leave the assembly, never failing on it", async () => {
    // A part placed before, then joined into another, as combine_shapes does: its id is gone.
    const { space, call } = workspace({
      ...assembledBox(),
      assembly: {
        parts: { ...BOX_PARTS, gone: BOX_PARTS.front as never },
        joints: {
          Gone: {
            ...(LID_JOINT.Lid as NonNullable<typeof LID_JOINT.Lid>),
            part: "gone",
          },
        },
      },
    });
    const placed = (await call("place_parts", {
      parts: [{ id: "front", at: [0, 0, 43], facing: "front" }],
    })) as { placed: { id: string; name: string }[] };
    assert.deepEqual(
      placed.placed.map((part) => part.id),
      Object.keys(BOX_PARTS),
    );
    assert.equal(
      "gone" in (space.history.document.assembly?.parts ?? {}),
      false,
    );
    assert.equal("joints" in (space.history.document.assembly ?? {}), false);
    // Named to remove, a part placed before that is gone leaves without an error.
    const again = workspace({
      ...assembledBox(),
      assembly: {
        parts: { gone: BOX_PARTS.front as never },
        left: { old: "Probe" },
      },
    });
    await again.call("place_parts", { remove: ["gone", "old"] });
    assert.equal(again.space.history.document.assembly, undefined);
    // An id that was never placed is still refused.
    assert.throws(
      () => again.call("place_parts", { remove: ["never"] }),
      /No part has the id never/,
    );
  });

  it("says where the placed parts don't fit, as a front that reaches into the bottom, and nothing once they do", async () => {
    const { call } = workspace(assembledBox());
    const wrong = (await call("place_parts", {
      parts: [
        { id: "front", at: [0, 0, 41], facing: "front" },
        { id: "lid", at: [0, 60, 44], facing: "up" },
      ],
    })) as { fit?: string[] };
    assert.ok(
      wrong.fit?.some((text) =>
        /^Front: \d+ mm of its fingers and edges lie inside another part\.$/.test(
          text,
        ),
      ),
      JSON.stringify(wrong.fit),
    );
    const right = (await call("place_parts", {
      parts: [
        { id: "front", at: [0, 0, 43], facing: "front" },
        { id: "lid", at: [0, 60, 46], facing: "up" },
      ],
    })) as { fit?: string[] };
    assert.equal("fit" in right, false);
  });

  it("puts placed parts in another order, from the place of the first of them on, and refuses parts not placed", async () => {
    const { space, call } = workspace(assembledBox());
    await call("place_parts", { order: ["lid", "front"] });
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Change the order of the parts in 3D",
    );
    const parts = space.history.document.assembly?.parts ?? {};
    assert.deepEqual(Object.keys(parts), ["bottom", "lid", "front"]);
    assert.deepEqual(parts.front, BOX_PARTS.front);
    assert.deepEqual(space.history.document.assembly?.joints, LID_JOINT);
    // A part placed in the same call can be put in before others.
    await call("place_parts", {
      remove: ["bottom"],
      parts: [{ id: "bottom", at: [0, 60, 3], facing: "up" }],
      order: ["bottom"],
    });
    assert.deepEqual(
      Object.keys(space.history.document.assembly?.parts ?? {}),
      ["lid", "front", "bottom"],
    );
    await call("place_parts", { order: ["bottom", "lid"] });
    assert.deepEqual(
      Object.keys(space.history.document.assembly?.parts ?? {}),
      ["bottom", "lid", "front"],
    );
    assert.throws(
      () => call("place_parts", { order: ["lid", "hinge", "never"] }),
      {
        message:
          "The order names parts that aren't placed: hinge, never. It takes the ids of placed parts, as placed gives them.",
      },
    );
  });

  it("drops a joint whose base leaves, and all joints and parts left out where it clears", async () => {
    const based = {
      Lid: {
        ...(LID_JOINT.Lid as NonNullable<typeof LID_JOINT.Lid>),
        base: "bottom",
      },
    };
    const { space, call } = workspace({
      ...assembledBox(based),
      assembly: { parts: BOX_PARTS, joints: based, left: { front: "Probe" } },
    });
    await call("place_parts", {
      parts: [{ id: "front", at: [0, 0, 43], facing: "front" }],
    });
    assert.deepEqual(space.history.document.assembly?.joints, based);
    await call("place_parts", { remove: ["bottom"] });
    assert.equal("joints" in (space.history.document.assembly ?? {}), false);
    // Cleared, only what it places and leaves out stays, without its joints.
    const fresh = workspace(assembledBox());
    await fresh.call("place_parts", {
      clear: true,
      leave_out: [
        { id: "lid", why: "Muster" },
        { id: "front", why: "Muster" },
      ],
    });
    assert.equal(
      fresh.space.history.steps.at(-1)?.label,
      "Leave 2 parts out of 3D",
    );
    assert.deepEqual(fresh.space.history.document.assembly, {
      parts: {},
      left: { lid: "Muster", front: "Muster" },
    });
  });

  it("glues a part on another while both stay placed, never round in a ring nor with a joint of its own", async () => {
    const { space, call } = workspace(assembledBox());
    await call("place_parts", {
      parts: [{ id: "front", at: [0, 0, 43], facing: "front", on: "lid" }],
    });
    assert.deepEqual(space.history.document.assembly?.parts.front, {
      ...BOX_PARTS.front,
      on: "lid",
    });
    // Each part glued on the next round in a ring holds nothing.
    assert.throws(
      () =>
        call("place_parts", {
          parts: [{ id: "lid", at: [0, 60, 46], facing: "up", on: "front" }],
        }),
      {
        name: "DocumentError",
        message:
          "The parts front, lid are glued on each other round in a ring: glue each on a part that it moves with, and one of them on none.",
      },
    );
    // The lid moves by its hinge: glued on another, it would move by both.
    assert.throws(
      () =>
        call("place_parts", {
          parts: [{ id: "lid", at: [0, 60, 46], facing: "up", on: "bottom" }],
        }),
      {
        message:
          "The parts lid move by joints of their own: a part is glued on another or moves by a joint, not both; set_joints takes the joint away.",
      },
    );
    // Nor does a joint move a part glued on another.
    assert.throws(
      () =>
        call("set_joints", {
          joints: [
            {
              name: "Flap",
              kind: "hinge",
              part: "front",
              from: [0, 0, 0],
              to: [1, 0, 0],
              min: 0,
              max: 90,
            },
          ],
        }),
      {
        message:
          "The parts front are glued on others and move with them: a joint moves the part that they are glued on, or place_parts frees them without on.",
      },
    );
    // A joint that can't move is glue, which on of place_parts gives.
    assert.throws(
      () =>
        call("set_joints", {
          joints: [
            {
              name: "Hook",
              kind: "hinge",
              part: "lid",
              base: "bottom",
              from: [0, 0, 0],
              to: [1, 0, 0],
              min: 0,
              max: 0,
            },
          ],
        }),
      /The joints Hook don't move, as min and max are both 0: a part that holds fast on another is glued on it, with on of place_parts/,
    );
    // Cleared, the lid may be glued, as its hinge goes too.
    await call("place_parts", {
      clear: true,
      parts: [
        { id: "bottom", at: [0, 60, 3], facing: "up" },
        { id: "lid", at: [0, 60, 46], facing: "up", on: "bottom" },
      ],
    });
    assert.equal(space.history.document.assembly?.parts.lid?.on, "bottom");
    // The part that it is glued on leaves: it holds on its own.
    await call("place_parts", { leave_out: [{ id: "bottom", why: "Probe" }] });
    assert.deepEqual(space.history.document.assembly?.parts, {
      lid: BOX_PARTS.lid,
    });
  });

  it("refuses an id that no part has", () => {
    const { space, call } = workspace();
    assert.throws(
      () =>
        call("place_parts", {
          parts: [
            { id: "door", at: [0, 0, 0], facing: "up" },
            { id: "lid", at: [0, 0, 0], facing: "up", on: "frame" },
          ],
          leave_out: [{ id: "shelf", why: "Ersatz" }],
          remove: ["lid", "hinge"],
        }),
      {
        name: "DocumentError",
        message:
          "No part has the id door, frame, shelf, hinge: list_parts gives the ids of the parts.",
      },
    );
    assert.equal(space.history.steps.length, 0);
  });
});

describe("the joints in 3D, from the chat", () => {
  const hinge = {
    name: "Lid",
    kind: "hinge",
    part: "lid",
    from: [100, 58, 44.5],
    to: [0, 58, 44.5],
    min: 0,
    max: 110,
  };

  it("sets joints on the world and on parts, changes one, removes and clears them", async () => {
    const { space, call } = workspace(assembledBox(null));
    const set = await call("set_joints", {
      joints: [
        hinge,
        {
          name: "Drawer",
          kind: "slide",
          part: "front",
          base: "bottom",
          from: [0, 0, 0],
          to: [0, 1, 0],
          min: -20,
          max: 30,
        },
      ],
    });
    assert.equal(space.history.steps.at(-1)?.label, "Set the joints in 3D");
    assert.deepEqual(set.joints, {
      Lid: { ...LID_JOINT.Lid },
      Drawer: {
        kind: "slide",
        part: "front",
        base: "bottom",
        from: [0, 0, 0],
        to: [0, 1, 0],
        min: -20,
        max: 30,
      },
    });
    // The placements stay as they are.
    assert.deepEqual(space.history.document.assembly?.parts, BOX_PARTS);
    // One removed, one changed: the lid opens less far.
    const changed = await call("set_joints", {
      joints: [{ ...hinge, max: 90 }],
      remove: ["Drawer"],
    });
    assert.deepEqual(Object.keys(changed.joints as object), ["Lid"]);
    assert.equal(
      (changed.joints as Record<string, { max: number }>).Lid?.max,
      90,
    );
    // Cleared, the assembly has no joints at all.
    assert.deepEqual(await call("set_joints", { clear: true }), { joints: {} });
    assert.equal("joints" in (space.history.document.assembly ?? {}), false);
    // Without anything given, nothing changes but a step.
    assert.deepEqual(await call("set_joints"), { joints: {} });
  });

  it("refuses joints before parts are placed, and on parts that aren't", () => {
    assert.throws(() => workspace().call("set_joints", { joints: [hinge] }), {
      name: "DocumentError",
      message:
        "No part is placed yet: place_parts places them, then joints move them.",
    });
    const unplaced = workspace({ ...boxDocument(), assembly: { parts: {} } });
    assert.throws(
      () => unplaced.call("set_joints", {}),
      /No part is placed yet/,
    );
    const { call } = workspace({
      ...boxDocument(),
      assembly: { parts: { lid: BOX_PARTS.lid as never } },
    });
    assert.throws(
      () =>
        call("set_joints", {
          joints: [
            { ...hinge, base: "bottom" },
            { ...hinge, name: "Other", part: "front", base: "bottom" },
          ],
        }),
      {
        message:
          "No placed part has the id bottom, front: list_parts gives the ids, place_parts places the parts.",
      },
    );
  });
});

describe("the 3D view in Promptline, from the chat", () => {
  it("offers the model in the chat, and says what the user sees", async () => {
    const offered: string[] = [];
    const { call } = workspace(assembledBox(), null, {
      offerModel: (title) => offered.push(title),
    });
    const answer = await call("offer_3d_view", { title: "The box" });
    assert.deepEqual(offered, ["The box"]);
    assert.equal(answer.offered, "The box");
    assert.equal(answer.assembled, true);
    assert.equal(answer.parts, Object.keys(BOX_PARTS).length);
    assert.deepEqual(
      (answer.joints as { name: string; kind: string }[]).map((joint) => [
        joint.name,
        joint.kind,
      ]),
      [["Lid", "hinge"]],
    );
  });

  it("needs the window or the phone, and parts that the laser cuts out", () => {
    assert.throws(
      () =>
        workspace(assembledBox(), null).call("offer_3d_view", { title: "Box" }),
      {
        name: "DocumentError",
        message:
          "This client shows no 3D view: the window of Promptline and its phone do.",
      },
    );
    const offered: string[] = [];
    assert.throws(
      () =>
        workspace(createDocument(), null, {
          offerModel: (title) => offered.push(title),
        }).call("offer_3d_view", { title: "Nothing" }),
      /The laser cuts no part out of the design yet/,
    );
    assert.deepEqual(offered, []);
  });
});

describe("the model in SolidCraft, from the chat", () => {
  it("builds the design and gives its picture with what it built and the problems in words", async () => {
    const picture = new Uint8Array([0xff, 0xd8, 0xff]);
    const { space, call, asked } = workspace(boxDocument(), { picture });
    const answer = (await call(
      "build_in_solidcraft",
    )) as unknown as ToolImage & { text: string };
    assert.equal(answer.image, picture);
    assert.equal(answer.type, "image/jpeg");
    assert.deepEqual(JSON.parse(answer.text), {
      parts: 2,
      rebuilt: 1,
      kept: 1,
      incremental: true,
      summary: "Rebuilt 1 part, kept 1 as built.",
      thickness: 3,
      assembled: true,
      file: "/projects/Box.sc",
      refused: [{ part: "Lid", why: "The sketch doesn't close." }],
      problems: [
        textOf("en")("solidcraft.problem.body-missing", { part: "Lid" }),
      ],
    });
    assert.deepEqual(asked, [["build", space.history.document]]);
    // Without a picture, the answer alone.
    const bare = workspace(boxDocument(), { picture: null });
    assert.equal((await bare.call("build_in_solidcraft")).parts, 2);
  });

  it("shows the model as asked, the joints by their names, and the build where it made one", async () => {
    const { call, asked } = workspace(assembledBox(), { rebuilt: true });
    const answer = (await call("show_3d", {
      title: "Der Deckel öffnet sich",
      look: "top",
      pose: [{ joint: "Lid", at: 10 }],
      moves: [[{ joint: "Lid", at: "max" }], [{ joint: "Lid", at: "min" }]],
      orbit: true,
      apart: true,
      steps: true,
      parts: 2,
      seconds: 3,
    })) as unknown as ToolImage & { text: string };
    assert.equal(answer.image, VIEW.still);
    assert.equal(answer.type, "image/jpeg");
    assert.deepEqual(JSON.parse(answer.text), {
      shown: "animation",
      frames: 24,
      file: "/tmp/view/view.gif",
      still: "/tmp/view/still.jpg",
      built: {
        summary: "Rebuilt 1 part, kept 1 as built.",
        parts: 2,
        rebuilt: 1,
        kept: 1,
        refused: [{ part: "Lid", why: "The sketch doesn't close." }],
        problems: [
          textOf("en")("solidcraft.problem.body-missing", { part: "Lid" }),
        ],
      },
    });
    assert.deepEqual(asked[0]?.slice(2), [
      {
        look: "top",
        pose: { Lid: 10 },
        moves: [{ Lid: "max" }, { Lid: "min" }],
        orbit: true,
        apart: true,
        steps: true,
        seconds: 3,
        upTo: 2,
        focus: [],
        pictures: true,
      },
      "Der Deckel öffnet sich",
    ]);
  });

  it("shows the model as it stands from the front corner unless asked otherwise", async () => {
    const { call, asked } = workspace(assembledBox());
    const answer = (await call("show_3d", { title: "Assembled" })) as {
      text: string;
    };
    assert.equal("built" in JSON.parse(answer.text), false);
    assert.deepEqual(asked[0]?.[2], {
      look: "front-right",
      pose: {},
      moves: [],
      orbit: false,
      apart: false,
      steps: false,
      seconds: null,
      upTo: null,
      focus: [],
      pictures: true,
    });
  });

  it("aims at the parts of a step of a guide, from where they show best unless a look is given", async () => {
    const { call, asked } = workspace(assembledBox());
    await call("show_3d", { title: "Schritt 2", parts: 3, focus: [3, 2] });
    await call("show_3d", {
      title: "Schritt 2 von oben",
      parts: 3,
      focus: [3],
      look: "top",
    });
    // All shown where parts isn't given.
    await call("show_3d", { title: "Schritt 3", focus: [3] });
    assert.deepEqual(
      asked.map((each) => {
        const ask = each[2] as { look: unknown; upTo: unknown; focus: unknown };
        return [ask.look, ask.upTo, ask.focus];
      }),
      [
        [null, 3, [3, 2]],
        ["top", 3, [3]],
        [null, null, [3]],
      ],
    );
    // A part of focus that the view doesn't show.
    await assert.rejects(
      call("show_3d", { title: "Schritt 1", parts: 2, focus: [1, 3, 4] }),
      {
        name: "DocumentError",
        message:
          "focus names part 3, 4, which the view doesn't show: parts shows the first 2. Give parts at least as many as the last part of focus.",
      },
    );
    assert.equal(asked.length, 3);
  });

  it("needs the window of Promptline, which starts SolidCraft", async () => {
    const { call } = workspace(boxDocument(), null);
    for (const [name, args] of [
      ["build_in_solidcraft", {}],
      ["show_3d", { title: "Box" }],
      ["read_from_solidcraft", {}],
    ] as const) {
      await assert.rejects(call(name, args), {
        name: "DocumentError",
        message:
          "This takes the window of Promptline, which starts SolidCraft.",
      });
    }
  });

  it("stays out of run_tools, as it works SolidCraft", () => {
    for (const name of [
      "build_in_solidcraft",
      "show_3d",
      "read_from_solidcraft",
    ]) {
      assert.match(REFUSED[name] ?? "", /call it on its own/);
    }
  });
});

describe("the engravings and parts of the 3D pictures, from the chat", () => {
  it("refuses a build and a view while layers that the agent hid itself stay hidden", async () => {
    const { space, call } = workspace(assembledBox(), { rebuilt: true });
    // The agent hides the layer of the engravings for clearer views.
    await call("update_layer", { id: "engrave", visible: false });
    for (const tool of ["show_3d", "build_in_solidcraft"]) {
      await assert.rejects(call(tool, { title: "Fertig" }), {
        name: "DocumentError",
        message:
          "You hid the layers Engrave (engrave) yourself, so the model and its pictures would lack what they engrave, as the laser's job would: the user wants the engravings and pictures on the 3D model, in its views and in a guide. Show them again with update_layer first; never hide a layer for the model or its views. Only where the user asked in so many words for views without the engravings, give show_3d their words in bare: the view leaves them out, and the design stays as it is.",
      });
    }
    // Shown again, the views go on.
    await call("update_layer", { id: "engrave", visible: true });
    assert.equal(
      (await call("show_3d", { title: "Fertig" })).type,
      "image/jpeg",
    );
    // A layer that the user hid stays the user's, out of the laser's job and the model.
    space.history.commit({
      label: "Hide the engravings",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "engrave", patch: { visible: false } },
      ],
    });
    assert.equal(
      (await call("show_3d", { title: "Fertig" })).type,
      "image/jpeg",
    );
    await call("build_in_solidcraft");
  });

  it("refuses a guide whose 3D pictures show a model that lacks parts or the back of one", async () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 60);
    new DataView(png.buffer).setUint32(20, 40);
    const guides: string[] = [];
    const lacking: BuildProblem[] = [
      {
        kind: "parts-missing",
        plate: 2,
        plateName: "Lock parts",
        count: 1,
        parts: "Hook",
      },
      { kind: "body-missing", part: "Lid" },
    ];
    const hidden: BuildProblem = {
      kind: "layer-hidden",
      layer: "Pictures",
      count: 2,
    };
    const { space, call } = workspace(
      assembledBox(),
      {
        rebuilt: true,
        problems: [lacking, [hidden]],
        stills: [
          "/tmp/guide-1/still.jpg",
          "/tmp/guide-2/still.jpg",
          "/tmp/guide-3/still.jpg",
        ],
      },
      {
        attachment: () => png,
        offerGuide: async (_html, name) => {
          guides.push(name);
          return `/chat/guides/${name}`;
        },
      },
    );
    const photo = "/chat/5/Photo.png";
    const guide = (pictures: { cover?: string; step?: string }) =>
      call("make_assembly_guide", {
        title: "Box",
        ...(pictures.cover ? { picture: pictures.cover } : {}),
        steps: [
          {
            text: "Glue the hook into the lid.",
            pictures: [photo, ...(pictures.step ? [pictures.step] : [])],
          },
        ],
      });
    const view = await call("show_3d", { title: "Step 1", parts: 1 });
    const lacks = problemText(lacking[0] as BuildProblem, textOf("en"));
    const mend =
      "place_parts places each missing part, on the part that it is glued on, or leaves out with why what doesn't belong in the finished piece, such as a test cut or a spare; update_layer shows a hidden layer again; place_parts gives a part the back that the check names.";
    // The view says at once that it can't go into a guide.
    assert.equal(
      JSON.parse(view.text as string).guide,
      `This view can't go into a guide, as the model lacks what the user makes: ${lacks} Mend it first: ${mend}`,
    );
    const refusal = {
      name: "DocumentError",
      message: `The 3D pictures of the guide show a model that lacks what the user makes, as the check of its build says: ${lacks} Mend it first: ${mend} Then take these pictures anew with show_3d: /tmp/guide-1/still.jpg.`,
    };
    await assert.rejects(guide({ step: "/tmp/guide-1/still.jpg" }), refusal);
    await assert.rejects(guide({ cover: "/tmp/guide-1/still.jpg" }), refusal);
    // A picture that isn't a view of the model, such as a photo, says nothing of it.
    await guide({});
    // Another view of the same design would lack the same: none is taken.
    await assert.rejects(call("show_3d", { title: "Step 1", parts: 1 }), {
      name: "DocumentError",
      message: `The last build of this design lacks what the user makes, as its check says: ${lacks} A view of it can't go into a guide, and the user wants the model whole. Mend it first: ${mend} Then build again, or take the view, which builds anew.`,
    });
    // Placed since and built anew, the layer that the user hid stays out rightly.
    space.history.commit({
      label: "Rename the layer",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "engrave", patch: { name: "Gravur" } },
      ],
    });
    await call("show_3d", { title: "Step 1", parts: 1 });
    await guide({
      cover: "/tmp/guide-2/still.jpg",
      step: "/tmp/guide-2/still.jpg",
    });
    assert.deepEqual(guides, ["Box.pdf", "Box.pdf"]);
  });

  it("waits with views and the guide until each part is placed or left out with why", async () => {
    const { lid: _lid, ...placed } = BOX_PARTS;
    const { call, asked } = workspace(
      { ...assembledBox(null), assembly: { parts: placed } },
      {},
      { attachment: () => new Uint8Array(), offerGuide: async () => "" },
    );
    const missing = problemText(
      {
        kind: "parts-missing",
        plate: 0,
        plateName: "1",
        count: 1,
        parts: "Lid",
      },
      textOf("en"),
    );
    const rest = `waits until the model is the whole piece and moves as it does: ${missing} Place each part with place_parts, a part glued on another with on, such as a hook in a lid, a spacer behind a panel or the grip of a slide; leave out with leave_out and why only what doesn't belong in the finished piece, such as a test cut or a spare.`;
    await assert.rejects(call("show_3d", { title: "Fertig" }), {
      name: "DocumentError",
      message: `A view ${rest}`,
    });
    // Each reason at once, so that one call mends them all.
    await assert.rejects(
      call("make_assembly_guide", {
        title: "Box",
        steps: [{ text: "Done.", pictures: ["/chat/5/Photo.png"] }],
      }),
      {
        name: "DocumentError",
        message: `The guide waits for 2 things, which all need mending before you call it again: (1) The guide ${rest} (2) Only a PNG, a JPEG or a WebP can be placed.`,
      },
    );
    assert.deepEqual(asked, []);
    // Left out with why, it stays out rightly.
    await call("place_parts", {
      leave_out: [{ id: "lid", why: "Ersatzteil" }],
    });
    assert.equal(
      (await call("show_3d", { title: "Fertig" })).type,
      "image/jpeg",
    );
  });

  it("waits with views until each part that moves has a joint that moves it all the way", async () => {
    // A peg, round, in the hole of the lid at (125, 15), which turns in it.
    const box = assembledBox();
    const peg = {
      ...(box.objects["hinge-1"] as DrawObject),
      id: "peg",
      name: "Peg",
      transform: [1, 0, 0, 1, 250, 100],
      radiusX: 1.8,
      radiusY: 1.8,
    } as DrawObject;
    const pegged = (joints: NonNullable<Document["assembly"]>): Document => ({
      ...box,
      layers: box.layers.map((layer) =>
        layer.id === "cut"
          ? { ...layer, objects: [...layer.objects, "peg"] }
          : layer,
      ),
      objects: { ...box.objects, peg },
      assembly: joints,
    });
    const parts = {
      ...BOX_PARTS,
      peg: { at: [3.2, 56.8, 46], facing: "up", turn: 0 },
    } as const;
    const turning = workspace(pegged({ parts, joints: LID_JOINT }));
    await assert.rejects(turning.call("show_3d", { title: "Fertig" }), {
      name: "DocumentError",
      message: `A view waits until the model is the whole piece and moves as it does: ${problemText({ kind: "turns-free", part: "Peg", base: "Lid" }, textOf("en"))} The user wants everything that moves to move in 3D, all the way: give each part that moves a joint with set_joints, a hinge along the axis of its round hole, all round for a wheel or a disc, and a slide along its slot as far as it goes; glue with on what holds fast, such as a wheel and a lock disc on their axle.`,
    });
    // With a hinge that turns it all round, it shows.
    const turned = workspace(
      pegged({
        parts,
        joints: {
          ...LID_JOINT,
          Peg: {
            kind: "hinge",
            part: "peg",
            base: "lid",
            from: [5, 55, 40],
            to: [5, 55, 50],
            min: -180,
            max: 180,
          },
        },
      }),
    );
    assert.equal(
      (await turned.call("show_3d", { title: "Fertig" })).type,
      "image/jpeg",
    );
    // Without a thickness to build with, nothing moves yet.
    const unknown = workspace({
      ...pegged({ parts, joints: LID_JOINT }),
      material: { id: "unknown", name: "Unknown" },
    });
    assert.equal(
      (await unknown.call("show_3d", { title: "Fertig" })).type,
      "image/jpeg",
    );
  });

  it("leaves the engravings out of a view only in the words that the user wrote", async () => {
    const words = "die 3D-Bilder ohne Gravuren";
    const { call, asked } = workspace(
      assembledBox(),
      {},
      { said: (said) => said === words },
    );
    await call("show_3d", { title: "Ohne Gravuren", bare: words });
    assert.equal((asked[0]?.[2] as ViewAsk | undefined)?.pictures, false);
    await call("show_3d", { title: "Mit Gravuren" });
    assert.equal((asked[1]?.[2] as ViewAsk | undefined)?.pictures, true);
    // Words that the user didn't write, or a client without the chat, leave them in.
    const refusal = {
      name: "DocumentError",
      message:
        'The user didn\'t write "for a clearer view" in the chat. Views show the engravings and pictures, as the user makes the piece, unless the user asks in so many words for views without them: leave them in, and the design as it is.',
    };
    await assert.rejects(
      call("show_3d", { title: "Klarer", bare: "for a clearer view" }),
      refusal,
    );
    await assert.rejects(
      workspace(assembledBox()).call("show_3d", {
        title: "Klarer",
        bare: "for a clearer view",
      }),
      refusal,
    );
    assert.equal(asked.length, 2);
  });

  it("takes no view of a design whose last build lacks what the user makes", async () => {
    const { call } = workspace(
      assembledBox(),
      {
        problems: [
          [
            {
              kind: "loose-back",
              plate: 6,
              plateName: "Lid outside (turned)",
              count: 2,
              part: "Lid",
              id: "lid",
              x: 10,
              y: 20,
            },
          ],
        ],
        stills: ["/tmp/guide-4/still.jpg", "/tmp/guide-5/still.jpg"],
      },
      { attachment: () => new Uint8Array(), offerGuide: async () => "" },
    );
    // Without a build of its SolidCraft yet, a view knows no problems.
    await call("show_3d", { title: "Before" });
    await call("build_in_solidcraft");
    // The same design would show without the back of its lid: the view waits.
    await assert.rejects(
      call("show_3d", { title: "After" }),
      /The last build of this design lacks what the user makes, as its check says: Plate 7: 2 engravings lie on no built part/,
    );
  });
});

describe("the changes read back from SolidCraft, from the chat", () => {
  /** The lid as SolidCraft has it after the user cut it shorter, its holes gone. */
  const shorter = [
    [
      [0, 0],
      [100, 0],
      [100, 40],
      [0, 40],
    ],
  ] as const;
  const size = (width: number, height: number) => ({
    area: width * height,
    holes: 0,
    box: { x: 0, y: 0, width, height },
    pieces: 1,
  });
  const read: ReadBack = {
    parts: [
      { id: "bottom", name: "Bottom", change: "same", deviation: 0 },
      {
        id: "lid",
        name: "Lid",
        change: "changed",
        deviation: 20,
        after: size(100, 40),
        loops: shorter as never,
      },
      { id: "front", name: "Front", change: "gone" },
    ],
    added: [
      {
        name: "Peg",
        thickness: 3,
        loops: [
          [
            [0, 0],
            [20, 0],
            [20, 10],
            [0, 10],
          ],
        ],
        size: size(20, 10),
      },
    ],
    thickness: 3,
  };

  it("says what changed without the outlines, and changes nothing", async () => {
    const { space, call } = workspace(boxDocument(), { read });
    const answer = await call("read_from_solidcraft");
    assert.deepEqual(answer, {
      parts: [
        { id: "bottom", name: "Bottom", change: "same", deviation: 0 },
        {
          id: "lid",
          name: "Lid",
          change: "changed",
          deviation: 20,
          after: size(100, 40),
        },
        { id: "front", name: "Front", change: "gone" },
      ],
      added: [{ name: "Peg", thickness: 3, size: size(20, 10) }],
      thickness: 3,
    });
    assert.equal(space.history.steps.length, 0);
  });

  it("takes the changes into the plates in one step: the new outline, the new part on a plate of its own", async () => {
    const { space, call } = workspace(boxDocument(), { read });
    const answer = await call("read_from_solidcraft", { apply: true });
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Take over the changes from SolidCraft",
    );
    assert.equal(space.history.steps.length, 1);
    const document = space.history.document;
    const replaced = answer.replaced as { id: string; now: string }[];
    assert.deepEqual(
      replaced.map((each) => each.id),
      ["lid"],
    );
    // The lid's rectangle and its holes give way to one path, on the plate where it was.
    assert.equal(document.objects.lid, undefined);
    assert.equal(document.objects["hinge-1"], undefined);
    const lid = document.objects[replaced[0]?.now as string];
    assert.equal(lid?.name, "Lid");
    assert.equal(
      (lid as { d: string }).d,
      "M 120 10 L 220 10 L 220 50 L 120 50 Z",
    );
    // The peg on a new plate, named for SolidCraft.
    assert.equal(answer.plate, 2);
    assert.equal(document.plates, 2);
    assert.equal(document.plateNames?.[1], "SolidCraft");
    assert.deepEqual(
      (answer.made as { name: string }[]).map((each) => each.name),
      ["Peg"],
    );
    assert.deepEqual(answer.kept, []);
    assert.equal("loops" in ((answer.parts as object[])[1] ?? {}), false);
  });

  it("changes nothing where nothing changed", async () => {
    const same: ReadBack = {
      parts: read.parts.slice(0, 1),
      added: [],
      thickness: 3,
    };
    const { space, call } = workspace(boxDocument(), { read: same });
    const answer = await call("read_from_solidcraft", { apply: true });
    assert.deepEqual(answer, {
      parts: [read.parts[0]],
      added: [],
      replaced: [],
      made: [],
      kept: [],
    });
    assert.equal(space.history.steps.length, 0);
  });
});

describe("SolidCraft's work, from the chat, within the time that the agent waits", () => {
  /** A promise that ends when the test says. */
  function later<T>() {
    let resolve: (value: T) => void = () => {};
    const promise = new Promise<T>((yes) => {
      resolve = yes;
    });
    return { promise, resolve };
  }

  /** A workspace whose SolidCraft builds, views and reads back as the test lets it, its budget a few ms. */
  function slow(document: Document = boxDocument()) {
    const building = later<BuildResult>();
    const reading = later<ReadBack>();
    let work: SolidcraftWork | null = null;
    let builds = 0;
    const space: Workspace = {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      solidcraft: {
        budget: 20,
        busy: () => work,
        idle: async () => {},
        build: async () => {
          builds += 1;
          work = {
            kind: "build",
            started: Date.now(),
            done: 87,
            total: 156,
            part: "Rad 3",
            stage: null,
          };
          const built = await building.promise;
          work = null;
          return built;
        },
        view: async () => {
          throw new Error("no view");
        },
        readBack: () => reading.promise,
      },
    };
    const call = (name: string, args: Record<string, unknown> = {}) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Promise<Record<string, unknown>>;
    };
    return { space, call, building, reading, builds: () => builds };
  }

  it("answers a build that takes longer with how far it came, and its answer once it is done", async () => {
    const { call, building, builds } = slow();
    const first = await call("build_in_solidcraft");
    assert.equal(first.running, true);
    assert.equal(first.tool, "build_in_solidcraft");
    assert.equal(
      first.progress,
      "the build built 87 of 156 parts, the last Rad 3",
    );
    // Any other call of SolidCraft answers at once that it is busy.
    await assert.rejects(
      call("show_3d", { title: "Assembled" }),
      /SolidCraft is still busy with an earlier build_in_solidcraft \(for \d+ s: the build built 87 of 156 parts, the last Rad 3\)/,
    );
    await assert.rejects(call("read_from_solidcraft"), /still busy/);
    // Waiting for it takes the answer that the build gives, once.
    const waiting = call("wait_for_solidcraft");
    building.resolve(built(null, []));
    const answer = await waiting;
    assert.equal(answer.parts, 2);
    assert.deepEqual(answer.problems, []);
    assert.equal(builds(), 1);
    assert.deepEqual(await call("wait_for_solidcraft"), {
      running: false,
      note: "SolidCraft does nothing for the chat.",
    });
  });

  it("gives assemble_parts its build as running, which wait_for_solidcraft waits for", async () => {
    const { call, building } = slow({
      ...assembledBox(),
      assembly: { parts: {} },
    });
    const assembled = (await call("assemble_parts", {
      solidcraft: true,
    })) as { solidcraft: { running?: boolean } };
    assert.equal(assembled.solidcraft.running, true);
    building.resolve(built(null, []));
    const answer = (await call("wait_for_solidcraft")) as { parts: number };
    assert.equal(answer.parts, 2);
  });

  it("assembles nothing where SolidCraft can't build it now, as the refusal says", async () => {
    const design = { ...assembledBox(), assembly: { parts: {} } };
    const busy = slow(design);
    const first = busy.call("build_in_solidcraft");
    await assert.rejects(
      busy.call("assemble_parts", { solidcraft: true }),
      /SolidCraft is still busy[^.]*, so this call didn't run\./,
    );
    assert.equal(busy.space.history.steps.length, 0);
    busy.building.resolve(built(null, []));
    await first;
    const without = workspace(design, null);
    await assert.rejects(
      without.call("assemble_parts", { solidcraft: true }),
      /starts SolidCraft/,
    );
    assert.equal(without.space.history.steps.length, 0);
  });

  it("takes no changes from SolidCraft into a design that changed while it read them", async () => {
    const { space, call, reading } = slow();
    const first = await call("read_from_solidcraft", { apply: true });
    assert.equal(first.running, true);
    // The user moves something meanwhile.
    space.history.commit({
      label: "Rename",
      author: { kind: "user" },
      operations: [
        { type: "update-object", id: "lid", patch: { name: "Top" } },
      ],
    });
    reading.resolve({ parts: [], added: [], thickness: 3 });
    await assert.rejects(
      call("wait_for_solidcraft"),
      /The design changed while SolidCraft read it back: call read_from_solidcraft again\./,
    );
  });

  it("waits for nothing without SolidCraft", async () => {
    const { call } = workspace(boxDocument(), null);
    await assert.rejects(call("wait_for_solidcraft"), /starts SolidCraft/);
  });
});
