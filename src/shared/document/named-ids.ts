/**
 * The ids that a document still names though nothing has them any more, such as that of
 * a panel that was deleted while its hole keeps to a side of it. A new object never gets
 * one of them: the hole went onto the first shape drawn after the panel, a label into
 * the middle of it, and a finding that the user let stand for the old object kept quiet
 * about the new one.
 */
import { objectIndex } from "./lineage.ts";
import type { Document, DrawObject, Id } from "./model.ts";

/** What an object names beside its group: what it follows, runs along or was made from. */
function namedBy(object: DrawObject): Id[] {
  const { follows, centres } = object;
  const ids = [follows?.id, centres?.id];
  if (object.kind === "path") {
    ids.push(...(object.constraints ?? []).map(({ on }) => on?.id));
  } else if (object.kind === "text") {
    ids.push(object.along?.id, object.arcFrom?.id);
  } else if (object.kind === "image") {
    ids.push(object.depth?.from, object.clip);
  }
  return ids.filter((id) => id !== undefined);
}

/** The objects that name another, of which most drawings have few. */
const naming = objectIndex((object) => namedBy(object).length > 0);

/** The object of a part: its id is that of the part, or the part's with the place of its outline off. */
const objectOfPart = (part: string): Id => part.replace(/:\d+$/, "");

const known = new WeakMap<Document, ReadonlySet<Id>>();

/** The ids that something in a document names, but no object, group or layer has. */
export function goneIds(document: Document): ReadonlySet<Id> {
  const kept = known.get(document);
  if (kept) {
    return kept;
  }
  const { objects, groups = {}, assembly, check, layers } = document;
  const names = [
    ...naming(objects).flatMap((id) => namedBy(objects[id] as DrawObject)),
    ...Object.values(groups).flatMap(({ measures = [], marks }) =>
      measures.concat(marks?.frames ?? []),
    ),
    ...Object.keys(assembly?.parts ?? {}),
    ...Object.keys(assembly?.left ?? {}),
    ...Object.values(assembly?.joints ?? {}).flatMap(({ part, base }) =>
      base === null ? [part] : [part, base],
    ),
    // A key of a finding is its kind and the ids of what it is about, kind:id+id.
    ...[...(check?.accepted ?? []), ...(check?.source ?? [])].flatMap((key) =>
      key.slice(key.indexOf(":") + 1).split("+"),
    ),
  ];
  const gone = new Set<Id>();
  for (const name of names) {
    const id = objectOfPart(name);
    if (!(Object.hasOwn(objects, id) || Object.hasOwn(groups, id))) {
      gone.add(id);
    }
  }
  for (const { id } of layers) {
    gone.delete(id);
  }
  known.set(document, gone);
  return gone;
}

/**
 * The objects that name one of these beside them: what follows a side of it, keeps its
 * middle, is pinned on it or runs along it, and loses that hold as it goes.
 */
export function namersOf(document: Document, ids: Iterable<Id>): Id[] {
  const going = new Set(ids);
  return [...naming(document.objects)].filter(
    (id) =>
      !going.has(id) &&
      namedBy(document.objects[id] as DrawObject).some((name) =>
        going.has(name),
      ),
  );
}
