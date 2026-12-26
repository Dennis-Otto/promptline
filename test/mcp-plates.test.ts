import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LISTED_PLATE_OBJECTS } from "../src/main/mcp/plate-tools.ts";
import { plateNamed } from "../src/main/mcp/tool-help.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  Nesting,
  type NestJob,
  type NestMessage,
  type NestThread,
} from "../src/main/nesting.ts";
import { type Bed, bedOnPlate } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import {
  bedPlate,
  type DrawObject,
  type Id,
} from "../src/shared/document/model.ts";
import type {
  NestRequest,
  NestResult,
} from "../src/shared/document/nest-job.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  plateLeft,
  plateObjects,
  platesOf,
  plateTop,
} from "../src/shared/document/plates.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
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

describe("the plates of a large drawing", () => {
  it("list the first ids of a plate of many objects, and all of one plate asked for", async () => {
    const count = LISTED_PLATE_OBJECTS + 5;
    const { space, call } = workspace(0);
    const layer = space.history.document.layers[0]?.id as string;
    space.history.commit({
      label: "Many",
      author: { kind: "user" },
      operations: Array.from(
        { length: count },
        (_, index) =>
          ({
            type: "add-object",
            layer,
            index,
            object: square(
              `m${index}`,
              (index % 15) * 6,
              Math.floor(index / 15) * 6,
              1,
            ),
          }) as Operation,
      ),
    });
    const all = (await call("list_plates")) as {
      plates: { objects: string[]; objectCount?: number; more?: string }[];
    };
    const [first] = all.plates;
    assert.equal(first?.objects.length, LISTED_PLATE_OBJECTS);
    assert.equal(first?.objectCount, count);
    assert.match(first?.more ?? "", /list_plates with plate 1 lists all/);
    const one = (await call("list_plates", { plate: 1 })) as {
      plates: { objects: string[]; objectCount?: number }[];
    };
    assert.equal(one.plates.length, 1);
    assert.equal(one.plates[0]?.objects.length, count);
    assert.equal(one.plates[0]?.objectCount, undefined);
    assert.throws(() => call("list_plates", { plate: 3 }), /no plate 3/);
  });
});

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

  it("nests onto one plate, the plates before it left as they are", async () => {
    const { space, call } = workspace();
    const ids = ["s0", "s1", "s2", "s3", "s4"];
    await call("nest_objects", { ids, gap: 2, margin: 0 });
    const first = plateObjects(space.history.document, 0);
    assert.equal(first.length, 4);
    // Three more squares, nested onto the second plate alone, by its number.
    space.history.commit({
      label: "Add squares",
      author: { kind: "user" },
      operations: ["t0", "t1", "t2", "t3"].map(
        (id, index) =>
          ({
            type: "add-object",
            layer: space.history.document.layers[0]?.id as string,
            index: 0,
            object: square(id, 600 + index * 50, 600, 45),
          }) as Operation,
      ),
    });
    const made = (await call("nest_objects", {
      ids: ["t0", "t1", "t2", "t3", "s4"],
      gap: 2,
      margin: 0,
      plate: 2,
      plates: false,
    })) as { left: number; parts: { plate: number }[] };
    const document = space.history.document;
    assert.deepEqual(plateObjects(document, 0), first);
    assert.equal(made.left, 1);
    assert.deepEqual(
      made.parts.map((part) => part.plate),
      [2, 2, 2, 2],
    );
    // The part that no longer fits stays where it lay.
    assert.deepEqual(
      ["t0", "t1", "t2", "t3", "s4"].filter((id) =>
        plateObjects(document, 1).includes(id),
      ),
      ["t0", "t1", "t2", "t3", "s4"],
    );
    // By its name the same, and onto the plates after it where it is full.
    await call("name_plate", { plate: 2, name: "Rest" });
    const onward = (await call("nest_objects", {
      ids: ["t0", "t1", "t2", "t3", "s4"],
      gap: 2,
      margin: 0,
      plate: "rest",
    })) as { left: number; plates: number };
    assert.equal(onward.left, 0);
    assert.equal(onward.plates, 3);
    assert.deepEqual(plateObjects(space.history.document, 0), first);
    await assert.rejects(
      async () => call("nest_objects", { ids, plate: 9 }),
      /There is no plate 9/,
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

  it("leaves the parts of a plate of two sides where their back is engraved onto them", async () => {
    const { space, call } = workspace(3);
    await call("nest_objects", { ids: ["s0", "s1"], gap: 2, margin: 0 });
    await call("set_plate_back", { plate: 1 });
    const made = (await call("nest_objects", {
      ids: ["s0", "s1", "s2"],
      gap: 2,
      margin: 0,
    })) as { moved: string[]; kept?: number; left: number };
    assert.deepEqual([made.moved, made.kept, made.left], [["s2"], 2, 0]);
    const document = space.history.document;
    assert.deepEqual(plateObjects(document, 0).sort(), ["s0", "s1"]);
    assert.deepEqual(plateObjects(document, 2), ["s2"]);
    await assert.rejects(
      async () => call("nest_objects", { ids: ["s0"] }),
      /plate of two sides, which keeps its parts/,
    );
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
      gap: 2,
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
    const parts: (readonly string[] | undefined)[] = [];
    const anyways: (boolean | undefined)[] = [];
    const { call, space } = workspace(5, {
      openInXtool: async (plate, ids, _print, anyway) => {
        opened.push(plate);
        parts.push(ids);
        anyways.push(anyway);
        return { tab: `Plate ${plate + 1}` };
      },
      saveXtool: async (anyway) => {
        anyways.push(anyway);
        return 2;
      },
      said: (words) => words === "stelle ich selbst ein",
    });
    await call("nest_objects", {
      ids: ["s0", "s1", "s2", "s3", "s4"],
      gap: 2,
      margin: 0,
    });
    // Without a material nothing has power and speed: it says which layers and what to
    // choose, and goes on where the user said that they set them in xTool Studio.
    const name = space.history.document.layers[0]?.name as string;
    for (const tool of ["open_in_xtool", "save_xtool_files"]) {
      await assert.rejects(
        async () => call(tool),
        (error: Error) =>
          error.message.includes(`: ${name} (`) &&
          /The drawing names no material: ask the user which one lies on the bed .* give those words as without_values\.$/.test(
            error.message,
          ),
      );
      await assert.rejects(
        async () => call(tool, { without_values: "egal" }),
        /The user didn't write "egal" in the chat\.$/,
      );
      await call(tool, { without_values: "stelle ich selbst ein" });
    }
    assert.deepEqual(anyways, [true, true]);
    space.history.commit({
      label: "Material",
      author: { kind: "user" },
      operations: [
        {
          type: "set-material",
          material: { id: "poplar-3", name: "Poplar" },
        },
      ],
    });
    await assert.rejects(
      async () => call("open_in_xtool"),
      /The drawing's material, Poplar, gave them none: set_material with it again/,
    );
    for (const { id } of space.history.document.layers) {
      await call("update_layer", {
        id,
        laser: { power: 60, speed: 10, passes: 1 },
      });
    }
    opened.length = 0;
    parts.length = 0;
    assert.deepEqual(await call("open_in_xtool"), {
      opened: true,
      plate: 1,
      plates: 2,
      tab: "Plate 1",
    });
    assert.equal(anyways.at(-1), false);
    assert.deepEqual(await call("open_in_xtool", { plate: 2 }), {
      opened: true,
      plate: 2,
      plates: 2,
      tab: "Plate 2",
    });
    assert.deepEqual(opened, [0, 1]);
    await assert.rejects(
      async () => call("open_in_xtool", { plate: 3 }),
      /There is no plate 3: the drawing takes 2/,
    );
    // Objects of one plate alone, on the plate that they lie on.
    assert.deepEqual(await call("open_in_xtool", { ids: ["s4"] }), {
      opened: true,
      plate: 2,
      plates: 2,
      objects: 1,
      tab: "Plate 2",
    });
    assert.deepEqual(
      await call("open_in_xtool", { ids: ["s0", "s1"], plate: 1 }),
      { opened: true, plate: 1, plates: 2, objects: 2, tab: "Plate 1" },
    );
    assert.deepEqual(parts.slice(2), [["s4"], ["s0", "s1"]]);
    // What the check calls an error is said with it: of the plate, or of what opens alone.
    space.history.commit({
      label: "Move beyond the edge",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "s0",
          patch: { transform: [1, 0, 0, 1, -40, 5] },
        },
      ],
    });
    const wrong = {
      errors: [{ kind: "outside", objects: "s0" }],
      say: "The check calls this an error on what just opened. Tell the user before they start the machine, fix it, or have them say that it is meant so, and open it again: check_document gives the places.",
    };
    assert.deepEqual((await call("open_in_xtool")).beforeStart, wrong);
    assert.deepEqual(
      (await call("open_in_xtool", { ids: ["s0"] })).beforeStart,
      wrong,
    );
    // By the machines and the bed of the settings too, as check_document.
    Object.assign(space, { machines: () => [], bedCell: () => 8 });
    assert.deepEqual((await call("open_in_xtool")).beforeStart, wrong);
    for (const right of [{ ids: ["s1"] }, { plate: 2 }]) {
      assert.equal(
        "beforeStart" in (await call("open_in_xtool", right)),
        false,
      );
    }
    await assert.rejects(
      async () => call("open_in_xtool", { ids: ["s0", "s4"] }),
      /lie on plate\(s\) 1, 2: each plate is a job of its own/,
    );
    await assert.rejects(
      async () => call("open_in_xtool", { ids: ["s0"], plate: 2 }),
      /lie on plate\(s\) 1/,
    );
    space.history.commit({
      label: "Hide",
      author: { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: space.history.document.layers[0]?.id as string,
          patch: { visible: false },
        },
      ],
    });
    await assert.rejects(
      async () => call("open_in_xtool", { ids: ["s0"] }),
      /s0 lie\(s\) on a hidden layer, which xTool Studio doesn't get/,
    );
    assert.deepEqual(await call("save_xtool_files"), { saved: 2 });
    const cancelled = workspace(0, { saveXtool: async () => null });
    assert.deepEqual(await cancelled.call("save_xtool_files"), {
      cancelled: true,
    });
    // On the bed of a machine too.
    cancelled.call("set_artboard", { machine: "x1" });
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

/** A photo of the bed of 100 × 100 mm, at the corner of the plate that it lies under. */
const BED: Bed = {
  shown: true,
  kept: false,
  photo: {
    src: "data:image/png;base64,AAAA",
    x: -5,
    y: -5,
    width: 110,
    height: 110,
    taken: "2026-12-13T12:00:00Z",
    camera: "far",
    thickness: 3,
  },
  zone: [],
  pieces: [],
  holders: [],
  heights: [{ x: 50, y: 50, height: 49.3 }],
};

/** A workspace of three plates, the second named Oak, whose window shows a plate and follows the agent. */
function threePlates(more: Partial<Workspace> = {}) {
  let plate = 0;
  const shows: number[] = [];
  const made = workspace(0, {
    shownPlate: () => plate,
    showPlate: (at) => {
      plate = at;
      shows.push(at);
    },
    ...more,
  });
  made.space.history.commit({
    label: "Three plates",
    author: { kind: "user" },
    operations: [{ type: "set-plates", plates: 3, names: ["", "Oak", ""] }],
  });
  return { ...made, shows, shown: () => plate };
}

describe("the plate that the window shows, from the chat", () => {
  it("shows a plate by its number or name, as a click does, and the tools say which shows", async () => {
    const { space, call, shows, shown } = threePlates();
    const document = space.history.document;
    // The window shows the first plate, which the list and the document say.
    const before = (await call("list_plates")) as { shown: number };
    assert.equal(before.shown, 1);
    assert.equal(
      ((await call("get_document")) as { shownPlate: number }).shownPlate,
      1,
    );
    // By its number: the window glides to it, and the tool says where it lies.
    const steps = space.history.steps.length;
    assert.deepEqual(await call("show_plate", { plate: 3 }), {
      plate: 3,
      x: plateLeft(document, 2),
      y: plateTop(document, 2),
      width: 100,
      height: 100,
      seconds: 0,
      objectCount: 0,
      plates: 3,
    });
    assert.deepEqual(shows, [2]);
    // Without a photo of the bed, the drawing takes no step.
    assert.equal(space.history.steps.length, steps);
    // By its name, case and spaces aside, and by its number written as words would.
    assert.deepEqual(
      ((await call("show_plate", { plate: " oak " })) as { name: string }).name,
      "Oak",
    );
    assert.equal(
      ((await call("show_plate", { plate: "1" })) as { plate: number }).plate,
      1,
    );
    assert.deepEqual(shows, [2, 1, 0]);
    await call("show_plate", { plate: 2 });
    const listed = (await call("list_plates")) as {
      shown: number;
      plates: { plate: number; name?: string }[];
    };
    assert.equal(listed.shown, 2);
    assert.equal(listed.plates[1]?.name, "Oak");
    // The document says it too, in the summary of a large one as well.
    assert.equal(
      (
        (await call("get_document", { summary: true })) as {
          shownPlate: number;
        }
      ).shownPlate,
      2,
    );
    assert.equal(shown(), 1);
  });

  it("refuses a plate that the drawing doesn't take, with the plates that it does", async () => {
    const { space, call, shows } = threePlates();
    assert.throws(
      () => call("show_plate", { plate: 4 }),
      /There is no plate 4: the drawing takes 3, 1, 2 \(Oak\), 3\.$/,
    );
    assert.throws(
      () => call("show_plate", { plate: "Walnut" }),
      /There is no plate named Walnut: the drawing takes 3/,
    );
    assert.throws(() => call("show_plate", { plate: "0" }), /no plate 0/);
    // Two plates of one name: by its number.
    await call("name_plate", { plate: 3, name: "oak" });
    assert.throws(
      () => call("show_plate", { plate: "Oak" }),
      /2 plates are named Oak: plates 2, 3\. Name one by its number\./,
    );
    assert.deepEqual(shows, []);
    // The drafts of variants beside the artboard are no plates.
    const drafts = workspace(1, { showPlate: () => {} });
    drafts.space.history.commit({
      label: "Variants",
      author: { kind: "user" },
      operations: (
        startVariantsEdit(drafts.space.history.document, [], 2) as {
          operations: Operation[];
        }
      ).operations,
    });
    assert.throws(
      () => drafts.call("show_plate", { plate: 2 }),
      /no plate 2: the drawing takes 1, 1\. The drafts of the variants beside the artboard are no plates: pick_variant keeps one\./,
    );
    assert.equal(plateNamed(space.history.document, "3"), 2);
    // A name of digits alone, such as the size of a sheet, is a name before a number.
    space.history.commit({
      label: "Names",
      author: { kind: "user" },
      operations: [{ type: "set-plates", plates: 3, names: ["200", "1", ""] }],
    });
    const named = space.history.document;
    assert.deepEqual(
      ["200", "1", "3", 1].map((plate) => plateNamed(named, plate)),
      [0, 1, 2, 0],
    );
    assert.throws(() => plateNamed(named, "9"), /There is no plate 9: /);
    // A client without the window shows nothing.
    assert.throws(
      () => workspace(1).call("show_plate", { plate: 1 }),
      /only the window of Promptline/,
    );
  });

  it("moves the photo of the bed under the plate shown, as one step of the agent", async () => {
    const { space, call } = threePlates();
    space.history.commit({
      label: "Photo",
      author: { kind: "user" },
      operations: [{ type: "set-bed", bed: bedOnPlate(BED, 0) }],
    });
    await call("show_plate", { plate: 2 });
    assert.equal(bedPlate(space.history.document), 1);
    const last = space.history.steps.at(-1);
    assert.equal(last?.label, "Move the bed photo to plate 2");
    assert.equal(last?.author.kind, "agent");
    // The plate that it lies under already takes no step.
    const steps = space.history.steps.length;
    await call("show_plate", { plate: 2 });
    assert.equal(space.history.steps.length, steps);
  });

  it("opens the plate shown in xTool Studio unless another is named, and shows the one opened", async () => {
    const opened: number[] = [];
    const { call, shows } = threePlates({
      openInXtool: async (plate) => {
        opened.push(plate);
        return opened.length === 1
          ? { tab: "Box" }
          : opened.length === 2
            ? { tab: "Box (2)", earlier: "Box" }
            : null;
      },
    });
    await call("show_plate", { plate: "Oak" });
    assert.deepEqual(await call("open_in_xtool"), {
      opened: true,
      plate: 2,
      plates: 3,
      tab: "Box",
    });
    // A new state in a new tab of xTool Studio, which the agent tells the user once.
    assert.deepEqual(await call("open_in_xtool", { plate: 3 }), {
      opened: true,
      plate: 3,
      plates: 3,
      tab: "Box (2)",
      note: 'xTool Studio only brings the tab of a file that it has open to the front, as it was, so this state went into a new file, which opened in a new tab, "Box (2)". Tell the user once that the new state is in the tab "Box (2)", and that they may close the tab "Box" with the state before, where it is still open.',
    });
    // Nothing opened, such as where the user cancelled the save.
    assert.deepEqual(await call("open_in_xtool"), {
      opened: false,
      plate: 3,
      plates: 3,
      why: "Nothing opened: the user cancelled a question of the window, such as where to save a drawing that has no file yet, or a message there told them why. Say so in one sentence, and call this again only once the user asks for it.",
    });
    assert.deepEqual(opened, [1, 2, 2]);
    assert.deepEqual(shows, [1, 1, 2, 2]);
  });

  it("looks at the plate shown where render_preview names no place", async () => {
    const regions: unknown[] = [];
    const { space, call } = threePlates({
      picture: async (_document, _dpi, _look, view) => {
        regions.push(view?.region ?? null);
        return new Uint8Array([1]);
      },
    });
    const document = space.history.document;
    const first = (await call("render_preview")) as { text: string };
    assert.match(first.text, /^The artboard of /);
    await call("show_plate", { plate: 3 });
    const third = (await call("render_preview")) as { text: string };
    assert.match(third.text, /^Plate 3 of 100 × 100 mm at /);
    // A region of its own, or the zoom, still shows that.
    const region = { x: 1, y: 2, width: 30, height: 40 };
    const regionShown = (await call("render_preview", { region })) as {
      text: string;
    };
    assert.match(regionShown.text, /^The region from 1, 2 mm of 30 × 40 mm/);
    assert.deepEqual(regions, [
      null,
      {
        x: plateLeft(document, 2),
        y: plateTop(document, 2),
        width: 100,
        height: 100,
      },
      region,
    ]);
  });
});
