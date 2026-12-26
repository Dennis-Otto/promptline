/**
 * The steps of a project made on several devices in xTool Studio, for the window and the
 * chat alike: a step opens alone, on its device, and is marked opened; the parts of the
 * offset test are written as files of xTool Studio and opened there. Promptline starts no
 * job and contacts no device: xTool Studio opens the file, and the user starts it there.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  type OffsetPair,
  type Offsets,
  offsetCutDocument,
  offsetFor,
  offsetPrintDocument,
  pairName,
} from "../shared/document/device-offset.ts";
import type { History } from "../shared/document/history.ts";
import type { ProcessModules } from "../shared/document/materials.ts";
import type { Document } from "../shared/document/model.ts";
import {
  type DeviceStep,
  deviceName,
  projectSteps,
  stepStateEdit,
  stepTitle,
  type WorkflowEdit,
  waitingFor,
} from "../shared/document/steps.ts";
import { documentXs } from "../shared/document/xs.ts";
import type { Text } from "../shared/i18n.ts";
import type { MarksPlacedNote, OpenInXtool } from "./project.ts";

/** What xTool Studio opened: the name of its tab, and of the tab of the state before, where it was opened before. */
export interface Opened {
  readonly tab: string;
  readonly earlier?: string;
  /** The alignment marks that the O1's step got for the X1 or the C1, or why not. */
  readonly marks?: MarksPlacedNote;
}

/** What opening the steps takes of the app. */
export interface StepHost {
  readonly history: History;
  /** Opens a step of the project in xTool Studio, as Project.openStepInXtool does. */
  readonly openStep: (
    key: string,
    offsets: Offsets,
    title: (step: DeviceStep, document: Document) => string,
    anyway?: boolean,
  ) => Promise<Opened | null>;
  readonly offsets: () => Offsets;
  readonly text: Text;
  /** Commits a step of the user's to the history, as the window's are. */
  readonly commit: (edit: WorkflowEdit) => void;
}

/**
 * Opens a step in xTool Studio, named by its number, its device and what it does, and
 * marks it opened where it was open. What xTool Studio opened, or null where the user
 * cancelled or it couldn't be opened, which the user is told.
 */
export async function openStep(
  host: StepHost,
  key: string,
  // Whether the user said already that they set missing values in xTool Studio.
  anyway?: boolean,
): Promise<Opened | null> {
  // The name of the file names the plate already.
  const went = await host.openStep(
    key,
    host.offsets(),
    (step, document) => stepTitle(host.text, step, document, false),
    anyway,
  );
  if (went) {
    const document = host.history.document;
    const step = projectSteps(document).find((each) => each.key === key);
    const edit =
      step?.state === "open" ? stepStateEdit(document, step, "opened") : null;
    if (edit) {
      host.commit(edit);
    }
  }
  return went;
}

/**
 * What the window asks before it opens a step whose material goes through another step
 * first that isn't done, such as the cut of the X1 before the O1 printed; null where
 * nothing waits, or the drawing has no such step.
 */
export function waitQuestion(
  document: Document,
  key: string,
  text: Text,
): string | null {
  const all = projectSteps(document);
  const step = all.find((each) => each.key === key);
  const first = step ? waitingFor(all, step)[0] : undefined;
  return step && first
    ? text("steps.waitConfirm", {
        before: first.at + 1,
        // What a step waits for is always a print of the O1.
        device: deviceName(first.device),
        at: step.at + 1,
      })
    : null;
}

/**
 * The step that Open in xTool Studio opens of a plate that several devices make: the
 * first of the plate that isn't done, else its last; null for a plate of one device,
 * which opens whole.
 */
export function nextOfPlate(
  document: Document,
  plate: number,
): DeviceStep | null {
  const mine = projectSteps(document).filter((each) => each.plate === plate);
  if (new Set(mine.map((each) => each.device)).size < 2) {
    return null;
  }
  return (
    mine.find((each) => each.state !== "done") ?? (mine.at(-1) as DeviceStep)
  );
}

/** A part of the offset test: the print of the O1, or the lines of the device after it. */
export type OffsetPart = "print" | "cut";

/**
 * Writes a part of the offset test of a pair of devices as a file of xTool Studio into a
 * folder and opens it there: the print, or the lines moved by the offset kept already,
 * which their file names. xTool Studio only shows the tab again that a path has open, as
 * it was (xtool.ts): under one name, a second test made the lines of the first, and the
 * offset read off them was added once more. The file, or what xTool Studio said where it
 * didn't open.
 */
export async function openOffsetTest(
  folder: string,
  pair: OffsetPair,
  part: OffsetPart,
  offsets: Offsets,
  text: Text,
  modules: ProcessModules,
  open: OpenInXtool,
): Promise<{ readonly file: string } | { readonly refused: string }> {
  const kept = part === "cut" ? offsetFor(offsets, pair) : null;
  const name =
    text(part === "print" ? "offset.printFile" : "offset.cutFile", {
      pair: pairName(pair).replace(" → ", "-"),
    }) + (kept ? ` (x ${kept.x}, y ${kept.y})` : "");
  const document =
    part === "print"
      ? offsetPrintDocument(name)
      : offsetCutDocument(pair, kept, name);
  const made = documentXs(document, name, Date.now(), randomUUID, modules);
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, `${name}.xs`);
  await writeFile(file, made.bytes);
  const refused = await open(file);
  return refused ? { refused } : { file };
}
