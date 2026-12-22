/**
 * Variants side by side: two or three drafts of a design for the user to choose from,
 * A on the artboard and B and C beside it to the right, each as far further as the
 * artboard is wide and a gap. An object of a draft names its variant; taking one moves
 * it onto the artboard and removes the others, in one step. Plain functions, for the
 * window, the main process and the tests.
 */
import { linkedDepth, linkedGroup } from "./copied-links.ts";
import type { Document, DrawObject, Id } from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";

/** The variants, in their order from the artboard to the right. */
export const VARIANTS = ["A", "B", "C"] as const;
export type VariantName = (typeof VARIANTS)[number];

/** The gap between the places of two variants, in mm. */
export const VARIANT_GAP = 20;

/** How far to the right of the artboard the place of a variant begins, in mm. */
export function variantShift(document: Document, variant: VariantName): number {
  return VARIANTS.indexOf(variant) * (document.artboard.width + VARIANT_GAP);
}

/** The variants of a document and their objects, as variantsOf found them. */
type Variants = readonly {
  readonly name: VariantName;
  readonly ids: readonly Id[];
}[];

/**
 * The variants of each document, which never change for it: the canvas, the step bar
 * and the plates ask for them several times at each step, and each time looked at all
 * the objects of the drawing, 6 ms at 10,000 objects.
 */
const variantsKnown = new WeakMap<Document, Variants>();

/** The variants that the document has objects of, in their order, each with its objects from the bottom up. */
export function variantsOf(document: Document): Variants {
  const known = variantsKnown.get(document);
  if (known) {
    return known;
  }
  const by = new Map<VariantName, Id[]>();
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      const variant = document.objects[id]?.variant;
      if (variant) {
        const ids = by.get(variant) ?? [];
        ids.push(id);
        by.set(variant, ids);
      }
    }
  }
  const variants = Object.freeze(
    VARIANTS.flatMap((name) => {
      const ids = by.get(name);
      return ids ? [Object.freeze({ name, ids: Object.freeze(ids) })] : [];
    }),
  );
  variantsKnown.set(document, variants);
  return variants;
}

/** The relations of an object to others, by their keys. */
const RELATIONS = ["follows", "centres", "along", "arcFrom"] as const;

/** The other object that an object relates to by a key, if any. */
function relation(
  object: DrawObject,
  key: (typeof RELATIONS)[number],
): { readonly id: Id } | undefined {
  return (object as unknown as Record<string, { id: Id } | undefined>)[key];
}

/** An object moved across by dx, without its formula of x, which would put it back. */
function shifted(object: DrawObject, dx: number): ObjectPatch {
  if (dx === 0) {
    return {};
  }
  const [a, b, c, d, e, f] = object.transform;
  const { x, ...formulas } = object.formulas ?? {};
  return {
    transform: [a, b, c, d, e + dx, f],
    ...(x === undefined ? {} : { formulas }),
  };
}

/**
 * The step that starts variants of a design: the objects named, or all of them, are
 * variant A where they are, and a copy of them each of the others, in its place
 * beside the artboard, named with its letter, its groups and its relations among
 * them its own. With the ids of the objects of each variant and where its place
 * begins; no operations for a drawing without objects. Why not where the document
 * has variants already.
 */
export function startVariantsEdit(
  document: Document,
  ids: readonly Id[],
  count: 2 | 3,
):
  | {
      label: string;
      operations: Operation[];
      variants: { name: VariantName; x: number; ids: Id[] }[];
    }
  | string {
  if (variantsOf(document).length > 0) {
    return "The drawing has variants already: pick_variant keeps one of them first.";
  }
  if ((document.plates ?? 1) > 1) {
    return "The drawing lies on several plates, where the drafts would lie: variants are drafts of a design on one plate.";
  }
  const chosen = new Set(ids.length > 0 ? ids : Object.keys(document.objects));
  const originals = document.layers.flatMap((layer) =>
    layer.objects
      .filter((id) => chosen.has(id))
      .map((id) => ({ object: document.objects[id] as DrawObject, layer })),
  );
  const taken = new Set([
    ...Object.keys(document.objects),
    ...Object.keys(document.groups ?? {}),
    ...document.layers.map((layer) => layer.id),
  ]);
  const fresh = (prefix: string) => {
    let number = 1;
    while (taken.has(`${prefix}-${number}`)) {
      number += 1;
    }
    taken.add(`${prefix}-${number}`);
    return `${prefix}-${number}`;
  };
  const counts = new Map(
    document.layers.map((layer) => [layer.id, layer.objects.length]),
  );
  const operations: Operation[] = originals.map(({ object }) => ({
    type: "update-object",
    id: object.id,
    patch: { variant: "A" },
  }));
  const variants = [
    {
      name: "A" as VariantName,
      x: 0,
      ids: originals.map(({ object }) => object.id),
    },
  ];
  for (const name of VARIANTS.slice(1, count)) {
    const dx = variantShift(document, name);
    // The ids of the copies first, so that a relation finds the copy of its object.
    const copies = new Map(
      originals.map(({ object }) => [object.id, fresh(object.kind)]),
    );
    const groups = new Map<Id, Id>();
    for (const { object, layer } of originals) {
      const kept = object.group ? document.groups?.[object.group] : undefined;
      if (kept && !groups.has(kept.id)) {
        groups.set(kept.id, fresh("group"));
        operations.push({
          type: "add-group",
          group: {
            ...linkedGroup(kept, (id) => copies.get(id)),
            id: groups.get(kept.id) as Id,
            name: `${kept.name} ${name}`,
          },
        });
      }
      // A relation to an object of the copy goes to its copy; one to another lets go.
      const relations = Object.fromEntries(
        RELATIONS.flatMap((key) => {
          const other = relation(object, key);
          const copy = other && copies.get(other.id);
          return other
            ? [[key, copy ? { ...other, id: copy } : undefined]]
            : [];
        }),
      );
      const index = counts.get(layer.id) as number;
      counts.set(layer.id, index + 1);
      operations.push({
        type: "add-object",
        layer: layer.id,
        index,
        object: {
          ...object,
          ...relations,
          // A picture that isn't copied stays where it is, and its depth map names it still.
          ...linkedDepth(object, (from) => copies.get(from) ?? from),
          ...shifted(object, dx),
          id: copies.get(object.id) as Id,
          name: `${object.name} ${name}`,
          variant: name,
          ...(kept ? { group: groups.get(kept.id) } : {}),
        } as DrawObject,
      });
    }
    variants.push({ name, x: dx, ids: [...copies.values()] });
  }
  return { label: `Start ${count} variants`, operations, variants };
}

/**
 * The step that puts objects into a variant: each moved across by as far as the place
 * of the variant lies from the place it is in, from the artboard or another variant.
 */
export function putInVariantEdit(
  document: Document,
  ids: readonly Id[],
  variant: VariantName,
): { label: string; operations: Operation[] } {
  return {
    label: `Put into variant ${variant}`,
    operations: ids.map((id) => {
      const object = document.objects[id] as DrawObject;
      const dx =
        variantShift(document, variant) -
        (object.variant ? variantShift(document, object.variant) : 0);
      return {
        type: "update-object",
        id,
        patch: { ...shifted(object, dx), variant },
      };
    }),
  };
}

/**
 * The step that keeps a variant, as the user picks it: its objects move onto the
 * artboard and lose their letter, their names and those of their groups too, and the
 * objects of the others go, with the groups that held only them. Why not where the
 * document has no such variant.
 */
export function pickVariantEdit(
  document: Document,
  variant: VariantName,
): { label: string; operations: Operation[]; ids: Id[] } | string {
  const variants = variantsOf(document);
  const kept = variants.find((each) => each.name === variant);
  if (!kept) {
    return variants.length === 0
      ? "The drawing has no variants: start_variants lays them out."
      : `The drawing has no variant ${variant}; it has ${variants.map((each) => each.name).join(", ")}.`;
  }
  const gone = new Set(
    variants.flatMap((each) => (each === kept ? [] : each.ids)),
  );
  // The copies of B and C have their letter in their names; A has the names it had.
  const suffix = ` ${variant}`;
  const plain = (name: string) =>
    variant !== "A" && name.endsWith(suffix)
      ? name.slice(0, -suffix.length)
      : name;
  const dx = -variantShift(document, variant);
  const operations: Operation[] = [
    ...[...gone].map((id): Operation => ({ type: "remove-object", id })),
    ...kept.ids.map((id): Operation => {
      const object = document.objects[id] as DrawObject;
      // A relation to an object that goes lets go.
      const loose = RELATIONS.filter((key) => {
        const other = relation(object, key);
        return other && gone.has(other.id);
      });
      return {
        type: "update-object",
        id,
        patch: {
          ...shifted(object, dx),
          ...Object.fromEntries(loose.map((key) => [key, undefined])),
          name: plain(object.name),
          variant: undefined,
        },
      };
    }),
  ];
  // A group goes with its last object, and one of the variant kept loses its letter.
  for (const group of Object.values(document.groups ?? {})) {
    const members = Object.values(document.objects).filter(
      (object) => object.group === group.id,
    );
    if (members.length > 0 && members.every((object) => gone.has(object.id))) {
      operations.push({ type: "remove-group", id: group.id });
    } else if (
      plain(group.name) !== group.name &&
      members.some((object) => kept.ids.includes(object.id))
    ) {
      operations.push({
        type: "update-group",
        id: group.id,
        patch: { name: plain(group.name) },
      });
    }
  }
  return { label: `Take variant ${variant}`, operations, ids: [...kept.ids] };
}
