import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANSWER_CHARS,
  DETAIL_PAGE,
  LISTED_GROUPS,
  LISTED_LOOSE,
  LONGEST_DATA,
  objectBox,
  PAGE,
  pictureData,
  picturePpi,
  readable,
  SUMMARY_OBJECTS,
} from "../src/main/mcp/reading.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

/** A picture of 8 by 8 pixels. */
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mN4+vQVVsQwtCQAl3WtASNxmg0AAAAASUVORK5CYII=";

const style = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

function rect(id: string, x: number, extra: Partial<DrawObject> = {}) {
  return {
    id,
    kind: "rect",
    name: `Sample ${id}`,
    transform: [1, 0, 0, 1, x, 0],
    style,
    process: null,
    width: 10,
    height: 5,
    cornerRadius: 0,
    ...extra,
  } as DrawObject;
}

/**
 * A large drawing: 170 rectangles on the bottom layer, 120 of them in 60 groups of
 * two; a picture and a long path on a layer of their own above it.
 */
function large(): Document {
  const operations: Operation[] = [
    {
      type: "add-layer",
      layer: {
        id: "top",
        name: "Muster",
        visible: true,
        locked: false,
        process: "engrave-raster",
        objects: [],
      },
      index: 1,
    },
  ];
  for (let at = 0; at < 60; at += 1) {
    operations.push({
      type: "add-group",
      group: { id: `g${at}`, name: `Probe ${at}` },
    });
  }
  for (let at = 0; at < 170; at += 1) {
    operations.push({
      type: "add-object",
      layer: "layer-1",
      index: at,
      object: rect(
        `r${at}`,
        at,
        at < 120 ? { group: `g${Math.floor(at / 2)}` } : {},
      ),
    });
  }
  operations.push(
    {
      type: "add-object",
      layer: "top",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [1, 0, 0, 1, 5, 5],
        style,
        process: null,
        width: 20,
        height: 20,
        src: PNG,
        original: PNG,
      },
    },
    {
      type: "add-object",
      layer: "top",
      index: 1,
      object: {
        id: "long",
        kind: "path",
        name: "Long",
        transform: [1, 0, 0, 1, 0, 0],
        style,
        process: null,
        d: `M0 0${" L1 1 L2 0".repeat(LONGEST_DATA / 10)}`,
      },
    },
  );
  return applyAll(createDocument(), operations).document;
}

function workspace(document: Document) {
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

describe("the document as get_document reads it", () => {
  it("gives a small document whole, as always, with its pictures described rather than their pixels", () => {
    const { call } = workspace(
      applyAll(welcomeDocument(), [
        {
          type: "add-object",
          layer: "engrave",
          index: 0,
          object: large().objects.photo as DrawObject,
        },
      ]).document,
    );
    const short = call("get_document");
    assert.equal("summary" in short, false);
    assert.equal((short.layers as unknown[]).length, 2);
    // Every property of every object, a page at a time.
    const page = call("get_document", { detail: true }) as {
      total: number;
      objects: Record<string, unknown>[];
    };
    assert.equal(page.total, 5);
    const photo = page.objects.find((each) => each.id === "photo") as Record<
      string,
      unknown
    >;
    assert.equal(photo.layer, "engrave");
    const whole = call("get_document", { detail: true, summary: false }) as {
      objects: Record<string, Record<string, unknown>>;
    };
    assert.deepEqual(whole.objects.photo?.src, photo.src);
    assert.deepEqual(photo.src, {
      type: "image/png",
      bytes: 74,
      pixels: { width: 8, height: 8 },
      data: "left out: render_preview shows the picture",
    });
    assert.deepEqual(photo.original, photo.src);
    assert.equal(JSON.stringify(whole).includes("base64"), false);
    assert.equal(whole.objects.star?.kind, "path");
  });

  it("sums a large document up by its layers and groups, unless asked for all", () => {
    const { call } = workspace(large());
    const summed = call("get_document") as {
      objects: number;
      summary: string;
      layers: {
        name: string;
        objects: number;
        kinds: Record<string, number>;
        box: unknown;
        groups: number;
        loose: { id: string; box: unknown }[];
        moreLoose?: number;
      }[];
      groups: { id: string; objects: number; layers: string[]; box: unknown }[];
      moreGroups?: number;
      artboard: unknown;
    };
    assert.equal(summed.objects, 172);
    assert.match(summed.summary, /^The document has 172 objects/);
    assert.ok(summed.artboard);
    const [top, bottom] = summed.layers;
    assert.deepEqual(
      { ...top, loose: top?.loose.map((each) => each.id) },
      {
        id: "top",
        name: "Muster",
        process: "engrave-raster",
        visible: true,
        locked: false,
        objects: 2,
        kinds: { image: 1, path: 1 },
        box: { x: 0, y: 0, width: 25, height: 25 },
        groups: 0,
        loose: ["photo", "long"],
      },
    );
    assert.equal(bottom?.objects, 170);
    assert.deepEqual(bottom?.kinds, { rect: 170 });
    assert.deepEqual(bottom?.box, { x: 0, y: 0, width: 179, height: 5 });
    assert.equal(bottom?.groups, 60);
    assert.equal(bottom?.loose.length, LISTED_LOOSE);
    assert.deepEqual(bottom?.loose[0], {
      id: "r120",
      kind: "rect",
      name: "Sample r120",
      box: { x: 120, y: 0, width: 10, height: 5 },
    });
    assert.equal(bottom?.moreLoose, 50 - LISTED_LOOSE);
    assert.equal(summed.groups.length, LISTED_GROUPS);
    assert.equal(summed.moreGroups, 60 - LISTED_GROUPS);
    assert.deepEqual(summed.groups[1], {
      id: "g1",
      name: "Probe 1",
      objects: 2,
      kinds: { rect: 2 },
      layers: ["layer-1"],
      box: { x: 2, y: 0, width: 11, height: 5 },
    });
    // Asked, every object at once; a small document summed up.
    const all = call("get_document", { summary: false }) as {
      layers: { objects: unknown[] }[];
    };
    assert.equal(all.layers[1]?.objects.length, 170);
    const welcome = workspace(welcomeDocument()).call("get_document", {
      summary: true,
    }) as { objects: number; groups: unknown[] };
    assert.equal(welcome.objects, 4);
    assert.deepEqual(welcome.groups, []);
    assert.ok(SUMMARY_OBJECTS <= 172);
  });

  it("lists the objects of a layer, a group or of ids a page at a time", () => {
    const { call } = workspace(large());
    const page = call("get_document", { layer: "Layer 1" }) as {
      total: number;
      offset: number;
      limit: number;
      objects: Record<string, unknown>[];
      next?: number;
    };
    assert.deepEqual(
      {
        total: page.total,
        offset: page.offset,
        limit: page.limit,
        next: page.next,
        listed: page.objects.length,
      },
      { total: 170, offset: 0, limit: PAGE, next: PAGE, listed: PAGE },
    );
    assert.deepEqual(page.objects[0], {
      id: "r0",
      kind: "rect",
      name: "Sample r0",
      layer: "layer-1",
      group: "Probe 0",
      box: { x: 0, y: 0, width: 10, height: 5 },
    });
    const second = call("get_document", {
      layer: "layer-1",
      offset: 100,
      limit: 50,
    }) as { objects: { id: string }[]; next?: number };
    assert.equal(second.objects[0]?.id, "r100");
    assert.equal(second.next, 150);
    const grouped = call("get_document", { group: "Probe 3" }) as {
      objects: { id: string }[];
    };
    assert.deepEqual(
      grouped.objects.map((each) => each.id),
      ["r6", "r7"],
    );
    assert.equal(
      (call("get_document", { group: "g3" }) as { total: number }).total,
      2,
    );
    const named = call("get_document", { ids: ["Probe 4", "Photo"] }) as {
      objects: { id: string }[];
    };
    assert.deepEqual(
      named.objects.map((each) => each.id),
      ["photo", "r8", "r9"],
    );
    // With every property, fewer at once; the long path data left out.
    const detailed = call("get_document", { layer: "top", detail: true }) as {
      limit: number;
      objects: Record<string, unknown>[];
    };
    assert.equal(detailed.limit, DETAIL_PAGE);
    assert.equal(
      (detailed.objects[0]?.src as { pixels?: unknown } | undefined)?.pixels !==
        undefined,
      true,
    );
    assert.equal(detailed.objects[1]?.d, undefined);
    assert.match(
      String(detailed.objects[1]?.dLeftOut),
      /^\d+ characters of path data: get_document with its id and fields \["d"\] gives them$/,
    );
    assert.deepEqual(detailed.objects[1]?.box, {
      x: 0,
      y: 0,
      width: 2,
      height: 1,
    });
  });

  it("gives only the properties that the fields name, the path data whole", () => {
    const { call } = workspace(
      applyAll(large(), [{ type: "set-plates", plates: 2 }]).document,
    );
    const asked = call("get_document", {
      ids: ["long", "r0"],
      fields: ["d", "width", "layer", "group", "plate", "box"],
    }) as { objects: Record<string, unknown>[] };
    assert.equal(String(asked.objects[0]?.d).length > LONGEST_DATA, true);
    assert.deepEqual(Object.keys(asked.objects[0] ?? {}).sort(), [
      "box",
      "d",
      "id",
      "layer",
      "plate",
    ]);
    assert.deepEqual(asked.objects[1], {
      id: "r0",
      width: 10,
      layer: "layer-1",
      group: "Probe 0",
      plate: 1,
      box: { x: 0, y: 0, width: 10, height: 5 },
    });
    const plain = call("get_document", { ids: ["r0"] }) as {
      objects: Record<string, unknown>[];
    };
    assert.equal(plain.objects[0]?.plate, 1);
    const noBox = call("get_document", { ids: ["r0"], fields: ["name"] }) as {
      objects: Record<string, unknown>[];
    };
    assert.deepEqual(noBox.objects[0], { id: "r0", name: "Sample r0" });
  });

  it("says which layer or group it doesn't know", () => {
    const document = applyAll(large(), [
      {
        type: "add-layer",
        layer: {
          id: "again",
          name: "Muster",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 2,
      },
      { type: "add-group", group: { id: "twin", name: "Probe 1" } },
    ]).document;
    const { call } = workspace(document);
    const refused = (args: Record<string, unknown>, message: RegExp) =>
      assert.throws(
        () => call("get_document", args),
        (error: unknown) =>
          error instanceof DocumentError && message.test(error.message),
      );
    refused({ layer: "Nowhere" }, /has no layer Nowhere\. Its layers: /);
    refused({ layer: "Muster" }, /2 layers have the name Muster/);
    refused({ group: "Nowhere" }, /no group with the id or the name Nowhere/);
    refused({ group: "Probe 1" }, /2 groups have the name Probe 1/);
  });
});

describe("a long answer of get_document", () => {
  /** Paths of path data a little shorter than LONGEST_DATA each, which come whole. */
  function paths(count: number): Document {
    return applyAll(
      createDocument(),
      Array.from(
        { length: count },
        (_, at): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index: at,
          object: {
            id: `p${at}`,
            kind: "path",
            name: `Path ${at}`,
            transform: [1, 0, 0, 1, 0, 0],
            style,
            process: null,
            d: `M0 0${" L1 1 L2 0".repeat(LONGEST_DATA / 10 - 1)}`,
          } as DrawObject,
        }),
      ),
    ).document;
  }

  it("stops a page before it grows too long, and next goes on to the end", () => {
    const { call } = workspace(paths(12));
    const seen: string[] = [];
    let offset: number | undefined = 0;
    let pages = 0;
    while (offset !== undefined) {
      const page = call("get_document", { detail: true, offset }) as {
        objects: { id: string; d: string }[];
        next?: number;
        cut?: string;
      };
      assert.ok(JSON.stringify(page).length < ANSWER_CHARS + 1_000);
      assert.ok(page.objects.every((each) => each.d.startsWith("M0 0")));
      if (page.next !== undefined) {
        assert.match(String(page.cut), /^The page stops after \d+ objects/);
      }
      seen.push(...page.objects.map((each) => each.id));
      offset = page.next;
      pages += 1;
    }
    assert.equal(seen.length, 12);
    assert.ok(pages > 1);
    // One object longer than a page comes alone, as asked.
    const long = call("get_document", {
      ids: ["p0", "p1", "p2", "p3", "p4"],
      fields: ["d"],
    }) as { objects: unknown[]; next?: number };
    assert.ok(long.objects.length >= 1 && long.objects.length < 5);
    assert.equal(long.next, long.objects.length);
  });

  it("sums up a document of few objects whose list is long, unless asked for it whole", () => {
    const names = applyAll(
      createDocument(),
      Array.from(
        { length: 120 },
        (_, at): Operation => ({
          type: "add-object",
          layer: "layer-1",
          index: at,
          object: rect(`r${at}`, at, {
            name: `${"Ein langer Name ".repeat(8)}${at}`,
          }),
        }),
      ),
    ).document;
    const { call } = workspace(names);
    const summed = call("get_document") as { summary?: string };
    assert.match(String(summed.summary), /^The document has 120 objects/);
    const whole = call("get_document", { summary: false }) as {
      layers: { objects: unknown[] }[];
    };
    assert.equal(whole.layers[0]?.objects.length, 120);
  });
});

describe("a document of few parts as get_document reads it", () => {
  it("lists a document without groups, and sums up an empty group and a text not drawn", () => {
    const plain = workspace(createDocument());
    const { version, ...page } = plain.call("get_document", {
      layer: "layer-1",
    });
    assert.match(String(version), /^\w+\.\d+$/);
    assert.deepEqual(page, {
      total: 0,
      offset: 0,
      limit: PAGE,
      objects: [],
    });
    assert.throws(
      () => plain.call("get_document", { group: "Probe" }),
      /no group with the id or the name Probe/,
    );
    const { call } = workspace(
      applyAll(createDocument(), [
        { type: "add-group", group: { id: "empty", name: "Leer" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: {
            ...rect("t", 0),
            kind: "text",
            text: "Probe",
            fontFamily: "Inter",
            fontSize: 5,
          } as DrawObject,
        },
      ]).document,
    );
    const summed = call("get_document", { summary: true }) as {
      layers: { box: unknown }[];
      groups: { objects: number; box: unknown }[];
    };
    assert.equal(summed.layers[0]?.box, null);
    assert.deepEqual(summed.groups[0], {
      id: "empty",
      name: "Leer",
      objects: 0,
      kinds: {},
      layers: [],
      box: null,
    });
  });
});

describe("the parts that get_document reads", () => {
  it("says the pixels per inch of a picture, whether it keeps 500 and whether it is being brought there", () => {
    const picture = {
      id: "photo",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 0, 0],
      style,
      process: null,
      width: 25.4,
      height: 25.4,
      src: PNG,
    } as DrawObject & { kind: "image" };
    assert.deepEqual(picturePpi(picture), { now: 8, kept: false });
    assert.deepEqual(picturePpi({ ...picture, unscaled: PNG }), {
      now: 8,
      kept: true,
      making: true,
    });
    assert.deepEqual(
      picturePpi({ ...picture, width: 0.4064, height: 0.4064, unscaled: PNG }),
      { now: 500, kept: true },
    );
    assert.deepEqual(
      picturePpi({
        ...picture,
        src: "data:image/png;base64,AAAA",
        unscaled: PNG,
      }),
      { now: null, kept: true },
    );
    // get_document gives it with the picture, and where the fields name it.
    const kept = { ...picture, unscaled: PNG };
    assert.deepEqual(readable(kept).unscaled, readable(kept).src);
    assert.deepEqual(readable(kept, new Set(["ppi"])), {
      id: "photo",
      ppi: { now: 8, kept: true, making: true },
    });
    assert.deepEqual(readable(kept, new Set(["name"])), {
      id: "photo",
      name: "Photo",
    });
  });

  it("describes the data of a picture by what it is and its size", () => {
    assert.deepEqual(pictureData("garbage"), {
      type: "unknown",
      bytes: 5,
      data: "left out: render_preview shows the picture",
    });
    assert.deepEqual(pictureData("data:image/png;base64,AAA="), {
      type: "image/png",
      bytes: 2,
      data: "left out: render_preview shows the picture",
    });
    assert.equal(pictureData("data:image/png;base64,AA==").bytes, 1);
    // A JPEG whose size comes after a long block of its header.
    const app1 = new Uint8Array(4 + 65_533);
    app1.set([0xff, 0xe1, 0xff, 0xff]);
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      app1,
      Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x02, 0x58]),
      Buffer.alloc(16),
    ]);
    const described = pictureData(
      `data:image/jpeg;base64,${jpeg.toString("base64")}`,
    );
    assert.deepEqual(described.pixels, { width: 600, height: 300 });
    assert.equal(described.bytes, jpeg.length);
  });

  it("finds the box of each kind of object, and none of a text not drawn", () => {
    assert.deepEqual(
      objectBox({
        ...rect("e", 0),
        kind: "ellipse",
        radiusX: 4,
        radiusY: 2,
        transform: [1, 0, 0, 1, 10, 10],
      } as DrawObject),
      { x: 6, y: 8, width: 8, height: 4 },
    );
    const text = {
      ...rect("t", 0),
      kind: "text",
      text: "Probe",
      fontFamily: "Inter",
      fontSize: 5,
    } as DrawObject;
    assert.equal(objectBox(text), null);
    assert.equal(objectBox(text), null);
    // Kept for the same object, and a copy each time.
    const ellipse = {
      ...rect("k", 0),
      kind: "ellipse",
      radiusX: 1,
      radiusY: 1,
    } as DrawObject;
    const box = objectBox(ellipse) as { x: number };
    box.x = 99;
    assert.equal(objectBox(ellipse)?.x, -1);
    assert.deepEqual(objectBox(large().objects.photo as DrawObject), {
      x: 5,
      y: 5,
      width: 20,
      height: 20,
    });
    assert.deepEqual(readable(rect("r", 0), new Set(["width"])), {
      id: "r",
      width: 10,
    });
  });
});
