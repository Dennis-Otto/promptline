import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { BuildResult } from "../src/main/solidcraft/build.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import { TOPPER_DEFAULTS } from "../src/shared/document/letters.ts";
import {
  MECHANISM_DEFAULTS,
  minWeb,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

/** The tools with a workspace of a document, which notes what it offers and builds. */
function workspace(
  document: Document = createDocument(),
  more: Partial<Workspace> = {},
) {
  const offered: string[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    offerModel: (title) => offered.push(title),
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as {
      [key: string]: unknown;
      group: string;
    };
  };
  return { space, call, offered };
}

/** A path to cut, on the first layer, in a group where given. */
function withPath(
  document: Document,
  id: string,
  d: string,
  extra: Partial<DrawObject> = {},
): Document {
  return applyAll(document, [
    {
      type: "add-object",
      layer: "layer-1",
      index: document.layers[0]?.objects.length ?? 0,
      object: {
        id,
        kind: "path",
        name: id,
        d,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: "cut",
        ...extra,
      } as DrawObject,
    },
  ]).document;
}

describe("the hinges and locks for the chat", () => {
  it("adds each kind with its fits and the least web, and changes its numbers", () => {
    const { space, call } = workspace();
    const hinge = call("add_mechanism", { kind: "pin-hinge", thickness: 3 });
    assert.equal(space.history.document.groups?.[hinge.group]?.name, "Hinge 1");
    assert.equal((hinge.parts as string[]).length, 4);
    assert.deepEqual(hinge.marks, []);
    assert.equal(hinge.web, minWeb(3));
    assert.ok(
      (hinge.fits as { verdict: string }[]).every(
        (fit) => fit.verdict === "ok",
      ),
    );
    const lock = call("add_mechanism", {
      kind: "number-lock",
      thickness: 3,
      code: "42",
      x: 0,
      y: 200,
      name: "Safe",
      layer: "layer-1",
    });
    assert.equal(space.history.document.groups?.[lock.group]?.name, "Safe");
    // The digits of each disc, scored.
    assert.equal((lock.marks as string[]).length, 2);
    const latch = call("add_mechanism", {
      kind: "latch",
      thickness: 4,
      travel: 15,
    });
    assert.equal(
      space.history.document.groups?.[latch.group]?.mechanism?.kind,
      "latch",
    );
    // A new code makes a disc more.
    const changed = call("update_mechanism", { group: "Safe", code: "421" });
    assert.equal(
      (changed.parts as string[]).length,
      (lock.parts as string[]).length + 2,
    );
    const kept = space.history.document.groups?.[lock.group]?.mechanism;
    assert.equal(kept?.kind === "number-lock" && kept.code, "421");
    // Five knuckles of the hinge in place of three, on one pin all the same.
    const longer = call("update_mechanism", {
      group: hinge.group,
      knuckles: 5,
    });
    assert.equal((longer.parts as string[]).length, 6);
    assert.deepEqual(
      Object.values(space.history.document.objects)
        .filter((object) => object.group === hinge.group)
        .map((object) => object.id)
        .sort(),
      [...(longer.parts as string[])].sort(),
    );
  });

  it("refuses webs too thin, a fit that won't move, a name taken and a group without a kit", () => {
    const { call } = workspace();
    assert.throws(
      () =>
        call("add_mechanism", { kind: "pin-hinge", thickness: 3, radius: 2 }),
      /radius of .* mm at least/,
    );
    assert.throws(
      () =>
        call("add_mechanism", { kind: "latch", thickness: 3, clearance: 0 }),
      /tight.*Give it more play/,
    );
    call("add_mechanism", { kind: "latch", thickness: 3 });
    assert.throws(
      () =>
        call("add_mechanism", { kind: "latch", thickness: 3, name: "Latch 1" }),
      /belongs to another/,
    );
    assert.throws(
      () =>
        call("add_mechanism", { kind: "latch", thickness: 3, layer: "nope" }),
      DocumentError,
    );
    assert.throws(
      () => call("update_mechanism", { group: "Nothing" }),
      /no hinge, latch or lock Nothing/,
    );
    assert.throws(
      () => workspace().call("update_mechanism", { group: "Nothing" }),
      /no hinge, latch or lock Nothing/,
    );
    // A kit whose parts are all gone draws nothing again.
    const bare = workspace(
      applyAll(createDocument(), [
        {
          type: "add-group",
          group: { id: "m", name: "Bare", mechanism: MECHANISM_DEFAULTS.latch },
        },
      ]).document,
    );
    assert.throws(
      () => bare.call("update_mechanism", { group: "Bare", width: 12 }),
      /holds no mechanism with its parts/,
    );
  });

  it("cuts a living hinge into a part by its bend, of the thickness given or the drawing's", () => {
    const part = withPath(createDocument(), "lid", "M0 0 H120 V60 H0 Z");
    const { call } = workspace(part);
    const made = call("add_living_hinge", {
      id: "lid",
      radius: 10,
      angle: 90,
      thickness: 3,
    });
    assert.equal((made.slits as { height: number }).height, 60);
    // Tighter than the slits leave room for, which the agent then says.
    assert.equal(made.freeRadius, 23);
    assert.equal((made.slits as { type: string }).type, "hinge");
    assert.throws(
      () => call("add_living_hinge", { id: "lid", radius: 10, angle: 90 }),
      /give the thickness/,
    );
    const said = workspace({ ...part, assembly: { parts: {}, thickness: 4 } });
    const thick = said.call("add_living_hinge", {
      id: "lid",
      radius: 10,
      angle: 90,
      line: "across",
    });
    assert.ok((thick.length as number) > 18);
  });

  it("adds a box with a hinged lid, and takes the hinge away with the lid", () => {
    const { space, call } = workspace();
    const box = call("add_finger_box", {
      width: 100,
      depth: 80,
      height: 50,
      thickness: 3,
      hinged: true,
    });
    const kept = () => space.history.document.groups?.[box.group]?.box;
    assert.equal(kept()?.lid, true);
    assert.equal(kept()?.hinged, true);
    call("update_box", { group: box.group, lid: false });
    assert.equal(kept()?.lid, false);
    assert.equal(kept()?.hinged, false);
    call("update_box", { group: box.group, hinged: true });
    assert.equal(kept()?.lid, true);
  });
});

describe("what the chat makes to be cut out", () => {
  /** A new drawing as the window starts it: a layer that cuts below one that engraves. */
  const started = () => {
    const document = createDocument();
    const [first] = document.layers;
    assert.ok(first);
    return applyAll(document, [
      { type: "update-layer", id: first.id, patch: { process: "cut" } },
      {
        type: "add-layer",
        index: 1,
        layer: { ...first, id: "engrave", process: "engrave-vector" },
      },
    ]).document;
  };
  const MADE: [string, Record<string, unknown>][] = [
    ["add_finger_box", { width: 100, depth: 80, height: 50, thickness: 3 }],
    ["add_mechanism", { kind: "latch", thickness: 3 }],
    ["add_part", { type: "gear" }],
    ["add_shape", { kind: "hinge", x: 0, y: 0 }],
  ];

  it("goes onto the layer that cuts, whose power, speed and kerf hold for it", () => {
    for (const [tool, args] of MADE) {
      const { space, call } = workspace(started());
      call(tool, args);
      const [cut, engrave] = space.history.document.layers;
      assert.ok(cut && cut.objects.length > 0, tool);
      assert.deepEqual(engrave?.objects, [], tool);
      // What is drawn by hand goes on top, as before, and a layer named holds.
      call("add_shape", { kind: "rect", x: 0, y: 0, width: 5, height: 5 });
      assert.equal(space.history.document.layers[1]?.objects.length, 1);
      const named = workspace(started());
      named.call(tool, { ...args, layer: "engrave" });
      assert.deepEqual(named.space.history.document.layers[0]?.objects, []);
    }
  });

  it("is cut all the same where no open layer cuts, a hinge too", () => {
    const { space, call } = workspace(
      applyAll(started(), [
        { type: "update-layer", id: "layer-1", patch: { locked: true } },
      ]).document,
    );
    const { id } = call("add_shape", { kind: "hinge", x: 0, y: 0 });
    const hinge = space.history.document.objects[id as string];
    assert.deepEqual(space.history.document.layers[1]?.objects, [id]);
    assert.equal(hinge?.process, "cut");
    assert.equal(hinge?.style.stroke, "#e03131");
  });
});

describe("stretching a path for the chat", () => {
  /** A topper of two stakes, 100 mm wide, its letters 30 mm high and its stakes 80 mm long. */
  function topper(): Document {
    const document = applyAll(createDocument(), [
      {
        type: "add-group",
        group: {
          id: "t",
          name: "Anna",
          topper: { ...TOPPER_DEFAULTS, text: "Anna", fontFamily: "Inter" },
        },
      },
    ]).document;
    return withPath(
      document,
      "shape",
      "M0 0 H100 V30 H80 V110 H70 V30 H30 V110 H20 V30 H0 Z",
      { group: "t" },
    );
  }

  it("lengthens the stakes of a topper and keeps its numbers, or drops them elsewhere", () => {
    const { space, call } = workspace(topper());
    const longer = call("stretch_path", { id: "Anna", by: 20 });
    assert.deepEqual(longer.length, { before: 110, after: 130 });
    assert.deepEqual(longer.topper, { stakeLength: 100 });
    assert.equal(space.history.document.groups?.t?.topper?.stakeLength, 100);
    const across = call("stretch_path", {
      id: "shape",
      by: -10,
      direction: "across",
      at: 50,
    });
    assert.equal(across.topper, null);
    const plain = workspace(
      withPath(createDocument(), "bar", "M0 0 H100 V10 H0 Z"),
    );
    assert.equal(
      plain.call("stretch_path", { id: "bar", by: 10, direction: "across" })
        .topper,
      undefined,
    );
  });

  it("refuses more than one path", () => {
    const grouped = applyAll(createDocument(), [
      { type: "add-group", group: { id: "g", name: "Two" } },
    ]).document;
    const { call } = workspace(
      withPath(
        withPath(grouped, "a", "M0 0 H10 V10 H0 Z", { group: "g" }),
        "b",
        "M20 0 H30 V10 H20 Z",
        { group: "g" },
      ),
    );
    assert.throws(
      () => call("stretch_path", { id: "Two", by: 5 }),
      /names 2 objects/,
    );
  });
});

describe("scaling with the slots kept, for the chat", () => {
  const plate = "M0 0 H48.5 V30 H51.5 V0 H100 V60 H0 Z";

  it("scales by the drawing's thickness or one given, and as transform_objects does", () => {
    const document = withPath(createDocument(), "card", plate);
    const said = workspace({
      ...document,
      assembly: { parts: {}, thickness: 3 },
    });
    const half = said.call("scale_keeping_slots", {
      ids: ["card"],
      scale: 0.5,
    });
    assert.equal(half.slots, 1);
    assert.equal(half.thickness, 3);
    const given = workspace(document);
    const kept = given.call("transform_objects", {
      ids: ["card"],
      width: 200,
      keep_slots: true,
      thickness: 3,
      fit: 0.2,
    });
    assert.equal(kept.thickness, 3);
    assert.throws(
      () =>
        workspace(document).call("scale_keeping_slots", {
          ids: ["card"],
          scale: 2,
        }),
      /give the thickness/,
    );
    assert.throws(
      () =>
        given.call("transform_objects", {
          ids: ["card"],
          scale: 2,
          rotate: 90,
          keep_slots: true,
          thickness: 3,
        }),
      /keep_slots goes with a size alone/,
    );
    assert.throws(
      () =>
        given.call("transform_objects", {
          ids: ["card"],
          scale: 2,
          mirror: "both",
          keep_slots: true,
          thickness: 3,
        }),
      /size alone/,
    );
    assert.throws(
      () =>
        given.call("transform_objects", {
          ids: ["card"],
          scale: 2,
          point: { x: 0, y: 0 },
          keep_slots: true,
          thickness: 3,
        }),
      /size alone/,
    );
  });
});

describe("assembling for the chat", () => {
  /** A built model, as SolidCraft's window gives it. */
  const built: BuildResult = {
    parts: 27,
    rebuilt: 27,
    kept: 0,
    incremental: false,
    thickness: 3,
    assembled: true,
    file: "/projects/Box.sc",
    spared: null,
    refused: [],
    problems: [{ kind: "body-missing", part: "Lid" }],
    picture: null,
    views: [],
    joints: [],
  };

  function kitBox() {
    const { space, call, offered } = workspace();
    call("add_finger_box", {
      width: 120,
      depth: 90,
      height: 70,
      thickness: 3,
      outer: true,
      hinged: true,
    });
    call("add_mechanism", { kind: "pin-hinge", thickness: 3, y: 200 });
    call("add_mechanism", { kind: "latch", thickness: 3, y: 300 });
    return { space, call, offered };
  }

  it("puts a box and its kits together in one step, offers the view, and says what moves", async () => {
    const { space, call, offered } = kitBox();
    const done = (await call("assemble_parts", {
      on: [{ kit: "Latch 1", box: "Box 1" }],
      title: "Rätselbox",
    })) as Record<string, unknown>;
    assert.deepEqual(offered, ["Rätselbox"]);
    assert.equal(done.thickness, 3);
    assert.deepEqual(done.joints, ["Hinge 1 lid", "Latch 1"]);
    assert.deepEqual(done.moves, []);
    assert.deepEqual(done.wrong, []);
    assert.equal((done.model as { assembled: boolean }).assembled, true);
    const assembly = space.history.document.assembly;
    assert.equal(assembly?.thickness, 3);
    assert.equal(Object.keys(assembly?.parts ?? {}).length, 16);
    // A kit on its own, at the thickness that the assembly says.
    const alone = (await call("assemble_parts", {
      on: [{ kit: "Hinge 1", box: null }],
    })) as unknown as { groups: { name: string; on?: string }[] };
    assert.equal(
      alone.groups.find((group) => group.name === "Hinge 1")?.on,
      undefined,
    );
    assert.deepEqual(offered, ["Rätselbox", "The parts assembled"]);
  });

  it("assembles in the thread of the work, and leaves a design alone that changed meanwhile", async () => {
    const { space } = kitBox();
    const asked: string[] = [];
    const busy = workspace(space.history.document, {
      history: space.history,
      work: {
        run: async (job, input) => {
          asked.push(job);
          space.history.undo();
          return inlineWork.run(job, input);
        },
      },
    });
    await assert.rejects(
      async () => busy.call("assemble_parts", {}),
      /The design changed while its parts were put together, so nothing changed/,
    );
    assert.deepEqual(asked, ["assemble"]);
    assert.equal(space.history.document.assembly, undefined);
  });

  it("builds it in SolidCraft where asked, and refuses without SolidCraft, a kit or box unknown, or no parts", async () => {
    const { space, call } = kitBox();
    const asked: Document[] = [];
    const withSolid = workspace(space.history.document, {
      solidcraft: {
        build: async (shown: Document) => {
          asked.push(shown);
          return built;
        },
        view: async () => {
          throw new Error("no view");
        },
        readBack: async () => {
          throw new Error("no read");
        },
      },
    });
    const done = (await withSolid.call("assemble_parts", {
      solidcraft: true,
    })) as unknown as { solidcraft: { problems: string[]; file: string } };
    assert.equal(asked.length, 1);
    assert.equal(done.solidcraft.file, "/projects/Box.sc");
    assert.equal(done.solidcraft.problems.length, 1);
    await assert.rejects(
      async () => call("assemble_parts", { solidcraft: true }),
      /starts SolidCraft/,
    );
    await assert.rejects(
      async () => call("assemble_parts", { on: [{ kit: "Box 1", box: null }] }),
      /no hinge, latch or lock Box 1/,
    );
    await assert.rejects(
      async () =>
        call("assemble_parts", { on: [{ kit: "Hinge 1", box: "Hinge 1" }] }),
      /no box Hinge 1/,
    );
    await assert.rejects(
      async () => workspace().call("assemble_parts", {}),
      /cuts no part/,
    );
    // A drawing without any group has no kit either.
    await assert.rejects(
      async () =>
        workspace().call("assemble_parts", { on: [{ kit: "Hinge 1" }] }),
      /no hinge, latch or lock Hinge 1/,
    );
    // Without a box or a kit and without a material: the thickness that the 3D view shows.
    const plain = workspace(
      withPath(createDocument(), "a", "M0 0 H10 V10 H0 Z"),
      {
        offerModel: undefined,
      },
    );
    const flat = (await plain.call("assemble_parts", {})) as unknown as {
      thickness: number;
    };
    assert.equal(flat.thickness, 3);
  });
});
