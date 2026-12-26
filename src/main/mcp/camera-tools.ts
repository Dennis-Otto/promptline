/**
 * The tools that work with the photo of the bed: its zones, the prints cut after it, the
 * marks, the camera's alignment, the height of the material and the live view.
 */

import { z } from "zod";
import { blanksOnBed } from "../../shared/camera/blank-bed.ts";
import { boardColour } from "../../shared/camera/board.ts";
import { testCrossEdit } from "../../shared/camera/cross.ts";
import type { OnBed } from "../../shared/camera/found.ts";
import type { Rgba } from "../../shared/camera/lens.ts";
import {
  CUT_MARGIN,
  MAX_CUT_MARGIN,
  PHOTO_CUT_NAMES,
  type PrintKinds,
  SCAN_CUT_NAMES,
  scanCutEdit,
} from "../../shared/camera/scan-cut.ts";
import {
  type MarkGroup,
  markGroups,
  marksEdit,
  marksOn,
  removeMarksEdit,
} from "../../shared/document/align-marks.ts";
import {
  BED_CAMERAS,
  type Bed,
  type BedPhoto,
  type Point as BedPoint,
  bedFound,
  bedOnPlate,
  MAX_HEIGHTS,
  MEASURE_LABEL,
  meanHeight,
  movedLoops,
  photographedBed,
  photoRemoval,
} from "../../shared/document/bed.ts";
import { noHoldersEdit } from "../../shared/document/bed-shapes.ts";
import {
  isO1,
  MACHINES,
  type Machine,
} from "../../shared/document/machines.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  plateAt,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import type { LiveState } from "../../shared/live.ts";
import {
  alignToMarks,
  cutterOf,
  type MarksAligned,
} from "../align-to-marks.ts";
import type { MatScan } from "../c1/cutter.ts";
import { boardCutEdit } from "../o1/ipc.ts";
import { blanksHere } from "../o1/printer.ts";
import { isX1Photo } from "../photo-cut.ts";
import { freeZoneOf, loopsOf } from "../scan-work.ts";
import { inlineWork } from "../work/jobs.ts";
import { DEFAULT_THICKNESS } from "../x1/ipc.ts";
import { bedLaser, bedSummary, pairedLaser } from "./bed-help.ts";
import {
  drawingThickness,
  neededThickness,
  thicknessGiven,
} from "./material-help.ts";
import {
  mm,
  plateInput,
  plateNamed,
  shownPlate,
  showPlateIn,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * What cut_scan cuts on unless told: the photo of the X1 under the drawing where there
 * is one, the O1's scan where the drawing is the O1's board or a scan of it lies under
 * it, else the C1's last scan, as before there were others.
 */
function cutSource(document: Document): "c1" | "o1" | "photo" {
  const camera = document.bed?.photo?.camera;
  if (isX1Photo(camera)) {
    return "photo";
  }
  return camera === "board" || isO1(document.artboard.machine) ? "o1" : "c1";
}

/** Why align_to_marks moved nothing, as the agent reads it. */
export function marksRefusal(
  outcome: Exclude<MarksAligned, { result: "aligned" }>,
  plate: number,
): string {
  const device =
    "device" in outcome ? (outcome.device === "x1" ? "X1" : "C1") : "";
  switch (outcome.result) {
    case "no-marks":
      return "The drawing has no alignment marks, so nothing moved: cut_scan cuts around what is printed instead. Marks come with open_in_xtool on the O1's plate, or add_alignment_marks, before the O1 prints.";
    case "not-cutter":
      return `Plate ${plate + 1} is for the ${outcome.machine ?? "machine of its artboard"}, not the O1, the X1 or the C1: show_plate the plate whose print the X1 or the C1 cuts, or name it, or set_plate_machine.`;
    case "no-device":
      return `The ${device} isn't paired, and no photo or scan of it lies under plate ${plate + 1}: the user pairs it in the window first.`;
    case "no-photo":
      return `No photo or scan of the ${device} lies under plate ${plate + 1}${device === "X1" ? ": take one with capture_bed" : ": fetch one with fetch_c1_scan"}, or leave under out.`;
    case "missing":
      return `Only ${outcome.found} of the 3 marks were found on the ${device === "X1" ? "photo" : "scan"}, where ${outcome.candidates} place(s) looked like a mark: ask the user to check that all three lie on the material, uncovered and well lit, then try again. Nothing moved.`;
    case "several":
      return `The marks of ${outcome.groups.length} designs were found (groups ${outcome.groups.join(", ")}): name one with group. Nothing moved.`;
    case "scale":
      return `The marks lie ${Math.round(Math.abs(outcome.scale - 1) * 1000) / 10} % farther apart or closer than drawn, more than 1 %: the print, the thickness or the material doesn't match. Nothing moved.`;
    case "residual":
      return `The marks don't lie as drawn: ${outcome.error} mm off, more than ${outcome.limit} mm. Nothing moved.`;
  }
}

/** What live_view says of each state of the live video. */
const LIVE_SAYS: Record<LiveState, string> = {
  off: "The live view is off.",
  starting:
    "The live video is starting on the canvas; the user sees it in a moment.",
  live: "The live video runs on the canvas, for the user to watch.",
  paused:
    "The live video pauses while the X1 takes a photo or measures, and goes on afterwards.",
  elsewhere:
    "The X1 shows its live video elsewhere now, such as in Home Assistant or xTool Studio: the user closes it there and tries again in the window.",
  unavailable:
    "The live video isn't available: the X1 is off, not connected or not paired.",
};

/**
 * The bed in short, as set_bed_photo answers: the photo, what the canvas shows, whether
 * the project keeps it and its plate, and how much was found, without the outlines,
 * which read_bed gives; with them, the answer of a toggle took 55 kB.
 */
function bedBrief(workspace: Workspace) {
  const { photo, shown, found, kept, plate, zone, pieces, holders } =
    bedSummary(workspace);
  return {
    photo,
    shown,
    found,
    kept,
    plate,
    zone: zone ? { area: zone.area, outlines: zone.outlines.length } : null,
    pieces: pieces.length,
    holders: holders.length,
    keptFree: holders.filter((holder) => holder.keptFree).length,
    outlines:
      "read_bed gives the outlines of the zone, the pieces and the holders",
  };
}

/**
 * What the photo or the scan under the drawing shows, found again from its pixels: on a
 * scan of the O1's board, its blanks exactly; else as foundAgain finds it, in the thread
 * of the work, as material with many prints takes a second and more. Null where its
 * pixels can't be read.
 */
async function foundOnBed(
  workspace: Workspace,
  photo: BedPhoto,
  pixels: (src: string) => Rgba | null,
): Promise<OnBed | null> {
  const image = pixels(photo.src);
  if (!image) {
    return null;
  }
  if (photo.camera !== "board") {
    const { width, height } = MACHINES[0] as Machine;
    return (workspace.work ?? inlineWork).run("foundAgain", {
      photo: { ...photo, src: "" },
      image,
      reach: { width, height },
    });
  }
  const scale = image.width / photo.width;
  const { printer } = workspace;
  const found = await (printer?.blanks?.bind(printer) ?? blanksHere)({
    photo: image,
    scale,
    board: boardColour(image, scale),
  });
  return blanksOnBed(found, photo, [photo.x, photo.y]);
}

/**
 * Sets the zone to the free sheet on the scan of the C1 under the drawing, less a margin
 * in mm, found in the thread of the work, as one step.
 */
async function freeOnScan(workspace: Workspace, margin: number) {
  const { cutter, history } = workspace;
  const { bed: before } = history.document;
  const free = cutter
    ? await freeZoneOf(
        workspace.work ?? inlineWork,
        before,
        (src) => cutter.picture(src),
        margin,
      )
    : null;
  // The bed as it is by now, while the scan looked at still lies there.
  const { bed } = history.document;
  if (!(free && bed && bed.photo === before?.photo)) {
    throw new DocumentError(
      "The drawing has no scan of the C1 under it: fetch_c1_scan fetches the last one.",
    );
  }
  if (free.length === 0) {
    throw new DocumentError(
      "No free sheet of the colour of the sheet is left on the scan, the margin taken off.",
    );
  }
  const { zoneBy: _zoneBy, ...found } = bed;
  step(workspace, "Find the free material", [
    { type: "set-bed", bed: { ...found, zone: free } },
  ]);
  return bedSummary(workspace);
}

/**
 * The material, its pieces and its holders found again on the photo or the scan under
 * the drawing, as one step; the bed after it.
 */
async function materialFoundAgain(
  workspace: Workspace,
): Promise<ReturnType<typeof bedSummary>> {
  const photo = workspace.history.document.bed?.photo;
  // The codec of the window reads the photo, which the C1's link shares.
  const cutter = workspace.cutter;
  const again =
    photo && cutter
      ? await foundOnBed(workspace, photo, (src) => cutter.picture(src))
      : null;
  if (!again) {
    throw new DocumentError(
      "The drawing has no photo of the bed under it that Promptline reads: capture_bed takes one.",
    );
  }
  // The bed as it is by now, while the photo looked at still lies there.
  const { bed: now } = workspace.history.document;
  if (!(now && now.photo === photo)) {
    throw new DocumentError(
      "The photo under the drawing changed while its material was looked for: try again.",
    );
  }
  const {
    zone: _zone,
    zoneBy: _zoneBy,
    pieces: _pieces,
    holders: _holders,
    unsure: _unsure,
    ...bed
  } = now;
  step(workspace, "Find the material on the photo", [
    {
      type: "set-bed",
      bed: {
        ...bed,
        ...(again.zone.length > 0 ? { zone: again.zone } : {}),
        ...(again.outlines.pieces.length > 0
          ? { pieces: again.outlines.pieces }
          : {}),
        ...(again.outlines.holders.length > 0
          ? { holders: again.outlines.holders }
          : {}),
        ...(again.outlines.unsure ? { unsure: again.outlines.unsure } : {}),
      },
    },
  ]);
  return bedSummary(workspace);
}

export const CAMERA_TOOLS: readonly Tool[] = [
  tool({
    name: "set_material_zone",
    title: "Set where the material lies",
    description:
      "Sets the zone on the bed where objects belong, as one step: rectangles of material, each less a margin (3 mm unless given), and outlines in mm on the canvas that are the zone themselves, holes inside the outlines that hold them, all on one plate, which the zone and the photo of the bed then lie under; or clears it. For material that the photo didn't find, such as clear acrylic, as the user says where it lies, or to correct the zone found: a zone set so stays with the next photos, while it lies on the pieces that they find or where they find none, and the check goes by it, so that nothing on the sheet is reported as off the material again. not_holders takes away what the photo took for a holder and is none, such as the edge of the bed, with the areas kept free round it. With find, the material is found again on the photo under the drawing as capture_bed finds it, piece by piece and with the holders. With scan, the zone is what of a sheet used before is still free on the scan of the C1 under the drawing: the sheet less the margin from its edges, from the holes of earlier cuts and from anything printed or cut on it, so that the rest of a sheet is used. nest_objects then places parts inside it.",
    input: {
      rectangles: z
        .array(
          z.object({
            x: mm("Its left edge"),
            y: mm("Its top edge"),
            width: mm("Its width").positive(),
            height: mm("Its height").positive(),
          }),
        )
        .max(50)
        .optional()
        .describe("Sheets of material, each less the margin"),
      outlines: z
        .array(
          z
            .array(z.tuple([z.number(), z.number()]))
            .min(3)
            .max(5000),
        )
        .max(100)
        .optional()
        .describe(
          "Closed outlines of points [x, y] in mm that are the zone, holes inside those that hold them",
        ),
      margin: z
        .number()
        .min(0)
        .max(50)
        .optional()
        .describe(
          "The margin kept from each rectangle's edges in mm, 3 unless given",
        ),
      clear: z.boolean().optional().describe("Takes the zone away"),
      not_holders: z
        .array(z.number().int().min(1))
        .min(1)
        .optional()
        .describe(
          "The numbers of holders, as read_bed lists them, that are none, as the user says or the photo shows",
        ),
      scan: z
        .boolean()
        .optional()
        .describe(
          "Finds the free sheet on the scan of the C1 under the drawing, less the margin",
        ),
      find: z
        .boolean()
        .optional()
        .describe(
          "Finds the material, its pieces and its holders again on the photo of the bed under the drawing, such as one that set_bed_photo kept from an older project",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      { rectangles, outlines, margin, clear, scan, find, not_holders: wrong },
    ) => {
      if (find) {
        return materialFoundAgain(workspace);
      }
      if (wrong) {
        const edit = noHoldersEdit(workspace.history.document, wrong);
        step(workspace, edit.label, edit.operations);
        if (!(rectangles || outlines || clear || scan)) {
          return bedSummary(workspace);
        }
      }
      const bed: Bed = workspace.history.document.bed ?? {
        shown: true,
        kept: false,
      };
      const { zone: _zone, zoneBy: _zoneBy, ...rest } = bed;
      if (clear) {
        step(workspace, "Clear the material zone", [
          { type: "set-bed", bed: rest },
        ]);
        return bedSummary(workspace);
      }
      const by = margin ?? 3;
      if (scan) {
        return freeOnScan(workspace, by);
      }
      const fits = ({ width, height }: { width: number; height: number }) =>
        width > 2 * by && height > 2 * by;
      // Nothing is left of one as narrow as twice the margin, which the answer says.
      const narrow = (rectangles ?? []).flatMap((each, at) =>
        fits(each) ? [] : [at + 1],
      );
      const zone: BedPoint[][] = [
        ...(rectangles ?? [])
          .filter(fits)
          .map(({ x, y, width, height }): BedPoint[] => [
            [x + by, y + by],
            [x + width - by, y + by],
            [x + width - by, y + height - by],
            [x + by, y + height - by],
          ]),
        ...(outlines ?? []),
      ];
      if (zone.length === 0) {
        throw new DocumentError(
          "Give rectangles wider and taller than twice the margin, or outlines, or clear, find or scan.",
        );
      }
      // In mm on the canvas: the zone goes under the plate of its first point, with
      // the photo, in mm on that plate's artboard.
      const document = workspace.history.document;
      const [first] = zone[0] as BedPoint[];
      const plate = plateAt(
        document,
        (first as BedPoint)[0],
        (first as BedPoint)[1],
      );
      step(workspace, "Set the material zone", [
        {
          type: "set-bed",
          bed: bedOnPlate(
            {
              ...rest,
              zone: movedLoops(
                zone,
                -plateLeft(document, plate),
                -plateTop(document, plate),
              ),
              zoneBy: "user",
            },
            plate,
          ),
        },
      ]);
      return {
        ...bedSummary(workspace),
        ...(narrow.length > 0
          ? {
              leftOut: `Rectangle ${narrow.join(", ")}: nothing of it is left within the margin of ${by} mm.`,
            }
          : {}),
      };
    },
  }),
  tool({
    name: "cut_scan",
    title: "Cut around the print on a scan or photo",
    description:
      "Cuts out what is printed in one step: finds what is printed on the material, clearly darker or more colourful than it, and draws a cut line around each shape at a margin (1.5 mm unless given) on the first layer that cuts, as a group. from says on what: c1 fetches the last scan of the user's xTool C1 and puts it under the drawing; o1 fetches the last scan of the O1's board, the newest of xTool Studio's and those that fetch_o1_scan with start made, and puts it under the drawing, the artboard that board, as fetch_o1_scan does; photo takes the photo or scan already under the drawing, such as the photo of the X1's bed by capture_bed or a detail photo by capture_detail_photo, which the camera's calibration lays in mm on the bed. Unless given: photo where a photo of the X1 lies under the drawing, o1 where the drawing is the O1's board or a scan of it lies under it, else c1. fetch false is from photo. Specks under 4 mm² are left out, shapes closer than twice the margin share one line, and holes inside a shape stay uncut; on a photo of the X1, print at the edge of the material is cut around too, while a hole that shows the honeycomb, a holder lighter than the material and a clamp that reaches over its edge are no print. The photo can't tell white print from a white magnet, nor black print from a burn of an earlier job: light true cuts around print lighter than the material too, magnets on it as well, so the user takes them off first; burns true leaves black and brown marks darker than a light material uncut, black print as well. Ask the user which where the material may have either. The scan or photo lies in mm where it was taken, so the lines lie on the print while the material stays there. Starts no new scan or photo: where the user asks for a new scan, fetch_c1_scan or fetch_o1_scan with start scans first, else the user scans at the C1 or in xTool Studio; the agent takes the photo of the X1 first. The O1 cuts nothing: a laser or the C1 cuts the lines. Returns the group and the ids of the lines.",
    input: {
      margin: z
        .number()
        .min(0)
        .max(MAX_CUT_MARGIN)
        .optional()
        .describe(
          "The margin in mm between the print and its cut line, 1.5 unless given",
        ),
      from: z
        .enum(["c1", "o1", "photo"])
        .optional()
        .describe(
          "c1 or o1 fetch that device's last scan; photo takes the photo or scan under the drawing",
        ),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "false uses the photo or scan under the drawing instead of fetching the last scan, as from photo",
        ),
      light: z
        .boolean()
        .optional()
        .describe(
          "On the X1's photo, whether print lighter than the material, such as white ink, is cut around too, a magnet on it as well; false unless given",
        ),
      burns: z
        .boolean()
        .optional()
        .describe(
          "Whether black and brown marks darker than a light material are burns of an earlier job, left uncut with black print; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { margin, from, fetch, light, burns }) => {
      const cutter = workspace.cutter;
      if (!cutter) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads the scans and photos.",
        );
      }
      const document = workspace.history.document;
      const under = document.bed?.photo;
      const source = fetch === false ? "photo" : (from ?? cutSource(document));
      const space = margin ?? CUT_MARGIN;
      // Found in the thread of the work: a second and more for a sheet over a board.
      const printOn = (on: BedPhoto, kinds: PrintKinds = {}) =>
        loopsOf(
          workspace.work ?? inlineWork,
          on,
          (src) => cutter.picture(src),
          space,
          kinds,
        );
      // The lines lie on the print where the scan or photo lies: under the plate of
      // the one under the drawing, or that shown for one fetched now.
      const plate =
        source === "photo" ? bedPlate(document) : shownPlate(workspace);
      let photo: BedPhoto;
      let edit: ReturnType<typeof scanCutEdit>;
      if (source === "o1") {
        const printer = workspace.printer;
        if (!printer) {
          throw new DocumentError(
            "This takes the window of Promptline, which reads xTool Studio's scans of the O1.",
          );
        }
        const scan = await printer.lastScan();
        photo = scan.photo;
        const loops = await printOn(photo);
        edit = boardCutEdit(
          workspace.history.document,
          scan,
          plate,
          loops,
          SCAN_CUT_NAMES,
        );
      } else {
        let fetched: MatScan | null = null;
        if (source === "photo") {
          if (!under) {
            throw new DocumentError(
              "The drawing has no photo or scan under it: capture_bed or capture_detail_photo takes a photo of the X1's bed; from c1 or o1 fetches the last scan of that device.",
            );
          }
          photo = under;
        } else {
          if (!cutter.status().paired) {
            throw new DocumentError(
              "No C1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar. On a photo of the X1, give from photo; on the O1's scan, from o1.",
            );
          }
          fetched = await cutter.lastScan();
          photo = fetched.photo;
        }
        const loops = await printOn(photo, {
          light: light === true,
          burns: burns === true,
        });
        // The drawing as it is by now, which the user may have changed meanwhile.
        const now = workspace.history.document;
        edit = scanCutEdit(
          now,
          movedLoops(loops, plateLeft(now, plate), plateTop(now, plate)),
          isX1Photo(photo.camera) ? PHOTO_CUT_NAMES : SCAN_CUT_NAMES,
          fetched
            ? [
                {
                  type: "set-bed",
                  bed: photographedBed(
                    now.bed,
                    fetched.photo,
                    fetched.zone,
                    undefined,
                    fetched.outlines,
                    plate,
                  ),
                },
              ]
            : [],
        );
      }
      if (edit.operations.length > 0) {
        step(workspace, edit.label, edit.operations);
      }
      const kind = isX1Photo(photo.camera) ? "photo" : "scan";
      const o1 =
        source === "o1"
          ? " The O1 cuts nothing: a laser or the C1 cuts the lines, the material laid there as it lay on the board."
          : "";
      return edit.group
        ? {
            group: edit.group,
            lines: edit.ids,
            ...(o1 ? { note: o1.trim() } : {}),
          }
        : {
            group: null,
            lines: [],
            note: `Nothing on the ${kind} is printed clearly darker or more colourful than its material, in shapes of 4 mm² or more. The ${kind} lies under the drawing: look at it with read_bed.`,
          };
    },
  }),
  tool({
    name: "add_alignment_marks",
    title: "Add or remove alignment marks",
    description:
      "Adds the three alignment marks of xTool Studio's multi-device mode beside a design that the O1 prints and the X1 or the C1 cuts after it: bullseyes of 10 mm, one above the middle and two below the left and right edges, 1 mm from the bounds of the print and its cut lines, on a layer of their own that prints, in a group that knows the design they frame. The O1's job prints them with the design and leaves the cut lines out; the X1's or the C1's job leaves the marks and the print out and cuts only the lines, after align_to_marks laid them onto the print. open_in_xtool on a plate of the O1 adds them itself where the plate has lines cut after the print (a layer that cuts or scores, or a sticker's contour); this is for doing it by hand, or remove true takes them away. Marks there already stay where they belong, else they go and new ones take their place. Refused where the plate has nothing that the O1 prints, or no lines cut after it, or the marks wouldn't fit on the plate. Returns the group and the centres of the marks in mm.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number from 1 or its name, the one that the window shows unless given",
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Take the alignment marks away: of the plate named, else all of them",
        ),
    },
    readOnly: false,
    run: (workspace, { plate, remove }) => {
      const document = workspace.history.document;
      const at =
        plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, plate);
      if (remove) {
        const groups =
          plate === undefined
            ? undefined
            : markGroups(document)
                .filter((marks) => marks.plate === at)
                .map((marks) => marks.id);
        const removed = removeMarksEdit(document, groups);
        if (!removed) {
          throw new DocumentError(
            `The drawing has no alignment marks${plate === undefined ? "" : ` on plate ${at + 1}`} to remove.`,
          );
        }
        step(workspace, removed.label, removed.operations);
        return { removed: removed.removed };
      }
      const placed = marksEdit(document, at);
      if (placed.result === "nothing") {
        throw new DocumentError(
          `Plate ${at + 1} has no design for alignment marks: they need objects that the O1 prints (engrave or print-and-cut) and lines that are cut after it (a layer that cuts or scores, such as make_sticker's contour), on layers that show.`,
        );
      }
      if (placed.result === "no-room") {
        throw new DocumentError(
          `The marks don't fit on plate ${at + 1} beside the design, 11 mm above and below it: move the design ${placed.by} mm further in, or cut around the print with cut_scan instead.`,
        );
      }
      if (placed.result === "placed") {
        step(workspace, placed.label, placed.operations);
      }
      const marks = marksOn(workspace.history.document, at) as MarkGroup;
      const machine = cutterOf(workspace.history.document, at);
      return {
        group: marks.id,
        marks: marks.centres,
        frames: marks.frames.length,
        ...(placed.result === "kept"
          ? { note: "The marks lay where they belong already." }
          : placed.again
            ? { note: "The marks before went, as the design changed." }
            : {}),
        ...(isO1(machine ?? undefined)
          ? {}
          : {
              hint: `Plate ${at + 1} is not the O1's: the O1 prints the marks only where its plate or artboard is for the O1.`,
            }),
      };
    },
  }),
  tool({
    name: "align_to_marks",
    title: "Align the cut to the marks on the print",
    description:
      "Lays the original cut lines of a design onto its print of the O1, as xTool Studio's multi-device mode does: finds the three alignment marks that the O1 printed beside it (add_alignment_marks, or open_in_xtool on the O1's plate) where the print lies, on the plate shown or named, the X1's or the C1's, or the O1's whose print its cutter cuts (the X1 unless set_step names the C1), and turns and moves the marks and the design they frame onto it, as one step, which the window shows as it goes. On the X1: takes a photo of the bed by the overview camera (or with under true, the photo under the drawing), finds the marks on it, then, unless near is false, photographs each mark with the close camera, once the user lets the head move in a window of Promptline, for a precision of a few tenths of a mm; where the user doesn't, the overview photo alone counts, which the answer says. On the C1: fetches the last scan of its mat (or with under true, the scan under the drawing) and finds the marks on it; start a new scan first with fetch_c1_scan start true where the user asks. Never cuts wrong in silence: refused, and nothing moves, where the drawing has no marks (then cut_scan cuts around the print instead), a mark isn't found, the marks lie farther apart or closer than drawn by more than about 1 %, or they don't lie as drawn. Where the steps of the project move the cut by the offset kept between the O1 and the device (measure_device_offset), the design lies short of the print by it, which the answer's offset says, so that the step's job lands on the print. Returns the turn in degrees, the shift of the design's middle in mm, the largest error of a mark in mm after the fit, and how the marks were found. Then open the cut with open_step_in_xtool, or the X1's or the C1's plate with open_in_xtool: its job cuts only the lines.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate of the X1 or the C1, or of the O1 whose print they cut, by its number from 1 or its name, the one that the window shows unless given",
        ),
      group: z
        .string()
        .optional()
        .describe(
          "The group of the marks, where the drawing has several designs with marks; else the design whose marks the photo shows",
        ),
      near: z
        .boolean()
        .optional()
        .describe(
          "X1 only: false finds the marks on the overview photo alone, without moving the head",
        ),
      under: z
        .boolean()
        .optional()
        .describe(
          "Take the photo or scan already under the drawing, never a new one",
        ),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "X1 only: the thickness of the material in mm, which its photos lie at where the red dot measured no height; the document's material, else 3 mm, unless given",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "X1 only: a material preset, as list_materials names it, whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      { plate, group, near, under, thickness, material },
    ) => {
      const document = workspace.history.document;
      const at =
        plate === undefined
          ? shownPlate(workspace)
          : plateNamed(document, plate);
      if (plate !== undefined) {
        showPlateIn(workspace, at);
      }
      const outcome = await alignToMarks(
        {
          history: workspace.history,
          commit: (label, operations) => step(workspace, label, operations),
          picture: (src) => workspace.cutter?.picture(src) ?? null,
          plate: at,
          laser: workspace.laser,
          cutter: workspace.cutter,
          confirm: (move) =>
            workspace.confirmMove?.(move) ?? Promise.resolve(false),
          look: (look) => workspace.progress?.(look),
          offsets: () => workspace.deviceOffsets?.get() ?? {},
        },
        {
          group,
          near,
          under,
          thickness:
            thicknessGiven(workspace, thickness, material) ??
            drawingThickness(workspace) ??
            DEFAULT_THICKNESS,
        },
      );
      if (outcome.result !== "aligned") {
        throw new DocumentError(marksRefusal(outcome, at));
      }
      return {
        ...outcome,
        note: [
          `The marks and the ${outcome.moved - 6} object(s) that they frame lie on the print now.`,
          outcome.declined
            ? "The user didn't let the head move, so the overview photo alone counted: ask them to check the lines on the photo (read_bed) before cutting."
            : outcome.precision === "far"
              ? "The overview photo alone counted: check the lines on the photo (read_bed) before cutting."
              : "",
          outcome.offset
            ? `The design lies ${outcome.offset[0]} mm across and ${outcome.offset[1]} mm down short of the print on the canvas, the offset kept between the O1 and the ${outcome.device.toUpperCase()}, which the step of the ${outcome.device.toUpperCase()} adds back: tell the user so, should they wonder.`
            : "",
          "Leave the material where it lies, then open the cut in xTool Studio: open_step_in_xtool its step where the project goes step by step (list_steps), else open_in_xtool the plate.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    },
  }),
  tool({
    name: "set_bed_photo",
    title: "Show, hide, keep or remove the photo or scan",
    description:
      "The photo of the bed by the X1's camera, or the scan of the C1 or the O1, under the drawing. shown and found show or hide the photo or scan and the material detection (the material found on it, where to laser or print, and its holders), as the user's toggles Photo/Scan and Material detection of the status bar do: for every drawing and the phone, as no step. Hidden is only not drawn: the check, nesting into the zone, the files for xTool Studio and a job stay as they are, and a new photo or scan shows itself again. kept says whether the project keeps the photo when it is saved; plate lays it, with the zone, pieces, holders and heights that go with it, under another plate, whose material it is: the check of what lies off the material, nesting into the zone and the file for xTool Studio then go by that plate. remove takes the photo or scan off its plate with all that was found on it, the zone, the pieces and the holders, as one step that undo brings back, the heights that the red dot measured kept; give remove alone. Returns the bed in short: the photo, shown and found as the canvas shows them now, kept, the plate, the area of the zone, and how many pieces and holders were found and how many of these are kept free; read_bed gives their outlines.",
    input: {
      shown: z
        .boolean()
        .optional()
        .describe(
          "Shows or hides the photo or scan, as the toggle Photo/Scan of the status bar",
        ),
      found: z
        .boolean()
        .optional()
        .describe(
          "Shows or hides the material detection, as the toggle Material detection of the status bar",
        ),
      kept: z
        .boolean()
        .optional()
        .describe("Whether the project keeps the photo when it is saved"),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Takes the photo or scan away with all that was found on it, as one step; alone",
        ),
      plate: plateInput
        .optional()
        .describe(
          "The plate that the photo goes under, by its number counted from 1 or its name",
        ),
    },
    readOnly: false,
    run: (workspace, { shown, found, kept, remove, plate }) => {
      const document = workspace.history.document;
      const bed = document.bed;
      if (remove) {
        if ([shown, found, kept, plate].some((each) => each !== undefined)) {
          throw new DocumentError(
            "remove takes the photo or scan away with all that was found on it, so nothing is left to show, keep or lay under a plate: give remove alone.",
          );
        }
        const removal = photoRemoval(bed);
        if (!removal) {
          throw new DocumentError(
            "The drawing has no photo or scan under it, and nothing found on one, to remove.",
          );
        }
        step(workspace, removal.label, [{ type: "set-bed", bed: removal.bed }]);
        return bedBrief(workspace);
      }
      // The toggles of the status bar, which show only what the drawing has.
      if (shown !== undefined && !bed?.photo) {
        throw new DocumentError(
          "The drawing has no photo or scan under it to show or hide: capture_bed, fetch_c1_scan or fetch_o1_scan takes one.",
        );
      }
      if (found !== undefined && !bedFound(bed)) {
        throw new DocumentError(
          "Nothing was found on the bed to show or hide: set_material_zone with find finds the material on the photo or scan.",
        );
      }
      if (kept !== undefined || plate !== undefined) {
        if (!bed) {
          throw new DocumentError("The document has no photo of the bed yet.");
        }
        step(workspace, "Change the bed photo", [
          {
            type: "set-bed",
            bed: bedOnPlate(
              { ...bed, kept: kept ?? bed.kept },
              plate === undefined
                ? bedPlate(document)
                : plateNamed(document, plate),
            ),
          },
        ]);
      }
      if (shown !== undefined || found !== undefined) {
        if (!workspace.bedView) {
          throw new DocumentError(
            "The toggles of the status bar aren't available here.",
          );
        }
        workspace.bedView.set({
          ...(shown === undefined ? {} : { photo: shown }),
          ...(found === undefined ? {} : { found }),
        });
      }
      return bedBrief(workspace);
    },
  }),
  tool({
    name: "add_test_cross",
    title: "Add the test cross",
    description:
      "Adds the test cross that aligns the X1's camera with its laser: five crosses on a layer of their own, which scores them lightly. The user scores it in xTool Studio on card or wood that lies under all five, without moving the design; then align_camera finds the crosses on a photo. Returns the id of the crosses.",
    input: {},
    readOnly: false,
    run: (workspace) => {
      const made = testCrossEdit(workspace.history.document);
      step(workspace, made.label, made.operations);
      return { id: made.id };
    },
  }),
  tool({
    name: "measure_height",
    title: "Measure the height with the red dot",
    description:
      "Measures the height of the material on the bed of the user's X1 with its red dot, at 1 to 9 points of the artboard in mm, as xTool Studio does: once the user lets the head move in a window of Promptline, the head goes to each point, measures roughly, raises the bed where the material lies low and measures precisely, then goes home and lowers the bed. A height counts from the red dot's zero, as xTool Studio shows it: 49.3 for 3 mm plywood on the honeycomb of an X1 as it came, not the thickness. The heights become one step of the history: the canvas marks each point with its height, and the overview camera's photos lie at their mean, the last one made straight again where the X1 still has it. Several points on warped material show how far it bends. Returns the heights and their mean, or that the user didn't let the head move. The user pairs the X1 in the window first. With forget, it forgets the heights measured for the document instead, as the button of the sheet of the devices does, without the X1: the next photos lie for the thickness of the material again.",
    input: {
      points: z
        .array(z.tuple([z.number(), z.number()]))
        .min(1)
        .max(MAX_HEIGHTS)
        .optional()
        .describe(
          "The points to measure at, [x, y] in mm on the canvas, all on one plate, inside the material and away from its edges; the photo of the bed goes under that plate",
        ),
      forget: z
        .boolean()
        .optional()
        .describe("Forgets the heights measured for the document instead"),
    },
    readOnly: false,
    run: async (workspace, { points, forget }) => {
      if (forget === true) {
        const bed = workspace.history.document.bed;
        if (points) {
          throw new DocumentError(
            "forget forgets the heights measured: name no points with it.",
          );
        }
        if (!bed?.heights) {
          throw new DocumentError(
            "No height is measured for the document: there is nothing to forget.",
          );
        }
        const { heights, ...rest } = bed;
        step(workspace, "Forget the measured height", [
          { type: "set-bed", bed: rest },
        ]);
        return { forgotten: heights.length };
      }
      if (!points) {
        throw new DocumentError(
          "Name the points to measure at, or forget the heights measured.",
        );
      }
      const laser = bedLaser(workspace);
      const allowed =
        (await workspace.confirmMove?.({ kind: "measure" })) ?? false;
      if (!allowed) {
        return {
          measured: false,
          why: "The user didn't let the head move: nothing was measured.",
        };
      }
      // The points in mm on the canvas lie on the plate under the first, whose
      // artboard the laser takes; the bed goes under that plate.
      const document = workspace.history.document;
      const [firstX, firstY] = points[0] as BedPoint;
      const plate = plateAt(document, firstX, firstY);
      const [left, top] = [
        plateLeft(document, plate),
        plateTop(document, plate),
      ];
      const onPlate = points.map(([x, y]): BedPoint => [x - left, y - top]);
      const values = await laser.measureHeights(onPlate);
      const heights = onPlate.map(([x, y], index) => ({
        x,
        y,
        height: values[index] as number,
      }));
      const height = meanHeight(heights) as number;
      const bed = workspace.history.document.bed;
      const photo = bed?.photo;
      const again =
        photo?.camera === "far"
          ? await laser.straightAgain(photo.taken, height)
          : null;
      step(workspace, MEASURE_LABEL, [
        {
          type: "set-bed",
          bed: again
            ? photographedBed(
                bed,
                again.photo,
                again.zone,
                heights,
                again.outlines,
                plate,
              )
            : bedOnPlate({ shown: true, kept: false, ...bed, heights }, plate),
        },
      ]);
      return {
        measured: true,
        heights,
        height,
        spread:
          Math.round((Math.max(...values) - Math.min(...values)) * 100) / 100,
        photo: again
          ? "The overview camera's last photo lies at the mean height now."
          : "The next photo by the overview camera lies at the mean height.",
      };
    },
  }),
  tool({
    name: "align_camera",
    title: "Align the camera with the laser",
    description:
      "Finds the test cross, once scored, on a photo by the X1's overview camera, and aligns the camera with the laser by it: its offset, and with two crosses or more the height of the bed. The thickness is that of the card or wood the cross was scored on. Crosses that don't lie to each other as the test cross has them don't count, such as lines of the honeycomb beside a small card. Returns how many it found of how many, how far they still lie from where they belong at most (off, in mm, with two or more), and the new alignment.",
    input: {
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe("The thickness of the card or wood with the cross, in mm"),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: (workspace, { thickness, material }) =>
      pairedLaser(workspace).alignCamera(
        neededThickness(thicknessGiven(workspace, thickness, material)),
      ),
  }),
  tool({
    name: "live_view",
    title: "Show the X1's live video",
    description:
      "Switches the live video of the user's xTool X1 on or off on the canvas of the window, for the user to watch: the overview camera's video (far) lies straight under the drawing where its photo would lie, so that the user lays parts onto the material in real time; the close camera's (near) beside the laser head. One camera at a time, as the X1 sends one, and the same for everyone who watches. With phone, the paired phones whose page of Promptline Lite is open show it too, in their Live tab, where the user can keep it in picture-in-picture over the home screen while the laser works. You can't watch the video yourself: take a photo with capture_bed to see the bed. The video pauses for each photo or measurement, and stops by itself when the window is hidden or nobody touches it for 10 minutes. Another client of the X1, such as Home Assistant or xTool Studio, may show its video already; then the answer says so, and the user tries again in the window. Returns how the live view stands: live, starting, paused, elsewhere, unavailable or off; with phone, how many phones have their page open.",
    input: {
      on: z
        .boolean()
        .describe("true shows the live video on the canvas, false stops it"),
      camera: z
        .enum(BED_CAMERAS)
        .optional()
        .describe("far, the overview camera in the lid, unless near"),
      phone: z
        .boolean()
        .optional()
        .describe(
          "true does the same on the open pages of the paired phones, such as for the user to watch the laser from another room",
        ),
    },
    readOnly: true,
    run: async (workspace, { on, camera, phone }) => {
      if (on) {
        pairedLaser(workspace);
      }
      if (!workspace.liveView) {
        throw new DocumentError(
          "This takes the window of Promptline, which shows the live video.",
        );
      }
      const status = await workspace.liveView({
        camera: camera ?? "far",
        on,
        ...(phone ? { phone } : {}),
      });
      return {
        state: status.state,
        camera: status.camera,
        says: LIVE_SAYS[status.state],
        ...(status.detail ? { detail: status.detail } : {}),
        ...(status.phones === undefined ? {} : { phones: status.phones }),
      };
    },
  }),
];
