/**
 * The paths of a group that numbers draw, such as the panels of a box or the parts of a
 * kit, in the order in which the numbers draw them. The order of the cuts and a change
 * of the stacking put them in another order in their layer, so each is told by its path
 * data rather than by its place, and of paths alike, as the front and the back of a box,
 * by its name; one whose data was changed since takes a place that is left, in the order
 * of the layers. Plain functions, for whatever draws, assembles or checks them.
 */
import type { Document, Id } from "./model.ts";

/** A path as numbers draw it: its data, and its name after that of its group. */
export interface Drawn {
  readonly name: string;
  readonly d: string;
}

/** A path of a group as it is, and the layer that it lies on. */
export interface Member extends Drawn {
  readonly id: Id;
  readonly layer: Id;
}

/** The paths of a group, in the order in which its numbers draw them. */
export function drawnMembers(
  document: Document,
  group: Id,
  drawn: readonly Drawn[],
): Member[] {
  const left = document.layers.flatMap((layer) =>
    layer.objects.flatMap((id): Member[] => {
      const object = document.objects[id];
      return object?.kind === "path" && object.group === group
        ? [{ id, layer: layer.id, name: object.name, d: object.d }]
        : [];
    }),
  );
  const places: (Member | undefined)[] = drawn.map(() => undefined);
  // First each that is as it was drawn, then those of another name, then the others.
  for (const fits of [
    (member: Member, { name, d }: Drawn) =>
      member.d === d && member.name.endsWith(name),
    (member: Member, { d }: Drawn) => member.d === d,
    () => true,
  ]) {
    for (const [at, path] of drawn.entries()) {
      const found = places[at]
        ? -1
        : left.findIndex((each) => fits(each, path));
      if (found >= 0) {
        [places[at]] = left.splice(found, 1);
      }
    }
  }
  return [...places.filter((member) => member !== undefined), ...left];
}
