/**
 * What a part takes along that is placed anew the other way round: its lying texts and
 * pictures read from the opposite side then, as the front axle of a car whose word
 * stood on its head once the axle was turned to meet its frame. Which side a text on a
 * lying face should read from, only the maker knows, as a loading bed reads from the
 * tail and a bonnet from the front, so this is no finding of the check: it tells whoever
 * turned the part, at once, what turned with it.
 */
import { frameOf, type Placement } from "../document/assembly.ts";
import type { Document, DrawObject, Id } from "../document/model.ts";
import type { ChosenPart } from "./build.ts";
import { partFaces, readsFrom, type Side } from "./mark-check.ts";
import { faceObjects } from "./marks.ts";
import { dialMarks, helpsToBuild, markTop, WALL_LEAN } from "./upright.ts";

/** A text or a picture that reads from the opposite side since its part was placed anew. */
export interface TurnedMark {
  readonly mark: Id;
  readonly part: Id;
  /** The side that it reads from now, and the one before. */
  readonly reads: Side;
  readonly before: Side;
}

/** The side across from each. */
const ACROSS: Readonly<Record<Side, Side>> = {
  front: "back",
  back: "front",
  left: "right",
  right: "left",
};

/** How near two directions point the same way to count as one: within 30°. */
const SAME = Math.cos(Math.PI / 6);

/** Whether a part turned half round about the upright, whatever its place. */
function halfRound(before: Placement, after: Placement): boolean {
  const [old, now] = [frameOf(before), frameOf(after)];
  return (["x", "down", "normal"] as const).every((axis) => {
    const [a, b] = [old[axis], now[axis]];
    return a[2] * b[2] - a[0] * b[0] - a[1] * b[1] >= SAME;
  });
}

/**
 * The texts and pictures on lying faces that read from the opposite side since the parts
 * were placed as they are now; none where most of the piece turned with them, as a piece
 * turned whole, and none round a dial, of a mechanism, or that help to build.
 */
export function turnedMarks(
  document: Document,
  before: Readonly<Record<string, Placement>>,
  chosen: readonly ChosenPart[],
): TurnedMark[] {
  const again = chosen.flatMap((each) => {
    const old = before[each.part.id];
    return old ? [{ each, turned: halfRound(old, each.placement) }] : [];
  });
  const turned = again.filter((part) => part.turned);
  if (turned.length * 2 > again.length) {
    return [];
  }
  return turned.flatMap(({ each }) =>
    partFaces(document, each, 0)
      .filter(({ drawn, normal }) => drawn && Math.abs(normal[2]) > WALL_LEAN)
      .flatMap((face) => {
        const ids = faceObjects(document, face.area);
        const dial = dialMarks(document, ids, face.area.box);
        return ids.flatMap((id): TurnedMark[] => {
          const object = document.objects[id] as DrawObject;
          const top = markTop(object);
          const reads = top && readsFrom(face, top);
          return reads &&
            !dial.has(id) &&
            !document.groups?.[object.group ?? ""]?.mechanism &&
            !helpsToBuild(document, object)
            ? [{ mark: id, part: each.part.id, reads, before: ACROSS[reads] }]
            : [];
        });
      }),
  );
}
