/**
 * What the window draws and computes with: CanvasKit, the workers of pictures, dots and
 * checks, and the report of an error of the page.
 */

import CanvasKitInit from "canvaskit";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Circle,
  createIcons,
  Flag,
  FolderOpen,
  Grid3x3,
  Hand,
  History as HistoryIcon,
  Image as ImageIcon,
  Images,
  Layers,
  ListTree,
  Magnet,
  Menu,
  MessageSquare,
  Mic,
  MousePointer2,
  Palette,
  PanelRight,
  Paperclip,
  PencilLine,
  PenTool,
  Plus,
  Redo2,
  Ruler,
  Scan,
  ScanSearch,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareDashed,
  Type,
  Undo2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide";
import type { Document } from "../../../shared/document/model.ts";
import { documentLook } from "../../../shared/document/own-look.ts";
import { resolveLocale } from "../../../shared/i18n.ts";
import { accentProperties } from "../../accent.ts";
import { type DitherWorker, ditherer } from "../../canvas/ditherer.ts";
import { isKitTrap, kitLife } from "../../canvas/kit-life.ts";
import { Parts } from "../../canvas/parts.ts";
import { readingFast } from "../../canvas/path-commands.ts";
import { rasterizeReady } from "../../canvas/raster.ts";
import { Scenes } from "../../canvas/scene.ts";
import { surfaces } from "../../canvas/surface.ts";
import { canvasFile } from "../../canvas-file/index.ts";
import { type CheckWorker, checker } from "../../checker.ts";
import { framePace } from "../../document-stream.ts";
import { showFailure, showLaterFailure } from "../../failure.ts";
import { locale, speak } from "../../language.ts";
import { Opening, pagePace } from "../../opening.ts";
import { type AppApi, accentOf } from "../../page.ts";
import {
  type PictureHere,
  type PictureWorker,
  pictureWork,
  pictureWorkDone,
} from "../../picture-work.ts";
import { drawsOffPage, type RasterWorker, rasterer } from "../../rasterer.ts";
import { type ResizeWorker, resizeRunner } from "../../resize-runner.ts";
import type { PicturePage } from "../../webp.ts";
import { canvas } from "../elements/index.ts";

declare global {
  interface Window {
    app: AppApi;
  }
}

createIcons({
  icons: {
    Send,
    Mic,
    Smartphone,
    ChevronDown,
    ChevronUp,
    Images,
    ArrowDown,
    ArrowUp,
    Circle,
    FolderOpen,
    Menu,
    Grid3x3,
    SquareDashed,
    Palette,
    Settings: SettingsIcon,
    X,
    Hand,
    History: HistoryIcon,
    Image: ImageIcon,
    Flag,
    Layers,
    ListTree,
    Plus,
    ShieldCheck,
    Magnet,
    MessageSquare,
    Paperclip,
    PencilLine,
    MousePointer2,
    PanelRight,
    PenTool,
    Redo2,
    Ruler,
    Scan,
    ScanSearch,
    Search,
    SlidersHorizontal,
    Sparkles,
    Square,
    Type,
    Undo2,
    Video,
    ZoomIn,
    ZoomOut,
  },
});

export const appearance = await window.app.appearance();

for (const [name, value] of Object.entries(
  accentProperties(accentOf(appearance)),
)) {
  document.documentElement.style.setProperty(name, value);
}

document.body.dataset.platform = appearance.platform;

// The language of the interface: the system's until the settings are read.
speak(resolveLocale("system", navigator.language));

// A failure as the page starts shows in the window, and marks it for the E2E test;
// each error of the page goes into the report of problems as well.
export const keepProblem = (reason: unknown) => {
  const error = reason instanceof Error ? reason : null;
  void window.app
    .reportProblem({
      message: error ? `${error.name}: ${error.message}` : String(reason),
      ...(error?.stack ? { stack: error.stack } : {}),
    })
    .catch(() => {});
};

// A trap of CanvasKit, such as when its memory ran out, starts the canvas again
// (kit-life.ts) instead of leaving it dead; it fails only where that didn't help.
export let renewKit: ((reason: unknown) => boolean) | null = null;
export function setRenewKit(
  value: ((reason: unknown) => boolean) | null,
): void {
  renewKit = value;
}

/** Says a failure: of the canvas for good, of anything else once it drew in a note. */
export const sayFailure = (reason: unknown) => {
  keepProblem(reason);
  if (renewKit?.(reason)) {
    return;
  }
  const drew =
    document.querySelector<HTMLElement>("#canvas")?.dataset.objects !==
    undefined;
  if (drew && !isKitTrap(reason)) {
    showLaterFailure(document, reason, locale);
  } else {
    showFailure(document, reason, locale);
  }
};

addEventListener("error", (event) => sayFailure(event.error ?? event.message));

addEventListener("unhandledrejection", (event) => sayFailure(event.reason));

export const kitFile = (file: string) => `./${file}`;

// CanvasKit through a stand-in, which takes the new one where it is made anew; each
// reads path data fast (path-commands.ts).
export const life = kitLife(
  readingFast(await CanvasKitInit({ locateFile: kitFile })),
);

export const kit = life.kit;

// How the page reads a picture and draws it off the page, to write a WebP again.
export const picturePage: PicturePage = {
  read: (blob) => createImageBitmap(blob),
  canvas: (width, height) => new OffscreenCanvas(width, height),
  file: canvasFile,
};

// The dots of an engraving, made by a worker off the page, which esbuild bundles apart.
export const dither = ditherer(
  () => new Worker("dither.js") as unknown as DitherWorker,
);

// The check for the machine, by a worker off the page a moment after the last change,
// so that a large design edits as fast as a small one.
export const checkSoon = checker(
  () => new Worker("check.js") as unknown as CheckWorker,
);

// Pictures made another size and encoded off the page, by a worker of its own, where
// the page does the work on a picture itself.
const resizer = resizeRunner(
  () => new Worker("resize-worker.js") as unknown as ResizeWorker,
);

/**
 * The work on a picture done by the page itself, where no worker does it: with the
 * page's CanvasKit, decoded, made another size and encoded by the workers of the
 * canvas, without the model.
 */
const pictureHere: PictureHere = (job, progress) =>
  pictureWorkDone(job, {
    kit,
    decode: (src, width, height) => decoder.decode(src, width, height),
    resize: resizer.resize,
    encode: (pixels) => resizer.encode(pixels),
    progress,
  });

// The work on pictures off the page, by workers of their own with CanvasKit, so that
// the canvas and the chat never wait for a picture: one for the steps of the window
// and of the chat, such as an engraving, a trace or a crop, and one for the pictures
// made larger and sharp, which the model takes tile by tile for minutes, with
// Real-ESRGAN, which the main process downloads once. Each gives its memory back a
// while after its last piece.
export const pictureJobs = pictureWork(
  () => new Worker("picture-worker.js") as unknown as PictureWorker,
  pictureHere,
);

export const sharpening = pictureWork(
  () => new Worker("picture-worker.js") as unknown as PictureWorker,
  pictureHere,
  () => window.app.upscaleModel(),
);

// Software draws on a layer above the canvas once the system took WebGL away from it;
// the layer lets the pointer through, so that the canvas keeps every event.
export const drawing = surfaces(kit, () => {
  const layer = document.createElement("canvas");
  layer.id = "canvas-software";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  return layer;
});

// The picture of the last drawing of a large document, which a moving view shows.
export const scenes = new Scenes();

// The pictures of the canvas, each at the size that it shows them, decoded off the page
// by a worker of their own, so that the window never stands still for one, nor waits
// for a picture that the keeper of 500 PPI makes another size; the canvas draws again
// once they are, once for those that come together, without the picture of its
// drawing before.
export const decoder = resizeRunner(
  () => new Worker("resize-worker.js") as unknown as ResizeWorker,
);

// A project just opened, which the canvas draws in parts, and those parts.
export const opening = new Opening(pagePace(framePace().frame));

export const parts = new Parts();

// The pictures of the artboard for an export, drawn and encoded by a worker with
// CanvasKit of its own, byte for byte as the page draws them, so that the window
// stays to be used meanwhile; the page draws the others, and those where it failed.
export const drawOffPage = rasterer(
  () => new Worker("raster.js") as unknown as RasterWorker,
  (why) => console.warn("The worker that draws pictures failed:", why),
);

export const exportPicture = async (
  asked: Document,
  dpi: number,
  look: boolean | undefined,
  view: Parameters<typeof drawOffPage>[2],
) =>
  (drawsOffPage(look, view) ? await drawOffPage(asked, dpi, view) : null) ??
  rasterizeReady(kit, asked, dpi, look ? documentLook(asked) : null, view);
