import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  autoModel,
  FAST_MODEL,
  offeredReplies,
  quickReply,
  SHORT_MESSAGE,
  STRONG_MODEL,
} from "../src/main/agents/auto-model.ts";
import type { ChatLog } from "../src/shared/chat-log.ts";

const followUp = (prompt: string, files = 0) =>
  autoModel({ prompt, followUp: true, files });

describe("the model that Automatic takes for a message", () => {
  it("takes the fast model for a short change in a chat that goes on", () => {
    assert.equal(followUp("Mach es 10 mm breiter."), FAST_MODEL);
    assert.equal(followUp("Round its corners by 3 mm"), FAST_MODEL);
    assert.equal(followUp(`  ${"a".repeat(SHORT_MESSAGE)}  `), FAST_MODEL);
  });

  it("takes the strongest model for the first message of a chat", () => {
    assert.equal(
      autoModel({ prompt: "Mach es breiter.", followUp: false, files: 0 }),
      STRONG_MODEL,
    );
  });

  it("takes the strongest model for files, links and long messages", () => {
    assert.equal(followUp("Like this", 1), STRONG_MODEL);
    assert.equal(followUp("a".repeat(SHORT_MESSAGE + 1)), STRONG_MODEL);
  });

  it("takes the strongest model for a message that starts something new, in English and German", () => {
    for (const prompt of [
      "Draw a star",
      "Create a lid",
      "Erstelle zusätzlich eine Box mit Fingerzinken",
      "Zeichne ein Schild",
      "Entwirf ein Logo",
      "Generiere Bilder",
      "Bau einen Halter",
      "Ein neues Teil daneben",
      "Mach ein Foto daraus",
      "Eine Serie von fünf Schildern",
      "Make a new one",
      // The same words as a question or a noun, as one asks in German.
      "Kannst du mir ein Regal bauen?",
      "Kannst du eine Lampe entwerfen?",
      "Mach mir eine Zeichnung von einem Fuchs",
      "Fang mit neuem Material an",
    ]) {
      assert.equal(followUp(prompt), STRONG_MODEL, prompt);
    }
    // A word that holds one of them inside it is none of them.
    assert.equal(followUp("Renew the spacing"), FAST_MODEL);
    assert.equal(followUp("Rename the layer"), FAST_MODEL);
    assert.equal(followUp("Mach den Aufbau niedriger"), FAST_MODEL);
  });

  it("sends a click on an answer that the agent offered to the fast model, where it is small", () => {
    const log = (...entries: unknown[]) =>
      ({ session: "s-1", entries }) as ChatLog;
    const offered = offeredReplies(
      log(
        { type: "user", prompt: "Zeichne ein Schild", chips: [] },
        {
          type: "text",
          text: "Fertig.",
          replies: ["Öffne es in xTool Studio", "Erstelle eine neue Version"],
        },
        { type: "done", ok: true, text: "" },
      ),
    );
    assert.deepEqual(offered, [
      "Öffne es in xTool Studio",
      "Erstelle eine neue Version",
    ]);
    const message = (prompt: string) => ({ prompt, followUp: true, files: 0 });
    assert.ok(quickReply(message(" Öffne es in xTool Studio "), offered));
    // What starts something new stays with the strong model, as does what isn't offered.
    assert.ok(!quickReply(message("Erstelle eine neue Version"), offered));
    assert.ok(!quickReply(message("Öffne es"), offered));
    // Answers to a message before the user's last one are offered no more.
    assert.deepEqual(
      offeredReplies(
        log(
          { type: "text", text: "Fertig.", replies: ["Ja"] },
          { type: "user", prompt: "Ja", chips: [] },
        ),
      ),
      [],
    );
    assert.deepEqual(
      offeredReplies(log({ type: "text", text: "Fertig." })),
      [],
    );
    assert.deepEqual(offeredReplies(log()), []);
  });

  it("names models that Claude Code takes", () => {
    assert.deepEqual([STRONG_MODEL, FAST_MODEL], ["opus", "haiku"]);
  });
});
