/**
 * The live video of the X1, on the canvas and in the sheet of the devices.
 */

import { documentMaterial } from "../../../shared/document/look.ts";
import { materialOf } from "../../../shared/document/materials.ts";
import { liveWanted } from "../../../shared/live.ts";
import { locale, text } from "../../language.ts";
import { type LiveStats, NO_STATS, PICTURE } from "../../live-frame.ts";
import type { LiveAnswer, LiveMessage } from "../../live-player.ts";
import {
  fpsText,
  type LiveStills,
  liveBarHtml,
  livePanelHtml,
  livePictureNote,
  liveThickness,
  liveZoomToolsHtml,
  type SheetLive,
} from "../../live-view.ts";
import { containBox, zoomed, zoomText } from "../../live-zoom.ts";
import { zoomable } from "../../zoomable/index.ts";
import { laserForm, laserSheet } from "../elements/index.ts";
import {
  current,
  laserState,
  library,
  liveCamera,
  liveDrawn,
  liveInSheet,
  liveLayer,
  liveOnCanvas,
  liveStatus,
  setLiveCamera,
  setLiveDrawn,
  setLiveInSheet,
  setLiveOnCanvas,
} from "../state/index.ts";
import { liveRedraw } from "../view/index.ts";

let liveStats: LiveStats = NO_STATS;

/** Whether this computer can't decode the video, as the worker found. */
let liveUnsupported = false;

// The live video of the X1, one camera at a time, under the drawing and in the sheet:
// a worker decodes it and draws it, the units coming from the main process on a port
// of their own. It runs only while something shows it: the canvas or the sheet open,
// the window visible, someone at it within the last 10 minutes.
let liveWorker: Worker | null = null;

/** Whether the worker holds a port of the units, and what the page asked for last. */
let livePort = false;

let liveAsked = "";

export let livePaired = false;
export function setLivePaired(value: typeof livePaired): void {
  livePaired = value;
}

/** Whether a phone that plays no video wants still pictures, which the worker makes. */
let liveFrames = false;

/** Whether the window is shown, not minimised or hidden, which the page itself doesn't hear. */
let windowShown = true;

/** When the user last moved the pointer or pressed a key, for the live video to stop after a while. */
export let liveInput = performance.now();
export function setLiveInput(value: typeof liveInput): void {
  liveInput = value;
}

/** The stills of the cameras, each of its last live pictures. */
let liveStills: LiveStills = { far: null, near: null };

/** The picture of the sheet, which moves into each new drawing of the sheet. */
const livePicture = document.createElement("canvas");

livePicture.width = 640;

livePicture.height = 360;

export let livePanelShown = "";
export function setLivePanelShown(value: typeof livePanelShown): void {
  livePanelShown = value;
}

export const liveBar = document.querySelector("#live-bar") as HTMLElement;

let liveBarShown = "";

export const liveButton = document.querySelector(
  "#toggle-live",
) as HTMLButtonElement;

/**
 * The frame of the sheet's picture, which moves into each new drawing of the sheet with
 * it: the wheel, a pinch, a drag and the buttons in its corner zoom and move the
 * picture by a transform of its own, and full screen shows the frame over the whole
 * screen, out of the sheet's form, which draws itself anew meanwhile, until Esc or the
 * button ends it. The zoom stays as it is on entering and leaving full screen.
 */
const liveViewer = document.createElement("div");

liveViewer.className = "live-frame";

liveViewer.tabIndex = 0;

liveViewer.innerHTML =
  '<div class="live-zoom"></div><div class="live-frame-note"></div><div class="live-zoom-tools" role="group"></div>';

/** What the frame shows: its buttons, in the language and the state they are in, and its note. */
let liveToolsShown = "";

let liveNoteShown = "";

/** Whether the worker draws the sheet's picture as large as the camera's own. */
let liveSharp = false;

/** Whether the frame is on its way to full screen, so that the sheet doesn't take it back meanwhile. */
let liveLifting = false;

const liveFull = () => document.fullscreenElement === liveViewer;

const liveZoom = zoomable(
  liveViewer,
  liveViewer.firstElementChild as HTMLElement,
  {
    picture: () =>
      liveStats.camera === "near"
        ? { width: liveStats.height, height: liveStats.width }
        : liveStats,
    // The picture lies in the middle of its 16:9, which lies in the middle of the frame.
    frame: (size, picture) => ({
      size,
      content: containBox(
        picture,
        containBox(PICTURE, { x: 0, y: 0, ...size }),
      ),
    }),
    changed: () => showLiveFrame(),
  },
);

/** The worker of the live video, made at the first video, with the canvases it draws on. */
function liveWorkerOf(): Worker {
  if (!liveWorker) {
    const worker = new Worker("live.js");
    const post = (message: LiveMessage, transfer: Transferable[] = []) =>
      worker.postMessage(message, transfer);
    const bed = liveLayer.transferControlToOffscreen();
    const picture = livePicture.transferControlToOffscreen();
    post({ kind: "bed", canvas: bed }, [bed]);
    post({ kind: "picture", canvas: picture }, [picture]);
    post({ kind: "sharp", on: liveSharp });
    post({ kind: "place", place: liveStatus.place ?? null });
    worker.onmessage = (event: MessageEvent<LiveAnswer>) =>
      liveAnswered(event.data);
    liveWorker = worker;
  }
  return liveWorker;
}

export function postLive(message: LiveMessage, transfer: Transferable[] = []) {
  liveWorker?.postMessage(message, transfer);
}

/** What the worker says: how the pictures come, which the layer shows, and the stills. */
function liveAnswered(answer: LiveAnswer) {
  if (answer.kind === "report") {
    liveStats = answer.stats;
    liveUnsupported = answer.unsupported;
  } else if (answer.kind === "drawn") {
    setLiveDrawn(answer.camera);
    liveRedraw();
  } else {
    liveStills = { ...liveStills, [answer.camera]: answer.src };
  }
  showLiveControls();
}

/** The live picture of the sheet, while it is open. */
export function liveSheet(): SheetLive | null {
  return liveInSheet
    ? {
        status: liveStatus,
        stats: liveStats,
        camera: liveCamera,
        stills: liveStills,
        unsupported: liveUnsupported,
      }
    : null;
}

/** Puts the picture of the sheet into its place in the sheet, with its pictures a second. */
export function mountLivePicture() {
  const slot = laserForm.querySelector(".live-slot");
  if (liveLifting || liveFull()) {
    // Over the whole screen it stays, until the sheet no longer shows the video.
    if (!slot) {
      void document.exitFullscreen().catch(() => undefined);
    }
  } else if (!slot) {
    liveViewer.remove();
  } else if (liveViewer.parentElement !== slot) {
    slot.append(liveViewer);
  }
  const live = liveSheet();
  if (live) {
    const note = livePictureNote(live, locale);
    liveViewer.classList.toggle("showing", note.showing);
    if (note.html !== liveNoteShown) {
      liveNoteShown = note.html;
      (liveViewer.children[1] as HTMLElement).innerHTML = note.html;
    }
    liveZoom.refresh();
  }
  showLiveFrame();
  for (const fps of laserSheet.querySelectorAll(".live-fps")) {
    fps.textContent = ` ${fpsText(liveStats, locale)}`;
  }
}

/** The buttons of the frame, the factor of its zoom, and the picture drawn large while it is zoomed or over the screen. */
function showLiveFrame() {
  const full = liveFull();
  const zoom = liveZoom.zoom();
  const tools = `${locale} ${full}`;
  if (tools !== liveToolsShown) {
    liveToolsShown = tools;
    const group = liveViewer.children[2] as HTMLElement;
    group.innerHTML = liveZoomToolsHtml(locale, full, zoom);
    group.setAttribute("aria-label", text("live.zoom"));
    liveViewer.setAttribute("aria-label", text("live.zoomHint"));
  }
  (liveViewer.querySelector(".live-level") as HTMLElement).textContent =
    zoomText(zoom, locale);
  const sharp = full || zoomed(zoom);
  if (sharp !== liveSharp) {
    liveSharp = sharp;
    postLive({ kind: "sharp", on: sharp });
  }
}

liveViewer.addEventListener("click", (event) => {
  const act = (event.target as Element).closest<HTMLElement>("[data-zoom]")
    ?.dataset.zoom;
  if (act === "in" || act === "out") {
    liveZoom.step(act === "in" ? 1 : -1);
  } else if (act === "fit") {
    liveZoom.fit();
  } else if (act === "full" && liveFull()) {
    void document.exitFullscreen().catch(() => undefined);
  } else if (act === "full") {
    // Out of the sheet's form, which draws itself anew while the picture fills the screen.
    liveLifting = true;
    laserSheet.append(liveViewer);
    void liveViewer
      .requestFullscreen()
      .then(() => liveViewer.focus({ preventScroll: true }))
      .catch(() => undefined)
      .finally(() => {
        liveLifting = false;
        mountLivePicture();
      });
  }
});

/** The status bar's button, the bar of the canvas and the sheet's picture, as the video stands. */
export function showLiveControls() {
  liveButton.hidden = !livePaired;
  liveButton.setAttribute("aria-pressed", String(liveOnCanvas));
  liveBar.hidden = !liveOnCanvas;
  // For the tests: how the video stands, and what the canvas shows of it.
  liveBar.dataset.state = liveStatus.state;
  liveBar.dataset.camera = liveCamera;
  liveBar.dataset.frames = String(liveStats.frames);
  liveBar.dataset.fps = String(liveStats.fps);
  liveBar.dataset.drawn = liveDrawn ?? "";
  if (liveOnCanvas) {
    const html = liveBarHtml(
      liveStatus,
      liveStats,
      liveCamera,
      locale,
      liveUnsupported,
    );
    if (html !== liveBarShown) {
      liveBarShown = html;
      liveBar.innerHTML = html;
    }
  }
  const live = liveSheet();
  const panel = laserForm.querySelector(".laser-live");
  if (live && panel && laserSheet.open) {
    const html = livePanelHtml(live, locale);
    if (html !== livePanelShown) {
      livePanelShown = html;
      panel.outerHTML = html;
    }
    mountLivePicture();
  }
}

/**
 * Asks the main process for the video that something shows now, or for none: only
 * where it changed, or once more where the user tries again.
 */
export function syncLive(again = false) {
  const camera = liveWanted({
    paired: livePaired,
    visible: document.visibilityState === "visible" && windowShown,
    canvas: liveOnCanvas,
    sheet: liveInSheet && laserSheet.open,
    camera: liveCamera,
  });
  if (camera || liveFrames) {
    liveWorkerOf();
  }
  // What shows the video, so that the worker draws only there, and makes still
  // pictures for a phone.
  postLive({
    kind: "shows",
    shows: { bed: liveOnCanvas, picture: liveInSheet ? liveCamera : null },
  });
  postLive({ kind: "frames", on: liveFrames });
  showLiveControls();
  const thickness = liveThickness(
    laserState?.thickness,
    current
      ? materialOf(documentMaterial(current) ?? "", library.materials)
          ?.thickness
      : undefined,
  );
  const asked = camera ? `${camera} ${thickness}` : liveFrames ? "frames" : "";
  if (asked === liveAsked && !again) {
    return;
  }
  liveAsked = asked;
  if (camera || liveFrames) {
    // Without a camera of its own, the window keeps the port for the phone's pictures.
    const port = !livePort;
    livePort = true;
    void window.app.laser.live(camera, thickness, {
      again,
      port,
      frames: liveFrames,
    });
  } else {
    // The main process closes the port; a later video comes with a new one.
    livePort = false;
    void window.app.laser.live(null, 0);
    postLive({ kind: "reset" });
  }
}

liveButton.addEventListener("click", () => {
  setLiveOnCanvas(!liveOnCanvas);
  liveInput = performance.now();
  syncLive();
  liveRedraw();
});

export function wireLiveVideo(): void {
  (liveViewer.firstElementChild as HTMLElement).append(livePicture);
  // Back from full screen, by Esc or the button, the frame goes back into the sheet.
  document.addEventListener("fullscreenchange", () => mountLivePicture());
  // Esc ends the full screen of the picture, not the sheet under it: the window's full
  // screen leaves Esc to the page.
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && liveFull()) {
      event.preventDefault();
      void document.exitFullscreen().catch(() => undefined);
    }
  });
  laserSheet.addEventListener("cancel", (event) => {
    if (liveFull()) {
      event.preventDefault();
    }
  });
  // The port of the units comes as a message of this window, from the preload script.
  window.addEventListener("message", (event) => {
    const data = event.data as { promptline?: unknown } | null;
    const port = event.ports[0];
    if (
      event.source === window &&
      data?.promptline === "laser-live-port" &&
      port
    ) {
      liveWorkerOf();
      postLive({ kind: "port", port }, [port]);
    }
  });
  // A phone that plays no video asks for still pictures, which the worker makes.
  window.app.onLiveFrames((on) => {
    liveFrames = on;
    syncLive();
  });
  // The chat switches the live view of the canvas on or off.
  window.app.onLiveView((request) => {
    setLiveCamera(request.camera);
    setLiveOnCanvas(request.on);
    if (request.on) {
      livePaired = true;
      liveInput = performance.now();
    }
    syncLive();
    liveRedraw();
  });
  laserSheet.addEventListener("close", () => {
    setLiveInSheet(false);
    if (liveFull()) {
      void document.exitFullscreen().catch(() => undefined);
    }
    syncLive();
  });
  // Hidden or minimised, the window shows no video, and the X1 sends none.
  document.addEventListener("visibilitychange", () => syncLive());
  window.app.onWindowShown((shown) => {
    windowShown = shown;
    syncLive();
  });
  for (const type of ["pointerdown", "pointermove", "keydown", "wheel"]) {
    addEventListener(
      type,
      () => {
        liveInput = performance.now();
      },
      { capture: true, passive: true },
    );
  }
}
