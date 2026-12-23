/**
 * The parameters of a document and the formulas of its objects: a field of an object
 * keeps the formula that the user or the agent typed, and a change of a parameter
 * computes each such field again, in the same step. The fields are those of the
 * inspector: the place of the box of an object, the size of a rectangle, an ellipse
 * or a picture, the corners of a rectangle, the width of the stroke, and the numbers
 * of a parametric shape or part, which draw its outline again.
 */
import { boxOf } from "./check.ts";
import {
  checkWritten,
  evaluate,
  type FormulaError,
  isConstant,
  NAME,
  parameterValues,
  renamedFormula,
} from "./formula.ts";
import {
  GENERATOR_KEYS,
  type Generator,
  type GeneratorKey,
  generatorPath,
  generatorWithAll,
} from "./generator.ts";
import type { Document, DrawObject, Id, Parameter } from "./model.ts";
import { type ObjectPatch, type Operation, own, put } from "./operations.ts";
import { resizedPatch } from "./transform.ts";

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

/** Whether a field is a number of a parametric shape, which draws its outline. */
const ofShape = (key: FormulaKey): key is GeneratorKey =>
  (GENERATOR_KEYS as readonly string[]).includes(key);

/** The parametric shape that an object is drawn from, where it is. */
const shapeOf = (object: DrawObject): Generator | undefined =>
  object.kind === "path" ? object.generator : undefined;

/** Why an object has no field for a formula, or null for one that it has. */
function fieldProblem(object: DrawObject, key: FormulaKey): string | null {
  if (key === "cornerRadius" && object.kind !== "rect") {
    return "A formula of the corner radius takes a rectangle.";
  }
  return (key === "width" || key === "height") &&
    !["rect", "ellipse", "image"].includes(object.kind)
    ? "A formula of the size takes a rectangle, an ellipse or a picture."
    : null;
}

/**
 * Why a field of an object that has it can't be a value, or null for one that it can be:
 * the object would keep the number that it had, and be made in a size that no formula
 * says.
 */
function valueProblem(
  object: DrawObject,
  key: FormulaKey,
  value: number,
): string | null {
  const size = tidy(value);
  if (key === "width" && size <= 0) {
    return `${object.name} would be ${size} mm wide; a width is more than 0.`;
  }
  if (key === "height" && size <= 0) {
    return `${object.name} would be ${size} mm high; a height is more than 0.`;
  }
  return key === "cornerRadius" && size < 0
    ? `${object.name} would have corners of ${size} mm; a radius is 0 or more.`
    : null;
}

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
  if (ofShape(key)) {
    return shapePatch(object, [[key, value]]);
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
  return size <= 0
    ? null
    : resizedPatch(object, key as "width" | "height", size);
}

/**
 * The change of an object that sets numbers of the shape it is drawn from, all of them at
 * once; null where they make none, or the one that it is.
 */
function shapePatch(
  object: DrawObject,
  values: readonly (readonly [GeneratorKey, number])[],
): ObjectPatch | null {
  const generator = shapeOf(object);
  const next = generator && generatorWithAll(generator, values);
  return next && JSON.stringify(next) !== JSON.stringify(generator)
    ? { generator: next, d: generatorPath(next) }
    : null;
}

/** The fields beside the numbers of a shape in the order in which they are computed: the place last. */
const COMPUTED_KEYS = FORMULA_KEYS.filter((key) => !ofShape(key)).sort(
  (p, q) => Number(p === "x" || p === "y") - Number(q === "x" || q === "y"),
);

/** The values of the formulas of an object for the numbers of its shape, those that it has. */
function shapeValues(
  object: DrawObject,
  formulas: Readonly<Record<string, string>>,
  values: ReadonlyMap<string, number>,
): (readonly [GeneratorKey, number])[] {
  const generator = shapeOf(object) ?? {};
  return GENERATOR_KEYS.flatMap((key) => {
    const formula = formulas[key];
    return formula !== undefined && key in generator
      ? [[key, evaluate(formula, values)] as const]
      : [];
  });
}

/** The values of the parameters before a change of one; none where they go round in a loop, which the change may end. */
function valuesBefore(document: Document): ReadonlyMap<string, number> {
  try {
    return valuesOf(document);
  } catch {
    return new Map();
  }
}

/**
 * Why new values of the parameters would give a field a value that it can't be, or the
 * shape of an object numbers that make none; null where none does. A formula whose value
 * they leave as it was holds no change up, as a file may bring one from before.
 */
function refusedBy(
  document: Document,
  before: ReadonlyMap<string, number>,
  values: ReadonlyMap<string, number>,
): string | null {
  const changes = (formula: string) => {
    try {
      return evaluate(formula, values) !== evaluate(formula, before);
    } catch {
      // It had no value before, as in a file whose parameters go round in a loop.
      return true;
    }
  };
  for (const object of Object.values(document.objects)) {
    const { formulas } = object;
    if (!formulas) {
      continue;
    }
    for (const key of COMPUTED_KEYS) {
      const formula = formulas[key];
      const problem =
        formula === undefined || fieldProblem(object, key)
          ? null
          : valueProblem(object, key, evaluate(formula, values));
      if (problem && changes(formula as string)) {
        return problem;
      }
    }
    const generator = shapeOf(object);
    const numbers = shapeValues(object, formulas, values);
    if (
      generator &&
      !generatorWithAll(generator, numbers) &&
      numbers.some(([key]) => changes(formulas[key] as string))
    ) {
      const said = numbers.map(([key, value]) => `${key} ${tidy(value)}`);
      return `${object.name} makes no shape of ${said.join(", ")}.`;
    }
  }
  return null;
}

/**
 * The operations that compute every field with a formula again, from the values of
 * the parameters: the numbers of a shape together, as one alone may make none, such as a
 * wider screw before its wider nut, and the place last so that it follows the size.
 */
export function recompute(
  document: Document,
  values: ReadonlyMap<string, number> = valuesOf(document),
): Operation[] {
  const operations: Operation[] = [];
  for (const object of Object.values(document.objects)) {
    const { formulas } = object;
    if (!formulas) {
      continue;
    }
    let current = object;
    let patch: Record<string, unknown> = {};
    const take = (step: ObjectPatch | null) => {
      if (step) {
        patch = { ...patch, ...step };
        current = { ...current, ...step } as DrawObject;
      }
    };
    take(shapePatch(object, shapeValues(object, formulas, values)));
    for (const key of COMPUTED_KEYS) {
      const formula = formulas[key];
      if (formula !== undefined) {
        take(formulaPatch(current, key, evaluate(formula, values)));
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
 * computes every field that depends on it; why not where the name or the expression
 * isn't one, a loop forms, a formula would lose its parameter, or a field or a shape
 * would get a value that it can't take, as the object would keep its old size unsaid.
 */
export function parameterEdit(
  document: Document,
  name: string,
  expression: string | null,
  description?: string,
): { label: string; operations: Operation[] } | string | null {
  if (!NAME.test(name)) {
    return `A name of a parameter is letters, digits and underscores, a letter first: ${name}`;
  }
  const parameters = { ...document.parameters };
  const before = own(parameters, name);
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
    put(parameters, name, {
      name,
      expression: expression.trim().replace(/^=/, ""),
      ...((description ?? before?.description)
        ? { description: (description ?? before?.description) as string }
        : {}),
    });
  }
  let refreshed: Operation[];
  try {
    if (expression !== null) {
      checkWritten(expression);
    }
    const next = { ...document, parameters };
    const values = valuesOf(next);
    refreshed = recompute(next, values);
    const refused = refusedBy(next, valuesBefore(document), values);
    if (refused) {
      return refused;
    }
  } catch (error) {
    return (error as FormulaError).message;
  }
  return {
    label: expression === null ? `Remove the parameter ${name}` : `Set ${name}`,
    operations: [
      { type: "set-parameter", name, parameter: own(parameters, name) },
      ...refreshed,
    ],
  };
}

/**
 * The step that gives a parameter another name, in every formula that reads it as well:
 * of the other parameters and of the fields of the objects, whose values stay as they
 * are. Why not where the name isn't one, is taken, or is a number of its own, such as pi,
 * which another formula may mean; null where the name stays, or no parameter has it.
 */
export function renameParameterEdit(
  document: Document,
  from: string,
  to: string,
): { label: string; operations: Operation[] } | string | null {
  const parameters = document.parameters ?? {};
  const before = own(parameters, from);
  if (!before || from === to) {
    return null;
  }
  if (!NAME.test(to)) {
    return `A name of a parameter is letters, digits and underscores, a letter first: ${to}`;
  }
  if (own(parameters, to)) {
    return `The document has a parameter ${to} already.`;
  }
  if (isConstant(to)) {
    return `${to} is a number that formulas know: give the parameter another name.`;
  }
  const names = new Map([[from, to]]);
  const operations: Operation[] = [
    {
      type: "set-parameter",
      name: to,
      parameter: {
        ...before,
        name: to,
        expression: renamedFormula(before.expression, names),
      },
    },
  ];
  for (const parameter of Object.values(parameters)) {
    const expression = renamedFormula(parameter.expression, names);
    if (parameter.name !== from && expression !== parameter.expression) {
      operations.push({
        type: "set-parameter",
        name: parameter.name,
        parameter: { ...parameter, expression },
      });
    }
  }
  for (const { id, formulas } of Object.values(document.objects)) {
    const next = Object.fromEntries(
      Object.entries(formulas ?? {}).map(([key, formula]) => [
        key,
        renamedFormula(formula, names),
      ]),
    );
    if (Object.entries(next).some(([key, each]) => each !== formulas?.[key])) {
      operations.push({
        type: "update-object",
        id,
        patch: { formulas: next } as ObjectPatch,
      });
    }
  }
  // Gone once nothing names it.
  operations.push({ type: "set-parameter", name: from, parameter: null });
  return { label: `Rename the parameter ${from} to ${to}`, operations };
}

/**
 * The step that gives the fields of objects a formula and its value at once, or
 * takes the formula away with null; why not where it can't be computed, or an object
 * has no such field or can't take the value, as it would keep the formula for nothing.
 */
export function formulaEdit(
  document: Document,
  ids: readonly Id[],
  key: FormulaKey,
  formula: string | null,
): { label: string; operations: Operation[] } | string {
  let computed: number | null = null;
  if (formula !== null) {
    try {
      checkWritten(formula);
      computed = evaluate(formula, valuesOf(document));
    } catch (error) {
      return (error as FormulaError).message;
    }
  }
  for (const id of computed === null ? [] : ids) {
    const object = document.objects[id] as DrawObject;
    const value = computed as number;
    const generator = shapeOf(object);
    const refused = ofShape(key)
      ? generator && generatorWithAll(generator, [[key, value]])
        ? null
        : `The shape takes no ${key} of ${value}.`
      : (fieldProblem(object, key) ?? valueProblem(object, key, value));
    if (refused) {
      return refused;
    }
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
