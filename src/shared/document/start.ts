/**
 * The document that Promptline starts with: an empty artboard of the working area of
 * the machine that the settings name, the X1 unless the setup chose another, with a
 * layer to cut and one to engrave, named in the language of the window.
 */
import { MACHINES, type Machine } from "./machines.ts";
import { createDocument, type Document } from "./model.ts";
import { applyAll } from "./operations.ts";

const START_NAMES = {
  en: { cut: "Cut", engrave: "Engrave" },
  de: { cut: "Schnitt", engrave: "Gravur" },
} as const;

export function startDocument(
  locale: "en" | "de" = "en",
  machine: Machine = MACHINES[0] as Machine,
): Document {
  const names = START_NAMES[locale];
  // Those of xTool are known by their size; one of the user's own by its id.
  const own = MACHINES.includes(machine) ? {} : { machine: machine.id };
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
