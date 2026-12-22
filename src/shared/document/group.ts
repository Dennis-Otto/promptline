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
  const members = new Set(order);
  return document.layers.flatMap(({ id: layer, objects }) => {
    const moves: Operation[] = [];
    // From the top down, each goes right below the one above it. What lies below one
    // that moves keeps its place, so that each lies where it did as its turn comes.
    let place = -1;
    for (let at = objects.length - 1; at >= 0; at -= 1) {
      const id = objects[at] as Id;
      if (!members.has(id)) {
        continue;
      }
      if (place === -1) {
        place = at;
        continue;
      }
      place -= 1;
      if (at !== place) {
        moves.push({ type: "move-object", id, layer, index: place });
      }
    }
    return moves;
  });
}

/**
 * The step that groups objects, in their order from the bottom up, as a group of an id
 * and a name: they gather on each of their layers, and the groups that hold nothing
 * then go.
 */
export function groupOperations(
  document: Document,
  order: readonly Id[],
  group: { readonly id: Id; readonly name: string },
): Operation[] {
  const members = new Set(order);
  const held = new Set(
    Object.values(document.objects).flatMap((object) =>
      object.group && !members.has(object.id) ? [object.group] : [],
    ),
  );
  return [
    { type: "add-group", group },
    ...gatherMoves(document, order),
    ...order.map(
      (id): Operation => ({
        type: "update-object",
        id,
        patch: { group: group.id },
      }),
    ),
    ...Object.keys(document.groups ?? {}).flatMap((id): Operation[] =>
      held.has(id) ? [] : [{ type: "remove-group", id }],
    ),
  ];
}
