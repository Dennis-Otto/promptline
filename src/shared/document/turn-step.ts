/**
 * The step of the assembly guide that turns a blank over between its two jobs: its
 * words in the guide's language and its picture, drawn here as a PNG without the
 * window, so that the chat, the tests and every client draw the same one. The picture
 * shows the blank twice, the front as the first job leaves it and the back as the
 * second finds it, its parts and the line that it turns over about, an arrow between.
 */
import type { Locale } from "../i18n.ts";
import { textOf } from "../i18n.ts";
import { encodePng } from "../png.ts";
import { polylines } from "./dxf.ts";
import type { Blank, Document, DrawObject, PlateBack } from "./model.ts";
import { plateLeft, plateTop } from "./model.ts";
import type { Point } from "./path-data.ts";
import { axisOf, blankOf, frontCuts, turnMatrix } from "./sides.ts";

/** The size of the picture of a turn, in pixels. */
export const TURN_PICTURE = { width: 960, height: 420 } as const;

type Color = readonly [number, number, number];

const INK: Color = [40, 40, 46];
const AXIS: Color = [10, 132, 255];
const BLANK: Color = [176, 132, 80];
const ARROW: Color = [255, 149, 0];

/** A canvas of pixels to draw lines on, white. */
class Raster {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.rgba = new Uint8Array(width * height * 4).fill(255);
  }

  dot(x: number, y: number, color: Color, size: number): void {
    const half = Math.floor(size / 2);
    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        const px = Math.round(x) + dx;
        const py = Math.round(y) + dy;
        if (px >= 0 && py >= 0 && px < this.width && py < this.height) {
          const at = (py * this.width + px) * 4;
          this.rgba[at] = color[0];
          this.rgba[at + 1] = color[1];
          this.rgba[at + 2] = color[2];
        }
      }
    }
  }

  /** A line, dashed where a dash is given in pixels. */
  line(from: Point, to: Point, color: Color, size = 3, dash = 0): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const steps = Math.max(1, Math.ceil(length));
    for (let step = 0; step <= steps; step += 1) {
      if (dash > 0 && Math.floor(step / dash) % 2 === 1) {
        continue;
      }
      const t = step / steps;
      this.dot(
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        color,
        size,
      );
    }
  }

  path(points: readonly Point[], color: Color, size = 3): void {
    for (let at = 1; at < points.length; at += 1) {
      this.line(points[at - 1] as Point, points[at] as Point, color, size);
    }
  }
}

/** The outlines of the front's parts on the blank, in mm from the corner of the blank. */
function partsOnBlank(
  document: Document,
  back: PlateBack,
  blank: Blank,
  turned: boolean,
): Point[][] {
  const front = back.plate - 1;
  const [ta, tb, tc, td, te, tf] = turned
    ? turnMatrix(blank, back.flip)
    : ([1, 0, 0, 1, 0, 0] as const);
  const left = plateLeft(document, front);
  const top = plateTop(document, front);
  return frontCuts(document, front).flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const [a, b, c, d, e, f] = object.transform;
    return (polylines(object) ?? []).map(({ points, closed }) =>
      (closed ? [...points, points[0] as Point] : points).map(
        ([x, y]): Point => {
          const px = a * x + c * y + e - left;
          const py = b * x + d * y + f - top;
          return [
            ta * px + tc * py + te - blank.x,
            tb * px + td * py + tf - blank.y,
          ];
        },
      ),
    );
  });
}

/**
 * The picture of turning the blank of a back over, as a PNG: the front on the left,
 * the back on the right, as each lies in the laser; null where its front makes nothing.
 */
export function turnPicture(
  document: Document,
  back: PlateBack,
): Uint8Array | null {
  const blank = blankOf(document, back);
  if (!blank) {
    return null;
  }
  const { width, height } = TURN_PICTURE;
  const raster = new Raster(width, height);
  const panel = { width: 380, height: 300 };
  const scale = Math.min(
    panel.width / blank.width,
    panel.height / blank.height,
  );
  const w = blank.width * scale;
  const h = blank.height * scale;
  const panels: [number, boolean][] = [
    [60, false],
    [width - 60 - panel.width, true],
  ];
  for (const [x0, turned] of panels) {
    const left = x0 + (panel.width - w) / 2;
    const top = 80 + (panel.height - h) / 2;
    const at = ([x, y]: Point): Point => [left + x * scale, top + y * scale];
    raster.path(
      [
        [left, top],
        [left + w, top],
        [left + w, top + h],
        [left, top + h],
        [left, top],
      ],
      BLANK,
      4,
    );
    for (const outline of partsOnBlank(document, back, blank, turned)) {
      raster.path(outline.map(at), INK, 3);
    }
    const [from, to] = axisOf(
      { x: 0, y: 0, width: blank.width, height: blank.height },
      back.flip,
    );
    raster.line(at(from), at(to), AXIS, 3, 10);
  }
  // The arrow from the front to the back, over the blanks, as the hand turns it.
  const start: Point = [60 + panel.width / 2, 60];
  const end: Point = [width - 60 - panel.width / 2, 60];
  const arc: Point[] = Array.from({ length: 41 }, (_, k) => {
    const t = k / 40;
    return [
      start[0] + (end[0] - start[0]) * t,
      start[1] - Math.sin(Math.PI * t) * 40,
    ];
  });
  raster.path(arc, ARROW, 5);
  raster.line(end, [end[0] - 18, end[1] - 14], ARROW, 5);
  raster.line(end, [end[0] - 20, end[1] + 8], ARROW, 5);
  // A mark per plate of the front in the corner, so that each turn has a picture of its own.
  for (let mark = 0; mark < back.plate; mark += 1) {
    raster.line(
      [12 + mark * 8, height - 30],
      [12 + mark * 8, height - 12],
      INK,
      3,
    );
  }
  return encodePng({ width, height, rgba: raster.rgba });
}

/** The words of the step that turns a blank over, in the guide's language. */
export function turnStepText(
  back: PlateBack,
  language: Locale,
): { readonly text: string; readonly tip: string } {
  const text = textOf(language);
  const front = back.plate;
  const how = text(
    back.flip === "sideways" ? "guide.turnSideways" : "guide.turnUpsideDown",
  );
  return {
    text: text(back.align === "jig" ? "guide.turnJig" : "guide.turnFrame", {
      front,
      back: front + 1,
      how,
    }),
    tip: text("guide.turnTip"),
  };
}
