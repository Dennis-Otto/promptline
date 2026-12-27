/**
 * What a machine does in a job, layer by layer: the process with the laser's values and
 * its module, the C1's tool with what it takes, or the inks of the O1. A run of an order
 * and a result keep it, so that anybody sees afterwards with what the thing was made. It
 * is read from the drawing as it goes to xTool Studio, or from the file as the user left
 * it there. Plain functions, so that the window, the main process and the tests share
 * them.
 */
import {
  C1_TOOL_INFO,
  type C1Settings,
  type C1Tool,
  c1Default,
  c1Problem,
  c1SettingsOf,
  c1Takes,
  c1ToolOf,
} from "../document/c1-tools.ts";
import { laserText, valueText } from "../document/laser-text.ts";
import {
  isLaserMachine,
  isO1,
  type Machine,
  machineOf,
  O1_PROCESSES,
  takesModules,
} from "../document/machines.ts";
import { type OwnWork, ownWorkKey } from "../document/material-library.ts";
import {
  DEFAULT_MODULE,
  DEFAULT_MODULES,
  isModule,
  type Laser,
  type LaserModule,
  laserKey,
  laserOn,
  laserOnly,
  laserProblem,
  MODULE_NAMES,
  moduleKind,
  moduleOf,
  type ProcessModules,
} from "../document/materials.ts";
import {
  CUT_MODES,
  type CutMode,
  type Document,
  type DrawObject,
  type Id,
  PROCESSES,
  type Process,
} from "../document/model.ts";
import {
  PASS_INKS,
  type PassInk,
  type PrintPass,
} from "../document/print-passes.ts";
import { type Locale, type MessageKey, textOf } from "../i18n.ts";

/** What the machine does on a layer, with one process. */
export interface WorkValues {
  /** The name of the layer. */
  readonly layer: string;
  readonly process: Process;
  /** The module of the X1 that ran it; none on another machine. */
  readonly module?: LaserModule;
  /** What the laser does; none where nothing said it, or on a machine without one. */
  readonly laser?: Laser;
  /** The tool of the C1 and what it takes. */
  readonly c1?: C1Settings;
  /** How the knife of the C1 cuts. */
  readonly cutMode?: CutMode;
  /** The inks of the print passes of the O1, in their order; none for a print as any. */
  readonly inks?: readonly PassInk[];
}

/** The most lines of values that a run keeps, which a drawing with more has cut short. */
export const MAX_WORKS = 40;

/** The longest name of a layer that a run keeps. */
const MAX_LAYER = 60;

/**
 * The name of the machine of a job, as a run keeps it: X1, also round a cup and inside a
 * crystal, O1 or C1, the name of one of the user's own, or "" for none.
 */
export function jobDevice(
  document: Document,
  own: readonly Machine[] = [],
): string {
  const machine = machineOf(document.artboard, own);
  return isO1(machine?.id)
    ? "O1"
    : isLaserMachine(machine?.id)
      ? "X1"
      : machine?.id === "c1"
        ? "C1"
        : (machine?.name ?? "");
}

/** What the tool of the C1 on a layer takes: the pressure, the speed and the passes also where xTool Studio's hold, the rest where given. */
function c1Values(layer: Document["layers"][number], tool: C1Tool): C1Settings {
  const given = c1SettingsOf(layer);
  return {
    tool,
    ...Object.fromEntries(
      c1Takes(tool).flatMap((key) => {
        const value =
          given[key] ??
          (key === "pressure" || key === "speed" || key === "passes"
            ? c1Default(tool, key)
            : undefined);
        return value === undefined ? [] : [[key, value]];
      }),
    ),
  };
}

/**
 * What the machine of a drawing does on each layer that shows, a line for each process
 * of its objects. `own` has the values of the objects with a process of their own, and
 * `passes` the pass that each picture of a print of the O1 prints.
 */
export function jobValues(
  document: Document,
  modules: ProcessModules = DEFAULT_MODULES,
  own: OwnWork = {},
  passes?: ReadonlyMap<Id, PrintPass>,
): WorkValues[] {
  const machine = machineOf(document.artboard)?.id;
  const works: WorkValues[] = [];
  for (const layer of document.layers) {
    const inks = new Map<Process, Set<PassInk>>();
    for (const id of layer.visible ? layer.objects : []) {
      const object = document.objects[id] as DrawObject;
      const process = object.process ?? layer.process;
      if (
        object.helper === true ||
        process === "none" ||
        (isO1(machine) && !O1_PROCESSES.includes(process))
      ) {
        continue;
      }
      const said = inks.get(process) ?? new Set<PassInk>();
      inks.set(process, said);
      if (isO1(machine) && object.kind === "image") {
        const pass = passes?.get(id);
        for (const { ink, hidden } of pass
          ? [pass]
          : (object.passes?.passes ?? [])) {
          if (!hidden) {
            said.add(ink);
          }
        }
      }
    }
    for (const [process, said] of inks) {
      const base = { layer: layer.name.slice(0, MAX_LAYER), process };
      if (isO1(machine)) {
        works.push({ ...base, ...(said.size > 0 ? { inks: [...said] } : {}) });
      } else if (machine === "c1") {
        // Every work has a tool of the C1; only none has none.
        const tool = c1ToolOf({ ...layer, process }) as C1Tool;
        works.push({
          ...base,
          c1: c1Values({ ...layer, process }, tool),
          ...(layer.cutMode ? { cutMode: layer.cutMode } : {}),
        });
      } else {
        const laser =
          laserOn(layer, process) ?? own[ownWorkKey(layer.id, process)];
        works.push({
          ...base,
          ...(takesModules(machine) && moduleKind(process)
            ? { module: moduleOf({ process, module: layer.module }, modules) }
            : {}),
          ...(laser ? { laser: laserOnly(laser) } : {}),
        });
      }
    }
  }
  return works.slice(0, MAX_WORKS);
}

/** Whether a value is one of a list of words. */
const oneOf = <T extends string>(
  list: readonly T[],
  value: unknown,
): value is T => (list as readonly unknown[]).includes(value);

/** What a layer did as a file has it, or null where it is none; a wrong part of it goes. */
export function workFrom(raw: unknown): WorkValues | null {
  const { layer, process, module, laser, c1, cutMode, inks } = (raw ??
    {}) as Record<string, unknown>;
  if (typeof layer !== "string" || !oneOf(PROCESSES, process)) {
    return null;
  }
  const known = Array.isArray(inks)
    ? inks.filter((each) => oneOf(PASS_INKS, each))
    : [];
  return {
    layer: layer.slice(0, MAX_LAYER),
    process,
    ...(isModule(module) ? { module } : {}),
    ...(laserProblem(laser) === null
      ? { laser: laserOnly(laser as Laser) }
      : {}),
    ...(c1Problem(c1) === null ? { c1: c1 as C1Settings } : {}),
    ...(oneOf(CUT_MODES, cutMode) ? { cutMode } : {}),
    ...(known.length > 0 ? { inks: known } : {}),
  };
}

/** A key of what a layer did without its name, the same for the same work. */
export function workKey(work: WorkValues): string {
  const { process, module, laser, c1, cutMode, inks } = work;
  return JSON.stringify([
    process,
    module ?? "",
    laserKey(laser),
    c1 ? Object.entries(c1).sort() : [],
    cutMode ?? "",
    inks ?? [],
  ]);
}

/** Whether two jobs did the same, whatever their layers are called. */
export function sameWork(
  one: readonly WorkValues[],
  two: readonly WorkValues[],
): boolean {
  const keys = (works: readonly WorkValues[]) =>
    [...new Set(works.map(workKey))].sort().join("\n");
  return keys(one) === keys(two);
}

/** What was done on a layer, in a word: the process, on the O1 the print, on the C1 what its tool does. */
export function doneText(
  work: Pick<WorkValues, "process" | "c1">,
  device: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  if (device === "O1" || (work.c1 && isPrint(work.c1.tool as C1Tool))) {
    return text("process.print");
  }
  return text(`process.${work.process as Exclude<Process, "none">}`);
}

const isPrint = (tool: C1Tool) => C1_TOOL_INFO[tool].family === "print";

/** The values of what was done on a layer, in words: the module and the laser's values, the tool of the C1, or the inks. Empty where nothing gave any. */
export function valuesText(work: WorkValues, locale: Locale): string {
  const text = textOf(locale);
  const { process, module, laser, c1, cutMode, inks } = work;
  if (inks) {
    return inks.map((ink) => text(`pass.ink.${ink}`)).join(" + ");
  }
  if (c1) {
    const { tool, ...values } = c1;
    return [
      text(`c1.tool.${tool as C1Tool}`),
      ...(cutMode ? [text(`layers.cutMode.${cutMode}`)] : []),
      ...Object.entries(values).flatMap(([key, value]) =>
        value === false
          ? []
          : [c1ValueText(key as keyof typeof values, value, locale)],
      ),
    ].join(", ");
  }
  return laser
    ? [
        ...(module ? [MODULE_NAMES[module]] : []),
        laserText(laser, process, module ?? DEFAULT_MODULE, locale),
      ].join(", ")
    : "";
}

/** A value of the C1's tool in words, such as "Pressure 50", "3×", "Gold" or, for one that is only on, "Bleed". */
function c1ValueText(
  key: Exclude<keyof C1Settings, "tool">,
  value: string | number | true,
  locale: Locale,
): string {
  const text = textOf(locale);
  if (typeof value === "string") {
    return text(`c1.${key}.${value}` as MessageKey);
  }
  return key === "passes"
    ? `${value}×`
    : value === true
      ? text(`c1.${key}`)
      : `${text(`c1.${key}`)} ${valueText(value, locale)}`;
}

/** What was done on a layer as one line: "Outline: Cut, CO2 55 W, 60 %, 12 mm/s, 1×". */
export function workText(
  work: WorkValues,
  device: string,
  locale: Locale,
): string {
  const values = valuesText(work, locale);
  return `${work.layer}: ${doneText(work, device, locale)}${values ? `, ${values}` : ""}`;
}
