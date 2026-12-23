// The comparison of the two READMEs, scripts/readmes.ts, which scripts/check-project.sh
// runs: that what one of them has and the other lacks doesn't pass, and what may differ does.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { differences } from "../scripts/readmes.ts";

const ENGLISH = `# Promptline

[What you need](#what-you-need) · [Deutsch](README.de.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/start.dark.png">
  <img src="docs/start.png" alt="A plate of 304.8 mm" width="1280">
</picture>

## What you need

- **A computer:** Windows 10 or newer, for the *xTool devices*
- **A plan,** from Pro on ([the prices](docs/prices.md#plans))

Choose **File > Phone…**, or on Linux *Save xTool Files…*, for the X1:

\`\`\`sh
npm ci
npm start
\`\`\`
`;
const GERMAN = `# Promptline

[Was du brauchst](#was-du-brauchst) · [English](README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/start.de.dark.png">
  <img src="docs/start.de.png" alt="Eine Platte von 304,8 mm" width="1280">
</picture>

## Was du brauchst

- **Einen Computer:** Windows 10 oder neuer, für die *xTool-Geräte*
- **Ein Abo,** ab Pro ([die Preise](docs/prices.md#plans))

Wähle für den X1 **Ablage > Handy …**, unter Linux
auch *xTool-Dateien speichern …*:

\`\`\`sh
npm ci
npm start
\`\`\`
`;

/** The differences once `from` reads `to` in one of the pages, as the check prints them. */
function said(
  page: "README.md" | "README.de.md",
  from: string,
  to: string,
  has = (_: string) => false,
): string[] {
  const change = (text: string) => {
    assert.equal(text.split(from).length, 2, from);
    return text.replace(from, () => to);
  };
  return differences(
    page === "README.md" ? change(ENGLISH) : ENGLISH,
    page === "README.de.md" ? change(GERMAN) : GERMAN,
    has,
  ).map((each) => `${each.page}:${each.line}: ${each.what}`);
}

describe("the two READMEs", () => {
  it("are equal where only the words, the German files and the decimal comma differ", () => {
    assert.deepEqual(
      differences(ENGLISH, GERMAN, () => false),
      [],
    );
  });

  it("differ by a section, a paragraph or an item that one of them lacks", () => {
    assert.deepEqual(
      said(
        "README.md",
        "Choose **File",
        "## New\n\nMade in 2026.\n\nChoose **File",
      ),
      [
        "README.md:15: this heading of level 2 is missing in README.de.md, at about line 15",
        "README.md:17: this paragraph is missing in README.de.md, at about line 15",
      ],
    );
    assert.deepEqual(
      said(
        "README.de.md",
        "- **Ein Abo,** ab Pro ([die Preise](docs/prices.md#plans))\n",
        "",
      ),
      [
        "README.md:13: this item of a list is missing in README.de.md, at about line 14",
      ],
    );
  });

  it("differ by a number, a link, a picture or a command", () => {
    assert.deepEqual(said("README.md", "Windows 10", "Windows 11"), [
      "README.de.md:12: lacks what line 12 of README.md has: the number 11",
      "README.md:12: lacks what line 12 of README.de.md has: the number 10",
    ]);
    assert.deepEqual(said("README.de.md", "#plans", ""), [
      "README.de.md:13: lacks what line 13 of README.md has: `docs/prices.md#plans`",
      "README.md:13: lacks what line 13 of README.de.md has: `docs/prices.md`",
    ]);
    assert.deepEqual(said("README.md", "docs/start.png", "docs/new.png"), [
      "README.de.md:5: lacks what line 5 of README.md has: `docs/new.png`",
      "README.md:5: lacks what line 5 of README.de.md has: `docs/start.png`",
    ]);
    assert.deepEqual(said("README.md", "npm start", "npm run start"), [
      "README.de.md:18: lacks what line 17 of README.md has: the line `npm run start`",
      "README.md:17: lacks what line 18 of README.de.md has: the line `npm start`",
    ]);
  });

  it("differ by a link to a heading that isn't there, or to another one", () => {
    assert.deepEqual(said("README.de.md", "(#was-du-brauchst)", "(#kosten)"), [
      "README.de.md:3: lacks what line 3 of README.md has: a link to heading 2",
      "README.md:3: lacks what line 3 of README.de.md has: a link to #kosten, which no heading has",
    ]);
  });

  it("name what the window shows as the German window does", () => {
    assert.deepEqual(said("README.de.md", "*xTool-Geräte*", "*Geräte*"), [
      "README.de.md:12: line 12 of README.md names *xTool devices*, which the German window calls *xTool-Geräte*",
    ]);
    assert.deepEqual(
      said("README.de.md", "Ablage > Handy …", "Ablage > Telefon"),
      [
        "README.de.md:15: line 15 of README.md names *Phone…*, which the German window calls *Handy …*",
      ],
    );
  });

  it("lead to the German page once there is one", () => {
    const prices = (file: string) => file === "docs/prices.de.md";
    assert.deepEqual(
      differences(ENGLISH, GERMAN, prices).map(({ line, what }) => [
        line,
        what,
      ]),
      [
        [
          13,
          "leads to docs/prices.md, but there is docs/prices.de.md in German",
        ],
      ],
    );
    assert.deepEqual(
      said("README.de.md", "prices.md#plans", "prices.de.md#plans", prices),
      [],
    );
  });
});
