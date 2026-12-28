/**
 * The menus as Electron takes them: File, the menu bar of macOS, those of the page, and the
 * one of a text field.
 */

import type * as Electron from "electron";
import { type Text, textOf } from "../../shared/i18n.ts";
import type { TabCommand } from "../document-tabs.ts";
import type { ProjectCommand } from "../project.ts";
import { recentLabels } from "../recent.ts";

/** The projects of the menu Open Recent, the newest first, and what its items do. */
export interface RecentMenu {
  readonly files: readonly string[];
  open(file: string): void;
  clear(): void;
  /** The earlier versions of the project worked on, the newest first; none where the app keeps none. */
  readonly versions?:
    | readonly { readonly label: string; open(): void }[]
    | undefined;
}

/** A command of the menus: of the project, or of its tabs. */
export type AppCommand = ProjectCommand | TabCommand;

/**
 * The items of the menu File, which run a command of the project, and open the sheets
 * of the orders, the xTool devices and the materials where the window can.
 */
export function fileMenu(
  run: (command: AppCommand) => void,
  text: Text = textOf("en"),
  recent?: RecentMenu,
  showDevices?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
  showOrders?: () => void,
  showBlanks?: () => void,
  showStock?: () => void,
): Electron.MenuItemConstructorOptions[] {
  const files = recent?.files ?? [];
  const labels = recentLabels(files);
  return [
    {
      label: text("file.new"),
      accelerator: "CmdOrCtrl+N",
      click: () => run("new"),
    },
    {
      label: text("file.open"),
      accelerator: "CmdOrCtrl+O",
      click: () => run("open"),
    },
    {
      label: text("file.sample"),
      click: () => run("sample"),
    },
    {
      label: text("file.openRecent"),
      submenu:
        files.length === 0
          ? [{ label: text("file.noRecent"), enabled: false }]
          : [
              ...files.map((file, at) => ({
                label: labels[at] as string,
                click: () => (recent as RecentMenu).open(file),
              })),
              { type: "separator" as const },
              {
                label: text("file.clearRecent"),
                click: () => (recent as RecentMenu).clear(),
              },
            ],
    },
    { type: "separator" },
    {
      label: text("file.save"),
      accelerator: "CmdOrCtrl+S",
      click: () => run("save"),
    },
    {
      label: text("file.saveAs"),
      accelerator: "CmdOrCtrl+Shift+S",
      click: () => run("save-as"),
    },
    ...(recent?.versions
      ? [
          {
            label: text("file.earlier"),
            submenu:
              recent.versions.length === 0
                ? [{ label: text("file.noEarlier"), enabled: false }]
                : recent.versions.map(({ label, open }) => ({
                    label,
                    click: open,
                  })),
          },
        ]
      : []),
    { type: "separator" },
    {
      label: text("file.import"),
      accelerator: "CmdOrCtrl+I",
      click: () => run("import"),
    },
    {
      label: text("file.export"),
      accelerator: "CmdOrCtrl+E",
      click: () => run("export"),
    },
    {
      label: text("xtool.open"),
      click: () => run("open-in-xtool"),
    },
    {
      label: text("xtool.save"),
      click: () => run("save-xtool"),
    },
    ...(buildIn3d
      ? [{ label: text("solidcraft.menu"), click: buildIn3d }]
      : []),
    ...(showOrders ? [{ label: text("orders.menu"), click: showOrders }] : []),
    ...(prepareOrder
      ? [{ label: text("order.menu"), click: prepareOrder }]
      : []),
    ...(showDevices ? [{ label: text("laser.menu"), click: showDevices }] : []),
    ...(showMaterials
      ? [{ label: text("materials.menu"), click: showMaterials }]
      : []),
    ...(showBlanks ? [{ label: text("blanks.menu"), click: showBlanks }] : []),
    ...(showStock ? [{ label: text("stock.menu"), click: showStock }] : []),
    ...(showPhone ? [{ label: text("phone.menu"), click: showPhone }] : []),
    { type: "separator" },
    {
      label: text("tabs.new"),
      accelerator: "CmdOrCtrl+T",
      click: () => run("new-tab"),
    },
    {
      label: text("tabs.close"),
      accelerator: "CmdOrCtrl+W",
      click: () => run("close-tab"),
    },
    {
      label: text("tabs.reopen"),
      accelerator: "Shift+CmdOrCtrl+T",
      click: () => run("reopen-tab"),
    },
  ];
}

/**
 * The menu of the button of the title bar on Windows and Linux, whose windows have no
 * menu bar: the menu File, the settings, the sheet of the shortcuts, and quitting.
 */
export function appMenu(
  run: (command: AppCommand) => void,
  openSettings: () => void,
  showShortcuts: () => void,
  text: Text = textOf("en"),
  recent: RecentMenu | undefined,
  checkUpdates: () => void,
  showDevices?: () => void,
  reportProblem?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
  showOrders?: () => void,
  showBlanks?: () => void,
  showStock?: () => void,
): Electron.MenuItemConstructorOptions[] {
  return [
    ...fileMenu(
      run,
      text,
      recent,
      showDevices,
      prepareOrder,
      showPhone,
      showMaterials,
      buildIn3d,
      showOrders,
      showBlanks,
      showStock,
    ),
    { type: "separator" },
    {
      label: text("file.settings"),
      accelerator: "Ctrl+,",
      click: openSettings,
    },
    { label: text("file.shortcuts"), accelerator: "F1", click: showShortcuts },
    { label: text("file.updates"), click: checkUpdates },
    ...(reportProblem
      ? [{ label: text("file.reportProblem"), click: reportProblem }]
      : []),
    { type: "separator" },
    { label: text("file.quit"), role: "quit" },
  ];
}

/**
 * The menu bar of macOS, whose shortcuts run there; elsewhere the window has no
 * menu bar, and the page runs the shortcuts and opens the menu File from its title bar.
 */
export function menuBar(
  run: (command: AppCommand) => void,
  openSettings: () => void,
  text: Text = textOf("en"),
  recent?: RecentMenu,
  checkUpdates?: () => void,
  showDevices?: () => void,
  reportProblem?: () => void,
  prepareOrder?: () => void,
  showPhone?: () => void,
  showMaterials?: () => void,
  buildIn3d?: () => void,
  showOrders?: () => void,
  showBlanks?: () => void,
  showStock?: () => void,
): Electron.MenuItemConstructorOptions[] {
  return [
    {
      role: "appMenu",
      submenu: [
        { role: "about" },
        ...(checkUpdates
          ? [{ label: text("file.updates"), click: checkUpdates }]
          : []),
        { type: "separator" },
        {
          label: text("file.settings"),
          accelerator: "Cmd+,",
          click: openSettings,
        },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: text("file.file"),
      submenu: [
        ...fileMenu(
          run,
          text,
          recent,
          showDevices,
          prepareOrder,
          showPhone,
          showMaterials,
          buildIn3d,
          showOrders,
          showBlanks,
          showStock,
        ),
        { type: "separator" },
        // Cmd+W closes the tab; the window closes with Shift.
        { role: "close", accelerator: "Shift+Cmd+W" },
      ],
    },
    // Undo and redo of the document are the page's, which leaves those of a field to it.
    {
      label: text("file.edit"),
      submenu: [
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    // Full screen, with its shortcut of macOS, Ctrl+Cmd+F.
    {
      label: text("file.view"),
      submenu: [
        { role: "togglefullscreen" },
        { type: "separator" },
        {
          label: text("tabs.next"),
          accelerator: "Ctrl+Tab",
          click: () => run("next-tab"),
        },
        {
          label: text("tabs.previous"),
          accelerator: "Ctrl+Shift+Tab",
          click: () => run("previous-tab"),
        },
      ],
    },
    { role: "windowMenu" },
    ...(reportProblem
      ? [
          {
            role: "help" as const,
            submenu: [
              { label: text("file.reportProblem"), click: reportProblem },
            ],
          },
        ]
      : []),
  ];
}

/**
 * The items of a context menu that the page asks for, as a native menu: a command
 * with its label, its shortcut, whether it is enabled or checked, or a separator. The
 * page is no source to trust blindly, so only items of that shape pass, at most 40,
 * and a click sends the id of the command back to it.
 */
export function nativeItems(
  items: unknown,
  send: (id: string) => void,
): Electron.MenuItemConstructorOptions[] {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .slice(0, 40)
    .flatMap((item): Electron.MenuItemConstructorOptions[] => {
      const raw = (item ?? {}) as Record<string, unknown>;
      if (raw.separator === true) {
        return [{ type: "separator" }];
      }
      const { id, label } = raw;
      if (
        typeof id !== "string" ||
        !/^[a-z-]{1,24}$/.test(id) ||
        typeof label !== "string"
      ) {
        return [];
      }
      return [
        {
          label: label.slice(0, 60),
          enabled: raw.enabled !== false,
          ...(typeof raw.checked === "boolean"
            ? { type: "checkbox" as const, checked: raw.checked }
            : {}),
          // The page runs the shortcut itself; the menu only shows it.
          ...(typeof raw.accelerator === "string"
            ? { accelerator: raw.accelerator, registerAccelerator: false }
            : {}),
          click: () => send(id),
        },
      ];
    });
}

/** What a right click on text of the window finds, as Electron's event context-menu gives it. */
export interface TextClick {
  readonly isEditable: boolean;
  readonly selectionText: string;
  readonly editFlags: {
    readonly canCut: boolean;
    readonly canCopy: boolean;
    readonly canPaste: boolean;
    readonly canSelectAll: boolean;
  };
}

/**
 * The context menu of text in the window, as the roles of the system do it: cut, copy,
 * paste and select all in a field, copy where text is marked, such as a message of the
 * chat; none elsewhere. The canvas, the layers and the tabs show their own menus.
 */
export function textMenu(
  click: TextClick,
  text: Text,
): Electron.MenuItemConstructorOptions[] {
  if (click.isEditable) {
    return [
      { role: "cut", label: text("menu.cut"), enabled: click.editFlags.canCut },
      {
        role: "copy",
        label: text("menu.copy"),
        enabled: click.editFlags.canCopy,
      },
      {
        role: "paste",
        label: text("menu.paste"),
        enabled: click.editFlags.canPaste,
      },
      { type: "separator" },
      {
        role: "selectAll",
        label: text("menu.selectAll"),
        enabled: click.editFlags.canSelectAll,
      },
    ];
  }
  return click.selectionText.trim()
    ? [{ role: "copy", label: text("menu.copy") }]
    : [];
}
