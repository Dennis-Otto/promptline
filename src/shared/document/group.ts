/**
 * How objects come together in a group: each stays on its layer, and so keeps its
 * process, as the outline of a sign to cut and its text to engrave do; on each layer the
 * members gather below the top one of the group there, in their order. The window and
 * the MCP server group by it alike.
 */
import type { Document, Id } from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/**
 * The moves that bring the objects of a group together on each of their layers, for
 * objects in their order from the bottom up; none for one that lies there already.
 */
export function gatherMoves(
  document: Document,
  order: readonly Id[],
): Operation[] {
  let running = document;
  const moves: Operation[] = [];
  for (const { id: layer } of document.layers) {
    const here = (at: Document) =>
      (
        at.layers.find(
          (each) => each.id === layer,
        ) as Document["layers"][number]
      ).objects;
    const members = order.filter((id) => here(document).includes(id));
    // From the top down, each goes right below the one above it.
    for (let at = members.length - 2; at >= 0; at -= 1) {
      const member = members[at] as Id;
      const above = members[at + 1] as Id;
      const objects = here(running);
      if (objects[objects.indexOf(above) - 1] === member) {
        continue;
      }
      const index = objects.filter((each) => each !== member).indexOf(above);
      const move: Operation = { type: "move-object", id: member, layer, index };
      running = apply(running, move).document;
      moves.push(move);
    }
  }
  return moves;
}
