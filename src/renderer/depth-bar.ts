/**
 * The bar above the canvas that shows how a depth map comes along, as the main
 * process tells it, in the way of the bar of a nesting: the download of the model, the
 * estimate or the picture model at work, then the map with the button that makes it
 * the other way, or why there is none.
 */
import type { DepthLook } from "../shared/depth-look.ts";
import {
  formatNumber,
  type Locale,
  type Text,
  textOf,
} from "../shared/i18n.ts";
import { lookWhy } from "./look-why.ts";
import { jobTime } from "./page.ts";

/** Megabytes as the bar shows them: whole ones, tenths below ten. */
function megabytes(bytes: number, locale: Locale): string {
  const mb = bytes / 1_000_000;
  return formatNumber(
    locale,
    mb < 10 ? (Math.round(mb * 10) / 10).toFixed(1) : String(Math.round(mb)),
  );
}

/** What the bar says while a model downloads: how much came of how much, and its share. */
function downloadLook(
  title: string,
  look: { readonly received: number; readonly total: number },
  locale: Locale,
  text: Text,
) {
  const received = megabytes(look.received, locale);
  return {
    title,
    // Of a size that the server didn't tell, how much came so far.
    detail:
      look.total > 0
        ? text("depth.look.megabytes", {
            received,
            total: megabytes(look.total, locale),
          })
        : `${received} MB`,
    share: look.total > 0 ? Math.min(1, look.received / look.total) : 0,
    busy: true,
  };
}

/** What a model that downloads is for, by its name. */
const DOWNLOADS = {
  triposr: "model3d.look.download",
  isnet: "model3d.look.downloadIsnet",
  lines: "lines.look.download",
  sam: "segment.look.download",
  text: "text.look.download",
  speech: "speech.look.download",
} as const;

/**
 * What a screen reader says of the bar: what happens, once for each stage, and at its end
 * what came of it. The megabytes, the parts and the seconds that it counts are for the
 * eye: read out, they were all that one heard for minutes.
 */
export function depthSaid(look: {
  readonly title: string;
  readonly detail: string;
  readonly busy: boolean;
}): string {
  return look.busy || !look.detail
    ? look.title
    : `${look.title}: ${look.detail}`;
}

/**
 * What the bar above the canvas says of a depth map: what happens, how far it came,
 * the share of a download for its bar, and the button that makes the map the other
 * way once it is there.
 */
export function depthLookText(
  look: DepthLook,
  locale: Locale,
  now: number,
  text: Text = textOf(locale),
): {
  readonly title: string;
  readonly detail: string;
  readonly share?: number;
  readonly busy: boolean;
  readonly remake?: string;
} {
  switch (look.kind) {
    case "download":
      return downloadLook(text("depth.look.download"), look, locale, text);
    case "estimating":
      return { title: text("depth.look.estimating"), detail: "", busy: true };
    case "drawing":
      return {
        title: text("depth.look.drawing"),
        detail: jobTime(now - look.started),
        busy: true,
      };
    case "upscale-download":
      return downloadLook(text("upscale.look.download"), look, locale, text);
    case "upscaling":
      return {
        title: text("upscale.look.running"),
        detail: text("upscale.look.tiles", {
          done: look.done,
          total: look.total,
        }),
        share: look.total > 0 ? look.done / look.total : 0,
        busy: true,
      };
    case "upscaled":
      return {
        title: text(
          look.method === "model" ? "upscale.look.done" : "upscale.look.local",
          { factor: look.factor },
        ),
        detail: "",
        busy: false,
      };
    case "ppi":
      return {
        title: text("ppi.look.running", { name: look.name }),
        detail:
          look.total > 0
            ? text("upscale.look.tiles", { done: look.done, total: look.total })
            : "",
        ...(look.total > 0 ? { share: look.done / look.total } : {}),
        busy: true,
      };
    case "ppi-done":
      return {
        title: text(
          look.method === "model" ? "ppi.look.done" : "ppi.look.local",
          { name: look.name },
        ),
        detail: "",
        busy: false,
      };
    case "model3d-download":
      return downloadLook(text(DOWNLOADS[look.model]), look, locale, text);
    case "model3d":
      return {
        title: text(`model3d.look.${look.stage}`),
        detail:
          look.stage === "starting" || look.stage === "loading"
            ? ""
            : text(look.gpu ? "model3d.look.gpu" : "model3d.look.cpu"),
        ...(look.stage === "shaping" ? { share: look.share } : {}),
        busy: true,
      };
    case "cutout":
      return {
        title: text("cutout.look.cutting"),
        detail: text(look.gpu ? "model3d.look.gpu" : "cutout.look.cpu"),
        busy: true,
      };
    case "cutout-done":
      return { title: text("cutout.look.done"), detail: "", busy: false };
    case "cutout-failed":
      return {
        title: text("cutout.look.failed"),
        detail: lookWhy(look.why, text),
        busy: false,
      };
    case "segment":
      return {
        title: text("segment.look.cutting"),
        detail: text(look.gpu ? "model3d.look.gpu" : "cutout.look.cpu"),
        busy: true,
      };
    case "segment-done":
      return { title: text("segment.look.done"), detail: "", busy: false };
    case "segment-failed":
      return {
        title: text("segment.look.failed"),
        detail: lookWhy(look.why, text),
        busy: false,
      };
    case "lines":
      return {
        title: text("lines.look.drawing"),
        detail: text(look.gpu ? "model3d.look.gpu" : "cutout.look.cpu"),
        busy: true,
      };
    case "lines-done":
      return { title: text("lines.look.done"), detail: "", busy: false };
    case "text":
      return { title: text("text.look.reading"), detail: "", busy: true };
    case "text-done":
      return {
        title: text(look.lines > 0 ? "text.look.done" : "text.look.none"),
        detail:
          look.lines > 0 ? text("text.look.lines", { count: look.lines }) : "",
        busy: false,
      };
    case "text-failed":
      return {
        title: text("text.look.failed"),
        detail: lookWhy(look.why, text),
        busy: false,
      };
    case "speech-ready":
      return {
        title: text("speech.look.ready"),
        detail: text("speech.look.readyHint"),
        busy: false,
      };
    case "speech-nothing":
      return {
        title: text("speech.look.nothing"),
        detail: text("speech.look.nothingHint"),
        busy: false,
      };
    case "speech-failed":
      return {
        title: text("speech.look.failed"),
        detail:
          look.reason === "broke"
            ? lookWhy(look.why, text)
            : text(`speech.why.${look.reason}`),
        busy: false,
      };
    case "lines-failed":
      return {
        title: text("lines.look.failed"),
        detail: lookWhy(look.why, text),
        busy: false,
      };
    case "model3d-online":
      return {
        title: text("model3d.look.online"),
        detail: jobTime(now - look.started),
        busy: true,
      };
    case "model3d-done":
      return {
        title: text(
          look.method === "local"
            ? "model3d.look.done"
            : "model3d.look.doneOnline",
        ),
        detail: "",
        busy: false,
      };
    case "model3d-failed":
      return {
        title: text("model3d.look.failed"),
        detail: lookWhy(look.why, text),
        busy: false,
      };
    case "done":
      return look.method === "local"
        ? {
            title: text("depth.look.done"),
            detail: "",
            busy: false,
            remake: text("depth.remakePictureModel"),
          }
        : { title: text("depth.look.drawn"), detail: "", busy: false };
    case "tab-kept":
      return {
        title: text("tabs.kept"),
        detail: text("tabs.keptWhy"),
        busy: false,
      };
    case "closing":
      return {
        title: text("leave.closing"),
        detail: text("leave.closingWhy"),
        busy: true,
      };
    default:
      return {
        title: text("depth.look.failed"),
        detail: text(`depth.failed.${look.reason}`, { why: look.why ?? "" }),
        busy: false,
      };
  }
}
