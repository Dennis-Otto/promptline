import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { pageKerf } from "../src/main/geometry.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { type Dialogs, Project } from "../src/main/project.ts";
import { outlinesHere } from "../src/renderer/combiner.ts";
import { layerPatchEdit, layerRows } from "../src/renderer/layers.ts";
import type { Geometry } from "../src/renderer/tools/boolean.ts";
import { kerfEdit, kerfOutline } from "../src/renderer/tools/kerf.ts";
import { History } from "../src/shared/document/history.ts";
import type { MaterialTest } from "../src/shared/document/material-test.ts";
import { MECHANISM_DEFAULTS } from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import { tempFolder } from "./temp.ts";

const shape = (id: string, extra: Record<string, unknown>) => ({
  id,
  name: id,
  transform: [1, 0, 0, 1, 0, 0],
  style: DEFAULT_STYLE,
  process: null,
  ...extra,
});

/** A layer that cuts with a kerf of 0.2 mm, one that engraves with one, and one without. */
function plate(): Document {
  const empty = createDocument();
  return applyAll(empty, [
    { type: "add-group", group: { id: "g", name: "Panels" } },
    {
      type: "update-layer",
      id: "layer-1",
      patch: { name: "Cut", process: "cut", kerf: 0.2 },
    },
    {
      type: "add-layer",
      layer: {
        id: "engrave",
        name: "Engrave",
        visible: true,
        locked: false,
        process: "engrave-vector",
        kerf: 0.2,
        objects: [],
      },
      index: 1,
    },
    {
      type: "add-layer",
      layer: {
        id: "plain",
        name: "Plain",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 2,
    },
    ...(
      [
        [
          "layer-1",
          shape("square", {
            kind: "rect",
            width: 10,
            height: 10,
            cornerRadius: 0,
            group: "g",
            style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          }),
        ],
        ["layer-1", shape("line", { kind: "path", d: "M0 0 L5 5" })],
        [
          "layer-1",
          shape("ring", {
            kind: "path",
            transform: [1, 0, 0, 1, 20, 0],
            d: "M0 0 L5 0 L5 5 Z M1 1 L2 1 L2 2 Z",
          }),
        ],
        [
          "layer-1",
          shape("scored", {
            kind: "ellipse",
            radiusX: 2,
            radiusY: 2,
            process: "score",
          }),
        ],
        [
          "layer-1",
          shape("photo", {
            kind: "image",
            width: 4,
            height: 4,
            src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          }),
        ],
        [
          "layer-1",
          shape("lost", {
            kind: "rect",
            transform: [1, 0, 0, 1, 40, 0],
            width: 1,
            height: 1,
            cornerRadius: 0,
          }),
        ],
        [
          "engrave",
          shape("logo", { kind: "rect", width: 3, height: 3, cornerRadius: 0 }),
        ],
        [
          "plain",
          shape("free", {
            kind: "rect",
            transform: [1, 0, 0, 1, 50, 0],
            width: 3,
            height: 3,
            cornerRadius: 0,
          }),
        ],
      ] as const
    ).map(([layer, object], index) => ({
      type: "add-object" as const,
      layer,
      index: layer === "layer-1" ? index : 0,
      object: object as never,
    })),
  ]).document;
}

/** Outlines and offsets whose numbers say what was asked: the offset at its corner. */
const LOST = "M9 9 L9 9 Z";
const geometry: Geometry = {
  outline: (object) => (object.id === "lost" ? LOST : "M0 0 L1 0 L1 1 Z"),
  offset: (d, distance) =>
    d === LOST ? null : `M${distance} ${distance} L1 0 L1 1 Z`,
  combine: () => null,
  stroke: () => null,
};

const here = outlinesHere(geometry);

describe("the kerf of a layer that cuts", () => {
  it("moves each closed cut outline half of it outwards, in its place, and nothing else", async () => {
    const document = plate();
    const made = await kerfEdit(document, here);
    assert.ok(made);
    assert.equal(made.label, "Make up for the kerf");
    const after = applyAll(document, made.operations).document;
    const d = (id: string) => (after.objects[id] as { d?: string }).d;
    assert.equal(d("square"), "M0.1 0.1 L1 0 L1 1 Z");
    assert.equal(d("ring"), "M0.1 0.1 L1 0 L1 1 Z");
    assert.equal(after.objects.square?.kind, "path");
    assert.equal(after.objects.square?.group, "g");
    assert.deepEqual(after.objects.square?.style, {
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.1,
    });
    // Open lines, scored shapes, pictures, an outline that the offset loses, and the
    // layers that engrave or have no kerf stay as they were.
    for (const id of ["line", "scored", "photo", "lost", "logo", "free"]) {
      assert.deepEqual(after.objects[id], document.objects[id], id);
    }
    // In the same order on its layer.
    assert.deepEqual(after.layers[0]?.objects, document.layers[0]?.objects);
    const stroked = apply(document, {
      type: "update-object",
      id: "ring",
      patch: { style: { fill: null, stroke: "#ff0000", strokeWidth: 0.3 } },
    }).document;
    const kept = applyAll(
      stroked,
      (await kerfEdit(stroked, here))?.operations ?? [],
    ).document;
    assert.equal(kept.objects.ring?.style.stroke, "#ff0000");
    assert.equal(kept.objects.ring?.style.strokeWidth, 0.3);
    assert.equal(await kerfEdit(createDocument(), here), null);
    // A box whose outlines make up for the kerf themselves isn't made up for twice;
    // one without a kerf of its own is.
    const boxed = (kerf: number) =>
      apply(document, {
        type: "update-group",
        id: "g",
        patch: {
          box: { width: 50, depth: 40, height: 30, thickness: 3, kerf },
        },
      }).document;
    const own = boxed(0.1);
    const twice = applyAll(
      own,
      (await kerfEdit(own, here))?.operations ?? [],
    ).document;
    assert.deepEqual(twice.objects.square, own.objects.square);
    // Neither is a piece of a part that was split, whose seams make up for it.
    const { groups: _groups, ...drawn } = own;
    const pieced = applyAll(drawn, [
      {
        type: "add-group",
        group: {
          id: "g",
          name: "Sign 1/2",
          piece: {
            of: "Sign",
            number: 1,
            count: 2,
            joint: "puzzle",
            kerf: 0.1,
          },
        },
      },
    ]).document;
    assert.deepEqual(
      applyAll(pieced, (await kerfEdit(pieced, here))?.operations ?? [])
        .document.objects.square,
      own.objects.square,
    );
    const none = boxed(0);
    const once = applyAll(
      none,
      (await kerfEdit(none, here))?.operations ?? [],
    ).document;
    assert.equal(
      (once.objects.square as { d?: string }).d,
      "M0.1 0.1 L1 0 L1 1 Z",
    );
    // Nor are the parts of a hinge with a kerf of its own; those of one without are.
    const kit = (kerf: number) =>
      apply(document, {
        type: "update-group",
        id: "g",
        patch: {
          mechanism: { ...MECHANISM_DEFAULTS["pin-hinge"], kerf },
        },
      }).document;
    const hinged = kit(0.1);
    assert.deepEqual(
      applyAll(hinged, (await kerfEdit(hinged, here))?.operations ?? [])
        .document.objects.square,
      hinged.objects.square,
    );
    const plain = kit(0);
    assert.equal(
      (
        applyAll(plain, (await kerfEdit(plain, here))?.operations ?? [])
          .document.objects.square as { d?: string }
      ).d,
      "M0.1 0.1 L1 0 L1 1 Z",
    );
    // Nor is the comb of a kerf test, whose slots tell the kerf only as they are drawn,
    // though a material chosen after it gave its layer one; the cells of a grid are.
    const tested = (test: MaterialTest): Document => ({
      ...document,
      groups: { g: { id: "g", name: "Panels", test } },
    });
    const comb = tested({ kind: "kerf", kerfs: [0.1, 0.2] });
    assert.deepEqual(
      applyAll(comb, (await kerfEdit(comb, here))?.operations ?? []).document
        .objects.square,
      comb.objects.square,
    );
    const grid = tested({ kind: "grid" });
    assert.notDeepEqual(
      applyAll(grid, (await kerfEdit(grid, here))?.operations ?? []).document
        .objects.square,
      grid.objects.square,
    );
  });

  it("leaves what the blade of the C1 cuts as it is drawn, on its own plate and after the O1", async () => {
    const [width, height] = [304.8, 304.8];
    const onC1 = applyAll(plate(), [
      { type: "set-artboard", artboard: { width, height, machine: "c1" } },
    ]).document;
    assert.equal(await kerfEdit(onC1, here), null);
    const printed = applyAll(plate(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
    ]).document;
    // What the O1 printed the X1 cuts, unless the drawing says that the C1 does.
    assert.ok(await kerfEdit(printed, here));
    assert.equal(
      await kerfEdit({ ...printed, workflow: { cutters: ["c1"] } }, here),
      null,
    );
  });

  it("shrinks a hole of several parts as it is drawn where they can't be united", () => {
    // Two squares in a hole: what makes them one fails, as `combine` of this geometry.
    const squares = "M0 0 H10 V10 H0 Z M20 0 H30 V10 H20 Z";
    const asked: [string, number][] = [];
    const made = kerfOutline(
      shape("holes", { kind: "path", d: squares }) as unknown as DrawObject,
      [true, true],
      0.1,
      {
        ...geometry,
        outline: () => squares,
        offset: (d, distance) => {
          asked.push([d, distance]);
          return d;
        },
      },
    );
    assert.equal(asked.length, 1);
    assert.equal(asked[0]?.[1], -0.1);
    // Both parts are still there, neither lost with what failed.
    assert.equal(made, asked[0]?.[0]);
    assert.equal(made?.match(/M/g)?.length, 2);
  });

  it("is a width above 0 and at most 2 mm, which the chat sets and takes away", () => {
    for (const kerf of [0, -1, 2.5, "0.1"]) {
      assert.throws(
        () =>
          apply(createDocument(), {
            type: "update-layer",
            id: "layer-1",
            patch: { kerf } as never,
          }),
        DocumentError,
      );
    }
    const space: Workspace = {
      history: new History(createDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "update_layer");
    assert.ok(tool);
    assert.deepEqual(tool.run(space, { id: "layer-1", kerf: 0.15 } as never), {
      id: "layer-1",
      changed: ["kerf"],
    });
    assert.equal(space.history.document.layers[0]?.kerf, 0.15);
    tool.run(space, { id: "layer-1", kerf: 0 } as never);
    assert.equal(space.history.document.layers[0]?.kerf, undefined);
  });

  it("shows on a layer that cuts as a field in mm, and changes as a step", () => {
    const rows = layerRows(plate(), textOf("de"));
    assert.match(
      rows,
      /data-layer="layer-1"[\s\S]*?<span class="value-name">Fuge<\/span><input class="kerf-input" data-act="kerf" name="kerf" value="0.2" placeholder="–"[^>]*aria-label="Die Schnittfuge von Cut in mm"/,
    );
    assert.match(rows, /data-layer="plain"[\s\S]*?name="kerf" value=""/);
    assert.equal(
      rows.match(/class="kerf-input"/g)?.length,
      2,
      "The layer that engraves has none.",
    );
    const document = plate();
    assert.equal(
      layerPatchEdit(document, "plain", { kerf: 0.1 })?.label,
      "Set the kerf of Plain to 0.1 mm",
    );
    assert.equal(
      layerPatchEdit(document, "layer-1", { kerf: undefined })?.label,
      "Take the kerf of Cut away",
    );
  });

  it("is made up for by the window, which may not be there", async () => {
    const document = plate();
    assert.deepEqual(
      await pageKerf(async () => ({ unavailable: "no window" }))(document),
      { unavailable: "no window" },
    );
    assert.equal(await pageKerf(async () => null)(document), document);
    const moved = await pageKerf(async (request, asked) => {
      assert.deepEqual(request, { kind: "kerf", ids: [] });
      return kerfEdit(asked, here);
    })(document);
    assert.ok("layers" in moved);
    assert.equal(
      (moved.objects.square as { d?: string }).d,
      "M0.1 0.1 L1 0 L1 1 Z",
    );
  });

  it("goes into the SVG and the DXF that the export writes, or says why not", async () => {
    const folder = tempFolder("promptline-kerf-");
    const failed: string[] = [];
    const dialogs = (file: string): Dialogs =>
      ({
        exportTo: async () => path.join(folder, file),
        failed: async (message: string, detail: string) => {
          failed.push(`${message} ${detail}`);
        },
        withoutValues: async () => true,
        warned: async () => {},
      }) as unknown as Dialogs;
    const asked: Document[] = [];
    const project = (
      file: string,
      kerf: Project extends never ? never : Parameters<typeof pageKerf>[0],
    ) =>
      new Project(
        new History(plate()),
        dialogs(file),
        "0.1.0",
        () => {},
        undefined,
        undefined,
        undefined,
        pageKerf(kerf),
      );
    const moving = async (_request: unknown, document: Document) => {
      asked.push(document);
      // A rectangle a millimetre larger all round, as a path in its place.
      return kerfEdit(
        document,
        outlinesHere({
          ...geometry,
          outline: () => "M0 0 L1 0 L1 1 Z",
          offset: () => "M-1 -1 L12 -1 L12 12 L-1 12 Z",
        }),
      );
    };
    assert.equal(await project("plate.svg", moving).export(), true);
    assert.match(
      readFileSync(path.join(folder, "plate.svg"), "utf8"),
      /M-1 -1 L12 -1 L12 12 L-1 12 Z/,
    );
    assert.equal(await project("plate.dxf", moving).export(), true);
    assert.match(readFileSync(path.join(folder, "plate.dxf"), "utf8"), /-1/);
    assert.equal(asked.length, 2);
    assert.equal(
      await project("gone.svg", async () => ({
        unavailable: "the window of Promptline isn't open",
      })).export(),
      false,
    );
    assert.deepEqual(failed, [
      "gone.svg couldn't be exported. the window of Promptline isn't open",
    ]);
    // A project that knows no window exports the cuts as they are.
    const bare = new Project(
      new History(plate()),
      dialogs("bare.svg"),
      "0.1.0",
      () => {},
    );
    assert.equal(await bare.export(), true);
    // A document without a kerf doesn't ask the window.
    const plain = new Project(
      new History(createDocument()),
      dialogs("plain.svg"),
      "0.1.0",
      () => {},
    );
    assert.equal(await plain.export(), true);
  });
});
