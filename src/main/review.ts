/**
 * The check of an agent's work: after a turn that changed the drawing, Promptline checks
 * it for the machine, and where the turn made new problems, such as a part beyond the
 * artboard, an open line to cut or two lines on each other, it gives them back to the
 * agent once, to fix or to say why they are right. Plain functions, for the tests.
 */
import {
  checkDocument,
  type Finding,
  type FindingKind,
} from "../shared/document/check.ts";
import type { Machine } from "../shared/document/machines.ts";
import type { Document } from "../shared/document/model.ts";

/** The problems that the agent is told of: those that spoil a part, not the notes. */
const REVIEWED: readonly FindingKind[] = [
  "outside",
  "beyond-machine",
  "not-offered",
  "open-cut",
  "duplicate",
  "double-line",
  "crossing",
  "too-fine",
  "tiny",
];

/**
 * The problems of the drawing after a turn that it didn't have before, each with the
 * objects that are new to it only, as a check names all parts of a kind at once.
 */
export function newProblems(
  before: Document,
  after: Document,
  own: readonly Machine[] = [],
): Finding[] {
  if (before === after) {
    return [];
  }
  const known = new Set(
    checkDocument(before, own).flatMap((finding) =>
      finding.ids.map((id) => `${finding.kind}:${id}`),
    ),
  );
  return checkDocument(after, own).flatMap((finding) => {
    const ids = finding.ids.filter((id) => !known.has(`${finding.kind}:${id}`));
    return REVIEWED.includes(finding.kind) && ids.length > 0
      ? [{ ...finding, ids }]
      : [];
  });
}

/** What each kind of problem means, as the agent reads it. */
const MEANING: Record<string, (problem: Finding) => string> = {
  outside: () => "lies beyond the artboard",
  "beyond-machine": (problem) =>
    `reaches beyond the working area of the ${problem.machine}`,
  "not-offered": (problem) =>
    `has the process ${problem.process}, which the ${problem.machine} doesn't offer`,
  "open-cut": () => "is an open line on a layer that cuts",
  duplicate: () => "lies exactly on another one and would be cut twice",
  "double-line": () =>
    "shares a line with another object, which the machine would follow twice",
  crossing: () =>
    "crosses another part to cut, so that both come out in pieces",
  "too-fine": (problem) =>
    `has a detail or a gap narrower than ${problem.size} mm, which the laser burns away`,
  tiny: () =>
    "is a part smaller than 0.5 mm, which the laser doesn't cut cleanly",
};

/** The message that gives the agent the problems of its turn back. */
export function reviewPrompt(
  problems: readonly Finding[],
  document: Document,
): string {
  const lines = problems.map((problem) => {
    const names = problem.ids
      .map((id) => {
        const object = document.objects[id];
        return object ? `${object.name} (${id})` : id;
      })
      .join(", ");
    return `- ${names} ${(MEANING[problem.kind] as (problem: Finding) => string)(problem)}`;
  });
  return `Promptline checked the drawing for the machine after your changes and found new problems:\n${lines.join("\n")}\nFix them with the tools of Promptline, or say in one sentence why they are right as they are. Look at the result with render_preview. Don't change anything else.`;
}
