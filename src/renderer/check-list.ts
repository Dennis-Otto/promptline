/**
 * The findings of the check in the status bar: a button with their number, in the
 * colour of the worst, and the list that it opens, each finding a button that
 * selects its objects and shows its places one after the other, with a button that
 * fixes it where that takes no eye for the design, one that lets it stand, and a word
 * where it came with a file. As plain functions, so that the tests run them without a
 * page.
 */
import { Check } from "lucide";
import type {
  Finding,
  FindingKind,
  Severity,
} from "../shared/document/check.ts";
import { fixEdit } from "../shared/document/check-fix.ts";
import type { Document, Process } from "../shared/document/model.ts";
import { formatNumber, type Locale, type Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

/** The kinds of findings that the list counts by their places, not by their objects. */
const PLACE_COUNTED: readonly FindingKind[] = [
  "thin-web",
  // A text or a mark, with the part that it runs over.
  "mark-on-cut",
  "pin-tight",
  "pin-loose",
  "slot-loose",
  "falls-through",
  // The marks of the assembled piece, each with its part.
  "mark-covered",
  "mark-facing-in",
  "mark-upside-down",
  "mark-sideways",
  "mark-unreadable",
  "mark-across",
  // The material of the drawing, whatever is made of it.
  "unsafe-material",
  // The findings across devices by their steps.
  "print-height",
  "print-limit",
  "too-thick",
  "step-order",
];

/** The worst severity of the findings, or "ok" without any that count. */
export function worstOf(findings: readonly Finding[]): Severity | "ok" {
  return findings[0]?.severity ?? "ok";
}

/** How many findings the button counts: the errors and the warnings, not the notes. */
export function countOf(findings: readonly Finding[]): number {
  return findings.filter((finding) => finding.severity !== "info").length;
}

/** What the list shows beside the findings: how many stand, and the place shown last. */
export interface CheckListState {
  /** How many places of findings the user or an agent let stand. */
  readonly accepted?: number;
  /** The finding whose place the canvas shows, by its index, and which of its places. */
  readonly shown?: { readonly finding: number; readonly place: number };
}

/** The list of the findings as HTML, or the word that the design is ready. */
export function checkListHtml(
  findings: readonly Finding[],
  document: Document,
  text: Text,
  locale: Locale = "en",
  state: CheckListState = {},
): string {
  const accepted = state.accepted ?? 0;
  const standing =
    accepted > 0
      ? `<p class="accepted">${escapeHtml(text("check.accepted", { count: accepted }))} <button type="button" class="restore" data-restore>${escapeHtml(text("check.restore"))}</button></p>`
      : "";
  if (findings.length === 0) {
    return `<p class="ready">${escapeHtml(text("check.ok"))}</p>${standing}`;
  }
  const items = findings.map((finding, index) => {
    const layer = document.layers.find((each) => each.id === finding.layer);
    const message = text(`check.${finding.kind}`, {
      // The objects on areas kept free, without the areas, which come second; the webs,
      // the marks and the holes by their places, each between two objects.
      count:
        finding.kind === "reserved"
          ? new Set(finding.places.map((place) => place.ids[0])).size
          : PLACE_COUNTED.includes(finding.kind)
            ? finding.places.length
            : finding.ids.length,
      layer: layer?.name ?? "",
      machine: finding.machine ?? text("check.artboard"),
      process: finding.process
        ? text(`process.${finding.process as Exclude<Process, "none">}`)
        : "",
      material: finding.material ?? "",
      size: formatNumber(locale, finding.size ?? 0),
    });
    const source = finding.source
      ? `<span class="source" title="${escapeHtml(text("check.sourceHint"))}">${escapeHtml(text("check.source"))}</span>`
      : "";
    // Which of its places the canvas shows, where it has more than one.
    const place =
      state.shown?.finding === index && finding.places.length > 1
        ? `<span class="place">${escapeHtml(text("check.place", { at: state.shown.place + 1, of: finding.places.length }))}</span>`
        : "";
    // What a click fixes at once, on a button that says what it does: a part larger than
    // the bed by the window, which cuts the pictures on it as well.
    const fix =
      finding.kind === "too-large" || fixEdit(document, finding)
        ? `<button type="button" class="fix" data-fix="${index}">${escapeHtml(finding.slots ? text("check.fix.slots", { size: formatNumber(locale, finding.slots.to) }) : text(`check.fix.${finding.kind as "duplicate"}`, { count: PLACE_COUNTED.includes(finding.kind) ? finding.places.length : finding.ids.length }))}</button>`
        : "";
    // A note of a layer stays until the layer changes; the others may stand.
    const accept =
      finding.severity === "info"
        ? ""
        : `<button type="button" class="accept" data-accept="${index}" title="${escapeHtml(text("check.accept"))}" aria-label="${escapeHtml(text("check.accept"))}">${iconSvg(Check)}</button>`;
    return (
      `<li><button type="button" class="finding ${finding.severity}" data-finding="${index}">` +
      `<span class="mark" aria-hidden="true"></span><span class="what">${escapeHtml(message)}${source}${place}</span></button>${accept}${fix}</li>`
    );
  });
  return `<ul class="findings">${items.join("")}</ul>${standing}`;
}

/** How wide the canvas shows the place of a large part around it, in mm. */
export const PLACE_VIEW = 40;

/** A box on the artboard, in mm. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The box that the canvas zooms to for a place of a finding: the box of its objects,
 * or PLACE_VIEW mm around the place where they are larger, so that the place itself
 * shows, such as where two large parts touch. Null without either.
 */
export function placeBox(
  box: Box | null,
  spot: readonly [number, number] | null,
): Box | null {
  if (spot && !(box && Math.max(box.width, box.height) <= PLACE_VIEW)) {
    return {
      x: spot[0] - PLACE_VIEW / 2,
      y: spot[1] - PLACE_VIEW / 2,
      width: PLACE_VIEW,
      height: PLACE_VIEW,
    };
  }
  return box;
}

/** The place that a click on a finding shows: its first, or the next one after that shown. */
export function nextPlace(
  shown: CheckListState["shown"],
  finding: number,
  places: number,
): { readonly finding: number; readonly place: number } {
  return {
    finding,
    place: shown?.finding === finding ? (shown.place + 1) % places : 0,
  };
}
