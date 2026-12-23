/**
 * The tools for icons, fonts, texts and the parameters of the design.
 */

import { z } from "zod";
import {
  areaGrid,
  type FreeGrid,
  placeArea,
  plateGrid,
} from "../../shared/document/free-place.ts";
import {
  ICON_SIZE,
  type Icon,
  searchIcons,
} from "../../shared/document/icons.ts";
import { boxReport } from "../../shared/document/measure.ts";
import {
  DocumentError,
  type DrawObject,
  newId,
  plateArtboard,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import {
  parameterEdit,
  renameParameterEdit,
} from "../../shared/document/parametric.ts";
import { plateOf } from "../../shared/document/plates.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOfData,
} from "../../shared/document/region.ts";
import { ANCHORS, type Anchor } from "../../shared/document/scale.ts";
import {
  isSingleLine,
  SINGLE_LINE_FAMILIES,
  SINGLE_LINE_STROKE,
} from "../../shared/document/single-line.ts";
import {
  FONT_FAMILY,
  layoutOf,
  sizeForCaps,
} from "../../shared/document/text.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import { newLayer } from "./material-help.ts";
import { capHeight, painted, shapeStyle, textLayout } from "./style-input.ts";
import {
  boxAfter,
  checkFreeName,
  fontFamily,
  fontFor,
  geometryStep,
  mm,
  outlineOf,
  parameterList,
  plateInput,
  plateNamed,
  shownPlate,
  step,
  targetLayer,
  tenth,
  then,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/** The icons of the workspace; a DocumentError where there are none. */
async function iconsOf(workspace: Workspace): Promise<readonly Icon[]> {
  const icons = (await workspace.icons?.()) ?? [];
  if (icons.length === 0) {
    throw new DocumentError(
      "This takes the window of Promptline, which brings the icons.",
    );
  }
  return icons;
}

/** The margin that a text placed in free space keeps unless the call gives one, in mm. */
export const PLACE_MARGIN = 2;

/**
 * Where a thing of a box, as drawn from its origin, goes in free space: into a part, a
 * closed shape or a group (in), else into a plate, the one given or the one shown, at
 * the anchor and with the margin. Its origin and what it went into, or a DocumentError
 * that says how large the free space is where it fits nowhere.
 */
function freePlace(
  workspace: Workspace,
  box: Bounds,
  where: {
    readonly in?: string | undefined;
    readonly plate?: number | string | undefined;
    readonly anchor?: Anchor | undefined;
    readonly margin?: number | undefined;
  },
): { x: number; y: number; into: string; plate: number; free: Bounds } {
  const document = workspace.history.document;
  let grid: FreeGrid;
  let into: string;
  let plate: number;
  if (where.in !== undefined) {
    const area = placeArea(document, where.in, solidParts(document), (id) =>
      plateOf(document, id),
    );
    if (
      where.plate !== undefined &&
      plateNamed(document, where.plate) !== area.plate
    ) {
      throw new DocumentError(
        `${area.name} lies on plate ${area.plate + 1}: leave plate out, as in names the plate.`,
      );
    }
    grid = areaGrid(document, area);
    into = area.name;
    plate = area.plate;
  } else {
    plate =
      where.plate === undefined
        ? shownPlate(workspace)
        : plateNamed(document, where.plate);
    grid = plateGrid(document, plate);
    into = `plate ${plate + 1}`;
  }
  const anchor = where.anchor ?? "centre";
  const margin = where.margin ?? PLACE_MARGIN;
  const free = grid.largest();
  const spot = free && grid.place(box.width, box.height, anchor, margin);
  if (!spot) {
    throw new DocumentError(
      `It is ${tenth(box.width)} × ${tenth(box.height)} mm and keeps a margin of ${margin} mm, so it fits nowhere free in ${into}${
        free
          ? `, whose largest free area is ${tenth(free.width)} × ${tenth(free.height)} mm at ${tenth(free.x)}, ${tenth(free.y)}`
          : ", where nothing is free"
      }. Make it smaller, give a smaller margin, or another place.`,
    );
  }
  return {
    x: spot.x - box.x,
    y: spot.y - box.y,
    into,
    plate,
    free: boxReport(free as Bounds),
  };
}

export const TEXT_TOOLS: readonly Tool[] = [
  tool({
    name: "search_icons",
    title: "Search the icons",
    description:
      "Finds icons of the library of Promptline, the free icons of Lucide, by words in English or German, such as heart, Herz, tree or arrow down; without words, the popular ones. Returns their names, the best first, with the words they are found by; add_icon puts one into the drawing.",
    input: {
      query: z
        .string()
        .describe("Words, such as heart or Herz; empty for the popular ones"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe("How many at most, 20 unless given"),
    },
    readOnly: true,
    run: async (workspace, { query, limit }) => ({
      icons: searchIcons(await iconsOf(workspace), query, limit ?? 20).map(
        ({ name, tags }) => ({ name, tags }),
      ),
    }),
  }),
  tool({
    name: "add_icon",
    title: "Add an icon",
    description:
      "Puts an icon of the library into the drawing, icon by its name from search_icons or by a word, such as heart or Herz, which takes the icon that fits best: as the area that its lines cover, a filled black path to cut or engrave, size mm wide and high (30 unless given), on a plate, the one that the window shows unless plate names another by its number or name: its top left corner at x, y from the top left corner of that plate, as list_parts gives the boxes of parts, else in the middle of the plate; on the layer given or the top one that is neither locked nor hidden, named name, else as the icon. Returns its id, the name of the icon, its plate and its box in mm on the canvas, as get_document gives boxes.",
    input: {
      icon: z
        .string()
        .min(1)
        .optional()
        .describe("The name of the icon from search_icons, or a word"),
      name: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The name of the new object, such as Herz innen; without icon, the icon to take",
        ),
      x: mm("How far right of the plate's left edge").optional(),
      y: mm("How far below the plate's top edge").optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
      size: mm("The width and the height").positive().max(1000).optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
    },
    readOnly: false,
    run: async (workspace, args) => {
      // Before icon came, name was the icon; it is the name of the object with one.
      const asked = args.icon ?? args.name;
      if (!asked) {
        throw new DocumentError(
          "Give icon, the name of the icon from search_icons or a word.",
        );
      }
      const icons = await iconsOf(workspace);
      const wanted = asked.trim().toLowerCase();
      const icon =
        icons.find((each) => each.name === wanted) ??
        searchIcons(icons, wanted, 1)[0];
      if (!icon) {
        throw new DocumentError(
          `No icon fits "${asked}"; search_icons finds them by other words.`,
        );
      }
      const document = workspace.history.document;
      const layer = targetLayer(document, args.layer);
      const size = args.size ?? ICON_SIZE;
      // Its place on the plate, as the parts of list_parts have theirs.
      const plate =
        args.plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, args.plate);
      const board = plateArtboard(document, plate);
      const { added, ...box } = await geometryStep(workspace, {
        kind: "icon",
        ids: [],
        icon: { name: icon.name, nodes: icon.nodes },
        place: {
          x: plateLeft(document, plate) + (args.x ?? (board.width - size) / 2),
          y: plateTop(document, plate) + (args.y ?? (board.height - size) / 2),
          size,
          layer,
          ...(args.icon && args.name ? { name: args.name } : {}),
        },
      });
      return { id: added[0], icon: icon.name, plate: plate + 1, ...box };
    },
  }),
  tool({
    name: "list_fonts",
    title: "List the fonts",
    description:
      'Names the fonts that a text can take: Inter, which Promptline brings, its single-line fonts, whose letters are single strokes that the laser engraves as lines on a layer that scores (fast, and fine on metal, glass or small letters), those that the document keeps, which go with its file, and those of this computer, each style by its name, such as "Arial" and "Arial Bold". It answers at once: the names of the fonts of this computer are kept between the starts of Promptline, and each call reads only the font files that came or changed since, so a font installed a moment ago is listed too.',
    input: {},
    readOnly: true,
    run: async (workspace) => ({
      promptline: [FONT_FAMILY],
      singleLine: SINGLE_LINE_FAMILIES,
      document: Object.keys(workspace.history.document.fonts ?? {}),
      computer: ((await workspace.fonts?.families()) ?? []).map(
        (each) => each.family,
      ),
    }),
  }),
  tool({
    name: "add_text",
    title: "Write a text",
    description:
      'Writes a text from its top left corner at x, y (on the canvas, or from the top left corner of plate where plate is given), or into free space: in names a part of list_parts, a closed shape or a group by its id or name, such as the lid, else the plate given or the one shown, and the text goes into the free space there, clear of the edge, of holes and of what lies there by margin (2 mm unless given): with anchor centre (the default) in the middle of the largest free area, as "centred in the free space of the lid" asks, or as near to a side or a corner as the free space lets, such as top-left for "top left with a margin of 5 mm"; where it fits nowhere, the call is refused with the size of the largest free area. In a font (Inter unless given; list_fonts names the others) and a size of font in mm (10 unless given), or as high as its capitals are to be: for letters 12 mm high give capHeight 12, which sets the size of the font that gives that in the font; filled black unless a fill is given. In a single-line font (list_fonts names them), as to engrave letters as lines, the text is a black stroke of 0.2 mm without fill, on a layer that scores unless a layer is given, a new one where there is none. The text goes out as its outline, as a path, which xTool Studio takes. Returns its id, its layer and the box of its letters: x, y, width and height in mm on the canvas; placed in free space, also what it went into, its plate and the largest free area there.',
    input: {
      text: z.string().min(1).describe("The words; a new line starts a line"),
      x: mm(
        "The horizontal position: on the canvas, or from the left edge of plate",
      ).optional(),
      y: mm(
        "The vertical position: on the canvas, or from the top edge of plate",
      ).optional(),
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name: x and y count from its top left corner; without x and y, the text goes into its free space",
        ),
      in: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A part of list_parts, a closed shape or a group, by its id or name, such as the lid: the text goes into its free space",
        ),
      anchor: z
        .enum(ANCHORS)
        .optional()
        .describe(
          "Where in the free space: centre (the default), in the middle of its largest free area, or a side or a corner, as near to it as the free space lets",
        ),
      margin: mm(
        "How far the text keeps from the edge, from holes and from what lies there, 2 unless given",
      )
        .nonnegative()
        .max(100)
        .optional(),
      fontSize: mm("The size of the font").positive().optional(),
      capHeight,
      fontFamily,
      ...textLayout,
      name: z.string().optional(),
      layer: z.string().optional().describe("The id or the name of the layer"),
      ...shapeStyle,
    },
    readOnly: false,
    run: (workspace, args) => {
      const family = args.fontFamily ?? FONT_FAMILY;
      return then(
        fontFor(workspace, workspace.history.document, family),
        (font) => {
          const document = workspace.history.document;
          const id = newId(document, "text");
          const layout = layoutOf(args);
          const single = isSingleLine(family);
          const fontSize =
            args.capHeight === undefined
              ? (args.fontSize ?? 10)
              : sizeForCaps(font, args.capHeight);
          if (args.name !== undefined) {
            checkFreeName(document, args.name, id);
          }
          const given = args.x !== undefined || args.y !== undefined;
          const free =
            args.in !== undefined ||
            args.anchor !== undefined ||
            args.margin !== undefined ||
            (args.plate !== undefined && !given);
          if (free && given) {
            throw new DocumentError(
              "Give x and y, or a place in free space with in, plate, anchor or margin, not both.",
            );
          }
          if (!free && (args.x === undefined || args.y === undefined)) {
            throw new DocumentError(
              "Give x and y, or in, plate or anchor, which put the text into free space.",
            );
          }
          const d = outlineOf(font, args.text, fontSize, layout);
          // Where it goes: at x, y, from the plate's corner where one is named, or into
          // free space by the box of its letters.
          let at: [number, number];
          let placed: Omit<ReturnType<typeof freePlace>, "x" | "y"> | null =
            null;
          if (free) {
            // Some letter draws, or outlineOf refused the text.
            const { loops, lines } = outlinesOfData(d);
            const letters = boundsOf([...loops, ...lines]) as Bounds;
            const { x, y, ...where } = freePlace(workspace, letters, args);
            at = [x, y];
            placed = where;
          } else {
            const plate =
              args.plate === undefined
                ? null
                : plateNamed(document, args.plate);
            at = [
              (args.x as number) +
                (plate === null ? 0 : plateLeft(document, plate)),
              (args.y as number) +
                (plate === null ? 0 : plateTop(document, plate)),
            ];
          }
          const object: DrawObject = {
            id,
            kind: "text",
            name: args.name ?? id,
            transform: [1, 0, 0, 1, at[0], at[1]],
            style: single
              ? {
                  fill: null,
                  stroke: args.stroke ?? args.fill ?? "#000000",
                  strokeWidth:
                    args.strokeWidth && args.strokeWidth > 0
                      ? args.strokeWidth
                      : SINGLE_LINE_STROKE,
                }
              : painted(
                  { fill: "#000000", stroke: null, strokeWidth: 0 },
                  args,
                ),
            process: null,
            text: args.text,
            fontFamily: family,
            fontSize,
            ...layout,
            d,
          };
          // A text of single strokes goes on a layer that scores, a new one where
          // there is none open.
          const scoring =
            single && !args.layer
              ? document.layers.find(
                  (each) =>
                    each.process === "score" && each.visible && !each.locked,
                )
              : undefined;
          const layer =
            single && !args.layer
              ? (scoring?.id ?? newId(document, "layer"))
              : targetLayer(document, args.layer);
          const index =
            document.layers.find((each) => each.id === layer)?.objects.length ??
            0;
          const after = step(workspace, `Write ${object.name}`, [
            ...(single && !args.layer && !scoring
              ? [
                  {
                    type: "add-layer" as const,
                    layer: newLayer(workspace, layer, "Score", "score"),
                    index: document.layers.length,
                  },
                ]
              : []),
            { type: "add-object", object, layer, index },
          ]);
          return {
            id,
            layer,
            ...(args.capHeight === undefined ? {} : { fontSize }),
            ...boxAfter(after, [id]),
            ...(placed
              ? {
                  placed: {
                    in: placed.into,
                    plate: placed.plate + 1,
                    free: placed.free,
                  },
                }
              : {}),
          };
        },
      );
    },
  }),
  tool({
    name: "set_parameter",
    title: "Set a parameter",
    description:
      'Sets a named parameter of the document to a number or a formula of other parameters, such as 4 or thickness*2 + kerf, or takes it away with null. A formula has + - * / ^, brackets, pi, sqrt, abs, round, floor, ceil, sin, cos and tan (in degrees), and min and max, whose values a semicolon parts, as a comma writes a decimal number: max(10; width/2). Every field of an object whose formula names it is computed again in the same step, as decision 0040 decides: a request such as "make it for 4 mm plywood" changes one parameter. With rename, it gets another name, in every formula that has it as well, in place of a new parameter and the old one taken away. A loop among the parameters is refused with its chain, and a value that a field or a shape can\'t take, such as a width of 0, with the object that it names.',
    input: {
      name: z
        .string()
        .describe("Letters, digits and underscores, a letter first"),
      expression: z
        .string()
        .nullable()
        .optional()
        .describe(
          "A number or a formula, or null; with rename, only to change it",
        ),
      description: z.string().optional(),
      rename: z
        .string()
        .optional()
        .describe("Its new name, which every formula that has it takes over"),
    },
    readOnly: false,
    run: (workspace, { name, expression, description, rename }) => {
      if (expression === undefined && rename === undefined) {
        throw new DocumentError("Give the expression, or rename.");
      }
      let { document } = workspace.history;
      const operations: Operation[] = [];
      let label = "";
      const take = (edit: ReturnType<typeof parameterEdit>) => {
        if (typeof edit === "string") {
          throw new DocumentError(edit);
        }
        if (edit) {
          operations.push(...edit.operations);
          document = applyAll(document, edit.operations).document;
          label ||= edit.label;
        }
        return edit ? edit.operations.length - 1 : 0;
      };
      if (
        rename !== undefined &&
        !Object.hasOwn(document.parameters ?? {}, name)
      ) {
        throw new DocumentError(`The document has no parameter ${name}.`);
      }
      let changed = 0;
      if (rename !== undefined) {
        // The new name and the old one are one parameter, which doesn't count as a change.
        changed += Math.max(
          0,
          take(renameParameterEdit(document, name, rename)) - 1,
        );
      }
      if (expression !== undefined) {
        changed += take(
          parameterEdit(document, rename ?? name, expression, description),
        );
      }
      if (operations.length > 0) {
        step(workspace, label, operations);
      }
      return {
        parameters: parameterList(workspace.history.document),
        changed,
      };
    },
  }),
];
