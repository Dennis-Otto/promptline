/**
 * The parameters of a document and the formulas of its objects: a field of an object
 * keeps the formula that the user or the agent typed, and a change of a parameter
 * computes each such field again, in the same step. The fields are those of the
 * inspector: the place of the box of an object, the size of a rectangle, an ellipse
 * or a picture, the corners of a rectangle, the width of the stroke, and the numbers
 * of a parametric shape or part, which draw its outline again.
 */
import { boxOf } from "./check.ts";
import { evaluate, FormulaError, NAME, parameterValues } from "./formula.ts";
import {
  GENERATOR_KEYS,
  type GeneratorKey,
  generatorPath,
  generatorWith,
} from "./generator.ts";
import type { Document, DrawObject, Id, Parameter } from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";

/** The fields that take a formula. */
export const FORMULA_KEYS = [
  "x",
  "y",
  "width",
  "height",
  "cornerRadius",
  "strokeWidth",
  ...GENERATOR_KEYS,
] as const;
export type FormulaKey = (typeof FORMULA_KEYS)[number];

/** Says why a formula or a parameter is wrong: for an agent, unless the window gives its own words. */
export type SayRefusal = (error: unknown) => string;
const messageOf: SayRefusal = (error) => (error as Error).message;

/** The values of the parameters of a document. */
export function valuesOf(document: Document): Map<string, number> {
  return parameterValues(
    new Map(
      Object.values(document.parameters ?? {}).map((parameter) => [
        parameter.name,
        parameter.expression,
      ]),
    ),
  );
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * The change of an object that sets a field to a value, as the inspector sets it:
 * its box to a place, a size from its left and top edges; null where the object has
 * no such field, or where it is already so.
 */
export function formulaPatch(
  object: DrawObject,
  key: FormulaKey,
  value: number,
): ObjectPatch | null {
  const [a, b, c, d, e, f] = object.transform;
  if ((GENERATOR_KEYS as readonly string[]).includes(key)) {
    const generator = object.kind === "path" ? object.generator : undefined;
    const next =
      generator && generatorWith(generator, key as GeneratorKey, value);
    return next && JSON.stringify(next) !== JSON.stringify(generator)
      ? { generator: next, d: generatorPath(next) }
      : null;
  }
  if (key === "x" || key === "y") {
    const box = boxOf(object);
    if (!box) {
      return null;
    }
    const delta = tidy(value - (key === "x" ? box.x : box.y));
    if (delta === 0) {
      return null;
    }
    return {
      transform:
        key === "x"
          ? [a, b, c, d, tidy(e + delta), f]
          : [a, b, c, d, e, tidy(f + delta)],
    };
  }
  if (key === "strokeWidth") {
    const width = tidy(Math.max(0, value));
    return width === object.style.strokeWidth
      ? null
      : { style: { ...object.style, strokeWidth: width } };
  }
  const size = tidy(value);
  if (key === "cornerRadius") {
    return object.kind === "rect" && size >= 0 && size !== object.cornerRadius
      ? { cornerRadius: size }
      : null;
  }
  if (size <= 0) {
    return null;
  }
  if (object.kind === "rect" || object.kind === "image") {
    return size === object[key as "width" | "height"] ? null : { [key]: size };
  }
  if (object.kind === "ellipse") {
    const radius = size / 2;
    if (key === "width") {
      return radius === object.radiusX
        ? null
        : {
            radiusX: radius,
            transform: [a, b, c, d, tidy(e - object.radiusX + radius), f],
          };
    }
    return radius === object.radiusY
      ? null
      : {
          radiusY: radius,
          transform: [a, b, c, d, e, tidy(f - object.radiusY + radius)],
        };
  }
  return null;
}

/**
 * The operations that compute every field with a formula again, from the values of
 * the parameters, the place last so that it follows the size.
 */
export function recompute(
  document: Document,
  values: ReadonlyMap<string, number> = valuesOf(document),
): Operation[] {
  const operations: Operation[] = [];
  for (const object of Object.values(document.objects)) {
    const formulas = object.formulas ?? {};
    let current = object;
    let patch: Record<string, unknown> = {};
    const order = [...FORMULA_KEYS].sort(
      (p, q) => Number(p === "x" || p === "y") - Number(q === "x" || q === "y"),
    );
    for (const key of order) {
      const formula = formulas[key];
      if (formula === undefined) {
        continue;
      }
      const step = formulaPatch(current, key, evaluate(formula, values));
      if (step) {
        patch = { ...patch, ...step };
        current = { ...current, ...step } as DrawObject;
      }
    }
    if (Object.keys(patch).length > 0) {
      operations.push({
        type: "update-object",
        id: object.id,
        patch: patch as ObjectPatch,
      });
    }
  }
  return operations;
}

/**
 * The step that sets a parameter to an expression, or takes it away with null, and
 * computes every field that depends on it; why not, as `say` has it, where the name or
 * the expression isn't one, a loop forms, or a formula would lose its parameter.
 */
export function parameterEdit(
  document: Document,
  name: string,
  expression: string | null,
  description?: string,
  say: SayRefusal = messageOf,
): { label: string; operations: Operation[] } | string | null {
  if (!NAME.test(name)) {
    return say(
      new FormulaError(
        `A name of a parameter is letters, digits and underscores, a letter first: ${name}`,
        "formula.name",
        { name },
      ),
    );
  }
  const parameters = { ...document.parameters };
  const before = parameters[name];
  const trimmed = expression?.trim().replace(/^=/, "");
  if (
    (expression === null && !before) ||
    (before &&
      trimmed === before.expression &&
      (description === undefined || description === before.description))
  ) {
    return null;
  }
  if (expression === null) {
    delete parameters[name];
  } else {
    parameters[name] = {
      name,
      expression: expression.trim().replace(/^=/, ""),
      ...((description ?? before?.description)
        ? { description: (description ?? before?.description) as string }
        : {}),
    };
  }
  let values: Map<string, number>;
  let refreshed: Operation[];
  try {
    const next = { ...document, parameters };
    values = valuesOf(next);
    refreshed = recompute(next, values);
  } catch (error) {
    return say(error);
  }
  void values;
  return {
    label: expression === null ? `Remove the parameter ${name}` : `Set ${name}`,
    operations: [
      { type: "set-parameter", name, parameter: parameters[name] ?? null },
      ...refreshed,
    ],
  };
}

/**
 * The step that gives the fields of objects a formula and its value at once, or
 * takes the formula away with null; why not, as `say` has it, where it can't be
 * computed.
 */
export function formulaEdit(
  document: Document,
  ids: readonly Id[],
  key: FormulaKey,
  formula: string | null,
  say: SayRefusal = messageOf,
): { label: string; operations: Operation[] } | string {
  let computed: number | null = null;
  if (formula !== null) {
    try {
      computed = evaluate(formula, valuesOf(document));
    } catch (error) {
      return say(error);
    }
  }
  // A number of a shape that would make none, it refuses.
  if (
    computed !== null &&
    (GENERATOR_KEYS as readonly string[]).includes(key) &&
    ids.some((id) => {
      const object = document.objects[id];
      return !(
        object?.kind === "path" &&
        object.generator &&
        generatorWith(object.generator, key as GeneratorKey, computed)
      );
    })
  ) {
    return say(
      new FormulaError(
        `The shape takes no ${key} of ${computed}.`,
        "formula.shape",
        { field: { key: `field.${key as GeneratorKey}` }, value: computed },
      ),
    );
  }
  const operations: Operation[] = ids.map((id) => {
    const object = document.objects[id] as DrawObject;
    const formulas = { ...object.formulas };
    if (formula === null) {
      delete formulas[key];
    } else {
      formulas[key] = formula.trim().replace(/^=/, "");
    }
    // Without a formula, the field keeps its value.
    const step =
      computed === null ? {} : (formulaPatch(object, key, computed) ?? {});
    return {
      type: "update-object",
      id,
      patch: { ...step, formulas } as ObjectPatch,
    };
  });
  return {
    label:
      formula === null
        ? `Remove the formula of the ${key}`
        : `Set the ${key} by a formula`,
    operations,
  };
}

export type { Parameter };
