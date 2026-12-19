/**
 * The 3D pictures that Promptline renders itself, without SolidCraft, as render_3d
 * asks for them: the main process plans each picture (src/shared/solid/stills.ts) and
 * the page of the window draws them with three.js, lit with shadows, as its 3D view
 * draws the model. The page says after each picture that it is still at work, so that
 * many pictures take as long as they need, and one that hangs ends in time.
 */
import type * as Electron from "electron";
import { pictureSize } from "../shared/document/image.ts";
import type { SolidModel } from "../shared/solid/model.ts";
import type { StillPlan } from "../shared/solid/stills.ts";
import { askPage, LATE, TOO_LONG, type Unavailable } from "./page.ts";

/** What the page draws: the model, the plan of each picture and their size in pixels. */
export interface StillsRequest {
  readonly model: SolidModel;
  readonly plans: readonly StillPlan[];
  readonly width: number;
  readonly height: number;
}

/** The pictures as JPEGs, in the order of their plans, and a sheet of all of them, numbered. */
export interface Stills {
  readonly pictures: readonly Uint8Array[];
  readonly sheet: Uint8Array;
}

/** Draws pictures of the model; why not where the window can't. */
export type AskStills = (
  request: StillsRequest,
) => Promise<Stills | Unavailable>;

/** How long the page has for the first picture, and for each after it, in milliseconds. */
export const STILL_TIMEOUT = 45_000;

/** How long the page has for all the pictures of one request at most, in milliseconds. */
export const STILLS_LONGEST = 300_000;

/** Whether bytes are a JPEG. */
function isJpeg(bytes: unknown): bytes is Uint8Array {
  return bytes instanceof Uint8Array && pictureSize(bytes)?.type === "jpeg";
}

/** Asks the page of the window to draw the pictures of a request. */
export function pageStills(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = STILL_TIMEOUT,
  longest: number = STILLS_LONGEST,
): AskStills {
  const ask = askPage<StillsRequest, Stills>(
    ipc,
    window,
    "model-stills",
    (answer) => {
      // The page says why where it drew nothing, such as without WebGL.
      if (typeof answer === "string") {
        return { unavailable: answer };
      }
      const raw = answer as { pictures?: unknown; sheet?: unknown } | null;
      return raw &&
        Array.isArray(raw.pictures) &&
        raw.pictures.every(isJpeg) &&
        isJpeg(raw.sheet)
        ? { pictures: raw.pictures, sheet: raw.sheet }
        : { unavailable: "the window drew no pictures of the model" };
    },
    timeout,
    longest,
  );
  return async (request) => {
    const answer = await ask(request);
    if ("unavailable" in answer && answer.unavailable === LATE) {
      return {
        unavailable: `the window drew no picture within ${timeout / 1000} s: ask for fewer pixels or fewer pictures at once`,
      };
    }
    if ("unavailable" in answer && answer.unavailable === TOO_LONG) {
      return {
        unavailable: `the window was still drawing after ${longest / 1000} s: ask for fewer pictures at once`,
      };
    }
    return "unavailable" in answer ||
      answer.pictures.length === request.plans.length
      ? answer
      : { unavailable: "the window drew no pictures of the model" };
  };
}
