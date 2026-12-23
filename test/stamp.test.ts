import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MaterialStore } from "../src/main/material-store.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { Geometry } from "../src/renderer/tools/boolean.ts";
import {
  stampArea,
  stampEdit,
  stampOutline,
} from "../src/renderer/tools/stamp.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  DEFAULT_STAMP,
  notchDepth,
  rubberIn,
  STAMP_NAMES,
  STAMP_RUBBER,
  stampProblem,
} from "../src/shared/document/stamp.ts";
import { kitGeometry } from "./kit-geometry.ts";

/** An L of 20 by 10 mm at 50, 40: its foot reaches right, so that a mirror shows. */
const L = "M50 40 H56 V44 H70 V50 H50 Z";

const path = (id: string, d: string, more: Partial<Path> = {}): Path => ({
  id,
  kind: "path",
  name: id,
  transform: [1, 0, 0, 1, 0, 0],
  style: { fill: "#000000", stroke: null, strokeWidth: 0 },
  process: null,
  d,
  ...more,
});

/** A drawing of the L and a picture on one layer that does nothing. */
function drawing(): Document {
  const document = createDocument({ width: 200, height: 150 });
  return applyAll(document, [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: path("letter", L),
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 10,
        height: 10,
        src: "data:image/png;base64,AA==",
      },
    },
  ]).document;
}

/** Whether an area covers a point, by a tiny square there that CanvasKit intersects with it. */
const covers = (d: string, x: number, y: number) =>
  kitGeometry.combine(
    d,
    `M${x - 0.05} ${y - 0.05} H${x + 0.05} V${y + 0.05} H${x - 0.05} Z`,
    "intersect",
  ) !== null;

describe("the values of a stamp", () => {
  it("are a margin above 0 and at most 50 mm and whether it has a notch", () => {
    assert.equal(stampProblem(DEFAULT_STAMP), null);
    assert.equal(stampProblem({ margin: 50, handle: false }), null);
    for (const margin of [0, 51, "3", undefined]) {
      assert.match(
        String(stampProblem({ margin, handle: true })),
        /its margin is above 0 and at most 50 mm/,
      );
    }
    assert.match(
      String(stampProblem({ margin: 3 })),
      /notch of its handle is true or false/,
    );
    assert.match(String(stampProblem(null)), /its margin/);
  });

  it("notch the frame well clear of the design, at most 2 mm deep", () => {
    assert.equal(notchDepth(3), 1.8);
    assert.equal(notchDepth(10), 2);
  });

  it("find the rubber of the library, by its id or its name", () => {
    assert.equal(rubberIn(MATERIALS), null);
    assert.equal(rubberIn([...MATERIALS, STAMP_RUBBER]), STAMP_RUBBER);
    const own = {
      ...STAMP_RUBBER,
      id: "own-gummi-2-mm",
      name: { en: "Gummi 2 mm", de: "Gummi 2 mm" },
    };
    assert.equal(rubberIn([own]), own);
    assert.equal(rubberIn([]), null);
  });
});

describe("the outline of a stamp", () => {
  it("is its frame, clockwise, with a notch in the middle of its top edge where asked", () => {
    const frame = { x: 0, y: 0, width: 10, height: 5 };
    assert.equal(stampOutline(frame, 0), "M0 0 H10 V5 H0 Z");
    assert.equal(stampOutline(frame, 1), "M0 0 H4 L5 1 L6 0 H10 V5 H0 Z");
  });
});

describe("the area that a stamp raises", () => {
  /** A fake of CanvasKit that names what it makes. */
  const fake: Geometry = {
    outline: (object) => (object.id === "none" ? null : `M0 0 ${object.id}`),
    combine: (a, b, op) => `${a} ${op} ${b}`,
    offset: () => null,
    stroke: (d, width) => (width === 0.5 ? null : `${d} ~${width}`),
  };

  it("is the fill and the stroke of a shape, the stroke as wide as its transform makes it", () => {
    assert.equal(stampArea(path("filled", L), fake), "M0 0 filled");
    const lines = path("lines", L, {
      style: { fill: null, stroke: "#000000", strokeWidth: 0.4 },
      transform: [2, 0, 0, 2, 0, 0],
    });
    assert.equal(stampArea(lines, fake), "M0 0 lines ~0.8");
    assert.equal(
      stampArea({ ...lines, style: { ...lines.style, fill: "#ff0000" } }, fake),
      "M0 0 lines union M0 0 lines ~0.8",
    );
  });

  it("is nothing of a picture, a helper, a shape without an outline, or one without paint", () => {
    const photo = drawing().objects.photo as DrawObject;
    assert.equal(stampArea(photo, fake), null);
    assert.equal(stampArea(path("helper", L, { helper: true }), fake), null);
    assert.equal(stampArea(path("none", L), fake), null);
    const thin = path("thin", L, {
      style: { fill: null, stroke: "#000000", strokeWidth: 0.5 },
    });
    assert.equal(stampArea(thin, fake), null);
    assert.equal(
      stampArea({ ...thin, style: { ...thin.style, stroke: null } }, fake),
      null,
    );
  });
});

describe("a stamp of a design", () => {
  it("mirrors the design, engraves around it inside the frame, and cuts the frame with its notch", () => {
    const document = drawing();
    const made = stampEdit(
      document,
      ["letter", "photo"],
      DEFAULT_STAMP,
      kitGeometry,
    );
    assert.ok(made);
    assert.equal(made.label, "Make a stamp of 1 object(s)");
    const after = applyAll(document, made.operations).document;
    // The letter gives way; the picture, which raises nothing, stays.
    assert.equal(after.objects.letter, undefined);
    assert.ok(after.objects.photo);
    const [engraving, outline] = made.ids.map(
      (id) => after.objects[id] as Path,
    );
    assert.ok(engraving && outline);
    assert.equal(after.groups?.[made.group]?.name, "Stamp");
    assert.equal(engraving.group, made.group);
    assert.equal(outline.group, made.group);
    const layerOf = (id: string) =>
      after.layers.find((layer) => layer.objects.includes(id));
    assert.equal(layerOf(engraving.id)?.process, "engrave-vector");
    assert.equal(layerOf(engraving.id)?.name, "Engrave");
    assert.equal(layerOf(outline.id)?.process, "cut");
    assert.equal(layerOf(outline.id)?.name, "Cut");
    assert.deepEqual(engraving.style, {
      fill: "#000000",
      stroke: null,
      strokeWidth: 0,
    });
    assert.equal(outline.style.stroke, "#e03131");
    assert.equal(outline.d, "M47 37 H58.2 L60 38.8 L61.8 37 H73 V53 H47 Z");
    // The foot of the L reaches left now: raised there, engraved where it was.
    assert.equal(covers(engraving.d, 52, 47), false);
    assert.equal(covers(engraving.d, 68, 42), false);
    assert.equal(covers(engraving.d, 52, 42), true);
    assert.equal(covers(engraving.d, 68, 47), false);
    assert.equal(covers(engraving.d, 58, 42), true);
    assert.equal(covers(engraving.d, 48, 38), true);
    assert.equal(covers(engraving.d, 46, 38), false);
    // The drawing keeps its material as it was.
    assert.equal(after.material, undefined);
  });

  it("takes the layers that engrave and cut, and the rubber, with its values on each layer", () => {
    const document = applyAll(drawing(), [
      {
        type: "add-layer",
        layer: {
          id: "cutting",
          name: "Schnitt",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
    ]).document;
    const made = stampEdit(
      document,
      ["letter"],
      { margin: 5, handle: false },
      kitGeometry,
      { ...STAMP_NAMES, group: "Stempel", engraveLayer: "Gravieren" },
      STAMP_RUBBER,
      "de",
    );
    assert.ok(made);
    const after = applyAll(document, made.operations).document;
    const outline = after.objects[made.ids[1] as string] as Path;
    assert.equal(outline.d, "M45 35 H75 V55 H45 Z");
    assert.ok(
      after.layers
        .find((layer) => layer.id === "cutting")
        ?.objects.includes(outline.id),
    );
    assert.equal(
      after.layers.filter((layer) => layer.process === "cut").length,
      1,
    );
    const engraving = after.layers.find(
      (layer) => layer.process === "engrave-vector",
    );
    assert.equal(engraving?.name, "Gravieren");
    assert.deepEqual(engraving?.laser, STAMP_RUBBER.laser["engrave-vector"]);
    assert.equal(
      after.layers.find((layer) => layer.id === "cutting")?.kerf,
      STAMP_RUBBER.kerf,
    );
    assert.deepEqual(after.material, {
      id: STAMP_RUBBER.id,
      name: "Stempelgummi",
    });
    assert.equal(after.groups?.[made.group]?.name, "Stempel");
  });

  it("takes away the group that only its design was in", () => {
    const document = applyAll(drawing(), [
      { type: "add-group", group: { id: "logo", name: "Logo" } },
      { type: "add-group", group: { id: "both", name: "Both" } },
      { type: "update-object", id: "letter", patch: { group: "logo" } },
      { type: "update-object", id: "photo", patch: { group: "both" } },
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: path("foot", "M80 40 H86 V50 H80 Z", { group: "both" }),
      },
    ]).document;
    const made = stampEdit(
      document,
      ["letter", "foot"],
      DEFAULT_STAMP,
      kitGeometry,
    );
    const { groups } = applyAll(document, made?.operations ?? []).document;
    // The picture stays, and with it its group.
    assert.deepEqual(
      Object.values(groups ?? {}).map(({ name }) => name),
      ["Both", STAMP_NAMES.group],
    );
  });

  it("makes nothing where nothing has an area, and refuses wrong values", () => {
    const document = drawing();
    assert.equal(
      stampEdit(document, ["photo"], DEFAULT_STAMP, kitGeometry),
      null,
    );
    assert.throws(
      () =>
        stampEdit(
          document,
          ["letter"],
          { margin: 0, handle: true },
          kitGeometry,
        ),
      (error: unknown) =>
        error instanceof DocumentError &&
        /The stamp is wrong: its margin/.test(error.message),
    );
    // A design without a box, and a frame that nothing is left of, make none either.
    const dot: Geometry = { ...kitGeometry, outline: () => "" };
    assert.equal(stampEdit(document, ["letter"], DEFAULT_STAMP, dot), null);
    const nothing: Geometry = { ...kitGeometry, combine: () => null };
    assert.equal(stampEdit(document, ["letter"], DEFAULT_STAMP, nothing), null);
  });
});

describe("a stamp in the chat", () => {
  /** A workspace whose window makes the stamp as the page does, with CanvasKit, and a library as asked. */
  function workspace(library: "store" | "full" | "none" = "store") {
    const store = new MaterialStore(null);
    // A library that is full: it lists its materials and keeps no more.
    const full = {
      list: () => store.list(),
      save: () => {
        throw new DocumentError(
          "The library keeps at most 200 materials of the user's own.",
        );
      },
    } as unknown as Workspace["materials"];
    const history = new History(drawing());
    const space: Workspace = {
      history,
      client: "Test",
      changed: () => {},
      ...(library === "store" ? { materials: store } : {}),
      ...(library === "full" ? { materials: full } : {}),
      geometry: async (request, document) => {
        assert.equal(request.kind, "stamp");
        if (request.kind !== "stamp") {
          return null;
        }
        const made = stampEdit(
          document,
          request.ids,
          request.stamp,
          kitGeometry,
          STAMP_NAMES,
          request.material,
        );
        return made && { label: made.label, operations: made.operations };
      },
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never);
    };
    return { history, store, call };
  }

  it("makes one in one step of the agent, and the library gets the rubber", async () => {
    const { history, store, call } = workspace();
    const made = (await call("make_stamp", { ids: ["letter"] })) as {
      group: string;
      ids: string[];
      material: string;
      library: string;
    };
    assert.equal(made.material, "Stamp rubber");
    assert.equal(
      made.library,
      "Stamp rubber is a material of the library now.",
    );
    assert.equal(made.ids.length, 2);
    const after = history.document;
    assert.equal(after.groups?.[made.group]?.name, "Stamp");
    assert.equal(
      (after.objects[made.ids[1] as string] as Path).d,
      "M47 37 H58.2 L60 38.8 L61.8 37 H73 V53 H47 Z",
    );
    assert.equal(after.material?.id, STAMP_RUBBER.id);
    assert.equal(history.steps.at(-1)?.label, "Make a stamp of 1 object(s)");
    assert.ok(store.list().some((each) => each.id === STAMP_RUBBER.id));
    // A second stamp takes the rubber that the library has now, and adds none.
    history.undo();
    const again = (await call("make_stamp", {
      ids: ["letter"],
      margin: 5,
      handle: false,
    })) as { ids: string[]; library?: string };
    assert.equal(again.library, undefined);
    assert.equal(
      (history.document.objects[again.ids[1] as string] as Path).d,
      "M45 35 H75 V55 H45 Z",
    );
  });

  it("says when nothing is raised, and keeps the drawing's rubber where the library can't", async () => {
    await assert.rejects(
      async () => workspace().call("make_stamp", { ids: ["photo"] }),
      /None of these has anything that a stamp raises/,
    );
    const full = workspace("full");
    const made = (await full.call("make_stamp", { ids: ["letter"] })) as {
      library: string;
    };
    assert.match(
      made.library,
      /at most 200 materials.*keeps the values of Stamp rubber/,
    );
    const none = workspace("none");
    const plain = (await none.call("make_stamp", { ids: ["letter"] })) as {
      material: string;
      library?: string;
    };
    assert.equal(plain.material, "Stamp rubber");
    assert.equal(plain.library, undefined);
    assert.equal(none.history.document.material?.name, "Stamp rubber");
  });
});
