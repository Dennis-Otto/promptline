/**
 * The context menu of the canvas and the shortcuts of its commands. The page says which
 * items to show, and the main process shows them as a native menu of the system and
 * sends back the command that the user chose.
 */

import type { DepthMethod } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";

export const MENU_COMMANDS = [
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "paste-in-place",
  "copy-style",
  "paste-style",
  "duplicate",
  "export-selection",
  "refer",
  "delete",
  "select-all",
  "select-same-color",
  "select-same-process",
  "front",
  "forward",
  "backward",
  "back",
  "flip-horizontal",
  "flip-vertical",
  "edit-points",
  "break-apart",
  "fill-holes",
  "fill-hole-here",
  "remove-subpath-here",
  "join",
  "normalize-paths",
  "smooth-paths",
  "remove-background",
  "depth-map",
  "depth-map-picture-model",
  "depth-map-local",
  "compare-engraving",
  "peel-tabs",
  "finger-box",
  "folding-box",
  "card",
  "envelope",
  "cake-topper",
  "test-grid",
  "kerf-test",
  "save-cell-preset",
  "registration",
  "qr-code",
  "barcode",
  "stamp",
  "icon",
  "template",
  "import",
  "shortcuts",
  "devices",
  "materials",
  "report-problem",
  "prepare-order",
  "series",
  "phone",
  "tab-close",
  "tab-close-others",
  "tab-duplicate",
  "tab-reopen",
  "polygon",
  "star",
  "hinge",
  "puzzle",
  "gear",
  "dovetail",
  "tslot",
  "tag",
  "coaster",
  "slot",
  "group",
  "ungroup",
  "union",
  "subtract",
  "intersect",
  "exclude",
  "inlay",
  "zoom-fit",
  "layer-select",
  "layer-duplicate",
  "layer-merge-down",
  "zoom-selection",
  "zoom-actual",
  "grid",
  "snap",
  "clear-guides",
  "outline-view",
  "material-view",
  "save-preview",
  "keep-holders",
  "outline-piece",
  "outline-pieces",
] as const;
export type MenuCommand = (typeof MENU_COMMANDS)[number];

/** An item of a native menu: a command with its label, or a separator. */
export type MenuItem =
  | {
      readonly id: MenuCommand;
      readonly label: string;
      /** The shortcut that the menu shows, as Electron writes it; the page runs it. */
      readonly accelerator?: string;
      readonly enabled?: boolean;
      /** For an item that is on or off, such as the grid. */
      readonly checked?: boolean;
    }
  | { readonly separator: true };

const SEPARATOR = { separator: true } as const;

/** What the context menu depends on. */
export interface MenuState {
  readonly selected: number;
  readonly canPaste: boolean;
  /** Whether a style was copied, which Paste Style gives the selection. */
  readonly canPasteStyle?: boolean;
  readonly gridShown: boolean;
  readonly snapping: boolean;
  /** Whether the selection has a group, which it can take apart. */
  readonly grouped?: boolean;
  /** Whether the selection is one shape whose points can be edited. */
  readonly editable?: boolean;
  /** Whether the document has guides of the rulers, which the menu can clear. */
  readonly guides?: boolean;
  /** Whether the canvas shows only the outlines. */
  readonly outlineView?: boolean;
  /** Whether the canvas shows the design made of its material. */
  readonly materialView?: boolean;
  /** Whether the selection has a path of several parts, which it can break apart. */
  readonly breakable?: boolean;
  /** Whether the selection has a path or a text with holes, which it can fill. */
  readonly holes?: boolean;
  /** Whether the right click was in a hole of the selection, which it can fill alone. */
  readonly holeHere?: boolean;
  /** Whether the right click was on a part of a path of several, which it can remove alone. */
  readonly partHere?: boolean;
  /** Whether the selection has open paths whose ends meet, which it can join. */
  readonly joinable?: boolean;
  /** Whether the selection has closed shapes on the artboard of the C1, which peel tabs help peel. */
  readonly peelable?: boolean;
  /** Whether the selection has paths, which can be cleaned up. */
  readonly paths?: boolean;
  /** Whether the selection is one picture, whose plain background can be removed. */
  readonly picture?: boolean;
  /** How the one picture selected was made where it is a depth map, which the menu makes the other way. */
  readonly depthMap?: DepthMethod | undefined;
  /** Whether the right click was on a cell of a material test, whose values can become a preset. */
  readonly testCell?: boolean;
  /** Whether the selection has shapes that an inlay can be made of. */
  readonly inlay?: boolean;
  /** Whether the selection holds a text, which a series of names can fill. */
  readonly texts?: boolean;
  /** Whether the right click was on a piece of material that the photo of the bed found, whose outline can become a path. */
  readonly pieceHere?: boolean;
  /** Whether the photo of the bed found pieces of material, whose outlines can become paths. */
  readonly pieces?: boolean;
  /** Whether the photo of the bed found holders, such as clamps, that no area keeps free yet. */
  readonly holders?: boolean;
}

/**
 * The items of the context menu: the commands on the selection when there is one, and
 * those of the canvas otherwise, as in every editor of vectors.
 */
export function contextMenu(
  state: MenuState,
  locale: Locale = "en",
): MenuItem[] {
  const text = textOf(locale);
  const history: MenuItem[] = [
    { id: "undo", label: text("menu.undo"), accelerator: "CmdOrCtrl+Z" },
    { id: "redo", label: text("menu.redo"), accelerator: "Shift+CmdOrCtrl+Z" },
  ];
  const paste: MenuItem = {
    id: "paste",
    label: text("menu.paste"),
    accelerator: "CmdOrCtrl+V",
    enabled: state.canPaste,
  };
  // The copies right where the originals were, as parts that must stay aligned.
  const pasteInPlace: MenuItem = {
    id: "paste-in-place",
    label: text("menu.pasteInPlace"),
    accelerator: "Shift+CmdOrCtrl+V",
    enabled: state.canPaste,
  };
  if (state.selected > 0) {
    return [
      // The cell of a material test under the pointer, its values kept as a preset.
      ...(state.testCell
        ? [
            {
              id: "save-cell-preset",
              label: text("menu.savePreset"),
            } as const,
            SEPARATOR,
          ]
        : []),
      { id: "cut", label: text("menu.cut"), accelerator: "CmdOrCtrl+X" },
      { id: "copy", label: text("menu.copy"), accelerator: "CmdOrCtrl+C" },
      paste,
      pasteInPlace,
      {
        id: "duplicate",
        label: text("menu.duplicate"),
        accelerator: "CmdOrCtrl+D",
      },
      { id: "delete", label: text("menu.delete"), accelerator: "Delete" },
      { id: "export-selection", label: text("menu.exportSelection") },
      // The selection into the chat, as objects that the next message points to.
      { id: "refer", label: text("menu.refer") },
      { id: "copy-style", label: text("menu.copyStyle") },
      {
        id: "paste-style",
        label: text("menu.pasteStyle"),
        enabled: state.canPasteStyle ?? false,
      },
      SEPARATOR,
      {
        id: "front",
        label: text("menu.front"),
        accelerator: "Shift+CmdOrCtrl+]",
      },
      {
        id: "forward",
        label: text("menu.forward"),
        accelerator: "CmdOrCtrl+]",
      },
      {
        id: "backward",
        label: text("menu.backward"),
        accelerator: "CmdOrCtrl+[",
      },
      {
        id: "back",
        label: text("menu.back"),
        accelerator: "Shift+CmdOrCtrl+[",
      },
      SEPARATOR,
      {
        id: "zoom-selection",
        label: text("menu.zoomSelection"),
        accelerator: "Shift+2",
      },
      SEPARATOR,
      { id: "select-same-color", label: text("menu.selectSameColor") },
      { id: "select-same-process", label: text("menu.selectSameProcess") },
      SEPARATOR,
      { id: "flip-horizontal", label: text("menu.flipHorizontal") },
      { id: "flip-vertical", label: text("menu.flipVertical") },
      // The selection as a rubber stamp: mirrored, the rest engraved away, and cut out.
      { id: "stamp", label: text("menu.stamp") },
      SEPARATOR,
      ...(state.picture
        ? [
            {
              id: "remove-background",
              label: text("menu.removeBackground"),
            } as const,
            // A depth map of it, or a depth map made again the other way.
            state.depthMap === "local"
              ? ({
                  id: "depth-map-picture-model",
                  label: text("depth.remakePictureModel"),
                } as const)
              : state.depthMap === "picture-model"
                ? ({
                    id: "depth-map-local",
                    label: text("depth.remakeLocal"),
                  } as const)
                : ({ id: "depth-map", label: text("menu.depthMap") } as const),
            {
              id: "compare-engraving",
              label: text("menu.compareEngraving"),
            } as const,
            SEPARATOR,
          ]
        : []),
      // The design once for each name of a list, its text taking the names.
      ...(state.texts
        ? [{ id: "series", label: text("menu.series") } as const, SEPARATOR]
        : []),
      ...(state.editable ||
      state.breakable ||
      state.holes ||
      state.partHere ||
      state.joinable ||
      state.peelable ||
      state.paths
        ? [
            ...(state.editable
              ? [{ id: "edit-points", label: text("menu.editPoints") } as const]
              : []),
            ...(state.breakable
              ? [{ id: "break-apart", label: text("menu.breakApart") } as const]
              : []),
            // The parts of a path: its holes filled, or the one under the pointer.
            ...(state.holeHere
              ? [
                  {
                    id: "fill-hole-here",
                    label: text("menu.fillHoleHere"),
                  } as const,
                ]
              : []),
            ...(state.holes
              ? [{ id: "fill-holes", label: text("menu.fillHoles") } as const]
              : []),
            ...(state.partHere
              ? [
                  {
                    id: "remove-subpath-here",
                    label: text("menu.removeSubpathHere"),
                  } as const,
                ]
              : []),
            ...(state.joinable
              ? [
                  {
                    id: "join",
                    label: text("menu.join"),
                    accelerator: "CmdOrCtrl+J",
                  } as const,
                ]
              : []),
            ...(state.paths
              ? [
                  {
                    id: "normalize-paths",
                    label: text("menu.normalizePaths"),
                  } as const,
                  {
                    id: "smooth-paths",
                    label: text("menu.smoothPaths"),
                  } as const,
                ]
              : []),
            ...(state.peelable
              ? [{ id: "peel-tabs", label: text("menu.peelTabs") } as const]
              : []),
            SEPARATOR,
          ]
        : []),
      ...(state.selected > 1
        ? [
            {
              id: "group",
              label: text("menu.group"),
              accelerator: "CmdOrCtrl+G",
            } as const,
          ]
        : []),
      ...(state.grouped
        ? [
            {
              id: "ungroup",
              label: text("menu.ungroup"),
              accelerator: "Shift+CmdOrCtrl+G",
            } as const,
          ]
        : []),
      ...(state.selected > 1 || state.grouped ? [SEPARATOR] : []),
      ...(state.selected > 1
        ? [
            { id: "union", label: text("menu.union") } as const,
            { id: "subtract", label: text("menu.subtract") } as const,
            { id: "intersect", label: text("menu.intersect") } as const,
            { id: "exclude", label: text("menu.exclude") } as const,
            SEPARATOR,
          ]
        : []),
      // The shapes as pockets of a base plate and the inserts that fill them.
      ...(state.inlay
        ? [{ id: "inlay", label: text("menu.inlay") } as const, SEPARATOR]
        : []),
      ...history,
    ];
  }
  // What the photo of the bed found: the piece under the pointer and every piece as
  // paths, and the holders kept free.
  const bed: MenuItem[] = [
    ...(state.pieceHere
      ? [{ id: "outline-piece", label: text("menu.outlinePiece") } as const]
      : []),
    ...(state.pieces
      ? [{ id: "outline-pieces", label: text("menu.outlinePieces") } as const]
      : []),
    ...(state.holders
      ? [{ id: "keep-holders", label: text("menu.keepHolders") } as const]
      : []),
  ];
  return [
    paste,
    pasteInPlace,
    {
      id: "select-all",
      label: text("menu.selectAll"),
      accelerator: "CmdOrCtrl+A",
    },
    SEPARATOR,
    ...(bed.length > 0 ? [...bed, SEPARATOR] : []),
    { id: "polygon", label: text("menu.polygon") },
    { id: "star", label: text("menu.star") },
    { id: "hinge", label: text("menu.hinge") },
    { id: "finger-box", label: text("menu.fingerBox") },
    { id: "qr-code", label: text("menu.qrCode") },
    SEPARATOR,
    { id: "zoom-fit", label: text("menu.zoomFit"), accelerator: "Shift+1" },
    {
      id: "zoom-actual",
      label: text("menu.zoomActual"),
      accelerator: "Shift+0",
    },
    { id: "grid", label: text("menu.grid"), checked: state.gridShown },
    { id: "snap", label: text("menu.snap"), checked: state.snapping },
    {
      id: "outline-view",
      label: text("menu.outlineView"),
      checked: state.outlineView ?? false,
    },
    {
      id: "material-view",
      label: text("menu.materialView"),
      checked: state.materialView ?? false,
    },
    { id: "save-preview", label: text("menu.savePreview") },
    ...(state.guides
      ? [{ id: "clear-guides", label: text("menu.clearGuides") } as const]
      : []),
    SEPARATOR,
    ...history,
  ];
}

/** The items of the context menu of a layer: select its objects, duplicate it, merge it down where a layer lies below. */
export function layerMenu(
  canMerge: boolean,
  locale: Locale = "en",
): MenuItem[] {
  const text = textOf(locale);
  return [
    { id: "layer-select", label: text("layers.selectObjects") },
    { id: "layer-duplicate", label: text("layers.duplicate") },
    {
      id: "layer-merge-down",
      label: text("layers.mergeDown"),
      enabled: canMerge,
    },
  ];
}

/**
 * The command that a shortcut of the canvas runs: Cmd on macOS, Ctrl elsewhere; null
 * in a field of text, which keeps its own. Copy, cut and paste come from the menu Edit
 * of macOS as events of the clipboard instead, so the page runs them by key elsewhere.
 */
export function commandForKey(
  event: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
    inField: boolean;
  },
  platform: string,
): MenuCommand | null {
  const mac = platform === "darwin";
  const command = mac ? event.metaKey : event.ctrlKey;
  if (!command || event.altKey || event.inField) {
    return null;
  }
  // Shift+] gives } on many keyboards, and Shift+[ gives {.
  switch (event.key.toLowerCase()) {
    case "d":
      return event.shiftKey ? null : "duplicate";
    case "a":
      return event.shiftKey ? null : "select-all";
    case "g":
      return event.shiftKey ? "ungroup" : "group";
    case "j":
      return event.shiftKey ? null : "join";
    case "]":
    case "}":
      return event.shiftKey ? "front" : "forward";
    case "[":
    case "{":
      return event.shiftKey ? "back" : "backward";
    case "c":
      return mac || event.shiftKey ? null : "copy";
    case "x":
      return mac || event.shiftKey ? null : "cut";
    case "v":
      return event.shiftKey ? "paste-in-place" : mac ? null : "paste";
    default:
      return null;
  }
}

/** The menu of the "+" of the tools: the shapes that are made, a QR code, and a picture. */
export function addMenu(locale: Locale = "en"): MenuItem[] {
  const text = textOf(locale);
  return [
    { id: "polygon", label: text("menu.polygon") },
    { id: "star", label: text("menu.star") },
    { id: "hinge", label: text("menu.hinge") },
    { id: "puzzle", label: text("menu.puzzle") },
    { id: "gear", label: text("menu.gear") },
    { id: "dovetail", label: text("menu.dovetail") },
    { id: "tslot", label: text("menu.tslot") },
    { id: "tag", label: text("menu.tag") },
    { id: "coaster", label: text("menu.coaster") },
    { id: "slot", label: text("menu.slot") },
    { id: "finger-box", label: text("menu.fingerBox") },
    { id: "folding-box", label: text("menu.foldingBox") },
    { id: "card", label: text("menu.card") },
    { id: "envelope", label: text("menu.envelope") },
    { id: "cake-topper", label: text("menu.cakeTopper") },
    { id: "qr-code", label: text("menu.qrCode") },
    { id: "barcode", label: text("menu.barcode") },
    { id: "test-grid", label: text("menu.testGrid") },
    { id: "kerf-test", label: text("menu.kerfTest") },
    { id: "registration", label: text("menu.registration") },
    { id: "icon", label: text("menu.icon") },
    { id: "template", label: text("menu.template") },
    SEPARATOR,
    { id: "import", label: text("menu.importPicture") },
  ];
}
