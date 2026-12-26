/**
 * The tools that add, change, move and remove single objects.
 */

import { z } from "zod";
import { boxOf } from "../../shared/document/check.ts";
import { firstFreeName } from "../../shared/document/free-name.ts";
import {
  type Generator,
  generatorPath,
  generatorProblem,
  MAX_CORNERS,
} from "../../shared/document/generator.ts";
import {
  boxOfIds,
  boxReport,
  LISTED_BOXES,
} from "../../shared/document/measure.ts";
import {
  DEFAULT_STYLE,
  DocumentError,
  type DrawObject,
  newId,
  type Style,
} from "../../shared/document/model.ts";
import { namersOf } from "../../shared/document/named-ids.ts";
import {
  apply,
  applyAll,
  type ObjectPatch,
  type Operation,
} from "../../shared/document/operations.ts";
import {
  FORMULA_KEYS,
  type FormulaKey,
  formulaEdit,
} from "../../shared/document/parametric.ts";
import { emptiedGroups, namedOf } from "../../shared/document/refs.ts";
import {
  ANCHORS,
  placeEdit,
  reshapeEdit,
  reshapeReport,
} from "../../shared/document/scale.ts";
import { paintFor } from "../../shared/document/single-line.ts";
import { bringSlotsEdit } from "../../shared/document/slots-to-board.ts";
import { layoutOf, sizeForCaps } from "../../shared/document/text.ts";
import { buildThickness } from "../solidcraft/build.ts";
import { libraryOf } from "./material-help.ts";
import { LISTED_IDS, listedIds } from "./reading.ts";
import {
  capHeight,
  gradientOf,
  painted,
  process,
  shapeStyle,
  textLayout,
} from "./style-input.ts";
import {
  boxAfter,
  checkFreeName,
  definedOf,
  fontFamily,
  fontFor,
  GROUPED,
  idsOf,
  layerNamed,
  mm,
  noLocked,
  outlineOf,
  step,
  targetLayer,
  then,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The numbers of a scale that keeps the slots, as scale_keeping_slots and transform_objects take them. */
const keepSlotsInput = {
  scale: z
    .number()
    .positive()
    .optional()
    .describe("The factor of the size, such as 0.5 for half as large"),
  width: mm("The width of the box of what they draw after it")
    .positive()
    .optional(),
  height: mm("The height of the box of what they draw after it")
    .positive()
    .optional(),
  thickness: mm(
    "The thickness of the material that the slots take; that of the drawing's material unless given",
  )
    .positive()
    .optional(),
  fit: mm(
    "How much wider than the material every slot becomes; each slot keeps its own width unless given",
  ).optional(),
  from: mm(
    "How wide the slots are now, for a kit drawn for another thickness: every slot and tab of that width comes to the thickness, and no size is needed",
  )
    .positive()
    .optional(),
  about: z
    .enum(ANCHORS)
    .optional()
    .describe(
      "The point of the box that stays where it is, centre unless given",
    ),
  each: z
    .boolean()
    .optional()
    .describe(
      "Whether each object or group changes on its own, about its own box; false unless given",
    ),
};

/** The step of a scale that keeps the slots, and its answer. */
function keepSlotsStep(
  workspace: Workspace,
  ids: readonly string[],
  wanted: KeepSlotsWanted,
) {
  const document = workspace.history.document;
  const { thickness, ...reshape } = wanted;
  const t = thickness ?? buildThickness(document, libraryOf(workspace));
  if (t === null) {
    throw new DocumentError(
      "The drawing has no material that says the thickness that the slots take: give the thickness.",
    );
  }
  const done = bringSlotsEdit(document, idsOf(document, ids), {
    ...reshape,
    thickness: t,
  });
  return {
    ...reshapeReport(step(workspace, done.label, [...done.operations]), done),
    thickness: t,
    slots: done.slots,
    tabs: done.tabs,
    ...(done.numbers.length > 0
      ? {
          stayed: done.numbers,
          note: "These draw their slots from their own thickness: change it with update_box or update_mechanism.",
        }
      : {}),
  };
}

/** What a scale that keeps the slots takes, besides the objects. */
interface KeepSlotsWanted {
  readonly scale?: number | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly diameter?: number | undefined;
  readonly thickness?: number | undefined;
  readonly fit?: number | undefined;
  readonly from?: number | undefined;
  readonly about?: (typeof ANCHORS)[number] | undefined;
  readonly each?: boolean | undefined;
}

/** The paint that update_object gives. */
interface Paint {
  readonly fill: string | null | undefined;
  readonly stroke: string | null | undefined;
  readonly strokeWidth: number | undefined;
  readonly shade: Parameters<typeof gradientOf>[0] | undefined;
}

/** A style with the paint given; undefined where the call gives none. */
function restyled(style: Style, paint: Paint): Style | undefined {
  const { fill, stroke, strokeWidth, shade } = paint;
  if (
    fill === undefined &&
    stroke === undefined &&
    strokeWidth === undefined &&
    shade === undefined
  ) {
    return undefined;
  }
  // A fill colour takes the place of a gradient, unless the call gives one.
  const next =
    shade === undefined
      ? fill === undefined
        ? style.gradient
        : null
      : gradientOf(shade);
  return {
    fill: next
      ? (next.stops[0]?.color as string)
      : fill === undefined
        ? style.fill
        : fill,
    stroke: stroke === undefined ? style.stroke : stroke,
    strokeWidth: strokeWidth ?? style.strokeWidth,
    ...(next === undefined ? {} : { gradient: next }),
  };
}

/** The fields of update_object that change one object at a time, which a change of several refuses. */
const ONE_AT_A_TIME = [
  "x",
  "y",
  "rotation",
  "d",
  "formulas",
  "text",
  "fontSize",
  "capHeight",
  "fontFamily",
  "letterSpacing",
  "lineHeight",
  "align",
  "arc",
  // reserve_area keeps several objects free at once.
  "reserved",
] as const;

/** The fields of update_object that only some kinds of object have, and those kinds. */
const KIND_FIELDS = {
  cornerRadius: ["rect"],
  radiusX: ["ellipse"],
  radiusY: ["ellipse"],
  tabs: ["rect", "ellipse", "path", "text"],
} as const satisfies Record<string, readonly DrawObject["kind"][]>;

/**
 * update_object for several objects, a group or a layer, as one step: the box of them
 * all placed and sized as one, the rest of the change to each that has it; a locked
 * object keeps all but its lock.
 */
function updateMany(
  workspace: Workspace,
  refs: readonly string[],
  args: Record<string, unknown> & {
    readonly left?: number | undefined;
    readonly top?: number | undefined;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly name?: string | undefined;
    readonly locked?: boolean | undefined;
  },
) {
  const document = workspace.history.document;
  const named = refs.map((ref) => namedOf(document, ref, { layers: true }));
  const members = [...new Set(named.flatMap((each) => each.ids))];
  const one = ONE_AT_A_TIME.filter((key) => args[key] !== undefined);
  if (one.length > 0) {
    throw new DocumentError(
      `${one.join(", ")} change one object at a time: give the id of each in a call of its own.`,
    );
  }
  const group =
    named.length === 1 && named.every((each) => each.kind === "group")
      ? (named[0] as (typeof named)[number])
      : null;
  if (args.name !== undefined && !group) {
    throw new DocumentError(
      "A name belongs to one object or one group: name a group alone to rename it, or an object by its id; update_layer renames a layer.",
    );
  }
  if (members.length === 0) {
    throw new DocumentError(
      `${named.map((each) => each.name).join(", ")} has no objects.`,
    );
  }
  // What was locked keeps all but its lock, unless the call unlocks it.
  const { locked } = args;
  const kept = (id: string) =>
    locked !== false && (document.objects[id] as DrawObject).locked === true;
  const open = members.filter((id) => !kept(id));
  const operations: Operation[] = [];
  // The document after them, worked out once where the size or the place needs it: a
  // document after each of them took 16 s for a layer of 9,000 objects.
  const changedSoFar = () => applyAll(document, operations).document;
  if (group && args.name !== undefined) {
    checkFreeName(document, args.name, group.id);
    operations.push({
      type: "update-group",
      id: group.id,
      patch: { name: args.name },
    });
  }
  const skipped: Record<string, string[]> = {};
  for (const id of members) {
    const object = document.objects[id] as DrawObject;
    const patch: Record<string, unknown> = {};
    if (locked !== undefined) {
      patch.locked = locked;
    }
    if (!kept(id)) {
      for (const key of ["process", "helper"] as const) {
        if (args[key] !== undefined) {
          patch[key] = args[key];
        }
      }
      for (const [key, kinds] of Object.entries(KIND_FIELDS)) {
        if (args[key] === undefined) {
          continue;
        }
        if ((kinds as readonly string[]).includes(object.kind)) {
          // Tabs of null are none.
          patch[key] = args[key] ?? undefined;
        } else {
          skipped[key] ??= [];
          skipped[key].push(id);
        }
      }
      const style = restyled(object.style, {
        fill: args.fill as Paint["fill"],
        stroke: args.stroke as Paint["stroke"],
        strokeWidth: args.strokeWidth as Paint["strokeWidth"],
        shade: args.gradient as Paint["shade"],
      });
      if (style) {
        patch.style = style;
      }
    }
    if (Object.keys(patch).length > 0) {
      operations.push({
        type: "update-object",
        id,
        patch: patch as ObjectPatch,
      });
    }
  }
  const { left, top, width, height } = args;
  const placing = left !== undefined || top !== undefined;
  const sizing = width !== undefined || height !== undefined;
  if ((placing || sizing) && open.length === 0) {
    throw new DocumentError(
      "Each of them is locked, so they keep their size and their place; unlock them first.",
    );
  }
  if (sizing) {
    operations.push(
      ...reshapeEdit(changedSoFar(), open, {
        width,
        height,
        about: "top-left",
      }).operations,
    );
  }
  if (placing) {
    operations.push(...placeEdit(changedSoFar(), open, left, top));
  }
  if (operations.length === 0) {
    throw new DocumentError(
      "Nothing would change: the fields given fit none of the objects that aren't locked.",
    );
  }
  const label =
    named.length === 1
      ? (named[0] as { name: string }).name
      : `${members.length} objects`;
  const after = step(workspace, `Change ${label}`, operations);
  const box = boxOfIds(after, members);
  const others = members.filter(kept);
  return {
    ...listedIds("ids", members),
    changed: Object.keys(args).filter(
      (key) => key !== "id" && key !== "ids" && args[key] !== undefined,
    ),
    ...(Object.keys(skipped).length > 0 ? { skipped } : {}),
    ...(others.length > 0 ? { locked: others } : {}),
    ...(box ? { box: boxReport(box) } : {}),
  };
}

export const OBJECT_TOOLS: readonly Tool[] = [
  tool({
    name: "add_shape",
    title: "Add a shape",
    description:
      "Adds a rectangle (from its top left corner at x, y), an ellipse (around its centre at x, y), a path (SVG path data in mm, moved by x, y), or a parametric polygon (sides, radius) or star (points, outer, inner), centred at x, y, or a living hinge (slits of slit, bridge and spacing that fill width by height from the top left corner at x, y), which keeps its numbers, to a layer, by default the top one that is neither locked nor hidden. Returns its id, its layer and the box of what it draws: x, y, width and height in mm; and its name where another object or group had the one given, which then takes a number, as names are aliases, one each.",
    input: {
      kind: z.enum(["rect", "ellipse", "path", "polygon", "star", "hinge"]),
      slit: mm("How long a slit of a hinge is").positive().optional(),
      bridge: mm("How much material stays between two slits of a hinge")
        .positive()
        .optional(),
      spacing: mm("How far the columns of slits of a hinge lie apart")
        .positive()
        .optional(),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The corners of a polygon"),
      points: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The points of a star"),
      radius: mm("The radius of the corners of a polygon")
        .positive()
        .optional(),
      outer: mm("The radius of the points of a star").positive().optional(),
      inner: mm("The radius of the inner corners of a star")
        .positive()
        .optional(),
      x: mm("The horizontal position"),
      y: mm("The vertical position"),
      width: mm("The width of a rectangle").positive().optional(),
      height: mm("The height of a rectangle").positive().optional(),
      cornerRadius: mm("The corner radius of a rectangle")
        .nonnegative()
        .optional(),
      radiusX: mm("The horizontal radius of an ellipse").positive().optional(),
      radiusY: mm("The vertical radius of an ellipse").positive().optional(),
      d: z.string().optional().describe("The SVG path data of a path, in mm"),
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const document = workspace.history.document;
      const id = newId(document, args.kind);
      // Ten holes that a call names Hole become Hole, Hole 2 and on: a later call by a
      // name that two had was refused.
      const name = args.name ? firstFreeName(document, args.name) : id;
      const common = {
        id,
        name,
        transform: [1, 0, 0, 1, args.x, args.y] as const,
        style: painted(DEFAULT_STYLE, args),
        process: null,
      };
      const missing = (what: string) =>
        new DocumentError(`A ${args.kind} needs ${what}.`);
      // Its numbers are checked first: the outline of millions of slits took seconds.
      const drawnFrom = (generator: Generator): DrawObject => {
        const problem = generatorProblem(generator);
        if (problem) {
          throw new DocumentError(
            `The ${generator.type} is wrong: ${problem}.`,
          );
        }
        return {
          ...common,
          kind: "path",
          d: generatorPath(generator),
          generator,
        };
      };
      let object: DrawObject;
      if (args.kind === "rect") {
        if (args.width === undefined || args.height === undefined) {
          throw missing("width and height");
        }
        object = {
          ...common,
          kind: "rect",
          width: args.width,
          height: args.height,
          cornerRadius: args.cornerRadius ?? 0,
        };
      } else if (args.kind === "ellipse") {
        if (args.radiusX === undefined || args.radiusY === undefined) {
          throw missing("radiusX and radiusY");
        }
        object = {
          ...common,
          kind: "ellipse",
          radiusX: args.radiusX,
          radiusY: args.radiusY,
        };
      } else if (args.kind === "hinge") {
        // A living hinge fills its area from x, y with columns of slits, which are cut
        // whatever their layer does, in the red of cutting, as from the + menu.
        object = {
          ...drawnFrom({
            type: "hinge",
            width: args.width ?? 50,
            height: args.height ?? 40,
            slit: args.slit ?? 15,
            bridge: args.bridge ?? 3,
            spacing: args.spacing ?? 2,
          }),
          style: painted({ ...DEFAULT_STYLE, stroke: "#e03131" }, args),
          process: "cut",
        };
      } else if (args.kind === "polygon" || args.kind === "star") {
        // A parametric shape keeps the numbers it is drawn from, centred on x, y.
        object = drawnFrom(
          args.kind === "polygon"
            ? {
                type: "polygon",
                sides: args.sides ?? 6,
                radius: args.radius ?? 20,
              }
            : {
                type: "star",
                points: args.points ?? 5,
                outer: args.outer ?? 20,
                inner: args.inner ?? 8,
              },
        );
      } else {
        if (args.d === undefined) {
          throw missing("its path data d");
        }
        object = { ...common, kind: "path", d: args.d };
      }
      const layer = targetLayer(document, args.layer, args.kind === "hinge");
      const index = layerNamed(document, layer).objects.length;
      const after = step(workspace, `Add ${object.name}`, [
        { type: "add-object", object, layer, index },
      ]);
      return {
        id,
        layer,
        ...(args.name && name !== args.name ? { name } : {}),
        ...boxAfter(after, [id]),
      };
    },
  }),
  tool({
    name: "update_object",
    title: "Change an object",
    description:
      "Changes the place, the size, the turn, the path, the style (fill, stroke, gradient), the name or the process of an object, which the call names by its id or its name. left and top place the box of what it draws; x and y move the origin of its transform instead, which is the top left corner of a rectangle or a picture, the middle of an ellipse and the origin of the points of a path or a text. width and height size the box of what it draws, for every kind: a rectangle changes that side alone, any other object given one alone keeps its proportions, and a path, an ellipse or a text is scaled from the top left corner of its box; transform_objects scales by a factor or a diameter, mirrors and turns. rotation turns any object to an angle about the middle of its box. A name is an alias that no other object or group has. A process of null takes that of its layer. With ids, or an id of a group or a layer, the change goes to all their objects as one step: left, top, width and height to the box of them all, which scales as one; the style, the process, whether locked or a helper and the tabs to each, the corner radius to each rectangle and the radii to each ellipse, which the answer names as skipped for the others; a name renames a group; a locked object keeps all but its lock, unless the call unlocks it: named alone, the change is refused, and among several, the answer names it. Returns what changed and the box after it.",
    input: {
      id: z
        .string()
        .optional()
        .describe(
          "The id or the name of the object; of a group or a layer, all its objects change",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Ids or names of objects, groups or layers, all of whose objects change as one step, in place of id",
        ),
      x: mm(
        "Where the origin of its transform goes across: the left edge of a rectangle or a picture, the middle of an ellipse, the origin of a path or a text",
      ).optional(),
      y: mm("Where the origin of its transform goes down, as x").optional(),
      left: mm(
        "Where the left edge of the box of what it draws goes",
      ).optional(),
      top: mm("Where the top edge of the box of what it draws goes").optional(),
      width: mm(
        "The width of the box of what it draws; a rectangle's own width",
      )
        .positive()
        .optional(),
      height: mm(
        "The height of the box of what it draws; a rectangle's own height",
      )
        .positive()
        .optional(),
      rotation: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe(
          "The angle in degrees, clockwise on the screen, that the object turns to about the middle of its box; 0 is upright",
        ),
      cornerRadius: mm("The corner radius of a rectangle")
        .nonnegative()
        .optional(),
      radiusX: mm("The horizontal radius of an ellipse").positive().optional(),
      radiusY: mm("The vertical radius of an ellipse").positive().optional(),
      d: z.string().optional(),
      name: z.string().optional(),
      text: z.string().optional().describe("The words of a text"),
      formulas: z
        .partialRecord(z.enum(FORMULA_KEYS), z.string().nullable())
        .optional()
        .describe(
          'Formulas of fields, which the object keeps and computes again when a parameter changes: x, y (the box), width, height, cornerRadius, strokeWidth, and the numbers of a parametric shape or part (sides, radius, points, outer, inner, slotLength, slotWidth, teeth, module, diameter and the others of add_part; a count is rounded), which draw its outline again, such as {"width": "length - 2*thickness"} or {"slotLength": "travel + 6"}; null takes a formula away',
        ),
      fontSize: mm("The size of the font of a text").positive().optional(),
      capHeight,
      fontFamily,
      ...textLayout,
      locked: z
        .boolean()
        .optional()
        .describe(
          "Whether the canvas leaves the object alone, as a material outline",
        ),
      helper: z
        .boolean()
        .optional()
        .describe(
          "Whether the object only helps to draw, such as a line to measure from: it stays in the project, but no export, length of the cuts or check takes it",
        ),
      reserved: z
        .boolean()
        .optional()
        .describe(
          "Whether the object keeps an area of the material free, such as a clamp, a hole of the board or a place for a later part: it becomes a helper that is never lasered, and the check and the nesting treat what it covers as taken; false makes it a plain helper",
        ),
      tabs: z
        .object({
          count: z.number().int().min(1).max(100),
          width: mm("How wide each gap is").positive(),
        })
        .nullable()
        .optional()
        .describe(
          "Holding tabs: gaps in the cut of the closed outlines of a shape that keep it in the material, spread evenly; an outline too short for its gaps, such as a small hole, stays whole; null takes them away",
        ),
      process: process
        .nullable()
        .optional()
        .describe(
          "What the machine does with it in place of what its layer does, null for that: cut, score, engrave-vector, engrave-raster, print-and-cut or none. The power, the speed and the kerf of a layer hold for its own work alone: a part to cut out takes those of the layer that cuts with move_objects",
        ),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const document = workspace.history.document;
      if ((args.id === undefined) === (args.ids === undefined)) {
        throw new DocumentError("Give id for one object, or ids for several.");
      }
      const named =
        args.id === undefined
          ? null
          : namedOf(document, args.id, { layers: true });
      // Several objects, a group or a layer change as one step.
      if (named === null || named.kind !== "object") {
        return updateMany(workspace, args.ids ?? [args.id as string], args);
      }
      const {
        x,
        y,
        left,
        top,
        rotation,
        fill,
        stroke,
        strokeWidth,
        gradient: shade,
        capHeight: caps,
        reserved,
        id: _id,
        ids: _ids,
        ...rest
      } = args;
      const object = document.objects[named.id] as DrawObject;
      // A locked object keeps all but its lock, unless the call unlocks it.
      const changes = Object.keys(definedOf(args)).some(
        (key) => key !== "id" && key !== "locked",
      );
      if (changes && args.locked !== false) {
        noLocked(document, [object.id]);
      }
      // An area kept free is a helper; an object that is no helper keeps nothing free.
      if (reserved === true) {
        if (rest.helper === false) {
          throw new DocumentError(
            "An area kept free is a helper: it can't be reserved and no helper at once.",
          );
        }
        rest.helper = true;
      }
      // A path, an ellipse or a text is scaled by the box of what it draws.
      const scaled =
        object.kind === "rect" || object.kind === "image"
          ? null
          : { width: rest.width, height: rest.height };
      if (scaled) {
        rest.width = undefined;
        rest.height = undefined;
      }
      if (caps !== undefined && object.kind !== "text") {
        throw new DocumentError(
          `${object.name} is no text: only a text has capitals.`,
        );
      }
      // A picture given one side keeps its proportions.
      if (
        object.kind === "image" &&
        (rest.width === undefined) !== (rest.height === undefined)
      ) {
        const ratio = object.height / object.width;
        if (rest.width === undefined) {
          rest.width = (rest.height as number) / ratio;
        } else {
          rest.height = rest.width * ratio;
        }
      }
      if (rest.name !== undefined) {
        checkFreeName(document, rest.name, object.id);
      }
      const patch: Record<string, unknown> = Object.fromEntries(
        Object.entries(rest).filter(([, value]) => value !== undefined),
      );
      // Tabs of null are none.
      if (rest.tabs === null) {
        patch.tabs = undefined;
      }
      // Drawn anew, a parametric shape or a code is a plain path from then on, as one whose
      // points the user moved, and the constraints of its old points no longer hold.
      if (rest.d !== undefined && object.kind === "path") {
        for (const key of ["generator", "code", "constraints"] as const) {
          if (object[key] !== undefined) {
            patch[key] = undefined;
          }
        }
      }
      if (reserved === true) {
        patch.reserved = true;
      } else if (
        object.reserved !== undefined &&
        (reserved === false || rest.helper === false)
      ) {
        patch.reserved = undefined;
      }
      // The rest of the change, once a text has its outline.
      const finish = () => {
        if (x !== undefined || y !== undefined) {
          const [a, b, c, d, e, f] = object.transform;
          patch.transform = [a, b, c, d, x ?? e, y ?? f];
        }
        if (rotation !== undefined) {
          // Turned by the difference about the middle of its box, as it is then, with its
          // new words or outline too.
          const placed = { ...object, ...patch } as DrawObject;
          const [a, b, c, d, e, f] = placed.transform;
          const turn =
            ((rotation - (Math.atan2(b, a) * 180) / Math.PI) * Math.PI) / 180;
          const box = boxOf(placed);
          if (box) {
            const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            const [me, mf] = [
              cx - cos * cx + sin * cy,
              cy - sin * cx - cos * cy,
            ];
            patch.transform = [
              cos * a - sin * b,
              sin * a + cos * b,
              cos * c - sin * d,
              sin * c + cos * d,
              cos * e - sin * f + me,
              sin * e + cos * f + mf,
            ].map((value) => Math.round(value * 1e9) / 1e9 + 0);
          }
        }
        // From the paint that a new font asks for, as single lines take no fill.
        const drawn = (patch.style as Style | undefined) ?? object.style;
        const style = restyled(drawn, {
          fill,
          stroke,
          strokeWidth,
          shade,
        });
        if (style) {
          patch.style = style;
        }
        const { formulas, ...plain } = patch as Record<string, unknown> & {
          formulas?: Record<FormulaKey, string | null>;
        };
        let running = document;
        const operations: Operation[] = [];
        const run = (operation: Operation) => {
          running = apply(running, operation).document;
          operations.push(operation);
        };
        if (Object.keys(plain).length > 0) {
          run({
            type: "update-object",
            id: object.id,
            patch: plain as ObjectPatch,
          });
        }
        const changed = Object.keys(patch);
        if (scaled && (scaled.width ?? scaled.height) !== undefined) {
          reshapeEdit(running, [object.id], {
            ...scaled,
            about: "top-left",
          }).operations.forEach(run);
          changed.push(
            ...(["width", "height"] as const).filter(
              (key) => scaled[key] !== undefined,
            ),
          );
        }
        if (left !== undefined || top !== undefined) {
          placeEdit(running, [object.id], left, top).forEach(run);
          changed.push(
            ...(left === undefined ? [] : ["left"]),
            ...(top === undefined ? [] : ["top"]),
          );
        }
        for (const [key, formula] of Object.entries(formulas ?? {})) {
          const edit = formulaEdit(
            running,
            [object.id],
            key as FormulaKey,
            formula,
          );
          if (typeof edit === "string") {
            throw new DocumentError(edit);
          }
          edit.operations.forEach(run);
        }
        const after = step(workspace, `Change ${object.name}`, operations);
        const box = boxOfIds(after, [object.id]);
        return {
          id: object.id,
          changed,
          ...(box ? { box: boxReport(box) } : {}),
        };
      };
      // Other words, size, layout or font give a text its outline anew, in its font.
      if (
        object.kind === "text" &&
        (rest.text !== undefined ||
          rest.fontSize !== undefined ||
          caps !== undefined ||
          rest.letterSpacing !== undefined ||
          rest.lineHeight !== undefined ||
          rest.align !== undefined ||
          rest.arc !== undefined ||
          rest.fontFamily !== undefined)
      ) {
        const text = object;
        return then(
          fontFor(workspace, document, rest.fontFamily ?? text.fontFamily),
          (font) => {
            if (caps !== undefined) {
              patch.fontSize = sizeForCaps(font, caps);
            }
            // Into a single-line font or out of one, the text is stroked or filled.
            const paint =
              rest.fontFamily === undefined
                ? null
                : paintFor(text.style, text.fontFamily, rest.fontFamily);
            if (paint) {
              patch.style = paint;
            }
            patch.d = outlineOf(
              font,
              rest.text ?? text.text,
              (patch.fontSize as number | undefined) ?? text.fontSize,
              { ...layoutOf(text), ...layoutOf(rest) },
            );
            return finish();
          },
        );
      }
      return finish();
    },
  }),
  tool({
    name: "transform_objects",
    title: "Scale, mirror or turn objects",
    description: `Scales, mirrors or turns objects, groups or the objects of layers, any kind, as one step, about the middle of the box of what they draw unless said. The size: by a factor (scale), or to a width or a height of that box (one alone keeps the proportions, both stretch), or to the diameter of their round part (the circle that fits their largest outline, such as the outer diameter of a bauble without its hanger, as measure finds it). mirror flips them side to side (horizontal), upside down (vertical) or both; rotate turns them by degrees, clockwise on the screen. about keeps a corner or an edge of the box where it is, point a place on the artboard; with each, each object or group changes on its own about its own box, such as several baubles each to 80 mm. A locked object stays as it is. Returns the box of each after it, in mm, and its factors; of more than ${LISTED_BOXES}, those of the first, how many more, and the box of them all (together).`,
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe(
          "Ids or names of objects, of groups or of layers, which stand for all their objects",
        ),
      scale: z
        .number()
        .positive()
        .optional()
        .describe("The factor of the size, such as 2 for twice as large"),
      width: mm("The width of the box of what they draw after it")
        .positive()
        .optional(),
      height: mm("The height of the box of what they draw after it")
        .positive()
        .optional(),
      diameter: mm("The diameter of their round part after it")
        .positive()
        .optional(),
      about: z
        .enum(ANCHORS)
        .optional()
        .describe(
          "The point of the box that stays where it is, centre unless given",
        ),
      point: z
        .object({ x: mm("Across"), y: mm("Down") })
        .optional()
        .describe("A place on the artboard that stays where it is, for all"),
      mirror: z
        .enum(["horizontal", "vertical", "both"])
        .optional()
        .describe("Side to side (horizontal), upside down (vertical) or both"),
      rotate: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe("The degrees to turn by, clockwise on the screen"),
      each: z
        .boolean()
        .optional()
        .describe(
          "Whether each object or group changes on its own, about its own box; false unless given",
        ),
      keep_slots: z
        .boolean()
        .optional()
        .describe(
          "Whether the slots and tabs keep the thickness of the material as the rest scales, as scale_keeping_slots does; with a scale, a width or a height alone",
        ),
      thickness: mm(
        "With keep_slots: the thickness of the material that the slots take; that of the drawing's material unless given",
      )
        .positive()
        .optional(),
      fit: mm(
        "With keep_slots: how much wider than the material every slot becomes",
      ).optional(),
    },
    readOnly: false,
    run: (
      workspace,
      { ids, point, keep_slots, thickness, fit, ...reshape },
    ) => {
      const document = workspace.history.document;
      if (keep_slots) {
        if (
          point !== undefined ||
          reshape.mirror !== undefined ||
          reshape.rotate !== undefined
        ) {
          throw new DocumentError(
            "keep_slots goes with a size alone: mirror, turn or move about a point in a step of its own.",
          );
        }
        return keepSlotsStep(workspace, ids, { ...reshape, thickness, fit });
      }
      const done = reshapeEdit(document, idsOf(document, ids), {
        ...reshape,
        point: point && [point.x, point.y],
      });
      return reshapeReport(
        step(workspace, done.label, [...done.operations]),
        done,
      );
    },
  }),
  tool({
    name: "scale_keeping_slots",
    title: "Scale keeping the slots as wide as the material",
    description:
      "Scales objects, as a plane of slotted plates to half its size, while the slots and tabs of their paths keep the thickness of the material: a slot stays as wide as the material and a tab stands out as far, about its middle line or its base, while everything else scales. With fit, every slot becomes the thickness and the fit wide and every tab stands out by the thickness, as for a new material. For a kit drawn for another thickness, from says how wide its slots are now: every slot of that width, within 0.2 mm, becomes as wide as the material, and every tab stands out by it, without a size, nothing else changing; a slot drawn as a rectangle of its own in a part too, but not a box or a kit of add_mechanism (stayed), which update_box and update_mechanism change. The size: a factor (scale), or a width or a height of the box of what they draw, which keep the proportions; one way only, as slots don't keep both ways. A slot is a pair of straight edges facing each other across about the thickness, the notch of an outline or a hole; a tab a protrusion whose two sides are about as long as the material is thick. A slot drawn as an object of its own just scales. transform_objects with keep_slots does the same. One step that undo takes back. Returns the box of each after it, its factors, and how many slots and tabs kept their width.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe(
          "Ids or names of objects, of groups or of layers, which stand for all their objects",
        ),
      ...keepSlotsInput,
    },
    readOnly: false,
    run: (workspace, { ids, ...wanted }) =>
      keepSlotsStep(workspace, ids, wanted),
  }),
  tool({
    name: "remove_objects",
    title: "Remove objects",
    description:
      "Removes the objects with the ids or names, and groups with all their objects, as one step that undo takes back. Locked ones are refused. Returns their ids, and letGo: the objects that stay and kept to one of them, such as a hole that followed its side, a label in its middle or a text along it, which nothing holds now; move them, tie them anew, or remove them too; and layersGone: the layers of yours that this left empty, which went with them, so name none of them again.",
    input: { ids: z.array(z.string()).min(1).describe(GROUPED) },
    readOnly: false,
    run: (workspace, { ids }) => {
      const document = workspace.history.document;
      const named = ids.map((ref) => namedOf(document, ref, { layers: true }));
      const found = [...new Set(named.flatMap((each) => each.ids))];
      noLocked(document, found);
      const letGo = namersOf(document, found);
      // A group that holds nothing then goes as well, and one named that held nothing.
      const hollow = named.flatMap((each) =>
        each.kind === "group" && each.ids.length === 0 ? [each.id] : [],
      );
      const after = step(workspace, `Remove ${found.length} object(s)`, [
        ...found.map((id): Operation => ({ type: "remove-object", id })),
        ...[...new Set([...emptiedGroups(document, found), ...hollow])].map(
          (id): Operation => ({ type: "remove-group", id }),
        ),
      ]);
      const layersGone = document.layers
        .filter(({ id }) => !after.layers.some((layer) => layer.id === id))
        .map(({ id }) => id);
      return {
        ...listedIds("removed", found),
        ...(letGo.length > 0 ? { letGo: letGo.slice(0, LISTED_IDS) } : {}),
        ...(layersGone.length > 0 ? { layersGone } : {}),
      };
    },
  }),
];
