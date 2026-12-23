/**
 * The depth maps and the sharpness of pictures, which the window works out with models of its
 * own, and the live video of the X1.
 */

import type { DepthLook } from "../../shared/depth-look.ts";
import { machineOf } from "../../shared/document/machines.ts";
import {
  DEPTH_METHODS,
  type DepthMethod,
} from "../../shared/document/model.ts";
import { keepAtPpiEdit } from "../../shared/document/ppi.ts";
import { makeDepthMap } from "../depth-maps.ts";
import { DepthModel, depthModelSpec, diskFiles } from "../depth-model.ts";
import { coverKeeper, coverMeasure } from "../pass-cover.ts";
import { PhoneLive } from "../phone/live.ts";
import { ppiKeeper } from "../picture-ppi.ts";
import { pictureDecoder } from "../print-passes.ts";
import { UPSCALE_WORDS, upscaleModelSpec } from "../upscale-model.ts";
import { liveHandlers } from "../x1/live-ipc.ts";
import type { AsksPart } from "./asks.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { PicturesPart } from "./pictures.ts";

export function startDepth(
  {
    electron,
    paths,
    history,
    environment,
    work,
    live,
    appWindow,
    appWindows,
    current,
  }: AppHost,
  { changed }: DrawingPart,
  { askGeometry }: AsksPart,
  { ownDrawing, pictureJobs, attached }: PicturesPart,
  { generate }: PictureWorkPart,
) {
  const { net, ipcMain } = electron;
  // The model of depth maps, downloaded at the first one; each window shows how a
  // depth map comes along, above its canvas.
  const modelFolder = paths.models;
  const depthModel = modelFolder
    ? new DepthModel(
        modelFolder,
        (url) => net.fetch(url),
        () => depthModelSpec(environment),
      )
    : undefined;
  const showDepth = (look: DepthLook | null) => {
    for (const window of appWindows()) {
      window.webContents.send("depth-progress", look);
    }
  };
  current.showDepth = showDepth;
  // The live video on the phones: remuxed once for all of them, while one watches; the
  // window's worker makes still pictures where a phone plays no video.
  const phoneLive = live
    ? new PhoneLive(live.live, live.clock, (on) => {
        const window = appWindow();
        window?.webContents.send("live-frames", on);
      })
    : null;
  // The live video of the X1's cameras: each window hears how it stands, and the chat
  // switches the live view of the window of the drawing on and off.
  const liveView =
    live && phoneLive
      ? liveHandlers(
          ipcMain,
          live.live,
          live.channel,
          history,
          (status) => {
            for (const window of appWindows()) {
              window.webContents.send("laser-live-state", status);
            }
          },
          (request) => {
            const window = appWindow();
            window?.webContents.send("live-view", {
              camera: request.camera,
              on: request.on,
            });
            return window !== null;
          },
          live.clock,
          // The still pictures of the window's worker, for a phone that plays no video.
          (jpeg) => phoneLive.frame(jpeg),
        )
      : null;
  current.phoneAsked = { n: 0, on: false, camera: "far" };
  const depthHost = {
    history,
    geometry: ownDrawing.own(askGeometry),
    depthModel: depthModel && {
      bytes: ownDrawing.own(
        (progress: (received: number, total: number) => void) =>
          depthModel.bytes(progress),
      ),
    },
    generate,
    pictureJobs,
    attachment: attached.read,
    pictureModel: () => current.settings.pictureModel,
    showDepth,
  };
  // A depth map of the window's button, as one step of the user: its id, or the job
  // of the picture model that draws it; null where none came, as the window shows.
  ipcMain.handle("depth-map", async (_event, request: unknown) => {
    const { id, method, invert } = (request ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !(id in history.document.objects)) {
      return null;
    }
    try {
      return await makeDepthMap(
        depthHost,
        {
          id,
          method: DEPTH_METHODS.includes(method as DepthMethod)
            ? (method as DepthMethod)
            : "local",
          invert: invert === true ? true : undefined,
        },
        (label, operations) =>
          changed(
            history.commit({ label, author: { kind: "user" }, operations }),
          ),
      );
    } catch {
      return null;
    }
  });
  // The model that makes pictures sharp, downloaded at the first one, which the
  // window runs in a worker of its own, for upscale_picture and the keeper of 500 PPI.
  const upscaleModel = modelFolder
    ? new DepthModel(
        modelFolder,
        (url) => net.fetch(url),
        () => upscaleModelSpec(environment),
        diskFiles,
        UPSCALE_WORDS,
      )
    : undefined;
  // Generated pictures kept at 500 pixels per inch of their size: made again from the
  // picture that they came as after each step that changes it, in the background.
  const ppi = ppiKeeper({
    history,
    geometry: askGeometry,
    upscaleModel,
    lines: ({ artboard }) =>
      machineOf(artboard, current.settings.machines)?.linesPerMm,
    showDepth,
    changed,
  });
  // What the masks of the print passes cover, measured after each step that changes
  // them, for the ink of the price.
  const covers = coverKeeper({
    history,
    measure: coverMeasure(pictureDecoder(electron.nativeImage), work),
    changed,
  });
  history.committed = (step) => {
    ppi.committed(step);
    covers.committed();
  };
  // A picture brought to 500 pixels per inch by the button of the inspector, as one
  // step of the user: its pixels as they are now become what it is made from.
  ipcMain.handle("picture-ppi", (_event, id: unknown) => {
    const edit =
      typeof id === "string" ? keepAtPpiEdit(history.document, id) : null;
    if (!edit) {
      return false;
    }
    changed(
      history.commit({
        label: edit.label,
        author: { kind: "user" },
        operations: edit.operations,
      }),
    );
    return true;
  });
  return {
    modelFolder,
    depthModel,
    showDepth,
    phoneLive,
    liveView,
    depthHost,
    upscaleModel,
    ppi,
  };
}

/** What the other parts of the app take from this one. */
export type DepthPart = ReturnType<typeof startDepth>;
