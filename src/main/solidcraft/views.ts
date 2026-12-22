/**
 * Views of the 3D model for the chat, as decision 0384 says: SolidCraft's window, frame
 * by frame, as the joints move or the camera goes round, the model cut out of it where
 * a picture of the window without it differs, then a JPEG of one frame or a GIF of all.
 * The agent's pointer, the marks of the joints and the origin stay out of the pictures,
 * and all comes back as it was: the joints where the model was built, each part shown.
 * A step of a guide aims at the parts that it adds, as aim.ts says: the parts that hide
 * them shown see-through, the new parts outlined.
 *
 * Each step that SolidCraft takes costs a round trip to its window, which draws the
 * model anew, so a view takes as few as it can: the bodies shown and hidden in one step
 * each, the pictures in one batch, only those that change, and what a build doesn't
 * change between its views, such as the camera that fits the model and the boxes of its
 * bodies, measured once. The pictures of the window are made into the view's JPEG or
 * GIF after the window is free again, so that the next view takes its pictures
 * meanwhile.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import gifenc from "gifenc";
import type { Vector } from "../../shared/document/assembly.ts";
import {
  aimAt,
  outlined,
  radiusOf,
  unionOf,
  type WorldBox,
} from "../../shared/solid/aim.ts";
import { occurrenceOf } from "../../shared/solid/joints.ts";
import {
  changedBox,
  fittedSize,
  LOOK_ANGLES,
  type Look,
  marginBox,
  type PixelBox,
  type Pose,
  unionBox,
  VIEW_ROOM,
  type ViewFrame,
  type ViewRequest,
  viewFrames,
} from "../../shared/solid/views.ts";
import type { Solidcraft } from "./link.ts";

const { applyPalette, GIFEncoder, quantize } = gifenc;

/** A picture as Electron's codec, nativeImage, holds it, as far as the views use it. */
export interface ViewImage {
  getSize(): { width: number; height: number };
  /** Its pixels, four bytes each, blue, green, red and alpha. */
  toBitmap(): Buffer;
  crop(rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): ViewImage;
  resize(options: {
    width: number;
    height: number;
    quality?: "good" | "better" | "best";
  }): ViewImage;
  toJPEG(quality: number): Buffer;
}

/** Electron's codec of pictures, nativeImage, as far as the views use it. */
export interface ViewCodec {
  createFromBuffer(buffer: Buffer): ViewImage;
  /** A picture of pixels, four bytes each, blue, green, red and alpha. */
  createFromBitmap(
    buffer: Buffer,
    size: { width: number; height: number },
  ): ViewImage;
}

/**
 * A part as the views show it: its body and the pictures on it, by their names in
 * SolidCraft, and where it goes in the view apart, the way that it comes off (apart.ts),
 * in mm in the world; none where SolidCraft didn't build it.
 */
export interface ViewPart {
  readonly body: string;
  readonly canvases: readonly string[];
  readonly apart?: Vector;
}

/** A view as the chat shows it: a JPEG, or a GIF with its first frame as a JPEG. */
export interface CapturedView {
  readonly kind: "picture" | "animation";
  readonly bytes: Uint8Array;
  /** The first frame, as a JPEG, for the agent. */
  readonly still: Uint8Array;
  readonly frames: number;
}

/** The longer side of a picture and of an animation, in pixels. */
export const PICTURE_PIXELS = 1280;
export const ANIMATION_PIXELS = 640;
/** The longer side of a turn round the model, whose every pixel changes from frame to frame. */
export const ORBIT_PIXELS = 560;

/** How opaque the parts that hide the new parts of a step show, in percent. */
export const THROUGH_PERCENT = 15;

/** The name of the exploded view that the views make in SolidCraft. */
export const APART_VIEW = "Promptline apart";

/** SolidCraft's own view that frames the model for each look. */
const FITTED: Readonly<Record<Look, string>> = {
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

/** The camera as SolidCraft takes it, in radians and mm. */
interface Camera {
  readonly target: readonly [number, number, number];
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly fov: number;
}

type Link = Pick<Solidcraft, "call" | "command">;

/**
 * What the views of one build keep, as the build doesn't change between them: the
 * camera that fits the model, and the boxes of its bodies, for each look, pose and
 * whether it shows apart.
 */
export interface ViewMemo {
  readonly fits: Map<string, Camera>;
  readonly boxes: Map<string, ReadonlyMap<string, WorldBox>>;
}

/** A memo of the views of a build, empty. */
export function viewMemo(): ViewMemo {
  return { fits: new Map(), boxes: new Map() };
}

/**
 * What a view knows that SolidCraft's window shows: each body and picture by its name,
 * shown or hidden, and the pose that its joints stand in, by its key.
 */
interface Shown {
  readonly bodies: Map<string, boolean>;
  readonly canvases: Map<string, boolean>;
  pose: string | null;
}

/** A step that may fail without harm, such as hiding what is hidden already. */
async function quietly(step: Promise<unknown>): Promise<void> {
  await step.catch(() => undefined);
}

/** The joints set to a pose, in one step; none where the window stands in it already. */
async function posed(link: Link, pose: Pose, shown?: Shown): Promise<void> {
  const commands = Object.entries(pose).map(([joint, value]) => ({
    command: "joint.drive",
    params: { joint, value, quiet: true },
  }));
  const key = poseKey(pose, false);
  if (commands.length > 0 && shown?.pose !== key) {
    await link.call("batch", { commands, verbose: false });
    if (shown) {
      shown.pose = key;
    }
  }
}

/** The key of a pose in a memo of the views, the model apart or not. */
function poseKey(pose: Pose, apart: boolean): string {
  return JSON.stringify([apart, Object.entries(pose).sort()]);
}

/**
 * The camera with which SolidCraft fits the model in the look's own view, in a pose:
 * as the views of the build found it before, else from SolidCraft, posed.
 */
async function fitted(
  link: Link,
  look: Look,
  pose: Pose,
  apart: boolean,
  memo: ViewMemo,
  shown: Shown,
): Promise<Camera> {
  const key = `${look} ${poseKey(pose, apart)}`;
  const known = memo.fits.get(key);
  if (known) {
    return known;
  }
  await posed(link, pose, shown);
  const reply = await link.command("view.apply", { view: FITTED[look] });
  const camera = (reply.data as { camera: Camera & { fov?: number } }).camera;
  const found = {
    target: camera.target,
    yaw: camera.yaw,
    pitch: camera.pitch,
    distance: camera.distance,
    fov: camera.fov ?? 0,
  };
  memo.fits.set(key, found);
  return found;
}

/**
 * The camera of a view: from the look's heading and pitch, far enough that the model
 * has room in each pose that it takes, at its start, middle and end.
 */
async function framing(
  link: Link,
  look: Look,
  frames: readonly ViewFrame[],
  apart: boolean,
  memo: ViewMemo,
  shown: Shown,
): Promise<Camera> {
  const poses = [
    ...new Set([0, Math.floor(frames.length / 2), frames.length - 1]),
  ].map((at) => (frames[at] as ViewFrame).pose);
  const cameras: Camera[] = [];
  for (const pose of poses) {
    cameras.push(await fitted(link, look, pose, apart, memo, shown));
  }
  const target = [0, 1, 2].map(
    (axis) =>
      cameras.reduce(
        (sum, camera) => sum + (camera.target[axis] as number),
        0,
      ) / cameras.length,
  ) as unknown as Camera["target"];
  const spread = Math.max(
    ...cameras.map((camera) =>
      Math.hypot(
        camera.target[0] - target[0],
        camera.target[1] - target[1],
        camera.target[2] - target[2],
      ),
    ),
  );
  const [yaw, pitch] = LOOK_ANGLES[look];
  return {
    target,
    yaw,
    pitch,
    distance:
      Math.max(...cameras.map((camera) => camera.distance)) * VIEW_ROOM +
      spread,
    fov: (cameras[0] as Camera).fov,
  };
}

/** The camera turned about the model by an angle, in radians. */
function turned(camera: Camera, turn: number): Camera {
  return { ...camera, yaw: camera.yaw + turn };
}

/**
 * The parts shown up to a count, the others hidden, with their pictures; those of the
 * parts shown see-through hidden too, as they would hang in the air, and all of them
 * where the user asked for a view without them.
 */
async function showUpTo(
  link: Link,
  shown: Shown,
  parts: readonly ViewPart[],
  count: number,
  through: ReadonlySet<number> = new Set(),
  pictures = true,
): Promise<void> {
  await showParts(
    link,
    shown,
    parts,
    (at) => at < count,
    (at) => pictures && at < count && !through.has(at),
  );
}

/**
 * The parts that show, each with its body and its pictures, the others hidden: those
 * that change, the bodies shown in one step and those hidden in another, the pictures
 * in one batch; one by one where SolidCraft refuses that, as when it lacks one of them.
 */
async function showParts(
  link: Link,
  shown: Shown,
  parts: readonly ViewPart[],
  body: (at: number) => boolean,
  pictures: (at: number) => boolean = body,
): Promise<void> {
  const changed = (
    known: ReadonlyMap<string, boolean>,
    wanted: readonly (readonly [string, boolean])[],
  ) => wanted.filter(([name, visible]) => known.get(name) !== visible);
  const bodies = changed(
    shown.bodies,
    parts.map((part, at) => [part.body, body(at)] as const),
  );
  for (const visible of [true, false]) {
    const items = bodies
      .filter((each) => each[1] === visible)
      .map(([name]) => name);
    if (items.length === 0) {
      continue;
    }
    await link
      .command("browser.visibility", { visible, items })
      .catch(async () => {
        for (const item of items) {
          await quietly(
            link.command("browser.visibility", { visible, items: [item] }),
          );
        }
      });
    for (const item of items) {
      shown.bodies.set(item, visible);
    }
  }
  const canvases = changed(
    shown.canvases,
    parts.flatMap((part, at) =>
      part.canvases.map((canvas) => [canvas, pictures(at)] as const),
    ),
  );
  if (canvases.length > 0) {
    await link
      .call("batch", {
        commands: canvases.map(([canvas, visible]) => ({
          command: "canvas.edit",
          params: { canvas, visible },
        })),
        verbose: false,
      })
      .catch(async () => {
        for (const [canvas, visible] of canvases) {
          await quietly(link.command("canvas.edit", { canvas, visible }));
        }
      });
    for (const [canvas, visible] of canvases) {
      shown.canvases.set(canvas, visible);
    }
  }
}

/** Where the camera of a step of a guide stands, which parts show see-through, and which it adds. */
interface Aimed {
  readonly camera: Camera;
  /** The parts shown see-through, by their places from 0. */
  readonly through: ReadonlySet<number>;
  /** The parts that it adds, by their places from 0. */
  readonly focus: ReadonlySet<number>;
}

/**
 * The camera of a view that aims at the parts of focus, as aim.ts says, from the boxes
 * of the bodies as SolidCraft measures them in the first pose: as far from its target
 * as SolidCraft's fit of the whole model, by the share of the model that it frames.
 * None where no part of focus shows or SolidCraft measures none of them.
 */
async function aiming(
  link: Link,
  request: ViewRequest,
  frames: readonly ViewFrame[],
  parts: readonly ViewPart[],
  memo: ViewMemo,
  state: Shown,
): Promise<Aimed | null> {
  const first = frames[0] as ViewFrame;
  const fit = await fitted(
    link,
    request.look ?? "front-right",
    first.pose,
    request.apart,
    memo,
    state,
  );
  const boxes = await measuredBoxes(
    link,
    first.pose,
    request.apart,
    memo,
    state,
  );
  const shown = first.shown ?? parts.length;
  const measuredAt = (at: number) =>
    at < shown && boxes.has((parts[at] as ViewPart).body);
  const boxAt = (at: number) =>
    boxes.get((parts[at] as ViewPart).body) as WorldBox;
  const focus = [...new Set(request.focus.map((place) => place - 1))].filter(
    measuredAt,
  );
  if (focus.length === 0) {
    return null;
  }
  const others = parts
    .map((_, at) => at)
    .filter((at) => measuredAt(at) && !focus.includes(at));
  const aim = aimAt(
    focus.map(boxAt),
    others.map(boxAt),
    request.look ? LOOK_ANGLES[request.look] : null,
  );
  const whole = radiusOf(
    unionOf(
      parts.flatMap((part) => {
        const box = boxes.get(part.body);
        return box ? [box] : [];
      }),
    ),
  );
  return {
    camera: {
      target: aim.target,
      yaw: aim.yaw,
      pitch: aim.pitch,
      distance: (fit.distance * VIEW_ROOM * aim.radius) / whole,
      fov: fit.fov,
    },
    through: new Set(aim.through.map((at) => others[at] as number)),
    focus: new Set(focus),
  };
}

/**
 * The boxes of the bodies as SolidCraft measures them in a pose, by their names: as the
 * views of the build measured them before, else measured, posed; none where it measures
 * nothing, which the next view asks again.
 */
async function measuredBoxes(
  link: Link,
  pose: Pose,
  apart: boolean,
  memo: ViewMemo,
  shown: Shown,
): Promise<ReadonlyMap<string, WorldBox>> {
  const key = poseKey(pose, apart);
  const known = memo.boxes.get(key);
  if (known) {
    return known;
  }
  await posed(link, pose, shown);
  const measured = await link.command("inspect.measure").catch(() => null);
  const bodies =
    (measured?.data as { bodies?: { name: string; bbox: WorldBox }[] } | null)
      ?.bodies ?? [];
  const boxes = new Map(bodies.map((body) => [body.name, body.bbox]));
  if (boxes.size > 0) {
    memo.boxes.set(key, boxes);
  }
  return boxes;
}

/**
 * A setting of SolidCraft's window, such as its presentation or its grid, set as a view
 * wants it; a toggle tells how it was, so that the step that this returns sets it back.
 */
async function setting(
  link: Link,
  command: string,
  wanted: boolean,
  params: Readonly<Record<string, unknown>> = {},
): Promise<() => Promise<void>> {
  const toggled = await link.command(command, params).catch(() => null);
  const now = (toggled?.data as { on?: unknown } | null)?.on;
  if (typeof now !== "boolean") {
    return async () => undefined;
  }
  if (now !== wanted) {
    await quietly(link.command(command, { ...params, on: wanted }));
  }
  return !now === wanted
    ? async () => undefined
    : () => quietly(link.command(command, { ...params, on: !now }));
}

/**
 * The view shown apart, as an exploded view that SolidCraft makes once for a build:
 * each part moved the way that it comes off, where the build says so, else as
 * SolidCraft moves the parts itself.
 */
async function apart(link: Link, parts: readonly ViewPart[]): Promise<void> {
  try {
    await link.command("explode.show", { view: APART_VIEW });
    return;
  } catch {
    // None made yet for this build.
  }
  const moves = parts.flatMap((part) =>
    part.apart
      ? [{ occurrence: occurrenceOf(part.body), translate: part.apart }]
      : [],
  );
  // Where SolidCraft takes none of the moves, it moves the parts itself.
  const made =
    moves.length > 0 &&
    (await link.command("explode.create", { name: APART_VIEW, moves }).then(
      () => true,
      () => false,
    ));
  if (!made) {
    await link.command("explode.create", { name: APART_VIEW });
  }
  await link.command("explode.show", { view: APART_VIEW });
}

/** A picture of SolidCraft's window, as PNG. */
async function shot(link: Link): Promise<Uint8Array> {
  const reply = await link.call("screenshot", {});
  const picture = reply.pictures[0];
  if (!picture) {
    throw new Error("SolidCraft gave no picture of its window.");
  }
  return picture;
}

/** The pictures of a view's frames, and of the window without the model for some of them. */
export interface Shots {
  readonly frames: readonly Uint8Array[];
  /** The window without the model, by the place of the frame whose camera it has. */
  readonly empty: ReadonlyMap<number, Uint8Array>;
  /** For a picture of a step of a guide: the window with its new parts alone, and with nothing. */
  readonly focus: {
    readonly alone: Uint8Array;
    readonly nothing: Uint8Array;
  } | null;
}

/**
 * The frames of a view as SolidCraft's window shows them, and the window without the
 * model for each camera that they take: one where the camera stands, and a few round
 * the model where it goes round. A view that aims at the parts of a step shows the
 * parts that hide them see-through, and a picture of it takes the window with the new
 * parts alone and with nothing too, for their outline.
 */
async function takeShots(
  link: Link,
  request: ViewRequest,
  frames: readonly ViewFrame[],
  parts: readonly ViewPart[],
  memo: ViewMemo,
  state: Shown,
): Promise<Shots> {
  const taken: Uint8Array[] = [];
  const aimed =
    request.focus.length > 0
      ? await aiming(link, request, frames, parts, memo, state)
      : null;
  const camera =
    aimed?.camera ??
    (await framing(
      link,
      request.look ?? "front-right",
      frames,
      request.apart,
      memo,
      state,
    ));
  const through = aimed?.through ?? new Set<number>();
  const seeThrough = [...through].map((at) => (parts[at] as ViewPart).body);
  let turn: number | null = null;
  let shown: number | null = null;
  let focus: Shots["focus"] = null;
  try {
    if (seeThrough.length > 0) {
      await link.command("browser.opacity", {
        percent: THROUGH_PERCENT,
        bodies: seeThrough,
      });
    }
    for (const frame of frames) {
      await posed(link, frame.pose, state);
      if (frame.shown !== null && frame.shown !== shown) {
        await showUpTo(
          link,
          state,
          parts,
          frame.shown,
          through,
          request.pictures,
        );
        shown = frame.shown;
      } else if (shown === null && (through.size > 0 || !request.pictures)) {
        await showUpTo(
          link,
          state,
          parts,
          parts.length,
          through,
          request.pictures,
        );
        shown = parts.length;
      }
      if (frame.turn !== turn) {
        await link.command("view.apply", {
          camera: turned(camera, frame.turn),
        });
        turn = frame.turn;
      }
      taken.push(await shot(link));
    }
    if (aimed && frames.length === 1) {
      // The new parts alone, without their pictures, whose dark burns would read as
      // the window behind them.
      await showParts(
        link,
        state,
        parts,
        (at) => aimed.focus.has(at),
        () => false,
      );
      const alone = await shot(link);
      await showParts(link, state, parts, () => false);
      focus = { alone, nothing: await shot(link) };
    }
  } finally {
    if (seeThrough.length > 0) {
      await quietly(
        link.command("browser.opacity", { percent: 100, bodies: seeThrough }),
      );
    }
  }
  // The window without the model: the bodies hidden, the camera as in the frames.
  const sampled = frames.flatMap((frame, at) =>
    at === 0 || (request.orbit && at % 4 === 0 && frame.turn !== 0) ? [at] : [],
  );
  const empty = new Map<number, Uint8Array>();
  if (shown !== null || focus) {
    await showUpTo(link, state, parts, parts.length);
  }
  await link.command("browser.visibility", {
    visible: false,
    folder: "bodies",
  });
  try {
    for (const at of sampled) {
      await link.command("view.apply", {
        camera: turned(camera, (frames[at] as ViewFrame).turn),
      });
      empty.set(at, await shot(link));
    }
  } finally {
    await quietly(
      link.command("browser.visibility", { visible: true, folder: "bodies" }),
    );
  }
  return { frames: taken, empty, focus };
}

/**
 * Where the model lies in the pictures of the window: the pixels that differ from the
 * window without it, over each frame that has one, with a margin; the whole window
 * where nothing differs. Between the frames, each of which takes two pictures of the
 * whole window, the main process answers the window: a turn round the model has 16.
 */
async function modelBox(codec: ViewCodec, shots: Shots): Promise<PixelBox> {
  let box: PixelBox | null = null;
  let size = { width: 0, height: 0 };
  for (const [at, empty] of shots.empty) {
    await new Promise((resolve) => setImmediate(resolve));
    const frame = codec.createFromBuffer(
      Buffer.from(shots.frames[at] as Uint8Array),
    );
    size = frame.getSize();
    box = unionBox(
      box,
      changedBox(
        frame.toBitmap(),
        codec.createFromBuffer(Buffer.from(empty)).toBitmap(),
        size.width,
        size.height,
      ),
    );
  }
  return box
    ? marginBox(box, size.width, size.height)
    : { x: 0, y: 0, ...size };
}

/** A frame cut out where the model lies, at most a number of pixels on its longer side. */
function cut(image: ViewImage, box: PixelBox, longest: number): ViewImage {
  const size = fittedSize(box.width, box.height, longest);
  return image.crop(box).resize({ ...size, quality: "best" });
}

/**
 * The first frame of a view, with the outline of the new parts of a step where it
 * took the window with them alone and with nothing.
 */
function firstFrame(codec: ViewCodec, shots: Shots): ViewImage {
  const frame = codec.createFromBuffer(
    Buffer.from(shots.frames[0] as Uint8Array),
  );
  if (!shots.focus) {
    return frame;
  }
  const size = frame.getSize();
  const pixels = (picture: Uint8Array) =>
    codec.createFromBuffer(Buffer.from(picture)).toBitmap();
  return codec.createFromBitmap(
    Buffer.from(
      outlined(
        frame.toBitmap(),
        pixels(shots.focus.alone),
        pixels(shots.focus.nothing),
        size.width,
        size.height,
      ),
    ),
    size,
  );
}

/** The pixels of a picture as red, green, blue and alpha, as the GIF encoder takes them. */
function rgba(image: ViewImage): Uint8Array {
  const pixels = new Uint8Array(image.toBitmap());
  for (let at = 0; at < pixels.length; at += 4) {
    const blue = pixels[at] as number;
    pixels[at] = pixels[at + 2] as number;
    pixels[at + 2] = blue;
  }
  return pixels;
}

/**
 * A GIF of frames, which plays round and round, each as long as it shows: their colours
 * from a few of them, the first, the middle and the last; in each frame after the first
 * the pixels that stay as they were left clear, so that only what moves takes room.
 */
export function gifOf(
  frames: GifFrames,
  width: number,
  height: number,
): Uint8Array {
  const samples = [
    ...new Set([0, Math.floor(frames.length / 2), frames.length - 1]),
  ].map((at) => (frames[at] as { pixels: Uint8Array }).pixels);
  const joined = new Uint8Array(
    samples.reduce((sum, sample) => sum + sample.length, 0),
  );
  samples.reduce((at, sample) => {
    joined.set(sample, at);
    return at + sample.length;
  }, 0);
  // One colour fewer than a GIF holds, the last one for the clear pixels.
  const colours = quantize(joined, 255);
  const clear = colours.length;
  const palette = [...colours, [0, 0, 0]];
  const gif = GIFEncoder();
  let before: Uint8Array | null = null;
  for (const [at, frame] of frames.entries()) {
    const index = applyPalette(frame.pixels, colours);
    const written = before ? new Uint8Array(index) : index;
    if (before) {
      for (let pixel = 0; pixel < index.length; pixel += 1) {
        if (index[pixel] === before[pixel]) {
          written[pixel] = clear;
        }
      }
    }
    gif.writeFrame(written, width, height, {
      delay: frame.time,
      ...(at === 0
        ? { palette, repeat: 0 }
        : { transparent: true, transparentIndex: clear, dispose: 1 }),
    });
    before = index;
  }
  gif.finish();
  return gif.bytes();
}

/** The pictures of SolidCraft's window that a view took, to be made into its JPEG or GIF. */
export interface TakenView {
  readonly frames: readonly ViewFrame[];
  readonly orbit: boolean;
  readonly shots: Shots;
}

/**
 * The pictures of a view of the model in SolidCraft's window: of a picture, or of an
 * animation of the joints moving, of the camera going round, or of the parts coming one
 * after another; then the window as it was. What the views of a build keep comes from
 * its memo, and goes into it.
 */
export async function takeView(
  link: Link,
  request: ViewRequest,
  parts: readonly ViewPart[],
  memo: ViewMemo = viewMemo(),
): Promise<TakenView> {
  const frames = viewFrames(request, parts.length);
  const joints = [
    ...new Set(frames.flatMap((frame) => Object.keys(frame.pose))),
  ];
  const state: Shown = { bodies: new Map(), canvases: new Map(), pose: null };
  const cursor = await link.call("agent_cursor", {}).catch(() => null);
  const pointer = (cursor?.data as { show?: unknown } | null)?.show !== false;
  await quietly(link.call("agent_cursor", { show: false }));
  // The model alone, without the bars and panels of the window; without the grid where
  // the camera goes round, which would change each pixel of each frame.
  const restore = [
    await setting(link, "tab.window.clean", true, { window: 0 }),
    ...(request.orbit ? [await setting(link, "view.grid", false)] : []),
  ];
  await quietly(
    link.command("browser.visibility", { visible: false, folder: "joints" }),
  );
  await quietly(
    link.command("browser.visibility", { visible: false, folder: "origin" }),
  );
  let shots: Shots;
  try {
    if (request.apart) {
      await apart(link, parts);
    }
    shots = await takeShots(link, request, frames, parts, memo, state);
  } finally {
    // All as it was: the model assembled, its joints where it was built, all shown.
    if (request.apart) {
      await quietly(link.command("explode.show", {}));
    }
    await quietly(
      posed(link, Object.fromEntries(joints.map((joint) => [joint, 0]))),
    );
    if (
      request.focus.length > 0 ||
      !request.pictures ||
      frames.some((frame) => frame.shown !== null)
    ) {
      await quietly(showUpTo(link, state, parts, parts.length));
    }
    await quietly(
      link.command("browser.visibility", { visible: true, folder: "joints" }),
    );
    await quietly(
      link.command("browser.visibility", { visible: true, folder: "origin" }),
    );
    for (const back of restore.reverse()) {
      await back();
    }
    await quietly(link.call("agent_cursor", { show: pointer }));
  }
  return { frames, orbit: request.orbit, shots };
}

/** The frames of a GIF, each of its pixels and how long it shows. */
export type GifFrames = readonly {
  readonly pixels: Uint8Array;
  readonly time: number;
}[];

/**
 * Who makes the GIF of a view: in the app the thread of the long work, as the GIF of a
 * long animation takes seconds; here, as in the tests, gifOf itself.
 */
export type GifMaker = (
  frames: GifFrames,
  width: number,
  height: number,
) => Promise<Uint8Array>;

/** The GIF made here, by gifOf. */
const gifHere: GifMaker = async (frames, width, height) =>
  gifOf(frames, width, height);

/**
 * A view as the chat shows it, made of the pictures of the window that it took: the
 * model cut out of them, as a JPEG of one frame, or a GIF of all. Between the frames,
 * each some 25 ms, the main process answers the window; the GIF comes from `gif`.
 */
export async function madeView(
  codec: ViewCodec,
  taken: TakenView,
  gif: GifMaker = gifHere,
): Promise<CapturedView> {
  const { frames, shots } = taken;
  const box = await modelBox(codec, shots);
  const still = new Uint8Array(
    cut(firstFrame(codec, shots), box, PICTURE_PIXELS).toJPEG(90),
  );
  if (frames.length === 1) {
    return { kind: "picture", bytes: still, still, frames: 1 };
  }
  const longest = taken.orbit ? ORBIT_PIXELS : ANIMATION_PIXELS;
  const size = fittedSize(box.width, box.height, longest);
  const moving: { pixels: Uint8Array; time: number }[] = [];
  for (const [at, frame] of shots.frames.entries()) {
    await new Promise((resolve) => setImmediate(resolve));
    moving.push({
      pixels: rgba(
        cut(codec.createFromBuffer(Buffer.from(frame)), box, longest),
      ),
      time: (frames[at] as ViewFrame).time,
    });
  }
  return {
    kind: "animation",
    bytes: await gif(moving, size.width, size.height),
    still,
    frames: frames.length,
  };
}

/**
 * A view of the model in SolidCraft's window: a picture, or an animation of the joints
 * moving, of the camera going round, or of the parts coming one after another.
 */
export async function captureView(
  link: Link,
  codec: ViewCodec,
  request: ViewRequest,
  parts: readonly ViewPart[],
  memo: ViewMemo = viewMemo(),
): Promise<CapturedView> {
  return madeView(codec, await takeView(link, request, parts, memo));
}

/**
 * A view kept as a file of its own, for the chat and the phone, which only the user
 * reads; and its first frame as a JPEG, which an assembly guide takes.
 */
export function keptView(
  view: CapturedView,
  folder = tmpdir(),
): { readonly file: string; readonly still: string } {
  const own = mkdtempSync(path.join(folder, "promptline-view-"));
  const file = path.join(
    own,
    view.kind === "picture" ? "view.jpg" : "view.gif",
  );
  writeFileSync(file, view.bytes, { mode: 0o600 });
  if (view.kind === "picture") {
    return { file, still: file };
  }
  const still = path.join(own, "still.jpg");
  writeFileSync(still, view.still, { mode: 0o600 });
  return { file, still };
}
