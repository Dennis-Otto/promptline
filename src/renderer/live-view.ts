/**
 * The live video of the X1 in the window. On the canvas, a layer of its own under the
 * drawing shows the camera's picture straight on the bed, where its photo would lie,
 * and moves and zooms with the view by a transform of its own, so that the drawing
 * draws no more for it; the drawing leaves the frame of the picture clear. Above the
 * status bar, a small bar says how the video stands: the live mark and its pictures a
 * second, the camera, one at a time, or why there is no picture, with a button that
 * tries again. Plain functions, so that the tests run them without a page; the worker
 * in live/index.ts decodes and draws, and index.ts wires them to the page.
 */
import {
  Cctv,
  Maximize,
  Minimize,
  RotateCw,
  ScanEye,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide";
import type { BedCamera } from "../shared/document/bed.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import type { LivePlace, LiveStatus } from "../shared/live.ts";
import type { View } from "./canvas/view.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import { LIVE_SCALE, type LiveStats } from "./live-frame.ts";
import { FIT, type Zoom, zoomText } from "./live-zoom.ts";

/** An icon of the live video, 14 px, or 18 px where large: a class of its own sizes it. */
function liveIcon(node: Parameters<typeof iconSvg>[0], large = false): string {
  return iconSvg(node).replace(
    '<svg class="lucide"',
    `<svg class="lucide live-icon${large ? " large" : ""}"`,
  );
}

/** The icons of the cameras, as the toggle of the live view shows them. */
export const CAMERA_ICONS = { far: ScanEye, near: Cctv } as const;

/**
 * The CSS transform of the layer of the canvas, whose top left corner lies at the top
 * left of the window: from its pixels to those of the page, where the view puts the
 * frame of the picture; the view counts the canvas's own pixels, of which a pixel of
 * the page has `ratio`.
 */
export function layerTransform(
  place: LivePlace,
  view: View,
  ratio: number,
  // Where the plate shown begins on the canvas, its left and top edge in mm, as the
  // video lies under it.
  [left, top]: readonly [number, number] = [0, 0],
): string {
  const scale = view.scale / LIVE_SCALE[place.camera] / ratio;
  const x = (view.offsetX + (left + place.x) * view.scale) / ratio;
  const y = (view.offsetY + (top + place.y) * view.scale) / ratio;
  return `matrix(${scale}, 0, 0, ${scale}, ${x}, ${y})`;
}

/** The frame of the picture on the bed, in mm, which the drawing leaves clear for it. */
export interface LiveHole {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The frame that the drawing leaves clear for the video under it: where the canvas
 * shows the video, it runs or pauses, and the worker drew a picture of its camera;
 * none otherwise, so that the canvas never shows an empty frame.
 */
export function liveHole(
  shown: boolean,
  status: LiveStatus,
  drawn: BedCamera | null,
  // Where the plate shown begins on the canvas, its left and top edge in mm.
  [left, top]: readonly [number, number] = [0, 0],
): LiveHole | null {
  const place = status.place;
  if (
    !shown ||
    !place ||
    (status.state !== "live" && status.state !== "paused") ||
    drawn !== place.camera
  ) {
    return null;
  }
  return {
    x: left + place.x,
    y: top + place.y,
    width: place.width,
    height: place.height,
  };
}

const CAMERA_KEYS: Record<BedCamera, MessageKey> = {
  far: "live.far",
  near: "live.near",
};

/**
 * What the live video says, in a line: how it stands, or why it shows nothing; the
 * pictures a second while it runs. `unsupported` where this computer can't decode it.
 */
export function liveText(
  status: LiveStatus,
  stats: LiveStats,
  locale: Locale = "en",
  unsupported = false,
): string {
  const text = textOf(locale);
  if (unsupported) {
    return text("live.unsupported");
  }
  switch (status.state) {
    case "live":
      return text("live.fps", { fps: stats.fps });
    case "starting":
      return text("live.starting");
    case "paused":
      return text("live.paused");
    case "elsewhere":
      return text("live.elsewhere");
    case "unavailable":
      return text("live.unavailable");
    default:
      return text("live.off");
  }
}

/** Whether the live video shows a problem to the user, which "Try again" answers. */
export function liveTroubled(status: LiveStatus): boolean {
  return status.state === "elsewhere" || status.state === "unavailable";
}

/**
 * The toggle of the cameras, one at a time, as two buttons with their icons and names,
 * the one chosen pressed.
 */
export function cameraToggleHtml(
  camera: BedCamera,
  locale: Locale,
  attribute: string,
): string {
  const text = textOf(locale);
  return (
    `<div class="live-cameras" role="group" aria-label="${escapeHtml(text("live.camera"))}">` +
    (["far", "near"] as const)
      .map(
        (each) =>
          `<button type="button" ${attribute}="camera:${each}" class="live-camera" aria-pressed="${each === camera}">${liveIcon(CAMERA_ICONS[each])}<span>${escapeHtml(text(CAMERA_KEYS[each]))}</span></button>`,
      )
      .join("") +
    `</div>`
  );
}

/**
 * The bar of the live view of the canvas: the live mark with its pictures a second, or
 * what keeps the picture away with "Try again"; the toggle of the cameras; and the
 * button that stops it.
 */
export function liveBarHtml(
  status: LiveStatus,
  stats: LiveStats,
  camera: BedCamera,
  locale: Locale = "en",
  unsupported = false,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const running = status.state === "live" && !unsupported;
  // LIVE only while it is: otherwise the icon alone, beside the line that says why not.
  const mark = `<span class="live-mark${running ? " on" : ""}">${liveIcon(Video)}${running ? `<b>${say("live.mark")}</b>` : ""}</span>`;
  const line = `<span class="live-text" role="status">${escapeHtml(liveText(status, stats, locale, unsupported))}</span>`;
  const again =
    liveTroubled(status) && !unsupported
      ? `<button type="button" class="live-again" data-live="again">${liveIcon(RotateCw)}<span>${say("live.again")}</span></button>`
      : "";
  return (
    mark +
    line +
    again +
    cameraToggleHtml(camera, locale, "data-live") +
    `<button type="button" class="live-stop" data-live="stop" title="${say("live.stop")}" aria-label="${say("live.stop")}">${liveIcon(X)}</button>`
  );
}

/** The stills of the cameras that the sheet shows of the camera not live: a picture's address, or none yet. */
export type LiveStills = Readonly<Record<BedCamera, string | null>>;

/** What the sheet of the devices shows of the live video, while its picture is open. */
export interface SheetLive {
  readonly status: LiveStatus;
  readonly stats: LiveStats;
  readonly camera: BedCamera;
  readonly stills: LiveStills;
  readonly unsupported: boolean;
}

/** The pictures a second, as the badge of the live picture says them. */
export function fpsText(stats: LiveStats, locale: Locale = "en"): string {
  return textOf(locale)("live.fps", { fps: stats.fps });
}

/**
 * What the live picture of the sheet says over itself: while it shows the chosen
 * camera, the live mark with a place for its pictures a second, which go into it as
 * they change; else the line that says why there is no picture.
 */
export function livePictureNote(
  live: SheetLive,
  locale: Locale = "en",
): { readonly showing: boolean; readonly html: string } {
  const { status, stats, camera } = live;
  const showing =
    !live.unsupported &&
    (status.state === "live" || status.state === "paused") &&
    stats.camera === camera &&
    stats.frames > 0;
  return {
    showing,
    html: showing
      ? `<span class="live-badge">${liveIcon(Video)}<b>${escapeHtml(textOf(locale)("live.mark"))}</b><span class="live-fps"></span></span>`
      : `<p class="live-note" role="status">${escapeHtml(liveText(status, stats, locale, live.unsupported))}</p>`,
  };
}

/**
 * The live picture of the sheet of the devices, as Home Assistant's card of the X1
 * shows it: the toggle of the cameras above, the chosen camera live in a 16:9 picture,
 * which the page puts into its slot, with a clear line where there is no picture, never
 * an empty box; under it, the other camera's still, which a click makes live.
 */
export function livePanelHtml(live: SheetLive, locale: Locale = "en"): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const { status, camera } = live;
  const other: BedCamera = camera === "far" ? "near" : "far";
  const { showing, html: note } = livePictureNote(live, locale);
  const again =
    liveTroubled(status) && !live.unsupported
      ? `<button type="button" class="laser-step-button" data-laser="live-again">${say("live.again")}</button>`
      : "";
  const still = live.stills[other];
  return (
    `<div class="laser-live">` +
    cameraToggleHtml(camera, locale, "data-laser") +
    `<div class="live-picture${showing ? " showing" : ""}"><div class="live-slot"></div>${note}</div>` +
    again +
    `<button type="button" class="live-still" data-laser="camera:${other}" title="${escapeHtml(text(CAMERA_KEYS[other]))}">` +
    (still
      ? `<img src="${escapeHtml(still)}" alt="">`
      : `<span class="live-still-icon">${liveIcon(CAMERA_ICONS[other], true)}</span>`) +
    `<span>${escapeHtml(text(CAMERA_KEYS[other]))} · ${say("live.still")}</span></button>` +
    `</div>`
  );
}

/**
 * The buttons in the corner of the sheet's picture: zoom out, the factor of the zoom,
 * which fits it again, zoom in, and full screen, which shows the picture over the whole
 * screen, or ends it where it is (`full`).
 */
export function liveZoomToolsHtml(
  locale: Locale,
  full: boolean,
  zoom: Zoom = FIT,
): string {
  const text = textOf(locale);
  const tool = (act: string, key: MessageKey, inside: string, more = "") =>
    `<button type="button" class="live-tool" data-zoom="${act}" title="${escapeHtml(text(key))}" aria-label="${escapeHtml(text(key))}"${more}>${inside}</button>`;
  return (
    tool("out", "live.zoomOut", liveIcon(ZoomOut)) +
    tool(
      "fit",
      "live.zoomFit",
      `<span class="live-level">${zoomText(zoom, locale)}</span>`,
    ) +
    tool("in", "live.zoomIn", liveIcon(ZoomIn)) +
    tool(
      "full",
      full ? "live.fullExit" : "live.full",
      liveIcon(full ? Minimize : Maximize),
      ` aria-pressed="${full}"`,
    )
  );
}

/** The thickness that the live video lies at where nothing says another, in mm. */
export const LIVE_THICKNESS = 3;

/**
 * The thickness of the material that the live picture lies straight at, in mm: as
 * typed in the sheet where it is a thickness, else the material's of the drawing.
 */
export function liveThickness(
  typed: string | undefined,
  material: number | undefined,
): number {
  const value = Number((typed ?? "").trim().replace(",", "."));
  return typed !== undefined &&
    typed.trim() !== "" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 60
    ? value
    : (material ?? LIVE_THICKNESS);
}
