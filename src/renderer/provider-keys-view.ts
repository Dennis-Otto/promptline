/**
 * The keys of other providers of pictures in the settings: for each, a field that
 * saves a key into the keychain of the system, or, once one is saved, that it is and
 * a button that removes it, and a button that opens the page of the provider where a
 * key is made. The page never shows a key that is saved. Below the keys, the budget
 * of their pictures for a month and what this month cost so far. Plain functions, so
 * that the tests run them without a page.
 */
import { ExternalLink, KeyRound, Trash2 } from "lucide";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import {
  KEY_PROVIDERS,
  type KeyProvider,
  type KeySaved,
  type KeysListed,
  type PictureSpendLook,
} from "../shared/keys.ts";
import { formatDollars, PRICED } from "../shared/picture-models.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** Why the last key wasn't saved, and whose it was. */
export interface KeyRefusal {
  readonly provider: KeyProvider;
  readonly saved: Exclude<KeySaved, "saved">;
}

/** The text of each reason why a key wasn't saved. */
const REFUSALS = {
  empty: "keys.empty",
  "no-keychain": "keys.noKeychain",
  invalid: "keys.invalid",
} as const;

/**
 * The section of the keys, as HTML in the language: with why the last key wasn't
 * saved under its own row, and, where the month is known, the budget of the pictures
 * and what they cost so far. A budget that the settings refused says what it takes.
 */
export function providerKeysHtml(
  listed: KeysListed,
  locale: Locale = "en",
  refused: KeyRefusal | null = null,
  spend: PictureSpendLook | null = null,
  budgetRefused = false,
): string {
  const text = textOf(locale);
  const rows = KEY_PROVIDERS.map((provider) => {
    const label = text(`keys.${provider}`);
    const own = refused?.provider === provider ? refused.saved : null;
    const control = listed[provider]
      ? `<span class="key-saved">${iconSvg(KeyRound)}<span>${escapeHtml(text("keys.saved"))}</span></span>` +
        `<button type="button" data-remove-key="${provider}" title="${escapeHtml(text("keys.removeNamed", { name: label }))}">${iconSvg(Trash2)}<span>${escapeHtml(text("keys.remove"))}</span></button>`
      : `<span class="key-field"><input type="password" id="key-${provider}" name="key" autocomplete="off" spellcheck="false"${listed.available ? "" : " disabled"}${own ? ' aria-invalid="true"' : ""}>` +
        `<button type="submit"${listed.available ? "" : " disabled"}>${escapeHtml(text("keys.save"))}</button></span>`;
    const page = `<button type="button" class="key-page" data-key-page="${provider}" title="${escapeHtml(text("keys.getNamed", { name: label }))}">${iconSvg(ExternalLink)}<span>${escapeHtml(text("keys.get"))}</span></button>`;
    const why = listed.available
      ? own && REFUSALS[own]
      : REFUSALS["no-keychain"];
    return (
      `<form class="setting key-form" data-provider="${provider}">` +
      `<label for="key-${provider}">${escapeHtml(label)}</label>${control}${page}` +
      (why
        ? `<p class="refusal">${escapeHtml(text(why))}</p>`
        : '<p class="refusal" hidden></p>') +
      "</form>"
    );
  }).join("");
  return (
    `<h3>${escapeHtml(text("keys.title"))}</h3>` +
    `<p class="hint keys-hint">${escapeHtml(text("keys.hint"))}</p>${rows}` +
    (spend ? budgetHtml(spend, locale, budgetRefused) : "")
  );
}

/** The budget of the pictures of a month, a field in dollars that may stay empty, and what this month cost. */
function budgetHtml(
  spend: PictureSpendLook,
  locale: Locale,
  refused: boolean,
): string {
  const text = textOf(locale);
  const spent = formatDollars(text, spend.spent);
  const value = spend.budget === null ? "" : formatNumber(locale, spend.budget);
  const month =
    spend.budget === null
      ? text("keys.spent", { spent })
      : text("keys.spentBudget", {
          spent,
          budget: formatDollars(text, spend.budget),
        });
  return (
    '<form class="setting budget-form" data-setting="pictureBudget">' +
    `<label for="setting-pictureBudget">${escapeHtml(text("settings.pictureBudget"))}</label>` +
    `<span class="with-unit"><input name="pictureBudget" id="setting-pictureBudget" inputmode="decimal" placeholder="–" autocomplete="off" value="${escapeHtml(value)}"${refused ? ' aria-invalid="true"' : ""}><span class="unit">$</span></span>` +
    `<p class="hint">${escapeHtml(text("keys.budgetHint", { date: PRICED }))}</p>` +
    `<p class="spent">${escapeHtml(month)}</p>` +
    (refused
      ? `<p class="refusal">${escapeHtml(text("takes.pictureBudget"))}</p>`
      : '<p class="refusal" hidden></p>') +
    "</form>"
  );
}
