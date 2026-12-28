/**
 * Every command that the user can run, in one list: those of the menus, the "+", the
 * buttons of the inspector, the menu File, the sheets, the tools and the panels. Each
 * has its name, the task that it belongs to, other words that find it, and its
 * shortcut. The context menu and the "+" take their names and shortcuts from here, the
 * inspector its headings under "More …", and the search of commands finds them all, so
 * that a new command shows everywhere at once. Plain functions, so that the tests run
 * them without a page.
 */

import { RASTER_MODES } from "../shared/document/dither.ts";
import { PROCESSES } from "../shared/document/model.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import type { MenuCommand, MenuItem } from "./menu.ts";

/** The tasks that the commands belong to, in the order that the search and "More …" show them. */
export const TASKS = [
  "add",
  "make",
  "arrange",
  "shape",
  "picture",
  "laser",
  "edit",
  "view",
  "file",
] as const;
export type Task = (typeof TASKS)[number];

/** The groups of the "+", in their order. */
export const ADD_GROUPS = [
  "shapes",
  "codes",
  "build",
  "paper",
  "test",
  "insert",
] as const;
export type AddGroup = (typeof ADD_GROUPS)[number];

/** The panels of the sidebar, which a command shows. */
export const PANEL_IDS = [
  "chat",
  "layers",
  "inspector",
  "history",
  "features",
] as const;
export type PanelId = (typeof PANEL_IDS)[number];

/** The commands of the menu File that the page sends to the main process. */
export const FILE_COMMANDS = [
  "new",
  "open",
  "save",
  "save-as",
  "import",
  "export",
  "open-in-xtool",
  "save-xtool",
  "sample",
  "new-tab",
] as const;
export type FileCommand = (typeof FILE_COMMANDS)[number];

/** The tools of the canvas, which a command chooses. */
export const TOOL_IDS = [
  "select",
  "pen",
  "rectangle",
  "ellipse",
  "text",
  "measure",
  "hand",
] as const;
export type ToolId = (typeof TOOL_IDS)[number];

/**
 * What a command runs: a command of the menus by its name; a button of the inspector
 * as act:…; a command of the menu File as file:…; a panel as panel:…; a tool as
 * tool:…; and the settings.
 */
export type CommandId =
  | MenuCommand
  | `act:${string}`
  | `file:${FileCommand}`
  | `panel:${PanelId}`
  | `tool:${ToolId}`
  | "settings";

export interface Command {
  readonly id: CommandId;
  /** Its name, or the name that takes `of` as {name}. */
  readonly label: MessageKey;
  readonly of?: MessageKey;
  readonly task: Task;
  /** Other words that find it, in each language: synonyms, as the user might say it. */
  readonly words?: MessageKey;
  /** Its shortcut, as Electron writes it. */
  readonly accelerator?: string;
  /** The buttons of the inspector that do the same, by what they do. */
  readonly acts?: readonly string[];
  /** The group of the "+" that adds it. */
  readonly add?: AddGroup;
  /**
   * Whether it can run whatever is selected; else only where the context menu or the
   * inspector offers it now.
   */
  readonly always?: boolean;
}

const menu = (
  id: MenuCommand,
  label: MessageKey,
  task: Task,
  more: Partial<Omit<Command, "id" | "label" | "task">> = {},
): Command => ({ id, label, task, ...more });

const act = (
  name: string,
  label: MessageKey,
  task: Task,
  more: Partial<Omit<Command, "id" | "label" | "task">> = {},
): Command => ({ id: `act:${name}`, label, task, ...more });

/** Every command, in the order that each list keeps: the "+" in its groups first. */
export const COMMANDS: readonly Command[] = [
  // The "+": what it adds, in its groups.
  menu("polygon", "menu.polygon", "add", {
    add: "shapes",
    always: true,
    words: "words.polygon",
  }),
  menu("star", "menu.star", "add", { add: "shapes", always: true }),
  menu("tag", "menu.tag", "add", {
    add: "shapes",
    always: true,
    words: "words.tag",
  }),
  menu("coaster", "menu.coaster", "add", {
    add: "shapes",
    always: true,
    words: "words.coaster",
  }),
  menu("qr-code", "menu.qrCode", "add", {
    add: "codes",
    always: true,
    words: "words.qr-code",
  }),
  menu("barcode", "menu.barcode", "add", {
    add: "codes",
    always: true,
    words: "words.barcode",
  }),
  menu("cake-topper", "menu.cakeTopper", "add", {
    add: "codes",
    always: true,
    words: "words.cake-topper",
  }),
  menu("finger-box", "menu.fingerBox", "add", {
    add: "build",
    always: true,
    words: "words.finger-box",
  }),
  menu("mechanism", "menu.mechanism", "add", {
    add: "build",
    always: true,
    words: "words.mechanism",
  }),
  menu("hinge", "menu.hinge", "add", {
    add: "build",
    always: true,
    words: "words.hinge",
  }),
  menu("puzzle", "menu.puzzle", "add", {
    add: "build",
    always: true,
    words: "words.puzzle",
  }),
  menu("gear", "menu.gear", "add", {
    add: "build",
    always: true,
    words: "words.gear",
  }),
  menu("dovetail", "menu.dovetail", "add", {
    add: "build",
    always: true,
    words: "words.dovetail",
  }),
  menu("tslot", "menu.tslot", "add", {
    add: "build",
    always: true,
    words: "words.tslot",
  }),
  menu("slot", "menu.slot", "add", {
    add: "build",
    always: true,
    words: "words.slot",
  }),
  menu("flat-parts", "menu.flatParts", "add", {
    add: "build",
    always: true,
    words: "words.flat-parts",
  }),
  menu("card", "menu.card", "add", {
    add: "paper",
    always: true,
    words: "words.card",
  }),
  menu("envelope", "menu.envelope", "add", { add: "paper", always: true }),
  menu("folding-box", "menu.foldingBox", "add", {
    add: "paper",
    always: true,
    words: "words.folding-box",
  }),
  menu("papercraft", "menu.papercraft", "add", {
    add: "paper",
    always: true,
    words: "words.papercraft",
  }),
  menu("test-grid", "menu.testGrid", "add", {
    add: "test",
    always: true,
    words: "words.test-grid",
  }),
  menu("kerf-test", "menu.kerfTest", "add", {
    add: "test",
    always: true,
    words: "words.kerf-test",
  }),
  menu("registration", "menu.registration", "add", {
    add: "test",
    always: true,
    words: "words.registration",
  }),
  // The marks that the O1 prints beside a design, for the X1 or the C1 that cuts it after.
  menu("align-marks", "menu.alignMarks", "add", {
    add: "test",
    always: true,
    words: "words.alignMarks",
  }),
  menu("remove-align-marks", "menu.removeAlignMarks", "laser", {
    always: true,
    words: "words.alignMarks",
  }),
  menu("icon", "menu.icon", "add", {
    add: "insert",
    always: true,
    words: "words.icon",
  }),
  menu("template", "menu.template", "add", {
    add: "insert",
    always: true,
    words: "words.template",
  }),
  // Next to the pictures, for the cup that they go round.
  menu("wrap-picture", "menu.wrapPicture", "add", {
    add: "insert",
    acts: ["wrap-picture"],
    always: true,
    words: "words.wrap-picture",
  }),
  menu("import", "menu.importPicture", "add", {
    add: "insert",
    always: true,
    words: "words.import",
  }),
  // To make from the selection.
  menu("series", "menu.series", "make", {
    acts: ["series"],
    words: "words.series",
  }),
  menu("stamp", "menu.stamp", "make", {
    acts: ["menu:stamp"],
    words: "words.stamp",
  }),
  menu("split", "menu.split", "make", { words: "words.split" }),
  menu("inlay", "menu.inlay", "make", {
    acts: ["inlay"],
    words: "words.inlay",
  }),
  act("sticker", "command.sticker", "make", { words: "words.sticker" }),
  act("weeding", "inspector.weeding", "make", { words: "words.weeding" }),
  act("vinyl", "inspector.vinyl", "make", { words: "words.vinyl" }),
  act("iron-template", "inspector.ironTemplate", "make", {
    words: "words.ironTemplate",
  }),
  act("sticker-sheet", "inspector.stickerSheet", "make", {
    words: "words.sticker",
  }),
  menu("peel-tabs", "menu.peelTabs", "make", { acts: ["peel-tabs"] }),
  act("letters:stencil", "command.lettersStencil", "make", {
    words: "words.letters-stencil",
  }),
  act("letters:weld", "command.lettersWeld", "make", {
    words: "words.letters-weld",
  }),
  act("dimension", "dimension.add", "make", { words: "words.dimension" }),
  act("code", "code.edit", "make", { words: "words.qr-code" }),
  menu("save-cell-preset", "menu.savePreset", "make", {
    acts: ["test:preset"],
  }),
  // To lay out the selection.
  act("fits:place", "command.fitsPlace", "arrange", {
    words: "words.fits",
  }),
  act("nest", "inspector.nest", "arrange", { words: "words.nest" }),
  act("nest:sheet", "command.nestSheet", "arrange", {
    words: "words.nestSheet",
  }),
  act("repeat:grid", "command.repeatGrid", "arrange", {
    words: "words.repeat-grid",
  }),
  act("repeat:circle", "command.repeatCircle", "arrange", {
    words: "words.repeat-circle",
  }),
  act("follow:pick", "follow.pick", "arrange", { words: "words.follow" }),
  act("follow:spread", "follow.spread", "arrange"),
  act("centre:pick", "centre.pick", "arrange", { words: "words.centre" }),
  act("fit-text", "inspector.fitText", "arrange"),
  ...(
    [
      "left",
      "center",
      "right",
      "top",
      "middle",
      "bottom",
      "horizontal",
      "vertical",
    ] as const
  ).map((how) =>
    act(`align:${how}`, `align.${how}`, "arrange", { words: "words.align" }),
  ),
  act("space:horizontal", "inspector.space.horizontal", "arrange", {
    words: "words.space",
  }),
  act("space:vertical", "inspector.space.vertical", "arrange", {
    words: "words.space",
  }),
  menu("group", "menu.group", "arrange", {
    accelerator: "CmdOrCtrl+G",
    acts: ["menu:group"],
  }),
  menu("ungroup", "menu.ungroup", "arrange", {
    accelerator: "Shift+CmdOrCtrl+G",
    acts: ["menu:ungroup"],
  }),
  menu("front", "menu.front", "arrange", {
    accelerator: "Shift+CmdOrCtrl+]",
    words: "words.order",
  }),
  menu("forward", "menu.forward", "arrange", {
    accelerator: "CmdOrCtrl+]",
    words: "words.order",
  }),
  menu("backward", "menu.backward", "arrange", {
    accelerator: "CmdOrCtrl+[",
    words: "words.order",
  }),
  menu("back", "menu.back", "arrange", {
    accelerator: "Shift+CmdOrCtrl+[",
    words: "words.order",
  }),
  menu("flip-horizontal", "menu.flipHorizontal", "arrange", {
    words: "words.flip",
  }),
  menu("flip-vertical", "menu.flipVertical", "arrange", {
    words: "words.flip",
  }),
  // To change the outline of the selection.
  act("contour:out", "command.contourOut", "shape", {
    words: "words.contour",
  }),
  act("contour:in", "command.contourIn", "shape", { words: "words.contour" }),
  act("round", "inspector.round", "shape", { words: "words.round" }),
  act("along:pick", "command.along", "shape", { words: "words.along" }),
  act("arcFrom:pick", "command.arcFrom", "shape", { words: "words.along" }),
  act("outline-stroke", "inspector.outlineStroke", "shape", {
    words: "words.outline-stroke",
  }),
  menu("stretch", "menu.stretch", "shape", { words: "words.stretch" }),
  menu("keep-slots", "menu.keepSlots", "shape", {
    words: "words.keep-slots",
  }),
  menu("living-hinge", "menu.livingHinge", "shape", {
    words: "words.living-hinge",
  }),
  act("mechanism:edit", "inspector.mechanismEdit", "make", {
    words: "words.mechanism",
  }),
  menu("union", "menu.union", "shape", {
    acts: ["boolean:union"],
    words: "words.boolean",
  }),
  menu("subtract", "menu.subtract", "shape", {
    acts: ["boolean:subtract"],
    words: "words.boolean",
  }),
  menu("intersect", "menu.intersect", "shape", {
    acts: ["boolean:intersect"],
    words: "words.boolean",
  }),
  menu("exclude", "menu.exclude", "shape", {
    acts: ["boolean:exclude"],
    words: "words.boolean",
  }),
  menu("edit-points", "menu.editPoints", "shape", {
    words: "words.edit-points",
  }),
  menu("break-apart", "menu.breakApart", "shape"),
  menu("fill-holes", "menu.fillHoles", "shape"),
  menu("fill-hole-here", "menu.fillHoleHere", "shape"),
  menu("remove-subpath-here", "menu.removeSubpathHere", "shape"),
  menu("join", "menu.join", "shape", {
    accelerator: "CmdOrCtrl+J",
    words: "words.join",
  }),
  menu("normalize-paths", "menu.normalizePaths", "shape"),
  menu("smooth-paths", "menu.smoothPaths", "shape"),
  menu("exact-paths", "menu.exactPaths", "shape", { words: "words.exact" }),
  menu("name-in-design", "menu.nameInDesign", "shape", {
    acts: ["lettering"],
    words: "words.nameInDesign",
  }),
  menu("names-list", "menu.namesList", "make", {
    acts: ["names"],
    words: "words.namesList",
  }),
  ...(["left", "center", "right"] as const).map((side) =>
    act(`textAlign:${side}`, "command.textAlign", "shape", {
      of: `textAlign.${side}`,
    }),
  ),
  // To engrave or trace a picture.
  act("raster:optimize", "raster.optimize", "picture", {
    words: "words.engrave",
  }),
  menu("compare-engraving", "menu.compareEngraving", "picture", {
    acts: ["raster:compare"],
    words: "words.engrave",
  }),
  ...(["none", ...RASTER_MODES] as const).map((mode) =>
    act(`raster:${mode}`, "command.engraveAs", "picture", {
      of: `raster.${mode}`,
      words: "words.engrave",
    }),
  ),
  act("raster:invert", "raster.invert", "picture"),
  act("raster:levels", "raster.levels", "picture"),
  act("raster:reset", "command.rasterReset", "picture"),
  act("vectorize", "inspector.vectorize", "picture", {
    words: "words.vectorize",
  }),
  act("trace", "inspector.trace", "picture", { words: "words.vectorize" }),
  act("trace:colors", "inspector.traceColors", "picture", {
    words: "words.vectorize",
  }),
  act("layered", "inspector.layered", "picture", { words: "words.layered" }),
  menu("remove-background", "menu.removeBackground", "picture", {
    acts: ["background"],
    words: "words.background",
  }),
  // Only the menu of a right click offers it, whose point says which object.
  menu("cut-out-object", "menu.cutOutObject", "picture", {
    words: "words.background",
  }),
  menu("read-text", "menu.readText", "picture", {
    words: "words.readText",
  }),
  menu("depth-map", "menu.depthMap", "picture", {
    acts: ["depth"],
    words: "words.depth",
  }),
  menu("depth-map-picture-model", "depth.remakePictureModel", "picture", {
    acts: ["depth:picture-model"],
    words: "words.depth",
  }),
  menu("depth-map-local", "depth.remakeLocal", "picture", {
    acts: ["depth:local"],
    words: "words.depth",
  }),
  act("crop", "inspector.crop", "picture", { words: "words.crop" }),
  // For the laser.
  // What the machine does with the selection, and where its values come from.
  ...PROCESSES.map((process) =>
    act(`work:${process}`, "command.work", "laser", {
      of: process === "none" ? "work.nothing" : `process.${process}`,
      words: "words.work",
    }),
  ),
  act("work:layer", "command.workLayer", "laser", {
    words: "words.workValues",
  }),
  act("work:material", "job.choose", "laser", { words: "words.workValues" }),
  act("helper", "helper.toggle", "laser", { words: "words.helper" }),
  act("reserved", "reserve.toggle", "laser", { words: "words.reserved" }),
  menu("keep-holders", "menu.keepHolders", "laser", {
    words: "words.reserved",
  }),
  menu("outline-piece", "menu.outlinePiece", "shape"),
  menu("outline-pieces", "menu.outlinePieces", "shape"),
  menu("remove-photo", "menu.removePhoto", "laser", {
    words: "words.bed-photo",
  }),
  act("cut-order", "inspector.cutOrder", "laser", {
    words: "words.cut-order",
  }),
  menu("devices", "laser.menu", "laser", {
    always: true,
    words: "words.devices",
  }),
  // The guided test of the devices, step by step.
  menu("device-test", "deviceTest.menu", "laser", {
    always: true,
    words: "words.device-test",
  }),
  menu("materials", "materials.menu", "laser", {
    always: true,
    words: "words.materials",
  }),
  menu("blanks", "blanks.menu", "laser", {
    always: true,
    acts: ["blanks"],
    words: "words.blanks",
  }),
  menu("stock", "stock.menu", "laser", {
    always: true,
    acts: ["stock"],
    words: "words.stock",
  }),
  menu("stock-fit", "stock.fit", "laser", {
    always: true,
    acts: ["stock-fit"],
    words: "words.stockFit",
  }),
  menu("stock-book", "stock.book", "laser", {
    always: true,
    acts: ["stock-book"],
    words: "words.stockBook",
  }),
  // The measured kerf of the drawing's material, to the boxes, kits and layers of the design.
  menu("apply-kerf", "menu.applyKerf", "laser", {
    always: true,
    acts: ["test:apply-kerf"],
    words: "words.apply-kerf",
  }),
  menu("solidcraft", "solidcraft.menu", "laser", {
    always: true,
    words: "words.solidcraft",
  }),
  menu("model3d", "model3d.menu", "laser", {
    always: true,
    words: "words.model3d",
  }),
  menu("crystal3d", "crystal.menu", "laser", {
    always: true,
    words: "words.crystal3d",
  }),
  menu("assemble", "menu.assemble", "laser", {
    always: true,
    words: "words.assemble",
  }),
  menu("orders", "orders.menu", "laser", {
    always: true,
    words: "words.orders",
  }),
  menu("prepare-order", "order.menu", "laser", {
    always: true,
    words: "words.prepare-order",
  }),
  menu("quote", "quote.menu", "laser", {
    always: true,
    words: "words.quote",
  }),
  menu("product-picture", "product.menu", "laser", {
    always: true,
    words: "words.product-picture",
  }),
  menu("approval", "approval.menu", "laser", {
    always: true,
    words: "words.approval",
  }),
  menu("device-offset", "offset.menu", "laser", {
    always: true,
    words: "words.device-offset",
  }),
  // Editing.
  menu("undo", "menu.undo", "edit", {
    accelerator: "CmdOrCtrl+Z",
    always: true,
  }),
  menu("redo", "menu.redo", "edit", {
    accelerator: "Shift+CmdOrCtrl+Z",
    always: true,
  }),
  menu("cut", "menu.cut", "edit", { accelerator: "CmdOrCtrl+X" }),
  menu("copy", "menu.copy", "edit", { accelerator: "CmdOrCtrl+C" }),
  menu("paste", "menu.paste", "edit", { accelerator: "CmdOrCtrl+V" }),
  menu("paste-in-place", "menu.pasteInPlace", "edit", {
    accelerator: "Shift+CmdOrCtrl+V",
  }),
  menu("duplicate", "menu.duplicate", "edit", {
    accelerator: "CmdOrCtrl+D",
    words: "words.duplicate",
  }),
  menu("delete", "menu.delete", "edit", {
    accelerator: "Delete",
    words: "words.delete",
  }),
  menu("select-all", "menu.selectAll", "edit", {
    accelerator: "CmdOrCtrl+A",
    always: true,
  }),
  menu("select-same-color", "menu.selectSameColor", "edit"),
  menu("select-same-process", "menu.selectSameProcess", "edit"),
  menu("copy-style", "menu.copyStyle", "edit"),
  menu("paste-style", "menu.pasteStyle", "edit"),
  menu("refer", "menu.refer", "edit", { words: "words.refer" }),
  menu("export-selection", "menu.exportSelection", "file"),
  ...TOOL_IDS.map(
    (tool): Command => ({
      id: `tool:${tool}`,
      label: "command.tool",
      of: `tools.${tool}`,
      task: "edit",
      always: true,
      words: "words.tool",
    }),
  ),
  // The view.
  menu("zoom-fit", "menu.zoomFit", "view", {
    accelerator: "Shift+1",
    always: true,
    words: "words.zoom",
  }),
  menu("zoom-selection", "menu.zoomSelection", "view", {
    accelerator: "Shift+2",
    words: "words.zoom",
  }),
  menu("zoom-actual", "menu.zoomActual", "view", {
    accelerator: "Shift+0",
    always: true,
    words: "words.zoom",
  }),
  menu("grid", "menu.grid", "view", { always: true }),
  menu("snap", "menu.snap", "view", { always: true }),
  menu("outline-view", "menu.outlineView", "view", { always: true }),
  menu("material-view", "menu.materialView", "view", {
    always: true,
    words: "words.material-view",
  }),
  menu("photo-view", "menu.photoView", "view", { words: "words.bed-photo" }),
  menu("found-view", "menu.foundView", "view", { words: "words.bed-photo" }),
  menu("live-view", "menu.liveView", "view", {
    always: true,
    words: "words.live-view",
  }),
  menu("save-preview", "menu.savePreview", "view", { always: true }),
  menu("clear-guides", "menu.clearGuides", "view"),
  ...PANEL_IDS.map(
    (panel): Command => ({
      id: `panel:${panel}`,
      label: `palette.panel.${panel}`,
      task: "view",
      always: true,
    }),
  ),
  // The files, the sheets and the window.
  ...(
    [
      ["new", "file.new", "CmdOrCtrl+N", undefined],
      ["open", "file.open", "CmdOrCtrl+O", undefined],
      ["save", "file.save", "CmdOrCtrl+S", undefined],
      ["save-as", "file.saveAs", "CmdOrCtrl+Shift+S", undefined],
      ["import", "file.import", "CmdOrCtrl+I", "words.import"],
      ["export", "file.export", "CmdOrCtrl+E", "words.export"],
      ["open-in-xtool", "xtool.open", undefined, "words.xtool"],
      ["save-xtool", "xtool.save", undefined, "words.xtool"],
      ["sample", "file.sample", undefined, undefined],
      ["new-tab", "tabs.new", "CmdOrCtrl+T", undefined],
    ] as const
  ).map(
    ([command, label, accelerator, words]): Command => ({
      id: `file:${command}`,
      label,
      task: "file",
      always: true,
      ...(accelerator ? { accelerator } : {}),
      ...(words ? { words } : {}),
    }),
  ),
  menu("tab-close", "tabs.close", "file", {
    accelerator: "CmdOrCtrl+W",
    always: true,
  }),
  menu("tab-close-others", "tabs.closeOthers", "file", { always: true }),
  menu("tab-duplicate", "tabs.duplicate", "file", { always: true }),
  menu("tab-reopen", "tabs.reopen", "file", {
    accelerator: "Shift+CmdOrCtrl+T",
    always: true,
  }),
  menu("phone", "phone.menu", "file", { always: true, words: "words.phone" }),
  menu("chat-find", "menu.chatFind", "view", {
    accelerator: "CmdOrCtrl+F",
    always: true,
    words: "words.chatFind",
  }),
  menu("dictate", "menu.dictate", "view", {
    accelerator: "Shift+CmdOrCtrl+D",
    always: true,
    words: "words.dictate",
  }),
  menu("chat-media", "menu.chatMedia", "view", {
    always: true,
    words: "words.chatMedia",
  }),
  {
    id: "settings",
    label: "file.settings",
    task: "file",
    accelerator: "CmdOrCtrl+,",
    always: true,
    words: "words.settings",
  },
  menu("shortcuts", "file.shortcuts", "file", {
    accelerator: "F1",
    always: true,
    words: "words.shortcuts",
  }),
  menu("report-problem", "file.reportProblem", "file", {
    always: true,
    words: "words.report-problem",
  }),
  // The menu of a layer, which acts on the layer that it was opened on.
  menu("layer-select", "layers.selectObjects", "edit"),
  menu("layer-duplicate", "layers.duplicate", "edit"),
  menu("layer-merge-down", "layers.mergeDown", "edit"),
  menu("layer-rename", "layers.renameIt", "edit"),
  menu("layer-up", "layers.up", "edit"),
  menu("layer-down", "layers.down", "edit"),
];

const BY_ID = new Map<string, Command>(
  COMMANDS.map((command) => [command.id, command]),
);

/** The command of an id, which the list has. */
export function commandOf(id: CommandId): Command {
  return BY_ID.get(id) as Command;
}

/** The command that a button of the inspector runs, by what the button does. */
export function commandOfAct(name: string): Command | undefined {
  return (
    BY_ID.get(`act:${name}`) ??
    COMMANDS.find((command) => command.acts?.includes(name))
  );
}

/** The name of a command in a language. */
export function commandLabel(command: Command, locale: Locale = "en"): string {
  const text = textOf(locale);
  return command.of
    ? text(command.label, { name: text(command.of) })
    : text(command.label);
}

/**
 * A command of the menus as an item of a menu: its name and shortcut from the list,
 * whether it can run now, and whether it is on.
 */
export function menuItem(
  id: MenuCommand,
  locale: Locale = "en",
  state: { readonly enabled?: boolean; readonly checked?: boolean } = {},
): MenuItem {
  const command = commandOf(id);
  return {
    id,
    label: commandLabel(command, locale),
    ...(command.accelerator ? { accelerator: command.accelerator } : {}),
    ...state,
  };
}

/** The commands of a group of the "+", in their order. */
export function addCommands(group: AddGroup): MenuCommand[] {
  return COMMANDS.flatMap((command) =>
    command.add === group ? [command.id as MenuCommand] : [],
  );
}

/** A text as the search compares it: lower case, without accents, ß as ss, for keyboards without it. */
export function folded(words: string): string {
  return words
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss");
}

const OTHER: Record<Locale, Locale> = { en: "de", de: "en" };

/**
 * How well a command fits what was typed, the lower the better, or null where it
 * doesn't: each word typed must be in its name or its other words, in either language.
 * A name in the language of the window that starts with the first word comes first,
 * then one with a word that does, then the name in the other language or another word
 * of it that does, then the rest.
 */
export function commandScore(
  command: Command,
  typed: string,
  locale: Locale = "en",
  extra = "",
): number | null {
  const words = folded(typed).split(/\s+/).filter(Boolean);
  const name = folded(commandLabel(command, locale));
  const other = folded(commandLabel(command, OTHER[locale]));
  const synonyms = command.words
    ? folded(
        `${textOf(locale)(command.words)}, ${textOf(OTHER[locale])(command.words)}`,
      )
    : "";
  const all = `${name} ${other} ${synonyms} ${folded(extra)}`;
  if (words.length === 0 || !words.every((word) => all.includes(word))) {
    return null;
  }
  const first = words[0] as string;
  const starts = (text: string) =>
    text.split(/[\s\-–·,/:(]+/).some((part) => part.startsWith(first));
  return name.startsWith(first)
    ? 0
    : starts(name)
      ? 1
      : starts(`${other} ${synonyms}`)
        ? 2
        : 3;
}

/** What the window offers now, which says which commands can run. */
export interface Offered {
  /** The items of the context menu and of the "+" for the selection now. */
  readonly menus: readonly (readonly MenuItem[])[];
  /** What the buttons of the inspector do now. */
  readonly acts: readonly string[];
}

/**
 * Whether a command can run now: one that always can, one that a menu offers and
 * enables, or one whose button the inspector shows.
 */
export function canRun(command: Command, offered: Offered): boolean {
  if (command.always) {
    return true;
  }
  const acts = command.id.startsWith("act:")
    ? [command.id.slice("act:".length), ...(command.acts ?? [])]
    : (command.acts ?? []);
  return (
    acts.some((name) => offered.acts.includes(name)) ||
    offered.menus.some((items) =>
      items.some(
        (item) =>
          "id" in item && item.id === command.id && item.enabled !== false,
      ),
    )
  );
}

/** How many commands the window keeps as used last. */
export const MAX_RECENT = 8;

/** The commands used last, the one just used first, each once. */
export function usedNow(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((each) => each !== id)].slice(0, MAX_RECENT);
}

/** The commands used last as the storage kept them, those that still exist. */
export function recentOf(kept: unknown): string[] {
  return Array.isArray(kept)
    ? kept
        .filter((each): each is string => BY_ID.has(each as string))
        .slice(0, MAX_RECENT)
    : [];
}
