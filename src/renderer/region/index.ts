/**
 * The pad of "Change only this", in the window and on the phone alike: the picture of
 * the chat behind, and over it the region that the pointer marks, a mouse, a pen or a
 * finger, with the brush, the lasso that fills what it rings, or the eraser. The marks
 * lie on a layer as large as the picture itself, which becomes the mask: opaque where
 * the picture changes, clear where it stays. What decides lies in
 * src/shared/region-edit.ts in the main process.
 */
import { type CanvasFile, pageFile } from "../canvas-file.ts";
import type { RegionTool } from "../region-sheet.ts";

/** The colour of the marks, which the sheet shows half transparent over the picture. */
const MARK_COLOR = "#ff00ff";

/** How many steps undo goes back. */
const MOST_UNDO = 30;

/** The pad that the sheet shows. */
export interface RegionPad {
  /** The marks as a PNG as large as the picture, opaque where it changes; null where none. */
  mask(): Promise<Uint8Array | null>;
  /** Whether nothing is marked. */
  empty(): boolean;
  /** Ends the pad, which lets go of the page. */
  close(): void;
}

/** What the pad shows and tells. */
export interface RegionOptions {
  /** The picture, in its own size. */
  readonly picture: CanvasImageSource;
  readonly width: number;
  readonly height: number;
  /** The room that the picture may take on the page, in CSS pixels. */
  readonly room: { readonly width: number; readonly height: number };
  /** Called after each change, with whether nothing is marked now. */
  readonly changed: (empty: boolean) => void;
  /** Writes the marks as a file; on the thread of the page unless given, as on the phone. */
  readonly write?: CanvasFile;
}

/** Opens the pad in the markup of regionSheetHtml inside root. */
export function openRegionPad(
  root: HTMLElement,
  options: RegionOptions,
): RegionPad {
  const { width, height } = options;
  const paper = root.querySelector(".region-paper") as HTMLElement;
  const back = root.querySelector(".region-back") as HTMLCanvasElement;
  const ink = root.querySelector(".region-ink") as HTMLCanvasElement;
  for (const layer of [back, ink]) {
    layer.width = width;
    layer.height = height;
  }
  paper.style.aspectRatio = `${width} / ${height}`;
  paper.style.setProperty(
    "--sketch-width",
    `${Math.round(Math.max(120, Math.min(options.room.width, (options.room.height * width) / height)))}px`,
  );
  const backContext = back.getContext("2d") as CanvasRenderingContext2D;
  backContext.drawImage(options.picture, 0, 0, width, height);
  const inkContext = ink.getContext("2d", {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  let tool: RegionTool = "brush";
  let share = 0.06;
  let before: ImageData[] = [];
  let points: { x: number; y: number }[] = [];
  let start: ImageData | null = null;
  let nothing = true;

  const isEmpty = () => {
    const { data } = inkContext.getImageData(0, 0, width, height);
    for (let at = 3; at < data.length; at += 4) {
      if ((data[at] as number) > 0) {
        return false;
      }
    }
    return true;
  };
  const changed = () => {
    nothing = isEmpty();
    options.changed(nothing);
  };
  /** The point of the picture under the pointer, in its pixels. */
  const pointOf = (event: PointerEvent) => {
    const box = ink.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * width) / Math.max(1, box.width),
      y: ((event.clientY - box.top) * height) / Math.max(1, box.height),
    };
  };
  const lineWidth = () => share * Math.max(width, height);
  /** The marks as they are while the pointer moves: the stroke so far, or the ring. */
  const paint = () => {
    if (!start) {
      return;
    }
    inkContext.putImageData(start, 0, 0);
    inkContext.save();
    inkContext.lineCap = "round";
    inkContext.lineJoin = "round";
    inkContext.strokeStyle = MARK_COLOR;
    inkContext.fillStyle = MARK_COLOR;
    if (tool === "lasso") {
      inkContext.lineWidth = Math.max(2, lineWidth() / 6);
      inkContext.setLineDash([lineWidth() / 3, lineWidth() / 4]);
    } else {
      inkContext.lineWidth = lineWidth();
      inkContext.globalCompositeOperation =
        tool === "eraser" ? "destination-out" : "source-over";
    }
    inkContext.beginPath();
    points.forEach((point, at) => {
      if (at === 0) {
        inkContext.moveTo(point.x, point.y);
      } else {
        inkContext.lineTo(point.x, point.y);
      }
    });
    if (points.length === 1 && tool !== "lasso") {
      // A tap marks a dot.
      const [point] = points as [{ x: number; y: number }];
      inkContext.lineTo(point.x + 0.01, point.y);
    }
    inkContext.stroke();
    inkContext.restore();
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    ink.setPointerCapture(event.pointerId);
    start = inkContext.getImageData(0, 0, width, height);
    points = [pointOf(event)];
    paint();
  };
  const move = (event: PointerEvent) => {
    if (!start) {
      return;
    }
    const coalesced = event.getCoalescedEvents?.() ?? [event];
    for (const each of coalesced.length > 0 ? coalesced : [event]) {
      points.push(pointOf(each));
    }
    paint();
  };
  const up = () => {
    if (!start) {
      return;
    }
    const was = start;
    if (tool === "lasso") {
      // The ring closes and fills what it holds.
      inkContext.putImageData(was, 0, 0);
      if (points.length > 2) {
        inkContext.save();
        inkContext.fillStyle = MARK_COLOR;
        inkContext.beginPath();
        points.forEach((point, at) => {
          if (at === 0) {
            inkContext.moveTo(point.x, point.y);
          } else {
            inkContext.lineTo(point.x, point.y);
          }
        });
        inkContext.closePath();
        inkContext.fill();
        inkContext.restore();
      }
    }
    start = null;
    points = [];
    before = [...before, was].slice(-MOST_UNDO);
    changed();
  };
  const undo = () => {
    const last = before.at(-1);
    if (last) {
      before = before.slice(0, -1);
      inkContext.putImageData(last, 0, 0);
      changed();
    }
  };
  const press = (selector: string, chosen: HTMLElement) => {
    for (const button of root.querySelectorAll<HTMLElement>(selector)) {
      button.setAttribute("aria-pressed", String(button === chosen));
    }
  };
  const click = (event: MouseEvent) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    const data = button?.dataset;
    if (!(button && data)) {
      return;
    }
    if (data.regionTool) {
      tool = data.regionTool as RegionTool;
      press("[data-region-tool]", button);
    } else if (data.regionWidth) {
      share = Number(data.regionWidth);
      press("[data-region-width]", button);
    } else if (data.region === "undo") {
      undo();
    } else if (data.region === "clear" && !nothing) {
      before = [...before, inkContext.getImageData(0, 0, width, height)].slice(
        -MOST_UNDO,
      );
      inkContext.clearRect(0, 0, width, height);
      changed();
    }
  };
  // While the pad is open, Ctrl+Z or ⌘Z undoes a mark, and no shortcut of the page
  // behind acts; Escape still closes the sheet, and the field takes its keys.
  const key = (event: KeyboardEvent) => {
    if ((event.target as Element | null)?.closest?.(".region-prompt")) {
      event.stopPropagation();
      return;
    }
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    }
  };
  ink.addEventListener("pointerdown", down);
  ink.addEventListener("pointermove", move);
  ink.addEventListener("pointerup", up);
  ink.addEventListener("pointercancel", up);
  root.addEventListener("click", click);
  addEventListener("keydown", key, true);
  changed();

  return {
    async mask() {
      if (nothing) {
        return null;
      }
      return (options.write ?? pageFile)(ink, "image/png");
    },
    empty: () => nothing,
    close() {
      ink.removeEventListener("pointerdown", down);
      ink.removeEventListener("pointermove", move);
      ink.removeEventListener("pointerup", up);
      ink.removeEventListener("pointercancel", up);
      root.removeEventListener("click", click);
      removeEventListener("keydown", key, true);
    },
  };
}
