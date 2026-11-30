// The entry of the page, which only the renderer runs: the E2E test covers it. It loads
// CanvasKit from canvaskit.wasm beside it, draws the document onto a WebGL surface of
// the canvas, and wires the toolbar, the tools and the sidebar of page.ts to the DOM.
import CanvasKitInit from "canvaskit";
import {
  ArrowUp,
  Circle,
  createIcons,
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
import type { Document } from "../shared/document/model.ts";
import { drawDocument } from "./canvas/draw.ts";
import { surfaces } from "./canvas/surface.ts";
import { fit, type Insets, pan, type View, zoom } from "./canvas/view.ts";
import { showFailure } from "./failure.ts";
import {
  type AppApi,
  accentOf,
  canvasColors,
  chatEventHtml,
  layerRows,
  mount,
  type Panel,
  type Tool,
  toolForKey,
  userMessageHtml,
} from "./page.ts";

declare global {
  interface Window {
    app: AppApi;
  }
}

createIcons({
  icons: {
    ArrowUp,
    Circle,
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

function paint(shown: Document) {
  current = shown;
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
  surface.flush();
  return drawn;
}

function repaint(next?: View) {
  if (current) {
    view = next ?? view;
    paint(current);
  }
}

const shown = await mount(document, window.app, paint);
(document.querySelector("#title") as HTMLElement).textContent = "Welcome";
document.title = `Welcome — ${shown.layers.length} layers`;
// An agent changed the document: draw it, and list its layers, again.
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
  const tool = toolForKey({
    ...event,
    key: event.key,
    inField:
      event.target instanceof Element &&
      event.target.matches("input, textarea"),
  });
  if (tool) {
    chooseTool(tool);
  }
});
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
