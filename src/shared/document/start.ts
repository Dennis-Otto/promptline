/**
 * The document that Promptline starts with: an empty artboard of the working area of
 * the machine that the settings name, the X1 unless the setup chose another, with a
 * layer to cut and one to engrave, or, for the O1, which only prints, one to print, for
 * the X1 round a cup, which cuts nothing there, one to engrave, and for a crystal, which
 * takes only points, one of them, named in the language of the window.
 */
import { CRYSTAL_DEFAULTS, crystalArtboard } from "./crystal.ts";
import { isO1, MACHINES, type Machine, machineOf } from "./machines.ts";
import { createDocument, type Document } from "./model.ts";
import { applyAll } from "./operations.ts";

const START_NAMES = {
  en: { cut: "Cut", engrave: "Engrave", print: "Print", crystal: "Crystal" },
  de: {
    cut: "Schnitt",
    engrave: "Gravur",
    print: "Druck",
    crystal: "Kristall",
  },
} as const;

export function startDocument(
  locale: "en" | "de" = "en",
  machine: Machine = MACHINES[0] as Machine,
): Document {
  const names = START_NAMES[locale];
  // By its id, not by its size alone: what belongs to one machine, such as the modules of
  // the X1 and the tools of the C1, asks for it.
  const own = { machine: machine.id };
  if (machine.crystal) {
    return applyAll(
      createDocument(
        crystalArtboard(machine.width, machine.height, {
          depth: Math.min(machine.width, machine.height),
          ...CRYSTAL_DEFAULTS,
        }),
      ),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: { name: names.crystal, process: "engrave-raster" },
        },
      ],
    ).document;
  }
  if (isO1(machine.id) || machine.rotary) {
    return applyAll(
      createDocument({ width: machine.width, height: machine.height, ...own }),
      [
        {
          type: "update-layer",
          id: "layer-1",
          patch: isO1(machine.id)
            ? { name: names.print, process: "print-and-cut" }
            : { name: names.engrave, process: "engrave-vector" },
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

/** Whether a laser works on a drawing, so that its layers take their values from a material. */
export function startsWithLaser(document: Document): boolean {
  const machine = machineOf(document.artboard)?.id;
  return machine !== "c1" && !isO1(machine);
}
