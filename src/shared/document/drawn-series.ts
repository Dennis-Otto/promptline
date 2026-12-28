/**
 * A series of a design with a marked name, each name drawn into it by the picture model
 * before (drawn-names.ts): which objects are the design, and what the worker that makes
 * and nests a series (personal-job.ts) is asked, its texts filled by the same rows.
 */
import type { DrawnNames, LetteredOutline } from "./drawn-names.ts";
import { LETTERING_FIELD, letteredPath, letterings } from "./lettering-edit.ts";
import { boxOfIds } from "./measure.ts";
import { type Document, DocumentError, type Id, type Path } from "./model.ts";
import {
  type PersonalRequest,
  textColumns,
  wholeDesign,
} from "./personalize.ts";
import type { SeriesRow } from "./series.ts";

/** How far a part may stand out of the outline that it lies on, in mm. */
const NEAR = 0.5;

/** The design round an outline where nothing says it: its group, or it with all that lies on it, such as a date. */
function designAround(document: Document, id: Id): Id[] {
  const whole = wholeDesign(document, [id]);
  const box = boxOfIds(document, [id]);
  if (whole.length > 1 || !box) {
    return whole;
  }
  const on = Object.keys(document.objects).filter((each) => {
    const own = boxOfIds(document, [each]);
    return (
      own !== null &&
      own.x >= box.x - NEAR &&
      own.y >= box.y - NEAR &&
      own.x + own.width <= box.x + box.width + NEAR &&
      own.y + own.height <= box.y + box.height + NEAR
    );
  });
  return wholeDesign(document, on);
}

/**
 * The design of some objects that holds a marked name, each group whole, and the outline
 * with the name; without objects, the only one of the drawing. A DocumentError where it
 * holds none, or more than one, as a list has one name for each piece.
 */
export function namedDesign(
  document: Document,
  ids: readonly Id[],
): { readonly design: Id[]; readonly path: Path & LetteredOutline } {
  const marked = letterings(
    document,
    ids.length > 0 ? wholeDesign(document, ids) : undefined,
  );
  const [only] = marked;
  if (!only) {
    throw new DocumentError(
      "The design holds no marked name: mark first where a name stands in its outline.",
    );
  }
  if (marked.length > 1) {
    throw new DocumentError(
      `The design holds ${marked.length} marked names, and a list has one for each piece: ${marked.map((each) => each.lettering.text).join(", ")}.`,
    );
  }
  return {
    design:
      ids.length > 0
        ? wholeDesign(document, ids)
        : designAround(document, only.id),
    path: letteredPath(document, only.id) as Path & LetteredOutline,
  };
}

/** The series of a design with the drawn names of a list, its texts filled by the same rows. */
export function drawnRequest(
  document: Document,
  design: readonly Id[],
  rows: readonly SeriesRow[],
  drawn: DrawnNames,
): PersonalRequest {
  if (rows.length === 0) {
    throw new DocumentError("A series of names needs at least one name.");
  }
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return {
    design,
    text: drawn.id,
    texts: {
      ...textColumns(document, design, drawn.id, columns),
      [drawn.id]: LETTERING_FIELD,
    },
    rows,
    fit: { kind: "box" },
    drawn,
  };
}
