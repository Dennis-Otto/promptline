/**
 * The pictures of the model in 3D for the tools: what the model lacks before one is drawn,
 * the views that a call asks for, and the pictures that the window drew of them.
 */

import { z } from "zod";
import {
  type Assembly,
  MAX_ASSEMBLY_PARTS,
  MAX_JOINTS,
} from "../../shared/document/assembly.ts";
import { checkThickness } from "../../shared/document/check.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
} from "../../shared/document/model.ts";
import { textOf } from "../../shared/i18n.ts";
import { buildParts, type ChosenPart } from "../../shared/solid/build.ts";
import {
  type BuildProblem,
  culprits,
  fitProblems,
  hiddenByAgent,
  problemText,
  unplacedParts,
} from "../../shared/solid/check.ts";
import {
  markProblems,
  markProblemText,
  SIDE_WORDS,
} from "../../shared/solid/mark-check.ts";
import { type SolidModel, solidModel } from "../../shared/solid/model.ts";
import { moveProblems } from "../../shared/solid/moves.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import { productDocument } from "../../shared/solid/product.ts";
import {
  type StillPlan,
  stillOrder,
  stillPlan,
} from "../../shared/solid/stills.ts";
import { turnedMarks } from "../../shared/solid/turned-marks.ts";
import { LOOKS, type Look } from "../../shared/solid/views.ts";
import {
  buildThickness,
  type ViewAsk,
  viewPoses,
} from "../solidcraft/build.ts";
import type { AskStills } from "../stills.ts";
import { libraryOf } from "./material-help.ts";
import type { Workspace } from "./workspace.ts";

/**
 * Refuses a build or a view of the model while layers that the agent hid itself hold
 * what the laser makes: the agent hid the engraved pictures for clearer views, and the
 * user got pictures of the model without them.
 */
export function noLayersHiddenForViews(workspace: Workspace): void {
  const hidden = hiddenByAgent(
    workspace.history.document,
    workspace.history.steps,
  );
  if (hidden.length > 0) {
    throw new DocumentError(
      `You hid the layers ${hidden.map((layer) => `${layer.name} (${layer.id})`).join(", ")} yourself, so the model and its pictures would lack what they engrave, as the laser's job would: the user wants the engravings and pictures on the 3D model, in its views and in a guide. Show them again with update_layer first; never hide a layer for the model or its views. Only where the user asked in so many words for views without the engravings, give show_3d their words in bare: the view leaves them out, and the design stays as it is.`,
    );
  }
}

/** What a model lacks of the whole piece: the parts that lie nowhere yet, and those that should move and don't. */
export function modelGaps(workspace: Workspace): {
  readonly missing: readonly BuildProblem[];
  readonly moving: readonly BuildProblem[];
} {
  const document = workspace.history.document;
  const parts = solidParts(document);
  const thickness = buildThickness(document, libraryOf(workspace));
  return {
    missing: unplacedParts(document, parts),
    moving:
      document.assembly && thickness !== null
        ? moveProblems(
            buildParts(parts, document.assembly, thickness),
            thickness,
            document.assembly.joints ?? {},
          )
        : [],
  };
}

/**
 * Refuses a view of the model or a guide of it while parts that the laser cuts are
 * neither placed nor left out with why, once any part is placed, or while parts that
 * move have no joint that moves them all the way: the agent went on showing the model
 * and making its guide without the hook glued in the lid, the spacer of a panel and the
 * grips of a lock, past the check that named them, and with a hinge for the lid alone,
 * while the wheels of the lock and its slide stood still.
 */
export function noModelGaps(workspace: Workspace, what: string): void {
  const { missing, moving } = modelGaps(workspace);
  if (missing.length + moving.length > 0) {
    throw new DocumentError(
      [
        `${what} waits until the model is the whole piece and moves as it does:`,
        ...[...missing, ...moving].map((problem) =>
          problemText(problem, textOf("en")),
        ),
        ...(missing.length > 0
          ? [
              "Place each part with place_parts, a part glued on another with on, such as a hook in a lid, a spacer behind a panel or the grip of a slide; leave out with leave_out and why only what doesn't belong in the finished piece, such as a test cut or a spare.",
            ]
          : []),
        ...(moving.length > 0
          ? [
              "The user wants everything that moves to move in 3D, all the way: give each part that moves a joint with set_joints, a hinge along the axis of its round hole, all round for a wheel or a disc, and a slide along its slot as far as it goes; glue with on what holds fast, such as a wheel and a lock disc on their axle.",
            ]
          : []),
      ].join(" "),
    );
  }
}

/**
 * The problems of the check that mean a model lacks what the user makes: parts left out,
 * and the back of a part not given. A layer that the user hid stays out of the laser's
 * job, and the model rightly without it; one that the agent hid takes no view at all.
 */
const LACKING: ReadonlySet<BuildProblem["kind"]> = new Set([
  "parts-missing",
  "loose-back",
]);

/** The problems of the build behind each view of show_3d, by its still. */
export const viewChecks = new Map<string, readonly BuildProblem[]>();

/**
 * The problems of the last build of each SolidCraft, which a view without a new build
 * shows, and the document that it built.
 */
export const lastChecks = new WeakMap<
  object,
  { readonly document: Document; readonly problems: readonly BuildProblem[] }
>();

/** The problems of a check that mean the model lacks what the user makes, as texts. */
export function lackingTexts(problems: readonly BuildProblem[]): string[] {
  return problems
    .filter((problem) => LACKING.has(problem.kind))
    .map((problem) => problemText(problem, textOf("en")));
}

export const MEND_LACKING =
  "place_parts places each missing part, on the part that it is glued on, or leaves out with why what doesn't belong in the finished piece, such as a test cut or a spare; update_layer shows a hidden layer again; place_parts gives a part the back that the check names.";

/** Where a joint stands in a view of show_3d. */
export const jointAt = z.object({
  joint: z.string().describe("The name of a joint of set_joints"),
  at: z
    .union([z.number(), z.enum(["min", "max"])])
    .describe("Degrees or mm, or min or max: as far as it goes either way"),
});

/** The width of a picture of render_3d in pixels, its least and its most. */
export const STILL_PIXELS = 1600;

/** A view of nothing but a pose, whose joints viewPoses reads by their names. */
export const NO_VIEW: ViewAsk = {
  look: null,
  pose: {},
  moves: [],
  orbit: false,
  apart: false,
  steps: false,
  seconds: null,
  upTo: null,
  focus: [],
  pictures: true,
};

/** The model without the marks on its faces, for pictures that the user asked for without them. */
export function bareModel(model: SolidModel): SolidModel {
  return {
    ...model,
    parts: model.parts.map((part) => ({ ...part, front: null, back: null })),
  };
}

/**
 * The input of a 3D picture of the model, as render_3d takes each picture and a step of
 * a guide its view, with `parts` as the tool says what it is unless given.
 */
export function stillShape(parts: string) {
  return z.object({
    parts: z
      .number()
      .int()
      .min(1)
      .max(MAX_ASSEMBLY_PARTS)
      .optional()
      .describe(parts),
    focus: z
      .array(z.number().int().min(1).max(MAX_ASSEMBLY_PARTS))
      .max(MAX_ASSEMBLY_PARTS)
      .optional()
      .describe(
        "The parts that the step adds, by their places from 1 in the order of place_parts, such as [3] or [5, 6], within parts",
      ),
    look: z
      .enum(LOOKS)
      .optional()
      .describe(
        "From where the camera looks; where it shows the focus best unless given, front-right without focus",
      ),
    pose: z
      .array(jointAt)
      .max(MAX_JOINTS)
      .optional()
      .describe("Where joints stand; 0 for the others"),
    apart: z
      .boolean()
      .optional()
      .describe("Whether the parts show apart, as an exploded view"),
    lift: z
      .boolean()
      .optional()
      .describe(
        "Whether the new parts show lifted out of their place with an arrow to it; true unless given",
      ),
  });
}

/** A 3D picture of the model, as render_3d and the view of a step of a guide ask for it. */
export type StillInput = z.infer<ReturnType<typeof stillShape>>;

/** The input of the words of the user that ask for 3D pictures without the marks on the parts. */
export const bareWords = z
  .string()
  .min(8)
  .max(300)
  .optional()
  .describe(
    "Only where the user asked in so many words for pictures without the engravings and pictures on the parts: the words of that ask, as the user wrote them in the chat",
  );

/** 3D pictures planned, ready to draw: the model as they show it, the plan of each, and where they go. */
export interface PlannedStills {
  readonly model: SolidModel;
  readonly plans: readonly StillPlan[];
  readonly stills: AskStills;
  readonly keep: (bytes: Uint8Array, type: string) => string;
}

/**
 * Runs a check of a tool that names every reason at once: the reason of a DocumentError
 * goes into `reasons`, and any other error stops the tool, as a disk that is gone.
 */
export function checked(reasons: string[], test: () => void): void {
  try {
    test();
  } catch (error) {
    if (!(error instanceof DocumentError)) {
      throw error;
    }
    reasons.push(error.message);
  }
}

/**
 * The refusal of a tool for its reasons, each once: the reason alone, or all of them
 * numbered after `lead`, such as "The guide waits".
 */
export function refusedFor(
  reasons: readonly string[],
  lead: string,
): DocumentError {
  const each = [...new Set(reasons)];
  return new DocumentError(
    each.length === 1
      ? (each[0] as string)
      : `${lead} for ${each.length} things, which all need mending before you call it again: ${each.map((reason, at) => `(${at + 1}) ${reason}`).join(" ")}`,
  );
}

/** What the window didn't draw and why, in one sentence: some of its reasons end with a full stop of their own. */
export function notDrawn(what: string, why: string): string {
  return `${what} drawn: ${why.replace(/\.$/, "")}.`;
}

/**
 * The model for 3D pictures by the checks of render_3d and render_product, each reason
 * at once: the window that draws them (`drawn`), the parts of the model, no layer that
 * the agent hid, the model whole and moving as the piece does (`what` says whose wait
 * that is), and `bare` only by the user's words; null without parts.
 */
export function modelForPictures(
  workspace: Workspace,
  drawn: boolean,
  bare: string | undefined,
  what: string,
  document: Document = workspace.history.document,
  ordered: (order: readonly string[]) => readonly string[] = () => [],
): {
  readonly reasons: string[];
  readonly model: SolidModel | null;
  readonly order: readonly string[];
} {
  const reasons: string[] = [];
  if (!drawn) {
    reasons.push(
      "This client draws no 3D pictures: the window of Promptline does.",
    );
  }
  const model = solidModel(document, libraryOf(workspace));
  if (model.parts.length === 0) {
    reasons.push(
      "The laser cuts no part out of the design yet: a part is a closed outline on a shown layer that cuts, as list_parts lists them.",
    );
    return { reasons, model: null, order: [] };
  }
  const order = stillOrder(
    model,
    Object.keys(workspace.history.document.assembly?.parts ?? {}),
  );
  reasons.push(...ordered(order));
  checked(reasons, () => noLayersHiddenForViews(workspace));
  checked(reasons, () => noModelGaps(workspace, what));
  reasons.push(...bareProblems(workspace, bare));
  return { reasons, model, order };
}

/** Why pictures don't leave the engravings out: the user didn't write the words that the tool gave for it. */
export function bareProblems(
  workspace: Workspace,
  bare: string | undefined,
): string[] {
  return bare === undefined || workspace.said?.(bare)
    ? []
    : [
        `The user didn't write "${bare}" in the chat. Pictures show the engravings and pictures, as the user makes the piece, unless the user asks in so many words for pictures without them: leave them in.`,
      ];
}

/**
 * Plans 3D pictures of the model by the checks of render_3d, which a guide asks for the
 * views of its steps as well: the window that draws them, the parts of the model, each
 * focus within the parts shown, no layer that the agent hid, the model whole and moving
 * as the piece does (`what` says whose wait that is), and `bare` only by the user's
 * words. Each reason at once, the plans only without one; each picture with its label
 * for a refusal, such as "picture 2" or "step 3".
 */
export function plannedStills(
  workspace: Workspace,
  pictures: readonly { readonly label: string; readonly still: StillInput }[],
  bare: string | undefined,
  what: string,
  // For the steps of a guide: with a close look at small new parts, and, `turn`, from
  // where they show best in place of a look that shows the parts by their edges alone;
  // with `settle`, a new part that nothing lets in shows in place rather than refuse, and
  // `follow` has the piece grow in another order than that of place_parts.
  guide: {
    readonly turn: boolean;
    readonly settle?: boolean;
    readonly follow?: readonly string[];
  } | null = null,
): {
  readonly reasons: string[];
  /** The pictures, counted from 0, that show from another side than the look asked for. */
  readonly turned: readonly number[];
  readonly planned: PlannedStills | null;
  /** The model and the order of its parts, which a guide checks its steps by; null without parts. */
  readonly model: SolidModel | null;
  readonly order: readonly string[];
} {
  const { stills, keep } = workspace;
  const document = workspace.history.document;
  // The engravings and scores burnt into the wood, as the piece shows them once it is
  // made, never in the colours of their layers, as render_product shows it.
  const {
    reasons,
    model,
    order: placed,
  } = modelForPictures(
    workspace,
    Boolean(stills && keep),
    bare,
    what,
    productDocument(document),
    (order) => {
      const beyond = pictures.flatMap(({ label, still }) =>
        (still.focus ?? [])
          .filter(
            (place) =>
              place > Math.min(still.parts ?? order.length, order.length),
          )
          .map((place) => `${label} names part ${place}`),
      );
      return beyond.length > 0
        ? [
            `The focus lies beyond the parts shown: ${beyond.join(", ")}, which it doesn't show. Give parts at least as many as the last part of focus; the model has ${order.length}.`,
          ]
        : [];
    },
  );
  const order = guide?.follow ?? placed;
  if (!model) {
    return { reasons, turned: [], planned: null, model, order };
  }
  let plans: StillPlan[] = [];
  const turned: number[] = [];
  checked(reasons, () => {
    const planOf = (still: StillInput, look: Look | null) =>
      stillPlan(model, order, {
        parts: still.parts ?? null,
        focus: still.focus ?? [],
        look,
        pose: viewPoses(document, {
          ...NO_VIEW,
          pose: Object.fromEntries(
            (still.pose ?? []).map((each) => [each.joint, each.at]),
          ),
        }).pose,
        apart: still.apart ?? false,
        lift: still.lift ?? true,
        detail: guide !== null,
      });
    plans = pictures.map(({ still }, at) => {
      const plan = planOf(still, still.look ?? null);
      const turns = guide?.turn === true && plan.edgeOn;
      if (turns) {
        turned.push(at);
      }
      const look = turns ? null : (still.look ?? null);
      return guide?.settle && plan.blocked.length > 0
        ? planOf({ ...still, lift: false }, look)
        : turns
          ? planOf(still, look)
          : plan;
    });
  });
  reasons.push(...blockedReasons(model, order, pictures, plans));
  return {
    reasons,
    turned,
    model,
    order,
    planned:
      stills && keep && reasons.length === 0
        ? {
            model: bare === undefined ? model : bareModel(model),
            plans,
            stills,
            keep,
          }
        : null,
  };
}

/**
 * Why pictures would lift a new part out through parts placed before it, as it goes in
 * only through them: each with the part, its place and those in its way, and how to put
 * it in before them, or to show it in place.
 */
function blockedReasons(
  model: SolidModel,
  order: readonly string[],
  pictures: readonly { readonly label: string }[],
  plans: readonly StillPlan[],
): string[] {
  const names = new Map(model.parts.map((part) => [part.id, part.name]));
  const places = new Map(order.map((id, at) => [id, at + 1]));
  const named = (id: string) => `${names.get(id)} (part ${places.get(id)})`;
  return plans.flatMap((plan, at) => {
    const label = (pictures[at] as { label: string }).label;
    // Before the first of them, as the plan lists them in their order, which puts it
    // before all of them and moves no other part.
    return plan.blocked.map(
      ({ part, by: [first, ...more] }) =>
        `${label.charAt(0).toUpperCase()}${label.slice(1)} would lift ${named(part)} out through ${[first as string, ...more].map(named).join(", ")}, placed before it, as nothing else lets it in: put it in before ${named(first as string)}, as place_parts with order ${JSON.stringify([part, first])} does, and give the views the new places, or show it in place with lift false.`,
    );
  });
}

/**
 * Draws the pictures planned in the window, each kept as a file of the chat, and what
 * each shows for the agent: its file, how many parts, the new ones and those that show
 * see-through by their names; a refusal that says why where the window drew none.
 */
export async function drawnStills(
  planned: PlannedStills,
  width: number,
): Promise<{
  readonly pictures: readonly Uint8Array[];
  readonly sheet: Uint8Array;
  readonly files: readonly string[];
  readonly shown: readonly {
    readonly file: string;
    readonly parts: number;
    readonly new?: readonly string[];
    readonly seeThrough?: readonly string[];
  }[];
}> {
  const drawn = await planned.stills({
    model: planned.model,
    plans: planned.plans,
    width,
    height: Math.round((width * 3) / 4),
  });
  if ("unavailable" in drawn) {
    throw new DocumentError(
      notDrawn("The 3D pictures weren't", drawn.unavailable),
    );
  }
  const names = new Map(
    planned.model.parts.map((part) => [part.id, part.name]),
  );
  const named = (ids: readonly string[]) =>
    ids.map((id) => names.get(id) as string);
  const files = drawn.pictures.map((bytes) =>
    planned.keep(bytes, "image/jpeg"),
  );
  return {
    pictures: drawn.pictures,
    sheet: drawn.sheet,
    files,
    shown: planned.plans.map((plan, at) => ({
      file: files[at] as string,
      parts: plan.shown.length,
      ...(plan.focus.length > 0 ? { new: named(plan.focus) } : {}),
      ...(plan.through.length > 0 ? { seeThrough: named(plan.through) } : {}),
    })),
  };
}

/**
 * What the fit of the placed parts shows, as the check of a build would find it, without
 * one: nothing where nothing says how thick the material is.
 */
export function wrongFits(
  document: Document,
  thickness: number | null,
): ReturnType<typeof culprits> {
  const { assembly } = document;
  const known = thickness ?? 0;
  return culprits(
    fitProblems(
      buildParts(solidParts(document), assembly, known),
      known,
      Object.keys(assembly?.parts ?? {}).length > 0 && thickness !== null,
      document,
    ),
  );
}

/**
 * What the assembled piece covers or shows the wrong way of the marks of a design, in
 * words, as check_document finds it: on the parts where place_parts placed them, or
 * those given, as thick as the check takes the material; none while no part is placed.
 */
function assembledMarks(
  document: Document,
  chosen?: readonly ChosenPart[],
): string[] {
  const thickness = checkThickness(document);
  // The marks and the parts are objects of the document, by their ids.
  const named = (id: string) =>
    `${(document.objects[id] as DrawObject).name} (${id})`;
  return markProblems(
    document,
    chosen ?? buildParts(solidParts(document), document.assembly, thickness),
    thickness,
  ).map((problem) => markProblemText(problem, named));
}

/** The most marks that turned with their parts that an answer names, and how many more. */
const TURNED_NAMED = 20;

/**
 * The marks of the assembled piece for the answer of a tool: none where all show. With
 * the parts as they were placed before, also those that turned half round with a part.
 */
export function markAnswer(
  document: Document,
  chosen?: readonly ChosenPart[],
  before?: Assembly["parts"],
): { marks?: string[]; turned?: string[] } {
  const marks = assembledMarks(document, chosen);
  const turned = before
    ? turnedMarks(
        document,
        before,
        chosen ?? buildParts(solidParts(document), document.assembly, 0),
      )
    : [];
  const named = (id: string) =>
    `${(document.objects[id] as DrawObject).name} (${id})`;
  const more = turned.length - TURNED_NAMED;
  return {
    ...(marks.length > 0 ? { marks } : {}),
    ...(turned.length > 0
      ? {
          turned: [
            ...turned
              .slice(0, TURNED_NAMED)
              .map(
                (each) =>
                  `${named(each.mark)} on ${named(each.part)} turned with its part and reads from ${SIDE_WORDS[each.reads]} now, from ${SIDE_WORDS[each.before]} before: turn it half round (transform_objects rotate: 180) unless it should`,
              ),
            ...(more > 0 ? [`and ${more} more`] : []),
          ],
        }
      : {}),
  };
}
