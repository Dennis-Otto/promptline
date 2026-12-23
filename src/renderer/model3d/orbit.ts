/**
 * The camera of the 3D view, which goes round the model: the point that it looks at,
 * its heading and its pitch, and how far it stands. A drag turns the model as one turns
 * it in the hand, the wheel or two fingers zoom, a right drag or two fingers move it.
 * The world is in mm, z up; a heading of 0 looks along +y, from the front, as the views
 * of SolidCraft (src/shared/solid/views.ts). Plain functions, which the tests take.
 */
import type { Vector } from "../../shared/document/assembly.ts";
import { ISO_PITCH } from "../../shared/solid/views.ts";
import { APART, clamp } from "./motion.ts";

/** Where the camera stands round the model. */
export interface Orbit {
  /** The point that it looks at. */
  readonly target: Vector;
  /** Its heading, in radians: 0 from the front, π/2 from the left. */
  readonly yaw: number;
  /** Its pitch, in radians: above the model where more than 0. */
  readonly pitch: number;
  /** How far it stands from the point that it looks at, in mm. */
  readonly distance: number;
  /** The radius of the model, which says how near and how far it may come. */
  readonly radius: number;
}

/** The angle of view of the camera from top to bottom, in degrees. */
export const FOV = 40;

/** How far a drag of a pixel turns the model, in radians. */
export const TURN_RATE = 0.008;

/** How steep the camera may look down or up, in radians, short of straight. */
const STEEPEST = Math.PI / 2 - 0.01;

/** How near and how far the camera may stand, by the radius of the model. */
const NEAREST = 0.2;
const FARTHEST = 30;

/** The smallest radius of a model, in mm, so that a tiny or empty one still shows. */
const LEAST_RADIUS = 5;

/** How much room the model has round it when the view fits it. */
const ROOM = 1.15;

/** The way that the camera looks. */
export function lookOf(orbit: Orbit): Vector {
  const cos = Math.cos(orbit.pitch);
  return [
    Math.sin(orbit.yaw) * cos,
    Math.cos(orbit.yaw) * cos,
    -Math.sin(orbit.pitch),
  ];
}

/** Where the camera stands. */
export function eyeOf(orbit: Orbit): Vector {
  const look = lookOf(orbit);
  return [
    orbit.target[0] - look[0] * orbit.distance,
    orbit.target[1] - look[1] * orbit.distance,
    orbit.target[2] - look[2] * orbit.distance,
  ];
}

/** Where the camera looks from: at first from the front at the right and above, as show_3d's front-right. */
const VIEWS = {
  corner: [-Math.PI / 4, ISO_PITCH],
  front: [0, 0],
  side: [-Math.PI / 2, 0],
  back: [Math.PI, 0],
  top: [0, STEEPEST],
} as const;
export type ModelViewName = keyof typeof VIEWS;

/** The views that the user chooses straight on; the button that brings the view back has the corner. */
export const STRAIGHT_VIEWS = ["front", "side", "back", "top"] as const;

/** The view that shows a box whole from where it is asked, in a view of a ratio of width to height. */
export function fitOrbit(
  min: Vector,
  max: Vector,
  aspect: number,
  from: ModelViewName = "corner",
): Orbit {
  const target: Vector = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ];
  const radius = Math.max(
    LEAST_RADIUS,
    Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2,
  );
  const half = (FOV * Math.PI) / 360;
  const across = Math.atan(Math.tan(half) * Math.max(aspect, 0.1));
  const [yaw, pitch] = VIEWS[from];
  return {
    target,
    yaw,
    pitch,
    distance: (radius * ROOM) / Math.sin(Math.min(half, across)),
    radius,
  };
}

/** The model turned by a drag of pixels: across turns it about the upright, down tips it. */
export function turned(orbit: Orbit, dx: number, dy: number): Orbit {
  return {
    ...orbit,
    yaw: orbit.yaw + dx * TURN_RATE,
    pitch: clamp(orbit.pitch + dy * TURN_RATE, -STEEPEST, STEEPEST),
  };
}

/** The camera nearer by a factor below 1, farther above it. */
export function zoomed(orbit: Orbit, factor: number): Orbit {
  return {
    ...orbit,
    distance: clamp(
      orbit.distance * factor,
      orbit.radius * NEAREST,
      orbit.radius * FARTHEST,
    ),
  };
}

/**
 * The model moved by a drag of pixels in a view as high as given, so that the point
 * under the finger stays under it at the distance of the point looked at.
 */
export function panned(
  orbit: Orbit,
  dx: number,
  dy: number,
  viewHeight: number,
): Orbit {
  const look = lookOf(orbit);
  const right: Vector = [look[1], -look[0], 0];
  const length = Math.max(Math.hypot(right[0], right[1]), 1e-9);
  const across: Vector = [right[0] / length, right[1] / length, 0];
  const up: Vector = [
    across[1] * look[2] - across[2] * look[1],
    across[2] * look[0] - across[0] * look[2],
    across[0] * look[1] - across[1] * look[0],
  ];
  const mm =
    (2 * orbit.distance * Math.tan((FOV * Math.PI) / 360)) /
    Math.max(viewHeight, 1);
  return {
    ...orbit,
    target: [0, 1, 2].map(
      (axis) =>
        (orbit.target[axis] as number) -
        (across[axis] as number) * dx * mm +
        (up[axis] as number) * dy * mm,
    ) as unknown as Vector,
  };
}

/** The nearest and the farthest that the camera draws, round the model as far apart as it goes. */
export function depthRange(orbit: Orbit): { near: number; far: number } {
  const reach = orbit.radius * (2 + 2 * APART);
  return {
    near: Math.max(0.1, orbit.distance - reach) / 4,
    far: orbit.distance + reach,
  };
}
