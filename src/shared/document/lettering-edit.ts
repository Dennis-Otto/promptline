/**
 * The steps of a name within the outline of a design: where it stands and what it says
 * marked, so that another can take its place, and the outline with another name in the
 * place of the old one. Plain functions, for the window, the main process and the tests.
 */
import {
  LEAST_AREA,
  type Lettering,
  type LetteringBox,
  type LetteringDraft,
  letteringText,
  MAX_LETTERING,
  tidyArea,
} from "./lettering.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  IDENTITY,
  type Id,
  type Path,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { invert } from "./path-clip.ts";
import { transformedPath } from "./path-data.ts";
import { type Bounds, boundsOf, moved, outlinesOfData } from "./region.ts";

/** The field of a template that a name within an outline fills, as {Name} of its texts does. */
export const LETTERING_FIELD = "Name";

/** The closest two rooms of a name lie for no drawing to have to move, in mm. */
const SAME = 1e-4;

/** The box of the closed outlines of path data in its own mm; null for none that is an area. */
export function outlineBox(d: string): Bounds | null {
  const box = boundsOf(outlinesOfData(d, IDENTITY, true).loops);
  return box && box.width > 0 && box.height > 0 ? box : null;
}

/** The room of the name of a path in its own mm. */
export function letteringRoom(
  d: string,
  { area }: Pick<Lettering, "area">,
): LetteringBox | null {
  const box = outlineBox(d);
  return (
    box && {
      x: box.x + area.x * box.width,
      y: box.y + area.y * box.height,
      width: area.width * box.width,
      height: area.height * box.height,
    }
  );
}

/** A room in the path's own mm as shares of the box of its outline, within it. */
export function sharesOf(room: LetteringBox, box: Bounds): Lettering["area"] {
  const share = (from: number, to: number, start: number, size: number) => {
    const low = Math.min(1 - LEAST_AREA, Math.max(0, (from - start) / size));
    const high = Math.min(1, Math.max(low + LEAST_AREA, (to - start) / size));
    return [low, high - low] as const;
  };
  const [x, width] = share(room.x, room.x + room.width, box.x, box.width);
  const [y, height] = share(room.y, room.y + room.height, box.y, box.height);
  return tidyArea({ x, y, width, height });
}

/** The path that holds a name to change, by its id; null for another object. */
export function letteredPath(
  document: Document,
  id: Id,
): (Path & { readonly lettering: Lettering }) | null {
  const object = document.objects[id];
  return object?.kind === "path" && object.lettering
    ? (object as Path & { readonly lettering: Lettering })
    : null;
}

/** The names to change of a drawing, or of the objects named, in the order of its layers. */
export function letterings(
  document: Document,
  ids?: readonly Id[],
): { readonly id: Id; readonly lettering: Lettering }[] {
  const wanted = ids && new Set(ids);
  return document.layers.flatMap((layer) =>
    layer.objects.flatMap((id) => {
      const path = letteredPath(document, id);
      return path && (!wanted || wanted.has(id))
        ? [{ id, lettering: path.lettering }]
        : [];
    }),
  );
}

/**
 * The step that keeps the name within the outline of a path, or takes its mark away;
 * null where it holds that one already.
 */
export function markAreaEdit(
  document: Document,
  id: Id,
  lettering: Lettering | null,
): { label: string; operations: Operation[] } | null {
  const before = letteredPath(document, id)?.lettering ?? null;
  if (JSON.stringify(before) === JSON.stringify(lettering)) {
    return null;
  }
  return {
    label: lettering
      ? `Mark the name ${lettering.text}`
      : "Take the mark of the name away",
    operations: [
      {
        type: "update-object",
        id,
        patch: { lettering: lettering ?? undefined },
      },
    ],
  };
}

/**
 * The name that an outline holds: what it says, and the box of its room in mm on the
 * artboard. A DocumentError where the object is no outline, or the room lies beside it.
 */
export function letteringAt(
  document: Document,
  id: Id,
  text: string,
  room: LetteringBox,
): Lettering {
  const object = document.objects[id] as DrawObject | undefined;
  if (object?.kind !== "path") {
    throw new DocumentError(
      "Only an outline can hold a name to change: make a picture into a drawing, a text into a path, or the parts of the design one shape first.",
    );
  }
  const box = outlineBox(object.d);
  const back = invert(object.transform);
  if (!box || !back) {
    throw new DocumentError(
      `${object.name} is no closed outline, which alone can hold a name to change.`,
    );
  }
  const corners = [
    [room.x, room.y],
    [room.x + room.width, room.y],
    [room.x, room.y + room.height],
    [room.x + room.width, room.y + room.height],
  ].map((corner) => moved(back, corner as [number, number]));
  const own = boundsOf([corners]) as Bounds;
  if (
    own.x >= box.x + box.width ||
    own.y >= box.y + box.height ||
    own.x + own.width <= box.x ||
    own.y + own.height <= box.y
  ) {
    throw new DocumentError(`The room of the name lies beside ${object.name}.`);
  }
  return { text: askedLettering(text), area: sharesOf(own, box) };
}

/** A name as it is asked for, tidied; a DocumentError for none or one too long. */
export function askedLettering(text: string): string {
  const tidy = letteringText(text);
  if (tidy.length === 0 || tidy.length > MAX_LETTERING) {
    throw new DocumentError(`A name has 1 to ${MAX_LETTERING} characters.`);
  }
  return tidy;
}

/**
 * What an outline becomes with another name: the outline that its picture was traced to,
 * where that picture lay over it, also where it was made another size since, and what it
 * says and where. `area` is the room of the name in the mm of the new outline, and `whole`
 * all of it where the path holds only a part, as its name is an edge of it and shorter.
 * Null where the path is no closed outline any more.
 */
export function letteringPatch(
  path: Pick<Path, "d" | "name"> & { readonly lettering: Lettering },
  {
    text,
    area,
    whole,
  }: Pick<LetteringDraft, "text" | "area"> & {
    readonly whole?: LetteringBox;
  },
  d: string,
): {
  readonly d: string;
  readonly lettering: Lettering;
  readonly name?: string;
} | null {
  const now = letteringRoom(path.d, path.lettering);
  if (!now) {
    return null;
  }
  const [scaleX, scaleY] = [now.width / area.width, now.height / area.height];
  const [dx, dy] = [now.x - area.x * scaleX, now.y - area.y * scaleY];
  const same =
    Math.abs(now.x - area.x) < SAME &&
    Math.abs(now.y - area.y) < SAME &&
    Math.abs(now.width - area.width) < SAME &&
    Math.abs(now.height - area.height) < SAME;
  const laid = same
    ? d
    : (transformedPath(d, [scaleX, 0, 0, scaleY, dx, dy]) as string);
  const name = path.name.replace(path.lettering.text, () => text);
  const room = whole
    ? {
        x: whole.x * scaleX + dx,
        y: whole.y * scaleY + dy,
        width: whole.width * scaleX,
        height: whole.height * scaleY,
      }
    : now;
  return {
    d: laid,
    lettering: { text, area: sharesOf(room, outlineBox(laid) as Bounds) },
    ...(name === path.name ? {} : { name }),
  };
}

/**
 * The step that gives a design another name, as letteringPatch does; its own name goes
 * with it. Null where the object is gone or holds no name any more.
 */
export function letteringEdit(
  document: Document,
  draft: LetteringDraft,
  d: string,
): { label: string; operations: Operation[] } | null {
  const path = letteredPath(document, draft.id);
  const patch = path && letteringPatch(path, draft, d);
  return (
    patch && {
      label: `Change the name to ${draft.text}`,
      operations: [{ type: "update-object", id: draft.id, patch }],
    }
  );
}
