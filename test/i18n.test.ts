import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileMenu, menuBar } from "../src/main/app/menu-items.ts";
import { electronDialogs } from "../src/main/dialogs.ts";
import { Project } from "../src/main/project.ts";
import { showFailure } from "../src/renderer/failure.ts";
import {
  colorPickerHtml,
  fieldEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { localize } from "../src/renderer/localize.ts";
import { contextMenu } from "../src/renderer/menu.ts";
import { chatEventHtml, layerRows } from "../src/renderer/page.ts";
import { refusalText, settingsHtml } from "../src/renderer/settings-form.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import {
  formatNumber,
  LANGUAGE_NAMES,
  LANGUAGES,
  MESSAGES,
  resolveLocale,
  textOf,
  timeText,
} from "../src/shared/i18n.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";

const de = textOf("de");
const bounds = () => [0, 0, 10, 10] as const;

describe("the languages", () => {
  it("quotes a command whose name ends in dots before a full stop", () => {
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      for (const [key, message] of Object.entries(messages)) {
        assert.doesNotMatch(message, /…\./, `${locale} ${key}`);
      }
    }
  });

  it("have every text in both, with the same values in braces", () => {
    // Each value once, as one language may say more words by a number than the other.
    const names = (text: string) =>
      [...new Set([...text.matchAll(/\{(\w+)[:}]/g)].map((m) => m[1]))].sort();
    assert.deepEqual(
      Object.keys(MESSAGES.de).sort(),
      Object.keys(MESSAGES.en).sort(),
    );
    for (const [key, english] of Object.entries(MESSAGES.en)) {
      const german = MESSAGES.de[key as keyof typeof MESSAGES.de];
      assert.ok(german.trim(), `${key} has no German text`);
      assert.deepEqual(
        names(german),
        names(english),
        `${key} names other values`,
      );
    }
    assert.deepEqual([...LANGUAGES], ["system", "en", "de"]);
    assert.deepEqual(LANGUAGE_NAMES, { en: "English", de: "Deutsch" });
  });

  it("say one thing and several in their words, never with an ending in brackets", () => {
    const [en, german] = [textOf("en"), textOf("de")];
    for (const [count, english, said] of [
      [1, "1 part · 2 min", "1 Teil · 2 min"],
      [2, "2 parts · 2 min", "2 Teile · 2 min"],
      [0, "0 parts · 2 min", "0 Teile · 2 min"],
    ] as const) {
      const values = { count, time: "2 min" };
      assert.equal(en("plates.summary", values), english);
      assert.equal(german("plates.summary", values), said);
    }
    // A thousand as German writes it is many.
    assert.equal(
      german("history.more", { count: "1.000" }),
      "1.000 weitere Schritte zeigen",
    );
    assert.equal(
      german("history.more", { count: 1 }),
      "1 weiteren Schritt zeigen",
    );
    // A number that comes as a text, two in one text, and one that isn't given.
    assert.equal(
      en("check.open-cut", { count: "1" }),
      "1 open path to cut: what it goes round stays in the sheet. Close it, or score it where it is only a line.",
    );
    assert.equal(
      german("check.open-cut", { count: 3 }),
      "3 offene Pfade zum Schneiden: Was sie umfahren, bleibt im Blatt. Schließ sie oder ritz sie, wenn sie nur Linien sind.",
    );
    assert.equal(
      german("laser.o1TraceDone", {
        lines: 1,
        arcs: 2,
        curves: 0,
        rms: "0,1",
        max: "0,3",
      }),
      "Rohling erfasst: 1 Linie, 2 Bögen und 0 Kurven; seine Kante liegt im Mittel 0,1 mm von der Kontur, höchstens 0,3 mm.",
    );
    assert.equal(
      en("laser.o1PartsDone", { printed: 1, plate: 2 }),
      "Prints lie on 1 of {parts} {parts:part|parts}, on plate 2.",
    );
    // An ending in brackets, as of part(s), and both forms beside each other.
    const brackets = /\p{L}\((?:s|es|e|en|er|n|r)\)|Bogen\/Bögen/u;
    for (const [locale, messages] of Object.entries(MESSAGES)) {
      for (const [key, message] of Object.entries(messages)) {
        assert.doesNotMatch(message, brackets, `${locale} ${key}`);
        // Every brace opens a value alone, or its two forms.
        assert.doesNotMatch(
          message.replace(/\{\w+(?::[^{}|]+\|[^{}|]+)?\}/g, ""),
          /[{}|]/,
          `${locale} ${key}`,
        );
      }
    }
  });

  it("keep to their own words, so that no two texts are swapped", () => {
    // Words that only one of the languages has, the values in braces left out. A die cut
    // is no article.
    const german =
      /[äöüß„]|gravur|\b(?:und|der|das|mit|ist|nicht|auf|ein|eine[mnrs]?|den|dem|des|von|zum|zur|oder|wird|sind|abstand|breite|ebene|druck|farbe)\b/i;
    const english =
      /\b(?:the|and|with|of|this|your?|from|are|which|its|not|where|into|has|have|makes?|takes?|shows?|distance|width|height|layer|print|cut|size|open|close|select)\b/i;
    const keys = Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[];
    const words = (text: string) => text.replace(/\{\w+[:}]/g, "");
    assert.deepEqual(
      keys.filter((key) => german.test(words(MESSAGES.en[key]))),
      [],
    );
    assert.deepEqual(
      keys.filter((key) => english.test(words(MESSAGES.de[key]))),
      [],
    );
    // A text that stands nowhere else in its language, but in the other for other words,
    // as "Distance" would for "Abstand". "Module" is a word of both.
    const count = (locale: "en" | "de") => {
      const times = new Map<string, number>();
      for (const key of keys) {
        const text = MESSAGES[locale][key].toLowerCase();
        times.set(text, (times.get(text) ?? 0) + 1);
      }
      return times;
    };
    const [inEnglish, inGerman] = [count("en"), count("de")];
    assert.deepEqual(
      keys.filter((key) => {
        const [en, de] = [MESSAGES.en[key], MESSAGES.de[key]].map((text) =>
          text.toLowerCase(),
        ) as [string, string];
        return (
          en !== de &&
          ((inEnglish.has(de) && inGerman.get(de) === 1) ||
            (inGerman.has(en) && inEnglish.get(en) === 1))
        );
      }),
      ["code.modules", "field.module"],
    );
  });

  it("call a thing by one word in German, and the user du", () => {
    for (const [key, english] of Object.entries(MESSAGES.en)) {
      const german = MESSAGES.de[key as keyof typeof MESSAGES.de];
      const [artboard, canvas] = [
        /artboard/i.test(english),
        /canvas/i.test(english),
      ];
      // The artboard is the Arbeitsfläche, the canvas around it the Zeichenfläche.
      assert.ok(
        (canvas || !german.includes("Zeichenfläche")) &&
          (artboard || !german.includes("Arbeitsfläche")),
        `${key} takes the artboard for the canvas: ${german}`,
      );
      // The X1, the O1 and the C1 are each "der".
      assert.doesNotMatch(
        german,
        /\b(?:[Dd]ie|[Dd]as|[Mm]it der|[Vv]on der|[Zz]ur) (?:xTool )?[XOC]1\b(?!-)/,
        key,
      );
      assert.doesNotMatch(german, /[^\s„(]…/, `${key} has no space before …`);
      // The kerf is the Fuge or Schnittfuge, a finger der Zinken, and a hole that the
      // laser cuts no Bohrung. The words to search by have more.
      if (!key.startsWith("words.")) {
        assert.doesNotMatch(german, /Schnittbreite|[Kk]eine Zinke\b/, key);
      }
      assert.ok(
        !(/\bholes?\b/i.test(english) && german.includes("Bohrung")),
        `${key} drills a hole: ${german}`,
      );
      assert.doesNotMatch(
        german,
        /[a-zäöüß,] (?:Sie|Ihnen|Ihre?[mnrs]?)\b/,
        `${key} says Sie`,
      );
    }
  });

  it("follow the settings, or the system: German for every German locale, else English", () => {
    assert.equal(resolveLocale("de", "en-US"), "de");
    assert.equal(resolveLocale("en", "de-DE"), "en");
    assert.equal(resolveLocale("system", "de-AT"), "de");
    assert.equal(resolveLocale("system", "DE"), "de");
    assert.equal(resolveLocale("system", "fr-FR"), "en");
  });

  it("put values into texts, keep a brace they aren't given, and write numbers as the language does", () => {
    assert.equal(de("window.edited", { name: "Box" }), "Box — Bearbeitet");
    assert.equal(textOf("en")("window.edited"), "{name} — Edited");
    assert.equal(formatNumber("de", 12.5), "12,5");
    assert.equal(formatNumber("de", "0.1 mm"), "0,1 mm");
    assert.equal(formatNumber("en", 12.5), "12.5");
  });
});

describe("the page in German", () => {
  it("names its elements, their tooltips, their shortcuts and their hints", () => {
    const made = (dataset: Record<string, string>) => {
      const attributes: Record<string, string> = {};
      return {
        dataset,
        textContent: "",
        attributes,
        setAttribute: (name: string, value: string) => {
          attributes[name] = value;
        },
      };
    };
    const tab = made({ i18n: "panels.layers" });
    const tool = made({
      i18nTitle: "tools.rectangle",
      key: "R",
      i18nLabel: "tools.rectangle",
    });
    const zoom = made({ i18nTitle: "window.zoomIn" });
    const field = made({ i18nPlaceholder: "chat.placeholder" });
    const all = [tab, tool, zoom, field];
    const root = {
      querySelectorAll: (selector: string) => {
        const attribute = selector.slice(1, -1);
        const key = attribute
          .replace(/^data-/, "")
          .replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
        return all.filter((element) => key in element.dataset);
      },
    };
    localize(root, de);
    assert.equal(tab.textContent, "Ebenen");
    assert.equal(tool.attributes.title, "Rechteck (R)");
    assert.equal(tool.attributes["aria-label"], "Rechteck");
    assert.equal(zoom.attributes.title, "Vergrößern");
    assert.equal(field.attributes.placeholder, "Zeichne eine Box 10 × 8 cm …");
  });

  it("shows the chat, the layers and a failure in German", () => {
    assert.match(
      chatEventHtml(
        { type: "tool", id: "t", name: "add_shape", input: {} },
        de,
      ) ?? "",
      /aria-label="Läuft"><\/span>Form hinzufügen/,
    );
    assert.match(
      chatEventHtml({ type: "tool", id: "t", name: "Bash", input: {} }, de) ??
        "",
      /Bash<\/li>/,
    );
    assert.match(
      chatEventHtml({ type: "done", ok: false, text: "" }, de) ?? "",
      /Der Agent hat aufgehört/,
    );
    assert.match(
      layerRows(createDocument(), de),
      /<option value="none" selected>—</,
    );
    const rows = layerRows(welcomeDocument(), de);
    assert.match(rows, /Gravieren/);
    assert.match(rows, /Schneiden/);
    assert.match(rows, /aria-label="3 Objekte"/);
    const appended: { textContent: string }[] = [];
    showFailure(
      {
        body: { dataset: {}, append: (notice: never) => appended.push(notice) },
        createElement: () => ({
          setAttribute() {},
          className: "",
          textContent: "",
        }),
      } as never,
      new Error("Kein WebGL"),
      "de",
    );
    assert.equal(
      appended[0]?.textContent,
      "Promptline konnte seine Zeichenfläche nicht starten: Kein WebGL",
    );
  });

  it("inspects with German names and decimal commas, and refuses in German", () => {
    const welcome = welcomeDocument();
    const inspection = inspect(welcome, ["circle"], bounds, "de");
    assert.equal(inspection?.detail, "Ellipse");
    const labels = inspection?.fields.map((field) => field.label);
    assert.deepEqual(labels, [
      "X",
      "Y",
      "B",
      "H",
      "Winkel",
      "Füllung",
      "Kontur",
      "Konturstärke",
      "Haltestege",
    ]);
    assert.equal(inspection?.fields.at(-2)?.value, "0,5");
    assert.equal(
      inspect(welcome, ["frame", "circle"], bounds, "de")?.title,
      "2 Objekte",
    );
    const html = inspectorHtml(inspection ?? null, "de");
    assert.match(html, /aria-label="Füllung wählen"/);
    assert.match(html, /placeholder="Keine"/);
    assert.match(inspectorHtml(null, "de"), /Wähle ein Objekt aus/);
    const picker = colorPickerHtml("stroke", "", "de");
    assert.match(picker, /aria-label="Kontur"/);
    assert.match(picker, /aria-label="Keine"/);
    assert.match(picker, /Weitere Farben …/);
    assert.equal(
      fieldEdit(welcome, ["frame"], "x", "links", bounds, "de"),
      "Eine Länge ist eine Zahl in mm, etwa 12,5, eine Rechnung, etwa 90/2, oder eine Zahl in cm oder Zoll, etwa 9 cm.",
    );
    for (const [key, typed, message] of [
      ["fill", "rot", "Eine Farbe ist #rrggbb oder #rgb, oder leer für keine."],
      ["strokeWidth", "-1", "Eine Kontur ist 0 mm breit oder mehr."],
      ["cornerRadius", "-1", "Ecken sind 0 mm rund oder mehr."],
      ["width", "0", "Eine Größe ist mehr als 0 mm."],
    ] as const) {
      assert.equal(
        fieldEdit(welcome, ["frame"], key, typed, bounds, "de"),
        message,
      );
    }
  });

  it("offers the context menu and the settings in German", () => {
    const menu = contextMenu(
      { selected: 1, canPaste: true, gridShown: true, snapping: true },
      "de",
    );
    const labels = menu.map((item) => ("separator" in item ? "—" : item.label));
    assert.deepEqual(labels.slice(0, 6), [
      "Ausschneiden",
      "Kopieren",
      "Einfügen",
      "An Originalposition einfügen",
      "Duplizieren",
      "Löschen",
    ]);
    assert.ok(labels.includes("In den Vordergrund"));
    const html = settingsHtml(
      { ...DEFAULT_SETTINGS, nudge: 0.5, language: "de" },
      "de",
    );
    assert.match(html, /<h3>Allgemein<\/h3>/);
    assert.match(html, /<label for="setting-language">Sprache<\/label>/);
    assert.match(html, /<option value="de" selected>Deutsch<\/option>/);
    assert.match(html, /<option value="0.1">0,1 mm<\/option>/);
    assert.match(html, /<option value="auto" selected>Nach dem Zoom<\/option>/);
    assert.match(
      html,
      /name="nudge" id="setting-nudge" aria-describedby="setting-nudge-refusal" inputmode="decimal" value="0,5"/,
    );
    assert.equal(
      refusalText("mcpPort", "de"),
      "Erlaubt ist ein Port von 1024 bis 65535, außer den wenigen, die kein Programm öffnet, etwa 6000.",
    );
    assert.equal(
      refusalText("mcpPort"),
      "Takes a port from 1024 to 65535, but none of the few that no client opens, such as 6000.",
    );
  });
});

describe("the main process in German", () => {
  it("names the menus, the project and its dialogs in German", async () => {
    const labels = fileMenu(() => {}, de).map((item) => item.label);
    assert.deepEqual(labels, [
      "Neu",
      "Öffnen …",
      "Beispielprojekt öffnen",
      "Zuletzt geöffnet",
      undefined,
      "Speichern",
      "Speichern unter …",
      undefined,
      "Importieren …",
      "Exportieren …",
      "In xTool Studio öffnen",
      "xTool-Dateien speichern …",
      undefined,
      "Neuer Tab",
      "Tab schließen",
      "Geschlossenen Tab wieder öffnen",
    ]);
    // Where the window can open the sheet of the devices, the menu File offers it.
    assert.ok(
      fileMenu(
        () => {},
        de,
        undefined,
        () => {},
      ).some((item) => item.label === "xTool-Geräte …"),
    );
    const bar = menuBar(
      () => {},
      () => {},
      de,
    );
    assert.deepEqual(
      bar.map((item) => item.label),
      [undefined, "Ablage", "Bearbeiten", "Darstellung", undefined],
    );
    const project = new Project(
      new History(welcomeDocument()),
      {
        save: async () => null,
        open: async () => null,
        unsaved: async () => "cancel",
        over: async () => "cancel",
        failed: async () => {},
        earlier: async () => false,
        rest: async () => false,
        exportTo: async () => null,
        withoutValues: async () => true,
        warned: async () => {},
        importFrom: async () => null,
        recover: async () => false,
        folder: async () => null,
      },
      "0.1.0",
      () => {},
      de,
    );
    assert.equal(project.title, "Ohne Titel");
    const asked: unknown[][] = [];
    const record = async (...args: unknown[]) => {
      asked.push(args);
      return { response: 1, canceled: true, filePaths: [] };
    };
    const dialogs = electronDialogs(
      {
        showSaveDialog: record,
        showOpenDialog: record,
        showMessageBox: record,
      } as never,
      () => null,
      de,
    );
    assert.equal(await dialogs.unsaved("Box"), "discard");
    assert.deepEqual(asked[0]?.[0], {
      type: "warning",
      message: "Möchtest du die Änderungen an „Box“ speichern?",
      detail: "Deine Änderungen gehen verloren, wenn du sie nicht speicherst.",
      buttons: ["Speichern", "Nicht speichern", "Abbrechen"],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    await dialogs.save("Box.promptline");
    assert.deepEqual(
      (asked[1]?.[0] as { filters: unknown } | undefined)?.filters,
      [{ name: "Promptline-Projekt", extensions: ["promptline"] }],
    );
  });

  it("writes a day with its time as the language does", () => {
    const time = new Date(2026, 11, 22, 14, 5).getTime();
    assert.equal(timeText(time, "en"), "22 Dec 2026, 14:05");
    assert.equal(timeText(time, "de"), "22.12.2026, 14:05");
  });
});
