/**
 * Spread along a side: an object that follows a side of a path or a rectangle, and
 * copies of it, evenly along the side as one step, such as a row of holes along the
 * edge of a panel. Each copy follows the side as the object does, so that the row
 * keeps its spacing when the side changes. A plain function, for the window and the
 * chat alike.
 */
import { type Document, type Id, type Layer, newId } from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/** How many objects a side takes at most, the object and its copies. */
export const MAX_ALONG = 100;

/**
 * The step that spreads an object that follows a side and copies of it evenly along
 * the side, `count` in all, each at the middle of its share of the side, with the ids
 * of all of them, the object first; why not for an object that follows nothing, or a
 * count out of 2 to MAX_ALONG.
 */
export function spreadEdit(
  document: Document,
  id: Id,
  count: number,
): { label: string; operations: Operation[]; ids: Id[] } | string {
  const object = document.objects[id];
  const follows = object?.follows;
  if (!(object && follows)) {
    return "Select one object that follows a side.";
  }
  if (!Number.isInteger(count) || count < 2 || count > MAX_ALONG) {
    return `The count takes 2 to ${MAX_ALONG}.`;
  }
  // To a millionth of the side: to a thousandth, holes along 600 mm lay up to half a mm off.
  const share = (place: number) =>
    Math.round(((place + 0.5) / count) * 1e6) / 1e6;
  let running = document;
  const operations: Operation[] = [];
  const run = (operation: Operation) => {
    running = apply(running, operation).document;
    operations.push(operation);
  };
  run({
    type: "update-object",
    id,
    patch: { follows: { ...follows, at: share(0) } },
  });
  const layer = document.layers.find((each) =>
    each.objects.includes(id),
  ) as Layer;
  // A formula of its place would put a copy back onto the object.
  const { formulas, ...plain } = object;
  const { x: _x, y: _y, ...sized } = formulas ?? {};
  const copies: Id[] = [];
  for (let place = 1; place < count; place += 1) {
    const copy = newId(running, object.kind);
    run({
      type: "add-object",
      layer: layer.id,
      index: (running.layers.find((each) => each.id === layer.id) as Layer)
        .objects.length,
      object: {
        ...plain,
        ...(Object.keys(sized).length > 0 ? { formulas: sized } : {}),
        id: copy,
        name: `${object.name} ${place + 1}`,
        follows: { ...follows, at: share(place) },
      },
    });
    copies.push(copy);
  }
  return {
    label: `Spread ${count} objects along a side`,
    operations,
    ids: [id, ...copies],
  };
}
