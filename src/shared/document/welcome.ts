/**
 * The document that a new window opens with, until projects can be opened: a few
 * shapes on the working area of a laser, each layer with its process.
 */
import { History } from "./history.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  IDENTITY,
} from "./model.ts";

const STAR =
  "M 50 0 L 61.8 35.4 L 100 35.4 L 69.1 57.3 L 80.9 92.7 L 50 70.8 L 19.1 92.7 L 30.9 57.3 L 0 35.4 L 38.2 35.4 Z";

export function welcomeDocument(): Document {
  const history = new History(createDocument({ width: 300, height: 200 }));
  history.commit({
    label: "Welcome",
    author: { kind: "user" },
    operations: [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { name: "Cut", process: "cut" },
      },
      {
        type: "add-layer",
        layer: {
          id: "engrave",
          name: "Engrave",
          visible: true,
          locked: false,
          process: "engrave-vector",
          objects: [],
        },
        index: 1,
      },
      {
        type: "add-object",
        layer: "layer-1",
        index: 0,
        object: {
          id: "frame",
          kind: "rect",
          name: "Frame",
          transform: [1, 0, 0, 1, 20, 20],
          style: { ...DEFAULT_STYLE, stroke: "#d6336c" },
          process: null,
          width: 260,
          height: 160,
          cornerRadius: 8,
        },
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: {
          id: "star",
          kind: "path",
          name: "Star",
          transform: [1, 0, 0, 1, 40, 50],
          style: { fill: "#1c7ed6", stroke: null, strokeWidth: 0 },
          process: null,
          d: STAR,
        },
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 1,
        object: {
          id: "circle",
          kind: "ellipse",
          name: "Circle",
          transform: [1, 0, 0, 1, 210, 100],
          style: { fill: "#f59f00", stroke: "#000000", strokeWidth: 0.5 },
          process: null,
          radiusX: 40,
          radiusY: 40,
        },
      },
      {
        type: "add-object",
        layer: "engrave",
        index: 2,
        object: {
          id: "title",
          kind: "text",
          name: "Title",
          transform: IDENTITY,
          style: DEFAULT_STYLE,
          process: null,
          text: "Promptline",
          fontFamily: "Inter",
          fontSize: 12,
        },
      },
    ],
  });
  return history.document;
}
