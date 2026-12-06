/**
 * The feature tree of a document, as a program of CAD shows it: the parameters, then
 * each object that something parametric makes or keeps, after the objects that it
 * depends on, with what it comes from: a parametric shape or part and its numbers,
 * formulas and the parameters that they read, constraints, the side that it follows,
 * the centre that it keeps, the curve or the circle of a text, the points pinned on
 * another object, the box that it is a panel of. A plain drawing, which nothing makes
 * or keeps, isn't in it. Plain functions, so that the window and the chat see one tree.
 */
import { pathConstraints } from "./constraints.ts";
import { namesOf } from "./formula.ts";
import type { Document, DrawObject, Id } from "./model.ts";

/** How an object depends on another. */
export type Relation = "follows" | "centres" | "along" | "radius" | "pin";

export interface Feature {
  readonly id: Id;
  readonly name: string;
  /** The type of its parametric shape or part, or else the kind of the object. */
  readonly type: string;
  /** Whether numbers draw it: a parametric shape or part. */
  readonly generated: boolean;
  /** The name of the box with finger joints that it is a panel of. */
  readonly box?: string;
  /** The fields that a formula sets, and the parameters that those read. */
  readonly formulas: readonly string[];
  readonly parameters: readonly string[];
  /** How many constraints its points keep. */
  readonly constraints: number;
  /** The objects that it depends on, and how; those gone left out. */
  readonly on: readonly { readonly id: Id; readonly relation: Relation }[];
  /** 0 for one that depends on no other object, else one more than the deepest of those. */
  readonly depth: number;
}

export interface FeatureTree {
  readonly parameters: readonly {
    readonly name: string;
    readonly expression: string;
    /** The other parameters that its expression reads. */
    readonly uses: readonly string[];
    /** The objects whose formulas read it. */
    readonly usedBy: readonly Id[];
  }[];
  /** The objects, each after those that it depends on. */
  readonly features: readonly Feature[];
}

/** The names that a formula reads, none for one that doesn't read as one. */
function readNames(formula: string): string[] {
  try {
    return namesOf(formula);
  } catch {
    return [];
  }
}

/** The objects that an object depends on, and how, as the history keeps it on them. */
function relationsOf(
  document: Document,
  object: DrawObject,
): { id: Id; relation: Relation }[] {
  const all: { id: Id; relation: Relation }[] = [
    ...(object.follows
      ? [{ id: object.follows.id, relation: "follows" as const }]
      : []),
    ...(object.centres
      ? [{ id: object.centres.id, relation: "centres" as const }]
      : []),
    ...(object.kind === "text" && object.along
      ? [{ id: object.along.id, relation: "along" as const }]
      : []),
    ...(object.kind === "text" && object.arcFrom
      ? [{ id: object.arcFrom.id, relation: "radius" as const }]
      : []),
    ...pathConstraints(object).flatMap((each) =>
      each.on ? [{ id: each.on.id, relation: "pin" as const }] : [],
    ),
  ];
  // Once each, and only those that are there.
  const seen = new Set<string>();
  return all.filter((each) => {
    const key = `${each.relation}:${each.id}`;
    if (seen.has(key) || !document.objects[each.id]) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** The feature tree of a document: its parameters, and its parametric objects in the order they are made. */
export function featureTree(document: Document): FeatureTree {
  const objects = document.layers.flatMap((layer) =>
    layer.objects.map((id) => document.objects[id] as DrawObject),
  );
  const relations = new Map(
    objects.map((object) => [object.id, relationsOf(document, object)]),
  );
  const referenced = new Set(
    [...relations.values()].flat().map((each) => each.id),
  );
  const boxOf = (object: DrawObject) =>
    object.group ? document.groups?.[object.group] : undefined;
  const parametric = (object: DrawObject) =>
    (object.kind === "path" && object.generator !== undefined) ||
    Object.keys(object.formulas ?? {}).length > 0 ||
    pathConstraints(object).length > 0 ||
    (relations.get(object.id) as unknown[]).length > 0 ||
    referenced.has(object.id) ||
    boxOf(object)?.box !== undefined;
  // Depth first, the objects that one depends on before it; a ring stops where it closes.
  const depths = new Map<Id, number>();
  const visiting = new Set<Id>();
  const order: Id[] = [];
  const visit = (id: Id): number => {
    const known = depths.get(id);
    if (known !== undefined) {
      return known;
    }
    if (visiting.has(id)) {
      return -1;
    }
    visiting.add(id);
    const below = Math.max(
      -1,
      ...(relations.get(id) as { id: Id }[]).map((each) => visit(each.id)),
    );
    visiting.delete(id);
    depths.set(id, below + 1);
    order.push(id);
    return below + 1;
  };
  for (const object of objects.filter(parametric)) {
    visit(object.id);
  }
  const features = order.map((id): Feature => {
    const object = document.objects[id] as DrawObject;
    const generator = object.kind === "path" ? object.generator : undefined;
    const group = boxOf(object);
    const formulas = object.formulas ?? {};
    return {
      id,
      name: object.name,
      type: generator ? generator.type : object.kind,
      generated: generator !== undefined,
      ...(group?.box ? { box: group.name } : {}),
      formulas: Object.keys(formulas),
      parameters: [...new Set(Object.values(formulas).flatMap(readNames))],
      constraints: pathConstraints(object).length,
      on: relations.get(id) as { id: Id; relation: Relation }[],
      depth: depths.get(id) as number,
    };
  });
  const parameters = Object.values(document.parameters ?? {}).map(
    (parameter) => ({
      name: parameter.name,
      expression: parameter.expression,
      uses: readNames(parameter.expression),
      usedBy: features
        .filter((each) => each.parameters.includes(parameter.name))
        .map((each) => each.id),
    }),
  );
  return { parameters, features };
}
