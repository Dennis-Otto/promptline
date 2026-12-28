/**
 * The tools that read the document: what it holds, how it is built, and what the check of
 * the machine finds in it.
 */

import { z } from "zod";
import {
  acknowledgeEdit,
  namesWhatIsThere,
  restoreEdit,
} from "../../shared/document/acknowledge.ts";
import {
  checkReport,
  FINDINGS,
  leanDocument,
} from "../../shared/document/check.ts";
import { blankSeen } from "../../shared/document/document-blank.ts";
import { stockSeen } from "../../shared/document/document-stock.ts";
import { featureTree } from "../../shared/document/features.ts";
import { kerfTestHint } from "../../shared/document/kerf-apply.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  MAX_CHECK_MARKS,
} from "../../shared/document/model.ts";
import { plateOf, platesOf } from "../../shared/document/plates.ts";
import { MAX_BED_CELL } from "../../shared/settings.ts";
import { inlineWork } from "../work/jobs.ts";
import { libraryOf, modulesHere, NO_VINYL } from "./material-help.ts";
import {
  ANSWER_CHARS,
  DETAIL_PAGE,
  LONGEST_DATA,
  listedIds,
  MAX_PAGE,
  PAGE,
  readChanges,
  readDocument,
  SUMMARY_OBJECTS,
  versionOf,
} from "./reading.ts";
import {
  idsNamed,
  idsOf,
  mm,
  parameterList,
  shownPlate,
  step,
  then,
} from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

/**
 * The short view of a document without its layers and groups: what an answer of
 * get_document with since compares, to give only the values that changed.
 */
export function summaryBase(document: Document, shown: number) {
  const plates = platesOf(document);
  return {
    units: document.units,
    artboard: document.artboard,
    ...(document.blank ? { blank: blankSeen(document) } : {}),
    ...(document.stock ? { stock: stockSeen(document) } : {}),
    plates,
    ...(plates > 1 ? { shownPlate: shown + 1 } : {}),
    parameters: parameterList(document),
    guides: document.guides ?? [],
  };
}

/**
 * A short view of the document: the artboard, how many plates it takes and, where
 * several, the plate that the window shows (shown, counted from 0), and each layer
 * with its objects, each with its plate where there are several.
 */
export function summary(document: Document, shown: number) {
  const { parameters, guides, ...head } = summaryBase(document, shown);
  const { plates } = head;
  return {
    ...head,
    layers: [...document.layers].reverse().map((layer) => ({
      id: layer.id,
      name: layer.name,
      process: layer.process,
      visible: layer.visible,
      locked: layer.locked,
      objects: layer.objects.map((id) => {
        const object = document.objects[id] as DrawObject;
        const group = object.group
          ? document.groups?.[object.group]
          : undefined;
        return {
          id,
          kind: object.kind,
          name: object.name,
          ...(group ? { group: group.name } : {}),
          ...(plates > 1 ? { plate: plateOf(document, id) + 1 } : {}),
        };
      }),
    })),
    groups: Object.values(document.groups ?? {}).map((group) => ({
      id: group.id,
      name: group.name,
    })),
    parameters,
    guides,
  };
}

/** Whether a key names a kind of finding, and what of the document it is about. */
function knownKey(document: Document, key: string): boolean {
  const colon = key.indexOf(":");
  return (
    colon > 0 &&
    (FINDINGS as readonly string[]).includes(key.slice(0, colon)) &&
    namesWhatIsThere(document, key)
  );
}

/**
 * The ids that findings about objects or groups, named by their ids or names, may name:
 * those of the objects and their groups, and those of the groups and their objects.
 */
function partsAbout(document: Document, refs: readonly string[]): Set<string> {
  const about = new Set<string>();
  for (const id of idsOf(document, refs)) {
    const { group } = document.objects[id] as DrawObject;
    about.add(id);
    if (group) {
      about.add(group);
    }
  }
  return about;
}

export const DOCUMENT_TOOLS: readonly Tool[] = [
  tool({
    name: "get_document",
    title: "Read the document",
    description: `The open document, kept short: no answer is longer than about ${ANSWER_CHARS} characters unless one object alone is. Below ${SUMMARY_OBJECTS} objects: the artboard, how many plates it takes and, of several, the plate that the window shows (shownPlate, which show_plate changes), the layers from the top with the id, kind and name of each object, the groups, the parameters and the guides. From ${SUMMARY_OBJECTS} objects, where that would be longer, or with summary true, a summary instead: each layer and each group with how many objects of which kinds it holds and its box on the artboard in mm, and the first objects outside groups on each layer. To see objects, name a layer, a group or ids, or ask for detail: get_document lists them a page at a time (offset, limit; next says where the next page starts, and a page stops early where it would be longer, which cut says), each with its layer, group and box, with detail every property in mm, with fields only those named, such as transform or style of many objects at once. A picture never comes with its pixels, only its type and its size in bytes and pixels: render_preview shows it; its ppi says its pixels per inch at its size now, whether it keeps 500 (kept), as a generated one does, and making while Promptline brings it there. Path data over ${LONGEST_DATA} characters is left out unless fields names d. summary false gives the whole document at once, with detail every property of every object, however long. Read only what the next step needs. Each answer carries the version of the drawing that it read: to read again what you read before, give that version as since, and the answer holds only what changed after it, by you or by the user in the window. Of a layer, a group, ids or a page, that is the objects of it that were added or changed, a page at a time as without since, and the ids of those that went (removed). Of the whole drawing, it is the values of the short view that changed, such as the artboard or the plates, the layers and groups added or changed (removedLayers, removedGroups, layerOrder where the order changed), the objects added or changed, each with its layer, group, plate and box, the ids of those that went, and in also the names of other fields that changed, such as assembly (list_parts reads it), bed (read_bed) or check; unchanged where nothing did. A version that is too old or unknown gives the whole answer, with sinceUnknown. Never read the whole drawing again in a turn: read it once, then with since.`,
    input: {
      detail: z
        .boolean()
        .optional()
        .describe(
          "Every property of the objects listed, all of them unless layer, group or ids name some, a page at a time",
        ),
      summary: z
        .boolean()
        .optional()
        .describe(
          `true for the summary of the layers and groups, the default from ${SUMMARY_OBJECTS} objects or where the document is long; false for every object at once, however many and however long`,
        ),
      layer: z
        .string()
        .optional()
        .describe("Lists the objects of this layer, by its id or name"),
      group: z
        .string()
        .optional()
        .describe("Lists the objects of this group, by its id or name"),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Lists these objects, by ids or names, or those of groups: all that you want in one call, not a call for each",
        ),
      offset: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe("Where the page of objects starts, from 0"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(MAX_PAGE)
        .optional()
        .describe(
          `How many objects a page lists: ${PAGE} unless given, ${DETAIL_PAGE} with detail`,
        ),
      fields: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these properties of each object listed, such as transform, style, d, width, process; also layer, group, plate and box (on the artboard, in mm)",
        ),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of get_document, list_parts or read_bed gave: only what changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { since, ...request }) => {
      const document = workspace.history.document;
      const shown = shownPlate(workspace);
      const { before, said } = versionOf(document, since);
      return {
        ...said,
        ...(before
          ? readChanges(
              before,
              document,
              request,
              (each) => summaryBase(each, shown),
              idsNamed,
            )
          : readDocument(
              document,
              request,
              (each) => summary(each, shown),
              idsNamed,
            )),
      };
    },
  }),
  tool({
    name: "get_feature_tree",
    title: "Read the feature tree",
    description:
      "How the parametric design is built, as the Features panel shows it: the parameters, each with the other parameters it reads and the objects whose formulas read it; then each object that something parametric makes or keeps (a parametric shape or part, formulas, constraints, a side it follows, a centre it keeps, the curve or circle of a text, points pinned on another object, a panel of a box), after the objects it depends on, with its type, the fields with formulas, the parameters they read, how many constraints, the objects it depends on and how (follows, centres, along, radius, pin), and its depth. A plain drawing isn't in it. Read it before changing a design that others depend on.",
    input: {},
    readOnly: true,
    run: (workspace) => featureTree(workspace.history.document),
  }),
  tool({
    name: "check_document",
    title: "Check the design for the machine",
    description:
      "What xTool Studio would get wrong, each finding with its places: every object or pair that it names, with x, y in mm where it is and a key. Errors: a part to cut that is larger than the machine takes, whichever way it lies (too-large): split_part cuts it into pieces that join; objects beyond the artboard or beyond the working area of the machine that the artboard names, processes that the machine doesn't offer, vinyl on a plate that a laser cuts (vinyl-laser: it is PVC, which gives off chlorine, so never let it stand), a material of the drawing that no laser may burn, such as PVC or ABS (unsafe-material), a layer of the CO2 module round a cup on the rollers of the X1 (rotary-co2), parts on an area kept free (reserve_area) or nearer to it than the gap. Warnings: parts off the material or over a hole or a burn in it, parts of different layers or groups that overlap, parts to cut nearer to each other than the gap (gap, in mm, 1 unless given), open paths to cut, objects that lie on each other or share a line, or a path with a line twice, which would be cut or engraved twice, parts to cut whose outlines cross, also within one object as the letters of a script do, details or gaps narrower than the kerf of the layer or the finest detail of the machine (size, in mm), webs of material between the cuts of a part narrower than holds, as between a hole and the edge of its part or between two holes (thin-web, size: the least web in mm, 80 % of the thickness of the material, at least 1.5 mm, plus the kerf; the thickness of the assembly, else of the material, else 3 mm), texts and small closed marks burnt mostly onto one part that reach over its edge, into a slot of a finger joint or over a hole (mark-on-cut, with the mark and the part or the hole; not patterns, areas with a bleed, pictures, prints, or a mark that lies across several parts or in a group with its cut), holes of the parts that place_parts placed that don't fit the part through them, as a pin or an axle: larger than the hole (pin-tight, size: how far in mm it reaches into the material around the hole, more than 0.2 and the kerf by which the outlines of a box or a kit of add_mechanism overlap as a press fit) or loose in it (pin-loose, size: how much of the hole it fills, in %, under 85, as a square axle in a round hole; a slot to slide in is left out, and so is a hole that turns on its pin by a hinge of the assembly, as the knuckles of a lid or the discs of a lock), each with the hole and the part through it, at the middle of the hole, slots wider than the board that stands in them and gaps in an edge wider than their finger by more than 0.5 mm (slot-loose, size: by how much, with slots, how wide the slots are and how thick the board is, which scale_keeping_slots takes as from and thickness), the engravings, texts and pictures of the parts that place_parts placed as Promptline's own 3D model of the assembled piece shows them, each with the mark and its part, at the middle of the mark: one that another part covers once the piece is assembled (mark-covered, size: how much of it in %, with the part that covers it too), marks on the side of a part that faces into the piece while its other side shows (mark-facing-in), texts and pictures on a wall that stand on their heads or lie on their sides (mark-upside-down, mark-sideways), and those on a lying face that read from a side where the parts round them hide them, or across the texts of the other lying faces (mark-unreadable, mark-across), the size of each how far to turn the mark, in degrees clockwise as transform_objects rotate turns; marks to glue or to place parts by and patterns that fill their face don't count, parts to cut smaller than 0.5 mm, parts that fall through the cells of the user's bed (falls-through, size: how wide a cell is), once the settings or bed_cell say how wide those are: hold such a part with tabs, as update_object gives them, text that stays out of the export, pictures with too few pixels for their size and process (coarse, size in dpi), which bring_picture_to_500_ppi keeps at 500 pixels per inch, or upscale_picture makes sharp; a generated picture is measured against 500, and one that keeps 500 never counts as coarse, and what the laser makes otherwise than the canvas shows it: a line to engrave drawn 1 mm wide or wider, which it engraves as thin as its beam (wide-line; outline_stroke turns it into an area), a white or light area to engrave, which burns like any dark one (light-area), a picture to be cut or scored, of which no machine makes anything (picture-line). On a blank of the user's that use_blank took also: what reaches beyond where the blank takes print, or lies beside one that is no rectangle (blank-area). Round a cup on the X1's rotary attachment also: an end of the cup that it doesn't hold (rotary-size, size: how many mm it is across), and on its rollers a cup that tapers (rotary-taper) and lines (rotary-line), both of which belong into its chuck. Round any cup, a picture made to go all the way round whose ends leave a gap (wrap-gap) or lie over each other (wrap-overlap, size: by how many mm), as somebody resized it or the cup: make it as wide as the artboard again. Notes: layers without a process, hidden ones. A part is a group, or an object to cut that is in none. A finding with source: true came as it is with a file or a template that the user put in. Look at a place with render_preview and a region around it; fix what is a slip with the other tools and check again; let what is meant so stand with acknowledge_findings. Also the length in mm of the paths that the machine follows, by process, and how long the job takes in seconds by the laser of each layer, of each process and of the moves between the objects. Where the drawing's material is cut, nobody measured its kerf yet for the laser module that cuts it and parts of the design fit by it, such as a box, a kit of add_mechanism or a press fit, kerfTest offers a kerf test before the first large cut: a hint, not a finding, with the parts and what to say.",
    input: {
      gap: mm(
        "The least gap between parts and from areas kept free, 1 unless given",
      )
        .min(0)
        .max(50)
        .optional(),
      accepted: z
        .boolean()
        .optional()
        .describe(
          "Whether to list the findings that the user or an agent let stand as well, apart from the others; else only their count",
        ),
      bed_cell: mm(
        "How wide a cell of the honeycomb is, or the space between two slats, through which a small part falls; as the user measured it, never guessed; that of the settings unless given",
      )
        .min(1)
        .max(MAX_BED_CELL)
        .optional(),
    },
    readOnly: true,
    // Off the main process: in a large design the check takes long.
    run: (workspace, { gap, accepted, bed_cell }) => {
      const document = workspace.history.document;
      // The offer of a kerf test, from the user's library, which the work doesn't have.
      const kerfTest = kerfTestHint(
        document,
        libraryOf(workspace),
        modulesHere(workspace),
      );
      return then(
        (workspace.work ?? inlineWork).run("check", {
          document: leanDocument(document),
          machines: workspace.machines?.() ?? [],
          gap,
          accepted,
          cell: bed_cell ?? workspace.bedCell?.(),
        }),
        (report) => (kerfTest ? { ...report, kerfTest } : report),
      );
    },
  }),
  tool({
    name: "acknowledge_findings",
    title: "Let findings of the check stand",
    description:
      "Lets findings of check_document stand that are meant so, such as a test shape that reaches beyond the artboard on purpose or what the user's own file had: the check lists them no more and the chat doesn't give them back. Names them by their keys, as check_document and the message of the check give them, or by a kind and the objects, groups or names that they are about; with restore: true, shows them again, or every one let stand without keys, kind or ids. One step, which an undo takes back. Returns the keys.",
    input: {
      keys: z
        .array(z.string().min(1).max(400))
        .max(MAX_CHECK_MARKS)
        .optional()
        .describe("The keys of the places, such as overlap:path-1+path-2"),
      kind: z
        .enum(FINDINGS)
        .optional()
        .describe(
          "The kind of the findings, where the call names them by kind",
        ),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "The ids or names of the objects or groups whose findings these are",
        ),
      gap: mm("The gap that check_document was called with, 1 unless given")
        .min(0)
        .max(50)
        .optional(),
      restore: z
        .boolean()
        .optional()
        .describe("Whether to show findings that were let stand again"),
    },
    readOnly: false,
    run: (workspace, { keys, kind, ids, gap, restore }) => {
      const document = workspace.history.document;
      for (const key of keys ?? []) {
        if (!knownKey(document, key)) {
          throw new DocumentError(
            `${key} is no key of a finding of this document; check_document gives them.`,
          );
        }
      }
      const about = ids === undefined ? null : partsAbout(document, ids);
      const machines = workspace.machines?.() ?? [];
      // Off the main process, as check_document: in a large design it takes a second.
      const checked = workspace.work
        ? workspace.work.run("findings", {
            document: leanDocument(document),
            machines,
            gap,
            cell: workspace.bedCell?.(),
          })
        : checkReport(document, machines, {
            gap,
            cell: workspace.bedCell?.(),
          });
      return then(checked, (report) => {
        const chosen =
          kind === undefined && about === null
            ? [...(keys ?? [])]
            : [
                ...(keys ?? []),
                ...(restore ? report.accepted : report.findings)
                  .filter(
                    (finding) => kind === undefined || finding.kind === kind,
                  )
                  .flatMap((finding) => finding.places)
                  .filter(
                    (place) =>
                      about === null || place.ids.some((id) => about.has(id)),
                  )
                  .map((place) => place.key),
              ];
        if (restore) {
          const edit = restoreEdit(
            workspace.history.document,
            keys === undefined && kind === undefined && ids === undefined
              ? undefined
              : chosen,
            report.accepted,
          );
          if (edit) {
            step(workspace, edit.label, edit.operations);
          }
          return { restored: edit !== null, ...listedIds("keys", chosen) };
        }
        if (chosen.length === 0) {
          throw new DocumentError(
            "No finding of the check has these keys, this kind or these objects; check_document lists them.",
          );
        }
        if (chosen.some((key) => key.startsWith("vinyl-laser:"))) {
          throw new DocumentError(
            `Vinyl on a plate that a laser cuts never stands: ${NO_VINYL}`,
          );
        }
        const edit = acknowledgeEdit(
          workspace.history.document,
          chosen,
          report.findings,
        );
        if (edit) {
          step(workspace, edit.label, edit.operations);
        }
        return { accepted: chosen.length, ...listedIds("keys", chosen) };
      });
    },
  }),
];
