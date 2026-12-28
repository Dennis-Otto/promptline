/**
 * The tools that an agent changes a document with, as
 * docs/decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md decides:
 * each call is one step of the history, with the agent as its author, and every length
 * is in millimetres. The files beside this one hold them by subject, as plain functions;
 * here is the list of them all, in the order in which an agent reads it, and the tool
 * that runs several of them. server.ts serves them over MCP.
 */
import { z } from "zod";
import { APPROVAL_TOOLS } from "./approval-tools.ts";
import { ARRANGE_TOOLS, GROUP_TOOLS } from "./arrange-tools.ts";
import { ASSEMBLY_TOOLS } from "./assembly-tools.ts";
import { atommTools } from "./atomm-tools.ts";
import { BLANK_TOOLS } from "./blank-tools.ts";
import { CAMERA_TOOLS } from "./camera-tools.ts";
import { CODE_TOOLS } from "./code-tools.ts";
import { CRYSTAL_TOOLS } from "./crystal-tools.ts";
import { DEVICE_TEST_TOOLS } from "./device-test-tools.ts";
import { DOCUMENT_TOOLS } from "./document-tools.ts";
import { EXPORT_TOOLS, IMPORT_TOOLS } from "./file-tools.ts";
import { FIT_TOOLS } from "./fit-tools.ts";
import { GENERATOR_TOOLS } from "./generator-tools.ts";
import { GUIDE_TOOLS } from "./guide-tools.ts";
import { HISTORY_TOOLS } from "./history-tools.ts";
import { KERF_TOOLS } from "./kerf-tools.ts";
import { MATERIAL_TOOLS } from "./material-tools.ts";
import { NAME_LIST_TOOLS } from "./name-list-tools.ts";
import { NAME_TOOLS } from "./name-tools.ts";
import { OBJECT_TOOLS } from "./object-tools.ts";
import { ORDER_TOOLS } from "./order-tools.ts";
import { PART_TOOLS } from "./part-tools.ts";
import { PASS_TOOLS } from "./pass-tools.ts";
import { PATH_TOOLS, STROKE_TOOLS } from "./path-tools.ts";
import { PICTURE_MAKER_TOOLS } from "./picture-maker-tools.ts";
import {
  PICTURE_PLACE_TOOLS,
  stickerFromPicture,
  TRACE_TOOLS,
} from "./picture-place-tools.ts";
import { ENGRAVE_TOOLS, PICTURE_TOOLS } from "./picture-tools.ts";
import { PLATE_TOOLS, XTOOL_FILE_TOOLS } from "./plate-tools.ts";
import { PREVIEW_TOOLS } from "./preview-tools.ts";
import { PRICE_TOOLS } from "./price-tools.ts";
import { FOLLOW_TOOLS, SIDE_TOOLS } from "./relation-tools.ts";
import { RESULT_TOOLS } from "./result-tools.ts";
import {
  KEPT_ITEMS,
  MAX_ANSWERS,
  MAX_CALLS,
  MAX_RESULT,
  REFUSED,
  REFUSED_WITH,
  runTools,
} from "./run-tools.ts";
import { SCAN_TOOLS } from "./scan-tools.ts";
import { SERIES_TOOLS } from "./series-tools.ts";
import { SHEET_TOOLS } from "./sheet-tools.ts";
import { SOLID_TOOLS } from "./solid-tools.ts";
import { SPLIT_TOOLS } from "./split-tools.ts";
import { STICKER_TOOLS } from "./sticker-tools.ts";
import { STOCK_TOOLS } from "./stock-tools.ts";
import { TEXT_TOOLS } from "./text-tools.ts";
import { WEB_TOOLS } from "./web-tools.ts";
import { WINDOW_TOOLS } from "./window-tools.ts";
import { isToolImage, type Tool, tool } from "./workspace.ts";
import { WRAP_TOOLS } from "./wrap-tools.ts";

export const TOOLS: readonly Tool[] = [
  ...DOCUMENT_TOOLS,
  ...SHEET_TOOLS,
  ...EXPORT_TOOLS,
  ...OBJECT_TOOLS,
  ...MATERIAL_TOOLS,
  ...ORDER_TOOLS,
  ...RESULT_TOOLS,
  ...BLANK_TOOLS,
  ...STOCK_TOOLS,
  ...SERIES_TOOLS,
  ...NAME_TOOLS,
  ...NAME_LIST_TOOLS,
  ...STICKER_TOOLS,
  ...PRICE_TOOLS,
  ...APPROVAL_TOOLS,
  ...PART_TOOLS,
  ...SPLIT_TOOLS,
  ...KERF_TOOLS,
  ...ARRANGE_TOOLS,
  ...PLATE_TOOLS,
  ...GUIDE_TOOLS,
  ...ASSEMBLY_TOOLS,
  ...SOLID_TOOLS,
  ...XTOOL_FILE_TOOLS,
  ...FIT_TOOLS,
  ...SCAN_TOOLS,
  ...CAMERA_TOOLS,
  ...GROUP_TOOLS,
  ...CODE_TOOLS,
  ...SIDE_TOOLS,
  ...PREVIEW_TOOLS,
  ...FOLLOW_TOOLS,
  ...PATH_TOOLS,
  ...PICTURE_TOOLS,
  ...PICTURE_MAKER_TOOLS,
  ...WRAP_TOOLS,
  ...TRACE_TOOLS,
  stickerFromPicture(() => TOOLS),
  ...PICTURE_PLACE_TOOLS,
  ...IMPORT_TOOLS,
  ...ENGRAVE_TOOLS,
  ...STROKE_TOOLS,
  ...TEXT_TOOLS,
  ...GENERATOR_TOOLS,
  ...WINDOW_TOOLS,
  tool({
    name: "run_tools",
    title: "Run several tools in one call",
    description: `Runs calls of the other tools in order, in one call, so that many changes take one round rather than one each, such as twenty texts, ten moves and an align: put the calls that don't need the answer of another into one run_tools. Each call is a tool by its name with its arguments, as it takes them alone; it works on what the calls before it left, but its arguments can't use their answers, such as a new id: give a new object a name and name it so in a later call, or put the call that needs the id into the next round. All the changes are one step of the history under the label, which one undo takes back, and the window shows each as it happens. Where a call that changes the drawing fails, the calls after it don't run and the changes before it are taken back, so nothing of run_tools stays: the error names the call, says why and gives the answers before it. A call that only reads and fails changes nothing: its answer says why (failed), and the others go on. A layer that you made and that a call leaves empty stays until the end of run_tools, and goes then where it is still empty. Render_preview, the geometry of the window (combine_shapes, add_contour and the like) and nesting run inside it too, each in turn; Escape ends a nesting, and with it run_tools. Up to ${MAX_CALLS} calls. Returns the answer of each call in order, one over ${MAX_RESULT} characters cut short (its lists to their first ${KEPT_ITEMS}), and shorter still where all of them come to more than ${MAX_ANSWERS}, the pictures after them, and how many steps of the history it made: 1, or 0 where nothing changed. Refused before anything runs, as it waits for the user, a machine or a model, or leaves what run_tools couldn't take back, each called on its own: ${Object.keys(REFUSED).join(", ")}; ${REFUSED_WITH}.`,
    input: {
      label: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe(
          'What the calls do together, as the history lists the step, in the language of the user, such as "Namen eintragen"',
        ),
      calls: z
        .array(
          z.object({
            tool: z
              .string()
              .min(1)
              .describe("The name of a tool, such as update_object"),
            args: z
              .record(z.string(), z.unknown())
              .optional()
              .describe("Its arguments, as the tool takes them alone"),
          }),
        )
        .min(1)
        .max(MAX_CALLS)
        .describe("The calls, in the order they run"),
    },
    readOnly: false,
    run: (workspace, request) =>
      runTools(workspace, request, TOOLS, isToolImage),
  }),
  // The print passes of a picture on the O1 (pass-tools.ts).
  ...PASS_TOOLS,
  ...CRYSTAL_TOOLS,
  // The projects of Atomm, read and imported (atomm-tools.ts).
  ...atommTools(() => TOOLS),
  ...DEVICE_TEST_TOOLS,
  // The history, back and forth in it, and the checkpoints (history-tools.ts).
  ...HISTORY_TOOLS,
  // The pages of the web (web-tools.ts).
  ...WEB_TOOLS,
];
