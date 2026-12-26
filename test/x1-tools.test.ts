import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { MaterialStore } from "../src/main/material-store.ts";
import { INSTRUCTIONS, startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import {
  type BedCutter,
  type BedLaser,
  type BedPrinter,
  isToolImage,
  type ToolImage,
  type Workspace,
} from "../src/main/mcp/workspace.ts";
import type { Capture, Measured } from "../src/main/x1/laser.ts";
import { CROSSES } from "../src/shared/camera/cross.ts";
import type {
  Bed,
  BedCamera,
  BedHeight,
  BedPhoto,
  BedView,
} from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { NestLook } from "../src/shared/nest-look.ts";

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
/** The last photo of the overview camera, made straight again at another height. */
const STRAIGHT: BedPhoto = { ...PHOTO, x: 2, y: 1, width: 611, height: 318 };
/** Heights that the red dot measured before, at two points: 49.5 mm their mean. */
const HEIGHTS: BedHeight[] = [
  { x: 100, y: 50, height: 49 },
  { x: 300, y: 50, height: 50 },
];

/** A bed of 615 × 320 mm whose heights were measured before, with a photo or without. */
function measuredDocument(photo?: BedPhoto): Document {
  return {
    ...createDocument({ width: 615, height: 320 }),
    bed: {
      shown: true,
      kept: true,
      heights: HEIGHTS,
      ...(photo ? { photo } : {}),
    },
  };
}

/**
 * A fake X1, paired or not, whose photo finds the pieces and zone given, whose photo
 * with its height measures as given once the user lets it, whose red dot measures
 * 49 mm and a hundredth of x at each point, and which still has the last photo of
 * PHOTO.taken to make straight again.
 */
function fakeLaser(
  paired = true,
  capture: Partial<Capture> = {},
  measured: Measured = { result: "no-piece" },
) {
  const calls: unknown[][] = [];
  // Where each measured photo aimed the red dot, in mm on the plate.
  const aims: unknown[] = [];
  /** The photo that the fake X1 takes, made straight for a thickness. */
  const photoOf = (camera: BedCamera, thickness: number): Capture => ({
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
  });
  const laser: BedLaser = {
    status: () => ({
      paired,
      ip: paired ? "192.168.1.20" : null,
      name: paired ? "X1" : null,
      serial: null,
      busy: false,
    }),
    capture: async (camera, thickness, height) => {
      calls.push(
        height === undefined
          ? ["capture", camera, thickness]
          : ["capture", camera, thickness, height],
      );
      return photoOf(camera, thickness);
    },
    // The question sees the photo first, straight at the height given.
    captureMeasured: async (thickness, ask, height, aim) => {
      aims.push(aim);
      const allowed = await ask(photoOf("far", thickness));
      calls.push(
        height === undefined
          ? ["captureMeasured", thickness, allowed]
          : ["captureMeasured", thickness, allowed, height],
      );
      const shot = await laser.capture(
        "far",
        thickness,
        allowed && measured.result === "measured" ? measured.height : height,
      );
      return {
        ...shot,
        measured: allowed ? measured : { result: "declined", at: [75, 30] },
      };
    },
    // Three photos where the user lets the head move; cancelled after one for 9 mm.
    captureMosaic: async (
      area,
      thickness,
      ask,
      progress = () => {},
      height,
    ) => {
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
      calls.push(
        height === undefined
          ? ["captureMosaic", area, thickness, allowed]
          : ["captureMosaic", area, thickness, allowed, height],
      );
      if (!allowed) {
        return { result: "declined" };
      }
      // The detail photo so far, small, after each photo.
      const so = {
        src: "data:image/png;base64,AAAA",
        x: 100,
        y: 50,
        width: 200,
        height: 100,
        taken: "2026-12-14T10:00:00.000Z",
        camera: "near" as const,
        thickness,
      };
      progress(0, 3);
      progress(1, 3, so);
      if (thickness === 9) {
        return { result: "cancelled", done: 1, of: 3 };
      }
      progress(2, 3, so);
      progress(3, 3, so);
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
      return { found: 5, of: 5, off: 0.2, alignment: [67, 33], bedZ: -11 };
    },
    measureHeights: async (points) => {
      calls.push(["measureHeights", points]);
      return points.map(([x]) => 49 + x / 100);
    },
    straightAgain: async (taken, height) => {
      calls.push(["straightAgain", taken, height]);
      return taken === PHOTO.taken
        ? { photo: STRAIGHT, zone: ZONE, pieces: [] }
        : null;
    },
  };
  return { laser, calls, aims };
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
  printer?: BedPrinter,
) {
  const changes: Document[] = [];
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: (changed) => changes.push(changed),
    laser,
    cutter,
    printer,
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
      measure: false,
    })) as unknown as ToolImage;
    assert.ok(isToolImage(result));
    assert.equal(result.type, "image/jpeg");
    assert.deepEqual([...result.image], [...Buffer.from("/9j/4AAQ", "base64")]);
    assert.match(result.text, /^The bed by the far camera, 615 × 320 mm/);
    assert.match(
      result.text,
      /Material found, 1 piece\(s\) in the order that a reader goes, which read_bed and outline_pieces number from 1: \[\{"box"/,
    );
    assert.match(result.text, /3000 mm² in 1 outline/);
    assert.doesNotMatch(result.text, /isn't sure of piece/);
    // Of a photo that only guesses an edge, or a holder, the agent hears what to ask.
    const { laser: other } = fakeLaser();
    const guessed = workspace({
      ...other,
      capture: async (...args) => {
        const capture = await other.capture(...args);
        const [piece] = capture.pieces;
        assert.ok(piece);
        return {
          ...capture,
          pieces: [
            { ...piece, sure: true },
            { ...piece, sure: false, edge: 0.7 },
          ],
          holders: [{ ...piece, sure: false }],
        };
      },
    });
    const unsure = (await guessed.call("capture_bed", {
      thickness: 4,
      measure: false,
    })) as unknown as ToolImage;
    assert.match(
      unsure.text,
      /The photo isn't sure of piece 2 \(sure false, .* ask the user whether the material really ends there/,
    );
    assert.match(unsure.text, /Holder 1 may be only a gleam of light/);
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
      /looks like poplar \(material poplar-6, certainty 0.72; hue 41.5°, chroma 0.21, lightness 0.7, texture 3.9\): a guess/,
    );
    // The zone that was set by hand stays where the photo finds no material, as clear
    // acrylic, and the answer says so; one that was found goes with its photo.
    assert.equal(space.history.document.bed?.zone?.length, 1);
    assert.match(result.text, /stays as it was set by hand/);
    assert.equal(space.history.document.bed?.kept, true);
    const { zoneBy: _zoneBy, ...found } = space.history.document.bed as Bed;
    space.history.commit({
      label: "Find",
      author: { kind: "user" },
      operations: [{ type: "set-bed", bed: found }],
    });
    const next = (await call("capture_bed", {
      camera: "near",
      thickness: 6,
    })) as unknown as ToolImage;
    assert.equal(space.history.document.bed?.zone, undefined);
    assert.doesNotMatch(next.text, /set by hand/);
  });

  it("measure the height with the photo, once the user lets the head move, and keep it with the document", async () => {
    const measured: Measured = {
      result: "measured",
      at: [75, 30],
      height: 49.3,
    };
    const { laser, calls } = fakeLaser(true, {}, measured);
    const { space, call } = workspace(laser);
    // Without a window to ask in, the head never moves.
    const declined = (await call("capture_bed", {
      thickness: 4,
      measure: true,
    })) as unknown as ToolImage;
    assert.match(declined.text, /, made straight for material of 4 mm\. /);
    assert.match(
      declined.text,
      /Nothing was measured: the user didn't let the head move\.$/,
    );
    assert.equal(space.history.document.bed?.photo?.thickness, 4);
    assert.equal(space.history.document.bed?.heights, undefined);
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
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
      /, lying at the height of 49\.3 mm that the red dot measured\. /,
    );
    assert.match(
      result.text,
      /The red dot measured a height of 49\.3 mm at 75, 30 mm on the material, counted from its zero as xTool Studio shows it, and the photo lies at that height now\.$/,
    );
    assert.deepEqual(space.history.document.bed?.heights, [
      { x: 75, y: 30, height: 49.3 },
    ]);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Photograph the bed and measure its height",
    );
    // Neither a thickness nor a material: the height measured before, where nothing
    // is measured, and 3 mm only names the material.
    await call("capture_bed", { measure: true });
    assert.deepEqual(moves, [{ kind: "measure" }, { kind: "measure" }]);
    assert.deepEqual(calls, [
      ["captureMeasured", 4, false],
      ["capture", "far", 4],
      ["captureMeasured", 6, true],
      ["capture", "far", 6, 49.3],
      ["captureMeasured", 3, true, 49.3],
      ["capture", "far", 3, 49.3],
    ]);
    // The close-up camera measures nothing.
    await assert.rejects(
      call("capture_bed", { camera: "near", thickness: 3, measure: true }),
      /The height is measured with a photo of the overview camera, far, only\./,
    );
  });

  it("lay the photos of the overview camera at the heights measured before, the thickness only naming the material", async () => {
    const { laser, calls } = fakeLaser();
    const { space, call } = workspace(laser, measuredDocument());
    // Without a thickness, the height counts, and 3 mm names the material.
    const far = (await call("capture_bed", {
      measure: false,
    })) as unknown as ToolImage;
    assert.match(
      far.text,
      /^The bed by the far camera, 615 × 320 mm from 0, 0, lying at the height of 49\.5 mm that the red dot measured\. /,
    );
    assert.deepEqual(space.history.document.bed?.heights, HEIGHTS);
    assert.equal(space.history.document.bed?.kept, true);
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
    await call("capture_bed", { material: "plywood-6", measure: false });
    // A material that the library lacks is refused with those that it has.
    await assert.rejects(
      call("capture_bed", { material: "unobtainium", measure: false }),
      /The library has no material unobtainium\. Its materials: plywood-3 /,
    );
    // The close camera's photo lies at the heights too.
    const near = (await call("capture_bed", {
      camera: "near",
      thickness: 4,
    })) as unknown as ToolImage;
    assert.match(
      near.text,
      /, lying at the height of 49\.5 mm that the red dot measured\. /,
    );
    assert.deepEqual(space.history.document.bed?.heights, HEIGHTS);
    // Where the user doesn't let the head move, the heights before stay.
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => false;
    const declined = (await call("capture_bed", {
      measure: true,
    })) as unknown as ToolImage;
    assert.match(declined.text, /lying at the height of 49\.5 mm/);
    assert.match(declined.text, /the user didn't let the head move\.$/);
    assert.deepEqual(space.history.document.bed?.heights, HEIGHTS);
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
    assert.deepEqual(calls, [
      ["capture", "far", 3, 49.5],
      ["capture", "far", 6, 49.5],
      ["capture", "near", 4, 49.5],
      ["captureMeasured", 3, false, 49.5],
      ["capture", "far", 3, 49.5],
    ]);
  });

  it("keep the height measured with a photo while the material and the bed stay the same, asking nothing and moving no head", async () => {
    const found: { pieces?: Capture["pieces"] } = {};
    const { laser, calls } = fakeLaser(true, found, {
      result: "measured",
      at: [75, 30],
      height: 49.3,
    });
    const { space, call } = workspace(laser);
    const moves: unknown[] = [];
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove = async (
      move,
    ) => {
      moves.push(move);
      return true;
    };
    // The first photo measures, and the bed keeps what it measured on.
    await call("capture_bed", { thickness: 3 });
    const on = {
      height: 49.3,
      material: null,
      thickness: 3,
      pieces: [{ x: 47, y: 0, width: 56, height: 60 }],
    };
    assert.deepEqual(space.history.document.bed?.measuredOn, on);
    // The same material on the same bed: the photo lies at that height, and nobody is
    // asked.
    const kept = (await call("capture_bed", {
      thickness: 3,
    })) as unknown as ToolImage;
    assert.match(
      kept.text,
      /, lying at the height of 49\.3 mm that the red dot measured\. /,
    );
    assert.match(
      kept.text,
      /\. The red dot measured nothing: the height of 49\.3 mm that it measured before still holds, as the material and the thickness asked for are those that it was measured with, and the 1 piece\(s\) on the photo lie where they lay then, within 2 mm; measure true measures anew\.$/,
    );
    assert.equal(space.history.steps.at(-1)?.label, "Photograph the bed");
    assert.deepEqual(space.history.document.bed?.heights, [
      { x: 75, y: 30, height: 49.3 },
    ]);
    assert.deepEqual(space.history.document.bed?.measuredOn, on);
    // Without a thickness, the one asked for then counts; a piece found a millimetre
    // off lies where it lay.
    found.pieces = [
      {
        box: { x: 48, y: 1, width: 55, height: 60 },
        area: 3000,
        grey: 180,
        holes: 0,
      },
    ];
    await call("capture_bed");
    assert.equal(moves.length, 1);
    // Asked to, the red dot measures all the same.
    const asked = (await call("capture_bed", {
      thickness: 3,
      measure: true,
    })) as unknown as ToolImage;
    assert.match(
      asked.text,
      /\. The red dot was to measure again, not keeping the height of 49\.3 mm measured before, as measure is true\. The red dot measured a height of 49\.3 mm at 75, 30 mm/,
    );
    assert.deepEqual(moves, [{ kind: "measure" }, { kind: "measure" }]);
    assert.deepEqual(calls, [
      ["captureMeasured", 3, true],
      ["capture", "far", 3, 49.3],
      ["captureMeasured", 3, false, 49.3],
      ["capture", "far", 3, 49.3],
      ["captureMeasured", 3, false, 49.3],
      ["capture", "far", 3, 49.3],
      ["captureMeasured", 3, true, 49.3],
      ["capture", "far", 3, 49.3],
    ]);
    assert.deepEqual(space.history.document.bed?.measuredOn?.pieces, [
      { x: 48, y: 1, width: 55, height: 60 },
    ]);
  });

  it("measure the height again where the material or the bed changed, and say why", async () => {
    const found: { pieces?: Capture["pieces"] } = {};
    const { laser, calls } = fakeLaser(true, found, {
      result: "measured",
      at: [75, 30],
      height: 49.3,
    });
    const { space, call } = workspace(laser);
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const why = async (args: Record<string, unknown> = {}) => {
      const { text } = (await call(
        "capture_bed",
        args,
      )) as unknown as ToolImage;
      return /not keeping the height of 49\.3 mm measured before, as ([^.]+)\./.exec(
        text,
      )?.[1];
    };
    const material = (id: string | null) =>
      space.history.commit({
        label: "Material",
        author: { kind: "user" },
        operations: [
          {
            type: "set-material",
            material: id === null ? null : { id, name: "Plywood" },
          },
        ],
      });
    // Nothing measured before: nothing to keep.
    assert.equal(await why(), undefined);
    assert.equal(space.history.document.bed?.measuredOn?.thickness, null);
    assert.equal(
      await why({ thickness: 3 }),
      "the thickness given is 3 mm now, none when it was measured",
    );
    assert.equal(
      await why({ thickness: 4 }),
      "the thickness given is 4 mm now, 3 mm when it was measured",
    );
    material("plywood-4");
    assert.equal(
      await why({ thickness: 4 }),
      "the document's material is plywood-4 now, none when it was measured",
    );
    material(null);
    assert.equal(
      await why({ thickness: 4 }),
      "the document's material is none now, plywood-4 when it was measured",
    );
    // A piece moved 3 mm, and another put beside it.
    const piece = (x: number) => ({
      box: { x, y: 0, width: 56, height: 60 },
      area: 3000,
      grey: 180,
      holes: 0,
    });
    found.pieces = [piece(50)];
    assert.equal(
      await why({ thickness: 4 }),
      "a piece of material lies up to 3 mm from where it lay",
    );
    found.pieces = [piece(50), piece(200)];
    assert.equal(
      await why({ thickness: 4 }),
      "the photo shows 2 piece(s) of material, the one that it was measured with 1",
    );
    // Each of them measured.
    assert.equal(
      calls.filter((each) => each[0] === "captureMeasured" && each[2]).length,
      7,
    );
    // Heights that say nothing of what they were measured on, as those of a file of
    // an older Promptline or of measure_height, are measured again.
    const old = workspace(laser, measuredDocument());
    (old.space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const { text } = (await old.call("capture_bed", {
      thickness: 3,
    })) as unknown as ToolImage;
    assert.match(
      text,
      /not keeping the height of 49\.5 mm measured before, as nothing says which material and bed it was measured on\./,
    );
    const other = workspace(laser, {
      ...measuredDocument(),
      bed: {
        shown: true,
        kept: false,
        heights: HEIGHTS,
        measuredOn: { height: 40, material: null, thickness: 3, pieces: [] },
      },
    });
    (other.space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const again = (await other.call("capture_bed", {
      thickness: 3,
    })) as unknown as ToolImage;
    assert.match(again.text, /as nothing says which material and bed/);
  });

  it("lay their photos at the thickness of the drawing's material where a call names none", async () => {
    const { laser, calls } = fakeLaser();
    const { space, call } = workspace(laser);
    await call("set_material", { material: "poplar-6" });
    await call("capture_bed", { measure: false });
    assert.deepEqual(calls.at(-1), ["capture", "far", 6]);
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const detail = (await call("capture_detail_photo")) as unknown as ToolImage;
    assert.match(detail.text, /made straight for material of 6 mm\./);
    await call("capture_bed", { measure: false, material: "acrylic-3" });
    assert.deepEqual(calls.at(-1), ["capture", "far", 3]);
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
      /^A detail photo by the close camera from 3 photos, 200 × 100 mm from 100, 50, made straight for material of 6 mm\. Material found, 1 piece\(s\)/,
    );
    assert.equal(space.history.document.bed?.photo?.camera, "near");
    assert.equal(space.history.steps.at(-1)?.label, "Take a detail photo");
    // With a window to show it, each photo where it lands, as the bed's photo under
    // the drawing, until the detail photo lies there.
    const looks: (NestLook | null)[] = [];
    (space as { progress?: Workspace["progress"] }).progress = (look) =>
      looks.push(look);
    // Without an area, the largest piece of the zone that the photo found.
    await call("capture_detail_photo", { thickness: 3 });
    assert.deepEqual(
      looks.map((look) =>
        look?.kind === "mosaic"
          ? [look.done, look.of, look.window, look.document.bed?.photo?.src]
          : look,
      ),
      [
        [1, 3, undefined, "data:image/png;base64,AAAA"],
        [2, 3, undefined, "data:image/png;base64,AAAA"],
        [3, 3, undefined, "data:image/png;base64,AAAA"],
        null,
      ],
    );
    assert.equal(
      space.history.document.bed?.photo?.src.startsWith("data:image/jpeg"),
      true,
    );
    looks.length = 0;
    assert.deepEqual(await call("capture_detail_photo", { thickness: 9 }), {
      taken: false,
      why: "The user cancelled it after 1 of 3 photos; the head went home, and the bed photo stays as it was.",
    });
    assert.deepEqual(
      looks.map((look) => look?.kind ?? null),
      ["mosaic", null],
    );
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

  it("keep the heights measured before with a detail photo, which lies at them", async () => {
    const { laser, calls } = fakeLaser();
    const { space, call } = workspace(laser, measuredDocument());
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const result = (await call("capture_detail_photo", {
      thickness: 3,
    })) as unknown as ToolImage;
    assert.match(
      result.text,
      /, lying at the height of 49\.5 mm that the red dot measured\. /,
    );
    assert.equal(space.history.document.bed?.photo?.camera, "near");
    assert.deepEqual(space.history.document.bed?.heights, HEIGHTS);
    assert.deepEqual(calls[0], ["captureMosaic", null, 3, true, 49.5]);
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
      workspace(fakeLaser().laser).call("capture_bed", { measure: false }),
      /Give the thickness/,
    );
    await assert.rejects(
      workspace(fakeLaser().laser).call("align_camera"),
      /Give the thickness/,
    );
    await assert.rejects(
      workspace(fakeLaser().laser).call("align_camera", { material: "steel" }),
      /The library has no material steel/,
    );
  });

  it("switch the live video of the canvas on and off, and say how it stands", async () => {
    const asked: unknown[] = [];
    const { space, call } = workspace(fakeLaser().laser);
    const view = (status: Record<string, unknown>) => {
      (space as { liveView?: unknown }).liveView = async (request: unknown) => {
        asked.push(request);
        return status;
      };
    };
    view({ state: "live", camera: "far" });
    assert.deepEqual(await call("live_view", { on: true }), {
      state: "live",
      camera: "far",
      says: "The live video runs on the canvas, for the user to watch.",
    });
    view({
      state: "elsewhere",
      camera: "near",
      detail: "The laser refused it: 3 busy",
    });
    const elsewhere = await call("live_view", { on: true, camera: "near" });
    assert.match(String(elsewhere.says), /Home Assistant or xTool Studio/);
    assert.equal(elsewhere.detail, "The laser refused it: 3 busy");
    view({ state: "off", camera: null });
    assert.equal(
      (await call("live_view", { on: false })).says,
      "The live view is off.",
    );
    // On the phones too: the answer says how many have their page open.
    view({ state: "live", camera: "far", phones: 2 });
    assert.equal(
      (await call("live_view", { on: true, phone: true })).phones,
      2,
    );
    assert.deepEqual(asked, [
      { camera: "far", on: true },
      { camera: "near", on: true },
      { camera: "far", on: false },
      { camera: "far", on: true, phone: true },
    ]);
    // Without a pairing, nothing to show; without the window, nowhere to show it; off
    // needs no pairing.
    await assert.rejects(
      workspace(fakeLaser(false).laser).call("live_view", { on: true }),
      /No X1 is paired yet/,
    );
    await assert.rejects(
      workspace(fakeLaser().laser).call("live_view", { on: false }),
      /takes the window of Promptline/,
    );
    const states = ["starting", "paused", "unavailable"];
    for (const state of states) {
      view({ state, camera: "far" });
      assert.ok(
        String((await call("live_view", { on: true })).says).length > 20,
      );
    }
  });

  it("measure the height at points once the user lets the head move, as one step", async () => {
    const { laser, calls } = fakeLaser();
    const { space, changes, call } = workspace(laser);
    const declined = {
      measured: false,
      why: "The user didn't let the head move: nothing was measured.",
    };
    // Without a window to ask in, the head never moves.
    assert.deepEqual(
      await call("measure_height", { points: [[100, 50]] }),
      declined,
    );
    const moves: unknown[] = [];
    let allowed = false;
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove = async (
      move,
    ) => {
      moves.push(move);
      return allowed;
    };
    assert.deepEqual(
      await call("measure_height", { points: [[100, 50]] }),
      declined,
    );
    assert.equal(changes.length, 0);
    allowed = true;
    // Without a photo yet, the next one of the overview camera lies at their mean.
    const heights = [
      { x: 100, y: 50, height: 50 },
      { x: 200, y: 50, height: 51 },
      { x: 300, y: 50, height: 52 },
    ];
    assert.deepEqual(
      await call("measure_height", {
        points: [
          [100, 50],
          [200, 50],
          [300, 50],
        ],
      }),
      {
        measured: true,
        heights,
        height: 51,
        spread: 2,
        photo: "The next photo by the overview camera lies at the mean height.",
      },
    );
    assert.deepEqual(space.history.document.bed, {
      shown: true,
      kept: false,
      heights,
    });
    assert.equal(space.history.steps.at(-1)?.label, "Measure the height");
    assert.equal(changes.length, 1);
    // With a photo of the overview camera, it lies at the mean now, made straight again.
    await call("capture_bed", { measure: false });
    const again = await call("measure_height", { points: [[150, 60]] });
    assert.deepEqual(again, {
      measured: true,
      heights: [{ x: 150, y: 60, height: 50.5 }],
      height: 50.5,
      spread: 0,
      photo: "The overview camera's last photo lies at the mean height now.",
    });
    assert.deepEqual(space.history.document.bed, {
      shown: true,
      kept: false,
      photo: STRAIGHT,
      zone: ZONE,
      heights: [{ x: 150, y: 60, height: 50.5 }],
    });
    // A photo of the close camera stays as it is.
    await call("capture_bed", { camera: "near", thickness: 3 });
    const near = await call("measure_height", { points: [[400, 60]] });
    assert.equal(
      near.photo,
      "The next photo by the overview camera lies at the mean height.",
    );
    assert.equal(space.history.document.bed?.photo?.camera, "near");
    assert.deepEqual(space.history.document.bed?.heights, [
      { x: 400, y: 60, height: 53 },
    ]);
    assert.equal(moves.length, 4);
    assert.deepEqual(
      calls.filter(([what]) => what !== "capture"),
      [
        [
          "measureHeights",
          [
            [100, 50],
            [200, 50],
            [300, 50],
          ],
        ],
        ["measureHeights", [[150, 60]]],
        ["straightAgain", PHOTO.taken, 50.5],
        ["measureHeights", [[400, 60]]],
      ],
    );
  });

  it("leave a photo of the overview camera that the X1 no longer has where it lies, kept as before", async () => {
    const older = { ...PHOTO, taken: "2026-12-04T09:00:00.000Z" };
    const { laser, calls } = fakeLaser();
    const { space, call } = workspace(laser, measuredDocument(older));
    (space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    const result = await call("measure_height", { points: [[200, 60]] });
    assert.equal(
      result.photo,
      "The next photo by the overview camera lies at the mean height.",
    );
    assert.deepEqual(space.history.document.bed, {
      shown: true,
      kept: true,
      photo: older,
      heights: [{ x: 200, y: 60, height: 51 }],
    });
    assert.deepEqual(calls.at(-1), ["straightAgain", older.taken, 51]);
  });

  it("say what the red dot lacks: the window, the pairing", async () => {
    await assert.rejects(
      workspace().call("measure_height", { points: [[1, 1]] }),
      /takes the window of Promptline/,
    );
    await assert.rejects(
      workspace(fakeLaser(false).laser).call("measure_height", {
        points: [[1, 1]],
      }),
      /No X1 is paired yet/,
    );
  });

  it("read the bed: nothing yet, then the photo and the zone", async () => {
    const bare = workspace();
    const { version, ...nothing } = await bare.call("read_bed", {
      photo: true,
    });
    assert.match(String(version), /^\w+\.\d+$/);
    assert.deepEqual(nothing, {
      photo: null,
      shown: false,
      found: false,
      kept: false,
      plate: 1,
      zone: null,
      pieces: [],
      holders: [],
      paired: false,
      c1Paired: false,
      o1Paired: false,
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
    const { call } = workspace(undefined, document);
    const image = (await call("read_bed", {
      photo: true,
    })) as unknown as ToolImage;
    assert.equal(image.type, "image/png");
    // Since a version, the photo all the same, and what changed in its words.
    const version = JSON.parse(image.text).version;
    const again = (await call("read_bed", {
      photo: true,
      since: version,
    })) as unknown as ToolImage;
    assert.equal(again.type, "image/png");
    assert.match(again.text, /"unchanged":"The bed is as it was/);
  });

  it("read the bed since a version, the zone straight within half a mm", async () => {
    // A zone found on a photo, whose edge goes up and down by the pixels.
    const document: Document = {
      ...createDocument(),
      bed: {
        shown: false,
        kept: true,
        zone: [
          [
            [0, 0],
            [10, 0.2],
            [20, 0],
            [30, 0.2],
            [40, 0],
            [40, 40],
            [0, 40],
          ],
        ],
      },
    };
    const { call } = workspace(undefined, document);
    const read = (await call("read_bed")) as {
      version: string;
      zone: { outlines: number[][][] };
    };
    assert.deepEqual(read.zone.outlines, [
      [
        [0, 0],
        [40, 0],
        [40, 40],
        [0, 40],
      ],
    ]);
    // Nothing changed: the toggles and the pairs, which are no part of the drawing.
    assert.deepEqual(await call("read_bed", { since: read.version }), {
      version: read.version,
      since: read.version,
      shown: false,
      found: true,
      paired: false,
      c1Paired: false,
      o1Paired: false,
      unchanged: "The bed is as it was at that version.",
    });
    // A new zone: that alone.
    await call("set_material_zone", {
      rectangles: [{ x: 0, y: 0, width: 20, height: 20 }],
      margin: 0,
    });
    const changed = await call("read_bed", { since: read.version });
    assert.deepEqual(
      Object.keys(changed).filter((key) => !key.endsWith("aired")),
      ["version", "since", "shown", "found", "zone"],
    );
    // A version unknown gives all of it.
    const whole = await call("read_bed", { since: "elsewhere.1" });
    assert.match(String(whole.sinceUnknown), /isn't known/);
    assert.deepEqual(whole.pieces, []);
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
    assert.equal(
      (set as { leftOut?: string }).leftOut,
      "Rectangle 2: nothing of it is left within the margin of 3 mm.",
    );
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

  it("show or hide the photo and what was found as the toggles do, keep it, and remove it with all found", async () => {
    // Nothing to show, hide, keep or remove without a photo.
    await assert.rejects(
      workspace().call("set_bed_photo", { shown: false }),
      /no photo or scan under it to show or hide/,
    );
    await assert.rejects(
      workspace().call("set_bed_photo", { found: false }),
      /Nothing was found on the bed to show or hide/,
    );
    await assert.rejects(
      workspace().call("set_bed_photo", { kept: true }),
      /no photo of the bed yet/,
    );
    await assert.rejects(
      workspace().call("set_bed_photo", { remove: true }),
      /no photo or scan under it, and nothing found on one, to remove/,
    );
    const { space, call } = workspace(fakeLaser().laser);
    let view: BedView = { photo: true, found: true };
    (space as { bedView?: Workspace["bedView"] }).bedView = {
      get: () => view,
      set: (changes) => {
        view = { ...view, ...changes };
        return view;
      },
    };
    await call("capture_bed", { thickness: 3, measure: false });
    const steps = space.history.steps.length;
    // The toggles of the status bar: no step, nothing of the drawing changes.
    const hidden = await call("set_bed_photo", { shown: false, found: false });
    assert.deepEqual(view, { photo: false, found: false });
    assert.equal(hidden.shown, false);
    assert.equal(hidden.found, false);
    assert.equal(space.history.steps.length, steps);
    assert.equal(space.history.document.bed?.shown, true);
    const kept = await call("set_bed_photo", { kept: true, shown: true });
    assert.equal(space.history.document.bed?.kept, true);
    assert.deepEqual([kept.shown, kept.found], [true, false]);
    assert.equal(space.history.steps.at(-1)?.label, "Change the bed photo");
    await call("set_bed_photo", { found: true });
    assert.deepEqual(view, { photo: true, found: true });
    // Nothing given reads the bed as it is, in short: read_bed gives the outlines.
    const brief = await call("set_bed_photo", {});
    const read = (await call("read_bed")) as {
      zone: { area: number };
      pieces: unknown[];
      holders: unknown[];
    };
    assert.equal(brief.kept, true);
    assert.deepEqual(
      {
        zone: brief.zone,
        pieces: brief.pieces,
        holders: brief.holders,
        keptFree: brief.keptFree,
      },
      {
        zone: { area: read.zone.area, outlines: ZONE.length },
        pieces: read.pieces.length,
        holders: read.holders.length,
        keptFree: 0,
      },
    );
    assert.ok(JSON.stringify(brief).length < 1_000);
    // Remove alone takes the photo and all that was found on it, as one step.
    for (const more of [
      { shown: true },
      { found: false },
      { kept: false },
      { plate: 1 },
    ]) {
      await assert.rejects(
        call("set_bed_photo", { remove: true, ...more }),
        /give remove alone/,
      );
    }
    const removed = await call("set_bed_photo", { remove: true });
    assert.equal(removed.photo, null);
    assert.equal(removed.zone, null);
    assert.equal(removed.pieces, 0);
    assert.equal(space.history.document.bed === undefined, true);
    assert.equal(space.history.steps.at(-1)?.label, "Remove the bed photo");
    // Undo brings it back, with what was found on it.
    space.history.undo();
    assert.deepEqual(space.history.document.bed?.zone, ZONE);
    assert.ok(space.history.document.bed?.photo);
    // Without the toggles, as a client of the tools alone, they show all and stay.
    const bare = workspace(fakeLaser().laser);
    await bare.call("capture_bed", { thickness: 3, measure: false });
    assert.deepEqual(
      [
        (await bare.call("read_bed")).shown,
        (await bare.call("read_bed")).found,
      ],
      [true, true],
    );
    await assert.rejects(
      bare.call("set_bed_photo", { shown: false }),
      /toggles of the status bar aren't available here/,
    );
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
      off: 0.2,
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
  const cutter: BedCutter = {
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
    // A new scan says its first step, then gives the last scan once the user agreed.
    scan: async (confirm, progress) => {
      progress({ step: "check", done: 0, of: 3 });
      return (await confirm()) ? cutter.lastScan() : null;
    },
  };
  return cutter;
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

  it("scans the mat anew where asked, once the user agreed, and shows its steps", async () => {
    const { space, changes, call } = workspace(
      undefined,
      createDocument({ width: 304.8, height: 304.8 }),
      fakeCutter(),
    );
    assert.deepEqual(await call("fetch_c1_scan", { start: true }), {
      scanned: false,
      why: "The user didn't let the C1 scan: the scan under the drawing stays as it was.",
    });
    assert.equal(changes.length, 0);
    const shown: unknown[] = [];
    const agreed = {
      ...space,
      confirmMove: async () => true,
      scanProgress: (device: string, progress: unknown) => {
        shown.push([device, progress]);
      },
    };
    const tool = TOOLS.find((each) => each.name === "fetch_c1_scan");
    const image = await tool?.run(agreed, { start: true } as never);
    assert.ok(isToolImage(image));
    assert.match(image.text, /scanned just now/);
    assert.deepEqual(shown, [
      ["c1", { step: "check", done: 0, of: 3 }],
      ["c1", null],
    ]);
    assert.equal(space.history.steps.at(-1)?.label, "Scan the mat of the C1");
  });
});

/** A fake O1, paired or not, whose last scan in xTool Studio is of a board, with a card on it or bare. */
function fakePrinter(
  board: "o1" | "o1-small",
  paired = true,
  bare = false,
): BedPrinter {
  const printer: BedPrinter = {
    status: () => ({
      paired,
      ip: paired ? "192.168.1.40" : null,
      name: paired ? "xTool O1" : null,
      serial: paired ? "O" : null,
      busy: false,
    }),
    lastScan: async () => ({
      photo: {
        ...PHOTO,
        width: 330,
        height: board === "o1" ? 420 : 122,
        camera: "board",
        thickness: 0,
      },
      zone: bare ? [] : ZONE,
      pieces: bare
        ? []
        : [
            {
              box: { x: 132, y: 26, width: 50, height: 70 },
              area: 3500,
              grey: 235,
              holes: 0,
            },
          ],
      board,
    }),
    // A new scan asks for its board, says a step, and gives the scan once the user agreed.
    scanBoard: async (confirm, progress) => {
      progress({ step: "home", done: 0, of: 5 });
      return (await confirm(board)) ? await printer.lastScan() : null;
    },
  };
  return printer;
}

describe("the tool of the O1's scan", () => {
  it("puts xTool Studio's last scan under the drawing as one step, the artboard its board, paired or not", async () => {
    const { space, changes, call } = workspace(
      undefined,
      undefined,
      undefined,
      fakePrinter("o1-small", false),
    );
    const image = await call("fetch_o1_scan");
    assert.ok(isToolImage(image));
    assert.match(
      image.text,
      /^The small board of the O1 \(machine o1-small\), 330 × 122 mm from 0, 0, scanned at/,
    );
    assert.match(
      image.text,
      /Material found: .*"grey":235.* 3000 mm² in 1 outline/,
    );
    assert.equal(changes.length, 1);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Fetch the scan of the O1's board",
    );
    const { artboard, bed } = space.history.document;
    assert.deepEqual(artboard, {
      width: 330,
      height: 122,
      machine: "o1-small",
    });
    assert.equal(bed?.photo?.camera, "board");
    assert.equal((await call("read_bed")).o1Paired, false);
    const large = await workspace(
      undefined,
      undefined,
      undefined,
      fakePrinter("o1", true, true),
    ).call("fetch_o1_scan");
    assert.ok(isToolImage(large));
    assert.match(large.text, /^The large board of the O1 \(machine o1\)/);
    assert.match(large.text, /No material found: the board is bare/);
    await assert.rejects(
      workspace().call("fetch_o1_scan"),
      /reads xTool Studio's scans of the O1/,
    );
    assert.equal((await workspace().call("read_bed")).o1Paired, false);
  });

  it("scans the board anew where asked, once the user agreed, and shows its steps", async () => {
    const { space, changes, call } = workspace(
      undefined,
      undefined,
      undefined,
      fakePrinter("o1"),
    );
    // No window to ask in: the O1 doesn't move.
    assert.deepEqual(await call("fetch_o1_scan", { start: true }), {
      scanned: false,
      why: "The user didn't let the O1 scan its board: the scan under the drawing stays as it was.",
    });
    assert.equal(changes.length, 0);
    const asked: unknown[] = [];
    const shown: unknown[] = [];
    const agreed = {
      ...space,
      confirmMove: async (move: unknown) => {
        asked.push(move);
        return true;
      },
      scanProgress: (device: string, progress: unknown) => {
        shown.push([device, progress]);
      },
    };
    const tool = TOOLS.find((each) => each.name === "fetch_o1_scan");
    const image = await tool?.run(agreed, { start: true } as never);
    assert.ok(isToolImage(image));
    assert.match(image.text, /^The large board of the O1 \(machine o1\)/);
    assert.deepEqual(asked, [{ kind: "o1-scan", board: "o1" }]);
    assert.deepEqual(shown, [
      ["o1", { step: "home", done: 0, of: 5 }],
      ["o1", null],
    ]);
    assert.equal(space.history.steps.at(-1)?.label, "Scan the O1's board");
    await assert.rejects(
      workspace(undefined, undefined, undefined, fakePrinter("o1", false)).call(
        "fetch_o1_scan",
        { start: true },
      ),
      /No O1 is paired yet/,
    );
  });
});

describe("the tools of the bed with the user's library", () => {
  it("take the thickness of the user's material, and name it where its example photos suggest it", async () => {
    const { laser, calls } = fakeLaser(true, {
      zone: [],
      pieces: [],
      material: {
        kind: "sample",
        material: "own-felt",
        name: { en: "Felt", de: "Filz" },
        certainty: 0.9,
        surface: { hue: 130, chroma: 0.3, lightness: 0.4, texture: 5 },
      },
    });
    const materials = new MaterialStore(null);
    materials.add("Felt", {
      thickness: 4,
      laser: { "engrave-vector": { power: 12, speed: 200, passes: 1 } },
    });
    const space: Workspace = {
      history: new History(createDocument({ width: 615, height: 320 })),
      client: "Test agent",
      changed: () => {},
      laser,
      materials,
    };
    const capture = TOOLS.find((each) => each.name === "capture_bed");
    const result = (await capture?.run(space, {
      camera: "near",
      material: "own-felt",
    } as never)) as ToolImage;
    assert.deepEqual(calls, [["capture", "near", 4]]);
    assert.match(
      result.text,
      /looks like the user's material Felt, by its example photos \(material own-felt, certainty 0.9;/,
    );
  });
});

describe("the bed under any plate, from the chat", () => {
  /** Three plates of the X1's bed, the window showing the third. */
  function plated(laser = fakeLaser().laser) {
    const document = applyAll(createDocument({ width: 615, height: 320 }), [
      { type: "set-plates", plates: 3 },
    ]).document;
    const made = workspace(laser, document, fakeCutter());
    (made.space as { shownPlate?: () => number }).shownPlate = () => 2;
    (made.space as { confirmMove?: Workspace["confirmMove"] }).confirmMove =
      async () => true;
    return made;
  }
  // The plates of the X1's 615 mm lie 60 mm apart, a tenth of their width.
  const STRIDE = 675;

  it("lays a photo under the plate shown and reads it where it lies", async () => {
    const { space, call } = plated();
    await call("capture_bed", { thickness: 3 });
    assert.equal(space.history.document.bed?.plate, 2);
    const read = await call("read_bed");
    assert.equal(read.plate, 3);
    assert.deepEqual(
      (read.zone as { outlines: number[][][] }).outlines[0]?.[0],
      [50 + 2 * STRIDE, 0],
    );
    assert.equal((read.photo as { x: number }).x, PHOTO.x + 2 * STRIDE);
    // The photo goes under another plate, and stays there when it is kept.
    await call("set_bed_photo", { plate: 1 });
    assert.equal(space.history.document.bed?.plate, undefined);
    await call("set_bed_photo", { plate: 2 });
    await call("set_bed_photo", { kept: true });
    assert.equal(space.history.document.bed?.plate, 1);
    await assert.rejects(
      call("set_bed_photo", { plate: 4 }),
      /There is no plate 4: the drawing takes 3/,
    );
  });

  it("measures with a photo of the overview camera, aimed at the middle of the design on the plate shown", async () => {
    const { laser, calls, aims } = fakeLaser(
      true,
      {},
      {
        result: "measured",
        at: [100, 40],
        height: 49.4,
      },
    );
    const { space, call } = plated(laser);
    // Nothing on the plate shown: the middle of the largest piece counts.
    await call("capture_bed", { thickness: 3 });
    await call("add_shape", {
      kind: "rect",
      x: 2 * STRIDE + 80,
      y: 20,
      width: 40,
      height: 40,
    });
    // The same material on the same bed measures again only where asked to.
    await call("capture_bed", { thickness: 3, measure: true });
    assert.deepEqual(aims, [null, [100, 40]]);
    assert.deepEqual(
      calls.filter((each) => each[0] === "captureMeasured"),
      [
        ["captureMeasured", 3, true],
        ["captureMeasured", 3, true, 49.4],
      ],
    );
    assert.deepEqual(space.history.document.bed?.heights, [
      { x: 100, y: 40, height: 49.4 },
    ]);
    // The close camera measures nothing.
    await call("capture_bed", { camera: "near", thickness: 3 });
    assert.equal(aims.length, 2);
  });

  it("sets the zone, measures and takes a detail photo on the plate of their places", async () => {
    const { laser, calls } = fakeLaser();
    const { space, call } = plated(laser);
    await call("set_material_zone", {
      rectangles: [{ x: STRIDE + 10, y: 10, width: 100, height: 50 }],
    });
    const bed = space.history.document.bed;
    assert.equal(bed?.plate, 1);
    assert.deepEqual(bed?.zone?.[0]?.[0], [13, 13]);
    // Heights without a photo, at points on the third plate.
    await call("measure_height", { points: [[2 * STRIDE + 100, 50]] });
    assert.deepEqual(calls.at(-1), ["measureHeights", [[100, 50]]]);
    assert.equal(space.history.document.bed?.plate, 2);
    assert.deepEqual(space.history.document.bed?.heights?.[0]?.x, 100);
    await call("capture_detail_photo", {
      x: STRIDE + 100,
      y: 50,
      width: 200,
      height: 100,
      thickness: 3,
    });
    assert.deepEqual(
      (calls.find((each) => each[0] === "captureMosaic") as unknown[])[1],
      { x: 100, y: 50, width: 200, height: 100 },
    );
    assert.equal(space.history.document.bed?.plate, 1);
    // Without an area, under the plate shown.
    await call("capture_detail_photo", { thickness: 3 });
    assert.equal(space.history.document.bed?.plate, 2);
    // Measured again on the first plate, the photo made straight goes with them.
    await call("capture_bed", { thickness: 3 });
    await call("measure_height", { points: [[100, 50]] });
    assert.equal(space.history.document.bed?.photo?.camera, "far");
    assert.equal(space.history.document.bed?.plate, undefined);
  });

  it("cuts around the print where the scan lies", async () => {
    const { space, call } = plated();
    await call("cut_scan", {});
    assert.equal(space.history.document.bed?.plate, 2);
    await call("set_bed_photo", { plate: 2 });
    await call("cut_scan", { fetch: false });
    assert.equal(space.history.document.bed?.plate, 1);
  });
});
