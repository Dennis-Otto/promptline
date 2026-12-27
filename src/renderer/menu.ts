/**
 * The context menu of the canvas and the shortcuts of its commands. The page says which
 * items to show, and the main process shows them as a native menu of the system and
 * sends back the command that the user chose.
 */

import type { DepthMethod } from "../shared/document/model.ts";
import type { Locale } from "../shared/i18n.ts";
import { ADD_GROUPS, addCommands, menuItem } from "./commands.ts";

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
  "exact-paths",
  "name-in-design",
  "names-list",
  "remove-background",
  "cut-out-object",
  "read-text",
  "depth-map",
  "depth-map-picture-model",
  "depth-map-local",
  "compare-engraving",
  "peel-tabs",
  "finger-box",
  "mechanism",
  "living-hinge",
  "stretch",
  "keep-slots",
  "assemble",
  "folding-box",
  "card",
  "envelope",
  "papercraft",
  "flat-parts",
  "cake-topper",
  "test-grid",
  "kerf-test",
  "apply-kerf",
  "save-cell-preset",
  "registration",
  "align-marks",
  "remove-align-marks",
  "qr-code",
  "barcode",
  "stamp",
  "icon",
  "template",
  "wrap-picture",
  "import",
  "shortcuts",
  "devices",
  "materials",
  "blanks",
  "stock",
  "stock-fit",
  "stock-book",
  "solidcraft",
  "model3d",
  "crystal3d",
  "report-problem",
  "orders",
  "prepare-order",
  "quote",
  "product-picture",
  "approval",
  "device-offset",
  "device-test",
  "series",
  "phone",
  "chat-find",
  "chat-media",
  "dictate",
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
  "split",
  "zoom-fit",
  "layer-select",
  "layer-duplicate",
  "layer-merge-down",
  "layer-rename",
  "layer-up",
  "layer-down",
  "zoom-selection",
  "zoom-actual",
  "grid",
  "snap",
  "clear-guides",
  "outline-view",
  "material-view",
  "photo-view",
  "found-view",
  "live-view",
  "save-preview",
  "keep-holders",
  "outline-piece",
  "outline-pieces",
  "remove-photo",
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
  /** Whether Promptline copied something, which paste in place puts right where it was. */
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
  /** Whether the canvas shows the live video of the X1, where one is paired; none without. */
  readonly liveView?: boolean | undefined;
  /** Whether the canvas shows the photo or the scan of the bed, where the drawing has one; none without. */
  readonly photoView?: boolean | undefined;
  /** Whether the canvas shows what was found on the bed, where the drawing has any; none without. */
  readonly foundView?: boolean | undefined;
  /** Whether the drawing has a photo or a scan, or what was found on one, which can be removed. */
  readonly removable?: boolean;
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
  /** Whether the selection has paths, which can be cleaned up, or scaled keeping their slots. */
  readonly paths?: boolean;
  /** Whether the selection is one path, which can stretch longer or shorter at a cut. */
  readonly stretchable?: boolean;
  /** Whether the selection holds the one marked name of a design, which a list can change. */
  readonly lettered?: boolean;
  /** Whether the selection is one picture, whose plain background can be removed. */
  readonly picture?: boolean;
  /** Whether the right click was on that picture, whose object there SAM can cut out. */
  readonly pictureHere?: boolean;
  /** How the one picture selected was made where it is a depth map, which the menu makes the other way. */
  readonly depthMap?: DepthMethod | undefined;
  /** Whether the right click was on a cell of a material test, whose values can become a preset. */
  readonly testCell?: boolean;
  /** Whether the selection has shapes that an inlay can be made of. */
  readonly inlay?: boolean;
  /** Whether the selection cuts out a part that is larger than the machine takes, which splits into pieces. */
  readonly large?: boolean;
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
  // Each name and shortcut comes from the list of commands.
  const item = (
    id: MenuCommand,
    more: { readonly enabled?: boolean; readonly checked?: boolean } = {},
  ) => menuItem(id, locale, more);
  // Commands that the selection offers where it qualifies, with a line after them.
  const where = (offered: boolean | undefined, ...ids: MenuCommand[]) =>
    offered ? ids.map((id) => item(id)) : [];
  const history = [item("undo"), item("redo")];
  // Always there: what another program copied shows only once it is asked for.
  const paste = item("paste");
  // The copies right where the originals were, as parts that must stay aligned.
  const pasteInPlace = item("paste-in-place", { enabled: state.canPaste });
  if (state.selected > 0) {
    // A depth map of the one picture, or a depth map made again the other way.
    const depth: MenuCommand =
      state.depthMap === "local"
        ? "depth-map-picture-model"
        : state.depthMap === "picture-model"
          ? "depth-map-local"
          : "depth-map";
    const paths = [
      ...where(state.editable, "edit-points"),
      ...where(state.breakable, "break-apart"),
      // The parts of a path: its holes filled, or the one under the pointer.
      ...where(state.holeHere, "fill-hole-here"),
      ...where(state.holes, "fill-holes"),
      ...where(state.partHere, "remove-subpath-here"),
      ...where(state.joinable, "join"),
      ...where(state.paths, "normalize-paths", "smooth-paths", "exact-paths"),
      // The name within one outline, marked, changed or kept as a template.
      ...where(state.stretchable, "name-in-design"),
      ...where(state.lettered, "names-list"),
      ...where(state.stretchable, "stretch"),
      ...where(state.paths, "keep-slots"),
      // A part bent at a line: the cuts of a living hinge across it.
      ...where(state.editable, "living-hinge"),
      ...where(state.peelable, "peel-tabs"),
    ];
    const several = state.selected > 1;
    return [
      // The cell of a material test under the pointer, its values kept as a preset.
      ...(state.testCell ? [item("save-cell-preset"), SEPARATOR] : []),
      item("cut"),
      item("copy"),
      paste,
      pasteInPlace,
      item("duplicate"),
      item("delete"),
      item("export-selection"),
      // The selection into the chat, as objects that the next message points to.
      item("refer"),
      item("copy-style"),
      item("paste-style", { enabled: state.canPasteStyle ?? false }),
      SEPARATOR,
      item("front"),
      item("forward"),
      item("backward"),
      item("back"),
      SEPARATOR,
      item("zoom-selection"),
      SEPARATOR,
      item("select-same-color"),
      item("select-same-process"),
      SEPARATOR,
      item("flip-horizontal"),
      item("flip-vertical"),
      // The selection as a rubber stamp: mirrored, the rest engraved away, and cut out.
      item("stamp"),
      SEPARATOR,
      ...(state.picture
        ? [
            item("remove-background"),
            ...where(state.pictureHere ?? false, "cut-out-object"),
            item("read-text"),
            item(depth),
            item("compare-engraving"),
            SEPARATOR,
          ]
        : []),
      // The design once for each name of a list, its text taking the names.
      ...(state.texts ? [item("series"), SEPARATOR] : []),
      ...(paths.length > 0 ? [...paths, SEPARATOR] : []),
      ...where(several, "group"),
      ...where(state.grouped, "ungroup"),
      ...(several || state.grouped ? [SEPARATOR] : []),
      ...(several
        ? [
            ...where(true, "union", "subtract", "intersect", "exclude"),
            SEPARATOR,
          ]
        : []),
      // The shapes as pockets of a base plate and the inserts that fill them.
      ...(state.inlay ? [item("inlay"), SEPARATOR] : []),
      // A part larger than the bed, as pieces that join.
      ...(state.large ? [item("split"), SEPARATOR] : []),
      ...history,
    ];
  }
  // What the photo of the bed found: the piece under the pointer and every piece as
  // paths, and the holders kept free; and the photo removed with it.
  const bed: MenuItem[] = [
    ...where(state.pieceHere, "outline-piece"),
    ...where(state.pieces, "outline-pieces"),
    ...where(state.holders, "keep-holders"),
    ...where(state.removable, "remove-photo"),
  ];
  // The photo and what was found on it, shown or hidden, where the drawing has them.
  const shown = (id: MenuCommand, checked: boolean | undefined) =>
    checked === undefined ? [] : [item(id, { checked })];
  return [
    paste,
    pasteInPlace,
    item("select-all"),
    SEPARATOR,
    ...(bed.length > 0 ? [...bed, SEPARATOR] : []),
    ...where(true, "polygon", "star", "hinge", "finger-box", "qr-code"),
    SEPARATOR,
    item("zoom-fit"),
    item("zoom-actual"),
    item("grid", { checked: state.gridShown }),
    item("snap", { checked: state.snapping }),
    item("outline-view", { checked: state.outlineView ?? false }),
    item("material-view", { checked: state.materialView ?? false }),
    ...shown("photo-view", state.photoView),
    ...shown("found-view", state.foundView),
    ...(state.liveView === undefined
      ? []
      : [item("live-view", { checked: state.liveView })]),
    item("save-preview"),
    ...where(state.guides, "clear-guides"),
    SEPARATOR,
    ...history,
  ];
}

/**
 * The items of the context menu of a layer: select its objects, duplicate it, merge it
 * down where a layer lies below, rename it, and move it up or down where one lies above
 * or below, as a double click and dragging its row do with the mouse.
 */
export function layerMenu(
  below: boolean,
  locale: Locale = "en",
  above = true,
): MenuItem[] {
  return [
    menuItem("layer-select", locale),
    menuItem("layer-duplicate", locale),
    menuItem("layer-merge-down", locale, { enabled: below }),
    menuItem("layer-rename", locale),
    menuItem("layer-up", locale, { enabled: above }),
    menuItem("layer-down", locale, { enabled: below }),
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
  if (!command || event.altKey) {
    return null;
  }
  // The search of the chat, from a field too, as a browser finds from anywhere.
  if (event.key.toLowerCase() === "f" && !event.shiftKey) {
    return "chat-find";
  }
  if (event.inField) {
    return null;
  }
  // Shift+] gives } on many keyboards, and Shift+[ gives {; a keyboard that types them
  // with AltGr, such as a German one, has Page Up and Page Down instead.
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
    case "pageup":
      return event.shiftKey ? "front" : "forward";
    case "[":
    case "{":
    case "pagedown":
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

/** The menu of the "+" of the tools: what it adds, group by group. */
export function addMenu(locale: Locale = "en"): MenuItem[] {
  return ADD_GROUPS.flatMap((group) =>
    addCommands(group).map((id) => menuItem(id, locale)),
  );
}
