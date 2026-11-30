/**
 * The inspector: the exact values of the selection in mm, which the user changes by
 * typing, each change one step of the history. As plain functions, so that the tests
 * run them without a page.
 */
import type {
  Document,
  DrawObject,
  Id,
  Kind,
  Style,
} from "../shared/document/model.ts";
import type { ObjectPatch } from "../shared/document/operations.ts";
import { escapeHtml } from "./page.ts";
import {
  boundsOf,
  moveEdit,
  type PathBounds,
  stillThere,
} from "./tools/select.ts";
import type { Box, Edit } from "./tools/shapes.ts";

export type FieldKey =
  | "x"
  | "y"
  | "width"
  | "height"
  | "cornerRadius"
  | "fill"
  | "stroke"
  | "strokeWidth";

export interface Field {
  readonly key: FieldKey;
  readonly label: string;
  readonly value: string;
  readonly kind: "mm" | "color";
}

export interface Inspection {
  readonly title: string;
  readonly detail: string;
  readonly fields: readonly Field[];
}

const KIND_LABELS: Record<Kind, string> = {
  rect: "Rectangle",
  ellipse: "Ellipse",
  path: "Path",
  text: "Text",
};

const LABELS: Record<FieldKey, string> = {
  x: "X",
  y: "Y",
  width: "W",
  height: "H",
  cornerRadius: "Corners",
  fill: "Fill",
  stroke: "Stroke",
  strokeWidth: "Stroke width",
};

/** A length as the inspector shows it: at most two decimals, without trailing zeros. */
export function formatMm(value: number): string {
  return String(Math.round(value * 100) / 100 + 0);
}

/** The box around all the objects, or null when none of them has one. */
function union(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null;
  }
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

function boxOf(
  document: Document,
  ids: readonly Id[],
  pathBounds: PathBounds,
): Box | null {
  return union(
    ids.flatMap((id) => {
      const box = boundsOf(document.objects[id] as DrawObject, pathBounds);
      return box ? [box] : [];
    }),
  );
}

function field(key: FieldKey, value: string, kind: Field["kind"]): Field {
  return { key, label: LABELS[key], value, kind };
}

/** What the inspector shows of the selection; null when nothing is selected. */
export function inspect(
  document: Document,
  selection: readonly Id[],
  pathBounds: PathBounds,
): Inspection | null {
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    return null;
  }
  const box = boxOf(document, ids, pathBounds);
  const position = box
    ? [field("x", formatMm(box.x), "mm"), field("y", formatMm(box.y), "mm")]
    : [];
  if (ids.length > 1) {
    return {
      title: `${ids.length} objects`,
      detail: box ? `${formatMm(box.width)} × ${formatMm(box.height)} mm` : "",
      fields: position,
    };
  }
  const object = document.objects[ids[0] as Id] as DrawObject;
  const size =
    object.kind === "rect"
      ? [
          field("width", formatMm(object.width), "mm"),
          field("height", formatMm(object.height), "mm"),
          field("cornerRadius", formatMm(object.cornerRadius), "mm"),
        ]
      : object.kind === "ellipse"
        ? [
            field("width", formatMm(2 * object.radiusX), "mm"),
            field("height", formatMm(2 * object.radiusY), "mm"),
          ]
        : [];
  return {
    title: object.name,
    detail: KIND_LABELS[object.kind],
    fields: [
      ...position,
      ...size,
      field("fill", object.style.fill ?? "", "color"),
      field("stroke", object.style.stroke ?? "", "color"),
      field("strokeWidth", formatMm(object.style.strokeWidth), "mm"),
    ],
  };
}

/** The inspector as HTML: the values of the selection, or a hint without one. */
export function inspectorHtml(inspection: Inspection | null): string {
  if (!inspection) {
    return '<p class="hint">Select an object to see its properties.</p>';
  }
  const fields = inspection.fields
    .map((each) => {
      // The swatch of a colour is a button, which opens the picker of colours.
      const swatch =
        each.kind === "color"
          ? `<button type="button" class="swatch${each.value ? "" : " none"}" data-pick="${each.key}"` +
            `${each.value ? ` data-color="${escapeHtml(each.value)}"` : ""}` +
            ` aria-label="Choose the ${escapeHtml(each.label.toLowerCase())}" aria-haspopup="dialog"></button>`
          : "";
      const unit = each.kind === "mm" ? '<span class="unit">mm</span>' : "";
      const placeholder = each.kind === "color" ? ' placeholder="None"' : "";
      return (
        `<label class="field field-${each.kind}"><span class="label">${escapeHtml(each.label)}</span>` +
        `${swatch}<input name="${each.key}" value="${escapeHtml(each.value)}" spellcheck="false" autocomplete="off"${each.kind === "mm" ? ' inputmode="decimal"' : ""}${placeholder}>${unit}</label>`
      );
    })
    .join("");
  return (
    `<header class="inspect-head"><strong>${escapeHtml(inspection.title)}</strong>` +
    `<span>${escapeHtml(inspection.detail)}</span></header>` +
    `<form class="fields">${fields}</form>`
  );
}

/**
 * The colours of the picker: greys, then the colours of a circle, each clear on the
 * white artboard and apart from each other, so that the processes of a machine, which
 * xTool Studio tells by colour, are told apart at a glance.
 */
export const PALETTE = [
  "#000000",
  "#495057",
  "#adb5bd",
  "#ffffff",
  "#e03131",
  "#f76707",
  "#f59f00",
  "#fab005",
  "#2f9e44",
  "#0ca678",
  "#1098ad",
  "#1c7ed6",
  "#4263eb",
  "#7048e8",
  "#ae3ec9",
  "#d6336c",
] as const;

/**
 * The picker of a colour as HTML: none, the palette, and the picker of the system for
 * any other colour; the current colour is marked.
 */
export function colorPickerHtml(
  field: "fill" | "stroke",
  current: string,
): string {
  const chosen = current.toLowerCase();
  const cell = (color: string | null, label: string) => {
    const value = color ?? "";
    const pressed = value === chosen ? "true" : "false";
    return (
      `<button type="button" class="swatch${color ? "" : " none"}" data-choose="${value}"` +
      `${color ? ` data-color="${color}"` : ""} aria-label="${label}" aria-pressed="${pressed}"></button>`
    );
  };
  return (
    `<div class="color-picker" role="dialog" aria-label="The ${field === "fill" ? "fill" : "stroke"}" data-for="${field}">` +
    `<div class="palette">${cell(null, "None")}${PALETTE.map((color) => cell(color, color)).join("")}</div>` +
    `<label class="more">More colours…<input type="color" value="${/^#[0-9a-f]{6}$/.test(chosen) ? chosen : "#000000"}"></label>` +
    "</div>"
  );
}

/** A number as typed, with a point or a comma, or null for anything else. */
export function parseMm(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(trimmed) ? Number(trimmed) : null;
}

/** A colour as typed, with or without its #, as #rrggbb; null for none, undefined for no colour. */
export function parseColor(text: string): string | null | undefined {
  const trimmed = text.trim().toLowerCase();
  if (trimmed === "" || trimmed === "none") {
    return null;
  }
  const hex = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : undefined;
}

/**
 * The step that sets a field of the selection to what the user typed: an Edit, a
 * message that says what the field takes, or null when the value stays as it is.
 */
export function fieldEdit(
  document: Document,
  selection: readonly Id[],
  key: FieldKey,
  typed: string,
  pathBounds: PathBounds,
): Edit | string | null {
  const ids = stillThere(document, selection);
  if (ids.length === 0) {
    return null;
  }
  if (key === "fill" || key === "stroke") {
    const color = parseColor(typed);
    if (color === undefined) {
      return "A colour is #rrggbb, or empty for none.";
    }
    return styleEdit(document, ids, key, color);
  }
  const value = parseMm(typed);
  if (value === null) {
    return "A length is a number of mm, such as 12.5.";
  }
  if (key === "x" || key === "y") {
    const box = boxOf(document, ids, pathBounds) as Box;
    return key === "x"
      ? moveEdit(document, ids, value - box.x, 0)
      : moveEdit(document, ids, 0, value - box.y);
  }
  if (key === "strokeWidth") {
    return value < 0
      ? "A stroke is 0 mm wide or more."
      : styleEdit(document, ids, key, Math.round(value * 100) / 100);
  }
  return sizeEdit(document, ids[0] as Id, key, value);
}

function styleEdit<K extends keyof Style>(
  document: Document,
  ids: readonly Id[],
  key: K,
  value: Style[K],
): Edit | null {
  const changed = ids.filter(
    (id) => (document.objects[id] as DrawObject).style[key] !== value,
  );
  if (changed.length === 0) {
    return null;
  }
  return {
    label: `Change the ${LABELS[key].toLowerCase()}`,
    operations: changed.map((id) => ({
      type: "update-object",
      id,
      patch: {
        style: { ...(document.objects[id] as DrawObject).style, [key]: value },
      },
    })),
  };
}

/** The size of a rectangle or an ellipse, whose left and top edges stay where they are. */
function sizeEdit(
  document: Document,
  id: Id,
  key: "width" | "height" | "cornerRadius",
  typed: number,
): Edit | string | null {
  const object = document.objects[id] as DrawObject;
  const value = Math.round(typed * 100) / 100;
  if (key === "cornerRadius") {
    if (object.kind !== "rect") {
      return null;
    }
    return value < 0
      ? "Corners are 0 mm round or more."
      : value === object.cornerRadius
        ? null
        : patchEdit(id, "Change the corners", { cornerRadius: value });
  }
  if (value <= 0) {
    return "A size is more than 0 mm.";
  }
  const label = `Change the ${key}`;
  if (object.kind === "rect") {
    return value === object[key]
      ? null
      : patchEdit(id, label, { [key]: value });
  }
  if (object.kind !== "ellipse") {
    return null;
  }
  const radius = value / 2;
  const [a, b, c, d, e, f] = object.transform;
  if (key === "width") {
    return radius === object.radiusX
      ? null
      : patchEdit(id, label, {
          radiusX: radius,
          transform: [a, b, c, d, e - object.radiusX + radius, f],
        });
  }
  return radius === object.radiusY
    ? null
    : patchEdit(id, label, {
        radiusY: radius,
        transform: [a, b, c, d, e, f - object.radiusY + radius],
      });
}

function patchEdit(id: Id, label: string, patch: ObjectPatch): Edit {
  return { label, operations: [{ type: "update-object", id, patch }] };
}
