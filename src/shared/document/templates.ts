/**
 * The user's own templates: a part of a drawing, or all of it, kept under a name in a
 * library of the app and put into another drawing later with its fields filled in.
 * The fields are the placeholders of its texts, such as {Name}, as a series fills
 * them, its parameters that are numbers, such as the width of a sign, and the names
 * within its outlines, which the picture model draws anew (lettering.ts). Plain
 * functions, for the window, the main process and the tests.
 */
import { boxOf } from "./check.ts";
import { type Copying, copiedGroup, relatedCopy } from "./copied-relations.ts";
import {
  checkWritten,
  type FormulaError,
  namesOf,
  readsOf,
  renamedFormula,
} from "./formula.ts";
import { letteringText, MAX_LETTERING } from "./lettering.ts";
import { LETTERING_FIELD, letterings } from "./lettering-edit.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  IDENTITY,
  type Id,
  type Layer,
  type Parameter,
  type Text as TextObject,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import { applyAll, type Operation } from "./operations.ts";
import { recompute, valuesOf } from "./parametric.ts";
import { filled, placeholders } from "./series.ts";
import { documentSvg } from "./svg.ts";

/** The longest name of a template. */
export const MAX_TEMPLATE_NAME = 60;

/** A template of the library: its id, its name, and the document of its objects alone. */
export interface Template {
  readonly id: string;
  readonly name: string;
  readonly document: Document;
}

/**
 * The fields of a template: the placeholders of its texts, its parameters that are
 * numbers, and the names within its outlines, which the picture model draws anew.
 */
export interface TemplateFields {
  readonly texts: readonly string[];
  readonly names: readonly TemplateNameField[];
  readonly parameters: readonly {
    readonly name: string;
    readonly value: string;
  }[];
}

/** A name within an outline of a template: its field, and the name that it has now. */
export interface TemplateNameField {
  readonly name: string;
  readonly value: string;
  /** The object of the template whose outline holds it. */
  readonly id: Id;
}

/** A template as the sheet of the library shows it: with its fields and a small picture as SVG. */
export interface TemplateView extends Template {
  readonly fields: TemplateFields;
  readonly preview: string;
}

/** The name of a template as it is kept, its spaces tidied; a DocumentError for none or one too long. */
export function templateName(name: string): string {
  const tidy = name.trim().replace(/\s+/g, " ");
  if (tidy.length === 0 || tidy.length > MAX_TEMPLATE_NAME) {
    throw new DocumentError(
      `A template has a name of 1 to ${MAX_TEMPLATE_NAME} characters.`,
    );
  }
  return tidy;
}

/**
 * The template of objects of a document, or of all of them where none are named: the
 * objects in their layers, their groups, the parameters that their formulas need and
 * the fonts of their texts that the document keeps. A relation to an object left out
 * goes, and the object stays where it is.
 */
export function templateOf(document: Document, ids: readonly Id[]): Document {
  const kept = new Set(ids.length > 0 ? ids : Object.keys(document.objects));
  if (kept.size === 0) {
    throw new DocumentError("A template needs at least one object.");
  }
  for (const id of kept) {
    if (!document.objects[id]) {
      throw new DocumentError(`The document has no object ${id}.`);
    }
  }
  const copying: Copying = {
    copyOf: (id) => (kept.has(id) ? id : undefined),
    matrix: IDENTITY,
    stays: false,
    there: () => false,
  };
  const objects: Record<Id, DrawObject> = {};
  for (const id of kept) {
    objects[id] = relatedCopy(
      document.objects,
      document.objects[id] as DrawObject,
      copying,
    );
  }
  // The groups of the objects, each measuring and framing only what the template keeps.
  const groups: Record<Id, Group> = {};
  for (const object of Object.values(objects)) {
    const group = object.group ? document.groups?.[object.group] : undefined;
    if (group) {
      groups[group.id] = copiedGroup(group, copying.copyOf);
    }
  }
  // The parameters that the formulas name, and those that these name in turn.
  const parameters: Record<string, Parameter> = {};
  const need = (formula: string) => {
    for (const name of readsOf(formula)) {
      const parameter = document.parameters?.[name];
      if (parameter && !parameters[name]) {
        parameters[name] = parameter;
        need(parameter.expression);
      }
    }
  };
  for (const object of Object.values(objects)) {
    Object.values(object.formulas ?? {}).forEach(need);
  }
  const fonts = Object.fromEntries(
    Object.values(objects).flatMap((object) => {
      const font =
        object.kind === "text"
          ? document.fonts?.[object.fontFamily]
          : undefined;
      return font ? [[font.family, font]] : [];
    }),
  );
  return {
    version: document.version,
    units: document.units,
    artboard: document.artboard,
    layers: document.layers
      .map((layer) => ({
        ...layer,
        objects: layer.objects.filter((id) => kept.has(id)),
      }))
      .filter((layer) => layer.objects.length > 0),
    objects,
    ...(Object.keys(groups).length > 0 ? { groups } : {}),
    ...(Object.keys(parameters).length > 0 ? { parameters } : {}),
    ...(Object.keys(fonts).length > 0 ? { fonts } : {}),
  };
}

/** The names within the outlines of a template as fields: Name, and Name 2 and so on where it has more. */
function nameFields(document: Document): TemplateNameField[] {
  return letterings(document).map(({ id, lettering }, at) => ({
    name: at === 0 ? LETTERING_FIELD : `${LETTERING_FIELD} ${at + 1}`,
    value: lettering.text,
    id,
  }));
}

/**
 * The fields of a template: the placeholders of its texts, its parameters that are plain
 * numbers, and the names within its outlines. A text that says {Name} takes the name of
 * the outline with it, as one field.
 */
export function templateFields(document: Document): TemplateFields {
  const parameters = Object.values(document.parameters ?? {})
    .filter((parameter) => namesOf(parameter.expression).length === 0)
    .map((parameter) => ({
      name: parameter.name,
      value: parameter.expression,
    }));
  // A text that names a parameter, such as {width} of a tag that is so wide, says its
  // value: one field for both, as two of one name went against each other.
  const names = nameFields(document);
  const named = new Set([...parameters, ...names].map(({ name }) => name));
  return {
    texts: placeholders(document, Object.keys(document.objects)).filter(
      (name) => !named.has(name),
    ),
    names,
    parameters,
  };
}

/** The box around objects, in mm; a square of a mm at the origin where none has one. */
function boxAround(objects: readonly DrawObject[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const boxes = objects.map(boxOf).filter((box) => box !== null);
  if (boxes.length === 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

/** A small picture of a template as SVG: its objects filling it, each line a pixel wide. */
export function templatePreview(document: Document): string {
  const box = boxAround(Object.values(document.objects));
  const margin = Math.max(box.width, box.height) * 0.04;
  const view = [
    box.x - margin,
    box.y - margin,
    box.width + 2 * margin,
    box.height + 2 * margin,
  ]
    .map((value) => Math.round(value * 1000) / 1000)
    .join(" ");
  return documentSvg(document).svg.replace(
    / width="[^"]*" height="[^"]*" viewBox="[^"]*">/,
    ` viewBox="${view}"><style>*{vector-effect:non-scaling-stroke}[stroke]{stroke-width:1px}</style>`,
  );
}

/** A template with its fields and its picture, for the sheet of the library. */
export function templateView(template: Template): TemplateView {
  return {
    ...template,
    fields: templateFields(template.document),
    preview: templatePreview(template.document),
  };
}

/**
 * Whether two layers make what lies on them alike: by the same process and the same
 * tool, cut as deep and mirrored alike. The power, the speed and the kerf may differ, as
 * the material of the drawing sets them.
 */
function sameJob(one: Layer, other: Layer): boolean {
  return (
    one.process === other.process &&
    one.cutMode === other.cutMode &&
    one.ironOn === other.ironOn &&
    one.module === other.module &&
    JSON.stringify(one.c1) === JSON.stringify(other.c1)
  );
}

/**
 * The step that puts a template into a document with its fields filled in: its
 * objects onto the open layers that make them alike (sameJob), or onto layers like their
 * own where the document has none, as a kiss cut on a layer that cuts through would cut
 * the backing too, each with an id of its own; its groups, or one group of them
 * all named after it; its parameters with the values given, renamed where the
 * document has one of the name already; its texts with the values in place of their
 * placeholders, their outlines drawn anew; its left edge at x and its top edge at y
 * where given, else where it was. A name within an outline stays the one that it is,
 * and the names asked for in its place come with the ids of their objects, for the
 * picture model to draw. With `grouped` false, a template of one object comes in without
 * a group round it, as a series makes a piece of it. Why not where a value isn't one.
 */
export function insertTemplateEdit(
  target: Document,
  template: Pick<Template, "name" | "document">,
  values: Readonly<Record<string, string>>,
  outline: (text: TextObject, words: string) => string | null,
  at: { readonly x?: number | undefined; readonly y?: number | undefined } = {},
  grouped = true,
):
  | {
      label: string;
      operations: Operation[];
      ids: Id[];
      names: { readonly id: Id; readonly text: string }[];
    }
  | string {
  const source = template.document;
  const fresh = newIds(target);
  const fields = templateFields(source);
  // What the texts say of a parameter of the template that they name.
  const said = Object.fromEntries([
    ...fields.names.map(({ name, value }) => [
      name,
      letteringText(values[name] ?? "") || value,
    ]),
    ...fields.parameters.map(({ name, value }) => [
      name,
      (values[name]?.trim() || value).replace(/^=/, ""),
    ]),
  ]);
  const longest = fields.names.find(
    ({ name }) => (said[name] as string).length > MAX_LETTERING,
  );
  if (longest) {
    return `${longest.name}: a name has at most ${MAX_LETTERING} characters.`;
  }
  // A parameter that the document has already gets a name of its own, with a number.
  const names = new Map<string, string>();
  const used = new Set([
    ...Object.keys(target.parameters ?? {}),
    ...Object.keys(source.parameters ?? {}),
  ]);
  for (const name of Object.keys(source.parameters ?? {})) {
    if (target.parameters?.[name]) {
      let count = 2;
      while (used.has(`${name}_${count}`)) {
        count += 1;
      }
      used.add(`${name}_${count}`);
      names.set(name, `${name}_${count}`);
    }
  }
  const waiting: { parameter: Parameter; needs: readonly string[] }[] = [];
  for (const parameter of Object.values(source.parameters ?? {})) {
    const given = values[parameter.name]?.trim().replace(/^=/, "");
    const expression = renamedFormula(given || parameter.expression, names);
    let needs: string[];
    try {
      if (given) {
        checkWritten(given);
      }
      needs = readsOf(expression);
    } catch (error) {
      return `${parameter.name}: ${(error as FormulaError).message}`;
    }
    const name = names.get(parameter.name) ?? parameter.name;
    waiting.push({ parameter: { ...parameter, name, expression }, needs });
  }
  // Each parameter after those it names, so that every step finds them; a circle as it
  // comes, which the document refuses.
  const operations: Operation[] = [];
  while (waiting.length > 0) {
    const ready = waiting.findIndex((each) =>
      each.needs.every((name) =>
        waiting.every((other) => other.parameter.name !== name),
      ),
    );
    const [{ parameter }] = waiting.splice(Math.max(ready, 0), 1) as [
      (typeof waiting)[number],
    ];
    operations.push({
      type: "set-parameter",
      name: parameter.name,
      parameter,
    });
  }
  for (const font of Object.values(source.fonts ?? {})) {
    if (!target.fonts?.[font.family]) {
      operations.push({ type: "set-font", family: font.family, font });
    }
  }
  const ids = new Map(
    Object.values(source.objects).map((object) => [
      object.id,
      fresh.next(object.kind),
    ]),
  );
  // Its groups, or one of all its objects under its name.
  const own = Object.values(source.groups ?? {});
  const groups = new Map(own.map((group) => [group.id, fresh.next("group")]));
  const whole =
    groups.size === 0 && (grouped || ids.size > 1)
      ? fresh.next("group")
      : undefined;
  operations.push(
    ...(whole
      ? [{ id: whole, name: template.name }]
      : own.map((group) => ({
          ...copiedGroup(group, (id) => ids.get(id)),
          id: groups.get(group.id) as Id,
        }))
    ).map((group): Operation => ({ type: "add-group", group })),
  );
  // Moved to x, y, the objects lose their formulas of x and y, which would put them back.
  const box = boxAround(Object.values(source.objects));
  const dx = at.x === undefined ? 0 : at.x - box.x;
  const dy = at.y === undefined ? 0 : at.y - box.y;
  const moved = dx !== 0 || dy !== 0;
  const copying: Copying = {
    copyOf: (id) => ids.get(id),
    matrix: [1, 0, 0, 1, dx, dy],
    stays: false,
    there: () => false,
  };
  // The layers that the objects go onto, by their ids, with how many objects each has.
  const counts = new Map(
    target.layers.map((layer) => [layer.id, layer.objects.length]),
  );
  const open = target.layers.filter((layer) => layer.visible && !layer.locked);
  let index = target.layers.length;
  for (const layer of source.layers) {
    let into = open.find((each) => sameJob(each, layer))?.id;
    if (!into) {
      into = fresh.next("layer");
      operations.push({
        type: "add-layer",
        layer: { ...layer, id: into, objects: [] },
        index,
      });
      index += 1;
      open.push({ ...layer, id: into });
      counts.set(into, 0);
    }
    for (const id of layer.objects) {
      const object = source.objects[id] as DrawObject;
      const formulas = Object.fromEntries(
        Object.entries(object.formulas ?? {})
          .filter(([key]) => !(moved && (key === "x" || key === "y")))
          .map(([key, formula]) => [key, renamedFormula(formula, names)]),
      );
      const words =
        object.kind === "text"
          ? filled(object.text, { ...values, ...said })
          : undefined;
      const text =
        object.kind === "text" && words !== object.text
          ? { text: words, d: outline(object, words as string) ?? object.d }
          : {};
      const group = object.group ? groups.get(object.group) : whole;
      const place = counts.get(into) as number;
      counts.set(into, place + 1);
      operations.push({
        type: "add-object",
        layer: into,
        index: place,
        object: {
          ...relatedCopy(source.objects, object, copying),
          ...text,
          id: ids.get(id) as Id,
          ...(object.formulas ? { formulas } : {}),
          ...(group ? { group } : {}),
        } as DrawObject,
      });
    }
  }
  // The fields with formulas, computed from the values given.
  const inserted = new Set(ids.values());
  try {
    const working = applyAll(target, operations).document;
    operations.push(
      ...recompute(working, valuesOf(working)).filter(
        (operation) =>
          operation.type === "update-object" && inserted.has(operation.id),
      ),
    );
  } catch (error) {
    return (error as Error).message;
  }
  return {
    label: `Insert ${template.name}`,
    operations,
    ids: [...inserted],
    names: fields.names.flatMap(({ name, value, id }) =>
      said[name] === value
        ? []
        : [{ id: ids.get(id) as Id, text: said[name] as string }],
    ),
  };
}
