/**
 * The menu of the "+" of the tools, drawn by the page: a field at the top that finds
 * what it adds as one types, then what it adds in groups with headings, each tile with
 * its icon and name, and below them a line that says what the tile under the pointer
 * or the focus is for, which a menu of the system can't show on Windows; all of it at
 * once, without scrolling. The groups and the names come from the list of commands.
 * Plain functions, so that the tests run them without a page.
 */
import {
  Barcode,
  Bolt,
  BookOpen,
  Box,
  Boxes,
  Cake,
  Coffee,
  Cog,
  Combine,
  Crosshair,
  Disc,
  Grid3x3,
  Hexagon,
  type IconNode,
  ImagePlus,
  LayoutTemplate,
  LocateFixed,
  LockKeyhole,
  Mail,
  Origami,
  Package,
  Puzzle,
  QrCode,
  RectangleHorizontal,
  Rows3,
  Ruler,
  Search,
  Shapes,
  Star,
  Tag,
} from "lucide";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import {
  type AddGroup,
  addCommands,
  commandLabel,
  commandOf,
  commandScore,
  ADD_GROUPS as GROUPS,
} from "./commands.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import type { MenuCommand } from "./menu.ts";

/** The icon of each tile. */
export const ADD_ICONS: Readonly<Partial<Record<MenuCommand, IconNode>>> = {
  polygon: Hexagon,
  star: Star,
  "qr-code": QrCode,
  barcode: Barcode,
  "finger-box": Box,
  mechanism: LockKeyhole,
  hinge: Rows3,
  puzzle: Puzzle,
  gear: Cog,
  dovetail: Combine,
  tslot: Bolt,
  tag: Tag,
  coaster: Disc,
  "cake-topper": Cake,
  slot: RectangleHorizontal,
  "folding-box": Package,
  card: BookOpen,
  envelope: Mail,
  papercraft: Origami,
  "flat-parts": Boxes,
  "test-grid": Grid3x3,
  "kerf-test": Ruler,
  registration: Crosshair,
  "align-marks": LocateFixed,
  icon: Shapes,
  template: LayoutTemplate,
  "wrap-picture": Coffee,
  import: ImagePlus,
};

/** The groups of the menu, by their titles and the commands in each. */
export const ADD_GROUPS: readonly {
  readonly group: AddGroup;
  readonly title: MessageKey;
  readonly commands: readonly MenuCommand[];
}[] = GROUPS.map((group) => ({
  group,
  title: `add.${group}`,
  commands: addCommands(group),
}));

/**
 * The columns of the menu, each a few groups one under another, so that the longest
 * German name fits in one line and the menu needs no scrolling.
 */
export const ADD_COLUMNS: readonly (readonly AddGroup[])[] = [
  ["shapes", "codes"],
  ["build"],
  ["paper", "test", "insert"],
];

/**
 * The menu as HTML: the field of the search, each group under its title in its
 * column, each entry a tile with its line, which the line at the bottom shows for the
 * tile under the pointer or the focus.
 */
export function addMenuHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const tile = (command: MenuCommand) =>
    `<button type="button" role="menuitem" data-add="${command}"><strong>${escapeHtml(commandLabel(commandOf(command), locale))}</strong><span>${escapeHtml(text(`add.hint.${command}` as MessageKey))}</span>${iconSvg(ADD_ICONS[command] as IconNode).replace('class="lucide"', 'class="lucide add-icon"')}</button>`;
  const group = (name: AddGroup) => {
    const title = escapeHtml(text(`add.${name}`));
    return (
      `<div class="add-group" role="group" aria-label="${title}" data-group="${name}"><h3>${title}</h3><div class="add-tiles">` +
      addCommands(name).map(tile).join("") +
      "</div></div>"
    );
  };
  const search = escapeHtml(text("add.search"));
  return (
    `<label class="add-search">${iconSvg(Search)}<input type="search" name="add-search" placeholder="${search}" aria-label="${search}" autocomplete="off" spellcheck="false"></label>` +
    `<div class="add-columns">${ADD_COLUMNS.map(
      (column) => `<div class="add-column">${column.map(group).join("")}</div>`,
    ).join("")}</div>` +
    '<p class="add-none" hidden></p><p class="add-line" aria-hidden="true"></p>'
  );
}

/**
 * The entries of the menu that fit what was typed, the best first, by their names in
 * either language, their other words and what they are for; all of them in their
 * order for nothing typed.
 */
export function addMatches(
  query: string,
  locale: Locale = "en",
): MenuCommand[] {
  const all = GROUPS.flatMap(addCommands);
  if (!query.trim()) {
    return all;
  }
  const text = textOf(locale);
  return all
    .flatMap((id) => {
      const score = commandScore(
        commandOf(id),
        query,
        locale,
        text(`add.hint.${id}` as MessageKey),
      );
      return score === null ? [] : [{ id, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map(({ id }) => id);
}
