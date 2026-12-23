/**
 * The steps of a project made on several devices, in the order that the user makes
 * them: plate by plate, on each plate first what the O1 prints, then what the X1 or the
 * C1 cuts of the same material. Each step is one job for xTool Studio on one device, with
 * how far the user got with it: open, opened in xTool Studio, or done. One function,
 * projectSteps, works them out from the document, so that the bar of the steps, the
 * chat, the check, the time and the price take the same steps; printPassesOf is where
 * the prints of a picture in several passes come in, each a step of its own.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import type { MessageKey, Text } from "../i18n.ts";
import { madeBy } from "./device-route.ts";
import { isO1, takesModules } from "./machines.ts";
import {
  type C1Mat,
  type Document,
  type DrawObject,
  type Id,
  plateArtboard,
  plateNameOf,
  platesOf,
  type StepCutter,
  type StepState,
  type Workflow,
  withoutHelpers,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { plateOf } from "./plate-objects.ts";
import { stepPrints } from "./step-prints.ts";

/** What a step does, which names it: print, as the O1 and the C1 with its ink do, cut, engrave or score. */
export type StepRole = "print" | "cut" | "engrave" | "score";

/** One job of a project on one device. */
export interface DeviceStep {
  /** Its key in the workflow, which keeps its state: its plate, its device and its pass. */
  readonly key: string;
  /** Its place in the order, counted from 0. */
  readonly at: number;
  /** The plate that it makes, counted from 0. */
  readonly plate: number;
  /** The device that makes it, by the id of its machine, such as o1, x1 or c1; "" for none. */
  readonly device: string;
  readonly role: StepRole;
  /** The objects that it makes, from the bottom layer to the top. */
  readonly ids: readonly Id[];
  /** Of a print in several passes, which one, counted from 0; none for a step of one. */
  readonly pass?: number;
  /** How high the ink of a print stands, in mm; none for a step that prints nothing. */
  readonly height?: number;
  /** The inks of a print, as printPassesOf gives them; none for a step that prints nothing. */
  readonly inks?: PrintInks;
  readonly state: StepState;
  /** The step before it on the same material, by its place; none for the first of its plate. */
  readonly after?: number;
}

/** The layers of ink of a print, as the O1 lays them on each other. */
export interface PrintInks {
  /** Layers of colour, of white under it, and of varnish over it. */
  readonly colour: number;
  readonly white: number;
  readonly varnish: number;
  /** Whether the white is the flexible one, for leather and fabric, rather than the rigid one. */
  readonly flexible?: boolean;
  /**
   * Of a print of print passes, the layers of each ink that each object takes, times
   * the share of it that its mask covers (step-prints.ts); an object not named takes
   * the layers above on all of it.
   */
  readonly byObject?: Readonly<Record<Id, InkLayers>>;
}

/** The layers of each ink that a print lays, or an object takes of it. */
export type InkLayers = Pick<PrintInks, "colour" | "white" | "varnish">;

/** One print of the O1 over objects of a plate: which, with what inks, and how high it stands. */
export interface PrintPass {
  readonly ids: readonly Id[];
  readonly inks: PrintInks;
  /** How high its ink stands, in mm. */
  readonly height: number;
}

/**
 * How thick one layer of ink of the O1 is, in mm, as xTool Studio's RIP lays it
 * (`layerThicknessMm` of its parameters of a print).
 */
export const INK_LAYER = 0.016;

/**
 * The prints of the O1 that objects of a plate take, in their order. Promptline
 * exports a print as one layer of rigid white under one of colour (xs.ts), so that is
 * one pass, two layers high. Where pictures among them print in passes, each print of
 * the passes over the same place is a pass, and so a step of its own, with the inks
 * and the height of its passes (step-prints.ts).
 */
export function printPassesOf(
  document: Document,
  _plate: number,
  ids: readonly Id[],
): PrintPass[] {
  return (
    stepPrints(document, ids, INK_LAYER) ?? [
      {
        ids,
        inks: { colour: 1, white: 1, varnish: 0 },
        height: 2 * INK_LAYER,
      },
    ]
  );
}

/** What a step of objects of these processes does on a device. */
function roleOf(device: string, processes: ReadonlySet<string>): StepRole {
  if (processes.has("cut")) {
    return "cut";
  }
  if (processes.has("engrave-vector") || processes.has("engrave-raster")) {
    return device === "c1" ? "print" : "engrave";
  }
  return "score";
}

const steps = new WeakMap<Document, DeviceStep[]>();

/**
 * The steps of the drawing, in the order that the user makes them: the plates in their
 * order, and on each what the O1 prints before what another device makes of the same
 * material. Each object that a machine makes belongs to the step of the device that
 * makes its process there (madeBy): no helper, nothing on a hidden layer, nothing of
 * no process. A drawing of one device has a step for each plate that holds something.
 */
export function projectSteps(
  drawn: Document,
  passes: typeof printPassesOf = printPassesOf,
): DeviceStep[] {
  const known = passes === printPassesOf ? steps.get(drawn) : undefined;
  if (known) {
    return known;
  }
  const document = withoutHelpers(drawn);
  const made: DeviceStep[] = [];
  const states = drawn.workflow?.states ?? {};
  // The objects of each plate by the device that makes them, layer by layer from the
  // bottom, each object read once.
  const byPlate = new Map<
    number,
    Map<string, { ids: Id[]; processes: Set<string> }>
  >();
  for (const layer of document.layers) {
    if (!layer.visible) {
      continue;
    }
    for (const id of layer.objects) {
      const process =
        (document.objects[id] as DrawObject).process ?? layer.process;
      if (process === "none") {
        continue;
      }
      const plate = plateOf(document, id);
      const byDevice = byPlate.get(plate) ?? new Map();
      byPlate.set(plate, byDevice);
      // What the O1 prints and cuts goes to both, the O1 first.
      for (const each of madeBy(document, plate, process)) {
        const device = each.device ?? "";
        const entry = byDevice.get(device) ?? {
          ids: [],
          processes: new Set(),
        };
        entry.ids.push(id);
        entry.processes.add(each.process);
        byDevice.set(device, entry);
      }
    }
  }
  for (const plate of [...byPlate.keys()].sort((a, b) => a - b)) {
    const byDevice = byPlate.get(plate) as Map<
      string,
      { ids: Id[]; processes: Set<string> }
    >;
    // What the O1 prints first, then what cuts it out of the same material.
    const devices = [...byDevice.keys()].sort(
      (a, b) => Number(!isO1(a)) - Number(!isO1(b)),
    );
    let before: number | undefined;
    for (const device of devices) {
      const { ids, processes } = byDevice.get(device) as {
        ids: Id[];
        processes: Set<string>;
      };
      // The O1 prints all that it makes; what it can't, as a cut round a cup, the check names.
      const printing = isO1(device);
      const printed = printing ? passes(document, plate, ids) : null;
      const parts = printed ?? [{ ids, inks: undefined, height: undefined }];
      parts.forEach((part, pass) => {
        const own = `${plate}:${device || "none"}`;
        const key = printed && printed.length > 1 ? `${own}:${pass}` : own;
        const at = made.length;
        made.push({
          key,
          at,
          plate,
          device,
          role: printing ? "print" : roleOf(device, processes),
          ids: part.ids,
          ...(printed && printed.length > 1 ? { pass } : {}),
          ...(part.height === undefined ? {} : { height: part.height }),
          ...(part.inks ? { inks: part.inks } : {}),
          state: states[key] ?? "open",
          ...(before === undefined ? {} : { after: before }),
        });
        before = at;
      });
    }
  }
  if (passes === printPassesOf) {
    steps.set(drawn, made);
  }
  return made;
}

/**
 * Whether the drawing may take several devices, read cheaply before its steps are worked
 * out, as the window asks at each change: a plate of the O1 on a board, plates of
 * different machines, or anything to print and cut. False says for sure that it takes
 * one device at most.
 */
export function mayTakeSeveralDevices(document: Document): boolean {
  const machines = new Set(
    Array.from(
      { length: platesOf(document) },
      (_, at) => plateArtboard(document, at).machine,
    ),
  );
  return (
    machines.has("o1") ||
    machines.has("o1-small") ||
    machines.size > 1 ||
    document.layers.some((layer) => layer.process === "print-and-cut") ||
    Object.values(document.objects).some(
      (object) => object.process === "print-and-cut",
    )
  );
}

/** The devices of the steps, each once, in the order that they first make something. */
export function stepDevices(all: readonly DeviceStep[]): string[] {
  return [...new Set(all.map((step) => deviceName(step.device)))].filter(
    Boolean,
  );
}

/**
 * Whether the project is made on several devices, so that the window shows its steps:
 * two devices of xTool at least, as the O1 and the X1.
 */
export function onSeveralDevices(all: readonly DeviceStep[]): boolean {
  return stepDevices(all).length > 1;
}

/** The short name of a device, as on the device itself: O1 on any board, X1, round a cup too, C1; "" for none of xTool's. */
export function deviceName(device: string | undefined): string {
  return isO1(device)
    ? "O1"
    : takesModules(device)
      ? "X1"
      : device === "c1"
        ? "C1"
        : "";
}

/** The name of a device as a tool of the chat says it: that of deviceName, else its id. */
export function deviceSaid(device: string): string {
  return deviceName(device) || device;
}

/** The step that comes next: the first that isn't done; null where all are. */
export function nextStep(all: readonly DeviceStep[]): DeviceStep | null {
  return all.find((step) => step.state !== "done") ?? null;
}

/**
 * The steps before a step on the same material that aren't done yet, nearest last:
 * what the user has to make first, as the O1 prints before the X1 cuts the print out.
 */
export function waitingFor(
  all: readonly DeviceStep[],
  step: DeviceStep,
): DeviceStep[] {
  const before: DeviceStep[] = [];
  let at = step.after;
  while (at !== undefined) {
    const earlier = all[at] as DeviceStep;
    if (earlier.state !== "done") {
      before.unshift(earlier);
    }
    at = earlier.after;
  }
  return before;
}

/** The step that the material went through before a step, on another device: the print that a cut follows; null for none. */
export function printBefore(
  all: readonly DeviceStep[],
  step: DeviceStep,
): DeviceStep | null {
  let at = step.after;
  while (at !== undefined) {
    const earlier = all[at] as DeviceStep;
    if (earlier.device !== step.device) {
      return earlier;
    }
    at = earlier.after;
  }
  return null;
}

/** The texts of what a step does, by its role. */
const ROLE_TEXTS: Record<StepRole, MessageKey> = {
  print: "steps.print",
  cut: "steps.cut",
  engrave: "steps.engrave",
  score: "steps.score",
};

/**
 * The name of a step as the bar shows it: its number, its device and what it does, such
 * as "1 · O1 drucken", with its pass of a print of several and, where the drawing takes
 * several plates, its plate.
 */
export function stepTitle(
  text: Text,
  step: DeviceStep,
  document: Document,
  named = true,
): string {
  const what = text(ROLE_TEXTS[step.role], {
    device: deviceName(step.device) || text("steps.noDevice"),
  });
  const pass =
    step.pass === undefined
      ? ""
      : ` ${text("steps.pass", { at: step.pass + 1 })}`;
  const plates = platesOf(document);
  const name = plateNameOf(document, step.plate);
  const plate =
    named && plates > 1
      ? ` (${name || text("steps.plate", { at: step.plate + 1 })})`
      : "";
  return `${step.at + 1} · ${what}${pass}${plate}`;
}

/** An edit of the workflow: its label for the history and its step. */
export interface WorkflowEdit {
  readonly label: string;
  readonly operations: Operation[];
}

/** The step that sets the workflow to what it becomes; none where it stays. */
function workflowEdit(
  document: Document,
  label: string,
  next: Workflow,
): WorkflowEdit | null {
  const tidy: Workflow = {
    ...(next.cutters?.some(Boolean) ? { cutters: trimmed(next.cutters) } : {}),
    ...(next.mat && next.mat !== "adhesive-12" ? { mat: next.mat } : {}),
    ...(next.states && Object.keys(next.states).length > 0
      ? { states: next.states }
      : {}),
  };
  const empty = Object.keys(tidy).length === 0;
  if (JSON.stringify(tidy) === JSON.stringify(document.workflow ?? {})) {
    return null;
  }
  return {
    label,
    operations: [{ type: "set-workflow", workflow: empty ? null : tidy }],
  };
}

/** A list without the "" at its end. */
function trimmed(list: readonly string[]): string[] {
  const kept = [...list];
  while (kept.length > 0 && kept.at(-1) === "") {
    kept.pop();
  }
  return kept;
}

/**
 * The step that sets how far the user got with a step: open, opened in xTool Studio or
 * done. The states of steps that the drawing no longer has go with it. Null where the
 * step has that state already.
 */
export function stepStateEdit(
  document: Document,
  step: DeviceStep,
  state: StepState,
): WorkflowEdit | null {
  if (step.state === state) {
    return null;
  }
  const keys = new Set(projectSteps(document).map((each) => each.key));
  const states = Object.fromEntries(
    Object.entries(document.workflow?.states ?? {}).filter(
      ([key]) => keys.has(key) && key !== step.key,
    ),
  );
  const labels: Record<StepState, string> = {
    open: `Open step ${step.at + 1} again`,
    opened: `Step ${step.at + 1} opened in xTool Studio`,
    done: `Step ${step.at + 1} done`,
  };
  return workflowEdit(document, labels[state], {
    ...document.workflow,
    states: state === "open" ? states : { ...states, [step.key]: state },
  });
}

/**
 * The step that chooses the device that cuts what the O1 prints on a plate, counted
 * from 0: the X1 or the C1. Null where it cuts there already.
 */
export function cutterEdit(
  document: Document,
  plate: number,
  cutter: StepCutter,
): WorkflowEdit | null {
  const cutters = Array.from(
    { length: Math.max(platesOf(document), plate + 1) },
    (_, at) =>
      at === plate
        ? cutter === "c1"
          ? "c1"
          : ""
        : (document.workflow?.cutters?.[at] ?? ""),
  );
  return workflowEdit(
    document,
    `Cut plate ${plate + 1} on the ${cutter.toUpperCase()}`,
    { ...document.workflow, cutters },
  );
}

/**
 * The step that brings the workflow along where the plates get other numbers, as one is
 * removed or put in, null for a plate that goes: the device that cuts each plate, and how
 * far the user got with its steps. None where it stays as it is.
 */
export function workflowMoved(
  document: Document,
  to: (plate: number) => number | null,
): Operation[] {
  const workflow = document.workflow;
  if (!workflow) {
    return [];
  }
  const cutters: string[] = [];
  for (let plate = 0; plate < platesOf(document); plate += 1) {
    const now = to(plate);
    if (now !== null) {
      cutters[now] = workflow.cutters?.[plate] ?? "";
    }
  }
  const states = Object.entries(workflow.states ?? {}).flatMap(
    ([key, state]) => {
      const [plate, ...rest] = key.split(":");
      const now = to(Number(plate));
      return now === null ? [] : [[[now, ...rest].join(":"), state]];
    },
  );
  return (
    workflowEdit(document, "", {
      ...workflow,
      // A plate that comes between is cut on the X1 unless the user says.
      cutters: Array.from(cutters, (cutter) => cutter ?? ""),
      states: Object.fromEntries(states),
    })?.operations ?? []
  );
}

/** The step that chooses the mat of the C1 that it cuts on; null where it is that one already. */
export function matEdit(document: Document, mat: C1Mat): WorkflowEdit | null {
  return workflowEdit(document, `Cut on the ${mat} mat of the C1`, {
    ...document.workflow,
    mat,
  });
}
