/**
 * How objects come together in a group: each stays on its layer, and so keeps its
 * process, as the outline of a sign to cut and its text to engrave do; on each layer the
 * members gather below the top one of the group there, in their order. The window and
 * the MCP server group by it alike.
 */
import type { Document, Id } from "./model.ts";
import type { Operation } from "./operations.ts";

/**
 * The moves that bring the objects of a group together on each of their layers, for
 * objects in their order from the bottom up; none for one that lies there already.
 */
export function gatherMoves(
  document: Document,
  order: readonly Id[],
): Operation[] {
  const moves: Operation[] = [];
  for (const { id: layer, objects: lying } of document.layers) {
    const here = new Set(lying);
    const members = order.filter((id) => here.has(id));
    // The layer as the moves so far leave it, which each move changes in its place: a
    // drawing of its own for each took a group of thousands seconds.
    const objects = [...lying];
    // From the top down, each goes right below the one above it.
    for (let at = members.length - 2; at >= 0; at -= 1) {
      const member = members[at] as Id;
      const above = objects.indexOf(members[at + 1] as Id);
      if (objects[above - 1] === member) {
        continue;
      }
      // It comes from further down, so that the one above it goes down by one first.
      const index = above - 1;
      objects.splice(objects.indexOf(member), 1);
      objects.splice(index, 0, member);
      moves.push({ type: "move-object", id: member, layer, index });
    }
  }
  return moves;
}
