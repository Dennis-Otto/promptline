/**
 * Every action that the user can take in the window, read from what the window itself
 * is built of, not copied by hand: the commands of its menus, the "+", "More …", the
 * search and the context menu (COMMANDS); the menus of the app (appMenu, menuBar); the
 * sheet of the shortcuts (SHORTCUTS); the controls of the page outside its sheets and
 * the sheets themselves (index.html); the fields of the inspector (FIELD_KEYS); the
 * buttons of the inspector, the layers and their kin by what they do (data-act); and
 * the rows and tiles that a click on the page chooses (the data attributes that its
 * clicks look for); and the buttons of the sheet of the devices, one by one. A new
 * button, field or sheet shows here without anyone listing it.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { appMenu, menuBar } from "../src/main/app/menu-items.ts";
import { COMMANDS } from "../src/renderer/commands.ts";
import { FIELD_KEYS } from "../src/renderer/inspector.ts";
import { SHORTCUTS } from "../src/renderer/shortcuts.ts";
import type { MessageKey, Text } from "../src/shared/i18n.ts";

/** Where in the window an action lies, as the table of the parity names it. */
export type Where =
  | "command"
  | "menu"
  | "key"
  | "page"
  | "sheet"
  | "field"
  | "act"
  | "click"
  | "laser";

export interface WindowAction {
  /** Its key in the map of the parity: where, a colon, and what it is there. */
  readonly key: string;
  readonly where: Where;
  /** Its name in the texts of the window, where it has one. */
  readonly label?: MessageKey;
}

const root = path.join(import.meta.dirname, "..");
const renderer = path.join(root, "src", "renderer");

/**
 * The sources of the page: its modules, each read once; not those of the page of the
 * phone, which is an app of its own.
 */
function pageSources(): readonly string[] {
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory() && entry.name !== "phone") {
        walk(file);
      } else if (entry.name.endsWith(".ts")) {
        files.push(readFileSync(file, "utf8"));
      }
    }
  };
  walk(renderer);
  return files;
}

/** The items of a menu that do something, by their names, which `text` leaves as keys. */
function menuActions(
  items: readonly Electron.MenuItemConstructorOptions[],
): WindowAction[] {
  return items.flatMap((item): WindowAction[] => {
    if (item.submenu) {
      return menuActions(
        item.submenu as readonly Electron.MenuItemConstructorOptions[],
      );
    }
    if (item.click && item.label) {
      return [
        {
          key: `menu:${item.label}`,
          where: "menu",
          label: item.label as MessageKey,
        },
      ];
    }
    return item.role ? [{ key: `menu:role:${item.role}`, where: "menu" }] : [];
  });
}

/** A value of an attribute in a template of the page, its parts filled in at run time as *. */
const pattern = (value: string) => value.replace(/\$\{[^}]*\}+/g, "*");

/**
 * The controls of the page outside its sheets, each by what names it: the command, the
 * tool or the panel that it chooses, else its id, its name, its class or its type.
 */
function pageControls(html: string): WindowAction[] {
  const outside = html.replace(/<dialog\b[\s\S]*?<\/dialog>/g, "");
  return [
    ...outside.matchAll(/<(button|select|input|textarea)\b([^>]*)>/g),
  ].map((match) => {
    const attributes = new Map(
      [...(match[2] as string).matchAll(/([a-z-]+)="([^"]*)"/g)].map(
        (each) => [each[1] as string, each[2] as string] as const,
      ),
    );
    const name = [
      "data-command",
      "data-tool",
      "data-panel",
      "id",
      "name",
      "class",
      "type",
    ].find((attribute) => attributes.has(attribute)) as string;
    return {
      key: `page:${name}=${attributes.get(name)}`,
      where: "page" as const,
    };
  });
}

/** Every action of the window, each key once, in the order of its sources. */
export function windowActions(): readonly WindowAction[] {
  const keyed = (text: MessageKey) => text;
  const noop = () => {};
  const html = readFileSync(path.join(renderer, "index.html"), "utf8");
  const sources = pageSources();
  const acts = sources.flatMap((source) => [
    ...[...source.matchAll(/data-act="([^"]+)"/g)].map(
      (match) => match[1] as string,
    ),
    ...[...source.matchAll(/\bact: (?:"([^"]+)"|`([^`]+)`)/g)].map(
      (match) => (match[1] ?? match[2]) as string,
    ),
  ]);
  const clicks = sources.flatMap((source) =>
    [
      ...source.matchAll(/closest(?:<\w+>)?\(\s*"\[(data-[a-z-]+)/g),
      ...source.matchAll(/dataset\.(plate[A-Za-z]*)\b/g),
    ].map((match) =>
      (match[1] as string).startsWith("data-")
        ? (match[1] as string)
        : `data-${(match[1] as string).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    ),
  );
  const devices = readFileSync(path.join(renderer, "laser-sheet.ts"), "utf8");
  const deviceActions = [
    ...devices.matchAll(/data-laser="([^"]+)"|\baction: "([^"]+)"/g),
  ]
    .map((match) => pattern((match[1] ?? match[2]) as string))
    // A template that passes the action of a list on, which its entries name.
    .filter((action) => action !== "*");
  const actions: WindowAction[] = [
    ...COMMANDS.map((command) => ({
      key: `command:${command.id}`,
      where: "command" as const,
      label: command.label,
    })),
    ...menuActions([
      ...appMenu(
        noop,
        noop,
        noop,
        keyed as Text,
        undefined,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
      ),
      ...menuBar(
        noop,
        noop,
        keyed as Text,
        undefined,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
        noop,
      ),
    ]),
    ...SHORTCUTS.flatMap((group) =>
      group.items.map((item) => ({
        key: `key:${item.what}`,
        where: "key" as const,
        label: item.what,
      })),
    ),
    ...pageControls(html),
    ...[...html.matchAll(/<dialog\b[^>]*\bid="([^"]+)"/g)].map((match) => ({
      key: `sheet:${match[1]}`,
      where: "sheet" as const,
    })),
    ...FIELD_KEYS.map((field) => ({
      key: `field:${field}`,
      where: "field" as const,
    })),
    ...acts
      .map(pattern)
      // A template that only passes an act on, such as a button of a list of them.
      .filter((act) => act !== "*" && act !== "act:")
      .map((act) => ({ key: `act:${act}`, where: "act" as const })),
    ...clicks.map((attribute) => ({
      key: `click:${attribute}`,
      where: "click" as const,
    })),
    ...deviceActions.map((action) => ({
      key: `laser:${action}`,
      where: "laser" as const,
    })),
  ];
  const seen = new Set<string>();
  return actions.filter((action) => {
    if (seen.has(action.key)) {
      return false;
    }
    seen.add(action.key);
    return true;
  });
}
