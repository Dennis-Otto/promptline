/**
 * The panel of the layers: each layer from the top, with its eye, its lock, its name,
 * its process and the number of its objects, and the steps that change them: show
 * or hide, lock, rename, the process, the order, a new layer and a deleted one, each
 * one step of the history. As plain functions, so that the tests run them without a
 * page.
 */
import {
  Eye,
  EyeOff,
  GripVertical,
  type IconNode,
  Lock,
  LockOpen,
  Trash2,
} from "lucide";
import {
  type Document,
  type Id,
  type Layer,
  newId,
  PROCESSES,
  type Process,
} from "../shared/document/model.ts";
import type { LayerPatch, Operation } from "../shared/document/operations.ts";
import { type Text, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import type { Edit } from "./tools/shapes.ts";

/** An icon of Lucide as inline SVG, for markup that the page makes after its start. */
export function iconSvg(node: IconNode): string {
  const children = node
    .map(([tag, attributes]) => {
      const pairs = Object.entries(attributes)
        .map(([name, value]) => `${name}="${escapeHtml(String(value))}"`)
        .join(" ");
      return `<${tag} ${pairs}/>`;
    })
    .join("");
  return `<svg class="lucide" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`;
}

function processOption(process: Process, chosen: Process, text: Text): string {
  const label = process === "none" ? "—" : text(`process.${process}`);
  return `<option value="${process}"${process === chosen ? " selected" : ""}>${escapeHtml(label)}</option>`;
}

/** The rows of the panel, the top layer first, as the canvas stacks them. */
export function layerRows(
  document: Document,
  text: Text = textOf("en"),
): string {
  const last = document.layers.length === 1;
  return [...document.layers]
    .reverse()
    .map((layer) => {
      const name = escapeHtml(layer.name);
      const classes = [
        "layer",
        layer.visible ? "" : "hidden",
        layer.locked ? "locked" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return (
        `<li class="${classes}" data-layer="${escapeHtml(layer.id)}" draggable="true">` +
        `<span class="grip" aria-hidden="true">${iconSvg(GripVertical)}</span>` +
        `<button type="button" data-act="visible" aria-pressed="${layer.visible}" aria-label="${escapeHtml(text(layer.visible ? "layers.hide" : "layers.show", { name: layer.name }))}" title="${escapeHtml(text(layer.visible ? "layers.hide" : "layers.show", { name: layer.name }))}">${iconSvg(layer.visible ? Eye : EyeOff)}</button>` +
        `<button type="button" data-act="locked" aria-pressed="${layer.locked}" aria-label="${escapeHtml(text(layer.locked ? "layers.unlock" : "layers.lock", { name: layer.name }))}" title="${escapeHtml(text(layer.locked ? "layers.unlock" : "layers.lock", { name: layer.name }))}">${iconSvg(layer.locked ? Lock : LockOpen)}</button>` +
        `<span class="name" title="${escapeHtml(text("layers.rename"))}">${name}</span>` +
        `<select class="process process-${layer.process}" data-act="process" aria-label="${escapeHtml(text("layers.process", { name: layer.name }))}">` +
        PROCESSES.map((process) =>
          processOption(process, layer.process, text),
        ).join("") +
        "</select>" +
        `<span class="count" aria-label="${escapeHtml(text("layers.objects", { count: layer.objects.length }))}">${layer.objects.length}</span>` +
        `<button type="button" data-act="remove"${last ? " disabled" : ""} aria-label="${escapeHtml(text("layers.delete", { name: layer.name }))}" title="${escapeHtml(text("layers.delete", { name: layer.name }))}">${iconSvg(Trash2)}</button>` +
        "</li>"
      );
    })
    .join("");
}

function layerOrNull(document: Document, id: Id): Layer | null {
  return document.layers.find((layer) => layer.id === id) ?? null;
}

/** The step that changes a layer, or null where it stays as it is, or is gone. */
export function layerPatchEdit(
  document: Document,
  id: Id,
  patch: LayerPatch,
): Edit | null {
  const layer = layerOrNull(document, id);
  if (!layer) {
    return null;
  }
  const changed = Object.entries(patch).filter(
    ([key, value]) => layer[key as keyof Layer] !== value,
  );
  if (changed.length === 0) {
    return null;
  }
  const [key] = changed[0] as [string, unknown];
  const labels: Record<keyof LayerPatch, string> = {
    visible: patch.visible ? `Show ${layer.name}` : `Hide ${layer.name}`,
    locked: patch.locked ? `Lock ${layer.name}` : `Unlock ${layer.name}`,
    name: `Rename ${layer.name}`,
    process: `Set the process of ${layer.name}`,
  };
  return {
    label: labels[key as keyof LayerPatch],
    operations: [{ type: "update-layer", id, patch }],
  };
}

/**
 * The step that moves a layer to a place in the panel, counted from the top as the
 * panel shows it; null where it stays.
 */
export function moveLayerEdit(
  document: Document,
  id: Id,
  fromTop: number,
): Edit | null {
  const layer = layerOrNull(document, id);
  if (!layer) {
    return null;
  }
  const count = document.layers.length;
  const index = Math.min(count - 1, Math.max(0, count - 1 - fromTop));
  if (document.layers[index]?.id === id) {
    return null;
  }
  return {
    label: `Move ${layer.name}`,
    operations: [{ type: "move-layer", id, index }],
  };
}

/** The step that adds an empty layer on top, with a name of its own. */
export function addLayerEdit(document: Document, text: Text): Edit {
  const id = newId(document, "layer");
  let number = document.layers.length + 1;
  const names = new Set(document.layers.map((layer) => layer.name));
  while (names.has(text("layers.new", { number }))) {
    number += 1;
  }
  const name = text("layers.new", { number });
  return {
    label: `Add ${name}`,
    operations: [
      {
        type: "add-layer",
        layer: {
          id,
          name,
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: document.layers.length,
      },
    ],
  };
}

/**
 * The step that deletes a layer with its objects, which undo brings back together;
 * null for the last layer, which a document keeps.
 */
export function removeLayerEdit(document: Document, id: Id): Edit | null {
  const layer = layerOrNull(document, id);
  if (!layer || document.layers.length === 1) {
    return null;
  }
  const operations: Operation[] = [
    ...layer.objects.map((object) => ({
      type: "remove-object" as const,
      id: object,
    })),
    { type: "remove-layer", id },
  ];
  return { label: `Delete ${layer.name}`, operations };
}
