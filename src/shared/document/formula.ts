/**
 * Formulas, as decision 0040 decides: numbers, the names of parameters, + - * / ^,
 * brackets, and the functions of a calculator, read by a parser of Promptline itself,
 * without eval. A decimal comma counts as a point, as German writes numbers, and a
 * semicolon parts the arguments of min and max. The parameters of a document refer to
 * each other; a loop among them is refused with the chain that makes it.
 */

import type { Refusal } from "../refusal.ts";

/** Why a formula can't be read or computed, which the user or the agent corrects. */
export class FormulaError extends Error {
  override name = "FormulaError";
  /** What the window says of it, in the language of the user. */
  readonly refusal: Refusal;

  constructor(
    message: string,
    key: `formula.${FormulaRefusal}`,
    values: NonNullable<Refusal["values"]> = {},
  ) {
    super(message);
    this.refusal = { key, values };
  }
}

/** Why a formula or a parameter is wrong, by the text of the window that says it. */
type FormulaRefusal =
  | "sign"
  | "empty"
  | "ends"
  | "needs"
  | "end"
  | "unknown"
  | "divides"
  | "function"
  | "takes"
  | "finite"
  | "loop"
  | "name"
  | "shape";

/** What a formula needs where it has something else: a sign, or a number or a name. */
const NUMBER_OR_NAME = { key: "formula.numberOrName" } as const;

/** A name of a parameter: letters, digits and underscores, a letter first. */
export const NAME = /^[A-Za-zÄÖÜäöüß_][A-Za-zÄÖÜäöüß_0-9]*$/;

type Node =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "name"; readonly name: string }
  | { readonly kind: "unary"; readonly operand: Node }
  | {
      readonly kind: "binary";
      readonly op: "+" | "-" | "*" | "/" | "^";
      readonly left: Node;
      readonly right: Node;
    }
  | {
      readonly kind: "call";
      readonly name: string;
      readonly args: readonly Node[];
    };

const FUNCTIONS: Record<
  string,
  { arity: number | "many"; run: (...args: number[]) => number }
> = {
  sqrt: { arity: 1, run: Math.sqrt },
  abs: { arity: 1, run: Math.abs },
  round: { arity: 1, run: Math.round },
  floor: { arity: 1, run: Math.floor },
  ceil: { arity: 1, run: Math.ceil },
  sin: { arity: 1, run: (degrees) => Math.sin((degrees * Math.PI) / 180) },
  cos: { arity: 1, run: (degrees) => Math.cos((degrees * Math.PI) / 180) },
  tan: { arity: 1, run: (degrees) => Math.tan((degrees * Math.PI) / 180) },
  min: { arity: "many", run: Math.min },
  max: { arity: "many", run: Math.max },
};

const CONSTANTS: Record<string, number> = { pi: Math.PI };

/** The tokens of a formula: numbers, names, operators, brackets and semicolons. */
function tokens(text: string): string[] {
  const found =
    text.match(
      /\d+(?:[.,]\d+)?|\.\d+|[A-Za-zÄÖÜäöüß_][A-Za-zÄÖÜäöüß_0-9]*|[-+*/^();]|\S/g,
    ) ?? [];
  const bad = found.find(
    (token) => !/^(\d|\.|[A-Za-zÄÖÜäöüß_]|[-+*/^();])/.test(token),
  );
  if (bad) {
    throw new FormulaError(
      `The formula has a sign it doesn't know: ${bad}`,
      "formula.sign",
      { sign: bad },
    );
  }
  return found;
}

/** Reads a formula, with or without its = in front, into a tree. */
export function parseFormula(text: string): Node {
  const list = tokens(text.trim().replace(/^=/, ""));
  if (list.length === 0) {
    throw new FormulaError("The formula is empty.", "formula.empty");
  }
  let at = 0;
  const peek = () => list[at];
  const take = (expected?: string) => {
    const token = list[at];
    if (expected !== undefined && token !== expected) {
      throw token === undefined
        ? new FormulaError(
            `The formula ends where it needs ${expected}.`,
            "formula.ends",
            { needs: expected },
          )
        : new FormulaError(
            `The formula has ${token} where it needs ${expected}.`,
            "formula.needs",
            { has: token, needs: expected },
          );
    }
    at += 1;
    return token as string;
  };
  // sum: product (+|- product)*; product: power (*|/ power)*; power: unary (^ power)?
  const sum = (): Node => {
    let node = product();
    while (peek() === "+" || peek() === "-") {
      const op = take() as "+" | "-";
      node = { kind: "binary", op, left: node, right: product() };
    }
    return node;
  };
  const product = (): Node => {
    let node = power();
    while (peek() === "*" || peek() === "/") {
      const op = take() as "*" | "/";
      node = { kind: "binary", op, left: node, right: power() };
    }
    return node;
  };
  const power = (): Node => {
    const base = unary();
    if (peek() === "^") {
      take();
      return { kind: "binary", op: "^", left: base, right: power() };
    }
    return base;
  };
  const unary = (): Node => {
    if (peek() === "-") {
      take();
      return { kind: "unary", operand: unary() };
    }
    if (peek() === "+") {
      take();
      return unary();
    }
    return atom();
  };
  const atom = (): Node => {
    const token = peek();
    if (token === undefined) {
      throw new FormulaError(
        "The formula ends where it needs a number or a name.",
        "formula.ends",
        { needs: NUMBER_OR_NAME },
      );
    }
    if (token === "(") {
      take();
      const inner = sum();
      take(")");
      return inner;
    }
    if (/^(\d|\.)/.test(token)) {
      take();
      return { kind: "number", value: Number(token.replace(",", ".")) };
    }
    if (/^[A-Za-zÄÖÜäöüß_]/.test(token)) {
      take();
      if (peek() === "(") {
        take();
        const args = [sum()];
        while (peek() === ";") {
          take();
          args.push(sum());
        }
        take(")");
        return { kind: "call", name: token, args };
      }
      return { kind: "name", name: token };
    }
    throw new FormulaError(
      `The formula has ${token} where it needs a number or a name.`,
      "formula.needs",
      { has: token, needs: NUMBER_OR_NAME },
    );
  };
  const tree = sum();
  if (at < list.length) {
    throw new FormulaError(
      `The formula has ${list[at]} where it should end.`,
      "formula.end",
      { has: list[at] as string },
    );
  }
  return tree;
}

/** The names of the parameters that a formula refers to. */
export function namesOf(text: string): string[] {
  const names = new Set<string>();
  const walk = (node: Node) => {
    if (node.kind === "name") {
      names.add(node.name);
    } else if (node.kind === "unary") {
      walk(node.operand);
    } else if (node.kind === "binary") {
      walk(node.left);
      walk(node.right);
    } else if (node.kind === "call") {
      node.args.forEach(walk);
    }
  };
  walk(parseFormula(text));
  return [...names].filter((name) => !(name.toLowerCase() in CONSTANTS));
}

/** The value of a formula with the values of the parameters. */
export function evaluate(
  text: string,
  values: ReadonlyMap<string, number>,
): number {
  const run = (node: Node): number => {
    switch (node.kind) {
      case "number":
        return node.value;
      case "name": {
        const value =
          values.get(node.name) ?? CONSTANTS[node.name.toLowerCase()];
        if (value === undefined) {
          throw new FormulaError(
            `The document has no parameter ${node.name}.`,
            "formula.unknown",
            { name: node.name },
          );
        }
        return value;
      }
      case "unary":
        return -run(node.operand);
      case "binary": {
        const [a, b] = [run(node.left), run(node.right)];
        switch (node.op) {
          case "+":
            return a + b;
          case "-":
            return a - b;
          case "*":
            return a * b;
          case "/":
            if (b === 0) {
              throw new FormulaError(
                "The formula divides by 0.",
                "formula.divides",
              );
            }
            return a / b;
          default:
            return a ** b;
        }
      }
      case "call": {
        const fn = FUNCTIONS[node.name.toLowerCase()];
        if (!fn) {
          throw new FormulaError(
            `The formula has no function ${node.name}.`,
            "formula.function",
            { name: node.name },
          );
        }
        if (fn.arity !== "many" && node.args.length !== fn.arity) {
          throw new FormulaError(
            `${node.name} takes ${fn.arity} value(s).`,
            "formula.takes",
            { name: node.name, count: fn.arity },
          );
        }
        return fn.run(...node.args.map(run));
      }
    }
  };
  const value = run(parseFormula(text));
  if (!Number.isFinite(value)) {
    throw new FormulaError(
      "The formula has no finite value.",
      "formula.finite",
    );
  }
  return value;
}

/** Whether a field's text is a formula, which starts with =, rather than a plain number. */
export function isFormula(text: string): boolean {
  return text.trim().startsWith("=");
}

/**
 * The values of the parameters, each from its expression and the others, in the
 * order of their dependencies; a loop is refused with its chain.
 */
export function parameterValues(
  expressions: ReadonlyMap<string, string>,
): Map<string, number> {
  const values = new Map<string, number>();
  const visiting: string[] = [];
  const visit = (name: string) => {
    if (values.has(name)) {
      return;
    }
    if (visiting.includes(name)) {
      const loop = [...visiting.slice(visiting.indexOf(name)), name];
      throw new FormulaError(
        `The parameters refer to each other in a loop: ${loop.join(" → ")}.`,
        "formula.loop",
        { loop: loop.join(" → ") },
      );
    }
    // Only the names of the map come here, which each have an expression.
    const expression = expressions.get(name) as string;
    visiting.push(name);
    for (const each of namesOf(expression)) {
      if (expressions.has(each)) {
        visit(each);
      }
    }
    visiting.pop();
    values.set(name, evaluate(expression, values));
  };
  for (const name of expressions.keys()) {
    visit(name);
  }
  return values;
}
