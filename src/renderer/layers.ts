/**
 * The panel of the layers: each layer from the top, with its eye, its lock, its name,
 * its process and the number of its objects, and the steps that change them: show
 * or hide, lock, rename, the process, the order, a new layer and a deleted one, each
 * one step of the history; above them the material of the drawing, and on each layer
 * the presets of that material for its process. As plain functions, so that the tests
 * run them without a page.
 */
import {
  ChevronDown,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Folder,
  GripVertical,
  type IconNode,
  Image as ImageIcon,
  Lock,
  LockOpen,
  MessageSquarePlus,
  Spline,
  Square,
  Trash2,
  Type,
} from "lucide";
import { c1ToolOf, IRON_ON_LABELS } from "../shared/document/c1-tools.ts";
import { layerCopyEdit } from "../shared/document/copies.ts";
import {
  deleteLayerEdit,
  mergeLayerEdit,
} from "../shared/document/layer-removal.ts";
import { isO1, machineOf } from "../shared/document/machines.ts";
import {
  chosenMaterial,
  MATERIAL_PROCESSES,
  matchingPreset,
  presetsOf,
} from "../shared/document/material-library.ts";
import {
  BEAMS,
  DEFAULT_MODULES,
  LASER_MODULES,
  type Laser,
  type LaserField,
  laserFields,
  laserOnly,
  laserProblem,
  MATERIALS,
  type Material,
  MODULE_NAMES,
  moduleKind,
  moduleOf,
  type ProcessModules,
  unsuitedModule,
} from "../shared/document/materials.ts";
import {
  CUT_MODES,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  newId,
  PROCESSES,
  type Process,
} from "../shared/document/model.ts";
import type { LayerPatch } from "../shared/document/operations.ts";
import { type Text, textOf } from "../shared/i18n.ts";
import { c1RowHtml } from "./c1-row.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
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

function processOption(
  process: Process,
  chosen: Process,
  text: Text,
  printer = false,
): string {
  // The O1 prints what Promptline prints and cuts, and cuts nothing.
  const label =
    process === "none"
      ? "—"
      : printer && process === "print-and-cut"
        ? text("process.print")
        : text(`process.${process}`);
  return `<option value="${process}"${process === chosen ? " selected" : ""}>${escapeHtml(label)}</option>`;
}

/** The choices of the dropdown of presets that keep, rename and delete one. */
export const PRESET_ACTIONS = {
  save: "::save",
  rename: "::rename",
  delete: "::delete",
} as const;

/**
 * The dropdown of the presets of a material for the process of a layer: its standard
 * values and the user's presets, the one whose values the layer has chosen, else Custom
 * values; then keeping the layer's values as a preset, and renaming or deleting the
 * user's preset chosen. Nothing for a process that the material has no presets of, on
 * a layer of no values.
 */
export function presetSelectHtml(
  layer: Layer,
  material: Material,
  text: Text,
  modules: ProcessModules = DEFAULT_MODULES,
): string {
  const module = moduleOf(layer, modules);
  const presets = presetsOf(material, layer.process, module);
  if (presets.length === 0 && !layer.laser) {
    return "";
  }
  const matched = matchingPreset(material, layer, module);
  const option = (value: string, label: string) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const actions = [
    ...(layer.laser ? [option(PRESET_ACTIONS.save, text("presets.save"))] : []),
    ...(matched?.name
      ? [
          option(
            PRESET_ACTIONS.rename,
            text("presets.rename", { name: matched.name }),
          ),
          option(
            PRESET_ACTIONS.delete,
            text("presets.delete", { name: matched.name }),
          ),
        ]
      : []),
  ];
  const label = escapeHtml(text("presets.of", { name: layer.name }));
  return (
    `<select class="preset" data-act="preset" aria-label="${label}" title="${escapeHtml(text("presets.hint"))}">` +
    (matched
      ? ""
      : `<option value="" selected disabled>${escapeHtml(text("presets.custom"))}</option>`) +
    presets
      .map(
        (preset) =>
          `<option value="${escapeHtml(preset.id)}"${preset.id === matched?.id ? " selected" : ""}>${escapeHtml(preset.name ?? text("presets.standard"))}</option>`,
      )
      .join("") +
    (actions.length > 0 ? `<hr>${actions.join("")}` : "") +
    "</select>"
  );
}

/** What the tree of the objects shows besides the document: the selection, and the folded groups. */
export interface TreeState {
  readonly selection: readonly Id[];
  readonly collapsed: ReadonlySet<Id>;
}

const KIND_ICONS: Record<DrawObject["kind"], IconNode> = {
  rect: Square,
  ellipse: Circle,
  path: Spline,
  text: Type,
  image: ImageIcon,
};

/** The icon of the kind of an object, or of a group, as the tree and the chat show it. */
export function kindIcon(kind: DrawObject["kind"] | "group"): string {
  return iconSvg(kind === "group" ? Folder : KIND_ICONS[kind]);
}

/** The button of a row of the tree that points to its object or group in the chat. */
function referButton(act: string, name: string, text: Text): string {
  const label = escapeHtml(text("tree.refer", { name }));
  return `<button type="button" class="refer" data-act="${act}" aria-label="${label}" title="${label}">${iconSvg(MessageSquarePlus)}</button>`;
}

function objectNode(object: DrawObject, state: TreeState, text: Text): string {
  return (
    // An object that only helps to draw shows so, as the canvas draws it in purple.
    `<li class="node${object.helper ? " helper" : ""}" data-object="${escapeHtml(object.id)}" draggable="true" aria-selected="${state.selection.includes(object.id)}"${object.helper ? ` title="${escapeHtml(text("helper.toggle"))}"` : ""}>` +
    `<span class="icon" aria-hidden="true">${iconSvg(KIND_ICONS[object.kind])}</span>` +
    `<span class="name" title="${escapeHtml(text("tree.rename"))}">${escapeHtml(object.name)}</span>` +
    // Into the chat, as an object that the next message points to.
    referButton("refer-object", object.name, text) +
    `<button type="button" class="lock" data-act="lock-object" aria-pressed="${!!object.locked}" aria-label="${escapeHtml(text(object.locked ? "layers.unlock" : "layers.lock", { name: object.name }))}" title="${escapeHtml(text(object.locked ? "layers.unlock" : "layers.lock", { name: object.name }))}">${iconSvg(object.locked ? Lock : LockOpen)}</button></li>`
  );
}

/**
 * The tree of the objects of a layer, the top first: each object with the icon of
 * its kind and its name, and each group once, where its top member is, as a folder
 * with its members of this layer below it unless it is folded; a group whose objects
 * lie on several layers shows on each of them.
 */
export function treeOf(
  document: Document,
  layer: Layer,
  state: TreeState,
  text: Text,
): string {
  const shown = new Set<Id>();
  const items = [...layer.objects].reverse().flatMap((id) => {
    const object = document.objects[id] as DrawObject;
    const group = object.group ? document.groups?.[object.group] : undefined;
    if (!group) {
      return [objectNode(object, state, text)];
    }
    if (shown.has(group.id)) {
      return [];
    }
    shown.add(group.id);
    const members = [...layer.objects]
      .reverse()
      .map((each) => document.objects[each] as DrawObject)
      .filter((each) => each.group === group.id);
    const open = !state.collapsed.has(group.id);
    const selected = members.every((each) => state.selection.includes(each.id));
    const row =
      `<li class="node group" data-group="${escapeHtml(group.id)}" aria-selected="${selected}" aria-expanded="${open}">` +
      `<button type="button" class="caret" data-act="fold" aria-label="${escapeHtml(text(open ? "tree.fold" : "tree.unfold"))}">${iconSvg(open ? ChevronDown : ChevronRight)}</button>` +
      `<span class="icon" aria-hidden="true">${iconSvg(Folder)}</span>` +
      `<span class="name" title="${escapeHtml(text("tree.rename"))}">${escapeHtml(group.name)}</span>` +
      referButton("refer-group", group.name, text) +
      `<span class="count">${members.length}</span></li>`;
    return open
      ? [
          row,
          `<li class="members"><ul>${members.map((each) => objectNode(each, state, text)).join("")}</ul></li>`,
        ]
      : [row];
  });
  return items.length > 0
    ? `<li class="tree-holder"><ul class="tree" data-layer="${escapeHtml(layer.id)}">${items.join("")}</ul></li>`
    : "";
}

/**
 * The rows of the panel, the top layer first, as the canvas stacks them, each with its
 * tree, and with the presets of the material of the drawing where the library has it.
 * Without the trees, for a panel that doesn't show, the rows of the layers alone: a
 * large drawing has thousands of objects, which the panel lists once it shows.
 */
export function layerRows(
  document: Document,
  text: Text = textOf("en"),
  state: TreeState = { selection: [], collapsed: new Set() },
  library: readonly Material[] = MATERIALS,
  trees = true,
  modules: ProcessModules = DEFAULT_MODULES,
): string {
  const last = document.layers.length === 1;
  // The X1 runs each layer on one of its modules, which a select chooses.
  const x1 = document.artboard.machine === "x1";
  const c1 = document.artboard.machine === "c1";
  const printer = isO1(machineOf(document.artboard)?.id);
  const material = chosenMaterial(document, library)?.material ?? null;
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
        `<select class="process process-${layer.process}" data-act="process" aria-label="${escapeHtml(text("layers.process", { name: layer.name }))}" title="${escapeHtml(text("layers.processHint"))}">` +
        PROCESSES.map((process) =>
          processOption(process, layer.process, text, printer),
        ).join("") +
        "</select>" +
        // How the knife of the C1 cuts a layer that cuts: a kiss cut or through the
        // backing too; the kerf of a laser's, which the export makes up for.
        (layer.process === "cut" && c1 && c1ToolOf(layer) === "fine-cut"
          ? `<select class="cut-mode" data-act="cut-mode" aria-label="${escapeHtml(text("layers.cutModeOf", { name: layer.name }))}" title="${escapeHtml(text("layers.cutModeHint"))}">` +
            ([undefined, ...CUT_MODES] as const)
              .map(
                (mode) =>
                  `<option value="${mode ?? ""}"${mode === layer.cutMode ? " selected" : ""}>${escapeHtml(text(`layers.cutMode.${mode ?? "material"}`))}</option>`,
              )
              .join("") +
            "</select>"
          : layer.process === "cut" && !c1
            ? `<label class="kerf" title="${escapeHtml(text("layers.kerfHint"))}"><input class="kerf-input" data-act="kerf" name="kerf" value="${layer.kerf ?? ""}" placeholder="${escapeHtml(text("layers.kerf"))}" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${escapeHtml(text("layers.kerfOf", { name: layer.name }))}"><span class="unit">mm</span></label>`
            : "") +
        `<span class="count" aria-label="${escapeHtml(text("layers.objects", { count: layer.objects.length }))}">${layer.objects.length}</span>` +
        // The presets of the material for the process, which set what the laser does.
        (material &&
        (MATERIAL_PROCESSES as readonly Process[]).includes(layer.process)
          ? presetSelectHtml(layer, material, text, modules)
          : "") +
        // What the laser does on it, which goes to xTool Studio: on the X1 first the
        // module that runs it, then the values that xTool Studio shows for its process on
        // that module, such as the dots of a picture on the diode.
        (layer.process === "none"
          ? ""
          : `<span class="laser" title="${escapeHtml(text("layers.laserHint"))}">` +
            (x1 && moduleKind(layer.process)
              ? `<select class="module" data-act="module" aria-label="${escapeHtml(text("layers.moduleOf", { name: layer.name }))}" title="${escapeHtml(text("layers.moduleHint"))}">` +
                LASER_MODULES.map(
                  (module) =>
                    // A module that xTool Studio recommends nothing for on the material says so.
                    `<option value="${module}"${module === moduleOf(layer, modules) ? " selected" : ""}>${escapeHtml(material && unsuitedModule(material, module) ? text("layers.unsuitedModule", { module: MODULE_NAMES[module] }) : MODULE_NAMES[module])}</option>`,
                ).join("") +
                "</select>"
              : "") +
            // On the C1, its tool and the tool's values in their place.
            (c1
              ? c1RowHtml(layer, text)
              : (x1
                  ? laserFields(
                      layer.process,
                      moduleOf(layer, modules),
                      layer.laser?.beam,
                    )
                  : (["power", "speed", "passes"] as const)
                )
                  .map((key) => laserFieldHtml(layer, key, text))
                  .join("")) +
            "</span>") +
        `<button type="button" data-act="remove"${last ? " disabled" : ""} aria-label="${escapeHtml(text("layers.delete", { name: layer.name }))}" title="${escapeHtml(text("layers.delete", { name: layer.name }))}">${iconSvg(Trash2)}</button>` +
        "</li>" +
        (trees ? treeOf(document, layer, state, text) : "")
      );
    })
    .join("");
}

/** The units of the values of a laser, after their fields. */
const LASER_UNITS: Readonly<Record<Exclude<LaserField, "beam">, string>> = {
  power: "%",
  speed: "mm/s",
  passes: "×",
  lines: "/cm",
  dpi: "DPI",
  dot: "µs",
};

/** The field of a value of the laser of a layer: the beam as a menu, the others typed. */
function laserFieldHtml(layer: Layer, key: LaserField, text: Text): string {
  const label = escapeHtml(text(`layers.${key}Of`, { name: layer.name }));
  if (key === "beam") {
    const beam = layer.laser?.beam ?? "swing";
    return (
      `<select class="beam" data-act="laser-beam" name="laser-beam" aria-label="${label}" title="${escapeHtml(text("layers.beamHint"))}">` +
      BEAMS.map(
        (each) =>
          `<option value="${each}"${each === beam ? " selected" : ""}>${escapeHtml(text(`layers.beam.${each}`))}</option>`,
      ).join("") +
      "</select>"
    );
  }
  const value = layer.laser?.[key];
  return `<label><input data-act="laser-${key}" name="laser-${key}" value="${value === undefined ? "" : escapeHtml(String(value))}" placeholder="–" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${label}"><span class="unit">${LASER_UNITS[key]}</span></label>`;
}

/**
 * The values of a laser as the fields of a layer give them, each by its name: those
 * shown over the layer's own that its module doesn't show, such as the speed of a
 * picture that the diode engraves by its dots. Undefined where every value shown is
 * empty, which takes the laser away; null where one is wrong.
 */
export function typedLaser(
  typed: Readonly<Partial<Record<LaserField, string>>>,
  before: Laser | undefined,
): Laser | null | undefined {
  const numbers = (
    ["power", "speed", "passes", "lines", "dpi", "dot"] as const
  ).filter((key) => typed[key] !== undefined);
  if (numbers.every((key) => typed[key]?.trim() === "")) {
    return undefined;
  }
  const read = (key: (typeof numbers)[number]) => {
    const value = typed[key]?.trim();
    if (value === undefined) {
      return before?.[key];
    }
    return value === "" ? undefined : (parseMm(value) ?? Number.NaN);
  };
  const laser = laserOnly({
    power: read("power") ?? Number.NaN,
    speed: read("speed") ?? 100,
    passes: read("passes") ?? 1,
    lines: read("lines"),
    dpi: read("dpi"),
    dot: read("dot"),
    beam: (typed.beam as Laser["beam"]) ?? before?.beam,
  });
  return laserProblem(laser) === null ? laser : null;
}

function layerOrNull(document: Document, id: Id): Layer | null {
  return document.layers.find((layer) => layer.id === id) ?? null;
}

/** The processes as the name of a step says them, so that it tells what a layer does now. */
const PROCESS_WORDS: Record<Process, string> = {
  cut: "cut",
  score: "score",
  "engrave-vector": "engrave",
  "engrave-raster": "engrave in raster",
  "print-and-cut": "print and cut",
  none: "none",
};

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
    process: `Set the process of ${layer.name} to ${PROCESS_WORDS[patch.process as Process]}`,
    kerf: patch.kerf
      ? `Set the kerf of ${layer.name} to ${patch.kerf} mm`
      : `Take the kerf of ${layer.name} away`,
    laser: patch.laser
      ? `Set the laser of ${layer.name} to ${patch.laser.power} % at ${patch.laser.speed} mm/s`
      : `Take the laser of ${layer.name} away`,
    module: patch.module
      ? `Run ${layer.name} on the module ${patch.module}`
      : `Run ${layer.name} as the settings say`,
    cutMode: patch.cutMode
      ? `Set the cut of ${layer.name} to ${patch.cutMode === "kiss" ? "a kiss cut" : "through the backing"}`
      : `Cut ${layer.name} as the material says`,
    c1: patch.c1
      ? `Run ${layer.name} with the ${patch.c1.tool} of the C1`
      : `Run ${layer.name} with the first tool of the C1`,
    ironOn: patch.ironOn
      ? `Make ${layer.name} of ${IRON_ON_LABELS[patch.ironOn]}`
      : `Make ${layer.name} of no material ironed on`,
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
  return deleteLayerEdit(document, id);
}

/** The objects of a layer that a click could select: all but the locked ones, of a layer that shows and isn't locked. */
export function layerObjects(document: Document, id: Id): Id[] {
  const layer = layerOrNull(document, id);
  return layer?.visible && !layer.locked
    ? layer.objects.filter((each) => !document.objects[each]?.locked)
    : [];
}

/** The step that copies a layer with its objects right above it, open; null for one that is gone. */
export function duplicateLayerEdit(
  document: Document,
  id: Id,
  text: Text,
): { edit: Edit; layer: Id } | null {
  return layerCopyEdit(document, id, (name) => text("layers.copyOf", { name }));
}

/**
 * The step that moves the objects of a layer onto the top of the layer below it and
 * deletes the layer; an object without a process of its own keeps that of its layer.
 * Null for the bottom layer, or one that is gone.
 */
export function mergeDownEdit(document: Document, id: Id): Edit | null {
  const layer = layerOrNull(document, id);
  const below = layer
    ? document.layers[document.layers.indexOf(layer) - 1]
    : null;
  return below ? mergeLayerEdit(document, id, below.id) : null;
}
