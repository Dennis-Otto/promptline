/**
 * What the agent uses for each action of the window, so that it can do what the user
 * does there. Each action, by the key that test/window-actions.ts reads from what the
 * window is built of, has the tools that do the same, or a reason why the agent needs
 * none, from the short list WITHOUT. An action that a command of the registry runs too,
 * such as a button of the inspector, a shortcut or an item of a menu, takes the tools of
 * that command. test/agent-parity.test.ts fails on an action that has neither, on a
 * tool here that the server doesn't have, and on an entry whose action went away: a
 * new button of the window needs its tool, or its reason here.
 */

/** Why an action of the window needs no tool of the agent. */
export const WITHOUT = {
  hand: "it needs the user's own hand: a dialog of the system that chooses a file or a folder, pairing a device or the phone, a secret such as a key, or the user's answer to a question of the window",
  chat: "it is the user's side of the chat: what they write, attach, sketch, point at or look at there, and which model answers",
  window:
    "it arranges, opens or goes to a part of the window for the user, such as a panel, the sidebar, a menu, a picker or the search, and changes nothing of the drawing; what is chosen there is listed on its own",
  pointer:
    "it is a gesture of the pointer that picks a target or ends a pick, which the agent's tool takes as an argument",
  documents:
    "it opens, closes or switches documents and tabs; the agent works on the document of its chat",
  app: "it belongs to the app and not to a drawing: the settings, the updates, a report of a problem, the first setup",
  system:
    "it is an item of the menus of the system, such as Quit, Hide or Full Screen",
} as const;
export type Without = keyof typeof WITHOUT;

/** The tools that do what an action does, or why the agent needs none. */
export type Way = readonly string[] | Without;

/** A command of the registry of the window, as far as the parity reads it. */
export interface CommandOf {
  readonly id: string;
  readonly label: string;
  readonly of?: string;
  readonly acts?: readonly string[];
}

const same = (keys: readonly string[], way: Way) =>
  Object.fromEntries(keys.map((key) => [key, way]));

const DEVICES = [
  "capture_bed",
  "capture_detail_photo",
  "read_bed",
  "live_view",
  "measure_height",
  "align_camera",
  "add_test_cross",
  "fetch_c1_scan",
  "fetch_o1_scan",
  "set_bed_photo",
];
const MATERIALS = [
  "list_materials",
  "set_material",
  "add_material",
  "update_material",
  "remove_material",
  "restore_materials",
  "save_preset",
  "rename_preset",
  "add_material_sample",
];
const RESULTS = ["list_results", "add_result", "keep_values", "delete_result"];
const ORDERS = [
  "list_orders",
  "get_order",
  "add_order",
  "update_order",
  "mark_run",
  "make_again",
  "delete_order",
];
const SOLIDCRAFT = [
  "list_parts",
  "place_parts",
  "set_joints",
  "build_in_solidcraft",
  "read_from_solidcraft",
  "show_3d",
  "make_assembly_guide",
];
const ORDER = ["personalize_design", "make_series", "save_xtool_files"];
const NAME_LISTS = ["draw_names", "review_names", "lay_out_names"];
const IMPORT = ["import_svg", "add_picture", "import_xs"];
const BLANKS = ["list_blanks", "use_blank", "save_blank", "delete_blank"];

/** The tools of the user's stock, which the buttons of its sheet share. */
const STOCK = [
  "list_stock",
  "save_stock",
  "delete_stock",
  "find_offcut",
  "use_stock",
  "book_out",
];
const TEMPLATES = [
  "list_templates",
  "insert_template",
  "save_template",
  "rename_template",
];

/** Each action of the window by its key, and its way for the agent. */
export const PARITY: Readonly<Record<string, Way>> = {
  // The commands of the registry: the "+", the menus, "More …" and the search.
  ...same(
    ["command:polygon", "command:star", "command:hinge"],
    ["add_shape", "update_shape"],
  ),
  ...same(
    [
      "command:tag",
      "command:coaster",
      "command:gear",
      "command:dovetail",
      "command:tslot",
      "command:slot",
    ],
    ["add_part"],
  ),
  ...same(
    ["command:qr-code", "command:barcode", "command:act:code"],
    ["add_code"],
  ),
  "command:cake-topper": ["add_cake_topper", "update_cake_topper"],
  "command:finger-box": ["add_finger_box", "update_box"],
  ...same(
    ["command:mechanism", "command:act:mechanism:edit", "act:mechanism:edit"],
    ["add_mechanism", "update_mechanism"],
  ),
  "command:living-hinge": ["add_living_hinge"],
  "command:stretch": ["stretch_path"],
  "command:keep-slots": ["scale_keeping_slots", "transform_objects"],
  "command:assemble": ["assemble_parts"],
  "command:puzzle": ["add_puzzle"],
  ...same(
    ["command:card", "command:envelope", "command:folding-box"],
    ["add_folding", "update_folding"],
  ),
  "command:papercraft": ["unfold_model"],
  "command:flat-parts": ["make_flat_parts"],
  "command:wrap-picture": ["make_wrap_picture"],
  "command:test-grid": ["make_material_test"],
  "command:kerf-test": ["make_kerf_test"],
  "command:apply-kerf": ["apply_kerf"],
  "command:registration": ["add_registration_marks"],
  ...same(
    ["command:align-marks", "command:remove-align-marks"],
    ["add_alignment_marks"],
  ),
  "command:icon": ["search_icons", "add_icon"],
  "command:template": TEMPLATES,
  "command:import": IMPORT,
  // The card of a file that came in: its layers with what is done there.
  "click:data-import": ["import_svg", "update_layer"],
  "command:series": ["make_series"],
  "command:stamp": ["make_stamp"],
  "command:inlay": ["make_inlay"],
  // Its sheet, its seams and its button of the inspector do the same.
  ...same(
    ["command:split", "act:menu:split", "click:data-split", "click:data-seam"],
    ["split_part"],
  ),
  "command:act:sticker": ["make_sticker", "sticker_from_picture"],
  "command:act:weeding": ["add_weeding"],
  "command:act:vinyl": ["make_vinyl"],
  "command:act:iron-template": ["add_iron_on_template"],
  "command:act:sticker-sheet": ["add_sticker_sheet"],
  "command:peel-tabs": ["add_peel_tabs"],
  "command:act:letters:stencil": ["add_stencil_bridges"],
  "command:act:letters:weld": ["weld_letters"],
  "command:act:dimension": ["add_dimensions"],
  "command:save-cell-preset": ["save_preset"],
  "command:act:fits:place": ["count_fits"],
  "command:act:nest": ["nest_objects"],
  "command:act:nest:sheet": ["nest_objects"],
  ...same(
    ["command:act:repeat:grid", "command:act:repeat:circle"],
    ["repeat_objects"],
  ),
  "command:act:follow:pick": ["follow_side"],
  "command:act:follow:spread": ["spread_along_side"],
  "command:act:centre:pick": ["centre_on"],
  "command:act:fit-text": ["fit_text_in_shape"],
  ...same(
    [
      "command:act:align:left",
      "command:act:align:center",
      "command:act:align:right",
      "command:act:align:top",
      "command:act:align:middle",
      "command:act:align:bottom",
      "command:act:align:horizontal",
      "command:act:align:vertical",
      "command:act:space:horizontal",
      "command:act:space:vertical",
    ],
    ["align_objects"],
  ),
  "command:group": ["group_objects"],
  "command:ungroup": ["ungroup"],
  ...same(
    ["command:front", "command:forward", "command:backward", "command:back"],
    ["stack_objects"],
  ),
  ...same(
    ["command:flip-horizontal", "command:flip-vertical"],
    ["transform_objects"],
  ),
  ...same(
    ["command:act:contour:out", "command:act:contour:in"],
    ["add_contour"],
  ),
  "command:act:round": ["round_corners"],
  "command:act:along:pick": ["text_along"],
  "command:act:arcFrom:pick": ["text_radius_from"],
  "command:act:outline-stroke": ["outline_stroke"],
  ...same(
    [
      "command:union",
      "command:subtract",
      "command:intersect",
      "command:exclude",
    ],
    ["combine_shapes"],
  ),
  "command:edit-points": ["update_object"],
  "command:break-apart": ["break_apart"],
  ...same(["command:fill-holes", "command:fill-hole-here"], ["fill_holes"]),
  "command:remove-subpath-here": ["remove_subpaths"],
  "command:join": ["join_paths"],
  "command:normalize-paths": ["normalize_paths"],
  "command:smooth-paths": ["smooth_path"],
  "command:exact-paths": ["make_exact"],
  "command:name-in-design": ["mark_name", "change_name"],
  "command:names-list": NAME_LISTS,
  ...same(
    [
      "command:act:textAlign:left",
      "command:act:textAlign:center",
      "command:act:textAlign:right",
      "command:act:work:cut",
      "command:act:work:score",
      "command:act:work:engrave-vector",
      "command:act:work:engrave-raster",
      "command:act:work:print-and-cut",
      "command:act:work:none",
      "command:act:helper",
      "command:copy-style",
      "command:paste-style",
    ],
    ["update_object"],
  ),
  ...same(
    [
      "command:act:raster:optimize",
      "command:act:raster:none",
      "command:act:raster:grey",
      "command:act:raster:threshold",
      "command:act:raster:floyd-steinberg",
      "command:act:raster:atkinson",
      "command:act:raster:jarvis",
      "command:act:raster:stucki",
      "command:act:raster:ordered",
      "command:act:raster:halftone",
      "command:act:raster:invert",
      "command:act:raster:levels",
      "command:act:raster:reset",
    ],
    ["engrave_picture"],
  ),
  "command:compare-engraving": ["compare_engraving"],
  "command:act:vectorize": ["vectorize_picture"],
  ...same(["command:act:trace", "command:act:trace:colors"], ["trace_picture"]),
  "command:act:layered": ["make_layered_picture"],
  "command:remove-background": ["remove_background"],
  "command:cut-out-object": ["cut_out_object"],
  "command:read-text": ["read_text"],
  ...same(
    [
      "command:depth-map",
      "command:depth-map-picture-model",
      "command:depth-map-local",
    ],
    ["make_depth_map"],
  ),
  "command:act:crop": ["crop_picture"],
  "command:act:reserved": ["reserve_area", "update_object"],
  "command:keep-holders": ["reserve_area"],
  ...same(
    ["command:outline-piece", "command:outline-pieces"],
    ["outline_pieces"],
  ),
  "command:act:cut-order": ["order_cuts"],
  "command:devices": DEVICES,
  "command:materials": MATERIALS,
  "command:blanks": BLANKS,
  "command:stock": STOCK,
  "command:stock-fit": ["find_offcut"],
  "command:stock-book": ["book_out"],
  "command:solidcraft": SOLIDCRAFT,
  // The 3D view of Promptline: the agent offers it in the chat, and reports what it shows.
  "command:model3d": ["offer_3d_view"],
  "command:crystal3d": ["show_crystal", "render_crystal"],
  "command:orders": ORDERS,
  "command:prepare-order": ORDER,
  // The quote of the design, and its PDF.
  "command:quote": ["quote_price"],
  // The product as a photo before it is made, and the page that a customer approves.
  "command:product-picture": ["render_product"],
  "command:approval": ["make_approval_sheet"],
  "command:undo": ["undo"],
  "command:redo": ["redo"],
  "command:cut": ["duplicate_objects", "remove_objects"],
  ...same(
    [
      "command:copy",
      "command:paste",
      "command:paste-in-place",
      "command:duplicate",
    ],
    ["duplicate_objects"],
  ),
  "command:delete": ["remove_objects"],
  ...same(
    [
      "command:select-all",
      "command:select-same-color",
      "command:select-same-process",
      "command:tool:select",
      "command:layer-select",
    ],
    ["select_objects"],
  ),
  "command:refer": "chat",
  "command:export-selection": ["export_svg", "export_file"],
  ...same(
    ["command:tool:pen", "command:tool:rectangle", "command:tool:ellipse"],
    ["add_shape"],
  ),
  "command:tool:text": ["add_text"],
  "command:tool:measure": ["measure"],
  ...same(
    [
      "command:tool:hand",
      "command:zoom-fit",
      "command:zoom-selection",
      "command:zoom-actual",
      "command:grid",
      "command:snap",
      "command:outline-view",
      "command:material-view",
    ],
    ["set_view"],
  ),
  "command:live-view": ["live_view"],
  "command:save-preview": ["render_preview"],
  "command:clear-guides": ["set_guides"],
  ...same(
    [
      "command:panel:chat",
      "command:panel:layers",
      "command:panel:inspector",
      "command:panel:history",
      "command:panel:features",
      "command:act:work:layer",
      "command:act:work:material",
      "command:shortcuts",
    ],
    "window",
  ),
  ...same(
    [
      "command:file:new",
      "command:file:open",
      "command:file:sample",
      "command:file:new-tab",
      "command:tab-close",
      "command:tab-close-others",
      "command:tab-duplicate",
      "command:tab-reopen",
    ],
    "documents",
  ),
  ...same(["command:file:save", "command:file:save-as"], ["save_project"]),
  "command:file:import": IMPORT,
  "command:file:export": ["export_svg", "export_file"],
  "command:file:open-in-xtool": ["open_in_xtool"],
  "command:file:save-xtool": ["save_xtool_files"],
  "command:phone": "hand",
  ...same(
    ["command:chat-find", "command:chat-media", "command:dictate"],
    "chat",
  ),
  ...same(["command:settings", "command:report-problem"], "app"),
  "command:layer-duplicate": ["add_layer"],
  "command:layer-merge-down": ["remove_layer"],
  "command:layer-rename": ["update_layer"],
  ...same(["command:layer-up", "command:layer-down"], ["move_layer"]),

  // The menus of the app, where no command of the registry has their name.
  "menu:file.updates": "app",
  ...same(
    [
      "menu:tabs.next",
      "menu:tabs.previous",
      "key:tabs.next",
      "key:tabs.previous",
    ],
    "documents",
  ),
  ...same(
    [
      "menu:role:quit",
      "menu:role:about",
      "menu:role:services",
      "menu:role:hide",
      "menu:role:hideOthers",
      "menu:role:unhide",
      "menu:role:close",
      "menu:role:togglefullscreen",
      "menu:role:windowMenu",
    ],
    "system",
  ),
  // The menu Edit of macOS, which works on the field that has the cursor.
  ...same(
    ["menu:role:cut", "menu:role:copy", "menu:role:paste"],
    ["duplicate_objects", "remove_objects"],
  ),
  "menu:role:selectAll": ["select_objects"],

  // The sheet of the shortcuts, where no command of the registry has their name.
  ...same(["key:shortcuts.nudge", "key:shortcuts.nudgeFar"], ["move_objects"]),
  "key:shortcuts.escape": ["select_objects"],
  ...same(
    [
      "key:shortcuts.step",
      "key:shortcuts.stepFar",
      "key:shortcuts.stepFine",
      "key:shortcuts.enter",
    ],
    ["update_object"],
  ),
  "key:shortcuts.formula": ["update_object", "set_parameter"],
  "key:shortcuts.cancelPick": "pointer",
  ...same(
    [
      "key:window.zoomIn",
      "key:window.zoomOut",
      "key:shortcuts.zoom",
      "key:shortcuts.pan",
    ],
    ["set_view"],
  ),
  ...same(
    [
      "key:palette.searchLabel",
      "key:shortcuts.title",
      "key:shortcuts.nextPart",
      "key:shortcuts.previousPart",
    ],
    "window",
  ),

  // The controls of the page outside its sheets.
  ...same(
    [
      "page:id=toggle-grid",
      "page:id=grid-spacing",
      "page:id=toggle-snap",
      "page:id=toggle-outline",
      "page:id=toggle-look",
      "page:data-command=zoom-in",
      "page:data-command=zoom-out",
      "page:id=zoom",
      "click:data-zoom-level",
    ],
    ["set_view"],
  ),
  "page:id=zoom-open": "window",
  "click:data-more-steps": "window",
  "page:id=toggle-live": ["live_view"],
  "page:id=check": ["check_document"],
  "page:data-command=open-in-xtool": ["open_in_xtool"],
  "page:data-command=laser": DEVICES,
  "page:data-command=phone": "hand",
  ...same(
    [
      "page:data-command=file",
      "page:data-command=search",
      "page:data-command=sidebar",
      "page:data-command=add",
      "page:id=sidebar-grip",
    ],
    "window",
  ),
  ...same(["page:data-command=settings", "page:id=update-button"], "app"),
  ...same(
    [
      "page:name=chat-find",
      "page:class=chat-find-step",
      "page:class=chat-media-open",
      "page:class=chat-to-end",
      "page:class=attach",
      "page:class=attach sketch",
      "page:class=dictate",
      "page:class=dictation-discard",
      "page:name=prompt",
      "page:name=files",
      "page:type=submit",
      "page:class=stop",
      "page:id=chat-options-open",
      "page:id=chat-model",
      "page:id=chat-effort",
      "page:id=picture-model",
    ],
    "chat",
  ),
  "page:id=material": ["set_material"],
  // The style and the clear background of the chat's pictures are what
  // generate_pictures takes as style and clear; the project's style reference is
  // set_style_reference.
  ...same(
    ["page:id=picture-style", "page:id=picture-clear"],
    ["generate_pictures"],
  ),
  "page:id=picture-round": ["make_wrap_picture"],
  ...same(
    [
      "page:id=style-reference",
      "click:data-style-use",
      "click:data-style-remove",
    ],
    ["set_style_reference"],
  ),
  "click:data-cancel-job": ["cancel_pictures", "wait_for_pictures"],
  "act:ppi": ["bring_picture_to_500_ppi"],
  // The photo or the scan of the bed and the material found on it: shown, hidden or
  // taken out, as set_bed_photo does with shown, found and remove.
  ...same(
    [
      "command:photo-view",
      "command:found-view",
      "command:remove-photo",
      "page:id=toggle-photo",
      "page:id=toggle-found",
    ],
    ["set_bed_photo", "read_bed"],
  ),
  "page:id=add-layer": ["add_layer"],
  "page:id=keep-checkpoint": ["checkpoint"],

  // The sheets.
  "sheet:alert": "hand",
  ...same(
    [
      "sheet:problem-sheet",
      "sheet:update-sheet",
      "sheet:setup-sheet",
      "sheet:settings",
    ],
    "app",
  ),
  ...same(
    [
      "sheet:sketch-sheet",
      "sheet:recipe-sheet",
      "sheet:recipe-values",
      "sheet:media-sheet",
    ],
    "chat",
  ),
  ...same(["sheet:palette", "sheet:shortcuts"], "window"),
  "sheet:phone-sheet": "hand",
  "sheet:model-sheet": ["offer_3d_view"],
  "sheet:crystal-sheet": ["show_crystal", "render_crystal"],
  "sheet:code-sheet": ["add_code"],
  "sheet:stamp-sheet": ["make_stamp"],
  "sheet:region-sheet": ["change_picture_region"],
  "sheet:weeding-sheet": ["add_weeding"],
  "sheet:vinyl-sheet": ["make_vinyl"],
  "sheet:iron-template-sheet": ["add_iron_on_template"],
  "sheet:sticker-sheet": ["make_sticker", "add_sticker_sheet"],
  "sheet:folding-sheet": ["add_folding", "update_folding"],
  "sheet:papercraft-sheet": ["unfold_model"],
  "sheet:flat-sheet": ["make_flat_parts"],
  "sheet:wrap-sheet": ["make_wrap_picture"],
  "click:data-wrap": ["make_wrap_picture"],
  "sheet:icon-sheet": ["search_icons", "add_icon"],
  "sheet:lettering-sheet": ["mark_name", "change_name", "save_template"],
  "click:data-lettering": ["mark_name", "change_name", "save_template"],
  "sheet:names-sheet": NAME_LISTS,
  "click:data-names": NAME_LISTS,
  "sheet:blank-sheet": BLANKS,
  "sheet:stock-sheet": STOCK,
  "sheet:template-sheet": TEMPLATES,
  "sheet:materials-sheet": MATERIALS,
  "sheet:orders-sheet": ORDERS,
  // How a job came out: a word on each process, and the values that the material takes.
  "sheet:result-sheet": RESULTS,
  "sheet:preset-sheet": ["save_preset", "apply_preset", "rename_preset"],
  "sheet:grid-sheet": ["make_material_test"],
  "sheet:kerf-sheet": ["make_kerf_test"],
  "sheet:laser-sheet": DEVICES,
  "sheet:vector-sheet": ["vectorize_picture", "trace_picture"],
  "sheet:compare-sheet": ["compare_engraving"],
  "sheet:layered-sheet": ["make_layered_picture"],
  "sheet:inlay-sheet": ["make_inlay"],
  "sheet:split-sheet": ["split_part"],
  "sheet:order-sheet": ORDER,
  "sheet:quote-sheet": ["quote_price"],
  "sheet:product-sheet": ["render_product"],
  "sheet:approval-sheet": ["make_approval_sheet"],
  "sheet:series-sheet": ["make_series"],
  "sheet:box-sheet": ["add_finger_box", "update_box"],
  // The editor of a guide, and the swap of a picture of one of its steps.
  "sheet:guide-editor": ["edit_assembly_guide"],
  // The logo of the workshop, among the settings.
  "click:data-picture": "app",
  "click:data-swap": ["edit_assembly_guide"],
  "sheet:topper-sheet": ["add_cake_topper", "update_cake_topper"],
  "sheet:mechanism-sheet": ["add_mechanism", "update_mechanism"],
  "sheet:living-sheet": ["add_living_hinge"],
  "sheet:stretch-sheet": ["stretch_path"],
  "sheet:slots-sheet": ["scale_keeping_slots", "transform_objects"],
  "click:data-assemble": ["assemble_parts"],

  // The fields of the inspector.
  ...same(
    [
      "field:x",
      "field:y",
      "field:width",
      "field:height",
      "field:rotation",
      "field:cornerRadius",
      "field:fill",
      "field:stroke",
      "field:strokeWidth",
      "field:pointX",
      "field:pointY",
      "field:text",
      "field:fontSize",
      "field:capHeight",
      "field:letterSpacing",
      "field:lineHeight",
      "field:arc",
      "field:tabs",
      "field:tabWidth",
    ],
    ["update_object"],
  ),
  "field:roundDiameter": ["transform_objects"],
  ...same(
    [
      "field:threshold",
      "field:brightness",
      "field:contrast",
      "field:gamma",
      "field:sharpen",
      "field:linesPerMm",
      "field:cell",
    ],
    ["engrave_picture"],
  ),
  ...same(
    [
      "field:sides",
      "field:points",
      "field:radius",
      "field:outer",
      "field:inner",
      "field:slit",
      "field:bridge",
      "field:spacing",
    ],
    ["update_shape"],
  ),
  ...same(
    [
      "field:teeth",
      "field:module",
      "field:bore",
      "field:material",
      "field:slots",
      "field:slotStep",
      "field:slotDepth",
      "field:boardLength",
      "field:boardBreadth",
      "field:tails",
      "field:tailDepth",
      "field:tailAngle",
      "field:screw",
      "field:screwLength",
      "field:nut",
      "field:nutThickness",
      "field:nutAt",
      "field:tagLength",
      "field:tagBreadth",
      "field:tagCorner",
      "field:hole",
      "field:diameter",
      "field:scallops",
      "field:slotLength",
      "field:slotWidth",
    ],
    ["add_part"],
  ),
  ...same(
    ["field:columns", "field:rows", "field:knob", "field:seed", "field:frame"],
    ["add_puzzle"],
  ),
  ...same(
    [
      "field:boxWidth",
      "field:depth",
      "field:boxHeight",
      "field:thickness",
      "field:finger",
      "field:kerf",
    ],
    ["update_box"],
  ),
  "field:partThickness": ["place_parts"],
  ...same(
    [
      "field:foldLength",
      "field:foldWidth",
      "field:foldHeight",
      "field:board",
      "field:glueFlap",
      "field:cardWidth",
      "field:cardHeight",
    ],
    ["update_folding"],
  ),
  ...same(["field:artboardWidth", "field:artboardHeight"], ["set_artboard"]),
  ...same(
    [
      "field:cupTop",
      "field:cupBottom",
      "field:cupHandle",
      "act:cup-grip:*",
      "act:cup-motor:*",
    ],
    ["set_cup"],
  ),
  ...same(
    [
      "field:crystalDepth",
      "field:crystalMargin",
      "field:crystalPitch",
      "field:crystalLayer",
      "act:crystal-shape:*",
      "act:crystal-block:*",
    ],
    ["set_crystal"],
  ),
  ...same(
    [
      "field:crystalZ",
      "field:crystalReach",
      "field:crystalDensity",
      "field:crystalLayers",
      "act:crystal-form:*",
      "act:crystal-fill:*",
      "act:crystal-invert",
    ],
    ["place_in_crystal"],
  ),
  ...same(
    ["act:crystal-show", "click:data-crystal-view"],
    ["show_crystal", "render_crystal"],
  ),
  "click:data-crystal-export": ["export_crystal"],
  // A picture's subject made a model of 3D, as add_3d_model does with picture.
  "act:crystal-model3d": ["add_3d_model"],
  ...same(
    ["field:machineName", "field:machineFinest", "field:machineLines"],
    ["save_machine"],
  ),
  ...same(
    [
      "field:topperText",
      "field:topperHeight",
      "field:stakes",
      "field:stakeLength",
      "field:stakeWidth",
      "field:point",
    ],
    ["update_cake_topper"],
  ),

  // The buttons of the inspector and the layers, where no command does the same.
  ...same(
    [
      "act:gradient:*",
      "act:gradient:remove",
      "act:gradient:reverse",
      "act:textAlign:*",
      "act:lock-object",
    ],
    ["update_object"],
  ),
  "act:letters:bar": ["weld_letters"],
  "act:fit-text:lines": ["fit_text_in_shape"],
  "act:nest:turn": ["nest_objects"],
  "act:nest:sheet": ["nest_objects"],
  "act:contour:holes": ["add_contour", "make_sticker"],
  ...same(["act:align:*", "act:space:*"], ["align_objects"]),
  ...same(
    [
      "act:arcFrom:release",
      "act:along:release",
      "act:centre:release",
      "act:follow:release",
    ],
    "pointer",
  ),
  "act:arcFrom:flip": ["text_radius_from"],
  "act:along:flip": ["text_along"],
  ...same(
    [
      "act:constrain:pin",
      "act:constrain:pin-on",
      "act:constrain:coincident",
      "act:constrain:symmetric",
      "act:constrain:tangent",
      "act:constrain:distance",
      "act:constrain:*",
      "act:constrain:length",
      "act:constrain:angle",
    ],
    ["constrain_side"],
  ),
  "act:unconstrain:*:*": ["unconstrain_side"],
  ...same(["act:parameter:add", "act:parameter:remove"], ["set_parameter"]),
  ...same(["act:machine:*", "act:swap"], ["set_artboard"]),
  ...same(["act:plate-machine:*", "act:plate-machine:"], ["set_plate_machine"]),
  ...same(
    [
      "act:plate-back",
      "act:plate-flip:*",
      "act:plate-align:*",
      "act:plate-one-side",
    ],
    ["set_plate_back"],
  ),
  ...same(["act:save-machine", "act:remove-machine"], ["save_machine"]),
  "act:save-blank": ["save_blank"],
  "act:leave-blank": ["use_blank"],
  "act:leave-stock": ["use_stock"],
  "act:fit": ["move_objects", "set_artboard"],
  ...same(["act:box:lid", "act:box:outer", "act:box:hinged"], ["update_box"]),
  "act:folding:*": ["update_folding"],
  "act:topper:bar": ["update_cake_topper"],
  "act:boolean:*": ["combine_shapes"],
  "act:raster:*": ["engrave_picture"],
  "act:work:*": ["update_object"],
  // The prints of a picture on the O1 (pass-stack.ts).
  ...same(["act:pass:preset:*", "act:pass:add"], ["add_print_pass"]),
  ...same(
    [
      "act:pass:eye:*",
      "act:pass:up:*",
      "act:pass:down:*",
      "act:pass:remove:*",
      "act:pass:mirror",
    ],
    ["update_print_pass"],
  ),
  ...same(
    ["act:pass:tool:*", "act:pass:invert", "act:pass:clear-mask"],
    ["set_pass_mask"],
  ),
  "act:pass:select:*": ["list_print_passes"],
  // On a plate that several devices make, each print opens as its step.
  ...same(
    ["act:pass:open:*", "act:pass:open-all"],
    ["open_in_xtool", "open_step_in_xtool"],
  ),
  "act:pass:align": ["align_print_to_scan", "fetch_o1_scan"],
  "act:pass:look:*": ["preview_print_passes"],
  "click:data-pass-field": ["update_print_pass", "set_pass_mask"],
  "act:preset": ["apply_preset"],
  "act:fold": "window",
  ...same(
    [
      "act:visible",
      "act:locked",
      "act:process",
      "act:cut-mode",
      "act:kerf",
      "act:module",
      "act:laser-beam",
      "act:laser-*",
    ],
    ["update_layer"],
  ),
  // The tool of the C1 on a layer, its values, and iron-on vinyl.
  ...same(["act:c1-tool", "act:c1-*", "act:iron-on"], ["update_layer"]),
  "act:remove": ["remove_layer"],
  "act:test:kerf:*": ["update_material"],

  // The rows and tiles of the page that a click chooses.
  "click:data-variant": ["pick_variant"],
  ...same(
    [
      "click:data-close-tab",
      "click:data-new-tab",
      "click:data-tab",
      "click:data-recent",
      "click:data-start",
    ],
    "documents",
  ),
  "click:data-feature": ["select_objects"],
  "click:data-checkpoint": ["restore_checkpoint"],
  "click:data-step": ["read_history", "undo", "redo"],
  // Reset View of the 3D view turns the camera back and changes nothing of the drawing.
  "click:data-reset": "window",
  // The controls that the page lists one by one under page: and command:.
  ...same(
    [
      "click:data-tool",
      "click:data-panel",
      "click:data-add",
      "click:data-command",
      "click:data-at",
      "click:data-pick",
      "click:data-font",
      "click:data-insert",
      "click:data-view",
      "click:data-zoom",
      "click:data-laser",
      "click:data-plate-scroll",
    ],
    "window",
  ),
  ...same(
    [
      "click:data-find",
      "click:data-media-download",
      "click:data-media",
      "click:data-media-step",
      "click:data-media-act",
      "click:data-remove",
      "click:data-sketch-place",
      "click:data-slide",
      "click:data-slide-to",
      "click:data-text",
      "click:data-reply",
      "click:data-quick",
      "click:data-idea",
      "click:data-recipe",
      "click:data-delete-recipe",
    ],
    "chat",
  ),
  "click:data-parameter": ["set_parameter"],
  "click:data-choose": ["update_object"],
  ...same(
    [
      "click:data-update",
      "click:data-setup",
      "click:data-agent",
      "click:data-problem",
    ],
    "app",
  ),
  "click:data-notify": "hand",
  // The folder that the user's computers share, which only the user chooses or leaves.
  "click:data-sharing": "app",
  "click:data-material": ["set_material", "list_materials"],
  "click:data-preset-add": ["save_preset"],
  "click:data-preset-delete": ["rename_preset"],
  "click:data-sample-delete": ["add_material_sample"],
  "click:data-materials-act": MATERIALS,
  // The orders. Their table with the contact data goes to a file by the user's own hand,
  // and so does a project chosen in a dialog; both are buttons of data-orders-act.
  "click:data-orders-act": ORDERS,
  "click:data-order-open": ["get_order"],
  "click:data-order-show": ["get_order"],
  "click:data-order-run": ["mark_run", "make_again", "add_result"],
  "click:data-order-asked": ["mark_run", "add_result"],
  // A photo of the result is of the user's own hand, a button of data-result-act.
  "click:data-result-act": RESULTS,
  "click:data-result-delete": ["delete_result"],
  // What another part offers for an order, whose own tools do it.
  "click:data-order-action": "window",
  "click:data-material-back": ["restore_materials"],
  ...same(
    ["click:data-restore", "click:data-accept"],
    ["acknowledge_findings"],
  ),
  "click:data-finding": ["check_document", "set_view"],
  // Doubled objects go, doubled lines and open outlines are cleaned and joined.
  "click:data-fix": ["remove_objects", "normalize_paths", "join_paths"],
  ...same(
    ["click:data-family", "click:data-load-font", "click:data-sheet-font"],
    ["list_fonts", "update_object"],
  ),
  "click:data-live": ["live_view"],
  "click:data-icon": ["search_icons", "add_icon"],
  ...same(["click:data-start-blank", "click:data-blank"], ["use_blank"]),
  "click:data-blank-act": BLANKS,
  ...same(
    [
      "click:data-blank-edit",
      "click:data-blank-copy",
      "click:data-blank-usual",
    ],
    ["save_blank"],
  ),
  "click:data-blank-delete": ["delete_blank"],
  "click:data-stock-act": STOCK,
  "click:data-stock": ["use_stock", "use_blank"],
  ...same(
    [
      "click:data-stock-edit",
      "click:data-stock-less",
      "click:data-stock-more",
      "click:data-stock-shape",
    ],
    ["save_stock"],
  ),
  "click:data-stock-delete": ["delete_stock"],
  ...same(["click:data-template-act", "click:data-template"], TEMPLATES),
  ...same(
    ["click:data-template-rename", "click:data-template-delete"],
    ["rename_template"],
  ),
  "click:data-plate": ["show_plate", "list_plates"],
  "click:data-plate-add": ["add_plate"],
  "click:data-plate-name": ["name_plate"],
  "click:data-plate-remove": ["remove_plate"],

  // The buttons of the sheet of the devices, one by one.
  ...same(
    ["laser:add", "laser:cancel-mosaic", "laser:forget:*", "laser:use:*"],
    "hand",
  ),
  "laser:help:*": "window",
  "laser:bed-here": ["set_bed_photo"],
  "laser:remove-photo": ["set_bed_photo"],
  ...same(
    ["laser:forget-height", "laser:measure", "laser:measure-points"],
    ["measure_height"],
  ),
  "laser:keep-holders": ["reserve_area"],
  ...same(
    ["laser:plate-next", "laser:plate-open"],
    ["show_plate", "open_in_xtool"],
  ),
  "laser:take": ["set_material"],
  "laser:align": ["align_camera"],
  "laser:board": ["fetch_o1_scan", "set_artboard"],
  "laser:board-scan": ["fetch_o1_scan"],
  "laser:board-trace": ["trace_blank"],
  "laser:board-start-scan": ["fetch_o1_scan"],
  ...same(["laser:capture", "laser:capture-measured"], ["capture_bed"]),
  "laser:capture-mosaic": ["capture_detail_photo"],
  "laser:cross": ["add_test_cross"],
  "laser:cut-scan": ["cut_scan"],
  "laser:cut-print": ["cut_scan"],
  "laser:align-marks": ["align_to_marks"],
  "click:data-step-align": ["align_to_marks", "list_steps"],
  "laser:board-cut": ["cut_scan"],
  // The series on the O1's board: blanks, cut parts and jigs.
  "laser:board-blanks": ["place_on_blanks"],
  "laser:board-parts": ["print_onto_cut_parts"],
  "laser:board-jig": ["make_jig"],
  "laser:board-jig-fill": ["fill_jig"],
  "laser:free": ["set_material_zone"],
  "laser:live": ["live_view"],
  "laser:on-material": ["capture_bed", "place_on_material", "open_in_xtool"],
  "laser:scan": ["fetch_c1_scan"],
  "laser:start-scan": ["fetch_c1_scan"],
  // A project made on several devices: the bar of its steps and the sheet of the offset
  // between the devices (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
  "click:data-step-open": ["open_step_in_xtool", "list_steps"],
  ...same(
    ["click:data-step-done", "click:data-step-cutter", "click:data-step-mat"],
    ["set_step", "list_steps"],
  ),
  ...same(
    [
      "command:device-offset",
      "sheet:offset-sheet",
      "laser:device-offset",
      "click:data-step-offset",
      "click:data-offset-open",
      "click:data-offset-forget",
    ],
    ["measure_device_offset"],
  ),
  "click:data-offset-close": "window",
  // The guided test of the devices: the answers are the user's, the results the chat's too.
  ...same(
    ["command:device-test", "laser:test", "click:data-device-test"],
    ["read_device_tests"],
  ),
};

/**
 * The command of the registry that an action of the window is another way to, or null:
 * a button of the inspector that the command names among its acts, a shortcut or an
 * item of a menu of its name, or a control of the page that runs it.
 */
export function commandOf(
  key: string,
  commands: readonly CommandOf[],
): string | null {
  const at = key.indexOf(":");
  const where = key.slice(0, at);
  const what = key.slice(at + 1);
  const found = (test: (command: CommandOf) => boolean) =>
    commands.find(test)?.id ?? null;
  if (where === "act") {
    return found(
      (command) =>
        command.id === `act:${what}` || (command.acts ?? []).includes(what),
    );
  }
  if (where === "key" || where === "menu") {
    return found((command) => command.label === what || command.of === what);
  }
  if (where === "page") {
    const [attribute, value] = what.split("=");
    const prefix = { "data-tool": "tool:", "data-panel": "panel:" }[
      attribute as string
    ];
    return found((command) =>
      attribute === "data-command" || prefix !== undefined
        ? command.id === `${prefix ?? ""}${value}`
        : false,
    );
  }
  return null;
}

/** The way of an action for the agent: its own, else that of its command; undefined for none. */
export function wayOf(
  key: string,
  commands: readonly CommandOf[],
): Way | undefined {
  const command = commandOf(key, commands);
  return PARITY[key] ?? (command ? PARITY[`command:${command}`] : undefined);
}

export interface Gaps {
  /** The actions of the window without a tool or a reason. */
  readonly missing: readonly string[];
  /** The tools named here that the server doesn't have. */
  readonly unknown: readonly string[];
  /** The entries here whose action the window no longer has. */
  readonly stale: readonly string[];
}

/** Where the parity falls short, for the actions of the window and the tools of the server. */
export function parityGaps(
  actions: readonly string[],
  tools: readonly string[],
  commands: readonly CommandOf[],
): Gaps {
  const known = new Set(tools);
  const listed = new Set(actions);
  return {
    missing: actions.filter((key) => wayOf(key, commands) === undefined),
    unknown: [
      ...new Set(
        Object.values(PARITY).flatMap((way) =>
          typeof way === "string" ? [] : way.filter((tool) => !known.has(tool)),
        ),
      ),
    ],
    stale: Object.keys(PARITY).filter((key) => !listed.has(key)),
  };
}
