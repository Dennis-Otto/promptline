/**
 * The menu of the "+" of the tools, drawn by the page: what it adds, in groups of tiles
 * side by side, each with its icon and name, and below them a line that says what the
 * tile under the pointer or the focus is for, which a menu of the system can't show
 * on Windows; all of it at once, without scrolling. A plain function, so that the
 * tests run it without a page.
 */
import {
  Barcode,
  Bolt,
  BookOpen,
  Box,
  Cake,
  Cog,
  Combine,
  Crosshair,
  Disc,
  Grid3x3,
  Hexagon,
  type IconNode,
  ImagePlus,
  LayoutTemplate,
  Mail,
  Package,
  Puzzle,
  QrCode,
  RectangleHorizontal,
  Rows3,
  Ruler,
  Shapes,
  Star,
  Tag,
} from "lucide";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import { addMenu, type MenuCommand } from "./menu.ts";

/** The icon of each tile. */
export const ADD_ICONS: Readonly<Partial<Record<MenuCommand, IconNode>>> = {
  polygon: Hexagon,
  star: Star,
  "qr-code": QrCode,
  barcode: Barcode,
  "finger-box": Box,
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
  "test-grid": Grid3x3,
  "kerf-test": Ruler,
  registration: Crosshair,
  icon: Shapes,
  template: LayoutTemplate,
  import: ImagePlus,
};

/** The groups of more tiles than this take the whole width of the menu. */
const WIDE = 4;

/** The groups of the menu, by the commands in each. */
export const ADD_GROUPS: readonly {
  readonly title: MessageKey;
  readonly commands: readonly MenuCommand[];
}[] = [
  {
    title: "add.shapes",
    commands: ["polygon", "star", "qr-code", "barcode"],
  },
  {
    title: "add.parts",
    commands: [
      "finger-box",
      "hinge",
      "puzzle",
      "gear",
      "dovetail",
      "tslot",
      "tag",
      "coaster",
      "cake-topper",
      "slot",
    ],
  },
  { title: "add.paper", commands: ["folding-box", "card", "envelope"] },
  {
    title: "add.workshop",
    commands: ["test-grid", "kerf-test", "registration"],
  },
  { title: "add.library", commands: ["icon", "template"] },
  { title: "add.pictures", commands: ["import"] },
];

/**
 * The menu as HTML: each group under its title, each entry a tile with its line, which
 * the line at the bottom shows for the tile under the pointer or the focus.
 */
export function addMenuHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const labels = new Map(
    addMenu(locale).flatMap((item) =>
      "id" in item ? [[item.id, item.label] as const] : [],
    ),
  );
  return ADD_GROUPS.map(
    (group) =>
      `<div class="add-group${group.commands.length > WIDE ? " wide" : ""}" role="group" aria-label="${escapeHtml(text(group.title))}"><h3>${escapeHtml(text(group.title))}</h3><div class="add-tiles">` +
      group.commands
        .map(
          (command) =>
            `<button type="button" role="menuitem" data-add="${command}"><strong>${escapeHtml(labels.get(command) as string)}</strong><span>${escapeHtml(text(`add.hint.${command}` as MessageKey))}</span>${iconSvg(ADD_ICONS[command] as IconNode).replace('class="lucide"', 'class="lucide add-icon"')}</button>`,
        )
        .join("") +
      "</div></div>",
  )
    .concat('<p class="add-line" aria-hidden="true"></p>')
    .join("");
}
