/**
 * Codes as the laser engraves them: a QR code, a DataMatrix, a Code 128 or an EAN-13
 * drawn as one filled path in mm, from the top left corner of the code without its
 * quiet zone. The modules of a square code are merged into few closed outlines, each
 * bar of a barcode is one rectangle, and the text under a barcode is the outline of
 * its letters. Inverted, the light modules and the quiet zone are filled instead, for
 * a material that the laser makes lighter. The path keeps the code it comes from, so
 * that the sheet opens it again. Plain functions, for the window and the chat alike.
 */
import {
  code128Modules,
  ean13Modules,
  eanDigits,
  eanGuard,
  MAX_CODE128_TEXT,
} from "./barcodes.ts";
import {
  type Code,
  type CodeType,
  codePayload,
  codeSummary,
  SQUARE_CODES,
} from "./code-spec.ts";
import { dataMatrixCodewords, dataMatrixModules } from "./datamatrix.ts";
import { type Document, type Id, newId } from "./model.ts";
import { gridOutline } from "./module-outline.ts";
import type { Operation } from "./operations.ts";
import { qrModules } from "./qr.ts";
import {
  capShare,
  movedPath,
  type OutlineFont,
  textOutline,
  textWidth,
} from "./text.ts";

/** Why a code can't be drawn. */
export const CODE_REFUSALS = [
  "tooLong",
  "ascii",
  "latin1",
  "digits",
  "check",
  "font",
] as const;
export type CodeRefusal = (typeof CODE_REFUSALS)[number];

/** Why not, in a sentence for the agent; the check digit that an EAN-13 should end in. */
export function refusalText(why: CodeRefusal, check?: number): string {
  switch (why) {
    case "tooLong":
      return "The text is too long for this code: take a shorter one, a lower level of correction, or a QR code.";
    case "ascii":
      return `Code 128 takes up to ${MAX_CODE128_TEXT} characters of plain ASCII: letters without umlauts, digits, spaces and signs.`;
    case "latin1":
      return "A DataMatrix takes the characters of Latin-1, umlauts too, but no € or emoji.";
    case "digits":
      return "An EAN-13 takes 12 digits, or 13 with its check digit.";
    case "check":
      return `The last digit of this EAN-13 is its check digit, which is ${check}.`;
    case "font":
      return "The text under the bars needs the font, which isn't loaded yet.";
  }
}

/** What a code draws: its path data, how many modules it is across, and the text it holds. */
export interface CodeDrawing {
  readonly d: string;
  readonly modules: number;
  readonly payload: string;
}

export type CodeDrawn =
  | CodeDrawing
  | { readonly why: CodeRefusal; readonly check?: number };

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** A rectangle as path data, clockwise on the screen, or the other way round for a hole. */
function rectangle(
  left: number,
  top: number,
  right: number,
  bottom: number,
  hole = false,
): string {
  const [l, t, r, b] = [left, top, right, bottom].map(tidy);
  return hole
    ? `M${l} ${t} V${b} H${r} V${t} Z`
    : `M${l} ${t} H${r} V${b} H${l} Z`;
}

/** A line of text as path data, its capitals so high, its middle at x and the top of its capitals at y. */
function label(
  font: OutlineFont,
  text: string,
  size: number,
  x: number,
  y: number,
): string {
  const scale = size / font.unitsPerEm;
  const top = font.ascender * scale - capShare(font) * size;
  const width = textWidth(font, text, size);
  const d = textOutline(font, text, size) as string;
  return movedPath(d, (px, py) => [px + x - width / 2, py + y - top]);
}

/** The modules of a square code, or why it has none. */
function squareModules(code: Code, payload: string): boolean[][] | CodeRefusal {
  if (code.type === "qr") {
    return qrModules(payload, code.level ?? "M") ?? "tooLong";
  }
  return (
    dataMatrixModules(payload) ??
    (dataMatrixCodewords(payload) ? "tooLong" : "latin1")
  );
}

/** A square code: its modules merged into outlines, or the light ones and the quiet zone where inverted. */
function squareDrawing(code: Code, payload: string): CodeDrawn {
  const modules = squareModules(code, payload);
  if (typeof modules === "string") {
    return { why: modules };
  }
  const count = modules.length;
  const step = code.width / count;
  if (!code.invert) {
    return { d: gridOutline(modules, step), modules: count, payload };
  }
  const quiet = code.quiet;
  const grid = Array.from({ length: count + 2 * quiet }, (_, y) =>
    Array.from(
      { length: count + 2 * quiet },
      (_, x) => modules[y - quiet]?.[x - quiet] !== true,
    ),
  );
  return {
    d: gridOutline(grid, step, [-quiet * step, -quiet * step]),
    modules: count,
    payload,
  };
}

/** The bars of a barcode and the text it shows beneath, or why it has none. */
function barcodeModules(
  type: Exclude<CodeType, "qr" | "datamatrix">,
  payload: string,
):
  | { readonly bars: boolean[]; readonly text: string }
  | { readonly why: CodeRefusal; readonly check?: number } {
  if (type === "code128") {
    const bars = code128Modules(payload);
    return bars ? { bars, text: payload } : { why: "ascii" };
  }
  const digits = eanDigits(payload);
  return "why" in digits
    ? digits
    : { bars: ean13Modules(digits.digits), text: digits.digits };
}

/**
 * A barcode: each bar a rectangle, those of the guards of an EAN-13 longer where its
 * digits stand between them; inverted, the spaces, the quiet zones and a margin above
 * and below filled around the bars. Its text comes beneath, as an EAN-13 shows it, its
 * first digit left of the bars and six under each half, or centred under a Code 128.
 */
function barcodeDrawing(
  code: Code,
  payload: string,
  font: OutlineFont | null,
): CodeDrawn {
  const made = barcodeModules(
    code.type as Exclude<CodeType, "qr" | "datamatrix">,
    payload,
  );
  if ("why" in made) {
    return made;
  }
  const { bars, text } = made;
  if (code.label && !font) {
    return { why: "font" };
  }
  const count = bars.length;
  const step = code.width / count;
  const height = code.height;
  const ean = code.type === "ean13";
  const invert = code.invert === true;
  const guards = ean && code.label === true && !invert;
  const parts: string[] = invert
    ? [
        rectangle(
          -code.quiet * step,
          -2 * step,
          (count + code.quiet) * step,
          height + 2 * step,
        ),
      ]
    : [];
  for (let start = 0; start < count; start += 1) {
    if (!bars[start] || bars[start - 1]) {
      continue;
    }
    let end = start;
    while (bars[end]) {
      end += 1;
    }
    const bottom = guards && eanGuard(start) ? height + 5 * step : height;
    parts.push(rectangle(start * step, 0, end * step, bottom, invert));
  }
  if (code.label && font) {
    const below = invert ? height + 2 * step : height;
    if (ean) {
      const size = (7 * step) / capShare(font);
      const middles = [
        -6,
        ...[0, 1, 2, 3, 4, 5].map((at) => 6.5 + 7 * at),
        ...[0, 1, 2, 3, 4, 5].map((at) => 53.5 + 7 * at),
      ];
      [...text].forEach((digit, at) => {
        parts.push(
          label(
            font,
            digit,
            size,
            (middles[at] as number) * step,
            below + step,
          ),
        );
      });
    } else {
      // The capitals eight modules high, or less where the text would be wider than the bars.
      const cap = Math.min(8 * step, height * 0.3);
      const size = cap / capShare(font);
      const wide = textWidth(font, text, size);
      const fitted = wide > code.width ? (size * code.width) / wide : size;
      parts.push(
        label(
          font,
          text,
          fitted,
          code.width / 2,
          below + Math.max(step, cap * 0.25),
        ),
      );
    }
  }
  return { d: parts.join(" "), modules: count, payload };
}

/**
 * The path data of a code, from the top left corner of its first module, or why it
 * can't be drawn. The font draws the text under a barcode; null where it isn't loaded.
 */
export function codeDrawing(code: Code, font: OutlineFont | null): CodeDrawn {
  const payload = codePayload(code.content);
  return SQUARE_CODES.includes(code.type)
    ? squareDrawing(code, payload)
    : barcodeDrawing(code, payload, font);
}

/** The English name of each kind, for the steps of the history. */
const KIND_NAMES: Readonly<Record<CodeType, string>> = {
  qr: "QR code",
  datamatrix: "DataMatrix",
  code128: "barcode",
  ean13: "barcode",
};

/** Where a new code goes: its layer, the top left corner of its first module, and its name. */
export interface CodePlace {
  readonly layer: Id;
  readonly x: number;
  readonly y: number;
  readonly name: string;
}

/**
 * The step that adds a code where given, black and filled, at the top of its layer;
 * or that draws the code of an object again, in its place, from new numbers.
 */
export function codeEdit(
  document: Document,
  code: Code,
  drawing: CodeDrawing,
  target: CodePlace | { readonly id: Id },
): { label: string; operations: Operation[]; ids: Id[] } {
  const summary = codeSummary(code.content);
  if ("id" in target) {
    return {
      label: `Change the code of ${summary}`,
      operations: [
        {
          type: "update-object",
          id: target.id,
          patch: { d: drawing.d, code },
        },
      ],
      ids: [target.id],
    };
  }
  const id = newId(document, "path");
  const layer = document.layers.find(
    (each) => each.id === target.layer,
  ) as Document["layers"][number];
  return {
    label: `Add the ${KIND_NAMES[code.type]} of ${summary}`,
    operations: [
      {
        type: "add-object",
        layer: layer.id,
        index: layer.objects.length,
        object: {
          id,
          kind: "path",
          name: target.name,
          transform: [1, 0, 0, 1, target.x, target.y],
          style: { fill: "#000000", stroke: null, strokeWidth: 0 },
          process: null,
          d: drawing.d,
          code,
        },
      },
    ],
    ids: [id],
  };
}
