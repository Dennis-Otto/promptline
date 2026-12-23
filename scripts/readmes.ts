/**
 * Holds README.md and README.de.md equal, which say the same in English and in German at
 * the same places: a section, a paragraph, an item of a list, a picture, a link, a command
 * or a number that one of them has and the other lacks fails here, with its line, and so
 * does a name of the window that the German one doesn't call as the German window does.
 * What only a person can tell stays open: whether the words between them say the same.
 *
 *   node scripts/readmes.ts
 *
 * scripts/check-project.sh runs it, and .github/checks.project.toml explains it.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MESSAGES, type MessageKey } from "../src/shared/i18n.ts";

export const ENGLISH = "README.md";
export const GERMAN = "README.de.md";

/** A difference: the page and the line to look at, and what is wrong there. */
export interface Difference {
  readonly page: string;
  readonly line: number;
  readonly what: string;
}

/** A part of a page that stands by itself, such as a paragraph or a picture. */
interface Block {
  readonly line: number;
  readonly kind: string;
  readonly text: string;
}

/** The kinds of blocks of one line, by how it begins. */
const KINDS: readonly (readonly [RegExp, (line: string) => string])[] = [
  [/^#{1,6} /, (line) => `heading of level ${line.indexOf(" ")}`],
  [/^\s*([-*+]|\d+\.) /, () => "item of a list"],
  [/^\|/, () => "row of a table"],
  [/^\s*</, () => "line of HTML"],
];
const PARAGRAPH = "paragraph";
const CODE = "block of code";
const PICTURE = "picture";

/** The blocks of a page in their order, each with the line where it begins. */
function blocksOf(page: string): Block[] {
  const lines = page.split("\n");
  const blocks: Block[] = [];
  /** Adds the lines up to the one that ends what began at `from`, and gives its place. */
  const upTo = (from: number, kind: string, end: RegExp) => {
    const found = lines.findIndex((line, at) => at > from && end.test(line));
    const last = found < 0 ? lines.length - 1 : found;
    const text = lines.slice(from, last + 1).join("\n");
    blocks.push({ line: from + 1, kind, text });
    return last;
  };
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at] as string;
    const fence = /^\s*(`{3,})/.exec(line)?.[1];
    if (fence) {
      at = upTo(at, CODE, new RegExp(`^\\s*${fence}\\s*$`));
    } else if (/^\s*<picture>/.test(line)) {
      at = upTo(at, PICTURE, /<\/picture>/);
    } else if (line.trim()) {
      const kind = KINDS.find(([begins]) => begins.test(line))?.[1](line);
      const before = blocks.at(-1);
      if (!kind && before?.kind === PARAGRAPH && lines[at - 1]?.trim()) {
        blocks.pop();
        blocks.push({ ...before, text: `${before.text}\n${line}` });
      } else {
        blocks.push({ line: at + 1, kind: kind ?? PARAGRAPH, text: line });
      }
    }
  }
  return blocks;
}

/** The anchor that GitHub gives a heading. */
const anchorOf = (heading: string) =>
  heading
    .replace(/^#+ /, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
    .replaceAll(" ", "-");

/** A file of the German page by its English name: look.de.dark.png is look.dark.png. */
const inEnglish = (file: string) =>
  file.replace(/\.de(?=(\.dark)?\.\w+(#|$))/, "");

/** What a block says that reads alike in every language, in an order of its own. */
function factsOf(block: Block, headings: readonly string[]): string[] {
  if (block.kind === CODE) {
    return block.text.split("\n").map((line) => `the line \`${line.trim()}\``);
  }
  const facts: string[] = [];
  const target = (to: string) => {
    const heading = headings.indexOf(to.slice(1));
    if (to.startsWith("#")) {
      return heading < 0
        ? `a link to ${to}, which no heading has`
        : `a link to heading ${heading + 1}`;
    }
    return [ENGLISH, GERMAN].includes(to)
      ? "a link to the other language"
      : `\`${inEnglish(to)}\``;
  };
  const text = block.text
    .replace(/`([^`]+)`/g, (code) => {
      facts.push(`the code ${code}`);
      return " ";
    })
    .replace(/<[^>]*>/g, (tag) => {
      for (const [, name, value] of tag.matchAll(/(\w+)="([^"]*)"/g)) {
        if (/^(src|srcset|href)$/.test(name as string)) {
          facts.push(target(value as string));
        } else if (/^(width|height)$/.test(name as string)) {
          facts.push(`the ${name} ${value}`);
        }
      }
      return ` ${/alt="([^"]*)"/.exec(tag)?.[1] ?? ""} `;
    })
    .replace(/\]\(([^)\s]+)\)/g, (_, to: string) => {
      facts.push(target(to));
      return "] ";
    });
  // A number by itself: the 4 of 4 mm, not that of C4. German writes 304,8 for 304.8.
  for (const [number] of text.matchAll(
    /(?<![\p{L}\d.,])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu,
  )) {
    facts.push(`the number ${number.replaceAll(",", ".")}`);
  }
  return facts.sort();
}

/** What `of` has and `from` lacks, each as often as it is missing. */
function missing(from: readonly string[], of: readonly string[]): string[] {
  const left = [...from];
  return of.filter((fact) => {
    const at = left.indexOf(fact);
    if (at >= 0) {
      left.splice(at, 1);
    }
    return at < 0;
  });
}

/**
 * The runs of blocks between those that both pages have, by the longest row of equal
 * ones in the same order; the pairs of equal ones too, as runs of one block each.
 */
function runsOf(
  left: readonly string[],
  right: readonly string[],
): (readonly [number, number, number, number])[] {
  const longest = Array.from({ length: left.length + 1 }, () =>
    new Array<number>(right.length + 1).fill(0),
  );
  const at = (i: number, j: number) => longest[i]?.[j] ?? 0;
  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      (longest[i] as number[])[j] =
        left[i] === right[j]
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const runs: (readonly [number, number, number, number])[] = [];
  let [i, j, fromI, fromJ] = [0, 0, 0, 0];
  const between = () => {
    if (fromI < i || fromJ < j) {
      runs.push([fromI, i, fromJ, j]);
    }
  };
  while (i < left.length || j < right.length) {
    if (i < left.length && left[i] === right[j]) {
      between();
      runs.push([i, i + 1, j, j + 1]);
      [i, j] = [i + 1, j + 1];
      [fromI, fromJ] = [i, j];
    } else if (i < left.length && at(i + 1, j) >= at(i, j + 1)) {
      i += 1;
    } else {
      j += 1;
    }
  }
  between();
  return runs;
}

/** A name as the window shows it, whichever space stands in it. */
const spaced = (name: string) => name.replace(/\s+/g, " ").trim();

/** The names that a block sets in italics, and each part of a menu in bold: **File > Phone…**. */
function namesOf({ text }: Block): string[] {
  const names: string[] = [];
  const rest = text
    .replace(/`[^`]+`/g, " ")
    .replace(/\*\*(.+?)\*\*/gs, (_, bold) => {
      if (bold.includes(" > ")) {
        names.push(...bold.split(" > "));
      }
      return " ";
    });
  names.push(
    ...[...rest.matchAll(/\*([^*]+)\*/g)].map((found) => found[1] as string),
  );
  return names.map(spaced);
}

/** What the German window calls what the English one calls `name`; nothing where it has no such text. */
function inGermanWindow(name: string): string[] {
  const keys = (Object.keys(MESSAGES.en) as MessageKey[]).filter(
    (key) => spaced(MESSAGES.en[key]) === name,
  );
  return [...new Set(keys.map((key) => spaced(MESSAGES.de[key])))];
}

/**
 * The differences between the two pages; `has` says whether the repository has a file,
 * as a link of the German page leads to the German file where there is one.
 */
export function differences(
  english: string,
  german: string,
  has: (file: string) => boolean,
): Difference[] {
  const pages = [
    { page: ENGLISH, blocks: blocksOf(english) },
    { page: GERMAN, blocks: blocksOf(german) },
  ].map(({ page, blocks }) => {
    const headings = blocks
      .filter(({ kind }) => kind.startsWith("heading"))
      .map(({ text }) => anchorOf(text));
    const facts = blocks.map((block) => factsOf(block, headings));
    const signs = blocks.map(({ kind }, at) =>
      [kind, ...(facts[at] ?? [])].join("\n"),
    );
    return { page, blocks, facts, signs };
  });
  const [en, de] = pages as [(typeof pages)[0], (typeof pages)[0]];
  const found: Difference[] = [];

  /** Says of each block from `from` to `to` of a page that the other one lacks it. */
  const alone = (
    one: typeof en,
    other: typeof en,
    from: number,
    to: number,
    by: number,
  ) => {
    for (const { line, kind } of one.blocks.slice(from, to)) {
      const near = other.blocks[by]?.line ?? other.blocks.at(-1)?.line ?? 1;
      found.push({
        page: one.page,
        line,
        what: `this ${kind} is missing in ${other.page}, at about line ${near}`,
      });
    }
  };
  /** Compares two blocks at the same place: what they say, and the names of the window. */
  const paired = (i: number, j: number) => {
    const [left, right] = [en.blocks[i] as Block, de.blocks[j] as Block];
    const [here, there] = [en.facts[i] as string[], de.facts[j] as string[]];
    for (const [page, line, lacks, of, at] of [
      [GERMAN, right.line, missing(there, here), ENGLISH, left.line],
      [ENGLISH, left.line, missing(here, there), GERMAN, right.line],
    ] as const) {
      if (lacks.length > 0) {
        found.push({
          page,
          line,
          what: `lacks what line ${at} of ${of} has: ${lacks.join(", ")}`,
        });
      }
    }
    const names = namesOf(right);
    for (const name of namesOf(left)) {
      const german = inGermanWindow(name);
      if (german.length > 0 && !german.some((each) => names.includes(each))) {
        found.push({
          page: GERMAN,
          line: right.line,
          what: `line ${left.line} of ${ENGLISH} names *${name}*, which the German window calls *${german.join("* or *")}*`,
        });
      }
    }
  };
  for (const [i, toI, j, toJ] of runsOf(en.signs, de.signs)) {
    const kinds = (page: typeof en, from: number, to: number) =>
      page.blocks
        .slice(from, to)
        .map(({ kind }) => kind)
        .join();
    if (kinds(en, i, toI) === kinds(de, j, toJ)) {
      for (let at = 0; i + at < toI; at += 1) {
        paired(i + at, j + at);
      }
    } else {
      alone(en, de, i, toI, j);
      alone(de, en, j, toJ, i);
    }
  }

  for (const { line, text } of de.blocks) {
    for (const [, linked, shown] of text.matchAll(
      /\]\(([^)\s#]+)[^)]*\)|(?:src|srcset|href)="([^"#]+)[^"]*"/g,
    )) {
      const file = (linked ?? shown) as string;
      const own = file.replace(/(\.dark)?\.\w+$/, ".de$&");
      if (own !== file && file !== ENGLISH && has(own)) {
        found.push({
          page: GERMAN,
          line,
          what: `leads to ${file}, but there is ${own} in German`,
        });
      }
    }
  }
  return found;
}

if (import.meta.main) {
  const root = path.join(import.meta.dirname, "..");
  const read = (page: string) => readFileSync(path.join(root, page), "utf8");
  const found = differences(read(ENGLISH), read(GERMAN), (file) =>
    existsSync(path.join(root, file)),
  );
  for (const { page, line, what } of found) {
    console.error(`${page}:${line}: ${what}.`);
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(
        `::error file=${page},line=${line},title=The two READMEs::${what}.`,
      );
    }
  }
  if (found.length > 0) {
    process.exitCode = 1;
  } else {
    console.log(`${ENGLISH} and ${GERMAN} have the same at the same places.`);
  }
}
