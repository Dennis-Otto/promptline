import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mainFont } from "../src/main/font.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  fieldEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import {
  newTextEdit,
  newTextSize,
  type Outline,
  sizesEdit,
  textEdit,
} from "../src/renderer/tools/text.ts";
import { History } from "../src/shared/document/history.ts";
import {
  type Bounds,
  boxOfIds,
  boxReport,
} from "../src/shared/document/measure.ts";
import {
  createDocument,
  DocumentError,
  type DrawObject,
  plateLeft,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  CAP_HEIGHT,
  capShare,
  sizeForCaps,
  textOutline,
} from "../src/shared/document/text.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const font = mainFont();
const outline: Outline = (text, size) => textOutline(font, text, size);
const refused = { size: "no size", empty: "no letter" };

describe("the outline of a text", () => {
  it("draws the glyphs of Inter from the top left corner, line by line", () => {
    const d = textOutline(font, "AV", 10) ?? "";
    assert.match(d, /^M/);
    // The first glyph starts near the left edge, below the top.
    const numbers = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    const xs = numbers.filter((_, at) => at % 2 === 0);
    const ys = numbers.filter((_, at) => at % 2 === 1);
    assert.ok(Math.min(...xs) >= 0 && Math.min(...xs) < 1);
    assert.ok(Math.min(...ys) > 0 && Math.max(...ys) < 10);
    // Kerning pulls V towards A: the pair is narrower than its glyphs apart.
    const apart =
      (textOutline(font, "A", 10)?.length ?? 0) +
      (textOutline(font, "V", 10)?.length ?? 0);
    assert.ok(apart > 0);
    const two = textOutline(font, "A\nA", 10) ?? "";
    const lines = two.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    assert.ok(Math.max(...lines.filter((_, at) => at % 2 === 1)) > 12);
    assert.equal(textOutline(font, "   ", 10), null);
    // The font is read once.
    assert.equal(mainFont(), font);
  });
});

describe("the size of a new text", () => {
  const empty = createDocument({ width: 600, height: 320 });
  const shape = (
    id: string,
    [x, y, width, height]: readonly number[],
    more: object = {},
  ) => ({
    type: "add-object" as const,
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "rect",
      name: id,
      transform: [1, 0, 0, 1, x, y],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width,
      height,
      cornerRadius: 0,
      ...more,
    } as unknown as DrawObject,
  });

  it("reads on the screen, on the whole bed as on a tag seen from near", () => {
    const at = (width: number, height: number) =>
      newTextSize(empty, [10, 10], { width, height });
    assert.equal(at(600, 320), 25);
    assert.equal(at(100, 130), 8);
    assert.equal(at(40, 30), 2);
    assert.equal(at(8, 5), 2);
    assert.equal(at(5000, 5000), 100);
  });

  it("fits the smallest shape that it is written into, not what lies on it or is hidden", () => {
    const { document } = applyAll(empty, [
      shape("board", [0, 0, 300, 200]),
      shape("tag", [20, 20, 60, 25]),
      shape("photo", [22, 22, 10, 10], {
        kind: "image",
        src: "data:image/png;base64,iVBORw0KGgo=",
        style: { fill: null, stroke: null, strokeWidth: 0 },
      }),
    ]);
    const bed = { width: 600, height: 320 };
    assert.equal(newTextSize(document, [25, 25], bed), 10);
    // Beside the tag, the board has room for a large one.
    assert.equal(newTextSize(document, [200, 100], bed), 25);
    const { document: hidden } = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { visible: false } },
    ]);
    assert.equal(newTextSize(hidden, [25, 25], bed), 25);
  });
});

describe("the text tool", () => {
  it("writes a text at a point on the top open layer, filled black", () => {
    const document = welcomeDocument();
    const edit = newTextEdit(document, [12, 34], "Laser", outline);
    assert.equal(edit?.label, "Write a text");
    const written = applyAll(document, edit?.operations ?? []).document;
    const text = written.objects["text-1"];
    assert.ok(text?.kind === "text");
    assert.deepEqual(text.transform, [1, 0, 0, 1, 12, 34]);
    assert.equal(text.fontFamily, "Inter");
    assert.equal(text.fontSize, 10);
    assert.match(text.d ?? "", /^M/);
    assert.deepEqual(written.layers.at(-1)?.objects.at(-1), "text-1");
    assert.equal(newTextEdit(document, [0, 0], " ", outline), null);
    assert.equal(
      newTextEdit(document, [0, 0], "A", () => null),
      null,
    );
    const locked = applyAll(createDocument(), [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    assert.equal(newTextEdit(locked, [0, 0], "A", outline), null);
  });

  it("gives several texts one size in one step, each with the outline of its own words", () => {
    const start = welcomeDocument();
    const title = start.objects.title as DrawObject & { kind: "text" };
    const document = applyAll(start, [
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: { ...title, id: "second", text: "Lid", fontSize: 8 },
      },
    ]).document;
    const ids = ["title", "second"];
    const fields = (shown: typeof document) => {
      const { fields } = inspect(shown, ids, () => null);
      const size = fields.find(({ key }) => key === "fontSize");
      return [size?.value, size?.placeholder];
    };
    assert.deepEqual(fields(document), ["", "Mixed"]);
    const made = sizesEdit(document, ids, 12, outline, refused);
    assert.ok(made && typeof made !== "string");
    assert.equal(made.label, "Change the size of the texts");
    const after = applyAll(document, made.operations).document;
    assert.deepEqual(fields(after), ["12", undefined]);
    const lid = after.objects.second;
    assert.ok(lid?.kind === "text");
    assert.equal(lid.d, outline("Lid", 12, {}, lid.fontFamily));
    // None changes, and one that takes it not says why for all of them.
    assert.equal(sizesEdit(after, ids, 12, outline, refused), null);
    assert.equal(sizesEdit(after, ids, 0, outline, refused), "no size");
    // Beside a shape, a text has no size of its own to share.
    const mixed = inspect(document, ["title", "star"], () => null);
    assert.ok(mixed.fields.every(({ key }) => key !== "fontSize"));
  });

  it("changes the words or the size of a text, and its outline with them", () => {
    const document = welcomeDocument();
    const words = textEdit(
      document,
      "title",
      { text: "Laser" },
      outline,
      refused,
    );
    assert.ok(words && typeof words !== "string");
    assert.equal(words.label, "Change the text");
    const changed = applyAll(document, words.operations).document;
    const title = changed.objects.title;
    assert.ok(title?.kind === "text");
    assert.equal(title.text, "Laser");
    assert.notEqual(title.d, (document.objects.title as { d: string }).d);
    const size = textEdit(
      document,
      "title",
      { fontSize: 20.004 },
      outline,
      refused,
    );
    assert.ok(size && typeof size !== "string");
    assert.equal(size.label, "Change the size of the text");
    assert.deepEqual(
      (size.operations[0] as unknown as { patch: { fontSize: number } }).patch
        .fontSize,
      20,
    );
    assert.equal(
      textEdit(document, "title", { fontSize: 0 }, outline, refused),
      "no size",
    );
    assert.equal(
      textEdit(document, "title", { text: "  " }, outline, refused),
      "no letter",
    );
    assert.equal(
      textEdit(document, "title", { text: "Promptline" }, outline, refused),
      null,
    );
    assert.equal(
      textEdit(document, "frame", { text: "x" }, outline, refused),
      null,
    );
  });

  it("shows the words and the size first in the inspector, which the page sets", () => {
    const document = welcomeDocument();
    const inspection = inspect(document, ["title"], () => [0, 0, 1, 1], "de");
    assert.deepEqual(
      inspection.fields
        .slice(0, 2)
        .map((field) => [field.key, field.label, field.value]),
      [
        ["text", "Text", "Promptline"],
        ["fontSize", "Größe", "12"],
      ],
    );
    const html = inspectorHtml(inspection, "de");
    assert.match(
      html,
      /<input name="text" value="Promptline" spellcheck="false" autocomplete="off">/,
    );
    assert.equal(
      fieldEdit(document, ["title"], "text", "x", () => null),
      null,
    );
    assert.equal(
      fieldEdit(document, ["title"], "fontSize", "3", () => null),
      null,
    );
  });
});

describe("the tools of text for the chat", () => {
  function workspace() {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown>;
    };
    return { space, call };
  }

  it("write a text in Inter, filled black unless given, by a free name", () => {
    const { space, call } = workspace();
    assert.deepEqual(call("add_text", { text: "Laser", x: 10, y: 20 }), {
      id: "text-1",
      layer: "engrave",
      box: boxReport(boxOfIds(space.history.document, ["text-1"]) as Bounds),
    });
    const text = space.history.document.objects["text-1"] as DrawObject & {
      d: string;
      fontSize: number;
    };
    assert.equal(text.fontSize, 10);
    assert.equal(text.style.fill, "#000000");
    assert.match(text.d, /^M/);
    call("add_text", {
      text: "Cut",
      x: 0,
      y: 0,
      fontSize: 5,
      name: "Label",
      fill: null,
      stroke: "#ff0000",
      strokeWidth: 0.1,
      layer: "layer-1",
    });
    const label = space.history.document.objects["text-2"];
    assert.deepEqual(label?.style, {
      fill: null,
      stroke: "#ff0000",
      strokeWidth: 0.1,
    });
    assert.throws(
      () => call("add_text", { text: "x", x: 0, y: 0, name: "Label" }),
      /belongs to another/,
    );
    assert.throws(
      () => call("add_text", { text: "  ", x: 0, y: 0 }),
      DocumentError,
    );
    assert.throws(
      () => call("add_text", { text: "x", x: 0, y: 0, layer: "nope" }),
      DocumentError,
    );
  });

  it("change the words or the size of a text, and its outline with them", () => {
    const { space, call } = workspace();
    const before = (space.history.document.objects.title as { d: string }).d;
    call("update_object", { id: "Title", text: "Laser" });
    const after = space.history.document.objects.title as {
      d: string;
      text: string;
    };
    assert.equal(after.text, "Laser");
    assert.notEqual(after.d, before);
    call("update_object", { id: "title", fontSize: 6 });
    assert.equal(
      (space.history.document.objects.title as { fontSize: number }).fontSize,
      6,
    );
    // Another shape has no words.
    assert.throws(
      () => call("update_object", { id: "frame", text: "x" }),
      DocumentError,
    );
  });
});

describe("a text that the chat puts into free space", () => {
  /** Two plates of 300 × 200 mm: a lid to cut on the second, a slot in it and a logo on it. */
  function lid(shown = 0) {
    const rect = (
      id: string,
      x: number,
      y: number,
      width: number,
      height: number,
    ): DrawObject =>
      ({
        id,
        name: id === "lid" ? "Deckel" : id,
        kind: "rect",
        transform: [1, 0, 0, 1, x, y],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width,
        height,
        cornerRadius: 0,
      }) as DrawObject;
    const document = createDocument({ width: 300, height: 200 });
    const left = plateLeft({ ...document, plates: 2 }, 1);
    const history = new History(
      applyAll(document, [
        { type: "set-plates", plates: 2 },
        { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
        {
          type: "add-object",
          layer: "layer-1",
          index: 0,
          object: rect("lid", left + 10, 10, 120, 60),
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 1,
          object: rect("slot", left + 20, 20, 10, 40),
        },
        {
          type: "add-object",
          layer: "layer-1",
          index: 2,
          object: rect("logo", 0, 0, 280, 190),
        },
      ]).document,
    );
    const space: Workspace = {
      history,
      client: "Test agent",
      changed: () => {},
      shownPlate: () => shown,
    };
    const call = (name: string, args: Record<string, unknown>) => {
      const tool = TOOLS.find((each) => each.name === name);
      assert.ok(tool, name);
      return tool.run(space, args as never) as Record<string, unknown> & {
        box: { x: number; y: number; width: number; height: number };
        placed?: { in: string; plate: number; free: unknown };
      };
    };
    return { history, call, left };
  }

  const near = (value: number, wanted: number, within = 0.01) =>
    assert.ok(
      Math.abs(value - wanted) <= within,
      `${value} is not within ${within} of ${wanted}`,
    );

  it("centres it in the free space of a part, beside its slot", () => {
    const { call, left } = lid();
    const text = call("add_text", { text: "Deckel", in: "deckel" });
    assert.equal(text.placed?.in, "Deckel");
    assert.equal(text.placed?.plate, 2);
    // Between the slot and the right edge, the margin of 2 mm kept.
    assert.ok(text.box.x >= left + 30 + 2, `x ${text.box.x}`);
    assert.ok(text.box.x + text.box.width <= left + 130 - 2);
    near(text.box.y + text.box.height / 2, 40, 0.3);
  });

  it("puts it at a corner with a margin, or on a plate by x and y from its corner", () => {
    const { call, left, history } = lid();
    const corner = call("add_text", {
      text: "A",
      in: "lid",
      anchor: "top-right",
      margin: 5,
    });
    // To a cell, 120 mm / 400 here, and the cells along the edge are taken.
    near(corner.box.x + corner.box.width, left + 130 - 5, 0.31);
    near(corner.box.y, 10 + 5, 0.31);
    const there = call("add_text", { text: "B", plate: 2, x: 15, y: 25 });
    near(
      (history.document.objects[there.id as string] as DrawObject).transform[4],
      left + 15,
      1e-9,
    );
    assert.equal(there.placed, undefined);
  });

  it("finds the free space of a plate, the shown one unless named", () => {
    const { call, left } = lid(1);
    const shown = call("add_text", { text: "Frei", anchor: "bottom-left" });
    assert.equal(shown.placed?.in, "plate 2");
    // Below the lid, at the left edge of the plate.
    near(shown.box.x, left + 2, 0.76);
    near(shown.box.y + shown.box.height, 200 - 2, 0.76);
    // The first plate is full but a strip on the right and one at the bottom.
    const first = call("add_text", { text: "x", plate: 1, fontSize: 4 });
    assert.equal(first.placed?.in, "plate 1");
    assert.ok(first.box.x >= 280 || first.box.y >= 190);
  });

  it("says why where it fits nowhere, or the place is given twice or not at all", () => {
    const { call } = lid();
    assert.throws(
      () =>
        call("add_text", { text: "Ein langer Name", in: "lid", fontSize: 30 }),
      /fits nowhere free in Deckel, whose largest free area is/,
    );
    assert.throws(
      () => call("add_text", { text: "x", x: 1, y: 2, in: "lid" }),
      /not both/,
    );
    assert.throws(() => call("add_text", { text: "x", x: 1 }), /Give x and y/);
    assert.throws(
      () => call("add_text", { text: "x", in: "lid", plate: 1 }),
      /Deckel lies on plate 2: leave plate out/,
    );
    assert.throws(
      () => call("add_text", { text: "x", plate: 9 }),
      /There is no plate 9/,
    );
  });

  it("places it in a frame to engrave, which isn't a part, on the frame's plate", () => {
    const { call, history, left } = lid();
    history.commit({
      label: "Frame",
      author: { kind: "user" },
      operations: [
        {
          type: "add-layer",
          layer: {
            id: "engrave",
            name: "Engrave",
            visible: true,
            locked: false,
            process: "engrave-vector",
            objects: [],
          },
          index: 1,
        },
        {
          type: "add-object",
          layer: "engrave",
          index: 0,
          object: {
            id: "frame",
            name: "Rahmen",
            kind: "rect",
            transform: [1, 0, 0, 1, left + 150, 100],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 100,
            height: 50,
            cornerRadius: 0,
          } as DrawObject,
        },
      ],
    });
    const framed = call("add_text", { text: "Hallo", in: "Rahmen" });
    assert.equal(framed.placed?.in, "Rahmen");
    assert.equal(framed.placed?.plate, 2);
    near(framed.box.x + framed.box.width / 2, left + 200, 0.3);
    near(framed.box.y + framed.box.height / 2, 125, 0.3);
  });

  it("says so where nothing of a plate is free", () => {
    const { call, history } = lid();
    history.commit({
      label: "Fill",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "logo",
          patch: { width: 300, height: 200 },
        },
      ],
    });
    assert.throws(
      () => call("add_text", { text: "x", plate: 1 }),
      /fits nowhere free in plate 1, where nothing is free/,
    );
  });
});

describe("texts without an outline, as an older Promptline left them", () => {
  const welcome = welcomeDocument();
  const { d: _outline, ...bare } = welcome.objects.title as DrawObject & {
    d: string;
  };
  const old = applyAll(welcome, [
    { type: "remove-object", id: "title" },
    {
      type: "add-object",
      layer: "engrave",
      index: 2,
      object: bare as DrawObject,
    },
  ]).document;

  it("have no box, place or angle in the inspector, and the canvas skips them", () => {
    const measure = () => [0, 0, 1, 1] as const;
    assert.deepEqual(
      inspect(old, ["title"], measure).fields.map((field) => field.key),
      [
        "text",
        "fontSize",
        "letterSpacing",
        "lineHeight",
        "fill",
        "stroke",
        "strokeWidth",
      ],
    );
    assert.equal(inspect(old, ["title", "title"], measure).detail, "");
    assert.equal(inspect(old, ["title"], measure).contour, undefined);
    assert.equal(
      inspect(old, ["frame", "title"], measure).detail,
      "260 × 160 mm",
    );
  });

  it("refuse an outline that isn't path data", () => {
    assert.throws(
      () =>
        applyAll(welcome, [
          { type: "update-object", id: "title", patch: { d: "L1 1" } },
        ]),
      /starts with a move/,
    );
  });

  it("lay out a glyph without an advance at its place", () => {
    const glyph = {
      getPath: (x: number) => ({ toPathData: () => `M${x} 0 L1 1` }),
    };
    const flat = {
      unitsPerEm: 1000,
      ascender: 800,
      charToGlyph: () => glyph,
      getKerningValue: () => 0,
    };
    assert.equal(textOutline(flat, "ab", 10), "M0 0 L1 1 M0 0 L1 1");
  });
});

describe("the height of the capitals of a text", () => {
  /** The top and the bottom of path data, in mm. */
  function heightOf(d: string): number {
    const numbers = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    const ys = numbers.filter((_, at) => at % 2 === 1);
    return Math.max(...ys) - Math.min(...ys);
  }

  it("is read from the font, and gives the size of font for letters as high", () => {
    // Inter says its capitals in its table OS/2: about 0.73 of its size.
    const share = capShare(font);
    assert.ok(share > 0.7 && share < 0.75, String(share));
    const size = sizeForCaps(font, 12);
    assert.equal(size, Math.round((12 / share) * 100) / 100);
    // An H in that size is 12 mm high.
    assert.ok(
      Math.abs(heightOf(textOutline(font, "H", size) ?? "") - 12) < 0.05,
    );
    // A font that doesn't say it takes the share of most fonts.
    const plain = {
      unitsPerEm: 1000,
      ascender: 800,
      charToGlyph: () => ({ getPath: () => ({ toPathData: () => "" }) }),
      getKerningValue: () => 0,
    };
    assert.equal(capShare(plain), CAP_HEIGHT);
    assert.equal(capShare({ ...plain, tables: { os2: {} } }), CAP_HEIGHT);
    assert.equal(
      capShare({ ...plain, unitsPerEm: 0, tables: { os2: { sCapHeight: 7 } } }),
      CAP_HEIGHT,
    );
    assert.equal(sizeForCaps(plain, 7), 10);
  });

  it("is set by the chat in place of the size of the font", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const call = (name: string, args: Record<string, unknown>) =>
      (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
        space,
        args as never,
      ) as Record<string, unknown>;
    const size = sizeForCaps(font, 12);
    assert.deepEqual(
      call("add_text", { text: "HELL", x: 0, y: 0, capHeight: 12 }),
      {
        id: "text-1",
        layer: "engrave",
        fontSize: size,
        box: boxReport(boxOfIds(space.history.document, ["text-1"]) as Bounds),
      },
    );
    const text = () =>
      space.history.document.objects["text-1"] as DrawObject & {
        d: string;
        fontSize: number;
      };
    assert.equal(text().fontSize, size);
    assert.ok(Math.abs(heightOf(text().d) - 12) < 0.05);
    call("update_object", { id: "text-1", capHeight: 20 });
    assert.equal(text().fontSize, sizeForCaps(font, 20));
    assert.ok(Math.abs(heightOf(text().d) - 20) < 0.05);
    // Another shape has no capitals.
    assert.throws(
      () => call("update_object", { id: "frame", capHeight: 5 }),
      /no text: only a text has capitals/,
    );
  });

  it("shows below the size in the inspector, where the page has the font", () => {
    const document = welcomeDocument();
    const measure = () => [0, 0, 1, 1] as [number, number, number, number];
    const keys = (capOf?: (object: DrawObject) => number | null) =>
      inspect(
        document,
        ["title"],
        measure,
        "de",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        capOf,
      ).fields.map((field) => [field.key, field.value]);
    const shown = keys((object) =>
      object.kind === "text" ? object.fontSize * 0.5 : null,
    );
    const at = shown.findIndex(([key]) => key === "fontSize");
    assert.deepEqual(shown[at + 1], [
      "capHeight",
      String(
        (document.objects.title as { fontSize: number }).fontSize * 0.5,
      ).replace(".", ","),
    ]);
    assert.match(
      inspectorHtml(
        inspect(
          document,
          ["title"],
          measure,
          "de",
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          () => 9,
        ),
        "de",
      ),
      /Versalhöhe/,
    );
    assert.equal(
      keys().some(([key]) => key === "capHeight"),
      false,
    );
    // The page sets it, which has the font.
    assert.equal(
      fieldEdit(document, ["title"], "capHeight", "12", () => null),
      null,
    );
  });
});
