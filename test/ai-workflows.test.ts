import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { localRequestOf } from "../src/main/local-turn.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import { readRecipes, writeRecipes } from "../src/main/recipe-file.ts";
import { addMenu, contextMenu } from "../src/renderer/menu.ts";
import { userMessageHtml } from "../src/renderer/page.ts";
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
  sentActions,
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
  hasRecipe,
  MAX_RECIPES,
  type Recipe,
  recipeFields,
  recipeFrom,
  recipeName,
  recipePrompts,
  recipesFrom,
  withRecipe,
} from "../src/shared/recipes.ts";
import { tempFolder } from "./temp.ts";

const plate: Recipe = {
  id: "r1",
  name: "Name plate",
  prompts: ["Draw a plate for {Name} from { Ort }", "Add leaves around {Name}"],
};

describe("the search of commands", () => {
  const offered = {
    menus: [
      addMenu("de"),
      contextMenu(
        { selected: 1, canPaste: false, gridShown: true, snapping: true },
        "de",
      ),
    ],
    acts: ["contour:out", "raster:atkinson"],
  };

  it("lists the commands that can run, each once, those used last first, then the recipes", () => {
    const entries = paletteEntries(offered, [plate], ["act:contour:out"], "de");
    assert.deepEqual(entries[0], {
      kind: "command",
      label: "Kontur außen",
      id: "act:contour:out",
      task: "shape",
      recent: true,
    });
    assert.deepEqual(entries[1], {
      kind: "recipe",
      label: "Name plate",
      id: "r1",
    });
    const labels = entries.map((entry) => entry.label);
    assert.ok(labels.includes("Box mit Fingerzinken"));
    assert.ok(labels.includes("Chat zeigen"));
    // Promptline copied nothing yet, which could go back where it was; what another
    // program copied shows only once Paste asks for it. Undo is there always, once.
    const has = (id: string) =>
      entries.some((entry) => entry.kind === "command" && entry.id === id);
    assert.equal(has("paste-in-place"), false);
    assert.equal(has("paste"), true);
    const undo = entries.filter(
      (entry) => entry.kind === "command" && entry.id === "undo",
    );
    assert.deepEqual(undo, [
      {
        kind: "command",
        label: "Rückgängig",
        id: "undo",
        task: "edit",
        accelerator: "CmdOrCtrl+Z",
      },
    ]);
    // Nothing used last: the order of the list.
    assert.equal(paletteEntries(offered, [], [], "de")[0]?.kind, "command");
  });

  it("finds what each word names, in either language or another word, and asks the chat last", () => {
    const entries = paletteEntries(offered, [plate], [], "de");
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
    assert.equal(found[0]?.label, "Box mit Fingerzinken");
    assert.deepEqual(found.at(-1), {
      kind: "ask",
      label: "Im Chat fragen: „box“",
      prompt: "box",
    });
    // The words the user may think of, German or English.
    const first = (typed: string) =>
      searchPalette(entries, typed, "de")[0]?.label;
    assert.equal(first("QR"), "QR-Code");
    assert.equal(first("Barcode"), "Barcode");
    assert.equal(first("Kontur"), "Kontur außen");
    assert.equal(first("outside contour"), "Kontur außen");
    assert.equal(first("atkinson"), "Gravieren als Atkinson");
    assert.ok(
      searchPalette(entries, "ruckgangig", "de").some(
        (entry) => entry.label === "Rückgängig",
      ),
    );
    // A recipe by its name, one that starts with the word first.
    const recipes = searchPalette(
      [
        { kind: "recipe", label: "Layers of glass", id: "a" },
        { kind: "recipe", label: "Multilayers", id: "b" },
        { kind: "recipe", label: "Plate", id: "c" },
      ],
      "layers",
    ).map((entry) => entry.label);
    assert.deepEqual(recipes, [
      "Layers of glass",
      "Multilayers",
      "Ask the chat: “layers”",
    ]);
    // What was used last comes first among those that fit as well.
    const used = paletteEntries(offered, [], ["zoom-actual"], "de");
    assert.equal(searchPalette(used, "zoom", "de")[0]?.label, "Originalgröße");
    assert.deepEqual(searchPalette(entries, "zzzz", "de").length, 1);
    assert.equal(folded("Größe"), "grosse");
  });

  it("shows its entries with their tasks and shortcuts", () => {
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
          id: "undo",
          task: "edit",
          accelerator: "CmdOrCtrl+Z",
          recent: true,
        },
        { kind: "recipe", label: "Plate", id: "r1" },
        { kind: "command", label: "Grid", id: "grid", task: "view" },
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
      /class="entry command recent" aria-selected="true"><span class="label">Undo<\/span><span class="kind">Edit<\/span><kbd>Ctrl\+Z<\/kbd>/,
    );
    assert.match(html, /<span class="kind">Recipe<\/span><\/div>/);
    assert.match(html, /<span class="kind">View<\/span><\/div>$/);
    assert.match(
      paletteHtml(
        [
          {
            kind: "command",
            label: "X",
            id: "undo",
            task: "edit",
            accelerator: "CmdOrCtrl+Z",
          },
        ],
        0,
        "de",
        true,
      ),
      /<span class="kind">Bearbeiten<\/span><kbd>⌘Z<\/kbd>/,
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
      "vector",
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
    const [vector] = quickActions(withPhoto(), ["photo"], "de");
    assert.deepEqual(vector, {
      id: "vector",
      label: "In Vektor umwandeln",
      prompt: "Mach aus diesem Bild einen Vektor.",
      withSelection: true,
    });
    assert.equal(quickActions(withPhoto(), [], "de")[0]?.withSelection, false);
    assert.match(
      quickActionsHtml(quickActions(withPhoto(), ["photo"])),
      /^<button type="button" class="quick" data-quick="vector" title="Turn this picture into vectors\."/,
    );
  });

  it("offer for a picture that waits to be sent what Promptline makes of it here", () => {
    const ids = (types: string[]) =>
      sentActions(types.map((type) => ({ type }))).map(({ id }) => id);
    assert.deepEqual(ids(["image/png"]), ["vector", "vectorCut", "background"]);
    assert.deepEqual(ids(["image/webp"]).length, 3);
    // None for several, another file, or none at all.
    for (const types of [
      ["image/png", "image/png"],
      ["image/gif"],
      ["application/pdf"],
      [],
    ]) {
      assert.deepEqual(ids(types), []);
    }
    assert.equal(
      sentActions([{ type: "image/jpeg" }], "de")[1]?.label,
      "Vektor zum Schneiden",
    );
  });

  it("ask for what runs here in words that need no agent", () => {
    // A quick action whose tool is free of the agent stays free of it.
    for (const locale of ["de", "en"] as const) {
      const photo = { id: "photo", name: "Photo", kind: "image" } as const;
      for (const { id, prompt } of [
        ...quickActions(withPhoto(), ["photo"], locale),
        ...sentActions([{ type: "image/png" }], locale),
      ]) {
        const local = localRequestOf(prompt, withPhoto(), [photo]);
        assert.equal(
          local?.tool,
          id.startsWith("vector")
            ? "vectorize_picture"
            : id === "background"
              ? "remove_background"
              : undefined,
          prompt,
        );
        assert.equal(local?.input.work, id === "vectorCut" ? "cut" : undefined);
      }
    }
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
      /^<h2>Was möchtest du machen\?<\/h2><button type="button" class="start-chat" data-start="chat"><span>Beschreib es im Chat[^<]*<\/span><b class="start-go" aria-hidden="true"><svg/,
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
    // What lies in the laser is asked where one works.
    assert.match(plain, /<label class="start-material" hidden><span>What lies/);
    assert.match(
      startPageHtml([], [], "de", '<select name="start-material"></select>'),
      /<label class="start-material"><span>Was liegt im Laser\?<\/span><select name="start-material">/,
    );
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
    // All of them, as two computers may have more together than one of them keeps.
    assert.equal(recipesFrom(many).length, MAX_RECIPES + 5);
  });

  it("never let one go for a new one where there are as many as may be", () => {
    const full = Array.from({ length: MAX_RECIPES + 5 }, (_, at) => ({
      ...plate,
      id: `r${at}`,
      name: `Plate ${at}`,
    }));
    const more: Recipe = { id: "new", name: "Box", prompts: ["Make a box"] };
    assert.deepEqual(withRecipe(full, more), full);
    assert.equal(hasRecipe(withRecipe(full, more), "Box"), false);
    // One of a name that is there takes its place.
    const again = withRecipe(full, { ...more, name: "PLATE 3" });
    assert.equal(again.length, full.length);
    assert.equal(again[0]?.id, "new");
    assert.equal(hasRecipe(again, "plate 3"), true);
    assert.equal(withRecipe(full.slice(0, 99), more).length, 100);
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
    const file = path.join(tempFolder("promptline-recipes-"), "recipes.json");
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
