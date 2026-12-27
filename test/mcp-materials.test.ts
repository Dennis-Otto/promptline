import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Bed } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import type { Document } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A picture of green felt, its grey changing a little from pixel to pixel. */
function feltPicture(width = 120, height = 80): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < width * height; at += 1) {
    const change = ((at * 7919) % 13) - 6;
    data.set([60 + change, 140 + change, 80 + change, 255], at * 4);
  }
  return { data, width, height };
}

const CODEC = {
  decode: () => feltPicture(),
  jpeg: () => new Uint8Array([1, 2, 3]),
};

const BED: Bed = {
  shown: true,
  kept: false,
  photo: {
    src: "data:image/jpeg;base64,AQID",
    x: 0,
    y: 0,
    width: 60,
    height: 40,
    taken: "2026-12-08T09:00:00.000Z",
    camera: "near",
    thickness: 3,
  },
};

function workspace(
  options: {
    library?: boolean;
    attachment?: boolean;
    document?: Document;
  } = {},
) {
  const store = new MaterialStore(null, CODEC);
  const space: Workspace = {
    history: new History(options.document ?? welcomeDocument()),
    client: "Test agent",
    changed: () => {},
    ...(options.library === false ? {} : { materials: store }),
    ...(options.attachment
      ? { attachment: (file: string) => new Uint8Array([file.length]) }
      : {}),
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, store, call };
}

const DARK = { power: 35, speed: 300, passes: 1 };

describe("the tools of the materials", () => {
  it("list the library and the drawing's material with the preset of each layer", () => {
    const { call } = workspace({ library: false });
    const listed = call("list_materials") as {
      materials: {
        id: string;
        own: boolean;
        processes: Record<string, unknown[]>;
      }[];
      drawing: unknown;
    };
    assert.equal(listed.materials.length, MATERIALS.length);
    assert.equal(listed.drawing, null);
    const plywood = listed.materials[0];
    assert.equal(plywood?.own, false);
    assert.deepEqual(plywood?.processes.cut?.[0], {
      preset: "standard",
      id: "standard",
      power: 60,
      speed: 12,
      passes: 1,
      kerf: 0.15,
    });
    // Slate has no cut; anodised aluminium neither.
    const slate = listed.materials.find((each) => each.id === "slate") as
      | { label?: unknown; processes: Record<string, unknown[]> }
      | undefined;
    assert.equal(slate?.processes.cut, undefined);
    // Each has the label of the window's pickers, which says the thickness once.
    assert.deepEqual(slate?.label, {
      en: "Slate · 5 mm",
      de: "Schiefer · 5 mm",
    });
    assert.deepEqual((plywood as { label?: unknown } | undefined)?.label, {
      en: "Birch plywood 3 mm",
      de: "Birkensperrholz 3 mm",
    });
  });

  it("set a material that no layer has values for as the drawing's alone, as the window does", () => {
    const { space, call } = workspace();
    const document = space.history.document;
    space.history.commit({
      label: "Only cuts",
      author: { kind: "user" },
      operations: document.layers.map((layer) => ({
        type: "update-layer" as const,
        id: layer.id,
        patch: { process: "cut" as const },
      })),
    });
    const layers = space.history.document.layers.map((layer) => layer.laser);
    assert.deepEqual(call("set_material", { material: "slate" }), {
      layers: [],
    });
    assert.deepEqual(space.history.document.material, {
      id: "slate",
      name: "Slate",
    });
    assert.deepEqual(
      space.history.document.layers.map((layer) => layer.laser),
      layers,
    );
    // One step, which one undo takes back.
    space.history.undo();
    assert.equal(space.history.document.material, undefined);
  });

  it("takes a material by its name too, and names those there are where none fits", () => {
    const { space, call } = workspace();
    call("set_material", { material: " schiefer " });
    assert.deepEqual(space.history.document.material, {
      id: "slate",
      name: "Slate",
    });
    assert.throws(
      () => call("set_material", { material: "oak-6" }),
      (error: Error) =>
        error.message.startsWith(
          "The library has no material oak-6. Its materials: ",
        ) && error.message.includes("slate (Slate)"),
    );
  });

  it("says where one of Promptline's materials was deleted from the library, and which are as thick", () => {
    const { store, call } = workspace();
    store.remove("plywood-6");
    assert.throws(
      () => call("set_material", { material: "plywood-6" }),
      (error: Error) =>
        error.message.startsWith(
          "The library has no material plywood-6. It is Promptline's plywood-6 (",
        ) &&
        error.message.includes(
          'bring back it alone with restore_materials and ids: ["plywood-6"], which leaves every other material as it is',
        ) &&
        /As thick, 6 mm: [^.]*poplar-6 \(/.test(error.message) &&
        !/As thick, 6 mm: [^.]*plywood-6/.test(error.message),
    );
    // Where none is as thick, the library alone.
    store.remove("slate");
    assert.throws(
      () => call("set_material", { material: "slate" }),
      (error: Error) =>
        error.message.includes("It is Promptline's slate (Slate)") &&
        !error.message.includes("As thick"),
    );
  });

  it("set the user's material, keep a layer's values as a preset and apply it to another layer", () => {
    const { space, store, call } = workspace();
    const added = call("add_material", {
      name: "Kork",
      thickness: 3,
      from: "plywood-3",
      laser: {
        cut: null,
        "engrave-vector": { power: 18, speed: 250, passes: 1 },
      },
    });
    assert.deepEqual(added, { id: "own-kork", name: "Kork" });
    const cork = store.find("own-kork");
    assert.equal(cork.laser.cut, undefined);
    assert.equal(cork.kerf, 0.15);
    assert.deepEqual(call("set_material", { material: "own-kork" }), {
      layers: ["engrave"],
    });
    assert.deepEqual(space.history.document.material, {
      id: "own-kork",
      name: "Kork",
    });
    call("update_layer", { id: "engrave", laser: DARK });
    assert.deepEqual(
      call("save_preset", { layer: "Engrave", name: "Dunkel" }),
      {
        material: "own-kork",
        process: "engrave-vector",
        module: "55@co2",
        preset: { id: "preset-1", name: "Dunkel" },
      },
    );
    // A second layer that engraves takes it by its name, as one step.
    space.history.commit({
      label: "Another layer",
      author: { kind: "user" },
      operations: [
        {
          type: "add-layer",
          layer: {
            id: "text",
            name: "Text",
            visible: true,
            locked: false,
            process: "engrave-vector",
            objects: [],
          },
          index: 2,
        },
      ],
    });
    const steps = space.history.steps.length;
    assert.deepEqual(
      call("apply_preset", { layers: ["text"], preset: "dunkel" }),
      {
        layers: 1,
      },
    );
    assert.equal(space.history.steps.length, steps + 1);
    assert.deepEqual(
      space.history.document.layers.find((each) => each.id === "text")?.laser,
      DARK,
    );
    const listed = call("list_materials") as {
      materials: {
        id: string;
        own: boolean;
        samples: number;
        processes: Record<string, { preset: string }[]>;
      }[];
      drawing: {
        id: string;
        inLibrary: boolean;
        layers: { id: string; preset: string | null }[];
      };
    };
    const own = listed.materials.at(-1);
    assert.equal(own?.own, true);
    assert.equal(own?.samples, 0);
    assert.deepEqual(
      own?.processes["engrave-vector"]?.map((each) => each.preset),
      ["standard", "Dunkel"],
    );
    assert.equal(listed.drawing.inLibrary, true);
    assert.deepEqual(listed.drawing.layers, [
      { id: "layer-1", process: "cut", preset: null },
      { id: "engrave", process: "engrave-vector", preset: "Dunkel" },
      { id: "text", process: "engrave-vector", preset: "Dunkel" },
    ]);
    call("apply_preset", { layers: ["Text"], preset: "Standard" });
    assert.equal(
      (
        call("list_materials") as {
          drawing: { layers: { id: string; preset: string | null }[] };
        }
      ).drawing.layers.at(-1)?.preset,
      "standard",
    );
    assert.equal(
      space.history.document.layers.find((each) => each.id === "text")?.laser
        ?.power,
      18,
    );
    // Renamed, then deleted.
    assert.deepEqual(
      call("rename_preset", {
        process: "engrave-vector",
        preset: "Dunkel",
        name: "Sehr dunkel",
      }),
      { renamed: "Dunkel", name: "Sehr dunkel" },
    );
    assert.throws(
      () =>
        call("rename_preset", {
          process: "engrave-vector",
          preset: "Sehr dunkel",
        }),
      /Give the new name/,
    );
    assert.throws(
      () =>
        call("rename_preset", {
          process: "engrave-vector",
          preset: "standard",
          name: "X",
        }),
      /no preset standard of the user's/,
    );
    assert.throws(
      () =>
        call("rename_preset", {
          process: "cut",
          preset: "Nothing",
          remove: true,
        }),
      /no preset Nothing of the user's for cut/,
    );
    assert.deepEqual(
      call("rename_preset", {
        process: "engrave-vector",
        preset: "preset-1",
        remove: true,
        material: "own-kork",
      }),
      { removed: "Sehr dunkel" },
    );
    assert.equal(store.find("own-kork").presets, undefined);
  });

  it("keep a preset for the module that ran it, and set no layer of another to it", () => {
    const { space, store, call } = workspace();
    call("set_material", { material: "plywood-3" });
    const cut = { power: 100, speed: 20, passes: 4 };
    call("update_layer", { id: "layer-1", module: "20@blue", laser: cut });
    assert.equal(
      call("save_preset", { layer: "layer-1", name: "Deep" }).module,
      "20@blue",
    );
    // Back on the CO2, the cut of the diode would burn it.
    call("update_layer", { id: "layer-1", module: null });
    assert.throws(
      () => call("apply_preset", { layers: ["layer-1"], preset: "deep" }),
      /The preset deep of Birch plywood 3 mm is for the Diode 20 W, and the CO₂ 55 W runs/,
    );
    // The same name for the CO2 is a preset of its own.
    call("update_layer", {
      id: "layer-1",
      laser: { power: 70, speed: 12, passes: 1 },
    });
    call("save_preset", { layer: "layer-1", name: "Deep" });
    assert.deepEqual(
      store
        .find("plywood-3")
        .presets?.cut?.map(({ id, name, module }) => [id, name, module]),
      [
        ["preset-1", "Deep", "20@blue"],
        ["preset-2", "Deep", "55@co2"],
      ],
    );
    call("apply_preset", { layers: ["layer-1"], preset: "Deep" });
    assert.equal(space.history.document.layers[0]?.laser?.power, 70);
    call("update_layer", { id: "layer-1", module: "20@blue" });
    call("apply_preset", { layers: ["layer-1"], preset: "Deep" });
    assert.deepEqual(space.history.document.layers[0]?.laser, cut);
    // The list names the module, and the chat takes one away by its id.
    const { materials } = call("list_materials") as {
      materials: {
        id: string;
        processes: Record<string, { preset: string; module?: string }[]>;
      }[];
    };
    assert.deepEqual(
      materials
        .find(({ id }) => id === "plywood-3")
        ?.processes.cut?.map(({ preset, module }) => [preset, module]),
      [
        ["standard", undefined],
        ["Deep", "20@blue"],
        ["Deep", "55@co2"],
      ],
    );
    call("rename_preset", {
      process: "cut",
      preset: "preset-1",
      remove: true,
    });
    assert.equal(store.find("plywood-3").presets?.cut?.length, 1);
  });

  it("say why a preset can't be kept or applied", () => {
    const { space, call } = workspace();
    assert.throws(
      () => call("save_preset", { layer: "engrave", name: "Dark" }),
      /no material yet/,
    );
    assert.throws(
      () => call("apply_preset", { layers: ["engrave"], preset: "Dark" }),
      /no material yet/,
    );
    call("set_material", { material: "plywood-3" });
    assert.throws(
      () => call("save_preset", { layer: "nothing", name: "Dark" }),
      /no layer nothing/,
    );
    space.history.commit({
      label: "Plain",
      author: { kind: "user" },
      operations: [
        { type: "update-layer", id: "engrave", patch: { laser: undefined } },
        { type: "update-layer", id: "layer-1", patch: { process: "none" } },
      ],
    });
    assert.throws(
      () => call("save_preset", { layer: "engrave", name: "Dark" }),
      /no values of the laser to keep/,
    );
    assert.throws(
      () => call("save_preset", { layer: "layer-1", name: "Dark" }),
      /no process of the laser/,
    );
    assert.throws(
      () => call("apply_preset", { layers: ["engrave"], preset: "Dark" }),
      /has no preset Dark for engrave-vector, the process of Engrave/,
    );
    assert.throws(
      () => call("set_material", { material: "own-nothing" }),
      /no material own-nothing\. Its materials: /,
    );
    // A drawing of a material that the library lacks, as from another computer.
    const { call: elsewhere } = workspace({
      document: {
        ...welcomeDocument(),
        material: { id: "own-oak", name: "Eiche" },
      },
    });
    assert.throws(
      () =>
        elsewhere("apply_preset", { layers: ["engrave"], preset: "standard" }),
      /material of the drawing, Eiche, isn't in the user's library/,
    );
    const listed = elsewhere("list_materials") as {
      drawing: { name: string; inLibrary: boolean; layers: unknown[] };
    };
    assert.deepEqual(listed.drawing, {
      id: "own-oak",
      name: "Eiche",
      inLibrary: false,
      layers: [],
    });
  });

  it("add, change, delete and restore materials", async () => {
    const { space, store, call } = workspace();
    assert.throws(
      () => call("add_material", { name: "Leer", thickness: 3 }),
      /values of one process at least/,
    );
    call("add_material", {
      name: "Filz",
      thickness: 2,
      kerf: 0.3,
      laser: { cut: { power: 30, speed: 20, passes: 1 } },
    });
    assert.equal(store.find("own-filz").kerf, 0.3);
    call("add_material", {
      name: "Pappe",
      thickness: 2,
      from: "slate",
      laser: { cut: { power: 30, speed: 20, passes: 1 } },
    });
    assert.equal("kerf" in store.find("own-pappe"), false);
    assert.deepEqual(
      call("update_material", {
        id: "own-filz",
        name: "Wollfilz",
        thickness: 3,
        laser: { score: { power: 10, speed: 100, passes: 1 }, cut: null },
      }),
      { id: "own-filz" },
    );
    const felt = store.find("own-filz");
    assert.deepEqual(felt.name, { en: "Wollfilz", de: "Wollfilz" });
    assert.equal(felt.thickness, 3);
    assert.equal(felt.kerf, 0.3);
    assert.deepEqual(Object.keys(felt.laser), ["score"]);
    call("update_material", { id: "own-filz", kerf: 0 });
    assert.equal("kerf" in store.find("own-filz"), false);
    call("update_material", { id: "own-filz", kerf: 0.2 });
    assert.equal(store.find("own-filz").kerf, 0.2);
    call("update_material", { id: "own-pappe" });
    assert.equal("kerf" in store.find("own-pappe"), false);
    // One of Promptline's keeps the change, until it is restored.
    call("update_material", { id: "slate", thickness: 6 });
    assert.deepEqual(call("remove_material", { id: "plywood-6" }), {
      removed: "plywood-6",
    });
    // One of the user's own goes for good, which they are asked before.
    await assert.rejects(
      call("remove_material", { id: "own-pappe" }) as unknown as Promise<void>,
      /they kept it/,
    );
    Object.assign(space, {
      confirmDelete: async (what: string) => what === "Pappe",
    });
    assert.deepEqual(await call("remove_material", { id: "own-pappe" }), {
      removed: "own-pappe",
    });
    // The one that the user works with comes back alone, by its name too.
    call("remove_material", { id: "acrylic-3" });
    assert.deepEqual(
      call("restore_materials", { ids: [" acrylglas gegossen 3 mm"] }),
      { restored: ["acrylic-3"], materials: MATERIALS.length },
    );
    assert.equal(store.find("slate").thickness, 6);
    assert.throws(() => store.find("plywood-6"), /no material plywood-6/);
    assert.throws(
      () => call("restore_materials", { ids: ["own-filz"] }),
      /own-filz is none of Promptline's materials: plywood-3, /,
    );
    assert.deepEqual(call("restore_materials"), {
      materials: MATERIALS.length + 1,
    });
    assert.equal(store.find("slate").thickness, 5);
  });

  it("keep example photos from the photo of the bed and from a picture of the chat", () => {
    const { space, store, call } = workspace({ attachment: true });
    space.history.commit({
      label: "Photo",
      author: { kind: "user" },
      operations: [{ type: "set-bed", bed: BED }],
    });
    assert.deepEqual(
      call("add_material_sample", {
        material: "slate",
        x: 5,
        y: 5,
        width: 30,
        height: 20,
      }),
      { material: "slate", samples: 1 },
    );
    assert.throws(
      () => call("add_material_sample", { material: "slate", x: 5 }),
      /by x, y, width and height together, or none of them/,
    );
    // By its name too, as every tool of the materials takes it.
    assert.deepEqual(call("add_material_sample", { material: "Slate" }), {
      material: "slate",
      samples: 2,
    });
    assert.deepEqual(
      call("add_material_sample", { material: "slate", file: "felt.png" }),
      { material: "slate", samples: 3 },
    );
    assert.deepEqual(
      store.find("slate").samples?.map((each) => each.source),
      ["bed", "bed", "file"],
    );
    const listed = call("list_materials") as {
      materials: { id: string; samples: number }[];
    };
    assert.equal(
      listed.materials.find((each) => each.id === "slate")?.samples,
      3,
    );
    // remove deletes one by its number, the oldest first, as its button does.
    assert.deepEqual(
      call("add_material_sample", { material: "slate", remove: 2 }),
      {
        material: "slate",
        samples: 2,
      },
    );
    assert.deepEqual(
      store.find("slate").samples?.map((each) => each.source),
      ["bed", "file"],
    );
    assert.throws(
      () => call("add_material_sample", { material: "slate", remove: 3 }),
      /slate has 2 example photo\(s\): remove takes a number from 1 to 2/,
    );
    assert.throws(
      () => call("add_material_sample", { material: "slate", remove: 1, x: 5 }),
      /name no file or part of the bed with it/,
    );
    assert.throws(
      () => call("add_material_sample", { material: "plywood-3", remove: 1 }),
      /plywood-3 has no example photo to delete/,
    );
    // The last ones deleted leave the material without example photos.
    call("add_material_sample", { material: "slate", remove: 1 });
    assert.deepEqual(
      call("add_material_sample", { material: "slate", remove: 1 }),
      { material: "slate", samples: 0 },
    );
    assert.equal(store.find("slate").samples, undefined);
    const { call: plain } = workspace();
    assert.throws(
      () =>
        plain("add_material_sample", { material: "slate", file: "felt.png" }),
      /no files of the chat/,
    );
  });

  it("change nothing where the client has no library", () => {
    const { call } = workspace({ library: false });
    for (const [name, args] of [
      ["add_material", { name: "X", thickness: 3 }],
      ["update_material", { id: "slate" }],
      ["remove_material", { id: "slate" }],
      ["restore_materials", {}],
      ["save_preset", { layer: "engrave", name: "Dark" }],
      ["rename_preset", { process: "cut", preset: "Dark", remove: true }],
      ["add_material_sample", { material: "slate" }],
    ] as const) {
      assert.throws(() => call(name, args), /no library of materials/, name);
    }
    // Setting one of Promptline's goes on as before.
    assert.deepEqual(call("set_material", { material: "plywood-3" }), {
      layers: ["layer-1", "engrave"],
    });
  });
});
