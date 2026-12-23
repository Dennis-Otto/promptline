import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { updatedGuide } from "../src/main/mcp/guide-views.ts";
import { bareModel, STILL_PIXELS } from "../src/main/mcp/model-stills.ts";
import {
  MAX_STILL_PIXELS,
  MIN_STILL_PIXELS,
} from "../src/main/mcp/solid-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { ToolImage, Workspace } from "../src/main/mcp/workspace.ts";
import type { StillsRequest } from "../src/main/stills.ts";
import { History } from "../src/shared/document/history.ts";
import { LOOKS } from "../src/shared/document/look.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { solidModel } from "../src/shared/solid/model.ts";
import { assembledBox, boxDocument, rect } from "./solidcraft-fakes.ts";

/** The bytes of a JPEG that the window drew, by its number. */
const jpeg = (number: number) => new Uint8Array([0xff, 0xd8, number]);

/**
 * The tools with a workspace of a document whose window draws the pictures of render_3d,
 * a JPEG for each plan and a sheet, and notes what it was asked; or says why not.
 */
function workspace(
  document: Document = assembledBox(),
  more: Partial<Workspace> = {},
  why: string | null = null,
) {
  const asked: StillsRequest[] = [];
  const kept: Uint8Array[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    stills: async (request) => {
      asked.push(request);
      return why === null
        ? {
            pictures: request.plans.map((_, at) => jpeg(at + 1)),
            sheet: jpeg(0),
          }
        : { unavailable: why };
    },
    keep: (bytes, type) => {
      assert.equal(type, "image/jpeg");
      kept.push(bytes);
      return `/chat/tool/still-${kept.length}.jpg`;
    },
    ...more,
  };
  const run = (name: string, args: Record<string, unknown>) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool);
    return tool.run(space, args as never);
  };
  const call = (args: Record<string, unknown>) =>
    run("render_3d", args) as Promise<ToolImage>;
  return { call, run, asked, kept, space };
}

/**
 * A closed box of 100 × 60 × 16 mm of 3 mm wood, its bottom, its four walls and its
 * lid, with a card on the bottom that fills it, placed after the lid.
 */
function closedBox(): Document {
  const parts = {
    bottom: rect("bottom", "Bottom", 0, 0, 100, 60),
    front: rect("front", "Front", 0, 70, 100, 10),
    back: rect("back", "Back", 110, 70, 100, 10),
    left: rect("left", "Left", 110, 0, 54, 10),
    right: rect("right", "Right", 170, 0, 54, 10),
    lid: rect("lid", "Lid", 0, 120, 100, 60),
    card: rect("card", "Card", 110, 120, 90, 50),
  };
  return {
    ...createDocument({ width: 300, height: 200 }),
    layers: [
      {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: Object.keys(parts),
      },
    ],
    objects: parts,
    material: { id: "plywood-3", name: "Plywood 3 mm" },
    assembly: {
      parts: {
        bottom: { at: [0, 60, 3], facing: "up", turn: 0 },
        front: { at: [0, 0, 13], facing: "front", turn: 0 },
        back: { at: [100, 60, 13], facing: "back", turn: 0 },
        left: { at: [0, 57, 13], facing: "left", turn: 0 },
        right: { at: [100, 3, 13], facing: "right", turn: 0 },
        lid: { at: [0, 60, 16], facing: "up", turn: 0 },
        card: { at: [5, 55, 6], facing: "up", turn: 0 },
      },
    },
  };
}

describe("the 3D pictures that Promptline renders itself, from the chat", () => {
  it("draws the steps of a guide in one call, keeps each picture as a file and shows their sheet", async () => {
    const { call, asked, kept } = workspace();
    const answer = await call({
      title: "Die Box",
      pictures: [
        { parts: 1 },
        { parts: 2, focus: [2] },
        { focus: [1], look: "top", lift: false },
      ],
    });
    assert.equal(answer.image.length, 3);
    assert.equal(answer.image[2], 0);
    assert.equal(answer.type, "image/jpeg");
    assert.deepEqual(answer.files, [
      "/chat/tool/still-1.jpg",
      "/chat/tool/still-2.jpg",
      "/chat/tool/still-3.jpg",
    ]);
    assert.deepEqual(
      kept.map((bytes) => bytes[2]),
      [1, 2, 3],
    );
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual([request.width, request.height], [STILL_PIXELS, 1200]);
    assert.deepEqual(
      request.plans.map((plan) => plan.shown),
      [["bottom"], ["bottom", "front"], ["bottom", "front", "lid"]],
    );
    // The new front lifted out of its place, with its arrows; the bottom under the lid, see through it.
    assert.deepEqual(Object.keys(request.plans[1]?.moves ?? {}), ["front"]);
    assert.ok((request.plans[1]?.arrows.length ?? 0) > 0);
    assert.deepEqual(request.plans[2]?.moves, {});
    assert.deepEqual(request.plans[2]?.through, ["lid"]);
    // The faces keep their marks, as the user makes the piece.
    assert.ok(request.model.parts.some((part) => part.front !== null));
    const text = JSON.parse(answer.text);
    assert.equal(text.title, "Die Box");
    assert.deepEqual(text.pictures, [
      { file: "/chat/tool/still-1.jpg", parts: 1 },
      { file: "/chat/tool/still-2.jpg", parts: 2, new: ["Front"] },
      {
        file: "/chat/tool/still-3.jpg",
        parts: 3,
        new: ["Bottom"],
        seeThrough: ["Lid"],
      },
    ]);
    assert.match(text.note, /the 3 pictures small, numbered/);
    assert.match(text.note, /at 1600 pixels/);
  });

  it("burns the engravings into the wood, never in the colour of their layer", async () => {
    // The lines of an engraving drawn in lilac, as a layer of the user's design shows them.
    const document = assembledBox();
    const mark = document.objects.mark as DrawObject;
    const lilac: Document = {
      ...document,
      objects: {
        ...document.objects,
        mark: { ...mark, style: { ...mark.style, stroke: "#8170ef" } },
      },
    };
    const { call, asked } = workspace(lilac);
    await call({ title: "Burnt", pictures: [{}] });
    const svgs = (asked[0]?.model.parts ?? []).flatMap((part) =>
      (part.front ?? []).flatMap((layer) =>
        layer.kind === "svg" ? [layer.svg] : [],
      ),
    );
    assert.ok(
      svgs.some((svg) => svg.includes(LOOKS["plywood-3"]?.engrave ?? "?")),
    );
    assert.ok(svgs.every((svg) => !svg.includes("#8170ef")));
  });

  it("poses the joints, takes the parts apart and draws at the size asked, of a design not yet placed too", async () => {
    const { call, asked } = workspace();
    const answer = await call({
      title: "Open",
      pictures: [
        {
          pose: [{ joint: "Lid", at: "max" }],
          apart: true,
          look: "front",
        },
      ],
      pixels: 800,
    });
    const [request] = asked;
    assert.ok(request);
    assert.deepEqual([request.width, request.height], [800, 600]);
    assert.deepEqual(request.plans[0]?.pose, { Lid: 110 });
    assert.deepEqual(Object.keys(request.plans[0]?.moves ?? {}).sort(), [
      "bottom",
      "front",
      "lid",
    ]);
    assert.match(JSON.parse(answer.text).note, /shows the picture small/);
    const flat = workspace(boxDocument());
    await flat.call({ title: "Flat", pictures: [{}] });
    assert.equal(flat.asked[0]?.plans[0]?.shown.length, 3);
    assert.ok(MIN_STILL_PIXELS < STILL_PIXELS);
    assert.ok(STILL_PIXELS < MAX_STILL_PIXELS);
  });

  it("leaves the marks out only where the user asked for it in so many words", async () => {
    const asked = "without the engravings, please";
    const { call, asked: requests } = workspace(assembledBox(), {
      said: (words) => words === asked,
    });
    await call({ title: "Bare", pictures: [{}], bare: asked });
    const [request] = requests;
    assert.ok(request);
    assert.ok(
      request.model.parts.every(
        (part) => part.front === null && part.back === null,
      ),
    );
    await assert.rejects(
      call({ title: "Bare", pictures: [{}], bare: "no pictures on it at all" }),
      /The user didn't write "no pictures on it at all" in the chat/,
    );
    const model = solidModel(assembledBox(), []);
    assert.deepEqual(
      bareModel(model).parts.map((part) => part.name),
      model.parts.map((part) => part.name),
    );
  });

  it("shows such a part in place in a guide that is brought to the design of now", async () => {
    const { space, asked } = workspace(closedBox());
    const picture = `${"0a".repeat(12)}.jpg`;
    const { source, gone } = await updatedGuide(space, {
      source: {
        title: "Box",
        language: "en",
        tools: [],
        cover: null,
        design: null,
        parts: [
          {
            letter: "A",
            name: "Card",
            count: 1,
            picture: '<svg viewBox="0 0 90 50"></svg>',
            width: 90,
            height: 50,
            objects: ["card"],
          },
        ],
        steps: [
          {
            text: "Slide the card in.",
            parts: ["A"],
            pictures: [picture],
            view: { picture, focus: ["card"] },
          },
        ],
      },
      picture: () => null,
    });
    assert.deepEqual(gone, []);
    const [plan] = asked[0]?.plans ?? [];
    assert.deepEqual(plan?.focus, ["card"]);
    assert.deepEqual(plan?.moves, {});
    assert.notEqual(source.steps[0]?.pictures[0], picture);
  });

  it("refuses to lift a new part out through the parts placed before it, and draws it once it goes in before them", async () => {
    const { call, run, asked } = workspace(closedBox());
    await assert.rejects(
      call({ title: "Box", pictures: [{ parts: 7, focus: [7] }] }),
      {
        message:
          'Picture 1 would lift Card (part 7) out through Lid (part 6), placed before it, as nothing else lets it in: put it in before Lid (part 6), as place_parts with order ["card","lid"] does, and give the views the new places, or show it in place with lift false.',
      },
    );
    assert.equal(asked.length, 0);
    // In place, it shows.
    await call({
      title: "Box",
      pictures: [{ parts: 7, focus: [7], lift: false }],
    });
    // Put in before the lid, it comes in from above.
    await run("place_parts", { order: ["card", "lid"] });
    await call({ title: "Box", pictures: [{ parts: 6, focus: [6] }] });
    const moved = asked.at(-1)?.plans[0]?.moves.card;
    assert.ok(moved && moved[2] > 0);
  });

  it("refuses without the window, without parts, a focus beyond what shows, a joint it doesn't know, and says why the window drew none", async () => {
    await assert.rejects(
      workspace(assembledBox(), { stills: undefined }).call({
        title: "Box",
        pictures: [{}],
      }),
      {
        name: "DocumentError",
        message:
          "This client draws no 3D pictures: the window of Promptline does.",
      },
    );
    await assert.rejects(
      workspace(assembledBox(), { keep: undefined }).call({
        title: "Box",
        pictures: [{}],
      }),
      /This client draws no 3D pictures/,
    );
    await assert.rejects(
      workspace(createDocument()).call({ title: "None", pictures: [{}] }),
      /The laser cuts no part out of the design yet/,
    );
    await assert.rejects(
      workspace().call({
        title: "Box",
        pictures: [{ parts: 2, focus: [3] }, { focus: [4] }],
      }),
      {
        message:
          "The focus lies beyond the parts shown: picture 1 names part 3, picture 2 names part 4, which it doesn't show. Give parts at least as many as the last part of focus; the model has 3.",
      },
    );
    await assert.rejects(
      workspace().call({
        title: "Box",
        pictures: [{ pose: [{ joint: "Drawer", at: 10 }] }],
      }),
      /No joint is named Drawer: the joints are Lid/,
    );
    await assert.rejects(
      workspace(assembledBox(), {}, "WebGL isn't available").call({
        title: "Box",
        pictures: [{}],
      }),
      { message: "The 3D pictures weren't drawn: WebGL isn't available." },
    );
  });
});
