import assert from "node:assert/strict";
import { readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  ANIMATION_PIXELS,
  APART_VIEW,
  type CapturedView,
  captureView,
  gifOf,
  keptView,
  madeView,
  ORBIT_PIXELS,
  PICTURE_PIXELS,
  takeView,
  type ViewPart,
  viewMemo,
} from "../src/main/solidcraft/views.ts";
import {
  aimAt,
  radiusOf,
  unionOf,
  type WorldBox,
} from "../src/shared/solid/aim.ts";
import {
  LOOK_ANGLES,
  type Look,
  VIEW_ROOM,
  type ViewRequest,
} from "../src/shared/solid/views.ts";
import { fakeCodec, fakeLink, windowShot } from "./solidcraft-fakes.ts";
import { tempFolder } from "./temp.ts";

/** The parts of the box, as the views show them. */
const PARTS: readonly ViewPart[] = [
  { body: "Bottom", canvases: [] },
  { body: "Front", canvases: ["Front marks 1", "Front marks 2"] },
  { body: "Lid", canvases: [] },
];

/** A picture of the model as it stands, from the front corner. */
const STILL: ViewRequest = {
  look: "front-right",
  pose: {},
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
};

/** The size of the fake window, in pixels. */
const WIDTH = 64;
const HEIGHT = 48;

/**
 * SolidCraft's window as the views drive it: its presentation and its grid as toggles
 * that say how they are after each, the agent's pointer, the folders and the bodies it
 * shows, an exploded view, the joints, and the camera. A screenshot shows the model as
 * a box that goes right as the camera turns and grows as the lid opens, none where the
 * bodies are hidden. Steps named in `fails` fail.
 */
function solidWindow(
  options: {
    clean?: boolean;
    grid?: boolean;
    cursor?: boolean;
    exploded?: boolean;
    fov?: boolean;
    /** Whether the bodies show in a screenshot at all, so that nothing differs. */
    model?: boolean;
    fails?: readonly string[];
    /** A screenshot that gives no picture, by its count from 1. */
    blank?: number;
    /** The boxes of the bodies, as SolidCraft measures them; none where it measures nothing. */
    measured?: Readonly<Record<string, WorldBox>>;
    /** Whether a screenshot shows each body of the parts that shows as a slice of the model. */
    parted?: boolean;
    /** Whether it shows or hides only one body at a time. */
    alone?: boolean;
  } = {},
) {
  const state = {
    clean: options.clean ?? false,
    grid: options.grid ?? true,
    cursor: options.cursor ?? true,
    exploded: options.exploded ?? true,
    hidden: new Set<string>(),
    /** The pictures hidden, by their names. */
    pictures: new Set<string>(),
    /** How opaque each body shows, in percent, where a view set it. */
    opacity: {} as Record<string, number>,
    pose: {} as Record<string, number>,
    yaw: 0,
    shots: 0,
    /** What each screenshot hid: the bodies and the pictures hidden, by their names. */
    seen: [] as string[][],
    /** How the window stood at each screenshot: its joints, its camera, its grid and its bars. */
    stood: [] as {
      pose: Record<string, number>;
      yaw: number;
      grid: boolean;
      clean: boolean;
    }[],
  };
  const fails = new Set(options.fails ?? []);
  const fail = (step: string) => {
    if (fails.has(step)) {
      throw new Error(`${step} failed`);
    }
  };
  const toggle =
    (key: "clean" | "grid", step: string) =>
    (args: Readonly<Record<string, unknown>>) => {
      fail(step);
      state[key] = typeof args.on === "boolean" ? args.on : !state[key];
      return { on: state[key] };
    };
  const fake = fakeLink({
    agent_cursor: (args) => {
      fail("agent_cursor");
      if (typeof args.show === "boolean") {
        state.cursor = args.show;
      }
      return { show: state.cursor };
    },
    "tab.window.clean": toggle("clean", "tab.window.clean"),
    "view.grid": toggle("grid", "view.grid"),
    "browser.visibility": (args) => {
      fail("browser.visibility");
      if (
        options.alone &&
        ((args.items as string[] | undefined)?.length ?? 0) > 1
      ) {
        throw new Error("One body at a time.");
      }
      const names = [
        ...((args.items as string[] | undefined) ?? []),
        ...(typeof args.folder === "string" ? [args.folder] : []),
      ];
      for (const name of names) {
        if (args.visible) {
          state.hidden.delete(name);
        } else {
          state.hidden.add(name);
        }
      }
      return null;
    },
    "canvas.edit": (args) => {
      fail("canvas.edit");
      if (args.visible) {
        state.pictures.delete(args.canvas as string);
      } else {
        state.pictures.add(args.canvas as string);
      }
      return null;
    },
    "inspect.measure": () => {
      fail("inspect.measure");
      return options.measured
        ? {
            bodies: Object.entries(options.measured).map(([name, bbox]) => ({
              name,
              bbox,
            })),
          }
        : null;
    },
    "browser.opacity": (args) => {
      fail("browser.opacity");
      for (const body of args.bodies as string[]) {
        state.opacity[body] = args.percent as number;
      }
      return null;
    },
    "explode.show": (args) => {
      if (args.view !== undefined && !state.exploded) {
        throw new Error(`No exploded view is named ${String(args.view)}.`);
      }
      return null;
    },
    "explode.create": (args) => {
      if (args.moves !== undefined) {
        fail("explode.moves");
      }
      state.exploded = true;
      return null;
    },
    batch: (args) => {
      const commands = args.commands as {
        command: string;
        params: Record<string, unknown>;
      }[];
      // All or nothing, as SolidCraft's batch.
      for (const { command } of commands) {
        fail(command);
      }
      for (const { command, params } of commands) {
        if (command === "canvas.edit") {
          if (params.visible) {
            state.pictures.delete(params.canvas as string);
          } else {
            state.pictures.add(params.canvas as string);
          }
        } else {
          assert.equal(command, "joint.drive");
          state.pose[params.joint as string] = params.value as number;
        }
      }
      return null;
    },
    "view.apply": (args) => {
      if (args.camera) {
        state.yaw = (args.camera as { yaw: number }).yaw;
        return { camera: args.camera };
      }
      const lid = state.pose.Lid ?? 0;
      return {
        camera: {
          target: [50, 30, 20 + lid / 10],
          yaw: 0.3,
          pitch: 0.4,
          distance: 300 + lid,
          ...(options.fov === false ? {} : { fov: 0.7 }),
        },
      };
    },
    screenshot: () => {
      state.shots += 1;
      state.stood.push({
        pose: { ...state.pose },
        yaw: state.yaw,
        grid: state.grid,
        clean: state.clean,
      });
      state.seen.push(
        [...state.hidden, ...state.pictures]
          .filter((name) => name !== "joints" && name !== "origin")
          .sort(),
      );
      if (state.shots === options.blank) {
        return { pictures: [] };
      }
      const turn = Math.round((state.yaw - LOOK_ANGLES["front-right"][0]) * 2);
      const lid = Math.round((state.pose.Lid ?? 0) / 20);
      // Where the window shows its bodies each alone: a slice of the model for each.
      const slices = PARTS.flatMap((part, at) =>
        state.hidden.has(part.body)
          ? []
          : [{ x: 20 + turn + at * 5, y: 10, width: 5, height: 12 + lid }],
      );
      return {
        pictures: [
          windowShot(
            WIDTH,
            HEIGHT,
            state.hidden.has("bodies") || options.model === false
              ? []
              : options.parted && slices.length < PARTS.length
                ? slices
                : [{ x: 20 + turn, y: 10, width: 16, height: 12 + lid }],
          ),
        ],
      };
    },
  });
  return { ...fake, state };
}

/** What the fake JPEG says of the frame that it was made of. */
function jpegOf(bytes: Uint8Array): {
  quality: number;
  width: number;
  height: number;
  made: string[];
} {
  return JSON.parse(Buffer.from(bytes).toString("utf8"));
}

/** The steps asked of a kind, with their arguments. */
function stepsOf(
  asked: readonly { tool: string; args: unknown }[],
  tool: string,
) {
  return asked.filter((each) => each.tool === tool).map((each) => each.args);
}

/** A frame of a GIF: its delay, how it is disposed, its clear index, and its pixels as indices. */
interface GifFrame {
  readonly delay: number;
  readonly dispose: number;
  readonly transparent: number | null;
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

/** The pixels of LZW data of a GIF, as indices into its colours. */
function lzw(minimum: number, data: Uint8Array, count: number): Uint8Array {
  const clear = 1 << minimum;
  let size = minimum + 1;
  let table: number[][] = [];
  const reset = () => {
    table = Array.from({ length: clear + 2 }, (_, at) => [at]);
    size = minimum + 1;
  };
  reset();
  const out: number[] = [];
  let before: number[] | null = null;
  let bit = 0;
  while (bit + size <= data.length * 8 && out.length < count) {
    let code = 0;
    for (let at = 0; at < size; at += 1, bit += 1) {
      code |= (((data[bit >> 3] as number) >> (bit & 7)) & 1) << at;
    }
    if (code === clear) {
      reset();
      before = null;
      continue;
    }
    if (code === clear + 1) {
      break;
    }
    const entry: number[] =
      table[code] ??
      (before ? [...before, before[0] as number] : ([] as number[]));
    out.push(...entry);
    if (before) {
      table.push([...before, entry[0] as number]);
      if (table.length === 1 << size && size < 12) {
        size += 1;
      }
    }
    before = entry;
  }
  return Uint8Array.from(out.slice(0, count));
}

/** The frames of a GIF that gifenc wrote, read back. */
function readGif(bytes: Uint8Array): {
  width: number;
  height: number;
  /** Its colours, red, green and blue each. */
  palette: number[][];
  /** Whether it plays round and round, without an end. */
  loops: boolean;
  frames: GifFrame[];
} {
  const word = (at: number) =>
    (bytes[at] as number) | ((bytes[at + 1] as number) << 8);
  assert.equal(Buffer.from(bytes.subarray(0, 6)).toString("latin1"), "GIF89a");
  const width = word(6);
  const height = word(8);
  const fields = bytes[10] as number;
  const colours = 2 ** ((fields & 7) + 1);
  const palette = Array.from({ length: colours }, (_, colour) => [
    ...bytes.subarray(13 + colour * 3, 16 + colour * 3),
  ]);
  let at = 13 + (fields & 0x80 ? colours * 3 : 0);
  const frames: GifFrame[] = [];
  let control = { delay: 0, dispose: 0, transparent: null as number | null };
  let loops = false;
  let ended = false;
  const blocks = () => {
    const parts: number[] = [];
    while (bytes[at] !== 0) {
      const length = bytes[at] as number;
      parts.push(...bytes.subarray(at + 1, at + 1 + length));
      at += length + 1;
    }
    at += 1;
    return Uint8Array.from(parts);
  };
  while (at < bytes.length) {
    const kind = bytes[at];
    if (kind === 0x3b) {
      ended = true;
      break;
    }
    if (kind === 0x21) {
      const label = bytes[at + 1];
      at += 2;
      const data = blocks();
      if (label === 0xf9) {
        const packed = data[0] as number;
        control = {
          delay: (data[1] as number) | ((data[2] as number) << 8),
          dispose: (packed >> 2) & 7,
          transparent: packed & 1 ? (data[3] as number) : null,
        };
      } else if (label === 0xff) {
        // How often it plays again, in two bytes after a 1: 0 for always.
        loops =
          Buffer.from(data.subarray(0, 8)).toString() === "NETSCAPE" &&
          data[11] === 1 &&
          data[12] === 0 &&
          data[13] === 0;
      }
      continue;
    }
    assert.equal(kind, 0x2c);
    const frameWidth = word(at + 5);
    const frameHeight = word(at + 7);
    at += 10;
    const minimum = bytes[at] as number;
    at += 1;
    const pixels = lzw(minimum, blocks(), frameWidth * frameHeight);
    frames.push({
      ...control,
      width: frameWidth,
      height: frameHeight,
      pixels,
    });
  }
  assert.ok(ended, "The GIF has no end.");
  return { width, height, palette, loops, frames };
}

/** Pixels of a picture of a size, red, green, blue and alpha, each of one colour unless set. */
function pixels(
  count: number,
  colour: readonly number[],
  set: Readonly<Record<number, readonly number[]>> = {},
): Uint8Array {
  const all = new Uint8Array(count * 4);
  for (let at = 0; at < count; at += 1) {
    all.set(set[at] ?? colour, at * 4);
  }
  return all;
}

describe("a GIF of frames", () => {
  it("plays round and round, each frame as long as it shows, and leaves clear what stays", () => {
    const red = [220, 30, 30, 255];
    const blue = [30, 30, 220, 255];
    const first = pixels(8, red);
    const second = pixels(8, red, { 0: blue, 5: blue });
    const gif = readGif(
      gifOf(
        [
          { pixels: first, time: 600 },
          { pixels: second, time: 170 },
          { pixels: second, time: 1500 },
        ],
        4,
        2,
      ),
    );
    assert.equal(gif.width, 4);
    assert.equal(gif.height, 2);
    assert.equal(gif.loops, true);
    const [one, two, three] = gif.frames;
    assert.ok(one && two && three);
    // The first frame is whole, without a clear colour.
    assert.equal(one.transparent, null);
    assert.equal(one.delay, 60);
    const redIndex = one.pixels[0] as number;
    assert.deepEqual([...one.pixels], Array(8).fill(redIndex));
    // The second keeps only the two pixels that changed; the rest is clear, over the first.
    const clear = two.transparent as number;
    assert.notEqual(clear, redIndex);
    assert.equal(two.dispose, 1);
    assert.equal(two.delay, 17);
    const blueIndex = two.pixels[0] as number;
    assert.notEqual(blueIndex, redIndex);
    assert.notEqual(blueIndex, clear);
    assert.deepEqual(
      [...two.pixels],
      [blueIndex, clear, clear, clear, clear, blueIndex, clear, clear],
    );
    // The third changes nothing: all of it clear, the longest rest of all.
    assert.deepEqual([...three.pixels], Array(8).fill(clear));
    assert.equal(three.transparent, clear);
    assert.equal(three.delay, 150);
  });

  it("takes a single frame", () => {
    const gif = readGif(
      gifOf([{ pixels: pixels(4, [0, 128, 0, 255]), time: 600 }], 2, 2),
    );
    assert.equal(gif.frames.length, 1);
    assert.equal(gif.frames[0]?.transparent, null);
  });
});

describe("a view of the model in SolidCraft's window", () => {
  it("takes a picture from the front corner, the model cut out of the window, and puts all back", async () => {
    const window = solidWindow();
    const view = await captureView(window.link, fakeCodec, STILL, PARTS);
    assert.equal(view.kind, "picture");
    assert.equal(view.frames, 1);
    assert.equal(view.bytes, view.still);
    // The model's box of 16 × 12 pixels at 20, 10, with a margin of 9 pixels round it.
    assert.deepEqual(jpegOf(view.still), {
      quality: 90,
      width: 34,
      height: 30,
      made: ["crop 11,1 34x30", "resize 34x30"],
    });
    const camera = {
      target: [50, 30, 20],
      yaw: LOOK_ANGLES["front-right"][0],
      pitch: LOOK_ANGLES["front-right"][1],
      distance: 300 * VIEW_ROOM,
      fov: 0.7,
    };
    assert.deepEqual(window.asked, [
      // The pointer of the agent, hidden; the window clean, as a toggle tells.
      { tool: "agent_cursor", args: {} },
      { tool: "agent_cursor", args: { show: false } },
      { tool: "tab.window.clean", args: { window: 0 } },
      {
        tool: "browser.visibility",
        args: { visible: false, folder: "joints" },
      },
      {
        tool: "browser.visibility",
        args: { visible: false, folder: "origin" },
      },
      // SolidCraft's fit of the look, then the camera of the view from it.
      { tool: "view.apply", args: { view: "iso" } },
      { tool: "view.apply", args: { camera } },
      { tool: "screenshot", args: {} },
      // The window without the model, from the same camera.
      {
        tool: "browser.visibility",
        args: { visible: false, folder: "bodies" },
      },
      { tool: "view.apply", args: { camera } },
      { tool: "screenshot", args: {} },
      { tool: "browser.visibility", args: { visible: true, folder: "bodies" } },
      // All as it was.
      { tool: "browser.visibility", args: { visible: true, folder: "joints" } },
      { tool: "browser.visibility", args: { visible: true, folder: "origin" } },
      { tool: "tab.window.clean", args: { window: 0, on: false } },
      { tool: "agent_cursor", args: { show: true } },
    ]);
    assert.equal(window.state.clean, false);
    assert.equal(window.state.cursor, true);
    assert.deepEqual([...window.state.hidden], []);
  });

  it("moves the joints frame by frame into a GIF, its camera far enough for every pose, and sets them back", async () => {
    // A window that is clean already, without the field of view in its camera.
    const window = solidWindow({ clean: true, fov: false });
    const view = await captureView(
      window.link,
      fakeCodec,
      {
        ...STILL,
        look: "top",
        pose: { Latch: 5 },
        moves: [{ Lid: 110 }],
        seconds: 0.5,
      },
      PARTS,
    );
    // The first frame, then six of the move of half a second.
    assert.equal(view.kind, "animation");
    assert.equal(view.frames, 7);
    assert.equal(
      Buffer.from(view.bytes.subarray(0, 6)).toString("latin1"),
      "GIF89a",
    );
    // The camera stands where the model has room at its start, its middle and its end.
    const fits = stepsOf(window.asked, "view.apply").filter(
      (args) => (args as { view?: string }).view,
    );
    assert.deepEqual(fits, [{ view: "top" }, { view: "top" }, { view: "top" }]);
    const [camera] = stepsOf(window.asked, "view.apply").filter(
      (args) => (args as { camera?: unknown }).camera,
    ) as { camera: { target: number[]; distance: number; fov: number } }[];
    assert.equal(camera?.camera.fov, 0);
    // The lid at 0, 55 and 110°: the middle of the three targets, and the farthest fit
    // with room, and as far again as a target lies from that middle.
    assert.equal(camera?.camera.target[2], 25.5);
    assert.equal(camera?.camera.distance, 410 * VIEW_ROOM + 5.5);
    // Each frame drives the joints in one batch, quietly, the lid where it was built
    // before it moves; at the end both go back to 0.
    const batches = stepsOf(window.asked, "batch") as {
      commands: { params: { joint: string; value: number } }[];
    }[];
    assert.deepEqual(batches[0]?.commands, [
      {
        command: "joint.drive",
        params: { joint: "Latch", value: 5, quiet: true },
      },
      {
        command: "joint.drive",
        params: { joint: "Lid", value: 0, quiet: true },
      },
    ]);
    assert.deepEqual(
      batches.at(-1)?.commands.map((each) => each.params),
      [
        { joint: "Latch", value: 0, quiet: true },
        { joint: "Lid", value: 0, quiet: true },
      ],
    );
    assert.deepEqual(window.state.pose, { Latch: 0, Lid: 0 });
    // The lid stood a little further open at each frame, all the way at the last; the
    // window without the model after them.
    const lids = window.state.stood.slice(0, 7).map(({ pose }) => pose.Lid);
    assert.equal(lids[0], 0);
    assert.equal(lids.at(-1), 110);
    lids.slice(1).forEach((lid, at) => {
      assert.ok((lid as number) > (lids[at] as number), `${lids}`);
    });
    assert.ok(
      window.state.stood.slice(0, 7).every(({ pose }) => pose.Latch === 5),
    );
    // The window stays clean, as it was; the grid untouched without a turn.
    assert.equal(window.state.clean, true);
    assert.deepEqual(stepsOf(window.asked, "tab.window.clean"), [
      { window: 0 },
      { window: 0, on: true },
    ]);
    assert.deepEqual(stepsOf(window.asked, "view.grid"), []);
    // The still is the first frame, as large as the cut; the GIF of the same cut.
    const still = jpegOf(view.still);
    assert.equal(still.quality, 90);
    const gif = readGif(view.bytes);
    assert.equal(gif.width, still.width);
    assert.equal(gif.height, still.height);
    assert.equal(gif.frames.length, 7);
    assert.equal(gif.frames[0]?.delay, 60);
    assert.equal(gif.frames.at(-1)?.delay, 150);
    // In the colours of the window: the model of wood, not blue with red and blue swapped.
    const near = (colour: readonly number[]) =>
      gif.palette.some((each) =>
        each.every((value, at) => Math.abs(value - (colour[at] as number)) < 9),
      );
    assert.ok(near([160, 90, 40]));
    assert.equal(near([40, 90, 160]), false);
  });

  it("goes round the model without the grid, its cut holding the model in each turn", async () => {
    const window = solidWindow({ grid: true });
    const view = await captureView(
      window.link,
      fakeCodec,
      { ...STILL, orbit: true, seconds: 1.5 },
      PARTS,
    );
    // Twelve frames of a turn, the window without the model taken at three of them.
    assert.equal(view.frames, 12);
    assert.equal(view.kind, "animation");
    const hidden = window.asked.findIndex(
      (each) =>
        each.tool === "browser.visibility" &&
        (each.args as { folder?: string }).folder === "bodies",
    );
    const empties = window.asked
      .slice(hidden)
      .filter((each) => each.tool === "view.apply")
      .map((each) => (each.args as { camera: { yaw: number } }).camera.yaw);
    const yaw = LOOK_ANGLES["front-right"][0];
    assert.deepEqual(empties, [
      yaw,
      yaw + (2 * Math.PI * 4) / 12,
      yaw + (2 * Math.PI * 8) / 12,
    ]);
    // The box of the model over those three turns, as it goes right.
    const right = Math.round(((2 * Math.PI * 8) / 12) * 2);
    assert.deepEqual(jpegOf(view.still).made, [
      `crop 11,1 ${34 + right}x30`,
      `resize ${34 + right}x30`,
    ]);
    // The grid hidden while it goes round, and shown again.
    assert.deepEqual(stepsOf(window.asked, "view.grid"), [{}, { on: true }]);
    assert.ok(window.state.stood.every(({ grid, clean }) => !grid && clean));
    // A twelfth of the turn further round at each frame.
    window.state.stood.slice(0, 12).forEach(({ yaw: at }, frame) => {
      assert.ok(Math.abs(at - yaw - (2 * Math.PI * frame) / 12) < 1e-9);
    });
    assert.equal(window.state.grid, true);
    assert.equal(readGif(view.bytes).width, 34 + right);
  });

  it("looks from each side as SolidCraft's own view of it frames the model, a corner as its iso", async () => {
    const fits: Record<Look, string> = {
      "front-right": "iso",
      "front-left": "iso",
      "back-right": "iso",
      "back-left": "iso",
      front: "front",
      back: "back",
      left: "left",
      right: "right",
      top: "top",
      bottom: "bottom",
    };
    for (const [look, view] of Object.entries(fits) as [Look, string][]) {
      const window = solidWindow();
      await takeView(window.link, { ...STILL, look }, PARTS);
      const [fit, taken] = stepsOf(window.asked, "view.apply") as {
        view?: string;
        camera?: { yaw: number; pitch: number };
      }[];
      assert.deepEqual(fit, { view }, look);
      assert.deepEqual(
        [taken?.camera?.yaw, taken?.camera?.pitch],
        LOOK_ANGLES[look],
        look,
      );
    }
  });

  it("makes a picture at most 1280 pixels long, an animation 640, and a turn, which changes all over, 560", async () => {
    // A model of 1600 × 800 pixels in the middle of a large window.
    const model = [{ x: 200, y: 200, width: 1600, height: 800 }];
    const shot = windowShot(2000, 1200, model);
    const made = (count: number, orbit: boolean) =>
      madeView(
        fakeCodec,
        {
          frames: Array.from({ length: count }, () => ({
            pose: {},
            turn: 0,
            shown: null,
            time: 100,
          })),
          orbit,
          shots: {
            frames: Array.from({ length: count }, () => shot),
            empty: new Map([[0, windowShot(2000, 1200)]]),
            focus: null,
          },
        },
        async (_frames, width, height) =>
          new Uint8Array([width >> 8, width & 255, height >> 8, height & 255]),
      );
    const picture = jpegOf((await made(1, false)).bytes);
    assert.equal(picture.width, PICTURE_PIXELS);
    assert.ok(picture.height > 600 && picture.height < 700);
    const longest = async (orbit: boolean) => {
      const { bytes, still } = await made(2, orbit);
      // Its first frame as a picture is as large as any.
      assert.equal(jpegOf(still).width, PICTURE_PIXELS);
      return ((bytes[0] as number) << 8) | (bytes[1] as number);
    };
    assert.equal(await longest(false), ANIMATION_PIXELS);
    assert.equal(await longest(true), ORBIT_PIXELS);
    assert.deepEqual(
      [PICTURE_PIXELS, ANIMATION_PIXELS, ORBIT_PIXELS],
      [1280, 640, 560],
    );
  });

  it("lets the window answer between the pictures of a turn while it looks for the model", async () => {
    const window = solidWindow();
    const taken = await takeView(
      window.link,
      { ...STILL, orbit: true, seconds: 8 },
      PARTS,
    );
    assert.equal(taken.orbit, true);
    // 64 frames, every fourth with the window without the model.
    assert.equal(taken.shots.empty.size, 16);
    let turns = 0;
    let counting = true;
    const count = () => {
      turns += 1;
      if (counting) {
        setImmediate(count);
      }
    };
    setImmediate(count);
    const readAt: number[] = [];
    await madeView(
      {
        ...fakeCodec,
        createFromBuffer: (buffer) => {
          readAt.push(turns);
          return fakeCodec.createFromBuffer(buffer);
        },
      },
      taken,
      async () => new Uint8Array(),
    );
    counting = false;
    // Two pictures for each of them, and other work after each two.
    const pairs = readAt.slice(0, 32).filter((_, at) => at % 2 === 0);
    assert.equal(new Set(pairs).size, 16);
  });

  it("moves, then goes round: no empty window where the camera hasn't turned yet", async () => {
    const window = solidWindow({ grid: false });
    const view = await captureView(
      window.link,
      fakeCodec,
      { ...STILL, moves: [{ Lid: 40 }], orbit: true, seconds: 0.5 },
      PARTS,
    );
    // The first frame, six of the move and eleven of the turn of twelve.
    assert.equal(view.frames, 18);
    const hidden = window.asked.findIndex(
      (each) =>
        (each.args as { folder?: string }).folder === "bodies" &&
        (each.args as { visible?: boolean }).visible === false,
    );
    const empties = window.asked
      .slice(hidden)
      .filter((each) => each.tool === "view.apply").length;
    // Frame 0, then the frames 8, 12 and 16 that turn; not frame 4, which moves.
    assert.equal(empties, 4);
    // The grid, off already, stays off.
    assert.deepEqual(stepsOf(window.asked, "view.grid"), [{}, { on: false }]);
    assert.equal(window.state.grid, false);
  });

  it("shows the parts apart, in an exploded view that it makes once", async () => {
    const window = solidWindow({ exploded: false });
    await captureView(window.link, fakeCodec, { ...STILL, apart: true }, PARTS);
    assert.deepEqual(
      window.asked
        .filter((each) => each.tool.startsWith("explode."))
        .map((each) => [each.tool, each.args]),
      [
        ["explode.show", { view: APART_VIEW }],
        ["explode.create", { name: APART_VIEW }],
        ["explode.show", { view: APART_VIEW }],
        // Assembled again at the end.
        ["explode.show", {}],
      ],
    );
    // Made once, it shows at once.
    const again = solidWindow({ exploded: true });
    await captureView(again.link, fakeCodec, { ...STILL, apart: true }, PARTS);
    assert.deepEqual(
      again.asked
        .filter((each) => each.tool.startsWith("explode."))
        .map((each) => each.tool),
      ["explode.show", "explode.show"],
    );
  });

  it("moves each part apart the way that the build says it comes off, else as SolidCraft does", async () => {
    const ways: readonly ViewPart[] = PARTS.map((part, at) => ({
      ...part,
      apart: [0, 0, (at + 1) * 10] as const,
    }));
    const created = (fails: readonly string[]) => {
      const window = solidWindow({ exploded: false, fails });
      return captureView(
        window.link,
        fakeCodec,
        { ...STILL, apart: true },
        ways,
      ).then(() => stepsOf(window.asked, "explode.create"));
    };
    assert.deepEqual(await created([]), [
      {
        name: APART_VIEW,
        moves: [
          { occurrence: "Bottom:1", translate: [0, 0, 10] },
          { occurrence: "Front:1", translate: [0, 0, 20] },
          { occurrence: "Lid:1", translate: [0, 0, 30] },
        ],
      },
    ]);
    // Where SolidCraft takes none of the moves, it moves the parts itself.
    assert.deepEqual(await created(["explode.moves"]), [
      {
        name: APART_VIEW,
        moves: [
          { occurrence: "Bottom:1", translate: [0, 0, 10] },
          { occurrence: "Front:1", translate: [0, 0, 20] },
          { occurrence: "Lid:1", translate: [0, 0, 30] },
        ],
      },
      { name: APART_VIEW },
    ]);
  });

  it("leaves the engravings out where the user asked, then shows them again", async () => {
    const window = solidWindow();
    await captureView(
      window.link,
      fakeCodec,
      { ...STILL, pictures: false },
      PARTS,
    );
    assert.deepEqual(window.state.seen, [
      ["Front marks 1", "Front marks 2"],
      // The window without the model, the pictures shown again before it.
      ["bodies"],
    ]);
    assert.deepEqual([...window.state.pictures], []);
    // The pictures hidden in one batch and shown in another, none one by one.
    assert.deepEqual(
      window.asked
        .filter((each) => each.tool === "batch" || each.tool === "canvas.edit")
        .map((each) => each.tool),
      ["batch", "batch"],
    );
    // A guide's steps without them too.
    const steps = solidWindow();
    await captureView(
      steps.link,
      fakeCodec,
      { ...STILL, steps: true, pictures: false },
      PARTS,
    );
    assert.ok(
      steps.state.seen
        .slice(0, -1)
        .every(
          (hidden) =>
            hidden.includes("Front marks 1") &&
            hidden.includes("Front marks 2"),
        ),
    );
    assert.deepEqual([...steps.state.pictures], []);
  });

  it("brings the parts one after another, with their pictures, as a guide", async () => {
    const window = solidWindow({ fails: ["canvas.edit"] });
    const view = await captureView(
      window.link,
      fakeCodec,
      { ...STILL, steps: true },
      PARTS,
    );
    assert.equal(view.frames, 3);
    // One part, two, three; then the window without the model. The pictures, which
    // SolidCraft refuses here, stay as they were.
    assert.deepEqual(window.state.seen, [
      ["Front", "Lid"],
      ["Lid"],
      [],
      ["bodies"],
    ]);
    // The bodies that change, shown in one step and hidden in another; the pictures in
    // a batch, then one by one where the batch fails.
    const visibility = window.asked
      .filter(
        (each) =>
          each.tool === "browser.visibility" &&
          (each.args as { items?: string[] }).items,
      )
      .map(
        (each) =>
          `${(each.args as { items: string[] }).items.join(" + ")} ${(each.args as { visible: boolean }).visible}`,
      );
    assert.deepEqual(visibility, [
      "Bottom true",
      "Front + Lid false",
      "Front true",
      "Lid true",
    ]);
    assert.deepEqual(
      window.asked
        .filter((each) => each.tool === "batch" || each.tool === "canvas.edit")
        .map((each) => each.tool),
      [
        "batch",
        "canvas.edit",
        "canvas.edit",
        "batch",
        "canvas.edit",
        "canvas.edit",
      ],
    );
    const gif = readGif(view.bytes);
    assert.deepEqual(
      gif.frames.map((frame) => frame.delay),
      [120, 120, 150],
    );
  });

  it("shows and hides the bodies one by one where SolidCraft takes one at a time", async () => {
    const window = solidWindow({ alone: true });
    await captureView(window.link, fakeCodec, { ...STILL, steps: true }, PARTS);
    assert.deepEqual(window.state.seen, [
      ["Front", "Front marks 1", "Front marks 2", "Lid"],
      ["Lid"],
      [],
      ["bodies"],
    ]);
    assert.deepEqual([...window.state.hidden], []);
  });

  it("shows the first parts alone, as a step of an assembly guide, and all of them again after", async () => {
    const window = solidWindow();
    const view = await captureView(
      window.link,
      fakeCodec,
      { ...STILL, upTo: 2 },
      PARTS,
    );
    assert.equal(view.kind, "picture");
    const parts = window.asked
      .filter(
        (each) =>
          each.tool === "browser.visibility" &&
          (each.args as { items?: string[] }).items,
      )
      .map(
        (each) =>
          `${(each.args as { items: string[] }).items[0]} ${(each.args as { visible: boolean }).visible}`,
      );
    assert.deepEqual(parts, [
      // The first two for the picture, the third hidden.
      "Bottom true",
      "Lid false",
      // All for the window without the model, which they stay at the end.
      "Lid true",
    ]);
    assert.deepEqual(window.state.seen, [["Lid"], ["bodies"]]);
    assert.deepEqual([...window.state.hidden], []);
  });

  it("cuts out the whole window where the model can't be told from it", async () => {
    const window = solidWindow({ model: false });
    const view = await captureView(window.link, fakeCodec, STILL, PARTS);
    assert.deepEqual(jpegOf(view.still).made, [
      `crop 0,0 ${WIDTH}x${HEIGHT}`,
      `resize ${WIDTH}x${HEIGHT}`,
    ]);
  });

  it("puts all back where a picture fails, and says why", async () => {
    // The pointer hidden already; the toggles of the window fail; the first frame has no picture.
    const window = solidWindow({
      cursor: false,
      blank: 1,
      fails: ["tab.window.clean", "view.grid"],
    });
    await assert.rejects(
      captureView(
        window.link,
        fakeCodec,
        { ...STILL, pose: { Lid: 30 }, orbit: true, apart: true, steps: true },
        PARTS,
      ),
      /SolidCraft gave no picture of its window/,
    );
    const after = window.asked.slice(
      window.asked.findIndex((each) => each.tool === "screenshot") + 1,
    );
    const shown = (items: string[]) => ({
      tool: "browser.visibility",
      args: { visible: true, items },
    });
    const pictures = {
      tool: "batch",
      args: {
        commands: ["Front marks 1", "Front marks 2"].map((canvas) => ({
          command: "canvas.edit",
          params: { canvas, visible: true },
        })),
        verbose: false,
      },
    };
    assert.deepEqual(after, [
      // Assembled, the joints where the model was built, each part shown.
      { tool: "explode.show", args: {} },
      {
        tool: "batch",
        args: {
          commands: [
            {
              command: "joint.drive",
              params: { joint: "Lid", value: 0, quiet: true },
            },
          ],
          verbose: false,
        },
      },
      shown(["Front", "Lid"]),
      pictures,
      { tool: "browser.visibility", args: { visible: true, folder: "joints" } },
      { tool: "browser.visibility", args: { visible: true, folder: "origin" } },
      // The toggles that failed have nothing to set back; the pointer stays hidden.
      { tool: "agent_cursor", args: { show: false } },
    ]);
    assert.equal(window.state.cursor, false);
    assert.deepEqual(window.state.pose, { Lid: 0 });
  });

  it("shows the bodies again where the window without them fails", async () => {
    const window = solidWindow({ blank: 2 });
    await assert.rejects(
      captureView(window.link, fakeCodec, STILL, PARTS),
      /gave no picture/,
    );
    assert.deepEqual([...window.state.hidden], []);
    assert.deepEqual(window.asked.at(-1), {
      tool: "agent_cursor",
      args: { show: true },
    });
  });

  it("shows the pointer at the end where SolidCraft can't say whether it showed", async () => {
    const window = solidWindow({ fails: ["agent_cursor"] });
    const view = await captureView(window.link, fakeCodec, STILL, PARTS);
    assert.equal(view.kind, "picture");
    assert.deepEqual(stepsOf(window.asked, "agent_cursor"), [
      {},
      { show: false },
      { show: true },
    ]);
  });
});

describe("a step of a guide, aimed at its new parts", () => {
  /** The bodies as SolidCraft measures them: the bottom, a board over it, and a wall at its front. */
  const MEASURED: Readonly<Record<string, WorldBox>> = {
    Bottom: { min: [0, 3, 0], max: [100, 60, 3] },
    Front: { min: [0, 0, 50], max: [100, 60, 53] },
    Lid: { min: [0, 0, 0], max: [100, 3, 50] },
  };
  const all = Object.values(MEASURED);

  it("measures the bodies and fits the camera once for the views of a build", async () => {
    const window = solidWindow({ measured: MEASURED, parted: true });
    const memo = viewMemo();
    const steps = [1, 2, 1].map((step) => ({
      ...STILL,
      look: null,
      upTo: 3,
      focus: [step],
      pose: { Lid: 30 },
    }));
    const views: CapturedView[] = [];
    for (const step of steps) {
      views.push(
        await madeView(
          fakeCodec,
          await takeView(window.link, step, PARTS, memo),
        ),
      );
    }
    assert.equal(views.length, 3);
    assert.equal(stepsOf(window.asked, "inspect.measure").length, 1);
    assert.equal(
      stepsOf(window.asked, "view.apply").filter(
        (args) => (args as { view?: string }).view !== undefined,
      ).length,
      1,
    );
    // A pose that the views didn't take yet is measured on its own.
    await takeView(
      window.link,
      { ...steps[0], pose: {} } as ViewRequest,
      PARTS,
      memo,
    );
    assert.equal(stepsOf(window.asked, "inspect.measure").length, 2);
    // Where SolidCraft measures nothing, the next view asks again.
    const empty = solidWindow();
    const nothing = viewMemo();
    await takeView(empty.link, steps[0] as ViewRequest, PARTS, nothing);
    await takeView(empty.link, steps[0] as ViewRequest, PARTS, nothing);
    assert.equal(stepsOf(empty.asked, "inspect.measure").length, 2);
  });

  it("looks at them through the parts that hide them, outlines them, and puts all back", async () => {
    const window = solidWindow({ measured: MEASURED, parted: true });
    const view = await captureView(
      window.link,
      fakeCodec,
      { ...STILL, look: "top", focus: [1] },
      PARTS,
    );
    // From above, as asked, through the board over the bottom.
    const aim = aimAt(
      [MEASURED.Bottom as WorldBox],
      [MEASURED.Front as WorldBox, MEASURED.Lid as WorldBox],
      LOOK_ANGLES.top,
    );
    assert.deepEqual(aim.through, [0]);
    const cameras = stepsOf(window.asked, "view.apply") as {
      view?: string;
      camera?: {
        target: number[];
        yaw: number;
        pitch: number;
        distance: number;
      };
    }[];
    assert.deepEqual(cameras[0], { view: "top" });
    assert.deepEqual(cameras[1]?.camera, {
      target: aim.target,
      yaw: aim.yaw,
      pitch: aim.pitch,
      distance: (300 * VIEW_ROOM * aim.radius) / radiusOf(unionOf(all)),
      fov: 0.7,
    });
    // The board shows see-through, its pictures hidden while it does, then as it was.
    assert.deepEqual(stepsOf(window.asked, "browser.opacity"), [
      { percent: 15, bodies: ["Front"] },
      { percent: 100, bodies: ["Front"] },
    ]);
    assert.deepEqual(window.state.opacity, { Front: 100 });
    assert.deepEqual([...window.state.pictures], []);
    assert.deepEqual([...window.state.hidden], []);
    // The frame, its pictures hidden on the part seen through; the bottom alone;
    // nothing; and the window without the model.
    assert.deepEqual(window.state.seen, [
      ["Front marks 1", "Front marks 2"],
      ["Front", "Front marks 1", "Front marks 2", "Lid"],
      ["Bottom", "Front", "Front marks 1", "Front marks 2", "Lid"],
      ["bodies"],
    ]);
    assert.equal(view.kind, "picture");
    assert.equal(jpegOf(view.still).made[0], "outlined");
  });

  it("aims from where the new parts show best where no look is given, and outlines none in an animation", async () => {
    // The wall at the front unmeasured, as if SolidCraft missed it.
    const window = solidWindow({
      measured: {
        Bottom: MEASURED.Bottom as WorldBox,
        Front: MEASURED.Front as WorldBox,
      },
      parted: true,
    });
    const view = await captureView(
      window.link,
      fakeCodec,
      {
        ...STILL,
        look: null,
        focus: [1],
        moves: [{ Lid: 110 }],
        seconds: 0.5,
      },
      PARTS,
    );
    const aim = aimAt(
      [MEASURED.Bottom as WorldBox],
      [MEASURED.Front as WorldBox],
    );
    const cameras = stepsOf(window.asked, "view.apply") as {
      view?: string;
      camera?: { yaw: number; pitch: number };
    }[];
    // Fitted as from the front corner, then from the best heading.
    assert.deepEqual(cameras[0], { view: "iso" });
    assert.deepEqual(
      [cameras[1]?.camera?.yaw, cameras[1]?.camera?.pitch],
      [aim.yaw, aim.pitch],
    );
    assert.equal(view.kind, "animation");
    // The frames and the window without the model: no outline in a GIF.
    assert.equal(window.state.shots, view.frames + 1);
    assert.notEqual(jpegOf(view.still).made[0], "outlined");
    assert.deepEqual([...window.state.hidden], []);
  });

  it("looks as usual where SolidCraft measures none of the new parts", async () => {
    for (const window of [
      // The new part not measured, the others are.
      solidWindow({
        measured: { Bottom: MEASURED.Bottom as WorldBox },
        parted: true,
      }),
      // Nothing measured.
      solidWindow({ parted: true }),
      // Measuring fails.
      solidWindow({ measured: MEASURED, fails: ["inspect.measure"] }),
    ]) {
      const view = await captureView(
        window.link,
        fakeCodec,
        { ...STILL, look: null, focus: [2] },
        PARTS,
      );
      const cameras = stepsOf(window.asked, "view.apply") as {
        view?: string;
        camera?: { yaw: number };
      }[];
      // From the front corner, as fitted for the view, the aiming's fit aside.
      assert.deepEqual(
        cameras.at(-2)?.camera?.yaw,
        LOOK_ANGLES["front-right"][0],
      );
      assert.deepEqual(stepsOf(window.asked, "browser.opacity"), []);
      assert.equal(window.state.shots, 2);
      assert.notEqual(jpegOf(view.still).made[0], "outlined");
    }
  });

  it("shows the parts that hid the new ones as they were where a picture fails", async () => {
    const window = solidWindow({ measured: MEASURED, parted: true, blank: 1 });
    await assert.rejects(
      captureView(
        window.link,
        fakeCodec,
        { ...STILL, look: "top", focus: [1] },
        PARTS,
      ),
      /SolidCraft gave no picture of its window/,
    );
    assert.deepEqual(window.state.opacity, { Front: 100 });
    assert.deepEqual([...window.state.pictures], []);
    assert.deepEqual([...window.state.hidden], []);
  });
});

describe("a view kept as a file", () => {
  const view = (kind: CapturedView["kind"]): CapturedView => ({
    kind,
    bytes: new Uint8Array([1, 2, 3]),
    still: new Uint8Array([4]),
    frames: kind === "picture" ? 1 : 12,
  });

  it("keeps a picture as a JPEG, and an animation as a GIF with its first frame, each in a folder of its own", () => {
    const folder = tempFolder("promptline-test-views-");
    try {
      const picture = keptView(view("picture"), folder);
      assert.equal(path.basename(picture.file), "view.jpg");
      assert.equal(picture.still, picture.file);
      assert.equal(path.dirname(path.dirname(picture.file)), folder);
      assert.deepEqual([...readFileSync(picture.file)], [1, 2, 3]);
      const animation = keptView(view("animation"), folder);
      assert.equal(path.basename(animation.file), "view.gif");
      assert.equal(path.basename(animation.still), "still.jpg");
      assert.equal(path.dirname(animation.still), path.dirname(animation.file));
      assert.deepEqual([...readFileSync(animation.file)], [1, 2, 3]);
      assert.deepEqual([...readFileSync(animation.still)], [4]);
      assert.notEqual(path.dirname(animation.file), path.dirname(picture.file));
      // Only the user reads them, where the system knows such rights.
      if (process.platform !== "win32") {
        for (const file of [picture.file, animation.file, animation.still]) {
          assert.equal(statSync(file).mode & 0o777, 0o600);
        }
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
    // In the folder of temporary files unless given.
    const kept = keptView(view("picture"));
    try {
      assert.equal(path.dirname(path.dirname(kept.file)), tmpdir());
    } finally {
      rmSync(path.dirname(kept.file), { recursive: true, force: true });
    }
  });
});
