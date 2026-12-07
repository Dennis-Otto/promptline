/**
 * The way from older formats of the document to the one of this Promptline: one step
 * from each format to the next, so that a file of any older version opens, and a file
 * that it saves again has the format of today. A format newer than this Promptline
 * knows is refused, with a word that a newer Promptline reads it.
 */
import { DocumentError, FORMAT_VERSION } from "./model.ts";

/** The document as JSON, before it is checked. */
export type RawDocument = Readonly<Record<string, unknown>>;

/** A step from one format to the next: the data of the older format in, the newer out. */
export type Migration = (raw: RawDocument) => RawDocument;

/**
 * The step from each format to the next, by the format that it reads: a step 1 takes
 * a document of the format 1 to the format 2. None yet, as the format is still 1; a
 * change of the format adds its step here, and a fixture of the old format beside the
 * others in test/fixtures/formats, which the tests open.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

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
