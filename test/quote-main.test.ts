import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { ElectronApi } from "../src/main/app/host.ts";
import {
  quoteAsked,
  quoteDocument,
  saveQuotePdf,
  windowQuote,
} from "../src/main/quote.ts";
import { inlineWork } from "../src/main/work/jobs.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import {
  createDocument,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { MAX_ASSEMBLY_MINUTES } from "../src/shared/document/quote.ts";
import { DEFAULT_SETTINGS } from "../src/shared/settings.ts";
import { tempFolder } from "./temp.ts";

const document = applyAll(
  createDocument({ width: 400, height: 300, machine: "x1" }),
  [
    { type: "update-layer", id: "layer-1", patch: { process: "cut" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "a",
        kind: "rect",
        name: "a",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 100,
        height: 50,
        cornerRadius: 0,
      } as DrawObject,
    },
    {
      type: "set-material",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    },
  ],
).document;

const host = (guides: { name: string; time?: string }[] = []) => ({
  document: () => document,
  library: () =>
    MATERIALS.map((material) =>
      material.id === "plywood-3"
        ? { ...material, price: { per: "m2" as const, amount: 50 } }
        : material,
    ),
  settings: () => ({
    ...DEFAULT_SETTINGS,
    machineRate: 30,
    labourRate: 20,
    jobMinutes: 0,
    quoteMargin: 0,
    vatRate: 0,
  }),
  guides: () => guides,
  work: inlineWork,
});

describe("the quote of the window", () => {
  it("takes what the page asks, each value checked", () => {
    assert.deepEqual(
      quoteAsked({ count: 12, assemblyMinutes: 7.5, design: "  Clock  " }),
      { count: 12, assemblyMinutes: 7.5, design: "Clock" },
    );
    assert.deepEqual(quoteAsked(null), {
      count: 1,
      assemblyMinutes: null,
      design: "",
    });
    for (const minutes of [-1, MAX_ASSEMBLY_MINUTES + 1, Number.NaN, "5"]) {
      assert.equal(
        quoteAsked({ assemblyMinutes: minutes }).assemblyMinutes,
        null,
      );
    }
    assert.equal(quoteAsked({ count: Number.POSITIVE_INFINITY }).count, 1);
    assert.equal(quoteAsked({ design: "x".repeat(150) }).design.length, 100);
    assert.equal(quoteAsked({ design: 3 }).design, "");
  });

  it("is reckoned from the open document, the library and the settings, with the newest guide's minutes", async () => {
    const shown = await windowQuote(
      host([
        { name: "Old.pdf", time: "5 min" },
        { name: "Box.pdf", time: "30 min" },
      ]),
      { count: 2, assemblyMinutes: null, design: "" },
    );
    assert.deepEqual(shown.guide, {
      guide: "Box.pdf",
      time: "30 min",
      minutes: 30,
    });
    assert.equal(shown.quote.piece.assemblyMinutes, 30);
    assert.equal(shown.quote.piece.assembly, 1000);
    assert.deepEqual(shown.quote.needs, []);
    assert.equal(shown.quote.count, 2);
    // 110 × 60 mm at 50 €/m²: 0.33 €.
    assert.equal(shown.quote.piece.material, 33);
    // The minutes typed count over the guide's.
    const typed = await windowQuote(
      host([{ name: "Box.pdf", time: "30 min" }]),
      {
        count: 1,
        assemblyMinutes: 0,
        design: "",
      },
    );
    assert.equal(typed.quote.piece.assemblyMinutes, 0);
    const none = await windowQuote(host(), {
      count: 1,
      assemblyMinutes: null,
      design: "",
    });
    assert.equal(none.guide, null);
    assert.equal(none.quote.piece.assemblyMinutes, 0);
  });

  it("makes its page and the name of its file for a day", async () => {
    const { quote } = await windowQuote(host(), {
      count: 1,
      assemblyMinutes: 0,
      design: "",
    });
    const made = quoteDocument(quote, "Clock", "en", new Date(2026, 11, 19));
    assert.equal(made.name, "Quote Clock.pdf");
    assert.match(made.html, /<b>Date<\/b>19 December 2026/);
    assert.match(quoteDocument(quote, "Uhr", "de").html, /<b>Datum<\/b>/);
  });

  it("saves its PDF where the user chooses, printed as a guide is", async () => {
    const folder = tempFolder("promptline-quote-test-");
    const target = path.join(folder, "chosen.pdf");
    const asked: unknown[] = [];
    let answer: { canceled: boolean; filePath?: string } = {
      canceled: false,
      filePath: target,
    };
    class BrowserWindow {
      async loadFile() {}
      webContents = {
        printToPDF: async () => Buffer.from("%PDF-1.7 quote"),
      };
      destroy() {}
    }
    const electron = {
      BrowserWindow,
      dialog: {
        showSaveDialog: async (options: unknown) => {
          asked.push(options);
          return answer;
        },
      },
    } as unknown as Pick<ElectronApi, "BrowserWindow" | "dialog">;
    assert.deepEqual(
      await saveQuotePdf(electron, "<p>Quote</p>", "Quote Clock.pdf", folder),
      { file: target },
    );
    assert.equal(readFileSync(target, "utf8"), "%PDF-1.7 quote");
    assert.deepEqual(asked[0], {
      defaultPath: "Quote Clock.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    // Where it can't be written, as over a file that a viewer has open, it says why.
    answer = { canceled: false, filePath: path.join(folder, "gone", "a.pdf") };
    const refused = await saveQuotePdf(
      electron,
      "<p>Quote</p>",
      "a.pdf",
      folder,
    );
    assert.match(
      refused && "problem" in refused ? refused.problem : "",
      /^The file or its folder isn.t there/,
    );
    answer = { canceled: true };
    assert.equal(
      await saveQuotePdf(electron, "<p>Quote</p>", "Quote.pdf", folder),
      null,
    );
    answer = { canceled: false };
    assert.equal(
      await saveQuotePdf(electron, "<p>Quote</p>", "Quote.pdf", folder),
      null,
    );
  });
});
