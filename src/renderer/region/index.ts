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

/** A mark as it was drawn: with which tool, how wide, and the points of its way, in pixels of the picture. */
interface Mark {
  readonly tool: RegionTool;
  readonly width: number;
  readonly points: readonly { readonly x: number; readonly y: number }[];
}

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
  // The marks so far, which the pointer draws the next one over, and what undo draws
  // them from again: a layer kept for each step took as many bytes as the picture has
  // pixels, four times.
  const done = document.createElement("canvas");
  done.width = width;
  done.height = height;
  const doneContext = done.getContext("2d", {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  let marks: readonly (readonly Mark[])[] = [[]];
  let drawing: Mark | null = null;
  /** The pointer that draws: another one meanwhile, such as the palm beside a pen, draws nothing. */
  let pointer = -1;
  let tool: RegionTool = "brush";
  let share = 0.06;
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
  /** The way of a mark on a layer. */
  const trace = (context: CanvasRenderingContext2D, { points }: Mark) => {
    context.beginPath();
    points.forEach((point, at) => {
      if (at === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    });
  };
  /** Draws a mark: the stroke of the brush or the eraser, or the ring of the lasso, which closes and fills what it holds once it is done. */
  const paint = (
    context: CanvasRenderingContext2D,
    mark: Mark,
    ended: boolean,
  ) => {
    const lasso = mark.tool === "lasso";
    if (lasso && ended && mark.points.length < 3) {
      return;
    }
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = MARK_COLOR;
    context.fillStyle = MARK_COLOR;
    trace(context, mark);
    if (lasso && ended) {
      context.closePath();
      context.fill();
    } else {
      if (lasso) {
        context.lineWidth = Math.max(2, mark.width / 6);
        context.setLineDash([mark.width / 3, mark.width / 4]);
      } else {
        context.lineWidth = mark.width;
        context.globalCompositeOperation =
          mark.tool === "eraser" ? "destination-out" : "source-over";
      }
      const [first] = mark.points;
      if (first && mark.points.length === 1 && !lasso) {
        // A tap marks a dot.
        context.lineTo(first.x + 0.01, first.y);
      }
      context.stroke();
    }
    context.restore();
  };
  /** Shows the marks so far, and the one that the pointer draws over them. */
  const show = () => {
    inkContext.clearRect(0, 0, width, height);
    inkContext.drawImage(done, 0, 0);
    if (drawing) {
      paint(inkContext, drawing, false);
    }
  };
  /** Takes the marks of a step, the last, and draws them all again. */
  const take = (steps: readonly (readonly Mark[])[]) => {
    marks = steps;
    doneContext.clearRect(0, 0, width, height);
    for (const mark of marks.at(-1) ?? []) {
      paint(doneContext, mark, true);
    }
    show();
    changed();
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || (drawing && event.pointerId !== pointer)) {
      return;
    }
    event.preventDefault();
    ink.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    drawing = { tool, width: lineWidth(), points: [pointOf(event)] };
    show();
  };
  const move = (event: PointerEvent) => {
    if (!drawing || event.pointerId !== pointer) {
      return;
    }
    const coalesced = event.getCoalescedEvents?.() ?? [event];
    const points = coalesced.length > 0 ? coalesced : [event];
    drawing = {
      ...drawing,
      points: [...drawing.points, ...points.map(pointOf)],
    };
    show();
  };
  const up = (event: PointerEvent) => {
    if (!drawing || event.pointerId !== pointer) {
      return;
    }
    const mark = drawing;
    drawing = null;
    // Onto the marks so far, which stay as they are.
    paint(doneContext, mark, true);
    marks = [...marks, [...(marks.at(-1) ?? []), mark]];
    show();
    changed();
  };
  const undo = () => {
    if (marks.length > 1) {
      take(marks.slice(0, -1));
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
      take([...marks, []]);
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
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === "z"
    ) {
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
      // The marks as they are done, without the one that a finger still draws.
      return (options.write ?? pageFile)(done, "image/png");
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
