/**
 * Where the live video of a camera of the X1 lies on the bed: the same calibration that
 * makes a photo straight, worked out once on a grid, which the window then draws each
 * picture of the video on, straight and in its place, as a texture on the GPU. The
 * lens bends little between the points of the grid, so drawing straight between them
 * matches the straight photo to a fraction of a pixel of the video.
 */
import type { BedCamera, Point } from "../document/bed.ts";
import type { LivePlace } from "../live.ts";
import { type Camera, pixelOf } from "./lens.ts";

/** The cells of the grid across and down. */
export const LIVE_GRID = { columns: 32, rows: 16 } as const;

/**
 * The place of a camera's live picture: its frame on the bed, a size in mm whose corner
 * lies at a point from the laser's origin, at a depth z in the camera's frame, as its
 * calibration lays it. The close camera's sensor lies on its side, and its calibration
 * describes its picture turned a quarter to the left (cameraOf, turned): a pixel of the
 * turned picture lies on the video turned back.
 */
export function livePlace(
  camera: Camera,
  kind: BedCamera,
  corner: Point,
  size: { readonly width: number; readonly height: number },
  z: number,
  grid: { readonly columns: number; readonly rows: number } = LIVE_GRID,
): LivePlace {
  const points: number[] = [];
  const uv: number[] = [];
  for (let row = 0; row <= grid.rows; row += 1) {
    for (let column = 0; column <= grid.columns; column += 1) {
      const x = (column / grid.columns) * size.width;
      const y = (row / grid.rows) * size.height;
      const [u, v] = pixelOf(camera, x, y, z);
      const { width, height } = camera.photo;
      points.push(round(x), round(y));
      uv.push(
        ...(kind === "far"
          ? [round((u + 0.5) / width, 5), round((v + 0.5) / height, 5)]
          : [
              round((height - 0.5 - v) / height, 5),
              round((u + 0.5) / width, 5),
            ]),
      );
    }
  }
  return {
    camera: kind,
    x: round(corner[0]),
    y: round(corner[1]),
    width: size.width,
    height: size.height,
    columns: grid.columns,
    rows: grid.rows,
    points,
    uv,
  };
}

const round = (value: number, places = 3) =>
  Math.round(value * 10 ** places) / 10 ** places;
