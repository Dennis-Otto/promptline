/**
 * What the check of the machine found, on its button and in its list.
 */

import type { Finding } from "../../../shared/document/check.ts";
import { ownWork } from "../../../shared/document/material-library.ts";
import type { Document } from "../../../shared/document/model.ts";
import { checkListHtml, countOf, worstOf } from "../../check-list.ts";
import { jobHtml } from "../../job-view.ts";
import { locale, text } from "../../language.ts";
import { checkSoon } from "../kit/index.ts";
import {
  checkButton,
  checkList,
  checkState,
  library,
  modulesHere,
  setCheckState,
  setFindingSpot,
  settings,
} from "../state/index.ts";

export let checked: Document | null = null;

export let findings: Finding[] = [];

// The check for the machine, in the status bar: its button counts what to fix, in the
// colour of the worst, and opens the list, where a finding selects its objects. The
// worker answers a moment later; an answer for a document since changed doesn't count.
export function showCheck(shown: Document) {
  checked = shown;
  checkButton.dataset.checking = "";
  checkSoon(
    shown,
    settings.machines,
    (found, accepted) => {
      if (checked === shown) {
        showFindings(shown, found, accepted);
      }
    },
    settings.bedCell,
  );
}

/** What says that a part became larger than its machine takes, or by null that none is any more, given by the part that splits it. */
let largePart: (shown: Document, id: string | null) => void = () => {};

export function onLargePart(say: typeof largePart) {
  largePart = say;
}

/** The parts that were said to be too large, so that each is said once. */
const largeSaid = new Set<string>();

function showFindings(shown: Document, found: Finding[], accepted = 0) {
  findings = found;
  const large = found.flatMap(({ kind, ids }) =>
    kind === "too-large" ? ids : [],
  );
  const fresh = large.find((id) => !largeSaid.has(id));
  // One that fits again is said once more where it grows again.
  largeSaid.clear();
  for (const id of large) {
    largeSaid.add(id);
  }
  if (fresh || large.length === 0) {
    largePart(shown, fresh ?? null);
  }
  // Another document has other findings: the place shown goes with the old ones.
  setCheckState({ accepted });
  setFindingSpot(null);
  delete checkButton.dataset.checking;
  const count = countOf(findings);
  checkButton.className = worstOf(findings);
  (checkButton.querySelector(".count") as HTMLElement).textContent = count
    ? String(count)
    : "";
  // In words as well, and to a screen reader, which would hear only what it is for.
  const word = text(count ? "check.look" : "check.ready");
  (checkButton.querySelector(".word") as HTMLElement).textContent = word;
  checkButton.setAttribute(
    "aria-label",
    `${text("check.title")}: ${count ? `${count} ` : ""}${word}`,
  );
  if (!checkList.hidden) {
    drawCheckList(shown);
  }
}

/** Draws the list of the findings, the keyboard on the button at the place where it was. */
export function drawCheckList(shown: Document) {
  const buttons = () => [...checkList.querySelectorAll("button")];
  const held = buttons().indexOf(document.activeElement as HTMLButtonElement);
  checkList.innerHTML = checkListHtml(
    findings,
    shown,
    text,
    locale,
    checkState,
  ).concat(
    jobHtml(shown, locale, ownWork(shown, modulesHere(), library.materials)),
  );
  if (held >= 0) {
    (
      buttons()
        .slice(0, held + 1)
        .at(-1) ?? checkButton
    ).focus();
  }
}
