import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { readRecipes, writeRecipes } from "../src/main/recipe-file.ts";
import { newProblems, reviewPrompt } from "../src/main/review.ts";
import { addMenu, contextMenu } from "../src/renderer/menu.ts";
import { chatEventHtml, userMessageHtml } from "../src/renderer/page.ts";
import {
  folded,
  MAX_ENTRIES,
  paletteEntries,
  paletteHtml,
  searchPalette,
  shortcutText,
} from "../src/renderer/palette.ts";
import {
  quickActions,
  quickActionsHtml,
} from "../src/renderer/quick-actions.ts";
import {
  START_IDEAS,
  START_PARTS,
  startPageHtml,
} from "../src/renderer/start-page.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { MESSAGES, textOf } from "../src/shared/i18n.ts";
import {
  MAX_RECIPES,
  type Recipe,
  recipeFields,
  recipeFrom,
  recipeName,
  recipePrompts,
  recipesFrom,
  withRecipe,
} from "../src/shared/recipes.ts";

const plate: Recipe = {
  id: "r1",
  name: "Name plate",
  prompts: ["Draw a plate for {Name} from { Ort }", "Add leaves around {Name}"],
};

describe("the palette", () => {
  const menus = [
    addMenu("de"),
    contextMenu(
      { selected: 1, canPaste: false, gridShown: true, snapping: true },
      "de",
    ),
  ];

  it("lists the commands that can run, each once, the recipes and the panels", () => {
    const entries = paletteEntries(menus, [plate], "de");
    assert.deepEqual(entries[0], {
      kind: "recipe",
      label: "Name plate",
      id: "r1",
    });
    const labels = entries.map((entry) => entry.label);
    assert.ok(labels.includes("Box mit Fingerzinken"));
    assert.ok(labels.includes("Chat zeigen"));
    // Paste can't run now; a command of both menus comes once.
    assert.ok(
      !entries.some(
        (entry) => entry.kind === "command" && entry.command === "paste",
      ),
    );
    const undo = entries.filter(
      (entry) => entry.kind === "command" && entry.command === "undo",
    );
    assert.equal(undo.length, 1);
    assert.deepEqual(undo[0], {
      kind: "command",
      label: "Rückgängig",
      command: "undo",
      accelerator: "CmdOrCtrl+Z",
    });
  });

  it("asks the chat first, then finds what each word names, beginnings first", () => {
    const entries = paletteEntries(menus, [plate], "de");
    assert.equal(
      searchPalette(entries, "  ", "de").length,
      Math.min(entries.length, MAX_ENTRIES),
    );
    const many = Array.from({ length: MAX_ENTRIES + 5 }, (_, at) => ({
      kind: "recipe" as const,
      label: `Recipe ${at}`,
      id: `r${at}`,
    }));
    assert.equal(searchPalette(many, "").length, MAX_ENTRIES);
    assert.equal(searchPalette(many, "recipe").length, MAX_ENTRIES);
    const found = searchPalette(entries, "box", "de");
    assert.deepEqual(found[0], {
      kind: "ask",
      label: "Im Chat fragen: „box“",
      prompt: "box",
    });
    assert.equal(found[1]?.label, "Box mit Fingerzinken");
    // A word inside a name comes after one at its beginning; accents don't matter.
    const shown = searchPalette(entries, "zeigen", "de").map(
      (entry) => entry.label,
    );
    assert.ok(shown.includes("Ebenen zeigen"));
    assert.ok(
      searchPalette(entries, "ruckgangig", "de").some(
        (entry) => entry.label === "Rückgängig",
      ),
    );
    const order = searchPalette(
      [
        { kind: "panel", label: "Show the Layers", panel: "layers" },
        { kind: "panel", label: "Layers of glass", panel: "layers" },
        { kind: "panel", label: "Multilayers", panel: "layers" },
      ],
      "layers",
    ).map((entry) => entry.label);
    assert.deepEqual(order.slice(1), [
      "Layers of glass",
      "Show the Layers",
      "Multilayers",
    ]);
    assert.deepEqual(searchPalette(entries, "zzzz", "de").length, 1);
    assert.equal(folded("Größe"), "große");
  });

  it("shows its entries with their kinds and shortcuts", () => {
    assert.equal(shortcutText("Shift+CmdOrCtrl+Z", true), "⇧⌘Z");
    assert.equal(shortcutText("Alt+CmdOrCtrl+Z", false), "Alt+Ctrl+Z");
    assert.equal(shortcutText("Alt+X", true), "⌥X");
    assert.match(paletteHtml([], 0, "de"), /Nichts gefunden/);
    const html = paletteHtml(
      [
        { kind: "ask", label: "Ask: <b>", prompt: "<b>" },
        {
          kind: "command",
          label: "Undo",
          command: "undo",
          accelerator: "CmdOrCtrl+Z",
        },
        { kind: "recipe", label: "Plate", id: "r1" },
      ],
      1,
      "en",
    );
    assert.match(
      html,
      /id="palette-0" data-at="0" class="entry ask"><span class="label">Ask: &lt;b&gt;/,
    );
    assert.match(
      html,
      /class="entry command" aria-selected="true">[\s\S]*<kbd>Ctrl\+Z<\/kbd>/,
    );
    assert.match(html, /<span class="kind">Recipe<\/span><\/div>$/);
    assert.match(
      paletteHtml(
        [
          {
            kind: "command",
            label: "X",
            command: "undo",
            accelerator: "CmdOrCtrl+Z",
          },
        ],
        0,
        "en",
        true,
      ),
      /<kbd>⌘Z<\/kbd>/,
    );
  });
});

describe("the quick actions", () => {
  const picture = {
    id: "photo",
    kind: "image",
    name: "Photo",
    transform: [1, 0, 0, 1, 0, 0],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 10,
    height: 5,
    src: "data:image/png;base64,AAAA",
  } as DrawObject;
  const withPhoto = (): Document =>
    applyAll(welcomeDocument(), [
      { type: "add-object", layer: "engrave", index: 0, object: picture },
    ]).document;

  it("fit what is selected", () => {
    const ids = (document: Document, selection: string[]) =>
      quickActions(document, selection, "de").map((action) => action.id);
    assert.deepEqual(ids(withPhoto(), ["photo"]), [
      "background",
      "engrave",
      "cartoon",
      "sticker",
    ]);
    assert.deepEqual(ids(withPhoto(), ["title"]), ["arc", "series", "font"]);
    assert.deepEqual(ids(withPhoto(), ["frame"]), [
      "round",
      "contour",
      "dimensions",
    ]);
    assert.deepEqual(ids(withPhoto(), ["frame", "star"]), [
      "distribute",
      "union",
      "nest",
    ]);
    assert.deepEqual(ids(withPhoto(), []), ["check", "nestAll", "price"]);
    assert.deepEqual(ids(createDocument(), []), []);
    // An object that is gone counts as none selected.
    assert.deepEqual(ids(withPhoto(), ["gone"]), ["check", "nestAll", "price"]);
    const [background] = quickActions(withPhoto(), ["photo"], "de");
    assert.deepEqual(background, {
      id: "background",
      label: "Hintergrund entfernen",
      prompt:
        "Entferne den Hintergrund dieses Bildes: einen einfarbigen sofort mit remove_background, sonst mit dem Bildmodell, und setze das Ergebnis an seine Stelle.",
      withSelection: true,
    });
    assert.equal(quickActions(withPhoto(), [], "de")[0]?.withSelection, false);
    assert.match(
      quickActionsHtml(quickActions(withPhoto(), ["photo"])),
      /^<button type="button" class="quick" data-quick="background" title="Remove the background of this picture/,
    );
  });
});

describe("the start page", () => {
  it("asks first, then offers ideas, parts, recipes, projects and the sample", () => {
    const html = startPageHtml(
      [{ file: "/p/<Shop>.promptline", name: "<Shop>" }],
      [plate],
      "de",
    );
    // One field to type into, the chat's: the start page has a button into it.
    assert.match(
      html,
      /^<h2>Was möchtest du machen\?<\/h2><button type="button" class="start-chat" data-start="chat">Beschreib es im Chat/,
    );
    assert.ok(!html.includes("<textarea"));
    for (const idea of START_IDEAS) {
      assert.ok(html.includes(`data-idea="${idea}"`));
    }
    // The parts that come at once, with their icon and name of the + menu, and its hint as tooltip.
    for (const part of START_PARTS) {
      assert.match(
        html,
        new RegExp(
          `class="idea part" data-add="${part}" title="[^"]+"><svg[^>]*class="lucide start-icon"[\\s\\S]*?</svg><strong>[^<…]+</strong></button>`,
        ),
      );
    }
    assert.match(html, /<h3 class="start-heading">Sofort, ohne Chat<\/h3>/);
    assert.match(
      html,
      /<h3>Deine Rezepte<\/h3>[\s\S]*data-recipe="r1" title="Draw a plate[^"]*">Name plate<\/button><button type="button" class="start-remove" data-delete-recipe="r1"/,
    );
    assert.match(
      html,
      /data-recent="\/p\/&lt;Shop&gt;.promptline"[^>]*>&lt;Shop&gt;</,
    );
    assert.match(
      html,
      /data-start="sample" title="Ein fertiges Projekt zum Umsehen">Beispielprojekt öffnen/,
    );
    // Without recipes or projects, only the ideas.
    const plain = startPageHtml([], [], "en");
    assert.ok(!plain.includes('class="start-list"'));
    assert.match(plain, /Start empty/);
  });
});

describe("the recipes", () => {
  it("are read leniently, each once, at most so many", () => {
    assert.deepEqual(recipeFrom(plate), plate);
    assert.deepEqual(
      recipeFrom({
        id: "r2",
        name: `  ${"n".repeat(90)} `,
        prompts: ["  a ", "", 3, " "],
      }),
      { id: "r2", name: "n".repeat(80), prompts: ["a"] },
    );
    for (const wrong of [
      null,
      { ...plate, id: "bad id!" },
      { ...plate, id: 3 },
      { ...plate, name: " " },
      { ...plate, name: 3 },
      { ...plate, prompts: [] },
      { ...plate, prompts: "x" },
    ]) {
      assert.equal(recipeFrom(wrong), null);
    }
    assert.deepEqual(recipesFrom([plate, plate, null]), [plate]);
    assert.deepEqual(recipesFrom("none"), []);
    const many = Array.from({ length: MAX_RECIPES + 5 }, (_, at) => ({
      ...plate,
      id: `r${at}`,
    }));
    assert.equal(recipesFrom(many).length, MAX_RECIPES);
  });

  it("put the newest first, one of a name replaced, and ask for their words in braces", () => {
    const other: Recipe = { id: "r2", name: "Box", prompts: ["Make a box"] };
    const again: Recipe = { ...plate, id: "r3", name: "NAME PLATE" };
    assert.deepEqual(
      withRecipe([plate, other], again).map((each) => each.id),
      ["r3", "r2"],
    );
    assert.deepEqual(recipeFields(plate), ["Name", "Ort"]);
    assert.deepEqual(recipePrompts(plate, { Name: "Anna", Ort: "Köln" }), [
      "Draw a plate for Anna from Köln",
      "Add leaves around Anna",
    ]);
    assert.deepEqual(recipePrompts(plate), plate.prompts);
    assert.equal(
      recipeName("Draw a name plate of oak, 20 × 8 cm, with leaves"),
      "Draw a name plate of oak,",
    );
    assert.equal(
      recipeName("Supercalifragilisticexpialidocious-and-more-of-it words"),
      "Supercalifragilisticexpialidocious-and-…",
    );
  });

  it("live in a file of their own", () => {
    const file = path.join(
      mkdtempSync(path.join(tmpdir(), "promptline-recipes-")),
      "recipes.json",
    );
    assert.deepEqual(readRecipes(file), []);
    writeRecipes(file, [plate]);
    assert.deepEqual(readRecipes(file), [plate]);
    assert.match(readFileSync(file, "utf8"), /\n$/);
    writeFileSync(file, "broken");
    assert.deepEqual(readRecipes(file), []);
  });

  it("are kept from a message of the chat", () => {
    const text = textOf("de");
    assert.equal(
      userMessageHtml("Hi", [], undefined),
      '<li class="message user">Hi</li>',
    );
    assert.match(
      userMessageHtml("Box <b>", [], text),
      /^<li class="message user" data-prompt="Box &lt;b&gt;">Box &lt;b&gt;<button type="button" class="save-recipe" title="Als Rezept speichern".*<button type="button" class="copy" title="Kopieren"/,
    );
    assert.equal(
      userMessageHtml(" ", [], text),
      '<li class="message user" data-prompt=" "> </li>',
    );
  });
});

describe("the steps of the agent in the chat", () => {
  it("each have a name in both languages", () => {
    const unnamed = TOOLS.map((tool) => tool.name).filter(
      (name) =>
        !(`chat.tool.${name}` in MESSAGES.en) ||
        !(`chat.tool.${name}` in MESSAGES.de),
    );
    assert.deepEqual(unnamed, []);
  });
});

describe("the check of an agent's work", () => {
  const rect = (id: string, x: number) =>
    ({
      id,
      kind: "rect",
      name: id,
      transform: [1, 0, 0, 1, x, 10],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width: 20,
      height: 10,
      cornerRadius: 0,
    }) as DrawObject;
  const before = applyAll(welcomeDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: rect("far", 500),
    },
  ]).document;

  it("finds only the new problems that spoil a part", () => {
    assert.deepEqual(newProblems(before, before), []);
    // The part beyond the artboard was there before; a hidden layer is a note.
    const after = applyAll(before, [
      {
        type: "add-object",
        layer: "layer-1",
        index: 1,
        object: rect("over", 290),
      },
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    const found = newProblems(before, after);
    assert.deepEqual(
      found.map((each) => [each.kind, each.ids]),
      [["outside", ["over"]]],
    );
    assert.equal(
      reviewPrompt(found, after),
      "Promptline checked the drawing for the machine after your changes and found new problems:\n- over (over) lies beyond the artboard\nFix them with the tools of Promptline, or say in one sentence why they are right as they are. Look at the result with render_preview. Don't change anything else.",
    );
    assert.match(
      reviewPrompt(
        [{ kind: "tiny", severity: "warning", ids: ["gone"] }],
        after,
      ),
      /- gone is a part smaller than 0\.5 mm/,
    );
    const said = (problem: Record<string, unknown>) =>
      reviewPrompt(
        [{ severity: "warning", ids: ["gone"], ...problem } as never],
        after,
      ).split("\n")[1];
    assert.deepEqual(
      [
        said({ kind: "open-cut" }),
        said({ kind: "duplicate" }),
        said({ kind: "beyond-machine", machine: "xTool X1" }),
        said({
          kind: "not-offered",
          machine: "xTool X1",
          process: "print-and-cut",
        }),
        said({ kind: "double-line" }),
        said({ kind: "crossing" }),
        said({ kind: "too-fine", size: 0.1 }),
      ],
      [
        "- gone is an open line on a layer that cuts",
        "- gone lies exactly on another one and would be cut twice",
        "- gone reaches beyond the working area of the xTool X1",
        "- gone has the process print-and-cut, which the xTool X1 doesn't offer",
        "- gone shares a line with another object, which the machine would follow twice",
        "- gone crosses another part to cut, so that both come out in pieces",
        "- gone has a detail or a gap narrower than 0.1 mm, which the laser burns away",
      ],
    );
    assert.equal(
      chatEventHtml({ type: "review", count: 2 }, textOf("de")),
      '<li class="message note">Die Prüfung von Promptline fand 2 neue(s) Problem(e); der Assistent behebt sie.</li>',
    );
  });
});
