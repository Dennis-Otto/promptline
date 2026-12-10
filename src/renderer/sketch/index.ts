/**
 * The pad of a sketch on a page, in the window and on the phone alike: it draws what the
 * pointer draws, a mouse, a pen or a finger, onto the paper of sketchSheetHtml, with
 * the tools, the width and the colour that its bar chose, and gives the picture as a
 * PNG with its note. What decides lies in src/shared/sketch.ts.
 */
import {
  BACKGROUND_ALPHA,
  cleared,
  drawSketch,
  drawStroke,
  EMPTY_SKETCH,
  extended,
  SKETCH_COLORS,
  type Sketch,
  type SketchColor,
  type SketchFrame,
  type SketchNote,
  type SketchTool,
  type Stroke,
  undone,
  withStroke,
} from "../../shared/sketch.ts";
import { sketchCursor } from "../cursors.ts";

/** The pad that a sheet shows. */
export interface SketchPad {
  /** The picture of the sketch as a PNG with its note; null where nothing is drawn. */
  picture(): Promise<{ data: Uint8Array; note: SketchNote } | null>;
  /**
   * Puts another part of the drawing behind the strokes, such as another plate: the
   * paper takes its size, and the strokes stay where they lie on the paper.
   */
  setGround(ground: PadGround): void;
  /** Ends the pad, which lets go of the page. */
  close(): void;
}

/** What a pad draws on: its size in pixels, and the drawing behind it, where it has one. */
export interface PadGround {
  readonly width: number;
  readonly height: number;
  /** The picture of the part of the artboard that the frame names, as large as the pad. */
  readonly background: CanvasImageSource | null;
  readonly frame: SketchFrame | null;
  /** The plate that the frame is, counted from 0, where the user chose one. */
  readonly plate?: number;
}

/** The ground of a pad, and what it tells of its changes. */
export interface PadOptions extends PadGround {
  /** Called after each change, with whether the pad is empty now. */
  readonly changed: (empty: boolean) => void;
}

/** Opens the pad in the markup of sketchSheetHtml inside root. */
export function openPad(root: HTMLElement, options: PadOptions): SketchPad {
  const paper = root.querySelector(".sketch-paper") as HTMLElement;
  const back = root.querySelector(".sketch-back") as HTMLCanvasElement;
  const ink = root.querySelector(".sketch-ink") as HTMLCanvasElement;
  let ground: PadGround = options;
  let { width, height } = options;
  const size = () => {
    for (const layer of [back, ink]) {
      layer.width = width;
      layer.height = height;
    }
    paper.style.aspectRatio = `${width} / ${height}`;
    paper.style.setProperty("--sketch-width", `${width}px`);
  };
  size();
  const backContext = back.getContext("2d") as CanvasRenderingContext2D;
  const inkContext = ink.getContext("2d") as CanvasRenderingContext2D;
  let sketch: Sketch = EMPTY_SKETCH;
  let drawing: Stroke | null = null;
  let tool: SketchTool = "pen";
  let color: string = SKETCH_COLORS.black;
  let lineWidth = 4;
  let behind = options.background !== null;

  const paintBack = () => {
    backContext.globalAlpha = 1;
    backContext.fillStyle = "#ffffff";
    backContext.fillRect(0, 0, width, height);
    if (behind && ground.background) {
      backContext.globalAlpha = BACKGROUND_ALPHA;
      backContext.drawImage(ground.background, 0, 0, width, height);
      backContext.globalAlpha = 1;
    }
  };
  const paintInk = () => {
    inkContext.clearRect(0, 0, width, height);
    drawSketch(inkContext, sketch.strokes);
    if (drawing) {
      drawStroke(inkContext, drawing);
    }
  };
  const changed = () => {
    paintInk();
    options.changed(sketch.strokes.length === 0);
  };
  // The pointer shows what the tool draws, as large as it draws on the paper as shown:
  // anew as it comes onto the paper, and as the tool, the width or the colour changes.
  const showPointer = () => {
    const shown = ink.getBoundingClientRect().width / width;
    ink.style.cursor = sketchCursor(tool, color, lineWidth, shown);
  };
  paintBack();
  changed();
  showPointer();

  /** The point of the pad under the pointer, in pixels of the picture. */
  const pointOf = (event: PointerEvent) => {
    const box = ink.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * width) / Math.max(1, box.width),
      y: ((event.clientY - box.top) * height) / Math.max(1, box.height),
    };
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    ink.setPointerCapture(event.pointerId);
    drawing = { tool, color, width: lineWidth, points: [pointOf(event)] };
    paintInk();
  };
  const move = (event: PointerEvent) => {
    if (!drawing) {
      return;
    }
    // The points that the system gathered between two frames, for an even line.
    const points = event.getCoalescedEvents?.() ?? [event];
    for (const each of points.length > 0 ? points : [event]) {
      drawing = extended(drawing, pointOf(each));
    }
    paintInk();
  };
  const up = () => {
    if (!drawing) {
      return;
    }
    sketch = withStroke(sketch, drawing);
    drawing = null;
    changed();
  };
  const press = (selector: string, chosen: HTMLElement) => {
    for (const button of root.querySelectorAll<HTMLElement>(selector)) {
      button.setAttribute("aria-pressed", String(button === chosen));
    }
  };
  const click = (event: MouseEvent) => {
    const button = (event.target as Element).closest<HTMLElement>("button");
    if (!button) {
      return;
    }
    const data = button.dataset;
    if (data.sketchTool) {
      tool = data.sketchTool as SketchTool;
      press("[data-sketch-tool]", button);
    } else if (data.width) {
      lineWidth = Number(data.width);
      press("[data-width]", button);
    } else if (data.color) {
      color = SKETCH_COLORS[data.color as SketchColor];
      press("[data-color]", button);
      // A colour chosen while the eraser is on draws again.
      if (tool === "eraser") {
        tool = "pen";
        press(
          "[data-sketch-tool]",
          root.querySelector('[data-sketch-tool="pen"]') as HTMLElement,
        );
      }
    } else if (data.ground) {
      behind = data.ground === "drawing";
      press("[data-ground]", button);
      paintBack();
    } else if (data.sketch === "undo") {
      sketch = undone(sketch);
      changed();
    } else if (data.sketch === "clear") {
      sketch = cleared(sketch);
      changed();
    }
    showPointer();
  };
  // While the pad is open, the keys are its own: Ctrl+Z or ⌘Z undoes a stroke, and no
  // shortcut of the page behind changes the drawing. Their own effects stay, such as
  // Tab, Enter on a button, and Escape, which closes the sheet.
  const key = (event: KeyboardEvent) => {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      sketch = undone(sketch);
      changed();
    }
  };
  ink.addEventListener("pointerenter", showPointer);
  ink.addEventListener("pointerdown", down);
  ink.addEventListener("pointermove", move);
  ink.addEventListener("pointerup", up);
  ink.addEventListener("pointercancel", up);
  root.addEventListener("click", click);
  addEventListener("keydown", key, true);

  return {
    async picture() {
      if (sketch.strokes.length === 0) {
        return null;
      }
      // The strokes over the background, or over white paper alone where a browser
      // won't give the picture of the drawing out again, as Safari may with an SVG.
      const encode = async (behind: boolean) => {
        const out = document.createElement("canvas");
        out.width = width;
        out.height = height;
        const context = out.getContext("2d") as CanvasRenderingContext2D;
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
        if (behind) {
          context.drawImage(back, 0, 0);
        }
        context.drawImage(ink, 0, 0);
        const blob = await new Promise<Blob | null>((done) =>
          out.toBlob(done, "image/png"),
        );
        return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
      };
      const shown = behind && ground.frame !== null;
      const note: SketchNote = !shown
        ? { frame: null }
        : ground.plate === undefined
          ? { frame: ground.frame }
          : { frame: ground.frame, plate: ground.plate };
      try {
        const data = await encode(shown);
        return data ? { data, note } : null;
      } catch {
        const data = await encode(false);
        return data ? { data, note: { frame: null } } : null;
      }
    },
    setGround(next) {
      // The strokes keep their place on the paper where its size changes.
      const across = next.width / width;
      const down = next.height / height;
      if (across !== 1 || down !== 1) {
        const moved = (stroke: Stroke): Stroke => ({
          ...stroke,
          points: stroke.points.map((point) => ({
            x: point.x * across,
            y: point.y * down,
          })),
        });
        sketch = {
          strokes: sketch.strokes.map(moved),
          before: sketch.before.map((strokes) => strokes.map(moved)),
        };
        width = next.width;
        height = next.height;
        size();
      }
      ground = next;
      paintBack();
      changed();
      showPointer();
    },
    close() {
      ink.removeEventListener("pointerenter", showPointer);
      ink.removeEventListener("pointerdown", down);
      ink.removeEventListener("pointermove", move);
      ink.removeEventListener("pointerup", up);
      ink.removeEventListener("pointercancel", up);
      root.removeEventListener("click", click);
      removeEventListener("keydown", key, true);
    },
  };
}
