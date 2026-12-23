/**
 * The tools that keep objects in relation to others: sides that follow, centres, and texts
 * along a curve.
 */

import { z } from "zod";
import {
  alongEdit,
  straightLayout,
  takenArc,
} from "../../shared/document/along.ts";
import { boxOf } from "../../shared/document/check.ts";
import {
  CONSTRAINT_KINDS,
  constrainEdit,
  pairs,
  pathConstraints,
  pathFreedom,
  relates,
  unconstrainEdit,
} from "../../shared/document/constraints.ts";
import { centrePoint, followPoint } from "../../shared/document/follow.ts";
import {
  DocumentError,
  type DrawObject,
  MAX_CENTRE_DISTANCE,
  MAX_FOLLOW_OFFSET,
  type Path,
} from "../../shared/document/model.ts";
import { type Draft, parsePath } from "../../shared/document/path-data.ts";
import { sharedSolver } from "../../shared/document/solver.ts";
import { MAX_ALONG, spreadEdit } from "../../shared/document/spread.ts";
import { fontFor, mm, objectId, outlineOf, step, then } from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

/** The solver of constraints, loaded once at the first constraint that the chat sets. */
const solverOf = sharedSolver;

export const SIDE_TOOLS: readonly Tool[] = [
  tool({
    name: "constrain_side",
    title: "Constrain a side of a path",
    description:
      "Pins the point `from` of a path where it is (kind pin, which needs no side), or on a point of another object (pin with `on`, which it then follows wherever that object goes; `offset` keeps it beside it); keeps it on another point of the path (coincident), at a distance in mm from it (distance, with `length`) or mirrored to it about the side that starts at the point `axis` (symmetric), the point `other` moving; keeps the curves that meet at it tangent (tangent: a point with a handle between two sides); or keeps a side of a path, from its point `from` to the next, horizontal, vertical, of a length in mm, or parallel, perpendicular, at an angle in degrees (its size; the way it turns stays as the side lies) or equal in length to the side that starts at the point `other`, and moves the other points to keep this and the constraints that the path has already, the point `from` staying; later moves of the points keep them too. Points count from 0 over all the parts of the path, in the order of its data, which get_document with detail gives. A side keeps one direction (horizontal, vertical, parallel, perpendicular, angle) and one size (length, equal): a new one takes the place of the old one of its sort.",
    input: {
      id: z.string().describe("The id or the name of a path"),
      from: z.number().int().nonnegative(),
      kind: z.enum(CONSTRAINT_KINDS),
      length: mm(
        "For the kind length: the length of the side; for distance: how far the points are apart",
      )
        .positive()
        .optional(),
      other: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "For parallel, perpendicular, equal and angle: the point that starts the other side; for coincident, distance and symmetric: the other point",
        ),
      axis: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "For the kind symmetric: the point that starts the side that both points are mirrored about",
        ),
      on: z
        .object({
          id: z.string().describe("The id or the name of the other object"),
          point: z
            .number()
            .int()
            .nonnegative()
            .describe(
              "Its point: of a path as its points count; of a rectangle or a picture its corners from the top left clockwise; 0, the middle, of an ellipse",
            ),
        })
        .optional()
        .describe(
          "For the kind pin: the point of another object that holds it",
        ),
      offset: z
        .tuple([z.number(), z.number()])
        .optional()
        .describe(
          "For a pin on another object: how far right and down of its point the point stays, in mm",
        ),
      angle: z
        .number()
        .positive()
        .max(180)
        .optional()
        .describe("For the kind angle: the angle to the other side in degrees"),
    },
    readOnly: false,
    run: async (
      workspace,
      { id, from, kind, length, other, angle, axis, on, offset },
    ) => {
      if ((kind === "length" || kind === "distance") && length === undefined) {
        throw new DocumentError(`The kind ${kind} needs its length.`);
      }
      if (pairs(kind) && other === undefined) {
        throw new DocumentError(`A point ${kind} to another needs the other.`);
      }
      if (kind === "symmetric" && axis === undefined) {
        throw new DocumentError(
          "Symmetric points need the side of their axis.",
        );
      }
      if ((on || offset) && kind !== "pin") {
        throw new DocumentError("Only a pin stays on another object.");
      }
      if (kind === "angle" && angle === undefined) {
        throw new DocumentError("A side at an angle needs its angle.");
      }
      if (relates(kind) && other === undefined) {
        throw new DocumentError(`A side ${kind} to another needs the other.`);
      }
      const document = workspace.history.document;
      const path = objectId(document, id);
      const made = constrainEdit(
        document,
        path,
        {
          kind,
          from,
          ...(kind === "length" || kind === "distance" ? { length } : {}),
          ...(relates(kind) || pairs(kind) ? { other } : {}),
          ...(kind === "angle" ? { angle } : {}),
          ...(kind === "symmetric" ? { axis } : {}),
          ...(on
            ? { on: { id: objectId(document, on.id), point: on.point } }
            : {}),
          ...(on && offset ? { offset } : {}),
        } as never,
        await solverOf(),
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      // The step sets the constraints that the path keeps now.
      const set = (
        made.operations[0] as unknown as { patch: { constraints: unknown[] } }
      ).patch.constraints;
      // How much of the path its constraints leave free now, beside its place.
      // The step kept the path, whose data the document checked.
      const kept = workspace.history.document.objects[path] as Path;
      return {
        id: path,
        constraints: set.length,
        freedom: pathFreedom(
          parsePath(kept.d) as Draft[],
          pathConstraints(kept),
          await solverOf(),
        ),
      };
    },
  }),
  tool({
    name: "unconstrain_side",
    title: "Free a side of a path",
    description:
      "Takes the constraints of a kind, or all of them, off the side of a path that starts at its point `from`; the points stay where they are and move freely from then on. Returns how many constraints the path keeps.",
    input: {
      id: z.string().describe("The id or the name of a path"),
      from: z.number().int().nonnegative(),
      kind: z.enum(CONSTRAINT_KINDS).optional(),
    },
    readOnly: false,
    run: (workspace, { id, from, kind }) => {
      const document = workspace.history.document;
      const path = objectId(document, id);
      const made = unconstrainEdit(document, path, from, kind);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return {
        id: path,
        constraints:
          (
            made.operations[0] as unknown as {
              patch: { constraints?: unknown[] };
            }
          ).patch.constraints?.length ?? 0,
      };
    },
  }),
];

export const FOLLOW_TOOLS: readonly Tool[] = [
  tool({
    name: "spread_along_side",
    title: "Spread copies of an object along its side",
    description:
      "Spreads an object that follows a side (see follow_side) and copies of it evenly along that side, `count` in all, each at the middle of its share of the side, such as a row of holes along the edge of a panel; each copy follows the side as the object does, so that the row keeps its spacing when the side changes. Returns the ids of all of them, the object first.",
    input: {
      id: z
        .string()
        .describe("The id or the name of an object that follows a side"),
      count: z
        .number()
        .int()
        .min(2)
        .max(MAX_ALONG)
        .describe("How many along the side, the object included"),
    },
    readOnly: false,
    run: (workspace, { id, count }) => {
      const made = spreadEdit(
        workspace.history.document,
        objectId(workspace.history.document, id),
        count,
      );
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      step(workspace, made.label, made.operations);
      return { ids: made.ids };
    },
  }),
  tool({
    name: "centre_on",
    title: "Keep an object on the centre of another",
    description:
      "Keeps the centre of an object on the centre of the box of another object, `dx` mm to the right and `dy` mm down from it (0 unless given), so that it moves with the other whenever that moves or changes its size, such as a text in the middle of a plaque or a hole in the middle of a panel; moving the object afterwards keeps its new distance. It takes the place of a side that the object follows. Without `on` it lets the object go. Returns where the centre is now, in mm.",
    input: {
      id: z.string().describe("The id or the name of the object that keeps"),
      on: z
        .string()
        .optional()
        .describe(
          "The id or the name of the other object; leave it out to let go",
        ),
      dx: mm("How far right of the other centre")
        .min(-MAX_CENTRE_DISTANCE)
        .max(MAX_CENTRE_DISTANCE)
        .optional(),
      dy: mm("How far below the other centre")
        .min(-MAX_CENTRE_DISTANCE)
        .max(MAX_CENTRE_DISTANCE)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, on, dx, dy }) => {
      const document = workspace.history.document;
      const object = objectId(document, id);
      if (on === undefined) {
        step(workspace, "Let an object go of a centre", [
          { type: "update-object", id: object, patch: { centres: undefined } },
        ]);
        return { id: object, at: null };
      }
      const centres = {
        id: objectId(document, on),
        ...(dx ? { dx } : {}),
        ...(dy ? { dy } : {}),
      };
      if (centres.id === object || !centrePoint(document, centres)) {
        throw new DocumentError("That is no other object with a centre.");
      }
      step(workspace, "Keep an object on the centre of another", [
        {
          type: "update-object",
          id: object,
          patch: { centres, follows: undefined },
        },
      ]);
      return {
        id: object,
        at: centrePoint(workspace.history.document, centres),
      };
    },
  }),
  tool({
    name: "text_radius_from",
    title: "Bend a text by the radius of another object",
    description:
      "Bends a text where it stands by the radius of another object, which it follows whenever that changes, in the same step: a circle by its radius, an ellipse by its middle radius, a path by the circle through its start, its middle and its end, such as a text whose arc matches the edge of a round coaster. `offset` mm more than that radius (as for a text outside the circle), and `down` to bend along the bottom of the circle. It takes the place of a curve that the text runs along. Without `from` the text keeps the radius it has, on its own. Returns the arc of the text, its radius in mm, below 0 for down.",
    input: {
      id: z.string().describe("The id or the name of the text"),
      from: z
        .string()
        .optional()
        .describe(
          "The id or the name of the circle, ellipse or path; leave it out to keep the radius",
        ),
      offset: mm("How much more the radius of the text is")
        .min(-1000)
        .max(1000)
        .optional(),
      down: z.boolean().optional(),
    },
    readOnly: false,
    run: (workspace, { id, from, offset, down }) => {
      const document = workspace.history.document;
      const text = objectId(document, id);
      const object = document.objects[text];
      if (object?.kind !== "text") {
        throw new DocumentError("That is no text.");
      }
      if (from === undefined) {
        step(workspace, "Keep the radius of a text as it is", [
          { type: "update-object", id: text, patch: { arcFrom: undefined } },
        ]);
        return { id: text, arc: object.arc ?? 0 };
      }
      const arcFrom = {
        id: objectId(document, from),
        ...(offset ? { offset } : {}),
        ...(down ? { down } : {}),
      };
      const arc = arcFrom.id === text ? null : takenArc(document, arcFrom);
      if (arc === null) {
        throw new DocumentError(
          "That is no other circle, ellipse or curved path whose radius, with the distance, is more than 0 mm.",
        );
      }
      // The history bends the text by it in the same step, in the font it knows.
      return then(fontFor(workspace, document, object.fontFamily), (font) => {
        const d = outlineOf(font, object.text, object.fontSize, {
          ...straightLayout(object),
          arc,
        });
        const box = object.along ? boxOf(object) : null;
        step(workspace, "Bend a text by the radius of another object", [
          {
            type: "update-object",
            id: text,
            patch: {
              arcFrom,
              along: undefined,
              arc,
              d,
              ...(box ? { transform: [1, 0, 0, 1, box.x, box.y] } : {}),
            },
          },
        ]);
        return { id: text, arc };
      });
    },
  }),
  tool({
    name: "text_along",
    title: "Run a text along a curve",
    description:
      "Runs a text along another path, rectangle or ellipse: its letters stand on it, the middle of the text at a share `at` of its length (0.5 unless given), `offset` mm above it, and with `flip` the other way round, as along the bottom of a circle so that it reads from the left. The text follows the curve whenever that changes, in the same step, and a move of the text slides it along. An ellipse runs clockwise from its right, a rectangle clockwise from its top left corner. Without `curve` the text goes back to a line of its own. Returns the box of the text, in mm.",
    input: {
      id: z.string().describe("The id or the name of the text"),
      curve: z
        .string()
        .optional()
        .describe(
          "The id or the name of the path, rectangle or ellipse; leave it out to let go",
        ),
      at: z.number().min(0).max(1).optional(),
      offset: mm("How far above the curve the letters stand")
        .min(-1000)
        .max(1000)
        .optional(),
      flip: z.boolean().optional(),
    },
    readOnly: false,
    run: (workspace, { id, curve, at, offset, flip }) => {
      const document = workspace.history.document;
      const text = objectId(document, id);
      const object = document.objects[text];
      if (object?.kind !== "text") {
        throw new DocumentError("That is no text.");
      }
      if (curve === undefined) {
        // Straight again, where it stands now, as a text of its own.
        return then(fontFor(workspace, document, object.fontFamily), (font) => {
          // A text along a curve has its outline, and so a box.
          const box = boxOf(object) as { x: number; y: number };
          const d = outlineOf(
            font,
            object.text,
            object.fontSize,
            straightLayout(object),
          );
          step(workspace, "Let a text go of its curve", [
            {
              type: "update-object",
              id: text,
              patch: {
                along: undefined,
                arc: undefined,
                d,
                transform: [1, 0, 0, 1, box.x, box.y],
              },
            },
          ]);
          return {
            id: text,
            box: boxOf(workspace.history.document.objects[text] as DrawObject),
          };
        });
      }
      const along = {
        id: objectId(document, curve),
        ...(at === undefined ? {} : { at }),
        ...(offset ? { offset } : {}),
        ...(flip ? { flip } : {}),
      };
      return then(fontFor(workspace, document, object.fontFamily), (font) => {
        const made = alongEdit(document, text, along, font);
        if (typeof made === "string") {
          throw new DocumentError(made);
        }
        step(workspace, made.label, made.operations);
        return {
          id: text,
          box: boxOf(workspace.history.document.objects[text] as DrawObject),
        };
      });
    },
  }),
  tool({
    name: "follow_side",
    title: "Keep an object on a side of a path",
    description:
      "Keeps the centre of an object on a point of a side of a path, a rectangle or an ellipse, the side from its point `side` to the next (a rectangle's sides count clockwise from its top: 0 top, 1 right, 2 bottom, 3 left; an ellipse has one, 0, its way round clockwise from its right, where `at` is the share of the turn), at a share `at` of its length (0.5, the middle, unless given) and `offset` mm across it (to the right of the way from the point where it starts, as the screen shows it: inside a path drawn clockwise, as rectangles and boxes are), so that it moves with the side whenever the path changes, such as a hole that stays at the middle of a side of a panel; with `turn` it also turns with the side, at that angle to it, such as a slot that stays across the edge; moving the object afterwards slides it along its side to the nearest place, at the distance across where it was put, and turning it keeps its new angle to the side; without `path` it lets the object go. Points count from 0 over all the parts of the path, as for constrain_side. Returns where the centre is now, in mm.",
    input: {
      id: z.string().describe("The id or the name of the object that follows"),
      path: z
        .string()
        .optional()
        .describe(
          "The id or the name of the path, rectangle or ellipse; leave it out to let go",
        ),
      side: z.number().int().nonnegative().optional(),
      at: z.number().min(0).max(1).optional(),
      offset: mm(
        "How far from the side across it, inside a path drawn clockwise where positive",
      )
        .min(-MAX_FOLLOW_OFFSET)
        .max(MAX_FOLLOW_OFFSET)
        .optional(),
      turn: z
        .number()
        .min(-360)
        .max(360)
        .optional()
        .describe(
          "The angle in degrees between the object and the way of the side, which it keeps when the side turns; 0 lays its width along the side. Leave it out to keep its own angle",
        ),
    },
    readOnly: false,
    run: (workspace, { id, path, side, at, offset, turn }) => {
      const document = workspace.history.document;
      const object = objectId(document, id);
      if (path === undefined) {
        step(workspace, "Let an object go of its side", [
          { type: "update-object", id: object, patch: { follows: undefined } },
        ]);
        return { id: object, at: null };
      }
      const follows = {
        id: objectId(document, path),
        side: side ?? 0,
        at: at ?? 0.5,
        ...(offset ? { offset } : {}),
        ...(turn === undefined ? {} : { turn }),
      };
      if (follows.id === object || !followPoint(document, follows)) {
        throw new DocumentError("That point starts no side of another path.");
      }
      // The history moves the object onto the side in the same step.
      step(workspace, "Keep an object on a side", [
        {
          type: "update-object",
          id: object,
          patch: { follows, centres: undefined },
        },
      ]);
      return {
        id: object,
        at: followPoint(workspace.history.document, follows),
      };
    },
  }),
];
