/**
 * The sketch of the chat, drawn over the canvas, a picture or blank paper.
 */

import { bedPlate, canvasBed } from "../../../shared/document/model.ts";
import { platesOf } from "../../../shared/document/plates.ts";
import { plateTitle } from "../../../shared/i18n.ts";
import {
  padSize,
  padView,
  type SketchFrame,
  shownFrame,
} from "../../../shared/sketch.ts";
import { askPage } from "../../alerts/index.ts";
import { rasterizeView } from "../../canvas/raster.ts";
import { canvasFile } from "../../canvas-file/index.ts";
import { gifDataBytes, parseGif } from "../../gif-player.ts";
import { shownStill } from "../../gif-tempo/index.ts";
import { text } from "../../language.ts";
import { plateBox } from "../../plate-bar.ts";
import { openPad, type PadGround, type SketchPad } from "../../sketch/index.ts";
import { type SketchPlace, sketchSheetHtml } from "../../sketch-sheet.ts";
import { chatMedia } from "../chat/index.ts";
import { addFiles } from "../composer/index.ts";
import {
  canvas,
  composer,
  input,
  mediaBody,
  mediaSheet,
  messages,
} from "../elements/index.ts";
import { kit } from "../kit/index.ts";
import { showPanel } from "../panels/index.ts";
import { current, mediaPictures, mediaShown, view } from "../state/index.ts";
import { insets } from "../view/index.ts";

// The sketch of the chat: a pad over the free part of the canvas, faint, or on blank
// paper, whose picture goes with the next message as a file, with where it lies in mm.
const sketchSheet = document.querySelector(
  "#sketch-sheet",
) as HTMLDialogElement;

const sketchForm = sketchSheet.querySelector("form") as HTMLFormElement;

let sketchPad: SketchPad | null = null;

/** The part of the artboard that the free part of the canvas shows now; null without a drawing. */
function sketchFrameNow(): SketchFrame | null {
  if (!(current && view)) {
    return null;
  }
  const free = insets();
  return shownFrame(view, {
    left: free.left,
    top: free.top,
    right: canvas.width - free.right,
    bottom: canvas.height - free.bottom,
  });
}

/** The view of the canvas drawn onto a pad of a size, light; null where it can't be drawn. */
async function sketchBackground(
  frame: SketchFrame,
  size: { width: number; height: number },
): Promise<ImageBitmap | null> {
  if (!current) {
    return null;
  }
  const bytes = rasterizeView(
    kit,
    current,
    padView(frame, size.width),
    size.width,
    size.height,
    platesOf(current),
  );
  if (typeof bytes === "string") {
    return null;
  }
  try {
    return await createImageBitmap(
      new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" }),
    );
  } catch {
    // A pad that can't show the drawing behind it has blank paper.
    return null;
  }
}

/** The paper as large as the window leaves room for, as wide and high as a frame. */
function sketchSize(frame: { width: number; height: number }) {
  return padSize(frame, {
    width: Math.max(240, Math.min(960, innerWidth - 96)),
    height: Math.max(180, Math.min(620, innerHeight - 230)),
  });
}

/** A picture of the chat that the pad may show behind the strokes: its file, and its address as the chat shows it. */
interface SketchShown {
  readonly file: string;
  readonly src: string;
}

/** The pictures of the chat that the list of the pad offers, by their place in it. */
let sketchPictures: SketchShown[] = [];

/** The most pictures of the chat that the list of the pad offers, the newest. */
const SKETCH_PICTURES = 8;

/** The frame of an animation as it showed when the pad was opened on it, with its number. */
interface SketchStill {
  readonly file: string;
  readonly bitmap: ImageBitmap;
  readonly at: number;
  readonly of: number;
}

let sketchStill: SketchStill | null = null;

/** A picture by its address, loaded; null where the page can't read it. */
async function sketchImage(src: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

/**
 * The frame that an animation of the chat shows now, copied with its number: large in
 * the sheet of the pictures, else in the chat; null where none plays.
 */
export async function stillOf(file: string): Promise<SketchStill | null> {
  const big =
    mediaSheet.open && mediaShownFile() === file
      ? mediaBody.querySelector<HTMLImageElement>("img.media-big")
      : null;
  const inChat = [
    ...messages.querySelectorAll<HTMLImageElement>("img.view[data-path]"),
  ]
    .filter((view) => view.dataset.path === file)
    .at(-1);
  for (const picture of [big, inChat]) {
    const still = picture ? shownStill(picture) : null;
    if (still) {
      try {
        const bitmap = await createImageBitmap(still.canvas);
        return { file, bitmap, at: still.at, of: still.of };
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The file of the picture that the sheet of the pictures shows large; "" for none. */
function mediaShownFile(): string {
  const shown =
    mediaShown === null ? undefined : mediaPictures()[mediaShown]?.item;
  return shown?.kind === "picture" ? shown.file : "";
}

/**
 * What the pad shows behind the strokes for a choice of its list, as large as the
 * window leaves room for: what the canvas shows, a plate, the photo of the bed, or a
 * picture of the chat, whole, of an animation the frame that it showed; null where it
 * can't be shown.
 */
async function sketchGround(value: string): Promise<PadGround | null> {
  if (value.startsWith("picture:")) {
    const shown = sketchPictures[Number(value.slice("picture:".length))];
    if (!shown) {
      return null;
    }
    const still =
      sketchStill?.file === shown.file
        ? sketchStill
        : await stillOf(shown.file);
    let background: CanvasImageSource | null = still?.bitmap ?? null;
    let frames = still ? { at: still.at, of: still.of } : null;
    let size = still
      ? { width: still.bitmap.width, height: still.bitmap.height }
      : null;
    if (!background) {
      const whole =
        (shown.file ? await window.app.chatPicture(shown.file) : null) ??
        shown.src;
      const image = await sketchImage(whole);
      const bytes = image ? gifDataBytes(whole) : null;
      const count = bytes ? (parseGif(bytes)?.frames.length ?? 0) : 0;
      background = image;
      frames = count > 1 ? { at: 1, of: count } : null;
      size = image
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : null;
    }
    return background && size
      ? {
          ...sketchSize(size),
          background,
          frame: null,
          picture: {
            path: shown.file,
            ...(frames ? { still: frames } : {}),
          },
          label: text("sketch.picture"),
        }
      : null;
  }
  if (value === "bed") {
    const photo = current ? canvasBed(current)?.photo : undefined;
    const image = photo ? await sketchImage(photo.src) : null;
    if (!(current && photo && image)) {
      return null;
    }
    const frame = {
      x: photo.x,
      y: photo.y,
      width: photo.width,
      height: photo.height,
    };
    return {
      ...sketchSize(frame),
      background: image,
      frame,
      picture: { bed: true },
      ...(platesOf(current) > 1 ? { plate: bedPlate(current) } : {}),
      label: text("sketch.bed"),
    };
  }
  const plate = value === "view" ? undefined : Number(value);
  const frame =
    plate === undefined
      ? sketchFrameNow()
      : current
        ? plateBox(current, plate)
        : null;
  const size = sketchSize(frame ?? { width: 4, height: 3 });
  const background = frame ? await sketchBackground(frame, size) : null;
  return {
    ...size,
    background,
    frame: background ? frame : null,
    ...(plate === undefined ? {} : { plate }),
    label: text("sketch.drawing"),
  };
}

/**
 * Opens the pad: over what the canvas shows, faint, or over a picture of the chat that
 * Draw on It chose, with the frame of an animation as it showed. Its list offers what
 * the canvas shows, each plate of several, the photo of the bed, and the newest
 * pictures of the chat.
 */
export async function openSketch(start?: {
  file: string;
  still: SketchStill | null;
}) {
  sketchStill = start?.still ?? null;
  const all = chatMedia().flatMap(({ item }) =>
    item.kind === "picture" ? [{ file: item.file, src: item.src }] : [],
  );
  sketchPictures = all.slice(0, SKETCH_PICTURES);
  const opened = start
    ? all.find((picture) => picture.file === start.file)
    : undefined;
  if (opened && !sketchPictures.includes(opened)) {
    sketchPictures.push(opened);
  }
  const place = opened ? `picture:${sketchPictures.indexOf(opened)}` : "view";
  const ground =
    (await sketchGround(place)) ?? ((await sketchGround("view")) as PadGround);
  const plates = current ? platesOf(current) : 1;
  const places: SketchPlace[] = [
    { value: "view", label: text("sketch.view") },
    ...(plates > 1
      ? Array.from({ length: plates }, (_, at) => ({
          value: String(at),
          label: plateTitle(text, at, current?.plateNames?.[at]),
        }))
      : []),
    ...(current && canvasBed(current)?.photo
      ? [{ value: "bed", label: text("sketch.bed") }]
      : []),
    ...sketchPictures.map((_, at) => ({
      value: `picture:${at}`,
      label: text("sketch.pictureNumber", { number: at + 1 }),
      group: text("sketch.pictures"),
    })),
  ];
  sketchForm.innerHTML = sketchSheetHtml(text, {
    drawing: ground.background !== null,
    places,
    place: ground.picture && "path" in ground.picture ? place : "view",
    ...(ground.label ? { ground: ground.label } : {}),
  });
  const add = sketchForm.querySelector(
    '[data-sketch="send"]',
  ) as HTMLButtonElement;
  sketchPad?.close();
  sketchPad = openPad(sketchForm, {
    ...ground,
    changed: (empty) => {
      add.disabled = empty;
    },
    write: canvasFile,
  });
  sketchSheet.showModal();
}

// Another part of the drawing or another picture behind the sketch: its strokes stay
// where they are on the paper, which takes the shape of the part.
sketchForm.addEventListener("change", async (event) => {
  const select = (event.target as Element).closest<HTMLSelectElement>(
    "[data-sketch-place]",
  );
  if (!(select && sketchPad)) {
    return;
  }
  const pad = sketchPad;
  const ground = await sketchGround(select.value);
  if (ground && pad === sketchPad) {
    pad.setGround(ground);
  }
});

/**
 * Closes the pad, whose keys are its own while it is open, then its sheet: at once, as
 * the sheet tells of its close only a moment later, and a key pressed in that moment,
 * such as Enter in the field, belongs to the page again.
 */
function closeSketch() {
  sketchPad?.close();
  sketchPad = null;
  sketchSheet.close();
}

sketchForm.addEventListener("click", (event) => {
  if ((event.target as Element).closest('[data-sketch="cancel"]')) {
    closeSketch();
  }
});

// Add to Chat: the sketch waits as a chip for the message, which the user writes.
sketchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void sketchPad?.picture().then((made) => {
    if (!made) {
      return;
    }
    closeSketch();
    addFiles(
      [
        new File(
          [made.data as Uint8Array<ArrayBuffer>],
          `${text("sketch.file")}.png`,
          { type: "image/png" },
        ),
      ],
      made.note,
    );
    showPanel("chat");
    input.focus();
  });
});

// Escape beside a sketch asks first, as nothing brings it back; an empty pad just closes.
sketchSheet.addEventListener("cancel", (event) => {
  const add = sketchForm.querySelector<HTMLButtonElement>(
    '[data-sketch="send"]',
  );
  if (!sketchPad || add?.disabled !== false) {
    return;
  }
  event.preventDefault();
  void askPage(
    text("sketch.dropAsk"),
    text("sketch.dropDetail"),
    text("sketch.drop"),
  ).then((drop) => {
    if (drop) {
      closeSketch();
    }
  });
});

sketchSheet.addEventListener("close", () => {
  sketchPad?.close();
  sketchPad = null;
});

export function wireSketch(): void {
  (composer.querySelector(".sketch") as HTMLElement).addEventListener(
    "click",
    () => void openSketch(),
  );
}
