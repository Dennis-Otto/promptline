/**
 * The findings of the check in the status bar: a button with their number, in the
 * colour of the worst, and the list that it opens, each finding a button that
 * selects its objects. As plain functions, so that the tests run them without a page.
 */
import type { Finding, Severity } from "../shared/document/check.ts";
import type { Document, Process } from "../shared/document/model.ts";
import { formatNumber, type Locale, type Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** The worst severity of the findings, or "ok" without any that count. */
export function worstOf(findings: readonly Finding[]): Severity | "ok" {
  return findings[0]?.severity ?? "ok";
}

/** How many findings the button counts: the errors and the warnings, not the notes. */
export function countOf(findings: readonly Finding[]): number {
  return findings.filter((finding) => finding.severity !== "info").length;
}

/** The list of the findings as HTML, or the word that the design is ready. */
export function checkListHtml(
  findings: readonly Finding[],
  document: Document,
  text: Text,
  locale: Locale = "en",
): string {
  if (findings.length === 0) {
    return `<p class="ready">${escapeHtml(text("check.ok"))}</p>`;
  }
  const items = findings.map((finding, index) => {
    const layer = document.layers.find((each) => each.id === finding.layer);
    const message = text(`check.${finding.kind}`, {
      count: finding.ids.length,
      layer: layer?.name ?? "",
      machine: finding.machine ?? "",
      process: finding.process
        ? text(`process.${finding.process as Exclude<Process, "none">}`)
        : "",
      size: formatNumber(locale, finding.size ?? 0),
    });
    return (
      `<li><button type="button" class="finding ${finding.severity}" data-finding="${index}">` +
      `<span class="mark" aria-hidden="true"></span>${escapeHtml(message)}</button></li>`
    );
  });
  return `<ul class="findings">${items.join("")}</ul>`;
}
