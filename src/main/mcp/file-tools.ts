/**
 * The tools that take files in and hand them out: SVG, PDF and xTool Studio's files into the
 * drawing, and the drawing as a file for the user.
 */

import { z } from "zod";
import { leanDocument } from "../../shared/document/check.ts";
import { withoutPixels } from "../../shared/document/dxf.ts";
import { pictureSize } from "../../shared/document/image.ts";
import { boxOfIds, boxReport } from "../../shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  withOnly,
  withoutHelpers,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  notesOf,
  PDF_LEFT_OUT,
  pdfImportEdit,
} from "../../shared/document/pdf-import.ts";
import { plateDocument, platesOf } from "../../shared/document/plates.ts";
import { membersOf } from "../../shared/document/refs.ts";
import type { Bounds } from "../../shared/document/region.ts";
import { srcPixels } from "../../shared/document/sharpness.ts";
import { documentSvg } from "../../shared/document/svg.ts";
import type { SvgFile } from "../../shared/document/svg-files.ts";
import { SVG_PART, svgReading } from "../../shared/document/svg-read.ts";
import { XTOOL_PROJECT } from "../../shared/document/xcs-import.ts";
import { xsImportEdit } from "../../shared/document/xs-import.ts";
import { canvasPictureKey } from "../../shared/phone.ts";
import { pageKerf } from "../geometry.ts";
import { fillShown } from "../nesting.ts";
import { isPdf, MAX_PDF_PAGES, noPdf, PDF_FILE, readPdf } from "../pdf-read.ts";
import { inlineWork } from "../work/jobs.ts";
import { MAX_PICTURE } from "./picture-help.ts";
import {
  GROUPED,
  idsOf,
  layerHolding,
  layerNamed,
  madeFor,
  mm,
  namesOf,
  nestingOf,
  settledPictures,
  shownPlate,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * The longest SVG that export_svg gives as text, about 20,000 tokens of path data: an
 * agent takes no more from a tool, and the SVG of L is 3.9 MB without its pictures.
 */
export const SVG_ANSWER_CHARS = 50_000;

/** The SVG of the drawing or of the objects named, or the user's save of it. */
function exportSvg(
  workspace: Workspace,
  {
    ids: refs,
    save,
  }: { ids?: string[] | undefined; save?: boolean | undefined },
) {
  const document = workspace.history.document;
  const ids = refs ? idsOf(document, refs) : undefined;
  const hidden = (ids ?? []).filter(
    (id) => !layerHolding(document, id).visible,
  );
  if (hidden.length > 0) {
    throw new DocumentError(
      `${namesOf(document, hidden)} lie(s) on a hidden layer, which the export leaves out: show the layer first with update_layer and visible true, or leave them out.`,
    );
  }
  if (save) {
    if (!workspace.saveSvg) {
      throw new DocumentError(
        "This client saves no file: the user exports it with File > Export.",
      );
    }
    // The SVG at once where it only reads, a promise where the user saves it.
    return workspace.saveSvg(ids).then((saved) => ({ saved }));
  }
  // Each picture by a key in place of its data, which no agent can take: 39 MB of base64
  // at L. File > Export, save and export_file write the pictures whole.
  const pictures = new Map<string, { ids: string[]; src: string }>();
  const { svg, skipped } = documentSvg(
    withoutHelpers(ids ? withOnly(document, ids) : document),
    (picture) => {
      const key = `picture:${canvasPictureKey(picture.src)}`;
      const named = pictures.get(key) ?? { ids: [], src: picture.src };
      named.ids.push(picture.id);
      pictures.set(key, named);
      return key;
    },
  );
  const long = svg.length > SVG_ANSWER_CHARS;
  return {
    // Longer than an agent takes: how long, and the ways to what it asked for.
    ...(long
      ? {
          chars: svg.length,
          tooLong: `The SVG has ${svg.length} characters, more than you can read at once: export_svg with ids of fewer objects gives theirs, get_document reads the drawing, and export_file with svg makes the file for the user.`,
        }
      : { svg }),
    skipped,
    ...(pictures.size > 0
      ? {
          pictures: [...pictures].map(([key, { ids: shown, src }]) => {
            const pixels = srcPixels(src, pictureSize);
            return {
              key,
              ids: shown,
              type: src.slice(src.indexOf("/") + 1, src.indexOf(";")),
              ...(pixels ? { pixels: [pixels.width, pixels.height] } : {}),
              kb: Math.round((src.length - src.indexOf(",") - 1) / 1365.33),
            };
          }),
        }
      : {}),
  };
}

/** The name and the bytes of a file that the user sent with a message of the chat, of 20 MB at most. */
function chatFile(
  workspace: Workspace,
  file: string,
): { name: string; bytes: Uint8Array } {
  if (!workspace.attachment) {
    throw new DocumentError(
      "This client can place no files: only the chat of Promptline sends them.",
    );
  }
  const name = file.split(/[\\/]/).pop() as string;
  const bytes = workspace.attachment(file);
  if (bytes.length > MAX_PICTURE) {
    throw new DocumentError(
      `${name} has ${Math.round(bytes.length / 1024 / 1024)} MB, more than 20 MB.`,
    );
  }
  return { name, bytes };
}

/** The markup of an SVG file that the user sent with a message of the chat; a PDF goes to import_pdf. */
function chatSvg(workspace: Workspace, file: string): SvgFile {
  const { name, bytes } = chatFile(workspace, file);
  if (PDF_FILE.test(name)) {
    throw new DocumentError(
      `${name} is a PDF: place it with import_pdf, which reads its paths as vectors, true to size.`,
    );
  }
  return { name, markup: Buffer.from(bytes).toString("utf8") };
}

/**
 * Commits a step that puts in a file of the user's, with the findings of the check that
 * its shapes bring as they come marked as in the template: the chat gives the agent
 * none of them back, and the check panel says where they came from.
 */
async function sourceStep<
  Edit extends { label: string; operations: readonly Operation[] },
>(
  workspace: Workspace,
  make: (document: Document) => Edit,
  tries?: number,
): Promise<Edit> {
  const { made, marks } = await madeFor(
    workspace,
    async (document) => {
      const made = make(document);
      const marks = await (workspace.work ?? inlineWork).run("source", {
        document: leanDocument(document),
        operations: made.operations,
        machines: workspace.machines?.() ?? [],
      });
      return { made, marks };
    },
    tries,
  );
  step(workspace, made.label, [...made.operations, ...marks]);
  return made;
}

/**
 * The drawing, or the objects named of it, with the cuts of its layers with a kerf made up
 * for, as File > Export writes them: what lies round the objects named tells which of them
 * are holes. A file without it would give parts smaller by the kerf, so none comes where
 * the window can't make up for it.
 */
async function kerfMadeUpFor(
  workspace: Workspace,
  document: Document,
  ids: readonly string[] | undefined,
): Promise<Document> {
  let cut = document;
  if (document.layers.some((layer) => (layer.kerf ?? 0) > 0)) {
    const made = workspace.geometry
      ? await pageKerf(workspace.geometry)(document, ids)
      : { unavailable: "the window of Promptline, which does it, isn't there" };
    if ("unavailable" in made) {
      throw new DocumentError(
        `The kerf of the cuts wasn't made up for, so the parts would come out too small and no file was made: ${made.unavailable}.`,
      );
    }
    cut = made;
  }
  return ids ? withOnly(cut, ids) : cut;
}

/** The density of a PNG that export_file makes, as File > Export draws it. */
const EXPORT_DPI = 300;

/** The box of what each group draws, in mm, as the chat reads it. */
function drawnBoxes(document: Document, groups: readonly string[]) {
  return groups.map((group) => ({
    group,
    ...boxReport(boxOfIds(document, membersOf(document, group)) as Bounds),
  }));
}

export const EXPORT_TOOLS: readonly Tool[] = [
  tool({
    name: "export_svg",
    title: "Read or save the SVG for xTool Studio",
    description:
      'The SVG that the menu File exports for xTool Studio: in mm, the artboard as the page, each visible layer as a group with its name and process, without the objects that only help to draw. Lists the objects that it leaves out, such as text before the text tool. The lines come at the sizes of the drawing: the file that File > Export, save or export_file writes makes up for the kerf of a layer that cuts, so never write this text to a file to cut. Each picture comes by its key, href="picture:…", not its data, and pictures lists each key with its objects, type, pixels and size in KB; the file that File > Export, save or export_file writes holds the pictures whole. An SVG of more than 50,000 characters comes as its length and tooLong instead, which says how to read less of it. With ids, only those objects, as Export Selection of the context menu. With save, the user chooses where to save it in the dialog of File > Export, which the call waits for: an SVG, or a DXF or a PNG by the name of the file; it returns whether it was saved instead of the SVG. It refuses objects on a hidden layer, which the export leaves out.',
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these objects, groups or layers, by ids or names, as Export Selection",
        ),
      save: z
        .boolean()
        .optional()
        .describe(
          "Whether the user saves it in the dialog of File > Export, as SVG, DXF or PNG",
        ),
    },
    readOnly: true,
    run: (workspace, input) => {
      // The SVG at once, unless a picture is being brought to 500 pixels per inch.
      const waiting = settledPictures(workspace);
      return waiting
        ? waiting.then((): ReturnType<typeof exportSvg> | Promise<unknown> =>
            exportSvg(workspace, input),
          )
        : exportSvg(workspace, input);
    },
  }),
  tool({
    name: "export_file",
    title: "Export a file for the user",
    description:
      "Makes a file of the drawing for the user to download from the chat, as File > Export writes it, without its dialog: an SVG or a DXF in mm, the cuts of a layer with a kerf made up for, or a PNG at 300 dpi, the density of raster engraving, as the window draws it. With ids, only those objects, groups or layers, a PNG cut to their box, such as two pictures that the user asks for as PNG; else the whole artboard, and of a drawing of several plates the plate that the window shows (show_plate), alone on the artboard, as each plate is a job of its own. The chat shows the file on a card with Download, which saves it where the user chooses: tell the user that it is there, and never that a file can't be had. Objects on a hidden layer are refused, as the export leaves them out. Returns the file, its name and size in bytes, and what an SVG or a DXF leaves out, such as text before the text tool.",
    input: {
      format: z
        .enum(["svg", "dxf", "png"])
        .describe(
          "svg or dxf for the lines in mm, png for a picture at 300 dpi",
        ),
      ids: z.array(z.string()).min(1).optional().describe(GROUPED),
      name: z
        .string()
        .min(1)
        .max(80)
        .optional()
        .describe(
          "The name of the file without its extension, Promptline unless given",
        ),
    },
    readOnly: true,
    run: async (workspace, { format, ids: refs, name }) => {
      const offer = workspace.offerFile;
      if (!offer) {
        throw new DocumentError(
          "This client offers no files: only the chat of Promptline does. export_svg gives the SVG as text.",
        );
      }
      await settledPictures(workspace);
      const document = workspace.history.document;
      const ids = refs && idsOf(document, refs);
      const hidden = (ids ?? []).filter(
        (id) => !layerHolding(document, id).visible,
      );
      if (hidden.length > 0) {
        throw new DocumentError(
          `${namesOf(document, hidden)} lie(s) on a hidden layer, which the export leaves out: show the layer first with update_layer and visible true, or leave them out.`,
        );
      }
      // Of several plates the one that the window shows, alone, as open_in_xtool takes
      // it: the artboard is the first plate's, and would give that one whichever shows.
      const whole = withoutHelpers(
        !ids && platesOf(document) > 1
          ? plateDocument(document, shownPlate(workspace))
          : document,
      );
      const chosen = ids ? withOnly(whole, ids) : whole;
      let bytes: Uint8Array;
      let skipped: readonly string[] = [];
      if (format === "png") {
        const box = ids && boxOfIds(document, ids);
        if (ids && !box) {
          throw new DocumentError(
            `${namesOf(document, ids)} draw(s) nothing to export as a picture.`,
          );
        }
        if (!workspace.picture) {
          throw new DocumentError(
            "A PNG takes the window of Promptline, which draws it: export svg or dxf here.",
          );
        }
        const drawn = await workspace.picture(
          chosen,
          EXPORT_DPI,
          false,
          box ? { region: box } : undefined,
        );
        if (!(drawn instanceof Uint8Array)) {
          throw new DocumentError(
            `The window didn't draw the picture: ${drawn.unavailable}.`,
          );
        }
        bytes = drawn;
      } else {
        const cut = await kerfMadeUpFor(workspace, whole, ids);
        // A DXF in the thread of the work, without the pixels of the pictures, which it leaves out.
        const made =
          format === "dxf"
            ? (({ dxf, skipped }) => ({ text: dxf, skipped }))(
                await (workspace.work ?? inlineWork).run(
                  "dxf",
                  withoutPixels(cut),
                ),
              )
            : (({ svg, skipped }) => ({ text: svg, skipped }))(
                documentSvg(cut),
              );
        bytes = new TextEncoder().encode(made.text);
        skipped = made.skipped;
      }
      const named = `${(name ?? "Promptline").replace(/[\\/:*?"<>|\p{Cc}]+/gu, "_")}.${format}`;
      const file = await offer(bytes, named);
      return {
        file,
        name: named,
        size: bytes.length,
        ...(skipped.length > 0 ? { skipped } : {}),
      };
    },
  }),
];

export const IMPORT_TOOLS: readonly Tool[] = [
  tool({
    name: "import_svg",
    title: "Place SVG and DXF files",
    description:
      "Places the drawings of SVG and DXF files that the user sent with a message of the chat, by the paths that the message names; read_svg shows what a file holds, to build on it or improve it, and this tool places it rather than you writing its paths out again. Each becomes a group named after its file, which moves and nests as one, of the shapes that it draws: paths, lines, rectangles and circles, with their strokes and fills; text and pictures in a file are left out and named. With own_size, each keeps the size that its file gives, in mm from its width, height and viewBox, such as the parts of a box drawn to measure, and they lie in rows from x, y. Else all take one size: the longer side of what each draws by its outline, without the empty margin of its file, or with width, height or diameter instead, that side or the diameter of its round part, such as the outer diameter of a bauble without its hanger. With fill, the longer side is the largest at which they all fit onto the material, or the artboard less its margin, and they are nested there as nest_objects does, which takes some seconds; with a size instead, they lie in rows from x, y. They go onto the layer given, else the top layer that cuts, else a new one, as outlines. With as_in_file, each kind of shape goes onto a new layer that does what the file says of it, as Import of the window: by the names of its layers, its colours (red is cut, blue scored), its dashes (folds) and its filled areas (engraved); take that for a file that isn't all one outline to cut, and tell the user what `layers` says that each does, so that he can correct it with update_layer. Returns the ids of the groups, the new layers with their process, the size, how many turned while nested, what was left out, and the box of each drawing in mm.",
    input: {
      files: z
        .array(z.string().min(1))
        .min(1)
        .max(50)
        .describe(
          "The paths of the SVG or DXF files, as the message of the chat names them",
        ),
      as_in_file: z
        .boolean()
        .optional()
        .describe(
          "Whether each kind of shape goes onto a new layer that cuts, scores or engraves it as the file says, in place of layer; false unless given",
        ),
      fill: z
        .boolean()
        .optional()
        .describe(
          "Whether they take the largest size at which all fit onto the material, nested; true unless a size is given",
        ),
      size: mm("The longer side of each drawing").positive().optional(),
      width: mm("The width of each drawing, in place of size")
        .positive()
        .optional(),
      height: mm("The height of each drawing, in place of size")
        .positive()
        .optional(),
      diameter: mm(
        "The diameter of the round part of each drawing, in place of size",
      )
        .positive()
        .optional(),
      x: mm("The left edge of the first, without fill").optional(),
      y: mm("The top edge of the first, without fill").optional(),
      layer: z.string().optional().describe("The id or name of the layer"),
      gap: mm("The space between the drawings").nonnegative().optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a drawing may turn by the degree while it is nested rather than only half round, false unless given",
        ),
      own_size: z
        .boolean()
        .optional()
        .describe(
          "Whether each keeps the size that its file gives, in rows from x, y, without a size or fill; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const sizes = (["size", "width", "height", "diameter"] as const).filter(
        (key) => args[key] !== undefined,
      );
      if (sizes.length > 1) {
        throw new DocumentError(
          "Give one of size, width, height and diameter.",
        );
      }
      const by = sizes[0];
      const own = args.own_size === true;
      if (own && (by !== undefined || args.fill === true)) {
        throw new DocumentError(
          "Give own_size without a size or fill: each keeps the size of its file.",
        );
      }
      if (args.as_in_file && args.layer !== undefined) {
        throw new DocumentError(
          "Give layer or as_in_file: with as_in_file, the shapes go onto new layers.",
        );
      }
      const fill = args.fill ?? (by === undefined && !own);
      if (!own && fill === (by !== undefined)) {
        throw new DocumentError(
          fill ? "Give a size or fill, not both." : "Give a size, or fill.",
        );
      }
      const files = args.files.map((file) => chatSvg(workspace, file));
      const options = {
        layer: args.layer,
        asInFile: args.as_in_file,
        gap: args.gap,
        margin: args.margin,
        turn: args.turn,
      };
      if (!fill) {
        const size = own
          ? null
          : (args[by as (typeof sizes)[number]] as number);
        const made = await madeFor(workspace, (document) =>
          (workspace.work ?? inlineWork).run("svgFiles", {
            document: leanDocument(document),
            files,
            size,
            options: {
              layer: args.layer,
              asInFile: args.as_in_file,
              x: args.x,
              y: args.y,
              gap: args.gap,
              by: by === "size" ? "longer" : by,
            },
            machines: workspace.machines?.() ?? [],
          }),
        );
        const after = step(workspace, made.label, made.operations);
        return {
          groups: made.groups,
          ...(args.as_in_file ? { layers: made.layers } : {}),
          size,
          turned: 0,
          skipped: made.skipped,
          boxes: drawnBoxes(after, made.groups),
        };
      }
      // The search runs beside the app, which shows each size that it tries; the step
      // comes before the window shows the drawing again.
      const outcome = await fillShown(
        nestingOf(workspace),
        workspace.history,
        files,
        options,
        (look) => workspace.progress?.(look),
        // Found for the drawing as it was, so not made again for another.
        async (filled) => {
          await sourceStep(workspace, () => filled, 1);
        },
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The search for the size ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing came in; import again if the user still wants it.",
        );
      }
      const made = outcome.result;
      return {
        groups: made.groups,
        ...(args.as_in_file ? { layers: made.layers } : {}),
        size: made.size,
        turned: made.turned,
        skipped: made.skipped,
        boxes: drawnBoxes(workspace.history.document, made.groups),
      };
    },
  }),
  tool({
    name: "import_pdf",
    title: "Place a PDF",
    description:
      "Places the drawing of a PDF, or of an Illustrator file .ai with its PDF inside, that the user sent with a message of the chat, by the path that the message names, as vectors rather than a picture: its paths, lines, curves and rectangles with their colours and the widths of their lines, clipped where the PDF clips them, its text as outlines where the PDF holds its font, and its pictures where they lie. Don't read the file yourself and don't draw its paths again: this tool reads it. Each page comes true to size, 1 pt being 25.4/72 mm, unless a size is given: the first onto the plate that the window shows, each further page onto a new plate of its own, where it lies as on the page, or with x, y from the top left corner of its plate. The paths go onto a new layer for each colour, named after the file and the colour, as xTool Studio tells its layers by colour, and those that the PDF draws in dashes, mostly folds, onto one of their own, as solid lines; such a layer does nothing until it gets a process with update_layer. The pictures go onto a new layer that engraves them; with layer, all of it goes onto that one. Returns how many pages the PDF has, each page placed with its plate, its scale and the box of what it draws on the canvas in mm, the layers with their colours and how many objects each took, how many paths and pictures came in, the text without outlines, which stayed out as the PDF doesn't hold its font and which you tell the user, and what else it changed or left out.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the PDF or the .ai, as the message of the chat names it",
        ),
      pages: z
        .array(z.number().int().min(1))
        .min(1)
        .max(MAX_PDF_PAGES)
        .optional()
        .describe(
          "The pages to place, counted from 1; all of them, up to 50, unless given",
        ),
      own_size: z
        .boolean()
        .optional()
        .describe(
          "Whether each page keeps the size that the PDF gives; true unless a size is given",
        ),
      size: mm("The longer side of what each page draws").positive().optional(),
      width: mm("The width of what each page draws, in place of size")
        .positive()
        .optional(),
      height: mm("The height of what each page draws, in place of size")
        .positive()
        .optional(),
      x: mm(
        "The left edge of what each page draws, from the left edge of its plate; where the page puts it unless given",
      ).optional(),
      y: mm(
        "The top edge of what each page draws, from the top edge of its plate; where the page puts it unless given",
      ).optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or name of the layer for all of it; else a new layer for each colour",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      const sizes = (["size", "width", "height"] as const).filter(
        (key) => args[key] !== undefined,
      );
      if (sizes.length > 1) {
        throw new DocumentError("Give one of size, width and height.");
      }
      const by = sizes[0];
      if (args.own_size === true && by !== undefined) {
        throw new DocumentError(
          "Give own_size without a size: each page keeps the size of the PDF.",
        );
      }
      const { name, bytes } = chatFile(workspace, args.file);
      if (!PDF_FILE.test(name) || !isPdf(bytes)) {
        throw new DocumentError(noPdf(name));
      }
      const layer =
        args.layer === undefined
          ? undefined
          : layerNamed(workspace.history.document, args.layer);
      if (layer?.locked) {
        throw new DocumentError(`The layer ${layer.name} is locked.`);
      }
      let read: Awaited<ReturnType<typeof readPdf>>;
      let edit: ReturnType<typeof pdfImportEdit>;
      try {
        read = await readPdf(bytes, args.pages, workspace.work ?? inlineWork);
        edit = await sourceStep(workspace, (document) =>
          pdfImportEdit(
            document,
            read.pages,
            name.replace(PDF_FILE, ""),
            shownPlate(workspace),
            undefined,
            {
              ...(by
                ? {
                    size: {
                      by: by === "size" ? "longer" : by,
                      mm: args[by] as number,
                    },
                  }
                : {}),
              x: args.x,
              y: args.y,
              layer: layer?.id,
            },
          ),
        );
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
      const notes = notesOf(read.pages);
      const placed = new Set(edit.plates.map((each) => each.page));
      const objects = edit.operations.filter(
        (operation) => operation.type === "add-object",
      );
      return {
        pages: read.count,
        placed: edit.plates.map((each) => ({
          page: each.page,
          plate: each.plate + 1,
          scale: each.scale,
          box: each.box,
        })),
        layers: edit.layers,
        paths: objects.filter((operation) => operation.object.kind !== "image")
          .length,
        pictures: objects.filter(
          (operation) => operation.object.kind === "image",
        ).length,
        textWithoutOutlines: notes.loose
          .filter((text) => placed.has(text.page))
          .map((text) => ({
            page: text.page,
            text: text.text,
            x: Math.round(text.x * 100) / 100,
            y: Math.round(text.y * 100) / 100,
            size: Math.round(text.size * 100) / 100,
          })),
        changed: notes.leftOut.map((kind) => PDF_LEFT_OUT[kind]),
        beyondClips: notes.partly,
        pagesLeft: [
          ...edit.pagesLeft,
          ...(args.pages
            ? []
            : Array.from(
                { length: read.count - read.pages.length },
                (_, at) => read.pages.length + at + 1,
              )),
        ],
      };
    },
  }),
  tool({
    name: "read_svg",
    title: "Read an SVG file",
    description: `Reads an SVG file that the user sent with a message of the chat, by the path that the message names, to build on it, change or improve it: its size in mm from its width, height and viewBox, the box of what it draws at that size, how many of each element it has, the colours of the strokes and fills of its shapes with how many shapes each, its groups and layers by name, its texts, what import_svg leaves out, and its markup, all of it in parts of at most ${SVG_PART} characters from \`from\`, with \`next\` for the next part or null at its end, as the Read tool cuts long lines of path data. Place the drawing with import_svg, with own_size to keep its size, rather than writing its paths out again, then change the shapes with the tools.`,
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the SVG file, as the message of the chat names it",
        ),
      from: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "The character that the part of the markup starts at, the next of the answer before; 0 unless given",
        ),
    },
    readOnly: true,
    run: (workspace, args) => {
      const { name, markup } = chatSvg(workspace, args.file);
      try {
        return svgReading(name, markup, args.from);
      } catch (error) {
        throw new DocumentError((error as Error).message);
      }
    },
  }),
  tool({
    name: "import_xs",
    title: "Import an xTool Studio project",
    description:
      "Imports a project of xTool Studio, a file .xs, or of the older xTool Creative Space, a file .xcs, that the user sent with a message of the chat, by the path that the message names; don't read it yourself, as this tool reads it. Its objects come in where xTool Studio draws them, in mm: paths, lines, rectangles, circles, pictures and texts by the outlines of their letters, on a layer for each process with the power, speed and passes of the project, for the C1 with its kiss or die cut and its tool, in their groups, each component of xTool Studio as a group of its parts. Every canvas of the project (a tab of xTool Studio) that holds objects comes onto a plate of its own, in the order of the tabs, named as the canvas is (list_plates, name_plate); never draw a canvas again by hand. Into a document without objects, its layers, its plates and the working area of its machine take the place of the old ones; else its layers go on top, named after the file, its first canvas onto the first plate and each further one onto a new plate after the last, as far as the plates go and none while the drawing has variants. Returns the ids of the new layers, how many objects came in, the plates that the canvases came onto (plate, counted from 1, the name of its canvas and how many objects), and what was left out, such as a text without outlines, a component whose parts the file doesn't hold, a model of a canvas in 3D (a type that ends in _3D), inks of the O1 other than colour on white (INK, RAISED INK), whose objects come in as a plain print, or a canvas that no plate took (CANVAS), which you tell the user.",
    input: {
      file: z
        .string()
        .min(1)
        .describe(
          "The path of the file .xs or .xcs, as the message of the chat names it",
        ),
    },
    readOnly: false,
    run: async (workspace, args) => {
      if (!workspace.attachment) {
        throw new DocumentError(
          "This client can import no files: only the chat of Promptline sends them.",
        );
      }
      const name = args.file.split(/[\\/]/).pop() as string;
      if (!XTOOL_PROJECT.test(name)) {
        throw new DocumentError(
          `${name} is no project of xTool Studio or xTool Creative Space, whose file ends in .xs or .xcs.`,
        );
      }
      const read = await (workspace.work ?? inlineWork).run("readXtool", {
        name,
        bytes: workspace.attachment(args.file),
      });
      const objects = Object.keys(read.document.objects).length;
      if (objects === 0) {
        throw new DocumentError(
          `${name} has no objects that Promptline reads${read.skipped.length > 0 ? `; it left out ${read.skipped.join(", ")}` : ""}.`,
        );
      }
      const edit = await sourceStep(workspace, (document) =>
        xsImportEdit(document, read.document, name.replace(XTOOL_PROJECT, "")),
      );
      return {
        layers: edit.layers,
        objects: edit.plates.reduce((sum, plate) => sum + plate.objects, 0),
        plates: edit.plates,
        skipped: [...read.skipped, ...edit.left],
      };
    },
  }),
];
