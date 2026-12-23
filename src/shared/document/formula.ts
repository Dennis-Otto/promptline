/**
 * Formulas, as decision 0040 decides: numbers, the names of parameters, + - * / ^,
 * brackets, and the functions of a calculator, read by a parser of Promptline itself,
 * without eval. A decimal comma counts as a point, as German writes numbers, and a
 * semicolon parts the arguments of min and max. The parameters of a document refer to
 * each other; a loop among them is refused with the chain that makes it.
 */

/** Why a formula can't be read or computed, which the user or the agent corrects. */
export class FormulaError extends Error {
  override name = "FormulaError";
}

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

const FUNCTIONS = new Map<
  string,
  { arity: 1 | "many"; run: (...args: number[]) => number }
>([
  ["sqrt", { arity: 1, run: Math.sqrt }],
  ["abs", { arity: 1, run: Math.abs }],
  ["round", { arity: 1, run: Math.round }],
  ["floor", { arity: 1, run: Math.floor }],
  ["ceil", { arity: 1, run: Math.ceil }],
  ["sin", { arity: 1, run: (degrees) => Math.sin((degrees * Math.PI) / 180) }],
  ["cos", { arity: 1, run: (degrees) => Math.cos((degrees * Math.PI) / 180) }],
  ["tan", { arity: 1, run: (degrees) => Math.tan((degrees * Math.PI) / 180) }],
  ["min", { arity: "many", run: Math.min }],
  ["max", { arity: "many", run: Math.max }],
]);

const CONSTANTS: ReadonlyMap<string, number> = new Map([["pi", Math.PI]]);

/** The value of a name that is a number of its own, in either case; undefined for any other. */
const constantOf = (name: string) => CONSTANTS.get(name.toLowerCase());

/** The tokens of a formula: numbers, names, operators, brackets and semicolons. */
function tokens(text: string): string[] {
  const found =
    text.match(
      /\d+(?:[.,]\d+)?|\.\d+|[A-Za-zÄÖÜäöüß_][A-Za-zÄÖÜäöüß_0-9]*|[-+*/^();]|\S/g,
    ) ?? [];
  const bad = found.find(
    (token) => !/^(\d|\.|[A-Za-zÄÖÜäöüß_]|[-+*/^();])/.test(token),
  );
  if (bad === ",") {
    throw new FormulaError(
      "A comma only writes a decimal number: part values with a semicolon, such as max(10; 5).",
    );
  }
  if (bad) {
    throw new FormulaError(`The formula has a sign it doesn't know: ${bad}`);
  }
  return found;
}

/** Reads a formula, with or without its = in front, into a tree. */
export function parseFormula(text: string): Node {
  const list = tokens(text.trim().replace(/^=/, ""));
  if (list.length === 0) {
    throw new FormulaError("The formula is empty.");
  }
  let at = 0;
  const peek = () => list[at];
  const take = (expected?: string) => {
    const token = list[at];
    if (expected !== undefined && token !== expected) {
      throw new FormulaError(
        token === undefined
          ? `The formula ends where it needs ${expected}.`
          : `The formula has ${token} where it needs ${expected}.`,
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
    );
  };
  const tree = sum();
  if (at < list.length) {
    throw new FormulaError(`The formula has ${list[at]} where it should end.`);
  }
  return tree;
}

/** The parts of a formula, each before those that it is made of. */
function* partsOf(node: Node): Generator<Node> {
  yield node;
  if (node.kind === "unary") {
    yield* partsOf(node.operand);
  } else if (node.kind === "binary") {
    yield* partsOf(node.left);
    yield* partsOf(node.right);
  } else if (node.kind === "call") {
    for (const arg of node.args) {
      yield* partsOf(arg);
    }
  }
}

/** The names of the parameters that a formula refers to. */
export function namesOf(text: string): string[] {
  const names = new Set<string>();
  for (const node of partsOf(parseFormula(text))) {
    if (node.kind === "name") {
      names.add(node.name);
    }
  }
  return [...names].filter((name) => constantOf(name) === undefined);
}

/**
 * Every name that a formula reads, that of a constant too, such as Pi: where a parameter
 * has that name, its value counts, as evaluate takes it.
 */
export function readsOf(text: string): string[] {
  return [...partsOf(parseFormula(text))].flatMap((node) =>
    node.kind === "name" ? [node.name] : [],
  );
}

/** Whether a name is a number of its own, such as pi, which a formula reads where no parameter has it. */
export const isConstant = (name: string): boolean =>
  constantOf(name) !== undefined;

/** A formula with the names of parameters in it renamed, each as a whole word that calls nothing. */
export function renamedFormula(
  formula: string,
  names: ReadonlyMap<string, string>,
): string {
  return formula.replace(
    /(?<![\wÄÖÜäöüß])[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*(?![\wÄÖÜäöüß]|\s*\()/g,
    (name) => names.get(name) ?? name,
  );
}

/**
 * Refuses a formula, as the user or an agent writes it, that reads but means another
 * one: max(10,5) takes the one value 10.5, as its comma is a decimal comma. One that a
 * drawing keeps from before is computed as it was, so that its file still opens.
 */
export function checkWritten(text: string): void {
  for (const node of partsOf(parseFormula(text))) {
    if (
      node.kind === "call" &&
      node.args.length < 2 &&
      FUNCTIONS.get(node.name.toLowerCase())?.arity === "many"
    ) {
      throw new FormulaError(
        `${node.name} takes two values or more, parted with a semicolon: ${node.name}(10; 5).`,
      );
    }
  }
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
        const value = values.get(node.name) ?? constantOf(node.name);
        if (value === undefined) {
          throw new FormulaError(`The document has no parameter ${node.name}.`);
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
              throw new FormulaError("The formula divides by 0.");
            }
            return a / b;
          default:
            return a ** b;
        }
      }
      case "call": {
        const fn = FUNCTIONS.get(node.name.toLowerCase());
        if (!fn) {
          throw new FormulaError(`The formula has no function ${node.name}.`);
        }
        if (fn.arity !== "many" && node.args.length !== fn.arity) {
          throw new FormulaError(`${node.name} takes ${fn.arity} value.`);
        }
        return fn.run(...node.args.map(run));
      }
    }
  };
  const value = run(parseFormula(text));
  if (!Number.isFinite(value)) {
    throw new FormulaError("The formula has no finite value.");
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
      // One named as a constant that comes back to itself reads the constant there.
      if (namesOf(name).length === 0) {
        return;
      }
      const loop = [...visiting.slice(visiting.indexOf(name)), name];
      throw new FormulaError(
        `The parameters refer to each other in a loop: ${loop.join(" → ")}.`,
      );
    }
    // Only the names of the map come here, which each have an expression.
    const expression = expressions.get(name) as string;
    visiting.push(name);
    for (const each of readsOf(expression)) {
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
