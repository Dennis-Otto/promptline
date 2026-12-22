/**
 * The tools of the core in short, for the rules that the chat gives Codex: how each is
 * called, by the names and the kinds of its values, and what it is for. Codex shows its
 * model none of the tools of a server and lets it look each up, a round of the model and
 * some 600 tokens each time: in the real chats, one request in five looked up nothing
 * but how to call a tool that nearly every chat calls.
 */
import type { Tool as ListedTool } from "@modelcontextprotocol/sdk/types.js";
import { CORE_TOOLS } from "./core.ts";

/** A schema of JSON as the tools of Promptline have it, as far as a signature says it. */
interface Schema {
  readonly type?: string | readonly string[];
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly anyOf?: readonly Schema[];
  readonly oneOf?: readonly Schema[];
  readonly items?: Schema;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
}

/** The kind of a value, as TypeScript writes it. */
export function kindOf(schema: Schema): string {
  const { enum: values, anyOf, oneOf, items, properties, required } = schema;
  if (values) {
    return values.map((value) => JSON.stringify(value)).join("|");
  }
  if (schema.const !== undefined) {
    return JSON.stringify(schema.const);
  }
  const some = anyOf ?? oneOf;
  if (some) {
    return [...new Set(some.map(kindOf))].join("|");
  }
  if (items) {
    const kind = kindOf(items);
    return /[|{]/.test(kind) ? `(${kind})[]` : `${kind}[]`;
  }
  if (properties) {
    return `{${Object.entries(properties)
      .map(
        ([name, value]) =>
          `${name}${required?.includes(name) ? "" : "?"}:${kindOf(value)}`,
      )
      .join(", ")}}`;
  }
  const kinds = [schema.type ?? "any"].flat();
  return kinds.map((kind) => (kind === "integer" ? "number" : kind)).join("|");
}

/** The start of a description, whole sentences up to so many characters where one ends there, else words. */
export function startOf(description: string, most: number): string {
  if (description.length <= most) {
    return description;
  }
  const start = description.slice(0, most + 1);
  const sentence = start.search(/\.\s(?![\s\S]*\.\s)/);
  return sentence > most / 3
    ? start.slice(0, sentence + 1)
    : `${start.slice(0, start.lastIndexOf(" "))} …`;
}

/** How long what a tool is for may be, in characters. */
const PURPOSE = 180;

/** The tools of the core, a line for each: how it is called and what it is for. */
export function signatures(tools: readonly ListedTool[]): string {
  return tools
    .filter((tool) => CORE_TOOLS.has(tool.name))
    .map(
      ({ name, description, inputSchema }) =>
        `- ${name}(${kindOf(inputSchema as Schema).replace(/^\{\}$/, "")}): ${startOf(String(description), PURPOSE)}`,
    )
    .join("\n");
}

/**
 * The rules as Codex reads them, as the instructions of a project: those of the server,
 * and after them the common tools in short, so that it calls them without looking each up.
 */
export function codexRules(
  rules: string,
  tools: readonly ListedTool[],
): string {
  return `${rules}

The common tools, each with its values (? marks one that may stay out) and what it is for. Call them as they stand here, without looking them up first; where you call tools from exec, each is tools.mcp__promptline__NAME(values), and its answer's content[0].text is JSON. For what a value means, and for every other tool that the rules name, read the tool's own description.
${signatures(tools)}`;
}
