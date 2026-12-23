import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attachedFiles } from "../src/main/attached.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateCorner,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { platesOf } from "../src/shared/document/plates.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A square of a side at a place. */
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

/** Where the second plate of the X1 begins. */
const X1 = plateCorner({ width: 615, height: 320 }, 1)[0];

/** A drawing on the X1 with a part to cut and an engraving on it, and two plates. */
function drawing(): Document {
  const welcome = welcomeDocument();
  const [cut, engrave] = welcome.layers.map((layer) => layer.id) as [
    string,
    string,
  ];
  return applyAll(welcome, [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    { type: "update-layer", id: cut, patch: { process: "cut" } },
    { type: "update-layer", id: engrave, patch: { process: "engrave-vector" } },
    {
      type: "add-object",
      layer: cut,
      index: 0,
      object: square("lid", 100, 50, 60),
    },
    {
      type: "add-object",
      layer: engrave,
      index: 0,
      object: square("logo", 110, 60, 20),
    },
    { type: "set-plates", plates: 2, names: ["", "Print"] },
  ]).document;
}

function workspace(document = drawing(), more: Partial<Workspace> = {}) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...more,
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as
      | Record<string, unknown>
      | Promise<Record<string, unknown>>;
  };
  return { space, call };
}

describe("the chat's tool set_plate_machine", () => {
  it("makes a plate on another machine as one step, which list_plates then says", async () => {
    const { space, call } = workspace();
    const made = (await call("set_plate_machine", {
      plate: "print",
      machine: "o1",
    })) as {
      changed: boolean;
      plates: {
        plate: number;
        machine?: string;
        own?: true;
        height: number;
        objectCount: number;
      }[];
    };
    assert.equal(made.changed, true);
    // How many objects each plate holds, not their ids, which list_plates lists.
    assert.ok(
      made.plates.every(
        (plate) => Number.isInteger(plate.objectCount) && !("objects" in plate),
      ),
    );
    assert.deepEqual(
      made.plates.map((plate) => [
        plate.plate,
        plate.machine,
        plate.own,
        plate.height,
      ]),
      [
        [1, "x1", undefined, 320],
        [2, "o1", true, 420],
      ],
    );
    assert.equal(space.history.steps.length, 1);
    // The same again changes nothing, "" makes it the artboard's again.
    const again = (await call("set_plate_machine", {
      plate: 2,
      machine: "o1",
    })) as {
      changed: boolean;
    };
    assert.equal(again.changed, false);
    await call("set_plate_machine", { plate: 2, machine: "" });
    assert.equal(space.history.document.plateMachines, undefined);
    assert.throws(
      () => call("set_plate_machine", { plate: 1, machine: "o1" }),
      /set_artboard/,
    );
    assert.throws(
      () => call("set_plate_machine", { plate: 3, machine: "o1" }),
      /no plate 3/,
    );
  });
});

describe("the chat's tool set_plate_back", () => {
  it("gives a plate a back after it and says where the front's parts lie there, turned over", async () => {
    const { space, call } = workspace();
    const made = (await call("set_plate_back", { plate: 1 })) as Record<
      string,
      unknown
    >;
    assert.deepEqual(made, {
      front: 1,
      back: 2,
      flip: "sideways",
      align: "jig",
      blank: { x: 95, y: 45, width: 70, height: 70 },
      margin: 5,
      axis: [
        [130, 45],
        [130, 115],
      ],
      backCorner: { x: X1, y: 0 },
      turnedParts: [{ x: X1 + 100, y: 50, width: 60, height: 60 }],
    });
    // The plate named Print moved on to plate 3.
    assert.equal(platesOf(space.history.document), 3);
    assert.deepEqual(space.history.document.plateNames, ["", "", "Print"]);
    const listed = (await call("list_plates")) as {
      plates: {
        plate: number;
        side?: string;
        flip?: string;
        blank?: unknown;
      }[];
    };
    assert.deepEqual(
      listed.plates.map((plate) => plate.side),
      ["front", "back", undefined],
    );
    assert.deepEqual(listed.plates[1]?.blank, {
      x: 95,
      y: 45,
      width: 70,
      height: 70,
    });
    // How it turns, how it is found and its blank change; the blank given has no margin.
    const changed = (await call("set_plate_back", {
      plate: 1,
      flip: "upside-down",
      align: "frame",
      blank: { x: 0, y: 0, width: 200, height: 200 },
    })) as Record<string, unknown>;
    assert.equal(changed.flip, "upside-down");
    assert.equal(changed.align, "frame");
    assert.equal(changed.margin, undefined);
    assert.deepEqual(changed.axis, [
      [0, 100],
      [200, 100],
    ]);
    // The back itself is refused, and so is a plate of one side made one of one side.
    assert.throws(
      () => call("set_plate_back", { plate: 2 }),
      /back of plate 1/,
    );
    assert.throws(
      () => call("set_plate_back", { plate: 2, remove: true }),
      /back of plate 1/,
    );
    assert.throws(
      () => call("set_plate_back", { plate: 3, remove: true }),
      /one side already/,
    );
    // One side again: its empty plate goes.
    assert.deepEqual(await call("set_plate_back", { plate: 1, remove: true }), {
      plates: 2,
    });
    assert.equal(space.history.document.plateBacks, undefined);
  });

  it("says that the blank follows once the front makes something", async () => {
    const empty = applyAll(drawing(), [
      { type: "remove-object", id: "lid" },
      { type: "remove-object", id: "logo" },
    ]).document;
    const { call } = workspace(empty);
    const made = (await call("set_plate_back", { plate: 1 })) as {
      blank: unknown;
      axis: unknown;
      turnedParts: unknown[];
      note: string;
    };
    assert.equal(made.blank, null);
    assert.equal(made.axis, null);
    assert.deepEqual(made.turnedParts, []);
    assert.match(made.note, /front makes nothing/);
    // The plates are listed all the same, without a blank that isn't known yet.
    const listed = (await call("list_plates")) as {
      plates: { side?: string; flip?: string; blank?: unknown }[];
    };
    assert.deepEqual(
      listed.plates
        .slice(0, 2)
        .map((plate) => [plate.side, plate.flip, "blank" in plate]),
      [
        ["front", "sideways", false],
        ["back", "sideways", false],
      ],
    );
  });

  it("is refused on the O1", () => {
    const o1 = applyAll(drawing(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
    ]).document;
    const { call } = workspace(o1);
    assert.throws(() => call("set_plate_back", { plate: 1 }), /O1/);
  });
});

describe("the assembly guide of a drawing of two sides", () => {
  it("starts with a step for each blank to turn over, with its picture, in the guide's language", async () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    new DataView(png.buffer).setUint32(16, 60);
    new DataView(png.buffer).setUint32(20, 40);
    const photo = "/chat/5/Deckel.png";
    const attached = attachedFiles(() => png);
    attached.add(photo);
    const pages: string[] = [];
    const { call } = workspace(drawing(), {
      attachment: attached.read,
      offerGuide: async (html, name) => {
        pages.push(html);
        return `/chat/guides/${name}`;
      },
    });
    await call("set_plate_back", { plate: 1 });
    const made = await call("make_assembly_guide", {
      title: "Deckel",
      language: "de",
      steps: [{ text: "Deckel aufsetzen.", pictures: [photo] }],
    });
    assert.deepEqual(made, {
      file: "/chat/guides/Deckel.pdf",
      parts: 1,
      steps: 2,
      turns: 1,
    });
    assert.match(
      pages[0] ?? "",
      /<div class="progress">Schritt 1 von 2<\/div><div class="do"><p>Platte 1 lasern, die Vorderseite/,
    );
    assert.match(pages[0] ?? "", /festkleben/);
    assert.match(
      pages[0] ?? "",
      /<div class="progress">Schritt 2 von 2<\/div><div class="do"><p>Deckel aufsetzen/,
    );
    // A back whose front makes nothing yet has no step to turn it over.
    const empty = applyAll(drawing(), [
      { type: "remove-object", id: "lid" },
      { type: "remove-object", id: "logo" },
    ]).document;
    const bare = workspace(empty, {
      attachment: attached.read,
      offerGuide: async (_html, name) => `/chat/guides/${name}`,
    });
    await bare.call("set_plate_back", { plate: 1 });
    const plain = (await bare.call("make_assembly_guide", {
      title: "Leer",
      language: "en",
      steps: [{ text: "Nothing yet.", pictures: [photo] }],
    })) as { steps: number; turns?: number };
    assert.equal(plain.steps, 1);
    assert.equal(plain.turns, undefined);
  });
});
