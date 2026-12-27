import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { chatEventHtml } from "../src/renderer/page.ts";
import { textOf } from "../src/shared/i18n.ts";
import { pictureWhy, stopsPictures } from "../src/shared/picture-why.ts";

const en = textOf("en");
const de = textOf("de");

/** What the jobs of pictures say, as the agent reads it, and what the user reads of it in German. */
const SAID: Readonly<Record<string, RegExp>> = {
  "No key of the OpenAI API is saved: the user adds one in the settings, under Pictures.":
    /^Für OpenAI ist noch kein Schlüssel gespeichert/,
  "No key of the Gemini API of Google is saved: the user adds one in the settings, under Pictures.":
    /^Für Google ist noch kein Schlüssel gespeichert/,
  "No key of OpenRouter is saved: the user signs in to OpenRouter in the settings, under Pictures.":
    /^Du bist nicht bei OpenRouter angemeldet/,
  "The OpenAI API made no picture: it doesn't take the key. The user checks the key in the settings, under Pictures.":
    /^OpenAI nimmt den Schlüssel nicht an/,
  "The Gemini API made no picture: it doesn't take the key, or its project has no billing (denied). The user checks the key in the settings, under Pictures.":
    /^Google nimmt den Schlüssel nicht an/,
  "OpenRouter made no picture: the key has spent what its limit allows (403). The user raises the limit of the key at OpenRouter, or signs in again.":
    /^Der Schlüssel hat sein Limit bei OpenRouter erreicht/,
  "OpenRouter made no picture: the credit is used up (402).":
    /^Das Guthaben bei OpenRouter ist aufgebraucht/,
  "The OpenAI API made no picture: its limit of requests is reached for now (429). Wait a little and try again.":
    /^OpenAI nimmt gerade keine Anfragen mehr an/,
  "The Gemini API made no picture: the limit of the key's project at Google is reached for now (429).":
    /^Google nimmt gerade keine Anfragen mehr an/,
  "The OpenAI API refused the picture by its rules (moderation).":
    /^OpenAI hat das Bild nach seinen Regeln abgelehnt/,
  "The Gemini API couldn't be reached: fetch failed":
    /^Google ist nicht erreichbar/,
  "The Gemini API sent no picture.": /^Google hat kein Bild geschickt/,
  "The answer of the OpenAI API broke off: terminated":
    /^Die Antwort von OpenAI ist abgebrochen/,
  "The model at OpenRouter made no picture (bad gateway); OpenRouter charges nothing for it. Try again, or choose another picture model.":
    /^Das Modell bei OpenRouter hat kein Bild gemacht/,
  "Codex isn't installed here: the app of Codex from OpenAI, signed in with ChatGPT, makes the pictures.":
    /^Die Codex-App ist nicht installiert/,
  "The picture came, but couldn't be saved: ENOSPC: no space left on device":
    /^Das Bild kam, ließ sich aber nicht speichern: ENOSPC: no space left on device$/,
};

describe("why no picture came, as the user reads it", () => {
  it("says what each reason comes down to, in the language of the window, never of the user as of a third", () => {
    for (const [said, german] of Object.entries(SAID)) {
      assert.match(pictureWhy(said, de), german, said);
      assert.doesNotMatch(pictureWhy(said, en), /\bthe user\b/i, said);
    }
    // One that it doesn't know stays as it was said.
    assert.equal(pictureWhy("Something new.", de), "Something new.");
  });

  it("knows what the next picture would fail for too", () => {
    const limit =
      "You've hit your usage limit. Upgrade to Pro or try again in 3 hours.";
    assert.match(
      pictureWhy(limit, de),
      /^Dein ChatGPT-Kontingent ist aufgebraucht/,
    );
    for (const said of [
      limit,
      "OpenRouter made no picture: the credit is used up (402).",
      "The Gemini API couldn't be reached: fetch failed",
      "Codex isn't installed here: the app makes the pictures.",
    ]) {
      assert.equal(stopsPictures(said), true, said);
    }
    for (const said of [
      "The Gemini API sent no picture.",
      "The OpenAI API refused the picture by its rules (moderation).",
      "Something new.",
    ]) {
      assert.equal(stopsPictures(said), false, said);
    }
  });

  it("knows the words that the jobs of pictures really say", () => {
    const sources = [
      "pictures",
      "picture-request",
      "openai-pictures",
      "google-pictures",
      "openrouter",
    ]
      .map((name) =>
        readFileSync(
          new URL(`../src/main/${name}.ts`, import.meta.url),
          "utf8",
        ),
      )
      .join("\n");
    for (const said of Object.keys(SAID)) {
      const words = said
        .replace(/ ?[(].*$/s, "")
        .replace(/: (?:fetch|term|ENO).*$/s, "");
      assert.ok(sources.includes(words.replace(/\.$/, "")), words);
    }
  });

  it("shows it in the chat, with the rules of the model where they refused", () => {
    const failed = (why: string) =>
      chatEventHtml({ type: "picture-job", id: "1", state: "failed", why }, de);
    assert.match(
      failed("The OpenAI API refused the picture by its rules (x).") ?? "",
      /Keine Bilder: OpenAI hat das Bild nach seinen Regeln abgelehnt\. Das Bildmodell hat das/,
    );
    assert.match(
      failed("The Gemini API couldn't be reached: fetch failed") ?? "",
      /Keine Bilder: Google ist nicht erreichbar: Prüfe die Internetverbindung\.</,
    );
  });
});
