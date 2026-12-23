/**
 * The way from older formats of the document to the one of this Promptline: one step
 * from each format to the next, so that a file of any older version opens, and a file
 * that it saves again has the format of today. A format newer than this Promptline
 * knows is refused, with a word that a newer Promptline reads it.
 */
import { boxOf } from "./check.ts";
import {
  DocumentError,
  type DrawObject,
  FORMAT_VERSION,
  type Matrix,
  type PlateSize,
  plateCorner,
} from "./model.ts";

/** The document as JSON, before it is checked. */
export type RawDocument = Readonly<Record<string, unknown>>;

/** A step from one format to the next: the data of the older format in, the newer out. */
export type Migration = (raw: RawDocument) => RawDocument;

/** The space between the plates side by side in the format 1, in mm. */
const ROW_SPACE = 20;

/**
 * From the format 1, whose plates lay side by side in one row, 20 mm apart, to the
 * format 2, whose plates lie in rows (plateCorner): each object moves from its plate's
 * place in the row to that plate's place in the rows, its plate by the middle of its
 * box as the format 1 counted it, and without its formulas of x and y, which would put
 * it back; the drafts of variants stay beside the artboard. Data that isn't a document
 * of plates goes through as it is, for the check of the document to judge.
 */
export function platesInRows(raw: RawDocument): RawDocument {
  const plates = raw.plates;
  const artboard = raw.artboard as PlateSize | undefined;
  const objects = raw.objects as Record<string, DrawObject> | undefined;
  if (
    typeof plates !== "number" ||
    plates <= 1 ||
    typeof artboard?.width !== "number" ||
    typeof artboard.height !== "number" ||
    !objects ||
    typeof objects !== "object"
  ) {
    return raw;
  }
  const stride = artboard.width + ROW_SPACE;
  const moved = Object.fromEntries(
    Object.entries(objects).map(([id, object]) => {
      const transform = object?.transform as Matrix | undefined;
      // The drafts B and C of variants lie beside the artboard, on no plate.
      if (
        !Array.isArray(transform) ||
        (object.variant !== undefined && object.variant !== "A")
      ) {
        return [id, object];
      }
      let middle = transform[4];
      try {
        const box = boxOf(object);
        middle = box ? box.x + box.width / 2 : middle;
      } catch {
        // An object that can't be measured is judged by the check of the document.
      }
      const plate = Math.min(
        Math.max(Math.floor((middle + ROW_SPACE / 2) / stride), 0),
        plates - 1,
      );
      const [left, top] = plateCorner(artboard, plate);
      const [by, down] = [left - plate * stride, top];
      if (by === 0 && down === 0) {
        return [id, object];
      }
      const [a, b, c, d, e, f] = transform;
      const { x: _x, y: _y, ...formulas } = object.formulas ?? {};
      return [
        id,
        {
          ...object,
          transform: [a, b, c, d, e + by, f + down],
          ...(object.formulas ? { formulas } : {}),
        },
      ];
    }),
  );
  return { ...raw, objects: moved };
}

/**
 * The step from each format to the next, by the format that it reads: a step 1 takes
 * a document of the format 1 to the format 2. A change of the format adds its step
 * here, and a fixture of the old format beside the others in test/fixtures/formats,
 * which the tests open.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: platesInRows,
  // The format 3 changed the file, not the document: its pictures are entries of
  // their own, which unpackProjectFile puts back before the document comes here.
  2: (raw) => raw,
};

/**
 * The data of a document in the format `to`, through the steps from its own format;
 * a DocumentError where its format is none, newer, or one without a way to `to`.
 */
export function migrated(
  raw: RawDocument,
  to: number = FORMAT_VERSION,
  steps: Readonly<Record<number, Migration>> = MIGRATIONS,
): RawDocument {
  const from = raw.version;
  if (typeof from !== "number" || !Number.isInteger(from) || from < 1) {
    throw new DocumentError(
      `The document has no format that Promptline knows: ${String(from)}.`,
    );
  }
  if (from > to) {
    throw new DocumentError(
      `The document has the format ${from}; this Promptline reads up to the format ${to}. A newer Promptline reads it.`,
      { key: "file.newer" },
    );
  }
  let data = raw;
  for (let version = from; version < to; version += 1) {
    const step = steps[version];
    if (!step) {
      throw new DocumentError(
        `The document has the format ${from}, for which this Promptline knows no way to the format ${to}.`,
      );
    }
    data = { ...step(data), version: version + 1 };
  }
  return data;
}
