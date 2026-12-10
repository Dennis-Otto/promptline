import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import {
  Nesting,
  type NestJob,
  type NestMessage,
  type NestThread,
} from "../src/main/nesting.ts";
import { History } from "../src/shared/document/history.ts";
import type { DrawObject, Id } from "../src/shared/document/model.ts";
import type {
  NestRequest,
  NestResult,
} from "../src/shared/document/nest-job.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { plateObjects, platesOf } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A square of a side at a place, cut. */
function square(id: Id, x: number, y: number, side: number): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
  } as DrawObject;
}

/** A drawing of 100 × 100 mm with squares of 45 mm far off the artboard. */
function workspace(count = 5, more: Partial<Workspace> = {}) {
  const welcome = welcomeDocument();
  const layer = welcome.layers[0]?.id as string;
  const drawing = applyAll(welcome, [
    { type: "set-artboard", artboard: { width: 100, height: 100 } },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    ...Array.from(
      { length: count },
      (_, index) =>
        ({
          type: "add-object",
          layer,
          index,
          object: square(`s${index}`, 300 + index * 50, 300, 45),
        }) as Operation,
    ),
  ]).document;
  const looks: (string | null)[] = [];
  const space: Workspace = {
    history: new History(drawing),
    client: "Test agent",
    changed: () => {},
    progress: (look) => looks.push(look ? look.kind : null),
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as
      | Record<string, unknown>
      | Promise<Record<string, unknown>>;
  };
  return { space, call, looks };
}

describe("plates from the chat", () => {
  it("nests what doesn't fit onto further plates, and lists them", async () => {
    const { space, call, looks } = workspace();
    const ids = ["s0", "s1", "s2", "s3", "s4"];
    const made = (await call("nest_objects", { ids, gap: 2, margin: 0 })) as {
      moved: string[];
      left: number;
      plates: number;
    };
    assert.equal(made.left, 0);
    assert.equal(made.plates, 2);
    assert.deepEqual([...made.moved].sort(), ids);
    // The window saw each way, and the end.
    assert.ok(looks.length > 2);
    assert.equal(looks.at(-1), null);
    const document = space.history.document;
    assert.equal(plateObjects(document, 0).length, 4);
    assert.equal(plateObjects(document, 1).length, 1);
    assert.match(
      space.history.steps.at(-1)?.label ?? "",
      /^Nest 5 part\(s\) onto 2 plates$/,
    );
    const listed = (await call("list_plates")) as {
      plates: { plate: number; objects: string[]; seconds: number }[];
    };
    assert.deepEqual(
      listed.plates.map((plate) => [plate.plate, plate.objects.length]),
      [
        [1, 4],
        [2, 1],
      ],
    );
    assert.ok((listed.plates[0]?.seconds ?? 0) > 0);
    // The document says how many plates there are, and where each object lies.
    const summary = (await call("get_document")) as {
      plates: number;
      layers: { objects: { id: string; plate?: number }[] }[];
    };
    assert.equal(summary.plates, 2);
    assert.deepEqual(
      summary.layers
        .flatMap((layer) => layer.objects)
        .map((object) => object.plate)
        .sort(),
      [1, 1, 1, 1, 2],
    );
  });

  it("keeps to the first plate where asked, and says what has no size", async () => {
    const { space, call } = workspace();
    const made = (await call("nest_objects", {
      ids: ["s0", "s1", "s2", "s3", "s4"],
      gap: 2,
      margin: 0,
      plates: false,
    })) as { left: number; plates: number };
    assert.equal(made.left, 1);
    assert.equal(made.plates, 1);
    assert.equal(platesOf(space.history.document), 1);
    // Nothing that fits moves nothing, and takes no step.
    const huge = workspace(0);
    huge.space.history.commit({
      label: "Add a huge square",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: huge.space.history.document.layers[0]?.id as string,
          index: 0,
          object: square("huge", 0, 0, 500),
        },
      ],
    });
    const steps = huge.space.history.steps.length;
    const none = (await huge.call("nest_objects", { ids: ["huge"] })) as {
      moved: string[];
      left: number;
    };
    assert.deepEqual(none.moved, []);
    assert.equal(none.left, 1);
    assert.equal(huge.space.history.steps.length, steps);
    // A text without letters has no size.
    huge.space.history.commit({
      label: "Write",
      author: { kind: "user" },
      operations: [
        {
          type: "add-object",
          layer: huge.space.history.document.layers[0]?.id as string,
          index: 0,
          object: {
            id: "words",
            kind: "text",
            name: "Words",
            transform: [1, 0, 0, 1, 10, 10],
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
            process: null,
            text: "Hi",
            fontFamily: "Inter",
            fontSize: 8,
          } as unknown as DrawObject,
        },
      ],
    });
    await assert.rejects(
      async () => huge.call("nest_objects", { ids: ["words"] }),
      /None of the objects has a size to nest/,
    );
  });

  it("says where each part went and the largest rest, and moves a group named as one", async () => {
    const { space, call } = workspace(3);
    space.history.commit({
      label: "Group",
      author: { kind: "user" },
      operations: [
        { type: "add-group", group: { id: "g", name: "Pair" } },
        { type: "update-object", id: "s0", patch: { group: "g" } },
        { type: "update-object", id: "s1", patch: { group: "g" } },
      ],
    });
    const made = (await call("nest_objects", {
      ids: ["Pair"],
      gap: 2,
      margin: 0,
    })) as {
      moved: string[];
      parts: {
        id: string;
        plate: number;
        x: number;
        y: number;
        degrees: number;
      }[];
      remnant: {
        plate: number;
        width: number;
        height: number;
        percent: number;
      } | null;
    };
    // The pair, 95 mm across, moves as one into the corner of the first plate.
    assert.deepEqual([...made.moved].sort(), ["s0", "s1"]);
    assert.deepEqual(made.parts, [
      { id: "g", plate: 1, x: 0, y: 0, degrees: 0 },
    ]);
    // Its objects named one by one nest each alone, as all are of one group.
    const each = (await call("nest_objects", {
      ids: ["s0", "s1"],
      gap: 2,
      margin: 0,
    })) as typeof made;
    assert.deepEqual(
      each.parts.map((part) => [part.id, part.plate, part.degrees]),
      [
        ["s0", 1, 0],
        ["s1", 1, 0],
      ],
    );
    assert.equal(each.remnant?.plate, 1);
    assert.equal(each.remnant?.width, 100);
    assert.ok((each.remnant?.percent ?? 0) > 50);
  });

  it("nests in the nestings of the app where it has them, and moves nothing where the user ended it", async () => {
    const asked: NestJob[] = [];
    const result: NestResult = {
      label: "Nest 2 part(s)",
      operations: [],
      plates: 1,
      left: 2,
      turned: 0,
      remnant: null,
      rest: null,
      placed: [],
    };
    const nesting: Nesting = new Nesting(() => {
      const listeners: ((message: NestMessage) => void)[] = [];
      return {
        postMessage: (job: NestJob) => {
          asked.push(job);
          setImmediate(() => {
            if (asked.length > 1) {
              // The user pressed Escape.
              nesting.cancel();
            } else {
              for (const listener of listeners) {
                listener({ type: "done", result });
              }
            }
          });
        },
        on: (event: string, listener: (message: NestMessage) => void) => {
          if (event === "message") {
            listeners.push(listener);
          }
        },
        terminate: () => {},
      } as NestThread;
    });
    const { space, call } = workspace(2, { nesting });
    const steps = space.history.steps.length;
    const made = (await call("nest_objects", {
      ids: ["s0", "s1"],
      turn: true,
      plates: false,
    })) as { left: number; remnant: unknown };
    assert.equal(made.left, 2);
    assert.equal(made.remnant, null);
    assert.equal(space.history.steps.length, steps);
    const [job] = asked as [NestRequest];
    assert.deepEqual(
      [job.parts, job.turn, job.limit, job.document],
      [[["s0"], ["s1"]], true, 1, space.history.document],
    );
    await assert.rejects(
      async () => call("nest_objects", { ids: ["s0"] }),
      /pressed Escape or the drawing changed/,
    );
  });

  it("adds a plate and removes an empty one, and says why not", async () => {
    const { space, call } = workspace();
    assert.deepEqual(await call("add_plate"), { plates: 2 });
    assert.equal(space.history.steps.at(-1)?.label, "Add plate 2");
    // The squares lie far to the right, on the last plate, and the first is empty.
    assert.throws(
      () => call("remove_plate", { plate: 2 }),
      /only an empty plate/,
    );
    assert.deepEqual(await call("remove_plate", { plate: 1 }), { plates: 1 });
    assert.throws(
      () => call("remove_plate", { plate: 1 }),
      /Plate 1 can't be removed/,
    );
    for (let plate = 1; plate < 50; plate += 1) {
      await call("add_plate");
    }
    assert.throws(() => call("add_plate"), /No plate can be added/);
  });

  it("names a plate, lists it with its name and takes the name away", async () => {
    const { space, call } = workspace();
    await call("add_plate");
    await call("add_plate");
    assert.deepEqual(
      await call("name_plate", { plate: 2, name: " Oak  for Anna " }),
      {
        names: ["", "Oak for Anna", ""],
      },
    );
    assert.equal(space.history.steps.at(-1)?.label, "Name plate 2");
    const steps = space.history.steps.length;
    // The same name again is no step.
    assert.deepEqual(
      await call("name_plate", { plate: 2, name: "Oak for Anna" }),
      {
        names: ["", "Oak for Anna", ""],
      },
    );
    assert.equal(space.history.steps.length, steps);
    const listed = (await call("list_plates")) as {
      plates: { plate: number; name?: string }[];
    };
    assert.deepEqual(
      listed.plates.map((plate) => [plate.plate, plate.name]),
      [
        [1, undefined],
        [2, "Oak for Anna"],
        [3, undefined],
      ],
    );
    assert.deepEqual(await call("name_plate", { plate: 2, name: "" }), {
      names: ["", "", ""],
    });
    assert.equal(space.history.steps.at(-1)?.label, "Take the name of plate 2");
    assert.equal("plateNames" in space.history.document, false);
    assert.throws(
      () => call("name_plate", { plate: 4, name: "Ash" }),
      /There is no plate 4: the drawing takes 3/,
    );
  });

  it("opens a plate in xTool Studio and saves the files, where the window does", async () => {
    const opened: number[] = [];
    const { call } = workspace(5, {
      openInXtool: async (plate) => {
        opened.push(plate);
        return true;
      },
      saveXtool: async () => 2,
    });
    await call("nest_objects", {
      ids: ["s0", "s1", "s2", "s3", "s4"],
      gap: 2,
      margin: 0,
    });
    assert.deepEqual(await call("open_in_xtool"), {
      opened: true,
      plate: 1,
      plates: 2,
    });
    assert.deepEqual(await call("open_in_xtool", { plate: 2 }), {
      opened: true,
      plate: 2,
      plates: 2,
    });
    assert.deepEqual(opened, [0, 1]);
    await assert.rejects(
      async () => call("open_in_xtool", { plate: 3 }),
      /takes 2 plate\(s\), so there is no plate 3/,
    );
    assert.deepEqual(await call("save_xtool_files"), { saved: 2 });
    const cancelled = workspace(1, { saveXtool: async () => null });
    assert.deepEqual(await cancelled.call("save_xtool_files"), {
      cancelled: true,
    });
    // A client without the window opens and saves nothing.
    const bare = workspace(1);
    await assert.rejects(
      async () => bare.call("open_in_xtool"),
      /only the window of Promptline/,
    );
    await assert.rejects(
      async () => bare.call("save_xtool_files"),
      /only the window of Promptline/,
    );
  });
});
