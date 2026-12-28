/**
 * run_tools: many calls of the tools of Promptline in one call of an agent, so that a
 * design of many small changes, such as twenty names, ten moves and an align, takes
 * one round of the model rather than one round each, which made the user wait most.
 * Its changes are one step of the history, which one undo takes back; the window draws
 * each as it happens, as the user watches; and a call that fails takes back the calls
 * before it, so that nothing of it stays half done.
 */
import type { z } from "zod";
import type { History, Transaction } from "../../shared/document/history.ts";
import { stillEmpty } from "../../shared/document/layer-removal.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { argumentsOf } from "./arguments.ts";
import { stillAsked, whyEnded } from "./asked.ts";
import type { Tool, ToolImage, Workspace } from "./workspace.ts";

/** The most calls that one run_tools takes. */
export const MAX_CALLS = 200;

/** The longest answer of one call, in characters of its JSON, before it is cut. */
export const MAX_RESULT = 3_000;

/**
 * The longest answer of run_tools, in characters of the JSON of all its answers, about
 * 10,000 tokens: above it, each answer is cut shorter, as an agent gets no answer of a
 * tool that is far longer. No answer is cut below LEAST_RESULT.
 */
export const MAX_ANSWERS = 40_000;
export const LEAST_RESULT = 200;

/** How many items of a long list, and how many characters of a long text, an answer that is cut keeps. */
export const KEPT_ITEMS = 10;
export const KEPT_CHARACTERS = 200;

export { LIVE_PAUSE, livePause } from "./live-pause.ts";

/** Why a step of the history can't go inside run_tools. */
const IN_HISTORY =
  "run_tools is one step of the history itself: call it before or after run_tools";
/** Why a tool that works a machine can't go inside run_tools. */
const MACHINE =
  "it works the user's X1, C1 or O1 and may ask the user first: call it on its own";
/** Why what the user says of a job can't go inside run_tools. */
const RESULTS =
  "it changes what the user's materials know of their jobs, which run_tools couldn't take back: call it on its own";
/** Why a change of the user's orders can't go inside run_tools. */
const ORDERS =
  "it changes the user's list of orders, which run_tools couldn't take back: call it on its own";
/** Why a change of the user's library can't go inside run_tools. */
const LIBRARY =
  "it changes the user's library, which run_tools couldn't take back if a later call failed: call it on its own";
/** Why a change of the settings can't go inside run_tools. */
const SETTINGS =
  "it changes a setting that holds for every project, which run_tools couldn't take back if a later call failed: call it on its own";
/** Why what the chat offers the user can't go inside run_tools. */
const OFFERED =
  "it offers the user something in the chat, which run_tools couldn't take back: call it on its own, after the changes";
/** Why the picture model can't go inside run_tools. */
const PICTURES =
  "it waits for the picture model and for the user's choice: call it on its own";

/**
 * The tools that run_tools doesn't take, whatever their arguments, each with why: those
 * that wait for the user, a machine or a model for long, and those that leave something
 * outside the history, which run_tools couldn't take back where a later call fails. The
 * test finds each tool that reaches such a part of the app by its code.
 */
export const REFUSED: Readonly<Record<string, string>> = {
  run_tools: "run_tools doesn't run inside itself: put all the calls into one",
  undo: IN_HISTORY,
  redo: IN_HISTORY,
  checkpoint: IN_HISTORY,
  restore_checkpoint: IN_HISTORY,
  generate_pictures: PICTURES,
  make_wrap_picture: PICTURES,
  wait_for_pictures: PICTURES,
  cancel_pictures:
    "it stops a job of pictures, which run_tools couldn't start again: call it on its own",
  personalize_picture: PICTURES,
  change_picture_region: PICTURES,
  change_name: PICTURES,
  draw_names: PICTURES,
  review_names:
    "it shows the names to read them, and keeps the drafts taken with the design, which run_tools couldn't take back: call it on its own",
  upscale_picture:
    "it makes a picture sharp for minutes, tile by tile: call it on its own",
  cut_out_object:
    "SAM may download first and sees the picture for seconds: call it on its own",
  draw_as_lines:
    "its model may download first and draws for seconds: call it on its own",
  read_text:
    "Tesseract may download its language data first and reads for seconds: call it on its own",
  sticker_from_picture:
    "it waits a minute or two for the picture model: call it on its own",
  open_in_xtool: "it opens xTool Studio: call it on its own, after the changes",
  open_step_in_xtool:
    "it opens xTool Studio: call it on its own, after the changes",
  measure_device_offset: SETTINGS,
  set_laser_modules: SETTINGS,
  save_xtool_files: "the user chooses a folder for it: call it on its own",
  export_file:
    "it offers the user a file in the chat, which run_tools couldn't take back: call it on its own, after the changes",
  export_crystal:
    "it offers the user a file in the chat, which run_tools couldn't take back: call it on its own, after the changes",
  make_assembly_guide: OFFERED,
  edit_assembly_guide: OFFERED,
  render_product: OFFERED,
  make_approval_sheet: OFFERED,
  offer_3d_view: OFFERED,
  import_atomm:
    "it downloads a file of Atomm, and may wait for the user to sign in there: call it on its own",
  save_project:
    "the user may choose a file for it in a dialog: call it on its own, after the changes",
  save_machine: LIBRARY,
  capture_bed: MACHINE,
  capture_detail_photo: MACHINE,
  measure_height: MACHINE,
  align_camera: MACHINE,
  live_view: MACHINE,
  fetch_c1_scan: MACHINE,
  align_to_marks: MACHINE,
  build_in_solidcraft: MACHINE,
  show_3d: MACHINE,
  read_from_solidcraft: MACHINE,
  wait_for_solidcraft: MACHINE,
  add_order: ORDERS,
  update_order: ORDERS,
  mark_run: ORDERS,
  delete_order: ORDERS,
  add_result: RESULTS,
  delete_result: RESULTS,
  keep_values: RESULTS,
  make_again: "it opens xTool Studio: call it on its own",
  add_material: LIBRARY,
  update_material: LIBRARY,
  remove_material: LIBRARY,
  restore_materials: LIBRARY,
  save_preset: LIBRARY,
  rename_preset: LIBRARY,
  add_material_sample: LIBRARY,
  save_blank: LIBRARY,
  delete_blank: LIBRARY,
  save_stock: LIBRARY,
  delete_stock: LIBRARY,
  book_out: LIBRARY,
  save_template: LIBRARY,
  rename_template: LIBRARY,
  // It puts the rubber of the stamp into a library that has none.
  make_stamp: LIBRARY,
};

/** The calls that refusedWith refuses by their arguments, as the description of run_tools names them. */
export const REFUSED_WITH =
  "vectorize_picture with prepare or saveSvg, remove_background unless method is plain, make_depth_map with method picture-model, export_svg with save, quote_price with pdf, add_iron_on_template unless guide is false, add_3d_model and unfold_model with a picture, unfold_model, make_flat_parts and assemble_parts with solidcraft, set_bed_photo with shown or found, fetch_o1_scan with start, and cut_scan unless from is photo or fetch is false";

/** A picture that the user sent, by its path, whose subject becomes a model of 3D. */
const PICTURE_FILE = /\.(png|jpe?g|webp)$/i;

/**
 * Why run_tools doesn't take a call of a tool with its arguments, as the tool reads
 * them, where only some arguments wait for the user or a machine; null where it takes
 * it. vectorize_picture waits where a model prepares the picture or the user saves the
 * drawing, remove_background where ISNet may download and cut the subject out, export_svg
 * where the user saves it, quote_price and add_iron_on_template where they offer a PDF,
 * make_depth_map where the picture model draws the depth map, which comes after the call,
 * fetch_o1_scan where it scans the O1's board anew, cut_scan unless it takes the photo or
 * scan already under the drawing, add_3d_model and unfold_model where TripoSR makes the
 * model, what waits for SolidCraft, and set_bed_photo where it turns the toggles of the
 * status bar, which are settings.
 */
export function refusedWith(
  name: string,
  args: Readonly<Record<string, unknown>>,
): string | null {
  if (name === "vectorize_picture") {
    if (args.prepare !== undefined && args.prepare !== "none") {
      return "with prepare, it waits for a model that prepares the picture, which may download first: call it on its own, or without prepare";
    }
    if (args.saveSvg === true) {
      return "with saveSvg, the user chooses where to save the drawing: call it on its own, or without saveSvg";
    }
  }
  if (name === "remove_background" && args.method !== "plain") {
    return "unless method is plain, ISNet may download first and cut the subject out for seconds: call it on its own, or with method plain";
  }
  if (name === "export_svg" && args.save === true) {
    return "with save, the user chooses where to save it: call it on its own, or without save";
  }
  if (name === "quote_price" && args.pdf === true) {
    return "with pdf, it offers the user a file in the chat: call it on its own, or without pdf";
  }
  if (name === "add_iron_on_template" && args.guide !== false) {
    return "unless guide is false, it offers the user a guide in the chat: call it on its own, or with guide false";
  }
  if (
    (name === "add_3d_model" || name === "unfold_model") &&
    (args.picture !== undefined || PICTURE_FILE.test(String(args.file)))
  ) {
    return "with a picture, it waits for TripoSR, which may download first and takes up to minutes: call it on its own";
  }
  if (
    (name === "assemble_parts" ||
      name === "unfold_model" ||
      name === "make_flat_parts") &&
    args.solidcraft === true
  ) {
    return "with solidcraft, it waits for SolidCraft: call it on its own, or without solidcraft";
  }
  if (
    name === "set_bed_photo" &&
    (args.shown !== undefined || args.found !== undefined)
  ) {
    return "with shown or found, it turns a toggle of the status bar, a setting that run_tools couldn't take back: call it on its own";
  }
  if (name === "make_depth_map" && args.method === "picture-model") {
    return "with the picture model, the depth map comes after the call, as a job of pictures: call it on its own, or with method local";
  }
  if (name === "fetch_o1_scan" && args.start === true) {
    return "with start, it scans the board in the user's O1 and asks the user first: call it on its own, or without start";
  }
  if (name === "cut_scan" && args.fetch !== false && args.from !== "photo") {
    return "it may fetch the last scan of the user's C1 or O1: call it on its own, or with from photo for the photo or scan under the drawing";
  }
  return null;
}

/** What one call of run_tools asks for: a tool by its name, and its arguments. */
export interface Call {
  readonly tool: string;
  readonly args?: Readonly<Record<string, unknown>> | undefined;
}

/** What run_tools is asked for: the label of its step, and its calls in order. */
export interface RunRequest {
  readonly label: string;
  readonly calls: readonly Call[];
}

/** The answer of one call as run_tools gives it back: cut where it was long. */
export interface Answered {
  readonly tool: string;
  readonly result: unknown;
  /** Why a call that only reads failed, which changes nothing of the others. */
  readonly failed?: string;
  /** How many characters the whole answer had, where it was cut. */
  readonly cut?: number;
  /** How many pictures it showed, which follow the answer of run_tools in order. */
  readonly pictures?: number;
}

/** A picture that a call showed, which goes after the answer of run_tools. */
type Picture = Pick<ToolImage, "image" | "type">;

/** The answer of run_tools, without its pictures. */
export interface RunAnswer {
  readonly label: string;
  /** How many steps of the history its changes are: 1, none where nothing changed. */
  readonly steps: number;
  readonly results: readonly Answered[];
}

/**
 * An answer kept short: a text cut after KEPT_CHARACTERS, a list after KEPT_ITEMS
 * with how many more there were, and so on inside it.
 */
function shortened(value: unknown): unknown {
  if (typeof value === "string") {
    return value.length > KEPT_CHARACTERS
      ? `${value.slice(0, KEPT_CHARACTERS)}… (${value.length} characters)`
      : value;
  }
  if (Array.isArray(value)) {
    const kept = value.slice(0, KEPT_ITEMS).map(shortened);
    return value.length > KEPT_ITEMS
      ? [...kept, `… and ${value.length - KEPT_ITEMS} more`]
      : kept;
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, each]) => [key, shortened(each)]),
    );
  }
  return value;
}

/**
 * The answer of a call as run_tools gives it back: as it is up to so many characters,
 * MAX_RESULT unless told; longer, its lists and texts shortened, and where that is still
 * too long, its JSON cut off, with how long it was. A call answers the whole when called
 * alone.
 */
export function trimmed(
  value: unknown,
  most: number = MAX_RESULT,
): { result: unknown; cut?: number } {
  const whole = JSON.stringify(value ?? null);
  if (whole.length <= most) {
    return { result: value ?? null };
  }
  const short = shortened(value);
  const text = JSON.stringify(short);
  return {
    result: text.length <= most ? short : `${text.slice(0, most)}…`,
    cut: whole.length,
  };
}

/** An answer of a call before it is cut, with what run_tools says of it. */
interface Said extends Omit<Answered, "result" | "cut"> {
  readonly value: unknown;
}

/** The answers of the calls, each cut where it is long, and shorter where all of them together are. */
function cutAnswers(said: readonly Said[]): readonly Answered[] {
  const cut = (most: number) =>
    said.map(
      ({ tool, value, ...more }): Answered => ({
        tool,
        ...trimmed(value, most),
        ...more,
      }),
    );
  let most = MAX_RESULT;
  let answers = cut(most);
  while (most > LEAST_RESULT && JSON.stringify(answers).length > MAX_ANSWERS) {
    most = Math.max(LEAST_RESULT, Math.floor(most / 2));
    answers = cut(most);
  }
  return answers;
}

/** The text of a picture's answer as data where it is JSON, else as it is. */
function readText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * The history as the calls of run_tools see it, and a tool that runs others: the history
 * itself, which notes each step that they commit, so that run_tools makes those one step,
 * or takes them back, and never a step that the user or another call made meanwhile.
 */
export function recording(history: History, made: Transaction[]): History {
  return new Proxy(history, {
    get(target, key) {
      if (key === "commit") {
        return (transaction: Transaction) => {
          const document = target.commit(transaction);
          // A transaction without operations makes no step.
          if (transaction.operations.length > 0) {
            made.push(target.steps.at(-1) as Transaction);
          }
          return document;
        };
      }
      // The history keeps its state in private fields, which only it may read.
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** What is wrong with the arguments of a call, as zod found it, in one line. */
function wrongArguments(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join("; ");
}

/** A call checked before anything runs: its tool, and its arguments as the tool reads them. */
interface Checked {
  readonly tool: Tool;
  readonly args: Record<string, unknown>;
}

/**
 * The calls, each checked before any of them runs: a DocumentError names the first
 * that names no tool, has wrong arguments or that run_tools doesn't take, and why.
 */
function checkedCalls(
  calls: readonly Call[],
  tools: readonly Tool[],
): Checked[] {
  return calls.map((call, at) => {
    const where = `Call ${at + 1} of ${calls.length}, ${call.tool},`;
    const nothing = "Nothing ran, so nothing changed.";
    const tool = tools.find((each) => each.name === call.tool);
    if (!tool) {
      throw new DocumentError(
        `${where} names no tool of Promptline. ${nothing}`,
      );
    }
    const refusedAlways = REFUSED[tool.name];
    if (refusedAlways) {
      throw new DocumentError(
        `${where} can't run inside run_tools: ${refusedAlways}. ${nothing}`,
      );
    }
    const parsed = argumentsOf(tool.input).safeParse(call.args ?? {});
    if (!parsed.success) {
      throw new DocumentError(
        `${where} has wrong arguments: ${wrongArguments(parsed.error)}. ${nothing}`,
      );
    }
    const refused = refusedWith(tool.name, parsed.data);
    if (refused) {
      throw new DocumentError(
        `${where} can't run inside run_tools: ${refused}. ${nothing}`,
      );
    }
    return { tool, args: parsed.data };
  });
}

/** The answers of calls as JSON, for the error of run_tools. */
function answersText(said: readonly Said[]): string {
  return said.length === 0 ? "none" : JSON.stringify(cutAnswers(said));
}

/**
 * Runs the calls of run_tools in order, each with the arguments that it gives, as the
 * tool would run alone; the changes of all of them are one step of the history under
 * the label, and the window gets each as it is made, with a pause after it to draw it
 * where the workspace has one. A call that only reads and fails changed nothing: its
 * answer says why, and the others go on. Where another call fails, the calls after it don't run, and
 * the steps of those before it are taken back, so that the drawing is as it was: the
 * DocumentError names the call, says why, and gives the answers before it. Returns the
 * answer of each call, cut where it is long, with the pictures that they showed after
 * it, and how many steps the changes are. A call that names no tool, has wrong
 * arguments or that run_tools doesn't take stops it before any call runs. Where whoever
 * asked is gone, as after Stop, the next call doesn't run, as one that failed.
 */
export async function runTools(
  workspace: Workspace,
  { label, calls }: RunRequest,
  tools: readonly Tool[],
  isImage: (result: unknown) => result is ToolImage,
): Promise<RunAnswer | ToolImage> {
  const checked = checkedCalls(calls, tools);
  const { history } = workspace;
  const { drawing } = history;
  const made: Transaction[] = [];
  // The layers that calls leave empty go at the end, as a later call may name them.
  const emptied = new Set<string>();
  const space: Workspace = {
    ...workspace,
    history: recording(history, made),
    emptied,
  };
  const said: Said[] = [];
  const pictures: Picture[] = [];
  for (const [at, { tool, args }] of checked.entries()) {
    const before = made.length;
    let result: unknown;
    try {
      stillAsked(workspace);
      result = await tool.run(space, args);
      stillAsked(workspace);
    } catch (error) {
      // A call that only reads, such as a picture that the window drew too late, changed
      // nothing: its failure is its answer, and the changes of the others stay.
      if (
        tool.readOnly &&
        error instanceof DocumentError &&
        made.length === before &&
        whyEnded(workspace) === null
      ) {
        said.push({ tool: tool.name, value: null, failed: error.message });
        continue;
      }
      const dropped = history.drop(made);
      // What a step of someone else on top keeps of it, as one step all the same.
      const kept = history.merge(made, label);
      if (dropped + kept > 0) {
        workspace.changed(history.document);
      }
      const back =
        before === 0
          ? "nothing had changed before it"
          : history.drawing !== drawing
            ? "the changes before it stay in the drawing that the user left, each a step that undo takes back"
            : kept === 0
              ? "the changes before it were taken back, so nothing of run_tools stays"
              : "a step was made meanwhile on top of changes before it, which stay as one step that undo takes back";
      throw new DocumentError(
        `Call ${at + 1} of ${calls.length}, ${tool.name}, failed: ${(error as Error).message} The calls after it didn't run, and ${back}. The answers before it: ${answersText(said)}`,
      );
    }
    if (isImage(result)) {
      const shown = [result, ...(result.more ?? [])].map(
        ({ image, type }): Picture => (type ? { image, type } : { image }),
      );
      pictures.push(...shown);
      said.push({
        tool: tool.name,
        value: readText(result.text),
        pictures: shown.length,
      });
    } else {
      said.push({ tool: tool.name, value: result });
    }
    // The window draws the change before the next call makes another.
    if (made.length > before && at < checked.length - 1) {
      await workspace.drawn?.();
    }
  }
  const gone = stillEmpty(history.document, emptied);
  if (gone.length > 0) {
    space.history.commit({
      label,
      author: { kind: "agent", client: workspace.client },
      operations: gone.map((id) => ({ type: "remove-layer", id })),
    });
  }
  const steps = history.merge(made, label);
  // The list of the history shows the steps as one, under the label.
  if (steps > 0) {
    workspace.changed(history.document);
  }
  const answer: RunAnswer = { label, steps, results: cutAnswers(said) };
  const [first, ...more] = pictures;
  return first
    ? {
        ...first,
        ...(more.length > 0 ? { more } : {}),
        text: JSON.stringify(answer),
      }
    : answer;
}
