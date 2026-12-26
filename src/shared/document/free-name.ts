/** The names that new objects take, each an alias of one object. */
import type { Document } from "./model.ts";

/**
 * The first of a name, the name with 2, with 3 … that no object has, nor a group that
 * holds any: one that holds nothing, as an older file may have it, takes no name.
 */
export function firstFreeName(document: Document, base: string): string {
  const taken = new Set<string>();
  for (const object of Object.values(document.objects)) {
    taken.add(object.name);
    const group = object.group && document.groups?.[object.group];
    if (group) {
      taken.add(group.name);
    }
  }
  let number = 1;
  while (taken.has(number === 1 ? base : `${base} ${number}`)) {
    number += 1;
  }
  return number === 1 ? base : `${base} ${number}`;
}
