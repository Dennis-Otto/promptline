/**
 * The views of the 3D model that the chat shows, as decision 0000 says: from where the
 * camera looks, the poses of the joints frame by frame, and where the model lies in
 * SolidCraft's window, which a picture keeps cut out of it. SolidCraft's own renderer
 * leaves the pictures on the faces out, so the views are pictures of its window.
 *
 * Plain functions, so that the views and the tests take the same frames.
 */

/** From where the camera looks at the model. */
export const LOOKS = [
  "front-right",
  "front-left",
  "back-right",
  "back-left",
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
] as const;
export type Look = (typeof LOOKS)[number];

/** The pitch of SolidCraft's isometric view, its eye above the model, in radians. */
export const ISO_PITCH = 0.6154797086703874;

/**
 * The heading and the pitch of the camera of each look, in radians, as SolidCraft
 * takes them: a heading of 0 looks along +y, from the front; π/2 along +x, from the left.
 */
export const LOOK_ANGLES: Readonly<
  Record<Look, readonly [yaw: number, pitch: number]>
> = {
  "front-right": [-Math.PI / 4, ISO_PITCH],
  "front-left": [Math.PI / 4, ISO_PITCH],
  "back-right": [(-3 * Math.PI) / 4, ISO_PITCH],
  "back-left": [(3 * Math.PI) / 4, ISO_PITCH],
  front: [0, 0],
  back: [Math.PI, 0],
  left: [Math.PI / 2, 0],
  right: [-Math.PI / 2, 0],
  top: [0, Math.PI / 2],
  bottom: [0, -Math.PI / 2],
};

/** How much farther than SolidCraft's fit the camera stands, so that the model has room. */
export const VIEW_ROOM = 1.25;

/**
 * How long a move, a turn of the camera about the model and a part of a guide take, in
 * seconds, unless the chat says: the user sets the pace, slower or faster.
 */
export const MOVE_SECONDS = 2;
export const ORBIT_SECONDS = 8;
export const STEP_SECONDS = 1.2;
/** The fewest and the most seconds that the chat may give. */
export const MIN_SECONDS = 0.5;
export const MAX_SECONDS = 30;

/** The frames a second of a move and of a turn, so that a slow one moves as smoothly. */
export const MOVE_RATE = 12;
export const ORBIT_RATE = 8;
/** The fewest and the most frames of a turn. */
export const ORBIT_FRAMES = [12, 120] as const;

/** How long the first and the last frame rest, in ms. */
export const FIRST_TIME = 600;
export const LAST_TIME = 1500;

/** The poses of the joints by their names: degrees for a hinge, mm for a slide. */
export type Pose = Readonly<Record<string, number>>;

/** What a view of the model shows, as the chat asks it. */
export interface ViewRequest {
  /** From where the camera looks; null where it aims at the parts of focus from where they show best. */
  readonly look: Look | null;
  /** Where the joints stand before anything moves. */
  readonly pose: Pose;
  /** Where they move, one pose after another; none for a picture. */
  readonly moves: readonly Pose[];
  /** Whether the camera goes once round the model, as it stands. */
  readonly orbit: boolean;
  /** Whether the parts show apart, as an exploded view. */
  readonly apart: boolean;
  /** Whether the parts come one after another, as they are placed, as a guide to assembling them. */
  readonly steps: boolean;
  /** How long each move, the turn or each part of the guide takes, in seconds; null as usual. */
  readonly seconds: number | null;
  /** How many parts show, as they were placed, such as for a step of an assembly guide; null for all. */
  readonly upTo: number | null;
  /**
   * The parts that a step of a guide adds, by their places from 1 as they were placed:
   * the camera comes close to them, looks through the parts that hide them and outlines
   * them; none for a view of all.
   */
  readonly focus: readonly number[];
  /**
   * Whether the engravings and pictures show on the parts, as the user makes them;
   * false only where the user asked in so many words for a view without them.
   */
  readonly pictures: boolean;
}

/** A frame of a view: where the joints stand, the heading of the camera, the parts shown, how long it shows. */
export interface ViewFrame {
  readonly pose: Pose;
  /** How far the camera has gone round from the look's heading, in radians. */
  readonly turn: number;
  /** How many parts show, as they are placed; null for all. */
  readonly shown: number | null;
  /** How long it shows, in ms. */
  readonly time: number;
}

/** A move that starts and ends gently. */
function ease(share: number): number {
  return share * share * (3 - 2 * share);
}

/** A number with no more than four places, as a joint takes it. */
function tidy(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

/**
 * The frames of a view: one for a picture; the steps of a move one after another, each
 * joint from where it stands to where it goes; a turn of the camera; or a step for each
 * part. The first and the last show longer, so that the animation rests there.
 */
export function viewFrames(request: ViewRequest, parts: number): ViewFrame[] {
  const frames: ViewFrame[] = [];
  let pose: Pose = request.pose;
  if (request.steps) {
    const time = (request.seconds ?? STEP_SECONDS) * 1000;
    for (let shown = 1; shown <= parts; shown += 1) {
      frames.push({
        pose,
        turn: 0,
        shown,
        time: shown === parts ? Math.max(time, LAST_TIME) : time,
      });
    }
    return frames;
  }
  const moving = request.seconds ?? MOVE_SECONDS;
  const moveFrames = Math.max(2, Math.round(moving * MOVE_RATE));
  const moveTime = (moving * 1000) / moveFrames;
  const turning = request.seconds ?? ORBIT_SECONDS;
  const orbitFrames = Math.min(
    ORBIT_FRAMES[1],
    Math.max(ORBIT_FRAMES[0], Math.round(turning * ORBIT_RATE)),
  );
  const orbitTime = (turning * 1000) / orbitFrames;
  // A turn alone goes round without a rest, as its last frame leads to its first.
  const round = request.orbit && request.moves.length === 0;
  frames.push({
    pose,
    turn: 0,
    shown: request.upTo,
    time: round ? orbitTime : FIRST_TIME,
  });
  for (const target of request.moves) {
    const start = pose;
    const end = { ...start, ...target };
    for (let step = 1; step <= moveFrames; step += 1) {
      const share = ease(step / moveFrames);
      frames.push({
        pose: Object.fromEntries(
          Object.entries(end).map(([joint, value]) => {
            const from = start[joint] ?? 0;
            return [joint, tidy(from + (value - from) * share)];
          }),
        ),
        turn: 0,
        shown: request.upTo,
        time: moveTime,
      });
    }
    pose = end;
  }
  if (request.orbit) {
    for (let step = 1; step < orbitFrames; step += 1) {
      frames.push({
        pose,
        turn: (2 * Math.PI * step) / orbitFrames,
        shown: request.upTo,
        time: orbitTime,
      });
    }
  }
  if (frames.length > 1) {
    const last = frames[frames.length - 1] as ViewFrame;
    frames[frames.length - 1] = {
      ...last,
      time: request.orbit ? last.time : LAST_TIME,
    };
  }
  // Each frame poses every joint that any frame moves, as built where it says none: the
  // model was posed for the camera before the first.
  const joints = [
    ...new Set(frames.flatMap((frame) => Object.keys(frame.pose))),
  ];
  return frames.map((frame) => ({
    ...frame,
    pose: Object.fromEntries(
      joints.map((joint) => [joint, frame.pose[joint] ?? 0]),
    ),
  }));
}

/** A box of pixels: its left and top edge, its width and height. */
export interface PixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How far a pixel's colour may change before it counts as the model, summed over its three colours. */
export const PIXEL_CHANGE = 48;

/** The pixels of a picture as one number each, to compare them whole. */
function wholePixels(bytes: Uint8Array): Uint32Array {
  // Numbers of four bytes start at a multiple of four, as a copy of the bytes does.
  const { buffer, byteOffset, byteLength } =
    bytes.byteOffset % 4 === 0 ? bytes : new Uint8Array(bytes);
  return new Uint32Array(buffer, byteOffset, byteLength >> 2);
}

/**
 * The box of the pixels that differ between two pictures of the window, of four bytes a
 * pixel: where the model lies, as one picture shows it and the other shows the window
 * without it. Null where none differ. It looks from the edges of the window inwards, so
 * that it never reads the pixels between the edges of the model, and at the colours of a
 * pixel only where it isn't the same in both, as most of the window is.
 */
export function changedBox(
  shown: Uint8Array,
  empty: Uint8Array,
  width: number,
  height: number,
): PixelBox | null {
  const [shownPixels, emptyPixels] = [wholePixels(shown), wholePixels(empty)];
  const changed = (x: number, y: number): boolean => {
    const pixel = y * width + x;
    const at = pixel * 4;
    return (
      shownPixels[pixel] !== emptyPixels[pixel] &&
      Math.abs((shown[at] as number) - (empty[at] as number)) +
        Math.abs((shown[at + 1] as number) - (empty[at + 1] as number)) +
        Math.abs((shown[at + 2] as number) - (empty[at + 2] as number)) >
        PIXEL_CHANGE
    );
  };
  const changedRow = (y: number): boolean => {
    for (let x = 0; x < width; x += 1) {
      if (changed(x, y)) {
        return true;
      }
    }
    return false;
  };
  let top = 0;
  while (top < height && !changedRow(top)) {
    top += 1;
  }
  if (top === height) {
    return null;
  }
  let bottom = height - 1;
  while (!changedRow(bottom)) {
    bottom -= 1;
  }
  let [left, right] = [width, -1];
  for (let y = top; y <= bottom; y += 1) {
    for (let x = 0; x < left; x += 1) {
      left = changed(x, y) ? x : left;
    }
    for (let x = width - 1; x > right; x -= 1) {
      right = changed(x, y) ? x : right;
    }
  }
  return {
    x: left,
    y: top,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}

/** The box that holds two boxes; the other where one is null. */
export function unionBox(
  a: PixelBox | null,
  b: PixelBox | null,
): PixelBox | null {
  if (!a || !b) {
    return a ?? b;
  }
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** A box with a margin round it, a share of its longer side, within a picture. */
export function marginBox(
  box: PixelBox,
  width: number,
  height: number,
  share = 0.04,
): PixelBox {
  const margin = Math.round(Math.max(box.width, box.height) * share) + 8;
  const x = Math.max(0, box.x - margin);
  const y = Math.max(0, box.y - margin);
  return {
    x,
    y,
    width: Math.min(width, box.x + box.width + margin) - x,
    height: Math.min(height, box.y + box.height + margin) - y,
  };
}

/** The size of a picture whose longer side is at most a number of pixels, its shape kept. */
export function fittedSize(
  width: number,
  height: number,
  longest: number,
): { readonly width: number; readonly height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
