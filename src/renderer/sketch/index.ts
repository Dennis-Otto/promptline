/**
 * The pad of a sketch on a page, in the window and on the phone alike: it draws what the
 * pointer draws, a mouse, a pen or a finger, onto the paper of sketchSheetHtml, with
 * the tools, the width and the colour that its bar chose, writes a text where it is
 * tapped and the value of a dimension in a field of its own, and gives the picture as
 * a PNG with its note. What decides lies in src/shared/sketch.ts.
 */
import {
  BACKGROUND_ALPHA,
  cleared,
  drawnLength,
  drawSketch,
  drawStroke,
  EMPTY_SKETCH,
  erasedBy,
  extended,
  type Measure,
  SKETCH_COLORS,
  type Sketch,
  type SketchColor,
  type SketchFrame,
  type SketchNote,
  type SketchPicture,
  type SketchTool,
  type Stroke,
  sketchFont,
  sketchMarks,
  textSize,
  undone,
  withStroke,
} from "../../shared/sketch.ts";
import { type CanvasFile, pageFile } from "../canvas-file.ts";
import { sketchCursor } from "../cursors.ts";

/** The pad that a sheet shows. */
export interface SketchPad {
  /** The picture of the sketch as a PNG with its note; null where nothing is drawn. */
  picture(): Promise<{ data: Uint8Array; note: SketchNote } | null>;
  /**
   * Puts another part of the drawing or another picture behind the strokes, such as
   * another plate: the paper takes its size, and the strokes stay where they lie on the
   * paper.
   */
  setGround(ground: PadGround): void;
  /** Ends the pad, which lets go of the page. */
  close(): void;
}

/**
 * What a pad draws on: its size in pixels, and what lies behind it, where it has
 * something: a part of the drawing, the photo of the bed, or a picture of the chat.
 */
export interface PadGround {
  readonly width: number;
  readonly height: number;
  /** The picture behind, as large as the pad: of the part of the artboard that the frame names, or a picture of the chat. */
  readonly background: CanvasImageSource | null;
  /** The part of the artboard in mm that the background shows; null for a picture of the chat. */
  readonly frame: SketchFrame | null;
  /** The plate that the frame is, counted from 0, where the user chose one. */
  readonly plate?: number;
  /** The picture that the sketch marks up: a picture of the chat, or the photo of the bed. */
  readonly picture?: SketchPicture;
  /** The name of the button that shows the background, such as Picture; Drawing where none is given. */
  readonly label?: string;
}

/** The ground of a pad, and what it tells of its changes. */
export interface PadOptions extends PadGround {
  /** Called after each change, with whether the pad is empty now. */
  readonly changed: (empty: boolean) => void;
  /** Writes the picture as a file; on the thread of the page unless given, as on the phone. */
  readonly write?: CanvasFile;
}

/** The least length in pixels of a dimension, so that a tap draws none. */
const LEAST_DIMENSION = 6;

/** Opens the pad in the markup of sketchSheetHtml inside root. */
export function openPad(root: HTMLElement, options: PadOptions): SketchPad {
  const paper = root.querySelector(".sketch-paper") as HTMLElement;
  const back = root.querySelector(".sketch-back") as HTMLCanvasElement;
  const ink = root.querySelector(".sketch-ink") as HTMLCanvasElement;
  const field = root.querySelector(".sketch-type") as HTMLInputElement;
  const groundButton = root.querySelector<HTMLElement>(
    '[data-ground="drawing"]',
  );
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
  /** The width of a text in pixels of the picture, as the canvas writes it. */
  const measure: Measure = (text, size) => {
    inkContext.font = sketchFont(size);
    return inkContext.measureText(text).width;
  };
  let sketch: Sketch = EMPTY_SKETCH;
  let drawing: Stroke | null = null;
  /** The pointer that draws: another one meanwhile, such as the palm beside a pen, draws nothing. */
  let pointer = -1;
  /** The text or the dimension whose words are being typed into the field. */
  let typing: Stroke | null = null;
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
    // The texts and the dimensions that the eraser touches go as it moves.
    drawSketch(inkContext, erasedBy(sketch.strokes, drawing, measure));
    for (const stroke of [drawing, typing]) {
      if (stroke) {
        drawStroke(inkContext, stroke);
      }
    }
  };
  // Empty while it holds no stroke, and no dimension or words wait in the field, which
  // Add to Chat puts onto the pad first.
  const empty = () =>
    sketch.strokes.length === 0 &&
    !(typing && (typing.tool === "dimension" || field.value.trim()));
  const changed = () => {
    paintInk();
    options.changed(empty());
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

  /**
   * The field over the paper where a text begins, or over the middle of a dimension,
   * as large as its letters show on the paper, with the hint of its tool; a dimension
   * over the drawing offers its length in mm, chosen, so that typing replaces it.
   */
  const openField = (stroke: Stroke) => {
    typing = stroke;
    const [first, second] = stroke.points as [
      { x: number; y: number },
      { x: number; y: number } | undefined,
    ];
    const dimension = stroke.tool === "dimension";
    const at = second
      ? { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
      : first;
    const shown = ink.getBoundingClientRect().width / width;
    field.style.left = `${(at.x / width) * 100}%`;
    field.style.top = `${(at.y / height) * 100}%`;
    field.style.fontSize = `${Math.max(16, textSize(stroke.width) * shown)}px`;
    field.style.color = stroke.color;
    field.classList.toggle("centred", dimension);
    field.placeholder =
      (dimension ? field.dataset.hintDimension : field.dataset.hintText) ?? "";
    field.setAttribute("aria-label", field.placeholder);
    field.value =
      dimension && second && behind && ground.background
        ? drawnLength(
            first,
            second,
            ground.frame,
            { width, height },
            document.documentElement.lang === "de" ? "de" : "en",
          )
        : "";
    field.hidden = false;
    field.focus();
    field.select();
    changed();
  };
  /** Ends the typing: the words go onto the pad, a text without any goes; cancelled, neither. */
  const closeField = (keep: boolean) => {
    const stroke = typing;
    if (!stroke) {
      return;
    }
    typing = null;
    const words = field.value.trim();
    field.hidden = true;
    field.value = "";
    if (keep && (words || stroke.tool === "dimension")) {
      sketch = withStroke(
        sketch,
        words ? { ...stroke, text: words } : stroke,
        measure,
      );
    }
    changed();
  };
  field.addEventListener("blur", () => closeField(true));
  field.addEventListener("input", () => options.changed(empty()));

  /** The point of the pad under the pointer, in pixels of the picture. */
  const pointOf = (event: PointerEvent) => {
    const box = ink.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * width) / Math.max(1, box.width),
      y: ((event.clientY - box.top) * height) / Math.max(1, box.height),
    };
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || (drawing && event.pointerId !== pointer)) {
      return;
    }
    event.preventDefault();
    // A tap beside the field ends its typing, and begins what the tool draws.
    closeField(true);
    ink.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    drawing = { tool, color, width: lineWidth, points: [pointOf(event)] };
    paintInk();
  };
  const move = (event: PointerEvent) => {
    if (!drawing || event.pointerId !== pointer) {
      return;
    }
    // The points that the system gathered between two frames, for an even line.
    const points = event.getCoalescedEvents?.() ?? [event];
    for (const each of points.length > 0 ? points : [event]) {
      drawing = extended(drawing, pointOf(each));
    }
    paintInk();
  };
  const up = (event: PointerEvent) => {
    const stroke = drawing;
    if (!stroke || event.pointerId !== pointer) {
      return;
    }
    drawing = null;
    // A text and a dimension take their words in the field, once the finger is up.
    if (event.type === "pointerup" && stroke.tool === "text") {
      openField(stroke);
      return;
    }
    if (stroke.tool === "dimension") {
      const [from, to] = stroke.points;
      if (
        event.type === "pointerup" &&
        from &&
        to &&
        Math.hypot(to.x - from.x, to.y - from.y) >= LEAST_DIMENSION
      ) {
        openField(stroke);
      } else {
        paintInk();
      }
      return;
    }
    if (stroke.tool === "text") {
      paintInk();
      return;
    }
    sketch = withStroke(sketch, stroke, measure);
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
  // Tab, Enter on a button, and Escape, which closes the sheet. In the field of a text,
  // Enter puts it on the paper and Escape takes it back, and the sheet stays.
  const key = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.target === field) {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        closeField(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeField(false);
      }
      return;
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      event.key.toLowerCase() === "z"
    ) {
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
      closeField(true);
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
        return (options.write ?? pageFile)(out, "image/png");
      };
      const marks = sketchMarks(sketch.strokes);
      const written = marks.length > 0 ? { marks } : {};
      const over = behind && ground.background !== null;
      const picture = over ? ground.picture : undefined;
      const note: SketchNote =
        picture && !("bed" in picture)
          ? { frame: null, picture, ...written }
          : over && ground.frame
            ? {
                frame: ground.frame,
                ...(ground.plate === undefined ? {} : { plate: ground.plate }),
                ...(picture ? { picture } : {}),
                ...written,
              }
            : { frame: null, ...written };
      try {
        const data = await encode(note.frame !== null || "picture" in note);
        return data ? { data, note } : null;
      } catch {
        const data = await encode(false);
        return data ? { data, note: { frame: null, ...written } } : null;
      }
    },
    setGround(next) {
      closeField(true);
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
      if (groundButton && next.label) {
        groundButton.textContent = next.label;
      }
      paintBack();
      changed();
      showPointer();
    },
    close() {
      typing = null;
      field.hidden = true;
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
