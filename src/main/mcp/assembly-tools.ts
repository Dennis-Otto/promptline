/**
 * The tools that put the design together in 3D: the list of its parts, their places, labels
 * and joints, and the model that SolidCraft builds of them.
 */

import { z } from "zod";
import { GUIDE_LIMITS } from "../../shared/assembly-guide.ts";
import { MAX_VIEW_TITLE } from "../../shared/chat-log.ts";
import {
  type BackSide,
  FACINGS,
  FLIPS,
  frameOf,
  gluedRoot,
  JOINT_KINDS,
  type Joint,
  MAX_ASSEMBLY_PARTS,
  MAX_ASSEMBLY_THICKNESS,
  MAX_JOINT_NAME,
  MAX_JOINTS,
  MAX_LEFT_REASON,
  MIN_TILT_AXIS,
  type Placement,
  thickOf,
  tiltedPoint,
  unitAxis,
  worldBox,
  worldPoint,
} from "../../shared/document/assembly.ts";
import { checkThickness } from "../../shared/document/check.ts";
import { withoutPixels } from "../../shared/document/dxf.ts";
import { boxReport } from "../../shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  MAX_PLATES,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { textOf } from "../../shared/i18n.ts";
import { groupThickness, withAssembled } from "../../shared/solid/assemble.ts";
import { buildParts } from "../../shared/solid/build.ts";
import { type BuildProblem, problemText } from "../../shared/solid/check.ts";
import {
  modelReport,
  SHOWN_THICKNESS,
  solidModel,
} from "../../shared/solid/model.ts";
import { moveProblems } from "../../shared/solid/moves.ts";
import {
  LEAST_MARGIN,
  LETTER_FONT,
  LETTER_LAYER,
  LETTER_SIZE,
  type LetterPlace,
} from "../../shared/solid/part-letters.ts";
import { type SolidPart, solidParts } from "../../shared/solid/parts.ts";
import { ownThicknesses, type SheetAsked } from "../../shared/solid/sheets.ts";
import { buildSummary, buildThickness } from "../solidcraft/build.ts";
import { inlineWork } from "../work/jobs.ts";
import { libraryOf } from "./material-help.ts";
import {
  lastChecks,
  markAnswer,
  noLayersHiddenForViews,
  wrongFits,
} from "./model-stills.ts";
import { versionOf } from "./reading.ts";
import { jobKey, notBusy, solidcraftJob } from "./solid-jobs.ts";
import {
  GROUPED,
  madeGroup,
  mm,
  plateInput,
  plateNamed,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** Refuses a step that a thread worked out from a design that the user changed meanwhile. */
function sameDesign(
  workspace: Workspace,
  document: Document,
  meanwhile: string,
): void {
  if (workspace.history.document !== document) {
    throw new DocumentError(
      `The design changed while ${meanwhile}, so nothing changed: call it again.`,
    );
  }
}

/** The problems of a check as texts in English, which the agent reads. */
function englishProblems(problems: readonly BuildProblem[]): string[] {
  return problems.map((problem) => problemText(problem, textOf("en")));
}

/**
 * What build_in_solidcraft answers once SolidCraft built the design: how many parts, the
 * file, the refused parts and the problems of the check, with the picture of the model.
 */
async function builtAnswer(
  solid: NonNullable<Workspace["solidcraft"]>,
  document: Document,
): Promise<unknown> {
  const built = await solid.build(document);
  lastChecks.set(solid, { document, problems: built.problems });
  const text = JSON.stringify({
    parts: built.parts,
    rebuilt: built.rebuilt,
    kept: built.kept,
    incremental: built.incremental,
    summary: buildSummary(built, textOf("en")),
    thickness: built.thickness,
    assembled: built.assembled,
    file: built.file,
    refused: built.refused,
    problems: englishProblems(built.problems),
  });
  return built.picture
    ? { image: built.picture, type: "image/jpeg", text }
    : JSON.parse(text);
}

/** The most holes of a part whose boxes list_parts gives. */
const LISTED_HOLES = 24;

/**
 * How many parts list_parts lists at a time: a drawing of thousands of parts, 1.3 MB of
 * them at L, was more than an agent takes from a tool; offset lists the next ones.
 */
export const LISTED_PARTS = 150;

/** Up to how many placed parts place_parts gives all of them back, rather than those of the call. */
export const LISTED_PLACED = 30;

/** A value of the world in mm to a thousandth, as the boxes of list_parts give them. */
const thousandth = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * A placement of place_parts as list_parts gives it: its corner and that of its back to
 * a thousandth, where sums of the agent's had left the likes of -28.729999999999997.
 */
function placementEntry(placement: Placement): Placement {
  return {
    ...placement,
    at: placement.at.map(thousandth) as unknown as Placement["at"],
    ...(placement.back
      ? {
          back: {
            ...placement.back,
            at: placement.back.at.map(thousandth) as unknown as BackSide["at"],
          },
        }
      : {}),
  };
}

/**
 * The parts of a document as list_parts lists them, of one plate where it names one,
 * and the thickness that a build takes: each part with its id, its name where it isn't
 * the id, its plate, its box on the plate, its area, its holes with their boxes where it
 * has any, where place_parts placed it and why it left it out, where it did.
 */
function partEntries(
  workspace: Workspace,
  document: Document,
  plate: number | undefined,
) {
  const thickness = buildThickness(document, libraryOf(workspace));
  const placed = document.assembly?.parts ?? {};
  const left = document.assembly?.left ?? {};
  const round = (value: number) => Math.round(value * 100) / 100;
  const parts = solidParts(document)
    .filter((part) => plate === undefined || part.plate === plate - 1)
    .map((part) => {
      const placement = placed[part.id];
      // Each hole's box on the plate, and its middle in the world, half through the
      // material, where a hinge's axis goes through it.
      const holeBoxes = part.holeLines.slice(0, LISTED_HOLES).map((line) => {
        const xs = line.map((point) => point[0]);
        const ys = line.map((point) => point[1]);
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        const [width, height] = [Math.max(...xs) - x, Math.max(...ys) - y];
        return {
          x: round(x - plateLeft(document, part.plate)),
          y: round(y - plateTop(document, part.plate)),
          width: round(width),
          height: round(height),
          ...(placement
            ? {
                middle: worldPoint(
                  frameOf(placement),
                  [x + width / 2 - part.box.x, y + height / 2 - part.box.y],
                  thickOf(placement, thickness ?? 0) / 2,
                ).map(round),
              }
            : {}),
        };
      });
      return {
        id: part.id,
        ...(part.name === part.id ? {} : { name: part.name }),
        plate: part.plate + 1,
        x: round(part.box.x - plateLeft(document, part.plate)),
        y: round(part.box.y - plateTop(document, part.plate)),
        width: round(part.box.width),
        height: round(part.box.height),
        area: Math.round(part.area),
        holes: part.holes,
        ...(holeBoxes.length > 0 ? { holeBoxes } : {}),
        ...(placement
          ? {
              placed: {
                ...placementEntry(placement),
                box: worldBox(placement, part.box, thickness ?? 0),
              },
            }
          : {}),
        ...(left[part.id] === undefined ? {} : { left: left[part.id] }),
      };
    });
  return { thickness, parts };
}

/** The parts cut from other sheets than the material, as place_parts and assemble_parts take them. */
const sheetsInput = z
  .array(
    z.object({
      thickness: mm("How thick they are; null for as thick as the material")
        .positive()
        .max(MAX_ASSEMBLY_THICKNESS)
        .nullable(),
      parts: z
        .array(z.string())
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe("Their ids, as list_parts gives them"),
      plate: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "Instead of ids, the plate that they are cut from, counted from 1: all of its parts",
        ),
    }),
  )
  .max(MAX_PLATES)
  .optional()
  .describe(
    "Parts of another thickness than the material, each sheet with its parts or its plate, such as a base of 5 mm under walls of 3 mm, or a front of 2 mm acrylic. A slot takes the part that is as thick as the slot is wide, so name the sheets before parts are put together. A part keeps its thickness however it is placed again, and one placed later from a plate of such parts takes theirs",
  );

/**
 * The sheets that a tool names, for the parts that it takes: a DocumentError where one
 * names no part of them, by its ids or its plate.
 */
function sheetsAsked(
  sheets: z.infer<typeof sheetsInput>,
  parts: readonly SolidPart[],
  what: string,
): SheetAsked[] {
  const ids = new Set(parts.map((part) => part.id));
  return (sheets ?? []).map(({ thickness, parts: named, plate }) => {
    const unknown = (named ?? []).filter((id) => !ids.has(id));
    if (unknown.length > 0) {
      throw new DocumentError(
        `The sheets name parts that aren't ${what}: ${unknown.join(", ")}. list_parts gives the ids of the parts.`,
      );
    }
    if (
      !named?.length &&
      !parts.some((part) => plate !== undefined && part.plate === plate - 1)
    ) {
      throw new DocumentError(
        plate === undefined
          ? "Each sheet names its parts by their ids, or their plate."
          : `No part of plate ${plate} is ${what}.`,
      );
    }
    return {
      thickness,
      parts: named,
      plate: plate === undefined ? undefined : plate - 1,
    };
  });
}

export const ASSEMBLY_TOOLS: readonly Tool[] = [
  tool({
    name: "list_parts",
    title: "List the parts to build in 3D",
    description: `Lists the parts that the laser cuts out of the design, as build_in_solidcraft builds them in 3D: each closed outline that a shown layer cuts, plate by plate, with the closed outlines right inside it as its holes, whether they are parts of one path or objects of their own. Each part with its id, its name where it isn't its id, its plate counted from 1, whose name plateNames gives by its number where it has one (a name such as 'Lid inside' or 'Deckel außen (gewendet)' says which face of a part a plate holds, and that a plate holds the back of a part turned over), its box on that plate in mm (x and y of its top left corner from the plate's, its width and height), its area in mm², how many holes it has with the box of each on the plate in holeBoxes (the first ${LISTED_HOLES}) and, once placed, its middle in the world, half through the material, where the axis of a hinge goes, and where place_parts put it, if it did: its corner, which way its laser side faces, its turn and its box in the world; or why it left it out. Also the thickness of the material that a build takes: as place_parts gave it, else the material of the drawing; null without either. An id stays while the design changes elsewhere. Look at a part with render_preview and zoom on the id of its object, the part of the id before a colon. Lists ${LISTED_PARTS} parts at a time: where there are more, total and more say so, and offset lists the next. Each answer carries the version of the drawing that it read: with that version as since, list_parts lists only the parts whose entry changed after it, by you or by the user, and the ids of those that went (removed), the same call otherwise; a version too old or unknown lists them all, with sinceUnknown. Read the parts once, then with since.`,
    input: {
      plate: plateInput
        .optional()
        .describe(
          "Only the parts of this plate, by its number counted from 1 or its name",
        ),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
          `How many parts to pass over, for those after the first ${LISTED_PARTS}`,
        ),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of list_parts, get_document or read_bed gave: only the parts that changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { plate: chosen, offset = 0, since }) => {
      const document = workspace.history.document;
      const plate =
        chosen === undefined ? undefined : plateNamed(document, chosen) + 1;
      const { before, said } = versionOf(document, since);
      const { thickness, parts } = partEntries(workspace, document, plate);
      let listed = parts;
      let removed: string[] = [];
      // Since a version: the parts whose entry is another now, and those that went.
      if (before) {
        const was = new Map(
          partEntries(workspace, before, plate).parts.map((part) => [
            part.id,
            JSON.stringify(part),
          ]),
        );
        listed = parts.filter(
          (part) => was.get(part.id) !== JSON.stringify(part),
        );
        const now = new Set(parts.map((part) => part.id));
        removed = [...was.keys()].filter((id) => !now.has(id));
      }
      const count = listed.length;
      const after = count - offset - LISTED_PARTS;
      const page = listed.slice(offset, offset + LISTED_PARTS);
      const named = [...new Set(page.map((part) => part.plate))].flatMap(
        (number) => {
          const name = document.plateNames?.[number - 1];
          return name ? [[String(number), name] as const] : [];
        },
      );
      return {
        ...said,
        thickness,
        ...(count > LISTED_PARTS || offset > 0 ? { total: count, offset } : {}),
        ...(after > 0
          ? {
              more: `${after} more part(s): list_parts with offset ${offset + LISTED_PARTS}, or with a plate`,
            }
          : {}),
        ...(named.length > 0 ? { plateNames: Object.fromEntries(named) } : {}),
        parts: page,
        ...(removed.length > 0 ? { removed } : {}),
      };
    },
  }),
  tool({
    name: "place_parts",
    title: "Place parts in 3D",
    description: `Places parts of list_parts in the world, so that build_in_solidcraft builds the design assembled: exactly as the laser cuts them, never other parts; agree with the user how they go together, and which move. The world is in mm: x to the right, y to the back, z up; the floor is z = 0. A part lies by its laser side, the face that the laser worked on, which shows its engraving: facing says which way that side faces, and its material lies behind it, as thick as the material, or as sheets says of parts cut from another. at is where the top left corner of the part's box, as its plate shows it, lies on the laser side. Without turn, the plate's right and down go: up, to +x and -y (the plate seen from above, its top edge at the back); down, to +x and +y (laser side underneath); front (towards -y), to +x and -z (upright, read from the front); back (+y), to -x and -z; right (+x), to +y and -z; left (-x), to -y and -z. turn turns it about the way that it faces, anticlockwise as one looks at its laser side: a front turned by 90 stands on its left edge. A part that lies at an angle, as a windscreen leaning on its pillars, a sloping roof or a tread in a groove of a wheel, takes tilt besides: it turns after its facing and turn about a line, by degrees, anticlockwise as one looks from the tip of the line's axis back along it, as a hinge of set_joints turns. The line goes through the corner at, which stays, or through a point given as through, such as a point of the edge that the part leans on: at then is where the corner lies before the tilt, as if the part stood straight. So a windscreen facing front, standing on its bottom edge along x, leans back by 30° with tilt { axis: [1, 0, 0], degrees: -30, through: a point of that edge }; never fake an angle with a joint. So for a box of 400 × 280 × 200 mm outside, of 6 mm wood, its laser sides out: the bottom faces down at [0, 0, 0] (its top edge at the front); the front faces front at [0, 0, 200]; the back faces back at [400, 280, 200]; the left faces left at [0, 280, 200]; the right faces right at [400, 0, 200]; a lid faces up at [0, 280, 206] on top. Which face is the laser side matters: its engravings show there. Read the names of the plates: a plate named inside, such as "Deckel innen", holds the face that faces into the box, so a lid of it faces down, its laser side inside, and its engravings show when it opens. Where another plate holds the part turned over to engrave its back, as "Deckel außen (gewendet)", give it as back: the plate, where the top left corner of the part's box lies on it turned over, and how it was turned over; its engravings then show on the back. Fingers and slots meet where the outlines say: read their sizes with list_parts and render_preview; build_in_solidcraft checks the model against the plates. Place every part that the laser cuts for the build, the small ones too: axles, pins, knobs, blocks and a hook glued on, where they are glued or put on, as engraved marks on the plates often show. The parts of a plate named as a test, a sample, a spare or a jig stay out by themselves; leave_out leaves out others that don't belong to the build, each with why, as build_in_solidcraft names each part that misses otherwise. Until a part is placed, the build lays all of them flat as on their plates. Give on for a part glued or fixed on another, such as a hook glued on a lid, a knob or pins on a latch, or a wheel fixed on its axle, so that it moves with it as the joints of set_joints move that part; a part glued on another has no joint of its own. The parts are in the order that one puts them in, as they were placed first, which the 3D pictures and the views of a guide count; order puts parts placed already in another, such as a windscreen before the bonnet that leaves it no room to go in, without placing them again. The joints of set_joints stay while their parts stay placed. One step of the history. Returns each placed part with its box in the world, min and max, a tilted one with its corner after the tilt and the normal of its laser side, where more than ${LISTED_PLACED} are placed those of this call alone, each with its place in the order, and how many in all (total), the parts left out with why, marks: what the assembled piece now covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do, none where all show, and turned: the texts and pictures on lying faces that a part placed anew the other way round took with it, so that they read from the opposite side now; and fit: what the fit of the placed parts shows, as the check of a build finds it, such as a finger or a stem inside another part, slots that stay empty or a part that touches none, each in words: place such a part again where its fingers go into the slots that they are for, as a windscreen with its stems in the notches of the side walls and its top edge flush with the roof, before you go on; none where all fit.`,
    input: {
      parts: z
        .array(
          z.object({
            id: z.string().describe("The id of a part, as list_parts gives it"),
            at: z
              .tuple([z.number(), z.number(), z.number()])
              .describe(
                "Where the top left corner of the part's box lies on its laser side, x, y and z in mm",
              ),
            facing: z
              .enum(FACINGS)
              .describe("Which way the laser side of the part faces"),
            turn: z
              .number()
              .min(-360)
              .max(360)
              .optional()
              .describe(
                "How far it turns about the way that it faces, in degrees, anticlockwise as one looks at its laser side; 0 unless given",
              ),
            tilt: z
              .object({
                axis: z
                  .tuple([z.number(), z.number(), z.number()])
                  .describe(
                    "The direction of the line that it turns about, x, y and z, as from `from` to `to` of a hinge; not all 0",
                  ),
                degrees: z
                  .number()
                  .min(-360)
                  .max(360)
                  .describe(
                    "How far it turns, anticlockwise as one looks from the tip of the axis back along it",
                  ),
                through: z
                  .tuple([z.number(), z.number(), z.number()])
                  .optional()
                  .describe(
                    "A point of the line in mm, such as one of the edge that it leans on; at is then where the corner lies before the tilt. Unless given, the line goes through the corner at, which stays",
                  ),
              })
              .optional()
              .describe(
                "How it turns besides about a line, to lie at an angle; none for a part that faces one of the six ways",
              ),
            back: z
              .object({
                plate: z
                  .number()
                  .int()
                  .min(1)
                  .describe("The plate that holds the back, counted from 1"),
                x: mm(
                  "Where the left edge of the part's box lies on that plate, turned over, from the plate's left edge",
                ),
                y: mm(
                  "Where the top edge of the part's box lies on that plate, turned over, from the plate's top edge",
                ),
                flip: z
                  .enum(FLIPS)
                  .optional()
                  .describe(
                    "How it was turned over: sideways, its left and right swapped (the default), or upside-down, its top and bottom swapped",
                  ),
              })
              .optional()
              .describe(
                "Where the engravings of its back are drawn: another plate, which holds the part turned over",
              ),
            on: z
              .string()
              .optional()
              .describe(
                "The id of the part that it is glued or fixed on, so that it moves with it, as a hook glued on a lid turns with the lid, or a knob on a latch slides with it",
              ),
          }),
        )
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "The parts to place, each where it lies; one placed already moves",
        ),
      leave_out: z
        .array(
          z.object({
            id: z.string().describe("The id of a part, as list_parts gives it"),
            why: z
              .string()
              .min(1)
              .max(MAX_LEFT_REASON)
              .describe(
                "Why it doesn't belong to the build, such as a spare or a jig, in the user's language",
              ),
          }),
        )
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "Parts that stay out of the build on purpose; one placed leaves its place",
        ),
      remove: z
        .array(z.string())
        .optional()
        .describe(
          "The ids of parts that leave the assembly, placed or left out, as undecided",
        ),
      clear: z
        .boolean()
        .optional()
        .describe(
          "Whether all placed parts, the parts left out and the joints leave the assembly first",
        ),
      order: z
        .array(z.string())
        .max(MAX_ASSEMBLY_PARTS)
        .optional()
        .describe(
          "Placed parts by their ids in the order that one puts them in: from the place of the first of them now on, they come in this order, and the others after them in theirs",
        ),
      sheets: sheetsInput,
      thickness: mm(
        "The thickness of the material, where the material of the drawing doesn't say it, or another; that of every part without a sheet of its own",
      )
        .positive()
        .max(MAX_ASSEMBLY_THICKNESS)
        .optional(),
    },
    readOnly: false,
    run: (
      workspace,
      {
        parts = [],
        leave_out = [],
        remove = [],
        clear,
        order = [],
        sheets,
        thickness,
      },
    ) => {
      const document = workspace.history.document;
      const known = new Map(
        solidParts(document).map((part) => [part.id, part]),
      );
      // A part placed before that the design no longer cuts, as one joined into another,
      // may still be named to remove: it leaves as the others do.
      const before = new Set([
        ...Object.keys(document.assembly?.parts ?? {}),
        ...Object.keys(document.assembly?.left ?? {}),
      ]);
      const unknown = [
        ...parts.flatMap((part) =>
          part.on === undefined ? [part.id] : [part.id, part.on],
        ),
        ...leave_out.map((part) => part.id),
        ...remove.filter((id) => !before.has(id)),
      ].filter((id) => !known.has(id));
      if (unknown.length > 0) {
        throw new DocumentError(
          `No part has the id ${unknown.join(", ")}: list_parts gives the ids of the parts.`,
        );
      }
      // The places of the parts that the design still cuts: one deleted, or joined into
      // another, leaves the assembly with its joints.
      const kept: Record<string, Placement> = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.parts ?? {})).filter(
          ([id]) => known.has(id),
        ),
      );
      // The parts left out that the design still cuts.
      const left: Record<string, string> = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.left ?? {})).filter(
          ([id]) => known.has(id),
        ),
      );
      for (const id of remove) {
        delete kept[id];
        delete left[id];
      }
      for (const part of leave_out) {
        delete kept[part.id];
        left[part.id] = part.why;
      }
      const flat = parts.filter(
        (part) =>
          part.tilt !== undefined &&
          Math.hypot(...part.tilt.axis) < MIN_TILT_AXIS,
      );
      if (flat.length > 0) {
        throw new DocumentError(
          `The tilt of ${flat.map((part) => part.id).join(", ")} has no axis: give the direction of the line that the part turns about, not all 0.`,
        );
      }
      for (const part of parts) {
        delete left[part.id];
        const tilt = part.tilt?.degrees
          ? {
              axis: unitAxis(part.tilt.axis),
              degrees: part.tilt.degrees,
            }
          : null;
        kept[part.id] = {
          at:
            tilt && part.tilt?.through
              ? tiltedPoint(part.at, part.tilt.through, tilt)
              : part.at,
          facing: part.facing,
          turn: part.turn ?? 0,
          ...(tilt ? { tilt } : {}),
          ...(part.back
            ? {
                back: {
                  plate: part.back.plate - 1,
                  at: [part.back.x, part.back.y],
                  flip: part.back.flip ?? "sideways",
                },
              }
            : {}),
          ...(part.on === undefined ? {} : { on: part.on }),
        };
      }
      // How thick each is where that isn't the material: as asked, as it was, or as the
      // parts of its plate.
      const all = [...known.values()];
      const own = ownThicknesses(
        document,
        all,
        thickness ?? buildThickness(document, libraryOf(workspace)),
        sheetsAsked(
          sheets,
          all.filter((part) => kept[part.id]),
          "placed",
        ),
      );
      let thicker = 0;
      for (const [id, placement] of Object.entries(kept)) {
        const thick = own.get(id);
        thicker += placement.thickness === thick ? 0 : 1;
        const { thickness: _, ...place } = placement;
        kept[id] = thick === undefined ? place : { ...place, thickness: thick };
      }
      // A part glued on another stays glued on it while both stay placed, never round in a ring.
      for (const [id, placement] of Object.entries(kept)) {
        if (placement.on !== undefined && !kept[placement.on]) {
          const { on: _, ...free } = placement;
          kept[id] = free;
        }
      }
      const ring = Object.keys(kept).filter(
        (id) => gluedRoot(kept, id) === null,
      );
      if (ring.length > 0) {
        throw new DocumentError(
          `The parts ${ring.join(", ")} are glued on each other round in a ring: glue each on a part that it moves with, and one of them on none.`,
        );
      }
      const moved = new Set(
        Object.values(clear ? {} : (document.assembly?.joints ?? {})).map(
          (joint) => joint.part,
        ),
      );
      const both = parts
        .filter((part) => part.on !== undefined && moved.has(part.id))
        .map((part) => part.id);
      if (both.length > 0) {
        throw new DocumentError(
          `The parts ${both.join(", ")} move by joints of their own: a part is glued on another or moves by a joint, not both; set_joints takes the joint away.`,
        );
      }
      // The parts named in order from the place of the first of them on, in that order.
      const unplaced = order.filter((id) => !kept[id]);
      if (unplaced.length > 0) {
        throw new DocumentError(
          `The order names parts that aren't placed: ${unplaced.join(", ")}. It takes the ids of placed parts, as placed gives them.`,
        );
      }
      const named = new Set(order);
      const ids = Object.keys(kept);
      const from = Math.min(ids.length, ...order.map((id) => ids.indexOf(id)));
      const placements = Object.fromEntries(
        [
          ...ids.slice(0, from),
          ...named,
          ...ids.slice(from).filter((id) => !named.has(id)),
        ].map((id) => [id, kept[id] as Placement]),
      );
      const keptThickness = thickness ?? document.assembly?.thickness;
      // The joints whose parts stay placed, as a part placed anew keeps its joint.
      const joints = Object.fromEntries(
        Object.entries(clear ? {} : (document.assembly?.joints ?? {})).filter(
          ([, joint]) =>
            kept[joint.part] && (joint.base === null || kept[joint.base]),
        ),
      );
      const assembly =
        Object.keys(kept).length > 0 ||
        Object.keys(left).length > 0 ||
        keptThickness !== undefined
          ? {
              parts: placements,
              ...(keptThickness === undefined
                ? {}
                : { thickness: keptThickness }),
              ...(Object.keys(joints).length > 0 ? { joints } : {}),
              ...(Object.keys(left).length > 0 ? { left } : {}),
            }
          : null;
      const after = step(
        workspace,
        parts.length > 0
          ? `Place ${parts.length} part${parts.length === 1 ? "" : "s"} in 3D`
          : leave_out.length > 0
            ? `Leave ${leave_out.length} part${leave_out.length === 1 ? "" : "s"} out of 3D`
            : order.length > 0
              ? "Change the order of the parts in 3D"
              : sheets && thicker > 0
                ? `Set the thickness of ${thicker} part${thicker === 1 ? "" : "s"} in 3D`
                : "Change the parts in 3D",
        [{ type: "set-assembly", assembly }],
      );
      const thick = buildThickness(after, libraryOf(workspace));
      const marked = markAnswer(after, undefined, document.assembly?.parts);
      // The fit of what is placed, as the check of a build would find it, without one,
      // in material whose thickness is known.
      const fit = wrongFits(after, thick).map((problem) =>
        problemText(problem, textOf("en")),
      );
      // Of a kit of many parts, those of this call: the whole list came with each of ten
      // calls for a hundred parts, 86 kB of the agent's context.
      const inOrder = Object.keys(after.assembly?.parts ?? {});
      const many = inOrder.length > LISTED_PLACED;
      const given = new Set(parts.map((part) => part.id));
      const listed = Object.entries(after.assembly?.parts ?? {}).filter(
        ([id]) => !many || given.has(id),
      );
      return {
        thickness: thick,
        ...(many ? { total: inOrder.length } : {}),
        placed: listed.map(([id, placement]) => ({
          id,
          ...(many ? { place: inOrder.indexOf(id) + 1 } : {}),
          name: (known.get(id) as SolidPart).name,
          box: worldBox(
            placement,
            (known.get(id) as SolidPart).box,
            thick ?? 0,
          ),
          ...(placement.thickness === undefined
            ? {}
            : { thickness: placement.thickness }),
          ...(placement.tilt
            ? {
                at: placement.at,
                normal: frameOf(placement).normal.map(
                  (value) => Math.round(value * 1000) / 1000 + 0,
                ),
              }
            : {}),
        })),
        left: Object.entries(after.assembly?.left ?? {}).map(([id, why]) => ({
          id,
          name: (known.get(id) as SolidPart).name,
          why,
        })),
        ...marked,
        ...(fit.length > 0 ? { fit } : {}),
      };
    },
  }),
  tool({
    name: "label_parts",
    title: "Score the letters of the parts",
    description: `Scores the letter of each part onto it where the assembled piece hides it, so that a kit of many parts goes together by its assembly guide: each part that place_parts placed takes A to Z, then AA, AB and so on, in the order that place_parts placed them, copies with the same marks, however turned, the same letter, as make_assembly_guide counts them; with guide, the letters of the parts of a guide, given as make_assembly_guide takes them. Each letter is a text in the single-line font ${LETTER_FONT}, its capitals ${LETTER_SIZE.least} to ${LETTER_SIZE.most} mm high by the size of its part unless size gives them, on the layer ${LETTER_LAYER}, a new one that scores, at low power, unless layer names another. It goes on a face that the 3D model shows hidden once assembled, as it looks into the piece or lies under another part, at a place with room for it, clear of holes, slots, fingers and other marks by margin (the thickness of the material, 1.5 to 3 mm, unless given): the laser side first, else the back where place_parts gave one, which the job of the back engraves anyway; upright on a wall, read from the front on a lying face; smaller where its part has no room, down to ${LETTER_SIZE.smallest} mm and a margin of ${LEAST_MARGIN} mm. A part with no hidden place takes its letter ${LETTER_SIZE.shown} mm high at the edge where it shows least, and shows names it with why, and what engraving it on the back takes where that looks into the piece: a back that place_parts gives it, on a plate of two sides of set_plate_back, whose second job engraves it. The check of the marks leaves the letters alone, and make_assembly_guide then takes the parts by them and says so in its list. parts letters only those, the others keeping theirs; a part lettered again loses its old letter; remove takes the letters of the parts away, all of them without parts. One step. Returns the layer, each part with its letter, its face, its plate counted from 1, the height of the letter, its box on the canvas and how it hides; the parts that show their letter, with why; those without room; and those that the parts of guide don't name.`,
    input: {
      guide: z
        .array(
          z.object({
            name: z.string().min(1).max(80),
            ids: z.array(z.string()).min(1).describe(GROUPED),
            count: z.number().int().min(1).max(999).optional(),
          }),
        )
        .max(GUIDE_LIMITS.parts)
        .optional()
        .describe(
          "The parts of an assembly guide in the order of their letters, as make_assembly_guide takes them, whose letters the placed parts of their objects take; in the order of place_parts unless given",
        ),
      parts: z
        .array(z.string())
        .optional()
        .describe(
          "The ids of the placed parts to letter, or whose letters go, as list_parts gives them; all unless given",
        ),
      size: mm(
        "How high the capitals of each letter are; by the size of its part unless given",
      )
        .min(1)
        .max(10)
        .optional(),
      margin: mm(
        "How far each letter keeps from the edge, from holes and from other marks; the thickness of the material, 1.5 to 3, unless given",
      )
        .min(0)
        .max(20)
        .optional(),
      layer: z
        .string()
        .min(1)
        .optional()
        .describe(
          `The layer of the letters, by its id or its name; ${LETTER_LAYER} unless given, a new one that scores where none has the name`,
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Whether the letters of the parts go instead, all of them without parts",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const document = workspace.history.document;
      const thickness =
        buildThickness(document, libraryOf(workspace)) ??
        checkThickness(document);
      const edit = await (workspace.work ?? inlineWork).run("letters", {
        document: withoutPixels(document),
        thickness,
        request: args,
      });
      sameDesign(workspace, document, "the places of the letters were found");
      const named = (part: SolidPart) => `${part.name} (${part.id})`;
      const roomless = edit.places.filter((place) => !place.spot);
      if (edit.operations.length === 0) {
        throw new DocumentError(
          [
            ...(edit.unlettered.length > 0
              ? [
                  `The parts of guide name none of these placed parts: ${edit.unlettered.map(named).join(", ")}.`,
                ]
              : []),
            ...(roomless.length > 0
              ? [
                  `These parts have no room for a letter ${LETTER_SIZE.smallest} mm high with a margin of ${LEAST_MARGIN} mm: ${roomless.map((place) => named(place.part)).join(", ")}.`,
                ]
              : []),
          ].join(" "),
        );
      }
      const lettered = edit.places.filter((place) => place.spot);
      step(
        workspace,
        args.remove
          ? `Take away ${edit.removed} part letter${edit.removed === 1 ? "" : "s"}`
          : `Score the letters of ${lettered.length} part${lettered.length === 1 ? "" : "s"}`,
        edit.operations,
      );
      if (args.remove) {
        return { removed: edit.removed };
      }
      const spotOf = (place: LetterPlace) =>
        place.spot as NonNullable<LetterPlace["spot"]>;
      const shows = lettered.filter(
        (place) => spotOf(place).hiding.kind === "shows",
      );
      return {
        layer: edit.layer,
        letters: lettered.map((place) => {
          const spot = spotOf(place);
          return {
            id: place.part.id,
            name: place.part.name,
            letter: place.letter,
            face: spot.face === "laser" ? "laser side" : "back",
            plate: spot.plate + 1,
            size: spot.size,
            box: boxReport(spot.box),
            hides:
              spot.hiding.kind === "inside"
                ? "faces into the piece"
                : spot.hiding.kind === "covered"
                  ? `under ${named(spot.hiding.by)}`
                  : "shows",
          };
        }),
        ...(edit.removed > 0 ? { replaced: edit.removed } : {}),
        ...(shows.length > 0
          ? {
              shows: shows.map((place) => {
                const spot = spotOf(place);
                const plate = place.part.plate + 1;
                const back = place.hiddenBack
                  ? place.hiddenBack.twoSided
                    ? ` Its back looks into the piece, which the job of the back of plate ${plate} engraves: give the part its back with place_parts, where list_plates shows it turned over, and letter it again.`
                    : ` Its back looks into the piece, but the laser reaches it only in a second job: set_plate_back makes plate ${plate} one of two sides, place_parts gives the part its back there, and lettered again it goes on the back.`
                  : "";
                return `${named(place.part)} has no face that the assembled piece hides with room for its letter, so ${place.letter} is ${spot.size} mm high at an edge of its ${spot.face === "laser" ? "laser side" : "back"}, where it shows least.${back}`;
              }),
            }
          : {}),
        ...(roomless.length > 0
          ? { noRoom: roomless.map((place) => named(place.part)) }
          : {}),
        ...(edit.unlettered.length > 0
          ? { unlettered: edit.unlettered.map(named) }
          : {}),
        ...((workspace.guides?.list().length ?? 0) > 0
          ? {
              guide:
                "The chat has a guide made before the letters: make it anew with make_assembly_guide, which takes the parts by their letters and says that they are scored on them.",
            }
          : {}),
      };
    },
  }),
  tool({
    name: "build_in_solidcraft",
    title: "Build the design in SolidCraft",
    description:
      "Builds the design in 3D in SolidCraft, the open CAD app, in its window as the user watches, part by part: each part that place_parts placed, where it lies, or while none is placed every part flat as on its plates. Each part is as thick as the material, its outline as the laser cuts it (a run of many short lines as fewer, within 0.01 mm), coloured as wood, with what is engraved, scored or printed on its faces as pictures, exactly as the plates show them, turned with the part: on its laser side, and on its back where place_parts gave one. Each build is a design in a tab of its own, which replaces the tab of the last build where the user didn't change it, saved beside the project as a file .sc, or in a folder of Promptline's own while the project has no file. A build again of the same design, while SolidCraft still has the tab of the last build open as that build left it and the material is as thick, builds again only the parts that changed since (their outline, where they lie or what is on their faces), the parts that went taken away and the others kept as built, then makes the joints and the check of the whole again; wherever it isn't sure of the tab, it builds all of it anew in a new tab. Hidden layers stay out of the model as out of the laser's job: never hide layers for the model or its views, which show the engravings and pictures as the laser makes them. Then Promptline checks the model against the plates by what SolidCraft made: each part that the laser cuts in the model, unless its plate or its name says a test, a sample, a spare or a jig, or place_parts left it out; no hidden layer with objects on the plates; each part there, as large and where it was placed, not mirrored; each picture there, on its face, where it lies on the plate, not turned or stretched; no engraving that lies on no part, as the back of a part that place_parts didn't give, where the check names the part whose back the plate's name says and where that back lies; no engraved side facing in where its plate is named outside, or out where named inside, nor the other way than those of the other parts; texts and pictures on the walls upright, not on their heads or sides; fingers in their slots, no part below the floor or touching none; no two parts running into each other; each joint of set_joints made, and moving as far as it should before its part runs into another. Mend each problem with place_parts and build again until there are none, before you show the model to the user; say any that you can't mend. Starts SolidCraft where it doesn't run; where it isn't installed, say so to the user. A build that takes longer than five minutes, as one of a hundred parts and more can, answers running with how far it came, such as how many parts SolidCraft built, while SolidCraft goes on with it: tell the user how far it is, and wait_for_solidcraft waits for its answer. While SolidCraft is busy with something else, the call fails at once and says what runs. Returns how many parts it built, how many of them anew (rebuilt) and how many it kept as the last build made them (kept), whether it changed the last build in place (incremental), that in words (summary), the file, the parts that SolidCraft refused with its words, the problems of the check, and a picture of SolidCraft's window.",
    input: {},
    readOnly: true,
    run: async (workspace) => {
      if (!workspace.solidcraft) {
        throw new DocumentError(
          "This takes the window of Promptline, which starts SolidCraft.",
        );
      }
      noLayersHiddenForViews(workspace);
      const document = workspace.history.document;
      const solid = workspace.solidcraft;
      return solidcraftJob(solid, "build_in_solidcraft", jobKey(document), () =>
        builtAnswer(solid, document),
      );
    },
  }),
  tool({
    name: "set_joints",
    title: "Set the joints in 3D",
    description: `Sets how placed parts move, as hinges and slides, each by its name, so that build_in_solidcraft makes them, checks how far each moves before its part runs into another, and show_3d moves them: everything that moves in the piece moves in 3D, all the way. Each part that sits in a round hole or a slot of another without glue moves, as the check finds: a view and a guide wait until it has a joint, a hinge along the axis of its hole, all round for a round part such as a wheel, a hub or a lock disc, and a slide along its slot as far as it goes; glue with on what holds fast, such as a wheel and a lock disc on their axle, so that they turn as one. A joint moves its part from where place_parts placed it, which is 0, on another placed part, its base, or on the world without one. A hinge turns about the line from \`from\` to \`to\`, points of the world in mm as place_parts gives them, anticlockwise as one looks from \`to\` toward \`from\`, by degrees: a lid hinged at its back along x opens upward with positive angles where \`from\` lies at its right end (the larger x) and \`to\` at its left; through the middles of the holes of its hinge, as list_parts gives them in the world. A slide moves along the line toward \`to\`, by mm. \`min\` and \`max\` say how far it may move each way, 0 between them, such as 0 and 110 for a lid that opens by 110°. One step of the history. Returns the joints.`,
    input: {
      joints: z
        .array(
          z.object({
            name: z
              .string()
              .min(1)
              .max(MAX_JOINT_NAME)
              .describe("The name of the joint, such as Lid or Latch"),
            kind: z
              .enum(JOINT_KINDS)
              .describe("hinge turns, slide moves along"),
            part: z.string().describe("The id of the part that moves"),
            base: z
              .string()
              .optional()
              .describe(
                "The id of the part that it moves on; the world unless given",
              ),
            from: z
              .tuple([z.number(), z.number(), z.number()])
              .describe("A point of its axis, x, y and z in mm"),
            to: z
              .tuple([z.number(), z.number(), z.number()])
              .describe("Another point of its axis, x, y and z in mm"),
            min: z
              .number()
              .max(0)
              .describe("How far it may move the other way, at most 0"),
            max: z.number().min(0).describe("How far it may move, at least 0"),
          }),
        )
        .max(MAX_JOINTS)
        .optional()
        .describe("The joints to set; one of the same name changes"),
      remove: z
        .array(z.string())
        .optional()
        .describe("The names of joints that go"),
      clear: z.boolean().optional().describe("Whether all joints go first"),
    },
    readOnly: false,
    run: (workspace, { joints = [], remove = [], clear }) => {
      const document = workspace.history.document;
      const assembly = document.assembly;
      const placed = assembly?.parts ?? {};
      if (!assembly || Object.keys(placed).length === 0) {
        throw new DocumentError(
          "No part is placed yet: place_parts places them, then joints move them.",
        );
      }
      const unplaced = joints
        .flatMap((joint) => [joint.part, ...(joint.base ? [joint.base] : [])])
        .filter((id) => !placed[id]);
      if (unplaced.length > 0) {
        throw new DocumentError(
          `No placed part has the id ${[...new Set(unplaced)].join(", ")}: list_parts gives the ids, place_parts places the parts.`,
        );
      }
      const glued = joints
        .map((joint) => joint.part)
        .filter((id) => placed[id]?.on !== undefined);
      if (glued.length > 0) {
        throw new DocumentError(
          `The parts ${[...new Set(glued)].join(", ")} are glued on others and move with them: a joint moves the part that they are glued on, or place_parts frees them without on.`,
        );
      }
      // A joint that can't move is glue: the agent held a hook and a block on the lid
      // with hinges of 0°, which the check of the joints then took for parts stuck.
      const still = joints
        .filter((joint) => joint.min === 0 && joint.max === 0)
        .map((joint) => joint.name);
      if (still.length > 0) {
        throw new DocumentError(
          `The joints ${still.join(", ")} don't move, as min and max are both 0: a part that holds fast on another is glued on it, with on of place_parts, so that it moves with that part; a joint moves its part as far as it goes.`,
        );
      }
      const kept: Record<string, Joint> = clear
        ? {}
        : { ...(assembly.joints ?? {}) };
      for (const name of remove) {
        delete kept[name];
      }
      for (const { name, base, ...joint } of joints) {
        kept[name] = { ...joint, base: base ?? null };
      }
      const { joints: _old, ...rest } = assembly;
      const after = step(workspace, "Set the joints in 3D", [
        {
          type: "set-assembly",
          assembly: {
            ...rest,
            ...(Object.keys(kept).length > 0 ? { joints: kept } : {}),
          },
        },
      ]);
      return { joints: after.assembly?.joints ?? {} };
    },
  }),
  tool({
    name: "assemble_parts",
    title: "Assemble the parts in 3D",
    description:
      "Puts the parts of list_parts together in 3D by themselves, from their joints, in one call instead of placing each with place_parts: a box of add_finger_box by its numbers, its lid on top; a hinge, latch or number lock of add_mechanism on its box with its joints, so that the lid opens, the bolt slides and the discs turn (on says which box a kit goes on, or none); and the other parts by their slots: a tab into a mortise of its length, a finger into a gap of an edge, two open slots crossed into each other at any angle, as the treads round a wheel, tilted where they stand between the axes, and a part through a mortise as long as it is wide, as the wing of a plane through its fuselage, also of plates drawn in another app, with the ribs of a press fit or a little off square. A part goes on where most of its slots and tabs meet at once, copies of a part alike, and comes off again with the parts on it where its slots stay empty. Each box, kit on its own and set of joined parts lies beside the others on the floor. A part that nothing joins lies flat beside them and is named, as are parts whose fit shows them wrong: place those with place_parts, and say which to the user. The parts of a test and those that place_parts left out stay out. It replaces the places and joints of the parts before, as one step that undo takes back; the user's 3D view shows the parts move into place live, and in the window and on the phone it offers the 3D view as offer_3d_view does. With solidcraft, it also builds the design in SolidCraft as build_in_solidcraft does, for a user who works there; a build that takes longer than five minutes gives solidcraft as running, and wait_for_solidcraft waits for it. Returns what went how, the parts left flat, the parts that lie wrong, the joints, the parts that move without a joint, the model as offer_3d_view returns it, and marks: what the assembled piece covers or shows the wrong way of the engravings, texts and pictures, as check_document finds them, each in words with what to do; none where all show.",
    input: {
      on: z
        .array(
          z.object({
            kit: z
              .string()
              .describe(
                "The id or the unique name of a group of add_mechanism",
              ),
            box: z
              .string()
              .nullable()
              .describe(
                "The id or the unique name of a box of add_finger_box, or null for none: the kit on its own",
              ),
          }),
        )
        .optional()
        .describe(
          "Which box each kit goes on; unless given, a hinge goes on the first box whose lid is hinged, a latch or a lock on the first box with a lid",
        ),
      sheets: sheetsInput,
      title: z
        .string()
        .min(1)
        .max(MAX_VIEW_TITLE)
        .optional()
        .describe(
          "What the model shows, in the user's language, for the 3D view",
        ),
      solidcraft: z
        .boolean()
        .optional()
        .describe(
          "Whether to build it in SolidCraft as well; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { on = [], sheets, title, solidcraft }) => {
      // What SolidCraft needs, before the parts are assembled as a step.
      const solid = solidcraft ? workspace.solidcraft : null;
      if (solidcraft) {
        if (!solid) {
          throw new DocumentError(
            "This takes the window of Promptline, which starts SolidCraft.",
          );
        }
        noLayersHiddenForViews(workspace);
        notBusy(solid);
      }
      const document = workspace.history.document;
      const mounts = Object.fromEntries(
        on.map((each) => [
          madeGroup(document, each.kit, "mechanism").id,
          each.box === null ? null : madeGroup(document, each.box, "box").id,
        ]),
      );
      const parts = solidParts(document);
      if (parts.length === 0) {
        throw new DocumentError(
          "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
        );
      }
      const said = buildThickness(document, libraryOf(workspace));
      const thickness = said ?? groupThickness(document) ?? SHOWN_THICKNESS;
      const done = await (workspace.work ?? inlineWork).run("assemble", {
        document: withoutPixels(document),
        thickness,
        on: mounts,
        sheets: sheetsAsked(sheets, parts, "cut out"),
      });
      sameDesign(workspace, document, "its parts were put together");
      const after = step(workspace, "Assemble the parts in 3D", [
        {
          type: "set-assembly",
          assembly: withAssembled(
            document.assembly,
            done,
            said === null ? thickness : undefined,
          ),
        },
      ]);
      const chosen = buildParts(parts, after.assembly, thickness);
      const moves = moveProblems(
        chosen,
        thickness,
        after.assembly?.joints ?? {},
      );
      const model = solidModel(after, libraryOf(workspace));
      workspace.offerModel?.(title ?? "The parts assembled");
      const answer = {
        thickness,
        groups: done.groups,
        loose: done.loose,
        tests: done.tests,
        wrong: done.wrong,
        joints: Object.keys(after.assembly?.joints ?? {}),
        moves: englishProblems(moves),
        model: modelReport(model),
        ...markAnswer(after, chosen, document.assembly?.parts),
      };
      if (!solid) {
        return answer;
      }
      return {
        ...answer,
        solidcraft: await solidcraftJob(
          solid,
          "assemble_parts",
          jobKey(after),
          async () => {
            const built = await solid.build(after);
            lastChecks.set(solid, {
              document: after,
              problems: built.problems,
            });
            return {
              parts: built.parts,
              summary: buildSummary(built, textOf("en")),
              file: built.file,
              refused: built.refused,
              problems: built.problems.map((problem) =>
                problemText(problem, textOf("en")),
              ),
            };
          },
        ),
      };
    },
  }),
];
