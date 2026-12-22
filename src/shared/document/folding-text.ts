/**
 * Words on a card or an envelope that folds, which the C1 draws in one line: a name in
 * gold foil on the front of a card, with its hot foil pen, or an address on an
 * envelope, with its pen. The words are a text of a single-line font, as a plotter
 * draws, centred on the panel that faces out in front once the thing is folded, as
 * large as asked or smaller where they don't fit, on a layer that scores with the tool,
 * a new one where none has it. An outline font would draw each letter twice, round its
 * edge, so that the words take a single-line font only. Plain functions, so that the
 * window and the chat write the same.
 */
import {
  type C1Settings,
  c1SettingsOf,
  c1ToolOf,
  FOIL_COLORS,
  type Foil,
  PEN_COLORS,
  type Pen,
} from "./c1-tools.ts";
import {
  type Folding,
  type FoldingNames,
  foldingEdit,
  foldingFront,
  foldingNames,
} from "./folding.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  newId,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";
import { boundsOf, outlinesOfData } from "./region.ts";
import {
  isSingleLine,
  SINGLE_LINE_FAMILIES,
  SINGLE_LINE_STROKE,
  singleLineFont,
} from "./single-line.ts";
import { sizeForCaps, textOutline } from "./text.ts";

/** The tools of the C1 that write on a card or an envelope. */
export const FOLDING_TEXT_TOOLS = [
  "foil-line",
  "pen-line",
  "emboss-line",
] as const;
export type FoldingTextTool = (typeof FOLDING_TEXT_TOOLS)[number];

/**
 * The words on a folding thing: in a single-line font, by the tool of the C1 with its
 * foil or its pen, the capitals as high as asked in mm.
 */
export interface FoldingText {
  readonly text: string;
  readonly font: string;
  readonly tool: FoldingTextTool;
  readonly foil?: Foil;
  readonly pen?: Pen;
  readonly capHeight: number;
}

/** The words of each kind unless asked otherwise: a name in gold foil, an address in black ink. */
export const FOLDING_TEXT_DEFAULTS: {
  readonly card: Omit<FoldingText, "text">;
  readonly envelope: Omit<FoldingText, "text">;
} = {
  card: {
    font: "Hershey Script",
    tool: "foil-line",
    foil: "gold",
    capHeight: 8,
  },
  envelope: {
    font: "EMS Readability",
    tool: "pen-line",
    pen: "black",
    capHeight: 4,
  },
};

/** How much of the panel the words take at most across and down. */
const FILL = 0.8;

/** The names of a new layer of the tool, by its foil or its pen. */
export interface FoldingTextNames {
  readonly foil: (foil: Foil) => string;
  readonly pen: (pen: Pen) => string;
}

export const FOLDING_TEXT_NAMES: FoldingTextNames = {
  foil: (foil) => `Foil ${foil}`,
  pen: (pen) => `Pen ${pen}`,
};

/** The settings of the tool of the C1 that the words take. */
function settingsOf(text: FoldingText): C1Settings {
  return text.tool === "pen-line"
    ? { tool: "pen-line", pen: text.pen ?? "black" }
    : {
        tool: text.tool,
        foil: text.foil ?? (text.tool === "foil-line" ? "gold" : "none"),
      };
}

/**
 * The step that writes words on a folding thing whose top left corner lies at a point,
 * into its group: on its front panel, centred, on the layer that scores with the tool
 * and its foil or pen, else a new one on top. Throws a DocumentError for a box, for a
 * font of outlines, and for words without a line to draw.
 */
export function foldingTextEdit(
  document: Document,
  folding: Folding,
  place: {
    readonly x: number;
    readonly y: number;
    readonly group: Id;
    readonly name: string;
  },
  text: FoldingText,
  names: FoldingTextNames = FOLDING_TEXT_NAMES,
): { operations: Operation[]; id: Id; layer: Id } {
  const front = foldingFront(folding);
  if (!front) {
    throw new DocumentError(
      "Words go on a card or an envelope, not on a box: write on a box with add_text.",
    );
  }
  const font = singleLineFont(text.font);
  if (!(font && isSingleLine(text.font))) {
    throw new DocumentError(
      `${text.font} is a font of outlines, which the pen or the foil would draw twice, round the edge of each letter: take a single-line font, ${SINGLE_LINE_FAMILIES.join(", ")}.`,
    );
  }
  const size = sizeForCaps(font, text.capHeight);
  const outline = (fontSize: number) =>
    textOutline(font, text.text, fontSize, { align: "center" });
  const first = outline(size);
  const box = first
    ? boundsOf(outlinesOfData(first).lines.concat(outlinesOfData(first).loops))
    : null;
  if (!(first && box)) {
    throw new DocumentError("The words have no letter to draw.", {
      key: "refused.text",
    });
  }
  // Smaller where they don't fit the panel.
  const scale = Math.min(
    1,
    (FILL * front.width) / Math.max(box.width, 1e-9),
    (FILL * front.height) / Math.max(box.height, 1e-9),
  );
  const fontSize = Math.round(size * scale * 100) / 100;
  const d = (scale < 1 ? outline(fontSize) : first) as string;
  const lines = outlinesOfData(d);
  const fitted = boundsOf([...lines.lines, ...lines.loops]) as NonNullable<
    typeof box
  >;
  const settings = settingsOf(text);
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  // A layer that scores with the same tool, foil and pen as it runs, unless its own:
  // words embossed go with the folds.
  const runs = (tool: string | null, own: C1Settings) =>
    `${tool} ${own.foil ?? (tool === "foil-line" ? "gold" : "none")} ${tool === "pen-line" ? (own.pen ?? "black") : ""}`;
  const wanted = runs(settings.tool as string, settings);
  const same = (layer: Layer) =>
    layer.process === "score" &&
    runs(c1ToolOf(layer), c1SettingsOf(layer)) === wanted;
  let layer = running.layers.find(same)?.id;
  if (!layer) {
    layer = newId(running, "layer");
    run({
      type: "add-layer",
      layer: {
        id: layer,
        name:
          settings.tool === "pen-line"
            ? names.pen(settings.pen as Pen)
            : names.foil(settings.foil as Foil),
        visible: true,
        locked: false,
        process: "score",
        c1: settings,
        objects: [],
      },
      index: running.layers.length,
    });
  }
  const id = newId(running, "text");
  // xTool Studio writes its colours in capitals, a drawing in small letters.
  const color = (
    settings.tool === "pen-line"
      ? PEN_COLORS[settings.pen as Pen]
      : FOIL_COLORS[settings.foil as Foil]
  ).toLowerCase();
  const object: DrawObject = {
    id,
    kind: "text",
    name: place.name,
    transform: [
      1,
      0,
      0,
      1,
      round(place.x + front.x + (front.width - fitted.width) / 2 - fitted.x),
      round(place.y + front.y + (front.height - fitted.height) / 2 - fitted.y),
    ],
    style: { fill: null, stroke: color, strokeWidth: SINGLE_LINE_STROKE },
    process: null,
    group: place.group,
    text: text.text,
    fontFamily: text.font,
    fontSize,
    align: "center",
    d,
  };
  run({
    type: "add-object",
    layer,
    index: (running.layers.find((each) => each.id === layer) as Layer).objects
      .length,
    object,
  });
  return { operations, id, layer };
}

const round = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * The step that adds a folding thing with its top left corner at a point, as
 * foldingEdit does, and the words on it where there are any, in its group. Throws as
 * foldingEdit and foldingTextEdit do.
 */
export function foldingWithTextEdit(
  document: Document,
  folding: Folding,
  place: { readonly x: number; readonly y: number; readonly name?: string },
  text: FoldingText | null,
  names: FoldingNames = foldingNames(folding.kind),
  textNames: FoldingTextNames = FOLDING_TEXT_NAMES,
): ReturnType<typeof foldingEdit> & { text?: Id } {
  const made = foldingEdit(document, folding, place, names);
  if (!text) {
    return made;
  }
  let after = document;
  for (const operation of made.operations) {
    after = apply(after, operation).document;
  }
  // The name of the group, as the label of the step says it: "Add Card 1".
  const title = made.label.slice("Add ".length);
  const words = foldingTextEdit(
    after,
    folding,
    {
      x: place.x,
      y: place.y,
      group: made.group,
      name: `${title}: ${(text.text.split("\n")[0] as string).slice(0, 40)}`,
    },
    text,
    textNames,
  );
  return {
    ...made,
    operations: [...made.operations, ...words.operations],
    text: words.id,
  };
}
