/**
 * The tools that work on paths: joining, smoothing, rounding, breaking apart, combining, and
 * tracing a picture into them.
 */

import { z } from "zod";
import { breakApartEdit } from "../../shared/document/break.ts";
import { leanDocument } from "../../shared/document/check.ts";
import { joinEdit } from "../../shared/document/join.ts";
import {
  LAYERED_DEFAULTS,
  LAYERED_LIMITS,
  LAYERED_MODES,
} from "../../shared/document/layered.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  withOnly,
} from "../../shared/document/model.ts";
import { roundEdit } from "../../shared/document/round.ts";
import { CORNER_SIDES } from "../../shared/document/round-curves.ts";
import { SMOOTH_LIMITS } from "../../shared/document/smooth-path.ts";
import {
  fillHolesEdit,
  missedParts,
  partAreas,
  removeSubpathsEdit,
} from "../../shared/document/subpaths.ts";
import {
  MAX_TRACE_COLORS,
  MIN_TRACE_COLORS,
} from "../../shared/document/trace-colors.ts";
import { inlineWork } from "../work/jobs.ts";
import {
  DARK_BELOW,
  exactReport,
  HOLES,
  holesInput,
  SPECKS,
  stairsWarning,
} from "./picture-help.ts";
import { listedIds } from "./reading.ts";
import {
  GROUPED,
  geometryStep,
  idsOf,
  madeFor,
  mm,
  objectId,
  step,
} from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

export const PATH_TOOLS: readonly Tool[] = [
  tool({
    name: "join_paths",
    title: "Join paths",
    description:
      "Joins the paths named by ids or names whose ends meet, either way round, into one path, and closes a path whose end meets its start, such as the single lines and arcs of a DXF drawing, so that the laser cuts one outline and a fill or a contour takes it. Ends within the tolerance count as one point. Returns the id of the path.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      tolerance: mm(
        "How near two ends lie that they count as one, 0.05 unless given",
      )
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { ids, tolerance }) => {
      const document = workspace.history.document;
      const made = joinEdit(document, idsOf(document, ids), tolerance);
      if (!made) {
        throw new DocumentError(
          "Nothing would change: no ends of these paths meet, or none is a path.",
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { id: made.id };
    },
  }),
  tool({
    name: "smooth_path",
    title: "Smooth paths",
    description:
      "Makes paths smooth for the laser, named by ids or names or by their groups, such as a trace of a picture of few pixels: the steps of the pixels and jagged lines of few points become smooth curves, true arcs and circles within a tolerance in mm, while real corners stay corners. A part whose smooth line would stray farther than the tolerance anywhere, or that is smaller than four tolerances, stays as it is, so that no pattern is lost, and no part goes. Without a tolerance, it takes three quarters of the length of the steps it finds, at most 1 mm, else 0.1 mm. One step. Returns the tolerance, how many parts it made smooth and kept as they were, the points before and after, and the steps of stairs before and after, 0 when none is left.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of paths or of their groups"),
      tolerance: mm(
        "How far the smooth line may stray from the path at most; from its steps unless given",
      )
        .min(SMOOTH_LIMITS[0])
        .max(SMOOTH_LIMITS[1])
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, tolerance }) => {
      const made = await madeFor(workspace, (document) => {
        const named = idsOf(document, ids);
        return (workspace.work ?? inlineWork).run("smooth", {
          document: leanDocument(withOnly(document, named)),
          ids: named,
          tolerance,
        });
      });
      if (!made) {
        throw new DocumentError(
          `None of ${ids.join(", ")} is a path; only paths are smoothed.`,
        );
      }
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      return {
        changed: made.operations.length > 0,
        tolerance: made.tolerance,
        ...made.done,
      };
    },
  }),
  tool({
    name: "make_exact",
    title: "Make round and straight edges exact",
    description:
      "Makes the round and straight edges of traced paths exact, named by ids or names or by their groups, such as a sign traced from a picture: a ring drawn a little oval or uneven becomes true circles about one middle, the edges of a bar straight and level lines, a hole a circle, while everything free between them, such as letters, keeps its own curves; where a letter meets the ring or the bar, it goes on in its own direction and is cut hard at the exact edge, without a hook, a sliver or a soft bend. In one step, in place of drawing circles and bars over a trace and combining them. ring sets the width of the ring, bar that of each bar, such as the same as the ring. Returns the circles, the width of the ring and of the bars, how oval the picture drew it, and how far an edge moved at most, in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      ring: mm("The width of the ring, as drawn unless given")
        .positive()
        .optional(),
      bar: mm("The width of each bar, as drawn unless given")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { ids, ring, bar }) => {
      const made = await madeFor(workspace, (document) => {
        const named = idsOf(document, ids);
        return (workspace.work ?? inlineWork).run("exact", {
          document: leanDocument(withOnly(document, named)),
          ids: named,
          options: { ring, bar },
        });
      });
      if (!made) {
        throw new DocumentError(
          `Nothing would change: ${ids.join(", ")} has no round or straight edge long enough, such as a ring, a bar or a round hole.`,
        );
      }
      step(workspace, made.label, made.operations);
      return { ids: made.ids, exact: made.found.map(exactReport) };
    },
  }),
  tool({
    name: "normalize_paths",
    title: "Clean up paths",
    description:
      "Cleans up paths for the laser, such as those of an imported SVG or DXF, named by ids or names or by their groups, else all paths of the drawing: turns the parts of each path so that a part inside another is a hole, as the rule of even and odd fills it (for a drawing that shows black where it has holes); joins open parts whose ends meet; and takes away lines that lie on other lines of the same process, which the laser would cut twice, an engraved or printed area only where another is the same: a part that others cover along its whole length, such as an outline drawn twice or a short line on a long one, and the stretches of an open line that run along another. Lines that only cross or touch stay. A path left without a line goes. With check, it changes nothing and says what it would do. Returns how many parts it turned and joined, how many duplicate lines and overlapping stretches it took away, the ids of the paths that went, and left: how many lines still lie on others after it, which is 0 when it is done (with check, how many lie on others now).",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of paths or of their groups; all paths unless given",
        ),
      tolerance: mm(
        "How near two lines lie that they count as one, 0.05 unless given",
      )
        .positive()
        .max(5)
        .optional(),
      check: z
        .boolean()
        .optional()
        .describe("Whether it only says what it would do, false unless given"),
    },
    readOnly: false,
    run: async (workspace, { ids, tolerance, check }) => {
      const work = workspace.work ?? inlineWork;
      const asked = (document: Document) => ({
        document: leanDocument(document),
        ids: ids && idsOf(document, ids),
        tolerance,
      });
      if (check) {
        const found = await work.run(
          "pathTrouble",
          asked(workspace.history.document),
        );
        return {
          changed: false,
          ...found,
          left: found.duplicates + found.overlaps,
        };
      }
      const { made, named } = await madeFor(workspace, async (document) => {
        const ask = asked(document);
        return { made: await work.run("normalize", ask), named: ask.ids };
      });
      if (!made) {
        return {
          changed: false,
          turned: 0,
          joined: 0,
          duplicates: 0,
          overlaps: 0,
          removed: [],
          left: 0,
        };
      }
      step(workspace, made.label, made.operations);
      // Looked at again right after, so that the chat knows no line lies on another.
      const after = workspace.history.document;
      const left = await work.run("pathTrouble", {
        document: leanDocument(after),
        ids: named?.filter((id) => after.objects[id]),
        tolerance,
      });
      return {
        changed: true,
        ...made.done,
        removed: made.removed,
        left: left.duplicates + left.overlaps,
      };
    },
  }),
  tool({
    name: "round_corners",
    title: "Round corners",
    description:
      "Rounds the sharp corners of the paths named by ids or names by a radius in mm, as arcs, between lines and between curves alike, all in one step: with side inner only those that point into the material, such as the pointed ends inside traced letters as of an e, an a or an l; with side outer only those that point out of it; with at only the corner nearest each point. A radius that the sides can't hold shrinks to fit, and the ends of open paths stay. A polygon or a star becomes a plain path. Returns the ids that changed and how many corners it rounded.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      radius: mm("The radius of the corners").positive(),
      side: z
        .enum(CORNER_SIDES)
        .optional()
        .describe(
          "Which corners: all unless given, inner for those that point into the material, outer for those that point out of it",
        ),
      at: z
        .array(z.object({ x: mm("Across"), y: mm("Down") }))
        .min(1)
        .optional()
        .describe(
          "Points on the artboard in mm: rounds only the corner nearest each",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, radius, side, at }) => {
      const document = workspace.history.document;
      const made = roundEdit(document, idsOf(document, ids), radius, {
        side,
        near: at?.map(({ x, y }) => [x, y] as const),
      });
      if (!made) {
        throw new DocumentError(
          "Nothing would change: none of these is a path with such a sharp corner.",
        );
      }
      step(workspace, made.label, made.operations);
      return {
        changed: made.operations.map(
          (operation) => (operation as { id: string }).id,
        ),
        rounded: made.rounded,
      };
    },
  }),
  tool({
    name: "break_apart",
    title: "Break apart",
    description:
      "Breaks each path or text named by ids or names that has several parts (subpaths, as a compound path has them) into one path for each part, in its place, such as the letters of a text or the pieces of a traced picture; a part inside another, as the hole of an O, stays with it, unless holes is true, which makes each hole a path of its own too. Returns the ids of the pieces.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      holes: z
        .boolean()
        .optional()
        .describe(
          "Whether each hole becomes a path of its own too, rather than staying with the part around it",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, holes }) => {
      const document = workspace.history.document;
      const made = breakApartEdit(document, idsOf(document, ids), holes);
      if (!made) {
        throw new DocumentError(
          `Nothing would change: none of these has several parts${holes ? "" : " beside each other; with holes true, each hole becomes a path of its own"}.`,
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return listedIds("ids", made.ids);
    },
  }),
  tool({
    name: "fill_holes",
    title: "Fill holes",
    description:
      "Fills the holes of paths and texts named by ids or names, or by a group: takes away the parts that lie inside another part, such as the inside of an outlined star, the opening of a ring or the counter of an O, so that the shape is solid there; what lies inside a hole goes with it. All holes, or only the hole around each point of at, or those smaller than an area in mm² (below). A text becomes a path. Returns the ids of the paths and how many holes were filled.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      at: z
        .array(z.object({ x: mm("Across"), y: mm("Down") }))
        .min(1)
        .optional()
        .describe(
          "Points on the artboard in mm: fills the smallest hole around each",
        ),
      below: z
        .number()
        .positive()
        .optional()
        .describe(
          "An area in mm² on the artboard: fills the holes that enclose less",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, at, below }) => {
      const document = workspace.history.document;
      const parts = idsOf(document, ids);
      const pick = { at: at?.map(({ x, y }) => [x, y] as const), below };
      const made = fillHolesEdit(document, parts, pick);
      if (!made) {
        throw new DocumentError(
          missedParts(partAreas(document, parts, true), true, pick),
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { ids: made.ids, filled: made.parts };
    },
  }),
  tool({
    name: "remove_subpaths",
    title: "Remove parts of paths",
    description:
      "Removes parts (subpaths) of paths and texts named by ids or names, or by a group: the part at each point of at (the smallest closed part around it, else an open line within 1 mm), and the closed parts smaller than an area in mm² (below), holes or not, such as the specks that a traced picture leaves; what lies inside a part goes with it. A path of which nothing is left goes; a text becomes a path. Returns the ids of the paths left and how many parts went.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      at: z
        .array(z.object({ x: mm("Across"), y: mm("Down") }))
        .min(1)
        .optional()
        .describe("Points on the artboard in mm: removes the part at each"),
      below: z
        .number()
        .positive()
        .optional()
        .describe(
          "An area in mm² on the artboard: removes the closed parts that enclose less",
        ),
    },
    readOnly: false,
    run: (workspace, { ids, at, below }) => {
      if (at === undefined && below === undefined) {
        throw new DocumentError(
          "Say which parts go: points (at), an area (below), or both.",
        );
      }
      const document = workspace.history.document;
      const parts = idsOf(document, ids);
      const pick = { at: at?.map(({ x, y }) => [x, y] as const), below };
      const made = removeSubpathsEdit(document, parts, pick);
      if (!made) {
        throw new DocumentError(
          missedParts(partAreas(document, parts), false, pick),
        );
      }
      step(workspace, made.edit.label, made.edit.operations);
      return { ids: made.ids, removed: made.parts };
    },
  }),
  tool({
    name: "combine_shapes",
    title: "Combine shapes",
    description:
      "Combines two shapes or more, named by ids or names, into one path: union, subtract (the shapes above from the bottom one), intersect or exclude. The path is the bottom shape changed: it keeps its id, name, group, place, layer, style and process, so that what named it before still finds it; a group that only the other shapes were in goes with them. Many detailed shapes, such as the outline of a plane, take the window up to minutes, which the user watches on the canvas: give them all in one call and wait for its answer. Returns its id and its box in mm.",
    input: {
      ids: z.array(z.string()).min(2).describe(GROUPED),
      op: z.enum(["union", "subtract", "intersect", "exclude"]),
    },
    readOnly: false,
    run: (workspace, { ids, op }) =>
      geometryStep(workspace, { kind: "combine", ids, op }),
  }),
  tool({
    name: "add_contour",
    title: "Add a contour at a distance",
    description: `Adds the contour at a distance around each shape, named by ids or names, right above it, without a fill, with round corners: outside for a positive distance, such as the cut line around a sticker, inside for a negative one. A picture's contour follows what it shows. ${HOLES} Returns the ids of the contours and the box of them all in mm, and with holes true how many holes the contours have.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      distance: z
        .number()
        .describe(
          "The distance in mm: outside where positive, inside where negative",
        ),
      holes: holesInput,
    },
    readOnly: false,
    run: async (workspace, { ids, distance, holes }) => {
      const made = await geometryStep(workspace, {
        kind: "contour",
        ids,
        distance,
        ...(holes === undefined ? {} : { holes }),
      });
      return holes === true
        ? {
            ...made,
            holes: partAreas(workspace.history.document, made.added, true)
              .length,
          }
        : made;
    },
  }),
  tool({
    name: "trace_picture",
    title: "Trace a picture",
    description:
      "Traces a picture (PNG or JPEG), named by its id or name, into a drawing of its dark shapes: the pixels below a threshold of grey become filled paths with their holes, right above the picture, at 10 dots per mm, specks left out, to cut or engrave as vectors. With colors, it traces the picture in at most that many colours instead, one filled path of each colour but the paper, white or as a photo shows it, for a color cutter or for engraving each colour as its own layer; the soft edges between two colours belong to them, not to a colour of their own. Returns the id of the drawing, and the ids of all for colours.",
    input: {
      id: z.string(),
      threshold: z.number().min(0).max(255).optional().describe(DARK_BELOW),
      specks: SPECKS,
      colors: z
        .number()
        .int()
        .min(MIN_TRACE_COLORS)
        .max(MAX_TRACE_COLORS)
        .optional()
        .describe(
          "Trace in at most this many colours instead of the dark shapes",
        ),
    },
    readOnly: false,
    run: async (workspace, { id, threshold, specks, colors }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture is traced.`,
        );
      }
      const { added } = await geometryStep(
        workspace,
        {
          kind: "trace",
          ids: [picture.id],
          threshold: threshold ?? null,
          ...(specks === undefined ? {} : { speck: specks }),
          ...(colors ? { colors } : {}),
        },
        colors
          ? `Nothing in ${picture.name} shows but white paper to trace.`
          : `Nothing in ${picture.name} is dark enough to trace; try a higher threshold.`,
      );
      const warning = await stairsWarning(workspace, picture, added);
      return {
        ...(colors ? { id: added[0], ids: added } : { id: added[0] }),
        ...(warning ? { warning } : {}),
      };
    },
  }),
  tool({
    name: "make_layered_picture",
    title: "Make a layered picture",
    description:
      "Makes a picture, named by its id or name, into a layered picture (Schichtbild): sheets of plywood to cut and stack, the lowest a full plate, each higher one cutting away more of what is dark, so that the dark parts lie deep and the light ones stand high. Each sheet is one outline to cut in a common frame, grouped with its number, engraved small in a corner of the frame, which the next sheet covers, so that the top one has none; the sheets lie side by side below the picture, in rows across the artboard, and the picture stays. The layers come from even steps of brightness (levels) or from the picture's own tones (tones), as trace_picture finds colours. Needs the window. Returns the ids of the sheets' groups, from the bottom up.",
    input: {
      id: z.string(),
      layers: z
        .number()
        .int()
        .min(LAYERED_LIMITS.count[0])
        .max(LAYERED_LIMITS.count[1])
        .optional()
        .describe(`How many sheets, ${LAYERED_DEFAULTS.count} unless given`),
      mode: z
        .enum(LAYERED_MODES)
        .optional()
        .describe(
          "levels: even steps of brightness, unless given; tones: the picture's own tones",
        ),
      frame: mm("How wide the frame around the picture is on each sheet")
        .min(LAYERED_LIMITS.frame[0])
        .max(LAYERED_LIMITS.frame[1])
        .optional(),
    },
    readOnly: false,
    run: async (workspace, { id, layers, mode, frame }) => {
      const document = workspace.history.document;
      const picture = document.objects[objectId(document, id)] as DrawObject;
      if (picture.kind !== "image") {
        throw new DocumentError(
          `${picture.name} is no picture; only a picture makes layers.`,
        );
      }
      const { added } = await geometryStep(
        workspace,
        {
          kind: "layered",
          ids: [picture.id],
          count: layers ?? LAYERED_DEFAULTS.count,
          mode: mode ?? LAYERED_DEFAULTS.mode,
          frame: frame ?? LAYERED_DEFAULTS.frame,
        },
        `${picture.name} has one tone only, which makes no layers.`,
      );
      // Each sheet is a group of its outline and, but for the top one, its number.
      const after = workspace.history.document;
      return {
        ids: [
          ...new Set(
            added.map((each) => (after.objects[each] as DrawObject).group),
          ),
        ],
      };
    },
  }),
];

export const STROKE_TOOLS: readonly Tool[] = [
  tool({
    name: "outline_stroke",
    title: "Outline the stroke",
    description:
      "Turns the stroke of each shape, named by ids or names, into the area that it covers: a filled path in the colour of the stroke, without one, in the place of the shape, as a laser cuts or engraves a line of a width. Returns the ids of the new paths and the box of them all in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
    },
    readOnly: false,
    run: (workspace, { ids }) =>
      geometryStep(workspace, { kind: "stroke", ids }),
  }),
];
