/**
 * The larger models that the window runs: a picture as a model in 3D, its subject cut out, its
 * lines and its text, and what the user says to the chat, each downloaded at its first use.
 */

import { dataUrlBytes } from "../../shared/base64.ts";
import { DocumentError } from "../../shared/document/model.ts";
import {
  type ReadText,
  readTextOf,
  TEXT_LONGEST,
  TEXT_QUIET,
} from "../../shared/document/text-read.ts";
import { type SpeechKind, speechKind } from "../../shared/speech/kinds.ts";
import { falModel, falQueue } from "../fal.ts";
import {
  FAL_PIXELS,
  IMAGE3D_LONGEST,
  IMAGE3D_QUIET,
  type Image3dHost,
  type Image3dMethod,
  image3dOf,
  model3dLook,
  stageOf,
} from "../image3d.ts";
import {
  IsnetModel,
  isnetSpec,
  LinesModel,
  linesSpec,
  SamModel,
  samSpec,
  TextModel,
  TriposrModel,
  textSpec,
  triposrSpec,
} from "../image3d-model.ts";
import type { Workspace } from "../mcp/workspace.ts";
import { askPage } from "../page.ts";
import { SpeechModel, speechMegabytes, speechSpec } from "../speech-model.ts";
import type { Work } from "../work/jobs.ts";
import type { AsksPart } from "./asks.ts";
import type { DepthPart } from "./depth.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";

export function startModels(
  { electron, history, environment, keys, work, current }: AppHost,
  { changed }: DrawingPart,
  { pageWindow, askGeometry }: AsksPart,
  { shrink, ownDrawing }: PicturesPart,
  { modelFolder, showDepth, depthHost, upscaleModel, depthModel }: DepthPart,
) {
  const { net, ipcMain } = electron;
  // TripoSR, which makes models of 3D of pictures here on the computer, downloaded at
  // the first one into the folder of models; the window's worker reads its files from
  // app://bundle/models/ once they are checked.
  current.triposr = modelFolder
    ? new TriposrModel(
        modelFolder,
        (url) => net.fetch(url),
        () => triposrSpec(environment),
      )
    : undefined;
  // ISNet, which cuts the subject out of a photo before TripoSR sees it, downloaded
  // at the first picture whose background isn't clear, the same way.
  current.isnet = modelFolder
    ? new IsnetModel(
        modelFolder,
        (url) => net.fetch(url),
        () => isnetSpec(environment),
      )
    : undefined;
  // The model of line drawings, which draws a picture as clean lines, downloaded at
  // the first line drawing, the same way.
  current.lines = modelFolder
    ? new LinesModel(
        modelFolder,
        (url) => net.fetch(url),
        () => linesSpec(environment),
      )
    : undefined;
  // SlimSAM, which cuts out the object at a point of a picture, downloaded at the
  // first object cut out, the same way.
  current.sam = modelFolder
    ? new SamModel(
        modelFolder,
        (url) => net.fetch(url),
        () => samSpec(environment),
      )
    : undefined;
  // The language data of Tesseract, which reads the text of a picture, downloaded at
  // the first text read, the same way.
  current.languageData = modelFolder
    ? new TextModel(
        modelFolder,
        (url) => net.fetch(url),
        () => textSpec(environment),
      )
    : undefined;
  // The two Whispers, which write down what the user says to the chat: the page takes the
  // larger where the graphics card runs it, downloaded once the user said yes.
  const whisper = (kind: SpeechKind, folder: string) =>
    new SpeechModel(
      kind,
      folder,
      (url) => net.fetch(url),
      () => speechSpec(kind, environment),
    );
  current.speech = modelFolder
    ? {
        turbo: whisper("turbo", modelFolder),
        small: whisper("small", modelFolder),
      }
    : undefined;
  // The window's text of a picture, which it says every few seconds that it reads.
  const askText = askPage<{ src: string }, ReadText>(
    ipcMain,
    pageWindow,
    "text",
    (answer) =>
      readTextOf(answer) ?? {
        unavailable: typeof answer === "string" ? answer : "it read no text",
      },
    TEXT_QUIET,
    TEXT_LONGEST,
  );
  const readText = async (src: string): Promise<ReadText> => {
    const answer = await askText({ src });
    if ("unavailable" in answer) {
      throw new DocumentError(answer.unavailable);
    }
    return answer;
  };
  // The window's model of a picture, a GLB, which it says every few seconds that it
  // makes, while the bar shows each stage.
  const askImage3d = askPage<{ src: string }, Uint8Array>(
    ipcMain,
    pageWindow,
    "image3d",
    (answer) =>
      answer instanceof Uint8Array
        ? answer
        : {
            unavailable:
              typeof answer === "string" ? answer : "it made no model",
          },
    IMAGE3D_QUIET,
    IMAGE3D_LONGEST,
  );
  ipcMain.on("image3d-progress", (_event, _id: unknown, sent: unknown) => {
    const stage = stageOf(sent);
    if (stage) {
      showDepth(model3dLook(stage));
    }
  });
  // TripoSR's files for the window's worker, downloaded where they aren't there, as
  // the bar shows; why not where they don't come.
  ipcMain.handle("image3d-model", async () => {
    if (!current.triposr) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await current.triposr.files((received, total) =>
        showDepth({
          kind: "model3d-download",
          model: "triposr",
          received,
          total,
        }),
      );
      return current.triposr.addresses();
    } catch (error) {
      showDepth({ kind: "model3d-failed", why: (error as Error).message });
      return { why: (error as Error).message };
    }
  });
  // ISNet's file for the window's worker, downloaded where it isn't there, as the bar
  // shows; why not where it doesn't come, which the page tells the agent, or it
  // clears a plain background as before.
  ipcMain.handle("image3d-cutter", async () => {
    if (!current.isnet) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await current.isnet.files((received, total) =>
        showDepth({
          kind: "model3d-download",
          model: "isnet",
          received,
          total,
        }),
      );
      return current.isnet.addresses();
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  // The file of the model of line drawings for the window's worker, downloaded where
  // it isn't there, as the bar shows; why not where it doesn't come.
  ipcMain.handle("lines-model", async () => {
    if (!current.lines) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await current.lines.files((received, total) =>
        showDepth({
          kind: "model3d-download",
          model: "lines",
          received,
          total,
        }),
      );
      return current.lines.addresses();
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  // The language data for Tesseract in the window, downloaded where they aren't there,
  // as the bar shows; why not where they don't come.
  ipcMain.handle("text-model", async () => {
    if (!current.languageData) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await current.languageData.files((received, total) =>
        showDepth({
          kind: "model3d-download",
          model: "text",
          received,
          total,
        }),
      );
      return current.languageData.addresses();
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  /** The files of a Whisper, downloaded where they aren't there, as the bar shows. */
  const whisperFiles = (model: SpeechModel) =>
    model.files((received, total) =>
      showDepth({ kind: "model3d-download", model: "speech", received, total }),
    );
  // Whether the user can dictate now: "here" where the Whisper that the page takes is
  // there, "fetched" where it downloaded just now, after they said yes to its size, and
  // "declined" where they said no; why not where it doesn't come, as the bar says too.
  ipcMain.handle("speech-offer", async (_event, asked: unknown) => {
    const kind = speechKind(asked);
    const model = kind && current.speech?.[kind];
    if (!model) {
      return { why: "this app keeps no folder of models" };
    }
    if (model.here()) {
      return "here";
    }
    if (!(await current.dialogs.speechModel(speechMegabytes(kind)))) {
      return "declined";
    }
    try {
      await whisperFiles(model);
      showDepth({ kind: "speech-ready" });
      return "fetched";
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  // The files of a Whisper for the window's worker, each checked first; why not where
  // one doesn't come.
  ipcMain.handle("speech-model", async (_event, asked: unknown) => {
    const kind = speechKind(asked);
    const model = kind && current.speech?.[kind];
    if (!model) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await whisperFiles(model);
      return model.addresses();
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  // SAM's files for the window's worker, downloaded where they aren't there, as the
  // bar shows; why not where they don't come.
  ipcMain.handle("sam-model", async () => {
    if (!current.sam) {
      return { why: "this app keeps no folder of models" };
    }
    try {
      await current.sam.files((received, total) =>
        showDepth({
          kind: "model3d-download",
          model: "sam",
          received,
          total,
        }),
      );
      return current.sam.addresses();
    } catch (error) {
      return { why: (error as Error).message };
    }
  });
  // Models of 3D of pictures, here by the window or online by fal.ai with the user's key.
  const image3dHost: Image3dHost = {
    window: (src) => askImage3d({ src }),
    falKey: () => keys.get("fal"),
    online: (key, picture) =>
      falModel(
        {
          fetch: (url, init) => net.fetch(url, init),
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          now: Date.now,
          queue: falQueue(environment),
        },
        key,
        picture,
      ),
    // The picture goes no larger than TRELLIS sees it.
    shrink: (picture) => {
      const small = shrink(dataUrlBytes(picture), FAL_PIXELS);
      return small
        ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
        : picture;
    },
    showDepth,
  };
  const image3d = (src: string, method: Image3dMethod) =>
    image3dOf(image3dHost, src, method);
  // What runs here on the computer, without an agent: the button of the inspector, and
  // a clear request of the chat. Each takes the models of the window, as a tool does,
  // and what comes back once the user is in another tab waits for its own; once the
  // signal stopped it, nothing of it changes the drawing.
  const workHere = (signal?: AbortSignal): Workspace => ({
    history,
    client: "Promptline",
    changed,
    geometry: ownDrawing.own(askGeometry, signal),
    work: { run: ownDrawing.own(work.run.bind(work), signal) as Work["run"] },
    image3d: ownDrawing.own(image3d, signal),
    readText: ownDrawing.own(readText, signal),
    depthModel: depthHost.depthModel,
    showDepth,
    shownPlate: () => current.opened.plate,
  });
  // The lines of a picture written as texts in its place, by the menu, as one step of
  // the user: how many, or why not, which the bar says too.
  ipcMain.handle("read-text", async (_event, id: unknown) => {
    if (typeof id !== "string" || !(id in history.document.objects)) {
      return { why: "there is no such picture" };
    }
    try {
      const { readPictureText } = await import("../mcp/picture-tools.ts");
      const { texts, why } = await readPictureText(
        workHere(),
        { id, place: true },
        { kind: "user" },
      );
      return why ? { why } : { texts: (texts as string[]).length };
    } catch (error) {
      showDepth({ kind: "text-failed", why: (error as Error).message });
      return { why: (error as Error).message };
    }
  });
  // The model of a picture of a crystal, by the button of the inspector, as one step
  // of the user: its id, or null, as the bar says why.
  ipcMain.handle("picture-model3d", async (_event, request: unknown) => {
    const { id, method } = (request ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !(id in history.document.objects)) {
      return null;
    }
    const workspace = workHere();
    try {
      // Only now, as the tools bring zod, which the window would wait for at each start.
      const { putModel } = await import("../mcp/crystal-tools.ts");
      const made = await putModel(
        workspace,
        { picture: id, method: method === "online" ? "online" : "local" },
        { kind: "user" },
      );
      return made.id;
    } catch (error) {
      // The bar says why, as it does for a model that the window or fal.ai made none of.
      showDepth({ kind: "model3d-failed", why: (error as Error).message });
      return null;
    }
  });
  // The bytes of that model for the worker; null where it isn't there.
  ipcMain.handle("upscale-model", async () => {
    try {
      return (await upscaleModel?.bytes()) ?? null;
    } catch {
      return null;
    }
  });
  // The bytes of the model for the worker of the window, which estimates the depth;
  // null where it isn't there and doesn't download.
  ipcMain.handle("depth-model", async () => {
    try {
      return (await depthModel?.bytes()) ?? null;
    } catch {
      return null;
    }
  });
  return { readText, image3d, workHere };
}

/** What the other parts of the app take from this one. */
export type ModelsPart = ReturnType<typeof startModels>;
