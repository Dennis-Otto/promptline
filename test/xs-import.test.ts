import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { X1_ORIGIN } from "../src/shared/document/bed.ts";
import { boxOf } from "../src/shared/document/check.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  MAX_PLATES,
  plateArtboard,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import {
  documentXs,
  XS_MACHINES,
  XS_PROCESSING,
} from "../src/shared/document/xs.ts";
import {
  readXs,
  XS_LIMITS,
  XS_NAMES,
  XS_PROCESSES,
  xsImportEdit,
  xsMatrix,
} from "../src/shared/document/xs-import.ts";

/** A picture of one pixel as PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** A project of xTool Studio made by hand: its files of JSON, and the others as they are. */
function project(
  files: Record<string, unknown>,
  others: Record<string, Uint8Array> = {},
): Uint8Array {
  return zipSync({
    ...Object.fromEntries(
      Object.entries(files).map(([name, value]) => [
        name,
        strToU8(typeof value === "string" ? value : JSON.stringify(value)),
      ]),
    ),
    ...others,
  });
}

/** A project of one canvas with the displays, and the other files. */
function canvas(
  displays: readonly Record<string, unknown>[],
  files: Record<string, unknown> = {},
  others: Record<string, Uint8Array> = {},
): Uint8Array {
  return project(
    {
      "project.json": { activeCanvasId: "c1" },
      "canvases/c1.json": { id: "c1", groupData: {} },
      "canvases/c1/displays-0.json": { canvasId: "c1", displays },
      ...files,
    },
    others,
  );
}

const path = (fields: Record<string, unknown> = {}) => ({
  id: "d1",
  type: "PATH",
  transform: [1, 0, 0, 1, 10, 20],
  dPath: "M0 0 L10 0 L10 5 Z",
  layerColor: "#FF0000",
  ...fields,
});

/** The box of an object in mm, rounded to a thousandth. */
function box(object: DrawObject | undefined): number[] {
  const found = object && boxOf(object);
  assert.ok(found);
  return [found.x, found.y, found.width, found.height].map(
    (value) => Math.round(value * 1000) / 1000 + 0,
  );
}

/** The only object of a document read. */
function only(document: Document): DrawObject {
  const objects = Object.values(document.objects);
  assert.equal(objects.length, 1);
  return objects[0] as DrawObject;
}

describe("reading a project of xTool Studio", () => {
  it("reads a path where its transform puts it, in the colour of its layer", () => {
    const read = readXs(canvas([path({ name: "Deckel" })]));
    assert.deepEqual(read.skipped, []);
    const object = only(read.document);
    assert.equal(object.kind, "path");
    assert.equal(object.name, "Deckel");
    assert.deepEqual(object.style, {
      fill: null,
      stroke: "#ff0000",
      strokeWidth: 0.1,
    });
    assert.deepEqual(box(object), [10, 20, 10, 5]);
    // Without a machine, the artboard reaches from 0, 0 around the objects.
    assert.deepEqual(read.document.artboard, { width: 20, height: 25 });
  });

  it("fills a display that xTool Studio fills, by either of the ways it says so", () => {
    for (const fields of [{ isFill: true }, { fill: { visible: true } }]) {
      const object = only(readXs(canvas([path(fields)])).document);
      assert.deepEqual(object.style, {
        fill: "#ff0000",
        stroke: null,
        strokeWidth: 0,
      });
    }
  });

  it("paints a display without a colour it reads in black, and names an object without a name by its id", () => {
    const object = only(
      readXs(canvas([path({ layerColor: "red", name: " " })])).document,
    );
    assert.equal(object.style.stroke, "#000000");
    assert.equal(object.name, "path-1");
  });

  it("composes the place of a display from its offset, its turn, its scale and its skew where it has no transform", () => {
    assert.deepEqual(
      xsMatrix({ offsetX: 5, offsetY: 6, angle: 90 }).map(
        (value) => Math.round(value * 1000) / 1000 + 0,
      ),
      [0, 1, -1, 0, 5, 6],
    );
    assert.deepEqual(
      xsMatrix({
        scale: { x: 2, y: 3 },
        skew: { x: Math.PI / 4, y: 0 },
        transform: [1, 2, 3],
      }).map((value) => Math.round(value * 1000) / 1000 + 0),
      [2, 0, 2.121, 2.121, 0, 0],
    );
    assert.deepEqual(
      xsMatrix({ transform: [2, 0, 0, 2, 1, 1] }),
      [2, 0, 0, 2, 1, 1],
    );
  });

  it("reads a rectangle and a circle as shapes of Promptline, turned as they are", () => {
    const read = readXs(
      canvas([
        {
          id: "r",
          type: "RECT",
          offsetX: 50,
          offsetY: 10,
          angle: 90,
          width: 20,
          height: 10,
          radius: 30,
        },
        {
          id: "c",
          type: "CIRCLE",
          transform: [2, 0, 0, 1, 0, 0],
          width: 20,
          height: 10,
          isFill: true,
        },
      ]),
    );
    const rect = read.document.objects["rect-1"];
    assert.equal(rect?.kind, "rect");
    assert.equal(rect.width, 20);
    assert.equal(rect.height, 10);
    // A radius larger than the rectangle takes is as large as it can be.
    assert.equal(rect.cornerRadius, 5);
    assert.deepEqual(box(rect), [40, 10, 10, 20]);
    const ellipse = read.document.objects["ellipse-1"];
    assert.equal(ellipse?.kind, "ellipse");
    assert.equal(ellipse.radiusX, 10);
    assert.equal(ellipse.radiusY, 5);
    assert.deepEqual(box(ellipse), [0, 0, 20, 10]);
  });

  it("reads a skewed rectangle and a skewed circle as paths", () => {
    const skewed = [1, 0, 1, 1, 0, 0];
    const read = readXs(
      canvas([
        {
          id: "r",
          type: "RECT",
          transform: skewed,
          width: 10,
          height: 10 * Math.SQRT2,
        },
        {
          id: "c",
          type: "CIRCLE",
          transform: skewed,
          width: 10,
          height: 10 * Math.SQRT2,
        },
      ]),
    );
    assert.deepEqual(
      Object.values(read.document.objects).map((each) => each.kind),
      ["path", "path"],
    );
    assert.deepEqual(box(read.document.objects["path-1"]), [0, 0, 20, 10]);
  });

  it("reads a line, and the points of a polygon as numbers or as points", () => {
    const read = readXs(
      canvas([
        {
          id: "l",
          type: "LINE",
          transform: [1, 0, 0, 1, 5, 5],
          endPoint: { x: 10, y: 0 },
        },
        { id: "p", type: "POLYGON", points: [0, 0, 10, 0, 5, 8, 9] },
        {
          id: "q",
          type: "PEN",
          points: [{ x: 1, y: 1 }, { x: 4 }],
          isClosePath: false,
        },
        { id: "e", type: "POLYGON", points: [3, 3] },
      ]),
    );
    const [line, polygon, open] = Object.values(read.document.objects) as {
      d: string;
    }[];
    assert.equal(line?.d, "M5 5 L15 5");
    assert.match(polygon?.d ?? "", /^M 0 0 L 10 0 L 5 8 .*Z$/);
    assert.doesNotMatch(open?.d ?? "", /Z/);
    // A polygon of one point is none.
    assert.deepEqual(read.skipped, ["POLYGON"]);
  });

  it("reads a text by the outlines of its letters, named by its first line, and names a text without them", () => {
    const read = readXs(
      canvas([
        {
          id: "t",
          type: "TEXT",
          text: "Probe\nzwei",
          charJSONs: [
            { dPath: "M0 0 L1 0 L1 1 Z", transform: [1, 0, 0, 1, 30, 30] },
            { dPath: "M0 0 L1 0 L1 1 Z", offsetX: 32, offsetY: 30 },
            { text: " " },
          ],
        },
        { id: "u", type: "TEXT", text: "Muster\nzwei" },
        { id: "v", type: "TEXT", charJSONs: [{ dPath: "M" }] },
      ]),
    );
    const text = only(read.document);
    assert.equal(text.name, "Probe");
    assert.deepEqual(box(text), [30, 30, 3, 1]);
    assert.deepEqual(read.skipped, ['TEXT "Muster"', "TEXT"]);
  });

  it("reads a picture from its file in the size that its transform gives its pixels", () => {
    const read = readXs(
      canvas(
        [
          {
            id: "b",
            type: "BITMAP",
            transform: [0.5, 0, 0, 0.25, 1, 2],
            resourcePath: "resources/b.png",
            customData: { processingType: "FILL_VECTOR_ENGRAVING" },
          },
          { id: "m", type: "BITMAP", resourcePath: "resources/missing.png" },
          {
            id: "z",
            type: "BITMAP",
            transform: [0, 0, 0, 1, 0, 0],
            resourcePath: "resources/b.png",
          },
        ],
        {},
        { "resources/b.png": PNG },
      ),
    );
    const picture = only(read.document);
    assert.equal(picture.kind, "image");
    assert.equal(picture.width, 0.5);
    assert.equal(picture.height, 0.25);
    assert.deepEqual(picture.transform, [1, 0, 0, 1, 1, 2]);
    assert.equal(
      picture.src,
      `data:image/png;base64,${PNG.toString("base64")}`,
    );
    assert.deepEqual(picture.style, {
      fill: null,
      stroke: null,
      strokeWidth: 0,
    });
    // A picture is engraved as a picture, though the engraving of its type is filled.
    assert.equal(read.document.layers[0]?.process, "engrave-raster");
    assert.deepEqual(read.skipped, ["2 × BITMAP"]);
  });

  it("reads the displays inside another one, and names each kind that it can't read once with its count", () => {
    const read = readXs(
      canvas([
        { id: "g", type: "GROUP", children: [path({ id: "inner" })] },
        { id: "s1", type: "STAR" },
        { id: "s2", type: "STAR" },
        { id: "r", type: "RECT", width: 0, height: 5 },
      ]),
    );
    assert.equal(only(read.document).kind, "path");
    assert.deepEqual(read.skipped, ["2 × STAR", "RECT"]);
  });

  it("reads the long paths that xTool Studio keeps apart from their displays, also inside another one", () => {
    const kept = (id: string, hash: string) =>
      path({
        id,
        name: id,
        dPath: undefined,
        vectorRef: {
          vectorHash: hash,
          bucketType: "svg",
          originalField: "dPath",
        },
      });
    const read = readXs(
      canvas(
        [
          kept("outer", "h1"),
          { id: "g", type: "GROUP", children: [kept("inner", "h2")] },
          kept("gone", "h9"),
        ],
        {
          "vectors/svg/index.json": { bucketType: "svg", entryCount: 2 },
          "vectors/svg/data-0.json": {
            bucketType: "svg",
            entries: { h1: "M0 0 L4 0 L4 2 Z", h3: 5 },
          },
          "vectors/svg/data-1.json": { entries: { h2: "M0 0 L1 0 L1 3 Z" } },
        },
      ),
    );
    assert.deepEqual(read.skipped, ["PATH"]);
    const sizes = Object.fromEntries(
      Object.values(read.document.objects).map((object) => [
        object.name,
        box(object),
      ]),
    );
    assert.deepEqual(sizes, { outer: [10, 20, 4, 2], inner: [10, 20, 1, 3] });
  });

  it("leaves out an object whose numbers are out of reach of a document", () => {
    const read = readXs(
      canvas([
        path(),
        {
          id: "far",
          type: "CIRCLE",
          transform: [1e308, 0, 0, 1e308, 1.7e308, 0],
          width: 1e308,
          height: 1e308,
        },
      ]),
    );
    assert.equal(only(read.document).kind, "path");
    assert.deepEqual(read.skipped, ["CIRCLE"]);
  });

  it("reads the displays of every part of the canvas in the order of their zOrder", () => {
    const read = readXs(
      project({
        "project.json": { activeCanvasId: "elsewhere" },
        "canvases/c1/displays-1.json": {
          displays: [path({ id: "late", name: "B", zOrder: 1 })],
        },
        "canvases/c1/displays-0.json": {
          displays: [
            path({ id: "top", name: "C", zOrder: 5 }),
            path({ id: "bottom", name: "A" }),
            "no display",
          ],
        },
        "canvases/c1/notes.json": {},
      }),
    );
    assert.deepEqual(
      read.document.layers[0]?.objects.map(
        (id) => read.document.objects[id]?.name,
      ),
      ["A", "B", "C"],
    );
    assert.deepEqual(read.skipped, ["undefined"]);
  });

  it("reads a project without its file project.json, and names a text without words by its id", () => {
    const read = readXs(
      project({
        "canvases/c1/displays-0.json": {
          displays: [{ type: "TEXT", charJSONs: [{ dPath: "M0 0 L1 1" }] }],
        },
      }),
    );
    assert.equal(only(read.document).name, "path-1");
  });

  it("refuses a file that is no zip, a broken file of JSON and a project without a canvas", () => {
    assert.throws(
      () => readXs(strToU8("Probe")),
      (error: Error) =>
        error instanceof DocumentError && /is a zip/.test(error.message),
    );
    assert.throws(
      () => readXs(project({ "project.json": "{" })),
      /a broken file project\.json/,
    );
    assert.throws(
      () => readXs(project({ "project.json": [] })),
      /it has no canvas/,
    );
  });

  it("gives each object the process of its type, and puts the objects of each process into a layer of its own", () => {
    const read = readXs(
      canvas([
        path({ id: "a", customData: { processingType: "VECTOR_CUTTING" } }),
        path({ id: "b", processingType: "VECTOR_ENGRAVING" }),
        path({ id: "c", customData: { processingType: "VECTOR_CUTTING" } }),
        path({ id: "d", customData: { processingType: "UNKNOWN" } }),
        path({ id: "e" }),
      ]),
    );
    assert.deepEqual(
      read.document.layers.map((layer) => [
        layer.id,
        layer.name,
        layer.process,
        layer.objects.length,
      ]),
      [
        ["layer-1", "Cut", "cut", 2],
        ["layer-2", "Score", "score", 1],
        ["layer-3", "Layer", "none", 2],
      ],
    );
    assert.equal(read.document.layers[0]?.laser, undefined);
  });

  it("names each layer in the language given", () => {
    const names = {
      group: "Gruppe",
      layer: { ...XS_NAMES.layer, none: "Ebene" },
    };
    assert.equal(
      readXs(canvas([path()]), names).document.layers[0]?.name,
      "Ebene",
    );
  });

  it("gives an empty project the layer of an empty document", () => {
    const read = readXs(canvas([]));
    assert.deepEqual(
      read.document.layers,
      createDocument({ width: 10, height: 10 }).layers,
    );
    assert.deepEqual(read.document.artboard, { width: 10, height: 10 });
    assert.equal(read.document.groups, undefined);
  });

  it("takes the groups from their outermost tag, by the name that the project gives them", () => {
    const read = readXs(
      canvas(
        [
          path({ id: "a", groupTags: ["inner", "outer"], groupTag: "inner" }),
          path({ id: "b", groupTags: [], groupTag: "inner" }),
          path({ id: "c", groupTag: "self" }),
          path({ id: "d", groupTag: "loose" }),
        ],
        {
          "canvases/c1.json": {
            groupData: {
              outer: { groupName: "Deckel" },
              inner: {},
              loose: {},
            },
          },
        },
      ),
    );
    assert.deepEqual(read.document.groups, {
      "group-1": { id: "group-1", name: "Deckel" },
      "group-2": { id: "group-2", name: "Group 2" },
      "group-3": { id: "group-3", name: "Group 3" },
    });
    assert.deepEqual(
      Object.values(read.document.objects).map((each) => each.group),
      ["group-1", "group-2", undefined, "group-3"],
    );
  });

  it("reads a component as a group of its parts, each where the component puts it, in the colour of its layer", () => {
    const read = readXs(
      canvas([
        {
          id: "propeller",
          type: "COMPONENT",
          name: "Propeller",
          transform: [1, 0, 0, 1, 100, 50],
          layerColor: "#00FF00",
          template: [{ type: "PATH", dPath: "{{shape}}" }],
          // Its parts are relative to it, as xTool Studio keeps them.
          childrenJSON: [
            path({ id: "blade", name: "Blatt", transform: [1, 0, 0, 1, 5, 0] }),
            {
              id: "hub",
              type: "COMPONENT",
              name: "Nabe",
              transform: [2, 0, 0, 2, 0, 10],
              childrenJSON: [
                // As large as it is in the component, which doubles it.
                {
                  id: "nut",
                  name: "Mutter",
                  type: "RECT",
                  transform: [1, 0, 0, 1, 1, 1],
                  width: 3,
                  height: 2,
                  layerColor: "#ff0000",
                },
              ],
            },
            {
              id: "word",
              type: "TEXT",
              text: "Hi",
              charJSONs: [
                { dPath: "M0 0 L2 0 L2 3 Z", transform: [1, 0, 0, 1, 20, 0] },
              ],
            },
            // A picture of a part keeps its data with it.
            {
              id: "picture",
              name: "Bild",
              type: "BITMAP",
              transform: [0.5, 0, 0, 0.25, 30, 0],
              base64: `data:image/png;base64,${PNG.toString("base64")}`,
            },
            { id: "star", type: "STAR" },
          ],
        },
        path({ id: "loose", name: "Lose" }),
      ]),
    );
    assert.deepEqual(read.skipped, ["STAR"]);
    const { document } = read;
    assert.deepEqual(document.groups, {
      "group-1": { id: "group-1", name: "Propeller" },
    });
    const parts = Object.fromEntries(
      Object.values(document.objects).map((object) => [
        object.name,
        [object.kind, object.group ?? null, object.style.stroke, box(object)],
      ]),
    );
    assert.deepEqual(parts, {
      Blatt: ["path", "group-1", "#00ff00", [105, 50, 10, 5]],
      Mutter: ["rect", "group-1", "#00ff00", [102, 62, 6, 4]],
      Hi: ["path", "group-1", "#00ff00", [120, 50, 2, 3]],
      Bild: ["image", "group-1", null, [130, 50, 0.5, 0.25]],
      Lose: ["path", null, "#ff0000", [10, 20, 10, 5]],
    });
  });

  it("reads the parts of a component from their file, or as they lie, puts a component of a group into it, and names one without parts", () => {
    const read = readXs(
      canvas(
        [
          {
            id: "kept",
            type: "COMPONENT",
            transform: [1, 0, 0, 1, 40, 0],
            childrenJSONRef: "resources/parts.json",
            groupTag: "g-lid",
          },
          // Only as its parts lie on the canvas, which its own place doesn't move.
          {
            id: "flat",
            type: "COMPONENT",
            name: "Flach",
            transform: [3, 0, 0, 3, 500, 500],
            childrenJSON: [],
            flattenDisplayJSON: [
              path({
                id: "lying",
                name: "Liegend",
                transform: [1, 0, 0, 1, 60, 0],
              }),
            ],
          },
          {
            id: "puzzle",
            type: "COMPONENT",
            name: "Puzzle\nzweite Zeile",
            template: [{ type: "PATH", dPath: "{{shape}}" }],
            childrenJSONRef: "resources/gone.json",
          },
          { id: "blank", type: "COMPONENT", name: " " },
        ],
        {
          "canvases/c1.json": {
            groupData: { "g-lid": { groupName: "Deckel" } },
          },
          "resources/parts.json": [
            path({
              id: "inner",
              name: "Innen",
              transform: [1, 0, 0, 1, 1, 2],
              dPath: undefined,
              vectorRef: { vectorHash: "h1" },
            }),
          ],
          "vectors/svg/data-0.json": { entries: { h1: "M0 0 L4 0 L4 2 Z" } },
        },
      ),
    );
    assert.deepEqual(read.skipped, ['COMPONENT "Puzzle"', "COMPONENT"]);
    const { document } = read;
    assert.deepEqual(document.groups, {
      "group-1": { id: "group-1", name: "Deckel" },
      "group-2": { id: "group-2", name: "Flach" },
    });
    assert.deepEqual(
      Object.values(document.objects).map((object) => [
        object.name,
        object.group,
        box(object),
      ]),
      [
        ["Innen", "group-1", [41, 2, 4, 2]],
        ["Liegend", "group-2", [60, 0, 10, 5]],
      ],
    );
    // A component without a name of its own is a group numbered as the others.
    const unnamed = readXs(
      canvas([
        {
          id: "c",
          type: "COMPONENT",
          childrenJSON: [path({ id: "p" })],
        },
      ]),
    );
    assert.deepEqual(unnamed.document.groups, {
      "group-1": { id: "group-1", name: "Group 1" },
    });
    assert.throws(
      () =>
        readXs(
          canvas(
            [
              {
                id: "c",
                type: "COMPONENT",
                childrenJSONRef: "resources/broken.json",
              },
            ],
            { "resources/broken.json": "[" },
          ),
        ),
      /a broken file resources\/broken\.json/,
    );
  });

  it("names the displays of a canvas in 3D, which a drawing in the plane can't hold", () => {
    const read = readXs(
      canvas([
        { id: "m", type: "MODEL_3D", modelDataRef: "resources/m.json" },
        { id: "p", type: "PATH_3D", dPath: "M0 0 L10 0 L10 5 Z" },
        {
          id: "t1",
          type: "TEXT_3D",
          text: "Hallo",
          charJSONs: [{ dPath: "M0 0 L1 1" }],
        },
        { id: "t2", type: "TEXT_3D" },
        path({ id: "flat", name: "Flach" }),
      ]),
    );
    assert.deepEqual(read.skipped, ["MODEL_3D", "PATH_3D", "2 × TEXT_3D"]);
    assert.equal(only(read.document).name, "Flach");
  });
});

describe("a project of xTool Studio that is broken, huge or made to harm", () => {
  it("is refused where its files would unpack to more than Promptline reads, before they do", () => {
    const bytes = canvas([path({ name: "x".repeat(5000) })]);
    assert.equal(readXs(bytes).skipped.length, 0);
    assert.throws(
      () => readXs(bytes, XS_NAMES, { ...XS_LIMITS, unpacked: 4000 }),
      (error: Error) =>
        error instanceof DocumentError &&
        /would unpack to more than the 0 MB/.test(error.message),
    );
    assert.equal(XS_LIMITS.unpacked, 512 * 1024 * 1024);
  });

  it("reads no component within itself, and no more objects than a project may have", () => {
    const component = (id: string, file: string) => ({
      id,
      type: "COMPONENT",
      name: id,
      childrenJSONRef: file,
    });
    // A file whose component is made of that file, and two that hold each other.
    const read = readXs(
      canvas([component("Ring", "a.json"), component("Kette", "b.json")], {
        "a.json": [
          path({ id: "p", name: "Teil" }),
          component("Ring", "a.json"),
        ],
        "b.json": [component("Glied", "c.json")],
        "c.json": [
          path({ id: "q", name: "Öse" }),
          component("Kette", "b.json"),
        ],
      }),
    );
    assert.deepEqual(
      Object.values(read.document.objects).map((object) => object.name),
      ["Teil", "Öse"],
    );
    assert.deepEqual(read.skipped, ['COMPONENT "Ring"', 'COMPONENT "Kette"']);
    // Files that hold the next ten times over are ten times as many each time.
    const nested = canvas(
      Array.from({ length: 10 }, (_, at) => component(`${at}`, "1.json")),
      Object.fromEntries(
        [1, 2, 3].map((at) => [
          `${at}.json`,
          Array.from({ length: 10 }, (_, each) =>
            at < 3 ? component(`${each}`, `${at + 1}.json`) : path(),
          ),
        ]),
      ),
    );
    assert.throws(
      () => readXs(nested, XS_NAMES, { ...XS_LIMITS, displays: 5000 }),
      /more than the 5000 objects that Promptline reads/,
    );
  });

  it("takes no name that every object of JavaScript has for a process, a cut or a beam", () => {
    const read = readXs(
      canvas([
        path({ customData: { processingType: "constructor" } }),
        path({ id: "d2", layerColor: "valueOf" }),
      ]),
    );
    assert.deepEqual(
      read.document.layers.map((layer) => layer.process),
      ["none"],
    );
  });

  it("reads more objects than a function takes arguments", () => {
    const small = { type: "PATH", dPath: "M0 0L1 1" };
    const read = readXs(
      canvas([
        ...Array.from({ length: 130_000 }, () => ({ type: "STAR" })),
        ...Array.from({ length: 130_000 }, (_, at) => ({
          ...small,
          offsetX: at % 400,
          offsetY: at % 300,
        })),
      ]),
    );
    assert.deepEqual(read.document.artboard, { width: 400, height: 300 });
    assert.deepEqual(read.skipped, ["130000 × STAR"]);
  });
});

describe("what a project of xTool Studio hides and changes", () => {
  it("keeps hidden what is hidden there, alone, with its layer or with its component, so that no machine makes it unseen", () => {
    const cut = { customData: { processingType: "VECTOR_CUTTING" } };
    const read = readXs(
      canvas(
        [
          path({ id: "a", name: "Offen", ...cut }),
          path({ id: "b", name: "Aus", visible: false, ...cut }),
          path({ id: "c", name: "Ausgeblendet", visibleState: false, ...cut }),
          path({ id: "d", name: "Ebene", layerColor: "#00FF00", ...cut }),
          path({ id: "e", name: "Marke", layerTag: "#00FF00", ...cut }),
          {
            id: "f",
            type: "COMPONENT",
            visible: false,
            childrenJSON: [path({ id: "g", name: "Teil", ...cut })],
          },
          {
            id: "h",
            type: "COMPONENT",
            // In the layer of its component, whatever its own is.
            childrenJSON: [
              path({ id: "i", name: "Gezeigt", layerColor: "#00FF00", ...cut }),
            ],
          },
          {
            id: "j",
            type: "GROUP",
            visible: false,
            children: [path({ id: "k", name: "Kind", ...cut })],
          },
        ],
        {
          "canvases/c1.json": {
            layerData: {
              "#FF0000": { visible: true },
              "#00FF00": { visible: false },
            },
          },
        },
      ),
    );
    assert.deepEqual(
      read.document.layers.map((layer) => [
        layer.name,
        layer.process,
        layer.visible,
        layer.objects.map((id) => read.document.objects[id]?.name),
      ]),
      [
        ["Cut 1", "cut", true, ["Offen", "Gezeigt"]],
        [
          "Cut 2",
          "cut",
          false,
          ["Aus", "Ausgeblendet", "Ebene", "Marke", "Teil", "Kind"],
        ],
      ],
    );
    // What is hidden stays out of the next file as well.
    let id = 0;
    const again = readXs(
      documentXs(read.document, "Probe", 0, () => `id-${id++}`).bytes,
    );
    assert.deepEqual(
      Object.values(again.document.objects).map((object) => object.name),
      ["Offen", "Gezeigt"],
    );
  });

  /** A project of the X1, or of another machine, with one display processed by a type with values. */
  const processed = (
    display: Record<string, unknown>,
    processingType: string,
    values: Record<string, unknown> = {},
    extId = "X1",
  ) =>
    readXs(
      canvas(
        [{ id: "d1", ...display }],
        {
          "project.json": { activeDeviceId: "1" },
          "devices/device-1.json": {
            extId,
            processing: {
              c1: {
                activeMode: "m",
                modes: {
                  m: { bindings: [{ baseProfileId: "p", displayIds: ["d1"] }] },
                },
              },
            },
          },
          "profiles.json": { profiles: { p: { processingType, values } } },
        },
        { "resources/b.png": PNG },
      ),
    );
  const picture = {
    type: "BITMAP",
    name: "Foto",
    transform: [8, 0, 0, 6, 100, 50],
    resourcePath: "resources/b.png",
  };

  it("says that it takes a picture as it came where xTool Studio swaps or adjusts its greys", () => {
    const skipped = (fields: Record<string, unknown>, type?: string) =>
      processed({ ...picture, ...fields }, type ?? "BITMAP_ENGRAVING").skipped;
    // As xTool Studio keeps a picture that nobody changed.
    assert.deepEqual(
      skipped({
        colorInverted: false,
        brightness: 0,
        contrast: 0,
        grayValue: [0, 255],
      }),
      [],
    );
    assert.deepEqual(skipped({ colorInverted: true }), ["BITMAP INVERTED"]);
    for (const fields of [
      { brightness: 20 },
      { contrast: -5 },
      { grayValue: [10, 255] },
      { grayValue: [0, 200] },
    ]) {
      assert.deepEqual(skipped(fields), ["BITMAP ADJUSTED"]);
    }
    // One that nothing processes engraves nothing wrong.
    assert.deepEqual(skipped({ colorInverted: true }, "NONE"), []);
  });

  it("keeps that a picture is engraved in greys or dot by dot, and sends it to xTool Studio the same way again", () => {
    for (const [bitmapMode, mode] of [
      ["grayscale", "grey"],
      ["passthrough", "threshold"],
      ["Jarvis", undefined],
    ] as const) {
      const { document } = processed(picture, "BITMAP_ENGRAVING", {
        bitmapMode,
      });
      const read = only(document);
      assert.ok(read.kind === "image");
      assert.equal(read.raster?.mode, mode);
      assert.equal(read.original, mode && read.src);
      let id = 0;
      const files = unzipSync(
        documentXs(document, "Probe", 0, () => `id-${id++}`).bytes,
      );
      const { profiles } = JSON.parse(
        strFromU8(files["profiles.json"] as Uint8Array),
      ) as { profiles: Record<string, { values: { bitmapMode: string } }> };
      assert.deepEqual(
        Object.values(profiles).map((profile) => profile.values.bitmapMode),
        [bitmapMode],
      );
    }
    // The ink of the C1 prints in greys whatever the picture is.
    const printed = only(
      processed(picture, "INK_PRINT", { bitmapMode: "grayscale" }, "DQ003")
        .document,
    );
    assert.equal(printed.kind === "image" && printed.raster, undefined);
  });

  it("takes the colours of the paints of a print, and how wide its line is, but the colour of the layer of what a laser makes", () => {
    const fill = { paintType: "color", visible: true, color: 0x0a7b2c };
    const stroke = { paintType: "color", color: 0xe03131, width: 1.5 };
    const style = (
      fields: Record<string, unknown>,
      type: string,
      ext: string,
    ) => only(processed(path(fields), type, {}, ext).document).style;
    for (const [type, machine] of [
      ["VECTOR_PRINT", "DT002"],
      ["INK_PRINT", "DQ003"],
    ] as const) {
      assert.deepEqual(style({ fill, stroke }, type, machine), {
        fill: "#0a7b2c",
        stroke: null,
        strokeWidth: 0,
      });
      assert.deepEqual(style({ stroke }, type, machine), {
        fill: null,
        stroke: "#e03131",
        strokeWidth: 1.5,
      });
    }
    // A paint that isn't one colour.
    for (const odd of [
      { paintType: "gradient", color: 1 },
      { color: -1 },
      { color: 0x1000000 },
      { color: 1.5 },
      { color: "#123456" },
    ]) {
      assert.deepEqual(style({ stroke: odd }, "VECTOR_PRINT", "DT002"), {
        fill: null,
        stroke: "#ff0000",
        strokeWidth: 0.1,
      });
    }
    // A line without end.
    assert.equal(
      style({ stroke: { width: 1e9 } }, "VECTOR_PRINT", "DT002").strokeWidth,
      100,
    );
    assert.equal(
      style({ fill: { visible: true } }, "VECTOR_PRINT", "DT002").fill,
      "#ff0000",
    );
    assert.deepEqual(style({ stroke }, "VECTOR_CUTTING", "X1"), {
      fill: null,
      stroke: "#ff0000",
      strokeWidth: 0.1,
    });
  });
});

describe("the settings of a project of xTool Studio", () => {
  /** A project for a device with the displays and the mode of its canvas. */
  function onDevice(
    device: Record<string, unknown>,
    mode: Record<string, unknown>,
    displays: readonly Record<string, unknown>[],
    files: Record<string, unknown> = {},
  ): Uint8Array {
    return canvas(displays, {
      "project.json": { activeCanvasId: "c1", activeDeviceId: "X1-1" },
      "devices/device-X1-1.json": {
        ...device,
        processing: {
          c1: { activeMode: "LASER_PLANE", modes: { LASER_PLANE: mode } },
        },
      },
      ...files,
    });
  }

  it("takes the process and the values of the laser of a profile, and the working area of the X1 where its frame begins", () => {
    const [ox, oy] = X1_ORIGIN;
    const read = readXs(
      onDevice(
        { extId: "X1" },
        {
          bindings: [
            { baseProfileId: "p1", displayIds: ["a", "b"] },
            { baseProfileId: "p2", displayIds: ["c"] },
            { baseProfileId: "p3", displayIds: ["d"] },
            { baseProfileId: "p4", displayIds: ["e"] },
          ],
        },
        [
          path({ id: "a", transform: [1, 0, 0, 1, ox + 1, oy + 2] }),
          path({ id: "b" }),
          path({ id: "c" }),
          path({ id: "d" }),
          path({ id: "e" }),
        ],
        {
          "profiles.json": {
            profiles: {
              p1: {
                processingType: "VECTOR_CUTTING",
                values: {
                  power: 80,
                  speed: 15,
                  repeat: 2,
                  processHead: "LASER",
                },
              },
              // The values that xTool Studio gives every new object say nothing.
              p2: {
                processingType: "VECTOR_CUTTING",
                values: { power: 1, speed: 20, repeat: 1 },
              },
              p3: {
                processingType: "VECTOR_CUTTING",
                values: { power: 80, speed: 15, processHead: "BLADE" },
              },
              p4: {
                processingType: "VECTOR_CUTTING",
                values: { power: 300, speed: 15 },
              },
            },
          },
        },
      ),
    );
    assert.deepEqual(read.document.artboard, {
      width: 615,
      height: 320,
      machine: "x1",
    });
    const [first, second] = read.document.layers;
    assert.deepEqual(first?.laser, { power: 80, speed: 15, passes: 2 });
    assert.equal(first?.name, "Cut 1");
    assert.equal(second?.name, "Cut 2");
    assert.equal(second?.laser, undefined);
    assert.equal(second?.objects.length, 3);
    assert.deepEqual(box(read.document.objects["path-1"]), [1, 2, 10, 5]);
  });

  it("takes the profiles of an older project from its mode, the patches of a binding on top, and leaves out the processing of an ignored display", () => {
    const read = readXs(
      canvas([path({ id: "a" }), path({ id: "b" })], {
        "project.json": { activeCanvasId: "c1", activeDeviceId: "none" },
        "devices/device-DQ003-1.json": {
          deviceCode: "DQ003",
          processing: {
            c1: {
              activeMode: "gone",
              modes: {
                MULTI_MATERIAL: {
                  profiles: {
                    p1: { processingType: "DQ_FINE_CUT", values: {} },
                  },
                  patches: {
                    x: {
                      overrides: {
                        processingType: "DQ_PRESS_LINE",
                        power: 30,
                      },
                    },
                    y: {},
                  },
                  bindings: [
                    {
                      baseProfileId: "p1",
                      patchIds: ["x", "y"],
                      displayIds: ["a", "b"],
                    },
                  ],
                  ignoredDisplayIds: ["b"],
                },
              },
            },
          },
        },
      }),
    );
    assert.equal(read.document.artboard.machine, "c1");
    assert.deepEqual(
      read.document.layers.map((layer) => [layer.process, layer.laser]),
      [
        ["score", undefined],
        ["none", undefined],
      ],
    );
  });

  it("processes a part of a component by its own settings, else by those of the components around it, and on the X1 where its frame begins", () => {
    const [ox, oy] = X1_ORIGIN;
    const component = (
      id: string,
      parts: readonly Record<string, unknown>[],
      more: Record<string, unknown> = {},
    ) => ({ id, type: "COMPONENT", childrenJSON: parts, ...more });
    const read = readXs(
      onDevice(
        { extId: "X1" },
        {
          bindings: [
            { baseProfileId: "cut", displayIds: ["outer"] },
            { baseProfileId: "score", displayIds: ["scored"] },
          ],
          ignoredDisplayIds: ["off"],
        },
        [
          component(
            "outer",
            [
              path({ id: "inherits", name: "erbt" }),
              path({ id: "scored", name: "eigen" }),
              component("inner", [path({ id: "deep", name: "tief" })]),
            ],
            { transform: [1, 0, 0, 1, ox - 9, oy - 18] },
          ),
          component("off", [path({ id: "ignored", name: "aus" })]),
          // A component's type, where its part has none.
          component("typed", [path({ id: "t", name: "Typ" })], {
            processingType: "VECTOR_ENGRAVING",
          }),
          // The data of a component, on top of its part's.
          component(
            "data",
            [
              path({
                id: "d",
                name: "Daten",
                customData: { processingType: "VECTOR_CUTTING" },
              }),
            ],
            { customData: { processingType: "FILL_VECTOR_ENGRAVING" } },
          ),
        ],
        {
          "profiles.json": {
            profiles: {
              cut: {
                processingType: "VECTOR_CUTTING",
                values: { power: 80, speed: 15, processHead: "LASER" },
              },
              score: {
                processingType: "VECTOR_ENGRAVING",
                values: { power: 20, speed: 100, processHead: "LASER" },
              },
            },
          },
        },
      ),
    );
    const { document } = read;
    assert.deepEqual(
      Object.fromEntries(
        document.layers.flatMap((layer) =>
          layer.objects.map((id) => [
            document.objects[id]?.name,
            [layer.process, layer.laser ?? null],
          ]),
        ),
      ),
      {
        erbt: ["cut", { power: 80, speed: 15, passes: 1 }],
        tief: ["cut", { power: 80, speed: 15, passes: 1 }],
        eigen: ["score", { power: 20, speed: 100, passes: 1 }],
        aus: ["none", null],
        Typ: ["score", null],
        Daten: ["engrave-vector", null],
      },
    );
    // The part at 10, 20 of the component, which lies 9, 18 before the frame.
    const erbt = Object.values(document.objects).find(
      (object) => object.name === "erbt",
    );
    assert.deepEqual(box(erbt), [1, 2, 10, 5]);
  });

  it("reads a project of the O1 onto its board, or round a cup as large as xTool Studio measured it", () => {
    const o1 = (mode: string, data: Record<string, unknown>) =>
      readXs(
        canvas([path({ id: "a" })], {
          "project.json": { activeCanvasId: "c1", activeDeviceId: "DT002-1" },
          "devices/device-DT002-1.json": {
            deviceCode: "DT002",
            extId: "DT002",
            processing: {
              c1: {
                activeMode: mode,
                modes: {
                  [mode]: {
                    data,
                    bindings: [{ baseProfileId: "p1", displayIds: ["a"] }],
                  },
                },
              },
            },
          },
          "profiles.json": {
            profiles: { p1: { processingType: "VECTOR_PRINT", values: {} } },
          },
        }),
      ).document;
    const large = o1("UV_PRINT", { meshSize: 1 });
    assert.deepEqual(large.artboard, {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(
      large.layers.map((layer) => layer.process),
      ["print-and-cut"],
    );
    assert.deepEqual(o1("UV_PRINT", { meshSize: 2 }).artboard, {
      width: 330,
      height: 122,
      machine: "o1-small",
    });
    assert.deepEqual(
      o1("ROTATE_ATTACHMENT", { frameWidth: 272.97, frameHeight: 135.66 })
        .artboard,
      { width: 272.97, height: 135.66, machine: "o1-rotary" },
    );
    // Round a cup not yet measured, the frame that xTool Studio starts with.
    assert.deepEqual(o1("ROTATE_ATTACHMENT", { frameWidth: -1 }).artboard, {
      width: 314,
      height: 150,
      machine: "o1-rotary",
    });
    // A mode of the O1 that Promptline doesn't write, on the large board.
    assert.equal(o1("DTF_PRINT", { meshSize: 1 }).artboard.machine, "o1");
  });

  it("says which inks of the O1 a document doesn't take over, but not those of a print as Promptline makes it", () => {
    const skipped = (processingType: string, values: Record<string, unknown>) =>
      readXs(
        onDevice(
          { extId: "DT002" },
          {
            profiles: { p1: { processingType, values } },
            bindings: [{ baseProfileId: "p1", displayIds: ["d1"] }],
          },
          [path()],
        ),
      ).skipped;
    assert.deepEqual(skipped("VECTOR_PRINT", { inkMode: "WC" }), []);
    assert.deepEqual(skipped("VECTOR_PRINT", {}), []);
    assert.deepEqual(
      skipped("VECTOR_PRINT", { inkMode: "V", isRaised: true }),
      ['INK "V"', "RAISED INK"],
    );
    assert.deepEqual(skipped("VECTOR_RELIEF_PRINT", { inkMode: "WC" }), [
      "VECTOR_RELIEF_PRINT",
    ]);
  });

  it("reads a project for a machine that Promptline doesn't know as one without", () => {
    const read = readXs(
      onDevice({ extId: "MF1" }, { bindings: "none" }, [path()]),
    );
    assert.equal(read.document.artboard.machine, undefined);
  });

  it("reads every processing type that Promptline writes for a machine back as a process that it writes the same way", () => {
    for (const processing of [
      XS_PROCESSING,
      ...XS_MACHINES.map((machine) => machine.processing),
    ]) {
      for (const type of Object.values(processing)) {
        const back = XS_PROCESSES[type as string];
        assert.ok(back, `${type} has a process`);
        assert.equal(processing[back], type, `${type} reads back as ${back}`);
      }
    }
  });
});

describe("a project that Promptline wrote, read back", () => {
  let counter = 0;
  const ids = () => {
    counter += 1;
    return `id-${counter}`;
  };

  it("keeps a kiss cut apart from a cut through the backing, and the tool of each layer of the C1", () => {
    const rect = (id: string, x: number): DrawObject => ({
      id,
      name: id,
      kind: "rect",
      transform: [1, 0, 0, 1, x, 20],
      style: DEFAULT_STYLE,
      process: null,
      width: 30,
      height: 20,
      cornerRadius: 0,
    });
    const layers = [
      { cutMode: "kiss" },
      { cutMode: "through" },
      { c1: { tool: "deep-cut", passes: 2 } },
    ] as const;
    const base = createDocument({ width: 304.8, height: 304.8, machine: "c1" });
    const document = applyAll(
      base,
      layers.flatMap((more, at): Operation[] => [
        {
          type: "add-layer",
          index: at,
          layer: {
            id: `cut-${at}`,
            name: `Cut ${at}`,
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
            ...more,
          },
        },
        {
          type: "add-object",
          layer: `cut-${at}`,
          index: 0,
          object: rect(`rect-${at + 1}`, 20 + 40 * at),
        },
      ]),
    ).document;
    const cuts = (each: Document) =>
      each.layers
        .filter((layer) => layer.objects.length > 0)
        .map(({ process, cutMode, c1, objects }) => [
          process,
          cutMode,
          c1,
          objects.length,
        ]);
    const read = readXs(documentXs(document, "Sticker", 0, ids).bytes);
    assert.deepEqual(read.skipped, []);
    assert.deepEqual(cuts(read.document), [
      ["cut", "kiss", undefined, 1],
      ["cut", "through", undefined, 1],
      ["cut", undefined, { tool: "deep-cut", passes: 2 }, 1],
    ]);
    // Sent to xTool Studio again, each is cut as deep as before.
    const again = readXs(documentXs(read.document, "Sticker", 0, ids).bytes);
    assert.deepEqual(cuts(again.document), cuts(read.document));
  });

  /** A document on the X1 with a layer of each process, a group and a picture. */
  function made(): Document {
    const square = (id: string, x: number, group?: string): DrawObject => ({
      id,
      kind: "path",
      name: id,
      transform: [1, 0, 0, 1, x, 30],
      d: "M0 0 L20 0 L20 10 L0 10 Z",
      style: DEFAULT_STYLE,
      process: null,
      ...(group ? { group } : {}),
    });
    return applyAll(
      createDocument({ width: 615, height: 320, machine: "x1" }),
      [
        { type: "add-group", group: { id: "lid", name: "Deckel" } },
        {
          type: "update-layer",
          id: "layer-1",
          patch: {
            name: "Cut",
            process: "cut",
            laser: { power: 90, speed: 12, passes: 2 },
          },
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: square("a", 10, "lid"),
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 1,
          object: square("b", 40, "lid"),
        },
        {
          type: "add-layer",
          index: 1,
          layer: {
            id: "score",
            name: "Score",
            visible: true,
            locked: false,
            process: "score",
            laser: { power: 20, speed: 200, passes: 1 },
            objects: [],
          },
        },
        {
          type: "add-object",
          layer: "score",
          index: 0,
          object: square("c", 70),
        },
        {
          type: "add-layer",
          index: 2,
          layer: {
            id: "engrave",
            name: "Engrave",
            visible: true,
            locked: false,
            process: "engrave-vector",
            objects: [],
          },
        },
        {
          type: "add-object",
          layer: "engrave",
          index: 0,
          object: {
            ...square("d", 100),
            style: { fill: "#00ff00", stroke: null, strokeWidth: 0 },
          },
        },
        {
          type: "add-object",
          layer: "engrave",
          index: 1,
          object: {
            id: "photo",
            kind: "image",
            name: "Foto",
            transform: [1, 0, 0, 1, 130, 30],
            style: { fill: null, stroke: null, strokeWidth: 0 },
            process: null,
            width: 8,
            height: 8,
            src: `data:image/png;base64,${PNG.toString("base64")}`,
          },
        },
      ] as never,
    ).document;
  }

  it("has the geometry, the processes, the values of the laser and the groups of the document", () => {
    const document = made();
    const { bytes } = documentXs(document, "Muster", 0, ids);
    const read = readXs(bytes);
    assert.deepEqual(read.skipped, []);
    assert.deepEqual(read.document.artboard, document.artboard);
    assert.deepEqual(
      read.document.layers.map((layer) => [
        layer.process,
        layer.laser,
        layer.objects.map((id) => read.document.objects[id]?.name),
      ]),
      [
        ["cut", { power: 90, speed: 12, passes: 2 }, ["a", "b"]],
        ["score", { power: 20, speed: 200, passes: 1 }, ["c"]],
        ["engrave-vector", undefined, ["d"]],
        ["engrave-raster", undefined, ["Foto"]],
      ],
    );
    for (const object of Object.values(read.document.objects)) {
      const before = Object.values(document.objects).find(
        (each) => each.name === object.name,
      );
      assert.deepEqual(box(object), box(before), object.name);
    }
    const d = Object.values(read.document.objects).find(
      (each) => each.name === "d",
    );
    assert.equal(d?.style.fill, "#00ff00");
    // The groups of Promptline aren't in the file, which only xTool Studio's have.
    assert.equal(read.document.groups, undefined);
  });
});

describe("importing a project of xTool Studio", () => {
  const read = () =>
    readXs(
      canvas(
        [
          path({ id: "a", groupTag: "g", processingType: "VECTOR_CUTTING" }),
          path({ id: "b", processingType: "VECTOR_ENGRAVING" }),
        ],
        {
          "canvases/c1.json": { groupData: { g: { groupName: "Deckel" } } },
          "devices/device-X1-1.json": { extId: "X1" },
        },
      ),
    ).document;

  it("takes the place of an empty document with its layers and its working area, as one step", () => {
    const target = createDocument();
    const edit = xsImportEdit(target, read(), "Probe");
    assert.equal(edit.label, "Import Probe");
    const document = applyAll(target, edit.operations).document;
    assert.deepEqual(
      document.layers.map((layer) => [layer.id, layer.name]),
      [
        ["layer-2", "Cut"],
        ["layer-3", "Score"],
      ],
    );
    assert.deepEqual(edit.layers, ["layer-2", "layer-3"]);
    assert.equal(document.artboard.machine, "x1");
    assert.equal(document.objects["path-1"]?.group, "group-1");
  });

  it("goes on top of a drawing with ids of its own, its layers named after the project", () => {
    const target = applyAll(createDocument(), [
      { type: "add-group", group: { id: "group-1", name: "Alt" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "path-1",
          kind: "path",
          name: "Probe",
          transform: [1, 0, 0, 1, 0, 0],
          d: "M0 0 L1 1",
          style: DEFAULT_STYLE,
          process: null,
          group: "group-1",
        },
      },
    ] as never).document;
    const edit = xsImportEdit(target, read(), "Muster");
    const document = applyAll(target, edit.operations).document;
    assert.deepEqual(
      document.layers.map((layer) => [layer.id, layer.name, layer.objects]),
      [
        ["layer-1", "Layer 1", ["path-1"]],
        ["layer-2", "Muster – Cut", ["path-2"]],
        ["layer-3", "Muster – Score", ["path-3"]],
      ],
    );
    assert.equal(document.objects["path-2"]?.group, "group-2");
    assert.equal(document.objects["path-3"]?.group, undefined);
    assert.deepEqual(document.artboard, target.artboard);
  });

  it("names a single layer after the project", () => {
    const target = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "x",
          kind: "path",
          name: "x",
          transform: [1, 0, 0, 1, 0, 0],
          d: "M0 0 L1 1",
          style: DEFAULT_STYLE,
          process: null,
        },
      },
    ] as never).document;
    const edit = xsImportEdit(
      target,
      readXs(canvas([path()])).document,
      "Probe",
    );
    assert.equal(
      applyAll(target, edit.operations).document.layers[1]?.name,
      "Probe",
    );
  });
});

describe("the tool import_xs", () => {
  /** The tool with the files of the chat, by their paths. */
  function importing(files: Record<string, Uint8Array>, chat = true) {
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Claude Code",
      changed: () => {},
      attachment: chat
        ? (file) => {
            const bytes = files[file];
            if (!bytes) {
              throw new DocumentError(`${file} is no file of the chat.`);
            }
            return bytes;
          }
        : undefined,
    };
    const tool = TOOLS.find((each) => each.name === "import_xs");
    assert.ok(tool);
    return {
      space,
      call: async (file: string) =>
        (await tool.run(space, { file } as never)) as {
          layers: string[];
          objects: number;
          plates: { plate: number; canvas: string; objects: number }[];
          skipped: string[];
        },
    };
  }

  it("imports a project of the chat as one step of the agent, and says what it left out", async () => {
    const { space, call } = importing({
      "/chat/1/Probe.xs": canvas([
        path({ customData: { processingType: "VECTOR_CUTTING" } }),
        { id: "s", type: "STAR" },
      ]),
    });
    assert.deepEqual(await call("/chat/1/Probe.xs"), {
      layers: ["layer-2"],
      objects: 1,
      plates: [{ plate: 1, canvas: "", objects: 1 }],
      skipped: ["STAR"],
    });
    const document = space.history.document;
    assert.deepEqual(
      document.layers.map((layer) => [layer.name, layer.process]),
      [["Cut", "cut"]],
    );
    assert.equal(space.history.steps.at(-1)?.label, "Import Probe");
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Claude Code",
    });
  });

  it("refuses a file that isn't of the chat, isn't a project of xTool Studio, or has nothing to import", async () => {
    await assert.rejects(
      importing({}, false).call("/chat/1/Probe.xs"),
      /only the chat of Promptline sends them/,
    );
    const { call } = importing({
      "/chat/1/Probe.svg": strToU8("<svg/>"),
      "/chat/1/Leer.xs": canvas([]),
      "/chat/1/Stern.xs": canvas([{ id: "s", type: "STAR" }]),
    });
    await assert.rejects(call("/chat/1/Probe.svg"), /ends in \.xs/);
    await assert.rejects(call("/chat/1/Gone.xs"), /no file of the chat/);
    await assert.rejects(
      call("/chat/1/Leer.xs"),
      /^DocumentError: Leer\.xs has no objects that Promptline reads\.$/,
    );
    await assert.rejects(
      call("/chat/1/Stern.xs"),
      /has no objects that Promptline reads; it left out STAR\./,
    );
  });
});

describe("a project of xTool Studio of several canvases", () => {
  /** A canvas of a project made by hand: its id, its title, its displays and its groups. */
  interface Tab {
    readonly id: string;
    readonly title?: unknown;
    readonly displays?: readonly Record<string, unknown>[];
    readonly groupData?: Record<string, unknown>;
  }

  /**
   * A project of the canvases, listed in the order of its tabs as project.json lists
   * them, the last one active, as the user's own project was; a canvas without
   * displays has no file of them.
   */
  function canvases(
    tabs: readonly Tab[],
    files: Record<string, unknown> = {},
    listed: readonly string[] = tabs.map((tab) => tab.id),
  ): Uint8Array {
    return project({
      "project.json": {
        activeCanvasId: tabs.at(-1)?.id,
        modules: { canvases: listed },
      },
      ...Object.fromEntries(
        tabs.flatMap((tab) => [
          [
            `canvases/${tab.id}.json`,
            { id: tab.id, title: tab.title, groupData: tab.groupData ?? {} },
          ],
          ...(tab.displays
            ? [
                [
                  `canvases/${tab.id}/displays-0.json`,
                  { canvasId: tab.id, displays: tab.displays },
                ],
              ]
            : []),
        ]),
      ),
      ...files,
    });
  }

  /** The canvases of a car, as the user's project had them, and some that bring nothing. */
  const car = () =>
    canvases(
      [
        {
          id: "a",
          title: "Lasern 1",
          displays: [path({ id: "a1", name: "Rad", groupTag: "g" })],
          groupData: { g: { groupName: "Achse" } },
        },
        {
          id: "b",
          title: "{panel}2",
          displays: [
            path({
              id: "b1",
              name: "Tür",
              groupTag: "g",
              processingType: "VECTOR_CUTTING",
            }),
          ],
          groupData: { g: { groupName: "Achse" } },
        },
        // An empty tab, and one of a canvas in 3D, bring no plate.
        { id: "leer", title: "Leer" },
        { id: "raum", title: "3D", displays: [{ id: "m", type: "MODEL_3D" }] },
        {
          id: "c",
          title: "Plan-Gravur 1",
          displays: [path({ id: "c1", name: "Logo" })],
        },
        {
          id: "d",
          title: "  Plan-Gravur\n2 ",
          displays: [path({ id: "d1", name: "Dach" })],
        },
        // A canvas that project.json doesn't list comes last.
        { id: "e", title: 5, displays: [path({ id: "e1", name: "Rest" })] },
      ],
      {},
      ["a", "b", "leer", "raum", "c", "d"],
    );

  /** The object of a document by its name. */
  const named = (document: Document, name: string) =>
    Object.values(document.objects).find((object) => object.name === name);

  it("reads every canvas onto a plate of its own, in the order of the tabs, named as the canvas is", () => {
    const { document, skipped } = readXs(car());
    assert.deepEqual(skipped, ["MODEL_3D"]);
    assert.equal(document.plates, 5);
    // A title that xTool Studio gives a new canvas is no name.
    assert.deepEqual(document.plateNames, [
      "Lasern 1",
      "",
      "Plan-Gravur 1",
      "Plan-Gravur 2",
    ]);
    // Each plate as large as what each canvas holds, from 0, 0.
    assert.deepEqual(document.artboard, { width: 20, height: 25 });
    for (const [name, plate] of [
      ["Rad", 0],
      ["Tür", 1],
      ["Logo", 2],
      ["Dach", 3],
      ["Rest", 4],
    ] as const) {
      const object = named(document, name);
      assert.equal(plateOf(document, object?.id as string), plate, name);
      const [x, y] = plateCornerOf(document, plate);
      assert.deepEqual(box(object), [x + 10, y + 20, 10, 5], name);
    }
    // The groups of two canvases stay apart, though their tags are the same.
    const [wheel, door] = [named(document, "Rad"), named(document, "Tür")];
    assert.ok(wheel?.group && door?.group);
    assert.notEqual(wheel.group, door.group);
    assert.deepEqual(
      Object.values(document.groups ?? {}).map((group) => group.name),
      ["Achse", "Achse"],
    );
  });

  it("makes a canvas on another board of the O1 on a plate of that machine", () => {
    const mode = (activeMode: string, data: Record<string, unknown>) => ({
      activeMode,
      modes: { [activeMode]: { data } },
    });
    const { document } = readXs(
      canvases(
        ["Groß", "Klein", "{panel}3", ""].map((title, at) => ({
          id: `o${at}`,
          title,
          displays: [path({ id: `p${at}`, name: `Teil ${at}` })],
        })),
        {
          "devices/device-DT002-1.json": {
            deviceCode: "DT002",
            extId: "DT002",
            processing: {
              o0: mode("UV_PRINT", { meshSize: 1 }),
              o1: mode("UV_PRINT", { meshSize: 2 }),
              // Round a cup, which no plate after the first is made on.
              o2: mode("ROTATE_ATTACHMENT", { frameWidth: 200 }),
              o3: mode("UV_PRINT", { meshSize: 1 }),
            },
          },
        },
      ),
    );
    assert.deepEqual(document.artboard, {
      width: 330,
      height: 420,
      machine: "o1",
    });
    assert.deepEqual(document.plateNames, ["Groß", "Klein"]);
    assert.deepEqual(document.plateMachines, ["", "o1-small"]);
    assert.deepEqual(plateArtboard(document, 1), {
      width: 330,
      height: 122,
      machine: "o1-small",
    });
    const [x, y] = plateCornerOf(document, 1);
    assert.deepEqual(box(named(document, "Teil 1")), [x + 10, y + 20, 10, 5]);
    // Imported into an empty document, the plates keep their machines.
    const target = createDocument();
    const imported = applyAll(
      target,
      xsImportEdit(target, document, "Druck").operations,
    ).document;
    assert.deepEqual(imported.plateMachines, ["", "o1-small"]);
    assert.deepEqual(box(named(imported, "Teil 1")), [x + 10, y + 20, 10, 5]);
  });

  it("places the objects of each canvas of the X1 by the frame of its camera", () => {
    const [ox, oy] = X1_ORIGIN;
    const { document } = readXs(
      canvases(
        ["x", "y"].map((id) => ({
          id,
          displays: [
            path({ id, name: id, transform: [1, 0, 0, 1, ox + 1, oy + 2] }),
          ],
        })),
        {
          "devices/device-X1-1.json": {
            extId: "X1",
            processing: {
              x: { activeMode: "LASER_PLANE" },
              y: { activeMode: "LASER_PLANE" },
            },
          },
        },
      ),
    );
    assert.equal(document.artboard.machine, "x1");
    assert.equal(document.plateMachines, undefined);
    assert.equal(document.plateNames, undefined);
    assert.deepEqual(box(named(document, "x")), [1, 2, 10, 5]);
    const [x] = plateCornerOf(document, 1);
    assert.deepEqual(box(named(document, "y")), [x + 1, 2, 10, 5]);
  });

  it("leaves out the canvases after the most plates that a drawing takes, and names them", () => {
    const { document, skipped } = readXs(
      canvases(
        Array.from({ length: MAX_PLATES + 3 }, (_, at) => ({
          id: `c${at}`,
          title: at === MAX_PLATES ? "Rest" : "",
          displays: [path({ id: `p${at}` })],
        })),
      ),
    );
    assert.equal(document.plates, MAX_PLATES);
    assert.equal(Object.keys(document.objects).length, MAX_PLATES);
    assert.deepEqual(skipped, ['CANVAS "Rest"', "2 × CANVAS"]);
  });

  it("takes the place of an empty document with its plates, their names and their machines", () => {
    const project = readXs(car()).document;
    const target = applyAll(createDocument(), [
      { type: "set-plates", plates: 7, names: ["Alt"], machines: ["", "c1"] },
    ]).document;
    const edit = xsImportEdit(target, project, "Auto");
    const document = applyAll(target, edit.operations).document;
    assert.equal(document.plates, 5);
    assert.deepEqual(document.plateNames, project.plateNames);
    assert.equal(document.plateMachines, undefined);
    assert.deepEqual(document.artboard, project.artboard);
    assert.deepEqual(box(named(document, "Dach")), box(named(project, "Dach")));
    assert.deepEqual(edit.plates, [
      { plate: 1, canvas: "Lasern 1", objects: 1 },
      { plate: 2, canvas: "", objects: 1 },
      { plate: 3, canvas: "Plan-Gravur 1", objects: 1 },
      { plate: 4, canvas: "Plan-Gravur 2", objects: 1 },
      { plate: 5, canvas: "", objects: 1 },
    ]);
    assert.deepEqual(edit.left, []);
  });

  /** A drawing of two plates, the first named, with an object on the first. */
  const drawing = (more: Record<string, unknown> = {}) =>
    applyAll(createDocument(), [
      { type: "set-plates", plates: 2, names: ["Holz"] },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "path-1",
          kind: "path",
          name: "Alt",
          transform: [1, 0, 0, 1, 0, 0],
          d: "M0 0 L1 1",
          style: DEFAULT_STYLE,
          process: null,
          ...more,
        },
      },
    ] as never).document;

  it("puts the canvases after the first onto new plates after the last of a drawing, named as they are", () => {
    const target = drawing();
    const edit = xsImportEdit(target, readXs(car()).document, "Auto");
    const document = applyAll(target, edit.operations).document;
    assert.equal(document.plates, 6);
    assert.deepEqual(document.plateNames, [
      "Holz",
      "",
      "",
      "Plan-Gravur 1",
      "Plan-Gravur 2",
    ]);
    assert.deepEqual(
      edit.plates.map((each) => [each.plate, each.canvas]),
      [
        [1, "Lasern 1"],
        [3, ""],
        [4, "Plan-Gravur 1"],
        [5, "Plan-Gravur 2"],
        [6, ""],
      ],
    );
    for (const [name, plate] of [
      ["Rad", 0],
      ["Tür", 2],
      ["Logo", 3],
      ["Dach", 4],
      ["Rest", 5],
    ] as const) {
      const object = named(document, name);
      assert.equal(plateOf(document, object?.id as string), plate, name);
      const [x, y] = plateCornerOf(document, plate);
      assert.deepEqual(box(object), [x + 10, y + 20, 10, 5], name);
    }
    // The first plate keeps its name, and new plates without one get none.
    const unnamed = readXs(
      canvases([
        { id: "a", title: "Eins", displays: [path({ id: "a1" })] },
        { id: "b", displays: [path({ id: "b1" })] },
      ]),
    ).document;
    const second = xsImportEdit(target, unnamed, "Zwei");
    const after = applyAll(target, second.operations).document;
    assert.equal(after.plates, 3);
    assert.deepEqual(after.plateNames, ["Holz"]);
  });

  it("brings the first canvas alone beside variants, and only as many as the plates take", () => {
    const project = readXs(car()).document;
    const target = drawing({ variant: "B" });
    const edit = xsImportEdit(target, project, "Auto");
    const document = applyAll(target, edit.operations).document;
    assert.equal(document.plates, 2);
    assert.deepEqual(edit.plates, [
      { plate: 1, canvas: "Lasern 1", objects: 1 },
    ]);
    assert.deepEqual(edit.left, [
      "2 × CANVAS",
      'CANVAS "Plan-Gravur 1"',
      'CANVAS "Plan-Gravur 2"',
    ]);
    // Neither the layer nor the group of the door, which stays out, comes.
    assert.deepEqual(
      document.layers.map((layer) => layer.name),
      ["Layer 1", "Auto"],
    );
    assert.equal(Object.keys(document.groups ?? {}).length, 1);
    const full = applyAll(drawing(), [
      { type: "set-plates", plates: MAX_PLATES - 1 },
    ]).document;
    const some = xsImportEdit(full, project, "Auto");
    assert.equal(applyAll(full, some.operations).document.plates, MAX_PLATES);
    assert.deepEqual(
      some.plates.map((each) => each.plate),
      [1, MAX_PLATES],
    );
    assert.deepEqual(some.left, [
      'CANVAS "Plan-Gravur 1"',
      'CANVAS "Plan-Gravur 2"',
      "CANVAS",
    ]);
  });

  it("takes an empty project with its empty layer", () => {
    const edit = xsImportEdit(
      createDocument(),
      readXs(canvas([])).document,
      "Leer",
    );
    assert.equal(edit.layers.length, 1);
    assert.deepEqual(edit.plates, [{ plate: 1, canvas: "", objects: 0 }]);
  });

  it("imports every canvas with the tool import_xs, as list_plates then lists them", async () => {
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Claude Code",
      changed: () => {},
      attachment: () => car(),
    };
    const tool = (name: string) => {
      const found = TOOLS.find((each) => each.name === name);
      assert.ok(found);
      return found;
    };
    const answer = (await tool("import_xs").run(space, {
      file: "/chat/1/Auto.xs",
    })) as { objects: number; plates: unknown[]; skipped: string[] };
    assert.equal(answer.objects, 5);
    assert.equal(answer.plates.length, 5);
    assert.deepEqual(answer.skipped, ["MODEL_3D"]);
    const listed = (await tool("list_plates").run(space, {})) as {
      plates: { name?: string; objects: string[] }[];
    };
    assert.deepEqual(
      listed.plates.map((plate) => [plate.name ?? "", plate.objects.length]),
      [
        ["Lasern 1", 1],
        ["", 1],
        ["Plan-Gravur 1", 1],
        ["Plan-Gravur 2", 1],
        ["", 1],
      ],
    );
  });
});
