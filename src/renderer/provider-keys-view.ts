/**
 * The keys of other providers of pictures in the settings: for each, a field that
 * saves a key into the keychain of the system, or, once one is saved, that it is and
 * a button that removes it, and a button that opens the page of the provider where a
 * key is made. OpenRouter takes a sign-in with a click in place of a key, and shows
 * what is left of its credit with a button that adds credit. The page never shows a
 * key that is saved. Below the keys, the budget of their pictures for a month and what
 * this month cost so far. Plain functions, so that the tests run them without a page.
 */
import { ExternalLink, KeyRound, LogIn, Trash2, Wallet } from "lucide";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import {
  type CreditLook,
  KEY_PROVIDERS,
  type KeyProvider,
  type KeySaved,
  type KeysListed,
  type PictureSpendLook,
  type SignedIn,
} from "../shared/keys.ts";
import { formatDollars, PRICED } from "../shared/picture-models.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** Why the last key wasn't saved, or the sign-in gave none, and whose it was. */
export interface KeyRefusal {
  readonly provider: KeyProvider;
  readonly saved: Exclude<KeySaved | SignedIn, "saved">;
}

/** How the section stands besides the keys that are saved. */
export interface KeysLook {
  /** Why the last key wasn't saved, under its own row. */
  readonly refused?: KeyRefusal | null;
  /** How the month of the pictures stands, where it is known. */
  readonly spend?: PictureSpendLook | null;
  /** Whether the settings refused the budget that the user gave. */
  readonly budgetRefused?: boolean;
  /** The credit of the key of OpenRouter, where one is saved and OpenRouter told it. */
  readonly credit?: CreditLook | null;
  /** Whether the sign-in at OpenRouter waits for the browser. */
  readonly signingIn?: boolean;
}

/** The text of each reason why a key wasn't saved. */
const REFUSALS = {
  empty: "keys.empty",
  "no-keychain": "keys.noKeychain",
  invalid: "keys.invalid",
  cancelled: "keys.cancelled",
  timeout: "keys.timeout",
  failed: "keys.failed",
} as const;

/**
 * The section of the keys, as HTML in the language: with why the last key wasn't
 * saved under its own row, the sign-in and the credit of OpenRouter, and, where the
 * month is known, the budget of the pictures and what they cost so far. A budget that
 * the settings refused says what it takes.
 */
export function providerKeysHtml(
  listed: KeysListed,
  locale: Locale = "en",
  look: KeysLook = {},
): string {
  const text = textOf(locale);
  const rows = KEY_PROVIDERS.map((provider) => {
    const label = text(`keys.${provider}`);
    const own = look.refused?.provider === provider ? look.refused.saved : null;
    const control = listed[provider]
      ? `<span class="key-saved">${iconSvg(KeyRound)}<span>${escapeHtml(text("keys.saved"))}</span></span>` +
        `<button type="button" data-remove-key="${provider}" title="${escapeHtml(text("keys.removeNamed", { name: label }))}">${iconSvg(Trash2)}<span>${escapeHtml(text("keys.remove"))}</span></button>`
      : `<span class="key-field"><input type="password" id="key-${provider}" name="key" autocomplete="off" spellcheck="false" aria-describedby="key-${provider}-refusal"${listed.available ? "" : " disabled"}${own ? ' aria-invalid="true"' : ""}>` +
        `<button type="submit"${listed.available ? "" : " disabled"}>${escapeHtml(text("keys.save"))}</button></span>`;
    const page = `<button type="button" class="key-page" data-key-page="${provider}" title="${escapeHtml(text("keys.getNamed", { name: label }))}">${iconSvg(ExternalLink)}<span>${escapeHtml(text("keys.get"))}</span></button>`;
    const extra =
      provider === "openrouter" ? openRouterHtml(listed, locale, look) : "";
    const why = listed.available
      ? own && REFUSALS[own]
      : REFUSALS["no-keychain"];
    return (
      `<form class="setting key-form" data-provider="${provider}">` +
      `<label for="key-${provider}">${escapeHtml(label)}</label>${control}${extra}${page}` +
      (why
        ? `<p class="refusal" id="key-${provider}-refusal"${own ? ' role="alert"' : ""}>${escapeHtml(text(why))}</p>`
        : `<p class="refusal" id="key-${provider}-refusal" hidden></p>`) +
      "</form>"
    );
  }).join("");
  return (
    `<h3>${escapeHtml(text("keys.title"))}</h3>` +
    `<p class="hint keys-hint">${escapeHtml(text("keys.hint"))}</p>${rows}` +
    (look.spend
      ? budgetHtml(look.spend, locale, look.budgetRefused ?? false)
      : "")
  );
}

/**
 * What the row of OpenRouter adds: without a key, the sign-in with a click, which
 * waits while the browser does; with one, what is left of its credit, where OpenRouter
 * told it, and the button that adds credit.
 */
function openRouterHtml(
  listed: KeysListed,
  locale: Locale,
  look: KeysLook,
): string {
  const text = textOf(locale);
  if (!listed.openrouter) {
    const waiting = look.signingIn === true;
    return (
      `<button type="button" class="key-sign-in" data-sign-in="openrouter"${listed.available && !waiting ? "" : " disabled"}${waiting ? ' aria-busy="true"' : ""}>${iconSvg(LogIn)}<span>${escapeHtml(text(waiting ? "keys.signingIn" : "keys.signIn"))}</span></button>` +
      `<p class="hint sign-in-hint">${escapeHtml(text("keys.signInHint"))}</p>`
    );
  }
  const credit = look.credit;
  const said = credit
    ? "left" in credit
      ? text("keys.creditLeft", { left: formatDollars(text, credit.left) })
      : text("keys.creditSpent", { spent: formatDollars(text, credit.spent) })
    : "";
  return (
    (said ? `<p class="credit">${escapeHtml(said)}</p>` : "") +
    `<button type="button" class="key-page" data-credit-page="openrouter" title="${escapeHtml(text("keys.addCreditNamed"))}">${iconSvg(Wallet)}<span>${escapeHtml(text("keys.addCredit"))}</span></button>`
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
    `<span class="with-unit"><input name="pictureBudget" id="setting-pictureBudget" aria-describedby="setting-pictureBudget-hint setting-pictureBudget-refusal" inputmode="decimal" placeholder="–" autocomplete="off" value="${escapeHtml(value)}"${refused ? ' aria-invalid="true"' : ""}><span class="unit">$</span></span>` +
    `<p class="hint" id="setting-pictureBudget-hint">${escapeHtml(text("keys.budgetHint", { date: PRICED }))}</p>` +
    `<p class="spent">${escapeHtml(month)}</p>` +
    (refused
      ? `<p class="refusal" id="setting-pictureBudget-refusal" role="alert">${escapeHtml(text("takes.pictureBudget"))}</p>`
      : '<p class="refusal" id="setting-pictureBudget-refusal" hidden></p>') +
    "</form>"
  );
}
