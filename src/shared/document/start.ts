/**
 * The document that Promptline starts with: an empty artboard of the working area of
 * the machine that the settings name, the X1 unless the setup chose another, with a
 * layer to cut and one to engrave, or, for the O1, which only prints, one to print,
 * named in the language of the window.
 */
import { isO1, MACHINES, type Machine } from "./machines.ts";
import { createDocument, type Document } from "./model.ts";
import { applyAll } from "./operations.ts";

const START_NAMES = {
  en: { cut: "Cut", engrave: "Engrave", print: "Print" },
  de: { cut: "Schnitt", engrave: "Gravur", print: "Druck" },
} as const;

export function startDocument(
  locale: "en" | "de" = "en",
  machine: Machine = MACHINES[0] as Machine,
): Document {
  const names = START_NAMES[locale];
  // Those of xTool are known by their size; one of the user's own by its id, as is
  // the rotary attachment, whose size is that of the cup.
  const own =
    MACHINES.includes(machine) && !machine.rotary
      ? {}
      : { machine: machine.id };
  if (isO1(machine.id)) {
    return applyAll(
      createDocument({ width: machine.width, height: machine.height, ...own }),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { name: names.print, process: "print-and-cut" },
        },
      ],
    ).document;
  }
  return applyAll(
    createDocument({ width: machine.width, height: machine.height, ...own }),
    [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { name: names.cut, process: "cut" },
      },
      {
        type: "add-layer",
        layer: {
          id: "engrave",
          name: names.engrave,
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: [],
        },
        index: 1,
      },
    ],
  ).document;
}
