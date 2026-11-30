// The entry of the page, which only the renderer runs: the E2E test covers it. It loads
// CanvasKit from canvaskit.wasm beside it, draws the document onto a WebGL surface of
// the canvas, and wires the toolbar, the tools and the sidebar of page.ts to the DOM.
import CanvasKitInit from "canvaskit";
import {
  ArrowUp,
  Circle,
  createIcons,
  FolderOpen,
  Hand,
  Layers,
  MessageSquare,
  MousePointer2,
  PanelRight,
  PenTool,
  Redo2,
  Scan,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide";
import type { Document, DrawObject } from "../shared/document/model.ts";
import { applyAll } from "../shared/document/operations.ts";
import { drawDocument, drawSelection, pathBounds } from "./canvas/draw.ts";
import { surfaces } from "./canvas/surface.ts";
import {
  fit,
  type Insets,
  pan,
  toDocument,
  type View,
  zoom,
} from "./canvas/view.ts";
import { showFailure } from "./failure.ts";
import {
  type FieldKey,
  fieldEdit,
  inspect,
  inspectorHtml,
} from "./inspector.ts";
import {
  type AppApi,
  accentOf,
  canvasColors,
  chatEventHtml,
  fileForKey,
  historyForKey,
  layerRows,
  mount,
  type Panel,
  type Tool,
  toolForKey,
  userMessageHtml,
} from "./page.ts";
import {
  boundsOf,
  moveEdit,
  nudgeOf,
  objectAt,
  removeEdit,
  select,
  stillThere,
} from "./tools/select.ts";
import { dragBox, type Edit, shapeEdit, shapeOfTool } from "./tools/shapes.ts";

declare global {
  interface Window {
    app: AppApi;
  }
}

createIcons({
  icons: {
    ArrowUp,
    Circle,
    FolderOpen,
    Hand,
    Layers,
    MessageSquare,
    MousePointer2,
    PanelRight,
    PenTool,
    Redo2,
    Scan,
    SlidersHorizontal,
    Sparkles,
    Square,
    Type,
    Undo2,
    ZoomIn,
    ZoomOut,
  },
});

const appearance = await window.app.appearance();
document.documentElement.style.setProperty("--accent", accentOf(appearance));
document.body.dataset.platform = appearance.platform;

// A failure as the page starts shows in the window, and marks it for the E2E test.
addEventListener("error", (event) =>
  showFailure(document, event.error ?? event.message),
);
addEventListener("unhandledrejection", (event) =>
  showFailure(document, event.reason),
);

const kit = await CanvasKitInit({ locateFile: (file) => `./${file}` });
// Software draws on a layer above the canvas once the system took WebGL away from it;
// the layer lets the pointer through, so that the canvas keeps every event.
const drawing = surfaces(kit, () => {
  const layer = document.createElement("canvas");
  layer.id = "canvas-software";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  return layer;
});
const canvas = document.querySelector("#canvas") as HTMLCanvasElement;
const dark = matchMedia("(prefers-color-scheme: dark)");
let current: Document | undefined;
let view: View | undefined;
// The system may take the context of WebGL away, such as when its GPU resets, and
// may never give it back: the canvas draws on in software at once.
canvas.addEventListener("webglcontextlost", () => {
  drawing.lost();
  repaint();
});
/** The ids of the selected objects, in the order of their selection. */
let selection: string[] = [];
const measure = (d: string) => pathBounds(kit, d);
const accent = accentOf(appearance);

/** The parts of the canvas that the title bar, the tools and the sidebar cover, in pixels of the canvas. */
function insets(): Insets {
  const ratio = window.devicePixelRatio;
  const edge = (selector: string, side: "bottom" | "right" | "left") => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || element.getClientRects().length === 0) {
      return 0;
    }
    const box = element.getBoundingClientRect();
    return side === "left"
      ? innerWidth - box.left
      : side === "right"
        ? box.right
        : box.bottom;
  };
  return {
    top: edge("#titlebar", "bottom") * ratio,
    left: edge("#tools", "right") * ratio,
    right: edge("#sidebar", "left") * ratio,
    bottom: 0,
  };
}

/** Draws a document, the current one or a preview of a step, and marks the canvas. */
function draw(shown: Document) {
  const ratio = window.devicePixelRatio;
  // One surface for every drawing at this size, as surface.ts keeps it.
  const surface = drawing.surface(
    canvas,
    Math.round(canvas.clientWidth * ratio),
    Math.round(canvas.clientHeight * ratio),
  );
  canvas.dataset.renderer = drawing.renderer;
  view ??= fit(shown.artboard, canvas.width, canvas.height, insets());
  const drawn = drawDocument(
    kit,
    surface.getCanvas(),
    shown,
    view,
    canvasColors(dark.matches),
  );
  const selected = stillThere(shown, selection);
  const boxes = selected.flatMap((id) => {
    const box = boundsOf(shown.objects[id] as DrawObject, measure);
    return box ? [box] : [];
  });
  drawSelection(kit, surface.getCanvas(), boxes, view, accent, ratio);
  canvas.dataset.selected = selected.join(" ");
  showInspector(shown, selected);
  surface.flush();
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
  return drawn;
}

function paint(shown: Document) {
  current = shown;
  selection = stillThere(shown, selection);
  return draw(shown);
}

/**
 * Shows the values of the selection in the inspector. A field with the focus keeps it,
 * and a field that the user is typing in keeps what they typed.
 */
const inspector = document.querySelector("#panel-inspector") as HTMLElement;
function showInspector(shown: Document, selected: readonly string[]) {
  const focused =
    document.activeElement instanceof HTMLInputElement &&
    inspector.contains(document.activeElement)
      ? document.activeElement
      : null;
  inspector.innerHTML = inspectorHtml(inspect(shown, selected, measure));
  // The policy of the page allows no style in the markup, so the swatches get theirs here.
  for (const swatch of inspector.querySelectorAll<HTMLElement>(
    ".swatch[data-color]",
  )) {
    swatch.style.backgroundColor = swatch.dataset.color as string;
  }
  const again =
    focused &&
    inspector.querySelector<HTMLInputElement>(`input[name="${focused.name}"]`);
  if (focused && again) {
    if (focused.value !== focused.defaultValue) {
      again.value = focused.value;
    }
    again.focus();
  }
}

/** Commits a step by hand; a step that the document refuses leaves it as it was. */
async function commit(edit: Edit | null) {
  if (!edit) {
    return;
  }
  const refused = await window.app.edit(edit.label, edit.operations);
  if (refused) {
    console.warn(`The document refused "${edit.label}":`, refused);
    repaint();
  }
}

function repaint(next?: View) {
  if (current) {
    view = next ?? view;
    paint(current);
  }
}

await mount(document, window.app, paint);
document
  .querySelector<HTMLElement>("[data-command=undo]")
  ?.setAttribute(
    "title",
    appearance.platform === "darwin" ? "Undo (⌘Z)" : "Undo (Ctrl+Z)",
  );
document
  .querySelector<HTMLElement>("[data-command=redo]")
  ?.setAttribute(
    "title",
    appearance.platform === "darwin" ? "Redo (⇧⌘Z)" : "Redo (Ctrl+Y)",
  );
// The title of the project: its name, and whether it changed since its last save.
function showTitle(title: string) {
  (document.querySelector("#title") as HTMLElement).textContent = title;
  document.title = title;
}
showTitle(await window.app.project());
window.app.onProjectChanged(showTitle);
// A step, by hand or of an agent, changed the document: draw it, and list its layers, again.
window.app.onDocumentChanged((changed) => {
  // The lists first, so that they show the document whether the canvas can draw or not.
  (document.querySelector("#layers") as HTMLElement).innerHTML =
    layerRows(changed);
  paint(changed);
});

function chooseTool(tool: Tool) {
  for (const button of document.querySelectorAll<HTMLElement>(
    "button[data-tool]",
  )) {
    button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
  }
  canvas.dataset.activeTool = tool;
}

function showPanel(panel: Panel) {
  for (const tab of document.querySelectorAll<HTMLElement>("[data-panel]")) {
    tab.setAttribute("aria-selected", String(tab.dataset.panel === panel));
  }
  for (const section of document.querySelectorAll<HTMLElement>(".panel")) {
    section.hidden = section.id !== `panel-${panel}`;
  }
}

document.querySelector("#tools")?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-tool]");
  if (button?.dataset.tool) {
    chooseTool(button.dataset.tool as Tool);
  }
});
document.querySelector(".segmented")?.addEventListener("click", (event) => {
  const tab = (event.target as Element).closest<HTMLElement>("[data-panel]");
  if (tab?.dataset.panel) {
    showPanel(tab.dataset.panel as Panel);
  }
});
document.querySelector("#titlebar")?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "[data-command]",
  );
  const middle = [canvas.width / 2, canvas.height / 2] as const;
  switch (button?.dataset.command) {
    case "file": {
      const box = button.getBoundingClientRect();
      return void window.app.fileMenu(box.left, box.bottom + 4);
    }
    case "undo":
      return void window.app.undo();
    case "redo":
      return void window.app.redo();
    case "zoom-in":
      return view && repaint(zoom(view, 1.25, ...middle));
    case "zoom-out":
      return view && repaint(zoom(view, 0.8, ...middle));
    case "zoom-fit":
      return (
        current &&
        repaint(fit(current.artboard, canvas.width, canvas.height, insets()))
      );
    case "sidebar": {
      const hidden = document.body.classList.toggle("sidebar-hidden");
      button.setAttribute("aria-pressed", String(!hidden));
      return;
    }
  }
});
addEventListener("keydown", (event) => {
  const keys = {
    key: event.key,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    inField:
      event.target instanceof Element &&
      event.target.matches("input, textarea"),
  };
  // Escape in a field of the inspector puts its value back and leaves it.
  if (
    event.key === "Escape" &&
    event.target instanceof HTMLInputElement &&
    inspector.contains(event.target)
  ) {
    event.target.value = event.target.defaultValue;
    event.target.blur();
    return;
  }
  const file = fileForKey(keys, appearance.platform);
  if (file) {
    event.preventDefault();
    void window.app.project(file);
    return;
  }
  const step = historyForKey(keys, appearance.platform);
  if (step) {
    event.preventDefault();
    void window.app[step]();
    return;
  }
  if (event.key === "Escape" && (gesture || selection.length > 0)) {
    // Escape cancels a drag first, then empties the selection.
    if (gesture) {
      gesture = null;
    } else {
      selection = [];
    }
    repaint();
    return;
  }
  if (current && selection.length > 0 && !keys.inField) {
    const nudge = nudgeOf(event.key, event.shiftKey);
    if (nudge || event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      void commit(
        nudge
          ? moveEdit(current, selection, ...nudge)
          : removeEdit(current, selection),
      );
      return;
    }
  }
  const tool = toolForKey(keys);
  if (tool) {
    chooseTool(tool);
  }
});

// A drag on the canvas: a shape tool spans a shape, whose preview follows the pointer
// until letting go commits it as a step; the hand pans the view.
type Gesture =
  | { kind: "shape"; from: [number, number]; edit: Edit | null }
  | { kind: "move"; from: [number, number]; edit: Edit | null }
  | { kind: "pan"; x: number; y: number };
let gesture: Gesture | null = null;
const pointIn = (event: PointerEvent, shown: View) =>
  toDocument(
    shown,
    event.offsetX * window.devicePixelRatio,
    event.offsetY * window.devicePixelRatio,
  );
canvas.addEventListener("pointerdown", (event) => {
  if (!(view && current) || event.button !== 0) {
    return;
  }
  const tool = canvas.dataset.activeTool;
  if (shapeOfTool(tool)) {
    gesture = { kind: "shape", from: pointIn(event, view), edit: null };
  } else if (tool === "select") {
    // A hit within 4 pixels of an outline counts, at every zoom.
    const point = pointIn(event, view);
    const hit = objectAt(
      current,
      point,
      (4 * window.devicePixelRatio) / view.scale,
      measure,
    );
    selection = select(selection, hit, event.shiftKey);
    repaint();
    if (!hit || !selection.includes(hit)) {
      return;
    }
    gesture = { kind: "move", from: point, edit: null };
  } else if (tool === "hand") {
    gesture = { kind: "pan", x: event.clientX, y: event.clientY };
  } else {
    return;
  }
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!(gesture && view && current)) {
    return;
  }
  if (gesture.kind === "pan") {
    const ratio = window.devicePixelRatio;
    const moved = pan(
      view,
      (event.clientX - gesture.x) * ratio,
      (event.clientY - gesture.y) * ratio,
    );
    gesture = { kind: "pan", x: event.clientX, y: event.clientY };
    repaint(moved);
    return;
  }
  if (gesture.kind === "move") {
    const [x, y] = pointIn(event, view);
    gesture.edit = moveEdit(
      current,
      selection,
      x - gesture.from[0],
      y - gesture.from[1],
    );
    draw(
      gesture.edit
        ? applyAll(current, gesture.edit.operations).document
        : current,
    );
    return;
  }
  const kind = shapeOfTool(canvas.dataset.activeTool);
  const box =
    kind &&
    dragBox({
      from: gesture.from,
      to: pointIn(event, view),
      square: event.shiftKey,
      centred: event.altKey,
    });
  gesture.edit = kind && box ? shapeEdit(current, kind, box) : null;
  draw(
    gesture.edit
      ? applyAll(current, gesture.edit.operations).document
      : current,
  );
});
const finish = async (event: PointerEvent) => {
  const done = gesture;
  gesture = null;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  if (done?.kind === "pan" || !done) {
    return;
  }
  if (done.edit && event.type === "pointerup") {
    if (done.kind === "shape") {
      // The new shape becomes the selection, as in every editor of vectors.
      const added = done.edit.operations[0];
      selection = added?.type === "add-object" ? [added.object.id] : [];
    }
    await commit(done.edit);
  } else {
    repaint();
  }
};
canvas.addEventListener("pointerup", finish);
canvas.addEventListener("pointercancel", finish);
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    if (!view) {
      return;
    }
    const ratio = window.devicePixelRatio;
    // Pinch and Ctrl with the wheel zoom about the pointer; the wheel alone pans.
    repaint(
      event.ctrlKey
        ? zoom(
            view,
            Math.exp(-event.deltaY / 300),
            event.offsetX * ratio,
            event.offsetY * ratio,
          )
        : pan(view, -event.deltaX * ratio, -event.deltaY * ratio),
    );
  },
  { passive: false },
);
dark.addEventListener("change", () => repaint());
new ResizeObserver(() => repaint()).observe(canvas);

// The chat: a message goes to the agent, and each of its events shows as it comes.
const messages = document.querySelector("#messages") as HTMLOListElement;
const composer = document.querySelector(".composer") as HTMLFormElement;
const input = composer.querySelector("input") as HTMLInputElement;
function show(html: string) {
  messages.insertAdjacentHTML("beforeend", html);
  messages.lastElementChild?.scrollIntoView({ block: "end" });
}
window.app.onChatEvent((event) => {
  if (event.type === "tool-result") {
    messages
      .querySelector(`[data-call="${CSS.escape(event.id)}"]`)
      ?.setAttribute("data-ok", String(event.ok));
    return;
  }
  const html = chatEventHtml(event);
  if (html) {
    show(html);
  }
});
composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const prompt = input.value.trim();
  if (!prompt || document.body.classList.contains("thinking")) {
    return;
  }
  input.value = "";
  show(userMessageHtml(prompt));
  document.body.classList.add("thinking");
  try {
    await window.app.chat(prompt);
  } finally {
    document.body.classList.remove("thinking");
  }
});

// A value typed into the inspector: Enter or leaving the field commits it as a step,
// and a value that the field doesn't take says why.
inspector.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (!current) {
    return;
  }
  const edit = fieldEdit(
    current,
    selection,
    input.name as FieldKey,
    input.value,
    measure,
  );
  if (typeof edit === "string") {
    input.setAttribute("aria-invalid", "true");
    input.title = edit;
    return;
  }
  input.removeAttribute("aria-invalid");
  // The value is taken: the inspector shows it again as the document has it.
  input.defaultValue = input.value;
  if (edit) {
    void commit(edit);
  } else {
    repaint();
  }
});
inspector.addEventListener("submit", (event) => event.preventDefault());
