/**
 * Draws a document with CanvasKit, as docs/decisions/0008-canvaskit-draws-the-canvas-on-webgl.md
 * decides: the artboard, then each visible layer from the bottom up, each object in
 * its transform, filled and stroked as its style says.
 */
import type {
  Document,
  DrawObject,
  Matrix,
} from "../../shared/document/model.ts";
import type { Canvas, Kit, Paint } from "./kit.ts";
import { multiply, type View, viewMatrix } from "./view.ts";

/** The colours of the canvas around the document, which the appearance chooses. */
export interface CanvasColors {
  readonly background: string;
  readonly artboard: string;
  readonly edge: string;
}

export const LIGHT: CanvasColors = {
  background: "#e9e9ee",
  artboard: "#ffffff",
  edge: "#c7c7cc",
};
/** In the dark, the white of the artboard is softened, so that it doesn't glow. */
export const DARK: CanvasColors = {
  background: "#1c1c1e",
  artboard: "#e8e8ea",
  edge: "#3a3a3c",
};

export interface Drawn {
  /** The objects drawn, and those that the canvas can't draw yet, such as text. */
  readonly objects: number;
  readonly skipped: number;
}

/** CanvasKit takes a 3×3 matrix in rows. */
function rows(matrix: Matrix): number[] {
  return [
    matrix[0],
    matrix[2],
    matrix[4],
    matrix[1],
    matrix[3],
    matrix[5],
    0,
    0,
    1,
  ];
}

function paint(
  kit: Kit,
  color: string,
  style: "fill" | "stroke",
  width = 0,
): Paint {
  const result = new kit.Paint();
  result.setAntiAlias(true);
  result.setColor(kit.parseColorString(color));
  result.setStyle(
    style === "fill" ? kit.PaintStyle.Fill : kit.PaintStyle.Stroke,
  );
  result.setStrokeWidth(width);
  return result;
}

/** Draws one object with a paint, where the canvas knows how; false where it doesn't. */
function shape(
  kit: Kit,
  canvas: Canvas,
  object: DrawObject,
  with_: Paint,
): boolean {
  switch (object.kind) {
    case "rect": {
      const rect = kit.XYWHRect(0, 0, object.width, object.height);
      if (object.cornerRadius > 0) {
        canvas.drawRRect(
          kit.RRectXY(rect, object.cornerRadius, object.cornerRadius),
          with_,
        );
      } else {
        canvas.drawRect(rect, with_);
      }
      return true;
    }
    case "ellipse":
      canvas.drawOval(
        kit.XYWHRect(
          -object.radiusX,
          -object.radiusY,
          2 * object.radiusX,
          2 * object.radiusY,
        ),
        with_,
      );
      return true;
    case "path": {
      const path = kit.Path.MakeFromSVGString(object.d);
      if (!path) {
        return false;
      }
      canvas.drawPath(path, with_);
      path.delete();
      return true;
    }
    case "text":
      // Text needs the fonts of the user, which the milestone of the text tool brings.
      return false;
  }
}

/** Draws the document in the view onto the canvas, and says what it drew. */
export function drawDocument(
  kit: Kit,
  canvas: Canvas,
  document: Document,
  view: View,
  colors: CanvasColors = LIGHT,
): Drawn {
  canvas.clear(kit.parseColorString(colors.background));
  const toScreen = viewMatrix(view);
  canvas.save();
  canvas.concat(rows(toScreen));
  const board = kit.XYWHRect(
    0,
    0,
    document.artboard.width,
    document.artboard.height,
  );
  const boardFill = paint(kit, colors.artboard, "fill");
  const boardEdge = paint(kit, colors.edge, "stroke", 1 / view.scale);
  canvas.drawRect(board, boardFill);
  canvas.drawRect(board, boardEdge);
  boardFill.delete();
  boardEdge.delete();
  canvas.restore();

  let objects = 0;
  let skipped = 0;
  for (const layer of document.layers) {
    if (!layer.visible) {
      continue;
    }
    for (const id of layer.objects) {
      const object = document.objects[id];
      if (!object) {
        continue;
      }
      canvas.save();
      canvas.concat(rows(multiply(toScreen, object.transform)));
      const paints: Paint[] = [];
      if (object.style.fill) {
        paints.push(paint(kit, object.style.fill, "fill"));
      }
      if (object.style.stroke) {
        // A stroke of 0 mm is a hairline, as thin as the screen draws.
        paints.push(
          paint(kit, object.style.stroke, "stroke", object.style.strokeWidth),
        );
      }
      let drawn = true;
      for (const each of paints) {
        drawn = shape(kit, canvas, object, each) && drawn;
        each.delete();
      }
      canvas.restore();
      if (drawn) {
        objects += 1;
      } else {
        skipped += 1;
      }
    }
  }
  return { objects, skipped };
}
