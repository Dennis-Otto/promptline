/**
 * The edits of the window that the main process works out: steps, nesting, inlays, models that
 * were dropped, and pieces with a name each.
 */

import type { Id } from "../../shared/document/model.ts";
import { MAX_NEST_SPACE } from "../../shared/document/nest.ts";
import type { PersonalResult } from "../../shared/document/personal-job.ts";
import { personalRequest } from "../../shared/document/personalize.ts";
import {
  looseParts,
  nestParts,
  platesOf,
  withWhatLiesOn,
} from "../../shared/document/plates.ts";
import {
  drawingSheet,
  sheetMarksAfter,
} from "../../shared/document/shared-sheet.ts";
import { assembleHere } from "../assemble.ts";
import { flatIpc } from "../flat-ipc.ts";
import { inlayShown } from "../inlay.ts";
import { nestShown, personalShown } from "../nesting.ts";
import { paperIpc } from "../papercraft-ipc.ts";
import { personalFonts, planOf, windowAskOf } from "../personalize.ts";
import type { AsksPart } from "./asks.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { StepsPart } from "./steps.ts";

export function startEdits(
  { electron, history, work, materials, current }: AppHost,
  { changed, nesting, showLook }: DrawingPart,
  { fonts }: AsksPart,
  { ownDrawing }: PicturesPart,
  { papercraft }: StepsPart,
) {
  const { ipcMain, dialog, BrowserWindow } = electron;
  // A step by hand: the history checks it, as every step of an agent, and commits it.
  ipcMain.handle("edit", (_event, request: unknown) => {
    const { label, operations, joins, tab } = (request ?? {}) as Record<
      string,
      unknown
    >;
    if (typeof label !== "string" || !Array.isArray(operations)) {
      return "A step needs a label and a list of operations.";
    }
    // The page made it from the drawing of a tab: where another tab shows meanwhile, its
    // ids name other objects, as those of every drawing count from 1.
    if (typeof tab === "number" && tab !== current.tabs?.active) {
      return "The step is of the drawing of another tab.";
    }
    try {
      changed(
        history.commit({
          label,
          author: { kind: "user" },
          operations,
          // The nudges in a row of the page, one step to undo.
          ...(typeof joins === "string" ? { joins } : {}),
        }),
      );
      return null;
    } catch (error) {
      // A DocumentError, or the TypeError of an operation that is no operation.
      return (error as Error).message;
    }
  });
  // The nesting of the window's button, beside the main process: each way that it
  // tries shows, its result is one step of the user, and Escape ends it.
  ipcMain.handle("nest", async (_event, request: unknown) => {
    const { ids, turn, sheet, gap, margin } = (request ?? {}) as Record<
      string,
      unknown
    >;
    // The space between the parts and to the edges, as the fields of the window say it.
    const space = (value: unknown) =>
      typeof value === "number" && value >= 0 && value <= MAX_NEST_SPACE
        ? value
        : undefined;
    const document = history.document;
    // A locked object stays where it is, as for the chat, and keeps its room.
    const found = (Array.isArray(ids) ? ids : []).filter(
      (id): id is Id =>
        typeof id === "string" &&
        id in document.objects &&
        !document.objects[id]?.locked,
    );
    // Within the sheet that the O1 and the cutter of the drawing both take.
    const shared = sheet === true ? drawingSheet(document) : undefined;
    const { parts, kept } = looseParts(
      document,
      withWhatLiesOn(document, nestParts(document, found), space(margin)),
    );
    if (parts.length === 0) {
      return kept > 0 ? { left: 0, plates: platesOf(document), kept } : null;
    }
    let result: { left: number; plates: number; kept: number } | null = null;
    await nestShown(
      nesting,
      history,
      {
        parts,
        turn: turn === true,
        gap: space(gap),
        margin: space(margin),
        ...(shared ? { sheet: shared } : {}),
      },
      (look) =>
        showLook(
          look && look.kind === "nesting" ? { ...look, window: true } : look,
        ),
      (made) => {
        result = { left: made.left, plates: made.plates, kept };
        if (made.operations.length > 0) {
          changed(
            history.commit({
              label: made.label,
              author: { kind: "user" },
              operations: [
                ...made.operations,
                ...(shared
                  ? sheetMarksAfter(
                      document,
                      made.operations,
                      shared,
                      made.placed.map((part) => part.plate),
                    )
                  : []),
              ],
            }),
          );
        }
      },
    );
    return result;
  });
  ipcMain.handle("nest-cancel", () => nesting.cancel());
  // The parts put together in 3D by their joints, in the thread of the work.
  ipcMain.handle("assemble", () =>
    assembleHere(history, materials.list(), work, changed),
  );
  // The window's papercraft: a model unfolded into paper, its pieces shown as they
  // come and nested beside the main process, one step of the user.
  paperIpc({
    ipcMain,
    dialog,
    BrowserWindow,
    history,
    changed,
    work,
    nesting,
    show: showLook,
    parts: papercraft,
    locale: () => current.locale,
  });
  // The window's models of 3D in flat parts: a file chosen or dropped onto the window,
  // taken apart, nested and put together in 3D, one step of the user.
  const droppedModel = flatIpc({
    ipcMain,
    dialog,
    BrowserWindow,
    history,
    changed,
    work,
    nesting,
    show: showLook,
    solidcraft: papercraft.solidcraft,
    materials,
  });
  // The inlay of the window's sheet: the step that the page made, its inserts nested
  // beside the main process with each way shown, and all of it one step of the user,
  // which Escape keeps without the nesting.
  ipcMain.handle("inlay", async (_event, request: unknown) => {
    const { label, operations } = (request ?? {}) as Record<string, unknown>;
    if (typeof label !== "string" || !Array.isArray(operations)) {
      return { refused: "An inlay needs a label and a list of operations." };
    }
    try {
      const outcome = await inlayShown(
        nesting,
        history,
        { label, operations },
        (look) =>
          showLook(
            look && look.kind === "nesting" ? { ...look, window: true } : look,
          ),
        (step, made) =>
          changed(
            history.commit({
              label: step,
              author: { kind: "user" },
              operations: made,
            }),
          ),
      );
      return outcome.kind === "cancelled"
        ? null
        : { nested: outcome.nested, plates: platesOf(history.document) };
    } catch (error) {
      // A DocumentError, or the TypeError of an operation that is no operation.
      return { refused: (error as Error).message };
    }
  });
  // A series of names of the window's sheet: what becomes of each name, which the
  // sheet shows before anything is made, from the work thread; then the series
  // itself, made and nested beside the main process as one step of the user, each
  // copy and each way shown as it comes. Escape ends it, and nothing changes.
  const systemFont = (family: string) => fonts.bytes(family);
  ipcMain.handle("personalize-plan", async (_event, raw: unknown) => {
    const ask = windowAskOf(raw);
    if (!ask) {
      return { error: "That is no series of names." };
    }
    try {
      const document = history.document;
      const request = personalRequest(document, ask);
      return { lines: await planOf(work, document, request, systemFont) };
    } catch (error) {
      return { error: (error as Error).message };
    }
  });
  ipcMain.handle("personalize", async (_event, raw: unknown) => {
    const ask = windowAskOf(raw);
    if (!ask) {
      return { error: "That is no series of names." };
    }
    try {
      const request = personalRequest(history.document, ask);
      const bytes = await ownDrawing.own(personalFonts)(
        history.document,
        request,
        systemFont,
      );
      let made = null as PersonalResult | null;
      await personalShown(
        nesting,
        history,
        { request, fonts: bytes, layout: ask.layout },
        showLook,
        (result) => {
          made = result;
          changed(
            history.commit({
              label: result.label,
              author: { kind: "user" },
              operations: result.operations,
            }),
          );
        },
        true,
      );
      return made
        ? {
            copies: made.copies.length,
            left: made.left,
            plates: made.plates,
            unplaced: made.unplaced ?? [],
          }
        : null;
    } catch (error) {
      return { error: (error as Error).message };
    }
  });
  return { droppedModel };
}

/** What the other parts of the app take from this one. */
export type EditsPart = ReturnType<typeof startEdits>;
