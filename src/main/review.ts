/**
 * The check of an agent's work: after a turn that changed the drawing, Promptline checks
 * it for the machine, and where the turn made new problems, such as a part beyond the
 * artboard, an open line to cut or two parts on each other, it gives them back to the
 * agent once, each with its place, to fix or to let stand. What the user's file or
 * template brought, what the user or the agent let stand, and what the agent heard of
 * before never comes back. Plain functions, for the tests.
 */
import {
  checkReport,
  type Finding,
  type FindingKind,
} from "../shared/document/check.ts";
import type { Machine } from "../shared/document/machines.ts";
import type { Document } from "../shared/document/model.ts";
import {
  MARK_KINDS,
  type MarkKind,
  markProblemText,
} from "../shared/solid/mark-check.ts";

/** The problems that the agent is told of: those that spoil a part, not the notes. */
const REVIEWED: readonly FindingKind[] = [
  "too-large",
  "outside",
  "beyond-machine",
  "not-offered",
  "vinyl-laser",
  "unsafe-material",
  "reserved",
  "overlap",
  "too-close",
  "open-cut",
  "duplicate",
  "double-line",
  "crossing",
  "too-fine",
  "thin-web",
  "mark-on-cut",
  "pin-tight",
  "pin-loose",
  "slot-loose",
  "tiny",
  "falls-through",
  "wide-line",
  "light-area",
  "picture-line",
  "off-blank",
  "blank-area",
  "print-height",
  "print-limit",
  "too-thick",
  "other-sheet",
  "rotary-co2",
  ...MARK_KINDS,
];

/** The most places of a kind that the message names; the rest it counts. */
export const NAMED_PLACES = 8;

/**
 * The problems of the drawing after a turn that it didn't have before, each with its
 * places that are new only: not those that came with a file, nor those let stand, nor
 * those whose keys the agent was told of already.
 */
export function newProblems(
  before: Document,
  after: Document,
  own: readonly Machine[] = [],
  told: ReadonlySet<string> = new Set(),
  // How wide a cell of the user's bed is, in mm, where they measured it.
  cell: number | null = null,
): Finding[] {
  if (before === after) {
    return [];
  }
  const earlier = checkReport(before, own, { cell });
  const known = new Set(
    [...earlier.findings, ...earlier.accepted].flatMap((finding) =>
      finding.places.map((place) => place.key),
    ),
  );
  return checkReport(after, own, { cell }).findings.flatMap((finding) => {
    const places = finding.places.filter(
      (place) => !(known.has(place.key) || told.has(place.key)),
    );
    return REVIEWED.includes(finding.kind) &&
      !finding.source &&
      places.length > 0
      ? [
          {
            ...finding,
            ids: [...new Set(places.flatMap((place) => place.ids))],
            places,
          },
        ]
      : [];
  });
}

/** What each kind of problem means, as the agent reads it. */
const MEANING: Record<
  string,
  (problem: Finding, ids: readonly string[]) => string
> = {
  "too-large": (problem) =>
    `is a part larger than the ${problem.machine ?? "artboard"} takes: split_part cuts it into pieces that join, where the user wants it as large`,
  outside: () => "lies beyond the artboard",
  "beyond-machine": (problem) =>
    `reaches beyond the working area of the ${problem.machine}`,
  "not-offered": (problem) =>
    `has the process ${problem.process}, which the ${problem.machine} doesn't offer`,
  "vinyl-laser": (problem) =>
    `is vinyl on a plate that the ${problem.machine} cuts: vinyl is PVC, which gives off chlorine under a laser, so move it to a plate of the C1 and never leave it as it is`,
  overlap: () => "lie on each other: the parts overlap",
  "too-close": (problem) =>
    `lie nearer than ${problem.size} mm to each other, too close to cut apart`,
  "open-cut": () => "is an open line on a layer that cuts",
  duplicate: () =>
    "lie exactly on each other and would be cut or engraved twice",
  "double-line": (_, ids) =>
    ids.length === 1
      ? "has lines on each other, which the machine would follow twice: normalize_paths takes them away"
      : "share a line, which the machine would follow twice",
  crossing: (_, ids) =>
    ids.length === 1
      ? "has outlines to cut that cross each other, so that it comes out in pieces: join the letters of a text with weld_letters, unite the parts of a path"
      : "cross each other as parts to cut, so that both come out in pieces",
  "too-fine": (problem) =>
    `has a detail or a gap narrower than ${problem.size} mm, which the laser burns away`,
  "thin-web": (problem) =>
    `leave a web of material narrower than ${problem.size} mm between their cuts, as between a hole and the edge, which breaks or burns through`,
  "mark-on-cut": () =>
    "are a mark and the part or the hole whose cut runs through it and takes a piece of it away: move it onto the part, or make it smaller",
  "pin-tight": (problem) =>
    `are a hole or slot and the part through it, which reaches ${problem.size} mm into the material around it: it doesn't go in or splits the part`,
  "pin-loose": (problem) =>
    `are a hole and the part through it, which fills only ${problem.size} % of the hole: it turns loose or doesn't grip`,
  "slot-loose": (problem) =>
    `are a slot and the board or the finger in it, which is ${problem.size} mm narrower than the slot, so that the joint wobbles${problem.slots ? `: scale_keeping_slots with from ${problem.slots.from} brings every slot of that width to the board` : ""}`,
  "falls-through": (problem) =>
    `is a part to cut that is less than ${problem.size} mm across, so that it falls through the cells of the user's bed, or stands up in one, where the head runs into it: hold it with tabs (update_object with tabs, such as 2 of 1 mm)`,
  tiny: () =>
    "is a part smaller than 0.5 mm, which the laser doesn't cut cleanly",
  "wide-line": (problem) =>
    `is a line to engrave drawn ${problem.size} mm wide or wider, which the laser engraves as thin as its beam: turn it into an area with outline_stroke, or draw it as thin as it is engraved`,
  "light-area": () =>
    "is a white or light area to engrave, which burns like any dark one, as the laser goes by the layer and not by the colour: remove it, or cut it out of what lies under it with combine_shapes",
  "picture-line": () =>
    "is a picture to be cut or scored, of which the machine makes nothing: put it on a layer that engraves in raster or prints",
  "off-blank": () =>
    "lies off the blank of a plate of two sides, so that it lands beside the part once the blank is turned over",
  "blank-area": () =>
    "reaches beyond where the blank takes print or engraving, such as onto its rim, its edge or beside it: move it within the area that get_document gives as blank.area, or make it smaller",
  "print-height": (problem) =>
    `are cut by the ${problem.machine} after a print of the O1 higher than ${problem.size} mm, which xTool Studio warns of, as the laser head may touch it`,
  "print-limit": (problem) =>
    `are cut by the ${problem.machine} after a print of the O1 higher than ${problem.size} mm, which xTool Studio refuses`,
  "rotary-co2": () =>
    "is engraved by the CO2 module round a cup on the rollers of the X1's rotary attachment, where it doesn't work: give its layer another module, or hold the cup in the chuck (set_cup with grip outside)",
  "too-thick": (problem) =>
    `are made by the ${problem.machine} of material thicker than the ${problem.size} mm that it takes`,
  "other-sheet": (problem) =>
    `are ${problem.size} mm thick, but the laser cuts them by the same values as parts of another thickness: put them on a layer of their own that cuts, with values for ${problem.size} mm, as those of a material so thick in the library`,
};

/** The message that gives the agent the problems of its turn back. */
export function reviewPrompt(
  problems: readonly Finding[],
  document: Document,
): string {
  const named = (id: string) => {
    const object = document.objects[id];
    return object ? `${object.name} (${id})` : id;
  };
  // An object and the area kept free that it lies on, a mark of the assembled piece and
  // its part, or the objects of a place and what is wrong with them.
  const said = (problem: Finding, ids: readonly string[]) =>
    problem.kind === "unsafe-material"
      ? `The drawing is made of ${problem.material}, which no laser may burn: it gives off toxic gas, eats the machine or catches fire. Tell the user, and propose another material or the C1`
      : problem.kind === "reserved"
        ? `${named(ids[0] as string)} lies on the area kept free ${named(ids[1] as string)}, or nearer to it than ${problem.size} mm`
        : (MARK_KINDS as readonly string[]).includes(problem.kind)
          ? markProblemText(
              {
                kind: problem.kind as MarkKind,
                mark: ids[0] as string,
                part: ids[1] as string,
                by: ids[2],
                share: problem.size,
                turn: problem.size,
              },
              named,
            )
          : `${ids.map(named).join(" and ")} ${(MEANING[problem.kind] as (typeof MEANING)[string])(problem, ids)}`;
  const lines = problems.flatMap((problem) => {
    const shown = problem.places.slice(0, NAMED_PLACES).map((place) => {
      const where =
        place.x === undefined ? "" : ` at ${place.x}, ${place.y} mm`;
      return `- ${said(problem, place.ids)}${where} [${place.key}]`;
    });
    const more = problem.places.length - shown.length;
    return more > 0
      ? [...shown, `- and ${more} more of the kind ${problem.kind}`]
      : shown;
  });
  return `Promptline checked the drawing for the machine after your changes and found new problems:\n${lines.join("\n")}\nWhere one is a slip, fix it with the tools of Promptline and look at its place with render_preview and a region around it. Where it is meant so, such as what the user asked for, a test shape that reaches beyond the artboard, or what their own file already had, leave it as it is: call acknowledge_findings with its key and say so in one sentence. Don't change anything else.`;
}
