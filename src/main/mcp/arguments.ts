/**
 * The arguments of a call as a tool takes them. Zod drops an argument that a schema
 * doesn't have without a word, so that add_text with a `size` wrote 10 mm high and said
 * nothing: here such a call is refused before it runs, with the arguments that there are.
 */

import { z } from "zod";

/** What a schema of the arguments is made of, as far as unknown ones are looked for in it. */
type Schema = z.core.$ZodType;

/** Whether a value is an object with fields of its own. */
function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A field that a value has and its schema doesn't: its path, and the fields there are. */
interface Unknown {
  readonly path: (string | number)[];
  readonly known: readonly string[];
}

/** The fields of a value that its schema doesn't have, at any depth. */
function unknownIn(
  schema: Schema,
  value: unknown,
  path: (string | number)[] = [],
): Unknown[] {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return unknownIn(schema.unwrap(), value, path);
  }
  if (schema instanceof z.ZodArray) {
    return Array.isArray(value)
      ? value.flatMap((each, at) =>
          unknownIn(schema.element, each, [...path, at]),
        )
      : [];
  }
  if (schema instanceof z.ZodUnion) {
    // The kinds that take the value; none where the parse refuses it by itself.
    const [fewest] = schema.options
      .filter((option) => z.safeParse(option, value).success)
      .map((option) => unknownIn(option, value, path))
      .sort((a, b) => a.length - b.length);
    return fewest ?? [];
  }
  if (!(schema instanceof z.ZodObject && isFields(value))) {
    return [];
  }
  const shape: Record<string, Schema> = schema.shape;
  const known = Object.keys(shape);
  return Object.entries(value).flatMap(([key, field]) => {
    const own = Object.hasOwn(shape, key) ? shape[key] : undefined;
    return own
      ? unknownIn(own, field, [...path, key])
      : [{ path: [...path, key], known }];
  });
}

/** A path as a call writes it, such as parts[1].tilt.axis. */
function pathText(path: readonly PropertyKey[]): string {
  return path
    .map((each, at) =>
      typeof each === "number"
        ? `[${each}]`
        : `${at === 0 ? "" : "."}${String(each)}`,
    )
    .join("");
}

/** The schemas of the arguments, each made once for the shape of its tool. */
const schemas = new WeakMap<
  z.ZodRawShape,
  z.ZodType<Record<string, unknown>>
>();

/**
 * The schema that reads the arguments of a call of a tool with this input: as the input
 * says, and refusing an argument that it doesn't have, at any depth. Each refusal names
 * its argument, as the SDK gives the agent the messages alone, without where they are:
 * "expected number, received string" of a tool with twenty arguments.
 */
export function argumentsOf(
  input: z.ZodRawShape,
): z.ZodType<Record<string, unknown>> {
  const known = schemas.get(input);
  if (known) {
    return known;
  }
  const own = z.object(input);
  const made = z.unknown().transform((given, context) => {
    const refuse = (path: PropertyKey[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    for (const { path, known } of unknownIn(own, given)) {
      refuse(
        path,
        `there is no argument ${pathText(path)}${known.length > 0 ? `; there are ${known.join(", ")}` : ", as it takes none"}`,
      );
    }
    const read = own.safeParse(given);
    for (const { path, message } of read.error?.issues ?? []) {
      refuse(path, path.length > 0 ? `${pathText(path)}: ${message}` : message);
    }
    return read.data ?? {};
  });
  schemas.set(input, made);
  return made;
}
