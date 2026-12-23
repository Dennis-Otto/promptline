import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, zipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import {
  readXcs,
  readXtool,
  XTOOL_PROJECT,
} from "../src/shared/document/xcs-import.ts";
import { readXs, XS_NAMES } from "../src/shared/document/xs-import.ts";

/** A picture of one pixel as PNG, in base64. */
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

/** A Map of JavaScript as xTool Creative Space writes it. */
const map = (value: Record<string, unknown> | unknown[]) => ({
  dataType: "Map",
  value: Array.isArray(value) ? value : Object.entries(value),
});

/**
 * A project of xTool Creative Space of one canvas, as its file: the displays, the
 * settings of each display by its id, and more of the canvas and of the project.
 */
function xcs(
  displays: readonly Record<string, unknown>[],
  settings: Record<string, unknown> = {},
  canvas: Record<string, unknown> = {},
  more: Record<string, unknown> = {},
): Uint8Array {
  return strToU8(
    JSON.stringify({
      canvasId: "c1",
      extId: "M1Ultra",
      canvas: [
        {
          id: "c1",
          title: "{panel}1",
          layerData: { "#2366ff": { name: "{Blue}", order: 1 } },
          groupData: {},
          extendInfo: { version: "2.13.129" },
          displays,
          ...canvas,
        },
      ],
      device: {
        id: "M1Ultra",
        data: map({
          c1: {
            mode: "LASER_PLANE",
            data: { LASER_PLANE: { material: 1, thickness: 3 } },
            displays: map(settings),
          },
        }),
      },
      ...more,
    }),
  );
}

/** A path of xTool Creative Space, at its offset, on the blue layer. */
const path = (fields: Record<string, unknown> = {}) => ({
  id: "d1",
  type: "PATH",
  x: 10,
  y: 20,
  angle: 0,
  scale: { x: 1, y: 1 },
  skew: { x: 0, y: 0 },
  offsetX: 10,
  offsetY: 20,
  dPath: "M0 0 L10 0 L10 5 Z",
  layerTag: "#2366ff",
  layerColor: "#2366ff",
  ...fields,
});

/** The settings of a display that is processed by a type, the values of its material and its own. */
const setting = (
  type: string,
  materialType: unknown,
  parameter: unknown,
  more: Record<string, unknown> = {},
) => ({
  processingType: type,
  data: { [type]: { materialType, planType: "official", parameter } },
  ...more,
});

/** The values of the laser of xTool Creative Space. */
const laser = (power: number, speed: number, repeat = 1) => ({
  power,
  speed,
  repeat,
  processHead: "LASER",
});

/** The box of an object in mm, rounded to a thousandth. */
function box(object: DrawObject | undefined): number[] {
  const found = object && boxOf(object);
  assert.ok(found);
  return [found.x, found.y, found.width, found.height].map(
    (value) => Math.round(value * 1000) / 1000 + 0,
  );
}

/** The process and the laser of the layer of each object, by the name of the object. */
function processes(document: Document): Record<string, unknown> {
  return Object.fromEntries(
    document.layers.flatMap((layer) =>
      layer.objects.map((id) => [
        document.objects[id]?.name,
        [layer.process, layer.laser ?? null],
      ]),
    ),
  );
}

/** The object of a document by its name. */
function named(document: Document, name: string): DrawObject {
  const object = Object.values(document.objects).find(
    (each) => each.name === name,
  );
  assert.ok(object, name);
  return object;
}

describe("reading a project of xTool Creative Space", () => {
  it("reads a path where its offset puts it, in the colour of its layer, with the values of its material or its own", () => {
    const read = readXcs(
      xcs([path({ name: "Rumpf" }), path({ id: "d2", name: "Flügel" })], {
        d1: setting("VECTOR_CUTTING", "official", {
          customize: laser(80, 8),
          official: laser(90, 10, 2),
        }),
        d2: setting("VECTOR_CUTTING", "customize", {
          customize: laser(80, 8),
          official: laser(90, 10, 2),
        }),
      }),
    );
    assert.deepEqual(read.skipped, []);
    const document = read.document;
    const object = named(document, "Rumpf");
    assert.equal(object.kind, "path");
    assert.equal(object.style.stroke, "#2366ff");
    assert.deepEqual(box(object), [10, 20, 10, 5]);
    assert.deepEqual(processes(document), {
      Rumpf: ["cut", { power: 90, speed: 10, passes: 2 }],
      Flügel: ["cut", { power: 80, speed: 8, passes: 1 }],
    });
    assert.deepEqual(
      document.layers.map((layer) => layer.name),
      ["Cut 1", "Cut 2"],
    );
    // A machine that Promptline doesn't know: the artboard reaches around the objects.
    assert.deepEqual(document.artboard, { width: 20, height: 25 });
  });

  it("picks the values of each display as xTool Studio does when it takes a project over", () => {
    const both = { customize: laser(11, 11), official: laser(22, 22) };
    const read = readXcs(
      xcs(
        [
          "number",
          "numberText",
          "empty",
          "plan",
          "officialGone",
          "none",
          "plain",
          "typeless",
          "ignored",
          "unset",
        ].map((name) => path({ id: name, name })),
        {
          // A number, or a string of one, names a scheme of the user's own values.
          number: setting("VECTOR_CUTTING", 5, both),
          numberText: setting("VECTOR_CUTTING", " 12 ", both),
          // Any other string names a plan of the material of xTool.
          empty: setting("VECTOR_CUTTING", "", both),
          plan: setting("VECTOR_CUTTING", "standard", both),
          // The values that are there where those asked for are none.
          officialGone: setting("VECTOR_CUTTING", "official", {
            customize: laser(33, 33),
          }),
          none: setting("VECTOR_CUTTING", "official", { official: 5 }),
          // An older project keeps the values themselves.
          plain: { processingType: "VECTOR_ENGRAVING", data: laser(44, 44) },
          typeless: setting("VECTOR_CUTTING", "customize", {
            customize: laser(55, 55),
          }),
          ignored: setting(
            "VECTOR_CUTTING",
            "customize",
            { customize: laser(66, 66) },
            { processIgnore: true },
          ),
        },
      ),
    );
    const typeless = JSON.parse(
      JSON.stringify(
        setting("VECTOR_CUTTING", "customize", { customize: laser(55, 55) }),
      ),
    );
    delete typeless.processingType;
    assert.deepEqual(processes(read.document), {
      number: ["cut", { power: 11, speed: 11, passes: 1 }],
      numberText: ["cut", { power: 11, speed: 11, passes: 1 }],
      empty: ["cut", { power: 22, speed: 22, passes: 1 }],
      plan: ["cut", { power: 22, speed: 22, passes: 1 }],
      officialGone: ["cut", { power: 33, speed: 33, passes: 1 }],
      none: ["cut", null],
      plain: ["score", { power: 44, speed: 44, passes: 1 }],
      typeless: ["cut", { power: 55, speed: 55, passes: 1 }],
      ignored: ["none", null],
      unset: ["none", null],
    });
    // A display without a processing type is cut, as xTool Studio takes it.
    const cut = readXcs(xcs([path({ name: "Ohne" })], { d1: typeless }));
    assert.deepEqual(processes(cut.document), {
      Ohne: ["cut", { power: 55, speed: 55, passes: 1 }],
    });
  });

  it("takes the settings of the displays as an object too, and leaves out a broken entry of a Map", () => {
    const project = JSON.parse(
      new TextDecoder().decode(
        xcs([path({ name: "Rumpf" })], {
          d1: setting("VECTOR_ENGRAVING", "customize", {
            customize: laser(20, 100),
          }),
        }),
      ),
    );
    const canvas = project.device.data.value[0][1];
    project.device.data = { c1: canvas };
    canvas.displays = map([
      ["broken"],
      ...canvas.displays.value,
      ["d2", "x", "y"],
    ]);
    const read = readXcs(strToU8(JSON.stringify(project)));
    assert.deepEqual(processes(read.document), {
      Rumpf: ["score", { power: 20, speed: 100, passes: 1 }],
    });
  });

  it("takes the colours of the layers over as xTool Studio does", () => {
    const { document } = readXcs(
      xcs([
        path({
          id: "own",
          name: "own",
          layerTag: "#ff7f56",
          layerColor: "#FF7F56",
        }),
        path({
          id: "grey",
          name: "grey",
          layerTag: "#444444",
          layerColor: "#444444",
        }),
        path({
          id: "blue",
          name: "blue",
          layerTag: undefined,
          layerColor: undefined,
          lineColor: 16421416,
        }),
        path({
          id: "red",
          name: "red",
          layerColor: undefined,
          lineColor: 10036991,
        }),
        path({ id: "black", name: "black", layerTag: undefined, lineColor: 5 }),
      ]),
    );
    assert.deepEqual(
      ["own", "grey", "blue", "red", "black"].map(
        (name) => named(document, name).style.stroke,
      ),
      ["#ff7f56", "#000000", "#2366ff", "#fe0002", "#000000"],
    );
  });

  it("reads a picture from its data in base64, on the blue layer where it has none, and names one it can't read", () => {
    const picture = {
      type: "BITMAP",
      angle: 0,
      scale: { x: 5, y: 4 },
      offsetX: 3,
      offsetY: 2,
      width: 5,
      height: 4,
    };
    const read = readXcs(
      xcs(
        [
          {
            ...picture,
            id: "p1",
            name: "Foto",
            base64: `data:image/png;base64,${PNG}`,
          },
          { ...picture, id: "p2", base64: "data:image/png;base64,%%%" },
          { ...picture, id: "p3", base64: "https://example.com/a.png" },
        ],
        {
          p1: setting("BITMAP_ENGRAVING", "customize", {
            customize: laser(30, 200),
          }),
        },
      ),
    );
    assert.deepEqual(read.skipped, ["2 × BITMAP"]);
    const object = named(read.document, "Foto");
    assert.equal(object.kind, "image");
    assert.ok(
      object.kind === "image" &&
        object.src.startsWith("data:image/png;base64,"),
    );
    assert.deepEqual(box(object), [3, 2, 5, 4]);
    assert.deepEqual(processes(read.document), {
      Foto: ["engrave-raster", { power: 30, speed: 200, passes: 1 }],
    });
  });

  it("reads a text by the outlines of its letters", () => {
    const { document } = readXcs(
      xcs([
        {
          id: "t",
          type: "TEXT",
          text: "Hallo\nWelt",
          offsetX: 0,
          offsetY: 0,
          charJSONs: [
            { dPath: "M0 0 L2 0 L2 3 Z", offsetX: 5, offsetY: 6 },
            { dPath: "M0 0 L1 0 L1 1 Z", offsetX: 9, offsetY: 6 },
          ],
        },
      ]),
    );
    const object = named(document, "Hallo");
    assert.deepEqual(box(object), [5, 6, 5, 3]);
  });

  it("takes the groups that the tags of the displays name, and none of a single display of the older canvas", () => {
    const grouped = (tag: unknown, name: string, more = {}) =>
      path({ id: name, name, groupTag: tag, ...more });
    const groupsOf = (document: Document) =>
      Object.fromEntries(
        Object.values(document.objects).map((object) => [
          object.name,
          object.group ? document.groups?.[object.group]?.name : null,
        ]),
      );
    const displays = [
      grouped("g-a", "one"),
      grouped("g-a", "two"),
      grouped("g-b", "alone"),
      grouped("4b2a-uuid", "tagged"),
      grouped("inner", "nested", { groupTags: ["g-outer", "inner"] }),
      grouped("g-c", "nulled", { groupTags: null }),
      grouped("g-c", "nulled2"),
      grouped(7, "number"),
    ];
    const classic = readXcs(
      xcs(displays, {}, { groupData: { "g-a": { groupName: "Flügel" } } }),
    ).document;
    assert.deepEqual(groupsOf(classic), {
      one: "Flügel",
      two: "Flügel",
      alone: null,
      tagged: null,
      nested: "Group 2",
      nulled: "Group 3",
      nulled2: "Group 3",
      number: null,
    });
    // The newer canvas, or one of 3D, keeps a group of one display.
    for (const extendInfo of [
      { version: "2.13.130" },
      { version: "2.14" },
      { version: "3" },
      { version: "1.0.0", type: "3d" },
    ]) {
      const newer = readXcs(xcs(displays, {}, { extendInfo })).document;
      assert.equal(
        groupsOf(newer).alone,
        "Group 2",
        JSON.stringify(extendInfo),
      );
    }
    for (const extendInfo of [
      { version: "2.13.129.0" },
      { version: "2.13" },
      { version: "2.x.200" },
      { version: 2 },
      {},
    ]) {
      const older = readXcs(xcs(displays, {}, { extendInfo })).document;
      assert.equal(groupsOf(older).alone, null, JSON.stringify(extendInfo));
    }
  });

  it("reads a component as a group of its parts where it puts them, a picture among them, and names a model of 3D", () => {
    const read = readXcs(
      xcs(
        [
          {
            id: "wheel",
            type: "COMPONENT",
            name: "Rad",
            angle: 0,
            scale: { x: 1, y: 1 },
            skew: { x: 0, y: 0 },
            offsetX: 50,
            offsetY: 10,
            lineColor: 10036991,
            // The parts, relative to the component, as xTool Creative Space keeps them.
            childrenJSON: [
              path({ id: "rim", name: "Felge", offsetX: 0, offsetY: 0 }),
              {
                id: "logo",
                name: "Logo",
                type: "BITMAP",
                angle: 0,
                scale: { x: 5, y: 4 },
                offsetX: 1,
                offsetY: 1,
                base64: `data:image/png;base64,${PNG}`,
              },
            ],
          },
          { id: "model", type: "MODEL_3D" },
        ],
        {
          wheel: setting("VECTOR_CUTTING", "customize", {
            customize: laser(80, 8),
          }),
          logo: setting("BITMAP_ENGRAVING", "customize", {
            customize: laser(30, 200),
          }),
        },
      ),
    );
    assert.deepEqual(read.skipped, ["MODEL_3D"]);
    const { document } = read;
    assert.deepEqual(Object.values(document.groups ?? {}), [
      { id: "group-1", name: "Rad" },
    ]);
    const rim = named(document, "Felge");
    const logo = named(document, "Logo");
    assert.deepEqual(
      [rim.group, logo.group, rim.style.stroke],
      // In the colour of the component's layer, which its line gives it.
      ["group-1", "group-1", "#fe0002"],
    );
    assert.deepEqual(box(rim), [50, 10, 10, 5]);
    assert.deepEqual(box(logo), [51, 11, 5, 4]);
    assert.deepEqual(processes(document), {
      Felge: ["cut", { power: 80, speed: 8, passes: 1 }],
      Logo: ["engrave-raster", { power: 30, speed: 200, passes: 1 }],
    });
  });

  it("reads every canvas onto a plate of its own, in its order, named by its title", () => {
    const project = JSON.parse(
      new TextDecoder().decode(
        xcs([path({ name: "Eins" })], {}, {}, { canvasId: "c3" }),
      ),
    );
    project.canvas.push(
      { ...project.canvas[0], id: "c2", title: "Leer", displays: [] },
      {
        ...project.canvas[0],
        id: "c3",
        title: "Rumpf",
        displays: [path({ id: "d2", name: "Zwei" })],
      },
    );
    const { document } = readXcs(strToU8(JSON.stringify(project)));
    assert.deepEqual(Object.keys(processes(document)), ["Eins", "Zwei"]);
    assert.equal(document.plates, 2);
    // The title that xTool Creative Space gives a new canvas is no name.
    assert.deepEqual(document.plateNames, ["", "Rumpf"]);
    assert.equal(plateOf(document, named(document, "Zwei").id), 1);
    const [x, y] = plateCornerOf(document, 1);
    assert.deepEqual(box(named(document, "Zwei")), [x + 10, y + 20, 10, 5]);
  });

  it("reads a file that begins with the mark of its encoding, and refuses one that is no JSON or has no canvas", () => {
    const bytes = xcs([path()]);
    const marked = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]);
    assert.equal(Object.keys(readXcs(marked).document.objects).length, 1);
    assert.throws(
      () => readXcs(strToU8("PK broken")),
      (error: unknown) =>
        error instanceof DocumentError &&
        /a file \.xcs is JSON, and this one isn't/.test(error.message),
    );
    for (const project of [{}, { canvas: [] }, [1]]) {
      assert.throws(
        () => readXcs(strToU8(JSON.stringify(project))),
        /it has no canvas/,
      );
    }
  });

  it("names its layers in the language given", () => {
    const { document } = readXcs(
      xcs([path()], {
        d1: setting("VECTOR_CUTTING", "customize", { customize: laser(80, 8) }),
      }),
      { ...XS_NAMES, layer: { ...XS_NAMES.layer, cut: "Schneiden" } },
    );
    assert.deepEqual(
      document.layers.map((layer) => layer.name),
      ["Schneiden"],
    );
  });

  it("is the same document as the project that xTool Studio makes of it", () => {
    const displays = [
      path({ name: "Rumpf", groupTag: "g-a" }),
      path({ id: "d2", name: "Flügel", groupTag: "g-a", offsetX: 40 }),
    ];
    const values = laser(20, 100);
    const old = readXcs(
      xcs(displays, {
        d1: setting("VECTOR_ENGRAVING", "official", { official: values }),
        d2: setting("VECTOR_ENGRAVING", "official", { official: values }),
      }),
    ).document;
    const files = {
      "project.json": { activeCanvasId: "c1", activeDeviceId: "ZH009-1" },
      "canvases/c1.json": { id: "c1", groupData: { "g-a": { groupName: "" } } },
      "canvases/c1/displays-0.json": {
        displays: displays.map((display) => ({
          ...display,
          transform: [1, 0, 0, 1, display.offsetX, display.offsetY],
        })),
      },
      "profiles.json": {
        profiles: {
          p: { processingType: "VECTOR_ENGRAVING", values },
        },
      },
      "devices/device-ZH009-1.json": {
        deviceCode: "ZH009",
        extId: "M1Ultra",
        processing: {
          c1: {
            activeMode: "LASER_PLANE",
            modes: {
              LASER_PLANE: {
                data: {},
                bindings: [{ baseProfileId: "p", displayIds: ["d1", "d2"] }],
              },
            },
          },
        },
      },
    };
    const studio = readXs(
      zipSync(
        Object.fromEntries(
          Object.entries(files).map(([name, value]) => [
            name,
            strToU8(JSON.stringify(value)),
          ]),
        ),
      ),
    ).document;
    assert.deepEqual(old, studio);
  });
});

describe("a project of xTool Studio or of xTool Creative Space", () => {
  it("is read by the ending of its file", () => {
    assert.ok(XTOOL_PROJECT.test("Probe.XCS"));
    assert.ok(XTOOL_PROJECT.test("Probe.xs"));
    assert.equal(XTOOL_PROJECT.test("Probe.xsx"), false);
    const bytes = xcs([path()]);
    assert.equal(
      Object.keys(readXtool("Probe.XCS", bytes).document.objects).length,
      1,
    );
    // The same bytes as a project of xTool Studio are no zip.
    assert.throws(() => readXtool("Probe.xs", bytes), /is a zip/);
  });
});

describe("the tool import_xs with a project of xTool Creative Space", () => {
  it("imports it as one step of the agent, named after the file", async () => {
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Claude Code",
      changed: () => {},
      attachment: () =>
        xcs([path({ name: "Rumpf" })], {
          d1: setting("VECTOR_CUTTING", "customize", {
            customize: laser(80, 8),
          }),
        }),
    };
    const tool = TOOLS.find((each) => each.name === "import_xs");
    assert.ok(tool);
    assert.deepEqual(await tool.run(space, { file: "/chat/1/Flieger.xcs" }), {
      layers: ["layer-2"],
      objects: 1,
      plates: [{ plate: 1, canvas: "", objects: 1 }],
      skipped: [],
    });
    assert.equal(space.history.steps.at(-1)?.label, "Import Flieger");
    assert.deepEqual(
      space.history.document.layers.map((layer) => [layer.name, layer.process]),
      [["Cut", "cut"]],
    );
    await assert.rejects(
      async () => tool.run(space, { file: "/chat/1/Flieger.xcf" }),
      /no project of xTool Studio or xTool Creative Space, whose file ends in \.xs or \.xcs/,
    );
  });
});
