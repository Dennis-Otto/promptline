/**
 * Print and cut, as the C1 does it or a printer and a laser after it: registration
 * marks at the corners of the artboard, printed with the design, which the camera of
 * the cutter finds to lay the cut onto the print; and stickers, whose design is
 * printed and whose contour a little outside it is cut.
 */
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  newId,
  plateArtboard,
  plateLeft,
  plateTop,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** The registration marks: how many, the diameter of each and its distance from the edges, in mm. */
export interface Registration {
  readonly count: 3 | 4;
  readonly size: number;
  readonly margin: number;
}

export const DEFAULT_REGISTRATION: Registration = {
  count: 3,
  size: 5,
  margin: 5,
};

/** The names that the layer of the marks has, in each language. */
export const REGISTRATION_LAYERS = ["Registration marks", "Passermarken"];

/** The sheet that a plate is, counted from 0: where it lies on the canvas and its size, in mm. */
export function plateSheet(document: Document, plate: number) {
  const { width, height } = plateArtboard(document, plate);
  return {
    x: plateLeft(document, plate),
    y: plateTop(document, plate),
    width,
    height,
  };
}

/**
 * The step that adds registration marks at the corners of the artboard, or of a sheet
 * on it: filled circles on a layer to print, the corner at the bottom right left free
 * with three, so that the camera knows which way the sheet lies; one group.
 */
export function registrationEdit(
  document: Document,
  marks: Registration = DEFAULT_REGISTRATION,
  layerName: string = REGISTRATION_LAYERS[0] as string,
  sheet: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } = { x: 0, y: 0, ...document.artboard },
): { label: string; operations: Operation[]; group: Id } {
  const { width, height } = sheet;
  const radius = marks.size / 2;
  const inset = marks.margin + radius;
  if (
    marks.size <= 0 ||
    marks.margin < 0 ||
    inset * 2 >= Math.min(width, height)
  ) {
    throw new DocumentError(
      "The registration marks are larger than 0 mm and fit the artboard.",
    );
  }
  const operations: Operation[] = [];
  let working = document;
  const add = (operation: Operation) => {
    operations.push(operation);
    working = {
      ...working,
      ...(operation.type === "add-layer"
        ? { layers: [operation.layer, ...working.layers] }
        : {}),
      ...(operation.type === "add-group"
        ? {
            groups: {
              ...working.groups,
              [operation.group.id]: operation.group,
            },
          }
        : {}),
      ...(operation.type === "add-object"
        ? {
            objects: {
              ...working.objects,
              [operation.object.id]: operation.object,
            },
          }
        : {}),
    };
  };
  const existing = document.layers.find((layer) =>
    REGISTRATION_LAYERS.includes(layer.name),
  );
  const layer = existing?.id ?? newId(working, "layer");
  if (!existing) {
    add({
      type: "add-layer",
      layer: {
        id: layer,
        name: layerName,
        visible: true,
        locked: false,
        process: "print-and-cut",
        objects: [],
      },
      // At the bottom, so that what is drawn next goes onto the layers of the design.
      index: 0,
    });
  }
  const group = newId(working, "group");
  add({ type: "add-group", group: { id: group, name: layerName } });
  const corners: [number, number][] = [
    [inset, inset],
    [width - inset, inset],
    [inset, height - inset],
    ...(marks.count === 4
      ? [[width - inset, height - inset] as [number, number]]
      : []),
  ].map(([x, y]): [number, number] => [
    (x as number) + sheet.x,
    (y as number) + sheet.y,
  ]);
  const start = existing?.objects.length ?? 0;
  corners.forEach(([x, y], at) => {
    const id = newId(working, "ellipse");
    add({
      type: "add-object",
      layer,
      index: start + at,
      object: {
        id,
        kind: "ellipse",
        name: `${layerName} ${at + 1}`,
        transform: [1, 0, 0, 1, x, y],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        group,
        radiusX: radius,
        radiusY: radius,
      },
    });
  });
  return {
    label: `Add ${marks.count} registration marks`,
    operations,
    group,
  };
}

/** The names that a new layer of the cuts has, in each language. */
export const CUT_LAYERS = ["Cut", "Schnitt"];

/**
 * The step that makes stickers of objects from the step of their contours: the
 * contours cut, in the red of cutting, on the first layer that cuts or a new one, and
 * the objects printed. Null where the contours added nothing.
 */
export function stickerEdit(
  document: Document,
  ids: readonly Id[],
  contours: { readonly operations: readonly Operation[] } | null,
  layerName: string = CUT_LAYERS[0] as string,
): { label: string; operations: Operation[] } | null {
  const added = (contours?.operations ?? []).flatMap((operation) =>
    operation.type === "add-object" ? [operation.object] : [],
  );
  if (added.length === 0) {
    return null;
  }
  const operations: Operation[] = [];
  const cutting = document.layers.find((layer) => layer.process === "cut");
  const layer = cutting?.id ?? newId(document, "layer");
  if (!cutting) {
    operations.push({
      type: "add-layer",
      layer: {
        id: layer,
        name: layerName,
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: document.layers.length,
    });
  }
  const start = cutting?.objects.length ?? 0;
  added.forEach((contour, at) => {
    operations.push({
      type: "add-object",
      layer,
      index: start + at,
      object: {
        ...contour,
        style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
        process: null,
      } as DrawObject,
    });
  });
  for (const id of ids) {
    operations.push({
      type: "update-object",
      id,
      patch: { process: "print-and-cut" },
    });
  }
  return {
    label: `Make ${added.length === 1 ? "a sticker" : `${added.length} stickers`}`,
    operations,
  };
}
