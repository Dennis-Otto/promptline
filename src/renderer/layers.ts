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
import type { MarkStates } from "../shared/device-tests.ts";
import { c1ToolOf, IRON_ON_LABELS } from "../shared/document/c1-tools.ts";
import { layerCopyEdit } from "../shared/document/copies.ts";
import {
  deleteLayerEdit,
  mergeLayerEdit,
} from "../shared/document/layer-removal.ts";
import { isO1, machineOf, takesModules } from "../shared/document/machines.ts";
import {
  chosenMaterial,
  MATERIAL_PROCESSES,
  matchingPreset,
  presetsOf,
} from "../shared/document/material-library.ts";
import {
  BEAMS,
  DEFAULT_MODULE,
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
  type Group,
  type Id,
  type Layer,
  newId,
  PROCESSES,
  type Process,
} from "../shared/document/model.ts";
import type { LayerPatch } from "../shared/document/operations.ts";
import { modulesOn, onRollers } from "../shared/document/x1-rotary.ts";
import { numberText, type Text, textOf } from "../shared/i18n.ts";
import { c1RowHtml } from "./c1-row.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";
import { shownName } from "./object-name.ts";
import type { Edit } from "./tools/shapes.ts";

/** The markup of each icon, made once: a tree of thousands of objects asks for it per row. */
const icons = new WeakMap<IconNode, string>();

/** An icon of Lucide as inline SVG, for markup that the page makes after its start. */
export function iconSvg(node: IconNode): string {
  let svg = icons.get(node);
  if (svg === undefined) {
    svg = iconMarkup(node);
    icons.set(node, svg);
  }
  return svg;
}

function iconMarkup(node: IconNode): string {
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

/** The choices of what is done with a layer, the one that it has chosen. */
export function processOptions(
  chosen: Process,
  text: Text,
  printer: boolean,
): string {
  return PROCESSES.map((process) =>
    processOption(process, chosen, text, printer),
  ).join("");
}

function processOption(
  process: Process,
  chosen: Process,
  text: Text,
  printer: boolean,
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
  /** What the user's tests of their devices said of the tools that are marked; none tested without it. */
  readonly marks?: MarkStates;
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

function objectNode(
  object: DrawObject,
  selected: ReadonlySet<Id>,
  text: Text,
  /** What the layer of the object does. */
  process: Process,
): string {
  const name = shownName(object, text);
  // One that the machine treats otherwise than its layer says so: it lies under Engrave
  // and is cut all the same.
  const own =
    object.process && object.process !== process && object.process !== "none"
      ? `<span class="own-process process-${object.process}" title="${escapeHtml(text("layers.ownProcess"))}">${escapeHtml(text(`process.${object.process}`))}</span>`
      : "";
  return (
    // An object that only helps to draw shows so, as the canvas draws it in purple.
    `<li class="node${object.helper ? " helper" : ""}" data-object="${escapeHtml(object.id)}" draggable="true" aria-selected="${selected.has(object.id)}"${object.helper ? ` title="${escapeHtml(text("helper.toggle"))}"` : ""}>` +
    `<span class="icon" aria-hidden="true">${iconSvg(KIND_ICONS[object.kind])}</span>` +
    `<span class="name" title="${escapeHtml(text("tree.rename"))}">${escapeHtml(name)}</span>` +
    own +
    // Into the chat, as an object that the next message points to.
    referButton("refer-object", name, text) +
    `<button type="button" class="lock" data-act="lock-object" aria-pressed="${!!object.locked}" aria-label="${escapeHtml(text(object.locked ? "layers.unlock" : "layers.lock", { name }))}" title="${escapeHtml(text(object.locked ? "layers.unlock" : "layers.lock", { name }))}">${iconSvg(object.locked ? Lock : LockOpen)}</button></li>`
  );
}

/** An item of the tree of a layer: an object, or a group with its members of the layer. */
export type TreeItem =
  | { readonly object: DrawObject }
  | {
      readonly group: Group;
      readonly members: readonly DrawObject[];
      /**
       * Where the members that it lists while it is open begin and end, for a piece of a
       * large group (treePieces); the first piece alone has the row of the group.
       */
      readonly from?: number;
      readonly to?: number;
    };

/** The items of the tree of each layer of a document, kept by the document, which never changes. */
const itemsKept = new WeakMap<Document, Map<Id, readonly TreeItem[]>>();

/**
 * The items of the tree of a layer, the top first: each object, and each group once,
 * where its top member is, with its members of this layer, the top first; a group whose
 * objects lie on several layers is an item of each. In one pass over the layer.
 */
export function treeItems(
  document: Document,
  layer: Layer,
): readonly TreeItem[] {
  let kept = itemsKept.get(document);
  if (!kept) {
    kept = new Map();
    itemsKept.set(document, kept);
  }
  let items = kept.get(layer.id);
  if (!items) {
    const found: TreeItem[] = [];
    const groups = new Map<Id, DrawObject[]>();
    for (let at = layer.objects.length - 1; at >= 0; at -= 1) {
      const object = document.objects[layer.objects[at] as Id] as DrawObject;
      const group = object.group ? document.groups?.[object.group] : undefined;
      if (!group) {
        found.push({ object });
        continue;
      }
      const members = groups.get(group.id);
      if (members) {
        members.push(object);
      } else {
        const first = [object];
        groups.set(group.id, first);
        found.push({ group, members: first });
      }
    }
    items = found;
    kept.set(layer.id, items);
  }
  return items;
}

/** How many rows an item shows: a group its own, and those of its members while it is open. */
export function itemRows(item: TreeItem, collapsed: ReadonlySet<Id>): number {
  if (!("group" in item) || collapsed.has(item.group.id)) {
    return 1;
  }
  const { from = 0, to = item.members.length } = item;
  return (from === 0 ? 1 : 0) + to - from;
}

/** The rows of an item: an object with the icon of its kind and its name, a group as a folder with its members below it unless it is folded. */
function itemHtml(
  item: TreeItem,
  selected: ReadonlySet<Id>,
  collapsed: ReadonlySet<Id>,
  text: Text,
  process: Process,
): string {
  if ("object" in item) {
    return objectNode(item.object, selected, text, process);
  }
  const { group, members, from = 0, to = members.length } = item;
  const open = !collapsed.has(group.id);
  const listed = open
    ? `<li class="members"><ul>${members
        .slice(from, to)
        .map((each) => objectNode(each, selected, text, process))
        .join("")}</ul></li>`
    : "";
  if (from > 0) {
    return listed;
  }
  const all = members.every((each) => selected.has(each.id));
  return (
    `<li class="node group" data-group="${escapeHtml(group.id)}" aria-selected="${all}" aria-expanded="${open}">` +
    `<button type="button" class="caret" data-act="fold" aria-label="${escapeHtml(text(open ? "tree.fold" : "tree.unfold"))}">${iconSvg(open ? ChevronDown : ChevronRight)}</button>` +
    `<span class="icon" aria-hidden="true">${iconSvg(Folder)}</span>` +
    `<span class="name" title="${escapeHtml(text("tree.rename"))}">${escapeHtml(group.name)}</span>` +
    referButton("refer-group", group.name, text) +
    `<span class="count">${members.length}</span></li>${listed}`
  );
}

/**
 * How many rows make a part of a tree at least: a large tree shows the parts that
 * scroll into view, and each other part as a placeholder as high as its rows, so that
 * the page holds a few hundred rows, not tens of thousands. A part holds whole pieces
 * of the tree (treePieces), so an open group ends the part that it begins in, unless it
 * has more members than a part: then it goes on in parts of its own.
 */
export const TREE_PART = 60;

/**
 * The groups of which every object is selected, found in one pass over the objects, as
 * the tree marks its groups anew at each change of the selection, such as each frame of
 * a selection rectangle.
 */
export function wholeGroups(
  document: Document,
  selected: ReadonlySet<Id>,
): ReadonlySet<Id> {
  const whole = new Set<Id>();
  const parted = new Set<Id>();
  for (const { id, group } of Object.values(document.objects)) {
    if (group) {
      (selected.has(id) ? whole : parted).add(group);
    }
  }
  return new Set([...whole].filter((group) => !parted.has(group)));
}

/** Which parts of the tree of a layer show in full; the others wait as placeholders. */
export type TreeParts = (layer: Id, part: number) => boolean;

/**
 * The items of a tree as its parts hold them: each as it is, but an open group of more
 * members than a part in pieces of as many, the first with the row of the group.
 */
function treePieces(
  items: readonly TreeItem[],
  collapsed: ReadonlySet<Id>,
): readonly TreeItem[] {
  return items.flatMap((item): readonly TreeItem[] => {
    if (
      !("group" in item) ||
      item.members.length <= TREE_PART ||
      collapsed.has(item.group.id)
    ) {
      return [item];
    }
    const { group, members } = item;
    return Array.from(
      { length: Math.ceil(members.length / TREE_PART) },
      (_, at) => ({
        group,
        members,
        from: at * TREE_PART,
        to: Math.min(members.length, (at + 1) * TREE_PART),
      }),
    );
  });
}

/**
 * The parts of a tree: its pieces, the index of the first piece of each part, and how
 * many rows each part shows.
 */
export function treePartsOf(
  items: readonly TreeItem[],
  collapsed: ReadonlySet<Id>,
): { pieces: readonly TreeItem[]; starts: number[]; rows: number[] } {
  const pieces = treePieces(items, collapsed);
  const starts: number[] = [];
  const rows: number[] = [];
  let filled = TREE_PART;
  pieces.forEach((item, at) => {
    if (filled >= TREE_PART) {
      starts.push(at);
      rows.push(0);
      filled = 0;
    }
    const shows = itemRows(item, collapsed);
    filled += shows;
    rows[rows.length - 1] = filled;
  });
  return { pieces, starts, rows };
}

/**
 * The rows of a part of the tree of a layer, the first of them marked with the number
 * of the part, so that the panel finds where each part begins.
 */
export function treePartHtml(
  document: Document,
  layer: Layer,
  part: number,
  state: TreeState,
  text: Text,
): string {
  const items = treeItems(document, layer);
  const { pieces, starts } = treePartsOf(items, state.collapsed);
  return partHtml(
    pieces,
    starts,
    part,
    new Set(state.selection),
    state,
    text,
    layer.process,
  );
}

function partHtml(
  pieces: readonly TreeItem[],
  starts: readonly number[],
  part: number,
  selected: ReadonlySet<Id>,
  state: TreeState,
  text: Text,
  process: Process,
): string {
  const html = pieces
    .slice(starts[part], starts[part + 1])
    .map((item) => itemHtml(item, selected, state.collapsed, text, process))
    .join("");
  return html.replace(/^<li /, `<li data-part="${part}" `);
}

/**
 * The tree of the objects of a layer, the top first: each object with the icon of
 * its kind and its name, and each group once, where its top member is, as a folder
 * with its members of this layer below it unless it is folded; a group whose objects
 * lie on several layers shows on each of them. A tree of more than one part shows
 * the parts that `parts` names, each other part as a placeholder with its rows.
 */
export function treeOf(
  document: Document,
  layer: Layer,
  state: TreeState,
  text: Text,
  parts?: TreeParts,
): string {
  const items = treeItems(document, layer);
  if (items.length === 0) {
    return "";
  }
  const selected = new Set(state.selection);
  const { pieces, starts, rows } = parts
    ? treePartsOf(items, state.collapsed)
    : { pieces: items, starts: [0], rows: [] };
  const html =
    parts && starts.length > 1
      ? starts
          .map((_, part) =>
            parts(layer.id, part)
              ? partHtml(
                  pieces,
                  starts,
                  part,
                  selected,
                  state,
                  text,
                  layer.process,
                )
              : `<li class="tree-rest" data-part="${part}" data-rows="${rows[part]}" aria-hidden="true"></li>`,
          )
          .join("")
      : items
          .map((item) =>
            itemHtml(item, selected, state.collapsed, text, layer.process),
          )
          .join("");
  return `<li class="tree-holder"><ul class="tree" data-layer="${escapeHtml(layer.id)}">${html}</ul></li>`;
}

/**
 * The rows of the panel, the top layer first, as the canvas stacks them, each with its
 * tree, and with the presets of the material of the drawing where the library has it.
 * Without the trees, for a panel that doesn't show, the rows of the layers alone: a
 * large drawing has thousands of objects, which the panel lists once it shows; with
 * the parts of each tree that show, the others as placeholders.
 */
export function layerRows(
  document: Document,
  text: Text = textOf("en"),
  state: TreeState = { selection: [], collapsed: new Set() },
  library: readonly Material[] = MATERIALS,
  trees: boolean | TreeParts = true,
  modules: ProcessModules = DEFAULT_MODULES,
): string {
  const last = document.layers.length === 1;
  // The X1 runs each layer on one of its modules, which a select chooses: on the rollers
  // of its rotary attachment, on another than the CO2.
  // An older project knows its machine by the size of its artboard alone.
  const machine = machineOf(document.artboard)?.id;
  const x1 = takesModules(machine);
  const rollers = onRollers(document.artboard);
  const running = modulesOn(document.artboard, modules);
  const c1 = machine === "c1";
  const printer = isO1(machine);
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
        processOptions(layer.process, text, printer) +
        "</select>" +
        `<span class="count" aria-label="${escapeHtml(text("layers.objects", { count: layer.objects.length }))}">${layer.objects.length}</span>` +
        // The presets of the material for the process, which set what the laser does.
        (material &&
        (MATERIAL_PROCESSES as readonly Process[]).includes(layer.process)
          ? presetSelectHtml(layer, material, text, running)
          : "") +
        // What the laser does on it, which goes to xTool Studio: on the X1 first the
        // module that runs it, then the values that xTool Studio shows for its process on
        // that module, such as the dots of a picture on the diode.
        (layer.process === "none"
          ? ""
          : `<span class="laser" title="${escapeHtml(text("layers.laserHint"))}">` +
            (x1 && moduleKind(layer.process)
              ? `<select class="module" data-act="module" aria-label="${escapeHtml(text("layers.moduleOf", { name: layer.name }))}" title="${escapeHtml(text("layers.moduleHint"))}">` +
                LASER_MODULES.map((module) =>
                  // A module that xTool Studio recommends nothing for on the material says so.
                  // Nor does the CO2 work on the rollers.
                  rollers && module === DEFAULT_MODULE
                    ? `<option value="${module}" disabled${module === moduleOf(layer, running) ? " selected" : ""}>${escapeHtml(text("layers.offRollers", { module: MODULE_NAMES[module] }))}</option>`
                    : `<option value="${module}"${module === moduleOf(layer, running) ? " selected" : ""}>${escapeHtml(material && unsuitedModule(material, module) ? text("layers.unsuitedModule", { module: MODULE_NAMES[module] }) : MODULE_NAMES[module])}</option>`,
                ).join("") +
                "</select>"
              : "") +
            // On the C1, its tool and the tool's values in their place.
            (c1
              ? c1RowHtml(layer, text, state.marks)
              : (x1
                  ? laserFields(
                      layer.process,
                      moduleOf(layer, running),
                      layer.laser?.beam,
                    )
                  : (["power", "speed", "passes"] as const)
                )
                  .map((key) => laserFieldHtml(layer, key, text))
                  .join("")) +
            // How the knife of the C1 cuts a layer that cuts: a kiss cut or through the
            // backing too; the kerf of a laser's, which the export makes up for.
            (layer.process === "cut" && c1 && c1ToolOf(layer) === "fine-cut"
              ? `<select class="cut-mode c1-choice" data-act="cut-mode" aria-label="${escapeHtml(text("layers.cutModeOf", { name: layer.name }))}" title="${escapeHtml(text("layers.cutModeHint"))}">` +
                ([undefined, ...CUT_MODES] as const)
                  .map(
                    (mode) =>
                      `<option value="${mode ?? ""}"${mode === layer.cutMode ? " selected" : ""}>${escapeHtml(text(`layers.cutMode.${mode ?? "material"}`))}</option>`,
                  )
                  .join("") +
                "</select>"
              : layer.process === "cut" && !c1
                ? `<label class="kerf" title="${escapeHtml(text("layers.kerfHint"))}"><span class="value-name">${escapeHtml(text("layers.kerf"))}</span><input class="kerf-input" data-act="kerf" name="kerf" value="${layer.kerf === undefined ? "" : numberText(text, layer.kerf)}" placeholder="–" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${escapeHtml(text("layers.kerfOf", { name: layer.name }))}"><span class="unit">mm</span></label>`
                : "") +
            "</span>") +
        `<button type="button" data-act="remove"${last ? " disabled" : ""} aria-label="${escapeHtml(text("layers.delete", { name: layer.name }))}" title="${escapeHtml(text("layers.delete", { name: layer.name }))}">${iconSvg(Trash2)}</button>` +
        "</li>" +
        (trees
          ? treeOf(
              document,
              layer,
              state,
              text,
              typeof trees === "function" ? trees : undefined,
            )
          : "")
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
  return `<label><span class="value-name">${escapeHtml(text(`layers.${key}`))}</span><input data-act="laser-${key}" name="laser-${key}" value="${value === undefined ? "" : numberText(text, value)}" placeholder="–" spellcheck="false" autocomplete="off" inputmode="decimal" aria-label="${label}"><span class="unit">${LASER_UNITS[key]}</span></label>`;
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
export const PROCESS_WORDS: Record<Process, string> = {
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

/** The step that moves a layer past the one above it, or past the one below; null where none lies there. */
export function stepLayerEdit(
  document: Document,
  id: Id,
  way: "up" | "down",
): Edit | null {
  const at = document.layers.findIndex((layer) => layer.id === id);
  const fromTop = document.layers.length - 1 - at;
  return moveLayerEdit(document, id, way === "up" ? fromTop - 1 : fromTop + 1);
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
