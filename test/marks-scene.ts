/**
 * Made-up scenes for the tests of alignment marks: a sticker that the O1 prints with its
 * cut contour, and photos of a bed or a mat with the marks printed on them where a print
 * lies turned and moved, drawn in RGBA as a camera made straight would see them.
 */
import type { Point, Rgba } from "../src/shared/camera/lens.ts";
import { MARK } from "../src/shared/camera/marks.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import {
  createDocument,
  type Document,
  type Matrix,
} from "../src/shared/document/model.ts";

/** The O1's large board, as its artboard. */
export const O1_BOARD = MACHINES.find(({ id }) => id === "o1") as {
  width: number;
  height: number;
};

/**
 * A drawing for the O1 with a sticker: a picture printed (print-and-cut), here a filled
 * rectangle, and its contour cut 2 mm around it on a layer that cuts.
 */
export function stickerDocument(machine = "o1"): Document {
  const start = createDocument({
    width: O1_BOARD.width,
    height: O1_BOARD.height,
    machine,
  });
  return {
    ...start,
    layers: [
      {
        id: "layer-print",
        name: "Print",
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: ["sticker"],
      },
      {
        id: "layer-cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: ["contour"],
      },
    ],
    objects: {
      sticker: {
        id: "sticker",
        kind: "rect",
        name: "Sticker",
        transform: [1, 0, 0, 1, 100, 80],
        style: { fill: "#3366cc", stroke: null, strokeWidth: 0 },
        process: null,
        width: 60,
        height: 40,
        cornerRadius: 0,
      },
      contour: {
        id: "contour",
        kind: "path",
        name: "Contour",
        transform: [1, 0, 0, 1, 98, 78],
        style: { fill: null, stroke: "#ff0000", strokeWidth: 0.1 },
        process: null,
        d: "M0 0 L64 0 L64 44 L0 44 Z",
      },
    },
  };
}

/** Where a point goes by a matrix. */
export function moved(matrix: Matrix, [x, y]: Point): Point {
  const [a, b, c, d, e, f] = matrix;
  return [a * x + c * y + e, b * x + d * y + f];
}

/** The rigid matrix of a turn in degrees, clockwise on the screen, about a point, then a shift. */
export function turnedBy(
  degrees: number,
  [cx, cy]: Point,
  [dx, dy]: Point,
): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    cos,
    sin,
    -sin,
    cos,
    cx - cos * cx + sin * cy + dx,
    cy - sin * cx - cos * cy + dy,
  ];
}

/** Where a photo lies, in mm, and its pixels per mm. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

/**
 * A photo of plain material with the marks printed at points in mm: black dot and ring,
 * the gap and the rest the material's colour, each edge soft over a pixel, as a lens
 * blurs it a little.
 */
export function marksPhoto(
  frame: Frame,
  marks: readonly Point[],
  ground: readonly [number, number, number] = [205, 170, 120],
  // How far each dot lies from the middle of its ring, as a print smeared would.
  smear: Point = [0, 0],
): Rgba {
  const width = Math.round(frame.width * frame.scale);
  const height = Math.round(frame.height * frame.scale);
  const data = new Uint8ClampedArray(width * height * 4);
  const soft = 0.5 / frame.scale;
  // How black a point is at a distance from a mark's centre: 1 on the dot and the ring.
  const edge = (at: number, r: number) =>
    Math.min(1, Math.max(0, (at - r) / soft + 0.5));
  // The ring about the mark's middle, the dot where it was smeared to.
  const ink = (r: number, dot: number) =>
    edge(MARK.dot, dot) + edge(MARK.outer, r) - edge(MARK.ring, r);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const x = frame.x + (column + 0.5) / frame.scale;
      const y = frame.y + (row + 0.5) / frame.scale;
      let black = 0;
      for (const [mx, my] of marks) {
        const r = Math.hypot(x - mx, y - my);
        if (r < MARK.outer + 1) {
          const dot = Math.hypot(x - mx - smear[0], y - my - smear[1]);
          black = Math.max(black, Math.min(1, ink(r, dot)));
        }
      }
      const at = (row * width + column) * 4;
      data[at] = ground[0] * (1 - black) + 20 * black;
      data[at + 1] = ground[1] * (1 - black) + 20 * black;
      data[at + 2] = ground[2] * (1 - black) + 20 * black;
      data[at + 3] = 255;
    }
  }
  return { width, height, data };
}
