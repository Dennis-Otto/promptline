/**
 * The page of the window, as docs/decisions/0028-the-window-follows-apples-human-interface-guidelines.md
 * decides: the canvas fills it, and the toolbar, the tools and the sidebar float above.
 * What decides is here, as plain functions; index.ts wires them to the DOM.
 */
import type { Document, Process } from "../shared/document/model.ts";
import { type CanvasColors, DARK, LIGHT } from "./canvas/draw.ts";

/** What the main process tells the page about the system. */
export interface Appearance {
  /** The accent colour of the system as #rrggbb, or null where it has none. */
  readonly accent: string | null;
  readonly platform: string;
}

/** The calls that the preload script gives the page as window.app. */
export interface AppApi {
  document(): Promise<Document>;
  appearance(): Promise<Appearance>;
  /** Calls the listener with the document after each step of an agent. */
  onDocumentChanged(listener: (document: Document) => void): void;
}

/** What draws a document onto the canvas, as index.ts sets it up with CanvasKit. */
export type Painter = (document: Document) => {
  objects: number;
  skipped: number;
};

export const TOOLS = [
  { id: "select", label: "Select", key: "v", icon: "mouse-pointer-2" },
  { id: "pen", label: "Pen", key: "p", icon: "pen-tool" },
  { id: "rectangle", label: "Rectangle", key: "r", icon: "square" },
  { id: "ellipse", label: "Ellipse", key: "e", icon: "circle" },
  { id: "text", label: "Text", key: "t", icon: "type" },
  { id: "hand", label: "Hand", key: "h", icon: "hand" },
] as const;
export type Tool = (typeof TOOLS)[number]["id"];

export const PANELS = [
  { id: "chat", label: "Chat", icon: "message-square" },
  { id: "layers", label: "Layers", icon: "layers" },
  { id: "inspector", label: "Inspector", icon: "sliders-horizontal" },
] as const;
export type Panel = (typeof PANELS)[number]["id"];

/**
 * The tool that a key chooses, as the key of each tool says, or null: a key with a
 * modifier, or in a field of text, belongs to the field or to a shortcut of the app.
 */
export function toolForKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  inField: boolean;
}): Tool | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.inField) {
    return null;
  }
  return TOOLS.find((tool) => tool.key === event.key.toLowerCase())?.id ?? null;
}

const ESCAPED: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text as HTML shows it, whatever it holds. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPED[character] as string);
}

const PROCESS_LABELS: Record<Process, string> = {
  cut: "Cut",
  score: "Score",
  "engrave-vector": "Engrave",
  "engrave-raster": "Raster",
  "print-and-cut": "Print & cut",
  none: "—",
};

/** The rows of the panel of the layers, the top layer first, as the canvas stacks them. */
export function layerRows(document: Document): string {
  return [...document.layers]
    .reverse()
    .map(
      (layer) =>
        `<li class="layer${layer.visible ? "" : " hidden"}" data-layer="${escapeHtml(layer.id)}">` +
        `<span class="name">${escapeHtml(layer.name)}</span>` +
        `<span class="process process-${layer.process}">${PROCESS_LABELS[layer.process]}</span>` +
        `<span class="count" aria-label="${layer.objects.length} objects">${layer.objects.length}</span>` +
        "</li>",
    )
    .join("");
}

/** The colours of the canvas, for the light or the dark appearance. */
export function canvasColors(dark: boolean): CanvasColors {
  return dark ? DARK : LIGHT;
}

/** The accent colour that the page uses: the system's, or blue where it has none. */
export function accentOf(appearance: Appearance): string {
  return appearance.accent && /^#[0-9a-f]{6}$/i.test(appearance.accent)
    ? appearance.accent
    : "#0a84ff";
}

/**
 * Draws the document of the app, lists its layers, and marks the canvas with what it
 * drew, which the end-to-end test reads.
 */
export async function mount(
  root: Pick<globalThis.Document, "querySelector">,
  api: AppApi,
  painter: Painter,
): Promise<Document> {
  const canvas = root.querySelector<HTMLCanvasElement>("#canvas");
  const layers = root.querySelector<HTMLElement>("#layers");
  if (!(canvas && layers)) {
    throw new Error("The page lacks the canvas #canvas or the list #layers.");
  }
  const document = await api.document();
  const drawn = painter(document);
  canvas.dataset.objects = String(drawn.objects);
  canvas.dataset.skipped = String(drawn.skipped);
  layers.innerHTML = layerRows(document);
  return document;
}
