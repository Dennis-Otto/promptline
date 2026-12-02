/**
 * The document that Promptline starts with: an empty artboard of the working area of
 * the X1, with a layer to cut and one to engrave, named in the language of the window.
 */
import { createDocument, type Document } from "./model.ts";
import { applyAll } from "./operations.ts";

const START_NAMES = {
  en: { cut: "Cut", engrave: "Engrave" },
  de: { cut: "Schnitt", engrave: "Gravur" },
} as const;

export function startDocument(locale: "en" | "de" = "en"): Document {
  const names = START_NAMES[locale];
  // The working area of the xTool X1.
  return applyAll(createDocument({ width: 615, height: 320 }), [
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
  ]).document;
}
