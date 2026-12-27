import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productRequestOf } from "../src/main/local-product.ts";
import { localAnswer } from "../src/main/local-turn.ts";
import type { Document } from "../src/shared/document/model.ts";
import type { Locale } from "../src/shared/i18n.ts";
import { crystal, mug, print, sign } from "./goods-fixtures.ts";

const asks = (
  prompt: string,
  document: Document = mug(),
  locale: Locale = "de",
) => productRequestOf(prompt, document, [], locale);

describe("a product picture and a page to approve, asked in the chat", () => {
  it("are made here where the message asks for nothing more", () => {
    for (const prompt of [
      "Produktbild",
      "Mach mir bitte ein Produktbild davon.",
      "Kannst du ein Produktfoto erstellen?",
      "Make a product picture of it",
      "I need product photos, please",
    ]) {
      assert.deepEqual(
        asks(prompt),
        {
          tool: "render_product",
          input: { title: "Tasse" },
          picture: null,
        },
        prompt,
      );
    }
    for (const prompt of [
      "Mach eine Vorschau zur Freigabe",
      "Erstelle eine Freigabe-Vorschau für den Kunden".replace("-", ""),
      "Vorschau zur Freigabe für die Kundin",
      "make a preview to approve",
      "Create an approval sheet for my customer",
    ]) {
      assert.deepEqual(
        asks(prompt),
        {
          tool: "make_approval_sheet",
          input: { language: "de" },
          picture: null,
        },
        prompt,
      );
    }
    assert.deepEqual(asks("product picture", crystal(), "en")?.input, {
      title: "Crystal",
    });
    assert.deepEqual(asks("product picture", sign(), "en")?.input, {
      title: "Product picture",
    });
  });

  it("go to the agent where it asks for more, or means something else", () => {
    for (const prompt of [
      "",
      "Freigabe",
      "Mach ein Produkt",
      "Produktbild auf Schwarz",
      "Mach ein Produktbild und eine Vorschau zur Freigabe",
      "Brauche ich ein Produktbild?",
      "Brauche ich ein Produktbild",
      "Do I need a product picture",
      "Can you approve this page?",
      "Vorschau zur Freigabe für Familie Muster",
      "bitte bitte mal doch jetzt noch nun einmal ein Produktbild",
    ]) {
      assert.equal(asks(prompt), null, prompt);
    }
    assert.equal(
      productRequestOf(
        "Produktbild",
        mug(),
        [{ id: "name", name: "name", kind: "text" }],
        "de",
      ),
      null,
    );
    // The names in a picture the agent reads.
    assert.equal(asks("Vorschau zur Freigabe", print()), null);
    assert.ok(asks("Produktbild", print()));
  });

  it("are answered with what is ready, and what to check on the page", () => {
    const said = (
      tool: "render_product" | "make_approval_sheet",
      result: unknown,
    ) => localAnswer("de", { tool, input: {}, picture: null }, result);
    assert.match(said("render_product", {}), /^Das Produktbild liegt oben/);
    assert.match(
      said("make_approval_sheet", {
        texts: [{ text: "Emma" }, { text: "2026" }],
      }),
      /^Die Vorschau zur Freigabe .*\n\n.*: „Emma“, „2026“\.$/s,
    );
    assert.match(
      said("make_approval_sheet", { texts: [] }),
      /keinen Text zum Prüfen/,
    );
  });
});
