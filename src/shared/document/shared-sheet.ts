/**
 * A sheet that both machines take: a layout that the O1 prints and the X1 or the C1
 * cuts lies within the working areas of both, so that one sheet goes into each, laid
 * into the corner that each counts from. The O1's large board is 330 × 420 mm and its
 * small one 330 × 122, the X1 615 × 320 and the C1's mat 304.8 × 304.8: the sheet of
 * two of them is as wide as the narrower and as high as the lower. Corner marks, open
 * lines that nothing nests around, show it on the plate.
 */
import { MACHINES } from "./machines.ts";
import {
  type Document,
  DocumentError,
  type Id,
  type Layer,
  newId,
  plateArtboard,
  plateLeft,
  platesOf,
  plateTop,
  topOpenLayer,
} from "./model.ts";
import { apply, applyAll, type Operation } from "./operations.ts";
import { plateObjects } from "./plate-objects.ts";

/** The machines that a shared sheet is of: the O1 on either board, and the cutters. */
export const SHEET_MACHINES = ["o1", "o1-small", "x1", "c1"] as const;
export type SheetMachine = (typeof SHEET_MACHINES)[number];

/** A sheet that machines share: its size in mm and the machines. */
export interface SharedSheet {
  readonly width: number;
  readonly height: number;
  readonly machines: readonly SheetMachine[];
}

/** The size of the sheet that every machine given takes, laid into the corner of each. */
export function sharedSheet(machines: readonly SheetMachine[]): SharedSheet {
  const areas = machines.map((id) => {
    const machine = MACHINES.find((each) => each.id === id);
    if (!machine) {
      throw new DocumentError(`${id} is no machine that a sheet is shared by.`);
    }
    return machine;
  });
  if (areas.length === 0) {
    throw new DocumentError("A shared sheet is that of one machine at least.");
  }
  return {
    width: Math.min(...areas.map((each) => each.width)),
    height: Math.min(...areas.map((each) => each.height)),
    machines: [...new Set(machines)],
  };
}

/**
 * The machines that the drawing's sheet is shared by: the board of the O1 that one of
 * its plates is made on, the large one unless one is, and the cutter, the C1 where a
 * plate is made on it and no X1, else the X1.
 */
export function drawingSheet(document: Document): SharedSheet {
  const made = Array.from(
    { length: platesOf(document) },
    (_, at) => plateArtboard(document, at).machine,
  );
  const board =
    made.includes("o1-small") && !made.includes("o1") ? "o1-small" : "o1";
  const cutter = made.includes("c1") && !made.includes("x1") ? "c1" : "x1";
  return sharedSheet([board, cutter]);
}

/**
 * The names of machines as a sheet says them, such as "O1 + X1", the O1's small board
 * by the name given.
 */
export function sheetName(
  sheet: SharedSheet,
  smallBoard = "small board",
): string {
  return sheet.machines
    .map((id) => (id === "o1-small" ? `O1 ${smallBoard}` : id.toUpperCase()))
    .join(" + ");
}

/** The length of each line of a corner mark, in mm. */
export const MARK_LENGTH = 10;

/**
 * The step that marks the corners of a shared sheet on a plate, counted from 0, from
 * the corner of the plate: four open lines, helpers in a group named by its size and
 * machines, which the nesting lays parts between; none where the plate has them.
 */
export function sheetMarksEdit(
  document: Document,
  sheet: SharedSheet,
  plate: number,
): { label: string; operations: Operation[]; group: Id | null } {
  const name = `Sheet ${sheet.width} × ${sheet.height} · ${sheetName(sheet)}`;
  const there = plateObjects(document, plate).some((id) => {
    const group = document.objects[id]?.group;
    return group ? document.groups?.[group]?.name === name : false;
  });
  const layer = topOpenLayer(document);
  if (there || !layer) {
    return { label: "Mark the sheet", operations: [], group: null };
  }
  const [left, top] = [plateLeft(document, plate), plateTop(document, plate)];
  const [right, bottom] = [left + sheet.width, top + sheet.height];
  const m = MARK_LENGTH;
  const corners = [
    `M${left} ${top + m} L${left} ${top} L${left + m} ${top}`,
    `M${right - m} ${top} L${right} ${top} L${right} ${top + m}`,
    `M${right} ${bottom - m} L${right} ${bottom} L${right - m} ${bottom}`,
    `M${left + m} ${bottom} L${left} ${bottom} L${left} ${bottom - m}`,
  ];
  let working = document;
  const operations: Operation[] = [];
  const add = (operation: Operation) => {
    working = apply(working, operation).document;
    operations.push(operation);
  };
  const group = newId(working, "group");
  add({ type: "add-group", group: { id: group, name } });
  corners.forEach((d, at) => {
    const target = working.layers.find((each) => each.id === layer.id);
    add({
      type: "add-object",
      layer: layer.id,
      index: (target as Layer).objects.length,
      object: {
        id: newId(working, "path"),
        kind: "path",
        name: `${name} ${at + 1}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#868e96", strokeWidth: 0.4 },
        process: null,
        helper: true,
        group,
        d,
      },
    });
  });
  return { label: "Mark the sheet", operations, group };
}

/**
 * The operations that mark a shared sheet on each plate given, counted from 0, after
 * the operations of a step, such as a nesting onto it.
 */
export function sheetMarksAfter(
  document: Document,
  operations: readonly Operation[],
  sheet: SharedSheet,
  plates: readonly number[],
): Operation[] {
  let working = applyAll(document, operations).document;
  const marks: Operation[] = [];
  for (const plate of [...new Set(plates)].sort((one, two) => one - two)) {
    const edit = sheetMarksEdit(working, sheet, plate);
    working = applyAll(working, edit.operations).document;
    marks.push(...edit.operations);
  }
  return marks;
}
