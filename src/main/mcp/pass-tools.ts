/**
 * The tools of the print passes of a picture on the O1, as the window's stack of
 * prints has them (pass-stack.ts): list them, add one or a preset, change one, set
 * where it prints by colours sampled at points, brush strokes, holes filled, grown or
 * smoothed, lay the picture onto what the O1 printed before by the scan of the board,
 * and see the prints on the material. Each change is one step of the history, with the
 * agent as its author. And the rule that white on the O1 is a print of its own: a
 * shape filled white there is refused, naming the passes (refusedWhite).
 */
import { z } from "zod";
import { markGroups } from "../../shared/document/align-marks.ts";
import { isO1 } from "../../shared/document/machines.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
  plateArtboard,
  plateAt,
  processOf,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { pictureShare, placedSize } from "../../shared/document/pass-look.ts";
import { colorAt } from "../../shared/document/pass-mask.ts";
import { plateOf } from "../../shared/document/plate-objects.ts";
import { onO1Plate, passPicture } from "../../shared/document/plate-passes.ts";
import {
  type ColorPick,
  FINISHES,
  inkedPass,
  MASK_LIMITS,
  MASK_STARTS,
  MAX_CHOKE,
  MAX_PASS_NAME,
  MAX_PASSES,
  mirrored,
  movedPass,
  newPass,
  PASS_INKS,
  PASS_PRESETS,
  type PassMask,
  PICK_TOLERANCE,
  type PrintPass,
  type PrintPasses,
  passesStep,
  presetPasses,
  printPassesProblem,
  THICKNESS_LIMITS,
  tidyPass,
  withoutPass,
  withPass,
} from "../../shared/document/print-passes.ts";
import type { Pixels } from "../../shared/png.ts";
import { nextOfPlate } from "../device-steps.ts";
import { alignedToScan, pictureDecoder, stepOfPrint } from "../print-passes.ts";
import { inlineWork, type PassSource } from "../work/jobs.ts";
import { stillAsked, stillAsRead } from "./asked.ts";
import type { Tool, ToolImage, Workspace } from "./workspace.ts";

/** What the tools say of the passes: that no O1 printed them yet. */
const EXPERIMENTAL =
  "Print passes are experimental: no real O1 printed them yet, so tell the user to check the first print in xTool Studio.";

/** The texts of the inks, as the tools describe them. */
const INK_WORDS =
  "color (colour alone, nothing white under it), color-white (colour on white, as a picture prints without passes), white (white alone, where its mask is), varnish (clear varnish with a finish), raised-white and raised-varnish (built up in layers to a height), relief (a relief from the depth map of the picture, make_depth_map)";

/** A pass as the tools write it: its print number from 1 and what it has, but what the app measured of its mask. */
function passEntry(pass: PrintPass, at: number) {
  const { covers: _covers, ...shown } = pass;
  return { print: at + 1, ...shown };
}

/** The picture of a call, by its id, its name, or a group that holds one picture. */
function pictureOf(document: Document, ref: string): Picture {
  const named = Object.values(document.objects).filter(
    (object) => object.name === ref,
  );
  const id =
    document.objects[ref] !== undefined || document.groups?.[ref] !== undefined
      ? ref
      : named.length === 1
        ? (named[0] as DrawObject).id
        : Object.values(document.groups ?? {}).find(
            (group) => group.name === ref,
          )?.id;
  if (id === undefined) {
    throw new DocumentError(
      named.length > 1
        ? `${named.length} objects are named ${ref}: name the picture by its id.`
        : `The document has no object ${ref}.`,
    );
  }
  const picture = passPicture(document, id);
  if (!onO1Plate(document, picture)) {
    throw new DocumentError(
      `${picture.name} doesn't lie on a plate of the O1, and print passes are prints of the O1: set the plate's machine to o1, o1-small or o1-rotary first (set_artboard, set_plate_machine), or move the picture onto a plate of the O1.`,
    );
  }
  return picture;
}

/** Commits a step of the agent, as the other tools do. */
function commit(
  workspace: Workspace,
  label: string,
  operations: Operation[],
): Document {
  stillAsked(workspace);
  const document = workspace.history.commit({
    label,
    author: { kind: "agent", client: workspace.client },
    operations,
  });
  workspace.changed(document);
  return document;
}

/** Gives a picture its passes, checked, as one step; the picture after it. */
function givePasses(
  workspace: Workspace,
  picture: Picture,
  passes: PrintPasses | undefined,
): Picture {
  const problem = passes ? printPassesProblem(passes) : null;
  if (problem) {
    throw new DocumentError(`Those passes are wrong: ${problem}.`);
  }
  const after = commit(workspace, "Change the print passes", [
    passesStep(picture, passes),
  ]);
  return after.objects[picture.id] as Picture;
}

/** The pixels of a picture, for its masks; a DocumentError where they can't be read. */
function pixelsOf(workspace: Workspace, src: string, name: string): Pixels {
  const pixels = (workspace.decodePicture ?? pictureDecoder())(src);
  if (!pixels) {
    throw new DocumentError(
      `The picture ${name} can't be read here: only the window of Promptline reads a JPEG.`,
    );
  }
  return pixels;
}

/**
 * A picture as the thread of the work reads it: a PNG unread, which the thread reads,
 * any other read here; null where it can't be.
 */
function sourceOf(workspace: Workspace, src: string): PassSource | null {
  const decode = workspace.decodePicture ?? pictureDecoder();
  return (decode.source ?? decode)(src);
}

/**
 * The shares of each picture, kept while the picture is the same, as its pixels, its
 * size and its masks are all in it: list_print_passes decoded every picture again for
 * every call, 1.5 s of the main process at L.
 */
const shares = new WeakMap<Picture, Promise<(number | null)[]>>();

/**
 * The share of the picture, in %, that each pass prints on, measured in the thread of
 * the work on its small copy.
 */
function printedShares(
  workspace: Workspace,
  picture: Picture,
): Promise<(number | null)[]> {
  const kept = shares.get(picture);
  if (kept) {
    return kept;
  }
  const passes = picture.passes?.passes ?? [];
  const source = sourceOf(workspace, picture.src);
  if (!source) {
    // Not kept, as a client that reads the picture measures it.
    return Promise.resolve(passes.map(() => null));
  }
  const measured = (workspace.work ?? inlineWork).run("passShares", {
    pixels: source,
    size: placedSize(picture),
    masks: passes.map((pass) => pass.mask),
  });
  shares.set(picture, measured);
  // One that failed is measured again next time.
  measured.catch(() => shares.delete(picture));
  return measured;
}

/**
 * The stack of a picture as the tools say it, with the share each pass prints on, and
 * on a plate that several devices make the step of each print, which
 * open_step_in_xtool opens.
 */
async function stackEntry(workspace: Workspace, picture: Picture) {
  const shares = await printedShares(workspace, picture);
  const document = workspace.history.document;
  const plate = plateOf(document, picture.id);
  const several = nextOfPlate(document, plate) !== null;
  return {
    id: picture.id,
    name: picture.name,
    mirror: picture.passes?.mirror === true,
    passes: (picture.passes?.passes ?? []).map((pass, at) => {
      const step = several ? stepOfPrint(document, plate, at) : null;
      return {
        ...passEntry(pass, at),
        ...(shares[at] === null ? {} : { printsOnPercent: shares[at] }),
        ...(step ? { step: step.at + 1 } : {}),
      };
    }),
  };
}

/** The number of a print of a call, counted from 1, within the passes. */
function printAt(picture: Picture, print: number): number {
  const count = picture.passes?.passes.length ?? 0;
  if (print > count) {
    throw new DocumentError(
      count === 0
        ? `${picture.name} has no print passes yet: add_print_pass first.`
        : `${picture.name} has ${count} print pass(es), so there is no print ${print}.`,
    );
  }
  return print - 1;
}

const idInput = z
  .string()
  .min(1)
  .describe(
    "The picture on a plate of the O1, by its id or its name, or a group that holds one picture",
  );
const printInput = z
  .number()
  .int()
  .min(1)
  .max(MAX_PASSES)
  .describe("The print, counted from 1, as list_print_passes numbers them");
const pointsInput = z
  .array(z.tuple([z.number(), z.number()]))
  .min(1)
  .max(64);

/** Whether a fill is white, as a shape that would print white on the O1. */
function isWhite(fill: string | null | undefined): boolean {
  // The document takes a fill as #rrggbb in small letters alone.
  return fill === "#ffffff";
}

/**
 * Why a step is refused that fills a shape white where the O1 prints it, as white goes
 * onto a picture as a print of its own there; null for one that doesn't. The white
 * under an alignment mark, as xTool Studio's marks have it, is part of the mark.
 */
export function refusedWhite(
  document: Document,
  operations: readonly Operation[],
): string | null {
  const whitened = operations.flatMap((operation) =>
    operation.type === "add-object" &&
    operation.object.kind !== "image" &&
    isWhite(operation.object.style.fill)
      ? [operation.object.id]
      : operation.type === "update-object" &&
          isWhite(
            (operation.patch as { style?: { fill?: string | null } }).style
              ?.fill,
          )
        ? [operation.id]
        : [],
  );
  if (whitened.length === 0) {
    return null;
  }
  const after = applyAll(document, operations as Operation[]).document;
  const marks = new Set(markGroups(after).flatMap((group) => group.objects));
  const printed = whitened.filter((id) => {
    const object = after.objects[id];
    if (!object || object.kind === "image" || marks.has(id)) {
      return false;
    }
    const [, , , , e, f] = object.transform;
    return (
      isO1(plateArtboard(after, plateAt(after, e, f)).machine) &&
      processOf(after, id) === "print-and-cut"
    );
  });
  return printed.length === 0
    ? null
    : "The O1 prints a shape filled white as an outline, and white goes onto a picture as a print of its own: give the picture print passes instead, such as add_print_pass with the ink white and set_pass_mask to say where it prints, or the preset acrylic for a picture printed from behind. A white background of colour is color-white, the ink that a picture prints with anyway.";
}

export const PASS_TOOLS: readonly Tool[] = [
  {
    name: "list_print_passes",
    title: "List the print passes of pictures on the O1",
    description: `Lists the print passes of the pictures on plates of the O1, or of one picture: each pass is a print of its own on the same object at the same place, "Print 1, Print 2 …", in the order that the O1 prints them, with its ink, its mask (where it prints, as a recipe on the picture's own pixels), on how many % of the picture it prints, and on a plate that several devices make, such as a print that the X1 cuts out after, the step of each print, which open_step_in_xtool opens. A picture without passes prints once, colour on white. ${EXPERIMENTAL}`,
    input: { id: idInput.optional() },
    readOnly: true,
    run: async (workspace: Workspace, { id }: { id?: string }) => {
      const document = workspace.history.document;
      const pictures = id
        ? [pictureOf(document, id)]
        : Object.values(document.objects).filter(
            (object): object is Picture =>
              object.kind === "image" &&
              object.passes !== undefined &&
              onO1Plate(document, object),
          );
      return {
        pictures: await Promise.all(
          pictures.map((picture) => stackEntry(workspace, picture)),
        ),
        note: EXPERIMENTAL,
      };
    },
  },
  {
    name: "add_print_pass",
    title: "Add a print pass to a picture on the O1",
    description: `Adds a print of the picture on the O1, on the same object at the same place as its others, all made from the one picture, so that they lie exactly on each other; or gives it the passes of a preset, replacing those it had: acrylic (printed from behind on clear acrylic, as a night light: Print 1 colour mirrored, nothing white under it; Print 2 white, mirrored too, where the picture isn't paper white, its small holes filled and its white 0.2 mm smaller; then take the sky and the water off the white with set_pass_mask take_off), color-white-color (colour, white, colour, for clear material seen from both sides), transfer (a UV-DTF sticker: colour on white, then glossy varnish), transfer-gold (a UV-DTF sticker with gold foil: colour on white, then the varnish that the foil sticks to, where set_pass_mask take_on says). Inks: ${INK_WORDS}. White and varnish start on what isn't paper white, colour on all of the picture. Never draw white shapes for white on the O1, and never trace a picture to make the white of it: the passes do it on the picture's own pixels. Then set where each prints with set_pass_mask, check with list_print_passes or preview_print_passes, and open each print with open_in_xtool print, or on a plate that several devices make, where each print is a step of its own, with open_step_in_xtool. ${EXPERIMENTAL}`,
    input: {
      id: idInput,
      preset: z
        .enum(PASS_PRESETS)
        .optional()
        .describe("A preset, which replaces the passes the picture had"),
      ink: z
        .enum(PASS_INKS)
        .optional()
        .describe("The ink of a pass to add, without a preset"),
      at: printInput
        .optional()
        .describe("Where the new pass goes, counted from 1; last without it"),
      name: z
        .string()
        .trim()
        .min(1)
        .max(MAX_PASS_NAME)
        .optional()
        .describe("A name of the pass, which its file in xTool Studio takes"),
    },
    readOnly: false,
    run: async (
      workspace: Workspace,
      {
        id,
        preset,
        ink,
        at,
        name,
      }: {
        id: string;
        preset?: (typeof PASS_PRESETS)[number];
        ink?: (typeof PASS_INKS)[number];
        at?: number;
        name?: string;
      },
    ) => {
      const picture = pictureOf(workspace.history.document, id);
      if ((preset === undefined) === (ink === undefined)) {
        throw new DocumentError(
          "Give either a preset, which replaces the passes, or the ink of one pass to add.",
        );
      }
      let passes: PrintPasses;
      if (preset) {
        passes = presetPasses(preset);
      } else {
        const list = [...(picture.passes?.passes ?? [])];
        if (list.length >= MAX_PASSES) {
          throw new DocumentError(
            `${picture.name} has ${MAX_PASSES} passes, as many as a picture takes.`,
          );
        }
        const pass = {
          ...newPass(ink as PrintPass["ink"]),
          ...(name ? { name } : {}),
        };
        list.splice(
          Math.min(at ?? list.length + 1, list.length + 1) - 1,
          0,
          pass,
        );
        passes = { ...(picture.passes ?? {}), passes: list };
      }
      return {
        ...(await stackEntry(
          workspace,
          givePasses(workspace, picture, passes),
        )),
        note: EXPERIMENTAL,
      };
    },
  },
  {
    name: "update_print_pass",
    title: "Change a print pass of a picture on the O1",
    description: `Changes a print pass of a picture on the O1: its ink (${INK_WORDS}), its name, whether it is hidden (a hidden pass prints in none), the finish of varnish (gloss, matte, or gold, the varnish that gold foil sticks to; gold not raised), how much smaller its white is (choke, 0 to ${MAX_CHOKE} mm, for white that mustn't show at the edge of the colour, 0.1 to 0.3 mm), how high raised ink and a relief build up (thickness, ${THICKNESS_LIMITS[0]} to ${THICKNESS_LIMITS[1]} mm), its place in the order (move_to), or removes it. mirror mirrors all passes of the picture, as for printing on the back of clear material; it needs no print. ${EXPERIMENTAL}`,
    input: {
      id: idInput,
      print: printInput.optional(),
      ink: z.enum(PASS_INKS).optional(),
      name: z
        .string()
        .trim()
        .max(MAX_PASS_NAME)
        .nullable()
        .optional()
        .describe("A name of the pass; null or empty for none"),
      hidden: z.boolean().optional(),
      finish: z.enum(FINISHES).optional(),
      choke: z.number().min(0).max(MAX_CHOKE).optional(),
      thickness: z
        .number()
        .min(THICKNESS_LIMITS[0])
        .max(THICKNESS_LIMITS[1])
        .optional(),
      move_to: printInput.optional(),
      remove: z.boolean().optional(),
      mirror: z.boolean().optional(),
    },
    readOnly: false,
    run: async (
      workspace: Workspace,
      input: {
        id: string;
        print?: number;
        ink?: PrintPass["ink"];
        name?: string | null;
        hidden?: boolean;
        finish?: PrintPass["finish"] & string;
        choke?: number;
        thickness?: number;
        move_to?: number;
        remove?: boolean;
        mirror?: boolean;
      },
    ) => {
      const picture = pictureOf(workspace.history.document, input.id);
      let passes = picture.passes;
      if (!passes) {
        throw new DocumentError(
          `${picture.name} has no print passes yet: add_print_pass first.`,
        );
      }
      if (input.mirror !== undefined) {
        passes = mirrored(passes, input.mirror);
      }
      const changes = [
        input.ink,
        input.name,
        input.hidden,
        input.finish,
        input.choke,
        input.thickness,
        input.move_to,
        input.remove,
      ].some((each) => each !== undefined);
      if (changes && input.print === undefined) {
        throw new DocumentError("Name the print to change, counted from 1.");
      }
      if (input.print !== undefined) {
        const at = printAt(picture, input.print);
        if (input.remove) {
          const left = withoutPass(passes, at);
          const after = givePasses(workspace, picture, left);
          return left
            ? stackEntry(workspace, after)
            : {
                ...(await stackEntry(workspace, after)),
                note: `${picture.name} has no passes now and prints once, colour on white.`,
              };
        }
        passes = withPass(passes, at, (pass) => {
          const inked = input.ink ? inkedPass(pass, input.ink) : pass;
          return tidyPass({
            ...inked,
            name:
              input.name === undefined ? inked.name : input.name || undefined,
            hidden:
              input.hidden === undefined
                ? inked.hidden
                : input.hidden || undefined,
            finish: input.finish ?? inked.finish,
            choke:
              input.choke === undefined
                ? inked.choke
                : input.choke || undefined,
            thickness: input.thickness ?? inked.thickness,
          });
        });
        if (input.move_to !== undefined) {
          passes = movedPass(
            passes,
            at,
            Math.min(input.move_to, passes.passes.length) - 1,
          );
        }
      }
      return stackEntry(workspace, givePasses(workspace, picture, passes));
    },
  },
  {
    name: "set_pass_mask",
    title: "Set where a print pass prints",
    description: `Sets where a print pass of a picture on the O1 prints, as a recipe on the picture's own pixels, made in this order: start (all: the picture where it isn't clear; printed: where it is neither clear nor paper white, threshold from 0 to 255 how far from white still counts as paper; none: nothing, for take_on to add to), the colours sampled at points of the canvas in mm taken off (take_off) or added (take_on), as a magic wand: tolerance in % of RGB (${PICK_TOLERANCE} unless given), connected (true unless given: only the area that the point reaches without a gap; false: that colour all over the picture), invert, the holes up to fill_holes mm² filled (such as the light middles of stars that a pick left out), the specks up to specks mm² taken away, grown by grow mm (less than 0 shrinks), its edge smoothed over smooth mm, and last the brush strokes, each points in mm on the canvas with a width, kept (painted onto the mask) or not (taken off). clear starts the mask afresh before the rest. Picks and strokes add to those the mask has. Sample a colour where the picture shows only it, such as in the middle of the sky; check what the mask became with printsOnPercent, preview_print_passes or the window, whose canvas shows the mask of the pass being edited. ${EXPERIMENTAL}`,
    input: {
      id: idInput,
      print: printInput,
      clear: z.boolean().optional(),
      start: z.enum(MASK_STARTS).optional(),
      threshold: z.number().int().min(0).max(255).optional(),
      take_off: pointsInput
        .optional()
        .describe(
          "Points of the canvas in mm whose colour the pass doesn't print on",
        ),
      take_on: pointsInput
        .optional()
        .describe("Points of the canvas in mm whose colour the pass prints on"),
      tolerance: z.number().min(0).max(100).optional(),
      connected: z.boolean().optional(),
      invert: z.boolean().optional(),
      fill_holes: z.number().min(0).max(MASK_LIMITS.area[1]).optional(),
      specks: z.number().min(0).max(MASK_LIMITS.area[1]).optional(),
      grow: z
        .number()
        .min(MASK_LIMITS.grow[0])
        .max(MASK_LIMITS.grow[1])
        .optional(),
      smooth: z.number().min(0).max(MASK_LIMITS.smooth[1]).optional(),
      strokes: z
        .array(
          z.object({
            points: z
              .array(z.tuple([z.number(), z.number()]))
              .min(1)
              .max(500),
            width: z
              .number()
              .min(MASK_LIMITS.brush[0])
              .max(MASK_LIMITS.brush[1]),
            keep: z.boolean(),
          }),
        )
        .max(50)
        .optional(),
    },
    readOnly: false,
    run: async (
      workspace: Workspace,
      input: {
        id: string;
        print: number;
        clear?: boolean;
        start?: PassMask["start"];
        threshold?: number;
        take_off?: [number, number][];
        take_on?: [number, number][];
        tolerance?: number;
        connected?: boolean;
        invert?: boolean;
        fill_holes?: number;
        specks?: number;
        grow?: number;
        smooth?: number;
        strokes?: {
          points: [number, number][];
          width: number;
          keep: boolean;
        }[];
      },
    ) => {
      const picture = pictureOf(workspace.history.document, input.id);
      const at = printAt(picture, input.print);
      const passes = picture.passes as PrintPasses;
      const pass = passes.passes[at] as PrintPass;
      const share = (point: [number, number]) => {
        const found = pictureShare(picture, false, point);
        if (!found) {
          throw new DocumentError(
            `The point ${point[0]}, ${point[1]} mm lies outside ${picture.name}: give points of the canvas on the picture.`,
          );
        }
        return found;
      };
      const sampled = [
        ...(input.take_off ?? []).map((point) => ({ point, keep: false })),
        ...(input.take_on ?? []).map((point) => ({ point, keep: true })),
      ];
      const pixels =
        sampled.length > 0
          ? pixelsOf(workspace, picture.src, picture.name)
          : null;
      const picks: ColorPick[] = sampled.map(({ point, keep }) => {
        const [x, y] = share(point);
        const color = colorAt(pixels as Pixels, x, y);
        if (!color) {
          throw new DocumentError(
            `The picture is clear at ${point[0]}, ${point[1]} mm, so it has no colour to pick there.`,
          );
        }
        return {
          x: Math.round(x * 10_000) / 10_000,
          y: Math.round(y * 10_000) / 10_000,
          color,
          tolerance: input.tolerance ?? PICK_TOLERANCE,
          connected: input.connected ?? true,
          keep,
        };
      });
      const strokes = (input.strokes ?? []).map((stroke) => ({
        points: stroke.points.map(share),
        width: stroke.width,
        keep: stroke.keep,
      }));
      const base = input.clear ? newPass(pass.ink).mask : pass.mask;
      const value = <T>(given: T | undefined, had: T | undefined) =>
        given === undefined ? had : given || undefined;
      const mask = Object.fromEntries(
        Object.entries({
          ...base,
          start: input.start ?? base.start,
          threshold: input.threshold ?? base.threshold,
          picks: [...(base.picks ?? []), ...picks],
          strokes: [...(base.strokes ?? []), ...strokes],
          invert: value(input.invert, base.invert),
          fillHoles: value(input.fill_holes, base.fillHoles),
          specks: value(input.specks, base.specks),
          grow: value(input.grow, base.grow),
          smooth: value(input.smooth, base.smooth),
        }).filter(
          ([, each]) =>
            each !== undefined && !(Array.isArray(each) && each.length === 0),
        ),
      ) as unknown as PassMask;
      const after = givePasses(
        workspace,
        picture,
        withPass(passes, at, (each) => ({ ...each, mask })),
      );
      return { ...(await stackEntry(workspace, after)), note: EXPERIMENTAL };
    },
  },
  {
    name: "align_print_to_scan",
    title: "Lay a picture onto its print on the scan",
    description:
      "Lays a picture with print passes onto what the O1 printed of it before, as the scan of the board shows it (fetch_o1_scan, with start where the print is fresh): turns it by up to 3° and moves it by up to 12 mm until its edges lie on those of the print, so that the next print lands on the first, and says by how much, with the residual: how far parts of it still lie from the print, in mm. One step; undo takes it back. Refused where the board has no scan, or where the scan shows nothing like the picture near where it lies.",
    input: { id: idInput },
    readOnly: false,
    run: async (workspace: Workspace, { id }: { id: string }) => {
      const document = workspace.history.document;
      const picture = pictureOf(document, id);
      const found = await alignedToScan(
        document,
        picture,
        workspace.decodePicture ?? pictureDecoder(),
        workspace.work ?? inlineWork,
      );
      stillAsRead(workspace, document, [picture.id]);
      if ("problem" in found) {
        throw new DocumentError(
          found.problem === "scan"
            ? "The board has no scan of the O1 under the drawing: fetch_o1_scan first, with start where the user just printed."
            : found.problem === "unreadable"
              ? `The picture ${picture.name} or the scan can't be read here: only the window of Promptline reads a JPEG.`
              : `The scan shows nothing like ${picture.name} near where it lies: check that the print lies under it, within 12 mm and 3°, and that the scan is of the print.`,
        );
      }
      commit(workspace, "Align to the print", [
        {
          type: "update-object",
          id: picture.id,
          patch: { transform: found.transform },
        },
      ]);
      return {
        moved: [found.dx, found.dy],
        turned: found.turn,
        residual: found.residual,
        likeness: found.likeness,
        note: `${picture.name} lies on its print now: moved ${found.dx}, ${found.dy} mm and turned ${found.turn}°; parts of it lie ${found.residual} mm from the print at most on average. ${EXPERIMENTAL}`,
      };
    },
  },
  {
    name: "preview_print_passes",
    title: "See the print passes on the material",
    description:
      "Shows how the prints of a picture with passes look on the material of the board's scan, all of them in their order, as the window's On material does: the colour of UV ink is clear and darkens what lies under it, white covers it, varnish shines a little and gold is gold. white false shows them without the white, as on clear material seen without its white. Without a scan, on grey. A picture of at most 1024 pixels, for checking masks.",
    input: {
      id: idInput,
      white: z.boolean().optional(),
    },
    readOnly: true,
    run: async (
      workspace: Workspace,
      { id, white }: { id: string; white?: boolean },
    ): Promise<ToolImage> => {
      const document = workspace.history.document;
      const picture = pictureOf(document, id);
      const passes = picture.passes;
      if (!passes) {
        throw new DocumentError(
          `${picture.name} has no print passes yet: add_print_pass first.`,
        );
      }
      const source = sourceOf(workspace, picture.src);
      const size = placedSize(picture);
      const photo = document.bed?.photo;
      // The picture, the scan under it and the prints, made in the thread of the work.
      const made =
        source &&
        (await (workspace.work ?? inlineWork).run("passPreview", {
          pixels: source,
          scan:
            photo?.camera === "board" ? sourceOf(workspace, photo.src) : null,
          box: photo
            ? {
                x: photo.x,
                y: photo.y,
                width: photo.width,
                height: photo.height,
              }
            : null,
          picture: {
            transform: picture.transform,
            width: picture.width,
            height: picture.height,
          },
          size,
          prints: passes.passes
            .filter((pass) => !pass.hidden)
            .map((pass) => ({
              ink: pass.ink,
              finish: pass.finish,
              mask: pass.mask,
            })),
          mirror: passes.mirror === true,
          white: white !== false,
        }));
      if (!made) {
        throw new DocumentError(
          `The picture ${picture.name} can't be read here: only the window of Promptline reads a JPEG.`,
        );
      }
      const shown = passes.passes.filter((pass) => !pass.hidden).length;
      return {
        image: made.png,
        text: `${picture.name}, its ${shown} print(s) ${white === false ? "without" : "with"} the white, ${made.onScan ? "on the scan of the board" : "on grey, as the board has no scan"}, ${made.width} × ${made.height} pixels for ${Math.round(size.width)} × ${Math.round(size.height)} mm. ${EXPERIMENTAL}`,
      };
    },
  },
] as unknown as readonly Tool[];
