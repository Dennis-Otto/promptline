import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { refusedWhite } from "../src/main/mcp/pass-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  boardScan,
  nightPicture,
  pngData,
  printOnScan,
} from "./pass-fixtures.ts";

function photo(more: Partial<Picture> = {}): Picture {
  return nightPicture(more);
}

function rect(id: string, x: number, fill: string | null): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, 5],
    style: { fill, stroke: null, strokeWidth: 0.1 },
    process: null,
    width: 10,
    height: 10,
    cornerRadius: 0,
  } as DrawObject;
}

/** A drawing of a machine with the picture, a box, and a group around a picture. */
function drawing(machine = "o1", more: Operation[] = []): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { process: "print-and-cut" },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: photo(),
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: rect("box", 5, "#ff0000"),
    },
    ...more,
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
    // Each call as the server makes it, its input checked.
    return Promise.resolve(tool.run(space, args as never)) as Promise<
      Record<string, unknown>
    >;
  };
  const picture = () => space.history.document.objects.night as Picture;
  return { space, call, picture };
}

describe("the print passes from the chat", () => {
  it("does the night light in a few calls: preset, the sky and the sea taken off, the stars kept", async () => {
    const { call, picture, space } = workspace();
    const made = (await call("add_print_pass", {
      id: "Night",
      preset: "acrylic",
    })) as {
      passes: { print: number; ink: string; printsOnPercent: number }[];
    };
    assert.deepEqual(
      made.passes.map((pass) => [pass.print, pass.ink]),
      [
        [1, "color"],
        [2, "white"],
      ],
    );
    assert.equal(picture().passes?.mirror, true);
    // The white prints first where the picture is neither clear nor paper white.
    assert.equal(made.passes[1]?.printsOnPercent, 96.9);
    const masked = (await call("set_pass_mask", {
      id: "night",
      print: 2,
      take_off: [
        [70, 62],
        [85, 77],
      ],
      tolerance: 10,
      fill_holes: 30,
    })) as { passes: { printsOnPercent: number }[]; note: string };
    // The sky and the sea are off: the star and the boat stay, the star's hole filled.
    assert.equal(masked.passes[1]?.printsOnPercent, 8.6);
    assert.match(masked.note, /experimental/);
    const mask = picture().passes?.passes[1]?.mask;
    assert.deepEqual(
      mask?.picks?.map((pick) => [pick.x, pick.y, pick.color, pick.keep]),
      [
        [0.5, 0.1, "#0f1446", false],
        [0.875, 0.85, "#0a3c78", false],
      ],
    );
    assert.equal(mask?.fillHoles, 30);
    assert.equal(space.history.steps.at(-1)?.author.kind, "agent");
    // Listed, alone and with the others on the O1.
    const listed = (await call("list_print_passes")) as {
      pictures: { id: string; mirror: boolean }[];
    };
    assert.deepEqual(
      listed.pictures.map((each) => [each.id, each.mirror]),
      [["night", true]],
    );
    assert.equal(
      ((await call("list_print_passes", { id: "night" })) as typeof listed)
        .pictures.length,
      1,
    );
  });

  it("measures the shares of a picture once, and again where it failed or changed", async () => {
    let runs = 0;
    let fail = false;
    const { call } = workspace(drawing(), {
      work: {
        run: async (kind: string, input: unknown) => {
          runs += 1;
          if (fail) {
            fail = false;
            throw new Error("The thread stopped.");
          }
          return inlineWork.run(kind as never, input as never);
        },
      } as Workspace["work"],
    });
    await call("add_print_pass", { id: "night", preset: "acrylic" });
    // The same picture as add_print_pass measured: kept.
    const before = runs;
    await call("list_print_passes");
    assert.equal(runs, before);
    // A change measured again; one that failed, measured again by the next call.
    fail = true;
    await assert.rejects(
      async () =>
        call("update_print_pass", { id: "night", print: 1, hidden: true }),
      /The thread stopped/,
    );
    await call("list_print_passes");
    await call("list_print_passes", { id: "night" });
    assert.equal(runs - before, 2);
  });

  it("adds a pass by its ink and name, in its place, and refuses a preset and an ink at once", async () => {
    const { call, picture } = workspace();
    await call("add_print_pass", { id: "night", ink: "white" });
    await call("add_print_pass", {
      id: "night",
      ink: "varnish",
      at: 1,
      name: "Shine",
    });
    await call("add_print_pass", { id: "night", ink: "color", at: 8 });
    assert.deepEqual(
      picture().passes?.passes.map((pass) => [pass.ink, pass.name]),
      [
        ["varnish", "Shine"],
        ["white", undefined],
        ["color", undefined],
      ],
    );
    await assert.rejects(
      async () => call("add_print_pass", { id: "night" }),
      /Give either a preset/,
    );
    await assert.rejects(
      async () =>
        call("add_print_pass", {
          id: "night",
          preset: "transfer",
          ink: "white",
        }),
      /Give either a preset/,
    );
    for (let at = 3; at < 8; at += 1) {
      await call("add_print_pass", { id: "night", ink: "white" });
    }
    await assert.rejects(
      async () => call("add_print_pass", { id: "night", ink: "white" }),
      /has 8 passes/,
    );
  });

  it("finds the picture by its id, its name or its group, and only on a plate of the O1", async () => {
    const grouped = drawing("o1", [
      {
        type: "add-object",
        layer: "layer-1",
        index: 2,
        object: rect("twin", 200, null),
      },
      { type: "update-object", id: "twin", patch: { name: "Night" } },
      { type: "add-group", group: { id: "g", name: "Frame" } },
      { type: "update-object", id: "night", patch: { group: "g" } },
      { type: "update-object", id: "box", patch: { group: "g" } },
    ] as Operation[]);
    const { call } = workspace(grouped);
    await assert.rejects(
      async () => call("list_print_passes", { id: "Night" }),
      /2 objects are named Night/,
    );
    await assert.rejects(
      async () => call("list_print_passes", { id: "Moon" }),
      /The document has no object Moon/,
    );
    assert.equal(
      (
        (await call("add_print_pass", { id: "Frame", ink: "white" })) as {
          id: string;
        }
      ).id,
      "night",
    );
    assert.equal(
      (
        (await call("list_print_passes", { id: "g" })) as {
          pictures: { id: string }[];
        }
      ).pictures[0]?.id,
      "night",
    );
    await assert.rejects(
      async () => call("list_print_passes", { id: "box" }),
      /box is no picture/,
    );
    const onX1 = workspace(drawing("x1"));
    await assert.rejects(
      async () => onX1.call("list_print_passes", { id: "Moon" }),
      /no object Moon/,
    );
    await assert.rejects(
      async () => onX1.call("add_print_pass", { id: "night", ink: "white" }),
      /doesn't lie on a plate of the O1/,
    );
  });

  it("changes a pass's ink, name, finish, choke, height, place, and hides, mirrors and removes them", async () => {
    const { call, picture } = workspace();
    await call("add_print_pass", { id: "night", preset: "color-white-color" });
    await call("update_print_pass", {
      id: "night",
      print: 2,
      ink: "raised-white",
      name: "Bump",
      thickness: 1.5,
      choke: 0.3,
      hidden: true,
    });
    let pass = picture().passes?.passes[1];
    assert.deepEqual(
      [pass?.ink, pass?.name, pass?.thickness, pass?.choke, pass?.hidden],
      ["raised-white", "Bump", 1.5, 0.3, true],
    );
    await call("update_print_pass", {
      id: "night",
      print: 2,
      name: "",
      choke: 0,
      hidden: false,
      move_to: 9,
    });
    pass = picture().passes?.passes[2];
    assert.deepEqual(
      [pass?.ink, pass?.name, pass?.choke, pass?.hidden],
      ["raised-white", undefined, undefined, undefined],
    );
    await call("update_print_pass", {
      id: "night",
      print: 1,
      ink: "varnish",
      finish: "gloss",
    });
    assert.equal(picture().passes?.passes[0]?.finish, "gloss");
    await call("update_print_pass", { id: "night", mirror: true });
    assert.equal(picture().passes?.mirror, true);
    await call("update_print_pass", { id: "night", print: 1, mirror: false });
    assert.equal(picture().passes?.mirror, undefined);
    await assert.rejects(
      async () => call("update_print_pass", { id: "night", ink: "white" }),
      /Name the print to change/,
    );
    await assert.rejects(
      async () =>
        call("update_print_pass", { id: "night", print: 4, ink: "white" }),
      /has 3 print pass\(es\), so there is no print 4/,
    );
    await assert.rejects(
      async () =>
        call("update_print_pass", {
          id: "night",
          print: 2,
          finish: "gold",
          ink: "relief",
        }),
      /Those passes are wrong/,
    );
    await call("update_print_pass", { id: "night", print: 3, remove: true });
    await call("update_print_pass", { id: "night", print: 2, remove: true });
    const last = (await call("update_print_pass", {
      id: "night",
      print: 1,
      remove: true,
    })) as { note: string };
    assert.match(last.note, /no passes now/);
    assert.equal(picture().passes, undefined);
    await assert.rejects(
      async () =>
        call("update_print_pass", { id: "night", print: 1, remove: true }),
      /no print passes yet/,
    );
    await assert.rejects(
      async () => call("set_pass_mask", { id: "night", print: 1 }),
      /no print passes yet: add_print_pass first/,
    );
  });

  it("sets a mask afresh, with strokes, its numbers and a start of its own", async () => {
    const { call, picture } = workspace();
    await call("add_print_pass", { id: "night", ink: "white" });
    await call("set_pass_mask", {
      id: "night",
      print: 1,
      start: "none",
      threshold: 30,
      invert: true,
      specks: 2,
      grow: -0.5,
      smooth: 1,
      take_on: [[60, 65]],
      connected: false,
      strokes: [
        {
          points: [
            [55, 70],
            [65, 70],
          ],
          width: 2,
          keep: true,
        },
      ],
    });
    const mask = picture().passes?.passes[0]?.mask;
    assert.deepEqual(
      [
        mask?.start,
        mask?.threshold,
        mask?.invert,
        mask?.specks,
        mask?.grow,
        mask?.smooth,
      ],
      ["none", 30, true, 2, -0.5, 1],
    );
    assert.equal(mask?.picks?.[0]?.connected, false);
    assert.equal(mask?.picks?.[0]?.keep, true);
    assert.deepEqual(mask?.strokes?.[0]?.points, [
      [0.125, 0.5],
      [0.375, 0.5],
    ]);
    // Without invert, 0 and clear: all of it gone, the start of its ink again.
    await call("set_pass_mask", {
      id: "night",
      print: 1,
      invert: false,
      grow: 0,
    });
    assert.equal(picture().passes?.passes[0]?.mask.invert, undefined);
    await call("set_pass_mask", { id: "night", print: 1, clear: true });
    assert.deepEqual(picture().passes?.passes[0]?.mask, { start: "printed" });
    await assert.rejects(
      async () =>
        call("set_pass_mask", { id: "night", print: 1, take_off: [[0, 0]] }),
      /The point 0, 0 mm lies outside Night/,
    );
    await assert.rejects(
      async () =>
        call("set_pass_mask", {
          id: "night",
          print: 1,
          take_off: [[50.5, 75]],
        }),
      /The picture is clear at 50.5, 75 mm/,
    );
    // A picture that can't be read here: no picks, and no shares in the list.
    const jpeg = workspace(drawing(), { decodePicture: () => null });
    await jpeg.call("add_print_pass", { id: "night", ink: "white" });
    await assert.rejects(
      async () =>
        jpeg.call("set_pass_mask", {
          id: "night",
          print: 1,
          take_off: [[60, 62]],
        }),
      /only the window of Promptline reads a JPEG/,
    );
    await assert.rejects(
      async () => jpeg.call("preview_print_passes", { id: "night" }),
      /can't be read here: only the window/,
    );
    const listed = (await jpeg.call("list_print_passes")) as {
      pictures: { passes: Record<string, unknown>[] }[];
    };
    assert.equal(
      "printsOnPercent" in (listed.pictures[0]?.passes[0] ?? {}),
      false,
    );
  });

  it("shows the prints on grey or on the scan, with and without the white", async () => {
    const { call, space } = workspace();
    await assert.rejects(
      async () => call("preview_print_passes", { id: "night" }),
      /no print passes yet/,
    );
    await call("add_print_pass", { id: "night", preset: "acrylic" });
    await call("update_print_pass", { id: "night", print: 1, hidden: true });
    const grey = (await call("preview_print_passes", { id: "night" })) as {
      image: Uint8Array;
      text: string;
    };
    assert.ok(grey.image.length > 0);
    assert.match(grey.text, /its 1 print\(s\) with the white, on grey/);
    const bedStep = (camera: string) =>
      space.history.commit({
        label: "Scan",
        author: { kind: "user" },
        operations: [
          { type: "set-bed", bed: boardScan(nightPicture().src, camera) },
        ],
      } as never);
    bedStep("board");
    const scanned = (await call("preview_print_passes", {
      id: "night",
      white: false,
    })) as { text: string };
    assert.match(scanned.text, /without the white, on the scan of the board/);
    // A photo of the bed of another camera is no scan of the board.
    bedStep("far");
    assert.match(
      (
        (await call("preview_print_passes", { id: "night" })) as {
          text: string;
        }
      ).text,
      /on grey/,
    );
  });

  it("lays the picture onto its print on the scan, or says why not", async () => {
    // A picture of 60 × 40 mm with shapes of its own, on a scan where it lies 2 mm off.
    const scene = printOnScan();
    const document = drawing("o1", [
      {
        type: "update-object",
        id: "night",
        patch: {
          src: scene.src,
          width: scene.width,
          height: scene.height,
          passes: { passes: [{ ink: "white", mask: { start: "all" } }] },
        },
      },
    ] as Operation[]);
    const { call, space } = workspace(document);
    await assert.rejects(
      async () => call("align_print_to_scan", { id: "night" }),
      /The board has no scan of the O1/,
    );
    const scanStep = (src: string) =>
      space.history.commit({
        label: "Scan",
        author: { kind: "user" },
        operations: [{ type: "set-bed", bed: boardScan(src) }],
      } as never);
    scanStep("data:image/jpeg;base64,AAAA");
    await assert.rejects(
      async () => call("align_print_to_scan", { id: "night" }),
      /or the scan can't be read here/,
    );
    scanStep(
      pngData({ width: 4, height: 4, rgba: new Uint8Array(64).fill(200) }),
    );
    await assert.rejects(
      async () => call("align_print_to_scan", { id: "night" }),
      /The scan shows nothing like Night/,
    );
    scanStep(scene.scan);
    // Where the user moves the picture meanwhile, its place on the scan is another.
    const night = space.history.document.objects.night as DrawObject;
    const move = (transform: DrawObject["transform"]) =>
      space.history.commit({
        label: "By hand",
        author: { kind: "user" },
        operations: [
          { type: "update-object", id: "night", patch: { transform } },
        ],
      });
    const aligning = call("align_print_to_scan", { id: "night" });
    move([1, 0, 0, 1, 1, 1]);
    await assert.rejects(
      async () => aligning,
      /Night changed while this call was at work/,
    );
    move(night.transform);
    const found = (await call("align_print_to_scan", { id: "night" })) as {
      moved: [number, number];
      note: string;
    };
    assert.ok(Math.abs(found.moved[0] - 2) <= 0.3, String(found.moved));
    assert.match(found.note, /lies on its print now/);
    assert.equal(space.history.steps.at(-1)?.label, "Align to the print");
  });

  it("opens one print of the plate in xTool Studio, or each, in tabs of their own", async () => {
    const asked: (number | undefined)[] = [];
    const { call } = workspace(drawing(), {
      openInXtool: async (_plate, _ids, print) => {
        asked.push(print);
        return print === undefined
          ? {
              tab: "Night – Print 2 (White)",
              tabs: ["Night – Print 1 (Colour)", "Night – Print 2 (White)"],
            }
          : { tab: `Night – Print ${print + 1}` };
      },
    });
    const all = await call("open_in_xtool");
    assert.deepEqual(all.tabs, [
      "Night – Print 1 (Colour)",
      "Night – Print 2 (White)",
    ]);
    assert.equal("print" in all, false);
    const second = await call("open_in_xtool", { print: 2 });
    assert.deepEqual([second.print, second.tab], [2, "Night – Print 2"]);
    assert.deepEqual(asked, [undefined, 1]);
  });

  it("names the step of each print where the X1 cuts the plate out after, which opens on its own", async () => {
    const cut: Operation[] = [
      {
        type: "add-layer",
        index: 1,
        layer: {
          id: "cuts",
          name: "Cuts",
          visible: true,
          locked: false,
          process: "cut",
          objects: [],
        },
      },
      {
        type: "add-object",
        layer: "cuts",
        index: 0,
        object: rect("edge", 40, null),
      },
    ];
    const opened: string[] = [];
    const { call, space } = workspace(drawing("o1", cut), {
      openInXtool: async () => ({ tab: "Plate" }),
      openStep: async (key) => {
        opened.push(key);
        return { tab: key };
      },
    });
    await call("add_print_pass", { id: "night", preset: "acrylic" });
    // What the app measured of a mask stays out of what the tools say.
    space.history.commit({
      label: "Measured",
      author: { kind: "user" },
      operations: [
        {
          type: "update-object",
          id: "night",
          patch: {
            passes: {
              ...(space.history.document.objects.night as Picture).passes,
              passes: (
                space.history.document.objects.night as Picture
              ).passes?.passes.map((pass) => ({
                ...pass,
                covers: { share: 0.5, key: "measured" },
              })),
            },
          },
        },
      ],
    });
    const listed = (await call("list_print_passes")) as {
      pictures: { passes: Record<string, unknown>[] }[];
    };
    assert.deepEqual(
      listed.pictures[0]?.passes.map((pass) => [
        pass.print,
        pass.step,
        "covers" in pass,
      ]),
      [
        [1, 1, false],
        [2, 2, false],
      ],
    );
    // The plate opens step by step; the white is step 2, after the colour.
    await assert.rejects(
      async () => call("open_in_xtool", { print: 2 }),
      /made on several devices: step 1, the O1 prints, then step 2, the O1 prints, then step 3, the X1 cuts\. Open each step on its own with open_step_in_xtool/,
    );
    await call("set_step", { step: 1, state: "done" });
    const went = await call("open_step_in_xtool", { step: 2 });
    assert.deepEqual([went.opened, went.device], [true, "O1"]);
    assert.deepEqual(opened, ["0:o1:1"]);
  });
});

describe("white on the O1", () => {
  const add = (object: DrawObject): Operation => ({
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object,
  });

  it("is refused as a shape filled white where the O1 prints it, naming the passes", async () => {
    const { call } = workspace();
    await assert.rejects(
      async () =>
        call("add_shape", {
          kind: "rect",
          x: 50,
          y: 60,
          width: 20,
          height: 10,
          fill: "#ffffff",
        }),
      /add_print_pass with the ink white/,
    );
    await assert.rejects(
      async () => call("update_object", { id: "box", fill: "#ffffff" }),
      /print passes instead/,
    );
    const document = drawing();
    assert.match(
      refusedWhite(document, [add(rect("w", 5, "#ffffff"))]) ?? "",
      /O1 prints a shape filled white as an outline/,
    );
  });

  it("is fine as the white under the alignment marks for the X1 that cuts after the O1", async () => {
    // The box within the picture's bounds, the outline cut after the print around both.
    const { call, space } = workspace(
      drawing("o1", [
        {
          type: "update-object",
          id: "box",
          patch: { transform: [1, 0, 0, 1, 60, 65] },
        },
        {
          type: "add-layer",
          index: 1,
          layer: {
            id: "cuts",
            name: "Cuts",
            visible: true,
            locked: false,
            process: "cut",
            objects: [],
          },
        },
        {
          type: "add-object",
          layer: "cuts",
          index: 0,
          object: {
            id: "outline",
            kind: "rect",
            name: "Outline",
            transform: [1, 0, 0, 1, 45, 55],
            style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
            process: null,
            width: 50,
            height: 30,
            cornerRadius: 0,
          },
        },
      ]),
    );
    const placed = (await call("add_alignment_marks")) as {
      marks: unknown[];
    };
    assert.equal(placed.marks.length, 3);
    const document = space.history.document;
    assert.equal(
      Object.values(document.objects).filter(
        (object) => object.style.fill === "#ffffff",
      ).length,
      3,
    );
    // A white shape beside them is refused all the same.
    assert.match(
      refusedWhite(document, [add(rect("w", 5, "#ffffff"))]) ?? "",
      /print passes instead/,
    );
  });

  it("is fine elsewhere: off the O1, where it cuts, as another colour, and for a picture", () => {
    const document = drawing();
    assert.equal(refusedWhite(document, [add(rect("r", 5, "#fffffe"))]), null);
    assert.equal(refusedWhite(document, [add(rect("n", 5, null))]), null);
    assert.equal(
      refusedWhite(document, [
        add({
          ...photo({ id: "p2" }),
          style: { fill: "#ffffff", stroke: null, strokeWidth: 0 },
        }),
      ]),
      null,
    );
    assert.equal(
      refusedWhite(drawing("x1"), [add(rect("w", 5, "#ffffff"))]),
      null,
    );
    const cut = applyAll(document, [
      { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    ]).document;
    assert.equal(refusedWhite(cut, [add(rect("w", 5, "#ffffff"))]), null);
    // An update that fills white the picture, or one removed in the same step.
    assert.equal(
      refusedWhite(document, [
        {
          type: "update-object",
          id: "night",
          patch: { style: { fill: "#ffffff", stroke: null, strokeWidth: 0 } },
        },
      ] as Operation[]),
      null,
    );
    assert.equal(
      refusedWhite(document, [
        {
          type: "update-object",
          id: "box",
          patch: { style: { fill: "#ffffff", stroke: null, strokeWidth: 0.1 } },
        },
        { type: "remove-object", id: "box" },
      ] as Operation[]),
      null,
    );
    assert.equal(
      refusedWhite(document, [
        { type: "update-object", id: "box", patch: { name: "Plain" } },
      ] as Operation[]),
      null,
    );
  });
});
