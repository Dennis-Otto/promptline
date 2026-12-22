/**
 * The tools that a chat of Claude Code has at once. All of them together took 155,000
 * tokens of each request, more than half of what the model can keep in mind; of the rest
 * Claude Code reads the names alone, which the rules of the server name too, and looks a
 * tool up as it needs it. Those that nearly every chat needs are here, so that a common
 * order costs no round for a search: what draws, places, arranges, checks and shows a
 * design, and what hands it to the machine. Codex looks its tools up by itself.
 */
export const CORE_TOOLS: ReadonlySet<string> = new Set([
  // What there is, and what the user sees of it.
  "get_document",
  "list_parts",
  "list_plates",
  "list_steps",
  "measure",
  "read_bed",
  "render_preview",
  "show_pictures",
  "show_plate",
  // What draws.
  "add_contour",
  "add_finger_box",
  "add_icon",
  "add_picture",
  "add_shape",
  "add_text",
  "combine_shapes",
  "engrave_picture",
  "generate_pictures",
  "import_svg",
  "make_board_kit",
  "search_icons",
  "vectorize_picture",
  // What arranges and changes it.
  "add_layer",
  "add_plate",
  "align_objects",
  "duplicate_objects",
  "group_objects",
  "move_objects",
  "nest_objects",
  "remove_objects",
  "set_artboard",
  "transform_objects",
  "update_layer",
  "update_object",
  // What puts it together in 3D.
  "assemble_parts",
  "offer_3d_view",
  "place_parts",
  "set_joints",
  // What checks it, and hands it on.
  "acknowledge_findings",
  "check_document",
  "export_file",
  "list_materials",
  "open_in_xtool",
  "set_material",
  // What holds the work together.
  "checkpoint",
  "note_progress",
  "restore_checkpoint",
  "run_tools",
  "undo",
]);

/** What Claude Code reads of a tool to have it at once, however many the server has. */
export const AT_ONCE = { "anthropic/alwaysLoad": true } as const;
