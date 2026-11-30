/**
 * The texts of the page in its language: each element names its text by a key of the
 * dictionary, `data-i18n` for its content, `data-i18n-title` for its tooltip, with
 * the key of its shortcut in `data-key`, `data-i18n-label` for its name for screen
 * readers, and `data-i18n-placeholder` for the hint of a field.
 */
import type { MessageKey, Text } from "../shared/i18n.ts";

interface Localizable {
  readonly dataset: DOMStringMap;
  textContent: string | null;
  setAttribute(name: string, value: string): void;
}

/** Puts the texts of the language into every element of the root that names one. */
export function localize(
  root: { querySelectorAll(selector: string): Iterable<Localizable> },
  text: Text,
): void {
  for (const element of root.querySelectorAll("[data-i18n]")) {
    element.textContent = text(element.dataset.i18n as MessageKey);
  }
  for (const element of root.querySelectorAll("[data-i18n-title]")) {
    const title = text(element.dataset.i18nTitle as MessageKey);
    const key = element.dataset.key;
    element.setAttribute(
      "title",
      key ? text("tools.withKey", { tool: title, key }) : title,
    );
  }
  for (const element of root.querySelectorAll("[data-i18n-label]")) {
    element.setAttribute(
      "aria-label",
      text(element.dataset.i18nLabel as MessageKey),
    );
  }
  for (const element of root.querySelectorAll("[data-i18n-placeholder]")) {
    element.setAttribute(
      "placeholder",
      text(element.dataset.i18nPlaceholder as MessageKey),
    );
  }
}
