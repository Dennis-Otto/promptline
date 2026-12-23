/**
 * The tools that draw a rectangle or an ellipse by hand: a drag on the canvas spans
 * its box, and letting go adds it to the top layer that isn't locked, as one step of
 * the history. As plain functions, so that the tests run them without a canvas.
 */
import {
  type Generator,
  generatorPath,
  PART_DEFAULTS,
  type Part,
} from "../../shared/document/generator.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  newId,
  openCutLayer,
  topOpenLayer,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";

export type ShapeKind = "rect" | "ellipse";

/** A drag from one point of the document to another, in mm, and its modifier keys. */
export interface Drag {
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Shift: a square or a circle. */
  readonly square: boolean;
  /** Alt: the drag starts at the centre instead of a corner. */
  readonly centred: boolean;
}

/** The box of a shape, its top left corner and its size, in mm. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A drag that spans less than this, in mm, is a click, which draws nothing. */
export const MIN_SIZE = 0.5;

/** Lengths snap to a tenth of a mm, which every machine of xTool resolves. */
function snap(value: number): number {
  return Math.round(value * 10) / 10 + 0;
}

/** The box that a drag spans, or null for a drag too small to draw. */
export function dragBox(drag: Drag): Box | null {
  const [fromX, fromY] = drag.from;
  let dx = drag.to[0] - fromX;
  let dy = drag.to[1] - fromY;
  if (drag.square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx < 0 ? -1 : 1) * side;
    dy = (dy < 0 ? -1 : 1) * side;
  }
  const box = drag.centred
    ? {
        x: fromX - Math.abs(dx),
        y: fromY - Math.abs(dy),
        width: 2 * Math.abs(dx),
        height: 2 * Math.abs(dy),
      }
    : {
        x: Math.min(fromX, fromX + dx),
        y: Math.min(fromY, fromY + dy),
        width: Math.abs(dx),
        height: Math.abs(dy),
      };
  const snapped = {
    x: snap(box.x),
    y: snap(box.y),
    width: snap(box.width),
    height: snap(box.height),
  };
  return snapped.width < MIN_SIZE || snapped.height < MIN_SIZE ? null : snapped;
}

/** A step of the history, as the page sends it to the main process. */
export interface Edit {
  readonly label: string;
  readonly operations: readonly Operation[];
  /** The key that joins it to the step before, as the nudges in a row of one selection. */
  readonly joins?: string;
}

/**
 * The step that adds a shape in the box to the top layer that isn't locked, with the
 * hairline of the default style that a laser cuts; null when every layer is locked.
 */
export function shapeEdit(
  document: Document,
  kind: ShapeKind,
  box: Box,
  name?: string,
): Edit | null {
  const layer = topOpenLayer(document);
  if (!layer) {
    return null;
  }
  const id = newId(document, kind);
  const common = { id, name: name ?? id, style: DEFAULT_STYLE, process: null };
  const object: DrawObject =
    kind === "rect"
      ? {
          ...common,
          kind,
          transform: [1, 0, 0, 1, box.x, box.y],
          width: box.width,
          height: box.height,
          cornerRadius: 0,
        }
      : {
          ...common,
          kind,
          transform: [
            1,
            0,
            0,
            1,
            box.x + box.width / 2,
            box.y + box.height / 2,
          ],
          radiusX: box.width / 2,
          radiusY: box.height / 2,
        };
  return {
    label: kind === "rect" ? "Draw a rectangle" : "Draw an ellipse",
    operations: [
      {
        type: "add-object",
        object,
        layer: layer.id,
        index: layer.objects.length,
      },
    ],
  };
}

/** The shape that a tool of the toolbar draws, or null for a tool that draws none. */
export function shapeOfTool(tool: string | undefined): ShapeKind | null {
  return tool === "rectangle" ? "rect" : tool === "ellipse" ? "ellipse" : null;
}

/** What the name of the step says of each shape that is not its own word. */
const DRAWN: Partial<Record<Generator["type"], string>> = {
  hinge: "living hinge",
  comb: "kerf comb",
  dovetail: "dovetail joint",
  tslot: "T-slot",
};

/**
 * The step that puts a parametric shape or part where the pointer is, on the top
 * layer that isn't locked, which the inspector then changes; null without an open
 * layer. A hinge and the parts of the workshop are cut: they go onto the layer that
 * cuts, and without one are cut all the same, whatever their layer does.
 */
export function generatedEdit(
  document: Document,
  type: "polygon" | "star" | "hinge" | Part["type"],
  at: readonly [number, number],
): Edit | null {
  const cuts = type !== "polygon" && type !== "star";
  const layer = cuts ? openCutLayer(document) : topOpenLayer(document);
  if (!layer) {
    return null;
  }
  // A hinge for plywood of 3 mm: slits of 15 mm, bridges of 3 mm, 2 mm apart.
  const generator: Generator =
    type !== "polygon" && type !== "star" && type !== "hinge"
      ? PART_DEFAULTS[type]
      : type === "polygon"
        ? ({ type, sides: 6, radius: 20 } as const)
        : type === "star"
          ? ({ type, points: 5, outer: 20, inner: 8 } as const)
          : ({
              type,
              width: 50,
              height: 40,
              slit: 15,
              bridge: 3,
              spacing: 2,
            } as const);
  const id = newId(document, cuts ? "path" : type);
  return {
    label: `Draw a ${DRAWN[type] ?? type}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length,
        object: {
          id,
          kind: "path",
          name: id,
          transform: [1, 0, 0, 1, at[0], at[1]],
          // A hinge or a part is cut, in the red of cutting, whatever its layer engraves.
          style: cuts
            ? { fill: null, stroke: "#e03131", strokeWidth: 0.1 }
            : DEFAULT_STYLE,
          process: cuts ? "cut" : null,
          d: generatorPath(generator),
          generator,
        },
      },
    ],
  };
}
