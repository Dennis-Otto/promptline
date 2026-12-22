/**
 * What a design keeps among its own objects when it is copied as a whole, as a template
 * put into a drawing or a variant beside it: what the dimension lines of a group
 * measure, what its alignment marks frame, and the picture that a depth map was made
 * from. Each names its objects by their ids, which are others in the copy; an id of the
 * original would stand for whatever object of the drawing has it, so that the X1 laid
 * the wrong lines onto the print.
 */
import type { DrawObject, Group, Id } from "./model.ts";

/** The copy of an object of the design; none for one that isn't copied along. */
export type CopyOf = (id: Id) => Id | undefined;

/**
 * The picture of a depth map whose own stayed behind. No object gets this id, as each
 * new one has its kind and a number, so that no picture drawn later takes its place.
 */
export const LEFT_OUT: Id = "left-out";

/**
 * A group with what it measures and what its marks frame as its copy has them; marks
 * that would frame nothing are marks no more, as those of a copy without its design.
 */
export function linkedGroup(group: Group, copyOf: CopyOf): Group {
  const { measures, marks, ...rest } = group;
  const copied = (ids: readonly Id[]) => ids.flatMap((id) => copyOf(id) ?? []);
  const frames = copied(marks?.frames ?? []);
  return {
    ...rest,
    ...(measures ? { measures: copied(measures) } : {}),
    ...(frames.length > 0 ? { marks: { frames } } : {}),
  };
}

/** The patch that has a depth map name the copy of the picture that it was made from; nothing for any other object. */
export function linkedDepth(object: DrawObject, copyOf: CopyOf): object {
  return object.kind === "image" && object.depth
    ? {
        depth: {
          ...object.depth,
          from: copyOf(object.depth.from) ?? LEFT_OUT,
        },
      }
    : {};
}
