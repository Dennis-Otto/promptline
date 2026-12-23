import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  foldingSheetHtml,
  foldingTextNamesOf,
  readFoldingText,
} from "../src/renderer/folding-sheet.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import {
  FOLDING_DEFAULTS,
  foldingEdit,
  foldingFront,
} from "../src/shared/document/folding.ts";
import {
  FOLDING_TEXT_DEFAULTS,
  FOLDING_TEXT_NAMES,
  foldingTextEdit,
  foldingWithTextEdit,
} from "../src/shared/document/folding-text.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Layer,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { vinylEdit } from "../src/shared/document/vinyl.ts";
import { germanRefusal } from "./refused.ts";

const C1 = { width: 304.8, height: 304.8, machine: "c1" } as const;

/** A workspace of the chat on a document, which can offer a guide where asked. */
function space(
  document: Document,
  guides?: { html: string; name: string }[],
): Workspace {
  return {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    ...(guides
      ? {
          offerGuide: async (html: string, name: string) => {
            guides.push({ html, name });
            return `C:/Guides/${name}`;
          },
        }
      : {}),
  } as Workspace;
}

/** Runs a tool of the chat. */
async function call(
  workspace: Workspace,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const tool = TOOLS.find((each) => each.name === name);
  assert.ok(tool, name);
  return (await tool.run(workspace, args as never)) as Record<string, unknown>;
}

describe("words on a card and an envelope", () => {
  it("go on the front panel, by foil or pen, on a layer of their own", () => {
    const card = FOLDING_DEFAULTS.card;
    const made = foldingWithTextEdit(
      createDocument(C1),
      card,
      { x: 10, y: 10 },
      { ...FOLDING_TEXT_DEFAULTS.card, text: "Anna" },
    );
    const after = applyAll(createDocument(C1), made.operations).document;
    const words = after.objects[made.text as string] as DrawObject & {
      fontFamily: string;
    };
    assert.equal(words.fontFamily, "Hershey Script");
    assert.equal(words.name, "Card 1: Anna");
    assert.equal(words.group, made.group);
    const layer = after.layers.find((each) =>
      each.objects.includes(words.id),
    ) as Layer;
    assert.deepEqual(layer.c1, { tool: "foil-line", foil: "gold" });
    assert.equal(layer.name, "Foil gold");
    // The folds are embossed on their own layer, not with the foil.
    const folds = after.layers.find(
      (each) => each.process === "score" && each.id !== layer.id,
    );
    assert.ok(folds);
    // Within the front panel.
    const front = foldingFront(card) as NonNullable<
      ReturnType<typeof foldingFront>
    >;
    assert.ok(words.transform[4] > 10 + front.x);
    // A second card's words in gold join the same layer; a pen gets its own.
    const second = foldingWithTextEdit(
      after,
      card,
      { x: 10, y: 200 },
      { ...FOLDING_TEXT_DEFAULTS.card, text: "Ben" },
    );
    const both = applyAll(after, second.operations).document;
    assert.equal(both.layers.length, after.layers.length);
    const envelope = foldingWithTextEdit(
      both,
      FOLDING_DEFAULTS.envelope,
      { x: 0, y: 0, name: "Letter" },
      {
        ...FOLDING_TEXT_DEFAULTS.envelope,
        text: "Anna Muster\nGartenweg 1\n12345 Ort",
      },
      undefined,
      { foil: (foil) => `Folie ${foil}`, pen: (pen) => `Stift ${pen}` },
    );
    const all = applyAll(both, envelope.operations).document;
    assert.equal(all.layers.at(-1)?.name, "Stift black");
    assert.equal(
      (all.objects[envelope.text as string] as DrawObject).name,
      "Letter: Anna Muster",
    );
    // Embossed words without foil, and nothing to write.
    assert.deepEqual(
      foldingWithTextEdit(createDocument(), card, { x: 0, y: 0 }, null)
        .operations.length > 0,
      true,
    );
    const embossed = foldingWithTextEdit(
      createDocument(),
      card,
      { x: 0, y: 0 },
      { ...FOLDING_TEXT_DEFAULTS.card, tool: "emboss-line", text: "Hi" },
    );
    assert.ok(embossed.text);
    assert.equal(FOLDING_TEXT_NAMES.pen("red"), "Pen red");
  });

  it("shrink to fit the panel, and are refused on a box, in an outline font and without letters", () => {
    const card = FOLDING_DEFAULTS.card;
    const document = applyAll(
      createDocument(C1),
      foldingEdit(createDocument(C1), card, { x: 0, y: 0 }).operations,
    ).document;
    const group = Object.keys(document.groups ?? {})[0] as string;
    const place = { x: 0, y: 0, group, name: "Words" };
    const long = foldingTextEdit(document, card, place, {
      ...FOLDING_TEXT_DEFAULTS.card,
      text: "A very long name that runs off the card",
      capHeight: 30,
    });
    const after = applyAll(document, long.operations).document;
    assert.ok(
      (after.objects[long.id] as { fontSize: number }).fontSize < 30 * 1.5,
    );
    assert.throws(
      () =>
        foldingTextEdit(document, FOLDING_DEFAULTS.box, place, {
          ...FOLDING_TEXT_DEFAULTS.card,
          text: "Anna",
        }),
      /not on a box/,
    );
    assert.throws(
      () =>
        foldingTextEdit(document, card, place, {
          ...FOLDING_TEXT_DEFAULTS.card,
          font: "Inter",
          text: "Anna",
        }),
      /font of outlines/,
    );
    assert.throws(
      () =>
        foldingTextEdit(document, card, place, {
          ...FOLDING_TEXT_DEFAULTS.card,
          text: "   ",
        }),
      /no letter/,
    );
    assert.equal(
      germanRefusal(() =>
        foldingTextEdit(document, card, place, {
          ...FOLDING_TEXT_DEFAULTS.card,
          text: "   ",
        }),
      ),
      "Der Text braucht ein Zeichen, das sich zeichnen lässt.",
    );
  });

  it("are asked in the sheet of a card and an envelope, not of a box", () => {
    assert.match(foldingSheetHtml("card", "de"), /name="text"/);
    assert.match(foldingSheetHtml("card", "en"), /name="foil"/);
    assert.match(foldingSheetHtml("envelope", "en"), /<textarea name="text"/);
    assert.match(foldingSheetHtml("envelope", "en"), /name="pen"/);
    assert.doesNotMatch(foldingSheetHtml("box", "en"), /name="text"/);
    assert.equal(readFoldingText("card", { text: "  " }), null);
    assert.equal(readFoldingText("box", { text: "Anna" }), null);
    assert.deepEqual(
      readFoldingText("card", {
        text: " Anna ",
        font: "EMS Allure",
        foil: "silver",
      }),
      {
        ...FOLDING_TEXT_DEFAULTS.card,
        text: "Anna",
        font: "EMS Allure",
        foil: "silver",
      },
    );
    assert.deepEqual(
      readFoldingText("envelope", { text: "A\nB", font: "Inter", pen: "x" }),
      { ...FOLDING_TEXT_DEFAULTS.envelope, text: "A\nB" },
    );
    const names = foldingTextNamesOf("de");
    assert.match(names.foil("gold"), /Gold|gold/);
    assert.match(names.pen("red"), /Rot|rot|red/);
  });
});

describe("the tools of the C1 from the chat", () => {
  it("writes a name in foil on a card and an address in ink on an envelope", async () => {
    const workspace = space(createDocument(C1));
    const card = await call(workspace, "add_folding", {
      kind: "card",
      text: "Anna",
      foil: "rose-gold",
    });
    assert.deepEqual(Object.keys(card), ["group", "outline", "folds", "text"]);
    const envelope = await call(workspace, "add_folding", {
      kind: "envelope",
      text: "Anna Muster\nGartenweg 1",
      pen: "blue",
      capHeight: 5,
      x: 120,
      y: 10,
    });
    const document = workspace.history.document;
    const words = document.objects[envelope.text as string] as DrawObject;
    assert.equal(words.kind, "text");
    assert.equal(document.layers.at(-1)?.c1?.pen, "blue");
    await assert.rejects(
      call(workspace, "add_folding", { kind: "box", text: "Anna" }),
      /not on a box/,
    );
    await assert.rejects(
      call(workspace, "add_folding", {
        kind: "card",
        text: "Anna",
        font: "Inter",
      }),
    );
    const plain = await call(workspace, "add_folding", { kind: "card" });
    assert.equal("text" in plain, false);
  });

  it("makes a layer of a material ironed on, with the note of how it irons", async () => {
    const document = applyAll(createDocument(C1), [
      {
        type: "add-layer",
        layer: {
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
    ]).document;
    const workspace = space(document);
    const made = await call(workspace, "update_layer", {
      id: "cut",
      ironOn: "vinyl",
    });
    assert.match(made.note as string, /glue side/);
    assert.equal(workspace.history.document.layers[1]?.ironOn, "vinyl");
    const none = await call(workspace, "update_layer", {
      id: "cut",
      ironOn: null,
    });
    assert.equal("note" in none, false);
    assert.equal(workspace.history.document.layers[1]?.ironOn, undefined);
    await assert.rejects(
      call(workspace, "update_layer", {
        id: "cut",
        process: "score",
        ironOn: "vinyl",
      }),
      /Only a layer that cuts/,
    );
    await assert.rejects(
      call(workspace, "update_layer", { id: "nowhere", ironOn: "vinyl" }),
    );
  });

  it("makes iron-on templates with their guide, and without", async () => {
    const drawn = applyAll(createDocument(C1), [
      {
        type: "add-layer",
        layer: {
          id: "design",
          name: "Design",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "design",
        index: 0,
        object: {
          id: "star",
          kind: "path",
          name: "Star",
          transform: [1, 0, 0, 1, 60, 60],
          style: { fill: "#e03131", stroke: null, strokeWidth: 0 },
          process: null,
          d: "M 25 0 L 31 18 L 50 18 L 35 29 L 41 47 L 25 36 L 9 47 L 15 29 L 0 18 L 19 18 Z",
        },
      },
      {
        type: "add-object",
        layer: "design",
        index: 1,
        object: {
          id: "dot",
          kind: "ellipse",
          name: "Dot",
          transform: [1, 0, 0, 1, 85, 85],
          style: { fill: "#1971c2", stroke: null, strokeWidth: 0 },
          process: null,
          radiusX: 6,
          radiusY: 6,
        },
      },
    ]).document;
    const document = applyAll(
      drawn,
      vinylEdit(drawn, ["star", "dot"], {
        align: "none",
        weeding: "none",
        margin: 3,
        iron: true,
      }).operations,
    ).document;
    const guides: { html: string; name: string }[] = [];
    const workspace = space(document, guides);
    const made = await call(workspace, "add_iron_on_template", {
      garment: "tshirt-kids",
      language: "de",
    });
    assert.equal(made.machine, "c1");
    assert.deepEqual(
      (made.templates as { plate: number; color: string }[]).map((each) => [
        each.plate,
        each.color,
      ]),
      [
        [3, "Rot"],
        [4, "Blau"],
      ],
    );
    assert.equal(made.guide, `C:/Guides/${guides[0]?.name}`);
    assert.match(guides[0]?.html as string, /Kinder/);
    assert.equal((made.notes as string[]).length, 1);
    const plywood = await call(space(document), "add_iron_on_template", {
      garment: "tote",
      material: "plywood",
      guide: false,
    });
    assert.equal(plywood.machine, "x1");
    assert.equal("guide" in plywood, false);
    await assert.rejects(
      call(space(createDocument(C1)), "add_iron_on_template", {}),
      /No layer cuts/,
    );
    await assert.rejects(
      call(space(document), "add_iron_on_template", { size: "XXL" }),
      /comes in the sizes/,
    );
  });
});

describe("the steps of the C1 in German", () => {
  it("are named in the window's language", () => {
    const cases: [string, RegExp][] = [
      ["Run Cut with the first tool of the C1", /ersten Werkzeug/],
      ["Run Cut with the rotary of the C1", /rotary/],
      ["Make Cut of no material ironed on", /ohne/],
      ["Make Cut of heat transfer vinyl", /Flexfolie|Bügelfolie/],
      ["Make Cut of transfer paper for light fabric", /hell/],
      ["Make Cut of transfer paper for dark fabric", /dunkle/],
      ["Cut 3 object(s) in vinyl of 2 colour(s)", /Folie/],
      ["Let 2 picture(s) bleed", /Anschnitt|überdrucken|Beschnitt/],
      ["Add 2 iron-on template(s)", /2 Bügelschablone/],
    ];
    for (const [label, german] of cases) {
      assert.match(stepLabel(label, "de"), german, label);
    }
  });
});

describe("the rest of the words and the chat of the C1", () => {
  it("take the pen's black and the foil's gold unless given, and the front of a card folded at its top", () => {
    const card = FOLDING_DEFAULTS.card;
    const document = applyAll(
      createDocument(C1),
      foldingEdit(createDocument(C1), card, { x: 0, y: 0 }).operations,
    ).document;
    const group = Object.keys(document.groups ?? {})[0] as string;
    const place = { x: 0, y: 0, group, name: "Words" };
    const inked = foldingTextEdit(document, card, place, {
      text: "Anna",
      font: "EMS Readability",
      tool: "pen-line",
      capHeight: 4,
    });
    const foiled = foldingTextEdit(document, card, place, {
      text: "Anna",
      font: "Hershey Script",
      tool: "foil-line",
      capHeight: 6,
    });
    const layerOf = (made: { operations: readonly { type: string }[] }) =>
      (
        made.operations.find(
          (each) => each.type === "add-layer",
        ) as unknown as {
          layer: Layer;
        }
      ).layer.c1;
    assert.deepEqual(layerOf(inked), { tool: "pen-line", pen: "black" });
    assert.deepEqual(layerOf(foiled), { tool: "foil-line", foil: "gold" });
    const pressed = foldingTextEdit(document, card, place, {
      text: "Anna",
      font: "Hershey Sans",
      tool: "emboss-line",
      capHeight: 6,
    });
    assert.deepEqual(
      (pressed.operations.at(-1) as unknown as { layer: string }).layer,
      document.layers.find(
        (layer) => layer.process === "score" && layer.c1 === undefined,
      )?.id,
    );
    // Layers of the pen and the foil without their own colour run black and gold.
    const tooled = applyAll(
      document,
      (["pen-line", "foil-line"] as const).map((tool, index) => ({
        type: "add-layer" as const,
        layer: {
          id: tool,
          name: tool,
          visible: true,
          locked: false,
          process: "score" as const,
          c1: { tool },
          objects: [],
        },
        index: document.layers.length + index,
      })),
    ).document;
    for (const tool of ["pen-line", "foil-line"] as const) {
      const words = foldingTextEdit(tooled, card, place, {
        text: "Anna",
        font: "Hershey Sans",
        tool,
        capHeight: 5,
      });
      assert.equal(words.layer, tool);
    }
    assert.deepEqual(foldingFront({ ...card, fold: "top" }), {
      x: 0,
      y: card.height,
      width: card.width,
      height: card.height,
    });
    assert.equal(readFoldingText("card", {}), null);
    assert.equal(
      readFoldingText("card", { text: "Anna" })?.font,
      FOLDING_TEXT_DEFAULTS.card.font,
    );
    assert.equal(
      readFoldingText("envelope", { text: "Anna", pen: "blue" })?.pen,
      "blue",
    );
  });

  it("cuts vinyl on paper, and makes templates for a given garment, notched and turned", async () => {
    const paper = applyAll(createDocument(), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "red",
          kind: "rect",
          name: "Red",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: "#e03131", stroke: null, strokeWidth: 0 },
          process: null,
          width: 20,
          height: 10,
          cornerRadius: 0,
        },
      },
    ]).document;
    const cut = await call(space(paper), "make_vinyl", { ids: ["red"] });
    assert.equal((cut.colors as unknown[]).length, 1);
    const badge = applyAll(createDocument(C1), [
      {
        type: "add-layer",
        layer: {
          id: "print",
          name: "Print",
          visible: true,
          locked: false,
          process: "print-and-cut",
          ironOn: "dark-paper",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-layer",
        layer: {
          id: "cut",
          name: "Cut",
          visible: true,
          locked: false,
          process: "cut",
          ironOn: "dark-paper",
          objects: [],
        },
        index: 2,
      },
      {
        type: "add-object",
        layer: "print",
        index: 0,
        object: {
          id: "dot",
          kind: "ellipse",
          name: "Dot",
          transform: [1, 0, 0, 1, 80, 80],
          style: { fill: "#2f9e44", stroke: null, strokeWidth: 0 },
          process: null,
          radiusX: 13,
          radiusY: 13,
        },
      },
      {
        type: "add-object",
        layer: "cut",
        index: 0,
        object: {
          id: "contour",
          kind: "ellipse",
          name: "Contour",
          transform: [1, 0, 0, 1, 80, 80],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          radiusX: 16,
          radiusY: 16,
        },
      },
    ]).document;
    const made = await call(space(badge), "add_iron_on_template", {
      garment: "tshirt-adult",
      size: "L",
      placement: "back",
      material: "acrylic",
      distance: 60,
      width: 560,
      clearance: 0.3,
    });
    const [template] = made.templates as {
      notched?: number[];
      turned: boolean;
    }[];
    assert.deepEqual(template?.notched, [1]);
    assert.equal(made.machine, "x1");
  });

  it("lets a sticker's picture bleed as the window computes it", async () => {
    const pixels =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
    const document = applyAll(createDocument(C1), [
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "photo",
          kind: "image",
          name: "Photo",
          transform: [1, 0, 0, 1, 20, 20],
          style: { fill: null, stroke: null, strokeWidth: 0 },
          process: null,
          width: 30,
          height: 30,
          src: `data:image/png;base64,${pixels}`,
        } as DrawObject,
      },
    ]).document;
    const asked: unknown[] = [];
    const workspace = {
      ...space(document),
      geometry: async (request: { kind: string }) => {
        asked.push(request);
        return request.kind === "bleed"
          ? {
              label: "Bleed",
              operations: [
                {
                  type: "update-object",
                  id: "photo",
                  patch: { bleed: 0.5, width: 31, height: 31 },
                },
              ],
            }
          : {
              label: "Contour",
              operations: [
                {
                  type: "add-object",
                  layer: "layer-1",
                  index: 1,
                  object: {
                    id: "photo-contour",
                    kind: "ellipse",
                    name: "Contour",
                    transform: [1, 0, 0, 1, 35, 35],
                    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
                    process: null,
                    radiusX: 17,
                    radiusY: 17,
                  },
                },
              ],
            };
      },
    } as unknown as Workspace;
    // Asked not to, no picture bleeds: the window isn't even asked for it.
    const plain = await call(workspace, "make_sticker", {
      ids: ["photo"],
      bleed: 0,
    });
    assert.equal("bled" in plain, false);
    assert.deepEqual(
      asked.map((request) => (request as { kind: string }).kind),
      ["contour"],
    );
    assert.equal(
      "bleed" in (workspace.history.document.objects.photo ?? {}),
      false,
    );
    workspace.history.undo();
    const made = await call(workspace, "make_sticker", { ids: ["photo"] });
    assert.deepEqual(made.bled, ["photo"]);
    assert.equal(
      (workspace.history.document.objects.photo as { bleed: number }).bleed,
      0.5,
    );
  });
});
