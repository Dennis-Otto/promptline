/**
 * The tools that look at what lies in the machines: the photo of the X1, the scans of the C1
 * and the O1, the pieces found on them, and a series placed on them.
 */

import { z } from "zod";
import type { FoundPiece } from "../../shared/camera/found.ts";
import { type Area, mosaicArea } from "../../shared/camera/mosaic.ts";
import type { MaterialGuess } from "../../shared/camera/recognise.ts";
import {
  BED_CAMERAS,
  type Bed,
  bedChange,
  meanHeight,
  PHOTO_MEASURE_LABEL,
  photographedBed,
  SAME_BED_MM,
  zoneArea,
} from "../../shared/document/bed.ts";
import { JIG_CLEARANCE, JIG_WEB } from "../../shared/document/jig.ts";
import { MAX_POCKETS } from "../../shared/document/jig-shape.ts";
import {
  DocumentError,
  plateAt,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { plateMiddle } from "../../shared/document/plates.ts";
import { mosaicLook } from "../../shared/nest-look.ts";
import { traceLook } from "../../shared/trace-look.ts";
import { traceBlanks } from "../blank-trace.ts";
import { boardScanOperations } from "../o1/ipc.ts";
import { type BlankLook, blanksHere } from "../o1/printer.ts";
import {
  fillJig,
  makeJig,
  placeOnBlanks,
  printOntoCutParts,
  type SeriesDeps,
} from "../o1/series.ts";
import { DEFAULT_THICKNESS } from "../x1/ipc.ts";
import type {
  Capture,
  HeadMove,
  MeasuredCapture,
  MosaicResult,
} from "../x1/laser.ts";
import { bedLaser, bedSummary } from "./bed-help.ts";
import {
  drawingThickness,
  neededThickness,
  thicknessGiven,
} from "./material-help.ts";
import { dataBytes, noHandDrawnOutline } from "./picture-help.ts";
import { versionOf } from "./reading.ts";
import {
  GROUPED,
  groupNamed,
  idsOf,
  mm,
  plateInput,
  plateNamed,
  shownPlate,
  step,
} from "./tool-help.ts";
import {
  type Tool,
  type ToolImage,
  tool,
  type Workspace,
} from "./workspace.ts";

/**
 * What the series on the O1's board take from the workspace of an agent: the drawing,
 * the plate shown, the newest scan of the board, the step, the look and the plate
 * that the window then shows.
 */
function seriesDeps(workspace: Workspace): SeriesDeps {
  const { printer } = workspace;
  return {
    document: () => workspace.history.document,
    shown: () => shownPlate(workspace),
    lastScan: printer ? () => printer.lastScan(scanLook(workspace)) : undefined,
    commit: (label, operations) => {
      step(workspace, label, operations);
    },
    show: workspace.progress,
    showPlate: workspace.showPlate,
  };
}

/** Shows the blanks of a scan as they are found, over the drawing, where the window shows progress. */
function scanLook(workspace: Workspace): BlankLook | undefined {
  const { progress } = workspace;
  return (
    progress &&
    ((photo, stage) =>
      progress(
        traceLook(
          workspace.history.document,
          photo,
          stage,
          shownPlate(workspace),
        ),
      ))
  );
}

/**
 * What a photo of the bed found, in sentences for the agent: the material piece by
 * piece, its zone, what holds it down, and its look.
 */
function foundText(capture: Capture): string {
  return `${
    capture.pieces.length === 0
      ? "No material found: the bed is bare, or the material is clear; ask the user where it lies, and set it with set_material_zone."
      : `Material found, ${capture.pieces.length} piece(s) in the order that a reader goes, which read_bed and outline_pieces number from 1: ${JSON.stringify(capture.pieces)}. The zone where objects belong: ${Math.round(zoneArea(capture.zone))} mm² in ${capture.zone.length} outline(s).`
  }${unsureText(capture.pieces, capture.holders ?? [])}${holdersText(capture.holders ?? [])} ${suggestionText(capture.material)}`;
}

/** That the zone stayed as it was set by hand, in a sentence for the agent; none for the zone that was found. */
function byHandText(workspace: Workspace): string {
  return workspace.history.document.bed?.zoneBy === "user"
    ? " The zone where objects belong stays as it was set by hand (set_material_zone), as the material lies as it did; set_material_zone with find takes the one that the photo shows."
    : "";
}

/** What of a photo the user should look at before anything is cut there, in sentences for the agent; none where it is sure of all. */
function unsureText(
  pieces: readonly FoundPiece[],
  holders: readonly FoundPiece[],
): string {
  const numbers = (found: readonly FoundPiece[]) =>
    found
      .flatMap(({ sure }, at) => (sure === false ? [at + 1] : []))
      .join(", ");
  const [edges, gleams] = [numbers(pieces), numbers(holders)];
  return (
    (edges
      ? ` The photo isn't sure of piece ${edges} (sure false, edge the share of its edge that shows clearly): a shadow across a board, or a dark sheet over the dark bed, looks like an edge there, and two pieces beside each other may be one. The canvas draws those stretches dashed: ask the user whether the material really ends there before you place parts near them, or have the lamp or the lid moved and take the photo again.`
      : "") +
    (gleams
      ? ` Holder ${gleams} may be only a gleam of light on a shiny sheet: ask the user.`
      : "")
  );
}

/** What holds the material down on a photo, in a sentence for the agent; none without holders. */
function holdersText(holders: readonly unknown[]): string {
  return holders.length === 0
    ? ""
    : ` Holders found, such as clamps, weights or magnets, which are no material: ${JSON.stringify(holders)}. reserve_area with holders: true keeps them free, so that the check and nest_objects keep parts off them; do so before nesting.`;
}

/** What the photo suggests of the material of its largest piece, in a sentence for the agent. */
function suggestionText(guess: MaterialGuess | null | undefined): string {
  if (!guess) {
    return "Its material looks like none that Promptline tells apart by colour.";
  }
  const { hue, chroma, lightness, texture } = guess.surface;
  const like = guess.name
    ? `the user's material ${guess.name.en}, by its example photos`
    : guess.kind;
  return `The largest piece looks like ${like} (material ${guess.material}, certainty ${guess.certainty}; hue ${hue}°, chroma ${chroma}, lightness ${lightness}, texture ${texture}): a guess from its colour, which the user confirms before set_material.`;
}

/** What became of the measurement of a photo with its thickness, in a sentence for the agent. */
function measuredText(measured: MeasuredCapture["measured"]): string {
  switch (measured.result) {
    case "measured":
      return `The red dot measured a height of ${measured.height} mm at ${measured.at[0]}, ${measured.at[1]} mm on the material, counted from its zero as xTool Studio shows it, and the photo lies at that height now.`;
    case "no-piece":
      return "Nothing was measured: no piece of material lies where the red dot reaches.";
    case "declined":
      return "Nothing was measured: the user didn't let the head move.";
    case "failed":
      return `Nothing was measured: ${measured.message}`;
  }
}

/**
 * Why the heights that the red dot measured for a bed may not hold for a new photo of
 * the overview camera, in words for the agent; null where they still hold: measured
 * with a photo of the same material, by the document's material and the thickness
 * asked for, a thickness asked for now only where one is, and on the same bed, its
 * pieces as many and each where it lay (bedChange).
 */
function heightsChange(
  bed: Bed | undefined,
  material: string | null,
  thickness: number | null,
  pieces: Capture["pieces"],
): string | null {
  const on = bed?.measuredOn;
  if (!on || on.height !== meanHeight(bed?.heights)) {
    return "nothing says which material and bed it was measured on";
  }
  if (on.material !== material) {
    return `the document's material is ${material ?? "none"} now, ${on.material ?? "none"} when it was measured`;
  }
  if (thickness !== null && thickness !== on.thickness) {
    return `the thickness given is ${thickness} mm now, ${on.thickness === null ? "none" : `${on.thickness} mm`} when it was measured`;
  }
  return bedChange(
    on.pieces,
    pieces.map(({ box }) => box),
  );
}

export const SCAN_TOOLS: readonly Tool[] = [
  tool({
    name: "capture_bed",
    title: "Photograph the bed of the X1",
    description:
      "Takes a photo of the bed of the user's xTool X1, by its overview camera (far) or by the close camera beside the laser head (near); makes it straight onto the artboard in mm at the heights that the red dot measured for the document (measure_height), else for material of the thickness given; finds the material on it piece by piece, two coasters as two, never the frame of the bed, and the zone where objects belong, 3 mm clear of its edges, holes and burns; finds the holders apart, such as clamps, weights or magnets at the edge of a piece or on it, which are no material; and puts all under the drawing as one step, which nest_objects then fills. With the overview camera it also measures the height of the material with the red dot, unless measure is false: at the middle of the design on the plate shown where that lies on the material, else at the middle of the largest piece. A height that it measured before still holds, and nothing is measured, while the material is the same, the document's and the thickness asked for, and the bed too: the photo, taken first at that height, shows as many pieces as the photo that it was measured with, each where it lay within 2 mm; measure true measures all the same. The answer says which, and why. All under the plate that the window shows (show_plate chooses it), whose material it is, where the drawing has several (set_bed_photo lays it under another). Returns the photo, the pieces of material found in the order that a reader goes (box in mm, area in mm², grey from 0 dark to 255 light, holes, sure false where a shadow may look like its edge), the holders the same way, the zone, and what the largest piece looks like it is made of: a material preset with its certainty from 0 to 1, guessed from its colour and texture. Only a suggestion: look at the photo yourself, and ask the user before set_material takes it. Clear acrylic shows the honeycomb through it and isn't found: then ask the user where it lies and set it with set_material_zone. The user pairs the X1 in the window first.",
    input: {
      camera: z
        .enum(BED_CAMERAS)
        .optional()
        .describe("far, the overview camera in the lid, unless near"),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "The thickness of the material on the honeycomb, in mm: 3 for 3 mm plywood. It counts where the red dot measured no height for the document; one other than that asked for when the height was measured has the red dot measure again",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset, as list_materials names it, whose thickness counts where none is given",
        ),
      measure: z
        .boolean()
        .optional()
        .describe(
          "With the overview camera: true measures the height with the red dot at the middle of the design on the plate shown where it lies on the material, else at the middle of the largest piece, else at the point deepest inside it, once the user lets the head move in a window of Promptline, and makes the same photo straight at it, without a second shot; the height stays with the document as measure_height keeps it. Unless given, the same, but a height that the red dot measured with a photo before still holds while the material and the bed are the same, and then nothing is measured. false measures nothing. The height measured before, else the thickness given, else that of the drawing's material, else 3 mm, counts where nothing is measured",
        ),
    },
    readOnly: false,
    run: async (workspace, { camera, thickness, material, measure }) => {
      const laser = bedLaser(workspace);
      if (measure && camera === "near") {
        throw new DocumentError(
          "The height is measured with a photo of the overview camera, far, only.",
        );
      }
      // The heights measured for the document, which the photos lie at.
      const document = workspace.history.document;
      const before = document.bed?.heights;
      const height = meanHeight(before) ?? undefined;
      const given = thicknessGiven(workspace, thickness, material);
      const assumed = given ?? drawingThickness(workspace);
      const materialId = document.material?.id ?? null;
      // Whether the height measured before still holds for the photo, taken first at
      // it, and else why it is measured again, which the answer says.
      const seen: { held: boolean; change: string | null } = {
        held: false,
        change: null,
      };
      // The overview photo measures the height unless told not to, at the middle of
      // the design on the plate shown, where the laser works; unless asked to, not
      // where the height measured before holds for the same material on the same bed.
      // With the height measured, the one measured before, else the thickness given or
      // that of the drawing's material, else 3 mm, counts only where nothing is measured.
      const measured =
        (measure ?? camera !== "near")
          ? await laser.captureMeasured(
              assumed ?? DEFAULT_THICKNESS,
              (first) => {
                if (height !== undefined) {
                  seen.change = measure
                    ? "measure is true"
                    : heightsChange(
                        document.bed,
                        materialId,
                        given ?? null,
                        first.pieces,
                      );
                  seen.held = seen.change === null;
                }
                return seen.held
                  ? Promise.resolve(false)
                  : (workspace.confirmMove?.({ kind: "measure" }) ??
                      Promise.resolve(false));
              },
              height,
              plateMiddle(document, shownPlate(workspace)),
            )
          : null;
      const capture =
        measured ??
        (await laser.capture(
          camera ?? "far",
          // With a height measured, the thickness only names the material.
          height === undefined
            ? neededThickness(assumed)
            : (assumed ?? DEFAULT_THICKNESS),
          height,
        ));
      const now =
        measured?.measured.result === "measured" ? measured.measured : null;
      const heights = now
        ? [{ x: now.at[0], y: now.at[1], height: now.height }]
        : before;
      const bed = photographedBed(
        document.bed,
        capture.photo,
        capture.zone,
        heights,
        capture.outlines,
        shownPlate(workspace),
      );
      const lies = meanHeight(heights);
      step(workspace, now ? PHOTO_MEASURE_LABEL : "Photograph the bed", [
        {
          type: "set-bed",
          // A height measured with the photo keeps what it was measured on, so that
          // the next photo of the same material on the same bed lies at it as it is.
          bed: now
            ? {
                ...bed,
                measuredOn: {
                  height: lies as number,
                  material: materialId,
                  thickness: given ?? null,
                  pieces: capture.pieces.map(({ box }) => box),
                },
              }
            : bed,
        },
      ]);
      const { photo } = capture;
      const straight =
        lies !== null
          ? `lying at the height of ${lies} mm that the red dot measured`
          : `made straight for material of ${photo.thickness} mm`;
      const said = !measured
        ? ""
        : seen.held
          ? ` The red dot measured nothing: the height of ${height} mm that it measured before still holds, as the material and the thickness asked for are those that it was measured with, and the ${capture.pieces.length} piece(s) on the photo lie where they lay then, within ${SAME_BED_MM} mm; measure true measures anew.`
          : `${
              seen.change
                ? ` The red dot was to measure again, not keeping the height of ${height} mm measured before, as ${seen.change}.`
                : ""
            } ${measuredText(measured.measured)}`;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The bed by the ${photo.camera} camera, ${photo.width} × ${photo.height} mm from ${photo.x}, ${photo.y}, ${straight}. ${foundText(capture)}${byHandText(workspace)}${said}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "capture_detail_photo",
    title: "Take a detail photo with the close camera",
    description:
      "Moves the laser head of the user's X1 in a grid over an area of the bed and joins the photos of its close camera, 130 × 150 mm each at 8 px/mm, into one sharp detail photo, each made straight at the top of the material: at the heights that the red dot measured for the document (measure_height, capture_bed), else for material of the thickness given, so that what lies on it, such as an engraving, lies where it is. Where the photos overlap, it matches them and corrects how high the material lies and where the head stopped, so that their seams meet within some 0.2 mm; finds the material on it and the zone where objects belong, and puts both under the drawing as one step, as capture_bed does. The area: x, y, width and height in mm on the canvas, on the plate whose material it is, which the photo then lies under; without them, the largest piece of the zone of the last photo, else the whole bed, which comes at about 6 px/mm, under the plate that the window shows (show_plate chooses it). A window of Promptline asks the user first, with how many stops and about how long: some 7 s a stop, 1 to 2 minutes for the whole bed. The window shows each photo where it lands, as the bed's photo under the drawing; Escape there ends it after the photo of the moment. The head goes home at the end. Returns the photo and what it found, or that the user didn't let the head move. The user pairs the X1 in the window first.",
    input: {
      x: mm("The left edge of the area").optional(),
      y: mm("The top edge of the area").optional(),
      width: mm("The width of the area").positive().optional(),
      height: mm("The height of the area").positive().optional(),
      thickness: z
        .number()
        .min(0)
        .max(60)
        .optional()
        .describe(
          "The thickness of the material on the honeycomb, in mm; that of the drawing's material unless given",
        ),
      material: z
        .string()
        .optional()
        .describe(
          "A material preset, as list_materials names it, whose thickness counts where none is given",
        ),
    },
    readOnly: false,
    run: async (workspace, { x, y, width, height, thickness, material }) => {
      const laser = bedLaser(workspace);
      const given = [x, y, width, height];
      if (given.some((value) => value !== undefined)) {
        if (!given.every((value) => value !== undefined)) {
          throw new DocumentError(
            "Give the area by x, y, width and height together, or none of them.",
          );
        }
      }
      // The area in mm on the canvas lies on a plate, whose artboard the laser takes.
      const document = workspace.history.document;
      const plate =
        x === undefined
          ? shownPlate(workspace)
          : plateAt(
              document,
              x + (width as number) / 2,
              (y as number) + (height as number) / 2,
            );
      const area =
        x === undefined
          ? mosaicArea(null, document.bed?.zone)
          : ({
              x: x - plateLeft(document, plate),
              y: (y as number) - plateTop(document, plate),
              width,
              height,
            } as Area);
      // The photos lie at the heights measured for the document, as capture_bed's.
      const measured = meanHeight(document.bed?.heights);
      // The canvas shows each photo where it lands, until the detail photo lies under
      // the drawing.
      const show = workspace.progress;
      let looked = false;
      let made: MosaicResult;
      try {
        made = await laser.captureMosaic(
          area,
          neededThickness(
            thicknessGiven(workspace, thickness, material) ??
              drawingThickness(workspace),
          ),
          (plan) =>
            workspace.confirmMove?.({
              kind: "mosaic",
              stops: plan.stops.length,
              seconds: plan.seconds,
            } satisfies HeadMove) ?? Promise.resolve(false),
          (done, of, so) => {
            if (so && show) {
              looked = true;
              show(mosaicLook(workspace.history.document, so, plate, done, of));
            }
          },
          measured ?? undefined,
        );
        if (made.result === "taken") {
          const { capture } = made;
          step(workspace, "Take a detail photo", [
            {
              type: "set-bed",
              bed: photographedBed(
                workspace.history.document.bed,
                capture.photo,
                capture.zone,
                workspace.history.document.bed?.heights,
                capture.outlines,
                plate,
              ),
            },
          ]);
        }
      } finally {
        if (looked) {
          show?.(null);
        }
      }
      if (made.result !== "taken") {
        return {
          taken: false,
          why:
            made.result === "declined"
              ? "The user didn't let the head move: no detail photo."
              : `The user cancelled it after ${made.done} of ${made.of} photos; the head went home, and the bed photo stays as it was.`,
        };
      }
      const { capture } = made;
      const { photo } = capture;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `A detail photo by the close camera from ${made.stops} photos, ${photo.width} × ${photo.height} mm from ${photo.x}, ${photo.y}, ${
          measured === null
            ? `made straight for material of ${photo.thickness} mm`
            : `lying at the height of ${measured} mm that the red dot measured`
        }. ${foundText(capture)}${byHandText(workspace)}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "fetch_c1_scan",
    title: "Fetch the scan of the C1",
    description:
      "Fetches the last scan that the user's xTool C1 keeps of its mat, made straight onto the artboard in mm by the calibration of the C1, and puts it under the drawing as one step, so that designs can be placed on the material that lies on the mat. With start, the C1 first scans the mat loaded in it, as the window's Start scan does: it pulls the mat through its scanner, so start only where the user asked for a new scan; a window of Promptline asks the user first, and the C1 must be idle with a mat loaded. Without start, the last scan, made at the C1, in xTool Studio or by start. Finds the material on the mat and the zone where objects belong, 3 mm clear of its edges, which nest_objects then fills. Returns the scan, the pieces of material found (box in mm, area in mm², grey from 0 dark to 255 light, holes) and the zone, or that the user didn't let the C1 scan. Material of the mat's own colour isn't found: then ask the user where it lies and set it with set_material_zone. For the rest of a sheet used before, set_material_zone with scan then finds what of it is still free. The user pairs the C1 in the window first.",
    input: {
      start: z
        .boolean()
        .optional()
        .describe(
          "Scan the loaded mat anew first, only where the user asked for a new scan",
        ),
    },
    readOnly: false,
    run: async (workspace, { start }) => {
      if (!workspace.cutter) {
        throw new DocumentError(
          "This takes the window of Promptline, which links to the C1.",
        );
      }
      if (!workspace.cutter.status().paired) {
        throw new DocumentError(
          "No C1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar.",
        );
      }
      const { cutter } = workspace;
      const scan = start
        ? await cutter
            .scan(
              () =>
                workspace.confirmMove?.({ kind: "c1-scan" }) ??
                Promise.resolve(false),
              (progress) => workspace.scanProgress?.("c1", progress),
            )
            .finally(() => workspace.scanProgress?.("c1", null))
        : await cutter.lastScan();
      if (!scan) {
        return {
          scanned: false,
          why: "The user didn't let the C1 scan: the scan under the drawing stays as it was.",
        };
      }
      const { photo, zone, pieces, outlines } = scan;
      step(
        workspace,
        start ? "Scan the mat of the C1" : "Fetch the scan of the C1",
        [
          {
            type: "set-bed",
            bed: photographedBed(
              workspace.history.document.bed,
              photo,
              zone,
              undefined,
              outlines,
              shownPlate(workspace),
            ),
          },
        ],
      );
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The mat of the C1, ${photo.width} × ${photo.height} mm from 0, 0, ${start ? "scanned just now" : "scanned before"} ${photo.taken}. ${
          pieces.length === 0
            ? "No material found: the mat is bare, or the material has its colour; ask the user where it lies."
            : `Material found: ${JSON.stringify(pieces)}. The zone where objects belong: ${Math.round(zoneArea(zone))} mm² in ${zone.length} outline(s).`
        }${byHandText(workspace)}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "fetch_o1_scan",
    title: "Fetch the scan of the O1's board",
    description:
      "Fetches the last scan of the board of the user's xTool O1, the board seen from above, and puts it under the drawing as one step, the artboard the board that it is of (o1 the large one, o1-small the small one), so that prints can be placed on the material that lies on it. With start, the O1 first scans the board that lies in it, as the window's Start scan does: it goes home, measures how high the board stands and runs its scanner over it, 1 to 2 minutes, so start only where the user asked for a new scan; a window of Promptline asks the user first, and the O1 must be paired, idle, its lid closed, with its large or small board in it. Without start, the newest of the scans that xTool Studio keeps and the scans that start made; nothing moves. Nothing is ever printed: the user prints in xTool Studio. Finds each blank on the board exactly along its rim at the scan's full resolution, whatever its material, clear acrylic and glass by their rims too, its outline fitted by lines, arcs and smooth curves, and the zone where objects belong, 3 mm clear of their edges, which nest_objects then fills; the canvas shows the outlines growing exact. Returns the scan, the pieces of material found (box in mm, area in mm², grey from 0 dark to 255 light, holes, and its outline: how far the rim lies from it in mm, rms and max, its lines, arcs and curves, and whether the search was sure of it), how long the search took, and the zone, or that the user didn't let the O1 scan. Where a blank is missing or not sure, trace_blank with a point on it follows its rim.",
    input: {
      start: z
        .boolean()
        .optional()
        .describe(
          "Scan the board in the O1 anew first, only where the user asked for a new scan",
        ),
    },
    readOnly: false,
    run: async (workspace, { start }) => {
      if (!workspace.printer) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads xTool Studio's scans of the O1.",
        );
      }
      const { printer } = workspace;
      if (start && !printer.status().paired) {
        throw new DocumentError(
          "No O1 is paired yet: the user pairs it in the window, by the button xTool of the toolbar.",
        );
      }
      const look = scanLook(workspace);
      const scan = await (start
        ? printer
            .scanBoard(
              (board) =>
                workspace.confirmMove?.({ kind: "o1-scan", board }) ??
                Promise.resolve(false),
              (progress) => workspace.scanProgress?.("o1", progress),
              look,
            )
            .finally(() => workspace.scanProgress?.("o1", null))
        : printer.lastScan(look)
      ).finally(() => {
        if (look) {
          workspace.progress?.(null);
        }
      });
      if (!scan) {
        return {
          scanned: false,
          why: "The user didn't let the O1 scan its board: the scan under the drawing stays as it was.",
        };
      }
      step(
        workspace,
        start ? "Scan the O1's board" : "Fetch the scan of the O1's board",
        boardScanOperations(
          workspace.history.document,
          scan,
          shownPlate(workspace),
        ),
      );
      const { photo, zone, pieces, board } = scan;
      // Each piece with how exactly its outline follows its rim.
      const found = pieces.map((piece, at) => {
        const outline = scan.blanks?.[at];
        return outline ? { ...piece, outline } : piece;
      });
      const unsure = (scan.blanks ?? []).filter((blank) => !blank.sure).length;
      return {
        image: dataBytes(photo.src),
        type: "image/jpeg",
        text: `The ${board === "o1" ? "large" : "small"} board of the O1 (machine ${board}), ${photo.width} × ${photo.height} mm from 0, 0, scanned at ${photo.taken}. ${
          pieces.length === 0
            ? "No material found: the board is bare, or the search missed it; ask the user where it lies, then trace_blank with a point on it."
            : `Material found: ${JSON.stringify(found)}. The zone where objects belong: ${Math.round(zoneArea(zone))} mm² in ${zone.length} outline(s).${unsure > 0 ? ` ${unsure} piece(s) not sure: trace_blank with a point on each follows its rim.` : ""}`
        }${scan.time === undefined ? "" : ` The blanks took ${scan.time} ms to find.`}${byHandText(workspace)}`,
      } satisfies ToolImage;
    },
  }),
  tool({
    name: "trace_blank",
    title: "Trace a blank on the scan",
    description:
      "Traces the exact outline of a blank on the scan under the drawing, the O1's board (fetch_o1_scan) or the C1's mat (fetch_c1_scan), as the window's Trace blank and a click on it do: its rim followed across at the scan's full resolution to a fraction of a pixel, whatever its material, clear acrylic and glass too, and its shape fitted by lines, arcs where it is round, corners where they meet, and smooth curves where it is free; of a thick blank its top face. With x and y, a point in mm on the canvas on the blank or within 1.5 mm of its rim, it finds that blank by its rim closed round the point, also one that fetch_o1_scan missed or wasn't sure of; without them, every blank on the scan. Adds each outline as a helper path marked traced, which put_picture_on_part and the series take as the blank, and makes it a piece of the bed in place of what was found there, as one step; the canvas shows it growing exact. An outline drawn by hand on a scan is refused there: trace the blank instead. Returns each blank's id, box and area, how far its rim lies from the outline in mm (rms and max), its lines, arcs and curves, whether it was sure, whether it was found by its rim as clear material is, and how long it took in ms.",
    input: {
      x: mm("Across, of a point on the blank on the canvas").optional(),
      y: mm("Down, of a point on the blank on the canvas").optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id of the layer that takes the outlines; the top one that is neither locked nor hidden unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { x, y, layer }) => {
      if ((x === undefined) !== (y === undefined)) {
        throw new DocumentError(
          "A point on the blank takes both x and y; leave both out for every blank on the scan.",
        );
      }
      const { printer, cutter } = workspace;
      const pixels =
        printer?.picture?.bind(printer) ?? cutter?.picture.bind(cutter);
      if (!pixels) {
        throw new DocumentError(
          "This takes the window of Promptline, which reads the scans.",
        );
      }
      return traceBlanks(
        {
          document: () => workspace.history.document,
          pixels,
          search: printer?.blanks?.bind(printer) ?? blanksHere,
          commit: (label, operations) => {
            step(workspace, label, operations);
          },
          show: workspace.progress,
          layer,
        },
        x === undefined || y === undefined ? undefined : [x, y],
      );
    },
  }),
  // The series on the O1's board: a design onto loose blanks, the prints onto the parts
  // that the X1 cut, and a jig for a series, made and filled.
  tool({
    name: "place_on_blanks",
    title: "Place a design onto loose blanks",
    description:
      "Puts a design onto each blank that the scan of the O1's board under the drawing found, such as keychains, coasters or tags laid loose on the board, as one step: xTool Studio's batch fill. Where the design lies on one blank already, as the user placed and sized it there, every blank of the same outline takes it the same way, turned and moved as that blank lies, its holes and corners where they are; every other blank takes it in its middle, turned as the blank lies and made smaller where it doesn't fit, never larger, and the blanks of its outline after it alike. A design on the plate of the scan goes onto the first blank itself; one on another plate stays, and every blank takes a copy, each copy of several objects a group. For the next round of a series, once the user printed, laid new blanks and scanned them, call it again: the drawing keeps which objects are the design and which its prints, so without ids, or with the design or any of its prints, it takes the design, takes the prints of the round before away (removed) and lays it onto the new blanks as it lay on the one before; prints that somebody changed since stay (stayed) and print again unless they are deleted. The canvas shows the blanks outlined and each copy gliding onto its blank. With fetch, the newest scan of the board, from xTool Studio or Promptline, is put under the plate made on that board first, a new plate where none is, the artboard staying; without it, the scan must lie under the drawing already (fetch_o1_scan). Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate counted from 1, how many blanks, the blank that the design lay on (from, counted from 1), how many copies were made smaller, and the ids on each blank.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design; the drawn objects of the plate shown, else of the first plate with any, unless given`,
        ),
      margin: mm(
        "How far the design keeps from the edges of each blank, 2 unless given",
      )
        .nonnegative()
        .optional(),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, margin, fetch }) => {
      const placed = await placeOnBlanks(seriesDeps(workspace), {
        ids: ids ? idsOf(workspace.history.document, ids) : undefined,
        margin,
        fetch,
      });
      return { ...placed, plate: placed.plate + 1 };
    },
  }),
  tool({
    name: "print_onto_cut_parts",
    title: "Print onto the parts that the X1 cut",
    description:
      "Cut first, then print: the X1 cut the parts of a design, the user laid them loose on the O1's board and scanned it. Tells each outline that the scan under the drawing found by its shape as the part of the design that it is, wherever it lies and however it lies turned, also turned over and touching another part, and lays that part's print exactly onto it, as one step: no marks, no burnt printed edges. The parts are the closed shapes that the X1 cuts (process cut) on the design's plate, the first plate other than the scan's that cuts unless plate says; a part's print is each object of the O1's processes (engrave or print-and-cut) whose middle lies on it, the smallest part it lies on. A part turned over takes no print unless mirrored is true, as its back lies up: tell the user to turn it over and scan again. The canvas shows the outlines found, blue those that took a print, orange the others, and each print gliding onto its part. Refuses without a scan of the O1's board under the drawing: fetch_o1_scan puts the newest under it (start: true scans anew), or pass fetch. Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate of the scan counted from 1, how many parts the design has and how many took their print, the parts not found (missing), turned over (turned) and touching another, counted from 1 in the order that a reader goes, how many outlines found are no part (strangers, such as an offcut), and the ids of each print by its part. Called again for the next parts of the same plate, once they are scanned, it takes the prints of the round before away (removed), but those that somebody changed since (stayed).",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate of the design that the X1 cut, by its number from 1 or its name",
        ),
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design's cut lines and prints; all of its plate unless given`,
        ),
      mirrored: z
        .boolean()
        .optional()
        .describe(
          "Whether a part turned over takes its print mirrored, onto its back; false unless given",
        ),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first; false unless given",
        ),
    },
    readOnly: false,
    run: async (workspace, { plate, ids, mirrored, fetch }) => {
      const document = workspace.history.document;
      const printed = await printOntoCutParts(seriesDeps(workspace), {
        plate: plate === undefined ? undefined : plateNamed(document, plate),
        ids: ids ? idsOf(document, ids) : undefined,
        mirrored,
        fetch,
      });
      return { ...printed, plate: printed.plate + 1 };
    },
  }),
  tool({
    name: "make_jig",
    title: "Make a jig for a series",
    description: `Makes a jig for a series of blanks, as one step: a sheet that the X1 cuts from plywood or acrylic with a pocket for each blank, its outline and a clearance round it (${JIG_CLEARANCE} mm unless given), a notch at the top of each to lift the blank out, ${JIG_WEB} mm between the pockets, the jig's bottom right corner cut off so that it lies only one way round, and an L-shaped corner stop (stop, true unless false), which lies in the top left corner of the O1's board with the jig against it. As many pockets as fit a sheet that both the X1 and the board take (count fewer), the blank turned where more fit. On a plate of the X1, the one shown where it is empty and made on the X1, else a new one; one group that keeps the jig, so that fill_jig fills it, and save_template keeps it for later. The blank is the largest closed outline of the objects given (ids), else the blank of the scan of the O1's board numbered piece (1 unless given), with fetch the newest scan put under the drawing first. Untried on a real O1. Returns the group, the plate counted from 1, the pockets, the jig's size in mm, where its corner lies on the board against the stop and the clearance.`,
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(`${GROUPED}: the outline of a blank`),
      piece: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The blank of the scan of the O1's board by its number from 1, in the order that a reader goes, where no ids are given",
        ),
      count: z
        .number()
        .int()
        .min(1)
        .max(MAX_POCKETS)
        .optional()
        .describe("How many pockets at most; as many as fit unless given"),
      clearance: mm("The room round each blank in its pocket")
        .nonnegative()
        .max(5)
        .optional(),
      board: z
        .enum(["o1", "o1-small"])
        .optional()
        .describe(
          "The board of the O1 that the jig lies on: o1 the large one unless given, or that of the scan",
        ),
      stop: z
        .boolean()
        .optional()
        .describe("Whether the corner stop is cut with it; true unless given"),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first, for its blank",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, ...options }) => {
      const document = workspace.history.document;
      const outline = ids ? idsOf(document, ids) : undefined;
      noHandDrawnOutline(document, outline ?? []);
      const made = await makeJig(seriesDeps(workspace), {
        ...options,
        ids: outline,
      });
      return { ...made, plate: made.plate + 1 };
    },
  }),
  tool({
    name: "fill_jig",
    title: "Print into a jig",
    description:
      "Puts a design into every pocket of a jig on the O1's board, as one step, so that the O1 prints them all in one job: on the plate made on the jig's board, the one shown where it is, else a new one; the jig's outline and blanks there as helpers, which nothing prints, where the scan of the board under the drawing finds the jig (by scan) or where its corner stop puts it (by stop), the scan first where it finds it unless by says; the design in the middle of the blank in each pocket, turned as the blank lies and made smaller where it doesn't fit, never larger. A design on that plate goes into the first pocket itself, one elsewhere stays. Called again for the next blanks in the jig, with the design, one of its prints or without ids, it takes the design and takes the prints of the round before away (removed), but those that somebody changed since (stayed). The canvas shows the jig outlined and each copy gliding into its pocket. The jig is that of make_jig or one that insert_template brought back, the newest unless jig names it. Nothing is printed: the user prints in xTool Studio. Untried on a real O1. Returns the plate counted from 1, how the jig was placed (by), the pockets, how many copies were made smaller, and the ids in each pocket.",
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          `${GROUPED}: the design; the drawn objects of the plate shown, else of the first plate with any, unless given`,
        ),
      jig: z
        .string()
        .optional()
        .describe(
          "The group of the jig by its id or name; the newest unless given",
        ),
      by: z
        .enum(["stop", "scan"])
        .optional()
        .describe(
          "Where the jig lies: against its corner stop, or where the scan finds it; the scan where it finds it unless given",
        ),
      margin: mm(
        "How far the design keeps from the edges of each blank, 2 unless given",
      )
        .nonnegative()
        .optional(),
      fetch: z
        .boolean()
        .optional()
        .describe(
          "Whether to put the newest scan of the O1's board under the drawing first, to find the jig on it",
        ),
    },
    readOnly: false,
    run: async (workspace, { ids, jig, ...options }) => {
      const document = workspace.history.document;
      const group = jig === undefined ? undefined : groupNamed(document, jig);
      if (jig !== undefined && !group) {
        throw new DocumentError(
          `No group is named ${jig}: make_jig makes a jig, and without jig the newest is filled.`,
        );
      }
      const filled = await fillJig(seriesDeps(workspace), {
        ...options,
        ids: ids ? idsOf(document, ids) : undefined,
        group: group?.id,
      });
      return { ...filled, plate: filled.plate + 1 };
    },
  }),
  tool({
    name: "read_bed",
    title: "Read the bed",
    description:
      "What the document knows of the bed of the X1 or the mat of the C1: its photo (camera far, near, scan or board, time, thickness, place), whether the canvas shows it (shown) and what was found on it (found), as the toggles Photo/Scan and Material detection of the status bar, and whether the project keeps it, the zone where objects belong, its outlines in mm; every piece of material that the photo found, numbered from 1 in the order that a reader goes, with its box, area, holes and outline in mm; and every holder that holds one down, such as a clamp, numbered the same way, and whether an area kept free covers it (keptFree); the outlines straight within half a mm. With photo, the photo itself too. Also whether an X1 and a C1 are paired. Each answer carries the version of the drawing that it read: with that version as since, it gives the toggles and the pairs and of the rest only what changed after it, unchanged where nothing did; a version too old or unknown gives all, with sinceUnknown.",
    input: {
      photo: z.boolean().optional().describe("Also the photo, to look at"),
      since: z
        .string()
        .min(1)
        .max(40)
        .optional()
        .describe(
          "The version that an earlier answer of read_bed, get_document or list_parts gave: only what changed after it",
        ),
    },
    readOnly: true,
    run: (workspace, { photo, since }) => {
      const document = workspace.history.document;
      const { before, said } = versionOf(document, since);
      const bed = document.bed;
      const found = bedSummary(workspace, document);
      const status = {
        shown: found.shown,
        found: found.found,
        paired: workspace.laser?.status().paired ?? false,
        c1Paired: workspace.cutter?.status().paired ?? false,
        o1Paired: workspace.printer?.status().paired ?? false,
      };
      let summary: Record<string, unknown> = { ...said, ...found, ...status };
      // Since a version: the toggles and the pairs, which are no part of the drawing,
      // and of the rest only what changed.
      if (before) {
        const was = bedSummary(workspace, before) as Record<string, unknown>;
        const changed = Object.entries(found).filter(
          ([key, value]) => JSON.stringify(value) !== JSON.stringify(was[key]),
        );
        summary = {
          ...said,
          ...status,
          ...Object.fromEntries(changed),
          ...(changed.length === 0
            ? { unchanged: "The bed is as it was at that version." }
            : {}),
        };
      }
      if (photo && bed?.photo) {
        const { src } = bed.photo;
        return {
          image: dataBytes(src),
          type: src.startsWith("data:image/png") ? "image/png" : "image/jpeg",
          text: JSON.stringify(summary),
        } satisfies ToolImage;
      }
      return summary;
    },
  }),
];
