/**
 * The keys of other providers of pictures in the settings: for each, a field that
 * saves a key into the keychain of the system, or, once one is saved, that it is and
 * a button that removes it. The page never shows a key that is saved. Plain
 * functions, so that the tests run them without a page.
 */
import { KeyRound, Trash2 } from "lucide";
import { type Locale, textOf } from "../shared/i18n.ts";
import {
  KEY_PROVIDERS,
  type KeySaved,
  type KeysListed,
} from "../shared/keys.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The section of the keys, as HTML in the language, with why the last key wasn't saved. */
export function providerKeysHtml(
  listed: KeysListed,
  locale: Locale = "en",
  refused: Exclude<KeySaved, "saved"> | null = null,
): string {
  const text = textOf(locale);
  const rows = KEY_PROVIDERS.map((provider) => {
    const label = text(`keys.${provider}`);
    const control = listed[provider]
      ? `<span class="key-saved">${iconSvg(KeyRound)}<span>${escapeHtml(text("keys.saved"))}</span></span>` +
        `<button type="button" data-remove-key="${provider}" title="${escapeHtml(text("keys.removeNamed", { name: label }))}">${iconSvg(Trash2)}<span>${escapeHtml(text("keys.remove"))}</span></button>`
      : `<span class="key-field"><input type="password" id="key-${provider}" name="key" autocomplete="off" spellcheck="false"${listed.available ? "" : " disabled"}${refused ? ' aria-invalid="true"' : ""}>` +
        `<button type="submit"${listed.available ? "" : " disabled"}>${escapeHtml(text("keys.save"))}</button></span>`;
    const why = !listed.available
      ? "keys.noKeychain"
      : refused === "empty"
        ? "keys.empty"
        : refused === "no-keychain"
          ? "keys.noKeychain"
          : null;
    return (
      `<form class="setting key-form" data-provider="${provider}">` +
      `<label for="key-${provider}">${escapeHtml(label)}</label>${control}` +
      (why
        ? `<p class="refusal">${escapeHtml(text(why))}</p>`
        : '<p class="refusal" hidden></p>') +
      "</form>"
    );
  }).join("");
  return (
    `<h3>${escapeHtml(text("keys.title"))}</h3>` +
    `<p class="hint keys-hint">${escapeHtml(text("keys.hint"))}</p>${rows}`
  );
}
