import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { INSTRUCTIONS, startMcp } from "../src/main/mcp/server.ts";
import {
  type BedCutter,
  type BedLaser,
  isToolImage,
  TOOLS,
  type ToolImage,
  type Workspace,
} from "../src/main/mcp/tools.ts";
import type { Capture, Measured } from "../src/main/x1/laser.ts";
import { CROSSES } from "../src/shared/camera/cross.ts";
import type { BedPhoto } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";

const JPEG = "data:image/jpeg;base64,/9j/4AAQ";
const PHOTO: BedPhoto = {
  src: JPEG,
  x: 0,
  y: 0,
  width: 615,
  height: 320,
  taken: "2026-12-05T10:00:00.000Z",
  camera: "far",
  thickness: 3,
};
const ZONE: [number, number][][] = [
  [
    [50, 0],
    [100, 0],
    [100, 60],
    [50, 60],
  ],
];

/**
 * A fake X1, paired or not, whose photo finds the pieces and zone given, and whose
 * photo with its thickness measures as given once the user lets it.
 */
function fakeLaser(
  paired = true,
  capture: Partial<Capture> = {},
  measured: Measured = { result: "no-piece" },
) {
  const calls: unknown[][] = [];
  const laser: BedLaser = {
    status: () => ({
      paired,
      ip: paired ? "192.168.1.20" : null,
      name: paired ? "X1" : null,
      serial: null,
      busy: false,
    }),
    capture: async (camera, thickness) => {
      calls.push(["capture", camera, thickness]);
      return {
        photo: { ...PHOTO, camera, thickness },
        zone: ZONE,
        pieces: [
          {
            box: { x: 47, y: 0, width: 56, height: 60 },
            area: 3000,
            grey: 180,
            holes: 0,
          },
        ],
        ...capture,
      };
    },
    captureMeasured: async (thickness, ask) => {
      const allowed = await ask();
      calls.push(["captureMeasured", thickness, allowed]);
      const shot = await laser.capture(
        "far",
        allowed && measured.result === "measured"
          ? measured.thickness
          : thickness,
      );
      return {
        ...shot,
        measured: allowed ? measured : { result: "declined", at: [75, 30] },
      };
    },
    // Three photos where the user lets the head move; cancelled after one for 9 mm.
    captureMosaic: async (area, thickness, ask) => {
      const allowed = await ask({
        area: area ?? { x: 0, y: 0, width: 615, height: 320 },
        stops: [
          [100, 100],
          [200, 100],
          [300, 100],
        ],
        scale: 8,
        seconds: 21,
      });
      calls.push(["captureMosaic", area, thickness, allowed]);
      if (!allowed) {
        return { result: "declined" };
      }
      if (thickness === 9) {
        return { result: "cancelled", done: 1, of: 3 };
      }
      const shot = await laser.capture("near", thickness);
      return {
        result: "taken",
        capture: {
          ...shot,
          photo: { ...shot.photo, x: 100, y: 50, width: 200, height: 100 },
        },
        stops: 3,
      };
    },
    alignCamera: async (thickness) => {
      calls.push(["align", thickness]);
      return { found: 5, of: 5, alignment: [67, 33], bedZ: -11 };
    },
  };
  return { laser, calls };
}

/** A rectangle of 10 × 10 mm far off an artboard of 100 × 60. */
function partDocument(): Document {
  return applyAll(createDocument({ width: 100, height: 60 }), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "p",
        kind: "rect",
        name: "p",
        transform: [1, 0, 0, 1, 500, 500],
        style: DEFAULT_STYLE,
        process: null,
        width: 10,
        height: 10,
        cornerRadius: 0,
      },
    },
  ]).document;
}

function workspace(
  laser?: BedLaser,
  document: Document = createDocument({ width: 615, height: 320 }),
  cutter?: BedCutter,
) {
  const changes: Document[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: (changed) => changes.push(changed),
    laser,
    cutter,
  };
  // A tool that throws at once rejects as one that throws later.
  const call = async (
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return (await tool.run(space, args as never)) as Record<string, unknown>;
  };
  return { space, changes, call };
}

describe("the tools of the X1's bed", () => {
  it("photograph the bed as one step, and give the agent the photo", async () => {
    const { laser, calls } = fakeLaser();
    const { space, changes, call } = workspace(laser);
    const result = (await call("capture_bed", {
      thickness: 4,
    })) as unknown as ToolImage;
    assert.ok(isToolImage(result));
    assert.equal(result.type, "image/jpeg");
    assert.deepEqual([...result.image], [...Buffer.from("/9j/4AAQ", "base64")]);
    assert.match(result.text, /^The bed by the far camera, 615 × 320 mm/);
    assert.match(result.text, /Material found: \[\{"box"/);
    assert.match(result.text, /3000 mm² in 1 outline/);
    // Without a guess at its material, the agent hears that none suits.
    assert.match(result.text, /looks like none that Promptline tells apart/);
    assert.deepEqual(calls, [["capture", "far", 4]]);
    assert.equal(changes.length, 1);
    const bed = space.history.document.bed;
    assert.equal(bed?.shown, true);
    assert.equal(bed?.kept, false);
    assert.equal(bed?.photo?.thickness, 4);
    assert.deepEqual(bed?.zone, ZONE);
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
  });

  it("take the thickness of a material preset, and keep a kept photo kept", async () => {
    const { laser, calls } = fakeLaser(true, {
      zone: [],
      pieces: [],
      material: {
        kind: "poplar",
        material: "poplar-6",
        certainty: 0.72,
        surface: { hue: 41.5, chroma: 0.21, lightness: 0.7, texture: 3.9 },
      },
    });
    const { space, call } = workspace(laser);
    await call("set_material_zone", {
      rectangles: [{ x: 0, y: 0, width: 50, height: 50 }],
    });
    await call("set_bed_photo", { kept: true });
    const result = (await call("capture_bed", {
      camera: "near",
      material: "plywood-6",
    })) as unknown as ToolImage;
    assert.deepEqual(calls, [["capture", "near", 6]]);
    assert.match(result.text, /No material found/);
    // The material that the photo suggests, a guess that the user confirms.
    assert.match(
      result.text,
      /looks like poplar \(preset poplar-6, certainty 0.72; hue 41.5°, chroma 0.21, lightness 0.7, texture 3.9\): a guess/,
    );
    // A photo that finds no material leaves no zone of the older one.
    assert.equal(space.history.document.bed?.zone, undefined);
    assert.equal(space.history.document.bed?.kept, true);
  });

  it("measure the thickness with the photo, once the user lets the head move", async () => {
    const measured: Measured = {
      result: "measured",
      at: [75, 30],
      thickness: 3.9,
    };
    const { laser, calls } = fakeLaser(true, {}, measured);
    const { space, call } = workspace(laser);
    // Without a message box to ask in, the head never moves.
    const declined = (await call("capture_bed", {
      thickness: 4,
      measure: true,
    })) as unknown as ToolImage;
    assert.match(
      declined.text,
      /Nothing was measured: the user didn't let the head move\.$/,
    );
    assert.equal(space.history.document.bed?.photo?.thickness, 4);
    const moves: unknown[] = [];
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove = async (
      move,
    ) => {
      moves.push(move);
      return true;
    };
    const result = (await call("capture_bed", {
      material: "poplar-6",
      measure: true,
    })) as unknown as ToolImage;
    assert.match(
      result.text,
      /The red dot measured 3.9 mm at 75, 30 mm on the largest piece, and the photo is straight for it\.$/,
    );
    assert.equal(space.history.document.bed?.photo?.thickness, 3.9);
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
    // Neither a thickness nor a material: 3 mm, where nothing is measured.
    await call("capture_bed", { measure: true });
    assert.deepEqual(moves, [{ kind: "measure" }, { kind: "measure" }]);
    assert.deepEqual(calls, [
      ["captureMeasured", 4, false],
      ["capture", "far", 4],
      ["captureMeasured", 6, true],
      ["capture", "far", 3.9],
      ["captureMeasured", 3, true],
      ["capture", "far", 3.9],
    ]);
    // The close-up camera measures nothing.
    await assert.rejects(
      call("capture_bed", { camera: "near", thickness: 3, measure: true }),
      /overview camera, far, only/,
    );
  });

  it("take a detail photo of an area, of the largest piece, or of the whole bed, once the user lets the head move", async () => {
    const { laser, calls } = fakeLaser();
    const { space, call } = workspace(laser);
    // Without a message box to ask in, the head never moves.
    assert.deepEqual(await call("capture_detail_photo", { thickness: 3 }), {
      taken: false,
      why: "The user didn't let the head move: no detail photo.",
    });
    const moves: unknown[] = [];
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove = async (
      move,
    ) => {
      moves.push(move);
      return true;
    };
    const result = (await call("capture_detail_photo", {
      x: 100,
      y: 50,
      width: 200,
      height: 100,
      material: "poplar-6",
    })) as unknown as ToolImage;
    assert.ok(isToolImage(result));
    assert.match(
      result.text,
      /^A detail photo by the close camera from 3 photos, 200 × 100 mm from 100, 50, made straight for material of 6 mm\. Material found:/,
    );
    assert.equal(space.history.document.bed?.photo?.camera, "near");
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
    // Without an area, the largest piece of the zone that the photo found.
    await call("capture_detail_photo", { thickness: 3 });
    assert.deepEqual(await call("capture_detail_photo", { thickness: 9 }), {
      taken: false,
      why: "The user cancelled it after 1 of 3 photos; the head went home, and the bed photo stays as it was.",
    });
    assert.deepEqual(moves, [
      { kind: "mosaic", stops: 3, seconds: 21 },
      { kind: "mosaic", stops: 3, seconds: 21 },
      { kind: "mosaic", stops: 3, seconds: 21 },
    ]);
    assert.deepEqual(
      calls.filter(([what]) => what === "captureMosaic"),
      [
        ["captureMosaic", null, 3, false],
        ["captureMosaic", { x: 100, y: 50, width: 200, height: 100 }, 6, true],
        ["captureMosaic", { x: 50, y: 0, width: 50, height: 60 }, 3, true],
        ["captureMosaic", { x: 50, y: 0, width: 50, height: 60 }, 9, true],
      ],
    );
    await assert.rejects(
      call("capture_detail_photo", { x: 1, thickness: 3 }),
      /x, y, width and height together/,
    );
    await assert.rejects(
      workspace().call("capture_detail_photo", { thickness: 3 }),
      /takes the window of Promptline/,
    );
  });

  it("say why nothing was measured with the photo", async () => {
    const said = async (measured: Measured) => {
      const { space, call } = workspace(fakeLaser(true, {}, measured).laser);
      (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
        async () => true;
      return (
        (await call("capture_bed", {
          thickness: 3,
          measure: true,
        })) as unknown as ToolImage
      ).text;
    };
    assert.match(
      await said({ result: "no-piece" }),
      /Nothing was measured: no piece of material lies where the red dot reaches\.$/,
    );
    assert.match(
      await said({
        result: "failed",
        at: [75, 30],
        problem: "lid-open",
        message: "The lid is open.",
      }),
      /Nothing was measured: The lid is open\.$/,
    );
  });

  it("say what the X1 lacks: the window, the pairing, the thickness", async () => {
    await assert.rejects(
      workspace().call("capture_bed", { thickness: 3 }),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      workspace(fakeLaser(false).laser).call("capture_bed", { thickness: 3 }),
      /No X1 is paired yet/,
    );
    await assert.rejects(
      workspace(fakeLaser().laser).call("capture_bed", {}),
      /Give the thickness/,
    );
    await assert.rejects(
      workspace(fakeLaser().laser).call("align_camera", { material: "steel" }),
      /Give the thickness/,
    );
  });

  it("read the bed: nothing yet, then the photo and the zone", async () => {
    const bare = workspace();
    assert.deepEqual(await bare.call("read_bed", { photo: true }), {
      photo: null,
      shown: false,
      kept: false,
      zone: null,
      paired: false,
      c1Paired: false,
    });
    const { call } = workspace(fakeLaser().laser);
    await call("capture_bed", { thickness: 3 });
    const read = await call("read_bed");
    assert.equal(read.paired, true);
    assert.deepEqual(read.photo, {
      camera: "far",
      taken: PHOTO.taken,
      thickness: 3,
      x: 0,
      y: 0,
      width: 615,
      height: 320,
    });
    assert.deepEqual(read.zone, {
      area: 3000,
      outlines: [
        [
          [50, 0],
          [100, 0],
          [100, 60],
          [50, 60],
        ],
      ],
    });
    const image = (await call("read_bed", {
      photo: true,
    })) as unknown as ToolImage;
    assert.equal(image.type, "image/jpeg");
    assert.match(image.text, /"paired":true/);
  });

  it("read a photo of PNG as a PNG", async () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const document: Document = {
      ...createDocument(),
      bed: { shown: false, kept: true, photo: { ...PHOTO, src: png } },
    };
    const image = (await workspace(undefined, document).call("read_bed", {
      photo: true,
    })) as unknown as ToolImage;
    assert.equal(image.type, "image/png");
  });

  it("set the zone from sheets less their margin and from outlines, and clear it", async () => {
    const { space, call } = workspace();
    const set = await call("set_material_zone", {
      rectangles: [
        { x: 10, y: 20, width: 100, height: 50 },
        // Too small for twice the margin: left out.
        { x: 0, y: 0, width: 5, height: 50 },
      ],
      outlines: [
        [
          [200, 0],
          [300, 0],
          [250, 80],
        ],
      ],
    });
    assert.deepEqual(space.history.document.bed?.zone, [
      [
        [13, 23],
        [107, 23],
        [107, 67],
        [13, 67],
      ],
      [
        [200, 0],
        [300, 0],
        [250, 80],
      ],
    ]);
    assert.equal(set.photo, null);
    assert.equal(space.history.document.bed?.shown, true);
    await call("set_material_zone", {
      rectangles: [{ x: 0, y: 0, width: 20, height: 20 }],
      margin: 0,
    });
    assert.deepEqual(space.history.document.bed?.zone, [
      [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ],
    ]);
    const cleared = await call("set_material_zone", { clear: true });
    assert.equal(cleared.zone, null);
    assert.equal(space.history.steps.at(-1)?.label, "Clear the material zone");
    await assert.rejects(
      call("set_material_zone", {
        rectangles: [{ x: 0, y: 0, width: 4, height: 4 }],
      }),
      /larger than twice the margin|wider and taller/,
    );
    // Cleared where there was no bed, the bed is there, without a zone.
    const fresh = workspace();
    await fresh.call("set_material_zone", { clear: true });
    assert.deepEqual(fresh.space.history.document.bed, {
      shown: true,
      kept: false,
    });
  });

  it("show, keep and remove the photo, the zone staying", async () => {
    await assert.rejects(
      workspace().call("set_bed_photo", { shown: false }),
      /no photo of the bed yet/,
    );
    const { space, call } = workspace(fakeLaser().laser);
    await call("capture_bed", { thickness: 3 });
    await call("set_bed_photo", { shown: false, kept: true });
    assert.equal(space.history.document.bed?.shown, false);
    assert.equal(space.history.document.bed?.kept, true);
    await call("set_bed_photo", {});
    assert.equal(space.history.document.bed?.shown, false);
    const removed = await call("set_bed_photo", { remove: true });
    assert.equal(removed.photo, null);
    assert.equal(space.history.document.bed?.photo, undefined);
    assert.deepEqual(space.history.document.bed?.zone, ZONE);
  });

  it("add the test cross on a layer that scores it", async () => {
    const { space, call } = workspace();
    const { id } = (await call("add_test_cross")) as { id: string };
    const document = space.history.document;
    const cross = document.objects[id] as DrawObject & { d: string };
    assert.equal(cross.kind, "path");
    assert.equal(cross.d.match(/M/g)?.length, CROSSES.length * 2);
    const layer = document.layers.find((each) => each.objects.includes(id));
    assert.equal(layer?.process, "score");
    assert.deepEqual(layer?.laser, { power: 15, speed: 200, passes: 1 });
    assert.equal(layer?.name, "Test cross");
  });

  it("align the camera by the thickness of the card", async () => {
    const { laser, calls } = fakeLaser();
    const { call } = workspace(laser);
    assert.deepEqual(await call("align_camera", { thickness: 1.5 }), {
      found: 5,
      of: 5,
      alignment: [67, 33],
      bedZ: -11,
    });
    await call("align_camera", { material: "plywood-3" });
    assert.deepEqual(calls, [
      ["align", 1.5],
      ["align", 3],
    ]);
  });

  it("nest parts only inside the zone of the material", async () => {
    const { space, call } = workspace(undefined, partDocument());
    await call("set_material_zone", { outlines: ZONE });
    const result = await call("nest_objects", { ids: ["p"], gap: 0 });
    assert.equal(result.left, 0);
    const [x, y] = (
      space.history.document.objects.p as DrawObject
    ).transform.slice(4) as [number, number];
    assert.ok(x >= 49.5 && x <= 90.5, `x ${x}`);
    assert.ok(y >= -0.5 && y <= 50.5, `y ${y}`);
  });

  it("tell the agent how the X1 goes", () => {
    assert.match(INSTRUCTIONS, /capture_bed/);
  });

  it("give the photo to the agent as a JPEG through the server", async () => {
    const running = await startMcp({
      history: new History(createDocument()),
      clients: new Map([["secret", "Claude Code"]]),
      changed: () => {},
      laser: fakeLaser().laser,
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer secret" } },
      }),
    );
    const result = await client.callTool({
      name: "capture_bed",
      arguments: { thickness: 3 },
    });
    const [image] = result.content as { type: string; mimeType?: string }[];
    assert.equal(image?.type, "image");
    assert.equal(image?.mimeType, "image/jpeg");
    await client.close();
    await running.close();
  });
});

/** A fake C1, paired or not, whose last scan covers its mat, with a card on it or bare. */
function fakeCutter(paired = true, bare = false): BedCutter {
  return {
    status: () => ({
      paired,
      ip: paired ? "192.168.1.30" : null,
      name: paired ? "C1" : null,
      serial: null,
      busy: false,
    }),
    lastScan: async () => ({
      photo: {
        ...PHOTO,
        width: 304.8,
        height: 304.8,
        camera: "scan",
        thickness: 0,
      },
      zone: bare ? [] : ZONE,
      pieces: bare
        ? []
        : [
            {
              box: { x: 47, y: 0, width: 56, height: 60 },
              area: 3000,
              grey: 215,
              holes: 0,
            },
          ],
    }),
    picture: () => null,
  };
}

describe("the tool of the C1's scan", () => {
  it("puts the last scan under the drawing as one step, and gives it to the agent", async () => {
    const { space, changes, call } = workspace(
      undefined,
      createDocument({ width: 304.8, height: 304.8 }),
      fakeCutter(),
    );
    const image = await call("fetch_c1_scan");
    assert.ok(isToolImage(image));
    assert.equal(image.type, "image/jpeg");
    assert.match(image.text, /The mat of the C1, 304\.8 × 304\.8 mm from 0, 0/);
    assert.match(
      image.text,
      /Material found: .*"grey":215.* 3000 mm² in 1 outline/,
    );
    assert.equal(changes.length, 1);
    assert.equal(space.history.steps.at(-1)?.label, "Fetch the scan of the C1");
    const bed = space.history.document.bed;
    assert.equal(bed?.photo?.camera, "scan");
    assert.equal(bed?.shown, true);
    assert.equal(bed?.zone?.length, 1);
    const read = await call("read_bed");
    assert.equal(read.paired, false);
    assert.equal(read.c1Paired, true);
    assert.equal((read.photo as { camera: string }).camera, "scan");
  });

  it("says when the mat is bare", async () => {
    const image = await workspace(
      undefined,
      undefined,
      fakeCutter(true, true),
    ).call("fetch_c1_scan");
    assert.ok(isToolImage(image));
    assert.match(image.text, /No material found: the mat is bare/);
  });

  it("says what the C1 lacks: the window, the pairing", async () => {
    await assert.rejects(
      workspace().call("fetch_c1_scan"),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      workspace(undefined, undefined, fakeCutter(false)).call("fetch_c1_scan"),
      /No C1 is paired yet/,
    );
    assert.equal(
      (
        await workspace(undefined, undefined, fakeCutter(false)).call(
          "read_bed",
        )
      ).c1Paired,
      false,
    );
  });
});
