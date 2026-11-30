/**
 * The context menu of the canvas and the shortcuts of its commands. The page says which
 * items to show, and the main process shows them as a native menu of the system and
 * sends back the command that the user chose.
 */

export const MENU_COMMANDS = [
  "undo",
  "redo",
  "cut",
  "copy",
  "paste",
  "duplicate",
  "delete",
  "select-all",
  "front",
  "forward",
  "backward",
  "back",
  "zoom-fit",
  "grid",
  "snap",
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
  readonly gridShown: boolean;
  readonly snapping: boolean;
}

/**
 * The items of the context menu: the commands on the selection when there is one, and
 * those of the canvas otherwise, as in every editor of vectors.
 */
export function contextMenu(state: MenuState): MenuItem[] {
  const history: MenuItem[] = [
    { id: "undo", label: "Undo", accelerator: "CmdOrCtrl+Z" },
    { id: "redo", label: "Redo", accelerator: "Shift+CmdOrCtrl+Z" },
  ];
  const paste: MenuItem = {
    id: "paste",
    label: "Paste",
    accelerator: "CmdOrCtrl+V",
    enabled: state.canPaste,
  };
  if (state.selected > 0) {
    return [
      { id: "cut", label: "Cut", accelerator: "CmdOrCtrl+X" },
      { id: "copy", label: "Copy", accelerator: "CmdOrCtrl+C" },
      paste,
      { id: "duplicate", label: "Duplicate", accelerator: "CmdOrCtrl+D" },
      { id: "delete", label: "Delete", accelerator: "Delete" },
      SEPARATOR,
      {
        id: "front",
        label: "Bring to Front",
        accelerator: "Shift+CmdOrCtrl+]",
      },
      { id: "forward", label: "Bring Forward", accelerator: "CmdOrCtrl+]" },
      { id: "backward", label: "Send Backward", accelerator: "CmdOrCtrl+[" },
      { id: "back", label: "Send to Back", accelerator: "Shift+CmdOrCtrl+[" },
      SEPARATOR,
      ...history,
    ];
  }
  return [
    paste,
    { id: "select-all", label: "Select All", accelerator: "CmdOrCtrl+A" },
    SEPARATOR,
    { id: "zoom-fit", label: "Fit the Artboard" },
    { id: "grid", label: "Show the Grid", checked: state.gridShown },
    { id: "snap", label: "Snap to the Grid", checked: state.snapping },
    SEPARATOR,
    ...history,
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
      return mac || event.shiftKey ? null : "paste";
    default:
      return null;
  }
}
